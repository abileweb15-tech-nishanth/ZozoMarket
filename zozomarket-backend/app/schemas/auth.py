from typing import Literal

from pydantic import EmailStr, Field, field_validator

from app.models.account import User
from app.schemas.common import CamelModel, InputModel

TIMEZONES = ("UTC", "Asia/Kolkata", "America/New_York", "America/Los_Angeles", "Europe/London")


class SignupRequest(InputModel):
    name: str = Field(min_length=1, max_length=200)
    email: EmailStr
    password: str = Field(min_length=8, max_length=200)
    workspace_name: str = Field(min_length=1, max_length=200)
    website: str | None = Field(default=None, max_length=500)
    timezone: str = Field(default="UTC", min_length=1, max_length=64)
    mailing_address: str = Field(min_length=1, max_length=2000)
    from_name: str = Field(min_length=1, max_length=120)
    from_email: EmailStr
    reply_to: EmailStr | None = None
    captcha_token: str | None = Field(default=None, max_length=4000)

    @field_validator("website", "reply_to", mode="before")
    @classmethod
    def _blank_optional(cls, value: object) -> object:
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("timezone")
    @classmethod
    def _known_timezone(cls, value: str) -> str:
        if value not in TIMEZONES:
            raise ValueError("Choose a supported time zone")
        return value


class LoginRequest(InputModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=1, max_length=200)
    portal: Literal["user", "admin"] = "user"
    captcha_token: str | None = Field(default=None, max_length=4000)

    @field_validator("email")
    @classmethod
    def _valid_login_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or cleaned.startswith("@") or cleaned.endswith("@"):
            raise ValueError("Enter a valid email or admin username")
        return cleaned


class AuthConfigRead(CamelModel):
    signup_enabled: bool
    maintenance_mode: bool = False
    announcement: str = ""
    recaptcha_enabled: bool
    recaptcha_version: Literal["v2", "v3"] = "v2"
    recaptcha_site_key: str | None = None
    session_idle_minutes: int = 0


class RefreshRequest(InputModel):
    refresh_token: str = Field(min_length=1)


class ProfileUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    workspace_name: str | None = Field(default=None, min_length=1, max_length=200)
    current_password: str | None = Field(default=None, max_length=200)
    new_password: str | None = Field(default=None, min_length=8, max_length=200)


class AccountDelete(InputModel):
    password: str = Field(min_length=1, max_length=200)


class UserRead(CamelModel):
    id: str
    email: str
    name: str
    avatar_url: str | None = None
    role: str = "user"
    workspace_id: str
    workspace_name: str

    @classmethod
    def from_user(cls, user: User) -> "UserRead":
        return cls(
            id=user.id,
            email=user.email,
            name=user.name,
            avatar_url=user.avatar_url,
            role=user.role,
            workspace_id=user.workspace_id,
            workspace_name=user.workspace.name,
        )


class AuthSession(CamelModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"  # noqa: S105
    expires_in: int
    user: UserRead
