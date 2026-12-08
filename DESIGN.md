# DESIGN.md

How the concept was chosen, and what the chosen game is. Later decisions are appended at the
bottom under "Decisions".

## 1. Choosing the concept

### Tools I scored against

Checked with one real call each before scoring (details in `PROGRESS.md`):

- Blender through the MCP tools: works (scripted modelling, `look`).
- Poly Haven search: works (CC0 HDRIs, textures, realistic models).
- `generate_3d`: **does not work** (no generator is switched on), so every model is scripted
  or from Poly Haven. This lowers "look" and "finish" for anything that needs many animated
  characters, and favours vehicles, boards, landscapes and hard-surface things.
- Local image generation: installed, busy with another session at the first call; retried later.

### Genres and ideas, scored

Scores are 1-5 for **L**ook (how impressive with these tools), **F**eel (how good to
control), **S**ure (confidence of finishing at quality) and **U**nderstood (how instantly a
player gets it). Nothing by the sea or on a coast. I also left out hover racing, the subject
of the attempt that was reset.

| # | Genre | Idea | L | F | S | U | Total |
|---|-------|------|---|---|---|---|-------|
| 1 | Arcade racer | Night street race through a rain-soaked neon mountain town, against ghost rivals | 5 | 4 | 3 | 5 | 17 |
| 2 | Arcade racer | Vintage grand-prix cars on an alpine pass at golden hour | 4 | 4 | 3 | 5 | 16 |
| 3 | Rally | Point-to-point rally stage through a desert canyon at sunset, dust plumes behind | 5 | 4 | 4 | 5 | 18 |
| 4 | Rally | Snow rally through a pine forest at night by headlight | 5 | 4 | 4 | 5 | 18 |
| 5 | Arcade flight | Bush-plane mail courier threading mountain valleys to short airstrips | 4 | 3 | 3 | 4 | 14 |
| 6 | Arcade flight | Jet run through rings down a red-rock gorge | 4 | 4 | 4 | 5 | 17 |
| 7 | Arcade flight | Biplane flying into a thunderstorm to relight beacons | 5 | 4 | 3 | 4 | 16 |
| 8 | Space shooter | Asteroid-belt dogfighter defending a mining station from raiders | 5 | 4 | 4 | 5 | 18 |
| 9 | Space shooter | Attack run along the hull of a colossal derelict freighter | 4 | 4 | 3 | 4 | 15 |
| 10 | On-rails shooter | Gunship run through an archipelago of floating sky islands | 4 | 4 | 4 | 4 | 16 |
| 11 | On-rails shooter | Mine-cart shooter through a crystal cavern | 4 | 3 | 4 | 4 | 15 |
| 12 | First-person shooter | Wave defence against foundry robots in a steelworks | 4 | 4 | 3 | 5 | 16 |
| 13 | First-person shooter | Shooting gallery in a haunted fairground | 4 | 3 | 4 | 5 | 16 |
| 14 | Action-adventure | A wanderer with a sword clears a ruined mountain shrine of stone guardians | 3 | 3 | 2 | 5 | 13 |
| 15 | Action-adventure | A lantern-bearer explores a cavern temple and its puzzles | 3 | 3 | 2 | 4 | 12 |
| 16 | 3D platformer | A small robot climbs the inside of a giant clock tower | 4 | 4 | 3 | 5 | 16 |
| 17 | 3D platformer | A fox cub hops floating autumn islands collecting lanterns | 3 | 3 | 2 | 5 | 13 |
| 18 | Stealth | Night heist in a museum, dodging guards' sight cones | 3 | 3 | 3 | 4 | 13 |
| 19 | Stealth | A cat sneaks across a rooftop market | 3 | 3 | 2 | 4 | 12 |
| 20 | Survival horror | Torch-only exploration of an abandoned observatory | 4 | 3 | 3 | 4 | 14 |
| 21 | Survival horror | A snowbound research station with something outside | 4 | 3 | 3 | 4 | 14 |
| 22 | Vehicular combat | Armoured buggies in a salt-flat arena | 4 | 4 | 3 | 4 | 15 |
| 23 | Vehicular combat | Convoy escort chase along a desert highway | 4 | 4 | 3 | 4 | 15 |
| 24 | Snow sports | Snowboard descent of one mountain, summit to village, at dawn | 5 | 4 | 4 | 5 | 18 |
| 25 | Snow sports | Ski slalom time trial | 4 | 4 | 4 | 5 | 17 |
| 26 | Snow sports | Luge down an ice chute | 4 | 3 | 4 | 4 | 15 |
| 27 | Endless runner | Courier sprinting over the rooftops of a monsoon city | 3 | 3 | 3 | 5 | 14 |
| 28 | Endless runner | Runaway mine cart, lean and jump | 3 | 3 | 4 | 5 | 15 |
| 29 | Tower defence | Hold a mountain pass with clockwork turrets | 3 | 3 | 4 | 4 | 14 |
| 30 | Tower defence | Garden defence against insects | 3 | 2 | 4 | 4 | 13 |
| 31 | Twin-stick shooter | Maintenance drone clears an overrun greenhouse dome | 4 | 4 | 4 | 4 | 16 |
| 32 | Twin-stick shooter | Tank in a neon arena | 3 | 4 | 4 | 4 | 15 |
| 33 | Kart racer | Toy karts round a workshop table | 4 | 4 | 3 | 5 | 16 |
| 34 | Kart racer | Item karts in a sweet-shop canyon | 3 | 4 | 2 | 5 | 14 |
| 35 | Mech combat | A walker defends a dam | 4 | 3 | 2 | 4 | 13 |
| 36 | Mech combat | Mech duel in a quarry in a thunderstorm | 4 | 3 | 3 | 4 | 14 |
| 37 | Exploration | Climb a mountain on foot to light a beacon | 4 | 2 | 4 | 3 | 13 |
| 38 | Exploration | Photography safari in a canyon | 4 | 3 | 3 | 4 | 14 |
| 39 | Golf | Minigolf through an overgrown clockwork garden | 4 | 4 | 4 | 5 | 17 |
| 40 | Golf | Desert golf | 3 | 3 | 4 | 5 | 15 |
| 41 | Marble roller | A glass marble through a brass orrery | 5 | 4 | 4 | 4 | 17 |
| 42 | Marble roller | A marble on wooden mountain tracks | 4 | 4 | 4 | 4 | 16 |
| 43 | Tank combat | Tank skirmish through a snowy village | 4 | 4 | 3 | 5 | 16 |
| 44 | Tank combat | Tank duel in a scrapyard | 3 | 4 | 3 | 5 | 15 |
| 45 | Dungeon crawler | Torch-lit crypt hack and slash | 3 | 3 | 2 | 5 | 13 |
| 46 | Dungeon crawler | Top-down knight against skeleton waves | 3 | 3 | 2 | 5 | 13 |
| 47 | Bike | Downhill mountain bike trail through a redwood forest | 5 | 4 | 3 | 5 | 17 |
| 48 | Bike | Motorbike weaving through night motorway traffic | 4 | 4 | 4 | 5 | 17 |

### Ranking and the top five

Four ideas score 18; seven score 17. Ties are broken by Look + Feel, then Sure, then table
order. Among the 17s, ideas 1, 41 and 47 have Look + Feel of 9; of those only 41 has Sure 4.

| Rank | Idea | Total |
|------|------|-------|
| 1 | 3. Desert canyon rally stage at sunset | 18 |
| 2 | 4. Snow rally through a pine forest at night | 18 |
| 3 | 8. Asteroid-belt dogfighter | 18 |
| 4 | 24. Snowboard descent of one mountain at dawn | 18 |
| 5 | 41. Glass marble through a brass orrery | 17 |

### The draw

Command: `node -e "console.log(require('crypto').randomInt(1,6))"` (upper bound exclusive, so
1 to 5). Result: **4**.

The game is rank 4: **a snowboard descent of one mountain, summit to village, at dawn.**

## 2. The game: THE LANTERN RUN

On the longest night of the year a flame is lit at the shrine on the summit of the Hallowhorn.
One rider carries it down in a lantern to light the fire in the village square. Tradition says
the flame must arrive before the sun does.

It is a third-person snowboarding game played straight: you ride down, you carve, you jump,
you land tricks, you try not to hit trees.

### What the player does, minute to minute

- **Steer** with A/D or the arrow keys. The board carves: it grips on its edge and throws
  snow, and tighter turns scrub speed.
- **Tuck** with W / Up for speed (less steering). **Brake** with S / Down.
- **Jump** with Space: hold to crouch, release to pop. Lips, cornices, logs and roofs send
  you further.
- **In the air**, A/D spins and Shift holds a grab. Land pointing along your travel and it
  counts; land sideways and you tumble and lose time.
- **Trail lanterns** stand along the route. Riding near one lights it from your flame; they
  show the line, and a streak of them builds the style multiplier.
- **The dawn is the clock.** Sunlight starts on the summit and creeps down the mountain
  behind you. A bar on the HUD shows you against the sunline. Arriving first is the win;
  arriving late still ends the story, with a different last line and a reason to go again.

One run is about nine minutes of riding over roughly nine kilometres and two thousand metres
of descent, in four legs that all use the same mechanic and differ in terrain and light:

1. **The Crown** - blue hour and stars. An open summit ridge and a wide bowl: room to learn
   the carve. Cornice drops.
2. **The Glacier** - alpenglow on the peaks. A natural half-pipe gully in blue ice, rollers,
   gap jumps.
3. **The Pinewood** - first light through the trunks. Tight tree lines, log jumps, a choice
   between the open line and the fast line.
4. **The Home Run** - gold. Meadow fences, a barn roof you can ride, the lantern-lit lane and
   the square.

Checkpoints at the start of each leg (a wipe-out never sends you further back than where you
fell; only leaving the mountain puts you back on the line).

### What will make it striking

- **The light.** The whole run is one continuous dawn: stars and a moonlit blue slope at the
  top, pink peaks, then a hard gold sunline sliding down the far valley wall, and long
  low-sun tree shadows across the snow at the bottom. The time of day is the game clock.
- **The lantern.** A warm point of light on the rider's back, pooling orange on blue snow,
  and behind you a thread of lit trail lanterns.
- **The snow.** The ground is on screen all the time, so it gets a custom material:
  glitter that moves with the view, soft blue shadowing, wind-drift detail, carved tracks
  left behind the board, and powder spray thrown from the edge on every turn.
- **The rider and board.** Modelled and rigged in Blender, posed procedurally (crouch, lean,
  counter-rotation, arms out for balance, grabs), with cloth-like secondary motion on the
  scarf and the swinging lantern.
- **Speed.** A chase camera that drops and widens as you go faster, wind and edge sound
  synthesised in the browser and tied to speed and carve.

### How it ends

You ride the lane into the square and the board slides to a stop at the great brazier. The
rider tips the flame in, the fire catches, the village lanterns light outwards from the
square, and the sun clears the ridge (if you beat it) or is already on the roofs (if you did
not). A results card shows time against the dawn, lanterns lit, best trick and style score,
with a medal, then offers another run.

### What I am leaving out

- Other mountains, other riders, races against opponents, multiplayer.
- A trick system beyond spins, one grab and clean/sketchy landings. No rails-as-a-system, no
  combos menu, no unlocks, no shop, no board customisation.
- A free-roam mountain. The run is one wide route with choices inside it.
- Story beyond a title card, a few lines at the checkpoints and the ending.
- Animals and villagers as animated characters (the village is lit and decorated, the
  people are indoors until the fire is lit; if time allows, simple figures at the square).

### Technical shape

- Vite + three.js, static build, relative URLs. No server.
- The mountain is an analytic, seeded height function (route centreline, long profile,
  cross-section, features), meshed in chunks around the rider. The same function drives
  physics, object placement and the test bot, so they cannot disagree.
- Fixed 120 Hz simulation step, seeded RNG, render interpolation.
- Test hooks: `?leg=3`, `?z=5200`, `?t=420` (clock), `?cam=...`, `?fast` and
  `window.__lr` for stepping time. One Playwright playthrough drives real key events to the
  ending.

## Decisions

(appended as the work goes on)

- **The dawn cannot be lost by standing still for long.** The sunline moves at 16.4 m/s from
  30 s after the start; the test bot finishes about three minutes ahead of it. Reaching the
  village late is still an ending (the fire is lit all the same), not a fail screen.
- **Lanterns light when you pass within 11 m**, not on touch: at 70 km/h a tighter gate read
  as unfair in play.
- **The camera follows the route, not the board.** After the first review, where over-steering
  left the camera staring at the slope, the chase camera faces down the valley and only leans
  toward the heading. It sits off to one side so the rider's front and the lantern are seen.
- **You cannot ride back up the mountain.** Turns fade out as the board comes square across
  the route, and a nearly stopped board swings back downhill by itself.
- **Kickers are marked with flagged wands and a dyed lip.** A snow ramp on a snow slope at
  night could not be seen in time otherwise.
- **Trees between the camera and the rider are not drawn.** Chosen over a camera that dodges,
  which made the view jump about in the Pinewood.
- **`generate_3d` was not available** (no generator switched on), so every model is built by
  a script in `blender/`. Two Poly Haven CC0 textures are used (see ASSETS.md).
- **Left out after all:** rails, people in the village, a second trick button, music beyond
  the pad and bells.
