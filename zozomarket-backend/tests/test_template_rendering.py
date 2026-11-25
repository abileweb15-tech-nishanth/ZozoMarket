"""Tests for commercial email template HTML rendering and static template asset inlining."""

from pathlib import Path

from app.services.media_service import read_local_media_bytes
from app.services.ses_email import _extract_inline_media
from app.services.template_service import render_blocks


def test_render_blocks_includes_outlook_mso_guards_and_resets():
    html = render_blocks(
        [{"type": "heading", "text": "Hello World", "size": 24}],
        preheader="Quick preview",
        global_style={"contentWidth": 600, "outerBg": "#f4f5f7", "contentBg": "#ffffff"},
    )
    assert "<!--[if mso]>" in html
    assert "mso-table-lspace:0pt" in html
    assert "-webkit-text-size-adjust:100%" in html
    assert "{{unsubscribe_url}}" in html


def test_render_blocks_dark_product_card_is_outlook_safe_and_readable():
    html = render_blocks(
        [
            {
                "type": "product",
                "bg": "#141417",
                "color": "#ffffff",
                "image": "http://localhost:8000/static/template-assets/promo-bf-prod1.jpg",
                "productMeta": {
                    "title": "Chrono 01",
                    "description": "Sapphire crystal watch",
                    "price": "$149.00",
                    "compareAtPrice": "$298.00",
                    "badge": "50% OFF",
                    "ctaLabel": "Claim Deal",
                    "ctaUrl": "https://example.com/deal",
                    "layout": "horizontal",
                    "borderColor": "#27272a",
                    "buttonColor": "#f59e0b",
                    "buttonTextColor": "#09090b",
                },
            }
        ],
        global_style={"contentBg": "#09090b", "outerBg": "#000000"},
    )
    # Must NOT emit 8-digit hex alpha (unsupported in Outlook Desktop)
    assert "#f59e0b1a" not in html.lower()
    # Description on dark surface uses light gray instead of dark gray
    assert "color:#d1d5db" in html
    assert "background-color:#f59e0b;color:#09090b" in html


def test_render_blocks_full_bleed_banner_and_outlined_button_and_dark_footer():
    html = render_blocks(
        [
            {
                "type": "banner",
                "paddingTop": 0,
                "paddingBottom": 0,
                "paddingLeft": 0,
                "paddingRight": 0,
                "borderRadius": 0,
                "bg": "#09090b",
                "color": "#ffffff",
                "bannerMeta": {
                    "eyebrow": "PRIVATE ACCESS",
                    "headline": "50% OFF EVERYTHING",
                    "subtext": "Ends Sunday.",
                    "couponCode": "BF50",
                    "showCoupon": True,
                    "ctaLabel": "Shop Now",
                    "ctaUrl": "https://example.com",
                    "accentColor": "#141417",
                    "ctaColor": "#f59e0b",
                },
            },
            {
                "type": "button",
                "text": "Read Docs",
                "link": "https://example.com/docs",
                "bg": "#ffffff",
                "color": "#4f46e5",
                "borderWidth": 1,
                "borderColor": "#6366f1",
            },
            {
                "type": "button",
                "text": "Needs Work",
                "link": "https://example.com/feedback?rating=poor",
                "bg": "#e11d48",
                "bgTransparent": True,
                "color": "#ffffff",
            },
            {
                "type": "spacer",
                "padding": 20,
                "bg": "#0f172a",
            },
            {
                "type": "footer",
                "text": "Acme Studio · {{unsubscribe_url}}",
                "bg": "#0f172a",
                "color": "#cbd5e1",
            },
        ],
        global_style={"buttonBg": "#4f46e5", "contentBg": "#ffffff"},
    )
    # Banner supports full-bleed 0px padding and 0px border-radius
    assert "padding:0px 0px 0px 0px;background-color:#09090b" in html
    # Outlined white button keeps white bg instead of falling back to buttonBg
    assert "border:1px solid #6366f1;background-color:#ffffff;color:#4f46e5" in html
    # Transparent-outer button inside columns keeps its explicit button fill color
    assert "background-color:transparent;font-family:" in html
    assert "background-color:#e11d48;color:#ffffff" in html
    # Spacer carries explicit background color
    assert "height:20px;line-height:20px;background-color:#0f172a;" in html
    # Dark footer inherits readable link color instead of hardcoded #6b7280
    assert 'href="{{unsubscribe_url}}" style="color:#cbd5e1;text-decoration:underline;"' in html


def test_template_assets_resolve_for_ses_cid_inlining_and_block_traversal():
    assets_dir = Path(__file__).resolve().parents[1] / "app" / "static" / "template-assets"
    assets = list(assets_dir.glob("*.*"))
    assert len(assets) >= 54, f"Expected at least 54 template assets, found {len(assets)}"

    sample_url = "http://localhost:8000/static/template-assets/welcome-modern-hero.jpg"
    resolved = read_local_media_bytes(sample_url)
    assert resolved is not None
    data, mime, filename = resolved
    assert len(data) > 1000
    assert mime == "image/jpeg"
    assert filename == "welcome-modern-hero.jpg"

    # Path traversal must be rejected
    assert read_local_media_bytes("http://localhost:8000/static/template-assets/../../main.py") is None

    # SES inline extraction rewrites localhost template-asset URL to cid:
    rewritten, attachments = _extract_inline_media(f'<img src="{sample_url}" alt="hero">')
    assert "cid:zm-" in rewritten
    assert len(attachments) == 1
    assert attachments[0]["ContentType"] == "image/jpeg"
    assert attachments[0]["ContentDisposition"] == "INLINE"
