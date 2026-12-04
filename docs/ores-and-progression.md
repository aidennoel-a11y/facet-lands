# Ores and progression (Dec 2026)

Where every ore and mineral is, how the tiers lead into each other, the gaps,
and advice. Earlier ideas are referred to by list and number (`A` is
[ideas-200.md](ideas-200.md), `B` ideas-200-b, `C` ideas-200-c, `F`
ideas-100-f-explore). Only the items marked **New** are new suggestions.

## Where everything is

On the surface, ore lies as lumps among the loose stones, broken out with a
pickaxe (`src/survival/GroundItems.js`).

| Material | Where | How common |
|---|---|---|
| Iron ore | Anywhere; more in the mountains and foothills. Also the meteorite in each meteor crater | 1 in 100 loose stones in the lowlands, 1 in 22 in the mountains |
| Copper ore | Hills, badlands, the Black Hills, savanna | About 1 in 33 stones in hilly or dry country, a third of that on flat land |
| Tin ore | Mountains only | Up to 1 in 80 stones |
| Coal | High ground, above 150 m | Up to 1 in 5 stones near 200 m |
| Mountain iron ore (for steel) | High ground, above 150 m | Up to 1 in 6 stones near 200 m |
| Gold ore | Mesa tops only | Rare (0.5% of spots) |
| Star metal | Meteor crater bowls only | 6 to 14 flecks a crater |
| Flint | Woods and mountains; rare elsewhere | 2% of spots in woods |
| Sulphur | Scraped up on volcanic ground and beside hot springs | Patches |
| Salt, sand | Salt flats or boiled sea water; beaches and desert | Common there |
| Oysters, seashells, pearls | Sea floor and reefs; pearls also in wrecks and the sunken city | Pearls rare |
| Fossils, petrified wood | Petrified forests | Common there |

Underground, on cave floors (`decorateChunk` in `src/world/caves/caveMesher.js`), the deeper, the richer:

| Material | Where |
|---|---|
| Iron ore | Every cave, a little more the deeper |
| Coal | Every cave (less in volcanic ones) |
| Mountain iron ore | Below about 40 m |
| Gold ore | Below 60 m |
| Cave crystal | Everywhere a little; many in crystal caverns and ice caves |
| Bat guano | Plain, lush and sandstone caves with high roofs |
| Glowcaps, mushrooms | Mushroom forests and most caves (not lush caves) |

From loot: ruin chests (gold bars, crystals), wrecks and the sunken city (gold
bars, pearls), and old miners' chests (mountain ore, gold ore).

## The progression

```
Stone ─► Camp ─► Bronze ─► Iron ─► Steel ─► Trophies ─► The Royal Keep
(start)  (fire)  (copper   (iron    (mountain (a great    (all 12 relics
                  + tin)    ore +    ore +     beast)      on the altar)
                            charcoal) coal)
```

- **Stone** (25 things): tools, bow, torch, rope, fishing rod.
- **Camp** (about 100): workbench, furnace, every log, barn and rough-stone
  building piece, leather gear, farming, storage.
- **Bronze** (9): bronze tools, sword, armour, helmet, racks.
- **Iron** (19): iron tools, black powder, anvil, master bench, boats, mills.
- **Steel** (26): steel tools and armour, crossbow, planks and cut stone,
  zip line, star-metal blade and pickaxe.
- **Trophies** (13): beast armour and weapons, the great saddle.

## Gaps

1. **Bronze can be skipped.** Iron is found everywhere from day one and only
   needs charcoal, while tin is only in the mountains, where iron is even
   commoner. Iron tools are better, and nothing needs bronze to unlock iron.
   Most players will walk past the whole tier.
2. **Gold has almost no use.** It's in three hard places (mesa tops, caves
   below 60 m, loot), but a gold bar is wanted by one recipe: the master bench.
3. **Finds that do nothing.** Pearls, fossils and petrified wood have no use
   at all. Copper bars are only a step to bronze. Crystals make only the lamp.
4. **Nothing new to find below 60 m.** The deep caves, the volcanic caves and
   the crystal caverns give nothing the shallower ones don't, so going
   deeper has no payoff.
5. **After steel there's nothing to mine for.** The trophy tier is all hunting;
   mining stops mattering once you have steel.
6. **Names don't match.** The item made from iron bars is internally
   `steelAxe` (shown as "Iron axe"), and the sailboat's note says "Needs a
   steel axe" when an iron axe does.

## Advice, in order

1. **Make bronze the natural first metal.** **New:** make loose iron in the
   lowlands much rarer (bog iron by swamps and riverbanks only), so the
   first easy metal is copper and tin, and iron is a trip. Then have iron want
   a hotter furnace: bellows with bronze fittings (A #170), so bronze is a
   step you can't skip.
2. **Give gold a job.** Gold tools that never rust (C #154), gilded trophies
   and armour, and traders (C #171). The Keep's altar could want gold
   settings for its relic stones.
3. **New:** a **collector's cabinet** for home: shelves for pearls, fossils,
   petrified wood, crystals and gold; each full shelf adds comfort (F #36),
   so every find has a reason to be carried home.
4. **A reason to go deep.** Obsidian (C #155, A #147) lying where lava has
   cooled at its edges, in the volcanic caves and round the volcanoes;
   cave pearls in still deep pools (C #130); the spyglass (A #157) with a
   crystal lens.
5. **New:** **ore you can learn to spot.** A vein's glint shows from further
   away as the Mining skill rises (and by coal-torch light in caves), so
   prospecting gets better with practice instead of by luck.
6. **Copper tools** (C #152): quick, soft tools between stone and bronze, a
   use for copper bars.
7. Fix the names (gap 6): a small change in `src/survival/items.js`.
