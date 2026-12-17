import { BufferAttribute, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, mulberry32 } from '../../noise/random.js';
import { seasonalWood } from '../../render/Seasons.js';
import { TRUNK_OFFSET, TRUNK_RADIUS } from './TreeLayer.js';

// The roots of the trees, where you'd see them: spreading out from the foot of every big trunk
// into the ground, a few chunky ones to a tree; and, where a tree stands right on the lip of a
// bank the water has cut away under it, hanging bare out over the water. Not part of the trees
// (nothing to chop, nothing in the way): drawn beside them, on the chunks near you. A felled
// tree's roots stay, round its stump.

// (The trees big enough to show their roots, and the colour of each kind's bark.)
const BARK = {
  oak: 0x5e4735, burOak: 0x5d4a3a, broadleaf: 0x80593f, maple: 0x6e4c35, elm: 0x6c5a4a, cottonwood: 0x8a8072, weepingWillow: 0x5e5244, appleTree: 0x5a4636,
  redwood: 0x8a3f26, cedar: 0x8c503a, cedarMossy: 0x5e4a34, sitkaSpruce: 0x6a625a, sitkaMossy: 0x5c5a48, hemlock: 0x5e4a3e, hemlockMossy: 0x564a38,
  pine: 0x80593f, spruce: 0x6e4c35, larch: 0x6a4c3a, redCedar: 0x6a4434, baobab: 0x8a7a6a, ghostGum: 0xd8d2c4, acacia: 0x5e4c3c,
  jungleGiant: 0x6e6656, jungleCanopy: 0x6a6252, monsoonFig: 0x7a7468, monsoonTree: 0x5e5040, monsoonSal: 0x5a4a3a, monsoonMango: 0x5a4a3a, swampWillow: 0x5e5244, alder: 0x6a645c,
  cypress: 0x6a5444, mangrove: 0x5e5244, poplar: 0x7a7468, cherryBlossom: 0x4e3a34, cherryRound: 0x4e3a34, jacaranda: 0x5a4a3c,
};
const BASE_MIN = 0.42; // (a trunk at least this thick at its foot, m: its roots show)
const BANK_MIN = 0.22; // (on a cut bank, any tree's but the thinnest)

/** Colours faces a little lighter and darker in turn, from a pale bark grey (each tree's own bark tints it). */
function shade(g, seed) {
  const rand = mulberry32(seed);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let f = 0; f < pos.count; f += 3) {
    const cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const v = (0.9 + rand() * 0.2) * (cy < 0 ? 0.85 : 1); // (darker where they go down into the earth)
    for (let k = 0; k < 3; k++) colors.set([v, v, v], (f + k) * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

// A tapered root from a to b (each [x, y, z]), r0 thick at a and r1 at b: a few facets round.
function strand(a, b, r0, r1, sides = 4) {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  const g = new CylinderGeometry(r1, r0, len, sides, 1).toNonIndexed();
  g.deleteAttribute('uv');
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
  g.translate(a[0], a[1], a[2]);
  return g;
}

/**
 * The roots at a trunk's foot, for a trunk 1 m across its foot (scaled to each tree's): five or
 * six spreading out and down into the ground, the flare where they leave the trunk.
 */
function baseRoots(seed) {
  const rand = mulberry32(seed);
  const parts = [];
  const n = 5 + Math.floor(rand() * 2);
  for (let k = 0; k < n; k++) {
    const a = ((k + rand() * 0.6) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const reach = 1.7 + rand() * 1.0, rise = 0.28 + rand() * 0.16;
    // (Out from the trunk, high on it, then on along the ground and down into it, the end kinked a little.)
    const mid = 0.5 + 0.2 * rand(), kink = (rand() - 0.5) * 0.5;
    // (Low and rounded, hugging the ground: a buttress where it leaves the trunk, then a long
    // ridge along the ground, sinking in.)
    const p0 = [c * 0.7, rise, s * 0.7];
    const p1 = [c * (0.7 + (reach - 0.7) * mid) - s * kink * 0.3, 0.06, s * (0.7 + (reach - 0.7) * mid) + c * kink * 0.3];
    const p2 = [c * reach - s * kink, -0.45, s * reach + c * kink]; // (on down into the earth: no point showing)
    const thick = 0.34 + rand() * 0.1;
    parts.push(strand(p0, p1, thick, thick * 0.7, 6), strand(p1, p2, thick * 0.7, thick * 0.45, 6));
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return shade(g, seed);
}

/**
 * The roots of a tree on a cut bank, hanging bare over the water: from the trunk (at x = 0) out
 * along +x to the bank's lip (x = 1, y = 0), then down over it to the water (y = -1); across
 * (z) a trunk's width each way. Each tree's scaled to its own bank: x by how far the lip is, y
 * by how far down the water.
 */
function bankRoots(seed) {
  const rand = mulberry32(seed);
  const parts = [];
  for (let k = 0; k < 7; k++) {
    const z = (k / 6 - 0.5) * 1.6 + (rand() - 0.5) * 0.15;
    const lip = 0.95 + rand() * 0.12, low = -0.55 - rand() * 0.5, sway = (rand() - 0.5) * 0.25;
    const t = 0.05 + rand() * 0.04;
    const p0 = [0.15, 0.05, z * 0.4], p1 = [lip, -0.02, z], p2 = [lip + 0.06 + rand() * 0.08, low * 0.55, z + sway * 0.5], p3 = [lip + 0.02 + rand() * 0.12, low, z + sway];
    parts.push(strand(p0, p1, t * 1.8, t * 1.3), strand(p1, p2, t * 1.3, t), strand(p2, p3, t, t * 0.4, 3));
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return shade(g, seed);
}

const m4 = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3(), yAxis = new Vector3(0, 1, 0), tint = new Color();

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

export function createRootLayer(config) {
  const shapes = { base: [baseRoots(7), baseRoots(19)], bank: [bankRoots(3)] };
  const material = seasonalWood(new MeshLambertMaterial({ vertexColors: true, flatShading: true }));

  return {
    name: 'roots',
    material,

    reuseKey: ({ lod }) => (lod > 1 ? 'none' : 'near'),

    build({ cx, cz, lod, generator, groundHeightAt, prepared }) {
      if (lod > 1 || !prepared?.trees) return null;
      const found = placeRoots(generator, config, cx, cz, prepared.trees, groundHeightAt);
      if (!found) return null;
      const group = new Group();
      group.name = 'roots';
      const add = (geo, list) => {
        if (!list.length) return;
        const mesh = new InstancedMesh(geo, material, list.length);
        list.forEach(([matrix, colour], i) => (mesh.setMatrixAt(i, matrix), mesh.setColorAt(i, colour)));
        mesh.computeBoundingSphere();
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.smallShadow = true;
        group.add(mesh);
      };
      const bases = shapes.base.map(() => []), banks = [];
      // (Placed from the chunk's corner, as its group is: see ChunkManager.)
      const ox = cx * config.chunkSize, oz = cz * config.chunkSize;
      const B = found.base;
      for (let k = 0; k < B.length; k += 6) {
        const r = B[k + 3];
        p.set(B[k] - ox, B[k + 1], B[k + 2] - oz);
        q.setFromAxisAngle(yAxis, B[k + 4]);
        s.set(r, r * 0.9, r);
        bases[Math.floor(B[k + 4] * 7) % bases.length].push([m4.compose(p, q, s).clone(), tint.set(BARK[B[k + 5]]).clone()]);
      }
      const K = found.bank;
      for (let k = 0; k < K.length; k += 8) {
        p.set(K[k] - ox, K[k + 1], K[k + 2] - oz);
        q.setFromAxisAngle(yAxis, K[k + 6]);
        s.set(K[k + 3] + K[k + 5], K[k + 4], Math.max(0.5, K[k + 5] * 1.6));
        banks.push([m4.compose(p, q, s).clone(), tint.set(BARK[K[k + 7]]).clone()]);
      }
      bases.forEach((list, i) => add(shapes.base[i], list));
      add(shapes.bank[0], banks);
      return group.children.length ? group : null;
    },

    dispose(group) {
      for (const mesh of group.children) mesh.dispose(); // (the shapes are shared)
    },
  };
}
