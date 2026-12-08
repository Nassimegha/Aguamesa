// src/client/mockApi.ts — P3 (Task 1 skeleton)
// Fake /api for `npm run dev:local` (Vite, no Reddit server).
// Implements the SAME GameApi interface as src/client/api.ts, so P1/P2
// code can swap api <-> mockApi without changing call sites.
//
// What is verbatim from the contract, and what is a stub:
// - GET /api/init and POST /api/pour: payloads are VERBATIM from
//   00 §10.1 and §10.2. The pour result is always that §10.2 example
//   (score 97, level 0.775), whatever holdMs you pass — Task 1 does NOT
//   score. Real scoring is Task 2, server-side, with P1's pour.ts.
// - The other 5 endpoints have NO example payload in §10. Their values
//   below are DERIVED Task 1 stubs, kept consistent with the §10 data
//   (same dayId 2026-11-24, night #24, streak 12, and the shareText
//   example from §6.1 / §2). They are placeholders, not contract data.
//   In particular `tips` in the night summary, the leaderboard rows,
//   and the share commentUrl are invented stub values.
//
// No randomness, no Date.now(): the same call always returns the same
// data, so P1/P2 can develop against it deterministically.

import type {
  DailyService,
  LeaderboardRow,
  NightSummary,
  PlayerState,
  PourResult,
} from '../shared/types';
import { pourSequence } from '../shared/pour';
import { checkDisplayName, isLookChoice } from '../shared/profile';
import { buildShareText } from '../shared/shareText';
import type {
  GameApi,
  InitResponse,
  LevelCompleteResponse,
  PourRequestWithHolds,
  ShareResponse,
} from './api';

/** §10.1 — verbatim. */
export const mockPlayer: PlayerState = {
  username: 'nassime',
  serverLevel: 12,
  streak: 12,
  bestStreak: 15,
  streakFreezes: 1,
  lastPlayedDayId: '2026-11-23',
  tips: 340,
  stars: { 'cafe-01': 3, 'cafe-02': 2 },
  collection: ['pint', 'thimble'],
  decor: ['lamp_warm'],
  playedToday: [false, false, false, false, false],
};

/** §10.1 — verbatim. */
export const mockToday: DailyService = {
  dayId: '2026-11-24',
  night: 24,
  location: 'cafe',
  // not in §10.1: a sample community pick, so local dev shows the drink of the day
  drinkOfTheDay: 'Midnight Mocha',
  glasses: [
    { model: 'mug_giant', line: 0.78, flow: 1.0, twist: 'none', customer: 'giant' },
    { model: 'thimble', line: 0.6, flow: 0.6, twist: 'none', customer: 'fairy' },
    { model: 'goblet', line: 0.7, flow: 1.0, twist: 'steam', customer: 'ghost' },
    { model: 'tankard', line: 0.82, flow: 1.1, twist: 'tilt', customer: 'pirate' },
    { model: 'flute', line: 0.65, flow: 0.9, twist: 'layers2', customer: 'wizard' },
  ],
};

/** §10.2 — verbatim (the example request was dayId 2026-11-24, glassIndex 0, holdMs 1840). */
export const mockPourResult: PourResult = {
  score: 97,
  level: 0.775,
  overflow: false,
  crowdLine: 0.71,
  beatPercent: 82,
};

/**
 * DERIVED stub (no §10 example exists for /api/night/finish).
 * Scores/total match the §6.1 example; shareText is the 2026-12-08 shape
 * (shared/shareText.ts). `tips` (135) and `rank` (3) are stub values.
 */
export const mockNightSummary: NightSummary = {
  dayId: '2026-11-24',
  scores: [98, 100, 71, 88, 94],
  total: 451,
  tips: 135,
  streak: 12,
  freezeUsed: false,
  rank: 3,
  shareText: 'nassime served Night #24: 451/500 · 🔥12 nights\n\n🟩🟩🟨🟨🟨',
};

/** DERIVED stub (no §10 example exists for /api/leaderboard). */
export const mockLeaderboard: LeaderboardRow[] = [
  { rank: 1, username: 'nassime', total: 451, streak: 12 },
  { rank: 2, username: 'marwa', total: 432, streak: 9 },
  { rank: 3, username: 'mohamed', total: 418, streak: 12 },
];

/** DERIVED stub (no §10 example exists for /api/share). No comment is really posted. */
export const mockShareResponse: ShareResponse = {
  commentUrl: 'https://www.reddit.com/r/aguamesa_dev/comments/mock-night-24/',
};

// A mutable copy, so local dev can see playedToday change after a pour.
// The real server (Task 2, Redis) owns this state for real; here it is
// only in-memory, in this page, and resets on reload.
const playerState: PlayerState = {
  ...mockPlayer,
  stars: { ...mockPlayer.stars },
  collection: [...mockPlayer.collection],
  decor: [...mockPlayer.decor],
  playedToday: [...mockPlayer.playedToday],
};
/** Local pours of tonight's glasses (resets on reload). */
const localPours = new Map<number, PourResult>();

// The profile (name + character) stands in for Redis: it survives a reload, so local dev
// can check that a second opening asks nothing. Clear it with ?resetProfile=1.
const MOCK_PROFILE_KEY = 'aguamesa.mockServer.profile';
function loadMockProfile(): void {
  try {
    if (new URLSearchParams(globalThis.location?.search ?? '').has('resetProfile')) localStorage.removeItem(MOCK_PROFILE_KEY);
    const raw = localStorage.getItem(MOCK_PROFILE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return;
    const name = checkDisplayName('displayName' in parsed ? parsed.displayName : undefined);
    const look = 'look' in parsed ? parsed.look : undefined;
    if (name.ok && isLookChoice(look)) Object.assign(playerState, { displayName: name.name, look });
  } catch {
    // no storage (tests, private window): the mock starts without a profile
  }
}
loadMockProfile();

// Dev only: ?mockStars=cafe:4 starts the mock player with levels cafe-01..cafe-04 at 1★ (and
// nothing else in that place), to look at a bar's decor after N levels cleared.
function seedMockStars(): void {
  const spec = new URLSearchParams(globalThis.location?.search ?? '').get('mockStars');
  const m = spec ? /^([a-z]+):(\d+)$/.exec(spec) : null;
  if (!m) return;
  const [, place, count] = m;
  for (const id of Object.keys(playerState.stars)) if (id.startsWith(`${place}-`)) delete playerState.stars[id];
  for (let i = 1; i <= Math.min(10, Number(count)); i++) playerState.stars[`${place}-${String(i).padStart(2, '0')}`] = 1;
}
try {
  seedMockStars();
} catch {
  // no location (tests): nothing to seed
}

export const mockApi: GameApi = {
  init: async (): Promise<InitResponse> => ({
    player: { ...playerState, playedToday: [...playerState.playedToday] },
    today: mockToday,
  }),

  pour: async (request: PourRequestWithHolds): Promise<PourResult> => {
    // Scored for real with shared/pour.ts (same presses as the server), so
    // local play shows true numbers; crowd numbers stay the §10.2 example.
    const spec = mockToday.glasses[request.glassIndex];
    if (spec === undefined) return { ...mockPourResult };
    const stored = localPours.get(request.glassIndex);
    if (stored) return { ...stored }; // one try per glass, like the server
    const detail = pourSequence(spec, request.holds ?? [request.holdMs]);
    const result: PourResult = {
      ...mockPourResult,
      score: detail.score,
      level: Math.min(detail.level, 1),
      overflow: detail.overflow,
    };
    localPours.set(request.glassIndex, result);
    playerState.playedToday[request.glassIndex] = true;
    return { ...result };
  },

  finishNight: async (dayId: string): Promise<NightSummary> => {
    if (localPours.size < mockToday.glasses.length) return { ...mockNightSummary, dayId };
    const scores = mockToday.glasses.map((_, i) => localPours.get(i)?.score ?? 0);
    const total = scores.reduce((a, b) => a + b, 0);
    const glasses = mockToday.glasses.map((_, i) => ({ score: localPours.get(i)?.score ?? 0, overflow: localPours.get(i)?.overflow ?? false }));
    return {
      ...mockNightSummary,
      dayId,
      scores,
      total,
      tips: Math.round(total * 0.3 * (1 + Math.min(playerState.streak, 30) / 100)),
      // same builder as the server (night.ts)
      shareText: buildShareText(playerState.displayName ?? playerState.username, mockToday.night, glasses, total, playerState.streak),
    };
  },

  share: async (): Promise<ShareResponse> => ({ ...mockShareResponse }),

  leaderboard: async (): Promise<LeaderboardRow[]> =>
    mockLeaderboard.map((row) => ({ ...row })),

  completeLevel: async (
    levelId: string,
    scores: number[],
  ): Promise<LevelCompleteResponse> => {
    // Stub: fixed 2 stars. The real thresholds live in each Level's
    // `stars: [1-star total, 2-star total, 3-star total]` (P1, levels/*.json)
    // and the real server will apply them in Task 2. No formula is invented here.
    void scores;
    const stars = 2;
    playerState.stars[levelId] = stars;
    return {
      stars,
      player: { ...playerState, stars: { ...playerState.stars } },
    };
  },

  buyDecor: async (item: string): Promise<PlayerState> => {
    if (!playerState.decor.includes(item)) {
      playerState.decor.push(item);
    }
    return { ...playerState, decor: [...playerState.decor] };
  },

  saveProfile: async (displayName: string, look: 'man' | 'woman'): Promise<PlayerState> => {
    // same rule as the server (shared/profile.ts), same error words
    const name = checkDisplayName(displayName);
    if (!name.ok) throw new Error(name.error);
    Object.assign(playerState, { displayName: name.name, look });
    try {
      localStorage.setItem(MOCK_PROFILE_KEY, JSON.stringify({ displayName: name.name, look }));
    } catch {
      // no storage: kept for this page only
    }
    return { ...playerState, playedToday: [...playerState.playedToday] };
  },
};
