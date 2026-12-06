// src/server/daily.ts — P3 (Task 3)
// The Service du Jour publisher. The Devvit scheduler (devvit.json:
// daily-night at 00:00 UTC) and the mod menu item "Publier la nuit
// maintenant" both call publishNight().
//
//   - known dayId → the content/days/<dayId>.json DailyService
//   - unknown dayId → the deterministic seeded fallback in fallback.ts
//     (same dayId always builds the same night; playing uses it too),
//     so the game never has an empty day
//   - publishing is idempotent per day: a second call returns the stored
//     post id without creating another post
import type { DailyService, LocationId } from '../shared/types';
import { getDay } from './content';
import { addDays, isDayId } from './dates';
import { fallbackDay } from './fallback';
// Re-exported so existing importers keep working; the implementation lives
// in fallback.ts, shared with content.ts (no circular import).
export { fallbackDay, fallbackNight } from './fallback';
import { dayDrinkKey, liveDrinkForDay, pickedDrinkForPost } from './drink';
import type { Store } from './redis';

const PLACE_NAMES: Record<LocationId, string> = {
  cafe: 'the Midnight Café',
  beach: 'the Beach Bar',
  chalet: 'the Mountain Chalet',
  fair: 'the Funfair',
  pirate: 'the Pirate Ship',
  castle: 'the Haunted Castle',
};

const SPECIAL_TAGS: Record<NonNullable<DailyService['special']>, string> = {
  blind_friday: ' · Blind Friday',
  saturday_rush: ' · Saturday Rush',
  sunday_boss: ' · Sunday Boss',
};

/** `Night #37 at the Midnight Café · Saturday Rush` (English: the feed, the judges, everyone). */
export function nightPostTitle(night: number, location?: LocationId, special?: DailyService['special']): string {
  const where = location ? ` at ${PLACE_NAMES[location]}` : '';
  const tag = special ? SPECIAL_TAGS[special] : '';
  return `Night #${night}${where}${tag} · one pour each, stop on the line`;
}

export function nightPostKey(dayId: string): string {
  return `day:${dayId}:post`;
}

/** Atomic publish guard: incrBy wins for exactly one concurrent publisher. */
export function nightClaimKey(dayId: string): string {
  return `day:${dayId}:post:claim`;
}

/** A claim never wedges its day: after this long a stuck claim can be re-taken. */
export const PUBLISH_CLAIM_TTL_SEC = 300;

/** Minimal Reddit surface publishNight needs (faked in tests). */
export type NightPoster = {
  submitNightPost(input: {
    subredditName: string;
    title: string;
    dayId: string;
    night: number;
    /** Pinned in postData too, so the inline splash paints tonight with no request. */
    location?: LocationId;
    special?: DailyService['special'];
    glasses?: number;
  }): Promise<{ postId: string }>;
};

export type PublishOutcome =
  | {
      ok: true;
      postId: string;
      night: number;
      fromFallback: boolean;
      replayed: boolean;
      drinkOfTheDay: string | undefined;
    }
  | { ok: false; error: string };

export function resolveDayForPost(dayId: string): { day: DailyService; fromFallback: boolean } {
  const known = getDay(dayId);
  if (known !== undefined) return { day: known, fromFallback: false };
  return { day: fallbackDay(dayId), fromFallback: true };
}

// ---------- publisher ----------

export async function publishNight(
  store: Store,
  poster: NightPoster,
  subredditName: string,
  dayId: string
): Promise<PublishOutcome> {
  if (subredditName.length === 0) return { ok: false, error: 'Missing subreddit name' };
  // A bad targetDayId must never become a junk post players open (it would pin a
  // dayId the game cannot play, so publishing and playing would disagree).
  if (!isDayId(dayId)) return { ok: false, error: `Not a real day: ${dayId}` };
  const existing = await store.get(nightPostKey(dayId));
  if (existing !== undefined && existing.length > 0) {
    const { day, fromFallback } = resolveDayForPost(dayId);
    return {
      ok: true,
      postId: existing,
      night: day.night,
      fromFallback,
      replayed: true,
      drinkOfTheDay: await liveDrinkForDay(store, dayId),
    };
  }
  // Atomic claim: two concurrent publishers (mod double-click, install racing the
  // scheduler) must not post twice. incrBy is atomic on Redis and MemoryStore alike.
  const claim = await store.incrBy(nightClaimKey(dayId), 1);
  if (claim !== 1) {
    // Lost the race: re-read, the winner may already be done.
    const winner = await store.get(nightPostKey(dayId));
    if (winner !== undefined && winner.length > 0) {
      const { day, fromFallback } = resolveDayForPost(dayId);
      return {
        ok: true,
        postId: winner,
        night: day.night,
        fromFallback,
        replayed: true,
        drinkOfTheDay: await liveDrinkForDay(store, dayId),
      };
    }
    return { ok: false, error: 'Publication already in progress, retry in a bit' };
  }
  await store.expire(nightClaimKey(dayId), PUBLISH_CLAIM_TTL_SEC).catch(() => undefined);
  const { day, fromFallback } = resolveDayForPost(dayId);
  let postId: string;
  try {
    const posted = await poster.submitNightPost({
      subredditName,
      title: nightPostTitle(day.night, day.location, day.special),
      dayId: day.dayId,
      night: day.night,
      location: day.location,
      ...(day.special ? { special: day.special } : {}),
      glasses: day.glasses.length,
    });
    postId = posted.postId;
  } catch (error) {
    // Release the claim: the failure is poster's, a retry may publish.
    await store.set(nightClaimKey(dayId), '0');
    return { ok: false, error: `Post creation failed: ${String(error)}` };
  }
  await store.set(nightPostKey(dayId), postId);
  // Carry yesterday's mod-picked drink into the new day (T5.2). Without
  // a pick, the content default stands.
  let drinkOfTheDay: string | undefined;
  const yesterday = addDays(dayId, -1);
  if (yesterday !== undefined) {
    const yesterdayPost = await store.get(nightPostKey(yesterday));
    if (yesterdayPost !== undefined) {
      drinkOfTheDay = await pickedDrinkForPost(store, yesterdayPost);
    }
  }
  if (drinkOfTheDay !== undefined) {
    await store.set(dayDrinkKey(dayId), drinkOfTheDay);
  }
  return { ok: true, postId, night: day.night, fromFallback, replayed: false, drinkOfTheDay };
}
