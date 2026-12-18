from urllib.parse import quote, urlparse

from fastapi import APIRouter, Query, Request, status
from fastapi.responses import HTMLResponse, PlainTextResponse, RedirectResponse, Response
from pydantic import ValidationError

from app.api.deps import DbSession, PageParams
from app.core.exceptions import AppError
from app.core.ratelimit import limiter
from app.models.form import FormKind, FormStatus
from app.schemas.common import ApiResponse, ListResponse, SuccessResponse
from app.schemas.form import (
    FormCreate,
    FormRead,
    FormSubmission,
    FormSubmissionRead,
    FormSubmissionResult,
    FormUpdate,
    PublicFormConfig,
)
from app.services import email_service, form_service

router = APIRouter(prefix="/forms", tags=["Forms"])
# Unauthenticated endpoints embedded on customer websites / landing pages.
public_router = APIRouter(prefix="/public", tags=["Public forms"])


def _read(form) -> FormRead:
    return FormRead.from_model(form, form_service.public_url(form))


@router.get("", response_model=ListResponse[FormRead])
async def list_forms(
    db: DbSession,
    page: PageParams,
    kind: FormKind | None = None,
    status_: FormStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=200),
):
    items, total = await form_service.list_forms(
        db, kind=kind, status=status_, q=q, offset=page.offset, limit=page.limit
    )
    return page.response([_read(f) for f in items], total)


@router.post("", response_model=ApiResponse[FormRead], status_code=status.HTTP_201_CREATED)
async def create_form(db: DbSession, body: FormCreate):
    return ApiResponse(data=_read(await form_service.create_form(db, body)))


@router.get("/{form_id}", response_model=ApiResponse[FormRead])
async def get_form(db: DbSession, form_id: str):
    return ApiResponse(data=_read(await form_service.get_form(db, form_id)))


@router.patch("/{form_id}", response_model=ApiResponse[FormRead])
async def update_form(db: DbSession, form_id: str, body: FormUpdate):
    """Set `status` to "Live" to publish, "Paused" to stop accepting submissions."""
    return ApiResponse(data=_read(await form_service.update_form(db, form_id, body)))


@router.delete("/{form_id}", response_model=SuccessResponse)
async def delete_form(db: DbSession, form_id: str):
    await form_service.delete_form(db, form_id)
    return SuccessResponse()


@router.get("/{form_id}/submissions", response_model=ListResponse[FormSubmissionRead])
async def list_form_submissions(db: DbSession, form_id: str, page: PageParams):
    items, total = await form_service.list_submissions(
        db, form_id, offset=page.offset, limit=page.limit
    )
    return page.response([FormSubmissionRead.model_validate(s) for s in items], total)


@router.get("/{form_id}/export")
async def export_form_submissions(db: DbSession, form_id: str):
    csv_content = await form_service.generate_submissions_csv(db, form_id)
    return PlainTextResponse(
        content=csv_content,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="form_{form_id}_submissions.csv"'},
    )


# --- Public ------------------------------------------------------------------------


@public_router.get("/forms/{slug}", response_model=ApiResponse[PublicFormConfig])
async def public_form_config(db: DbSession, slug: str):
    form = await form_service.get_live_form(db, slug)
    return ApiResponse(data=PublicFormConfig.model_validate(form))


@public_router.post("/forms/{slug}/view", response_model=SuccessResponse)
async def public_form_view(db: DbSession, slug: str):
    await form_service.record_view(db, slug)
    return SuccessResponse()


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


@public_router.post(
    "/forms/{slug}/submit",
    response_model=ApiResponse[FormSubmissionResult],
    dependencies=[limiter.limit("20/minute")],
)
async def public_form_submit(db: DbSession, slug: str, request: Request):
    ip = _client_ip(request)
    user_agent = request.headers.get("user-agent")
    origin = request.headers.get("origin") or request.headers.get("referer")
    content_type = (request.headers.get("content-type") or "").lower()

    if "application/x-www-form-urlencoded" in content_type or "multipart/form-data" in content_type:
        form_data = await request.form()
        fields_dict: dict[str, str] = {}
        for key, value in form_data.multi_items():
            if key in ("email", "name", "website", "consent"):
                continue
            if isinstance(value, str):
                fields_dict[key] = value
        raw_consent = form_data.get("consent")
        consent_val = (
            str(raw_consent).strip().lower() in ("on", "true", "1", "yes")
            if "consent" in form_data
            else False
        )
        raw_payload = {
            "email": str(form_data.get("email") or "").strip(),
            "name": str(form_data.get("name") or "").strip(),
            "website": str(form_data.get("website") or "") or None,
            "consent": consent_val,
            "fields": fields_dict,
        }
        try:
            body = FormSubmission.model_validate(raw_payload)
            result = await form_service.submit(
                db, slug, body, ip=ip, user_agent=user_agent, origin=origin
            )
        except ValidationError as exc:
            msg = exc.errors()[0].get("msg", "Invalid form submission") if exc.errors() else "Invalid submission"
            target = f"{email_service.api_url(f'/public/pages/{slug}')}?error={quote(msg)}"
            return RedirectResponse(url=target, status_code=status.HTTP_303_SEE_OTHER)
        except AppError as exc:
            target = f"{email_service.api_url(f'/public/pages/{slug}')}?error={quote(exc.message)}"
            return RedirectResponse(url=target, status_code=status.HTTP_303_SEE_OTHER)
        redirect_to = result.get("redirect_url") or f"{email_service.api_url(f'/public/pages/{slug}')}?submitted=1"
        return RedirectResponse(url=redirect_to, status_code=status.HTTP_303_SEE_OTHER)

    try:
        payload = await request.json()
    except Exception as exc:
        raise AppError("Invalid JSON request body", code="validation_error") from exc
    try:
        body = FormSubmission.model_validate(payload)
    except ValidationError as exc:
        msg = exc.errors()[0].get("msg", "Invalid submission") if exc.errors() else "Invalid submission"
        raise AppError(msg, code="validation_error", details=exc.errors()) from exc

    result = await form_service.submit(
        db, slug, body, ip=ip, user_agent=user_agent, origin=origin
    )
    return ApiResponse(data=FormSubmissionResult(**result))


@public_router.get("/forms/{slug}/embed.js")
async def public_form_embed_script(db: DbSession, slug: str):
    """Serve self-contained embed JavaScript for live forms (WordPress / external sites)."""
    form = await form_service.get_live_form(db, slug)
    api_base = email_service.api_url("").rstrip("/")
    return Response(
        content=form_service.render_embed_script(form, api_base),
        media_type="application/javascript; charset=utf-8",
        headers={
            "Cache-Control": "public, max-age=300",
            "Content-Security-Policy": "default-src 'none'",
        },
    )


@public_router.get("/pages/{slug}", response_class=HTMLResponse)
async def public_landing_page(
    db: DbSession,
    slug: str,
    submitted: str | None = Query(default=None),
    error: str | None = Query(default=None),
):
    """Hosted landing page for the form (counts a view on each initial load)."""
    form = await form_service.get_live_form(db, slug)
    is_submitted = submitted == "1"
    if not is_submitted and not error:
        await form_service.record_view(db, slug)
    submit_url = email_service.api_url(f"/public/forms/{slug}/submit")
    parsed = urlparse(submit_url)
    connect_src = f"'self' {parsed.scheme}://{parsed.netloc}" if parsed.netloc else "'self'"
    csp = (
        f"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "
        f"connect-src {connect_src}"
    )
    return HTMLResponse(
        form_service.render_landing_page(
            form,
            submit_url,
            submitted=is_submitted,
            error_msg=error,
        ),
        headers={"Content-Security-Policy": csp},
    )


@public_router.get("/confirm/{token}", response_class=HTMLResponse)
async def confirm_subscription(db: DbSession, token: str):
    await form_service.confirm(db, token)
    return HTMLResponse(
        "<!DOCTYPE html><html><body style='font-family:system-ui;text-align:center;"
        "padding:64px'><h1>You're subscribed!</h1><p>Thanks for confirming.</p></body></html>",
        headers={
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
            )
        },
    )
