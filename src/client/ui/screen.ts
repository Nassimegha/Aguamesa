// P2 (Nassime): small helper shared by the screens (home, result,
// leaderboard, shelf). Each screen is a full-screen div over the
// 3D canvas (which keeps running behind, visible through the dimmed
// background — you see the café, not a dead screen).
export interface Screen {
  readonly el: HTMLDivElement;
  unmount(): void;
}

export function mountScreen(innerHTML: string, className = ''): Screen {
  const el = document.createElement('div');
  el.className = `screen ${className}`.trim();
  el.innerHTML = `<div class="screen__backdrop"></div>${innerHTML}`;
  document.body.appendChild(el);
  return {
    el,
    unmount: () => el.remove(),
  };
}

export function header(title: string, onBack?: () => void): string {
  return `
    <div class="screen__header">
      ${onBack ? '<button class="btn btn--icon btn--ghost" data-back>←</button>' : ''}
      <div class="screen__title">${title}</div>
    </div>
  `;
}

export function bindBack(screen: Screen, onBack: () => void): void {
  screen.el.querySelector('[data-back]')?.addEventListener('click', onBack);
}
