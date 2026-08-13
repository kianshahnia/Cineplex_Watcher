/**
 * Contact-form vocabulary and the submit guard.
 *
 * Lives in `lib/` rather than inside `app/contact/ContactForm.tsx` so it can be
 * exercised without React or a CSS-module resolver — the standing reason every
 * rule in this codebase sits here. This module imports nothing at all, so a
 * harness can compile it on its own with no tsconfig.
 */

// THREE PLACES HOLD THIS VOCABULARY AND THEY MUST AGREE:
//   1. backend/app/schemas/contact.py:ContactTopic — the Literal that actually
//      rejects an unknown slug with a 422
//   2. backend/app/services/notifications.py:CONTACT_TOPIC_LABELS — the copy
//      used in the notification subject and both email bodies
//   3. here — the dropdown
// The ids are the canonical set and are what gets stored; the labels below are
// presentation and may be reworded freely without touching stored data.
export const CONTACT_TOPICS = [
  { id: "question", label: "Question" },
  { id: "feature", label: "Feature request" },
  { id: "bug", label: "Bug report" },
  { id: "feedback", label: "Feedback" },
  { id: "other", label: "Something else" },
] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number]["id"];

/**
 * Upper bound on the message body, mirroring `MESSAGE_MAX_LEN` in
 * `backend/app/schemas/contact.py`. Over the cap is a 422 whose pydantic
 * `{"detail": [...]}` body `lib/api.ts` can only surface as
 * "Request failed (422 …)", so the guard below catches it first and the page
 * uses this same number for its character counter.
 */
export const CONTACT_MESSAGE_MAX_LEN = 4000;

/** Point past which the page starts showing a character counter. */
export const CONTACT_COUNTER_THRESHOLD = Math.floor(
  CONTACT_MESSAGE_MAX_LEN * 0.9,
);

/**
 * What the form holds right now. `topic` is a plain `string`, not
 * `ContactTopic`: the select opens on a disabled placeholder whose value is
 * `""`, so an unanswered form is a legitimate state this type has to describe.
 */
export interface ContactDraft {
  email: string;
  topic: string;
  message: string;
}

function isKnownTopic(topic: string): topic is ContactTopic {
  return CONTACT_TOPICS.some((entry) => entry.id === topic);
}

/**
 * A deliberately permissive sanity check: one `@`, something either side of it,
 * a dot in the domain, no whitespace anywhere.
 *
 * `EmailStr` on the backend is the authority and will reject things this
 * accepts — that is the right way round. This exists only so an obvious typo
 * disables the button with written copy instead of bouncing off pydantic as
 * `Request failed (422 Unprocessable Entity)`. Tightening it beyond this risks
 * rejecting a valid address, which is a far worse failure than a wasted round
 * trip.
 */
function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Why the draft can't be sent yet, or `null` when it can.
 *
 * Returns the **first** unmet requirement in field order (email → topic →
 * message) so the hint always names the next thing to do rather than the last
 * one the user happened to touch. Every field is trimmed before it is judged:
 * a message of three spaces is not a message, and the backend trims too.
 *
 * There is deliberately **no minimum message length**. "Nice app" is a real
 * message; the honeypot and the two rate limits carry the spam load, and an
 * arbitrary floor only ever punishes a genuine short note.
 */
export function contactDraftProblem(draft: ContactDraft): string | null {
  const email = draft.email.trim();
  if (!email) {
    return "Enter your email address.";
  }
  if (!looksLikeEmail(email)) {
    return "That email address doesn't look right.";
  }

  // Checked against the known ids rather than for non-emptiness: the
  // placeholder option's value is "", but so is a tampered one, and a slug we
  // don't offer would be a 422 from the backend's Literal.
  if (!isKnownTopic(draft.topic.trim())) {
    return "Choose what this is about.";
  }

  const message = draft.message.trim();
  if (!message) {
    return "Write your message.";
  }
  if (message.length > CONTACT_MESSAGE_MAX_LEN) {
    const over = message.length - CONTACT_MESSAGE_MAX_LEN;
    return `Your message is ${over} character${over === 1 ? "" : "s"} too long.`;
  }

  return null;
}
