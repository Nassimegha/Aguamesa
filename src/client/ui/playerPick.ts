// P2 (Nassime): the "Who's serving tonight?" screen: pick your character (male or female) and
// your name. Shown the first time the island opens, and from home (the pencil). Both
// characters are in 3D behind (world/playerStage.ts); here, only the text and the buttons.
//
// The main button reads "✏️ Serve as <name> ▸": the pencil and the name open an inline field
// to edit the name, the rest of the button confirms. The name defaults to the saved one, else
// the Reddit username. Same rule as the server (shared/profile.ts), saved server-side by the
// caller (POST /api/profile). The name is only ever written with textContent / value.
import { mountScreen, type Screen } from './screen';
import type { PlayerLook } from '../world/player';
import { checkDisplayName, DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from '../../shared/profile';

export type PlayerPickActions = {
  /** A character was tapped (the stage makes them wave). */
  onSelect(look: PlayerLook): void;
  /** Saves the choice; rejects with the server's words if it refuses the name. */
  onConfirm(look: PlayerLook, name: string): Promise<void>;
  /** Only when changing an earlier choice from the home screen. */
  onBack?(): void;
};

const LABELS: Record<PlayerLook, string> = { man: 'Male', woman: 'Female' };

export function showPlayerPick(actions: PlayerPickActions, current: PlayerLook | null, initialName: string): Screen {
  const screen = mountScreen(
    `
    <div class="pick">
      ${actions.onBack ? '<button class="btn btn--icon btn--ghost pick__back" data-back aria-label="Back">←</button>' : ''}
      <div class="pick__head">
        <div class="pick__title">Who's serving tonight?</div>
        <div class="pick__sub">Your server walks the island, and changes clothes in every place.</div>
      </div>
      <div class="pick__choices" role="radiogroup" aria-label="Your server">
        <button class="pick__choice" data-look="man" role="radio" aria-checked="false">${LABELS.man}</button>
        <button class="pick__choice" data-look="woman" role="radio" aria-checked="false">${LABELS.woman}</button>
      </div>
      <div class="pick__edit" data-edit-row hidden>
        <label class="name__label" for="player-name">Your name</label>
        <input class="name__input" id="player-name" data-input type="text" name="nickname"
          autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false"
          enterkeyhint="done" maxlength="${DISPLAY_NAME_MAX}" />
      </div>
      <div class="name__hint" data-hint aria-live="polite"></div>
      <button class="btn btn--primary pick__go" data-go disabled>
        <span class="pick__go-edit" data-edit aria-label="Edit your name">✏️ </span><span data-label>Pick one</span>
      </button>
      <div class="pick__note">You can change later from the home screen.</div>
    </div>
    `,
    'pick-screen',
  );
  let chosen: PlayerLook | null = null;
  let busy = false;
  const go = screen.el.querySelector<HTMLButtonElement>('[data-go]')!;
  const editIcon = screen.el.querySelector<HTMLElement>('[data-edit]')!;
  const label = screen.el.querySelector<HTMLElement>('[data-label]')!;
  const editRow = screen.el.querySelector<HTMLElement>('[data-edit-row]')!;
  const input = screen.el.querySelector<HTMLInputElement>('[data-input]')!;
  const hint = screen.el.querySelector<HTMLElement>('[data-hint]')!;
  const choices = [...screen.el.querySelectorAll<HTMLButtonElement>('[data-look]')];
  input.value = initialName.slice(0, DISPLAY_NAME_MAX);

  /** Button and hint follow the look and the name (textContent only: the name is the player's). */
  const refresh = (): void => {
    const check = checkDisplayName(input.value);
    editIcon.hidden = !chosen;
    if (!chosen) {
      label.textContent = 'Pick one';
      go.disabled = true;
    } else {
      // "Serve as " + name + " ▸": built from text nodes, never HTML
      const name = document.createElement('span');
      name.className = 'pick__go-name';
      name.dataset['edit'] = '';
      name.textContent = check.ok ? check.name : input.value.trim() || '…';
      label.replaceChildren('Serve as ', name, ' ▸');
      go.disabled = busy || !check.ok;
    }
    const typed = input.value.trim() !== '';
    hint.textContent = check.ok ? '' : typed ? check.error : `Type a name (${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters)`;
    hint.classList.toggle('name__hint--error', !check.ok);
    // an invalid name (e.g. a long Reddit username) opens the field by itself
    if (!check.ok && chosen) openEditor(false);
  };

  function openEditor(focus = true): void {
    editRow.hidden = false;
    if (focus) {
      input.focus();
      input.select();
    }
  }

  const select = (look: PlayerLook): void => {
    chosen = look;
    for (const b of choices) {
      const on = b.dataset.look === look;
      b.classList.toggle('pick__choice--on', on);
      b.setAttribute('aria-checked', String(on));
    }
    refresh();
    actions.onSelect(look);
  };
  for (const b of choices) {
    b.addEventListener('click', () => {
      const look = b.dataset.look;
      if (look === 'man' || look === 'woman') select(look);
    });
  }

  input.addEventListener('input', refresh);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && checkDisplayName(input.value).ok) {
      e.preventDefault();
      editRow.hidden = true;
      input.blur();
    }
  });

  go.addEventListener('click', (e) => {
    // the pencil or the name: edit; anywhere else on the button: confirm
    if (e.target instanceof Element && e.target.closest('[data-edit]')) {
      openEditor();
      return;
    }
    const check = checkDisplayName(input.value);
    if (!chosen || !check.ok || busy) return;
    busy = true;
    go.disabled = true;
    actions
      .onConfirm(chosen, check.name)
      .catch((err: unknown) => {
        busy = false;
        refresh();
        openEditor(false);
        hint.textContent = err instanceof Error ? err.message : "Couldn't save, try again";
        hint.classList.add('name__hint--error');
      });
  });
  if (actions.onBack) {
    const back = actions.onBack;
    screen.el.querySelector('[data-back]')?.addEventListener('click', back);
  }
  if (current) select(current);
  else refresh();
  return screen;
}
