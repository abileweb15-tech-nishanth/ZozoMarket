"""Add AI Platform Assistant tables (settings, conversations, messages, usage logs, knowledge base).

Revision ID: c9d0e1f2a3b4
Revises: b8c9d0e1f2a3
Create Date: 2026-12-19 10:30:00.000000
"""

import sqlalchemy as sa
from alembic import op

revision = "c9d0e1f2a3b4"
down_revision = "b8c9d0e1f2a3"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = set(inspector.get_table_names())

    if "ai_settings" not in existing:
        op.create_table(
            "ai_settings",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("key", sa.String(length=64), nullable=False, unique=True),
            sa.Column("ai_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("provider", sa.String(length=64), nullable=False, server_default="gemini"),
            sa.Column(
                "model_name", sa.String(length=120), nullable=False, server_default="gemini-2.5-flash"
            ),
            sa.Column(
                "embedding_model",
                sa.String(length=120),
                nullable=False,
                server_default="gemini-embedding-001",
            ),
            sa.Column("temperature", sa.Float(), nullable=False, server_default="0.3"),
            sa.Column("max_output_tokens", sa.Integer(), nullable=False, server_default="1500"),
            sa.Column("rate_limit_per_minute", sa.Integer(), nullable=False, server_default="15"),
            sa.Column(
                "default_daily_token_limit", sa.Integer(), nullable=False, server_default="100000"
            ),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )

    if "ai_conversations" not in existing:
        op.create_table(
            "ai_conversations",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "workspace_id",
                sa.String(length=36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "agent_type",
                sa.String(length=48),
                nullable=False,
                server_default="platform_assistant",
            ),
            sa.Column("title", sa.String(length=200), nullable=False, server_default="New chat"),
            sa.Column("last_page_key", sa.String(length=120), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_ai_conversations_workspace_id", "ai_conversations", ["workspace_id"])
        op.create_index("ix_ai_conversations_user_id", "ai_conversations", ["user_id"])
        op.create_index("ix_ai_conversations_agent_type", "ai_conversations", ["agent_type"])
        op.create_index(
            "ix_ai_conversations_ws_user_updated",
            "ai_conversations",
            ["workspace_id", "user_id", "updated_at"],
        )

    if "ai_messages" not in existing:
        op.create_table(
            "ai_messages",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "workspace_id",
                sa.String(length=36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "conversation_id",
                sa.String(length=36),
                sa.ForeignKey("ai_conversations.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("role", sa.String(length=24), nullable=False),
            sa.Column("content", sa.Text(), nullable=False, server_default=""),
            sa.Column("citations", sa.JSON(), nullable=False),
            sa.Column("actions", sa.JSON(), nullable=False),
            sa.Column("feedback", sa.String(length=16), nullable=True),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="complete"),
            sa.Column("page_label", sa.String(length=120), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_ai_messages_workspace_id", "ai_messages", ["workspace_id"])
        op.create_index("ix_ai_messages_conversation_id", "ai_messages", ["conversation_id"])
        op.create_index(
            "ix_ai_messages_conv_created", "ai_messages", ["conversation_id", "created_at"]
        )

    if "ai_usage_logs" not in existing:
        op.create_table(
            "ai_usage_logs",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "workspace_id",
                sa.String(length=36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column(
                "user_id",
                sa.String(length=36),
                sa.ForeignKey("users.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "conversation_id",
                sa.String(length=36),
                sa.ForeignKey("ai_conversations.id", ondelete="SET NULL"),
                nullable=True,
            ),
            sa.Column(
                "feature", sa.String(length=64), nullable=False, server_default="platform_assistant"
            ),
            sa.Column("provider", sa.String(length=64), nullable=False, server_default=""),
            sa.Column("model_name", sa.String(length=120), nullable=False, server_default=""),
            sa.Column("input_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("output_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("cached_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("total_tokens", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("provider_requests", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("latency_ms", sa.Integer(), nullable=False, server_default="0"),
            sa.Column(
                "estimated_cost_usd", sa.Numeric(precision=12, scale=6), nullable=False, server_default="0"
            ),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="success"),
            sa.Column("error_code", sa.String(length=64), nullable=True),
            sa.Column("error_message", sa.Text(), nullable=True),
            sa.Column("page_context", sa.String(length=120), nullable=True),
            sa.Column("prompt_preview", sa.String(length=200), nullable=True),
            sa.Column("tool_calls", sa.JSON(), nullable=False),
            sa.Column("request_id", sa.String(length=64), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_ai_usage_logs_workspace_id", "ai_usage_logs", ["workspace_id"])
        op.create_index("ix_ai_usage_logs_user_id", "ai_usage_logs", ["user_id"])
        op.create_index("ix_ai_usage_logs_feature", "ai_usage_logs", ["feature"])
        op.create_index("ix_ai_usage_logs_provider", "ai_usage_logs", ["provider"])
        op.create_index("ix_ai_usage_logs_model_name", "ai_usage_logs", ["model_name"])
        op.create_index("ix_ai_usage_logs_status", "ai_usage_logs", ["status"])
        op.create_index("ix_ai_usage_logs_created_at", "ai_usage_logs", ["created_at"])
        op.create_index(
            "ix_ai_usage_logs_ws_created", "ai_usage_logs", ["workspace_id", "created_at"]
        )
        op.create_index(
            "ix_ai_usage_logs_user_created", "ai_usage_logs", ["user_id", "created_at"]
        )
        op.create_index(
            "ix_ai_usage_logs_status_created", "ai_usage_logs", ["status", "created_at"]
        )

    if "ai_knowledge_documents" not in existing:
        op.create_table(
            "ai_knowledge_documents",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "workspace_id",
                sa.String(length=36),
                sa.ForeignKey("workspaces.id", ondelete="CASCADE"),
                nullable=True,
            ),
            sa.Column("slug", sa.String(length=160), nullable=False),
            sa.Column("title", sa.String(length=300), nullable=False),
            sa.Column(
                "source_type", sa.String(length=40), nullable=False, server_default="platform_doc"
            ),
            sa.Column("source_path", sa.String(length=500), nullable=True),
            sa.Column("content_hash", sa.String(length=64), nullable=False, server_default=""),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("indexed_at", sa.DateTime(timezone=True), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_ai_kb_docs_ws_slug", "ai_knowledge_documents", ["workspace_id", "slug"])

    if "ai_knowledge_chunks" not in existing:
        op.create_table(
            "ai_knowledge_chunks",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column(
                "document_id",
                sa.String(length=36),
                sa.ForeignKey("ai_knowledge_documents.id", ondelete="CASCADE"),
                nullable=False,
            ),
            sa.Column("chunk_index", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("heading", sa.String(length=300), nullable=False, server_default=""),
            sa.Column("content", sa.Text(), nullable=False, server_default=""),
            sa.Column("token_count", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("embedding", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_ai_kb_chunks_doc_idx", "ai_knowledge_chunks", ["document_id", "chunk_index"])


def downgrade() -> None:
    for tbl in (
        "ai_knowledge_chunks",
        "ai_knowledge_documents",
        "ai_usage_logs",
        "ai_messages",
        "ai_conversations",
        "ai_settings",
    ):
        op.drop_table(tbl)
