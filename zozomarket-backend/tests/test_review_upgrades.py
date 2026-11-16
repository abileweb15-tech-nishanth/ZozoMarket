"""Tests for production security, Builder v2 rendering/XSS safety, Tags CRUD, and Automation triggers/actions."""

from types import SimpleNamespace

from pydantic import SecretStr

from app.core.config import settings
from app.services import automation_service, captcha_service
from app.services.template_service import sanitize_rich_html
from tests.conftest import account_body, make_contact


async def test_auth_config_and_recaptcha_enforcement(anon_client, monkeypatch):
    cfg_off = await anon_client.get("/api/v1/auth/config")
    assert cfg_off.status_code == 200
    assert cfg_off.json()["data"]["recaptchaEnabled"] is False

    monkeypatch.setattr(settings, "RECAPTCHA_ENABLED", True)
    monkeypatch.setattr(settings, "RECAPTCHA_VERSION", "v3")
    monkeypatch.setattr(settings, "RECAPTCHA_SITE_KEY", "test-site-key")
    monkeypatch.setattr(settings, "RECAPTCHA_SECRET_KEY", SecretStr("test-secret-key"))

    cfg_on = await anon_client.get("/api/v1/auth/config")
    assert cfg_on.status_code == 200
    assert cfg_on.json()["data"]["recaptchaEnabled"] is True
    assert cfg_on.json()["data"]["recaptchaVersion"] == "v3"
    assert cfg_on.json()["data"]["recaptchaSiteKey"] == "test-site-key"

    # Missing token returns 403 captcha_required
    missing = await anon_client.post("/api/v1/auth/signup", json=account_body())
    assert missing.status_code == 403
    assert missing.json()["code"] == "captcha_required"

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, data):
            token = data.get("response")
            if token == "good-token":
                body = {"success": True, "score": 0.9}
            elif token == "expired-token":
                body = {"success": False, "error-codes": ["timeout-or-duplicate"]}
            elif token == "bad-key-token":
                body = {"success": False, "error-codes": ["invalid-input-secret"]}
            else:
                body = {"success": False, "error-codes": ["invalid-input-response"]}
            return SimpleNamespace(raise_for_status=lambda: None, json=lambda: body)

    monkeypatch.setattr(captcha_service.httpx, "AsyncClient", _FakeClient)

    expired = await anon_client.post(
        "/api/v1/auth/login",
        json={"email": "test@example.com", "password": "password123", "captchaToken": "expired-token"},
    )
    assert expired.status_code == 403
    assert expired.json()["code"] == "captcha_expired"

    misconfigured = await anon_client.post(
        "/api/v1/auth/login",
        json={"email": "test@example.com", "password": "password123", "captchaToken": "bad-key-token"},
    )
    assert misconfigured.status_code == 403
    assert misconfigured.json()["code"] == "captcha_misconfigured"

    bad = await anon_client.post(
        "/api/v1/auth/signup", json=account_body(captchaToken="bad-token")
    )
    assert bad.status_code == 403
    assert bad.json()["code"] == "captcha_failed"

    good = await anon_client.post(
        "/api/v1/auth/signup", json=account_body(captchaToken="good-token")
    )
    assert good.status_code == 201, good.text


def test_rich_text_sanitizer_strips_xss_and_preserves_safe_formatting():
    raw = (
        '<p>Hello <strong>world</strong> and <a href="https://example.com" onclick="alert(1)">'
        "safe link</a></p>"
        "<script>alert('xss')</script>"
        '<a href="javascript:alert(2)">bad link</a>'
    )
    cleaned = sanitize_rich_html(raw)
    assert "<strong>world</strong>" in cleaned
    assert 'href="https://example.com"' in cleaned
    assert "<script" not in cleaned
    assert "onclick" not in cleaned
    assert "javascript:" not in cleaned


async def test_builder_v2_nested_columns_blocks_and_global_styles(client):
    payload = {
        "name": "Builder V2 Launch",
        "category": "Product Launch",
        "subject": "Welcome {{first_name}}",
        "preheader": "Big update",
        "globalStyle": {
            "outerBg": "#f1f5f9",
            "contentBg": "#ffffff",
            "contentWidth": 620,
            "fontFamily": "Georgia, serif",
            "textColor": "#1e293b",
            "linkColor": "#0ea5e9",
            "contentPadding": 12,
            "cardRadius": 12,
        },
        "design": [
            {
                "type": "banner",
                "text": "Spring Collection",
                "bannerMeta": {
                    "eyebrow": "NEW DROP",
                    "headline": "Fresh Arrivals",
                    "subtext": "Save 20% today",
                    "couponCode": "SAVE20",
                    "showCoupon": True,
                    "ctaLabel": "Shop Drop",
                    "ctaUrl": "https://example.com/drop",
                    "accentColor": "#312e81",
                    "ctaColor": "#ffffff",
                },
            },
            {
                "type": "columns",
                "columnLayout": "60-40",
                "columns": [
                    [
                        {
                            "type": "paragraph",
                            "text": "<strong>Rich left</strong> <script>alert(1)</script>",
                        }
                    ],
                    [
                        {
                            "type": "button",
                            "text": "Email Support",
                            "actionType": "email",
                            "mailtoEmail": "support@example.com",
                            "mailtoSubject": "Help",
                            "hoverBg": "#4338ca",
                            "borderRadius": 12,
                            "fullWidth": True,
                        }
                    ],
                ],
            },
            {
                "type": "product",
                "productMeta": {
                    "title": "Starter Kit",
                    "price": "$49.00",
                    "description": "Everything included",
                    "ctaLabel": "Buy Now",
                    "ctaUrl": "https://example.com/kit",
                },
            },
            {
                "type": "social",
                "socialItems": [
                    {"platform": "website", "url": "https://example.com", "label": "Site"},
                    {"platform": "x", "url": "https://x.com/zozo", "label": "X"},
                ],
            },
            {
                "type": "footer",
                "text": "Custom footer note",
                "unsubscribeText": "Opt out anytime",
                "showUnsubscribe": True,
            },
        ],
    }

    resp = await client.post("/api/v1/templates", json=payload)
    assert resp.status_code == 201, resp.text
    tpl = resp.json()["data"]

    html = tpl["html"]
    assert "Fresh Arrivals" in html
    assert "SAVE20" in html
    assert "<strong>Rich left</strong>" in html
    assert "<script>" not in html
    assert "mailto:support@example.com" in html
    assert "Starter Kit" in html
    assert "Opt out anytime" in html
    assert "#4338ca" in html
    assert tpl["globalStyle"]["contentWidth"] == 620
    assert tpl["globalStyle"]["fontFamily"] == "Georgia, serif"


async def test_workspace_tags_crud_cascade_and_automation_parity(client, session):
    # Create workspace tag and assign to contact
    tag_resp = await client.post(
        "/api/v1/tags",
        json={"name": "VIP Buyer", "color": "#10b981", "description": "High LTV"},
    )
    assert tag_resp.status_code == 201, tag_resp.text
    tag_id = tag_resp.json()["data"]["id"]

    contact = await make_contact(
        client, "vip@example.com", name="Ada", tags=["VIP Buyer"], source="Checkout"
    )

    listed = (await client.get("/api/v1/tags")).json()["data"]
    assert any(t["name"] == "VIP Buyer" and t["count"] == 1 for t in listed)

    # Rename tag cascades across contacts
    renamed = await client.patch(f"/api/v1/tags/{tag_id}", json={"name": "VIP Gold"})
    assert renamed.status_code == 200
    assert renamed.json()["data"]["name"] == "VIP Gold"

    refreshed_contact = (await client.get(f"/api/v1/contacts/{contact['id']}")).json()["data"]
    assert "VIP Gold" in refreshed_contact["tags"]

    # Create automation triggered on tag_removed -> Condition(field_equals) -> Update field -> End
    auto_resp = await client.post(
        "/api/v1/automations",
        json={
            "name": "Winback Tag Removed",
            "trigger": "Tag removed",
            "triggerType": "tag_removed",
            "triggerConfig": {"tag": "VIP Gold"},
            "nodes": [
                {"id": "t", "kind": "Trigger", "label": "Tag removed", "position": {"x": 0, "y": 0}},
                {
                    "id": "c",
                    "kind": "Condition",
                    "label": "Checkout user",
                    "config": {"type": "field_equals", "field": "source", "value": "checkout"},
                    "position": {"x": 0, "y": 140},
                },
                {
                    "id": "e",
                    "kind": "Email",
                    "label": "Winback email",
                    "config": {"subject": "Come back", "html": "<p>Special offer</p>"},
                    "position": {"x": -120, "y": 280},
                },
                {
                    "id": "u",
                    "kind": "Update field",
                    "label": "Mark tier",
                    "config": {"field": "tier", "value": "Winback"},
                    "position": {"x": -120, "y": 420},
                },
                {"id": "end", "kind": "End", "label": "End", "position": {"x": 0, "y": 560}},
            ],
            "edges": [
                {"source": "t", "target": "c"},
                {"source": "c", "target": "e", "sourceHandle": "true"},
                {"source": "e", "target": "u"},
                {"source": "c", "target": "end", "sourceHandle": "false"},
                {"source": "u", "target": "end"},
            ],
        },
    )
    assert auto_resp.status_code == 201, auto_resp.text
    auto_id = auto_resp.json()["data"]["id"]
    act = await client.post(f"/api/v1/automations/{auto_id}/activate")
    assert act.status_code == 200, act.text

    # Delete tag triggers TAG_REMOVED automation or updates contact tags
    del_tag = await client.patch(
        f"/api/v1/contacts/{contact['id']}",
        json={"tags": []},
    )
    assert del_tag.status_code == 200

    await automation_service.process_due_enrollments(session)
    updated_contact = (await client.get(f"/api/v1/contacts/{contact['id']}")).json()["data"]
    assert updated_contact["attributes"].get("tier") == "Winback"

    # Cleanup /api/v1/tags DELETE
    del_resp = await client.delete(f"/api/v1/tags/{tag_id}")
    assert del_resp.status_code == 200
