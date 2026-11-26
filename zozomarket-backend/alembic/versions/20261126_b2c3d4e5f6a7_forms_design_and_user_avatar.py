"""add forms design, allowed_domains, and users avatar_url

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-11-26 10:55:00

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

revision: str = "b2c3d4e5f6a7"
down_revision: str | None = "a1b2c3d4e5f6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _has_column(table_name: str, column_name: str) -> bool:
    if context.is_offline_mode():
        return False
    inspector = sa.inspect(op.get_bind())
    return any(col["name"] == column_name for col in inspector.get_columns(table_name))


def upgrade() -> None:
    if not _has_column("users", "avatar_url"):
        op.add_column("users", sa.Column("avatar_url", sa.String(length=1000), nullable=True))
    if not _has_column("forms", "design"):
        op.add_column(
            "forms",
            sa.Column("design", sa.JSON(), nullable=False, server_default="{}"),
        )
    if not _has_column("forms", "allowed_domains"):
        op.add_column(
            "forms",
            sa.Column("allowed_domains", sa.JSON(), nullable=False, server_default="[]"),
        )


def downgrade() -> None:
    if _has_column("forms", "allowed_domains"):
        op.drop_column("forms", "allowed_domains")
    if _has_column("forms", "design"):
        op.drop_column("forms", "design")
    if _has_column("users", "avatar_url"):
        op.drop_column("users", "avatar_url")
