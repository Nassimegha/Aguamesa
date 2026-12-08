// src/client/game.ts — the game's real entry point.
// Wires together: P2's 3D world (world/*), P1's game engine (game/*), P3's server
// (api.ts / mockApi.ts), for:
//   - Tonight's Shift (00 §2, the 7 steps),
//   - Levels mode (00 §1, 10 levels per location, 1 to 3 stars),
//   - the map and Visit mode (Map → Enter: explore a location and its 30 customers without
//     using up today's try; direct link ?visit=<location> for the team and the judges).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { api, type GameApi } from './api';
import { mockApi } from './mockApi';
import { createScene } from './world/scene';
import {
  DECOR_TIER_NAMES,
  decorTierForLevels,
  levelsClearedIn,
  levelsForTier,
  nextDecorLine,
  loadLocation,
  MAX_DECOR_TIER,
  type LocationId,
  type LoadedLocation,
} from './world/location';
import { spawnCustomer, type Customer, type PourOutcome } from './world/customers';
import { pickCustomers, rosterFor, spotFor, type CustomerInfo } from './world/roster';
import { loadMap } from './world/map';
import { saveLook, savedLook } from './world/player';
import { showPlayerStage } from './world/playerStage';
import { showPlayerPick } from './ui/playerPick';
import type { PlayerLook } from './world/player';
import { showSpecialNights } from './ui/specialNights';
import {
  buildSpecialNight,
  glassCountFor,
  SPECIAL_NIGHT_NAMES,
  tonightsKind,
  type SpecialNight,
} from './game/specialNights';
import { showHome } from './ui/home';
import { showNightResult, showPracticeResult } from './ui/nightResult';
import { showLeaderboard } from './ui/leaderboard';
import { showShelf } from './ui/shelf';
import { streakLine } from './ui/streak';
import { showLevelSelect, showLevelResult, type LevelCard } from './ui/levels';
import { showVisitPanel } from './ui/visit';
import { hasSeenTour, showTour } from './ui/tour';
import { showToast } from './ui/toast';
import { showModePick } from './ui/modePick';
import {
  clearMode,
  newlyUnlocked,
  nextLevelToPlay,
  nextPlace,
  saveMode,
  savedMode,
  starsIn,
  STARS_TO_UNLOCK,
  unlockedPlaces,
  unlockNeed,
  type GameMode,
} from './progress';
import { MESSAGE_FADE_MS, SPEECH_MS, SPEECH_REACTION_MS, TOAST_MS } from './ui/timings';
import { STREAK_REWARD_IDS } from './world/streakRewards';
import { createHud, tipFor, type ExitControl, type Hud } from './ui/hud';
import type { Screen } from './ui/screen';
import { showLoadError } from './ui/error';
import { createGlassStage, type GlassStage } from './game/glassStage';
import { RoundAbortedError, playNight, playRound } from './game/round';
import { playLevel } from './game/levelPlayer';
import { levelIds, loadLevel } from './game/levels';
import { createGameAudio } from './game/audio';
import { glassScreenPoint, showTutorialIfFirstTime, type Tutorial } from './game/tutorial';
import type { DailyService, GlassSpec, Level, PlayerState } from '../shared/types';

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const gameApi: GameApi = isLocal ? mockApi : api;

const LOCATIONS: readonly LocationId[] = ['cafe', 'beach', 'chalet', 'fair', 'pirate', 'castle'];
const isLocation = (v: string | null | undefined): v is LocationId => !!v && (LOCATIONS as readonly string[]).includes(v);

/**
 * Tonight's Shift — the REAL night for Reddit players (1 try per night, score recomputed by the
 * server, streak 🔥, leaderboard, sharing) — is played wherever the server says: night.location
 * rotates across the 6 locations. The other locations are in Free Play (unlimited games for the team,
 * the judges and practice: same rules and same scoring formula, without sending anything to the
 * server). isRealShift() (see `today` below) compares against today's night.location.
 */

/** Names, one-line pitch (Visit mode) and the drinks on each location's chalkboard. */
const LOCATION_INFO: Record<LocationId, { name: string; blurb: string; specials: string[] }> = {
  cafe: { name: 'Midnight Café', blurb: 'Where every night begins. Hold to pour, release right on the line.',
    specials: ['Moonlight Latte', 'Giant Mug Stout', 'Fairy Fizz', 'Ghost Chai'] },
  beach: { name: 'Beach Bar', blurb: 'Coconuts, sea spray and a crab who tips in shells.',
    specials: ['Coconut Cooler', 'Sunset Punch', 'Sea Breeze', 'Mango Wave'] },
  chalet: { name: 'Mountain Chalet', blurb: 'Hot drinks by the fire. Mind the steam on cold glasses.',
    specials: ['Hot Cocoa', 'Spiced Cider', 'Alpine Tea', 'Marshmallow Melt'] },
  fair: { name: 'Funfair', blurb: 'Lights, prizes and a crowd that never stops moving.',
    specials: ['Cotton Candy Soda', 'Popcorn Shake', 'Lucky Lemonade', 'Carousel Cola'] },
  pirate: { name: 'Pirate Ship', blurb: 'Below deck, the lantern swings. So does your pour.',
    specials: ['Grog (No Rum)', 'Kraken Ink Tea', 'Treasure Tonic', 'Salty Sailor'] },
  castle: { name: 'Haunted Castle', blurb: 'Candles, cobwebs and customers who are mostly see-through.',
    specials: ['Phantom Punch', 'Bat Brew', 'Witch Hazel Tea', 'Pumpkin Spice'] },
};

/** The week's specials, in words (home screen). Same rules as server/calendar.ts. */
const SPECIAL_TEXT: Record<NonNullable<DailyService['special']>, string> = {
  blind_friday: '🙈 Lights Out Friday: every line vanishes once you start pouring',
  saturday_rush: '⚡ Rush Hour Saturday: seven glasses tonight',
  sunday_boss: '👑 Boss Cocktail Sunday: the last glass is a three-layer cocktail',
};

const SHORT_NAME: Record<LocationId, string> = {
  cafe: 'Café',
  beach: 'Beach',
  chalet: 'Chalet',
  fair: 'Fair',
  pirate: 'Ship',
  castle: 'Castle',
};

const canvas = document.getElementById('bg') as HTMLCanvasElement;
const game = createScene(canvas);
game.start();
// Local dev only: lets the browser console / Playwright inspect the 3D scene (framing work).
if (isLocal) Object.assign(window, { __aguamesa: { game, THREE } });

let activeScreen: Screen | null = null;
let player: PlayerState | null = null;
let today: DailyService | null = null;

/**
 * The player's character: the server profile first (it survives app updates and follows the
 * player to every device), then this device's cache, then a default.
 */
function currentLook(): PlayerLook {
  return player?.look ?? savedLook() ?? 'woman';
}
/** Player (places open with stars) or Judge (everything open): chosen on "Who's playing?". */
function currentMode(): GameMode {
  return savedMode() ?? 'player';
}
/** The places this player can enter now (Judge: all 6). Tonight's Shift ignores this. */
function openPlaces(): LocationId[] {
  return unlockedPlaces(player?.stars ?? {}, currentMode());
}
/** "🔒 15★ at the Midnight Café · 7/15" (the map pin, its toast, the Levels tab). */
function lockText(place: LocationId): string {
  const need = unlockNeed(player?.stars ?? {}, place);
  if (!need) return '';
  return `🔒 ${STARS_TO_UNLOCK}★ at the ${LOCATION_INFO[need.prev].name} · ${need.have}/${STARS_TO_UNLOCK}`;
}
function explainLock(place: LocationId): void {
  showToast(`${LOCATION_INFO[place].name} is locked`, lockText(place));
}
const PLACE_EMOJI: Record<LocationId, string> = { cafe: '☕', beach: '🏖', chalet: '🏔', fair: '🎡', pirate: '🏴‍☠️', castle: '🏰' };
/** Practice runs (Special Nights, the tour) go to an open place that is not tonight's real shift. */
function practicePlace(): LocationId {
  return openPlaces().find((l) => !isRealShift(l)) ?? 'cafe';
}

/** Name + character are on the server: the pick and name screens never show again by themselves. */
function hasProfile(): boolean {
  return Boolean(player?.displayName && player.look);
}
/** True for the location Tonight's Shift plays at — the server's night.location for today. */
const isRealShift = (l: LocationId): boolean => today?.location === l;
function closeScreen(): void {
  activeScreen?.unmount();
  activeScreen = null;
}

// Black fade between two scenes (map → location, menu → level).
const fade = document.createElement('div');
fade.className = 'scene-fade';
document.body.appendChild(fade);
fade.addEventListener('transitionend', () => {
  if (!fade.classList.contains('scene-fade--on')) fade.style.backgroundImage = ''; // free the snapshot
});
const wait =(ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/**
 * Cross-fade between two 3D scenes, never through black: the last frame of the scene we leave
 * is frozen on top (a snapshot of the canvas), the next scene loads underneath, then the
 * snapshot dissolves into it with a slight zoom. Falls back to the dark fade if the canvas
 * can't be read.
 */
async function fadeOut(): Promise<void> {
  let snap: string;
  try {
    game.renderer.render(game.scene, game.camera); // read in the same task: no preserveDrawingBuffer needed
    snap = canvas.toDataURL('image/jpeg', 0.82);
  } catch {
    snap = '';
  }
  if (snap.length > 2000) {
    fade.style.backgroundImage = `url(${snap})`;
    fade.classList.add('scene-fade--snap', 'scene-fade--on');
    await wait(40);
    return;
  }
  fade.style.backgroundImage = '';
  fade.classList.add('scene-fade--on');
  await wait(470);
}
function fadeIn(): void {
  // let the next scene draw one frame first, then dissolve the snapshot into it
  requestAnimationFrame(() => {
    fade.classList.remove('scene-fade--snap');
    requestAnimationFrame(() => fade.classList.remove('scene-fade--on'));
  });
}

/**
 * A 3D load failed (island, location, model): never leave the user on a black
 * screen. The fade sits above every screen (z-index), so clear it first, then
 * show a message with a way back home.
 */
function showFatalLoadError(
  title: string,
  err: unknown,
  options: { retry?: () => void | Promise<void>; map?: boolean } = {},
): void {
  console.error(`[aguamesa] ${title}:`, err);
  fadeIn();
  closeScreen();
  const retry = options.retry;
  const message = err instanceof Error && err.message ? err.message : String(err);
  activeScreen = showLoadError(title, message, {
    onHome: () => goHome(),
    ...(retry
      ? {
          onRetry: () => {
            closeScreen();
            // A retry that fails shows the error again instead of black-screening.
            void Promise.resolve()
              .then(() => retry())
              .catch((retryErr: unknown) => showFatalLoadError(title, retryErr, options));
          },
        }
      : {}),
    ...(options.map
      ? {
          onMap: () => {
            closeScreen();
            void openMap();
          },
        }
      : {}),
  });
}

/**
 * Back to the home screen. If the server can't be reached (init fails), show a
 * message with "Try Again" instead of a black screen.
 */
function goHome(): void {
  closeScreen();
  boot().catch((err: unknown) => showFatalLoadError("Couldn't reach the café", err, { retry: () => goHome() }));
}

/** Opens a Reddit URL (the shared comment) inside the app; a new tab in local dev. */
function openUrl(url: string): void {
  if (isLocal) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  import('@devvit/web/client')
    .then((m) => m.navigateTo(url))
    .catch((err: unknown) => console.error('[aguamesa] navigateTo:', err));
}

/**
 * Counter framing.
 * - Portrait (phones, the main target): a bartender's view. The customer stands right
 *   BEHIND the glass, facing you; the glass sits low in the middle, in reach of the thumb;
 *   the chalkboard stays whole at the top right. The field of view is computed from the
 *   screen's aspect ratio so the back bar (≈ 1 m wide) fits every phone, narrow or wide.
 * - Landscape (desktop): customer beside the glass, as the decor was built.
 */
const PORTRAIT_TARGET = new THREE.Vector3(-0.03, 0.2, 0.5);
const LANDSCAPE_TARGET = new THREE.Vector3(-0.02, 0.22, 0.5);
const isPortrait = (): boolean => game.camera.aspect < 1;

function cameraTarget(): THREE.Vector3 {
  return (isPortrait() ? PORTRAIT_TARGET : LANDSCAPE_TARGET).clone();
}

function frameGameplayCamera(): void {
  const cam = game.camera;
  if (isPortrait()) {
    // Half-width of the view at the back wall (≈ 1.6 m away) ≈ 0.5 m.
    const halfWidthTan = 0.33;
    cam.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(halfWidthTan / cam.aspect)), 50, 76);
    cam.position.set(-0.03, 0.4, -0.78);
  } else {
    // Desktop / landscape (judges on reddit.com): step back to show the whole bar, back wall
    // to counter, instead of a close-up where the customer fills the screen.
    cam.fov = 44;
    cam.position.set(-0.02, 0.5, -1.0);
  }
  cam.updateProjectionMatrix();
  cam.lookAt(cameraTarget());
}

/** Levels of a place cleared (≥ 1★) by this player: what grows that place's decor. */
const clearedIn = (location: LocationId): number => levelsClearedIn(player?.stars ?? {}, location);

/**
 * A place's decor tier (1..5). Player mode: from the levels cleared in THAT place (a new item
 * every 2 levels, full bar at 8). Judge mode: the full bar everywhere.
 */
const playerDecorTier = (location: LocationId): number =>
  currentMode() === 'judge' ? MAX_DECOR_TIER : decorTierForLevels(clearedIn(location));

/** The highest decor tier this device has already shown, per place (new items "pop" in once). */
const seenTierKey = (location: LocationId): string => `aguamesa.seenDecorTier.${location}`;
function seenDecorTier(location: LocationId): number {
  try {
    return Number(window.localStorage.getItem(seenTierKey(location))) || 0;
  } catch {
    return 0;
  }
}
function markDecorTierSeen(location: LocationId, tier: number): void {
  try {
    window.localStorage.setItem(seenTierKey(location), String(tier));
  } catch {
    // storage blocked: the pop simply won't play
  }
}

/** "Your bar grew: Mirror & photos!" (the item a tier adds in that place). */
const barGrewTitle = (location: LocationId, tier: number): string =>
  `Your bar grew: ${DECOR_TIER_NAMES[location][tier - 2] ?? 'something new'}!`;
/** Tiers already announced on a level result: the pop on the next visit then stays silent. */
const announcedTier = new Map<LocationId, number>();

/**
 * Dresses a bar for the player: this place's decor tier and their streak rewards. If the bar
 * grew since this device last saw it, the new decor drops in with a bounce and a banner names
 * it (unless the level result already said so).
 */
function dressBar(loc: LoadedLocation, location: LocationId): void {
  const tier = playerDecorTier(location);
  const seen = seenDecorTier(location);
  loc.setStreakRewards(player?.decor ?? [], player?.username);
  if (seen > 0 && tier > seen) {
    loc.setDecorTier(seen);
    window.setTimeout(() => {
      loc.setDecorTier(tier, true);
      if ((announcedTier.get(location) ?? 0) < tier) showToast(barGrewTitle(location, tier), LOCATION_INFO[location].name);
    }, 900);
  } else {
    loc.setDecorTier(tier);
  }
  markDecorTierSeen(location, tier);
}

/** Visit preview: every streak reward at bar level 5, the player's own below. */
const ALL_STREAK_REWARDS: readonly string[] = Object.values(STREAK_REWARD_IDS);



/**
 * Downloads a session's customer and glass .glb files ahead of time (THREE.Cache keeps
 * them): when the next customer arrives, they appear right away, with no stutter.
 */
const fileLoader = new THREE.FileLoader().setResponseType('arraybuffer');
function preload(urls: Iterable<string>): void {
  for (const u of new Set(urls)) fileLoader.load(u, undefined, undefined, () => {});
}

// ---------------------------------------------------------------------------
// One customer at the counter + their speech bubble (follows the top of their head).
// Shared by Tonight's Shift, Levels and Visit.
// ---------------------------------------------------------------------------
interface Counter {
  show(info: CustomerInfo): void;
  react(outcome: PourOutcome): void;
  say(name: string, text: string, ms?: number): void;
  idle(): void;
  dispose(): void;
}

function createCounter(loc: LoadedLocation): Counter {
  const bubble = document.createElement('div');
  bubble.className = 'speech-bubble';
  document.body.appendChild(bubble);
  let bubbleUntil = 0;
  let clock = 0;
  let active: Customer | null = null;
  // A customer loads lazily: if it arrives after the next one (or the end), it is discarded.
  let token = 0;
  const box = new THREE.Box3();
  const head = new THREE.Vector3();
  let bx = -1;
  let by = -1;

  const stop = game.onTick((dt) => {
    clock += dt;
    const on = clock < bubbleUntil;
    bubble.classList.toggle('speech-bubble--on', on);
    if (!on) return;
    if (active) {
      box.setFromObject(active.root);
      head.set((box.min.x + box.max.x) / 2, box.max.y + 0.03, (box.min.z + box.max.z) / 2);
    } else if (loc.dialogueAnchor) {
      loc.dialogueAnchor.getWorldPosition(head);
    } else return;
    const p = head.project(game.camera);
    const r = canvas.getBoundingClientRect();
    const w = bubble.offsetWidth / 2 + 12;
    const x = THREE.MathUtils.clamp(r.left + (p.x * 0.5 + 0.5) * r.width, w, innerWidth - w);
    const y = THREE.MathUtils.clamp(r.top + (-p.y * 0.5 + 0.5) * r.height, 120, innerHeight * 0.62);
    // smoothing: the bubble does not jump while the customer animates
    bx = bx < 0 ? x : bx + (x - bx) * Math.min(1, dt * 10);
    by = by < 0 ? y : by + (y - by) * Math.min(1, dt * 10);
    bubble.style.transform = `translate(${bx}px, ${by}px) translate(-50%, -100%)`;
  });

  return {
    show(info) {
      const t = ++token;
      active?.dispose();
      active = null;
      bx = by = -1;
      spawnCustomer(game, info.id, spotFor(info.size, isPortrait() ? 'portrait' : 'landscape'))
        .then((c) => {
          if (t !== token) c.dispose();
          else active = c;
        })
        .catch((err: unknown) => console.error('[aguamesa] customer:', err));
    },
    react(outcome) {
      active?.reactTo(outcome);
    },
    say(name, text, ms = SPEECH_MS) {
      // text only (the line may hold the player's chosen name): no HTML ever
      const who = document.createElement('b');
      who.textContent = name;
      bubble.replaceChildren(who, document.createTextNode(text));
      bubbleUntil = clock + ms / 1000;
    },
    idle() {
      active?.idle();
    },
    dispose() {
      token++;
      active?.dispose();
      active = null;
      stop();
      bubble.remove();
    },
  };
}

/** What customers say after a pour: a pool per outcome, so the 180 regulars don't all talk alike. */
const REACTIONS = {
  spill: ['Whoa! My shirt!', 'It’s… everywhere.', 'I asked for a drink, not a bath!', 'Napkins. Many napkins.', 'That’s one way to wake me up.', 'My poor shoes!'],
  perfect: ['Perfect. Just perfect!', 'Right on the line. Marry me.', 'Now THAT is craftsmanship.', 'I’m telling all my friends.', 'Not a drop out of place!', 'You make it look easy.'],
  good: ['Not bad at all.', 'I’ll take it!', 'Close. Very close.', 'Solid pour, friend.', 'A fine glass, thank you.', 'Almost art.'],
  meh: ['Hmm… close enough?', 'I’ve seen fuller.', 'Is this a sample size?', 'Brave choice.', 'Interesting… interpretation.', 'Next time, maybe.'],
};

/** Stable pick: the same customer and glass always say the same thing. */
function reactionFor(o: PourOutcome, who: string, index: number): string {
  const pool = o.overflow ? REACTIONS.spill : o.score >= 95 ? REACTIONS.perfect : o.score >= 70 ? REACTIONS.good : REACTIONS.meh;
  let h = index * 31;
  for (const ch of who) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length]!;
}

// ---------------------------------------------------------------------------
// One session at the counter: decor, glass, customers, bubbles, HUD.
// ---------------------------------------------------------------------------
interface CafeSession {
  loc: LoadedLocation;
  stage: GlassStage;
  hud: Hud;
  onGlassStart(index: number, spec: GlassSpec): void;
  onPourEnd(index: number, outcome: PourOutcome): void;
  close(): void;
}

async function openCafe(
  location: LocationId,
  hudLabel: string,
  glasses: readonly GlassSpec[],
  options: {
    goal?: string;
    chalkNight: number;
    tips: boolean;
    seed?: string;
    forceTutorial?: boolean;
    exit?: ExitControl;
    /** A line under the HUD bar (Player mode levels: the next decor reward). */
    note?: string;
  },
): Promise<CafeSession> {
  // Who comes tonight: a draw fixed by the date for Tonight's Shift (same evening for
  // everyone), random in Levels mode. The .glb files start downloading right away.
  const guests = pickCustomers(location, glasses.length, options.seed);
  preload([...guests.map((c) => `/assets/models/char_${c.id}.glb`), ...glasses.map((g) => `/assets/models/glass_${g.model}.glb`)]);
  const streak = player?.streak ?? 0;

  let loc: LoadedLocation;
  try {
    loc = await loadLocation(game, location);
  } catch (err: unknown) {
    // Callers only log: surface the failure here, or the user is stuck on a
    // black canvas (or behind the fade) with no way back.
    showFatalLoadError(`${LOCATION_INFO[location].name} didn't load`, err, { map: true });
    throw err;
  }
  // The bar grows with the player: decor tier from the server level, streak rewards on the counter.
  dressBar(loc, location);
  frameGameplayCamera();
  fadeIn();
  const sound = createGameAudio();
  const stage = createGlassStage({ game, inputElement: canvas, placeGlass: (root) => loc.placeGlass(root), sound });
  const hud = createHud(hudLabel, options.goal, streak, options.tips, sound, options.exit, options.note);
  loc.setChalkboard({
    night: options.chalkNight,
    streak,
    specials: LOCATION_INFO[location].specials,
    drink: today?.drinkOfTheDay,
    server: player?.displayName,
  });
  const counter = createCounter(loc);
  let current: CustomerInfo | null = null;
  let tutorial: Tutorial | null = null;
  let tutorialShown = false;
  // Pressing to pour (finger, mouse or Space, like game/input.ts) closes the score card at once.
  const hidePopOnPointer = (e: PointerEvent): void => {
    if (e.isPrimary) hud.hidePop();
  };
  const hidePopOnKey = (e: KeyboardEvent): void => {
    if (e.code === 'Space') hud.hidePop();
  };
  canvas.addEventListener('pointerdown', hidePopOnPointer);
  window.addEventListener('keydown', hidePopOnKey);

  return {
    loc,
    stage,
    hud,
    onGlassStart(index, spec) {
      hud.setGlass(index, glasses.length, spec.twist === 'layers3' ? 3 : spec.twist === 'layers2' ? 2 : 1);
      current = guests[index] ?? guests[0]!;
      counter.show(current);
      // The first customer notices the streak (00 §1), the next ones say their line.
      const talk = index === 0 ? streakLine(streak) : null;
      // ...and greets the player by the name they chose ("Hey Nassime! ...").
      const hello = index === 0 && player?.displayName ? `Hey ${player.displayName}! ` : '';
      counter.say(current.name, hello + (talk ?? current.line));
      // First time ever (or ?tutorial=1): the animated hand shows "hold to pour" on the first
      // glass. It points at the glass once it is on the counter, and leaves on the first press.
      if (!tutorialShown) {
        tutorialShown = true;
        tutorial = showTutorialIfFirstTime({
          inputElement: canvas,
          anchor: () => {
            const g = stage.current?.glass;
            if (g) return glassScreenPoint(g, game.camera, canvas);
            const r = canvas.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 };
          },
          force: options.forceTutorial === true || new URLSearchParams(window.location.search).has('tutorial'),
        });
      }
    },
    onPourEnd(index, outcome) {
      counter.react(outcome);
      hud.showPour(outcome.score, outcome.overflow);
      if (current) counter.say(current.name, reactionFor(outcome, current.id, index), SPEECH_REACTION_MS);
    },
    close() {
      canvas.removeEventListener('pointerdown', hidePopOnPointer);
      window.removeEventListener('keydown', hidePopOnKey);
      tutorial?.dismiss();
      counter.dispose();
      hud.dispose();
      stage.clear();
      sound.dispose();
      loc.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Tonight's Shift: the real night, at the location decided by the server (night.location), with that
// location's customers (draw fixed by the date, the same for everyone).
// ---------------------------------------------------------------------------
async function playTonight(night: DailyService): Promise<void> {
  const location = night.location;
  let exited = false;
  const s = await openCafe(location, `Night #${night.night}`, night.glasses, {
    chalkNight: night.night,
    tips: true,
    seed: night.dayId,
    exit: {
      ariaLabel: 'Back to the map',
      onExit: () => {
        if (exited) return;
        exited = true;
        void (async () => {
          await fadeOut();
          s.close();
          // Glasses poured so far are saved server-side (POST /pour after each
          // glass): refresh the player so re-entering the night skips them.
          try {
            const init = await gameApi.init();
            player = player ? { ...init.player, stars: { ...init.player.stars, ...player.stars } } : init.player;
            today = init.today;
          } catch (err: unknown) {
            console.error('[aguamesa] exit refresh:', err);
          }
          // the bar stays on screen until the island is ready; the player starts at this place
          await openMap(location);
          fadeIn();
        })();
      },
    },
  });
  let ended = false;
  try {
    await playNight({
      today: night,
      api: gameApi,
      // One try per day (00 §1): glasses already poured are skipped.
      playedToday: player?.playedToday ?? [],
      aborted: () => exited,
      playGlass: s.stage.playGlass,
      events: {
        onGlassStart: s.onGlassStart,
        onPourEnd: s.onPourEnd,
        onServerResult: (index, result) => {
          // Fewer than 5 other pours: the server seeds crowdLine = the glass line and
          // beatPercent = 50 (server/crowd.ts). Don't draw or claim a crowd that isn't there.
          const line = night.glasses[index]?.line;
          const seeded = result.beatPercent === 50 && line !== undefined && Math.abs(result.crowdLine - line) < 1e-6;
          if (!seeded) s.stage.showCrowd(index, result);
          s.hud.showServer(index, { ...result, seeded });
        },
        onGlassSkipped: (index) => console.log(`[aguamesa] glass ${index + 1} already played today`),
        onError: (err) => console.error('[aguamesa] night:', err),
        onNightEnd: (summary) => {
          if (exited) return;
          ended = true;
          s.close();
          closeScreen();
          activeScreen = showNightResult(
            summary,
            {
              onShare: async (event) => {
                // Posting as the player needs Reddit's run-as-user consent for
                // SUBMIT_COMMENT (declared as asUser in devvit.json): ask from
                // this trusted tap, or the server's submitComment(runAs USER)
                // is refused. Local dev has no Devvit shell (and uses mockApi
                // anyway), so skip the check there.
                if (!isLocal) {
                  let allowed = true;
                  try {
                    const { canRunAsUser } = await import('@devvit/web/client');
                    allowed = await canRunAsUser(event);
                  } catch (err: unknown) {
                    // Consent check unavailable (old client): try the share
                    // anyway; the server's answer will say what is missing.
                    console.error('[aguamesa] canRunAsUser:', err);
                  }
                  if (!allowed) {
                    throw new Error('Reddit needs your OK to post as you — tap Share and allow it');
                  }
                }
                return gameApi.share(summary.dayId);
              },
              onOpenComment: (url) => openUrl(url),
              onClose: () => goHome(),
              // never stuck until tomorrow: continue in Free Play
              onPlayMore: () => openMap(),
            },
            // the bar now grows with levels cleared in each place, not with tonight's tips
          );
        },
      },
    });
  } catch (err: unknown) {
    // Leaving mid-game stops the night quietly: nothing more is sent, no summary shows.
    if (exited) return;
    // The night summary failed even after retries (network, server). Never leave the player
    // stuck at the counter: the pours already sent are saved server-side, so "Try Again"
    // reopens the night, skips them and asks for the summary again.
    if (!ended) s.close();
    showFatalLoadError("Your shift couldn't be saved yet", err, {
      retry: async () => {
        await boot();
        const latest = today;
        if (latest) {
          closeScreen();
          await fadeOut();
          await playTonight(latest);
        }
      },
    });
  }
}

// ---------------------------------------------------------------------------
// Free Play (locations 1 to 5): unlimited games, for the team, the judges and practice.
// Same game (5 glasses, same gesture, same scoring formula in pour.ts, random customers), but
// nothing is sent to the server: no limit, and the streak 🔥 / leaderboard stay correct.
// ---------------------------------------------------------------------------
function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** 5 glasses drawn from the levels P1 designed for this place (all levels if it has none). */
async function freePlayGlasses(location: LocationId, count = 5): Promise<GlassSpec[]> {
  const from = levelIds(location).length > 0 ? [location] : LEVEL_LOCATIONS;
  const levels = await Promise.all(from.flatMap((l) => levelIds(l)).map(getLevel));
  const picked = shuffle(levels.flatMap((lv) => lv.glasses)).slice(0, count);
  // the first glass without a twist, to warm up; the twisted ones come after
  return [...picked.filter((g) => g.twist === 'none'), ...picked.filter((g) => g.twist !== 'none')];
}

/**
 * Free Play, or a Special Nights practice run (`special`): the same path, nothing sent to
 * the server (no leaderboard, streak or tips). A special night reshapes the glasses with the
 * week's rules (game/specialNights.ts, same as the server's fallback night).
 */
async function playFreePlay(location: LocationId, practice = false, special?: SpecialNight): Promise<void> {
  const info = LOCATION_INFO[location];
  const glasses = special
    ? buildSpecialNight(special, await freePlayGlasses(location, glassCountFor(special)))
    : await freePlayGlasses(location);
  const label = special ? `${SPECIAL_NIGHT_NAMES[special]} · Practice` : `${info.name} · Free Play`;
  let exited = false;
  const s = await openCafe(location, label, glasses, {
    chalkNight: today?.night ?? 1,
    tips: false,
    // from the tour: the animated hand shows the gesture on the first glass
    forceTutorial: practice,
    exit: {
      ariaLabel: 'Back to the map',
      onExit: () => {
        if (exited) return;
        exited = true;
        void (async () => {
          await fadeOut();
          s.close();
          await openMap(location);
          fadeIn();
        })();
      },
    },
  });
  let outcomes: (PourOutcome | null)[];
  try {
    outcomes = await playRound({
      glasses,
      playGlass: s.stage.playGlass,
      aborted: () => exited,
      events: { onGlassStart: s.onGlassStart, onPourEnd: s.onPourEnd },
    });
  } catch (err: unknown) {
    // Leaving mid-game stops the round quietly: nothing is submitted, no result shows.
    if (err instanceof RoundAbortedError) return;
    throw err;
  }
  if (exited) return;
  s.close();
  const scores = outcomes.map((o) => o?.score ?? 0);
  const total = scores.reduce((a, b) => a + b, 0);
  const streak = player?.streak ?? 0;
  closeScreen();
  activeScreen = showPracticeResult(
    {
      place: special ? SPECIAL_NIGHT_NAMES[special] : info.name,
      scores,
      total,
      tips: tipFor(total, streak),
      streak,
      realPlace: LOCATION_INFO[today?.location ?? 'cafe'].name,
    },
    {
      onReplay: () => {
        closeScreen();
        void fadeOut().then(() =>
          playFreePlay(location, false, special).catch((err: unknown) => console.error('[aguamesa] free play:', err)),
        );
      },
      onMap: () => openMap(),
      onHome: () => goHome(),
    },
  );
}

// ---------------------------------------------------------------------------
// Levels mode (10 levels per location that has them: cafe, beach, chalet)
// ---------------------------------------------------------------------------
const levelCache = new Map<string, Level>();
async function getLevel(id: string): Promise<Level> {
  const hit = levelCache.get(id);
  if (hit) return hit;
  const level = await loadLevel(id);
  levelCache.set(id, level);
  return level;
}

const LEVEL_LOCATIONS = LOCATIONS.filter((l) => levelIds(l).length > 0);
const levelNum = (id: string): number => Number(id.slice(id.lastIndexOf('-') + 1));
const locationOfLevel = (id: string): LocationId => id.slice(0, id.lastIndexOf('-')) as LocationId;
const bestStars = (id: string): number => player?.stars[id] ?? 0;
/**
 * Level 1 is open; each next level opens once the previous one has at least 1 star.
 * Judge mode: every level is open.
 */
function isUnlocked(ids: string[], i: number): boolean {
  return currentMode() === 'judge' || i === 0 || bestStars(ids[i - 1]!) >= 1;
}

/** Player mode: the star bar of a place ("Café 7/15★ to open the Beach Bar"). */
function levelProgress(location: LocationId): { label: string; value: number; max: number } | undefined {
  if (currentMode() !== 'player') return undefined;
  const have = starsIn(player?.stars ?? {}, location);
  const next = nextPlace(location);
  const name = SHORT_NAME[location];
  if (!next) return { label: `${name} ${have}/30★`, value: have, max: 30 };
  if (have >= STARS_TO_UNLOCK) {
    return { label: `${name} ${have}★ · the ${LOCATION_INFO[next].name} is open`, value: STARS_TO_UNLOCK, max: STARS_TO_UNLOCK };
  }
  return { label: `${name} ${have}/${STARS_TO_UNLOCK}★ to open the ${LOCATION_INFO[next].name}`, value: have, max: STARS_TO_UNLOCK };
}

async function openLevelSelect(location: LocationId = 'cafe'): Promise<void> {
  const open = openPlaces();
  // a locked place never opens (Player mode): its levels wait behind the café's stars
  if (!open.includes(location)) location = open[open.length - 1] ?? 'cafe';
  closeScreen();
  const ids = levelIds(location);
  const levels = await Promise.all(ids.map(getLevel));
  const cards: LevelCard[] = levels.map((lv, i) => ({
    id: lv.id,
    num: levelNum(lv.id),
    stars: bestStars(lv.id),
    thresholds: lv.stars,
    glasses: lv.glasses.length,
    locked: !isUnlocked(ids, i),
  }));
  activeScreen = showLevelSelect(
    'Levels',
    cards,
    {
      onPlay: (id) => {
        closeScreen();
        playLevelById(id).catch((err: unknown) => console.error('[aguamesa] level:', err));
      },
      onTab: (loc) => {
        if (!isLocation(loc)) return;
        if (open.includes(loc)) void openLevelSelect(loc);
        else explainLock(loc);
      },
      onClose: () => goHome(),
    },
    // short names: six tabs must fit a phone's width
    LEVEL_LOCATIONS.map((l) => ({ id: l, label: SHORT_NAME[l], active: l === location, locked: !open.includes(l) })),
    levelProgress(location),
  );
}

/**
 * Player mode, a place tapped on the map: the game starts right away, no visit panel. It plays
 * the place's first level without a star (stars saved as in Levels mode, so the 15★ rule keeps
 * working), or a free round once all 10 levels have at least 1★.
 */
async function playPlace(location: LocationId): Promise<void> {
  const id = nextLevelToPlay(location, player?.stars ?? {});
  if (id && levelIds(location).includes(id)) await playLevelById(id, true);
  else {
    await fadeOut();
    await playFreePlay(location);
  }
}

/**
 * Plays one level (Levels mode). `fromMap`: Player mode, started by tapping the place on the
 * map: the ← exit and the result's "Map" go back to the island, and "Next" plays the place's
 * next level to play (no level list, no visit panel).
 */
async function playLevelById(id: string, fromMap = false): Promise<void> {
  const level = await getLevel(id);
  const num = levelNum(id);
  await fadeOut();
  let exited = false;
  // Player mode: the next decor reward of this place, under the HUD bar
  const decorNote = currentMode() === 'player' ? nextDecorLine(level.location, clearedIn(level.location)) : undefined;
  const s = await openCafe(level.location, `${LOCATION_INFO[level.location].name} · Level ${num}`, level.glasses, {
    goal: `★ ${level.stars[0]}`,
    chalkNight: today?.night ?? 1, // the chalkboard always shows tonight's real night number
    tips: false,
    ...(decorNote ? { note: decorNote } : {}),
    exit: {
      ariaLabel: fromMap ? 'Back to the map' : 'Back to level select',
      onExit: () => {
        if (exited) return;
        exited = true;
        void (async () => {
          await fadeOut();
          s.close();
          try {
            if (fromMap) await openMap(level.location);
            else await openLevelSelect(locationOfLevel(id));
          } catch (err: unknown) {
            console.error('[aguamesa] level select:', err);
            goHome();
          }
          fadeIn();
        })();
      },
    },
  });
  const before = bestStars(id);
  // to celebrate a place that opens with this level's stars (Player mode)
  const starsBefore = { ...(player?.stars ?? {}) };
  let result: Awaited<ReturnType<typeof playLevel>>;
  try {
    result = await playLevel({
      level,
      playGlass: s.stage.playGlass,
      api: gameApi,
      aborted: () => exited,
      events: {
        onGlassStart: s.onGlassStart,
        onPourEnd: s.onPourEnd,
        onServerConfirmed: (_stars, p) => {
          player = p;
        },
        onError: (err) => console.error('[aguamesa] level/complete:', err),
      },
    });
  } catch (err: unknown) {
    // Leaving mid-level stops quietly: unpoured glasses are not submitted, the level is not ended.
    if (err instanceof RoundAbortedError) return;
    throw err;
  }
  if (exited) return;
  // Stars show right away (local calculation, same formula as the server);
  // the best score is kept even if the server has not answered yet.
  if (player && result.stars > (player.stars[id] ?? 0)) player = { ...player, stars: { ...player.stars, [id]: result.stars } };
  s.close();
  const unlocked = newlyUnlocked(starsBefore, player?.stars ?? {}, currentMode());
  for (const place of unlocked) {
    showToast(`${LOCATION_INFO[place].name} unlocked! ${PLACE_EMOJI[place]}`, 'Find it on the island map.');
  }

  const location = locationOfLevel(id);
  // Player mode: did this level move the place's bar to a new decor tier? The toast says so now;
  // the new item pops in (silently) the next time this bar is shown.
  let decorLine: string | undefined;
  if (currentMode() === 'player') {
    const tierBefore = decorTierForLevels(levelsClearedIn(starsBefore, location));
    const tierAfter = playerDecorTier(location);
    if (tierAfter > tierBefore) {
      announcedTier.set(location, tierAfter);
      // after the "place unlocked" toast, if any (both use the same spot)
      const wait = unlocked.length > 0 ? TOAST_MS + MESSAGE_FADE_MS : 0;
      window.setTimeout(() => showToast(barGrewTitle(location, tierAfter), LOCATION_INFO[location].name), wait);
    }
    decorLine = nextDecorLine(location, clearedIn(location));
  }
  const ids = levelIds(location);
  const i = ids.indexOf(id);
  const nextId = ids[i + 1];
  closeScreen();
  if (fromMap) {
    // the place's next level to play: this one again with 0★, a free round once all 10 have 1★
    const upNext = nextLevelToPlay(location, player?.stars ?? {});
    const nextLabel = upNext === id ? '↻ Try again' : upNext ? `Next: Level ${levelNum(upNext)} ▸` : 'Next ▸';
    activeScreen = showLevelResult(
      {
        num,
        scores: result.scores,
        total: result.total,
        stars: result.stars,
        thresholds: level.stars,
        bestBefore: before,
        hasNext: true,
        nextUnlocked: true,
        fromMap: { nextLabel },
        ...(decorLine ? { decorLine } : {}),
      },
      {
        onReplay: () => {},
        onNext: () => {
          closeScreen();
          playPlace(location).catch((err: unknown) => console.error('[aguamesa] play place:', err));
        },
        onClose: () => {
          closeScreen();
          void openMap(location);
        },
      },
    );
    return;
  }
  activeScreen = showLevelResult(
    {
      num,
      scores: result.scores,
      total: result.total,
      stars: result.stars,
      thresholds: level.stars,
      bestBefore: before,
      hasNext: nextId !== undefined,
      nextUnlocked: nextId !== undefined && isUnlocked(ids, i + 1),
      ...(decorLine ? { decorLine } : {}),
    },
    {
      onReplay: () => {
        closeScreen();
        playLevelById(id).catch((err: unknown) => console.error('[aguamesa] level:', err));
      },
      onNext: () => {
        if (!nextId) return;
        closeScreen();
        playLevelById(nextId).catch((err: unknown) => console.error('[aguamesa] level:', err));
      },
      onClose: () => void openLevelSelect(location),
    },
  );
}

// ---------------------------------------------------------------------------
// Visit mode: Map → Enter (or ?visit=<location>). The decor, the free camera, the location's 30 customers
// and their reactions, without using up today's try.
// ---------------------------------------------------------------------------
async function visitLocation(id: LocationId): Promise<void> {
  closeScreen();
  const info = LOCATION_INFO[id];
  const cast = rosterFor(id);
  let loc: LoadedLocation;
  try {
    loc = await loadLocation(game, id);
  } catch (err: unknown) {
    showFatalLoadError(`${info.name} didn't load`, err, {
      retry: () => visitLocation(id),
      map: true,
    });
    return;
  }
  dressBar(loc, id);
  frameGameplayCamera();
  fadeIn();
  loc.setChalkboard({
    night: today?.night ?? 1,
    streak: player?.streak ?? 0,
    specials: info.specials,
    drink: today?.drinkOfTheDay,
    server: player?.displayName,
  });
  const counter = createCounter(loc);

  // Free but bounded camera: orbit around the counter without leaving the decor.
  const controls = new OrbitControls(game.camera, canvas);
  controls.target.copy(cameraTarget());
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.minDistance = 0.7;
  controls.maxDistance = 1.8;
  controls.minAzimuthAngle = Math.PI - 0.75; // min > max: range that wraps through ±π (behind the counter)
  controls.maxAzimuthAngle = -Math.PI + 0.75;
  controls.minPolarAngle = 0.95;
  controls.maxPolarAngle = 1.75;
  controls.update();
  const stopControls = game.onTick(() => controls.update());

  let idleTimer = 0;
  const played = player?.playedToday ?? [];
  const allPlayed = played.length > 0 && played.every(Boolean);

  const leave = (): void => {
    clearTimeout(idleTimer);
    counter.dispose();
    panel.dispose();
    stopControls();
    controls.dispose();
    loc.dispose();
  };

  const real = isRealShift(id);
  const panel = showVisitPanel(
    {
      name: info.name,
      blurb: info.blurb,
      customers: cast.map((c) => ({ id: c.id, name: c.name, line: c.line })),
      hasLevels: levelIds(id).length > 0,
      real,
      decor: {
        names: DECOR_TIER_NAMES[id],
        playerTier: playerDecorTier(id),
        // levels to clear in this place for each tier (0, 2, 4, 6, 8)
        unlockLevels: Array.from({ length: MAX_DECOR_TIER + 1 }, (_, t) => levelsForTier(t)),
      },
      shiftLabel: real
        ? allPlayed
          ? "▶ See Tonight's Results"
          : played.some(Boolean)
            ? "▶ Finish Tonight's Shift"
            : "▶ Play Tonight's Shift"
        : '▶ Free Play here',
      shiftNote: real
        ? 'The real game: 1 try per night, scored by the server, grows your 🔥 streak and counts for the leaderboard.'
        : `Unlimited replays, same rules. Doesn't change your 🔥 streak or the leaderboard (that's Tonight's Shift at the ${
            LOCATION_INFO[today?.location ?? 'cafe'].name
          }).`,
    },
    {
      onDecorTier: (t) => {
        loc.setDecorTier(t, true);
        loc.setStreakRewards(t >= MAX_DECOR_TIER ? ALL_STREAK_REWARDS : (player?.decor ?? []), player?.username);
      },
      onCustomer: (i) => {
        const c = cast[i]!;
        counter.show(c);
        counter.say(c.name, c.line);
        // the next one is already downloaded when › is pressed
        preload([`/assets/models/char_${cast[(i + 1) % cast.length]!.id}.glb`]);
      },
      onReact: (kind) => {
        counter.react(kind === 'happy' ? { score: 100, overflow: false } : kind === 'meh' ? { score: 60, overflow: false } : { score: 0, overflow: true });
        clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => counter.idle(), 2200);
      },
      onPlayShift: () => {
        const night = today;
        void fadeOut().then(() => {
          leave();
          if (real && night) playTonight(night).catch((err: unknown) => console.error('[aguamesa] playTonight:', err));
          else playFreePlay(id).catch((err: unknown) => console.error('[aguamesa] free play:', err));
        });
      },
      onLevels: () => {
        leave();
        openLevelSelect(id).catch((err: unknown) => console.error('[aguamesa] levels:', err));
      },
      onBack: () => {
        // the bar's last frame stays on screen until the island is ready, then dissolves into it
        void fadeOut().then(async () => {
          leave();
          await openMap(id);
          fadeIn();
        });
      },
    },
  );
}

// ---------------------------------------------------------------------------
// Island map: the 6 locations. Tap a location → the camera flies there → "Enter" → Visit.
// ---------------------------------------------------------------------------
/**
 * "Who's serving tonight?": the character who walks the island and the name customers greet
 * (edited inline, from the pencil on the main button). Shown once (the first time the island opens, while the server
 * profile has no name), or on demand from the pencil on the home screen. Saved server-side
 * (POST /api/profile); localStorage only caches the look for a fast first frame.
 */
function chooseLook(then: () => void, canGoBack = false): void {
  closeScreen();
  void showPlayerStage(game)
    .catch((err: unknown) => {
      // the 3D characters are a nicety: without them, the screen still works
      console.error('[aguamesa] player picker:', err);
      return null;
    })
    .then((stage) => {
      const pick = showPlayerPick(
        {
          onSelect: (look) => stage?.highlight(look),
          onConfirm: async (look, name) => {
            const saved = await gameApi.saveProfile(name, look);
            // only the profile fields: playedToday and the session's stars stay as they are
            if (player) player = { ...player, displayName: saved.displayName ?? name, look: saved.look ?? look };
            saveLook(look);
            closeScreen();
            then();
          },
          ...(canGoBack ? { onBack: () => goHome() } : {}),
        },
        player?.look ?? savedLook(),
        // the name chosen before, else the Reddit username
        player?.displayName ?? player?.username ?? '',
      );
      activeScreen = {
        el: pick.el,
        unmount: () => {
          pick.unmount();
          stage?.dispose();
        },
      };
    });
}

/**
 * Opens the island. The screen we come from stays visible (and inert) while the island loads,
 * then fades away over it: no black screen in between. Resolves once the island is on screen.
 */
function openMap(from: LocationId | null = null): Promise<void> {
  // Asked once ever: a profile with a name and a character is never asked again (any device).
  if (!hasProfile()) {
    chooseLook(() => void openMap(from));
    return Promise.resolve();
  }
  const leaving = activeScreen;
  activeScreen = null;
  leaving?.el.classList.add('screen--leaving');
  const dropLeaving = (): void => {
    if (!leaving) return;
    leaving.el.classList.add('screen--gone');
    window.setTimeout(() => leaving.unmount(), 380);
  };
  let backBtn: HTMLButtonElement | null = null;
  let mapRef: { dispose(): void } | null = null;
  const enter = async (id: LocationId): Promise<void> => {
    try {
      await fadeOut();
      mapRef?.dispose();
      backBtn?.remove();
      // Player mode: no visit panel, the place's next level starts right away. Judge: the panel.
      if (currentMode() === 'player') await playPlace(id);
      else await visitLocation(id);
    } catch (err: unknown) {
      // visitLocation already shows its own UI for load failures and returns;
      // this is the backstop for anything unexpected, so Enter can never trap
      // the user behind the fade with no way back.
      showFatalLoadError(`${LOCATION_INFO[id].name} didn't load`, err, {
        retry: () => enter(id),
        map: true,
      });
    }
  };
  // Player mode: the pin says what a tap will play ("Level 3", or a free round once all are cleared)
  const playLabel = (l: LocationId): string => {
    const next = nextLevelToPlay(l, player?.stars ?? {});
    return next ? `Level ${levelNum(next)}` : 'Free round';
  };
  const tags = Object.fromEntries(
    LOCATIONS.map((l) => [
      l,
      isRealShift(l)
        ? { label: "🔥 Tonight's Shift", real: true }
        : { label: currentMode() === 'player' ? playLabel(l) : 'Free play' },
    ]),
  );
  return loadMap(
    game,
    // Player mode: the café, then each place opened with 15★ in the one before. Judge: all 6.
    new Set<LocationId>(openPlaces()),
    (id) => {
      enter(id).catch((err: unknown) => console.error('[aguamesa] enter:', err));
    },
    tags,
    {
      look: currentLook(),
      name: player?.displayName,
      lockedLabel: lockText,
      onLockedTap: explainLock,
      badge: currentMode() === 'judge' ? '⚖️ Judge mode' : undefined,
      from,
      // while the player walks there, the place's model downloads (THREE.Cache keeps it)
      onHeading: (id) => preload([`/assets/models/loc_${id}.glb`]),
    },
  ).then((map) => {
    dropLeaving();
    mapRef = map;
    backBtn = document.createElement('button');
    backBtn.className = 'btn btn--icon btn--ghost';
    backBtn.textContent = '←';
    backBtn.style.cssText = 'position:fixed;top:max(16px,env(safe-area-inset-top));left:16px;z-index:20;';
    backBtn.setAttribute('aria-label', 'Back');
    backBtn.addEventListener('click', () => {
      map.dispose();
      backBtn?.remove();
      goHome();
    });
    document.body.appendChild(backBtn);
  }).catch((err: unknown) => {
    leaving?.unmount();
    showFatalLoadError("The island didn't load", err, { retry: () => openMap(from) });
  });
}

// ---------------------------------------------------------------------------
// Accueil
// ---------------------------------------------------------------------------
let firstBoot = true;
let wantsFreePlay =
  document.body.dataset['entry'] === 'freeplay' || new URLSearchParams(window.location.search).get('entry') === 'freeplay';
async function boot(): Promise<void> {
  closeScreen();
  const init = await gameApi.init();
  today = init.today;
  // Keeps the stars earned during this session if the server (or the mock) answers first.
  player = player ? { ...init.player, stars: { ...init.player.stars, ...player.stars } } : init.player;
  // the server profile wins; this device's cache follows it (another phone may have changed it)
  if (player.look) saveLook(player.look);
  const me = player;
  const night = init.today;
  console.log(`[aguamesa] night #${night.night} (${night.dayId}), location ${night.location}, streak 🔥${me.streak}`);

  // Direct link to a location (team, judges): ...?visit=castle
  if (firstBoot) {
    firstBoot = false;
    const direct = new URLSearchParams(window.location.search).get('visit');
    if (isLocation(direct)) {
      try {
        await visitLocation(direct);
      } catch (err: unknown) {
        showFatalLoadError(`${LOCATION_INFO[direct].name} didn't load`, err, {
          retry: () => visitLocation(direct),
          map: true,
        });
      }
      return;
    }
  }

  // First page, once per device: "Who's playing?" (Player or Judge). "Switch mode" on home
  // clears the choice and shows it again.
  if (!savedMode()) {
    await new Promise<void>((resolve) => {
      activeScreen = showModePick((mode) => {
        saveMode(mode);
        closeScreen();
        resolve();
      });
    });
  }

  // Entered from the splash's "Free Play" button (freeplay.html, or ?entry=freeplay in dev):
  // go straight to the island. Back / Home from there lands on the normal home screen.
  if (wantsFreePlay) {
    wantsFreePlay = false;
    await openMap();
    return;
  }

  activeScreen = showHome(me, {
    onServe: () => {
      closeScreen();
      playTonight(night).catch((err: unknown) => console.error('[aguamesa] playTonight:', err));
    },
    onLevels: () => {
      openLevelSelect(
        isLocation(night.location) && LEVEL_LOCATIONS.includes(night.location) && openPlaces().includes(night.location)
          ? night.location
          : 'cafe',
      ).catch(
        (err: unknown) => console.error('[aguamesa] levels:', err),
      );
    },
    onMap: () => openMap(),
    // Special Nights: Judge mode only (Player mode plays the places in order)
    ...(currentMode() === 'judge' ? { onSpecials: () => openSpecialNights(night) } : {}),
    onLeaderboard: () => {
      closeScreen();
      Promise.all([gameApi.leaderboard('day'), gameApi.leaderboard('all')])
        .then(([day, all]) => {
          activeScreen = showLeaderboard({ day, all, currentUsername: me.username }, { onClose: () => goHome() });
        })
        .catch((err: unknown) =>
          showFatalLoadError("The leaderboard didn't load", err, { retry: () => goHome() }),
        );
    },
    onShelf: () => {
      closeScreen();
      // Judge mode shows every glass (display only: the collection itself is untouched)
      activeScreen = showShelf(me.collection, { onClose: () => goHome() }, currentMode() === 'judge');
    },
    onHow: () => openTour(),
    onLook: () => chooseLook(() => goHome(), true),
    onSwitchMode: () => {
      clearMode();
      goHome();
    },
  }, {
    shiftPlace: LOCATION_INFO[night.location].name,
    special: night.special ? SPECIAL_TEXT[night.special] : undefined,
    drink: night.drinkOfTheDay,
    mode: currentMode(),
  });

  // First visit on this device (a new player, or a judge): the 4-card tour opens by itself.
  if (!hasSeenTour()) openTour();
}

/**
 * Special Nights: a sheet over the home screen (home stays behind it). Picking a card plays a
 * practice run like Free Play, at a place that is NOT tonight's real shift.
 */
function openSpecialNights(night: DailyService): void {
  const sheet = showSpecialNights(tonightsKind(night.special), {
    onClose: () => sheet.unmount(),
    onPick: (kind) => {
      sheet.unmount();
      closeScreen();
      const where = practicePlace();
      void fadeOut().then(() =>
        playFreePlay(where, false, kind).catch((err: unknown) => console.error('[aguamesa] special night:', err)),
      );
    },
  });
}

/** "How it works" (ui/tour.ts): ends on a practice pour or a flight over the island. */
function openTour(): void {
  closeScreen();
  activeScreen = showTour({
    onPractice: () => {
      closeScreen();
      // Practice where tonight's shift is NOT, so the real try stays untouched.
      const where = practicePlace();
      void fadeOut().then(() => playFreePlay(where, true).catch((err: unknown) => console.error('[aguamesa] practice:', err)));
    },
    onIsland: () => openMap(),
    onClose: () => goHome(),
  });
}

goHome();
