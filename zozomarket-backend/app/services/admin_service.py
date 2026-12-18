"""Cross-workspace Super Admin queries, moderation actions, and audit logging."""

import datetime as dt
from typing import Any

from sqlalchemy import func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import InvalidStateError, NotFoundError
from app.core.security import hash_password
from app.models.account import User, Workspace
from app.models.admin import AdminAuditLog, PlatformSetting
from app.models.automation import Automation, AutomationStatus
from app.models.base import utcnow
from app.models.campaign import Campaign
from app.models.contact import Contact
from app.models.message import EmailMessage, MessageStatus
from app.schemas.admin import (
    AdminUserUpdate,
    AdminWorkspaceUpdate,
    PlatformSettingsUpdate,
)
from app.services.query import ilike, paginate

_ALL_WS = {"include_all_workspaces": True}


async def record_audit(
    session: AsyncSession,
    admin: User,
    action: str,
    target_type: str,
    target_id: str | None = None,
    *,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    session.add(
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


async def _workspace_names(session: AsyncSession) -> dict[str, str]:
    rows = (await session.execute(select(Workspace.id, Workspace.name))).all()
    return {wid: name for wid, name in rows}


async def get_overview(session: AsyncSession) -> dict[str, Any]:
    total_users = await session.scalar(select(func.count(User.id))) or 0
    active_users = (
        await session.scalar(select(func.count(User.id)).where(User.is_active.is_(True))) or 0
    )
    total_workspaces = await session.scalar(select(func.count(Workspace.id))) or 0
    suspended_workspaces = (
        await session.scalar(
            select(func.count(Workspace.id)).where(Workspace.is_suspended.is_(True))
        )
        or 0
    )
    aws_configured = (
        await session.scalar(
            select(func.count(Workspace.id)).where(
                Workspace.aws_access_key_id.is_not(None),
                Workspace.aws_secret_access_key.is_not(None),
            )
        )
        or 0
    )
    total_contacts = (
        await session.scalar(select(func.count(Contact.id)).execution_options(**_ALL_WS)) or 0
    )
    total_campaigns = (
        await session.scalar(select(func.count(Campaign.id)).execution_options(**_ALL_WS)) or 0
    )
    active_automations = (
        await session.scalar(
            select(func.count(Automation.id))
            .where(Automation.status == AutomationStatus.ACTIVE)
            .execution_options(**_ALL_WS)
        )
        or 0
    )

    sent = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(EmailMessage.status.not_in([MessageStatus.QUEUED, MessageStatus.FAILED]))
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    bounced = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(EmailMessage.status == MessageStatus.BOUNCED)
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    complained = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(
                or_(
                    EmailMessage.status == MessageStatus.COMPLAINED,
                    EmailMessage.complained_at.is_not(None),
                )
            )
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    opened = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(
                EmailMessage.first_opened_at.is_not(None),
                EmailMessage.is_bot_suspected.is_(False),
            )
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    clicked = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(EmailMessage.first_clicked_at.is_not(None))
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    delivered = max(0, sent - bounced)
    delivery_rate = round(delivered * 100 / sent, 1) if sent else 0.0
    open_rate = round(opened * 100 / delivered, 1) if delivered else 0.0
    bounce_rate = round(bounced * 100 / sent, 1) if sent else 0.0

    return {
        "total_users": int(total_users),
        "active_users": int(active_users),
        "total_workspaces": int(total_workspaces),
        "suspended_workspaces": int(suspended_workspaces),
        "aws_configured_workspaces": int(aws_configured),
        "total_contacts": int(total_contacts),
        "total_campaigns": int(total_campaigns),
        "active_automations": int(active_automations),
        "emails_sent": int(sent),
        "emails_delivered": int(delivered),
        "emails_opened": int(opened),
        "emails_clicked": int(clicked),
        "emails_bounced": int(bounced),
        "emails_complained": int(complained),
        "delivery_rate": delivery_rate,
        "open_rate": open_rate,
        "bounce_rate": bounce_rate,
    }


async def get_health(session: AsyncSession) -> dict[str, Any]:
    db_ok = True
    try:
        await session.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    total_audit = await session.scalar(select(func.count(AdminAuditLog.id))) or 0
    since = utcnow() - dt.timedelta(hours=24)
    failed_24h = (
        await session.scalar(
            select(func.count(EmailMessage.id))
            .where(
                EmailMessage.status == MessageStatus.FAILED,
                EmailMessage.created_at >= since,
            )
            .execution_options(**_ALL_WS)
        )
        or 0
    )
    return {
        "database_ok": db_ok,
        "environment": settings.ENVIRONMENT,
        "task_backend": settings.TASK_BACKEND,
        "scheduler_enabled": settings.SCHEDULER_ENABLED,
        "sqs_worker_enabled": settings.SQS_WORKER_ENABLED,
        "email_provider": settings.EMAIL_PROVIDER,
        "total_audit_logs": int(total_audit),
        "failed_messages_24h": int(failed_24h),
    }


async def list_users(
    session: AsyncSession,
    *,
    q: str | None = None,
    role: str | None = None,
    is_active: bool | None = None,
    offset: int = 0,
    limit: int = 50,
) -> tuple[list[dict[str, Any]], int]:
    stmt = select(User).order_by(User.created_at.desc())
    if q:
        stmt = stmt.where(or_(ilike(User.email, q), ilike(User.name, q)))
    if role:
        stmt = stmt.where(User.role == role)
    if is_active is not None:
        stmt = stmt.where(User.is_active.is_(is_active))
    users, total = await paginate(session, stmt, offset=offset, limit=limit)
    rows = [
        {
            "id": u.id,
            "email": u.email,
            "name": u.name,
            "role": u.role,
            "is_active": u.is_active,
            "workspace_id": u.workspace_id,
            "workspace_name": u.workspace.name if u.workspace else "",
            "workspace_suspended": bool(u.workspace.is_suspended) if u.workspace else False,
            "aws_configured": bool(
                u.workspace
                and u.workspace.aws_access_key_id
                and u.workspace.aws_secret_access_key
            ),
            "last_login_at": u.last_login_at,
            "created_at": u.created_at,
        }
        for u in users
    ]
    return rows, total


async def update_user(
    session: AsyncSession,
    admin: User,
    user_id: str,
    data: AdminUserUpdate,
    ip_address: str | None = None,
) -> dict[str, Any]:
    target = await session.get(User, user_id)
    if target is None:
        raise NotFoundError("User not found")
    if target.id == admin.id and data.is_active is False:
        raise InvalidStateError("You cannot suspend your own Super Admin account")
    if target.id == admin.id and data.role == "user":
        raise InvalidStateError("You cannot demote your own Super Admin account")

    changed: dict[str, Any] = {}
    if data.name is not None:
        target.name = data.name.strip()
        changed["name"] = target.name
    if data.is_active is not None:
        target.is_active = data.is_active
        changed["is_active"] = data.is_active
    if data.role is not None:
        target.role = data.role
        changed["role"] = data.role
    if data.new_password:
        target.password_hash = hash_password(data.new_password)
        changed["password_reset"] = True

    await record_audit(
        session,
        admin,
        "user.update",
        "user",
        target.id,
        details={"email": target.email, **changed},
        ip_address=ip_address,
    )
    await session.commit()
    await session.refresh(target)
    return {
        "id": target.id,
        "email": target.email,
        "name": target.name,
        "role": target.role,
        "is_active": target.is_active,
        "workspace_id": target.workspace_id,
        "workspace_name": target.workspace.name if target.workspace else "",
        "workspace_suspended": bool(target.workspace.is_suspended) if target.workspace else False,
        "aws_configured": bool(
            target.workspace
            and target.workspace.aws_access_key_id
            and target.workspace.aws_secret_access_key
        ),
        "last_login_at": target.last_login_at,
        "created_at": target.created_at,
    }


async def delete_user(
    session: AsyncSession, admin: User, user_id: str, ip_address: str | None = None
) -> None:
    target = await session.get(User, user_id)
    if target is None:
        raise NotFoundError("User not found")
    if target.id == admin.id:
        raise InvalidStateError("You cannot delete your own Super Admin account")
    email = target.email
    wid = target.workspace_id
    await record_audit(
        session,
        admin,
        "user.delete",
        "user",
        user_id,
        details={"email": email, "workspace_id": wid},
        ip_address=ip_address,
    )
    await session.delete(target)
    await session.commit()


async def _workspace_metrics(
    session: AsyncSession, wids: list[str]
) -> tuple[
    dict[str, User],
    dict[str, int],
    dict[str, int],
    dict[str, int],
    dict[str, int],
]:
    owners: dict[str, User] = {}
    contact_counts: dict[str, int] = {}
    camp_counts: dict[str, int] = {}
    auto_counts: dict[str, int] = {}
    sent_counts: dict[str, int] = {}
    if not wids:
        return owners, contact_counts, camp_counts, auto_counts, sent_counts

    for u in await session.scalars(
        select(User).where(User.workspace_id.in_(wids)).order_by(User.created_at.asc())
    ):
        owners.setdefault(u.workspace_id, u)
    for wid, cnt in (
        await session.execute(
            select(Contact.workspace_id, func.count(Contact.id))
            .where(Contact.workspace_id.in_(wids))
            .group_by(Contact.workspace_id)
            .execution_options(**_ALL_WS)
        )
    ).all():
        contact_counts[wid] = int(cnt or 0)
    for wid, cnt, sent_sum in (
        await session.execute(
            select(
                Campaign.workspace_id,
                func.count(Campaign.id),
                func.coalesce(func.sum(Campaign.sent_count), 0),
            )
            .where(Campaign.workspace_id.in_(wids))
            .group_by(Campaign.workspace_id)
            .execution_options(**_ALL_WS)
        )
    ).all():
        camp_counts[wid] = int(cnt or 0)
        sent_counts[wid] = int(sent_sum or 0)
    for wid, cnt in (
        await session.execute(
            select(Automation.workspace_id, func.count(Automation.id))
            .where(Automation.workspace_id.in_(wids))
            .group_by(Automation.workspace_id)
            .execution_options(**_ALL_WS)
        )
    ).all():
        auto_counts[wid] = int(cnt or 0)

    return owners, contact_counts, camp_counts, auto_counts, sent_counts


async def list_workspaces(
    session: AsyncSession, q: str | None = None, offset: int = 0, limit: int = 50
) -> tuple[list[dict[str, Any]], int]:
    stmt = select(Workspace).order_by(Workspace.created_at.desc())
    if q:
        stmt = stmt.where(or_(ilike(Workspace.name, q), ilike(Workspace.from_email, q)))
    workspaces, total = await paginate(session, stmt, offset=offset, limit=limit)
    wids = [w.id for w in workspaces]
    owners, contact_counts, camp_counts, auto_counts, sent_counts = await _workspace_metrics(
        session, wids
    )

    platform = await get_platform_settings(session)
    default_limit = (
        platform.default_daily_send_limit if platform.default_daily_send_limit is not None else 10000
    )

    rows = []
    for w in workspaces:
        owner = owners.get(w.id)
        rows.append(
            {
                "id": w.id,
                "name": w.name,
                "owner_email": owner.email if owner else None,
                "owner_name": owner.name if owner else None,
                "timezone": w.timezone,
                "from_email": w.from_email,
                "aws_region": w.aws_region,
                "aws_configured": bool(w.aws_access_key_id and w.aws_secret_access_key),
                "is_suspended": w.is_suspended,
                "daily_send_limit": (
                    w.daily_send_limit if w.daily_send_limit is not None else default_limit
                ),
                "contacts_count": contact_counts.get(w.id, 0),
                "campaigns_count": camp_counts.get(w.id, 0),
                "automations_count": auto_counts.get(w.id, 0),
                "emails_sent": sent_counts.get(w.id, 0),
                "created_at": w.created_at,
            }
        )
    return rows, total


async def update_workspace(
    session: AsyncSession,
    admin: User,
    workspace_id: str,
    data: AdminWorkspaceUpdate,
    ip_address: str | None = None,
) -> dict[str, Any]:
    ws = await session.get(Workspace, workspace_id)
    if ws is None:
        raise NotFoundError("Workspace not found")
    if workspace_id == admin.workspace_id and data.is_suspended is True:
        raise InvalidStateError("You cannot suspend your own Super Admin workspace")

    changed: dict[str, Any] = {}
    if data.is_suspended is not None:
        ws.is_suspended = data.is_suspended
        changed["is_suspended"] = data.is_suspended
    if "daily_send_limit" in data.model_fields_set:
        ws.daily_send_limit = data.daily_send_limit
        changed["daily_send_limit"] = data.daily_send_limit

    await record_audit(
        session,
        admin,
        "workspace.update",
        "workspace",
        ws.id,
        details={"name": ws.name, **changed},
        ip_address=ip_address,
    )
    await session.commit()
    await session.refresh(ws)
    owners, contact_counts, camp_counts, auto_counts, sent_counts = await _workspace_metrics(
        session, [ws.id]
    )
    owner = owners.get(ws.id)
    platform = await get_platform_settings(session)
    default_limit = (
        platform.default_daily_send_limit if platform.default_daily_send_limit is not None else 10000
    )
    return {
        "id": ws.id,
        "name": ws.name,
        "owner_email": owner.email if owner else None,
        "owner_name": owner.name if owner else None,
        "timezone": ws.timezone,
        "from_email": ws.from_email,
        "aws_region": ws.aws_region,
        "aws_configured": bool(ws.aws_access_key_id and ws.aws_secret_access_key),
        "is_suspended": ws.is_suspended,
        "daily_send_limit": ws.daily_send_limit if ws.daily_send_limit is not None else default_limit,
        "contacts_count": contact_counts.get(ws.id, 0),
        "campaigns_count": camp_counts.get(ws.id, 0),
        "automations_count": auto_counts.get(ws.id, 0),
        "emails_sent": sent_counts.get(ws.id, 0),
        "created_at": ws.created_at,
    }


async def list_messages(
    session: AsyncSession,
    *,
    q: str | None = None,
    status: str | None = None,
    offset: int = 0,
    limit: int = 50,
) -> tuple[list[dict[str, Any]], int]:
    stmt = (
        select(EmailMessage)
        .order_by(EmailMessage.created_at.desc())
        .execution_options(**_ALL_WS)
    )
    if q:
        stmt = stmt.where(or_(ilike(EmailMessage.to_email, q), ilike(EmailMessage.subject, q)))
    if status:
        normalized = status.strip().lower()
        if normalized == "opened":
            stmt = stmt.where(
                EmailMessage.first_opened_at.is_not(None),
                EmailMessage.is_bot_suspected.is_(False),
            )
        elif normalized == "clicked":
            stmt = stmt.where(EmailMessage.first_clicked_at.is_not(None))
        else:
            try:
                enum_status = MessageStatus(normalized)
            except ValueError:
                return [], 0
            stmt = stmt.where(EmailMessage.status == enum_status)

    items, total = await paginate(session, stmt, offset=offset, limit=limit)
    ws_names = await _workspace_names(session)
    return [
        {
            "id": m.id,
            "workspace_id": m.workspace_id,
            "workspace_name": ws_names.get(m.workspace_id, "Workspace"),
            "campaign_id": m.campaign_id,
            "automation_id": m.automation_id,
            "to_email": m.to_email,
            "subject": m.subject,
            "status": m.status.value,
            "bounce_type": m.bounce_type,
            "error": m.error,
            "sent_at": m.sent_at,
            "opened_at": m.first_opened_at if not m.is_bot_suspected else None,
            "clicked_at": m.first_clicked_at,
            "bounced_at": m.bounced_at,
            "complained_at": m.complained_at,
            "created_at": m.created_at,
        }
        for m in items
    ], total


async def get_platform_settings(session: AsyncSession) -> PlatformSetting:
    row = await session.scalar(select(PlatformSetting).where(PlatformSetting.key == "default"))
    if row is None:
        row = PlatformSetting(
            key="default",
            signup_enabled=settings.SIGNUP_ENABLED,
            maintenance_mode=False,
            default_daily_send_limit=10000,
            announcement="",
        )
        session.add(row)
        await session.commit()
        await session.refresh(row)
    return row


async def update_platform_settings(
    session: AsyncSession,
    admin: User,
    data: PlatformSettingsUpdate,
    ip_address: str | None = None,
) -> PlatformSetting:
    row = await get_platform_settings(session)
    changed: dict[str, Any] = {}
    if data.signup_enabled is not None:
        row.signup_enabled = data.signup_enabled
        changed["signup_enabled"] = data.signup_enabled
    if data.maintenance_mode is not None:
        row.maintenance_mode = data.maintenance_mode
        changed["maintenance_mode"] = data.maintenance_mode
    if "default_daily_send_limit" in data.model_fields_set and data.default_daily_send_limit is not None:
        row.default_daily_send_limit = data.default_daily_send_limit
        changed["default_daily_send_limit"] = data.default_daily_send_limit
    if data.announcement is not None:
        row.announcement = data.announcement.strip()
        changed["announcement"] = row.announcement
    await record_audit(
        session,
        admin,
        "platform.update_settings",
        "platform_settings",
        row.id,
        details=changed,
        ip_address=ip_address,
    )
    await session.commit()
    await session.refresh(row)
    from app.services.auth_service import invalidate_platform_config_cache

    invalidate_platform_config_cache()
    return row


async def list_audit_logs(
    session: AsyncSession, *, action: str | None = None, offset: int = 0, limit: int = 50
) -> tuple[list[AdminAuditLog], int]:
    stmt = select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc())
    if action:
        stmt = stmt.where(ilike(AdminAuditLog.action, action))
    return await paginate(session, stmt, offset=offset, limit=limit)
