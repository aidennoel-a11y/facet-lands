import { hash2 } from '../noise/random.js';
import { leanSites } from './leanLogs.js';

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The woods that grow up and age as real woods do (see placeTrees): smaller, younger trees
// out at their edges, with a fringe of bushes, and the big old ones in the heart.
const AGED = new Set(['temperate', 'oakwood', 'pine', 'cascades', 'smoky', 'redwood', 'rainforest', 'parkland', 'monsoon', 'blackHills']);
// (The bushes of each wood's fringe.)
const FRINGE = { temperate: ['bush', 'dogwood', 'sumac'], oakwood: ['bush', 'dogwood', 'sumac'], pine: ['bush', 'juniper'], cascades: ['bush'], smoky: ['bush', 'dogwood'], redwood: ['bush'], rainforest: ['bush'], monsoon: ['bush'], blackHills: ['bush', 'juniper'] };
// What grows along the water in dry country, a green strip of it you can see from far off.
const DRY = new Set(['savanna', 'desert', 'badlands', 'outback', 'savannaMountains', 'jacaranda', 'cactusBloom', 'saltFlat']);
const RIPARIAN = {
  savanna: [['broadleaf', 0.45], ['monsoonFig', 0.2], ['acacia', 0.15], ['bush', 0.2]],
  savannaMountains: [['broadleaf', 0.45], ['monsoonFig', 0.2], ['acacia', 0.15], ['bush', 0.2]],
  jacaranda: [['broadleaf', 0.4], ['jacaranda', 0.2], ['monsoonFig', 0.15], ['bush', 0.25]],
  outback: [['ghostGum', 0.75], ['bush', 0.25]],
  desert: [['cottonwood', 0.5], ['swampWillow', 0.2], ['bush', 0.3]],
  cactusBloom: [['cottonwood', 0.5], ['swampWillow', 0.2], ['bush', 0.3]],
  badlands: [['cottonwood', 0.55], ['swampWillow', 0.15], ['bush', 0.3]],
  saltFlat: [['cottonwood', 0.5], ['bush', 0.5]],
};
// (Shrubs and the like: never a sapling of them.)
const SHRUBS = new Set(['bush', 'dryBush', 'smallCactus', 'cactus', 'ocotillo', 'spinifex', 'pricklyPear', 'bloomCactus', 'raspberryBush', 'blueberryBush', 'sumac', 'dogwood', 'brush', 'bareBrush', 'whiteSnag', 'termiteMound', 'cliffVines', 'treeFern', 'bamboo', 'krummholz']);

/**
 * Where the trees in a chunk stand, and what they are.
 *
 * Candidate spots sit on a jittered world grid (`treeSpacing` apart), so a
 * given tree is always in the same place whichever LOD builds its chunk
 * (near trees and far ones alike). Each spot is kept or skipped by the
 * forest-density noise, then checked for water, slope and altitude, and
 * finally given a species from its biome's `trees` list.
 *
 * @param groundHeightAt  (lx, lz) => the chunk's surface height (chunk-local)
 * @param boulders        [x, z, radius, ...] (world) where no tree may grow, or null
 * @returns species -> [{ x, y, z (chunk-local), s, sy, rot, shade, leanX, leanZ }]
 * Pure (no three.js), so a worker can do it too.
 */
export function placeTrees(generator, config, cx, cz, groundHeightAt, boulders = null) {
  const { chunkSize, treeSpacing, seaLevel, treeScale } = config;
  const cells = Math.round(chunkSize / treeSpacing);
  const spacing = chunkSize / cells;
  const originX = cx * chunkSize;
  const originZ = cz * chunkSize;
  const seed = generator.seed ^ 0x7f4a7c15;
  // Groves: trees of a kind grow together, from their seed falling round them, so which kind a
  // tree is goes by the grove it's in (patches some 30 m across, each its own kind), with a
  // stray of another kind here and there.
  const G = 30;
  const grovePick = (wx, wz) => {
    const ci = Math.floor(wx / G), cj = Math.floor(wz / G);
    let best = Infinity, v = 0;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const gx = (ci + di + hash2(ci + di, cj + dj, seed + 60)) * G, gz = (cj + dj + hash2(ci + di, cj + dj, seed + 61)) * G;
        const d = (gx - wx) ** 2 + (gz - wz) ** 2;
        if (d < best) (best = d), (v = hash2(ci + di, cj + dj, seed + 62));
      }
    }
    return v;
  };

  const placed = {}; // species -> [{x, y, z, s, sy, rot, shade, warm}]
  // How warm the country is, where a tree stands (0: a real autumn and
  // winter; 1: the jungle's, and near it: no turning leaves, no snow). On a
  // 24 m grid, remembered for the chunk.
  const warmth = new Map();
  const warmAt = (wx, wz) => {
    const key = Math.floor(wx / 24) * 65536 + Math.floor(wz / 24);
    let v = warmth.get(key);
    if (v === undefined) warmth.set(key, (v = 1 - smoothstep(0.3, 0.6, generator.getSeasonality(Math.floor(wx / 24) * 24 + 12, Math.floor(wz / 24) * 24 + 12))));
    return v;
  };
  // Boulders nearby, binned by cell: no tree grows out of a rock.
  const blocked = new Map();
  if (boulders) {
    const list = boulders;
    for (let k = 0; k < list.length; k += 3) {
      const i = Math.floor((list[k] - originX) / spacing), j = Math.floor((list[k + 1] - originZ) / spacing);
      const key = `${i},${j}`;
      if (!blocked.has(key)) blocked.set(key, []);
      blocked.get(key).push(list[k], list[k + 1], list[k + 2]);
    }
  }
  const onRock = (wx, wz, i, j) => {
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        const list = blocked.get(`${i + di},${j + dj}`);
        if (!list) continue;
        for (let k = 0; k < list.length; k += 3) if (Math.hypot(wx - list[k], wz - list[k + 1]) < list[k + 2] + 0.6) return true;
      }
    }
    return false;
  };
  // Where the tree spot in grid cell (gi, gj) is, and how big its tree would be.
  const spot = (gi, gj) => ({
    x: (gi + 0.1 + 0.8 * hash2(gi, gj, seed + 1)) * spacing,
    z: (gj + 0.1 + 0.8 * hash2(gi, gj, seed + 2)) * spacing,
    s: (0.75 + hash2(gi, gj, seed + 5) * 0.6) * treeScale,
  });
  // Trees don't grow into each other: of two spots too close together,
  // only the one ranking higher (a fixed coin toss per spot, so
  // neighbouring chunks agree) can hold a tree, if it's likely to.
  const crowded = (gi, gj, likely) => {
    const me = spot(gi, gj);
    const rank = hash2(gi, gj, seed + 14);
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = gi + di, nj = gj + dj;
        if (hash2(ni, nj, seed + 14) < rank) continue; // it gives way to us
        if (hash2(ni, nj, seed) > likely) continue; // it wouldn't be a tree anyway
        const other = spot(ni, nj);
        if (Math.hypot(other.x - me.x, other.z - me.z) < 1.7 * (me.s + other.s) * 0.5) return true;
      }
    }
    return false;
  };
  let leans = null;
  const underLean = (x, z) => {
    leans ??= leanSites(generator, config, cx, cz);
    for (const b of leans) {
      const dx = b.lx - b.ux, dz = b.lz - b.uz, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - b.ux) * dx + (z - b.uz) * dz) / L2));
      if (Math.hypot(b.ux + dx * t - x, b.uz + dz * t - z) < b.r + 1.8) return true;
    }
    return false;
  };
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const gi = cx * cells + i;
      const gj = cz * cells + j;
      const keep = hash2(gi, gj, seed);
      let lx = (i + 0.1 + 0.8 * hash2(gi, gj, seed + 1)) * spacing;
      let lz = (j + 0.1 + 0.8 * hash2(gi, gj, seed + 2)) * spacing;
      let wx = originX + lx;
      let wz = originZ + lz;

      // Near a biome border, each spot takes one biome or the other at random.
      const biome = generator.pickBiome(wx, wz, hash2(gi, gj, seed + 11));
      const trees = biome.trees;
      let likely = (trees ? (trees.clumped ? generator.getForestDensity(wx, wz) : 1) * trees.density * (config.treeDensity ?? 1) : 0);
      // The parkland's birches and aspens stand in thick groves, with open
      // grassland between them (only the odd lone tree out there).
      if (biome.id === 'parkland') likely = (0.015 + 0.6 * generator.getParklandGrove(wx, wz)) * (config.treeDensity ?? 1);
      // Round an alpine lake below the snow, a ring of trees.
      const lake = trees && (biome.id === 'temperate' || biome.id === 'parkland' || biome.id === 'oakwood' || biome.id === 'pine' || biome.id === 'wetland' || biome.id === 'cascades' || biome.id === 'smoky') ? generator.rivers.at(wx, wz, 30) : null;
      // Weeping willows along some stretches of the rivers and lakes (some
      // 300 m at a time, about half of them), on the bank, leaning over the water.
      // (Only in the lowlands: never up in the mountains, nor by their icy tarns.)
      // (Rivers, ponds and lakes alike; right down at the water's edge, so they can hang out over it.)
      const willowBank = !!lake && !lake.alpine && !lake.hot && lake.d > lake.water + 0.3 && lake.d < lake.water + 9 && hash2(Math.floor(wx / 300), Math.floor(wz / 300), seed + 31) < 0.42 && (lake.level ?? 0) < 70 && generator.getMountainness(wx, wz) < 0.35;
      const willowHere = willowBank && biome.id !== 'parkland' && hash2(gi, gj, seed + 32) < 0.168; // (the parkland's birches only)
      if (willowBank) likely = Math.max(likely, 0.3);
      // In the hanging gardens, along the tops of the cliffs: jungle trees
      // leaning out over every edge, and vines and bushes hanging down the
      // faces from them. (The spot moved out to the very lip.)
      let rim = null;
      if (biome.id === 'hangingGardens') {
        const h0 = generator.getHeight(wx, wz);
        let best = 0;
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
          const d = h0 - generator.getHeight(wx + c * 5, wz + sn * 5);
          if (d > best) (best = d), (rim = [c, sn]);
        }
        if (best < 6) rim = null;
        else {
          let e = 1;
          while (e < 5 && h0 - generator.getHeight(wx + rim[0] * (e + 1), wz + rim[1] * (e + 1)) < 1.5) e++;
          const out = Math.max(0, e - 1.2);
          lx += rim[0] * out;
          lz += rim[1] * out;
          wx += rim[0] * out;
          wz += rim[1] * out;
          likely = Math.max(likely, 0.9);
        }
      }
      const lakeside = !!(lake && lake.alpine && lake.level < 170);
      if (lakeside) likely = Math.max(likely, 0.6);
      // Palms round an oasis.
      const oasis = biome.id === 'desert' && generator.oasisAt ? generator.oasisAt(wx, wz) : 0;
      if (oasis > 0.2) likely = Math.max(likely, 0.45 * oasis);
      // In dry country, a green strip along the water: trees thick along it, of the kinds that
      // grow by water there.
      const ribbon = trees && DRY.has(biome.id) ? generator.riparianAt(wx, wz) : 0;
      if (ribbon > 0) likely = Math.max(likely, 0.55 * ribbon);
      // (The Black Hills' canyons wooded thick: their floors (brush, aspens and birches), the
      // slopes of fallen rock under the cliffs, the ledges on the cliffs, and along the rims.)
      const bhc = trees && biome.id === 'blackHills' ? generator.bhCanyon(wx, wz) : null;
      const ledgeTree = !!bhc?.ledge;
      if (bhc) {
        if (bhc.cliff && !ledgeTree) continue; // (the bare cliffs)
        const thick = bhc.floor ? 0.85 : bhc.talus ? 0.78 : ledgeTree ? 0.9 : bhc.rim > 0 ? 0.55 + 0.3 * bhc.rim : 0;
        likely = Math.max(likely, thick);
      }
      // How deep in its wood a spot is: at the edge (the trees younger, a fringe of bushes) or in
      // its heart (the big old ones).
      const aged = trees && AGED.has(biome.id);
      const fd = aged ? (biome.id === 'parkland' ? generator.getParklandGrove(wx, wz) : bhc && (bhc.talus || bhc.rim > 0) ? 0.9 : generator.getForestDensity(wx, wz)) : 1; // (a canyon's woods old and tall)
      let sapling = false, fringe = false;
      if (trees && keep > likely) {
        // (Not a full-grown tree here. But round the edge of a wood, a bush of its fringe, or a
        // young tree come up out from it; and in the wood, a sapling in a gap.)
        const edge = aged ? smoothstep(0.12, 0.3, fd) * (1 - smoothstep(0.45, 0.65, fd)) : 0;
        const roll = hash2(gi, gj, seed + 52);
        if (edge > 0 && roll < 0.42 * edge * Math.min(1, trees.density * 2.5)) {
          if (biome.id === 'parkland' || roll < 0.14 * edge) sapling = true;
          else fringe = true;
        } else if (aged && likely > 0.12 && roll < 0.22 * likely) sapling = true;
        else if (biome.id === 'blackHills' && roll < 0.5) fringe = true; // (the Black Hills' brush, everywhere under and between the pines)
        else continue;
      }
      if (!trees) continue;
      if (generator.mushroomIslandAt?.(wx, wz) > 0.4) continue; // (a mushroom island grows giant mushrooms instead: see MushroomIslandLayer)
      if (generator.petrifiedAt?.(wx, wz) > 0.45) continue;
      if (generator.alpineMeadowAt?.(wx, wz) > 0.45 && keep > 0.02) continue; // (an alpine meadow: open grass, a lone tree at most) // (a petrified forest: its trees all stone: see WonderLayer)
      // (A meteor crater: none in its bowl or on its rim, few on the blasted ground round it, more further out.)
      const mc = generator.meteorCraterAt?.(wx, wz, 2.6);
      if (mc && (mc.d < mc.r * 1.25 || keep > (mc.d / mc.r - 1.25) / 1.35)) continue;
      // (A coral atoll's islets: coconut palms, leaning out over the sand.)
      const atoll = generator.atollAt?.(wx, wz) > 0.5;
      if (atoll && keep > 0.35) continue;
      if (biome.id === 'desert' && oasis <= 0.2 && generator.getFeatures(wx, wz).erg > 0.3) continue; // nothing grows in a dune sea
      if (biome.id === 'volcanic' && hash2(gi, gj, seed + 15) < 0.92 * generator.getVolcanic(wx, wz).cone) continue; // cinder cones are nearly bare
      if (biome.id === 'volcanic' && generator.onSinter(wx, wz)) continue; // nor on a hot spring's crust
      if (generator.onLiveLava?.(wx, wz)) continue; // nor on a lava flow
      if (generator.blastAt && (biome.id === 'volcanic' || biome.id === 'temperate' || biome.id === 'pine' || biome.id === 'smoky') && hash2(gi, gj, seed + 17) < 0.9 * generator.blastAt(wx, wz)) continue; // (blasted bare round a volcano that blew apart: only a few have grown back)
      if (biome.id === 'blackHills' && generator.getFormation(wx, wz) > 3) continue; // nor up on the granite spires and domes
      // (Nor in or under the great boulders, nor right up against them.)
      if (generator.bareRockAt && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => generator.bareRockAt(wx + dx, wz + dz))) continue;
      if (generator.landmarks?.nearFalls(wx, wz, 3.5)) continue; // nor in the falls' pools, nor right at their edge
      if (generator.landmarks?.sinkholeBare(wx, wz)) continue; // nor on a jungle sinkhole's walls, nor in its pools
      // Open plains are treeless: grass as far as you can see.
      // (But for a copse here and there, and the odd lone tree: see plainsCopse.)
      if (biome.id === 'temperate' && hash2(gi, gj, seed + 16) < smoothstep(0.1, 0.45, generator.getPlainness(wx, wz)) * (0.97 - 0.97 * smoothstep(0.1, 0.4, generator.plainsCopse?.(wx, wz) ?? 0))) continue;
      if (crowded(gi, gj, likely)) continue;
      if (onRock(wx, wz, i, j)) continue;
      // (Nor up through a great fallen trunk lying across a boulder.)
      if (biome.id === 'rainforest' && underLean(wx, wz)) continue;

      const ground = groundHeightAt(lx, lz);
      // (In a wetland trees grow down to the water, and dead ones stand
      // drowned in the shallows.)
      const marsh = biome.id === 'wetland' || biome.id === 'mangrove';
      if (!(ground >= seaLevel + (marsh ? -0.8 : 1.2))) continue; // outside the chunk, in water or over a cave mouth
      if (generator.caves.field.nearEntrance(wx, wz, 3)) continue; // keep cave entrances clear
      if (!willowHere && generator.rivers.at(wx, wz, 1.5)) continue; // nor in a river or right on its bank (a willow excepted: it leans out over the water)
      // How high and how steep, from the land itself rather than this level
      // of detail's mesh (far off, its big triangles can pass metres above
      // or below the ground on a mountainside), so trees don't come and go
      // as you approach.
      const hx0 = generator.getHeight(wx - 2, wz), hx1 = generator.getHeight(wx + 2, wz);
      const hz0 = generator.getHeight(wx, wz - 2), hz1 = generator.getHeight(wx, wz + 2);
      const land = (hx0 + hx1 + hz0 + hz1) / 4;
      // Nothing but cacti grows on sand (beaches included).
      const colourHeight = land + generator.getColorJitter(wx, wz);
      if (biome.id !== 'desert' && biome.id !== 'cactusBloom' && !marsh && colourHeight < 7) continue;
      // Nor on bare rock: the grey band up the mountains, and faces
      // steep enough to show rock (the same test the ground's colour
      // uses). Steep slopes that are still green keep their trees.
      const gradX = (hx1 - hx0) / 4;
      const gradZ = (hz1 - hz0) / 4;
      const upness = 1 / Math.sqrt(1 + gradX * gradX + gradZ * gradZ);
      const r = hash2(gi, gj, seed + 12);
      const cliff = 1 - smoothstep(0.5, 0.72, upness);
      // (The Smoky Mountains are wooded right over their tops: no bare
      // rock band and no tree line there, only thinner woods up high, half
      // as thick on the highest tops.)
      const smoky = biome.id === 'smoky';
      // (A jungle range's mountains: jungle thick up their lower slopes, as a jungle is, thinning higher up,
      // their steeper faces bare.)
      const jungleMtn = biome.id === 'jungleMountains';
      // (Bristlecones: the trees of the heights, up to the very tops of their white mountains.)
      const bristle = biome.id === 'bristlecone';
      if (!rim && !ledgeTree && r < Math.max(jungleMtn ? 1 - smoothstep(0.7, 0.86, upness) : cliff, lakeside || smoky ? 0 : jungleMtn ? smoothstep(170, 215, colourHeight) : bristle ? smoothstep(280, 320, colourHeight) : smoothstep(128, 146, colourHeight))) continue;
      // And ever fewer the higher you go (the tree line).
      // (At the treeline itself, among the last trees and above them: krummholz, beaten down by the wind.)
      const treeline = !smoky && !jungleMtn && (biome.id === 'pine' || biome.id === 'temperate' || biome.id === 'cascades') ? smoothstep(100, 128, land) * (1 - smoothstep(140, 150, colourHeight)) : 0;
      const krumm = treeline > 0 && hash2(gi, gj, seed + 40) < 0.35 * treeline;
      if (!krumm && !lakeside && !bhc && hash2(gi, gj, seed + 13) < (bristle ? 0.4 * smoothstep(150, 300, land) : smoky ? 0.5 * smoothstep(120, 200, land) : jungleMtn ? 0.95 * smoothstep(95, 175, land) : smoothstep(85, 150, land) * 0.9)) continue;

      // Too steep for roots? (height change per metre)
      if (!rim && !ledgeTree && Math.abs(gradX) + Math.abs(gradZ) > 1.5) continue;

      // Pick a species that is happy at this height (edges blurred a bit).
      // In a birch wood (or aspen stand) the `grove` species take over.
      const h = land + (hash2(gi, gj, seed + 3) - 0.5) * 16;
      const grove = trees.species.some((s) => s.grove) ? generator.getGrove(wx, wz) : 0;
      const weight = (s) => s.weight * (s.grove ? 1 + 14 * grove : 1 - 0.85 * grove);
      let total = 0;
      for (const s of trees.species) if (h >= s.minHeight && h <= s.maxHeight) total += weight(s);
      if (total === 0) continue;
      let pick = (hash2(gi, gj, seed + 50) < 0.2 ? hash2(gi, gj, seed + 4) : grovePick(wx, wz)) * total;
      let species = null;
      for (const s of trees.species) {
        if (h < s.minHeight || h > s.maxHeight) continue;
        pick -= weight(s);
        if (pick <= 0) {
          species = s;
          break;
        }
      }
      species ??= trees.species[trees.species.length - 1];
      // (Two or three to a stretch of bank, among the other trees there.)
      if (willowHere) species = { type: 'weepingWillow' };
      if (krumm) species = { type: 'krummholz' };
      if (rim) {
        const q = hash2(gi, gj, seed + 41);
        species = { type: q < 0.32 ? 'cliffVines' : q < 0.62 ? 'jungleCanopy' : q < 0.8 ? 'junglePalm' : 'bush' };
      }
      if (oasis > 0.2) species = { type: hash2(gi, gj, seed + 17) < 0.8 ? 'junglePalm' : 'dryBush' };
      if (atoll) species = { type: hash2(gi, gj, seed + 17) < 0.85 ? 'junglePalm' : 'bush' };
      // (Along the water in dry country, the trees that grow by water there.)
      if (ribbon > 0.25 && !oasis && hash2(gi, gj, seed + 53) < 0.85 * ribbon) {
        const list = RIPARIAN[biome.id];
        let q = hash2(gi, gj, seed + 54);
        species = { type: list[list.length - 1][0] };
        for (const [type, wgt] of list) if ((q -= wgt) <= 0) {
          species = { type };
          break;
        }
      }
      // (The Black Hills' canyons, as Spearfish Canyon: along the creek a tangle of brush, bare
      // stems and young trees of every size, dead white snags among them, aspens and paper birches;
      // up the slopes of fallen rock the ponderosa pines, dense, with aspen patches; pines on the
      // cliffs' ledges and along the rims. Elsewhere in the hills brush all through the woods.)
      if (bhc && !willowHere) {
        const k = hash2(gi, gj, seed + 58), patch = hash2(Math.floor(wx / 45), Math.floor(wz / 45), seed + 64) < 0.3; // (an aspen patch)
        let pickType = null;
        if (bhc.floor) {
          const near = bhc.creek < 0.75;
          pickType = near
            ? k < 0.27 ? 'brush' : k < 0.42 ? 'bareBrush' : k < 0.48 ? 'whiteSnag' : k < 0.72 ? 'aspen' : k < 0.9 ? 'birch' : 'bush'
            : k < 0.35 ? 'aspen' : k < 0.55 ? 'birch' : k < 0.75 ? 'pine' : k < 0.9 ? 'brush' : 'bareBrush';
          if (near && (k >= 0.48 && k < 0.9) && hash2(gi, gj, seed + 65) < 0.4) sapling = true; // (young ones of every size)
        } else if (bhc.talus) pickType = patch ? (k < 0.7 ? 'aspen' : k < 0.85 ? 'birch' : 'pine') : k < 0.8 ? 'pine' : k < 0.9 ? 'aspen' : 'brush';
        else if (ledgeTree) pickType = 'pine';
        else if (bhc.rim > 0) pickType = patch && k < 0.6 ? 'aspen' : 'pine';
        if (pickType) {
          species = { type: pickType };
          if (SHRUBS.has(pickType) || pickType === 'whiteSnag') sapling = false;
          fringe = false;
        } else if (fringe || (sapling && hash2(gi, gj, seed + 59) < 0.6)) species = { type: hash2(gi, gj, seed + 60) < 0.65 ? 'brush' : 'bareBrush' }, (sapling = false), (fringe = true);
      }
      // (The fringe of a wood: its bushes. A sapling: a young tree of the grove's own kind.)
      if (fringe && !species.type.endsWith('rush')) {
        const kinds = FRINGE[biome.id] ?? ['bush'];
        species = { type: kinds[Math.floor(hash2(gi, gj, seed + 55) * kinds.length)] };
      }
      if (sapling && (SHRUBS.has(species.type) || willowHere || rim || oasis > 0.2 || atoll)) continue;
      // Round an awake volcano: nothing on its cone, and only dead trees
      // (burnt snags, dead pines) down its foot and beside its lava flows.
      const scorch = generator.scorchAt ? generator.scorchAt(wx, wz) : 0; // (whatever country it's burnt into)
      if (scorch >= 2) continue;
      if (scorch >= 1) species = { type: hash2(gi, gj, seed + 26) < 0.6 ? 'charredSnag' : 'deadPine' };
      // (No cherry trees in or at the edge of a jungle, in the lowlands or up its mountains: none there at all.)
      if (species.type === 'cherryBlossom' || species.type === 'cherryRound') {
        const w = generator.getBiomeWeights(wx, wz, {});
        if ((w.jungle ?? 0) + (w.jungleMountains ?? 0) + (w.monsoon ?? 0) > 0.02) continue;
      }
      // Thickets of bamboo along the jungle's edges.
      if (biome.id === 'jungle' || biome.id === 'temperate' || biome.id === 'wetland') {
        const j = generator.getBiomeWeights(wx, wz, {}).jungle;
        if (j > 0.05 && j < 0.75 && hash2(gi, gj, seed + 18) < 0.8 * Math.sin(Math.PI * (j - 0.05) / 0.7)) species = { type: 'bamboo' };
      }
      // (Only cypresses, mangroves and dead trees stand out in the water.)
      if (marsh && ground < seaLevel + 0.4 && !IN_WATER.has(species.type)) continue;
      // (Cacti thin out towards a desert's edges: few where it meets the savanna.)
      if ((species.type === 'cactus' || species.type === 'smallCactus') && hash2(gi, gj, seed + 19) > smoothstep(0.55, 0.97, generator.getBiomeWeights(wx, wz, {}).desert)) continue;
      // (On a mangrove coast the mangroves keep to the water's edge and the
      // shallows; the drier ground between is open salt grass.)
      if (biome.id === 'mangrove' && species.type === 'mangrove' && ground > seaLevel + 1.3) continue;

      // (In an ancient oak wood, its oaks huge: old, wide-crowned, far apart.)
      // (And its age: a sapling small; out at a wood's edge younger and smaller, in its heart the
      // oldest and biggest.)
      const age = sapling ? 0.3 + 0.22 * hash2(gi, gj, seed + 56) : aged && !SHRUBS.has(species.type) ? 0.72 + 0.5 * smoothstep(0.3, 0.85, fd) : 1;
      const size = age * (0.75 + hash2(gi, gj, seed + 5) * 0.6) * treeScale * (biome.id === 'oakwood' && species.type === 'oak' ? 1.9 + 0.5 * hash2(gi, gj, seed + 33) : species.type === 'jacaranda' ? 1.2 + 0.3 * hash2(gi, gj, seed + 33) : 1);
      const warm = warmAt(wx, wz);
      if (species.type === 'bamboo') {
        // A thicket: a clump of separate canes, each of its own height and lean.
        const list = (placed.bamboo ??= []);
        // (In the bamboo forest, tall bamboo: canes standing each on its own, a metre or two apart.)
        const giant = biome.id === 'bamboo' || biome.id === 'bambooGorge' ? 1 : 0;
        const canes = giant ? 2 + Math.floor(hash2(gi, gj, seed + 19) * 2) : 5 + Math.floor(hash2(gi, gj, seed + 19) * 5);
        for (let c = 0; c < canes; c++) {
          const a = hash2(gi + c * 17, gj, seed + 20) * Math.PI * 2, d = c ? (giant ? 1.2 + 1.6 * hash2(gi, gj + c * 17, seed + 21) : 0.3 + 1.1 * hash2(gi, gj + c * 17, seed + 21)) : 0;
          const cx = lx + Math.cos(a) * d, cz = lz + Math.sin(a) * d;
          const cs = (0.8 + 0.4 * hash2(gi + c, gj - c, seed + 22)) * treeScale * (1 + 0.2 * giant);
          list.push({
            x: cx, y: ground - 0.2, z: cz, s: cs * 0.9, sy: cs * (0.7 + 0.45 * hash2(gi - c, gj + c, seed + 23)) * (1 + 0.3 * giant),
            rot: a + (hash2(gi + c, gj + c, seed + 24) - 0.5) * 1.2, shade: hash2(gi + c * 3, gj, seed + 25),
            leanX: Math.cos(a) * 0.03 - gradX * 0.1, leanZ: Math.sin(a) * 0.03 - gradZ * 0.1, warm,
          });
        }
        continue;
      }
      // (A willow on the bank turned to lean out over the water: towards where the water is nearest.)
      let toWater = rim;
      // (Out over the edge: the trees well over it, the vines hanging straight.)
      const overLean = rim ? (species.type === 'cliffVines' ? 0 : 0.3) : 0.12;
      if (species.type === 'weepingWillow') {
        const e = 2.5, dAt = (px, pz) => {
          const w = generator.rivers.at(px, pz, 30);
          return w ? w.d - w.water : 99;
        };
        const gx = dAt(wx + e, wz) - dAt(wx - e, wz), gz = dAt(wx, wz + e) - dAt(wx, wz - e), gl = Math.hypot(gx, gz);
        if (gl > 0.05) toWater = [-gx / gl, -gz / gl];
      }
      (placed[species.type] ??= []).push({
        x: lx,
        // Sink the base a little so trunks never float on sloped faces: more
        // the steeper it is, so the downhill side of the trunk's foot is in the ground too.
        y: ground - 0.3 * size - Math.min(1.5, Math.hypot(gradX, gradZ) * (0.4 * size + 0.25)),
        z: lz,
        s: size,
        sy: size * (0.85 + hash2(gi, gj, seed + 6) * 0.35),
        // (Its own x axis lies along (cos rot, -sin rot): a willow's lean is along it.)
        // (Krummholz all streaming the one way, with the prevailing wind.)
        rot: toWater ? Math.atan2(-toWater[1], toWater[0]) + (hash2(gi, gj, seed + 33) - 0.5) * 0.5 : species.type === 'krummholz' ? 0.7 + (hash2(gi, gj, seed + 7) - 0.5) * 0.5 : hash2(gi, gj, seed + 7) * Math.PI * 2,
        shade: hash2(gi, gj, seed + 8),
        // No tree grows perfectly straight: a small random lean, plus a
        // lean downhill on slopes (up to about 12 degrees).
        leanX: (hash2(gi, gj, seed + 9) - 0.5) * 0.08 - (rim ? 0 : gradX * 0.16) + (toWater ? toWater[0] * overLean : 0),
        leanZ: (hash2(gi, gj, seed + 10) - 0.5) * 0.08 - (rim ? 0 : gradZ * 0.16) + (toWater ? toWater[1] * overLean : 0),
        warm,
      });
    }
  }

  return placed;
}

const IN_WATER = new Set(['deadPine', 'cypress', 'mangrove']);

/** The kinds of tree, in a fixed order (far trees are packed by index). */
export const TREE_TYPES = ['pine', 'spruce', 'broadleaf', 'birch', 'poplar', 'maple', 'bush', 'deadPine', 'acacia', 'cactus', 'smallCactus', 'dryBush', 'cypress', 'swampWillow',
  'oak', 'larch', 'silverBirch', 'aspen', 'baobab', 'joshuaTree', 'ocotillo', 'charredSnag', 'treeFern', 'weepingWillow', 'mangrove', 'jungleGiant', 'junglePalm', 'bamboo', 'jungleCanopy',
  'appleTree', 'raspberryBush', 'blueberryBush', 'redwood', 'cherryBlossom', 'cherryRound', 'monsoonTree', 'monsoonSal', 'monsoonFig', 'monsoonFlame', 'monsoonMango', 'krummholz',
  'spinifex', 'termiteMound', 'ghostGum', 'jacaranda', 'bristlecone', 'pricklyPear', 'bloomCactus', 'cliffVines', 'limberPine', 'juniper', 'deadBristlecone', 'sitkaSpruce', 'cedar', 'hemlock', 'alder', 'youngSitka', 'sitkaMossy', 'cedarMossy', 'hemlockMossy',
  'burOak', 'elm', 'cottonwood', 'redCedar', 'sumac', 'dogwood', 'brush', 'bareBrush', 'whiteSnag'];

/**
 * Packs placed trees (see placeTrees) for the far-tree layer: per type, a
 * Float32Array of [x, y, z (world), size, height, turn, shade, warm] per tree.
 */
export function packFarTrees(placed, cx, cz, chunkSize) {
  const out = {};
  const ox = cx * chunkSize, oz = cz * chunkSize;
  for (const [type, list] of Object.entries(placed)) {
    const a = new Float32Array(list.length * 8);
    list.forEach((t, k) => a.set([ox + t.x, t.y, oz + t.z, t.s, t.sy, t.rot, t.shade, t.warm ?? 0], k * 8));
    out[type] = a;
  }
  return out;
}
