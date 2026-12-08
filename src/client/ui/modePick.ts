// P2 (Nassime): "Who's playing?", the first page, before home. Built from the home page's own
// classes (same title, tagline and big buttons): Player (places open as you earn stars) or
// Judge (everything open). The choice is kept on the device (progress.ts saveMode).
import { mountScreen, type Screen } from './screen';
import type { GameMode } from '../progress';

export function showModePick(onPick: (mode: GameMode) => void): Screen {
  const screen = mountScreen(
    `
    <div class="home mode-pick">
      <div class="home__title">Aguamesa</div>
      <div class="home__tagline">A midnight café. One glass at a time.</div>
      <div class="mode-pick__ask">Who's playing?</div>
      <button class="btn btn--primary home__serve" data-mode="player">🎮 Player</button>
      <div class="home__caption">Start at the Midnight Café and earn your way across the island.</div>
      <button class="btn home__free" data-mode="judge">⚖️ Judge</button>
      <div class="home__caption">Everything unlocked: every place, level and special night.</div>
    </div>
    `,
    'home-screen',
  );
  for (const b of screen.el.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
    b.addEventListener('click', () => {
      const mode = b.dataset['mode'];
      if (mode === 'player' || mode === 'judge') onPick(mode);
    });
  }
  return screen;
}
