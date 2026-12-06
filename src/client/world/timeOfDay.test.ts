// Day/Night on the map: which hours are Night, and how a manual choice lasts for one visit.
import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createVisitMode, isNightHour } from './timeOfDay.ts';

const at = (day: number, hour: number, minute = 0): Date => new Date(2026, 11, day, hour, minute);

test('Night runs from 19:00 to 05:59 local, Day from 06:00 to 18:59', () => {
  for (let h = 0; h < 24; h++) assert.equal(isNightHour(h), h >= 19 || h < 6, `hour ${h}`);
  assert.equal(isNightHour(5), true);
  assert.equal(isNightHour(6), false);
  assert.equal(isNightHour(18), false);
  assert.equal(isNightHour(19), true);
});

test('with no manual choice, the clock decides every time the map opens', () => {
  const visit = createVisitMode();
  assert.equal(visit.startsAtNight(at(6, 22)), true);
  assert.equal(visit.startsAtNight(at(7, 7)), false); // reopened next morning: follows the clock
  assert.equal(visit.startsAtNight(at(7, 19)), true);
});

test('a manual choice holds for the whole visit, across reopenings and boundaries', () => {
  const visit = createVisitMode();
  visit.choose(false); // Day picked at 22:00
  assert.equal(visit.startsAtNight(at(6, 22, 5)), false);
  assert.equal(visit.startsAtNight(at(6, 23, 30)), false); // map reopened later: still Day
  assert.equal(visit.startsAtNight(at(7, 20)), false); // even after the clock crossed sunrise and sunset
  visit.choose(true); // the latest press wins
  assert.equal(visit.startsAtNight(at(7, 12)), true);
});

test('a new visit forgets the manual choice and follows the local clock', () => {
  const first = createVisitMode();
  first.choose(false); // Day at 22:00
  assert.equal(first.startsAtNight(at(6, 22)), false);
  const second = createVisitMode(); // full exit, then enter again at 23:00: fresh page, fresh state
  assert.equal(second.startsAtNight(at(6, 23)), true);
  const third = createVisitMode();
  third.choose(true); // Night picked at 14:00
  assert.equal(third.startsAtNight(at(7, 15)), true);
  assert.equal(createVisitMode().startsAtNight(at(7, 15)), false); // re-entry at 15:00: Day
});

test('two visits never share a choice', () => {
  const a = createVisitMode();
  const b = createVisitMode();
  a.choose(true);
  assert.equal(b.startsAtNight(at(6, 12)), false);
});
