"""Persistent Workspace AI Memory service for Email Builder learning & brand rules."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, NotFoundError
from app.models.ai import WorkspaceAIMemory
from app.models.campaign import Campaign, CampaignStatus

ALLOWED_MEMORY_TYPES = frozenset(
    {"brand_rule", "audience_profile", "kept_design", "discarded_design"}
)
MAX_MANUAL_MEMORIES_PER_WORKSPACE = 15
MAX_LEARNED_MEMORIES_PER_TYPE = 10


@dataclass(slots=True)
class EmailBuilderMemoryContext:
    brand_rules: list[str] = field(default_factory=list)
    preferred_themes: list[str] = field(default_factory=list)
    avoided_themes: list[str] = field(default_factory=list)
    kept_notes: list[str] = field(default_factory=list)
    winning_subjects: list[str] = field(default_factory=list)

    def to_prompt_block(self) -> str:
        sections: list[str] = []
        if self.brand_rules:
            rules = "\n".join(f"- {r}" for r in self.brand_rules[:8])
            sections.append(f"Workspace Brand & Design Rules (MUST FOLLOW):\n{rules}")
        if self.kept_notes:
            kept = "\n".join(f"- {k}" for k in self.kept_notes[:3])
            sections.append(f"Previously Kept Designs (User Likes):\n{kept}")
        if self.winning_subjects:
            subs = "\n".join(f'- "{s}"' for s in self.winning_subjects[:3])
            sections.append(f"Top-Performing Past Subjects in This Workspace:\n{subs}")
        return "\n\n".join(sections)


async def load_email_builder_memory(
    db: AsyncSession, workspace_id: str
) -> EmailBuilderMemoryContext:
    ctx = EmailBuilderMemoryContext()

    rows = (
        await db.execute(
            select(WorkspaceAIMemory)
            .where(
                WorkspaceAIMemory.workspace_id == workspace_id,
                WorkspaceAIMemory.is_active.is_(True),
            )
            .order_by(WorkspaceAIMemory.weight.desc(), WorkspaceAIMemory.updated_at.desc())
            .limit(30)
        )
    ).scalars().all()

    for row in rows:
        meta = row.metadata_json or {}
        theme_key = str(meta.get("theme") or "").strip()
        if row.memory_type in ("brand_rule", "audience_profile"):
            ctx.brand_rules.append(f"{row.title}: {row.content}".strip(": "))
        elif row.memory_type == "kept_design":
            if theme_key and theme_key not in ctx.preferred_themes:
                ctx.preferred_themes.append(theme_key)
            ctx.kept_notes.append(row.content)
        elif row.memory_type == "discarded_design":
            if theme_key and theme_key not in ctx.avoided_themes:
                ctx.avoided_themes.append(theme_key)

    # Also mine top-performing sent campaigns for subject-line tone inspiration
    top_campaigns = (
        await db.execute(
            select(Campaign.subject)
            .where(
                Campaign.workspace_id == workspace_id,
                Campaign.status == CampaignStatus.SENT,
                Campaign.subject != "",
            )
            .order_by(Campaign.opened_count.desc(), Campaign.updated_at.desc())
            .limit(3)
        )
    ).scalars().all()
    ctx.winning_subjects = [s.strip() for s in top_campaigns if s and s.strip()]
    return ctx


async def record_design_feedback(
    db: AsyncSession,
    *,
    workspace_id: str,
    user_id: str,
    outcome: str,
    theme: str,
    tone: str,
    target_kind: str,
    summary: str,
    prompt_preview: str,
) -> WorkspaceAIMemory:
    mem_type = "kept_design" if outcome == "kept" else "discarded_design"
    clean_theme = (theme or "auto").strip()[:48]
    title = (
        f"Liked {clean_theme.replace('_', ' ').title()} ({tone})"
        if mem_type == "kept_design"
        else f"Skipped {clean_theme.replace('_', ' ').title()} ({tone})"
    )
    content = (
        f"Theme '{clean_theme}' with {tone} tone for {target_kind} email: "
        f"{(summary or prompt_preview)[:180]}"
    )

    row = WorkspaceAIMemory(
        workspace_id=workspace_id,
        user_id=user_id,
        memory_type=mem_type,
        title=title[:160],
        content=content,
        metadata_json={
            "theme": clean_theme,
            "tone": tone,
            "targetKind": target_kind,
            "outcome": outcome,
        },
        weight=2 if outcome == "kept" else 1,
        is_active=True,
    )
    db.add(row)
    await db.flush()

    # Keep learned history compact (latest MAX_LEARNED_MEMORIES_PER_TYPE per type)
    excess_ids = (
        await db.execute(
            select(WorkspaceAIMemory.id)
            .where(
                WorkspaceAIMemory.workspace_id == workspace_id,
                WorkspaceAIMemory.memory_type == mem_type,
            )
            .order_by(WorkspaceAIMemory.created_at.desc())
            .offset(MAX_LEARNED_MEMORIES_PER_TYPE)
        )
    ).scalars().all()
    if excess_ids:
        await db.execute(delete(WorkspaceAIMemory).where(WorkspaceAIMemory.id.in_(excess_ids)))

    await db.commit()
    await db.refresh(row)
    return row


async def list_workspace_memories(
    db: AsyncSession, workspace_id: str
) -> list[WorkspaceAIMemory]:
    return list(
        (
            await db.execute(
                select(WorkspaceAIMemory)
                .where(WorkspaceAIMemory.workspace_id == workspace_id)
                .order_by(
                    WorkspaceAIMemory.memory_type.asc(),
                    WorkspaceAIMemory.updated_at.desc(),
                )
                .limit(40)
            )
        ).scalars().all()
    )


async def create_workspace_memory(
    db: AsyncSession,
    *,
    workspace_id: str,
    user_id: str,
    memory_type: str,
    title: str,
    content: str,
    metadata: dict[str, Any] | None = None,
) -> WorkspaceAIMemory:
    mtype = memory_type.lower().strip()
    if mtype not in ("brand_rule", "audience_profile"):
        raise AppError(
            "Manual memory type must be 'brand_rule' or 'audience_profile'.",
            code="validation_error",
        )
    existing_count = (
        await db.execute(
            select(func.count(WorkspaceAIMemory.id)).where(
                WorkspaceAIMemory.workspace_id == workspace_id,
                WorkspaceAIMemory.memory_type.in_(("brand_rule", "audience_profile")),
            )
        )
    ).scalar_one()
    if int(existing_count or 0) >= MAX_MANUAL_MEMORIES_PER_WORKSPACE:
        raise AppError(
            f"You can store up to {MAX_MANUAL_MEMORIES_PER_WORKSPACE} custom brand rules. Delete an older rule first.",
            code="memory_limit_reached",
        )

    row = WorkspaceAIMemory(
        workspace_id=workspace_id,
        user_id=user_id,
        memory_type=mtype,
        title=title.strip()[:160],
        content=content.strip()[:600],
        metadata_json=metadata or {},
        weight=5,
        is_active=True,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def delete_workspace_memory(
    db: AsyncSession, *, workspace_id: str, memory_id: str
) -> None:
    row = (
        await db.execute(
            select(WorkspaceAIMemory).where(
                WorkspaceAIMemory.id == memory_id,
                WorkspaceAIMemory.workspace_id == workspace_id,
            )
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Memory item not found")
    await db.delete(row)
    await db.commit()
