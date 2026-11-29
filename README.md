[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/SUNRAKU0/flipstone/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/SUNRAKU0/flipstone/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Flipstone

Flipstone is a small voxel sandbox floating in a violet sky: a green lowland below, and far above it the same island turned upside down, roots and all. You mine it, build on it and explore it — and whenever you like, you can make gravity change its mind and fall upward onto the underside of the sky island, where the ceiling becomes your floor.

The twist is that both islands are inhabitable at once. Dig a shaft through the lowland and you can see the far sky through it; stand on the sky island's ceiling and the lowland hangs below your boots. Flip pads scattered on both surfaces do the same trick without the keypress, and so do three pink **flip rings** hanging in the open sky between the islands — fly or fall through a hoop and gravity turns over mid-air.

## The goal

Gather all **12 sunstones** — six dusted across the lowland, six hanging beneath the sky island. You have **3 lives**: falling off either island into open sky costs one. Mine, place, and flip your way to all twelve to reach the win screen, which records your time and the fastest daylight this browser has seen.

Three bonus **moonshards** are hidden where ordinary gravity cannot carry you: one high over the lowland, one under the sky island, and one inside a hollow dug into its underside. They are counted in the HUD and on the win card, and none of them is needed to win — they are there for the players who turn the sky over properly.

## Run it

Requires Node 22 or newer. No install, no build step, no network requests.

```sh
node serve.ts
```

Then open [http://localhost:8080](http://localhost:8080) in a desktop browser.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk |
| Mouse | Look (click to capture the pointer) |
| `Space` | Jump |
| Left click | Mine the aimed block |
| Right click | Place the selected block |
| `1`–`6` | Choose a block (Verdant Sod, Hush Slate, Cinderbrick, Prismglass, Voidwood, Chalkrock) |
| `G` / `F` | Flip gravity (also happens on a flip pad or through a flip ring) |
| `H` | Open the help card with every control (pauses the run; `H` or `Esc` closes it) |
| `R` | Restart the run |
| Mouse wheel | Cycle the hotbar |

## About the entry

- `game/` — the playable game: `index.html` and ES modules, with three.js vendored under `game/vendor/`.
- `screenshots/` — four unedited renders of the game; the first is the cover.
- `shots.json` — the `?shot=` scene and seed each screenshot came from.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` into the output directory and writes `dossier.json` there.
- `serve.ts` — a tiny static server for local play.

Built for [make.fun](https://make.fun) — the Make Minecraft (with a twist!) bounty.

Referral code: **h4qpnq0g**
