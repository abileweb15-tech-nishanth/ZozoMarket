"""Audience CRM: contacts, tags, bulk operations, segmentation and CSV import/export."""

import csv
import io
from collections.abc import AsyncIterator, Iterable, Sequence
from typing import Any, Literal

from email_validator import EmailNotValidError, validate_email
from sqlalchemy import Select, delete, func, insert, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, NotFoundError
from app.models.automation import TriggerType
from app.models.base import utcnow
from app.models.contact import Contact, SubscriptionStatus, Tag, contact_tags
from app.schemas.contact import ContactCreate, ContactUpdate
from app.services import automation_service
from app.services.query import ilike, paginate
from app.services.segment_service import source_filter_clause

SortField = Literal["added", "-added", "name", "-name", "email", "-email"]
_SORTS = {
    "added": Contact.created_at.asc(),
    "-added": Contact.created_at.desc(),
    "name": Contact.name.asc(),
    "-name": Contact.name.desc(),
    "email": Contact.email.asc(),
    "-email": Contact.email.desc(),
}
CSV_COLUMNS = ["email", "name", "tags", "status", "source", "added"]
MAX_IMPORT_ROWS = 100_000


def normalize_email(email: str) -> str:
    return email.strip().lower()


# --- Tags -------------------------------------------------------------------------


async def get_or_create_tags(session: AsyncSession, names: Iterable[str]) -> list[Tag]:
    wanted = list(dict.fromkeys(n.strip()[:64] for n in names if n and n.strip()))
    if not wanted:
        return []
    existing = {t.name: t for t in await session.scalars(select(Tag).where(Tag.name.in_(wanted)))}
    for name in wanted:
        if name in existing:
            continue
        try:
            async with session.begin_nested():
                tag = Tag(name=name)
                session.add(tag)
            existing[name] = tag
        except IntegrityError:
            existing[name] = (await session.scalars(select(Tag).where(Tag.name == name))).one()
    return [existing[n] for n in wanted]


async def tag_counts(session: AsyncSession) -> list[tuple[str, int]]:
    rows = await session.execute(
        select(Tag.name, func.count(contact_tags.c.contact_id))
        .outerjoin(contact_tags, contact_tags.c.tag_id == Tag.id)
        .group_by(Tag.name)
        .order_by(func.count(contact_tags.c.contact_id).desc(), Tag.name)
    )
    return [(name, count) for name, count in rows.all()]


async def list_tags_detailed(session: AsyncSession) -> list[tuple[Tag, int]]:
    rows = await session.execute(
        select(Tag, func.count(contact_tags.c.contact_id))
        .outerjoin(contact_tags, contact_tags.c.tag_id == Tag.id)
        .group_by(Tag.id)
        .order_by(func.count(contact_tags.c.contact_id).desc(), Tag.name)
    )
    return [(tag, count) for tag, count in rows.all()]


async def create_tag(
    session: AsyncSession, *, name: str, color: str = "#4f46e5", description: str = ""
) -> tuple[Tag, int]:
    clean = name.strip()[:64]
    existing = await session.scalar(select(Tag).where(func.lower(Tag.name) == clean.lower()))
    if existing:
        raise ConflictError(f"Tag '{existing.name}' already exists")
    tag = Tag(name=clean, color=color.strip() or "#4f46e5", description=description.strip()[:300])
    session.add(tag)
    await session.commit()
    return tag, 0


async def update_tag(
    session: AsyncSession,
    tag_id: str,
    *,
    name: str | None = None,
    color: str | None = None,
    description: str | None = None,
) -> tuple[Tag, int]:
    tag = await session.get(Tag, tag_id)
    if tag is None:
        raise NotFoundError(f"Tag {tag_id} not found")
    if name is not None:
        clean = name.strip()[:64]
        dup = await session.scalar(
            select(Tag).where(func.lower(Tag.name) == clean.lower(), Tag.id != tag_id)
        )
        if dup:
            raise ConflictError(f"Tag '{dup.name}' already exists")
        tag.name = clean
    if color is not None:
        tag.color = color.strip() or "#4f46e5"
    if description is not None:
        tag.description = description.strip()[:300]
    await session.commit()
    count = (
        await session.scalar(
            select(func.count(contact_tags.c.contact_id)).where(contact_tags.c.tag_id == tag.id)
        )
        or 0
    )
    return tag, count


async def delete_tag(session: AsyncSession, tag_id: str) -> None:
    tag = await session.get(Tag, tag_id)
    if tag is None:
        raise NotFoundError(f"Tag {tag_id} not found")
    await session.delete(tag)
    await session.commit()


# --- Queries -----------------------------------------------------------------------


def _has_any_tag(tags: Sequence[str]) -> Any:
    return Contact.id.in_(
        select(contact_tags.c.contact_id)
        .join(Tag, Tag.id == contact_tags.c.tag_id)
        .where(Tag.name.in_(list(tags)))
    )


def attribute_filter_clause(key: str | None, value: str | None = None) -> Any | None:
    """Match contacts that have a custom attribute key, optionally with an exact value."""
    if not key:
        return None
    extracted = Contact.attributes[key].as_string()
    if value:
        return extracted == value
    return extracted.is_not(None)


def filtered_query(
    *,
    q: str | None = None,
    status: SubscriptionStatus | None = None,
    tag: str | None = None,
    source: str | None = None,
    attribute: str | None = None,
    attribute_value: str | None = None,
) -> Select[tuple[Contact]]:
    stmt = select(Contact)
    if q:
        stmt = stmt.where(or_(ilike(Contact.name, q), ilike(Contact.email, q)))
    if status:
        stmt = stmt.where(Contact.status == status)
    if tag:
        stmt = stmt.where(_has_any_tag([tag]))
    if source:
        clause = source_filter_clause(source)
        if clause is not None:
            stmt = stmt.where(clause)
    attr_clause = attribute_filter_clause(attribute, attribute_value)
    if attr_clause is not None:
        stmt = stmt.where(attr_clause)
    return stmt


def segment_query(tags: Sequence[str] | None) -> Select[tuple[Contact]]:
    """Subscribed contacts matching ANY of `tags` (all subscribed contacts if no tags)."""
    stmt = select(Contact).where(Contact.status == SubscriptionStatus.SUBSCRIBED)
    if tags:
        stmt = stmt.where(_has_any_tag(tags))
    return stmt


async def count_segment(session: AsyncSession, tags: Sequence[str] | None) -> int:
    stmt = segment_query(tags).with_only_columns(func.count(Contact.id))
    return await session.scalar(stmt) or 0


async def list_contacts(
    session: AsyncSession,
    *,
    q: str | None,
    status: SubscriptionStatus | None,
    tag: str | None,
    source: str | None,
    attribute: str | None = None,
    attribute_value: str | None = None,
    sort: SortField,
    offset: int,
    limit: int,
) -> tuple[list[Contact], int]:
    stmt = filtered_query(
        q=q,
        status=status,
        tag=tag,
        source=source,
        attribute=attribute,
        attribute_value=attribute_value,
    ).order_by(_SORTS[sort], Contact.id)
    return await paginate(session, stmt, offset=offset, limit=limit)


async def stats(session: AsyncSession) -> dict[str, int]:
    rows = await session.execute(select(Contact.status, func.count()).group_by(Contact.status))
    counts = {s.value: c for s, c in rows.all()}
    return {
        "total": sum(counts.values()),
        "subscribed": counts.get(SubscriptionStatus.SUBSCRIBED.value, 0),
        "unsubscribed": counts.get(SubscriptionStatus.UNSUBSCRIBED.value, 0),
        "pending": counts.get(SubscriptionStatus.PENDING.value, 0),
    }


async def get_contact(session: AsyncSession, contact_id: str) -> Contact:
    contact = await session.get(Contact, contact_id)
    if contact is None:
        raise NotFoundError(f"Contact {contact_id} not found")
    return contact


async def get_by_email(session: AsyncSession, email: str) -> Contact | None:
    return await session.scalar(select(Contact).where(Contact.email == normalize_email(email)))


# --- Mutations ------------------------------------------------------------------------


def _apply_status(contact: Contact, status: SubscriptionStatus) -> None:
    changed = contact.status is not status
    contact.status = status
    now = utcnow()
    if status is SubscriptionStatus.SUBSCRIBED and (changed or contact.subscribed_at is None):
        contact.subscribed_at = now
        contact.unsubscribed_at = None
    elif status is SubscriptionStatus.UNSUBSCRIBED and (changed or contact.unsubscribed_at is None):
        contact.unsubscribed_at = now


async def create_contact(
    session: AsyncSession, data: ContactCreate, *, fire_events: bool = True
) -> Contact:
    email = normalize_email(data.email)
    if await get_by_email(session, email):
        raise ConflictError("A contact with this email already exists")
    contact = Contact(
        email=email,
        name=data.name,
        source=data.source,
        attributes=data.attributes,
        status=data.status,
    )
    _apply_status(contact, data.status)
    contact.tags = await get_or_create_tags(session, data.tags)
    session.add(contact)
    try:
        await session.flush()
    except IntegrityError as exc:
        await session.rollback()
        raise ConflictError("A contact with this email already exists") from exc
    if fire_events:
        await _fire_contact_events(session, contact, data.tags, newly_subscribed=True)
    await session.commit()
    return contact


async def _fire_contact_events(
    session: AsyncSession,
    contact: Contact,
    added_tags: Sequence[str],
    *,
    newly_subscribed: bool,
    removed_tags: Sequence[str] = (),
) -> None:
    if contact.status is not SubscriptionStatus.SUBSCRIBED:
        return
    if newly_subscribed:
        await automation_service.handle_event(session, TriggerType.CONTACT_SUBSCRIBED, contact)
    for tag in added_tags:
        await automation_service.handle_event(session, TriggerType.TAG_ADDED, contact, {"tag": tag})
    for tag in removed_tags:
        await automation_service.handle_event(session, TriggerType.TAG_REMOVED, contact, {"tag": tag})
    await automation_service.evaluate_segment_triggers_for_contact(session, contact)


async def update_contact(session: AsyncSession, contact_id: str, data: ContactUpdate) -> Contact:
    contact = await get_contact(session, contact_id)
    changes = data.model_dump(exclude_unset=True)
    was_subscribed = contact.status is SubscriptionStatus.SUBSCRIBED
    previous_tags = set(contact.tag_names)

    if changes.get("email"):
        email = normalize_email(changes.pop("email"))
        if email != contact.email:
            if await get_by_email(session, email):
                raise ConflictError("A contact with this email already exists")
            contact.email = email
    if "tags" in changes:
        contact.tags = await get_or_create_tags(session, changes.pop("tags") or [])
    if changes.get("status"):
        _apply_status(contact, changes.pop("status"))
    for key, value in changes.items():
        if value is not None:
            setattr(contact, key, value)
    contact.updated_at = utcnow()
    await session.flush()
    await _fire_contact_events(
        session,
        contact,
        [t for t in contact.tag_names if t not in previous_tags],
        newly_subscribed=not was_subscribed,
        removed_tags=[t for t in previous_tags if t not in set(contact.tag_names)],
    )
    await session.commit()
    return contact


async def delete_contact(session: AsyncSession, contact_id: str) -> None:
    contact = await get_contact(session, contact_id)
    await session.delete(contact)
    await session.commit()


async def bulk_delete(session: AsyncSession, ids: Sequence[str]) -> int:
    result = await session.execute(delete(Contact).where(Contact.id.in_(list(ids))))
    await session.commit()
    return result.rowcount or 0


async def bulk_add_tag(session: AsyncSession, ids: Sequence[str], tag_name: str) -> int:
    (tag,) = await get_or_create_tags(session, [tag_name])
    already = select(contact_tags.c.contact_id).where(contact_tags.c.tag_id == tag.id)
    targets = list(
        await session.scalars(
            select(Contact).where(Contact.id.in_(list(ids)), Contact.id.not_in(already))
        )
    )
    if targets:
        await session.execute(
            insert(contact_tags), [{"contact_id": c.id, "tag_id": tag.id} for c in targets]
        )
        for contact in targets:
            await session.refresh(contact, ["tags"])
            await _fire_contact_events(session, contact, [tag.name], newly_subscribed=False)
    await session.commit()
    return len(targets)


async def bulk_remove_tag(session: AsyncSession, ids: Sequence[str], tag_name: str) -> int:
    tag = await session.scalar(select(Tag).where(func.lower(Tag.name) == tag_name.strip().lower()))
    if tag is None:
        return 0
    has_tag = select(contact_tags.c.contact_id).where(contact_tags.c.tag_id == tag.id)
    targets = list(
        await session.scalars(
            select(Contact).where(Contact.id.in_(list(ids)), Contact.id.in_(has_tag))
        )
    )
    if not targets:
        return 0
    result = await session.execute(
        delete(contact_tags).where(
            contact_tags.c.tag_id == tag.id,
            contact_tags.c.contact_id.in_([c.id for c in targets]),
        )
    )
    for contact in targets:
        await session.refresh(contact, ["tags"])
        await _fire_contact_events(
            session, contact, [], newly_subscribed=False, removed_tags=[tag.name]
        )
    await session.commit()
    session.expire_all()
    return result.rowcount or 0


async def bulk_set_status(
    session: AsyncSession, ids: Sequence[str], status: SubscriptionStatus
) -> int:
    contacts = list(await session.scalars(select(Contact).where(Contact.id.in_(list(ids)))))
    for contact in contacts:
        was_subscribed = contact.status is SubscriptionStatus.SUBSCRIBED
        _apply_status(contact, status)
        await _fire_contact_events(session, contact, [], newly_subscribed=not was_subscribed)
    await session.commit()
    return len(contacts)


# --- CSV import / export ------------------------------------------------------------------


def _parse_status(raw: str | None) -> SubscriptionStatus | None:
    if not raw:
        return None
    for status in SubscriptionStatus:
        if status.value.lower() == raw.strip().lower():
            return status
    raise ValueError(f"invalid status {raw!r}")


async def import_csv(
    session: AsyncSession,
    content: bytes,
    *,
    default_tags: Sequence[str] = (),
    update_existing: bool = True,
    column_mapping: dict[str, str] | None = None,
) -> dict[str, Any]:
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise AppError("CSV must be UTF-8 encoded", code="invalid_csv") from exc
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames:
        raise AppError("CSV is empty", code="invalid_csv")
    header = {name.strip().lower(): name for name in reader.fieldnames if name}

    # Build resolved column accessors from either explicit field mapping or default header names.
    field_to_col: dict[str, str] = {}
    attr_cols: list[tuple[str, str]] = []
    if column_mapping is not None:
        raw_lookup = {name.strip().lower(): name for name in reader.fieldnames if name}
        for csv_col, target in column_mapping.items():
            target_clean = (target or "").strip()
            if not target_clean or target_clean == "skip":
                continue
            actual_col = (
                csv_col
                if csv_col in reader.fieldnames
                else raw_lookup.get(csv_col.strip().lower())
            )
            if not actual_col:
                continue
            if target_clean.startswith("attr:"):
                attr_key = target_clean[5:].strip()[:64]
                if attr_key:
                    attr_cols.append((attr_key, actual_col))
            else:
                field_to_col[target_clean.lower()] = actual_col
        if "email" not in field_to_col:
            raise AppError("CSV mapping must include an 'email' column", code="invalid_csv")
    else:
        if "email" not in header:
            raise AppError("CSV must include an 'email' column", code="invalid_csv")
        for std in ("email", "name", "first_name", "last_name", "tags", "status", "source"):
            if std in header:
                field_to_col[std] = header[std]

    created = updated = skipped = 0
    errors: list[dict[str, Any]] = []
    seen: set[str] = set()
    for line_no, row in enumerate(reader, start=2):
        if line_no - 1 > MAX_IMPORT_ROWS:
            raise AppError(f"CSV exceeds {MAX_IMPORT_ROWS} rows", code="invalid_csv")

        def get(field: str, row: dict[str, str | None] = row) -> str:
            col = field_to_col.get(field)
            return (row.get(col) or "").strip() if col else ""

        try:
            email = validate_email(get("email"), check_deliverability=False).normalized.lower()
            status = _parse_status(get("status"))
        except (EmailNotValidError, ValueError) as exc:
            errors.append({"line": line_no, "email": get("email"), "error": str(exc)})
            continue
        if email in seen:
            skipped += 1
            continue
        seen.add(email)

        full_name = get("name")
        if not full_name:
            first_part = get("first_name")
            last_part = get("last_name")
            full_name = f"{first_part} {last_part}".strip()

        row_attrs: dict[str, str] = {}
        for attr_key, col_name in attr_cols:
            val = (row.get(col_name) or "").strip()
            if val:
                row_attrs[attr_key] = val[:500]

        tags = [t for t in get("tags").replace(";", ",").split(",") if t.strip()]
        tags = [*tags, *default_tags]

        existing = await get_by_email(session, email)
        if existing is None:
            clean_new_tags = [t.strip() for t in tags if t and t.strip()]
            contact = Contact(
                email=email,
                name=full_name,
                source=get("source") or "CSV Import",
                status=status or SubscriptionStatus.SUBSCRIBED,
                attributes=row_attrs,
            )
            _apply_status(contact, contact.status)
            contact.tags = await get_or_create_tags(session, clean_new_tags)
            session.add(contact)
            await session.flush()
            await _fire_contact_events(
                session,
                contact,
                [t.name for t in contact.tags],
                newly_subscribed=contact.status is SubscriptionStatus.SUBSCRIBED,
            )
            created += 1
        elif update_existing:
            was_subscribed = existing.status is SubscriptionStatus.SUBSCRIBED
            previous_tags = {t.lower(): t for t in existing.tag_names}
            if full_name:
                existing.name = full_name
            if row_attrs:
                existing.attributes = {**(existing.attributes or {}), **row_attrs}
            # Never resubscribe someone who opted out just because they appear in an import.
            if status and existing.status is not SubscriptionStatus.UNSUBSCRIBED:
                _apply_status(existing, status)
            added_tag_names: list[str] = []
            if tags:
                merged = {*existing.tag_names, *(t.strip() for t in tags if t and t.strip())}
                existing.tags = await get_or_create_tags(session, sorted(merged))
                added_tag_names = [
                    t.name for t in existing.tags if t.name.lower() not in previous_tags
                ]
            await session.flush()
            await _fire_contact_events(
                session,
                existing,
                added_tag_names,
                newly_subscribed=not was_subscribed and existing.status is SubscriptionStatus.SUBSCRIBED,
            )
            updated += 1
        else:
            skipped += 1
        if (created + updated) % 500 == 0:
            await session.flush()
    await session.commit()
    return {"created": created, "updated": updated, "skipped": skipped, "errors": errors[:200]}


def _csv_safe(value: str) -> str:
    # Neutralise spreadsheet formula injection.
    return f"'{value}" if value[:1] in ("=", "+", "-", "@", "\t", "\r") else value


async def export_csv(
    session: AsyncSession,
    *,
    q: str | None = None,
    status: SubscriptionStatus | None = None,
    tag: str | None = None,
    source: str | None = None,
    chunk_size: int = 1000,
) -> AsyncIterator[str]:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(CSV_COLUMNS)
    yield buffer.getvalue()
    base = filtered_query(q=q, status=status, tag=tag, source=source).order_by(Contact.id)
    last_id = ""
    while True:
        rows = list(await session.scalars(base.where(Contact.id > last_id).limit(chunk_size)))
        if not rows:
            break
        buffer.seek(0)
        buffer.truncate()
        for c in rows:
            writer.writerow(
                [
                    c.email,
                    _csv_safe(c.name),
                    _csv_safe(";".join(c.tag_names)),
                    c.status.value,
                    _csv_safe(c.source),
                    c.created_at.date().isoformat(),
                ]
            )
        yield buffer.getvalue()
        last_id = rows[-1].id
