"""Strictly read-only, workspace-scoped Pydantic AI tools for the Platform Assistant."""

from pydantic_ai import RunContext
from sqlalchemy import func, select

from app.ai.agents.deps import AssistantDeps
from app.ai.knowledge.repository import search_knowledge
from app.core import database
from app.core.tenancy import workspace_scope
from app.models.account import Workspace
from app.models.automation import Automation
from app.models.campaign import Campaign
from app.models.contact import Contact, SubscriptionStatus, Tag
from app.models.segment import Segment


async def search_knowledge_base(ctx: RunContext[AssistantDeps], query: str) -> str:
    """Search ZozoMarket platform documentation and guides for accurate how-to answers."""
    ctx.deps.tool_calls.append("search_knowledge_base")
    async with database.SessionLocal() as db:
        hits = await search_knowledge(
            db,
            query,
            workspace_id=ctx.deps.workspace_id,
            config=ctx.deps.config,
            limit=4,
        )
    if not hits:
        return "No matching documentation sections found for that query."

    blocks: list[str] = []
    for hit in hits:
        ctx.deps.add_citation(hit.title, hit.citation_href, external=True)
        blocks.append(f"[{hit.title} — {hit.heading}]\n{hit.content}")
    return "\n\n---\n\n".join(blocks)


async def get_workspace_health(ctx: RunContext[AssistantDeps]) -> str:
    """Inspect the current workspace's sending profile, AWS SES readiness, and limits (no secrets)."""
    ctx.deps.tool_calls.append("get_workspace_health")
    ctx.deps.add_action("Open Workspace Settings", "/settings")
    async with database.SessionLocal() as db:
        ws = await db.get(Workspace, ctx.deps.workspace_id)
        if ws is None:
            return "Workspace record not found."
        aws_configured = bool(ws.aws_access_key_id and ws.aws_secret_access_key)
        return (
            f"Workspace: {ws.name}\n"
            f"- Suspended: {ws.is_suspended}\n"
            f"- From Name / Email: {ws.from_name or '(unset)'} <{ws.from_email or '(unset)'}>\n"
            f"- Reply-To: {ws.reply_to or '(unset)'}\n"
            f"- Timezone: {ws.timezone}\n"
            f"- Daily Send Limit: {ws.daily_send_limit if ws.daily_send_limit is not None else 'Platform default'}\n"
            f"- AWS Credentials Configured: {aws_configured}\n"
            f"- AWS Region: {ws.aws_region}\n"
            f"- SES Configuration Set: {ws.ses_configuration_set or '(unset)'}\n"
            f"- SQS Tracking Queue Configured: {bool(ws.sqs_queue_url)}\n"
            f"- S3 Media Bucket Configured: {bool(ws.s3_bucket_name)}"
        )


async def get_recent_campaigns(ctx: RunContext[AssistantDeps], limit: int = 5) -> str:
    """List recent email campaigns in this workspace including status, rates, and failure reasons."""
    ctx.deps.tool_calls.append("get_recent_campaigns")
    ctx.deps.add_action("Go to Email Campaigns", "/email/campaigns")
    capped = max(1, min(limit, 10))
    with workspace_scope(ctx.deps.workspace_id):
        async with database.SessionLocal() as db:
            rows = (
                await db.execute(
                    select(Campaign)
                    .where(Campaign.workspace_id == ctx.deps.workspace_id)
                    .order_by(Campaign.updated_at.desc())
                    .limit(capped)
                )
            ).scalars().all()
    if not rows:
        return "This workspace has no email campaigns yet."

    lines = []
    for c in rows:
        parts = [
            f"- {c.name} | Status: {c.status.value} | Audience: {c.audience}",
            f"Recipients: {c.recipients}, Sent: {c.sent_count}, Delivered: {c.delivered_count}",
        ]
        if c.open_rate is not None:
            parts.append(f"Open: {c.open_rate}%, Click: {c.click_rate or 0}%")
        if c.failure_reason:
            parts.append(f"Failure reason: {c.failure_reason}")
        if c.scheduled_at:
            parts.append(f"Scheduled: {c.scheduled_at.isoformat()}")
        lines.append(" | ".join(parts))
    return "\n".join(lines)


async def get_audience_summary(ctx: RunContext[AssistantDeps]) -> str:
    """Summarize total contacts, subscription statuses, tags, and segments in this workspace."""
    ctx.deps.tool_calls.append("get_audience_summary")
    ctx.deps.add_action("View Contacts", "/contacts")
    with workspace_scope(ctx.deps.workspace_id):
        async with database.SessionLocal() as db:
            total = (
                await db.execute(
                    select(func.count(Contact.id)).where(Contact.workspace_id == ctx.deps.workspace_id)
                )
            ).scalar_one()
            subscribed = (
                await db.execute(
                    select(func.count(Contact.id)).where(
                        Contact.workspace_id == ctx.deps.workspace_id,
                        Contact.status == SubscriptionStatus.SUBSCRIBED,
                    )
                )
            ).scalar_one()
            tags_count = (
                await db.execute(
                    select(func.count(Tag.id)).where(Tag.workspace_id == ctx.deps.workspace_id)
                )
            ).scalar_one()
            segments_count = (
                await db.execute(
                    select(func.count(Segment.id)).where(Segment.workspace_id == ctx.deps.workspace_id)
                )
            ).scalar_one()
    return (
        f"Audience Summary for {ctx.deps.workspace_name}:\n"
        f"- Total Contacts: {total}\n"
        f"- Subscribed Contacts: {subscribed}\n"
        f"- Tags: {tags_count}\n"
        f"- Dynamic Segments: {segments_count}"
    )


async def get_automations_summary(ctx: RunContext[AssistantDeps]) -> str:
    """Summarize email automations (active, paused, draft) in this workspace."""
    ctx.deps.tool_calls.append("get_automations_summary")
    ctx.deps.add_action("Open Email Automations", "/email/automations")
    with workspace_scope(ctx.deps.workspace_id):
        async with database.SessionLocal() as db:
            rows = (
                await db.execute(
                    select(Automation)
                    .where(Automation.workspace_id == ctx.deps.workspace_id)
                    .order_by(Automation.updated_at.desc())
                    .limit(8)
                )
            ).scalars().all()
    if not rows:
        return "No email automations have been created in this workspace yet."
    return "\n".join(
        f"- {a.name} | Status: {a.status.value} | Trigger: {a.trigger_type.value}" for a in rows
    )
