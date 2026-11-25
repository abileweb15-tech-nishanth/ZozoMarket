import asyncio
import datetime as dt
import time

import pytest

from app.core import security
from app.core.config import settings
from app.services.email_service import EmailDeliveryError, OutboundEmail, get_sender
from app.services.template_service import render_blocks, render_merge_tags


async def test_health(anon_client):
    resp = await anon_client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert (await anon_client.get("/health/ready")).json() == {"status": "ready"}


async def test_management_api_requires_jwt(anon_client):
    resp = await anon_client.get("/api/v1/contacts")
    assert resp.status_code == 401
    body = resp.json()
    assert body == {"success": False, "error": "Missing access token", "code": "unauthorized"}

    bad = await anon_client.get("/api/v1/contacts", headers={"Authorization": "Bearer nope"})
    assert bad.status_code == 401
    assert bad.json()["error"] == "Access token is invalid or expired"


async def test_validation_error_envelope(client):
    resp = await client.post("/api/v1/contacts", json={"email": "not-an-email", "bogus": 1})
    assert resp.status_code == 422
    body = resp.json()
    assert body["success"] is False and body["code"] == "validation_error"
    locs = {tuple(d["loc"]) for d in body["details"]}
    assert ("body", "email") in locs and ("body", "bogus") in locs


async def test_not_found_envelope(client):
    resp = await client.get("/api/v1/campaigns/missing")
    assert resp.status_code == 404
    assert resp.json()["code"] == "not_found"


def test_signed_tokens_roundtrip_and_tamper():
    token = security.sign_token("open", {"m": "abc"})
    assert security.verify_token("open", token) == {"m": "abc"}
    assert security.verify_token("click", token) is None  # wrong purpose
    raw, sig = token.split(".")
    assert security.verify_token("open", f"{raw}x.{sig}") is None
    assert security.verify_token("open", "garbage") is None
    expired = security.sign_token("open", {"m": "abc"}, ttl_seconds=-1)
    time.sleep(0.01)
    assert security.verify_token("open", expired) is None


def test_password_hashing():
    hashed = security.hash_password("s3cret!")
    assert hashed.startswith("scrypt$")
    assert security.verify_password("s3cret!", hashed)
    assert not security.verify_password("wrong", hashed)
    assert not security.verify_password("x", "not-a-hash")


def test_block_rendering_escapes_user_content():
    html = render_blocks(
        [
            {"type": "paragraph", "text": "Compare 1 < 2 and <strong>safe</strong> <script>alert(1)</script>"},
            {"type": "button", "text": "Go", "link": "javascript:alert(1)"},
            {"type": "heading", "text": "Hi", "color": "red;background:url(x)"},
        ]
    )
    assert "<script>" not in html and "alert(1)" not in html
    assert "1 &lt; 2" in html and "<strong>safe</strong>" in html
    assert "javascript:" not in html
    assert "url(x)" not in html


def test_render_blocks_honors_image_width_and_text_style():
    html = render_blocks(
        [
            {
                "type": "image",
                "image": "https://example.com/a.png",
                "width": 240,
                "align": "center",
            },
            {"type": "heading", "text": "Hello", "size": 32, "color": "#112233"},
        ]
    )
    assert 'width="240"' in html
    assert "font-size:32px" in html
    assert "color:#112233" in html
    full = render_blocks([{"type": "image", "image": "https://example.com/a.png"}])
    assert 'width="600"' in full


def test_render_blocks_adds_unsubscribe_when_missing():
    html = render_blocks([{"type": "paragraph", "text": "Hello"}])
    assert "{{unsubscribe_url}}" in html
    kept = render_blocks([{"type": "footer", "text": "See {{unsubscribe_url}}"}])
    assert kept.count("{{unsubscribe_url}}") == 1


def _ses_settings(monkeypatch, *, clear_aws: bool = False, **overrides: object) -> None:
    from app.services.aws_credentials import AwsCredentials, set_aws_credentials_cache

    monkeypatch.setattr(settings, "EMAIL_PROVIDER", "ses")
    if clear_aws:
        set_aws_credentials_cache(None)
    else:
        set_aws_credentials_cache(
            AwsCredentials(
                access_key_id="test-key",
                secret_access_key="test-secret",
                region="ap-southeast-2",
                configuration_set="tracking-set",
                cloudwatch_dimension_name="campaign",
                cloudwatch_dimension_value="zozomarket",
                from_email="sender@example.com",
                from_name="ZozoMarket",
            )
        )
    for name, value in overrides.items():
        monkeypatch.setattr(settings, name, value)


def test_ses_send_forwards_html_and_configuration_set(monkeypatch):
    captured: dict[str, object] = {}

    class FakeClient:
        def send_email(self, **kwargs: object) -> dict[str, str]:
            captured["kwargs"] = kwargs
            return {"MessageId": "ses-1"}

    def fake_boto3_client(service: str, **kwargs: object) -> FakeClient:
        captured["client"] = (service, kwargs.get("region_name"))
        return FakeClient()

    _ses_settings(monkeypatch)
    monkeypatch.setattr("boto3.client", fake_boto3_client)
    get_sender.cache_clear()
    try:
        html = "<p>The fall menu is ready.</p>"
        result = asyncio.run(
            get_sender().send(
                OutboundEmail(
                    to="reader@example.com",
                    subject="[Test] Autumn note",
                    html=html,
                    from_email="other@example.com",
                    from_name="North Studio",
                    reply_to="reply@example.com",
                    headers={"List-Unsubscribe": "<https://example.com/unsub>"},
                )
            )
        )
        request = captured["kwargs"]
        simple = request["Content"]["Simple"]
        assert simple["Body"]["Html"]["Data"] == html
        assert simple["Subject"]["Data"] == "[Test] Autumn note"
        assert request["Destination"]["ToAddresses"] == ["reader@example.com"]
        assert request["FromEmailAddress"] == "North Studio <sender@example.com>"
        assert request["ReplyToAddresses"] == ["reply@example.com"]
        assert request["ConfigurationSetName"] == "tracking-set"
        assert request["EmailTags"] == [{"Name": "campaign", "Value": "zozomarket"}]
        assert simple["Headers"] == [
            {"Name": "List-Unsubscribe", "Value": "<https://example.com/unsub>"}
        ]
        assert captured["client"] == ("sesv2", "ap-southeast-2")
        assert result.provider_message_id == "ses-1"
    finally:
        get_sender.cache_clear()


def test_ses_message_rejected_is_permanent(monkeypatch):
    from botocore.exceptions import ClientError

    class FakeClient:
        def send_email(self, **_kwargs: object) -> dict[str, str]:
            raise ClientError(
                {"Error": {"Code": "MessageRejected", "Message": "Email address is not verified."}},
                "SendEmail",
            )

    _ses_settings(monkeypatch)
    monkeypatch.setattr("boto3.client", lambda *_args, **_kwargs: FakeClient())
    get_sender.cache_clear()
    try:
        with pytest.raises(EmailDeliveryError, match="MessageRejected") as caught:
            asyncio.run(
                get_sender().send(
                    OutboundEmail(to="reader@example.com", subject="Hi", html="<p>Hi</p>")
                )
            )
        assert caught.value.permanent is True
    finally:
        get_sender.cache_clear()


def test_ses_requires_credentials_before_calling_ses(monkeypatch):
    def refuse(*_args, **_kwargs):
        raise AssertionError("SES was called")

    _ses_settings(monkeypatch, clear_aws=True)
    monkeypatch.setattr("boto3.client", refuse)
    get_sender.cache_clear()
    try:
        with pytest.raises(EmailDeliveryError, match="AWS Access Key ID"):
            asyncio.run(
                get_sender().send(
                    OutboundEmail(to="reader@example.com", subject="Hi", html="<p>Hi</p>")
                )
            )
    finally:
        get_sender.cache_clear()


def test_ses_daily_counts_read_cloudwatch(monkeypatch):
    from app.services import ses_stats
    from app.services.aws_credentials import AwsCredentials, set_aws_credentials_cache

    ses_stats._CACHE.clear()
    seen: list[str] = []

    class FakeCloudWatch:
        def get_metric_statistics(self, **kwargs: object) -> dict[str, object]:
            seen.append(str(kwargs["MetricName"]))
            assert kwargs["Namespace"] == "AWS/SES"
            assert kwargs["Dimensions"] == [{"Name": "campaign", "Value": "zozomarket"}]
            if kwargs["MetricName"] == "Delivery":
                return {
                    "Datapoints": [
                        {"Timestamp": dt.datetime(2026, 10, 26, tzinfo=dt.UTC), "Sum": 3}
                    ]
                }
            if kwargs["MetricName"] == "Send":
                return {
                    "Datapoints": [
                        {"Timestamp": dt.datetime(2026, 10, 26, tzinfo=dt.UTC), "Sum": 4}
                    ]
                }
            return {"Datapoints": []}

    set_aws_credentials_cache(
        AwsCredentials(
            access_key_id="test-key",
            secret_access_key="test-secret",
            region="ap-southeast-2",
        )
    )
    monkeypatch.setattr(settings, "SES_CLOUDWATCH_DIMENSION_NAME", "campaign")
    monkeypatch.setattr(settings, "SES_CLOUDWATCH_DIMENSION_VALUE", "zozomarket")
    seen_regions: list[object] = []

    def fake_cw_client(service: str, **kwargs: object) -> FakeCloudWatch:
        seen_regions.append((service, kwargs.get("region_name")))
        return FakeCloudWatch()

    monkeypatch.setattr("boto3.client", fake_cw_client)
    day = dt.date(2026, 10, 26)
    try:
        result = asyncio.run(ses_stats.daily_counts(day, day))
    finally:
        ses_stats._CACHE.clear()
    assert seen_regions == [("cloudwatch", "ap-southeast-2")]
    assert result is not None
    assert result[day]["delivered"] == 3
    assert result[day]["sent"] == 4
    assert result[day]["opens"] == 0
    assert set(seen) == {"Send", "Delivery", "Open", "Click", "Bounce"}


def test_merge_tags_escape_values():
    out = render_merge_tags("Hi {{ first_name }}!{{unknown}}", {"first_name": "<b>Al</b>"})
    assert out == "Hi &lt;b&gt;Al&lt;/b&gt;!"


def test_ses_inlines_local_media_images_as_cid(monkeypatch):
    from app.services.media_service import get_storage

    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    key = "ab/cdef0123456789.png"
    storage = get_storage()
    target = storage.root / key
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(png_bytes)

    captured: dict[str, object] = {}

    class FakeClient:
        def send_email(self, **kwargs: object) -> dict[str, str]:
            captured["kwargs"] = kwargs
            return {"MessageId": "ses-cid-1"}

    _ses_settings(monkeypatch)
    monkeypatch.setattr("boto3.client", lambda *_a, **_kw: FakeClient())
    try:
        html = f'<p>Look:</p><img src="http://localhost:8000/media/{key}" alt="Hero">'
        result = asyncio.run(
            get_sender().send(
                OutboundEmail(
                    to="reader@example.com",
                    subject="Inline image test",
                    html=html,
                    from_email="sender@example.com",
                    from_name="ZozoMarket",
                )
            )
        )
        assert result.provider_message_id == "ses-cid-1"
        req = captured["kwargs"]
        simple = req["Content"]["Simple"]
        assert "cid:zm-" in simple["Body"]["Html"]["Data"]
        attachments = simple["Attachments"]
        assert len(attachments) == 1
        assert attachments[0]["ContentDisposition"] == "INLINE"
        assert attachments[0]["ContentTransferEncoding"] == "BASE64"
        assert attachments[0]["RawContent"] == png_bytes
        assert attachments[0]["ContentId"].startswith("zm-")
    finally:
        target.unlink(missing_ok=True)


def test_brand_blocks_preserves_custom_builder_design_and_image_order():
    from types import SimpleNamespace
    from app.services.template_service import brand_blocks

    workspace = SimpleNamespace(
        name="nishanth-market",
        from_name="Zozothemes",
        brand_color="#f59e0b",
        font="Inter",
        logo_url="http://localhost:8000/media/f1/logo.png",
        mailing_address="",
    )
    blocks = [
        {
            "id": "b1-logo",
            "type": "logo",
            "text": "Zozo Market platform",
            "color": "#ffffff",
            "bg": "#ffa200",
            "image": None,
        },
        {
            "id": "b2-image",
            "type": "image",
            "text": "Image",
            "image": "http://localhost:8000/media/52/hero.jpg",
        },
        {"id": "b3-paragraph", "type": "paragraph", "text": "Hi, {{first_name}}"},
        {"id": "b4-footer", "type": "footer", "text": "Zozo maarketing · {{unsubscribe_url}}"},
    ]
    branded = brand_blocks(blocks, workspace)
    html = render_blocks(branded)

    assert "Zozo Market platform" in html
    assert "color:#ffffff;background-color:#ffa200" in html
    assert "http://localhost:8000/media/f1/logo.png" not in html
    assert "Zozo maarketing" in html
    assert html.index("Zozo Market platform") < html.index("http://localhost:8000/media/52/hero.jpg")
    assert html.index("http://localhost:8000/media/52/hero.jpg") < html.index("Hi, {{first_name}}")
    assert html.index("Hi, {{first_name}}") < html.index("Zozo maarketing")


def test_merge_tags_aliases_and_contact_attributes():
    from app.services.template_service import contact_variables

    vars_from_attrs = contact_variables(
        "",
        "priya@example.com",
        {"first_name": "Priya", "last_name": "Nair", "company": "Acme"},
    )
    assert vars_from_attrs["first_name"] == "Priya"
    assert vars_from_attrs["last_name"] == "Nair"
    assert vars_from_attrs["name"] == "Priya Nair"
    assert vars_from_attrs["company"] == "Acme"

    rendered = render_merge_tags(
        "Hello {{First_Name}} {{lastName}} ({{contact.name}}) from {{Company}} <{{EMAIL}}>",
        vars_from_attrs,
    )
    assert rendered == "Hello Priya Nair (Priya Nair) from Acme <priya@example.com>"


async def test_render_endpoint_preserves_tags_when_substitute_tags_false(client):
    payload = {
        "design": [{"type": "paragraph", "text": "Hi {{first_name}}, welcome {{name}}!"}],
        "preheader": "Welcome",
        "substituteTags": False,
    }
    res = await client.post("/api/v1/templates/render", json=payload)
    assert res.status_code == 200, res.text
    html = res.json()["data"]["html"]
    assert "{{first_name}}" in html
    assert "{{name}}" in html
    assert "{{unsubscribe_url}}" in html
    assert "Alex" not in html


async def test_profile_avatar_upload_and_remove(client):
    png_bytes = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15c4"
    res = await client.post(
        "/api/v1/auth/me/avatar",
        files={"file": ("avatar.png", png_bytes, "image/png")},
    )
    assert res.status_code == 200, res.text
    avatar_url = res.json()["data"]["avatarUrl"]
    assert avatar_url

    me = await client.get("/api/v1/auth/me")
    assert me.status_code == 200
    assert me.json()["data"]["avatarUrl"] == avatar_url

    bad = await client.post(
        "/api/v1/auth/me/avatar",
        files={"file": ("note.pdf", b"%PDF-1.4\n", "application/pdf")},
    )
    assert bad.status_code >= 400

    cleared = await client.delete("/api/v1/auth/me/avatar")
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["data"]["avatarUrl"] is None

    me_after = await client.get("/api/v1/auth/me")
    assert me_after.status_code == 200
    assert me_after.json()["data"]["avatarUrl"] is None
