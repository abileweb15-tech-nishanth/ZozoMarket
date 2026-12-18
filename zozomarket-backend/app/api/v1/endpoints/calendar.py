import datetime as dt
from collections import defaultdict

from fastapi import APIRouter, Query
from sqlalchemy import and_, func, or_, select

from app.api.deps import DbSession
from app.core.exceptions import AppError
from app.models.automation import (
    Automation,
    AutomationEnrollment,
    AutomationStatus,
    EnrollmentStatus,
    NodeKind,
)
from app.models.base import utcnow
from app.models.campaign import Campaign, CampaignType
from app.schemas.calendar import CalendarDaySummary, CalendarEvent
from app.schemas.common import ApiResponse
from app.services import automation_service, campaign_service

router = APIRouter(prefix="/calendar", tags=["Calendar"])

MAX_RANGE_DAYS = 366


def to_event(c: Campaign) -> CalendarEvent:
    return CalendarEvent.from_campaign(c)


def _range(start: dt.date | None, end: dt.date | None) -> tuple[dt.date, dt.date]:
    today = utcnow().date()
    start = start or today.replace(day=1)
    end = end or (start + dt.timedelta(days=41))
    if end < start:
        raise AppError("end must be on or after start", code="invalid_range")
    if (end - start).days > MAX_RANGE_DAYS:
        raise AppError(f"Range cannot exceed {MAX_RANGE_DAYS} days", code="invalid_range")
    return start, end


def _matches_status_filter(event_status: str, requested: str | None) -> bool:
    if not requested:
        return True
    key = requested.strip().lower()
    val = event_status.strip().lower()
    if key in ("completed", "sent"):
        return val in ("sent", "completed")
    return val == key


async def _automation_calendar_events(
    db: DbSession,
    *,
    start: dt.date,
    end: dt.date,
) -> list[CalendarEvent]:
    start_dt = dt.datetime.combine(start, dt.time.min, tzinfo=dt.UTC)
    end_dt = dt.datetime.combine(end, dt.time.max, tzinfo=dt.UTC)
    now = utcnow()

    automations = list(
        await db.scalars(
            select(Automation).where(Automation.status != AutomationStatus.ARCHIVED)
        )
    )
    if not automations:
        return []

    by_id = {a.id: a for a in automations}
    auto_ids = list(by_id.keys())

    done_col = func.coalesce(AutomationEnrollment.completed_at, AutomationEnrollment.updated_at)
    enrollments = (
        await db.execute(
            select(
                AutomationEnrollment.automation_id,
                AutomationEnrollment.status,
                AutomationEnrollment.next_run_at,
                AutomationEnrollment.completed_at,
                AutomationEnrollment.updated_at,
            ).where(
                AutomationEnrollment.automation_id.in_(auto_ids),
                or_(
                    and_(
                        AutomationEnrollment.status == EnrollmentStatus.ACTIVE,
                        AutomationEnrollment.next_run_at.is_not(None),
                        AutomationEnrollment.next_run_at >= start_dt,
                        AutomationEnrollment.next_run_at <= end_dt,
                    ),
                    and_(
                        AutomationEnrollment.status == EnrollmentStatus.COMPLETED,
                        done_col >= start_dt,
                        done_col <= end_dt,
                    ),
                ),
            )
        )
    ).all()

    events: list[CalendarEvent] = []
    emitted_keys: set[tuple[str, dt.date, str]] = set()
    has_completed_enrollment: set[str] = set()

    # 1. Group active scheduled enrollments (waiting steps) by (automation_id, day)
    scheduled_groups: dict[tuple[str, dt.date], list[dt.datetime]] = defaultdict(list)
    completed_groups: dict[tuple[str, dt.date], list[dt.datetime]] = defaultdict(list)

    for enr_auto_id, enr_status, next_run_at, completed_at, updated_at in enrollments:
        if (
            enr_status == EnrollmentStatus.ACTIVE
            and next_run_at is not None
            and start_dt <= next_run_at <= end_dt
        ):
            scheduled_groups[(enr_auto_id, next_run_at.date())].append(next_run_at)
        if enr_status == EnrollmentStatus.COMPLETED:
            done_at = completed_at or updated_at
            if done_at is not None and start_dt <= done_at <= end_dt:
                has_completed_enrollment.add(enr_auto_id)
                completed_groups[(enr_auto_id, done_at.date())].append(done_at)

    for (aid, day), moments in scheduled_groups.items():
        auto = by_id[aid]
        at = min(moments)
        emitted_keys.add((aid, day, "Scheduled"))
        events.append(
            CalendarEvent(
                id=f"auto-{aid}-sched-{day.isoformat()}",
                title=auto.name,
                date=day,
                time=at.strftime("%H:%M"),
                type=CampaignType.AUTOMATED,
                status="Scheduled",
                kind="automation",
                campaign_id=None,
                automation_id=aid,
                starts_at=at,
                recipients=len(moments),
            )
        )

    for (aid, day), moments in completed_groups.items():
        auto = by_id[aid]
        at = max(moments)
        emitted_keys.add((aid, day, "Completed"))
        events.append(
            CalendarEvent(
                id=f"auto-{aid}-done-{day.isoformat()}",
                title=auto.name,
                date=day,
                time=at.strftime("%H:%M"),
                type=CampaignType.AUTOMATED,
                status="Completed",
                kind="automation",
                campaign_id=None,
                automation_id=aid,
                starts_at=at,
                recipients=len(moments),
            )
        )

    # 2. Check fixed Wait-until date nodes + base automation lifecycle entries
    for auto in automations:
        nodes = (auto.published_nodes if auto.status == AutomationStatus.ACTIVE and auto.published_nodes else auto.nodes) or []
        for node in nodes:
            if node.get("kind") != NodeKind.DELAY.value:
                continue
            until = automation_service.delay_until(node)
            if until is None or not (start_dt <= until <= end_dt):
                continue
            node_status = "Scheduled" if until > now else ("Completed" if auto.completed_count > 0 else auto.status.value)
            key = (auto.id, until.date(), node_status)
            if key in emitted_keys:
                continue
            emitted_keys.add(key)
            events.append(
                CalendarEvent(
                    id=f"auto-{auto.id}-until-{node.get('id', until.date().isoformat())}",
                    title=auto.name,
                    date=until.date(),
                    time=until.strftime("%H:%M"),
                    type=CampaignType.AUTOMATED,
                    status=node_status,
                    kind="automation",
                    campaign_id=None,
                    automation_id=auto.id,
                    starts_at=until,
                    recipients=auto.enrolled_count,
                )
            )

        base_at = auto.updated_at or auto.created_at
        if base_at is not None and start_dt <= base_at <= end_dt:
            day = base_at.date()
            if auto.completed_count > 0 and auto.id not in has_completed_enrollment:
                done_key = (auto.id, day, "Completed")
                if done_key not in emitted_keys:
                    emitted_keys.add(done_key)
                    events.append(
                        CalendarEvent(
                            id=f"auto-{auto.id}-completed",
                            title=auto.name,
                            date=day,
                            time=base_at.strftime("%H:%M"),
                            type=CampaignType.AUTOMATED,
                            status="Completed",
                            kind="automation",
                            campaign_id=None,
                            automation_id=auto.id,
                            starts_at=base_at,
                            recipients=auto.completed_count,
                        )
                    )

            any_on_day = any(aid == auto.id and d == day for (aid, d, _) in emitted_keys)
            if not any_on_day:
                events.append(
                    CalendarEvent(
                        id=f"auto-{auto.id}",
                        title=auto.name,
                        date=day,
                        time=base_at.strftime("%H:%M"),
                        type=CampaignType.AUTOMATED,
                        status=auto.status.value,
                        kind="automation",
                        campaign_id=None,
                        automation_id=auto.id,
                        starts_at=base_at,
                        recipients=auto.enrolled_count,
                    )
                )

    return events


async def _collect_events(
    db: DbSession,
    *,
    start: dt.date,
    end: dt.date,
    type_: CampaignType | None = None,
    status_: str | None = None,
) -> list[CalendarEvent]:
    campaigns = await campaign_service.calendar_campaigns(
        db, start=start, end=end, type_=type_, status=None
    )
    events = [to_event(c) for c in campaigns]

    if type_ is None or type_ == CampaignType.AUTOMATED:
        events.extend(await _automation_calendar_events(db, start=start, end=end))

    if status_:
        events = [e for e in events if _matches_status_filter(e.status, status_)]

    events.sort(key=lambda e: (e.starts_at, e.id))
    return events


@router.get("", response_model=ApiResponse[list[CalendarEvent]])
async def list_events(
    db: DbSession,
    start: dt.date | None = Query(default=None, description="Defaults to first of this month"),
    end: dt.date | None = Query(default=None, description="Defaults to start + 6 weeks"),
    type_: CampaignType | None = Query(default=None, alias="type"),
    status_: str | None = Query(default=None, alias="status"),
):
    start, end = _range(start, end)
    events = await _collect_events(db, start=start, end=end, type_=type_, status_=status_)
    return ApiResponse(data=events)


@router.get("/upcoming", response_model=ApiResponse[list[CalendarEvent]])
async def upcoming_events(db: DbSession, limit: int = Query(default=10, ge=1, le=100)):
    return ApiResponse(data=[to_event(c) for c in await campaign_service.upcoming(db, limit=limit)])


@router.get("/summary", response_model=ApiResponse[list[CalendarDaySummary]])
async def daily_summary(
    db: DbSession,
    start: dt.date | None = None,
    end: dt.date | None = None,
):
    """Per-day dispatch counts for heat-map / month views."""
    start, end = _range(start, end)
    days: dict[dt.date, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for event in await _collect_events(db, start=start, end=end):
        days[event.date][event.status] += 1
    return ApiResponse(
        data=[
            CalendarDaySummary(date=d, total=sum(s.values()), by_status=dict(s))
            for d, s in sorted(days.items())
        ]
    )
