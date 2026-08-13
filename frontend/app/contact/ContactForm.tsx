"use client";

import { useEffect, useId, useState } from "react";

import { ApiError, getMe, sendContactMessage } from "@/lib/api";
import {
  CONTACT_COUNTER_THRESHOLD,
  CONTACT_MESSAGE_MAX_LEN,
  CONTACT_TOPICS,
  contactDraftProblem,
} from "@/lib/contact";
import styles from "./ContactForm.module.css";

/**
 * The submit state machine, copied from `EmailLoginCard`. A discriminated union
 * rather than three booleans, so "loading and errored" is not a state that can
 * be represented, let alone rendered.
 */
type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "sent"; message: string }
  | { kind: "error"; message: string };

interface Props {
  /**
   * The decorative auditorium column.
   *
   * Passed in as a node rather than imported here on purpose: `AuditoriumColumn`
   * is a server component with no client JS at all, and *importing* it into this
   * `"use client"` module would pull it into the client bundle. Handing it down
   * from the server parent keeps it server-rendered.
   */
  aside: React.ReactNode;
}

export function ContactForm({ aside }: Props): JSX.Element {
  const emailId = useId();
  const topicId = useId();
  const messageId = useId();

  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  // The honeypot. Real users never see it, so this stays "" for them; a bot
  // that fills every field in the DOM sets it and gets a silent success.
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  // Prefill for a signed-in visitor. A failure is swallowed rather than
  // surfaced: an unauthenticated visitor is the normal case on this page, not
  // an error, and the field is editable either way.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const user = await getMe();
        if (active && user) setEmail(user.email);
      } catch {
        /* signed out, or the lookup failed — either way, type it yourself */
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const isLoading = status.kind === "loading";
  const problem = contactDraftProblem({ email, topic, message });
  const trimmedLength = message.trim().length;
  const showCounter = trimmedLength >= CONTACT_COUNTER_THRESHOLD;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isLoading) {
      return;
    }
    // The CTA is `aria-disabled`, not `disabled`, so an incomplete draft still
    // reaches this handler — which is the point. Say why instead of doing
    // nothing: a real `disabled` button fires no events at all, so a phone user
    // gets neither feedback nor the hover tooltip.
    if (problem !== null) {
      setStatus({ kind: "error", message: problem });
      return;
    }
    setStatus({ kind: "loading" });
    try {
      const result = await sendContactMessage({
        email: email.trim(),
        topic,
        message: message.trim(),
        website,
      });
      // Reset the two fields that describe *this* message, but keep the email:
      // it is the reply address, the receipt just told them so, and a signed-in
      // visitor would otherwise watch their own address get wiped.
      setTopic("");
      setMessage("");
      setStatus({ kind: "sent", message: result.message });
    } catch (err) {
      setStatus({ kind: "error", message: describeError(err) });
    }
  }

  return (
    <div className={styles.layout}>
      <div className={styles.formCol}>
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <div className={styles.row}>
            <label className={styles.rowLabel} htmlFor={emailId}>
              Email
            </label>
            <span className={styles.rowTick} aria-hidden="true" />
            <input
              id={emailId}
              className={styles.rowInput}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className={styles.row}>
            <label className={styles.rowLabel} htmlFor={topicId}>
              Topic
            </label>
            <span className={styles.rowTick} aria-hidden="true" />
            <span className={styles.selectWrap}>
              <select
                id={topicId}
                className={`${styles.select} ${topic === "" ? styles.selectUnset : ""}`}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                required
              >
                {/*
                  Disabled, so the placeholder can be the opening state without
                  ever being a submittable answer. A silent default would make
                  the field decorative and the stored data useless for triage.
                */}
                <option value="" disabled>
                  What&rsquo;s this about?
                </option>
                {CONTACT_TOPICS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.label}
                  </option>
                ))}
              </select>
              <span className={styles.selectChevron} aria-hidden="true">
                ⌄
              </span>
            </span>
          </div>

          {/* Label row, rule, textarea, rule. The closing rule and the focus
              state belong to `.messageField` rather than `.row`, because focus
              lands on the <textarea> — a sibling of the row, which
              `.row:focus-within` cannot see. */}
          <div className={styles.messageField}>
            <div className={styles.row}>
              <label className={styles.rowLabel} htmlFor={messageId}>
                Message
              </label>
              <span className={styles.rowTick} aria-hidden="true" />
              {/* Only near the ceiling. Below that a counter is pure noise. */}
              {showCounter ? (
                <span
                  className={`${styles.counter} ${
                    trimmedLength > CONTACT_MESSAGE_MAX_LEN ? styles.counterOver : ""
                  }`}
                >
                  {trimmedLength} / {CONTACT_MESSAGE_MAX_LEN}
                </span>
              ) : null}
            </div>
            <textarea
              id={messageId}
              className={styles.textarea}
              placeholder="What’s on your mind?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={7}
              required
            />
          </div>

          {/* Honeypot. Never rendered to a person; always posted. */}
          <input
            className={styles.honeypot}
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
          />

          <div className={styles.actions}>
            {/*
              `aria-disabled` rather than `disabled`: it renders and announces
              the same, and carries the same hover tooltip, but the button still
              receives clicks — so `onSubmit` can state the reason for a touch
              user, who gets neither a tooltip nor any event from a truly
              disabled control. No standing hint text on the page by design.
            */}
            <button
              className={styles.submit}
              type="submit"
              aria-disabled={isLoading || problem !== null}
              aria-busy={isLoading}
              title={problem ?? undefined}
            >
              <span>{isLoading ? "Sending" : "Send"}</span>
              <span className={styles.submitArrow} aria-hidden="true">
                {isLoading ? "…" : "→"}
              </span>
            </button>
          </div>
        </form>

        {status.kind === "sent" ? (
          <div className={styles.success} role="status">
            <span className={styles.statusTag}>Sent</span>
            <span>{status.message}</span>
          </div>
        ) : null}

        {status.kind === "error" ? (
          <div className={styles.error} role="alert">
            <span className={styles.errorTag}>Error</span>
            <span>{status.message}</span>
          </div>
        ) : null}
      </div>

      <aside className={styles.rail}>{aside}</aside>
    </div>
  );
}

/**
 * Turn a thrown error into something worth reading.
 *
 * `main.py` registers no `HTTPException` handler, so a rate-limited or
 * malformed request comes back as FastAPI's `{"detail": ...}` rather than the
 * `{data, error}` envelope — which `lib/api.ts` can only report as
 * "Request failed (429 Too Many Requests)". Mapping the two statuses the user
 * can actually provoke is the cheap half of that gap; fixing the envelope
 * repo-wide is a separate change.
 */
function describeError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 429) {
      return "You've sent a few messages recently — try again a bit later.";
    }
    if (err.status === 422) {
      return "Something in that message didn't pass validation. Check the fields and try again.";
    }
    return err.message;
  }
  return "We couldn't reach the server. Try again in a moment.";
}
