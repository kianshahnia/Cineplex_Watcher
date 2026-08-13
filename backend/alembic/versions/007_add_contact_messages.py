"""add contact_messages table

Revision ID: 007
Revises: 006
Create Date: 2026-08-12

Durable storage for the /contact form. The message is emailed to the site
owner *and* written here, so a lost, misfiled or Resend-outage-dropped email
is still readable (see the admin read surface in the plan's Session 6).

Shaped after ``004_add_notifications_log.py`` — the same class of problem: a
record that must outlive the thing it references.

- ``user_id`` is ``ON DELETE SET NULL`` (not CASCADE): deleting an account must
  not erase the messages that account sent, and a message that arrives while
  signed out has no account at all. As with ``notifications`` there is
  deliberately **no ORM relationship** declared on ``User`` — the FK action is
  purely DB-level, so no async lazy-load hazard is introduced on any existing
  delete path.
- ``email`` is denormalized rather than joined: it is what the sender *typed*,
  which may legitimately differ from the account address, and it is the address
  the reply goes to.

Deliberately absent: a client-IP column (the rate limiter already holds IPs in
Redis under a TTL; a permanent IP log is real PII with no retention policy for
marginal benefit) and a ``handled_at`` column (nothing would ever write it, and
a permanently-NULL column makes "unhandled" a synonym for "total" — triage
happens in the inbox).
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "007"
down_revision: Union[str, None] = "006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "contact_messages",
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("email", sa.String(255), nullable=False),
        # The topic *slug* ('question' | 'feature' | 'bug' | 'feedback' |
        # 'other'), not the display label — labels are presentation and can be
        # reworded without a migration.
        sa.Column("topic", sa.String(32), nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        # Bug triage: "which browser?" is the first question on half of them.
        sa.Column("user_agent", sa.String(500), nullable=True),
        # Did the notify-the-owner email get accepted by Resend. False is the
        # number that says "go read this table" (see /admin/stats).
        sa.Column("email_sent", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
    )
    # The admin stats endpoint runs time-windowed counts ("received in the last
    # 7 days") against created_at, and the reader lists newest-first.
    op.create_index("idx_contact_messages_created", "contact_messages", ["created_at"])


def downgrade() -> None:
    op.drop_index("idx_contact_messages_created", table_name="contact_messages")
    op.drop_table("contact_messages")
