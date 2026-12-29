from fastapi import APIRouter, Depends

from app.api.deps import require_user
from app.api.v1.endpoints import (
    admin,
    admin_ai,
    ai,
    analytics,
    auth,
    automations,
    calendar,
    campaigns,
    contacts,
    dashboard,
    forms,
    media,
    segments,
    tags,
    templates,
    tracking,
    workspace,
)

# Authenticated management API (used by the ZozoMarket dashboard).
private_router = APIRouter(dependencies=[Depends(require_user)])
for module in (
    dashboard,
    campaigns,
    contacts,
    segments,
    tags,
    calendar,
    templates,
    forms,
    media,
    analytics,
    automations,
    workspace,
    ai,
):
    private_router.include_router(module.router)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(admin.router)
api_router.include_router(admin_ai.router)
api_router.include_router(private_router)
# Public endpoints: embedded forms, email tracking links, provider webhooks (own auth).
api_router.include_router(forms.public_router)
api_router.include_router(tracking.router)
api_router.include_router(tracking.webhook_router)
