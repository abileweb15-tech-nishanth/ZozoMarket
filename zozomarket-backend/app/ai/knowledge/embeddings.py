"""Batch embedding client supporting free local CPU embeddings (`fastembed`) and remote APIs."""

import asyncio
import logging
import tempfile
from functools import lru_cache
from pathlib import Path

import httpx

from app.ai.provider import RuntimeAIConfig, get_ai_api_key
from app.core.config import settings

logger = logging.getLogger("app.ai.knowledge.embeddings")

DEFAULT_LOCAL_EMBEDDING_MODEL = "BAAI/bge-small-en-v1.5"
_REMOTE_ONLY_MODEL_PREFIXES = ("gemini-", "text-embedding-", "models/")


def resolve_local_model_name(configured_model: str) -> str:
    """Return a valid FastEmbed model name, falling back if a remote-only model name is set."""
    cleaned = (configured_model or "").strip()
    if not cleaned or cleaned.lower().startswith(_REMOTE_ONLY_MODEL_PREFIXES):
        return DEFAULT_LOCAL_EMBEDDING_MODEL
    return cleaned


def _resolve_writable_cache_dir(preferred: Path) -> Path:
    """Return `preferred` if writable by the current process, else fall back to system temp dir."""
    candidates = [preferred, Path(tempfile.gettempdir()) / "zozomarket-fastembed-models"]
    for path in candidates:
        try:
            path.mkdir(parents=True, exist_ok=True)
            probe = path / ".write_probe"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return path
        except OSError:
            continue
    return preferred


@lru_cache(maxsize=4)
def _get_local_embedder(model_name: str, cache_dir: str):
    """Lazily load and cache a FastEmbed ONNX TextEmbedding model in-process."""
    from fastembed import TextEmbedding

    return TextEmbedding(model_name=model_name, cache_dir=cache_dir, threads=2)


def _embed_local_sync(texts: list[str], model_name: str, cache_dir: str) -> list[list[float]]:
    embedder = _get_local_embedder(model_name, cache_dir)
    return [vec.tolist() for vec in embedder.embed(texts, batch_size=32)]


async def generate_embeddings_batch(
    texts: list[str],
    config: RuntimeAIConfig,
) -> list[list[float] | None]:
    """Generate dense embedding vectors for a batch of texts without blocking the event loop."""
    if not texts:
        return []
    if not settings.AI_KB_VECTOR_ENABLED or settings.ENVIRONMENT == "test":
        return [None] * len(texts)

    provider = (config.embedding_provider or settings.AI_EMBEDDING_PROVIDER).lower().strip()
    if provider == "none":
        return [None] * len(texts)

    # Preserve output index alignment even if some inputs are blank
    non_empty_indices: list[int] = []
    non_empty_texts: list[str] = []
    for idx, raw in enumerate(texts):
        cleaned = (raw or "").strip()
        if cleaned:
            non_empty_indices.append(idx)
            non_empty_texts.append(cleaned[:8000])

    if not non_empty_texts:
        return [None] * len(texts)

    results: list[list[float] | None] = [None] * len(texts)

    try:
        if provider == "local":
            model_name = resolve_local_model_name(config.embedding_model)
            cache_dir = _resolve_writable_cache_dir(settings.AI_EMBEDDING_CACHE_DIR)
            vectors = await asyncio.to_thread(
                _embed_local_sync, non_empty_texts, model_name, str(cache_dir)
            )
            for out_idx, vec in zip(non_empty_indices, vectors, strict=False):
                results[out_idx] = vec
            return results

        api_key = get_ai_api_key()
        if not api_key:
            return results

        model = config.embedding_model.strip()

        async with httpx.AsyncClient(timeout=30.0) as client:
            if provider in ("gemini", "google", "google-gla"):
                model_path = model if model.startswith("models/") else f"models/{model}"
                url = f"https://generativelanguage.googleapis.com/v1beta/{model_path}:batchEmbedContents"
                for start in range(0, len(non_empty_texts), 100):
                    slice_texts = non_empty_texts[start : start + 100]
                    slice_indices = non_empty_indices[start : start + 100]
                    requests_payload = [
                        {
                            "model": model_path,
                            "content": {"parts": [{"text": t}]},
                            "outputDimensionality": settings.AI_EMBEDDING_DIMENSIONS,
                        }
                        for t in slice_texts
                    ]
                    resp = await client.post(
                        url,
                        params={"key": api_key},
                        json={"requests": requests_payload},
                    )
                    resp.raise_for_status()
                    embeddings = resp.json().get("embeddings", [])
                    for out_idx, emb in zip(slice_indices, embeddings, strict=False):
                        vals = emb.get("values") if isinstance(emb, dict) else None
                        if isinstance(vals, list) and vals:
                            results[out_idx] = [float(v) for v in vals]
                return results

            if provider == "openai":
                for start in range(0, len(non_empty_texts), 100):
                    slice_texts = non_empty_texts[start : start + 100]
                    slice_indices = non_empty_indices[start : start + 100]
                    resp = await client.post(
                        "https://api.openai.com/v1/embeddings",
                        headers={"Authorization": f"Bearer {api_key}"},
                        json={"model": model, "input": slice_texts},
                    )
                    resp.raise_for_status()
                    data = resp.json().get("data", [])
                    for item in data:
                        rel_idx = item.get("index")
                        emb = item.get("embedding")
                        if isinstance(rel_idx, int) and 0 <= rel_idx < len(slice_indices) and isinstance(emb, list):
                            results[slice_indices[rel_idx]] = [float(v) for v in emb]
                return results

        return results
    except Exception as exc:
        logger.warning(
            "Batch embedding generation failed for provider=%s: %s (%s)",
            provider,
            exc.__class__.__name__,
            str(exc)[:200],
        )
        return [None] * len(texts)


async def generate_embedding(text: str, config: RuntimeAIConfig) -> list[float] | None:
    """Generate a single dense embedding vector for `text`, or return None if unavailable."""
    vectors = await generate_embeddings_batch([text], config)
    return vectors[0] if vectors else None
