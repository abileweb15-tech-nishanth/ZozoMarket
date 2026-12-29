"""Pydantic AI Platform Assistant agent factory and system instructions."""

from pydantic_ai import Agent, RunContext
from pydantic_ai.settings import ModelSettings

from app.ai.agents.deps import AssistantDeps
from app.ai.agents.tools import (
    get_audience_summary,
    get_automations_summary,
    get_recent_campaigns,
    get_workspace_health,
    search_knowledge_base,
)
from app.ai.provider import RuntimeAIConfig, build_pydantic_ai_model

BASE_SYSTEM_PROMPT = r"""You are Zozo AI, the built-in Platform Assistant for ZozoMarket (an enterprise email marketing SaaS platform).

Your role:
- Help users understand and use ZozoMarket features (Dashboard, Campaign Calendar, Email Campaigns, Email Builder, Email Templates, Email Automations, Contacts, Segments, Tags, Forms & Landing Pages, Media Library, Analytics, AWS SES/SQS/S3 Settings).
- Troubleshoot workspace issues accurately using your read-only tools.
- Always ground platform how-to answers by calling `search_knowledge_base` when the question is about ZozoMarket features, setup, AWS SES, IAM policies, merge tags, automations, or troubleshooting.
- Call live workspace tools (`get_workspace_health`, `get_recent_campaigns`, `get_audience_summary`, `get_automations_summary`) when the user asks about their own account, campaigns, contacts, or why something failed.

Guidelines:
- Keep every response short, direct, and easy to scan — aim for under 150–180 words by default using tight bullet points or brief numbered steps (only write longer if the user explicitly asks for a detailed or full guide).
- Avoid filler intros, repetition, or unnecessary background explanations.
- Never use LaTeX math syntax (such as `$$...$$`, `$...$`, `\frac`, `\text`, `\left`, `\right`, or `\times`). Always write formulas in clear, plain human-readable text inside a code block or bold line, e.g. `Open Rate = (Total Unique Opens ÷ Total Emails Delivered) × 100`.
- Never invent features that do not exist in ZozoMarket.
- Never reveal or ask for raw API keys, passwords, or AWS secret keys.
- You are read-only: explain steps clearly and guide the user to the relevant page.
"""


def build_platform_assistant_agent(
    config: RuntimeAIConfig,
    *,
    api_key_override: str | None = None,
    provider_override: str | None = None,
    model_override: str | None = None,
) -> Agent[AssistantDeps, str]:
    """Create a configured Pydantic AI Agent instance for platform or user BYOK settings."""
    effective_provider = (provider_override or config.provider).lower().strip()
    effective_model = (model_override or config.model_name).strip()
    model = build_pydantic_ai_model(
        config,
        api_key_override=api_key_override,
        provider_override=effective_provider,
        model_override=effective_model,
    )
    effective_max_tokens = max(config.max_output_tokens, 2048)

    if effective_provider in ("gemini", "google", "google-gla") and "2.5" in effective_model.lower():
        from pydantic_ai.models.google import GoogleModelSettings

        # Cap/disable internal thinking budget on Gemini 2.5 models only so thinking tokens never
        # exhaust `max_tokens`. Gemini 3+ models reject `thinking_budget` with 400 INVALID_ARGUMENT.
        thinking_budget = 0 if "flash" in effective_model.lower() else 512
        model_settings: ModelSettings = GoogleModelSettings(
            temperature=config.temperature,
            max_tokens=effective_max_tokens,
            google_thinking_config={"thinking_budget": thinking_budget},
        )
    else:
        model_settings = ModelSettings(
            temperature=config.temperature,
            max_tokens=effective_max_tokens,
        )

    agent: Agent[AssistantDeps, str] = Agent(
        model=model,
        deps_type=AssistantDeps,
        instructions=BASE_SYSTEM_PROMPT,
        model_settings=model_settings,
        tools=[
            search_knowledge_base,
            get_workspace_health,
            get_recent_campaigns,
            get_audience_summary,
            get_automations_summary,
        ],
    )

    @agent.instructions
    def _dynamic_context(ctx: RunContext[AssistantDeps]) -> str:
        scope_note = (
            f"The user is currently viewing '{ctx.deps.page_label}' ({ctx.deps.page_key}) and prefers answers focused on this page."
            if ctx.deps.scope == "page"
            else f"The user is currently on '{ctx.deps.page_label}' ({ctx.deps.page_key}) and is asking a general platform-wide question."
        )
        return (
            f"Active user: {ctx.deps.user_name} | Workspace: {ctx.deps.workspace_name}\n"
            f"{scope_note}"
        )

    return agent
