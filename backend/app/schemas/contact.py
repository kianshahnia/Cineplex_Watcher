"""Schemas for the contact form (POST /contact) and its admin reader."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, field_validator

# Long enough for a detailed bug report, short enough that the body can't be
# used as a storage service. The column is TEXT, so this cap is a product
# decision rather than a schema constraint — retune freely, no migration.
MESSAGE_MAX_LEN = 4000

# THREE PLACES HOLD THIS VOCABULARY AND THEY MUST AGREE:
#   1. here — the only one that actually *rejects* an unknown slug (422)
#   2. app/services/notifications.py:CONTACT_TOPIC_LABELS — the display copy
#   3. frontend/lib/contact.ts:CONTACT_TOPICS — the dropdown
# A Literal rather than a plain str + validator: an unknown topic becomes a 422
# for free, and the accepted set shows up in the OpenAPI schema.
ContactTopic = Literal["question", "feature", "bug", "feedback", "other"]

# GET /admin/contact page size. The default is a screenful of triage; the cap
# bounds one response, since the message body is unbounded TEXT and a few
# thousand rows of it is not something to serialize by accident.
CONTACT_LIST_DEFAULT_LIMIT = 50
CONTACT_LIST_MAX_LIMIT = 200


def _clean_message(value: str) -> str:
    """Trim the body; a whitespace-only message is not a message.

    Runs *after* the ``max_length`` constraint (pydantic field validators
    default to "after" mode), so the cap applies to what was sent rather than
    to what is stored. That is the right way round — the limit exists to bound
    the request, not the row.
    """
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Message must not be blank.")
    return cleaned


class ContactRequest(BaseModel):
    """One submission of the contact form.

    Three real fields. The email *is* the identity — there is deliberately no
    Name field, because ``reply_to`` on the notification email means the owner
    never types an address to answer, and both existing forms on this site have
    exactly one field. Adding Name later is one field row and one column.
    """

    # max_length mirrors contact_messages.email VARCHAR(255). RFC 5321 caps an
    # address at 254 and email-validator enforces that, so this is belt and
    # braces against a DB-level failure on a value that got past the format
    # check.
    email: EmailStr = Field(max_length=255)
    topic: ContactTopic
    message: str = Field(min_length=1, max_length=MESSAGE_MAX_LEN)
    # Honeypot. A real browser never fills this in (it is visually hidden,
    # aria-hidden and tabIndex={-1}); a form-filling bot usually does.
    #
    # Deliberately UNCONSTRAINED — no max_length. A bot that gets a 422 learns
    # the field is validated and retries without it; the whole point is that a
    # tripped honeypot looks exactly like success. The value is never stored
    # and is truncated before it reaches a log line.
    website: str | None = None

    _clean_message = field_validator("message")(_clean_message)


# --- Admin reader ----------------------------------------------------------


class ContactMessageDetail(BaseModel):
    """One stored submission, as read back by an admin.

    The full body is included deliberately: this endpoint exists so a message
    is still readable when the notification email was lost, misfiled, or never
    accepted. A preview would defeat the only reason the row is kept.
    """

    id: uuid.UUID
    created_at: datetime
    email: str
    # The slug. Display labels live in services/notifications.py — a reader
    # that resolved them here would be a fourth place holding the vocabulary.
    topic: str
    message: str
    user_agent: str | None
    # False = the owner was never emailed about this one. These are the rows
    # this endpoint exists for.
    email_sent: bool
    # NULL for the common signed-out submission, and also for a submission
    # whose account has since been deleted (the FK is ON DELETE SET NULL).
    user_id: uuid.UUID | None

    model_config = {"from_attributes": True}


class ContactMessageList(BaseModel):
    """A page of messages plus the totals that say whether it is the whole set."""

    # Every row in the table, so a truncated page is obvious rather than
    # silently mistaken for "that's all of them".
    total: int
    # Rows where the notify email failed — the same figure /admin/stats
    # reports, repeated here so the reader is self-contained.
    email_failed: int
    messages: list[ContactMessageDetail]


class ContactMessagesResponse(BaseModel):
    """Standard ``{data, error}`` envelope for ``GET /admin/contact``."""

    data: ContactMessageList
    error: None = None
