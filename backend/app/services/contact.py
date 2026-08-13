"""Contact-form submission — store the message, notify the owner, receipt the sender.

Orchestration lives here so ``routers/contact.py`` stays a pure HTTP layer, per
the house service/router split.

The ordering is the same send-then-persist shape as the seat-alert pipeline: the
row is committed first, the vendor calls happen outside that transaction, and a
second short transaction records the outcome. A Resend failure or a DB error on
that second step can therefore never roll back the stored message.
"""

from __future__ import annotations

import asyncio
import uuid
from dataclasses import dataclass

import structlog
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.contact_message import ContactMessage
from app.services.notifications import (
    send_contact_notification_email,
    send_contact_receipt_email,
)

log = structlog.get_logger()

# Mirrors contact_messages.user_agent VARCHAR(500). A User-Agent header has no
# length limit at the protocol level, so an over-long one would otherwise fail
# the INSERT and lose the message over a triage nicety.
USER_AGENT_MAX_LEN = 500


@dataclass(frozen=True)
class ContactSubmission:
    """Outcome of one submission. Every field is best-effort except :attr:`ok`."""

    stored: bool
    notified: bool
    receipted: bool
    message_id: uuid.UUID | None

    @property
    def ok(self) -> bool:
        """The submission succeeded if the row was written **or** the owner was emailed.

        Two independent channels, and either one alone means the message is not
        lost: the row is readable through the admin surface, and the email lands
        in the inbox that is actually watched. Only losing both is a failure
        worth telling the sender about — anything stricter would show an error
        to someone whose message did in fact get through.
        """
        return self.stored or self.notified


def parse_user_id(raw: str | None) -> uuid.UUID | None:
    """Coerce the ``sub`` claim from a session cookie into a UUID, or None.

    ``rate_limit.session_user_id`` hands back a string it has verified the
    signature of but not the shape of. A malformed one attaches no user rather
    than raising: the contact form works signed out, so "no user" is always a
    valid answer and never an error.
    """
    if not raw:
        return None
    try:
        return uuid.UUID(raw)
    except (ValueError, AttributeError, TypeError):
        return None


async def submit_contact_message(
    *,
    email: str,
    topic: str,
    message: str,
    user_agent: str | None = None,
    user_id: uuid.UUID | None = None,
    db: AsyncSession,
) -> ContactSubmission:
    """Store a contact message, email the owner, and receipt the sender.

    Never raises. Every failure is reported through the returned
    :class:`ContactSubmission` so the router can apply the success contract in
    one place.
    """
    row: ContactMessage | None = ContactMessage(
        user_id=user_id,
        email=email,
        topic=topic,
        message=message,
        user_agent=user_agent[:USER_AGENT_MAX_LEN] if user_agent else None,
        email_sent=False,
    )
    stored = False

    try:
        db.add(row)
        await db.commit()
        stored = True
    except SQLAlchemyError as exc:
        # The rollback is load-bearing beyond this function: FastAPI's get_db
        # yields one session for the whole request, and an errored session
        # fails every statement issued after it.
        await db.rollback()
        await log.aerror("contact_persist_failed", email=email, topic=topic, error=str(exc))
        row = None

    # Both vendor calls go through to_thread because the Resend SDK is
    # synchronous — calling it inline would block the event loop for the whole
    # round trip. (routers/auth.py's magic-link send gets this wrong; the
    # pattern to copy is services/notifications.py's callers, not that.)
    notified = await asyncio.to_thread(
        send_contact_notification_email,
        sender_email=email,
        topic=topic,
        message=message,
        user_agent=user_agent,
        user_id=user_id,
    )
    receipted = await asyncio.to_thread(
        send_contact_receipt_email,
        to_email=email,
        topic=topic,
    )

    # Second transaction, deliberately separate: this is bookkeeping, and a
    # failure here must not cost us the message.
    if row is not None and notified:
        try:
            row.email_sent = True
            await db.commit()
        except SQLAlchemyError as exc:
            await db.rollback()
            await log.aerror(
                "contact_email_flag_failed", contact_id=str(row.id), error=str(exc)
            )

    await log.ainfo(
        "contact_message_received",
        topic=topic,
        stored=stored,
        notified=notified,
        receipted=receipted,
        signed_in=user_id is not None,
    )

    return ContactSubmission(
        stored=stored,
        notified=notified,
        receipted=receipted,
        message_id=row.id if row is not None else None,
    )


@dataclass(frozen=True)
class ContactMessagePage:
    """One page of stored messages, plus the totals that put it in context."""

    total: int
    email_failed: int
    messages: list[ContactMessage]


async def list_contact_messages(
    db: AsyncSession, *, limit: int, unsent_only: bool = False
) -> ContactMessagePage:
    """Read stored contact messages, newest first.

    Strictly read-only — this is the fallback reader for when an email was
    lost, misfiled, or Resend was down when it arrived, so it changes nothing
    and marks nothing as handled (there is no ``handled_at``: triage happens in
    the inbox, and a column nothing writes makes "unhandled" a synonym for
    "total").

    ``total`` counts every row regardless of ``limit`` or ``unsent_only``, so a
    truncated page is visible as truncated rather than being mistaken for the
    whole table. Ordering is ``created_at`` desc then ``id``, which makes it
    total — two rows committed inside the same transaction share a timestamp,
    and an unstable sort would let a row shuffle between pages.
    """
    stmt = select(ContactMessage)
    if unsent_only:
        stmt = stmt.where(ContactMessage.email_sent.is_(False))
    stmt = stmt.order_by(
        ContactMessage.created_at.desc(), ContactMessage.id.desc()
    ).limit(limit)

    rows = list((await db.execute(stmt)).scalars().all())
    total = (await db.scalar(select(func.count()).select_from(ContactMessage))) or 0
    email_failed = (
        await db.scalar(
            select(func.count())
            .select_from(ContactMessage)
            .where(ContactMessage.email_sent.is_(False))
        )
    ) or 0

    return ContactMessagePage(total=total, email_failed=email_failed, messages=rows)
