import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, TorusGeometry, Vector3 } from 'three';
import { LEAF_GEOMETRIES, treeGeometry } from '../world/trees.js';
import { Inventory } from './Inventory.js';

const m4 = new Matrix4(), m5 = new Matrix4(), v = new Vector3(), crushMid = new Vector3(), crushAt = new Vector3();
const rnd = (a, b) => a + Math.random() * (b - a);

// The trees that give a vine or two when chopped up (climbers grow up them).
const VINY = { monsoonTree: 0.9, monsoonSal: 0.7, monsoonFig: 1, monsoonFlame: 0.4, monsoonMango: 0.6, broadleaf: 0.6, oak: 0.7, maple: 0.5, weepingWillow: 0.8, swampWillow: 0.8, cypress: 0.7, mangrove: 0.9, jungleGiant: 1, jungleCanopy: 1, junglePalm: 0.6, treeFern: 0.6, baobab: 0.4, bamboo: 0.5, appleTree: 0.4, poplar: 0.4, aspen: 0.3, birch: 0.3, silverBirch: 0.3 };

const WOOD = new Color(0xd9b27a);

/**
 * Cuts a (non-indexed) geometry at height `cut` (in its own units): the part
 * above it (`above`) or below, with the cut face capped in pale wood.
 * Every attribute is carried over (and blended along the cut).
 */
// A tree with its crown gone (burnt off): only its trunk and boughs (the
// faces marked wood, see trees.withCrown).
const WOOD_ONLY = new Map();
function woodOnly(source) {
  if (WOOD_ONLY.has(source)) return WOOD_ONLY.get(source);
  const g = source.index ? source.toNonIndexed() : source;
  const crown = g.attributes.aCrown, names = Object.keys(g.attributes), keep = [];
  for (let k = 0; k < g.attributes.position.count; k += 3) if (!crown || (crown.getX(k) < 0.5 && crown.getX(k + 1) < 0.5 && crown.getX(k + 2) < 0.5)) keep.push(k);
  const out = new BufferGeometry();
  for (const n of names) {
    const a = g.attributes[n], arr = new Float32Array(keep.length * 3 * a.itemSize);
    keep.forEach((k, i) => arr.set(a.array.subarray(k * a.itemSize, (k + 3) * a.itemSize), i * 3 * a.itemSize));
    out.setAttribute(n, new BufferAttribute(arr, a.itemSize));
  }
  out.computeBoundingSphere();
  WOOD_ONLY.set(source, out);
  return out;
}

/**
 * Splits every face of a (non-indexed) geometry that crosses the level
 * `y` (in its own units) along it, every attribute blended at the split:
 * the same shape, with a ring of corners along that line.
 */
function sliceAt(source, y) {
  const g = source.index ? source.toNonIndexed() : source;
  const names = Object.keys(g.attributes), attrs = names.map((n) => g.attributes[n]), pos = g.attributes.position;
  const out = names.map(() => []);
  const vert = (i) => attrs.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.array[i * a.itemSize + c]));
  const mix = (a, b, t) => a.map((arr, k) => arr.map((v, c) => v + (b[k][c] - v) * t));
  const emit = (...vs) => vs.forEach((v) => v.forEach((arr, n) => out[n].push(...arr)));
  const pi = names.indexOf('position');
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [vert(i), vert(i + 1), vert(i + 2)], ys = tri.map((v) => v[pi][1]);
    const above = ys.map((v) => v > y);
    const nAbove = above.filter(Boolean).length;
    if (nAbove === 0 || nAbove === 3 || ys.some((v) => Math.abs(v - y) < 1e-6)) {
      emit(...tri);
      continue;
    }
    // (The odd corner out, alone on its side of the line; the other two across it.)
    const lone = above.findIndex((a) => (nAbove === 1 ? a : !a));
    const a = tri[lone], b = tri[(lone + 1) % 3], c = tri[(lone + 2) % 3];
    const ya = ys[lone], yb = ys[(lone + 1) % 3], yc = ys[(lone + 2) % 3];
    const ab = mix(a, b, (y - ya) / (yb - ya)), ac = mix(a, c, (y - ya) / (yc - ya));
    emit(a, ab, ac, ab, b, c, ab, c, ac);
  }
  const r = new BufferGeometry();
  names.forEach((n, k) => r.setAttribute(n, new BufferAttribute(new Float32Array(out[k]), attrs[k].itemSize, attrs[k].normalized)));
  return r;
}

function clipGeometry(source, cut, above) {
  const g = source.index ? source.toNonIndexed() : source;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.attributes[n]);
  const pos = g.attributes.position;
  const out = names.map(() => []);
  const edges = []; // (the new edge along the cut: pairs of points)
  const vertex = (i) => attrs.map((a) => Array.from({ length: a.itemSize }, (_, c) => a.array[i * a.itemSize + c]));
  const mix = (a, b, t) => a.map((arr, k) => arr.map((v, c) => v + (b[k][c] - v) * t));
  const inside = (y) => (above ? y >= cut : y <= cut);
  const emit = (poly) => {
    for (let k = 1; k + 1 < poly.length; k++) for (const v of [poly[0], poly[k], poly[k + 1]]) v.forEach((arr, n) => out[n].push(...arr));
  };
  for (let i = 0; i < pos.count; i += 3) {
    const tri = [vertex(i), vertex(i + 1), vertex(i + 2)];
    const ys = tri.map((v) => v[names.indexOf('position')][1]);
    const ins = ys.map(inside);
    if (ins.every(Boolean)) {
      emit(tri);
      continue;
    }
    if (!ins.some(Boolean)) continue;
    // (Clipped by the one plane: a triangle or a quad.)
    const poly = [], onCut = [];
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3], ya = ys[k], yb = ys[(k + 1) % 3];
      if (ins[k]) poly.push(a);
      if (ins[k] !== ins[(k + 1) % 3]) {
        const c = mix(a, b, (cut - ya) / (yb - ya));
        poly.push(c);
        onCut.push(c[names.indexOf('position')]);
      }
    }
    emit(poly);
    if (onCut.length === 2) edges.push(onCut);
  }
  // Capping the cut: a fan of the new edges round their middle.
  if (edges.length) {
    let cx = 0, cz = 0;
    for (const [a, b] of edges) (cx += a[0] + b[0]), (cz += a[2] + b[2]);
    cx /= edges.length * 2;
    cz /= edges.length * 2;
    for (let [a, b] of edges) {
      // (Facing up on a stump, down under the falling part.)
      const cross = (a[0] - cx) * (b[2] - cz) - (a[2] - cz) * (b[0] - cx);
      if ((cross > 0) !== above) [a, b] = [b, a];
      for (const p of [[cx, cut, cz], a, b]) {
        names.forEach((n, k) => {
          if (n === 'position') out[k].push(p[0], cut, p[2]);
          else if (n === 'normal') out[k].push(0, above ? -1 : 1, 0);
          else if (n === 'color') out[k].push(WOOD.r, WOOD.g, WOOD.b, ...(attrs[k].itemSize === 4 ? [1] : []));
          else out[k].push(...new Array(attrs[k].itemSize).fill(0));
        });
      }
    }
  }
  const result = new BufferGeometry();
  names.forEach((n, k) => result.setAttribute(n, new BufferAttribute(new Float32Array(out[k]), attrs[k].itemSize)));
  result.computeBoundingSphere();
  return result;
}

/**
 * Felling trees with an axe: each blow bites into the trunk where you
 * first struck it (low or chest-high: wherever you swing), shakes the tree
 * and sends chips flying, the cut in the trunk growing round it blow by
 * blow; once it's cut through (more blows for a bigger tree) it
 * goes: the last of the wood at the cut holds it a moment, creaking, then
 * it tips, away from you (and the way it leans, and the wind), gathering
 * speed (a tall one slowly, a short one quick) until its trunk meets the
 * ground, bouncing once or twice, its crown crushed down against the
 * ground where it lands, the leaves bunched up there. A stump is left, for
 * good. Chop the fallen trunk a few more times and it breaks up into logs
 * you can carry (and a vine or two from the leafier trees). A bush comes
 * down in a couple of blows, for a stick or two.
 */
export class Felling {
  constructor(scene, trees, items) {
    this.scene = scene;
    this.trees = trees; // the TreeLayer
    this.items = items; // GroundItems (the logs are dropped there)
    this.hits = new Map(); // key -> { blows so far, cut (height of the cut above the tree's foot) }
    this.stumps = []; // { key, type, m (16 numbers: its transform), cut (in the tree's own units), mesh }
    this.stumpGroup = new Group();
    this.stumpGroup.name = 'stumps';
    scene.add(this.stumpGroup);
    this.falling = []; // { group, pivot, axis, angle, speed, length, fallen, chops, hit }
    this.chips = [];
    this.chipGeometry = new BoxGeometry(0.06, 0.03, 0.08);
    this.chipMaterial = new MeshLambertMaterial({ color: 0xd8b882, flatShading: true });
    this.shaking = null;
    this.onEvent = null; // (online: a blow, a fall, a trunk cut up, for the others to see: see remote)
  }

  /**
   * Someone else's felling (online), as they did it: { k: 'chop', key,
   * from: [x, z], at } a blow (chips, the tree shaking); { k: 'fell', key,
   * cut, away, angle, speed, heft, hold } the tree coming down, the same
   * way; { k: 'trunk', key } its fallen trunk cut up into logs.
   */
  remote(e) {
    if (e.k === 'trunk') {
      const f = this.falling.find((f) => f.hit.key === e.key);
      if (!f) return;
      this.scene.remove(f.group);
      for (const m of f.group.children) m.dispose();
      this.falling.splice(this.falling.indexOf(f), 1);
      return;
    }
    const hit = this.trees.findKey(e.key);
    if (!hit) {
      if (e.k === 'fell') this.trees.removeKey(e.key); // (not drawn here: just gone)
      return;
    }
    if (e.k === 'chop') {
      const from = { x: e.from?.[0] ?? hit.x, z: e.from?.[1] ?? hit.z };
      this.#chips(hit.x, (e.at ?? hit.y + 0.8), hit.z, from);
      // (Their notch, cut deeper with each of their blows.)
      let state = this.hits.get(hit.key);
      const want = Math.max(0.25, Math.min(this.#highestCut(hit), (e.at ?? hit.y + 0.8) - hit.y));
      if (state && Math.abs(want - state.cut) > 0.6) state = this.#restartCut(hit, state, want);
      if (!state) this.hits.set(hit.key, (state = { blows: 0, cut: want }));
      state.blows++;
      const dx = from.x - hit.x, dz = from.z - hit.z, d = Math.hypot(dx, dz) || 1;
      state.fx = (state.fx ?? 0) + dx / d;
      state.fz = (state.fz ?? 0) + dz / d;
      if (!hit.bush) this.#notch(hit, state, from);
    } else if (e.k === 'fell') {
      this.hits.delete(hit.key);
      if (hit.bush) return this.trees.remove(hit);
      this.#fell(hit, e.cut, e);
    }
  }

  /**
   * How high up its trunk a tree can be cut (metres above its foot): where
   * you strike it, anywhere up its bare trunk, as high as you can reach
   * (about 3 m), but not up in its branches or crown.
   */
  #highestCut(hit) {
    const prof = this.trees.profile?.(hit.type);
    const crown = prof ? prof.bottom * hit.t.sy - 0.35 : 1.3;
    return Math.max(1.3, Math.min(3.1, crown));
  }

  // A new cut started elsewhere on the trunk: the notched stand-in taken away and the tree as it
  // was put back, the blows begun again from nothing. Returns the new state.
  #restartCut(hit, state, cut) {
    const st = this.standing?.get(hit.key);
    if (st) {
      const world = this.#clearStand(hit.key);
      const mesh = hit.group.userData.meshes[hit.type];
      if (world && mesh && !hit.t.removed) {
        // (Back as it stood: `world` is where it is in the world; the forest's own copy is kept in its chunk's frame.)
        hit.group.updateMatrixWorld();
        mesh.setMatrixAt(hit.t.index, world.clone().premultiply(m4.copy(hit.group.matrixWorld).invert()));
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const fresh = { blows: 0, cut };
    this.hits.set(hit.key, fresh);
    return fresh;
  }

  /** How many blows a tree takes. */
  blows(hit) {
    if (hit.bush) return 2;
    if (hit.type === 'bamboo') return 1; // (a single cane: one swing through it)
    return Math.round(3 + 4 * hit.t.s * Math.min(1.6, hit.t.sy));
  }

  /**
   * One blow of the axe at a standing tree, from `from` (your position),
   * striking it at height `at` (world) (`power`: 2 for an iron axe). Returns
   * 'chop' (it took the blow), 'fell' (it's coming down) or 'bush'.
   */
  chop(hit, from, at, wind = { x: 0, z: 0 }, power = 1) {
    let state = this.hits.get(hit.key);
    const want = Math.max(0.25, Math.min(this.#highestCut(hit), (at ?? hit.y + 0.8) - hit.y));
    // (Struck well away from the cut so far, higher or lower: a fresh cut there, from the start, the
    // old one smoothed away. Near it, the blow goes into the same notch, however your aim wanders.)
    if (state && Math.abs(want - state.cut) > 0.6) state = this.#restartCut(hit, state, want);
    if (!state) {
      // (The cut goes where you swing at it.)
      state = { blows: 0, cut: want };
      this.hits.set(hit.key, state);
    }
    state.blows += power;
    // (Which side it's being cut from: the notch is cut there, and that's the way it'll go.)
    {
      const dx = from.x - hit.x, dz = from.z - hit.z, d = Math.hypot(dx, dz) || 1;
      state.fx = (state.fx ?? 0) + dx / d;
      state.fz = (state.fz ?? 0) + dz / d;
    }
    this.#chips(hit.x, hit.y + state.cut, hit.z, from);
    // (Through, near enough, three quarters of the way: the rest of it can't hold the tree up.)
    const through = hit.bush || hit.type === 'bamboo' ? this.blows(hit) : Math.max(1, Math.ceil(this.blows(hit) * 0.75));
    if (state.blows < through) this.onEvent?.({ k: 'chop', key: hit.key, from: [from.x, from.z], at: hit.y + state.cut });
    if (state.blows < through) {
      this.shaking = { hit, time: 0.3, matrix: this.trees.matrixOf(hit).clone(), from: { x: from.x, z: from.z } };
      if (!hit.bush) this.#notch(hit, state, from);
      return 'chop';
    }
    this.hits.delete(hit.key);
    // (Cut right to its depth, as it goes: the falling trunk and the stump keep the notch you made.)
    if (!hit.bush && state.stand) this.#notch(hit, state, from);
    this.#unnotch(state);
    if (hit.bush) {
      this.trees.remove(hit);
      return 'bush';
    }
    // Which way: as a real one does, towards the notch, the side the wood's
    // been taken out of (the hinge left at the back tips it that way),
    // pulled round a little by the way it leans and by the wind.
    let fx = state.fx ?? hit.x - from.x, fz = state.fz ?? hit.z - from.z;
    const d = Math.hypot(fx, fz) || 1;
    fx = fx / d + (hit.t.leanX ?? 0) * 1.5 + wind.x * 0.02 + rnd(-0.12, 0.12);
    fz = fz / d + (hit.t.leanZ ?? 0) * 1.5 + wind.z * 0.02 + rnd(-0.12, 0.12);
    const how = {
      away: Math.atan2(fx, fz), angle: rnd(0.015, 0.04), speed: rnd(0.02, 0.08),
      heft: rnd(0.8, 1.25), // (how its weight's spread: a heavy crown falls faster than a bare pole)
      hold: rnd(0.4, 1.4), // (the hinge of wood left at the cut holds it a moment)
    };
    this.onEvent?.({ k: 'fell', key: hit.key, cut: state.cut, ...how });
    this.#fell(hit, state.cut, how);
    return 'fell';
  }

  // Down it comes: the tree above the cut (`cutAt` metres up) falls,
  // tipping towards `away` (as `how` says), and a stump stays.
  #fell(hit, cutAt, how) {
    // (Its notched shape, if it's been cut: kept, the falling trunk and the stump both.)
    const notched = !how.burnt ? this.standing?.get(hit.key)?.geometry?.clone() : null;
    const stood = this.#clearStand(hit.key);
    const world = stood ?? this.trees.matrixOf(hit).clone();
    const cut = cutAt / hit.t.sy; // (in the tree's own units)
    const whole = notched ?? (how.burnt ? woodOnly(treeGeometry(hit.type, true)) : treeGeometry(hit.type, this.trees.bare));
    const falling = clipGeometry(whole, cut, true);
    const leaves = !how.burnt && LEAF_GEOMETRIES[hit.type] ? clipGeometry(LEAF_GEOMETRIES[hit.type], cut, true) : null;
    this.#stump(hit.key, hit.type, world, cut, !!how.burnt, notched);
    const pivot = new Vector3(0, cut, 0).applyMatrix4(world);
    const local = world.clone().premultiply(m4.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    const group = new Group();
    let leafMesh = null;
    const wood = how.burnt ? (this.charred ??= new MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x3a3430 })) : this.trees.material;
    for (const [geometry, material] of [[falling, wood], [leaves, this.trees.leafMaterial]]) {
      if (!geometry) continue;
      const mesh = new InstancedMesh(geometry, material, 1);
      mesh.setMatrixAt(0, local);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      group.add(mesh);
      if (geometry === leaves) leafMesh = mesh;
    }
    group.position.copy(pivot);
    this.scene.add(group);
    this.trees.remove(hit);
    const away = how.away;
    const axis = new Vector3(Math.cos(away), 0, -Math.sin(away)); // (tipping about this, the top swings out along `away`)
    const prof = this.trees.profile(hit.type);
    const top = (prof?.top ?? 8) * hit.t.sy - cutAt;
    this.falling.push({
      group, pivot, axis, dir: new Vector3(Math.sin(away), 0, Math.cos(away)), length: Math.max(2.5, top), hit, bounces: 0, time: 0, chops: 0, fallen: false,
      angle: how.angle, speed: how.speed, heft: how.heft * (prof && !prof.cone ? 1.1 : 1), hold: how.hold,
      crown: prof ? { bottom: prof.bottom * hit.t.sy - cutAt, top, radius: prof.radius * hit.t.s, cone: prof.cone } : null,
      trunk: this.trees.trunkRadius(hit.type) * hit.t.s,
      leaves: leafMesh, leafLocal: local.clone(), leafBase: leaves ? Float32Array.from(leaves.attributes.position.array) : null,
    });
  }

  // The cut in a standing trunk, where the axe has been biting: a wedge
  // taken out of the tree itself on the side you've been striking, at the
  // height you strike it, deeper with each blow (three quarters through,
  // and it goes). The tree's own shape, the very same faces and colours,
  // with more rings worked into it round the cut and those pushed in to the
  // notch's flat back, the wood showing pale where they've been cut; drawn
  // just as it was (the same material, its own tint), the one in the
  // forest hidden meanwhile (still there to bump into and to strike).
  #notch(hit, state, from) {
    const through = Math.max(1, Math.ceil(this.blows(hit) * 0.75));
    const done = Math.min(1, state.blows / through);
    const sy = hit.t.sy;
    if (!state.stand) {
      const world = this.trees.matrixOf(hit).clone();
      const whole = treeGeometry(hit.type, this.trees.bare);
      const mesh = hit.group.userData.meshes[hit.type];
      const est = this.trees.trunkRadius(hit.type); // (in the tree's own units)
      // (How thick its trunk is at the cut, and where its middle is: from its own wood.)
      const h = Math.min(0.7, Math.max(0.3, est * hit.t.s * 1.3));
      state.cut = Math.max(state.cut, h / 2 + 0.12); // (never down into the ground)
      const yl = state.cut / sy, lo = (state.cut - h / 2) / sy, hi = (state.cut + h / 2) / sy;
      const pos0 = whole.index ? whole.toNonIndexed() : whole;
      // (More rings round the cut: its faces split along level lines, so there's something to push in.)
      let g = pos0;
      for (let k = 0; k <= 8; k++) g = sliceAt(g, lo + ((hi - lo) * k) / 8);
      // (How thick its trunk is at the cut, and where its middle is there: from the rings just made.)
      const P = g.attributes.position, crown = g.attributes.aCrown;
      const ring = [];
      for (let k = 0; k < P.count; k++) {
        if (crown && crown.getX(k) > 0.5) continue;
        const y = P.getY(k);
        if (Math.abs(y - yl) > 1e-4) continue;
        ring.push(P.getX(k), P.getZ(k));
      }
      // (The trunk's own ring, not a limb's or a root's: the corners nearest the foot's axis, grown out from the one nearest.)
      let cx = 0, cz = 0;
      if (ring.length) {
        let best = 0;
        for (let k = 0; k < ring.length; k += 2) if (Math.hypot(ring[k], ring[k + 1]) < Math.hypot(ring[best], ring[best + 1])) best = k;
        const mine = [];
        for (let k = 0; k < ring.length; k += 2) if (Math.hypot(ring[k] - ring[best], ring[k + 1] - ring[best + 1]) < est * 2.6 + 0.05) mine.push(ring[k], ring[k + 1]);
        let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
        for (let k = 0; k < mine.length; k += 2) (lx = Math.min(lx, mine[k])), (hx = Math.max(hx, mine[k])), (lz = Math.min(lz, mine[k + 1])), (hz = Math.max(hz, mine[k + 1]));
        (cx = (lx + hx) / 2), (cz = (lz + hz) / 2);
      }
      const ds = [];
      for (let k = 0; k < ring.length; k += 2) {
        const d = Math.hypot(ring[k] - cx, ring[k + 1] - cz);
        if (d < est * 2.2 + 0.05) ds.push(d);
      }
      ds.sort((a, b) => a - b);
      const R = ds.length >= 3 ? ds[Math.floor(ds.length * 0.85)] : est;
      // (And its middle at each of the rings round the cut: a leaning or crooked trunk's middle wanders
      // as it goes up, and the notch follows it, one clean cut, not bitten in at different places.)
      const levels = [];
      for (let k = 0; k <= 8; k++) {
        const yk = lo + ((hi - lo) * k) / 8;
        let n = 0;
        const pts = [];
        for (let i = 0; i < P.count; i++) {
          if (crown && crown.getX(i) > 0.5) continue;
          if (Math.abs(P.getY(i) - yk) > 1e-4) continue;
          pts.push(P.getX(i), P.getZ(i));
        }
        // (Its own trunk's corners only, near where the middle was at the cut.)
        let lx = Infinity, hx = -Infinity, lz = Infinity, hz = -Infinity;
        for (let i = 0; i < pts.length; i += 2) {
          if (Math.hypot(pts[i] - cx, pts[i + 1] - cz) > R * 1.6 + 0.05) continue;
          (lx = Math.min(lx, pts[i])), (hx = Math.max(hx, pts[i])), (lz = Math.min(lz, pts[i + 1])), (hz = Math.max(hz, pts[i + 1])), n++;
        }
        levels.push(n ? [(lx + hx) / 2, (lz + hz) / 2] : [cx, cz]);
      }
      const tint = new Color(1, 1, 1);
      if (mesh.instanceColor) mesh.getColorAt(hit.t.index, tint);
      const group = new Group();
      const wood = new InstancedMesh(g, this.trees.material, 1);
      const parts = [wood];
      if (LEAF_GEOMETRIES[hit.type]) parts.push(new InstancedMesh(LEAF_GEOMETRIES[hit.type], this.trees.leafMaterial, 1));
      for (const m of parts) {
        m.setMatrixAt(0, world);
        m.setColorAt(0, tint);
        m.castShadow = m.receiveShadow = true;
        m.frustumCulled = false;
        group.add(m);
      }
      this.scene.add(group);
      mesh.setMatrixAt(hit.t.index, m4.makeScale(0, 0, 0));
      mesh.instanceMatrix.needsUpdate = true;
      // (Which way the cut faces, in the tree's own frame.)
      const inv = world.clone().invert();
      state.stand = { group, world, hit, wood, geometry: g, base: Float32Array.from(g.attributes.position.array), baseCol: Float32Array.from(g.attributes.color.array), R, cx, cz, lo, hi, inv, levels };
      this.standing ??= new Map();
      this.standing.set(hit.key, state.stand);
    }
    const st = state.stand, g = st.geometry, P = g.attributes.position, C = g.attributes.color, crown = g.attributes.aCrown;
    const fw = new Vector3(state.fx ?? from.x - hit.x, 0, state.fz ?? from.z - hit.z).transformDirection(st.inv);
    const fl = Math.hypot(fw.x, fw.z) || 1, fx = fw.x / fl, fz = fw.z / fl, px = -fz, pz = fx;
    const R = st.R, D = 2 * R * 0.75 * done, mid = (st.lo + st.hi) / 2, half = (st.hi - st.lo) / 2;
    const cs = C.itemSize, dark = new Color(0xa8824e);
    for (let k = 0; k < P.count; k++) {
      let x = st.base[k * 3], y = st.base[k * 3 + 1], z = st.base[k * 3 + 2];
      for (let c = 0; c < cs; c++) C.array[k * cs + c] = st.baseCol[k * cs + c];
      if (!(crown && crown.getX(k) > 0.5) && y > st.lo - 1e-4 && y < st.hi + 1e-4) {
        // (The trunk's middle at this height.)
        const lv = st.levels, f8 = Math.max(0, Math.min(8, ((y - st.lo) / (st.hi - st.lo || 1)) * 8)), i0 = Math.min(7, Math.floor(f8)), tt = f8 - i0;
        const mx = lv ? lv[i0][0] + (lv[i0 + 1][0] - lv[i0][0]) * tt : st.cx, mz = lv ? lv[i0][1] + (lv[i0 + 1][1] - lv[i0][1]) * tt : st.cz;
        const d = D * Math.max(0, 1 - Math.abs(y - mid) / half), ox = x - mx, oz = z - mz;
        const u = ox * fx + oz * fz, w = ox * px + oz * pz;
        // (Only the trunk itself: not a limb or root beside it.)
        if (d > 1e-3 && u > R - d && Math.hypot(ox, oz) < R * 1.35) {
          const c = Math.sqrt(Math.max(0, R * R - (R - d) ** 2)), u2 = R - d, w2 = Math.max(-c, Math.min(c, w));
          x = mx + fx * u2 + px * w2;
          z = mz + fz * u2 + pz * w2;
          const col = y > mid ? WOOD : dark;
          C.array[k * cs] = col.r, C.array[k * cs + 1] = col.g, C.array[k * cs + 2] = col.b;
        }
      }
      P.array[k * 3] = x, P.array[k * 3 + 1] = y, P.array[k * 3 + 2] = z;
    }
    P.needsUpdate = true;
    C.needsUpdate = true;
    if (g.attributes.normal) g.computeVertexNormals();
  }

  // A notched tree's stand-in taken away (it's down, or gone): returns the transform it stood with, or null.
  #clearStand(key) {
    const st = this.standing?.get(key);
    if (!st) return null;
    this.standing.delete(key);
    this.scene.remove(st.group);
    st.geometry?.dispose();
    for (const m of st.group.children) m.dispose();
    return st.world;
  }

  #unnotch(state) {
    // (The stand-in stays till the tree's down: see #clearStand.)
  }

  // The crown of a falling tree, crushed down where it meets the ground:
  // no leaf goes into the ground; those that would are pushed up and
  // bunched against it instead.
  #crush(f, ground) {
    const leaves = f.leaves;
    if (!leaves) return;
    f.group.updateMatrixWorld(true);
    m4.multiplyMatrices(f.group.matrixWorld, f.leafLocal);
    m5.copy(m4).invert();
    const pos = leaves.geometry.attributes.position, base = f.leafBase;
    // (The crown's middle, where it is now: what hits the ground is pushed out from it.)
    if (!f.leafMid) {
      let sx = 0, sy = 0, sz = 0;
      for (let i = 0; i < pos.count; i++) (sx += base[i * 3]), (sy += base[i * 3 + 1]), (sz += base[i * 3 + 2]);
      f.leafMid = new Vector3(sx / pos.count, sy / pos.count, sz / pos.count);
    }
    const mid = crushMid.copy(f.leafMid).applyMatrix4(m4);
    const size = this.trees.chunkSize ?? 128;
    let moved = false;
    for (let i = 0; i < pos.count; i++) {
      v.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]).applyMatrix4(m4);
      const g = ground(v.x, v.z);
      // (Each leaf's own give: no two crushed alike, so the crown comes to rest lumpy, not on a plane.)
      const k = ((i * 2654435761) >>> 0) / 4294967296, rest = g + 0.05 + 0.22 * k;
      if (Number.isFinite(g) && v.y < rest) {
        // Into the ground: the boughs bend and break and the leaves crumple
        // up against it (deeper in, the more they're squashed), and spread
        // out sideways from the crown as it comes down on them.
        const into = rest - v.y;
        v.y = rest + Math.min(0.8, into * (0.12 + 0.12 * k));
        const ox = v.x - mid.x, oz = v.z - mid.z, ol = Math.hypot(ox, oz) || 1;
        const spread = Math.min(0.9, into * (0.25 + 0.2 * k));
        v.x += (ox / ol) * spread;
        v.z += (oz / ol) * spread;
        moved = true;
      }
      // (A standing tree in the way: the leaves part round its trunk, never through it.)
      if (this.trees.collide && v.y < (Number.isFinite(g) ? g : v.y) + 6) {
        crushAt.set(v.x, v.y, v.z);
        this.trees.collide(crushAt, 0.2, size);
        if (crushAt.x !== v.x || crushAt.z !== v.z) (v.x = crushAt.x), (v.z = crushAt.z), (moved = true);
      }
      v.applyMatrix4(m5);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    if (moved) leaves.geometry.computeVertexNormals();
  }

  /**
   * A tree burnt in a wildfire: its leaves gone, it stands on as a
   * blackened snag (a conifer, its needles burnt off with the top of it); a
   * bush burns away to nothing.
   */
  scorch(hit) {
    if (hit.t.removed) return;
    const world = this.trees.matrixOf(hit).clone();
    // (Some, burnt through low down, come crashing down: a blackened trunk on the ground.)
    if (!hit.bush && Math.random() < 0.3) {
      this.#fell(hit, 0.5 + Math.random() * 0.6, { away: Math.random() * Math.PI * 2, angle: 0.02, speed: 0.06, heft: 1, hold: 0.2, burnt: true });
      this.stumps[this.stumps.length - 1].at = this.day ?? 0;
      return;
    }
    this.trees.remove(hit);
    if (hit.bush) {
      // (Burnt to nothing; it springs up again with the woods.)
      this.stumps.push({ key: hit.key, type: hit.type, m: world.elements.map((v) => +v.toFixed(4)), cut: 0, burnt: true, bush: true, mesh: null, at: this.day ?? 0 });
      return;
    }
    this.#stump(hit.key, hit.type, world, 1e3, true);
    this.stumps[this.stumps.length - 1].at = this.day ?? 0;
  }

  /**
   * A tree in a tornado's path, near you: snapped off low down (or torn up
   * by the roots) and thrown down along `away`, hard. It grows back like the
   * burnt woods (see regrow).
   */
  blowDown(hit, away) {
    if (hit.t.removed) return;
    if (hit.bush) return this.uproot(hit);
    this.#fell(hit, 0.3 + Math.random() * 1.4, { away, angle: 0.08, speed: 0.5 + Math.random() * 0.4, heft: 1.3, hold: 0 });
    const st = this.stumps[this.stumps.length - 1];
    if (st) (st.at = this.day ?? 0), (st.storm = true);
  }

  /**
   * A tree in the heart of a tornado, near you: torn out by the roots and
   * carried up and round in it (see update: `vortex`, the tornado as it is
   * now), then flung out, to come crashing down somewhere along its way.
   */
  liftUp(hit, from) {
    if (hit.t.removed) return;
    if (hit.bush) return this.uproot(hit);
    const n = this.falling.length;
    this.#fell(hit, 0.05, { away: 0, angle: 0, speed: 0, heft: 1, hold: 0 });
    const f = this.falling[n];
    if (!f) return;
    const st = this.stumps[this.stumps.length - 1];
    if (st) (st.at = this.day ?? 0), (st.storm = true);
    const R = () => Math.random();
    f.fly = {
      t: 0, hold: 2.5 + R() * 4, ang: Math.atan2(f.pivot.z - from.z, f.pivot.x - from.x), rad: Math.hypot(f.pivot.x - from.x, f.pivot.z - from.z),
      base: f.pivot.y, h: 0, vh: 5 + R() * 5, top: 15 + R() * 30, axis: new Vector3(R() - 0.5, R() * 0.4, R() - 0.5).normalize(), turn: 0, rate: 0.5 + R() * 0.8,
      v: null,
    };
  }

  /** A tree or bush (far off, or a bush) torn out by a tornado: gone, roots and all; it grows back in time. */
  uproot(hit) {
    if (hit.t.removed) return;
    const world = this.trees.matrixOf(hit).clone();
    this.trees.remove(hit);
    this.stumps.push({ key: hit.key, type: hit.type, m: world.elements.map((v) => +v.toFixed(4)), cut: 0, bush: true, storm: true, mesh: null, at: this.day ?? 0 });
  }

  /**
   * The burnt woods growing back (call now and then with the world's day):
   * two days and a half after a fire, a snag gives way to a sapling, which
   * grows to the tree it was over the next five.
   */
  regrow(day) {
    this.day = day;
    let changed = false;
    for (const st of [...this.stumps]) {
      if ((!st.burnt && !st.storm) || st.at === undefined) continue;
      const age = day - st.at;
      if (age < 2.5) continue;
      if (st.mesh) {
        this.stumpGroup.remove(st.mesh);
        st.mesh.dispose();
        st.mesh = null;
        changed = true;
      }
      const grown = Math.min(1, 0.12 + (0.88 * (age - 2.5)) / 5);
      if (Math.abs(grown - (st.grown ?? -1)) > 0.02 || grown >= 1) {
        st.grown = grown;
        this.trees.restore(st.key, new Matrix4().fromArray(st.m), grown);
      }
      if (grown >= 1) {
        this.stumps.splice(this.stumps.indexOf(st), 1);
        changed = true;
      }
    }
    return changed;
  }

  // A stump where a tree was felled, or a snag where one burnt (saved: see stumpsJSON).
  #stump(key, type, matrix, cut, burnt = false, notched = null) {
    const geometry = notched ? clipGeometry(notched, cut, false) : burnt ? (cut < 900 ? clipGeometry(woodOnly(treeGeometry(type, true)), cut, false) : woodOnly(treeGeometry(type, true))) : clipGeometry(treeGeometry(type, true), cut, false);
    const material = burnt ? (this.charred ??= new MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x3a3430 })) : this.trees.material;
    const mesh = new InstancedMesh(geometry, material, 1);
    mesh.setMatrixAt(0, matrix);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.stumpGroup.add(mesh);
    this.stumps.push({ key, type, m: matrix.elements.map((v) => +v.toFixed(4)), cut: +cut.toFixed(3), burnt, mesh });
  }

  /** The stumps, for saving; and back from a save. */
  stumpsJSON() {
    return this.stumps.map(({ key, type, m, cut, burnt, bush, at, storm }) => ({ key, type, m, cut, burnt, bush, at, storm }));
  }

  /** One stump more (someone else's felling, online), unless it's there already. */
  addStump(st) {
    if (st?.m?.length === 16 && !this.stumps.some((o) => o.key === st.key)) this.#stump(st.key, st.type, new Matrix4().fromArray(st.m), st.cut, !!st.burnt);
  }

  loadStumps(list) {
    for (const st of this.stumps) st.mesh?.dispose();
    this.stumpGroup.clear();
    this.stumps = [];
    for (const st of list ?? []) {
      if (st.m?.length !== 16) continue;
      if (st.bush) {
        this.stumps.push({ ...st, mesh: null });
        continue;
      }
      this.#stump(st.key, st.type, new Matrix4().fromArray(st.m), st.cut, !!st.burnt);
      if (st.at !== undefined) this.stumps[this.stumps.length - 1].at = st.at;
      if (st.storm) this.stumps[this.stumps.length - 1].storm = true;
    }
  }

  // How far below the tree's axis its lowest side reaches, `along` metres
  // up it from the cut: its trunk, or the spread of its crown there.
  #girth(f, along) {
    const c = f.crown;
    if (!c || along < c.bottom) return f.trunk;
    if (along > c.top) return 0;
    if (c.cone) return Math.max(f.trunk, c.radius * (c.top - along) / Math.max(0.1, c.top - c.bottom));
    const mid = (c.bottom + c.top) / 2, half = Math.max(0.1, (c.top - c.bottom) / 2);
    return Math.max(f.trunk, c.radius * Math.sqrt(Math.max(0, 1 - ((along - mid) / half) ** 2)));
  }

  // Whether the falling tree, at `angle`, touches the ground anywhere along it.
  #touches(f, angle, ground) {
    const s = Math.sin(angle), c = Math.cos(angle);
    for (let k = 1; k <= 12; k++) {
      const along = (f.length * k) / 12;
      const reach = Math.min(this.#girth(f, along), f.trunk * 1.5); // (its trunk and branches: the leaves give)
      // (Its underside: out along the fall, and down.)
      const x = f.pivot.x + f.dir.x * (s * along + c * reach * 0.3), z = f.pivot.z + f.dir.z * (s * along + c * reach * 0.3);
      const y = f.pivot.y + c * along - s * reach;
      const g = ground(x, z);
      if (Number.isFinite(g) && y <= g + 0.05) return true;
    }
    return false;
  }

  /** The fallen trunk a ray meets (within reach): its falling record, or null. */
  /** The top of a fallen trunk at (x, z) (world), or -Infinity: it's solid, stood on and stepped over, never walked through. */
  trunkTopAt(x, z) {
    let top = -Infinity;
    for (const f of this.falling) {
      if (!f.fallen || f.gone || !f.trunk) continue;
      const sa = Math.sin(f.angle), ca = Math.cos(f.angle);
      if (sa < 0.3) continue;
      const ox = x - f.pivot.x, oz = z - f.pivot.z;
      if (Math.abs(ox) > f.length + 2 || Math.abs(oz) > f.length + 2) continue;
      const t = ox * f.dir.x + oz * f.dir.z, Lh = sa * f.length * 0.85; // (along it, as far as its trunk's stout: not out through the crown's thin top)
      if (t < -0.2 || t > Lh) continue;
      const p = Math.abs(ox * f.dir.z - oz * f.dir.x), along = Math.max(0, t / sa);
      const r = f.trunk * (1 - 0.6 * Math.min(1, along / f.length));
      if (p >= r) continue;
      top = Math.max(top, f.pivot.y + ca * along + Math.sqrt(r * r - p * p));
    }
    return top;
  }

  pickFallen(origin, dir, reach) {
    let best = null;
    for (const f of this.falling) {
      if (!f.fallen) continue;
      // (Along the trunk as it lies: a few points.)
      for (let k = 0.05; k <= 0.9; k += 0.12) {
        const along = f.length * k;
        const c = v.copy(f.pivot).addScaledVector(f.dir, Math.sin(f.angle) * along);
        c.y += Math.cos(f.angle) * along + 0.3;
        const ox = c.x - origin.x, oy = c.y - origin.y, oz = c.z - origin.z;
        const t = ox * dir.x + oy * dir.y + oz * dir.z;
        if (t < 0 || t > reach + 0.5) continue;
        const off = Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - t * t));
        if (off > 0.9) continue;
        if (!best || t < best.distance) best = { fallen: f, distance: t };
      }
    }
    return best;
  }

  /** One blow at a fallen trunk: after a few, it breaks up into logs (and maybe vines). Returns true when it has. */
  chopFallen(f, from, ground) {
    f.chops++;
    const c = v.copy(f.pivot).addScaledVector(f.dir, Math.sin(f.angle) * f.length * 0.3);
    this.#chips(c.x, c.y + 0.4, c.z, from);
    if (f.hit.type === 'bamboo') {
      // A fallen cane cuts into lengths of stick in one blow.
      for (let k = 0; k < 3; k++) {
        const along = f.length * (0.15 + 0.3 * k);
        const x = f.pivot.x + f.dir.x * along, z = f.pivot.z + f.dir.z * along;
        const g = ground(x, z);
        this.items.drop(Inventory.stack('stick', 1), x, (Number.isFinite(g) ? g : f.pivot.y) + 0.4, z, { turn: Math.atan2(f.dir.x, f.dir.z) + Math.PI / 2 });
      }
      this.scene.remove(f.group);
      for (const m of f.group.children) m.dispose();
      this.falling.splice(this.falling.indexOf(f), 1);
      this.onEvent?.({ k: 'trunk', key: f.hit.key });
      return true;
    }
    if (f.chops < 3) return false;
    const logs = Math.max(2, Math.min(6, Math.round(f.length / 2.5)));
    for (let k = 0; k < logs; k++) {
      const along = f.length * (0.08 + 0.55 * (k / Math.max(1, logs - 1)));
      const x = f.pivot.x + f.dir.x * along + rnd(-0.4, 0.4), z = f.pivot.z + f.dir.z * along + rnd(-0.4, 0.4);
      const g = ground(x, z);
      this.items.drop(Inventory.stack('log', 1), x, (Number.isFinite(g) ? g : f.pivot.y) + 0.6, z, { turn: Math.atan2(f.dir.x, f.dir.z) + Math.PI / 2 + rnd(-0.3, 0.3) });
    }
    const viny = VINY[f.hit.type] ?? 0.1;
    const vines = Math.random() < viny ? 1 + (Math.random() < viny * 0.6 ? 1 : 0) : 0;
    for (let k = 0; k < vines; k++) {
      const along = f.length * rnd(0.6, 0.9);
      const x = f.pivot.x + f.dir.x * along, z = f.pivot.z + f.dir.z * along;
      const g = ground(x, z);
      this.items.drop(Inventory.stack('vine', 1), x, (Number.isFinite(g) ? g : f.pivot.y) + 0.5, z);
    }
    // A stick or two from the branches.
    for (let k = 0; k < 2; k++) {
      const along = f.length * rnd(0.5, 0.8);
      const x = f.pivot.x + f.dir.x * along + rnd(-1, 1), z = f.pivot.z + f.dir.z * along + rnd(-1, 1);
      const g = ground(x, z);
      this.items.drop(Inventory.stack('stick', 1), x, (Number.isFinite(g) ? g : f.pivot.y) + 0.5, z);
    }
    this.scene.remove(f.group);
    for (const m of f.group.children) m.dispose();
    this.falling.splice(this.falling.indexOf(f), 1);
    this.onEvent?.({ k: 'trunk', key: f.hit.key });
    return true;
  }

  /** Chips flying off a blow at `point` (from `from`), in `color`. */
  spray(point, from, color) {
    this.#chips(point.x, point.y, point.z, from, color);
  }

  /**
   * A boulder bursting apart at `point` (its size `size`, m): stone chunks
   * flung out all round, tumbling down, and a cloud of rock dust drifting
   * up and fading.
   */
  burst(point, size, color = 0x8e8a84) {
    const mat = this.#chipMaterial(color);
    for (let k = 0; k < 26; k++) {
      const mesh = new Mesh(this.chipGeometry, mat);
      const a = rnd(0, Math.PI * 2), r = rnd(0.2, 0.8) * size;
      mesh.position.set(point.x + Math.cos(a) * r, point.y + rnd(0, 0.7) * size, point.z + Math.sin(a) * r);
      mesh.scale.setScalar(rnd(2, 5));
      this.scene.add(mesh);
      const out = rnd(1.5, 4.5);
      this.chips.push({ mesh, vx: Math.cos(a) * out, vy: rnd(2, 5), vz: Math.sin(a) * out, life: rnd(1.2, 2), spin: rnd(4, 12) });
    }
    this.dustMaterial ??= new MeshLambertMaterial({ color: 0xb8b0a4, transparent: true, opacity: 0.45, depthWrite: false });
    for (let k = 0; k < 14; k++) {
      const mesh = new Mesh(this.dustGeometry ??= new IcosahedronGeometry(0.5, 0), this.dustMaterial.clone());
      const a = rnd(0, Math.PI * 2), r = rnd(0, 0.6) * size;
      mesh.position.set(point.x + Math.cos(a) * r, point.y + rnd(0, 0.5) * size, point.z + Math.sin(a) * r);
      mesh.scale.setScalar(rnd(0.4, 0.9) * Math.max(1, size));
      this.scene.add(mesh);
      this.chips.push({ mesh, dust: true, grow: rnd(0.8, 1.6), vx: Math.cos(a) * rnd(0.3, 1.2), vy: rnd(0.3, 1), vz: Math.sin(a) * rnd(0.3, 1.2), life: rnd(1.5, 2.6), full: 2.6, spin: rnd(0.5, 2) });
    }
  }

  /** A puff of dust from the ground at `point`, `size` across (a hard landing, say), low and spreading. */
  dust(point, size = 1, color = 0xb8a88c, n = 10) {
    for (let k = 0; k < n; k++) {
      const mat = new MeshLambertMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false });
      const mesh = new Mesh(this.dustGeometry ??= new IcosahedronGeometry(0.5, 0), mat);
      const a = (k / n) * Math.PI * 2 + rnd(-0.3, 0.3);
      mesh.position.set(point.x + Math.cos(a) * 0.3 * size, point.y + 0.1, point.z + Math.sin(a) * 0.3 * size);
      mesh.scale.setScalar(rnd(0.25, 0.45) * size);
      this.scene.add(mesh);
      const out = rnd(1.2, 2.4) * size;
      this.chips.push({ mesh, dust: true, grow: rnd(1, 1.8), vx: Math.cos(a) * out, vy: rnd(0.2, 0.7), vz: Math.sin(a) * out, life: rnd(0.9, 1.5), full: 1.5, spin: rnd(0.5, 2) });
    }
  }

  #chipMaterial(color) {
    if (!color) return this.chipMaterial;
    this.rockChips ??= new Map();
    if (!this.rockChips.has(color)) this.rockChips.set(color, new MeshLambertMaterial({ color, flatShading: true }));
    return this.rockChips.get(color);
  }

  #chips(x, y, z, from, color = null) {
    const dx = from.x - x, dz = from.z - z, d = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 7; k++) {
      const mesh = new Mesh(this.chipGeometry, this.#chipMaterial(color));
      mesh.position.set(x + (dx / d) * 0.3, y + rnd(-0.3, 0.3), z + (dz / d) * 0.3);
      this.scene.add(mesh);
      this.chips.push({ mesh, vx: (dx / d) * rnd(1, 3) + rnd(-1.5, 1.5), vy: rnd(1.5, 4), vz: (dz / d) * rnd(1, 3) + rnd(-1.5, 1.5), life: rnd(0.6, 1.1), spin: rnd(5, 15) });
    }
  }

  /**
   * @param ground (x, z) => height
   * @param onLand (x, y, z, size) => void: a tree hits the ground (for the sound)
   */
  update(dt, ground, onLand) {
    // (A notched tree whose land has gone from round you: its stand-in goes too; it'll be whole again.)
    if (this.standing?.size) for (const [key, st] of this.standing) if (!st.hit.group.parent) (this.#clearStand(key), this.hits.delete(key));
    // A shaken tree quivers from the blow.
    if (this.shaking) {
      const sh = this.shaking;
      sh.time -= dt;
      const mesh = sh.hit.group.userData.meshes[sh.hit.type];
      if (!sh.hit.t.removed && !this.standing?.has(sh.hit.key)) {
        // (Rocked a little about its foot, away from the blow, in its own chunk's frame.)
        const a = sh.time > 0 ? Math.sin(sh.time * 50) * 0.03 * (sh.time / 0.3) : 0;
        const bx = sh.hit.x - sh.from.x, bz = sh.hit.z - sh.from.z, bl = Math.hypot(bx, bz) || 1;
        const rock = new Matrix4().makeTranslation(sh.hit.x, sh.hit.y, sh.hit.z)
          .multiply(new Matrix4().makeRotationAxis(v.set(bz / bl, 0, -bx / bl), a))
          .multiply(new Matrix4().makeTranslation(-sh.hit.x, -sh.hit.y, -sh.hit.z));
        m4.copy(sh.matrix).premultiply(rock).premultiply(new Matrix4().copy(sh.hit.group.matrixWorld).invert());
        mesh.setMatrixAt(sh.hit.t.index, m4);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (sh.time <= 0) this.shaking = null;
    }
    for (const f of this.falling) {
      f.time += dt;
      if (f.fly) {
        // Carried round in the tornado, rising; then thrown out of it.
        const y = f.fly, c = this.vortex?.();
        y.t += dt;
        y.turn += dt * y.rate * (y.v ? 1.6 : 1);
        if (!y.v && c && c.strength > 0.05 && y.t < y.hold) {
          const vt = 18 + 14 * c.strength;
          y.rad += (Math.max(6, c.r * 0.85) - y.rad) * Math.min(1, dt * 0.8);
          y.ang += (dt * vt) / Math.max(6, y.rad);
          y.vh += (Math.min(y.top - y.h, 12) * 0.6 - y.vh) * Math.min(1, dt * 1.5);
          y.h += y.vh * dt;
          f.pivot.set(c.x + Math.cos(y.ang) * y.rad, y.base + y.h, c.z + Math.sin(y.ang) * y.rad);
          const g0 = ground(f.pivot.x, f.pivot.z);
          if (Number.isFinite(g0)) y.base += (g0 - y.base) * Math.min(1, dt * 2);
          f.pivot.y = y.base + y.h;
          y.cx = c.x, y.cz = c.z, y.vt = vt;
        } else if (!y.v) {
          // (Flung out: on round the way it was going, and outward.)
          const tx = -Math.sin(y.ang), tz = Math.cos(y.ang), ox = Math.cos(y.ang), oz = Math.sin(y.ang), vt = (y.vt ?? 20) * 0.8;
          y.v = new Vector3(tx * vt + ox * 6, 2 + Math.random() * 4, tz * vt + oz * 6);
        } else {
          y.v.y -= 9.8 * dt;
          y.v.multiplyScalar(1 - 0.25 * dt);
          f.pivot.addScaledVector(y.v, dt);
          const g = ground(f.pivot.x, f.pivot.z);
          if (Number.isFinite(g) && f.pivot.y <= g + 0.3 && y.v.y < 0) {
            // Down: crashing to the ground, and lying where it fell.
            const away = Math.atan2(y.v.x, y.v.z);
            f.pivot.y = g;
            f.axis.set(Math.cos(away), 0, -Math.sin(away));
            f.dir.set(Math.sin(away), 0, Math.cos(away));
            f.angle = Math.PI * 0.47;
            f.speed = 0;
            f.fallen = true;
            f.fly = null;
            f.group.position.copy(f.pivot);
            f.group.quaternion.setFromAxisAngle(f.axis, f.angle);
            onLand?.(f.pivot.x + f.dir.x * f.length * 0.5, g, f.pivot.z + f.dir.z * f.length * 0.5, f.length);
            continue;
          }
        }
        f.group.position.copy(f.pivot);
        f.group.quaternion.setFromAxisAngle(y.axis, y.turn);
        continue;
      }
      if (!f.fallen) {
        // A rod pivoting at the cut: it tips ever faster (a tall one slower,
        // a heavy-crowned one quicker), once the hinge of wood gives.
        let accel = ((3 * 9.8) / (2 * f.length)) * Math.sin(f.angle) * f.heft;
        if (f.time < f.hold) accel *= 0.12; // (creaking, only just leaning)
        f.speed += accel * dt;
        f.speed *= 1 - 0.15 * dt; // (the air in its branches)
        const next = f.angle + f.speed * dt;
        // It stops where its crown (or trunk) meets the ground, not in it.
        if (this.#touches(f, next, ground) || next > Math.PI * 0.62) {
          if (f.bounces === 0) {
            const x = f.pivot.x + f.dir.x * Math.sin(next) * f.length * 0.6, z = f.pivot.z + f.dir.z * Math.sin(next) * f.length * 0.6;
            onLand?.(x, f.pivot.y, z, f.length);
          }
          if (f.bounces < 2 && f.speed > 0.35) {
            f.speed *= -(0.15 + 0.13 * ((f.heft * 7.3 + f.bounces * 0.37) % 1)); // (the same bounce for everyone)
            f.bounces++;
          } else {
            f.fallen = true;
            f.speed = 0;
          }
        } else f.angle = next;
      }
      f.group.quaternion.setFromAxisAngle(f.axis, f.angle);
      // (The crown crushed against the ground as it comes down, and settling.)
      if (f.leaves && f.angle > 0.35 && (!f.fallen || (f.settle = (f.settle ?? 0) + dt) < 0.3)) this.#crush(f, ground);
      // (A trunk left lying is gone after a long while.)
      if (f.fallen && f.time > 600) f.gone = true;
    }
    for (const f of this.falling.filter((x) => x.gone)) {
      this.scene.remove(f.group);
      for (const m of f.group.children) m.dispose();
      this.falling.splice(this.falling.indexOf(f), 1);
    }
    for (const c of this.chips) {
      c.life -= dt;
      if (c.dust) {
        // (Dust: drifting up and out, slowing as it spreads, swelling, fading away.)
        const drag = Math.max(0, 1 - 2.2 * dt);
        c.vx *= drag;
        c.vz *= drag;
        c.mesh.position.x += c.vx * dt;
        c.mesh.position.y += c.vy * dt;
        c.mesh.position.z += c.vz * dt;
        c.mesh.scale.multiplyScalar(1 + c.grow * dt * 0.6);
        c.mesh.material.opacity = 0.45 * Math.max(0, c.life / c.full);
        c.mesh.rotation.y += c.spin * dt;
        if (c.life <= 0) (this.scene.remove(c.mesh), c.mesh.material.dispose());
        continue;
      }
      c.vy -= 12 * dt;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y += c.vy * dt;
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.x += c.spin * dt;
      c.mesh.rotation.z += c.spin * 0.7 * dt;
      const g = ground(c.mesh.position.x, c.mesh.position.z);
      if (Number.isFinite(g) && c.mesh.position.y < g) (c.mesh.position.y = g), (c.vx = c.vy = c.vz = 0), (c.spin = 0);
      if (c.life <= 0) this.scene.remove(c.mesh);
    }
    this.chips = this.chips.filter((c) => c.life > 0);
  }

  clear() {
    for (const f of this.falling) this.scene.remove(f.group);
    for (const st of this.hits.values()) this.#unnotch(st);
    for (const key of [...(this.standing?.keys() ?? [])]) this.#clearStand(key);
    this.falling = [];
    this.hits.clear();
    this.loadStumps([]);
  }
}
