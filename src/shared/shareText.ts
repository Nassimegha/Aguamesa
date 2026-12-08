// src/shared/shareText.ts
// The night's share comment, posted under the player's own Reddit account:
//
//   Nassime served Night #12: 430/500 · 🔥5 nights
//
//   🟩🟩🟨🟩🟥
//
// One square per glass, like Wordle: the night at a glance, no spoilers.
// The blank line is how Reddit markdown breaks a line (a single \n is joined).
// Built by the server (night.ts) and shown as-is on the result screen.

export type SharedGlass = { score: number; overflow: boolean };

/** 🟩 95+ · 🟨 70-94 · 🟧 under 70 · 🟥 spilled. */
export function squareFor(glass: SharedGlass): string {
  if (glass.overflow) return '🟥';
  if (glass.score >= 95) return '🟩';
  if (glass.score >= 70) return '🟨';
  return '🟧';
}

export function buildShareText(name: string, night: number, glasses: readonly SharedGlass[], total: number, streak: number): string {
  const max = glasses.length * 100; // 500, or 700 on a Saturday rush
  const nights = `🔥${streak} ${streak === 1 ? 'night' : 'nights'}`;
  return `${name} served Night #${night}: ${total}/${max} · ${nights}\n\n${glasses.map(squareFor).join('')}`;
}
