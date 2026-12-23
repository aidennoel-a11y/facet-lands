import { Color } from 'three';

/*
 * A shape with fewer triangles that still looks like itself: edges are
 * folded up one at a time, always the one that changes the shape least
 * (Garland and Heckbert's quadric errors), each corner left where it keeps
 * closest to the faces it stands for, until no more than `target` triangles
 * are left. Used to draw the trees of the middle distance as their real
 * models, their clumps and leaning trunks and all, at a fraction of the cost.
 */

// A quadric: the ten numbers of a symmetric 4 x 4.
const plane = (a, b, c, d, w) => [w * a * a, w * a * b, w * a * c, w * a * d, w * b * b, w * b * c, w * b * d, w * c * c, w * c * d, w * d * d];
const near = ([x, y, z], w) => [w, 0, 0, -w * x, w, 0, -w * y, w, -w * z, w * (x * x + y * y + z * z)];
const addTo = (q, p) => {
  for (let k = 0; k < 10; k++) q[k] += p[k];
};
const errorAt = (q, x, y, z) =>
  q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * @param geometry not indexed, coloured face by face (a tree's: see trees.js), with `aSeason`
 * @param fruit whether to keep any fruit on it
 * @returns { positions, colors, seasons, wood, sources (which of the geometry's corners each was) } as plain arrays, three corners to a triangle
 */
export function simplify(geometry, target, fruit = false) {
  const pos = geometry.attributes.position, col = geometry.attributes.color, sea = geometry.attributes.aSeason, index = geometry.index;
  const at = (k) => (index ? index.getX(k) : k);
  const corners = index ? index.count : pos.count;
  // The corners shared between faces, as one.
  const ids = new Map(), points = [], faces = [];
  const point = (i) => {
    const p = [pos.getX(i), pos.getY(i), pos.getZ(i)], key = p.map((v) => Math.round(v * 500)).join();
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = points.push({ p, q: new Array(10).fill(0), faces: new Set() }) - 1));
    return id;
  };
  for (let k = 0; k < corners; k += 3) {
    const i = [at(k), at(k + 1), at(k + 2)], v = i.map(point);
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
    const season = sea ? [sea.getX(i[0]), sea.getY(i[0]), sea.getZ(i[0])] : [0, 0, 0];
    if (season[2] > 1.5 && !fruit) continue;
    const color = [0, 1, 2].map((c) => (col.getComponent(i[0], c) + col.getComponent(i[1], c) + col.getComponent(i[2], c)) / 3);
    const f = { v, color, season, from: i };
    faces.push(f);
    for (const id of v) points[id].faces.add(f);
  }
  const normalOf = (a, b, c) => cross(sub(b, a), sub(c, a));
  const edges = new Map(); // "a,b" (a < b) -> { a, b, n (faces on it), cost, p }
  const keyOf = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
  let alive = faces.length;
  for (const f of faces) {
    const [a, b, c] = f.v.map((id) => points[id].p), n = normalOf(a, b, c), area = (f.area0 = Math.hypot(...n) || 1e-9);
    // (And a pull back to where each corner was: strong for the wood, whose trunk would otherwise
    // slip shorter and shorter along its own length, and leave the crown hanging in the air.)
    const woody = isWood(f), q = plane(n[0] / area, n[1] / area, n[2] / area, -dot(n, a) / area, area * (woody ? 3 : 1));
    for (const id of f.v) addTo(points[id].q, q), addTo(points[id].q, near(points[id].p, area * (woody ? 0.25 : 0.01)));
    for (let k = 0; k < 3; k++) {
      const key = keyOf(f.v[k], f.v[(k + 1) % 3]), e = edges.get(key);
      if (e) e.n++;
      else edges.set(key, { a: Math.min(f.v[k], f.v[(k + 1) % 3]), b: Math.max(f.v[k], f.v[(k + 1) % 3]), n: 1, cost: 0, p: null, f });
    }
  }
  // (An open edge, a skirt of boughs or the foot of a trunk, holds its line.)
  for (const e of edges.values()) if (e.n === 1) {
    const a = points[e.a].p, b = points[e.b].p, n = normalOf(...e.f.v.map((id) => points[id].p)), side = cross(sub(b, a), n), l = Math.hypot(...side) || 1e-9, d = sub(b, a);
    const q = plane(side[0] / l, side[1] / l, side[2] / l, -dot(side, a) / l, dot(d, d));
    addTo(points[e.a].q, q), addTo(points[e.b].q, q);
  }
  const weigh = (e) => {
    const A = points[e.a], B = points[e.b], q = A.q.map((v, k) => v + B.q[k]);
    const tries = [A.p, B.p, [(A.p[0] + B.p[0]) / 2, (A.p[1] + B.p[1]) / 2, (A.p[2] + B.p[2]) / 2]];
    // (Where the error's least, if that's somewhere near by.)
    const c1 = q[4] * q[7] - q[5] * q[5], c2 = q[2] * q[5] - q[1] * q[7], c3 = q[1] * q[5] - q[2] * q[4], det = q[0] * c1 + q[1] * c2 + q[2] * c3;
    if (Math.abs(det) > 1e-6) {
      const x = -(q[3] * c1 + q[6] * c2 + q[8] * c3) / det;
      const y = -(q[3] * c2 + q[6] * (q[0] * q[7] - q[2] * q[2]) + q[8] * (q[1] * q[2] - q[0] * q[5])) / det;
      const z = -(q[3] * c3 + q[6] * (q[1] * q[2] - q[0] * q[5]) + q[8] * (q[0] * q[4] - q[1] * q[1])) / det;
      const m = tries[2], d = sub(B.p, A.p);
      if (Math.hypot(x - m[0], y - m[1], z - m[2]) < Math.hypot(...d) * 1.2) tries.push([x, y, z]);
    }
    e.cost = Infinity;
    for (const p of tries) {
      const cost = errorAt(q, ...p) + 1e-6 * dot(sub(A.p, B.p), sub(A.p, B.p));
      if (cost < e.cost) (e.cost = cost), (e.p = p);
    }
  };
  for (const e of edges.values()) weigh(e);
  /** Whether folding `e` would turn a face over. */
  const flips = (e) => {
    for (const [from, other] of [[e.a, e.b], [e.b, e.a]]) for (const f of points[from].faces) {
      if (f.v.includes(other)) continue;
      const before = f.v.map((id) => points[id].p), after = f.v.map((id) => (id === from ? e.p : points[id].p));
      const n0 = normalOf(...before), n1 = normalOf(...after);
      if (dot(n0, n1) < 0.2 * Math.hypot(...n0) * Math.hypot(...n1)) return true;
    }
    return false;
  };
  while (alive > target && edges.size) {
    let best = null;
    for (const e of edges.values()) if (!best || e.cost < best.cost) best = e;
    if (best.cost === Infinity) break;
    if (flips(best)) {
      best.cost = Infinity; // (not this one, till something round it changes)
      continue;
    }
    const { a, b, p } = best, A = points[a], B = points[b];
    A.p = p;
    addTo(A.q, B.q);
    for (const f of [...B.faces]) {
      if (f.v.includes(a)) {
        for (const id of f.v) points[id].faces.delete(f);
        f.gone = true;
        alive--;
      } else (f.v[f.v.indexOf(b)] = a), A.faces.add(f);
    }
    B.faces.clear();
    const again = new Set();
    for (const [key, e] of edges) {
      if (e.a !== a && e.b !== a && e.a !== b && e.b !== b) continue;
      edges.delete(key);
      const m = e.a === b ? a : e.a, n = e.b === b ? a : e.b;
      if (m !== n) again.add(keyOf(m, n));
    }
    for (const key of again) {
      const [m, n] = key.split(',').map(Number), e = { a: m, b: n };
      weigh(e);
      edges.set(key, e);
    }
  }
  // Its colours, on the whole, as they were (the faces folded away took theirs with them): the foliage's and the wood's apart.
  const kept = faces.filter((f) => !f.gone);
  const mean = (list, area) => {
    const sum = [0, 0, 0];
    let all = 0;
    for (const f of list) {
      const w = area(f);
      all += w;
      for (let k = 0; k < 3; k++) sum[k] += f.color[k] * w;
    }
    return all ? sum.map((v) => v / all) : null;
  };
  const areaNow = (f) => Math.hypot(...normalOf(...f.v.map((id) => points[id].p)));
  const positions = [], colors = [], seasons = [], wood = [], sources = [];
  for (const woody of [true, false]) {
    const mine = (f) => isWood(f) === woody;
    const was = mean(faces.filter(mine), (f) => f.area0), now = mean(kept.filter(mine), areaNow);
    // (Lighter or darker only: a birch's few dark bands folded away mustn't tint its bark.)
    const light = (c) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
    const gain = was && now ? Math.min(1.3, Math.max(0.75, light(was) / Math.max(1e-4, light(now)))) : 1;
    for (const f of kept.filter(mine)) for (let k = 0; k < 3; k++) {
      positions.push(...points[f.v[k]].p);
      sources.push(f.from[k]);
      colors.push(f.color[0] * gain, f.color[1] * gain, f.color[2] * gain);
      seasons.push(...f.season);
      wood.push(woody ? 1 : 0);
    }
  }
  return { positions, colors, seasons, wood, sources };
}

const seen = new Color(), hsl = {};
/** Bark rather than leaves or blossom: nothing that turns with the seasons or flowers, and the colour of wood. */
function isWood({ color, season }) {
  if (season[0] > 0 || season[2] > 0) return false;
  seen.setRGB(...color).getHSL(hsl);
  return hsl.s < 0.12 || ((hsl.h < 0.13 || hsl.h > 0.93) && hsl.l < 0.6);
}
