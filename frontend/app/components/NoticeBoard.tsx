"use client";

import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type AnimationEvent,
  type MouseEvent,
  type PointerEvent,
  type SyntheticEvent,
} from "react";

import {
  READ_NOTICES_KEY,
  decodeReadIds,
  encodeReadIds,
  opensByItself,
  unreadCount,
  type Notice,
} from "@/lib/notices";
import { formatReleaseDate } from "@/lib/releases";
import { lockPageScroll } from "@/lib/scrollLock";
import styles from "./NoticeBoard.module.css";

/** Safety net for the close animation: `animationend` never fires if the
 *  animation is skipped (a hidden tab, or a style that failed to load). Longer
 *  than `cardOut` in the module CSS. */
const CLOSE_FALLBACK_MS = 400;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

interface Props {
  /** Newest first. */
  notices: Notice[];
}

function readStoredIds(): string[] {
  try {
    return decodeReadIds(window.localStorage.getItem(READ_NOTICES_KEY));
  } catch {
    // Storage disabled. Showing a notice twice beats never showing it.
    return [];
  }
}

/**
 * The envelope in the top bar and the notices behind it.
 *
 * An unread notice opens by itself on the home page. Everywhere else the
 * envelope shakes a few times and keeps a dot until it is opened. The card
 * grows out of the envelope and goes back into it, which is what shows a
 * visitor where to find the notice again.
 *
 * A notice counts as read when the card closes, not when it opens, so
 * reloading the page or leaving it with the card still up shows it again.
 *
 * A native `<dialog>` opened with `showModal()`, built like `SignInDialog`:
 * every close (×, Escape, the backdrop) ends in the native `close` event, and
 * `handleClosed` is the one place that marks the notices read and returns
 * focus.
 */
export function NoticeBoard({ notices }: Props): JSX.Element | null {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const contentId = useId();

  // Zero until storage has been read, so the server's markup and the first
  // client render agree and a read notice never flashes as new.
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  // The envelope's small bounce as the card lands back in it.
  const [received, setReceived] = useState(false);

  const openerRef = useRef<HTMLElement | null>(null);
  const closingRef = useRef(false);
  const fallbackRef = useRef<number | null>(null);
  // A backdrop click counts only if the press also began on the backdrop, so
  // selecting text and releasing outside the card doesn't close it.
  const pressOnBackdropRef = useRef(false);

  useEffect(() => {
    const count = unreadCount(notices, readStoredIds());
    setUnread(count);
    if (opensByItself(pathname, count)) setOpen(true);
  }, [notices, pathname]);

  const clearFallback = useCallback((): void => {
    if (fallbackRef.current !== null) {
      window.clearTimeout(fallbackRef.current);
      fallbackRef.current = null;
    }
  }, []);
  useEffect(() => clearFallback, [clearFallback]);

  /**
   * Point the card's animations at the envelope. The card is centred in the
   * viewport, so the offset comes from the viewport's centre; measuring the
   * card would read it mid-animation.
   */
  const aimAtEnvelope = useCallback((): void => {
    const dialog = dialogRef.current;
    const box = triggerRef.current?.getBoundingClientRect();
    if (!dialog || !box) return;
    const dx = box.left + box.width / 2 - document.documentElement.clientWidth / 2;
    const dy = box.top + box.height / 2 - window.innerHeight / 2;
    dialog.style.setProperty("--dx", `${Math.round(dx)}px`);
    dialog.style.setProperty("--dy", `${Math.round(dy)}px`);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || dialog.open) return;
    const active = document.activeElement;
    openerRef.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    aimAtEnvelope();
    dialog.showModal();
    // The text, not the ×: a card that opened by itself should not greet the
    // visitor with a focus ring on its close button.
    contentRef.current?.focus();
  }, [open, aimAtEnvelope]);

  // Keyed on `open`, so the release also runs on unmount.
  useEffect(() => {
    if (!open) return;
    return lockPageScroll();
  }, [open]);

  function requestClose(): void {
    const dialog = dialogRef.current;
    if (!dialog?.open || closingRef.current) return;
    // The module turns the animations off under reduced motion, so there is
    // nothing to wait for.
    if (window.matchMedia(REDUCED_MOTION).matches) {
      dialog.close();
      return;
    }
    aimAtEnvelope();
    closingRef.current = true;
    setClosing(true);
    fallbackRef.current = window.setTimeout(() => {
      fallbackRef.current = null;
      dialogRef.current?.close();
    }, CLOSE_FALLBACK_MS);
  }

  function handleClosed(): void {
    clearFallback();
    closingRef.current = false;
    setClosing(false);
    setOpen(false);
    setUnread(0);
    setReceived(true);
    try {
      window.localStorage.setItem(READ_NOTICES_KEY, encodeReadIds(notices));
    } catch (err) {
      // Storage disabled or full. The notice opens again on the next visit.
      console.warn("Could not store the read notices", err);
    }
    const opener = openerRef.current;
    openerRef.current = null;
    (opener?.isConnected ? opener : triggerRef.current)?.focus({ preventScroll: true });
  }

  function handleCancel(event: SyntheticEvent<HTMLDialogElement>): void {
    // Escape. Take over so the close can animate. If the browser refuses the
    // cancel, it closes natively and `handleClosed` still runs.
    event.preventDefault();
    requestClose();
  }

  function handleAnimationEnd(event: AnimationEvent<HTMLDialogElement>): void {
    // The open animation ends here too; only a running close counts.
    if (event.target === event.currentTarget && closingRef.current) {
      dialogRef.current?.close();
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDialogElement>): void {
    pressOnBackdropRef.current = event.target === event.currentTarget;
  }

  function handleClick(event: MouseEvent<HTMLDialogElement>): void {
    // `.panel` fills the dialog's padding box, so only the backdrop has the
    // dialog itself as its target.
    if (event.target === event.currentTarget && pressOnBackdropRef.current) {
      requestClose();
    }
    pressOnBackdropRef.current = false;
  }

  if (notices.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        data-unread={unread > 0 ? "" : undefined}
        data-open={open && !closing ? "" : undefined}
        aria-label={unread > 0 ? `Notices, ${unread} unread` : "Notices"}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <span
          className={styles.envelope}
          data-received={received ? "" : undefined}
          onAnimationEnd={() => setReceived(false)}
          aria-hidden="true"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="7" width="18" height="12.5" rx="1.75" />
            <path className={styles.flap} d="M3.6 7.6 L12 13.8 L20.4 7.6" />
          </svg>
          <span className={styles.dot} />
        </span>
      </button>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        data-closing={closing ? "" : undefined}
        aria-labelledby={titleId}
        aria-describedby={contentId}
        onCancel={handleCancel}
        onClose={handleClosed}
        onAnimationEnd={handleAnimationEnd}
        onPointerDown={handlePointerDown}
        onClick={handleClick}
      >
        <div className={styles.panel}>
          <h2 id={titleId} className={styles.title}>
            {notices.length === 1 ? "Notice" : "Notices"}
          </h2>

          <div ref={contentRef} id={contentId} className={styles.list} tabIndex={-1}>
            {notices.map((notice) => (
              <article key={notice.id} className={styles.notice}>
                <h3 className={styles.heading}>{notice.title}</h3>
                {notice.body.map((paragraph) => (
                  <p key={paragraph} className={styles.body}>
                    {paragraph}
                  </p>
                ))}
                <p className={styles.posted}>Posted {formatReleaseDate(notice.postedOn)}</p>
              </article>
            ))}
          </div>

          {/* Last in DOM order so the text is read first; placed top-right. */}
          <button type="button" className={styles.close} aria-label="Close" onClick={requestClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M2 2 L12 12 M12 2 L2 12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </dialog>
    </>
  );
}
