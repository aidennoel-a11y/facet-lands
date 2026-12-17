# Every idea suggested so far

Check here before suggesting anything new: nothing should be suggested twice.
When an idea is built, it stays in its list (the lists are a record), and
the code is the check of what's in the game.

## The lists

| File | What's in it |
|---|---|
| [ideas-200.md](ideas-200.md) | Sea, animals, body and health, night and dread, weather, crafting, farming (200) |
| [ideas-200-b.md](ideas-200-b.md) | Adventures, gameplay systems, building, atmosphere, polish (200) |
| [ideas-200-c.md](ideas-200-c.md) | Biomes, places to find, the Lost Keep, underground, progression (200) |
| [ideas-100-d.md](ideas-100-d.md) | Animals, plants, fire, getting around, building, sky, places, friends (100) |
| [ideas-50-biomes.md](ideas-50-biomes.md) | Biomes (50) |
| [ideas-60-terrain.md](ideas-60-terrain.md) | Terrain and exploration (60) |
| [ideas-100-e-polish.md](ideas-100-e-polish.md) | Settings, game feel, sound, menus, the living world, playing together, Steam (100) |
| [ideas-100-f-explore.md](ideas-100-f-explore.md) | Exploring, getting better, new lands, fun, after the Lost Keep (100) |
| [gameplay-review.md](gameplay-review.md) | The core loop, every way to play, the holes in the loop and the major updates to make (Dec 2026); 4 new ideas, the rest pointing to the lists above |
| [ores-and-progression.md](ores-and-progression.md) | Where every ore is, the tiers, the gaps and advice (Dec 2026); 3 new ideas, the rest pointing to the lists above |
| [survival-dread.md](survival-dread.md) | Fearing the night while staying realistic (Dec 2026); 6 new ideas, the rest pointing to the lists above |
| [caves-ideas.md](caves-ideas.md) | Caves: easier to get around, more interesting, and something new for each kind of cave (Dec 2026); about 20 new ideas, the rest pointing to the lists above |
| [digging-and-water.md](digging-and-water.md) | Digging with a shovel and pickaxe, running water, the bucket (Dec 2026): what was built and what's left |
| [real-water-plan.md](real-water-plan.md) | Real water: one simulated water round you on the graphics card, instead of flat sheets (plan, Dec 2026) |
| [grass-meadows-seasons.md](grass-meadows-seasons.md) | Grass, meadows and seasons: many grass types with their own shapes, biome mixes, seasons, wind, hunting (Dec 2026); planned, waiting for the go-ahead |
| [performance-caves.md](performance-caves.md) | Cave loading, moving through caves, and triangles drawn: measured and changed (Dec 2026); 5 new ideas |
| [whats-incomplete.md](whats-incomplete.md) | What feels incomplete after v339: loose ends from taking digging out, review holes still open, Steam (Dec 2026); 7 new ideas, the rest pointing to the lists above |
| [nature-realism.md](nature-realism.md) | Nature that feels real while keeping the cartoon style: where things grow, life and recovery, air and light, animals' daily round (Dec 2026); 17 new ideas, 1, 2, 4 and 11 built (v342) |
| [performance-frames.md](performance-frames.md) | Frames, far detail and roots: where a frame goes, draw calls counted, what changed (v346, Dec 2026); 5 new ideas |

## Built so far from the lists

- List E (Nov 2026): 1, 3, 12, 16, 20, 23, 24, 28, 31, 32, 38, 41, 49, 57, 60, 62, 70, 71, 72, 77, 78, plus everyone shown on the maps online
- Ores and progression (Dec 2026): bronze as a real step (no lowland iron; tin by rivers and boulders; copper by boulders too; bronze bellows for iron and steel), magnetite (renamed mountain iron), star metal in the volcanic caves, overheating in the volcanic depths, gold beast statues
- Survival dread (Dec 2026): 1 to 5, 8, 10, 12 (darker nights and eyes adjusting, the woods going quiet, firelight and cooking drawing predators, noise at night, the cougar that follows you, hypothermia, seasonal day length and a rough clock, deep heat)
- What's incomplete (Dec 2026): 1, 2, 3, 9 and 12 (the shovel digs up wild plants to plant at home; the old digging and simulated water taken out; the bucket puts out fires; notes on each kind of country on the map; waterfalls in triangles), plus a second map in the land's own colours
- List F (Nov 2026): 3 (flags, now plantable anywhere), 60 (temperate rainforest), 61 (kopjes), 63 (sunflowers, as the flowers of some meadows)

## Suggested in conversation (not in a list)

Making it run better (Nov 2026):
- Stay with JavaScript and the browser engine; a rewrite in another language isn't worth it
- Draw fewer separate objects: merge grass, trees and water into bigger batches
- Less work for things far away
- Later options weighed: WebGPU for drawing, WebAssembly for building terrain (loading only)

Getting onto Steam (Nov 2026):
1. Wrap the game as a desktop program with Electron (same code); it can use the proper graphics card and isn't held back by the browser
2. Saves kept in files on disk, with Steam Cloud
3. Controller support (Steam Deck)
4. Steady frame rate on an ordinary laptop
5. Licence check of every sound and model for commercial use (public/sounds/CREDITS.md)
6. Steamworks account ($100 a game), store page, trailer, wishlists before launch
7. Optional: achievements, Steam friends for multiplayer, the Steam overlay (steamworks.js)
