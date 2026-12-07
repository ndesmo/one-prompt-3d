# The Lantern Run

A third-person snowboard descent of one mountain at dawn, made from the single prompt in
[`PROMPT.md`](PROMPT.md). Play it: **https://ndesmo.github.io/one-prompt-3d/**

On the longest night a flame is lit at the summit of the Hallowhorn. Carry it down in your
lantern, nine kilometres and four legs, and reach the village square before the sunlight does.

## How to play

| Keys | |
|---|---|
| A / D or Left / Right | Carve |
| W / Up | Tuck for speed |
| S / Down | Brake |
| Space | Jump: hold to crouch, release to pop |
| A / D in the air, Shift | Spin, grab |
| M, R | Mute, restart |

- Ride close to the trail lanterns to light them. A streak raises the style multiplier.
- The gold line on the bar at the top is the sunlight coming down the mountain. Stay ahead of it.
- Land pointing the way you are travelling. Trees, rocks and houses knock you down.
- On a touch screen there are four buttons (left, right, brake, jump).

## Run it locally

```
npm install
npm run dev          # http://localhost:5391
npm run build        # static site in dist/
npm run playthrough  # automated run to the ending (needs the dev server running)
```

Look-around shortcuts: `?leg=1..4`, `?z=<metres>`, `?t=<clock seconds>`.

## How it is made

- three.js and Vite; everything is static files.
- The mountain is one seeded analytic height function (`src/course.js`) that the physics, the
  meshing, object placement and the test bot all share. The simulation (`src/sim.js`) runs at a
  fixed 120 Hz with no `Math.random`.
- One game clock drives the whole dawn (`src/atmo.js`): sky, moonlight, the low sun and the
  shadow plane that makes the sunline slide down the valley.
- Models are built by Python scripts in `blender/` and exported as GLB (`public/models/`).
  Sound is synthesised in the browser. Sources and licences are in [`ASSETS.md`](ASSETS.md).
- How the concept was chosen is in [`DESIGN.md`](DESIGN.md); the state of the work is in
  [`PROGRESS.md`](PROGRESS.md).

## What was verified, and how

- **By test:** `npm run playthrough` drives a real browser with real key events from the title
  to the ending card. `node test/sim-smoke.mjs` runs the simulation alone.
- **In rendered frames:** each leg, the title and the ending were looked at in screenshots at
  1280x720; the frame rate there was 60 fps on the development machine's GPU.
- **Opinion only:** that it looks good. Nobody has yet said whether it is fun; the sound has
  not been heard by its author.

## Still weak

See `PROGRESS.md` for the current list.

Licence: Apache-2.0.
