import Link from "next/link";

import { AuthNav } from "./AuthNav";
import { Wordmark } from "./Wordmark";
import styles from "./TopBar.module.css";

export function TopBar(): JSX.Element {
  return (
    <header className={styles.bar} aria-label="Site header">
      <div className={`${styles.inner} container`}>
        <Link href="/" className={styles.brand} aria-label="Cinewatch — home">
          <Wordmark size="sm" />
        </Link>
        <nav className={styles.nav} aria-label="Primary">
          <a
            className={`${styles.link} ${styles.linkSecondary}`}
            href="/#how"
          >
            How it works
          </a>
          <Link className={styles.link} href="/dashboard">Watchlist</Link>
          {/* Secondary on purpose: `.linkSecondary` carries no styling, it is
              purely the <=720px kill switch, and the nav is already full at
              three slots on a phone. The Footer link is what keeps /contact
              reachable there. */}
          <Link
            className={`${styles.link} ${styles.linkSecondary}`}
            href="/contact"
          >
            Contact
          </Link>
          <AuthNav />
        </nav>
      </div>
      <div className={styles.rule} aria-hidden="true" />
    </header>
  );
}
