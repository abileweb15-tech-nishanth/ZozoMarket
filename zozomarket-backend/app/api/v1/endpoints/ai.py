"""User-facing AI Platform Assistant API routes (/api/v1/ai/*)."""

import asyncio
import json
import logging
import time
from collections.abc import AsyncIterator
from datetime import UTC, datetime

import anyio
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic_ai.messages import ModelMessage, ModelRequest, ModelResponse, TextPart, UserPromptPart
from sqlalchemy import delete, func, select

from app.ai.agents.deps import AssistantDeps
from app.ai.agents.platform_assistant import build_platform_assistant_agent
from app.ai.gateway import (
    enforce_user_ai_guardrails,
    get_user_platform_tokens_used,
    get_workspace_daily_tokens,
    log_ai_usage,
    scrub_sensitive,
)
from app.ai.provider import (
    DEFAULT_MODEL_BY_PROVIDER,
    SUPPORTED_PROVIDERS,
    build_pydantic_ai_model,
    get_or_create_user_ai_config,
    resolve_effective_user_ai_config,
)
from app.api.deps import CurrentUser, DbSession, PageParams
from app.core import database
from app.core.exceptions import AppError, NotFoundError
from app.core.tenancy import workspace_scope
from app.models.ai import AIConversation, AIMessage, AIUsageLog
from app.models.base import utcnow
from app.schemas.ai import (
    AIConversationDetail,
    AIConversationSummary,
    AIMessageRead,
    AssistantChatRequest,
    AssistantFeedbackRequest,
    UserAIKeyTestRead,
    UserAIKeyTestRequest,
    UserAISettingsRead,
    UserAISettingsUpdate,
    UserAIUsageSummary,
)
from app.schemas.common import ApiResponse, ListResponse, SuccessResponse
from app.services.aws_credentials import encrypt_credential

logger = logging.getLogger("app.api.ai")

router = APIRouter(prefix="/ai", tags=["AI Assistant"])


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _derive_title(prompt: str) -> str:
    cleaned = " ".join(prompt.split()).strip()
    if len(cleaned) <= 60:
        return cleaned or "New chat"
    return cleaned[:59].rstrip() + "…"


def _build_message_history(rows: list[AIMessage]) -> list[ModelMessage]:
    history: list[ModelMessage] = []
    for msg in rows[-10:]:
        if not msg.content:
            continue
        if msg.role == "user":
            history.append(ModelRequest(parts=[UserPromptPart(content=msg.content)]))
        elif msg.role == "assistant":
            history.append(ModelResponse(parts=[TextPart(content=msg.content)]))
    return history


async def _build_user_ai_settings_read(db: DbSession, user: CurrentUser) -> UserAISettingsRead:
    eff = await resolve_effective_user_ai_config(db, user.id, user.workspace_id)
    used = await get_user_platform_tokens_used(db, user.id, eff.runtime.credit_reset_period)
    limit = eff.effective_token_limit
    remaining = max(0, limit - used) if limit > 0 else None
    exhausted = limit > 0 and used >= limit
    return UserAISettingsRead(
        ai_enabled=eff.runtime.ai_enabled,
        key_source=eff.key_source,
        has_own_key=eff.has_own_key,
        custom_provider=eff.custom_provider,
        custom_model_name=eff.custom_model_name,
        platform_provider=eff.runtime.provider,
        platform_model_name=eff.runtime.model_name,
        platform_tokens_used=used,
        platform_token_limit=limit,
        remaining_platform_tokens=remaining,
        credits_exhausted=exhausted,
        credit_reset_period=eff.runtime.credit_reset_period,
        supported_providers=list(SUPPORTED_PROVIDERS),
        default_models_by_provider=dict(DEFAULT_MODEL_BY_PROVIDER),
    )


@router.get("/settings", response_model=ApiResponse[UserAISettingsRead])
async def get_my_ai_settings(db: DbSession, user: CurrentUser):
    return ApiResponse(data=await _build_user_ai_settings_read(db, user))


@router.patch("/settings", response_model=ApiResponse[UserAISettingsRead])
async def update_my_ai_settings(
    db: DbSession, user: CurrentUser, body: UserAISettingsUpdate
):
    row = await get_or_create_user_ai_config(db, user.id, user.workspace_id)

    if body.custom_provider is not None:
        normalized = body.custom_provider.lower().strip()
        if normalized and normalized not in SUPPORTED_PROVIDERS:
            raise AppError(
                f"Unsupported provider '{normalized}'. Choose one of: {', '.join(SUPPORTED_PROVIDERS)}.",
                code="validation_error",
            )
        row.custom_provider = normalized or None

    if body.custom_model_name is not None:
        row.custom_model_name = body.custom_model_name.strip() or None

    if body.clear_api_key:
        row.custom_api_key_encrypted = None
        if row.key_source == "byok" and body.key_source != "byok":
            row.key_source = "platform"
    elif body.custom_api_key is not None:
        cleaned_key = body.custom_api_key.strip()
        if cleaned_key:
            row.custom_api_key_encrypted = encrypt_credential(cleaned_key)

    if body.key_source is not None:
        if body.key_source == "byok" and not row.custom_api_key_encrypted:
            raise AppError(
                "Please enter and save your own API key before switching to My Own API Key mode.",
                code="byok_key_missing",
            )
        row.key_source = body.key_source

    await db.commit()
    return ApiResponse(data=await _build_user_ai_settings_read(db, user))


@router.post("/settings/test", response_model=ApiResponse[UserAIKeyTestRead])
async def test_my_ai_key(
    db: DbSession, user: CurrentUser, body: UserAIKeyTestRequest
):
    from pydantic_ai import Agent
    from pydantic_ai.settings import ModelSettings

    eff = await resolve_effective_user_ai_config(db, user.id, user.workspace_id)
    provider = (body.provider or eff.custom_provider or eff.runtime.provider).lower().strip()
    if provider not in SUPPORTED_PROVIDERS:
        raise AppError(
            f"Unsupported provider '{provider}'. Choose one of: {', '.join(SUPPORTED_PROVIDERS)}.",
            code="validation_error",
        )
    model_name = (
        (body.model_name or "").strip()
        or (eff.custom_model_name or "").strip()
        or DEFAULT_MODEL_BY_PROVIDER.get(provider, eff.runtime.model_name)
    )
    raw_key = (body.api_key or "").strip() or (eff.api_key if eff.has_own_key else "")
    if not raw_key:
        raise AppError("Provide an API key or save one first to test.", code="byok_key_missing")

    try:
        model = build_pydantic_ai_model(
            eff.runtime,
            api_key_override=raw_key,
            provider_override=provider,
            model_override=model_name,
        )
        ping_agent: Agent[None, str] = Agent(
            model=model,
            model_settings=ModelSettings(max_tokens=16, temperature=0.0),
        )
        await ping_agent.run("Reply with OK.")
        return ApiResponse(
            data=UserAIKeyTestRead(
                ok=True,
                provider=provider,
                model_name=model_name,
                message=f"Connected successfully to {provider.upper()} ({model_name}).",
            )
        )
    except Exception as exc:
        safe_msg = scrub_sensitive(str(exc), extra_secret=raw_key, max_len=240) or "Connection failed"
        return ApiResponse(
            data=UserAIKeyTestRead(
                ok=False,
                provider=provider,
                model_name=model_name,
                message=safe_msg,
            )
        )


@router.get("/usage/me", response_model=ApiResponse[UserAIUsageSummary])
async def get_my_ai_usage(db: DbSession, user: CurrentUser):
    eff = await resolve_effective_user_ai_config(db, user.id, user.workspace_id)
    tokens_today = await get_workspace_daily_tokens(db, user.workspace_id)
    platform_used = await get_user_platform_tokens_used(
        db, user.id, eff.runtime.credit_reset_period
    )
    limit = eff.effective_token_limit
    remaining = max(0, limit - platform_used) if limit > 0 else None
    day_start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    reqs_today = (
        await db.execute(
            select(func.count(AIUsageLog.id)).where(
                AIUsageLog.workspace_id == user.workspace_id,
                AIUsageLog.created_at >= day_start,
            )
        )
    ).scalar_one()
    return ApiResponse(
        data=UserAIUsageSummary(
            ai_enabled=eff.runtime.ai_enabled,
            provider=eff.provider,
            model_name=eff.model_name,
            key_source=eff.key_source,
            has_own_key=eff.has_own_key,
            tokens_used_today=tokens_today,
            daily_token_limit=limit,
            requests_today=int(reqs_today or 0),
            platform_tokens_used=platform_used,
            platform_token_limit=limit,
            remaining_platform_tokens=remaining,
            credits_exhausted=limit > 0 and platform_used >= limit,
            credit_reset_period=eff.runtime.credit_reset_period,
        )
    )


@router.get("/assistant/conversations", response_model=ListResponse[AIConversationSummary])
async def list_conversations(db: DbSession, user: CurrentUser, page: PageParams):
    base_where = [
        AIConversation.workspace_id == user.workspace_id,
        AIConversation.user_id == user.id,
        AIConversation.agent_type == "platform_assistant",
    ]
    total = (
        await db.execute(select(func.count(AIConversation.id)).where(*base_where))
    ).scalar_one()
    convs = (
        await db.execute(
            select(AIConversation)
            .where(*base_where)
            .order_by(AIConversation.updated_at.desc())
            .offset(page.offset)
            .limit(page.limit)
        )
    ).scalars().all()

    counts: dict[str, int] = {}
    if convs:
        conv_ids = [c.id for c in convs]
        rows = (
            await db.execute(
                select(AIMessage.conversation_id, func.count(AIMessage.id))
                .where(AIMessage.conversation_id.in_(conv_ids))
                .group_by(AIMessage.conversation_id)
            )
        ).all()
        counts = {cid: int(cnt) for cid, cnt in rows}

    items = [
        AIConversationSummary(
            id=c.id,
            title=c.title,
            agent_type=c.agent_type,
            last_page_key=c.last_page_key,
            message_count=counts.get(c.id, 0),
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in convs
    ]
    return page.response(items, int(total or 0))


@router.get("/assistant/conversations/{conversation_id}", response_model=ApiResponse[AIConversationDetail])
async def get_conversation(db: DbSession, user: CurrentUser, conversation_id: str):
    conv = (
        await db.execute(
            select(AIConversation).where(
                AIConversation.id == conversation_id,
                AIConversation.workspace_id == user.workspace_id,
                AIConversation.user_id == user.id,
            )
        )
    ).scalar_one_or_none()
    if conv is None:
        raise NotFoundError("Conversation not found")

    msgs = (
        await db.execute(
            select(AIMessage)
            .where(AIMessage.conversation_id == conv.id)
            .order_by(AIMessage.created_at.asc())
        )
    ).scalars().all()

    return ApiResponse(
        data=AIConversationDetail(
            id=conv.id,
            title=conv.title,
            agent_type=conv.agent_type,
            last_page_key=conv.last_page_key,
            created_at=conv.created_at,
            updated_at=conv.updated_at,
            messages=[AIMessageRead.model_validate(m) for m in msgs],
        )
    )


@router.delete("/assistant/conversations/{conversation_id}", response_model=SuccessResponse)
async def delete_conversation(db: DbSession, user: CurrentUser, conversation_id: str):
    conv = (
        await db.execute(
            select(AIConversation).where(
                AIConversation.id == conversation_id,
                AIConversation.workspace_id == user.workspace_id,
                AIConversation.user_id == user.id,
            )
        )
    ).scalar_one_or_none()
    if conv is None:
        raise NotFoundError("Conversation not found")

    await db.execute(delete(AIConversation).where(AIConversation.id == conv.id))
    await db.commit()
    return SuccessResponse()


@router.post("/assistant/messages/{message_id}/feedback", response_model=ApiResponse[AIMessageRead])
async def set_message_feedback(
    db: DbSession,
    user: CurrentUser,
    message_id: str,
    body: AssistantFeedbackRequest,
):
    msg = (
        await db.execute(
            select(AIMessage)
            .join(AIConversation, AIMessage.conversation_id == AIConversation.id)
            .where(
                AIMessage.id == message_id,
                AIConversation.workspace_id == user.workspace_id,
                AIConversation.user_id == user.id,
            )
        )
    ).scalar_one_or_none()
    if msg is None:
        raise NotFoundError("Message not found")

    msg.feedback = body.feedback
    await db.commit()
    await db.refresh(msg)
    return ApiResponse(data=AIMessageRead.model_validate(msg))


@router.post("/assistant/chat")
async def chat_with_assistant(
    request: Request,
    db: DbSession,
    user: CurrentUser,
    body: AssistantChatRequest,
):
    """Stream an AI Platform Assistant response via Server-Sent Events (SSE)."""
    eff = await resolve_effective_user_ai_config(db, user.id, user.workspace_id)
    config = eff.runtime
    user_secret = eff.api_key if eff.key_source == "byok" else None
    request_id = request.headers.get("X-Request-ID")

    # Pre-flight guardrails (enabled check, per-minute rate limit, per-user platform credits / BYOK)
    try:
        await enforce_user_ai_guardrails(db, eff, user.workspace_id, user.id)
    except Exception as exc:
        await log_ai_usage(
            workspace_id=user.workspace_id,
            user_id=user.id,
            conversation_id=body.conversation_id,
            feature="platform_assistant",
            key_source=eff.key_source,
            provider=eff.provider,
            model_name=eff.model_name,
            input_tokens=0,
            output_tokens=0,
            latency_ms=0,
            status="rate_limited" if getattr(exc, "status_code", 0) in (402, 429) else "error",
            error_code=getattr(exc, "code", exc.__class__.__name__),
            error_message=str(exc),
            page_context=body.page_key,
            prompt_preview=body.message,
            request_id=request_id,
            extra_secret=user_secret,
            db=db,
        )
        raise

    # Resolve or create conversation & save user message before streaming starts
    conv: AIConversation | None = None
    if body.conversation_id:
        conv = (
            await db.execute(
                select(AIConversation).where(
                    AIConversation.id == body.conversation_id,
                    AIConversation.workspace_id == user.workspace_id,
                    AIConversation.user_id == user.id,
                )
            )
        ).scalar_one_or_none()

    if conv is None:
        conv = AIConversation(
            workspace_id=user.workspace_id,
            user_id=user.id,
            agent_type="platform_assistant",
            title=_derive_title(body.message),
            last_page_key=body.page_key,
        )
        db.add(conv)
        await db.flush()
    else:
        conv.last_page_key = body.page_key
        conv.updated_at = utcnow()

    prior_rows = (
        await db.execute(
            select(AIMessage)
            .where(AIMessage.conversation_id == conv.id)
            .order_by(AIMessage.created_at.asc())
        )
    ).scalars().all()
    history = _build_message_history(list(prior_rows))

    user_msg = AIMessage(
        workspace_id=user.workspace_id,
        conversation_id=conv.id,
        role="user",
        content=body.message,
        page_label=body.page_label,
        status="complete",
    )
    db.add(user_msg)
    await db.commit()

    conversation_id = conv.id
    conversation_title = conv.title
    workspace_id = user.workspace_id
    workspace_name = user.workspace.name if user.workspace else "Workspace"
    user_id = user.id
    user_name = user.name

    # Validate model can be constructed before starting SSE stream
    agent = build_platform_assistant_agent(
        config,
        api_key_override=eff.api_key if eff.key_source == "byok" else None,
        provider_override=eff.provider,
        model_override=eff.model_name,
    )

    deps = AssistantDeps(
        workspace_id=workspace_id,
        user_id=user_id,
        user_name=user_name,
        workspace_name=workspace_name,
        page_key=body.page_key,
        page_label=body.page_label,
        scope=body.scope,
        config=config,
    )

    async def event_stream() -> AsyncIterator[str]:
        started = time.perf_counter()
        chunks: list[str] = []
        status = "success"
        was_cancelled = False
        error_code: str | None = None
        error_message: str | None = None
        input_tokens = 0
        output_tokens = 0
        cached_tokens = 0
        total_tokens = 0
        provider_requests = 1
        saved_message_id: str | None = None

        yield _sse(
            "meta_init",
            {
                "conversationId": conversation_id,
                "title": conversation_title,
            },
        )

        try:
            for attempt in range(2):
                try:
                    async with agent.run_stream(
                        body.message,
                        deps=deps,
                        message_history=history,
                    ) as result:
                        async for delta in result.stream_text(delta=True):
                            if delta:
                                chunks.append(delta)
                                yield _sse("token", {"text": delta})

                        usage = result.usage
                        input_tokens = int(getattr(usage, "input_tokens", 0) or 0)
                        output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
                        cached_tokens = int(getattr(usage, "cache_read_tokens", 0) or 0)
                        total_tokens = int(getattr(usage, "total_tokens", 0) or (input_tokens + output_tokens))
                        provider_requests = int(getattr(usage, "requests", 1) or 1)
                    break
                except Exception as retry_exc:
                    is_transient_503 = (
                        retry_exc.__class__.__name__ == "ModelUnavailableError"
                        or "503" in str(retry_exc)
                    )
                    if attempt == 0 and is_transient_503 and not chunks:
                        await asyncio.sleep(1.2)
                        continue
                    raise
        except asyncio.CancelledError:
            status = "cancelled"
            was_cancelled = True
        except Exception as exc:
            status = "error"
            error_code = getattr(exc, "code", exc.__class__.__name__)
            error_message = str(exc)
            scrubbed_err = scrub_sensitive(error_message, extra_secret=user_secret, max_len=240)
            logger.warning(
                "AI assistant stream failed [%s]: %s",
                error_code,
                scrubbed_err,
            )
            if error_code == "ModelUnavailableError" or "503" in error_message:
                user_facing_msg = (
                    f"The AI model ({eff.model_name}) is temporarily experiencing high demand (503). "
                    "Please click Regenerate to try again."
                )
            elif "429" in error_message or "RESOURCE_EXHAUSTED" in error_message:
                user_facing_msg = (
                    f"Rate limit reached on {eff.provider.upper()} ({eff.model_name}). "
                    "Please wait a moment and try again."
                )
            elif eff.key_source == "byok" and scrubbed_err:
                user_facing_msg = f"Your API key request failed ({eff.provider}/{eff.model_name}): {scrubbed_err}"
            else:
                user_facing_msg = "Unable to complete the AI response right now. Please try again shortly."
            yield _sse(
                "error",
                {
                    "code": error_code,
                    "message": user_facing_msg,
                },
            )
        finally:
            elapsed_ms = int((time.perf_counter() - started) * 1000)
            full_text = "".join(chunks)

            # Shield cleanup DB writes from Starlette/anyio cancellation on client Stop/disconnect
            with anyio.CancelScope(shield=True):
                try:
                    with workspace_scope(workspace_id):
                        async with database.SessionLocal() as session:
                            if full_text or status == "success":
                                msg_status = (
                                    "complete"
                                    if status == "success"
                                    else ("stopped" if status == "cancelled" else "error")
                                )
                                assistant_msg = AIMessage(
                                    workspace_id=workspace_id,
                                    conversation_id=conversation_id,
                                    role="assistant",
                                    content=full_text,
                                    citations=deps.collected_citations,
                                    actions=deps.collected_actions,
                                    page_label=body.page_label,
                                    status=msg_status,
                                )
                                session.add(assistant_msg)
                                conv_row = await session.get(AIConversation, conversation_id)
                                if conv_row is not None:
                                    conv_row.updated_at = utcnow()
                                await session.commit()
                                saved_message_id = assistant_msg.id
                except Exception:
                    logger.exception(
                        "Failed to persist assistant message for conversation %s", conversation_id
                    )

                try:
                    await log_ai_usage(
                        workspace_id=workspace_id,
                        user_id=user_id,
                        conversation_id=conversation_id,
                        feature="platform_assistant",
                        key_source=eff.key_source,
                        provider=eff.provider,
                        model_name=eff.model_name,
                        input_tokens=input_tokens,
                        output_tokens=output_tokens,
                        cached_tokens=cached_tokens,
                        total_tokens=total_tokens,
                        provider_requests=provider_requests,
                        latency_ms=elapsed_ms,
                        status=status,
                        error_code=error_code,
                        error_message=error_message,
                        page_context=body.page_key,
                        prompt_preview=body.message,
                        tool_calls=deps.tool_calls,
                        request_id=request_id,
                        extra_secret=user_secret,
                    )
                except Exception:
                    logger.exception(
                        "Failed to log AI usage for conversation %s", conversation_id
                    )

        if was_cancelled:
            return

        yield _sse(
            "metadata",
            {
                "conversationId": conversation_id,
                "messageId": saved_message_id,
                "citations": deps.collected_citations,
                "actions": deps.collected_actions,
                "usage": {
                    "inputTokens": input_tokens,
                    "outputTokens": output_tokens,
                    "totalTokens": total_tokens,
                },
            },
        )
        yield _sse("done", {"conversationId": conversation_id, "status": status})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
            "Content-Encoding": "identity",
        },
    )
