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
