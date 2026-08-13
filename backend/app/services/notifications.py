"""Notification service — outbound seat-availability alerts, plus the
contact-form emails (owner notification + sender receipt) at the end of the
file, which reuse the same renderer/transport split.

Supports email (Resend), SMS (Twilio), and browser Web Push (pywebpush).

All three vendor SDKs are synchronous, so async callers (the Celery polling
task, FastAPI request handlers) should invoke the ``send_*`` functions via
``asyncio.to_thread`` to keep the event loop unblocked during network I/O.

Design notes
------------
- Each channel has a pure renderer (``build_seat_available_email`` /
  ``build_seat_available_sms`` / ``build_seat_available_push``) and a
  separate transport. The split keeps message content unit-testable
  without a network or API key.
- When the relevant API key / VAPID keys aren't configured, the ``send_*``
  function logs the message it *would* have sent and returns ``False``.
  That keeps the full pipeline exercised end-to-end during local
  development without forcing every contributor to wire up vendors on day
  one.
- Movie / theater / showtime metadata is currently always NULL on the
  ``showtimes`` row (see docs/context.md). Every field is rendered through
  a NULL-safe fallback so messages still look reasonable in the meantime.
"""

from __future__ import annotations

import json
import uuid
from dataclasses import dataclass
from datetime import datetime
from html import escape

import structlog

from app.config import settings

log = structlog.get_logger()


# Public Cineplex ticketing URL — what users actually click in the email.
# Same shape we already accept in services/cineplex.py:parse_cineplex_url().
CINEPLEX_BOOKING_URL = (
    "https://www.cineplex.com/ticketing/preview"
    "?theatreId={theatre_id}&showtimeId={showtime_id}"
)


@dataclass(frozen=True)
class RenderedEmail:
    """A fully-rendered email ready to hand to a transport (Resend/SMTP/etc.)."""

    subject: str
    text_body: str
    html_body: str


# ---------------------------------------------------------------------------
# Pure rendering — no I/O, easy to unit-test.
# ---------------------------------------------------------------------------


def _format_showtime(showtime_at: datetime | None) -> str:
    """Human-readable showtime string with a NULL-safe fallback.

    The value passed in must be a **naive theatre-local wall clock** — either
    the user's own ``watches.showtime_at`` or the resolved
    ``showtimes.showtime_local``. There is deliberately no timezone conversion
    here: an 11:00 AM Vancouver screening should read "11:00 AM" for every
    recipient, and the caller already holds the right column for that (see the
    note at the ``_NotifyJob`` construction in ``tasks/poll_seats.py``).

    Passing the aware-UTC ``showtimes.showtime_at`` would render UTC and is the
    bug this contract exists to prevent.
    """
    if showtime_at is None:
        return "Showtime"
    return showtime_at.strftime("%A, %b %d at %I:%M %p")


def describe_block(labels: list[str]) -> str:
    """Name a run of adjacent seats compactly: ``"G4-G7"`` for four, ``"G4"`` for one.

    Endpoints only, because that is how people read a block of seats — "G4 through
    G7", not four separate labels. Falls back to listing when there are exactly
    two (``"G4, G5"``), where a dash would imply a range longer than it is.
    """
    if not labels:
        return ""
    if len(labels) <= 2:
        return ", ".join(labels)
    return f"{labels[0]}–{labels[-1]}"


def _blocks_phrase(seat_blocks: list[list[str]]) -> str:
    """"4 seats together (G4-G7)", or "4 together (G4-G7) and 2 together (J1, J2)"."""
    parts = [
        f"{len(block)} together ({describe_block(block)})"
        for block in seat_blocks
        if block
    ]
    if not parts:
        return ""
    if len(parts) == 1:
        return parts[0]
    return ", ".join(parts[:-1]) + f" and {parts[-1]}"


def build_seat_available_email(
    *,
    movie_name: str | None,
    theater_name: str | None,
    showtime_at: datetime | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> RenderedEmail:
    """Render the subject, plaintext body, and HTML body for a seat alert.

    ``seat_labels`` may contain one or more labels — the copy adapts
    automatically for singular vs. plural.

    ``seat_blocks`` is set only for a watch with an adjacent-seat threshold, and
    carries the grouping the flat ``seat_labels`` list cannot express. When
    present the copy leads with the fact the user actually asked to be told —
    *how many seats are together* — because "G4, G5, G6, G7 are available" reads
    identically whether those four are in a row or scattered across the room, and
    the difference is the entire reason they set a threshold.
    """
    if not seat_labels:
        raise ValueError("seat_labels must contain at least one entry")

    movie = movie_name or "Your watched showtime"
    theater = theater_name or ""
    when = _format_showtime(showtime_at)
    book_url = CINEPLEX_BOOKING_URL.format(theatre_id=theatre_id, showtime_id=showtime_id)
    seats_str = ", ".join(seat_labels)
    plural = "seats are" if len(seat_labels) > 1 else "seat is"
    blocks_phrase = _blocks_phrase(seat_blocks) if seat_blocks else ""

    if blocks_phrase:
        subject = f"{movie} — {blocks_phrase} now available"
        lede = f"Seats just opened side by side for {movie} — {blocks_phrase}:"
    else:
        subject = f"{movie} — {seats_str} now available"
        lede = f"Good news — the following {plural} now available for {movie}:"

    text_lines = [
        lede,
        "",
        f"  {seats_str}",
        "",
    ]
    if theater:
        text_lines.append(theater)
    text_lines.extend([when, "", f"Book now: {book_url}", ""])
    text_body = "\n".join(text_lines)

    seat_chips = "".join(
        f'<span style="display:inline-block;padding:6px 12px;margin:4px 4px 4px 0;'
        f'background:#0e7c3a;color:#ffffff;border-radius:4px;font-weight:600;'
        f'font-family:Menlo,Consolas,monospace;">{escape(label)}</span>'
        for label in seat_labels
    )
    theater_html = (
        f'<p style="margin:0 0 4px 0;color:#555555;">{escape(theater)}</p>' if theater else ""
    )
    seats_heading = (
        f"{escape(blocks_phrase)} — now available:"
        if blocks_phrase
        else f"The following {plural} now available:"
    )
    html_body = f"""<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;background:#f6f7f9;margin:0;padding:24px;">
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;">
    <tr><td style="padding:24px;">
      <h2 style="margin:0 0 8px 0;color:#111111;font-size:20px;">{escape(movie)}</h2>
      {theater_html}
      <p style="margin:0 0 16px 0;color:#555555;">{escape(when)}</p>
      <p style="margin:0 0 8px 0;color:#111111;font-size:16px;">
        {seats_heading}
      </p>
      <p style="margin:0 0 20px 0;">{seat_chips}</p>
      <p style="margin:0;">
        <a href="{escape(book_url)}" style="display:inline-block;padding:12px 20px;background:#d62828;color:#ffffff;text-decoration:none;border-radius:4px;font-weight:600;">
          Book on Cineplex
        </a>
      </p>
      <p style="margin:24px 0 0 0;color:#888888;font-size:12px;">
        You're receiving this because you set up a seat watch on Cineplex Watcher.
      </p>
    </td></tr>
  </table>
</body>
</html>
"""
    return RenderedEmail(subject=subject, text_body=text_body, html_body=html_body)


# ---------------------------------------------------------------------------
# Transport — Resend (synchronous). Wrap calls in asyncio.to_thread.
# ---------------------------------------------------------------------------


def send_seat_available_email(
    *,
    to_email: str,
    movie_name: str | None,
    theater_name: str | None,
    showtime_at: datetime | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> bool:
    """Send a seat-available email via Resend.

    Returns ``True`` on a successful API call, ``False`` if the send was
    skipped (no API key configured) or failed (logged for diagnosis).

    Synchronous on purpose — the Resend SDK is sync. Async callers should
    wrap this in ``asyncio.to_thread``.
    """
    if not seat_labels:
        return False

    email = build_seat_available_email(
        movie_name=movie_name,
        theater_name=theater_name,
        showtime_at=showtime_at,
        seat_labels=seat_labels,
        theatre_id=theatre_id,
        showtime_id=showtime_id,
        seat_blocks=seat_blocks,
    )

    if not settings.resend_api_key:
        # Dev mode: surface the email in logs so the alert pipeline is
        # observable end-to-end without a real Resend key.
        log.info(
            "seat_email_skipped_no_api_key",
            to=to_email,
            subject=email.subject,
            seats=seat_labels,
        )
        return False

    try:
        import resend

        resend.api_key = settings.resend_api_key
        resend.Emails.send(
            {
                "from": settings.from_email,
                "to": [to_email],
                "subject": email.subject,
                "html": email.html_body,
                "text": email.text_body,
            }
        )
    except Exception:
        log.exception("seat_email_send_failed", to=to_email, subject=email.subject)
        return False

    log.info("seat_email_sent", to=to_email, seats=seat_labels)
    return True


# ---------------------------------------------------------------------------
# SMS rendering — pure, no I/O.
# ---------------------------------------------------------------------------


# Twilio bills per 160-character segment (GSM-7) so we keep the body tight.
# Multiple seats are listed inline; if there are too many we elide.
_SMS_MAX_SEATS_INLINE = 6


def build_seat_available_sms(
    *,
    movie_name: str | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> str:
    """Render the SMS body for a seat alert.

    Kept short on purpose — most carriers split anything over 160 chars
    into multiple billable segments. Theater name and full showtime are
    omitted so the message stays in one segment when possible.

    A block alert (``seat_blocks`` set) is *cheaper* to render than a plain one,
    not more expensive: "4 seats together (G4–G7)" is shorter than listing four
    labels and says strictly more, so the segment budget improves exactly where
    the alert covers the most seats.
    """
    if not seat_labels:
        raise ValueError("seat_labels must contain at least one entry")

    movie = movie_name or "Cineplex"
    book_url = CINEPLEX_BOOKING_URL.format(theatre_id=theatre_id, showtime_id=showtime_id)

    if seat_blocks:
        phrase = _blocks_phrase(seat_blocks)
        if phrase:
            return f"{movie} - {phrase} now available. Book: {book_url}"

    if len(seat_labels) == 1:
        seats_phrase = f"Seat {seat_labels[0]} is now available"
    elif len(seat_labels) <= _SMS_MAX_SEATS_INLINE:
        seats_phrase = f"Seats {', '.join(seat_labels)} are now available"
    else:
        head = ", ".join(seat_labels[:_SMS_MAX_SEATS_INLINE])
        extra = len(seat_labels) - _SMS_MAX_SEATS_INLINE
        seats_phrase = f"{len(seat_labels)} seats now available ({head}, +{extra} more)"

    return f"{movie} - {seats_phrase}. Book: {book_url}"


# ---------------------------------------------------------------------------
# SMS transport — Twilio (synchronous). Wrap calls in asyncio.to_thread.
# ---------------------------------------------------------------------------


def send_seat_available_sms(
    *,
    to_phone: str,
    movie_name: str | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> bool:
    """Send a seat-available SMS via Twilio.

    Returns ``True`` on a successful API call, ``False`` if the send was
    skipped (Twilio not configured / phone number empty) or failed.

    ``to_phone`` must already be in E.164 format (``+15551234567``). We
    don't normalise here — the user is responsible for storing it
    correctly when they opt in.
    """
    if not seat_labels:
        return False
    if not to_phone:
        return False

    body = build_seat_available_sms(
        movie_name=movie_name,
        seat_labels=seat_labels,
        theatre_id=theatre_id,
        showtime_id=showtime_id,
        seat_blocks=seat_blocks,
    )

    if not (
        settings.twilio_account_sid
        and settings.twilio_auth_token
        and settings.twilio_from_number
    ):
        # Dev mode — log so the alert pipeline is observable end-to-end
        # without a real Twilio account.
        log.info("seat_sms_skipped_no_twilio_config", to=to_phone, body=body)
        return False

    try:
        from twilio.rest import Client

        client = Client(settings.twilio_account_sid, settings.twilio_auth_token)
        client.messages.create(
            body=body,
            from_=settings.twilio_from_number,
            to=to_phone,
        )
    except Exception:
        log.exception("seat_sms_send_failed", to=to_phone)
        return False

    log.info("seat_sms_sent", to=to_phone, seats=seat_labels)
    return True


# ---------------------------------------------------------------------------
# Web Push rendering — pure, no I/O.
# ---------------------------------------------------------------------------


# Browser Push payloads are capped at ~4 KB by the spec.  We send a small
# JSON object the frontend service worker decodes; UX (icon, click handler,
# accessibility) is the service worker's responsibility, not the backend's.
def build_seat_available_push(
    *,
    movie_name: str | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> dict:
    """Render the Web Push payload as a JSON-serialisable dict.

    Shape consumed by the frontend service worker::

        {
            "title": str,
            "body":  str,
            "url":   str,             # where to open on click
            "seats": list[str],       # for richer UI if the SW wants it
            "blocks": list[list[str]] | None,  # adjacent-seat groups, if any
            "tag":   str,             # collapses repeats per showtime
        }

    ``blocks`` is additive — a service worker that ignores it renders exactly what
    it rendered before. It's included because the grouping is the whole point of a
    block alert and ``seats`` alone flattens it away.
    """
    if not seat_labels:
        raise ValueError("seat_labels must contain at least one entry")

    movie = movie_name or "Cineplex Watcher"
    book_url = CINEPLEX_BOOKING_URL.format(theatre_id=theatre_id, showtime_id=showtime_id)

    blocks_phrase = _blocks_phrase(seat_blocks) if seat_blocks else ""
    if blocks_phrase:
        body = f"{blocks_phrase} — tap to book."
    elif len(seat_labels) == 1:
        body = f"Seat {seat_labels[0]} is now available — tap to book."
    else:
        body = f"{len(seat_labels)} seats now available — tap to book."

    return {
        "title": movie,
        "body": body,
        "url": book_url,
        "seats": seat_labels,
        "blocks": seat_blocks,
        # Same `tag` collapses notifications about the same showtime so the
        # user doesn't accumulate a stack — the latest replaces older ones.
        "tag": f"cineplex-watcher-{theatre_id}-{showtime_id}",
    }


# ---------------------------------------------------------------------------
# Web Push transport — pywebpush (synchronous). Wrap calls in asyncio.to_thread.
# ---------------------------------------------------------------------------


def send_seat_available_push(
    *,
    subscription_info: dict | None,
    movie_name: str | None,
    seat_labels: list[str],
    theatre_id: int,
    showtime_id: int,
    seat_blocks: list[list[str]] | None = None,
) -> bool:
    """Send a Web Push notification via pywebpush.

    Returns ``True`` on a successful push, ``False`` if the send was
    skipped (no subscription / VAPID not configured) or failed.

    ``subscription_info`` is the raw ``PushSubscription`` JSON the browser
    handed to the frontend, stored in ``users.push_subscription``.

    HTTP 404 / 410 from the push service means the subscription has been
    revoked or expired — we log it as ``seat_push_subscription_invalid``
    so a future cleanup task can null out the column. We don't clear it
    here because this function is intentionally side-effect-free relative
    to the DB.
    """
    if not seat_labels:
        return False
    if not subscription_info:
        return False

    payload = build_seat_available_push(
        movie_name=movie_name,
        seat_labels=seat_labels,
        theatre_id=theatre_id,
        showtime_id=showtime_id,
        seat_blocks=seat_blocks,
    )

    if not (settings.vapid_private_key and settings.vapid_claim_email):
        # Dev mode — log so the alert pipeline is observable end-to-end
        # without generating VAPID keys.
        log.info("seat_push_skipped_no_vapid_config", payload=payload)
        return False

    try:
        from pywebpush import WebPushException, webpush

        webpush(
            subscription_info=subscription_info,
            data=json.dumps(payload),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_claim_email},
        )
    except WebPushException as exc:
        status_code = getattr(getattr(exc, "response", None), "status_code", None)
        if status_code in (404, 410):
            # Subscription expired or unsubscribed — surface clearly so a
            # cleanup job can null the column on the next pass.
            log.warning(
                "seat_push_subscription_invalid",
                status_code=status_code,
                endpoint=subscription_info.get("endpoint"),
            )
        else:
            log.exception("seat_push_send_failed", status_code=status_code)
        return False
    except Exception:
        log.exception("seat_push_send_failed")
        return False

    log.info("seat_push_sent", seats=seat_labels)
    return True


# ---------------------------------------------------------------------------
# Contact form — owner notification + sender receipt
# ---------------------------------------------------------------------------


# Display copy for the topic slugs stored in ``contact_messages.topic``.
#
# THREE PLACES HOLD THIS VOCABULARY AND THEY MUST AGREE:
#   1. here — the human labels (subject lines, email bodies)
#   2. app/schemas/contact.py — the ``ContactTopic`` Literal, which is what
#      actually rejects an unknown slug with a 422
#   3. frontend/lib/contact.ts — CONTACT_TOPICS, the dropdown
# The keys below are the canonical set; labels are presentation and may be
# reworded freely without touching stored data or either of the other two.
CONTACT_TOPIC_LABELS: dict[str, str] = {
    "question": "Question",
    "feature": "Feature request",
    "bug": "Bug report",
    "feedback": "Feedback",
    "other": "Something else",
}


def _topic_label(topic: str) -> str:
    """Human label for a topic slug, tolerant of one we don't know.

    The schema layer rejects unknown slugs long before this runs, but a
    renderer that raises would turn a typo into a 500 on a form whose whole
    job is to let people tell us things. Fall back to the raw slug.
    """
    return CONTACT_TOPIC_LABELS.get(topic, topic or "Message")


def _single_line(value: str) -> str:
    """Collapse CR/LF so an attacker-controlled value can't shape a header.

    Resend takes JSON, not raw SMTP, so this is not an injection vector today
    — but a subject line is a header, the sender's address reaches it from an
    untrusted form, and a renderer should not depend on its caller having
    validated anything.
    """
    return " ".join(value.split())


def _html_block(text: str) -> str:
    """Escape a free-text block, then turn its newlines into ``<br>``.

    Order matters and is the whole point: escaping *after* inserting the tags
    would escape the tags themselves; inserting *before* escaping is how you
    ship an HTML-injection bug. Escape first, always.
    """
    return escape(text).replace("\r\n", "\n").replace("\r", "\n").replace("\n", "<br>")


def contact_recipient() -> str:
    """Where /contact submissions are emailed, or ``""`` if the feature is off.

    ``contact_to_email`` -> first entry of ``admin_emails`` -> off. The
    admin-list fallback exists because anyone who has configured admin access
    has already told us an inbox they read; making them repeat it in a second
    variable is a way to end up with the form quietly emailing nobody.
    """
    if settings.contact_to_email.strip():
        return settings.contact_to_email.strip()
    for candidate in settings.admin_emails.split(","):
        if candidate.strip():
            return candidate.strip()
    return ""


def build_contact_notification_email(
    *,
    sender_email: str,
    topic: str,
    message: str,
    user_agent: str | None = None,
    user_id: uuid.UUID | None = None,
) -> RenderedEmail:
    """Render the owner's copy of a contact-form submission.

    Unlike every other renderer in this module, **the inputs here are
    attacker-controlled**. Seat labels come from Cineplex; ``message`` is
    whatever a stranger typed into a public form and it lands in an HTML email
    body. Every interpolated value goes through ``html.escape``, and free-text
    blocks go through ``_html_block`` so escaping happens before newlines
    become ``<br>``.

    The subject leads with the topic so an inbox rule can sort on it.
    """
    label = _topic_label(topic)
    # Escaped for defence in depth, per the plan: nothing renders the subject
    # as HTML today, and the cost is that the rare address containing '&'
    # shows as '&amp;' in the inbox. That trade is deliberate — the subject
    # carries a value from an untrusted form and may well end up somewhere
    # HTML-shaped later.
    subject = escape(_single_line(f"[Cinewatch] {label} from {sender_email}"))

    text_lines = [
        f"Topic:  {label}",
        f"From:   {sender_email}",
    ]
    if user_id is not None:
        text_lines.append(f"User:   {user_id} (signed in)")
    else:
        text_lines.append("User:   (not signed in)")
    if user_agent:
        text_lines.append(f"Agent:  {user_agent}")
    text_lines.extend(["", "-" * 48, "", message, "", "-" * 48, ""])
    text_lines.append(f"Reply straight to this email — it goes to {sender_email}.")
    text_body = "\n".join(text_lines)

    meta_rows = [
        ("Topic", escape(label)),
        ("From", escape(sender_email)),
        (
            "User",
            f"{escape(str(user_id))} (signed in)" if user_id is not None else "(not signed in)",
        ),
    ]
    if user_agent:
        meta_rows.append(("Agent", escape(user_agent)))
    meta_html = "".join(
        f'<tr><td style="padding:2px 12px 2px 0;color:#888888;font-size:13px;'
        f'white-space:nowrap;">{name}</td>'
        f'<td style="padding:2px 0;color:#333333;font-size:13px;'
        f'word-break:break-word;">{value}</td></tr>'
        for name, value in meta_rows
    )

    html_body = f"""<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;background:#f6f7f9;margin:0;padding:24px;">
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;">
    <tr><td style="padding:24px;">
      <h2 style="margin:0 0 16px 0;color:#111111;font-size:20px;">{escape(label)}</h2>
      <table cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
        {meta_html}
      </table>
      <div style="padding:16px;background:#f6f7f9;border-radius:6px;color:#111111;font-size:15px;line-height:1.5;word-break:break-word;">
        {_html_block(message)}
      </div>
      <p style="margin:24px 0 0 0;color:#888888;font-size:12px;">
        Reply straight to this email — it goes to {escape(sender_email)}.
      </p>
    </td></tr>
  </table>
</body>
</html>
"""
    return RenderedEmail(subject=subject, text_body=text_body, html_body=html_body)


def build_contact_receipt_email(*, topic: str) -> RenderedEmail:
    """Render the short receipt sent back to whoever filled in the form.

    **It deliberately does not echo the message.** This mail goes to an
    arbitrary unauthenticated address, so echoing would turn the form into a
    channel for delivering attacker-written text to a stranger's inbox from a
    domain with good sending reputation. Stating the topic is enough to
    confirm the submission landed; the per-email rate limit bounds the rest.
    """
    label = _topic_label(topic)
    subject = escape(_single_line("We got your message — Cinewatch"))

    text_body = "\n".join(
        [
            "Thanks for getting in touch.",
            "",
            f"We've received your message ({label}) and it's in the inbox.",
            "If it needs a reply, it'll come to this address.",
            "",
            "— Cinewatch",
            "",
        ]
    )

    html_body = f"""<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;background:#f6f7f9;margin:0;padding:24px;">
  <table cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;">
    <tr><td style="padding:24px;">
      <h2 style="margin:0 0 8px 0;color:#111111;font-size:20px;">Thanks for getting in touch.</h2>
      <p style="margin:0 0 8px 0;color:#555555;">
        We've received your message ({escape(label)}) and it's in the inbox.
      </p>
      <p style="margin:0;color:#555555;">
        If it needs a reply, it'll come to this address.
      </p>
      <p style="margin:24px 0 0 0;color:#888888;font-size:12px;">
        You're receiving this because this address was entered on the contact
        form at cinewatch.ca. No action is needed.
      </p>
    </td></tr>
  </table>
</body>
</html>
"""
    return RenderedEmail(subject=subject, text_body=text_body, html_body=html_body)


def send_contact_notification_email(
    *,
    sender_email: str,
    topic: str,
    message: str,
    user_agent: str | None = None,
    user_id: uuid.UUID | None = None,
) -> bool:
    """Email a contact-form submission to the site owner via Resend.

    Returns ``True`` on a successful API call, ``False`` if the send was
    skipped (no recipient configured / no API key) or failed. **Never raises**
    — the caller's success contract is "the row was stored OR this returned
    True", and an exception here would take the whole submission down.

    ``reply_to`` is the detail that makes the feature usable day to day: the
    ``from`` address has to stay on the verified cinewatch.ca domain, so the
    submitter's address goes here instead and hitting Reply in the inbox
    reaches them directly.

    Synchronous on purpose — the Resend SDK is sync. Async callers must wrap
    this in ``asyncio.to_thread``.
    """
    to_email = contact_recipient()
    email = build_contact_notification_email(
        sender_email=sender_email,
        topic=topic,
        message=message,
        user_agent=user_agent,
        user_id=user_id,
    )

    if not to_email:
        # Feature off: nobody has said where these should go. The message is
        # still stored, so nothing is lost — log the mail we would have sent
        # so it's visible in dev without any config at all.
        log.info(
            "contact_email_skipped_no_recipient",
            sender=sender_email,
            topic=topic,
            subject=email.subject,
        )
        return False

    if not settings.resend_api_key:
        log.info(
            "contact_email_skipped_no_api_key",
            to=to_email,
            sender=sender_email,
            subject=email.subject,
        )
        return False

    try:
        import resend

        resend.api_key = settings.resend_api_key
        resend.Emails.send(
            {
                "from": settings.from_email,
                "to": [to_email],
                "reply_to": sender_email,
                "subject": email.subject,
                "html": email.html_body,
                "text": email.text_body,
            }
        )
    except Exception:
        log.exception("contact_email_send_failed", to=to_email, sender=sender_email)
        return False

    log.info("contact_email_sent", to=to_email, sender=sender_email, topic=topic)
    return True


def send_contact_receipt_email(*, to_email: str, topic: str) -> bool:
    """Send the short "we got it" receipt back to the submitter via Resend.

    Returns ``True`` on a successful API call, ``False`` if skipped (no API
    key / no address) or failed. Never raises — a failed receipt must not fail
    the submission, which has already been stored and forwarded.

    Deliberately independent of ``contact_recipient()``: whether the owner has
    configured an inbox has no bearing on whether the sender gets confirmation.
    """
    if not to_email:
        return False

    email = build_contact_receipt_email(topic=topic)

    if not settings.resend_api_key:
        log.info("contact_receipt_skipped_no_api_key", to=to_email, subject=email.subject)
        return False

    try:
        import resend

        resend.api_key = settings.resend_api_key
        resend.Emails.send(
            {
                "from": settings.from_email,
                "to": [to_email],
                "subject": email.subject,
                "html": email.html_body,
                "text": email.text_body,
            }
        )
    except Exception:
        log.exception("contact_receipt_send_failed", to=to_email)
        return False

    log.info("contact_receipt_sent", to=to_email, topic=topic)
    return True


# ---------------------------------------------------------------------------
# notify_via parsing
# ---------------------------------------------------------------------------


def _channels(notify_via: str | None) -> set[str]:
    """Parse the comma-separated ``users.notify_via`` column.

    Case-insensitive, whitespace-tolerant. Returns an empty set if the
    column is NULL / empty.
    """
    if not notify_via:
        return set()
    return {channel.strip().lower() for channel in notify_via.split(",") if channel.strip()}


def user_wants_email(notify_via: str | None) -> bool:
    """Return True if the user has opted in to email notifications.

    ``users.notify_via`` is a comma-separated list of channels
    (``'email'``, ``'sms'``, ``'push'``). The default at signup is
    ``'email'``.
    """
    return "email" in _channels(notify_via)


def user_wants_sms(notify_via: str | None) -> bool:
    """Return True if the user has opted in to SMS notifications.

    Caller is still responsible for checking that ``users.phone`` is
    populated — opting in without a phone number is a no-op.
    """
    return "sms" in _channels(notify_via)


def user_wants_push(notify_via: str | None) -> bool:
    """Return True if the user has opted in to browser push notifications.

    Caller is still responsible for checking that
    ``users.push_subscription`` is non-NULL — opting in without
    subscribing in the browser is a no-op.
    """
    return "push" in _channels(notify_via)
