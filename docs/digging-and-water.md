# Digging and running water (v326)

- **Shovel** (stick, log, vine): click the ground to press out one load, a
  round dip about half a metre across and 20 cm deep in its middle, easing
  out to nothing at its rim (v327: round, the ground itself bent down; it
  was squares with straight walls in v326); you stand still for 0.75 s as you dig. The
  dirt is gone for now. Earth or sand down to the stone under it
  (src/world/Digging.js soilAt: about 1.5 m of earth most places, 3 m of
  sand in deserts and on beaches, thin to none on steep or high ground);
  past that, the **pickaxe** digs the stone (and says to use a shovel on
  earth). Down to 6 m.
- What's dug is kept as how far down each point of a 12.5 cm lattice is dug
  (tiles of 4 m), saved with the world. DigLayer draws the ground there as a
  fine sheet of facets bent down into the dip (two triangles a square), its
  rim meeting the land; the land's own surface, its shadow and its grass are
  left out over exactly those squares (a mask texture round you, 256 m
  across).
  Walking reads the dug depth (ChunkManager.groundHeightAt).
- **Running water** (src/world/WaterSim.js): on 25 cm squares,
  near you. Water passes to lower neighbours each 20th of a second, so it
  runs downhill, fills a trench, levels out. A river, lake or the sea where
  a trench breaks into it is an endless supply at its own level (it only
  feeds dug or already wet squares, so rivers don't spill over their own
  banks). Water out on undug ground soaks in quickly, so a flood spreads
  thin and stops; in a dug channel it soaks away slowly. Drawn by
  SimWaterLayer; you wade and swim in it (main waterAt). Saved with the
  world.
- **Bucket** (the milk pail, renamed): click water to fill it, click the
  ground to pour it out; milk as before. Crops: a plot with water lying
  within 1.6 m of it, or poured over it, counts as watered.

Not done yet: tunnels sideways into hills (the ground is one height per
square); trees, boulders and buildings standing over a hole you dig under
them; your digs and water seen by others online; where the dug dirt goes;
water running into caves.

## v328: trenches by creeks now fill

The bug: a trench dug up to a creek often stayed dry, worst when it ran at a slant.

Why:
- Water moved between 25 cm squares only straight across.
- Each square used the ground height at its centre.
- A slanting trench left a zig-zag of high edge squares between the creek and the trench bottom, which blocked the water.

The fix:
- Water now also flows corner to corner, at a smaller share.
- A dug square uses the lowest of five points inside it.
- Digging also makes the water squares next door, so a creek lying in the neighbouring 8 m tile is seen.

Test by the user's creek (seed yqz4qp, x -9650, z 963), 16 trenches dug toward the water from all directions:
- Before: 8 dry.
- After: 2 dry. One sits above the creek's level; the other is a test mistake (that trench runs along the bank, and does fill).

## v329: tunnels, and digging shared online

### Tunnels (src/world/Tunnels.js, src/render/TunnelLayer.js)

How you dig one:
- Look at a hillside, a pit's side, or across the ground rather than down at it (looking up from more than about 22° below level), then click with the shovel or pickaxe. Each stroke carves a round load out ahead of you.
- Looking down at the ground digs down, as before.
- Shovel loads are about 0.9 m across; pickaxe loads are about 0.7 m.
- The shovel takes only earth or sand, and the pickaxe only stone, judged by the soil depth at that spot (Digging.soilAt). A tunnel can pass from one to the other.
- Every third of a cubic metre or so of stone gives a rock.
- To get a tunnel tall enough to walk in, dig high and low (about three strokes for each 0.6 m along).

How it's stored:
- Air in the ground is kept on a 3D lattice: points 25 cm apart, in 4 m blocks that line up with the dig tiles.
- Each point holds how far it is from the dug-out air (negative inside).

How it's drawn:
- The walls are a faceted sheet round the air (surface nets), coloured earth, sand or stone, darker deeper in.
- Where a wall would stand up out of the land at a tunnel's mouth, it's pressed down onto the land's surface.
- The land is left out over the mouth through the dig mask: value 255 means "dug through"; 160 means "dug down", as before.
- The dug-floor sheet is left out over a mouth too, so a tunnel can open from the bottom of a pit.

Walking:
- Tunnels.groundAt uses the caves' method: the first solid point below, refined by halving; a wall where there's rock at step height; a roof above.
- main.js uses it wherever a tunnel is in that 4 m column.
- You can set torches on tunnel walls.

Saving:
- Packed small: hundredths of a metre, with runs of untouched ground squashed. About 0.7 KB per 4 m block of tunnel.

Not done yet:
- Water doesn't run into tunnels. The water sim only knows the ground's surface, so water flows over a tunnel's mouth as if it were closed.
- Dropped items and animals don't know about tunnels.
- No supports or cave-ins.

### Online

Digs and tunnels:
- Each changed 4 m dig tile and tunnel block goes to the server whole, every half second while it's changing, in two new record kinds ("digs", "tunnels") alongside stumps and structures.
- The server keeps them, and whoever joins later gets the lot.
- Last change to a tile wins, so two people digging the same 4 m square in the same half second could lose one stroke.

Water:
- Poured and scooped bucket water goes out as a one-off event, so everyone's water does the same.
- Water let in from rivers needs no sending: everyone has the same digs, so their water fills the same.

The server's version was raised to 6. Both the game and the server must be the new version to play together; the online server updates itself from GitHub.

## v330: digging bends the land's own triangles; no flat water sheet over digs

The user reported two problems:
- Digs looked like squares removed.
- Digging by lakes and rivers showed the water was a flat sheet.

What changed in drawing digs (DigLayer):
- The land is no longer hidden square by square.
- Each of the land's own triangles that a dig reaches is taken out of the chunk's mesh: its three corners are collapsed to one point under the ground.
- It's drawn again as the same triangle split 14 ways a side, each small corner let down by the dig depth there.
- The hole's outer edge is the land's own triangle edges, and the small triangles stay the land's colour where nothing's dug. At the rim the colour blends from turf to earth.
- Neighbouring cut triangles split their shared edge identically, so nothing cracks.
- When a chunk is rebuilt (detail level changes, reloaded), its geometry is a new object, so it is cut again.

What stays the same:
- The dig mask (12.5 cm squares) is now only for hiding grass, and for tunnel mouths (still cut square by square; not yet reworked).

Water (WaterSim, WaterLayer, RiverLayer):
- The lake/sea sheet and the river ribbon are left out over dug squares (addDigWaterMask).
- A dug square is never a river or lake "supply" square, even when it's dug below the water's level. The water flows in from the real river or lake squares beside it and fills the hole, drawn by SimWaterLayer.
- Browser test at a riverbank: the trench filled from the river end, 0.76 m deep after 25 s.

## v331: one water, pixelated

The user wanted all the water to look like the water in a dug hole: pixelated, in small squares. They also wanted it to behave like the sea's shoreline water, not like a flat sheet lying under the ground.

- src/render/pixelWater.js: close to the camera (fading out between 35 and 110 m), the water's surface is broken into half-metre squares.
  - Each square has its own shade and its own slow shimmer.
  - The lakes' and sea's ripples are sampled once per square, so each square catches the light as one flat facet.
  - Used by the sea and lakes (WaterLayer) and the rivers (RiverLayer, shade only).
- The water let in or poured out (SimWaterLayer) is now drawn with the lakes' own material (WaterLayer.simMaterial: the same shader without the dug-ground mask), with the lakes' colours and see-through-ness by depth. It's one water wherever it lies.
- Lake edges (not the sea's coast, which has its own swash) fade out softly where they meet the land (waterData: alpha × smoothstep(-0.15, 0.5, depth)), rather than ending in a hard line along the ground. The trench water fades out at its thin edge the same way.

## v332: walking in holes, smoother tunnels, matching water, bigger loads

Walking (PlayerControls, main.js):
- The bug: the cliff test samples the ground 0.7 m round you, and a hole is smaller than that. So in and by a hole you were "on a cliff": sliding, jittering, and unable to climb out.
- Ground you've dug (or near it) is now never a cliff or "too steep".
- A hole's side is climbed a step (up to 0.55 m) at a time, unless the hole is deeper than 1.6 m.
- Test: walked straight across a 1.5 m deep pit. Dropped in, climbed out the far side, no sliding.

Tunnels:
- The load is no longer kept or skipped point by point by material, which left jagged walls.
- It's cut off smoothly where the tool's material ends. The shovel's load is met by the line where the stone starts, the pickaxe's by where the earth ends.

Water:
- Trench water is coloured and see-through exactly by the lakes' rules, with no colour flicker or foam of its own (white only where it races).
- It's given the shader a lake's depth (at least 1.2 m), so the shallow trench isn't covered in shoreline lapping.
- Its squares are the lakes' own (pixelWater).

Loads 20% bigger:
- Shovel: radius 0.34 m (was 0.28), 0.26 m deep (was 0.22).
- Pickaxe down: radius 0.26 m (was 0.22), 0.17 m deep (was 0.14).
- Tunnel loads: radius 0.53 m (shovel) and 0.43 m (pickaxe).

**v339: digging taken out of the game** (the shovel no longer made; tunnels and digs off). See real-water-plan.md.
