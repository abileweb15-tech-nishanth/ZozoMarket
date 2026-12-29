"""Centralized AI Gateway: rate limiting, workspace daily quotas, secret scrubbing, and usage logging."""

import logging
import math
import re
import time
from datetime import UTC, datetime

from limits import parse
from limits.storage import MemoryStorage
from limits.strategies import FixedWindowRateLimiter
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.provider import EffectiveUserAIConfig, RuntimeAIConfig, get_ai_api_key
from app.core import database
from app.core.config import settings
from app.core.exceptions import AppError, RateLimitExceededError, ServiceUnavailableError
from app.models.ai import AIUsageLog

logger = logging.getLogger("app.ai.gateway")


class PlatformCreditsExhaustedError(AppError):
    status_code = 402
    code = "platform_ai_credits_exhausted"

_SECRET_PATTERNS = (
    re.compile(r"AIza[0-9A-Za-z_\-]{20,}"),
    re.compile(r"sk-ant-[0-9A-Za-z_\-]{16,}"),
    re.compile(r"sk-[0-9A-Za-z_\-]{16,}"),
    re.compile(r"Bearer\s+[0-9A-Za-z._\-]{16,}", re.IGNORECASE),
    re.compile(r"(api[_-]?key\s*[=:]\s*)[^\s&\"']+", re.IGNORECASE),
)

_rate_storage = MemoryStorage()
_rate_limiter = FixedWindowRateLimiter(_rate_storage)


def reset_ai_rate_limiter() -> None:
    _rate_storage.reset()


def scrub_sensitive(
    text: str | None, *, extra_secret: str | None = None, max_len: int = 500
) -> str | None:
    """Remove API keys, Bearer tokens, and truncate text before storing in logs."""
    if not text:
        return None
    cleaned = text
    api_key = get_ai_api_key()
    if api_key and len(api_key) >= 8:
        cleaned = cleaned.replace(api_key, "[REDACTED_AI_KEY]")
    if extra_secret and len(extra_secret) >= 8:
        cleaned = cleaned.replace(extra_secret, "[REDACTED_USER_KEY]")
    for pattern in _SECRET_PATTERNS:
        cleaned = pattern.sub("[REDACTED]", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > max_len:
        cleaned = cleaned[: max_len - 1] + "…"
    return cleaned


def check_rate_limit(
    workspace_id: str,
    user_id: str,
    rate_limit_per_minute: int,
    *,
    enforce_in_test: bool = False,
) -> None:
    """Enforce per-user/workspace per-minute AI request limits."""
    if rate_limit_per_minute <= 0:
        return
    if settings.ENVIRONMENT == "test" and not enforce_in_test:
        return
    item = parse(f"{rate_limit_per_minute}/minute")
    key = f"{workspace_id}:{user_id}"
    if not _rate_limiter.hit(item, "ai_chat", key):
        reset_time, _ = _rate_limiter.get_window_stats(item, "ai_chat", key)
        retry_after = max(1, math.ceil(reset_time - time.time()))
        raise RateLimitExceededError(retry_after=retry_after)


def credit_period_start(period: str) -> datetime | None:
    """Return the UTC start boundary for `daily`, `monthly`, or `total` (None) credit periods."""
    now = datetime.now(UTC)
    p = (period or "monthly").lower().strip()
    if p == "daily":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if p == "monthly":
        return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    return None


async def get_user_platform_tokens_used(
    db: AsyncSession, user_id: str, period: str = "monthly"
) -> int:
    """Return platform-funded AI tokens consumed by `user_id` within `period` (excludes BYOK)."""
    since = credit_period_start(period)
    conditions = [
        AIUsageLog.user_id == user_id,
        AIUsageLog.key_source == "platform",
    ]
    if since is not None:
        conditions.append(AIUsageLog.created_at >= since)
    total = (
        await db.execute(
            select(func.coalesce(func.sum(AIUsageLog.total_tokens), 0)).where(*conditions)
        )
    ).scalar_one()
    return int(total or 0)


async def get_workspace_daily_tokens(db: AsyncSession, workspace_id: str) -> int:
    """Return total AI tokens consumed by `workspace_id` since UTC midnight."""
    day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    total = (
        await db.execute(
            select(func.coalesce(func.sum(AIUsageLog.total_tokens), 0)).where(
                AIUsageLog.workspace_id == workspace_id,
                AIUsageLog.created_at >= day_start,
            )
        )
    ).scalar_one()
    return int(total or 0)


async def enforce_user_ai_guardrails(
    db: AsyncSession,
    effective: EffectiveUserAIConfig,
    workspace_id: str,
    user_id: str,
    *,
    enforce_rate_in_test: bool = False,
) -> None:
    """Verify AI is enabled, rate limit is respected, and either BYOK key or platform credits exist."""
    if not effective.runtime.ai_enabled:
        raise ServiceUnavailableError(
            "AI assistant is currently disabled by your platform administrator.",
            code="ai_disabled",
        )

    check_rate_limit(
        workspace_id,
        user_id,
        effective.runtime.rate_limit_per_minute,
        enforce_in_test=enforce_rate_in_test,
    )

    if effective.key_source == "byok":
        if not effective.has_own_key or not effective.api_key:
            raise AppError(
                "No personal API key is saved. Add your API key in Settings → AI Settings or switch to Platform Credits.",
                code="byok_key_missing",
            )
        return

    if effective.effective_token_limit > 0:
        used = await get_user_platform_tokens_used(
            db, user_id, effective.runtime.credit_reset_period
        )
        if used >= effective.effective_token_limit:
            raise PlatformCreditsExhaustedError(
                "Your platform AI credits have been used up. Switch to your own API key in Settings → AI Settings to continue.",
                details={
                    "usedTokens": used,
                    "tokenLimit": effective.effective_token_limit,
                    "hasOwnKey": effective.has_own_key,
                    "creditResetPeriod": effective.runtime.credit_reset_period,
                },
            )


async def enforce_ai_guardrails(
    db: AsyncSession,
    config: RuntimeAIConfig,
    workspace_id: str,
    user_id: str,
    *,
    enforce_rate_in_test: bool = False,
) -> None:
    """Backward-compatible guardrail check for platform-key calls."""
    if not config.ai_enabled:
        raise ServiceUnavailableError(
            "AI assistant is currently disabled by your platform administrator.",
            code="ai_disabled",
        )

    check_rate_limit(
        workspace_id,
        user_id,
        config.rate_limit_per_minute,
        enforce_in_test=enforce_rate_in_test,
    )

    if config.default_daily_token_limit > 0:
        used_today = await get_workspace_daily_tokens(db, workspace_id)
        if used_today >= config.default_daily_token_limit:
            raise RateLimitExceededError(retry_after=3600)


async def log_ai_usage(
    *,
    workspace_id: str,
    user_id: str | None,
    conversation_id: str | None,
    feature: str,
    provider: str,
    model_name: str,
    input_tokens: int,
    output_tokens: int,
    cached_tokens: int = 0,
    total_tokens: int | None = None,
    provider_requests: int = 1,
    latency_ms: int = 0,
    status: str = "success",
    key_source: str = "platform",
    error_code: str | None = None,
    error_message: str | None = None,
    page_context: str | None = None,
    prompt_preview: str | None = None,
    tool_calls: list[str] | None = None,
    request_id: str | None = None,
    extra_secret: str | None = None,
    db: AsyncSession | None = None,
) -> AIUsageLog:
    """Persist an AIUsageLog entry safely using either an existing session or a fresh one."""
    in_tok = max(0, int(input_tokens or 0))
    out_tok = max(0, int(output_tokens or 0))
    cache_tok = max(0, int(cached_tokens or 0))
    tot_tok = max(0, int(total_tokens)) if total_tokens is not None else (in_tok + out_tok)

    row = AIUsageLog(
        workspace_id=workspace_id,
        user_id=user_id,
        conversation_id=conversation_id,
        feature=feature,
        key_source=key_source,
        provider=provider,
        model_name=model_name,
        input_tokens=in_tok,
        output_tokens=out_tok,
        cached_tokens=cache_tok,
        total_tokens=tot_tok,
        provider_requests=max(1, int(provider_requests or 1)),
        latency_ms=max(0, int(latency_ms or 0)),
        status=status,
        error_code=error_code,
        error_message=scrub_sensitive(error_message, extra_secret=extra_secret, max_len=500),
        page_context=page_context[:120] if page_context else None,
        prompt_preview=scrub_sensitive(prompt_preview, extra_secret=extra_secret, max_len=160),
        tool_calls=list(tool_calls or []),
        request_id=request_id[:64] if request_id else None,
    )

    if db is not None:
        db.add(row)
        await db.commit()
        return row

    async with database.SessionLocal() as session:
        session.add(row)
        await session.commit()
        return row
