"""Google reCAPTCHA verification service for authentication endpoints."""

import logging
from typing import Any

import httpx

from app.core.config import settings
from app.core.exceptions import ForbiddenError

logger = logging.getLogger(__name__)

_VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify"


async def verify_recaptcha(
    token: str | None,
    remote_ip: str | None = None,
    *,
    expected_action: str | None = None,
) -> None:
    """Verify a reCAPTCHA response token when RECAPTCHA_ENABLED is active."""
    if not settings.RECAPTCHA_ENABLED:
        return

    clean_token = (token or "").strip()
    if not clean_token:
        raise ForbiddenError(
            "Please complete the reCAPTCHA verification before continuing.",
            code="captcha_required",
        )

    secret = (
        settings.RECAPTCHA_SECRET_KEY.get_secret_value().strip()
        if settings.RECAPTCHA_SECRET_KEY
        else ""
    )
    if not secret:
        logger.error("RECAPTCHA_ENABLED is true but RECAPTCHA_SECRET_KEY is not configured")
        raise ForbiddenError(
            "Verification service is currently unavailable.",
            code="captcha_unconfigured",
        )

    payload: dict[str, str] = {"secret": secret, "response": clean_token}
    if remote_ip:
        payload["remoteip"] = remote_ip

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(_VERIFY_URL, data=payload)
            resp.raise_for_status()
            data: dict[str, Any] = resp.json()
    except httpx.HTTPError as exc:
        logger.warning("reCAPTCHA verification request failed: %s", exc)
        raise ForbiddenError(
            "Could not verify reCAPTCHA challenge. Please try again.",
            code="captcha_unavailable",
        ) from exc

    if not data.get("success"):
        codes = [str(c) for c in (data.get("error-codes") or [])]
        if any(c in ("invalid-input-secret", "missing-input-secret", "invalid-keys", "bad-request") for c in codes):
            logger.error("reCAPTCHA server configuration error: codes=%s", codes)
            raise ForbiddenError(
                "reCAPTCHA configuration error on the server. Verify v2/v3 keys and allowed domains.",
                code="captcha_misconfigured",
            )
        if "timeout-or-duplicate" in codes:
            logger.info("reCAPTCHA token expired or already used: codes=%s", codes)
            raise ForbiddenError(
                "reCAPTCHA verification expired. Please check 'I'm not a robot' again.",
                code="captcha_expired",
            )
        logger.info("reCAPTCHA rejected token: codes=%s", codes)
        raise ForbiddenError(
            "reCAPTCHA verification failed. Please complete the challenge again.",
            code="captcha_failed",
        )

    if "score" in data:
        try:
            score = float(data["score"])
        except (TypeError, ValueError):
            score = 0.0
        if score < settings.RECAPTCHA_MIN_SCORE:
            raise ForbiddenError(
                "Verification score was too low. Please try again.",
                code="captcha_low_score",
            )

    if expected_action and data.get("action") and data["action"] != expected_action:
        raise ForbiddenError(
            "Verification action mismatch. Please refresh and try again.",
            code="captcha_action_mismatch",
        )
