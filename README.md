# The Night Market Twins
[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/onlyoyrao999/makefun-spot-difference/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/onlyoyrao999/makefun-spot-difference/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

A spot-the-difference game set in a lantern-lit night market. Two pictures of the
same lane sit side by side — the **Original** and **the Twin** — but seven details
have quietly changed: a crescent moon, a teal lantern, a missing market cat, a
teapot sign turned into a wine bottle… Find them all before the stalls close.

Every pixel is painted procedurally on a canvas (sky, stars, bunting, stalls,
jars, steam, cobbles and the cat) and every sound is synthesized with WebAudio.
No assets, no network: it plays fully offline.

## How to play

- **Click / tap** a difference in *either* picture to mark it — a green ring and
  check appear on both panels, and the big counter up top drops.
- **3 rounds** (Lantern Lane, Teahouse Rain, Festival Dawn), 7 differences each,
  3 minutes per round. Different palettes, different hidden details.
- **Combos** pay bonus points; a wrong click costs 5 seconds and breaks the streak.
- **Hints:** only 3 for the whole game — a lantern glow pulses around one hidden
  difference (−40 points).
- **Keyboard:** arrow keys move the dashed ring (it hops between panels),
  **Enter/Space** marks, **H** hint, **P/Esc** pause, **M** mute, **R** restart.
- Best score is kept in `localStorage`.

Screenshot staging: `game/index.html?shot=start|play|win&seed=1` (plus `&level=1`).

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or simply open game/index.html in a desktop browser
```

Hand-in build (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/index.html`, `game/src/main.js` — the whole game (one ES module)
- `main.ts`, `vendor/makefun-game.ts` — dossier hand-in (vendor copied unchanged from the kit)
- `serve.ts` — tiny local static server · `screenshots/` — 4 renders · `shots.json`

Built for the make.fun bounty *Make the best spot the difference game*. MIT licensed.
