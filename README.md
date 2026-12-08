<p align="center">
  <img src="docs/readme/banner.svg" width="100%" alt="Aguamesa. Hold to pour. Release on the line. A brass tap pours amber into a glass; the liquid rises to a dashed gold line, the last drops fall, and a card says 100, Perfect.">
</p>

<p align="center">
  <b>A daily 3D pouring game that lives inside a Reddit post.</b><br>
  One night for the whole subreddit · five strange customers · five tricky glasses · one try.
</p>

<p align="center">
  <a href="#getting-started"><b>💻 Run it</b></a> &nbsp;·&nbsp;
  <a href="docs/judges-guide.md"><b>⚖️ Judges' guide</b></a> &nbsp;·&nbsp;
  <a href="#architecture"><b>🏗️ Architecture</b></a> &nbsp;·&nbsp;
  <a href="#integrity"><b>🛡️ Integrity</b></a> &nbsp;·&nbsp;
  <a href="#team"><b>👋 Team</b></a>
</p>

<p align="center">
  <a href="https://github.com/Nassimegha/Aguamesa/actions/workflows/ci.yaml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Nassimegha/Aguamesa/ci.yaml?branch=main&style=flat-square&label=CI&labelColor=17121d"></a>
  <img alt="Devvit Web" src="https://img.shields.io/badge/Reddit-Devvit%20Web-e0703c?style=flat-square&labelColor=17121d">
  <img alt="Three.js" src="https://img.shields.io/badge/3D-Three.js%200.187-e0a93c?style=flat-square&labelColor=17121d">
  <img alt="TypeScript strict" src="https://img.shields.io/badge/TypeScript-strict-4fb0a8?style=flat-square&labelColor=17121d">
  <img alt="334 tests" src="https://img.shields.io/badge/tests-334%20passing-78b159?style=flat-square&labelColor=17121d">
  <img alt="BSD-3-Clause" src="https://img.shields.io/badge/license-BSD--3--Clause-f3ecd0?style=flat-square&labelColor=17121d">
</p>

<img src="docs/readme/divider.svg" width="100%" alt="">

<table>
<tr>
<td width="50%" valign="top">

**The product**
- [The game in one minute](#the-game-in-one-minute)
- [A week of nights](#a-week-of-nights)
- [Player and Judge](#player-and-judge)
- [The share comment](#the-share-comment)

</td>
<td width="50%" valign="top">

**The engineering**
- [Architecture](#architecture) · [One pour, end to end](#one-pour-end-to-end)
- [The pour engine](#the-pour-engine) · [Determinism](#determinism)
- [Server, API and data](#server-api-and-data) · [Assets and performance](#assets-and-performance)
- [Integrity](#integrity) · [Getting started](#getting-started) · [Limits](#honest-limits)

</td>
</tr>
</table>

<img src="docs/readme/divider.svg" width="100%" alt="">

## The game in one minute

> **Aguamesa:** I'm a midnight café that opens in your Reddit feed. Hold to pour, let go on the
> line, and watch the last drops decide your score. Everyone in the subreddit gets the same night,
> the same customers and the same glasses, so tomorrow you can compare.

<table>
  <tr>
    <td width="33%"><img src="docs/readme/shots/pour.png" alt="Level 9 at the Midnight Café: a witch customer waits at the counter, a layered-drink glass, the full decor behind (flowers, photos, the café cat, neon), the chalkboard says Night #24, Nassime's shift."></td>
    <td width="33%"><img src="docs/readme/shots/score.png" alt="Rush Hour Saturday, glass 1 of 7: the score card says 32, Close, total 32/700, and the customer Marina says: I've seen fuller."></td>
    <td width="33%"><img src="docs/readme/shots/island.png" alt="The island map at dusk with six places pinned: Midnight Café, Beach Bar, Mountain Chalet, Funfair, Pirate Ship, Haunted Castle. The player's name floats above their character."></td>
  </tr>
  <tr>
    <td align="center"><sub><b>The pour.</b> One gesture, a real-looking liquid, last drops after you let go.</sub></td>
    <td align="center"><sub><b>The verdict.</b> A score, tips, and a customer with opinions.</sub></td>
    <td align="center"><sub><b>The island.</b> Six bars to earn, one at a time.</sub></td>
  </tr>
</table>

<sub>Real captures on a 390×844 phone screen (local build, invented data).</sub>

Each pour is scored out of 100: **100 is perfect**, closer is better, **a spill is 0**. The glass
model, the target line, the flow speed and a twist change from glass to glass: foam, steam, an ice
cube, a spinning glass, a tilting deck, a leak, a hidden line, two or three layers. Every night ends
with a total, tips, a 🔥 streak (with freezes and 3 / 7 / 14 / 30-night milestones), a rank, and the
**crowd line**: where everyone else stopped.

<img src="docs/readme/divider.svg" width="100%" alt="">

## A week of nights

<p align="center">
  <img src="docs/readme/week.svg" width="100%" alt="Four chalkboard cards. Mon to Thu, Regular Night: 5 glasses, a new twist each time. Friday, Lights Out: the line vanishes the moment you start pouring. Saturday, Rush Hour: 7 glasses, scored out of 700. Sunday, Boss Cocktail: the last glass has 3 layers, stop 3 times.">
</p>

A new night is posted at **00:00 UTC** by the Devvit scheduler. The **drink of the day** comes from
the community: players suggest one with `!drink <idea>`, a moderator validates tomorrow's from the
post menu, and it appears on the feed card, the home screen and every chalkboard in the game.
Judges can try the three weekend specials any day from **Special Nights** on the home screen.

## Player and Judge

<table>
  <tr>
    <td width="30%" valign="top"><img src="docs/readme/shots/whos-playing.png" alt="The first page: Who's playing? Two big buttons: Player, Start at the Midnight Café and earn your way across the island. Judge, Everything unlocked: every place, level and special night."></td>
    <td width="70%" valign="top">

The first page asks who is playing. The answer shapes the interface, never the score.

| | 🎮 **Player** | ⚖️ **Judge** |
|---|---|---|
| Places | The Midnight Café first; each next bar opens with **15★ in the one before** | All six |
| A tap on a place | Starts its next level immediately | Opens the place: customers, decor, levels |
| Levels | Level 1 open; each next one needs 1★ | All 60 open |
| Decor of a bar | **One new item every 2 levels** cleared there | Complete everywhere |
| Special Nights | Hidden | On the home screen |
| Tonight's Shift | Always open | Always open |

</td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%"><img src="docs/readme/shots/bar-0.png" alt="The Midnight Café at 0 levels cleared: a bare bar. Under the HUD: 2 more levels, Fresh flowers."></td>
    <td width="33%"><img src="docs/readme/shots/bar-4.png" alt="The Midnight Café at 4 levels cleared: flowers, a mirror and photos. Under the HUD: 2 more levels, The café cat."></td>
    <td width="33%"><img src="docs/readme/shots/levels.png" alt="The Levels screen in Player mode: Café open, the five other places locked, a star bar: Café 5/15 stars to open the Beach Bar."></td>
  </tr>
  <tr>
    <td align="center"><sub><b>0 levels.</b> A bare bar, and a promise.</sub></td>
    <td align="center"><sub><b>4 levels.</b> Flowers, then a mirror and photos.</sub></td>
    <td align="center"><sub><b>Progress, stated plainly.</b> “Café 5/15★ to open the Beach Bar”.</sub></td>
  </tr>
</table>

Each bar has four rewards of its own, a pet among them: the café's cat, Sir Pinch the crab at the
Beach Bar, Captain Polly the parrot on the Pirate Ship, Midnight the black cat in the castle.

## The share comment

<p align="center">
  <img src="docs/readme/share.svg" width="100%" alt="A Reddit comment: Nassime served Night #12: 430/500, 5 nights streak, then five squares: green, green, yellow, green, red. Legend: green 95 or more, yellow 70 to 94, orange under 70, red spilled.">
</p>

Built on the server by [`shareText.ts`](src/shared/shareText.ts) and posted under the player's own
account through Devvit's `SUBMIT_COMMENT` permission, once per night. The result screen previews
exactly the same text. It signs with the name the player chose; leaderboards keep Reddit usernames,
so no one can pose as someone else.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="architecture"></a>

## Architecture

<p align="center">
  <img src="docs/readme/architecture.svg" width="100%" alt="Three zones. Build time: Blender Python scripts, meshopt compression, 197 glb files totalling 17.6 MB, 60 levels, authored nights. In the Reddit post: splash.html, the light feed card; game.html with Three.js, game.ts as the conductor over world, game and ui. A trust boundary. The Devvit server: a Hono API with 8 routes, the scheduler, menu items and triggers, Redis, and the Reddit API. Underneath, the shared folder run identically by the phone and the server: pour.ts, guests.ts, shareText.ts, profile.ts.">
</p>

Aguamesa is a single **Devvit Web** app with three entry points and one server.

| Layer | What it is | Key decisions |
|---|---|---|
| **Feed card** · `splash.html` | The inline post in the feed: tonight's place, the special, the drink, your streak | About 15 KB of JavaScript. No Three.js: the feed must stay instant |
| **Game** · `game.html` | Three.js, Vite, strict TypeScript | `game.ts` conducts three layers: `world/` (what you see), `game/` (what you do), `ui/` (what you read) |
| **Shared** · `src/shared/` | Pure TypeScript, no runtime imports | The pour formula, the seeded customer draw, the share text and the name rule run **byte-for-byte the same** on the phone and on the server |
| **Server** · `src/server/` | Hono on Devvit's serverless runtime, Redis | Authoritative: every score is recomputed here; the client only sends how long you held |
| **Reddit** | Scheduler, menu actions, install trigger, Reddit API | A post at midnight, moderator tools, flair, the comment posted as the player |

<details>
<summary><b>The same thing as text (Mermaid)</b></summary>

```mermaid
flowchart LR
  subgraph build["Build time"]
    blender["blender/*.py"] --> compress["compress_models.mjs (meshopt)"] --> glb["197 .glb"]
  end
  subgraph post["Reddit post (client)"]
    splash["splash.html · feed card"] --> game["game.html · game.ts"]
    game --> world["world/ · scene, island, bars, customers"]
    game --> engine["game/ · input, pour session, liquid, twists, audio"]
    game --> ui["ui/ · screens, HUD"]
    game --> api["api.ts"]
  end
  subgraph server["Devvit server"]
    hono["Hono /api"] --> redis[("Redis")]
    sched["scheduler 00:00 UTC"] --> reddit["Reddit API"]
    hono --> reddit
  end
  shared["src/shared · pour.ts · guests.ts · shareText.ts · profile.ts"]
  glb -. on demand .-> world
  api -- "holdMs only" --> hono
  engine --- shared
  hono --- shared
```
</details>

### Lifecycle of a night

<p align="center">
  <img src="docs/readme/night-flow.svg" width="100%" alt="Five stations on a rail between two floors. On Reddit's servers: at 00:00 UTC the scheduler posts tonight; the server pours again with the same formula; the share comment is posted. On your phone: hold and release, sending only the hold time; the crowd line and Beat 82% of players.">
</p>

| # | Step | Runs on | Why there |
|---|------|---------|-----------|
| 1 | **Publish** `Night #N at <place>` | Scheduler, 00:00 UTC | One post per day, idempotent; moderators can publish early from the subreddit menu |
| 2 | **Deal** the night: an authored file in `content/days/`, else the seeded generator | Server | Same `dayId`, same night, for every player |
| 3 | **Pour**: hold, release | Phone | Only `holdMs` leaves the device; there is no score to forge |
| 4 | **Score** with [`pour.ts`](src/shared/pour.ts) | Server | The formula the animation used; what you saw is what is stored |
| 5 | **Compare**: crowd line, *“Beat 82% of players”* | Phone, data from the server | You play alone, together |
| 6 | **Finish**: total, tips, streak, rank | Server | Streaks, freezes and milestones live in Redis, not in the browser |
| 7 | **Share**: one comment, as the player | Server | Once per night, even on a double tap |

### One pour, end to end

```mermaid
sequenceDiagram
  autonumber
  actor P as Player
  participant G as game/ (phone)
  participant S as /api/pour (server)
  participant R as Redis
  P->>G: press
  G->>G: stream falls, liquid rises (pour.ts)
  P->>G: release
  G->>G: last drops, twist settles → score shown at once
  G->>S: { dayId, glassIndex, holdMs }
  S->>R: already poured this glass?
  alt first pour
    S->>S: pour(spec, holdMs) → score, level, overflow
    S->>R: store the pour (set-if-absent), add to the glass's crowd
  else replay
    R-->>S: the stored result, unchanged
  end
  S-->>G: { score, level, overflow, crowdLine, beatPercent }
  G->>P: the crowd line and "Beat 82% of players"
```

The phone never waits for the server to animate: it runs the same formula locally, so the score
appears instantly and the server's answer only adds the crowd. A late answer can never reopen a card
that has already closed.

### The pour engine

<p align="center">
  <img src="docs/readme/pour-engine.svg" width="100%" alt="A glass in cross-section with six notes: a stream that obeys gravity; one shader, no fluid solver; back faces become the surface; the last drops count; slosh and ripples are springs that settle to exactly 0; the LIQUID_SHAPE mesh. On the right, the state machine of one glass: pouring, dripping, settling, done.">
</p>

- **No fluid simulation.** [`liquid.ts`](src/client/game/liquid.ts) reuses the glass's own
  `LIQUID_SHAPE` mesh and a single fragment shader that discards everything above the surface. The far
  wall's back faces, seen through the cut, are painted as the top of the liquid. Cheap enough for any
  phone, convincing enough to read every millimetre.
- **Physics where the eye looks.** The stream accelerates and thins under gravity
  ([`streamPhysics.ts`](src/client/game/streamPhysics.ts)), drops and splashes come from a fixed pool
  of typed arrays (no allocation per frame), and slosh is a damped spring
  ([`glassMotion.ts`](src/client/game/glassMotion.ts)). These modules are pure maths, unit-tested in Node.
- **Feedback without files.** Every sound is synthesised with the Web Audio API
  ([`audio.ts`](src/client/game/audio.ts)): the pour's pitch rises as the glass fills, like a real one.
  Zero audio downloads.
- **Nine twists, one contract.** Each twist is a small module in
  [`game/twists/`](src/client/game/twists). Layers, foam, ice, tilt and leaks change the formula, and
  they change it in `pour.ts`, on both sides; spin, steam and the hidden line are visual only.

### Determinism

Every player must see the same night. Nothing that decides a night uses `Math.random()` or the clock.

- **The night.** A date with no authored file is dealt by [`fallback.ts`](src/server/fallback.ts) from
  a `mulberry32` stream seeded by an FNV-1a hash of the `dayId`: same date, same place, glasses, lines,
  flows and twists, on every call.
- **The customers.** [`guests.ts`](src/shared/guests.ts) draws them with the same seeded shuffle on
  the server and on the phone, so the guests named in the data are the guests at your counter.
- **The twists.** A leak's size or the moment the ice falls come from a hash of the glass itself, so
  client and server always agree.

### Server, API and data

All routes are mounted under `/api` ([`routes/api.ts`](src/server/routes/api.ts)), require a Reddit
login, and are rate-limited per user and per route.

| Route | Purpose | Limit / min |
|---|---|---|
| `GET /init` | Profile and tonight's night | 60 |
| `POST /pour` | One glass, re-scored, one try per glass | 30 |
| `POST /night/finish` | Total, tips, streak, rank, share text (idempotent) | 10 |
| `POST /share` | Posts the comment as the player, once per night | 5 |
| `GET /leaderboard?scope=day\|all` | Top 50 and the player's own row | 60 |
| `POST /level/complete` | Re-scores a level from its presses, awards stars | 30 |
| `POST /profile` | The chosen name and character, validated | 10 |
| `POST /decor/buy` | Adds a decor item to the profile | 30 |

Internal endpoints serve the scheduler (`/internal/scheduler/daily-night`), the two moderator menu
actions and the install trigger, all declared in [`devvit.json`](devvit.json).

| Redis key | Holds |
|---|---|
| `player:{user}` | Profile: streak, freezes, tips, server level, stars, collection, decor, name, character |
| `day:{dayId}:pours:{user}` | One field per glass poured tonight (written set-if-absent) |
| `day:{dayId}:night:{user}` | The finished night's summary, replayed on a second finish |
| `day:{dayId}:glass:{i}:scores` · `…:crowd` | Everyone's results for a glass: the crowd line and "beat X%" |
| `lb:day:{dayId}` · `lb:all` · `lb:streak` | Sorted sets: tonight, best night ever, best streak |

### Assets and performance

Every 3D model is generated by code. Python scripts in [`blender/`](blender) build the six bars, the
180 customers, the eight glasses, the player and the island, then
[`compress_models.mjs`](blender/compress_models.mjs) compresses them with **meshopt**: 197 `.glb`
files, 17.6 MB in total, each bar between 0.5 and 0.8 MB, a glass under 15 KB. Nothing loads until it
is needed; the next place downloads while the player walks to it.

Measured on the island map, 390×844, integrated Intel GPU ([`blender/PERF.md`](blender/PERF.md)):

| Island map, overview | Before | After |
|---|---|---|
| Frames per second | 46–47 | **60** |
| Draw calls per frame | 236 | **142** |
| Triangles per frame | 270,000 | **183,000–196,000** |

The gains came from a precomputed height grid instead of raycasts, a shadow map drawn once, merged
clouds, layers excluded from the water reflection, and a DOM written only when a value changes.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="integrity"></a>

## Integrity

> **Aguamesa:** Don't trust me. Read the tests.

| Attempt | What stops it | Tested in |
|---|---|---|
| Send a fake score | Requests carry only `holdMs` (one hold per layer); the server pours again | [`pourParity`](src/server/pourParity.test.ts), [`score`](src/server/score.test.ts) |
| Pour the same glass twice | A replay returns the stored result, even with another hold | [`score`](src/server/score.test.ts) |
| Two pours or two shares at once | Concurrent calls collapse into one record, one comment | [`score`](src/server/score.test.ts), [`share`](src/server/share.test.ts) |
| Finish the night twice | The second call returns the stored summary | [`night`](src/server/night.test.ts) |
| Claim stars on a level | Every press is re-scored against the level's own thresholds | [`levels`](src/server/levels.test.ts) |
| Hold for an hour | Holds are capped at 30 s on both sides | [`score`](src/server/score.test.ts) |
| Flood the API | Per-user, per-route limits per minute | [`rateLimit`](src/server/rateLimit.test.ts) |
| Inject HTML, or an insult, as a name | 2–16 letters, digits, space, `-`, `_`; a filter in English, French and Darija; rendered with `textContent` only | [`player`](src/server/player.test.ts) |
| Two schedulers racing at midnight | One post per day; the loser replays the winner | [`daily`](src/server/daily.test.ts) |
| A fake crowd on a quiet night | Under 5 players the game says *“One of the first tonight”* | [`crowd`](src/server/crowd.test.ts) |

<p align="center">
  <img src="docs/readme/numbers.svg" width="100%" alt="6 hand-built 3D bars, 180 animated customers, 60 levels, 8 glasses to collect, 9 twists, 334 automated tests.">
</p>

```bash
npm run test     # strict type check + 334 unit tests: server, shared formula, client logic
npm run lint     # ESLint over src/
npm run build    # client and server production build
```

The same checks run on every push to `main` in [GitHub Actions](.github/workflows/ci.yaml).

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="getting-started"></a>

## Getting started

Requires **Node.js 24** or newer.

```bash
git clone https://github.com/Nassimegha/Aguamesa.git
cd Aguamesa
npm install
npm run dev:local        # http://localhost:5173/game.html, no Reddit account needed
```

`dev:local` runs the real client against an in-memory API ([`mockApi.ts`](src/client/mockApi.ts))
that implements the same interface as the real one. To play inside a Reddit post:

```bash
npm run login            # once: connect the Devvit CLI to your Reddit account
npm run dev              # devvit playtest in r/aguamesa_dev
```

> [!TIP]
> Local shortcuts: `?visit=castle` opens a place directly, `?tutorial=1` shows the tutorial hand,
> `?mockStars=cafe:4` starts with four café levels cleared, `?resetProfile=1` forgets the saved name.

<details>
<summary><b>All commands</b></summary>
<br>

| Command | What it does |
|---|---|
| `npm run dev:local` | Local Vite with the in-memory API |
| `npm run dev` | Live playtest on Reddit (`devvit playtest`) |
| `npm run build` | Production build |
| `npm run test` | Type check and every unit test |
| `npm run test -- night` | The tests of one file |
| `npm run lint` | ESLint over `src/` |
| `npm run levels` | Regenerate the tuned levels in `levels/` |
| `npm run deploy` · `npm run launch` | Upload · publish the Devvit app |
</details>

<details>
<summary><b>Project structure</b></summary>
<br>

```
src/shared/          pour.ts (the formula) · types.ts (the contract) · guests.ts · shareText.ts · profile.ts
src/client/game/     input, pour session, liquid shader, stream physics, glass motion, twists, audio, rounds
src/client/world/    scene, island map, the six bars and their decor tiers, customers, the player
src/client/ui/       home, HUD, results, levels, shelf, leaderboard, toasts, timings
src/client/          game.ts (the conductor) · progress.ts (modes, unlocks) · api.ts · mockApi.ts
src/server/          routes/ · score · night · crowd · streak · leaderboard · share · daily · fallback · flair
content/days/        hand-authored nights          levels/   60 level files
blender/             model builders, compression, audits, PERF.md
docs/                judges' guide · team briefs and contract · readme/ (this page's art)
```
</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## Honest limits

- **Player and Judge are a presentation choice, not access control.** Anyone can choose Judge; it
  opens the interface, never changes a score, a star, a streak or a rank.
- **The chosen mode is remembered per device.** Name, character, stars and streak live on the server
  and follow the player everywhere.
- **A shared comment keeps the name of that night.** Renaming later does not rewrite old comments.
- **A quiet night has no real crowd.** Below 5 players the crowd line is seeded from the glass line,
  and the game says so rather than invent a percentage.
- **URL shortcuts are for the web build and local development.** Inside the Reddit app, judges use
  the tour and the map.
- **The in-memory API is generous.** In `dev:local`, any finished level earns 2★; the real server
  scores the presses.
- **Performance is measured on a PC so far.** The map numbers above come from an emulated phone
  screen on an integrated GPU; a measurement on a real mid-range phone is still to do.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="team"></a>

## Team

<p align="center">
  <img src="docs/readme/team.svg" width="100%" alt="Marwa, @marwa541, P1 Gameplay: the pour formula, the liquid, the twists and the levels. Nassime, @Nassimegha, P2 World and interface: six 3D bars, 180 customers, the island map, every screen. Mohamed, @bbenrachid, P3 Reddit and server: nightly posts, server scoring, streaks, leaderboards, sharing. Aymane, @ikaymane, Video and pitch: the submission film, the pitch and the judges' presentation.">
</p>

<p align="center">
  Built for the <b>Reddit Game of the Day Hackathon 2026</b> · Devvit Web · Three.js · Hono · Redis<br>
  <sub>BSD-3-Clause, from the Devvit template: see <a href="LICENSE">LICENSE</a>. Baloo 2 typeface under the OFL.
  Every illustration on this page is hand-written SVG in <a href="docs/readme">docs/readme</a>.</sub>
</p>
