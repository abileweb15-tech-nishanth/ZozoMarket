"""Centralized Super Admin API routes (/api/v1/admin/*)."""

from fastapi import APIRouter, Query, Request

from app.api.deps import DbSession, PageParams, SuperAdmin
from app.schemas.admin import (
    AdminAuditLogRead,
    AdminHealthRead,
    AdminMessageRead,
    AdminOverviewRead,
    AdminUserRead,
    AdminUserUpdate,
    AdminWorkspaceRead,
    AdminWorkspaceUpdate,
    PlatformSettingsRead,
    PlatformSettingsUpdate,
)
from app.schemas.common import ApiResponse, ListResponse, SuccessResponse
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["Super Admin"])


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    return request.client.host if request.client else None


@router.get("/overview", response_model=ApiResponse[AdminOverviewRead])
async def admin_overview(db: DbSession, _admin: SuperAdmin):
    return ApiResponse(data=AdminOverviewRead(**(await admin_service.get_overview(db))))


@router.get("/health", response_model=ApiResponse[AdminHealthRead])
async def admin_health(db: DbSession, _admin: SuperAdmin):
    return ApiResponse(data=AdminHealthRead(**(await admin_service.get_health(db))))


@router.get("/users", response_model=ListResponse[AdminUserRead])
async def list_users(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    q: str | None = Query(default=None, max_length=200),
    role: str | None = Query(default=None, max_length=32),
    is_active: bool | None = Query(default=None, alias="isActive"),
):
    rows, total = await admin_service.list_users(
        db, q=q, role=role, is_active=is_active, offset=page.offset, limit=page.limit
    )
    return page.response([AdminUserRead(**r) for r in rows], total)


@router.patch("/users/{user_id}", response_model=ApiResponse[AdminUserRead])
async def update_user(
    request: Request, db: DbSession, admin: SuperAdmin, user_id: str, body: AdminUserUpdate
):
    row = await admin_service.update_user(
        db, admin, user_id, body, ip_address=_client_ip(request)
    )
    return ApiResponse(data=AdminUserRead(**row))


@router.delete("/users/{user_id}", response_model=SuccessResponse)
async def delete_user(request: Request, db: DbSession, admin: SuperAdmin, user_id: str):
    await admin_service.delete_user(db, admin, user_id, ip_address=_client_ip(request))
    return SuccessResponse()


@router.get("/workspaces", response_model=ListResponse[AdminWorkspaceRead])
async def list_workspaces(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    q: str | None = Query(default=None, max_length=200),
):
    rows, total = await admin_service.list_workspaces(
        db, q=q, offset=page.offset, limit=page.limit
    )
    return page.response([AdminWorkspaceRead(**r) for r in rows], total)


@router.patch("/workspaces/{workspace_id}", response_model=ApiResponse[AdminWorkspaceRead])
async def update_workspace(
    request: Request,
    db: DbSession,
    admin: SuperAdmin,
    workspace_id: str,
    body: AdminWorkspaceUpdate,
):
    row = await admin_service.update_workspace(
        db, admin, workspace_id, body, ip_address=_client_ip(request)
    )
    return ApiResponse(data=AdminWorkspaceRead(**row))


@router.get("/messages", response_model=ListResponse[AdminMessageRead])
async def list_messages(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    q: str | None = Query(default=None, max_length=200),
    status_: str | None = Query(default=None, alias="status"),
):
    rows, total = await admin_service.list_messages(
        db, q=q, status=status_, offset=page.offset, limit=page.limit
    )
    return page.response([AdminMessageRead(**r) for r in rows], total)


@router.get("/settings", response_model=ApiResponse[PlatformSettingsRead])
async def get_settings(db: DbSession, _admin: SuperAdmin):
    row = await admin_service.get_platform_settings(db)
    return ApiResponse(
        data=PlatformSettingsRead(
            signup_enabled=row.signup_enabled,
            maintenance_mode=row.maintenance_mode,
            default_daily_send_limit=(
                row.default_daily_send_limit if row.default_daily_send_limit is not None else 10000
            ),
            announcement=row.announcement or "",
        )
    )


@router.patch("/settings", response_model=ApiResponse[PlatformSettingsRead])
async def update_settings(
    request: Request, db: DbSession, admin: SuperAdmin, body: PlatformSettingsUpdate
):
    row = await admin_service.update_platform_settings(
        db, admin, body, ip_address=_client_ip(request)
    )
    return ApiResponse(
        data=PlatformSettingsRead(
            signup_enabled=row.signup_enabled,
            maintenance_mode=row.maintenance_mode,
            default_daily_send_limit=(
                row.default_daily_send_limit if row.default_daily_send_limit is not None else 10000
            ),
            announcement=row.announcement or "",
        )
    )


@router.get("/audit-logs", response_model=ListResponse[AdminAuditLogRead])
async def list_audit_logs(
    db: DbSession,
    _admin: SuperAdmin,
    page: PageParams,
    action: str | None = Query(default=None, max_length=80),
):
    rows, total = await admin_service.list_audit_logs(
        db, action=action, offset=page.offset, limit=page.limit
    )
    return page.response(
        [
            AdminAuditLogRead(
                id=a.id,
                admin_user_id=a.admin_user_id,
                admin_email=a.admin_email,
                action=a.action,
                target_type=a.target_type,
                target_id=a.target_id,
                details=a.details or {},
                ip_address=a.ip_address,
                created_at=a.created_at,
            )
            for a in rows
        ],
        total,
    )
