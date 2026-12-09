# Caves and triangles: what was measured and changed (Dec 2026)

How the caves load, how moving through them feels, and how many triangles
the game draws, measured in a test browser (seed `fhnoyp`) and with
`tools/bench/caves.mjs` (cave building, stage by stage, in Node).

## Cave loading

- Building one cave chunk on a cave builder (a background worker) takes
  60 ms to 1.3 s once the land round it is known. Almost all of that is
  `sampleChunk` asking the land's height, which needs the rivers of the
  region round it worked out first. The first cave of a new place can take
  far longer (16 to 64 s in Node) while those rivers are worked out; in the
  game the land's builders share theirs with the cave builders, so it's
  mostly paid once, for both.
- In the game, the cave under you was ready about 4 s after it was asked
  for in the (about 5x slow) test browser: under a second on a real machine.
- Changed: the index of the rock under your feet is built by the cave
  builders, not on the main thread (it was 3 to 10 ms, a hitch, the first
  time you stood in each chunk). A chunk slow to come is only built on the
  main thread instead if no builder has started it (otherwise it could
  freeze the game for seconds).

## Moving through caves

Test: 72 six-second walks from 12 spots deep in a cave, 6 directions each,
the movement stepped at 60 fps (`walk2.mjs`-style), and 8 walks into cave
mouths from the surface.

| | Before | After |
|---|---|---|
| Lifted up through the rock (out of the cave) | 1 walk, 88 m | none |
| Biggest jump of the view in one frame, walking | 0.6 m | 0.2 m |
| Up and down per metre walked | 0.42 m | 0.32 m |
| Distance covered in the same walks | 604 m | 839 m |
| Stops dead with open cave ahead | 18 | about 1 |

What was wrong:

1. Nudged by a stalagmite (or standing where the roof was, by a hair,
   lower than a step back) to where rock came down on your head, the floor
   "under" you read as the top of that rock: you were lifted up through it
   ten metres a frame.
2. The roof over the next step was measured from your feet, not the floor
   you'd step on: going up a slope, the rising floor was "a roof too low".
3. Steps up and down over knobs of rock jerked the view: now the feet move
   at once and the eyes ease after them.

Walking into cave mouths: no flicker between above and below ground (one
change each walk), the biggest jump 0.17 m.

## Triangles

| Where | Before | After |
|---|---|---|
| Savanna, clear day (near view) | 1.1M | 0.5M |
| Deep in a cave | 560k | 280 to 340k |
| In a cave mouth | 2.2M | 1.1 to 1.3M |
| Pine wood: flowers and heather | 700k | 290k |
| Pine wood: sticks and stones | 53k | 22k |
| Jungle: undergrowth in view | 664k | 422k |
| Jungle: the sun's near shadow, per frame | 1.4M | 0.7M (redrawn every other frame) |
| A weeping willow past 190 m | 13.5k | 4.1k |
| Jungle palms and tree ferns past 190 m (High) | 544 / 556 each | 280 / 244 |
| Pine wood blueberry bushes (High) | 173k | 112k |

What was changed (none of it visible, or only as specks too small to see):

- Clouds not formed (and whole sky layers the day's sky doesn't use) were
  drawn shrunk to a point: 650k triangles on a clear day.
- Cave rock, stalagmites and plants come in quarters of a chunk; the rock
  is finely faceted only within about 40 m, plain beyond; nothing out in
  the underground haze is drawn (the sides between quarters kept straight,
  so they meet without cracks).
- Giant mushrooms and the ore on cave floors: only those that could be
  made out.
- Flowers and heather shrink away with distance as the grass does, and
  only those near are drawn; heather past 45 m is a plainer clump.
- Sticks, stones and the like: the same, out to about 110 m.
- Great boulders: coarser faces past 800 m, as the land is coarser there.
- Out of season, not drawn at all: mushrooms (outside autumn and the wet),
  flowers (late autumn and winter), fallen leaves (outside autumn). Each was
  shrunk to nothing in its shader but still drawn.
- The forest floor's plants in a quarter-mesh for each quarter round you (so
  those behind you aren't drawn), fading out past 130 m.
- The sun's near shadow map redrawn every other frame, the far one every
  fourth (each map's matrices change only as it's redrawn, so the shadows
  stay true, at most a frame old).
- Weeping willows on the further chunks drawn with a third of their
  streamers, broader.
- Palms, tree ferns and berry bushes plainer on the further chunks (Medium
  and High only: Low draws full trees only on the nearest chunks); giant
  mushrooms plainer past 50 m. The far trees carry the same seasonal marks.
- Note: the test browser has no graphics card, so it runs at Low unless
  told `?quality=high`; most measurements above are at Low.
- The land's remembered grids four times as large: about a tenth quicker to
  start somewhere new, the world the same to the bit (checked).

## Still to look at

New suggestions, not in the other lists:

1. Grass in quarters of a chunk, so the corners out past its fade aren't
   drawn (worth it only if the extra draw calls are cheap on weak laptops).
2. The rivers' layout: most of the time a new place takes to build, for
   the land and the caves both. Worth profiling on its own (`Rivers.#ensure`,
   `BigRivers.#trace`, and `#hotSprings`, which asks the land's height
   hundreds of times).
3. The sun's near shadow redraws some 320k triangles a frame in a pine
   wood, mostly the trees: a cheaper shadow shape for the trees further
   than 60 m or so.
4. Trees are drawn in full out to 384 m on High: a plainer outer-ring
   version of the jungle's canopy trees too, as palms and willows now have.
   And the land itself is 294k triangles on High in a pine wood.
5. A cave chunk not yet built when you walk into it is felt for point by
   point on the main thread (some 9 ms a step, against 0.07 once built):
   only if you outrun the cave builders, but a stutter while it lasts.

## World loading (v309)

Measured on a 4-core headless test machine (software graphics, so frame times there are far slower than on a real computer):

| Seed | Old: loading screen done | New | Old: whole view filled | New |
|---|---|---|---|---|
| abc123 | 74–77 s | 57–66 s | 154 s | 132–138 s |
| zq77 | 94 s | 76 s | 183 s | 170 s |

What changed:
- New world: any builder still busy with the start menu's background world is replaced, so every builder works on the new world at once (ChunkManager.setGenerator / #freeWorkers).
- The start-spot search lays out the rivers on every idle builder at once, a region each (ChunkManager.prepareAround, main.js riversAround).
- Land whose rivers aren't known yet waits while the missing regions are handed out one per idle builder, instead of every builder working them out for itself (ChunkManager #gating / #riversReady / #riversAhead).
- The country's broad "blobs" (jungles, oak woods, savanna patches...) worked out on one thread are passed to the others with the rivers (TerrainGenerator.takeFreshBlobs / shareBlobs).
- Jungle suitability on a 128 m grid instead of 64 m (jungle edges shift very slightly; about 12% less work overall).
- Rocks: the "is there a cliff above this spot" test reads a coarse 8 m height grid; land beyond 400 m only works out its own rocks, not its neighbours'.

Not done (bigger jobs): the terrain's biome checks are most of the cost of every height sample; the first frame after loading compiles shaders (about 2 s here) and could be done during the loading screen.

## Far land and the start-spot search (v310)

The big cause of slow loading was landmark pools (sinkholes, meres, waterfall pools): every piece of land asked for the pools of the landmarks in the squares round about, and working out a pool's water level needs the exact ground all round it, so the rivers there, kilometres off, on every builder separately. Now a site's pools are worked out only for land within 500 m of it (landmarkSites HOLLOW_REACH), and a landmark's lie uses the land before rivers.

Headless test (graphics off, 4 cores): loading screen 61 s -> 48 s, whole view filled 89 s -> 55 s (seed abc123); 67 -> 52 s and 75 -> 57 s (zq77).

## Ruins (v311-312)

- Every stone piece over 1.3 m is laid in bricks (RuinLayer bricks); plain boxes are written straight into one buffer per mesh (box), with faces that can't be seen left out of wall bricks (mask).
- From off (lod >= 1) each stretch of wall is one block, no leaves: the Royal Keep's chunk is 79k triangles / 0.07 s there; close up 618k / 0.6 s (it was 1M / 2.1 s).
- Ground under a ruin read from a remembered 2 m grid of heights.

## World loading (v322)

Headless test (graphics off, 4 cores), old -> new:

| Seed | Loading screen done | Whole view filled |
|---|---|---|
| abc123 | 47 s -> 25 s | 55 s -> 29 s |
| zq77 | 45 s -> 23 s | 52 s -> 30 s |

What changed (the land does change a little):
- The country's weights (getBiomeWeights) are worked out on a 16 m grid, remembered, and blended between its points, instead of afresh at every point of the land. A height sample in land already visited went from about 0.26 ms to 0.007 ms; the near chunks' ground builds in about half the time, the rocks 40% faster.
- The great rivers are laid out one region out from you, not two, and are at most about 8 km long (were 16 km).
- Creeks stay within three regions of their spring (about 2.2 km long at most, were 3 km), mountain streams within one (about 700 m before they carry on as a river); so the rivers worked out before you can play cover about 49 regions, not 121.
- A creek's course reads the fall of the land from three height samples a step, not five.
- The country's blobs (pine woods, wetlands, jungles...) try four spots per cell, not six, and look at five points round each, not eight.

Tried and dropped: bigger caches (no change: they weren't being thrown away), a coarser real-land grid for the great rivers (no change: the cost is the first look at each area, not the number of samples).

While playing (flying at 40 m/s, the main thread, headless): about 7 ms a frame, the most in the chunk manager (1.5 ms) and the animals (about 2 ms); the land kept up the whole way.

## Longer rivers again (v323)

- Great rivers up to about 11.5 km long again (were cut to 8 km): regions of 12 km, looked at one out from you (BigRivers REGION, MAX_STEPS).
- The oak woods' and hanging gardens' checks do their quick tests first and their look a kilometre round last (same result, half the work for the oak woods).
- Blobs: five spots per cell and six looks round each, half allowed to miss (as originally): the rarer kinds (birch and aspen parkland, pine, bamboo) back to near what they were.

Headless test, graphics off, 4 cores (loading screen / whole view): abc123 30 s / 40 s, zq77 29 s / 38 s (before the two rounds 47/55 and 45/52; with 8 km rivers 25/29 and 23/30).

Biomes over 48 km x 48 km round the middle of abc123 (every 300 m): forest 19%, ocean 13%, savanna 11%, monsoon forest 7%, plains 7%, foothills 4%, smoky mountains 4%, lake 4%, mountains 3%, jungle 3%; everything jungly together (jungle, its monsoon-forest ring, jungle mountains and foothills, bamboo, hanging gardens, mangroves) about 12%.

## Cave review (v325)

Bugs found and fixed:
- The mist banks (silver mist caverns), the firefly swarms (firefly hollows), the abyss's smoke and the waterfall halls' falls were built but never drawn: CaveSystem didn't pass `drift` and `openings` on from the cave builders to CaveLayer.
- A waterfall hall's light read its place from the wrong list (the glow lights, not the openings), so it was never anywhere: now a soft daylight down its skylight.
- Spiders walked through dead ones: the push apart was given to the wrong one of the pair (a live spider by a dead one moved not at all).
- Spiders noticed you through solid rock (from a cave over or under yours, or behind a wall): now only with a clear line to you, or when you're within 6 m.

Faster:
- Decorations (stalagmites, plants, crystals...): each shape made once at unit size and copied, colours from a remembered table, written straight into their arrays. 120 ms a chunk -> about 85 ms before the new things below, about 90 ms with them (benchmark fhnoyp 0 0 2; the result checked identical, vertex by vertex).
- The rock: the lava's glow remembered under a number, not a string; the corner weights read from flat lists. Same output, vertex by vertex.
- The spiders' instanced meshes aren't sent to the graphics card each frame when there are none about.
- The spiders' drawing makes nothing new each frame (it made a dozen vectors and matrices a frame, more for every leg).
- The webs' threads have no end caps (too fine to see): half the triangles, about 16,000 fewer in a den chunk. They're drawn on their own now, so one can be burnt.
- Egg sacs now drawn as one instanced mesh a chunk (to be burnt one clutch at a time), so they're out of the merged decorations: about 11,000 fewer triangles in a spiders' den chunk.

Looked at and left: entrancesNear on each groundAt (a handful of map lookups: cheap), the openings' caches (small, one entry per 400 m region visited), the river and land work the cave builders do on their first chunk (shared with the land's builders already; it's the 22 s "warm-up" in the benchmark, done once).
