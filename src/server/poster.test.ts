// src/server/poster.test.ts — P3
// Sticky is best-effort: a sticky failure must not fail publication (that would
// orphan the post and duplicate it on retry). The Devvit client is injected, so
// these tests run with no Reddit access.
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { publishNight } from './daily';
import { MemoryStore } from './memoryStore';
import { createNightPoster, type RedditPosterClient } from './poster';

function fakeReddit(options: {
  stickyFails?: boolean;
  submitFails?: boolean;
  calls?: { submits: number; stickies: number };
}): RedditPosterClient {
  const calls = options.calls ?? { submits: 0, stickies: 0 };
  return {
    submitCustomPost: async () => {
      calls.submits += 1;
      if (options.submitFails) throw new Error('reddit is down');
      return {
        id: 't3_night',
        sticky: async () => {
          calls.stickies += 1;
          if (options.stickyFails) throw new Error('no sticky permission');
        },
      };
    },
  };
}

const NIGHT = { subredditName: 'aguamesa_dev', title: 'Night #24', dayId: '2026-11-24', night: 24 };

describe('poster', () => {
  test('sticky failure is best-effort: the post id still comes back', async () => {
    const poster = createNightPoster(fakeReddit({ stickyFails: true }));
    const posted = await poster.submitNightPost(NIGHT);
    assert.equal(posted.postId, 't3_night');
  });

  test('submit failure still propagates (daily.ts reports it)', async () => {
    const poster = createNightPoster(fakeReddit({ submitFails: true }));
    await assert.rejects(poster.submitNightPost(NIGHT), /reddit is down/);
  });

  test('a sticky failure cannot orphan or duplicate the night on retry', async () => {
    const store = new MemoryStore();
    const calls = { submits: 0, stickies: 0 };
    const poster = createNightPoster(fakeReddit({ stickyFails: true, calls }));
    const first = await publishNight(store, poster, 'aguamesa_dev', '2026-11-27');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.replayed, false);
    assert.equal(first.postId, 't3_night');
    // The post id was stored despite the sticky failure, so a retry replays it.
    const retry = await publishNight(store, poster, 'aguamesa_dev', '2026-11-27');
    assert.equal(retry.ok, true);
    if (!retry.ok) return;
    assert.equal(retry.replayed, true);
    assert.equal(retry.postId, 't3_night');
    assert.equal(calls.submits, 1);
  });
});
