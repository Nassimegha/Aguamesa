// src/server/routes/api.ts — P3 (Task 2: real /init, /pour, /level/complete)
// MERGED version: this REPLACES the template's counter router.
// Template mounts this router at /api in src/server/index.ts
// (app.route('/api', api)), so routes here are '/init', '/pour', etc.
// — NOT '/api/init'. Do not add the /api prefix here.
//
// Task 1 stubbed all 7 endpoints from contract 00 §6.2; Tasks 2-4 made
// them real (Redis, server score, streaks, leaderboards, share, flair).
// /decor/buy persists but is free: prices are not in the contract, and
// decor is first on the cut list (§12).
// Types live in src/shared/types.ts (verbatim §6.1).
import { Hono } from 'hono';
import type { Context as HonoContext } from 'hono';
import { context, redis } from '@devvit/web/server';
import { resolvePostDay } from '../content';
import { liveDrinkForDay, withLiveDrink } from '../drink';
import { refreshFlair } from '../flair';
import { getLeaderboard, type BoardScope } from '../leaderboard';
import { finishNight } from '../night';
import { checkRateLimit, type RateLimit } from '../rateLimit';
import { shareNight } from '../share';
import { createCommentPoster, createFlairSetter } from '../social';
import { getLevel, scoreLevel, starsForTotal } from '../levels';
import { addDecorItem, applyProfile, getPlayedToday, loadOrCreatePlayer, savePlayer } from '../player';
import type { Store } from '../redis';
import { pourGlass } from '../score';

// Devvit's client satisfies Store structurally; this line fails the type
// check if the two ever drift apart.
const store: Store = redis;
const commentPoster = createCommentPoster();
const flairSetter = createFlairSetter();

export const api = new Hono();

/**
 * Per-user, per-minute budgets (Task 6). Generous for real play — 5
 * pours plus retries and double taps fit easily — tight enough to blunt
 * farms and stuck retry loops. Logged-out traffic skips this: every
 * route 401s it anyway.
 */
const RATE_LIMITS: Record<string, RateLimit> = {
  '/init': { limit: 60, windowSec: 60 },
  '/pour': { limit: 30, windowSec: 60 },
  '/night/finish': { limit: 10, windowSec: 60 },
  '/share': { limit: 5, windowSec: 60 },
  '/leaderboard': { limit: 60, windowSec: 60 },
  '/level/complete': { limit: 30, windowSec: 60 },
  '/decor/buy': { limit: 30, windowSec: 60 },
  '/profile': { limit: 10, windowSec: 60 },
};

api.use(async (c, next) => {
  const username = loggedInUser();
  const route = c.req.path.replace(/^\/api/, '');
  const rule = RATE_LIMITS[route];
  if (username !== undefined && rule !== undefined) {
    const check = await checkRateLimit(store, username, route, rule);
    if (!check.allowed) {
      return c.json({ error: 'Too many requests, slow down a little' }, 429);
    }
  }
  await next();
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function readBody(c: HonoContext): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return undefined;
  }
}

function loggedInUser(): string | undefined {
  return context.username;
}



/** GET /init — real: profile from Redis, day from the post. */
api.get('/init', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const day = resolvePostDay(context.postData);
  const player = await loadOrCreatePlayer(store, username);
  const playedToday = await getPlayedToday(store, day.dayId, username, day.glasses.length);
  const today = withLiveDrink(day, await liveDrinkForDay(store, day.dayId));
  return c.json({ player: { ...player, playedToday }, today });
});

/** POST /pour — real: server score, one try per glass (replay = stored). */
api.post('/pour', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const body = await readBody(c);
  if (!isRecord(body)) {
    return c.json({ error: 'Expected a PourRequest: { dayId, glassIndex, holdMs }' }, 400);
  }
  const { dayId, glassIndex, holdMs, holds } = body;
  if (typeof dayId !== 'string' || typeof glassIndex !== 'number' || typeof holdMs !== 'number') {
    return c.json({ error: 'Expected a PourRequest: { dayId, glassIndex, holdMs, holds? }' }, 400);
  }
  if (holds !== undefined && !(Array.isArray(holds) && holds.every((h): h is number => typeof h === 'number'))) {
    return c.json({ error: 'holds must be an array of numbers (one per press)' }, 400);
  }
  const day = resolvePostDay(context.postData);
  // Layered drinks (layers2/3) send one press per line in `holds`: the server
  // scores them press by press, exactly like the client (shared/pour.ts).
  const outcome = await pourGlass(store, day, { username, dayId, glassIndex, holdMs, holds });
  if (!outcome.ok) {
    return c.json({ error: outcome.error }, 400);
  }
  return c.json(outcome.result);
});

/** POST /night/finish — real: totals, tips, streak, rank, shareText. */
api.post('/night/finish', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const body = await readBody(c);
  if (!isRecord(body) || typeof body['dayId'] !== 'string') {
    return c.json({ error: 'Expected { dayId }' }, 400);
  }
  const day = resolvePostDay(context.postData);
  if (body['dayId'] !== day.dayId) {
    return c.json({ error: `Stale day: post plays ${day.dayId}` }, 400);
  }
  const player = await loadOrCreatePlayer(store, username);
  const outcome = await finishNight(store, day, username, player);
  if (!outcome.ok) {
    return c.json({ error: outcome.error }, 400);
  }
  // Flair is best-effort: it must never fail a finished night.
  const fresh = await loadOrCreatePlayer(store, username);
  const flair = await refreshFlair(flairSetter, context.subredditName, fresh);
  if (!flair.ok) {
    console.error(`[aguamesa] flair refresh failed for ${username}: ${flair.error}`);
  }
  return c.json(outcome.summary);
});

/** POST /share — real: posts the score comment as the player, once per night. */
api.post('/share', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    console.error('[aguamesa] share failed: login required');
    return c.json({ error: 'Login required' }, 401);
  }
  const body = await readBody(c);
  if (!isRecord(body) || typeof body['dayId'] !== 'string') {
    console.error(`[aguamesa] share failed for ${username}: malformed body`);
    return c.json({ error: 'Expected { dayId }' }, 400);
  }
  const day = resolvePostDay(context.postData);
  if (body['dayId'] !== day.dayId) {
    console.error(
      `[aguamesa] share failed for ${username}: stale day (client ${body['dayId']}, post plays ${day.dayId})`
    );
    return c.json({ error: `Stale day: post plays ${day.dayId}` }, 400);
  }
  const postId = context.postId;
  if (postId === undefined) {
    console.error(`[aguamesa] share failed for ${username} on ${day.dayId}: no post id in context`);
    return c.json({ error: 'Share from inside the nightly post' }, 400);
  }
  const outcome = await shareNight(store, commentPoster, day.dayId, username, postId);
  if (!outcome.ok) {
    // Log every failure: `devvit logs` was silent for a whole broken night
    // because this route only ever answered JSON.
    console.error(`[aguamesa] share failed for ${username} on ${day.dayId}: ${outcome.error}`);
    return c.json({ error: outcome.error }, 400);
  }
  return c.json({ commentUrl: outcome.commentUrl });
});

/** GET /leaderboard?scope=day|all — real: top 50 plus the caller. */
api.get('/leaderboard', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const scopeParam = c.req.query('scope');
  if (scopeParam !== undefined && scopeParam !== 'day' && scopeParam !== 'all') {
    return c.json({ error: 'Expected scope=day or scope=all' }, 400);
  }
  const scope: BoardScope = scopeParam === 'all' ? 'all' : 'day';
  const day = resolvePostDay(context.postData);
  return c.json(await getLeaderboard(store, scope, day.dayId, username));
});

/**
 * POST /level/complete — { levelId, scores, holds }. The server re-scores
 * every glass from `holds` (the presses, like /pour) with shared/pour.ts and
 * ignores the client's `scores` (kept in the body for §6.2 compatibility).
 * Stars come from the level's own thresholds (shared/levelCatalog.ts).
 */
api.post('/level/complete', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const body = await readBody(c);
  if (!isRecord(body) || typeof body['levelId'] !== 'string') {
    return c.json({ error: 'Expected { levelId, scores: number[], holds: number[][] }' }, 400);
  }
  const levelId = body['levelId'];
  const level = getLevel(levelId);
  if (level === undefined) {
    return c.json({ error: `Unknown level ${levelId}` }, 404);
  }
  const scored = scoreLevel(level, body['holds']);
  if (!scored.ok) {
    return c.json({ error: scored.error }, 400);
  }
  const total = scored.scores.reduce((sum, s) => sum + s, 0);
  const stars = starsForTotal(level, total);
  const player = await loadOrCreatePlayer(store, username);
  const best = Math.max(player.stars[levelId] ?? 0, stars);
  const updated = { ...player, stars: { ...player.stars, [levelId]: best } };
  await savePlayer(store, updated);
  return c.json({ stars, player: updated });
});

/**
 * POST /profile — { displayName, look }: the name and character the player chose,
 * stored in player:{user} for good (localStorage is wiped on every app update and
 * does not follow the player to another device). The name rule is shared/profile.ts.
 */
api.post('/profile', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const player = await loadOrCreatePlayer(store, username);
  const outcome = applyProfile(player, await readBody(c));
  if (!outcome.ok) {
    return c.json({ error: outcome.error }, 400);
  }
  await savePlayer(store, outcome.player);
  return c.json(outcome.player);
});

/** POST /decor/buy — persisted, but free: decor prices are not in the contract (§12 cut list). */
api.post('/decor/buy', async (c) => {
  const username = loggedInUser();
  if (username === undefined) {
    return c.json({ error: 'Login required' }, 401);
  }
  const body = await readBody(c);
  if (!isRecord(body)) {
    return c.json({ error: 'Expected { item }' }, 400);
  }
  const player = await loadOrCreatePlayer(store, username);
  const outcome = addDecorItem(player, body['item']);
  if (!outcome.ok) {
    return c.json({ error: outcome.error }, 400);
  }
  if (!outcome.added) return c.json(outcome.player);
  await savePlayer(store, outcome.player);
  return c.json(outcome.player);
});
