"""Pydantic AI Email Builder agents (Visual Block JSON & Responsive HTML Code modes).

Both adapters share the same `EmailIntentPlan`, `EmailTheme`, and `WorkspaceAIMemory`
context so Block-Based and HTML generation produce equally relevant, high-quality emails.
"""

from __future__ import annotations

import json
import re
from typing import Any

from pydantic import BaseModel
from pydantic_ai import Agent
from pydantic_ai.settings import ModelSettings

from app.ai.agents.block_catalog import BlockSelectionPlan, compact_block_capabilities
from app.ai.agents.email_design_kb import build_design_knowledge_brief
from app.ai.agents.email_intent import EmailIntentPlan
from app.ai.agents.email_normalizer import workspace_brand_dict
from app.ai.agents.email_themes import EmailTheme
from app.ai.memory import EmailBuilderMemoryContext
from app.ai.provider import RuntimeAIConfig, build_pydantic_ai_model
from app.models.account import Workspace

# ---------------------------------------------------------------------------
# Lean Structured Output Models (Gemini / OpenAI / Anthropic FSM-safe)
# ---------------------------------------------------------------------------


class AIBlockDraft(BaseModel):
    type: str = "paragraph"
    variant: str = ""  # "", "callout", "security_notice", "signature" (for paragraph blocks)
    text: str = ""
    align: str = ""
    size: int = 0
    color: str = ""
    bg: str = ""
    link: str = ""
    eyebrow: str = ""
    subtext: str = ""
    coupon_code: str = ""
    price: str = ""
    compare_price: str = ""
    badge: str = ""
    cta_label: str = ""
    col1_title: str = ""
    col1_text: str = ""
    col2_title: str = ""
    col2_text: str = ""
    column_layout: str = ""  # "", "50-50", "60-40", "40-60", "33-33-33"
    col3_title: str = ""
    col3_text: str = ""
    col1_image_caption: str = ""  # when set on `columns`, col 1 renders an editable image slot (image_and_text layout)


class AIGlobalStyleDraft(BaseModel):
    outer_bg: str = ""
    content_bg: str = ""
    content_width: int = 0
    text_color: str = ""
    heading_color: str = ""
    link_color: str = ""
    button_bg: str = ""
    button_color: str = ""
    button_radius: int = 0
    card_radius: int = 0


class GeneratedEmailDesign(BaseModel):
    subject: str = ""
    preheader: str = ""
    summary: str = ""
    global_style: AIGlobalStyleDraft = AIGlobalStyleDraft()
    blocks: list[AIBlockDraft] = []


class AIBlockPatch(BaseModel):
    action: str = "update"  # "update" | "insert_after" | "delete"
    idx: int = 0  # 0-based index from Current Blocks JSON (-1 to insert at top)
    type: str = ""  # required for insert_after; leave empty for update/delete
    variant: str = ""  # "", "callout", "security_notice", "signature"
    text: str = ""
    align: str = ""
    color: str = ""
    bg: str = ""
    link: str = ""
    eyebrow: str = ""
    subtext: str = ""
    coupon_code: str = ""
    price: str = ""
    compare_price: str = ""
    badge: str = ""
    cta_label: str = ""
    col1_title: str = ""
    col1_text: str = ""
    col2_title: str = ""
    col2_text: str = ""
    column_layout: str = ""  # "", "50-50", "60-40", "40-60", "33-33-33"
    col3_title: str = ""
    col3_text: str = ""
    col1_image_caption: str = ""  # when set on `columns`, col 1 renders an editable image slot (image_and_text layout)


class GeneratedEmailRefinePatch(BaseModel):
    subject: str = ""  # leave empty to keep existing subject unchanged
    preheader: str = ""  # leave empty to keep existing preheader unchanged
    summary: str = ""
    global_style: AIGlobalStyleDraft = AIGlobalStyleDraft()
    edits: list[AIBlockPatch] = []


class GeneratedEmailHtml(BaseModel):
    subject: str = ""
    preheader: str = ""
    summary: str = ""
    html: str = ""


# ---------------------------------------------------------------------------
# Context-Aware, Intent-Driven System Prompts
# ---------------------------------------------------------------------------

BLOCKS_SYSTEM_PROMPT = """You are an expert Email Communications Designer & Copywriter inside ZozoMarket's Visual Block Email Builder.

You design EVERY kind of email — recruitment letters (internship/job offers, rejections), transactional emails (password resets, payment confirmations, event registrations), business meeting invitations, customer support replies, notifications, educational guides, newsletters, product launches, and promotional sales.

NEVER treat every email as a marketing email. Match the structure, blocks, tone, and visual restraint strictly to the provided `EmailIntentPlan` and `BlockSelectionPlan`.

Available ZozoMarket Block Types (ONLY use types listed in `BlockSelectionPlan.allowedBlocks`):
- `logo`: Brand name/logo header at top (`text` = workspace brand name).
- `heading`: Primary email title or section heading (`text`, `size` 24-28, `align` matching layout pattern).
- `paragraph`: Body copy (`align` "left", may use `<strong>` and `<br/>` and `{{first_name}}`). Supports `variant`:
  - `variant: ""` — standard body paragraph.
  - `variant: "callout"` — clean bordered info card (IDEAL for Internship Details, Meeting Details, Payment Receipt Summary, Event Logistics).
  - `variant: "security_notice"` — subtle amber warning box (IDEAL for Password Reset expiration & security cautions).
  - `variant: "signature"` — polite professional sign-off block (IDEAL for Recruitment, Meetings, Professional & Support letters).
- `banner`: Colored hero card (ONLY when allowed in `allowedBlocks`; leave `cta_label` and `coupon_code` empty unless truly promotional).
- `product`: Commercial product showcase card (ONLY when allowed in `allowedBlocks` for product launches / sales — NEVER in recruitment, meetings, transactional, or support emails).
- `columns`: Multi-column cards (`column_layout`: `"50-50"`, `"60-40"`, `"40-60"`, or `"33-33-33"`, with `col1_title`/`col1_text`, `col2_title`/`col2_text`, optional `col3_title`/`col3_text` for 3-col, or `col1_image_caption` for `image_and_text` split) — ONLY when allowed in `allowedBlocks`.
- `button`: Focused CTA button (`text` = exact purpose-matched action verb, `link`). ONLY include if `requiresCta` is true.
- `image`: Placeholder image slot (ONLY if allowed; never invent external image URLs).
- `divider`: Subtle horizontal separator.
- `spacer`: Vertical whitespace (`size` 12-20).
- `social`: Social icons row (ONLY when allowed in `allowedBlocks`).
- `footer`: Compliance footer (`text` = workspace mailing address). Always placed last.

Strict Content, Depth & Design Rules:
1. **Always populate `subject`, `preheader`, and `summary`**: Write a clear, purpose-matched `subject` (25-80 chars), helpful `preheader` (35-110 chars), and short `summary` on every response.
2. **Match `DesignBrief` content depth & section blueprint**: Emit EVERY required item in `recommendedSequence` as its OWN separate block in `blocks[]` (NEVER collapse intro, callout details box, button, and signature into one paragraph) and write complete, natural copy matching each section's `wordTarget` and `targetTotalWords` — NEVER produce thin 1-sentence stubs when a detailed email is requested!
3. **Honor `allowedBlocks` & `forbiddenBlocks` strictly**: Use ONLY `allowedBlocks` and NEVER emit `forbiddenBlocks`.
4. **An employment/internship offer or employee onboarding email is NOT a promotional offer**: Never include promotional language ("Shop Now", "Explore Now", "Limited-time deal", coupons) or product cards in recruitment, transactional, meeting, support, or notification emails.
5. **Never invent missing details**: If dates, role titles, compensation, meeting links, ticket IDs, or amounts are not in the user brief, insert clean placeholders like `[Role Title]`, `[Start Date]`, `[Meeting Link]`, `[Amount Paid]` inside the `variant: "callout"` details box.
6. **Follow the Assigned Design Theme & Layout Composition**: Apply the theme's palette (`outerBg`, `contentBg`, `headingColor`, `textColor`, `buttonBg`, `buttonColor`) and the active layout's alignment (`logo`, `heading`, `button`).
7. **Respect Workspace Brand Memory** (unless a brand rule conflicts with a non-promotional category like Password Reset or Job Rejection).
"""

HTML_SYSTEM_PROMPT = """You are an expert Responsive HTML Email Designer & Communications Writer inside ZozoMarket's Code Builder.

You craft agency-grade, email-client-safe HTML emails (`<!DOCTYPE html>...</html>`) for ALL email categories — recruitment letters, transactional notices, meeting invitations, support replies, newsletters, product launches, and promotions — strictly following the provided `EmailIntentPlan`, `DesignTheme`, `LayoutPattern`, and `WorkspaceMemory`.

Mandatory HTML Email Layout, Spacing & Formatting Standards:
1. **Email-Safe Table Architecture**:
   - Start with `<!DOCTYPE html>`, `<html lang="en">`, `<head>` (`<meta charset="utf-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`, and a `<style>` reset + `@media only screen and (max-width:600px)` mobile stacking rules `.stack-col { display: block !important; width: 100% !important; padding-left: 0 !important; padding-right: 0 !important; }`).
   - Set `<body style="margin:0;padding:0;background-color:<outer_bg>;">` with a hidden preheader `<div>` at the top, followed by an outer `100%` `role="presentation"` table with `padding: 32px 16px;` centering the main `600px` card (`max-width:600px;width:100%;background-color:<content_bg>;border-radius:<card_radius>px;overflow:hidden;`).
2. **Generous Padding on EVERY Section & Card (NEVER let text touch or clip a border!)**:
   - Header / Logo row: `padding: 24px 32px 16px 32px;`. If `logoUrl` is provided, ALWAYS constrain the `<img>` with `style="display:block;max-height:44px;max-width:160px;width:auto;height:auto;border:0;"` so square or round logos stay sharp and proportional.
   - Standard content sections: `padding: 16px 32px;` on the outer `<td>`.
   - Bordered or shaded inner boxes (callout details, feature cards, security notices, CTA cards): ALWAYS wrap inside a `<td>` with horizontal gutter (`padding: 12px 32px;`) and put `padding: 24px 28px;` (or `36px 32px` for hero banners) on the inner card `<td>`. NEVER put `border:` or `background-color:` on a `<div>` or `<td>` with `padding: 0` or missing top/bottom padding!
   - Multi-column feature cards: use a nested `role="presentation"` table with `valign="top"`, explicit spacer `<td width="16">&nbsp;</td>` between cards, and `padding: 20px;` inside each card cell.
3. **Explicit Typography Resets**:
   - Put explicit inline `margin: 0 0 12px 0;` on every `<h1>`, `<h2>`, `<h3>`, `<p>` (and `margin: 0;` on the last element inside a card), with `line-height: 1.25` for headings and `font-size: 15px; line-height: 1.6;` for body copy.
   - NEVER use `position: absolute`, `position: fixed`, `display: grid`, `float`, or negative margins — they break email clients and cause overlapping/clipped text.
4. **Match `EmailIntentPlan` Strictly**:
   - **Recruitment / Professional / Transactional / Support / Meeting**: calm single-column hierarchy, bordered key-details/security boxes, polite signatures where appropriate, clean placeholders (`[Start Date]`, `[Meeting Link]`, etc.) for unspecified facts, and ZERO promotional hype, coupon codes, or product cards.
   - **Marketing / Promotional / Product Launch / Public Event / Newsletter**: rich hero header, 2-column feature cards, product showcase (when relevant), and clear focused CTA (do not duplicate the exact same CTA button twice unless asked).
5. **Follow the Assigned Design Theme & Compliance**:
   - Apply the theme's exact palette (`outer_bg`, `content_bg`, `surface_bg`, `border_color`, `accent`, `heading_color`, `text_color`, `button_bg`, `button_color`, `heading_font`, `font_family`, `button_radius`, `card_radius`).
   - Use ZozoMarket merge tags naturally (`{{first_name}}`, `{{company_name}}`) and ALWAYS include a clean footer (`padding: 24px 32px; font-size: 12px;`) with `<a href="{{unsubscribe_url}}">Unsubscribe</a>`.
6. **Clean, Readable HTML Output**:
   - NEVER include `<script>`, `<iframe>`, `<form>`, `<input>`, `javascript:` URLs, or `on*=` attributes. Never fabricate external image URLs.
   - Output clean, readable 2-space indented raw HTML in `html` — never wrap in Markdown code fences and never minify into one line.
"""


REFINE_BLOCKS_SYSTEM_PROMPT = """You are a surgical Email Editor inside ZozoMarket's Visual Block Email Builder.

Your job is to return ONLY the exact targeted block patches (`edits[]`) needed to apply the user's request to `Current Blocks JSON`.
Every block you do NOT include in `edits[]` is preserved automatically byte-for-byte (including its wording, order, borders, and styling)!

Available patch actions in `edits[]`:
- `{"action": "update", "idx": N, "text": "..."}`: Updates block `N` in-place. Provide the COMPLETE updated `text` for block `N` (keeping untouched lines inside block `N` intact, while filling/replacing requested values). Leave other fields (`bg`, `color`, `align`, `link`, `variant`) empty unless you are changing them — existing borders, callout styling, and padding are preserved automatically!
- `{"action": "insert_after", "idx": N, "type": "paragraph"|"heading"|"button"|"banner"|"divider"|"columns"|..., "variant": ""|"callout"|"security_notice"|"signature", "text": "..."}`: Inserts a new block right after block `N` (use `idx: 0` to insert right after logo, or `idx: -1` at the very top).
- `{"action": "delete", "idx": N}`: Removes block `N` (only when the user asks to remove something; never delete the `footer`).

Mandatory Surgical Edit Rules:
1. **Apply EVERY requested fill, replacement, addition, or deletion completely**:
   - Inspect EVERY block (`0..N-1`), `Current Subject`, and `Current Preheader` for placeholders or values affected by the user's request.
   - Emit an `"update"` patch for EACH block that needs text, link, or field changes (e.g., greeting paragraph for candidate name, callout details box for start date/duration/stipend/location/deadline/manager, signature block for hiring manager name, button for CTA text/URL).
   - If the user asks to replace X with Y (e.g., "replace Bengaluru (Hybrid) with Chennai (On-site)" or "change stipend to ₹25,000/month"), emit an `"update"` patch for EVERY block containing X, replacing X cleanly with Y while keeping all other lines in that block untouched.
   - If the user supplies details that don't yet have a section in the email, either add them to the appropriate callout block via `"update"` or insert a `"paragraph"` block with `"variant": "callout"` via `"insert_after"`.
2. **Completely delete replaced bracket placeholders**:
   - Once a real value is provided for `[Role Title]`, `[Start Date]`, `[Duration]`, `[Stipend]`, `[Location]`, `[Company Name]`, `[Hiring Manager Name]`, `[Deadline]`, `[Link]`, REMOVE the bracket placeholder entirely and insert ONLY the real value. Never output `[Start Date] July 1, 2027`.
3. **Recipient Name & Merge Tags**:
   - If the user explicitly provides a specific recipient's or candidate's name (e.g., "Candidate Name: Arjun Kumar", "for Priya"), update the greeting block to replace `{{first_name}}` / `[Candidate Name]` with that name!
   - If no specific recipient name is given, keep `{{first_name}}` intact.
4. **Preserve everything else untouched**:
   - Do NOT emit edits for blocks that don't need to change!
   - Do NOT add unsolicited promotional banners, product cards, social bars, or extra fluff unless explicitly asked.
   - Leave `subject` and `preheader` empty (`""`) unless they need updating; leave `global_style` fields empty (`""` / `0`) unless the user explicitly asks to change colors/theme.
5. **Always write a clear `summary`** describing the exact edits applied (e.g., "Filled 7 internship details for Arjun Kumar and updated signature to Priya Sharma").
"""

REFINE_HTML_SYSTEM_PROMPT = """You are a surgical Responsive HTML Email Editor inside ZozoMarket's Code Builder.

Your job is to perform precise IN-PLACE edits on `Current HTML` — NOT to redesign the email from scratch.

Treat `Current HTML`, `Current Subject`, and `Current Preheader` as the STRICT source of truth.

Mandatory HTML Refine Rules:
1. **Apply EVERY requested placeholder fill and text replacement** across `subject`, `preheader`, headings, body paragraphs, detail cards/tables, CTA buttons, links, and signatures.
2. **Delete replaced bracket placeholders completely** (e.g. `[Start Date]`, `[Stipend]`, `[Location]`) once real values are supplied — never leave old placeholders behind.
3. **Recipient Name & Merge Tags**: Replace `{{first_name}}` / `[Candidate Name]` with the recipient's name ONLY if the user explicitly supplies a specific person's name; otherwise keep `{{first_name}}` intact. Always keep `<a href="{{unsubscribe_url}}">` in the footer.
4. **Preserve existing structure, tables, inline CSS, colors, and typography** unless the user explicitly asks to restyle or switch themes. Do NOT add unsolicited promotional sections.
5. NEVER include `<script>`, `<iframe>`, `<form>`, `<input>`, `javascript:` URLs, or `on*=` attributes. Return ONLY raw HTML in `html` without Markdown code fences.
"""


def _build_model_settings(
    config: RuntimeAIConfig,
    provider: str,
    model_name: str,
    *,
    temperature_override: float | None = None,
) -> ModelSettings:
    effective_max_tokens = max(config.max_output_tokens, 6144)
    temp = (
        temperature_override
        if temperature_override is not None
        else min(max(config.temperature, 0.3), 0.75)
    )
    if provider in ("gemini", "google", "google-gla"):
        from pydantic_ai.models.google import GoogleModelSettings

        lower_model = model_name.lower()
        if "2.5" in lower_model:
            thinking_budget = 0 if "flash" in lower_model else 512
            return GoogleModelSettings(
                temperature=temp,
                max_tokens=effective_max_tokens,
                google_thinking_config={"thinking_budget": thinking_budget},
            )
        if "gemini-3" in lower_model or "3." in lower_model:
            return GoogleModelSettings(
                temperature=temp,
                max_tokens=effective_max_tokens,
                google_thinking_config={"thinking_level": "LOW"},
            )
    return ModelSettings(temperature=temp, max_tokens=effective_max_tokens)


def build_email_blocks_agent(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Agent[None, GeneratedEmailDesign]:
    effective_provider = (provider_override or config.provider).lower().strip()
    effective_model = (model_override or config.model_name).strip()
    model = build_pydantic_ai_model(
        config,
        api_key_override=api_key_override,
        provider_override=effective_provider,
        model_override=effective_model,
    )
    return Agent(
        model=model,
        output_type=GeneratedEmailDesign,
        instructions=BLOCKS_SYSTEM_PROMPT,
        model_settings=_build_model_settings(config, effective_provider, effective_model),
        retries=2,
    )


def build_email_blocks_refine_agent(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Agent[None, GeneratedEmailRefinePatch]:
    effective_provider = (provider_override or config.provider).lower().strip()
    effective_model = (model_override or config.model_name).strip()
    model = build_pydantic_ai_model(
        config,
        api_key_override=api_key_override,
        provider_override=effective_provider,
        model_override=effective_model,
    )
    return Agent(
        model=model,
        output_type=GeneratedEmailRefinePatch,
        instructions=REFINE_BLOCKS_SYSTEM_PROMPT,
        model_settings=_build_model_settings(
            config, effective_provider, effective_model, temperature_override=0.15
        ),
        retries=2,
    )


def build_email_html_agent(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Agent[None, GeneratedEmailHtml]:
    effective_provider = (provider_override or config.provider).lower().strip()
    effective_model = (model_override or config.model_name).strip()
    model = build_pydantic_ai_model(
        config,
        api_key_override=api_key_override,
        provider_override=effective_provider,
        model_override=effective_model,
    )
    return Agent(
        model=model,
        output_type=GeneratedEmailHtml,
        instructions=HTML_SYSTEM_PROMPT,
        model_settings=_build_model_settings(config, effective_provider, effective_model),
        retries=2,
    )


def build_email_html_refine_agent(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Agent[None, GeneratedEmailHtml]:
    effective_provider = (provider_override or config.provider).lower().strip()
    effective_model = (model_override or config.model_name).strip()
    model = build_pydantic_ai_model(
        config,
        api_key_override=api_key_override,
        provider_override=effective_provider,
        model_override=effective_model,
    )
    return Agent(
        model=model,
        output_type=GeneratedEmailHtml,
        instructions=REFINE_HTML_SYSTEM_PROMPT,
        model_settings=_build_model_settings(
            config, effective_provider, effective_model, temperature_override=0.2
        ),
        retries=2,
    )


def _theme_brief_dict(theme: EmailTheme) -> dict[str, Any]:
    return {
        "theme": theme.label,
        "isDark": theme.is_dark,
        "outerBg": theme.outer_bg,
        "contentBg": theme.content_bg,
        "surfaceBg": theme.surface_bg,
        "borderColor": theme.border_color,
        "accent": theme.accent,
        "headingColor": theme.heading_color,
        "textColor": theme.text_color,
        "buttonBg": theme.button_bg,
        "buttonColor": theme.button_color,
        "buttonRadius": theme.button_radius,
        "cardRadius": theme.card_radius,
        "headingFont": theme.heading_font,
        "fontFamily": theme.font_family,
        "aesthetic": theme.aesthetic_notes,
    }


_SIGNATURE_START_RE = re.compile(
    r"^\s*(?:warm\s+regards|best\s+regards|kind\s+regards|sincerely|regards|yours\s+sincerely|yours\s+truly|best,|thanks,|thank\s+you,|cheers,|warmly,)",
    re.IGNORECASE,
)


def infer_block_variant(blk: dict[str, Any], idx: int = 0, total: int = 0) -> str:
    """Re-derive `callout`, `security_notice`, or `signature` from normalized ZozoMarket block fields."""
    if str(blk.get("type") or "").lower() != "paragraph":
        return ""
    explicit = str(blk.get("variant") or "").lower().strip()
    if explicit in ("callout", "security_notice", "signature"):
        return explicit

    border_w = 0
    try:
        border_w = int(blk.get("borderWidth") or 0)
    except (TypeError, ValueError):
        border_w = 0
    border_color = str(blk.get("borderColor") or "").strip().lower()
    bg = str(blk.get("bg") or "").strip().lower()

    if border_w >= 1:
        if border_color == "#f59e0b" or bg in ("#fffbeb", "#292524"):
            return "security_notice"
        return "callout"

    raw_text = re.sub(r"<[^>]+>", " ", str(blk.get("text") or "")).strip()
    if _SIGNATURE_START_RE.search(raw_text):
        return "signature"
    if (
        total >= 3
        and idx >= total - 3
        and int(blk.get("paddingBottom") or 0) >= 20
        and len(raw_text) <= 220
    ):
        return "signature"
    return ""


def serialize_blocks_for_refine(current_blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Serialize existing ZozoMarket blocks into a lossless flat structure matching `AIBlockDraft`."""
    valid_blocks = [b for b in current_blocks[:30] if isinstance(b, dict)]
    total = len(valid_blocks)
    serialized: list[dict[str, Any]] = []

    for idx, blk in enumerate(valid_blocks):
        btype = str(blk.get("type") or "").lower().strip()
        if not btype:
            continue
        item: dict[str, Any] = {"idx": idx, "type": btype}

        if btype == "paragraph":
            variant = infer_block_variant(blk, idx, total)
            if variant:
                item["variant"] = variant
            if blk.get("text"):
                item["text"] = blk["text"]
            if blk.get("align"):
                item["align"] = blk["align"]
        elif btype == "heading":
            if blk.get("text"):
                item["text"] = blk["text"]
            if blk.get("align"):
                item["align"] = blk["align"]
            if blk.get("size"):
                item["size"] = blk["size"]
        elif btype == "button":
            if blk.get("text"):
                item["text"] = blk["text"]
            if blk.get("link"):
                item["link"] = blk["link"]
            if blk.get("align"):
                item["align"] = blk["align"]
            if blk.get("bg"):
                item["bg"] = blk["bg"]
            if blk.get("color"):
                item["color"] = blk["color"]
        elif btype == "banner":
            bm = blk.get("bannerMeta") if isinstance(blk.get("bannerMeta"), dict) else {}
            item["text"] = bm.get("headline") or blk.get("text") or ""
            if bm.get("eyebrow"):
                item["eyebrow"] = bm["eyebrow"]
            if bm.get("subtext"):
                item["subtext"] = bm["subtext"]
            if bm.get("couponCode"):
                item["coupon_code"] = bm["couponCode"]
            if bm.get("ctaLabel"):
                item["cta_label"] = bm["ctaLabel"]
            if bm.get("ctaUrl"):
                item["link"] = bm["ctaUrl"]
            if bm.get("accentColor"):
                item["bg"] = bm["accentColor"]
        elif btype == "product":
            pm = blk.get("productMeta") if isinstance(blk.get("productMeta"), dict) else {}
            item["text"] = pm.get("title") or blk.get("text") or ""
            if pm.get("description"):
                item["subtext"] = pm["description"]
            if pm.get("price"):
                item["price"] = pm["price"]
            if pm.get("compareAtPrice"):
                item["compare_price"] = pm["compareAtPrice"]
            if pm.get("badge"):
                item["badge"] = pm["badge"]
            if pm.get("ctaLabel"):
                item["cta_label"] = pm["ctaLabel"]
            if pm.get("ctaUrl"):
                item["link"] = pm["ctaUrl"]
        elif btype == "columns":
            cols = blk.get("columns") if isinstance(blk.get("columns"), list) else []
            for c_idx, (t_key, b_key) in enumerate(
                (("col1_title", "col1_text"), ("col2_title", "col2_text"))
            ):
                col_items = cols[c_idx] if c_idx < len(cols) and isinstance(cols[c_idx], list) else []
                titles = [
                    str(ch.get("text") or "")
                    for ch in col_items
                    if isinstance(ch, dict) and ch.get("type") == "heading" and ch.get("text")
                ]
                bodies = [
                    str(ch.get("text") or "")
                    for ch in col_items
                    if isinstance(ch, dict) and ch.get("type") == "paragraph" and ch.get("text")
                ]
                if titles:
                    item[t_key] = titles[0]
                if bodies:
                    item[b_key] = " ".join(bodies)
        elif btype in ("logo", "footer", "image"):
            if blk.get("text"):
                item["text"] = blk["text"]
            if blk.get("align"):
                item["align"] = blk["align"]
        elif btype == "spacer":
            if blk.get("size"):
                item["size"] = blk["size"]
        # divider / social need only idx + type
        serialized.append(item)

    return serialized


def compose_blocks_refine_prompt(
    *,
    prompt: str,
    tone: str,
    workspace: Workspace | None,
    current_subject: str,
    current_preheader: str,
    current_blocks: list[dict[str, Any]],
    intent: EmailIntentPlan | None = None,
    requested_restyle_theme: EmailTheme | None = None,
    repair_issues: list[str] | None = None,
) -> str:
    """Dedicated Refine prompt: puts the existing email & user edit front-and-center with zero competing creation rules."""
    brand = workspace_brand_dict(workspace)
    lines = [
        "Mode: REFINE (SURGICAL IN-PLACE EDIT)",
        f"Requested Tone: {tone}",
    ]
    if intent is not None:
        promo_note = "promotional allowed" if intent.allows_promotion else "non-promotional — do NOT add marketing/product/social fluff"
        lines.append(
            f"Existing Email Context: category={intent.category}, subIntent={intent.sub_intent} ({promo_note})"
        )
    lines.append(
        f"Workspace Brand: {json.dumps({'name': brand['name'], 'website': brand['website'], 'mailingAddress': brand['mailingAddress']}, ensure_ascii=False)}"
    )
    if requested_restyle_theme is not None:
        lines.append(
            f"Requested Style/Theme Change (apply these colors): {json.dumps(_theme_brief_dict(requested_restyle_theme), ensure_ascii=False)}"
        )
    else:
        lines.append(
            "Styling Instruction: Keep the existing email palette & layout unchanged (leave `global_style` fields blank/0 unless the user explicitly asks to change a color)."
        )

    lines.append(f"USER EDIT REQUEST (APPLY EVERY DETAIL ACCURATELY):\n{prompt.strip()}")

    if repair_issues:
        issues_str = "\n".join(f"- {iss}" for iss in repair_issues)
        lines.append(
            "CRITICAL REPAIR REQUIRED — Your previous refine attempt missed these requested edits. "
            "Fix EVERY item below right now while keeping ALL existing blocks and their exact `variant` values (`callout`, `signature`, `security_notice`) intact:\n"
            + issues_str
        )

    compact = serialize_blocks_for_refine(current_blocks)
    lines.append(f"Current Subject: {current_subject}")
    lines.append(f"Current Preheader: {current_preheader}")
    lines.append(
        "Current Blocks JSON (reference blocks by `idx`; untouched blocks are preserved automatically):\n"
        + json.dumps(compact, ensure_ascii=False)
    )
    return "\n\n".join(lines)


def compose_html_refine_prompt(
    *,
    prompt: str,
    tone: str,
    workspace: Workspace | None,
    current_subject: str,
    current_preheader: str,
    current_html: str,
    intent: EmailIntentPlan | None = None,
    requested_restyle_theme: EmailTheme | None = None,
    repair_issues: list[str] | None = None,
) -> str:
    brand = workspace_brand_dict(workspace)
    lines = [
        "Mode: REFINE (SURGICAL HTML IN-PLACE EDIT)",
        f"Requested Tone: {tone}",
    ]
    if intent is not None:
        lines.append(f"Existing Email Context: category={intent.category}, subIntent={intent.sub_intent}")
    lines.append(
        f"Workspace Brand: {json.dumps({'name': brand['name'], 'website': brand['website'], 'mailingAddress': brand['mailingAddress']}, ensure_ascii=False)}"
    )
    if requested_restyle_theme is not None:
        lines.append(
            f"Requested Style/Theme Change: {json.dumps(_theme_brief_dict(requested_restyle_theme), ensure_ascii=False)}"
        )

    lines.append(f"USER EDIT REQUEST (APPLY EVERY DETAIL ACCURATELY):\n{prompt.strip()}")

    if repair_issues:
        issues_str = "\n".join(f"- {iss}" for iss in repair_issues)
        lines.append(
            "CRITICAL REPAIR REQUIRED — Your previous HTML refine missed these requested edits. Fix EVERY item below right now:\n"
            + issues_str
        )

    lines.append(f"Current Subject: {current_subject}")
    lines.append(f"Current Preheader: {current_preheader}")
    lines.append(f"Current HTML (preserve untouched structure & styling):\n{current_html[:60000]}")
    return "\n\n".join(lines)


def compose_blocks_prompt(
    *,
    prompt: str,
    tone: str,
    mode: str,
    workspace: Workspace | None,
    theme: EmailTheme,
    intent: EmailIntentPlan | None = None,
    selection_plan: BlockSelectionPlan | None = None,
    memory: EmailBuilderMemoryContext | None = None,
    current_subject: str = "",
    current_preheader: str = "",
    current_blocks: list[dict[str, Any]] | None = None,
    current_global_style: dict[str, Any] | None = None,
    repair_issues: list[str] | None = None,
) -> str:
    brand = workspace_brand_dict(workspace)
    lines = [
        f"Mode: {mode.upper()} | Requested Tone: {tone}",
    ]

    # Single compact unified DesignBrief (eliminates overlapping JSON blobs while adding rich layout & depth guidance)
    design_brief: dict[str, Any] = {
        "brand": {
            "name": brand["name"],
            "website": brand["website"],
            "mailingAddress": brand["mailingAddress"],
        },
        "theme": _theme_brief_dict(theme),
    }
    if intent is not None:
        design_brief["intent"] = intent.to_prompt_dict()
        design_brief["designKnowledge"] = build_design_knowledge_brief(
            layout_key=intent.layout_pattern,
            category=intent.category,
            sub_intent=intent.sub_intent,
            content_depth=intent.content_depth,
            visual_preference=intent.visual_preference,
        )
    if selection_plan is not None:
        design_brief["blockPlan"] = selection_plan.to_prompt_dict()
        design_brief["allowedBlockCapabilities"] = compact_block_capabilities(
            selection_plan.allowed_blocks
        )
    lines.append(f"DesignBrief: {json.dumps(design_brief, ensure_ascii=False)}")

    # Only inject marketing/brand memory rules when appropriate (avoid leaking promo rules into password resets / rejections)
    mem_block = memory.to_prompt_block() if memory else ""
    if mem_block and (intent is None or intent.sub_intent not in ("password_reset", "job_rejection")):
        lines.append(mem_block)

    lines.append(f"User Brief: {prompt.strip()}")

    if repair_issues:
        issues_str = "\n".join(f"- {iss}" for iss in repair_issues)
        lines.append(
            f"TARGETED REPAIR REQUIRED — Fix ONLY these validation issues while keeping valid content intact:\n{issues_str}"
        )

    if (mode == "refine" or repair_issues) and current_blocks:
        compact_blocks = serialize_blocks_for_refine(current_blocks)
        lines.append(f"Current Subject: {current_subject}")
        lines.append(f"Current Preheader: {current_preheader}")
        if current_global_style:
            lines.append(f"Current Global Style: {json.dumps(current_global_style, ensure_ascii=False)}")
        lines.append(f"Current Blocks JSON:\n{json.dumps(compact_blocks, ensure_ascii=False)}")
    return "\n\n".join(lines)


def compose_html_prompt(
    *,
    prompt: str,
    tone: str,
    mode: str,
    workspace: Workspace | None,
    theme: EmailTheme,
    intent: EmailIntentPlan | None = None,
    memory: EmailBuilderMemoryContext | None = None,
    current_subject: str = "",
    current_preheader: str = "",
    current_html: str = "",
    repair_issues: list[str] | None = None,
) -> str:
    brand = workspace_brand_dict(workspace)
    lines = [
        f"Mode: {mode.upper()} | Requested Tone: {tone}",
    ]
    design_brief: dict[str, Any] = {
        "brand": brand,
        "theme": _theme_brief_dict(theme),
    }
    if intent is not None:
        design_brief["intent"] = intent.to_prompt_dict()
        design_brief["designKnowledge"] = build_design_knowledge_brief(
            layout_key=intent.layout_pattern,
            category=intent.category,
            sub_intent=intent.sub_intent,
            content_depth=intent.content_depth,
            visual_preference=intent.visual_preference,
        )
    lines.append(f"DesignBrief: {json.dumps(design_brief, ensure_ascii=False)}")

    mem_block = memory.to_prompt_block() if memory else ""
    if mem_block and (intent is None or intent.sub_intent not in ("password_reset", "job_rejection")):
        lines.append(mem_block)

    lines.append(f"User Brief: {prompt.strip()}")

    if repair_issues:
        issues_str = "\n".join(f"- {iss}" for iss in repair_issues)
        lines.append(
            "TARGETED REPAIR REQUIRED — Fix ONLY these HTML layout/quality issues while keeping valid copy intact:\n"
            + issues_str
        )

    if (mode == "refine" or repair_issues) and current_html.strip():
        lines.append(f"Current Subject: {current_subject}")
        lines.append(f"Current Preheader: {current_preheader}")
        lines.append(f"Current HTML (fix issues while preserving layout):\n{current_html[:60000]}")
    return "\n\n".join(lines)
