# Aguamesa · Architecture

> How a daily 3D game fits inside a Reddit post, stays fair for every player, and runs on a phone.
> This document follows a light [arc42](https://arc42.org) structure with [C4](https://c4model.com)
> diagrams. Every claim links to the code or the test that backs it.

| | |
|---|---|
| **System** | Aguamesa, a Devvit Web app (`aguamesa` in [`devvit.json`](../devvit.json)) |
| **Runtime** | Reddit post (iframe) · Devvit serverless Node runtime · Devvit Redis |
| **Stack** | TypeScript (strict) · Three.js 0.187 · Vite 8 · Hono 4 · `@devvit/web` 0.15 |
| **Repository** | One package: client, server and shared code build together |

**Contents**
[1. Goals](#1-goals-and-constraints) ·
[2. Context](#2-system-context) ·
[3. Containers](#3-containers) ·
[4. Components](#4-components) ·
[5. Runtime scenarios](#5-runtime-scenarios) ·
[6. Data model](#6-data-model) ·
[7. Deployment](#7-build-and-deployment) ·
[8. Cross-cutting concerns](#8-cross-cutting-concerns) ·
[9. Decisions](#9-architecture-decisions) ·
[10. Quality and tests](#10-quality-and-tests) ·
[11. Risks and debt](#11-risks-and-technical-debt)

---

## 1. Goals and constraints

### Quality goals, in priority order

| # | Goal | What it means here | How it is met |
|---|---|---|---|
| 1 | **Integrity** | A score cannot be forged, replayed or double-counted | Server-authoritative scoring with a shared formula; set-if-absent writes; idempotent finish and share ([§8.2](#82-integrity-and-security)) |
| 2 | **Fairness through determinism** | Every player gets the same night, the same customers, the same twists | Seeded generation from the `dayId`; no `Math.random()` or clock in anything that defines a night ([§8.1](#81-determinism)) |
| 3 | **Instant in the feed** | The post must not slow the Reddit feed | A separate ~15 KB feed card; Three.js loads only when the player opens the game |
| 4 | **Smooth on a mid-range phone** | 60 FPS target, phone-first framing | One-shader liquid, meshopt models, frozen static nodes, measured budgets ([§8.4](#84-performance)) |
| 5 | **Testable without Reddit** | Every rule runs in plain Node | Ports and adapters on the server, an in-memory API on the client ([§4.2](#42-game-server)) |

### Constraints

- **Platform.** Devvit Web: the client runs in a Reddit post's iframe; the server is a serverless Node
  process with Redis, a scheduler, menu actions and triggers; no other infrastructure.
- **Mobile first.** Most players open the post in the Reddit app on a phone.
- **No URL parameters in the Reddit app.** Navigation must work from the interface alone.
- **Hackathon contract.** Client and server teams code against a frozen contract
  ([`docs/team/00-projet-et-contrat.md`](team/00-projet-et-contrat.md) §6,
  [`src/shared/types.ts`](../src/shared/types.ts)); changes are announced to the team first.

---

## 2. System context

```mermaid
flowchart LR
  player(["👤 Player<br/>plays tonight's night<br/>on a phone"])
  mod(["👤 Moderator<br/>runs the subreddit"])
  aguamesa["<b>Aguamesa</b><br/>Devvit Web app"]
  reddit["<b>Reddit platform</b><br/>posts · comments · flair<br/>scheduler · menus · hosting"]
  player -- "opens the nightly post, pours, shares" --> aguamesa
  mod -- "publish now · pick tomorrow's drink" --> reddit
  reddit -- "cron 00:00 UTC · menu actions · install trigger" --> aguamesa
  aguamesa -- "nightly post · comment as the player · flair" --> reddit
```

Aguamesa has no infrastructure of its own: Reddit hosts the client and the server, provides Redis,
triggers the midnight job, and stores the posts and comments the game creates.

---

## 3. Containers

![C4 container diagram](readme/architecture.svg)

| Container | Technology | Responsibility | Entry |
|---|---|---|---|
| **Feed card** | TypeScript, no 3D | Paints tonight in the feed (place, special, drink, streak) and opens the game | [`splash.html`](../src/client/splash.html) |
| **Game client** | Three.js, TypeScript | The 3D bars and island, the pour, every screen; animates locally, never waits for the server | [`game.html`](../src/client/game.html) → [`game.ts`](../src/client/game.ts) |
| **Free Play entry** | Same bundle as the game | Opens straight onto the island from the feed card's Free Play button | [`freeplay.html`](../src/client/freeplay.html) |
| **Game server** | Hono on Devvit's Node runtime | Authoritative scores, nights, streaks, leaderboards, posts and comments | [`src/server/index.ts`](../src/server/index.ts) |
| **Shared core** | Pure TypeScript, type-only imports | The formula and rules both sides must run identically | [`src/shared/`](../src/shared) |
| **Redis** | Devvit Redis | Profiles, pours, nights, crowd statistics, leaderboards, rate limits | [`redis.ts`](../src/server/redis.ts) |
| **3D assets** | 197 `.glb`, meshopt, 17.6 MB | Bars, customers, glasses, player, island; fetched on demand | [`assets/models/`](../assets/models) |

---

## 4. Components

### 4.1 Game client

```mermaid
flowchart TB
  conductor["<b>game.ts</b> · the conductor<br/>navigation, sessions, API calls"]
  subgraph world["world/ · what you see"]
    scene["scene.ts<br/>renderer, camera, lights, .glb loader"]
    map["map.ts<br/>island, pins, walking player, day/night"]
    location["location.ts<br/>a bar, its chalkboard, decor tiers"]
    customers["customers.ts · roster.ts<br/>180 animated guests"]
    playerW["player.ts · playerStage.ts<br/>the player's character"]
  end
  subgraph game["game/ · what you do"]
    input["input.ts<br/>hold to pour: touch, mouse, Space"]
    session["pourSession.ts · glassStage.ts<br/>one glass, state machine"]
    liquid["liquid.ts<br/>one-shader liquid"]
    physics["streamPhysics.ts · glassMotion.ts<br/>pure maths"]
    twists["twists/<br/>9 twist visuals"]
    round["round.ts · levelPlayer.ts<br/>a night, a level, retries"]
    audio["audio.ts<br/>Web Audio synthesis"]
  end
  subgraph ui["ui/ · what you read"]
    screens["home · HUD · results · levels<br/>shelf · leaderboard · modes"]
  end
  progress["progress.ts<br/>modes, unlocks, next level"]
  api["GameApi interface<br/>api.ts (real) · mockApi.ts (local)"]
  shared["src/shared<br/>pour.ts · guests.ts · types.ts"]

  conductor --> world
  conductor --> game
  conductor --> ui
  conductor --> progress
  conductor --> api
  session --> liquid
  session --> physics
  session --> twists
  session --> audio
  input --> session
  round --> session
  session --> shared
  customers --> shared
```

**Design rules**

- **Three layers, one conductor.** `world/` never knows about scores, `game/` never touches the DOM
  screens, `ui/` never touches Three.js. [`game.ts`](../src/client/game.ts) wires them together.
- **The animation runs the server's formula.** [`pourSession.ts`](../src/client/game/pourSession.ts)
  computes the level shown on screen with [`pour.ts`](../src/shared/pour.ts), so the result is known
  before the network answers; the server's reply only adds the crowd statistics.
- **Visual effects are bounded.** Slosh, ripples and splashes move pixels only and always settle back
  to exactly the formula's level ([`glassMotion.ts`](../src/client/game/glassMotion.ts)).
- **One API interface, two implementations.** `GameApi` is implemented by
  [`api.ts`](../src/client/api.ts) (fetch to `/api`) and [`mockApi.ts`](../src/client/mockApi.ts)
  (in memory). `game.ts` picks the mock on `localhost`, so the whole game runs without Reddit.

### 4.2 Game server

![Ports and adapters](readme/server-ports.svg)

The server follows a **ports and adapters** layout. Domain modules depend on small interfaces, not on
Devvit; only the routes, [`index.ts`](../src/server/index.ts) and two adapters import `@devvit/web`.

| Port | Defined in | Production adapter | Test adapter |
|---|---|---|---|
| `Store` | [`redis.ts`](../src/server/redis.ts) | Devvit `redis` (satisfies the interface structurally; the type check fails if it drifts) | [`MemoryStore`](../src/server/memoryStore.ts) |
| `NightPoster` | [`daily.ts`](../src/server/daily.ts) | [`poster.ts`](../src/server/poster.ts): submits and pins the post, `dayId` in `postData` | fakes in `daily.test.ts`, `poster.test.ts` |
| `CommentPoster` | [`share.ts`](../src/server/share.ts) | [`social.ts`](../src/server/social.ts): `submitComment` with `runAs: 'USER'` | fakes in `share.test.ts` |
| `DrinkComments` | [`drink.ts`](../src/server/drink.ts) | [`social.ts`](../src/server/social.ts): reads the post's comments | fakes in `drink.test.ts` |
| `FlairSetter` | [`flair.ts`](../src/server/flair.ts) | [`social.ts`](../src/server/social.ts): `setUserFlair` | fakes in `flair.test.ts` |

| Domain module | Responsibility |
|---|---|
| [`score.ts`](../src/server/score.ts) · [`crowd.ts`](../src/server/crowd.ts) | Re-score one pour, one try per glass, crowd line and "beat X%" |
| [`night.ts`](../src/server/night.ts) · [`streak.ts`](../src/server/streak.ts) | Finish a night: total, tips, streak, freezes, milestones, rank, share text |
| [`leaderboard.ts`](../src/server/leaderboard.ts) | Tonight, best night ever, best streak |
| [`daily.ts`](../src/server/daily.ts) · [`content.ts`](../src/server/content.ts) · [`fallback.ts`](../src/server/fallback.ts) · [`calendar.ts`](../src/server/calendar.ts) | Publish and resolve a night: authored, or seeded; the week's specials |
| [`levels.ts`](../src/server/levels.ts) | Re-score a level from its presses, award stars |
| [`player.ts`](../src/server/player.ts) | Profiles, validated name and character, played-today flags |
| [`share.ts`](../src/server/share.ts) · [`drink.ts`](../src/server/drink.ts) · [`flair.ts`](../src/server/flair.ts) | The comment, the drink of the day, the server flair |
| [`rateLimit.ts`](../src/server/rateLimit.ts) | Fixed-window limits per user and route |

### 4.3 Shared core

| Module | Used by | Contract |
|---|---|---|
| [`pour.ts`](../src/shared/pour.ts) | Client animation · server scoring | Pure arithmetic, no randomness, no clock, type-only imports. Changing a constant changes every stored score, so it is versioned with the team |
| [`guests.ts`](../src/shared/guests.ts) | Client counter · server fallback night | FNV-1a hash + `mulberry32`: the same customers on both sides |
| [`shareText.ts`](../src/shared/shareText.ts) | Server (builds) · client (previews, mock) | One line, squares per glass, < 120 characters |
| [`profile.ts`](../src/shared/profile.ts) | Server (validates) · client (enables the button) | The name rule and the insult filter |
| [`types.ts`](../src/shared/types.ts) | Everyone | The frozen client/server contract |

---

## 5. Runtime scenarios

### 5.1 Publishing a night at midnight

```mermaid
sequenceDiagram
  autonumber
  participant C as Devvit scheduler
  participant S as routes/scheduler.ts
  participant D as daily.ts
  participant R as Redis
  participant P as poster.ts → Reddit
  C->>S: POST /internal/scheduler/daily-night (cron 0 0 * * *)
  S->>D: publishNight(today)
  D->>R: post already stored? else incrBy day:{id}:post:claim
  alt claim == 1
    D->>D: resolve the night: content/days file, else fallback(dayId)
    D->>P: submit "Night #N at <place>", dayId in postData, pin it
    D->>R: store the post id, carry the drink of the day over
  else another publisher won
    R-->>D: the winner's post id (replay)
  end
```

Two concurrent runs post once: the loser replays the winner
([`daily.test.ts`](../src/server/daily.test.ts)). A failed post releases its claim so a retry can
publish. Moderators can trigger the same path from the subreddit menu; installing the app runs it too.

### 5.2 One pour

```mermaid
sequenceDiagram
  autonumber
  actor P as Player
  participant G as Game client
  participant S as POST /api/pour
  participant R as Redis
  P->>G: press, then release
  G->>G: stream, rise, last drops: level = pour.ts → score shown at once
  G->>S: { dayId, glassIndex, holdMs, holds? }
  S->>S: login, rate limit, validate (hold ≤ 30 s)
  S->>R: hGet day:{id}:pours:{user} (already poured? → return it)
  S->>S: pourSequence(spec, holds) → { score, level, overflow } + crowd stats
  S->>R: hSetNX the result (atomic: the first writer wins)
  alt this call won
    S->>R: zAdd the score, hIncrBy the crowd {sum, count}
  else a concurrent call won
    R-->>S: the stored result
  end
  S-->>G: { score, level, overflow, crowdLine, beatPercent }
  G->>P: crowd line, "Beat 82% of players"
```

Failed requests are retried twice (500 ms, 1 500 ms) by [`round.ts`](../src/client/game/round.ts);
the night continues when it can. A late answer is ignored if its score card has already closed.

### 5.3 Finishing and sharing

```mermaid
sequenceDiagram
  autonumber
  participant G as Game client
  participant F as POST /api/night/finish
  participant H as POST /api/share
  participant R as Redis
  participant X as Reddit
  G->>F: { dayId }
  F->>R: stored summary? → return it (idempotent)
  F->>R: read the pours (every glass must be poured)
  F->>F: total, rank, streak and freezes, tips, share text
  F->>R: profile, summary, day board, all-time and streak boards
  F->>X: refresh the flair (best effort, never fails the night)
  F-->>G: NightSummary
  G->>H: { dayId } (after Reddit's run-as-user consent)
  H->>R: comment already posted? else incrBy the share claim
  H->>X: submitComment(shareText, runAs USER)
  H->>R: store the comment URL (a second tap replays it)
  H-->>G: { commentUrl }
```

---

## 6. Data model

### 6.1 Redis keyspace

| Key | Type | Written by | Content |
|---|---|---|---|
| `player:{user}` | string (JSON) | init, finish, level, profile | `PlayerState`: streak, best streak, freezes, tips, server level, stars per level, collection, decor, chosen name and character |
| `day:{dayId}:pours:{user}` | hash | `/pour` | One field per glass index, written **set-if-absent**: the one-try rule |
| `day:{dayId}:night:{user}` | string (JSON) | `/night/finish` | The `NightSummary`, replayed on a second finish |
| `day:{dayId}:glass:{i}:scores` | sorted set | `/pour` | Every player's score for the glass: "beat X%" |
| `day:{dayId}:glass:{i}:crowd` | hash `{sum, count}` | `/pour` | Running sum of final levels: the crowd line |
| `day:{dayId}:post` · `…:post:claim` | string · counter (TTL 300 s) | scheduler, menu, install | The night's post id; the atomic publish claim |
| `day:{dayId}:share:{user}` · `…:claim` | string · counter (TTL 300 s) | `/share` | The comment URL; the atomic share claim |
| `drink:day:{dayId}` · `drink:picked:{postId}` | string | menu, publish | Tonight's drink of the day, carried to the next night |
| `lb:day:{dayId}` | sorted set | `/night/finish` | Tonight's totals |
| `lb:all` | sorted set | `/night/finish` | Best night per player (never lowered by a worse replay) |
| `lb:streak` | sorted set | `/night/finish` | Best streak per player |
| `rl:{user}:{route}:{window}` | counter | every `/api` call | Fixed-window rate limits |

Core key builders are in [`redis.ts`](../src/server/redis.ts); the publish, share, drink and rate-limit
keys are built next to the module that owns them.

**Two concurrency patterns.** One-try-per-glass uses `hSetNX` (set a hash field only if absent).
Publishing and sharing use an atomic `incrBy` claim: only the caller that gets `1` acts; the others
replay its result. A claim expires after 5 minutes, so a crash can never block a night.

### 6.2 Core types

```ts
// src/shared/types.ts (abridged)
interface DailyService { dayId; night; location; glasses: GlassSpec[]; special?; drinkOfTheDay? }
interface GlassSpec    { model; line; flow; twist; customer }
interface PourResult   { score; level; overflow; crowdLine; beatPercent }
interface NightSummary { dayId; scores; total; tips; streak; streakMilestone?; freezeUsed; rank; shareText }
interface PlayerState  { username; serverLevel; streak; bestStreak; streakFreezes; tips;
                         stars; collection; decor; playedToday; displayName?; look? }
```

Optional fields are added without breaking stored profiles: a malformed optional value is dropped,
never the whole profile ([`player.test.ts`](../src/server/player.test.ts)).

### 6.3 Client-side storage

Only presentation state lives in the browser, because Devvit clears `localStorage` on app updates:
the chosen mode (Player or Judge), the last decor tier seen per bar, the tutorial and tour flags, and
a cache of the character. Everything that matters (name, stars, streak) is on the server.

---

## 7. Build and deployment

```mermaid
flowchart LR
  blender["blender/*.py<br/>generate models"] --> compress["compress_models.mjs<br/>meshopt"] --> assets["assets/models<br/>197 .glb"]
  src["src/client · src/server · src/shared"] --> vite["vite build"]
  assets --> vite
  levels["levels/*.json"] --> vite
  vite --> dclient["dist/client<br/>splash · game · freeplay"]
  vite --> dserver["dist/server/index.cjs"]
  dclient --> upload["devvit upload / publish"]
  dserver --> upload
  upload --> reddit["Reddit hosts the app"]
```

| Stage | Command | Output |
|---|---|---|
| Assets (offline) | Blender scripts, then `node blender/compress_models.mjs` | Compressed `.glb` in `assets/models` |
| Levels (offline) | `npm run levels` | Tuned `levels/*.json`, mirrored in the server catalog |
| Build | `npm run build` | `dist/client` (three HTML entries), `dist/server/index.cjs` |
| Verify | `npm run test` · `npm run lint` | Type check, 334 unit tests, ESLint; the same in CI on every push |
| Ship | `npm run deploy` · `npm run launch` | `devvit upload` · `devvit publish` |

Configuration lives in [`devvit.json`](../devvit.json): entry points, permissions (`redis`, Reddit
`user` scope with `asUser: SUBMIT_COMMENT`), the `daily-night` cron, two moderator menu items, the
install trigger, and the development subreddit.

---

## 8. Cross-cutting concerns

### 8.1 Determinism

- A night with no authored file is dealt by [`fallback.ts`](../src/server/fallback.ts) from a
  `mulberry32` stream seeded with the FNV-1a hash of its `dayId`: location first, then guests, models,
  lines, flows and twists. Same date, same night, on every call
  ([`daily.test.ts`](../src/server/daily.test.ts)).
- Twists that look random (a leak's size, when the ice falls) are derived from a hash of the glass
  itself, so client and server agree.
- Publishing and playing resolve the same `dayId` through the same function: a post always plays its
  own date.

### 8.2 Integrity and security

| Threat | Control | Evidence |
|---|---|---|
| Forged score | The client sends hold durations only; the server recomputes | [`pourParity.test.ts`](../src/server/pourParity.test.ts) |
| Replay, double submit | `hSetNX` per glass; idempotent finish; atomic claims for the post and the share | [`score`](../src/server/score.test.ts), [`night`](../src/server/night.test.ts), [`share`](../src/server/share.test.ts) |
| Forged stars | Levels re-scored from presses against their thresholds | [`levels.test.ts`](../src/server/levels.test.ts) |
| Abuse, stuck retry loops | Per-user, per-route limits per minute | [`rateLimit.test.ts`](../src/server/rateLimit.test.ts) |
| Script injection | Player text rendered with `textContent`; names validated on both sides | [`player.test.ts`](../src/server/player.test.ts) |
| Impersonation | Leaderboards show Reddit usernames; comments are posted as the real user | [`leaderboard.ts`](../src/server/leaderboard.ts), [`social.ts`](../src/server/social.ts) |
| Unauthenticated calls | Every `/api` route answers 401 without a Reddit login | [`routes/api.ts`](../src/server/routes/api.ts) |

### 8.3 Resilience

- Network: two retries per pour and per finish; best-effort side effects (flair, pinning) never fail
  a night.
- Loading: every scene load has an error screen with **Retry** and a way back to the map or home.
- Leaving mid-glass aborts the round quietly; nothing half-finished is submitted.

### 8.4 Performance

| Budget | Measure |
|---|---|
| Feed card | ~15 KB of JavaScript, no Three.js |
| A bar | 0.5–0.8 MB (`loc_*.glb`) · a glass < 15 KB · a customer ~66 KB on average |
| Audio | 0 files: synthesised with Web Audio |
| Island map, overview, 390×844, integrated GPU | 60 FPS (was 46–47), 142 draw calls (was 236) |

Techniques: one-shader liquid, a precomputed terrain height grid instead of raycasts, a shadow map
drawn once, merged clouds, reflection layers, frozen static nodes, DOM writes only on change, and
preloading the next bar while the player walks. Details: [`blender/PERF.md`](../blender/PERF.md).

### 8.5 Accessibility and usability

Phone-first layouts checked at 360 and 390 px wide; touch targets of at least 48 px; `aria-live`
regions for scores; reduced-motion handling in the glass stage and the tutorial; the pour works with
touch, mouse and the Space bar.

---

## 9. Architecture decisions

| ADR | Decision | Alternatives considered | Why | Consequences |
|---|---|---|---|---|
| 01 | **Server-authoritative scoring with one shared formula** | Trust the client's score; validate it heuristically | The only way to make a leaderboard fair without anti-cheat heuristics | `pour.ts` must stay pure and in sync; any constant change rewrites history |
| 02 | **Deterministic, seeded nights** | Random nights generated and stored once | No storage needed for unwritten days; reproducible in tests; publish and play can never disagree | Generation code is part of the contract |
| 03 | **Liquid as one shader, no fluid solver** | SPH or grid fluid simulation | Predictable cost on any phone; the level must equal the formula exactly | Realism comes from layered cheap effects (stream, drops, slosh) |
| 04 | **Ports and adapters on the server** | Call Devvit APIs directly from the logic | The whole domain is testable in plain Node; Redis and Reddit are swappable | A small amount of interface code |
| 05 | **Two entry points: a light card and the 3D game** | One bundle for both | The feed stays fast; the 1 MB 3D bundle loads only on intent | Two HTML entries to keep consistent |
| 06 | **Models generated by code, then meshopt** | Hand-modelled assets | Reproducible, reviewable diffs, batch fixes across 180 customers | Art changes go through scripts |
| 07 | **Synthesised audio** | Recorded sound files | Zero downloads; the pour's pitch follows the level | Sounds are designed in code |
| 08 | **Profile in Redis, presentation state in the browser** | Everything in `localStorage` | Devvit clears `localStorage` on updates; a profile must follow the player | One extra route (`/profile`) |
| 09 | **Player and Judge as a client-side presentation mode** | Server-side roles | Judges see everything instantly; scores stay untouched either way | Not access control, by design |

---

## 10. Quality and tests

| Level | What | Where | Count |
|---|---|---|---|
| Pure units | Formula, stream physics, glass motion, progression, decor tiers, timings | `src/shared`, `src/client/**` | 16 files |
| Domain with test adapters | Scoring, nights, streaks, leaderboards, sharing, publishing, levels, profiles | `src/server/*.test.ts` + `MemoryStore` and fakes | 18 files |
| Parity | Server and client produce the same score for every twist and press pattern | [`pourParity.test.ts`](../src/server/pourParity.test.ts) | — |
| Static | Strict TypeScript across the project, ESLint | `npm run test:types`, `npm run lint` | — |
| Continuous integration | Type check, lint and tests on every push and pull request to `main` | [`ci.yaml`](../.github/workflows/ci.yaml) | — |

**334 tests** run in plain Node (`node --test` with type stripping), with no browser and no Reddit
account. Screens are checked in a browser at 360 and 390 px wide.

---

## 11. Risks and technical debt

| Risk | Impact | Mitigation |
|---|---|---|
| The 3D bundle is past 1 MB | Slower first open on weak networks | Loaded only on intent; candidates: code-splitting the island and the bars |
| Performance measured on a PC with phone emulation | Real low-end phones may run slower | Measure on a real mid-range device; pixel ratio already capped on the map |
| `pour.ts` constants are frozen in stored scores | A tuning change would make past scores incomparable | Changes are versioned with the team; parity tests guard the two sides |
| Presentation state is per device | The mode and "already seen" decor reset on a new device | Acceptable by design: nothing competitive is stored there |
| The local mock grants 2★ for any level | Local testing can mislead about level difficulty | Documented; real stars always come from the server |
