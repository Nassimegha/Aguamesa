// src/client/api.ts — P3 (Task 1 skeleton)
// Typed client for every endpoint in contract 00 §6.2.
// Talks to the real Devvit server with plain fetch('/api/...').
// In local Vite dev (npm run dev:local, no Reddit server) use mockApi.ts
// instead — see src/client/main.ts. The two files share the GameApi
// interface, so P1/P2 code can swap them without changing call sites.
//
// No scoring here: the client sends only holdMs (PourRequest) and the
// server returns the score. Real scoring is Task 2, server-side, with
// P1's src/shared/pour.ts.

import type {
  DailyService,
  LeaderboardRow,
  NightSummary,
  PlayerState,
  PourRequest,
  PourResult,
} from '../shared/types';

export interface InitResponse {
  player: PlayerState;
  today: DailyService;
}

export interface ShareResponse {
  commentUrl: string;
}

export interface LevelCompleteResponse {
  stars: number;
  player: PlayerState;
}

export type LeaderboardScope = 'day' | 'all';

/**
 * PourRequest (§6.1) plus `holds`: one entry per press for layered drinks
 * (layers2/3). The server scores the presses one by one with shared/pour.ts.
 */
export type PourRequestWithHolds = PourRequest & { holds?: number[] };

/** One typed method per §6.2 endpoint. Implemented by api.ts (real) and mockApi.ts (stub). */
export interface GameApi {
  /** GET /api/init — called when the post opens. */
  init(): Promise<InitResponse>;
  /** POST /api/pour — one try per glass per day; server refuses a replay. */
  pour(request: PourRequestWithHolds): Promise<PourResult>;
  /** POST /api/night/finish — after the 5th glass. */
  finishNight(dayId: string): Promise<NightSummary>;
  /** POST /api/share — posts the result comment as the player (Task 4). */
  share(dayId: string): Promise<ShareResponse>;
  /** GET /api/leaderboard?scope=day|all — top 50 + the player. */
  leaderboard(scope: LeaderboardScope): Promise<LeaderboardRow[]>;
  /** POST /api/level/complete — Levels mode, server-recalculated. */
  completeLevel(levelId: string, scores: number[], holds?: number[][]): Promise<LevelCompleteResponse>;
  /** POST /api/decor/buy — returns the updated player. */
  buyDecor(item: string): Promise<PlayerState>;
  /**
   * POST /api/profile — the chosen name and character, kept server-side (Redis) for good:
   * localStorage is wiped on every app update and stays on one device.
   */
  saveProfile(displayName: string, look: 'man' | 'woman'): Promise<PlayerState>;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    // The server answers failures as { error: string }: surface its words, not
    // just the status — a bare "400 Bad Request" once hid a broken share for
    // a whole night (the server error names the exact fix).
    let detail: string | undefined;
    try {
      const body: unknown = await res.json();
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
        detail = body.error;
      }
    } catch {
      // Non-JSON error body: fall through to the status line.
    }
    throw new Error(detail ?? `API ${path} failed: ${res.status} ${res.statusText}`);
  }
  return (await res.json()) as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return requestJson<T>(path, { method: 'POST', body: JSON.stringify(body) });
}

export const api: GameApi = {
  init: () => requestJson<InitResponse>('/api/init'),

  pour: (request: PourRequestWithHolds) => postJson<PourResult>('/api/pour', request),

  finishNight: (dayId: string) =>
    postJson<NightSummary>('/api/night/finish', { dayId }),

  share: (dayId: string) => postJson<ShareResponse>('/api/share', { dayId }),

  leaderboard: (scope: LeaderboardScope) =>
    requestJson<LeaderboardRow[]>(`/api/leaderboard?scope=${scope}`),

  // `holds` = the presses of each glass: the server re-scores the level from them.
  completeLevel: (levelId: string, scores: number[], holds?: number[][]) =>
    postJson<LevelCompleteResponse>('/api/level/complete', { levelId, scores, holds }),

  buyDecor: (item: string) => postJson<PlayerState>('/api/decor/buy', { item }),

  saveProfile: (displayName: string, look: 'man' | 'woman') =>
    postJson<PlayerState>('/api/profile', { displayName, look }),
};
