"""Import every model so SQLAlchemy/Alembic see the full metadata."""

from app.models.account import User, Workspace
from app.models.admin import AdminAuditLog, PlatformSetting
from app.models.ai import (
    AIConversation,
    AIKnowledgeChunk,
    AIKnowledgeDocument,
    AIMessage,
    AISettings,
    AIUsageLog,
    UserAIConfig,
    WorkspaceAIMemory,
)
from app.models.automation import (
    Automation,
    AutomationEnrollment,
    AutomationStatus,
    AutomationStep,
    EnrollmentStatus,
    NodeKind,
    TriggerType,
)
from app.models.campaign import Campaign, CampaignStatus, CampaignType
from app.models.contact import Contact, SubscriptionStatus, Tag, contact_tags
from app.models.form import Form, FormKind, FormStatus, FormSubmissionRecord
from app.models.media import MediaAsset, MediaType
from app.models.message import EmailMessage, EmailStatDaily, MessageStatus
from app.models.segment import Segment
from app.models.template import EmailTemplate

__all__ = [
    "AIConversation",
    "AIKnowledgeChunk",
    "AIKnowledgeDocument",
    "AIMessage",
    "AISettings",
    "AIUsageLog",
    "AdminAuditLog",
    "Automation",
    "AutomationEnrollment",
    "AutomationStatus",
    "AutomationStep",
    "Campaign",
    "CampaignStatus",
    "CampaignType",
    "Contact",
    "EmailMessage",
    "EmailStatDaily",
    "EmailTemplate",
    "EnrollmentStatus",
    "Form",
    "FormKind",
    "FormStatus",
    "FormSubmissionRecord",
    "MediaAsset",
    "MediaType",
    "MessageStatus",
    "NodeKind",
    "PlatformSetting",
    "Segment",
    "SubscriptionStatus",
    "Tag",
    "TriggerType",
    "User",
    "UserAIConfig",
    "WorkspaceAIMemory",
    "Workspace",
    "contact_tags",
]
