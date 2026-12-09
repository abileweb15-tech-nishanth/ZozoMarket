"""add complaints tracking to email_stats_daily and email_messages

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-12-08 15:05:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "d4e5f6a7b8c9"
down_revision: str | None = "c3d4e5f6a7b8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("email_stats_daily", "complaints"):
        op.add_column(
            "email_stats_daily",
            sa.Column("complaints", sa.Integer(), nullable=False, server_default="0"),
        )
    if not _has_column("email_messages", "complained_at"):
        op.add_column(
            "email_messages",
            sa.Column("complained_at", sa.DateTime(timezone=True), nullable=True),
        )


def downgrade() -> None:
    if _has_column("email_messages", "complained_at"):
        op.drop_column("email_messages", "complained_at")
    if _has_column("email_stats_daily", "complaints"):
        op.drop_column("email_stats_daily", "complaints")
