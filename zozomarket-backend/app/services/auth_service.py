"""Signup, login, and profile for a single workspace per account."""

import time

from fastapi import UploadFile
from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    AppError,
    ConflictError,
    ForbiddenError,
    ServiceUnavailableError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
    read_refresh_token,
    verify_password,
)
from app.models.account import User, Workspace
from app.models.admin import PlatformSetting
from app.models.base import utcnow
from app.models.media import MediaAsset, MediaType
from app.schemas.auth import AuthSession, LoginRequest, ProfileUpdate, SignupRequest, UserRead
from app.services import media_service
from app.services.aws_credentials import (
    clear_aws_caches,
    evict_workspace_credentials,
    set_aws_credentials_cache,
)
from app.services.aws_provisioner import build_workspace_aws_prefix
from app.services.media_service import get_storage


def _session(user: User) -> AuthSession:
    return AuthSession(
        access_token=create_access_token(user.id, user.workspace_id, role=user.role),
        refresh_token=create_refresh_token(user.id),
        expires_in=settings.ACCESS_TOKEN_MINUTES * 60,
        user=UserRead.from_user(user),
    )


def _normalize_email(email: str) -> str:
    return email.strip().lower()


async def signup(session: AsyncSession, data: SignupRequest) -> AuthSession:
    email = _normalize_email(data.email)
    existing = await session.scalar(select(User.id).where(User.email == email))
    if existing:
        raise ConflictError("An account with this email already exists")
    workspace = Workspace(
        name=data.workspace_name.strip(),
        website=data.website.strip() if data.website else None,
        timezone=data.timezone,
        mailing_address=data.mailing_address.strip(),
        from_name=data.from_name.strip(),
        from_email=str(data.from_email).strip().lower(),
        reply_to=str(data.reply_to).strip().lower() if data.reply_to else None,
        aws_resource_prefix=build_workspace_aws_prefix(data.workspace_name),
    )
    session.add(workspace)
    await session.flush()
    user = User(
        email=email,
        name=data.name.strip(),
        password_hash=hash_password(data.password),
        workspace_id=workspace.id,
    )
    session.add(user)
    await session.flush()
    workspace.owner_id = user.id
    await session.commit()
    await session.refresh(user)
    set_aws_credentials_cache(None, workspace.id)
    return _session(user)


_PLATFORM_CFG_TTL = 15.0
_PLATFORM_CFG_CACHE: tuple[float, tuple[bool, bool, str]] | None = None


def invalidate_platform_config_cache() -> None:
    """Clear the cached public platform config (called after admin updates settings)."""
    global _PLATFORM_CFG_CACHE
    _PLATFORM_CFG_CACHE = None


async def get_platform_public_config(session: AsyncSession) -> tuple[bool, bool, str]:
    """Return (signup_enabled, maintenance_mode, announcement) from platform settings."""
    global _PLATFORM_CFG_CACHE
    now = time.monotonic()
    if _PLATFORM_CFG_CACHE is not None and (now - _PLATFORM_CFG_CACHE[0]) < _PLATFORM_CFG_TTL:
        return _PLATFORM_CFG_CACHE[1]
    row = await session.scalar(select(PlatformSetting).where(PlatformSetting.key == "default"))
    if row is not None:
        result = (
            bool(row.signup_enabled),
            bool(row.maintenance_mode),
            (row.announcement or "").strip(),
        )
    else:
        result = (bool(settings.SIGNUP_ENABLED), False, "")
    _PLATFORM_CFG_CACHE = (now, result)
    return result


async def is_signup_enabled(session: AsyncSession) -> bool:
    signup_enabled, _, _ = await get_platform_public_config(session)
    return signup_enabled


async def is_maintenance_mode(session: AsyncSession) -> bool:
    _, maintenance_mode, _ = await get_platform_public_config(session)
    return maintenance_mode


async def ensure_super_admin(session: AsyncSession) -> User:
    """Ensure the configured Super Admin user & platform settings row exist (idempotent)."""
    email = _normalize_email(settings.SUPER_ADMIN_EMAIL)
    # Keep only the configured Super Admin account as super_admin without touching user workspaces.
    await session.execute(
        update(User)
        .where(User.role == "super_admin", User.email != email)
        .values(role="user")
    )
    user = await session.scalar(select(User).where(User.email == email))
    if user is None:
        ws = Workspace(
            name="ZozoMarket Admin",
            timezone="UTC",
            mailing_address="ZozoMarket Platform Administration",
            from_name=settings.EMAIL_FROM_NAME or "ZozoMarket",
            from_email=email,
        )
        session.add(ws)
        await session.flush()
        user = User(
            email=email,
            name=settings.SUPER_ADMIN_NAME,
            password_hash=hash_password(settings.SUPER_ADMIN_PASSWORD),
            role="super_admin",
            is_active=True,
            workspace_id=ws.id,
        )
        session.add(user)
        await session.flush()
        ws.owner_id = user.id
    elif user.role != "super_admin":
        user.role = "super_admin"
        user.is_active = True

    platform_row = await session.scalar(
        select(PlatformSetting).where(PlatformSetting.key == "default")
    )
    if platform_row is None:
        session.add(
            PlatformSetting(
                key="default",
                signup_enabled=settings.SIGNUP_ENABLED,
                maintenance_mode=False,
                default_daily_send_limit=10000,
                announcement="",
            )
        )
    await session.commit()
    invalidate_platform_config_cache()
    await session.refresh(user)
    return user


async def login(session: AsyncSession, data: LoginRequest) -> AuthSession:
    user = await session.scalar(select(User).where(User.email == _normalize_email(data.email)))
    if user is None or not verify_password(data.password, user.password_hash):
        raise UnauthorizedError("Email or password is incorrect")
    if data.portal == "user" and user.role == "super_admin":
        raise ForbiddenError("Super Admin must sign in at /admin/login", code="admin_portal_required")
    if data.portal == "admin" and user.role != "super_admin":
        raise ForbiddenError("Super Admin access required", code="super_admin_required")
    if not user.is_active:
        raise ForbiddenError("Your account has been suspended", code="account_suspended")
    if user.role != "super_admin":
        signup_enabled, maintenance_mode, announcement = await get_platform_public_config(session)
        if maintenance_mode:
            msg = (
                announcement
                if announcement
                else "The platform is currently undergoing scheduled maintenance. Please try again later."
            )
            raise ServiceUnavailableError(msg, code="maintenance_mode")
        if not signup_enabled:
            raise ForbiddenError(
                "Sign-in and account creation are currently disabled by the administrator.",
                code="public_access_disabled",
            )
    if user.workspace and user.workspace.is_suspended and user.role != "super_admin":
        raise ForbiddenError("Your workspace has been suspended", code="workspace_suspended")
    user.last_login_at = utcnow()
    await session.commit()
    await session.refresh(user)
    return _session(user)


async def refresh(session: AsyncSession, token: str) -> AuthSession:
    payload = read_refresh_token(token)
    if payload is None:
        raise UnauthorizedError("Refresh token is invalid or expired")
    user = await session.get(User, payload["sub"])
    if user is None or not user.is_active:
        raise UnauthorizedError("Refresh token is invalid or expired")
    if user.role != "super_admin":
        _, maintenance_mode, announcement = await get_platform_public_config(session)
        if maintenance_mode:
            msg = (
                announcement
                if announcement
                else "The platform is currently undergoing scheduled maintenance. Please try again later."
            )
            raise ServiceUnavailableError(msg, code="maintenance_mode")
    if user.workspace and user.workspace.is_suspended and user.role != "super_admin":
        raise ForbiddenError("Your workspace has been suspended", code="workspace_suspended")
    return _session(user)


async def update_profile(session: AsyncSession, user: User, data: ProfileUpdate) -> User:
    if data.new_password:
        if not data.current_password or not verify_password(
            data.current_password, user.password_hash
        ):
            raise UnauthorizedError("Current password is incorrect")
        user.password_hash = hash_password(data.new_password)
    if data.name is not None:
        user.name = data.name.strip()
    if data.workspace_name is not None:
        user.workspace.name = data.workspace_name.strip()
    await session.commit()
    invalidate_platform_config_cache()
    await session.refresh(user)
    return user


async def upload_avatar(session: AsyncSession, user: User, file: UploadFile) -> User:
    filename = media_service.sanitize_filename(file.filename or "avatar")
    _, media_type, _ = media_service.classify(filename, file.content_type)
    if media_type != MediaType.IMAGE:
        raise AppError(
            "Profile image must be PNG, JPEG, GIF, or WebP",
            code="unsupported_media_type",
        )
    asset = await media_service.upload(session, file)
    user.avatar_url = asset.url
    await session.commit()
    invalidate_platform_config_cache()
    await session.refresh(user)
    return user


async def remove_avatar(session: AsyncSession, user: User) -> User:
    user.avatar_url = None
    await session.commit()
    invalidate_platform_config_cache()
    await session.refresh(user)
    return user


async def delete_account(session: AsyncSession, user: User, password: str) -> None:
    if not verify_password(password, user.password_hash):
        raise UnauthorizedError("Password is incorrect")
    workspace_id = user.workspace_id
    assets = (
        await session.scalars(select(MediaAsset).where(MediaAsset.workspace_id == workspace_id))
    ).all()
    storage = get_storage()
    for asset in assets:
        if asset.storage_key:
            await storage.delete(asset.storage_key)
    # Break the owner cycle, then delete the workspace so tenant rows and the user cascade.
    await session.execute(
        update(Workspace).where(Workspace.id == workspace_id).values(owner_id=None)
    )
    await session.execute(delete(Workspace).where(Workspace.id == workspace_id))
    await session.commit()
    evict_workspace_credentials(workspace_id)
    clear_aws_caches(workspace_id)
