from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Database
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/cineplex_watcher"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # Auth
    jwt_secret: str = "change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_days: int = 7
    magic_link_base_url: str = "http://localhost:3000/auth/verify"
    magic_link_expire_minutes: int = 15
    # Set true in production (HTTPS only) — browsers silently drop Secure
    # cookies served over plain http://, so this must stay false in local dev.
    cookie_secure: bool = False

    # CORS — comma-separated list of browser origins allowed to send
    # credentialed requests. Production: "https://cinewatch.ca,https://www.cinewatch.ca".
    cors_origins: str = "http://localhost:3000"

    # Admin — comma-separated list of emails allowed to hit /admin/* endpoints
    # (e.g. the usage-metrics dashboard). Matched case-insensitively against the
    # signed-in user's email. Empty (the default) means NO ONE is an admin — the
    # endpoints stay locked until you explicitly list your email here. Fail-closed
    # on purpose: a misconfigured/forgotten setting denies access rather than
    # exposing metrics to every logged-in user.
    admin_emails: str = ""

    # Email (Resend)
    resend_api_key: str = ""
    from_email: str = "alerts@yourdomain.com"

    # Contact form — where /contact submissions are emailed.
    # Resolution order (see services/notifications.py:contact_recipient):
    #   contact_to_email -> first entry of admin_emails -> feature off.
    # "Off" means the rendered mail is logged and nothing is sent; the message
    # is still written to Postgres, so nothing is lost — you just won't hear
    # about it. Same blank-value-is-a-dev-no-op convention as Resend / Twilio /
    # TMDB / the healthcheck ping.
    contact_to_email: str = ""

    # SMS (Twilio)
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    # Web Push (VAPID)
    vapid_private_key: str = ""
    vapid_public_key: str = ""
    vapid_claim_email: str = ""

    # Movies (TMDB — landing-page "Now Playing" poster carousel)
    # The v4 "Read Access Token" (a long JWT) sent as a Bearer header.  Leave
    # blank to disable the carousel: the endpoint then returns an empty list and
    # the frontend falls back to the brand motif — same dev-mode-fallback
    # convention as Resend / Twilio / Web Push.
    tmdb_api_token: str = ""
    # ISO-3166-1 region used to scope "now playing" to Canadian release windows.
    tmdb_region: str = "CA"

    # Cineplex theatrical API (auto-resolved showtime metadata)
    # The Azure APIM subscription key sent as `Ocp-Apim-Subscription-Key`. It is
    # NOT a user credential — Cineplex ships it to every visitor in their public
    # JS bundle — but it does not belong in tracked files, so it lives here via
    # .env. Blank = metadata resolution is disabled and every showtime keeps the
    # "Your watched showtime" placeholder: the same dev-mode no-op convention as
    # TMDB / Resend / Twilio.
    cineplex_api_key: str = ""
    # When the key rotates upstream, every request starts returning 401. With
    # this on, the backend re-scrapes the current key from Cineplex's public
    # bundle and retries once, so a rotation self-heals instead of needing a
    # redeploy. Turn off to pin behaviour to the .env value alone (e.g. if the
    # scrape ever starts misbehaving in production).
    cineplex_key_autoscrape: bool = True

    # Logging (Phase 5 Step 3)
    # Set LOG_LEVEL=DEBUG to see SQL queries and verbose service output.
    log_level: str = "INFO"
    # Set LOG_JSON=true in production for structured JSON output (one object
    # per line) that log aggregators (Datadog, Loki, CloudWatch) can parse.
    # Leave false in local dev for pretty coloured console output.
    log_json: bool = False

    # Rate limiting (Phase 5 Step 2)
    # Toggle without ripping out decorators — handy for pytest runs and load tests.
    rate_limit_enabled: bool = True
    # Storage URI passed straight to `limits` (slowapi's backend). Defaults to the
    # same Redis we already use for pub/sub so per-worker counters stay in sync.
    # Set to "memory://" to fall back to per-process counters (single-worker only).
    rate_limit_storage_uri: str = ""
    # Trust X-Forwarded-For when extracting the client IP.  Leave off in local dev
    # (where the header is unset and `request.client.host` is correct).  Flip on
    # ONLY when deployed behind a proxy you control (Railway, Fly, Cloudflare).
    rate_limit_trust_forwarded_for: bool = False

    # ------------------------------------------------------------------
    # Polling cadence
    # ------------------------------------------------------------------
    # These are deliberately env-overridable so the upstream request rate can be
    # retuned on the server with a worker restart — no rebuild, no redeploy.
    # Nobody knows what Cineplex actually tolerates (the one block we've ever hit
    # was IP-reputation-based at essentially zero volume, not rate-based), so
    # being able to back off in 30 seconds is most of the risk mitigation.
    #
    # Upstream request rate is roughly:
    #     watched_showtimes / poll_interval_sec   requests per second
    # At ~890 watched showtimes and a 60 s baseline that is ~15 req/s. Multiply
    # by growth in showtime count, NOT in user count — that is the number that
    # moves the load.

    # How often Celery beat fires the poll task. This is a *tick granularity*,
    # not a poll interval: each tick polls only the showtimes whose own interval
    # has elapsed. It bounds two things — the smallest expressible interval, and
    # the timing error on every other one (which is why the due check below
    # carries half a tick of slack).
    poll_beat_seconds: float = 10.0
    # Baseline interval for every showtime, whatever its start time.
    poll_interval_sec: int = 60
    # Faster interval for screenings starting within `poll_near_hours`, where
    # cart abandonment genuinely spikes and a late alert is worthless.
    poll_interval_near_sec: int = 30
    poll_near_hours: float = 2.0
    # How many showtimes may have an upstream request in flight at once. Bounded
    # so we never burst the whole due list at Cineplex in one go. The ceiling is
    # WAF tolerance, not CPU. If raised much beyond this, check the Postgres
    # connection budget too — the Celery engine uses NullPool, so each concurrent
    # poll holds its own connection.
    poll_concurrency: int = 20

    # ------------------------------------------------------------------
    # Adjacent-seat block alerts — re-alert ladder
    # ------------------------------------------------------------------
    # How long a *repeat* alert about the same watch must wait, as a ladder of
    # gaps in seconds: the first entry is the gap after the 1st alert, the second
    # after the 2nd, and the last entry repeats forever.
    #
    # The first alert for a watch is ALWAYS immediate — this only throttles
    # repeats, so a block opening can never be missed or delayed.
    #
    # Why it exists (docs/bugs.md #17): a block alert fires on a state crossing
    # with one poll of memory, so every time a watched seat is toggled in
    # Cineplex's seat picker and released the block "re-forms" and the identical
    # email goes out again. Measured live 2026-08-13, those cycles run 30 s to
    # ~3 min — far faster than the 5-10 min cart window CLAUDE.md documents — and
    # one user received ~25 identical emails in three hours. This ladder makes
    # that four.
    #
    # Comma-separated so it can be retuned in .env with a worker restart, no
    # rebuild — same convention as ADMIN_EMAILS / CORS_ORIGINS. Set to "0" (or
    # blank) to disable the ladder and restore the old unthrottled behaviour.
    block_realert_ladder_sec: str = "1200,3600,14400"

    # ------------------------------------------------------------------
    # Cineplex block canary
    # ------------------------------------------------------------------
    # A WAF block looks like a high proportion of a cycle's fetches failing at
    # once (403s). Below these thresholds a cycle is just having a bad time;
    # above them we assume we are being blocked, log an ERROR, and stop pinging
    # the healthcheck so the existing dead-man's-switch alerts.
    cineplex_block_fail_ratio: float = 0.5
    # Minimum number of polled showtimes before the ratio means anything — three
    # failures out of four is noise, not a signal.
    cineplex_block_min_sample: int = 20
    # When the canary trips, pause polling for this many seconds rather than
    # firing another ~1.3M failing requests a day at a WAF that has just decided
    # it doesn't like us — continuing to hammer can deepen a block instead of
    # riding it out. Self-recovers when the key expires. Set 0 to disable the
    # pause and keep canary logging only.
    cineplex_block_backoff_sec: int = 300

    # Monitoring — poll-cycle dead-man's-switch (healthchecks.io or similar).
    # The poller GETs this URL after every successful cycle; if pings stop
    # (worker crashed / OOM'd), the external monitor alerts us. This closes the
    # blind spot that /health can't see — the API can be up while the Celery
    # worker is dead. Blank (the default) disables the ping: same dev-mode
    # no-op convention as Resend / Twilio / TMDB.
    healthcheck_ping_url: str = ""


settings = Settings()
