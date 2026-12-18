"""Public, unauthenticated endpoints hit from inside delivered emails, plus provider webhooks.
All tokens are HMAC-signed, so ids cannot be forged or enumerated."""

import base64
import html as html_lib
import json
import logging
from urllib.parse import urlparse

from fastapi import APIRouter, Header, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from app.api.deps import DbSession
from app.core.exceptions import AppError, NotFoundError, UnauthorizedError
from app.core.security import verify_token, verify_webhook_signature
from app.core.tenancy import workspace_scope
from app.models.account import Workspace
from app.models.automation import TriggerType
from app.models.contact import Contact, SubscriptionStatus
from app.models.message import EmailMessage
from app.schemas.common import SuccessResponse
from app.services import analytics_service, automation_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/t", tags=["Tracking"], include_in_schema=True)
webhook_router = APIRouter(prefix="/webhooks", tags=["Webhooks"])

_PIXEL = base64.b64decode("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7")
_NO_CACHE = {"Cache-Control": "no-store, no-cache, must-revalidate, private"}


@router.get("/o/{token}.gif", include_in_schema=False)
async def track_open(db: DbSession, token: str):
    payload = verify_token("open", token)
    if payload and payload.get("m"):
        try:
            await analytics_service.record_open(db, payload["m"])
        except Exception:  # tracking must never break image rendering
            logger.exception("Failed to record open")
            await db.rollback()
    return Response(content=_PIXEL, media_type="image/gif", headers=_NO_CACHE)


@router.get("/c/{token}", include_in_schema=False)
async def track_click(db: DbSession, token: str):
    payload = verify_token("click", token)
    url = (payload or {}).get("u", "")
    if not payload or urlparse(url).scheme not in ("http", "https"):
        # Signed tokens make this a non-open redirect; reject anything else.
        raise NotFoundError("Link not found")
    try:
        await analytics_service.record_click(db, payload["m"], url=url)
        msg = await db.get(EmailMessage, payload["m"])
        if msg and msg.contact_id:
            with workspace_scope(msg.workspace_id):
                contact = await db.get(Contact, msg.contact_id)
                if contact is not None:
                    enrolled = await automation_service.handle_event(
                        db, TriggerType.LINK_CLICKED, contact, {"url": url}
                    )
                    if enrolled:
                        await db.commit()
    except Exception:
        logger.exception("Failed to record click")
        await db.rollback()
    return RedirectResponse(url, status_code=302, headers=_NO_CACHE)


def _unsubscribe_payload(token: str) -> dict:
    payload = verify_token("unsubscribe", token)
    if not payload or not payload.get("c"):
        raise AppError("This unsubscribe link is invalid", code="invalid_token")
    return payload


def _render_unsubscribe_html(brand_name: str, *, already_unsubscribed: bool = False) -> str:
    safe_brand = html_lib.escape(brand_name) if brand_name else ""
    brand_label = safe_brand or "this mailing list"
    title_text = f"Unsubscribe — {safe_brand}" if safe_brand else "Unsubscribe"
    brand_badge = (
        f'<div class="brand">{safe_brand}</div>'
        if safe_brand
        else ""
    )

    if already_unsubscribed:
        heading = "You\u2019re already unsubscribed"
        body = (
            f"You are already unsubscribed from <strong>{brand_label}</strong>. "
            "You won\u2019t receive further marketing emails from this sender."
        )
        icon_cls = "icon icon-done"
        icon_svg = (
            '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" '
            'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            '<path d="M20 6 9 17l-5-5"/></svg>'
        )
        actions_html = ""
    else:
        heading = f"Unsubscribe from {brand_label}?"
        body = (
            f"Click the button below to stop receiving marketing emails and newsletters from "
            f"<strong>{brand_label}</strong>. You can close this window if you\u2019d like to stay subscribed."
        )
        icon_cls = "icon"
        icon_svg = (
            '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" '
            'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            '<rect width="20" height="16" x="2" y="4" rx="2"/>'
            '<path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>'
        )
        actions_html = (
            '<div id="actions" class="actions">'
            '<button id="btn" type="button" class="btn">Confirm Unsubscribe</button>'
            '<p id="err" class="err" role="alert" hidden></p>'
            "</div>"
        )

    done_body = (
        f"You have been removed from <strong>{brand_label}</strong>. "
        "You will no longer receive marketing emails from this sender."
    )
    js_done_body = json.dumps(done_body).replace("</", "<\\/")
    script_html = (
        ""
        if already_unsubscribed
        else f"""  <script>
    (function () {{
      var btn = document.getElementById('btn');
      if (!btn) return;
      var err = document.getElementById('err');
      btn.addEventListener('click', async function () {{
        btn.disabled = true;
        btn.textContent = 'Unsubscribing…';
        err.hidden = true;
        try {{
          var r = await fetch(location.href, {{ method: 'POST' }});
          if (!r.ok) throw new Error('Request failed');
          var ico = document.getElementById('ico');
          ico.className = 'icon icon-done';
          ico.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
          document.getElementById('h').textContent = 'You\u2019ve been unsubscribed';
          document.getElementById('p').innerHTML = {js_done_body};
          var actions = document.getElementById('actions');
          if (actions) actions.remove();
        }} catch (_e) {{
          btn.disabled = false;
          btn.textContent = 'Confirm Unsubscribe';
          err.textContent = 'Something went wrong. Please try again.';
          err.hidden = false;
        }}
      }});
    }})();
  </script>"""
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{title_text}</title>
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      background: #f8fafc;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }}
    .card {{
      width: 100%;
      max-width: 440px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 36px 32px 32px;
      text-align: center;
      box-shadow: 0 4px 24px rgba(15, 23, 42, 0.06);
    }}
    .brand {{
      display: inline-block;
      margin-bottom: 20px;
      padding: 5px 12px;
      border-radius: 999px;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      color: #334155;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }}
    .icon {{
      width: 52px;
      height: 52px;
      margin: 0 auto 20px;
      border-radius: 14px;
      background: #f1f5f9;
      color: #334155;
      display: flex;
      align-items: center;
      justify-content: center;
    }}
    .icon-done {{
      background: #ecfdf5;
      color: #059669;
    }}
    h1 {{
      font-size: 21px;
      font-weight: 650;
      line-height: 1.3;
      color: #0f172a;
      margin-bottom: 12px;
    }}
    .desc {{
      font-size: 14px;
      line-height: 1.6;
      color: #475569;
    }}
    .desc strong {{
      color: #0f172a;
      font-weight: 600;
    }}
    .actions {{
      margin-top: 26px;
    }}
    .btn {{
      width: 100%;
      padding: 12px 20px;
      border: 0;
      border-radius: 10px;
      background: #0f172a;
      color: #ffffff;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }}
    .btn:hover {{ background: #1e293b; }}
    .btn:disabled {{ opacity: 0.65; cursor: not-allowed; }}
    .err {{
      margin-top: 12px;
      padding: 10px 12px;
      border-radius: 8px;
      background: #fef2f2;
      border: 1px solid #fecaca;
      color: #b91c1c;
      font-size: 13px;
    }}
    .foot {{
      margin-top: 24px;
      padding-top: 18px;
      border-top: 1px solid #f1f5f9;
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.5;
    }}
  </style>
</head>
<body>
  <main class="card">
    {brand_badge}
    <div id="ico" class="{icon_cls}">{icon_svg}</div>
    <h1 id="h">{heading}</h1>
    <p id="p" class="desc">{body}</p>
    {actions_html}
    <p class="foot">Email subscription preferences{" · " + safe_brand if safe_brand else ""}</p>
  </main>
{script_html}
</body>
</html>"""


@router.get("/u/{token}", response_class=HTMLResponse, include_in_schema=False)
async def unsubscribe_page(db: DbSession, token: str):
    """Confirmation page only: GET must not unsubscribe, because mail security scanners
    prefetch every link in an email."""
    payload = _unsubscribe_payload(token)
    brand_name = ""
    already_unsubscribed = False
    contact = await db.get(Contact, payload["c"])
    if contact is not None:
        already_unsubscribed = contact.status == SubscriptionStatus.UNSUBSCRIBED
        workspace = await db.get(Workspace, contact.workspace_id)
        if workspace is not None:
            brand_name = (workspace.from_name or workspace.name or "").strip()
    return HTMLResponse(
        _render_unsubscribe_html(brand_name, already_unsubscribed=already_unsubscribed),
        headers={
            "Content-Security-Policy": (
                "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
                "connect-src 'self'; frame-ancestors 'none'"
            )
        },
    )


@router.post("/u/{token}", response_model=SuccessResponse, include_in_schema=False)
async def one_click_unsubscribe(db: DbSession, token: str):
    """Confirmation button target and RFC 8058 List-Unsubscribe-Post (Gmail / Yahoo)."""
    payload = _unsubscribe_payload(token)
    await analytics_service.record_unsubscribe(db, payload["c"], payload.get("m"))
    return SuccessResponse()


class DeliveryEvent(BaseModel):
    message_id: str = Field(alias="messageId", description="Provider message id")
    event: str = Field(pattern="^(delivered|bounced|complained)$")
    bounce_type: str = Field(default="hard", alias="bounceType", pattern="^(hard|soft)$")
    reason: str | None = None


@webhook_router.post("/email", response_model=SuccessResponse)
async def email_webhook(
    db: DbSession,
    request: Request,
    x_signature: str | None = Header(default=None, alias="X-Zozo-Signature"),
):
    """Normalised delivery webhook. Signed with HMAC-SHA256(WEBHOOK_SECRET, body) in the
    `X-Zozo-Signature` header. Adapt provider payloads (SES/SNS, Resend, …) to this shape."""
    body = await request.body()
    if not verify_webhook_signature(body, x_signature):
        raise UnauthorizedError("Invalid webhook signature")
    try:
        event = DeliveryEvent.model_validate(json.loads(body))
    except (json.JSONDecodeError, ValidationError) as exc:
        raise AppError("Invalid webhook payload", code="validation_error") from exc

    message = await db.scalar(
        select(EmailMessage).where(EmailMessage.provider_message_id == event.message_id)
    )
    if message is None:
        return SuccessResponse()  # unknown / already purged: acknowledge so provider stops retrying
    if event.event == "bounced":
        await analytics_service.record_bounce(
            db, message, bounce_type=event.bounce_type, reason=event.reason
        )
    elif event.event == "complained" and message.contact_id:
        await analytics_service.record_unsubscribe(db, message.contact_id, message.id)
    await db.commit()
    return SuccessResponse()
