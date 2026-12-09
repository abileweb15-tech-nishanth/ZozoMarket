import datetime as dt
from typing import Literal

from app.models.campaign import Campaign, CampaignType
from app.schemas.common import CamelModel


class CalendarEvent(CamelModel):
    id: str
    title: str
    date: dt.date
    time: str  # "HH:MM" (UTC)
    type: CampaignType
    status: str
    kind: Literal["campaign", "automation"] = "campaign"
    campaign_id: str | None = None
    automation_id: str | None = None
    starts_at: dt.datetime
    recipients: int

    @classmethod
    def from_campaign(cls, c: Campaign) -> "CalendarEvent":
        at = c.effective_at
        return cls(
            id=c.id,
            title=c.name,
            date=at.date(),
            time=at.strftime("%H:%M"),
            type=c.type,
            status=c.status.value,
            kind="campaign",
            campaign_id=c.id,
            automation_id=None,
            starts_at=at,
            recipients=c.recipients,
        )


class CalendarDaySummary(CamelModel):
    date: dt.date
    total: int
    by_status: dict[str, int]
