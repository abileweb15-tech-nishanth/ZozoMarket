"""AI Platform Assistant models: runtime settings, conversations, usage logs, and knowledge base."""

from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.base import TimestampMixin, UTCDateTime, UUIDMixin, WorkspaceMixin, utcnow


class AISettings(UUIDMixin, TimestampMixin, Base):
    """Singleton row storing runtime AI configuration managed by Super Admin.

    API credentials (`AI_API_KEY`) are never stored in this table.
    """

    __tablename__ = "ai_settings"

    key: Mapped[str] = mapped_column(String(64), unique=True, default="default", nullable=False)
    ai_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(64), default="gemini", nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), default="gemini-2.5-flash", nullable=False)
    embedding_model: Mapped[str] = mapped_column(
        String(120), default="gemini-embedding-001", nullable=False
    )
    temperature: Mapped[float] = mapped_column(Float, default=0.3, nullable=False)
    max_output_tokens: Mapped[int] = mapped_column(Integer, default=1500, nullable=False)
    rate_limit_per_minute: Mapped[int] = mapped_column(Integer, default=15, nullable=False)
    default_daily_token_limit: Mapped[int] = mapped_column(Integer, default=100_000, nullable=False)
    credit_reset_period: Mapped[str] = mapped_column(String(24), default="monthly", nullable=False)


class UserAIConfig(UUIDMixin, TimestampMixin, Base):
    """Per-user AI platform credit limit and optional encrypted BYOK (Bring Your Own Key) settings."""

    __tablename__ = "user_ai_configs"

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )
    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    # None = inherit global platform default; 0 = unlimited platform credits
    token_limit: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # "platform" (use server AI_API_KEY within credit limit) | "byok" (use user's own API key)
    key_source: Mapped[str] = mapped_column(String(24), default="platform", nullable=False)
    custom_provider: Mapped[str | None] = mapped_column(String(64), nullable=True)
    custom_model_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    # Fernet-encrypted via aws_credentials.encrypt_credential (`enc:v1:...`); never returned in API
    custom_api_key_encrypted: Mapped[str | None] = mapped_column(Text, nullable=True)


class AIConversation(UUIDMixin, WorkspaceMixin, TimestampMixin, Base):
    """Workspace- and user-scoped AI chat conversation thread."""

    __tablename__ = "ai_conversations"
    __table_args__ = (
        Index("ix_ai_conversations_ws_user_updated", "workspace_id", "user_id", "updated_at"),
    )

    user_id: Mapped[str] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    agent_type: Mapped[str] = mapped_column(
        String(48), default="platform_assistant", index=True, nullable=False
    )
    title: Mapped[str] = mapped_column(String(200), default="New chat", nullable=False)
    last_page_key: Mapped[str | None] = mapped_column(String(120), nullable=True)


class AIMessage(UUIDMixin, WorkspaceMixin, Base):
    """Individual user or assistant message belonging to an AIConversation."""

    __tablename__ = "ai_messages"
    __table_args__ = (Index("ix_ai_messages_conv_created", "conversation_id", "created_at"),)

    conversation_id: Mapped[str] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role: Mapped[str] = mapped_column(String(24), nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    citations: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    actions: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list, nullable=False)
    feedback: Mapped[str | None] = mapped_column(String(16), nullable=True)  # up | down | None
    status: Mapped[str] = mapped_column(String(24), default="complete", nullable=False)
    page_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), default=utcnow, index=True, nullable=False
    )


class AIUsageLog(UUIDMixin, WorkspaceMixin, Base):
    """Append-only AI telemetry record capturing tokens, latency, cost, status, and errors."""

    __tablename__ = "ai_usage_logs"
    __table_args__ = (
        Index("ix_ai_usage_logs_ws_created", "workspace_id", "created_at"),
        Index("ix_ai_usage_logs_user_created", "user_id", "created_at"),
        Index("ix_ai_usage_logs_status_created", "status", "created_at"),
    )

    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    conversation_id: Mapped[str | None] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="SET NULL"), index=True, nullable=True
    )
    feature: Mapped[str] = mapped_column(
        String(64), default="platform_assistant", index=True, nullable=False
    )
    key_source: Mapped[str] = mapped_column(
        String(24), default="platform", index=True, nullable=False
    )  # platform | byok
    provider: Mapped[str] = mapped_column(String(64), default="", index=True, nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), default="", index=True, nullable=False)
    input_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    cached_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_tokens: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    provider_requests: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    estimated_cost_usd: Mapped[Decimal] = mapped_column(
        Numeric(12, 6), default=Decimal("0"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(24), default="success", index=True, nullable=False
    )  # success | error | rate_limited | cancelled
    error_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    page_context: Mapped[str | None] = mapped_column(String(120), nullable=True)
    prompt_preview: Mapped[str | None] = mapped_column(String(200), nullable=True)
    tool_calls: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime(), default=utcnow, index=True, nullable=False
    )


class AIKnowledgeDocument(UUIDMixin, TimestampMixin, Base):
    """Knowledge base document record.

    `workspace_id = NULL` represents global platform documentation shared across all workspaces.
    Does not inherit `WorkspaceMixin` so tenant-scoped queries can explicitly read both global
    and workspace-owned records.
    """

    __tablename__ = "ai_knowledge_documents"
    __table_args__ = (
        Index("ix_ai_kb_docs_ws_slug", "workspace_id", "slug"),
    )

    workspace_id: Mapped[str | None] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=True
    )
    slug: Mapped[str] = mapped_column(String(160), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    source_type: Mapped[str] = mapped_column(
        String(40), default="platform_doc", index=True, nullable=False
    )
    source_path: Mapped[str | None] = mapped_column(String(500), nullable=True)
    content_hash: Mapped[str] = mapped_column(String(64), default="", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    indexed_at: Mapped[datetime | None] = mapped_column(UTCDateTime(), nullable=True)


class AIKnowledgeChunk(UUIDMixin, Base):
    """Chunked section of an AIKnowledgeDocument with optional dense embedding vector."""

    __tablename__ = "ai_knowledge_chunks"
    __table_args__ = (Index("ix_ai_kb_chunks_doc_idx", "document_id", "chunk_index"),)

    document_id: Mapped[str] = mapped_column(
        ForeignKey("ai_knowledge_documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    chunk_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    heading: Mapped[str] = mapped_column(String(300), default="", nullable=False)
    content: Mapped[str] = mapped_column(Text, default="", nullable=False)
    token_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # Portable float-list JSON works on both PostgreSQL (with or without pgvector) and SQLite tests.
    embedding: Mapped[list[float] | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)


class WorkspaceAIMemory(UUIDMixin, TimestampMixin, Base):
    """Persistent per-workspace AI Brand & Design Memory (explicit rules + learned preferences)."""

    __tablename__ = "workspace_ai_memories"
    __table_args__ = (Index("ix_ws_ai_mem_ws_type", "workspace_id", "memory_type"),)

    workspace_id: Mapped[str] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), index=True, nullable=False
    )
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True
    )
    # "brand_rule" | "audience_profile" | "kept_design" | "discarded_design"
    memory_type: Mapped[str] = mapped_column(String(32), default="brand_rule", nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    weight: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
