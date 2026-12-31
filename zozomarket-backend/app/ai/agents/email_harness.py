"""Multi-stage Shared Agent Harness for the AI Email Builder (Blocks & HTML).

Shared Intelligence Pipeline:
1. Load persistent Workspace AI Memory (brand rules, kept/discarded preferences, top subjects).
2. Shared Email Intent Analyzer (`email_intent.py`) — classifies category (10 types), purpose,
   audience, CTA need, layout pattern, and placeholders (used by BOTH Blocks & HTML).
3. Intent-Aware Theme Selector (`email_themes.py`) — chooses an appropriate visual theme
   without false promo triggers (e.g., Internship Offer != Flash Sale).
4. Blocks Path: Metadata Block Selection (`block_catalog.py`) -> Pydantic AI Generator ->
   Normalizer (`email_normalizer.py`) -> Validator & 1-Shot Targeted Repair (`email_validator.py`).
5. HTML Path: Pydantic AI HTML Generator (enriched with shared `EmailIntentPlan`) -> Sanitizer.
"""

from __future__ import annotations

import asyncio
import html as html_lib
import logging
import re
from dataclasses import dataclass
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.agents.block_catalog import select_blocks_for_intent
from app.ai.agents.email_builder import (
    build_email_blocks_agent,
    build_email_blocks_refine_agent,
    build_email_html_agent,
    build_email_html_refine_agent,
    compose_blocks_prompt,
    compose_blocks_refine_prompt,
    compose_html_prompt,
    compose_html_refine_prompt,
)
from app.ai.agents.email_intent import EmailIntentPlan, analyze_email_intent
from app.ai.agents.email_normalizer import (
    apply_refine_patches,
    normalize_generated_blocks,
    sanitize_generated_html,
    workspace_brand_dict,
)
from app.ai.agents.email_themes import (
    EmailTheme,
    build_theme_from_global_style,
    prompt_requests_restyle,
    select_theme_for_prompt,
)
from app.ai.agents.email_validator import (
    validate_and_repair_blocks,
    validate_generated_html,
    validate_html_refine_fidelity,
    validate_refine_fidelity,
)
from app.ai.memory import load_email_builder_memory
from app.ai.provider import EffectiveUserAIConfig
from app.models.account import Workspace

logger = logging.getLogger("app.ai.email_harness")


@dataclass(slots=True)
class HarnessBlocksResult:
    subject: str
    preheader: str
    blocks: list[dict[str, Any]]
    global_style: dict[str, Any]
    summary: str
    theme: EmailTheme
    quality_score: int
    input_tokens: int
    output_tokens: int
    cached_tokens: int
    total_tokens: int
    provider_requests: int
    intent_category: str = ""
    layout_pattern: str = ""


@dataclass(slots=True)
class HarnessHtmlResult:
    subject: str
    preheader: str
    html: str
    summary: str
    theme: EmailTheme
    quality_score: int
    input_tokens: int
    output_tokens: int
    cached_tokens: int
    total_tokens: int
    provider_requests: int
    intent_category: str = ""
    layout_pattern: str = ""


def _extract_usage(run_result: Any) -> tuple[int, int, int, int, int]:
    usage = getattr(run_result, "usage", None)
    input_tokens = int(getattr(usage, "input_tokens", 0) or 0)
    output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
    cached_tokens = int(getattr(usage, "cache_read_tokens", 0) or 0)
    total_tokens = int(getattr(usage, "total_tokens", 0) or (input_tokens + output_tokens))
    provider_requests = int(getattr(usage, "requests", 1) or 1)
    return input_tokens, output_tokens, cached_tokens, total_tokens, provider_requests


async def _run_with_retry(agent: Any, prompt_text: str) -> Any:
    for attempt in range(2):
        try:
            return await agent.run(prompt_text)
        except Exception as exc:
            exc_name = exc.__class__.__name__
            is_transient = (
                exc_name in ("ModelUnavailableError", "ModelTimeoutError", "ConnectTimeout")
                or "503" in str(exc)
                or "ConnectTimeout" in str(exc)
            )
            if attempt == 0 and is_transient:
                await asyncio.sleep(1.2)
                continue
            raise


def score_html_design(html: str, subject: str, preheader: str) -> int:
    score = 0
    lower = html.lower()
    if 10 <= len(subject.strip()) <= 95:
        score += 20
    if len(preheader.strip()) >= 12:
        score += 10
    if "<table" in lower:
        score += 25
    if "{{unsubscribe_url}}" in html:
        score += 25
    if "<a " in lower:
        score += 20
    return min(100, score)


async def _analyze_shared_intent(
    prompt: str,
    tone: str,
    effective: EffectiveUserAIConfig,
) -> EmailIntentPlan:
    user_secret = effective.api_key if effective.key_source == "byok" else None
    return await analyze_email_intent(
        prompt,
        requested_tone=tone,
        config=effective.runtime,
        api_key_override=user_secret,
        provider_override=effective.provider,
        model_override=effective.model_name,
        allow_llm_fallback=True,
    )


def _extract_blocks_context_text(
    current_subject: str,
    current_blocks: list[dict[str, Any]] | None,
) -> str:
    """Build a concise plain-text summary of the existing email so Refine preserves original intent."""
    parts: list[str] = []
    if current_subject and current_subject.strip():
        parts.append(current_subject.strip())
    for blk in (current_blocks or [])[:15]:
        if not isinstance(blk, dict):
            continue
        btype = str(blk.get("type") or "").lower()
        if btype in ("heading", "paragraph", "button"):
            raw = str(blk.get("text") or "")
            clean = html_lib.unescape(re.sub(r"<[^>]+>", " ", raw)).strip()
            if clean:
                parts.append(clean[:260])
        elif btype == "banner":
            bm = blk.get("bannerMeta") if isinstance(blk.get("bannerMeta"), dict) else {}
            headline = str(bm.get("headline") or blk.get("text") or "").strip()
            if headline:
                parts.append(headline[:180])
        elif btype == "product":
            pm = blk.get("productMeta") if isinstance(blk.get("productMeta"), dict) else {}
            title = str(pm.get("title") or blk.get("text") or "").strip()
            if title:
                parts.append(f"Product: {title[:140]}")
    return " | ".join(parts)[:1000]


def _extract_html_context_text(current_subject: str, current_html: str) -> str:
    parts: list[str] = []
    if current_subject and current_subject.strip():
        parts.append(current_subject.strip())
    if current_html:
        no_style = re.sub(r"<style[^>]*>[\s\S]*?</style>", " ", current_html, flags=re.IGNORECASE)
        plain = html_lib.unescape(re.sub(r"<[^>]+>", " ", no_style))
        plain = re.sub(r"\s+", " ", plain).strip()
        if plain:
            parts.append(plain[:900])
    return " | ".join(parts)[:1000]


async def run_email_blocks_harness(
    db: AsyncSession,
    *,
    workspace: Workspace | None,
    workspace_id: str,
    effective: EffectiveUserAIConfig,
    prompt: str,
    tone: str,
    mode: str,
    style: str = "auto",
    avoid_theme: str | None = None,
    current_subject: str = "",
    current_preheader: str = "",
    current_blocks: list[dict[str, Any]] | None = None,
    current_global_style: dict[str, Any] | None = None,
) -> HarnessBlocksResult:
    memory = await load_email_builder_memory(db, workspace_id)
    brand = workspace_brand_dict(workspace)
    is_refine = mode == "refine" and bool(current_blocks)

    if is_refine:
        existing_context = _extract_blocks_context_text(current_subject, current_blocks)
        intent_input = f"{existing_context}\n\nEdit instruction: {prompt}" if existing_context else prompt
    else:
        existing_context = ""
        intent_input = prompt

    intent = await _analyze_shared_intent(intent_input, tone, effective)

    wants_restyle = (style or "auto").lower().strip() != "auto" or prompt_requests_restyle(prompt)
    base_theme = select_theme_for_prompt(
        prompt=intent_input,
        tone=tone,
        requested_style=style,
        brand=brand,
        memory=memory,
        avoid_theme=avoid_theme if not is_refine else None,
        intent=intent,
    )
    if is_refine and not wants_restyle and current_global_style:
        theme = build_theme_from_global_style(
            current_global_style,
            fallback_theme=base_theme,
            existing_blocks=current_blocks,
        )
    else:
        theme = base_theme

    selection_plan = select_blocks_for_intent(intent, intent_input)
    user_secret = effective.api_key if effective.key_source == "byok" else None

    if is_refine:
        agent = build_email_blocks_refine_agent(
            effective.runtime,
            api_key_override=user_secret,
            provider_override=effective.provider,
            model_override=effective.model_name,
        )
        prompt_text = compose_blocks_refine_prompt(
            prompt=prompt,
            tone=tone,
            workspace=workspace,
            current_subject=current_subject,
            current_preheader=current_preheader,
            current_blocks=current_blocks or [],
            intent=intent,
            requested_restyle_theme=theme if wants_restyle else None,
        )
    else:
        agent = build_email_blocks_agent(
            effective.runtime,
            api_key_override=user_secret,
            provider_override=effective.provider,
            model_override=effective.model_name,
        )
        prompt_text = compose_blocks_prompt(
            prompt=prompt,
            tone=tone,
            mode=mode,
            workspace=workspace,
            theme=theme,
            intent=intent,
            selection_plan=selection_plan,
            memory=memory,
            current_subject=current_subject,
            current_preheader=current_preheader,
            current_blocks=current_blocks,
            current_global_style=current_global_style,
        )

    run_result = await _run_with_retry(agent, prompt_text)
    in_t, out_t, cache_t, tot_t, reqs = _extract_usage(run_result)
    draft = run_result.output

    raw_style = draft.global_style.model_dump(exclude_none=True) if draft.global_style else {}
    if is_refine:
        raw_patches = [e.model_dump(exclude_none=True) for e in draft.edits]
        blocks, global_style = apply_refine_patches(
            current_blocks or [],
            raw_patches,
            workspace,
            current_global_style=current_global_style,
            raw_global_style=raw_style,
            theme=theme,
            intent=intent,
            restyle=wants_restyle,
        )
    else:
        raw_blocks = [b.model_dump(exclude_none=True) for b in draft.blocks]
        blocks, global_style = normalize_generated_blocks(
            raw_blocks,
            workspace,
            raw_global_style=raw_style,
            fallback_style=None,
            theme=theme,
            intent=intent,
        )

    subject = (draft.subject or current_subject or "Your email").strip()[:200]
    preheader = (draft.preheader or current_preheader or "").strip()[:240]

    # Phase 8: Validate & deterministically repair before returning to editor
    validation = validate_and_repair_blocks(
        blocks=blocks,
        subject=subject,
        preheader=preheader,
        intent=intent,
        selection_plan=selection_plan,
        global_style=global_style,
        mode=mode,
    )
    blocks = validation.repaired_blocks

    fidelity = (
        validate_refine_fidelity(
            before_blocks=current_blocks or [],
            after_blocks=blocks,
            before_subject=current_subject,
            after_subject=subject,
            prompt=prompt,
            before_preheader=current_preheader,
            after_preheader=preheader,
            before_global_style=current_global_style,
            after_global_style=global_style,
        )
        if is_refine
        else None
    )
    all_critical_issues = list(
        dict.fromkeys([*validation.critical_issues, *(fidelity.critical_issues if fidelity else [])])
    )

    # Run at most 1 targeted LLM repair pass if critical content/refine defects remain
    from app.core.config import settings

    if all_critical_issues and settings.ENVIRONMENT != "test":
        logger.info(
            "Running targeted repair for %s email (mode=%s, issues: %s)",
            intent.category,
            mode,
            "; ".join(all_critical_issues),
        )
        if is_refine:
            repair_prompt = compose_blocks_refine_prompt(
                prompt=prompt,
                tone=tone,
                workspace=workspace,
                current_subject=subject,
                current_preheader=preheader,
                current_blocks=blocks,
                intent=intent,
                requested_restyle_theme=theme if wants_restyle else None,
                repair_issues=all_critical_issues,
            )
        else:
            repair_prompt = compose_blocks_prompt(
                prompt=prompt,
                tone=tone,
                mode=mode,
                workspace=workspace,
                theme=theme,
                intent=intent,
                selection_plan=selection_plan,
                memory=memory,
                current_subject=subject,
                current_preheader=preheader,
                current_blocks=blocks,
                current_global_style=global_style,
                repair_issues=all_critical_issues,
            )
        try:
            repair_result = await _run_with_retry(agent, repair_prompt)
            r_in, r_out, r_cache, r_tot, r_reqs = _extract_usage(repair_result)
            in_t += r_in
            out_t += r_out
            cache_t += r_cache
            tot_t += r_tot
            reqs += r_reqs
            r_draft = repair_result.output
            r_raw_style = r_draft.global_style.model_dump(exclude_none=True) if r_draft.global_style else {}
            if is_refine:
                r_patches = [e.model_dump(exclude_none=True) for e in r_draft.edits]
                r_blocks, r_global_style = apply_refine_patches(
                    blocks,
                    r_patches,
                    workspace,
                    current_global_style=global_style,
                    raw_global_style=r_raw_style,
                    theme=theme,
                    intent=intent,
                    restyle=False,
                )
            else:
                r_raw_blocks = [b.model_dump(exclude_none=True) for b in r_draft.blocks]
                r_blocks, r_global_style = normalize_generated_blocks(
                    r_raw_blocks,
                    workspace,
                    raw_global_style=r_raw_style,
                    fallback_style=global_style,
                    theme=theme,
                    intent=intent,
                )
            r_subject = (r_draft.subject or subject).strip()[:200]
            r_preheader = (r_draft.preheader or preheader).strip()[:240]
            r_val = validate_and_repair_blocks(
                blocks=r_blocks,
                subject=r_subject,
                preheader=r_preheader,
                intent=intent,
                selection_plan=selection_plan,
                global_style=r_global_style,
                mode=mode,
            )
            r_fid = (
                validate_refine_fidelity(
                    before_blocks=current_blocks or [],
                    after_blocks=r_val.repaired_blocks,
                    before_subject=current_subject,
                    after_subject=r_subject,
                    prompt=prompt,
                    before_preheader=current_preheader,
                    after_preheader=r_preheader,
                    before_global_style=current_global_style,
                    after_global_style=r_global_style,
                )
                if is_refine
                else None
            )
            r_critical = list(
                dict.fromkeys([*r_val.critical_issues, *(r_fid.critical_issues if r_fid else [])])
            )
            if len(r_critical) < len(all_critical_issues) or (
                len(r_critical) == len(all_critical_issues) and r_val.score >= validation.score
            ):
                blocks = r_val.repaired_blocks
                global_style = r_global_style
                subject = r_subject
                preheader = r_preheader
                validation = r_val
                if r_draft.summary:
                    draft = r_draft
        except Exception as exc:
            logger.warning("Targeted repair pass skipped (%s); using deterministically repaired blocks", exc.__class__.__name__)

    summary = (
        draft.summary or f"{theme.label} · {intent.category.replace('_', ' ').title()} · {len(blocks)} blocks"
    ).strip()[:200]

    return HarnessBlocksResult(
        subject=subject,
        preheader=preheader,
        blocks=blocks,
        global_style=global_style,
        summary=summary,
        theme=theme,
        quality_score=validation.score,
        input_tokens=in_t,
        output_tokens=out_t,
        cached_tokens=cache_t,
        total_tokens=tot_t,
        provider_requests=reqs,
        intent_category=intent.category,
        layout_pattern=intent.layout_pattern,
    )


async def run_email_html_harness(
    db: AsyncSession,
    *,
    workspace: Workspace | None,
    workspace_id: str,
    effective: EffectiveUserAIConfig,
    prompt: str,
    tone: str,
    mode: str,
    style: str = "auto",
    avoid_theme: str | None = None,
    current_subject: str = "",
    current_preheader: str = "",
    current_html: str = "",
) -> HarnessHtmlResult:
    memory = await load_email_builder_memory(db, workspace_id)
    brand = workspace_brand_dict(workspace)
    is_refine = mode == "refine" and bool((current_html or "").strip())

    if is_refine:
        existing_context = _extract_html_context_text(current_subject, current_html)
        intent_input = f"{existing_context}\n\nEdit instruction: {prompt}" if existing_context else prompt
    else:
        intent_input = prompt

    intent = await _analyze_shared_intent(intent_input, tone, effective)
    wants_restyle = (style or "auto").lower().strip() != "auto" or prompt_requests_restyle(prompt)
    theme = select_theme_for_prompt(
        prompt=intent_input,
        tone=tone,
        requested_style=style,
        brand=brand,
        memory=memory,
        avoid_theme=avoid_theme if not is_refine else None,
        intent=intent,
    )

    user_secret = effective.api_key if effective.key_source == "byok" else None
    if is_refine:
        agent = build_email_html_refine_agent(
            effective.runtime,
            api_key_override=user_secret,
            provider_override=effective.provider,
            model_override=effective.model_name,
        )
        prompt_text = compose_html_refine_prompt(
            prompt=prompt,
            tone=tone,
            workspace=workspace,
            current_subject=current_subject,
            current_preheader=current_preheader,
            current_html=current_html,
            intent=intent,
            requested_restyle_theme=theme if wants_restyle else None,
        )
    else:
        agent = build_email_html_agent(
            effective.runtime,
            api_key_override=user_secret,
            provider_override=effective.provider,
            model_override=effective.model_name,
        )
        prompt_text = compose_html_prompt(
            prompt=prompt,
            tone=tone,
            mode=mode,
            workspace=workspace,
            theme=theme,
            intent=intent,
            memory=memory,
            current_subject=current_subject,
            current_preheader=current_preheader,
            current_html=current_html,
        )

    run_result = await _run_with_retry(agent, prompt_text)
    in_t, out_t, cache_t, tot_t, reqs = _extract_usage(run_result)
    draft = run_result.output

    clean_html = sanitize_generated_html(draft.html, workspace, theme=theme)
    subject = (draft.subject or current_subject or "Your email").strip()[:200]
    preheader = (draft.preheader or current_preheader or "").strip()[:240]

    html_val = validate_generated_html(
        html=clean_html,
        subject=subject,
        preheader=preheader,
        intent=intent,
    )
    fid = (
        validate_html_refine_fidelity(
            before_html=current_html,
            after_html=clean_html,
            before_subject=current_subject,
            after_subject=subject,
            prompt=prompt,
            before_preheader=current_preheader,
            after_preheader=preheader,
        )
        if is_refine
        else None
    )
    all_html_issues = list(
        dict.fromkeys([*html_val.critical_issues, *(fid.critical_issues if fid else [])])
    )

    # 1-shot targeted HTML repair pass for Create & Refine modes
    from app.core.config import settings

    if all_html_issues and settings.ENVIRONMENT != "test":
        logger.info(
            "Running targeted HTML repair (mode=%s, issues: %s)",
            mode,
            "; ".join(all_html_issues),
        )
        if is_refine:
            repair_prompt = compose_html_refine_prompt(
                prompt=prompt,
                tone=tone,
                workspace=workspace,
                current_subject=subject,
                current_preheader=preheader,
                current_html=clean_html,
                intent=intent,
                requested_restyle_theme=theme if wants_restyle else None,
                repair_issues=all_html_issues,
            )
        else:
            repair_prompt = compose_html_prompt(
                prompt=prompt,
                tone=tone,
                mode=mode,
                workspace=workspace,
                theme=theme,
                intent=intent,
                memory=memory,
                current_subject=subject,
                current_preheader=preheader,
                current_html=clean_html,
                repair_issues=all_html_issues,
            )
        try:
            r_res = await _run_with_retry(agent, repair_prompt)
            r_in, r_out, r_cache, r_tot, r_reqs = _extract_usage(r_res)
            in_t += r_in
            out_t += r_out
            cache_t += r_cache
            tot_t += r_tot
            reqs += r_reqs
            r_draft = r_res.output
            r_html = sanitize_generated_html(r_draft.html, workspace, theme=theme)
            r_subject = (r_draft.subject or subject).strip()[:200]
            r_preheader = (r_draft.preheader or preheader).strip()[:240]
            r_val = validate_generated_html(
                html=r_html,
                subject=r_subject,
                preheader=r_preheader,
                intent=intent,
            )
            r_fid = (
                validate_html_refine_fidelity(
                    before_html=current_html,
                    after_html=r_html,
                    before_subject=current_subject,
                    after_subject=r_subject,
                    prompt=prompt,
                    before_preheader=current_preheader,
                    after_preheader=r_preheader,
                )
                if is_refine
                else None
            )
            r_issues = list(
                dict.fromkeys([*r_val.critical_issues, *(r_fid.critical_issues if r_fid else [])])
            )
            if len(r_issues) < len(all_html_issues) or (
                len(r_issues) == len(all_html_issues) and r_val.score >= html_val.score
            ):
                clean_html = r_html
                subject = r_subject
                preheader = r_preheader
                html_val = r_val
                if r_draft.summary:
                    draft = r_draft
        except Exception as exc:
            logger.warning("HTML repair pass skipped (%s)", exc.__class__.__name__)

    summary = (draft.summary or f"{theme.label} HTML ({tone})").strip()[:200]
    quality = html_val.score

    return HarnessHtmlResult(
        subject=subject,
        preheader=preheader,
        html=clean_html,
        summary=summary,
        theme=theme,
        quality_score=quality,
        input_tokens=in_t,
        output_tokens=out_t,
        cached_tokens=cache_t,
        total_tokens=tot_t,
        provider_requests=reqs,
        intent_category=intent.category,
        layout_pattern=intent.layout_pattern,
    )
