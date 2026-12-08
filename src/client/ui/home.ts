// P2 (Nassime): home screen (brief 02 Task 5).
// Two ways to play, kept well apart for players and judges alike:
//   - the big button: the real night (Tonight's Shift, location 6 on the map), 1 try per
//     night, server score, streak 🔥 and leaderboard;
//   - Free Play: the map, locations 1 to 5, unlimited games to practise and explore everything.
import { mountScreen, type Screen } from './screen';
import { createStreakWidget } from './streak';
import type { PlayerState } from '../../shared/types';
import { ICONS } from './icons';

export interface HomeActions {
  onServe(): void;
  onLevels(): void;
  /** Free Play: opens the island map (locations 1-5 replay without limit). */
  onMap(): void;
  onLeaderboard(): void;
  onShelf(): void;
  /** "How it works" tour. */
  onHow?(): void;
  /** Special Nights: practise the week's specials any day (nothing sent to the server). */
  onSpecials?(): void;
  /** Back to "Who's playing?" (Player / Judge). */
  onSwitchMode?(): void;
  /** Change the name and the character who walks the island (never required). */
  onLook?(): void;
}

export interface HomeOptions {
  /** Where tonight's real shift takes place, e.g. "Haunted Castle". */
  shiftPlace?: string;
  /** The week's special tonight, in words ("Blind Friday: lines vanish…"). */
  special?: string | undefined;
  /** The community's drink of the day (from `!drink` comments). */
  drink?: string | undefined;
  /** Player: places open with stars (a hint under Levels). Judge: a small badge, all open. */
  mode?: 'player' | 'judge';
}

const escHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function showHome(player: PlayerState, actions: HomeActions, options: HomeOptions = {}): Screen {
  const done = player.playedToday.length > 0 && player.playedToday.every(Boolean);
  const started = player.playedToday.some(Boolean);
  const where = options.shiftPlace ? `${options.shiftPlace} · ` : '';
  const screen = mountScreen(
    `
    <div class="home">
      ${options.mode === 'judge' ? '<div class="mode-badge">⚖️ Judge mode</div>' : ''}
      <div class="home__top"></div>
      <div class="home__title">Aguamesa</div>
      <div class="home__tagline">A midnight café. One glass at a time.</div>
      <button class="btn btn--primary home__serve" data-serve>${
        done ? "See Tonight's Results" : started ? "Finish Tonight's Shift" : "Start Tonight's Shift"
      }</button>
      <div class="home__caption">${
        done
          ? 'Shift served! The next one opens at midnight (UTC).'
          : `${where}1 try per night · grows your 🔥 streak · counts for the leaderboard`
      }</div>
      ${options.special ? `<div class="home__special">${escHtml(options.special)}</div>` : ''}
      <div class="home__drink">${
        options.drink
          ? `${ICONS.cocktail} Drink of the day: <b>${escHtml(options.drink)}</b><br><span>Pick tomorrow's: comment <code>!drink your idea</code></span>`
          : `${ICONS.cocktail} Suggest tomorrow's drink: comment <code>!drink your idea</code> under the post`
      }</div>
      <button class="btn home__free" data-map>${
        options.mode === 'player' ? `${ICONS.island} Play` : `${ICONS.island} Free Play <span>· unlimited, 5 places</span>`
      }</button>
      ${actions.onSpecials ? '<button class="btn home__specials" data-specials>🗓 Special Nights <span>· try any day</span></button>' : ''}
      <button class="btn home__levels${options.mode === 'player' ? ' home__levels--hinted' : ''}" data-levels>${ICONS.star} Levels</button>
      ${options.mode === 'player' ? '<div class="home__caption home__unlock-hint">Earn 15★ in a place to open the next one.</div>' : ''}
      <div class="home__row">
        <button class="btn home__secondary" data-leaderboard>${ICONS.podium} Leaderboard</button>
        <button class="btn home__secondary" data-shelf>${ICONS.shelf} Shelf</button>
      </div>
      <div class="home__footer">${ICONS.cup} Server Lv. ${player.serverLevel} · ${player.tips} tips</div>
      <div class="home__links">
        ${actions.onHow ? '<button class="btn home__how" data-how>How it works</button>' : ''}
        ${actions.onSwitchMode ? '<button class="btn home__how" data-switch-mode>Switch mode</button>' : ''}
        ${actions.onLook ? `<button class="btn home__how home__me" data-look>${ICONS.pencil}<span data-me></span></button>` : ''}
      </div>
    </div>
    `,
    'home-screen',
  );

  const streakWidget = createStreakWidget(player.streak, player.streakFreezes);
  streakWidget.el.classList.add('home__streak');
  screen.el.querySelector('.home__top')!.appendChild(streakWidget.el);

  screen.el.querySelector('[data-serve]')?.addEventListener('click', actions.onServe);
  screen.el.querySelector('[data-levels]')?.addEventListener('click', actions.onLevels);
  screen.el.querySelector('[data-map]')?.addEventListener('click', actions.onMap);
  screen.el.querySelector('[data-leaderboard]')?.addEventListener('click', actions.onLeaderboard);
  screen.el.querySelector('[data-shelf]')?.addEventListener('click', actions.onShelf);
  if (actions.onHow) screen.el.querySelector('[data-how]')?.addEventListener('click', actions.onHow);
  if (actions.onSpecials) screen.el.querySelector('[data-specials]')?.addEventListener('click', actions.onSpecials);
  if (actions.onSwitchMode) screen.el.querySelector('[data-switch-mode]')?.addEventListener('click', actions.onSwitchMode);
  if (actions.onLook) {
    screen.el.querySelector('[data-look]')?.addEventListener('click', actions.onLook);
    // the player's own words: textContent only
    const me = screen.el.querySelector<HTMLElement>('[data-me]');
    if (me) me.textContent = player.displayName ?? 'Your server';
    screen.el.querySelector('[data-look]')?.setAttribute('aria-label', 'Change your name or character');
  }

  return screen;
}
