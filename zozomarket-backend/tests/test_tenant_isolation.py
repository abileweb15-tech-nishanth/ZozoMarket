"""Strict multi-tenant isolation tests: user data, AWS keys, and analytics caches."""

from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.account import Workspace
from app.services import analytics_service, ses_analytics_service, ses_stats
from app.services.aws_credentials import (
    AwsCredentials,
    encrypt_credential,
    get_aws_credentials,
    load_aws_credentials,
)


async def _signup_and_headers(client: AsyncClient, *, email: str, name: str, workspace: str):
    resp = await client.post(
        "/api/v1/auth/signup",
        json={
            "name": name,
            "email": email,
            "password": "StrongPassword123!",
            "workspaceName": workspace,
            "mailingAddress": f"100 {workspace} Way, Austin, TX",
            "fromName": workspace,
            "fromEmail": email,
        },
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()["data"]
    return data["user"], {"Authorization": f"Bearer {data['accessToken']}"}


async def test_new_user_is_strictly_isolated_from_existing_user_data_and_aws_keys(
    client: AsyncClient, session: AsyncSession
):
    # 1. User A signs up, configures AWS keys, and creates contacts, templates, and campaigns
    user_a, headers_a = await _signup_and_headers(
        client, email="alice@example.com", name="Alice Alpha", workspace="Alpha Corp"
    )
    ws_a = await session.get(Workspace, user_a["workspaceId"])
    assert ws_a is not None
    ws_a.aws_access_key_id = encrypt_credential("AKIAALPHATESTKEY1234")
    ws_a.aws_secret_access_key = encrypt_credential("alpha-secret-key-xyz")
    ws_a.aws_region = "us-east-1"
    ws_a.s3_bucket_name = "alpha-private-bucket"
    ws_a.sqs_queue_url = "https://sqs.us-east-1.amazonaws.com/111111111111/alpha-queue"
    await session.commit()
    await load_aws_credentials(session, ws_a.id)

    # Populate User A data
    c_resp = await client.post(
        "/api/v1/contacts",
        headers=headers_a,
        json={"email": "vip@example.com", "name": "VIP Customer", "tags": ["vip"]},
    )
    assert c_resp.status_code == 201

    camp_resp = await client.post(
        "/api/v1/campaigns",
        headers=headers_a,
        json={"name": "Alpha Launch", "subject": "Hello Alpha", "html": "<p>Alpha</p>"},
    )
    assert camp_resp.status_code == 201
    camp_id = camp_resp.json()["data"]["id"]
    await analytics_service.bump_stats(
        session, camp_id, workspace_id=ws_a.id, sent=10, delivered=10, opens=5, clicks=2
    )
    await session.commit()

    # Verify User A sees their own keys and data
    ws_a_read = (await client.get("/api/v1/workspace", headers=headers_a)).json()["data"]
    assert ws_a_read["hasAwsAccessKey"] is True
    assert ws_a_read["hasAwsSecretKey"] is True
    assert ws_a_read["name"] == "Alpha Corp"
    assert get_aws_credentials(ws_a.id) is not None
    assert get_aws_credentials(ws_a.id).access_key_id == "AKIAALPHATESTKEY1234"

    # 2. Brand-new User B signs up in the same app instance
    user_b, headers_b = await _signup_and_headers(
        client, email="bob@example.com", name="Bob Beta", workspace="Beta Studio"
    )
    assert user_b["workspaceId"] != user_a["workspaceId"]

    # User B must NEVER inherit User A's AWS keys
    assert get_aws_credentials(user_b["workspaceId"]) is None
    ws_b_read = (await client.get("/api/v1/workspace", headers=headers_b)).json()["data"]
    assert ws_b_read["name"] == "Beta Studio"
    assert ws_b_read["ownerEmail"] == "bob@example.com"
    assert ws_b_read["hasAwsAccessKey"] is False
    assert ws_b_read["hasAwsSecretKey"] is False
    assert ws_b_read["s3BucketName"] is None

    # User B must see 0 contacts, 0 campaigns, 0 templates, 0 automations, and 0 KPIs
    assert (await client.get("/api/v1/contacts", headers=headers_b)).json()["data"] == []
    assert (await client.get("/api/v1/campaigns", headers=headers_b)).json()["data"] == []
    assert (await client.get("/api/v1/templates", headers=headers_b)).json()["data"] == []
    assert (await client.get("/api/v1/automations", headers=headers_b)).json()["data"] == []
    kpis_b = (await client.get("/api/v1/dashboard/kpis", headers=headers_b)).json()["data"]
    assert kpis_b["totalSubscribers"]["raw"] == 0
    assert kpis_b["emailsDelivered"]["raw"] == 0

    # Even after startup preload across all workspaces, User B still has None credentials
    await load_aws_credentials(session)
    assert get_aws_credentials(ws_a.id) is not None
    assert get_aws_credentials(user_b["workspaceId"]) is None


def test_ses_and_cloudwatch_caches_are_workspace_scoped():
    ses_analytics_service.invalidate_cache()
    ses_stats.invalidate_cache()

    # Seed workspace A cache entries in us-east-1
    ses_analytics_service._CACHE[("ws-a", "us-east-1", "all", 24)] = (1e12, "alpha-payload")  # type: ignore[assignment]
    ses_analytics_service._ACTIVE_CAMPAIGNS_CACHE[("ws-a", "us-east-1")] = (1e12, ["alpha-camp"])
    ses_stats._CACHE[("ws-a", "2026-01-01", "2026-01-31", "us-east-1", "zozomarket")] = (1e12, {})

    # Workspace B in the exact same region does not hit Workspace A's cache
    assert ("ws-b", "us-east-1", "all", 24) not in ses_analytics_service._CACHE
    assert ("ws-b", "us-east-1") not in ses_analytics_service._ACTIVE_CAMPAIGNS_CACHE
    assert ("ws-b", "2026-01-01", "2026-01-31", "us-east-1", "zozomarket") not in ses_stats._CACHE

    # Invalidating ws-a leaves any ws-b entries intact
    ses_analytics_service._CACHE[("ws-b", "us-east-1", "all", 24)] = (1e12, "beta-payload")  # type: ignore[assignment]
    ses_analytics_service.invalidate_cache("ws-a")
    assert ("ws-a", "us-east-1", "all", 24) not in ses_analytics_service._CACHE
    assert ("ws-b", "us-east-1", "all", 24) in ses_analytics_service._CACHE

    ses_analytics_service.invalidate_cache()
    ses_stats.invalidate_cache()
