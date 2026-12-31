"""Email template storage plus rendering of builder blocks and merge tags.

Merge tags use `{{ name }}` syntax and are substituted with HTML-escaped values via a
regex — deliberately not a template engine, so user content can never execute code.
Inline rich text inside builder blocks is passed through a strict allowlist HTML
sanitizer so safe inline links/formatting work without introducing XSS.
"""

import html as html_lib
import re
import urllib.parse
from collections.abc import Mapping, Sequence
from html.parser import HTMLParser
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import NotFoundError
from app.models.template import EmailTemplate
from app.schemas.template import TemplateCreate, TemplateUpdate
from app.services.query import ilike, paginate

MERGE_TAG = re.compile(r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_.]*)\s*\}\}")
_COLOR = re.compile(r"^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$")
_FONT = re.compile(r"^[A-Za-z0-9 ,\-']{1,64}$")
_SAFE_URL = re.compile(r"^(https?://|mailto:|tel:|/|#|\{\{)", re.IGNORECASE)
_SAFE_CSS_VALUE = re.compile(r"^[#a-zA-Z0-9 ,.%()-]{1,80}$")

SAMPLE_VARIABLES: dict[str, str] = {
    "first_name": "Alex",
    "last_name": "Morgan",
    "name": "Alex Morgan",
    "email": "alex@example.com",
    "company_name": "ZozoMarket",
    "unsubscribe_url": "#unsubscribe",
    "preferences_url": "#preferences",
}

_TAG_ALIASES: dict[str, str] = {
    "firstname": "first_name",
    "first_name": "first_name",
    "fname": "first_name",
    "lastname": "last_name",
    "last_name": "last_name",
    "lname": "last_name",
    "fullname": "name",
    "full_name": "name",
    "name": "name",
    "email": "email",
    "emailaddress": "email",
    "email_address": "email",
    "companyname": "company_name",
    "company_name": "company_name",
    "unsubscribeurl": "unsubscribe_url",
    "unsubscribe_url": "unsubscribe_url",
    "preferencesurl": "preferences_url",
    "preferences_url": "preferences_url",
}

_ALLOWED_INLINE_TAGS = frozenset(
    {"a", "b", "strong", "i", "em", "u", "s", "span", "br", "p", "ul", "ol", "li"}
)
_VOID_INLINE_TAGS = frozenset({"br"})
_DROP_CONTENT_TAGS = frozenset({"script", "style", "iframe", "object", "embed", "noscript"})
_ALLOWED_CSS_PROPS = frozenset(
    {"color", "background-color", "font-weight", "font-style", "text-decoration"}
)

_COLUMN_WIDTHS: dict[str, list[int]] = {
    "50-50": [50, 50],
    "60-40": [60, 40],
    "40-60": [40, 60],
    "33-33-33": [33, 34, 33],
    "25-75": [25, 75],
    "75-25": [75, 25],
}

_SOCIAL_BRANDS: dict[str, tuple[str, str]] = {
    "instagram": ("#E1306C", "Instagram"),
    "facebook": ("#1877F2", "Facebook"),
    "x": ("#111827", "X"),
    "linkedin": ("#0A66C2", "LinkedIn"),
    "youtube": ("#FF0000", "YouTube"),
    "tiktok": ("#111827", "TikTok"),
    "pinterest": ("#E60023", "Pinterest"),
    "whatsapp": ("#25D366", "WhatsApp"),
    "telegram": ("#26A5E4", "Telegram"),
    "threads": ("#111827", "Threads"),
    "discord": ("#5865F2", "Discord"),
    "reddit": ("#FF4500", "Reddit"),
    "github": ("#181717", "GitHub"),
    "snapchat": ("#FFFC00", "Snapchat"),
    "vimeo": ("#1AB7EA", "Vimeo"),
    "spotify": ("#1DB954", "Spotify"),
    "medium": ("#111827", "Medium"),
    "rss": ("#FFA500", "RSS Feed"),
    "website": ("#4F46E5", "Website"),
    "email": ("#0D9488", "Email"),
}
_SOCIAL_THEMES = frozenset({"brand", "dark", "light", "white", "outline"})
_SOCIAL_SHAPES = frozenset({"circle", "rounded", "square", "plain"})


# --- Merge tags ----------------------------------------------------------------


def render_merge_tags(text: str, variables: Mapping[str, str], *, escape: bool = True) -> str:
    lower_vars = {str(k).lower(): str(v) for k, v in variables.items()}

    def _resolve(raw_key: str) -> str:
        if raw_key in variables:
            return str(variables[raw_key])
        stripped = raw_key.split(".", 1)[-1]
        if stripped in variables:
            return str(variables[stripped])
        lower = stripped.lower()
        if lower in lower_vars:
            return lower_vars[lower]
        canonical = _TAG_ALIASES.get(lower)
        if canonical:
            if canonical in variables:
                return str(variables[canonical])
            if canonical in lower_vars:
                return lower_vars[canonical]
        return ""

    def _sub(match: re.Match[str]) -> str:
        value = _resolve(match.group(1))
        return html_lib.escape(value, quote=True) if escape else value

    return MERGE_TAG.sub(_sub, text)


def contact_variables(name: str, email: str, extra: Mapping[str, Any] | None = None) -> dict:
    normalized_extra: dict[str, str] = {}
    extra_lower: dict[str, str] = {}
    for key, value in (extra or {}).items():
        if isinstance(value, str | int | float) and not isinstance(value, bool):
            s_val = str(value).strip()
            if s_val:
                normalized_extra[str(key)] = s_val
                extra_lower[str(key).lower().replace("-", "_")] = s_val

    clean_name = (name or "").strip()
    parsed_first, _, parsed_last = clean_name.partition(" ")

    extra_first = (
        extra_lower.get("first_name")
        or extra_lower.get("firstname")
        or extra_lower.get("fname")
        or ""
    )
    extra_last = (
        extra_lower.get("last_name")
        or extra_lower.get("lastname")
        or extra_lower.get("lname")
        or ""
    )
    extra_full = (
        extra_lower.get("full_name") or extra_lower.get("fullname") or extra_lower.get("name") or ""
    )

    first = parsed_first or extra_first
    last = parsed_last.strip() or extra_last
    full_name = clean_name or extra_full or f"{first} {last}".strip()

    variables: dict[str, str] = {
        "first_name": first or "there",
        "last_name": last,
        "name": full_name or email,
        "email": email,
    }
    for key, value in normalized_extra.items():
        variables.setdefault(key, value)
    return variables


def html_to_text(markup: str) -> str:
    text = re.sub(r"(?is)<(script|style|head).*?</\1>", "", markup)
    text = re.sub(r"(?i)<br\s*/?>|</(p|div|h[1-6]|tr|li)>", "\n", text)
    text = re.sub(r"(?s)<[^>]+>", "", text)
    text = html_lib.unescape(text)
    text = re.sub(r"[ \t]+", " ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


# --- Safe HTML sanitization ----------------------------------------------------


def _sanitize_css_style(raw: str) -> str:
    kept: list[str] = []
    for decl in raw.split(";"):
        if ":" not in decl:
            continue
        prop, val = decl.split(":", 1)
        prop_clean = prop.strip().lower()
        val_clean = val.strip()
        lowered = val_clean.lower()
        if (
            prop_clean in _ALLOWED_CSS_PROPS
            and _SAFE_CSS_VALUE.match(val_clean)
            and "url(" not in lowered
            and "expression" not in lowered
        ):
            kept.append(f"{prop_clean}:{val_clean}")
    return ";".join(kept)


class _RichTextSanitizer(HTMLParser):
    """Strict allowlist HTML serializer for safe inline formatting and links."""

    def __init__(self, *, link_color: str = "#4f46e5") -> None:
        super().__init__(convert_charrefs=True)
        self.link_color = link_color
        self.parts: list[str] = []
        self.open_tags: list[str] = []
        self.drop_depth = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        if tag_l in _DROP_CONTENT_TAGS:
            self.drop_depth += 1
            return
        if self.drop_depth > 0 or tag_l not in _ALLOWED_INLINE_TAGS:
            return
        attr_map = {k.lower(): v or "" for k, v in attrs}
        rendered_attrs: list[str] = []
        if tag_l == "a":
            href = _url(attr_map.get("href"))
            rendered_attrs.append(f'href="{href}"')
            target = attr_map.get("target")
            if target in ("_blank", "_self"):
                rendered_attrs.append(f'target="{target}"')
                if target == "_blank":
                    rendered_attrs.append('rel="noopener noreferrer"')
            title = attr_map.get("title", "").strip()
            if title:
                rendered_attrs.append(f'title="{html_lib.escape(title[:200], quote=True)}"')
            style = _sanitize_css_style(attr_map.get("style", ""))
            if "color:" not in style.lower():
                style = (f"color:{self.link_color};" + style).strip(";")
            if "text-decoration:" not in style.lower():
                style = (f"{style};text-decoration:underline").strip(";")
            rendered_attrs.append(f'style="{html_lib.escape(style, quote=True)}"')
        elif "style" in attr_map:
            style = _sanitize_css_style(attr_map["style"])
            if style:
                rendered_attrs.append(f'style="{html_lib.escape(style, quote=True)}"')

        attr_str = (" " + " ".join(rendered_attrs)) if rendered_attrs else ""
        if tag_l in _VOID_INLINE_TAGS:
            self.parts.append(f"<{tag_l}>")
        else:
            self.open_tags.append(tag_l)
            self.parts.append(f"<{tag_l}{attr_str}>")

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        if tag_l in _VOID_INLINE_TAGS and self.drop_depth == 0:
            self.parts.append("<br>")

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l in _DROP_CONTENT_TAGS:
            if self.drop_depth > 0:
                self.drop_depth -= 1
            return
        if self.drop_depth > 0 or tag_l not in _ALLOWED_INLINE_TAGS or tag_l in _VOID_INLINE_TAGS:
            return
        if tag_l in self.open_tags:
            while self.open_tags:
                top = self.open_tags.pop()
                self.parts.append(f"</{top}>")
                if top == tag_l:
                    break

    def handle_data(self, data: str) -> None:
        if self.drop_depth > 0 or not data:
            return
        escaped = html_lib.escape(data, quote=False).replace("\r\n", "\n").replace("\n", "<br>")
        self.parts.append(escaped)

    def sanitize(self, value: str) -> str:
        self.feed(value)
        self.close()
        while self.open_tags:
            self.parts.append(f"</{self.open_tags.pop()}>")
        return "".join(self.parts)


def sanitize_rich_html(value: Any, *, link_color: str = "#4f46e5") -> str:
    raw = str(value or "")
    if not raw:
        return ""
    return _RichTextSanitizer(link_color=link_color).sanitize(raw)


# --- Builder blocks → HTML ---------------------------------------------------------


def _get(mapping: Mapping[str, Any], snake: str, camel: str, default: Any = None) -> Any:
    if snake in mapping and mapping[snake] is not None:
        return mapping[snake]
    if camel in mapping and mapping[camel] is not None:
        return mapping[camel]
    return default


def _color(value: Any, default: str) -> str:
    value = str(value or "").strip()
    return value if _COLOR.match(value) else default


def _font(value: Any, default: str = "Arial,Helvetica,sans-serif") -> str:
    value = str(value or "").strip()
    return value if _FONT.match(value) else default


def _url(value: Any) -> str:
    value = str(value or "").strip()
    return html_lib.escape(value, quote=True) if value and _SAFE_URL.match(value) else "#"


def _text(value: Any) -> str:
    return html_lib.escape(str(value or "")).replace("\n", "<br>")


def _px(value: Any, default: int, low: int, high: int) -> int:
    try:
        number = int(value)
    except (TypeError, ValueError):
        return default
    return max(low, min(number, high))


def _resolve_global_style(
    global_style: Mapping[str, Any] | None, workspace: Any = None
) -> dict[str, Any]:
    raw = dict(global_style or {})
    ws_font = getattr(workspace, "font", None) if workspace else None
    ws_color = getattr(workspace, "brand_color", None) if workspace else None
    link_color = _color(_get(raw, "link_color", "linkColor") or ws_color, "#4f46e5")
    text_color = _color(_get(raw, "text_color", "textColor"), "#1f2937")
    font_family = _font(_get(raw, "font_family", "fontFamily") or ws_font)
    raw_lh = _get(raw, "line_height", "lineHeight")
    try:
        line_height = max(1.0, min(float(raw_lh), 2.5)) if raw_lh is not None else 1.5
    except (TypeError, ValueError):
        line_height = 1.5
    raw_heading_color = _get(raw, "heading_color", "headingColor")
    raw_heading_font = _get(raw, "heading_font", "headingFont")
    raw_btn_bg = _get(raw, "button_bg", "buttonBg")
    return {
        "outer_bg": _color(_get(raw, "outer_bg", "outerBg"), "#f3f4f6"),
        "content_bg": _color(_get(raw, "content_bg", "contentBg"), "#ffffff"),
        "content_width": _px(_get(raw, "content_width", "contentWidth"), 600, 420, 760),
        "font_family": font_family,
        "font_size": _px(_get(raw, "font_size", "fontSize"), 15, 10, 28),
        "line_height": line_height,
        "text_color": text_color,
        "heading_color": _color(raw_heading_color, text_color) if raw_heading_color else text_color,
        "heading_font": _font(raw_heading_font) if raw_heading_font else font_family,
        "link_color": link_color,
        "link_underline": bool(_get(raw, "link_underline", "linkUnderline", True)),
        "button_bg": _color(raw_btn_bg, link_color) if raw_btn_bg else link_color,
        "button_color": _color(_get(raw, "button_color", "buttonColor"), "#ffffff"),
        "button_radius": _px(_get(raw, "button_radius", "buttonRadius"), 6, 0, 40),
        "content_padding": _px(_get(raw, "content_padding", "contentPadding"), 0, 0, 64),
        "card_radius": _px(_get(raw, "card_radius", "cardRadius"), 8, 0, 32),
    }


def _padding_css(block: Mapping[str, Any], fallback: int) -> str:
    pt = _get(block, "padding_top", "paddingTop")
    pr = _get(block, "padding_right", "paddingRight")
    pb = _get(block, "padding_bottom", "paddingBottom")
    pl = _get(block, "padding_left", "paddingLeft")
    if pt is None and pr is None and pb is None and pl is None:
        return f"{fallback}px"
    t = _px(pt, fallback, 0, 200)
    r = _px(pr, fallback, 0, 200)
    b = _px(pb, fallback, 0, 200)
    left = _px(pl, fallback, 0, 200)
    return f"{t}px {r}px {b}px {left}px"


def _container_border_css(block: Mapping[str, Any]) -> str:
    bw = _px(_get(block, "border_width", "borderWidth"), 0, 0, 12)
    bstyle = str(_get(block, "border_style", "borderStyle", "solid") or "solid")
    if bstyle not in ("solid", "dashed", "dotted"):
        bstyle = "solid"
    bc = _color(_get(block, "border_color", "borderColor"), "#e5e7eb")
    br = _px(_get(block, "border_radius", "borderRadius"), 0, 0, 64)
    parts: list[str] = []
    if bw > 0:
        parts.append(f"border:{bw}px {bstyle} {bc};")
    if br > 0:
        parts.append(f"border-radius:{br}px;")
    return "".join(parts)


def _button_href(block: Mapping[str, Any]) -> str:
    action_type = _get(block, "action_type", "actionType", "url")
    if action_type == "email":
        to = str(_get(block, "mailto_email", "mailtoEmail", "") or "").strip()
        if not to:
            return "#"
        params: dict[str, str] = {}
        subj = str(_get(block, "mailto_subject", "mailtoSubject", "") or "").strip()
        body = str(_get(block, "mailto_body", "mailtoBody", "") or "").strip()
        if subj:
            params["subject"] = subj
        if body:
            params["body"] = body
        qs = f"?{urllib.parse.urlencode(params)}" if params else ""
        return html_lib.escape(f"mailto:{to}{qs}", quote=True)
    if action_type == "phone":
        phone = re.sub(r"[^0-9+\-().]", "", str(_get(block, "phone_number", "phoneNumber", "") or ""))
        return html_lib.escape(f"tel:{phone}", quote=True) if phone else "#"
    return _url(block.get("link"))


def _social_html(block: Mapping[str, Any], align: str, padding: int, bg: str, family: str) -> str:
    items = _get(block, "social_items", "socialItems")
    if not items:
        return (
            f'<tr><td style="padding:{padding}px;text-align:{align};background-color:{bg};'
            f'font-family:{family};font-size:14px;color:{_color(block.get("color"), "#4b5563")};">'
            f'{_text(block.get("text"))}</td></tr>'
        )
    raw_theme = str(_get(block, "social_theme", "socialTheme", "brand") or "brand").lower()
    raw_shape = str(_get(block, "social_shape", "socialShape", "circle") or "circle").lower()
    theme = raw_theme if raw_theme in _SOCIAL_THEMES else "brand"
    shape = raw_shape if raw_shape in _SOCIAL_SHAPES else "circle"
    size = _px(_get(block, "social_size", "socialSize"), 32, 16, 56)
    gap = _px(_get(block, "social_gap", "socialGap"), 10, 2, 32)
    base_url = settings.PUBLIC_BASE_URL.rstrip("/")

    cells: list[str] = []
    for item in items:
        if not isinstance(item, Mapping):
            continue
        raw_platform = str(item.get("platform") or "website").lower()
        platform = raw_platform if raw_platform in _SOCIAL_BRANDS else "website"
        _, default_label = _SOCIAL_BRANDS[platform]
        raw_url = str(item.get("url") or "").strip()
        if (
            platform == "email"
            and raw_url
            and "@" in raw_url
            and not raw_url.lower().startswith(("mailto:", "http://", "https://"))
        ):
            raw_url = f"mailto:{raw_url}"
        href = _url(raw_url or "#")
        label = html_lib.escape(str(item.get("label") or default_label), quote=True)
        icon_url = html_lib.escape(
            f"{base_url}/static/social-icons/{theme}-{shape}/{platform}.png",
            quote=True,
        )
        cells.append(
            f'<td valign="middle" style="padding:0 {gap // 2}px;">'
            f'<a href="{href}" title="{label}" target="_blank" rel="noopener noreferrer" '
            f'style="display:inline-block;text-decoration:none;border:0;">'
            f'<img src="{icon_url}" alt="{label}" width="{size}" height="{size}" border="0" '
            f'style="display:block;width:{size}px;height:{size}px;border:0;outline:none;'
            f'text-decoration:none;">'
            f"</a></td>"
        )
    table_align = "center" if align == "center" else align
    return (
        f'<tr><td style="padding:{padding}px;text-align:{align};background-color:{bg};">'
        f'<table role="presentation" align="{table_align}" cellpadding="0" cellspacing="0" '
        f'style="margin:{("0 auto" if align == "center" else ("0 0 0 auto" if align == "right" else "0"))};">'
        f"<tr>{''.join(cells)}</tr></table></td></tr>"
    )


def _is_dark_hex(value: str) -> bool:
    raw = str(value or "").strip().lstrip("#")
    if len(raw) == 3:
        raw = "".join(ch * 2 for ch in raw)
    if len(raw) != 6:
        return False
    try:
        r, g, b = int(raw[0:2], 16), int(raw[2:4], 16), int(raw[4:6], 16)
    except ValueError:
        return False
    luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
    return luminance < 0.45


def _product_html(
    block: Mapping[str, Any],
    *,
    align: str,
    padding: int,
    pad_css: str | None = None,
    bg: str,
    color: str,
    size: int,
    family: str,
    link_color: str,
) -> str:
    meta = _get(block, "product_meta", "productMeta")
    src = _url(block.get("image"))
    width = _px(block.get("width"), 140, 40, 600)
    cell_pad = pad_css or f"{padding}px"
    if not isinstance(meta, Mapping):
        text = _text(block.get("text"))
        return (
            f'<tr><td style="padding:{cell_pad};text-align:left;color:{color};background-color:{bg};'
            f'font-size:{size}px;font-family:{family};line-height:1.5;">'
            f'<table role="presentation" cellpadding="0" cellspacing="0"><tr>'
            f'<td style="padding-right:16px;"><img src="{src}" alt="" width="{width}" '
            f'style="display:block;width:{width}px;max-width:100%;height:auto;border-radius:6px;"></td>'
            f'<td style="font-weight:bold;">{text}</td></tr></table></td></tr>'
        )

    title = html_lib.escape(str(meta.get("title") or "Featured product"))
    desc = sanitize_rich_html(meta.get("description") or "", link_color=link_color)
    price = html_lib.escape(str(meta.get("price") or ""))
    compare_at = html_lib.escape(str(_get(meta, "compare_at_price", "compareAtPrice", "") or ""))
    badge = html_lib.escape(str(meta.get("badge") or ""))
    cta_label = html_lib.escape(str(_get(meta, "cta_label", "ctaLabel", "Shop now") or "Shop now"))
    cta_url = _url(_get(meta, "cta_url", "ctaUrl", "#"))
    layout = meta.get("layout") if meta.get("layout") in ("horizontal", "vertical") else "horizontal"
    border_color = _color(_get(meta, "border_color", "borderColor"), "#e5e7eb")
    btn_color = _color(_get(meta, "button_color", "buttonColor"), link_color)
    btn_text = _color(_get(meta, "button_text_color", "buttonTextColor"), "#ffffff")
    dark_surface = _is_dark_hex(bg)
    desc_color = "#d1d5db" if dark_surface else "#4b5563"
    compare_color = "#9ca3af"

    badge_html = (
        f'<span style="display:inline-block;padding:3px 9px;margin-bottom:8px;border-radius:999px;'
        f'background-color:{btn_color};color:{btn_text};font-size:10px;font-weight:700;'
        f'letter-spacing:0.06em;text-transform:uppercase;">'
        f"{badge}</span><br>"
        if badge
        else ""
    )
    price_html = ""
    if price or compare_at:
        old = (
            f'<span style="color:{compare_color};text-decoration:line-through;font-weight:400;margin-left:8px;'
            f'font-size:13px;">{compare_at}</span>'
            if compare_at
            else ""
        )
        price_html = f'<div style="margin:6px 0 12px;font-size:16px;font-weight:700;color:{color};">{price}{old}</div>'

    cta_html = (
        f'<a href="{cta_url}" target="_blank" rel="noopener noreferrer" '
        f'style="display:inline-block;padding:9px 18px;border-radius:6px;'
        f'background-color:{btn_color};color:{btn_text};font-size:13px;font-weight:700;'
        f'text-decoration:none;font-family:{family};">{cta_label}</a>'
        if cta_label
        else ""
    )
    info_html = (
        f"{badge_html}"
        f'<div style="font-size:{max(15, size)}px;font-weight:700;color:{color};margin-bottom:4px;">{title}</div>'
        + (f'<div style="font-size:14px;color:{desc_color};line-height:1.5;margin-bottom:6px;">{desc}</div>' if desc else "")
        + price_html
        + cta_html
    )
    img_html = (
        f'<img src="{src}" alt="{title}" width="{width}" '
        f'style="display:block;width:{width}px;max-width:100%;height:auto;border-radius:6px;border:0;">'
        if block.get("image")
        else ""
    )
    card_bg_css = f"background-color:{bg};" if bg and bg != "transparent" else ""
    if layout == "vertical":
        inner = (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            f'style="{card_bg_css}border:1px solid {border_color};border-radius:8px;overflow:hidden;">'
            + (f'<tr><td style="padding:16px 16px 0;text-align:{align};">{img_html}</td></tr>' if img_html else "")
            + f'<tr><td style="padding:16px;text-align:{align};font-family:{family};">{info_html}</td></tr></table>'
        )
    else:
        inner = (
            f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            f'style="{card_bg_css}border:1px solid {border_color};border-radius:8px;overflow:hidden;"><tr>'
            + (
                f'<td class="zm-col-stack" width="38%" valign="top" style="padding:16px;">{img_html}</td>'
                if img_html
                else ""
            )
            + f'<td class="zm-col-stack" valign="top" style="padding:16px;text-align:left;font-family:{family};">{info_html}</td>'
            "</tr></table>"
        )
    return f'<tr><td style="padding:{cell_pad};background-color:{bg};">{inner}</td></tr>'


def _banner_html(
    block: Mapping[str, Any],
    *,
    align: str,
    padding: int,
    pad_css: str | None = None,
    bg: str,
    color: str,
    size: int,
    family: str,
    link_color: str,
) -> str:
    meta = _get(block, "banner_meta", "bannerMeta")
    cell_pad = pad_css or f"{padding}px"
    if not isinstance(meta, Mapping):
        text = sanitize_rich_html(block.get("text"), link_color=link_color)
        return (
            f'<tr><td style="padding:{cell_pad};text-align:{align};color:{color};'
            f'background-color:{bg};font-size:{size}px;font-family:{family};'
            f'line-height:1.5;font-weight:bold;">{text}</td></tr>'
        )
    eyebrow = html_lib.escape(str(meta.get("eyebrow") or ""))
    headline = html_lib.escape(str(meta.get("headline") or ""))
    subtext = sanitize_rich_html(meta.get("subtext") or "", link_color=link_color)
    coupon = html_lib.escape(str(_get(meta, "coupon_code", "couponCode", "") or ""))
    show_coupon = bool(_get(meta, "show_coupon", "showCoupon", True))
    cta_label = html_lib.escape(str(_get(meta, "cta_label", "ctaLabel", "") or ""))
    cta_url = _url(_get(meta, "cta_url", "ctaUrl", "#"))
    accent = _color(_get(meta, "accent_color", "accentColor"), bg if bg != "#ffffff" else "#4f46e5")
    cta_color = _color(_get(meta, "cta_color", "ctaColor"), "#ffffff")
    raw_br = _get(block, "border_radius", "borderRadius")
    banner_radius = _px(raw_br, 8, 0, 64) if raw_br is not None else 8
    inner_py = _px(_get(block, "padding_y", "paddingY"), 28, 12, 56)
    inner_px = _px(_get(block, "padding_x", "paddingX"), 28, 12, 64)

    eyebrow_html = (
        f'<div style="font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;'
        f'color:{color};opacity:0.9;margin-bottom:8px;">{eyebrow}</div>'
        if eyebrow
        else ""
    )
    headline_html = (
        f'<div style="font-size:{max(22, size)}px;font-weight:700;color:{color};line-height:1.2;'
        f'margin-bottom:10px;">{headline}</div>'
        if headline
        else ""
    )
    sub_html = (
        f'<div style="font-size:14px;color:{color};opacity:0.95;line-height:1.55;margin-bottom:16px;">'
        f"{subtext}</div>"
        if subtext
        else ""
    )
    coupon_html = (
        f'<div style="display:inline-block;padding:7px 14px;margin:0 8px 8px 0;'
        f'border:1px dashed {cta_color};border-radius:6px;font-family:\'Courier New\',Courier,monospace;font-size:13px;'
        f'font-weight:700;color:{cta_color};letter-spacing:0.08em;">CODE: {coupon}</div>'
        if (show_coupon and coupon)
        else ""
    )
    btn_html = (
        f'<a href="{cta_url}" target="_blank" rel="noopener noreferrer" '
        f'style="display:inline-block;padding:11px 22px;border-radius:6px;'
        f'background-color:{cta_color};color:{accent};font-size:14px;font-weight:700;'
        f'text-decoration:none;font-family:{family};">{cta_label}</a>'
        if cta_label
        else ""
    )
    actions_html = f'<div style="text-align:{align};">{coupon_html}{btn_html}</div>' if (coupon_html or btn_html) else ""
    radius_css = f"border-radius:{banner_radius}px;" if banner_radius > 0 else ""
    return (
        f'<tr><td style="padding:{cell_pad};background-color:{bg};text-align:{align};'
        f'font-family:{family};">'
        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="background-color:{accent};{radius_css}">'
        f'<tr><td style="padding:{inner_py}px {inner_px}px;text-align:{align};color:{color};font-family:{family};">'
        f"{eyebrow_html}{headline_html}{sub_html}{actions_html}"
        "</td></tr></table></td></tr>"
    )


def _block_html(
    block: Mapping[str, Any],
    *,
    gstyle: Mapping[str, Any] | None = None,
    css_rules: list[str] | None = None,
    in_column: bool = False,
) -> str:
    style = gstyle or _resolve_global_style(None)
    kind = block.get("type")
    align = block.get("align") if block.get("align") in ("left", "center", "right") else "center"
    size = max(8, min(int(block.get("size") or style.get("font_size") or 15), 96))
    padding = max(
        0, min(int(block.get("padding") if block.get("padding") is not None else 16), 200)
    )
    pad_css = _padding_css(block, padding)
    bg_transparent = bool(_get(block, "bg_transparent", "bgTransparent", False))
    color = _color(
        block.get("color"),
        str(style["heading_color"] if kind == "heading" else style["text_color"]),
    )
    bg = "transparent" if bg_transparent else _color(block.get("bg"), str(style["content_bg"]))
    raw_text = str(block.get("text") or "")
    text = _text(raw_text)
    link_color = str(style["link_color"])
    family = _font(
        block.get("font")
        or (style["heading_font"] if kind == "heading" else style["font_family"])
    )
    raw_lh = _get(block, "line_height", "lineHeight")
    try:
        lh = max(1.0, min(float(raw_lh), 2.5)) if raw_lh is not None else float(style.get("line_height", 1.5))
    except (TypeError, ValueError):
        lh = float(style.get("line_height", 1.5))
    raw_ls = _get(block, "letter_spacing", "letterSpacing")
    ls_css = ""
    if raw_ls is not None:
        try:
            ls_val = max(-2.0, min(float(raw_ls), 10.0))
            if ls_val != 0:
                ls_css = f"letter-spacing:{ls_val}px;"
        except (TypeError, ValueError):
            pass
    fw_raw = _get(block, "font_weight", "fontWeight")
    fw_css = f"font-weight:{fw_raw};" if str(fw_raw or "") in ("400", "500", "600", "700") and kind not in ("button",) else ""
    border_css_block = _container_border_css(block) if kind not in ("button", "spacer") else ""
    cell = (
        f"padding:{pad_css};text-align:{align};color:{color};background-color:{bg};"
        f"font-size:{size}px;font-family:{family};line-height:{lh};{ls_css}{fw_css}{border_css_block}"
    )

    if kind == "spacer":
        spacer_bg = f"background-color:{bg};" if bg and bg != "transparent" else ""
        return f'<tr><td style="height:{padding}px;line-height:{padding}px;{spacer_bg}">&nbsp;</td></tr>'
    if kind == "image":
        src = _url(block.get("image"))
        width = _px(block.get("width"), 600, 40, 760)
        img_radius = _px(_get(block, "image_radius", "imageRadius"), 4, 0, 64)
        img_tag = (
            f'<img src="{src}" alt="{text}" width="{width}" '
            f'style="display:inline-block;width:{width}px;max-width:100%;height:auto;border:0;border-radius:{img_radius}px;">'
        )
        img_link = str(block.get("link") or "").strip()
        if img_link:
            img_tag = f'<a href="{_url(img_link)}" target="_blank" rel="noopener noreferrer">{img_tag}</a>'
        return (
            f'<tr><td style="padding:{pad_css};text-align:{align};background-color:{bg};{border_css_block}">'
            f"{img_tag}</td></tr>"
        )
    if kind == "logo" and block.get("image"):
        src = _url(block.get("image"))
        width = _px(block.get("width"), 160, 40, 320)
        return (
            f'<tr><td style="{cell}"><img src="{src}" alt="{text}" '
            f'style="display:inline-block;max-width:{width}px;max-height:56px;width:auto;height:auto;border:0;">'
            "</td></tr>"
        )
    if kind == "button":
        bw = _px(_get(block, "border_width", "borderWidth"), 0, 0, 12)
        raw_btn_bg = _color(block.get("bg"), "") if block.get("bg") else ""
        if (bw > 0 and raw_btn_bg) or (
            raw_btn_bg and raw_btn_bg.lower() not in {"#fff", "#ffffff", "transparent"}
        ):
            btn_bg = raw_btn_bg
        else:
            btn_bg = str(style.get("button_bg") or link_color)
        href = _button_href(block)
        target = _get(block, "target", "target", "_blank")
        target_attr = (
            ' target="_blank" rel="noopener noreferrer"'
            if target == "_blank" and _get(block, "action_type", "actionType", "url") == "url"
            else ""
        )
        radius = _px(_get(block, "border_radius", "borderRadius"), int(style.get("button_radius", 6)), 0, 64)
        px = _px(_get(block, "padding_x", "paddingX"), 22, 4, 80)
        py = _px(_get(block, "padding_y", "paddingY"), 12, 2, 48)
        bc = _color(_get(block, "border_color", "borderColor"), btn_bg)
        border_css = f"border:{bw}px solid {bc};" if bw > 0 else "border:0;"
        full_width = bool(_get(block, "full_width", "fullWidth", False))
        display_css = "display:block;width:100%;box-sizing:border-box;text-align:center;" if full_width else "display:inline-block;"
        fw = str(_get(block, "font_weight", "fontWeight", "700") or "700")
        if fw not in ("400", "500", "600", "700"):
            fw = "700"

        raw_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(block.get("id") or "btn")) or "btn"
        btn_cls = f"zm-btn-{raw_id}"
        hover_bg = _get(block, "hover_bg", "hoverBg")
        hover_color = _get(block, "hover_color", "hoverColor")
        if css_rules is not None and (hover_bg or hover_color):
            decls = []
            if hover_bg:
                decls.append(f"background-color:{_color(hover_bg, btn_bg)} !important")
            if hover_color:
                decls.append(f"color:{_color(hover_color, color)} !important")
            css_rules.append(f".{btn_cls}:hover {{ {';'.join(decls)}; }}")

        outer_bg = "transparent" if bg_transparent else style["content_bg"]
        return (
            f'<tr><td style="padding:{pad_css};text-align:{align};background-color:{outer_bg};'
            f'font-family:{family};">'
            f'<a class="{btn_cls}" href="{href}"{target_attr} '
            f'style="{display_css}padding:{py}px {px}px;border-radius:{radius}px;{border_css}'
            f"background-color:{btn_bg};color:{color};font-weight:{fw};text-decoration:none;"
            f'font-family:{family};font-size:{size}px;">{text}</a></td></tr>'
        )
    if kind == "divider":
        d_style = str(_get(block, "divider_style", "dividerStyle", "solid") or "solid")
        if d_style not in ("solid", "dashed", "dotted"):
            d_style = "solid"
        d_thick = _px(_get(block, "divider_thickness", "dividerThickness"), 1, 1, 10)
        d_width = _px(_get(block, "divider_width", "dividerWidth"), 100, 10, 100)
        hr_margin = "0 auto" if align == "center" else ("0 0 0 auto" if align == "right" else "0")
        return (
            f'<tr><td style="{cell}"><hr style="border:0;border-top:{d_thick}px {d_style} {color};'
            f'width:{d_width}%;margin:{hr_margin};"></td></tr>'
        )
    if kind == "columns":
        nested_cols = block.get("columns")
        col_styles = _get(block, "column_styles", "columnStyles") or []
        gap = _px(_get(block, "column_gap", "columnGap"), 16, 0, 48)
        stack = bool(_get(block, "stack_on_mobile", "stackOnMobile", True))
        col_cls = ' class="zm-col-stack"' if stack else ""
        if isinstance(nested_cols, list) and len(nested_cols) > 0:
            layout_key = str(_get(block, "column_layout", "columnLayout") or "50-50")
            default_widths = [100 // len(nested_cols)] * len(nested_cols)
            widths = _COLUMN_WIDTHS.get(layout_key, default_widths)
            if len(widths) != len(nested_cols):
                widths = default_widths
            tds: list[str] = []
            for idx, col_blocks in enumerate(nested_cols):
                col_w = widths[idx]
                pad_left = 0 if idx == 0 else gap // 2
                pad_right = 0 if idx == len(nested_cols) - 1 else gap // 2
                cstyle = col_styles[idx] if isinstance(col_styles, list) and idx < len(col_styles) and isinstance(col_styles[idx], Mapping) else {}
                valign = str(_get(cstyle, "vertical_align", "verticalAlign", "top") or "top")
                if valign not in ("top", "middle", "bottom"):
                    valign = "top"
                c_trans = bool(_get(cstyle, "bg_transparent", "bgTransparent", False))
                c_bg_raw = _get(cstyle, "bg", "bg")
                c_bg_css = "background-color:transparent;" if c_trans else (f"background-color:{_color(c_bg_raw, 'transparent')};" if c_bg_raw else "")
                c_pad = _px(_get(cstyle, "padding", "padding"), 0, 0, 64)
                c_pad_css = f"padding:{c_pad}px;" if c_pad > 0 else ""
                c_border_css = _container_border_css(cstyle)
                inner_td_style = f"{c_bg_css}{c_pad_css}{c_border_css}"
                child_rows = "".join(
                    _block_html(child, gstyle=style, css_rules=css_rules, in_column=True)
                    for child in (col_blocks if isinstance(col_blocks, list) else [])
                )
                if not child_rows:
                    child_rows = '<tr><td style="padding:12px;">&nbsp;</td></tr>'
                inner_table = f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">{child_rows}</table>'
                if inner_td_style:
                    inner_table = (
                        f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
                        f'<tr><td style="{inner_td_style}">{inner_table}</td></tr></table>'
                    )
                tds.append(
                    f'<td{col_cls} width="{col_w}%" valign="{valign}" '
                    f'style="width:{col_w}%;vertical-align:{valign};padding:0 {pad_right}px 0 {pad_left}px;">'
                    f"{inner_table}"
                    "</td>"
                )
            return (
                f'<tr><td style="padding:{pad_css};background-color:{bg};{border_css_block}">'
                f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
                f"<tr>{''.join(tds)}</tr></table></td></tr>"
            )
        # Legacy pipe-separated two-column fallback
        left, _, right = raw_text.partition("|")
        col_style = f"width:50%;vertical-align:top;padding:12px;background-color:#f3f4f6;font-family:{family};"
        return (
            f'<tr><td style="{cell}"><table role="presentation" width="100%" cellpadding="0" '
            f'cellspacing="8"><tr><td{col_cls} style="{col_style}">{sanitize_rich_html(left, link_color=link_color)}</td>'
            f'<td{col_cls} style="{col_style}">{sanitize_rich_html(right, link_color=link_color)}</td></tr></table></td></tr>'
        )
    if kind == "social":
        return _social_html(block, align, padding, bg, family)
    if kind == "product":
        return _product_html(
            block,
            align=align,
            padding=padding,
            pad_css=pad_css,
            bg=bg,
            color=color,
            size=size,
            family=family,
            link_color=link_color,
        )
    if kind == "banner":
        return _banner_html(
            block,
            align=align,
            padding=padding,
            pad_css=pad_css,
            bg=bg,
            color=color,
            size=size,
            family=family,
            link_color=link_color,
        )
    if kind == "heading":
        safe_heading = sanitize_rich_html(raw_text, link_color=link_color)
        tag = str(_get(block, "heading_level", "headingLevel", "h2") or "h2")
        if tag not in ("h1", "h2", "h3", "h4"):
            tag = "h2"
        heading_lh = lh if raw_lh is not None else 1.25
        return (
            f'<tr><td style="{cell}"><{tag} style="margin:0;font-size:{size}px;line-height:{heading_lh};{ls_css}{fw_css}">'
            f"{safe_heading}</{tag}></td></tr>"
        )
    if kind == "paragraph":
        safe_body = sanitize_rich_html(raw_text, link_color=link_color)
        if border_css_block and not in_column:
            outer_bg = str(style["content_bg"])
            inner_cell = (
                f"padding:{pad_css};text-align:{align};color:{color};"
                f"font-size:{size}px;font-family:{family};line-height:{lh};{ls_css}{fw_css}"
            )
            return (
                f'<tr><td style="padding:10px 32px;background-color:{outer_bg};">'
                f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
                f'style="background-color:{bg};{border_css_block}">'
                f'<tr><td style="{inner_cell}">{safe_body}</td></tr></table></td></tr>'
            )
        return f'<tr><td style="{cell}">{safe_body}</td></tr>'
    if kind == "footer":
        show_unsub = bool(_get(block, "show_unsubscribe", "showUnsubscribe", True))
        unsub_label = html_lib.escape(
            str(_get(block, "unsubscribe_text", "unsubscribeText", "Unsubscribe") or "Unsubscribe")
        )
        footer_link_color = _color(block.get("color"), "#6b7280") if block.get("color") else "#6b7280"
        safe_footer = sanitize_rich_html(raw_text, link_color=footer_link_color)
        link_html = (
            f'<a href="{{{{unsubscribe_url}}}}" style="color:{footer_link_color};text-decoration:underline;">'
            f"{unsub_label}</a>"
        )
        if "unsubscribe_url" in raw_text:
            if re.search(r'href=["\'][^"\']*unsubscribe_url[^"\']*["\']', safe_footer, re.IGNORECASE):
                body = safe_footer
            else:
                body = re.sub(r"\{\{\s*unsubscribe_url\s*\}\}", link_html, safe_footer)
        elif show_unsub:
            body = f"{safe_footer}<br>{link_html}" if safe_footer else link_html
        else:
            body = safe_footer
        return f'<tr><td style="{cell}">{body}</td></tr>'
    weight = "font-weight:bold;" if kind == "logo" else ""
    return f'<tr><td style="{cell}{weight}">{text}</td></tr>'


def _preheader_div(preheader: str) -> str:
    return (
        '<div class="zm-preheader" style="display:none;max-height:0;overflow:hidden;opacity:0;">'
        f"{html_lib.escape(preheader)}</div>"
    )


def ensure_preheader(markup: str, preheader: str) -> str:
    """Insert the hidden inbox-preview text right after <body> if not already present."""
    if not preheader or "zm-preheader" in markup:
        return markup
    match = re.search(r"<body[^>]*>", markup, re.IGNORECASE)
    if match is None:
        return _preheader_div(preheader) + markup
    return markup[: match.end()] + _preheader_div(preheader) + markup[match.end() :]


def _unsubscribe_row() -> str:
    return (
        '<tr><td style="padding:16px;text-align:center;color:#6b7280;font-size:12px;'
        'font-family:Arial,Helvetica,sans-serif;">'
        '<a href="{{unsubscribe_url}}" style="color:#6b7280;text-decoration:underline;">'
        "Unsubscribe</a></td></tr>"
    )


def brand_blocks(blocks: Sequence[Mapping[str, Any]], workspace: Any) -> list[dict[str, Any]]:
    """Fill placeholder logo and footer blocks from the workspace profile without overwriting custom edits."""
    if workspace is None:
        return [dict(block) for block in blocks]
    name = getattr(workspace, "name", "") or ""
    brand_name = (getattr(workspace, "from_name", None) or "").strip() or name
    address = (getattr(workspace, "mailing_address", None) or "").strip()
    place = address or name
    branded: list[dict[str, Any]] = []
    for raw in blocks:
        block = dict(raw)
        kind = block.get("type")
        if kind == "logo":
            current_text = (block.get("text") or "").strip()
            is_placeholder = not current_text or current_text == "Your brand"
            if is_placeholder:
                if brand_name:
                    block["text"] = brand_name
                if getattr(workspace, "brand_color", None):
                    block["color"] = workspace.brand_color
                if getattr(workspace, "font", None):
                    block["font"] = workspace.font
                if getattr(workspace, "logo_url", None) and not block.get("image"):
                    block["image"] = workspace.logo_url
        elif kind == "footer" and place:
            current_footer = (block.get("text") or "").strip()
            if not current_footer or current_footer == "Your company · {{unsubscribe_url}}":
                block["text"] = f"{place} · {{{{unsubscribe_url}}}}"
        branded.append(block)
    return branded


def render_blocks(
    blocks: Sequence[Mapping[str, Any]],
    preheader: str = "",
    *,
    global_style: Mapping[str, Any] | None = None,
    workspace: Any = None,
) -> str:
    style = _resolve_global_style(global_style, workspace)
    css_rules: list[str] = [
        "body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}"
        "table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}"
        "img{-ms-interpolation-mode:bicubic;border:0;outline:none;text-decoration:none;}"
        "@media only screen and (max-width:600px){"
        ".zm-col-stack{display:block !important;width:100% !important;"
        "padding-left:0 !important;padding-right:0 !important;box-sizing:border-box !important;}"
        "}"
    ]
    rendered = [_block_html(b, gstyle=style, css_rules=css_rules) for b in blocks]
    if not any("unsubscribe_url" in row for row in rendered):
        rendered.append(_unsubscribe_row())
    rows = "\n".join(rendered)
    hidden = _preheader_div(preheader) if preheader else ""
    style_tag = f"<style>{''.join(css_rules)}</style>"
    width = style["content_width"]
    outer_bg = style["outer_bg"]
    content_bg = style["content_bg"]
    content_pad = style["content_padding"]
    card_radius = style["card_radius"]
    radius_css = f"border-radius:{card_radius}px;overflow:hidden;" if card_radius > 0 else ""
    return (
        '<!DOCTYPE html><html><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        f"{style_tag}</head>"
        f'<body style="margin:0;padding:0;background-color:{outer_bg};">{hidden}'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        f'style="background-color:{outer_bg};"><tr><td align="center" style="padding:24px 12px;">'
        f'<!--[if mso]><table role="presentation" width="{width}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->'
        f'<table role="presentation" width="{width}" cellpadding="0" cellspacing="0" '
        f'style="max-width:{width}px;width:100%;background-color:{content_bg};padding:{content_pad}px;{radius_css}">'
        f"{rows}</table>"
        "<!--[if mso]></td></tr></table><![endif]-->"
        "</td></tr></table></body></html>"
    )


# --- Persistence -----------------------------------------------------------------


def _blocks(design: Sequence[Any] | None) -> list[dict[str, Any]]:
    return [b if isinstance(b, dict) else b.model_dump(by_alias=True, exclude_none=True) for b in design or []]


def _style_dict(global_style: Any) -> dict[str, Any]:
    if global_style is None:
        return {}
    if isinstance(global_style, dict):
        return global_style
    return global_style.model_dump(by_alias=True, exclude_none=True)


async def list_templates(
    session: AsyncSession, *, category: str | None, q: str | None, offset: int, limit: int
) -> tuple[list[EmailTemplate], int]:
    stmt = select(EmailTemplate)
    if category:
        stmt = stmt.where(EmailTemplate.category == category)
    if q:
        stmt = stmt.where(ilike(EmailTemplate.name, q))
    stmt = stmt.order_by(EmailTemplate.created_at.desc(), EmailTemplate.name)
    return await paginate(session, stmt, offset=offset, limit=limit)


async def get_template(session: AsyncSession, template_id: str) -> EmailTemplate:
    template = await session.get(EmailTemplate, template_id)
    if template is None:
        raise NotFoundError(f"Template {template_id} not found")
    return template


async def create_template(session: AsyncSession, data: TemplateCreate) -> EmailTemplate:
    values = data.model_dump()
    values["design"] = _blocks(data.design)
    values["global_style"] = _style_dict(data.global_style)
    if values["design"] and not values["html"]:
        values["html"] = render_blocks(
            values["design"], data.preheader, global_style=values["global_style"]
        )
    template = EmailTemplate(**values)
    session.add(template)
    await session.commit()
    return template


async def update_template(
    session: AsyncSession, template_id: str, data: TemplateUpdate
) -> EmailTemplate:
    template = await get_template(session, template_id)
    changes = data.model_dump(exclude_unset=True)
    if "design" in changes:
        changes["design"] = _blocks(data.design)
    if "global_style" in changes:
        changes["global_style"] = _style_dict(data.global_style)
    for key, value in changes.items():
        setattr(template, key, value)
    if (
        ("design" in changes or "preheader" in changes or "global_style" in changes)
        and "html" not in changes
        and template.design
    ):
        template.html = render_blocks(
            template.design, template.preheader, global_style=template.global_style
        )
    await session.commit()
    return template


async def duplicate_template(session: AsyncSession, template_id: str) -> EmailTemplate:
    src = await get_template(session, template_id)
    copy = EmailTemplate(
        name=f"{src.name} (copy)"[:200],
        category=src.category,
        image=src.image,
        subject=src.subject,
        preheader=src.preheader,
        html=src.html,
        design=list(src.design or []),
        global_style=dict(src.global_style or {}),
    )
    session.add(copy)
    await session.commit()
    return copy


async def delete_template(session: AsyncSession, template_id: str) -> None:
    template = await get_template(session, template_id)
    await session.delete(template)
    await session.commit()


async def category_counts(session: AsyncSession) -> list[tuple[str, int]]:
    rows = await session.execute(
        select(EmailTemplate.category, func.count())
        .group_by(EmailTemplate.category)
        .order_by(EmailTemplate.category)
    )
    return [(name, count) for name, count in rows.all()]


def template_html(template: EmailTemplate) -> str:
    if template.html:
        return template.html
    return render_blocks(
        template.design or [], template.preheader, global_style=template.global_style
    )


async def send_test(session: AsyncSession, template_id: str, emails: Sequence[str]) -> int:
    """Send a test email for a saved template using workspace sending identity."""
    from app.core.exceptions import AppError, ExternalServiceError
    from app.models.account import User, Workspace
    from app.models.contact import Contact
    from app.services import email_service
    from app.services.aws_credentials import credentials_from_workspace, set_aws_credentials_cache

    template = await get_template(session, template_id)
    subject_raw = (template.subject or "").strip()
    if not subject_raw:
        raise AppError("Add a subject before sending a test", code="template_incomplete")
    base_html = ensure_preheader(template_html(template), template.preheader)
    if not base_html.strip():
        raise AppError("Add email content before sending a test", code="template_incomplete")

    workspace = await session.get(Workspace, template.workspace_id)
    from_name = settings.EMAIL_FROM_NAME
    from_email = settings.EMAIL_FROM_ADDRESS
    reply_to: str | None = None
    if workspace is not None:
        ws_creds = credentials_from_workspace(workspace)
        if ws_creds is not None:
            set_aws_credentials_cache(ws_creds)
        from_name = (workspace.from_name or "").strip() or workspace.name or from_name
        from_email = (workspace.from_email or "").strip() or from_email
        reply_to = (workspace.reply_to or "").strip() or None

    slug = re.sub(r"[^a-zA-Z0-9_-]", "_", (template.name or "").strip().lower())
    slug = re.sub(r"_+", "_", slug).strip("_") or f"template_{template.id}"
    tag = f"test_template_{slug}"[:256]

    for to in emails:
        normalized = str(to).strip().lower()
        contact = await session.scalar(
            select(Contact).where(
                Contact.workspace_id == template.workspace_id,
                func.lower(Contact.email) == normalized,
            )
        )
        if contact is not None:
            variables = contact_variables(contact.name, contact.email, contact.attributes)
            unsub = email_service.unsubscribe_url(contact.id)
            variables["unsubscribe_url"] = unsub
            variables["preferences_url"] = unsub
        else:
            user = await session.scalar(
                select(User).where(
                    User.workspace_id == template.workspace_id,
                    func.lower(User.email) == normalized,
                )
            )
            if user is not None and (user.name or "").strip():
                variables = contact_variables(user.name, user.email)
                variables["unsubscribe_url"] = SAMPLE_VARIABLES["unsubscribe_url"]
                variables["preferences_url"] = SAMPLE_VARIABLES["preferences_url"]
            else:
                variables = dict(SAMPLE_VARIABLES)

        rendered_html = render_merge_tags(base_html, variables)
        rendered_subject = "[Test] " + render_merge_tags(subject_raw, variables, escape=False)
        try:
            await email_service.send_email(
                email_service.OutboundEmail(
                    to=str(to),
                    subject=rendered_subject,
                    html=rendered_html,
                    reply_to=reply_to,
                    from_email=from_email,
                    from_name=from_name,
                    tags={"campaign": tag},
                )
            )
        except email_service.EmailDeliveryError as exc:
            raise ExternalServiceError(str(exc)) from exc
    return len(emails)
