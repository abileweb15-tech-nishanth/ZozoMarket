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
