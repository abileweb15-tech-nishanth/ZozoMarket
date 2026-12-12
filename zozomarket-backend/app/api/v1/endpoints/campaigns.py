import datetime as dt

from fastapi import APIRouter, BackgroundTasks, Query, status

from app.api.deps import DbSession, PageParams
from app.models.campaign import CampaignStatus, CampaignType
from app.models.message import MessageStatus
from app.schemas.campaign import (
    CampaignCreate,
    CampaignDetail,
    CampaignRead,
    CampaignUpdate,
    RecipientEstimate,
    ScheduleRequest,
    TestSendRequest,
)
from app.schemas.common import AffectedCount, ApiResponse, ListResponse, SuccessResponse
from app.schemas.ses_analytics import SesAnalyticsResponse
from app.services import analytics_service, campaign_service, contact_service, ses_analytics_service
from app.workers.jobs import enqueue_campaign_dispatch

router = APIRouter(prefix="/campaigns", tags=["Campaigns"])


@router.get("", response_model=ListResponse[CampaignRead])
async def list_campaigns(
    db: DbSession,
    page: PageParams,
    q: str | None = Query(default=None, max_length=200),
    status_: CampaignStatus | None = Query(default=None, alias="status"),
    type_: CampaignType | None = Query(default=None, alias="type"),
    from_date: dt.date | None = Query(default=None, alias="from"),
    to_date: dt.date | None = Query(default=None, alias="to"),
):
    items, total = await campaign_service.list_campaigns(
        db,
        q=q,
        status=status_,
        type_=type_,
        from_date=from_date,
        to_date=to_date,
        offset=page.offset,
        limit=page.limit,
    )
    return page.response([CampaignRead.from_model(c) for c in items], total)


@router.get("/metrics", response_model=ApiResponse[SesAnalyticsResponse])
async def campaign_metrics(
    campaign: str = Query(default="all", description="Campaign name or 'all'"),
    timeframe: str = Query(default="24h", description="Timeframe e.g. 24h, 7d, 30d, or hours"),
):
    """Retrieve campaign CloudWatch SES metrics and rates."""
    data = await ses_analytics_service.get_ses_analytics(campaign=campaign, timeframe=timeframe)
    return ApiResponse(data=data)


@router.get("/stats", response_model=ApiResponse[dict[str, int]])
async def campaign_status_counts(db: DbSession):
    return ApiResponse(data=await campaign_service.status_counts(db))


@router.get("/estimate", response_model=ApiResponse[RecipientEstimate])
async def estimate_recipients(
    db: DbSession,
    tags: list[str] = Query(default_factory=list),
    segment_id: str | None = Query(default=None, alias="segmentId"),
):
    """Number of subscribed contacts matching `segmentId` or any of `tags` (all subscribers if none)."""
    count = await campaign_service.count_campaign_recipients(
        db, tags=tags, segment_id=segment_id, require_segment=True
    )
    return ApiResponse(
        data=RecipientEstimate(recipients=count, audience_tags=tags, segment_id=segment_id)
    )


@router.post("", response_model=ApiResponse[CampaignDetail], status_code=status.HTTP_201_CREATED)
async def create_campaign(db: DbSession, body: CampaignCreate):
    campaign = await campaign_service.create_campaign(db, body)
    return ApiResponse(data=CampaignDetail.from_model(campaign))


@router.get("/{campaign_id}", response_model=ApiResponse[CampaignDetail])
async def get_campaign(db: DbSession, campaign_id: str):
    return ApiResponse(
        data=CampaignDetail.from_model(await campaign_service.get_campaign(db, campaign_id))
    )


@router.get("/{campaign_id}/report")
async def get_campaign_report(
    db: DbSession,
    campaign_id: str,
    page: PageParams,
    status_: MessageStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=200),
):
    """Individual campaign delivery, engagement, and recipient-level report."""
    from app.schemas.common import CamelModel

    report = await analytics_service.campaign_report(
        db,
        campaign_id,
        message_offset=page.offset,
        message_limit=page.limit,
        message_status=status_.value if status_ else None,
        message_q=q,
    )

    class _ReportMsg(CamelModel):
        id: str
        to_email: str
        status: str
        sent_at: object | None = None
        delivered_at: object | None = None
        opened_at: object | None = None
        clicked_at: object | None = None
        bounced_at: object | None = None
        complained_at: object | None = None
        open_count: int = 0
        click_count: int = 0
        error: str | None = None

    class _CampaignReport(CamelModel):
        id: str
        name: str
        subject: str
        type: str
        status: str
        audience: str
        recipients: int
        scheduled_at: object | None = None
        started_at: object | None = None
        sent_at: object | None = None
        created_at: object
        sent: int
        delivered: int
        opened: int
        clicked: int
        bounced: int
        complaints: int
        unsubscribed: int
        delivery_rate: float
        open_rate: float
        click_rate: float
        bounce_rate: float
        complaint_rate: float
        messages_total: int = 0
        messages_page: int = 1
        messages_page_size: int = 25
        messages_pages: int = 0
        messages: list[_ReportMsg]

    return ApiResponse(data=_CampaignReport(**report))


@router.patch("/{campaign_id}", response_model=ApiResponse[CampaignDetail])
async def update_campaign(db: DbSession, campaign_id: str, body: CampaignUpdate):
    campaign = await campaign_service.update_campaign(db, campaign_id, body)
    return ApiResponse(data=CampaignDetail.from_model(campaign))


@router.delete("/{campaign_id}", response_model=SuccessResponse)
async def delete_campaign(db: DbSession, campaign_id: str):
    await campaign_service.delete_campaign(db, campaign_id)
    return SuccessResponse()


@router.post(
    "/{campaign_id}/duplicate",
    response_model=ApiResponse[CampaignDetail],
    status_code=status.HTTP_201_CREATED,
)
async def duplicate_campaign(db: DbSession, campaign_id: str):
    campaign = await campaign_service.duplicate_campaign(db, campaign_id)
    return ApiResponse(data=CampaignDetail.from_model(campaign))


@router.post("/{campaign_id}/schedule", response_model=ApiResponse[CampaignRead])
async def schedule_campaign(db: DbSession, campaign_id: str, body: ScheduleRequest):
    campaign = await campaign_service.schedule(db, campaign_id, body.scheduled_at)
    return ApiResponse(data=CampaignRead.from_model(campaign))


@router.post("/{campaign_id}/unschedule", response_model=ApiResponse[CampaignRead])
async def unschedule_campaign(db: DbSession, campaign_id: str):
    campaign = await campaign_service.unschedule(db, campaign_id)
    return ApiResponse(data=CampaignRead.from_model(campaign))


@router.post(
    "/{campaign_id}/send",
    response_model=ApiResponse[CampaignRead],
    status_code=status.HTTP_202_ACCEPTED,
)
async def send_campaign(db: DbSession, campaign_id: str, background_tasks: BackgroundTasks):
    """Send now (also used to retry a Failed campaign — already-delivered recipients are
    skipped). Returns 202 immediately; poll the campaign for progress."""
    campaign = await campaign_service.start_send(db, campaign_id)
    enqueue_campaign_dispatch(campaign.id, background_tasks)
    return ApiResponse(data=CampaignRead.from_model(campaign))


@router.post("/{campaign_id}/test", response_model=ApiResponse[AffectedCount])
async def send_test_email(db: DbSession, campaign_id: str, body: TestSendRequest):
    sent = await campaign_service.send_test(db, campaign_id, [str(e) for e in body.emails])
    return ApiResponse(data=AffectedCount(affected=sent))
