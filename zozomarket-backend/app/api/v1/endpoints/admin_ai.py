"""Super Admin AI Management API routes (/api/v1/admin/ai/*)."""

from typing import Literal

from fastapi import APIRouter, Query, Request

from app.api.deps import DbSession, PageParams, SuperAdmin
from app.schemas.ai import (
    AdminAIOverviewRead,
    AdminAISettingsRead,
    AdminAISettingsUpdate,
    AdminAIUsageLogRead,
    AdminAIUsagePoint,
    AdminAIUserLimitUpdate,
    AdminAIUserUsageRead,
    AdminKBReindexRead,
)
from app.schemas.common import ApiResponse, ListResponse
from app.services import ai_admin_service

router = APIRouter(prefix="/admin/ai", tags=["Super Admin AI"])


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host if request.client else None


@router.get("/overview", response_model=ApiResponse[AdminAIOverviewRead])
async def ai_overview(
    db: DbSession,
    _admin: SuperAdmin,
    days: int = Query(default=30, ge=1, le=365),
):
    data = await ai_admin_service.get_ai_overview(db, days=days)
    return ApiResponse(data=AdminAIOverviewRead(**data))


@router.get("/usage-series", response_model=ApiResponse[list[AdminAIUsagePoint]])
async def ai_usage_series(
    db: DbSession,
    _admin: SuperAdmin,
    granularity: Literal["daily", "weekly", "monthly"] = Query(default="daily"),
):
    rows = await ai_admin_service.get_usage_series(db, granularity=granularity)
    return ApiResponse(data=[AdminAIUsagePoint(**r) for r in rows])


@router.get("/users", response_model=ListResponse[AdminAIUserUsageRead])
async def ai_user_usage(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    q: str | None = Query(default=None, max_length=200),
    days: int = Query(default=30, ge=1, le=365),
):
    rows, total = await ai_admin_service.list_user_usage(
        db, q=q, days=days, offset=page.offset, limit=page.limit
    )
    return page.response([AdminAIUserUsageRead(**r) for r in rows], total)


@router.patch("/users/{user_id}/limit", response_model=ApiResponse[AdminAIUserUsageRead])
async def update_user_limit(
    request: Request,
    db: DbSession,
    admin: SuperAdmin,
    user_id: str,
    body: AdminAIUserLimitUpdate,
):
    row = await ai_admin_service.update_user_ai_limit(
        db, admin, user_id, body.token_limit, ip_address=_client_ip(request)
    )
    return ApiResponse(data=AdminAIUserUsageRead(**row))


@router.get("/logs", response_model=ListResponse[AdminAIUsageLogRead])
async def ai_usage_logs(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    status_: str | None = Query(default=None, alias="status", max_length=24),
    errors_only: bool = Query(default=False, alias="errorsOnly"),
    provider: str | None = Query(default=None, max_length=64),
    feature: str | None = Query(default=None, max_length=64),
    q: str | None = Query(default=None, max_length=200),
):
    rows, total = await ai_admin_service.list_usage_logs(
        db,
        status=status_,
        errors_only=errors_only,
        provider=provider,
        feature=feature,
        q=q,
        offset=page.offset,
        limit=page.limit,
    )
    return page.response([AdminAIUsageLogRead(**r) for r in rows], total)


@router.get("/settings", response_model=ApiResponse[AdminAISettingsRead])
async def get_ai_settings(db: DbSession, _admin: SuperAdmin):
    data = await ai_admin_service.get_admin_ai_settings(db)
    return ApiResponse(data=AdminAISettingsRead(**data))


@router.patch("/settings", response_model=ApiResponse[AdminAISettingsRead])
async def update_ai_settings(
    request: Request,
    db: DbSession,
    admin: SuperAdmin,
    body: AdminAISettingsUpdate,
):
    data = await ai_admin_service.update_admin_ai_settings(
        db, admin, body, ip_address=_client_ip(request)
    )
    return ApiResponse(data=AdminAISettingsRead(**data))


@router.post("/knowledge/reindex", response_model=ApiResponse[AdminKBReindexRead])
async def reindex_kb(
    request: Request,
    db: DbSession,
    admin: SuperAdmin,
    force: bool = Query(default=False),
):
    data = await ai_admin_service.reindex_knowledge_base(
        db, admin, force=force, ip_address=_client_ip(request)
    )
    return ApiResponse(data=AdminKBReindexRead(**data))
