import logging
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app import __version__
from app.api.v1.api import api_router
from app.core import database
from app.core.config import settings
from app.core.exceptions import error_response, register_exception_handlers
from app.core.logging import configure_logging
from app.core.tenancy import install_tenant_filter
from app.services import auth_service
from app.services.aws_credentials import load_aws_credentials
from app.services.media_service import resolve_writable_media_root
from app.workers.scheduler import Scheduler
from app.workers.sqs_worker import SqsWorker

install_tenant_filter()

configure_logging()
logger = logging.getLogger("app")


async def _ensure_workspace_aws_columns() -> None:
    """Ensure the AWS settings columns exist on workspaces even if alembic was not run yet."""
    statements = [
        "ALTER TABLE workspaces ADD COLUMN aws_access_key_id TEXT",
        "ALTER TABLE workspaces ADD COLUMN aws_secret_access_key TEXT",
        "ALTER TABLE workspaces ADD COLUMN aws_region VARCHAR(64) NOT NULL DEFAULT 'us-east-1'",
        "ALTER TABLE workspaces ADD COLUMN aws_encryption_disabled BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE workspaces ADD COLUMN aws_resource_prefix VARCHAR(64)",
        "ALTER TABLE workspaces ADD COLUMN ses_configuration_set VARCHAR(200)",
        "ALTER TABLE workspaces ADD COLUMN sqs_queue_url VARCHAR(1000)",
        "ALTER TABLE workspaces ADD COLUMN s3_bucket_name VARCHAR(255)",
        "ALTER TABLE workspaces ADD COLUMN aws_s3_media_enabled BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE email_stats_daily ADD COLUMN aws_region VARCHAR(64) NOT NULL DEFAULT ''",
        "ALTER TABLE campaigns ADD COLUMN aws_region VARCHAR(64)",
        "ALTER TABLE email_templates ADD COLUMN global_style JSON NOT NULL DEFAULT '{}'",
        "ALTER TABLE campaigns ADD COLUMN global_style JSON NOT NULL DEFAULT '{}'",
        "ALTER TABLE tags ADD COLUMN color VARCHAR(32) NOT NULL DEFAULT '#4f46e5'",
        "ALTER TABLE tags ADD COLUMN description VARCHAR(300) NOT NULL DEFAULT ''",
        "ALTER TABLE users ADD COLUMN avatar_url VARCHAR(1000)",
        "ALTER TABLE forms ADD COLUMN design JSON NOT NULL DEFAULT '{}'",
        "ALTER TABLE forms ADD COLUMN allowed_domains JSON NOT NULL DEFAULT '[]'",
        "ALTER TABLE campaigns ADD COLUMN segment_id VARCHAR(36)",
        "ALTER TABLE email_stats_daily ADD COLUMN complaints INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE email_messages ADD COLUMN complained_at TIMESTAMP",
        "ALTER TABLE email_messages ADD COLUMN automation_node_id VARCHAR(64)",
        "ALTER TABLE users ADD COLUMN role VARCHAR(32) NOT NULL DEFAULT 'user'",
        "ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE",
        "ALTER TABLE users ADD COLUMN last_login_at TIMESTAMP",
        "ALTER TABLE workspaces ADD COLUMN is_suspended BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE workspaces ADD COLUMN daily_send_limit INTEGER",
        "ALTER TABLE platform_settings ADD COLUMN key VARCHAR(64) NOT NULL DEFAULT 'default'",
        "ALTER TABLE platform_settings ADD COLUMN maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE",
        "ALTER TABLE platform_settings ADD COLUMN default_daily_send_limit INTEGER",
        "ALTER TABLE platform_settings ADD COLUMN announcement TEXT NOT NULL DEFAULT ''",
        "ALTER TABLE ai_settings ADD COLUMN credit_reset_period VARCHAR(24) NOT NULL DEFAULT 'monthly'",
        "ALTER TABLE ai_usage_logs ADD COLUMN key_source VARCHAR(24) NOT NULL DEFAULT 'platform'",
    ]
    for sql in statements:
        try:
            async with database.engine.begin() as conn:
                await conn.execute(text(sql))
        except Exception as exc:
            logger.debug("Skipping column ensure (%s): %s", sql[:48], exc)
    try:
        from app.models.admin import AdminAuditLog, PlatformSetting
        from app.models.ai import (
            AIConversation,
            AIKnowledgeChunk,
            AIKnowledgeDocument,
            AIMessage,
            AISettings,
            AIUsageLog,
            UserAIConfig,
            WorkspaceAIMemory,
        )

        async with database.engine.begin() as conn:
            await conn.run_sync(
                lambda sync_conn: database.Base.metadata.create_all(
                    sync_conn,
                    tables=[
                        AdminAuditLog.__table__,
                        PlatformSetting.__table__,
                        AISettings.__table__,
                        UserAIConfig.__table__,
                        AIConversation.__table__,
                        AIMessage.__table__,
                        AIUsageLog.__table__,
                        AIKnowledgeDocument.__table__,
                        AIKnowledgeChunk.__table__,
                        WorkspaceAIMemory.__table__,
                    ],
                )
            )
    except Exception:
        logger.warning("Could not ensure admin/AI tables on startup", exc_info=True)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    if settings.AUTO_CREATE_TABLES:
        await database.create_all()
    await _ensure_workspace_aws_columns()
    resolve_writable_media_root()

    try:
        from app.ai.provider import sync_env_ai_settings

        async with database.SessionLocal() as session:
            await auth_service.ensure_super_admin(session)
            await load_aws_credentials(session)
            await sync_env_ai_settings(session)
    except Exception:
        logger.warning("Could not preload Super Admin / AWS / AI settings on startup", exc_info=True)

    scheduler = Scheduler()
    if settings.SCHEDULER_ENABLED and settings.TASK_BACKEND == "inline":
        scheduler.start()

    sqs_worker = SqsWorker()
    if settings.SQS_WORKER_ENABLED:
        sqs_worker.start()

    logger.info("Management API requires a JWT access token")
    logger.info("%s v%s started (%s)", settings.APP_NAME, __version__, settings.ENVIRONMENT)
    try:
        yield
    finally:
        await sqs_worker.stop()
        await scheduler.stop()
        await database.engine.dispose()


def create_app() -> FastAPI:
    is_prod = settings.ENVIRONMENT == "production"
    app = FastAPI(
        title=settings.APP_NAME,
        version=__version__,
        description="Email marketing platform API.",
        lifespan=lifespan,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else f"{settings.API_V1_PREFIX}/openapi.json",
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            logger.exception(
                "Unhandled error [%s] %s %s", request_id, request.method, request.url.path
            )
            response = error_response(500, "Internal server error", "internal_error")
        elapsed_ms = (time.perf_counter() - start) * 1000
        is_docs_path = request.url.path in ("/docs", "/redoc", "/docs/oauth2-redirect")
        is_public_landing_page = request.url.path.startswith(
            f"{settings.API_V1_PREFIX}/public/pages/"
        )

        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time"] = f"{elapsed_ms:.1f}ms"
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        if not is_public_landing_page:
            response.headers.setdefault("X-Frame-Options", "DENY")
        if settings.ENVIRONMENT == "production":
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        if not is_docs_path:
            response.headers.setdefault("Content-Security-Policy", "default-src 'none'")
        response.headers.setdefault(
            "Permissions-Policy", "geolocation=(), microphone=(), camera=()"
        )
        media_prefix = f"{settings.MEDIA_URL_PATH.rstrip('/')}/"
        if request.url.path.startswith(
            ("/static/social-icons/", "/static/template-assets/", media_prefix)
        ):
            response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
        if not request.url.path.startswith(f"{settings.API_V1_PREFIX}/t/"):
            logger.info(
                "%s %s -> %s (%.1fms) [%s]",
                request.method,
                request.url.path,
                response.status_code,
                elapsed_ms,
                request_id,
            )
        return response

    class _StreamingSafeGZipMiddleware(GZipMiddleware):
        async def __call__(self, scope, receive, send):
            if scope.get("type") == "http" and scope.get("path", "").endswith("/ai/assistant/chat"):
                await self.app(scope, receive, send)
                return
            await super().__call__(scope, receive, send)

    app.add_middleware(_StreamingSafeGZipMiddleware, minimum_size=1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID", "X-API-Key"],
        expose_headers=["X-Request-ID", "Content-Disposition"],
    )

    public_form_prefix = f"{settings.API_V1_PREFIX}/public/forms/"

    @app.middleware("http")
    async def public_form_cors(request: Request, call_next):
        if not request.url.path.startswith(public_form_prefix):
            return await call_next(request)
        origin = request.headers.get("origin")
        cors_headers = {
            "Access-Control-Allow-Origin": origin or "*",
            "Vary": "Origin",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age": "86400",
        }
        if request.method == "OPTIONS":
            return Response(status_code=204, headers=cors_headers)
        response = await call_next(request)
        for key, value in cors_headers.items():
            response.headers[key] = value
        return response
    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    media_dir = resolve_writable_media_root()
    app.mount(settings.MEDIA_URL_PATH, StaticFiles(directory=media_dir), name="media")

    social_icons_dir = Path(__file__).resolve().parent / "static" / "social-icons"
    if social_icons_dir.is_dir():
        app.mount(
            "/static/social-icons",
            StaticFiles(directory=social_icons_dir),
            name="social-icons",
        )

    template_assets_dir = Path(__file__).resolve().parent / "static" / "template-assets"
    template_assets_dir.mkdir(parents=True, exist_ok=True)
    app.mount(
        "/static/template-assets",
        StaticFiles(directory=template_assets_dir),
        name="template-assets",
    )

    @app.get("/health", tags=["Health"])
    async def health() -> dict:
        return {"status": "ok", "version": __version__}

    @app.get("/health/ready", tags=["Health"])
    async def ready():
        try:
            async with database.engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
        except Exception:
            logger.exception("Readiness check failed")
            return error_response(503, "Database unavailable", "not_ready")
        return {"status": "ready"}

    return app


app = create_app()
