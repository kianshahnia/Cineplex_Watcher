/**
 * Release-notes types and every rule the `/releases` page needs.
 *
 * This module imports NOTHING, deliberately. The house pattern for checking
 * frontend logic is compile-then-node (there is no test runner, and a module
 * that imports a CSS module cannot load outside a bundler); a module with no
 * imports compiles with a bare `tsc` CLI call, while one that type-imports
 * `@/lib/api` needs a throwaway tsconfig with `types`, `typeRoots` and a
 * post-compile alias rewrite. `content/releases.ts` imports the types from here
 * by RELATIVE path for the same reason, so the harness can compile both files
 * together in one plain `tsc` call and assert invariants against the real
 * release data rather than against fixtures.
 *
 * The content itself lives in `content/releases.ts`. There is exactly one copy
 * of it and it is tracked in git. Do not add a `docs/releases.md` "for
 * reference": `docs/` is gitignored wholesale, which is how the privacy policy
 * ended up with a second copy that looks like the source of truth and is not.
 */

export type ReleaseKind = "major" | "minor" | "patch";

export interface ReleaseImage {
  /** Path under /public, e.g. "/releases/v2-0-0.png". 16:9, target 1600x900. */
  src: string;
  alt: string;
}

/** One bullet of the "This release includes" list, with a bold lead-in. */
export interface ReleaseHighlight {
  label: string;
  text: string;
}

export interface ReleaseSection {
  heading: string;
  /** Paragraphs. One array entry per paragraph. */
  body: string[];
  /** Optional list rendered under the paragraphs. */
  points?: string[];
  /** Optional trailing link, rendered as its own line. */
  link?: { href: string; label: string };
}

export interface Release {
  /** "2.0.0". Drives ordering and the anchor. */
  version: string;
  /** ISO calendar date, no time: "2026-07-29". */
  date: string;
  kind: ReleaseKind;
  title: string;
  /** Opening paragraphs. Never empty. */
  lede: string[];
  highlights?: ReleaseHighlight[];
  image?: ReleaseImage;
  sections?: ReleaseSection[];
  improved?: string[];
  fixed?: string[];
}

/**
 * All inline emphasis in this data is STRUCTURAL. A bold lead-in is the `label`
 * field of a `ReleaseHighlight`; a link is the `link` field of a section. No
 * string in the content file ever contains markup, which is what removes the
 * need for a parser. If a future entry seems to need emphasis mid-paragraph,
 * split the paragraph or add a field. Do not add a renderer.
 */

// ---------------------------------------------------------------------------
// Slugs
// ---------------------------------------------------------------------------

/**
 * Lowercase, alphanumeric, hyphen-joined. Used for both halves of a section id,
 * so it has to be safe as a DOM id and as a URL fragment: no spaces, no `#`,
 * no uppercase.
 */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** `"2.0.0"` -> `"v2-0-0"`. The entry's DOM id and its URL fragment. */
export function releaseSlug(version: string): string {
  return `v${slugify(version)}`;
}

/**
 * `("2.2.0", "Fixed")` -> `"v2-2-0-fixed"`.
 *
 * The release prefix is load-bearing. Every release will eventually have a
 * section called something like "Fixes", and two bare `#fixes` ids on one page
 * is a silent collision: the browser jumps to the first one and the second
 * anchor simply does nothing. A dead `#anchor` throws no error and logs
 * nothing, so it stays invisible until someone reports it.
 */
export function sectionSlug(version: string, heading: string): string {
  return `${releaseSlug(version)}-${slugify(heading)}`;
}

// ---------------------------------------------------------------------------
// Ordering
// ---------------------------------------------------------------------------

function versionParts(version: string): number[] {
  return version.split(".").map((part) => {
    const n = Number.parseInt(part, 10);
    return Number.isFinite(n) ? n : 0;
  });
}

/**
 * Part-wise numeric comparison. Negative when `a` is older than `b`.
 *
 * Numeric and not lexical because a string sort puts "2.10.0" before "2.9.0",
 * which would silently misorder the whole page the first time a minor version
 * reaches double digits.
 */
export function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/**
 * Newest first.
 *
 * Version desc, then date desc, then the version string, which makes the order
 * TOTAL: the output provably cannot depend on the order of the input array.
 * Copies before sorting, since callers hand in the module-level `RELEASES`
 * constant and `Array.prototype.sort` mutates in place.
 */
export function sortedReleases(list: readonly Release[]): Release[] {
  return [...list].sort((a, b) => {
    const byVersion = compareVersions(b.version, a.version);
    if (byVersion !== 0) {
      return byVersion;
    }
    if (a.date !== b.date) {
      return a.date < b.date ? 1 : -1;
    }
    return a.version < b.version ? 1 : -1;
  });
}

/** The newest release, or `null` for an empty list. Drives the footer version. */
export function latestRelease(list: readonly Release[]): Release | null {
  return sortedReleases(list)[0] ?? null;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * `"2026-07-29"` -> `"July 29, 2026"`.
 *
 * Deliberately does NOT touch `Date`. `new Date("2026-07-29")` parses as UTC
 * midnight, so `toLocaleDateString()` anywhere west of UTC renders July 28, and
 * Cinewatch's entire audience is west of UTC. Every release would read a day
 * early, on every device, with nothing in the code looking wrong.
 *
 * Parsing the string ourselves is also deterministic across environments, which
 * is why the harness can assert exact output here where the other harnesses in
 * this repo can only assert structure.
 *
 * A string that is not an ISO calendar date comes back unchanged rather than
 * throwing. A typo in the content file should not blank the page; the harness
 * is what catches it.
 */
export function formatReleaseDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return iso;
  }
  // Indexed rather than destructured: `noUncheckedIndexedAccess` types every
  // group as `string | undefined`, and one guard reads better than four.
  const year = match[1];
  const month = match[2];
  const day = match[3];
  if (!year || !month || !day) {
    return iso;
  }
  const name = MONTH_NAMES[Number.parseInt(month, 10) - 1];
  if (!name) {
    return iso;
  }
  return `${name} ${Number.parseInt(day, 10)}, ${year}`;
}
