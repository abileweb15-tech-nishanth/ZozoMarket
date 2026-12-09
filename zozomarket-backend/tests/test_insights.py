"""Dashboard, analytics, and calendar."""

import datetime as dt

from app.core.config import settings
from app.services.seed import seed_demo_data


async def test_seed_is_disabled(session):
    assert await seed_demo_data(session) is False
    assert await seed_demo_data(session) is False


async def test_dashboard_uses_local_delivery_counts(client):
    data = (await client.get("/api/v1/dashboard/kpis")).json()["data"]
    assert data["emailsDelivered"]["raw"] == 0
    assert data["emailOpenRate"]["value"] == "0.0%"
    assert data["avgClickRate"]["value"] == "0.0%"


async def test_dashboard_uses_workspace_db_and_excludes_deleted_campaigns(client, session, monkeypatch):
    from sqlalchemy import select
    from app.models.account import Workspace
    from app.models.message import EmailStatDaily
    from app.services import analytics_service

    # Even when SES is configured and CloudWatch has shared account-wide counts,
    # the workspace Dashboard must not silently pull shared CloudWatch totals.
    cloudwatch_called = False

    async def fail_if_called(start, end, campaign_name=None):
        nonlocal cloudwatch_called
        cloudwatch_called = True
        return {dt.date.today(): {"sent": 15, "delivered": 15, "opens": 15, "clicks": 4, "bounces": 0, "unsubscribes": 0}}

    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "ses")
    monkeypatch.setattr("app.services.ses_stats.daily_counts", fail_if_called)

    empty = (await client.get("/api/v1/dashboard/kpis", params={"refresh": "true"})).json()["data"]
    assert empty["emailsDelivered"]["raw"] == 0
    assert cloudwatch_called is False

    # Create a real campaign and record stats for it
    camp = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "Spring Promo", "subject": "Hi", "html": "<p>Hi</p>"},
        )
    ).json()["data"]
    ws = (await session.execute(select(Workspace))).scalar_one()
    await analytics_service.bump_stats(
        session, camp["id"], workspace_id=ws.id, sent=2, delivered=2, opens=1, clicks=1
    )
    # Also insert an already-orphaned stat row from a previously deleted campaign
    session.add(
        EmailStatDaily(
            workspace_id=ws.id,
            day=dt.date.today(),
            campaign_id="deleted-legacy-campaign-id",
            aws_region="",
            sent=5,
            delivered=5,
            opens=2,
            clicks=1,
        )
    )
    await session.commit()

    # Dashboard shows only the live campaign (2), ignoring the orphaned deleted-campaign row (5)
    live = (await client.get("/api/v1/dashboard/kpis", params={"refresh": "true"})).json()["data"]
    assert live["emailsDelivered"]["raw"] == 2
    assert live["deliveryRate"]["detail"] == "2 of 2 sent"
    assert live["emailOpenRate"]["value"] == "50.0%"
    assert live["avgClickRate"]["value"] == "50.0%"

    # Deleting the campaign removes its daily stats and immediately invalidates the cache
    deleted = await client.delete(f"/api/v1/campaigns/{camp['id']}")
    assert deleted.status_code == 200
    after_delete = (await client.get("/api/v1/dashboard/kpis")).json()["data"]
    assert after_delete["emailsDelivered"]["raw"] == 0
    assert after_delete["deliveryRate"]["detail"] == "0 of 0 sent"
    assert cloudwatch_called is False


async def test_dashboard_shape_matches_frontend(client):
    resp = await client.get("/api/v1/dashboard")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert set(data["kpis"]) == {
        "emailsDelivered",
        "deliveryRate",
        "emailOpenRate",
        "avgClickRate",
        "bounced",
        "complaints",
        "totalSubscribers",
        "scheduledCampaigns",
    }
    for kpi in data["kpis"].values():
        assert isinstance(kpi["value"], str) and isinstance(kpi["trend"], int | float)
    assert data["kpis"]["totalSubscribers"]["value"] == "0"
    assert data["recentCampaigns"] == []


async def test_performance_series_and_overview(client):
    resp = await client.get(
        "/api/v1/analytics/performance", params={"start": "2026-08-31", "end": "2026-10-11"}
    )
    points = resp.json()["data"]
    assert [p["week"] for p in points] == ["Aug 31", "Sep 7", "Sep 14", "Sep 21", "Sep 28", "Oct 5"]
    assert [p["delivered"] for p in points] == [0, 0, 0, 0, 0, 0]
    assert points[-1]["clicks"] == 0

    monthly = await client.get(
        "/api/v1/analytics/performance",
        params={"start": "2026-09-01", "end": "2026-10-31", "interval": "month"},
    )
    assert [p["week"] for p in monthly.json()["data"]] == ["Sep 2026", "Oct 2026"]

    overview = await client.get(
        "/api/v1/analytics/overview", params={"start": "2026-08-31", "end": "2026-10-11"}
    )
    o = overview.json()["data"]
    assert o["delivered"] == 0 and o["deliveryRate"] is None

    bad = await client.get(
        "/api/v1/analytics/overview", params={"start": "2026-10-11", "end": "2026-01-01"}
    )
    assert bad.status_code == 400

    campaigns = (await client.get("/api/v1/analytics/campaigns")).json()["data"]
    assert campaigns == []

    deliverability = (await client.get("/api/v1/analytics/deliverability")).json()["data"]
    assert deliverability["unsubscribedContacts"] == 0


async def test_calendar_range_and_summary(client):
    resp = await client.get("/api/v1/calendar", params={"start": "2026-10-01", "end": "2026-10-31"})
    events = resp.json()["data"]
    assert events == []

    only_promos = await client.get(
        "/api/v1/calendar",
        params={"start": "2026-10-01", "end": "2026-10-31", "type": "Promotional"},
    )
    assert only_promos.json()["data"] == []

    summary = await client.get(
        "/api/v1/calendar/summary", params={"start": "2026-10-01", "end": "2026-10-31"}
    )
    assert sum(d["total"] for d in summary.json()["data"]) == len(events)

    too_wide = await client.get(
        "/api/v1/calendar", params={"start": "2026-01-01", "end": "2028-01-01"}
    )
    assert too_wide.status_code == 400


async def test_calendar_includes_scheduled_completed_and_automations(client, session):
    import datetime as dt
    from sqlalchemy import select
    from app.models.automation import Automation
    from app.models.base import utcnow
    from app.models.campaign import Campaign, CampaignStatus

    now = utcnow()
    start_str = (now - dt.timedelta(days=5)).date().isoformat()
    end_str = (now + dt.timedelta(days=10)).date().isoformat()
    until_dt = (now + dt.timedelta(days=3)).replace(microsecond=0)

    # 1. Create a Scheduled campaign and a Sent (completed) campaign
    c_sched = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "Upcoming Promo", "type": "Promotional", "subject": "Soon", "html": "<p>Hi</p>"},
        )
    ).json()["data"]
    c_sent = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "Finished Digest", "type": "Newsletter", "subject": "Done", "html": "<p>Done</p>"},
        )
    ).json()["data"]

    sched_row = await session.get(Campaign, c_sched["id"])
    sched_row.status = CampaignStatus.SCHEDULED
    sched_row.scheduled_at = now + dt.timedelta(days=2)

    sent_row = await session.get(Campaign, c_sent["id"])
    sent_row.status = CampaignStatus.SENT
    sent_row.sent_at = now - dt.timedelta(days=1)
    await session.commit()

    # 2. Create an Automation with a future Wait-until date and completed count
    auto = (
        await client.post(
            "/api/v1/automations",
            json={
                "name": "Holiday Funnel",
                "trigger": "Contact subscribes",
                "triggerType": "contact_subscribed",
                "nodes": [
                    {"id": "t", "kind": "Trigger", "label": "Start"},
                    {"id": "e", "kind": "Email", "label": "Welcome", "config": {"subject": "Hi", "html": "<p>Hi</p>"}},
                    {"id": "d", "kind": "Delay", "label": "Wait", "config": {"mode": "until", "until": until_dt.isoformat()}},
                ],
                "edges": [{"source": "t", "target": "e"}, {"source": "e", "target": "d"}],
            },
        )
    ).json()["data"]
    auto_row = (await session.execute(select(Automation).where(Automation.id == auto["id"]))).scalar_one()
    auto_row.completed_count = 4
    await session.commit()

    all_events = (
        await client.get("/api/v1/calendar", params={"start": start_str, "end": end_str})
    ).json()["data"]
    titles = {e["title"] for e in all_events}
    assert {"Upcoming Promo", "Finished Digest", "Holiday Funnel"}.issubset(titles)
    assert any(e["kind"] == "automation" and e["automationId"] == auto["id"] for e in all_events)

    completed_only = (
        await client.get(
            "/api/v1/calendar",
            params={"start": start_str, "end": end_str, "status": "Completed"},
        )
    ).json()["data"]
    assert {e["title"] for e in completed_only} == {"Finished Digest", "Holiday Funnel"}

    scheduled_only = (
        await client.get(
            "/api/v1/calendar",
            params={"start": start_str, "end": end_str, "status": "Scheduled"},
        )
    ).json()["data"]
    assert {e["title"] for e in scheduled_only} == {"Upcoming Promo", "Holiday Funnel"}

    summary = (
        await client.get("/api/v1/calendar/summary", params={"start": start_str, "end": end_str})
    ).json()["data"]
    assert sum(d["total"] for d in summary) == len(all_events)

    # Dashboard KPIs include bounced & complaints strictly from platform records
    dash_kpis = await client.get("/api/v1/dashboard/kpis")
    assert dash_kpis.status_code == 200
    kdata = dash_kpis.json()["data"]
    assert "bounced" in kdata and "complaints" in kdata
    assert kdata["bounced"]["value"] == "0"
    assert kdata["complaints"]["value"] == "0"


async def test_dashboard_prefers_local_stats_when_ses_daily_is_empty(client, session, monkeypatch):
    from sqlalchemy import select
    from app.models.account import Workspace
    from app.services.analytics_service import bump_stats

    ws = (await session.execute(select(Workspace))).scalar_one()
    await bump_stats(session, None, workspace_id=ws.id, sent=5, delivered=5, opens=3, clicks=1)
    await session.commit()

    async def empty_remote(start, end):
        return {}

    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "ses")
    monkeypatch.setattr("app.services.ses_stats.daily_counts", empty_remote)

    data = (await client.get("/api/v1/dashboard/kpis")).json()["data"]
    assert data["emailsDelivered"]["raw"] == 5
    assert data["emailOpenRate"]["value"] == "60.0%"
    assert data["avgClickRate"]["value"] == "20.0%"


async def test_analytics_scopes_to_active_aws_region(client, session, monkeypatch):
    from sqlalchemy import select
    from app.models.account import Workspace
    from app.models.message import EmailStatDaily
    from app.services.aws_credentials import AwsCredentials

    ws = (await session.execute(select(Workspace))).scalar_one()
    today = dt.date.today()
    session.add(
        EmailStatDaily(
            workspace_id=ws.id,
            day=today,
            campaign_id="old-camp",
            aws_region="us-east-2",
            sent=20,
            delivered=20,
            opens=10,
            clicks=5,
        )
    )
    await session.commit()

    creds = AwsCredentials(
        access_key_id="AKIA_TEST",
        secret_access_key="SECRET_TEST",
        region="ap-southeast-2",
        configuration_set="zozomarket-tracking",
        sqs_queue_url=None,
        s3_bucket_name=None,
        s3_media_enabled=False,
    )
    monkeypatch.setattr("app.services.aws_credentials.get_aws_credentials", lambda: creds)

    async def empty_remote(start, end):
        return {}

    monkeypatch.setattr("app.services.ses_stats.daily_counts", empty_remote)

    data = (await client.get("/api/v1/dashboard/kpis")).json()["data"]
    assert data["emailsDelivered"]["raw"] == 0


def test_ses_stats_fetch_sums_campaign_dimensions_without_account_wide(monkeypatch):
    from app.services import ses_stats
    from app.services.aws_credentials import AwsCredentials

    creds = AwsCredentials(
        access_key_id="AKIA_TEST",
        secret_access_key="SECRET_TEST",
        region="ap-southeast-2",
        configuration_set="zozomarket-tracking",
        sqs_queue_url=None,
        s3_bucket_name=None,
        s3_media_enabled=False,
    )
    monkeypatch.setattr(ses_stats, "get_aws_credentials", lambda: creds)

    seen_dimensions = []

    class FakePaginator:
        def paginate(self, **kwargs):
            return [
                {
                    "Metrics": [
                        {"MetricName": "Send", "Dimensions": [{"Name": "campaign", "Value": "newsletter"}]},
                        {"MetricName": "Send", "Dimensions": [{"Name": "campaign", "Value": "welcome"}]},
                    ]
                }
            ]

    class FakeCW:
        def get_paginator(self, name):
            return FakePaginator()

        def get_metric_statistics(self, *, MetricName, Dimensions, StartTime, EndTime, **kwargs):
            seen_dimensions.append(Dimensions)
            if not Dimensions:
                raise AssertionError("Must not query unfiltered account-wide Dimensions=[]")
            if Dimensions == [{"Name": "campaign", "Value": "newsletter"}] and MetricName == "Send":
                return {"Datapoints": [{"Timestamp": StartTime, "Sum": 2.0}]}
            if Dimensions == [{"Name": "campaign", "Value": "welcome"}] and MetricName == "Send":
                return {"Datapoints": [{"Timestamp": StartTime, "Sum": 3.0}]}
            return {"Datapoints": []}

    monkeypatch.setattr(ses_stats.boto3, "client", lambda *a, **kw: FakeCW())
    today = dt.date.today()
    days = ses_stats._fetch(today, today)
    assert days == {today: {"sent": 5, "delivered": 0, "opens": 0, "clicks": 0, "bounces": 0, "unsubscribes": 0}}
    assert [] not in seen_dimensions


async def test_dashboard_source_filter_and_campaign_vs_automation_breakdown(client, session):
    from sqlalchemy import select
    from app.models.account import Workspace
    from app.services import analytics_service

    camp = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "Launch Campaign", "subject": "Hi", "html": "<p>Hi</p>"},
        )
    ).json()["data"]
    ws = (await session.execute(select(Workspace))).scalar_one()
    await analytics_service.bump_stats(
        session, camp["id"], workspace_id=ws.id, sent=3, delivered=3, opens=1, clicks=1
    )
    await analytics_service.bump_stats(
        session, None, workspace_id=ws.id, sent=5, delivered=5, opens=2, clicks=1
    )
    await session.commit()

    all_kpis = (await client.get("/api/v1/dashboard/kpis", params={"source": "all"})).json()["data"]
    assert all_kpis["emailsDelivered"]["raw"] == 8
    assert all_kpis["emailsDelivered"]["detail"] == "3 campaign · 5 automation"

    camp_kpis = (await client.get("/api/v1/dashboard/kpis", params={"source": "campaigns"})).json()["data"]
    assert camp_kpis["emailsDelivered"]["raw"] == 3
    assert camp_kpis["emailsDelivered"]["detail"] == "Campaign mail only"

    auto_kpis = (await client.get("/api/v1/dashboard/kpis", params={"source": "automations"})).json()["data"]
    assert auto_kpis["emailsDelivered"]["raw"] == 5
    assert auto_kpis["emailsDelivered"]["detail"] == "Automation mail only"

    today = dt.datetime.now(dt.UTC).date().isoformat()
    camp_series = (
        await client.get(
            "/api/v1/analytics/performance",
            params={"start": today, "end": today, "interval": "day", "source": "campaigns"},
        )
    ).json()["data"]
    assert sum(p["delivered"] for p in camp_series) == 3

    auto_series = (
        await client.get(
            "/api/v1/analytics/performance",
            params={"start": today, "end": today, "interval": "day", "source": "automations"},
        )
    ).json()["data"]
    assert sum(p["delivered"] for p in auto_series) == 5

    ov_all = (
        await client.get("/api/v1/analytics/overview", params={"start": today, "end": today})
    ).json()["data"]
    assert ov_all["delivered"] == 8
    assert ov_all["campaignDelivered"] == 3
    assert ov_all["automationDelivered"] == 5

    ov_camp = (
        await client.get(
            "/api/v1/analytics/overview",
            params={"start": today, "end": today, "source": "campaigns"},
        )
    ).json()["data"]
    assert ov_camp["delivered"] == 3
    assert ov_camp["campaignDelivered"] == 3
    assert ov_camp["automationDelivered"] == 5

    ov_auto = (
        await client.get(
            "/api/v1/analytics/overview",
            params={"start": today, "end": today, "source": "automations"},
        )
    ).json()["data"]
    assert ov_auto["delivered"] == 5

    perf_camps = (await client.get("/api/v1/analytics/campaigns")).json()["data"]
    assert len(perf_camps) == 1
    assert perf_camps[0]["audience"] == "All Subscribers"


async def test_ses_cloudwatch_analytics_timeseries_and_rates(client, monkeypatch):
    from app.services import ses_analytics_service
    from app.services.aws_credentials import AwsCredentials

    ses_analytics_service.invalidate_cache()
    creds = AwsCredentials(
        access_key_id="AKIA_CW_TEST",
        secret_access_key="SECRET_CW_TEST",
        region="us-east-1",
        configuration_set="zozo-tracking",
        sqs_queue_url=None,
        s3_bucket_name=None,
        s3_media_enabled=False,
        cloudwatch_dimension_value="zozomarket",
    )
    monkeypatch.setattr(ses_analytics_service, "get_aws_credentials", lambda: creds)

    now_utc = dt.datetime.now(dt.UTC)
    recent_hour = (now_utc - dt.timedelta(hours=2)).replace(minute=0, second=0, microsecond=0)
    earlier_hour = (now_utc - dt.timedelta(hours=5)).replace(minute=0, second=0, microsecond=0)
    recent_day = (now_utc - dt.timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)

    seen_periods: list[int] = []

    class FakeListPaginator:
        def paginate(self, **kwargs):
            return [
                {
                    "Metrics": [
                        {
                            "MetricName": "Send",
                            "Dimensions": [{"Name": "campaign", "Value": "spring-launch"}],
                        },
                        {
                            "MetricName": "Send",
                            "Dimensions": [{"Name": "campaign", "Value": "welcome-flow"}],
                        },
                    ]
                }
            ]

    class FakeMetricDataPaginator:
        def paginate(self, *, MetricDataQueries, StartTime, EndTime, **kwargs):
            results = []
            for q in MetricDataQueries:
                m_stat = q["MetricStat"]
                seen_periods.append(m_stat["Period"])
                m_name = m_stat["Metric"]["MetricName"]
                dim = m_stat["Metric"]["Dimensions"][0]
                d_val = dim["Value"]
                ts_point = recent_hour if m_stat["Period"] == 3600 else recent_day

                if d_val == "spring-launch":
                    mapping = {
                        "Send": ([earlier_hour, ts_point] if m_stat["Period"] == 3600 else [ts_point], [4.0, 6.0] if m_stat["Period"] == 3600 else [10.0]),
                        "Delivery": ([ts_point], [10.0]),
                        "Open": ([ts_point], [5.0]),
                        "Click": ([ts_point], [2.0]),
                        "Bounce": ([ts_point], [0.0]),
                    }
                    ts_list, val_list = mapping.get(m_name, ([], []))
                elif d_val == "welcome-flow":
                    mapping = {
                        "Send": ([ts_point], [5.0]),
                        "Delivery": ([ts_point], [4.0]),
                        "Open": ([ts_point], [2.0]),
                        "Click": ([ts_point], [1.0]),
                        "Bounce": ([ts_point], [1.0]),
                    }
                    ts_list, val_list = mapping.get(m_name, ([], []))
                else:
                    ts_list, val_list = ([], [])

                results.append(
                    {
                        "Id": q["Id"],
                        "Timestamps": ts_list,
                        "Values": val_list,
                    }
                )
            return [{"MetricDataResults": results}]

    class FakeCW:
        def get_metric_data(self, **kwargs):
            return {"MetricDataResults": []}

        def get_paginator(self, name):
            if name == "list_metrics":
                return FakeListPaginator()
            if name == "get_metric_data":
                return FakeMetricDataPaginator()
            raise AssertionError(f"Unexpected paginator {name}")

    monkeypatch.setattr(ses_analytics_service.boto3, "client", lambda *a, **kw: FakeCW())

    # 1. Overall 24h view -> hourly buckets (24 points) + per-campaign rates
    overall = (
        await client.get(
            "/api/v1/analytics/ses",
            params={"campaign": "all", "timeframe": "24h", "refresh": "true"},
        )
    ).json()["data"]
    assert overall["mode"] == "overall"
    assert len(overall["timeseries"]) == 24
    assert 3600 in seen_periods
    assert overall["metrics"]["send"] == 15
    assert overall["metrics"]["delivery"] == 14
    assert overall["metrics"]["open"] == 7
    assert overall["metrics"]["click"] == 3
    assert overall["metrics"]["bounce"] == 1
    assert sum(p["sent"] for p in overall["timeseries"]) == 15
    assert sum(p["delivered"] for p in overall["timeseries"]) == 14
    assert sum(p["opened"] for p in overall["timeseries"]) == 7

    by_camp = {b["campaign"]: b for b in overall["breakdown"]}
    assert by_camp["spring-launch"]["deliveryRate"] == 100.0
    assert by_camp["spring-launch"]["openRate"] == 50.0
    assert by_camp["spring-launch"]["clickRate"] == 20.0
    assert by_camp["welcome-flow"]["deliveryRate"] == 80.0
    assert by_camp["welcome-flow"]["bounceRate"] == 20.0

    # 2. Single campaign 7d view -> daily buckets (7 points) isolated to spring-launch
    seen_periods.clear()
    single = (
        await client.get(
            "/api/v1/analytics/ses",
            params={"campaign": "spring-launch", "timeframe": "7d", "refresh": "true"},
        )
    ).json()["data"]
    assert single["mode"] == "single"
    assert single["campaign"] == "spring-launch"
    assert len(single["timeseries"]) == 7
    assert 86400 in seen_periods
    assert single["metrics"]["send"] == 10
    assert single["metrics"]["open"] == 5
    assert sum(p["sent"] for p in single["timeseries"]) == 10
    assert sum(p["opened"] for p in single["timeseries"]) == 5


async def test_ses_cloudwatch_configuration_set_fallback_populates_timeseries(client, monkeypatch):
    from app.services import ses_analytics_service
    from app.services.aws_credentials import AwsCredentials

    ses_analytics_service.invalidate_cache()
    creds = AwsCredentials(
        access_key_id="AKIA_CW_FALLBACK",
        secret_access_key="SECRET_CW_FALLBACK",
        region="us-east-1",
        configuration_set="zozo-config-set",
        sqs_queue_url=None,
        s3_bucket_name=None,
        s3_media_enabled=False,
        cloudwatch_dimension_value="zozomarket",
    )
    monkeypatch.setattr(ses_analytics_service, "get_aws_credentials", lambda: creds)

    bucket_day = (dt.datetime.now(dt.UTC) - dt.timedelta(days=2)).replace(
        hour=0, minute=0, second=0, microsecond=0
    )

    class FakeListPaginator:
        def paginate(self, **kwargs):
            return [{"Metrics": []}]

    class FakeCW:
        def get_paginator(self, name):
            return FakeListPaginator()

        def get_metric_statistics(self, *, MetricName, Dimensions, **kwargs):
            if Dimensions == [{"Name": "ses:configuration-set", "Value": "zozo-config-set"}]:
                vals = {"Send": 8.0, "Delivery": 8.0, "Open": 4.0, "Click": 2.0}
                if MetricName in vals:
                    return {"Datapoints": [{"Timestamp": bucket_day, "Sum": vals[MetricName]}]}
            return {"Datapoints": []}

    monkeypatch.setattr(ses_analytics_service.boto3, "client", lambda *a, **kw: FakeCW())

    res = (
        await client.get(
            "/api/v1/analytics/ses",
            params={"campaign": "all", "timeframe": "7d", "refresh": "true"},
        )
    ).json()["data"]
    assert res["metrics"]["send"] == 8
    assert res["metrics"]["open"] == 4
    assert len(res["timeseries"]) == 7
    assert sum(p["sent"] for p in res["timeseries"]) == 8
    assert sum(p["opened"] for p in res["timeseries"]) == 4


async def test_campaign_performance_date_range_scoping(client, session):
    from sqlalchemy import select
    from app.models.account import Workspace
    from app.services import analytics_service

    old_camp = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "September Newsletter", "subject": "Old", "html": "<p>Old</p>"},
        )
    ).json()["data"]
    recent_camp = (
        await client.post(
            "/api/v1/campaigns",
            json={"name": "November Promo", "subject": "New", "html": "<p>New</p>"},
        )
    ).json()["data"]

    ws = (await session.execute(select(Workspace))).scalar_one()
    today = dt.datetime.now(dt.UTC).date()
    forty_days_ago = today - dt.timedelta(days=40)
    two_days_ago = today - dt.timedelta(days=2)

    await analytics_service.bump_stats(
        session,
        old_camp["id"],
        workspace_id=ws.id,
        day=forty_days_ago,
        sent=20,
        delivered=20,
        opens=10,
        clicks=4,
    )
    await analytics_service.bump_stats(
        session,
        recent_camp["id"],
        workspace_id=ws.id,
        day=two_days_ago,
        sent=10,
        delivered=10,
        opens=5,
        clicks=2,
    )
    await session.commit()

    all_time = (await client.get("/api/v1/analytics/campaigns")).json()["data"]
    assert {c["name"] for c in all_time} == {"September Newsletter", "November Promo"}

    seven_days_start = (today - dt.timedelta(days=6)).isoformat()
    scoped_7d = (
        await client.get(
            "/api/v1/analytics/campaigns",
            params={"start": seven_days_start, "end": today.isoformat(), "refresh": "true"},
        )
    ).json()["data"]
    assert [c["name"] for c in scoped_7d] == ["November Promo"]
    assert scoped_7d[0]["sent"] == 10
    assert scoped_7d[0]["delivery"] == 100.0
    assert scoped_7d[0]["open"] == 50.0
    assert scoped_7d[0]["click"] == 20.0
