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
