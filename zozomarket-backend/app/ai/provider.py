"""Provider-agnostic Pydantic AI model factory backed by generic `AI_API_KEY`."""

from contextvars import ContextVar
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import ServiceUnavailableError
from app.models.ai import AISettings, UserAIConfig
from app.services.aws_credentials import decrypt_credential

SUPPORTED_PROVIDERS = ("gemini", "openai", "anthropic")
SUPPORTED_CREDIT_PERIODS = ("monthly", "daily", "total")
DEFAULT_MODEL_BY_PROVIDER: dict[str, str] = {
    "gemini": "gemini-2.5-flash",
    "openai": "gpt-4o-mini",
    "anthropic": "claude-3-5-haiku-latest",
}

# Test hook allowing unit tests to inject Pydantic AI TestModel / FunctionModel cleanly.
_test_model_override: ContextVar[Any | None] = ContextVar("ai_test_model_override", default=None)


def set_test_model_override(model: Any | None):
    return _test_model_override.set(model)


def reset_test_model_override(token) -> None:
    _test_model_override.reset(token)


@dataclass(slots=True, frozen=True)
class RuntimeAIConfig:
    ai_enabled: bool
    provider: str
    model_name: str
    embedding_provider: str
    embedding_model: str
    temperature: float
    max_output_tokens: int
    rate_limit_per_minute: int
    default_daily_token_limit: int
    credit_reset_period: str
    api_key_configured: bool


@dataclass(slots=True, frozen=True)
class EffectiveUserAIConfig:
    runtime: RuntimeAIConfig
    key_source: Literal["platform", "byok"]
    provider: str
    model_name: str
    api_key: str | None
    has_own_key: bool
    custom_provider: str | None
    custom_model_name: str | None
    user_token_limit: int | None
    effective_token_limit: int


def get_ai_api_key() -> str | None:
    """Return the configured generic `AI_API_KEY` secret value, or None if unset."""
    if settings.AI_API_KEY is None:
        return None
    raw = settings.AI_API_KEY.get_secret_value().strip()
    return raw or None


async def get_or_create_ai_settings(db: AsyncSession) -> AISettings:
    """Fetch the singleton `ai_settings` row, seeding defaults from environment config."""
    row = (
        await db.execute(select(AISettings).where(AISettings.key == "default"))
    ).scalar_one_or_none()
    if row is not None:
        return row
    row = AISettings(
        key="default",
        ai_enabled=settings.AI_ENABLED,
        provider=settings.AI_PROVIDER.lower().strip(),
        model_name=settings.AI_MODEL.strip(),
        embedding_model=settings.AI_EMBEDDING_MODEL.strip(),
        temperature=settings.AI_TEMPERATURE,
        max_output_tokens=settings.AI_MAX_OUTPUT_TOKENS,
        rate_limit_per_minute=settings.AI_RATE_LIMIT_PER_MINUTE,
        default_daily_token_limit=settings.AI_DAILY_TOKEN_LIMIT_DEFAULT,
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def sync_env_ai_settings(db: AsyncSession) -> AISettings:
    """Sync provider/model defaults from `.env` into `ai_settings` on server startup."""
    row = await get_or_create_ai_settings(db)
    changed = False
    env_provider = settings.AI_PROVIDER.lower().strip()
    env_model = settings.AI_MODEL.strip()
    env_embedding = settings.AI_EMBEDDING_MODEL.strip()

    if row.provider != env_provider:
        row.provider = env_provider
        changed = True
    if row.model_name != env_model:
        row.model_name = env_model
        changed = True
    if row.embedding_model != env_embedding:
        row.embedding_model = env_embedding
        changed = True
    if row.max_output_tokens < settings.AI_MAX_OUTPUT_TOKENS:
        row.max_output_tokens = settings.AI_MAX_OUTPUT_TOKENS
        changed = True

    if changed:
        await db.commit()
        await db.refresh(row)
    return row


async def resolve_runtime_config(db: AsyncSession) -> RuntimeAIConfig:
    row = await get_or_create_ai_settings(db)
    period = (row.credit_reset_period or "monthly").lower().strip()
    if period not in SUPPORTED_CREDIT_PERIODS:
        period = "monthly"
    return RuntimeAIConfig(
        ai_enabled=row.ai_enabled,
        provider=(row.provider or settings.AI_PROVIDER).lower().strip(),
        model_name=(row.model_name or settings.AI_MODEL).strip(),
        embedding_provider=settings.AI_EMBEDDING_PROVIDER.lower().strip(),
        embedding_model=(row.embedding_model or settings.AI_EMBEDDING_MODEL).strip(),
        temperature=row.temperature,
        max_output_tokens=row.max_output_tokens,
        rate_limit_per_minute=row.rate_limit_per_minute,
        default_daily_token_limit=row.default_daily_token_limit,
        credit_reset_period=period,
        api_key_configured=get_ai_api_key() is not None,
    )


async def get_or_create_user_ai_config(
    db: AsyncSession, user_id: str, workspace_id: str
) -> UserAIConfig:
    row = (
        await db.execute(select(UserAIConfig).where(UserAIConfig.user_id == user_id))
    ).scalar_one_or_none()
    if row is not None:
        return row
    row = UserAIConfig(
        user_id=user_id,
        workspace_id=workspace_id,
        token_limit=None,
        key_source="platform",
    )
    db.add(row)
    await db.commit()
    await db.refresh(row)
    return row


async def resolve_effective_user_ai_config(
    db: AsyncSession, user_id: str, workspace_id: str
) -> EffectiveUserAIConfig:
    runtime = await resolve_runtime_config(db)
    user_cfg = await get_or_create_user_ai_config(db, user_id, workspace_id)

    decrypted_own_key = decrypt_credential(user_cfg.custom_api_key_encrypted)
    has_own_key = bool(decrypted_own_key)
    key_source: Literal["platform", "byok"] = (
        "byok" if (user_cfg.key_source == "byok") else "platform"
    )

    if key_source == "byok":
        provider = (user_cfg.custom_provider or runtime.provider).lower().strip()
        model_name = (
            (user_cfg.custom_model_name or "").strip()
            or DEFAULT_MODEL_BY_PROVIDER.get(provider, runtime.model_name)
        )
        api_key = decrypted_own_key or None
    else:
        provider = runtime.provider
        model_name = runtime.model_name
        api_key = get_ai_api_key()

    effective_limit = (
        user_cfg.token_limit
        if user_cfg.token_limit is not None
        else runtime.default_daily_token_limit
    )

    return EffectiveUserAIConfig(
        runtime=runtime,
        key_source=key_source,
        provider=provider,
        model_name=model_name,
        api_key=api_key,
        has_own_key=has_own_key,
        custom_provider=user_cfg.custom_provider,
        custom_model_name=user_cfg.custom_model_name,
        user_token_limit=user_cfg.token_limit,
        effective_token_limit=max(0, int(effective_limit or 0)),
    )


def build_pydantic_ai_model(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Any:
    """Construct a Pydantic AI model instance for platform or user BYOK credentials."""
    override = _test_model_override.get()
    if override is not None:
        return override

    api_key = api_key_override if api_key_override is not None else get_ai_api_key()
    if not api_key:
        raise ServiceUnavailableError(
            "Zozo AI isn't set up yet. Please contact your administrator or add your own API key in Settings → AI Settings.",
            code="ai_not_configured",
        )

    provider = (provider_override or config.provider).lower().strip()
    model_name = (model_override or config.model_name).strip()

    if provider in ("gemini", "google", "google-gla"):
        import httpx2
        from pydantic_ai.models.google import GoogleModel
        from pydantic_ai.providers.google import GoogleProvider

        http_client = httpx2.AsyncClient(timeout=httpx2.Timeout(90.0, connect=20.0))
        return GoogleModel(
            model_name, provider=GoogleProvider(api_key=api_key, http_client=http_client)
        )

    if provider == "openai":
        from pydantic_ai.models.openai import OpenAIChatModel
        from pydantic_ai.providers.openai import OpenAIProvider

        return OpenAIChatModel(model_name, provider=OpenAIProvider(api_key=api_key))

    if provider == "anthropic":
        from pydantic_ai.models.anthropic import AnthropicModel
        from pydantic_ai.providers.anthropic import AnthropicProvider

        return AnthropicModel(model_name, provider=AnthropicProvider(api_key=api_key))

    raise ServiceUnavailableError(
        "This AI provider isn't supported. Please choose Gemini, OpenAI, or Anthropic in Settings → AI Settings.",
        code="ai_unsupported_provider",
    )
