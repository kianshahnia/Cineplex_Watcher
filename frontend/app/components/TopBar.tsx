import Link from "next/link";

import { NOTICES } from "@/content/notices";
import { sortedNotices } from "@/lib/notices";
import { NavControls } from "./NavControls";
import { NAV_LINKS } from "./navLinks";
import { NoticeBoard } from "./NoticeBoard";
import { Wordmark } from "./Wordmark";
import styles from "./TopBar.module.css";

const CURRENT_NOTICES = sortedNotices(NOTICES);

export function TopBar(): JSX.Element {
  return (
    <header className={styles.bar} aria-label="Site header">
      <div className={`${styles.inner} container`}>
        <Link href="/" className={styles.brand} aria-label="Cinewatch — home">
          <Wordmark size="sm" />
        </Link>
        <nav className={styles.nav} aria-label="Primary">
          {/* `.linkSecondary` is the <=720px kill switch. A link may only carry
              it because it is in NAV_LINKS and therefore still reachable from
              the mobile menu — this used to be a blanket "never hide .link"
              rule, after hiding every one of them once left phone users with no
              route to their watchlist (frontend_issues #6). The rule is
              qualified now, not repealed: hide nothing the menu doesn't hold.
              Watchlist stays in the bar regardless — it is the destination
              people come back to daily and burying it behind a tap would be a
              regression dressed as a cleanup. */}
          {NAV_LINKS.map((item) => {
            const cls = item.inBar
              ? styles.link
              : `${styles.link} ${styles.linkSecondary}`;
            return item.hash ? (
              <a key={item.href} className={cls} href={item.href}>
                {item.label}
              </a>
            ) : (
              <Link key={item.href} className={cls} href={item.href}>
                {item.label}
              </Link>
            );
          })}
          <NoticeBoard notices={CURRENT_NOTICES} />
          <NavControls />
        </nav>
      </div>
      <div className={styles.rule} aria-hidden="true" />
    </header>
  );
}
