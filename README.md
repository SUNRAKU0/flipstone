[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/SUNRAKU0/flipstone/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/SUNRAKU0/flipstone/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Flipstone

A small voxel sandbox that hangs in the sky. A green lowland floats in the blue, and far above it
the same island hangs upside down. You can mine it, build on it, and — this is the twist — **turn
gravity over**. Press `G` and you fall *up* onto the sky island's underside, where its ceiling becomes
your floor and every block you place hangs downward. Flip pads set into both islands do the same when
you walk over them.

Collect all **12 sunstones** — six on the lowland, six under the sky island — to reach daylight.
The void below and the void above each cost a life; three falls end the run, and `R` starts fresh.
The world is built from six carryable blocks (Verdant Sod, Hush Slate, Cinderbrick, Prismglass,
Voidwood, Chalkrock), everything is hand-painted pixel art generated in code, and all sound is
synthesised with the Web Audio API — no assets, no network requests.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. It is plain static files (ES modules plus a
vendored three.js), so any static file server for `game/` works too.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk (steps over one-block lips) |
| Mouse | Look (click the canvas to lock the pointer) |
| `Space` | Jump, away from whatever surface you stand on |
| Left click | Mine the block under the crosshair |
| Right click | Place the selected block |
| `1`–`6` / wheel | Choose a block |
| `G` or `F` | Flip gravity |
| `R` | Restart the run |

## Links

- Built for the [make.fun Make Minecraft (with a twist!) bounty](https://make.fun).
- Referral code: **h4qpnq0g**

Screenshots live in `screenshots/` (the first is the cover) and `shots.json` records the scene each
one was taken from; `node main.ts` with `MAKEFUN_OUTPUT_DIR=out` builds `out/dossier.json`.
