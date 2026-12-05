// Installing the app publishes tonight's night right away (the same post the midnight
// scheduler makes), so a fresh subreddit never shows an empty template post.
import { Hono } from 'hono';
import type { OnAppInstallRequest, TriggerResponse } from '@devvit/web/shared';
import { context, redis } from '@devvit/web/server';
import { publishNight } from '../daily';
import { todayDayId } from '../dates';
import { createNightPoster } from '../poster';
import type { Store } from '../redis';

export const triggers = new Hono();

const store: Store = redis;
const poster = createNightPoster();

triggers.post('/on-app-install', async (c) => {
  const input = await c.req.json<OnAppInstallRequest>();
  const dayId = todayDayId();
  const outcome = await publishNight(store, poster, context.subredditName, dayId);
  if (!outcome.ok) {
    console.error(`[aguamesa] install: publish failed for ${dayId}: ${outcome.error}`);
    return c.json<TriggerResponse>({ status: 'error', message: `Publish failed: ${outcome.error}` }, 400);
  }
  return c.json<TriggerResponse>(
    {
      status: 'success',
      message: `Night #${outcome.night} published in r/${context.subredditName} (${outcome.postId}, trigger: ${input.type})`,
    },
    200
  );
});
