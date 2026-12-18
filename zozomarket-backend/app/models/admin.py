"""Platform-level Super Admin models: audit logs and global platform settings."""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UTCDateTime, UUIDMixin, utcnow


class AdminAuditLog(UUIDMixin, Base):
    """Append-only log of Super Admin actions across the platform."""

    __tablename__ = "admin_audit_logs"

    admin_user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    admin_email: Mapped[str] = mapped_column(String(320), default="", nullable=False)
    action: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    target_type: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    target_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    ip_address: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), default=utcnow, index=True, nullable=False
    )


class PlatformSetting(UUIDMixin, TimestampMixin, Base):
    """Singleton row storing runtime platform-wide toggles managed by Super Admin."""

    __tablename__ = "platform_settings"

    key: Mapped[str] = mapped_column(String(64), unique=True, default="default", nullable=False)
    signup_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    maintenance_mode: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    default_daily_send_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    announcement: Mapped[str] = mapped_column(Text, default="", nullable=False)
