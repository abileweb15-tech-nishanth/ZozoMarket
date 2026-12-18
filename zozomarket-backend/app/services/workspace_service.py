"""The signed-in account's workspace profile, brand, and sending defaults."""

import asyncio
import logging

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.models.account import User, Workspace
from app.schemas.workspace import AwsSettingsUpdate, WorkspaceSesQuotaRead, WorkspaceUpdate
from app.services import media_service
from app.services.aws_credentials import (
    clear_aws_caches,
    credentials_from_workspace,
    decrypt_credential,
    encrypt_credential,
    set_aws_credentials_cache,
)
from app.services.aws_provisioner import (
    provision_aws_infrastructure,
    resolve_aws_resource_names,
)

logger = logging.getLogger(__name__)


async def get_workspace(session: AsyncSession, user: User) -> Workspace:
    workspace = await session.get(Workspace, user.workspace_id)
    if workspace is None:
        raise NotFoundError("Workspace not found")
    return workspace


async def update_workspace(session: AsyncSession, user: User, data: WorkspaceUpdate) -> Workspace:
    workspace = await get_workspace(session, user)
    changes = data.model_dump(exclude_unset=True)
    if "from_name" in changes and changes["from_name"] is None:
        changes["from_name"] = ""
    if "mailing_address" in changes and changes["mailing_address"] is None:
        changes["mailing_address"] = ""
    for key, value in changes.items():
        setattr(workspace, key, value)
    await session.commit()
    await session.refresh(workspace)
    set_aws_credentials_cache(credentials_from_workspace(workspace), workspace.id)
    return workspace


async def set_logo(session: AsyncSession, user: User, file: UploadFile) -> Workspace:
    asset = await media_service.upload(session, file)
    workspace = await get_workspace(session, user)
    workspace.logo_url = asset.url
    await session.commit()
    await session.refresh(workspace)
    return workspace


async def update_aws_settings(
    session: AsyncSession, user: User, data: AwsSettingsUpdate
) -> tuple[Workspace, list[str]]:
    workspace = await get_workspace(session, user)

    disable_encryption = (
        data.aws_encryption_disabled
        if data.aws_encryption_disabled is not None
        else bool(workspace.aws_encryption_disabled)
    )
    encryption_changed = (
        data.aws_encryption_disabled is not None
        and data.aws_encryption_disabled != bool(workspace.aws_encryption_disabled)
    )
    workspace.aws_encryption_disabled = disable_encryption

    if data.aws_access_key_id is not None:
        workspace.aws_access_key_id = encrypt_credential(
            data.aws_access_key_id, disable_encryption=disable_encryption
        )
    elif encryption_changed and workspace.aws_access_key_id:
        plain_access = decrypt_credential(workspace.aws_access_key_id)
        if plain_access:
            workspace.aws_access_key_id = encrypt_credential(
                plain_access, disable_encryption=disable_encryption
            )

    if data.aws_secret_access_key is not None:
        workspace.aws_secret_access_key = encrypt_credential(
            data.aws_secret_access_key, disable_encryption=disable_encryption
        )
    elif encryption_changed and workspace.aws_secret_access_key:
        plain_secret = decrypt_credential(workspace.aws_secret_access_key)
        if plain_secret:
            workspace.aws_secret_access_key = encrypt_credential(
                plain_secret, disable_encryption=disable_encryption
            )

    if data.aws_region is not None:
        workspace.aws_region = data.aws_region
    if data.aws_s3_media_enabled is not None:
        workspace.aws_s3_media_enabled = data.aws_s3_media_enabled

    enable_s3 = bool(getattr(workspace, "aws_s3_media_enabled", True))
    if not enable_s3:
        workspace.s3_bucket_name = None

    warnings: list[str] = []
    access_key = decrypt_credential(workspace.aws_access_key_id)
    secret_key = decrypt_credential(workspace.aws_secret_access_key)
    region = (workspace.aws_region or "us-east-1").strip() or "us-east-1"

    if access_key and secret_key:
        resource_prefix = getattr(workspace, "aws_resource_prefix", None)
        names = resolve_aws_resource_names(resource_prefix)
        provisioned = await asyncio.to_thread(
            provision_aws_infrastructure,
            access_key,
            secret_key,
            region,
            enable_s3_media=enable_s3,
            resource_prefix=resource_prefix,
        )
        workspace.ses_configuration_set = (
            provisioned.configuration_set
            or workspace.ses_configuration_set
            or names.configuration_set
        )
        if provisioned.sqs_queue_url:
            workspace.sqs_queue_url = provisioned.sqs_queue_url
        if enable_s3 and provisioned.s3_bucket_name:
            workspace.s3_bucket_name = provisioned.s3_bucket_name
        else:
            workspace.s3_bucket_name = None
        warnings = provisioned.warnings

    await session.commit()
    await session.refresh(workspace)

    set_aws_credentials_cache(credentials_from_workspace(workspace), workspace.id)
    clear_aws_caches(workspace.id)
    return workspace, warnings


def _fetch_ses_quota_sync(
    access_key: str,
    secret_key: str,
    region: str,
) -> WorkspaceSesQuotaRead:
    """Query AWS SES for the workspace's daily send quota and rate limits."""
    import boto3
    from botocore.config import Config
    from botocore.exceptions import BotoCoreError, ClientError

    client_cfg = Config(connect_timeout=5, read_timeout=8, retries={"max_attempts": 1})
    sesv2_error: str | None = None

    try:
        sesv2 = boto3.client(
            "sesv2",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
            config=client_cfg,
        )
        account = sesv2.get_account()
        quota = account.get("SendQuota") or {}
        max_24h = round(float(quota.get("Max24HourSend") or 0))
        sent_24h = round(float(quota.get("SentLast24Hours") or 0))
        max_rate = float(quota.get("MaxSendRate") or 0.0)
        prod_access = account.get("ProductionAccessEnabled")
        return WorkspaceSesQuotaRead(
            configured=True,
            available=True,
            max_24_hour_send=max_24h,
            sent_last_24_hours=sent_24h,
            remaining_24_hours=max(0, max_24h - sent_24h),
            max_send_rate=round(max_rate, 2),
            production_access_enabled=bool(prod_access) if prod_access is not None else None,
            region=region,
            error=None,
        )
    except (ClientError, BotoCoreError) as exc:
        sesv2_error = str(exc)
        logger.debug("SESv2 get_account failed for region=%s, trying SES v1 fallback: %s", region, exc)
    except Exception as exc:
        sesv2_error = str(exc)
        logger.warning("Unexpected error fetching SESv2 quota: %s", exc)

    # Fallback to SES v1 GetSendQuota if IAM allows ses:GetSendQuota but not ses:GetAccount.
    try:
        sesv1 = boto3.client(
            "ses",
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            region_name=region,
            config=client_cfg,
        )
        quota = sesv1.get_send_quota()
        max_24h = round(float(quota.get("Max24HourSend") or 0))
        sent_24h = round(float(quota.get("SentLast24Hours") or 0))
        max_rate = float(quota.get("MaxSendRate") or 0.0)
        return WorkspaceSesQuotaRead(
            configured=True,
            available=True,
            max_24_hour_send=max_24h,
            sent_last_24_hours=sent_24h,
            remaining_24_hours=max(0, max_24h - sent_24h),
            max_send_rate=round(max_rate, 2),
            production_access_enabled=None,
            region=region,
            error=None,
        )
    except Exception as exc:
        err_text = sesv2_error or str(exc)
        if "AccessDenied" in err_text or "not authorized" in err_text:
            friendly = "AWS IAM credentials need ses:GetAccount or ses:GetSendQuota permission to display the daily sending limit."
        elif "InvalidClientTokenId" in err_text or "SignatureDoesNotMatch" in err_text:
            friendly = "AWS credentials were rejected by Amazon SES. Please verify your Access Key and Secret Key."
        else:
            friendly = "Could not connect to Amazon SES to fetch your daily sending limit."
        logger.warning("Failed to fetch SES quota for region=%s: %s", region, exc)
        return WorkspaceSesQuotaRead(
            configured=True,
            available=False,
            region=region,
            error=friendly,
        )


async def get_ses_quota(session: AsyncSession, user: User) -> WorkspaceSesQuotaRead:
    workspace = await get_workspace(session, user)
    access_key = decrypt_credential(workspace.aws_access_key_id)
    secret_key = decrypt_credential(workspace.aws_secret_access_key)
    region = (workspace.aws_region or "us-east-1").strip() or "us-east-1"

    if not access_key or not secret_key:
        return WorkspaceSesQuotaRead(
            configured=False,
            available=False,
            region=region,
            error=None,
        )

    return await asyncio.to_thread(_fetch_ses_quota_sync, access_key, secret_key, region)
