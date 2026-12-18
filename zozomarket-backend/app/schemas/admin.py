"""Pydantic schemas for the centralized /admin Super Admin API."""

from datetime import datetime
from typing import Any, Literal

from pydantic import Field

from app.schemas.common import CamelModel, InputModel


class AdminOverviewRead(CamelModel):
    total_users: int
    active_users: int
    total_workspaces: int
    suspended_workspaces: int
    aws_configured_workspaces: int
    total_contacts: int
    total_campaigns: int
    active_automations: int
    emails_sent: int
    emails_delivered: int
    emails_opened: int
    emails_clicked: int
    emails_bounced: int
    emails_complained: int
    delivery_rate: float
    open_rate: float
    bounce_rate: float


class AdminHealthRead(CamelModel):
    database_ok: bool
    environment: str
    task_backend: str
    scheduler_enabled: bool
    sqs_worker_enabled: bool
    email_provider: str
    total_audit_logs: int
    failed_messages_24h: int


class AdminUserRead(CamelModel):
    id: str
    email: str
    name: str
    role: str
    is_active: bool
    workspace_id: str
    workspace_name: str
    workspace_suspended: bool
    aws_configured: bool
    last_login_at: datetime | None = None
    created_at: datetime


class AdminUserUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    is_active: bool | None = None
    role: Literal["user", "super_admin"] | None = None
    new_password: str | None = Field(default=None, min_length=8, max_length=200)


class AdminWorkspaceRead(CamelModel):
    id: str
    name: str
    owner_email: str | None = None
    owner_name: str | None = None
    timezone: str
    from_email: str | None = None
    aws_region: str
    aws_configured: bool
    is_suspended: bool
    daily_send_limit: int
    contacts_count: int
    campaigns_count: int
    automations_count: int
    emails_sent: int
    created_at: datetime


class AdminWorkspaceUpdate(InputModel):
    is_suspended: bool | None = None
    daily_send_limit: int | None = Field(default=None, ge=0, le=10_000_000)


class AdminMessageRead(CamelModel):
    id: str
    workspace_id: str
    workspace_name: str
    campaign_id: str | None = None
    automation_id: str | None = None
    to_email: str
    subject: str
    status: str
    bounce_type: str | None = None
    error: str | None = None
    sent_at: datetime | None = None
    opened_at: datetime | None = None
    clicked_at: datetime | None = None
    bounced_at: datetime | None = None
    complained_at: datetime | None = None
    created_at: datetime


class PlatformSettingsRead(CamelModel):
    signup_enabled: bool
    maintenance_mode: bool
    default_daily_send_limit: int
    announcement: str


class PlatformSettingsUpdate(InputModel):
    signup_enabled: bool | None = None
    maintenance_mode: bool | None = None
    default_daily_send_limit: int | None = Field(default=None, ge=0, le=10_000_000)
    announcement: str | None = Field(default=None, max_length=1000)


class AdminAuditLogRead(CamelModel):
    id: str
    admin_user_id: str | None = None
    admin_email: str
    action: str
    target_type: str
    target_id: str | None = None
    details: dict[str, Any]
    ip_address: str | None = None
    created_at: datetime
