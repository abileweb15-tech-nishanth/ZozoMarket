"""add automation_node_id to email_messages

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-12-08 16:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "e5f6a7b8c9d0"
down_revision: str | None = "d4e5f6a7b8c9"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("email_messages", "automation_node_id"):
        op.add_column(
            "email_messages",
            sa.Column("automation_node_id", sa.String(length=64), nullable=True),
        )


def downgrade() -> None:
    if _has_column("email_messages", "automation_node_id"):
        op.drop_column("email_messages", "automation_node_id")
