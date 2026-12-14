# Grass, meadows and seasons (planned, Dec 2026)

**Built (v326)**: see "What was built" at the end. Build on what's
there (GrassLayer, FlowerLayer, UnderstoryLayer, Seasons), don't replace
it. Keep the low-poly look. Check the other lists first: list D 91 (dew on
webs at dawn) and the biome lists touch on some of this.

1. **Several grass types in every area** (4 to 6 growing together), each
   with its own shape, so you could tell them apart in one flat colour
   (not just colour or height). For plains and meadows: fine lawn grass
   (thin, short, straight, dense); bunchgrass (tight round clump, blades
   arching out like a fountain); seed-head grass (tall stems, drooping
   oval head, like wheat or timothy); feather grass (long, very thin,
   curving over); broad-leaf grass (fewer wide flat blades bending at the
   middle); plume grass (stems topped with a soft feathery plume); clover
   and low leafy patches (flat round leaves close to the ground);
   wildflowers (daisies, poppies, cornflowers) in a few clusters.
2. **Each biome its own mix, its own shapes:** savanna (tall golden seed
   heads, tough bunchgrass, tussocks); desert and badlands (sparse dry
   bunchgrass, spiky tufts, bare ground between); wetlands and mangroves
   (reeds, sedges, rushes, some with brown cattail heads); jungle and
   rainforest (broad dark lush grass, ferns, big-leaved low plants); pine
   and mountains (short tough grass, firm tussocks, cushion plants);
   beaches and dunes (sparse dune grass leaning with the wind); forests
   (sparser softer grass in clearings, ferns and shade plants under the
   trees). Blended where biomes meet.
3. **How they grow:** clumps of one type, patches where another
   dominates, edges blending; some in wetter dips and by water, others on
   drier rises, slopes and field edges; thinning on steep slopes and rock.
4. **Colour variety:** each type its own range; varying patch to patch and
   tuft to tuft (blue-greens, yellow-greens, reddish tips, pale seed
   heads); some meadows silvery when the wind turns the blades.
5. **Seasons:** spring fresh bright green, shorter, flowers coming;
   summer full height, deeper green, seed heads; late summer and autumn
   golden, tan and rust, seed heads bending, some flattening; winter brown
   and flattened, short, poking through snow. Each biome its own
   seasons: monsoon green in the rains, brown in the dry; desert grass
   greening briefly after rain.
6. **Movement:** each type its own way in the wind: feather grass
   ripples, seed heads nod, bunchgrass sways stiffly, reeds rock, clover
   hardly moves.
7. **Hunting:** tall summer grass hides you better crouched in it; dry
   autumn and winter grass is louder to walk through and spooks animals,
   damp green grass is quiet.
8. **Keep it fast:** a handful of triangles per blade or clump; variety
   from shape and colour, not triangles. Measure frame rate and chunk
   loading before and after.

When done: build, commit, publish, and report a plain checklist (done, not
verified, the performance numbers).

## What was built (v326)

- 14 new grass shapes beside the 6 there were (src/world/grassShapes.js):
  lawn grass, bunchgrass (a fountain), timothy (nodding oval heads),
  feather grass (curving right over, silvery tips), broad-leaf grass
  (bending at the middle), plume grass, clover, dune grass (leaning one
  way), spiky desert tufts, rushes with cattails, cushion plants, small
  ferns, big-leaved low plants, tussocks (reddish tips). 8 to 18 triangles
  each.
- Each biome its own mix (grassPlacement MIX), blended by the biome
  weights; every kind thick or thin in its own patches 10 to 15 m across,
  so clumps of one, patches where another dominates, blended edges;
  wet-loving kinds by water and in swamps, dry-loving ones on slopes and in
  the golden patches; thinning as slopes steepen; dune grass on the low
  ground behind sea beaches.
- Colour: each kind its own tip colours; the patch-to-patch and
  tuft-to-tuft tints as before.
- Seasons (Seasons.seasonalGrass): spring shorter and bright, no seed
  heads; summer full, deeper green, seed heads out and paling; autumn each
  tuft gold, tan or rust, some lying over, heads bending; winter brown and
  flat; the monsoon grass's dry season as before; the desert's grass
  greening after rain.
- Wind: each kind its own sway (feather grass ripples, heads nod, clover
  barely moves, bunchgrass and tussocks stiff).
- Hunting: grass hides you by season (full in summer, half in spring, less
  in autumn, little in winter); dry autumn and winter grass is louder
  underfoot (animals notice your steps further off), damp green grass
  quieter.
- Not done: separate wildflower clusters among the grasses (the flower
  layer already has daisies, poppies, cornflowers, clover and lupins, so
  left as it is); per-biome spring timing beyond monsoon and desert.

## More trees for the prairie edge (v327)

From the user's tallgrass prairie and oak-edge photos. Six new kinds, each about as cheap to draw as the oak:

- **Bur oak**: short stout trunk, wide crooked limbs, broad flat crown. Russet-brown in autumn.
- **Elm**: vase shape with an umbrella crown. Yellow in autumn.
- **Cottonwood**: tall and pale-barked, with a ragged crown; low ground near water. Bright yellow in autumn.
- **Eastern red cedar**: dark blue-green cone, evergreen.
- **Sumac**: shrub with flat leaf clusters and dark red seed cones. Scarlet in autumn.
- **Dogwood**: low shrub with red stems. Burgundy in autumn, red stems in winter.

Where they grow:

- Temperate highlands, low down
- Black Hills
- Ancient oak wood
- Smoky Mountains (elm and dogwood)
- Birch & aspen parkland
- Wetlands (cottonwood)

v328:
- Leaf clusters added to all six new trees (they looked bare up close).
- Autumn colour varies tree to tree (some redder, some more golden), mottled across each crown.
- Grass much thicker: tufts 1.15 m apart (was 1.6), fewer bare gaps (density floor 0.5), far grass 4.5 m (was 5.5); low-quality setting 1.6 m (was 2.2).
- A bucket of water shows water in it.
