import re
from datetime import datetime
from typing import Any, Literal
from urllib.parse import urlparse

from pydantic import EmailStr, Field, field_validator, model_validator

from app.models.form import Form, FormKind, FormStatus
from app.schemas.common import CamelModel, InputModel

_SLUG = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_HEX_COLOR = r"^#[0-9a-fA-F]{6}$"
_DOMAIN_RE = re.compile(r"^[a-z0-9.-]+$")


def _check_slug(v: str | None) -> str | None:
    if v is not None and not _SLUG.match(v):
        raise ValueError("slug must be lowercase letters, digits and hyphens")
    return v


def _normalize_domains(domains: list[str] | None) -> list[str] | None:
    if domains is None:
        return None
    cleaned: list[str] = []
    seen: set[str] = set()
    for raw in domains:
        item = (raw or "").strip().lower()
        if not item:
            continue
        if "://" in item:
            parsed = urlparse(item)
            host = (parsed.hostname or "").lower()
        else:
            host = item.split("/")[0].split("?")[0].split("#")[0].split(":")[0]
        host = host.strip(".")
        if host.startswith("*."):
            host = host[2:]
        if not host or not _DOMAIN_RE.match(host):
            raise ValueError(f"Invalid domain '{raw}'")
        if host not in seen:
            seen.add(host)
            cleaned.append(host)
    if len(cleaned) > 30:
        raise ValueError("At most 30 allowed domains")
    return cleaned


class FormField(CamelModel):
    name: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z_][A-Za-z0-9_]*$")
    label: str = Field(min_length=1, max_length=120)
    type: Literal[
        "text", "email", "tel", "number", "textarea", "checkbox", "select", "radio", "date"
    ] = "text"
    required: bool = False
    placeholder: str | None = Field(default=None, max_length=120)
    help_text: str | None = Field(default=None, max_length=200)
    options: list[str] | None = None

    @model_validator(mode="after")
    def _validate_options(self) -> "FormField":
        if self.type in ("select", "radio"):
            opts = [o.strip() for o in (self.options or []) if o and o.strip()]
            if not opts:
                raise ValueError(f"{self.type} field '{self.label}' must define at least 1 option")
            if len(opts) > 30:
                raise ValueError(f"{self.type} field '{self.label}' can have at most 30 options")
            self.options = opts
        return self


class FormDesign(CamelModel):
    button_text: str = Field(default="Subscribe", min_length=1, max_length=80)
    button_color: str = Field(default="#0d5c4d", pattern=_HEX_COLOR)
    text_color: str = Field(default="#1f2937", pattern=_HEX_COLOR)
    background_color: str = Field(default="#ffffff", pattern=_HEX_COLOR)
    radius: Literal["none", "sm", "md", "lg"] = "md"
    layout: Literal["stacked", "inline"] = "stacked"
    show_name: bool = True
    name_required: bool = False
    show_consent: bool = True
    consent_text: str = Field(
        default="I agree to receive marketing emails. Unsubscribe anytime.", max_length=300
    )
    popup_delay_seconds: int = Field(default=3, ge=0, le=120)
    popup_frequency: Literal["once", "session", "always"] = "once"


class FormCreate(InputModel):
    name: str = Field(min_length=1, max_length=200)
    kind: FormKind = FormKind.SIGNUP
    slug: str | None = Field(default=None, max_length=120)
    title: str = Field(default="", max_length=300)
    description: str = Field(default="", max_length=5000)
    success_message: str = Field(default="Thanks for subscribing!", max_length=500)
    redirect_url: str | None = Field(default=None, max_length=500)
    fields: list[FormField] = Field(default_factory=list, max_length=30)
    design: FormDesign = Field(default_factory=FormDesign)
    allowed_domains: list[str] = Field(default_factory=list, max_length=30)
    tags: list[str] = Field(default_factory=list, max_length=20)
    double_opt_in: bool = False

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str | None) -> str | None:
        return _check_slug(v)

    @field_validator("allowed_domains")
    @classmethod
    def _domains(cls, v: list[str]) -> list[str]:
        return _normalize_domains(v) or []


class FormUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    kind: FormKind | None = None
    status: FormStatus | None = None
    slug: str | None = Field(default=None, max_length=120)
    title: str | None = Field(default=None, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    success_message: str | None = Field(default=None, max_length=500)
    redirect_url: str | None = Field(default=None, max_length=500)
    fields: list[FormField] | None = Field(default=None, max_length=30)
    design: FormDesign | None = None
    allowed_domains: list[str] | None = Field(default=None, max_length=30)
    tags: list[str] | None = Field(default=None, max_length=20)
    double_opt_in: bool | None = None

    @field_validator("slug")
    @classmethod
    def _slug(cls, v: str | None) -> str | None:
        return _check_slug(v)

    @field_validator("allowed_domains")
    @classmethod
    def _domains(cls, v: list[str] | None) -> list[str] | None:
        return _normalize_domains(v)


class FormRead(CamelModel):
    id: str
    name: str
    slug: str
    kind: FormKind
    status: FormStatus
    title: str
    description: str
    success_message: str
    redirect_url: str | None
    fields: list[FormField]
    design: FormDesign
    allowed_domains: list[str]
    tags: list[str]
    double_opt_in: bool
    views: int
    subs: int
    conversion_rate: float | None
    public_url: str
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, f: Form, public_url: str) -> "FormRead":
        return cls(
            id=f.id,
            name=f.name,
            slug=f.slug,
            kind=f.kind,
            status=f.status,
            title=f.title,
            description=f.description,
            success_message=f.success_message,
            redirect_url=f.redirect_url,
            fields=f.fields or [],
            design=FormDesign.model_validate(f.design or {}),
            allowed_domains=f.allowed_domains or [],
            tags=f.tags or [],
            double_opt_in=f.double_opt_in,
            views=f.views,
            subs=f.submissions,
            conversion_rate=f.conversion_rate,
            public_url=public_url,
            created_at=f.created_at,
            updated_at=f.updated_at,
        )


class PublicFormConfig(CamelModel):
    slug: str
    kind: FormKind
    title: str
    description: str
    fields: list[FormField]
    design: FormDesign = Field(default_factory=FormDesign)
    success_message: str = "Thanks for subscribing!"
    redirect_url: str | None = None
    double_opt_in: bool

    @field_validator("design", mode="before")
    @classmethod
    def _default_design(cls, v: Any) -> Any:
        return v or {}


class FormSubmission(InputModel):
    email: EmailStr
    name: str = Field(default="", max_length=200)
    fields: dict[str, Any] = Field(default_factory=dict)
    consent: bool = True
    # Honeypot: real users never fill this hidden input.
    website: str | None = Field(default=None, max_length=500)


class FormSubmissionResult(CamelModel):
    message: str
    redirect_url: str | None
    requires_confirmation: bool


class FormSubmissionRead(CamelModel):
    id: str
    form_id: str
    contact_id: str | None = None
    email: str
    name: str
    data: dict[str, Any]
    ip_address: str | None = None
    created_at: datetime
