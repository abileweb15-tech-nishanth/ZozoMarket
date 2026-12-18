"""Database-backed AWS credentials, encryption, and thread-safe per-workspace runtime cache.

AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, SES configuration set,
CloudWatch dimensions, and SQS queue URL are resolved strictly per workspace from
the database and never shared across workspaces or read from `.env`.
"""

from __future__ import annotations

import base64
import hashlib
import logging
import threading
from dataclasses import dataclass

from cryptography.fernet import Fernet, InvalidToken
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.tenancy import current_workspace_id
from app.models.account import Workspace

logger = logging.getLogger(__name__)

_ENC_PREFIX = "enc:v1:"
_LOCK = threading.RLock()
_DEFAULT_UNIT_KEY = "__unscoped__"
_CREDENTIALS_BY_WORKSPACE: dict[str, AwsCredentials | None] = {}


@dataclass(frozen=True, slots=True)
class AwsCredentials:
    access_key_id: str
    secret_access_key: str
    region: str
    configuration_set: str = "zozomarket-tracking"
    cloudwatch_dimension_name: str = "campaign"
    cloudwatch_dimension_value: str = "zozomarket"
    sqs_queue_url: str = ""
    s3_bucket_name: str = ""
    s3_media_enabled: bool = True
    from_email: str = ""
    from_name: str = ""


def _fernet() -> Fernet:
    raw_secret = settings.SECRET_KEY.get_secret_value().encode("utf-8")
    digest = hashlib.sha256(raw_secret).digest()
    return Fernet(base64.urlsafe_b64encode(digest))


def encrypt_credential(value: str, *, disable_encryption: bool = False) -> str:
    """Encrypt a credential with Fernet unless encryption is explicitly disabled."""
    cleaned = value.strip()
    if not cleaned:
        return ""
    if disable_encryption:
        return cleaned
    token = _fernet().encrypt(cleaned.encode("utf-8")).decode("ascii")
    return f"{_ENC_PREFIX}{token}"


def decrypt_credential(stored: str | None) -> str:
    """Decrypt a stored credential, or return plaintext if stored unencrypted."""
    if not stored:
        return ""
    if not stored.startswith(_ENC_PREFIX):
        return stored.strip()
    token = stored.removeprefix(_ENC_PREFIX)
    try:
        return _fernet().decrypt(token.encode("ascii")).decode("utf-8").strip()
    except InvalidToken:
        logger.error("Failed to decrypt stored AWS credential; check SECRET_KEY")
        return ""


def is_workspace_credentials_loaded(workspace_id: str) -> bool:
    """Return True if credentials (or explicit None) are cached for `workspace_id`."""
    with _LOCK:
        return workspace_id in _CREDENTIALS_BY_WORKSPACE


def get_aws_credentials(workspace_id: str | None = None) -> AwsCredentials | None:
    """Return the active AWS credentials strictly for `workspace_id` or the current request workspace.

    Never falls back to another workspace's credentials.
    """
    wid = workspace_id or current_workspace_id.get()
    with _LOCK:
        if wid:
            return _CREDENTIALS_BY_WORKSPACE.get(wid)
        return _CREDENTIALS_BY_WORKSPACE.get(_DEFAULT_UNIT_KEY)


def set_aws_credentials_cache(
    creds: AwsCredentials | None, workspace_id: str | None = None
) -> None:
    """Update the in-memory AWS credentials snapshot for a single workspace."""
    wid = workspace_id or current_workspace_id.get() or _DEFAULT_UNIT_KEY
    with _LOCK:
        _CREDENTIALS_BY_WORKSPACE[wid] = creds


def evict_workspace_credentials(workspace_id: str | None = None) -> None:
    """Drop cached AWS credentials for one workspace (or all workspaces if None)."""
    with _LOCK:
        if workspace_id is None:
            _CREDENTIALS_BY_WORKSPACE.clear()
        else:
            _CREDENTIALS_BY_WORKSPACE.pop(workspace_id, None)


def clear_aws_caches(workspace_id: str | None = None) -> None:
    """Clear cached CloudWatch/SES and dashboard analytics responses for one workspace (or all)."""
    from app.services import analytics_service, ses_analytics_service, ses_stats

    analytics_service.invalidate_cache(workspace_id)
    ses_analytics_service.invalidate_cache(workspace_id)
    ses_stats.invalidate_cache(workspace_id)


def credentials_from_workspace(workspace: Workspace) -> AwsCredentials | None:
    """Build AwsCredentials from a Workspace row if both keys are present."""
    from app.services.aws_provisioner import resolve_aws_resource_names

    access_key = decrypt_credential(workspace.aws_access_key_id)
    secret_key = decrypt_credential(workspace.aws_secret_access_key)
    region = (workspace.aws_region or "us-east-1").strip() or "us-east-1"
    if not access_key or not secret_key:
        return None
    names = resolve_aws_resource_names(getattr(workspace, "aws_resource_prefix", None))
    config_set = (workspace.ses_configuration_set or "").strip() or names.configuration_set
    sqs_url = (workspace.sqs_queue_url or "").strip()
    s3_enabled = bool(getattr(workspace, "aws_s3_media_enabled", True))
    s3_bucket = (workspace.s3_bucket_name or "").strip() if s3_enabled else ""
    from_email = (workspace.from_email or "").strip()
    from_name = (workspace.from_name or "").strip() or (workspace.name or "").strip()
    return AwsCredentials(
        access_key_id=access_key,
        secret_access_key=secret_key,
        region=region,
        configuration_set=config_set,
        cloudwatch_dimension_name=names.dimension_name,
        cloudwatch_dimension_value=names.dimension_value,
        sqs_queue_url=sqs_url,
        s3_bucket_name=s3_bucket,
        s3_media_enabled=s3_enabled,
        from_email=from_email,
        from_name=from_name,
    )


async def load_aws_credentials(
    session: AsyncSession, workspace_id: str | None = None
) -> AwsCredentials | None:
    """Load AWS credentials from the database into the per-workspace runtime cache.

    When `workspace_id` is supplied, refreshes only that workspace.
    When omitted (startup preload), preloads every workspace into its own isolated slot.
    """
    if workspace_id is not None:
        workspace = await session.get(Workspace, workspace_id)
        creds = credentials_from_workspace(workspace) if workspace is not None else None
        set_aws_credentials_cache(creds, workspace_id)
        return creds

    result = await session.execute(select(Workspace))
    workspaces = list(result.scalars().all())
    with _LOCK:
        for ws in workspaces:
            _CREDENTIALS_BY_WORKSPACE[ws.id] = credentials_from_workspace(ws)
    wid = current_workspace_id.get()
    return get_aws_credentials(wid) if wid else None
