// How long every temporary message stays on screen, in one place.
// Rule: ~1.3 s for a short message, 2 s at most for one with more text, then a short fade.
// The CSS exit transitions (.hud-pop, .toast, .streak-toast, .speech-bubble, .visit__drag
// in styles.css) use MESSAGE_FADE_MS: change both together.

/** Exit fade of every temporary message (CSS transition length). */
export const MESSAGE_FADE_MS = 220;

/**
 * Score card after each glass (Perfect / Great / Good / Close / Spilled). Gone before the
 * next glass (DEFAULT_PAUSE_MS = 1400 in game/round.ts), and at once when the player presses.
 */
export const SCORE_CARD_MS = 1300;

/** "Your bar grew! · Level N" banner (title + one line). */
export const TOAST_MS = 2000;

/** Streak milestone ("7 nights! Reward unlocked: …") and "Your streak is safe" toasts. */
export const STREAK_TOAST_MS = 2000;
/** Wait after the night result screen opens before the first streak toast. */
export const STREAK_TOAST_DELAY_MS = 400;

/** Customer speech bubble: their order line or the streak line (a full sentence). */
export const SPEECH_MS = 2000;
/** Customer speech bubble: their short reaction after a pour. */
export const SPEECH_REACTION_MS = 1300;

/** Visit: the "Drag to look around" hint (also leaves on the first gesture). */
export const VISIT_DRAG_HINT_MS = 2000;
