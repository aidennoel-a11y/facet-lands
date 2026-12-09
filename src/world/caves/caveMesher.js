import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, IcosahedronGeometry, LatheGeometry, Quaternion, TetrahedronGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import { edgeTable, triTable } from 'three/addons/objects/MarchingCubes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2 } from '../../noise/random.js';
import { CaveField, VOLCANIC_BELOW } from './CaveField.js';
import { shroomHeight, shroomOf } from './giantShrooms.js';
import { SURGE_RISE } from './lavaSurge.js';

const UP = new Vector3(0, 1, 0);

export const CELLS = 40; // grid cells per chunk edge (3.2 m each for 128 m chunks)

// Marching-cubes corner offsets (x, y, z) and the corner pair on each edge,
// in the standard (Paul Bourke) order used by three's tables.
const CORNERS = [
  [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
  [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
];
const CX = CORNERS.map((c) => c[0]), CY = CORNERS.map((c) => c[1]), CZ = CORNERS.map((c) => c[2]); // (the same, each way)
const EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

// Each kind of cave its own rock (see CaveField.biomeAt): plain grey
// stone; lush, mossy and green; volcanic, black basalt; ice; dry sandstone.
const PALETTES = [
  { wall: [0x6f6a79, 0x77727f, 0x656170, 0x7f7a86, 0x6a6572], floor: [0x6b6158, 0x5f564e, 0x746a5f], ceiling: 0x55515d, low: 0x857d71, tip: 0xbdb4a4 },
  { wall: [0x5c6852, 0x66705a, 0x53604c, 0x6e7862, 0x4f5a48], floor: [0x4a6a30, 0x557a38, 0x42602a, 0x5f7f3e], ceiling: 0x48523f, low: 0x5a6a48, tip: 0x8a9a74 },
  { wall: [0x302c30, 0x38333a, 0x2a2629, 0x3e383c, 0x332d2e], floor: [0x3a2e28, 0x2e2420, 0x44342a], ceiling: 0x252124, low: 0x3a3236, tip: 0x5a4a44 },
  { wall: [0x98b6cc, 0xaac6da, 0x88a8c0, 0xb8d2e2, 0x9cbcd2], floor: [0xd8e4ee, 0xcadae6, 0xe2ecf2], ceiling: 0x7c9ab4, low: 0xa8c4d8, tip: 0xe8f4fc },
  { wall: [0x9a7a58, 0xa88a64, 0x8a6a4a, 0xb0906a, 0x94704e], floor: [0xb09070, 0xa08060, 0xb89a78], ceiling: 0x7a5e44, low: 0x9a7e60, tip: 0xc8b090 },
  // (Crystal caverns: dark violet-grey stone. Mushroom forests: dark earthy rock, the floor pale with the mould's threads.)
  { wall: [0x46405a, 0x504a66, 0x3c374e, 0x5a5470, 0x433e56], floor: [0x4a4660, 0x55506c, 0x403c54], ceiling: 0x34304a, low: 0x7a6aa8, tip: 0xd8c8ff },
  { wall: [0x56483e, 0x605246, 0x4c4038, 0x6a5a4c, 0x52463c], floor: [0x9a8e78, 0x8a7e6a, 0xa89c84, 0x7e725e], ceiling: 0x3e3430, low: 0x8a7a68, tip: 0xc8b8a0 },
  // (Root caves: dark earth and brown rock. Spiders' dens: dusty grey. Silver mist caverns: pale silvery stone. Firefly hollows: dark, mossy.)
  { wall: [0x5a4a38, 0x64523e, 0x4e4032, 0x6e5c46, 0x544634], floor: [0x4a3a28, 0x564430, 0x3e3222], ceiling: 0x463828, low: 0x6a5a44, tip: 0x9a8a6a },
  { wall: [0x4a4644, 0x524e4a, 0x423e3c, 0x5a5652, 0x46423f], floor: [0x5e5a54, 0x52504a, 0x666058], ceiling: 0x383432, low: 0x6a6660, tip: 0xa8a49a },
  { wall: [0x8a8c96, 0x969aa4, 0x7e808a, 0xa2a6b0, 0x868892], floor: [0x8e9098, 0x80848c, 0x9a9ca4], ceiling: 0x6e707a, low: 0x9ea2ac, tip: 0xd8dce4 },
  { wall: [0x4e5040, 0x585a46, 0x46483a, 0x62644e, 0x4a4c3c], floor: [0x4a5a30, 0x546838, 0x405028], ceiling: 0x3e4034, low: 0x5a5e48, tip: 0x8a8e70 },
];
const STONE_LOW = new Color(0x857d71);
const STONE_TIP = new Color(0xbdb4a4);
const WATER_COLOUR = [0.08, 0.17, 0.21], LAVA_COLOUR = [1, 0.42, 0.1];

/** The cave kind at a world point, from the chunk's coarse grid of scores (see sampleChunk). */
export function biomeIn(grid, x, y, z) {
  return caveAt(grid, x, y, z).kind;
}

const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The cave at a world point: its kind (see CaveField.biomeAt), and how
 * green it is, 0..1, which (unlike the kind) fades gradually across the
 * edge of the lush country: so the moss thins out, and its glow with it,
 * over tens of metres, never stopping dead at a line.
 */
export function caveAt(grid, x, y, z) {
  const { kinds, kStep, x0, z0, cols, n, cell } = grid;
  if (!kinds) return { kind: 0, green: 0 };
  // (A great chamber is all one kind, through and through: the kind of the country over its middle.)
  if (cols) {
    const col = cols[Math.min(n - 1, Math.max(0, Math.round((z - z0) / cell))) * n + Math.min(n - 1, Math.max(0, Math.round((x - x0) / cell)))];
    const ch = col?.chamber;
    if (ch && ch.e < 1.1 && ch.c.scores && y < ch.c.y + ch.c.ry && y > ch.c.floor - 12) {
      const kind = ch.c.shaft ? 5 : CaveField.biomeAt(ch.c.scores, ch.c.y);
      return { kind, green: kind === 1 ? 1 : 0 };
    }
  }
  const fx = Math.min(3.999, Math.max(0, (x - x0) / kStep)), fz = Math.min(3.999, Math.max(0, (z - z0) / kStep));
  const i = Math.floor(fx), k = Math.floor(fz), tx = fx - i, tz = fz - k;
  const a = kinds[k * 5 + i], b = kinds[k * 5 + i + 1], c = kinds[(k + 1) * 5 + i], d = kinds[(k + 1) * 5 + i + 1];
  const mix = (key) => ((a[key] ?? 0) * (1 - tx) + (b[key] ?? 0) * tx) * (1 - tz) + ((c[key] ?? 0) * (1 - tx) + (d[key] ?? 0) * tx) * tz;
  const scores = { lush: mix('lush'), volcanic: mix('volcanic'), ice: mix('ice'), dry: mix('dry'), crystal: mix('crystal'), mushroom: mix('mushroom'), roots: mix('roots'), firefly: mix('firefly'), mist: mix('mist'), spider: mix('spider') };
  const kind = CaveField.biomeAt(scores, y);
  // (Green where the lush outweighs the rest, fading out below the line the kind changes at.)
  const other = Math.max(scores.volcanic + Math.max(0, (-88 - y) / 20) * 0.9, scores.ice, scores.dry, scores.crystal * Math.min(1, Math.max(0, (-28 - y) / 14)), scores.mushroom);
  const green = kind === 1 ? 1 : kind === 0 ? smooth(0.25, 0.5, scores.lush) * (1 - smooth(0.35, 0.5, other)) : 0;
  return { kind, green };
}

// Moss in patches, not face by face: a slow wavy field over the rock, so it
// lies in sheets and drifts, with bare stone between.
const mossField = (x, y, z) => 0.5 + 0.25 * Math.sin(x * 0.23 + y * 0.11 + Math.sin(z * 0.17) * 2) + 0.25 * Math.sin(z * 0.21 - y * 0.13 + Math.sin(x * 0.19) * 2);
const MOSS = [0x4a6a2e, 0x55783a, 0x3e5e28, 0x608a40, 0x4f7034];


// The shapes the decorations are made of, each made once at unit size and
// copied (and sized) for every stalagmite, fern or boulder: far quicker than
// making every one afresh. (Without texture coordinates: nothing here uses them.)
const UNIT_MAKERS = {
  box: () => new BoxGeometry(1, 1, 1).toNonIndexed(),
  dodec: () => new DodecahedronGeometry(1, 0),
  stem: () => new CylinderGeometry(0.018, 0.03, 1, 5).toNonIndexed(),
  cyl105: () => new CylinderGeometry(1, 1.05, 1, 6, 1).toNonIndexed(),
  cyl108: () => new CylinderGeometry(1, 1.08, 1, 6, 1).toNonIndexed(),
  ico0: () => new IcosahedronGeometry(1, 0).toNonIndexed(),
  ico1: () => new IcosahedronGeometry(1, 1),
  tet: () => new TetrahedronGeometry(1),
  cone4: () => new ConeGeometry(1, 1, 4, 1).toNonIndexed(),
  cone5: () => new ConeGeometry(1, 1, 5, 1).toNonIndexed(),
  cone6: () => new ConeGeometry(1, 1, 6, 1).toNonIndexed(),
  cone7: () => new ConeGeometry(1, 1, 7, 1).toNonIndexed(),
};
const UNITS = new Map();
function unit(key) {
  let g = UNITS.get(key);
  if (!g) {
    g = UNIT_MAKERS[key]();
    g.deleteAttribute('uv');
    UNITS.set(key, g);
  }
  return g.clone();
}
// (A colour set from a hex number, remembered: converting it afresh for every face was a good part of the work.)
const HEX = new Map();
class FastColor extends Color {
  set(v, ...rest) {
    if (typeof v !== 'number' || rest.length) return super.set(v, ...rest);
    let c = HEX.get(v);
    if (!c) HEX.set(v, (c = new Color(v)));
    this.r = c.r;
    this.g = c.g;
    this.b = c.b;
    return this;
  }
}

/**
 * Samples the cave field for one chunk. The grid stores caves + entrance
 * tunnels and their built parts (not the ground surface), so physics can
 * use it directly; meshing folds the ground in per column.
 */
export function sampleChunk(field, cx, cz, chunkSize) {
  const g = field.generator;
  const cell = chunkSize / CELLS;
  const x0 = cx * chunkSize;
  const z0 = cz * chunkSize;
  const entrances = field.entrancesNear(x0 - cell, z0 - cell, x0 + chunkSize + cell, z0 + chunkSize + cell);
  const n = CELLS + 1;

  // Per-column terrain height and region mask.
  const H = new Float32Array(n * n);
  const region = new Float32Array(n * n);
  const cols = new Array(n * n);
  let anyCave = entrances.length > 0, anyDeep = false, bottom = field.bottom;
  let maxTop = field.bottom;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const x = x0 + i * cell;
      const z = z0 + k * cell;
      const c = k * n + i;
      H[c] = g.getHeight(x, z);
      region[c] = field.regionRock(x, z);
      cols[c] = field.column(x, z, H[c]);
      if (region[c] < 10) anyCave = true;
      if (field.deepRock(cols[c]) < 10) (anyCave = true), (anyDeep = true), (bottom = Math.min(bottom, field.deepBottom(cols[c], x, z)));
      maxTop = Math.max(maxTop, Math.min(field.top, H[c] - field.cover));
    }
  }
  if (!anyCave) return null;

  // Vertical range: the cave band (down to the deep caves, if any are
  // here), plus any entrance tunnel.
  let top = maxTop + 4;
  for (const e of entrances) top = Math.max(top, e.maxY + 3);
  const yMin = Math.floor(((anyDeep ? bottom : field.bottom) - 6) / cell) * cell;
  const ny = Math.min(140, Math.ceil((top - yMin) / cell) + 1);

  const values = new Float32Array(n * n * ny);
  let hasAir = false;
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      const c = k * n + i;
      const x = x0 + i * cell;
      const z = z0 + k * cell;
      for (let j = 0; j < ny; j++) {
        const y = yMin + j * cell;
        let d = field.caves(x, y, z, H[c], region[c], cols[c], entrances);
        for (const e of entrances) {
          if (y < e.minY - 2 || y > e.maxY + 2) continue;
          d = Math.min(d, CaveField.ramp(e, x, y, z), CaveField.hull(e, x, y, z));
        }
        values[c * ny + j] = d;
        if (d < 0) hasAir = true;
      }
    }
  }
  if (!hasAir) return null;
  passable(values, n, ny, x0, z0, cell, yMin, entrances);
  // The kind of cave country, on a coarse grid (5 x 5 over the chunk).
  for (const col of cols) if (col.chamber) col.chamber.c.scores ??= field.biomeScores(col.chamber.c.x, col.chamber.c.z);
  const kStep = chunkSize / 4, kinds = [];
  for (let k = 0; k <= 4; k++) for (let i = 0; i <= 4; i++) kinds.push(field.biomeScores(x0 + i * kStep, z0 + k * kStep));
  return { cx, cz, x0, z0, cell, n, ny, yMin, values, H, entrances, cols, kinds, kStep };
}

/**
 * No cave where you couldn't get through it: slits of air too low to stand
 * in or too narrow to pass (air at a grid point with rock right above and
 * below it, or right on both sides of it both ways), and little pockets
 * shut in rock all round, are filled in. (Not by the entrances: their
 * ways down are laid out to be walked.) The physics reads this same grid,
 * so what's filled is solid as well as unseen.
 */
function passable(values, n, ny, x0, z0, cell, yMin, entrances) {
  const at = (i, j, k) => (k * n + i) * ny + j;
  const nearEntrance = (i, j, k) => {
    const x = x0 + i * cell, y = yMin + j * cell, z = z0 + k * cell;
    return entrances.some((e) => x > e.bounds.minX - 6 && x < e.bounds.maxX + 6 && z > e.bounds.minZ - 6 && z < e.bounds.maxZ + 6 && y > e.minY - 6 && y < e.maxY + 6);
  };
  // Slits.
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 1; k < n - 1; k++) for (let i = 1; i < n - 1; i++) for (let j = 1; j < ny - 1; j++) {
      const c = at(i, j, k), v = values[c];
      if (v >= 0 || v < -1.4) continue; // (deeper in the air than that, there's room enough)
      const low = values[c - 1] >= 0 && values[c + 1] >= 0;
      const thin = values[at(i - 1, j, k)] >= 0 && values[at(i + 1, j, k)] >= 0 && values[at(i, j, k - 1)] >= 0 && values[at(i, j, k + 1)] >= 0;
      if ((low || thin) && !nearEntrance(i, j, k)) values[c] = 0.6;
    }
  }
  // Pockets: air shut in on every side within the chunk, however big, with
  // no way in from anywhere (nor an entrance): unreachable, so not built.
  const seen = new Uint8Array(values.length);
  const stack = [];
  for (let c0 = 0; c0 < values.length; c0++) {
    if (seen[c0] || values[c0] >= 0) continue;
    const comp = [];
    let edge = false;
    stack.push(c0);
    seen[c0] = 1;
    while (stack.length) {
      const c = stack.pop();
      comp.push(c);
      const j = c % ny, col = (c - j) / ny, i = col % n, k = (col - i) / n;
      if (i === 0 || k === 0 || i === n - 1 || k === n - 1) edge = true; // (it may go on into the next chunk)
      for (const d of [1, -1, ny, -ny, n * ny, -n * ny]) {
        const q = c + d;
        if (q < 0 || q >= values.length || seen[q] || values[q] >= 0) continue;
        if ((d === 1 && j === ny - 1) || (d === -1 && j === 0)) continue;
        if ((d === ny && i === n - 1) || (d === -ny && i === 0)) continue;
        seen[q] = 1;
        stack.push(q);
      }
    }
    if (edge) continue;
    if (comp.some((c) => { const j = c % ny, col = (c - j) / ny, i = col % n, k = (col - i) / n; return nearEntrance(i, j, k); })) continue;
    for (const c of comp) values[c] = 0.6;
  }
}

/**
 * The chunk's separate stretches of cave (air joined to air), for drawing
 * only what could be seen (see CaveSystem.visibleChunks): each grid point's
 * stretch (`labels`, 0 in rock, 255 when there are too many to tell apart),
 * and where each stretch meets each of the chunk's four sides
 * (`portals`: per stretch, per side -x +x -z +z, the lowest and highest
 * grid row and the first and last point along the side; -1 where it
 * doesn't reach that side).
 */
export function cavePortals(grid) {
  const { values, n, ny } = grid;
  const labels = new Uint8Array(values.length);
  const portals = [];
  const stack = [];
  let count = 0;
  for (let c0 = 0; c0 < values.length; c0++) {
    if (labels[c0] || values[c0] >= 0) continue;
    const id = Math.min(255, ++count);
    const p = new Float32Array(16).fill(-1);
    stack.push(c0);
    labels[c0] = id;
    while (stack.length) {
      const c = stack.pop();
      const j = c % ny, col = (c - j) / ny, i = col % n, k = (col - i) / n;
      const side = (s, along) => {
        const o = s * 4;
        if (p[o] < 0) (p[o] = p[o + 1] = j), (p[o + 2] = p[o + 3] = along);
        else (p[o] = Math.min(p[o], j)), (p[o + 1] = Math.max(p[o + 1], j)), (p[o + 2] = Math.min(p[o + 2], along)), (p[o + 3] = Math.max(p[o + 3], along));
      };
      if (i === 0) side(0, k);
      if (i === n - 1) side(1, k);
      if (k === 0) side(2, i);
      if (k === n - 1) side(3, i);
      if (j > 0 && !labels[c - 1] && values[c - 1] < 0) (labels[c - 1] = id), stack.push(c - 1);
      if (j < ny - 1 && !labels[c + 1] && values[c + 1] < 0) (labels[c + 1] = id), stack.push(c + 1);
      if (i > 0 && !labels[c - ny] && values[c - ny] < 0) (labels[c - ny] = id), stack.push(c - ny);
      if (i < n - 1 && !labels[c + ny] && values[c + ny] < 0) (labels[c + ny] = id), stack.push(c + ny);
      if (k > 0 && !labels[c - n * ny] && values[c - n * ny] < 0) (labels[c - n * ny] = id), stack.push(c - n * ny);
      if (k < n - 1 && !labels[c + n * ny] && values[c + n * ny] < 0) (labels[c + n * ny] = id), stack.push(c + n * ny);
    }
    if (id < 255) portals.push(...p);
    else {
      // (Too many to tell apart: the rest all count as one, open on every side.)
      if (portals.length < 255 * 16) portals.push(0, ny, 0, n, 0, ny, 0, n, 0, ny, 0, n, 0, ny, 0, n);
    }
  }
  return { labels, portals: new Float32Array(portals) };
}

/** Trilinear sample of a chunk grid at world coordinates (caller checks bounds). */
export function sampleGrid(grid, x, y, z) {
  const { x0, z0, cell, n, ny, yMin, values } = grid;
  const fx = (x - x0) / cell;
  const fz = (z - z0) / cell;
  const fy = (y - yMin) / cell;
  const i = Math.min(n - 2, Math.max(0, Math.floor(fx)));
  const k = Math.min(n - 2, Math.max(0, Math.floor(fz)));
  const j = Math.min(ny - 2, Math.max(0, Math.floor(fy)));
  const tx = fx - i, tz = fz - k, ty = fy - j;
  const b0 = (k * n + i) * ny + j; // (i, j, k)
  const bx = b0 + ny; // (i + 1, j, k)
  const bz = b0 + n * ny; // (i, j, k + 1)
  const bxz = bz + ny; // (i + 1, j, k + 1)
  const c00 = values[b0] * (1 - tx) + values[bx] * tx;
  const c10 = values[b0 + 1] * (1 - tx) + values[bx + 1] * tx;
  const c01 = values[bz] * (1 - tx) + values[bxz] * tx;
  const c11 = values[bz + 1] * (1 - tx) + values[bxz + 1] * tx;
  return (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
}

/** Terrain height inside the grid, bilinear from the per-column samples. */
function gridHeight(grid, x, z) {
  const { x0, z0, cell, n, H } = grid;
  const fx = Math.min(n - 1.0001, Math.max(0, (x - x0) / cell));
  const fz = Math.min(n - 1.0001, Math.max(0, (z - z0) / cell));
  const i = Math.floor(fx), k = Math.floor(fz);
  const tx = fx - i, tz = fz - k;
  const c = k * n + i;
  return (H[c] * (1 - tx) + H[c + 1] * tx) * (1 - tz) + (H[c + n] * (1 - tx) + H[c + n + 1] * tx) * tz;
}

// A Float32Array that grows as it's filled (quicker than a plain array pushed to).
class Grow {
  constructor(size = 1 << 15) {
    this.a = new Float32Array(size);
    this.n = 0;
  }
  get length() {
    return this.n;
  }
  /** Room for `k` more: returns where they go. */
  need(k) {
    if (this.n + k > this.a.length) {
      const b = new Float32Array(Math.max(this.a.length * 2, this.n + k));
      b.set(this.a);
      this.a = b;
    }
    const at = this.n;
    this.n += k;
    return at;
  }
  out() {
    return this.a.slice(0, this.n);
  }
}

/**
 * Marching cubes over the chunk grid, with the ground surface folded in
 * (field = min(ground - y, caves)) so cave walls end where they meet the
 * ground. Triangles that are just the ground are dropped: the terrain mesh
 * draws the ground, including the hole at each mouth. Returns chunk-local
 * geometry, flat-shaded, with per-face colours.
 */
export function meshChunk(grid, field, out = {}) {
  const { x0, z0, cell, n, ny, yMin, values, H, entrances } = grid;
  const seed = field.seed;
  const positions = new Grow();
  const colors = new Grow();
  const sky = new Grow();
  const glows = new Grow();
  // (And the same rock plainer, each triangle left whole: for the chunks
  // further off, where the fine facets can't be made out: see CaveLayer.)
  const far = { positions: new Grow(), colors: new Grow(), glows: new Grow(), sky: new Grow(), quarter: new Grow(1 << 12) };
  // (Each triangle's quarter of the chunk, by where the whole one's middle lies: the fine and the
  // plain the same, so a quarter drawn finely still meets its neighbour drawn plainly. See sectioned.)
  const quarter = new Grow(1 << 14), halfSpan = ((n - 1) * cell) / 2;
  const parents = []; // (the marching cubes' triangles, before they're split finer: see below)
  const color = new Color();
  // The lava's glow on the rock round a lava lake: strongest just over the
  // lava, fading up the walls and away from its shore, smooth from corner
  // to corner (each vertex its own, by where it is).
  const lavaLit = new Map();
  // (Whether the rock at (x, y, z) has a clear line to the lava at (tx, ty, tz):
  // no rock in between, so the glow is only on what the lava itself lights,
  // never on rock round a corner, behind a wall or over another cave's roof.)
  const yTop = yMin + (ny - 1) * cell, gSpan = (n - 1) * cell;
  const sees = (x, y, z, tx, ty, tz) => {
    const dx = tx - x, dy = ty - y, dz = tz - z, len = Math.hypot(dx, dy, dz);
    if (len < 1.2) return true;
    for (let t = 1.1; t < len - 0.4; t += 0.9) {
      const px = x + (dx * t) / len, py = y + (dy * t) / len, pz = z + (dz * t) / len;
      if (px < x0 || pz < z0 || px > x0 + gSpan || pz > z0 + gSpan || py < yMin || py > yTop) continue;
      if (sampleGrid(grid, px, py, pz) > 0.25) return false;
    }
    return true;
  };
  const lavaGlow = (x, y, z) => {
    // (Keyed by a number, not a string: a quarter-metre lattice within the chunk, which is all it's asked about.)
    const key = (Math.round((x - x0) * 4) + 512) + 2048 * ((Math.round((z - z0) * 4) + 512) + 2048 * (Math.round(y * 4) + 8192));
    let v = lavaLit.get(key);
    if (v !== undefined) return v;
    v = 0;
    const here = field.volcanicFloor(x, z), h = y - here.lava;
    if (h > -2 && h < 18) {
      let lit = 0;
      for (const [dx, dz, w] of [[0, 0, 0.4], [6, 0, 0.15], [-6, 0, 0.15], [0, 6, 0.15], [0, -6, 0.15]]) {
        const f = dx || dz ? field.volcanicFloor(x + dx, z + dz) : here;
        if (f.floor < f.lava - 0.2 && field.volcAt(x + dx, z + dz) > 0.45 && sees(x, y, z, x + dx, f.lava + 0.3, z + dz)) lit += w;
      }
      v = lit * Math.exp(-Math.max(0, h) / 6);
    }
    // (And a great chamber's lake, where it's lava: in volcanic country, or deep down where all of it is.)
    const ch = field.chamberAt(x, z);
    if (ch && ch.e < 1.1) {
      const h2 = y - ch.c.lake;
      if (h2 > -2 && h2 < 22 && (ch.c.lake < VOLCANIC_BELOW || field.volcAt(x, z) > 0.45) && sees(x, y, z, x, ch.c.lake + 0.3, z)) v = Math.max(v, (1 - Math.min(1, ch.e) * 0.6) * Math.exp(-Math.max(0, h2) / 7));
    }
    lavaLit.set(key, v);
    return v;
  };

  // Corner offsets into `values` / `H`, and each edge's corner pair as offsets.
  const cornerIndex = CORNERS.map(([ox, oy, oz]) => (oz * n + ox) * ny + oy);
  const cornerColumn = CORNERS.map(([ox, , oz]) => oz * n + ox);
  const cornerY = CORNERS.map(([, oy]) => oy);
  const cornerVal = new Float64Array(8);
  const edgeX = new Float64Array(12), edgeY = new Float64Array(12), edgeZ = new Float64Array(12);

  // Small deterministic nudge per vertex (keyed on world position so chunks
  // agree on shared vertices) for a rockier facet pattern.
  const jitter = (x, y, z, axis) => (hash2(Math.round(x * 3.1 + y * 7.7), Math.round(z * 3.1 - y * 5.3), seed + axis) - 0.5) * 0.7;

  // Which heights of each column hold cave air? Cells away from cave air
  // and away from a mouth can only produce plain ground (which the terrain
  // mesh draws), so they're skipped outright: most of the chunk.
  const lowAir = new Int32Array(n * n).fill(ny);
  const highAir = new Int32Array(n * n).fill(-1);
  for (let c = 0; c < n * n; c++) {
    for (let j = 0; j < ny; j++) {
      if (values[c * ny + j] < 0) {
        if (j < lowAir[c]) lowAir[c] = j;
        highAir[c] = j;
      }
    }
  }

  const tri = [0, 0, 0], rim = [false, false, false], corner = new Float64Array(9), vG = new Float64Array(18), vS = new Float64Array(6);
  // (Which corners lie on the chunk's sides, x and z: see mid.)
  const onX = [false, false, false], onZ = [false, false, false], span = (n - 1) * cell;
  for (let k = 0; k < n - 1; k++) {
    for (let i = 0; i < n - 1; i++) {
      const colBase = (k * n + i) * ny;
      const col = k * n + i;
      let jFrom = Math.min(lowAir[col], lowAir[col + 1], lowAir[col + n], lowAir[col + n + 1]) - 1;
      let jTo = Math.max(highAir[col], highAir[col + 1], highAir[col + n], highAir[col + n + 1]) + 1;
      if (jTo < 0) continue; // solid rock (or plain ground) all the way
      jFrom = Math.max(0, jFrom);
      jTo = Math.min(ny - 1, jTo);
      for (let j = jFrom; j < jTo; j++) {
        const base = colBase + j;
        const cellY = yMin + j * cell;
        let index = 0;
        for (let c = 0; c < 8; c++) {
          const v = Math.min(H[col + cornerColumn[c]] - (cellY + cornerY[c] * cell), values[base + cornerIndex[c]]);
          cornerVal[c] = v;
          if (v < 0) index |= 1 << c;
        }
        const bits = edgeTable[index];
        if (bits === 0) continue;

        for (let e = 0; e < 12; e++) {
          if (!(bits & (1 << e))) continue;
          const a = EDGES[e][0], b = EDGES[e][1];
          const va = cornerVal[a], vb = cornerVal[b];
          const t = va === vb ? 0.5 : va / (va - vb);
          const A = CORNERS[a], B = CORNERS[b];
          edgeX[e] = (i + A[0] + (B[0] - A[0]) * t) * cell;
          edgeY[e] = yMin + (j + A[1] + (B[1] - A[1]) * t) * cell;
          edgeZ[e] = (k + A[2] + (B[2] - A[2]) * t) * cell;
        }

        const tb = index * 16;
        for (let t = 0; triTable[tb + t] !== -1; t += 3) {
          tri[0] = triTable[tb + t];
          tri[1] = triTable[tb + t + 1];
          tri[2] = triTable[tb + t + 2];
          const cxL = (edgeX[tri[0]] + edgeX[tri[1]] + edgeX[tri[2]]) / 3;
          const cy = (edgeY[tri[0]] + edgeY[tri[1]] + edgeY[tri[2]]) / 3;
          const czL = (edgeZ[tri[0]] + edgeZ[tri[1]] + edgeZ[tri[2]]) / 3;
          const wx = x0 + cxL;
          const wz = z0 + czL;

          // Ground or cave? On the ground surface the ground term is the smaller one.
          const ground = gridHeight(grid, wx, wz) - cy;
          const isGround = ground < 2.5 && ground <= sampleGrid(grid, wx, cy, wz) + 0.05;
          if (isGround) continue; // plain ground: the terrain mesh draws it
          // Wholly inside an entrance's built part: EntranceLayer draws that.
          if (entrances.some((e) => tri.every((ev) => CaveField.inBuilt(e, x0 + edgeX[ev], edgeY[ev], z0 + edgeZ[ev])))) continue;

          // Face normal from the table's winding.
          const ax = edgeX[tri[0]], ay = edgeY[tri[0]], az = edgeZ[tri[0]];
          const e1x = edgeX[tri[1]] - ax, e1y = edgeY[tri[1]] - ay, e1z = edgeZ[tri[1]] - az;
          const e2x = edgeX[tri[2]] - ax, e2y = edgeY[tri[2]] - ay, e2z = edgeZ[tri[2]] - az;
          let nx = e1y * e2z - e1z * e2y;
          let nyv = e1z * e2x - e1x * e2z;
          let nz = e1x * e2y - e1y * e2x;
          const len = Math.hypot(nx, nyv, nz);
          if (len < 1e-9) continue; // degenerate
          nx /= len; nyv /= len; nz /= len;
          // The normal must point into the air: the field (as this cell's
          // corners have it, blended across the cell) is lower a little way
          // out along it than the same way in. If not, the triangle's turned
          // the wrong way round, and would be drawn from behind (that is,
          // not at all: a hole).
          const u = cxL / cell - i, w = czL / cell - k, t2 = (cy - yMin) / cell - j;
          const c = cornerVal;
          const fieldAt = (fu, fv, fw) => {
            fu = Math.min(1, Math.max(0, fu)); fv = Math.min(1, Math.max(0, fv)); fw = Math.min(1, Math.max(0, fw));
            let sum = 0;
            for (let q = 0; q < 8; q++) sum += c[q] * (CX[q] ? fu : 1 - fu) * (CY[q] ? fv : 1 - fv) * (CZ[q] ? fw : 1 - fw);
            return sum;
          };
          const hS = 0.2;
          const out = fieldAt(u + nx * hS, t2 + nyv * hS, w + nz * hS), inn = fieldAt(u - nx * hS, t2 - nyv * hS, w - nz * hS);
          const gx = out > inn ? 1 : 0;
          if (gx > 0) {
            const tmp = tri[1];
            tri[1] = tri[2];
            tri[2] = tmp;
            nx = -nx; nyv = -nyv; nz = -nz;
          }

          // Colour rock by which way the face points, in this cave's kind of rock.
          const faceSeed = hash2(Math.round(wx * 2), Math.round(cy * 2 + wz * 3), seed);
          const here = caveAt(grid, wx, cy, wz), kind = here.kind;
          // (The lush caves are plain stone under all their greenery.)
          const pal = PALETTES[kind === 1 ? 0 : kind];
          if (nyv > 0.55) {
            color.set(pal.floor[Math.floor(faceSeed * pal.floor.length)]);
          } else if (nyv < -0.45) {
            color.set(pal.ceiling);
          } else {
            color.set(pal.wall[Math.floor(faceSeed * pal.wall.length)]);
          }
          color.multiplyScalar(0.9 + faceSeed * 0.2);
          // Moss over it, where it's green: nearly all the floor, much of the
          // walls, some of the roof; in sheets, each face a shade of its own.
          const g2 = hash2(Math.round(wx * 3 + 11), Math.round(cy * 3 - wz * 2), seed + 3);
          const cover = (nyv > 0.55 ? 0.95 : nyv < -0.45 ? 0.45 : 0.7) * here.green;
          const mossy = here.green > 0 && mossField(wx, cy, wz) * 0.75 + g2 * 0.25 < cover;
          if (mossy) color.set(MOSS[Math.floor(g2 * MOSS.length * 7) % MOSS.length]).multiplyScalar(0.85 + faceSeed * 0.3);
          // Some of it gives its own light: a faint blue in the ice. (The lush caves are as
          // dark as any: what lights them is what glows in them, the
          // glow-worms and glowcaps and glowberries.)
          let gr = 0, gg = 0, gb = 0;
          // (Volcanic rock glows only where the lava is: see the lava, and its light.)
          if (kind === 3) (gr = 0.02), (gg = 0.05), (gb = 0.08);
          // (The crystal caverns' stone too is dark of itself: what lights them is their glowing crystals.)

          for (let q = 0; q < 3; q++) {
            const ev = tri[q];
            let px = edgeX[ev], py = edgeY[ev], pz = edgeZ[ev];
            // Every adjustment depends only on the vertex's own world position,
            // so triangles (and chunks) sharing a corner move it identically.
            const wxv = x0 + px, wyv = py, wzv = z0 + pz;
            // Where the rock meets the ground surface (the rim of a mouth),
            // leave the vertex on the surface so it meets the terrain.
            rim[q] = Math.abs(gridHeight(grid, wxv, wzv) - wyv) < 0.35;
            onX[q] = px < 1e-4 || px > span - 1e-4;
            onZ[q] = pz < 1e-4 || pz > span - 1e-4;
            if (!rim[q]) {
              // Rock: a small nudge for a rougher facet pattern.
              px += jitter(wxv, wyv, wzv, 1);
              py += jitter(wxv, wyv, wzv, 2) * 0.6;
              pz += jitter(wxv, wyv, wzv, 3);
            }
            corner[q * 3] = px, corner[q * 3 + 1] = py, corner[q * 3 + 2] = pz;
          }
          // (Kept, to be split up and drawn once all of them are known: see below.)
          parents.push({
            A: [corner[0], corner[1], corner[2]], B: [corner[3], corner[4], corner[5]], C: [corner[6], corner[7], corner[8]],
            rim: [rim[0], rim[1], rim[2]], onX: [onX[0], onX[1], onX[2]], onZ: [onZ[0], onZ[1], onZ[2]],
            r: color.r, g: color.g, b: color.b, gr, gg, gb, nx, ny: nyv, nz, wx, cy,
            q: (cxL >= halfSpan ? 1 : 0) + (czL >= halfSpan ? 2 : 0),
          });
        }
      }
    }
  }
  // Which sides lie between two quarters of the chunk (see sectioned): a
  // triangle each side of it, in different quarters. Like the chunk's own
  // sides, those are left straight, so a quarter drawn finely meets its
  // neighbour drawn plainly without a crack.
  const sideKey = (P, Q) => {
    const a = `${Math.round(P[0] * 512)},${Math.round(P[1] * 512)},${Math.round(P[2] * 512)}`, b = `${Math.round(Q[0] * 512)},${Math.round(Q[1] * 512)},${Math.round(Q[2] * 512)}`;
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  };
  const sideQuarters = new Map();
  // (Only near the lines between the quarters can a triangle have one beside it in another quarter:
  // no triangle's more than a few metres across.)
  const nearLine = (t) => [t.A, t.B, t.C].some((P) => Math.abs(P[0] - halfSpan) < 9 || Math.abs(P[2] - halfSpan) < 9);
  for (const t of parents) {
    if (!(t.edge = nearLine(t))) continue;
    for (const [P, Q] of [[t.A, t.B], [t.B, t.C], [t.C, t.A]]) {
      const k = sideKey(P, Q);
      sideQuarters.set(k, (sideQuarters.get(k) ?? 0) | (1 << t.q));
    }
  }
  let near = false; // (whether the triangle being split is by those lines)
  const between = (P, Q) => {
    if (!near) return false;
    const m = sideQuarters.get(sideKey(P, Q)) ?? 0;
    return (m & (m - 1)) !== 0; // (more than one quarter's)
  };
  for (const t of parents) {
    const { A, B, rim, onX, onZ, gr, gg, gb, nx, ny: nyv, nz, wx, cy, q } = t, Cc = t.C;
    color.setRGB(t.r, t.g, t.b);
    near = t.edge;
    // Finer facets: every triangle split in four (every one, or a split
    // side would leave a crack beside an unsplit one), the new corners (the
    // middles of its sides) pushed in or out a little, so the rock is
    // rough and craggy close to. (The push depends only on where the
    // middle is, so the triangle beside it, sharing that side, moves
    // it the same way: no gaps.)
    // (The six corners of the four smaller triangles: the light on each
    // worked out once, not again for each triangle it's a corner of.)
    const mid = (P, Q, rimmed) => {
      const m = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2];
      if (rimmed) return m;
      const wx = x0 + m[0], wz = z0 + m[2];
      const k = 0.32;
      m[0] += (hash2(Math.round(wx * 4), Math.round(m[1] * 4 + wz * 3), seed + 11) - 0.5) * 2 * k;
      m[1] += (hash2(Math.round(wz * 4), Math.round(m[1] * 4 - wx * 3), seed + 12) - 0.5) * 2 * k;
      m[2] += (hash2(Math.round(m[1] * 4), Math.round(wx * 3 + wz * 4), seed + 13) - 0.5) * 2 * k;
      return m;
    };
    // (A side lying along the chunk's own side is left straight: the
    // chunk beside it may be drawn plainer, its triangles whole, and
    // they must still meet without a gap.)
    const side = (a, b) => rim[a] || rim[b] || (onX[a] && onX[b]) || (onZ[a] && onZ[b]);
    const AB = mid(A, B, side(0, 1) || between(A, B)), BC = mid(B, Cc, side(1, 2) || between(B, Cc)), CA = mid(Cc, A, side(2, 0) || between(Cc, A));
    const V = [A, B, Cc, AB, BC, CA];
    for (let i = 0; i < 6; i++) {
      const v = V[i];
      if (v[1] < -60) {
        const l = lavaGlow(x0 + v[0], v[1], z0 + v[2]);
        (vG[i * 3] = gr + 0.5 * l), (vG[i * 3 + 1] = gg + 0.16 * l), (vG[i * 3 + 2] = gb + 0.03 * l);
      } else (vG[i * 3] = gr), (vG[i * 3 + 1] = gg), (vG[i * 3 + 2] = gb);
      vS[i] = entrances.length ? CaveField.skyLight(entrances, x0 + v[0], v[1], z0 + v[2]) : 0.03;
    }
    const emit = (ia, ib, ic, shade, to = null) => {
      const P = to ? to.positions : positions, C = to ? to.colors : colors, G = to ? to.glows : glows, S = to ? to.sky : sky;
      const a = V[ia];
      let b = V[ib], c = V[ic];
      // (The nudges can turn a small thin triangle inside out, facing
      // into the rock, where it's drawn from behind: not at all. Turned
      // back round, it faces the air again.)
      const u1 = b[0] - a[0], u2 = b[1] - a[1], u3 = b[2] - a[2], v1 = c[0] - a[0], v2 = c[1] - a[1], v3 = c[2] - a[2];
      if ((u2 * v3 - u3 * v2) * nx + (u3 * v1 - u1 * v3) * nyv + (u1 * v2 - u2 * v1) * nz < 0) {
        (b = V[ic]), (c = V[ib]);
        const t = ib;
        (ib = ic), (ic = t);
      }
      const r = color.r * shade, g = color.g * shade, bl = color.b * shade;
      let n = P.need(9), o = P.a;
      (o[n] = a[0]), (o[n + 1] = a[1]), (o[n + 2] = a[2]), (o[n + 3] = b[0]), (o[n + 4] = b[1]), (o[n + 5] = b[2]), (o[n + 6] = c[0]), (o[n + 7] = c[1]), (o[n + 8] = c[2]);
      (n = C.need(9)), (o = C.a);
      for (let k = 0; k < 9; k += 3) (o[n + k] = r), (o[n + k + 1] = g), (o[n + k + 2] = bl);
      (n = G.need(9)), (o = G.a);
      for (let k = 0, i = ia; k < 9; k += 3, i = k === 3 ? ib : ic) (o[n + k] = vG[i * 3]), (o[n + k + 1] = vG[i * 3 + 1]), (o[n + k + 2] = vG[i * 3 + 2]);
      (n = S.need(3)), (o = S.a);
      (o[n] = vS[ia]), (o[n + 1] = vS[ib]), (o[n + 2] = vS[ic]);
    };
    const sh = (n) => 0.92 + hash2(Math.round(wx * 3 + n), Math.round(cy * 3 - n), seed + 14) * 0.16;
    emit(0, 3, 5, sh(1));
    emit(3, 1, 4, sh(2));
    emit(5, 4, 2, sh(3));
    emit(3, 4, 5, sh(4));
    emit(0, 1, 2, sh(0), far);
    const qn = quarter.need(4);
    quarter.a.fill(q, qn, qn + 4);
    far.quarter.a[far.quarter.need(1)] = q;
  }
  if (!positions.length) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions.out(), 3));
  geometry.setAttribute('color', new BufferAttribute(colors.out(), 3));
  geometry.setAttribute('skyLight', new BufferAttribute(sky.out(), 1));
  geometry.setAttribute('glow', new BufferAttribute(glows.out(), 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  geometry.userData.quarter = quarter.out();
  const plain = new BufferGeometry();
  plain.setAttribute('position', new BufferAttribute(far.positions.out(), 3));
  plain.setAttribute('color', new BufferAttribute(far.colors.out(), 3));
  plain.setAttribute('skyLight', new BufferAttribute(far.sky.out(), 1));
  plain.setAttribute('glow', new BufferAttribute(far.glows.out(), 3));
  plain.computeVertexNormals();
  plain.userData.quarter = far.quarter.out();
  out.far = plain;
  return geometry;
}

/**
 * The still water (or, in volcanic country, lava) lying in the low places:
 * the lakes in the great chambers' hollows and the rivers in their beds;
 * and small pools on ordinary cave floors (`pools`: [x, y, z, r, ...]).
 * Flat sheets, a little under 2 m square each. { water, lava } (chunk-local).
 */
export function liquidChunk(grid, field, pools, obstacles = []) {
  const { x0, z0, n, cell, cols } = grid;
  const parts = { water: [], lava: [] }, lavaDepth = [], lavaCorner = new Map(); // (how deep the lava is at each corner: shallow by the rock, it's cooled to a dark crust)
  const step = 2;
  const f = (x, y, z) => Math.min(gridHeight(grid, x, z) - y, sampleGrid(grid, x, y, z));
  // (Each corner at its own water's level there, worked out from where the
  // corner is: so squares side by side meet exactly, even where the level
  // slopes, as a river's does and the lava's.)
  const quad = (list, x, z, h, levelAt) => {
    const a = x - x0, b = z - z0;
    const y00 = levelAt(x - h, z - h), y01 = levelAt(x - h, z + h), y11 = levelAt(x + h, z + h), y10 = levelAt(x + h, z - h);
    list.push(a - h, y00, b - h, a - h, y01, b + h, a + h, y11, b + h, a - h, y00, b - h, a + h, y11, b + h, a + h, y10, b - h);
  };
  for (let gz = step / 2; gz < field.chunkSize; gz += step) {
    for (let gx = step / 2; gx < field.chunkSize; gx += step) {
      const x = x0 + gx, z = z0 + gz;
      const col = cols[Math.min(n - 1, Math.round(gz / cell)) * n + Math.min(n - 1, Math.round(gx / cell))];
      // The lake in a great chamber's hollows; a river in its bed (only
      // where it has one: where it runs out into a chamber's open air, no
      // water hangs there). Wherever the floor rises over the water, the
      // rock hides the sheet: so its edge is where the water meets the floor.
      let level = null, levelAt = null, molten = false;
      const ch = col.chamber;
      // (A lake's water wherever there's a bed under it within 40 m: deep in
      // the middle as well as shallow at the edges; never hanging over a
      // great drop, a shaft or a tunnel far below.)
      const bedUnder = (top) => {
        for (let dy = 1; dy <= 40; dy += 1.5) if (f(x, top - dy, z) >= 0) return true;
        return false;
      };
      if (ch && ch.e < 1 && bedUnder(ch.c.lake)) (level = ch.c.lake), (levelAt = () => ch.c.lake);
      const rv = field.riverAt(x, z, gridHeight(grid, x, z));
      if (rv && rv.across < rv.half * 0.92 && rv.fade > 0.5 && f(x, rv.level - 2.6, z) >= 0 && rv.level - 0.2 > (level ?? -Infinity)) {
        level = rv.level - 0.2;
        levelAt = (px, pz) => (field.riverAt(px, pz, 1e4)?.level ?? rv.level) - 0.2;
      }
      // (The lava lakes in the volcanic caverns' low ground.)
      if (col.volc > 0.45) {
        const vf = field.volcanicFloor(x, z);
        // (Lava wherever the floor dips under its level, rock under the floor:
        // whole, never with holes in it, and never water.)
        // (And only in a cave: open air over it, never lava lying in the solid rock.)
        // (And over its low banks, where it surges up: there the sheet lies hidden in the rock until it does. See lavaSurge.)
        const top = Math.max(vf.lava, vf.floor);
        if (vf.floor < vf.lava + SURGE_RISE && f(x, vf.floor - 1, z) >= 0 && f(x, top + 0.4, z) < 0 && f(x, top + 1.6, z) < 0 && vf.lava > (level ?? -Infinity)) (level = vf.lava), (levelAt = (px, pz) => field.volcanicFloor(px, pz).lava), (molten = true);
      }
      if (level === null) continue;
      const isLava = molten || biomeIn(grid, x, level, z) === 2;
      quad(isLava ? parts.lava : parts.water, x, z, step / 2, levelAt); // (edge to edge, never overlapping: no seams)
      if (isLava) {
        // (Its depth there, and how near the rock is round it, at its own level: the
        // wall, the shore, a boulder or a pillar standing in it. Cooled dark by either.)
        // (A wide band: some 5 m in from the rock it's still cooling, crusted dark.)
        const near = (px, py, pz) => {
          for (const r of [0.6, 1.2, 2, 3, 4.5, 6]) for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + r;
            if (f(px + Math.cos(a) * r, py + 0.35, pz + Math.sin(a) * r) >= 0) return r;
          }
          return 7;
        };
        const h = step / 2, dep = (px, pz) => {
          const key = `${px},${pz}`; // (the corners shared by the squares round them: worked out once)
          if (lavaCorner.has(key)) return lavaCorner.get(key);
          const lv = levelAt(px, pz), d = molten ? lv - field.volcanicFloor(px, pz).floor : 3;
          // (And round a stalagmite or column standing up out of it: cooled dark against that too.)
          let r = near(px, lv, pz);
          for (let k = 0; k < obstacles.length; k += 5) {
            if (obstacles[k + 3] > lv + 0.5 || obstacles[k + 4] < lv) continue;
            const gap = Math.hypot(px - obstacles[k], pz - obstacles[k + 1]) - obstacles[k + 2];
            if (gap + 0.6 < r) r = Math.max(0.5, gap + 0.6);
          }
          const v = Math.min(d * 0.8, (r - 0.5) * 0.5);
          lavaCorner.set(key, v);
          return v;
        };
        lavaDepth.push(dep(x - h, z - h), dep(x - h, z + h), dep(x + h, z + h), dep(x - h, z - h), dep(x + h, z + h), dep(x + h, z - h));
      }
    }
  }
  for (let k = 0; k < pools.length; k += 4) {
    const [px, py, pz, r] = [pools[k], pools[k + 1], pools[k + 2], pools[k + 3]];
    const lavaPool = biomeIn(grid, px, py, pz) === 2, list = lavaPool ? parts.lava : parts.water;
    if (lavaPool) for (let a = 0; a < 14; a++) lavaDepth.push(r * 1.6, 0, 0); // (the middle deep, the rim cooled)
    const N = 14, rr = (a) => r * (0.85 + 0.3 * hash2(Math.round(px * 3) + (a % N), Math.round(pz * 3), 77));
    for (let a = 0; a < N; a++) {
      const a0 = (a / N) * Math.PI * 2, a1 = ((a + 1) / N) * Math.PI * 2, r0 = rr(a), r1 = rr(a + 1);
      list.push(px - x0, py, pz - z0, px - x0 + Math.cos(a1) * r1, py, pz - z0 + Math.sin(a1) * r1, px - x0 + Math.cos(a0) * r0, py, pz - z0 + Math.sin(a0) * r0);
    }
  }
  const out = {};
  for (const [key, list] of Object.entries(parts)) {
    if (!list.length) continue;
    const position = new Float32Array(list);
    const colour = new Float32Array(list.length), c = key === 'lava' ? LAVA_COLOUR : WATER_COLOUR;
    for (let v = 0; v < list.length; v += 3) colour.set(c, v);
    if (key === 'lava') {
      // (How hot it is, 0 cooled solid against the rock .. 1 out in the deep: the shader colours it from that.)
      for (let v = 0; v < list.length; v += 3) {
        const t = Math.min(1, Math.max(0, (lavaDepth[v / 3] ?? 3) / 2.2));
        colour[v] = colour[v + 1] = colour[v + 2] = t;
      }
    }
    out[key] = { position, colour };
  }
  return out;
}

/**
 * Stalagmites rising from cave floors, stalactites hanging from roofs and
 * the odd pillar where the two meet, each in its cave's kind of rock: in
 * the ice they're icicles, long and pale; in volcanic country, stubby black
 * basalt with embers at the tips; in lush caves vines hang from the roof
 * too, and everywhere glow-worms speckle the high roofs like stars. Placed
 * on a grid of candidate columns, each checked against the cave field so
 * they sit on real floors and roofs. Returns { geometry, obstacles,
 * features, pools } (obstacles: [x, z, radius, bottom, top] in world
 * space, for collisions; pools: [x, y, z, radius]).
 */
export function decorateChunk(grid, field) {
  const { x0, z0, cell, ny, yMin, entrances } = grid;
  const seed = field.seed ^ 0x51f15e;
  const parts = [];
  const plants = []; // (the soft growths on the floor: never solid, see CaveLayer)
  let into = parts;
  const obstacles = [];
  const webs = []; // [x, y, z, R, yaw, ...]: the spiders' webs (yaw: the way across their face)
  const webParts = [], webRanges = []; // (drawn on their own, each web's run of vertices kept: a web burnt is taken out. See CaveLayer.)
  let webVerts = 0;
  const floors = []; // [x, y, z, random, roof, ...]: open cave floor, for the finds (see below)
  const roofs = []; // [x, y, z, random, ...]: high roofs, for bats
  const pools = [];
  const vines = [];
  const geysers = []; // [x, lip y, z, strength, ...]: the steaming ones
  const lights = []; // [x, y, z, kind, ...]: glowing things that light the cave round them (0 glow-worms, 1 glowcaps, 4 fireflies)
  const drift = []; // [x, y, z, kind, ...]: things drifting in the air (see CaveLayer): 0 a bank of mist, 1 a swarm of fireflies
  const eggs = []; // [x, y, z, r, clutch, ...]: the spiders' egg sacs, to be burnt (see CaveLayer)
  let clutches = 0;
  const found = []; // (finds laid with what they're found by: sulphur round a vent, obsidian at the lava's edge; see features below)
  let geodes = hash2(grid.cx, grid.cz, seed + 91) < 0.3 ? 1 : 0; // (a geode room in some chunks: see geodeRoom)
  const step = cell * 2;
  const f = (x, y, z) => Math.min(gridHeight(grid, x, z) - y, sampleGrid(grid, x, y, z));
  const tmp = new FastColor(), low = new FastColor(), tip = new FastColor();

  const piece = (g, x, y, z, colourAt, glow = null) => {
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3), glows = new Float32Array(pos.count * 3), skyArr = new Float32Array(pos.count);
    const py = pos.array;
    for (let v = 0; v < pos.count; v += 3) {
      colourAt(tmp, (py[v * 3 + 1] + py[v * 3 + 4] + py[v * 3 + 7]) / 3, v);
      for (let q = 0, o = v * 3; q < 3; q++, o += 3) {
        colors[o] = tmp.r;
        colors[o + 1] = tmp.g;
        colors[o + 2] = tmp.b;
        if (glow) (glows[o] = glow[0]), (glows[o + 1] = glow[1]), (glows[o + 2] = glow[2]);
      }
    }
    skyArr.fill(entrances.length ? CaveField.skyLight(entrances, x, y, z) : 0.03);
    g.setAttribute('color', new BufferAttribute(colors, 3));
    g.setAttribute('skyLight', new BufferAttribute(skyArr, 1));
    g.setAttribute('glow', new BufferAttribute(glows, 3));
    into.push(g);
  };
  // What a formation's made of, by where it stands: mostly the cave's own
  // rock (the walls' colour), or pale calcite, or warm flowstone, or
  // stained red with iron. (Ice is ice, and basalt basalt.)
  const shades = (kind, x, z) => {
    const pal = PALETTES[kind];
    if (kind === 2 || kind === 3 || kind === 5) return [pal.low, pal.tip];
    const h = hash2(Math.round(x * 2 + 5), Math.round(z * 2 - 5), seed + 21);
    const wall = PALETTES[kind === 1 ? 0 : kind].wall;
    if (h < 0.4) return [wall[Math.floor(h * 12) % wall.length], wall[(Math.floor(h * 12) + 2) % wall.length]];
    if (h < 0.6) return [pal.low, pal.tip];
    if (h < 0.75) return [0xb8b2a6, 0xece8de]; // (calcite)
    if (h < 0.9) return [0xa08462, 0xd2bc94]; // (flowstone)
    return [0x845c48, 0xb0846a]; // (iron-stained)
  };
  const cone = (x, y, z, radius, height, down, s, kind) => {
    const pal = PALETTES[kind], [lo, hi] = shades(kind, x, z);
    const g = unit(`cone${kind === 3 ? 5 : 6}`).scale(radius, height, radius);
    g.deleteAttribute('uv');
    if (down) g.rotateX(Math.PI);
    g.rotateY(s * 6.28);
    g.translate(x - x0, y + (down ? -height / 2 : height / 2), z - z0);
    low.set(lo);
    tip.set(hi);
    piece(g, x, y, z, (c, cyv, v) => {
      const t = Math.min(1, Math.max(0, down ? (y - cyv) / height : (cyv - y) / height));
      c.copy(low).lerp(tip, t).multiplyScalar(0.9 + hash2(v, Math.round(x * 10), seed) * 0.2);
    }, kind === 3 ? [0.03, 0.06, 0.09] : null);
  };
  // A softer formation, turned on a lathe: rounded, a little lumpy, with a
  // blunt tip (not a spear); or a column, where a stalagmite and the
  // stalactite over it have grown down and up to meet halfway, pinched at
  // the waist where they joined. Many more triangles than a cone.
  const lathe = (x, y, z, radius, height, down, s, kind, column = false) => {
    const [lo, hi] = shades(kind, x, z), pts = [];
    const N = column ? 12 : 8;
    // (A soft one rises to a blunt, rounded top: a dome, not a point.)
    const top = radius * (0.32 + 0.2 * ((s * 7) % 1));
    const body = column ? height : height - top;
    for (let k = 0; k <= N; k++) {
      const t = k / N;
      const lump = 1 + 0.12 * Math.sin(t * 17 + s * 30) + 0.08 * Math.sin(t * 41 + s * 11);
      let r;
      if (column) {
        const u = Math.abs(2 * t - 1); // (0 at the waist, 1 at the floor and roof)
        r = radius * (0.32 + 0.68 * u ** 1.6) * lump;
      } else r = (top + (radius - top) * Math.pow(1 - t, 1.3)) * lump;
      pts.push(new Vector2(Math.max(0.02, r), t * body));
    }
    if (!column) for (let k = 1; k <= 4; k++) {
      const a = (k / 4) * (Math.PI / 2);
      pts.push(new Vector2(Math.max(0.001, top * Math.cos(a)), body + top * Math.sin(a)));
    }
    const g = new LatheGeometry(pts, column ? 10 : 8).toNonIndexed();
    g.deleteAttribute('uv');
    if (down) g.rotateX(Math.PI);
    g.rotateY(s * 6.28);
    g.translate(x - x0, y, z - z0);
    low.set(lo);
    tip.set(hi);
    piece(g, x, y, z, (c, cyv, v) => {
      let t = Math.min(1, Math.max(0, down ? (y - cyv) / height : (cyv - y) / height));
      if (column) t = 1 - Math.abs(2 * t - 1);
      c.copy(low).lerp(tip, t).multiplyScalar(0.88 + hash2(v, Math.round(x * 10), seed) * 0.24);
    }, kind === 3 ? [0.03, 0.06, 0.09] : null);
  };
  const box = (x, y, z, w, h, d, colour, glow = null, ry = 0) => {
    const g = unit('box').scale(w, h, d);
    g.deleteAttribute('uv');
    g.rotateY(ry);
    g.translate(x - x0, y, z - z0);
    piece(g, x, y, z, (c) => c.set(colour), glow);
  };

  // A boulder fallen from the roof long ago, half sunk in the floor.
  const boulder = (x, y, z, r, colour, s, glow = null) => {
    const g = unit('dodec').scale(r, r, r);
    g.deleteAttribute('uv');
    g.scale(1 + s * 0.4, 0.6 + s * 0.3, 1.2 - s * 0.3);
    g.rotateY(s * 6.28);
    g.translate(x - x0, y + r * 0.25, z - z0);
    piece(g, x, y, z, (c, cyv, v) => c.set(colour).multiplyScalar(0.85 + hash2(v, Math.round(x * 7), seed + 9) * 0.25), glow);
    obstacles.push(x, z, r * 0.95, y - 0.3, y + r * 0.9);
  };
  // A fern of the dark: four or five long fronds, arching out.
  const fern = (x, y, z, size, s) => {
    for (let k = 0; k < 5; k++) {
      const a = s * 6.28 + k * 1.3;
      const g = unit('box').scale(0.08 * size, 0.012, 0.55 * size);
      g.deleteAttribute('uv');
      g.translate(0, 0, 0.27 * size);
      g.rotateX(-0.55 - (k % 2) * 0.25);
      g.rotateY(a);
      g.translate(x - x0, y + 0.05, z - z0);
      piece(g, x, y, z, (c) => c.set(k % 2 ? 0x4a7a30 : 0x5a8a38));
    }
  };

  // A young plant sprouting in the dark: a pale stem, curling, broad leaves
  // opening along it and at its top (some knee-high, some up to your chest).
  const sprout = (x, y, z, s) => {
    const h = 0.4 + ((s * 37) % 1) * 1.0;
    const stem = unit('stem').scale(1, h, 1);
    stem.deleteAttribute('uv');
    stem.rotateZ(((s * 13) % 1 - 0.5) * 0.3);
    stem.translate(x - x0, y + h / 2, z - z0);
    piece(stem, x, y, z, (c) => c.set(0x8aa860));
    for (let k = 0; k < 5; k++) {
      const t = 0.35 + k * 0.15, a = s * 30 + k * 2.4, size = 0.12 + (k === 4 ? 0.12 : k * 0.03);
      const leaf = unit('box').scale(size * 2, 0.012, size);
      leaf.deleteAttribute('uv');
      leaf.translate(size, 0, 0);
      leaf.rotateZ(k === 4 ? 0.5 : 0.25);
      leaf.rotateY(a);
      leaf.translate(x - x0, y + h * Math.min(1, t), z - z0);
      piece(leaf, x, y, z, (c) => c.set(k % 2 ? 0x5a9a3c : 0x6aaa48));
    }
  };

  // A geyser's cone: a broad mound of crusted mineral (pale yellow-white at
  // its lip), and a dark throat sunk in its top. Returns the lip's height.
  const geyser = (x, y, z, R, H, s) => {
    const pts = [
      new Vector2(R, -0.3), new Vector2(R * 0.85, H * 0.25), new Vector2(R * 0.62, H * 0.6), new Vector2(R * 0.42, H * 0.92),
      new Vector2(R * 0.34, H), new Vector2(R * 0.24, H * 0.9), new Vector2(R * 0.16, H * 0.55), new Vector2(0.02, H * 0.35),
    ];
    const g = new LatheGeometry(pts, 11).toNonIndexed();
    g.deleteAttribute('uv');
    g.rotateY(s * 6.28);
    g.translate(x - x0, y, z - z0);
    piece(g, x, y, z, (c, cyv, v) => {
      const t = Math.min(1, Math.max(0, (cyv - y) / H));
      const inner = t > 0.6 && hash2(v, 3, seed) < 0.5 ? 1 : 0;
      c.set(inner ? 0x2a2224 : t > 0.8 ? 0xd8cf9a : t > 0.5 ? 0xa8987a : 0x3a3236).multiplyScalar(0.88 + hash2(v, Math.round(x * 9), seed + 2) * 0.24);
    });
    obstacles.push(x, z, R * 0.7, y - 0.3, y + H);
    return y + H;
  };

  // Crystal caverns: clusters of six-sided crystals, each a prism with a
  // point, leaning out from where they grew; amethyst, quartz, sea-green or
  // rose, glowing faintly from within. Up from the floor or down from the roof.
  const CRYSTALS = [[0x7a5ac8, 0xe0d0ff, [0.18, 0.1, 0.34]], [0xb8c8d4, 0xffffff, [0.16, 0.18, 0.22]], [0x3aa8a0, 0xc0fff4, [0.06, 0.26, 0.24]], [0xc87a9a, 0xffd8e8, [0.26, 0.1, 0.16]]];
  // A long thing lying at a slant (a crystal, a beam of one), as a row of
  // short solid pieces along it from its foot (x, y, z), `len` long and `r`
  // thick: up, leant over by `pitch`, turned by `yaw` (and, `down`, hanging).
  const along = (x, y, z, len, r, yaw, pitch, down) => {
    const sx = -Math.sin(pitch) * Math.cos(yaw), sy = Math.cos(pitch), sz = Math.sin(pitch) * Math.sin(yaw), f = down ? -1 : 1;
    const gap = Math.max(0.5, r * 1.2);
    for (let t = r * 0.5; t < len; t += gap) {
      const px = x + sx * t, py = y + sy * t * f, pz = z + sz * t * f;
      // (Each piece as tall as the crystal is thick there, more where it stands up steeply.)
      const half = r + gap * 0.5 * Math.abs(sy);
      obstacles.push(px, pz, r, py - half, py + half);
    }
  };
  const crystalCluster = (x, y, z, size, s, down) => {
    const [lo, hi, glow] = CRYSTALS[Math.floor(s * 997) % CRYSTALS.length];
    const n = 3 + Math.floor(((s * 7) % 1) * 5);
    for (let k = 0; k < n; k++) {
      const a = s * 6.28 + k * 2.39, tilt = k === 0 ? 0.08 : 0.25 + ((k * 0.37 + s) % 1) * 0.45;
      const len = size * (k === 0 ? 1 : 0.35 + ((k * 0.61 + s * 3) % 1) * 0.55), r = len * (0.11 + ((k * 0.29) % 1) * 0.05);
      const body = unit('cyl105').scale(r, len, r);
      body.translate(0, len / 2, 0);
      const point = unit('cone6').scale(r, r * 2.2, r);
      point.translate(0, len + r * 1.1, 0);
      for (const g of [body, point]) {
        g.deleteAttribute('uv');
        g.rotateZ(tilt);
        g.rotateY(a);
        if (down) g.rotateX(Math.PI);
        g.translate(x - x0, y + (down ? 0.3 : -0.3), z - z0);
        low.set(lo);
        tip.set(hi);
        piece(g, x, y, z, (c, cyv, v) => {
          const t = Math.min(1, Math.abs(cyv - y) / (len + r * 2));
          c.copy(low).lerp(tip, t * 0.85 + 0.15 * hash2(v, Math.round(x * 10), seed + 41));
        }, glow);
      }
      // (The big ones solid all along, leaning as they lean.)
      if (len > 1.4 && r > 0.15) along(x, y + (down ? 0.3 : -0.3), z, len + r * 2.2, r, a, tilt, down);
    }
    if (size > 1.2) lights.push(x, y + (down ? -size * 0.4 : size * 0.4), z, 2);
    if (!down) obstacles.push(x, z, Math.max(0.3, size * 0.22), y - 0.3, y + size);
  };
  // Mushroom forests: mushrooms grown to the size of trees, a pale stem
  // flaring at the foot, a broad cap with dark gills under it; some caps
  // glow, blue-green or violet.
  const CAPS = [[0x9a5a34, 0xc08a5a, null], [0x7a4a6a, 0xa86a94, [0.16, 0.05, 0.2]], [0x2e7a7a, 0x5ac8c0, [0.04, 0.26, 0.24]], [0xb8925a, 0xe0c890, null], [0x8a2e26, 0xd8a890, null]];
  // (The giants themselves are drawn, and cut down, one by one: see
  // CaveLayer and giantShrooms. Here, where each stands, how tall, its seed.)
  const giants = []; // [x, y, z, height, seed, ...]
  const giantMushroom = (x, y, z, room, s) => {
    const shroom = shroomOf(s), height = shroomHeight(shroom.kind, s, room);
    if (height < 1.4) return;
    giants.push(x, y, z, height, s);
    if (shroom.glows) lights.push(x, y + height * 0.85, z, 3);
    obstacles.push(x, z, Math.max(0.25, height * (shroom.kind === 2 ? 0.17 : 0.08)), y - 0.3, y + height);
  };
  // A rod from (ax, ay, az) to (bx, by, bz), tapering from r0 to r1: a root, a strand of web.
  const rod = (ax, ay, az, bx, by, bz, r0, r1, colour, glow = null, sides = 6) => {
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    if (len < 0.05) return;
    // (A web's threads, too fine for their ends to be seen: no caps on them. Half the triangles.)
    const g = new CylinderGeometry(r1, r0, len, sides, 1, sides <= 3).toNonIndexed();
    g.deleteAttribute('uv');
    g.translate(0, len / 2, 0);
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(bx - ax, by - ay, bz - az).normalize()));
    g.translate(ax - x0, ay, az - z0);
    piece(g, ax, ay, az, (c, cyv, v) => c.set(colour).multiplyScalar(0.85 + hash2(v, Math.round(ax * 7), seed + 61) * 0.25), glow);
  };
  // A spider's web, strung in the rock: its spokes run out from its middle
  // to where they meet the walls, floor and roof round it (so it's always
  // fastened to the cave, never standing on nothing), each its own length;
  // the spiral of its catching silk round them, sagging a little, a strand
  // or two broken. Set across the passage (its narrowest way), each its own
  // shape. None where there's too little rock round it to hold one.
  const webSpan = (grid.n - 1) * cell, webTop = yMin + (ny - 1) * cell;
  const rockAt = (px, py, pz) => px >= x0 && pz >= z0 && px <= x0 + webSpan && pz <= z0 + webSpan && py >= yMin && py <= webTop && sampleGrid(grid, px, py, pz) > 0.25;
  const web = (x, y, z, R, yaw, s) => {
    if (rockAt(x, y, z)) return;
    const N = 7 + Math.floor(hash2(Math.round(x * 3), Math.round(z * 3), seed + 71) * 5), reach = Math.max(2.5, R * 2.2);
    const rays = (yw) => {
      const ux = Math.cos(yw), uz = Math.sin(yw), out = [];
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2 + s * 6.28 + (hash2(k, Math.round(x * 5), seed + 73) - 0.5) * 0.5, ca = Math.cos(a), sa = Math.sin(a);
        let hit = null;
        for (let t = 0.3; t <= reach; t += 0.15) {
          const px = x + ux * ca * t, py = y + sa * t, pz = z + uz * ca * t;
          if (rockAt(px, py, pz)) {
            hit = [px, py, pz, t];
            break;
          }
        }
        out.push(hit);
      }
      return out;
    };
    // (The way across the passage: of a few turns, the one whose spokes meet rock soonest, and most often.)
    let best = null, bestScore = Infinity, bestYaw = yaw;
    for (let q = 0; q < 4; q++) {
      const yw = yaw + (q / 4) * Math.PI, hits = rays(yw), miss = hits.filter((h) => !h).length;
      const score = miss * 10 + hits.reduce((n, h) => n + (h ? h[3] : 0), 0);
      if (score < bestScore) (bestScore = score), (best = hits), (bestYaw = yw);
    }
    if (!best || best.filter((h) => !h).length > 1) return; // (too little to fasten it to)
    let span = 0;
    for (const h of best) if (h) span = Math.max(span, h[3]);
    webs.push(x, y, z, Math.min(span, 4) * 0.6, bestYaw); // (where it hangs, to be caught in: see CaveSystem.webAt)
    const silk = 0xd8d6cc, faint = [0.05, 0.05, 0.05];
    const was = into, from = webParts.length;
    into = webParts;
    for (let k = 0; k < N; k++) if (best[k]) rod(x, y, z, best[k][0], best[k][1], best[k][2], 0.012, 0.012, silk, faint, 3);
    // (The spiral: rings out from the middle, each spoke's own length setting how far out it reaches there.)
    const rings = 3 + Math.floor(hash2(Math.round(z * 3), Math.round(y * 3), seed + 79) * 4);
    for (let r = 1; r <= rings; r++) {
      const q = r / (rings + 1);
      for (let k = 0; k < N; k++) {
        const A = best[k], B = best[(k + 1) % N];
        if (!A || !B) continue;
        if (hash2(k * 13 + r, Math.round(x * 7), seed + 83) < 0.08) continue; // (a broken strand)
        const pa = [x + (A[0] - x) * q, y + (A[1] - y) * q, z + (A[2] - z) * q], pb = [x + (B[0] - x) * q, y + (B[1] - y) * q, z + (B[2] - z) * q];
        // (Sagging a touch between the spokes.)
        const mid = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2 - 0.04 * q * Math.hypot(pb[0] - pa[0], pb[2] - pa[2]), (pa[2] + pb[2]) / 2];
        rod(pa[0], pa[1], pa[2], mid[0], mid[1], mid[2], 0.008, 0.008, silk, faint, 3);
        rod(mid[0], mid[1], mid[2], pb[0], pb[1], pb[2], 0.008, 0.008, silk, faint, 3);
      }
    }
    into = was;
    let n = 0;
    for (let k = from; k < webParts.length; k++) n += webParts[k].attributes.position.count;
    webRanges.push(webVerts, n);
    webVerts += n;
  };
  // An egg sac: a pale lumpy ball of silk. (Drawn in CaveLayer, each clutch
  // of them together, so they can be burnt with a torch.)
  const egg = (x, y, z, r, clutch) => eggs.push(x, y, z, r, clutch);

  // A crust of something on the floor: a low, flat, lumpy patch (sulphur round a vent).
  const crust = (x, y, z, r, colours, s) => {
    const g = unit('dodec').scale(r, 0.06 + r * 0.08, r * (0.7 + s * 0.5));
    g.rotateY(s * 6.28);
    g.translate(x - x0, y + 0.02, z - z0);
    piece(g, x, y, z, (c, cyv, v) => c.set(colours[Math.floor(hash2(v, Math.round(x * 9), seed + 93) * colours.length)]));
  };
  // (Where the floor is at (x, z), searching down from y + 1 to y - 2: or null.)
  const floorNear = (x, y, z) => {
    if (f(x, y + 1, z) >= 0) return null;
    for (let h = y + 1; h > y - 2; h -= 0.15) if (f(x, h, z) >= 0) return h + 0.075;
    return null;
  };
  // Obsidian: black glass where the lava cooled fast at its edge, in sharp
  // shards and glassy lumps, catching the light on their faces.
  const OBSIDIAN = [0x16121c, 0x1e1a26, 0x0e0c12, 0x2a2636, 0x4a4660];
  const shards = (x, y, z, s) => {
    for (let k = 0; k < 4; k++) {
      const a = s * 6.28 + k * 1.9, d = k ? 0.35 + ((s * 7 + k * 0.3) % 1) * 0.5 : 0, sz = 0.16 + ((s * 13 + k * 0.41) % 1) * 0.22;
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = floorNear(px, y, pz);
      if (py === null) continue;
      const g = unit(k % 2 ? 'tet' : 'dodec').scale(sz, sz * (k % 2 ? 1.6 : 0.7), sz * 0.8);
      g.rotateZ((s - 0.5) * 0.8 + k);
      g.rotateY(a);
      g.translate(px - x0, py + sz * 0.25, pz - z0);
      piece(g, px, py, pz, (c, cyv, v) => c.set(OBSIDIAN[Math.floor(hash2(v, Math.round(px * 11), seed + 95) * OBSIDIAN.length)]));
    }
  };
  // Whether the floor at (x, y, z) is the lava's shore: lava lies close by, a little below it.
  const lavaShore = (x, y, z) => {
    if (field.volcAt(x, z) <= 0.45) return false;
    const here = field.volcanicFloor(x, z);
    if (y < here.lava - 0.1 || y > here.lava + 1.6) return false;
    for (const r of [1.8, 3.6]) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, vf = field.volcanicFloor(x + Math.cos(a) * r, z + Math.sin(a) * r);
      if (vf.floor < vf.lava - 0.3 && Math.abs(vf.lava - here.lava) < 1) return true;
    }
    return false;
  };
  // A fossil in a sandstone wall: an ammonite, its coiled shell turned to
  // stone and weathered out in relief, a hand or two across.
  const ammonite = (x, y, z, nx, nz, R, s) => {
    const q = new Quaternion().setFromUnitVectors(UP, new Vector3(nx, 0, nz).normalize());
    const parts2 = [unit('cyl108').scale(R, 0.05, R)];
    for (let k = 0; k < 14; k++) {
      const t = k / 13, a = t * Math.PI * 4 + s * 6.28, r = R * (0.12 + 0.8 * t), w = 0.03 + 0.07 * t;
      const g = unit('box').scale(w * 1.6, 0.05 + 0.03 * t, R * 0.5 * (0.3 + t) * 0.6);
      g.rotateY(-a);
      g.translate(Math.cos(a) * r, 0.04, Math.sin(a) * r);
      parts2.push(g);
    }
    for (const g of parts2) {
      g.rotateY(s * 3);
      g.applyQuaternion(q);
      g.translate(x - x0, y, z - z0);
      piece(g, x, y, z, (c, cyv, v) => c.set(hash2(v, 5, seed + 97) < 0.3 ? 0xb8a882 : 0xdacfae));
    }
  };
  // A wind-carved arch in the dry caves: a fin of banded sandstone worn
  // through, standing over the floor on its two feet, `R` across and `t`
  // thick, turned `yaw`. You walk under it (or climb it). False if there's
  // no room for one.
  const BANDS = [0xc8946a, 0xd8a878, 0xb8805a, 0xe0b88a, 0xa8704e];
  const arch = (x, y, z, R, t, yaw, s) => {
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), H = 1.15;
    // (Both feet on the floor, and the whole of its span in the open.)
    for (const side of [1, -1]) {
      const fx = x + ux * R * side, fz = z + uz * R * side;
      if (f(fx, y - 0.7, fz) < 0 || f(fx, y + 0.6, fz) >= 0) return false;
    }
    for (let a = 0.35; a < Math.PI; a += 0.35) if (f(x + ux * R * Math.cos(a), y + R * H * Math.sin(a), z + uz * R * Math.cos(a)) > -0.4) return false;
    if (f(x, y + R * H + t * 1.2, z) >= 0 || f(x, y + 1, z) >= 0) return false;
    const g = new TorusGeometry(R, t, 5, 14, Math.PI).toNonIndexed();
    g.deleteAttribute('uv');
    g.scale(1, H, 1.8);
    g.rotateY(yaw);
    g.translate(x - x0, y - 0.2, z - z0);
    piece(g, x, y, z, (c, cyv, v) => c.set(BANDS[Math.floor((cyv - y) * 2.2 + hash2(v, 3, seed + 99) * 0.6 + s * 5) % BANDS.length]).multiplyScalar(0.9 + hash2(v, 7, seed + 99) * 0.18));
    for (const side of [1, -1]) {
      // (Its feet, spreading where they stand.)
      const fx = x + ux * R * side, fz = z + uz * R * side, b = unit('dodec').scale(t * 1.5, t * 1.1, t * 2);
      b.rotateY(yaw);
      b.translate(fx - x0, y + t * 0.3, fz - z0);
      piece(b, fx, y, fz, (c, cyv, v) => c.set(BANDS[(v + Math.floor(s * 7)) % BANDS.length]).multiplyScalar(0.85));
    }
    // (Solid all along it: round its feet, over your head at the top.)
    for (let a = 0; a <= Math.PI + 1e-6; a += Math.PI / 12) {
      const px = x + ux * R * Math.cos(a), pz = z + uz * R * Math.cos(a), py = y - 0.2 + R * H * Math.sin(a);
      obstacles.push(px, pz, t * 1.35, a < 0.5 || a > Math.PI - 0.5 ? y - 0.3 : py - t * H, py + t * H);
    }
    return true;
  };
  // A geode room: a hollow in the rock its walls and roof all lined with
  // crystal points, glittering in a torch's light and glowing faintly of
  // themselves; geodes lying on its floor, to crack open. Only in a hollow
  // closed in nearly all round; false where there's none.
  const geodeRoom = (x, y, z, s) => {
    const hits = [];
    for (let k = 0; k < 48; k++) {
      const dy = 1 - ((k + 0.5) / 48) * 2, rr = Math.sqrt(1 - dy * dy), a = k * 2.39996 + s * 6.28, dx = Math.cos(a) * rr, dz = Math.sin(a) * rr;
      for (let t = 0.6; t <= 7; t += 0.3) {
        const px = x + dx * t, py = y + dy * t, pz = z + dz * t;
        if (px < x0 + 1 || pz < z0 + 1 || px > x0 + webSpan - 1 || pz > z0 + webSpan - 1) break;
        if (f(px, py, pz) >= 0) {
          hits.push([px, py, pz, dx, dy, dz]);
          break;
        }
      }
    }
    if (hits.length < 38) return false;
    const [lo, hi, glow] = CRYSTALS[Math.floor(s * 991) % CRYSTALS.length];
    for (const [px, py, pz, dx, dy, dz] of hits) {
      if (dy < -0.55) continue; // (the floor left clear to walk on)
      const q = new Quaternion().setFromUnitVectors(UP, new Vector3(-dx, -dy, -dz));
      for (let m = 0; m < 3; m++) {
        const h = hash2(Math.round(px * 7) + m, Math.round(pz * 7 + py * 3), seed + 101), len = 0.25 + h * 0.55, r = len * 0.22;
        const g = unit('cone6').scale(r, len, r);
        g.translate(0, len / 2, 0);
        g.rotateZ((h - 0.5) * 0.9);
        g.rotateX((m - 1) * 0.35);
        g.applyQuaternion(q);
        const ox = (m - 1) * 0.35 * (dz || 1), oz = (m - 1) * 0.35 * -dx;
        g.translate(px + dx * 0.15 + ox - x0, py + dy * 0.15, pz + dz * 0.15 + oz - z0);
        low.set(lo);
        tip.set(hi);
        piece(g, px, py, pz, (c, cyv, v) => c.copy(low).lerp(tip, 0.3 + 0.7 * hash2(v, Math.round(px * 10), seed + 103)), glow);
      }
    }
    lights.push(x, y + 0.5, z, 2);
    // (On its floor: geodes, whole, and a crystal or two broken off.)
    for (let k = 0; k < 4; k++) {
      const a = s * 9 + k * 1.7, d = 0.8 + k * 0.5, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = floorNear(px, y - 1.2, pz);
      if (py !== null) found.push(k < 3 ? 15 : 2, px, py, pz, (a * 3) % 6.28, k < 3 ? 0.9 + ((s * 7 + k * 0.3) % 1) * 0.5 : 1);
    }
    return true;
  };

  // Crystal caverns, under the high roofs: great beams of crystal, like
  // the cave of the giant crystals, lying across one another at all angles,
  // milk-white, pale blue, rose or honey, the size of trees.
  // (Lit by what glows round them, not glowing themselves.)
  const BEAMS = [[0xd8e4ea, 0xf8fcff, null], [0xb8d8ec, 0xe8f6ff, null], [0xe8c8d4, 0xfff0f4, null], [0xe8d0a0, 0xfff4dc, null], [0xc0e8d8, 0xf0fff8, null]];
  const beam = (x, y, z, len, r, yaw, pitch, s) => {
    const [lo, hi, glow] = BEAMS[Math.floor(s * 997) % BEAMS.length];
    const body = unit('cyl108').scale(r, len, r);
    body.translate(0, len / 2, 0);
    const point = unit('cone6').scale(r, r * 1.6, r);
    point.translate(0, len + r * 0.8, 0);
    for (const g of [body, point]) {
      g.deleteAttribute('uv');
      g.rotateZ(pitch);
      g.rotateY(yaw);
      g.translate(x - x0, y - 0.6, z - z0);
      low.set(lo);
      tip.set(hi);
      piece(g, x, y, z, (c, cyv, v) => c.copy(low).lerp(tip, 0.4 + 0.6 * hash2(v, Math.round(x * 10), seed + 47)), glow);
    }
    // (All of it in the way, foot to point: walking or swimming, you go round it, under it or over it, never through.)
    along(x, y - 0.6, z, len + r * 1.6, r * 1.05, yaw, pitch, false);
  };

  for (let gz = step / 2; gz < field.chunkSize; gz += step) {
    for (let gx = step / 2; gx < field.chunkSize; gx += step) {
      const wx0 = x0 + gx, wz0 = z0 + gz;
      const h = hash2(Math.round(wx0), Math.round(wz0), seed);
      if (h > 0.85) continue;
      const x = wx0 + (hash2(Math.round(wx0), 7, seed) - 0.5) * cell;
      const z = wz0 + (hash2(Math.round(wz0), 9, seed) - 0.5) * cell;
      const surface = gridHeight(grid, x, z);

      // Walk down the column, finding floors (air above rock) and the roof above each.
      let prev = f(x, yMin + (ny - 1) * cell, z);
      for (let y = yMin + (ny - 2) * cell; y > yMin; y -= cell * 0.5) {
        const v = f(x, y, z);
        if (prev < 0 && v >= 0 && y < surface - 4) {
          // Refine the floor.
          let lo = y, hi = y + cell * 0.5;
          for (let r = 0; r < 5; r++) {
            const mid = (lo + hi) / 2;
            if (f(x, mid, z) >= 0) lo = mid;
            else hi = mid;
          }
          const floor = (lo + hi) / 2;
          let roof = floor + 0.5;
          while (roof < floor + 90 && f(x, roof, z) < 0) roof += roof < floor + 30 ? 0.5 : 2;
          const gap = roof - floor;
          const kind = biomeIn(grid, x, floor, z);
          // Nothing on the floor of an entrance tunnel: keep the way in clear.
          const inEntrance = entrances.some((e) => CaveField.inBuilt(e, x, floor, z) || CaveField.ramp(e, x, floor + 1, z) < 1.5);
          const flat = !inEntrance && f(x, floor + 0.6, z) < -0.3 && f(x + 1.5, floor - 0.5, z) >= 0 && f(x - 1.5, floor - 0.5, z) >= 0;
          const r1 = hash2(Math.round(x * 3), Math.round(floor * 3), seed + 1);
          const r2 = hash2(Math.round(z * 3), Math.round(roof * 3), seed + 2);
          const r3 = hash2(Math.round(x * 5 + 3), Math.round(roof * 5 - z), seed + 4);
          if (!inEntrance && gap > 2.2 && f(x, floor + 0.4, z) < -0.2) floors.push(x, floor, z, hash2(Math.round(x * 7), Math.round(floor * 7), seed + 5), roof);
          if (gap > 9 && h < 0.4) roofs.push(x, roof, z, r3);
          if (kind === 5) {
            // Crystal caverns: clusters all over the floor, great ones under the
            // high roofs, and more hanging from the roof.
            if (h < 0.45 && gap > 2.5 && !inEntrance) {
              const giant = gap > 12 && r1 < 0.15;
              crystalCluster(x, floor, z, Math.min(gap * 0.7, giant ? 5 + r2 * 7 : 0.6 + r1 * 2.6), r1, false);
            }
            if (gap > 4 && r2 < 0.35) crystalCluster(x + 0.4, roof, z - 0.3, Math.min(gap * 0.35, 0.6 + r3 * 2.2), r2, true);
            // (And the great beams, where the cavern's big enough for them.)
            // (In a giant crystal shaft, far up its height, enormous ones crossing it.)
            if (gap > 45 && r3 < 0.3) {
              const n = 1 + Math.floor(r1 * 2);
              for (let k = 0; k < n; k++) {
                const yaw = (r2 + k * 0.41) * Math.PI * 2, pitch = 1.0 + ((r1 * 5 + k * 0.27) % 1) * 0.5;
                const len = Math.min(gap * 0.9, 20 + ((r3 * 17 + k * 0.61) % 1) * 30), r = 0.9 + len * 0.03;
                beam(x + k * 1.2, floor + ((r2 * 11 + k * 0.3) % 1) * gap * 0.35, z - k, len, r, yaw, pitch, (r1 + k * 0.23) % 1);
              }
            }
            if (gap > 9 && r3 < 0.1 && !inEntrance) {
              const n = 1 + Math.floor(r1 * 3);
              for (let k = 0; k < n; k++) {
                const yaw = (r2 + k * 0.37) * Math.PI * 2, pitch = 0.5 + ((r1 * 7 + k * 0.31) % 1) * 0.8;
                const len = Math.min(gap * 1.4, 7 + ((r3 * 31 + k * 0.53) % 1) * 15), r = 0.35 + len * 0.045;
                beam(x + (k - 1) * 0.8, floor, z + ((k * 0.7) % 1.4) - 0.7, len, r, yaw, pitch, (r2 + k * 0.19) % 1);
              }
            }
          } else if (kind === 6) {
            // Mushroom forests: the giants, and between them clumps of small ones.
            if (h < 0.32 && gap > 2.6 && !inEntrance && f(x, floor + 0.6, z) < -0.2) giantMushroom(x, floor, z, gap, (r1 * 0.7 + r2 * 0.3 + h) % 1); else if (h < 0.5 && gap > 1.6 && !inEntrance) {
              into = plants;
              for (let m = 0; m < 3 + Math.floor(r2 * 3); m++) {
                const a = m * 2.4 + r1 * 9, d = 0.15 + (m % 3) * 0.2, mx = x + Math.cos(a) * d, mz = z + Math.sin(a) * d;
                const hgt = 0.1 + ((m * 0.37 + r3) % 1) * 0.35;
                box(mx, floor + hgt / 2, mz, 0.04, hgt, 0.04, 0xe0d4c0);
                const capG = unit('cone5').scale(0.07 + hgt * 0.35, 0.06 + hgt * 0.15, 0.07 + hgt * 0.35);
                capG.deleteAttribute('uv');
                capG.translate(mx - x0, floor + hgt + 0.02, mz - z0);
                const [cd, , cg] = CAPS[Math.floor(r3 * 991 + m) % CAPS.length];
                piece(capG, mx, floor, mz, (c) => c.set(cd), cg);
              }
              into = parts;
            }
          } else if (kind === 7 && gap > 2.5 && r1 < 0.55) {
            // Root caves: the jungle's great roots down through the roof,
            // thick as trunks, curving down the walls into the floor; finer
            // ones hanging (see the vines below).
            const n = 1 + Math.floor(r2 * 3);
            for (let k = 0; k < n; k++) {
              const ox = (hash2(k, Math.round(x * 5), seed + 31) - 0.5) * step, oz = (hash2(k + 3, Math.round(z * 5), seed + 31) - 0.5) * step;
              const ex = x + ox * 1.6 + (r3 - 0.5) * 3, ez = z + oz * 1.6 + (r1 - 0.5) * 3;
              const r = 0.25 + ((r2 * 7 + k * 0.37) % 1) * 0.6;
              rod(x + ox, roof + 0.8, z + oz, (x + ox + ex) / 2, roof - gap * 0.45, (z + oz + ez) / 2, r, r * 0.85, 0x5a4230);
              rod((x + ox + ex) / 2, roof - gap * 0.45, (z + oz + ez) / 2, ex, floor - 0.4, ez, r * 0.85, r * 0.6, 0x4e3a2a);
              obstacles.push(ex, ez, r * 0.9, floor - 0.3, floor + gap * 0.5);
            }
          } else if (kind === 8 && gap > 2.2) {
            // Spiders' dens: webs strung across the passage, wall to roof, and
            // clusters of pale egg sacs stuck to the floor and walls.
            if (r1 < 0.5) web(x, floor + Math.min(gap * 0.55, 1.2 + r2 * 3), z, Math.min(gap * 0.45, 1.6 + r3 * 2.4), r2 * Math.PI, r3);
            if (r2 < 0.3 && !inEntrance) {
              for (let k = 0; k < 3 + Math.floor(r3 * 5); k++) {
                const a = k * 2.3 + r1 * 9, d = 0.2 + (k % 3) * 0.25, ex = x + Math.cos(a) * d, ez = z + Math.sin(a) * d;
                egg(ex, floor + 0.12, ez, 0.16 + ((r3 * 13 + k * 0.41) % 1) * 0.18, clutches);
              }
              clutches++;
            }
          } else if (kind === 9 || kind === 10) {
            // Silver mist caverns: banks of low drifting fog over the floors.
            // Firefly hollows: swarms of fireflies drifting in the dark, and
            // moss and ferns on the floor. (Drawn and moved in CaveLayer.)
            if (kind === 9 && gap > 2 && r1 < 0.6) drift.push(x, floor + 0.6, z, 0);
            if (kind === 10 && gap > 2.5 && r1 < 0.5) {
              drift.push(x, floor + Math.min(gap * 0.5, 1 + r2 * 2.5), z, 1);
              lights.push(x, floor + 1.5, z, 4);
            }
            if (kind === 10 && !inEntrance && r2 < 0.4) {
              into = plants;
              fern(x + 0.3, floor, z - 0.2, 0.8 + r3, r1);
              into = parts;
            }
          } else if (h < 0.55) {
            if (gap > 3 && gap < 40 && r1 < 0.16 && flat) {
              // A column: stalagmite and stalactite grown together, in any
              // cave where the roof's in reach (great ones under high roofs).
              const radius = 0.5 + r2 * 0.8 + gap * 0.07;
              lathe(x, floor - 0.4, z, radius, gap + 0.8, false, r1, kind, true);
              obstacles.push(x, z, radius * 0.75, floor - 0.3, roof);
            } else {
              const soft = r2 > 0.22 || kind === 1; // (most rounded and soft-topped; a few sharp)
              if (gap > 3.5 && flat && r1 < (kind === 2 ? 0.7 : 0.55)) {
                // (Volcanic: squat basalt; ice: thin and tall. Where the roof's
                // high, some grow huge: towers of stone half way to it.)
                const giant = gap > 14 && r1 < 0.24 ? 2.6 : 1;
                const height = Math.min(gap * (giant > 1 ? 0.6 : 0.45), (kind === 3 ? 2.5 + r1 * 10 : 2 + r1 * 9) * giant) * (kind === 2 ? 0.6 : 1);
                const radius = height * (kind === 2 ? 0.32 : kind === 3 ? 0.12 : 0.18 + r2 * 0.08) * (soft ? 1.2 : 1);
                if (soft && kind !== 3) lathe(x, floor - 0.3, z, radius, height + 0.3, false, r1, kind);
                else cone(x, floor - 0.3, z, radius, height + 0.3, false, r1, kind);
                obstacles.push(x, z, radius * 0.8, floor - 0.3, floor + height);
                // (And the stalactite over it, reaching down: sometimes near enough to touch.)
                if (r3 < 0.35 && gap > height + 2) {
                  const down = Math.min(gap - height - (r3 < 0.12 ? 0.1 : 1.2), (gap - height) * 0.9);
                  if (down > 1) lathe(x, roof + 0.3, z, Math.min(radius, down * 0.25), down + 0.3, true, r2, kind);
                }
              }
              if (gap > 4 && r2 < (kind === 3 ? 0.85 : 0.5)) {
                // (Icicles: many, long and thin.)
                const height = Math.min(gap * 0.4, kind === 3 ? 2 + r2 * 10 : 1.5 + r2 * 8);
                if (kind !== 3 && r1 > 0.3) lathe(x + 0.4, roof + 0.3, z - 0.3, height * 0.2, height + 0.3, true, r2, kind);
                else cone(x + 0.4, roof + 0.3, z - 0.3, height * (kind === 3 ? 0.09 : 0.17), height + 0.3, true, r2, kind);
                if (kind === 3 && r2 < 0.4) cone(x - 0.5, roof + 0.2, z + 0.4, height * 0.06, height * 0.7, true, r1, kind);
              }
            }
          }
          // Lush: vines hanging from the roof, of several kinds (see
          // CaveLayer: drawn there, so they swing aside as you push through).
          // [x, top, z, length, kind, width, turn]: kinds 0 a thin strand, 1 a
          // leafy vine, 2 a wide curtain of them, 3 one hung with glowberries.
          // (A few pale root strands in the plain caves too.)
          if ((kind === 1 && gap > 3 && r3 < 0.85) || (kind === 7 && gap > 3 && r3 < 0.7) || (kind === 0 && gap > 3 && r3 < 0.06)) {
            for (let k = 0; k < (kind === 1 ? 6 : kind === 7 ? 4 : 2); k++) {
              const hv = hash2(k, Math.round(x * 9), seed + 6);
              const len = Math.min(gap - 1.4, 1.5 + hv * hv * 9);
              const ox = (hash2(k, Math.round(z * 9), seed + 7) - 0.5) * step, oz = (hash2(k + 5, Math.round(x * 9), seed + 7) - 0.5) * step;
              if (len < 1 || f(x + ox, roof - 0.3, z + oz) >= 0) continue;
              // (The roof right over it: hung from the rock itself.)
              let top = roof - 0.3;
              while (top < roof + 2 && f(x + ox, top + 0.2, z + oz) < 0) top += 0.2;
              const pick = hash2(k + 9, Math.round((x - z) * 7), seed + 8);
              const vk = kind === 0 || kind === 7 ? 0 : pick < 0.3 ? 0 : pick < 0.62 ? 1 : pick < 0.82 ? 2 : 3;
              vines.push(x + ox, top + 0.1, z + oz, Math.min(len, top - floor - 1.2), vk, vk === 2 ? 0.8 + pick : 0.8 + hv * 0.6, pick * 6.28);
            }
          }
          // Volcanic: geysers here and there on the floor, some steaming.
          if (kind === 2 && !inEntrance && flat && gap > 5 && r3 > 0.78) {
            const R = 1.4 + (r3 - 0.78) * 9, H = 0.8 + r2 * 1.8;
            const lip = geyser(x + 0.3, floor, z + 0.3, R, H, r1);
            if (r1 < 0.65) geysers.push(x + 0.3, lip, z + 0.3, 0.6 + r2);
            // (Sulphur crusted yellow round it, where its steam has settled: to be scraped up.)
            for (let k = 0; k < 5; k++) {
              const a = r1 * 6.28 + k * 0.9, d = R * 0.85 + 0.3 + (k % 3) * 0.55, px = x + 0.3 + Math.cos(a) * d, pz = z + 0.3 + Math.sin(a) * d, py = floorNear(px, floor, pz);
              if (py === null) continue;
              crust(px, py, pz, 0.35 + ((r2 * 7 + k * 0.37) % 1) * 0.45, [0xd8c030, 0xe8d850, 0xc0a828, 0xf0e070, 0xa89a40], (r3 * 5 + k * 0.29) % 1);
              if (k === 1 && r2 < 0.5) found.push(17, px, py, pz, a % 6.28, 0.8);
            }
          }
          // Obsidian at the lava's edge, where it cooled fast into black glass.
          if (kind === 2 && !inEntrance && gap > 2 && r1 > 0.45 && lavaShore(x, floor, z)) {
            shards(x, floor, z, r2);
            if (r1 > 0.7) found.push(16, x, floor, z, r3 * 6.28, 0.8 + r2 * 0.5);
          }
          // The dry caves: fossils weathered out in the walls; arches the wind has carved.
          if (kind === 4 && !inEntrance) {
            const r4 = hash2(Math.round(x * 7 + 1), Math.round(floor * 5 + z), seed + 97);
            if (r4 < 0.04 && gap > 2.4) {
              const a = r4 * 104.7, ux = Math.cos(a), uz = Math.sin(a), wy = floor + 0.9 + r2;
              for (let t = 0.5; t < 6; t += 0.25) {
                if (f(x + ux * t, wy, z + uz * t) < 0) continue;
                // (Just short of where the rock begins, facing back out of it.)
                ammonite(x + ux * (t - 0.12), wy, z + uz * (t - 0.12), -ux, -uz, 0.22 + r3 * 0.3, r1);
                break;
              }
            }
            if (r4 > 0.955 && gap > 6.5 && flat) arch(x, floor, z, Math.min(gap * 0.4, 2.4 + r2 * 3), 0.4 + r3 * 0.35, r1 * Math.PI, r2);
          }
          // A geode room, in a hollow closed in nearly all round (one in a chunk, in some chunks).
          if (geodes && !inEntrance && floor < -20 && gap > 2.8 && gap < 9 && r3 < 0.08 && (kind === 0 || kind === 3 || kind === 4) && geodeRoom(x, floor + Math.min(gap * 0.5, 2.2), z, r1)) geodes = 0;
          // Boulders on the floor, here and there (squat and dark in volcanic
          // country, pale in the ice).
          // (Mostly knee-high, a few great ones: up to six metres, where there's room.)
          if (!inEntrance && gap > 2.8 && r2 > 0.86 && f(x, floor - 0.6, z) >= 0) {
            const t = (r2 - 0.86) / 0.14;
            const big = t > 0.8 ? ((t - 0.8) / 0.2) * 4.6 : 0;
            const r = Math.min(0.45 + 1.1 * t + big, gap * 0.45);
            boulder(x + 0.6, floor, z - 0.4, r, PALETTES[kind].wall[Math.floor(r1 * 5) % PALETTES[kind].wall.length], r1, kind === 3 ? [0.03, 0.06, 0.09] : null);
          }
          // Lush: ferns, moss in soft clumps and small mushrooms over the floor.
          if (kind === 1 && !inEntrance && gap > 1.6) {
            into = plants;
            // (Each growing out square from the rock it's on: leaning with
            // the slope, not all bolt upright. `from`: where its pieces start.)
            const lean = (from, px, py, pz) => {
              const e = 0.4, fy0 = py + 0.15;
              const n = new Vector3(f(px - e, fy0, pz) - f(px + e, fy0, pz), f(px, fy0 - e, pz) - f(px, fy0 + e, pz), f(px, fy0, pz - e) - f(px, fy0, pz + e));
              if (!(n.lengthSq() > 1e-9)) return;
              n.normalize();
              if (n.y < 0.25) return; // (a wall: left as it is)
              n.lerp(UP, 0.2).normalize();
              const q = new Quaternion().setFromUnitVectors(UP, n), bx = px - x0, bz = pz - z0;
              for (let k = from; k < plants.length; k++) plants[k].translate(-bx, -py, -bz).applyQuaternion(q).translate(bx, py, bz);
            };
            for (let k = 0; k < 7; k++) {
              const ox = (hash2(k, Math.round(x * 11), seed + 15) - 0.5) * step, oz = (hash2(k + 3, Math.round(z * 11), seed + 15) - 0.5) * step;
              let fy = floor + 0.5;
              while (fy > floor - 1.5 && f(x + ox, fy, z + oz) < 0) fy -= 0.15;
              if (fy <= floor - 1.5 || f(x + ox, fy + 0.6, z + oz) >= 0) continue;
              const pick = hash2(k + 7, Math.round((x + z) * 5), seed + 16);
              const from = plants.length;
              // (Mostly moss: soft cushions of it all over the floor; ferns among it.)
              if (pick < 0.2) fern(x + ox, fy, z + oz, 0.8 + pick * 4, pick * 9);
              else if (pick < 0.32) sprout(x + ox, fy, z + oz, pick);
              else if (pick < 0.93) {
                // A cushion of moss: lumpy, and speckled (each little facet
                // its own green, a few paler or yellowed), tufts poking up.
                const r = 0.3 + (pick - 0.32) * 1.4;
                const g = unit('ico1').scale(r, r, r);
                g.deleteAttribute('uv');
                const pos = g.attributes.position;
                for (let v = 0; v < pos.count; v++) {
                  const k = 1 + 0.18 * Math.sin(pos.getX(v) * 23 + pos.getZ(v) * 17) * Math.sin(pos.getY(v) * 19);
                  pos.setXYZ(v, pos.getX(v) * k, pos.getY(v) * k, pos.getZ(v) * k);
                }
                g.scale(1.4, 0.32, 1.2);
                g.translate(x + ox - x0, fy + 0.02, z + oz - z0);
                piece(g, x, fy, z, (c, cyv, v) => {
                  const h = hash2(v, Math.round((x + ox) * 50 + (z + oz) * 30), seed + 31);
                  c.set(h < 0.08 ? 0x8aa24e : h < 0.16 ? 0x2e4a1e : MOSS[Math.floor(h * 31) % MOSS.length]);
                });
                for (let t = 0; t < 4; t++) {
                  const a = t * 1.7 + pick * 20, d = r * 0.6 * ((t * 37) % 10) / 10;
                  const tuft = unit('cone4').scale(0.025, 0.12 + (t % 2) * 0.08, 0.025);
                  tuft.deleteAttribute('uv');
                  tuft.translate(x + ox + Math.cos(a) * d - x0, fy + r * 0.3 + 0.06, z + oz + Math.sin(a) * d - z0);
                  piece(tuft, x, fy, z, (c) => c.set(t % 2 ? 0x6a9a44 : 0x7aaa50));
                }
              } else {
                // A clump of little pale mushrooms in the moss (none of them glowing: the lush caves are dark, like any).
                for (let m = 0; m < 5; m++) {
                  const mx = x + ox + Math.cos(m * 2.4 + pick * 9) * 0.18 * (m % 3), mz = z + oz + Math.sin(m * 2.4 + pick * 9) * 0.18 * (m % 3), h = 0.08 + (m % 3) * 0.06;
                  box(mx, fy + h / 2, mz, 0.025, h, 0.025, 0xd8cfb8);
                  const cap = unit('cone7').scale(0.06 + (m % 2) * 0.03, 0.05, 0.06 + (m % 2) * 0.03);
                  cap.deleteAttribute('uv');
                  cap.translate(mx - x0, fy + h + 0.02, mz - z0);
                  piece(cap, mx, fy, mz, (c) => c.set(m % 2 ? 0xb89a72 : 0xc8b08a));
                }
              }
              lean(from, x + ox, fy, z + oz);
            }
            into = parts;
          }
          // Glow-worms: tiny lights speckling the roofs: thick in the lush
          // caves, and elsewhere only a cluster here and there. (The nearest
          // of them light the cave round them: see CaveLayer.) Each just a
          // speck: a little four-sided point of light.
          // (Not in the lush caves: no glowing there.)
          const worms = kind === 0 && gap > 7 && r3 < 0.05;
          if (worms) {
            lights.push(x, roof - 0.8, z, 0);
            const big = gap > 25 ? 0.13 : 0.08;
            for (let k = 0; k < 8; k++) {
              const ox = (hash2(k, Math.round(x * 13), seed + 8) - 0.5) * step, oz = (hash2(k + 9, Math.round(z * 13), seed + 8) - 0.5) * step;
              let ry = roof;
              while (ry > roof - 3 && f(x + ox, ry, z + oz) >= 0) ry -= 0.25;
              if (ry <= roof - 3) continue;
              const g = unit('tet').scale(big, big, big);
              g.deleteAttribute('uv');
              g.translate(x + ox - x0, ry + 0.05, z + oz - z0);
              piece(g, x, ry, z, (c) => c.set(0x9affe8), [0.5, 1.1, 1.0]);
            }
          }
          y = floor - cell; // continue below this floor
          prev = f(x, y, z);
          continue;
        }
        prev = v;
      }
    }
  }
  // What's to be found on the cave floors: [kind, x, y, z, turn, size, ...].
  // Kinds: 1 iron ore, 2 crystals, 3 glowcaps, 4 bones, 5 coal, 6 gold ore,
  // 7 cave mushrooms, 8 deathcaps, 10 magnetite, 11 bat guano, 13 star metal,
  // 12 a bat roost (on the roof over it). The deeper, the richer: iron
  // and coal everywhere; magnetite, the dark ore steel is made from, in a
  // band just above the volcanic depths; gold only far down, past 60; star
  // metal down in the volcanic caves themselves.
  const features = [];
  let iron = 0;
  for (let k = 0; k < floors.length; k += 5) {
    const [x, y, z, r, roof] = floors.slice(k, k + 5);
    const kind = biomeIn(grid, x, y, z);
    const deep = Math.min(1, Math.max(0, -y / 100));
    // (Still pools in hollows of the floor: only where the floor holds water.)
    // A pond, where the floor dips into a hollow: the water lies level in
    // it, up to a little below its rim all round (the sheet reaches past
    // the shore, under the rock, so its edge is wherever water meets
    // floor), never hanging over a drop.
    if (r > (kind === 2 ? 0.76 : 0.84) && kind !== 3 && kind !== 1) {
      const level = y + 0.75, R = 3 + (r - 0.84) * 28;
      let rim = 0, sound = true;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        if (f(x + Math.cos(a) * R, level + 0.1, z + Math.sin(a) * R) >= 0) rim++;
        if (k % 3 === 0 && f(x + Math.cos(a) * R * 0.5, level - 2.5, z + Math.sin(a) * R * 0.5) < 0) sound = false;
      }
      if (rim >= 10 && sound && f(x, level + 0.4, z) < 0) {
        pools.push(x, level, z, R + 0.6);
        continue;
      }
    }
    const table = [
      [1, 0.04 + 0.03 * deep],
      [5, kind === 2 ? 0.01 : 0.03],
      // (Magnetite in a band just above the volcanic depths, 60 to 90 m down; star metal only down in the volcanic caves themselves.)
      [10, y < -55 && y > -95 ? (kind === 2 ? 0.02 : 0.05) : 0],
      [13, kind === 2 && y < -85 ? 0.014 : 0],
      [6, y < -60 ? 0.012 + 0.02 * deep : 0],
      [2, kind === 3 ? 0.07 : kind === 5 ? 0.16 : 0.025 + 0.03 * deep],
      [3, kind === 6 ? 0.16 : kind === 1 || kind === 2 || kind === 3 || kind === 5 ? 0 : 0.05], // (glowcaps: none in the lush caves, which have no glowing in them)
      [7, kind === 6 ? 0.12 : kind === 1 ? 0.07 : kind === 0 || kind === 4 ? 0.035 : 0],
      [8, kind === 2 || kind === 3 || kind === 5 ? 0 : kind === 6 ? 0.04 : 0.018],
      [4, 0.015],
      [11, kind === 0 || kind === 1 || kind === 4 ? (roof - y > 9 ? 0.03 : 0.006) : 0],
      // (A geode now and then, deep down; fossils weathered out of the dry caves' sandstone.)
      [15, y < -35 && kind !== 2 ? 0.006 : 0],
      [18, kind === 4 ? 0.025 : 0],
    ];
    let acc = 0, pick = 0;
    for (const [id, chance] of table) {
      acc += chance;
      if (r < acc) {
        pick = id;
        break;
      }
    }
    if (!pick) continue;
    if (pick === 1) iron++;
    const size = pick === 1 ? 0.8 + (r * 37 % 1) * 0.4 : pick === 5 ? 1.6 + (r * 37 % 1) * 0.8 : pick === 6 || pick === 10 ? 1.3 + (r * 37 % 1) * 0.4 : pick === 15 ? 0.9 + (r * 37 % 1) * 0.5 : 0.7 + (r * 13 % 1) * 0.8;
    features.push(pick, x, y, z, r * 71 % 6.28, size);
    if (pick === 11 && roof - y > 6) features.push(12, x, roof, z, r * 31 % 6.28, 1); // (the roost the guano fell from)
  }
  for (let k = 0; iron < 2 && k < floors.length; k += 5 * 5) {
    const [x, y, z, r] = floors.slice(k, k + 4);
    if (r < 0.35) continue; // (something's there already)
    features.push(1, x, y, z, r * 71 % 6.28, 0.9);
    iron++;
  }
  // Bat roosts on the high roofs of the plainer caves, too.
  for (let k = 0; k < roofs.length; k += 4) {
    const [x, y, z, r] = roofs.slice(k, k + 4);
    const kind = biomeIn(grid, x, y, z);
    if (r < 0.03 && (kind === 0 || kind === 1 || kind === 4 || kind === 6)) features.push(12, x, y, z, r * 97 % 6.28, 1);
  }
  const merge = (list) => {
    if (!list.length) return null;
    const g = mergeGeometries(list);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  };
  for (const v of found) features.push(v);
  return { geometry: merge(parts), plants: merge(plants), webGeometry: merge(webParts), webRanges, obstacles, features, pools, vines, lights, geysers, giants, drift, webs, eggs };
}

// What each kind of glowing thing (see decorateChunk's `lights`) casts on
// the rock round it: its colour, and how far it reaches.
const GLOW_LIGHTS = [
  [new Color(0x7ae8e0), 16], // glow-worms on the roof
  [new Color(0x8affc8), 12], // a clump of glowcaps
  [new Color(0xb69aff), 14], // a crystal cluster
  [new Color(0x6ae0d0), 22], // a glowing giant mushroom's cap
  [new Color(0xffc850), 14], // a swarm of fireflies
];

/**
 * The light of everything that glows in a chunk, laid into its rock and
 * all on it (added to the `glow` each vertex already gives off): so every
 * glowing thing lights the cave round it however far off you are, not only
 * the few nearest you that are lent real lights (see CaveLayer). Each
 * light falls off with distance and lights the faces turned towards it.
 */
function bakeGlow(geometries, lights, x0, z0) {
  if (!lights.length) return;
  // (The lights gathered into 4 m cells first: the glow-worms' are thick on a lush cave's roof.)
  const cells = new Map();
  for (let k = 0; k < lights.length; k += 4) {
    const type = lights[k + 3], x = lights[k] - x0, y = lights[k + 1], z = lights[k + 2] - z0;
    const key = `${type},${Math.floor(x / 4)},${Math.floor(y / 4)},${Math.floor(z / 4)}`;
    const c = cells.get(key);
    if (c) (c.x += x), (c.y += y), (c.z += z), c.n++;
    else cells.set(key, { type, x, y, z, n: 1 });
  }
  const list = [...cells.values()].map((c) => {
    const [colour, reach] = GLOW_LIGHTS[c.type] ?? GLOW_LIGHTS[1];
    return { x: c.x / c.n, y: c.y / c.n, z: c.z / c.n, reach, colour, power: 0.08 * Math.min(2.5, Math.sqrt(c.n)) };
  });
  // (The light worked out on a 4 m lattice through the chunk, not at every
  // vertex: its colour, and the way it mostly comes from; each vertex then
  // reads it there, lit as it faces that way.)
  let yMin = Infinity, yMax = -Infinity, size = 0;
  for (const g of geometries) {
    if (!g) continue;
    const a = g.attributes.position.array;
    for (let v = 0; v < a.length; v += 3) {
      const y = a[v + 1];
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
      const h = Math.max(Math.abs(a[v]), Math.abs(a[v + 2]));
      if (h > size) size = h;
    }
  }
  if (!(yMax >= yMin)) return;
  const S = 4, nx = Math.ceil(size / S) + 2, ny = Math.ceil((yMax - yMin) / S) + 2;
  const at = (i, j, k) => ((k * ny + j) * nx + i) * 6;
  const field = new Float32Array(nx * ny * nx * 6);
  for (const l of list) {
    const i0 = Math.max(0, Math.floor((l.x - l.reach) / S)), i1 = Math.min(nx - 1, Math.ceil((l.x + l.reach) / S));
    const k0 = Math.max(0, Math.floor((l.z - l.reach) / S)), k1 = Math.min(nx - 1, Math.ceil((l.z + l.reach) / S));
    const j0 = Math.max(0, Math.floor((l.y - l.reach - yMin) / S)), j1 = Math.min(ny - 1, Math.ceil((l.y + l.reach - yMin) / S));
    for (let k = k0; k <= k1; k++) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const dx = l.x - i * S, dy = l.y - (yMin + j * S), dz = l.z - k * S, d = Math.hypot(dx, dy, dz) + 1e-3;
          if (d > l.reach) continue;
          const w = l.power * (1 - d / l.reach) ** 2, o = at(i, j, k);
          field[o] += l.colour.r * w;
          field[o + 1] += l.colour.g * w;
          field[o + 2] += l.colour.b * w;
          field[o + 3] += (dx / d) * w;
          field[o + 4] += (dy / d) * w;
          field[o + 5] += (dz / d) * w;
        }
      }
    }
  }
  for (const g of geometries) {
    if (!g) continue;
    const pos = g.attributes.position.array, nor = g.attributes.normal?.array, glow = g.attributes.glow?.array;
    if (!nor || !glow) continue;
    for (let v = 0; v < pos.length; v += 3) {
      const fx = Math.min(nx - 1.001, Math.max(0, pos[v] / S)), fy = Math.min(ny - 1.001, Math.max(0, (pos[v + 1] - yMin) / S)), fz = Math.min(nx - 1.001, Math.max(0, pos[v + 2] / S));
      const i = fx | 0, j = fy | 0, k = fz | 0, tx = fx - i, ty = fy - j, tz = fz - k;
      let r = 0, gg = 0, b = 0, lx = 0, ly = 0, lz = 0;
      for (let c = 0; c < 8; c++) {
        const di = c & 1, dj = (c >> 1) & 1, dk = c >> 2;
        const o = at(i + di, j + dj, k + dk);
        if (field[o] + field[o + 1] + field[o + 2] === 0) continue;
        const w = (di ? tx : 1 - tx) * (dj ? ty : 1 - ty) * (dk ? tz : 1 - tz);
        r += field[o] * w;
        gg += field[o + 1] * w;
        b += field[o + 2] * w;
        lx += field[o + 3] * w;
        ly += field[o + 4] * w;
        lz += field[o + 5] * w;
      }
      if (r + gg + b < 1e-4) continue;
      const len = Math.hypot(lx, ly, lz) || 1;
      const facing = 0.35 + 0.65 * Math.max(0, (nor[v] * lx + nor[v + 1] * ly + nor[v + 2] * lz) / len);
      glow[v] = Math.min(0.22, glow[v] + r * facing);
      glow[v + 1] = Math.min(0.22, glow[v + 1] + gg * facing);
      glow[v + 2] = Math.min(0.22, glow[v + 2] + b * facing);
    }
  }
}

/**
 * Builds everything for one chunk as plain arrays (so it can come back from
 * a Web Worker without copying): the field grid for collisions, the rock
 * mesh, the stalagmite mesh and stalagmite obstacles. `grid` is null when
 * the chunk has no caves.
 */
export function buildChunkData(field, cx, cz, chunkSize) {
  const grid = sampleChunk(field, cx, cz, chunkSize);
  if (!grid) return { grid: null, rock: null, rockFar: null, deco: null, plants: null, obstacles: new Float32Array(0), features: new Float32Array(0), pools: new Float32Array(0), vines: new Float32Array(0), lights: new Float32Array(0), geysers: new Float32Array(0), giants: new Float32Array(0), water: null, lava: null };
  const plain = {};
  const rock = meshChunk(grid, field, plain);
  const deco = decorateChunk(grid, field);
  const liquid = liquidChunk(grid, field, deco.pools, deco.obstacles);
  // (The crystals and glowcaps lying about to be picked up glow too.)
  const glowing = [...deco.lights];
  for (let k = 0; k < deco.features.length; k += 6) {
    const f = deco.features[k];
    if (f === 2 || f === 3) glowing.push(deco.features[k + 1], deco.features[k + 2] + 0.5, deco.features[k + 3], f === 2 ? 2 : 1);
  }
  bakeGlow([rock, rock ? plain.far : null, deco.geometry, deco.plants, deco.webGeometry], glowing, grid.x0, grid.z0);
  const pack = (g) =>
    g &&
    sectioned({
      position: g.attributes.position.array,
      normal: g.attributes.normal.array,
      color: g.attributes.color.array,
      skyLight: g.attributes.skyLight.array,
      glow: g.attributes.glow.array,
    }, chunkSize, g.userData.quarter);
  const { values, x0, z0, cell, n, ny, yMin } = grid;
  const { labels, portals } = cavePortals(grid);
  const rockPart = pack(rock);
  return {
    // (Which of the rock's triangles lie over each 2 m square, for standing on: see CaveSystem.meshFloor.)
    floor: rockPart ? floorIndex(rockPart.position, chunkSize) : null,
    grid: { cx, cz, x0, z0, cell, n, ny, yMin, values },
    labels,
    portals,
    rock: rockPart,
    rockFar: rock ? pack(plain.far) : null,
    deco: pack(deco.geometry),
    plants: pack(deco.plants),
    obstacles: new Float32Array(deco.obstacles),
    features: new Float32Array(deco.features),
    pools: new Float32Array(deco.pools),
    vines: new Float32Array(deco.vines),
    lights: new Float32Array(deco.lights),
    geysers: new Float32Array(deco.geysers),
    giants: new Float32Array(deco.giants),
    drift: new Float32Array(deco.drift),
    webs: new Float32Array(deco.webs ?? []),
    // (The webs drawn on their own, whole, not in quarters: each web's run of vertices [start, count, ...], to be taken out when burnt.)
    webMesh: deco.webGeometry ? { position: deco.webGeometry.attributes.position.array, normal: deco.webGeometry.attributes.normal.array, color: deco.webGeometry.attributes.color.array, skyLight: deco.webGeometry.attributes.skyLight.array, glow: deco.webGeometry.attributes.glow.array } : null,
    webRanges: new Int32Array(deco.webRanges ?? []),
    eggs: new Float32Array(deco.eggs ?? []),
    // (The abyss and the waterfall halls whose middle is in this chunk: their
    // smoke, their falls, see CaveLayer. [kind (1 abyss, 2 hall), x, z, top,
    // bottom, r, fall x, fall z, fall top, fall bottom, fall yaw, ...])
    openings: new Float32Array(grid.entrances.filter((e) => e.natural && (e.kind === 'abyss' || e.kind === 'hall') && Math.floor(e.x / chunkSize) === cx && Math.floor(e.z / chunkSize) === cz)
      .flatMap((e) => [e.kind === 'abyss' ? 1 : 2, e.x, e.z, e.top, e.bottom, e.r, e.fall?.x ?? 0, e.fall?.z ?? 0, e.fall?.top ?? 0, e.fall?.bottom ?? 0, e.fall?.yaw ?? 0])),
    water: liquid.water ?? null,
    lava: liquid.lava ?? null,
  };
}

/**
 * A chunk's triangles sorted into its four quarters (by where each one's
 * middle lies), so each quarter can be drawn, or not, and finely or
 * plainly, by how far off it is (see CaveLayer): `sections`, the vertex
 * each quarter starts at (and the end), and `bounds`, each quarter's box
 * [min x, y, z, max x, y, z] (chunk-local). Positions are chunk-local.
 */
export function sectioned(part, size, given = null) {
  const pos = part.position, nTri = pos.length / 9, half = size / 2;
  const which = new Uint8Array(nTri), counts = [0, 0, 0, 0];
  for (let t = 0; t < nTri; t++) {
    let q;
    if (given && given.length === nTri) q = given[t];
    else {
      const o = t * 9, cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
      q = (cx >= half ? 1 : 0) + (cz >= half ? 2 : 0);
    }
    which[t] = q;
    counts[q]++;
  }
  const start = [0, counts[0], counts[0] + counts[1], counts[0] + counts[1] + counts[2]];
  const at = start.slice();
  const order = new Uint32Array(nTri);
  for (let t = 0; t < nTri; t++) order[at[which[t]]++] = t;
  const out = { sections: new Int32Array([...start, nTri].map((v) => v * 3)), bounds: new Float32Array(24) };
  for (const [key, arr] of Object.entries(part)) {
    const per = arr.length / (nTri * 3), stride = per * 3, next = new arr.constructor(arr.length);
    for (let i = 0; i < nTri; i++) next.set(arr.subarray(order[i] * stride, order[i] * stride + stride), i * stride);
    out[key] = next;
  }
  const b = out.bounds, p = out.position;
  for (let q = 0; q < 4; q++) {
    b.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], q * 6);
    for (let v = start[q] * 3; v < (q < 3 ? start[q + 1] : nTri) * 3; v++) {
      for (let k = 0; k < 3; k++) {
        const c = p[v * 3 + k];
        if (c < b[q * 6 + k]) b[q * 6 + k] = c;
        if (c > b[q * 6 + 3 + k]) b[q * 6 + 3 + k] = c;
      }
    }
  }
  return out;
}

/**
 * Which of a chunk's rock triangles lie over each square of FLOOR_CELL metres
 * (by their footprint): { offsets, tris }, the triangles (by the index of
 * their first coordinate in `position`) over square k being tris[offsets[k]
 * .. offsets[k + 1]). Worked out here, off the main thread, once.
 */
export const FLOOR_CELL = 2;
export function floorIndex(pos, size) {
  const S = FLOOR_CELL, N = Math.ceil(size / S) + 1, counts = new Int32Array(N * N + 1);
  const each = (fn) => {
    for (let t = 0; t < pos.length; t += 9) {
      const ax = pos[t], az = pos[t + 2], bx = pos[t + 3], bz = pos[t + 5], cx = pos[t + 6], cz = pos[t + 8];
      const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) / S)), i1 = Math.min(N - 1, Math.floor(Math.max(ax, bx, cx) / S));
      const k0 = Math.max(0, Math.floor(Math.min(az, bz, cz) / S)), k1 = Math.min(N - 1, Math.floor(Math.max(az, bz, cz) / S));
      for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) fn(k * N + i, t);
    }
  };
  each((c) => counts[c + 1]++);
  for (let c = 0; c < N * N; c++) counts[c + 1] += counts[c];
  const tris = new Int32Array(counts[N * N]), at = counts.slice(0, N * N);
  each((c, t) => (tris[at[c]++] = t));
  return { offsets: counts, tris };
}

/** The ArrayBuffers inside a buildChunkData() result, for transferring. */
export function chunkDataBuffers(data) {
  const out = [];
  if (data.grid) out.push(data.grid.values.buffer);
  if (data.floor) out.push(data.floor.offsets.buffer, data.floor.tris.buffer);
  if (data.labels) out.push(data.labels.buffer, data.portals.buffer);
  for (const part of [data.rock, data.rockFar, data.deco, data.plants, data.webMesh, data.water, data.lava]) if (part) for (const a of Object.values(part)) out.push(a.buffer);
  if (data.webRanges) out.push(data.webRanges.buffer);
  out.push(data.obstacles.buffer);
  if (data.features) out.push(data.features.buffer);
  if (data.pools) out.push(data.pools.buffer);
  if (data.vines) out.push(data.vines.buffer);
  if (data.lights) out.push(data.lights.buffer);
  if (data.geysers) out.push(data.geysers.buffer);
  if (data.giants) out.push(data.giants.buffer);
  if (data.drift) out.push(data.drift.buffer);
  if (data.webs) out.push(data.webs.buffer);
  if (data.eggs) out.push(data.eggs.buffer);
  if (data.openings) out.push(data.openings.buffer);
  return [...new Set(out)];
}
