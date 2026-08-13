/**
 * AuditoriumColumn — the brand mark grown vertical.
 *
 * A thin, purely decorative stack of seat blocks with a handful of brass seats
 * waking one at a time, so the column is quietly alive without asking for
 * attention. Built for the right-hand rail of the `/contact` page.
 *
 * It **reuses `SeatGridMark`'s vocabulary rather than wrapping it**: that
 * component is a fixed 5x3 block at a fixed aspect and takes no override beyond
 * `sm|md|lg`, so nothing there could produce a room. What carries over is the
 * unit system (`SEAT_W`, `GAP`), the corner radius ratio (0.15 x width),
 * `--silver-deep` seats and `--brass` accents — so the two read as the same
 * family.
 *
 * **Deliberately no screen, no projector cone, no gradients and no glow.** An
 * earlier version had all four; the screen arc read as a UFO hovering over the
 * page and its light spill was the loudest thing on a page whose subject is a
 * form. What is left is the part that was doing the work: an abstract block of
 * seats. Do not add them back.
 *
 * A **server component**: no state, no effects, no client JS. The wake is CSS.
 * Deliberately `aria-hidden` — there is no information here, and a screen
 * reader announcing 64 seats on a contact form would be pure noise.
 */
import styles from "./AuditoriumColumn.module.css";

// Shared with SeatGridMark. Keep them in step: the two marks appearing at
// different seat proportions on the same page is exactly what makes a set of
// graphics look accidental.
const SEAT_W = 4;
/** Square, unlike SeatGridMark's 4x3 — see the block geometry note below. */
const SEAT_H = 4;
const GAP = 2.2;
const RX = SEAT_W * 0.15;

const COLS = 4;
const SECTION_ROWS = 4;
const SECTIONS = 4;

/**
 * Every section is a 4x4 grid of square seats, which makes each block
 * **exactly square**:
 *
 *   width  = 4 * SEAT_W + 3 * GAP = 22.6
 *   height = 4 * SEAT_H + 3 * GAP = 22.6
 *
 * That equality is the shape, not a coincidence. If SEAT_W / SEAT_H / GAP /
 * COLS / SECTION_ROWS ever change, re-derive it rather than eyeballing the
 * result.
 */
const BLOCK = COLS * SEAT_W + (COLS - 1) * GAP;

/**
 * A gap with no seats, echoing the aisle rows the real seat map renders.
 *
 * The row loop already advances by `GAP` after the last row of a section, so
 * the visible aisle is `GAP + AISLE_H` = 6.6 units — three times a normal
 * inter-row gap, which is enough to separate the blocks without fragmenting
 * the column.
 */
const AISLE_H = 2 * GAP;

/**
 * The seats that light up, in the order they light, as `rowIndex-colIndex`
 * (both zero-based; `rowIndex` counts seat rows only and skips aisles).
 *
 * Rows 0-3 are section 1, 4-7 section 2, 8-11 section 3, 12-15 section 4. The
 * path wanders down and across rather than marching in a line — a regular
 * sweep reads as a loading indicator.
 *
 * **Every column index must be 0-3.** A key naming a column the row doesn't
 * have simply never renders, which is invisible in review and shows up only as
 * a missing light; the prerender check counts these rects for that reason.
 */
const WAKE_ORDER: readonly string[] = [
  "1-2",
  "5-0",
  "8-3",
  "11-1",
  "14-2",
];

const WAKE_INDEX = new Map(WAKE_ORDER.map((key, i) => [key, i]));

/**
 * Seconds between one seat waking and the next. Multiplied by the number of
 * wake seats it gives `WAKE_DURATION`, so the cycle hands off cleanly and
 * exactly one seat is ever lit — see the keyframe comment in the CSS.
 */
const WAKE_STEP = 2.2;
const WAKE_DURATION = WAKE_STEP * WAKE_ORDER.length;

/**
 * Two decimal places, applied to every emitted coordinate.
 *
 * The layout accumulates `GAP` (2.2) across sixteen rows, which is not exactly
 * representable in binary floating point — without this the viewBox ships as
 * `0 0 22.6 110.20000000000003`. Purely cosmetic in the markup, but the
 * prerendered SVG is what the geometry check reads, and a height that renders
 * differently on every arithmetic change is not something you can assert on.
 */
function r(n: number): number {
  return Math.round(n * 100) / 100;
}

interface PlacedRow {
  y: number;
  rowIndex: number;
}

function layout(): { rows: PlacedRow[]; width: number; height: number } {
  const rows: PlacedRow[] = [];
  let y = 0;
  let rowIndex = 0;

  for (let section = 0; section < SECTIONS; section += 1) {
    if (section > 0) {
      y += AISLE_H;
    }
    for (let row = 0; row < SECTION_ROWS; row += 1) {
      rows.push({ y: r(y), rowIndex });
      rowIndex += 1;
      y += SEAT_H + GAP;
    }
  }

  // `y` is sitting one inter-row gap past the last row.
  return { rows, width: r(BLOCK), height: r(y - GAP) };
}

export function AuditoriumColumn(): JSX.Element {
  const { rows, width, height } = layout();

  return (
    <svg
      className={styles.column}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {rows.map(({ y, rowIndex }) => (
        <g key={rowIndex}>
          {Array.from({ length: COLS }).map((_, col) => {
            const x = r(col * (SEAT_W + GAP));
            const wake = WAKE_INDEX.get(`${rowIndex}-${col}`);

            return (
              <g key={col}>
                <rect
                  x={x}
                  y={y}
                  width={SEAT_W}
                  height={SEAT_H}
                  rx={RX}
                  fill="var(--silver-deep)"
                />
                {/*
                  A second rect stacked on the first, rather than animating the
                  base seat's own fill. The seat therefore *lights up* and goes
                  dark again against a seat that is always there — if the brass
                  replaced the fill, a dark phase would be a hole in the block.
                */}
                {wake === undefined ? null : (
                  <rect
                    className={styles.wake}
                    x={x}
                    y={y}
                    width={SEAT_W}
                    height={SEAT_H}
                    rx={RX}
                    fill="var(--brass)"
                    style={{
                      animationDelay: `${r(wake * WAKE_STEP)}s`,
                      animationDuration: `${r(WAKE_DURATION)}s`,
                    }}
                  />
                )}
              </g>
            );
          })}
        </g>
      ))}
    </svg>
  );
}
