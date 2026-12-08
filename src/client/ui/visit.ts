// P2 (Nassime): Visit mode for a location (Map → Enter, or direct link ?visit=<location>).
// Enter the decor WITHOUT starting Tonight's Shift (no try used): drag to turn the
// camera, scroll through the location's 30 customers and their reactions, then choose
// to play. Designed for the team while building AND for the judges: all of the game's content
// is visible in a few taps.
import { ICONS } from './icons';
import { VISIT_DRAG_HINT_MS } from './timings';

export interface VisitCustomer {
  id: string;
  name: string;
  line: string;
}

export interface VisitInfo {
  name: string;
  blurb: string;
  customers: VisitCustomer[];
  hasLevels: boolean;
  shiftLabel: string;
  /** One line under the play button: what this mode counts for. */
  shiftNote?: string;
  /** Location 6 hosts the real shift: its play button looks different. */
  real?: boolean;
  /** Bar-level decor: what each tier (2..5) adds here, the player's tier, and the levels to clear here for each. */
  decor?: { names: readonly string[]; playerTier: number; unlockLevels: readonly number[] };
}

export interface VisitActions {
  /** Preview the decor of bar level `tier` (1..5). */
  onDecorTier?(tier: number): void;
  onCustomer(index: number): void;
  onReact(kind: 'happy' | 'meh' | 'splashed'): void;
  onPlayShift(): void;
  onLevels(): void;
  onBack(): void;
}

export interface VisitPanel {
  dispose(): void;
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function showVisitPanel(info: VisitInfo, actions: VisitActions): VisitPanel {
  const n = info.customers.length;
  const el = document.createElement('div');
  el.className = 'visit';
  el.innerHTML = `
    <div class="visit__top">
      <button class="btn btn--icon btn--ghost" data-back aria-label="Back to the map">←</button>
      <div class="visit__title">
        <b>${esc(info.name)}</b>
        <span>${esc(info.blurb)}</span>
      </div>
    </div>
    <div class="visit__drag" aria-hidden="true">Drag to look around</div>
    <div class="visit__panel">
      <button class="visit__grip" data-grip aria-expanded="true" aria-label="Hide the panel to see the whole room">
        <span class="visit__grip-bar"></span><span data-grip-label>Hide panel</span>
      </button>
      ${
        info.decor
          ? `<div class="visit__decor">
        <div class="visit__decor-row">
          <span class="visit__decor-label">Bar level</span>
          ${[1, 2, 3, 4, 5]
            .map((t) => `<button class="visit__tier${t <= info.decor!.playerTier ? ' visit__tier--owned' : ''}" data-tier="${t}" aria-label="Preview bar level ${t}">${t}</button>`)
            .join('')}
        </div>
        <div class="visit__decor-name" data-tier-name aria-live="polite"></div>
      </div>`
          : ''
      }
      ${
        n
          ? `<div class="visit__cast">
        <button class="btn btn--icon visit__arrow" data-prev aria-label="Previous customer">‹</button>
        <div class="visit__who" aria-live="polite">
          <small data-count></small>
          <b data-who></b>
          <i data-line></i>
        </div>
        <button class="btn btn--icon visit__arrow" data-next aria-label="Next customer">›</button>
      </div>
      <div class="visit__reacts">
        <button class="btn visit__react" data-react="happy">${ICONS.happy} Perfect</button>
        <button class="btn visit__react" data-react="meh">${ICONS.meh} Meh</button>
        <button class="btn visit__react" data-react="splashed">${ICONS.splash} Spill</button>
        <button class="btn btn--icon visit__react visit__dice" data-random aria-label="Random customer">${ICONS.dice}</button>
      </div>`
          : ''
      }
      <button class="btn ${info.real ? 'btn--primary' : 'visit__free'} visit__play" data-play>${esc(info.shiftLabel)}</button>
      ${info.shiftNote ? `<div class="visit__note">${esc(info.shiftNote)}</div>` : ''}
      ${info.hasLevels ? `<button class="btn visit__levels" data-levels>${ICONS.star} Levels here</button>` : ''}
    </div>`;
  document.body.appendChild(el);

  let i = 0;
  const who = el.querySelector<HTMLElement>('[data-who]');
  const line = el.querySelector<HTMLElement>('[data-line]');
  const count = el.querySelector<HTMLElement>('[data-count]');
  const show = (): void => {
    if (!who || !n) return;
    const c = info.customers[i]!;
    who.textContent = c.name;
    if (line) line.textContent = `“${c.line}”`;
    if (count) count.textContent = `Regular ${i + 1} / ${n}`;
    actions.onCustomer(i);
  };
  const step = (d: number): void => {
    i = (i + d + n) % n;
    show();
  };
  el.querySelector('[data-prev]')?.addEventListener('click', () => step(-1));
  el.querySelector('[data-next]')?.addEventListener('click', () => step(1));
  el.querySelector('[data-random]')?.addEventListener('click', () => step(1 + Math.floor(Math.random() * (n - 1))));
  el.querySelectorAll<HTMLButtonElement>('[data-react]').forEach((b) =>
    b.addEventListener('click', () => actions.onReact(b.dataset.react as 'happy' | 'meh' | 'splashed')),
  );
  el.querySelector('[data-play]')?.addEventListener('click', actions.onPlayShift);
  el.querySelector('[data-levels]')?.addEventListener('click', actions.onLevels);
  el.querySelector('[data-back]')?.addEventListener('click', actions.onBack);

  // Bar-level preview: every tier is visible to the jury in one tap; the player's own tier
  // is marked, the ones above say at which server level they unlock.
  const decor = info.decor;
  const tierName = el.querySelector<HTMLElement>('[data-tier-name]');
  const setTier = (t: number): void => {
    if (!decor) return;
    el.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) =>
      b.classList.toggle('visit__tier--on', Number(b.dataset.tier) === t),
    );
    if (tierName) {
      const what = t <= 1 ? 'The bare bar' : `+ ${decor.names[t - 2] ?? ''}`;
      const lock = t > decor.playerTier ? ` · unlocks after ${decor.unlockLevels[t] ?? '?'} levels here` : t === decor.playerTier ? ' · yours' : '';
      tierName.textContent = `${what}${lock}`;
    }
    actions.onDecorTier?.(t);
  };
  el.querySelectorAll<HTMLButtonElement>('[data-tier]').forEach((b) =>
    b.addEventListener('click', () => setTier(Number(b.dataset.tier))),
  );
  if (decor) setTier(decor.playerTier);

  // Collapse the panel to see the whole room (the decor is the point of a visit).
  const grip = el.querySelector<HTMLButtonElement>('[data-grip]')!;
  const gripLabel = el.querySelector<HTMLElement>('[data-grip-label]')!;
  grip.addEventListener('click', () => {
    const collapsed = el.classList.toggle('visit--collapsed');
    grip.setAttribute('aria-expanded', String(!collapsed));
    gripLabel.textContent = collapsed ? 'Show panel' : 'Hide panel';
  });
  show();

  // l'invitation « Drag to look around » s'efface au premier geste
  const drag = el.querySelector<HTMLElement>('.visit__drag')!;
  const hideDrag = (): void => drag.classList.add('visit__drag--off');
  window.addEventListener('pointerdown', hideDrag, { once: true });
  const t = window.setTimeout(hideDrag, VISIT_DRAG_HINT_MS);

  return {
    dispose() {
      clearTimeout(t);
      window.removeEventListener('pointerdown', hideDrag);
      el.remove();
    },
  };
}
