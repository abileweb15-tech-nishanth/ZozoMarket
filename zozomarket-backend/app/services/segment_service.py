from collections.abc import Sequence
from typing import Any

from sqlalchemy import Select, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.models.contact import Contact, SubscriptionStatus, Tag, contact_tags
from app.models.segment import Segment
from app.schemas.segment import SegmentConditionInput, SegmentCreate, SegmentUpdate
from app.services.query import ilike, paginate


def _has_any_tag(tags: Sequence[str]) -> Any:
    return Contact.id.in_(
        select(contact_tags.c.contact_id)
        .join(Tag, Tag.id == contact_tags.c.tag_id)
        .where(Tag.name.in_(list(tags)))
    )


def status_filter_clause(raw_status: SubscriptionStatus | str | None) -> Any | None:
    if raw_status is None:
        return None
    if isinstance(raw_status, SubscriptionStatus):
        return Contact.status == raw_status
    cleaned = str(raw_status).strip().lower()
    if not cleaned:
        return None
    for member in SubscriptionStatus:
        if member.value.lower() == cleaned:
            return Contact.status == member
    return Contact.status == raw_status


def source_filter_clause(raw_source: str | None) -> Any | None:
    if raw_source is None:
        return None
    cleaned = raw_source.strip()
    if not cleaned:
        return None
    key = cleaned.lower()
    if key in ("csv", "csv import"):
        return or_(
            func.lower(Contact.source).in_(["csv", "csv import"]),
            ilike(Contact.source, "csv"),
        )
    if key in ("form", "forms", "signup form", "embedded form", "popup form", "lead form"):
        return or_(
            ilike(Contact.source, "form"),
            ilike(Contact.source, "landing page"),
        )
    return func.lower(Contact.source) == key


def segment_query(
    segment: Segment | SegmentCreate | SegmentConditionInput,
) -> Select[tuple[Contact]]:
    stmt = select(Contact)
    status_clause = status_filter_clause(segment.status)
    if status_clause is not None:
        stmt = stmt.where(status_clause)
    source_clause = source_filter_clause(segment.source)
    if source_clause is not None:
        stmt = stmt.where(source_clause)
    clean_tags = [t.strip() for t in (segment.tags or []) if t and t.strip()]
    if clean_tags:
        if segment.match_type == "all":
            for t in clean_tags:
                stmt = stmt.where(_has_any_tag([t]))
        else:
            stmt = stmt.where(_has_any_tag(clean_tags))
    return stmt


async def count_contacts_for_segment(
    session: AsyncSession, segment: Segment | SegmentCreate | SegmentConditionInput
) -> int:
    stmt = segment_query(segment).with_only_columns(func.count(Contact.id))
    return await session.scalar(stmt) or 0


async def list_segments(session: AsyncSession) -> list[tuple[Segment, int]]:
    stmt = select(Segment).order_by(Segment.created_at.desc())
    segments = list((await session.scalars(stmt)).all())
    result = []
    for s in segments:
        count = await count_contacts_for_segment(session, s)
        result.append((s, count))
    return result


async def get_segment(session: AsyncSession, segment_id: str) -> tuple[Segment, int]:
    segment = await session.get(Segment, segment_id)
    if not segment:
        raise NotFoundError("Segment not found")
    count = await count_contacts_for_segment(session, segment)
    return segment, count


async def create_segment(session: AsyncSession, data: SegmentCreate) -> tuple[Segment, int]:
    name = data.name.strip()
    existing = await session.scalar(select(Segment).where(Segment.name == name))
    if existing:
        raise ConflictError(f"A segment named '{name}' already exists")

    clean_tags = list(dict.fromkeys(t.strip() for t in data.tags if t and t.strip()))
    status_val = (
        data.status.value if isinstance(data.status, SubscriptionStatus) else data.status
    )
    source_val = data.source.strip() or None if isinstance(data.source, str) else None
    segment = Segment(
        name=name,
        description=data.description.strip(),
        tags=clean_tags,
        match_type=data.match_type,
        status=status_val,
        source=source_val,
    )
    session.add(segment)
    await session.flush()
    from app.services import automation_service

    await automation_service.evaluate_segment_triggers_for_segment(session, segment)
    await session.commit()
    count = await count_contacts_for_segment(session, segment)
    return segment, count


async def update_segment(
    session: AsyncSession, segment_id: str, data: SegmentUpdate
) -> tuple[Segment, int]:
    segment = await session.get(Segment, segment_id)
    if not segment:
        raise NotFoundError("Segment not found")

    if data.name is not None:
        name = data.name.strip()
        if name != segment.name:
            existing = await session.scalar(select(Segment).where(Segment.name == name))
            if existing:
                raise ConflictError(f"A segment named '{name}' already exists")
            segment.name = name

    if data.description is not None:
        segment.description = data.description.strip()
    if data.tags is not None:
        segment.tags = list(dict.fromkeys(t.strip() for t in data.tags if t and t.strip()))
    if data.match_type is not None:
        segment.match_type = data.match_type
    if "status" in data.model_fields_set:
        segment.status = (
            data.status.value if isinstance(data.status, SubscriptionStatus) else data.status
        )
    if "source" in data.model_fields_set:
        segment.source = data.source.strip() or None if isinstance(data.source, str) else None

    await session.flush()
    from app.services import automation_service

    await automation_service.evaluate_segment_triggers_for_segment(session, segment)
    await session.commit()
    count = await count_contacts_for_segment(session, segment)
    return segment, count


async def delete_segment(session: AsyncSession, segment_id: str) -> None:
    segment = await session.get(Segment, segment_id)
    if not segment:
        raise NotFoundError("Segment not found")
    await session.delete(segment)
    await session.commit()


async def list_segment_contacts(
    session: AsyncSession, segment_id: str, offset: int = 0, limit: int = 50
) -> tuple[list[Contact], int]:
    segment = await session.get(Segment, segment_id)
    if not segment:
        raise NotFoundError("Segment not found")
    stmt = segment_query(segment).order_by(Contact.created_at.desc())
    return await paginate(session, stmt, offset=offset, limit=limit)
