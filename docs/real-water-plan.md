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

## What was built (v333)

The code is src/world/RealWater.js. A test page for the water alone is in tools/watertest/ (a basin and a trench; run it under `npx vite`).

The simulation:
- 384 × 384 half-metre squares round you (192 m), stepped 90 times a second on the graphics card.
- Two passes a step:
  - the pipes: four flows out of each square, pushed by the difference in level, kept from step to step with a little drag, and never more out than the square holds;
  - the water: moved by the pipes, its speed worked out too.
- The area moves with you once you've gone 32 m from its middle: the water is shifted over, and the new strips are worked out.

What each square knows, worked out a few thousand squares a frame on the main processor (4 ms a frame), nearest first, and again where it's dug or a chunk is rebuilt:
- **Ground:** the land as dug. Under a tunnel, the tunnel's floor, so water at a tunnel's mouth runs in.
- **Natural water:** its level, from the land's own lakes, ponds, rivers and sea. The water there is held towards it (2% a step), so rivers keep running and lakes stay full however much runs out into what you dig. Rivers in flood rise.
- **Water table:** 3 m down normally; 10 m in the dry country; up to 12 m in the mountains; 1 m in wet country. Within 24 m of a lake, pond or river it stands near that water's level, falling 6 cm a metre. Below it, a hole seeps full slowly.
- **Freezing:** how readily the water freezes there, for the lakes' ice in winter.

What's left alone:
- Water on dry ground soaks away at 2 mm a second.
- At the area's edge, water runs off and is gone.
- The sea isn't drawn from the simulation (its own sheet keeps its waves and surf), except where its bed's been dug.

Drawing:
- One surface, a vertex per square, drawn with the lakes' own water material (WaterLayer.simMaterial). The vertex shader takes the height and depth from the simulation.
- Colour and see-through-ness by depth, exactly as the lakes; paler where it races.
- The lakes' and rivers' sheets are left out inside the area (maskSheet). The sea's is kept.

Gameplay:
- The water round you (a 32 m square) is read back every few frames for at(), so swimming, drinking, the bucket and crops all go by the real water.
- Pour and scoop add or take water at a spot.
- Online, pours and scoops are sent as before.
- No graphics card float support: `enabled` is false and the old flat sheets stay.

Tests (browser, slow software graphics):
- At the user's lake (seed ndtnu7): a trench dug from the lake filled to the lake's own level, 82.62 m, all along it as far as its floor was below that. Past that point it stayed dry.
- At a river (seed abc123): the trench joined to the river filled. Parts cut off by a ridge filled slowly from the ground water.
- Frame time on the software renderer: 633 ms with the real water, 467 ms without. That's roughly a third more on a computer with no graphics card; to be measured on a real one.

Testing lesson: the test scripts drew only one frame in six, and the simulation's steps go through the same drawing call, so they were skipped too. Draws into a render target are now always let through.

Not done yet:
- The caves' own lakes and rivers are as they were.
- Water doesn't flow under a tunnel's roof separately from over the hill above it: the simulation knows one ground height per square.

## v334 fixes

User report: a visual glitch upstream, and rivers and creeks looked as if they'd stopped flowing.

The glitch:
- After the area moved with you, the new strip was drawn twice while it was being worked out: by the old sheets (still shown past the finished part) and by the simulation.
- Now the simulation is never drawn outside the finished part (uSimRect), so it's one or the other.

Still-looking rivers:
- Every river square is held near the river's own level, and that level drops only millimetres a half metre. So the simulated current in a river is a crawl (about 0 m/s measured).
- Each square now also keeps the river's own current (way and speed, from the rivers' data, the same the old river sheets used) in a texture.
- The surface shows froth flecks and pale streaks carried along at that current plus the simulation's own flow (water rushing into a trench, a bucket spreading). This uses the usual flow-map trick: the pattern slides along in two overlapping turns that fade in and out, so it never stretches.
- Stronger and whiter the faster it runs; nothing on still water.

## v335 fixes

User report: water disappearing up close by lakes, rivers looking weird; "just have the pixels move downstream".

Water vanishing:
- **The cause:** the sheets were left out over a whole rectangle, but the real water hid itself on its own rules. A lake at the sea's level (seed 4h9wim, x 609, z 1726) counted as "the sea" to the real water, so it stayed hidden. To the lakes' sheet it wasn't the sea, so the sheet was left out too. Nothing was drawn.
- **The fix:** the sheets are now left out square by square, by the same rule the real water draws by (worked out, has water, and not the open sea's undug bed). Wherever the real water doesn't know of some water, the sheet stays.
- "The sea" is now only where the land's oceanness is over 0.5.
- A square already worked out is kept while its land is being built again (detail-level changes).
- Tested at that lake: real water at all 169 points read round the camera, drawn, no gaps.

Rivers:
- The flecks and streaks are gone.
- The water's half-metre squares (their shading and facets) slide downstream with the river's own current. Its way is taken in 16 steps and its speed in steps of 0.25 m/s, so a stretch of river moves as one.

Not water: the user's first screenshot (x 1232, z 211) was a dry hollow with no water in the world's data at all.

## v336

User reports: square edges on lakes; asked for triangles to fit the game; broken Cascades waterfalls; a line where the real water ends; a broken creek; a ditch filling up by a creek; glare looking upstream.

- **Triangles:** the water's facets are now little triangles (0.6 m squares cut corner to corner, which way by a hash, as the land's), for the sea, lakes, rivers and the real water alike (pixelWater.TRI_GLSL). The river's triangles slide downstream with its current.
- **Lake edges:**
  - The real water no longer cuts out square by square where it's dry: dry squares are sunk under the ground and faded out by depth.
  - The sheets are left out wherever the real water is the land's own water's square, even where it's dry.
- **The land's own water is held at its own level exactly:** lakes, ponds, rivers, creeks down a slope. A steep creek drained faster than it was topped up and showed its bed. Water still runs out of it into what's dug.
- **Waterfalls:** where the water's surface drops more than 0.45 m from one square to the next, the real water isn't drawn and the land's own falls are.
- **The area's edge:** over the last 12 m the real water fades out over the sheets, no line.
- **Ground water** seeps only into ground that's been dug. The land's own hollows by a creek stay dry.
- Tested at the user's spots (seed kfp2r1): lake edge, Cascades falls, creek. 0 errors.

Also in this version:
- Heather in patches some 20 to 40 m across, scattered, and thick in them.
- Four new alpine flowers among the rest: moss campion, Indian paintbrush, edelweiss, globeflower (FlowerLayer.alpineClump).
- Monsoon forest only within some 400 m of a real jungle and never on the mountains. It had come up in wet country near a temperate rainforest, in the mountains.

## v337 fixes
- The land's own water never spills over undug land (it only runs into what's dug): no more ponds leaking down over the grass.
- Sheets are only left out where they lie at the real water's own height: waterfall curtains hanging past a pond's edge stay whole (they were cut off in saw-teeth).
- A cascade's natural steps (natural levels differing > 0.2 m, two squares round) are left to the land's own falls.
- Dry edge points of the real water sit level with the water next to them, under the bank, so the edge never rides up a slope.
- The beach strip just above the sea (oceanness > 0.5, under sea level + 2.5 m) is the sea's: its own surf sheet drawn there, not a real-water film.

## v338: one drawer for each water
- The land's own water (lakes, ponds, rivers, falls, the sea), where it isn't dug, is always drawn by its own sheets, exactly as before the real water. The real water still works it out underneath (so it runs into anything dug) but isn't drawn there.
- The real water is drawn only where the ground's dug, or where water's been poured on land; only there are the sheets left out.
- So steep creeks, cascade steps, pool levels and waterfall lips are the land's own again, with nothing cutting through them.

## v339: switched off, with digging
At the player's word: no digging (shovel down, tunnels) and no simulated water. The code's kept (RealWater, Digging, Tunnels, DigLayer, TunnelLayer) but the game's given none (`digging: null, waterSim: null`, the sim's `enabled` false, the sheets unmasked); the shovel's no longer made. What stays is the look: every water drawn in its little triangles, and the rivers' triangles riding the current downstream (RiverLayer: riverDrift), each triangle its own flat facet.

## v340: taken out

The simulated water (RealWater) and the digging it filled are now deleted
from the code, not only switched off. The water is all the land's own, in
its triangles. See whats-incomplete.md.
