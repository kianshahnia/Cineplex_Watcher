"""Contact router — the one way for a user to reach the site owner."""

import structlog
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.schemas.auth import ErrorResponse, MessageResponse
from app.schemas.contact import ContactRequest
from app.services.contact import parse_user_id, submit_contact_message
from app.services.rate_limit import (
    ContactRateLimited,
    enforce_contact_email_limit,
    ip_key,
    limiter,
    session_user_id,
)

log = structlog.get_logger()

router = APIRouter(prefix="/contact", tags=["contact"])

# One string, used for both a real success and a silently-swallowed honeypot
# trip. They must be indistinguishable to the client — see the honeypot branch.
_SUCCESS_MESSAGE = "Thanks for your message! We'll get back to you as soon as we can."

# Never log more than this much of the honeypot value: it is unvalidated and
# unbounded on purpose (a 422 would tell a bot the field is checked).
_HONEYPOT_LOG_CHARS = 120


@router.post(
    "",
    response_model=MessageResponse,
    responses={429: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
    summary="Send a message to the site owner",
)
# Per-IP: this endpoint is intentionally open to anyone (a user who can't sign
# in is precisely who needs it most), and every accepted call writes a row and
# sends two emails. 10/hour is generous for a household behind one NAT and
# tight enough to stop a script. The per-email cap below is the other axis.
@limiter.limit("10/hour", key_func=ip_key)
async def submit_contact(
    request: Request,
    body: ContactRequest,
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    """Accept a contact-form submission.

    Stores the message, emails the owner (with ``reply_to`` set to the sender),
    and sends the sender a short receipt. Returns 200 if **either** the row was
    written or the notify email was accepted — see
    :attr:`~app.services.contact.ContactSubmission.ok`.
    """
    # Honeypot first, before anything with a side effect. Two reasons for the
    # ordering: a bot must not consume Redis quota or reach the database, and —
    # less obvious — checking it first means a bot cannot burn a real person's
    # per-email allowance by submitting under their address.
    if body.website and body.website.strip():
        await log.awarning(
            "contact_honeypot_tripped",
            email=body.email,
            topic=body.topic,
            filled=body.website[:_HONEYPOT_LOG_CHARS],
        )
        # Deliberately the normal success envelope: stored nothing, sent
        # nothing. A bot that sees a rejection retries with the field removed;
        # one that sees success has no reason to.
        return MessageResponse(data={"message": _SUCCESS_MESSAGE})

    # Runs inside the handler because the address is in the request body —
    # slowapi key functions only see the raw Request and would have to consume
    # the body to read it. Same arrangement as POST /auth/login.
    try:
        await enforce_contact_email_limit(body.email, request.app.state.redis)
    except ContactRateLimited as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                "You've sent a few messages recently. "
                f"Please wait {exc.retry_after} second(s) and try again."
            ),
            headers={"Retry-After": str(exc.retry_after)},
        )

    result = await submit_contact_message(
        email=body.email,
        topic=body.topic,
        message=body.message,
        user_agent=request.headers.get("user-agent"),
        # Attaches the account when there is one, without a DB round trip and
        # without requiring auth. There is no optional-user dependency in this
        # codebase and this feature does not need one built.
        user_id=parse_user_id(session_user_id(request)),
        db=db,
    )

    if not result.ok:
        # Both the row and the notify email failed — the message really is
        # gone, so say so rather than letting them believe it landed.
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="We couldn't deliver your message. Please try again shortly.",
        )

    return MessageResponse(data={"message": _SUCCESS_MESSAGE})
