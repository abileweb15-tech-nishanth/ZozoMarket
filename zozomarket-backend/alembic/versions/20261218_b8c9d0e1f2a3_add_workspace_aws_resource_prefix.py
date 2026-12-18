"""Add nullable aws_resource_prefix column to workspaces for new-user AWS naming.

Revision ID: b8c9d0e1f2a3
Revises: a7b8c9d0e1f2
Create Date: 2026-12-18 14:15:00.000000
"""

import sqlalchemy as sa
from alembic import op

revision = "b8c9d0e1f2a3"
down_revision = "a7b8c9d0e1f2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("workspaces")}
    if "aws_resource_prefix" not in cols:
        op.add_column(
            "workspaces",
            sa.Column("aws_resource_prefix", sa.String(length=64), nullable=True),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {c["name"] for c in inspector.get_columns("workspaces")}
    if "aws_resource_prefix" in cols:
        op.drop_column("workspaces", "aws_resource_prefix")
