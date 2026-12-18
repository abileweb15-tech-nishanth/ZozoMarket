"""Automatic resolution and provisioning of AWS SES, CloudWatch, SNS, and SQS resources.

When a user saves their AWS Access Key, Secret Key, and Region in Settings:
1. Resolves the AWS Account ID via `sts:GetCallerIdentity` (allowed for all IAM users)
   to deterministically construct the SQS queue URL
   `https://sqs.<region>.amazonaws.com/<account-id>/zozomarket-ses-events-queue`
   and configuration set `zozomarket-tracking`.
2. If the IAM user also has admin/provisioning permissions, idempotently creates
   the SQS queue, SNS topic, and SES configuration set. If the IAM user is a
   least-privilege sender (like `zozomarket-ses-sender`), skips creation silently
   without noisy warnings and uses the resolved resources.
"""

from __future__ import annotations

import json
import logging
import re
import time
from dataclasses import dataclass, field

import boto3
from botocore.exceptions import ClientError

logger = logging.getLogger(__name__)

DEFAULT_CONFIGURATION_SET = "zozomarket-tracking"
DEFAULT_DIMENSION_NAME = "campaign"
DEFAULT_DIMENSION_VALUE = "zozomarket"
DEFAULT_SNS_TOPIC_NAME = "zozomarket-ses-events"
DEFAULT_SQS_QUEUE_NAME = "zozomarket-ses-events-queue"
DEFAULT_S3_BUCKET_PREFIX = "zozomarket-media"
_EVENT_TYPES = ["SEND", "DELIVERY", "OPEN", "CLICK", "BOUNCE", "COMPLAINT", "REJECT"]
_ACCOUNT_ID_RE = re.compile(r"arn:aws:iam::(\d{12}):")
_SLUG_INVALID_RE = re.compile(r"[^a-z0-9]+")


@dataclass(frozen=True, slots=True)
class AwsResourceNames:
    configuration_set: str
    dimension_name: str
    dimension_value: str
    sns_topic_name: str
    sqs_queue_name: str
    s3_bucket_prefix: str
    cw_destination_name: str
    sns_destination_name: str


def build_workspace_aws_prefix(workspace_name: str, fallback_id: str = "") -> str:
    """Build a sanitized AWS-safe prefix `zozomarket-<workspace-slug>` for new workspaces."""
    raw = (workspace_name or "").strip().lower()
    slug = _SLUG_INVALID_RE.sub("-", raw).strip("-")[:24].rstrip("-")
    if not slug:
        fallback = _SLUG_INVALID_RE.sub("", (fallback_id or "").lower())[:8] or "workspace"
        slug = fallback
    return f"zozomarket-{slug}"


def resolve_aws_resource_names(resource_prefix: str | None = None) -> AwsResourceNames:
    """Resolve AWS resource names. Legacy workspaces (None prefix) keep exact legacy defaults."""
    prefix = (resource_prefix or "").strip().lower().strip("-")
    if not prefix:
        return AwsResourceNames(
            configuration_set=DEFAULT_CONFIGURATION_SET,
            dimension_name=DEFAULT_DIMENSION_NAME,
            dimension_value=DEFAULT_DIMENSION_VALUE,
            sns_topic_name=DEFAULT_SNS_TOPIC_NAME,
            sqs_queue_name=DEFAULT_SQS_QUEUE_NAME,
            s3_bucket_prefix=DEFAULT_S3_BUCKET_PREFIX,
            cw_destination_name="zozomarket-cloudwatch",
            sns_destination_name="zozomarket-sns",
        )
    return AwsResourceNames(
        configuration_set=f"{prefix}-tracking"[:64].rstrip("-"),
        dimension_name=DEFAULT_DIMENSION_NAME,
        dimension_value=prefix[:120],
        sns_topic_name=f"{prefix}-ses-events"[:256].rstrip("-"),
        sqs_queue_name=f"{prefix}-ses-events-queue"[:80].rstrip("-"),
        s3_bucket_prefix=f"{prefix}-media",
        cw_destination_name=f"{prefix}-cloudwatch"[:64].rstrip("-"),
        sns_destination_name=f"{prefix}-sns"[:64].rstrip("-"),
    )


def build_s3_bucket_name(
    s3_bucket_prefix: str, account_id: str, region: str
) -> str:
    """Build a globally unique, <=63-char lowercase S3 bucket name."""
    suffix = f"{account_id}-{region}" if account_id else region
    suffix = _SLUG_INVALID_RE.sub("-", suffix.lower()).strip("-")
    prefix = _SLUG_INVALID_RE.sub("-", s3_bucket_prefix.lower()).strip("-")
    max_prefix = max(1, 63 - len(suffix) - 1)
    trimmed_prefix = prefix[:max_prefix].rstrip("-")
    return f"{trimmed_prefix}-{suffix}"[:63].rstrip("-")


@dataclass(slots=True)
class ProvisioningResult:
    configuration_set: str = DEFAULT_CONFIGURATION_SET
    sqs_queue_url: str = ""
    s3_bucket_name: str = ""
    warnings: list[str] = field(default_factory=list)


def _is_access_denied(exc: Exception) -> bool:
    if isinstance(exc, ClientError):
        code = exc.response.get("Error", {}).get("Code", "")
        if code in {
            "AccessDenied",
            "AccessDeniedException",
            "AuthorizationError",
            "UnauthorizedOperation",
        }:
            return True
    msg = str(exc)
    return "AccessDenied" in msg or "AuthorizationError" in msg or "not authorized" in msg


def _extract_account_id(text: str) -> str:
    match = _ACCOUNT_ID_RE.search(text)
    return match.group(1) if match else ""


def _fmt_err(exc: Exception) -> str:
    if isinstance(exc, ClientError):
        err = exc.response.get("Error", {})
        code = str(err.get("Code", "")).strip()
        msg = str(err.get("Message", "")).strip()
        if code and msg:
            return f"{code}: {msg}"
        if msg or code:
            return msg or code
    return str(exc)


def provision_aws_infrastructure(
    access_key_id: str,
    secret_access_key: str,
    region: str,
    *,
    enable_s3_media: bool = True,
    resource_prefix: str | None = None,
) -> ProvisioningResult:
    """Resolve or provision SES Configuration Set, CloudWatch, SNS, SQS, and S3 in AWS."""
    names = resolve_aws_resource_names(resource_prefix)
    result = ProvisioningResult(configuration_set=names.configuration_set)
    common_kwargs = {
        "region_name": region,
        "aws_access_key_id": access_key_id,
        "aws_secret_access_key": secret_access_key,
    }

    account_id = ""
    queue_arn = ""
    topic_arn = ""

    # 0. Discover AWS Account ID via STS (works for every valid IAM key without extra permissions)
    try:
        sts = boto3.client("sts", **common_kwargs)
        identity = sts.get_caller_identity()
        account_id = str(identity.get("Account", "")).strip()
    except Exception as exc:
        account_id = _extract_account_id(str(exc))
        msg = f"STS GetCallerIdentity failed ({_fmt_err(exc)})"
        logger.warning("%s", msg)
        result.warnings.append(msg)

    if account_id:
        result.sqs_queue_url = (
            f"https://sqs.{region}.amazonaws.com/{account_id}/{names.sqs_queue_name}"
        )

    # 1. Resolve or Provision SQS Queue
    sqs_ready = False
    try:
        sqs = boto3.client("sqs", **common_kwargs)
        try:
            q_resp = sqs.create_queue(QueueName=names.sqs_queue_name)
            queue_url = q_resp.get("QueueUrl", "")
        except Exception as create_exc:
            if _is_access_denied(create_exc):
                q_resp = sqs.get_queue_url(QueueName=names.sqs_queue_name)
                queue_url = q_resp.get("QueueUrl", "")
            else:
                raise
        if queue_url:
            result.sqs_queue_url = queue_url
            sqs_ready = True
            attrs = sqs.get_queue_attributes(
                QueueUrl=queue_url, AttributeNames=["QueueArn"]
            )
            queue_arn = attrs.get("Attributes", {}).get("QueueArn", "")
    except Exception as exc:
        if not account_id:
            account_id = _extract_account_id(str(exc))
            if account_id:
                result.sqs_queue_url = (
                    f"https://sqs.{region}.amazonaws.com/{account_id}/{names.sqs_queue_name}"
                )
        msg = f"SQS queue '{names.sqs_queue_name}': {_fmt_err(exc)}"
        logger.warning("%s", msg)
        result.warnings.append(msg)

    # 2. Provision SNS Topic & Subscribe SQS Queue
    try:
        sns = boto3.client("sns", **common_kwargs)
        t_resp = sns.create_topic(Name=names.sns_topic_name)
        topic_arn = t_resp.get("TopicArn", "")
        if topic_arn and queue_arn and result.sqs_queue_url:
            policy = {
                "Version": "2012-10-17",
                "Statement": [
                    {
                        "Sid": "AllowSESEventsFromSNS",
                        "Effect": "Allow",
                        "Principal": {"Service": "sns.amazonaws.com"},
                        "Action": "sqs:SendMessage",
                        "Resource": queue_arn,
                        "Condition": {"ArnEquals": {"aws:SourceArn": topic_arn}},
                    }
                ],
            }
            if sqs_ready:
                sqs.set_queue_attributes(
                    QueueUrl=result.sqs_queue_url,
                    Attributes={"Policy": json.dumps(policy)},
                )
            sns.subscribe(
                TopicArn=topic_arn,
                Protocol="sqs",
                Endpoint=queue_arn,
            )
    except Exception as exc:
        msg = f"SNS topic '{names.sns_topic_name}': {_fmt_err(exc)}"
        logger.warning("%s", msg)
        result.warnings.append(msg)

    # 3. Provision SES v2 Configuration Set & Event Destinations
    try:
        ses = boto3.client("sesv2", **common_kwargs)
        try:
            ses.get_configuration_set(ConfigurationSetName=names.configuration_set)
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code", "")
            if code == "NotFoundException":
                ses.create_configuration_set(
                    ConfigurationSetName=names.configuration_set,
                    SendingOptions={"SendingEnabled": True},
                    ReputationOptions={"ReputationMetricsEnabled": True},
                )
            else:
                raise

        result.configuration_set = names.configuration_set

        # 3a. CloudWatch Event Destination
        cw_def = {
            "Enabled": True,
            "MatchingEventTypes": _EVENT_TYPES,
            "CloudWatchDestination": {
                "DimensionConfigurations": [
                    {
                        "DimensionName": names.dimension_name,
                        "DimensionValueSource": "MESSAGE_TAG",
                        "DefaultDimensionValue": names.dimension_value,
                    }
                ]
            },
        }
        try:
            ses.create_configuration_set_event_destination(
                ConfigurationSetName=names.configuration_set,
                EventDestinationName=names.cw_destination_name,
                EventDestination=cw_def,
            )
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") == "AlreadyExistsException":
                ses.update_configuration_set_event_destination(
                    ConfigurationSetName=names.configuration_set,
                    EventDestinationName=names.cw_destination_name,
                    EventDestination=cw_def,
                )
            else:
                msg = f"SES CloudWatch destination '{names.cw_destination_name}': {_fmt_err(exc)}"
                logger.warning("%s", msg)
                result.warnings.append(msg)

        # 3b. SNS Event Destination
        if topic_arn:
            sns_def = {
                "Enabled": True,
                "MatchingEventTypes": _EVENT_TYPES,
                "SnsDestination": {"TopicArn": topic_arn},
            }
            try:
                ses.create_configuration_set_event_destination(
                    ConfigurationSetName=names.configuration_set,
                    EventDestinationName=names.sns_destination_name,
                    EventDestination=sns_def,
                )
            except ClientError as exc:
                if exc.response.get("Error", {}).get("Code") == "AlreadyExistsException":
                    ses.update_configuration_set_event_destination(
                        ConfigurationSetName=names.configuration_set,
                        EventDestinationName=names.sns_destination_name,
                        EventDestination=sns_def,
                    )
                else:
                    msg = f"SES SNS destination '{names.sns_destination_name}': {_fmt_err(exc)}"
                    logger.warning("%s", msg)
                    result.warnings.append(msg)
    except Exception as exc:
        msg = f"SES configuration set '{names.configuration_set}': {_fmt_err(exc)}"
        logger.warning("%s", msg)
        result.warnings.append(msg)

    # 4. Provision S3 Media Bucket (when enabled by the user's switch in Settings)
    if enable_s3_media:
        bucket_name = build_s3_bucket_name(names.s3_bucket_prefix, account_id, region)
        bucket_ready = False
        try:
            s3 = boto3.client("s3", **common_kwargs)
            try:
                s3.head_bucket(Bucket=bucket_name)
                bucket_ready = True
            except ClientError as exc:
                code = str(exc.response.get("Error", {}).get("Code", ""))
                if code in {"404", "NoSuchBucket"}:
                    create_kwargs: dict = {"Bucket": bucket_name}
                    if region != "us-east-1":
                        create_kwargs["CreateBucketConfiguration"] = {
                            "LocationConstraint": region
                        }
                    try:
                        s3.create_bucket(**create_kwargs)
                        bucket_ready = True
                    except Exception as create_exc:
                        msg = f"S3 bucket '{bucket_name}' creation failed: {_fmt_err(create_exc)}"
                        logger.warning("%s", msg)
                        result.warnings.append(msg)
                else:
                    raise

            if bucket_ready:
                result.s3_bucket_name = bucket_name
                # Configure public read access & CORS for media/* objects
                try:
                    s3.put_public_access_block(
                        Bucket=bucket_name,
                        PublicAccessBlockConfiguration={
                            "BlockPublicAcls": True,
                            "IgnorePublicAcls": True,
                            "BlockPublicPolicy": False,
                            "RestrictPublicBuckets": False,
                        },
                    )
                    bucket_policy = {
                        "Version": "2012-10-17",
                        "Statement": [
                            {
                                "Sid": "PublicReadMediaAssets",
                                "Effect": "Allow",
                                "Principal": "*",
                                "Action": "s3:GetObject",
                                "Resource": f"arn:aws:s3:::{bucket_name}/media/*",
                            }
                        ],
                    }
                    try:
                        s3.put_bucket_policy(Bucket=bucket_name, Policy=json.dumps(bucket_policy))
                    except ClientError as policy_err:
                        if _is_access_denied(policy_err):
                            # Allow PutPublicAccessBlock metadata to propagate for newly-created buckets
                            time.sleep(1.5)
                            s3.put_bucket_policy(
                                Bucket=bucket_name, Policy=json.dumps(bucket_policy)
                            )
                        else:
                            raise
                    s3.put_bucket_cors(
                        Bucket=bucket_name,
                        CORSConfiguration={
                            "CORSRules": [
                                {
                                    "AllowedHeaders": ["*"],
                                    "AllowedMethods": ["GET", "HEAD"],
                                    "AllowedOrigins": ["*"],
                                    "MaxAgeSeconds": 86400,
                                }
                            ]
                        },
                    )
                except Exception as policy_exc:
                    msg = f"S3 bucket '{bucket_name}' public policy / CORS failed: {_fmt_err(policy_exc)}"
                    logger.warning("%s", msg)
                    result.warnings.append(msg)
        except Exception as exc:
            msg = f"S3 bucket '{bucket_name}' check failed: {_fmt_err(exc)}"
            logger.warning("%s", msg)
            result.warnings.append(msg)

    return result
