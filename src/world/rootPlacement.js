import { hash2 } from '../noise/random.js';

// Where the roots of the trees show (see RootLayer): worked out with each chunk's trees, by its
// worker. And the sizes of the trees' trunks at their feet, which they're placed by.

export const TRUNK_RADIUS = { whiteSnag: 0.15, sitkaSpruce: 0.95, cedar: 1.05, hemlock: 0.36, alder: 0.22, youngSitka: 0.42, sitkaMossy: 0.95, cedarMossy: 1.05, hemlockMossy: 0.36, krummholz: 0.15, pine: 0.31, spruce: 0.27, broadleaf: 0.34, birch: 0.19, poplar: 0.27, maple: 0.33, acacia: 0.27, deadPine: 0.27, cactus: 0.4, cypress: 0.5, swampWillow: 0.38,
  oak: 0.5, larch: 0.25, silverBirch: 0.2, aspen: 0.19, baobab: 1.05, joshuaTree: 0.28, charredSnag: 0.28, treeFern: 0.22, weepingWillow: 0.55, monsoonTree: 0.45, monsoonSal: 0.42, monsoonFig: 0.8, monsoonFlame: 0.28, monsoonMango: 0.45, mangrove: 0.8, jungleGiant: 0.75, junglePalm: 0.22, bamboo: 0.9, jungleCanopy: 0.45, appleTree: 0.26, redwood: 1.1, cherryBlossom: 0.3, cherryRound: 0.3, termiteMound: 0.75, ghostGum: 0.24, jacaranda: 0.3, bristlecone: 0.5, bloomCactus: 0.4, limberPine: 0.4, juniper: 0.25, deadBristlecone: 0.45, burOak: 0.62, elm: 0.45, cottonwood: 0.72, redCedar: 0.22 };
export const TRUNK_OFFSET = { acacia: 0.4 };

// (The trees big enough to show their roots, and the colour of each kind's bark.)
export const BARK = {
  oak: 0x5e4735, burOak: 0x5d4a3a, broadleaf: 0x80593f, maple: 0x6e4c35, elm: 0x6c5a4a, cottonwood: 0x8a8072, weepingWillow: 0x5e5244, appleTree: 0x5a4636,
  redwood: 0x8a3f26, cedar: 0x8c503a, cedarMossy: 0x5e4a34, sitkaSpruce: 0x6a625a, sitkaMossy: 0x5c5a48, hemlock: 0x5e4a3e, hemlockMossy: 0x564a38,
  pine: 0x80593f, spruce: 0x6e4c35, larch: 0x6a4c3a, redCedar: 0x6a4434, baobab: 0x8a7a6a, ghostGum: 0xd8d2c4, acacia: 0x5e4c3c,
  jungleGiant: 0x6e6656, jungleCanopy: 0x6a6252, monsoonFig: 0x7a7468, monsoonTree: 0x5e5040, monsoonSal: 0x5a4a3a, monsoonMango: 0x5a4a3a, swampWillow: 0x5e5244, alder: 0x6a645c,
  cypress: 0x6a5444, mangrove: 0x5e5244, poplar: 0x7a7468, cherryBlossom: 0x4e3a34, cherryRound: 0x4e3a34, jacaranda: 0x5a4a3c,
};
const BASE_MIN = 0.42; // (a trunk at least this thick at its foot, m: its roots show)
const BANK_MIN = 0.22; // (on a cut bank, any tree's but the thinnest)

/**
 * Where the roots show, in a chunk, from its trees (see placeTrees): { base: [x, y, z (world),
 * trunk radius, turn, type...], bank: [x, y, z, lip distance, drop, trunk radius, heading, type...] }.
 */
export function placeRoots(generator, config, cx, cz, trees, groundHeightAt) {
  const base = [], bank = [];
  const ox = cx * config.chunkSize, oz = cz * config.chunkSize;
  for (const [type, list] of Object.entries(trees ?? {})) {
    if (!Array.isArray(list) || !BARK[type]) continue;
    for (const t of list) {
      const r = (TRUNK_RADIUS[type] ?? 0.3) * t.s, off = TRUNK_OFFSET[type] ?? 0;
      if (r < BANK_MIN || off) continue;
      const wx = ox + t.x, wz = oz + t.z, gy = groundHeightAt(t.x, t.z);
      if (!Number.isFinite(gy)) continue;
      // (Right by water, high over it: a cut bank, the roots bare over it.)
      const w = generator.rivers.at(wx, wz, 4);
      if (w && !w.hot && Number.isFinite(w.level) && w.d - w.water < r + 2.6 && w.d - w.water > 0.2 && gy - w.level > 0.7) {
        const e = 1.5, dAt = (x, z) => {
          const v = generator.rivers.at(x, z, 8);
          return v ? v.d - v.water : 9;
        };
        const gx = dAt(wx + e, wz) - dAt(wx - e, wz), gz = dAt(wx, wz + e) - dAt(wx, wz - e), gl = Math.hypot(gx, gz);
        if (gl > 0.05) {
          bank.push(wx, gy, wz, Math.max(0.6, w.d - w.water), Math.min(2.6, gy - w.level + 0.2), r, Math.atan2(gz / gl, -gx / gl), type);
          continue;
        }
      }
      if (r >= BASE_MIN) base.push(wx, gy, wz, r, hash2(Math.round(wx * 7), Math.round(wz * 7), 0x5a17) * Math.PI * 2, type);
    }
  }
  return base.length || bank.length ? { base, bank } : null;
}
