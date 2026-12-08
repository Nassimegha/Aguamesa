// The inline view of the nightly post: what everyone sees in the Reddit feed before tapping.
// It must be light (no Three.js) and say in one look what tonight is: which night, where,
// the week's special, the community's drink of the day, and the player's own streak.
// First paint uses the post's own data (instant); /api/init then adds the player's state.
import { context, requestExpandedMode } from '@devvit/web/client';
import type { DailyService, LocationId, PlayerState } from '../shared/types';

const PLACES: Record<LocationId, string> = {
  cafe: 'the Midnight Café',
  beach: 'the Beach Bar',
  chalet: 'the Mountain Chalet',
  fair: 'the Funfair',
  pirate: 'the Pirate Ship',
  castle: 'the Haunted Castle',
};

const SPECIALS: Record<NonNullable<DailyService['special']>, string> = {
  blind_friday: '🙈 Lights Out Friday: every line vanishes once you start pouring',
  saturday_rush: '⚡ Rush Hour Saturday: seven glasses tonight',
  sunday_boss: '👑 Boss Cocktail Sunday: the last glass is a three-layer cocktail',
};

const $ = (id: string): HTMLElement => document.getElementById(id)!;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

function isLocation(v: unknown): v is LocationId {
  return typeof v === 'string' && v in PLACES;
}

/** Paints what is known about tonight (from the post data first, then from the server). */
function paintNight(night: number | undefined, location: LocationId | undefined, glasses: number, special?: DailyService['special']): void {
  if (night !== undefined) $('night').textContent = `Night #${night}${location ? ` · ${PLACES[location]}` : ''}`;
  $('where').textContent = `${glasses} strange customers · ${glasses} tricky glasses`;
  const sp = $('special');
  if (special) {
    sp.textContent = SPECIALS[special];
    sp.hidden = false;
  }
}

function paintDrink(drink: string | undefined): void {
  if (!drink) return;
  const el = $('drink');
  el.textContent = `🍹 Drink of the day: ${drink}`;
  el.hidden = false;
}

function paintPlayer(player: PlayerState, glasses: number): void {
  const me = $('me');
  const done = player.playedToday.length > 0 && player.playedToday.every(Boolean);
  const started = player.playedToday.some(Boolean);
  const bits: string[] = [];
  if (player.streak > 0) bits.push(`🔥 ${player.streak}-night streak`);
  if (player.streakFreezes > 0) bits.push(`🧊 ${player.streakFreezes}`);
  bits.push(`Server Lv. ${player.serverLevel}`);
  me.textContent = bits.join(' · ');
  me.hidden = false;
  const play = $('play');
  if (done) {
    play.textContent = "See tonight's results";
    $('free').hidden = false; // tonight's try is spent: practice is the way back in
    $('fine').textContent = 'Served! The next night opens at midnight UTC.';
  } else if (started) {
    play.textContent = `Finish tonight's ${glasses} glasses`;
  } else if (player.streak > 0) {
    $('fine').textContent = `Keep your 🔥 ${player.streak} alive: one try, same night for everyone.`;
  }
}

function readSpecial(v: unknown): DailyService['special'] {
  return v === 'blind_friday' || v === 'saturday_rush' || v === 'sunday_boss' ? v : undefined;
}

/** The fields of tonight the splash shows, from post data or from /api/init's `today`. */
function readNight(v: unknown): { night?: number; location?: LocationId; glasses: number; special: DailyService['special']; drink?: string } | undefined {
  if (!isRecord(v)) return undefined;
  const special = readSpecial(v['special']);
  const list = v['glasses'];
  const glasses = Array.isArray(list) ? list.length : typeof list === 'number' ? list : special === 'saturday_rush' ? 7 : 5;
  return {
    ...(typeof v['night'] === 'number' ? { night: v['night'] } : {}),
    ...(isLocation(v['location']) ? { location: v['location'] } : {}),
    ...(typeof v['drinkOfTheDay'] === 'string' ? { drink: v['drinkOfTheDay'] } : {}),
    glasses,
    special,
  };
}

function readPlayer(v: unknown): PlayerState | undefined {
  if (!isRecord(v)) return undefined;
  const { username, serverLevel, streak, streakFreezes, playedToday } = v;
  if (typeof username !== 'string' || typeof serverLevel !== 'number' || typeof streak !== 'number') return undefined;
  if (typeof streakFreezes !== 'number' || !Array.isArray(playedToday)) return undefined;
  return {
    username,
    serverLevel,
    streak,
    streakFreezes,
    playedToday: playedToday.map(Boolean),
    bestStreak: 0,
    lastPlayedDayId: null,
    tips: 0,
    stars: {},
    collection: [],
    decor: [],
  };
}

// 1) instant: the post's own data (night, location, special) pinned at publish time
// Outside Reddit (local dev, previews) the Devvit context may not exist: never crash the splash.
let postData: unknown;
try {
  postData = context.postData;
} catch {
  postData = undefined;
}
const fromPost = readNight(postData);
if (fromPost) paintNight(fromPost.night, fromPost.location, fromPost.glasses, fromPost.special);

// 2) the player's own night (streak, already served?) and the live drink of the day
fetch('/api/init')
  .then((r) => (r.ok ? r.json() : null))
  .then((init: unknown) => {
    if (!isRecord(init)) return;
    const today = readNight(init['today']);
    const player = readPlayer(init['player']);
    if (!today) return;
    paintNight(today.night, today.location, today.glasses, today.special);
    paintDrink(today.drink);
    if (player) paintPlayer(player, today.glasses);
  })
  .catch(() => {
    // offline or logged out: the static splash still invites to play
  });

$('play').addEventListener('click', (e) => requestExpandedMode(e, 'game'));
$('free').addEventListener('click', (e) => requestExpandedMode(e, 'freeplay'));
