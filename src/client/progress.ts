// src/client/progress.ts — P2
// Player mode vs Judge mode, and how places open in Player mode. Client only: nothing here
// changes scoring, the leaderboard or the streak, and the server knows nothing of it.
//
//   - Judge: every place and every level is open (for the judges and screenshots).
//   - Player: the Midnight Café is open; each next place (Café → Beach Bar → Mountain Chalet →
//     Funfair → Pirate Ship → Haunted Castle) opens with STARS_TO_UNLOCK stars in the one
//     before it (the sum of PlayerState.stars over that place's 10 levels, 30 at most).
import type { LocationId } from '../shared/types';

export type GameMode = 'player' | 'judge';

/** The island order; a place opens from the one before it. */
export const PLACE_ORDER: readonly LocationId[] = ['cafe', 'beach', 'chalet', 'fair', 'pirate', 'castle'];

export const STARS_TO_UNLOCK = 15;

/** Stars earned in a place: its levels are "<place>-01".."<place>-10" (0 to 3 stars each). */
export function starsIn(stars: Readonly<Record<string, number>>, place: LocationId): number {
  let sum = 0;
  for (const [id, n] of Object.entries(stars)) {
    if (id.startsWith(`${place}-`)) sum += Math.min(Math.max(Math.floor(n), 0), 3);
  }
  return sum;
}

/** The places the player can enter, in island order. */
export function unlockedPlaces(stars: Readonly<Record<string, number>>, mode: GameMode): LocationId[] {
  if (mode === 'judge') return [...PLACE_ORDER];
  const open: LocationId[] = [];
  for (let i = 0; i < PLACE_ORDER.length; i++) {
    const prev = PLACE_ORDER[i - 1];
    if (i === 0 || (prev !== undefined && open.includes(prev) && starsIn(stars, prev) >= STARS_TO_UNLOCK)) {
      open.push(PLACE_ORDER[i]!);
    } else break;
  }
  return open;
}

/** Where a place's key is: the place before it and the player's stars there (null = first place). */
export function unlockNeed(stars: Readonly<Record<string, number>>, place: LocationId): { prev: LocationId; have: number } | null {
  const i = PLACE_ORDER.indexOf(place);
  const prev = PLACE_ORDER[i - 1];
  if (i <= 0 || prev === undefined) return null;
  return { prev, have: Math.min(starsIn(stars, prev), STARS_TO_UNLOCK) };
}

/** Every place has 10 levels: "<place>-01".."<place>-10" (levels/*.json). */
export const LEVELS_PER_PLACE = 10;

/**
 * Player mode, tapping a place on the map: the first of its levels without a star yet
 * ("cafe-01", then "cafe-02", ...). null once all 10 have at least 1★: a free round instead.
 */
export function nextLevelToPlay(place: LocationId, stars: Readonly<Record<string, number>>): string | null {
  for (let i = 1; i <= LEVELS_PER_PLACE; i++) {
    const id = `${place}-${String(i).padStart(2, '0')}`;
    if ((stars[id] ?? 0) < 1) return id;
  }
  return null;
}

/** The place this one opens (null for the last place). */
export function nextPlace(place: LocationId): LocationId | null {
  return PLACE_ORDER[PLACE_ORDER.indexOf(place) + 1] ?? null;
}

/** Places open after the change but not before: the ones to celebrate. */
export function newlyUnlocked(
  before: Readonly<Record<string, number>>,
  after: Readonly<Record<string, number>>,
  mode: GameMode,
): LocationId[] {
  const was = unlockedPlaces(before, mode);
  return unlockedPlaces(after, mode).filter((p) => !was.includes(p));
}

// ------------------------------------------------------------------ the chosen mode (this device)
const MODE_KEY = 'aguamesa.mode';

export function savedMode(): GameMode | null {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === 'player' || v === 'judge' ? v : null;
  } catch {
    return null; // storage blocked: the "Who's playing?" page simply shows again
  }
}

export function saveMode(mode: GameMode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* not remembered, no harm */
  }
}

export function clearMode(): void {
  try {
    localStorage.removeItem(MODE_KEY);
  } catch {
    /* nothing to clear */
  }
}
