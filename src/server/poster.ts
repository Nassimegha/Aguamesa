// src/server/poster.ts — P3 (Task 3)
// The real NightPoster: creates the nightly custom post (with its dayId pinned in postData,
// plus what the inline splash needs to paint tonight instantly) and pins it. Shared by the
// scheduler handler, the mod menu item and the install trigger. The Devvit client is an
// optional parameter so unit tests can inject a fake (poster.test.ts); production callers
// keep calling createNightPoster() with no arguments.
import { reddit } from '@devvit/web/server';
import type { NightPoster } from './daily';

/** JSON value (matches the shape Devvit's own JsonObject accepts for postData). */
export type PosterJson = string | number | boolean | null | PosterJson[] | { [key: string]: PosterJson };

/** The Reddit surface submitNightPost needs (the real client satisfies this). */
export type RedditPosterClient = {
  submitCustomPost(input: {
    subredditName: string;
    title: string;
    postData: Record<string, PosterJson>;
    textFallback: { text: string };
  }): Promise<{ id: string; sticky(): Promise<void> }>;
};

export function createNightPoster(redditClient: RedditPosterClient = reddit): NightPoster {
  return {
    submitNightPost: async ({ subredditName, title, dayId, night, location, special, glasses }) => {
      const post = await redditClient.submitCustomPost({
        subredditName,
        title,
        postData: {
          dayId,
          night,
          ...(location ? { location } : {}),
          ...(special ? { special } : {}),
          ...(glasses ? { glasses } : {}),
        },
        textFallback: {
          text: `Aguamesa · ${title}. Hold to pour, let go on the line: ${glasses ?? 5} glasses, one try, the same night for everyone.`,
        },
      });
      try {
        await post.sticky();
      } catch (error) {
        // Best-effort: a missing sticky is cosmetic, but failing the whole publish
        // here would orphan the post and duplicate it on retry. Log and keep it.
        console.error(`[aguamesa] sticky failed for ${post.id}: ${String(error)}`);
      }
      return { postId: post.id };
    },
  };
}
