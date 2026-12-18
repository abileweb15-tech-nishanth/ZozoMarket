"""Lead capture forms & landing pages, including public submission and double opt-in."""

import csv
import html as html_lib
import io
import json
import re
import secrets
from pathlib import Path
from string import Template
from typing import Any
from urllib.parse import urlparse

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import AppError, ConflictError, ForbiddenError, NotFoundError
from app.core.security import sign_token, verify_token
from app.models.automation import TriggerType
from app.models.base import utcnow
from app.models.contact import Contact, SubscriptionStatus
from app.models.form import Form, FormKind, FormStatus, FormSubmissionRecord
from app.schemas.form import FormCreate, FormDesign, FormSubmission, FormUpdate
from app.services import automation_service, contact_service, email_service
from app.services.query import ilike, paginate

CONFIRM_TTL_SECONDS = 7 * 24 * 3600


def public_url(form: Form) -> str:
    return email_service.api_url(f"/public/forms/{form.slug}")


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:100] or "form"


def _visible_everywhere(stmt):
    # Slugs are unique across workspaces, so this lookup must see every workspace.
    return stmt.execution_options(include_all_workspaces=True)


async def _unique_slug(session: AsyncSession, base: str, exclude_id: str | None = None) -> str:
    candidate = base
    while True:
        stmt = select(Form.id).where(Form.slug == candidate)
        if exclude_id:
            stmt = stmt.where(Form.id != exclude_id)
        if await session.scalar(_visible_everywhere(stmt)) is None:
            return candidate
        candidate = f"{base}-{secrets.token_hex(2)}"


# --- Admin CRUD ----------------------------------------------------------------------


async def list_forms(
    session: AsyncSession,
    *,
    kind: FormKind | None,
    status: FormStatus | None,
    q: str | None,
    offset: int,
    limit: int,
) -> tuple[list[Form], int]:
    stmt = select(Form)
    if kind:
        stmt = stmt.where(Form.kind == kind)
    if status:
        stmt = stmt.where(Form.status == status)
    if q:
        stmt = stmt.where(ilike(Form.name, q))
    return await paginate(
        session, stmt.order_by(Form.created_at.desc()), offset=offset, limit=limit
    )


async def get_form(session: AsyncSession, form_id: str) -> Form:
    form = await session.get(Form, form_id)
    if form is None:
        raise NotFoundError(f"Form {form_id} not found")
    return form


async def create_form(session: AsyncSession, data: FormCreate) -> Form:
    values = data.model_dump(exclude={"slug"})
    values["fields"] = [f.model_dump() for f in data.fields]
    values["design"] = data.design.model_dump()
    values["allowed_domains"] = list(data.allowed_domains)
    if data.slug:
        if await session.scalar(_visible_everywhere(select(Form.id).where(Form.slug == data.slug))):
            raise ConflictError(f"Slug '{data.slug}' is already in use")
        slug = data.slug
    else:
        slug = await _unique_slug(session, _slugify(data.name))
    form = Form(**values, slug=slug, status=FormStatus.DRAFT)
    session.add(form)
    await session.commit()
    await session.refresh(form)
    return form


async def update_form(session: AsyncSession, form_id: str, data: FormUpdate) -> Form:
    form = await get_form(session, form_id)
    changes = data.model_dump(exclude_unset=True)
    new_slug = changes.get("slug")
    if (
        new_slug
        and new_slug != form.slug
        and await session.scalar(_visible_everywhere(select(Form.id).where(Form.slug == new_slug)))
    ):
        raise ConflictError(f"Slug '{new_slug}' is already in use")
    if "fields" in changes and data.fields is not None:
        changes["fields"] = [f.model_dump() for f in data.fields]
    if "design" in changes and data.design is not None:
        changes["design"] = data.design.model_dump()
    for key, value in changes.items():
        if value is not None or key == "redirect_url":
            setattr(form, key, value)
    form.updated_at = utcnow()
    await session.commit()
    await session.refresh(form)
    return form


async def delete_form(session: AsyncSession, form_id: str) -> None:
    form = await get_form(session, form_id)
    await session.delete(form)
    await session.commit()


async def list_submissions(
    session: AsyncSession,
    form_id: str,
    *,
    offset: int = 0,
    limit: int = 50,
) -> tuple[list[FormSubmissionRecord], int]:
    await get_form(session, form_id)
    stmt = (
        select(FormSubmissionRecord)
        .where(FormSubmissionRecord.form_id == form_id)
        .order_by(FormSubmissionRecord.created_at.desc())
    )
    return await paginate(session, stmt, offset=offset, limit=limit)


def _csv_safe(value: object) -> str:
    s = "" if value is None else str(value)
    return f"'{s}" if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


async def generate_submissions_csv(session: AsyncSession, form_id: str) -> str:
    form = await get_form(session, form_id)
    stmt = (
        select(FormSubmissionRecord)
        .where(FormSubmissionRecord.form_id == form_id)
        .order_by(FormSubmissionRecord.created_at.desc())
    )
    result = await session.scalars(stmt)
    submissions = list(result.all())

    output = io.StringIO()
    field_names = [f["name"] for f in form.fields or []]
    field_labels = [f.get("label", f["name"]) for f in form.fields or []]
    headers = ["Submission Date", "Email", "Name", *field_labels]

    writer = csv.writer(output)
    writer.writerow(headers)

    for sub in submissions:
        row = [
            sub.created_at.strftime("%Y-%m-%d %H:%M:%S") if sub.created_at else "",
            _csv_safe(sub.email),
            _csv_safe(sub.name),
        ]
        for f_name in field_names:
            row.append(_csv_safe(sub.data.get(f_name, "")))
        writer.writerow(row)

    return output.getvalue()


# --- Public ------------------------------------------------------------------------------


async def get_live_form(session: AsyncSession, slug: str) -> Form:
    form = await session.scalar(select(Form).where(Form.slug == slug))
    if form is None or form.status is not FormStatus.LIVE:
        raise NotFoundError("Form not found")
    return form


async def record_view(session: AsyncSession, slug: str) -> None:
    form = await get_live_form(session, slug)
    await session.execute(update(Form).where(Form.id == form.id).values(views=Form.views + 1))
    await session.commit()


def _check_allowed_origin(form: Form, origin: str | None) -> None:
    allowed = [d.strip().lower() for d in (form.allowed_domains or []) if d and d.strip()]
    if not allowed:
        return
    if not origin:
        raise ForbiddenError(
            "Submissions from this domain are not allowed", code="origin_not_allowed"
        )
    parsed = urlparse(origin if "://" in origin else f"https://{origin}")
    host = (parsed.hostname or "").strip().lower().rstrip(".")
    if not host or not any(host == d or host.endswith(f".{d}") for d in allowed):
        raise ForbiddenError(
            "Submissions from this domain are not allowed", code="origin_not_allowed"
        )


def _validate_fields(form: Form, values: dict[str, Any]) -> dict[str, Any]:
    allowed = {f["name"]: f for f in form.fields or []}
    cleaned: dict[str, Any] = {}
    missing = []
    for name, spec in allowed.items():
        value = values.get(name)
        if isinstance(value, str):
            value = value.strip()[:1000]
        if spec.get("required") and value in (None, "", False):
            missing.append(spec.get("label", name))
        elif value not in (None, ""):
            if spec.get("type") in ("select", "radio"):
                options = spec.get("options") or []
                if options and value not in options:
                    raise AppError(
                        f"Invalid option for {spec.get('label', name)}",
                        code="validation_error",
                        details=[spec.get("label", name)],
                    )
            cleaned[name] = value
    if missing:
        raise AppError("Missing required fields", code="validation_error", details=missing)
    return cleaned


async def submit(
    session: AsyncSession,
    slug: str,
    data: FormSubmission,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
    origin: str | None = None,
) -> dict[str, Any]:
    form = await get_live_form(session, slug)
    _check_allowed_origin(form, origin)
    from app.core.tenancy import workspace_scope

    with workspace_scope(form.workspace_id):
        return await _submit_scoped(session, form, data, ip=ip, user_agent=user_agent)


async def _submit_scoped(
    session: AsyncSession,
    form: Form,
    data: FormSubmission,
    *,
    ip: str | None = None,
    user_agent: str | None = None,
) -> dict[str, Any]:
    result = {
        "message": form.success_message,
        "redirect_url": form.redirect_url,
        "requires_confirmation": form.double_opt_in,
    }
    if data.website:
        return result  # honeypot tripped: pretend success, store nothing
    design = FormDesign.model_validate(form.design or {})
    if design.name_required and not (data.name or "").strip():
        raise AppError("Name is required", code="validation_error", details=["Name"])
    if design.show_consent and not data.consent:
        raise AppError("Consent is required to subscribe", code="consent_required")
    attributes = _validate_fields(form, data.fields)

    target = SubscriptionStatus.PENDING if form.double_opt_in else SubscriptionStatus.SUBSCRIBED
    contact = await contact_service.get_by_email(session, data.email)
    newly_subscribed = False
    if contact is None:
        contact = Contact(
            email=contact_service.normalize_email(data.email),
            name=data.name,
            source=form.kind.value.removesuffix("s"),
            attributes=attributes,
            status=target,
        )
        contact.tags = await contact_service.get_or_create_tags(session, form.tags)
        if target is SubscriptionStatus.SUBSCRIBED:
            contact.subscribed_at = utcnow()
            newly_subscribed = True
        session.add(contact)
    else:
        if data.name and not contact.name:
            contact.name = data.name
        contact.attributes = {**(contact.attributes or {}), **attributes}
        merged = {*contact.tag_names, *form.tags}
        contact.tags = await contact_service.get_or_create_tags(session, sorted(merged))
        if contact.status is not SubscriptionStatus.SUBSCRIBED:
            # Explicit re-opt-in through a form is valid consent.
            contact.status = target
            if target is SubscriptionStatus.SUBSCRIBED:
                contact.subscribed_at = utcnow()
                contact.unsubscribed_at = None
                newly_subscribed = True
    await session.flush()

    submission_record = FormSubmissionRecord(
        form_id=form.id,
        contact_id=contact.id if contact else None,
        email=contact_service.normalize_email(data.email),
        name=data.name,
        data=attributes,
        ip_address=(ip or "").strip()[:45] or None,
        user_agent=(user_agent or "").strip()[:500] or None,
        workspace_id=form.workspace_id,
    )
    session.add(submission_record)

    await session.execute(
        update(Form).where(Form.id == form.id).values(submissions=Form.submissions + 1)
    )
    if contact.status is SubscriptionStatus.SUBSCRIBED:
        await automation_service.handle_event(
            session, TriggerType.FORM_SUBMITTED, contact, {"formId": form.id}
        )
        if newly_subscribed:
            await automation_service.handle_event(
                session, TriggerType.CONTACT_SUBSCRIBED, contact, {"formId": form.id}
            )
    await session.commit()

    if contact.status is SubscriptionStatus.PENDING:
        await send_confirmation(contact, form)
    return result


async def send_confirmation(contact: Contact, form: Form) -> None:
    token = sign_token("confirm", {"c": contact.id, "f": form.id}, ttl_seconds=CONFIRM_TTL_SECONDS)
    link = email_service.api_url(f"/public/confirm/{token}")
    title = html_lib.escape(form.title or form.name)
    await email_service.send_email(
        email_service.OutboundEmail(
            to=contact.email,
            subject="Please confirm your subscription",
            html=(
                f"<p>Thanks for signing up to <strong>{title}</strong>.</p>"
                f'<p><a href="{link}">Confirm my subscription</a></p>'
                "<p>If you didn't request this, you can ignore this email.</p>"
            ),
        )
    )


async def confirm(session: AsyncSession, token: str) -> Contact:
    payload = verify_token("confirm", token)
    if not payload:
        raise AppError("This confirmation link is invalid or has expired", code="invalid_token")
    contact = await session.get(Contact, payload["c"])
    if contact is None:
        raise NotFoundError("Contact not found")
    if contact.status is SubscriptionStatus.PENDING:
        contact.status = SubscriptionStatus.SUBSCRIBED
        contact.subscribed_at = utcnow()
        await session.flush()
        data = {"formId": payload.get("f")}
        from app.core.tenancy import workspace_scope

        with workspace_scope(contact.workspace_id):
            await automation_service.handle_event(
                session, TriggerType.FORM_SUBMITTED, contact, data
            )
            await automation_service.handle_event(
                session, TriggerType.CONTACT_SUBSCRIBED, contact, data
            )
        await session.commit()
    return contact


_LANDING_PAGE = Template((Path(__file__).parent / "landing_page.html").read_text("utf-8"))
_EMBED_SCRIPT_RAW = (Path(__file__).parent / "form_embed.js").read_text("utf-8")
_RADIUS_PX = {"none": "0px", "sm": "4px", "md": "8px", "lg": "14px"}


def render_embed_script(form: Form, api_base: str) -> str:
    slug_literal = json.dumps(form.slug).replace("<", "\\u003c")
    api_base_literal = json.dumps(api_base.rstrip("/")).replace("<", "\\u003c")
    return _EMBED_SCRIPT_RAW.replace("__SLUG_JSON__", slug_literal).replace(
        "__API_BASE_JSON__", api_base_literal
    )


def render_landing_page(
    form: Form,
    submit_url: str,
    *,
    submitted: bool = False,
    error_msg: str | None = None,
) -> str:
    def esc(v):
        return html_lib.escape(str(v), quote=True)
    design = FormDesign.model_validate(form.design or {})

    field_htmls = []
    for f in form.fields or []:
        fname = esc(f["name"])
        flabel = esc(f.get("label", f["name"]))
        ftype = f.get("type", "text")
        fplaceholder = esc(f.get("placeholder") or "")
        fhelp = f.get("help_text")
        req_mark = '<span class="zm-req">*</span>' if f.get("required") else ""
        req_attr = " required" if f.get("required") else ""
        help_html = f'<p class="zm-help">{esc(fhelp)}</p>' if fhelp else ""

        if ftype == "checkbox":
            field_htmls.append(
                f'<div class="zm-field"><label class="zm-check">'
                f'<input name="{fname}" type="checkbox"{req_attr}>'
                f"<span>{flabel}{req_mark}</span></label>{help_html}</div>"
            )
        elif ftype == "textarea":
            field_htmls.append(
                f'<div class="zm-field"><label class="zm-label" for="zm-{fname}">{flabel}{req_mark}</label>'
                f'<textarea id="zm-{fname}" name="{fname}" placeholder="{fplaceholder}"{req_attr}></textarea>'
                f"{help_html}</div>"
            )
        elif ftype == "select":
            opts = "".join(
                f'<option value="{esc(o)}">{esc(o)}</option>' for o in (f.get("options") or [])
            )
            ph = esc(f.get("placeholder") or "Select an option...")
            field_htmls.append(
                f'<div class="zm-field"><label class="zm-label" for="zm-{fname}">{flabel}{req_mark}</label>'
                f'<select id="zm-{fname}" name="{fname}"{req_attr}>'
                f'<option value="">{ph}</option>{opts}</select>{help_html}</div>'
            )
        elif ftype == "radio":
            radios = "".join(
                f'<label class="zm-radio-opt">'
                f'<input type="radio" name="{fname}" value="{esc(o)}"{req_attr if idx == 0 else ""}>'
                f"<span>{esc(o)}</span></label>"
                for idx, o in enumerate(f.get("options") or [])
            )
            field_htmls.append(
                f'<div class="zm-field"><span class="zm-label">{flabel}{req_mark}</span>'
                f'<div class="zm-radio-group">{radios}</div>{help_html}</div>'
            )
        else:
            safe_type = ftype if ftype in ("email", "tel", "number", "date") else "text"
            field_htmls.append(
                f'<div class="zm-field"><label class="zm-label" for="zm-{fname}">{flabel}{req_mark}</label>'
                f'<input id="zm-{fname}" name="{fname}" type="{safe_type}" placeholder="{fplaceholder}"{req_attr}>'
                f"{help_html}</div>"
            )

    name_field = ""
    if design.show_name:
        n_req = " required" if design.name_required else ""
        n_mark = '<span class="zm-req">*</span>' if design.name_required else ""
        name_field = (
            f'<div class="zm-field"><label class="zm-label" for="zm-name">Name{n_mark}</label>'
            f'<input id="zm-name" name="name" autocomplete="name" placeholder="Your name"{n_req}></div>'
        )

    consent_field = ""
    if design.show_consent:
        consent_field = (
            '<label class="zm-check"><input type="checkbox" name="consent" required> '
            f"<span>{esc(design.consent_text)}</span></label>"
        )

    btn_label = esc(design.button_text or "Subscribe")
    inline_mode = design.layout == "inline" and not (form.fields or [])
    submit_btn_html = f'<button type="submit">{btn_label}</button>'

    status_banner = ""
    if submitted:
        status_banner = f'<div class="zm-banner ok">{esc(form.success_message)}</div>'
    elif error_msg:
        status_banner = f'<div class="zm-banner err">{esc(error_msg)}</div>'

    desc_block = f'<p class="zm-desc">{esc(form.description)}</p>' if form.description else ""

    return _LANDING_PAGE.substitute(
        title=esc(form.title or form.name),
        bg_color=esc(design.background_color),
        text_color=esc(design.text_color),
        button_color=esc(design.button_color),
        radius_px=_RADIUS_PX.get(design.radius, "8px"),
        max_width="640px" if inline_mode else "480px",
        row_direction="row" if inline_mode else "column",
        row_align="flex-end" if inline_mode else "stretch",
        row_class="zm-row" if inline_mode else "",
        description_block=desc_block,
        status_banner=status_banner,
        submit_url_attr=f'"{esc(submit_url)}"',
        form_hidden_attr="hidden" if submitted else "",
        name_field=name_field,
        inline_submit=submit_btn_html if inline_mode else "",
        stacked_submit="" if inline_mode else submit_btn_html,
        extra_fields="".join(field_htmls),
        consent_field=consent_field,
        # json.dumps output is a valid JS string literal; escape "<" so it can't close <script>.
        submit_url_json=json.dumps(submit_url).replace("<", "\\u003c"),
    )
