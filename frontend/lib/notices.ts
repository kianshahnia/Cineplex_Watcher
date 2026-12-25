/**
 * Service notices: the types and rules behind the envelope in the top bar
 * (`NoticeBoard.tsx`). The notices themselves are in `content/notices.ts`.
 *
 * Pure, imports nothing, so a bare `tsc` call compiles it for
 * `harness_notices.mjs`.
 */

export interface Notice {
  /**
   * Names the notice in each visitor's list of read ones. A new id is what
   * makes a notice new: it opens on the home page and shakes the envelope
   * again. Editing the text under the same id reaches only people who have not
   * read it yet.
   */
  id: string;
  /** ISO calendar date, no time: "2026-12-24". */
  postedOn: string;
  title: string;
  /** One entry per paragraph. No markup. */
  body: string[];
}

/** localStorage. A JSON array of the ids this browser has read. */
export const READ_NOTICES_KEY = "cinewatch.notices.read";

/** Newest first. Notices posted on the same day keep the order they are listed in. */
export function sortedNotices(notices: readonly Notice[]): Notice[] {
  return [...notices].sort((a, b) =>
    a.postedOn === b.postedOn ? 0 : a.postedOn < b.postedOn ? 1 : -1,
  );
}

/** The ids in a stored value. Anything malformed reads as nothing read. */
export function decodeReadIds(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * What to store once every current notice has been read. Only current ids, so
 * the value cannot grow with each notice ever posted.
 */
export function encodeReadIds(notices: readonly Notice[]): string {
  return JSON.stringify(notices.map((notice) => notice.id));
}

export function unreadCount(notices: readonly Notice[], readIds: readonly string[]): number {
  return notices.filter((notice) => !readIds.includes(notice.id)).length;
}

/** The home page is the only one a notice opens over by itself. Anywhere else
 *  it would interrupt someone picking seats, and the envelope is enough. */
export function opensByItself(pathname: string, unread: number): boolean {
  return pathname === "/" && unread > 0;
}
