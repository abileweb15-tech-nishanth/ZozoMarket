from fastapi import APIRouter, File, Request, UploadFile

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.core.exceptions import ForbiddenError, ServiceUnavailableError
from app.core.ratelimit import limiter
from app.schemas.auth import (
    AccountDelete,
    AuthConfigRead,
    AuthSession,
    LoginRequest,
    ProfileUpdate,
    RefreshRequest,
    SignupRequest,
    UserRead,
)
from app.schemas.common import ApiResponse, SuccessResponse
from app.services import auth_service
from app.services.captcha_service import verify_recaptcha

router = APIRouter(prefix="/auth", tags=["Auth"])


@router.get("/config", response_model=ApiResponse[AuthConfigRead])
async def auth_config(db: DbSession):
    signup_enabled, maintenance_mode, announcement = await auth_service.get_platform_public_config(
        db
    )
    return ApiResponse(
        data=AuthConfigRead(
            signup_enabled=signup_enabled,
            maintenance_mode=maintenance_mode,
            announcement=announcement,
            recaptcha_enabled=settings.RECAPTCHA_ENABLED,
            recaptcha_version=settings.RECAPTCHA_VERSION,
            recaptcha_site_key=settings.RECAPTCHA_SITE_KEY.strip() or None,
            session_idle_minutes=settings.SESSION_IDLE_MINUTES,
        )
    )


@router.post(
    "/signup",
    response_model=ApiResponse[AuthSession],
    status_code=201,
    dependencies=[limiter.limit("5/minute")],
)
async def signup(request: Request, db: DbSession, body: SignupRequest):
    signup_enabled, maintenance_mode, announcement = await auth_service.get_platform_public_config(
        db
    )
    if maintenance_mode:
        msg = (
            announcement
            if announcement
            else "The platform is currently undergoing scheduled maintenance. Please try again later."
        )
        raise ServiceUnavailableError(msg, code="maintenance_mode")
    if not signup_enabled:
        raise ForbiddenError("Account registration is temporarily disabled", code="signup_disabled")
    client_ip = request.client.host if request.client else None
    await verify_recaptcha(body.captcha_token, client_ip, expected_action="signup")
    return ApiResponse(data=await auth_service.signup(db, body))


@router.post(
    "/login",
    response_model=ApiResponse[AuthSession],
    dependencies=[limiter.limit("10/minute")],
)
async def login(request: Request, db: DbSession, body: LoginRequest):
    client_ip = request.client.host if request.client else None
    await verify_recaptcha(body.captcha_token, client_ip, expected_action="login")
    return ApiResponse(data=await auth_service.login(db, body))


@router.post(
    "/refresh",
    response_model=ApiResponse[AuthSession],
    dependencies=[limiter.limit("30/minute")],
)
async def refresh(db: DbSession, body: RefreshRequest):
    return ApiResponse(data=await auth_service.refresh(db, body.refresh_token))


@router.get("/me", response_model=ApiResponse[UserRead])
async def me(user: CurrentUser):
    return ApiResponse(data=UserRead.from_user(user))


@router.patch("/me", response_model=ApiResponse[UserRead])
async def update_me(db: DbSession, user: CurrentUser, body: ProfileUpdate):
    updated = await auth_service.update_profile(db, user, body)
    return ApiResponse(data=UserRead.from_user(updated))


@router.post("/me/avatar", response_model=ApiResponse[UserRead])
async def upload_my_avatar(db: DbSession, user: CurrentUser, file: UploadFile = File(...)):
    updated = await auth_service.upload_avatar(db, user, file)
    return ApiResponse(data=UserRead.from_user(updated))


@router.delete("/me/avatar", response_model=ApiResponse[UserRead])
async def remove_my_avatar(db: DbSession, user: CurrentUser):
    updated = await auth_service.remove_avatar(db, user)
    return ApiResponse(data=UserRead.from_user(updated))


@router.delete("/me", response_model=SuccessResponse)
async def delete_me(db: DbSession, user: CurrentUser, body: AccountDelete):
    await auth_service.delete_account(db, user, body.password)
    return SuccessResponse()
