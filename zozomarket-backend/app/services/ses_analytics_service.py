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
    SesTimePoint,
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


_METRIC_TO_SERIES_KEY: dict[str, str] = {
    "Send": "sent",
    "Delivery": "delivered",
    "Open": "opened",
    "Click": "clicked",
    "Bounce": "bounced",
    "Complaint": "complaint",
}


def _build_time_grid(
    now_utc: dt.datetime, timeframe_hours: int
) -> tuple[dt.datetime, dt.datetime, int, list[dt.datetime], bool]:
    """Return (query_start, query_end, period_seconds, ordered_buckets, is_hourly)."""
    is_hourly = timeframe_hours <= 48
    if is_hourly:
        period = 3600
        hours = max(1, timeframe_hours)
        end_bucket = now_utc.replace(minute=0, second=0, microsecond=0)
        start_bucket = end_bucket - dt.timedelta(hours=hours - 1)
        buckets = [start_bucket + dt.timedelta(hours=i) for i in range(hours)]
        return start_bucket, end_bucket + dt.timedelta(hours=1), period, buckets, True

    period = 86400
    days = max(1, round(timeframe_hours / 24))
    end_bucket = now_utc.replace(hour=0, minute=0, second=0, microsecond=0)
    start_bucket = end_bucket - dt.timedelta(days=days - 1)
    buckets = [start_bucket + dt.timedelta(days=i) for i in range(days)]
    return start_bucket, end_bucket + dt.timedelta(days=1), period, buckets, False


def _align_bucket(
    ts: dt.datetime,
    *,
    is_hourly: bool,
    start_bucket: dt.datetime,
    end_bucket: dt.datetime,
) -> dt.datetime:
    utc_ts = ts.astimezone(dt.UTC) if ts.tzinfo is not None else ts.replace(tzinfo=dt.UTC)
    aligned = (
        utc_ts.replace(minute=0, second=0, microsecond=0)
        if is_hourly
        else utc_ts.replace(hour=0, minute=0, second=0, microsecond=0)
    )
    if aligned < start_bucket:
        return start_bucket
    if aligned > end_bucket:
        return end_bucket
    return aligned


def _format_bucket_label(bucket_dt: dt.datetime, *, is_hourly: bool) -> str:
    if is_hourly:
        return bucket_dt.strftime("%H:%M")
    return f"{bucket_dt.strftime('%b')} {bucket_dt.day}"


def _empty_bucket_map(buckets: list[dt.datetime]) -> dict[dt.datetime, dict[str, float]]:
    return {
        b: {
            "sent": 0.0,
            "delivered": 0.0,
            "opened": 0.0,
            "clicked": 0.0,
            "bounced": 0.0,
            "complaint": 0.0,
        }
        for b in buckets
    }


def _serialize_timeseries(
    buckets: list[dt.datetime],
    bucket_map: dict[dt.datetime, dict[str, float]],
    *,
    is_hourly: bool,
) -> list[SesTimePoint]:
    points: list[SesTimePoint] = []
    for b in buckets:
        row = bucket_map.get(b, {})
        points.append(
            SesTimePoint(
                label=_format_bucket_label(b, is_hourly=is_hourly),
                timestamp=b.isoformat(),
                sent=round(row.get("sent", 0.0)),
                delivered=round(row.get("delivered", 0.0)),
                opened=round(row.get("opened", 0.0)),
                clicked=round(row.get("clicked", 0.0)),
                bounced=round(row.get("bounced", 0.0)),
                complaint=round(row.get("complaint", 0.0)),
            )
        )
    return points


def _query_metric_points(
    client,
    metric_name: str,
    dimensions: list[dict[str, str]],
    start_time: dt.datetime,
    end_time: dt.datetime,
    period: int,
) -> list[tuple[dt.datetime, float]]:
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
        points: list[tuple[dt.datetime, float]] = []
        for point in response.get("Datapoints", []):
            ts = point.get("Timestamp")
            val = float(point.get("Sum", 0.0) or 0.0)
            if isinstance(ts, dt.datetime):
                points.append((ts, val))
            elif val:
                points.append((start_time, val))
        return points
    except ClientError as exc:
        logger.debug("CloudWatch GetMetricStatistics for %s failed: %s", metric_name, exc)
        return []
    except Exception:
        logger.debug("CloudWatch GetMetricStatistics error for %s", metric_name, exc_info=True)
        return []


def _query_dimensions_telemetry(
    client,
    dimension_name: str,
    dimension_values: list[str],
    query_start: dt.datetime,
    query_end: dt.datetime,
    period: int,
    buckets: list[dt.datetime],
    *,
    is_hourly: bool,
) -> tuple[dict[tuple[str, str], int], dict[dt.datetime, dict[str, float]]]:
    """Query CloudWatch sums and time-bucketed datapoints for a list of dimension values."""
    start_bucket = buckets[0]
    end_bucket = buckets[-1]
    bucket_map = _empty_bucket_map(buckets)
    totals: dict[tuple[str, str], int] = {}

    if not dimension_values:
        return totals, bucket_map

    used_batch = False
    if hasattr(client, "get_metric_data") and hasattr(client, "get_paginator"):
        try:
            paginator = client.get_paginator("get_metric_data")
            queries = []
            id_to_pair: dict[str, tuple[str, str]] = {}
            for d_idx, d_val in enumerate(dimension_values):
                for m_idx, m in enumerate(_METRICS):
                    qid = f"s_{d_idx}_{m_idx}"
                    id_to_pair[qid] = (d_val, m)
                    queries.append(
                        {
                            "Id": qid,
                            "MetricStat": {
                                "Metric": {
                                    "Namespace": "AWS/SES",
                                    "MetricName": m,
                                    "Dimensions": [{"Name": dimension_name, "Value": d_val}],
                                },
                                "Period": period,
                                "Stat": "Sum",
                            },
                            "ReturnData": True,
                        }
                    )
            raw_totals: dict[tuple[str, str], float] = {}
            for offset in range(0, len(queries), 500):
                for page in paginator.paginate(
                    MetricDataQueries=queries[offset : offset + 500],
                    StartTime=query_start,
                    EndTime=query_end,
                ):
                    for res in page.get("MetricDataResults", []):
                        pair = id_to_pair.get(res.get("Id", ""))
                        if not pair:
                            continue
                        values = res.get("Values", []) or []
                        timestamps = res.get("Timestamps", []) or []
                        raw_totals[pair] = raw_totals.get(pair, 0.0) + sum(
                            float(v or 0.0) for v in values
                        )
                        series_key = _METRIC_TO_SERIES_KEY.get(pair[1])
                        if series_key:
                            for idx, raw_val in enumerate(values):
                                val = float(raw_val or 0.0)
                                if not val:
                                    continue
                                ts = (
                                    timestamps[idx]
                                    if idx < len(timestamps)
                                    and isinstance(timestamps[idx], dt.datetime)
                                    else end_bucket
                                )
                                aligned = _align_bucket(
                                    ts,
                                    is_hourly=is_hourly,
                                    start_bucket=start_bucket,
                                    end_bucket=end_bucket,
                                )
                                bucket_map[aligned][series_key] += val
            totals = {k: round(v) for k, v in raw_totals.items()}
            used_batch = True
        except Exception:
            used_batch = False
            bucket_map = _empty_bucket_map(buckets)
            totals = {}

    if not used_batch:
        for d_val in dimension_values:
            dims = [{"Name": dimension_name, "Value": d_val}]
            for m in _METRICS:
                pts = _query_metric_points(client, m, dims, query_start, query_end, period)
                totals[(d_val, m)] = round(sum(val for _, val in pts))
                series_key = _METRIC_TO_SERIES_KEY.get(m)
                if series_key:
                    for ts, val in pts:
                        if not val:
                            continue
                        aligned = _align_bucket(
                            ts,
                            is_hourly=is_hourly,
                            start_bucket=start_bucket,
                            end_bucket=end_bucket,
                        )
                        bucket_map[aligned][series_key] += val

    return totals, bucket_map


def _fetch_metrics_sync(
    campaign: str | None, timeframe_hours: int, force_refresh: bool = False
) -> SesAnalyticsResponse:
    client = _get_cloudwatch_client()
    now_utc = dt.datetime.now(dt.UTC)
    query_start, query_end, period, buckets, is_hourly = _build_time_grid(now_utc, timeframe_hours)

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
            timeseries=_serialize_timeseries(
                buckets, _empty_bucket_map(buckets), is_hourly=is_hourly
            ),
        )

    if is_single and campaign:
        camp_val = campaign.strip()
        single_totals, single_buckets = _query_dimensions_telemetry(
            client,
            "campaign",
            [camp_val],
            query_start,
            query_end,
            period,
            buckets,
            is_hourly=is_hourly,
        )

        metrics = SesMetrics(
            send=single_totals.get((camp_val, "Send"), 0),
            delivery=single_totals.get((camp_val, "Delivery"), 0),
            open=single_totals.get((camp_val, "Open"), 0),
            click=single_totals.get((camp_val, "Click"), 0),
            bounce=single_totals.get((camp_val, "Bounce"), 0),
            complaint=single_totals.get((camp_val, "Complaint"), 0),
            reject=single_totals.get((camp_val, "Reject"), 0),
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
            timeseries=_serialize_timeseries(buckets, single_buckets, is_hourly=is_hourly),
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

    batched_counts, overall_buckets = _query_dimensions_telemetry(
        client,
        "campaign",
        campaign_list,
        query_start,
        query_end,
        period,
        buckets,
        is_hourly=is_hourly,
    )

    for c in campaign_list:
        c_send = batched_counts.get((c, "Send"), 0)
        c_deliv = batched_counts.get((c, "Delivery"), 0)
        c_open = batched_counts.get((c, "Open"), 0)
        c_click = batched_counts.get((c, "Click"), 0)
        c_bounce = batched_counts.get((c, "Bounce"), 0)
        c_comp = batched_counts.get((c, "Complaint"), 0)
        c_rej = batched_counts.get((c, "Reject"), 0)

        c_rates = _calculate_rates(c_send, c_deliv, c_open, c_click, c_bounce, c_comp)

        breakdowns.append(
            SesCampaignBreakdown(
                campaign=c,
                sent=c_send,
                delivered=c_deliv,
                opened=c_open,
                clicked=c_click,
                bounced=c_bounce,
                complaint=c_comp,
                deliveryRate=c_rates.deliveryRate,
                openRate=c_rates.openRate,
                clickRate=c_rates.clickRate,
                bounceRate=c_rates.bounceRate,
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
        cfg_totals, cfg_buckets = _query_dimensions_telemetry(
            client,
            "ses:configuration-set",
            [cfg_set],
            query_start,
            query_end,
            period,
            buckets,
            is_hourly=is_hourly,
        )
        cfg_send = cfg_totals.get((cfg_set, "Send"), 0)
        if cfg_send > 0:
            tot_send = cfg_send
            tot_delivery = cfg_totals.get((cfg_set, "Delivery"), 0)
            tot_open = cfg_totals.get((cfg_set, "Open"), 0)
            tot_click = cfg_totals.get((cfg_set, "Click"), 0)
            tot_bounce = cfg_totals.get((cfg_set, "Bounce"), 0)
            tot_complaint = cfg_totals.get((cfg_set, "Complaint"), 0)
            tot_reject = cfg_totals.get((cfg_set, "Reject"), 0)
            overall_buckets = cfg_buckets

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
        timeseries=_serialize_timeseries(buckets, overall_buckets, is_hourly=is_hourly),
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
