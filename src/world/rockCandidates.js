import { hash2 } from '../noise/random.js';
import { leanSites } from './leanLogs.js';

/** How many rock shapes there are of each stone (see RockLayer). */
export const ROCK_SHAPE_COUNT = 5;

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Where rocks can go in a chunk and how they look: everything that
 * doesn't depend on the chunk's mesh (the costly part, sampling the
 * terrain around each spot). Pure (no three.js), so a worker can work it
 * out too; RockLayer caches the lists.
 */
export function rockCandidates(generator, config, cx, cz) {
  const list = [];
  const { chunkSize, seaLevel } = config;
  const spacing = 5;
  const cells = Math.round(chunkSize / spacing);
  const step = chunkSize / cells;
  const x0 = cx * chunkSize;
  const z0 = cz * chunkSize;
  const seed = generator.seed ^ 0x3c6ef372;
  const { snowLine } = generator.getBiome(x0 + chunkSize / 2, z0 + chunkSize / 2);
  // (The lie of the land round about, for how steeply it rises from each
  // spot, from a coarse grid of heights worked out once each (as they're
  // first wanted) and read between: the exact ground's far too slow to
  // look at a dozen times over for every spot.)
  const G = 8, grid = new Map();
  const node = (i, j) => {
    const k = i * 65536 + j;
    let h = grid.get(k);
    if (h === undefined) grid.set(k, (h = generator.getHeight(i * G, j * G)));
    return h;
  };
  const roughHeight = (x, z) => {
    const fx = x / G, fz = z / G, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    return (node(i, j) * (1 - u) + node(i + 1, j) * u) * (1 - v) + (node(i, j + 1) * (1 - u) + node(i + 1, j + 1) * u) * v;
  };
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const gi = cx * cells + i;
      const gj = cz * cells + j;
      const lx = (i + hash2(gi, gj, seed + 1)) * step;
      const lz = (j + hash2(gi, gj, seed + 2)) * step;
      const wx = x0 + lx;
      const wz = z0 + lz;

      // Boulders pile up at the foot of steep mountainsides (rock that
      // fell from above): flattish ground with a steep face rising just
      // uphill. The mountainsides themselves stay clear; a few rocks lie
      // everywhere else, more in the foothills.
      //
      // (Worked out in stages, cheapest first: a spot whose roll is higher
      // than any chance it could have is let go before the costly samples
      // of the land around it. The rocks come out just the same.)
      const roll = hash2(gi, gj, seed);
      const m = generator.getMountainness(wx, wz);
      const foothill = Math.max(0, 1 - Math.abs(m - 0.45) / 0.35);
      // Black Hills: granite boulders heaped up the steep granite, and
      // strewn among the pines; the flatter valley floors between kept
      // mostly open, the way the deer and the bison go.
      const bw = generator.getBiomeWeights(wx, wz, {});
      const granite = bw.blackHills;
      // Redwood forests: mossy boulders and stones here and there among the giants.
      // (The temperate rainforest: only a few, its floor deep in moss and ferns, not stones.)
      const red = bw.redwood + 0.25 * (bw.rainforest ?? 0);
      // Round a volcano that blew itself apart: a vast field of the
      // boulders and rocks it threw out, black and brown.
      const blast = bw.volcanic + bw.temperate + bw.pine + bw.smoky > 0.3 && bw.desert < 0.5 ? generator.blastAt(wx, wz) : 0;
      // Dry country and mesas: sandstone rocks, not grey stone.
      const { mesa, erg, escarp } = generator.getFeatures(wx, wz);
      if (erg > 0.3) continue; // no rocks in a dune sea, just sand
      const land = generator.getHeight(wx, wz);
      // Wetlands are soft mud and grass: few stones.
      // (And the volcanic highlands: rock heaped on their rocky ground,
      // hardly any out on the native grass.)
      const soft = (1 - 0.85 * bw.wetland) * (1 - 0.75 * (bw.rainforest ?? 0)) * (bw.volcanic > 0.05 ? 1 + bw.volcanic * (2.2 * generator.getVolcanicRocky(wx, wz) - 0.8) : 1);
      // Stones along river banks, on the mud just beside the water.
      const river = generator.rivers.at(wx, wz, 3.5);
      const bank = river && river.d > river.water + 0.4 ? 1 : 0;
      // (Some lakes and ponds, about one in three, have rocky shores: boulders
      // heaped all round their banks and tumbled into the shallows.)
      const lk = generator.rivers.at(wx, wz, 12);
      const rockyLake = lk && (lk.pond || lk.big) && !lk.hot && lk.d > lk.water - 1.6 && lk.d < lk.water + (lk.cliffs ? 10 : 7) && (lk.cliffs || hash2(Math.floor(wx / 260), Math.floor(wz / 260), seed + 77) < 0.33) ? (lk.cliffs ? 1.3 : 1) * (1 - smoothstep(3, lk.cliffs ? 10 : 7, lk.d - lk.water)) : 0;
      // (A lake's island: rocks among its grass and trees, boulders round its shore.)
      const isle = lk && lk.pond ? generator.rivers.islandAt?.(wx, wz) ?? 0 : 0;
      const greatLake = lk && lk.cliffs ? 1 : 0; // (a great alpine lake: great boulders fallen from its cliffs)
      // Flat, bare stone high in the mountains: strewn with boulders
      // and rubble, so it's never a dead plain.
      const jitter = generator.getColorJitter(wx, wz);
      const colourHeight = land + jitter;
      const bare = smoothstep(132, 150, colourHeight) * (1 - smoothstep(snowLine - 20, snowLine - 8, colourHeight));
      const cliffy = m > 0.05 || Math.max(m, mesa, escarp, granite) > 0.05;
      const shoreMax = land < seaLevel + 5.5 ? 1.4 : 0;
      // Round the volcanoes: black basalt blocks heaped along the lava and
      // round the craters.
      let lavaRock = 0, strewn = 0, toe = 0;
      if (bw.volcanic > 0.2) {
        const v = generator.getVolcanic(wx, wz);
        lavaRock = 0.7 * Math.max(v.lava, 0.8 * v.crater) * bw.volcanic;
        // Thick along both sides of a live flow, all over a dead volcano,
        // and heaped where a flow ends: black lava rock and boulders.
        // (However soft the ground about: thick, whatever it's like.)
        toe = v.toe;
        strewn = Math.max(0.9 * v.flowSide, 0.6 * v.dead, 1.6 * v.toe);
      }
      // Big boulders fallen into the water at the foot of a cliff that
      // rises straight out of it (sea cliffs, lake cliffs). (Only looked
      // for where the roll could still win.)
      let surf = 0;
      const base = (0.025 + 0.2 * foothill + (cliffy ? 0.95 : 0) + 0.45 * bank + 0.55 * bare + 0.6 * shoreMax + 0.9 * granite + 0.16 * red + 1.1 * blast + lavaRock) * soft + strewn + 0.9 * rockyLake;
      // (Under a sea cliff they always lie there, all along its foot.)
      if (land < seaLevel + 1 && land > seaLevel - 9 && roll <= base + 1) {
        // (A quick look first: is there high ground close by at all?)
        let rise = 0;
        for (let k = 0; k < 4; k++) rise = Math.max(rise, (generator.getHeight(wx + (k === 0 ? 20 : k === 1 ? -20 : 0), wz + (k === 2 ? 20 : k === 3 ? -20 : 0)) - seaLevel) / 20);
        if (rise < 0.3) rise = 0;
        for (let k = 0; k < 8 && rise > 0 && rise < 0.9; k++) {
          const a = (k / 8) * Math.PI * 2 + 0.5;
          for (const d of [8, 16, 26]) rise = Math.max(rise, (generator.getHeight(wx + Math.cos(a) * d, wz + Math.sin(a) * d) - seaLevel) / d);
        }
        surf = rise > 0.45 ? smoothstep(0.45, 0.9, rise) * (0.7 + 0.3 * smoothstep(0.1, 0.4, generator.getSeaCliff(wx, wz))) : 0;
        // (Round an island's cliffs, great heaps of fallen rock.)
        if (surf > 0 && generator.islandAt(wx, wz) > 0.2) surf = Math.min(1.6, surf * 1.8 + 0.2);
      }
      if (roll > (0.025 + 0.2 * foothill + (cliffy ? 0.95 : 0) + 0.45 * bank + 0.55 * bare + 0.6 * shoreMax + 0.9 * granite + 0.16 * red + 1.1 * blast + lavaRock) * soft + strewn + surf + 0.9 * rockyLake) continue;

      const gx = (generator.getHeight(wx + 2, wz) - generator.getHeight(wx - 2, wz)) / 4;
      const gz = (generator.getHeight(wx, wz + 2) - generator.getHeight(wx, wz - 2)) / 4;
      const slope = Math.hypot(gx, gz);
      if (slope > 0.55 + 0.6 * rockyLake + 0.4 * granite + 1.5 * surf + 0.5 * blast + 0.4 * strewn) continue;
      const flat = 1 - smoothstep(0.2, 0.45, slope);
      const heap = granite * (0.4 + 0.6 * smoothstep(0.2, 0.7, slope));
      if (roll > (0.025 + 0.2 * foothill * flat + (cliffy ? 0.95 * flat : 0) + 0.45 * bank + 0.55 * bare * flat + 0.6 * shoreMax + 0.9 * heap + 0.16 * red + 1.1 * blast + lavaRock) * soft + strewn + surf + 0.9 * rockyLake) continue;
      const dry = (bw.desert + bw.savanna > 0.5 || mesa > 0.1) && (bw.cascades ?? 0) < 0.3; // (the Cascades' rocks dark basalt, even at the edge of the dry country)
      let foot = 0, cliff = 0;
      if (flat > 0 && cliffy) {
        let rise = 0;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.3;
          for (const d of [16, 32]) rise = Math.max(rise, (roughHeight(wx + Math.cos(a) * d, wz + Math.sin(a) * d) - land) / d);
        }
        // Mesas shed only a scattering of rock, not great heaps.
        const shed = 1 - 0.8 * mesa;
        foot = smoothstep(0.3, 0.6, rise) * flat * shed;
        cliff = smoothstep(0.75, 1.3, rise) * flat * shed; // under a cliff: the biggest heaps
      }
      const stony = bare * flat;
      // Shores: rock outcrops on beaches and lake edges, stones along the rest of a lake's edge.
      const shore = land < seaLevel + 5.5 ? generator.getShore(wx, wz, land) : null;
      const shoreRock = shore ? (shore.kind === 'rock' ? (shore.ocean ? 1.4 : 1) : shore.ocean ? 0 : 0.08) * Math.max(shore.fade, 0.6) : 0;
      // Open grassy plains: only the odd stone.
      const plain = generator.getPlainness(wx, wz);
      const chance = ((0.025 + 0.2 * foothill * flat) * (1 - 0.8 * plain) + 0.75 * foot + 0.2 * cliff + 0.25 * bank + 0.55 * stony + 0.6 * shoreRock + 0.9 * granite * (0.12 + 0.88 * smoothstep(0.2, 0.7, slope)) + 0.16 * red + 1.1 * blast + lavaRock) * soft + strewn + surf + 0.9 * rockyLake + (isle > 0 ? 0.35 + 0.5 * (1 - isle) : 0);
      // (And on open grassland, plains and meadows, 70% fewer again.)
      const open = bw.temperate > 0.5 ? Math.max(plain, bw.temperate * (1 - smoothstep(0.45, 0.6, generator.getForestDensity(wx, wz))) * (1 - smoothstep(0.3, 0.5, foothill))) : 0;
      if (roll > chance * (1 - 0.7 * open * (1 - Math.max(rockyLake, isle > 0 ? 1 : 0)))) continue;

      // (In a Black Hills canyon: the fallen rock lies heaped on the slopes at the foot of the
      // walls, not out over the floor: there, only a stone or two, near the walls.)
      if (granite > 0.3) {
        const cy = generator.bhCanyon(wx, wz);
        if (cy.floor && (cy.creek < 0.75 || hash2(gi, gj, seed + 33) > 0.2)) continue;
      }
      const r = hash2(gi, gj, seed + 3);
      const boulder = surf > 0 || r < lavaRock || r < 0.75 * rockyLake || r < 0.45 * (isle > 0 ? 1 : 0) || r < (bank ? 0.12 : 0.1 + 0.15 * foothill + 0.7 * foot + 0.2 * cliff + 0.45 * stony + (shore && shore.kind === 'rock' ? 0.35 : 0) + 0.5 * granite * smoothstep(0.12, 0.45, slope) + 0.4 * red + 0.55 * blast + 0.35 * strewn + 0.4 * toe);
      if (boulder && surf <= 0 && hash2(gi, gj, seed + 31) < 0.3 * open) continue; // (and a third fewer boulders out on the grassland)
      if (generator.caves.field.nearEntrance(wx, wz, 1.5)) continue; // keep cave entrances clear
      if (generator.nearTidePool?.(wx, wz)) continue; // and tide pools
      if (!bank && generator.rivers.at(wx, wz, 1)) continue; // and rivers
      if (generator.landmarks?.nearFalls(wx, wz, 1.5)) continue; // nor in the falls' pools and notches
      if ((lavaRock > 0 || strewn > 0) && generator.onLiveLava?.(wx, wz)) continue; // and a live lava flow
      let size = boulder ? 1.3 + 1.2 * greatLake + hash2(gi, gj, seed + 4) * (1.6 + 2.6 * greatLake + 1.2 * foothill + 3.2 * foot + 2.5 * cliff + 2.2 * stony + 2.5 * granite + 1.2 * red + 3.5 * blast + 1.2 * strewn) * (bank && !rockyLake ? 0.4 : 1) : (0.25 + hash2(gi, gj, seed + 4) * 0.6) * (bank ? 1.4 : 1);
      // (Fallen into the water: big enough to stand out of it.)
      if (surf > 0) size = Math.max(size, 2.2 + hash2(gi, gj, seed + 12) * 3.2, (seaLevel - land) * 0.9);
      const sx = size * (0.8 + hash2(gi, gj, seed + 5) * 0.5);
      // Big fallen boulders stand chunkier and taller.
      const sy = size * (0.55 + hash2(gi, gj, seed + 6) * 0.45 + (boulder ? 0.35 * Math.max(foot, cliff) : 0));
      const sz = size * (0.8 + hash2(gi, gj, seed + 7) * 0.5);
      list.push({
        lx, lz, wx, wz, jitter, boulder, slope, sx, sy, sz, surf: surf > 0,
        rx: (hash2(gi, gj, seed + 8) - 0.5) * 0.5,
        ry: hash2(gi, gj, seed + 9) * Math.PI * 2,
        rz: (hash2(gi, gj, seed + 10) - 0.5) * 0.5,
        shape: Math.floor(hash2(gi, gj, seed + 11) * ROCK_SHAPE_COUNT) + (blast > 0.15 ? 3 * ROCK_SHAPE_COUNT : bw.volcanic > 0.5 || strewn > 0.1 ? 2 * ROCK_SHAPE_COUNT : dry ? ROCK_SHAPE_COUNT : 0),
      });
    }
  }
  // The beds of the cold mountain lakes: strewn thick with smooth, rounded,
  // water-worn stones, cobbles to boulders, more of them in the shallows
  // round the shore where the ice and the waves have rolled them in.
  {
    let alpine = false;
    for (let j = 0; j <= 4 && !alpine; j++) for (let i = 0; i <= 4 && !alpine; i++) {
      const w = generator.rivers.at(x0 + Math.min(chunkSize - 0.01, (i * chunkSize) / 4), z0 + Math.min(chunkSize - 0.01, (j * chunkSize) / 4), 8);
      if (w && w.pond && (w.alpine || w.cliffs)) alpine = true;
    }
    if (alpine) {
      const G = 2.6, n = Math.round(chunkSize / G), s2 = seed + 900;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const gi = cx * n + i, gj = cz * n + j, roll = hash2(gi, gj, s2);
          const lx = (i + hash2(gi, gj, s2 + 1)) * G, lz = (j + hash2(gi, gj, s2 + 2)) * G;
          const wx = x0 + lx, wz = z0 + lz;
          const w = generator.rivers.at(wx, wz, 0);
          if (!w || !w.pond || !(w.alpine || w.cliffs)) continue;
          // (How far in from its shore: thickest in the shallows, thinner out in the deep middle.)
          const inFrom = w.water - w.d;
          if (inFrom < 0.3 || roll > 0.85 - 0.45 * smoothstep(6, 22, inFrom)) continue;
          const e = 0.6, gx = (generator.getBaseHeight(wx + e, wz) - generator.getBaseHeight(wx - e, wz)) / (2 * e), gz = (generator.getBaseHeight(wx, wz + e) - generator.getBaseHeight(wx, wz - e)) / (2 * e);
          const big = hash2(gi, gj, s2 + 3);
          const size = big < 0.08 ? 1.2 + 1.4 * hash2(gi, gj, s2 + 4) : 0.25 + 0.6 * hash2(gi, gj, s2 + 4) * hash2(gi + 1, gj, s2 + 5) + 0.15;
          list.push({
            lx, lz, wx, wz, jitter: generator.getColorJitter(wx, wz), boulder: big < 0.08, slope: Math.min(0.6, Math.hypot(gx, gz)),
            sx: size * (0.9 + 0.35 * hash2(gi, gj, s2 + 6)), sy: size * (0.75 + 0.2 * hash2(gi, gj, s2 + 7)), sz: size * (0.9 + 0.35 * hash2(gi, gj, s2 + 8)), surf: false,
            rx: (hash2(gi, gj, s2 + 9) - 0.5) * 0.2, ry: hash2(gi, gj, s2 + 10) * Math.PI * 2, rz: (hash2(gi, gj, s2 + 11) - 0.5) * 0.2,
            shape: 4 * ROCK_SHAPE_COUNT + Math.floor(hash2(gi, gj, s2 + 12) * ROCK_SHAPE_COUNT),
          });
        }
      }
    }
  }
  // (The rainforest's boulders that a great fallen trunk lies across: see leanLogs.)
  for (const b of leanSites(generator, config, cx, cz)) {
    list.push({ lx: b.bx - x0, lz: b.bz - z0, wx: b.bx, wz: b.bz, jitter: generator.getColorJitter(b.bx, b.bz), boulder: true, slope: b.slope, sx: b.sx, sy: b.sy, sz: b.sz, surf: false, rx: 0.04, ry: b.ry, rz: -0.03, shape: Math.floor(hash2(Math.round(b.bx), Math.round(b.bz), seed + 50) * ROCK_SHAPE_COUNT), lean: true });
  }
  list.snowLine = snowLine;
  return list;
}
