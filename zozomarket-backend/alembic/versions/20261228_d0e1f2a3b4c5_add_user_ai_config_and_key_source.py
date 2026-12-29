"""Add user_ai_configs table, ai_settings.credit_reset_period, and ai_usage_logs.key_source.

Revision ID: d0e1f2a3b4c5
Revises: c9d0e1f2a3b4
Create Date: 2026-12-28 15:20:00.000000
"""

import sqlalchemy as sa
from alembic import context, op

revision = "d0e1f2a3b4c5"
down_revision = "c9d0e1f2a3b4"
branch_labels = None
depends_on = None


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
    if _has_table("ai_settings") and not _has_column("ai_settings", "credit_reset_period"):
        op.add_column(
            "ai_settings",
            sa.Column(
                "credit_reset_period",
                sa.String(length=24),
                nullable=False,
                server_default="monthly",
            ),
        )

    if _has_table("ai_usage_logs") and not _has_column("ai_usage_logs", "key_source"):
        op.add_column(
            "ai_usage_logs",
            sa.Column(
                "key_source",
                sa.String(length=24),
                nullable=False,
                server_default="platform",
            ),
        )
        op.create_index("ix_ai_usage_logs_key_source", "ai_usage_logs", ["key_source"])

    if not _has_table("user_ai_configs"):
        op.create_table(
            "user_ai_configs",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
                unique=True,
            ),
            sa.Column(
                "workspace_id",
                sa.String(length=36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("token_limit", sa.Integer(), nullable=True),
            sa.Column(
                "key_source", sa.String(length=24), nullable=False, server_default="platform"
            ),
            sa.Column("custom_provider", sa.String(length=64), nullable=True),
            sa.Column("custom_model_name", sa.String(length=120), nullable=True),
            sa.Column("custom_api_key_encrypted", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_user_ai_configs_user_id", "user_ai_configs", ["user_id"])
        op.create_index("ix_user_ai_configs_workspace_id", "user_ai_configs", ["workspace_id"])


def downgrade() -> None:
    if _has_table("user_ai_configs"):
        op.drop_table("user_ai_configs")
    if _has_table("ai_usage_logs") and _has_column("ai_usage_logs", "key_source"):
        op.drop_index("ix_ai_usage_logs_key_source", table_name="ai_usage_logs")
        op.drop_column("ai_usage_logs", "key_source")
    if _has_table("ai_settings") and _has_column("ai_settings", "credit_reset_period"):
        op.drop_column("ai_settings", "credit_reset_period")
