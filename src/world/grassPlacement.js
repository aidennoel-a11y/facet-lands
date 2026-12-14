import { Color, Matrix4, Quaternion, Vector3 } from 'three';
import { hash2 } from '../noise/random.js';

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const up = new Vector3(0, 1, 0);
const color = new Color();
const SWAMP_GREEN = new Color(0.3, 0.46, 0.16);
const surface = { normalY: 1 };

// Which grasses grow together in each biome, and how much of each: 4 to 6
// kinds most places, each its own shape (see GrassLayer, grassShapes). Kinds:
// 0 tuft, 1 tall seeding stalks, 2 broad clump, 3 sedge, 4 fine golden
// grass, 5 marsh grass, 6 lawn grass, 7 bunchgrass, 8 timothy, 9 feather
// grass, 10 broad-leaf grass, 11 plume grass, 12 clover, 13 dune grass,
// 14 spiky desert tufts, 15 rushes and cattails, 16 cushion plants, 17
// small ferns, 18 big-leaved low plants, 19 tussocks, 20 goldenrod.
export const GRASS_KINDS = 21;
const MEADOW = { 6: 0.9, 7: 0.7, 8: 0.55, 9: 0.35, 10: 0.4, 11: 0.25, 12: 0.28, 0: 0.8, 4: 0.15, 20: 0.18 };
const MIX = {
  temperate: MEADOW, cherry: MEADOW, jacaranda: MEADOW,
  parkland: { ...MEADOW, 1: 0.35, 9: 0.45, 20: 0.25 },
  oakwood: { ...MEADOW, 17: 0.35, 6: 0.6 },
  cascades: { ...MEADOW, 17: 0.4, 19: 0.25 },
  smoky: { ...MEADOW, 17: 0.5, 10: 0.5 },
  savanna: { 1: 1.2, 7: 0.8, 19: 0.7, 4: 0.4, 14: 0.2, 0: 0.2 },
  outback: { 7: 0.8, 14: 0.6, 19: 0.5, 4: 0.4 },
  savannaMountains: { 19: 0.8, 7: 0.6, 1: 0.6, 14: 0.2 },
  desert: { 7: 0.6, 14: 0.9, 4: 0.2 },
  badlands: { 7: 0.6, 14: 0.8, 19: 0.3 },
  saltFlat: { 14: 0.8, 7: 0.2 },
  cactusBloom: { 7: 0.6, 14: 0.6, 11: 0.25 },
  wetland: { 3: 1, 5: 0.8, 15: 0.7, 10: 0.35, 12: 0.2 },
  mangrove: { 3: 0.8, 5: 0.9, 15: 0.5 },
  jungle: { 10: 1, 18: 0.6, 17: 0.6, 5: 0.3, 0: 0.2 },
  rainforest: { 10: 0.8, 17: 0.9, 18: 0.4 },
  monsoon: { 10: 0.8, 7: 0.4, 17: 0.3, 1: 0.3 },
  jungleFoothills: { 10: 0.8, 17: 0.5, 18: 0.4 },
  jungleMountains: { 10: 0.6, 17: 0.6, 19: 0.3 },
  bamboo: { 10: 0.7, 17: 0.5, 7: 0.2 },
  bambooGorge: { 10: 0.7, 17: 0.6 },
  hangingGardens: { 10: 0.8, 18: 0.6, 17: 0.5 },
  pine: { 19: 0.8, 6: 0.5, 16: 0.4, 9: 0.2, 17: 0.3 },
  blackHills: { 19: 0.7, 6: 0.5, 7: 0.4, 9: 0.2 },
  bristlecone: { 19: 0.6, 16: 0.7, 14: 0.2 },
  redwood: { 17: 0.9, 10: 0.5, 6: 0.3 },
  volcanic: { 19: 0.6, 7: 0.5, 16: 0.3 },
};
const MOUNTAIN = { 19: 0.6, 16: 0.5, 6: 0.3 };
// (Those that like it wet, by the water and in the dips; those that like it dry, on the slopes and the rises.)
const WET_LOVING = new Set([3, 5, 10, 12, 15, 18, 17]);
const DRY_LOVING = new Set([1, 4, 7, 9, 14, 19]);
// (Low ones: never grown rank and long.)
const LOW = new Set([12, 16, 17, 18]);

/**
 * Where the grass tufts in a chunk stand, how big and turned they are and
 * what colour (the ground's under them): { matrices (16 floats each,
 * chunk-local), colors (3 each), count }. Only three.js maths, so a worker
 * can do it too.
 */
export function placeGrass(generator, config, cx, cz, groundHeightAt, far = false, boulders = null) {
  const { chunkSize, seaLevel } = config;
  // (The far grass: sparser, bigger clumps, seen from a distance.)
  const grassSpacing = far ? config.farGrassSpacing : config.grassSpacing;
  const cells = Math.round(chunkSize / grassSpacing);
  const spacing = chunkSize / cells;
  const originX = cx * chunkSize;
  const originZ = cz * chunkSize;
  const seed = generator.seed ^ (far ? 0x2c1b3c6d : 0x1b873593);

  const matrices = new Float32Array(cells * cells * 16);
  const colors = new Float32Array(cells * cells * 3);
  const kinds = new Uint8Array(cells * cells); // 0 tuft, 1 tall seeding stalks, 2 broad clump, 3 sedge, 4 fine golden grass, 5 marsh grass (see GrassLayer)
  // How warm the country is (in and near the jungle: no straw-coloured
  // autumn, no winter): on a 24 m grid, remembered for the chunk.
  const warms = new Float32Array(cells * cells), warmth = new Map();
  const arids = new Float32Array(cells * cells); // (how much it's the desert's grass: it greens after rain, see Seasons)
  // The biome's mix of grasses, on an 8 m grid; and each kind's patches (where it's
  // thick, where it's not), on a 2 m grid: both remembered for the chunk.
  const mixes = new Map();
  const mixAt = (wx, wz) => {
    const key = Math.floor(wx / 8) * 65536 + Math.floor(wz / 8);
    let m = mixes.get(key);
    if (!m) {
      const px = Math.floor(wx / 8) * 8 + 4, pz = Math.floor(wz / 8) * 8 + 4, w = generator.getBiomeWeights(px, pz, {});
      m = new Float32Array(GRASS_KINDS + 1);
      let total = 0;
      for (const id in w) {
        const share = w[id];
        if (!(share > 0.01)) continue;
        const mix = MIX[id] ?? MEADOW;
        for (const k in mix) m[k] += share * mix[k];
        total += share;
      }
      if (total < 0.5) for (const k in MEADOW) m[k] += (1 - total) * MEADOW[k];
      const mtn = generator.getMountainness?.(px, pz) ?? 0;
      if (mtn > 0.3) for (const k in MOUNTAIN) m[k] += (mtn - 0.3) * MOUNTAIN[k];
      m[GRASS_KINDS] = Math.min(1, (w.desert ?? 0) + (w.badlands ?? 0) + (w.saltFlat ?? 0) + (w.cactusBloom ?? 0) + 0.6 * (w.outback ?? 0));
      mixes.set(key, m);
    }
    return m;
  };
  const P = 64, patchGrid = new Float32Array(P * P * GRASS_KINDS).fill(NaN);
  const patchAt = (lx, lz, k) => {
    const i = Math.min(P - 1, Math.max(0, Math.floor(lx / 2))), j = Math.min(P - 1, Math.max(0, Math.floor(lz / 2))), o = (j * P + i) * GRASS_KINDS + k;
    let v = patchGrid[o];
    if (v !== v) {
      const n = generator.grassNoise.noise2D((originX + i * 2) * 0.075 + k * 17.3, (originZ + j * 2) * 0.075 - k * 9.1);
      const f = 0.15 + Math.max(0, n + 0.35);
      patchGrid[o] = v = f * f;
    }
    return v;
  };
  const score = new Float32Array(GRASS_KINDS);
  const warmAt = (wx, wz) => {
    const key = Math.floor(wx / 24) * 65536 + Math.floor(wz / 24);
    let v = warmth.get(key);
    if (v === undefined) {
      const px = Math.floor(wx / 24) * 24 + 12, pz = Math.floor(wz / 24) * 24 + 12;
      // (The monsoon forest's grass: marked below nothing, for its own dry season. See Seasons.seasonalGrass.)
      const monsoon = generator.getBiomeWeights(px, pz, {}).monsoon ?? 0;
      warmth.set(key, (v = monsoon > 0.3 ? -Math.min(1, monsoon * 1.4) : 1 - smoothstep(0.3, 0.6, generator.getSeasonality(px, pz))));
    }
    return v;
  };
  // (How much of a swamp it is here, mangrove or marsh: on a 24 m grid, remembered. There the grass grows everywhere, down to the water.)
  const swamps = new Map();
  const swampAt = (wx, wz) => {
    const key = Math.floor(wx / 24) * 65536 + Math.floor(wz / 24);
    let v = swamps.get(key);
    if (v === undefined) {
      const w = generator.getBiomeWeights(Math.floor(wx / 24) * 24 + 12, Math.floor(wz / 24) * 24 + 12, {});
      swamps.set(key, (v = smoothstep(0.35, 0.7, (w.mangrove ?? 0) + (w.wetland ?? 0))));
    }
    return v;
  };
  // (A giant flower meadow: the grass cropped short under the great flowers. On a 24 m grid, remembered.)
  const giants = new Map();
  const giantAt = (wx, wz) => {
    if (!generator.giantMeadowAt) return 0;
    const key = Math.floor(wx / 24) * 65536 + Math.floor(wz / 24);
    let v = giants.get(key);
    if (v === undefined) giants.set(key, (v = generator.giantMeadowAt(Math.floor(wx / 24) * 24 + 12, Math.floor(wz / 24) * 24 + 12)));
    return v;
  };
  const tilt = new Quaternion(), yaw = new Quaternion(), normal = new Vector3(), probe = { normalY: 1 };
  let count = 0;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const gi = cx * cells + i;
      const gj = cz * cells + j;
      const lx = (i + hash2(gi, gj, seed + 1)) * spacing;
      const lz = (j + hash2(gi, gj, seed + 2)) * spacing;
      const wx = originX + lx;
      const wz = originZ + lz;
      // Cheapest tests first (every biome's grass is at most 1, so a spot
      // failing on density alone fails anyway).
      const keep = hash2(gi, gj, seed);
      const swamp = swampAt(wx, wz);
      const density = Math.max(0.5 + 0.5 * generator.getGrassDensity(wx, wz), 0.95 * swamp); // (thick: few bare gaps)
      if (keep > density) {
        // (On the dunes behind a sea beach: a sparse clump of dune grass here and there, leaning with the wind.)
        if (keep > 0.3 || far) continue;
        const dg = groundHeightAt(lx, lz, surface);
        if (!(dg > seaLevel + 1.1 && dg < seaLevel + 6.5) || surface.normalY < 0.8 || generator.getOceanness(wx, wz) < 0.5) continue;
        if (generator.getShore(wx, wz, dg) || swamp > 0.3 || hash2(gi, gj, seed + 11) > 0.45) continue;
        const v = 0.85 + hash2(gi, gj, seed + 3) * 0.3, ds = 0.8 + hash2(gi, gj, seed + 4) * 0.6;
        colors.set([0.5 * v, 0.55 * v, 0.3 * v], count * 3);
        kinds[count] = 13;
        warms[count] = warmAt(wx, wz);
        position.set(lx, dg - 0.05, lz);
        // (All the clumps on a stretch of dune leaning the same way, as the wind off the sea has set them.)
        rotation.setFromAxisAngle(up, generator.grassNoise.noise2D(wx * 0.004, wz * 0.004) * 1.2);
        scale.set(ds, ds * (0.8 + hash2(gi, gj, seed + 6) * 0.4), ds);
        matrix.compose(position, rotation, scale).toArray(matrices, count * 16);
        count++;
        continue;
      }
      const ground = groundHeightAt(lx, lz, surface);
      if (!(ground >= seaLevel + (swamp > 0.5 ? 0.05 : 0.7)) || surface.normalY < 0.72) continue; // also skips cave mouths (and above the high tide, in a swamp)
      // (Thinning out as the slope steepens, before it gives out altogether.)
      if (surface.normalY < 0.9 && keep > density * (0.35 + 0.65 * smoothstep(0.72, 0.9, surface.normalY))) continue;
      // (A jungle range's mountains: grass up their lower slopes where the trees thin out, a little
      // steeper and higher than elsewhere, but never on their tops.)
      const jmtn = surface.normalY < 0.8 || ground > 120 ? generator.getBiomeWeights(wx, wz, {}).jungleMountains ?? 0 : 0;
      if (surface.normalY < 0.8 && jmtn < 0.5) continue;
      // Near the water only on a lake's grassy shore patches.
      const shore = ground < seaLevel + 5.5 ? generator.getShore(wx, wz, ground) : null;
      if (swamp < 0.5 && ground < seaLevel + 3.5 && !(shore && shore.kind === 'grass')) continue;
      if (swamp < 0.5 && shore && shore.kind !== 'grass' && shore.fade > 0.5) continue;
      if (generator.caves?.field.nearEntrance(wx, wz, 0.6)) continue; // nor under an entrance's ledge
      // Only where the ground itself is green (not sand, rock or snow).
      const jitter = generator.getColorJitter(wx, wz);
      const colourHeight = ground + jitter;
      if ((colourHeight < 6 && swamp < 0.5 && !(shore && shore.kind === 'grass')) || colourHeight > (jmtn > 0.5 ? 178 : 140)) continue;
      if (generator.onSinter && generator.getBiomeWeights(wx, wz, {}).volcanic > 0.5 && generator.onSinter(wx, wz)) continue; // nor on a hot spring's crust
      if (generator.onLiveLava?.(wx, wz)) continue; // nor on a lava flow
      if (generator.bareRockAt?.(wx, wz)) continue; // nor on the great boulders' bare rock
      // (Nor up through the land's own boulders: [x, z, radius, ...].)
      if (boulders) {
        let hit = false;
        for (let k = 0; k < boulders.length && !hit; k += 3) {
          const dx = wx - boulders[k], dz = wz - boulders[k + 1], r = boulders[k + 2] + 0.3;
          if (dx * dx + dz * dz < r * r) hit = true;
        }
        if (hit) continue;
      }
      // How much grass the biome here grows.
      const oasis = generator.oasisAt ? generator.oasisAt(wx, wz) : 0;
      if (keep > density * Math.max(generator.pickBiome(wx, wz, hash2(gi, gj, seed + 7)).grass, oasis, swamp)) continue;
      const river = generator.rivers?.at(wx, wz, 3);
      if (river && river.d < river.water + 2.5) continue; // nor on a river's muddy banks (reeds grow there)
      if (generator.landmarks?.underWater(wx, wz, ground)) continue; // (nor under a landmark's lake or pools)

      generator.surfaceColor(wx, wz, colourHeight, surface.normalY, color, jitter);
      // (Bare grey rock and snow are all but colourless; grassland isn't.)
      const hi = Math.max(color.r, color.g, color.b), lo = Math.min(color.r, color.g, color.b);
      if (hi - lo < 0.2 * hi && swamp < 0.5) continue;
      // (A swamp's grass a fresh, wet green, whatever the mud under it.)
      if (swamp > 0) color.lerp(SWAMP_GREEN, 0.75 * swamp);
      // How near the water (a river, stream, pond, lake or the sea): the
      // grass there grows lush and green, with sedges among it.
      const bank = generator.rivers?.shoreAt(wx, wz, 22);
      const wet = Math.max(bank ? 1 - smoothstep(3, 22, bank.e) : 0, 1 - smoothstep(seaLevel + 1.5, seaLevel + 6, ground));
      // Patches of a few dozen metres where it runs a richer green or turns
      // golden, and every tuft a little different: greener by the water.
      const tint = generator.grassNoise.fbm(wx * 0.018 + 90, wz * 0.018 - 30, 2) * 1.8 + (hash2(gi, gj, seed + 9) - 0.5) * 0.9 - 1.3 * wet;
      const v = 0.9 + hash2(gi, gj, seed + 3) * 0.22;
      if (tint < 0) {
        const t = Math.min(1, -tint) * 0.85;
        colors.set([color.r * v * (1 - 0.25 * t), color.g * v * (1 + 0.22 * t), color.b * v * (1 - 0.3 * t)], count * 3);
      } else {
        const t = Math.min(1, tint) * 0.85;
        colors.set([color.r * v * (1 + 0.45 * t), color.g * v * (1 + 0.12 * t), color.b * v * (1 - 0.45 * t)], count * 3);
      }

      const s = (0.7 + hash2(gi, gj, seed + 4) * 0.7) * (far ? 1.7 : 1);
      // On the open plains and the savanna the grass grows long, with tall
      // seeding stalks and broad clumps among the tufts.
      const plain = generator.getPlainness(wx, wz);
      const bw = generator.getBiomeWeights(wx, wz, {});
      // (Long in the birch and aspen parkland too.)
      const tallLand = Math.max(plain, 0.9 * bw.savanna, 1.1 * bw.parkland);
      // And patches, a few dozen metres to a couple of hundred across, where
      // it grows tall and rank (nearly twice as long) or cropped short.
      const n = generator.grassNoise.fbm(wx * 0.006 + 50, wz * 0.006 - 50, 2);
      const tall = smoothstep(0.08, 0.38, n), short = smoothstep(-0.08, -0.38, n);
      const giant = giantAt(wx, wz);
      const long = (1 + 0.9 * tallLand * (1 - giant)) * (1 + 0.95 * tall * (1 - giant)) * (1 - 0.4 * short) * (1 + 0.25 * bw.parkland) * (1 - 0.6 * giant);
      const stalky = Math.min(1, tallLand + 0.6 * tall) * (1 - giant);
      // Which grass: from the biome's mix, as each kind is thick or thin in its
      // own patches here (so clumps of one, patches where another has the best of
      // it, blending at the edges); the wet-loving ones by the water and in the
      // swamps, the dry-loving ones on slopes and in the drier, golden patches.
      const mix = mixAt(wx, wz);
      const dry = Math.min(1, (1 - surface.normalY) * 5 + 0.4 * Math.max(0, tint));
      let total = 0;
      for (let k = 0; k < GRASS_KINDS; k++) {
        let v = mix[k];
        if (!(v > 0)) {
          score[k] = 0;
          continue;
        }
        if (WET_LOVING.has(k)) v *= 0.7 + 1.3 * Math.max(wet, swamp);
        if (DRY_LOVING.has(k)) v *= (0.7 + 0.8 * dry) * (1 - 0.5 * wet);
        if (k === 1) v *= 1 + stalky;
        if (k === 8 || k === 11) v *= 1 + 0.5 * stalky;
        if (k === 3) v += 0.6 * wet;
        if (k === 5) v += 0.5 * swamp;
        v *= patchAt(lx, lz, k);
        score[k] = v;
        total += v;
      }
      let kind = 0;
      if (total > 0) {
        let r = hash2(gi, gj, seed + 8) * total;
        for (let k = 0; k < GRASS_KINDS; k++) {
          r -= score[k];
          if (r <= 0 && score[k] > 0) {
            kind = k;
            break;
          }
        }
      }
      kinds[count] = kind;
      warms[count] = warmAt(wx, wz);
      arids[count] = mix[GRASS_KINDS];
      // (Leaning with the slope, so the uphill blades don't start inside the hill; and lifted
      // where the clump sits across a fold of the ground, so none starts under the far facet.)
      normal.set(surface.normalX ?? 0, surface.normalY, surface.normalZ ?? 0).normalize();
      const reach = 0.4 * s;
      let lift = 0;
      for (let k = 0; k < 4; k++) {
        const ox = k === 0 ? reach : k === 1 ? -reach : 0, oz = k === 2 ? reach : k === 3 ? -reach : 0;
        const px = Math.min(chunkSize - 0.01, Math.max(0.01, lx + ox)), pz = Math.min(chunkSize - 0.01, Math.max(0.01, lz + oz));
        const g = groundHeightAt(px, pz, probe);
        const plane = ground - (normal.x * (px - lx) + normal.z * (pz - lz)) / Math.max(0.3, normal.y);
        if (Number.isFinite(g)) lift = Math.max(lift, g - plane);
      }
      position.set(lx, ground - 0.05 + Math.min(0.6, lift), lz);
      tilt.setFromUnitVectors(up, normal);
      yaw.setFromAxisAngle(up, hash2(gi, gj, seed + 5) * Math.PI * 2);
      rotation.multiplyQuaternions(tilt, yaw);
      // (Out on the meadows and plains each clump spreading wider, so the ground's lost under the grass, as a prairie's is.)
      const spread = LOW.has(kind) ? 1 : 1 + 0.3 * Math.min(1, tallLand + 0.5 * (mix[6] + mix[8] > 0.6 ? 1 : 0));
      scale.set(s * spread, s * (0.8 + hash2(gi, gj, seed + 6) * 0.5) * (kind === 1 || kind === 3 || kind === 15 ? 1 + 0.3 * wet : LOW.has(kind) ? Math.min(1.15, long) : long), s * spread);
      matrix.compose(position, rotation, scale).toArray(matrices, count * 16);
      count++;
    }
  }
  return { matrices: matrices.slice(0, count * 16), colors: colors.slice(0, count * 3), kinds: kinds.slice(0, count), warms: warms.slice(0, count), arids: arids.slice(0, count), count };
}
