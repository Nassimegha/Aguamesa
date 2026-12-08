// P2 (Nassime): small drawn icons (inline SVG, rounded stroke, text colour) to
// replace emoji for the main actions (brief 02, Task 5: "no emoji as main
// icons"). Deliberately slightly irregular strokes: a chalk line, not a pictogram.
// No network request: everything is in the bundle.

const svg = (body: string, extra = ''): string =>
  `<svg class="icon${extra}" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  /** Free Play: the island with a little palm */
  island: svg('<path d="M3 17.5c2.2-2.1 5.6-3 9-3s6.8.9 9 3"/><path d="M2.5 20.5c1.6.8 3.1.8 4.7 0s3.1-.8 4.8 0 3.1.8 4.7 0 3.1-.8 4.8 0"/><path d="M12.2 15V8.6"/><path d="M12.2 8.8c-1-2.4-3.3-3.4-5.7-2.7 1.6.3 2.8 1.2 3.4 2.5"/><path d="M12.3 8.7c1.2-2.2 3.5-3 5.8-2.2-1.6.4-2.7 1.3-3.2 2.6"/><path d="M12.2 8.6c-.3-2.1.6-3.8 2.5-4.7"/>'),
  /** Levels: a hand-drawn star */
  star: svg('<path d="M12 3.2l2.5 5.3 5.7.7-4.2 3.9 1.1 5.7-5.1-2.9-5.1 2.8 1.2-5.6-4.2-4 5.8-.6z"/>'),
  /** Leaderboard: a little podium */
  podium: svg('<path d="M3.5 20.5v-6.2h5.2v6.2"/><path d="M8.7 20.5V9.8h6.6v10.7"/><path d="M15.3 20.5v-8.1h5.2v8.1"/><path d="M2.5 20.6h19"/><path d="M12 4.2l.7 1.5 1.6.2-1.2 1.1.3 1.6-1.4-.8-1.4.8.3-1.6-1.2-1.1 1.6-.2z"/>'),
  /** Shelf: a glass on a shelf */
  shelf: svg('<path d="M3 19.5h18"/><path d="M5 19.5v1.5M19 19.5v1.5"/><path d="M8 7h6.2l-.9 10.2a1.3 1.3 0 0 1-1.3 1.2H10.2a1.3 1.3 0 0 1-1.3-1.2z"/><path d="M8.5 11.2h5.3"/><path d="M15.5 9.5c1.6-.3 2.6.4 2.6 1.8 0 1.5-1.1 2.3-2.9 2.1"/>'),
  /** Drink of the day: a cocktail */
  cocktail: svg('<path d="M4.5 5h15l-7.5 8.2z"/><path d="M12 13.2v6.3"/><path d="M8.3 19.8h7.4"/><path d="M15.8 3.2l-2.3 4.7"/><circle cx="16.6" cy="7.3" r="1.6"/>'),
  /** Server level: a steaming cup */
  cup: svg('<path d="M5 10h11v4.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5z"/><path d="M16 11.2h1.3a2.3 2.3 0 0 1 0 4.6H16"/><path d="M8.5 7.2c-.6-.9.6-1.6 0-2.6M12 7.2c-.6-.9.6-1.6 0-2.6"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.3M12 18.9v2.3M2.8 12h2.3M18.9 12h2.3M5.5 5.5l1.6 1.6M16.9 16.9l1.6 1.6M5.5 18.5l1.6-1.6M16.9 7.1l1.6-1.6"/>'),
  moon: svg('<path d="M19.6 14.6A8 8 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2z"/><path d="M16.8 4.2l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4z"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7"/><path d="M12 14.6v2"/>'),
  /** reactions in the Visit panel */
  happy: svg('<circle cx="12" cy="12" r="8.6"/><path d="M8 13.4c1 2.1 2.4 3.1 4 3.1s3-1 4-3.1"/><path d="M8.8 9.6h.1M15.1 9.6h.1" stroke-width="2.6"/>'),
  meh: svg('<circle cx="12" cy="12" r="8.6"/><path d="M8.4 15.2c2.3-.6 4.9-.6 7.2 0"/><path d="M8.8 9.8h.1M15.1 9.8h.1" stroke-width="2.6"/>'),
  splash: svg('<path d="M12 3.5c3 4 5 6.8 5 9.6a5 5 0 0 1-10 0c0-2.8 2-5.6 5-9.6z"/><path d="M4 9.2l-1.3-1.5M20 9.2l1.3-1.5M5.3 4.8l-.6-1.6M18.7 4.8l.6-1.6"/>'),
  dice: svg('<rect x="4" y="4" width="16" height="16" rx="3.2"/><path d="M8.5 8.5h.1M15.5 15.5h.1M15.5 8.5h.1M8.5 15.5h.1M12 12h.1" stroke-width="2.8"/>'),
  play: svg('<path d="M8 5.5v13l10.2-6.5z" fill="currentColor" stroke-width="1.6"/>'),
  pencil: svg('<path d="M4.5 19.5l1-4.4L15.9 4.7a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.9 18.5z"/><path d="M13.9 6.7l3.4 3.4"/>'),
} satisfies Record<string, string>;
