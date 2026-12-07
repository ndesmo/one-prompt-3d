# PROGRESS.md

## Where things stand

Milestone 1 (Playable) is done and live. Milestone 2 (The look) is in progress and most of
it is on the public page: dawn sky and sunline lighting, snow material, far mountains, spruce
and rock models, lantern posts, rigged rider with procedural pose, powder, tracks, HUD, title
card, synthesised audio.

The game: THE LANTERN RUN, a snowboard descent at dawn (see DESIGN.md).

## Tool check (one real call each)

| Tool | Result |
|---|---|
| Blender `execute_blender_code`, `look`, `get_scene_info` | work (Blender 5.3) |
| Blender `search_assets` (Poly Haven) | works |
| Blender `generate_3d` | fails: no generator is switched on. Not used. |
| Local image generation (FLUX schnell) | works (was busy with another session at first) |
| Playwright MCP browser | in use by another session on this machine; I use `tools/shot.mjs` instead |
| GitHub Pages deploy | pushes do not start the workflow; `gh workflow run deploy.yml --ref main` works |

## How to check things quickly

- `npm run dev` serves on port 5391 (5173 was taken by another project).
- `node tools/shot.mjs "<query>" <name> [seconds] [js]` saves `.playwright-mcp/<name>.png`, prints state, fps and console errors, and always closes the browser.
- Query parameters: `leg=1..4`, `z=<metres>`, `t=<clock seconds>`, `v=<start speed>`, `tod=<clock for lighting only>`, `camk=<camera distance factor>`, `camo=<camera orbit, radians>`, `test` (time only advances through `__lr.step`).
- `npm run playthrough` (about 15 s): real key events, start to ending card.
- `node test/sim-smoke.mjs` (under 1 s): simulation only.

## Weak / to do next (in order)

1. Summit start (shrine) and the village ending (chalets, brazier, fire being lit) do not exist yet: the run ends at a bare flat with a results card.
2. Fresh-player review by a subagent has not been run yet for any milestone.
3. Bot time is 6:48; a human will be slower. The dawn pacing (DAWN_SPEED in src/course.js) has not been tuned against a human run.
4. Rider grab pose and tumble are rough and unchecked in frames. Trees near the camera are faceted.
5. Glacier leg needs its own props (ice blocks); village leg needs fences and barns.
6. Touch controls: the buttons exist in the HTML but are not wired.
7. Audio is unheard by me (I can only check that it runs without errors).

## Notes

- Earlier commits of `blender/build_spruce.py` and `build_rocks.py` contained a machine path as a default; it was removed in a later commit but remains in history.
