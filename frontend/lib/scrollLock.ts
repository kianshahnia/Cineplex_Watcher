/**
 * Page scroll lock, shared by every overlay (`NavMenu`, `SignInDialog`).
 *
 * The lock goes on `<html>`, not `<body>`. `globals.css` gives both
 * `overflow-x: hidden`, so `<html>` is the viewport's scroll container and
 * body's overflow is never propagated to it: `body.style.overflow = "hidden"`
 * locks nothing.
 *
 * Reference-counted. When one overlay hands off to another (the phone menu
 * closing as the sign-in dialog opens), the order their effects run in does
 * not matter: the page unlocks only when the last holder releases.
 *
 * While locked, `<html>` is padded by the scrollbar's width, so the page does
 * not shift sideways when the scrollbar disappears.
 *
 * Browser-only: call it from an effect, never during render.
 */

let holders = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

/** Locks page scroll and returns the release. Calling the release twice is harmless. */
export function lockPageScroll(): () => void {
  const root = document.documentElement;
  if (holders === 0) {
    const scrollbar = window.innerWidth - root.clientWidth;
    saved = { overflow: root.style.overflow, paddingRight: root.style.paddingRight };
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`;
  }
  holders += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    if (holders === 0 && saved !== null) {
      root.style.overflow = saved.overflow;
      root.style.paddingRight = saved.paddingRight;
      saved = null;
    }
  };
}
