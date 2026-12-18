"""A person who can sign in, and the one workspace that owns their data."""

from datetime import datetime

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, UTCDateTime, UUIDMixin


class Workspace(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "workspaces"

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    website: Mapped[str | None] = mapped_column(String(500))
    timezone: Mapped[str] = mapped_column(String(64), default="UTC", nullable=False)
    mailing_address: Mapped[str] = mapped_column(Text, default="", nullable=False)
    brand_color: Mapped[str] = mapped_column(String(32), default="#f59e0b", nullable=False)
    font: Mapped[str] = mapped_column(String(64), default="Inter", nullable=False)
    logo_url: Mapped[str | None] = mapped_column(String(1000))
    from_name: Mapped[str] = mapped_column(String(120), default="", nullable=False)
    from_email: Mapped[str | None] = mapped_column(String(320))
    reply_to: Mapped[str | None] = mapped_column(String(320))
    track_opens: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    track_clicks: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    aws_access_key_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    aws_secret_access_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    aws_region: Mapped[str] = mapped_column(String(64), default="us-east-1", nullable=False)
    aws_encryption_disabled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    aws_resource_prefix: Mapped[str | None] = mapped_column(String(64), nullable=True)
    ses_configuration_set: Mapped[str | None] = mapped_column(String(200), nullable=True)
    sqs_queue_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    s3_bucket_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    aws_s3_media_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_suspended: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    daily_send_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    owner_id: Mapped[str | None] = mapped_column(
        ForeignKey(
            "users.id",
            ondelete="SET NULL",
            use_alter=True,
            name="fk_workspaces_owner_id_users",
        )
    )


class User(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    role: Mapped[str] = mapped_column(String(32), default="user", index=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )

    workspace: Mapped[Workspace] = relationship(foreign_keys=[workspace_id], lazy="selectin")
