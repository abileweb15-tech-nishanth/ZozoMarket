"""add campaign segment_id column

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-08 09:52:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "c3d4e5f6a7b8"
down_revision: str | None = "b2c3d4e5f6a7"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("campaigns", "segment_id"):
        op.add_column(
            "campaigns",
            sa.Column("segment_id", sa.String(length=36), nullable=True),
        )


def downgrade() -> None:
    if _has_column("campaigns", "segment_id"):
        op.drop_column("campaigns", "segment_id")
