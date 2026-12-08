// src/server/player.ts — P3 (Task 2)
// Player profiles in Redis (player:{user} as JSON) and the playedToday
// flags derived from the recorded pours.
import type { PlayerState } from '../shared/types';
import { checkDisplayName, isLookChoice } from '../shared/profile';
import { playerKey, poursKey, type Store } from './redis';

export function defaultPlayer(username: string): PlayerState {
  return {
    username,
    serverLevel: 1,
    streak: 0,
    bestStreak: 0,
    streakFreezes: 0,
    lastPlayedDayId: null,
    tips: 0,
    stars: {},
    collection: [],
    decor: [],
    playedToday: [false, false, false, false, false],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPlayerState(value: unknown): value is PlayerState {
  if (!isRecord(value)) return false;
  const lastPlayed = value['lastPlayedDayId'];
  return (
    typeof value['username'] === 'string' &&
    typeof value['serverLevel'] === 'number' &&
    typeof value['streak'] === 'number' &&
    typeof value['bestStreak'] === 'number' &&
    typeof value['streakFreezes'] === 'number' &&
    (typeof lastPlayed === 'string' || lastPlayed === null) &&
    typeof value['tips'] === 'number' &&
    isRecord(value['stars']) &&
    Array.isArray(value['collection']) &&
    Array.isArray(value['decor']) &&
    Array.isArray(value['playedToday'])
  );
}

function parsePlayer(raw: string | undefined, username: string): PlayerState | undefined {
  if (raw === undefined) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (isPlayerState(parsed) && parsed.username === username) return withValidProfile(parsed);
  return undefined;
}

/**
 * displayName and look are optional (older profiles have neither). A broken value is
 * dropped, never the whole profile: the streak and tips must survive it.
 */
function withValidProfile(player: PlayerState): PlayerState {
  const { displayName, look, ...rest } = player;
  const name = checkDisplayName(displayName);
  return {
    ...rest,
    ...(name.ok ? { displayName: name.name } : {}),
    ...(isLookChoice(look) ? { look } : {}),
  };
}

export type ProfileOutcome = { ok: true; player: PlayerState } | { ok: false; error: string };

/** POST /profile: the chosen name (checked) and character, kept for good in player:{user}. */
export function applyProfile(player: PlayerState, body: unknown): ProfileOutcome {
  if (!isRecord(body)) return { ok: false, error: 'Expected { displayName, look }' };
  const { displayName, look } = body;
  if (!isLookChoice(look)) return { ok: false, error: "look must be 'man' or 'woman'" };
  const name = checkDisplayName(displayName);
  if (!name.ok) return name;
  return { ok: true, player: { ...player, displayName: name.name, look } };
}

/** The name to show for a player: the one they chose, else their Reddit username. */
export function shownName(player: PlayerState): string {
  return player.displayName ?? player.username;
}

/** Current streak from a raw profile, 0 when missing or corrupt. */
export function readStreak(raw: string | null, username: string): number {
  if (raw === null) return 0;
  const player = parsePlayer(raw, username);
  return player === undefined ? 0 : player.streak;
}

/** Load the profile, creating (and storing) a default one on first sight. */
export async function loadOrCreatePlayer(store: Store, username: string): Promise<PlayerState> {
  const found = parsePlayer(await store.get(playerKey(username)), username);
  if (found !== undefined) return found;
  const fresh = defaultPlayer(username);
  await store.set(playerKey(username), JSON.stringify(fresh));
  return fresh;
}

export async function savePlayer(store: Store, player: PlayerState): Promise<void> {
  await store.set(playerKey(player.username), JSON.stringify(player));
}

/** Longest decor id the shop accepts (real ids are ~20 chars; longer is junk). */
export const DECOR_ITEM_MAX_LENGTH = 64;
/** Hard cap so a broken client cannot grow the decor list without bound. */
export const DECOR_MAX_ITEMS = 100;

export type AddDecorOutcome =
  | { ok: true; player: PlayerState; added: boolean }
  | { ok: false; error: string };

/** Validates and appends a shop decor id (POST /decor/buy). Duplicates are a no-op. */
export function addDecorItem(player: PlayerState, item: unknown): AddDecorOutcome {
  if (typeof item !== 'string' || item.trim().length === 0) {
    return { ok: false, error: 'Expected { item }' };
  }
  if (item.length > DECOR_ITEM_MAX_LENGTH) {
    return { ok: false, error: `Decor id too long (max ${DECOR_ITEM_MAX_LENGTH})` };
  }
  if (player.decor.includes(item)) return { ok: true, player, added: false };
  if (player.decor.length >= DECOR_MAX_ITEMS) {
    return { ok: false, error: 'Too many decor items' };
  }
  return { ok: true, player: { ...player, decor: [...player.decor, item] }, added: true };
}

/**
 * One flag per glass of the day: true when a pour is already recorded.
 * Sized by the day's glass count (5, or 7 on saturday_rush).
 */
export async function getPlayedToday(
  store: Store,
  dayId: string,
  username: string,
  glassCount: number
): Promise<boolean[]> {
  const pours = await store.hGetAll(poursKey(dayId, username));
  return Array.from({ length: glassCount }, (_, i) => pours[String(i)] !== undefined);
}
