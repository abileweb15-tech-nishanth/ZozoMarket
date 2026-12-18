"""Drip sequences: CRUD, trigger matching, enrollment and step execution.

A workflow is a graph of nodes and edges. Each enrollment stores the graph it started with
and a `current_node_id`. Delays set `next_run_at`; the scheduler claims due rows with a
short lease so a restart continues the same step without sending twice.
"""

import datetime as dt
import html as html_lib
import itertools
import logging
import re
import uuid
from collections.abc import Sequence
from typing import Any, Literal

from sqlalchemy import func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.core.exceptions import InvalidStateError, NotFoundError
from app.core.tenancy import workspace_scope
from app.models.account import User, Workspace
from app.models.automation import (
    Automation,
    AutomationEnrollment,
    AutomationStatus,
    AutomationStep,
    EnrollmentStatus,
    NodeKind,
    TriggerType,
)
from app.models.base import utcnow
from app.models.contact import Contact, SubscriptionStatus
from app.models.message import EmailMessage
from app.models.template import EmailTemplate
from app.schemas.automation import AutomationCreate, AutomationUpdate, FlowEdge, FlowNode
from app.services import analytics_service, contact_service, email_service
from app.services.query import ilike, paginate
from app.services.template_service import SAMPLE_VARIABLES, template_html

logger = logging.getLogger(__name__)

LEASE = dt.timedelta(minutes=5)
_DELAY_RE = re.compile(r"(\d+)\s*(minute|min|hour|hr|day|week)s?", re.IGNORECASE)
_UNIT_SECONDS = {"minute": 60, "min": 60, "hour": 3600, "hr": 3600, "day": 86400, "week": 604800}


# --- Node helpers --------------------------------------------------------------------


def normalize_nodes(nodes: Sequence[FlowNode | dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for node in nodes:
        data = node.model_dump() if isinstance(node, FlowNode) else dict(node)
        data["id"] = data.get("id") or uuid.uuid4().hex[:12]
        data["kind"] = NodeKind(data["kind"]).value
        data.setdefault("label", "")
        data.setdefault("config", {})
        data.setdefault("position", {"x": 0, "y": 0})
        out.append(data)
    return out


def normalize_edges(edges: Sequence[FlowEdge | dict[str, Any]]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for edge in edges:
        data = edge.model_dump() if isinstance(edge, FlowEdge) else dict(edge)
        data["id"] = data.get("id") or uuid.uuid4().hex[:12]
        handle = data.get("source_handle") or data.get("sourceHandle")
        data["source_handle"] = handle or None
        data.pop("sourceHandle", None)
        out.append(data)
    return out


def linear_edges(nodes: Sequence[dict[str, Any]]) -> list[dict[str, Any]]:
    """A saved workflow with no edges still runs top to bottom."""
    edges = []
    for source, target in itertools.pairwise(nodes):
        edges.append(
            {
                "id": f"{source['id']}-{target['id']}",
                "source": source["id"],
                "target": target["id"],
                "source_handle": None,
            }
        )
    return edges


def delay_seconds(node: dict[str, Any]) -> int:
    config = node.get("config") or {}
    if "amount" in config:
        unit = str(config.get("unit", "days")).rstrip("s").lower()
        return int(config["amount"]) * _UNIT_SECONDS.get(unit, 86400)
    match = _DELAY_RE.search(node.get("label", ""))
    if match:
        return int(match.group(1)) * _UNIT_SECONDS[match.group(2).lower()]
    return 86400


def delay_until(node: dict[str, Any]) -> dt.datetime | None:
    """Return the fixed wake-up time for an 'until' Wait step, or None for durations.

    Naive datetimes are treated as UTC. Invalid values return None.
    """
    config = node.get("config") or {}
    if config.get("mode") != "until":
        return None
    raw = str(config.get("until") or "").strip()
    if not raw:
        return None
    try:
        moment = dt.datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=dt.UTC)
    return moment.astimezone(dt.UTC)


def _email_node_problems(node: dict[str, Any]) -> str | None:
    config = node.get("config") or {}
    if config.get("templateId"):
        return None
    if not config.get("subject"):
        return f"Add a subject line for '{node.get('label')}'"
    if not (config.get("html") or config.get("body")):
        return f"Choose any template below or write your email HTML for '{node.get('label')}'"
    return None


def graph_problems(automation: Automation) -> list[dict[str, str | None]]:
    nodes = automation.nodes or []
    edges = automation.edges or []
    problems: list[dict[str, str | None]] = []
    triggers = [n for n in nodes if n.get("kind") == NodeKind.TRIGGER.value]
    if len(triggers) != 1:
        problems.append({"node_id": None, "message": "The workflow needs exactly one trigger"})
    ids = {n.get("id") for n in nodes}
    if len(ids) != len(nodes) or None in ids:
        problems.append({"node_id": None, "message": "Every node needs its own id"})
    emails = [n for n in nodes if n.get("kind") == NodeKind.EMAIL.value]
    if not emails:
        problems.append({"node_id": None, "message": "Add at least one email step"})
    for node in emails:
        problem = _email_node_problems(node)
        if problem:
            problems.append({"node_id": node.get("id"), "message": problem})
    for node in nodes:
        if node.get("kind") != NodeKind.DELAY.value:
            continue
        if (node.get("config") or {}).get("mode") == "until":
            if delay_until(node) is None:
                problems.append(
                    {
                        "node_id": node.get("id"),
                        "message": "Pick the date and time this wait should end",
                    }
                )
            continue
        amount = (node.get("config") or {}).get("amount")
        if not isinstance(amount, int | float) or amount <= 0:
            problems.append(
                {"node_id": node.get("id"), "message": "A delay needs an amount greater than zero"}
            )
        unit = str((node.get("config") or {}).get("unit", "")).rstrip("s").lower()
        if unit not in _UNIT_SECONDS:
            problems.append(
                {
                    "node_id": node.get("id"),
                    "message": "A delay unit must be minutes, hours, or days",
                }
            )
    for node in nodes:
        config = node.get("config") or {}
        kind = node.get("kind")
        label = node.get("label") or kind or "Step"
        needs_tag = kind in (NodeKind.ADD_TAG.value, NodeKind.REMOVE_TAG.value) or (
            kind == NodeKind.CONDITION.value
            and config.get("type") in ("has_tag", "not_has_tag")
        )
        if needs_tag and not str(config.get("tag", "")).strip():
            problems.append(
                {"node_id": node.get("id"), "message": f"Step '{label}' needs a tag"}
            )
        if (
            kind == NodeKind.CONDITION.value
            and config.get("type") in ("in_segment", "not_in_segment")
            and not str(config.get("segmentId", "")).strip()
        ):
            problems.append(
                {"node_id": node.get("id"), "message": f"Step '{label}' needs a list / segment"}
            )
        if (
            kind == NodeKind.CONDITION.value
            and config.get("type") in ("field_equals", "field_contains")
            and not str(config.get("field", "")).strip()
        ):
            problems.append(
                {"node_id": node.get("id"), "message": f"Step '{label}' needs a contact field"}
            )
        if kind == NodeKind.UPDATE_FIELD.value and not str(config.get("field", "")).strip():
            problems.append(
                {"node_id": node.get("id"), "message": f"Step '{label}' needs a contact field"}
            )
        if kind == NodeKind.GOAL.value and not str(node.get("label", "")).strip():
            problems.append(
                {"node_id": node.get("id"), "message": "Give this goal step a milestone name"}
            )
    walking = edges or linear_edges(nodes)
    for edge in walking:
        if edge.get("source") not in ids or edge.get("target") not in ids:
            problems.append(
                {"node_id": edge.get("source"), "message": "A connection points at a missing node"}
            )
    if edges:
        for node in nodes:
            if node.get("kind") != NodeKind.CONDITION.value:
                continue
            handles = {e.get("source_handle") for e in edges if e.get("source") == node.get("id")}
            if "true" not in handles or "false" not in handles:
                problems.append(
                    {
                        "node_id": node.get("id"),
                        "message": "A condition needs a true path and a false path",
                    }
                )
        if _has_cycle(nodes, edges):
            problems.append({"node_id": None, "message": "The workflow contains a loop"})
    return problems


def _has_cycle(nodes: Sequence[dict[str, Any]], edges: Sequence[dict[str, Any]]) -> bool:
    outgoing: dict[str, list[str]] = {n["id"]: [] for n in nodes if n.get("id")}
    for edge in edges:
        if edge.get("source") in outgoing and edge.get("target"):
            outgoing[edge["source"]].append(edge["target"])
    visiting: set[str] = set()
    visited: set[str] = set()

    def walk(node_id: str) -> bool:
        if node_id in visiting:
            return True
        if node_id in visited:
            return False
        visiting.add(node_id)
        if any(walk(child) for child in outgoing.get(node_id, [])):
            return True
        visiting.remove(node_id)
        visited.add(node_id)
        return False

    return any(walk(node_id) for node_id in outgoing)


def validate_for_activation(automation: Automation) -> None:
    problems = graph_problems(automation)
    if problems:
        raise InvalidStateError(
            "Workflow is not ready to activate",
            details=[p["message"] for p in problems],
        )


# --- CRUD ---------------------------------------------------------------------------------


async def list_automations(
    session: AsyncSession,
    *,
    q: str | None,
    status: AutomationStatus | None,
    offset: int,
    limit: int,
    sort: str = "updated",
) -> tuple[list[Automation], int]:
    stmt = select(Automation)
    if q:
        stmt = stmt.where(ilike(Automation.name, q))
    if status:
        stmt = stmt.where(Automation.status == status)
    order = {
        "name": Automation.name,
        "created": Automation.created_at.desc(),
        "activity": Automation.enrolled_count.desc(),
    }.get(sort, Automation.updated_at.desc())
    return await paginate(session, stmt.order_by(order), offset=offset, limit=limit)


async def get_automation(session: AsyncSession, automation_id: str) -> Automation:
    automation = await session.get(Automation, automation_id)
    if automation is None:
        raise NotFoundError(f"Automation {automation_id} not found")
    return automation


def _publish(automation: Automation) -> None:
    automation.published_nodes = list(automation.nodes or [])
    automation.published_edges = list(automation.edges or [])


async def create_automation(session: AsyncSession, data: AutomationCreate) -> Automation:
    if not data.nodes:
        trigger_id = str(uuid.uuid4())
        email_id = str(uuid.uuid4())
        nodes = [
            FlowNode(
                id=trigger_id,
                kind=NodeKind.TRIGGER,
                label=data.trigger or "Contact subscribed",
                position={"x": 250, "y": 40},
            ),
            FlowNode(
                id=email_id,
                kind=NodeKind.EMAIL,
                label="Welcome email",
                position={"x": 250, "y": 180},
                config={
                    "subject": "Welcome to our community!",
                    "body": "Thank you for joining us. We are excited to have you on board!",
                },
            ),
        ]
        edges = [FlowEdge(id=str(uuid.uuid4()), source=trigger_id, target=email_id)]
    else:
        nodes = data.nodes
        edges = data.edges

    automation = Automation(
        name=data.name,
        description=data.description,
        trigger=data.trigger,
        trigger_type=data.trigger_type,
        trigger_config=data.trigger_config,
        audience=data.audience,
        status=AutomationStatus.DRAFT,
        nodes=normalize_nodes(nodes),
        edges=normalize_edges(edges),
    )
    session.add(automation)
    await session.commit()
    return automation


async def update_automation(
    session: AsyncSession, automation_id: str, data: AutomationUpdate
) -> Automation:
    automation = await get_automation(session, automation_id)
    changes = data.model_dump(exclude_unset=True)
    if "nodes" in changes:
        changes["nodes"] = normalize_nodes(data.nodes or [])
    if "edges" in changes:
        changes["edges"] = normalize_edges(data.edges or [])
    for key, value in changes.items():
        if value is not None:
            setattr(automation, key, value)
    if automation.status is AutomationStatus.ACTIVE:
        validate_for_activation(automation)
        _publish(automation)
    automation.updated_at = utcnow()
    await session.commit()
    return automation


async def set_status(
    session: AsyncSession, automation_id: str, status: AutomationStatus
) -> Automation:
    automation = await get_automation(session, automation_id)
    if status is AutomationStatus.ACTIVE:
        validate_for_activation(automation)
        _publish(automation)
    automation.status = status
    automation.updated_at = utcnow()
    await session.commit()
    return automation


async def delete_automation(session: AsyncSession, automation_id: str) -> None:
    automation = await get_automation(session, automation_id)
    await session.delete(automation)
    await session.commit()


async def duplicate_automation(session: AsyncSession, automation_id: str) -> Automation:
    src = await get_automation(session, automation_id)
    copy = Automation(
        name=f"{src.name} (copy)"[:200],
        description=src.description,
        trigger=src.trigger,
        trigger_type=src.trigger_type,
        trigger_config=dict(src.trigger_config or {}),
        audience=src.audience,
        status=AutomationStatus.DRAFT,
        nodes=list(src.nodes or []),
        edges=list(src.edges or []),
    )
    session.add(copy)
    await session.commit()
    return copy


# --- Enrollment -----------------------------------------------------------------------------


def _matches(automation: Automation, data: dict[str, Any]) -> bool:
    config = automation.trigger_config or {}
    if automation.trigger_type in (TriggerType.TAG_ADDED, TriggerType.TAG_REMOVED) and config.get("tag"):
        return str(config["tag"]).strip().lower() == str(data.get("tag", "")).strip().lower()
    if automation.trigger_type is TriggerType.LIST_ADDED and config.get("segmentId"):
        return config["segmentId"] == data.get("segmentId")
    if automation.trigger_type is TriggerType.FORM_SUBMITTED and config.get("formId"):
        return config["formId"] == data.get("formId")
    if automation.trigger_type is TriggerType.LINK_CLICKED and config.get("urlContains"):
        return str(config["urlContains"]).strip().lower() in str(data.get("url", "")).lower()
    return True


async def matching_contact_ids_for_automation(
    session: AsyncSession, automation: Automation, *, restart: bool = False
) -> list[str]:
    """Return subscribed contact IDs in the workspace that qualify for this automation's trigger."""
    from app.models.contact import Tag, contact_tags
    from app.models.form import FormSubmissionRecord
    from app.models.segment import Segment
    from app.services import segment_service

    wid = automation.workspace_id
    config = automation.trigger_config or {}
    ttype = automation.trigger_type

    with workspace_scope(wid):
        if ttype is TriggerType.CONTACT_SUBSCRIBED:
            return list(
                await session.scalars(
                    select(Contact.id).where(
                        Contact.workspace_id == wid,
                        Contact.status == SubscriptionStatus.SUBSCRIBED,
                    )
                )
            )

        if ttype is TriggerType.TAG_ADDED:
            tag_name = str(config.get("tag") or "").strip()
            stmt = (
                select(Contact.id)
                .join(contact_tags, contact_tags.c.contact_id == Contact.id)
                .where(
                    Contact.workspace_id == wid,
                    Contact.status == SubscriptionStatus.SUBSCRIBED,
                )
            )
            if tag_name:
                stmt = stmt.join(Tag, Tag.id == contact_tags.c.tag_id).where(
                    func.lower(Tag.name) == tag_name.lower()
                )
            return list(await session.scalars(stmt.distinct()))

        if ttype is TriggerType.LIST_ADDED:
            seg_id = str(config.get("segmentId") or "").strip()
            if seg_id:
                seg = await session.get(Segment, seg_id)
                if seg is None or seg.workspace_id != wid:
                    return []
                stmt = (
                    segment_service.segment_query(seg)
                    .where(
                        Contact.workspace_id == wid,
                        Contact.status == SubscriptionStatus.SUBSCRIBED,
                    )
                    .with_only_columns(Contact.id)
                )
                return list(await session.scalars(stmt))
            segments = list(
                await session.scalars(select(Segment).where(Segment.workspace_id == wid))
            )
            matched_ids: set[str] = set()
            for seg in segments:
                stmt = (
                    segment_service.segment_query(seg)
                    .where(
                        Contact.workspace_id == wid,
                        Contact.status == SubscriptionStatus.SUBSCRIBED,
                    )
                    .with_only_columns(Contact.id)
                )
                matched_ids.update(await session.scalars(stmt))
            return list(matched_ids)

        if ttype is TriggerType.FORM_SUBMITTED:
            form_id = str(config.get("formId") or "").strip()
            sub_filters = [FormSubmissionRecord.workspace_id == wid]
            if form_id:
                sub_filters.append(FormSubmissionRecord.form_id == form_id)
            by_contact_id = select(FormSubmissionRecord.contact_id).where(
                *sub_filters, FormSubmissionRecord.contact_id.is_not(None)
            )
            by_email = select(func.lower(FormSubmissionRecord.email)).where(*sub_filters)
            stmt = select(Contact.id).where(
                Contact.workspace_id == wid,
                Contact.status == SubscriptionStatus.SUBSCRIBED,
                or_(
                    Contact.id.in_(by_contact_id),
                    func.lower(Contact.email).in_(by_email),
                ),
            )
            return list(await session.scalars(stmt.distinct()))

        if ttype is TriggerType.LINK_CLICKED:
            url_sub = str(config.get("urlContains") or "").strip().lower()
            msg_filters = [
                EmailMessage.workspace_id == wid,
                EmailMessage.contact_id.is_not(None),
                EmailMessage.first_clicked_at.is_not(None),
            ]
            if url_sub:
                msg_filters.append(
                    func.lower(func.coalesce(EmailMessage.last_clicked_url, "")).contains(url_sub)
                )
            clicked_contacts = select(EmailMessage.contact_id).where(*msg_filters)
            stmt = select(Contact.id).where(
                Contact.workspace_id == wid,
                Contact.status == SubscriptionStatus.SUBSCRIBED,
                Contact.id.in_(clicked_contacts),
            )
            return list(await session.scalars(stmt.distinct()))

        # Event-transition triggers (e.g. TAG_REMOVED, MANUAL): do not mass-enroll workspace
        # contacts on activation. When re-running (restart=True), re-run already-enrolled contacts.
        if restart:
            return list(
                await session.scalars(
                    select(Contact.id)
                    .join(AutomationEnrollment, AutomationEnrollment.contact_id == Contact.id)
                    .where(
                        AutomationEnrollment.automation_id == automation.id,
                        Contact.workspace_id == wid,
                        Contact.status == SubscriptionStatus.SUBSCRIBED,
                    )
                )
            )
        return []


async def evaluate_segment_triggers_for_contact(
    session: AsyncSession, contact: Contact
) -> int:
    """Enroll `contact` into any active `list_added` automations whose segment rules they match."""
    if contact.status is not SubscriptionStatus.SUBSCRIBED:
        return 0
    from app.models.segment import Segment
    from app.services import segment_service

    with workspace_scope(contact.workspace_id):
        automations = list(
            await session.scalars(
                select(Automation).where(
                    Automation.workspace_id == contact.workspace_id,
                    Automation.trigger_type == TriggerType.LIST_ADDED,
                    Automation.status == AutomationStatus.ACTIVE,
                )
            )
        )
        if not automations:
            return 0

        segments_cache: dict[str, Segment] | None = None
        total = 0
        for automation in automations:
            seg_id = str((automation.trigger_config or {}).get("segmentId") or "").strip()
            matched_seg_id: str | None = None
            if seg_id:
                seg = await session.get(Segment, seg_id)
                if seg is not None and seg.workspace_id == contact.workspace_id:
                    hit = await session.scalar(
                        segment_service.segment_query(seg)
                        .where(Contact.id == contact.id)
                        .with_only_columns(Contact.id)
                    )
                    if hit is not None:
                        matched_seg_id = seg.id
            else:
                if segments_cache is None:
                    rows = list(
                        await session.scalars(
                            select(Segment).where(Segment.workspace_id == contact.workspace_id)
                        )
                    )
                    segments_cache = {s.id: s for s in rows}
                for seg in segments_cache.values():
                    hit = await session.scalar(
                        segment_service.segment_query(seg)
                        .where(Contact.id == contact.id)
                        .with_only_columns(Contact.id)
                    )
                    if hit is not None:
                        matched_seg_id = seg.id
                        break

            if matched_seg_id is not None:
                total += await enroll(
                    session,
                    automation,
                    [contact.id],
                    {"event": TriggerType.LIST_ADDED.value, "segmentId": matched_seg_id},
                    require_approval=_requires_approval(automation, TriggerType.LIST_ADDED),
                )
        return total


async def evaluate_segment_triggers_for_segment(
    session: AsyncSession, segment: Any
) -> int:
    """When a segment is created or updated, enroll matching contacts into active list_added flows."""
    from app.services import segment_service

    with workspace_scope(segment.workspace_id):
        automations = list(
            await session.scalars(
                select(Automation).where(
                    Automation.workspace_id == segment.workspace_id,
                    Automation.trigger_type == TriggerType.LIST_ADDED,
                    Automation.status == AutomationStatus.ACTIVE,
                )
            )
        )
        if not automations:
            return 0
        target_autos = [
            a
            for a in automations
            if not str((a.trigger_config or {}).get("segmentId") or "").strip()
            or str((a.trigger_config or {}).get("segmentId")).strip() == segment.id
        ]
        if not target_autos:
            return 0
        contact_ids = list(
            await session.scalars(
                segment_service.segment_query(segment)
                .where(
                    Contact.workspace_id == segment.workspace_id,
                    Contact.status == SubscriptionStatus.SUBSCRIBED,
                )
                .with_only_columns(Contact.id)
            )
        )
        if not contact_ids:
            return 0
        total = 0
        for automation in target_autos:
            total += await enroll(
                session,
                automation,
                contact_ids,
                {"event": TriggerType.LIST_ADDED.value, "segmentId": segment.id},
                require_approval=_requires_approval(automation, TriggerType.LIST_ADDED),
            )
        return total


def _is_pending_approval(enrollment: AutomationEnrollment) -> bool:
    return (
        enrollment.status is EnrollmentStatus.ACTIVE
        and enrollment.next_run_at is None
        and bool((enrollment.context or {}).get("pendingApproval"))
    )


def _requires_approval(automation: Automation, trigger: TriggerType) -> bool:
    config = automation.trigger_config or {}
    if "requireApproval" in config:
        return bool(config["requireApproval"])
    return trigger is TriggerType.CONTACT_SUBSCRIBED


async def enroll(
    session: AsyncSession,
    automation: Automation,
    contact_ids: Sequence[str],
    context: dict[str, Any] | None = None,
    restart: bool = False,
    require_approval: bool = False,
) -> int:
    """Enroll contacts (once per automation, or reset if restart=True). Caller commits."""
    if automation.status is not AutomationStatus.ACTIVE:
        raise InvalidStateError("Only active automations accept enrollments")
    contact_id_list = list(contact_ids)
    if not contact_id_list:
        return 0

    existing_rows = list(
        await session.scalars(
            select(AutomationEnrollment).where(
                AutomationEnrollment.automation_id == automation.id,
                AutomationEnrollment.contact_id.in_(contact_id_list),
            )
        )
    )
    existing_by_contact = {e.contact_id: e for e in existing_rows}

    eligible_contacts = set(
        await session.scalars(
            select(Contact.id).where(
                Contact.id.in_(contact_id_list),
                Contact.status == SubscriptionStatus.SUBSCRIBED,
            )
        )
    )
    now = utcnow()
    graph = {
        "nodes": list(automation.published_nodes or automation.nodes or []),
        "edges": list(automation.published_edges or automation.edges or []),
    }
    start = next(
        (n.get("id") for n in graph["nodes"] if n.get("kind") == NodeKind.TRIGGER.value), None
    )
    if start is None and graph["nodes"]:
        start = graph["nodes"][0].get("id")
    count = 0
    enrolled_now = 0
    for contact_id in eligible_contacts:
        existing = existing_by_contact.get(contact_id)
        base_ctx = {**(context or {}), "graph": graph}
        if require_approval:
            base_ctx["pendingApproval"] = True
            base_ctx["requestedAt"] = now.isoformat()
        if existing:
            if not restart:
                continue
            existing.status = EnrollmentStatus.ACTIVE
            existing.current_node_id = start
            existing.current_step = 0
            existing.next_run_at = None if require_approval else now
            existing.last_message_id = None
            existing.completed_at = None
            existing.context = base_ctx
            count += 1
            if not require_approval:
                enrolled_now += 1
            continue

        try:
            async with session.begin_nested():
                enrollment = AutomationEnrollment(
                    workspace_id=automation.workspace_id,
                    automation_id=automation.id,
                    contact_id=contact_id,
                    current_node_id=start,
                    next_run_at=None if require_approval else now,
                    context=base_ctx,
                )
                session.add(enrollment)
                await session.flush()
                if require_approval:
                    await _log(
                        session,
                        enrollment,
                        start or "",
                        "pending_approval",
                        "Waiting for admin approval before triggering",
                    )
            count += 1
            if not require_approval:
                enrolled_now += 1
        except IntegrityError:
            continue
    if enrolled_now:
        await session.execute(
            update(Automation)
            .where(Automation.id == automation.id)
            .values(enrolled_count=Automation.enrolled_count + enrolled_now)
        )
    return count


async def handle_event(
    session: AsyncSession,
    trigger: TriggerType,
    contact: Contact,
    data: dict[str, Any] | None = None,
) -> int:
    """Enroll `contact` into every active automation listening for `trigger`. Caller commits."""
    data = data or {}
    automations = await session.scalars(
        select(Automation).where(
            Automation.trigger_type == trigger, Automation.status == AutomationStatus.ACTIVE
        )
    )
    total = 0
    for automation in automations:
        if _matches(automation, data):
            total += await enroll(
                session,
                automation,
                [contact.id],
                {"event": trigger.value, **data},
                require_approval=_requires_approval(automation, trigger),
            )
    return total


async def list_pending_approvals(session: AsyncSession) -> list[dict[str, Any]]:
    """List enrollments waiting for admin permission before triggering."""
    rows = (
        await session.execute(
            select(AutomationEnrollment, Automation, Contact)
            .join(Automation, Automation.id == AutomationEnrollment.automation_id)
            .join(Contact, Contact.id == AutomationEnrollment.contact_id)
            .where(
                AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
                AutomationEnrollment.next_run_at.is_(None),
                Automation.status == AutomationStatus.ACTIVE,
            )
            .order_by(AutomationEnrollment.created_at.desc())
        )
    ).all()
    items: list[dict[str, Any]] = []
    for enrollment, automation, contact in rows:
        if not _is_pending_approval(enrollment):
            continue
        items.append(
            {
                "id": enrollment.id,
                "automation_id": automation.id,
                "automation_name": automation.name,
                "trigger_label": automation.trigger or automation.trigger_type.value.replace("_", " ").title(),
                "contact_id": contact.id,
                "contact_name": contact.name or contact.email,
                "contact_email": contact.email,
                "contact_source": contact.source or "Manual",
                "requested_at": enrollment.created_at,
            }
        )
    return items


async def approve_enrollment(session: AsyncSession, enrollment_id: str) -> AutomationEnrollment:
    enrollment = await session.get(AutomationEnrollment, enrollment_id)
    if enrollment is None:
        raise NotFoundError("Approval request not found")
    if not _is_pending_approval(enrollment):
        raise InvalidStateError("This trigger request has already been handled")
    now = utcnow()
    _remember(enrollment, pendingApproval=False, approvedAt=now.isoformat())
    enrollment.next_run_at = now
    await session.execute(
        update(Automation)
        .where(Automation.id == enrollment.automation_id)
        .values(enrolled_count=Automation.enrolled_count + 1)
    )
    await _log(
        session,
        enrollment,
        enrollment.current_node_id or "",
        "approved",
        "Trigger approved by admin",
    )
    await session.commit()
    return enrollment


async def reject_enrollment(session: AsyncSession, enrollment_id: str) -> AutomationEnrollment:
    enrollment = await session.get(AutomationEnrollment, enrollment_id)
    if enrollment is None:
        raise NotFoundError("Approval request not found")
    if not _is_pending_approval(enrollment):
        raise InvalidStateError("This trigger request has already been handled")
    now = utcnow()
    _remember(enrollment, pendingApproval=False, rejectedAt=now.isoformat())
    enrollment.status = EnrollmentStatus.EXITED
    enrollment.next_run_at = None
    enrollment.completed_at = now
    await _log(
        session,
        enrollment,
        enrollment.current_node_id or "",
        "rejected",
        "Trigger rejected by admin",
    )
    await session.commit()
    return enrollment


async def bulk_decide_approvals(
    session: AsyncSession,
    enrollment_ids: Sequence[str],
    decision: Literal["approve", "reject"],
) -> int:
    rows = list(
        await session.scalars(
            select(AutomationEnrollment).where(AutomationEnrollment.id.in_(list(enrollment_ids)))
        )
    )
    now = utcnow()
    affected = 0
    approved_per_auto: dict[str, int] = {}
    for enrollment in rows:
        if not _is_pending_approval(enrollment):
            continue
        if decision == "approve":
            _remember(enrollment, pendingApproval=False, approvedAt=now.isoformat())
            enrollment.next_run_at = now
            approved_per_auto[enrollment.automation_id] = (
                approved_per_auto.get(enrollment.automation_id, 0) + 1
            )
            await _log(
                session,
                enrollment,
                enrollment.current_node_id or "",
                "approved",
                "Trigger approved by admin",
            )
        else:
            _remember(enrollment, pendingApproval=False, rejectedAt=now.isoformat())
            enrollment.status = EnrollmentStatus.EXITED
            enrollment.next_run_at = None
            enrollment.completed_at = now
            await _log(
                session,
                enrollment,
                enrollment.current_node_id or "",
                "rejected",
                "Trigger rejected by admin",
            )
        affected += 1
    for auto_id, inc in approved_per_auto.items():
        await session.execute(
            update(Automation)
            .where(Automation.id == auto_id)
            .values(enrolled_count=Automation.enrolled_count + inc)
        )
    if affected:
        await session.commit()
    return affected


# --- Execution ------------------------------------------------------------------------------


async def _evaluate_condition(
    session: AsyncSession, node: dict[str, Any], enrollment: AutomationEnrollment, contact: Contact
) -> bool:
    """Evaluate a condition node strictly per-recipient using individual email_messages records.

    IMPORTANT: We deliberately do NOT call ses_sync (CloudWatch aggregate metrics) here.
    CloudWatch metrics are workspace-wide aggregates; using them would mark every
    recipient as "opened" the moment *anyone* in the batch opens their email.
    Per-recipient truth comes exclusively from:
      1. The SQS worker (real-time SES Open/Click events -> first_opened_at / first_clicked_at).
      2. The pixel/link tracking endpoints (email_service.personalise injects tracking tokens).
    """
    config = node.get("config") or {}
    kind = config.get("type")
    label = node.get("label", "").lower()
    if not kind:
        kind = "clicked_previous" if "click" in label else "opened_previous"

    # --- Tag-based conditions (no email record needed) ---
    tag = str(config.get("tag", "")).strip().lower()
    contact_tags = {t.lower() for t in contact.tag_names}
    if kind == "has_tag":
        return tag in contact_tags
    if kind == "not_has_tag":
        return tag not in contact_tags

    if kind in ("in_segment", "not_in_segment"):
        seg_id = str(config.get("segmentId", "")).strip()
        if not seg_id:
            return kind == "not_in_segment"
        from app.models.segment import Segment
        from app.services.segment_service import segment_query

        seg = await session.get(Segment, seg_id)
        if seg is None:
            return kind == "not_in_segment"
        matched = (
            await session.scalar(segment_query(seg).where(Contact.id == contact.id).with_only_columns(Contact.id))
        ) is not None
        return matched if kind == "in_segment" else (not matched)

    if kind in ("field_equals", "field_contains"):
        field = str(config.get("field", "")).strip()
        expected = str(config.get("value", "")).strip().lower()
        if not field:
            return False
        if field == "name":
            actual = (contact.name or "").strip().lower()
        elif field == "email":
            actual = (contact.email or "").strip().lower()
        elif field == "source":
            actual = (contact.source or "").strip().lower()
        elif field == "status":
            actual = (contact.status.value or "").strip().lower()
        else:
            actual = str((contact.attributes or {}).get(field, "")).strip().lower()
        if kind == "field_equals":
            return actual == expected
        return bool(expected and expected in actual)

    # --- Email engagement conditions: strictly per-recipient ---
    if not enrollment.last_message_id:
        logger.debug(
            "Condition node %s for enrollment %s: no last_message_id -> False",
            node.get("id"),
            enrollment.id,
        )
        return False
    message = await session.get(EmailMessage, enrollment.last_message_id)
    if message is None:
        logger.warning(
            "Condition node %s: last_message_id %s not found -> False",
            node.get("id"),
            enrollment.last_message_id,
        )
        return False

    if kind in ("opened_previous", "not_opened_previous"):
        # opened = human confirmed open (not a bot pre-scan)
        is_opened = message.first_opened_at is not None and not getattr(
            message, "is_bot_suspected", False
        )
        logger.debug(
            "Condition %s for message %s (contact %s): "
            "first_opened_at=%s, is_bot=%s -> is_opened=%s",
            kind,
            message.id,
            contact.email,
            message.first_opened_at,
            getattr(message, "is_bot_suspected", False),
            is_opened,
        )
        if kind == "opened_previous":
            return is_opened
        return not is_opened  # not_opened_previous

    if kind in ("clicked_previous", "not_clicked_previous"):
        is_clicked = message.first_clicked_at is not None
        logger.debug(
            "Condition %s for message %s (contact %s): first_clicked_at=%s -> is_clicked=%s",
            kind,
            message.id,
            contact.email,
            message.first_clicked_at,
            is_clicked,
        )
        if kind == "clicked_previous":
            return is_clicked
        return not is_clicked  # not_clicked_previous

    logger.warning("Unknown condition type '%s' on node %s -> False", kind, node.get("id"))
    return False


async def _send_node_email(
    session: AsyncSession, automation: Automation, node: dict[str, Any], contact: Contact
) -> EmailMessage:
    config = node.get("config") or {}
    subject = config.get("subject") or ""
    html = config.get("html") or ""
    if not html and config.get("body"):
        paragraphs = str(config["body"]).split("\n\n")
        html = "".join(f"<p>{html_lib.escape(p).replace(chr(10), '<br>')}</p>" for p in paragraphs)
    if config.get("templateId"):
        template = await session.get(EmailTemplate, config["templateId"])
        if template is not None:
            html = html or template_html(template)
            subject = subject or template.subject
    message = EmailMessage(
        workspace_id=automation.workspace_id,
        automation_id=automation.id,
        automation_node_id=node.get("id"),
        contact_id=contact.id,
        to_email=contact.email,
        subject=subject or node.get("label", automation.name),
    )
    session.add(message)
    await session.flush()
    body, rendered_subject, headers = email_service.personalise(
        html=html,
        subject=message.subject,
        contact_id=contact.id,
        name=contact.name,
        email=contact.email,
        attributes=contact.attributes,
        message_id=message.id,
    )
    workspace = await session.get(Workspace, automation.workspace_id)
    from_name = (config.get("from_name") or "").strip()
    from_email = (config.get("from_email") or "").strip()
    reply_to = (config.get("reply_to") or "").strip() or None
    if workspace is not None:
        from app.services.aws_credentials import (
            credentials_from_workspace,
            set_aws_credentials_cache,
        )

        ws_creds = credentials_from_workspace(workspace)
        if ws_creds is not None:
            set_aws_credentials_cache(ws_creds)
        from_name = (workspace.from_name or "").strip() or workspace.name or from_name
        from_email = (workspace.from_email or "").strip() or from_email
        reply_to = ((workspace.reply_to or "").strip() or None) or reply_to
    from_name = from_name or settings.EMAIL_FROM_NAME
    from_email = from_email or settings.EMAIL_FROM_ADDRESS
    try:
        result = await email_service.send_email(
            email_service.OutboundEmail(
                to=contact.email,
                subject=rendered_subject,
                html=body,
                headers=headers,
                from_name=from_name,
                from_email=from_email,
                reply_to=reply_to,
            )
        )
        await analytics_service.record_sent(session, message, result.provider_message_id)
    except email_service.EmailDeliveryError as exc:
        await analytics_service.record_failure(session, message, str(exc), permanent=exc.permanent)
    return message


async def _finish(
    session: AsyncSession, enrollment: AutomationEnrollment, status: EnrollmentStatus
) -> None:
    enrollment.status = status
    enrollment.next_run_at = None
    enrollment.completed_at = utcnow()
    if status is EnrollmentStatus.COMPLETED:
        await session.execute(
            update(Automation)
            .where(Automation.id == enrollment.automation_id)
            .values(completed_count=Automation.completed_count + 1)
        )


def _graph(
    enrollment: AutomationEnrollment, automation: Automation
) -> tuple[dict[str, dict], list[dict], bool]:
    stored = (enrollment.context or {}).get("graph") or {}
    nodes = stored.get("nodes") or automation.published_nodes or automation.nodes or []
    edges = stored.get("edges")
    if edges is None:
        edges = automation.published_edges or automation.edges or []
    explicit = bool(edges)
    by_id = {n["id"]: n for n in nodes if n.get("id")}
    return by_id, list(edges or []) or linear_edges(nodes), explicit


def _follow(edges: Sequence[dict[str, Any]], node_id: str, handle: str | None) -> str | None:
    matches = [e for e in edges if e.get("source") == node_id]
    if handle:
        for edge in matches:
            if edge.get("source_handle") == handle:
                return edge.get("target")
        return None
    for edge in matches:
        if not edge.get("source_handle"):
            return edge.get("target")
    return matches[0].get("target") if len(matches) == 1 else None


def _remember(enrollment: AutomationEnrollment, **values: Any) -> None:
    enrollment.context = {**(enrollment.context or {}), **values}


async def _log(
    session: AsyncSession, enrollment: AutomationEnrollment, node_id: str, action: str, result: str
) -> None:
    session.add(
        AutomationStep(
            workspace_id=enrollment.workspace_id,
            automation_id=enrollment.automation_id,
            enrollment_id=enrollment.id,
            node_id=node_id,
            action=action,
            result=result[:500],
        )
    )


async def _apply_tag(session: AsyncSession, contact: Contact, tag: str, *, remove: bool) -> str:
    name = tag.strip()
    if not name:
        return "No tag was configured"
    with workspace_scope(contact.workspace_id):
        return await _change_tag(session, contact, name, remove=remove)


async def _change_tag(session: AsyncSession, contact: Contact, name: str, *, remove: bool) -> str:
    if remove:
        before = len(contact.tags)
        contact.tags = [item for item in contact.tags if item.name.lower() != name.lower()]
        return f"Removed {name}" if len(contact.tags) < before else f"{name} was not on the contact"
    existing = {item.name.lower() for item in contact.tags}
    if name.lower() in existing:
        return f"{name} was already on the contact"
    contact.tags = [*contact.tags, *(await contact_service.get_or_create_tags(session, [name]))]
    return f"Added {name}"


async def advance(session: AsyncSession, enrollment: AutomationEnrollment) -> None:
    """Run from the current node until a delay, the end, or an exit. Caller commits."""
    automation = await session.get(Automation, enrollment.automation_id)
    contact = await session.get(Contact, enrollment.contact_id)
    if automation is None or contact is None or automation.status is not AutomationStatus.ACTIVE:
        await _finish(session, enrollment, EnrollmentStatus.EXITED)
        return
    by_id, edges, explicit = _graph(enrollment, automation)
    node_id = enrollment.current_node_id
    for _ in range(len(by_id) + 1):
        node = by_id.get(node_id or "")
        if node is None:
            await _finish(session, enrollment, EnrollmentStatus.COMPLETED)
            return
        kind = node.get("kind")
        if kind == NodeKind.END.value:
            await _log(session, enrollment, node["id"], "completed", "Workflow ended")
            await _finish(session, enrollment, EnrollmentStatus.COMPLETED)
            return
        if contact.status is not SubscriptionStatus.SUBSCRIBED and kind == NodeKind.EMAIL.value:
            await _log(session, enrollment, node["id"], "exited", "Contact is not subscribed")
            await _finish(session, enrollment, EnrollmentStatus.EXITED)
            return
        if kind == NodeKind.DELAY.value:
            waited = (enrollment.context or {}).get("delayDone")
            if waited == node["id"]:
                _remember(enrollment, delayDone=None)
                node_id = _follow(edges, node["id"], None)
                enrollment.current_node_id = node_id
                continue
            _remember(enrollment, delayDone=node["id"])
            # Anchor the delay to the previous email's sent_at so timing is
            # consistent across all subscribers regardless of when the scheduler
            # happens to process each individual enrollment row.
            until = delay_until(node)
            if until is not None:
                # Fixed date: if it has already passed, continue on the next tick.
                enrollment.next_run_at = max(utcnow(), until)
            else:
                anchor = utcnow()
                if enrollment.last_message_id:
                    last_msg = await session.get(EmailMessage, enrollment.last_message_id)
                    if last_msg and last_msg.sent_at:
                        anchor = last_msg.sent_at
                enrollment.next_run_at = anchor + dt.timedelta(seconds=delay_seconds(node))
            await _log(
                session,
                enrollment,
                node["id"],
                "delayed",
                f"Wait until {enrollment.next_run_at.isoformat()}",
            )
            return
        if kind == NodeKind.EMAIL.value:
            message = await _send_node_email(session, automation, node, contact)
            enrollment.last_message_id = message.id
            if message.status.value == "sent":
                await session.execute(
                    update(Automation)
                    .where(Automation.id == automation.id)
                    .values(emails_sent=Automation.emails_sent + 1)
                )
            await _log(session, enrollment, node["id"], "email", message.status.value)
        elif kind == NodeKind.CONDITION.value:
            passed = await _evaluate_condition(session, node, enrollment, contact)
            await _log(session, enrollment, node["id"], "condition", "true" if passed else "false")
            node_id = _follow(edges, node["id"], "true" if passed else "false")
            if node_id is None and not explicit:
                if passed:
                    node_id = _follow(edges, node["id"], None)
                else:
                    await _finish(session, enrollment, EnrollmentStatus.EXITED)
                    return
            enrollment.current_node_id = node_id
            enrollment.current_step += 1
            continue
        elif kind == NodeKind.ADD_TAG.value:
            result = await _apply_tag(
                session, contact, str((node.get("config") or {}).get("tag", "")), remove=False
            )
            await _log(session, enrollment, node["id"], "add_tag", result)
            await evaluate_segment_triggers_for_contact(session, contact)
        elif kind == NodeKind.REMOVE_TAG.value:
            result = await _apply_tag(
                session, contact, str((node.get("config") or {}).get("tag", "")), remove=True
            )
            await _log(session, enrollment, node["id"], "remove_tag", result)
        elif kind == NodeKind.UPDATE_FIELD.value:
            cfg = node.get("config") or {}
            field = str(cfg.get("field", "")).strip()
            value = str(cfg.get("value", "")).strip()
            if not field:
                result = "No field was configured"
            elif field == "name":
                contact.name = value[:200]
                contact.updated_at = utcnow()
                result = f"Updated name to {contact.name}"
            elif field == "source":
                contact.source = value[:64]
                contact.updated_at = utcnow()
                result = f"Updated source to {contact.source}"
                await evaluate_segment_triggers_for_contact(session, contact)
            elif field == "status":
                matched_status = next(
                    (s for s in SubscriptionStatus if s.value.lower() == value.lower()),
                    None,
                )
                if matched_status is not None:
                    contact.status = matched_status
                    if matched_status is SubscriptionStatus.UNSUBSCRIBED:
                        contact.unsubscribed_at = contact.unsubscribed_at or utcnow()
                    elif matched_status is SubscriptionStatus.SUBSCRIBED:
                        contact.unsubscribed_at = None
                    contact.updated_at = utcnow()
                    result = f"Updated status to {matched_status.value}"
                    await evaluate_segment_triggers_for_contact(session, contact)
                else:
                    result = f"Invalid status '{value}' (expected Subscribed, Pending, or Unsubscribed)"
            else:
                key = field[:64]
                attrs = dict(contact.attributes or {})
                attrs[key] = value[:500]
                contact.attributes = attrs
                flag_modified(contact, "attributes")
                contact.updated_at = utcnow()
                result = f"Updated {key} to {value[:500]}"
            await _log(session, enrollment, node["id"], "update_field", result)
        elif kind == NodeKind.GOAL.value:
            cfg = node.get("config") or {}
            goal_name = str(node.get("label") or "").strip() or "Goal reached"
            goal_tag = str(cfg.get("tag") or "").strip()
            after_goal = str(cfg.get("afterGoal") or "continue").strip().lower()

            attrs = dict(contact.attributes or {})
            attrs["last_goal"] = goal_name[:200]
            contact.attributes = attrs
            flag_modified(contact, "attributes")
            contact.updated_at = utcnow()

            goal_result = goal_name
            if goal_tag:
                tag_res = await _apply_tag(session, contact, goal_tag, remove=False)
                goal_result = f"{goal_name} ({tag_res})"
                await evaluate_segment_triggers_for_contact(session, contact)

            await _log(session, enrollment, node["id"], "goal", goal_result)
            if after_goal == "exit":
                await _finish(session, enrollment, EnrollmentStatus.COMPLETED)
                return
        else:
            await _log(session, enrollment, node["id"], "started", node.get("label") or kind or "")
        node_id = _follow(edges, node["id"], None)
        enrollment.current_node_id = node_id
        enrollment.current_step += 1
    await _log(session, enrollment, node_id or "", "failed", "The workflow did not finish")
    await _finish(session, enrollment, EnrollmentStatus.FAILED)


async def process_due_enrollments(session: AsyncSession, *, limit: int = 200) -> int:
    now = utcnow()
    candidates = list(
        await session.execute(
            select(AutomationEnrollment.id, AutomationEnrollment.next_run_at)
            .join(Automation, Automation.id == AutomationEnrollment.automation_id)
            .join(Workspace, Workspace.id == Automation.workspace_id)
            .where(
                AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
                AutomationEnrollment.next_run_at <= now,
                Automation.status == AutomationStatus.ACTIVE,
                Workspace.is_suspended.is_(False),
            )
            .order_by(AutomationEnrollment.next_run_at)
            .limit(limit)
        )
    )
    processed = 0
    for enrollment_id, run_at in candidates:
        claimed = await session.execute(
            update(AutomationEnrollment)
            .where(
                AutomationEnrollment.id == enrollment_id,
                AutomationEnrollment.next_run_at == run_at,
            )
            .values(next_run_at=now + LEASE)
        )
        await session.commit()
        if not claimed.rowcount:
            continue
        enrollment = await session.get(AutomationEnrollment, enrollment_id, populate_existing=True)
        if enrollment is None:
            continue
        try:
            from app.core.tenancy import workspace_scope
            from app.services.aws_credentials import load_aws_credentials

            with workspace_scope(enrollment.workspace_id):
                await load_aws_credentials(session, enrollment.workspace_id)
                await advance(session, enrollment)
                await session.commit()
            processed += 1
        except Exception:
            logger.exception("Automation step failed for enrollment %s", enrollment_id)
            await session.rollback()
    return processed


async def list_enrollments(
    session: AsyncSession,
    automation_id: str,
    *,
    offset: int,
    limit: int,
    status: EnrollmentStatus | None = None,
    q: str | None = None,
) -> tuple[list[tuple[AutomationEnrollment, Contact | None]], int]:
    stmt = select(AutomationEnrollment).where(AutomationEnrollment.automation_id == automation_id)
    if status:
        stmt = stmt.where(AutomationEnrollment.status == status)
    if q:
        stmt = stmt.join(Contact, Contact.id == AutomationEnrollment.contact_id).where(
            or_(ilike(Contact.email, q), ilike(Contact.name, q))
        )
    rows, total = await paginate(
        session,
        stmt.order_by(AutomationEnrollment.created_at.desc()),
        offset=offset,
        limit=limit,
    )
    ids = [row.contact_id for row in rows]
    contacts = (
        {
            contact.id: contact
            for contact in await session.scalars(select(Contact).where(Contact.id.in_(ids)))
        }
        if ids
        else {}
    )
    return [(row, contacts.get(row.contact_id)) for row in rows], total


async def list_steps(
    session: AsyncSession,
    automation_id: str,
    *,
    offset: int,
    limit: int,
    action: str | None = None,
    q: str | None = None,
) -> tuple[list[AutomationStep], int]:
    stmt = select(AutomationStep).where(AutomationStep.automation_id == automation_id)
    if action:
        stmt = stmt.where(AutomationStep.action == action)
    if q:
        stmt = (
            stmt.join(AutomationEnrollment, AutomationEnrollment.id == AutomationStep.enrollment_id)
            .join(Contact, Contact.id == AutomationEnrollment.contact_id)
            .where(or_(ilike(Contact.email, q), ilike(Contact.name, q)))
        )
    stmt = stmt.order_by(AutomationStep.created_at.desc())
    return await paginate(session, stmt, offset=offset, limit=limit)


def first_email_in_flow(automation: Automation) -> dict[str, Any] | None:
    """The first Email node reached from the trigger, breadth first along the edges."""
    nodes = automation.nodes or []
    by_id = {n.get("id"): n for n in nodes}
    edges = automation.edges or linear_edges(nodes)
    start = next((n for n in nodes if n.get("kind") == NodeKind.TRIGGER.value), None)
    queue = [start["id"]] if start else [n.get("id") for n in nodes[:1]]
    seen: set[str] = set()
    while queue:
        node_id = queue.pop(0)
        if node_id in seen or node_id not in by_id:
            continue
        seen.add(node_id)
        node = by_id[node_id]
        if node.get("kind") == NodeKind.EMAIL.value:
            return node
        children = [e for e in edges if e.get("source") == node_id]
        children.sort(key=lambda e: 0 if e.get("source_handle") in (None, "", "true") else 1)
        queue.extend(e.get("target") for e in children)
    return None


async def send_test(
    session: AsyncSession, automation_id: str, email: str, node_id: str | None = None
) -> None:
    """Send one email step to one address. Does not enroll anyone."""
    automation = await get_automation(session, automation_id)
    if node_id:
        node = next((n for n in automation.nodes or [] if n.get("id") == node_id), None)
        if node is None or node.get("kind") != NodeKind.EMAIL.value:
            raise InvalidStateError("Save the draft, then pick an email step to test")
    else:
        node = first_email_in_flow(automation)
    if node is None or _email_node_problems(node):
        raise InvalidStateError(
            "Add a subject and content or a template to this email step before sending a test"
        )
    config = node.get("config") or {}
    html = config.get("html") or config.get("body") or ""
    subject = config.get("subject") or ""
    if config.get("templateId"):
        template = await session.get(EmailTemplate, config["templateId"])
        if template is None:
            raise InvalidStateError("The template on this email step no longer exists")
        html = html or template_html(template)
        subject = subject or template.subject
    normalized_email = email.strip().lower()
    contact = await session.scalar(
        select(Contact).where(
            Contact.workspace_id == automation.workspace_id,
            func.lower(Contact.email) == normalized_email,
        )
    )
    recipient_name = ""
    recipient_attrs: dict[str, Any] | None = None
    recipient_contact_id: str | None = None
    if contact is not None:
        recipient_name = contact.name
        recipient_attrs = contact.attributes
        recipient_contact_id = contact.id
    else:
        user = await session.scalar(
            select(User).where(
                User.workspace_id == automation.workspace_id,
                func.lower(User.email) == normalized_email,
            )
        )
        if user is not None and (user.name or "").strip():
            recipient_name = user.name
        else:
            recipient_name = SAMPLE_VARIABLES["name"]

    message = EmailMessage(
        workspace_id=automation.workspace_id,
        automation_id=automation.id,
        to_email=email,
        subject=subject or node.get("label") or automation.name,
    )
    session.add(message)
    await session.flush()
    body, rendered_subject, headers = email_service.personalise(
        html=html,
        subject=message.subject,
        contact_id=recipient_contact_id or message.id,
        name=recipient_name,
        email=email,
        attributes=recipient_attrs,
        message_id=message.id,
    )
    workspace = await session.get(Workspace, automation.workspace_id)
    from_name = (config.get("from_name") or "").strip()
    from_email = (config.get("from_email") or "").strip()
    reply_to = (config.get("reply_to") or "").strip() or None
    if workspace is not None:
        from app.services.aws_credentials import (
            credentials_from_workspace,
            set_aws_credentials_cache,
        )

        ws_creds = credentials_from_workspace(workspace)
        if ws_creds is not None:
            set_aws_credentials_cache(ws_creds)
        from_name = (workspace.from_name or "").strip() or workspace.name or from_name
        from_email = (workspace.from_email or "").strip() or from_email
        reply_to = ((workspace.reply_to or "").strip() or None) or reply_to
    from_name = from_name or settings.EMAIL_FROM_NAME
    from_email = from_email or settings.EMAIL_FROM_ADDRESS
    try:
        result = await email_service.send_email(
            email_service.OutboundEmail(
                to=email,
                subject=f"[Test] {rendered_subject}",
                html=body,
                headers=headers,
                from_name=from_name,
                from_email=from_email,
                reply_to=reply_to,
            )
        )
    except email_service.EmailDeliveryError as exc:
        await session.rollback()
        raise InvalidStateError(f"The test email was not sent: {exc}") from exc
    await analytics_service.record_sent(session, message, result.provider_message_id)
    await session.commit()


async def enrollment_stats(session: AsyncSession, automation_id: str) -> dict[str, int]:
    enrollments = list(
        await session.scalars(
            select(AutomationEnrollment).where(AutomationEnrollment.automation_id == automation_id)
        )
    )
    counts: dict[str, int] = {}
    for row in enrollments:
        key = "pending_approval" if _is_pending_approval(row) else row.status.value
        counts[key] = counts.get(key, 0) + 1
    goal_hits = await session.scalar(
        select(func.count(AutomationStep.id)).where(
            AutomationStep.automation_id == automation_id,
            AutomationStep.action == "goal",
        )
    )
    counts["goals_reached"] = int(goal_hits or 0)
    return counts


async def get_execution_flow(session: AsyncSession, automation_id: str) -> dict[str, Any]:
    automation = await get_automation(session, automation_id)
    enrollments = list(
        await session.scalars(
            select(AutomationEnrollment).where(AutomationEnrollment.automation_id == automation.id)
        )
    )
    steps = list(
        await session.scalars(
            select(AutomationStep)
            .where(AutomationStep.automation_id == automation.id)
            .order_by(AutomationStep.created_at.asc())
        )
    )

    nodes = automation.nodes or []
    node_ids = {n.get("id") for n in nodes if n.get("id")}
    node_states: dict[str, dict[str, Any]] = {
        nid: {
            "is_current": False,
            "is_completed": False,
            "is_skipped": False,
            "active_count": 0,
            "completed_count": 0,
            "last_action": None,
            "last_result": None,
            "next_run_at": None,
            "condition_outcome": None,
            # Per-branch subscriber counts for condition nodes (100+ subscriber visualization)
            "true_count": 0,
            "false_count": 0,
        }
        for nid in node_ids
    }

    for st in steps:
        if st.node_id in node_states:
            state = node_states[st.node_id]
            state["is_completed"] = True
            state["completed_count"] += 1
            state["last_action"] = st.action
            state["last_result"] = st.result
            if st.action == "condition":
                # Track the most recent outcome AND accumulate per-branch subscriber counts
                state["condition_outcome"] = "true" if st.result == "true" else "false"
                if st.result == "true":
                    state["true_count"] += 1
                else:
                    state["false_count"] += 1

    active_count = 0
    completed_count = 0
    for e in enrollments:
        if e.status == EnrollmentStatus.ACTIVE:
            active_count += 1
            if e.current_node_id and e.current_node_id in node_states:
                state = node_states[e.current_node_id]
                state["is_current"] = True
                state["active_count"] += 1
                if e.next_run_at:
                    state["next_run_at"] = e.next_run_at
        elif e.status == EnrollmentStatus.COMPLETED:
            completed_count += 1

    latest_msg = (
        await session.scalars(
            select(EmailMessage)
            .where(EmailMessage.automation_id == automation.id)
            .order_by(EmailMessage.created_at.desc())
            .limit(1)
        )
    ).first()
    latest_msg_info = None
    if latest_msg:
        latest_msg_info = {
            "id": latest_msg.id,
            "to_email": latest_msg.to_email,
            "subject": latest_msg.subject,
            "sent_at": latest_msg.sent_at.isoformat() if latest_msg.sent_at else None,
            "first_opened_at": latest_msg.first_opened_at.isoformat()
            if latest_msg.first_opened_at
            else None,
            "last_opened_at": latest_msg.last_opened_at.isoformat()
            if latest_msg.last_opened_at
            else None,
            "first_clicked_at": latest_msg.first_clicked_at.isoformat()
            if latest_msg.first_clicked_at
            else None,
            "bot_scan_at": latest_msg.bot_scan_at.isoformat() if latest_msg.bot_scan_at else None,
            "is_bot_suspected": latest_msg.is_bot_suspected,
            "is_opened": latest_msg.opened,
            "open_count": latest_msg.open_count,
        }

    return {
        "status": automation.status.value,
        "node_states": node_states,
        "active_count": active_count,
        "completed_count": completed_count,
        "enrolled_count": len(enrollments),
        "latest_message": latest_msg_info,
    }


async def advance_delay(session: AsyncSession, automation_id: str) -> int:
    """Fast-forward active enrollments stuck waiting at a Delay node."""
    now = utcnow()
    active_enrollments = list(
        await session.scalars(
            select(AutomationEnrollment).where(
                AutomationEnrollment.automation_id == automation_id,
                AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
            )
        )
    )
    advanced = 0
    for e in active_enrollments:
        if e.current_node_id:
            e.context = {**(e.context or {}), "delayDone": e.current_node_id}
        e.next_run_at = now
        advanced += 1
        await advance(session, e)
    await session.commit()
    return advanced


async def simulate_message_event(
    session: AsyncSession, automation_id: str, event_type: str = "open"
) -> bool:
    """Mark the latest email message of this automation as opened or clicked."""
    enrollments = list(
        await session.scalars(
            select(AutomationEnrollment)
            .where(AutomationEnrollment.automation_id == automation_id)
            .order_by(AutomationEnrollment.updated_at.desc())
        )
    )
    msg_id = None
    for e in enrollments:
        if e.last_message_id:
            msg_id = e.last_message_id
            break
    if msg_id:
        message = await session.get(EmailMessage, msg_id)
    else:
        message = (
            await session.scalars(
                select(EmailMessage)
                .where(EmailMessage.automation_id == automation_id)
                .order_by(EmailMessage.created_at.desc())
                .limit(1)
            )
        ).first()

    if not message:
        return False
    now = utcnow()
    if event_type == "open":
        message.first_opened_at = now
        message.open_count = (message.open_count or 0) + 1
    elif event_type == "click":
        message.first_clicked_at = now
        message.click_count = (message.click_count or 0) + 1
    await session.commit()
    return True


async def handle_email_opened(session: AsyncSession, message: EmailMessage) -> bool:
    """Invoked when an SQS Open event confirms a specific recipient opened this email."""
    if not message.automation_id or not message.contact_id:
        return False

    enrollment = (
        await session.scalars(
            select(AutomationEnrollment)
            .where(
                AutomationEnrollment.automation_id == message.automation_id,
                AutomationEnrollment.contact_id == message.contact_id,
                AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
            )
            .order_by(AutomationEnrollment.updated_at.desc())
            .limit(1)
        )
    ).first()

    if enrollment and enrollment.current_node_id:
        await _log(
            session,
            enrollment,
            enrollment.current_node_id,
            "opened",
            f"Email '{message.subject}' opened by {message.to_email}",
        )
        logger.info(
            "Logged SQS email open for automation %s, contact %s, node %s",
            message.automation_id,
            message.contact_id,
            enrollment.current_node_id,
        )
        return True
    return False


async def handle_email_clicked(
    session: AsyncSession, message: EmailMessage, url: str | None = None
) -> bool:
    """Invoked when an SQS Click event confirms a recipient clicked a link in this email."""
    if not message.automation_id or not message.contact_id:
        return False

    enrollment = (
        await session.scalars(
            select(AutomationEnrollment)
            .where(
                AutomationEnrollment.automation_id == message.automation_id,
                AutomationEnrollment.contact_id == message.contact_id,
                AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
            )
            .order_by(AutomationEnrollment.updated_at.desc())
            .limit(1)
        )
    ).first()

    if enrollment and enrollment.current_node_id:
        desc = f"Link clicked by {message.to_email}" + (f": {url}" if url else "")
        await _log(
            session,
            enrollment,
            enrollment.current_node_id,
            "clicked",
            desc,
        )
        logger.info(
            "Logged SQS email click for automation %s, contact %s, node %s",
            message.automation_id,
            message.contact_id,
            enrollment.current_node_id,
        )
        return True
    return False
