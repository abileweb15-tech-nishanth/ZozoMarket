"""Delivery event recording and analytics aggregation.

Counters are incremented with `SET col = col + n` and first-open/first-click detection uses
conditional UPDATEs, so concurrent tracking hits never double count.
"""

import datetime as dt
import time
from typing import Any, Literal

from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenancy import current_workspace_id
from app.models.base import utcnow
from app.models.campaign import Campaign, CampaignStatus
from app.models.contact import Contact, SubscriptionStatus
from app.models.message import EmailMessage, EmailStatDaily, MessageStatus

_STAT_COLUMNS = ("sent", "delivered", "opens", "clicks", "bounces", "unsubscribes")
MailSource = Literal["all", "campaigns", "automations"]
_CAMPAIGN_COUNTER = {
    "sent": "sent_count",
    "delivered": "delivered_count",
    "opens": "opened_count",
    "clicks": "clicked_count",
    "bounces": "bounced_count",
    "unsubscribes": "unsubscribed_count",
}

# Short-TTL in-memory cache for single-server dashboard/performance analytics.
# Invalidated automatically on stats updates, campaign deletions, and AWS credential changes.
_CACHE: dict[tuple[Any, ...], tuple[float, Any]] = {}
_CACHE_TTL_SECONDS = 60.0


def invalidate_cache(workspace_id: str | None = None) -> None:
    """Drop cached analytics entries for one workspace or across all workspaces."""
    if workspace_id is None:
        _CACHE.clear()
        return
    stale_keys = [k for k in _CACHE if k and k[0] == workspace_id]
    for k in stale_keys:
        _CACHE.pop(k, None)


def _cache_get(key: tuple[Any, ...]) -> Any:
    entry = _CACHE.get(key)
    if entry is None:
        return None
    if time.monotonic() - entry[0] >= _CACHE_TTL_SECONDS:
        _CACHE.pop(key, None)
        return None
    return entry[1]


def _cache_set(key: tuple[Any, ...], value: Any) -> None:
    _CACHE[key] = (time.monotonic(), value)


def _active_aws_region() -> str | None:
    from app.services.aws_credentials import get_aws_credentials

    creds = get_aws_credentials()
    if creds is None:
        return None
    region = (creds.region or "").strip()
    return region or None


def _pct(part: float, whole: float) -> float | None:
    return round(part * 100 / whole, 1) if whole else None


# --- Counter primitives -----------------------------------------------------------


async def bump_stats(
    session: AsyncSession,
    campaign_id: str | None,
    *,
    workspace_id: str | None = None,
    day: dt.date | None = None,
    **increments: int,
) -> None:
    """Increment daily aggregate counters and, for campaign mail, the campaign counters."""
    increments = {k: v for k, v in increments.items() if v}
    if not increments:
        return
    unknown = set(increments) - set(_STAT_COLUMNS)
    if unknown:
        raise ValueError(f"Unknown stat columns: {unknown}")
    day = day or utcnow().date()
    key = campaign_id or ""
    from app.core.tenancy import current_workspace_id

    wid = workspace_id or current_workspace_id.get()
    if wid is None and campaign_id:
        wid = await session.scalar(select(Campaign.workspace_id).where(Campaign.id == campaign_id))
    if wid is None:
        return

    region = _active_aws_region() or ""
    exists = await session.scalar(
        select(EmailStatDaily.id).where(
            EmailStatDaily.workspace_id == wid,
            EmailStatDaily.day == day,
            EmailStatDaily.campaign_id == key,
        )
    )
    if exists is None:
        try:
            async with session.begin_nested():
                session.add(
                    EmailStatDaily(workspace_id=wid, day=day, campaign_id=key, aws_region=region)
                )
        except IntegrityError:
            pass  # created concurrently; fall through to the UPDATE
    values = {c: getattr(EmailStatDaily, c) + n for c, n in increments.items()}
    if region:
        values["aws_region"] = region
    await session.execute(
        update(EmailStatDaily)
        .where(
            EmailStatDaily.workspace_id == wid,
            EmailStatDaily.day == day,
            EmailStatDaily.campaign_id == key,
        )
        .values(values)
    )
    if campaign_id:
        c_values = {
            _CAMPAIGN_COUNTER[c]: getattr(Campaign, _CAMPAIGN_COUNTER[c]) + n
            for c, n in increments.items()
        }
        if region:
            c_values["aws_region"] = region
        await session.execute(
            update(Campaign).where(Campaign.id == campaign_id).values(c_values)
        )
    invalidate_cache(wid)


# --- Event recording ----------------------------------------------------------------


async def record_sent(session: AsyncSession, message: EmailMessage, provider_id: str) -> None:
    now = utcnow()
    message.status = MessageStatus.DELIVERED
    message.provider_message_id = provider_id
    message.sent_at = message.delivered_at = now
    # Providers without delivery webhooks are treated as delivered on acceptance; a later
    # bounce webhook reverses this (see record_bounce).
    await bump_stats(
        session, message.campaign_id, workspace_id=message.workspace_id, sent=1, delivered=1
    )


async def record_failure(
    session: AsyncSession, message: EmailMessage, error: str, *, permanent: bool
) -> None:
    now = utcnow()
    message.error = error[:2000]
    if permanent:
        message.status = MessageStatus.BOUNCED
        message.bounce_type = "hard"
        message.bounced_at = now
        await bump_stats(
            session, message.campaign_id, workspace_id=message.workspace_id, sent=1, bounces=1
        )
    else:
        message.status = MessageStatus.FAILED


async def record_bounce(
    session: AsyncSession, message: EmailMessage, *, bounce_type: str, reason: str | None
) -> None:
    if message.status is MessageStatus.BOUNCED:
        return
    was_delivered = message.status is MessageStatus.DELIVERED
    message.status = MessageStatus.BOUNCED
    message.bounce_type = bounce_type
    message.bounced_at = utcnow()
    message.error = (reason or "")[:2000] or None
    await bump_stats(
        session,
        message.campaign_id,
        workspace_id=message.workspace_id,
        bounces=1,
        delivered=-1 if was_delivered else 0,
    )
    if bounce_type == "hard" and message.contact_id:
        # Protect sender reputation: stop mailing hard-bounced addresses.
        await session.execute(
            update(Contact)
            .where(Contact.id == message.contact_id)
            .values(status=SubscriptionStatus.UNSUBSCRIBED, unsubscribed_at=utcnow())
        )


async def record_open(session: AsyncSession, message_id: str) -> bool:
    """Returns True if this was the first (unique) open."""
    now = utcnow()
    await session.execute(
        update(EmailMessage)
        .where(EmailMessage.id == message_id)
        .values(open_count=EmailMessage.open_count + 1)
    )
    first = await session.execute(
        update(EmailMessage)
        .where(
            EmailMessage.id == message_id,
            EmailMessage.first_opened_at.is_(None),
            EmailMessage.status != MessageStatus.BOUNCED,
        )
        .values(first_opened_at=now)
    )
    if first.rowcount:
        row = (
            await session.execute(
                select(EmailMessage.campaign_id, EmailMessage.workspace_id).where(
                    EmailMessage.id == message_id
                )
            )
        ).one()
        await bump_stats(session, row[0], workspace_id=row[1], opens=1)
    await session.commit()
    return bool(first.rowcount)


async def record_click(session: AsyncSession, message_id: str) -> None:
    now = utcnow()
    await session.execute(
        update(EmailMessage)
        .where(EmailMessage.id == message_id)
        .values(click_count=EmailMessage.click_count + 1)
    )
    first = await session.execute(
        update(EmailMessage)
        .where(EmailMessage.id == message_id, EmailMessage.first_clicked_at.is_(None))
        .values(first_clicked_at=now)
    )
    if first.rowcount:
        row = (
            await session.execute(
                select(EmailMessage.campaign_id, EmailMessage.workspace_id).where(
                    EmailMessage.id == message_id
                )
            )
        ).one()
        await bump_stats(session, row[0], workspace_id=row[1], clicks=1)
        await session.commit()
        # A click proves the email was opened even if the tracking pixel was blocked.
        await record_open(session, message_id)
        return
    await session.commit()


async def record_unsubscribe(
    session: AsyncSession, contact_id: str, message_id: str | None = None
) -> bool:
    contact = await session.get(Contact, contact_id)
    if contact is None:
        return False
    if contact.status is not SubscriptionStatus.UNSUBSCRIBED:
        contact.status = SubscriptionStatus.UNSUBSCRIBED
        contact.unsubscribed_at = utcnow()
        campaign_id = None
        if message_id:
            campaign_id = await session.scalar(
                select(EmailMessage.campaign_id).where(EmailMessage.id == message_id)
            )
        await bump_stats(session, campaign_id, workspace_id=contact.workspace_id, unsubscribes=1)
    await session.commit()
    return True


# --- Queries ----------------------------------------------------------------------------


async def _daily_totals(
    session: AsyncSession,
    start: dt.date,
    end: dt.date,
    campaign_id: str | None = None,
    *,
    source: MailSource = "all",
    refresh: bool = False,
) -> dict[dt.date, dict[str, int]]:
    wid = current_workspace_id.get() or ""
    region = _active_aws_region() or ""
    cache_key = (wid, "daily", region, start.isoformat(), end.isoformat(), campaign_id or "", source)
    if not refresh:
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached

    stmt = (
        select(EmailStatDaily.day, *[func.sum(getattr(EmailStatDaily, c)) for c in _STAT_COLUMNS])
        .where(EmailStatDaily.day >= start, EmailStatDaily.day <= end)
        .group_by(EmailStatDaily.day)
    )
    if campaign_id is not None:
        stmt = stmt.where(EmailStatDaily.campaign_id == campaign_id)
    elif source == "campaigns":
        existing_campaigns = select(Campaign.id)
        stmt = stmt.where(
            EmailStatDaily.campaign_id != "",
            EmailStatDaily.campaign_id.in_(existing_campaigns),
        )
    elif source == "automations":
        stmt = stmt.where(EmailStatDaily.campaign_id == "")
    else:
        # Exclude orphaned stats left behind by deleted campaigns while keeping non-campaign ("") mail.
        existing_campaigns = select(Campaign.id)
        stmt = stmt.where(
            or_(
                EmailStatDaily.campaign_id == "",
                EmailStatDaily.campaign_id.in_(existing_campaigns),
            )
        )
    if region:
        stmt = stmt.where(EmailStatDaily.aws_region == region)
    result: dict[dt.date, dict[str, int]] = {}
    for row in (await session.execute(stmt)).all():
        result[row[0]] = {c: int(v or 0) for c, v in zip(_STAT_COLUMNS, row[1:], strict=True)}
    _cache_set(cache_key, result)
    return result


def _sum(days: dict[dt.date, dict[str, int]]) -> dict[str, int]:
    totals = dict.fromkeys(_STAT_COLUMNS, 0)
    for counters in days.values():
        for c, v in counters.items():
            totals[c] += v
    return totals


async def overview(
    session: AsyncSession,
    start: dt.date,
    end: dt.date,
    *,
    source: MailSource = "all",
    refresh: bool = False,
) -> dict:
    t = _sum(await _daily_totals(session, start, end, source=source, refresh=refresh))
    camp = _sum(await _daily_totals(session, start, end, source="campaigns", refresh=refresh))
    auto = _sum(await _daily_totals(session, start, end, source="automations", refresh=refresh))
    return {
        "start": start,
        "end": end,
        **t,
        "delivery_rate": _pct(t["delivered"], t["sent"]),
        "open_rate": _pct(t["opens"], t["delivered"]),
        "click_rate": _pct(t["clicks"], t["delivered"]),
        "click_to_open_rate": _pct(t["clicks"], t["opens"]),
        "bounce_rate": _pct(t["bounces"], t["sent"]),
        "unsubscribe_rate": _pct(t["unsubscribes"], t["delivered"]),
        "campaign_sent": camp["sent"],
        "campaign_delivered": camp["delivered"],
        "automation_sent": auto["sent"],
        "automation_delivered": auto["delivered"],
    }


async def performance_series(
    session: AsyncSession,
    start: dt.date,
    end: dt.date,
    interval: Literal["day", "week", "month"] = "week",
    campaign_id: str | None = None,
    *,
    source: MailSource = "all",
    refresh: bool = False,
) -> list[dict]:
    """Time series bucketed in Python from the (small) per-day aggregate rows; works the same
    on SQLite and PostgreSQL. Weeks start on Monday."""
    days = await _daily_totals(session, start, end, campaign_id, source=source, refresh=refresh)

    def bucket(d: dt.date) -> dt.date:
        if interval == "day":
            return d
        if interval == "month":
            return d.replace(day=1)
        return d - dt.timedelta(days=d.weekday())

    buckets: dict[dt.date, dict[str, int]] = {}
    cursor = bucket(start)
    while cursor <= end:
        buckets[cursor] = dict.fromkeys(_STAT_COLUMNS, 0)
        if interval == "day":
            cursor += dt.timedelta(days=1)
        elif interval == "week":
            cursor += dt.timedelta(days=7)
        else:
            cursor = (cursor.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
    for day, counters in days.items():
        target = buckets.setdefault(bucket(day), dict.fromkeys(_STAT_COLUMNS, 0))
        for c, v in counters.items():
            target[c] += v

    label_fmt = "%b %Y" if interval == "month" else "%b {d}"
    return [
        {
            "week": period.strftime(label_fmt).replace("{d}", str(period.day)),
            "period_start": period,
            **counters,
        }
        for period, counters in sorted(buckets.items())
    ]


async def campaign_performance(session: AsyncSession, limit: int = 50) -> list[Campaign]:
    stmt = select(Campaign).where(Campaign.sent_count > 0)
    region = _active_aws_region()
    if region:
        stmt = stmt.where(or_(Campaign.aws_region == region, Campaign.aws_region.is_(None)))
    rows = await session.scalars(
        stmt.order_by(func.coalesce(Campaign.sent_at, Campaign.started_at, Campaign.created_at).desc())
        .limit(limit)
    )
    return list(rows)


def _campaign_audience_label(c: Campaign) -> str:
    return (c.audience or "").strip() or (
        ", ".join(c.audience_tags) if c.audience_tags else "All Subscribers"
    )


async def campaign_performance_rows(
    session: AsyncSession,
    limit: int = 50,
    start: dt.date | None = None,
    end: dt.date | None = None,
    *,
    refresh: bool = False,
) -> list[dict]:
    """Return per-campaign performance rows, scoped to [start, end] when date bounds are provided."""
    wid = current_workspace_id.get() or ""
    region = _active_aws_region()
    cache_key = (wid, "campaign_perf", region or "", limit, start, end)
    if not refresh:
        cached = _cache_get(cache_key)
        if cached is not None:
            return cached

    if start is None and end is None:
        campaigns = await campaign_performance(session, limit)
        rows = [
            {
                "id": c.id,
                "name": c.name,
                "audience": _campaign_audience_label(c),
                "type": c.type.value,
                "status": c.status.value,
                "date": c.effective_at.date(),
                "recipients": c.recipients,
                "sent": c.sent_count,
                "delivered": c.delivered_count,
                "opens": c.opened_count,
                "clicks": c.clicked_count,
                "bounces": c.bounced_count,
                "delivery": c.delivery_rate,
                "open": c.open_rate,
                "click": c.click_rate,
            }
            for c in campaigns
        ]
        _cache_set(cache_key, rows)
        return rows

    stat_stmt = (
        select(
            EmailStatDaily.campaign_id,
            *[func.sum(getattr(EmailStatDaily, col)) for col in _STAT_COLUMNS],
        )
        .where(
            EmailStatDaily.day >= start,
            EmailStatDaily.day <= end,
            EmailStatDaily.campaign_id != "",
        )
        .group_by(EmailStatDaily.campaign_id)
    )
    if region:
        stat_stmt = stat_stmt.where(EmailStatDaily.aws_region == region)

    window_stats: dict[str, dict[str, int]] = {}
    for row in (await session.execute(stat_stmt)).all():
        cid = row[0]
        counters = {col: int(val or 0) for col, val in zip(_STAT_COLUMNS, row[1:], strict=True)}
        if any(counters.values()):
            window_stats[cid] = counters

    all_tracked_ids = set(
        (
            await session.scalars(
                select(EmailStatDaily.campaign_id)
                .where(EmailStatDaily.campaign_id != "")
                .distinct()
            )
        ).all()
    )

    camp_stmt = select(Campaign).where(
        or_(Campaign.sent_count > 0, Campaign.id.in_(window_stats.keys()))
    )
    if region:
        camp_stmt = camp_stmt.where(
            or_(Campaign.aws_region == region, Campaign.aws_region.is_(None))
        )
    candidates = list(
        await session.scalars(
            camp_stmt.order_by(
                func.coalesce(Campaign.sent_at, Campaign.started_at, Campaign.created_at).desc()
            )
        )
    )

    scoped_rows: list[dict] = []
    for c in candidates:
        c_date = c.effective_at.date()
        if c.id in window_stats:
            st = window_stats[c.id]
            sent = st["sent"]
            delivered = st["delivered"]
            opens = st["opens"]
            clicks = st["clicks"]
            bounces = st["bounces"]
            delivery_rate = (
                round(min(delivered, sent) * 100 / sent, 1)
                if sent > 0
                else (100.0 if delivered > 0 else None)
            )
            open_rate = round(min(opens, delivered) * 100 / delivered, 1) if delivered > 0 else None
            click_rate = (
                round(min(clicks, delivered) * 100 / delivered, 1) if delivered > 0 else None
            )
        elif c.id not in all_tracked_ids and start <= c_date <= end and c.sent_count > 0:
            sent = c.sent_count
            delivered = c.delivered_count
            opens = c.opened_count
            clicks = c.clicked_count
            bounces = c.bounced_count
            delivery_rate = c.delivery_rate
            open_rate = c.open_rate
            click_rate = c.click_rate
        else:
            continue

        scoped_rows.append(
            {
                "id": c.id,
                "name": c.name,
                "audience": _campaign_audience_label(c),
                "type": c.type.value,
                "status": c.status.value,
                "date": c_date,
                "recipients": c.recipients,
                "sent": sent,
                "delivered": delivered,
                "opens": opens,
                "clicks": clicks,
                "bounces": bounces,
                "delivery": delivery_rate,
                "open": open_rate,
                "click": click_rate,
            }
        )
        if len(scoped_rows) >= limit:
            break

    _cache_set(cache_key, scoped_rows)
    return scoped_rows


async def deliverability(session: AsyncSession, start: dt.date, end: dt.date) -> dict:
    t = _sum(await _daily_totals(session, start, end))
    start_dt = dt.datetime.combine(start, dt.time.min, tzinfo=dt.UTC)
    end_dt = dt.datetime.combine(end, dt.time.max, tzinfo=dt.UTC)
    in_range = and_(EmailMessage.created_at >= start_dt, EmailMessage.created_at <= end_dt)
    bounce_rows = await session.execute(
        select(EmailMessage.bounce_type, func.count())
        .where(in_range, EmailMessage.status == MessageStatus.BOUNCED)
        .group_by(EmailMessage.bounce_type)
    )
    by_type = {k or "hard": v for k, v in bounce_rows.all()}
    failed = await session.scalar(
        select(func.count()).where(in_range, EmailMessage.status == MessageStatus.FAILED)
    )
    unsubscribed = await session.scalar(
        select(func.count()).where(Contact.status == SubscriptionStatus.UNSUBSCRIBED)
    )
    return {
        "sent": t["sent"],
        "delivered": t["delivered"],
        "bounced": t["bounces"],
        "hard_bounces": by_type.get("hard", 0),
        "soft_bounces": by_type.get("soft", 0),
        "failed": failed or 0,
        "delivery_rate": _pct(t["delivered"], t["sent"]),
        "bounce_rate": _pct(t["bounces"], t["sent"]),
        "unsubscribed_contacts": unsubscribed or 0,
    }


# --- Dashboard KPIs ---------------------------------------------------------------------


def _trend(current: float, previous: float) -> float:
    if not previous:
        return 0.0 if not current else 100.0
    return round((current - previous) * 100 / previous, 1)


def _kpi(raw: float, display: str, trend: float, detail: str | None = None) -> dict:
    row = {"value": display, "raw": raw, "trend": trend}
    if detail is not None:
        row["detail"] = detail
    return row


async def dashboard_kpis(
    session: AsyncSession,
    window_days: int = 30,
    *,
    source: MailSource = "all",
    refresh: bool = False,
) -> dict:
    today = utcnow().date()
    cur_start = today - dt.timedelta(days=window_days - 1)
    prev_end = cur_start - dt.timedelta(days=1)
    prev_start = prev_end - dt.timedelta(days=window_days - 1)
    cur = _sum(await _daily_totals(session, cur_start, today, source=source, refresh=refresh))
    prev = _sum(await _daily_totals(session, prev_start, prev_end, source=source, refresh=refresh))

    if source == "all":
        camp_cur = _sum(
            await _daily_totals(session, cur_start, today, source="campaigns", refresh=refresh)
        )
        auto_cur = _sum(
            await _daily_totals(session, cur_start, today, source="automations", refresh=refresh)
        )
        delivered_detail = (
            f"{camp_cur['delivered']:,} campaign · {auto_cur['delivered']:,} automation"
        )
    elif source == "campaigns":
        delivered_detail = "Campaign mail only"
    else:
        delivered_detail = "Automation mail only"

    def rate(t: dict[str, int], num: str, den: str) -> float:
        return _pct(t[num], t[den]) or 0.0

    window_start = dt.datetime.combine(cur_start, dt.time.min, tzinfo=dt.UTC)
    subscribed = (
        await session.scalar(
            select(func.count()).where(Contact.status == SubscriptionStatus.SUBSCRIBED)
        )
        or 0
    )
    subscribed_before = (
        await session.scalar(
            select(func.count()).where(
                Contact.status == SubscriptionStatus.SUBSCRIBED, Contact.created_at < window_start
            )
        )
        or 0
    )
    scheduled = (
        await session.scalar(
            select(func.count()).where(Campaign.status == CampaignStatus.SCHEDULED)
        )
        or 0
    )
    scheduled_new = (
        await session.scalar(
            select(func.count()).where(
                Campaign.status == CampaignStatus.SCHEDULED, Campaign.updated_at >= window_start
            )
        )
        or 0
    )
    rates = {
        "delivery_rate": ("delivered", "sent", f"{cur['delivered']:,} of {cur['sent']:,} sent"),
        "email_open_rate": ("opens", "delivered", f"{cur['opens']:,} opened"),
        "avg_click_rate": ("clicks", "delivered", f"{cur['clicks']:,} clicked"),
    }
    kpis = {
        "emails_delivered": _kpi(
            cur["delivered"],
            f"{cur['delivered']:,}",
            _trend(cur["delivered"], prev["delivered"]),
            delivered_detail,
        ),
        "total_subscribers": _kpi(
            subscribed, f"{subscribed:,}", _trend(subscribed, subscribed_before)
        ),
        "scheduled_campaigns": _kpi(scheduled, str(scheduled), float(scheduled_new)),
    }
    for key, (num, den, detail) in rates.items():
        value = rate(cur, num, den)
        kpis[key] = _kpi(value, f"{value:.1f}%", round(value - rate(prev, num, den), 1), detail)
    return kpis
