import { hash2 } from '../noise/random.js';
import { leanSites } from './leanLogs.js';

// Where the small things go on a chunk (wildflowers in the meadows, corals
// on the reefs, the surf bursting on the rocks): worked out by the chunk
// workers (see chunkWorker), so the main thread only has to put the
// pieces together. Each is a plain list; the layers draw them (see
// FlowerLayer, CoralLayer, SeaCoastLayer).

/**
 * The wildflowers in a chunk's meadows (see TerrainGenerator.getMeadow):
 * [x, y, z (chunk-local), size, turn (0..1), colour index, slope x, slope z] for
 * each, flat in a Float32Array; null if there are none.
 */
export function placeFlowers(generator, config, cx, cz, groundHeightAt, colours = 7, blockers = null) {
  if (!generator.getMeadow) return null;
  const size = config.chunkSize, sea = config.seaLevel;
  const x0 = cx * size, z0 = cz * size;
  // (A quick look first: any meadow here at all?)
  let any = 0;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) any = Math.max(any, generator.getMeadow(x0 + (i * size) / 4, z0 + (j * size) / 4), generator.getHighFlowers?.(x0 + (i * size) / 4, z0 + (j * size) / 4) ?? 0, generator.alpineMeadowAt?.(x0 + (i * size) / 4, z0 + (j * size) / 4) ?? 0);
  if (any < 0.05) return null;
  const MEADOW_COLOURS = Math.min(colours, 7), ALPINE = [4, 2, 1, 0]; // (the alpine flowers: gentian blue, white, yellow, purple)
  const G = 1.0, n = Math.round(size / G), seed = generator.seed ^ 0xf10e;
  const surface = { normalY: 1 };
  const list = [];
  let cell = -1, meadow = 0, stream = false, high = 0, heath = 0, alp = 0, sun = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gi = cx * n + i, gj = cz * n + j;
      const keep = hash2(gi, gj, seed);
      if (keep > 0.7) continue;
      const lx = (i + hash2(gi, gj, seed + 1)) * G, lz = (j + hash2(gi, gj, seed + 2)) * G;
      // (The meadow looked up once per 8 m patch.)
      const c = Math.floor(lx / 8) * 64 + Math.floor(lz / 8);
      if (c !== cell) {
        cell = c;
        meadow = generator.getMeadow(x0 + Math.floor(lx / 8) * 8 + 4, z0 + Math.floor(lz / 8) * 8 + 4);
        // (And whether a stream's anywhere near the patch: then each
        // flower is checked against it.)
        // (High in the mountains: the alpine flowers, and on the flatter ground the heather, in great patches.)
        const px = x0 + Math.floor(lx / 8) * 8 + 4, pz = z0 + Math.floor(lz / 8) * 8 + 4;
        alp = generator.alpineMeadowAt?.(px, pz) ?? 0;
        sun = meadow > 0.05 ? generator.sunflowerAt?.(px, pz) ?? 0 : 0; // (one of the sunflower meadows?)
        high = Math.max(generator.getHighFlowers?.(px, pz) ?? 0, alp);
        stream = (meadow > 0.05 || high > 0) && !!generator.rivers?.at(px, pz, 8);
        // (Heather in patches some 20 to 40 m across, scattered: only the noise's peaks.)
        heath = high > 0 ? Math.max(0, Math.min(1, (generator.meadowNoise.noise2D(px * 0.018 + 71, pz * 0.018 - 33) - 0.38) * 3.5)) : 0;
      }
      const isMeadow = keep <= 0.7 * meadow, isHigh = !isMeadow && keep < 0.75 * high;
      if (!isMeadow && !isHigh) continue;
      const y = groundHeightAt(lx, lz, surface);
      if (!(y > sea + 1.5) || surface.normalY < 0.85 || y > 150) continue;
      // (Never up through a boulder or a tree's trunk, nor on the great boulders' bare rock.)
      if (blockers) {
        let hit = false;
        for (let k = 0; k < blockers.length && !hit; k += 3) {
          const dx = x0 + lx - blockers[k], dz = z0 + lz - blockers[k + 1], r = blockers[k + 2] + 0.25;
          if (dx * dx + dz * dz < r * r) hit = true;
        }
        if (hit) continue;
      }
      if (generator.bareRockAt?.(x0 + lx, z0 + lz)) continue;
      if (isHigh) {
        // (Below the bare rock and the snow, on the green high ground: some 60 to 103 m.)
        if (y > 102 || (y < 60 && alp < 0.3)) continue;
        if (stream && generator.rivers.at(x0 + lx, z0 + lz, 2.5)) continue; // (never in a stream, nor right on its bank)
        if (generator.landmarks?.underWater(x0 + lx, z0 + lz, y)) continue; // (nor in a tarn)
        // (Heather on the flatter ground, from 110 m up, in its patches; the alpine flowers on the rest.)
        // (Heather thick in its patches.)
        const heather = y > 70 && surface.normalY > 0.93 && hash2(gi, gj, seed + 6) < heath * 0.7;
        if (!heather && keep > (alp > 0.3 ? 0.75 : 0.3) * high) continue; // (the alpine flowers thinner than a meadow's)
        const tone = generator.meadowNoise.noise2D((x0 + lx) * 0.05, (z0 + lz) * 0.05) * 0.5 + 0.5;
        // (The rest: the stemmed alpine flowers, or, in drifts of their own by the tone, one of the low clumps:
        // moss campion, paintbrush, edelweiss, globeflower. See FlowerLayer.alpineClump.)
        const clump = !heather && hash2(gi, gj, seed + 8) < 0.45;
        const pick = heather ? 7 + Math.floor(hash2(gi, gj, seed + 7) * 3) : clump ? 11 + (Math.floor(tone * 4 + hash2(gi, gj, seed + 9) * 1.3) % 4) : ALPINE[Math.floor((tone * 2 + hash2(gi, gj, seed + 3) * 1.4) % ALPINE.length)];
        list.push(lx, y, lz, heather ? 0.8 + 0.6 * hash2(gi, gj, seed + 4) : clump ? 0.85 + 0.5 * hash2(gi, gj, seed + 4) : 0.4 + 0.25 * hash2(gi, gj, seed + 4), hash2(gi, gj, seed + 5), pick, surface.normalX ?? 0, surface.normalZ ?? 0);
        continue;
      }
      if (stream && generator.rivers.at(x0 + lx, z0 + lz, 1.5)) continue; // (not in a stream, nor right on its bank)
      if (generator.onLiveLava?.(x0 + lx, z0 + lz)) continue; // (nor on a lava flow)
      if (generator.landmarks?.underWater(x0 + lx, z0 + lz, y)) continue; // (nor under a landmark's water)
      // A sunflower meadow: mostly sunflowers, tall (1.4 to 2.5 m), a few of the other flowers among them.
      if (sun > 0.5) {
        if (hash2(gi, gj, seed + 9) < 0.86) {
          if (keep > 0.3 * meadow) continue;
          list.push(lx, y, lz, 1.4 + 1.1 * hash2(gi, gj, seed + 4), hash2(gi, gj, seed + 5), 10, surface.normalX ?? 0, surface.normalZ ?? 0);
          continue;
        }
        if (keep > 0.3 * meadow) continue;
      }
      // A few colours to a patch.
      const tone = generator.meadowNoise.noise2D((x0 + lx) * 0.03, (z0 + lz) * 0.03) * 0.5 + 0.5;
      const pick = Math.floor((tone * 3 + hash2(gi, gj, seed + 3) * 1.6) % MEADOW_COLOURS);
      list.push(lx, y, lz, 0.7 + 0.7 * hash2(gi, gj, seed + 4), hash2(gi, gj, seed + 5), pick, surface.normalX ?? 0, surface.normalZ ?? 0);
    }
  }
  return list.length ? new Float32Array(list) : null;
}

// The kinds of coral and other reef growth, in the order CoralLayer makes
// their shapes.
export const CORAL_KINDS = ['knobs', 'knobsBig', 'fingers', 'staghorn', 'table', 'brain', 'lettuce', 'fan', 'sponge', 'soft'];

// How a reef's patches share out among the kinds (a patch, a few metres
// across, is mostly one kind, as corals of a kind crowd together).
const REEF_MIX = [0.2, 0.1, 0.15, 0.1, 0.08, 0.12, 0.1, 0.06, 0.05, 0.04];
// On bare rocky sea floor: only fans, sponges and soft corals.
const ROCK_MIX = [0, 0, 0, 0, 0, 0.05, 0, 0.4, 0.35, 0.2];

function pickKind(mix, r) {
  let sum = 0;
  for (let k = 0; k < mix.length; k++) {
    sum += mix[k];
    if (r < sum) return k;
  }
  return mix.length - 1;
}

/**
 * The corals on a chunk's reef (see TerrainGenerator.getReef), and the
 * fans and sponges on its rocky sea floor:
 * [kind (see CORAL_KINDS), x, y, z (chunk-local), turn (0..1), size,
 * stretch, colour (0..1), slope x, slope z] for each, flat in a
 * Float32Array; null if there are none.
 */
export function placeCorals(generator, config, cx, cz, groundHeightAt, gridY) {
  const size = config.chunkSize, sea = config.seaLevel;
  let low = Infinity;
  for (const y of gridY) low = Math.min(low, y);
  if (low > sea - 0.6) return null; // no sea here
  const x0 = cx * size, z0 = cz * size;
  const seed = generator.seed ^ 0xc0a2;
  const spacing = 1.25;
  const cells = Math.round(size / spacing);
  const step = size / cells;
  const list = [];
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const gi = cx * cells + i, gj = cz * cells + j;
      const wx = x0 + (i + hash2(gi, gj, seed + 1)) * step, wz = z0 + (j + hash2(gi, gj, seed + 2)) * step;
      const ground = groundHeightAt(wx - x0, wz - z0);
      if (!Number.isFinite(ground) || ground > sea - 0.6) continue;
      const reef = generator.getReef(wx, wz, ground);
      let mix = REEF_MIX;
      if (hash2(gi, gj, seed + 3) > reef * 0.95) {
        // (Off the reef: now and then a fan or a sponge on bare rock.)
        if (ground > sea - 4 || hash2(gi, gj, seed + 9) > 0.025) continue;
        if (generator.getSeaRock(wx, wz) < 0.5) continue;
        mix = ROCK_MIX;
      }
      // The patch it grows in (about five metres across) picks its kind
      // and colour; now and then one of another kind among them.
      const pi = Math.floor(wx / 5 + 0.5 * Math.sin(wz * 0.13)), pj = Math.floor(wz / 5 + 0.5 * Math.sin(wx * 0.13));
      const odd = hash2(gi, gj, seed + 10) < 0.25;
      const kind = pickKind(mix, odd ? hash2(gi, gj, seed + 4) : hash2(pi, pj, seed + 4));
      const colour = odd ? hash2(gi, gj, seed + 8) : hash2(pi, pj, seed + 8);
      // How the ground slopes here: corals on a reef wall lean out from it.
      const dx = groundHeightAt(wx - x0 + 0.6, wz - z0) - groundHeightAt(wx - x0 - 0.6, wz - z0);
      const dz = groundHeightAt(wx - x0, wz - z0 + 0.6) - groundHeightAt(wx - x0, wz - z0 - 0.6);
      const sx = Number.isFinite(dx) ? -dx / 1.2 : 0, sz = Number.isFinite(dz) ? -dz / 1.2 : 0;
      const big = CORAL_KINDS[kind] === 'knobsBig' || CORAL_KINDS[kind] === 'table' ? 1.3 : 1;
      const s = (0.6 + hash2(gi, gj, seed + 5) * 0.9) * big * (0.6 + 0.4 * reef);
      list.push(kind, wx - x0, ground - 0.08, wz - z0, hash2(gi, gj, seed + 6), s, 0.8 + 0.5 * hash2(gi, gj, seed + 7), colour, sx, sz);
    }
  }
  return list.length ? new Float32Array(list) : null;
}

/**
 * The sea floor's plants on a chunk (see SeaweedLayer): seagrass on the
 * sand, sea lettuce and red weed on the rock: [kind (0 seagrass, 1 lettuce,
 * 2 red weed), x, y, z (chunk-local), turn (0..1), colour (0..1), tallness]
 * for each, flat in a Float32Array; null if there are none.
 */
export function placeSeaweed(generator, config, cx, cz, groundHeightAt) {
  const size = config.chunkSize, sea = config.seaLevel;
  const x0 = cx * size, z0 = cz * size;
  // (A quick look first: is any of this chunk under the sea?)
  let any = false;
  for (let j = 0; j <= 4 && !any; j++) for (let i = 0; i <= 4 && !any; i++) {
    const y = groundHeightAt(Math.min(size - 0.01, (i * size) / 4), Math.min(size - 0.01, (j * size) / 4));
    if (y < sea - 0.8) any = true;
  }
  if (!any) return placeLakeWeed(generator, config, cx, cz, groundHeightAt);
  const N = generator.coastNoise, seed = generator.seed ^ 0x5ea9;
  const G = 1.3, n = Math.round(size / G);
  const list = [];
  let oceanAt = null;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gi = cx * n + i, gj = cz * n + j;
      const lx = (i + hash2(gi, gj, seed + 1)) * G, lz = (j + hash2(gi, gj, seed + 2)) * G;
      const y = groundHeightAt(lx, lz);
      if (!Number.isFinite(y)) continue; // (just over the chunk's edge, or over a cave mouth: not here)
      const depth = sea - y;
      if (!(depth > 0.8 && depth < 30)) continue;
      // (The open sea or a sea inlet: not a mountain lake.)
      oceanAt ??= generator.getOceanness(x0 + size / 2, z0 + size / 2);
      if (oceanAt < 0.3) return placeLakeWeed(generator, config, cx, cz, groundHeightAt);
      const wx = x0 + lx, wz = z0 + lz, roll = hash2(gi, gj, seed);
      const rock = generator.getSeaRock(wx, wz);
      let kind = -1;
      let clumps = 1;
      if (rock < 0.35 && depth < 28) {
        // Seagrass meadows, in great patches over the sand, thinning at
        // their edges, down to twenty-odd metres; and here and there
        // whole fields of it, thick and tall, the sand hidden under it.
        const meadow = (N.noise2D(wx * 0.018 + 41, wz * 0.018 - 13) * 0.5 + 0.5) * (1 - smoothstep(22, 28, depth)) * (1 - rock * 2);
        const thick = smoothstep(0.5, 0.7, N.noise2D(wx * 0.007 - 77, wz * 0.007 + 29) * 0.5 + 0.5) * (1 - smoothstep(24, 28, depth)) * (1 - rock * 2.5);
        if (roll < Math.max(smoothstep(0.42, 0.62, meadow) * 0.85, thick)) kind = 0;
        if (thick > 0.3) clumps = 1 + Math.round(thick * 3);
      } else if (rock >= 0.35 && roll < 0.1 * rock) {
        // On the rock: lettuce up in the light, the red and brown weed deeper.
        kind = depth < 10 ? (hash2(gi, gj, seed + 5) < 0.75 ? 1 : 2) : hash2(gi, gj, seed + 5) < 0.25 ? 1 : 2;
      }
      if (kind < 0) continue;
      for (let c = 0; c < clumps; c++) {
        const ox = c ? (hash2(gi + c * 7, gj, seed + 6) - 0.5) * G : 0, oz = c ? (hash2(gi, gj + c * 7, seed + 7) - 0.5) * G : 0;
        const yy = c ? groundHeightAt(lx + ox, lz + oz) : y;
        if (!Number.isFinite(yy)) continue; // (its ground out of this chunk: none of it floating)
        // (The thick fields' grass stands taller.)
        list.push(kind, lx + ox, yy - 0.04, lz + oz, hash2(gi + c, gj, seed + 3), hash2(gi, gj + c, seed + 4), clumps > 1 ? 1.35 : 1);
      }
    }
  }
  return list.length ? new Float32Array(list) : null;
}

/**
 * The weed on the beds of the lakes and ponds (as placeSeaweed's list):
 * pondweed in patches over the mud and silt from the shallows down to some
 * ten metres, thick in places, thinning to nothing; a little brown weed
 * among it. None in the hot springs, nor the crater lakes; less in the cold,
 * clear alpine lakes. Null if none.
 */
function placeLakeWeed(generator, config, cx, cz, groundHeightAt) {
  const rivers = generator.rivers;
  if (!rivers) return null;
  const size = config.chunkSize, x0 = cx * size, z0 = cz * size;
  // (A quick look first: any lake or pond water in this chunk at all?)
  let any = false;
  for (let j = 0; j <= 4 && !any; j++) for (let i = 0; i <= 4 && !any; i++) {
    const w = rivers.at(x0 + Math.min(size - 0.01, (i * size) / 4), z0 + Math.min(size - 0.01, (j * size) / 4), 6);
    if (w && (w.pond || w.big) && !w.hot && !w.crater) any = true;
  }
  if (!any) return null;
  const N = generator.coastNoise, seed = generator.seed ^ 0x1a4e;
  const G = 1.4, n = Math.round(size / G), list = [];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gi = cx * n + i, gj = cz * n + j, roll = hash2(gi, gj, seed);
      if (roll > 0.6) continue;
      const lx = (i + hash2(gi, gj, seed + 1)) * G, lz = (j + hash2(gi, gj, seed + 2)) * G;
      const wx = x0 + lx, wz = z0 + lz;
      const w = rivers.at(wx, wz, 0);
      if (!w || !(w.pond || w.big) || w.hot || w.crater || w.oasis) continue;
      const y = groundHeightAt(lx, lz);
      if (!Number.isFinite(y)) continue;
      const depth = w.level - y;
      if (!(depth > 0.5 && depth < 11)) continue;
      // (In patches, a few metres to a few tens across; thinning as it gets deep and dark.)
      const patch = (N.noise2D(wx * 0.045 + 17, wz * 0.045 - 61) * 0.5 + 0.5) * (1 - smoothstep(6, 11, depth)) * (w.alpine || w.cliffs ? 0.55 : 1);
      if (roll > 0.6 * smoothstep(0.45, 0.7, patch)) continue;
      const kind = hash2(gi, gj, seed + 5) < 0.12 ? 2 : 0;
      const tall = 0.8 + 0.5 * smoothstep(0.6, 0.85, patch);
      list.push(kind, lx, y - 0.04, lz, hash2(gi, gj, seed + 3), hash2(gi, gj, seed + 4), tall);
    }
  }
  return list.length ? new Float32Array(list) : null;
}

/**
 * Where the waves meet rock in a chunk: the foot of the cliffs, the edges
 * of the ledges; each with the way out to sea and how much of a cliff
 * there is: [{ x, z, out: [x, z], rock }].
 */
export function surfSpots(generator, x0, z0, size, sea) {
  const spots = [];
  const S = 6;
  for (let j = 0; j < size / S; j++) {
    for (let i = 0; i < size / S; i++) {
      const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S;
      const h = generator.getBaseHeight(x, z);
      if (h < sea - 0.4 || h > sea + 3.5) continue;
      let out = null;
      for (let k = 0; k < 8 && !out; k++) {
        const a = (k / 8) * Math.PI * 2;
        if (generator.getBaseHeight(x + Math.cos(a) * 5, z + Math.sin(a) * 5) < sea - 1) out = [Math.cos(a), Math.sin(a)];
      }
      if (!out || generator.getOceanness(x, z) < 0.5) continue;
      const rock = Math.max(generator.getSeaCliff(x, z), 0.3);
      if (hash2(Math.floor(x), Math.floor(z), 0x5a1f) > 0.35 + 0.5 * rock) continue;
      // How open to the sea it is: of a ring of ways out across the water,
      // how many run on four hundred metres without meeting land. (A cove
      // or an inlet shut in by the land all round lies still: no swell
      // reaches it to break, but in a storm.)
      let open = 0;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
        let clear = 0;
        for (let d = 40; d <= 400; d += 40) {
          if (generator.getBaseHeight(x + cx * d, z + cz * d) > sea - 0.2) break;
          clear = d;
        }
        open += clear >= 400 ? 1 : clear / 800;
      }
      spots.push({ x, z, out, rock, open: open / 12 });
    }
  }
  return spots;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * The fallen logs and old stumps on a chunk's woodland floor: { pieces, solid }.
 * `pieces`: [kind (0 a log, 1 a stump), x, y, z (chunk-local), turn,
 * tilt, scale x, y, z] for each, flat; `solid` as LogLayer keeps them, to
 * be walked on. Null if there are none.
 */
export function placeLogs(generator, config, cx, cz, groundHeightAt, boulders = null) {
  const size = config.chunkSize, sea = config.seaLevel;
  const x0 = cx * size, z0 = cz * size;
  const G = 9, n = Math.round(size / G), seed = generator.seed ^ 0x106;
  const pieces = [], solid = [];
  // (Never through a boulder, nor a great boulder: a log from (ax, az) to
  // (bx, bz) of radius r, clear of them all, but for the one at `skip`.)
  const clear = (ax, az, bx, bz, r, skip = null) => {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    if (boulders) for (let k = 0; k < boulders.length; k += 3) {
      const px = boulders[k], pz = boulders[k + 1];
      if (skip && Math.abs(px - skip[0]) < 0.6 && Math.abs(pz - skip[1]) < 0.6) continue;
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2));
      if (Math.hypot(ax + dx * t - px, az + dz * t - pz) < boulders[k + 2] + r * 0.8) return false;
    }
    for (let k = 0; k <= 4; k++) if (generator.greatBoulderAt?.(ax + (dx * k) / 4, az + (dz * k) / 4)) return false;
    return true;
  };
  // The rainforest's great trunks lying across boulders, one end up on the rock (see leanLogs).
  for (const b of leanSites(generator, config, cx, cz)) {
    if (!clear(b.ux, b.uz, b.lx, b.lz, b.r, [b.bx, b.bz])) continue;
    const { cU, cL } = b; // (its middle line at each end: see leanLogs)
    const len = Math.hypot(b.lx - b.ux, b.lz - b.uz);
    const dx = (b.lx - b.ux) / len, dz = (b.lz - b.uz) / len, a = Math.atan2(-dz, dx); // (its far end, along +a, the foot)
    const mx = (b.ux + b.lx) / 2, mz = (b.uz + b.lz) / 2, Y = (cU + cL) / 2 - 0.9 * b.r;
    pieces.push(0, mx - x0, Y, mz - z0, a, Math.atan2(cL - cU, len), len, b.r * 2, b.r * 2);
    solid.push(0, mx, Y, mz, len, b.r, a, (cL - cU) / len);
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gi = cx * n + i, gj = cz * n + j;
      const keep = hash2(gi, gj, seed);
      if (keep > 0.36) continue;
      const lx = (i + 0.15 + 0.7 * hash2(gi, gj, seed + 1)) * G, lz = (j + 0.15 + 0.7 * hash2(gi, gj, seed + 2)) * G;
      const wx = x0 + lx, wz = z0 + lz;
      const w = generator.getBiomeWeights(wx, wz, {});
      const woods = w.temperate * generator.getForestDensity(wx, wz) * (1 - 0.8 * smoothstep(0.1, 0.45, generator.getPlainness(wx, wz))) + w.blackHills * 0.6 + w.jungle * 0.9 + w.wetland * 0.3 + w.pine * 0.8 + 2.2 * (w.rainforest ?? 0); // (the rainforest's floor strewn with fallen giants)
      if (keep > (0.2 + 0.16 * (w.rainforest ?? 0)) * smoothstep(0.35, 0.7, woods)) continue;
      const y = groundHeightAt(lx, lz);
      if (!(y > sea + 1.2) || y > 150) continue;
      if (generator.rivers.at(wx, wz, 2)) continue;
      if (generator.caves.field.nearEntrance(wx, wz, 3)) continue;
      // Never on a cliff or a steep slope (judged from the land itself,
      // not this mesh, which far off smooths a cliff into a bank).
      const gap = 1.5;
      const gx = generator.getHeight(wx + gap, wz) - generator.getHeight(wx - gap, wz), gz = generator.getHeight(wx, wz + gap) - generator.getHeight(wx, wz - gap);
      if (Math.hypot(gx, gz) / (2 * gap) > 0.45) continue;
      const isStump = hash2(gi, gj, seed + 3) < 0.4;
      const a = hash2(gi, gj, seed + 4) * Math.PI * 2;
      if (isStump) {
        const r = 0.35 + 0.25 * hash2(gi, gj, seed + 5);
        if (!clear(wx, wz, wx, wz, r)) continue;
        const sy = (0.6 + 0.8 * hash2(gi, gj, seed + 7)) * r / 0.5;
        pieces.push(1, lx, y - 0.1, lz, a, 0, r / 0.5, sy, r / 0.5);
        solid.push(1, wx, y - 0.1 + 0.8 * sy, wz, 0, r, 0, 0);
        continue;
      }
      // A log lies along the ground, following its slope.
      const giant = 1 + 1.3 * (w.rainforest ?? 0); // (the rainforest's fallen trunks: long and thick)
      // (And now and then a colossal one, a fallen giant as big as the trees standing round it.)
      const colossal = (w.rainforest ?? 0) > 0.5 && hash2(gi, gj, seed + 9) < 0.3;
      const len = colossal ? 16 + 10 * hash2(gi, gj, seed + 5) : (3 + 4.5 * hash2(gi, gj, seed + 5)) * giant, r = colossal ? 0.75 + 0.4 * hash2(gi, gj, seed + 6) : (0.22 + 0.2 * hash2(gi, gj, seed + 6)) * giant;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ex = lx + ca * len * 0.5, ez = lz - sa * len * 0.5, bx = lx - ca * len * 0.5, bz = lz + sa * len * 0.5;
      const inside = (x, z) => x >= 0 && z >= 0 && x < size && z < size;
      if (!inside(ex, ez) || !inside(bx, bz)) continue;
      const ya = groundHeightAt(ex, ez), yb = groundHeightAt(bx, bz);
      if (!(ya > sea + 1) || !(yb > sea + 1) || Math.abs(ya - yb) > len * 0.45) continue;
      if (!clear(x0 + ex, z0 + ez, x0 + bx, z0 + bz, r)) continue;
      const mid = Math.min(y, (ya + yb) / 2);
      // (Lying on the ground all along it: never bridging a dip, floating
      // over it, nor run through a rise in the middle.)
      let lies = true;
      for (let k = 1; k < 8 && lies; k++) {
        const t = k / 8, gx = ex + (bx - ex) * t, gz = ez + (bz - ez) * t;
        if (!inside(gx, gz)) continue;
        const g = groundHeightAt(gx, gz), centre = mid + 0.55 * r + (ya - yb) * (0.5 - t);
        if (centre - r - g > Math.max(0.3, r * 0.4) || g - (centre - r) > r * 1.3) lies = false;
      }
      if (!lies) continue;
      pieces.push(0, lx, mid - r * 0.35, lz, a, Math.atan2(ya - yb, len), len, r * 2, r * 2);
      solid.push(0, wx, mid - r * 0.35, wz, len, r, a, (ya - yb) / len);
    }
  }
  return pieces.length ? { pieces: new Float32Array(pieces), solid } : null;
}

/**
 * The plants of the forest floor (the jungle's, ferns under the pines), on
 * the chunks right round you: [kind, x, y, z (chunk-local), size, turn
 * (0..1), colour pick (0..1)] for each, flat; null if there are none.
 */
export function placeUnderstory(generator, config, cx, cz, groundHeightAt, trees = null) {
  const size = config.chunkSize, sea = config.seaLevel;
  const x0 = cx * size, z0 = cz * size;
  // (A quick look first: any of the forests that have an understory?)
  const cover = (x, z) => {
    const w = generator.getBiomeWeights(x, z, {});
    return [Math.min(1, w.jungle + (w.jungleMountains ?? 0) + (w.jungleFoothills ?? 0) + 0.85 * (w.hangingGardens ?? 0)), w.pine * 0.12, (w.cascades ?? 0) * 0.55, (w.rainforest ?? 0) * 0.82]; // (the temperate rainforest: ferns crowding its whole floor) // (the jungle mountains' floor as lush as the jungle's)
  };
  let any = 0, anyRain = 0;
  for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) {
    const c = cover(x0 + (i * size) / 4, z0 + (j * size) / 4);
    any = Math.max(any, ...c);
    anyRain = Math.max(anyRain, c[3]);
  }
  if (any < 0.02) return null;
  const G = 2.2, n = Math.round(size / G), seed = generator.seed ^ 0x0d57;
  const surface = { normalY: 1 };
  const list = [];
  let cell = -1, here = [0, 0, 0];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const gi = cx * n + i, gj = cz * n + j;
      const keep = hash2(gi, gj, seed);
      if (keep > 0.95) continue;
      const lx = (i + hash2(gi, gj, seed + 1)) * G, lz = (j + hash2(gi, gj, seed + 2)) * G;
      // (The forests looked up once per 8 m patch.)
      const c = Math.floor(lx / 8) * 64 + Math.floor(lz / 8);
      if (c !== cell) {
        cell = c;
        here = cover(x0 + Math.floor(lx / 8) * 8 + 4, z0 + Math.floor(lz / 8) * 8 + 4);
      }
      const r = hash2(gi, gj, seed + 3);
      // Jungle: all three kinds; elsewhere, ferns.
      // (The jungle floor crowded with plants: hardly a bare patch.)
      // (The Cascades: lush, ferns everywhere and small leafy plants among them.)
      const jungle = here[0] * 0.92, ferns = here[1];
      // (The Cascades: ferns only along the water, crowding its banks, and
      // thinning out within ten metres or so of it; none out on the open ground.)
      let lush = 0;
      if (here[2] > 0.02) {
        const sh = generator.rivers?.shoreAt(x0 + lx, z0 + lz, 10);
        if (sh && sh.e > 0) lush = Math.min(0.88, (here[2] / 0.55) * 0.88 * (1 - sh.e / 10));
      }
      const rain = here[3] ?? 0;
      if (keep > Math.max(jungle, ferns * 0.6, lush, rain)) continue;
      // (The jungle's: the big-leaved plants, and its five kinds of fern, 2-6: see UnderstoryLayer.)
      // (The Cascades': all five kinds of fern, 2-6, along the water.)
      const cascade = keep >= jungle && keep < lush;
      const rainFern = keep >= jungle && !cascade && keep < rain; // (sword ferns and lady ferns, big and many, all five kinds)
      // (The rainforest's: over half of them low ferns lying close to the ground, kinds 7 and 5.)
      const low = rainFern; // (the rainforest's: all of them low ferns lying close to the ground, kinds 7 and 5; none tall)
      const kind = low ? (r < 0.6 ? 7 : 5) : keep < jungle ? (r < 0.36 ? Math.floor(r / 0.18) : 2 + Math.min(4, Math.floor(((r - 0.36) / 0.64) * 5))) : cascade || rainFern ? 2 + Math.min(4, Math.floor(r * 5)) : 2;
      const y = groundHeightAt(lx, lz, surface);
      if (!(y > sea + 1) || surface.normalY < 0.7) continue;
      if (generator.rivers?.at(x0 + lx, z0 + lz, 1)) continue;
      if (generator.landmarks?.underWater(x0 + lx, z0 + lz, y)) continue;
      // (Some of the Cascades' ferns big: a quarter of them twice the size, head-high by the water.)
      const big = cascade && hash2(gi, gj, seed + 7) < 0.25 ? 1.9 + 0.5 * hash2(gi, gj, seed + 8) : rainFern ? (low ? 0.75 + 0.4 * hash2(gi, gj, seed + 8) : 1.3 + 0.9 * hash2(gi, gj, seed + 8)) : 1;
      list.push(kind, lx, y - 0.05, lz, (0.8 + 0.8 * hash2(gi, gj, seed + 4)) * big, hash2(gi, gj, seed + 5), hash2(gi, gj, seed + 6));
    }
  }
  // Moss on the rainforest's trees: thick pads up the sides of their
  // trunks (kind 9) and great clumps of it heaped round their feet on the
  // ground (kind 8); more on some trees, less on others, a few bare.
  const FOOT = { sitkaSpruce: [1.45, 12, 0.35], cedar: [1.9, 10, 0.32], youngSitka: [0.65, 6, 0.35], hemlock: [0.5, 9, 0.4], sitkaMossy: [1.45, 12, 0.35], cedarMossy: [1.9, 10, 0.32], hemlockMossy: [0.5, 9, 0.4] }; // (its foot's radius, the height over which it narrows by about the last share)
  if (trees && anyRain >= 0.05) {
    const ts = generator.seed ^ 0x7ee5;
    for (const [type, [R0, H, narrow]] of Object.entries(FOOT)) {
      for (const t of trees[type] ?? []) {
        const hx = Math.round(t.x * 7 + cx * 9001), hz = Math.round(t.z * 7 + cz * 7919);
        const amount = hash2(hx, hz, ts);
        if (amount < 0.12) continue; // (a bare one now and then)
        const R = R0 * t.s, base = groundHeightAt(Math.min(size - 0.01, Math.max(0, t.x)), Math.min(size - 0.01, Math.max(0, t.z)), surface);
        if (!(base > sea + 0.5)) continue;
        // Up the trunk, mostly on one side (the wetter side), the more the higher up it goes on the mossiest.
        const side = hash2(hx, hz, ts + 1) * Math.PI * 2, pads = Math.floor(amount * 9);
        for (let k = 0; k < pads; k++) {
          const a = side + (hash2(hx + k, hz, ts + 2) - 0.5) * (1.6 + 2.4 * amount);
          const up = 0.4 + Math.pow(hash2(hx, hz + k, ts + 3), 1.4) * (1.5 + 7 * amount) * t.sy;
          const r = R * (1 - narrow * Math.min(1, up / (H * t.sy))) * 0.82;
          const theta = Math.atan2(Math.cos(a), Math.sin(a)); // (its bulge facing straight out from the trunk)
          list.push(9, t.x + Math.cos(a) * r, base + up, t.z + Math.sin(a) * r, (0.35 + 0.35 * hash2(hx - k, hz, ts + 4)) * (0.6 + 0.6 * amount) * Math.min(1.6, 0.6 + R * 0.5), ((theta / (Math.PI * 2)) % 1 + 1) % 1, hash2(hx, hz - k, ts + 5));
        }
        // Round its foot: great clumps over the roots, more and bigger on the mossiest.
        const clumps = 1 + Math.floor(amount * 5);
        for (let k = 0; k < clumps; k++) {
          const a = side + (hash2(hx + k, hz + 3, ts + 6) - 0.5) * 4, d = R * (0.85 + 0.5 * hash2(hx + 3, hz + k, ts + 7));
          const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
          if (x < 0 || z < 0 || x >= size || z >= size) continue;
          const y = groundHeightAt(x, z, surface);
          if (!(y > sea + 0.5)) continue;
          list.push(8, x, y - 0.08, z, (0.8 + 0.9 * hash2(hx - k, hz + 1, ts + 8)) * (0.6 + 0.7 * amount) * Math.min(1.5, 0.6 + R * 0.45), hash2(hx, hz + k, ts + 9), hash2(hx + k, hz - 1, ts + 10));
        }
      }
    }
  }
  // The rainforest's moss: deep cushions of it over the floor, kind 8,
  // thick where it's rainforest through and through. (Only looked for where there's any.)
  if (anyRain >= 0.05) {
    const M = 3.2, nm = Math.round(size / M), ms = seed ^ 0x3055, rainAt = new Map();
    for (let j = 0; j < nm; j++) for (let i = 0; i < nm; i++) {
      const gi = cx * nm + i, gj = cz * nm + j;
      const keep = hash2(gi, gj, ms);
      if (keep > 0.8) continue;
      const lx = (i + hash2(gi, gj, ms + 1)) * M, lz = (j + hash2(gi, gj, ms + 2)) * M;
      const pc = Math.floor(lx / 8) * 64 + Math.floor(lz / 8);
      let rain = rainAt.get(pc);
      if (rain === undefined) rainAt.set(pc, (rain = cover(x0 + Math.floor(lx / 8) * 8 + 4, z0 + Math.floor(lz / 8) * 8 + 4)[3]));
      if (keep > rain * 0.85) continue;
      const y = groundHeightAt(lx, lz, surface);
      if (!(y > sea + 1) || surface.normalY < 0.6) continue;
      if (generator.rivers?.at(x0 + lx, z0 + lz, 1.2)) continue;
      list.push(8, lx, y - 0.06, lz, 0.9 + 1.1 * hash2(gi, gj, ms + 4), hash2(gi, gj, ms + 5), hash2(gi, gj, ms + 6));
    }
  }
  return list.length ? new Float32Array(list) : null;
}
