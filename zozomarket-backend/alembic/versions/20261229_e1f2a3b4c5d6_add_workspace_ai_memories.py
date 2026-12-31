"""Add workspace_ai_memories table for persistent AI Brand & Design Memory.

Revision ID: e1f2a3b4c5d6
Revises: d0e1f2a3b4c5
Create Date: 2026-12-29 12:08:00.000000
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "e1f2a3b4c5d6"
down_revision: str | None = "d0e1f2a3b4c5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _table_exists(name: str) -> bool:
    bind = op.get_bind()
    return sa.inspect(bind).has_table(name)


def upgrade() -> None:
    if not _table_exists("workspace_ai_memories"):
        op.create_table(
            "workspace_ai_memories",
            sa.Column("id", sa.String(length=36), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("workspace_id", sa.String(length=36), nullable=False),
            sa.Column("user_id", sa.String(length=36), nullable=True),
            sa.Column(
                "memory_type",
                sa.String(length=32),
                nullable=False,
                server_default="brand_rule",
            ),
            sa.Column("title", sa.String(length=160), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("metadata_json", sa.JSON(), nullable=False),
            sa.Column("weight", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.ForeignKeyConstraint(["workspace_id"], ["workspaces.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_workspace_ai_memories_workspace_id", "workspace_ai_memories", ["workspace_id"])
        op.create_index("ix_workspace_ai_memories_user_id", "workspace_ai_memories", ["user_id"])
        op.create_index("ix_ws_ai_mem_ws_type", "workspace_ai_memories", ["workspace_id", "memory_type"])


def downgrade() -> None:
    if _table_exists("workspace_ai_memories"):
        op.drop_table("workspace_ai_memories")
