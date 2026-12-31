"""Curated modern email design themes, WCAG contrast helpers, and smart theme selection."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass
from typing import Any

from app.ai.agents.email_intent import EmailIntentPlan
from app.ai.memory import EmailBuilderMemoryContext


LAYOUT_PATTERN_GUIDES: dict[str, dict[str, Any]] = {
    "professional_single_column": {
        "name": "Professional Single Column",
        "headingAlign": "left",
        "buttonAlign": "left",
        "guidance": "Clean left-aligned typography, calm generous whitespace, subtle bordered callout for key details, polite signature, zero promotional clutter.",
    },
    "marketing_layout": {
        "name": "Marketing Layout",
        "headingAlign": "center",
        "buttonAlign": "center",
        "guidance": "Bold hero section, visual rhythm with product showcase or 2-column bento benefits, high-contrast centered CTA, optional social links.",
    },
    "transactional_layout": {
        "name": "Transactional Layout",
        "headingAlign": "left",
        "buttonAlign": "left",
        "guidance": "Minimal brand header, crisp status/action title, structured bordered summary or security notice box, single clear action button, clean footer.",
    },
    "event_invitation_layout": {
        "name": "Event Invitation Layout",
        "headingAlign": "center",
        "buttonAlign": "center",
        "guidance": "Engaging event title/hero, structured date/time/location callout box, optional 2-column agenda/takeaways, focused registration/RSVP CTA.",
    },
    "newsletter_layout": {
        "name": "Newsletter Layout",
        "headingAlign": "left",
        "buttonAlign": "left",
        "guidance": "Editorial masthead, concise opening note, hairline section dividers, 2-column curated highlight cards, reading CTA, social links.",
    },
}


@dataclass(slots=True, frozen=True)
class EmailTheme:
    key: str
    label: str
    is_dark: bool
    outer_bg: str
    content_bg: str
    surface_bg: str
    border_color: str
    accent: str
    accent_secondary: str
    heading_color: str
    text_color: str
    muted_color: str
    button_bg: str
    button_color: str
    button_radius: int
    card_radius: int
    font_family: str
    heading_font: str
    footer_bg: str
    aesthetic_notes: str


THEME_CATALOG: dict[str, EmailTheme] = {
    "dark_luxe": EmailTheme(
        key="dark_luxe",
        label="Dark Luxe",
        is_dark=True,
        outer_bg="#09090b",
        content_bg="#18181b",
        surface_bg="#27272a",
        border_color="#3f3f46",
        accent="#f59e0b",
        accent_secondary="#fbbf24",
        heading_color="#fafafa",
        text_color="#d4d4d8",
        muted_color="#a1a1aa",
        button_bg="#f59e0b",
        button_color="#111827",
        button_radius=32,
        card_radius=16,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Inter, Arial, Helvetica, sans-serif",
        footer_bg="#111113",
        aesthetic_notes="Sleek obsidian dark mode with warm gold accents, high-contrast pill buttons, and charcoal bento feature cards.",
    ),
    "editorial": EmailTheme(
        key="editorial",
        label="Editorial Magazine",
        is_dark=False,
        outer_bg="#f6f1e9",
        content_bg="#ffffff",
        surface_bg="#faf6ef",
        border_color="#e7dfd1",
        accent="#9a3412",
        accent_secondary="#b45309",
        heading_color="#1c1917",
        text_color="#44403c",
        muted_color="#78716c",
        button_bg="#1c1917",
        button_color="#ffffff",
        button_radius=6,
        card_radius=10,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Georgia, 'Times New Roman', serif",
        footer_bg="#faf6ef",
        aesthetic_notes="Warm editorial print aesthetic with Georgia serif headlines, parchment outer canvas, terracotta accents, and refined spacing.",
    ),
    "bold_promo": EmailTheme(
        key="bold_promo",
        label="Bold Flash Sale",
        is_dark=False,
        outer_bg="#fff1f2",
        content_bg="#ffffff",
        surface_bg="#fff5f5",
        border_color="#fecdd3",
        accent="#e11d48",
        accent_secondary="#be123c",
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg="#e11d48",
        button_color="#ffffff",
        button_radius=10,
        card_radius=14,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Inter, Arial, Helvetica, sans-serif",
        footer_bg="#fff5f5",
        aesthetic_notes="High-energy e-commerce flash sale with bold crimson hero banner, prominent coupon callout, product cards, and punchy CTA.",
    ),
    "saas_modern": EmailTheme(
        key="saas_modern",
        label="SaaS Modern",
        is_dark=False,
        outer_bg="#eef2ff",
        content_bg="#ffffff",
        surface_bg="#f8fafc",
        border_color="#e2e8f0",
        accent="#4f46e5",
        accent_secondary="#0f172a",
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg="#4f46e5",
        button_color="#ffffff",
        button_radius=10,
        card_radius=16,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Inter, Arial, Helvetica, sans-serif",
        footer_bg="#f8fafc",
        aesthetic_notes="Crisp modern SaaS product design with soft indigo canvas, clean slate bento feature cards, and sharp typography.",
    ),
    "warm_organic": EmailTheme(
        key="warm_organic",
        label="Warm Organic",
        is_dark=False,
        outer_bg="#f4f1ea",
        content_bg="#fffdf9",
        surface_bg="#f3f7f4",
        border_color="#d6e2db",
        accent="#0d5c4d",
        accent_secondary="#d97706",
        heading_color="#132a23",
        text_color="#1f2937",
        muted_color="#6b7280",
        button_bg="#0d5c4d",
        button_color="#ffffff",
        button_radius=32,
        card_radius=14,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Georgia, 'Times New Roman', serif",
        footer_bg="#f4f1ea",
        aesthetic_notes="Inviting organic aesthetic with deep pine & amber accents, cream card surface, serif headlines, and rounded pill CTAs.",
    ),
    "vibrant_event": EmailTheme(
        key="vibrant_event",
        label="Vibrant Event",
        is_dark=False,
        outer_bg="#f5f3ff",
        content_bg="#ffffff",
        surface_bg="#faf5ff",
        border_color="#e9d5ff",
        accent="#7c3aed",
        accent_secondary="#ec4899",
        heading_color="#1e1b4b",
        text_color="#1f2937",
        muted_color="#6b7280",
        button_bg="#7c3aed",
        button_color="#ffffff",
        button_radius=32,
        card_radius=16,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="'Trebuchet MS', Helvetica, sans-serif",
        footer_bg="#faf5ff",
        aesthetic_notes="Energetic violet & magenta event/webinar design with bold hero header, 2-column agenda cards, and pill registration CTA.",
    ),
    "modern_colourful": EmailTheme(
        key="modern_colourful",
        label="Modern Colourful",
        is_dark=False,
        outer_bg="#eef2ff",
        content_bg="#ffffff",
        surface_bg="#f0f9ff",
        border_color="#bae6fd",
        accent="#0284c7",
        accent_secondary="#7c3aed",
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg="#0284c7",
        button_color="#ffffff",
        button_radius=32,
        card_radius=16,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Inter, Arial, Helvetica, sans-serif",
        footer_bg="#f8fafc",
        aesthetic_notes="Fresh, modern, colourful consumer aesthetic with vibrant ocean-sky hero banner, crisp soft-blue modular cards, and high-contrast pill CTA.",
    ),
    "minimal_exec": EmailTheme(
        key="minimal_exec",
        label="Minimal Executive",
        is_dark=False,
        outer_bg="#f9fafb",
        content_bg="#ffffff",
        surface_bg="#f8fafc",
        border_color="#e5e7eb",
        accent="#111827",
        accent_secondary="#374151",
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg="#111827",
        button_color="#ffffff",
        button_radius=8,
        card_radius=10,
        font_family="Inter, Arial, Helvetica, sans-serif",
        heading_font="Inter, Arial, Helvetica, sans-serif",
        footer_bg="#f8fafc",
        aesthetic_notes="Ultra-clean monochrome executive letter with generous whitespace, crisp dividers, and understated solid charcoal CTA.",
    ),
}

THEME_ROTATION_ORDER = (
    "saas_modern",
    "modern_colourful",
    "editorial",
    "dark_luxe",
    "bold_promo",
    "warm_organic",
    "vibrant_event",
    "minimal_exec",
)

SUPPORTED_STYLES = ("auto", "brand_exact", *THEME_CATALOG.keys())


def build_brand_exact_theme(brand: dict[str, Any]) -> EmailTheme:
    accent = brand.get("brandColor") or "#0d5c4d"
    font = brand.get("font") or "Inter, Arial, Helvetica, sans-serif"
    btn_text = best_text_on_bg(accent)
    return EmailTheme(
        key="brand_exact",
        label="My Brand",
        is_dark=False,
        outer_bg="#f4f5f7",
        content_bg="#ffffff",
        surface_bg="#f8fafc",
        border_color="#e2e8f0",
        accent=accent,
        accent_secondary=accent,
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg=accent,
        button_color=btn_text,
        button_radius=8,
        card_radius=12,
        font_family=font,
        heading_font=font,
        footer_bg="#f8fafc",
        aesthetic_notes=f"Workspace brand palette anchored to {accent} with clean modern card framing.",
    )


def build_professional_brand_theme(brand: dict[str, Any]) -> EmailTheme:
    """Clean neutral professional theme using the workspace's own brandColor for CTA/link accents."""
    accent = _valid_hex(brand.get("brandColor"), "#111827")
    font = brand.get("font") or "Inter, Arial, Helvetica, sans-serif"
    btn_text = best_text_on_bg(accent)
    return EmailTheme(
        key="brand_professional",
        label="Brand Clean",
        is_dark=False,
        outer_bg="#f4f5f7",
        content_bg="#ffffff",
        surface_bg="#f8fafc",
        border_color="#e2e8f0",
        accent=accent,
        accent_secondary=accent,
        heading_color="#0f172a",
        text_color="#1f2937",
        muted_color="#64748b",
        button_bg=accent,
        button_color=btn_text,
        button_radius=8,
        card_radius=12,
        font_family=font,
        heading_font=font,
        footer_bg="#f8fafc",
        aesthetic_notes=f"Clean professional single-column communication anchored to workspace accent {accent}.",
    )


_RESTYLE_PROMPT_RE = re.compile(
    r"\b("
    r"dark\s*mode|dark\s*theme|light\s*mode|light\s*theme|"
    r"restyle|redesign|new\s+theme|different\s+theme|"
    r"change\s+(?:the\s+)?(?:theme|palette|overall\s+style|color\s+scheme|colour\s+scheme)|"
    r"switch\s+(?:the\s+(?:email|html|template)\s+)?to\s+(?:dark|light|minimal|editorial|bold|warm|vibrant|saas|luxe)"
    r")\b",
    re.IGNORECASE,
)


def prompt_requests_restyle(prompt: str) -> bool:
    """Return True only when the user explicitly asks to restyle the overall email theme."""
    return bool(_RESTYLE_PROMPT_RE.search(prompt or ""))


def _valid_hex(value: Any, fallback: str) -> str:
    if isinstance(value, str):
        v = value.strip()
        if re.match(r"^#[0-9a-fA-F]{3,8}$", v):
            return v
    return fallback


def build_theme_from_global_style(
    current_global_style: dict[str, Any],
    *,
    fallback_theme: EmailTheme,
    existing_blocks: list[dict[str, Any]] | None = None,
) -> EmailTheme:
    """Anchor an EmailTheme to an existing email's globalStyle & callout styling during Refine."""
    content_bg = _valid_hex(current_global_style.get("contentBg"), fallback_theme.content_bg)
    outer_bg = _valid_hex(current_global_style.get("outerBg"), fallback_theme.outer_bg)
    content_rgb = _hex_to_rgb(content_bg)
    is_dark = _relative_luminance(content_rgb) < 0.36 if content_rgb else fallback_theme.is_dark

    # Detect existing callout / footer colors from current blocks if present
    detected_surface: str | None = None
    detected_border: str | None = None
    detected_footer_bg: str | None = None
    detected_muted: str | None = None
    for blk in existing_blocks or []:
        if not isinstance(blk, dict):
            continue
        btype = str(blk.get("type") or "").lower()
        if btype == "paragraph" and int(blk.get("borderWidth") or 0) >= 1:
            b_color = str(blk.get("borderColor") or "").strip()
            if b_color.lower() != "#f59e0b":  # skip amber security notice
                detected_surface = _valid_hex(blk.get("bg"), "") or detected_surface
                detected_border = _valid_hex(b_color, "") or detected_border
        elif btype == "footer":
            detected_footer_bg = _valid_hex(blk.get("bg"), "") or detected_footer_bg
            detected_muted = _valid_hex(blk.get("color"), "") or detected_muted

    default_surface = (
        fallback_theme.surface_bg
        if fallback_theme.is_dark == is_dark
        else ("#27272a" if is_dark else "#f8fafc")
    )
    default_border = (
        fallback_theme.border_color
        if fallback_theme.is_dark == is_dark
        else ("#3f3f46" if is_dark else "#e2e8f0")
    )
    default_footer_bg = (
        fallback_theme.footer_bg
        if fallback_theme.is_dark == is_dark
        else ("#111113" if is_dark else "#f8fafc")
    )
    default_muted = (
        fallback_theme.muted_color
        if fallback_theme.is_dark == is_dark
        else ("#a1a1aa" if is_dark else "#64748b")
    )

    accent = _valid_hex(
        current_global_style.get("linkColor") or current_global_style.get("buttonBg"),
        fallback_theme.accent,
    )
    button_bg = _valid_hex(current_global_style.get("buttonBg"), accent)
    button_color = _valid_hex(
        current_global_style.get("buttonColor"), best_text_on_bg(button_bg)
    )
    heading_color = _valid_hex(
        current_global_style.get("headingColor"),
        "#fafafa" if is_dark else "#0f172a",
    )
    text_color = _valid_hex(
        current_global_style.get("textColor"),
        "#d4d4d8" if is_dark else "#334155",
    )

    try:
        button_radius = int(current_global_style.get("buttonRadius", fallback_theme.button_radius))
    except (TypeError, ValueError):
        button_radius = fallback_theme.button_radius
    try:
        card_radius = int(current_global_style.get("cardRadius", fallback_theme.card_radius))
    except (TypeError, ValueError):
        card_radius = fallback_theme.card_radius

    font_family = str(current_global_style.get("fontFamily") or fallback_theme.font_family)
    heading_font = str(current_global_style.get("headingFont") or font_family)

    # Check if the existing palette matches a known catalog theme for crisp badge labeling
    matched_key = fallback_theme.key
    matched_label = "Current Style"
    if outer_bg.lower() == "#f4f5f7" and content_bg.lower() == "#ffffff":
        matched_key = "brand_professional"
        matched_label = "Brand Clean"
    else:
        for key, cat_theme in THEME_CATALOG.items():
            if (
                cat_theme.outer_bg.lower() == outer_bg.lower()
                and cat_theme.content_bg.lower() == content_bg.lower()
                and cat_theme.button_bg.lower() == button_bg.lower()
            ):
                matched_key = key
                matched_label = cat_theme.label
                break

    return EmailTheme(
        key=matched_key,
        label=matched_label,
        is_dark=is_dark,
        outer_bg=outer_bg,
        content_bg=content_bg,
        surface_bg=detected_surface or default_surface,
        border_color=detected_border or default_border,
        accent=accent,
        accent_secondary=accent,
        heading_color=heading_color,
        text_color=text_color,
        muted_color=detected_muted or default_muted,
        button_bg=button_bg,
        button_color=button_color,
        button_radius=max(0, min(40, button_radius)),
        card_radius=max(0, min(28, card_radius)),
        font_family=font_family,
        heading_font=heading_font,
        footer_bg=detected_footer_bg or default_footer_bg,
        aesthetic_notes="Preserve the existing email's visual palette, typography, and card styling verbatim.",
    )


def select_theme_for_prompt(
    *,
    prompt: str,
    tone: str,
    requested_style: str,
    brand: dict[str, Any],
    memory: EmailBuilderMemoryContext | None = None,
    avoid_theme: str | None = None,
    intent: EmailIntentPlan | None = None,
) -> EmailTheme:
    style = (requested_style or "auto").lower().strip()
    if style == "brand_exact":
        return build_brand_exact_theme(brand)
    if style in THEME_CATALOG:
        return THEME_CATALOG[style]

    lower = prompt.lower()
    candidates: list[str] = []

    # 1. Intent + Natural-Language Visual Preference theme selection FIRST!
    avoided_lower = (avoid_theme or "").lower().strip()
    if intent is not None:
        cat = intent.category
        sub = intent.sub_intent
        vis = getattr(intent, "visual_preference", "auto")

        # Honor explicit natural-language visual preferences cleanly
        if vis in ("colourful", "playful") and cat in ("marketing", "promotional", "event_invitation", "newsletter", "educational"):
            preferred_color = "vibrant_event" if cat == "event_invitation" else "modern_colourful"
            if preferred_color != avoided_lower:
                return THEME_CATALOG[preferred_color]
        elif vis == "dark" and cat in ("marketing", "promotional", "event_invitation"):
            if "dark_luxe" != avoided_lower:
                return THEME_CATALOG["dark_luxe"]
        elif vis == "elegant":
            if "editorial" != avoided_lower:
                return THEME_CATALOG["editorial"]
        elif vis == "minimal":
            if "minimal_exec" != avoided_lower:
                return THEME_CATALOG["minimal_exec"]

        is_professional_brand_intent = (
            (cat == "recruitment" and sub != "job_rejection")
            or cat in ("transactional", "notification", "professional_communication", "customer_support")
            or (cat == "event_invitation" and sub == "meeting_invitation")
        )
        if (
            is_professional_brand_intent
            and brand.get("brandColor")
            and avoided_lower != "brand_professional"
            and tone != "Minimal"
            and vis != "minimal"
        ):
            return build_professional_brand_theme(brand)

        if cat == "recruitment":
            candidates.extend(["minimal_exec", "saas_modern"])
        elif cat in ("transactional", "notification"):
            candidates.extend(["minimal_exec", "saas_modern"])
        elif cat in ("professional_communication", "customer_support"):
            candidates.extend(["minimal_exec", "saas_modern"])
        elif cat == "event_invitation":
            if sub == "meeting_invitation":
                candidates.extend(["minimal_exec", "saas_modern"])
            else:
                candidates.extend(["vibrant_event", "editorial", "saas_modern"])
        elif cat == "promotional":
            if re.search(r"\b(dark|luxury|luxe|vip|black friday|midnight)\b", lower):
                candidates.extend(["dark_luxe", "bold_promo"])
            else:
                candidates.extend(["bold_promo", "dark_luxe"])
        elif cat == "marketing":
            if sub == "product_launch":
                if re.search(r"\b(dark|luxury|luxe|vip|watch|gaming|stealth|titanium|premium)\b", lower):
                    candidates.extend(["dark_luxe", "saas_modern"])
                else:
                    candidates.extend(["saas_modern", "dark_luxe", "warm_organic"])
            elif sub == "welcome_email":
                candidates.extend(["warm_organic", "saas_modern", "editorial"])
            else:
                candidates.extend(["saas_modern", "warm_organic", "bold_promo"])
        elif cat in ("newsletter", "educational"):
            if re.search(r"\b(organic|wellness|coffee|food|craft|book|eco)\b", lower):
                candidates.extend(["warm_organic", "editorial"])
            else:
                candidates.extend(["editorial", "warm_organic", "saas_modern"])

    # 2. Keyword hints (ONLY when intent allows marketing/promo aesthetics or intent is absent)
    allow_flashy = intent is None or intent.category in ("marketing", "promotional", "newsletter", "educational")
    if allow_flashy:
        if re.search(r"\b(dark|luxury|luxe|vip|exclusive|black friday|midnight|watch|gaming|stealth|premium)\b", lower):
            if "dark_luxe" not in candidates:
                candidates.append("dark_luxe")
        if re.search(r"\b(flash sale|discount|% off|promo code|coupon|clearance|cyber monday)\b", lower):
            if "bold_promo" not in candidates:
                candidates.append("bold_promo")
        if re.search(r"\b(book|novel|author|magazine|editorial|story|digest|journal|newsletter)\b", lower):
            if "editorial" not in candidates:
                candidates.append("editorial")
        if re.search(r"\b(webinar|workshop|conference|summit|festival|concert)\b", lower):
            if "vibrant_event" not in candidates:
                candidates.append("vibrant_event")
        if re.search(r"\b(saas|software|app|feature|release|analytics|platform|dashboard|b2b|startup)\b", lower):
            if "saas_modern" not in candidates:
                candidates.append("saas_modern")
        if re.search(r"\b(organic|wellness|yoga|coffee|bakery|food|handmade|craft|eco|spa|tea)\b", lower):
            if "warm_organic" not in candidates:
                candidates.append("warm_organic")

    if re.search(r"\b(founder|executive|minimal|note|survey|feedback|apology|policy)\b", lower):
        if "minimal_exec" not in candidates:
            candidates.append("minimal_exec")

    # 3. Tone hints (never override non-promotional categories into bold_promo)
    if tone == "Urgent" and allow_flashy and "bold_promo" not in candidates:
        candidates.append("bold_promo")
    elif tone == "Minimal" and "minimal_exec" not in candidates:
        candidates.append("minimal_exec")
    elif tone == "Professional" and "saas_modern" not in candidates:
        candidates.append("saas_modern")

    # 4. Workspace memory preference boost (only compatible themes for non-promo emails)
    if memory and memory.preferred_themes:
        for pref in memory.preferred_themes:
            if pref not in THEME_CATALOG or pref in candidates:
                continue
            if not allow_flashy and pref in ("bold_promo", "dark_luxe", "vibrant_event"):
                continue
            candidates.append(pref)

    # 5. Deterministic rotation pool (restrained pool for professional/transactional intents)
    pool = (
        ("minimal_exec", "saas_modern", "editorial", "warm_organic")
        if not allow_flashy
        else THEME_ROTATION_ORDER
    )
    digest_idx = int(hashlib.sha256(lower.encode("utf-8")).hexdigest()[:8], 16) % len(pool)
    for offset in range(len(pool)):
        key = pool[(digest_idx + offset) % len(pool)]
        if key not in candidates:
            candidates.append(key)

    avoided = set()
    if avoid_theme:
        avoided.add(avoid_theme.lower().strip())
    if memory and memory.avoided_themes:
        avoided.add(memory.avoided_themes[0])

    for key in candidates:
        if key not in avoided and key in THEME_CATALOG:
            return THEME_CATALOG[key]

    return THEME_CATALOG[candidates[0]] if candidates else THEME_CATALOG["saas_modern"]


# ---------------------------------------------------------------------------
# WCAG Relative Luminance & Contrast Helpers
# ---------------------------------------------------------------------------


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int] | None:
    c = (hex_color or "").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        return None
    try:
        return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)
    except ValueError:
        return None


def _relative_luminance(rgb: tuple[int, int, int]) -> float:
    def _lin(ch: int) -> float:
        s = ch / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)


def contrast_ratio(fg_hex: str, bg_hex: str) -> float:
    fg_rgb = _hex_to_rgb(fg_hex)
    bg_rgb = _hex_to_rgb(bg_hex)
    if not fg_rgb or not bg_rgb:
        return 7.0
    l1 = _relative_luminance(fg_rgb)
    l2 = _relative_luminance(bg_rgb)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def best_text_on_bg(bg_hex: str) -> str:
    rgb = _hex_to_rgb(bg_hex)
    if not rgb:
        return "#111827"
    return "#ffffff" if _relative_luminance(rgb) < 0.36 else "#111827"


def ensure_readable_contrast(fg_hex: str, bg_hex: str, min_ratio: float = 4.5) -> str:
    if contrast_ratio(fg_hex, bg_hex) >= min_ratio:
        return fg_hex
    return best_text_on_bg(bg_hex)
