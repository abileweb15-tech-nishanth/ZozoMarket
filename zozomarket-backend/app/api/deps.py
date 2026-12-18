import math
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Annotated, Any, TypeVar

from fastapi import Depends, Query, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_session
from app.core.exceptions import ForbiddenError, ServiceUnavailableError, UnauthorizedError
from app.core.security import read_access_token
from app.core.tenancy import current_workspace_id
from app.models.account import User
from app.schemas.common import ListResponse
from app.services import auth_service
from app.services.aws_credentials import (
    is_workspace_credentials_loaded,
    load_aws_credentials,
)

T = TypeVar("T")

DbSession = Annotated[AsyncSession, Depends(get_session)]

_bearer = HTTPBearer(auto_error=False, scheme_name="Bearer")


async def require_user(
    db: DbSession,
    bearer: HTTPAuthorizationCredentials | None = Security(_bearer),
) -> AsyncIterator[User]:
    """Require `Authorization: Bearer <access token>` and scope the request to that workspace."""
    if bearer is None or bearer.scheme.lower() != "bearer":
        raise UnauthorizedError("Missing access token")
    payload = read_access_token(bearer.credentials)
    if payload is None:
        raise UnauthorizedError("Access token is invalid or expired")
    user = await db.get(User, payload.get("sub"))
    if user is None or user.workspace_id != payload.get("wid"):
        raise UnauthorizedError("Access token is invalid or expired")
    if not user.is_active:
        raise ForbiddenError("Your account has been suspended", code="account_suspended")
    if user.role != "super_admin":
        _, maintenance_mode, announcement = await auth_service.get_platform_public_config(db)
        if maintenance_mode:
            msg = announcement or (
                "The platform is currently undergoing scheduled maintenance. Please try again later."
            )
            raise ServiceUnavailableError(msg, code="maintenance_mode")
    if user.workspace and user.workspace.is_suspended and user.role != "super_admin":
        raise ForbiddenError("Your workspace has been suspended", code="workspace_suspended")
    token = current_workspace_id.set(user.workspace_id)
    try:
        if not is_workspace_credentials_loaded(user.workspace_id):
            await load_aws_credentials(db, user.workspace_id)
        yield user
    finally:
        current_workspace_id.reset(token)


CurrentUser = Annotated[User, Depends(require_user)]


async def require_super_admin(
    db: DbSession,
    bearer: HTTPAuthorizationCredentials | None = Security(_bearer),
) -> AsyncIterator[User]:
    """Require a Super Admin JWT without scoping ORM reads to a single tenant workspace."""
    if bearer is None or bearer.scheme.lower() != "bearer":
        raise UnauthorizedError("Missing access token")
    payload = read_access_token(bearer.credentials)
    if payload is None:
        raise UnauthorizedError("Access token is invalid or expired")
    user = await db.get(User, payload.get("sub"))
    if user is None or not user.is_active:
        raise UnauthorizedError("Access token is invalid or expired")
    if user.role != "super_admin":
        raise ForbiddenError("Super Admin access required", code="admin_required")
    token = current_workspace_id.set(None)
    try:
        yield user
    finally:
        current_workspace_id.reset(token)


SuperAdmin = Annotated[User, Depends(require_super_admin)]


@dataclass(slots=True, frozen=True)
class Pagination:
    page: int
    page_size: int

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size

    @property
    def limit(self) -> int:
        return self.page_size

    def response(self, items: list[Any], total: int) -> ListResponse[Any]:
        return ListResponse(
            data=items,
            total=total,
            page=self.page,
            page_size=self.page_size,
            pages=max(1, math.ceil(total / self.page_size)),
        )


def pagination(
    page: Annotated[int, Query(ge=1, le=100_000)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=200)] = 50,
) -> Pagination:
    return Pagination(page=page, page_size=page_size)


PageParams = Annotated[Pagination, Depends(pagination)]
