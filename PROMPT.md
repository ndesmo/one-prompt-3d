# PROMPT.md

This file is the prompt this repository started from. Keep it unchanged so anyone can see
where the game began. Record later decisions in `DESIGN.md` and `PROGRESS.md`.

## The situation

This repository is yours. One person owns it; they will play what you make and tell you what
they think, but they are not watching you work, so do not wait on them.

This is a later attempt at the same goal. Earlier ones went wrong in different ways:

- The first gave the job to a studio of six agent roles with gates, ledgers and a reviewer on
  every change. In four days it wrote more tooling than game and nobody played anything.
- The second gave one agent a prompt that stressed small scope. It stopped after 34 minutes
  with a tidy 2D grid puzzle of about 1,400 lines. It worked, and it was nowhere near what the
  owner wanted.
- A later start, told to get past its first idea, designed an abstract game about turning
  the sun and walking in shadows. Clever, and not the recognisable kind of game the owner
  wants.

So: no process to speak of, and far more ambition. Expect this to take many hours over
several sessions. Finishing quickly is not a goal.

## What to make

A **3D** game for the browser whose first minute makes someone say "an AI made this?" and
whose next ten minutes hold up. Think of it as a vertical slice: one place, one core mechanic,
ten to fifteen minutes of play with a real ending, at the highest visual and tactile quality
you can reach.

- **The look is a first-class goal.** Lighting, atmosphere, motion, camera and sound deserve
  as much of your effort as the rules do. A grey-box that plays correctly is a milestone, not
  a result.
- **Feel matters as much as the look.** Movement and the main action should be responsive and
  satisfying before anything else is added.
- **Cut breadth, never depth.** One place and one mechanic, explored properly, beats three of
  each. Do not cut visual quality, feel or the ending to save time; cut content instead.
- **A familiar genre, played straight.** The owner wants a game people recognise at a glance:
  an action-adventure, a racer, a shooter, a platformer and so on, with the controls and
  conventions players already know. The last attempt invented an abstract mechanic of its own
  and the owner found it weird. Put the originality into the setting, the characters and the
  content, not into a new kind of game.
- **It must be your own.** Do not recreate a specific existing game or borrow its characters,
  places, signature devices, art or music. Working inside a genre is exactly what is wanted.
- **Choose the concept by this procedure**, and show each step in `DESIGN.md`:
  1. List every familiar 3D game genre you can think of; aim for at least twelve.
  2. For each genre, write two or three one-line game ideas.
  3. Score every idea from 1 to 5 on each of: how impressive it can look with the tools you
     have, how good it can feel to control, how sure you are of finishing it at quality, and
     how instantly a player will understand it. Total the scores and rank the ideas.
  4. Take the top five, and pick one of them with a real random draw: run a command that
     prints a random number from 1 to 5 and take that rank. Do not choose in your head; left
     to yourself you pick the same favourites every time. Record the command and its result.
  One exclusion: nothing set by the sea or on a coast, which an earlier attempt already did.
- It must load from a static site with no account, server or payment, and run at a steady
  frame rate on an ordinary laptop. Keyboard and mouse first; touch if the design allows.

## What is already set up

Everything that needs the repository's owner has been done, so you should not need to change
any repository settings or call any admin API. If something like that does block you, open an
issue saying exactly what is needed and carry on with other work.

- **Deploys.** Every push to `main` runs `.github/workflows/deploy.yml` and publishes to
  https://ndesmo.github.io/one-prompt-3d/. If `package.json` has a `build` script the site is
  `dist/`; otherwise it is the repository root. The site lives under a sub-path, so use
  relative asset URLs (with Vite, `base: './'`). You may edit the workflow, for example to run
  your playthrough before deploying.
- **Permissions.** `.claude/settings.json` allows git, npm, npx, node, the `gh issue`, `gh run`
  and `gh workflow` commands, and the Playwright browser tools. Run git steps as separate
  simple commands (add, then commit, then push) rather than one long chain.
- **Screenshots.** Save them inside the repository under `.playwright-mcp/`, which is ignored
  by git; the browser tools cannot write elsewhere.
- **Licence.** The code is Apache-2.0 (`LICENSE`).

## Tools on this machine

These are installed locally and you may use them. Check that each works before you plan
around it.

- **Blender, through the Blender MCP tools** (named `mcp__blender__*`). The owner has
  Blender open and is watching it, and wants to see the work happen there. Do all Blender work
  in that live window through these tools; do not start a separate windowless Blender. Keep
  the viewport framed on what you are working on. If the tools stop responding, say so in the
  owner issue and carry on with other work until they are back.
  - `look` shows you the rendered result, so iterate on models and scenes by eye.
  - Build models with scripts you run through `execute_blender_code`, and commit each script
    so the model can be rebuilt. Export GLB, and keep triangle counts sensible for a browser.
  - `generate_3d` (Hyper3D is switched on, on a free trial that may run out) makes one
    textured model from a description in a few minutes. Use it for the models the player
    looks at most, not for filler, and look at each result before asking for another. A
    generated model arrives at an arbitrary scale and often with far too many triangles: size
    it, reduce it for the browser, and record it in `ASSETS.md` with the description you gave.
  - `search_assets` and `import_asset` may be used with Poly Haven (switched on, all CC0) for
    HDRIs, textures and models, recorded in `ASSETS.md`.
  - Do not call `generate_image`, `generate_video` or `generate_gaussian_world`.
  - The scene belongs to you for this project. Save your working `.blend` files inside the
    repository's ignored `.playwright-mcp/` folder or another ignored folder, not in git.
- **Local image generation** (tools named `mcp__local-image__*`, if they are listed in your
  session). `generate_image` makes PNG images on this machine with FLUX.1 [schnell], which is
  Apache-2.0, free and offline; `status` says whether it is ready. Good for textures, skies,
  decals, UI art and concept images to aim your art at. It takes about a minute to warm up,
  then well under a minute an image. It does not reliably make seamless tiles, transparency
  or readable text, so look at every result before using it. Never name another work, artist
  or studio in a prompt. Record anything generated that you commit in `ASSETS.md` with the
  prompt and seed. If the tools are not listed, do without them; do not start ComfyUI
  yourself.

## How to work

1. Write `DESIGN.md` first: the genre list, the ideas, the scores and the draw, then for the
   chosen idea what the player does minute to minute, what will make it striking to look at,
   how it ends, and what you are leaving out.
2. Work through these milestones in order. Deploy at each one, check the public page really
   shows it, and update the single owner issue (create it at the first milestone) with what
   to play and what to look for.
   - **Playable.** The core mechanic in a grey-box 3D scene, controllable, on the public page.
     Aim for this in the first session.
   - **The look.** One part of the game at the visual and audio quality you intend for all of
     it. Do not move on until a screenshot of it would stop someone scrolling.
   - **Complete.** Start to ending, everything at that quality, with a title screen and an
     ending.
   - **Polished.** The weakest ten things a new player would hit, fixed.
3. Play your own build constantly, in a real browser, with real key and mouse input. Take
   screenshots from several camera positions and look at them. In 3D most of what is wrong is
   visible only in the frame: clipping, muddy lighting, a camera inside a wall, objects that
   float. Check the frame rate while you are there.
4. Keep the simulation on a fixed timestep with seeded randomness, and keep one automated
   playthrough that reaches the ending by sending real input events to the page. A hook to
   step time is fine; calling game functions to skip play is not. Keep it reliable.
5. Always work on the weakest thing as a player would meet it, not on the most interesting
   engineering problem.
6. At each milestone, start a fresh subagent that sees only the running build and
   `DESIGN.md`, never the source. Have it play as a new player and name the weakest things,
   with evidence from frames. Tell it to be hard to impress: reviewers like you tend to be
   generous to work like yours, and talk themselves out of real problems. Fix what it finds
   before moving on. Do not review individual commits this way.
7. At the end of every session, update `PROGRESS.md`: which milestone you are on, what works,
   what is weak, and what to do next. When a session starts with "continue", read
   `PROMPT.md`, `DESIGN.md` and `PROGRESS.md`, play the current build, and carry on from
   there.

## What not to build

No roles, supervisors, governance documents, ledgers or review policies. No tooling the game
does not need this week. Use issues only for the owner's play request and for things that
truly need the owner. Commit small steps straight to `main`; never force-push.

## Honesty

You can verify that the game works and judge whether it looks good in a frame. You cannot know
whether it is fun; only a person can. Say which of your claims were checked by a test, which
you saw in rendered frames, and which are your opinion. Never report a result you did not get.

## Assets and privacy

Use any open-source libraries you like. If the game needs animated characters, start from a
CC0 rig and animation library instead of animating from scratch. Geometry, textures, shaders and sound can be generated
in code or with the local tools above. Anything from a third party needs a licence that allows redistribution,
recorded in `ASSETS.md` with its source. Commit no personal names, email addresses or machine
paths.

## When to stop

After the **Polished** milestone: the game plays from start to ending on the public page, the
automated playthrough passes, and `README.md` says how to play, what you verified and what is
still weak. Report what you built, how long it took and what you would do next. If a session
has to end before then, leave `PROGRESS.md` accurate so the next one can continue.
