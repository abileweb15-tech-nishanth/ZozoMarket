from datetime import datetime
from typing import Any, Literal

from pydantic import Field, model_validator

from app.models.template import EmailTemplate
from app.schemas.common import CamelModel, InputModel


class TemplateGlobalStyle(CamelModel):
    outer_bg: str = Field(default="#f3f4f6", max_length=32)
    content_bg: str = Field(default="#ffffff", max_length=32)
    content_width: int = Field(default=600, ge=420, le=760)
    font_family: str = Field(default="Arial,Helvetica,sans-serif", max_length=64)
    font_size: int = Field(default=15, ge=10, le=28)
    line_height: float = Field(default=1.5, ge=1.0, le=2.5)
    text_color: str = Field(default="#1f2937", max_length=32)
    heading_color: str | None = Field(default=None, max_length=32)
    heading_font: str | None = Field(default=None, max_length=64)
    link_color: str = Field(default="#4f46e5", max_length=32)
    link_underline: bool = True
    button_bg: str | None = Field(default=None, max_length=32)
    button_color: str = Field(default="#ffffff", max_length=32)
    button_radius: int = Field(default=6, ge=0, le=40)
    content_padding: int = Field(default=0, ge=0, le=64)
    card_radius: int = Field(default=8, ge=0, le=32)


class ColumnStyle(CamelModel):
    bg: str | None = Field(default=None, max_length=32)
    bg_transparent: bool = False
    padding: int = Field(default=8, ge=0, le=64)
    border_width: int = Field(default=0, ge=0, le=12)
    border_style: Literal["solid", "dashed", "dotted"] = "solid"
    border_color: str = Field(default="#e5e7eb", max_length=32)
    border_radius: int = Field(default=0, ge=0, le=32)
    vertical_align: Literal["top", "middle", "bottom"] = "top"


class SocialItem(CamelModel):
    platform: Literal[
        "instagram",
        "facebook",
        "x",
        "linkedin",
        "youtube",
        "tiktok",
        "pinterest",
        "whatsapp",
        "telegram",
        "threads",
        "discord",
        "reddit",
        "github",
        "snapchat",
        "vimeo",
        "spotify",
        "medium",
        "rss",
        "website",
        "email",
    ] = "instagram"
    url: str = Field(default="", max_length=2000)
    label: str = Field(default="", max_length=80)


class ProductMeta(CamelModel):
    title: str = Field(default="Featured product", max_length=200)
    description: str = Field(default="", max_length=2000)
    price: str = Field(default="$49.00", max_length=64)
    compare_at_price: str = Field(default="", max_length=64)
    badge: str = Field(default="", max_length=64)
    cta_label: str = Field(default="Shop now", max_length=80)
    cta_url: str = Field(default="https://example.com", max_length=2000)
    layout: Literal["horizontal", "vertical"] = "horizontal"
    border_color: str = Field(default="#e5e7eb", max_length=32)
    button_color: str = Field(default="#4f46e5", max_length=32)
    button_text_color: str = Field(default="#ffffff", max_length=32)


class BannerMeta(CamelModel):
    eyebrow: str = Field(default="LIMITED OFFER", max_length=80)
    headline: str = Field(default="Save 20% this weekend", max_length=200)
    subtext: str = Field(default="", max_length=1000)
    coupon_code: str = Field(default="", max_length=64)
    show_coupon: bool = True
    cta_label: str = Field(default="Claim offer", max_length=80)
    cta_url: str = Field(default="https://example.com", max_length=2000)
    accent_color: str = Field(default="#4f46e5", max_length=32)
    cta_color: str = Field(default="#ffffff", max_length=32)


class BuilderBlock(CamelModel):
    """Mirrors the `EmailBlock` type of the frontend's visual email builder."""

    id: str | None = None
    type: Literal[
        "heading",
        "paragraph",
        "image",
        "button",
        "divider",
        "spacer",
        "columns",
        "social",
        "product",
        "banner",
        "footer",
        "logo",
    ]
    text: str = Field(default="", max_length=20_000)
    align: Literal["left", "center", "right"] = "center"
    size: int = Field(default=15, ge=8, le=96)
    color: str = Field(default="#1f2937", max_length=32)
    bg: str = Field(default="#ffffff", max_length=32)
    padding: int = Field(default=16, ge=0, le=200)
    padding_top: int | None = Field(default=None, ge=0, le=200)
    padding_right: int | None = Field(default=None, ge=0, le=200)
    padding_bottom: int | None = Field(default=None, ge=0, le=200)
    padding_left: int | None = Field(default=None, ge=0, le=200)
    bg_transparent: bool = False
    border_style: Literal["solid", "dashed", "dotted"] = "solid"
    line_height: float | None = Field(default=None, ge=1.0, le=2.5)
    letter_spacing: float | None = Field(default=None, ge=-2.0, le=10.0)
    heading_level: Literal["h1", "h2", "h3", "h4"] = "h2"
    divider_style: Literal["solid", "dashed", "dotted"] = "solid"
    divider_thickness: int = Field(default=1, ge=1, le=10)
    divider_width: int = Field(default=100, ge=10, le=100)
    image_radius: int = Field(default=4, ge=0, le=64)
    link: str | None = Field(default=None, max_length=2000)
    image: str | None = Field(default=None, max_length=2000)
    font: str | None = Field(default=None, max_length=64)
    width: int | None = Field(default=None, ge=40, le=760)

    # Button enhancements
    action_type: Literal["url", "email", "phone"] = "url"
    mailto_email: str | None = Field(default=None, max_length=320)
    mailto_subject: str | None = Field(default=None, max_length=200)
    mailto_body: str | None = Field(default=None, max_length=1000)
    phone_number: str | None = Field(default=None, max_length=64)
    target: Literal["_blank", "_self"] = "_blank"
    hover_bg: str | None = Field(default=None, max_length=32)
    hover_color: str | None = Field(default=None, max_length=32)
    border_color: str | None = Field(default=None, max_length=32)
    border_width: int = Field(default=0, ge=0, le=12)
    border_radius: int = Field(default=6, ge=0, le=64)
    padding_x: int = Field(default=22, ge=4, le=80)
    padding_y: int = Field(default=12, ge=2, le=48)
    full_width: bool = False
    font_weight: Literal["400", "500", "600", "700"] = "700"

    # Multi-column layout & nested child blocks
    column_layout: Literal["50-50", "60-40", "40-60", "33-33-33", "25-75", "75-25"] | None = None
    column_gap: int = Field(default=16, ge=0, le=48)
    stack_on_mobile: bool = True
    columns: list[list["BuilderBlock"]] | None = None
    column_styles: list[ColumnStyle] | None = None

    # Footer customization
    unsubscribe_text: str = Field(default="Unsubscribe", max_length=200)
    show_unsubscribe: bool = True

    # Social Icons structured settings
    social_items: list[SocialItem] | None = None
    social_theme: Literal["brand", "dark", "light", "white", "outline"] = "brand"
    social_shape: Literal["circle", "rounded", "square", "plain"] = "circle"
    social_size: int = Field(default=32, ge=16, le=56)
    social_gap: int = Field(default=10, ge=2, le=32)

    # Structured Product Card & Promo Banner data
    product_meta: ProductMeta | None = None
    banner_meta: BannerMeta | None = None

    @model_validator(mode="after")
    def _validate_nested_columns(self) -> "BuilderBlock":
        if self.columns is None:
            return self
        if len(self.columns) > 3:
            raise ValueError("Columns block supports at most 3 columns")
        for col in self.columns:
            if len(col) > 30:
                raise ValueError("A column can hold at most 30 blocks")
            for child in col:
                if child.type in ("columns", "footer"):
                    raise ValueError(f"Block type '{child.type}' cannot be nested inside columns")
        return self


BuilderBlock.model_rebuild()


class TemplateCreate(InputModel):
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(default="General", max_length=64)
    image: str | None = Field(default=None, max_length=500)
    subject: str = Field(default="", max_length=300)
    preheader: str = Field(default="", max_length=300)
    html: str = Field(default="", max_length=2_000_000)
    design: list[BuilderBlock] = Field(default_factory=list, max_length=500)
    global_style: TemplateGlobalStyle | None = None


class TemplateUpdate(InputModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, max_length=64)
    image: str | None = Field(default=None, max_length=500)
    subject: str | None = Field(default=None, max_length=300)
    preheader: str | None = Field(default=None, max_length=300)
    html: str | None = Field(default=None, max_length=2_000_000)
    design: list[BuilderBlock] | None = Field(default=None, max_length=500)
    global_style: TemplateGlobalStyle | None = None


class TemplateRead(CamelModel):
    id: str
    name: str
    category: str
    image: str | None
    subject: str
    preheader: str
    global_style: dict[str, Any] = Field(default_factory=dict)
    is_system: bool
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_model(cls, t: EmailTemplate) -> "TemplateRead":
        return cls.model_validate(t)


class TemplateDetail(TemplateRead):
    html: str
    design: list[dict[str, Any]]


class PreviewRequest(InputModel):
    # Merge-tag values, e.g. {"first_name": "Priya"}. Missing tags render as sample data.
    variables: dict[str, str] = Field(default_factory=dict)


class RenderRequest(InputModel):
    design: list[BuilderBlock] = Field(min_length=1, max_length=500)
    preheader: str = Field(default="", max_length=300)
    global_style: TemplateGlobalStyle | None = None
    variables: dict[str, str] | None = None
    substitute_tags: bool = True


class RenderedEmail(CamelModel):
    html: str
    text: str


class CategoryCount(CamelModel):
    name: str
    count: int
