import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { publishNight } from '../daily';
import { todayDayId } from '../dates';
import { pickAndStoreDrink } from '../drink';
import { createNightPoster } from '../poster';
import type { Store } from '../redis';
import { createDrinkComments } from '../social';

export const menu = new Hono();

const store: Store = redis;
const poster = createNightPoster();
const drinkComments = createDrinkComments();

menu.post('/publish-now', async (c) => {
  // Mod-only "Publish tonight's night now" (brief T3 pitfall): never wait for
  // midnight to test the nightly post.
  const dayId = todayDayId();
  const outcome = await publishNight(store, poster, context.subredditName, dayId);
  if (!outcome.ok) {
    console.error(`[aguamesa] publish-now failed for ${dayId}: ${outcome.error}`);
    return c.json<UiResponse>({ showToast: `Publish failed: ${outcome.error}` }, 200);
  }
  return c.json<UiResponse>(
    {
      showToast:
        `Night #${outcome.night} published` +
        `${outcome.fromFallback ? ' (fallback content)' : ''}` +
        `${outcome.replayed ? ' (already existed)' : ''}`,
    },
    200
  );
});

menu.post('/drink-pick', async (c) => {
  // Mod-only, on a nightly post: validate the top !drink proposal as
  // the next day's drink (brief T5.2). Run it on yesterday's post before
  // (or after — the overlay applies on read) today's publish.
  const postId = context.postId;
  if (postId === undefined) {
    return c.json<UiResponse>({ showToast: 'Use this on a nightly post' }, 200);
  }
  const outcome = await pickAndStoreDrink(store, drinkComments, postId);
  if (!outcome.ok) {
    return c.json<UiResponse>({ showToast: outcome.error }, 200);
  }
  return c.json<UiResponse>(
    { showToast: `Drink of the day: ${outcome.candidate.text} (+${outcome.candidate.score})` },
    200
  );
});
