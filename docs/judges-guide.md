# Aguamesa: guide for judges and testers

Aguamesa is a daily pouring game in a Reddit post. **Hold to pour, release on the line.** Every night at midnight (UTC) a new post opens a new night: five strange customers, five tricky glasses, the same for every player, and one try.

The video shows the game. Playing it shows the feel: the pour, the last drops after you let go, and the customer's reaction. The game is built so a judge can see everything in about two minutes without being stuck after their one real try.

## The 2-minute path (on a phone, in the Reddit app)

1. **Open the nightly post.** In the feed, its card already shows tonight: the night number and place, the week's special, the drink of the day and your streak. The first time, a 4-card **How it works** tour opens by itself. It can be reopened from the home screen at any time.
2. **Tap "Try a practice pour"** on the last card. An animated hand shows the gesture on the first glass. This is Free Play: it doesn't use your one real try.
3. **Play Tonight's Shift** from the home screen. That is the real game: 5 glasses, scored by the server, your 🔥 streak and the leaderboard. When the night ends you see:
   - your total;
   - the crowd line ("Beat 82% of players");
   - **Share in the comments**, which posts your result under the post in one tap.
4. **Free Play → the island map.** Tap any of the six places (Café, Beach Bar, Mountain Chalet, Funfair, Pirate Ship, Haunted Castle) and **Enter**. Each place has:
   - its own decor and 30 regulars (‹ › to meet them, 😄 😐 💦 to see their reactions);
   - **Bar level 1–5**: tap the numbers to see how this bar grows as a player levels up (flowers, mirror and photos, a pet, neon);
   - **Hide panel** to see the whole room;
   - **Free Play here** and **Levels here** (10 levels per place, 1–3 stars).

You are never locked out: after Tonight's Shift, Free Play and Levels stay open everywhere.

Pick **Judge** on the first page to open every place, level and special night.

Not the weekend? Tap Special Nights on the home screen to try Lights Out Friday, Rush Hour Saturday and Boss Cocktail Sunday.

## What each part shows

| Judging criterion | Where to look |
|---|---|
| **Delightful UX** | The pour itself (last drops after release), customer reactions, the twists (spinning glass, tilting deck, steam, hidden line, layered cocktails), the tutorial hand. |
| **Polish** | Six hand-built 3D bars, 180 animated customers, the bar that grows with your level, phone-first framing. |
| **Reddit-y** | One shared night per day for the whole subreddit, the crowd line, "beat X%", 1-tap share comment, server flair, drink of the day chosen in the comments (`!drink your idea`), shown on the splash, the home screen and every chalkboard. |
| **Daily content** | A new post every midnight by the scheduler; the week has specials: Friday blind (lines hide), Saturday rush (7 glasses), Sunday boss (3-layer cocktail). 🔥 streak with freezes and 3/7/14/30 milestones. |

## Is the video enough?

No. The video should make the judges want to open the post. It can't show how the pour feels. Recommended order on the submission page:

1. **The video** (60–90 s), cut in this order:
   - a perfect pour (100) and a happy customer;
   - a funny twist, then a spill;
   - the crowd line and the share comment;
   - the island with the six places;
   - the bar growing from level 1 to 5 (use Visit → Bar level).
2. **A link to the public post** with one line: *"Open it on your phone. The tour shows the rest in 30 seconds."*
3. **Five phone screenshots:**
   - a pour;
   - the result with the share comment;
   - the island map;
   - two bars at level 5.

## For the team: links that skip the menus (web and local dev only)

Inside the Reddit app the post can't take URL parameters, so judges use the tour and the map. On the web build or `npm run dev:local`:

- `game.html?visit=castle`: straight into a place (cafe, beach, chalet, fair, pirate, castle).
- `game.html?tutorial=1`: force the tutorial hand.
- The **"How it works"** tour comes back by clearing site data, or from the home screen button.
