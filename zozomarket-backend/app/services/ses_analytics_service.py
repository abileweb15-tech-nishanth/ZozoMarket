"""Amazon SES CloudWatch metrics fetching and aggregation service.

Retrieves campaign-level and aggregate email statistics (Send, Delivery, Open,
Click, Bounce, Complaint, Reject) from AWS CloudWatch under namespace 'AWS/SES'.
"""

import asyncio
import datetime as dt
import logging
import re
import time
from typing import Literal

import boto3
from botocore.exceptions import ClientError

from app.core.config import settings
from app.core.tenancy import current_workspace_id
from app.services.aws_credentials import get_aws_credentials
from app.schemas.ses_analytics import (
    SesAnalyticsResponse,
    SesCampaignBreakdown,
    SesMetrics,
    SesRates,
)

logger = logging.getLogger(__name__)

_METRICS = ("Send", "Delivery", "Open", "Click", "Bounce", "Complaint", "Reject")

_CACHE: dict[tuple[str, str, str, int], tuple[float, SesAnalyticsResponse]] = {}
_ACTIVE_CAMPAIGNS_CACHE: dict[tuple[str, str], tuple[float, list[str]]] = {}
_INFLIGHT_LOCKS: dict[tuple[str, str, str, int], asyncio.Lock] = {}
_CAMPAIGNS_LOCK: asyncio.Lock | None = None
_CACHE_TTL_SECONDS = 300.0


def invalidate_cache(workspace_id: str | None = None) -> None:
    """Clear CloudWatch SES analytics caches for one workspace or across all workspaces."""
    if workspace_id is None:
        _CACHE.clear()
        _ACTIVE_CAMPAIGNS_CACHE.clear()
        return
    for key in [k for k in _CACHE if k[0] == workspace_id]:
        _CACHE.pop(key, None)
    for key in [k for k in _ACTIVE_CAMPAIGNS_CACHE if k[0] == workspace_id]:
        _ACTIVE_CAMPAIGNS_CACHE.pop(key, None)


def _active_region() -> str:
    creds = get_aws_credentials()
    return (creds.region if creds else settings.AWS_REGION or "").strip()


def _get_cloudwatch_client():
    creds = get_aws_credentials()
    if creds is None:
        return None
    return boto3.client(
        "cloudwatch",
        region_name=creds.region,
        aws_access_key_id=creds.access_key_id,
        aws_secret_access_key=creds.secret_access_key,
    )


def parse_timeframe(timeframe: str | int | None) -> int:
    """Parse timeframe into integer hours.
    Accepts e.g. '24h', '7d', '30d', '168h', 24, etc. Defaults to 24.
    """
    if timeframe is None:
        return 24
    if isinstance(timeframe, int):
        return max(1, min(2160, timeframe))

    s = str(timeframe).strip().lower()
    if not s:
        return 24

    match = re.match(r"^(\d+)([hd])?$", s)
    if not match:
        return 24

    val = int(match.group(1))
    unit = match.group(2)
    hours = val * 24 if unit == "d" else val
    return max(1, min(2160, hours))


def _discover_active_campaigns_sync() -> list[str]:
    creds = get_aws_credentials()
    default_val = (creds.cloudwatch_dimension_value if creds else "zozomarket").strip()
    client = _get_cloudwatch_client()
    if client is None:
        return [default_val] if default_val else []

    try:
        paginator = client.get_paginator("list_metrics")
        campaigns = set()
        for page in paginator.paginate(Namespace="AWS/SES"):
            for metric in page.get("Metrics", []):
                for dim in metric.get("Dimensions", []):
                    if dim.get("Name") == "campaign":
                        val = (dim.get("Value") or "").strip()
                        if val:
                            campaigns.add(val)
        # Also include default if set
        if default_val:
            campaigns.add(default_val)
        return sorted(campaigns)
    except ClientError as exc:
        logger.warning("CloudWatch ListMetrics failed: %s", exc)
        return [default_val] if default_val else []
    except Exception:
        logger.warning("Error discovering CloudWatch campaigns", exc_info=True)
        return []


def _get_active_campaigns_sync_cached(force_refresh: bool = False) -> list[str]:
    wid = current_workspace_id.get() or ""
    region = _active_region()
    cache_key = (wid, region)
    now = time.monotonic()
    cached = _ACTIVE_CAMPAIGNS_CACHE.get(cache_key)
    if (
        not force_refresh
        and cached is not None
        and cached[1]
        and (now - cached[0] < _CACHE_TTL_SECONDS * 2)
    ):
        return cached[1]
    campaigns = _discover_active_campaigns_sync()
    _ACTIVE_CAMPAIGNS_CACHE[cache_key] = (now, campaigns)
    return campaigns


async def get_active_campaigns(*, force_refresh: bool = False) -> list[str]:
    """Returns active campaign tag names discovered in CloudWatch for the active workspace."""
    global _CAMPAIGNS_LOCK
    wid = current_workspace_id.get() or ""
    region = _active_region()
    cache_key = (wid, region)
    now = time.monotonic()
    cached = _ACTIVE_CAMPAIGNS_CACHE.get(cache_key)
    if (
        not force_refresh
        and cached is not None
        and cached[1]
        and (now - cached[0] < _CACHE_TTL_SECONDS * 2)
    ):
        return cached[1]

    if _CAMPAIGNS_LOCK is None:
        _CAMPAIGNS_LOCK = asyncio.Lock()
    async with _CAMPAIGNS_LOCK:
        return await asyncio.to_thread(_get_active_campaigns_sync_cached, force_refresh)


def _query_metric_sum(
    client,
    metric_name: str,
    dimensions: list[dict[str, str]],
    start_time: dt.datetime,
    end_time: dt.datetime,
    period: int,
) -> int:
    try:
        response = client.get_metric_statistics(
            Namespace="AWS/SES",
            MetricName=metric_name,
            Dimensions=dimensions,
            StartTime=start_time,
            EndTime=end_time,
            Period=period,
            Statistics=["Sum"],
        )
        total = sum(point.get("Sum", 0.0) for point in response.get("Datapoints", []))
        return round(total)
    except ClientError as exc:
        logger.debug("CloudWatch GetMetricStatistics for %s failed: %s", metric_name, exc)
        return 0
    except Exception:
        logger.debug("CloudWatch GetMetricStatistics error for %s", metric_name, exc_info=True)
        return 0


def _calculate_rates(
    send: int, delivery: int, open_: int, click: int, bounce: int, complaint: int
) -> SesRates:
    delivery_rate = round((min(delivery, send) / send) * 100, 1) if send > 0 else 0.0
    # CloudWatch counts total open/click events (repeats included); cap percentage at 100%
    # and measure click rate against delivered emails for consistency with the Dashboard.
    open_rate = round((min(open_, delivery) / delivery) * 100, 1) if delivery > 0 else 0.0
    click_rate = round((min(click, delivery) / delivery) * 100, 1) if delivery > 0 else 0.0
    bounce_rate = round((min(bounce, send) / send) * 100, 1) if send > 0 else 0.0
    complaint_rate = round((min(complaint, delivery) / delivery) * 100, 1) if delivery > 0 else 0.0
    return SesRates(
        deliveryRate=delivery_rate,
        openRate=open_rate,
        clickRate=click_rate,
        bounceRate=bounce_rate,
        complaintRate=complaint_rate,
    )


def _fetch_metrics_sync(
    campaign: str | None, timeframe_hours: int, force_refresh: bool = False
) -> SesAnalyticsResponse:
    client = _get_cloudwatch_client()
    now_utc = dt.datetime.now(dt.UTC)
    start_utc = now_utc - dt.timedelta(hours=timeframe_hours)
    period = max(60, min(86400, timeframe_hours * 3600))

    available = _get_active_campaigns_sync_cached(force_refresh=force_refresh)
    is_single = bool(campaign and campaign.strip().lower() not in ("all", "overall", "*"))

    if client is None:
        # AWS credentials not configured or failed to initialize
        blank_metrics = SesMetrics()
        blank_rates = SesRates()
        mode: Literal["single", "overall"] = "single" if is_single else "overall"
        return SesAnalyticsResponse(
            timeframeHours=timeframe_hours,
            mode=mode,
            campaign=campaign if is_single and campaign else "all",
            availableCampaigns=available,
            metrics=blank_metrics,
            rates=blank_rates,
            breakdown=[],
        )

    if is_single and campaign:
        camp_val = campaign.strip()
        dims = [{"Name": "campaign", "Value": camp_val}]
        m_counts: dict[str, int] = {}
        for m in _METRICS:
            m_counts[m.lower()] = _query_metric_sum(client, m, dims, start_utc, now_utc, period)

        metrics = SesMetrics(
            send=m_counts.get("send", 0),
            delivery=m_counts.get("delivery", 0),
            open=m_counts.get("open", 0),
            click=m_counts.get("click", 0),
            bounce=m_counts.get("bounce", 0),
            complaint=m_counts.get("complaint", 0),
            reject=m_counts.get("reject", 0),
        )
        rates = _calculate_rates(
            metrics.send,
            metrics.delivery,
            metrics.open,
            metrics.click,
            metrics.bounce,
            metrics.complaint,
        )
        return SesAnalyticsResponse(
            timeframeHours=timeframe_hours,
            mode="single",
            campaign=camp_val,
            availableCampaigns=available,
            metrics=metrics,
            rates=rates,
            breakdown=[],
        )

    # Overall Mode: Aggregate across all discovered campaigns
    breakdowns: list[SesCampaignBreakdown] = []
    tot_send = tot_delivery = tot_open = tot_click = tot_bounce = tot_complaint = tot_reject = 0

    creds = get_aws_credentials()
    campaign_list = list(available)
    if not campaign_list:
        default_val = (creds.cloudwatch_dimension_value if creds else "zozomarket").strip()
        if default_val:
            campaign_list = [default_val]

    batched_counts: dict[tuple[str, str], int] | None = None
    if campaign_list and hasattr(client, "get_metric_data"):
        try:
            queries = []
            id_to_pair: dict[str, tuple[str, str]] = {}
            for c_idx, c in enumerate(campaign_list):
                for m_idx, m in enumerate(_METRICS):
                    qid = f"s_{c_idx}_{m_idx}"
                    id_to_pair[qid] = (c, m)
                    queries.append(
                        {
                            "Id": qid,
                            "MetricStat": {
                                "Metric": {
                                    "Namespace": "AWS/SES",
                                    "MetricName": m,
                                    "Dimensions": [{"Name": "campaign", "Value": c}],
                                },
                                "Period": period,
                                "Stat": "Sum",
                            },
                            "ReturnData": True,
                        }
                    )
            batched_counts = {}
            for offset in range(0, len(queries), 500):
                paginator = client.get_paginator("get_metric_data")
                for page in paginator.paginate(
                    MetricDataQueries=queries[offset : offset + 500],
                    StartTime=start_utc,
                    EndTime=now_utc,
                ):
                    for res in page.get("MetricDataResults", []):
                        pair = id_to_pair.get(res.get("Id", ""))
                        if pair:
                            batched_counts[pair] = batched_counts.get(pair, 0) + round(
                                sum(res.get("Values", []))
                            )
        except Exception:
            batched_counts = None

    for c in campaign_list:
        if batched_counts is not None:
            c_send = batched_counts.get((c, "Send"), 0)
            c_deliv = batched_counts.get((c, "Delivery"), 0)
            c_open = batched_counts.get((c, "Open"), 0)
            c_click = batched_counts.get((c, "Click"), 0)
            c_bounce = batched_counts.get((c, "Bounce"), 0)
            c_comp = batched_counts.get((c, "Complaint"), 0)
            c_rej = batched_counts.get((c, "Reject"), 0)
        else:
            dims = [{"Name": "campaign", "Value": c}]
            c_send = _query_metric_sum(client, "Send", dims, start_utc, now_utc, period)
            c_deliv = _query_metric_sum(client, "Delivery", dims, start_utc, now_utc, period)
            c_open = _query_metric_sum(client, "Open", dims, start_utc, now_utc, period)
            c_click = _query_metric_sum(client, "Click", dims, start_utc, now_utc, period)
            c_bounce = _query_metric_sum(client, "Bounce", dims, start_utc, now_utc, period)
            c_comp = _query_metric_sum(client, "Complaint", dims, start_utc, now_utc, period)
            c_rej = _query_metric_sum(client, "Reject", dims, start_utc, now_utc, period)

        c_open_rate = round((min(c_open, c_deliv) / c_deliv) * 100, 1) if c_deliv > 0 else 0.0

        breakdowns.append(
            SesCampaignBreakdown(
                campaign=c,
                sent=c_send,
                delivered=c_deliv,
                opened=c_open,
                clicked=c_click,
                bounced=c_bounce,
                complaint=c_comp,
                openRate=c_open_rate,
            )
        )

        tot_send += c_send
        tot_delivery += c_deliv
        tot_open += c_open
        tot_click += c_click
        tot_bounce += c_bounce
        tot_complaint += c_comp
        tot_reject += c_rej

    # Fallback to configuration set dimension if campaign breakdown produced 0 sends
    cfg_set = (creds.configuration_set if creds else "").strip()
    if tot_send == 0 and cfg_set:
        cfg_dims = [{"Name": "ses:configuration-set", "Value": cfg_set}]
        cfg_send = _query_metric_sum(client, "Send", cfg_dims, start_utc, now_utc, period)
        if cfg_send > 0:
            tot_send = cfg_send
            tot_delivery = _query_metric_sum(
                client, "Delivery", cfg_dims, start_utc, now_utc, period
            )
            tot_open = _query_metric_sum(client, "Open", cfg_dims, start_utc, now_utc, period)
            tot_click = _query_metric_sum(client, "Click", cfg_dims, start_utc, now_utc, period)
            tot_bounce = _query_metric_sum(client, "Bounce", cfg_dims, start_utc, now_utc, period)
            tot_complaint = _query_metric_sum(
                client, "Complaint", cfg_dims, start_utc, now_utc, period
            )
            tot_reject = _query_metric_sum(client, "Reject", cfg_dims, start_utc, now_utc, period)

    metrics = SesMetrics(
        send=tot_send,
        delivery=tot_delivery,
        open=tot_open,
        click=tot_click,
        bounce=tot_bounce,
        complaint=tot_complaint,
        reject=tot_reject,
    )
    rates = _calculate_rates(
        metrics.send,
        metrics.delivery,
        metrics.open,
        metrics.click,
        metrics.bounce,
        metrics.complaint,
    )

    return SesAnalyticsResponse(
        timeframeHours=timeframe_hours,
        mode="overall",
        campaign="all",
        availableCampaigns=available,
        metrics=metrics,
        rates=rates,
        breakdown=breakdowns,
    )


async def get_ses_analytics(
    campaign: str | None = "all",
    timeframe: str | int | None = "24h",
    *,
    force_refresh: bool = False,
) -> SesAnalyticsResponse:
    """Fetch SES CloudWatch analytics with workspace + region-scoped TTL caching and single-flight locking."""
    wid = current_workspace_id.get() or ""
    tf_hours = parse_timeframe(timeframe)
    camp_key = (campaign or "all").strip().lower()
    region = _active_region()

    cache_key = (wid, region, camp_key, tf_hours)
    now = time.monotonic()
    if not force_refresh:
        cached = _CACHE.get(cache_key)
        if cached is not None and (now - cached[0] < _CACHE_TTL_SECONDS):
            return cached[1]

    lock = _INFLIGHT_LOCKS.setdefault(cache_key, asyncio.Lock())
    async with lock:
        if not force_refresh:
            cached = _CACHE.get(cache_key)
            if cached is not None and (time.monotonic() - cached[0] < _CACHE_TTL_SECONDS):
                return cached[1]
        result = await asyncio.to_thread(_fetch_metrics_sync, campaign, tf_hours, force_refresh)
        _CACHE[cache_key] = (time.monotonic(), result)
        return result
