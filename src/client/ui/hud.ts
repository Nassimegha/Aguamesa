// P2 (Nassime): HUD during service (Tonight's Shift and Levels).
// At the top: where we are ("Glass 2/5", night or level, goal). After each glass:
// the score (Perfect / Great / Good / Spilled), then "Beat 82% of players" and the gap to
// the crowd line when the server answers (PourResult.crowdLine, beatPercent).
// A glass's tips follow the score with the same rule as the server; the night's
// official total stays NightSummary.tips. Levels mode has no tips.
import { SCORE_CARD_MS } from './timings';

export interface Hud {
  /** presses > 1 for layered drinks (layers2 / layers3): one press per line. */
  setGlass(index: number, count: number, presses?: number): void;
  showPour(score: number, overflow: boolean): void;
  /**
   * The server's answer for glass `glass` (0-based). `seeded`: fewer than 5 players poured this
   * glass yet (no real crowd to compare with). Ignored if that glass's score card is already
   * closed, or another glass's card is showing: a late answer never brings a card back.
   */
  showServer(glass: number, info: { beatPercent: number; crowdLine: number; level: number; seeded?: boolean }): void;
  /** Closes the score card now (the player pressed to pour). */
  hidePop(): void;
  dispose(): void;
}

function verdict(score: number, overflow: boolean): { text: string; cls: string } {
  if (overflow) return { text: 'Spilled!', cls: 'hud-pop--spill' };
  if (score >= 98) return { text: 'Perfect!', cls: 'hud-pop--perfect' };
  if (score >= 90) return { text: 'Great', cls: 'hud-pop--great' };
  if (score >= 70) return { text: 'Good', cls: 'hud-pop--good' };
  return { text: 'Close', cls: 'hud-pop--meh' };
}

/**
 * Same rule as the server (src/server/night.ts): tips = 30% of the score, +1% per streak
 * night (max +30%). Per-glass rounding can differ by 1 from the night total the server sends.
 */
export function tipFor(score: number, streak: number): number {
  return Math.round(score * 0.3 * (1 + Math.min(Math.max(streak, 0), 30) / 100));
}

/** What the mute button needs from the game audio (game/audio.ts). */
export interface MuteControl {
  readonly muted: boolean;
  setMuted(muted: boolean): void;
}

/**
 * What the exit button needs from the caller (game.ts owns the destination:
 * the island map, or the level select for Levels mode).
 */
export interface ExitControl {
  /** Spoken label for the destination, e.g. 'Back to the map'. */
  readonly ariaLabel: string;
  onExit(): void;
}

export function createHud(
  label: string,
  goal?: string,
  streak = 0,
  showTips = true,
  audio?: MuteControl,
  exit?: ExitControl,
  /** A short line under the bar, e.g. the next decor reward ("2 more levels → The café cat"). */
  note?: string,
): Hud {
  const el = document.createElement('div');
  el.className = 'hud';
  el.innerHTML = `
    <div class="hud__bar">
      <span class="hud__label">${label}</span>
      <span class="hud__glass" data-glass></span>
      ${goal ? `<span class="hud__goal">${goal}</span>` : ''}
    </div>
    ${note ? '<div class="hud__note" data-note></div>' : ''}
    ${audio ? '<button class="hud__mute" data-mute type="button"></button>' : ''}
    ${exit ? `<button class="btn btn--icon btn--ghost hud__exit" data-exit type="button" aria-label="${exit.ariaLabel}">←</button>` : ''}
    <div class="hud__hint" data-hint>Hold to pour · release on the line</div>
    <div class="hud-pop" data-pop aria-live="polite"></div>`;
  document.body.appendChild(el);
  const glassEl = el.querySelector<HTMLElement>('[data-glass]')!;
  const pop = el.querySelector<HTMLElement>('[data-pop]')!;
  const hint = el.querySelector<HTMLElement>('[data-hint]')!;
  const noteEl = el.querySelector<HTMLElement>('[data-note]');
  if (noteEl && note) noteEl.textContent = note;
  let hideTimer = 0;
  let sum = 0;
  /** The glass being played (setGlass), and the glass whose card is open (-1: none). */
  let glassIndex = 0;
  let popGlass = -1;
  /** Glasses tonight: the running total reads out of 500, or 700 on a rush night. */
  let glassCount = 0;

  // Sound on/off (remembered by game/audio.ts). A separate element: tapping it never pours.
  const muteBtn = el.querySelector<HTMLButtonElement>('[data-mute]');
  const paintMute = (): void => {
    if (!muteBtn || !audio) return;
    muteBtn.textContent = audio.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', audio.muted ? 'Sound off. Tap to turn it on' : 'Sound on. Tap to mute');
  };
  muteBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
  muteBtn?.addEventListener('click', () => {
    if (!audio) return;
    audio.setMuted(!audio.muted);
    paintMute();
  });
  paintMute();

  // Leave mid-game (the caller owns the destination). Like mute: a separate element
  // outside the pour input, so tapping it never pours.
  const exitBtn = el.querySelector<HTMLButtonElement>('[data-exit]');
  exitBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
  exitBtn?.addEventListener('click', () => exit?.onExit());

  function setGlass(index: number, count: number, presses = 1): void {
    glassIndex = index;
    glassCount = count;
    glassEl.textContent = `Glass ${index + 1}/${count}`;
    if (presses > 1) {
      hint.textContent = `Layered drink · ${presses} pours, one per line`;
      hint.classList.add('hud__hint--twist');
      hint.style.opacity = '1';
    } else if (index === 0) {
      hint.textContent = 'Hold to pour · release on the line';
      hint.classList.remove('hud__hint--twist');
      hint.style.opacity = '1';
    } else {
      hint.style.opacity = '0';
    }
  }

  function showPour(score: number, overflow: boolean): void {
    hint.style.opacity = '0';
    const v = verdict(score, overflow);
    // Cumulative tips rounded like the server (round(total × rate)), then this glass's share
    // = the difference: the displayed sum lands exactly on NightSummary.tips.
    const before = tipFor(sum, streak);
    sum += score;
    const tip = tipFor(sum, streak) - before;
    pop.className = `hud-pop ${v.cls}`;
    const tipText = showTips ? `${tip > 0 ? `+${tip} 💰 tips` : 'no tip'} · ` : '';
    pop.innerHTML = `<b class="hud-pop__score">${score}</b><span class="hud-pop__verdict">${v.text}</span>
      <span class="hud-pop__tip">${tipText}total ${sum}${glassCount > 0 ? `/${glassCount * 100}` : ''}</span>
      <span class="hud-pop__crowd" data-crowd></span>`;
    popGlass = glassIndex;
    const shown = popGlass;
    requestAnimationFrame(() => {
      // pressed again before this frame: the card stays closed
      if (popGlass === shown) pop.classList.add('hud-pop--in');
    });
    clearTimeout(hideTimer);
    hideTimer = window.setTimeout(hidePop, SCORE_CARD_MS);
  }

  function hidePop(): void {
    clearTimeout(hideTimer);
    popGlass = -1;
    pop.classList.remove('hud-pop--in');
  }

  function showServer(glass: number, info: { beatPercent: number; crowdLine: number; level: number; seeded?: boolean }): void {
    if (glass !== popGlass) return; // card closed, or it is another glass's card
    const crowd = pop.querySelector<HTMLElement>('[data-crowd]');
    if (!crowd) return;
    if (info.seeded) {
      // honest: no fake "beat 50%" while the night is still young
      crowd.textContent = 'One of the first tonight: your pour sets the crowd line';
      return;
    }
    const diff = Math.round((info.level - info.crowdLine) * 100);
    const rel = diff === 0 ? 'right on the crowd line' : `${Math.abs(diff)}% ${diff > 0 ? 'above' : 'below'} the crowd`;
    crowd.textContent = `Beat ${Math.round(info.beatPercent)}% of players · ${rel}`;
  }

  function dispose(): void {
    clearTimeout(hideTimer);
    el.remove();
  }

  return { setGlass, showPour, showServer, hidePop, dispose };
}
