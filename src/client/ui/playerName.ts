// P2 (Nassime): "What's your name?", right after the character pick.
// The chosen character waves in 3D behind (world/playerStage.ts). The name is checked with
// the server's own rule (shared/profile.ts) and saved server-side (POST /api/profile), so
// it stays for good on every device. The name is only ever written with textContent / value.
import { mountScreen, type Screen } from './screen';
import { checkDisplayName, DISPLAY_NAME_MAX, DISPLAY_NAME_MIN } from '../../shared/profile';

export type PlayerNameActions = {
  /** Saves the name; rejects with the server's words if it refuses it. */
  onConfirm(name: string): Promise<void>;
  /** Back to the character pick. */
  onBack(): void;
};

export function showPlayerName(actions: PlayerNameActions, initial: string): Screen {
  const screen = mountScreen(
    `
    <div class="pick name">
      <button class="btn btn--icon btn--ghost pick__back" data-back aria-label="Back to the characters">←</button>
      <div class="pick__head">
        <div class="pick__title">What's your name?</div>
        <div class="pick__sub">Customers will greet you by it, and it signs your shared nights.</div>
      </div>
      <form class="name__form" data-form novalidate>
        <label class="name__label" for="player-name">Your name</label>
        <input class="name__input" id="player-name" data-input type="text" name="nickname"
          autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false"
          enterkeyhint="done" maxlength="${DISPLAY_NAME_MAX}" />
        <div class="name__hint" data-hint aria-live="polite"></div>
        <button class="btn btn--primary pick__go" data-go type="submit" disabled>That's me!</button>
      </form>
    </div>
    `,
    'pick-screen name-screen',
  );
  const input = screen.el.querySelector<HTMLInputElement>('[data-input]')!;
  const hint = screen.el.querySelector<HTMLElement>('[data-hint]')!;
  const go = screen.el.querySelector<HTMLButtonElement>('[data-go]')!;
  const form = screen.el.querySelector<HTMLFormElement>('[data-form]')!;
  let busy = false;

  const refresh = (): void => {
    const check = checkDisplayName(input.value);
    go.disabled = busy || !check.ok;
    // say what's wrong only once something is typed (an empty field is not an error yet)
    hint.textContent = check.ok || input.value.trim() === '' ? `${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters` : check.error;
    hint.classList.toggle('name__hint--error', !check.ok && input.value.trim() !== '');
  };

  input.value = initial.slice(0, DISPLAY_NAME_MAX);
  input.addEventListener('input', refresh);
  refresh();

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const check = checkDisplayName(input.value);
    if (!check.ok || busy) return;
    busy = true;
    go.disabled = true;
    go.textContent = 'Saving…';
    actions
      .onConfirm(check.name)
      .catch((err: unknown) => {
        busy = false;
        go.textContent = "That's me!";
        refresh();
        hint.textContent = err instanceof Error ? err.message : "Couldn't save, try again";
        hint.classList.add('name__hint--error');
      });
  });
  screen.el.querySelector('[data-back]')?.addEventListener('click', actions.onBack);
  return screen;
}
