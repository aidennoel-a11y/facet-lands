import { Color, SRGBColorSpace } from 'three';
import { placeTrees } from '../world/treePlacement.js';

// The big map in the land's own colours, as you'd see it from high above: the ground as it's
// drawn (see TerrainGenerator.surfaceColor), the water, and, close in, every tree's crown in its
// own colour with its shadow beside it (see placeTrees); further out the woods as a darker green.
// Worked out by the chunk workers, a tile at a time (see BiomeMap, chunkWorker 'map').

const SHALLOW = new Color(0x4f9fb8), DEEP = new Color(0x163f66), LAKE = new Color(0x3d7f9c);
const colour = new Color(), rgb = {};

// The crowns seen from above (sRGB), by kind; the rest a middling leaf green.
const CROWN = {
  pine: 0x2f5e3c, spruce: 0x285238, krummholz: 0x345a3c, larch: 0x5a8040, cypress: 0x2e5236, sitkaSpruce: 0x24503a, youngSitka: 0x2a5a3e, sitkaMossy: 0x2c5a3c,
  cedar: 0x2c5a3a, cedarMossy: 0x30603c, hemlock: 0x2a5438, hemlockMossy: 0x2e5a3a, redwood: 0x2f5a34, limberPine: 0x3a6240, juniper: 0x3e5e44, redCedar: 0x34583c,
  bristlecone: 0x46603e, deadPine: 0x6e5e4e, deadBristlecone: 0x8a7a68, charredSnag: 0x2e2a26,
  birch: 0x86b04f, silverBirch: 0x7fa84c, aspen: 0x86b250, poplar: 0x6a9a44, maple: 0x5a8e3a, broadleaf: 0x4f8a3a, oak: 0x4a7e34, burOak: 0x4e7c36, elm: 0x528a3a,
  cottonwood: 0x6a9a48, alder: 0x4e8038, appleTree: 0x5a8e3e, weepingWillow: 0x7aa456, swampWillow: 0x5e8a44, sumac: 0x8a6a34, dogwood: 0x6a9446, brush: 0x6a8a44, bareBrush: 0x7a6a50, whiteSnag: 0xd8d2c6,
  cherryBlossom: 0xe8b4c8, cherryRound: 0xdca0b8, jacaranda: 0x8a78c8, monsoonFlame: 0xd8642c,
  acacia: 0x6e8a3a, baobab: 0x7a8a48, ghostGum: 0x8aa070, joshuaTree: 0x7a8a5a, spinifex: 0xb0a058, dryBush: 0x8a8a5a, bush: 0x557f3c,
  cactus: 0x5e8a4e, smallCactus: 0x6a9256, pricklyPear: 0x6a9a5a, bloomCactus: 0x6a9a56, ocotillo: 0x7a7a50,
  jungleGiant: 0x2e6a30, jungleCanopy: 0x347a34, junglePalm: 0x5a9a40, treeFern: 0x4a8a3e, bamboo: 0x7aa84a, mangrove: 0x3e6e3a,
  monsoonTree: 0x4a7e34, monsoonSal: 0x4e8236, monsoonFig: 0x3e7430, monsoonMango: 0x3a6e30,
  raspberryBush: 0x4e7e3a, blueberryBush: 0x4a7440, termiteMound: 0xa8743c, cliffVines: 0x4e7e3a,
};
const CONES = new Set(['pine', 'spruce', 'krummholz', 'larch', 'cypress', 'sitkaSpruce', 'youngSitka', 'sitkaMossy', 'cedar', 'cedarMossy', 'hemlock', 'hemlockMossy', 'redwood', 'limberPine', 'juniper', 'redCedar', 'bristlecone', 'deadPine', 'deadBristlecone']);
const SMALL = new Set(['bush', 'dryBush', 'smallCactus', 'ocotillo', 'raspberryBush', 'blueberryBush', 'spinifex', 'pricklyPear', 'cliffVines', 'sumac', 'dogwood', 'brush', 'bareBrush', 'whiteSnag', 'cactus', 'bloomCactus', 'termiteMound', 'treeFern']);
const crownRGB = {};
for (const [k, c] of Object.entries(CROWN)) crownRGB[k] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];

/**
 * A tile of the true-colour map: n × n samples, `s` metres apart, from (x0, z0). Returns the
 * colours as rgb bytes (n × n × 3). `wet`: for each sample, 1 where the developer map has water
 * (the sea, a lake, a river: see mapTile), or null.
 */
export function trueMapPixels(generator, config, x0, z0, n, s, wet = null, known = null) {
  const sea = config.seaLevel;
  const trees = s <= 8;
  const heights = trees || !known ? new Float32Array((n + 1) * (n + 1)) : known; // (further out, the very same as mapTile's: half the work of a tile)
  // (Further out than that, the land without its creeks, ponds and their banks: they're narrower
  // than a pixel there, and working them out over kilometres was nearly all the time a tile took.)
  if (heights !== known) for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) heights[j * (n + 1) + i] = trees ? generator.getHeight(x0 + i * s, z0 + j * s) : generator.getBaseHeight(x0 + i * s, z0 + j * s);
  const out = new Uint8Array(n * n * 3);
  generator._far = trees ? false : s >= 64 ? 2 : 1; // (see TerrainGenerator.surfaceColor: at 64 m a pixel and out, no glaciers either)
  try {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * s, z = z0 + j * s, h = heights[j * (n + 1) + i];
        const hx = heights[j * (n + 1) + i + 1] - h, hz = heights[(j + 1) * (n + 1) + i] - h;
        const upness = s / Math.sqrt(hx * hx + hz * hz + s * s);
        let shade = 1;
        const big = generator.bigRivers?.waterAt(x, z, s * 0.5);
        const w = big || !trees ? null : generator.rivers?.at(x, z, Math.max(1, s * 0.5));
        if (h < sea && generator.getOceanness(x, z) > 0.5) colour.copy(SHALLOW).lerp(DEEP, Math.min(1, (sea - h) / 16));
        else if (wet?.[j * n + i] === 2) colour.copy(SHALLOW).lerp(DEEP, Math.min(1, Math.max(0, sea - h) / 16));
        else if (big || wet?.[j * n + i] === 1 || (w && (w.level === undefined || w.level > h - 0.3))) colour.copy(LAKE).lerp(DEEP, Math.min(1, Math.max(0, (w?.level ?? h + 1) - h) / 10));
        else {
          const jitter = generator.getColorJitter(x, z);
          generator.surfaceColor(x, z, h + jitter, upness, colour, jitter);
          // (Too far out to draw each tree: the woods as a darker, greener cover.)
          if (!trees && h < 150) {
            const d = generator.getForestDensity(x, z);
            if (d > 0.05) colour.lerp(colour.clone().multiplyScalar(0.58).add({ r: 0.008, g: 0.03, b: 0.008 }), Math.min(1, d * 0.8));
          }
          shade = Math.min(1.3, Math.max(0.6, 1 + (-hx - hz) * (0.5 / s)));
        }
        colour.getRGB(rgb, SRGBColorSpace);
        const o = (j * n + i) * 3;
        out[o] = Math.min(255, rgb.r * 255 * shade);
        out[o + 1] = Math.min(255, rgb.g * 255 * shade);
        out[o + 2] = Math.min(255, rgb.b * 255 * shade);
      }
    }
  } finally {
    generator._far = false;
  }
  if (!trees) return out;
  // Close in: every tree, from the chunks under the tile, as the land's own are placed.
  const C = config.chunkSize, span = n * s;
  const list = [];
  for (let cz = Math.floor(z0 / C); cz <= Math.floor((z0 + span - 1) / C); cz++) {
    for (let cx = Math.floor(x0 / C); cx <= Math.floor((x0 + span - 1) / C); cx++) {
      const placed = placeTrees(generator, config, cx, cz, (lx, lz) => generator.getHeight(cx * C + lx, cz * C + lz), null);
      for (const [type, ts] of Object.entries(placed ?? {})) for (const t of ts) list.push(type, cx * C + t.x, cz * C + t.z, t.s ?? 1);
    }
  }
  const px = (wx) => (wx - x0) / s, pz = (wz) => (wz - z0) / s;
  // (Their shadows first, cast to the south-east, then the crowns over them: lit from the north-west.)
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < list.length; k += 4) {
      const type = list[k], sz = list[k + 3];
      const r = (SMALL.has(type) ? 0.9 : CONES.has(type) ? 1.7 : 2.6) * sz / s;
      const off = pass ? 0 : r * 0.7;
      const cxp = px(list[k + 1]) + off, czp = pz(list[k + 2]) + off;
      const rr = Math.max(0.5, r);
      const c = crownRGB[type] ?? [78, 128, 58];
      for (let j = Math.max(0, Math.floor(czp - rr)); j <= Math.min(n - 1, Math.ceil(czp + rr)); j++) {
        for (let i = Math.max(0, Math.floor(cxp - rr)); i <= Math.min(n - 1, Math.ceil(cxp + rr)); i++) {
          const dx = i + 0.5 - cxp, dz = j + 0.5 - czp, d = Math.hypot(dx, dz) / rr;
          if (d > 1) continue;
          const o = (j * n + i) * 3;
          if (!pass) {
            for (let q = 0; q < 3; q++) out[o + q] *= 0.62;
            continue;
          }
          // (A dome: lighter towards the light, darker away; the pointed crowns' tips brightest.)
          const lit = CONES.has(type) ? 1.15 - 0.45 * d - 0.12 * (dx + dz) / rr : 1.05 - 0.25 * d * d - 0.18 * (dx + dz) / rr;
          for (let q = 0; q < 3; q++) out[o + q] = Math.max(0, Math.min(255, c[q] * lit));
        }
      }
    }
  }
  return out;
}
