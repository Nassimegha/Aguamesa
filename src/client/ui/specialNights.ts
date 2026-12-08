// P2 (Nassime): "Special Nights": try the week's specials any day (home → 🗓 Special Nights).
// A sheet with 4 cards; tonight's real night wears a "Tonight" badge. Practice only, like
// Free Play: nothing is sent to the server. Closes with ← or a tap outside the sheet.
import { mountScreen, type Screen } from './screen';
import { SPECIAL_NIGHTS, SPECIAL_NIGHT_NAMES, type SpecialNight } from '../game/specialNights';

export type SpecialNightsActions = {
  onPick(night: SpecialNight): void;
  onClose(): void;
};

const CARDS: Readonly<Record<SpecialNight, { icon: string; when: string; line: string }>> = {
  regular: { icon: '🌙', when: 'Mon–Thu', line: '5 glasses, a new twist each time.' },
  blind_friday: { icon: '🙈', when: 'Friday', line: 'The line vanishes the moment you start pouring.' },
  saturday_rush: { icon: '⚡', when: 'Saturday', line: '7 glasses back to back, scored out of 700.' },
  sunday_boss: { icon: '👑', when: 'Sunday', line: 'The last glass is a 3-layer cocktail: stop 3 times.' },
};

export function showSpecialNights(tonight: SpecialNight, actions: SpecialNightsActions): Screen {
  const cards = SPECIAL_NIGHTS.map((n) => {
    const c = CARDS[n];
    return `
      <button class="special-card${n === tonight ? ' special-card--tonight' : ''}" data-night="${n}" type="button">
        <span class="special-card__icon" aria-hidden="true">${c.icon}</span>
        <span class="special-card__text">
          <span class="special-card__name">${SPECIAL_NIGHT_NAMES[n]}${n === tonight ? '<span class="special-card__badge">Tonight</span>' : ''}</span>
          <span class="special-card__when">${c.when}</span>
          <span class="special-card__line">${c.line}</span>
        </span>
        <span class="special-card__go" aria-hidden="true">▸</span>
      </button>`;
  }).join('');
  const screen = mountScreen(
    `
    <div class="specials" role="dialog" aria-modal="true" aria-labelledby="specials-title">
      <div class="specials__head">
        <button class="btn btn--icon btn--ghost" data-back type="button" aria-label="Close">←</button>
        <div>
          <div class="specials__title" id="specials-title">Special Nights</div>
          <div class="specials__sub">Practice any night of the week. No streak, no leaderboard.</div>
        </div>
      </div>
      <div class="specials__cards">${cards}</div>
    </div>
    `,
    'specials-screen',
  );
  screen.el.querySelector('[data-back]')?.addEventListener('click', actions.onClose);
  // a tap outside the sheet closes it
  screen.el.addEventListener('click', (e) => {
    if (e.target instanceof Element && !e.target.closest('.specials')) actions.onClose();
  });
  for (const b of screen.el.querySelectorAll<HTMLButtonElement>('[data-night]')) {
    b.addEventListener('click', () => {
      const night = SPECIAL_NIGHTS.find((n) => n === b.dataset['night']);
      if (night) actions.onPick(night);
    });
  }
  return screen;
}
