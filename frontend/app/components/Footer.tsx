import Link from "next/link";

import { Wordmark } from "./Wordmark";
import styles from "./Footer.module.css";

export function Footer(): JSX.Element {
  const year = new Date().getFullYear();
  return (
    <footer className={styles.footer}>
      <div className={`${styles.inner} container`}>
        <div className={styles.col}>
          <Wordmark size="sm" />
        </div>

        <div className={styles.colRight}>
          <p className={styles.disclaimer}>
            Unaffiliated with Cineplex Entertainment. No ticket sales — this is
            a notification companion only.
          </p>
          {/* `.metaDot` sits between every pair. This row is what keeps both
              /contact and /privacy reachable on a phone, where the TopBar hides
              its own Contact link and never carried a Privacy one. */}
          <div className={styles.meta}>
            <span className={styles.metaItem}>{year} Cinewatch</span>
            <span className={styles.metaDot} aria-hidden="true" />
            <Link className={styles.metaLink} href="/contact">
              Contact
            </Link>
            <span className={styles.metaDot} aria-hidden="true" />
            <Link className={styles.metaLink} href="/privacy">
              Privacy
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
