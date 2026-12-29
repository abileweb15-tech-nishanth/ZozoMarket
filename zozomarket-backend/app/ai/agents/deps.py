"""Typed RunContext dependencies injected into Pydantic AI agents."""

from dataclasses import dataclass, field
from typing import Any, Literal

from app.ai.provider import RuntimeAIConfig


@dataclass
class AssistantDeps:
    workspace_id: str
    user_id: str
    user_name: str
    workspace_name: str
    page_key: str
    page_label: str
    scope: Literal["page", "platform"]
    config: RuntimeAIConfig
    collected_citations: list[dict[str, Any]] = field(default_factory=list)
    collected_actions: list[dict[str, str]] = field(default_factory=list)
    tool_calls: list[str] = field(default_factory=list)

    def add_citation(self, label: str, href: str, *, external: bool = True) -> None:
        if any(c.get("href") == href for c in self.collected_citations):
            return
        self.collected_citations.append({"label": label, "href": href, "external": external})

    def add_action(self, label: str, href: str) -> None:
        if any(a.get("href") == href for a in self.collected_actions):
            return
        self.collected_actions.append({"label": label, "href": href})
