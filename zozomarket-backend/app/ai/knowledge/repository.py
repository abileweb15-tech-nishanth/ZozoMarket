"""PostgreSQL knowledge base ingestion & hybrid (vector + lexical) retrieval."""

import asyncio
import logging
import math
import re
from dataclasses import dataclass
from pathlib import Path

from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.knowledge.chunker import chunk_markdown, content_sha256, extract_title
from app.ai.knowledge.embeddings import generate_embedding, generate_embeddings_batch
from app.ai.provider import RuntimeAIConfig
from app.core.config import settings
from app.models.ai import AIKnowledgeChunk, AIKnowledgeDocument
from app.models.base import utcnow

logger = logging.getLogger("app.ai.knowledge")
_sync_lock = asyncio.Lock()

_WORD_RE = re.compile(r"[a-z0-9_]{2,}")
_STOPWORDS = frozenset(
    {
        "the",
        "and",
        "for",
        "with",
        "how",
        "what",
        "why",
        "does",
        "can",
        "you",
        "your",
        "are",
        "this",
        "that",
        "from",
        "have",
        "about",
        "into",
        "when",
        "where",
        "which",
        "will",
        "not",
        "use",
    }
)


@dataclass(slots=True, frozen=True)
class KnowledgeHit:
    document_id: str
    slug: str
    title: str
    heading: str
    content: str
    score: float
    citation_href: str


@dataclass(slots=True, frozen=True)
class KnowledgeSyncResult:
    documents_scanned: int
    documents_updated: int
    chunks_created: int
    embedded_chunks: int


@dataclass(slots=True, frozen=True)
class KnowledgeStats:
    total_documents: int
    total_chunks: int
    embedded_chunks: int
    last_indexed_at: object | None


def _tokenize(text: str) -> list[str]:
    return [w for w in _WORD_RE.findall(text.lower()) if w not in _STOPWORDS]


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b, strict=False))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


def _lexical_score(query_terms: list[str], title: str, heading: str, content: str) -> float:
    if not query_terms:
        return 0.0
    title_l = title.lower()
    heading_l = heading.lower()
    content_l = content.lower()
    score = 0.0
    matched = 0
    for term in set(query_terms):
        hits = 0
        if term in title_l:
            score += 3.0
            hits += 1
        if term in heading_l:
            score += 2.2
            hits += 1
        occurrences = content_l.count(term)
        if occurrences > 0:
            score += min(3.0, 1.0 + math.log1p(occurrences))
            hits += 1
        if hits > 0:
            matched += 1
    coverage = matched / max(1, len(set(query_terms)))
    return score * (0.5 + 0.5 * coverage)


async def sync_platform_docs(
    db: AsyncSession,
    config: RuntimeAIConfig,
    *,
    docs_dir: Path | None = None,
    force: bool = False,
) -> KnowledgeSyncResult:
    """Index all Markdown guides in `documentation/*.md` into PostgreSQL knowledge base."""
    async with _sync_lock:
        return await _sync_platform_docs_unlocked(db, config, docs_dir=docs_dir, force=force)


async def _sync_platform_docs_unlocked(
    db: AsyncSession,
    config: RuntimeAIConfig,
    *,
    docs_dir: Path | None = None,
    force: bool = False,
) -> KnowledgeSyncResult:
    directory = docs_dir or settings.AI_DOCS_DIR
    if not directory.is_dir():
        logger.warning("Knowledge base docs directory not found: %s", directory)
        return KnowledgeSyncResult(0, 0, 0, 0)

    md_files = sorted(directory.glob("*.md"))
    updated_docs = 0
    chunks_created = 0
    embedded_chunks = 0

    for path in md_files:
        slug = path.stem
        raw = path.read_text(encoding="utf-8", errors="ignore")
        if not raw.strip():
            continue
        digest = content_sha256(raw)
        title = extract_title(raw, slug)

        matches = (
            await db.execute(
                select(AIKnowledgeDocument)
                .where(
                    AIKnowledgeDocument.workspace_id.is_(None),
                    AIKnowledgeDocument.slug == slug,
                    AIKnowledgeDocument.source_type == "platform_doc",
                )
                .order_by(AIKnowledgeDocument.updated_at.desc())
            )
        ).scalars().all()

        existing = matches[0] if matches else None
        if len(matches) > 1:
            dup_ids = [dup.id for dup in matches[1:]]
            await db.execute(
                delete(AIKnowledgeDocument).where(AIKnowledgeDocument.id.in_(dup_ids))
            )
            logger.info("Removed %d duplicate KB document rows for slug=%s", len(dup_ids), slug)

        if existing is not None and existing.content_hash == digest and not force:
            continue

        now = utcnow()
        if existing is None:
            doc = AIKnowledgeDocument(
                workspace_id=None,
                slug=slug,
                title=title,
                source_type="platform_doc",
                source_path=path.name,
                content_hash=digest,
                is_active=True,
                indexed_at=now,
            )
            db.add(doc)
            await db.flush()
        else:
            doc = existing
            doc.title = title
            doc.source_path = path.name
            doc.content_hash = digest
            doc.is_active = True
            doc.indexed_at = now
            await db.execute(
                delete(AIKnowledgeChunk).where(AIKnowledgeChunk.document_id == doc.id)
            )

        pieces = chunk_markdown(raw)
        chunk_texts = [f"{title}\n{piece.heading}\n{piece.content}" for piece in pieces]
        vectors = await generate_embeddings_batch(chunk_texts, config)
        for piece, vec in zip(pieces, vectors, strict=False):
            if vec is not None:
                embedded_chunks += 1
            db.add(
                AIKnowledgeChunk(
                    document_id=doc.id,
                    chunk_index=piece.chunk_index,
                    heading=piece.heading,
                    content=piece.content,
                    token_count=piece.token_count,
                    embedding=vec,
                )
            )
            chunks_created += 1

        updated_docs += 1

    await db.commit()
    return KnowledgeSyncResult(
        documents_scanned=len(md_files),
        documents_updated=updated_docs,
        chunks_created=chunks_created,
        embedded_chunks=embedded_chunks,
    )


async def ensure_platform_docs_indexed(db: AsyncSession, config: RuntimeAIConfig) -> None:
    """Lazily index platform docs on first query if the knowledge base is empty."""
    count = (
        await db.execute(
            select(func.count(AIKnowledgeDocument.id)).where(
                AIKnowledgeDocument.workspace_id.is_(None),
                AIKnowledgeDocument.is_active.is_(True),
            )
        )
    ).scalar_one()
    if not count:
        await sync_platform_docs(db, config)


async def search_knowledge(
    db: AsyncSession,
    query: str,
    *,
    workspace_id: str | None,
    config: RuntimeAIConfig,
    limit: int = 5,
) -> list[KnowledgeHit]:
    """Retrieve the most relevant knowledge base chunks using hybrid semantic + lexical scoring."""
    await ensure_platform_docs_indexed(db, config)

    stmt = (
        select(AIKnowledgeChunk, AIKnowledgeDocument)
        .join(AIKnowledgeDocument, AIKnowledgeChunk.document_id == AIKnowledgeDocument.id)
        .where(
            AIKnowledgeDocument.is_active.is_(True),
            or_(
                AIKnowledgeDocument.workspace_id.is_(None),
                AIKnowledgeDocument.workspace_id == workspace_id,
            )
            if workspace_id
            else AIKnowledgeDocument.workspace_id.is_(None),
        )
    )
    rows = (await db.execute(stmt)).all()
    if not rows:
        return []

    query_terms = _tokenize(query)
    has_embeddings = any(chunk.embedding for chunk, _ in rows)
    query_vec = await generate_embedding(query, config) if has_embeddings else None

    scored: list[KnowledgeHit] = []
    for chunk, doc in rows:
        lex = _lexical_score(query_terms, doc.title, chunk.heading, chunk.content)
        sem = 0.0
        if query_vec and chunk.embedding:
            sem = max(0.0, _cosine_similarity(query_vec, chunk.embedding)) * 10.0

        combined = lex + sem
        if combined <= 0.0:
            continue

        href = (
            f"/documentation/{doc.slug}"
            if doc.source_type == "platform_doc"
            else "/documentation"
        )
        scored.append(
            KnowledgeHit(
                document_id=doc.id,
                slug=doc.slug,
                title=doc.title,
                heading=chunk.heading,
                content=chunk.content,
                score=round(combined, 4),
                citation_href=href,
            )
        )

    scored.sort(key=lambda h: h.score, reverse=True)
    return scored[:limit]


async def get_kb_stats(db: AsyncSession) -> KnowledgeStats:
    total_docs = (
        await db.execute(
            select(func.count(AIKnowledgeDocument.id)).where(AIKnowledgeDocument.is_active.is_(True))
        )
    ).scalar_one()
    total_chunks = (await db.execute(select(func.count(AIKnowledgeChunk.id)))).scalar_one()
    embedded_chunks = (
        await db.execute(
            select(func.count(AIKnowledgeChunk.id)).where(AIKnowledgeChunk.embedding.is_not(None))
        )
    ).scalar_one()
    last_indexed = (
        await db.execute(select(func.max(AIKnowledgeDocument.indexed_at)))
    ).scalar_one()
    return KnowledgeStats(
        total_documents=int(total_docs or 0),
        total_chunks=int(total_chunks or 0),
        embedded_chunks=int(embedded_chunks or 0),
        last_indexed_at=last_indexed,
    )
