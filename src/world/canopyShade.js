/*
 * The shade under the trees too far off for real shadows: laid into the
 * ground's own colours once, as its chunk is made (on a worker), so it
 * costs nothing to draw. Without it, past the shadows' reach every tree
 * stands on bright bare ground, and the land there looks flat and pale
 * beside the land near you.
 */

// Each kind's crown, metres from its middle to its edge (by its model, at its ordinary size).
const CROWN = { pine: 2.2, spruce: 1.7, broadleaf: 2.2, birch: 1.4, poplar: 1.1, maple: 2.1, bush: 1.1, deadPine: 0.4, acacia: 2.2, cactus: 0.5, smallCactus: 0.4, dryBush: 1, cypress: 2.1, swampWillow: 2.3, oak: 3.1, larch: 1.8, silverBirch: 1.3, aspen: 1.1, baobab: 2.7, joshuaTree: 1.2, ocotillo: 0.8, charredSnag: 0.3, treeFern: 2.5, weepingWillow: 4.9, mangrove: 2.2, jungleGiant: 6.2, junglePalm: 2.6, bamboo: 0.6, jungleCanopy: 5.1, redwood: 3, cherryBlossom: 3.7, cherryRound: 2.4, monsoonTree: 3.5, monsoonSal: 2.5, monsoonFig: 5.1, monsoonFlame: 2.4, monsoonMango: 3.6, jacaranda: 2.4, sitkaSpruce: 3.5, sitkaMossy: 3.5, cedar: 3.6, cedarMossy: 3.6, hemlock: 2.7, hemlockMossy: 2.7, alder: 2.6, burOak: 4.1, elm: 3.8, cottonwood: 4.1, whiteSnag: 0.3, bareBrush: 0.3 };
const DARK = 0.34; // how much of its light the ground right under a crown loses
const REACH = 1.3; // (its shade, a little wider than the crown: the sun's hardly ever overhead)
const CELL = 8; // metres, for finding the trees near a spot

/** Darkens `data`'s ground (see computeChunkData: three corners to a face) under `trees` (see packFarTrees). */
export function shadeUnderTrees(data, trees, cx, cz, chunkSize) {
  const ox = cx * chunkSize, oz = cz * chunkSize, n = Math.ceil(chunkSize / CELL);
  const grid = new Map(); // cell -> [x, z, radius, ...] (local)
  let any = false;
  for (const [type, a] of Object.entries(trees)) for (let k = 0; k < a.length; k += 8) {
    const x = a[k] - ox, z = a[k + 2] - oz, r = (CROWN[type] ?? 1.5) * a[k + 3] * REACH;
    if (r < 0.8) continue;
    any = true;
    for (let j = Math.max(0, Math.floor((z - r) / CELL)); j <= Math.min(n - 1, Math.floor((z + r) / CELL)); j++) for (let i = Math.max(0, Math.floor((x - r) / CELL)); i <= Math.min(n - 1, Math.floor((x + r) / CELL)); i++) {
      const key = j * n + i, list = grid.get(key);
      if (list) list.push(x, z, r);
      else grid.set(key, [x, z, r]);
    }
  }
  if (!any) return;
  // How shaded a spot is: full under a crown's middle, fading out over its outer half.
  const at = (x, z) => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    const list = i >= 0 && j >= 0 && i < n && j < n ? grid.get(j * n + i) : null;
    if (!list) return 0;
    let light = 1;
    for (let k = 0; k < list.length; k += 3) {
      const d = Math.hypot(x - list[k], z - list[k + 1]) / list[k + 2];
      if (d < 1) light *= d < 0.5 ? 0.25 : 0.25 + 0.75 * (d - 0.5) * 2;
      if (light < 0.05) return 1;
    }
    return 1 - light;
  };
  const p = data.positions, c = data.colors;
  for (let v = 0; v < p.length; v += 9) {
    const ax = p[v], az = p[v + 2], bx = p[v + 3], bz = p[v + 5], qx = p[v + 6], qz = p[v + 8];
    // (Over the face, at points spread evenly: more of them on the bigger faces further off.)
    const steps = Math.min(6, Math.max(2, Math.round(Math.max(Math.abs(bx - ax), Math.abs(qx - ax), Math.abs(bz - az), Math.abs(qz - az)) / 2.5)));
    let sum = 0, all = 0;
    for (let i = 0; i < steps; i++) for (let j = 0; j < steps - i; j++) {
      const s = (i + 1 / 3) / steps, t = (j + 1 / 3) / steps;
      sum += at(ax + (bx - ax) * s + (qx - ax) * t, az + (bz - az) * s + (qz - az) * t);
      all++;
    }
    if (!sum) continue;
    const k = 1 - (DARK * sum) / all;
    // (A touch bluer than it's darker: lit by the sky.)
    for (let o = 0; o < 9; o += 3) (c[v + o] *= k * k ** 0.15), (c[v + o + 1] *= k), (c[v + o + 2] *= k ** 0.8);
  }
}
