"""Metadata-driven Intelligent Block Selection Engine for ZozoMarket's 12 existing block types."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from app.ai.agents.email_design_kb import get_layout_spec
from app.ai.agents.email_intent import EmailCategory, EmailIntentPlan


@dataclass(slots=True, frozen=True)
class BlockSpec:
    block_id: str
    name: str
    purpose: str
    suitable_categories: frozenset[str]
    unsuitable_categories: frozenset[str]
    required_fields: tuple[str, ...]
    optional_fields: tuple[str, ...]
    selection_conditions: str
    usage_restrictions: str
    max_count: int
    order_rank: int
    suitable_use_cases: tuple[str, ...] = ()
    unsuitable_use_cases: tuple[str, ...] = ()
    supported_layouts: tuple[str, ...] = ()
    styling_capabilities: str = ""
    recommended_word_range: str = ""


ALL_CATEGORIES: frozenset[str] = frozenset(
    {
        "marketing",
        "promotional",
        "transactional",
        "recruitment",
        "professional_communication",
        "educational",
        "event_invitation",
        "newsletter",
        "notification",
        "customer_support",
    }
)

BLOCK_CATALOG: dict[str, BlockSpec] = {
    "logo": BlockSpec(
        block_id="logo",
        name="Brand Logo / Header",
        purpose="Display the sender's brand name or logo cleanly at the top of the email",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=("text",),
        optional_fields=("image", "align", "size", "color"),
        selection_conditions="Always placed first to identify the sender organization",
        usage_restrictions="Maximum 1 per email, always at top",
        max_count=1,
        order_rank=10,
    ),
    "banner": BlockSpec(
        block_id="banner",
        name="Hero / Promotional Banner",
        purpose="High-impact colored hero or promo banner with optional eyebrow, subtext, coupon, and banner CTA",
        suitable_categories=frozenset({"marketing", "promotional", "event_invitation", "newsletter"}),
        unsuitable_categories=frozenset(
            {"recruitment", "transactional", "professional_communication", "customer_support", "notification"}
        ),
        required_fields=("text",),
        optional_fields=("eyebrow", "subtext", "coupon_code", "cta_label", "link", "bg"),
        selection_conditions="Include for launches, colourful modern welcomes, promotions, or public events — never for letters, rejections, or security notices",
        usage_restrictions="Maximum 1 per email; omit coupon_code and promo CTA for non-promotional welcomes/events",
        max_count=1,
        order_rank=20,
        suitable_use_cases=("product launch hero", "colourful welcome hero", "flash sale hero", "webinar/gala invitation hero"),
        unsuitable_use_cases=("internship offer letter", "job rejection", "password reset", "meeting invite", "support ticket"),
        supported_layouts=("centered", "card_based", "two_column"),
        styling_capabilities="accent background, contrast-checked eyebrow/headline/subtext, optional coupon badge & banner CTA",
        recommended_word_range="8-22 words",
    ),
    "heading": BlockSpec(
        block_id="heading",
        name="Title / Section Heading",
        purpose="Clear primary email title or section sub-heading establishing visual hierarchy",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=("text",),
        optional_fields=("size", "align", "heading_level", "color"),
        selection_conditions="Use as the primary title for letters, transactional notices, meetings, and secondary section headers in multi-section emails",
        usage_restrictions="Avoid repeating the exact same headline text as an adjacent banner",
        max_count=4,
        order_rank=30,
        suitable_use_cases=("email title", "section subheading", "confirmation status title"),
        unsuitable_use_cases=("long multi-sentence copy",),
        supported_layouts=("single_column", "two_column", "centered", "split_content", "image_and_text", "card_based", "information_summary", "minimal_transactional", "professional_document"),
        styling_capabilities="h1-h4 semantic levels, theme headingFont, left/center alignment",
        recommended_word_range="4-12 words",
    ),
    "paragraph": BlockSpec(
        block_id="paragraph",
        name="Text Content / Callout / Signature",
        purpose="Body copy, structured key-details callout box (`variant='callout'`), security warning (`variant='security_notice'`), or sender signature (`variant='signature'`)",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=("text",),
        optional_fields=("align", "size", "color", "bg", "variant"),
        selection_conditions="Primary carrier for communication, getting-started guides, structured details cards, security notices, and formal signatures",
        usage_restrictions="Match the section's target word range; never emit thin 1-sentence stubs for detailed emails or empty paragraphs",
        max_count=8,
        order_rank=40,
        suitable_use_cases=("personalized greeting & intro", "offer/meeting/receipt details callout", "getting-started steps", "security notice", "formal signature", "friendly closing"),
        unsuitable_use_cases=("commercial pricing grid",),
        supported_layouts=("single_column", "two_column", "centered", "split_content", "image_and_text", "card_based", "information_summary", "minimal_transactional", "professional_document"),
        styling_capabilities="rich inline HTML (<strong>, <br/>, <a>), inset bordered callout card, amber security notice, clean signature",
        recommended_word_range="35-85 words per body section; 15-35 words for closings/signatures",
    ),
    "product": BlockSpec(
        block_id="product",
        name="Product Showcase Card",
        purpose="Display a commercial product or paid offer with price, badge, description, and Shop CTA",
        suitable_categories=frozenset({"marketing", "promotional"}),
        unsuitable_categories=frozenset(
            {
                "recruitment",
                "transactional",
                "professional_communication",
                "educational",
                "event_invitation",
                "newsletter",
                "notification",
                "customer_support",
            }
        ),
        required_fields=("text", "subtext"),
        optional_fields=("price", "compare_price", "badge", "cta_label", "link"),
        selection_conditions="Include ONLY for product launches, e-commerce sales, or when user explicitly requests a product card",
        usage_restrictions="STRICTLY FORBIDDEN in recruitment, job/internship offers, onboarding, meetings, transactional, and support emails",
        max_count=2,
        order_rank=50,
        suitable_use_cases=("product launch spotlight", "featured discounted item"),
        unsuitable_use_cases=("company introduction", "job/internship offer", "employee onboarding", "event invite"),
        supported_layouts=("card_based", "two_column", "centered"),
        styling_capabilities="bordered card, badge pill, price + compare-at strike-through, inline CTA button",
        recommended_word_range="20-45 words",
    ),
    "columns": BlockSpec(
        block_id="columns",
        name="Multi-Column Feature / Split Grid",
        purpose="Balanced 2-column (`50-50`), asymmetric split (`60-40`/`40-60`), image+text split (`col1_image_caption`), or 3-column (`33-33-33`) bento cards",
        suitable_categories=frozenset({"marketing", "promotional", "newsletter", "educational", "event_invitation"}),
        unsuitable_categories=frozenset({"transactional", "customer_support", "notification"}),
        required_fields=("col1_title", "col1_text", "col2_title", "col2_text"),
        optional_fields=("column_layout", "col3_title", "col3_text", "col1_image_caption"),
        selection_conditions="Use ONLY when the chosen layout uses columns (parallel benefits, newsletter stories, split content, image+text, or event agenda) — never force into letters or receipts",
        usage_restrictions="Avoid in job rejections, offer letters, onboarding, password resets, payment receipts, and plain executive letters",
        max_count=2,
        order_rank=55,
        suitable_use_cases=("2-3 welcome benefits", "product launch features", "newsletter multi-story grid", "image-and-text showcase", "split sidebar summary"),
        unsuitable_use_cases=("offer letter", "job rejection", "password reset", "payment confirmation", "corporate meeting invite"),
        supported_layouts=("two_column", "split_content", "image_and_text", "card_based"),
        styling_capabilities="50-50 / 60-40 / 40-60 / 33-33-33 responsive stacking, bento card borders & radii, optional image slot in col 1",
        recommended_word_range="25-45 words per column",
    ),
    "image": BlockSpec(
        block_id="image",
        name="Image Placeholder",
        purpose="Visual media slot for the user to insert an asset from their Media Library",
        suitable_categories=frozenset({"marketing", "promotional", "newsletter", "event_invitation"}),
        unsuitable_categories=frozenset({"recruitment", "transactional", "customer_support", "notification"}),
        required_fields=("text",),
        optional_fields=("link",),
        selection_conditions="Include only when user explicitly asks for an image/photo block",
        usage_restrictions="Never fabricate external image URLs",
        max_count=2,
        order_rank=45,
    ),
    "button": BlockSpec(
        block_id="button",
        name="Call-To-Action Button",
        purpose="Single focused action button when the recipient is expected to click (Accept Offer, Reset Password, RSVP, Shop)",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=("text",),
        optional_fields=("link", "bg", "color", "align"),
        selection_conditions="Include ONLY when `requires_cta` is true (omit for job rejections and purely informational letters)",
        usage_restrictions="Maximum 2 per email; button label must match the actual email purpose (never 'Shop Now' in non-marketing emails)",
        max_count=2,
        order_rank=65,
    ),
    "divider": BlockSpec(
        block_id="divider",
        name="Section Divider",
        purpose="Subtle horizontal rule separating major sections cleanly",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=(),
        optional_fields=("color",),
        selection_conditions="Use sparingly to separate body from signature or secondary sections",
        usage_restrictions="Never place two dividers consecutively or right before footer",
        max_count=2,
        order_rank=70,
    ),
    "spacer": BlockSpec(
        block_id="spacer",
        name="Vertical Spacer",
        purpose="Controlled whitespace separation",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=(),
        optional_fields=("size",),
        selection_conditions="Use only when extra vertical breathing room improves readability",
        usage_restrictions="Maximum 2 per email; never consecutive",
        max_count=2,
        order_rank=75,
    ),
    "social": BlockSpec(
        block_id="social",
        name="Social Media Icons",
        purpose="Social channel links for consumer/community engagement",
        suitable_categories=frozenset({"marketing", "promotional", "newsletter", "educational"}),
        unsuitable_categories=frozenset(
            {"recruitment", "transactional", "professional_communication", "customer_support", "notification", "event_invitation"}
        ),
        required_fields=(),
        optional_fields=("social_items",),
        selection_conditions="Optional for newsletters, welcome emails, and marketing campaigns only",
        usage_restrictions="STRICTLY FORBIDDEN in recruitment, transactional, support, meetings, and formal communications",
        max_count=1,
        order_rank=85,
    ),
    "footer": BlockSpec(
        block_id="footer",
        name="Compliance Footer",
        purpose="Organization mailing address and compliance / unsubscribe footer",
        suitable_categories=ALL_CATEGORIES,
        unsuitable_categories=frozenset(),
        required_fields=("text",),
        optional_fields=("unsubscribe_text", "show_unsubscribe"),
        selection_conditions="Always placed last",
        usage_restrictions="Exactly 1 per email, always last",
        max_count=1,
        order_rank=100,
    ),
}


@dataclass(slots=True)
class SectionBlueprintItem:
    block_type: str
    role: str
    guidance: str
    variant: str = "default"
    required: bool = True
    word_target: str = ""

    def to_dict(self) -> dict[str, Any]:
        d: dict[str, Any] = {
            "type": self.block_type,
            "role": self.role,
            "guidance": self.guidance,
            "required": self.required,
        }
        if self.variant and self.variant != "default":
            d["variant"] = self.variant
        if self.word_target:
            d["wordTarget"] = self.word_target
        return d


def compact_block_capabilities(allowed_blocks: list[str]) -> dict[str, str]:
    """Return a concise capability note ONLY for allowed blocks (zero wasted prompt tokens)."""
    notes: dict[str, str] = {}
    for bid in allowed_blocks:
        spec = BLOCK_CATALOG.get(bid)
        if not spec:
            continue
        parts = [spec.purpose]
        if spec.recommended_word_range:
            parts.append(f"length: {spec.recommended_word_range}")
        notes[bid] = " | ".join(parts)
    return notes


@dataclass(slots=True)
class BlockSelectionPlan:
    allowed_blocks: list[str]
    forbidden_blocks: list[str]
    recommended_sequence: list[SectionBlueprintItem]
    min_blocks: int
    max_blocks: int
    rules_summary: list[str] = field(default_factory=list)

    def to_prompt_dict(self) -> dict[str, Any]:
        return {
            "allowedBlocks": self.allowed_blocks,
            "forbiddenBlocks": self.forbidden_blocks,
            "recommendedBlockCount": f"{self.min_blocks}-{self.max_blocks}",
            "recommendedSequence": [item.to_dict() for item in self.recommended_sequence],
            "strictRules": self.rules_summary,
        }


def _build_sequence_for_intent(intent: EmailIntentPlan) -> list[SectionBlueprintItem]:
    sub = intent.sub_intent
    cat = intent.category

    # --- Recruitment: Employee Onboarding ---
    if sub == "employee_onboarding":
        seq = [
            SectionBlueprintItem("logo", "Header", "Company logo / brand mark at top"),
            SectionBlueprintItem("heading", "Welcome Heading", "Warm welcome title (e.g., 'Welcome to the Team, {{first_name}}!')", word_target="5-10w"),
            SectionBlueprintItem("paragraph", "Team Welcome & Intro", "Warm personal greeting, express excitement about them joining, and outline what their first week looks like", word_target="50-80w"),
            SectionBlueprintItem(
                "paragraph",
                "Day-1 Logistics Box",
                "Structured key details with placeholders (Start Date, Time & Location / Remote Link, Manager Name, Onboarding Buddy / HR Contact, IT/Equipment Setup)",
                variant="callout",
                word_target="45-75w",
            ),
            SectionBlueprintItem("paragraph", "Getting-Started Checklist", "Clear 3-step preparation note covering what to bring or complete before Day 1", word_target="45-70w"),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Onboarding Portal CTA", intent.cta_purpose or "Complete Onboarding Checklist"))
        seq.append(SectionBlueprintItem("paragraph", "HR / Manager Signature", "Warm sign-off with manager/HR contact placeholder", variant="signature", word_target="15-30w"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Recruitment: Internship / Job Offer Letter ---
    if sub in ("internship_offer", "job_offer"):
        seq = [
            SectionBlueprintItem("logo", "Header", "Company logo / brand mark at top"),
            SectionBlueprintItem("heading", "Title", "Clear, dignified offer title (e.g., 'Internship Offer: [Role Title]')", word_target="5-10w"),
            SectionBlueprintItem("paragraph", "Opening & Congratulations", "Personal greeting with {{first_name}}, warm congratulations, and clear role announcement", word_target="50-80w"),
            SectionBlueprintItem(
                "paragraph",
                "Offer Details Box",
                "Structured key details with clear placeholders for any missing info (Role, Department, Start Date, Duration/Compensation, Location, Response Deadline)",
                variant="callout",
                word_target="45-80w",
            ),
            SectionBlueprintItem("paragraph", "Important Instructions & Next Steps", "Clear note explaining how to review terms, accept by the deadline, or reach out with questions", word_target="35-60w"),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Acceptance CTA", "Clear professional button (e.g., 'Review & Accept Offer')"))
        seq.append(SectionBlueprintItem("paragraph", "Signature", "Warm formal sign-off with sender/hiring team placeholder", variant="signature", word_target="15-30w"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Recruitment: Job Rejection ---
    if sub == "job_rejection":
        seq = [
            SectionBlueprintItem("logo", "Header", "Company brand header"),
            SectionBlueprintItem("heading", "Title", "Respectful, clear title (e.g., 'Update on Your Application for [Role Title]')"),
            SectionBlueprintItem("paragraph", "Empathetic Message", "Personal greeting with {{first_name}}, thank candidate for their time, and respectfully share the decision"),
            SectionBlueprintItem("paragraph", "Encouragement & Closing", "Express appreciation and wish them well in future opportunities"),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Careers CTA", intent.cta_purpose or "View Open Roles"))
        seq.append(SectionBlueprintItem("paragraph", "Signature", "Professional hiring team sign-off", variant="signature"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Transactional: Password Reset ---
    if sub == "password_reset":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("heading", "Title", "Clear action title (e.g., 'Reset Your Password')"),
            SectionBlueprintItem("paragraph", "Instructions", "Concise explanation that a password reset was requested for {{first_name}}'s account"),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Reset CTA", "Single prominent 'Reset Password' button"))
        seq.append(
            SectionBlueprintItem(
                "paragraph",
                "Security Notice",
                "State link expiration placeholder and clearly advise ignoring the email or contacting support if they did not request this",
                variant="security_notice",
            )
        )
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Transactional: Payment Confirmation ---
    if sub == "payment_confirmation":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("heading", "Title", "Clear confirmation heading (e.g., 'Payment Confirmation')"),
            SectionBlueprintItem("paragraph", "Confirmation Note", "Thank {{first_name}} and confirm payment was received successfully"),
            SectionBlueprintItem(
                "paragraph",
                "Payment Summary Box",
                "Structured receipt summary with placeholders (Invoice/Transaction ID, Amount Paid, Date, Payment Method, Plan/Description)",
                variant="callout",
            ),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Receipt CTA", "View Receipt / Download Invoice"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Transactional: Event Registration Confirmation ---
    if sub == "event_registration_confirmation":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("heading", "Title", "Warm confirmation title (e.g., 'You're Registered for [Event Name]')"),
            SectionBlueprintItem("paragraph", "Confirmation Message", "Confirm {{first_name}}'s spot is reserved and express excitement"),
            SectionBlueprintItem(
                "paragraph",
                "Event Details Box",
                "Structured event logistics (Event Name, Date & Time, Location / Join Link, Ticket/Confirmation ID)",
                variant="callout",
            ),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Calendar / Access CTA", "Add to Calendar or Access Event"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Company mailing address footer"))
        return seq

    # --- Event: Business Meeting Invitation ---
    if sub == "meeting_invitation":
        seq = [
            SectionBlueprintItem("logo", "Header", "Organization header"),
            SectionBlueprintItem("heading", "Title", "Clear meeting subject title"),
            SectionBlueprintItem("paragraph", "Context & Purpose", "Brief, professional intro for {{first_name}} explaining the meeting goal"),
            SectionBlueprintItem(
                "paragraph",
                "Meeting Details Box",
                "Structured details with placeholders (Date, Time & Timezone, Duration, Location / Meeting Link, Agenda)",
                variant="callout",
            ),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "RSVP / Join CTA", "Confirm Attendance / Join Meeting"))
        seq.append(SectionBlueprintItem("paragraph", "Signature", "Sender name and title placeholder", variant="signature"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Organization footer"))
        return seq

    # --- Event: Public Webinar / Conference ---
    if sub == "public_event_invitation":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("banner", "Event Hero", "Engaging event hero banner with eyebrow + title + subtext (no coupon code)"),
            SectionBlueprintItem("paragraph", "Event Pitch", "Personalized greeting and why attending is valuable"),
            SectionBlueprintItem(
                "paragraph",
                "Logistics Box",
                "Date, Time, Host/Speakers, and Format details",
                variant="callout",
            ),
            SectionBlueprintItem("columns", "Agenda / Takeaways", "2-column highlight cards covering key topics", required=False),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Registration CTA", "Reserve Your Seat"))
        seq.append(SectionBlueprintItem("footer", "Footer", "Organization footer"))
        return seq

    # --- Marketing: Product Launch ---
    if sub == "product_launch":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("banner", "Launch Hero", "Bold product launch hero banner with eyebrow + announcement headline"),
            SectionBlueprintItem("paragraph", "Launch Story", "Introduce the new product/feature and the problem it solves for {{first_name}}"),
            SectionBlueprintItem("product", "Product Showcase", "Spotlight product card with title, crisp description, price/badge, and CTA"),
            SectionBlueprintItem("columns", "Key Features & Benefits", "2-column feature highlight cards"),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Primary Launch CTA", "Explore / Order Now"))
        seq.append(SectionBlueprintItem("social", "Social Links", "Brand social channels", required=False))
        seq.append(SectionBlueprintItem("footer", "Footer", "Compliance footer"))
        return seq

    # --- Promotional: Discount / Flash Sale ---
    if cat == "promotional":
        seq = [
            SectionBlueprintItem("logo", "Header", "Brand header"),
            SectionBlueprintItem("banner", "Promo Hero", "Bold offer banner with discount headline, subtext, and coupon code if applicable"),
            SectionBlueprintItem("paragraph", "Offer Details", "Short, punchy explanation of the savings and deadline for {{first_name}}"),
            SectionBlueprintItem("product", "Featured Offer Item", "Featured product showcase with price & compare-at price", required=False),
            SectionBlueprintItem("columns", "Sale Highlights", "2-column value perks (e.g. fast shipping, limited stock)", required=False),
        ]
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Promo CTA", "Shop the Sale"))
        seq.append(SectionBlueprintItem("social", "Social Links", "Brand social channels", required=False))
        seq.append(SectionBlueprintItem("footer", "Footer", "Compliance footer"))
        return seq

    # --- Marketing: Welcome Email ---
    if sub == "welcome_email":
        layout_spec = get_layout_spec(intent.layout_pattern)
        seq = [SectionBlueprintItem("logo", "Header", "Brand header")]
        if intent.allows_hero_banner:
            seq.append(
                SectionBlueprintItem(
                    "banner",
                    "Welcome Hero",
                    "Warm, vibrant welcome hero banner with inviting eyebrow, engaging headline, and upbeat subtext (no coupon unless requested)",
                    word_target="12-24w",
                )
            )
        else:
            seq.append(
                SectionBlueprintItem(
                    "heading",
                    "Welcome Title",
                    "Warm, engaging welcome headline for {{first_name}}",
                    word_target="5-12w",
                )
            )
        seq.append(
            SectionBlueprintItem(
                "paragraph",
                "Personalized Welcome & Platform Intro",
                "Warm greeting with {{first_name}}, genuine thank-you for joining, and a clear introduction to the platform's purpose and value",
                word_target="55-85w",
            )
        )
        if layout_spec.uses_columns:
            seq.append(
                SectionBlueprintItem(
                    "columns",
                    "Key Benefits / Highlights",
                    f"Side-by-side benefit cards (`column_layout='{layout_spec.default_column_layout or '50-50'}'`) highlighting top reasons users love the platform",
                    word_target="30-45w per col",
                )
            )
        seq.append(
            SectionBlueprintItem(
                "paragraph",
                "Getting-Started Steps",
                "Helpful 3-step getting-started guide so {{first_name}} knows exactly what to try first",
                variant="callout",
                word_target="45-70w",
            )
        )
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Primary Getting-Started CTA", intent.cta_purpose or "Get Started"))
        seq.append(
            SectionBlueprintItem(
                "paragraph",
                "Friendly Closing",
                "Warm, approachable closing inviting replies or questions with a friendly sign-off",
                word_target="20-40w",
            )
        )
        seq.append(SectionBlueprintItem("social", "Social Links", "Community / social links", required=False))
        seq.append(SectionBlueprintItem("footer", "Footer", "Compliance footer"))
        return seq

    # --- Newsletter / Educational ---
    if cat in ("newsletter", "educational"):
        layout_spec = get_layout_spec(intent.layout_pattern)
        seq = [
            SectionBlueprintItem("logo", "Masthead", "Publication / brand header"),
            SectionBlueprintItem("heading", "Issue Headline", "Editorial headline for this edition", word_target="6-12w"),
            SectionBlueprintItem("paragraph", "Editorial Intro", "Warm, engaging opening note to {{first_name}} setting the theme of this issue", word_target="45-75w"),
            SectionBlueprintItem("divider", "Divider", "Clean editorial rule", required=False),
        ]
        if layout_spec.uses_columns:
            seq.append(
                SectionBlueprintItem(
                    "columns",
                    "Featured Highlights",
                    f"Multi-story highlight cards (`column_layout='{layout_spec.default_column_layout or '50-50'}'`) covering distinct stories or takeaways",
                    word_target="30-45w per col",
                )
            )
        seq.append(SectionBlueprintItem("heading", "Spotlight Section Heading", "Clear subheading (`h2`) introducing the featured deep-dive section", word_target="4-10w"))
        seq.append(SectionBlueprintItem("paragraph", "Deep-Dive Spotlight / Closing Note", "Substantive featured insight, tip, or curated resource for readers", word_target="55-85w"))
        if intent.requires_cta:
            seq.append(SectionBlueprintItem("button", "Reading CTA", intent.cta_purpose or "Read More"))
        seq.append(SectionBlueprintItem("social", "Social Links", "Community channels", required=False))
        seq.append(SectionBlueprintItem("footer", "Footer", "Compliance footer"))
        return seq

    # --- Customer Support / Notification / Professional Communication / Recruitment Fallback ---
    seq = [
        SectionBlueprintItem("logo", "Header", "Organization header"),
        SectionBlueprintItem("heading", "Title", "Clear, direct subject heading"),
        SectionBlueprintItem("paragraph", "Main Message", "Clear, polite, concise main body for {{first_name}}"),
    ]
    if intent.include_details_box:
        seq.append(
            SectionBlueprintItem(
                "paragraph",
                "Key Details Box",
                "Structured details or reference info with placeholders",
                variant=intent.details_box_style if intent.details_box_style != "none" else "callout",
            )
        )
    if intent.requires_cta:
        seq.append(SectionBlueprintItem("button", "Action CTA", intent.cta_purpose or "Take Action"))
    if intent.include_signature:
        seq.append(SectionBlueprintItem("paragraph", "Signature", "Polite closing and sender signature", variant="signature"))
    seq.append(SectionBlueprintItem("footer", "Footer", "Compliance footer"))
    return seq


def select_blocks_for_intent(intent: EmailIntentPlan, prompt: str = "") -> BlockSelectionPlan:
    """Dynamically select allowed blocks, forbidden blocks, and section sequence from metadata."""
    lower = (prompt or "").lower()
    cat: EmailCategory = intent.category

    allowed: list[str] = []
    forbidden: list[str] = []

    for bid, spec in BLOCK_CATALOG.items():
        is_allowed = cat in spec.suitable_categories and cat not in spec.unsuitable_categories

        # Fine-grained intent overrides
        if bid == "product":
            is_allowed = intent.allows_product_showcase or intent.is_explicit_product_request
        elif bid == "banner":
            is_allowed = intent.allows_hero_banner or intent.is_explicit_promo_request
        elif bid == "social":
            is_allowed = intent.allows_social
        elif bid == "button":
            is_allowed = intent.requires_cta
        elif bid == "image":
            is_allowed = is_allowed and bool(
                re.search(r"\b(image|photo|picture|visual|graphic|screenshot)\b", lower)
            )
        elif bid == "columns":
            layout_spec = get_layout_spec(intent.layout_pattern)
            if intent.sub_intent in (
                "job_rejection",
                "internship_offer",
                "job_offer",
                "employee_onboarding",
                "meeting_invitation",
                "password_reset",
                "payment_confirmation",
                "event_registration_confirmation",
            ) and not intent.explicit_layout_requested:
                is_allowed = False
            elif not layout_spec.uses_columns and not intent.explicit_layout_requested:
                is_allowed = False
            elif intent.explicit_layout_requested and layout_spec.uses_columns:
                is_allowed = True

        if is_allowed:
            allowed.append(bid)
        else:
            forbidden.append(bid)

    sequence = _build_sequence_for_intent(intent)
    # Keep sequence strictly within allowed blocks
    sequence = [item for item in sequence if item.block_type in allowed]

    rules_summary = [
        f"ONLY use block types from allowedBlocks: {', '.join(allowed)}.",
        f"NEVER emit forbidden block types: {', '.join(forbidden)}." if forbidden else "Use only relevant blocks.",
        "Do NOT invent facts (dates, salaries, links, order IDs); use clean bracket placeholders like [Start Date] when unspecified.",
    ]
    if not intent.allows_promotion:
        rules_summary.append(
            "This is NOT a promotional email: do NOT include marketing hype, discounts, coupon codes, or 'Shop Now'/'Explore Now' phrasing."
        )
    if not intent.requires_cta:
        rules_summary.append("Do NOT include any CTA button block for this email.")

    min_blocks = max(3, sum(1 for item in sequence if item.required))
    max_blocks = max(min_blocks + 2, len(sequence) + 1)

    return BlockSelectionPlan(
        allowed_blocks=allowed,
        forbidden_blocks=forbidden,
        recommended_sequence=sequence,
        min_blocks=min_blocks,
        max_blocks=min(12, max_blocks),
        rules_summary=rules_summary,
    )
