// Day or Night on the island map (visual only: nothing here touches the nightly shift,
// the midnight-UTC reset, scoring or any game logic).
//
// - Automatic: the player's own local clock decides when a visit starts.
// - Manual: the Day/Night button wins over the clock for the rest of the VISIT: map reopened
//   from home, back from a level, any number of times, even if the clock crosses sunset or
//   sunrise meanwhile. A visit is one load of the game page: when the player leaves the game
//   completely the page is gone, the choice with it, and the next entry follows the clock again.
//   The choice lives in memory only (never localStorage, never sessionStorage), so nothing can
//   survive a full exit, and blocked storage can't matter.

/** First local hour that is Night (19:00) and first local hour that is Day again (06:00). */
export const NIGHT_STARTS_AT = 19;
export const DAY_STARTS_AT = 6;

/** Is it Night at this local hour (0-23)? */
export function isNightHour(hour: number): boolean {
  return hour >= NIGHT_STARTS_AT || hour < DAY_STARTS_AT;
}

/** The player's manual Day/Night choice for the current visit. */
export type VisitMode = {
  /** Night when the map opens: the manual choice if there is one, else the clock. */
  startsAtNight(now: Date): boolean;
  /** The player pressed the Day/Night button. */
  choose(night: boolean): void;
};

export function createVisitMode(): VisitMode {
  let manual: boolean | null = null;
  return {
    startsAtNight: (now) => manual ?? isNightHour(now.getHours()),
    choose(night) {
      manual = night;
    },
  };
}
