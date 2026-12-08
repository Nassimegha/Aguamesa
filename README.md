<p align="center">
  <img src="docs/readme/banner.svg" width="100%" alt="Aguamesa. Hold to pour. Release on the line. A brass tap pours amber into a glass; the liquid rises to a dashed gold line, the last drops fall, and a card says 100, Perfect.">
</p>

<p align="center">
  <b>A daily 3D pouring game that lives inside a Reddit post.</b><br>
  One night for the whole subreddit. Five strange customers. Five tricky glasses. One try.
</p>

<p align="center">
  <a href="#run"><b>💻 Run it</b></a> &nbsp;·&nbsp;
  <a href="docs/judges-guide.md"><b>⚖️ Judges' guide</b></a> &nbsp;·&nbsp;
  <a href="#night"><b>🌙 How a night works</b></a> &nbsp;·&nbsp;
  <a href="#trust"><b>🛡️ Check our work</b></a> &nbsp;·&nbsp;
  <a href="#team"><b>👋 The team</b></a>
</p>

<p align="center">
  <a href="https://github.com/Nassimegha/Aguamesa/actions/workflows/ci.yaml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Nassimegha/Aguamesa/ci.yaml?branch=main&style=flat-square&label=CI&labelColor=17121d"></a>
  <img alt="Devvit Web" src="https://img.shields.io/badge/Reddit-Devvit%20Web-e0703c?style=flat-square&labelColor=17121d">
  <img alt="Three.js" src="https://img.shields.io/badge/3D-Three.js%200.187-e0a93c?style=flat-square&labelColor=17121d">
  <img alt="Node 24" src="https://img.shields.io/badge/Node-24+-4fb0a8?style=flat-square&labelColor=17121d">
  <img alt="Tests" src="https://img.shields.io/badge/tests-334%20passing-78b159?style=flat-square&labelColor=17121d">
  <img alt="BSD-3-Clause" src="https://img.shields.io/badge/license-BSD--3--Clause-f3ecd0?style=flat-square&labelColor=17121d">
</p>

<img src="docs/readme/divider.svg" width="100%" alt="">

## ☕ “Aguamesa, what are you?”

> **Aguamesa:** I'm a midnight café that opens in your Reddit feed. Hold to pour, let go on the
> line, and watch the last drops decide your score. Everyone in the subreddit gets the same night,
> the same customers and the same glasses, so tomorrow morning you can compare.

<table>
  <tr>
    <td width="33%"><img src="docs/readme/shots/pour.png" alt="Level 9 at the Midnight Café: a witch customer waits at the counter, a layered-drink glass, the full decor behind (flowers, photos, the café cat, neon), the chalkboard says Night #24, Nassime's shift."></td>
    <td width="33%"><img src="docs/readme/shots/score.png" alt="Rush Hour Saturday, glass 1 of 7: the score card says 32, Close, total 32/700, and the customer Marina says: I've seen fuller."></td>
    <td width="33%"><img src="docs/readme/shots/island.png" alt="The island map at dusk with six places pinned: Midnight Café, Beach Bar, Mountain Chalet, Funfair, Pirate Ship, Haunted Castle. The player's name floats above their character."></td>
  </tr>
  <tr>
    <td align="center"><sub><b>The pour.</b> One gesture, real liquid, last drops after you let go.</sub></td>
    <td align="center"><sub><b>The verdict.</b> Score, tips, and a customer with opinions.</sub></td>
    <td align="center"><sub><b>The island.</b> Six bars to earn, one at a time.</sub></td>
  </tr>
</table>

<sub>Real captures of the game on a 390×844 phone screen (local build, invented data).</sub>

A pour is scored out of 100: **100 is perfect**, closer is better, and **a spill is 0**. The glass,
the line, the flow speed and a twist (foam, steam, ice, a spinning glass, a tilting deck, a leak,
a hidden line, two or three layers) change every glass, so no two nights feel the same.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="night"></a>

## 🌙 “What happens tonight?”

> **Aguamesa:** At midnight a new post appears on its own. You pour on your phone, I pour again
> on the server, and the whole subreddit sees where everyone else stopped.

<p align="center">
  <img src="docs/readme/night-flow.svg" width="100%" alt="Five stations on a rail between two floors. On Reddit's servers: at 00:00 UTC the scheduler posts tonight; the server pours again with the same formula; the share comment is posted. On your phone: hold and release, sending only the hold time; the crowd line and Beat 82% of players.">
</p>

| # | Step | Where | Why there |
|---|------|-------|-----------|
| 1 | **Publish.** The `daily-night` scheduler posts `Night #N at <place>` | Server, every day at 00:00 UTC | One post per day, idempotent. Mods can also publish from the subreddit menu. |
| 2 | **Deal the night.** An authored file in `content/days/`, else a seeded generator | Server | Same `dayId`, same night for everyone: no `Math.random`, no `Date.now()`. |
| 3 | **Pour.** Hold, release. The phone sends **only the hold time** (`holdMs`) | Phone | Nothing to forge: there is no score in the request. |
| 4 | **Score.** The server pours again with [`src/shared/pour.ts`](src/shared/pour.ts) | Server | The same function runs on both sides, so what you saw is what you get. |
| 5 | **Compare.** The crowd line and *“Beat 82% of players”* | Phone | Daily games are social: you play alone, together. |
| 6 | **Finish.** Total, tips, 🔥 streak, rank | Server | Streak freezes and 3 / 7 / 14 / 30-night milestones live in Redis, not in the browser. |
| 7 | **Share.** One tap posts the comment, as you | Server | Once per night, even if you tap twice. |

<img src="docs/readme/divider.svg" width="100%" alt="">

## 🗓️ “Is every night the same?”

> **Aguamesa:** Never. Weekdays are for practice. The weekend has a personality.

<p align="center">
  <img src="docs/readme/week.svg" width="100%" alt="Four chalkboard cards. Mon to Thu, Regular Night: 5 glasses, a new twist each time. Friday, Lights Out: the line vanishes the moment you start pouring. Saturday, Rush Hour: 7 glasses, scored out of 700. Sunday, Boss Cocktail: the last glass has 3 layers, stop 3 times.">
</p>

**The drink of the day comes from the comments.** Players suggest one with `!drink <your idea>`,
a moderator picks tomorrow's from the post menu, and it shows on the feed card, the home screen and
every chalkboard in the game. Not the weekend? **Special Nights** on the home screen lets you try
Lights Out Friday, Rush Hour Saturday and Boss Cocktail Sunday any day, as practice.

<img src="docs/readme/divider.svg" width="100%" alt="">

## 🎮 “Who's playing?”

> **Aguamesa:** The first page asks. Players earn the island. Judges get the keys.

<table>
  <tr>
    <td width="30%" valign="top"><img src="docs/readme/shots/whos-playing.png" alt="The first page: Aguamesa, A midnight café. One glass at a time. Who's playing? Two big buttons: Player, Start at the Midnight Café and earn your way across the island. Judge, Everything unlocked: every place, level and special night."></td>
    <td width="70%" valign="top">

| | 🎮 **Player** | ⚖️ **Judge** |
|---|---|---|
| **Places** | The Midnight Café first. Each next bar opens with **15★ in the one before** | All six, from the start |
| **A tap on a place** | Starts its next level right away | Opens the place: customers, decor, levels |
| **Levels** | Level 1 open; each next one needs 1★ on the previous | All 60 open |
| **Your bar's decor** | **A new item every 2 levels** cleared there; the full bar at 8 | Full decor everywhere |
| **Special Nights** | Hidden: you play the island in order | On the home screen |
| **Tonight's Shift** | Always open: it's the daily post for everyone | Always open |

Switch any time with **Switch mode** on the home screen. The choice only changes what the
interface shows; scores, stars, streaks and leaderboards are the server's, in both modes.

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
    <td align="center"><sub><b>The rule, on screen.</b> “Café 5/15★ to open the Beach Bar”.</sub></td>
  </tr>
</table>

Every place has its own four rewards: a pet included. The café has a cat, the Beach Bar a crab
called Sir Pinch, the Pirate Ship a parrot called Captain Polly, the castle a black cat called
Midnight. When a level pushes your bar to the next tier, the game says so (*“Your bar grew: Mirror
& photos!”*) and the new piece drops in with a bounce the next time you walk in.

<img src="docs/readme/divider.svg" width="100%" alt="">

## 💬 “What do I post?”

> **Aguamesa:** Something your friends can read in one second, without spoiling their night.

<p align="center">
  <img src="docs/readme/share.svg" width="100%" alt="A Reddit comment: Nassime served Night #12: 430/500, 5 nights streak, then five squares: green, green, yellow, green, red. Legend: green 95 or more, yellow 70 to 94, orange under 70, red spilled.">
</p>

The comment is built by the server ([`src/shared/shareText.ts`](src/shared/shareText.ts)) and the
result screen shows exactly the same text before you post. It signs with the name you chose; the
leaderboard keeps your Reddit username, so nobody can pose as someone else.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="trust"></a>

## 🛡️ “Can I trust the score?”

> **Aguamesa:** Don't trust me. Check the tests.

**The golden rule:** the score is always computed on the server, with the same `pour.ts` the
phone uses for the animation. The phone never sends a score.

| Trick | What stops it | Tested in |
|---|---|---|
| Send a fake score | The request carries only `holdMs` (or one hold per layer); the server pours again | [`pourParity`](src/server/pourParity.test.ts), [`score`](src/server/score.test.ts) |
| Pour the same glass twice | One try per glass: a replay returns the stored result, even with another hold | [`score`](src/server/score.test.ts) |
| Two pours at once, two shares at once | Concurrent calls collapse into one record, one comment | [`score`](src/server/score.test.ts), [`share`](src/server/share.test.ts) |
| Finish the night twice | The second call returns the stored summary | [`night`](src/server/night.test.ts) |
| Claim stars on a level | The server re-scores every press against the level's own thresholds | [`levels`](src/server/levels.test.ts) |
| Hold for an hour | Holds are capped at 30 s on both sides | [`score`](src/server/score.test.ts) |
| Flood the API | Per-user, per-route limits per minute | [`rateLimit`](src/server/rateLimit.test.ts) |
| A name with HTML, or an insult | 2 to 16 letters, digits, space, `-` and `_`; a small filter in English, French and Darija; shown with `textContent` only | [`player`](src/server/player.test.ts) |
| A post published twice at midnight | One post per day, even when two schedulers race | [`daily`](src/server/daily.test.ts) |
| A fake crowd on a quiet night | Under 5 players, the game says *“One of the first tonight”* instead of inventing a percentage | [`crowd`](src/server/crowd.test.ts) |

<p align="center">
  <img src="docs/readme/numbers.svg" width="100%" alt="6 hand-built 3D bars, 180 animated customers, 60 levels, 8 glasses to collect, 9 twists, 334 automated tests.">
</p>

```bash
npm run test     # TypeScript check + 334 unit tests (server, shared formula, client logic)
npm run lint     # ESLint over src/
npm run build    # client + server production build
```

Every push to `main` runs the same checks in [GitHub Actions](.github/workflows/ci.yaml).

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="run"></a>

## 💻 “Ok, how do I run you?”

You need **Node.js 24** or newer.

```bash
git clone https://github.com/Nassimegha/Aguamesa.git
cd Aguamesa
npm install
npm run dev:local        # http://localhost:5173/game.html  (no Reddit needed)
```

`dev:local` runs the real client against a fake `/api` ([`mockApi.ts`](src/client/mockApi.ts)): the
fastest loop for gameplay and 3D work. To play inside a real Reddit post:

```bash
npm run login            # connect the Devvit CLI to your Reddit account, once
npm run dev              # devvit playtest in r/aguamesa_dev
```

> [!TIP]
> Shortcuts for the local build: `?visit=castle` walks straight into a place, `?tutorial=1` shows
> the tutorial hand, `?mockStars=cafe:4` starts with 4 café levels cleared (to see the decor grow),
> `?resetProfile=1` forgets the saved name and character. Inside the Reddit app the post takes no
> URL parameters, so judges use the tour and the map.

<details>
<summary><b>🧰 Every command</b></summary>
<br>

| Command | What it does |
|---|---|
| `npm run dev:local` | Local Vite, fake API, no Reddit |
| `npm run dev` | Live playtest on Reddit (`devvit playtest`) |
| `npm run build` | Production build with Vite |
| `npm run test` | Type check + all unit tests |
| `npm run test -- night` | Unit tests of one file |
| `npm run lint` | ESLint over `src/` |
| `npm run levels` | Regenerate the tuned levels in `levels/` |
| `npm run deploy` / `npm run launch` | Upload / publish the Devvit app |
</details>

<details>
<summary><b>🗂️ What's where</b></summary>
<br>

```
src/shared/pour.ts          the pour formula: one function, run by the phone AND the server
src/shared/types.ts         the client/server contract (DailyService, PourResult, NightSummary…)
src/shared/shareText.ts     the share comment · profile.ts  the name rule
src/client/game/            the gesture, the liquid, the twists, rounds, levels, special nights
src/client/world/           the island map, the six bars, 180 customers, the player, the decor tiers
src/client/ui/              every screen: home, HUD, results, levels, shelf, leaderboard
src/client/progress.ts      Player / Judge mode, which place opens, which level is next
src/client/game.ts          the conductor: screens, scenes and the API wired together
src/server/routes/api.ts    the REST API (Hono) mounted at /api
src/server/                 nightly posts, scoring, crowd line, streaks, leaderboards, share, flair
content/days/               hand-authored nights · levels/  60 level files
blender/                    the scripts that build every bar, customer and the island
docs/                       the judges' guide, the team briefs and contract · readme/ this page's art
```
</details>

<details>
<summary><b>🏗️ The stack</b></summary>
<br>

Two entry points in one Devvit Web app: `splash.html`, the light card shown in the feed, and
`game.html`, the expanded game. The client is **Three.js + Vite** with every model as a compressed
`.glb` (meshopt). The server is **Hono** on Devvit's serverless runtime, with **Redis** for nights,
pours, streaks and leaderboards, and the Devvit **scheduler** for the midnight post. The shared
folder holds the pour formula and the seeded customer draw, so the server always names the same
customers the phone shows.
</details>

<img src="docs/readme/divider.svg" width="100%" alt="">

## ⚖️ Honest limits

- **Player and Judge are a showcase switch, not a lock.** Anyone can pick Judge. It changes what the
  interface opens, never a score, a star, a streak or a rank.
- **The mode and the “already seen” decor are remembered per device.** Your name, character, stars
  and streak live on the server and follow you everywhere.
- **The share comment keeps the name you had that night.** Renaming yourself later doesn't rewrite
  old comments.
- **A quiet night has no real crowd.** Under 5 players the crowd line is seeded from the glass line,
  and the game says so instead of showing a fake percentage.
- **No URL shortcuts inside the Reddit app.** They work on the web build and in local development only.
- **The local fake API is generous.** In `dev:local`, every finished level gets 2★; the real server
  scores your presses.
- **Three.js is heavy.** The game bundle is past 500 kB; the feed card stays light and the 3D only
  loads when you open the game.

<img src="docs/readme/divider.svg" width="100%" alt="">

<a name="team"></a>

## 👋 “Who made you?”

<p align="center">
  <img src="docs/readme/team.svg" width="100%" alt="Marwa, @marwa541, P1 Gameplay: the pour formula, the liquid, the twists and the levels. Nassime, @Nassimegha, P2 World and interface: six 3D bars, 180 customers, the island map, every screen. Mohamed, @bbenrachid, P3 Reddit and server: nightly posts, server scoring, streaks, leaderboards, sharing.">
</p>

<p align="center">
  Built for the <b>Reddit Game of the Day Hackathon 2026</b> · Devvit Web · Three.js · Hono · Redis<br>
  <sub>BSD-3-Clause, from the Devvit template, see <a href="LICENSE">LICENSE</a>. Baloo 2 typeface under the OFL.
  Every illustration on this page is hand-written SVG in <a href="docs/readme">docs/readme</a>.</sub>
</p>
