# Real water: one simulated water near you (plan, Dec 2026)

Asked for by the user after v332: digging in a lake takes the water off the top, and the water "is obviously a plane and doesn't feel connected". They asked how to have water with actual physics instead of faking it.

## Why it feels fake now

There are three separate waters:
1. **Lakes and the sea:** a flat sheet at a fixed height, built once with the land. It doesn't know the ground has changed.
2. **Rivers:** a ribbon down the channel, also fixed.
3. **Water you let in or pour out:** a small simulation (WaterSim), only round your digging.

Digging forces us to cut holes in 1 and 2 and patch in 3. There's always a seam where they meet, and the sheet can never drain, slosh or flow.

## The real way: a shallow-water simulation round you, on the graphics card

- **The grid:** the ground round you, about 200 m across, split into half-metre squares (some 160,000). Each holds an amount of water.
- **How it moves:** each frame, water flows between neighbouring squares by the difference in their surface heights. It keeps its momentum (the "virtual pipes" method), so it runs downhill, sloshes, makes waves, fills hollows and finds its level.
- **Where it runs:** on the graphics card, a step per frame for all the squares at once, which is cheap there. It's drawn as one surface with the water look we have, so near you there's one water.
- **Filling it:** when you arrive, lakes and the sea are filled to their levels. Rivers keep flowing: water is added at their upstream ends and drained at their downstream ends. The sea and the biggest lakes are held at their level at the area's edge, so they never run dry.
- **Digging, building, floods:** these only change the ground the simulation sees. Water flows into a trench from a lake by itself, a pond can be drained by digging, and a dam holds water back.
- **Further off:** past the area, the flat sheets we have now carry on. From that far away, nobody can tell.

## What it costs, and the risks

- **Size:** a big job, several sessions. It replaces WaterSim, and the near part of WaterLayer and RiverLayer.
- **Requirements:** the computer must have WebGL2 with float textures (nearly all do). Where it doesn't, the game falls back to today's water.
- **Swimming, drinking, boats, the bucket:** these need the water's height. It lives on the graphics card, so it's read back a little at a time (a frame or two late), or a coarser copy is kept on the main processor.
- **Online:** each player runs the simulation for themselves. With the same ground and digs they come out the same, but splashes and waves won't match exactly.
- **Frame rate:** to measure, before and after.

## Steps

1. A test version: one lake, one trench, the water flowing in, drawn with the water look.
2. Lakes and ponds near you from the simulation, the sheets beyond. Digging and the bucket work through it.
3. Rivers: kept flowing by their upstream ends.
4. Swimming, boats, drinking and the water's pull, reading its height.
5. Measure the frame rate and loading time, before and after, and report the numbers.
