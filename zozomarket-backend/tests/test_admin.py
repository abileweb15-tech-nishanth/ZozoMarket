from app.core.config import settings
from app.services import auth_service
from tests.conftest import make_contact


async def _login_super_admin(client, session) -> dict[str, str]:
    await auth_service.ensure_super_admin(session)
    # Super admin cannot sign in through the regular user portal
    blocked = await client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.SUPER_ADMIN_EMAIL,
            "password": settings.SUPER_ADMIN_PASSWORD,
            "portal": "user",
        },
    )
    assert blocked.status_code == 403

    resp = await client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.SUPER_ADMIN_EMAIL,
            "password": settings.SUPER_ADMIN_PASSWORD,
            "portal": "admin",
        },
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()["data"]
    assert data["user"]["role"] == "super_admin"
    assert data["user"]["email"] == "zozomarket@root"
    return {"Authorization": f"Bearer {data['accessToken']}"}


async def test_regular_user_cannot_access_admin_endpoints(client):
    resp = await client.get("/api/v1/admin/overview")
    assert resp.status_code == 403


async def test_super_admin_overview_users_workspaces_and_audit(client, session):
    await make_contact(client, "lead@example.com", name="Lead")
    headers = await _login_super_admin(client, session)

    ov = await client.get("/api/v1/admin/overview", headers=headers)
    assert ov.status_code == 200
    assert ov.json()["data"]["totalUsers"] >= 2
    assert ov.json()["data"]["totalWorkspaces"] >= 2
    assert ov.json()["data"]["totalContacts"] >= 1

    health = await client.get("/api/v1/admin/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["data"]["databaseOk"] is True

    users = (await client.get("/api/v1/admin/users", headers=headers)).json()["data"]
    regular = next(u for u in users if u["role"] == "user")

    # Suspend regular user -> their token should now be rejected
    sus = await client.patch(
        f"/api/v1/admin/users/{regular['id']}",
        headers=headers,
        json={"isActive": False},
    )
    assert sus.status_code == 200
    assert sus.json()["data"]["isActive"] is False
    assert (await client.get("/api/v1/contacts")).status_code == 403

    # Re-activate regular user
    resumed = await client.patch(
        f"/api/v1/admin/users/{regular['id']}",
        headers=headers,
        json={"isActive": True},
    )
    assert resumed.status_code == 200
    assert (await client.get("/api/v1/contacts")).status_code == 200

    workspaces = (await client.get("/api/v1/admin/workspaces", headers=headers)).json()["data"]
    assert len(workspaces) >= 2

    logs = (await client.get("/api/v1/admin/audit-logs", headers=headers)).json()["data"]
    assert any(l["action"] == "user.update" for l in logs)


async def test_super_admin_deliverability_filters_and_settings(client, session):
    headers = await _login_super_admin(client, session)

    for status_filter in ("", "sent", "delivered", "opened", "clicked", "bounced", "complained", "failed"):
        qs = f"?status={status_filter}" if status_filter else ""
        res = await client.get(f"/api/v1/admin/messages{qs}", headers=headers)
        assert res.status_code == 200, f"Failed for status={status_filter}: {res.text}"

    s_get = await client.get("/api/v1/admin/settings", headers=headers)
    assert s_get.status_code == 200
    assert s_get.json()["data"]["defaultDailySendLimit"] is not None
    assert s_get.json()["data"]["announcement"] is not None

    upd = await client.patch(
        "/api/v1/admin/settings",
        headers=headers,
        json={"signupEnabled": False, "announcement": "Maintenance window"},
    )
    assert upd.status_code == 200
    assert upd.json()["data"]["signupEnabled"] is False

    cfg = (await client.get("/api/v1/auth/config")).json()["data"]
    assert cfg["signupEnabled"] is False
    assert cfg["maintenanceMode"] is False
    assert cfg["announcement"] == "Maintenance window"

    # Disabling public signups blocks new registrations, but existing users can still sign in
    blocked_signup = await client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Blocked User",
            "email": "blocked-signup@example.com",
            "password": "StrongPassword123!",
            "workspaceName": "Blocked Studio",
            "timezone": "UTC",
            "mailingAddress": "123 Blocked St",
            "fromName": "Blocked",
            "fromEmail": "blocked-signup@example.com",
        },
    )
    assert blocked_signup.status_code == 403
    assert blocked_signup.json()["code"] == "signup_disabled"

    allowed_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "test@example.com", "password": "password123", "portal": "user"},
    )
    assert allowed_login.status_code == 200


async def test_maintenance_mode_blocks_users_but_allows_super_admin(client, session):
    headers = await _login_super_admin(client, session)

    # Turn on maintenance mode with an announcement
    upd = await client.patch(
        "/api/v1/admin/settings",
        headers=headers,
        json={"maintenanceMode": True, "announcement": "Upgrading servers"},
    )
    assert upd.status_code == 200

    cfg = (await client.get("/api/v1/auth/config")).json()["data"]
    assert cfg["maintenanceMode"] is True
    assert cfg["announcement"] == "Upgrading servers"

    # Regular authenticated user endpoints are blocked with 503
    blocked_contacts = await client.get("/api/v1/contacts")
    assert blocked_contacts.status_code == 503
    assert blocked_contacts.json()["code"] == "maintenance_mode"

    # Super Admin endpoints remain accessible
    admin_ov = await client.get("/api/v1/admin/overview", headers=headers)
    assert admin_ov.status_code == 200

    # Turn off maintenance mode -> regular user access is restored
    resumed = await client.patch(
        "/api/v1/admin/settings",
        headers=headers,
        json={"maintenanceMode": False, "announcement": ""},
    )
    assert resumed.status_code == 200
    assert (await client.get("/api/v1/contacts")).status_code == 200


async def test_workspace_ses_quota_endpoint(client, monkeypatch):
    # Without AWS credentials configured -> configured=False, available=False
    res = await client.get("/api/v1/workspace/ses-quota")
    assert res.status_code == 200
    data = res.json()["data"]
    assert data["configured"] is False
    assert data["available"] is False

    # With mocked AWS SES quota fetch -> returns real quota metrics
    from app.schemas.workspace import WorkspaceSesQuotaRead
    from app.services import workspace_service

    monkeypatch.setattr(
        workspace_service,
        "decrypt_credential",
        lambda v: "AKIA_TEST" if v is not None else "AKIA_TEST",
    )
    monkeypatch.setattr(
        workspace_service,
        "_fetch_ses_quota_sync",
        lambda ak, sk, region: WorkspaceSesQuotaRead(
            configured=True,
            available=True,
            max_24_hour_send=50000,
            sent_last_24_hours=1250,
            remaining_24_hours=48750,
            max_send_rate=14.0,
            production_access_enabled=True,
            region=region,
            error=None,
        ),
    )

    res2 = await client.get("/api/v1/workspace/ses-quota")
    assert res2.status_code == 200
    q = res2.json()["data"]
    assert q["configured"] is True
    assert q["available"] is True
    assert q["max24HourSend"] == 50000
    assert q["sentLast24Hours"] == 1250
    assert q["remaining24Hours"] == 48750
    assert q["maxSendRate"] == 14.0
    assert q["productionAccessEnabled"] is True


async def test_workspace_suspend_preserves_counts_and_refresh_respects_maintenance(client, session):
    await make_contact(client, "keep-count@example.com", name="Counted")
    # Create a regular user token with refreshToken via signup
    signup = await client.post(
        "/api/v1/auth/signup",
        json={
            "name": "Reg User",
            "email": "reg-refresh@example.com",
            "password": "StrongPassword123!",
            "workspaceName": "Reg Workspace",
            "timezone": "UTC",
            "mailingAddress": "123 Test St",
            "fromName": "Reg",
            "fromEmail": "reg@example.com",
        },
    )
    assert signup.status_code == 201
    refresh_token = signup.json()["data"]["refreshToken"]
    ws_id = signup.json()["data"]["user"]["workspaceId"]

    headers = await _login_super_admin(client, session)
    # Add a contact via workspace list verification using the seeded primary workspace
    workspaces = (await client.get("/api/v1/admin/workspaces", headers=headers)).json()["data"]
    counted_ws = next(w for w in workspaces if w["contactsCount"] >= 1)
    expected_contacts = counted_ws["contactsCount"]

    suspended = await client.patch(
        f"/api/v1/admin/workspaces/{counted_ws['id']}",
        headers=headers,
        json={"isSuspended": True},
    )
    assert suspended.status_code == 200
    assert suspended.json()["data"]["contactsCount"] == expected_contacts

    unsuspended = await client.patch(
        f"/api/v1/admin/workspaces/{counted_ws['id']}",
        headers=headers,
        json={"isSuspended": False},
    )
    assert unsuspended.status_code == 200
    assert unsuspended.json()["data"]["contactsCount"] == expected_contacts

    # Enable maintenance mode -> refresh endpoint must reject regular user tokens with 503
    await client.patch(
        "/api/v1/admin/settings",
        headers=headers,
        json={"maintenanceMode": True, "announcement": "Maintenance active"},
    )
    ref_blocked = await client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert ref_blocked.status_code == 503
    assert ref_blocked.json()["code"] == "maintenance_mode"

    # Disable maintenance mode -> refresh works again
    await client.patch(
        "/api/v1/admin/settings",
        headers=headers,
        json={"maintenanceMode": False, "announcement": ""},
    )
    ref_ok = await client.post(
        "/api/v1/auth/refresh",
        json={"refreshToken": refresh_token},
    )
    assert ref_ok.status_code == 200
    assert ws_id  # keep lint clean
