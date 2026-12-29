from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parents[2]
_DEFAULT_SECRET = "change-me-in-production-please-32+chars"  # noqa: S105
_DEFAULT_DATABASE_URL = "postgresql+asyncpg://postgres:root@127.0.0.1:5432/zozomarket"
_DEFAULT_SUPER_ADMIN_PASSWORD = "zozomarket@2026!"  # noqa: S105


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BASE_DIR / ".env", BASE_DIR / ".env.local"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- Application ---
    APP_NAME: str = "ZozoMarket API"
    ENVIRONMENT: Literal["development", "test", "staging", "production"] = "development"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"
    API_V1_PREFIX: str = "/api/v1"
    # Absolute public URL of this API; used to build tracking, unsubscribe and media links.
    PUBLIC_BASE_URL: str = Field(
        default="http://localhost:8000",
        validation_alias=AliasChoices("PUBLIC_BASE_URL", "BACKEND_URL", "REQUEST_URL"),
    )
    # URL of the frontend application making requests to this API.
    FRONTEND_URL: str = Field(
        default="http://localhost:3000",
        validation_alias=AliasChoices("FRONTEND_URL", "CLIENT_URL", "FRONTEND_REQUEST_URL"),
    )

    # --- Security & Auth ---
    SECRET_KEY: SecretStr = SecretStr(_DEFAULT_SECRET)
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 7
    # Public account registration toggle (set to false to temporarily stop signup)
    SIGNUP_ENABLED: bool = Field(
        default=True,
        validation_alias=AliasChoices("SIGNUP_ENABLED", "ALLOW_SIGNUP"),
    )
    # Optional service keys. The dashboard signs in with a JWT; an empty list does not
    # open the management API.
    API_KEYS: Annotated[list[str], NoDecode] = Field(default_factory=list)
    WEBHOOK_SECRET: SecretStr | None = None
    RECAPTCHA_ENABLED: bool = False
    RECAPTCHA_VERSION: Literal["v2", "v3"] = "v2"
    RECAPTCHA_SITE_KEY: str = ""
    RECAPTCHA_SECRET_KEY: SecretStr | None = None
    RECAPTCHA_MIN_SCORE: float = 0.5
    SESSION_IDLE_MINUTES: int = 0
    SUPER_ADMIN_EMAIL: str = "zozomarket@root"
    SUPER_ADMIN_PASSWORD: str = _DEFAULT_SUPER_ADMIN_PASSWORD
    SUPER_ADMIN_NAME: str = "Super Admin"

    # --- CORS ---
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )

    # --- Database ---
    DATABASE_URL: str = _DEFAULT_DATABASE_URL
    DATABASE_ECHO: bool = False
    DATABASE_POOL_SIZE: int = 10
    DATABASE_MAX_OVERFLOW: int = 20
    # Production applies schema with `alembic upgrade head` and starts with an empty database.
    AUTO_CREATE_TABLES: bool = False
    SEED_DEMO_DATA: bool = False

    # --- Background work ---
    TASK_BACKEND: Literal["inline", "celery"] = "inline"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"
    # In "inline" mode the API process polls for due campaigns/automation steps.
    SCHEDULER_ENABLED: bool = True
    SCHEDULER_INTERVAL_SECONDS: int = 5
    SEND_BATCH_SIZE: int = 200
    EMAIL_RATE_LIMIT_PER_SECOND: float = 0.0

    # --- Email delivery ---
    EMAIL_PROVIDER: Literal["console", "resend", "ses"] = "console"
    EMAIL_FROM_ADDRESS: str = "hello@zozomarket.local"
    EMAIL_FROM_NAME: str = "ZozoMarket"
    AWS_ACCESS_KEY_ID: str | None = None
    AWS_SECRET_ACCESS_KEY: SecretStr | None = None
    AWS_REGION: str = "ap-southeast-2"
    SES_FROM_EMAIL: str = ""
    SES_CONFIGURATION_SET: str = ""
    # CloudWatch dimension published by the SES configuration set.
    SES_CLOUDWATCH_DIMENSION_NAME: str = "campaign"
    SES_CLOUDWATCH_DIMENSION_VALUE: str = "zozomarket"
    # SQS Event Pipeline for SES granular open/click/bounce tracking
    SQS_QUEUE_URL: str = ""
    SQS_WORKER_ENABLED: bool = True
    SQS_POLL_INTERVAL_SECONDS: float = 5.0
    SQS_MAX_MESSAGES: int = 10
    SQS_WAIT_TIME_SECONDS: int = 20
    RESEND_API_KEY: SecretStr | None = None
    EMAIL_TRACKING_ENABLED: bool = True

    # --- Media ---
    MEDIA_ROOT: Path = BASE_DIR / "storage" / "media"
    MEDIA_URL_PATH: str = "/media"
    MEDIA_MAX_UPLOAD_MB: int = 50

    # --- AI Platform Assistant (Provider-Agnostic) ---
    AI_ENABLED: bool = True
    AI_PROVIDER: str = "gemini"
    AI_MODEL: str = "gemini-2.5-flash"
    AI_EMBEDDING_PROVIDER: Literal["local", "gemini", "openai", "none"] = "local"
    AI_EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    AI_EMBEDDING_DIMENSIONS: int = 384
    AI_EMBEDDING_CACHE_DIR: Path = BASE_DIR / "storage" / "models"
    AI_API_KEY: SecretStr | None = None
    AI_TEMPERATURE: float = 0.3
    AI_MAX_OUTPUT_TOKENS: int = 4096
    AI_REQUEST_TIMEOUT_SECONDS: int = 45
    AI_RATE_LIMIT_PER_MINUTE: int = 15
    AI_DAILY_TOKEN_LIMIT_DEFAULT: int = 100_000
    AI_KB_VECTOR_ENABLED: bool = True
    AI_DOCS_DIR: Path = BASE_DIR.parent / "documentation"

    @field_validator("API_KEYS", "CORS_ORIGINS", mode="before")
    @classmethod
    def _split_csv(cls, value: object) -> object:
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value

    @field_validator("DATABASE_URL")
    @classmethod
    def _async_driver(cls, value: str) -> str:
        # Accept plain URLs from hosting providers and coerce them to async drivers.
        if value.startswith("postgres://"):
            value = "postgresql://" + value.removeprefix("postgres://")
        if value.startswith("postgresql://"):
            value = "postgresql+asyncpg://" + value.removeprefix("postgresql://")
        if value.startswith("sqlite:///"):
            value = "sqlite+aiosqlite:///" + value.removeprefix("sqlite:///")
        if value.startswith("mysql://"):
            value = "mysql+asyncmy://" + value.removeprefix("mysql://")
        return value

    @model_validator(mode="after")
    def _normalize_urls(self) -> "Settings":
        self.PUBLIC_BASE_URL = self.PUBLIC_BASE_URL.rstrip("/")
        self.FRONTEND_URL = self.FRONTEND_URL.rstrip("/")
        if self.FRONTEND_URL and self.FRONTEND_URL not in self.CORS_ORIGINS:
            self.CORS_ORIGINS.append(self.FRONTEND_URL)
        return self

    @model_validator(mode="after")
    def _production_guards(self) -> "Settings":
        if self.ENVIRONMENT == "production":
            secret_value = self.SECRET_KEY.get_secret_value()
            if secret_value == _DEFAULT_SECRET:
                raise ValueError("SECRET_KEY must be set in production")
            if len(secret_value) < 32:
                raise ValueError("SECRET_KEY must be at least 32 characters in production")
            if self.WEBHOOK_SECRET is None or not self.WEBHOOK_SECRET.get_secret_value().strip():
                raise ValueError(
                    "WEBHOOK_SECRET must be set in production to secure the webhook endpoint"
                )
            if self.SEED_DEMO_DATA:
                raise ValueError("SEED_DEMO_DATA must be false in production")
            if self.AUTO_CREATE_TABLES:
                raise ValueError("AUTO_CREATE_TABLES must be false in production")
            if "localhost" in self.PUBLIC_BASE_URL or "127.0.0.1" in self.PUBLIC_BASE_URL:
                raise ValueError("PUBLIC_BASE_URL must be the public API address in production")
            if self.DATABASE_URL == _DEFAULT_DATABASE_URL:
                raise ValueError("DATABASE_URL must be set in production")
            if (
                not self.SUPER_ADMIN_PASSWORD.strip()
                or self.SUPER_ADMIN_PASSWORD == _DEFAULT_SUPER_ADMIN_PASSWORD
            ):
                raise ValueError("SUPER_ADMIN_PASSWORD must be changed from the default in production")
            if self.RECAPTCHA_ENABLED and (
                not self.RECAPTCHA_SITE_KEY.strip()
                or self.RECAPTCHA_SECRET_KEY is None
                or not self.RECAPTCHA_SECRET_KEY.get_secret_value().strip()
            ):
                raise ValueError(
                    "RECAPTCHA_SITE_KEY and RECAPTCHA_SECRET_KEY must be set when RECAPTCHA_ENABLED is true"
                )
        return self

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def auth_enabled(self) -> bool:
        return bool(self.API_KEYS)

    @property
    def media_max_upload_bytes(self) -> int:
        return self.MEDIA_MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
