// P2 (Nassime): end-of-service screens.
// - showNightResult: the real night (Tonight's Shift): 5 scores, total out of 500, tips,
//   streak 🔥, rank, "Share". Then "Keep playing": never stuck until tomorrow,
//   continue in Free Play.
// - showPracticeResult: a Free Play game (locations 1 to 5): same summary, unlimited
//   "Play Again", without touching the server, the streak or the leaderboard.
import { mountScreen, header, bindBack, type Screen } from './screen';
import { createStreakWidget } from './streak';
import { MESSAGE_FADE_MS, STREAK_TOAST_DELAY_MS, STREAK_TOAST_MS } from './timings';
import { ICONS } from './icons';
import type { NightSummary } from '../../shared/types';
import { STREAK_REWARD_NAMES } from '../world/streakRewards';

export interface NightResultActions {
  /**
   * Posts the share comment; resolves with its URL (the button shows the state).
   * Gets the click event: posting as the player needs Reddit's run-as-user
   * consent, which only a trusted event can trigger (canRunAsUser).
   */
  onShare(event: MouseEvent): Promise<{ commentUrl: string }>;
  /** Opens the posted comment (Reddit navigateTo). */
  onOpenComment?(url: string): void;
  onClose(): void;
  /** Keep playing after the real shift: Free Play (unlimited, not counted). */
  onPlayMore?(): void;
}

export interface NightResultExtras {
  /** Tonight's tips pushed the bar to a new decor tier: what moved in. */
  barGrew?: { tier: number; what: string; place: string } | undefined;
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function scoreClass(score: number): string {
  if (score === 0) return 'score-chip--overflow';
  if (score >= 95) return 'score-chip--perfect';
  if (score >= 70) return 'score-chip--good';
  return 'score-chip--meh';
}

function chips(scores: number[]): string {
  return scores
    .map((s, i) => `<div class="score-chip ${scoreClass(s)}">${s === 0 ? '💦' : s}<small>Glass ${i + 1}</small></div>`)
    .join('');
}

export function showNightResult(summary: NightSummary, actions: NightResultActions, extras: NightResultExtras = {}): Screen {
  const grew = extras.barGrew;
  // 5 glasses on a normal night, 7 on Saturday rush: the maximum follows the night.
  const max = summary.scores.length * 100;
  const screen = mountScreen(
    `
    ${header("Tonight's Shift", actions.onClose)}
    <div class="card night-result">
      <div class="night-result__total">${summary.total}<span>/${max}</span></div>
      <div class="score-row">${chips(summary.scores)}</div>
      <div class="night-result__stats">
        <div>💰 <b>${summary.tips}</b> tips</div>
        <div class="night-result__streak"></div>
        <div>🏅 Rank <b>#${summary.rank}</b></div>
      </div>
      ${summary.freezeUsed ? '<div class="night-result__note">🧊 A streak freeze saved last night.</div>' : ''}
      ${
        summary.streakMilestone
          ? `<div class="night-result__grew"><b>🔥 ${summary.streakMilestone} nights in a row!</b>
             <span>You earned ${escapeHtml(STREAK_REWARD_NAMES[summary.streakMilestone])}. Look for it on your counter.</span></div>`
          : ''
      }
      ${
        grew
          ? `<div class="night-result__grew"><b>Your bar grew! · Level ${grew.tier}</b>
             <span>New at the ${escapeHtml(grew.place)}: ${escapeHtml(grew.what)}. It's in every place you serve.</span></div>`
          : ''
      }
      <div class="night-result__sharetext" data-sharetext></div>
      <button class="btn btn--primary night-result__share" data-share>💬 Share in the comments</button>
      <div class="night-result__share-error" data-share-error hidden></div>
      ${
        actions.onPlayMore
          ? `<button class="btn night-result__more" data-more>${ICONS.island} Keep playing · Free Play</button>
             <div class="night-result__hint">Tonight's score is saved. Your next real shift opens at midnight (UTC).
             Until then, replay as much as you like in the 5 other places.</div>`
          : ''
      }
    </div>
    `,
    'night-result-screen',
  );

  // The exact comment the server will post (it holds the player's chosen name: textContent only).
  screen.el.querySelector<HTMLElement>('[data-sharetext]')!.textContent = summary.shareText;

  const streakWidget = createStreakWidget(summary.streak, 0);
  screen.el.querySelector('.night-result__streak')!.appendChild(streakWidget.el);

  // The two streak toasts share one spot: the second waits until the first has left.
  if (summary.streakMilestone) {
    setTimeout(() => streakWidget.playMilestone(summary.streakMilestone!), STREAK_TOAST_DELAY_MS);
  }
  if (summary.freezeUsed) {
    const after = summary.streakMilestone ? STREAK_TOAST_MS + MESSAGE_FADE_MS : 0;
    setTimeout(() => streakWidget.playFreezeUsed(), STREAK_TOAST_DELAY_MS + after);
  }

  const shareBtn = screen.el.querySelector<HTMLButtonElement>('[data-share]')!;
  const shareError = screen.el.querySelector<HTMLDivElement>('[data-share-error]')!;
  let commentUrl: string | null = null;
  let busy = false;
  shareBtn.addEventListener('click', (event) => {
    if (busy) return;
    if (commentUrl) {
      actions.onOpenComment?.(commentUrl);
      return;
    }
    busy = true;
    shareBtn.disabled = true;
    shareBtn.textContent = 'Posting…';
    shareError.hidden = true;
    shareError.textContent = '';
    actions
      .onShare(event)
      .then((res) => {
        commentUrl = res.commentUrl;
        shareBtn.classList.add('night-result__share--done');
        shareBtn.textContent = actions.onOpenComment ? '✓ Shared · View my comment' : '✓ Shared in the comments';
      })
      .catch((err: unknown) => {
        console.error('[aguamesa] share:', err);
        // Show the real reason (the server's own error), not just "try again":
        // a hidden detail once made a config failure look like a flaky button.
        shareError.textContent = err instanceof Error ? err.message : String(err);
        shareError.hidden = false;
        shareBtn.textContent = "Couldn't post · Tap to retry";
      })
      .finally(() => {
        busy = false;
        shareBtn.disabled = false;
      });
  });
  if (actions.onPlayMore) screen.el.querySelector('[data-more]')?.addEventListener('click', actions.onPlayMore);
  bindBack(screen, actions.onClose);

  return screen;
}

// ---------------------------------------------------------------------------
// Free Play
// ---------------------------------------------------------------------------

export interface PracticeView {
  place: string;
  scores: number[];
  total: number;
  /** What this total would earn in a real shift (same formula as the server). */
  tips: number;
  streak: number;
  /** Where the real shift takes place, e.g. "Haunted Castle". */
  realPlace: string;
}

export interface PracticeActions {
  onReplay(): void;
  onMap(): void;
  onHome(): void;
}

export function showPracticeResult(view: PracticeView, actions: PracticeActions): Screen {
  const max = view.scores.length * 100;
  const screen = mountScreen(
    `
    ${header(`Free Play · ${view.place}`, actions.onHome)}
    <div class="card night-result">
      <div class="practice-badge">FREE PLAY · UNLIMITED</div>
      <div class="night-result__total">${view.total}<span>/${max}</span></div>
      <div class="score-row">${chips(view.scores)}</div>
      <div class="night-result__stats">
        <div>💰 ≈ <b>${view.tips}</b> tips in a real shift</div>
        <div class="night-result__streak"></div>
      </div>
      <div class="night-result__note">This round doesn't change your 🔥 streak or the leaderboard.
        Only <b>Tonight's Shift</b> at the ${view.realPlace} counts: one try per night, scored by the server,
        +1 🔥 for every night in a row.</div>
      <button class="btn btn--primary night-result__share" data-replay>↻ Play Again</button>
      <button class="btn night-result__more" data-map>🗺️ Choose another place</button>
    </div>
    `,
    'night-result-screen',
  );
  const streakWidget = createStreakWidget(view.streak, 0);
  screen.el.querySelector('.night-result__streak')!.appendChild(streakWidget.el);
  screen.el.querySelector('[data-replay]')?.addEventListener('click', actions.onReplay);
  screen.el.querySelector('[data-map]')?.addEventListener('click', actions.onMap);
  bindBack(screen, actions.onHome);
  return screen;
}
