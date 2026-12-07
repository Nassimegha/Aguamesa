// src/client/api.test.ts — the client must surface the server's error words.
// A bare "400 Bad Request" once hid a broken /api/share for a whole night:
// the server's { error } names the exact fix, so requestJson carries it.
import { describe, test } from 'node:test';
import { strict as assert } from 'node:assert';
import { api } from './api';

function stubFetch(
  respond: (url: string, init?: RequestInit) => Promise<Response>
): () => void {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) =>
    respond(String(input), init)) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('api error surfacing', () => {
  test('share rejects with the server error text, not the status line', async () => {
    const restore = stubFetch(async () =>
      json(400, {
        error:
          "UserActions plugin is not enabled. To use 'runAs: \"USER\"', set 'permissions.reddit.asUser' in your devvit.json file.",
      })
    );
    try {
      await assert.rejects(
        () => api.share('2026-12-07'),
        /UserActions plugin is not enabled/
      );
    } finally {
      restore();
    }
  });

  test('a non-JSON failure falls back to path and status', async () => {
    const restore = stubFetch(
      async () => new Response('gateway exploded', { status: 500 })
    );
    try {
      await assert.rejects(
        () => api.share('2026-12-07'),
        /API \/api\/share failed: 500/
      );
    } finally {
      restore();
    }
  });

  test('share posts { dayId } and resolves the comment URL', async () => {
    let seenUrl = '';
    let seenBody: unknown;
    const restore = stubFetch(async (url, init) => {
      seenUrl = url;
      seenBody = JSON.parse(String(init?.body));
      return json(200, {
        commentUrl: 'https://www.reddit.com/r/aguamesa_dev/comments/x/_/y/',
      });
    });
    try {
      const res = await api.share('2026-12-07');
      assert.equal(seenUrl, '/api/share');
      assert.deepEqual(seenBody, { dayId: '2026-12-07' });
      assert.equal(
        res.commentUrl,
        'https://www.reddit.com/r/aguamesa_dev/comments/x/_/y/'
      );
    } finally {
      restore();
    }
  });
});
