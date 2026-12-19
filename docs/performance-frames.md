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
| far trees (one a kind, for the whole world) | 70 | 41 |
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
