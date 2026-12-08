// P2 (Nassime): Levels mode (00 §1 "10 levels per location, 1 to 3 stars").
// - showLevelSelect: the cafe-01..cafe-10 grid, stars earned (PlayerState.stars),
//   1★/2★/3★ thresholds (Level.stars), next level unlocked from 1 star.
// - showLevelResult: the level summary (each glass's score, total, 1 to 3 stars
//   appearing one by one, Replay / Next Level).
import { mountScreen, header, bindBack, type Screen } from './screen';
import { ICONS } from './icons';

export interface LevelCard {
  id: string;
  num: number;
  /** Best stars so far, 0..3. */
  stars: number;
  /** [1★, 2★, 3★] total thresholds. */
  thresholds: [number, number, number];
  glasses: number;
  locked: boolean;
}

export interface LevelSelectActions {
  onPlay(id: string): void;
  onClose(): void;
  /** Switch to another location's levels (tabs). */
  onTab?(location: string): void;
}

export interface LevelTab {
  id: string;
  label: string;
  active: boolean;
  /** Player mode: a place not open yet (the tab shows a lock; tapping it explains the rule). */
  locked?: boolean;
}

/** Player mode: stars toward the next place ("Café 7/15★ to open the Beach Bar"). */
export interface LevelProgress {
  label: string;
  value: number;
  max: number;
}

function starRow(n: number, cls = 'lvl-stars'): string {
  return `<span class="${cls}">${[0, 1, 2].map((i) => `<span class="lvl-star ${i < n ? 'lvl-star--on' : ''}">★</span>`).join('')}</span>`;
}

export function showLevelSelect(
  title: string,
  cards: LevelCard[],
  actions: LevelSelectActions,
  tabs: LevelTab[] = [],
  progress?: LevelProgress,
): Screen {
  const total = cards.reduce((s, c) => s + c.stars, 0);
  const tabsHtml = tabs.length
    ? `<div class="leaderboard__tabs lvl-tabs">${tabs
        .map(
          (t) =>
            `<button class="btn leaderboard__tab ${t.active ? 'leaderboard__tab--on' : ''} ${t.locked ? 'lvl-tab--locked' : ''}" data-tab="${t.id}"${
              t.locked ? ` aria-label="${t.label}, locked"` : ''
            }>${t.locked ? '🔒 ' : ''}${t.label}</button>`,
        )
        .join('')}</div>`
    : '';
  const pct = progress ? Math.round((Math.min(progress.value, progress.max) / progress.max) * 100) : 0;
  const progressHtml = progress
    ? `<div class="lvl-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${progress.max}" aria-valuenow="${Math.min(progress.value, progress.max)}">
        <div class="lvl-progress__label" data-progress-label></div>
        <div class="lvl-progress__bar"><div class="lvl-progress__fill" style="width:${pct}%"></div></div>
      </div>`
    : '';
  const html = cards
    .map(
      (c) => `
      <button class="lvl-card ${c.locked ? 'lvl-card--locked' : ''} ${c.stars === 3 ? 'lvl-card--gold' : ''}"
        data-level="${c.id}" ${c.locked ? 'disabled aria-label="Level ' + c.num + ', locked"' : `aria-label="Level ${c.num}, ${c.stars} of 3 stars"`}>
        <span class="lvl-card__num">${c.locked ? ICONS.lock : c.num}</span>
        ${starRow(c.stars)}
        <span class="lvl-card__meta">${c.locked ? 'Earn 1★ on ' + (c.num - 1) : `${c.glasses} glasses · ★${c.thresholds[0]}`}</span>
      </button>`,
    )
    .join('');

  const screen = mountScreen(
    `
    ${header(title, actions.onClose)}
    <div class="card lvl-select">
      ${tabsHtml}
      ${progressHtml}
      <div class="lvl-select__total">★ ${total} / ${cards.length * 3}</div>
      <div class="lvl-grid">${html}</div>
      <div class="lvl-select__hint">Hit the line on every glass. More total points, more stars.</div>
    </div>
    `,
    'levels-screen',
  );
  const progressLabel = screen.el.querySelector<HTMLElement>('[data-progress-label]');
  if (progressLabel && progress) progressLabel.textContent = progress.label;
  screen.el.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!b.disabled) actions.onPlay(b.dataset.level!);
    }),
  );
  screen.el.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!b.classList.contains('leaderboard__tab--on')) actions.onTab?.(b.dataset.tab!);
    }),
  );
  bindBack(screen, actions.onClose);
  return screen;
}

export interface LevelResultView {
  num: number;
  scores: number[];
  total: number;
  stars: 0 | 1 | 2 | 3;
  thresholds: [number, number, number];
  bestBefore: number;
  hasNext: boolean;
  nextUnlocked: boolean;
  /**
   * Player mode, played straight from the map: only "Next" (the place's next level to play,
   * labelled `nextLabel`) and "Map". No Replay, no level list.
   */
  fromMap?: { nextLabel: string };
  /** Player mode: the next decor reward ("2 more levels → The café cat"), text only. */
  decorLine?: string;
}

export interface LevelResultActions {
  onReplay(): void;
  onNext(): void;
  onClose(): void;
}

function chipClass(s: number): string {
  if (s === 0) return 'score-chip--overflow';
  if (s >= 95) return 'score-chip--perfect';
  if (s >= 70) return 'score-chip--good';
  return 'score-chip--meh';
}

const VERDICT = ['So close! Try again.', 'Nice pouring!', 'Great shift!', 'Flawless. Legendary barista!'];

export function showLevelResult(view: LevelResultView, actions: LevelResultActions): Screen {
  const max = view.scores.length * 100;
  const chips = view.scores
    .map((s, i) => `<div class="score-chip ${chipClass(s)}" style="animation-delay:${0.1 + i * 0.12}s">${s === 0 ? '💦' : s}<small>Glass ${i + 1}</small></div>`)
    .join('');
  const bar = (t: number): string => `<span class="lvl-bar__tick" style="left:${(t / max) * 100}%"><b>★</b>${t}</span>`;
  const newBest = view.stars > view.bestBefore;

  const screen = mountScreen(
    `
    <div class="card lvl-result" role="dialog" aria-label="Level ${view.num} complete">
      <div class="lvl-result__title">Level ${view.num}</div>
      <div class="lvl-result__stars">
        ${[0, 1, 2]
          .map((i) => `<span class="lvl-big-star ${i < view.stars ? 'lvl-big-star--on' : ''}" style="animation-delay:${0.6 + i * 0.35}s">★</span>`)
          .join('')}
      </div>
      <div class="lvl-result__verdict">${VERDICT[view.stars]}${newBest ? ' <span class="lvl-new">New best!</span>' : ''}</div>
      <div class="night-result__total">${view.total}<span>/${max}</span></div>
      <div class="lvl-bar">
        <span class="lvl-bar__fill" style="width:${Math.min(100, (view.total / max) * 100)}%"></span>
        ${view.thresholds.map(bar).join('')}
      </div>
      <div class="score-row">${chips}</div>
      ${view.decorLine ? '<div class="lvl-result__decor" data-decor-line></div>' : ''}
      ${
        view.fromMap
          ? `<div class="lvl-result__actions">
               <button class="btn btn--primary" data-next>${view.fromMap.nextLabel}</button>
             </div>
             <button class="btn btn--ghost lvl-result__back" data-back>${ICONS.island} Map</button>`
          : `<div class="lvl-result__actions">
               <button class="btn" data-replay>↻ Replay</button>
               ${view.hasNext ? `<button class="btn btn--primary" data-next ${view.nextUnlocked ? '' : 'disabled'}>Next Level ▸</button>` : ''}
             </div>
             <button class="btn btn--ghost lvl-result__back" data-back>All levels</button>`
      }
    </div>
    `,
    'lvl-result-screen',
  );
  const decorEl = screen.el.querySelector<HTMLElement>('[data-decor-line]');
  if (decorEl && view.decorLine) decorEl.textContent = `🪴 ${view.decorLine}`;
  screen.el.querySelector('[data-replay]')?.addEventListener('click', actions.onReplay);
  screen.el.querySelector('[data-next]')?.addEventListener('click', actions.onNext);
  bindBack(screen, actions.onClose);
  return screen;
}
