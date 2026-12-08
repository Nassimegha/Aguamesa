// src/client/game/specialNights.ts — P2
// Special Nights practice: try the week's specials any day, like Free Play (nothing goes to
// the server: no leaderboard, no streak, no tips). Same rules as the server's fallback night
// (src/server/fallback.ts, not imported: server code stays out of the client):
//   - Lights Out Friday: every glass hidden_line;
//   - Rush Hour Saturday: 7 glasses (scored out of 700);
//   - Boss Cocktail Sunday: the last glass is layers3;
//   - Regular Night: 5 glasses, mixed twists, as Free Play.
// Internal ids stay the DailyService['special'] ones (blind_friday, saturday_rush, sunday_boss).
import type { DailyService, GlassSpec } from '../../shared/types';

export type SpecialNight = 'regular' | NonNullable<DailyService['special']>;

export const SPECIAL_NIGHTS: readonly SpecialNight[] = ['regular', 'blind_friday', 'saturday_rush', 'sunday_boss'];

/** Player-facing names (the home card, the picker, the HUD label). */
export const SPECIAL_NIGHT_NAMES: Readonly<Record<SpecialNight, string>> = {
  regular: 'Regular Night',
  blind_friday: 'Lights Out Friday',
  saturday_rush: 'Rush Hour Saturday',
  sunday_boss: 'Boss Cocktail Sunday',
};

/** How many glasses a night of this kind serves. */
export function glassCountFor(night: SpecialNight): number {
  return night === 'saturday_rush' ? 7 : 5;
}

/**
 * The night's glasses from a pool of glasses (already shuffled, ideally with at least
 * glassCountFor(night) of them; a short pool is cycled). Copies: the pool is never changed.
 */
export function buildSpecialNight(night: SpecialNight, pool: readonly GlassSpec[]): GlassSpec[] {
  if (pool.length === 0) throw new Error('No glasses to build a night from');
  const count = glassCountFor(night);
  const glasses = Array.from({ length: count }, (_, i): GlassSpec => ({ ...pool[i % pool.length]! }));
  if (night === 'blind_friday') for (const g of glasses) g.twist = 'hidden_line';
  if (night === 'sunday_boss') glasses[count - 1]!.twist = 'layers3';
  return glasses;
}

/** Which card tonight's real night matches (no special = a regular night). */
export function tonightsKind(special: DailyService['special'] | undefined): SpecialNight {
  return special ?? 'regular';
}
