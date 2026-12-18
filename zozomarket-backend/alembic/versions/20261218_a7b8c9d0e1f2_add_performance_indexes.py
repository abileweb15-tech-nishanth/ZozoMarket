"""Add composite performance indexes for messages, enrollments, and contacts.

Revision ID: a7b8c9d0e1f2
Revises: f6a7b8c9d0e1
Create Date: 2026-12-18 11:45:00.000000
"""

from alembic import op

revision = "a7b8c9d0e1f2"
down_revision = "f6a7b8c9d0e1"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index(
        "ix_email_messages_ws_auto_status",
        "email_messages",
        ["workspace_id", "automation_id", "status"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_email_messages_ws_created_at",
        "email_messages",
        ["workspace_id", "created_at"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_automation_enrollments_status_next_run",
        "automation_enrollments",
        ["status", "next_run_at"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_automation_enrollments_ws_auto_status",
        "automation_enrollments",
        ["workspace_id", "automation_id", "status"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_contacts_ws_status",
        "contacts",
        ["workspace_id", "status"],
        unique=False,
        if_not_exists=True,
    )
    op.create_index(
        "ix_contacts_ws_source",
        "contacts",
        ["workspace_id", "source"],
        unique=False,
        if_not_exists=True,
    )


def downgrade() -> None:
    op.drop_index("ix_contacts_ws_source", table_name="contacts", if_exists=True)
    op.drop_index("ix_contacts_ws_status", table_name="contacts", if_exists=True)
    op.drop_index(
        "ix_automation_enrollments_ws_auto_status",
        table_name="automation_enrollments",
        if_exists=True,
    )
    op.drop_index(
        "ix_automation_enrollments_status_next_run",
        table_name="automation_enrollments",
        if_exists=True,
    )
    op.drop_index("ix_email_messages_ws_created_at", table_name="email_messages", if_exists=True)
    op.drop_index(
        "ix_email_messages_ws_auto_status", table_name="email_messages", if_exists=True
    )
