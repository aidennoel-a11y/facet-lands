import { BufferAttribute, BufferGeometry } from 'three';
import { mulberry32 } from '../noise/random.js';

// The grasses' own shapes, more of them (see GrassLayer, grassPlacement):
// each its own outline, so you could tell them apart in one flat colour.
// Every vertex carries `color` (a shade of the ground's colour under the
// tuft, the instance colour: dark at the root, the tip each kind's own
// way: blue-green, yellow-green, silvery, reddish) and `aGrass` (x: how
// much it gives to the wind, so a clover leaf hardly moves and feather
// grass ripples; y: what part it is: 0 a blade, 1 a seed head or plume
// (none in spring, pale through summer and autumn, nodding), 2 a cattail's
// head (brown all year)). A handful of triangles each.

class Shape {
  constructor(seed) {
    this.rand = mulberry32(seed);
    this.pos = [];
    this.col = [];
    this.gr = [];
  }

  tri(a, b, c, ca, cb, cc, sway, part = 0) {
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ca, ...cb, ...cc);
    for (const p of [a, b, c]) this.gr.push(sway * Math.min(1, 0.25 + p[1]), part);
  }

  /**
   * A blade from (x, z) outward toward `angle`: `h` high, `w` wide at the
   * foot, `reach` out at the tip; `segs` pieces (1 straight, 2 or 3 bending);
   * `droop`: how far its tip falls back down (0 standing, 1 to the ground);
   * `turn`: which way its flat side faces (default across its lean).
   */
  blade(x, z, angle, h, w, reach, { segs = 1, droop = 0, root, tip, sway = 1, part = 0, turn = null, vary = false } = {}) {
    // (A meadow's blades each their own: most green, some gone gold, a few rust-red at the tip, as a prairie's are.)
    if (vary) {
      const p = this.rand();
      if (p < 0.28) tip = [1.6, 1.32, 0.6];
      else if (p < 0.4) tip = [1.55, 0.92, 0.6];
      else if (p < 0.5) tip = [1.3, 1.3, 0.8];
    }
    const ca = Math.cos(angle), sa = Math.sin(angle), f = turn ?? angle + Math.PI / 2, fx = Math.cos(f), fz = Math.sin(f);
    const pts = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      // (Up, and out; past its middle a drooping one arches over and down.)
      const y = h * (droop > 0 ? Math.sin(Math.min(1, t * (1 + droop)) * Math.PI * 0.5) - droop * Math.max(0, t - 0.55) * 1.2 : t);
      const out = reach * t * (droop > 0 ? 0.6 + 0.4 * t : t);
      const half = (w / 2) * (1 - t * 0.85);
      const c = [0, 1, 2].map((n) => root[n] + (tip[n] - root[n]) * t);
      pts.push({ x: x + ca * out, y: Math.max(0.01, y), z: z + sa * out, half, c });
    }
    for (let s = 0; s < segs; s++) {
      const a = pts[s], b = pts[s + 1];
      const al = [a.x + fx * a.half, a.y, a.z + fz * a.half], ar = [a.x - fx * a.half, a.y, a.z - fz * a.half];
      if (s === segs - 1) {
        this.tri(al, ar, [b.x, b.y, b.z], a.c, a.c, b.c, sway, part);
      } else {
        const bl = [b.x + fx * b.half, b.y, b.z + fz * b.half], br = [b.x - fx * b.half, b.y, b.z - fz * b.half];
        this.tri(al, ar, br, a.c, a.c, b.c, sway, part);
        this.tri(al, br, bl, a.c, b.c, b.c, sway, part);
      }
    }
    const end = pts[segs];
    return [end.x, end.y, end.z];
  }

  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.pos.length).map((_, n) => (n % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('aGrass', new BufferAttribute(new Float32Array(this.gr), 2));
    return g;
  }
}

const ROOT = [0.6, 0.62, 0.58];
const TAU = Math.PI * 2;

/** Fine lawn grass: many thin, short, straight blades, a dense little tuft. (12 triangles.) */
function lawn() {
  const s = new Shape(61);
  for (let k = 0; k < 8; k++) {
    const a = s.rand() * TAU, r = Math.sqrt(s.rand()) * 0.22;
    s.blade(Math.cos(a) * r, Math.sin(a) * r, a, 0.38 + s.rand() * 0.3, 0.024, 0.02 + s.rand() * 0.04, { root: ROOT, vary: true, tip: [1.12, 1.24, 0.98], sway: 0.55, turn: s.rand() * TAU });
  }
  return s.build();
}

/** Bunchgrass: a tight round clump, its blades arching out all round like a fountain. (21.) */
function bunch() {
  const s = new Shape(67);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + s.rand() * 0.6;
    s.blade(Math.cos(a) * 0.04, Math.sin(a) * 0.04, a, 0.6 + s.rand() * 0.25, 0.05, 0.4 + s.rand() * 0.2, { segs: 2, droop: 0.45, root: ROOT, vary: true, tip: [0.95, 1.12, 1.22], sway: 0.6 });
  }
  return s.build();
}

/** Seed-head grass (timothy): tall thin stems, each with an oval head nodding at its top; a few leaves at the foot. (15.) */
function timothy() {
  const s = new Shape(71);
  for (let k = 0; k < 3; k++) {
    const a = s.rand() * TAU, r = s.rand() * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const top = s.blade(x, z, a, 0.85 + s.rand() * 0.35, 0.025, 0.1 + s.rand() * 0.12, { root: ROOT, vary: true, tip: [1.1, 1.15, 0.92], sway: 1.1 });
    // (The head: a narrow oval, tipped over a little.)
    const hx = Math.cos(a) * 0.05, hz = Math.sin(a) * 0.05, fx = -Math.sin(a) * 0.028, fz = Math.cos(a) * 0.028, HEAD = [1.5, 1.42, 1.05];
    const lo = [top[0] - hx * 0.4, top[1] - 0.12, top[2] - hz * 0.4], hi = [top[0] + hx, top[1] + 0.09, top[2] + hz];
    s.tri(lo, [top[0] + fx, top[1], top[2] + fz], hi, HEAD, HEAD, HEAD, 1.2, 1);
    s.tri(lo, hi, [top[0] - fx, top[1], top[2] - fz], HEAD, HEAD, HEAD, 1.2, 1);
  }
  for (let k = 0; k < 2; k++) {
    const a = s.rand() * TAU;
    s.blade(0, 0, a, 0.3, 0.04, 0.15, { root: ROOT, tip: [1.05, 1.18, 0.9], sway: 0.8 });
  }
  return s.build();
}

/** Feather grass: long, very fine blades, curving right over; silvery as the wind turns them. (18.) */
function feather() {
  const s = new Shape(73);
  for (let k = 0; k < 5; k++) {
    const a = s.rand() * TAU;
    s.blade(Math.cos(a) * 0.03, Math.sin(a) * 0.03, a, 0.75 + s.rand() * 0.3, 0.016, 0.45 + s.rand() * 0.25, { segs: 2, droop: 0.7, root: ROOT, vary: true, tip: [1.38, 1.42, 1.34], sway: 1.6 });
  }
  return s.build();
}

/** Broad-leaf grass: a few wide, flat blades, bending over at their middles. (12.) */
function broadleaf() {
  const s = new Shape(79);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + s.rand() * 0.8;
    s.blade(Math.cos(a) * 0.05, Math.sin(a) * 0.05, a, 0.5 + s.rand() * 0.2, 0.1, 0.32 + s.rand() * 0.12, { segs: 2, droop: 0.5, root: [0.55, 0.62, 0.5], tip: [0.92, 1.12, 0.84], sway: 0.85 });
  }
  return s.build();
}

/** Plume grass: stems with a soft, feathery plume at the top; leaves at the foot. (15.) */
function plume() {
  const s = new Shape(83);
  for (let k = 0; k < 2; k++) {
    const a = s.rand() * TAU, r = s.rand() * 0.08;
    const top = s.blade(Math.cos(a) * r, Math.sin(a) * r, a, 0.8 + s.rand() * 0.3, 0.025, 0.12, { root: ROOT, vary: true, tip: [1.1, 1.1, 0.9], sway: 1.2 });
    // (The plume: a fan of three soft pale tufts, drooping one way.)
    const PL = [1.62, 1.52, 1.36];
    for (let p = 0; p < 3; p++) {
      const b = a + (p - 1) * 0.55, len = 0.2 + p * 0.03;
      const tx = top[0] + Math.cos(b) * len * 0.7, tz = top[2] + Math.sin(b) * len * 0.7, ty = top[1] + 0.05 - p * 0.02;
      const fx = -Math.sin(b) * 0.04, fz = Math.cos(b) * 0.04;
      s.tri([top[0] + fx, top[1] - 0.03, top[2] + fz], [top[0] - fx, top[1] - 0.03, top[2] - fz], [tx, ty, tz], PL, PL, PL, 1.3, 1);
    }
  }
  for (let k = 0; k < 2; k++) s.blade(0, 0, s.rand() * TAU, 0.35, 0.04, 0.18, { root: ROOT, tip: [1.08, 1.16, 0.9], sway: 0.8 });
  return s.build();
}

/** Clover: flat round leaves, three to a stalk, close to the ground between the grasses. (15.) */
function clover() {
  const s = new Shape(89);
  for (let k = 0; k < 4; k++) {
    const a = s.rand() * TAU, r = 0.05 + s.rand() * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.05 + s.rand() * 0.06;
    for (let l = 0; l < 3; l++) {
      const b = a + (l / 3) * TAU, c = Math.cos(b), d = Math.sin(b), LEAF = l === 1 ? [0.82, 1.08, 0.86] : [0.76, 1.14, 0.82];
      // (A round leaflet: a broad, flat triangle, its far edge wide.)
      s.tri([x, y, z], [x + c * 0.07 - d * 0.045, y + 0.01, z + d * 0.07 + c * 0.045], [x + c * 0.07 + d * 0.045, y + 0.01, z + d * 0.07 - c * 0.045], LEAF, LEAF, LEAF, 0.12);
    }
  }
  return s.build();
}

/** Dune grass: a sparse clump, every blade leaning the same way, as the wind off the sea has set it. (18.) */
function dune() {
  const s = new Shape(97);
  for (let k = 0; k < 5; k++) {
    const r = s.rand() * 0.12, a = s.rand() * TAU, lean = 0.4 + (s.rand() - 0.5) * 0.5;
    s.blade(Math.cos(a) * r, Math.sin(a) * r, lean, 0.55 + s.rand() * 0.3, 0.03, 0.3 + s.rand() * 0.2, { segs: 2, droop: 0.2, root: [0.7, 0.7, 0.62], vary: true, tip: [1.26, 1.22, 0.96], sway: 1 });
  }
  return s.build();
}

/** Spiky desert tuft: stiff, straight, sharp blades fanning out from one point. (9.) */
function spiky() {
  const s = new Shape(101);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + s.rand() * 0.4, up = 0.25 + s.rand() * 0.25;
    s.blade(0, 0, a, up, 0.035, 0.18 + (0.5 - up) * 0.4, { root: [0.7, 0.68, 0.6], tip: [1.22, 1.1, 0.84], sway: 0.3 });
  }
  return s.build();
}

/** Rushes: stiff, upright stems, two with a cattail's brown head. (12.) */
function rush() {
  const s = new Shape(103);
  for (let k = 0; k < 4; k++) {
    const a = s.rand() * TAU, r = s.rand() * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const top = s.blade(x, z, a, 1.15 + s.rand() * 0.45, 0.03, 0.05, { root: [0.55, 0.62, 0.5], tip: [0.95, 1.12, 0.84], sway: 0.75 });
    if (k < 2) {
      // (The cattail: a brown cigar, a little below the stem's tip, two faces crossed.)
      const BROWN = [1.55, 0.7, 0.55], y0 = top[1] - 0.42, y1 = top[1] - 0.16, cx = x + (top[0] - x) * 0.8, cz = z + (top[2] - z) * 0.8, w = 0.035;
      s.tri([cx - w, y0, cz], [cx + w, y0, cz], [cx + w, y1, cz], BROWN, BROWN, BROWN, 0.75, 2);
      s.tri([cx - w, y0, cz], [cx + w, y1, cz], [cx - w, y1, cz], BROWN, BROWN, BROWN, 0.75, 2);
      s.tri([cx, y0, cz - w], [cx, y0, cz + w], [cx, y1, cz + w], BROWN, BROWN, BROWN, 0.75, 2);
      s.tri([cx, y0, cz - w], [cx, y1, cz + w], [cx, y1, cz - w], BROWN, BROWN, BROWN, 0.75, 2);
    }
  }
  return s.build();
}

/** A cushion plant of the high ground: a low, tight, rounded mound. (10.) */
function cushion() {
  const s = new Shape(107);
  const top = [0, 0.14, 0], CUSH = [0.85, 1.12, 0.88], EDGE = [0.62, 0.72, 0.6];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU, b = ((k + 1) / 10) * TAU, r = 0.22 + (k % 2) * 0.03;
    s.tri([Math.cos(a) * r, 0.02, Math.sin(a) * r], [Math.cos(b) * r, 0.02, Math.sin(b) * r], top, EDGE, EDGE, CUSH, 0.05);
  }
  return s.build();
}

/** A small fern: four fronds arching out, each a strip narrowing to its tip. (12.) */
function fern() {
  const s = new Shape(109);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + s.rand() * 0.7;
    s.blade(0, 0, a, 0.34 + s.rand() * 0.1, 0.11, 0.38, { segs: 2, droop: 0.4, root: [0.5, 0.62, 0.45], tip: [0.86, 1.2, 0.78], sway: 0.6, turn: a + Math.PI / 2 });
  }
  return s.build();
}

/** A big-leaved low plant of the jungle floor: three broad leaves on stalks. (9.) */
function bigleaf() {
  const s = new Shape(113);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + s.rand() * 0.5, L = [0.68, 1.04, 0.72], D = [0.5, 0.72, 0.5];
    const sx = Math.cos(a) * 0.18, sz = Math.sin(a) * 0.18, sy = 0.32 + s.rand() * 0.12;
    s.tri([-0.015, 0, 0], [0.015, 0, 0], [sx, sy, sz], D, D, D, 0.4);
    // (The leaf: a broad diamond hanging out from the stalk's top.)
    const ex = sx + Math.cos(a) * 0.32, ez = sz + Math.sin(a) * 0.32, ey = sy - 0.1, px = -Math.sin(a) * 0.14, pz = Math.cos(a) * 0.14;
    const mx = (sx + ex) / 2, mz = (sz + ez) / 2, my = sy + 0.02;
    s.tri([sx, sy, sz], [mx + px, my, mz + pz], [ex, ey, ez], L, L, L, 0.5);
    s.tri([sx, sy, sz], [ex, ey, ez], [mx - px, my, mz - pz], L, L, L, 0.5);
  }
  return s.build();
}

/** A firm tussock: a dense, upright clump of stiff blades, their tips turned reddish. (10.) */
function tussock() {
  const s = new Shape(127);
  for (let k = 0; k < 8; k++) {
    const a = s.rand() * TAU, r = Math.sqrt(s.rand()) * 0.12;
    s.blade(Math.cos(a) * r, Math.sin(a) * r, a, 0.55 + s.rand() * 0.3, 0.035, 0.06 + s.rand() * 0.1, { root: [0.62, 0.62, 0.54], vary: true, tip: [1.38, 1.02, 0.8], sway: 0.45, turn: s.rand() * TAU });
  }
  return s.build();
}

/** Goldenrod: a few tall leafy stems, each crowned with an arching yellow plume of tiny flowers (from summer on: see Seasons). (14.) */
function goldenrod() {
  const s = new Shape(131);
  for (let k = 0; k < 3; k++) {
    const a = s.rand() * TAU, r = s.rand() * 0.1;
    const top = s.blade(Math.cos(a) * r, Math.sin(a) * r, a, 0.75 + s.rand() * 0.3, 0.035, 0.08, { root: ROOT, tip: [0.95, 1.1, 0.8], sway: 0.9 });
    const Y = [3.0, 2.0, 0.25];
    for (let p = 0; p < 3; p++) {
      const b = a + (p - 1) * 0.7, len = 0.16 + p * 0.02;
      const tx = top[0] + Math.cos(b) * len, tz = top[2] + Math.sin(b) * len, ty = top[1] - 0.04 + (p === 1 ? 0.06 : 0);
      const fx = -Math.sin(b) * 0.035, fz = Math.cos(b) * 0.035;
      s.tri([top[0] + fx, top[1] - 0.02, top[2] + fz], [top[0] - fx, top[1] - 0.02, top[2] - fz], [tx, ty, tz], Y, Y, Y, 1, 1);
    }
  }
  for (let k = 0; k < 2; k++) s.blade(0, 0, s.rand() * TAU, 0.3, 0.05, 0.15, { root: ROOT, tip: [0.95, 1.12, 0.85], sway: 0.7 });
  return s.build();
}

/** The new shapes, in order: kinds 6 to 20 (see grassPlacement). */
export const MORE_GRASS = [lawn, bunch, timothy, feather, broadleaf, plume, clover, dune, spiky, rush, cushion, fern, bigleaf, tussock, goldenrod];
/** Their names, by kind (6 on). */
export const KIND = { lawn: 6, bunch: 7, timothy: 8, feather: 9, broadleaf: 10, plume: 11, clover: 12, dune: 13, spiky: 14, rush: 15, cushion: 16, fern: 17, bigleaf: 18, tussock: 19, goldenrod: 20 };

/** The older shapes given `aGrass` too: swaying as they always did, the tall stalks' heads marked as seed heads. */
export function withGrassAttribute(g, kind) {
  if (g.attributes.aGrass) return g;
  const pos = g.attributes.position.array, col = g.attributes.color.array, a = new Float32Array((pos.length / 3) * 2);
  for (let v = 0; v < pos.length / 3; v++) {
    a[v * 2] = 1;
    // (Kind 1's seed heads: the pale ones.)
    a[v * 2 + 1] = kind === 1 && col[v * 3] > 1.4 ? 1 : 0;
  }
  g.setAttribute('aGrass', new BufferAttribute(a, 2));
  return g;
}
