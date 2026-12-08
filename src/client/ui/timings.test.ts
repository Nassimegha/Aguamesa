// Temporary messages stay short: the rule in ui/timings.ts.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { DEFAULT_PAUSE_MS } from '../game/round.ts';
import * as t from './timings.ts';

test('the score card starts leaving before the next glass', () => {
  assert.ok(t.SCORE_CARD_MS < DEFAULT_PAUSE_MS);
});

test('no message stays more than 2 s, and the fade is 200 to 250 ms', () => {
  for (const ms of [t.SCORE_CARD_MS, t.TOAST_MS, t.STREAK_TOAST_MS, t.SPEECH_MS, t.SPEECH_REACTION_MS, t.VISIT_DRAG_HINT_MS]) {
    assert.ok(ms > 0 && ms <= 2000, `${ms} ms`);
  }
  assert.ok(t.MESSAGE_FADE_MS >= 200 && t.MESSAGE_FADE_MS <= 250);
});
