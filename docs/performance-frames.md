# Frames, far detail and roots (v346, Dec 2026)

What was measured, what changed, and what's left. Asked for: more kinds of roots, everything faster
with nothing lost, and the far distance not so plainly less detailed.

## Where a frame goes

From the in-game timings (your screenshots, a Mac, 45 to 54 fps):
- "drawing (CPU side)" is most of every frame: 6.5 to 13.4 ms of 7.5 to 15 ms. It goes up with the
  number of draw calls (about 6 microseconds each: 962 to 1,256 a frame in the screenshots).
- Animals walking: 0.6 to 3 ms (the most in the plains, with the herds).
- Everything else is a fraction of a millisecond each.

Draw calls counted object by object (headless, view distance 18):

| | plains spot (739 calls) | rainforest (699 calls) |
| --- | --- | --- |
| trees (and their shadows) | 145 + 83 | 155 + 100 |
| grass (one a kind of grass a chunk) | 130 | 36 |
| near ground, chunk by chunk | 72 | 81 |
| far trees (one a kind, for each 1.3 km square: see v350) | 70 | 41 |
| far ground and water tiles | 52 | 125 |
| logs, rocks, roots, things lying about | about 70 | about 90 |
| clouds and sky | 35 | 35 |

Triangles: trees are most of them (in the rainforest 2.8 million drawn, and 2.2 million more for
their shadows); roots were about 300,000 there.

Every one of the 5,000 or so objects in the scene had its place worked out again every frame,
though 87% of them (everything in the chunks) never move: 0.6 to 0.8 ms a frame headless.

## What changed

- More kinds of roots: 12 kinds at a trunk's foot (three to eight roots; long or stubby; some tall
  buttresses up the trunk; some all to one side; some forking) and 4 on cut banks, each tree's
  stretched and turned its own way, in its own bark colour. A chunk's roots are one mesh: one draw.
- Roots: no end caps where they're always hidden (inside the trunk, or inside the root they grow
  from): about a quarter fewer root triangles, none of them ever seen. The ends out in the open keep
  theirs.
- The chunks' pieces have their place worked out once, when they're built, not every frame (the
  caves' moving life left as it was): 0.61 -> 0.48 ms a frame (headless, view distance 10); the rest
  is the things that do move.
- Animals finding what's in their way (trunks, rocks, low leaves) look only in the chunks within
  reach, not all nine round about: the same answer, about a ninth of the looking for most of them.
- Animals pushed apart from one another: each pair checked once by position in the list, instead
  of searching the list for each pair (that grew with the cube of a crowded herd).
- The far trees lit the way real crowns are: a crown is boughs and leaves facing every way, their
  tops to the sky, so it takes the sun like the ground does. The stand-ins past 384 m were lit as the
  steep sides of cones and balls, so a far forest was a dark carpet, plainly different from the
  bright real trees just in front of it. Now they match much more closely. Trunks and the far
  redwoods are lit as before; snow on them in winter is as before.

## Not changed, and why

- Grass in one draw a chunk (instead of one a kind): every tuft would have to carry the vertices of
  the biggest kind; more work for the graphics card than the draw calls save.
- Trees merged over several chunks: fewer draws, but whole blocks of trees drawn when only a corner
  is in view, and trees are most of the triangles.
- Finer far ground: the far ground's triangles are already as small on screen as the near ground's
  (16 m at 1.5 km looks like 2 m at 200 m); finer would cost loading time for little to see.
- The "what am I looking at" check (water along your line of sight): 0.1 ms on your machine.

## Not verified

- The frame-time gain on a real machine: the headless browser draws in software at about 5 frames
  a second, which ties the animals' cost to the frame rate, so its per-frame numbers can't show small
  differences. The changes only remove work.

## New ideas (not in the other lists)

1. Trees' shadows drawn from simpler stand-ins of the trees (their crowns' outlines): the shadow
   map is soft and coarse anyway; roughly half the shadow pass's triangles.
2. A herd far off and out of sight moved as one (its middle and heading), each animal only
   following along, instead of every one finding its own way: most of the walking cost in the plains.
3. The animals' water checks remembered for a moment on a fine grid (they ask about the same spot
   many times a second).
4. The far ground keeping the near ground's mottled patchwork (a small repeating pattern of colour
   laid over it) so it doesn't look smoother than near.
5. Draw calls counted by kind in the in-game timings panel, so it's plain which layer to look at.

## Shadows, the draw-calls panel, water checks, far ground (v347)

Built from the ideas above (1, 3, 4 and 5; 2 not yet):

- Trees' shadows from simpler shapes (idea 1), looked into and not done: the tree models are
  already low-poly (only 0 to 7% of most trees' triangles are smaller than 40 cm), so a simpler
  version would change the shadows' shapes, not just their cost.
- Done instead: whatever on a chunk can't throw a shadow anywhere you can see is left out of the
  shadow maps (its box swept along the light as far as its shadows could reach, against the view
  widened 15 degrees all round and looked at from 12 m behind you; never within 40 m of you). The
  maps are drawn only every second and fourth frame, so they're drawn again at once if you turn
  more than 9 degrees or move more than 12 m since the last. Tested by drawing the same frame with
  and without it, at five headings and two pitches, in the rainforest at 2 pm and the plains at
  8 am: every pixel the same, every time. It saved 0 to 27% of the shadow triangles in the
  rainforest and 0 to 35% in the plains, depending on which way you face (the shadow maps were
  already centred ahead of you, so less was wasted than hoped).
- The timings panel (U) now counts the draw calls a frame by what they draw (trees, grass, ground,
  far trees, water, logs...), seen and shadow apart. Counted only while the panel's up. The shadow
  numbers are averages: the near map is drawn every other frame, the far one every fourth.
- The animals' (and fish's and insects') water checks: the very same spot asked again in the same
  frame is answered from memory, cleared every frame, so the tide, floods and ice are never stale.
- The far ground mottled (idea 4): past about 450 m, little triangles of lighter and darker
  (8 m across, 16 m past 1.5 km), fixed to the land. At first the same 7% either way as the near
  faces' own shade: too faint to see, since near, each face's tilt to the light varies it more than
  its shade. Now 13% either way, which in a side-by-side (same frame, with and without) gives the
  far plains the fine faceting the near ground has. They fade out wherever they'd be under two to
  four pixels across (flat land seen edge-on), so they don't shimmer. Nothing within 450 m changes.
  Not checked: how it looks while moving (only still pictures).

## Whole-game sweep (v348)

Looked for: the main thread in eight situations (plains with herds, rainforest, canyon, night,
storm, flying, a cave mouth, loading), the chunk workers (their jobs run and profiled on their
own), every shader with a loop in it, and caches that empty themselves when full.

Changed, all without changing what you see:
- **Materials drawn more than one way** (src/render/drawVariants.js): three.js works out a
  material's shader afresh whenever it's drawn differently from last time. The leaves and the
  water (see-through, both sides) are drawn back then front, and three.js turns the material and
  marks it changed for each; and materials shared by instanced and single things flip back and
  forth. That was 90 times a frame in the canyon, 139 in the rainforest. Now each way has its own
  copy, using the very shader three.js made for that way: 0 a frame. Same frame drawn with and
  without, every pixel the same (rainforest, plains, canyon, four headings each). Drawing's CPU
  time 19% less (5.4 -> 4.4 ms rainforest, 4.7 -> 3.8 canyon, headless).
- The timing marks for every animal each frame only run while the timings panel (U) is up.
- The falls' and hollows' pools, asked about at every water check: on the main thread the list of
  them for each square is now remembered once every square in it is known (it was worked out
  afresh every time, nine squares a kind).
- The animals' memory of how steep the real land is: when full, it keeps the newer half instead of
  forgetting everything at once (fleeing herds look 120 m ahead and filled it quickly).
- The ground's height lookup doesn't look up finer cells in chunks that have none.
- Roots: where they go is worked out by the chunk's worker with its trees (was on the main thread,
  asking the rivers about every tree); their merging into one mesh done on plain numbers (the same
  arrays, byte for byte, about a quarter quicker).
- On the graphics card: the ray effects' shading in creases isn't worked out past 380 m, where it
  had faded to nothing anyway (the colour was multiplied by exactly 1); the water looks through
  only the ripple slots in use (all 32 every pixel before); the far ground's mottling isn't worked
  out on the ground nearer than 450 m.

Starting a new world:
- Where you start is found from the highest land round the middle of the world (400 spots). That
  search ran on the main thread, the screen frozen till it was done; and it can lay out a whole
  region's great rivers on the way (in seed xtfyjo a volcano's lava runs down to one: 14 to 17 s
  headless). Now a builder does it (the same spot, checked for two seeds), the loading screen
  stays live, and the rivers it lays out are shared with the other builders, who'd otherwise work
  them out again for the land round where you start. (Afterwards the main thread does the same
  search in half a second, the rivers already there.)
- The loading screen's search for where you start no longer asks the builders over and over for
  30 ms every frame while it's only waiting on them: once a frame.
- Test addresses with a spot in them skip that search altogether (they're put at the spot).
- Measured, a new survival world from the menu (seed xtfyjo, headless): the same place to start;
  the longest the page went without a frame 18.8 s -> 6.3 s (what's left is the software drawing
  of the first heavy frames, not the game's own work: every stretch of it is under 0.75 s); the
  whole load about the same (45 s, 47 s), since the search is still what everything waits on.

Looked at and left:
- The terrain's own maths (noise, the biome weights): 40% of the workers' time, already tuned, and
  any deeper change would risk changing the land. The first chunks of a new place take about 2 s
  each: the rivers of the region being laid out, once, shared between the workers.
- Shader error checks: already off for players (on only for test addresses).
- Messages to the workers: 1.6 ms a second, mostly the minimap's tiles.
- The animals' walking: what's left is spread thinly over many small checks.
- Ground-height lookup in a different order: 38 points in 180,000 came out up to 5 cm different
  (on the very edges between triangles), so not done.
- Merging more far ground into tiles, grass kinds into one draw: graphics-card cost, or popping.
- Six "already non-indexed" warnings at start-up: harmless, once.

Not verified: frame rate on a real machine (headless numbers swing widely between runs; the same
build measured 3.2 and 5.1 ms in two runs).

## Far trees: only what's in view, and their real shapes (v350)

Found by counting the triangles of the far trees one by one (the earlier counts took a whole mesh of
them as one tree, so missed this): on the plains, 6 million triangles a frame with both shadow maps
drawn, and over half of them never seen.

- The far trees were kept in 1.3 km squares, a square drawn whole if any of it was in view, and the
  far redwoods' squares drawn whole into both shadow maps: 2.4 million triangles for shadows that
  reach 360 m. Now each chunk keeps its own list, and only the chunks in view (a little wider than
  the view, and not those behind hills) are gathered into one buffer a kind for the whole world,
  nearest first, gathered again when something in view isn't in it (0.5 to 1 ms each time, headless;
  under 0.02 ms on the frames between). The redwoods' shadows have a list of their own: only those
  that can reach the shadow maps. Same frame drawn with this and with every tree there is: every
  pixel the same (plains and canyon, four headings each).
- **src/render/simplify.js**: folds a shape's edges up one at a time, always the one that changes it
  least, down to so many triangles. Used for:
  - Trees' shadows, and the full trees past the chunks round you (src/world/plainTrees.js): the
    heavy kinds at a third to a half of their triangles (sitka 740 -> 244, hemlock 864 -> 390, cedar
    1140 -> 390), each picked by its outline from three sides, 2 to 3% different at 8 cm a pixel. In
    the rainforest the trees' shadows go from 4.8 to 2.6 million triangles; one pixel in 5,000
    changes visibly. (Idea 1 at the top, after all: v347 found no way to do it without changing the
    shadows' shapes.)
  - The trees from 384 to 640 m: their real models at 120 triangles, instead of balls and cones on
    sticks. They keep their own clumps, lean and outline, so where the full trees stop is hard to
    find. (Palms, tree ferns and weeping willows can't be folded up like that: a lighter model of
    the first two, and a shape made by hand.) All worked out while the world loads, so nothing
    hitches when you first meet a kind.
- **The pictures of trees** (flat cards, two triangles each) now start at 640 m, not 1 km, because
  they're now good enough to:
  - Half of them were never drawn: every mirrored one had its back to you. Forests past 1 km had half
    their trees missing.
  - Little dark dashes hung in the sky over distant woods: the edge of each picture picked up the foot
    of the tree above it on the sheet.
  - They were lit as if they all faced the sky, some 30% brighter than the solid ones in front. Now
    the picture keeps which way each spot faces, and takes the sun from where it is: within about
    10 to 15% of the solid ones' brightness with the sun overhead, to the side, behind and ahead.
- Roots aren't drawn past 170 m (a pixel or two across, in the grass).
- The shade under trees too far off for real shadows is laid into the ground's own colours when its
  chunk is made (src/world/canopyShade.js, on the workers): nothing to draw, nothing each frame.
- **Mended: the roots.** Since v346 a chunk's roots are one mesh, not many copies of one, and the
  snow-on-wood shader only knew about copies: it didn't compile, and no roots were drawn at all
  (nor anything said so: shader checks are off for players). Look for shader errors with a test
  address whenever a material's used on a new sort of mesh.

Triangles a frame, both shadow maps drawn, High quality, the same spots and headings, v349 -> v350:

| | v349 | v350 |
| --- | --- | --- |
| plains (view 8 chunks) | 7.0 to 8.2 million | 4.0 to 4.8 million |
| rainforest (view 6 chunks) | 12.3 to 17.8 million | 7.8 to 11.3 million |

Draw calls are only a few in a hundred fewer (1,558 -> 1,445 plains, 1,241 -> 1,201 rainforest), so a
computer held back by the processor rather than the graphics card gains less.

Not verified: the frame rate on a real machine; how the change from solid to picture at 640 m looks
while walking (still pictures only).

The headless browser counts as a slow computer and gets the Low quality unless the address says
otherwise: add `&quality=high`.

## Loading (v351)

Measured with the game's own land manager and eight real builder threads run outside the browser, and
as a player (menu, new world, back into it) in a headless browser. The land comes out the same: 636
chunks in one place byte for byte; in the canyon 238 of 241, the other three being ones where the old
code already differed from itself (up to 18 cm at a few points, by which builder got there first:
some step in laying out the creeks there depends on the order it's asked in. Not mended).

What was slow, the biggest first:
- **Everything saved was thrown away at each new build of the game**, though most builds don't touch
  the land. Now kept under a fingerprint of the code that makes it (vite.config.js).
- **And hardly read back**: it was given four seconds, which went by while the page was busy starting.
  Now counted in turns of the page.
- **The land itself wasn't saved**, only its rivers. Now every chunk is, as its builder made it
  (src/world/landStore.js: IndexedDB, up to 260 MB, about two places to the horizon; the oldest goes
  first): 1 to 2 ms to read back a chunk that takes 30 ms to over a second to make.
- **Builders did each other's work over again**: one alone makes a place in some 80 s of processor
  time; eight together took 271 s. What each works out of the broad lie of the land (coarse grids:
  src/world/keptGrid.js), the falls' pools and the islands is now shared; the falls and the cave openings near you are found once,
  as jobs of their own that the land waits on; and a builder's next chunk is one near its last.
- **84 km by 84 km of great rivers** laid out before anything else (7 by 7 regions of 12 km). Now
  only those that can reach the land round you, and the ones they may run into.
- **The start menu, where nothing was going on**: the world you played last (or the new one whose
  seed is on the page) is now made ready by the builders meanwhile.
- On the page's own thread: where the Royal Keep stands (over a second), the minimap's first picture
  (over a second), the islands; now the builders'. The wait behind the loading screen once all's ready:
  1.5 -> 0.4 s.
- The big map (B): each tile worked the land out twice; and the page stopped while the picture from
  above was copied off the graphics card. The map now shows first, the picture a moment later.

| | v350 | v351 |
| --- | --- | --- |
| Processor time to have the land round you, 8 builders (plains) | 153 s | 97 to 108 s |
| New world, play to in (headless, 3 builders, 3 s at the menu) | 44.6 s (no time at the menu) | 30.7 to 33.3 s |
| Back into a saved world (headless) | 17.6 s; after an update, everything from scratch again | 7.7 to 8.5 s |
| Quit to the title and back in | not measured | 1.8 s |
| The page stopped as the map opens (headless) | 2.1 s | 0.25 s |

Tried and left: a quicker noise function (the same answers, but slower); keeping each builder to
neighbouring river regions (no difference). Not verified: times on a real machine, where drawing is
quick and there are more builders.
