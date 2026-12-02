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
| Deep in a cave | 560k | 380 to 410k |
| In a cave mouth | 2.2M | 1.1 to 1.3M |
| Pine wood: flowers and heather | 700k | 290k |
| Pine wood: sticks and stones | 53k | 22k |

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
4. Understory, blueberry bushes and mushrooms on the surface still drawn to
   the edge of the near chunks, with no fade: the same treatment as the
   flowers.
