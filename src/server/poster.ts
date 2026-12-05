// src/server/poster.ts — P3 (Task 3)
// The real NightPoster: creates the nightly custom post (with its dayId pinned in postData,
// plus what the inline splash needs to paint tonight instantly) and pins it. Shared by the
// scheduler handler, the mod menu item and the install trigger. Imports @devvit/web/server,
// so unit tests must use a fake NightPoster instead of this module.
import { reddit } from '@devvit/web/server';
import type { NightPoster } from './daily';

export function createNightPoster(): NightPoster {
  return {
    submitNightPost: async ({ subredditName, title, dayId, night, location, special, glasses }) => {
      const post = await reddit.submitCustomPost({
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
      await post.sticky();
      return { postId: post.id };
    },
  };
}
