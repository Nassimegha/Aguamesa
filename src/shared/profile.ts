// src/shared/profile.ts
// The player's chosen name: one rule for the server (POST /api/profile refuses
// a bad name) and the client (the "That's me!" button stays off until the name
// passes). The name is always shown with textContent, never innerHTML.

export type PlayerLookChoice = 'man' | 'woman';

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 16;

export type NameCheck = { ok: true; name: string } | { ok: false; error: string };

/** Letters of any script (accents, Arabic…), their marks, digits, space, - and _. */
const ALLOWED = /^[\p{L}\p{M}\p{N} _-]+$/u;
const HAS_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/**
 * Small insult filter (English, French, Darija in Latin letters and Arabic script).
 * LONG words are refused anywhere in the name; SHORT ones only as a whole word, so
 * ordinary names that happen to contain them ("Dickens", "computer") still pass.
 */
const BLOCK_ANYWHERE = [
  'fuck', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'slut', 'asshole',
  'putain', 'salope', 'connard', 'connasse', 'encule', 'niquer', 'batard',
  'qahba', '9ahba', 'kahba', 'zamel', 'nikmok', 't9awed', 'tabon', 'zebi',
  'قحبة', 'زامل', 'طبون',
];
const BLOCK_WORD = [
  'shit', 'cunt', 'dick', 'pussy', 'nazi', 'hitler', 'retard', 'bastard',
  'merde', 'pute', 'nique', 'pd', 'fdp', 'ntm', 'tg', 'zeb', 'zok', 'zab', 'زب', 'نيك',
];

/** Lowercase, no accents (Latin), leetspeak undone for the usual swaps. */
function fold(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0]/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/[@]/g, 'a')
    .replace(/[$]/g, 's');
}

export function isOffensive(name: string): boolean {
  const lower = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const variants = [lower, fold(lower)];
  for (const v of variants) {
    const words = v.split(/[\s_-]+/).filter(Boolean);
    const glued = words.join('');
    if (BLOCK_ANYWHERE.some((w) => glued.includes(w.replace(/\s/g, '')))) return true;
    if (words.some((w) => BLOCK_WORD.includes(w))) return true;
  }
  return false;
}

/**
 * Checks and tidies a name: trimmed, spaces collapsed, NFC. 2 to 16 characters
 * (counted as the player sees them, so "Nassime" = 7 and Arabic letters count once).
 */
export function checkDisplayName(raw: unknown): NameCheck {
  if (typeof raw !== 'string') return { ok: false, error: 'Type a name' };
  const name = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  const length = [...name].length;
  if (length < DISPLAY_NAME_MIN) return { ok: false, error: `At least ${DISPLAY_NAME_MIN} characters` };
  if (length > DISPLAY_NAME_MAX) return { ok: false, error: `${DISPLAY_NAME_MAX} characters at most` };
  if (!ALLOWED.test(name) || !HAS_LETTER_OR_DIGIT.test(name)) {
    return { ok: false, error: 'Letters, numbers, spaces, - and _ only' };
  }
  if (isOffensive(name)) return { ok: false, error: 'Please pick another name' };
  return { ok: true, name };
}

export function isLookChoice(value: unknown): value is PlayerLookChoice {
  return value === 'man' || value === 'woman';
}
