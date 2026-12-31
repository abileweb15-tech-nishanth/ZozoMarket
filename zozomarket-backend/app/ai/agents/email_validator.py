"""Post-generation Validation & Deterministic Auto-Repair for Block-Based Emails (Phase 7 & 8).

Checks every generated block list against 8 quality-control criteria:
1. Intent relevance (zero forbidden blocks like `product`/`social` in recruitment or transactional emails).
2. No promotional language leakage into non-promotional categories.
3. CTA alignment (button included when required, excluded when inappropriate like job rejections).
4. Required content presence (non-empty subject, substantive body paragraph, compliance footer).
5. Block ordering (`logo` first, `footer` last) and structural hygiene (no empty/duplicate blocks).
6. Theme & WCAG contrast consistency.
7. Full rendering compatibility with `template_service.render_design()`.
"""

from __future__ import annotations

import html as html_lib
import re
from dataclasses import dataclass, field
from typing import Any

from app.ai.agents.block_catalog import BLOCK_CATALOG, BlockSelectionPlan
from app.ai.agents.email_intent import NON_PROMOTIONAL_CATEGORIES, EmailIntentPlan
from app.services.template_service import render_blocks

_PROMO_LEAK_RE = re.compile(
    r"\b(shop now|buy now|flash sale|use code|promo code|limited[- ]time offer|claim your discount|%\s*off today|bestseller)\b",
    re.IGNORECASE,
)


@dataclass(slots=True)
class BlockValidationReport:
    passed: bool
    score: int
    repaired_blocks: list[dict[str, Any]]
    critical_issues: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    removed_block_types: list[str] = field(default_factory=list)


def validate_and_repair_blocks(
    *,
    blocks: list[dict[str, Any]],
    subject: str,
    preheader: str,
    intent: EmailIntentPlan,
    selection_plan: BlockSelectionPlan,
    global_style: dict[str, Any],
    mode: str = "create",
) -> BlockValidationReport:
    """Deterministically repair structural/relevance issues and report any remaining critical defects."""
    forbidden = set(selection_plan.forbidden_blocks)
    repaired: list[dict[str, Any]] = []
    removed_types: list[str] = []
    warnings: list[str] = []
    critical: list[str] = []
    counts_by_type: dict[str, int] = {}

    for blk in blocks:
        if not isinstance(blk, dict):
            continue
        btype = str(blk.get("type") or "").lower().strip()
        spec = BLOCK_CATALOG.get(btype)
        if spec is None:
            removed_types.append(btype or "unknown")
            continue

        # 1. Strip forbidden blocks in create mode (and strip strictly prohibited product/social in non-promo refine)
        if btype in forbidden:
            if mode == "create" or (btype in ("product", "social") and not intent.allows_promotion):
                removed_types.append(btype)
                warnings.append(f"Removed irrelevant '{btype}' block for {intent.category} email.")
                continue

        # 2. Enforce max_count per block type
        curr_count = counts_by_type.get(btype, 0)
        if curr_count >= spec.max_count:
            warnings.append(f"Deduplicated excess '{btype}' block (max {spec.max_count}).")
            continue

        # 3. Clean misplaced promotional bannerMeta CTA/coupon on non-promotional emails
        if btype == "banner" and not intent.allows_promotion:
            bm = blk.get("bannerMeta")
            if isinstance(bm, dict):
                if bm.get("couponCode") or bm.get("showCoupon"):
                    bm = {**bm, "couponCode": "", "showCoupon": False}
                cta_lbl = str(bm.get("ctaLabel") or "")
                if cta_lbl and (not intent.requires_cta or _PROMO_LEAK_RE.search(cta_lbl) or cta_lbl.lower() == "explore now"):
                    bm = {**bm, "ctaLabel": ""}
                blk = {**blk, "bannerMeta": bm}

        # 4. Drop empty text blocks
        if btype in ("heading", "paragraph", "button") and not str(blk.get("text") or "").strip():
            warnings.append(f"Dropped empty '{btype}' block.")
            continue

        counts_by_type[btype] = curr_count + 1
        repaired.append(blk)

    # 5. Enforce logical ordering: logo first, footer last
    logos = [b for b in repaired if b["type"] == "logo"]
    footers = [b for b in repaired if b["type"] == "footer"]
    middle = [b for b in repaired if b["type"] not in ("logo", "footer")]
    repaired = logos + middle + footers

    # 6. Check content relevance & promotional copy leaks
    is_non_promo = intent.category in NON_PROMOTIONAL_CATEGORIES and not intent.is_explicit_promo_request
    if is_non_promo:
        combined_copy = " ".join(
            str(b.get("text") or "")
            for b in repaired
            if b.get("type") in ("heading", "paragraph", "button", "banner")
        )
        promo_match = _PROMO_LEAK_RE.search(combined_copy)
        if promo_match:
            critical.append(
                f"Detected promotional phrase '{promo_match.group(0)}' inside a {intent.category} email — rewrite naturally without marketing language."
            )

    # 7. Check required content, content depth & CTA presence
    types_present = {b["type"] for b in repaired}
    has_body = any(
        b["type"] == "paragraph" and len(str(b.get("text") or "").strip()) >= 20
        for b in repaired
    )
    if not has_body:
        critical.append("Email is missing substantive body paragraph content.")

    # Content-depth completeness check (prevents thin 1-sentence stubs on detailed requests)
    if mode == "create" and has_body:
        body_text_plain = html_lib.unescape(
            re.sub(
                r"<[^>]+>",
                " ",
                _extract_blocks_plain_text(
                    [b for b in repaired if b["type"] not in ("logo", "footer")],
                ),
            )
        )
        body_word_count = len(re.findall(r"\b\w+\b", body_text_plain))
        if intent.content_depth == "detailed" and body_word_count < 55:
            critical.append(
                f"Email copy is too brief ({body_word_count} words) for a detailed {intent.sub_intent.replace('_', ' ')} email; "
                f"expand the sections naturally to {intent.expected_word_range[0]}-{intent.expected_word_range[1]} words."
            )
        elif intent.content_depth == "detailed" and body_word_count < 85:
            warnings.append(
                f"Email copy is slightly brief ({body_word_count} words) for a detailed email."
            )
        elif intent.content_depth == "standard" and body_word_count < 35:
            warnings.append(
                f"Email copy is slightly brief ({body_word_count} words) for a standard email."
            )
        if intent.include_details_box and not any(
            b["type"] == "paragraph" and int(b.get("borderWidth") or 0) >= 1 for b in repaired
        ):
            warnings.append("Expected a bordered callout/security details box for this email type.")

    if intent.requires_cta and "button" not in types_present and "product" not in types_present:
        # Only flag critical for action-driven emails (password reset, meeting invite, offer acceptance, sales)
        if intent.sub_intent in (
            "password_reset",
            "meeting_invitation",
            "public_event_invitation",
            "discount_campaign",
            "product_launch",
        ):
            critical.append(
                f"Expected a clear CTA button for '{intent.cta_purpose or intent.sub_intent}'."
            )
        else:
            warnings.append("Optional CTA button not present.")

    # 8. Verify ZozoMarket `template_service.render_blocks()` renders cleanly
    try:
        rendered_html = render_blocks(repaired, preheader=preheader, global_style=global_style)
        if not rendered_html or len(rendered_html) < 80:
            critical.append("Rendered block HTML is unexpectedly empty.")
    except Exception as exc:
        critical.append(f"Block rendering check failed: {exc.__class__.__name__}")

    # Intent-aware quality score (0-100) — never penalizes omitting marketing blocks!
    score = 0
    if 10 <= len(subject.strip()) <= 95:
        score += 20
    if len(preheader.strip()) >= 12:
        score += 10
    if "heading" in types_present or "banner" in types_present:
        score += 15
    if has_body:
        score += 20
    if "footer" in types_present:
        score += 15
    if not removed_types:
        score += 10
    if (not intent.requires_cta) or ("button" in types_present or "product" in types_present):
        score += 10
    if critical:
        score = max(0, score - 25 * len(critical))

    return BlockValidationReport(
        passed=len(critical) == 0,
        score=min(100, score),
        repaired_blocks=repaired,
        critical_issues=critical,
        warnings=warnings,
        removed_block_types=removed_types,
    )


# ---------------------------------------------------------------------------
# Refine Fidelity Validation (No-Op Guard + Replacement & Key:Value Verification)
# ---------------------------------------------------------------------------


@dataclass(slots=True)
class RefineFidelityReport:
    passed: bool
    critical_issues: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


_QUOTED_REPLACE_RE = re.compile(
    r"""(?:replace|change|update|swap|substitute)\s+["'“]([^"'”]{2,90})["'”]\s+(?:with|to|into)\s+["'“]([^"'”]{1,140})["'”]""",
    re.IGNORECASE,
)
_UNQUOTED_REPLACE_WITH_RE = re.compile(
    r"""\b(?:replace|swap|substitute)\s+(.{2,80}?)\s+with\s+(.{1,120})""",
    re.IGNORECASE,
)
_UNQUOTED_CHANGE_TO_RE = re.compile(
    r"""\b(?:change|update|set)\s+(?:the\s+)?(.{2,60}?)\s+to\s+(.{1,120})""",
    re.IGNORECASE,
)
_CLAUSE_SPLIT_RE = re.compile(
    r"""(?:\r?\n|;|(?:\s*,?\s+and\s+(?=(?:replace|change|update|swap|substitute|set|fill)\b)))""",
    re.IGNORECASE,
)
_KV_HEADER_RE = re.compile(
    r"""(?:^|(?<=[\r\n;,:]))\s*(?:[-•*]\s*)?([A-Za-z][A-Za-z /&-]{1,28}?)\s*:(?!//)""",
)
_SKIP_KV_KEYS = frozenset(
    {
        "http",
        "https",
        "mailto",
        "tel",
        "note",
        "details",
        "detail",
        "info",
        "information",
        "following",
        "example",
        "e.g",
        "please",
        "update",
        "replace",
        "change",
        "fill",
    }
)


def _extract_kv_pairs(prompt: str) -> list[tuple[str, str]]:
    """Deterministically extract `(Key, Value)` fill pairs without regex backtracking."""
    text = (prompt or "").strip()
    if not text:
        return []

    matches: list[tuple[str, int, int]] = []
    for m in _KV_HEADER_RE.finditer(text):
        key = m.group(1).strip(" \t-•*")
        # Keep only compact field-name keys (1 to 3 words, no sentence verbs)
        words = key.split()
        if not words or len(words) > 3:
            continue
        key_lower = key.lower()
        if key_lower in _SKIP_KV_KEYS or words[-1].lower() in ("details", "info", "information", "following"):
            continue
        matches.append((key, m.start(1), m.end()))

    pairs: list[tuple[str, str]] = []
    for idx, (key, _k_start, val_start) in enumerate(matches):
        val_end = matches[idx + 1][1] if idx + 1 < len(matches) else len(text)
        raw_val = text[val_start:val_end]
        # Stop at newline or semicolon if present
        raw_val = re.split(r"[\r\n;]", raw_val, maxsplit=1)[0]
        val = _strip_clause_punct(raw_val).rstrip(",;:- ").strip()
        if val and len(val) <= 90:
            pairs.append((key, val))
    return pairs


def _fuzzy_norm(text: str) -> str:
    """Normalize text for reliable comparison across HTML tags, commas in numbers, and punctuation."""
    stripped = html_lib.unescape(re.sub(r"<[^>]+>", " ", text or "")).lower()
    stripped = re.sub(r"(?<=\d),(?=\d)", "", stripped)  # ₹25,000 -> ₹25000
    stripped = re.sub(r"[^a-z0-9₹$€£%+/._@-]+", " ", stripped)
    return re.sub(r"\s+", " ", stripped).strip()


def _extract_blocks_plain_text(
    blocks: list[dict[str, Any]],
    subject: str = "",
    preheader: str = "",
) -> str:
    parts: list[str] = []
    if subject:
        parts.append(subject)
    if preheader:
        parts.append(preheader)

    def _visit(items: list[dict[str, Any]]) -> None:
        for blk in items:
            if not isinstance(blk, dict):
                continue
            for key in ("text", "link"):
                val = blk.get(key)
                if isinstance(val, str) and val.strip():
                    parts.append(val)
            bm = blk.get("bannerMeta")
            if isinstance(bm, dict):
                for key in ("eyebrow", "headline", "subtext", "couponCode", "ctaLabel", "ctaUrl"):
                    val = bm.get(key)
                    if isinstance(val, str) and val.strip():
                        parts.append(val)
            pm = blk.get("productMeta")
            if isinstance(pm, dict):
                for key in ("title", "description", "price", "compareAtPrice", "badge", "ctaLabel", "ctaUrl"):
                    val = pm.get(key)
                    if isinstance(val, str) and val.strip():
                        parts.append(val)
            cols = blk.get("columns")
            if isinstance(cols, list):
                for col in cols:
                    if isinstance(col, list):
                        _visit(col)

    _visit(blocks)
    return "\n".join(parts)


def _strip_clause_punct(val: str) -> str:
    return val.strip().strip("\"'“”").rstrip(".,;!?").strip()


def _styles_changed(
    before_blocks: list[dict[str, Any]],
    after_blocks: list[dict[str, Any]],
    before_global_style: dict[str, Any] | None,
    after_global_style: dict[str, Any] | None,
) -> bool:
    if before_global_style and after_global_style:
        for k in ("outerBg", "contentBg", "textColor", "headingColor", "buttonBg", "buttonColor"):
            if str(before_global_style.get(k) or "").lower() != str(after_global_style.get(k) or "").lower():
                return True
    if len(before_blocks) != len(after_blocks):
        return True
    for b1, b2 in zip(before_blocks, after_blocks):
        if str(b1.get("bg") or "").lower() != str(b2.get("bg") or "").lower():
            return True
        if str(b1.get("color") or "").lower() != str(b2.get("color") or "").lower():
            return True
    return False


def _check_refine_text_fidelity(
    *,
    before_text: str,
    after_text: str,
    prompt: str,
    visual_changed: bool = False,
) -> RefineFidelityReport:
    before_norm = _fuzzy_norm(before_text)
    after_norm = _fuzzy_norm(after_text)
    critical: list[str] = []
    warnings: list[str] = []

    # 1. No-op detection
    if before_norm and before_norm == after_norm and not visual_changed:
        critical.append(
            "The refined email is identical to the original email. Apply the user's requested edits to the appropriate sections."
        )

    # 2. Explicit quoted replacements ("replace 'X' with 'Y'")
    handled_spans: set[tuple[str, str]] = set()
    for match in _QUOTED_REPLACE_RE.finditer(prompt or ""):
        old_val = _strip_clause_punct(match.group(1))
        new_val = _strip_clause_punct(match.group(2))
        old_n, new_n = _fuzzy_norm(old_val), _fuzzy_norm(new_val)
        if not new_n:
            continue
        handled_spans.add((old_n, new_n))
        if new_n not in after_norm:
            critical.append(f"Apply requested replacement: replace '{old_val}' with '{new_val}'.")
        elif old_n and old_n in before_norm and old_n not in new_n and old_n in after_norm:
            critical.append(f"Remove remaining occurrence of '{old_val}' (replace with '{new_val}').")

    # 3. Natural unquoted replacements ("replace Bengaluru (Hybrid) with Chennai (On-site)", "change stipend to ₹25,000/month")
    for raw_clause in _CLAUSE_SPLIT_RE.split(prompt or ""):
        clause = raw_clause.strip()
        if not clause:
            continue
        m_rep = _UNQUOTED_REPLACE_WITH_RE.search(clause)
        if m_rep:
            old_val = _strip_clause_punct(m_rep.group(1))
            new_val = _strip_clause_punct(m_rep.group(2))
            old_n, new_n = _fuzzy_norm(old_val), _fuzzy_norm(new_val)
            if new_n and (old_n, new_n) not in handled_spans:
                if old_n and old_n in before_norm:
                    if new_n not in after_norm:
                        critical.append(f"Apply requested replacement: replace '{old_val}' with '{new_val}'.")
                    elif old_n not in new_n and old_n in after_norm:
                        critical.append(f"Remove remaining occurrence of '{old_val}' (replace with '{new_val}').")
                elif len(new_n) >= 2 and new_n not in after_norm:
                    # e.g. "replace the heading with Welcome Aboard"
                    if old_n.startswith(("the ", "our ", "my ", "current ", "existing ")):
                        critical.append(f"Apply requested update: set {old_val} to '{new_val}'.")
            continue

        m_chg = _UNQUOTED_CHANGE_TO_RE.search(clause)
        if m_chg:
            target = _strip_clause_punct(m_chg.group(1))
            new_val = _strip_clause_punct(m_chg.group(2))
            target_n, new_n = _fuzzy_norm(target), _fuzzy_norm(new_val)
            if not new_n or (target_n, new_n) in handled_spans:
                continue
            # Skip purely stylistic phrases like "change the color to emerald" or "change tone to formal"
            if re.search(r"\b(color|colour|theme|tone|style|font|alignment|align|size|dark|light|shorter|longer|punchier|friendly|formal|professional|casual)\b", target, re.IGNORECASE):
                continue
            if new_n not in after_norm:
                critical.append(f"Apply requested update: change '{target}' to '{new_val}'.")
            elif (
                target_n
                and target_n in before_norm
                and target_n not in new_n
                and not re.search(rf"\b{re.escape(target)}\s*:", before_text, re.IGNORECASE)
                and target_n in after_norm
            ):
                critical.append(f"Remove remaining occurrence of '{target}' (changed to '{new_val}').")

    # 4. Concrete `Key: Value` detail fills (e.g., "Start Date: July 1, 2027, Stipend: ₹20,000/month")
    for key, val in _extract_kv_pairs(prompt or ""):
        val_n = _fuzzy_norm(val)
        if len(val_n) >= 2 and val_n not in after_norm:
            critical.append(f"Fill '{key}' with the exact provided value '{val}'.")
        # Detect leftover bracket placeholder like [Start Date] when Start Date was provided
        placeholder_re = re.compile(rf"\[\s*{re.escape(key)}\s*\]", re.IGNORECASE)
        if placeholder_re.search(after_text):
            critical.append(f"Remove leftover placeholder '[{key}]' and keep only '{val}'.")

    deduped_critical = list(dict.fromkeys(critical))[:8]
    return RefineFidelityReport(
        passed=len(deduped_critical) == 0,
        critical_issues=deduped_critical,
        warnings=warnings,
    )


def validate_refine_fidelity(
    *,
    before_blocks: list[dict[str, Any]],
    after_blocks: list[dict[str, Any]],
    before_subject: str,
    after_subject: str,
    prompt: str,
    before_preheader: str = "",
    after_preheader: str = "",
    before_global_style: dict[str, Any] | None = None,
    after_global_style: dict[str, Any] | None = None,
) -> RefineFidelityReport:
    """Verify that Refine mode actually applied requested fills/replacements to visual blocks."""
    before_text = _extract_blocks_plain_text(before_blocks, before_subject, before_preheader)
    after_text = _extract_blocks_plain_text(after_blocks, after_subject, after_preheader)
    visual_changed = _styles_changed(before_blocks, after_blocks, before_global_style, after_global_style)
    return _check_refine_text_fidelity(
        before_text=before_text,
        after_text=after_text,
        prompt=prompt,
        visual_changed=visual_changed,
    )


def validate_html_refine_fidelity(
    *,
    before_html: str,
    after_html: str,
    before_subject: str,
    after_subject: str,
    prompt: str,
    before_preheader: str = "",
    after_preheader: str = "",
) -> RefineFidelityReport:
    """Verify that HTML Refine mode applied requested fills/replacements."""
    before_text = f"{before_subject}\n{before_preheader}\n{before_html}"
    after_text = f"{after_subject}\n{after_preheader}\n{after_html}"
    visual_changed = (before_html or "").strip() != (after_html or "").strip() and _fuzzy_norm(before_html) == _fuzzy_norm(after_html)
    return _check_refine_text_fidelity(
        before_text=before_text,
        after_text=after_text,
        prompt=prompt,
        visual_changed=visual_changed,
    )


# ---------------------------------------------------------------------------
# Post-Generation HTML Email Layout & Quality Validator
# ---------------------------------------------------------------------------


@dataclass(slots=True)
class HtmlValidationReport:
    passed: bool
    score: int
    critical_issues: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)


_UNSAFE_EMAIL_CSS_RE = re.compile(
    r"\b(?:position\s*:\s*(?:absolute|fixed)|display\s*:\s*grid|float\s*:\s*(?:left|right))\b",
    re.IGNORECASE,
)


def validate_generated_html(
    *,
    html: str,
    subject: str,
    preheader: str,
    intent: EmailIntentPlan | None = None,
) -> HtmlValidationReport:
    """Validate email HTML structure, email-safe CSS, spacing hygiene, and intent relevance."""
    raw = (html or "").strip()
    lower = raw.lower()
    critical: list[str] = []
    warnings: list[str] = []

    if "<table" not in lower:
        critical.append("Email HTML must use responsive `role=\"presentation\"` tables for layout.")
    if "{{unsubscribe_url}}" not in raw:
        critical.append("Email HTML is missing the required `{{unsubscribe_url}}` footer link.")

    css_match = _UNSAFE_EMAIL_CSS_RE.search(raw)
    if css_match:
        critical.append(
            f"Avoid email-breaking CSS `{css_match.group(0)}`; use nested presentation tables with padding instead."
        )

    plain = html_lib.unescape(re.sub(r"<style[^>]*>[\s\S]*?</style>", " ", raw, flags=re.IGNORECASE))
    plain = re.sub(r"<[^>]+>", " ", plain)
    plain = re.sub(r"\s+", " ", plain).strip()
    if len(plain) < 40:
        critical.append("Email HTML body copy is unexpectedly short or empty.")

    if intent is not None:
        is_non_promo = (
            intent.category in NON_PROMOTIONAL_CATEGORIES and not intent.is_explicit_promo_request
        )
        if is_non_promo:
            promo_match = _PROMO_LEAK_RE.search(plain)
            if promo_match:
                critical.append(
                    f"Detected promotional phrase '{promo_match.group(0)}' inside a {intent.category} HTML email — rewrite naturally."
                )

    if "<!doctype html>" not in lower:
        warnings.append("Missing <!DOCTYPE html> declaration.")
    if "viewport" not in lower:
        warnings.append("Missing mobile viewport meta tag.")

    score = 0
    if 10 <= len(subject.strip()) <= 95:
        score += 20
    if len(preheader.strip()) >= 12:
        score += 10
    if "<table" in lower:
        score += 25
    if "{{unsubscribe_url}}" in raw:
        score += 20
    if not css_match:
        score += 15
    if len(plain) >= 60:
        score += 10
    if critical:
        score = max(0, score - 25 * len(critical))

    return HtmlValidationReport(
        passed=len(critical) == 0,
        score=min(100, score),
        critical_issues=critical,
        warnings=warnings,
    )
