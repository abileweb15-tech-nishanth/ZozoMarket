"""Reusable Email Design, Layout & Composition Knowledge Registry (0 API calls, 0 DB cost).

Shared by BOTH Block-Based and HTML email generation pipelines so they apply identical
composition, typography, spacing, color, and semantic disambiguation intelligence.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(slots=True, frozen=True)
class LayoutSpec:
    key: str
    name: str
    logo_align: str
    heading_align: str
    button_align: str
    uses_columns: bool
    default_column_layout: str  # "", "50-50", "60-40", "40-60", "33-33-33"
    when_to_use: str
    composition_rules: str
    spacing_guidance: str


LAYOUT_SPECS: dict[str, LayoutSpec] = {
    "single_column": LayoutSpec(
        key="single_column",
        name="Single-Column Layout",
        logo_align="left",
        heading_align="left",
        button_align="left",
        uses_columns=False,
        default_column_layout="",
        when_to_use="Focused narrative messages, updates, announcements, or customer support replies.",
        composition_rules="Clean vertical flow: brand header, clear heading, 2-3 well-paced paragraphs, optional single CTA, closing/footer.",
        spacing_guidance="Consistent 32px horizontal margins, generous paragraph rhythm, zero unnecessary columns.",
    ),
    "two_column": LayoutSpec(
        key="two_column",
        name="Two-Column Layout",
        logo_align="center",
        heading_align="center",
        button_align="center",
        uses_columns=True,
        default_column_layout="50-50",
        when_to_use="Parallel benefits, curated newsletter stories, welcome highlights, or event takeaways.",
        composition_rules="Engaging top hero/heading + warm intro, followed by balanced 50-50 side-by-side bento cards with equal text weight, then focused CTA.",
        spacing_guidance="Keep both columns roughly equal word count (25-45 words each) for visual symmetry.",
    ),
    "centered": LayoutSpec(
        key="centered",
        name="Centered Hero Layout",
        logo_align="center",
        heading_align="center",
        button_align="center",
        uses_columns=False,
        default_column_layout="",
        when_to_use="Celebratory welcome messages, invitations, concise launches, or spotlight announcements.",
        composition_rules="Centered brand header, impactful hero banner or bold centered title, clear body narrative, prominent centered CTA button.",
        spacing_guidance="Strong visual focal point at top, balanced whitespace around CTA, clean footer.",
    ),
    "split_content": LayoutSpec(
        key="split_content",
        name="Split-Content Layout",
        logo_align="left",
        heading_align="left",
        button_align="left",
        uses_columns=True,
        default_column_layout="60-40",
        when_to_use="Primary editorial feature paired with a concise sidebar summary, quick facts, or secondary highlight.",
        composition_rules="Asymmetric 60-40 (or 40-60) column split: main story/explanation in wider column, crisp bulleted highlights in narrower column.",
        spacing_guidance="Avoid cramming long paragraphs into the narrower 40% column.",
    ),
    "image_and_text": LayoutSpec(
        key="image_and_text",
        name="Image & Text Split Layout",
        logo_align="center",
        heading_align="center",
        button_align="center",
        uses_columns=True,
        default_column_layout="40-60",
        when_to_use="Product spotlights, visual stories, or feature showcases where the user wants imagery alongside copy.",
        composition_rules="40-60 split with an editable image slot in col 1 (`col1_image_caption`) and headline + benefit copy in col 2 (`col2_title`, `col2_text`).",
        spacing_guidance="Keep accompanying text concise (30-55 words) so it balances visually with the image height.",
    ),
    "card_based": LayoutSpec(
        key="card_based",
        name="Card-Based Modular Layout",
        logo_align="center",
        heading_align="center",
        button_align="center",
        uses_columns=True,
        default_column_layout="50-50",
        when_to_use="Product launches, colourful modern welcomes, multi-section newsletters, and rich promotional showcases.",
        composition_rules="Hero banner + distinct modular content cards (product showcase, 2-col or 3-col bento cards, bordered getting-started callout) separated cleanly.",
        spacing_guidance="Give every card clear internal padding and distinct purpose; never repeat identical headings.",
    ),
    "information_summary": LayoutSpec(
        key="information_summary",
        name="Information Summary Layout",
        logo_align="center",
        heading_align="center",
        button_align="center",
        uses_columns=False,
        default_column_layout="",
        when_to_use="Payment confirmations, order receipts, event registration confirmations, or booking summaries.",
        composition_rules="Centered status heading, brief reassurance sentence, clean bordered `callout` summary card with structured key-value lines, single action button.",
        spacing_guidance="High scannability: bold labels (`<strong>Amount:</strong>`), concise copy, zero marketing clutter.",
    ),
    "minimal_transactional": LayoutSpec(
        key="minimal_transactional",
        name="Minimal Transactional Layout",
        logo_align="left",
        heading_align="left",
        button_align="left",
        uses_columns=False,
        default_column_layout="",
        when_to_use="Password resets, email verifications, security alerts, and critical account notices.",
        composition_rules="Minimal header, direct action title, 1-2 short instruction sentences, single clear CTA button, amber `security_notice` box, clean footer.",
        spacing_guidance="Ultra-clean and distraction-free; zero banners, zero social icons, zero promotional copy.",
    ),
    "professional_document": LayoutSpec(
        key="professional_document",
        name="Professional Document-Style Layout",
        logo_align="left",
        heading_align="left",
        button_align="left",
        uses_columns=False,
        default_column_layout="",
        when_to_use="Internship/job offer letters, job rejections, employee onboarding, corporate meeting invitations, and executive letters.",
        composition_rules="Left-aligned letterhead logo, dignified title, personalized greeting, well-developed body paragraphs, inset `callout` for structured terms/logistics, optional formal CTA, polite `signature`.",
        spacing_guidance="Calm executive hierarchy, left-aligned throughout, generous breathing room, zero promotional hype.",
    ),
}

# Backward-compatible mapping from legacy 5-pattern names to the 9-layout registry
LEGACY_LAYOUT_MAP: dict[str, str] = {
    "professional_single_column": "professional_document",
    "marketing_layout": "card_based",
    "transactional_layout": "minimal_transactional",
    "event_invitation_layout": "centered",
    "newsletter_layout": "two_column",
}


def get_layout_spec(layout_key: str) -> LayoutSpec:
    mapped = LEGACY_LAYOUT_MAP.get(layout_key, layout_key)
    return LAYOUT_SPECS.get(mapped, LAYOUT_SPECS["single_column"])


# Semantic disambiguation rules injected selectively based on intent (keeps prompts lean)
SEMANTIC_DISTINCTIONS: dict[str, str] = {
    "recruitment": "An employment/internship offer or onboarding email is a formal HR communication — NEVER a promotional offer, flash sale, or marketing campaign.",
    "welcome_email": "A welcome email builds warmth, explains platform value, and guides first steps — NEVER a pushy flash sale or discount blast unless explicitly requested.",
    "transactional": "A transactional email prioritizes clarity, trust, and a single functional action — NEVER include marketing slogans, product cards, or social links.",
    "event_invitation": "A business meeting invitation is a professional scheduling notice (single-column, agenda callout, signature), distinct from a consumer webinar/conference.",
    "customer_support": "A support email focuses on empathy, resolution clarity, and next steps — NEVER include upsells or promotional CTAs.",
    "professional_communication": "Formal business communication requires natural human tone and personal accountability — zero marketing clichés.",
}

CONTENT_DEPTH_GUIDES: dict[str, dict[str, Any]] = {
    "concise": {
        "totalWords": "70-130 words",
        "guidance": "Crisp, scannable, straight to the point. Every sentence must carry essential facts or action.",
    },
    "standard": {
        "totalWords": "130-230 words",
        "guidance": "Balanced, informative, and engaging. Develop each section clearly with natural transitions.",
    },
    "detailed": {
        "totalWords": "210-360 words",
        "guidance": "Complete, substantive, and thoughtfully structured. Fully flesh out the welcome/announcement, benefits or details, next steps, and warm closing — NEVER write thin 1-sentence stubs.",
    },
}


def build_design_knowledge_brief(
    *,
    layout_key: str,
    category: str,
    sub_intent: str,
    content_depth: str,
    visual_preference: str,
) -> dict[str, Any]:
    """Return ONLY the compact design & composition rules relevant to this specific email."""
    spec = get_layout_spec(layout_key)
    depth_info = CONTENT_DEPTH_GUIDES.get(content_depth, CONTENT_DEPTH_GUIDES["standard"])
    distinction = (
        SEMANTIC_DISTINCTIONS.get(sub_intent)
        or SEMANTIC_DISTINCTIONS.get(category)
        or ""
    )
    brief: dict[str, Any] = {
        "layout": spec.key,
        "layoutName": spec.name,
        "alignment": {
            "logo": spec.logo_align,
            "heading": spec.heading_align,
            "button": spec.button_align,
        },
        "composition": spec.composition_rules,
        "spacing": spec.spacing_guidance,
        "contentDepth": content_depth,
        "targetTotalWords": depth_info["totalWords"],
        "writingGuidance": depth_info["guidance"],
    }
    if spec.uses_columns and spec.default_column_layout:
        brief["columnLayout"] = spec.default_column_layout
    if visual_preference and visual_preference != "auto":
        brief["visualPreference"] = visual_preference
    if distinction:
        brief["importantDistinction"] = distinction
    return brief
