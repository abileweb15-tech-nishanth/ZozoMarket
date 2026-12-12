import re

BASE = "/api/v1/forms"


async def _live_form(client, **extra):
    body = {
        "name": "Newsletter Signup",
        "title": "Join us",
        "tags": ["Newsletter"],
        "fields": [{"name": "company", "label": "Company", "required": True}],
        **extra,
    }
    form = (await client.post(BASE, json=body)).json()["data"]
    assert form["status"] == "Draft" and form["slug"] == "newsletter-signup"
    resp = await client.patch(f"{BASE}/{form['id']}", json={"status": "Live"})
    return resp.json()["data"]


async def test_public_submission_creates_contact(client, anon_client):
    form = await _live_form(client)
    slug = form["slug"]

    config = await anon_client.get(f"/api/v1/public/forms/{slug}")
    assert config.status_code == 200 and config.json()["data"]["title"] == "Join us"
    await anon_client.post(f"/api/v1/public/forms/{slug}/view")

    missing = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit", json={"email": "lead@example.com"}
    )
    assert missing.status_code == 400 and missing.json()["details"] == ["Company"]

    ok = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={
            "email": "Lead@Example.com",
            "name": "Lea",
            "fields": {"company": "Acme", "evil": "x"},
        },
    )
    assert ok.status_code == 200
    assert ok.json()["data"]["requiresConfirmation"] is False

    contacts = (await client.get("/api/v1/contacts")).json()["data"]
    assert len(contacts) == 1
    lead = contacts[0]
    assert lead["email"] == "lead@example.com" and lead["tags"] == ["Newsletter"]
    assert lead["attributes"] == {"company": "Acme"}  # unknown fields dropped
    assert lead["source"] == "Signup Form"

    stats = (await client.get(f"{BASE}/{form['id']}")).json()["data"]
    assert stats["views"] == 1 and stats["subs"] == 1 and stats["conversionRate"] == 100.0


async def test_honeypot_and_consent(client, anon_client):
    form = await _live_form(client, fields=[])
    url = f"/api/v1/public/forms/{form['slug']}/submit"
    bot = await anon_client.post(url, json={"email": "bot@example.com", "website": "spam.biz"})
    assert bot.status_code == 200
    no_consent = await anon_client.post(url, json={"email": "x@example.com", "consent": False})
    assert no_consent.status_code == 400
    assert (await client.get("/api/v1/contacts")).json()["total"] == 0


async def test_double_opt_in_flow(client, anon_client, outbox):
    form = await _live_form(client, fields=[], double_opt_in=True)
    resp = await anon_client.post(
        f"/api/v1/public/forms/{form['slug']}/submit", json={"email": "d@example.com"}
    )
    assert resp.json()["data"]["requiresConfirmation"] is True
    contact = (await client.get("/api/v1/contacts")).json()["data"][0]
    assert contact["status"] == "Pending"

    link = re.search(
        r'href="http://testserver(/api/v1/public/confirm/[^"]+)"', outbox.outbox[-1].html
    ).group(1)
    confirm = await anon_client.get(link)
    assert confirm.status_code == 200
    contact = (await client.get(f"/api/v1/contacts/{contact['id']}")).json()["data"]
    assert contact["status"] == "Subscribed"

    bad = await anon_client.get("/api/v1/public/confirm/invalid")
    assert bad.status_code == 400


async def test_draft_forms_are_not_public(client, anon_client):
    form = (await client.post(BASE, json={"name": "Hidden"})).json()["data"]
    assert (await anon_client.get(f"/api/v1/public/forms/{form['slug']}")).status_code == 404
    page = await anon_client.get(f"/api/v1/public/pages/{form['slug']}")
    assert page.status_code == 404


async def test_landing_page_and_slug_uniqueness(client, anon_client):
    form = await _live_form(client, kind="Landing Pages", fields=[])
    page = await anon_client.get(f"/api/v1/public/pages/{form['slug']}")
    assert page.status_code == 200 and "<form" in page.text and "Join us" in page.text

    second = (await client.post(BASE, json={"name": "Newsletter Signup"})).json()["data"]
    assert second["slug"] != form["slug"]
    clash = await client.post(BASE, json={"name": "x", "slug": form["slug"]})
    assert clash.status_code == 409

    listed = (await client.get(BASE, params={"kind": "Landing Pages"})).json()
    assert listed["total"] == 1


async def test_same_name_in_another_workspace_gets_its_own_slug(client, anon_client):
    first = (await client.post(BASE, json={"name": "Shared Name"})).json()["data"]
    other = await anon_client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Other Owner",
            "email": "other-forms@example.com",
            "password": "correct-horse",
            "workspaceName": "Other Studio",
            "mailingAddress": "1 Market Street",
            "fromName": "Other Studio",
            "fromEmail": "other-forms-from@example.com",
        },
    )
    token = other.json()["data"]["accessToken"]
    second = await anon_client.post(
        BASE,
        json={"name": "Shared Name"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert second.status_code == 201, second.text
    assert second.json()["data"]["slug"] != first["slug"]


async def test_update_and_delete_form(client):
    form = (await client.post(BASE, json={"name": "Popup offer", "kind": "Popup Forms"})).json()[
        "data"
    ]
    updated = (
        await client.patch(
            f"{BASE}/{form['id']}",
            json={
                "title": "Get the offer",
                "tags": ["offer"],
                "kind": "Embedded Forms",
                "fields": [
                    {"name": "company", "label": "Company", "type": "text", "required": False}
                ],
            },
        )
    ).json()["data"]
    assert updated["title"] == "Get the offer"
    assert updated["kind"] == "Embedded Forms"
    assert updated["tags"] == ["offer"]
    assert updated["fields"][0]["name"] == "company"

    deleted = await client.delete(f"{BASE}/{form['id']}")
    assert deleted.status_code == 200 and deleted.json()["success"] is True
    assert (await client.get(f"{BASE}/{form['id']}")).status_code == 404


async def test_form_submissions_and_export(client, anon_client):
    form = await _live_form(
        client,
        fields=[
            {"name": "company", "label": "Company", "type": "text", "required": False},
            {"name": "feedback", "label": "Your Feedback", "type": "textarea", "required": False},
        ],
    )
    form_id = form["id"]
    slug = form["slug"]

    # Submit via public endpoint
    submit_res = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={
            "email": "user1@example.com",
            "name": "Alice Developer",
            "fields": {
                "company": "Tech Corp",
                "feedback": "Loving the product so far!",
            },
        },
    )
    assert submit_res.status_code == 200

    # Query admin submissions endpoint
    sub_res = await client.get(f"{BASE}/{form_id}/submissions", params={"page": 1, "pageSize": 25})
    assert sub_res.status_code == 200
    body = sub_res.json()
    data = body["data"]
    assert body["total"] == 1 and body["page"] == 1 and body["pageSize"] == 25
    assert len(data) == 1
    first_sub = data[0]
    assert first_sub["email"] == "user1@example.com"
    assert first_sub["name"] == "Alice Developer"
    assert first_sub["data"]["company"] == "Tech Corp"
    assert first_sub["data"]["feedback"] == "Loving the product so far!"

    # Test CSV export endpoint
    export_res = await client.get(f"{BASE}/{form_id}/export")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers["content-type"]
    csv_text = export_res.text
    assert "user1@example.com" in csv_text
    assert "Alice Developer" in csv_text
    assert "Tech Corp" in csv_text
    assert "Loving the product so far!" in csv_text


async def test_public_form_cors_headers(client, anon_client):
    form = await _live_form(client, fields=[])
    slug = form["slug"]

    preflight = await anon_client.options(
        f"/api/v1/public/forms/{slug}/submit",
        headers={
            "Origin": "https://myblog.example",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert preflight.status_code == 204
    assert preflight.headers.get("access-control-allow-origin") == "https://myblog.example"

    private_preflight = await anon_client.options(
        "/api/v1/forms",
        headers={
            "Origin": "https://myblog.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert private_preflight.headers.get("access-control-allow-origin") != "https://myblog.example"


async def test_native_html_urlencoded_submit_and_metadata(client, anon_client):
    form = await _live_form(client, fields=[{"name": "source_note", "label": "Source", "required": False}])
    slug = form["slug"]

    res = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        data={
            "email": "wp-reader@example.com",
            "name": "WordPress Reader",
            "consent": "on",
            "source_note": "Sidebar widget",
        },
        headers={
            "X-Forwarded-For": "203.0.113.42, 10.0.0.1",
            "User-Agent": "WordPressTestBrowser/1.0",
        },
        follow_redirects=False,
    )
    assert res.status_code == 303
    assert f"/public/pages/{slug}?submitted=1" in res.headers["location"]

    subs = (await client.get(f"{BASE}/{form['id']}/submissions")).json()["data"]
    assert len(subs) == 1
    assert subs[0]["email"] == "wp-reader@example.com"
    assert subs[0]["ipAddress"] == "203.0.113.42"
    assert subs[0]["data"]["source_note"] == "Sidebar widget"


async def test_allowed_domains_enforcement(client, anon_client):
    form = await _live_form(client, fields=[], allowed_domains=["mysite.com"])
    slug = form["slug"]

    blocked = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={"email": "x@example.com"},
        headers={"Origin": "https://evil.example"},
    )
    assert blocked.status_code == 403

    allowed = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={"email": "ok@example.com"},
        headers={"Origin": "https://www.mysite.com"},
    )
    assert allowed.status_code == 200


async def test_design_roundtrip_and_select_validation(client, anon_client):
    form = await _live_form(
        client,
        fields=[{"name": "plan", "label": "Plan", "type": "select", "required": True, "options": ["Free", "Pro"]}],
        design={"buttonText": "Join now", "buttonColor": "#d97706", "layout": "inline", "nameRequired": True},
    )
    slug = form["slug"]

    cfg = (await anon_client.get(f"/api/v1/public/forms/{slug}")).json()["data"]
    assert cfg["design"]["buttonText"] == "Join now"
    assert cfg["design"]["buttonColor"] == "#d97706"
    assert cfg["design"]["layout"] == "inline"
    assert cfg["design"]["nameRequired"] is True

    bad_opt = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={"email": "s@example.com", "name": "Sam", "fields": {"plan": "Invalid"}},
    )
    assert bad_opt.status_code == 400

    ok = await anon_client.post(
        f"/api/v1/public/forms/{slug}/submit",
        json={"email": "s@example.com", "name": "Sam", "fields": {"plan": "Pro"}},
    )
    assert ok.status_code == 200


async def test_embed_script_endpoint(client, anon_client):
    form = await _live_form(client, fields=[])
    slug = form["slug"]

    js_res = await anon_client.get(f"/api/v1/public/forms/{slug}/embed.js")
    assert js_res.status_code == 200
    assert "application/javascript" in js_res.headers["content-type"]
    assert slug in js_res.text

    await client.patch(f"{BASE}/{form['id']}", json={"status": "Paused"})
    paused_res = await anon_client.get(f"/api/v1/public/forms/{slug}/embed.js")
    assert paused_res.status_code == 404


async def test_custom_slug_update_and_cross_workspace_isolation(client, anon_client):
    form1 = await _live_form(client, fields=[])
    old_slug = form1["slug"]

    # Rename slug via PATCH /api/v1/forms/{id}
    renamed = await client.patch(f"{BASE}/{form1['id']}", json={"slug": "vip-summer-waitlist"})
    assert renamed.status_code == 200
    assert renamed.json()["data"]["slug"] == "vip-summer-waitlist"
    assert (await anon_client.get(f"/api/v1/public/forms/{old_slug}")).status_code == 404
    assert (await anon_client.get("/api/v1/public/forms/vip-summer-waitlist")).status_code == 200

    # Second workspace signs up and creates a form with the same display name
    other_signup = await anon_client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Second User",
            "email": "second-owner@example.com",
            "password": "Password123!",
            "workspaceName": "Second Brand",
            "mailingAddress": "99 Broadway",
            "fromName": "Second Brand",
            "fromEmail": "hello@secondbrand.example",
        },
    )
    token2 = other_signup.json()["data"]["accessToken"]
    headers2 = {"Authorization": f"Bearer {token2}"}

    # Explicit collision on custom slug is rejected with 409
    conflict = await anon_client.post(
        BASE,
        json={"name": "VIP Summer Waitlist", "slug": "vip-summer-waitlist"},
        headers=headers2,
    )
    assert conflict.status_code == 409

    # Auto-generated slug from same name succeeds with a distinct slug
    form2_res = await anon_client.post(
        BASE,
        json={"name": "VIP Summer Waitlist"},
        headers=headers2,
    )
    assert form2_res.status_code == 201
    form2 = form2_res.json()["data"]
    assert form2["slug"] != "vip-summer-waitlist"
    assert form2["slug"].startswith("vip-summer-waitlist-")
    await anon_client.patch(f"{BASE}/{form2['id']}", json={"status": "Live"}, headers=headers2)

    # Customer submits to User 1's form -> stored ONLY in User 1's workspace
    await anon_client.post(
        "/api/v1/public/forms/vip-summer-waitlist/submit",
        json={"email": "customer-one@example.com", "name": "Customer One"},
    )
    # Customer submits to User 2's form -> stored ONLY in User 2's workspace
    await anon_client.post(
        f"/api/v1/public/forms/{form2['slug']}/submit",
        json={"email": "customer-two@example.com", "name": "Customer Two"},
    )

    ws1_contacts = [c["email"] for c in (await client.get("/api/v1/contacts")).json()["data"]]
    ws2_contacts = [
        c["email"]
        for c in (await anon_client.get("/api/v1/contacts", headers=headers2)).json()["data"]
    ]
    assert ws1_contacts == ["customer-one@example.com"]
    assert ws2_contacts == ["customer-two@example.com"]

