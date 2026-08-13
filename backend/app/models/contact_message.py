import uuid

from sqlalchemy import Boolean, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, TimestampMixin, UUIDPrimaryKeyMixin


class ContactMessage(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """One submission of the /contact form.

    The message is emailed to the site owner *and* stored here. The email is
    the working channel (hit Reply and it reaches the sender, via Resend's
    ``reply_to``); this table is the durable copy — if a notification email is
    lost, misfiled, or Resend was down when it arrived, the message is still
    readable through the admin reader.

    Deliberately relationship-free and denormalized, matching ``Notification``:

    - ``user_id`` is ``ON DELETE SET NULL`` (not CASCADE) so a message outlives
      the account that sent it, and is NULL outright for the common
      signed-out submission. No ORM relationship is declared on ``User`` — the
      FK action is purely DB-level, which keeps every existing async delete
      path free of a new lazy-load cascade.
    - ``email`` is what the sender typed. It may differ from the account
      address (that is their choice — it is where the reply goes), so it is
      copied in rather than joined.
    """

    __tablename__ = "contact_messages"

    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    # The address to reply to — not necessarily the signed-in user's.
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    # Slug, not label: 'question' | 'feature' | 'bug' | 'feedback' | 'other'.
    # The display labels live in services/notifications.py:CONTACT_TOPIC_LABELS
    # so wording can change without touching stored data.
    topic: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    # Bug triage — "which browser?" is the first question on half of them.
    user_agent: Mapped[str | None] = mapped_column(String(500), nullable=True)
    # True = the notify-the-owner email was accepted by Resend. False means the
    # owner may never have seen this, so go read the table.
    email_sent: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
