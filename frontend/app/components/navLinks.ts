/**
 * The site's primary navigation, in one place so the desktop bar and the
 * mobile menu cannot drift.
 *
 * `hash` picks the element each renderer uses: the house rule is a plain
 * anchor for in-page hashes (so the browser handles the scroll) and
 * `next/link` for real routes.
 *
 * `inBar` marks the links that survive the <=720px breakpoint in the TopBar
 * itself. Everything here — `inBar` or not — also appears inside the menu, so
 * hiding a link on a phone never makes it unreachable.
 */
export interface NavLink {
  href: string;
  label: string;
  hash: boolean;
  inBar: boolean;
}

export const NAV_LINKS: readonly NavLink[] = [
  { href: "/#how", label: "How it works", hash: true, inBar: false },
  { href: "/dashboard", label: "Watchlist", hash: false, inBar: true },
  { href: "/contact", label: "Contact", hash: false, inBar: false },
];

/* /privacy is deliberately NOT here. It lives in the Footer alone — it is a
   destination people reach once, if ever, and it does not earn a slot in either
   the bar or the menu. */
