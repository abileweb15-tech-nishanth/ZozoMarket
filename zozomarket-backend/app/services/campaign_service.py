"""Campaign CRUD, send lifecycle, recipient calculation, dispatch and calendar queries.

Lifecycle:   Draft ⇄ Scheduled → Sending → Sent
                                    ↘ Failed → (retry) → Sending

Transitions into `Sending` go through `claim()`, a conditional UPDATE, so only one worker
can ever own a dispatch. Dispatch itself is idempotent: one `EmailMessage` per
(campaign, contact) enforced by a unique constraint, so retries resume where they stopped.
"""

import asyncio
import datetime as dt
import logging
import re
import time
from collections.abc import Sequence

from sqlalchemy import Select, delete, func, or_, select, update
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import AppError, ExternalServiceError, InvalidStateError, NotFoundError
from app.models.account import User, Workspace
from app.models.base import utcnow
from app.models.campaign import EDITABLE_STATUSES, Campaign, CampaignStatus, CampaignType
from app.models.contact import Contact, SubscriptionStatus
from app.models.message import EmailMessage, EmailStatDaily, MessageStatus
from app.models.segment import Segment
from app.models.template import EmailTemplate
from app.schemas.campaign import CampaignCreate, CampaignUpdate
from app.services import (
    analytics_service,
    contact_service,
    email_service,
    segment_service,
    template_service,
)
from app.services.query import ilike, paginate
from app.services.template_service import (
    SAMPLE_VARIABLES,
    brand_blocks,
    contact_variables,
    ensure_preheader,
    render_blocks,
    render_merge_tags,
)

logger = logging.getLogger(__name__)


async def _commit_with_retry(session: AsyncSession, max_retries: int = 5) -> None:
    for attempt in range(max_retries):
        try:
            await session.commit()
            return
        except OperationalError as exc:
            if "database is locked" in str(exc).lower() and attempt < max_retries - 1:
                await asyncio.sleep(0.08 * (attempt + 1))
                continue
            raise


STALE_SENDING_AFTER = dt.timedelta(minutes=15)
SEND_CONCURRENCY = 10


class _AsyncRateLimiter:
    """Simple async pacing limiter for outbound sends (0 = unlimited)."""

    def __init__(self, rate_per_second: float) -> None:
        self._interval = (1.0 / rate_per_second) if rate_per_second > 0 else 0.0
        self._lock = asyncio.Lock()
        self._next_allowed = 0.0

    async def acquire(self) -> None:
        if self._interval <= 0:
            return
        async with self._lock:
            now = time.monotonic()
            wait = self._next_allowed - now
            if wait > 0:
                await asyncio.sleep(wait)
                now = time.monotonic()
            self._next_allowed = max(self._next_allowed, now) + self._interval
_effective_at = func.coalesce(
    Campaign.sent_at, Campaign.started_at, Campaign.scheduled_at, Campaign.created_at
)


# --- Queries -------------------------------------------------------------------------


async def list_campaigns(
    session: AsyncSession,
    *,
    q: str | None,
    status: CampaignStatus | None,
    type_: CampaignType | None,
    from_date: dt.date | None = None,
    to_date: dt.date | None = None,
    offset: int,
    limit: int,
) -> tuple[list[Campaign], int]:
    stmt = select(Campaign)
    if q:
        stmt = stmt.where(or_(ilike(Campaign.name, q), ilike(Campaign.subject, q)))
    if status:
        stmt = stmt.where(Campaign.status == status)
    if type_:
        stmt = stmt.where(Campaign.type == type_)
    if from_date:
        start = dt.datetime.combine(from_date, dt.time.min, tzinfo=dt.UTC)
        stmt = stmt.where(_effective_at >= start)
    if to_date:
        end = dt.datetime.combine(to_date, dt.time.max, tzinfo=dt.UTC)
        stmt = stmt.where(_effective_at <= end)
    stmt = stmt.order_by(_effective_at.desc(), Campaign.id)
    return await paginate(session, stmt, offset=offset, limit=limit)


async def get_campaign(session: AsyncSession, campaign_id: str) -> Campaign:
    campaign = await session.get(Campaign, campaign_id)
    if campaign is None:
        raise NotFoundError(f"Campaign {campaign_id} not found")
    return campaign


async def status_counts(session: AsyncSession) -> dict[str, int]:
    rows = await session.execute(select(Campaign.status, func.count()).group_by(Campaign.status))
    counts = {s.value: 0 for s in CampaignStatus}
    counts.update({status.value: count for status, count in rows.all()})
    return counts


# --- CRUD -------------------------------------------------------------------------------


async def _apply_template(session: AsyncSession, campaign: Campaign, template_id: str) -> None:
    template = await session.get(EmailTemplate, template_id)
    if template is None:
        raise NotFoundError(f"Template {template_id} not found")
    campaign.template_id = template.id
    if not campaign.global_style and getattr(template, "global_style", None):
        campaign.global_style = dict(template.global_style)
    if not campaign.html:
        campaign.html = template.html or render_blocks(
            template.design or [], template.preheader, global_style=template.global_style
        )
    if not campaign.design:
        campaign.design = list(template.design or [])
    campaign.subject = campaign.subject or template.subject
    campaign.preheader = campaign.preheader or template.preheader


def _sync_html(campaign: Campaign, html_explicit: bool) -> None:
    if campaign.design and not html_explicit:
        campaign.html = render_blocks(
            campaign.design, campaign.preheader, global_style=campaign.global_style
        )


def _assert_sendable(campaign: Campaign) -> None:
    problems = []
    if not campaign.subject.strip():
        problems.append("subject is required")
    if not campaign.html.strip():
        problems.append("email content (html, design or template) is required")
    if problems:
        raise AppError(
            "Campaign is not ready to send", code="campaign_incomplete", details=problems
        )


async def campaign_recipients_query(
    session: AsyncSession,
    *,
    tags: Sequence[str] | None,
    segment_id: str | None = None,
    require_segment: bool = False,
) -> Select[tuple[Contact]]:
    """Subscribed contacts matching a saved list/segment (if `segment_id` is set) or `tags`."""
    if segment_id:
        segment = await session.get(Segment, segment_id)
        if segment is None:
            if require_segment:
                raise NotFoundError("Segment not found")
            return select(Contact).where(Contact.id == "")
        return segment_service.segment_query(segment).where(
            Contact.status == SubscriptionStatus.SUBSCRIBED
        )
    return contact_service.segment_query(tags)


async def count_campaign_recipients(
    session: AsyncSession,
    *,
    tags: Sequence[str] | None,
    segment_id: str | None = None,
    require_segment: bool = False,
) -> int:
    stmt = await campaign_recipients_query(
        session, tags=tags, segment_id=segment_id, require_segment=require_segment
    )
    return await session.scalar(stmt.with_only_columns(func.count(Contact.id))) or 0


async def create_campaign(session: AsyncSession, data: CampaignCreate) -> Campaign:
    values = data.model_dump(exclude={"scheduled_at", "template_id"}, exclude_none=True)
    if data.design is not None:
        values["design"] = template_service._blocks(data.design)
    if data.global_style is not None:
        values["global_style"] = template_service._style_dict(data.global_style)
    campaign = Campaign(**values)
    campaign.subject = campaign.subject or ""
    campaign.preheader = campaign.preheader or ""
    campaign.html = campaign.html or ""
    campaign.design = campaign.design or []
    campaign.audience_tags = list(dict.fromkeys(data.audience_tags))
    _sync_html(campaign, html_explicit=bool(data.html))
    if data.template_id:
        await _apply_template(session, campaign, data.template_id)
    campaign.recipients = await count_campaign_recipients(
        session,
        tags=campaign.audience_tags,
        segment_id=campaign.segment_id,
        require_segment=bool(campaign.segment_id),
    )
    if data.scheduled_at:
        _validate_schedule_time(data.scheduled_at)
        _assert_sendable(campaign)
        campaign.status = CampaignStatus.SCHEDULED
        campaign.scheduled_at = data.scheduled_at
    session.add(campaign)
    await session.commit()
    return campaign


async def update_campaign(
    session: AsyncSession, campaign_id: str, data: CampaignUpdate
) -> Campaign:
    campaign = await get_campaign(session, campaign_id)
    if campaign.status not in EDITABLE_STATUSES:
        raise InvalidStateError(f"Cannot edit a campaign in status {campaign.status.value}")
    changes = data.model_dump(exclude_unset=True)
    if "design" in changes:
        changes["design"] = template_service._blocks(data.design)
    if "global_style" in changes:
        changes["global_style"] = template_service._style_dict(data.global_style)
    template_id = changes.pop("template_id", None)
    if "segment_id" in changes:
        seg_id = changes.pop("segment_id")
        if seg_id:
            if await session.get(Segment, seg_id) is None:
                raise NotFoundError("Segment not found")
            campaign.segment_id = seg_id
        else:
            campaign.segment_id = None
    for key, value in changes.items():
        if value is not None:
            setattr(campaign, key, value)
    if "design" in changes or "preheader" in changes or "global_style" in changes:
        _sync_html(campaign, html_explicit="html" in changes)
    if template_id:
        await _apply_template(session, campaign, template_id)
    if "audience_tags" in changes or "segment_id" in data.model_fields_set:
        campaign.recipients = await count_campaign_recipients(
            session, tags=campaign.audience_tags, segment_id=campaign.segment_id
        )
    if campaign.status is CampaignStatus.SCHEDULED:
        _assert_sendable(campaign)
    campaign.updated_at = utcnow()
    await session.commit()
    return campaign


async def delete_campaign(session: AsyncSession, campaign_id: str) -> None:
    campaign = await get_campaign(session, campaign_id)
    if campaign.status is CampaignStatus.SENDING:
        raise InvalidStateError("Cannot delete a campaign while it is sending")
    workspace_id = campaign.workspace_id
    await session.execute(
        delete(EmailStatDaily).where(EmailStatDaily.campaign_id == campaign.id)
    )
    await session.delete(campaign)
    await session.commit()
    analytics_service.invalidate_cache(workspace_id)


async def duplicate_campaign(session: AsyncSession, campaign_id: str) -> Campaign:
    src = await get_campaign(session, campaign_id)
    copy = Campaign(
        name=f"{src.name} (copy)"[:200],
        type=src.type,
        audience=src.audience,
        audience_tags=list(src.audience_tags or []),
        segment_id=src.segment_id,
        subject=src.subject,
        preheader=src.preheader,
        from_name=src.from_name,
        from_email=src.from_email,
        reply_to=src.reply_to,
        template_id=src.template_id,
        html=src.html,
        design=list(src.design or []),
        recipients=await count_campaign_recipients(
            session, tags=src.audience_tags, segment_id=src.segment_id
        ),
    )
    session.add(copy)
    await session.commit()
    return copy


# --- Lifecycle ----------------------------------------------------------------------------


def _validate_schedule_time(at: dt.datetime) -> None:
    if at < utcnow() - dt.timedelta(minutes=1):
        raise AppError("scheduledAt must be in the future", code="invalid_schedule")


async def schedule(session: AsyncSession, campaign_id: str, at: dt.datetime) -> Campaign:
    campaign = await get_campaign(session, campaign_id)
    if campaign.status not in EDITABLE_STATUSES:
        raise InvalidStateError(f"Cannot schedule a campaign in status {campaign.status.value}")
    _validate_schedule_time(at)
    _assert_sendable(campaign)
    campaign.status = CampaignStatus.SCHEDULED
    campaign.scheduled_at = at
    campaign.recipients = await count_campaign_recipients(
        session, tags=campaign.audience_tags, segment_id=campaign.segment_id
    )
    await session.commit()
    return campaign


async def unschedule(session: AsyncSession, campaign_id: str) -> Campaign:
    campaign = await get_campaign(session, campaign_id)
    if campaign.status is not CampaignStatus.SCHEDULED:
        raise InvalidStateError("Only scheduled campaigns can be unscheduled")
    campaign.status = CampaignStatus.DRAFT
    campaign.scheduled_at = None
    await session.commit()
    return campaign


async def claim(
    session: AsyncSession, campaign_id: str, from_statuses: Sequence[CampaignStatus]
) -> bool:
    """Atomically move a campaign into Sending. Returns False if someone else won the race."""
    now = utcnow()
    result = await session.execute(
        update(Campaign)
        .where(Campaign.id == campaign_id, Campaign.status.in_(list(from_statuses)))
        .values(status=CampaignStatus.SENDING, started_at=now, failure_reason=None, updated_at=now)
    )
    await session.commit()
    return bool(result.rowcount)


async def start_send(session: AsyncSession, campaign_id: str) -> Campaign:
    """Validate and claim a campaign for immediate sending; caller enqueues the dispatch."""
    campaign = await get_campaign(session, campaign_id)
    if campaign.status not in (*EDITABLE_STATUSES, CampaignStatus.FAILED):
        raise InvalidStateError(f"Cannot send a campaign in status {campaign.status.value}")
    _assert_sendable(campaign)
    if not await claim(session, campaign_id, [*EDITABLE_STATUSES, CampaignStatus.FAILED]):
        raise InvalidStateError("Campaign is already being sent")
    await session.refresh(campaign)
    return campaign


async def claim_due(session: AsyncSession, *, limit: int = 20) -> list[str]:
    """Claim scheduled campaigns whose time has come, plus stalled dispatches to resume."""
    now = utcnow()
    due = list(
        await session.scalars(
            select(Campaign.id)
            .join(Workspace, Workspace.id == Campaign.workspace_id)
            .where(
                Campaign.status == CampaignStatus.SCHEDULED,
                Campaign.scheduled_at <= now,
                Workspace.is_suspended.is_(False),
            )
            .order_by(Campaign.scheduled_at)
            .limit(limit)
        )
    )
    claimed = [cid for cid in due if await claim(session, cid, [CampaignStatus.SCHEDULED])]
    stale = list(
        await session.scalars(
            select(Campaign.id).where(
                Campaign.status == CampaignStatus.SENDING,
                Campaign.updated_at < now - STALE_SENDING_AFTER,
            )
        )
    )
    for cid in stale:
        result = await session.execute(
            update(Campaign)
            .where(
                Campaign.id == cid,
                Campaign.status == CampaignStatus.SENDING,
                Campaign.updated_at < now - STALE_SENDING_AFTER,
            )
            .values(updated_at=now)
        )
        if result.rowcount:
            logger.warning("Resuming stalled dispatch for campaign %s", cid)
            claimed.append(cid)
    await session.commit()
    return claimed


# --- Dispatch -------------------------------------------------------------------------------


def campaign_tag_value(campaign: Campaign) -> str:
    """Generate a clean tag identifier for AWS SES tracking.
    Uses campaign name as a sanitized slug or falls back to campaign id.
    """
    raw_name = (campaign.name or "").strip()
    slug = re.sub(r"[^a-zA-Z0-9_-]", "_", raw_name.lower())
    slug = re.sub(r"_+", "_", slug).strip("_")
    return slug[:100] if slug else f"campaign_{campaign.id}"


def outbound_html(campaign: Campaign, workspace: Workspace | None) -> str:
    design = brand_blocks(campaign.design or [], workspace)
    if design:
        return render_blocks(
            design,
            campaign.preheader,
            global_style=campaign.global_style,
            workspace=workspace,
        )
    return ensure_preheader(campaign.html or "", campaign.preheader)


async def _send_one(
    campaign: Campaign,
    message_id: str,
    contact: Contact,
    sem: asyncio.Semaphore,
    identity: tuple[str, str, str | None],
    html: str,
    rate_limiter: _AsyncRateLimiter | None = None,
) -> tuple[str, str | None, email_service.EmailDeliveryError | None]:
    body, subject, headers = email_service.personalise(
        html=html,
        subject=campaign.subject,
        contact_id=contact.id,
        name=contact.name,
        email=contact.email,
        attributes=contact.attributes,
        message_id=message_id,
    )
    from_name, from_email, reply_to = identity
    tag = campaign_tag_value(campaign)
    email = email_service.OutboundEmail(
        to=contact.email,
        subject=subject,
        html=body,
        headers=headers,
        reply_to=reply_to,
        from_email=from_email,
        from_name=from_name,
        tags={"campaign": tag},
    )
    async with sem:
        try:
            if rate_limiter is not None:
                await rate_limiter.acquire()
            result = await email_service.send_email(email)
            return message_id, result.provider_message_id, None
        except email_service.EmailDeliveryError as exc:
            return message_id, None, exc
        except Exception as exc:  # provider bug / unexpected — record as transient failure
            logger.exception("Unexpected send error for message %s", message_id)
            return message_id, None, email_service.EmailDeliveryError(str(exc))


async def run_dispatch(session: AsyncSession, campaign_id: str) -> None:
    campaign = await session.get(Campaign, campaign_id)
    if campaign is None or campaign.status is not CampaignStatus.SENDING:
        return
    from app.core.tenancy import workspace_scope
    from app.services.aws_credentials import load_aws_credentials

    with workspace_scope(campaign.workspace_id):
        await load_aws_credentials(session, campaign.workspace_id)
        await _run_dispatch_scoped(session, campaign)


async def _run_dispatch_scoped(session: AsyncSession, campaign: Campaign) -> None:
    campaign_id = campaign.id
    logger.info("Dispatching campaign %s (%s)", campaign_id, campaign.name)
    try:
        workspace = await session.get(Workspace, campaign.workspace_id)
        identity = await sending_identity(session, campaign)
        html = outbound_html(campaign, workspace)
        sem = asyncio.Semaphore(SEND_CONCURRENCY)
        rate_limiter = _AsyncRateLimiter(settings.EMAIL_RATE_LIMIT_PER_SECOND)
        already_sent = select(EmailMessage.contact_id).where(
            EmailMessage.campaign_id == campaign.id,
            EmailMessage.contact_id.is_not(None),
            EmailMessage.status != MessageStatus.FAILED,
        )
        recipient_stmt = await campaign_recipients_query(
            session, tags=campaign.audience_tags, segment_id=campaign.segment_id
        )
        last_id = ""
        while True:
            contacts = list(
                await session.scalars(
                    recipient_stmt.where(Contact.id > last_id, Contact.id.not_in(already_sent))
                    .order_by(Contact.id)
                    .limit(settings.SEND_BATCH_SIZE)
                )
            )
            if not contacts:
                break
            last_id = contacts[-1].id

            # Transient failures from an earlier attempt are retried in place.
            retryable = {
                m.contact_id: m
                for m in await session.scalars(
                    select(EmailMessage).where(
                        EmailMessage.campaign_id == campaign.id,
                        EmailMessage.contact_id.in_([c.id for c in contacts]),
                        EmailMessage.status == MessageStatus.FAILED,
                    )
                )
            }
            messages: dict[str, tuple[EmailMessage, Contact]] = {}
            for contact in contacts:
                if contact.id in retryable:
                    message = retryable[contact.id]
                    message.status, message.error = MessageStatus.QUEUED, None
                    messages[message.id] = (message, contact)
                    continue
                try:
                    async with session.begin_nested():
                        message = EmailMessage(
                            workspace_id=campaign.workspace_id,
                            campaign_id=campaign.id,
                            contact_id=contact.id,
                            to_email=contact.email,
                            subject=campaign.subject,
                        )
                        session.add(message)
                    messages[message.id] = (message, contact)
                except IntegrityError:
                    continue  # another worker already handled this recipient
            await _commit_with_retry(session)

            results = await asyncio.gather(
                *(
                    _send_one(campaign, mid, c, sem, identity, html, rate_limiter)
                    for mid, (_, c) in messages.items()
                )
            )
            for message_id, provider_id, error in results:
                message = messages[message_id][0]
                if error is None:
                    await analytics_service.record_sent(session, message, provider_id or "")
                else:
                    await analytics_service.record_failure(
                        session, message, str(error), permanent=error.permanent
                    )
            # Heartbeat so claim_due() does not treat long-running dispatches as stalled.
            await session.execute(
                update(Campaign)
                .where(Campaign.id == campaign.id, Campaign.status == CampaignStatus.SENDING)
                .values(updated_at=utcnow())
            )
            await _commit_with_retry(session)

        totals = await session.execute(
            select(EmailMessage.status, func.count())
            .where(EmailMessage.campaign_id == campaign.id)
            .group_by(EmailMessage.status)
        )
        by_status = {s: c for s, c in totals.all()}
        total = sum(by_status.values())
        failed = by_status.get(MessageStatus.FAILED, 0)
        await session.refresh(campaign)
        campaign.recipients = total
        if total and failed == total:
            campaign.status = CampaignStatus.FAILED
            campaign.failure_reason = "All deliveries failed; check email provider settings"
        else:
            campaign.status = CampaignStatus.SENT
            campaign.failure_reason = f"{failed} of {total} deliveries failed" if failed else None
        campaign.sent_at = utcnow()
        await _commit_with_retry(session)
        logger.info("Campaign %s finished: %s", campaign.id, by_status)
    except Exception as exc:
        logger.exception("Dispatch of campaign %s crashed", campaign_id)
        await session.rollback()
        await session.execute(
            update(Campaign)
            .where(Campaign.id == campaign_id)
            .values(status=CampaignStatus.FAILED, failure_reason=f"Dispatch error: {exc}"[:2000])
        )
        await _commit_with_retry(session)


async def sending_identity(
    session: AsyncSession, campaign: Campaign
) -> tuple[str, str, str | None]:
    """From name, from email, and reply-to. Workspace profile wins over a blank campaign field."""
    workspace = await session.get(Workspace, campaign.workspace_id)
    from_name = (campaign.from_name or "").strip()
    from_email = (campaign.from_email or "").strip()
    reply_to = (campaign.reply_to or "").strip() or None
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
    return (
        from_name or settings.EMAIL_FROM_NAME,
        from_email or settings.EMAIL_FROM_ADDRESS,
        reply_to,
    )


async def _resolve_test_variables(
    session: AsyncSession, workspace_id: str, to_email: str
) -> dict[str, str]:
    """Use real Contact or User details if the test recipient matches a known person."""
    normalized = to_email.strip().lower()
    contact = await session.scalar(
        select(Contact).where(
            Contact.workspace_id == workspace_id,
            func.lower(Contact.email) == normalized,
        )
    )
    if contact is not None:
        variables = contact_variables(contact.name, contact.email, contact.attributes)
        unsub = email_service.unsubscribe_url(contact.id)
        variables["unsubscribe_url"] = unsub
        variables["preferences_url"] = unsub
        return variables

    user = await session.scalar(
        select(User).where(
            User.workspace_id == workspace_id,
            func.lower(User.email) == normalized,
        )
    )
    if user is not None and (user.name or "").strip():
        variables = contact_variables(user.name, user.email)
        variables["unsubscribe_url"] = SAMPLE_VARIABLES["unsubscribe_url"]
        variables["preferences_url"] = SAMPLE_VARIABLES["preferences_url"]
        return variables

    return dict(SAMPLE_VARIABLES)


async def send_test(session: AsyncSession, campaign_id: str, emails: Sequence[str]) -> int:
    campaign = await get_campaign(session, campaign_id)
    _assert_sendable(campaign)
    workspace = await session.get(Workspace, campaign.workspace_id)
    from_name, from_email, reply_to = await sending_identity(session, campaign)
    base_html = outbound_html(campaign, workspace)
    for to in emails:
        variables = await _resolve_test_variables(session, campaign.workspace_id, str(to))
        html = render_merge_tags(base_html, variables)
        subject = "[Test] " + render_merge_tags(campaign.subject, variables, escape=False)
        try:
            tag = f"test_{campaign_tag_value(campaign)}"[:256]
            await email_service.send_email(
                email_service.OutboundEmail(
                    to=str(to),
                    subject=subject,
                    html=html,
                    reply_to=reply_to,
                    from_email=from_email,
                    from_name=from_name,
                    tags={"campaign": tag},
                )
            )
        except email_service.EmailDeliveryError as exc:
            raise ExternalServiceError(str(exc)) from exc
    return len(emails)


# --- Calendar -------------------------------------------------------------------------------


async def calendar_campaigns(
    session: AsyncSession,
    *,
    start: dt.date,
    end: dt.date,
    type_: CampaignType | None = None,
    status: CampaignStatus | None = None,
    limit: int = 1000,
) -> list[Campaign]:
    start_dt = dt.datetime.combine(start, dt.time.min, tzinfo=dt.UTC)
    end_dt = dt.datetime.combine(end, dt.time.max, tzinfo=dt.UTC)
    stmt = select(Campaign).where(_effective_at >= start_dt, _effective_at <= end_dt)
    if type_:
        stmt = stmt.where(Campaign.type == type_)
    if status:
        stmt = stmt.where(Campaign.status == status)
    return list(await session.scalars(stmt.order_by(_effective_at).limit(limit)))


async def upcoming(session: AsyncSession, *, limit: int = 10) -> list[Campaign]:
    now = utcnow()
    stmt = (
        select(Campaign)
        .where(Campaign.status == CampaignStatus.SCHEDULED, Campaign.scheduled_at >= now)
        .order_by(Campaign.scheduled_at)
        .limit(limit)
    )
    return list(await session.scalars(stmt))
