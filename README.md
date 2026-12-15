# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/saiyanmuse996/mountain-calls-roguelike-20261215/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/saiyanmuse996/mountain-calls-roguelike-20261215/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

One @ adventurer crosses a seeded mountain pass of nine connected regions,
one keyboard turn at a time. Each seed sets exactly one quest — recover the
relic, break the curse, or drive out the beast — and a true clue points the
way. The gear you find gates the danger: rope for the river, lantern for the
dark tunnel, crampons for black ice, wind cloak, ice axe, salt bell.
Finish the quest and the pass changes behind you — avalanche, rising river,
night, storm — and you still have to come back down. Death ends the run.

Ordinary encounters are the game: whenever a beast is beside you, four
priced tactics are on screen with honest odds (strike/cleave, shove it onto
bad ground, a gear special or a thrown stone, brace and step), and terrain
plus gear decide which one is right. Wolves pack, rams charge, crows steal
food, wraiths shrug off plain steel.

## How to play

- Move: arrow keys, WASD, or vi-keys. Bumping a beast strikes it.
- `1`–`4`: pick a tactic when a beast is adjacent (or click the card).
- `F` throw a stone, `E` eat, `P` potion, `.` wait, `H` help,
  `R` retry the seed, `N` new seed, `M` mute.
- Add `?seed=42` to the URL for a specific pass; the seed sets the quest.

Art is original ASCII drawn by the game's own code; no external assets,
no network, no build step. Sound is synthesized with WebAudio.

## Run it

Serve the `game/` folder with any static file server and open
`game/index.html` in a desktop browser, for example:

```
npx serve game
```

`main.ts` at the repository root is the make.fun hand-in program: it copies
`game/` and `screenshots/` to the output directory and writes
`dossier.json`. Try it locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Layout

- `game/src/world.js` — the nine regions, ridges, hazard gates, and how
  the pass changes on the way back.
- `game/src/gear.js` — gear that opens the way, and the three quests.
- `game/src/combat.js` — beasts, their habits, and the four priced
  tactical choices in an ordinary encounter.
- `game/src/render.js` — ASCII canvas, the seed/region/quest/clue/gear
  panel, the 9-region map, encounter cards, title/help/end screens.
- `game/src/main.js` — run state, keyboard turns, pickups, quest and
  return logic, screenshot staging.
- `game/src/rng.js` — the seeded RNG one seed builds everything from.

MIT licensed; see `LICENSE`.
