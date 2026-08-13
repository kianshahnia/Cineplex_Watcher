"""Redis connection helpers for pub/sub.

Two use cases:
- **FastAPI / WebSocket** (Steps 2+): create one async client at app startup,
  store it on ``app.state.redis``, and close it on shutdown.
- **Celery polling task**: create a short-lived async client inside each
  ``asyncio.run()`` call, then close it when the run completes.

Channel naming:  ``showtime:{showtime_uuid}``
Snapshot key:    ``snapshot:{showtime_uuid}``

The snapshot is a JSON-serialised ``{seat_key: status}`` dict that the
polling task reads and writes to detect ``Occupied → Available`` transitions
without querying the Cineplex API a second time.
"""

import json
import uuid
from datetime import datetime, timedelta, timezone

import redis.asyncio as aioredis
import structlog

from app.config import settings

log = structlog.get_logger()

# TTL for per-showtime availability snapshots stored in Redis (6 hours).
SNAPSHOT_TTL_SEC = 6 * 3600


# ---------------------------------------------------------------------------
# Channel / key naming
# ---------------------------------------------------------------------------


def make_channel(showtime_uuid: str) -> str:
    """Redis pub/sub channel for a showtime's seat-change events.

    All consumers interested in a specific showtime subscribe to this channel.
    The polling task publishes here whenever a seat flips to Available.
    """
    return f"showtime:{showtime_uuid}"


def make_snapshot_key(showtime_uuid: str) -> str:
    """Redis key for the last-known full availability snapshot of a showtime.

    Stored as a JSON string of ``{seat_key: "Available" | "Occupied"}``.
    The polling task reads this to diff the latest Cineplex response against.
    """
    return f"snapshot:{showtime_uuid}"


# ---------------------------------------------------------------------------
# Client factory
# ---------------------------------------------------------------------------


def create_async_redis() -> aioredis.Redis:
    """Create a new async Redis client.

    The caller is responsible for calling ``await r.aclose()`` when done.
    Pass ``decode_responses=True`` so all Redis values come back as strings
    (not bytes), which avoids manual ``.decode()`` calls everywhere.
    """
    return aioredis.from_url(settings.redis_url, decode_responses=True)


# ---------------------------------------------------------------------------
# Pub/sub publish helper
# ---------------------------------------------------------------------------


async def publish_seat_event(
    r: aioredis.Redis,
    *,
    showtime_uuid: str,
    theatre_id: int,
    showtime_id: int,
    seat_key: str,
    seat_label: str,
) -> None:
    """Publish a ``seat_available`` event to the showtime's pub/sub channel.

    Payload schema::

        {
            "type":          "seat_available",
            "showtime_uuid": str,    # our internal UUID PK
            "theatre_id":    int,    # Cineplex integer ID
            "showtime_id":   int,    # Cineplex integer ID
            "seat_key":      str,    # e.g. "1_7_4"
            "seat_label":    str,    # e.g. "G4"
            "detected_at":   str,    # ISO-8601 UTC timestamp
        }

    Consumers (WebSocket handler, notification task) subscribe to the channel
    and receive this payload as a JSON string.
    """
    channel = make_channel(showtime_uuid)
    payload = json.dumps(
        {
            "type": "seat_available",
            "showtime_uuid": showtime_uuid,
            "theatre_id": theatre_id,
            "showtime_id": showtime_id,
            "seat_key": seat_key,
            "seat_label": seat_label,
            "detected_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    await r.publish(channel, payload)
    await log.ainfo(
        "seat_event_published",
        channel=channel,
        seat_key=seat_key,
        seat_label=seat_label,
    )


# ---------------------------------------------------------------------------
# Single-flight poll lock
# ---------------------------------------------------------------------------
#
# Celery beat fires the poll task every 30 s, but a full poll cycle can take
# longer than that (~40-90 s at ~100 showtimes). On the 2-process prefork
# worker pool this means two (or more) cycles would otherwise run
# concurrently — duplicating every upstream Cineplex request and opening a
# narrow window where two cycles both decide a seat is newly-available and
# both send a notification (``watched_seats.notified_at`` is only stamped
# *after* the send). This lock makes the cycle single-flight: at most one runs
# at a time; any beat tick that fires while a cycle is in progress acquires
# nothing and skips.

POLL_LOCK_KEY = "lock:poll_seats"

# Set by the poll cycle's canary when Cineplex appears to be blocking us; while
# it exists the poller pauses. See set_block_flag / is_blocked below.
BLOCK_FLAG_KEY = "cineplex:blocked"

# The lock auto-expires after this many seconds so a worker that crashes
# mid-cycle (without releasing) can't wedge polling forever. It MUST exceed the
# worst-case cycle duration — otherwise the lock would lapse mid-cycle and let
# a second cycle start, defeating the purpose. Current worst case is ~90 s;
# 300 s leaves generous headroom. (Once bounded-concurrency polling lands and
# cycle time drops to ~10 s, this could safely be lowered.)
POLL_LOCK_TTL_SEC = 300

# Ownership-safe release: only delete the lock if the stored token still
# matches ours. Without this compare-and-delete, a cycle that overran the TTL
# (so its lock already expired and was re-acquired by a newer cycle) could
# delete the *newer* cycle's lock on its way out. Running it as a Lua script
# keeps the GET + DEL atomic on the Redis server.
_RELEASE_LOCK_LUA = """
if redis.call('get', KEYS[1]) == ARGV[1] then
    return redis.call('del', KEYS[1])
else
    return 0
end
"""


async def acquire_poll_lock(r: aioredis.Redis) -> str | None:
    """Try to acquire the global single-flight poll lock (non-blocking).

    Returns a unique token if the lock was acquired, or ``None`` if another
    cycle already holds it. Built on ``SET key token NX EX ttl`` — Redis's
    canonical distributed-lock primitive: atomically set the key *only if it
    does not exist* (``NX``) and attach an expiry (``EX``) in one round trip.
    The returned token must be passed back to :func:`release_poll_lock`.
    """
    token = uuid.uuid4().hex
    acquired = await r.set(POLL_LOCK_KEY, token, nx=True, ex=POLL_LOCK_TTL_SEC)
    return token if acquired else None


async def set_block_flag(r: aioredis.Redis, ttl_sec: int) -> None:
    """Mark Cineplex as blocking us, for ``ttl_sec`` seconds.

    Set by the poll cycle's canary when a large fraction of a cycle's fetches
    fail at once. While it is set the poller skips cycles entirely: continuing
    to fire the full request volume at a WAF that has just started refusing us
    can deepen a block rather than riding it out, and none of those requests
    would return usable seat data anyway.

    Self-recovering by construction — the TTL *is* the retry timer, so there is
    no unblock path to get wrong and no state left behind if the worker dies
    mid-block. Same reasoning as the key-scrape cooldown in
    ``services/cineplex_key.py``.
    """
    try:
        await r.setex(BLOCK_FLAG_KEY, ttl_sec, "1")
    except Exception as exc:  # pragma: no cover - defensive
        await log.awarning("cineplex_block_flag_set_failed", error=str(exc))


async def is_blocked(r: aioredis.Redis) -> bool:
    """Is the poller currently paused because Cineplex appears to be blocking us?

    **Fails open**: if Redis is unreachable this returns False and polling
    continues. A monitoring signal must never be the thing that takes the
    product dark — matching how every other Redis read in this codebase
    degrades (metadata cooldowns, the key-scrape lock).
    """
    try:
        return await r.exists(BLOCK_FLAG_KEY) > 0
    except Exception as exc:  # pragma: no cover - defensive
        await log.awarning("cineplex_block_flag_read_failed", error=str(exc))
        return False


# ---------------------------------------------------------------------------
# Adjacent-seat block alerts — per-watch re-alert ladder
# ---------------------------------------------------------------------------
#
# A block alert fires on a *state crossing* with exactly one poll of memory (see
# services/seat_groups.py), and nothing else on that path dedupes: unlike the
# per-seat pipeline, it never consults ``watched_seats.notified_at``. So every
# time one of the watched seats is toggled in Cineplex's seat picker and let go,
# the block re-forms and the identical email goes out again — one user received
# ~25 copies of the same "3 together (A14-A12)" alert in three hours
# (docs/bugs.md #17). Measured live, those toggle cycles run 30 s to ~3 min.
#
# The rule this imposes: **the first alert for a watch is always immediate**, so
# a block opening can never be missed or delayed. Repeats have to wait, and wait
# longer each time — the news value of "those same seats are open again" drops
# off a cliff after the first message.
#
# Keyed on the WATCH, not on the block's seat set. The live probe settles this:
# the churn produced different seat sets minutes apart (J17+J18, then A13+A14),
# so a per-signature key would leak most of the spam straight through. The cost —
# a genuinely different block opening mid-cooldown goes unmentioned — is bought
# back by the caller reporting *every* currently-open qualifying block when an
# alert does fire, not just the newly-crossed one.

BLOCK_ALERT_KEY_PREFIX = "blockalert:"

# How long the ladder state itself survives. Refreshed on every alert, so it
# tracks "time since the last alert for this watch" — a watch that goes quiet for
# a full day starts again at rung one, which is the right reset: a block opening
# 24 h after the last one is genuinely news.
BLOCK_ALERT_STATE_TTL_SEC = 24 * 3600


def block_realert_ladder() -> list[int]:
    """Parse ``settings.block_realert_ladder_sec`` into a list of gaps in seconds.

    Comma-separated in .env so it can be retuned with a worker restart and no
    rebuild, matching the ADMIN_EMAILS / CORS_ORIGINS convention. Junk entries and
    negatives are dropped rather than raising — a malformed knob must not take
    the poller down, and an empty result simply disables the ladder (every alert
    allowed, the pre-fix behaviour).
    """
    gaps: list[int] = []
    for part in (settings.block_realert_ladder_sec or "").split(","):
        part = part.strip()
        if not part:
            continue
        try:
            value = int(part)
        except ValueError:
            continue
        if value > 0:
            gaps.append(value)
    return gaps


async def claim_block_alert(r: aioredis.Redis, watch_id: str) -> bool:
    """May this watch send a block alert right now? Records it if so.

    Returns True to send (and advances the watch one rung up the ladder), False
    to suppress. The first call for a watch always returns True.

    **Fails open** — a Redis outage means the alert goes out. Every other Redis
    read in this codebase degrades that way, and for a notification system a
    duplicate is a much cheaper failure than a miss.

    No compare-and-set is needed despite the read-then-write: the poll cycle is
    single-flight (:func:`acquire_poll_lock`), each showtime is polled by exactly
    one coroutine within it, and a watch belongs to exactly one showtime — so no
    two callers ever hold the same ``watch_id`` at once.
    """
    ladder = block_realert_ladder()
    if not ladder:
        return True  # Ladder disabled — restore the unthrottled behaviour.

    key = f"{BLOCK_ALERT_KEY_PREFIX}{watch_id}"
    now = datetime.now(timezone.utc)

    level = 0
    try:
        raw = await r.get(key)
    except Exception as exc:  # pragma: no cover - defensive
        await log.awarning("block_alert_state_read_failed", error=str(exc))
        return True

    if raw:
        try:
            state = json.loads(raw)
            next_at = datetime.fromisoformat(state["next_at"])
            level = int(state["level"])
        except (ValueError, TypeError, KeyError):
            # Corrupt payload (hand-edited, or written by an older release).
            # Treat it as no state rather than raising inside the poll cycle.
            await log.awarning("block_alert_state_corrupt", watch_uuid=watch_id)
        else:
            if now < next_at:
                await log.ainfo(
                    "block_alert_suppressed",
                    watch_uuid=watch_id,
                    level=level,
                    next_at=state["next_at"],
                )
                return False

    # Allowed. The gap that now applies is the one for the rung we just used;
    # the last entry repeats forever.
    gap = ladder[min(level, len(ladder) - 1)]
    payload = json.dumps(
        {
            "level": level + 1,
            "next_at": (now + timedelta(seconds=gap)).isoformat(),
        }
    )
    try:
        await r.setex(key, BLOCK_ALERT_STATE_TTL_SEC, payload)
    except Exception as exc:  # pragma: no cover - defensive
        # The alert still goes out; we just may not throttle the next one.
        await log.awarning("block_alert_state_write_failed", error=str(exc))
    return True


async def release_poll_lock(r: aioredis.Redis, token: str) -> None:
    """Release the poll lock iff we still own it (token match).

    A failed release is non-fatal: the lock's TTL guarantees it is eventually
    freed regardless, so we log and swallow rather than propagate (which would
    otherwise mask the real outcome of the poll cycle).
    """
    try:
        await r.eval(_RELEASE_LOCK_LUA, 1, POLL_LOCK_KEY, token)
    except Exception as exc:  # pragma: no cover - defensive
        await log.awarning("poll_lock_release_failed", error=str(exc))
