# Nature that feels real, in the cartoon style (Dec 2026)

The question: how to make nature feel more realistic while keeping the
low-poly, flat-coloured look. The answer: realism from **where** things are
(how plants and animals really arrange themselves), **how they change** (age,
weather, the day, damage and recovery) and **depth** (the air between you and
far things). Not from textures, finer models or realistic colours. Every idea
here keeps flat facets and a bright palette.

Checked against every list in IDEAS.md first. Already listed, so not
repeated: wet ground darkening after rain (A #177), sea fog (A #139), seed
fluff (D #84), pine pollen (D #78), animal trails (terrain #48), wind-bent
trees at the treeline (terrain #28), mossy boulder woods (terrain #42), mushroom
rings (A #138), molehills (A #55), autumn leaf piles (D #79). Already in the
game: wind gusts rolling across the grass, fallen logs, trees leaning, each
tree's own shade, falling leaves, grass clumps by type, autumn colour varying
tree to tree.

## Where things grow

1. **Forest edges, not walls:** a wood thins out through a fringe of young
   trees, bushes and tall flowers into the open, instead of stopping at a
   line. The biggest, oldest trees stand in the heart of the wood.
2. **Groves and seedlings:** trees of one kind grow in groves (birch with
   birch, pine with pine) with a few strays, and young ones come up round
   their parents and in the gaps where an old tree fell.
3. **Which way a slope faces:** slopes facing the sun are drier (paler
   grass, fewer trees, more rock and dry plants), shady slopes are greener,
   with more moss and ferns. In spring the snow melts first on the sunny side
   and lingers in the shade, under trees and in gullies.
4. **Green ribbons along water:** in dry country (savanna, desert, steppe)
   every creek and river has a strip of green trees and lush grass along it,
   so you can see where the water is from far off.
5. **Moss and lichen on the shady side:** boulders, cliffs and old trunks
   greener on the side away from the sun, and on top in wet woods.

## Life, death and recovery

6. **Nurse logs and broken trees:** some fallen logs have saplings and
   ferns growing along their backs; some old trees have snapped tops or a
   split trunk; stumps grow mushrooms and moss as they rot.
7. **Windthrow:** after a big storm, a patch of trees lies blown down all
   one way, roots in the air (with new wood and shelter for animals), slowly
   greening over.
8. **Regrowth after fire:** land the wildfire burned comes back in stages
   you can watch: black ground, then a flush of bright pink fireweed and
   grass within days, then shrubs and young aspen and birch over the
   seasons, the dead trunks standing among them.

## Air, light and water

9. **The air between you and far things:** far hills fade in steps to pale
   blue-grey, ridge behind ridge, the classic layered-mountains look. Fog
   in the game today is one even wash; this is bluer, stronger with
   distance and humidity, and warm at sunset.
10. **Valley mist at dawn:** on still, cool mornings a low white mist lies
    in the valleys and over rivers and lakes, and burns off as the sun gets
    up. Hilltops stand clear above it.
11. **Exposed roots on banks:** where a river cuts into a bank under a tree,
    its roots hang out over the water, and the bank is bare earth under it.
12. **Rising fish and water striders:** rings spreading where a fish takes
    a fly in the evening, insects skating on still pools, so calm water
    looks alive.

## Animals that live like animals

13. **A daily round:** grazers feed in the open at dawn and dusk, lie up in
    the shade of trees at midday, and walk down to water in the evening;
    predators hunt at dawn and dusk where the grazers are.
14. **Animals that leave signs:** browsed bushes, scraped bark where deer
    rubbed their antlers, a flattened bed in the grass where they slept,
    droppings on trails, before you ever see the animal.
15. **Birds that belong:** different birds in each country (ducks on ponds,
    gulls on the coast, hawks circling over open grass, woodpeckers heard in
    the woods), and in the evening flocks heading home to roost in one
    direction.

## Keeping the style (how to do these)

16. **Rules for every new piece:** flat colours from a small palette per
    country, shapes simplified to a few facets, and detail only where it
    reads from a distance (a whole hillside's colour, not single leaves). A
    detail too small to read at 20 m is left out.

## Built (v342, Dec 2026)

- 1 and 2: woods thin out at their edges through younger, smaller trees and a
  fringe of bushes, the biggest trees in their hearts; trees grow in groves of
  one kind (some 30 m across) with a stray here and there; saplings in the gaps
  (`treePlacement`).
- 4: in dry country (savanna, desert, badlands, outback...) a strip of green
  trees and green grass along every creek, pond and river
  (`TerrainGenerator.riparianAt`).
- 11: trees on the lip of a bank cut by the water have their roots hanging
  bare over it; and, asked for, every big tree shows chunky roots spreading
  from its foot into the ground (`RootLayer`).
- Asked for: the birch parkland (renamed from "Birch & aspen parkland") grows
  birches only; the always-orange maple taken out everywhere.
- Asked for: the Black Hills made to look like Spearfish Canyon: winding
  canyons some 50 m deep and 200 m rim to rim, a band of pale banded limestone
  cliff along their tops, ponderosa pine up the slopes, aspens, paper birches
  and brush on the floors; brush all through the woods, much of it bare or
  nearly bare (new `brush` and `bareBrush` kinds) (`bhCanyon`).

## New idea (Dec 2026)

17. **A creek down every canyon:** in the Black Hills, a stream running the
    length of each canyon floor, with a waterfall where a side canyon joins it
    (as Bridal Veil Falls in Spearfish Canyon). Today a creek runs down a
    canyon only where one happens to.

## Built (v343, Dec 2026): the Black Hills canyons redone

Asked for, from photos of Spearfish Canyon: the Black Hills are a plateau, and
canyons are laid out in it as paths (`TerrainGenerator.#bhCell`), not noise:
each 1.1 to 1.9 km long with bends swinging 100 to 150 m so they interlock,
two to four side canyons branching off and hanging 10 to 16 m above its floor.
Across it: a floor some 30 to 40 m wide, dipping to the creek; a wooded slope
of fallen rock that comes and goes along each wall (gone in places, the cliff
to the floor); then cliffs to a ragged rim, broken into 8 m blocky columns
standing out or back, deep cracks between them, two or three tiers with ledges
of varying width, and spires standing out in front (`#bhSection`, `#bhSpire`).
Colours: banded cream, tan and grey limestone with dark grey and rusty streaks
down the faces, grey-brown fallen rock, a wet green meadow on the floor. A
creek down every canyon, laid along its middle from a spring at its head
(`bhCreeks`, Rivers); a side canyon's falls over the step into the main one.
Trees by zone: brush, bare brush, young trees, white snags (new `whiteSnag`),
aspens and paper birches along the creek; dense ponderosa with aspen patches
on the slopes; pines on the ledges and along the rims. No granite outcrops in
or at the edge of a canyon. Not done: small overhangs (the ground can't
overhang; would need rock pieces of their own).

## Built (v344, Dec 2026): Black Hills, more canyons, buttes, rougher walls

- Boulders kept off the canyon floors (a stone or two near the walls only);
  heaped on the slopes at the walls' feet (`rockCandidates`).
- Canyons in every Black Hills patch, the savanna's strips of Black Hills too:
  a 900 m grid, the best of ten spots and eight ways for each, along the hills
  as far as they go, fading out where they end; floors set 45 to 70 m under the
  plateau, only ever falling to the mouth (`#bhCell`, `#bhFloors`).
- Cliff faces broken up like a mountainside: each tier's face spread over
  enough ground (no long sheer slivers) and rough on two scales.
- Buttes: flat-topped heights 100 to 380 m across and 30 to 65 m tall standing
  up out of the plateau, lobed outlines, the canyons' broken limestone cliffs
  round them, fallen rock at their feet, pines along their rims (`#bhButteCell`).

## Built (v345, Dec 2026)

- The Black Hills a tableland: their edge an escarpment (the land stepping up
  sharply where the hills begin), and up on them here and there a second table
  some 23 m higher on a broken rock face; every steep Black Hills face banded
  limestone. Buttes bigger (220 to 600 m across), lower (24 to 46 m), more of
  them. The granite needles under half as tall, and none in or by a canyon or
  on a butte (one had stood 50 m over a canyon's rim).
- The monsoon forest's band now wraps all the way round a jungle, up into the
  hill country beside it too (it had been kept off anything a little hilly,
  leaving those sides of a jungle bare of it); still never up a real mountain.
