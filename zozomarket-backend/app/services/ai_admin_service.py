"""Super Admin AI analytics, usage logging, configuration, and knowledge base management."""

from collections import defaultdict
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from sqlalchemy import case, desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.gateway import credit_period_start
from app.ai.knowledge.repository import get_kb_stats, sync_platform_docs
from app.ai.provider import (
    SUPPORTED_CREDIT_PERIODS,
    SUPPORTED_PROVIDERS,
    get_or_create_ai_settings,
    get_or_create_user_ai_config,
    resolve_runtime_config,
)
from app.core.exceptions import AppError, NotFoundError
from app.models.account import User, Workspace
from app.models.admin import AdminAuditLog
from app.models.ai import AIUsageLog, UserAIConfig
from app.schemas.ai import AdminAISettingsUpdate


async def _audit(
    db: AsyncSession,
    admin: User,
    action: str,
    *,
    target_type: str = "ai_settings",
    target_id: str | None = "default",
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    db.add(
        AdminAuditLog(
            admin_user_id=admin.id,
            admin_email=admin.email,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details or {},
            ip_address=ip_address,
        )
    )


async def get_ai_overview(db: AsyncSession, *, days: int = 30) -> dict[str, Any]:
    since = datetime.now(UTC) - timedelta(days=max(1, min(days, 365)))
    agg = (
        await db.execute(
            select(
                func.coalesce(func.sum(AIUsageLog.input_tokens), 0),
                func.coalesce(func.sum(AIUsageLog.output_tokens), 0),
                func.coalesce(func.sum(AIUsageLog.total_tokens), 0),
                func.count(AIUsageLog.id),
                func.coalesce(
                    func.sum(case((AIUsageLog.status == "success", 1), else_=0)), 0
                ),
                func.coalesce(
                    func.sum(case((AIUsageLog.status != "success", 1), else_=0)), 0
                ),
                func.coalesce(func.avg(AIUsageLog.latency_ms), 0),
            ).where(
                AIUsageLog.created_at >= since,
                AIUsageLog.key_source == "platform",
            )
        )
    ).one()

    total_reqs = int(agg[3] or 0)
    ok_reqs = int(agg[4] or 0)
    failed_reqs = int(agg[5] or 0)
    success_rate = round((ok_reqs / total_reqs) * 100, 1) if total_reqs else 100.0

    config = await resolve_runtime_config(db)
    kb = await get_kb_stats(db)

    return {
        "total_input_tokens": int(agg[0] or 0),
        "total_output_tokens": int(agg[1] or 0),
        "total_tokens": int(agg[2] or 0),
        "total_requests": total_reqs,
        "successful_requests": ok_reqs,
        "failed_requests": failed_reqs,
        "success_rate": success_rate,
        "avg_latency_ms": int(round(float(agg[6] or 0))),
        "active_provider": config.provider,
        "active_model": config.model_name,
        "ai_enabled": config.ai_enabled,
        "api_key_configured": config.api_key_configured,
        "kb_documents": kb.total_documents,
        "kb_chunks": kb.total_chunks,
    }


def _bucket_key(dt: datetime, granularity: Literal["daily", "weekly", "monthly"]) -> str:
    utc_dt = dt.astimezone(UTC) if dt.tzinfo else dt.replace(tzinfo=UTC)
    if granularity == "daily":
        return utc_dt.strftime("%Y-%m-%d")
    if granularity == "weekly":
        monday = utc_dt - timedelta(days=utc_dt.weekday())
        return monday.strftime("%Y-%m-%d")
    return utc_dt.strftime("%Y-%m")


async def get_usage_series(
    db: AsyncSession,
    *,
    granularity: Literal["daily", "weekly", "monthly"] = "daily",
) -> list[dict[str, Any]]:
    now = datetime.now(UTC)
    if granularity == "daily":
        window_days = 30
    elif granularity == "weekly":
        window_days = 84  # 12 weeks
    else:
        window_days = 365  # 12 months

    since = now - timedelta(days=window_days)
    rows = (
        await db.execute(
            select(
                AIUsageLog.created_at,
                AIUsageLog.input_tokens,
                AIUsageLog.output_tokens,
                AIUsageLog.total_tokens,
                AIUsageLog.status,
            )
            .where(
                AIUsageLog.created_at >= since,
                AIUsageLog.key_source == "platform",
            )
            .order_by(AIUsageLog.created_at.asc())
        )
    ).all()

    buckets: dict[str, dict[str, Any]] = defaultdict(
        lambda: {
            "input_tokens": 0,
            "output_tokens": 0,
            "total_tokens": 0,
            "requests": 0,
            "failed_requests": 0,
        }
    )

    # Pre-seed empty buckets so charts always show a clean continuous timeline
    if granularity == "daily":
        for offset in range(29, -1, -1):
            key = _bucket_key(now - timedelta(days=offset), "daily")
            _ = buckets[key]
    elif granularity == "weekly":
        for offset in range(11, -1, -1):
            key = _bucket_key(now - timedelta(weeks=offset), "weekly")
            _ = buckets[key]
    else:
        year, month = now.year, now.month
        for _i in range(12):
            key = f"{year:04d}-{month:02d}"
            _ = buckets[key]
            month -= 1
            if month == 0:
                month = 12
                year -= 1

    for created_at, in_t, out_t, tot_t, status in rows:
        key = _bucket_key(created_at, granularity)
        b = buckets[key]
        b["input_tokens"] += int(in_t or 0)
        b["output_tokens"] += int(out_t or 0)
        b["total_tokens"] += int(tot_t or 0)
        b["requests"] += 1
        if status != "success":
            b["failed_requests"] += 1

    return [
        {
            "bucket": key,
            "input_tokens": val["input_tokens"],
            "output_tokens": val["output_tokens"],
            "total_tokens": val["total_tokens"],
            "requests": val["requests"],
            "failed_requests": val["failed_requests"],
        }
        for key, val in sorted(buckets.items())
    ]


async def list_user_usage(
    db: AsyncSession,
    *,
    q: str | None = None,
    days: int = 30,
    offset: int = 0,
    limit: int = 25,
) -> tuple[list[dict[str, Any]], int]:
    config = await resolve_runtime_config(db)
    since = datetime.now(UTC) - timedelta(days=max(1, min(days, 365)))
    period_start = credit_period_start(config.credit_reset_period)

    user_stmt = (
        select(
            User.id.label("user_id"),
            User.name.label("user_name"),
            User.email.label("user_email"),
            User.workspace_id.label("workspace_id"),
            func.coalesce(Workspace.name, "Workspace").label("workspace_name"),
            UserAIConfig.token_limit.label("token_limit"),
            func.coalesce(UserAIConfig.key_source, "platform").label("key_source"),
            UserAIConfig.custom_api_key_encrypted.label("custom_api_key_encrypted"),
        )
        .outerjoin(Workspace, User.workspace_id == Workspace.id)
        .outerjoin(UserAIConfig, User.id == UserAIConfig.user_id)
        .where(User.role != "super_admin")
    )
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        user_stmt = user_stmt.where(
            or_(
                func.lower(User.name).like(like),
                func.lower(User.email).like(like),
                func.lower(func.coalesce(Workspace.name, "")).like(like),
            )
        )

    all_users = (await db.execute(user_stmt)).all()
    total = len(all_users)
    if not all_users:
        return [], 0

    user_ids = [r.user_id for r in all_users]

    # Window usage stats (last N days) — platform requests/tokens only; BYOK tracked separately
    usage_rows = (
        await db.execute(
            select(
                AIUsageLog.user_id,
                func.coalesce(
                    func.sum(case((AIUsageLog.key_source == "platform", 1), else_=0)), 0
                ).label("total_requests"),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                (AIUsageLog.key_source == "platform")
                                & (AIUsageLog.status != "success"),
                                1,
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label("failed_requests"),
                func.coalesce(
                    func.sum(
                        case(
                            (AIUsageLog.key_source == "platform", AIUsageLog.input_tokens),
                            else_=0,
                        )
                    ),
                    0,
                ).label("input_tokens"),
                func.coalesce(
                    func.sum(
                        case(
                            (AIUsageLog.key_source == "platform", AIUsageLog.output_tokens),
                            else_=0,
                        )
                    ),
                    0,
                ).label("output_tokens"),
                func.coalesce(
                    func.sum(
                        case(
                            (AIUsageLog.key_source == "platform", AIUsageLog.total_tokens),
                            else_=0,
                        )
                    ),
                    0,
                ).label("total_tokens"),
                func.coalesce(
                    func.sum(
                        case((AIUsageLog.key_source == "byok", AIUsageLog.total_tokens), else_=0)
                    ),
                    0,
                ).label("byok_tokens_used"),
                func.max(AIUsageLog.created_at).label("last_used_at"),
            )
            .where(AIUsageLog.user_id.in_(user_ids), AIUsageLog.created_at >= since)
            .group_by(AIUsageLog.user_id)
        )
    ).all()
    usage_map = {r.user_id: r for r in usage_rows}

    # Platform credits used in current credit reset period
    plat_conds = [AIUsageLog.user_id.in_(user_ids), AIUsageLog.key_source == "platform"]
    if period_start is not None:
        plat_conds.append(AIUsageLog.created_at >= period_start)
    plat_rows = (
        await db.execute(
            select(
                AIUsageLog.user_id,
                func.coalesce(func.sum(AIUsageLog.total_tokens), 0).label("plat_tokens"),
            )
            .where(*plat_conds)
            .group_by(AIUsageLog.user_id)
        )
    ).all()
    plat_map = {r.user_id: int(r.plat_tokens or 0) for r in plat_rows}

    assembled: list[dict[str, Any]] = []
    for u in all_users:
        st = usage_map.get(u.user_id)
        eff_limit = (
            u.token_limit if u.token_limit is not None else config.default_daily_token_limit
        )
        assembled.append(
            {
                "user_id": u.user_id,
                "user_name": u.user_name,
                "user_email": u.user_email,
                "workspace_id": u.workspace_id,
                "workspace_name": u.workspace_name,
                "total_requests": int(st.total_requests or 0) if st else 0,
                "failed_requests": int(st.failed_requests or 0) if st else 0,
                "input_tokens": int(st.input_tokens or 0) if st else 0,
                "output_tokens": int(st.output_tokens or 0) if st else 0,
                "total_tokens": int(st.total_tokens or 0) if st else 0,
                "platform_tokens_used": plat_map.get(u.user_id, 0),
                "byok_tokens_used": int(st.byok_tokens_used or 0) if st else 0,
                "token_limit": u.token_limit,
                "effective_token_limit": max(0, int(eff_limit or 0)),
                "key_source": u.key_source or "platform",
                "has_own_key": bool(u.custom_api_key_encrypted),
                "last_used_at": st.last_used_at if st else None,
            }
        )

    assembled.sort(key=lambda r: (r["total_tokens"], r["total_requests"]), reverse=True)
    return assembled[offset : offset + limit], total


async def update_user_ai_limit(
    db: AsyncSession,
    admin: User,
    user_id: str,
    token_limit: int | None,
    *,
    ip_address: str | None = None,
) -> dict[str, Any]:
    target = await db.get(User, user_id)
    if target is None:
        raise NotFoundError("User not found")
    cfg = await get_or_create_user_ai_config(db, target.id, target.workspace_id)
    cfg.token_limit = token_limit
    await _audit(
        db,
        admin,
        "ai.user_limit.update",
        target_type="user",
        target_id=target.id,
        details={"email": target.email, "token_limit": token_limit},
        ip_address=ip_address,
    )
    await db.commit()
    rows, _ = await list_user_usage(db, q=target.email, offset=0, limit=5)
    for row in rows:
        if row["user_id"] == target.id:
            return row
    raise NotFoundError("User not found")


async def list_usage_logs(
    db: AsyncSession,
    *,
    status: str | None = None,
    errors_only: bool = False,
    provider: str | None = None,
    feature: str | None = None,
    q: str | None = None,
    offset: int = 0,
    limit: int = 25,
) -> tuple[list[dict[str, Any]], int]:
    stmt = (
        select(
            AIUsageLog,
            func.coalesce(User.email, "system").label("user_email"),
            func.coalesce(Workspace.name, "Workspace").label("workspace_name"),
        )
        .outerjoin(User, AIUsageLog.user_id == User.id)
        .outerjoin(Workspace, AIUsageLog.workspace_id == Workspace.id)
    )

    conditions = []
    if errors_only:
        conditions.append(AIUsageLog.status != "success")
    elif status and status.strip():
        conditions.append(AIUsageLog.status == status.strip())
    if provider and provider.strip():
        conditions.append(AIUsageLog.provider == provider.strip().lower())
    if feature and feature.strip():
        conditions.append(AIUsageLog.feature == feature.strip())
    if q and q.strip():
        like = f"%{q.strip().lower()}%"
        conditions.append(
            or_(
                func.lower(func.coalesce(User.email, "")).like(like),
                func.lower(func.coalesce(Workspace.name, "")).like(like),
                func.lower(func.coalesce(AIUsageLog.model_name, "")).like(like),
                func.lower(func.coalesce(AIUsageLog.error_message, "")).like(like),
                func.lower(func.coalesce(AIUsageLog.prompt_preview, "")).like(like),
            )
        )

    if conditions:
        stmt = stmt.where(*conditions)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = int((await db.execute(count_stmt)).scalar_one() or 0)

    rows = (
        await db.execute(
            stmt.order_by(AIUsageLog.created_at.desc()).offset(offset).limit(limit)
        )
    ).all()

    items = [
        {
            "id": log.id,
            "workspace_id": log.workspace_id,
            "workspace_name": ws_name,
            "user_id": log.user_id,
            "user_email": u_email,
            "conversation_id": log.conversation_id,
            "feature": log.feature,
            "key_source": log.key_source or "platform",
            "provider": log.provider,
            "model_name": log.model_name,
            "input_tokens": log.input_tokens,
            "output_tokens": log.output_tokens,
            "cached_tokens": log.cached_tokens,
            "total_tokens": log.total_tokens,
            "provider_requests": log.provider_requests,
            "latency_ms": log.latency_ms,
            "status": log.status,
            "error_code": log.error_code,
            "error_message": log.error_message,
            "page_context": log.page_context,
            "prompt_preview": log.prompt_preview,
            "tool_calls": log.tool_calls or [],
            "request_id": log.request_id,
            "created_at": log.created_at,
        }
        for log, u_email, ws_name in rows
    ]
    return items, total


async def get_admin_ai_settings(db: AsyncSession) -> dict[str, Any]:
    config = await resolve_runtime_config(db)
    kb = await get_kb_stats(db)
    return {
        "ai_enabled": config.ai_enabled,
        "provider": config.provider,
        "model_name": config.model_name,
        "embedding_model": config.embedding_model,
        "temperature": config.temperature,
        "max_output_tokens": config.max_output_tokens,
        "rate_limit_per_minute": config.rate_limit_per_minute,
        "default_daily_token_limit": config.default_daily_token_limit,
        "credit_reset_period": config.credit_reset_period,
        "api_key_configured": config.api_key_configured,
        "supported_providers": list(SUPPORTED_PROVIDERS),
        "kb_documents": kb.total_documents,
        "kb_chunks": kb.total_chunks,
        "kb_embedded_chunks": kb.embedded_chunks,
        "kb_last_indexed_at": kb.last_indexed_at,
    }


async def update_admin_ai_settings(
    db: AsyncSession,
    admin: User,
    body: AdminAISettingsUpdate,
    *,
    ip_address: str | None = None,
) -> dict[str, Any]:
    row = await get_or_create_ai_settings(db)
    changes: dict[str, Any] = {}

    if body.provider is not None:
        normalized = body.provider.lower().strip()
        if normalized not in SUPPORTED_PROVIDERS:
            raise AppError(
                f"Unsupported provider '{normalized}'. Choose one of: {', '.join(SUPPORTED_PROVIDERS)}.",
                code="validation_error",
            )
        row.provider = normalized
        changes["provider"] = normalized

    if body.credit_reset_period is not None:
        if body.credit_reset_period not in SUPPORTED_CREDIT_PERIODS:
            raise AppError(
                f"Unsupported credit reset period '{body.credit_reset_period}'.",
                code="validation_error",
            )
        row.credit_reset_period = body.credit_reset_period
        changes["credit_reset_period"] = body.credit_reset_period

    for field in (
        "ai_enabled",
        "model_name",
        "embedding_model",
        "temperature",
        "max_output_tokens",
        "rate_limit_per_minute",
        "default_daily_token_limit",
    ):
        val = getattr(body, field)
        if val is not None:
            setattr(row, field, val)
            changes[field] = val

    if changes:
        await _audit(
            db,
            admin,
            "ai.settings.update",
            details=changes,
            ip_address=ip_address,
        )
        await db.commit()

    return await get_admin_ai_settings(db)


async def reindex_knowledge_base(
    db: AsyncSession,
    admin: User,
    *,
    force: bool = False,
    ip_address: str | None = None,
) -> dict[str, int]:
    config = await resolve_runtime_config(db)
    result = await sync_platform_docs(db, config, force=force)
    await _audit(
        db,
        admin,
        "ai.knowledge.reindex",
        target_type="ai_knowledge_base",
        target_id="platform_docs",
        details={
            "force": force,
            "documents_scanned": result.documents_scanned,
            "documents_updated": result.documents_updated,
            "chunks_created": result.chunks_created,
            "embedded_chunks": result.embedded_chunks,
        },
        ip_address=ip_address,
    )
    await db.commit()
    return {
        "documents_scanned": result.documents_scanned,
        "documents_updated": result.documents_updated,
        "chunks_created": result.chunks_created,
        "embedded_chunks": result.embedded_chunks,
    }
