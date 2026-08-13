"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { NAV_LINKS } from "./navLinks";
import styles from "./NavMenu.module.css";

const MOBILE_QUERY = "(max-width: 720px)";

export interface NavMenuProps {
  /** Null while the session is still resolving — render neither state yet. */
  email: string | null;
  loading: boolean;
  signingOut: boolean;
  onSignOut: () => void;
}

/**
 * The <=720px navigation panel.
 *
 * Rendered (and CSS-hidden above the breakpoint) by `NavControls`, which owns
 * the single `getMe()` call — a second fetch here would double that request on
 * every page load, so the session arrives as props.
 *
 * The panel stays mounted and is driven by a class so it can animate both
 * ways; `visibility` (see the module CSS) is what drops a closed panel out of
 * the tab order once the transition has run.
 */
export function NavMenu({
  email,
  loading,
  signingOut,
  onSignOut,
}: NavMenuProps): JSX.Element {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const firstLinkRef = useRef<HTMLAnchorElement | null>(null);
  const pathname = usePathname();

  const close = useCallback(() => setOpen(false), []);

  // Close on navigation. A same-page hash link (/#how) unmounts nothing, so
  // without this the panel would sit open over the section it just scrolled to.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Crossing the breakpoint while open: CSS hides the panel above 720px but the
  // component would still believe it is open, leaving the scroll lock engaged
  // with nothing on screen to close. Rotating a phone to landscape hits this.
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const onChange = (e: MediaQueryListEvent): void => {
      if (!e.matches) setOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Body scroll lock. The cleanup must also run on unmount, not only on close.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Escape closes from anywhere, including the scrim.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Move focus into the panel on open; `toggle` returns it to the trigger on
  // close, so a keyboard user is never dropped at the top of the document.
  useEffect(() => {
    if (!open) return;
    firstLinkRef.current?.focus();
  }, [open]);

  function toggle(): void {
    setOpen((prev) => {
      if (prev) triggerRef.current?.focus();
      return !prev;
    });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${open ? styles.triggerOpen : ""}`}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggle}
      >
        <span className={styles.bar1} aria-hidden="true" />
        <span className={styles.bar2} aria-hidden="true" />
        <span className={styles.bar3} aria-hidden="true" />
      </button>

      <div
        className={`${styles.scrim} ${open ? styles.scrimOpen : ""}`}
        onClick={close}
        aria-hidden="true"
      />

      <div
        id={panelId}
        className={`${styles.panel} ${open ? styles.panelOpen : ""}`}
      >
        <nav className={styles.list} aria-label="Mobile">
          {NAV_LINKS.map((item, i) => {
            const current = !item.hash && pathname === item.href;
            const inner = (
              <>
                <span
                  className={`${styles.numeral} ${current ? styles.numeralCurrent : ""}`}
                  aria-hidden="true"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className={styles.rowLabel}>{item.label}</span>
                <span className={styles.arrow} aria-hidden="true">
                  →
                </span>
              </>
            );
            const style = { "--i": i } as React.CSSProperties;
            const ref = i === 0 ? firstLinkRef : undefined;
            // Anchors for hashes, next/link for routes (house rule). Written
            // out rather than spread from a shared object so `ref` keeps its
            // element type on both branches.
            return item.hash ? (
              <a
                key={item.href}
                ref={ref}
                href={item.href}
                className={styles.row}
                style={style}
                onClick={close}
              >
                {inner}
              </a>
            ) : (
              <Link
                key={item.href}
                ref={ref}
                href={item.href}
                className={styles.row}
                style={style}
                onClick={close}
                aria-current={current ? "page" : undefined}
              >
                {inner}
              </Link>
            );
          })}
        </nav>

        <div className={styles.account}>
          {loading ? (
            <span className={styles.accountPlaceholder} aria-hidden="true" />
          ) : email ? (
            <>
              <span className={styles.accountLabel}>Signed in</span>
              <span className={styles.accountEmail}>{email}</span>
              <button
                type="button"
                className={styles.signOut}
                onClick={onSignOut}
                disabled={signingOut}
                aria-busy={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </>
          ) : (
            <a className={styles.signIn} href="/#members" onClick={close}>
              Sign in by email
            </a>
          )}
        </div>
      </div>
    </>
  );
}
