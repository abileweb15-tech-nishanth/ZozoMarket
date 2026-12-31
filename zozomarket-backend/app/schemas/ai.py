"""Pydantic v2 schemas for user-facing AI Assistant and Super Admin AI Management APIs."""

from datetime import datetime
from typing import Any, Literal

from pydantic import Field, field_validator

from app.schemas.common import CamelModel, InputModel

MAX_ASSISTANT_PROMPT_WORDS = 150

# ---------------------------------------------------------------------------
# User-facing Assistant schemas
# ---------------------------------------------------------------------------


class AssistantCitation(CamelModel):
    label: str
    href: str
    external: bool = True


class AssistantActionLink(CamelModel):
    label: str
    href: str


class AssistantChatRequest(InputModel):
    message: str = Field(min_length=1, max_length=1500)
    conversation_id: str | None = None
    page_key: str = Field(default="/dashboard", max_length=120)
    page_label: str = Field(default="Dashboard", max_length=120)
    scope: Literal["page", "platform"] = "page"

    @field_validator("message")
    @classmethod
    def validate_word_limit(cls, value: str) -> str:
        words = value.strip().split()
        if not words:
            raise ValueError("Message cannot be empty.")
        if len(words) > MAX_ASSISTANT_PROMPT_WORDS:
            raise ValueError(
                f"Message is limited to {MAX_ASSISTANT_PROMPT_WORDS} words "
                f"(received {len(words)} words)."
            )
        return value


class AssistantFeedbackRequest(InputModel):
    feedback: Literal["up", "down"] | None = None


class AIMessageRead(CamelModel):
    id: str
    conversation_id: str
    role: str
    content: str
    citations: list[dict[str, Any]] = Field(default_factory=list)
    actions: list[dict[str, Any]] = Field(default_factory=list)
    feedback: str | None = None
    status: str = "complete"
    page_label: str | None = None
    created_at: datetime


class AIConversationSummary(CamelModel):
    id: str
    title: str
    agent_type: str
    last_page_key: str | None = None
    message_count: int = 0
    created_at: datetime
    updated_at: datetime


class AIConversationDetail(CamelModel):
    id: str
    title: str
    agent_type: str
    last_page_key: str | None = None
    created_at: datetime
    updated_at: datetime
    messages: list[AIMessageRead] = Field(default_factory=list)


class UserAIUsageSummary(CamelModel):
    ai_enabled: bool
    provider: str
    model_name: str
    key_source: Literal["platform", "byok"] = "platform"
    has_own_key: bool = False
    tokens_used_today: int
    daily_token_limit: int
    requests_today: int
    platform_tokens_used: int = 0
    platform_token_limit: int = 0
    remaining_platform_tokens: int | None = None
    credits_exhausted: bool = False
    credit_reset_period: str = "monthly"


class UserAISettingsRead(CamelModel):
    ai_enabled: bool
    key_source: Literal["platform", "byok"]
    has_own_key: bool
    custom_provider: str | None = None
    custom_model_name: str | None = None
    platform_provider: str
    platform_model_name: str
    platform_tokens_used: int
    platform_token_limit: int
    remaining_platform_tokens: int | None = None
    credits_exhausted: bool
    credit_reset_period: str
    supported_providers: list[str]
    default_models_by_provider: dict[str, str]


class UserAISettingsUpdate(InputModel):
    key_source: Literal["platform", "byok"] | None = None
    custom_provider: str | None = Field(default=None, max_length=64)
    custom_model_name: str | None = Field(default=None, max_length=120)
    custom_api_key: str | None = Field(default=None, max_length=512)
    clear_api_key: bool = False


class UserAIKeyTestRequest(InputModel):
    provider: str | None = Field(default=None, max_length=64)
    model_name: str | None = Field(default=None, max_length=120)
    api_key: str | None = Field(default=None, max_length=512)


class UserAIKeyTestRead(CamelModel):
    ok: bool
    provider: str
    model_name: str
    message: str


# ---------------------------------------------------------------------------
# Super Admin AI Management schemas
# ---------------------------------------------------------------------------


class AdminAIOverviewRead(CamelModel):
    total_input_tokens: int
    total_output_tokens: int
    total_tokens: int
    total_requests: int
    successful_requests: int
    failed_requests: int
    success_rate: float
    avg_latency_ms: int
    active_provider: str
    active_model: str
    ai_enabled: bool
    api_key_configured: bool
    kb_documents: int
    kb_chunks: int


class AdminAIUsagePoint(CamelModel):
    bucket: str
    input_tokens: int
    output_tokens: int
    total_tokens: int
    requests: int
    failed_requests: int


class AdminAIUserUsageRead(CamelModel):
    user_id: str | None
    user_name: str
    user_email: str
    workspace_id: str
    workspace_name: str
    total_requests: int
    failed_requests: int
    input_tokens: int
    output_tokens: int
    total_tokens: int
    platform_tokens_used: int = 0
    byok_tokens_used: int = 0
    token_limit: int | None = None
    effective_token_limit: int = 0
    key_source: str = "platform"
    has_own_key: bool = False
    last_used_at: datetime | None = None


class AdminAIUserLimitUpdate(InputModel):
    # None = inherit platform default; 0 = unlimited platform credits
    token_limit: int | None = Field(default=None, ge=0, le=50_000_000)


class AdminAIUsageLogRead(CamelModel):
    id: str
    workspace_id: str
    workspace_name: str
    user_id: str | None
    user_email: str
    conversation_id: str | None
    feature: str
    key_source: str = "platform"
    provider: str
    model_name: str
    input_tokens: int
    output_tokens: int
    cached_tokens: int
    total_tokens: int
    provider_requests: int
    latency_ms: int
    status: str
    error_code: str | None = None
    error_message: str | None = None
    page_context: str | None = None
    prompt_preview: str | None = None
    tool_calls: list[str] = Field(default_factory=list)
    request_id: str | None = None
    created_at: datetime


class AdminAISettingsRead(CamelModel):
    ai_enabled: bool
    provider: str
    model_name: str
    embedding_model: str
    temperature: float
    max_output_tokens: int
    rate_limit_per_minute: int
    default_daily_token_limit: int
    credit_reset_period: str = "monthly"
    api_key_configured: bool
    supported_providers: list[str]
    kb_documents: int
    kb_chunks: int
    kb_embedded_chunks: int
    kb_last_indexed_at: datetime | None = None


class AdminAISettingsUpdate(InputModel):
    ai_enabled: bool | None = None
    provider: str | None = Field(default=None, min_length=2, max_length=64)
    model_name: str | None = Field(default=None, min_length=2, max_length=120)
    embedding_model: str | None = Field(default=None, min_length=2, max_length=120)
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    max_output_tokens: int | None = Field(default=None, ge=100, le=8192)
    rate_limit_per_minute: int | None = Field(default=None, ge=0, le=1000)
    default_daily_token_limit: int | None = Field(default=None, ge=0, le=50_000_000)
    credit_reset_period: Literal["monthly", "daily", "total"] | None = None


class AdminKBReindexRead(CamelModel):
    documents_scanned: int
    documents_updated: int
    chunks_created: int
    embedded_chunks: int


# ---------------------------------------------------------------------------
# AI Email Builder schemas (Visual Blocks & Responsive HTML)
# ---------------------------------------------------------------------------

MAX_EMAIL_BUILDER_PROMPT_WORDS = 250


def _validate_email_builder_prompt(value: str) -> str:
    words = value.strip().split()
    if not words:
        raise ValueError("Prompt cannot be empty.")
    if len(words) > MAX_EMAIL_BUILDER_PROMPT_WORDS:
        raise ValueError(
            f"Prompt is limited to {MAX_EMAIL_BUILDER_PROMPT_WORDS} words "
            f"(received {len(words)} words)."
        )
    return value


class AIEmailBuilderBlocksRequest(InputModel):
    prompt: str = Field(min_length=1, max_length=2500)
    tone: Literal["Friendly", "Professional", "Urgent", "Minimal"] = "Friendly"
    mode: Literal["create", "refine"] = "create"
    style: str = Field(default="auto", max_length=32)
    avoid_theme: str | None = Field(default=None, max_length=32)
    current_subject: str = Field(default="", max_length=300)
    current_preheader: str = Field(default="", max_length=300)
    current_blocks: list[dict[str, Any]] = Field(default_factory=list, max_length=50)
    current_global_style: dict[str, Any] = Field(default_factory=dict)

    @field_validator("prompt")
    @classmethod
    def check_prompt_words(cls, value: str) -> str:
        return _validate_email_builder_prompt(value)


class AIEmailBuilderBlocksResponse(CamelModel):
    subject: str
    preheader: str
    blocks: list[dict[str, Any]]
    global_style: dict[str, Any]
    summary: str
    theme: str = "saas_modern"
    theme_label: str = "SaaS Modern"
    quality_score: int = 100
    usage: dict[str, int] = Field(default_factory=dict)


class AIEmailBuilderHtmlRequest(InputModel):
    prompt: str = Field(min_length=1, max_length=2500)
    tone: Literal["Friendly", "Professional", "Urgent", "Minimal"] = "Friendly"
    mode: Literal["create", "refine"] = "create"
    style: str = Field(default="auto", max_length=32)
    avoid_theme: str | None = Field(default=None, max_length=32)
    current_subject: str = Field(default="", max_length=300)
    current_preheader: str = Field(default="", max_length=300)
    current_html: str = Field(default="", max_length=250_000)

    @field_validator("prompt")
    @classmethod
    def check_prompt_words(cls, value: str) -> str:
        return _validate_email_builder_prompt(value)


class AIEmailBuilderHtmlResponse(CamelModel):
    subject: str
    preheader: str
    html: str
    summary: str
    theme: str = "saas_modern"
    theme_label: str = "SaaS Modern"
    quality_score: int = 100
    usage: dict[str, int] = Field(default_factory=dict)


class AIEmailBuilderFeedbackRequest(InputModel):
    outcome: Literal["kept", "discarded", "retried"]
    theme: str = Field(default="auto", max_length=48)
    tone: str = Field(default="Friendly", max_length=32)
    target_kind: Literal["visual", "html"] = "visual"
    summary: str = Field(default="", max_length=240)
    prompt: str = Field(default="", max_length=300)


class WorkspaceAIMemoryCreate(InputModel):
    memory_type: Literal["brand_rule", "audience_profile"] = "brand_rule"
    title: str = Field(min_length=2, max_length=160)
    content: str = Field(min_length=4, max_length=600)


class WorkspaceAIMemoryRead(CamelModel):
    id: str
    memory_type: str
    title: str
    content: str
    metadata_json: dict[str, Any] = Field(default_factory=dict)
    weight: int
    is_active: bool
    created_at: datetime
    updated_at: datetime
