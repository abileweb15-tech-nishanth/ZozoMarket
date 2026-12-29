"""add builder v2 global_style and tag metadata

Revision ID: a1b2c3d4e5f6
Revises: f5a6b7c8d9e0
Create Date: 2026-11-15 22:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "a1b2c3d4e5f6"
down_revision: str | None = "f5a6b7c8d9e0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("email_templates", "global_style"):
        op.add_column(
            "email_templates",
            sa.Column("global_style", sa.JSON(), nullable=False, server_default="{}"),
        )
    if not _has_column("campaigns", "global_style"):
        op.add_column(
            "campaigns",
            sa.Column("global_style", sa.JSON(), nullable=False, server_default="{}"),
        )
    if not _has_column("tags", "color"):
        op.add_column(
            "tags",
            sa.Column("color", sa.String(length=32), nullable=False, server_default="#4f46e5"),
        )
    if not _has_column("tags", "description"):
        op.add_column(
            "tags",
            sa.Column("description", sa.String(length=300), nullable=False, server_default=""),
        )


def downgrade() -> None:
    if _has_column("tags", "description"):
        op.drop_column("tags", "description")
    if _has_column("tags", "color"):
        op.drop_column("tags", "color")
    if _has_column("campaigns", "global_style"):
        op.drop_column("campaigns", "global_style")
    if _has_column("email_templates", "global_style"):
        op.drop_column("email_templates", "global_style")
