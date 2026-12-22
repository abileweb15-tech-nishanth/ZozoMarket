import datetime as dt

from sqlalchemy import select

from app.models import Campaign, EmailMessage
from app.workers.jobs import scheduler_tick
from tests.conftest import make_campaign, make_contact

BASE = "/api/v1/campaigns"


def _future(hours: int = 2) -> str:
    return (dt.datetime.now(dt.UTC) + dt.timedelta(hours=hours)).isoformat()


async def test_create_renders_design_and_counts_recipients(client):
    await make_contact(client, "a@example.com", tags=["VIP"])
    await make_contact(client, "b@example.com")
    await make_contact(client, "c@example.com", status="Unsubscribed", tags=["VIP"])

    campaign = await make_campaign(client, audience="VIP", audience_tags=["VIP"])
    assert campaign["status"] == "Draft"
    assert campaign["recipients"] == 1
    assert campaign["delivery"] is None and campaign["open"] is None
    assert "<h2" in campaign["html"] and "Hello {{first_name}}" in campaign["html"]

    everyone = await make_campaign(client)
    assert everyone["recipients"] == 2

    estimate = await client.get(f"{BASE}/estimate", params={"tags": ["VIP"]})
    assert estimate.json()["data"]["recipients"] == 1


async def test_create_from_template(client):
    tpl = await client.post(
        "/api/v1/templates",
        json={
            "name": "T",
            "subject": "From template",
            "design": [{"type": "heading", "text": "X"}],
        },
    )
    tpl_id = tpl.json()["data"]["id"]
    resp = await client.post(BASE, json={"name": "C", "templateId": tpl_id})
    data = resp.json()["data"]
    assert data["subject"] == "From template" and data["templateId"] == tpl_id
    assert "X" in data["html"]


async def test_schedule_lifecycle(client):
    campaign = await make_campaign(client)
    cid = campaign["id"]

    past = await client.post(f"{BASE}/{cid}/schedule", json={"scheduledAt": "2020-01-01T00:00:00Z"})
    assert past.status_code == 400 and past.json()["code"] == "invalid_schedule"

    naive = await client.post(f"{BASE}/{cid}/schedule", json={"scheduledAt": "2030-01-01T00:00"})
    assert naive.status_code == 422

    ok = await client.post(f"{BASE}/{cid}/schedule", json={"scheduledAt": _future()})
    assert ok.json()["data"]["status"] == "Scheduled"

    events = await client.get("/api/v1/calendar/upcoming")
    assert [e["campaignId"] for e in events.json()["data"]] == [cid]

    edited = await client.patch(f"{BASE}/{cid}", json={"name": "Renamed"})
    assert edited.status_code == 200

    cleared = await client.patch(f"{BASE}/{cid}", json={"subject": ""})
    assert cleared.status_code == 400  # scheduled campaigns must stay sendable

    back = await client.post(f"{BASE}/{cid}/unschedule")
    assert back.json()["data"]["status"] == "Draft"
    assert (await client.post(f"{BASE}/{cid}/unschedule")).status_code == 409


async def test_incomplete_campaign_cannot_send(client):
    resp = await client.post(BASE, json={"name": "Empty"})
    cid = resp.json()["data"]["id"]
    send = await client.post(f"{BASE}/{cid}/send")
    assert send.status_code == 400
    body = send.json()
    assert body["code"] == "campaign_incomplete" and len(body["details"]) == 2


async def test_send_now_dispatches_with_tracking(client, outbox, session):
    alice = await make_contact(client, "alice@example.com", name="Alice Smith", tags=["VIP"])
    await make_contact(client, "bob@example.com", name="Bob")
    await make_contact(client, "gone@example.com", tags=["VIP"], status="Unsubscribed")
    campaign = await make_campaign(client, audience_tags=["VIP"], preheader="Sneak peek")

    resp = await client.post(f"{BASE}/{campaign['id']}/send")
    assert resp.status_code == 202
    assert resp.json()["data"]["status"] == "Sending"

    # BackgroundTasks complete before the ASGI call returns under httpx.ASGITransport.
    detail = (await client.get(f"{BASE}/{campaign['id']}")).json()["data"]
    assert detail["status"] == "Sent"
    assert detail["recipients"] == 1 and detail["sentCount"] == 1
    assert detail["delivery"] == 100.0 and detail["open"] == 0.0

    assert len(outbox.outbox) == 1
    email = outbox.outbox[0]
    assert email.to == "alice@example.com"
    assert email.subject == "Hi Alice"
    assert "Hello Alice" in email.html
    assert "Sneak peek" in email.html
    assert "/api/v1/t/o/" in email.html  # open pixel
    assert "/api/v1/t/c/" in email.html and "shop.example.com" not in email.html  # click wrap
    assert "/api/v1/t/u/" in email.html  # unsubscribe link auto-added
    assert email.headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"

    messages = list(await session.scalars(select(EmailMessage)))
    assert [m.contact_id for m in messages] == [alice["id"]]

    again = await client.post(f"{BASE}/{campaign['id']}/send")
    assert again.status_code == 409
    assert (await client.patch(f"{BASE}/{campaign['id']}", json={"name": "x"})).status_code == 409


async def test_scheduler_dispatches_due_campaigns(client, outbox, session):
    await make_contact(client, "a@example.com")
    campaign = await make_campaign(client, scheduledAt=_future())
    assert campaign["status"] == "Scheduled"

    row = await session.get(Campaign, campaign["id"])
    row.scheduled_at = dt.datetime.now(dt.UTC) - dt.timedelta(minutes=1)
    await session.commit()

    result = await scheduler_tick()
    assert result["campaigns"] == 1
    from app.workers import jobs

    await jobs.wait_for_running_jobs()
    detail = (await client.get(f"{BASE}/{campaign['id']}")).json()["data"]
    assert detail["status"] == "Sent"
    assert len(outbox.outbox) == 1

    assert (await scheduler_tick())["campaigns"] == 0  # never dispatched twice


async def test_concurrent_dispatches_do_not_conflict(client, outbox, session):
    for i in range(5):
        await make_contact(client, f"r{i}@example.com")
    ids = [
        (await make_campaign(client, name=f"C{i}", scheduledAt=_future()))["id"] for i in range(3)
    ]
    for cid in ids:
        (await session.get(Campaign, cid)).scheduled_at = dt.datetime.now(dt.UTC)
    await session.commit()
    await session.close()

    from app.workers import jobs

    assert (await scheduler_tick())["campaigns"] == 3
    await jobs.wait_for_running_jobs()
    statuses = [(await client.get(f"{BASE}/{cid}")).json()["data"]["status"] for cid in ids]
    assert statuses == ["Sent", "Sent", "Sent"]
    assert len(outbox.outbox) == 15


async def test_failed_delivery_marks_campaign_failed_and_retry_resumes(client, outbox, monkeypatch):
    from app.services import email_service

    await make_contact(client, "a@example.com")
    await make_contact(client, "b@example.com")
    campaign = await make_campaign(client)

    async def broken(email):
        raise email_service.EmailDeliveryError("SMTP down")

    monkeypatch.setattr(email_service, "send_email", broken)
    await client.post(f"{BASE}/{campaign['id']}/send")
    failed = (await client.get(f"{BASE}/{campaign['id']}")).json()["data"]
    assert failed["status"] == "Failed" and "failed" in failed["failureReason"]

    monkeypatch.undo()
    retry = await client.post(f"{BASE}/{campaign['id']}/send")
    assert retry.status_code == 202
    after = (await client.get(f"{BASE}/{campaign['id']}")).json()["data"]
    assert after["status"] == "Sent" and after["recipients"] == 2
    assert len(outbox.outbox) == 2

    # A second retry is impossible (Sent) and delivered recipients are never re-mailed.
    assert (await client.post(f"{BASE}/{campaign['id']}/send")).status_code == 409


async def test_test_send_and_duplicate_and_delete(client, outbox):
    campaign = await make_campaign(client)
    resp = await client.post(f"{BASE}/{campaign['id']}/test", json={"emails": ["qa@example.com"]})
    assert resp.json()["data"]["affected"] == 1
    assert outbox.outbox[0].subject.startswith("[Test] Hi Alex")

    dup = (await client.post(f"{BASE}/{campaign['id']}/duplicate")).json()["data"]
    assert dup["name"] == "Launch (copy)" and dup["status"] == "Draft"

    listed = (await client.get(BASE, params={"q": "copy"})).json()
    assert listed["total"] == 1

    assert (await client.delete(f"{BASE}/{campaign['id']}")).status_code == 200
    counts = (await client.get(f"{BASE}/stats")).json()["data"]
    assert counts["Draft"] == 1 and counts["Sent"] == 0


async def test_saved_html_is_kept_when_design_is_empty(client):
    campaign = await make_campaign(client)
    custom = "<html><body><h1>Custom code</h1></body></html>"
    updated = await client.patch(f"{BASE}/{campaign['id']}", json={"design": [], "html": custom})
    assert updated.status_code == 200, updated.text
    body = updated.json()["data"]
    assert body["design"] == []
    assert "Custom code" in body["html"]
    again = (await client.get(f"{BASE}/{campaign['id']}")).json()["data"]
    assert again["design"] == [] and "Custom code" in again["html"]
    renamed = await client.patch(f"{BASE}/{campaign['id']}", json={"name": "Renamed"})
    assert renamed.status_code == 200
    assert "Custom code" in renamed.json()["data"]["html"]
    blocked = await client.patch(
        f"{BASE}/{campaign['id']}",
        json={"design": [{"type": "heading", "text": "From blocks"}]},
    )
    assert blocked.status_code == 200
    replaced = blocked.json()["data"]
    assert replaced["design"][0]["text"] == "From blocks"
    assert "From blocks" in replaced["html"]
    assert "Custom code" not in replaced["html"]


async def test_test_send_resolves_real_contact_and_user(client, outbox):
    await make_contact(client, "priya@example.com", name="Priya Sharma")
    campaign = await make_campaign(
        client,
        name="Personal Test",
        subject="Hi {{first_name}} ({{name}})",
        design=[],
        html="<p>Hello {{first_name}}, full: {{name}}, email: {{email}}</p>",
    )

    resp = await client.post(
        f"{BASE}/{campaign['id']}/test",
        json={"emails": ["priya@example.com", "unknown-qa@example.com"]},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["data"]["affected"] == 2

    by_to = {m.to: m for m in outbox.outbox}
    assert by_to["priya@example.com"].subject == "[Test] Hi Priya (Priya Sharma)"
    assert (
        "Hello Priya, full: Priya Sharma, email: priya@example.com"
        in by_to["priya@example.com"].html
    )
    assert by_to["unknown-qa@example.com"].subject == "[Test] Hi Alex (Alex Morgan)"


async def test_campaign_code_html_personalizes_each_recipient(client, outbox):
    await make_contact(client, "alice@example.com", name="Alice One")
    await make_contact(client, "bob@example.com", name="Bob Two")
    campaign = await make_campaign(
        client,
        name="Code Personalization",
        subject="Welcome {{first_name}}",
        design=[],
        html="<div>Hi {{First_Name}}, full name {{contact.name}}, email {{email}}</div>",
    )
    send_res = await client.post(f"{BASE}/{campaign['id']}/send")
    assert send_res.status_code == 202, send_res.text

    by_to = {m.to: m for m in outbox.outbox}
    assert by_to["alice@example.com"].subject == "Welcome Alice"
    assert (
        "Hi Alice, full name Alice One, email alice@example.com" in by_to["alice@example.com"].html
    )
    assert by_to["bob@example.com"].subject == "Welcome Bob"
    assert "Hi Bob, full name Bob Two, email bob@example.com" in by_to["bob@example.com"].html


async def test_campaign_estimate_schedule_and_send_with_segment(client, outbox):
    import datetime as dt
    from app.models.base import utcnow

    await make_contact(
        client, "vip-csv@example.com", name="VIP Csv", tags=["VIP"], source="CSV Import", status="Subscribed"
    )
    await make_contact(
        client, "unsub-csv@example.com", name="Unsub Csv", tags=["VIP"], source="CSV Import", status="Unsubscribed"
    )
    await make_contact(
        client, "vip-manual@example.com", name="VIP Manual", tags=["VIP"], source="Manual", status="Subscribed"
    )

    seg = (
        await client.post(
            "/api/v1/segments",
            json={"name": "CSV VIPs", "tags": ["VIP"], "source": "CSV"},
        )
    ).json()["data"]

    # Segment itself has 2 contacts (1 Subscribed + 1 Unsubscribed), but campaign estimate must count only Subscribed (1)
    est = await client.get(f"{BASE}/estimate", params={"segmentId": seg["id"]})
    assert est.status_code == 200
    assert est.json()["data"]["recipients"] == 1
    assert est.json()["data"]["segmentId"] == seg["id"]

    campaign = await make_campaign(
        client,
        name="Segment Blast",
        subject="Exclusive for CSV VIPs",
        design=[],
        html="<p>Hi {{first_name}}</p>",
    )
    patched = (
        await client.patch(
            f"{BASE}/{campaign['id']}",
            json={"audience": "List: CSV VIPs", "audienceTags": [], "segmentId": seg["id"]},
        )
    ).json()["data"]
    assert patched["segmentId"] == seg["id"]
    assert patched["recipients"] == 1

    future = (utcnow() + dt.timedelta(hours=2)).isoformat()
    scheduled = (
        await client.post(f"{BASE}/{campaign['id']}/schedule", json={"scheduledAt": future})
    ).json()["data"]
    assert scheduled["status"] == "Scheduled"
    assert scheduled["segmentId"] == seg["id"]
    assert scheduled["recipients"] == 1

    # Unschedule and send immediately: only the 1 subscribed contact in the segment should receive it
    await client.post(f"{BASE}/{campaign['id']}/unschedule")
    sent = await client.post(f"{BASE}/{campaign['id']}/send")
    assert sent.status_code == 202
    assert [m.to for m in outbox.outbox] == ["vip-csv@example.com"]

    # Individual campaign report returns campaign metrics + per-recipient rows
    report = await client.get(f"{BASE}/{campaign['id']}/report")
    assert report.status_code == 200
    rdata = report.json()["data"]
    assert rdata["id"] == campaign["id"]
    assert rdata["sent"] == 1
    assert rdata["delivered"] == 1
    assert len(rdata["messages"]) == 1
    assert rdata["messagesTotal"] == 1
    assert rdata["messages"][0]["toEmail"] == "vip-csv@example.com"


async def test_list_campaigns_search_subject_and_date(client):
    await make_campaign(client, name="Alpha blast", subject="Welcome offer")
    await make_campaign(client, name="Beta blast", subject="Invoice reminder")

    by_subject = (await client.get(BASE, params={"q": "invoice"})).json()
    assert by_subject["total"] == 1
    assert by_subject["data"][0]["name"] == "Beta blast"

    by_name = (await client.get(BASE, params={"q": "Alpha"})).json()
    assert by_name["total"] == 1

    page = (await client.get(BASE, params={"page": 1, "pageSize": 25})).json()
    assert page["page"] == 1 and page["pageSize"] == 25 and page["pages"] >= 1

    future = (dt.date.today() + dt.timedelta(days=1)).isoformat()
    later = (await client.get(BASE, params={"from": future})).json()
    assert later["total"] == 0


async def test_campaign_dispatch_unexpected_crash_marks_failed(client, session, monkeypatch):
    from app.models.campaign import CampaignStatus
    from app.services import campaign_service

    await make_contact(client, "crash-test@example.com", name="Crash Test")
    campaign = await make_campaign(client, name="Crash Recovery")
    cid = campaign["id"]

    db_camp = await session.get(Campaign, cid)
    assert db_camp is not None
    db_camp.status = CampaignStatus.SENDING
    await session.commit()

    async def boom(*args, **kwargs):
        raise RuntimeError("simulated worker boom")

    monkeypatch.setattr(campaign_service, "campaign_recipients_query", boom)
    await campaign_service.run_dispatch(session, cid)

    await session.refresh(db_camp)
    assert db_camp.status == CampaignStatus.FAILED
    assert db_camp.failure_reason is not None
    assert "simulated worker boom" in db_camp.failure_reason


async def test_campaign_dispatch_refreshes_updated_at_per_batch(client, session, outbox, monkeypatch):
    import datetime as dt
    from app.core.config import settings
    from app.models.base import utcnow
    from app.models.campaign import CampaignStatus
    from app.services import campaign_service

    for i in range(5):
        await make_contact(client, f"batch-{i}@example.com", name=f"Batch {i}")
    campaign = await make_campaign(client, name="Heartbeat Campaign")
    cid = campaign["id"]

    db_camp = await session.get(Campaign, cid)
    assert db_camp is not None
    stale_time = utcnow() - dt.timedelta(minutes=30)
    db_camp.status = CampaignStatus.SENDING
    db_camp.updated_at = stale_time
    await session.commit()

    monkeypatch.setattr(settings, "SEND_BATCH_SIZE", 2)
    await campaign_service.run_dispatch(session, cid)

    await session.refresh(db_camp)
    assert db_camp.status == CampaignStatus.SENT
    assert db_camp.recipients == 5
    assert len(outbox.outbox) == 5
    refreshed_updated = db_camp.updated_at
    if refreshed_updated.tzinfo is None:
        refreshed_updated = refreshed_updated.replace(tzinfo=dt.UTC)
    assert refreshed_updated > stale_time + dt.timedelta(minutes=25)


def test_ses_client_cache_and_throttle_backoff(monkeypatch):
    from botocore.exceptions import ClientError
    from app.services import ses_email
    from app.services.aws_credentials import AwsCredentials

    ses_email.clear_ses_client_cache()
    created_clients: list[object] = []

    class FakeSesClient:
        def __init__(self, **kwargs):
            self.kwargs = kwargs
            self.calls = 0

        def send_email(self, **request):
            self.calls += 1
            if self.calls <= 2:
                raise ClientError(
                    {"Error": {"Code": "TooManyRequestsException", "Message": "Rate exceeded"}},
                    "SendEmail",
                )
            return {"MessageId": "ses-retry-ok"}

    def fake_boto_client(service, **kwargs):
        assert service == "sesv2"
        c = FakeSesClient(**kwargs)
        created_clients.append(c)
        return c

    monkeypatch.setattr(ses_email.boto3, "client", fake_boto_client)
    sleeps: list[float] = []
    monkeypatch.setattr(ses_email.time, "sleep", lambda s: sleeps.append(s))

    # Cache reuses identical credentials and isolates different workspace credentials
    c1 = ses_email._get_ses_client("us-east-1", "AKIA1", "secret-a")
    c2 = ses_email._get_ses_client("us-east-1", "AKIA1", "secret-a")
    c3 = ses_email._get_ses_client("us-east-1", "AKIA2", "secret-b")
    assert c1 is c2
    assert c1 is not c3
    assert len(created_clients) == 2

    # Throttling retries with backoff and succeeds
    creds = AwsCredentials(
        access_key_id="AKIA1",
        secret_access_key="secret-a",
        region="us-east-1",
        from_email="sender@example.com",
        from_name="Sender",
    )
    monkeypatch.setattr(ses_email, "get_aws_credentials", lambda: creds)
    res = ses_email._send_sync(
        to="to@example.com",
        subject="Hi",
        html_body="<p>Hello</p>",
        text_body="Hello",
        from_email=None,
        from_name=None,
        reply_to=None,
        headers=None,
    )
    assert res.ok is True
    assert res.message_id == "ses-retry-ok"
    assert len(sleeps) == 2

    # Permanent MessageRejected fails immediately without retrying
    sleeps.clear()

    def reject_send(**request):
        raise ClientError(
            {"Error": {"Code": "MessageRejected", "Message": "Email not verified"}},
            "SendEmail",
        )

    c1.send_email = reject_send
    rejected = ses_email._send_sync(
        to="bad@example.com",
        subject="Hi",
        html_body="<p>Hello</p>",
        text_body="Hello",
        from_email=None,
        from_name=None,
        reply_to=None,
        headers=None,
    )
    assert rejected.ok is False
    assert rejected.permanent is True
    assert sleeps == []
    ses_email.clear_ses_client_cache()
