# DESIGN.md

How the concept was chosen, and what the game is. Later decisions are appended at the bottom.

## 1. Genres

Twenty familiar 3D genres:

1. Arcade circuit racer
2. Rally / off-road driving
3. Third-person action-adventure
4. First-person shooter
5. 3D platformer
6. Flight / aerial combat
7. Space shooter
8. Rail shooter
9. Stealth
10. Survival horror
11. Vehicle combat (tanks, mechs)
12. Downhill sports (snowboard, skate, luge)
13. Endless runner
14. Top-down / twin-stick shooter
15. Tower defence
16. First-person exploration puzzle
17. Marble / ball roller
18. Hack and slash
19. Kart racer
20. (Mech combat is folded into 11.)

## 2 and 3. Ideas and scores

Each idea is scored 1 to 5 on: **Look** (how impressive it can look with three.js, Blender,
generated models and textures), **Feel** (how good it can feel to control), **Finish** (how
sure I am of finishing it at quality; animated humanoid characters cost a lot here), and
**Clear** (how instantly a player understands it).

Tie-break rule, fixed before scoring: higher Finish, then higher Look, then earlier in this
list.

| #  | Genre | Idea | Look | Feel | Finish | Clear | Total |
|----|-------|------|------|------|--------|-------|-------|
| 1a | Circuit racer | Night street race down the terraces of a rain-soaked mountain city | 5 | 4 | 3 | 5 | 17 |
| 1b | Circuit racer | Hover racing through a desert canyon with a working foundry built into it | 5 | 4 | 4 | 5 | **18** |
| 1c | Circuit racer | Vintage roadsters on an alpine pass at sunset | 4 | 4 | 3 | 5 | 16 |
| 2a | Rally | A rally stage through an autumn forest at golden hour, against a ghost | 4 | 4 | 3 | 5 | 16 |
| 2b | Rally | Dune-buggy raid through desert ruins at dusk | 4 | 5 | 4 | 5 | **18** |
| 3a | Action-adventure | A lantern-bearer climbs a ruined mountain monastery, fighting stone sentinels | 4 | 3 | 2 | 4 | 13 |
| 3b | Action-adventure | A fox courier crosses a walled garden city delivering a message | 3 | 3 | 2 | 4 | 12 |
| 4a | FPS | Clear an orbital greenhouse of gardening drones gone wrong | 4 | 4 | 4 | 5 | 17 |
| 4b | FPS | Hold a desert radio station against waves of scrap robots | 4 | 4 | 4 | 5 | 17 |
| 4c | FPS | Arena fight inside a steel mill | 4 | 4 | 4 | 4 | 16 |
| 5a | Platformer | A small robot climbs the inside of a giant clock tower | 4 | 4 | 3 | 5 | 16 |
| 5b | Platformer | A frog hops up through an overgrown glasshouse | 4 | 3 | 2 | 5 | 14 |
| 6a | Flight | Biplane mail run through canyon gates in a storm | 4 | 4 | 4 | 4 | 16 |
| 6b | Flight | A glider threading rings between floating rock islands | 5 | 4 | 4 | 4 | 17 |
| 6c | Flight | Crop-duster against airship raiders over a patchwork valley | 5 | 4 | 3 | 5 | 17 |
| 7a | Space shooter | A fighter defends a mining convoy in the rings of a gas giant | 5 | 4 | 4 | 5 | **18** |
| 7b | Space shooter | Fly a fighter through the inside of a derelict city-ship to its reactor | 5 | 4 | 4 | 5 | **18** |
| 8a | Rail shooter | Mine cart through a crystal cave, shooting what hangs from the roof | 4 | 3 | 4 | 4 | 15 |
| 8b | Rail shooter | Riding a great bird down a canyon, on rails | 4 | 3 | 3 | 4 | 14 |
| 9a | Stealth | A night heist in a museum of automata | 3 | 3 | 2 | 4 | 12 |
| 9b | Stealth | A cat burglar across tiled rooftops | 3 | 3 | 2 | 4 | 12 |
| 10a | Horror | A torch-lit walk through an abandoned observatory | 4 | 3 | 3 | 4 | 14 |
| 10b | Horror | A snowed-in research station with the power failing | 4 | 3 | 3 | 4 | 14 |
| 11a | Vehicle combat | A hover tank fights up a canyon fortress to a boss | 4 | 4 | 4 | 5 | 17 |
| 11b | Vehicle combat | A walking machine defends a frozen dam | 4 | 3 | 3 | 4 | 14 |
| 12a | Downhill | One long snowboard run down a mountain at dawn | 5 | 4 | 3 | 5 | 17 |
| 12b | Downhill | Longboard down a switchback mountain road | 4 | 4 | 3 | 5 | 16 |
| 12c | Downhill | Luge through an ice canyon | 4 | 4 | 4 | 4 | 16 |
| 13a | Runner | A courier sprinting along the roofs of a moving train | 3 | 3 | 3 | 5 | 14 |
| 13b | Runner | A delivery drone weaving down a market street | 3 | 3 | 4 | 4 | 14 |
| 14a | Twin-stick | Clearing an overrun glasshouse room by room | 3 | 4 | 4 | 5 | 16 |
| 14b | Twin-stick | A clockwork knight in a hedge maze | 3 | 3 | 3 | 4 | 13 |
| 15a | Tower defence | Ballistas holding a mountain pass | 3 | 2 | 4 | 4 | 13 |
| 15b | Tower defence | Turrets defending a rail yard | 3 | 2 | 4 | 4 | 13 |
| 16a | FP puzzle | Mirrors and light beams in a desert temple | 4 | 3 | 4 | 3 | 14 |
| 16b | FP puzzle | Restarting a clockwork observatory | 4 | 3 | 3 | 3 | 13 |
| 17a | Marble | A glass marble rolling through a giant brass orrery | 5 | 4 | 4 | 4 | 17 |
| 17b | Marble | A ball through a rooftop garden of chutes and bumpers | 4 | 4 | 4 | 4 | 16 |
| 18a | Hack and slash | A swordsman holding a bamboo grove against waves | 4 | 3 | 2 | 5 | 14 |
| 18b | Hack and slash | A robot gladiator in an arena | 3 | 3 | 2 | 5 | 13 |
| 19a | Kart | Toy cars around a kitchen-table track | 4 | 4 | 3 | 5 | 16 |
| 19b | Kart | Snail-shell karts through a vegetable patch | 4 | 4 | 3 | 5 | 16 |

### Ranking (top of the table)

Four ideas total 18. All have Finish 4, so Look decides, then list order. The fifth place is
taken from the 17s by the same rule (Finish 4 and Look 5: 6b and 17a; 6b is earlier).

| Rank | Idea | Total |
|------|------|-------|
| 1 | 1b Hover racing through a canyon foundry | 18 |
| 2 | 7a Fighter defends a mining convoy in a gas giant's rings | 18 |
| 3 | 7b Fighter flies through a derelict city-ship to its reactor | 18 |
| 4 | 2b Dune-buggy raid through desert ruins | 18 |
| 5 | 6b Glider between floating rock islands | 17 |

## 4. The draw

Command:

```
node -e "console.log(require('crypto').randomInt(1, 6))"
```

Result: `1`

So the game is **1b: hover racing through a canyon foundry**.

## The game: CINDER CIRCUIT

An anti-gravity racing game, played the way racing games are played: accelerate, steer,
drift, boost, finish first. The originality goes into the place.

### The place

A deep red-rock desert canyon. A foundry the size of a town has been built into it over
generations: crucible towers, gantries, pipe runs, chimney stacks, a casting hall cut into the
cliff, and channels of molten metal running along the canyon floor. The track is the old
slag-haulers' road, a ribbon of dark steel plate bolted to the canyon walls and slung through
the works. Once a year, on the evening of the big pour, the haulers race their skiffs on it.
That race is the Cinder Cup, and the game is that one evening.

### What the player does, minute to minute

One circuit, about 4 km, 50 to 60 seconds a lap. Three events on it as the light goes:

1. **Sighting laps (golden hour).** Alone on the track, two laps. Prompts teach throttle,
   drift and boost. Beat a generous qualifying time to go through.
2. **The Heat (dusk).** Three laps against five rival skiffs. Finish in the top three.
3. **The Pour (night).** Three laps against the same five, quicker now. The foundry is
   pouring: the channels are full and bright, the crucibles tip as you pass, sparks cross the
   track. Finishing ends the game; first place is the champion's ending.

Then the **ending**: the skiff coasts a slow lap of honour under a fall of sparks while the
result, the lap times and the credits come up.

A failed event restarts quickly from its own grid. Total play: ten to fifteen minutes.

### Controls (the genre's usual)

- `W` / `Up`: accelerate. `S` / `Down`: brake.
- `A` `D` / `Left` `Right`: steer.
- `Space`: airbrake. Hold it in a corner to drift; let go of a long drift for a kick of speed.
- `Shift`: boost, spending the heat gauge. Heat comes from drifting, from slipstreaming a
  rival and from the bright strips on the track.
- `R`: restart the event. `Esc` / `P`: pause. `M`: mute.

### The one mechanic, explored

Speed and how you carry it. The skiff floats, so it slides: the drift is the skill, and the
track is built from corners that ask for it in different ways (a fast sweeper, a tightening
hairpin round a crucible tower, an S through the pipe runs, a jump over the main channel, a
flat-out run through the casting hall). Walls do not kill; they cost speed, throw sparks and
shake the camera. No weapons, no pickups beyond boost strips.

### What will make it striking

- The contrast the place gives for free: cold blue dusk on red rock against orange-white
  molten metal, with bloom on everything that glows.
- Speed made visible: low chase camera, field of view opening with speed, streaks, heat
  haze, sparks, camera shake on impacts, the skiff banking and bobbing on its cushion.
- Scale: crucible towers and gantries far larger than the skiff, passing close.
- The evening moving on: the same lap looks different each event, and the night pour is the
  showpiece.
- Sound made in code: an engine whose pitch and grit follow speed and load, wind, scrape and
  spark, boost roar, and a driving synthesised score that gains layers event by event.

### How it ends

The Pour's finish line, then the lap of honour and the result. There is a real last screen
with the player's times and place, and the option to race again.

### Left out on purpose

Weapons, more tracks, ship choice, upgrades, pilots on foot, multiplayer, a career. One
track, one skiff, one evening.

### Technical shape

- Vite and three.js, static build, relative URLs.
- Simulation on a fixed 120 Hz step, seeded randomness, rendering interpolated on top.
- The track is one closed spline; the road, walls and all placement of scenery are generated
  from it, and the physics queries the same samples.
- Scenery kit and the skiffs are built in Blender (scripts in `blender/`) and exported as
  GLB. Rock and metal textures from Poly Haven (CC0) or generated locally.
- One automated playthrough drives the game from title to ending with real key events.
