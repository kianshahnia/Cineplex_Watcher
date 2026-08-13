"use client";

import { useEffect, useState } from "react";

import { getMe, logout, type CurrentUser } from "@/lib/api";
import { NavMenu } from "./NavMenu";
import styles from "./TopBar.module.css";

type AuthState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  | { kind: "signed-in"; user: CurrentUser };

/**
 * The right-hand end of the TopBar: the desktop account chip and the mobile
 * menu, both fed by ONE session fetch.
 *
 * That single fetch is why they share a component. `NavMenu` needs the same
 * `getMe()` result the account chip does, and a second component calling it
 * would double the request on every page load.
 *
 * The two halves are hidden by CSS at opposite sides of the 720px breakpoint.
 * `display: none` removes an element from the accessibility tree, so the
 * duplicated email node is not an a11y problem and needs no `aria-hidden`.
 *
 * (This replaced `AuthNav`, which did the same job for the desktop chip alone.)
 */
export function NavControls(): JSX.Element {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const user = await getMe();
        if (!active) return;
        setState(user ? { kind: "signed-in", user } : { kind: "signed-out" });
      } catch {
        if (active) setState({ kind: "signed-out" });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function onSignOut(): Promise<void> {
    if (busy) return;
    setBusy(true);
    try {
      await logout();
    } catch {
      // Even if the request fails (e.g. the cookie was already gone), drop
      // the user to the signed-out view — there's nothing useful to retry.
    }
    // Full reload to clear any per-page auth state and land on the homepage.
    window.location.href = "/";
  }

  const email = state.kind === "signed-in" ? state.user.email : null;

  return (
    <>
      {/* Desktop chip — `.deskOnly` hides it <=720px, where the menu's own
          account block takes over. */}
      {state.kind === "loading" ? (
        <span
          className={`${styles.authPlaceholder} ${styles.deskOnly}`}
          aria-hidden="true"
        />
      ) : state.kind === "signed-out" ? (
        <a className={`${styles.link} ${styles.deskOnly}`} href="/#members">
          Sign in
        </a>
      ) : (
        <span className={`${styles.account} ${styles.deskOnly}`}>
          <span className={styles.accountTag}>Signed in</span>
          <span className={styles.accountRule} aria-hidden="true" />
          <span className={styles.accountEmail} title={state.user.email}>
            {state.user.email}
          </span>
          <button
            type="button"
            className={styles.signOut}
            onClick={onSignOut}
            disabled={busy}
            aria-busy={busy}
          >
            {busy ? "Signing out…" : "Sign out"}
          </button>
        </span>
      )}

      <NavMenu
        email={email}
        loading={state.kind === "loading"}
        signingOut={busy}
        onSignOut={onSignOut}
      />
    </>
  );
}
