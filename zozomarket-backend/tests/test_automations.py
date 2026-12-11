import datetime as dt

from sqlalchemy import select, update

from app.models.automation import AutomationEnrollment
from app.models.base import utcnow
from app.models.message import EmailMessage
from app.services import automation_service
from tests.conftest import make_contact

BASE = "/api/v1/automations"

NODES = [
    {"id": "t", "kind": "Trigger", "label": "Subscribes", "position": {"x": 0, "y": 0}},
    {
        "id": "e",
        "kind": "Email",
        "label": "Welcome",
        "config": {"subject": "Hello", "html": "<p>Hi {{first_name}}</p>"},
        "position": {"x": 0, "y": 140},
    },
    {
        "id": "d",
        "kind": "Delay",
        "label": "Wait",
        "config": {"amount": 2, "unit": "minutes"},
        "position": {"x": 0, "y": 280},
    },
    {
        "id": "c",
        "kind": "Condition",
        "label": "Clicked",
        "config": {"type": "clicked_previous"},
        "position": {"x": 0, "y": 420},
    },
    {
        "id": "tag",
        "kind": "Add tag",
        "label": "Mark click",
        "config": {"tag": "clicked"},
        "position": {"x": -160, "y": 560},
    },
    {"id": "end", "kind": "End", "label": "End", "position": {"x": 160, "y": 560}},
]
EDGES = [
    {"source": "t", "target": "e"},
    {"source": "e", "target": "d"},
    {"source": "d", "target": "c"},
    {"source": "c", "target": "tag", "sourceHandle": "true"},
    {"source": "c", "target": "end", "sourceHandle": "false"},
    {"source": "tag", "target": "end"},
]


async def _automation(client, **extra):
    body = {
        "name": "Welcome",
        "description": "New subscribers",
        "trigger": "Contact subscribes",
        "triggerType": "contact_subscribed",
        "nodes": NODES,
        "edges": EDGES,
        **extra,
    }
    resp = await client.post(BASE, json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()["data"]


async def test_draft_saves_graph_and_activation_rejects_a_broken_one(client):
    saved = await _automation(client)
    assert saved["status"] == "Draft"
    assert [edge["source"] for edge in saved["edges"]] == ["t", "e", "d", "c", "c", "tag"]

    again = await client.get(f"{BASE}/{saved['id']}")
    assert again.json()["data"]["nodes"][1]["config"]["subject"] == "Hello"

    broken = await _automation(
        client, name="Broken", nodes=[{"id": "t", "kind": "Trigger"}], edges=[]
    )
    refused = await client.post(f"{BASE}/{broken['id']}/activate")
    assert refused.status_code == 409
    assert refused.json()["details"]

    untagged = [dict(node) for node in NODES]
    untagged[4] = {**untagged[4], "config": {"tag": " "}}
    blank = await _automation(client, name="No tag", nodes=untagged)
    check = (await client.post(f"{BASE}/{blank['id']}/validate")).json()["data"]
    assert check["ok"] is False
    assert check["problems"] == [{"nodeId": "tag", "message": "Step 'Mark click' needs a tag"}]


async def test_funnel_sends_waits_and_takes_the_click_branch(client, session, outbox):
    saved = await _automation(client, triggerConfig={"requireApproval": False})
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200

    contact = await make_contact(client, "ada@example.com", name="Ada Lovelace")
    assert len(outbox.outbox) == 0

    assert await automation_service.process_due_enrollments(session) == 1
    assert len(outbox.outbox) == 1
    assert "Ada" in outbox.outbox[0].html

    waiting = (
        await session.execute(
            select(AutomationEnrollment).where(AutomationEnrollment.contact_id == contact["id"])
        )
    ).scalar_one()
    assert waiting.current_node_id == "d"
    waiting.next_run_at = utcnow() - dt.timedelta(minutes=1)
    message = (await session.execute(select(EmailMessage))).scalar_one()
    message.first_clicked_at = utcnow()
    await session.commit()

    assert await automation_service.process_due_enrollments(session) == 1
    listed = (await client.get("/api/v1/contacts")).json()["data"]
    ada = next(row for row in listed if row["email"] == "ada@example.com")
    assert "clicked" in ada["tags"]
    assert len(outbox.outbox) == 1

    replay = await client.post(
        f"{BASE}/events",
        json={"event": "contact_subscribed", "email": "ada@example.com"},
    )
    assert replay.json()["data"]["enrolled"] == 0
    assert await automation_service.process_due_enrollments(session) == 0
    assert len(outbox.outbox) == 1


async def test_automation_report_tracks_per_email_node_breakdown_and_filter(client, session, outbox):
    multi_nodes = [
        {"id": "t", "kind": "Trigger", "label": "Subscribes"},
        {
            "id": "e1",
            "kind": "Email",
            "label": "Welcome Email",
            "config": {"subject": "Welcome!", "html": "<p>Step 1</p>"},
        },
        {
            "id": "e2",
            "kind": "Email",
            "label": "Follow-up Email",
            "config": {"subject": "Follow-up!", "html": "<p>Step 2</p>"},
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    multi_edges = [
        {"source": "t", "target": "e1"},
        {"source": "e1", "target": "e2"},
        {"source": "e2", "target": "end"},
    ]
    saved = await _automation(
        client,
        name="Two Step Funnel",
        nodes=multi_nodes,
        edges=multi_edges,
        triggerConfig={"requireApproval": False},
    )
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200

    await make_contact(client, "maya@example.com", name="Maya")
    await automation_service.process_due_enrollments(session)
    assert len(outbox.outbox) == 2

    # Mark only the first email (e1) as opened
    msg1 = (
        await session.execute(
            select(EmailMessage).where(
                EmailMessage.automation_id == saved["id"],
                EmailMessage.automation_node_id == "e1",
            )
        )
    ).scalar_one()
    msg1.first_opened_at = utcnow()
    msg1.is_bot_suspected = False
    await session.commit()

    full_report = (await client.get(f"{BASE}/{saved['id']}/report")).json()["data"]
    assert full_report["sent"] == 2
    assert full_report["opened"] == 1
    assert len(full_report["nodeBreakdown"]) == 2
    by_node = {n["nodeId"]: n for n in full_report["nodeBreakdown"]}
    assert by_node["e1"]["sent"] == 1 and by_node["e1"]["opened"] == 1
    assert by_node["e2"]["sent"] == 1 and by_node["e2"]["opened"] == 0
    assert len(full_report["messages"]) == 2

    # Filtering by ?nodeId=e2 returns only Follow-up Email metrics and messages
    e2_report = (
        await client.get(f"{BASE}/{saved['id']}/report", params={"nodeId": "e2"})
    ).json()["data"]
    assert e2_report["selectedNodeId"] == "e2"
    assert e2_report["sent"] == 1
    assert e2_report["opened"] == 0
    assert len(e2_report["messages"]) == 1
    assert e2_report["messages"][0]["nodeId"] == "e2"


async def test_pause_leaves_a_due_step_unclaimed(client, session, outbox):
    saved = await _automation(client, triggerConfig={"requireApproval": False})
    await client.post(f"{BASE}/{saved['id']}/activate")
    await make_contact(client, "bea@example.com", name="Bea")
    await automation_service.process_due_enrollments(session)
    assert (await client.post(f"{BASE}/{saved['id']}/pause")).status_code == 200
    await session.execute(
        update(AutomationEnrollment).values(next_run_at=utcnow() - dt.timedelta(minutes=1))
    )
    await session.commit()
    assert await automation_service.process_due_enrollments(session) == 0
    assert len(outbox.outbox) == 1


async def test_automation_report_tracks_per_email_node_breakdown_and_filter(client, session, outbox):
    multi_nodes = [
        {"id": "t", "kind": "Trigger", "label": "Subscribes"},
        {
            "id": "e1",
            "kind": "Email",
            "label": "Welcome Email",
            "config": {"subject": "Welcome!", "html": "<p>Step 1</p>"},
        },
        {
            "id": "e2",
            "kind": "Email",
            "label": "Follow-up Email",
            "config": {"subject": "Follow-up!", "html": "<p>Step 2</p>"},
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    multi_edges = [
        {"source": "t", "target": "e1"},
        {"source": "e1", "target": "e2"},
        {"source": "e2", "target": "end"},
    ]
    saved = await _automation(
        client,
        name="Two Step Funnel",
        nodes=multi_nodes,
        edges=multi_edges,
        triggerConfig={"requireApproval": False},
    )
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200

    await make_contact(client, "maya@example.com", name="Maya")
    await automation_service.process_due_enrollments(session)
    assert len(outbox.outbox) == 2

    # Mark only the first email (e1) as opened
    msg1 = (
        await session.execute(
            select(EmailMessage).where(
                EmailMessage.automation_id == saved["id"],
                EmailMessage.automation_node_id == "e1",
            )
        )
    ).scalar_one()
    msg1.first_opened_at = utcnow()
    msg1.is_bot_suspected = False
    await session.commit()

    full_report = (await client.get(f"{BASE}/{saved['id']}/report")).json()["data"]
    assert full_report["sent"] == 2
    assert full_report["opened"] == 1
    assert len(full_report["nodeBreakdown"]) == 2
    by_node = {n["nodeId"]: n for n in full_report["nodeBreakdown"]}
    assert by_node["e1"]["sent"] == 1 and by_node["e1"]["opened"] == 1
    assert by_node["e2"]["sent"] == 1 and by_node["e2"]["opened"] == 0
    assert len(full_report["messages"]) == 2

    # Filtering by ?nodeId=e2 returns only Follow-up Email metrics and messages
    e2_report = (
        await client.get(f"{BASE}/{saved['id']}/report", params={"nodeId": "e2"})
    ).json()["data"]
    assert e2_report["selectedNodeId"] == "e2"
    assert e2_report["sent"] == 1
    assert e2_report["opened"] == 0
    assert len(e2_report["messages"]) == 1
    assert e2_report["messages"][0]["nodeId"] == "e2"


def _until_nodes(until: str) -> list[dict]:
    nodes = [dict(node) for node in NODES]
    nodes[2] = {**nodes[2], "config": {"mode": "until", "until": until}}
    return nodes


def test_delay_until_parses_iso_and_ignores_durations():
    assert automation_service.delay_until({"config": {"amount": 1, "unit": "days"}}) is None
    assert automation_service.delay_until({"config": {"mode": "until", "until": "nope"}}) is None
    moment = automation_service.delay_until(
        {"config": {"mode": "until", "until": "2030-01-02T03:04:00.000Z"}}
    )
    assert moment == dt.datetime(2030, 1, 2, 3, 4, tzinfo=dt.UTC)


async def test_wait_until_date_validates_and_schedules(client, session, outbox):
    blank = await _automation(client, name="No date", nodes=_until_nodes(""))
    check = (await client.post(f"{BASE}/{blank['id']}/validate")).json()["data"]
    assert check["problems"] == [
        {"nodeId": "d", "message": "Pick the date and time this wait should end"}
    ]

    future = (utcnow() + dt.timedelta(days=3)).replace(microsecond=0)
    saved = await _automation(
        client,
        name="Fixed date",
        nodes=_until_nodes(future.isoformat()),
        triggerConfig={"requireApproval": False},
    )
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200
    contact = await make_contact(client, "cy@example.com", name="Cy")
    await automation_service.process_due_enrollments(session)
    waiting = (
        await session.execute(
            select(AutomationEnrollment).where(AutomationEnrollment.contact_id == contact["id"])
        )
    ).scalar_one()
    assert waiting.current_node_id == "d"
    assert waiting.next_run_at == future


async def test_wait_until_past_date_continues_right_away(client, session, outbox):
    past = (utcnow() - dt.timedelta(days=1)).isoformat()
    saved = await _automation(
        client, name="Past", nodes=_until_nodes(past), triggerConfig={"requireApproval": False}
    )
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200
    contact = await make_contact(client, "dee@example.com", name="Dee")
    await automation_service.process_due_enrollments(session)
    waiting = (
        await session.execute(
            select(AutomationEnrollment).where(AutomationEnrollment.contact_id == contact["id"])
        )
    ).scalar_one()
    assert waiting.next_run_at <= utcnow()


async def test_test_send_uses_the_chosen_step_and_follows_the_edges(client, outbox):
    template = (
        await client.post(
            "/api/v1/templates",
            json={
                "name": "Note",
                "subject": "From the template",
                "html": "<p>Template body</p>",
                "design": [],
            },
        )
    ).json()["data"]
    nodes = [
        {"id": "t", "kind": "Trigger", "label": "Subscribes"},
        {
            "id": "late",
            "kind": "Email",
            "label": "Later",
            "config": {"subject": "Second", "html": "<p>Second</p>"},
        },
        {
            "id": "first",
            "kind": "Email",
            "label": "First",
            "config": {"templateId": template["id"]},
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    edges = [
        {"source": "t", "target": "first"},
        {"source": "first", "target": "late"},
        {"source": "late", "target": "end"},
    ]
    saved = await _automation(client, nodes=nodes, edges=edges)

    default = await client.post(f"{BASE}/{saved['id']}/test", json={"email": "qa@example.com"})
    assert default.status_code == 200, default.text
    assert outbox.outbox[-1].subject == "[Test] From the template"
    assert "Template body" in outbox.outbox[-1].html

    chosen = await client.post(
        f"{BASE}/{saved['id']}/test", json={"email": "qa@example.com", "nodeId": "late"}
    )
    assert chosen.status_code == 200, chosen.text
    assert outbox.outbox[-1].subject == "[Test] Second"

    wrong = await client.post(
        f"{BASE}/{saved['id']}/test", json={"email": "qa@example.com", "nodeId": "t"}
    )
    assert wrong.status_code == 409


async def test_other_workspace_cannot_read_the_automation(client):
    saved = await _automation(client)
    other = await client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Other",
            "email": "other-auto@example.com",
            "password": "password123",
            "workspaceName": "Other Workspace",
            "mailingAddress": "1 Market Street",
            "fromName": "Other Workspace",
            "fromEmail": "other-auto-from@example.com",
        },
    )
    token = other.json()["data"]["accessToken"]
    client.headers["Authorization"] = f"Bearer {token}"
    assert (await client.get(f"{BASE}/{saved['id']}")).status_code == 404


async def test_sync_ses_endpoint(client):
    saved = await _automation(client)
    res = await client.post(f"{BASE}/{saved['id']}/sync-ses")
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert "checked" in data
    assert "openedCount" in data


async def test_automation_test_send_resolves_real_contact(client, outbox):
    await client.post(
        "/api/v1/contacts",
        json={
            "email": "ravi@example.com",
            "name": "Ravi Kumar",
            "attributes": {"company": "ZozoCorp"},
        },
    )
    nodes = [
        {"id": "t", "kind": "Trigger", "label": "Subscribes"},
        {
            "id": "e1",
            "kind": "Email",
            "label": "Welcome",
            "config": {
                "subject": "Welcome {{first_name}}!",
                "html": "<p>Hi {{first_name}}, full: {{name}}, company: {{company}}</p>",
            },
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    edges = [{"source": "t", "target": "e1"}, {"source": "e1", "target": "end"}]
    saved = await _automation(client, nodes=nodes, edges=edges)

    res = await client.post(f"{BASE}/{saved['id']}/test", json={"email": "ravi@example.com"})
    assert res.status_code == 200, res.text
    sent = outbox.outbox[-1]
    assert sent.subject == "[Test] Welcome Ravi!"
    assert "Hi Ravi, full: Ravi Kumar, company: ZozoCorp" in sent.html
    assert "Test" not in sent.html.replace("List-Unsubscribe", "")


async def test_new_contact_requires_approval_accept_and_reject(client, session, outbox):
    auto1 = await _automation(client, name="Welcome Flow")
    auto2 = await _automation(client, name="Product Intro")
    assert (await client.post(f"{BASE}/{auto1['id']}/activate")).status_code == 200
    assert (await client.post(f"{BASE}/{auto2['id']}/activate")).status_code == 200

    # Adding a new contact queues pending approvals and does NOT send emails automatically
    await make_contact(client, "neha@example.com", name="Neha Sharma")
    assert await automation_service.process_due_enrollments(session) == 0
    assert len(outbox.outbox) == 0

    pending = (await client.get(f"{BASE}/approvals/pending")).json()["data"]
    assert len(pending) == 2
    by_name = {item["automationName"]: item for item in pending}
    assert set(by_name) == {"Welcome Flow", "Product Intro"}
    assert by_name["Welcome Flow"]["contactEmail"] == "neha@example.com"

    # Reject Product Intro -> never sends mail
    rej = await client.post(f"{BASE}/approvals/{by_name['Product Intro']['id']}/reject")
    assert rej.status_code == 200
    assert await automation_service.process_due_enrollments(session) == 0
    assert len(outbox.outbox) == 0

    # Accept Welcome Flow -> activates enrollment and triggers scheduler immediately
    acc = await client.post(f"{BASE}/approvals/{by_name['Welcome Flow']['id']}/approve")
    assert acc.status_code == 200
    assert len(outbox.outbox) == 1
    assert "Neha" in outbox.outbox[0].html

    # Pending queue is now empty
    remaining = (await client.get(f"{BASE}/approvals/pending")).json()["data"]
    assert remaining == []

    # Bulk reject on another new contact
    await make_contact(client, "arjun@example.com", name="Arjun Rao")
    pending2 = (await client.get(f"{BASE}/approvals/pending")).json()["data"]
    assert len(pending2) == 2
    bulk = await client.post(
        f"{BASE}/approvals/bulk",
        json={"ids": [p["id"] for p in pending2], "decision": "reject"},
    )
    assert bulk.status_code == 200
    assert bulk.json()["data"]["affected"] == 2
    assert (await client.get(f"{BASE}/approvals/pending")).json()["data"] == []
    assert await automation_service.process_due_enrollments(session) == 0
    assert len(outbox.outbox) == 1


async def test_tag_trigger_activation_and_enroll_only_targets_tagged_contacts(
    client, session, outbox
):
    await make_contact(client, "vip1@example.com", name="VIP One", tags=["VIP"])
    await make_contact(client, "vip2@example.com", name="VIP Two", tags=["vip"])
    await make_contact(client, "other@example.com", name="Other Tag", tags=["Regular"])
    await make_contact(client, "plain1@example.com", name="Plain One")
    await make_contact(client, "plain2@example.com", name="Plain Two")

    nodes = [
        {"id": "t", "kind": "Trigger", "label": "Tag is added"},
        {
            "id": "e1",
            "kind": "Email",
            "label": "VIP Offer",
            "config": {"subject": "VIP Only", "html": "<p>Hello {{name}}</p>"},
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    edges = [{"source": "t", "target": "e1"}, {"source": "e1", "target": "end"}]
    saved = await _automation(
        client,
        name="VIP Tag Flow",
        trigger="Tag is added",
        triggerType="tag_added",
        triggerConfig={"tag": "VIP"},
        nodes=nodes,
        edges=edges,
    )

    # Activate -> must ONLY enroll the 2 VIP contacts, NOT all 5 contacts
    act = await client.post(f"{BASE}/{saved['id']}/activate")
    assert act.status_code == 200, act.text
    await automation_service.process_due_enrollments(session)

    recipients = sorted(mail.to for mail in outbox.outbox)
    assert recipients == ["vip1@example.com", "vip2@example.com"]

    # Calling /enroll-subscribers without restart enrolls 0 more
    again = await client.post(f"{BASE}/{saved['id']}/enroll-subscribers")
    assert again.status_code == 200
    assert again.json()["data"]["enrolled"] == 0

    # Calling /enroll-subscribers?restart=true re-runs ONLY the 2 VIP contacts
    rerun = await client.post(f"{BASE}/{saved['id']}/enroll-subscribers?restart=true")
    assert rerun.status_code == 200
    assert rerun.json()["data"]["enrolled"] == 2
    await automation_service.process_due_enrollments(session)
    assert sorted(mail.to for mail in outbox.outbox) == [
        "vip1@example.com",
        "vip1@example.com",
        "vip2@example.com",
        "vip2@example.com",
    ]


async def test_segment_bulk_tag_removed_and_sqs_click_triggers(client, session, outbox):
    from app.services import sqs_event_service

    pro1 = await make_contact(client, "pro1@example.com", name="Pro 1", tags=["Pro"])
    late = await make_contact(client, "late@example.com", name="Late Joiner", tags=["Trial"])
    await make_contact(client, "free@example.com", name="Free User")

    seg = (
        await client.post(
            "/api/v1/segments",
            json={"name": "Pro Segment", "tags": ["Pro"], "matchType": "any"},
        )
    ).json()["data"]

    simple_nodes = [
        {"id": "t", "kind": "Trigger", "label": "Trigger"},
        {
            "id": "e1",
            "kind": "Email",
            "label": "Notice",
            "config": {"subject": "Triggered", "html": "<p>Hi {{name}}</p>"},
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    simple_edges = [{"source": "t", "target": "e1"}, {"source": "e1", "target": "end"}]

    # 1. list_added trigger only enrolls Pro Segment contacts on activate, and enrolls live when tagged
    seg_auto = await _automation(
        client,
        name="Pro Segment Flow",
        trigger="Added to list / segment",
        triggerType="list_added",
        triggerConfig={"segmentId": seg["id"]},
        nodes=simple_nodes,
        edges=simple_edges,
    )
    assert (await client.post(f"{BASE}/{seg_auto['id']}/activate")).status_code == 200
    await session.rollback()
    await automation_service.process_due_enrollments(session)
    assert [m.to for m in outbox.outbox] == ["pro1@example.com"]

    # Live: Late Joiner gets tag "Pro" -> matches Pro Segment -> list_added fires!
    await client.patch(f"/api/v1/contacts/{late['id']}", json={"tags": ["Trial", "Pro"]})
    await session.rollback()
    await automation_service.process_due_enrollments(session)
    assert sorted(m.to for m in outbox.outbox) == ["late@example.com", "pro1@example.com"]

    # 2. tag_removed trigger: 0 enrolled on activate; fires when bulk-untag removes "Trial"
    outbox.outbox.clear()
    rem_auto = await _automation(
        client,
        name="Trial Removed Flow",
        trigger="Tag is removed",
        triggerType="tag_removed",
        triggerConfig={"tag": "Trial"},
        nodes=simple_nodes,
        edges=simple_edges,
    )
    assert (await client.post(f"{BASE}/{rem_auto['id']}/activate")).status_code == 200
    await session.rollback()
    await automation_service.process_due_enrollments(session)
    assert len(outbox.outbox) == 0

    untag_res = await client.post(
        "/api/v1/contacts/bulk-untag",
        json={"ids": [late["id"], pro1["id"]], "tag": "Trial"},
    )
    assert untag_res.status_code == 200
    assert untag_res.json()["data"]["affected"] == 1
    await session.rollback()
    await automation_service.process_due_enrollments(session)
    assert [m.to for m in outbox.outbox] == ["late@example.com"]

    # 3. link_clicked trigger via SQS Click event
    outbox.outbox.clear()
    click_auto = await _automation(
        client,
        name="Pricing Click Flow",
        trigger="Email link clicked",
        triggerType="link_clicked",
        triggerConfig={"urlContains": "/pricing"},
        nodes=simple_nodes,
        edges=simple_edges,
    )
    assert (await client.post(f"{BASE}/{click_auto['id']}/activate")).status_code == 200

    await session.rollback()
    prev_msg = (
        await session.scalars(
            select(EmailMessage).where(EmailMessage.contact_id == pro1["id"]).limit(1)
        )
    ).first()
    assert prev_msg is not None
    prev_msg.provider_message_id = "ses-msg-click-test-1"
    await session.commit()

    await sqs_event_service.process_sqs_event_payload(
        session,
        {
            "eventType": "Click",
            "mail": {"messageId": "ses-msg-click-test-1"},
            "click": {
                "timestamp": utcnow().isoformat(),
                "link": "https://zozomarket.com/pricing?plan=pro",
            },
        },
    )
    await session.commit()
    await automation_service.process_due_enrollments(session)
    assert [m.to for m in outbox.outbox] == ["pro1@example.com"]


async def test_update_field_and_goal_nodes_update_contact_and_record_milestone(
    client, session, outbox
):
    nodes = [
        {"id": "t", "kind": "Trigger", "label": "Subscribes"},
        {
            "id": "uf",
            "kind": "Update field",
            "label": "Qualify Lead",
            "config": {"field": "stage", "value": "Qualified"},
        },
        {
            "id": "cond",
            "kind": "Condition",
            "label": "Is Qualified?",
            "config": {"type": "field_equals", "field": "stage", "value": "qualified"},
        },
        {
            "id": "goal",
            "kind": "Goal",
            "label": "Qualified Milestone",
            "config": {"tag": "GoalHit", "afterGoal": "continue"},
        },
        {
            "id": "mail",
            "kind": "Email",
            "label": "Congrats Email",
            "config": {
                "subject": "Milestone: {{last_goal}}",
                "html": "<p>Stage={{stage}} Goal={{last_goal}}</p>",
            },
        },
        {"id": "end", "kind": "End", "label": "End"},
    ]
    edges = [
        {"source": "t", "target": "uf"},
        {"source": "uf", "target": "cond"},
        {"source": "cond", "target": "goal", "sourceHandle": "true"},
        {"source": "cond", "target": "end", "sourceHandle": "false"},
        {"source": "goal", "target": "mail"},
        {"source": "mail", "target": "end"},
    ]
    saved = await _automation(
        client,
        name="Update Field & Goal Flow",
        nodes=nodes,
        edges=edges,
        triggerConfig={"requireApproval": False},
    )
    assert (await client.post(f"{BASE}/{saved['id']}/activate")).status_code == 200

    contact = await make_contact(client, "kiran@example.com", name="Kiran")
    await automation_service.process_due_enrollments(session)

    # Contact attributes and tags must reflect both Update Field and Goal
    refreshed = (await client.get(f"/api/v1/contacts/{contact['id']}")).json()["data"]
    assert refreshed["attributes"]["stage"] == "Qualified"
    assert refreshed["attributes"]["last_goal"] == "Qualified Milestone"
    assert "GoalHit" in refreshed["tags"]

    # Email rendered after Update field & Goal sees both custom attributes
    assert len(outbox.outbox) == 1
    assert outbox.outbox[0].subject == "Milestone: Qualified Milestone"
    assert "Stage=Qualified Goal=Qualified Milestone" in outbox.outbox[0].html

    # Stats report goals_reached == 1 and completed == 1
    stats = (await client.get(f"{BASE}/{saved['id']}/stats")).json()["data"]
    assert stats["goals_reached"] == 1
    assert stats["completed"] == 1
