# What feels incomplete, and what to add (Dec 2026, after v339)

Checked against the code and every list in [IDEAS.md](IDEAS.md). Letters
point to the earlier lists as in [gameplay-review.md](gameplay-review.md)
(`B` ideas-200-b, `C` ideas-200-c, `D` ideas-100-d, `E` ideas-100-e-polish,
`F` ideas-100-f-explore). Only items marked **New** are new suggestions.

## Loose ends left by taking digging out (v339)

1. The shovel is still in old inventories with nothing to do. **New:** give
   it a job that doesn't change the ground: dig up saplings, bushes and
   wildflowers whole and replant them at home (a garden, a hedge, an
   orchard moved from the wild).
2. The digging, tunnel and simulated-water code is switched off but still
   shipped and loaded. **New:** take it out of the build, so the game is
   smaller and starts faster (kept in git history if it's ever wanted).
3. The bucket now only waters plots. **New:** throw a bucket of water on
   fire: put out a campfire, a burning building, or a patch of wildfire
   before it spreads.

## Holes in the loop still open (from the gameplay review)

4. A home gives little back: no comfort or "well rested" (F #36), no storm
   damage and repairs (B #105).
5. Death wipes out long builds: no legacy chest (C #196) or heir (F #94).
6. The tiers are still a straight march: no skill tree with choices (C #157).
7. Nothing for a 20-minute session: no daily events (C #186) or daily seed (E #86).
8. Playing together has no shared goals: no shared journal (E #82) or storage (B #115).
9. Trips can't be planned: no biome notes on the map (gameplay review hole 9).
10. No death log to learn from (gameplay review hole 10).
11. Getting onto Steam: no controller support, no desktop build yet (IDEAS.md, Steam notes).

## New ideas

12. **New:** waterfalls in the river's own triangles: the falling curtain
    broken into the same flat facets, and the spray at the foot as tiny
    tumbling triangles, so falls match the water look you liked.
13. **New:** a herbarium: press one of each plant, flower and grass you find;
    a full page for a biome fills in that biome's notes on the map
    (pairs with hole 9, and is the plant half of the bestiary, C #161).
14. **New:** messages in bottles online: write a note, throw it in the sea,
    and it washes up on another player's shore days later.
15. **New:** orphaned young: when you kill a mother deer, boar or wolf, her
    young may be left behind and can be raised and tamed at home.

## Built (v340, Dec 2026)

- 1: the shovel digs up wild plants, roots and all: a young tree from the
  foot of a wild one (one from each tree), a whole bush, or a clump of
  wildflowers in a meadow. Each plants at home and grows into its own kind
  (`TRANSPLANTS` in `src/survival/items.js`; `Game #shovel`). Oaks, apple
  trees and berry bushes give the saplings and cuttings there were already.
- 2: the digging, tunnels and simulated water taken out of the code
  (Digging, Tunnels, DigLayer, TunnelLayer, RealWater deleted; online, digs
  and poured water no longer sent).
- 3: the bucket thrown on a lit campfire, fireplace or furnace puts it out;
  on a wildfire, it puts out the burning ground there, which won't catch
  again for a while (`Wildfires.douse`; shared online). Buildings don't
  catch fire in the game, so there's nothing there to put out.
- 12: waterfalls in triangles: on a fall's steep face the little triangles
  are laid out across and up the face, and tumble down it; the spray is
  flat triangles of water, tumbling (`RiverLayer`).
- New (asked for): a second big map, in the land's own colours as seen from
  high above, every tree's crown drawn close in (`src/ui/trueMap.js`); the
  developer map is still there, a click away, and the map remembers which.
- 9: the big map's notes on each kind of country: what's been seen growing,
  living and lying about there, written in as you travel through it, shown
  for the country under the pointer (`src/ui/biomeNotes.js`).
