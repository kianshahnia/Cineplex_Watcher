"""Admin router — operator-only usage metrics.

Every route here is guarded by :func:`get_current_admin`: the caller must be
authenticated (session cookie) AND have their email listed in the
``ADMIN_EMAILS`` setting. A signed-out request gets 401; a signed-in
non-admin gets 403.
"""

import structlog
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.models.user import User
from app.schemas.auth import ErrorResponse
from app.schemas.contact import (
    CONTACT_LIST_DEFAULT_LIMIT,
    CONTACT_LIST_MAX_LIMIT,
    ContactMessageDetail,
    ContactMessageList,
    ContactMessagesResponse,
)
from app.schemas.stats import AdminStatsData, AdminStatsResponse
from app.services import contact as contact_service
from app.services import stats as stats_service
from app.services.auth import get_current_admin
from app.services.rate_limit import limiter

log = structlog.get_logger()

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get(
    "/stats",
    response_model=AdminStatsResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Usage metrics snapshot (admin only)",
)
# Per-user (the caller is always authenticated here, so the default
# user-or-IP key resolves to user:{uuid}). A dozen COUNT queries per call —
# 30/min is far more than an operator refreshing a dashboard needs while
# still blocking any scripted hammering.
@limiter.limit("30/minute")
async def get_admin_stats(
    request: Request,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> AdminStatsResponse:
    """Return aggregate usage metrics across the whole app.

    Counts of users, logins, watches (by status), showtimes, watched seats,
    notifications fired, and seat-open events. Strictly read-only — issues
    only ``COUNT`` queries, writes nothing.
    """
    data = await stats_service.get_stats(db)
    await log.ainfo("admin_stats_viewed", admin_email=admin.email)
    return AdminStatsResponse(data=AdminStatsData.model_validate(data))


@router.get(
    "/contact",
    response_model=ContactMessagesResponse,
    responses={
        401: {"model": ErrorResponse},
        403: {"model": ErrorResponse},
        429: {"model": ErrorResponse},
    },
    summary="Read contact-form submissions (admin only)",
)
# Same limit as /stats and for the same reason: an operator reading their inbox
# fallback needs a handful of calls, and nothing here should be scriptable.
@limiter.limit("30/minute")
async def list_contact_messages(
    request: Request,
    limit: int = Query(
        CONTACT_LIST_DEFAULT_LIMIT,
        ge=1,
        le=CONTACT_LIST_MAX_LIMIT,
        description="How many messages to return, newest first.",
    ),
    unsent_only: bool = Query(
        False,
        description="Only messages whose notify email was never accepted.",
    ),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
) -> ContactMessagesResponse:
    """Return stored contact messages, newest first.

    This is why the submissions are in Postgres at all: if the notification
    email was lost, misfiled, or Resend was down when it arrived, the message
    is still readable here. Read-only — it marks nothing as handled.

    ``unsent_only=true`` narrows to exactly the rows that failed to email,
    which is the set worth reading when ``/admin/stats`` reports a non-zero
    ``contact.email_failed``.
    """
    page = await contact_service.list_contact_messages(
        db, limit=limit, unsent_only=unsent_only
    )
    await log.ainfo(
        "admin_contact_viewed",
        admin_email=admin.email,
        returned=len(page.messages),
        total=page.total,
        unsent_only=unsent_only,
    )
    return ContactMessagesResponse(
        data=ContactMessageList(
            total=page.total,
            email_failed=page.email_failed,
            messages=[ContactMessageDetail.model_validate(m) for m in page.messages],
        )
    )
