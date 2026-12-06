// P2 (Nassime) : l'écran « Qui sert ce soir ? » : choisir son personnage (homme ou femme).
// Montré la première fois qu'on ouvre l'île, et depuis l'accueil (« Your server »). Les deux
// personnages sont en 3D derrière (world/playerStage.ts) ; ici, seulement le texte et les
// boutons. Le choix est gardé sur l'appareil (world/player.ts saveLook).
import { mountScreen, type Screen } from './screen';
import type { PlayerLook } from '../world/player';

export type PlayerPickActions = {
  /** A character was tapped (the stage makes them wave). */
  onSelect(look: PlayerLook): void;
  onConfirm(look: PlayerLook): void;
  /** Only when changing an earlier choice from the home screen. */
  onBack?(): void;
};

const NAMES: Record<PlayerLook, string> = { man: 'Leo', woman: 'Maya' };

export function showPlayerPick(actions: PlayerPickActions, current: PlayerLook | null = null): Screen {
  const screen = mountScreen(
    `
    <div class="pick">
      ${actions.onBack ? '<button class="btn btn--icon btn--ghost pick__back" data-back aria-label="Back">←</button>' : ''}
      <div class="pick__head">
        <div class="pick__title">Who's serving tonight?</div>
        <div class="pick__sub">Your server walks the island, and changes clothes in every place.</div>
      </div>
      <div class="pick__choices" role="radiogroup" aria-label="Your server">
        <button class="pick__choice" data-look="man" role="radio" aria-checked="false">${NAMES.man}</button>
        <button class="pick__choice" data-look="woman" role="radio" aria-checked="false">${NAMES.woman}</button>
      </div>
      <button class="btn btn--primary pick__go" data-go disabled>Pick one</button>
      <div class="pick__note">You can change later from the home screen.</div>
    </div>
    `,
    'pick-screen',
  );
  let chosen: PlayerLook | null = null;
  const go = screen.el.querySelector<HTMLButtonElement>('[data-go]')!;
  const choices = [...screen.el.querySelectorAll<HTMLButtonElement>('[data-look]')];
  const select = (look: PlayerLook): void => {
    chosen = look;
    for (const b of choices) {
      const on = b.dataset.look === look;
      b.classList.toggle('pick__choice--on', on);
      b.setAttribute('aria-checked', String(on));
    }
    go.disabled = false;
    go.textContent = `Serve as ${NAMES[look]} ▸`;
    actions.onSelect(look);
  };
  for (const b of choices) {
    b.addEventListener('click', () => {
      const look = b.dataset.look;
      if (look === 'man' || look === 'woman') select(look);
    });
  }
  go.addEventListener('click', () => {
    if (chosen) actions.onConfirm(chosen);
  });
  if (actions.onBack) {
    const back = actions.onBack;
    screen.el.querySelector('[data-back]')?.addEventListener('click', back);
  }
  if (current) select(current);
  return screen;
}
