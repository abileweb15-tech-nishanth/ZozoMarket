"""Shared Email Intent Analysis Engine (Hybrid deterministic rules + ambiguous LLM fallback).

Used by BOTH Block-Based and HTML email generation pipelines so every email is
classified accurately before theme selection, block selection, or copywriting.
Never classifies recruitment, transactional, support, or professional emails as marketing.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field
from typing import Any, Literal

from pydantic import BaseModel
from pydantic_ai import Agent
from pydantic_ai.settings import ModelSettings

from app.ai.provider import RuntimeAIConfig, build_pydantic_ai_model

logger = logging.getLogger("app.ai.email_intent")

EmailCategory = Literal[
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
]

LayoutPattern = Literal[
    "single_column",
    "two_column",
    "centered",
    "split_content",
    "image_and_text",
    "card_based",
    "information_summary",
    "minimal_transactional",
    "professional_document",
]

VisualPreference = Literal[
    "auto",
    "colourful",
    "modern",
    "minimal",
    "premium",
    "elegant",
    "dark",
    "playful",
    "corporate",
]

ContentDepth = Literal["concise", "standard", "detailed"]

NON_PROMOTIONAL_CATEGORIES: frozenset[str] = frozenset(
    {
        "recruitment",
        "transactional",
        "professional_communication",
        "customer_support",
        "notification",
    }
)


@dataclass(slots=True)
class EmailIntentPlan:
    category: EmailCategory
    sub_intent: str
    purpose: str
    target_audience: str
    objective: str
    recommended_tone: str
    layout_pattern: LayoutPattern
    requires_cta: bool
    cta_purpose: str = ""
    allows_promotion: bool = False
    allows_product_showcase: bool = False
    allows_social: bool = False
    allows_hero_banner: bool = False
    include_signature: bool = False
    include_details_box: bool = False
    details_box_style: Literal["none", "callout", "security_notice"] = "none"
    expected_placeholders: list[str] = field(default_factory=list)
    optional_sections: list[str] = field(default_factory=list)
    is_explicit_promo_request: bool = False
    is_explicit_product_request: bool = False
    confidence: Literal["high", "medium", "low"] = "high"
    visual_preference: VisualPreference = "auto"
    content_depth: ContentDepth = "standard"
    required_sections: list[str] = field(default_factory=list)
    expected_word_range: tuple[int, int] = (130, 230)
    explicit_layout_requested: bool = False

    def to_prompt_dict(self) -> dict[str, Any]:
        return {
            "category": self.category,
            "subIntent": self.sub_intent,
            "purpose": self.purpose,
            "targetAudience": self.target_audience,
            "objective": self.objective,
            "recommendedTone": self.recommended_tone,
            "visualPreference": self.visual_preference,
            "contentDepth": self.content_depth,
            "targetWordRange": f"{self.expected_word_range[0]}-{self.expected_word_range[1]}",
            "layoutPattern": self.layout_pattern,
            "requiresCta": self.requires_cta,
            "ctaPurpose": self.cta_purpose,
            "requiredSections": self.required_sections,
            "expectedPlaceholders": self.expected_placeholders,
        }


# ---------------------------------------------------------------------------
# Explicit user-request detectors
# ---------------------------------------------------------------------------

_EXPLICIT_PROMO_RE = re.compile(
    r"\b(coupon code|promo banner|discount banner|promotional banner|promo code|special discount)\b",
    re.IGNORECASE,
)
_EXPLICIT_PRODUCT_RE = re.compile(
    r"\b(product card|product showcase|featured product|showcase product|pricing card)\b",
    re.IGNORECASE,
)
_EXPLICIT_NO_CTA_RE = re.compile(
    r"\b(no button|without button|no cta|without cta|no call to action)\b",
    re.IGNORECASE,
)
_EXPLICIT_CTA_RE = re.compile(
    r"\b(accept button|confirm button|cta button|include a button|add a button|rsvp|register|download|reset|join|view receipt|accept offer)\b",
    re.IGNORECASE,
)


def _detect_visual_preference(lower: str, requested_tone: str) -> VisualPreference:
    if re.search(r"\b(colourful|colorful|vibrant|bright|cheerful|lively|rainbow)\b", lower):
        return "colourful"
    if re.search(r"\b(playful|fun|energetic|bold)\b", lower):
        return "playful"
    if re.search(r"\b(dark\s*mode|dark\s*theme|obsidian|midnight|stealth|sleek dark)\b", lower):
        return "dark"
    if re.search(r"\b(elegant|editorial|magazine|refined|classy|sophisticated|serif)\b", lower):
        return "elegant"
    if re.search(r"\b(minimal|minimalist|simple|clean\s+and\s+simple|plain|understated)\b", lower) or requested_tone == "Minimal":
        return "minimal"
    if re.search(r"\b(corporate|executive|formal|business\s+formal)\b", lower):
        return "corporate"
    if re.search(r"\b(premium|luxury|luxe|high[- ]end|vip)\b", lower):
        return "premium"
    if re.search(r"\b(modern|contemporary|fresh|sleek)\b", lower):
        return "modern"
    return "auto"


def _detect_content_depth(lower: str, default_depth: ContentDepth) -> tuple[ContentDepth, tuple[int, int]]:
    if re.search(r"\b(detailed|comprehensive|in[- ]depth|thorough|multiple\s+sections?|multi[- ]section|full\s+guide|complete)\b", lower):
        return "detailed", (210, 360)
    if re.search(r"\b(short|brief|quick|concise|minimal|one[- ]liner|simple\s+notice)\b", lower):
        return "concise", (70, 130)
    if default_depth == "detailed":
        return "detailed", (200, 340)
    if default_depth == "concise":
        return "concise", (70, 130)
    return "standard", (130, 230)


def _detect_explicit_layout(lower: str) -> LayoutPattern | None:
    if re.search(r"\b(image\s*(?:and|&|\+)\s*text|text\s*(?:and|&|\+)\s*image|photo\s+on\s+the\s+(?:left|right))\b", lower):
        return "image_and_text"
    if re.search(r"\b(split[- ]content|split\s+layout|sidebar\s+layout|60[-/]40|40[-/]60)\b", lower):
        return "split_content"
    if re.search(r"\b(two[- ]column|2[- ]column|side[- ]by[- ]side|multi[- ]column)\b", lower):
        return "two_column"
    if re.search(r"\b(card[- ]based|card\s+layout|bento|modular\s+cards)\b", lower):
        return "card_based"
    if re.search(r"\b(single[- ]column|1[- ]column|one[- ]column)\b", lower):
        return "single_column"
    if re.search(r"\b(centered\s+layout|centered\s+design)\b", lower):
        return "centered"
    return None


def _finalize_plan(
    plan: EmailIntentPlan,
    lower: str,
    requested_tone: str,
    default_depth: ContentDepth,
) -> EmailIntentPlan:
    plan.visual_preference = _detect_visual_preference(lower, requested_tone)
    depth, word_range = _detect_content_depth(lower, default_depth)
    plan.content_depth = depth
    plan.expected_word_range = word_range
    explicit_layout = _detect_explicit_layout(lower)
    if explicit_layout is not None:
        plan.layout_pattern = explicit_layout
        plan.explicit_layout_requested = True
    return plan


# ---------------------------------------------------------------------------
# High-precision deterministic intent rules (Order matters: specific first!)
# ---------------------------------------------------------------------------


def analyze_email_intent_rules(prompt: str, requested_tone: str = "Friendly") -> EmailIntentPlan:
    """Classify email intent deterministically in <1ms with recruitment/transactional safety."""
    text = (prompt or "").strip()
    lower = text.lower()

    explicit_promo = bool(_EXPLICIT_PROMO_RE.search(lower))
    explicit_product = bool(_EXPLICIT_PRODUCT_RE.search(lower))
    explicit_no_cta = bool(_EXPLICIT_NO_CTA_RE.search(lower))
    explicit_cta = bool(_EXPLICIT_CTA_RE.search(lower))

    # 1. RECRUITMENT (MUST run BEFORE promotional so "internship offer" / "job offer" / "employee onboarding" never triggers promo!)
    if re.search(
        r"\b(job rejection|rejection email|not moving forward|unfortunately.*(position|role|application|candidate)|decline.*application|application.*rejected|did not select)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="recruitment",
                sub_intent="job_rejection",
                purpose="Politely inform a candidate that they were not selected for the role",
                target_audience="Job or internship applicant",
                objective="Deliver an empathetic, respectful rejection while preserving employer goodwill",
                recommended_tone="Professional",
                layout_pattern="professional_document",
                requires_cta=explicit_cta and not explicit_no_cta,
                cta_purpose="View other open roles" if explicit_cta else "",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=False,
                details_box_style="none",
                expected_placeholders=["[Candidate Name]", "[Role Title]", "[Hiring Team / Recruiter Name]"],
                required_sections=["Respectful Title", "Empathetic Decision Message", "Appreciation & Encouragement", "Hiring Team Signature"],
                optional_sections=["Encouragement to apply for future openings"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    if re.search(
        r"\b(employee onboarding|new hire onboarding|new employee welcome|welcome to the team.*first day|day[- ]?1 onboarding|joining the company|hr onboarding)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="recruitment",
                sub_intent="employee_onboarding",
                purpose="Welcome a new employee and provide clear Day-1 logistics, first-week steps, and onboarding contacts",
                target_audience="Newly hired employee",
                objective="Make the new hire feel welcomed, informed, and prepared for their first day with zero marketing fluff",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="professional_document",
                requires_cta=not explicit_no_cta,
                cta_purpose="Complete Onboarding Checklist",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=[
                    "[Start Date]",
                    "[Start Time & Location / Remote Link]",
                    "[Manager Name]",
                    "[Onboarding Buddy / HR Contact]",
                    "[Equipment / IT Setup Details]",
                ],
                required_sections=[
                    "Warm Welcome Heading",
                    "Personal Team Greeting",
                    "Day-1 Logistics Details Box",
                    "First-Week Getting-Started Steps",
                    "Onboarding Portal Action",
                    "HR / Manager Signature",
                ],
                optional_sections=["What to bring or prepare before Day 1"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    if re.search(
        r"\b(internship offer|job offer|offer letter|employment offer|offer of employment|official offer|hiring offer|conditional offer)\b",
        lower,
    ):
        is_intern = "intern" in lower
        return _finalize_plan(
            EmailIntentPlan(
                category="recruitment",
                sub_intent="internship_offer" if is_intern else "job_offer",
                purpose=f"Extend a formal {'internship' if is_intern else 'employment'} offer with clear key terms and next steps",
                target_audience="Selected candidate",
                objective="Congratulate the candidate, summarize key offer details cleanly, and explain how to accept",
                recommended_tone="Professional",
                layout_pattern="professional_document",
                requires_cta=not explicit_no_cta,
                cta_purpose="Review & Accept Offer",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=(
                    ["[Role Title]", "[Department]", "[Start Date]", "[Duration]", "[Stipend / Compensation]", "[Location / Remote]", "[Acceptance Deadline]"]
                    if is_intern
                    else ["[Job Title]", "[Department]", "[Start Date]", "[Salary / Compensation]", "[Reporting Manager]", "[Acceptance Deadline]"]
                ),
                required_sections=[
                    "Congratulations Heading",
                    "Candidate Greeting & Offer Announcement",
                    "Structured Offer Details Box",
                    "Important Instructions & Next Steps",
                    "Acceptance CTA",
                    "Company Signature",
                ],
                optional_sections=["Onboarding next steps", "Contact person for questions"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    if re.search(
        r"\b(interview invitation|schedule an interview|hiring process|application received|candidate|recruiter|shortlisted|hr team)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="recruitment",
                sub_intent="recruitment_communication",
                purpose="Communicate recruitment progress or interview logistics with a candidate",
                target_audience="Job candidate",
                objective="Provide clear, respectful recruitment information and next steps",
                recommended_tone="Professional",
                layout_pattern="professional_document",
                requires_cta=("interview" in lower or "schedule" in lower or explicit_cta) and not explicit_no_cta,
                cta_purpose="Confirm Interview Time",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=("interview" in lower or "schedule" in lower),
                details_box_style="callout" if ("interview" in lower or "schedule" in lower) else "none",
                expected_placeholders=["[Role Title]", "[Date & Time]", "[Interviewer Name]", "[Meeting Link]"],
                required_sections=["Clear Title", "Candidate Greeting & Update", "Details Box (if interview)", "Signature"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    # 2. TRANSACTIONAL (Password Reset, Payment/Order Confirmation, Event Registration Confirmation)
    if re.search(
        r"\b(password reset|reset your password|reset password|forgot password|verify your email|verification code|one[- ]time passcode|otp|two[- ]factor|2fa|security alert|login alert)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="transactional",
                sub_intent="password_reset",
                purpose="Help the user securely reset their password or verify account access",
                target_audience="Account holder",
                objective="Provide a single clear security action link and an explicit safety warning",
                recommended_tone="Professional",
                layout_pattern="minimal_transactional",
                requires_cta=not explicit_no_cta,
                cta_purpose="Reset Password",
                allows_promotion=False,
                allows_product_showcase=False,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=True,
                details_box_style="security_notice",
                expected_placeholders=["[Reset Link]", "[Expiration Time, e.g. 30 minutes]", "[Support Email]"],
                required_sections=["Action Title", "Clear Instructions", "Reset Password CTA", "Security Notice Box"],
                optional_sections=["Note to ignore if user did not request this change"],
                is_explicit_promo_request=False,
                is_explicit_product_request=False,
                confidence="high",
            ),
            lower,
            requested_tone,
            "concise",
        )

    if re.search(
        r"\b(payment confirmation|payment received|payment successful|receipt|invoice|billing confirmation|order confirmation|refund processed|subscription renewed|transaction)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="transactional",
                sub_intent="payment_confirmation",
                purpose="Confirm a completed payment or transaction with clear billing details",
                target_audience="Paying customer",
                objective="Reassure the customer with accurate receipt details and optional invoice access",
                recommended_tone="Professional",
                layout_pattern="information_summary",
                requires_cta=not explicit_no_cta,
                cta_purpose="View Receipt / Invoice",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=["[Transaction / Invoice ID]", "[Amount Paid]", "[Payment Date]", "[Payment Method]", "[Plan / Item]"],
                required_sections=["Centered Confirmation Heading", "Confirmation Message", "Transaction Summary Card", "Receipt Action Button"],
                optional_sections=["Billing support contact"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "concise",
        )

    if re.search(
        r"\b(event registration confirmation|registration confirmed|registration confirmation|you'?re registered|ticket confirmation|seat confirmed|booking confirmation|rsvp confirmed)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="transactional",
                sub_intent="event_registration_confirmation",
                purpose="Confirm the recipient's event registration and provide attendance logistics",
                target_audience="Registered event attendee",
                objective="Confirm booking status, summarize date/time/location/join link, and offer calendar/ticket access",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="information_summary",
                requires_cta=not explicit_no_cta,
                cta_purpose="Add to Calendar / View Event Details",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=["[Event Name]", "[Date & Time]", "[Location / Join Link]", "[Confirmation / Ticket ID]"],
                required_sections=["Confirmation Heading", "Confirmation Note", "Event Logistics Summary Box", "Calendar / Access CTA"],
                optional_sections=["What to prepare before joining"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    # 3. EVENT & MEETING INVITATIONS (Distinguish Business Meeting vs. Public Webinar/Event!)
    if re.search(
        r"\b(meeting invitation|meeting invite|calendar invite|team sync|project kickoff|client call|1:1 meeting|board meeting|schedule a meeting|zoom meeting|google meet|call invitation)\b|\binvit\w*\b.*\bmeeting\b|\bmeeting\b.*\binvit\w*\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="event_invitation",
                sub_intent="meeting_invitation",
                purpose="Invite recipient(s) to a scheduled business or team meeting with clear logistics",
                target_audience="Colleague, client, or stakeholder",
                objective="Share meeting agenda, date, time, location/link, and confirm attendance",
                recommended_tone="Professional",
                layout_pattern="professional_document",
                requires_cta=not explicit_no_cta,
                cta_purpose="Confirm Attendance / Join Meeting",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=["[Meeting Topic]", "[Date & Time / Timezone]", "[Location / Meeting Link]", "[Agenda Items]"],
                required_sections=["Invitation Heading", "Context & Introduction", "Meeting Information & Agenda Box", "Confirmation Instructions", "Sender Signature"],
                optional_sections=["Pre-meeting reading or preparation notes"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    if re.search(
        r"\b(webinar|workshop|conference|summit|live session|live event|masterclass|seminar|event invitation|rsvp|virtual event|keynote|launch event|gala|reception|networking event)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="event_invitation",
                sub_intent="public_event_invitation",
                purpose="Invite recipients to register for an upcoming webinar, workshop, gala, or live event",
                target_audience="Prospective attendees",
                objective="Highlight event value, key takeaways/agenda, logistics, and drive registrations",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="centered",
                requires_cta=not explicit_no_cta,
                cta_purpose="Reserve Your Seat",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=True,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=["[Event Date & Time]", "[Speaker / Host Name]", "[Location / Registration Link]"],
                required_sections=["Event Hero Banner", "Engaging Invitation Intro", "Event Logistics Card", "Agenda / Highlights", "RSVP CTA"],
                optional_sections=["2-column key takeaways or agenda"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    # 4. CUSTOMER SUPPORT & NOTIFICATIONS
    if re.search(
        r"\b(support ticket|issue resolved|help desk|customer support|troubleshooting|apology|service disruption|outage|ticket #|case #|follow up on your issue)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="customer_support",
                sub_intent="support_response",
                purpose="Assist a customer with a support request, resolution, or service apology",
                target_audience="Customer needing support",
                objective="Acknowledge the issue clearly, explain next steps or resolution, and offer direct help",
                recommended_tone="Professional",
                layout_pattern="single_column",
                requires_cta=explicit_cta and not explicit_no_cta,
                cta_purpose="View Ticket / Contact Support" if explicit_cta else "",
                allows_promotion=False,
                allows_product_showcase=False,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box="ticket" in lower or "outage" in lower,
                details_box_style="callout" if ("ticket" in lower or "outage" in lower) else "none",
                expected_placeholders=["[Ticket ID]", "[Resolution / Next Step]", "[Support Team Name]"],
                required_sections=["Clear Title", "Empathetic Resolution Update", "Ticket Summary (if relevant)", "Support Signature"],
                is_explicit_promo_request=False,
                is_explicit_product_request=False,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    if re.search(
        r"\b(maintenance notice|scheduled maintenance|policy update|terms of service|privacy policy|account notification|reminder|expiring soon|system alert|status update|downtime)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="notification",
                sub_intent="system_notification",
                purpose="Notify users of an important operational, account, or policy update",
                target_audience="Existing users or subscribers",
                objective="Deliver essential facts clearly and highlight any action required",
                recommended_tone="Professional",
                layout_pattern="minimal_transactional",
                requires_cta=("action" in lower or "update" in lower or explicit_cta) and not explicit_no_cta,
                cta_purpose="Review Details",
                allows_promotion=False,
                allows_product_showcase=False,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=["[Effective Date / Window]", "[Impact Summary]"],
                required_sections=["Notice Heading", "Clear Explanation", "Impact Summary Box"],
                is_explicit_promo_request=False,
                is_explicit_product_request=False,
                confidence="high",
            ),
            lower,
            requested_tone,
            "concise",
        )

    # 5. PROFESSIONAL COMMUNICATION
    if re.search(
        r"\b(follow[- ]?up email|proposal|partnership|formal letter|executive update|founder note|thank you note|internal announcement|memo|introduction email|b2b outreach|resignation|onboarding instructions)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="professional_communication",
                sub_intent="professional_letter",
                purpose="Send clear, direct professional communication to a colleague, client, or partner",
                target_audience="Business contact, client, or team member",
                objective="Communicate clearly with personal accountability and zero marketing clutter",
                recommended_tone="Professional",
                layout_pattern="professional_document",
                requires_cta=explicit_cta and not explicit_no_cta,
                cta_purpose="Reply / View Details" if explicit_cta else "",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=False,
                allows_hero_banner=False,
                include_signature=True,
                include_details_box=False,
                details_box_style="none",
                expected_placeholders=["[Sender Name]", "[Title / Role]"],
                required_sections=["Direct Title", "Personal Greeting & Context", "Core Message", "Sender Signature"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    # 6. EDUCATIONAL
    if re.search(
        r"\b(course|lesson|tutorial|how[- ]to guide|training module|syllabus|study guide|educational|tips & tricks|playbook|learning series|onboarding guide)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="educational",
                sub_intent="educational_content",
                purpose="Teach subscribers actionable knowledge, steps, or best practices",
                target_audience="Learners or subscribers",
                objective="Deliver clear structured takeaways and guide readers to the next resource",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="two_column",
                requires_cta=not explicit_no_cta,
                cta_purpose="Read the Full Guide",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=True,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                expected_placeholders=[],
                required_sections=["Educational Headline", "Intro & Learning Objective", "Structured Key Takeaways", "Actionable Next Step CTA"],
                optional_sections=["2-column key concepts or tips"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    # 7. NEWSLETTER
    if re.search(
        r"\b(newsletter|weekly digest|monthly digest|roundup|editorial|curated picks|community update|journal|reading list|issue #)\b",
        lower,
    ):
        is_multi = bool(re.search(r"\b(multiple|sections?|stories|picks|roundup|digest)\b", lower))
        return _finalize_plan(
            EmailIntentPlan(
                category="newsletter",
                sub_intent="newsletter_digest",
                purpose="Share a curated digest of updates, stories, or highlights with subscribers",
                target_audience="Subscribed readers",
                objective="Engage readers with structured editorial highlights and encourage clicks",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="two_column" if is_multi else "card_based",
                requires_cta=not explicit_no_cta,
                cta_purpose="Read More",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=True,
                allows_hero_banner=False,
                include_signature=False,
                include_details_box=False,
                details_box_style="none",
                required_sections=[
                    "Masthead & Issue Headline",
                    "Warm Editorial Intro",
                    "Featured Multi-Story Section",
                    "Deep-Dive Spotlight / Community Note",
                    "Reading CTA",
                ],
                optional_sections=["2-column curated stories", "Social links"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    # 8. PROMOTIONAL (Discount, Flash Sale, Coupon, Black Friday)
    if re.search(
        r"\b(discount|flash sale|weekend sale|holiday sale|black friday|cyber monday|% off|percent off|coupon|promo code|clearance|limited[- ]time deal|special deal|storewide sale|buy one get one|bogo|save \$?\d+)\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="promotional",
                sub_intent="discount_campaign",
                purpose="Promote a time-sensitive discount or special sales offer to drive purchases",
                target_audience="Customers and subscribers",
                objective="Grab attention with the offer value, highlight featured items/code, and drive immediate conversion",
                recommended_tone=requested_tone or "Urgent",
                layout_pattern="card_based",
                requires_cta=not explicit_no_cta,
                cta_purpose="Shop the Sale",
                allows_promotion=True,
                allows_product_showcase=True,
                allows_social=True,
                allows_hero_banner=True,
                include_signature=False,
                include_details_box=False,
                details_box_style="none",
                required_sections=["Bold Promo Hero & Code", "Offer Value & Urgency", "Featured Offer / Perks", "Primary Shop CTA"],
                optional_sections=["Coupon banner", "Featured product showcase", "2-column deal highlights"],
                is_explicit_promo_request=True,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "standard",
        )

    # 9. MARKETING — WELCOME EMAIL vs PRODUCT LAUNCH
    if re.search(
        r"\b(welcome email|welcome to|new subscriber|thanks for signing up|thank you for joining|getting started|onboarding email)\b",
        lower,
    ):
        vis = _detect_visual_preference(lower, requested_tone)
        wants_vibrant_hero = vis in ("colourful", "playful", "modern") or explicit_promo
        return _finalize_plan(
            EmailIntentPlan(
                category="marketing",
                sub_intent="welcome_email",
                purpose="Warmly welcome a new subscriber or user, introduce the platform, highlight key benefits, and guide first steps",
                target_audience="New subscriber or newly signed-up user",
                objective="Build immediate warmth and trust, explain value clearly, and inspire the first action",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="card_based" if wants_vibrant_hero else "two_column",
                requires_cta=not explicit_no_cta,
                cta_purpose="Get Started",
                allows_promotion=explicit_promo,
                allows_product_showcase=explicit_product,
                allows_social=True,
                allows_hero_banner=wants_vibrant_hero,
                include_signature=False,
                include_details_box=True,
                details_box_style="callout",
                required_sections=[
                    "Welcoming Hero / Headline",
                    "Personalized Greeting & Welcome Message",
                    "Platform Introduction & Key Benefits",
                    "Getting-Started Next Steps",
                    "Primary Getting-Started CTA",
                    "Friendly Closing Note",
                ],
                optional_sections=["2-column benefit highlights", "Social links"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=explicit_product,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    if re.search(
        r"\b(product launch|launch of|launching|new product|just launched|announcing|introducing|new arrival|new collection|new feature|feature release|now available|unveiling|early access)\b|\bannounce\w*\b.*\blaunch\b",
        lower,
    ):
        return _finalize_plan(
            EmailIntentPlan(
                category="marketing",
                sub_intent="product_launch",
                purpose="Announce a new product, collection, or feature release with compelling benefits",
                target_audience="Customers, prospects, or users",
                objective="Build excitement, showcase the product/feature benefits clearly, and drive launch clicks",
                recommended_tone=requested_tone or "Friendly",
                layout_pattern="card_based",
                requires_cta=not explicit_no_cta,
                cta_purpose="Explore the Launch",
                allows_promotion=explicit_promo,
                allows_product_showcase=True,
                allows_social=True,
                allows_hero_banner=True,
                include_signature=False,
                include_details_box=False,
                details_box_style="none",
                required_sections=[
                    "Launch Hero Announcement",
                    "Product Introduction & Story",
                    "Product Showcase Card",
                    "Key Features & Benefits",
                    "Primary Launch CTA",
                ],
                optional_sections=["Hero banner", "Product showcase card", "2-column feature/benefit highlights"],
                is_explicit_promo_request=explicit_promo,
                is_explicit_product_request=True,
                confidence="high",
            ),
            lower,
            requested_tone,
            "detailed",
        )

    # 10. FALLBACK (Ambiguous — medium/low confidence, safe non-promotional default!)
    return _finalize_plan(
        EmailIntentPlan(
            category="professional_communication",
            sub_intent="general_communication",
            purpose="Deliver a clear, relevant email addressing the user's request",
            target_audience="Intended email recipients",
            objective="Communicate the core message cleanly and prompt any appropriate next step",
            recommended_tone=requested_tone or "Friendly",
            layout_pattern="single_column",
            requires_cta=not explicit_no_cta,
            cta_purpose="Learn More",
            allows_promotion=explicit_promo,
            allows_product_showcase=explicit_product,
            allows_social=False,
            allows_hero_banner=False,
            include_signature=False,
            include_details_box=False,
            details_box_style="none",
            required_sections=["Clear Heading", "Opening Context", "Main Body", "Closing / Action"],
            is_explicit_promo_request=explicit_promo,
            is_explicit_product_request=explicit_product,
            confidence="low",
        ),
        lower,
        requested_tone,
        "standard",
    )


# ---------------------------------------------------------------------------
# Optional lightweight LLM Intent Fallback (only triggered on low confidence)
# ---------------------------------------------------------------------------


class _LLMIntentOutput(BaseModel):
    category: str = "professional_communication"
    purpose: str = ""
    target_audience: str = ""
    objective: str = ""
    requires_cta: bool = True
    cta_purpose: str = ""
    allows_promotion: bool = False
    allows_product_showcase: bool = False
    include_signature: bool = False
    include_details_box: bool = False


_VALID_CATEGORIES: frozenset[str] = frozenset(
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

_CATEGORY_TO_LAYOUT: dict[str, LayoutPattern] = {
    "marketing": "card_based",
    "promotional": "card_based",
    "transactional": "minimal_transactional",
    "recruitment": "professional_document",
    "professional_communication": "professional_document",
    "educational": "two_column",
    "event_invitation": "centered",
    "newsletter": "two_column",
    "notification": "minimal_transactional",
    "customer_support": "single_column",
}


async def analyze_email_intent(
    prompt: str,
    requested_tone: str = "Friendly",
    *,
    config: RuntimeAIConfig | None = None,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
    allow_llm_fallback: bool = True,
) -> EmailIntentPlan:
    """Hybrid Intent Analyzer: <1ms deterministic rules + lightweight LLM fallback if ambiguous."""
    plan = analyze_email_intent_rules(prompt, requested_tone=requested_tone)
    if plan.confidence != "low" or not allow_llm_fallback or config is None:
        return plan

    try:
        from app.core.config import settings

        if settings.ENVIRONMENT == "test":
            return plan

        effective_provider = (provider_override or config.provider).lower().strip()
        effective_model = (model_override or config.model_name).strip()
        model = build_pydantic_ai_model(
            config,
            api_key_override=api_key_override,
            provider_override=effective_provider,
            model_override=effective_model,
        )
        classifier: Agent[None, _LLMIntentOutput] = Agent(
            model=model,
            output_type=_LLMIntentOutput,
            instructions=(
                "Classify the user's email request into exactly ONE category: "
                "marketing, promotional, transactional, recruitment, professional_communication, "
                "educational, event_invitation, newsletter, notification, customer_support. "
                "Never mark employment/internship offers, job rejections, meetings, receipts, "
                "password resets, or support replies as promotional or marketing."
            ),
            model_settings=ModelSettings(temperature=0.0, max_tokens=250),
            retries=1,
        )
        res = await classifier.run(f"Email request: {prompt.strip()}")
        out = res.output
        cat = out.category.lower().strip()
        if cat not in _VALID_CATEGORIES:
            return plan

        is_non_promo = cat in NON_PROMOTIONAL_CATEGORIES
        return _finalize_plan(
            EmailIntentPlan(
                category=cat,  # type: ignore[arg-type]
                sub_intent=cat,
                purpose=(out.purpose or plan.purpose)[:200],
                target_audience=(out.target_audience or plan.target_audience)[:120],
                objective=(out.objective or plan.objective)[:200],
                recommended_tone=requested_tone or ("Professional" if is_non_promo else "Friendly"),
                layout_pattern=_CATEGORY_TO_LAYOUT.get(cat, "single_column"),
                requires_cta=bool(out.requires_cta) and not bool(_EXPLICIT_NO_CTA_RE.search(prompt.lower())),
                cta_purpose=(out.cta_purpose or "")[:80],
                allows_promotion=(bool(out.allows_promotion) and not is_non_promo) or plan.is_explicit_promo_request,
                allows_product_showcase=(bool(out.allows_product_showcase) and not is_non_promo)
                or plan.is_explicit_product_request,
                allows_social=cat in ("marketing", "promotional", "newsletter", "educational"),
                allows_hero_banner=cat in ("marketing", "promotional", "event_invitation"),
                include_signature=bool(out.include_signature) or cat in ("recruitment", "professional_communication", "customer_support"),
                include_details_box=bool(out.include_details_box) or cat in ("transactional", "event_invitation"),
                details_box_style="callout" if (out.include_details_box or cat in ("transactional", "event_invitation")) else "none",
                is_explicit_promo_request=plan.is_explicit_promo_request,
                is_explicit_product_request=plan.is_explicit_product_request,
                confidence="medium",
            ),
            prompt.lower(),
            requested_tone,
            "standard",
        )
    except Exception as exc:
        logger.debug("Ambiguous intent LLM fallback skipped: %s", exc.__class__.__name__)
        return plan
