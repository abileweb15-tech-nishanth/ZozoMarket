"""Deterministic normalizer, theme styler & XSS sanitizer for AI Email Builder."""

from __future__ import annotations

import copy
import html as html_lib
import re
import time
from html.parser import HTMLParser
from typing import Any

from app.ai.agents.email_design_kb import get_layout_spec
from app.ai.agents.email_intent import EmailIntentPlan
from app.ai.agents.email_themes import (
    EmailTheme,
    best_text_on_bg,
    build_brand_exact_theme,
    ensure_readable_contrast,
)
from app.models.account import Workspace

ALLOWED_BLOCK_TYPES = frozenset(
    {
        "heading",
        "paragraph",
        "image",
        "button",
        "divider",
        "spacer",
        "columns",
        "social",
        "product",
        "banner",
        "footer",
        "logo",
    }
)
# Normalize common LLM block-type aliases (e.g. `type: "callout"` -> `type: "paragraph", variant: "callout"`)
# so valid generated content is never silently discarded.
_BLOCK_TYPE_ALIASES: dict[str, tuple[str, str]] = {
    "callout": ("paragraph", "callout"),
    "details": ("paragraph", "callout"),
    "details_box": ("paragraph", "callout"),
    "info_box": ("paragraph", "callout"),
    "summary_box": ("paragraph", "callout"),
    "security_notice": ("paragraph", "security_notice"),
    "security": ("paragraph", "security_notice"),
    "warning": ("paragraph", "security_notice"),
    "notice": ("paragraph", "security_notice"),
    "signature": ("paragraph", "signature"),
    "signoff": ("paragraph", "signature"),
    "text": ("paragraph", ""),
    "body": ("paragraph", ""),
    "cta": ("button", ""),
    "title": ("heading", ""),
    "header": ("heading", ""),
    "hero": ("banner", ""),
    "hr": ("divider", ""),
}
ALLOWED_ALIGNS = frozenset({"left", "center", "right"})
ALLOWED_COLUMN_LAYOUTS = frozenset({"50-50", "60-40", "40-60", "33-33-33", "25-75", "75-25"})
ALLOWED_SOCIAL_PLATFORMS = frozenset(
    {
        "instagram",
        "facebook",
        "x",
        "linkedin",
        "youtube",
        "tiktok",
        "pinterest",
        "whatsapp",
        "telegram",
        "threads",
        "discord",
        "reddit",
        "github",
        "snapchat",
        "vimeo",
        "spotify",
        "medium",
        "rss",
        "website",
        "email",
    }
)

_HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{3,8}$")
_SAFE_URL_RE = re.compile(r"^(https?://|mailto:|tel:|/|#|\{\{)", re.IGNORECASE)
_CODE_FENCE_RE = re.compile(r"^\s*```(?:html|HTML)?\s*\n([\s\S]*?)\n```\s*$")
_DANGEROUS_TAG_BLOCK_RE = re.compile(
    r"<\s*(script|iframe|object|embed|form|input|textarea|button|meta\s+http-equiv\s*=\s*['\"]?refresh)[^>]*>[\s\S]*?<\s*/\s*\1\s*>",
    re.IGNORECASE,
)
_DANGEROUS_SELF_TAG_RE = re.compile(
    r"<\s*(script|iframe|object|embed|form|input|textarea|base)[^>]*/?\s*>",
    re.IGNORECASE,
)
_EVENT_HANDLER_RE = re.compile(r"\s+on[a-z]+\s*=\s*(?:\"[^\"]*\"|'[^']*'|[^\s>]+)", re.IGNORECASE)
_JS_URI_RE = re.compile(
    r"(href|src|action)\s*=\s*(['\"])\s*(?:javascript|vbscript|data:text/html):[^'\"]*\2",
    re.IGNORECASE,
)


def _safe_color(value: Any, fallback: str) -> str:
    if isinstance(value, str):
        v = value.strip()
        if _HEX_COLOR_RE.match(v) or v.lower() == "transparent":
            return v
    return fallback


def _safe_url(value: Any, fallback: str = "https://example.com") -> str:
    if isinstance(value, str):
        v = value.strip()
        if v and _SAFE_URL_RE.match(v) and "javascript:" not in v.lower():
            return v
    return fallback


def _safe_int(value: Any, default: int, lo: int, hi: int) -> int:
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, n))


def _safe_positive_int(value: Any, default: int, lo: int, hi: int) -> int:
    """Like `_safe_int`, but treats `<= 0` (AIBlockDraft unset default `0`) as unset -> returns `default`."""
    try:
        n = int(round(float(value)))
    except (TypeError, ValueError):
        return default
    if n <= 0:
        return default
    return max(lo, min(hi, n))


def _resolve_brand_font(font: str | None) -> str:
    raw = (font or "").strip()
    if not raw or raw.lower() == "inter":
        return "Inter, Arial, Helvetica, sans-serif"
    if raw.lower() == "georgia":
        return "Georgia, 'Times New Roman', serif"
    if raw.lower() == "helvetica":
        return "Helvetica, Arial, sans-serif"
    if raw.lower() == "arial":
        return "Arial, Helvetica, sans-serif"
    return raw


def workspace_brand_dict(ws: Workspace | None) -> dict[str, Any]:
    name = (ws.name if ws and ws.name else "ZozoMarket").strip()
    accent = _safe_color(ws.brand_color if ws else None, "#0d5c4d")
    font = _resolve_brand_font(ws.font if ws else None)
    logo_url = (ws.logo_url or "").strip() if ws else ""
    address = (
        (ws.mailing_address or "").strip()
        if ws and ws.mailing_address
        else f"{name} · You are receiving this email because you subscribed."
    )
    website = _safe_url(ws.website if ws else None, "https://example.com")
    return {
        "name": name,
        "brandColor": accent,
        "font": font,
        "logoUrl": logo_url,
        "mailingAddress": address,
        "website": website,
    }


def normalize_global_style(
    raw_style: dict[str, Any] | None,
    brand: dict[str, Any],
    theme: EmailTheme,
    fallback_style: dict[str, Any] | None = None,
) -> dict[str, Any]:
    base = {
        "outerBg": theme.outer_bg,
        "contentBg": theme.content_bg,
        "contentWidth": 600,
        "fontFamily": theme.font_family,
        "fontSize": 15,
        "lineHeight": 1.6,
        "textColor": theme.text_color,
        "headingColor": theme.heading_color,
        "headingFont": theme.heading_font,
        "linkColor": theme.accent,
        "linkUnderline": True,
        "buttonBg": theme.button_bg,
        "buttonColor": theme.button_color,
        "buttonRadius": theme.button_radius,
        "contentPadding": 0,
        "cardRadius": theme.card_radius,
    }
    if fallback_style:
        base.update({k: v for k, v in fallback_style.items() if v is not None})

    src = raw_style or {}
    content_bg = _safe_color(src.get("contentBg") or src.get("content_bg"), base["contentBg"])
    text_color = ensure_readable_contrast(
        _safe_color(src.get("textColor") or src.get("text_color"), base["textColor"]),
        content_bg,
    )
    heading_color = ensure_readable_contrast(
        _safe_color(src.get("headingColor") or src.get("heading_color"), base["headingColor"]),
        content_bg,
    )
    button_bg = _safe_color(src.get("buttonBg") or src.get("button_bg"), base["buttonBg"])
    button_color = ensure_readable_contrast(
        _safe_color(src.get("buttonColor") or src.get("button_color"), base["buttonColor"]),
        button_bg,
    )

    raw_width = src.get("contentWidth") if src.get("contentWidth") is not None else src.get("content_width")
    resolved_width = (
        _safe_int(raw_width, int(base["contentWidth"]), 480, 680)
        if isinstance(raw_width, (int, float)) and raw_width > 0
        else int(base["contentWidth"])
    )
    raw_btn_radius = src.get("buttonRadius") if src.get("buttonRadius") is not None else src.get("button_radius")
    resolved_btn_radius = (
        _safe_int(raw_btn_radius, int(base["buttonRadius"]), 0, 40)
        if isinstance(raw_btn_radius, (int, float)) and raw_btn_radius > 0
        else _safe_int(base["buttonRadius"], 8, 0, 40)
    )
    raw_card_radius = src.get("cardRadius") if src.get("cardRadius") is not None else src.get("card_radius")
    resolved_card_radius = (
        _safe_int(raw_card_radius, int(base["cardRadius"]), 0, 28)
        if isinstance(raw_card_radius, (int, float)) and raw_card_radius > 0
        else _safe_int(base["cardRadius"], 10, 0, 28)
    )

    try:
        resolved_lh = max(1.0, min(2.5, float(src.get("lineHeight") or src.get("line_height") or base["lineHeight"])))
    except (TypeError, ValueError):
        resolved_lh = 1.6

    return {
        "outerBg": _safe_color(src.get("outerBg") or src.get("outer_bg"), base["outerBg"]),
        "contentBg": content_bg,
        "contentWidth": resolved_width,
        "fontFamily": str(src.get("fontFamily") or src.get("font_family") or base["fontFamily"])[:64],
        "fontSize": _safe_int(src.get("fontSize") or src.get("font_size"), int(base["fontSize"]), 12, 20),
        "lineHeight": resolved_lh,
        "textColor": text_color,
        "headingColor": heading_color,
        "headingFont": str(
            src.get("headingFont") or src.get("heading_font") or base["headingFont"]
        )[:64],
        "linkColor": _safe_color(src.get("linkColor") or src.get("link_color"), base["linkColor"]),
        "linkUnderline": bool(
            src.get("linkUnderline")
            if src.get("linkUnderline") is not None
            else base["linkUnderline"]
        ),
        "buttonBg": button_bg,
        "buttonColor": button_color,
        "buttonRadius": resolved_btn_radius,
        "contentPadding": _safe_int(
            src.get("contentPadding") or src.get("content_padding"), int(base["contentPadding"]), 0, 48
        ),
        "cardRadius": resolved_card_radius,
    }


def _clean_inline_text(text: str) -> str:
    cleaned = _DANGEROUS_TAG_BLOCK_RE.sub("", text or "")
    cleaned = _DANGEROUS_SELF_TAG_RE.sub("", cleaned)
    cleaned = _EVENT_HANDLER_RE.sub("", cleaned)
    cleaned = _JS_URI_RE.sub(r'\1=\2#\2', cleaned)
    return cleaned.strip()


_STRUCTURED_KV_LABEL_RE = re.compile(
    r"(?:<strong>|<b>|•\s*|-?\s*\b)(?:role|position|title|start\s+date|end\s+date|duration|stipend|salary|compensation|location|deadline|acceptance\s+deadline|manager|reporting\s+to|department|date|time|meeting\s+link|agenda|venue|amount|invoice|transaction|ticket|plan|order|status)\s*:?\s*(?:</strong>|</b>)?\s*:",
    re.IGNORECASE,
)
_STRUCTURED_STRONG_COLON_RE = re.compile(r"<strong>[^<]{2,35}:</strong>|<strong>[^<]{2,35}</strong>\s*:", re.IGNORECASE)
_SECURITY_NOTICE_RE = re.compile(r"\b(did not request|expires? in|ignore this email|do not share|never share|security notice)\b", re.IGNORECASE)
_SIGNOFF_RE = re.compile(
    r"^\s*(?:warm\s+regards|best\s+regards|kind\s+regards|sincerely|regards|yours\s+sincerely|yours\s+truly|best,|thanks,|thank\s+you,|cheers,|warmly,)",
    re.IGNORECASE,
)


def _auto_detect_paragraph_variant(
    raw: dict[str, Any],
    *,
    intent: EmailIntentPlan | None,
    preserved_variants: set[str] | None,
    used_callout: bool,
    used_security: bool,
) -> str:
    explicit = str(raw.get("variant") or "").lower().strip()
    if explicit in ("callout", "security_notice", "signature"):
        return explicit

    text = str(raw.get("text") or "")
    plain = re.sub(r"<[^>]+>", " ", text).strip()

    want_security = (
        (intent is not None and intent.details_box_style == "security_notice")
        or bool(preserved_variants and "security_notice" in preserved_variants)
    )
    if want_security and not used_security and _SECURITY_NOTICE_RE.search(plain):
        return "security_notice"

    want_callout = (
        (intent is not None and intent.details_box_style == "callout")
        or bool(preserved_variants and "callout" in preserved_variants)
    )
    if want_callout and not used_callout:
        strong_colon_hits = len(_STRUCTURED_STRONG_COLON_RE.findall(text))
        label_hits = len(_STRUCTURED_KV_LABEL_RE.findall(text))
        if strong_colon_hits >= 2 or label_hits >= 2:
            return "callout"

    if _SIGNOFF_RE.search(plain) and len(plain) <= 260:
        return "signature"

    return ""


def _normalize_single_block(
    raw: dict[str, Any],
    idx: int,
    stamp: str,
    brand: dict[str, Any],
    theme: EmailTheme,
    depth: int = 0,
    intent: EmailIntentPlan | None = None,
    preserved_variants: set[str] | None = None,
    used_variants: set[str] | None = None,
) -> dict[str, Any] | None:
    btype = str(raw.get("type") or "").lower().strip()
    if btype in _BLOCK_TYPE_ALIASES:
        mapped_type, alias_variant = _BLOCK_TYPE_ALIASES[btype]
        btype = mapped_type
        if alias_variant and not str(raw.get("variant") or "").strip():
            raw = {**raw, "variant": alias_variant}
    if btype not in ALLOWED_BLOCK_TYPES:
        return None
    if btype == "columns" and depth >= 1:
        return None

    layout_spec = get_layout_spec(intent.layout_pattern) if intent is not None else None
    default_align = (
        "left"
        if btype == "paragraph"
        else (layout_spec.logo_align if layout_spec else "center")
        if btype == "logo"
        else (layout_spec.heading_align if layout_spec else "center")
        if btype == "heading"
        else (layout_spec.button_align if layout_spec else "center")
        if btype == "button"
        else "center"
    )
    align = str(raw.get("align") or default_align).lower().strip()
    if align not in ALLOWED_ALIGNS:
        align = default_align

    default_bg = (
        theme.button_bg
        if btype == "button"
        else theme.accent
        if btype == "banner"
        else theme.footer_bg
        if btype == "footer"
        else theme.surface_bg
        if depth > 0
        else theme.content_bg
    )
    # Enforce cohesive theme surfaces on standard structural blocks (avoid random LLM tint drift)
    if btype in ("paragraph", "heading", "logo", "footer", "divider", "spacer"):
        resolved_bg = default_bg
    else:
        resolved_bg = _safe_color(raw.get("bg"), default_bg)

    default_fg = (
        theme.heading_color
        if btype == "heading"
        else theme.muted_color
        if btype == "footer"
        else theme.button_color
        if btype == "button"
        else best_text_on_bg(resolved_bg)
        if btype == "banner"
        else theme.text_color
    )
    # Keep typography color unified across heading, paragraphs, callouts, signatures, and footer
    if btype in ("paragraph", "heading", "footer"):
        resolved_fg = ensure_readable_contrast(default_fg, resolved_bg)
    else:
        resolved_fg = ensure_readable_contrast(_safe_color(raw.get("color"), default_fg), resolved_bg)

    raw_text_val = str(raw.get("text") or "")
    if not raw_text_val.strip():
        if btype == "button":
            raw_text_val = str(raw.get("cta_label") or "")
        elif btype == "paragraph":
            raw_text_val = str(raw.get("subtext") or "")

    block: dict[str, Any] = {
        "id": f"ai{idx}-{stamp}-{btype}",
        "type": btype,
        "text": _clean_inline_text(raw_text_val),
        "align": align,
        "size": _safe_positive_int(raw.get("size"), 26 if btype == "heading" else 15, 12, 44),
        "color": resolved_fg,
        "bg": resolved_bg,
        "padding": _safe_positive_int(raw.get("padding"), 20 if depth == 0 else 8, 4, 64),
    }

    if btype == "logo":
        block["text"] = block["text"] or brand["name"]
        block["size"] = _safe_positive_int(raw.get("size"), 22, 16, 32)
        block["bg"] = theme.content_bg
        block["color"] = ensure_readable_contrast(theme.accent, theme.content_bg, min_ratio=3.2)
        block["paddingTop"] = 28
        block["paddingBottom"] = 12
        block["paddingLeft"] = 32
        block["paddingRight"] = 32
        if brand["logoUrl"]:
            block["image"] = brand["logoUrl"]
            block["width"] = _safe_positive_int(raw.get("width"), 120, 48, 180)

    elif btype == "heading":
        if not block["text"]:
            return None
        block["size"] = _safe_positive_int(
            raw.get("size"), 26 if depth == 0 else 17, 18 if depth == 0 else 15, 36
        )
        block["font"] = theme.heading_font
        block["lineHeight"] = 1.25
        level = str(raw.get("headingLevel") or raw.get("heading_level") or ("h1" if depth == 0 else "h3")).lower()
        block["headingLevel"] = level if level in ("h1", "h2", "h3", "h4") else "h1"
        if depth == 0:
            block["paddingTop"] = 18
            block["paddingBottom"] = 10
            block["paddingLeft"] = 32
            block["paddingRight"] = 32

    elif btype == "paragraph":
        if not block["text"]:
            return None
        variant = (
            _auto_detect_paragraph_variant(
                raw,
                intent=intent,
                preserved_variants=preserved_variants,
                used_callout=bool(used_variants and "callout" in used_variants),
                used_security=bool(used_variants and "security_notice" in used_variants),
            )
            if depth == 0
            else ""
        )
        if variant and used_variants is not None:
            used_variants.add(variant)
        block["size"] = 15 if depth == 0 else 14
        block["lineHeight"] = float(raw.get("lineHeight") or raw.get("line_height") or 1.65)
        if depth == 0:
            if variant == "callout":
                callout_bg = theme.surface_bg
                block["bg"] = callout_bg
                block["color"] = ensure_readable_contrast(theme.text_color, callout_bg)
                block["align"] = "left"
                block["size"] = 15
                block["borderWidth"] = 1
                block["borderStyle"] = "solid"
                block["borderColor"] = theme.border_color
                block["borderRadius"] = 10
                block["paddingTop"] = 18
                block["paddingBottom"] = 18
                block["paddingLeft"] = 22
                block["paddingRight"] = 22
            elif variant == "security_notice":
                notice_bg = "#292524" if theme.is_dark else "#fffbeb"
                notice_fg = "#fde68a" if theme.is_dark else "#78350f"
                block["bg"] = notice_bg
                block["color"] = ensure_readable_contrast(notice_fg, notice_bg)
                block["align"] = "left"
                block["size"] = 14
                block["borderWidth"] = 1
                block["borderStyle"] = "solid"
                block["borderColor"] = "#f59e0b"
                block["borderRadius"] = 8
                block["paddingTop"] = 14
                block["paddingBottom"] = 14
                block["paddingLeft"] = 20
                block["paddingRight"] = 20
            elif variant == "signature":
                block["bg"] = theme.content_bg
                block["color"] = ensure_readable_contrast(theme.text_color, theme.content_bg)
                block["align"] = "left"
                block["size"] = 15
                block["paddingTop"] = 14
                block["paddingBottom"] = 24
                block["paddingLeft"] = 32
                block["paddingRight"] = 32
            else:
                block["paddingTop"] = 8
                block["paddingBottom"] = 14
                block["paddingLeft"] = 32
                block["paddingRight"] = 32

    elif btype == "button":
        if not block["text"]:
            return None
        btn_bg = theme.button_bg
        block["bg"] = btn_bg
        block["color"] = ensure_readable_contrast(theme.button_color, btn_bg)
        block["size"] = _safe_positive_int(raw.get("size"), 15, 13, 18)
        block["link"] = _safe_url(raw.get("link"), brand["website"])
        block["actionType"] = "url"
        block["target"] = "_blank"
        block["borderRadius"] = _safe_positive_int(
            raw.get("borderRadius") or raw.get("border_radius"),
            min(40, theme.button_radius),
            0,
            40,
        )
        block["paddingX"] = _safe_positive_int(raw.get("paddingX") or raw.get("padding_x"), 26, 16, 48)
        block["paddingY"] = _safe_positive_int(raw.get("paddingY") or raw.get("padding_y"), 13, 10, 24)
        block["fontWeight"] = "700"
        block["paddingTop"] = 12
        block["paddingBottom"] = 22
        if block["align"] == "left":
            block["paddingLeft"] = 32
            block["paddingRight"] = 32

    elif btype == "banner":
        banner_bg = _safe_color(raw.get("bg"), theme.accent)
        block["bg"] = theme.content_bg
        block["color"] = best_text_on_bg(banner_bg)
        block["size"] = _safe_positive_int(raw.get("size"), 24, 18, 34)
        block["padding"] = _safe_positive_int(raw.get("padding"), 16, 8, 36)
        allows_promo = True if intent is None else intent.allows_promotion
        raw_bm = raw.get("bannerMeta") or raw.get("banner_meta")
        has_flat_banner = bool(
            raw.get("eyebrow") or raw.get("subtext") or raw.get("coupon_code") or raw.get("cta_label")
        )
        if isinstance(raw_bm, dict) and raw_bm.get("headline"):
            acc = _safe_color(raw_bm.get("accentColor") or raw_bm.get("accent_color"), banner_bg)
            raw_coupon = _clean_inline_text(str(raw_bm.get("couponCode") or raw_bm.get("coupon_code") or ""))
            raw_cta = _clean_inline_text(str(raw_bm.get("ctaLabel") or raw_bm.get("cta_label") or ""))
            coupon = raw_coupon if allows_promo else ""
            cta = raw_cta if (allows_promo or (intent and intent.requires_cta)) else ""
            block["bannerMeta"] = {
                "eyebrow": _clean_inline_text(str(raw_bm.get("eyebrow") or ""))[:80],
                "headline": _clean_inline_text(str(raw_bm.get("headline") or block["text"] or ""))[:200],
                "subtext": _clean_inline_text(str(raw_bm.get("subtext") or ""))[:1000],
                "couponCode": coupon[:64],
                "showCoupon": bool(coupon),
                "ctaLabel": cta[:80],
                "ctaUrl": _safe_url(raw_bm.get("ctaUrl") or raw_bm.get("cta_url"), brand["website"]),
                "accentColor": acc,
                "ctaColor": best_text_on_bg(acc),
            }
        elif has_flat_banner or block["text"]:
            raw_coupon = _clean_inline_text(str(raw.get("coupon_code") or ""))
            raw_cta = _clean_inline_text(str(raw.get("cta_label") or ""))
            coupon = raw_coupon if allows_promo else ""
            cta = raw_cta if (allows_promo or (intent and intent.requires_cta)) else ""
            block["bannerMeta"] = {
                "eyebrow": _clean_inline_text(str(raw.get("eyebrow") or ""))[:80],
                "headline": (block["text"] or "")[:200],
                "subtext": _clean_inline_text(str(raw.get("subtext") or ""))[:1000],
                "couponCode": coupon[:64],
                "showCoupon": bool(coupon),
                "ctaLabel": cta[:80],
                "ctaUrl": _safe_url(raw.get("link"), brand["website"]),
                "accentColor": banner_bg,
                "ctaColor": best_text_on_bg(banner_bg),
            }
        if not block.get("text") and not (block.get("bannerMeta") or {}).get("headline"):
            return None

    elif btype == "image":
        img_val = str(raw.get("image") or "").strip()
        block["image"] = img_val if (img_val and img_val == brand["logoUrl"]) else ""
        block["text"] = block["text"] or "Add image from Media Library"
        block["imageRadius"] = _safe_int(raw.get("imageRadius") or raw.get("image_radius"), 12, 0, 24)

    elif btype == "product":
        raw_pm = raw.get("productMeta") or raw.get("product_meta") or {}
        if not isinstance(raw_pm, dict):
            raw_pm = {}
        layout = str(raw_pm.get("layout") or "horizontal").lower()
        block["bg"] = theme.content_bg
        block["image"] = ""
        block["paddingLeft"] = 24
        block["paddingRight"] = 24
        block["productMeta"] = {
            "title": _clean_inline_text(str(raw_pm.get("title") or block["text"] or "Featured Item"))[:200],
            "description": _clean_inline_text(str(raw_pm.get("description") or raw.get("subtext") or ""))[:2000],
            "price": _clean_inline_text(str(raw_pm.get("price") or raw.get("price") or "$29.00"))[:64],
            "compareAtPrice": _clean_inline_text(
                str(raw_pm.get("compareAtPrice") or raw_pm.get("compare_at_price") or raw.get("compare_price") or "")
            )[:64],
            "badge": _clean_inline_text(str(raw_pm.get("badge") or raw.get("badge") or ""))[:64],
            "ctaLabel": _clean_inline_text(
                str(raw_pm.get("ctaLabel") or raw_pm.get("cta_label") or raw.get("cta_label") or "Shop Now")
            )[:80],
            "ctaUrl": _safe_url(raw_pm.get("ctaUrl") or raw_pm.get("cta_url") or raw.get("link"), brand["website"]),
            "layout": layout if layout in ("horizontal", "vertical") else "horizontal",
            "borderColor": theme.border_color,
            "buttonColor": theme.button_bg,
            "buttonTextColor": theme.button_color,
        }

    elif btype == "divider":
        block["text"] = ""
        block["bg"] = theme.content_bg
        block["color"] = theme.border_color
        block["dividerStyle"] = "solid"
        block["dividerThickness"] = 1
        block["dividerWidth"] = 100
        block["paddingTop"] = 10
        block["paddingBottom"] = 10
        block["paddingLeft"] = 32
        block["paddingRight"] = 32

    elif btype == "spacer":
        block["text"] = ""
        block["bg"] = theme.content_bg
        block["size"] = _safe_positive_int(raw.get("size"), 18, 8, 64)
        block["padding"] = block["size"]

    elif btype == "social":
        raw_items = raw.get("socialItems") or raw.get("social_items") or []
        items: list[dict[str, str]] = []
        if isinstance(raw_items, list):
            for it in raw_items[:6]:
                if not isinstance(it, dict):
                    continue
                plat = str(it.get("platform") or "").lower().strip()
                if plat in ALLOWED_SOCIAL_PLATFORMS:
                    items.append(
                        {
                            "platform": plat,
                            "url": _safe_url(it.get("url"), f"https://{plat}.com"),
                            "label": str(it.get("label") or plat.title())[:32],
                        }
                    )
        if not items:
            items = [
                {"platform": "instagram", "url": "https://instagram.com", "label": "Instagram"},
                {"platform": "linkedin", "url": "https://linkedin.com", "label": "LinkedIn"},
                {"platform": "x", "url": "https://x.com", "label": "X"},
            ]
        block["bg"] = theme.content_bg
        block["socialItems"] = items
        block["socialTheme"] = "light" if theme.is_dark else "brand"
        block["socialShape"] = "circle"
        block["socialSize"] = 32
        block["socialGap"] = 10

    elif btype == "columns":
        default_col_layout = (
            layout_spec.default_column_layout
            if (layout_spec and layout_spec.default_column_layout)
            else "50-50"
        )
        has_col3 = bool(str(raw.get("col3_title") or "").strip() or str(raw.get("col3_text") or "").strip())
        col1_img_caption = _clean_inline_text(str(raw.get("col1_image_caption") or ""))
        layout = str(
            raw.get("columnLayout")
            or raw.get("column_layout")
            or ("33-33-33" if has_col3 else ("40-60" if col1_img_caption else default_col_layout))
        )
        if layout not in ALLOWED_COLUMN_LAYOUTS:
            layout = "33-33-33" if has_col3 else "50-50"
        expected_cols = 3 if layout == "33-33-33" else 2
        raw_cols = raw.get("columns") or []
        norm_cols: list[list[dict[str, Any]]] = []
        if isinstance(raw_cols, list) and len(raw_cols) > 0:
            for col_idx in range(expected_cols):
                col_items = raw_cols[col_idx] if col_idx < len(raw_cols) else []
                norm_list: list[dict[str, Any]] = []
                if isinstance(col_items, list):
                    for child_idx, child in enumerate(col_items[:4]):
                        if isinstance(child, dict):
                            norm_child = _normalize_single_block(
                                child, idx * 10 + col_idx * 4 + child_idx + 1, stamp, brand, theme, depth=depth + 1
                            )
                            if norm_child:
                                norm_list.append(norm_child)
                norm_cols.append(norm_list)
        else:
            col_specs = (
                (("col1_title", "col1_text"), ("col2_title", "col2_text"), ("col3_title", "col3_text"))
                if expected_cols == 3
                else (("col1_title", "col1_text"), ("col2_title", "col2_text"))
            )
            for col_idx, (t_key, b_key) in enumerate(col_specs):
                col_list: list[dict[str, Any]] = []
                if col_idx == 0 and col1_img_caption:
                    img_blk = _normalize_single_block(
                        {
                            "type": "image",
                            "text": col1_img_caption,
                            "align": "center",
                            "bg": theme.surface_bg,
                            "padding": 4,
                        },
                        idx * 10 + 1,
                        stamp,
                        brand,
                        theme,
                        depth=depth + 1,
                    )
                    if img_blk:
                        col_list.append(img_blk)
                    norm_cols.append(col_list)
                    continue
                title_val = _clean_inline_text(str(raw.get(t_key) or ""))
                body_val = _clean_inline_text(str(raw.get(b_key) or ""))
                if title_val:
                    h_blk = _normalize_single_block(
                        {
                            "type": "heading",
                            "text": title_val,
                            "align": "left",
                            "size": 17,
                            "bg": theme.surface_bg,
                            "color": theme.heading_color,
                            "padding": 6,
                        },
                        idx * 10 + col_idx * 2 + 1,
                        stamp,
                        brand,
                        theme,
                        depth=depth + 1,
                    )
                    if h_blk:
                        col_list.append(h_blk)
                if body_val:
                    p_blk = _normalize_single_block(
                        {
                            "type": "paragraph",
                            "text": body_val,
                            "align": "left",
                            "size": 14,
                            "bg": theme.surface_bg,
                            "color": theme.text_color,
                            "padding": 6,
                        },
                        idx * 10 + col_idx * 2 + 2,
                        stamp,
                        brand,
                        theme,
                        depth=depth + 1,
                    )
                    if p_blk:
                        col_list.append(p_blk)
                norm_cols.append(col_list)
        block["bg"] = theme.content_bg
        block["paddingTop"] = 12
        block["paddingBottom"] = 12
        block["paddingLeft"] = 24
        block["paddingRight"] = 24
        block["columnLayout"] = layout
        block["columnGap"] = _safe_int(raw.get("columnGap") or raw.get("column_gap"), 14, 0, 32)
        block["stackOnMobile"] = True
        block["columns"] = norm_cols
        # Modern bento card styling for each column
        block["columnStyles"] = [
            {
                "bg": theme.surface_bg,
                "bgTransparent": False,
                "padding": 16,
                "borderWidth": 1,
                "borderStyle": "solid",
                "borderColor": theme.border_color,
                "borderRadius": 12,
                "verticalAlign": "top",
            }
            for _ in range(len(norm_cols))
        ]

    elif btype == "footer":
        block["text"] = block["text"] or brand["mailingAddress"]
        block["size"] = _safe_positive_int(raw.get("size"), 12, 11, 14)
        block["bg"] = theme.footer_bg
        block["color"] = ensure_readable_contrast(theme.muted_color, theme.footer_bg, min_ratio=3.5)
        block["align"] = "center"
        block["paddingTop"] = 20
        block["paddingBottom"] = 24
        block["paddingLeft"] = 32
        block["paddingRight"] = 32
        block["showUnsubscribe"] = True
        block["unsubscribeText"] = str(
            raw.get("unsubscribeText") or raw.get("unsubscribe_text") or "Unsubscribe"
        )[:60]

    return block


def normalize_generated_blocks(
    raw_blocks: list[dict[str, Any]],
    workspace: Workspace | None,
    raw_global_style: dict[str, Any] | None = None,
    fallback_style: dict[str, Any] | None = None,
    theme: EmailTheme | None = None,
    intent: EmailIntentPlan | None = None,
    preserved_variants: set[str] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    brand = workspace_brand_dict(workspace)
    active_theme = theme or build_brand_exact_theme(brand)
    global_style = normalize_global_style(raw_global_style, brand, active_theme, fallback_style)
    stamp = hex(int(time.time() * 1000))[-5:]

    normalized: list[dict[str, Any]] = []
    seen_singletons: set[str] = set()
    used_variants: set[str] = set()
    for i, raw in enumerate(raw_blocks[:30], start=1):
        if not isinstance(raw, dict):
            continue
        blk = _normalize_single_block(
            raw,
            i,
            stamp,
            brand,
            active_theme,
            depth=0,
            intent=intent,
            preserved_variants=preserved_variants,
            used_variants=used_variants,
        )
        if not blk:
            continue
        btype = blk["type"]
        # Prevent duplicate singletons (logo, banner, social, footer)
        if btype in ("logo", "banner", "social", "footer"):
            if btype in seen_singletons:
                continue
            seen_singletons.add(btype)
        # Skip empty columns blocks
        if btype == "columns" and not any(blk.get("columns") or []):
            continue
        # Prevent consecutive duplicate dividers/spacers or identical consecutive headings
        if normalized:
            prev = normalized[-1]
            if btype in ("divider", "spacer") and prev["type"] == btype:
                continue
            if btype == "heading" and prev["type"] == "heading" and prev["text"].lower() == blk["text"].lower():
                continue
        normalized.append(blk)

    if not normalized:
        logo_blk = _normalize_single_block(
            {"type": "logo", "text": brand["name"]}, 1, stamp, brand, active_theme, intent=intent
        )
        if logo_blk:
            normalized.append(logo_blk)

    # Guarantee logical ordering: logo first (if present), footer always last
    logos = [b for b in normalized if b["type"] == "logo"]
    footers = [b for b in normalized if b["type"] == "footer"]
    middle = [b for b in normalized if b["type"] not in ("logo", "footer")]
    if not footers:
        footer = _normalize_single_block(
            {
                "type": "footer",
                "text": brand["mailingAddress"],
                "showUnsubscribe": True,
                "unsubscribeText": "Unsubscribe",
            },
            len(normalized) + 1,
            stamp,
            brand,
            active_theme,
            intent=intent,
        )
        if footer:
            footers = [footer]

    ordered = logos + middle + footers
    return ordered, global_style


def _apply_update_patch_to_block(
    blk: dict[str, Any],
    patch: dict[str, Any],
    brand: dict[str, Any],
    theme: EmailTheme,
) -> dict[str, Any]:
    """Surgically update only the patched fields on an existing block, preserving all untouched styling."""
    btype = str(blk.get("type") or "").lower().strip()
    new_text = str(patch.get("text") or "").strip()
    new_link = str(patch.get("link") or "").strip()
    new_align = str(patch.get("align") or "").lower().strip()
    new_bg = str(patch.get("bg") or "").strip()
    new_color = str(patch.get("color") or "").strip()
    new_variant = str(patch.get("variant") or "").lower().strip()

    if new_text:
        cleaned = _clean_inline_text(new_text)
        blk["text"] = cleaned
        if btype == "banner" and isinstance(blk.get("bannerMeta"), dict):
            blk["bannerMeta"]["headline"] = cleaned
        elif btype == "product" and isinstance(blk.get("productMeta"), dict):
            blk["productMeta"]["title"] = cleaned

    if new_link:
        safe_url = _safe_url(new_link, brand["website"])
        if btype == "banner" and isinstance(blk.get("bannerMeta"), dict):
            blk["bannerMeta"]["ctaUrl"] = safe_url
        elif btype == "product" and isinstance(blk.get("productMeta"), dict):
            blk["productMeta"]["ctaUrl"] = safe_url
        else:
            blk["link"] = safe_url

    if btype == "banner" and isinstance(blk.get("bannerMeta"), dict):
        bm = blk["bannerMeta"]
        if str(patch.get("eyebrow") or "").strip():
            bm["eyebrow"] = _clean_inline_text(str(patch["eyebrow"]))
        if str(patch.get("subtext") or "").strip():
            bm["subtext"] = _clean_inline_text(str(patch["subtext"]))
        if str(patch.get("coupon_code") or "").strip():
            bm["couponCode"] = _clean_inline_text(str(patch["coupon_code"]))
            bm["showCoupon"] = True
        if str(patch.get("cta_label") or "").strip():
            bm["ctaLabel"] = _clean_inline_text(str(patch["cta_label"]))
        if new_bg and _HEX_COLOR_RE.match(new_bg):
            bm["accentColor"] = new_bg
            bm["ctaColor"] = best_text_on_bg(new_bg)

    elif btype == "product" and isinstance(blk.get("productMeta"), dict):
        pm = blk["productMeta"]
        if str(patch.get("subtext") or "").strip():
            pm["description"] = _clean_inline_text(str(patch["subtext"]))
        if str(patch.get("price") or "").strip():
            pm["price"] = _clean_inline_text(str(patch["price"]))
        if str(patch.get("compare_price") or "").strip():
            pm["compareAtPrice"] = _clean_inline_text(str(patch["compare_price"]))
        if str(patch.get("badge") or "").strip():
            pm["badge"] = _clean_inline_text(str(patch["badge"]))
        if str(patch.get("cta_label") or "").strip():
            pm["ctaLabel"] = _clean_inline_text(str(patch["cta_label"]))

    elif btype == "columns" and isinstance(blk.get("columns"), list):
        for col_idx, (t_key, b_key) in enumerate(
            (("col1_title", "col1_text"), ("col2_title", "col2_text"))
        ):
            if col_idx >= len(blk["columns"]) or not isinstance(blk["columns"][col_idx], list):
                continue
            new_t = str(patch.get(t_key) or "").strip()
            new_b = str(patch.get(b_key) or "").strip()
            if new_t:
                for ch in blk["columns"][col_idx]:
                    if isinstance(ch, dict) and ch.get("type") == "heading":
                        ch["text"] = _clean_inline_text(new_t)
                        break
            if new_b:
                for ch in blk["columns"][col_idx]:
                    if isinstance(ch, dict) and ch.get("type") == "paragraph":
                        ch["text"] = _clean_inline_text(new_b)
                        break

    if new_align in ALLOWED_ALIGNS:
        blk["align"] = new_align

    if new_bg and _HEX_COLOR_RE.match(new_bg) and btype != "banner":
        blk["bg"] = new_bg
        if not (new_color and _HEX_COLOR_RE.match(new_color)):
            blk["color"] = ensure_readable_contrast(str(blk.get("color") or theme.text_color), new_bg)
    if new_color and _HEX_COLOR_RE.match(new_color):
        blk["color"] = ensure_readable_contrast(new_color, str(blk.get("bg") or theme.content_bg))

    if btype == "paragraph" and new_variant in ("callout", "security_notice", "signature"):
        if new_variant == "callout" and int(blk.get("borderWidth") or 0) < 1:
            blk["bg"] = theme.surface_bg
            blk["color"] = ensure_readable_contrast(theme.text_color, theme.surface_bg)
            blk["align"] = "left"
            blk["size"] = 15
            blk["borderWidth"] = 1
            blk["borderStyle"] = "solid"
            blk["borderColor"] = theme.border_color
            blk["borderRadius"] = 10
            blk["paddingTop"] = 18
            blk["paddingBottom"] = 18
            blk["paddingLeft"] = 22
            blk["paddingRight"] = 22
        elif new_variant == "security_notice" and str(blk.get("borderColor") or "").lower() != "#f59e0b":
            notice_bg = "#292524" if theme.is_dark else "#fffbeb"
            notice_fg = "#fde68a" if theme.is_dark else "#78350f"
            blk["bg"] = notice_bg
            blk["color"] = ensure_readable_contrast(notice_fg, notice_bg)
            blk["align"] = "left"
            blk["size"] = 14
            blk["borderWidth"] = 1
            blk["borderStyle"] = "solid"
            blk["borderColor"] = "#f59e0b"
            blk["borderRadius"] = 8
            blk["paddingTop"] = 14
            blk["paddingBottom"] = 14
            blk["paddingLeft"] = 20
            blk["paddingRight"] = 20

    return blk


def _retheme_existing_block(blk: dict[str, Any], theme: EmailTheme) -> dict[str, Any]:
    """Re-apply a newly requested theme's palette onto an existing block without altering copy."""
    btype = str(blk.get("type") or "").lower()
    if btype == "logo":
        blk["bg"] = theme.content_bg
        blk["color"] = ensure_readable_contrast(theme.accent, theme.content_bg, min_ratio=3.2)
    elif btype == "heading":
        blk["bg"] = theme.content_bg
        blk["color"] = ensure_readable_contrast(theme.heading_color, theme.content_bg)
        blk["font"] = theme.heading_font
    elif btype == "paragraph":
        border_w = int(blk.get("borderWidth") or 0)
        border_c = str(blk.get("borderColor") or "").lower()
        if border_w >= 1 and border_c == "#f59e0b":
            notice_bg = "#292524" if theme.is_dark else "#fffbeb"
            notice_fg = "#fde68a" if theme.is_dark else "#78350f"
            blk["bg"] = notice_bg
            blk["color"] = ensure_readable_contrast(notice_fg, notice_bg)
        elif border_w >= 1:
            blk["bg"] = theme.surface_bg
            blk["color"] = ensure_readable_contrast(theme.text_color, theme.surface_bg)
            blk["borderColor"] = theme.border_color
        else:
            blk["bg"] = theme.content_bg
            blk["color"] = ensure_readable_contrast(theme.text_color, theme.content_bg)
    elif btype == "button":
        blk["bg"] = theme.button_bg
        blk["color"] = ensure_readable_contrast(theme.button_color, theme.button_bg)
        blk["borderRadius"] = theme.button_radius
    elif btype == "divider":
        blk["bg"] = theme.content_bg
        blk["color"] = theme.border_color
    elif btype == "spacer":
        blk["bg"] = theme.content_bg
    elif btype == "footer":
        blk["bg"] = theme.footer_bg
        blk["color"] = ensure_readable_contrast(theme.muted_color, theme.footer_bg, min_ratio=3.5)
    elif btype == "banner" and isinstance(blk.get("bannerMeta"), dict):
        blk["bg"] = theme.content_bg
        blk["bannerMeta"]["accentColor"] = theme.accent
        blk["bannerMeta"]["ctaColor"] = best_text_on_bg(theme.accent)
    return blk


def apply_refine_patches(
    current_blocks: list[dict[str, Any]],
    patches: list[dict[str, Any]],
    workspace: Workspace | None,
    *,
    current_global_style: dict[str, Any] | None = None,
    raw_global_style: dict[str, Any] | None = None,
    theme: EmailTheme,
    intent: EmailIntentPlan | None = None,
    restyle: bool = False,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Apply surgical `AIBlockPatch` edits onto existing blocks, keeping untouched blocks byte-for-byte intact."""
    brand = workspace_brand_dict(workspace)
    valid_existing = [copy.deepcopy(b) for b in current_blocks[:30] if isinstance(b, dict)]
    total = len(valid_existing)
    stamp = hex(int(time.time() * 1000))[-5:]

    deleted_indices: set[int] = set()
    updates_by_idx: dict[int, list[dict[str, Any]]] = {}
    inserts_after: dict[int, list[dict[str, Any]]] = {}

    for patch in patches[:25]:
        if not isinstance(patch, dict):
            continue
        action = str(patch.get("action") or "update").lower().strip()
        try:
            idx = int(patch.get("idx", 0))
        except (TypeError, ValueError):
            idx = 0

        if action in ("delete", "remove"):
            if 0 <= idx < total and str(valid_existing[idx].get("type") or "").lower() != "footer":
                deleted_indices.add(idx)
        elif action in ("insert", "insert_after", "add"):
            clamped = max(-1, min(total - 1, idx))
            inserts_after.setdefault(clamped, []).append(patch)
        else:
            if 0 <= idx < total:
                updates_by_idx.setdefault(idx, []).append(patch)

    result: list[dict[str, Any]] = []
    insert_seq = 1

    def _emit_inserts(after_idx: int) -> None:
        nonlocal insert_seq
        for ins in inserts_after.get(after_idx, []):
            raw_ins = dict(ins)
            if not str(raw_ins.get("type") or "").strip():
                raw_ins["type"] = "paragraph"
            norm_ins = _normalize_single_block(
                raw_ins,
                total + insert_seq,
                stamp,
                brand,
                theme,
                depth=0,
                intent=intent,
            )
            insert_seq += 1
            if norm_ins:
                result.append(norm_ins)

    _emit_inserts(-1)

    for idx, blk in enumerate(valid_existing):
        if idx not in deleted_indices:
            if restyle:
                blk = _retheme_existing_block(blk, theme)
            for upd in updates_by_idx.get(idx, []):
                blk = _apply_update_patch_to_block(blk, upd, brand, theme)
            result.append(blk)
        _emit_inserts(idx)

    # Guarantee logo first and footer last
    logos = [b for b in result if b.get("type") == "logo"]
    footers = [b for b in result if b.get("type") == "footer"]
    middle = [b for b in result if b.get("type") not in ("logo", "footer")]
    if not footers:
        footer = _normalize_single_block(
            {
                "type": "footer",
                "text": brand["mailingAddress"],
                "showUnsubscribe": True,
                "unsubscribeText": "Unsubscribe",
            },
            len(result) + 1,
            stamp,
            brand,
            theme,
            intent=intent,
        )
        if footer:
            footers = [footer]

    ordered = logos + middle + footers
    global_style = normalize_global_style(
        raw_global_style,
        brand,
        theme,
        fallback_style=None if restyle else current_global_style,
    )
    return ordered, global_style


_HTML_VOID_TAGS = frozenset(
    {"meta", "link", "br", "hr", "img", "input", "source", "area", "base", "col", "wbr"}
)
_HTML_INLINE_TAGS = frozenset(
    {"a", "strong", "b", "em", "i", "u", "s", "span", "small", "sub", "sup", "code", "br", "img"}
)
_HTML_STRUCTURAL_TAGS = frozenset(
    {
        "html",
        "head",
        "body",
        "title",
        "style",
        "table",
        "thead",
        "tbody",
        "tfoot",
        "tr",
        "td",
        "th",
        "div",
        "p",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "h6",
        "ul",
        "ol",
        "li",
        "section",
        "header",
        "footer",
        "main",
        "hr",
        "meta",
        "link",
        "center",
    }
)


class _EmailHtmlPrettyFormatter(HTMLParser):
    """Deterministic 2-space pretty-formatter for responsive email HTML.

    Keeps inline tags (`<a>`, `<strong>`, `<span>`, `<br>`, `<img>`) inline with their text,
    indents structural table/layout tags cleanly, and preserves HTML entities & merge tags.
    """

    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.lines: list[str] = []
        self._buf: list[str] = []
        self._depth = 0
        self._in_style = False
        self._style_buf: list[str] = []

    def _indent(self, depth: int | None = None) -> str:
        d = self._depth if depth is None else depth
        return "  " * max(0, d)

    def _flush_inline(self) -> None:
        if not self._buf:
            return
        joined = "".join(self._buf)
        self._buf.clear()
        collapsed = re.sub(r"[ \t\r\n]+", " ", joined).strip()
        if collapsed:
            self.lines.append(f"{self._indent()}{collapsed}")

    def _format_attrs(self, attrs: list[tuple[str, str | None]]) -> str:
        parts: list[str] = []
        for k, v in attrs:
            if v is None:
                parts.append(k)
            else:
                escaped = v.replace('"', "&quot;")
                parts.append(f'{k}="{escaped}"')
        return (" " + " ".join(parts)) if parts else ""

    def handle_decl(self, decl: str) -> None:
        self._flush_inline()
        self.lines.append(f"<!{decl.strip()}>")

    def handle_comment(self, data: str) -> None:
        self._flush_inline()
        self.lines.append(f"{self._indent()}<!--{data}-->")

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_str = self._format_attrs(attrs)
        if t == "style":
            self._flush_inline()
            self.lines.append(f"{self._indent()}<style{attr_str}>")
            self._in_style = True
            self._style_buf.clear()
            self._depth += 1
            return
        if t in _HTML_VOID_TAGS:
            if t in _HTML_STRUCTURAL_TAGS:
                self._flush_inline()
                self.lines.append(f"{self._indent()}<{t}{attr_str}>")
            else:
                self._buf.append(f"<{t}{attr_str}>")
            return
        if t in _HTML_INLINE_TAGS:
            self._buf.append(f"<{t}{attr_str}>")
            return
        self._flush_inline()
        self.lines.append(f"{self._indent()}<{t}{attr_str}>")
        self._depth += 1

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_str = self._format_attrs(attrs)
        if t in _HTML_STRUCTURAL_TAGS:
            self._flush_inline()
            self.lines.append(f"{self._indent()}<{t}{attr_str} />")
        else:
            self._buf.append(f"<{t}{attr_str} />")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t in _HTML_VOID_TAGS:
            return
        if t == "style":
            raw_css = "".join(self._style_buf).strip()
            self._style_buf.clear()
            self._in_style = False
            if raw_css:
                for css_line in raw_css.splitlines():
                    stripped = css_line.strip()
                    if stripped:
                        self.lines.append(f"{self._indent()}{stripped}")
            self._depth = max(0, self._depth - 1)
            self.lines.append(f"{self._indent()}</style>")
            return
        if t in _HTML_INLINE_TAGS:
            self._buf.append(f"</{t}>")
            return
        self._flush_inline()
        self._depth = max(0, self._depth - 1)
        self.lines.append(f"{self._indent()}</{t}>")

    def handle_data(self, data: str) -> None:
        if self._in_style:
            self._style_buf.append(data)
            return
        if data:
            self._buf.append(data)

    def handle_entityref(self, name: str) -> None:
        token = f"&{name};"
        if self._in_style:
            self._style_buf.append(token)
        else:
            self._buf.append(token)

    def handle_charref(self, name: str) -> None:
        token = f"&#{name};"
        if self._in_style:
            self._style_buf.append(token)
        else:
            self._buf.append(token)

    def result(self) -> str:
        self._flush_inline()
        return "\n".join(self.lines).strip()


def format_email_html(raw_html: str) -> str:
    """Pretty-format email HTML with clean 2-space indentation while preserving inline tags and merge tags."""
    src = (raw_html or "").strip()
    if not src:
        return ""
    try:
        formatter = _EmailHtmlPrettyFormatter()
        formatter.feed(src)
        formatter.close()
        formatted = formatter.result()
        return formatted or src
    except Exception:
        return src


_IMG_TAG_RE = re.compile(r"<img\b([^>]*)>", re.IGNORECASE)
_BORDERED_BOX_RE = re.compile(
    r"<(td|div)\b([^>]*?\bstyle\s*=\s*([\"']))([^\"']+)\3([^>]*)>",
    re.IGNORECASE,
)


def _constrain_logo_images(html: str, brand: dict[str, Any]) -> str:
    """Ensure workspace logo `<img>` tags have `max-height:48px;width:auto;height:auto;` so round logos never blow up."""
    logo_url = str(brand.get("logoUrl") or "").strip().lower()
    brand_name = str(brand.get("name") or "").strip().lower()

    def _patch_img(match: re.Match[str]) -> str:
        attrs = match.group(1)
        lower_attrs = attrs.lower()
        is_logo = (
            (bool(logo_url) and logo_url in lower_attrs)
            or bool(re.search(r'alt\s*=\s*["\'][^"\']*logo[^"\']*["\']', lower_attrs))
            or (bool(brand_name) and f'alt="{brand_name}"' in lower_attrs)
        )
        if not is_logo or "max-height" in lower_attrs:
            return match.group(0)

        # Remove oversized numeric height="..." attribute if present
        cleaned = re.sub(r'\s+height\s*=\s*["\']?\d+["\']?', "", attrs, flags=re.IGNORECASE)
        style_m = re.search(r'(\bstyle\s*=\s*)(["\'])([^"\']*)\2', cleaned, flags=re.IGNORECASE)
        constraint = "max-height:48px;max-width:160px;width:auto;height:auto;border:0;"
        if style_m:
            existing_style = style_m.group(3).strip().rstrip(";")
            # Strip fixed height/width declarations that would distort aspect ratio
            existing_style = re.sub(r"(?:^|;)\s*(?:width|height)\s*:[^;]+", "", existing_style, flags=re.IGNORECASE).strip(" ;")
            merged = f"{existing_style};{constraint}" if existing_style else constraint
            cleaned = cleaned[: style_m.start()] + f'{style_m.group(1)}{style_m.group(2)}{merged}{style_m.group(2)}' + cleaned[style_m.end() :]
        else:
            cleaned = f'{cleaned} style="display:block;{constraint}"'
        return f"<img{cleaned}>"

    return _IMG_TAG_RE.sub(_patch_img, html)


def _ensure_bordered_box_padding(html: str) -> str:
    """Inject safe internal padding on bordered/rounded content `<td>`/`<div>` boxes that omitted padding."""

    def _patch_box(match: re.Match[str]) -> str:
        tag = match.group(1)
        before_style = match.group(2)
        quote = match.group(3)
        style_val = match.group(4)
        after_style = match.group(5)
        lower_style = style_val.lower()

        # Skip hidden preheaders and outer card shells (`overflow:hidden`)
        if "display:none" in lower_style.replace(" ", "") or "overflow:hidden" in lower_style.replace(" ", ""):
            return match.group(0)
        has_card_chrome = bool(re.search(r"\bborder(?:-radius)?\s*:", lower_style))
        if not has_card_chrome:
            return match.group(0)
        has_nonzero_padding = bool(
            re.search(r"\bpadding(?:-(?:top|bottom|left|right))?\s*:\s*[1-9]", lower_style)
        )
        if has_nonzero_padding:
            return match.group(0)
        # Replace `padding: 0` or append safe padding
        patched_style = re.sub(
            r"\bpadding\s*:\s*0(?:px)?\s*;?", "", style_val, flags=re.IGNORECASE
        ).strip().rstrip(";")
        patched_style = f"{patched_style};padding:20px 24px;" if patched_style else "padding:20px 24px;"
        return f"<{tag}{before_style}{patched_style}{quote}{after_style}>"

    return _BORDERED_BOX_RE.sub(_patch_box, html)


def _ensure_html_email_head_defaults(html: str) -> str:
    """Ensure `<meta name=\"viewport\">` and lightweight base email reset CSS exist when `<head>` is present."""
    if "<head" not in html.lower():
        return html
    out = html
    if "viewport" not in out.lower():
        out = re.sub(
            r"(<head[^>]*>)",
            r'\1\n<meta name="viewport" content="width=device-width, initial-scale=1.0">',
            out,
            count=1,
            flags=re.IGNORECASE,
        )
    if "<style" not in out.lower():
        reset_style = (
            "<style>\n"
            "body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }\n"
            "table { border-collapse: collapse; }\n"
            "img { border: 0; outline: none; text-decoration: none; }\n"
            "@media only screen and (max-width: 600px) {\n"
            "  .stack-col { display: block !important; width: 100% !important; }\n"
            "}\n"
            "</style>"
        )
        out = re.sub(
            r"(</head>)",
            f"{reset_style}\n\\1",
            out,
            count=1,
            flags=re.IGNORECASE,
        )
    return out


def sanitize_generated_html(
    raw_html: str, workspace: Workspace | None, theme: EmailTheme | None = None
) -> str:
    """Strip unsafe tags/scripts/event-handlers, enforce logo/padding hygiene, ensure `{{unsubscribe_url}}`, and pretty-format."""
    brand = workspace_brand_dict(workspace)
    active_theme = theme or build_brand_exact_theme(brand)
    html = (raw_html or "").strip()

    fence_match = _CODE_FENCE_RE.match(html)
    if fence_match:
        html = fence_match.group(1).strip()

    html = _DANGEROUS_TAG_BLOCK_RE.sub("", html)
    html = _DANGEROUS_SELF_TAG_RE.sub("", html)
    html = _EVENT_HANDLER_RE.sub("", html)
    html = _JS_URI_RE.sub(r'\1=\2#\2', html)

    html = _ensure_html_email_head_defaults(html)
    html = _constrain_logo_images(html, brand)
    html = _ensure_bordered_box_padding(html)

    if "{{unsubscribe_url}}" not in html:
        footer_snippet = (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
            f'style="margin-top:16px;background-color:{active_theme.footer_bg};"><tr><td align="center" '
            f'style="padding:20px 32px;font-size:12px;line-height:1.6;color:{active_theme.muted_color};font-family:{active_theme.font_family};">'
            f'<p style="margin:0 0 6px 0;">{html_lib.escape(brand["mailingAddress"])}</p>'
            f'<p style="margin:0;"><a href="{{{{unsubscribe_url}}}}" '
            f'style="color:{active_theme.accent};text-decoration:underline;">Unsubscribe</a></p>'
            f"</td></tr></table>"
        )
        if "</body>" in html.lower():
            html = re.sub(r"</body>", f"{footer_snippet}\n</body>", html, count=1, flags=re.IGNORECASE)
        else:
            html = f"{html}\n{footer_snippet}"

    return format_email_html(html)
