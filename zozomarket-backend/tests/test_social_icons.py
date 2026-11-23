"""Tests for email-safe PNG social icons, static hosting, and SES CID inlining."""

from pathlib import Path

from app.services.media_service import read_local_media_bytes
from app.services.ses_email import _extract_inline_media
from app.services.template_service import (
    _SOCIAL_BRANDS,
    _SOCIAL_SHAPES,
    _SOCIAL_THEMES,
    render_blocks,
)

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"
SOCIAL_ICONS_DIR = Path(__file__).resolve().parents[1] / "app" / "static" / "social-icons"


def test_all_social_icon_png_assets_exist_and_are_valid_png():
    assert len(_SOCIAL_BRANDS) == 20
    assert len(_SOCIAL_THEMES) == 5
    assert len(_SOCIAL_SHAPES) == 4
    for theme in _SOCIAL_THEMES:
        for shape in _SOCIAL_SHAPES:
            for platform in _SOCIAL_BRANDS:
                path = SOCIAL_ICONS_DIR / f"{theme}-{shape}" / f"{platform}.png"
                assert path.is_file(), f"Missing social icon PNG: {path}"
                assert path.read_bytes().startswith(PNG_MAGIC)


def test_social_block_renders_email_safe_img_tags_without_text_badges():
    html = render_blocks(
        [
            {
                "type": "social",
                "align": "center",
                "socialTheme": "dark",
                "socialShape": "rounded",
                "socialSize": 32,
                "socialGap": 8,
                "socialItems": [
                    {
                        "platform": "instagram",
                        "url": "https://instagram.com/zozo",
                        "label": "Instagram",
                    },
                    {
                        "platform": "whatsapp",
                        "url": "https://wa.me/15551234567",
                        "label": "WhatsApp",
                    },
                    {"platform": "email", "url": "hello@zozomarket.com", "label": "Email"},
                ],
            }
        ]
    )

    assert "/static/social-icons/dark-rounded/instagram.png" in html
    assert "/static/social-icons/dark-rounded/whatsapp.png" in html
    assert "/static/social-icons/dark-rounded/email.png" in html
    assert 'alt="Instagram" width="32" height="32" border="0"' in html
    assert 'href="mailto:hello@zozomarket.com"' in html
    assert ">IG<" not in html


async def test_static_social_icon_endpoint_serves_png_with_immutable_cache(anon_client):
    res = await anon_client.get("/static/social-icons/dark-rounded/instagram.png")
    assert res.status_code == 200
    assert res.headers["content-type"] == "image/png"
    assert "immutable" in res.headers.get("cache-control", "")
    assert res.content.startswith(PNG_MAGIC)


def test_local_media_resolver_and_ses_cid_inline_for_social_icons():
    resolved = read_local_media_bytes(
        "http://localhost:8000/static/social-icons/brand-circle/youtube.png"
    )
    assert resolved is not None
    data, mime, filename = resolved
    assert data.startswith(PNG_MAGIC)
    assert mime == "image/png"
    assert filename == "youtube.png"

    # Path traversal attempts must be rejected
    assert read_local_media_bytes("http://localhost:8000/static/social-icons/../../main.py") is None

    # Localhost URLs get rewritten to cid: inline attachments; public HTTPS URLs stay external
    local_icon = "http://localhost:8000/static/social-icons/dark-rounded/instagram.png"
    public_icon = "https://api.zozomarket.com/static/social-icons/dark-rounded/x.png"
    sample_html = (
        f'<img src="{local_icon}" width="32">'
        f'<img src="{local_icon}" width="32">'
        f'<img src="{public_icon}" width="32">'
    )
    rewritten, attachments = _extract_inline_media(sample_html)
    assert len(attachments) == 1
    assert attachments[0]["ContentType"] == "image/png"
    assert attachments[0]["ContentDisposition"] == "INLINE"
    assert "cid:" in rewritten
    assert "https://api.zozomarket.com/static/social-icons/dark-rounded/x.png" in rewritten


async def test_template_api_accepts_expanded_social_platforms_and_white_theme(client):
    resp = await client.post(
        "/api/v1/templates",
        json={
            "name": "Dark Footer Socials",
            "category": "Newsletter",
            "subject": "Connect with us",
            "design": [
                {
                    "type": "social",
                    "bg": "#111827",
                    "socialTheme": "white",
                    "socialShape": "plain",
                    "socialSize": 28,
                    "socialGap": 12,
                    "socialItems": [
                        {
                            "platform": "threads",
                            "url": "https://threads.net/@zozo",
                            "label": "Threads",
                        },
                        {
                            "platform": "telegram",
                            "url": "https://t.me/zozo",
                            "label": "Telegram",
                        },
                        {
                            "platform": "github",
                            "url": "https://github.com/zozo",
                            "label": "GitHub",
                        },
                    ],
                }
            ],
        },
    )
    assert resp.status_code == 201, resp.text
    html = resp.json()["data"]["html"]
    assert "/static/social-icons/white-plain/threads.png" in html
    assert "/static/social-icons/white-plain/telegram.png" in html
    assert "/static/social-icons/white-plain/github.png" in html
