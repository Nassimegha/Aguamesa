// "How it works": a 4-card tour of the whole game, for first-time players and the jury.
// Opens once by itself on a device's first visit (remembered in localStorage when allowed),
// and any time from the home screen. Ends on two doors: a practice pour (Free Play, with the
// animated hand) or a flight over the island to see the six places.
import { mountScreen, type Screen } from './screen';

export interface TourActions {
  onPractice(): void;
  onIsland(): void;
  onClose(): void;
}

interface Card {
  icon: string;
  title: string;
  body: string;
}

const CARDS: Card[] = [
  {
    icon: '🫗',
    title: 'Hold to pour. Let go on the line.',
    body: 'Press anywhere and the glass fills. Release when it reaches the line, but a few drops keep falling after you let go. Right on the line is <b>100</b>. Over the rim is a spill: <b>0</b>.',
  },
  {
    icon: '🌙',
    title: 'One night, one try, everyone.',
    body: 'Every midnight (UTC) a new post opens a new night: five strange customers, five tricky glasses, the same for every player. You get <b>one try</b>. Friday hides the lines, Saturday brings seven glasses, Sunday ends on a three-layer cocktail.',
  },
  {
    icon: '🔥',
    title: 'Keep the streak. Watch your bar grow.',
    body: 'Each night in a row adds to your 🔥 streak; ice cubes 🧊 save a night you miss. Tips raise your server level, and your bar grows with it: flowers, a mirror, <b>a cat</b>, then neon signs. Share your night in the comments in one tap.',
  },
  {
    icon: '🏝️',
    title: 'Six places, 180 regulars, 60 levels.',
    body: 'The night moves around the island: Café, Beach, Chalet, Funfair, Pirate Ship, Haunted Castle. Between nights, play <b>Free Play</b> and <b>Levels</b> anywhere, as much as you like. They never touch your streak or the leaderboard.',
  },
];

const SEEN_KEY = 'aguamesa.tourSeen';

export function hasSeenTour(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // storage blocked: don't nag every visit
  }
}

function markTourSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // storage blocked: nothing to remember
  }
}

export function showTour(actions: TourActions): Screen {
  markTourSeen();
  const screen = mountScreen(
    `
    <div class="tour" role="dialog" aria-label="How Aguamesa works">
      <button class="btn btn--icon btn--ghost tour__close" data-close aria-label="Close">✕</button>
      <div class="tour__track" data-track>
        ${CARDS.map(
          (c, i) => `
          <section class="tour__card" aria-label="${i + 1} of ${CARDS.length}">
            <div class="tour__icon" aria-hidden="true">${c.icon}</div>
            <h2 class="tour__title">${c.title}</h2>
            <p class="tour__body">${c.body}</p>
          </section>`,
        ).join('')}
      </div>
      <div class="tour__dots" data-dots>${CARDS.map((_, i) => `<span data-dot="${i}"></span>`).join('')}</div>
      <div class="tour__actions">
        <button class="btn tour__prev" data-prev>Back</button>
        <button class="btn btn--primary tour__next" data-next>Next</button>
      </div>
      <div class="tour__end" data-end hidden>
        <button class="btn btn--primary" data-practice>🫗 Try a practice pour</button>
        <button class="btn" data-island>🏝️ Tour the island</button>
      </div>
    </div>`,
    'tour-screen',
  );

  const el = screen.el;
  const track = el.querySelector<HTMLElement>('[data-track]')!;
  const prev = el.querySelector<HTMLButtonElement>('[data-prev]')!;
  const next = el.querySelector<HTMLButtonElement>('[data-next]')!;
  const end = el.querySelector<HTMLElement>('[data-end]')!;
  const actionsRow = el.querySelector<HTMLElement>('.tour__actions')!;
  let i = 0;

  const go = (to: number): void => {
    i = Math.max(0, Math.min(CARDS.length - 1, to));
    track.style.transform = `translateX(${-i * track.clientWidth}px)`;
    el.querySelectorAll<HTMLElement>('[data-dot]').forEach((d) => d.classList.toggle('on', Number(d.dataset.dot) === i));
    prev.style.visibility = i === 0 ? 'hidden' : 'visible';
    const last = i === CARDS.length - 1;
    end.hidden = !last;
    actionsRow.hidden = last;
  };

  prev.addEventListener('click', () => go(i - 1));
  next.addEventListener('click', () => go(i + 1));
  el.querySelector('[data-close]')?.addEventListener('click', actions.onClose);
  el.querySelector('[data-practice]')?.addEventListener('click', actions.onPractice);
  el.querySelector('[data-island]')?.addEventListener('click', actions.onIsland);

  // swipe between cards
  let x0: number | null = null;
  track.addEventListener('pointerdown', (e) => (x0 = e.clientX));
  track.addEventListener('pointerup', (e) => {
    if (x0 === null) return;
    const dx = e.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1));
  });

  go(0);
  return screen;
}
