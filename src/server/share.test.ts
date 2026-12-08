// src/server/share.test.ts — P3 (Task 4)
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { MemoryStore } from './memoryStore';
import { nightKey } from './redis';
import { shareNight, type CommentPoster } from './share';

const SUMMARY = {
  dayId: '2026-11-24',
  scores: [98, 100, 71, 88, 94],
  total: 451,
  tips: 152,
  streak: 12,
  freezeUsed: false,
  rank: 1,
  shareText: 'Nassime served Night #24: 451/500 · 🔥12 nights\n\n🟩🟩🟨🟨🟨',
};

function fakePoster(fail = false): CommentPoster & { calls: () => number; texts: () => string[] } {
  let calls = 0;
  const texts: string[] = [];
  return {
    calls: () => calls,
    texts: () => texts,
    submitPlayerComment: async (input) => {
      calls += 1;
      if (fail) throw new Error('reddit is down');
      texts.push(input.text);
      return { commentUrl: `https://www.reddit.com/r/test/comments/post/x/${input.postId}/` };
    },
  };
}

describe('share', () => {
  test('sharing requires a finished night', async () => {
    const store = new MemoryStore();
    const poster = fakePoster();
    const outcome = await shareNight(store, poster, '2026-11-24', 'nassime', 't3_post');
    assert.equal(outcome.ok, false);
    assert.equal(poster.calls(), 0);
  });

  test('first share posts the stored shareText, second replays the URL', async () => {
    const store = new MemoryStore();
    await store.set(nightKey('2026-11-24', 'nassime'), JSON.stringify(SUMMARY));
    const poster = fakePoster();
    const first = await shareNight(store, poster, '2026-11-24', 'nassime', 't3_post');
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.replayed, false);
    assert.ok(first.commentUrl.includes('reddit.com'));
    assert.deepEqual(poster.texts(), [SUMMARY.shareText]);
    const second = await shareNight(store, poster, '2026-11-24', 'nassime', 't3_post');
    assert.equal(second.ok, true);
    if (!second.ok) return;
    assert.equal(second.replayed, true);
    assert.equal(second.commentUrl, first.commentUrl);
    assert.equal(poster.calls(), 1);
  });

  test('regression: a UserActions refusal (missing asUser scope) surfaces verbatim and frees the retry', async () => {
    // Night #37 (real Reddit): submitComment runAs USER threw this because
    // devvit.json declared no asUser scopes. The words must reach the caller —
    // the client shows them on the result screen — and the claim must be
    // released so a retry after the fix posts exactly once.
    const store = new MemoryStore();
    await store.set(nightKey('2026-11-24', 'nassime'), JSON.stringify(SUMMARY));
    const refused: CommentPoster = {
      submitPlayerComment: async () => {
        throw new Error(
          'UserActions plugin is not enabled. To use \'runAs: "USER"\', set \'permissions.reddit.asUser: [ "PERMISSION_SCOPE_NAME" ]\' in your devvit.json file.'
        );
      },
    };
    const outcome = await shareNight(store, refused, '2026-11-24', 'nassime', 't3_post');
    assert.equal(outcome.ok, false);
    if (outcome.ok) return;
    assert.match(outcome.error, /UserActions plugin is not enabled/);
    assert.match(outcome.error, /SUBMIT_COMMENT|PERMISSION_SCOPE_NAME/);
    const poster = fakePoster();
    const retry = await shareNight(store, poster, '2026-11-24', 'nassime', 't3_post');
    assert.equal(retry.ok, true);
    if (!retry.ok) return;
    assert.equal(retry.replayed, false);
    const again = await shareNight(store, poster, '2026-11-24', 'nassime', 't3_post');
    assert.equal(again.ok, true);
    if (again.ok) assert.equal(again.replayed, true);
    assert.equal(poster.calls(), 1);
  });

  test('poster failures surface as errors and store nothing', async () => {
    const store = new MemoryStore();
    await store.set(nightKey('2026-11-24', 'nassime'), JSON.stringify(SUMMARY));
    const outcome = await shareNight(store, fakePoster(true), '2026-11-24', 'nassime', 't3_post');
    assert.equal(outcome.ok, false);
    const retry = await shareNight(store, fakePoster(), '2026-11-24', 'nassime', 't3_post');
    assert.equal(retry.ok, true);
    if (retry.ok) assert.equal(retry.replayed, false);
  });

  test('a concurrent double share posts a single comment', async () => {
    const store = new MemoryStore();
    await store.set(nightKey('2026-11-24', 'marwa'), JSON.stringify(SUMMARY));
    const inner = fakePoster();
    const slow: CommentPoster & { calls: () => number } = {
      calls: inner.calls,
      submitPlayerComment: async (input) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return inner.submitPlayerComment(input);
      },
    };
    const [first, second] = await Promise.all([
      shareNight(store, slow, '2026-11-24', 'marwa', 't3_post'),
      shareNight(store, slow, '2026-11-24', 'marwa', 't3_post'),
    ]);
    assert.equal(inner.calls(), 1);
    const ok = [first, second].find((o) => o.ok);
    const err = [first, second].find((o) => !o.ok);
    assert.ok(ok && ok.ok);
    assert.ok(err && !err.ok);
    if (!ok || !ok.ok || !err || err.ok) return;
    assert.match(err.error, /in progress/);
    const third = await shareNight(store, slow, '2026-11-24', 'marwa', 't3_post');
    assert.equal(third.ok, true);
    if (!third.ok) return;
    assert.equal(third.replayed, true);
    assert.equal(third.commentUrl, ok.commentUrl);
    assert.equal(inner.calls(), 1);
  });
});
