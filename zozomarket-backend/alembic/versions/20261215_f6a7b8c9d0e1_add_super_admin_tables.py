"""add super admin role columns, audit logs, and platform settings

Revision ID: f6a7b8c9d0e1
Revises: e5f6a7b8c9d0
Create Date: 2026-12-15 12:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "f6a7b8c9d0e1"
down_revision: str | None = "e5f6a7b8c9d0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_table(table_name: str) -> bool:
    if context.is_offline_mode():
        return False
    return sa.inspect(op.get_bind()).has_table(table_name)


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("users", "role"):
        op.add_column(
            "users",
            sa.Column("role", sa.String(length=32), nullable=False, server_default="user"),
        )
        op.create_index("ix_users_role", "users", ["role"], unique=False)
    if not _has_column("users", "is_active"):
        op.add_column(
            "users",
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
    if not _has_column("users", "last_login_at"):
        op.add_column("users", sa.Column("last_login_at", sa.DateTime(), nullable=True))

    if not _has_column("workspaces", "is_suspended"):
        op.add_column(
            "workspaces",
            sa.Column(
                "is_suspended", sa.Boolean(), nullable=False, server_default=sa.text("false")
            ),
        )
    if not _has_column("workspaces", "daily_send_limit"):
        op.add_column("workspaces", sa.Column("daily_send_limit", sa.Integer(), nullable=True))

    if not _has_table("admin_audit_logs"):
        op.create_table(
            "admin_audit_logs",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "admin_user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column("admin_email", sa.String(length=320), nullable=False, server_default=""),
            sa.Column("action", sa.String(length=80), nullable=False),
            sa.Column("target_type", sa.String(length=64), nullable=False, server_default=""),
            sa.Column("target_id", sa.String(length=64), nullable=True),
            sa.Column("details", sa.JSON(), nullable=False),
            sa.Column("ip_address", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_admin_audit_logs_admin_user_id", "admin_audit_logs", ["admin_user_id"])
        op.create_index("ix_admin_audit_logs_action", "admin_audit_logs", ["action"])
        op.create_index("ix_admin_audit_logs_created_at", "admin_audit_logs", ["created_at"])

    if not _has_table("platform_settings"):
        op.create_table(
            "platform_settings",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("key", sa.String(length=64), nullable=False, unique=True),
            sa.Column(
                "signup_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")
            ),
            sa.Column(
                "maintenance_mode", sa.Boolean(), nullable=False, server_default=sa.text("false")
            ),
            sa.Column("default_daily_send_limit", sa.Integer(), nullable=True),
            sa.Column("announcement", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(), nullable=False),
            sa.Column("updated_at", sa.DateTime(), nullable=False),
        )
    else:
        if not _has_column("platform_settings", "key"):
            op.add_column(
                "platform_settings",
                sa.Column("key", sa.String(length=64), nullable=False, server_default="default"),
            )
        if not _has_column("platform_settings", "maintenance_mode"):
            op.add_column(
                "platform_settings",
                sa.Column(
                    "maintenance_mode",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.text("false"),
                ),
            )
        if not _has_column("platform_settings", "default_daily_send_limit"):
            op.add_column(
                "platform_settings",
                sa.Column("default_daily_send_limit", sa.Integer(), nullable=True),
            )
        if not _has_column("platform_settings", "announcement"):
            op.add_column(
                "platform_settings",
                sa.Column("announcement", sa.Text(), nullable=False, server_default=""),
            )


def downgrade() -> None:
    if _has_table("platform_settings"):
        op.drop_table("platform_settings")
    if _has_table("admin_audit_logs"):
        op.drop_table("admin_audit_logs")
    if _has_column("workspaces", "daily_send_limit"):
        op.drop_column("workspaces", "daily_send_limit")
    if _has_column("workspaces", "is_suspended"):
        op.drop_column("workspaces", "is_suspended")
    if _has_column("users", "last_login_at"):
        op.drop_column("users", "last_login_at")
    if _has_column("users", "is_active"):
        op.drop_column("users", "is_active")
    if _has_column("users", "role"):
        op.drop_column("users", "role")
