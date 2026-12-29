"""Heading-aware Markdown chunker for ZozoMarket documentation."""

import hashlib
import re
from dataclasses import dataclass

_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+?)\s*$")


@dataclass(slots=True, frozen=True)
class MarkdownChunk:
    chunk_index: int
    heading: str
    content: str
    token_count: int


def content_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def estimate_tokens(text: str) -> int:
    # Fast approximation (~4 chars per token)
    return max(1, len(text) // 4)


def extract_title(markdown: str, fallback_slug: str) -> str:
    for line in markdown.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()[:300]
    cleaned = re.sub(r"^\d+[-_]", "", fallback_slug).replace("-", " ").replace("_", " ").strip()
    return cleaned.title()[:300] or fallback_slug


def chunk_markdown(
    markdown: str,
    *,
    max_chars: int = 1100,
    overlap_chars: int = 120,
) -> list[MarkdownChunk]:
    """Split a Markdown document into heading-scoped chunks suitable for RAG retrieval."""
    sections: list[tuple[str, list[str]]] = []
    current_heading = "Overview"
    current_lines: list[str] = []

    for line in markdown.splitlines():
        match = _HEADING_RE.match(line)
        if match:
            if any(ln.strip() for ln in current_lines):
                sections.append((current_heading, current_lines))
            current_heading = match.group(2).strip()[:280]
            current_lines = [line]
        else:
            current_lines.append(line)

    if any(ln.strip() for ln in current_lines):
        sections.append((current_heading, current_lines))

    chunks: list[MarkdownChunk] = []
    idx = 0

    for heading, lines in sections:
        body = "\n".join(lines).strip()
        if not body:
            continue
        if len(body) <= max_chars:
            chunks.append(
                MarkdownChunk(
                    chunk_index=idx,
                    heading=heading,
                    content=body,
                    token_count=estimate_tokens(body),
                )
            )
            idx += 1
            continue

        # Split long section on paragraph boundaries with slight overlap
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n", body) if p.strip()]
        buf = ""
        for para in paragraphs:
            candidate = f"{buf}\n\n{para}".strip() if buf else para
            if len(candidate) <= max_chars:
                buf = candidate
            else:
                if buf:
                    chunks.append(
                        MarkdownChunk(
                            chunk_index=idx,
                            heading=heading,
                            content=buf,
                            token_count=estimate_tokens(buf),
                        )
                    )
                    idx += 1
                    tail = buf[-overlap_chars:].strip() if overlap_chars > 0 else ""
                    buf = f"{tail}\n\n{para}".strip() if tail else para
                else:
                    # Single paragraph exceeds max_chars — slice cleanly
                    for start in range(0, len(para), max_chars - overlap_chars):
                        piece = para[start : start + max_chars].strip()
                        if piece:
                            chunks.append(
                                MarkdownChunk(
                                    chunk_index=idx,
                                    heading=heading,
                                    content=piece,
                                    token_count=estimate_tokens(piece),
                                )
                            )
                            idx += 1
                    buf = ""

        if buf:
            chunks.append(
                MarkdownChunk(
                    chunk_index=idx,
                    heading=heading,
                    content=buf,
                    token_count=estimate_tokens(buf),
                )
            )
            idx += 1

    return chunks
