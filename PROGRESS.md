# PROGRESS.md

## Where things stand

Milestones 1 to 3 (Playable, The look, Complete) are done and live: title, four legs, the
ride into the village, the brazier being lit, the wave of windows and the results card, with
both endings (flame first, or sun first). Milestone 4 (Polished) is reached in the sense the prompt defines (see README, "What was verified").

The game: THE LANTERN RUN, a snowboard descent at dawn (see DESIGN.md).

Fresh-player reviews (a subagent that sees only the running build and DESIGN.md):
- Review 1, after the village and ending existed. Its twelve findings and what was done are
  listed under "Review 1" below.
- Review 2, after those fixes: see "Review 2" below.

## Tool check (one real call each)

| Tool | Result |
|---|---|
| Blender `execute_blender_code`, `look`, `get_scene_info` | work (Blender 5.3) |
| Blender `search_assets` (Poly Haven) | works |
| Blender `generate_3d` | fails: no generator is switched on. Not used. |
| Local image generation (FLUX schnell) | works (was busy with another session at first) |
| Playwright MCP browser | in use by another session on this machine; I use `tools/shot.mjs` instead |
| GitHub Pages deploy | early pushes did not start the workflow and needed `gh workflow run deploy.yml --ref main`; later pushes deploy by themselves |

## How to check things quickly

- `npm run dev` serves on port 5391 (5173 was taken by another project).
- `node tools/shot.mjs "<query>" <name> [seconds] [js]` saves `.playwright-mcp/<name>.png`, prints state, fps and console errors, and always closes the browser.
- Query parameters: `leg=1..4`, `z=<metres>`, `t=<clock seconds>`, `v=<start speed>`, `tod=<clock for lighting only>`, `camk=<camera distance factor>`, `camo=<camera orbit, radians>`, `test` (time only advances through `__lr.step`).
- `npm run playthrough` (about 15 s): real key events, start to ending card.
- `node test/sim-smoke.mjs` (under 1 s): simulation only.

## Review 1: findings and what was done

1. Over-steering left the rider stalled with the camera staring at the snow. Fixed: the camera faces down the route and only leans toward the heading; a slow board swings back downhill; turns die out before the board points back up the route.
2. Unlit lanterns could not be seen, and getting up after a fall aimed at the thing just hit. Fixed: unlit lanterns have a cold glow; the rider gets up facing the lantern line.
3. Trees were black and white shards and the camera went through them. Partly fixed: needles lifted to a blue-green; a tree between camera and rider is not drawn. They are still low-poly up close.
4. Rock texture smeared down steep walls. Partly fixed: steep faces sample the detail textures from the side. Wall shading still shows the 8 m mesh in places.
5. A landing wipe-out did not look like a fall. Checked in frames: the tumble reads; not changed further.
6. The first minute was empty. Fixed: two first-run hints, a kicker at 262 m, flagged wands on every kicker lip, closer camera.
7. Rider read poorly from behind; brake did nothing visible. Fixed: the camera sits off to one side; braking swings the board across the hill.
8. Glitter looked like confetti; the track was a hard line. Fixed: finer, dimmer glints; softer, narrower track.
9. Leg 4 was slow. Fixed: steeper (about 70 km/h untucked).
10. Fire was weak; the late ending was darker than the win. Fixed: flame tongues and sparks; the valley floor stays sunlit after the sunline has passed.
11. HUD hard to read over bright mountains, title key list wrapped, a stray sliver by the rider on the title (the board lying flat on a slope), grab paid too much. Fixed.
12. Rocks are dark blobs at night. Not fixed.

## Review 2: findings and what was done

The reviewer played legs 1 to 3 and most of leg 4 with real keys; it did not reach the village.

1. Trees beside the camera filled the screen with shards. Fixed: a wider no-draw zone round the camera and the line to the rider (seen in frames).
2. Off the side, the rider was pinned against a tree at 16 km/h. Fixed: a soft touch turns the board along the obstacle; out of bounds is 26 m past the edge instead of 46 m.
3. Steep walls smeared. Changed again: all steep ground takes side-projected textures. Better in frames, not perfect.
4. A wipe-out rolled the rider under the snow. Fixed: the tumble turns about the body's middle.
5. Unlit lanterns still faint. Changed: larger, brighter cold halo. Not re-reviewed.
6. Lantern burnt the jacket out. Changed: the light is held 0.55 m out from the body. Not re-reviewed.
7. Magenta sunlit slopes on leg 1. Changed: early sun colour less saturated.
8. Powder as round discs. Changed: softer falloff, smaller maximum size.
9. Glacier and Home Run undersell their themes. Not fixed.
10. Score changes without a visible reason, small score text. Not fixed.

## Weak / to do next (in order)

1. Nobody has played it by hand. Fun, difficulty and pacing are tuned against a bot (6:40, 179 s ahead of dawn) and two scripted reviewers.
2. Audio is unheard by me (I can only check that it runs without errors).
3. The Glacier is a snow gully with blue blocks, not the ice half-pipe DESIGN.md describes; the Home Run has cabins only (no fences, barns, people).
4. Trees and rocks are low-poly close to the camera; valley walls show mesh-sized shading steps.
5. Trick and score feedback is thin (a toast, small score text).
6. Touch controls are wired but were never tried on a phone.
7. The fixes for review 2 were checked by me in frames, not by a third fresh reviewer.

## Notes

- Earlier commits of `blender/build_spruce.py` and `build_rocks.py` contained a machine path as a default; it was removed in a later commit but remains in history.
