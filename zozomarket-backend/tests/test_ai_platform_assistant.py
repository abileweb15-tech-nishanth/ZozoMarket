"""Tests for the Pydantic AI Platform Assistant, PostgreSQL Knowledge Base, Metering, and Super Admin AI APIs."""

import json

import httpx
from pydantic_ai.models.test import TestModel

from app.ai.gateway import reset_ai_rate_limiter, scrub_sensitive
from app.ai.knowledge.embeddings import DEFAULT_LOCAL_EMBEDDING_MODEL, resolve_local_model_name
from app.ai.knowledge.repository import search_knowledge, sync_platform_docs
from app.ai.provider import (
    reset_test_model_override,
    resolve_runtime_config,
    set_test_model_override,
    sync_env_ai_settings,
)
from app.core import database
from app.core.config import settings
from app.main import app
from app.services import auth_service
from tests.conftest import account_body


def _parse_sse_events(raw: str) -> list[tuple[str, dict]]:
    events: list[tuple[str, dict]] = []
    for block in raw.split("\n\n"):
        block = block.strip()
        if not block:
            continue
        event_name = "message"
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            events.append((event_name, json.loads("\n".join(data_lines))))
    return events


async def _super_admin_headers() -> dict[str, str]:
    async with database.SessionLocal() as session:
        await auth_service.ensure_super_admin(session)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as c:
        resp = await c.post(
            "/api/v1/auth/login",
            json={
                "email": settings.SUPER_ADMIN_EMAIL,
                "password": settings.SUPER_ADMIN_PASSWORD,
                "portal": "admin",
            },
        )
        assert resp.status_code == 200, resp.text
        return {"Authorization": f"Bearer {resp.json()['data']['accessToken']}"}


def test_secret_scrubbing():
    raw = "Failed with key AIzaSyD1234567890abcdefghijk and Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig"
    cleaned = scrub_sensitive(raw)
    assert cleaned is not None
    assert "AIzaSyD" not in cleaned
    assert "eyJhbGci" not in cleaned
    assert "[REDACTED]" in cleaned


async def test_env_model_sync_updates_db_settings(monkeypatch):
    async with database.SessionLocal() as db:
        initial = await resolve_runtime_config(db)
        assert initial.model_name == settings.AI_MODEL

        monkeypatch.setattr(settings, "AI_MODEL", "gemini-2.0-flash")
        await sync_env_ai_settings(db)
        updated = await resolve_runtime_config(db)
        assert updated.model_name == "gemini-2.0-flash"


def test_local_embedding_model_resolution():
    assert resolve_local_model_name("gemini-embedding-001") == DEFAULT_LOCAL_EMBEDDING_MODEL
    assert resolve_local_model_name("text-embedding-3-small") == DEFAULT_LOCAL_EMBEDDING_MODEL
    assert resolve_local_model_name("BAAI/bge-small-en-v1.5") == "BAAI/bge-small-en-v1.5"


async def test_knowledge_base_sync_and_search():
    async with database.SessionLocal() as db:
        config = await resolve_runtime_config(db)
        res = await sync_platform_docs(db, config, force=True)
        assert res.documents_scanned >= 10
        assert res.documents_updated >= 10
        assert res.chunks_created > 20

        # Idempotent re-sync should skip unchanged docs
        res2 = await sync_platform_docs(db, config, force=False)
        assert res2.documents_updated == 0

        # Duplicate rows for the same slug should self-heal instead of raising MultipleResultsFound
        from app.models.ai import AIKnowledgeDocument

        db.add(
            AIKnowledgeDocument(
                workspace_id=None,
                slug="01-introduction",
                title="Duplicate Intro",
                source_type="platform_doc",
                content_hash="stale",
            )
        )
        await db.commit()
        res3 = await sync_platform_docs(db, config, force=True)
        assert res3.documents_updated >= 10

        hits = await search_knowledge(
            db,
            "How do I configure AWS SES and IAM policies?",
            workspace_id=None,
            config=config,
            limit=4,
        )
        assert len(hits) > 0
        assert any("aws" in h.slug.lower() for h in hits)
        assert hits[0].citation_href.startswith("/documentation/")


async def test_assistant_sse_chat_conversations_and_isolation(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    token = set_test_model_override(TestModel(call_tools=["search_knowledge_base"]))
    try:
        resp = await client.post(
            "/api/v1/ai/assistant/chat",
            json={
                "message": "How do I configure AWS SES?",
                "pageKey": "/settings",
                "pageLabel": "Workspace Settings",
                "scope": "page",
            },
        )
        assert resp.status_code == 200, resp.text
        assert resp.headers["content-type"].startswith("text/event-stream")

        events = _parse_sse_events(resp.text)
        event_names = [e[0] for e in events]
        assert "meta_init" in event_names
        assert "token" in event_names
        assert "metadata" in event_names
        assert "done" in event_names

        init_payload = next(p for name, p in events if name == "meta_init")
        meta_payload = next(p for name, p in events if name == "metadata")
        conv_id = init_payload["conversationId"]
        msg_id = meta_payload["messageId"]
        assert conv_id
        assert msg_id
        assert meta_payload["usage"]["totalTokens"] > 0

        # Conversation appears in user's list & detail
        list_resp = await client.get("/api/v1/ai/assistant/conversations")
        assert list_resp.status_code == 200
        assert list_resp.json()["total"] == 1
        assert list_resp.json()["data"][0]["id"] == conv_id

        detail_resp = await client.get(f"/api/v1/ai/assistant/conversations/{conv_id}")
        assert detail_resp.status_code == 200
        msgs = detail_resp.json()["data"]["messages"]
        assert len(msgs) == 2
        assert msgs[0]["role"] == "user"
        assert msgs[1]["role"] == "assistant"

        # Feedback works
        fb_resp = await client.post(
            f"/api/v1/ai/assistant/messages/{msg_id}/feedback",
            json={"feedback": "up"},
        )
        assert fb_resp.status_code == 200
        assert fb_resp.json()["data"]["feedback"] == "up"

        # User usage summary reflects the call
        usage_resp = await client.get("/api/v1/ai/usage/me")
        assert usage_resp.status_code == 200
        assert usage_resp.json()["data"]["requestsToday"] == 1
        assert usage_resp.json()["data"]["tokensUsedToday"] > 0

        # Tenant isolation: second user cannot access first user's conversation
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as other:
            created = await other.post(
                "/api/v1/auth/signup",
                json=account_body(email="other@example.com", workspaceName="Other Org"),
            )
            assert created.status_code == 201
            other_headers = {"Authorization": f"Bearer {created.json()['data']['accessToken']}"}
            r_get = await other.get(
                f"/api/v1/ai/assistant/conversations/{conv_id}", headers=other_headers
            )
            assert r_get.status_code == 404

        # Owner can delete conversation
        del_resp = await client.delete(f"/api/v1/ai/assistant/conversations/{conv_id}")
        assert del_resp.status_code == 200
    finally:
        reset_test_model_override(token)


async def test_super_admin_ai_management_endpoints(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    # Non-admin must be rejected
    r_forbidden = await client.get("/api/v1/admin/ai/overview")
    assert r_forbidden.status_code == 403

    # Generate one AI request as a normal user
    token = set_test_model_override(TestModel(call_tools=[]))
    try:
        chat_resp = await client.post(
            "/api/v1/ai/assistant/chat",
            json={"message": "Explain open rate KPI", "pageKey": "/dashboard", "pageLabel": "Dashboard"},
        )
        assert chat_resp.status_code == 200
    finally:
        reset_test_model_override(token)

    admin_headers = await _super_admin_headers()
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as admin_client:
        # Overview
        ov = await admin_client.get("/api/v1/admin/ai/overview", headers=admin_headers)
        assert ov.status_code == 200
        ov_data = ov.json()["data"]
        assert ov_data["totalRequests"] == 1
        assert ov_data["totalTokens"] > 0
        assert "apiKey" not in json.dumps(ov_data).replace("apiKeyConfigured", "")

        # Usage series (daily, weekly, monthly)
        for gran in ("daily", "weekly", "monthly"):
            sr = await admin_client.get(
                f"/api/v1/admin/ai/usage-series?granularity={gran}", headers=admin_headers
            )
            assert sr.status_code == 200
            assert len(sr.json()["data"]) >= 12

        # User-wise breakdown
        users_resp = await admin_client.get("/api/v1/admin/ai/users", headers=admin_headers)
        assert users_resp.status_code == 200
        assert users_resp.json()["total"] == 1
        assert users_resp.json()["data"][0]["userEmail"] == "test@example.com"

        # Logs
        logs_resp = await admin_client.get("/api/v1/admin/ai/logs", headers=admin_headers)
        assert logs_resp.status_code == 200
        assert logs_resp.json()["total"] == 1
        assert logs_resp.json()["data"][0]["status"] == "success"

        # Settings read & update
        st_get = await admin_client.get("/api/v1/admin/ai/settings", headers=admin_headers)
        assert st_get.status_code == 200
        assert st_get.json()["data"]["provider"] == "gemini"

        st_patch = await admin_client.patch(
            "/api/v1/admin/ai/settings",
            headers=admin_headers,
            json={"provider": "openai", "modelName": "gpt-4o-mini", "rateLimitPerMinute": 25},
        )
        assert st_patch.status_code == 200
        assert st_patch.json()["data"]["provider"] == "openai"
        assert st_patch.json()["data"]["modelName"] == "gpt-4o-mini"
        assert st_patch.json()["data"]["rateLimitPerMinute"] == 25

        # Re-index knowledge base
        kb_resp = await admin_client.post(
            "/api/v1/admin/ai/knowledge/reindex", headers=admin_headers
        )
        assert kb_resp.status_code == 200
        assert kb_resp.json()["data"]["documentsScanned"] >= 10


async def test_per_user_token_limit_exhaustion_and_byok_switch(client: httpx.AsyncClient):
    reset_ai_rate_limiter()
    admin_headers = await _super_admin_headers()

    # 1. Inspect initial user AI settings (platform mode, no own key)
    init_settings = await client.get("/api/v1/ai/settings")
    assert init_settings.status_code == 200
    s_data = init_settings.json()["data"]
    assert s_data["keySource"] == "platform"
    assert s_data["hasOwnKey"] is False
    assert s_data["creditResetPeriod"] == "monthly"

    # Look up the test user's ID via /auth/me
    me = await client.get("/api/v1/auth/me")
    assert me.status_code == 200
    user_id = me.json()["data"]["id"]

    # 2. Super Admin sets a tight per-user token limit (10 tokens)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as admin_client:
        lim_resp = await admin_client.patch(
            f"/api/v1/admin/ai/users/{user_id}/limit",
            headers=admin_headers,
            json={"tokenLimit": 10},
        )
        assert lim_resp.status_code == 200, lim_resp.text
        assert lim_resp.json()["data"]["tokenLimit"] == 10
        assert lim_resp.json()["data"]["effectiveTokenLimit"] == 10

    token = set_test_model_override(TestModel(call_tools=[]))
    try:
        # 3. First chat succeeds and consumes > 10 platform tokens
        r1 = await client.post(
            "/api/v1/ai/assistant/chat",
            json={"message": "Explain open rate", "pageKey": "/dashboard", "pageLabel": "Dashboard"},
        )
        assert r1.status_code == 200, r1.text

        after_r1 = await client.get("/api/v1/ai/settings")
        assert after_r1.status_code == 200
        assert after_r1.json()["data"]["creditsExhausted"] is True

        # 4. Second chat on platform credits is blocked with 402 platform_ai_credits_exhausted
        r2 = await client.post(
            "/api/v1/ai/assistant/chat",
            json={"message": "Another question", "pageKey": "/dashboard", "pageLabel": "Dashboard"},
        )
        assert r2.status_code == 402, r2.text
        assert r2.json()["code"] == "platform_ai_credits_exhausted"

        # 5. User saves their own encrypted API key and switches to BYOK mode
        raw_secret = "sk-test-super-secret-byok-key-987654321"
        byok_save = await client.patch(
            "/api/v1/ai/settings",
            json={
                "keySource": "byok",
                "customProvider": "openai",
                "customModelName": "gpt-4o-mini",
                "customApiKey": raw_secret,
            },
        )
        assert byok_save.status_code == 200, byok_save.text
        byok_data = byok_save.json()["data"]
        assert byok_data["keySource"] == "byok"
        assert byok_data["hasOwnKey"] is True
        assert raw_secret not in json.dumps(byok_data)

        # Verify encrypted at rest in DB
        from sqlalchemy import select
        from app.models.ai import UserAIConfig

        async with database.SessionLocal() as db:
            cfg = (
                await db.execute(select(UserAIConfig).where(UserAIConfig.user_id == user_id))
            ).scalar_one()
            assert cfg.custom_api_key_encrypted is not None
            assert cfg.custom_api_key_encrypted.startswith("enc:v1:")
            assert raw_secret not in cfg.custom_api_key_encrypted

        # 6. Chat now succeeds using BYOK even though platform credits are exhausted
        r3 = await client.post(
            "/api/v1/ai/assistant/chat",
            json={"message": "Now using my own key", "pageKey": "/settings", "pageLabel": "Settings"},
        )
        assert r3.status_code == 200, r3.text

        # 7. Admin overview counts ONLY platform requests/tokens (not BYOK); user-usage & logs track BYOK separately
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as admin_client:
            ov_resp = await admin_client.get("/api/v1/admin/ai/overview", headers=admin_headers)
            assert ov_resp.status_code == 200
            ov_data = ov_resp.json()["data"]
            assert ov_data["successfulRequests"] == 1  # r1 only (r3 BYOK excluded)
            assert ov_data["totalRequests"] == 2  # r1 success + r2 platform 402 (r3 BYOK excluded)

            users_resp = await admin_client.get("/api/v1/admin/ai/users", headers=admin_headers)
            assert users_resp.status_code == 200
            row = next(u for u in users_resp.json()["data"] if u["userId"] == user_id)
            assert row["keySource"] == "byok"
            assert row["hasOwnKey"] is True
            assert row["totalRequests"] == 2  # platform requests only (excludes BYOK)
            assert row["platformTokensUsed"] > 0
            assert row["byokTokensUsed"] > 0
            assert ov_data["totalTokens"] == row["platformTokensUsed"]

            logs_resp = await admin_client.get("/api/v1/admin/ai/logs", headers=admin_headers)
            assert logs_resp.status_code == 200
            key_sources = {item["keySource"] for item in logs_resp.json()["data"]}
            assert "platform" in key_sources
            assert "byok" in key_sources

        # 8. Clearing the key resets user cleanly back to platform mode
        clear_resp = await client.patch("/api/v1/ai/settings", json={"clearApiKey": True})
        assert clear_resp.status_code == 200
        assert clear_resp.json()["data"]["hasOwnKey"] is False
        assert clear_resp.json()["data"]["keySource"] == "platform"

        # 9. Prompts exceeding 150 words are rejected with 422
        long_prompt = " ".join(["word"] * 151)
        too_long = await client.post(
            "/api/v1/ai/assistant/chat",
            json={"message": long_prompt, "pageKey": "/dashboard", "pageLabel": "Dashboard"},
        )
        assert too_long.status_code == 422
    finally:
        reset_test_model_override(token)
