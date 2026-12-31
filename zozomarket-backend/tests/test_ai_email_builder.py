"""Tests for AI-Powered Email Builder endpoints (Visual Blocks & Responsive HTML)."""

import httpx
from pydantic_ai.models.test import TestModel
from sqlalchemy import select

from app.ai.agents.email_normalizer import normalize_generated_blocks, sanitize_generated_html
from app.ai.gateway import reset_ai_rate_limiter
from app.ai.provider import reset_test_model_override, set_test_model_override
from app.core import database
from app.core.config import settings
from app.main import app
from app.models.ai import AIUsageLog
from app.services import auth_service


async def _super_admin_headers() -> dict[str, str]:
    async with database.SessionLocal() as session:
        await auth_service.ensure_super_admin(session)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as c:
        resp = await c.post(
            "/api/v1/auth/login",
            json={
                "email": settings.SUPER_ADMIN_EMAIL,
                "password": settings.SUPER_ADMIN_PASSWORD,
                "portal": "admin",
            },
        )
        assert resp.status_code == 200, resp.text
        return {"Authorization": f"Bearer {resp.json()['data']['accessToken']}"}


def test_email_normalizer_and_html_sanitizer():
    blocks, style = normalize_generated_blocks(
        [
            {"type": "heading", "text": "Weekend Sale<script>alert(1)</script>"},
            {"type": "button", "text": "Shop Now", "link": "javascript:alert(1)"},
            {"type": "unknown_block", "text": "ignored"},
        ],
        workspace=None,
    )
    types = [b["type"] for b in blocks]
    assert "heading" in types
    assert "button" in types
    assert "footer" in types  # CAN-SPAM footer always guaranteed
    assert "unknown_block" not in types

    heading = next(b for b in blocks if b["type"] == "heading")
    assert "<script>" not in heading["text"]

    btn = next(b for b in blocks if b["type"] == "button")
    assert not btn["link"].startswith("javascript:")
    assert style["contentWidth"] == 600

    dirty_html = (
        "```html\n"
        '<html><body><script>evil()</script><a href="javascript:alert(1)" onclick="hack()">Buy</a>'
        "<p>Hello {{first_name}}</p></body></html>\n"
        "```"
    )
    clean = sanitize_generated_html(dirty_html, workspace=None)
    assert "```" not in clean
    assert "<script>" not in clean
    assert "onclick=" not in clean
    assert "javascript:" not in clean
    assert "{{unsubscribe_url}}" in clean


async def test_email_builder_blocks_create_and_refine(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    token = set_test_model_override(TestModel())
    try:
        r_create = await client.post(
            "/api/v1/ai/email-builder/blocks",
            json={
                "prompt": "Weekend 25% off bookstore sale email",
                "tone": "Friendly",
                "mode": "create",
            },
        )
        assert r_create.status_code == 200, r_create.text
        data = r_create.json()["data"]
        assert data["subject"]
        assert len(data["blocks"]) >= 2
        assert any(b["type"] == "footer" for b in data["blocks"])
        assert data["globalStyle"]["contentWidth"] >= 480
        assert data["usage"]["totalTokens"] > 0

        r_refine = await client.post(
            "/api/v1/ai/email-builder/blocks",
            json={
                "prompt": "Make the headline punchier and add a promo banner",
                "tone": "Urgent",
                "mode": "refine",
                "currentSubject": data["subject"],
                "currentPreheader": data["preheader"],
                "currentBlocks": data["blocks"],
                "currentGlobalStyle": data["globalStyle"],
            },
        )
        assert r_refine.status_code == 200, r_refine.text
        assert len(r_refine.json()["data"]["blocks"]) >= 2

        async with database.SessionLocal() as db:
            logs = (
                await db.execute(
                    select(AIUsageLog).where(AIUsageLog.feature == "email_builder_blocks")
                )
            ).scalars().all()
            assert len(logs) == 2
            assert all(log.key_source == "platform" and log.status == "success" for log in logs)
    finally:
        reset_test_model_override(token)


async def test_email_builder_html_and_word_limit(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    token = set_test_model_override(TestModel())
    try:
        r_html = await client.post(
            "/api/v1/ai/email-builder/html",
            json={
                "prompt": "Clean responsive weekly newsletter HTML email",
                "tone": "Professional",
                "mode": "create",
            },
        )
        assert r_html.status_code == 200, r_html.text
        data = r_html.json()["data"]
        assert "{{unsubscribe_url}}" in data["html"]
        assert data["usage"]["totalTokens"] > 0

        # Prompts > 250 words are rejected with 422
        too_long = await client.post(
            "/api/v1/ai/email-builder/html",
            json={"prompt": " ".join(["promo"] * 251), "tone": "Friendly", "mode": "create"},
        )
        assert too_long.status_code == 422

        async with database.SessionLocal() as db:
            logs = (
                await db.execute(
                    select(AIUsageLog).where(AIUsageLog.feature == "email_builder_html")
                )
            ).scalars().all()
            assert len(logs) == 1
    finally:
        reset_test_model_override(token)


async def test_email_builder_credit_exhaustion_and_byok(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    admin_headers = await _super_admin_headers()

    me = await client.get("/api/v1/auth/me")
    user_id = me.json()["data"]["id"]

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as admin_client:
        lim = await admin_client.patch(
            f"/api/v1/admin/ai/users/{user_id}/limit",
            headers=admin_headers,
            json={"tokenLimit": 10},
        )
        assert lim.status_code == 200

    token = set_test_model_override(TestModel())
    try:
        r1 = await client.post(
            "/api/v1/ai/email-builder/blocks",
            json={"prompt": "Launch announcement", "tone": "Friendly", "mode": "create"},
        )
        assert r1.status_code == 200

        # Second call blocked with 402 platform_ai_credits_exhausted
        r2 = await client.post(
            "/api/v1/ai/email-builder/blocks",
            json={"prompt": "Follow up offer", "tone": "Urgent", "mode": "create"},
        )
        assert r2.status_code == 402
        assert r2.json()["code"] == "platform_ai_credits_exhausted"

        # Save own key and switch to BYOK
        save_byok = await client.patch(
            "/api/v1/ai/settings",
            json={
                "keySource": "byok",
                "customProvider": "openai",
                "customModelName": "gpt-4o-mini",
                "customApiKey": "sk-test-email-builder-byok-key-12345",
            },
        )
        assert save_byok.status_code == 200

        # BYOK call succeeds
        r3 = await client.post(
            "/api/v1/ai/email-builder/blocks",
            json={"prompt": "Holiday sale email", "tone": "Minimal", "mode": "create"},
        )
        assert r3.status_code == 200

        async with database.SessionLocal() as db:
            byok_logs = (
                await db.execute(
                    select(AIUsageLog).where(
                        AIUsageLog.feature == "email_builder_blocks",
                        AIUsageLog.key_source == "byok",
                    )
                )
            ).scalars().all()
            assert len(byok_logs) == 1
    finally:
        reset_test_model_override(token)


def test_themes_contrast_bento_columns_and_retry_diversity():
    from app.ai.agents.email_themes import (
        THEME_CATALOG,
        contrast_ratio,
        ensure_readable_contrast,
        select_theme_for_prompt,
    )

    # Distinct prompts pick distinct modern themes
    t_luxe = select_theme_for_prompt(
        prompt="Luxury dark-mode VIP smartwatch launch",
        tone="Professional",
        requested_style="auto",
        brand={"brandColor": "#0d5c4d"},
    )
    assert t_luxe.key == "dark_luxe"
    assert t_luxe.is_dark is True

    t_book = select_theme_for_prompt(
        prompt="Cozy weekend bookstore editorial newsletter",
        tone="Friendly",
        requested_style="auto",
        brand={"brandColor": "#0d5c4d"},
    )
    assert t_book.key == "editorial"

    # Retry with avoid_theme rotates to a different theme
    t_retry = select_theme_for_prompt(
        prompt="Luxury dark-mode VIP smartwatch launch",
        tone="Professional",
        requested_style="auto",
        brand={"brandColor": "#0d5c4d"},
        avoid_theme="dark_luxe",
    )
    assert t_retry.key != "dark_luxe"

    # WCAG contrast fixes unreadable dark-on-dark text
    fixed = ensure_readable_contrast("#111827", "#18181b")
    assert contrast_ratio(fixed, "#18181b") >= 4.5

    # Bento 2-column card styling is hydrated cleanly on dark theme
    blocks, style = normalize_generated_blocks(
        [
            {
                "type": "columns",
                "col1_title": "Fast Shipping",
                "col1_text": "Free 2-day delivery.",
                "col2_title": "2-Year Warranty",
                "col2_text": "Covered on every order.",
            }
        ],
        workspace=None,
        theme=THEME_CATALOG["dark_luxe"],
    )
    assert style["outerBg"] == "#09090b"
    assert style["contentBg"] == "#18181b"
    col_blk = next(b for b in blocks if b["type"] == "columns")
    assert len(col_blk["columnStyles"]) == 2
    assert col_blk["columnStyles"][0]["bg"] == "#27272a"
    assert col_blk["columnStyles"][0]["borderRadius"] == 12


async def test_workspace_ai_memory_feedback_and_isolation(client: httpx.AsyncClient):
    from tests.conftest import account_body

    # 1. Create custom brand rule
    r_add = await client.post(
        "/api/v1/ai/memory",
        json={
            "memoryType": "brand_rule",
            "title": "Bookstore Voice",
            "content": "Prefer warm editorial serif layouts and highlight free shipping over $35.",
        },
    )
    assert r_add.status_code == 201, r_add.text
    mem_id = r_add.json()["data"]["id"]

    # 2. Record Keep & Discard design feedback
    r_fb = await client.post(
        "/api/v1/ai/email-builder/feedback",
        json={
            "outcome": "kept",
            "theme": "editorial",
            "tone": "Friendly",
            "targetKind": "visual",
            "summary": "Editorial bookstore digest",
            "prompt": "Weekly bookstore digest",
        },
    )
    assert r_fb.status_code == 200, r_fb.text
    assert r_fb.json()["data"]["memoryType"] == "kept_design"

    # 3. List returns both custom rule and learned preference
    r_list = await client.get("/api/v1/ai/memory")
    assert r_list.status_code == 200
    assert len(r_list.json()["data"]) == 2

    # 4. Tenant isolation: another workspace cannot delete our memory
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as other:
        created = await other.post(
            "/api/v1/auth/signup",
            json=account_body(email="mem-other@example.com", workspaceName="Other Mem Org"),
        )
        assert created.status_code == 201
        other_headers = {"Authorization": f"Bearer {created.json()['data']['accessToken']}"}
        r_del_other = await other.delete(f"/api/v1/ai/memory/{mem_id}", headers=other_headers)
        assert r_del_other.status_code == 404

    # 5. Owner can delete memory cleanly
    r_del = await client.delete(f"/api/v1/ai/memory/{mem_id}")
    assert r_del.status_code == 200


def test_ten_scenario_intent_block_selection_and_theme_matrix():
    """Phase 9 regression matrix covering all 10 required email scenarios."""
    from app.ai.agents.block_catalog import select_blocks_for_intent
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_themes import select_theme_for_prompt

    brand = {"brandColor": "#0d5c4d", "name": "ZozoMarket"}

    # 1. Internship Offer Letter (MUST NOT be promotional or bold_promo!)
    i1 = analyze_email_intent_rules("Write an internship offer letter for a Software Engineering Intern")
    assert i1.category == "recruitment"
    assert i1.sub_intent == "internship_offer"
    assert i1.allows_promotion is False
    assert i1.allows_product_showcase is False
    b1 = select_blocks_for_intent(i1)
    assert "product" in b1.forbidden_blocks
    assert "social" in b1.forbidden_blocks
    assert "banner" in b1.forbidden_blocks
    assert any(item.variant == "callout" for item in b1.recommended_sequence)
    assert any(item.variant == "signature" for item in b1.recommended_sequence)
    t1 = select_theme_for_prompt(prompt="Internship offer letter", tone="Professional", requested_style="auto", brand=brand, intent=i1)
    assert t1.key not in ("bold_promo", "dark_luxe", "vibrant_event")

    # 2. Job Rejection Email (NO banner, NO product, NO button, NO social!)
    i2 = analyze_email_intent_rules("Send a polite job rejection email for our Backend Developer role")
    assert i2.category == "recruitment"
    assert i2.sub_intent == "job_rejection"
    assert i2.requires_cta is False
    b2 = select_blocks_for_intent(i2)
    for forbidden in ("banner", "product", "button", "social", "columns"):
        assert forbidden in b2.forbidden_blocks
    t2 = select_theme_for_prompt(prompt="Job rejection email", tone="Professional", requested_style="auto", brand=brand, intent=i2)
    assert t2.key == "minimal_exec"

    # 3. Product Launch Announcement (including natural phrasing "Announce the launch of...")
    i3 = analyze_email_intent_rules("Announce the launch of our new Chrono-X titanium smartwatch at $299")
    assert i3.category == "marketing"
    assert i3.sub_intent == "product_launch"
    assert i3.allows_product_showcase is True
    b3 = select_blocks_for_intent(i3)
    assert "banner" in b3.allowed_blocks
    assert "product" in b3.allowed_blocks
    assert "columns" in b3.allowed_blocks
    assert "button" in b3.allowed_blocks

    # 4. Discount Campaign
    i4 = analyze_email_intent_rules("Weekend 30% off flash sale discount campaign with coupon SAVE30")
    assert i4.category == "promotional"
    assert i4.allows_promotion is True
    b4 = select_blocks_for_intent(i4)
    assert "banner" in b4.allowed_blocks
    assert "product" in b4.allowed_blocks
    t4 = select_theme_for_prompt(prompt="Weekend 30% off flash sale", tone="Urgent", requested_style="auto", brand=brand, intent=i4)
    assert t4.key == "bold_promo"

    # 5. Meeting Invitation (including natural phrasing "Invite the design team to a ... meeting")
    i5 = analyze_email_intent_rules("Invite the design team to a Q3 Product Roadmap meeting on Thursday at 10 AM")
    assert i5.category == "event_invitation"
    assert i5.sub_intent == "meeting_invitation"
    assert i5.layout_pattern == "professional_document"
    b5 = select_blocks_for_intent(i5)
    assert "product" in b5.forbidden_blocks
    assert "social" in b5.forbidden_blocks
    assert "banner" in b5.forbidden_blocks
    assert "button" in b5.allowed_blocks
    assert any(item.variant == "callout" for item in b5.recommended_sequence)
    t5 = select_theme_for_prompt(prompt="Meeting invitation for Q3 roadmap", tone="Professional", requested_style="auto", brand=brand, intent=i5)
    assert t5.key in ("brand_professional", "minimal_exec", "saas_modern")

    # 6. Welcome Email
    i6 = analyze_email_intent_rules("Warm welcome email for new subscribers joining our platform")
    assert i6.category == "marketing"
    assert i6.sub_intent == "welcome_email"
    b6 = select_blocks_for_intent(i6)
    assert "product" in b6.forbidden_blocks
    assert "columns" in b6.allowed_blocks
    assert "button" in b6.allowed_blocks

    # 7. Password Reset Email
    i7 = analyze_email_intent_rules("Password reset email with secure reset link")
    assert i7.category == "transactional"
    assert i7.sub_intent == "password_reset"
    assert i7.requires_cta is True
    assert i7.details_box_style == "security_notice"
    b7 = select_blocks_for_intent(i7)
    for forbidden in ("banner", "product", "social", "columns"):
        assert forbidden in b7.forbidden_blocks
    assert "button" in b7.allowed_blocks
    assert any(item.variant == "security_notice" for item in b7.recommended_sequence)

    # 8. Payment Confirmation
    i8 = analyze_email_intent_rules("Payment confirmation receipt for Pro Plan monthly subscription")
    assert i8.category == "transactional"
    assert i8.sub_intent == "payment_confirmation"
    b8 = select_blocks_for_intent(i8)
    assert "product" in b8.forbidden_blocks
    assert "banner" in b8.forbidden_blocks
    assert "social" in b8.forbidden_blocks
    assert any(item.variant == "callout" for item in b8.recommended_sequence)

    # 9. Newsletter
    i9 = analyze_email_intent_rules("Weekly newsletter digest with top 3 industry stories")
    assert i9.category == "newsletter"
    assert i9.layout_pattern in ("two_column", "card_based")
    b9 = select_blocks_for_intent(i9)
    assert "columns" in b9.allowed_blocks
    assert "social" in b9.allowed_blocks
    assert "product" in b9.forbidden_blocks
    t9 = select_theme_for_prompt(prompt="Weekly newsletter digest", tone="Friendly", requested_style="auto", brand=brand, intent=i9)
    assert t9.key in ("editorial", "warm_organic")

    # 10. Event Registration Confirmation
    i10 = analyze_email_intent_rules("Event registration confirmation for Annual Design Summit 2027")
    assert i10.category == "transactional"
    assert i10.sub_intent == "event_registration_confirmation"
    b10 = select_blocks_for_intent(i10)
    assert "product" in b10.forbidden_blocks
    assert "social" in b10.forbidden_blocks
    assert "button" in b10.allowed_blocks
    assert any(item.variant == "callout" for item in b10.recommended_sequence)


def test_validator_strips_forbidden_blocks_and_preserves_valid_content():
    """Verify Phase 7 & 8 validator strips irrelevant promo/product blocks and renders cleanly."""
    from app.ai.agents.block_catalog import select_blocks_for_intent
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_themes import THEME_CATALOG
    from app.ai.agents.email_validator import validate_and_repair_blocks
    from app.services.template_service import render_blocks

    intent = analyze_email_intent_rules("Send an internship offer letter for Data Science Intern")
    selection = select_blocks_for_intent(intent)
    theme = THEME_CATALOG["saas_modern"]

    # Simulate an LLM erroneously sneaking a product card, social bar, and empty paragraph into an offer letter
    raw_blocks = [
        {"type": "logo", "text": "Acme Corp"},
        {"type": "heading", "text": "Internship Offer: Data Science Intern"},
        {
            "type": "paragraph",
            "text": "Dear {{first_name}}, we are delighted to offer you the Data Science Intern position at Acme Corp. Your analytical mindset and problem-solving skills stood out throughout our interviews, and we would love to welcome you to our data team.",
        },
        {
            "type": "paragraph",
            "variant": "callout",
            "text": "<strong>Role:</strong> Data Science Intern<br/><strong>Start Date:</strong> [Start Date]<br/><strong>Duration:</strong> [Duration]<br/><strong>Location:</strong> [Location]",
        },
        {
            "type": "paragraph",
            "text": "Please review the full offer terms using the button below and let us know if you have any questions about onboarding or responsibilities.",
        },
        {"type": "product", "text": "Merch Hoodie", "price": "$49.00", "cta_label": "Shop Now"},
        {"type": "paragraph", "text": ""},  # empty block
        {"type": "button", "text": "Review & Accept Offer", "link": "https://acme.example.com/offer"},
        {"type": "paragraph", "variant": "signature", "text": "Warm regards,<br/>[Hiring Manager Name]<br/>Talent Team"},
        {"type": "social"},
        {"type": "footer", "text": "Acme Corp · 100 Main St"},
    ]

    blocks, gstyle = normalize_generated_blocks(raw_blocks, workspace=None, theme=theme, intent=intent)
    report = validate_and_repair_blocks(
        blocks=blocks,
        subject="Internship Offer: Data Science Intern at Acme Corp",
        preheader="Congratulations! Review your internship offer details inside.",
        intent=intent,
        selection_plan=selection,
        global_style=gstyle,
        mode="create",
    )

    assert report.passed is True, report.critical_issues
    assert "product" in report.removed_block_types
    assert "social" in report.removed_block_types

    final_types = [b["type"] for b in report.repaired_blocks]
    assert final_types[0] == "logo"
    assert final_types[-1] == "footer"
    assert "product" not in final_types
    assert "social" not in final_types
    assert "button" in final_types

    # Callout styling applied using existing ZozoMarket block fields (borderWidth, borderRadius, bg)
    callout = next(b for b in report.repaired_blocks if "Start Date" in b.get("text", ""))
    assert callout["borderWidth"] == 1
    assert callout["borderRadius"] == 10
    assert callout["bg"] == theme.surface_bg

    # Renders cleanly with existing template_service without any errors or promo leaks
    html = render_blocks(report.repaired_blocks, global_style=gstyle)
    assert "Data Science Intern" in html
    assert "Merch Hoodie" not in html
    assert "Shop Now" not in html
    assert "Explore Now" not in html


def test_refine_preserves_intent_variants_and_global_style():
    """Verify refine serialization preserves callout/signature variants, intent context, and existing palette."""
    from app.ai.agents.email_builder import (
        compose_blocks_refine_prompt,
        infer_block_variant,
        serialize_blocks_for_refine,
    )
    from app.ai.agents.email_harness import _extract_blocks_context_text
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_themes import (
        THEME_CATALOG,
        build_theme_from_global_style,
        prompt_requests_restyle,
    )

    base_theme = THEME_CATALOG["saas_modern"]
    intent_orig = analyze_email_intent_rules("Write an internship offer letter for Frontend Engineering Intern")
    initial_blocks, initial_style = normalize_generated_blocks(
        [
            {"type": "logo", "text": "ZozoMarket"},
            {"type": "heading", "text": "Internship Offer: Frontend Engineering Intern"},
            {
                "type": "paragraph",
                "text": "Dear {{first_name}}, we are pleased to offer you the Frontend Engineering Intern position.",
            },
            {
                "type": "paragraph",
                "variant": "callout",
                "text": "<strong>Role:</strong> Frontend Engineering Intern<br/><strong>Start Date:</strong> [Start Date]<br/><strong>Stipend:</strong> [Stipend]<br/><strong>Location:</strong> [Location]",
            },
            {"type": "button", "text": "Accept Offer", "link": "https://zozomarket.example.com/offer"},
            {
                "type": "paragraph",
                "variant": "signature",
                "text": "Warm regards,<br/>[Hiring Manager Name]<br/>Engineering Team",
            },
            {"type": "footer", "text": "ZozoMarket · 100 Tech Park"},
        ],
        workspace=None,
        theme=base_theme,
        intent=intent_orig,
    )

    # 1. Variant inference recovers `callout` and `signature` even after normalization stripped `variant`
    callout_blk = next(b for b in initial_blocks if "Start Date" in b.get("text", ""))
    sig_blk = next(b for b in initial_blocks if "Warm regards" in b.get("text", ""))
    assert infer_block_variant(callout_blk) == "callout"
    assert infer_block_variant(sig_blk) == "signature"

    serialized = serialize_blocks_for_refine(initial_blocks)
    ser_callout = next(b for b in serialized if "Start Date" in b.get("text", ""))
    ser_sig = next(b for b in serialized if "Warm regards" in b.get("text", ""))
    assert ser_callout["variant"] == "callout"
    assert ser_sig["variant"] == "signature"

    # 2. Combined context preserves `recruitment / internship_offer` intent even on short fill prompt
    refine_prompt = (
        "Fill details: Candidate Name: Arjun Kumar, Start Date: July 1, 2027, "
        "Stipend: ₹20,000/month, Location: Bengaluru (Hybrid), Manager: Priya Sharma"
    )
    ctx_text = _extract_blocks_context_text(
        "Internship Offer: Frontend Engineering Intern", initial_blocks
    )
    refined_intent = analyze_email_intent_rules(f"{ctx_text}\n\nEdit instruction: {refine_prompt}")
    assert refined_intent.category == "recruitment"
    assert refined_intent.sub_intent == "internship_offer"
    assert prompt_requests_restyle(refine_prompt) is False

    # 3. Anchored theme preserves existing globalStyle & callout borders verbatim
    custom_style = {**initial_style, "outerBg": "#eef2ff", "buttonBg": "#4f46e5", "buttonRadius": 10}
    preserved_theme = build_theme_from_global_style(
        custom_style, fallback_theme=THEME_CATALOG["minimal_exec"], existing_blocks=initial_blocks
    )
    assert preserved_theme.outer_bg == "#eef2ff"
    assert preserved_theme.button_bg == "#4f46e5"
    assert preserved_theme.surface_bg == callout_blk["bg"]
    assert preserved_theme.border_color == callout_blk["borderColor"]

    # 4. Dedicated refine prompt omits competing creation blueprints (`recommendedSequence`, `expectedPlaceholders`)
    prompt_str = compose_blocks_refine_prompt(
        prompt=refine_prompt,
        tone="Professional",
        workspace=None,
        current_subject="Internship Offer: Frontend Engineering Intern",
        current_preheader="Review your internship offer details inside.",
        current_blocks=initial_blocks,
        intent=refined_intent,
    )
    assert "BlockSelectionPlan" not in prompt_str
    assert "expectedPlaceholders" not in prompt_str
    assert '"variant": "callout"' in prompt_str
    assert '"variant": "signature"' in prompt_str
    assert "Arjun Kumar" in prompt_str

    # 5. Normalizer maps LLM aliases like type="callout" / type="signature" instead of silently dropping them
    aliased_blocks, _ = normalize_generated_blocks(
        [
            {"type": "logo", "text": "ZozoMarket"},
            {"type": "callout", "text": "<strong>Start Date:</strong> July 1, 2027<br/><strong>Stipend:</strong> ₹20,000/month"},
            {"type": "signature", "text": "Warm regards,<br/>Priya Sharma"},
            {"type": "footer", "text": "ZozoMarket"},
        ],
        workspace=None,
        theme=preserved_theme,
        intent=refined_intent,
    )
    aliased_callout = next((b for b in aliased_blocks if "July 1, 2027" in b.get("text", "")), None)
    aliased_sig = next((b for b in aliased_blocks if "Priya Sharma" in b.get("text", "")), None)
    assert aliased_callout is not None and aliased_callout["type"] == "paragraph" and aliased_callout["borderWidth"] == 1
    assert aliased_sig is not None and aliased_sig["type"] == "paragraph"

    # 6. Patch-based refine preserves untouched blocks & callout borders byte-for-byte while applying surgical edits
    from app.ai.agents.email_normalizer import apply_refine_patches

    patched_blocks, patched_style = apply_refine_patches(
        initial_blocks,
        [
            {
                "action": "update",
                "idx": 2,
                "text": "Dear Arjun Kumar, we are pleased to offer you the Frontend Engineering Intern position.",
            },
            {
                "action": "update",
                "idx": 3,
                "text": "<strong>Role:</strong> Frontend Engineering Intern<br/><strong>Start Date:</strong> July 1, 2027<br/><strong>Stipend:</strong> ₹20,000/month<br/><strong>Location:</strong> Bengaluru (Hybrid)",
            },
            {
                "action": "update",
                "idx": 5,
                "text": "Warm regards,<br/>Priya Sharma<br/>Engineering Team",
            },
            # Attempt to delete footer must be ignored
            {"action": "delete", "idx": 6},
        ],
        workspace=None,
        current_global_style=custom_style,
        theme=preserved_theme,
        intent=refined_intent,
        restyle=False,
    )
    assert len(patched_blocks) == len(initial_blocks)
    assert patched_blocks[0]["id"] == initial_blocks[0]["id"]
    assert patched_blocks[1]["text"] == initial_blocks[1]["text"]
    assert "Arjun Kumar" in patched_blocks[2]["text"]
    assert "July 1, 2027" in patched_blocks[3]["text"]
    assert "[Start Date]" not in patched_blocks[3]["text"]
    assert patched_blocks[3]["borderWidth"] == 1
    assert patched_blocks[3]["borderRadius"] == 10
    assert patched_blocks[3]["bg"] == initial_blocks[3]["bg"]
    assert patched_blocks[4]["text"] == "Accept Offer"
    assert "Priya Sharma" in patched_blocks[5]["text"]
    assert patched_blocks[-1]["type"] == "footer"
    assert patched_style["outerBg"] == "#eef2ff"
    assert patched_style["buttonBg"] == "#4f46e5"


def test_refine_fidelity_validator_detects_noop_and_missed_replacement():
    """Verify validate_refine_fidelity catches no-op edits, missed replacements, and leftover placeholders."""
    from app.ai.agents.email_validator import validate_html_refine_fidelity, validate_refine_fidelity

    before_blocks = [
        {"type": "heading", "text": "Internship Offer: Frontend Engineering Intern"},
        {
            "type": "paragraph",
            "text": (
                "<strong>Start Date:</strong> [Start Date]<br/>"
                "<strong>Stipend:</strong> ₹20,000/month<br/>"
                "<strong>Location:</strong> Bengaluru (Hybrid)"
            ),
        },
    ]

    # Case 1: Identical blocks (no-op) fails fidelity check
    r_noop = validate_refine_fidelity(
        before_blocks=before_blocks,
        after_blocks=before_blocks,
        before_subject="Internship Offer",
        after_subject="Internship Offer",
        prompt="Replace Bengaluru (Hybrid) with Chennai (On-site) and change the stipend to ₹25,000/month",
    )
    assert r_noop.passed is False
    assert any("identical" in iss.lower() for iss in r_noop.critical_issues)
    assert any("Chennai (On-site)" in iss for iss in r_noop.critical_issues)
    assert any("25,000" in iss for iss in r_noop.critical_issues)

    # Case 2: Partial edit (left old placeholder behind & missed stipend change) fails fidelity check
    partial_blocks = [
        {"type": "heading", "text": "Internship Offer: Frontend Engineering Intern"},
        {
            "type": "paragraph",
            "text": (
                "<strong>Start Date:</strong> [Start Date] July 1, 2027<br/>"
                "<strong>Stipend:</strong> ₹20,000/month<br/>"
                "<strong>Location:</strong> Chennai (On-site)"
            ),
        },
    ]
    r_partial = validate_refine_fidelity(
        before_blocks=before_blocks,
        after_blocks=partial_blocks,
        before_subject="Internship Offer",
        after_subject="Internship Offer",
        prompt="Start Date: July 1, 2027, Stipend: ₹25,000/month",
    )
    assert r_partial.passed is False
    assert any("[Start Date]" in iss for iss in r_partial.critical_issues)
    assert any("25,000" in iss for iss in r_partial.critical_issues)

    # Case 3: Cleanly replaced & filled blocks pass 100%
    clean_blocks = [
        {"type": "heading", "text": "Internship Offer: Frontend Engineering Intern"},
        {
            "type": "paragraph",
            "text": (
                "<strong>Start Date:</strong> July 1, 2027<br/>"
                "<strong>Stipend:</strong> ₹25,000/month<br/>"
                "<strong>Location:</strong> Chennai (On-site)"
            ),
        },
    ]
    r_clean = validate_refine_fidelity(
        before_blocks=before_blocks,
        after_blocks=clean_blocks,
        before_subject="Internship Offer",
        after_subject="Internship Offer",
        prompt="Replace Bengaluru (Hybrid) with Chennai (On-site) and change the stipend to ₹25,000/month",
    )
    assert r_clean.passed is True, r_clean.critical_issues

    # Case 4: HTML refine fidelity catches missed replacement and passes when applied
    html_before = "<html><body><p>Location: Bengaluru (Hybrid)</p></body></html>"
    html_after = "<html><body><p>Location: Chennai (On-site)</p></body></html>"
    assert (
        validate_html_refine_fidelity(
            before_html=html_before,
            after_html=html_before,
            before_subject="Offer",
            after_subject="Offer",
            prompt="Replace Bengaluru (Hybrid) with Chennai (On-site)",
        ).passed
        is False
    )
    assert (
        validate_html_refine_fidelity(
            before_html=html_before,
            after_html=html_after,
            before_subject="Offer",
            after_subject="Offer",
            prompt="Replace Bengaluru (Hybrid) with Chennai (On-site)",
        ).passed
        is True
    )


def test_typography_scale_color_unity_and_inset_callout_rendering():
    """Verify AIBlockDraft default size=0 never clamps to 10/12px, colors stay unified, and callouts render inset."""
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_themes import select_theme_for_prompt
    from app.services.template_service import render_blocks

    intent = analyze_email_intent_rules("Write an internship offer letter for Frontend Engineering Intern")
    brand = {"brandColor": "#d97706", "name": "Nishanth Market"}
    theme = select_theme_for_prompt(
        prompt="Internship offer letter",
        tone="Professional",
        requested_style="auto",
        brand=brand,
        intent=intent,
    )
    # Option A: Professional/recruitment Auto Style anchors button accent to workspace brandColor!
    assert theme.key == "brand_professional"
    assert theme.button_bg == "#d97706"

    # Simulate Gemini omitting `size` (`size=0`) and emitting inconsistent light-grey colors on paragraphs
    raw_blocks = [
        {"type": "logo", "text": "Nishanth Market", "size": 0},
        {"type": "heading", "text": "Internship Offer: Frontend Engineering Intern", "size": 0, "color": "#475569"},
        {"type": "paragraph", "text": "Dear Arjun Kumar, we are thrilled to offer you this internship.", "size": 0, "color": "#64748b"},
        {
            "type": "paragraph",
            "variant": "callout",
            "text": "<strong>Role:</strong> Frontend Intern<br/><strong>Location:</strong> Coimbatore",
            "size": 0,
        },
        {"type": "button", "text": "Review & Accept Offer", "size": 0, "bg": "#4f46e5", "link": "https://example.com/offer"},
        {"type": "paragraph", "variant": "signature", "text": "Sincerely,<br/>Priya Sharma", "size": 0, "color": "#111827"},
        {"type": "footer", "text": "Nishanth Market", "size": 0},
    ]

    blocks, gstyle = normalize_generated_blocks(raw_blocks, workspace=None, theme=theme, intent=intent)
    logo = next(b for b in blocks if b["type"] == "logo")
    heading = next(b for b in blocks if b["type"] == "heading")
    intro = next(b for b in blocks if b["type"] == "paragraph" and "Arjun Kumar" in b["text"])
    callout = next(b for b in blocks if b["type"] == "paragraph" and int(b.get("borderWidth") or 0) >= 1)
    button = next(b for b in blocks if b["type"] == "button")
    signature = next(b for b in blocks if b["type"] == "paragraph" and "Priya Sharma" in b["text"])
    footer = next(b for b in blocks if b["type"] == "footer")

    # 1. Zero-clamping fixed: crisp consistent font sizes everywhere
    assert heading["size"] == 26
    assert intro["size"] == 15
    assert callout["size"] == 15
    assert signature["size"] == 15
    assert button["size"] == 15
    assert footer["size"] == 12
    assert logo["paddingLeft"] == 32 and logo["align"] == "left"

    # 2. Color unity: intro, callout, and signature share identical crisp theme.text_color
    assert intro["color"] == callout["color"] == signature["color"] == theme.text_color
    assert heading["color"] == theme.heading_color
    assert button["bg"] == "#d97706"

    # 3. Rendered email HTML wraps bordered callout inside inset `padding:10px 32px` container
    html = render_blocks(blocks, global_style=gstyle)
    assert "padding:10px 32px;" in html
    assert "border:1px solid #e2e8f0;border-radius:10px;" in html
    assert "font-size:15px;" in html


async def test_all_themes_and_product_banner_blocks_pass_render_endpoint_validation(
    client: httpx.AsyncClient,
):
    """Ensure EVERY AI theme (including pill-button themes & product cards without badge/compareAtPrice) passes /templates/render."""
    from app.ai.agents.email_themes import THEME_CATALOG

    for theme_key, theme in THEME_CATALOG.items():
        blocks, gstyle = normalize_generated_blocks(
            [
                {"type": "logo", "text": "ZozoMarket"},
                {"type": "banner", "text": "Big Launch", "eyebrow": "NEW", "cta_label": "Shop"},
                {"type": "product", "text": "Chrono-X", "price": "$299"},  # no compareAtPrice, no badge
                {"type": "columns", "col1_title": "Fast", "col1_text": "Details", "col2_title": "Safe", "col2_text": "Warranty"},
                {"type": "button", "text": "Pre-Order Now", "link": "https://example.com"},
                {"type": "social"},
                {"type": "footer", "text": "ZozoMarket"},
            ],
            workspace=None,
            theme=theme,
        )
        resp = await client.post(
            "/api/v1/templates/render",
            json={
                "design": blocks,
                "preheader": "Test preview",
                "globalStyle": gstyle,
                "variables": {"first_name": "Alex"},
            },
        )
        assert resp.status_code == 200, f"Theme {theme_key} failed /templates/render: {resp.text}"
        assert resp.json()["data"]["html"]


def test_friendly_ai_error_hides_technical_details():
    """Verify user-facing AI errors never expose model IDs, status codes, or raw provider tracebacks."""
    from app.api.v1.endpoints.ai import _friendly_ai_error

    samples = [
        (RuntimeError("status_code: 503, model_name: gemini-3.5-flash-lite, UNAVAILABLE"), "platform", "email_blocks"),
        (RuntimeError("ConnectTimeout while reaching generativelanguage.googleapis.com"), "platform", "email_html"),
        (RuntimeError("429 RESOURCE_EXHAUSTED quota exceeded for gemini-3.5-flash-lite"), "platform", "assistant"),
        (RuntimeError("429 RESOURCE_EXHAUSTED quota exceeded"), "byok", "email_blocks"),
        (RuntimeError("401 API_KEY_INVALID: API key not valid"), "byok", "key_test"),
        (RuntimeError("404 NOT_FOUND: model gemini-99 does not exist"), "byok", "key_test"),
        (RuntimeError("Unexpected traceback ValueError in internal parser"), "platform", "email_blocks"),
    ]
    for exc, source, ctx in samples:
        msg, code, _ = _friendly_ai_error(exc, key_source=source, context=ctx)
        assert msg and code
        lower = msg.lower()
        for forbidden in ("503", "429", "401", "404", "gemini", "resource_exhausted", "connecttimeout", "traceback"):
            assert forbidden not in lower, f"Technical term '{forbidden}' leaked into user message: {msg}"


def test_html_formatter_padding_guard_logo_constraint_and_validator():
    """Verify minified HTML is cleanly 2-space indented, unpadded bordered boxes get padding, logos are constrained, and validator catches broken CSS."""
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_validator import validate_generated_html

    minified_html = (
        '<!DOCTYPE html><html><head><title>Nova AI</title></head>'
        '<body style="margin:0;padding:0;">'
        '<table role="presentation" width="100%"><tr><td>'
        '<img src="https://example.com/logo.png" alt="ZozoMarket logo" height="140" style="width:140px;height:140px;">'
        '<div style="border:1px solid #e2e8f0;border-radius:10px;padding:0;">'
        '<h2>Your Entire Workflow, Supercharged</h2>'
        '<p>Hi <strong>{{first_name}}</strong>, welcome &amp; enjoy!</p>'
        '</div>'
        '</td></tr></table></body></html>'
    )

    cleaned = sanitize_generated_html(minified_html, workspace=None)
    # 1. Clean 2-space multi-line indentation (not single-line minified)
    assert cleaned.count("\n") >= 12
    assert "  <head>" in cleaned
    assert "  <body>" in cleaned or "  <body " in cleaned
    # 2. Inline tags & merge tags & entities preserved on their line
    assert "Hi <strong>{{first_name}}</strong>, welcome &amp; enjoy!" in cleaned
    assert "{{unsubscribe_url}}" in cleaned
    # 3. Viewport meta & reset style injected
    assert 'name="viewport"' in cleaned
    assert "<style>" in cleaned
    # 4. Logo constrained to max-height:48px
    assert "max-height:48px;" in cleaned
    # 5. Unpadded bordered card got safe fallback padding
    assert "padding:20px 24px;" in cleaned

    # 6. HTML validator catches email-breaking CSS (`position:absolute`) and promo leaks in recruitment emails
    bad_css = '<table><tr><td style="position:absolute;top:0;">Hi {{first_name}} - Shop Now! <a href="{{unsubscribe_url}}">Unsubscribe</a></td></tr></table>'
    recruit_intent = analyze_email_intent_rules("Write an internship offer letter")
    bad_report = validate_generated_html(
        html=bad_css,
        subject="Internship Offer Letter",
        preheader="Review your offer inside.",
        intent=recruit_intent,
    )
    assert bad_report.passed is False
    assert any("position:absolute" in iss for iss in bad_report.critical_issues)
    assert any("promotional phrase" in iss.lower() for iss in bad_report.critical_issues)

    # 7. Clean formatted email scores >= 90 and passes
    good_report = validate_generated_html(
        html=cleaned,
        subject="Say Hello to Nova AI - Product Launch",
        preheader="Meet your intelligent productivity partner built for speed.",
        intent=analyze_email_intent_rules("Announce the launch of Nova AI"),
    )
    assert good_report.passed is True, good_report.critical_issues
    assert good_report.score >= 90


def test_ten_prompt_natural_language_design_and_layout_intelligence():
    """Evaluate all 10 required natural-language design prompts across intent, theme, layout, depth, blocks, and rendering."""
    from app.ai.agents.block_catalog import select_blocks_for_intent
    from app.ai.agents.email_builder import compose_blocks_prompt
    from app.ai.agents.email_design_kb import LAYOUT_SPECS, build_design_knowledge_brief
    from app.ai.agents.email_intent import analyze_email_intent_rules
    from app.ai.agents.email_themes import select_theme_for_prompt
    from app.ai.agents.email_validator import validate_and_repair_blocks
    from app.services.template_service import render_blocks

    brand = {"brandColor": "#0d5c4d", "name": "ZozoMarket"}

    # 1. Friendly colourful welcome email -> modern_colourful, hero banner, detailed depth, getting-started callout + closing
    i1 = analyze_email_intent_rules("Create a friendly welcome email with a modern colourful design.", "Friendly")
    t1 = select_theme_for_prompt(prompt="Create a friendly welcome email with a modern colourful design.", tone="Friendly", requested_style="auto", brand=brand, intent=i1)
    b1 = select_blocks_for_intent(i1, "Create a friendly welcome email with a modern colourful design.")
    assert i1.sub_intent == "welcome_email"
    assert i1.visual_preference == "colourful"
    assert i1.content_depth == "detailed"
    assert i1.allows_hero_banner is True
    assert t1.key == "modern_colourful"
    assert "banner" in b1.allowed_blocks
    assert any(item.variant == "callout" for item in b1.recommended_sequence)
    assert any("closing" in item.role.lower() for item in b1.recommended_sequence)

    # 2. Professional internship offer letter
    i2 = analyze_email_intent_rules("Write a professional internship offer letter for a Product Design Intern", "Professional")
    t2 = select_theme_for_prompt(prompt="Professional internship offer letter", tone="Professional", requested_style="auto", brand=brand, intent=i2)
    b2 = select_blocks_for_intent(i2)
    assert i2.sub_intent == "internship_offer" and i2.layout_pattern == "professional_document"
    assert t2.key == "brand_professional"
    assert "columns" in b2.forbidden_blocks and "product" in b2.forbidden_blocks

    # 3. Premium corporate meeting invitation
    i3 = analyze_email_intent_rules("Send a premium corporate meeting invitation for the Q4 Executive Board Review", "Professional")
    b3 = select_blocks_for_intent(i3)
    assert i3.sub_intent == "meeting_invitation" and i3.layout_pattern == "professional_document"
    assert "columns" in b3.forbidden_blocks and "social" in b3.forbidden_blocks

    # 4. Modern product launch announcement
    i4 = analyze_email_intent_rules("Create a modern product launch announcement for our AI Analytics Suite", "Friendly")
    b4 = select_blocks_for_intent(i4)
    assert i4.sub_intent == "product_launch" and i4.layout_pattern == "card_based"
    assert "banner" in b4.allowed_blocks and "product" in b4.allowed_blocks and "columns" in b4.allowed_blocks

    # 5. Minimal payment confirmation
    i5 = analyze_email_intent_rules("Send a minimal payment confirmation email for Pro Plan subscription", "Minimal")
    t5 = select_theme_for_prompt(prompt="Minimal payment confirmation", tone="Minimal", requested_style="auto", brand=brand, intent=i5)
    assert i5.sub_intent == "payment_confirmation"
    assert i5.layout_pattern == "information_summary"
    assert i5.content_depth == "concise"
    assert t5.key == "minimal_exec"

    # 6. Elegant event invitation
    i6 = analyze_email_intent_rules("Design an elegant event invitation for our Annual Founders Gala", "Friendly")
    t6 = select_theme_for_prompt(prompt="Elegant event invitation for Annual Founders Gala", tone="Friendly", requested_style="auto", brand=brand, intent=i6)
    assert i6.sub_intent == "public_event_invitation"
    assert i6.visual_preference == "elegant"
    assert t6.key == "editorial"

    # 7. Employee onboarding email (MUST be recruitment/employee_onboarding, NOT marketing welcome!)
    i7 = analyze_email_intent_rules("Create a detailed employee onboarding email for a new software engineer joining Monday", "Friendly")
    b7 = select_blocks_for_intent(i7)
    assert i7.category == "recruitment"
    assert i7.sub_intent == "employee_onboarding"
    assert i7.layout_pattern == "professional_document"
    assert i7.content_depth == "detailed"
    assert "social" in b7.forbidden_blocks and "product" in b7.forbidden_blocks
    assert any(item.variant == "callout" for item in b7.recommended_sequence)
    assert any(item.variant == "signature" for item in b7.recommended_sequence)

    # 8. Newsletter with multiple content sections
    i8 = analyze_email_intent_rules("Write a newsletter with multiple content sections covering AI trends, case studies, and upcoming tips", "Friendly")
    b8 = select_blocks_for_intent(i8)
    assert i8.category == "newsletter" and i8.content_depth == "detailed"
    assert "columns" in b8.allowed_blocks
    assert len(b8.recommended_sequence) >= 7

    # 9. Password reset email
    i9 = analyze_email_intent_rules("Password reset email with secure link", "Professional")
    assert i9.sub_intent == "password_reset" and i9.layout_pattern == "minimal_transactional" and i9.content_depth == "concise"

    # 10. Promotional discount campaign
    i10 = analyze_email_intent_rules("Promotional discount campaign offering 30% off with coupon SAVE30", "Urgent")
    t10 = select_theme_for_prompt(prompt="Promotional discount campaign 30% off", tone="Urgent", requested_style="auto", brand=brand, intent=i10)
    assert i10.category == "promotional" and t10.key == "bold_promo"

    # Multi-layout renderer support: 9 layouts in KB + 3-col & image_and_text normalizer hydration
    assert len(LAYOUT_SPECS) == 9
    kb_brief = build_design_knowledge_brief(
        layout_key="image_and_text",
        category="marketing",
        sub_intent="product_launch",
        content_depth="detailed",
        visual_preference="modern",
    )
    assert kb_brief["columnLayout"] == "40-60"

    img_text_blocks, img_text_style = normalize_generated_blocks(
        [
            {"type": "logo", "text": "ZozoMarket"},
            {
                "type": "columns",
                "column_layout": "40-60",
                "col1_image_caption": "Nova AI Dashboard Preview",
                "col2_title": "Automate Weekly Workflows",
                "col2_text": "Save hours every week with intelligent scheduling and automated reporting.",
            },
            {
                "type": "columns",
                "column_layout": "33-33-33",
                "col1_title": "Fast",
                "col1_text": "Instant setup.",
                "col2_title": "Reliable",
                "col2_text": "99.9% uptime.",
                "col3_title": "Secure",
                "col3_text": "SOC-2 ready.",
            },
            {"type": "footer", "text": "ZozoMarket"},
        ],
        workspace=None,
        theme=t1,
        intent=i4,
    )
    col_blocks = [b for b in img_text_blocks if b["type"] == "columns"]
    assert len(col_blocks) == 2
    assert col_blocks[0]["columnLayout"] == "40-60" and col_blocks[0]["columns"][0][0]["type"] == "image"
    assert col_blocks[1]["columnLayout"] == "33-33-33" and len(col_blocks[1]["columns"]) == 3
    rendered = render_blocks(img_text_blocks, global_style=img_text_style)
    assert "Automate Weekly Workflows" in rendered and "SOC-2 ready." in rendered

    # Content-depth validator flags thin 1-sentence stub on detailed welcome email
    thin_blocks, thin_style = normalize_generated_blocks(
        [
            {"type": "logo", "text": "ZozoMarket"},
            {"type": "heading", "text": "Welcome!"},
            {"type": "paragraph", "text": "Hi {{first_name}}, welcome to our platform today!"},
            {"type": "button", "text": "Get Started", "link": "https://example.com"},
            {"type": "footer", "text": "ZozoMarket"},
        ],
        workspace=None,
        theme=t1,
        intent=i1,
    )
    thin_report = validate_and_repair_blocks(
        blocks=thin_blocks,
        subject="Welcome to ZozoMarket!",
        preheader="We are excited to have you on board.",
        intent=i1,
        selection_plan=b1,
        global_style=thin_style,
        mode="create",
    )
    assert thin_report.passed is False
    assert any("too brief" in iss.lower() for iss in thin_report.critical_issues)

    # Compact unified DesignBrief contains layout, word targets, and allowedBlockCapabilities
    brief_prompt = compose_blocks_prompt(
        prompt="Create a friendly welcome email with a modern colourful design.",
        tone="Friendly",
        mode="create",
        workspace=None,
        theme=t1,
        intent=i1,
        selection_plan=b1,
    )
    assert "DesignBrief:" in brief_prompt
    assert "allowedBlockCapabilities" in brief_prompt
    assert "wordTarget" in brief_prompt
