/**
 * Service notices: outages and other things a visitor should know right now.
 * An unread one opens over the home page once per browser, and stays behind the
 * envelope in the top bar on every page.
 *
 * To post one, add an object with a new `id`. To take one down, delete it. With
 * the list empty the envelope is not rendered at all. Either way, rebuild
 * `frontend`; nothing else needs a restart.
 *
 * Say what is broken, since when, and what still works. Strings hold no markup.
 */

import type { Notice } from "../lib/notices";

export const NOTICES: Notice[] = [
  {
    id: "2026-12-24-cineplex-block",
    postedOn: "2026-12-24",
    title: "Cineplex is blocking our requests",
    body: [
      "Cineplex has been blocking requests from Cinewatch since 8:30 AM on December 24. Until this is fixed, movies and seat maps may not load, and seat alerts are paused.",
      "Your watches are saved. We are actively working on a fix. Thank you for being patient.",
    ],
  },
];
