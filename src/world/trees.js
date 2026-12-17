import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hash2, mulberry32 } from '../noise/random.js';

// Low-poly tree models. Each species is one merged geometry with its colours
// baked into per-face vertex colours, so a whole forest of a species is a
// single instanced draw call per chunk. Sizes are in metres, base at y = 0.
//
// Crowns are built from a few overlapping blobs (or stacked cones for pines)
// whose corners are pushed in and out a little, so no two faces sit on a
// perfect sphere. Each face gets a colour from dark at the bottom of the
// crown to sunlit at the top, plus a small random shade: the faceted look.
//
// Leafy species also get a "leaf" geometry: small, flat, pyramid-shaped
// leaf clusters set into the faces of the crown itself, drawn semi-transparent. They
// break up the smooth silhouette, catch the light a little differently from
// the crown underneath, and cast dappled shadows.

const TRUNK = 0x6e4c35;
const BARK_DEAD = 0x7c6655;

const tmp = new Color();
const bottom = new Color();
const top = new Color();

/**
 * Pushes each corner in or out from `centre` by up to `amount` (a fraction
 * of its distance). The offset is hashed from the corner's position, so
 * faces that share a corner still meet: no cracks.
 */
function lumpy(geometry, amount, seed, centre = new Vector3()) {
  const pos = geometry.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // (On the millimetre first: the two copies of a seam's corner, a hair
    // apart, must move alike, or the seam opens into a crack.)
    const qx = Math.round(v.x * 1000) / 1000, qy = Math.round(v.y * 1000) / 1000, qz = Math.round(v.z * 1000) / 1000;
    const h = hash2(Math.round(qx * 97 + qy * 13 + 1e-4), Math.round(qz * 97 - qy * 31 + 1e-4), seed);
    v.sub(centre).multiplyScalar(1 + (h - 0.5) * 2 * amount).add(centre);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return geometry;
}

/**
 * Prepares one piece of a tree: non-indexed (so every face is flat), placed,
 * and coloured per face from `colorLow` (bottom of the piece) to `colorHigh`
 * (top), with a small random shade per face.
 */
function part(geometry, colorLow, colorHigh = colorLow, options = {}) {
  const { x = 0, y = 0, z = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1, lump = 0, seed = 1 } = options;
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.deleteAttribute('uv');
  g.scale(sx, sy, sz);
  if (lump) lumpy(g, lump, seed);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  g.computeVertexNormals();

  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const rand = mulberry32(seed * 7919);
  bottom.set(colorLow);
  top.set(colorHigh);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let f = 0; f < pos.count; f += 3) {
    const cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    const t = max.y > min.y ? (cy - min.y) / (max.y - min.y) : 0.5;
    tmp.copy(bottom).lerp(top, t).multiplyScalar(0.9 + rand() * 0.2);
    for (let k = 0; k < 3; k++) colors.set([tmp.r, tmp.g, tmp.b], (f + k) * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

/**
 * Merges a tree's woody parts and crown into one geometry, and keeps the
 * crown on its own (as userData.crown) so leaf clusters can be placed right
 * on its faces.
 */
function withCrown(wood, crown, fruit = []) {
  // Mark which vertices are crown (1) and which wood (0), for the seasons
  // (and fruit, 2).
  const mark = (g, v) => g.setAttribute('aCrown', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  wood.forEach((g) => mark(g, 0));
  crown.forEach((g) => mark(g, 1));
  fruit.forEach((g) => mark(g, 2));
  const solid = mergeGeometries([...wood, ...crown, ...fruit]);
  solid.userData.crown = mergeGeometries(crown);
  // And the tree without the boughs inside its crown, for whenever they're
  // hidden in the leaves (fewer faces to draw): see TreeLayer.
  if (wood.some((g) => g.userData.bough)) solid.userData.lean = mergeGeometries([...wood.filter((g) => !g.userData.bough), ...crown, ...fruit]);
  return solid;
}

/** A tapering limb from point `a` to point `b` (radii r0 at a, r1 at b). */
function limb(a, b, r0, r1, color, colorTip, seed) {
  const from = new Vector3(...a), to = new Vector3(...b);
  const dir = to.clone().sub(from);
  const length = dir.length();
  const g = new CylinderGeometry(r1, r0, length, 4, 1, true);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()));
  g.translate((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2);
  return part(g, color, colorTip, { seed });
}

/**
 * The boughs inside a crown: from the trunk (between `low` and `top` up it)
 * out towards each blob of the crown, forking into a couple of twigs. In
 * summer they're hidden in the leaves; in winter, when a deciduous tree's
 * crown has gone, they're what's left: a proper bare tree, not a stump.
 */
function boughs(blobs, low, top, color, seed, { thick = 1, lean = [0, 0] } = {}) {
  const rand = mulberry32(seed * 131);
  const out = [];
  blobs.forEach(([x, y, z, r], i) => {
    const h = low + (top - low) * (0.35 + 0.65 * rand());
    const base = [lean[0] * h, h, lean[1] * h];
    // Out to the far side of the blob's middle, where it forks.
    const fork = [x * 1.1 + (rand() - 0.5) * 0.4, y - r * 0.1, z * 1.1 + (rand() - 0.5) * 0.4];
    out.push(limb(base, fork, 0.1 * thick, 0.055 * thick, color, color, seed + i * 3));
    for (let k = 0; k < 2; k++) {
      const a = rand() * Math.PI * 2;
      const tip = [fork[0] + Math.cos(a) * r * 0.75, fork[1] + r * (0.35 + 0.4 * rand()), fork[2] + Math.sin(a) * r * 0.75];
      out.push(limb(fork, tip, 0.05 * thick, 0.018 * thick, color, color, seed + i * 3 + k + 1));
    }
  });
  for (const g of out) g.userData.bough = true; // (see withCrown: left out while they're hidden)
  return out;
}

// Pine tiers: [radius, height, centre y]
const PINE_TIERS = [
  [2.5, 2.8, 3.0],
  [2.05, 2.6, 4.5],
  [1.55, 2.4, 5.9],
  [1.0, 2.2, 7.2],
];

function pineTier([radius, height, cy], i) {
  const cone = new ConeGeometry(radius, height, 8, 1);
  // Let the lower rim droop unevenly, like heavy boughs.
  const pos = cone.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    if (pos.getY(k) < -height / 2 + 0.01) {
      const a = Math.atan2(pos.getZ(k), pos.getX(k));
      pos.setY(k, pos.getY(k) - (0.15 + 0.3 * (0.5 + 0.5 * Math.sin(a * 3 + i))));
    }
  }
  return part(cone, 0x2b6139, 0x4c9a55, { y: cy, lump: 0.12, seed: 20 + i });
}

function pine() {
  return withCrown([part(new CylinderGeometry(0.2, 0.34, 2.4, 6), TRUNK, 0x7d5a40, { y: 1.2, seed: 2 })], PINE_TIERS.map(pineTier));
}

// Broadleaf crown blobs: [x, y, z, radius]
const BROADLEAF_BLOBS = [
  [0, 4.3, 0, 2.1],
  [1.25, 4.8, 0.55, 1.55],
  [-1.15, 4.6, -0.65, 1.65],
  [0.15, 5.8, -0.2, 1.4],
  [-0.4, 4.9, 1.2, 1.3],
];

function broadleaf() {
  return withCrown(
    [
      part(new CylinderGeometry(0.22, 0.38, 3.0, 6), TRUNK, 0x80593f, { y: 1.5, seed: 3 }),
      part(new CylinderGeometry(0.07, 0.13, 1.4, 4), TRUNK, TRUNK, { x: 0.45, y: 3.2, rz: -0.8, seed: 4 }),
      part(new CylinderGeometry(0.07, 0.12, 1.3, 4), TRUNK, TRUNK, { x: -0.4, y: 3.1, rz: 0.75, seed: 5 }),
      ...boughs(BROADLEAF_BLOBS, 2.4, 3.2, TRUNK, 6),
    ],
    BROADLEAF_BLOBS.map(([x, y, z, r], i) =>
      part(new IcosahedronGeometry(r, 0), 0x3f7f35, 0x7fbd58, { x, y, z, sy: 0.82, lump: 0.2, seed: 30 + i }),
    ),
  );
}

// Spruce: many narrow, dark, blue-green tiers.
const SPRUCE_TIERS = [
  [1.9, 2.4, 2.6],
  [1.65, 2.2, 3.8],
  [1.4, 2.1, 5.0],
  [1.15, 2.0, 6.2],
  [0.9, 1.9, 7.3],
  [0.6, 1.8, 8.4],
];

function spruce() {
  return withCrown(
    [part(new CylinderGeometry(0.16, 0.3, 2.0, 6), 0x5e4231, 0x6e4c35, { y: 1.0, seed: 50 })],
    SPRUCE_TIERS.map(([radius, height, cy], i) => {
      const cone = new ConeGeometry(radius, height, 7, 1);
      return part(cone, 0x1f4d37, 0x3a7652, { y: cy, lump: 0.1, seed: 51 + i });
    }),
  );
}

// Krummholz, at the treeline: a spruce the wind has beaten down to a
// crooked, knee-high mat, its trunk bent over and its branches all
// streaming out one way (downwind, +x), a flag of a few higher shoots.
function krummholz() {
  const rand = mulberry32(2101);
  // A gnarled stem, bent low and running off downwind, all of it under the needles.
  const wood = [
    limb([0, 0, 0], [0.3, 0.32, 0.02], 0.14, 0.11, 0x4e3a2a, 0x5e4632, 2100),
    limb([0.3, 0.32, 0.02], [1.0, 0.42, -0.04], 0.1, 0.05, 0x5e4632, 0x4e3a2a, 2101),
  ];
  const mats = [];
  // (The mat: a low, dense cushion of needles, thick at the root and
  // tapering away downwind, its top shorn flat by the wind.)
  for (let k = 0; k < 9; k++) {
    const t = k / 8, x = -0.05 + t * 1.5 + (rand() - 0.5) * 0.18, z = (rand() - 0.5) * 0.8 * (1 - 0.45 * t);
    mats.push(part(new IcosahedronGeometry(0.5 - 0.17 * t, 1), 0x1d4632, 0x356c4a, { x, y: 0.4 - 0.12 * t, z, sx: 1.35, sy: 0.6, sz: 1.15, lump: 0.18, seed: 2110 + k }));
  }
  // (Its flag: a short tuft standing up out of the mat at its root, leaning downwind.)
  mats.push(part(new ConeGeometry(0.3, 0.75, 6), 0x234e38, 0x3a7652, { x: 0.12, y: 0.85, z: 0.02, rz: -0.35, lump: 0.12, seed: 2120 }));
  mats.push(part(new ConeGeometry(0.22, 0.5, 6), 0x234e38, 0x3a7652, { x: 0.32, y: 0.72, z: -0.12, rz: -0.5, lump: 0.12, seed: 2121 }));
  return withCrown(wood, mats);
}

/**
 * Birch-type bark: a chalky trunk ringed with thin dark streaks (lenticels)
 * that wrap part way round it, more of them low down, and a dark, fissured
 * foot. `r0` at the foot, `r1` at the top.
 */
function birchTrunk(r0, r1, height, seed, { bark, barkTop, marks, foot, count }) {
  const rand = mulberry32(seed * 17);
  const radius = (y) => r0 + (r1 - r0) * (y / height);
  const out = [
    part(new CylinderGeometry(r1, r0, height, 7, 3), bark, barkTop, { y: height / 2, seed }),
    // The foot: rough and dark, paling upwards.
    part(new CylinderGeometry(radius(0.8) + 0.015, r0 + 0.03, 0.8, 7, 1), foot, bark, { y: 0.4, lump: 0.08, seed: seed + 1 }),
  ];
  for (let k = 0; k < count; k++) {
    const y = 0.8 + Math.pow(rand(), 1.4) * (height * 0.9 - 0.8);
    const r = radius(y) + 0.012;
    const h = 0.04 + rand() * 0.07;
    const arc = 0.8 + rand() * 2.2;
    const g = new CylinderGeometry(r, r, h, 4, 1, true, rand() * Math.PI * 2, arc);
    out.push(part(g, marks, marks, { y, seed: seed + 2 + k }));
  }
  return out;
}

/**
 * A birch or aspen: a slim pale trunk with dark streaks, running up into a
 * light, airy crown of small blobs. `weeping` hangs strands of leaves from
 * the crown (silver birch).
 */
function birchLike({ height, r0, r1, blobs, bark, barkTop, marks, foot, count, crownLow, crownHigh, sy = 0.9, weeping = 0, seed }) {
  const rand = mulberry32(seed * 29);
  const strands = [];
  for (let k = 0; k < weeping; k++) {
    const [x, y, z, r] = blobs[k % blobs.length];
    const a = rand() * Math.PI * 2;
    const len = 1.2 + rand() * 1.4;
    const g = new ConeGeometry(0.22 + rand() * 0.12, len, 3, 1);
    g.rotateX(Math.PI); // hanging, point down
    strands.push(part(g, crownHigh, crownLow, { x: x + Math.cos(a) * r * 0.85, y: y - r * 0.2 - len / 2, z: z + Math.sin(a) * r * 0.85, seed: seed + 40 + k }));
  }
  return withCrown(
    [
      ...birchTrunk(r0, r1, height, seed, { bark, barkTop, marks, foot, count }),
      ...boughs(blobs, height * 0.62, height * 0.95, 0x9a8e80, seed + 30, { thick: 0.7 }),
    ],
    [
      ...blobs.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), crownLow, crownHigh, { x, y, z, sy, lump: 0.22, seed: seed + 20 + i })),
      ...strands,
    ],
  );
}

const BIRCH_BARK = { bark: 0xe6e3da, barkTop: 0xf3f1ea, marks: 0x3a342f, foot: 0x4d453e };

// Birch: slim white trunk, small airy yellow-green crown.
const BIRCH_BLOBS = [
  [0, 5.6, 0, 1.3],
  [0.75, 6.4, 0.35, 1.0],
  [-0.65, 6.2, -0.4, 1.05],
  [0.1, 7.4, 0, 0.9],
  [-0.2, 5.4, 0.8, 0.85],
];

function birch() {
  return birchLike({ height: 6.4, r0: 0.2, r1: 0.1, blobs: BIRCH_BLOBS, ...BIRCH_BARK, count: 16, crownLow: 0x628f37, crownHigh: 0xa9cd62, seed: 60 });
}

// Silver birch: taller, its crown an upright oval hung with weeping strands.
const SILVER_BIRCH_BLOBS = [
  [0, 6.4, 0, 1.2],
  [0.6, 7.5, 0.2, 1.0],
  [-0.55, 7.2, -0.35, 1.0],
  [0.05, 8.6, 0.05, 0.85],
  [0.2, 5.6, -0.6, 0.8],
];

function silverBirch() {
  return birchLike({ height: 8.2, r0: 0.21, r1: 0.09, blobs: SILVER_BIRCH_BLOBS, ...BIRCH_BARK, count: 20, crownLow: 0x5c8a35, crownHigh: 0x9fc85c, sy: 1.25, weeping: 10, seed: 600 });
}

// Aspen: a tall, straight, greenish-white trunk with dark "eyes", and a
// small round crown high up.
const ASPEN_BLOBS = [
  [0, 7.4, 0, 1.15],
  [0.6, 8.1, 0.2, 0.9],
  [-0.5, 7.9, -0.3, 0.95],
  [0.05, 8.9, 0, 0.75],
];

function aspen() {
  return birchLike({
    height: 8.4, r0: 0.19, r1: 0.1, blobs: ASPEN_BLOBS, bark: 0xd6dac8, barkTop: 0xe4e7d7, marks: 0x2f2d29, foot: 0x55503f,
    count: 10, crownLow: 0x5f9338, crownHigh: 0xa8cf5e, sy: 1.1, seed: 640,
  });
}

// Oak: a thick, short trunk splitting into heavy limbs under a broad,
// spreading, dark crown.
const OAK_BLOBS = [
  [0, 5.0, 0, 2.2],
  [2.0, 4.5, 0.6, 1.7],
  [-1.9, 4.6, -0.5, 1.8],
  [0.5, 4.4, -1.9, 1.6],
  [-0.6, 4.3, 1.9, 1.6],
  [0.2, 6.2, 0.1, 1.5],
];

function oak() {
  const bark = 0x4d3a2c, barkTop = 0x5e4735;
  return withCrown(
    [
      part(new CylinderGeometry(0.34, 0.56, 2.8, 7), bark, barkTop, { y: 1.4, lump: 0.08, seed: 1000 }),
      limb([0, 2.4, 0], [1.7, 4.0, 0.5], 0.26, 0.12, bark, barkTop, 1001),
      limb([0, 2.5, 0], [-1.6, 4.1, -0.4], 0.25, 0.12, bark, barkTop, 1002),
      limb([0, 2.6, 0], [0.4, 4.0, -1.6], 0.22, 0.1, bark, barkTop, 1003),
      limb([0, 2.6, 0], [-0.5, 3.9, 1.6], 0.22, 0.1, bark, barkTop, 1004),
      ...boughs(OAK_BLOBS, 3.2, 4.2, bark, 1005, { thick: 1.3 }),
    ],
    OAK_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x355d2a, 0x6a9a46, { x, y, z, sy: 0.72, lump: 0.22, seed: 1010 + i })),
  );
}

// Larch: a slim conifer of soft, bright green tiers that turn gold in
// autumn and drop their needles for the winter.
const LARCH_TIERS = [
  [1.9, 1.7, 3.0],
  [1.65, 1.6, 4.2],
  [1.35, 1.5, 5.4],
  [1.05, 1.45, 6.5],
  [0.75, 1.4, 7.6],
  [0.45, 1.4, 8.6],
];

function larch() {
  return withCrown(
    [limb([0, 0, 0], [0, 9.2, 0], 0.26, 0.05, 0x6a4a36, 0x7a5a44, 1100)],
    LARCH_TIERS.map(([radius, height, cy], i) => {
      const cone = new ConeGeometry(radius, height, 7, 1);
      const pos = cone.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        if (pos.getY(k) < -height / 2 + 0.01) {
          const a = Math.atan2(pos.getZ(k), pos.getX(k));
          pos.setY(k, pos.getY(k) - (0.2 + 0.35 * (0.5 + 0.5 * Math.sin(a * 4 + i * 2))));
        }
      }
      return part(cone, 0x4c8436, 0x92c25c, { y: cy, lump: 0.16, seed: 1110 + i });
    }),
  );
}

// Poplar: tall, columnar crown of stacked stretched blobs.
const POPLAR_BLOBS = [
  [0, 3.8, 0, 1.25],
  [0.15, 5.6, 0.1, 1.2],
  [-0.1, 7.3, -0.1, 1.05],
  [0.05, 8.8, 0.05, 0.8],
];

function poplar() {
  return withCrown(
    [
      part(new CylinderGeometry(0.16, 0.3, 3.0, 6), TRUNK, 0x7d5a40, { y: 1.5, seed: 70 }),
      // A leader running on up through the column of the crown.
      limb([0, 2.9, 0], [0, 8.6, 0], 0.16, 0.05, TRUNK, 0x7d5a40, 76),
      ...boughs(POPLAR_BLOBS, 2.8, 7.5, TRUNK, 77, { thick: 0.8 }),
    ],
    POPLAR_BLOBS.map(([x, y, z, r], i) =>
      part(new IcosahedronGeometry(r, 0), 0x3d7a33, 0x78b04f, { x, y, z, sy: 1.5, lump: 0.18, seed: 71 + i }),
    ),
  );
}

// Autumn maple: a broad round crown in orange and red.
const MAPLE_BLOBS = [
  [0, 4.0, 0, 2.0],
  [1.2, 4.5, -0.4, 1.5],
  [-1.1, 4.4, 0.6, 1.55],
  [0.1, 5.4, 0.2, 1.4],
];

function maple() {
  return withCrown(
    [
      part(new CylinderGeometry(0.2, 0.36, 2.8, 6), 0x5f4332, 0x6e4c35, { y: 1.4, seed: 80 }),
      part(new CylinderGeometry(0.06, 0.12, 1.4, 4), 0x5f4332, 0x5f4332, { x: -0.45, y: 3.0, rz: 0.8, seed: 81 }),
      ...boughs(MAPLE_BLOBS, 2.2, 3.0, 0x5f4332, 86),
    ],
    MAPLE_BLOBS.map(([x, y, z, r], i) =>
      part(new IcosahedronGeometry(r, 0), 0xa8401f, 0xf0a13a, { x, y, z, sy: 0.85, lump: 0.2, seed: 82 + i }),
    ),
  );
}

const BUSH_BLOBS = [
  [0, 0.65, 0, 1.0],
  [0.75, 0.5, 0.35, 0.75],
  [-0.6, 0.45, -0.3, 0.7],
];

function bush() {
  return withCrown(
    // Twiggy stems, bare in winter.
    BUSH_BLOBS.flatMap(([x, y, z, r], i) => [
      limb([x * 0.2, 0, z * 0.2], [x * 1.1, y + r * 0.35, z * 1.1], 0.045, 0.02, 0x5a4636, 0x6e5a48, 44 + i),
      limb([x * 0.2, 0, z * 0.2], [x * 0.6 - z * 0.5, y + r * 0.5, z * 0.6 + x * 0.5], 0.035, 0.015, 0x5a4636, 0x6e5a48, 47 + i),
    ]),
    BUSH_BLOBS.map(([x, y, z, r], i) =>
      part(new DodecahedronGeometry(r, 0), 0x4f8c3d, 0x86c05c, { x, y, z, sy: 0.72, lump: 0.18, seed: 40 + i }),
    ),
  );
}

// Bald cypress (swamps): a trunk flaring wide at its foot, rising tall and
// straight to a flat, layered crown of feathery needles, hung with grey
// Spanish moss. It sheds its needles in winter (rust-red in autumn).
const CYPRESS_BLOBS = [
  [0, 7.7, 0, 1.9],
  [1.2, 7.1, 0.5, 1.35],
  [-1.1, 7.3, -0.45, 1.4],
  [0.3, 8.5, -0.25, 1.2],
  [-0.2, 6.6, 1.1, 1.1],
];

function cypress() {
  const moss = [];
  const rand = mulberry32(911);
  for (let k = 0; k < 9; k++) {
    const [x, y, z, r] = CYPRESS_BLOBS[k % CYPRESS_BLOBS.length];
    const a = rand() * Math.PI * 2;
    const len = 1.0 + rand() * 1.3;
    const g = new ConeGeometry(0.16 + rand() * 0.1, len, 3, 1);
    g.rotateX(Math.PI); // hanging, point down
    moss.push(part(g, 0x9aa487, 0x7f8c6c, { x: x + Math.cos(a) * r * 0.8, y: y - r * 0.35 - len / 2, z: z + Math.sin(a) * r * 0.8, seed: 920 + k }));
  }
  return withCrown(
    [
      // The flared foot (buttress), and the trunk.
      part(new CylinderGeometry(0.3, 0.8, 1.7, 7), 0x5c4b3c, 0x6e5b49, { y: 0.85, lump: 0.12, seed: 900 }),
      part(new CylinderGeometry(0.17, 0.3, 6.2, 6), 0x6e5b49, 0x7b6752, { y: 4.7, seed: 901 }),
      ...boughs(CYPRESS_BLOBS, 5.6, 7.4, 0x6e5b49, 902, { thick: 0.9 }),
      ...moss,
    ],
    CYPRESS_BLOBS.map(([x, y, z, r], i) =>
      part(new DodecahedronGeometry(r, 0), 0x4a6a34, 0x7f9c52, { x, y, z, sy: 0.42, lump: 0.22, seed: 930 + i }),
    ),
  );
}

// Swamp willow: a short, stout, leaning trunk with knobbly knees round
// its foot, under a lumpy, spreading crown hung all round with separate
// strands of leaves, long and short, trailing down towards the water.
const WILLOW_BLOBS = [
  [0.3, 4.7, 0, 1.9],
  [1.5, 4.3, 0.8, 1.35],
  [-1.1, 4.4, -0.8, 1.45],
  [-0.4, 4.2, 1.3, 1.2],
  [0.9, 4.9, -1.2, 1.2],
];

function swampWillow() {
  const rand = mulberry32(955);
  const strands = [];
  for (let k = 0; k < 30; k++) {
    const [x, y, z, r] = WILLOW_BLOBS[k % WILLOW_BLOBS.length];
    const a = rand() * Math.PI * 2, out = r * (0.75 + 0.3 * rand());
    const len = 1.4 + rand() * 2.6;
    const g = new ConeGeometry(0.14 + rand() * 0.1, len, 3, 1);
    g.rotateX(Math.PI); // hanging, point down
    strands.push(part(g, 0x6f9a3e, 0x9dbd5a, { x: x + Math.cos(a) * out, y: y - r * 0.2 - len / 2, z: z + Math.sin(a) * out, seed: 975 + k }));
  }
  const knees = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rand() * 0.6, d = 0.9 + rand() * 0.9;
    knees.push(part(new ConeGeometry(0.12 + rand() * 0.08, 0.5 + rand() * 0.5, 5, 1), 0x5a4a38, 0x6b5842, { x: Math.cos(a) * d, y: 0.25, z: Math.sin(a) * d, lump: 0.15, seed: 990 + k }));
  }
  return withCrown(
    [
      part(new CylinderGeometry(0.26, 0.5, 3.4, 6), 0x5a4a38, 0x6b5842, { x: 0.15, y: 1.7, rz: -0.1, lump: 0.08, seed: 950 }),
      ...boughs(WILLOW_BLOBS, 2.6, 3.4, 0x5a4a38, 951, { lean: [0.05, 0] }),
      ...knees,
    ],
    [
      ...WILLOW_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x5f8a36, 0x9dbd5a, { x, y, z, sy: 0.6, lump: 0.25, seed: 960 + i })),
      ...strands,
    ],
  );
}


// Monsoon forest trees: five kinds, all lusher than a broadleaf and
// nothing like the jungle's giants (no buttresses, no layered canopy),
// their trunks furred with moss and ferns on their boughs:
//  - teak: a tall, straight, clean trunk and a broad crown of big leaves;
//  - sal: taller and slimmer still, its crown a high narrow oval;
//  - fig: a wide, low, spreading crown on a thick trunk, aerial roots
//    hanging from its limbs to the ground;
//  - flame of the forest: smaller, crooked, its crown hung with clusters
//    of orange-red flowers;
//  - mango: a short trunk under a dense, dark, rounded dome.
function monsoonKind({ seed, trunkH, trunkR, blobs, leafLow, leafHigh, vines = 6, roots = 0, flowers = 0, lean = 0 }) {
  const rand = mulberry32(seed);
  const bark = 0x6a5a48, moss = 0x4f7a2e, mossDeep = 0x3a6424;
  const wood = [
    part(new CylinderGeometry(trunkR * 0.7, trunkR, trunkH, 7), bark, 0x7a6a56, { y: trunkH / 2, rz: lean, lump: 0.05, seed }),
    // (Moss creeping up it, a green fur thickest low down.)
    part(new CylinderGeometry(trunkR * 0.85, trunkR * 1.08, Math.min(3.2, trunkH * 0.45), 7), mossDeep, moss, { y: Math.min(3.2, trunkH * 0.45) / 2, lump: 0.12, seed: seed + 2 }),
    part(new CylinderGeometry(trunkR * 0.66, trunkR * 0.8, trunkH * 0.3, 5), moss, 0x6a8a3a, { x: 0.05, y: trunkH * 0.62, sx: 1.06, sz: 1.06, lump: 0.15, seed: seed + 3 }),
    ...boughs(blobs, trunkH * 0.85, trunkH, bark, seed + 4, { thick: 1.2 }),
  ];
  // (The trunk carried on up into the middle of the crown, so it always meets the leaves: no gap between them, seen from below.)
  const crownMid = Math.max(...blobs.filter(([x, , z]) => Math.hypot(x, z) < 1.5).map(([, y, , r]) => y - r * 0.3), trunkH + 1);
  wood.push(part(new CylinderGeometry(trunkR * 0.45, trunkR * 0.7, crownMid - trunkH + 0.4, 6), bark, 0x7a6a56, { y: (trunkH + crownMid) / 2 - 0.2, lump: 0.05, seed: seed + 5 }));
  const leafy = blobs.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), leafLow, leafHigh, { x, y, z, sy: 0.72, lump: 0.22, seed: seed + 10 + i }));
  // (Ferns and moss up on the boughs, where they fork.)
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rand() * 0.4, d = 0.6 + rand() * 0.6;
    leafy.push(part(new ConeGeometry(0.4, 0.5, 5, 1), 0x3f7a2c, 0x6aa040, { x: Math.cos(a) * d, y: trunkH + rand() * 0.6, z: Math.sin(a) * d, sy: 0.6, lump: 0.25, seed: seed + 20 + k }));
  }
  const edge = Math.max(...blobs.map(([x, , z, r]) => Math.hypot(x, z) + r * 0.6));
  // (Vines hanging from the crown's edge.)
  for (let k = 0; k < vines; k++) {
    // (Rooted well up in the crown, under its middle, so their tops are always hidden in the leaves.)
    const a = (k / vines) * Math.PI * 2 + rand() * 0.5, d = edge * (0.4 + rand() * 0.25), len = 3 + rand() * 3, top = trunkH + 1.8;
    const g = new ConeGeometry(0.07, len, 3, 1);
    g.rotateX(Math.PI);
    wood.push(part(g, 0x3a6a26, 0x4f8a34, { x: Math.cos(a) * d, y: top - len / 2, z: Math.sin(a) * d, seed: seed + 30 + k }));
  }
  // (A fig's aerial roots: from its limbs straight down to the ground.)
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * Math.PI * 2 + rand() * 0.4, d = 1.2 + rand() * (edge * 0.6 - 1.2), top = trunkH + 1.4; // (up into the crown: never hanging loose under it)
    wood.push(part(new CylinderGeometry(0.05, 0.09, top, 4), 0x7a6a56, bark, { x: Math.cos(a) * d, y: top / 2, z: Math.sin(a) * d, seed: seed + 40 + k }));
  }
  // (Flowers: clusters of orange-red over the crown.)
  for (let k = 0; k < flowers; k++) {
    const [x, y, z, r] = blobs[k % blobs.length], a = rand() * Math.PI * 2, up = rand() * 0.8;
    leafy.push(part(new IcosahedronGeometry(0.32 + rand() * 0.15, 0), 0xe0461c, 0xf2802a, { x: x + Math.cos(a) * r * 0.85, y: y + r * 0.3 * up, z: z + Math.sin(a) * r * 0.85, sy: 0.8, lump: 0.2, seed: seed + 60 + k }));
  }
  return withCrown(wood, leafy);
}
const ring = (n, d, y, r, top = null) => [...(top ? [top] : []), ...Array.from({ length: n }, (_, k) => [Math.cos((k / n) * Math.PI * 2 + 0.4) * d, y + (k % 2) * 0.4, Math.sin((k / n) * Math.PI * 2 + 0.4) * d, r])];
const monsoonTree = () => monsoonKind({ seed: 1500, trunkH: 7.6, trunkR: 0.5, blobs: ring(5, 2.2, 9.3, 2.1, [0, 10.2, 0, 2.6]), leafLow: 0x2f6a26, leafHigh: 0x5f9a3c });
const monsoonSal = () => monsoonKind({ seed: 1600, trunkH: 10.5, trunkR: 0.46, blobs: [[0, 14.6, 0, 1.9], ...ring(4, 1.3, 12.6, 1.8), [0, 11.4, 0, 1.6]], leafLow: 0x3a6a2a, leafHigh: 0x6a9a44, vines: 4 });
const monsoonFig = () => monsoonKind({ seed: 1700, trunkH: 5.2, trunkR: 0.85, blobs: ring(6, 3.6, 7, 2.5, [0, 7.8, 0, 3.0]), leafLow: 0x2a5a22, leafHigh: 0x4f8a34, vines: 8, roots: 14 });
const monsoonFlame = () => monsoonKind({ seed: 1800, trunkH: 4.4, trunkR: 0.32, blobs: ring(3, 1.4, 5.6, 1.5, [0.2, 6.3, 0, 1.7]), leafLow: 0x4a7a2e, leafHigh: 0x7aa84a, vines: 2, flowers: 16, lean: 0.12 });
const monsoonMango = () => monsoonKind({ seed: 1900, trunkH: 3.4, trunkR: 0.5, blobs: ring(6, 2.4, 5.2, 2.2, [0, 6.6, 0, 2.8]), leafLow: 0x1f4a1e, leafHigh: 0x3a6a2a, vines: 3 });

// Weeping willow, by the water: a stout, leaning trunk forking at a little
// over 3 m into a few great limbs that rise steeply; the crown a tall,
// lopsided fountain thrown out over the water, taller than it is wide (some
// 13 m by 10), made all of drooping leafy streamers hanging from every
// height, top to bottom, the dark limbs showing in among them.

/**
 * One hanging streamer: from `from` (under the crown), out a little along
 * heading `a` and then down, `len` long, a narrow tapering ribbon of
 * leaves (its edges toothed, leaf by leaf), turned across the way it hangs
 * so the curtain shows its face; both sides drawn.
 */
function streamer(from, a, len, width, bow, colorTop, colorTip, seed, segments = 5) {
  const rand = mulberry32(seed);
  const n = segments, ox = Math.cos(a), oz = Math.sin(a), tx = -oz, tz = ox, twist = (rand() - 0.5) * 0.8;
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    // (Out from under the crown at first, then hanging, the bow easing off; swaying a touch.)
    const out = bow * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) + (rand() - 0.5) * 0.06;
    const y = from[1] - len * (t * t * 0.25 + t * 0.75);
    const half = width * (1 - t * 0.82) * (k % 2 ? 1.25 : 0.8); // (toothed: leaf, gap, leaf)
    const c = Math.cos(twist * t), sn = Math.sin(twist * t);
    const wx = tx * c + ox * sn, wz = tz * c + oz * sn;
    const px = from[0] + ox * out, pz = from[2] + oz * out;
    pts.push([[px + wx * half, y, pz + wz * half], [px - wx * half, y, pz - wz * half]]);
  }
  const positions = [];
  for (let k = 0; k < n; k++) {
    const [l0, r0] = pts[k], [l1, r1] = pts[k + 1];
    for (const flip of [false, true]) {
      const quad = flip ? [l0, l1, r0, r0, l1, r1] : [l0, r0, l1, r0, r1, l1];
      for (const q of quad) positions.push(...q);
    }
  }
  // (The tip: a last leaf, to a point.)
  const [l, r] = pts[n], tip = [(l[0] + r[0]) / 2 + ox * 0.03, l[1] - 0.35, (l[2] + r[2]) / 2 + oz * 0.03];
  positions.push(...l, ...r, ...tip, ...l, ...tip, ...r);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  const made = part(g, colorTip, colorTop, { seed });
  const pos = made.attributes.position, dangle = new Float32Array(pos.count), top = from[1], drop = len + 0.35;
  for (let k = 0; k < pos.count; k++) dangle[k] = Math.max(0.02, Math.min(1, (top - pos.getY(k)) / drop));
  made.userData.dangle = dangle;
  return made;
}

function weepingWillow(far = false) {
  const rand = mulberry32(1201);
  const bark = 0x3e352b, barkTip = 0x564a3c;
  // (Leaning, lopsided: the whole crown thrown out to one side, as a willow by the water grows towards the light over it.)
  const leanX = 0.16, leanZ = 0.05;
  const at = (h) => [h * leanX, h * leanZ]; // (the crown's middle at a height)
  // The trunk: stout, rough, leaning, forking at a little over 3 m into a few great limbs.
  const fork = [at(3.2)[0], 3.2, at(3.2)[1]];
  const wood = [
    limb([0, 0, 0], fork, 0.62, 0.48, bark, barkTip, 1200),
    part(new CylinderGeometry(0.66, 0.92, 0.6, 8), bark, bark, { y: 0.25, lump: 0.18, seed: 1199 }),
  ];
  // (The leafy points all through the crown: a tall fountain, narrow at the top, widest a third of the way down, its sides falling away.)
  const H = 13.5, R = 5.2;
  const radiusAt = (h) => R * Math.sin(Math.PI * Math.min(1, Math.max(0, (h - 2.2) / (H - 1.4))) ** 0.8);
  const tufts = [];
  for (let k = 0; k < 88; k++) {
    const h = 4.2 + Math.pow(rand(), 0.8) * (H - 4.6);
    const a = rand() * Math.PI * 2, r = radiusAt(h) * (0.55 + 0.45 * Math.sqrt(rand()));
    const [cx, cz] = at(h);
    tufts.push([cx + Math.cos(a) * r, h, cz + Math.sin(a) * r, a, r / Math.max(0.1, radiusAt(h))]);
  }
  // (The great limbs: steeply up from the fork and out towards the crown's parts, the smaller ones on from them to the tufts.)
  const heads = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand() * 0.8, h = 8.5 + rand() * 3.5, [cx, cz] = at(h), r = radiusAt(h) * 0.45;
    const head = [cx + Math.cos(a) * r, h, cz + Math.sin(a) * r];
    const mid = [(fork[0] + head[0]) / 2 + Math.cos(a) * 0.4, (fork[1] + head[1]) / 2, (fork[2] + head[2]) / 2 + Math.sin(a) * 0.4];
    wood.push(limb(fork, mid, 0.36, 0.26, bark, barkTip, 1203 + k), limb(mid, head, 0.26, 0.12, barkTip, bark, 1213 + k));
    heads.push(head, mid);
  }
  tufts.forEach(([x, y, z], i) => {
    if (i % 3) return;
    let best = heads[0], bd = Infinity;
    for (const hp of heads) {
      const d = Math.hypot(hp[0] - x, hp[1] - y, hp[2] - z);
      if (d < bd) (bd = d), (best = hp);
    }
    if (bd < 6) wood.push(limb(best, [x, y, z], 0.1, 0.035, barkTip, bark, 1230 + i));
  });
  // The curtain: from every tuft a few slender, leafy streamers hanging down,
  // the outer ones longest, the lowest sweeping nearly to the ground, darker
  // in under the crown, the fresh pale yellow-green at their tips; and at
  // each tuft a small soft clump of leaves they hang from.
  const greens = [[0x6f9040, 0xb8d070], [0x7a9c46, 0xc4da7c], [0x688a3c, 0xaac464], [0x80a24a, 0xcade88]];
  const crownParts = [];
  tufts.forEach(([x, y, z, a, out], i) => {
    crownParts.push(part(new IcosahedronGeometry(0.38 + rand() * 0.2, 0), 0x5a7a34, 0x86a64a, { x, y: y + 0.05, z, sy: 0.85, lump: 0.2, seed: 1400 + i }));
    const n = 5 + Math.floor(rand() * 2.5);
    for (let j = 0; j < n; j++) {
      const sa = a + (rand() - 0.5) * 2.4, sr = 0.1 + rand() * 0.55;
      const sx = x + Math.cos(sa) * sr, sz = z + Math.sin(sa) * sr;
      const reach = (1.6 + rand() * 2.8) * (0.55 + 0.6 * out);
      const len = Math.min(y - 0.35, reach + (y < 7 ? rand() * 1.5 : 0));
      const [cTop, cTip] = greens[Math.floor(rand() * greens.length)];
      const width = 0.17 + rand() * 0.08, bow = 0.15 + 0.35 * out * rand();
      // (Far off, every third streamer, broader, in two lengths rather than five: the same
      // curtain, a fifth of the triangles, where one's a pixel or two across. See TREE_GEOMETRIES_FAR.)
      if (far && j % 3) continue;
      crownParts.push(streamer([sx, y + 0.1, sz], sa, len, far ? width * 2.2 : width, bow, cTop, cTip, 1500 + i * 5 + j, far ? 2 : 5));
    }
  });
  // (The top, thinner: a few streamers' worth of leaf over the highest limbs.)
  for (let k = 0; k < 6; k++) {
    const h = H - 1.2 - rand() * 1.5, [cx, cz] = at(h), aa = rand() * Math.PI * 2, r = radiusAt(h) * 0.5 * rand();
    crownParts.push(part(new IcosahedronGeometry(0.8 + rand() * 0.4, 0), 0x86a84a, 0xb4cc6c, { x: cx + Math.cos(aa) * r, y: h, z: cz + Math.sin(aa) * r, sy: 0.7, lump: 0.2, seed: 1480 + k }));
  }
  // (How far down its streamer each corner hangs: 0 at its top to 1 at its tip, for the wind to swing; the rest of the tree marked stiff, -0.6.)
  for (const g of [...wood, ...crownParts]) {
    const n = g.attributes.position.count;
    g.setAttribute('aDangle', new BufferAttribute(g.userData.dangle ?? new Float32Array(n).fill(-0.6), 1));
  }
  return withCrown(wood, crownParts);
}

// Mangrove-like swamp tree: a low, dense, dark crown standing on a cage of
// arching stilt roots.
const MANGROVE_BLOBS = [
  [0, 3.2, 0, 1.7],
  [1.3, 2.9, 0.4, 1.3],
  [-1.2, 3.0, -0.5, 1.35],
  [0.3, 2.8, -1.3, 1.2],
  [-0.4, 2.9, 1.3, 1.2],
  [0.1, 3.9, 0, 1.1],
];

function mangrove() {
  const rand = mulberry32(1301);
  const bark = 0x5d5046, barkTip = 0x72655a;
  const roots = [];
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + rand() * 0.3;
    const y0 = 0.9 + rand() * 0.7;
    const out = 1.4 + rand() * 0.6;
    const from = [Math.cos(a) * 0.18, y0, Math.sin(a) * 0.18];
    const mid = [Math.cos(a) * out * 0.55, y0 + 0.3, Math.sin(a) * out * 0.55];
    const foot = [Math.cos(a) * out, -0.4, Math.sin(a) * out];
    roots.push(limb(from, mid, 0.09, 0.075, bark, barkTip, 1310 + k), limb(mid, foot, 0.075, 0.06, barkTip, bark, 1320 + k));
  }
  return withCrown(
    [
      limb([0, 0.8, 0], [0.05, 2.7, 0], 0.22, 0.17, bark, barkTip, 1300),
      ...roots,
      ...boughs(MANGROVE_BLOBS, 2.0, 2.6, bark, 1302),
    ],
    MANGROVE_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x2d5628, 0x5f8c45, { x, y, z, sy: 0.68, lump: 0.2, seed: 1340 + i })),
  );
}

/**
 * A frond (fern or palm): a flat, slightly V-shaped strip arching out from
 * `base` at heading `a`, `len` long, widest part way along, rising by
 * `lift` then drooping by `droop`. Shaded top and bottom.
 */
function frond(base, a, len, w, lift, droop, colorLow, colorHigh, seed, segments = 5) {
  const n = segments;
  const cx = Math.cos(a), cz = Math.sin(a), sx = -Math.sin(a), sz = Math.cos(a);
  const rows = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const d = len * t;
    const y = base[1] + lift * t - droop * t * t;
    const half = w * Math.sin(Math.PI * (0.15 + 0.85 * t));
    const c = [base[0] + cx * d, y, base[2] + cz * d];
    rows.push([c, [c[0] + sx * half, y - 0.1 * half, c[2] + sz * half], [c[0] - sx * half, y - 0.1 * half, c[2] - sz * half]]);
  }
  const positions = [];
  const tri = (p, q, r, upward) => {
    const e1 = new Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), e2 = new Vector3(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
    const up = e1.cross(e2).y >= 0;
    if (up === upward) positions.push(...p, ...q, ...r);
    else positions.push(...p, ...r, ...q);
  };
  for (let k = 0; k < n; k++) {
    const [c0, l0, r0] = rows[k], [c1, l1, r1] = rows[k + 1];
    for (const upward of [true, false]) {
      tri(c0, l0, l1, upward);
      tri(c0, l1, c1, upward);
      tri(c0, c1, r1, upward);
      tri(c0, r1, r0, upward);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return part(g, colorLow, colorHigh, { seed });
}

// Tree fern (volcanic highlands): a slim, shaggy trunk topped by a ring of
// long arching fronds, a couple of young ones still rising in the middle.
function treeFern(far = false) {
  const seg = far ? 2 : 5; // (further off, each frond in two lengths, not five: see TREE_GEOMETRIES_FAR)
  const rand = mulberry32(1401);
  const top = [0.15, 3.6, 0.05];
  const fronds = [];
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + rand() * 0.3;
    fronds.push(frond(top, a, 2.4 + rand() * 0.6, 0.42 + rand() * 0.1, 0.8, 2.0 + rand() * 0.5, 0x355f28, 0x78a84a, 1410 + k, seg));
  }
  for (let k = 0; k < 3; k++) fronds.push(frond(top, rand() * Math.PI * 2, 1.3, 0.3, 1.5, 0.3, 0x4f8435, 0x8cbc58, 1430 + k, seg));
  return withCrown([part(new CylinderGeometry(0.17, 0.24, 3.7, 6, 2), 0x3a2c22, 0x4d3a2c, { x: 0.07, y: 1.85, lump: 0.1, seed: 1400 })], fronds);
}

// Jungle giant: a pale, straight trunk standing on buttress roots, rising
// far above the rest to a broad umbrella of a canopy, hung with vines.
const GIANT_BLOBS = [
  [0, 20.4, 0, 3.8],
  [4.3, 19.6, 1.3, 3.3],
  [-4.0, 19.8, -1.5, 3.4],
  [1.1, 19.4, -4.3, 3.1],
  [-1.5, 19.5, 4.1, 3.1],
  [3.0, 20.9, -2.8, 2.7],
  [-2.9, 20.8, 2.6, 2.7],
  [0.4, 21.6, 0.3, 2.6],
];

function jungleGiant() {
  const rand = mulberry32(1901);
  const bark = 0x7a6b58, barkTop = 0x8e7f6a;
  const wood = [part(new CylinderGeometry(0.42, 0.72, 18.5, 7, 3), bark, barkTop, { y: 9.25, lump: 0.05, seed: 1900 })];
  // Buttress roots: flared fins round the foot.
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rand() * 0.4;
    wood.push(limb([Math.cos(a) * 1.9, -0.2, Math.sin(a) * 1.9], [Math.cos(a) * 0.3, 3.2, Math.sin(a) * 0.3], 0.2, 0.28, bark, barkTop, 1910 + k));
  }
  // Great limbs out to the canopy.
  GIANT_BLOBS.slice(1, 5).forEach(([x, y, z], k) => wood.push(limb([0, 16.5, 0], [x * 0.8, y - 1.2, z * 0.8], 0.3, 0.14, barkTop, bark, 1920 + k)));
  // Vines trailing down from under the canopy.
  const vines = [];
  for (let k = 0; k < 16; k++) {
    const [x, y, z, r] = GIANT_BLOBS[k % GIANT_BLOBS.length];
    const a = rand() * Math.PI * 2, len = 4 + rand() * 7;
    const g = new ConeGeometry(0.09 + rand() * 0.05, len, 3, 1);
    g.rotateX(Math.PI);
    vines.push(part(g, 0x5c8a3e, 0x35602a, { x: x + Math.cos(a) * r * 0.7, y: y - r * 0.35 - len / 2, z: z + Math.sin(a) * r * 0.7, seed: 1930 + k }));
  }
  return withCrown(wood, [
    ...GIANT_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x2c6327, 0x5a9a3a, { x, y, z, sy: 0.62, lump: 0.22, seed: 1950 + i })),
    ...vines,
  ]);
}

// Jungle canopy tree: the jungle's main storey (the giants stand out above
// it), a stout trunk on small buttresses forking into a broad, deep,
// rounded crown that closes with its neighbours', vines hanging from it.
const CANOPY_BLOBS = [
  [0, 10.4, 0, 3.4],
  [3.1, 9.8, 1.2, 2.9],
  [-3.0, 9.9, -1.0, 3.0],
  [0.8, 9.7, -3.1, 2.8],
  [-1.1, 9.8, 3.0, 2.8],
  [2.1, 11.4, -1.7, 2.4],
  [-1.9, 11.3, 1.8, 2.4],
  [0.3, 12.1, 0.2, 2.3],
];

function jungleCanopy() {
  const rand = mulberry32(2401);
  const bark = 0x6e604c, barkTop = 0x857661;
  const wood = [part(new CylinderGeometry(0.3, 0.5, 9, 7, 2), bark, barkTop, { y: 4.5, lump: 0.06, seed: 2400 })];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand() * 0.5;
    wood.push(limb([Math.cos(a) * 1.1, -0.2, Math.sin(a) * 1.1], [Math.cos(a) * 0.2, 1.8, Math.sin(a) * 0.2], 0.13, 0.2, bark, barkTop, 2410 + k));
  }
  CANOPY_BLOBS.slice(1, 5).forEach(([x, y, z], k) => wood.push(limb([0, 7.4, 0], [x * 0.75, y - 1, z * 0.75], 0.22, 0.1, barkTop, bark, 2420 + k)));
  const vines = [];
  for (let k = 0; k < 8; k++) {
    const [x, y, z, r] = CANOPY_BLOBS[1 + (k % 4)];
    const a = rand() * Math.PI * 2, len = 2 + rand() * 3.5;
    const g = new ConeGeometry(0.08 + rand() * 0.04, len, 3, 1);
    g.rotateX(Math.PI);
    vines.push(part(g, 0x5c8a3e, 0x35602a, { x: x + Math.cos(a) * r * 0.7, y: y - r * 0.4 - len / 2, z: z + Math.sin(a) * r * 0.7, seed: 2430 + k }));
  }
  return withCrown(wood, [
    ...CANOPY_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x285c26, 0x4f8f38, { x, y, z, sy: 0.72, lump: 0.22, seed: 2450 + i })),
    ...vines,
  ]);
}

// Jungle palm: a slender trunk curving up to a crown of long, drooping fronds.
function junglePalm(far = false) {
  const rand = mulberry32(2001);
  const bark = 0x76654e, barkTop = 0x8a7a60;
  const pts = [[0, 0, 0], [0.35, 3, 0.05], [1.0, 6, 0.15], [1.7, 8.6, 0.25]];
  const wood = pts.slice(1).map((p, k) => limb(pts[k], p, 0.24 - k * 0.03, 0.2 - k * 0.03, bark, barkTop, 2010 + k));
  const top = pts[3];
  const fronds = [];
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2 + rand() * 0.3;
    fronds.push(frond(top, a, 3.2 + rand() * 0.8, 0.5, 0.7, 2.6 + rand() * 0.6, 0x3a742c, 0x78ad4a, 2020 + k, far ? 2 : 5));
  }
  for (let k = 0; k < 4; k++) {
    const a = rand() * Math.PI * 2;
    wood.push(part(new IcosahedronGeometry(0.2, 0), 0x6b5231, 0x7d6038, { x: top[0] + Math.cos(a) * 0.3, y: top[1] - 0.35, z: top[2] + Math.sin(a) * 0.3, seed: 2040 + k }));
  }
  return withCrown(wood, fronds);
}

// Bamboo (on the jungle's edges, and the bamboo forests): one tall,
// square-sided, jointed cane, leaning a little, a darker ring at each
// joint and a few narrow leaves off the top half. Kept light: they stand
// by the thousand. (In thickets on the jungle's edge; alone in the bamboo
// forest: see placeTrees.)
function bamboo() {
  const rand = mulberry32(2101);
  const cane = 0x6f8f3a, caneTop = 0x9aae4c, node = 0x4f6a2a;
  const wood = [], sprays = [];
  const h = 10.5, lean = 0.05;
  const base = [0, 0, 0];
  const tip = [h * lean * 2, h, 0];
  const r = 0.09;
  const joints = 5;
  for (let j = 0; j < joints; j++) {
    const t0 = j / joints, t1 = (j + 1) / joints;
    const p0 = base.map((v, i) => v + (tip[i] - v) * t0), p1 = base.map((v, i) => v + (tip[i] - v) * t1);
    wood.push(limb(p0, p1, r * (1 - 0.3 * t0), r * (1 - 0.3 * t1), cane, caneTop, 2110 + j));
    if (j) wood.push(part(new CylinderGeometry(r * 1.3, r * 1.3, 0.12, 4, 1, true), node, node, { x: p0[0], y: p0[1], z: p0[2], seed: 2200 + j }));
  }
  // Leaves: narrow blades off the joints of the top half, angled out and down.
  for (let k = 0; k < 7; k++) {
    const t = 0.5 + 0.075 * k;
    const at = base.map((v, i) => v + (tip[i] - v) * t);
    const a = k * 2.4 + rand() * 0.5;
    const leaf = new ConeGeometry(0.11, 1.1, 3, 1, true);
    leaf.scale(1, 1, 0.25);
    leaf.translate(0, 0.55, 0);
    leaf.rotateZ(-1.9 + rand() * 0.4);
    leaf.rotateY(a);
    sprays.push(part(leaf, 0x4f8a34, 0x86b454, { x: at[0], y: at[1], z: at[2], seed: 2300 + k }));
  }
  return withCrown(wood, sprays);
}

// Redwood: a giant, its thick, fluted, rust-red trunk rising bare a long
// way before the first branches, then a narrow spire of dark, dense
// foliage in ragged tiers.
// --- The temperate rainforest's -------------------------------------------------

/**
 * Moss, hung on a tree: soft green cushions on its trunk (thickest low down
 * and on its stouter side) and pale, shaggy strands of beard moss hanging
 * from its limbs. For the temperate rainforest's dripping giants.
 */
function mossOn(out, rand, { r0, r1, height, upTo, limbs = [], seed, beards = out }) {
  const MOSS = 0x4f7a2a, MOSS_TOP = 0x7aa03a, BEARD = 0x9aa864, BEARD_TIP = 0xc4c890;
  const radius = (y) => r0 + (r1 - r0) * (y / height);
  const sc = Math.min(1, 0.35 + r0 * 0.7); // (smaller on a slim trunk)
  // (Patches hugging the bark: set into the trunk, only their outer face showing, long up and down.)
  for (let k = 0, n = Math.round(14 * sc); k < n; k++) {
    const y = Math.pow(rand(), 1.5) * upTo, a = rand() * Math.PI * 2, r = radius(y) * 0.86;
    const size = (0.16 + rand() * 0.2 * (1 - y / upTo) + 0.06) * sc;
    const g = new OctahedronGeometry(size, 0);
    g.scale(0.55, 2.4, 1.15); // (thin out from the bark, long along it)
    g.rotateY(-a);
    out.push(part(g, 0x3f5e26, 0x5a7e32, { x: Math.cos(a) * r, y: y + 0.25, z: Math.sin(a) * r, lump: 0.2, seed: seed + k }));
  }
  // (A collar of moss round the foot, over the roots.)
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + rand() * 0.4, r = r0 * (1.2 + rand() * 0.3);
    out.push(part(new IcosahedronGeometry((0.45 + rand() * 0.25) * sc, 0), 0x3f6a24, MOSS, { x: Math.cos(a) * r, y: 0.1, z: Math.sin(a) * r, sy: 0.45, lump: 0.25, seed: seed + 40 + k }));
  }
  // Beard moss streaming down off the limbs.
  for (const [lx, ly, lz] of limbs) {
    const n = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const len = 0.8 + rand() * 1.4, jx = (rand() - 0.5) * 0.5, jz = (rand() - 0.5) * 0.5;
      beards.push(part(new ConeGeometry(0.12 + rand() * 0.08, len, 3, 2), BEARD_TIP, BEARD, { x: lx + jx, y: ly - len / 2, z: lz + jz, rx: Math.PI, seed: seed + 80 + k }));
    }
  }
}

/**
 * The rainforest's trees in the wind (see addWind's aDangle): the great
 * trunks and limbs stiff, only leaning a little; the foliage fluttering on
 * them; the beard moss swinging free from where it hangs, the more the
 * further down each strand.
 */
const FLUTTER = 0.5;
function rainforestSway(wood, crown, beards) {
  const fill = (g, v) => g.setAttribute('aDangle', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  for (const g of wood) fill(g, -0.6);
  for (const g of crown) fill(g, FLUTTER);
  for (const g of beards) {
    const p = g.attributes.position;
    let top = -Infinity, bottom = Infinity;
    for (let k = 0; k < p.count; k++) (top = Math.max(top, p.getY(k))), (bottom = Math.min(bottom, p.getY(k)));
    const d = new Float32Array(p.count);
    for (let k = 0; k < p.count; k++) d[k] = Math.max(0.03, Math.min(1, ((top - p.getY(k)) / Math.max(0.3, top - bottom)) * 0.95));
    g.setAttribute('aDangle', new BufferAttribute(d, 1));
  }
  return withCrown([...wood, ...beards], crown);
}

// Sitka spruce: a giant of the rainforest coast, some 34 m, its straight
// trunk thick with moss at the foot, short limbs hung with beard moss, the
// crown a tall, ragged spire of drooping blue-green tiers.
function sitkaSpruce() {
  const rand = mulberry32(4101);
  const bark = 0x5a4a3c, barkTop = 0x6e5a48;
  const trunk = new CylinderGeometry(0.42, 1.0, 24, 8, 6);
  const p = trunk.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) + 12;
    if (y > 4) continue;
    const flare = 1 + 0.45 * Math.pow(1 - y / 4, 2);
    p.setXYZ(k, p.getX(k) * flare, p.getY(k), p.getZ(k) * flare);
  }
  const wood = [part(trunk, bark, barkTop, { y: 12, lump: 0.05, seed: 4100 })];
  const limbs = [];
  for (let k = 0; k < 10; k++) {
    const a = rand() * Math.PI * 2, y = 8 + k * 1.3, out = 2.2 - k * 0.08;
    const end = [Math.cos(a) * out, y - 0.9, Math.sin(a) * out];
    wood.push(limb([0, y, 0], end, 0.13, 0.05, barkTop, bark, 4120 + k));
    if (k < 6) limbs.push([end[0] * 0.7, y - 0.6, end[2] * 0.7]);
  }
  const beards = [];
  mossOn(wood, rand, { r0: 1.0, r1: 0.42, height: 24, upTo: 7, limbs, seed: 4200, beards });
  const crown = [];
  // (Ragged, drooping tiers: each a wide, flattish cone, a little off true, the gaps between showing the limbs.)
  const tiers = [[3.6, 3.6, 13], [3.4, 3.4, 15.4], [3.1, 3.3, 17.8], [2.8, 3.2, 20.2], [2.4, 3.1, 22.6], [2.0, 3.0, 25], [1.5, 2.8, 27.3], [1.0, 2.6, 29.4], [0.55, 2.4, 31.3]];
  tiers.forEach(([r, h, y], i) => {
    crown.push(part(new ConeGeometry(r, h, 8, 1), 0x1c3f34, 0x2f5e4a, { x: (rand() - 0.5) * 0.4, y, z: (rand() - 0.5) * 0.4, lump: 0.22, seed: 4300 + i }));
  });
  return rainforestSway(wood, crown, beards);
}

// Western red cedar: a broad, fluted, buttressed red trunk, mossy at the
// foot; its boughs sweeping down and curling up at their tips in long
// lacy sprays, layer on layer, to a thin drooping leader. Some 28 m.
function cedar() {
  const rand = mulberry32(4401);
  const bark = 0x7e4630, barkTop = 0x9a5a3e;
  // (Fluted: the trunk's sides rippled into ridges, and flared wide at the foot.)
  const trunk = new CylinderGeometry(0.4, 1.1, 20, 10, 5);
  const p = trunk.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), z = p.getZ(k), y = p.getY(k) + 10;
    const a = Math.atan2(z, x);
    const flute = 1 + 0.12 * Math.cos(a * 7) * (1 - y / 26);
    const flare = y < 4.5 ? 1 + 0.75 * Math.pow(1 - y / 4.5, 2.4) * (1 + 0.35 * Math.cos(a * 4)) : 1;
    p.setXYZ(k, x * flute * flare, p.getY(k), z * flute * flare);
  }
  const wood = [part(trunk, bark, barkTop, { y: 10, lump: 0.04, seed: 4400 })];
  const limbs = [], crown = [];
  // The boughs: sweeping out and down, then up at the tip (J-shaped), a lacy flat spray on each.
  for (let k = 0; k < 12; k++) {
    const a = k * 2.4 + rand() * 0.4, y = 7 + k * 1.5, out = 4.2 - k * 0.26;
    const mid = [Math.cos(a) * out * 0.6, y - 1.4, Math.sin(a) * out * 0.6], tip = [Math.cos(a) * out, y - 1.1, Math.sin(a) * out];
    wood.push(limb([0, y, 0], mid, 0.12, 0.07, barkTop, bark, 4420 + k));
    wood.push(limb(mid, tip, 0.07, 0.03, bark, barkTop, 4460 + k));
    if (k < 8) limbs.push([mid[0], mid[1], mid[2]]);
    const spray = new IcosahedronGeometry(1, 0);
    spray.scale(out * 0.55, 0.32, 1.1);
    spray.rotateY(-a);
    spray.rotateZ(0.12);
    crown.push(part(spray, 0x2a4e26, 0x46743a, { x: Math.cos(a) * out * 0.62, y: y - 1.15, z: Math.sin(a) * out * 0.62, lump: 0.2, seed: 4500 + k }));
  }
  // (Filling in round the trunk, and its drooping leader.)
  for (const [r, h, y] of [[2.6, 6, 12], [2.0, 6, 17.5], [1.3, 5.5, 22.5]]) crown.push(part(new ConeGeometry(r, h, 7, 1), 0x264a24, 0x3f6a34, { y, lump: 0.2, seed: 4600 + y }));
  crown.push(part(new ConeGeometry(0.35, 3, 5, 1), 0x2f5a2c, 0x46743a, { x: 0.35, y: 26.2, rz: -0.35, seed: 4620 }));
  const beards = [];
  mossOn(wood, rand, { r0: 1.1, r1: 0.4, height: 20, upTo: 6, limbs, seed: 4700, beards });
  return rainforestSway(wood, crown, beards);
}

// A young Sitka spruce: some 14 m, a slimmer, smaller copy of the giants.
function youngSitka() {
  const g = sitkaSpruce();
  const S = [0.42, 0.45, 0.42];
  g.scale(...S);
  g.userData.crown?.scale(...S);
  g.userData.lean?.scale(...S);
  return g;
}

// Western hemlock: the rainforest's slender tree, some 20 m on a thin, dark
// trunk; its sprays soft and feathery in drooping layers, its leader
// nodding over at the top.
function hemlock() {
  const rand = mulberry32(4801);
  const bark = 0x4a3a30, barkTop = 0x5e4a3c;
  const trunk = new CylinderGeometry(0.1, 0.36, 19, 7, 5);
  const p = trunk.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) + 9.5;
    if (y > 2) continue;
    const flare = 1 + 0.35 * Math.pow(1 - y / 2, 2);
    p.setXYZ(k, p.getX(k) * flare, p.getY(k), p.getZ(k) * flare);
  }
  const wood = [part(trunk, bark, barkTop, { y: 9.5, lump: 0.04, seed: 4800 })];
  const crown = [], limbs = [];
  // (Layer on layer of drooping sprays: flattish, lopsided, each a little lower at its tip.)
  for (let k = 0; k < 13; k++) {
    const y = 5 + k * 1.05, out = 2.5 * (1 - k / 15) + 0.4, a = k * 2.4 + rand() * 0.6;
    const tip = [Math.cos(a) * out, y - 0.7, Math.sin(a) * out];
    wood.push(limb([0, y, 0], tip, 0.06, 0.025, barkTop, bark, 4810 + k));
    if (k < 5) limbs.push([tip[0] * 0.6, y - 0.4, tip[2] * 0.6]);
    const spray = new IcosahedronGeometry(1, 0);
    spray.scale(out * 0.6, 0.28, 0.9);
    spray.rotateY(-a);
    spray.rotateZ(0.25);
    crown.push(part(spray, 0x2a5232, 0x3e6e44, { x: Math.cos(a) * out * 0.55, y: y - 0.5, z: Math.sin(a) * out * 0.55, lump: 0.22, seed: 4830 + k }));
  }
  for (const [r, h, y] of [[1.9, 5, 8], [1.5, 5, 12], [1.0, 4.5, 15.5]]) crown.push(part(new ConeGeometry(r, h, 7, 1), 0x264c2e, 0x3a6640, { y, lump: 0.22, seed: 4860 + y }));
  crown.push(part(new ConeGeometry(0.28, 2.6, 5, 1), 0x2e5836, 0x44744a, { x: 0.4, y: 18.6, rz: -0.55, seed: 4870 })); // (its nodding leader)
  const beards = [];
  mossOn(wood, rand, { r0: 0.4, r1: 0.1, height: 19, upTo: 3.5, limbs, seed: 4880, beards });
  return rainforestSway(wood, crown, beards);
}

// Red alder: a slim, pale, mottled trunk (grey with white lichen), forking
// into a few thin limbs under a light, open, rounded crown; some 13 m, the
// broad-leaved tree of the rainforest's streams and clearings.
function alder() {
  const rand = mulberry32(4901);
  const bark = 0x8e8c84, barkTop = 0xb4b2a8;
  const wood = [part(new CylinderGeometry(0.13, 0.24, 8, 7, 3), bark, barkTop, { y: 4, lump: 0.05, seed: 4900 })];
  // (White lichen blotches on the bark.)
  for (let k = 0; k < 10; k++) {
    const y = 0.6 + rand() * 6.5, a = rand() * Math.PI * 2, r = 0.24 - (y / 8) * 0.1;
    const g = new IcosahedronGeometry(0.09 + rand() * 0.07, 0);
    g.scale(0.4, 1.6, 1);
    g.rotateY(-a);
    wood.push(part(g, 0xdedcd2, 0xeceae2, { x: Math.cos(a) * r * 0.85, y, z: Math.sin(a) * r * 0.85, seed: 4905 + k }));
  }
  const crown = [];
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + rand() * 0.5, tip = [Math.cos(a) * 1.8, 11 + rand() * 1.5, Math.sin(a) * 1.8];
    wood.push(limb([0, 7.4, 0], tip, 0.09, 0.04, bark, barkTop, 4920 + k));
    wood[wood.length - 1].userData.bough = true;
  }
  const blobs = [[0, 11.2, 0, 2.4], [1.5, 10.4, 0.6, 1.8], [-1.2, 10.7, -0.9, 1.9], [0.4, 12.4, -0.5, 1.7], [-0.6, 9.6, 1.2, 1.6], [1.0, 9.4, -1.4, 1.5]];
  blobs.forEach(([x, y, z, r], i) => crown.push(part(new IcosahedronGeometry(r, 0), 0x5c8a3e, 0x7aa64e, { x, y, z, sy: 0.85, lump: 0.2, seed: 4940 + i })));
  const beards = [];
  mossOn(wood, rand, { r0: 0.24, r1: 0.13, height: 8, upTo: 2.5, limbs: [], seed: 4960, beards });
  return rainforestSway(wood, crown, beards);
}

function redwood() {
  const rand = mulberry32(2201);
  const bark = 0x7a3420, barkTop = 0x9a4a2c;
  // (The trunk and its flared foot as one piece: a ring of the trunk's
  // own sides widening out to the ground, so nothing lies against the bark
  // to show a crack between.)
  const trunk = new CylinderGeometry(0.5, 1.15, 26, 9, 8);
  const p = trunk.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const y = p.getY(k) + 13; // (0 at the foot)
    if (y > 6.6) continue;
    const flare = 1 + 0.55 * Math.pow(1 - y / 6.6, 2.2);
    p.setXYZ(k, p.getX(k) * flare, p.getY(k), p.getZ(k) * flare);
  }
  const foot = new CylinderGeometry(1.15 * 1.55, 1.15 * 1.72, 0.6, 9, 1);
  const wood = [part(trunk, bark, barkTop, { y: 13, lump: 0.06, seed: 2200 }), part(foot, bark, bark, { y: -0.2, seed: 2201 })];
  // A few short, drooping limbs up the top half.
  for (let k = 0; k < 8; k++) {
    const a = rand() * Math.PI * 2, y = 14 + k * 1.4;
    wood.push(limb([0, y, 0], [Math.cos(a) * 2.2, y - 0.8, Math.sin(a) * 2.2], 0.12, 0.05, barkTop, bark, 2220 + k));
  }
  const crown = [];
  const tiers = [[3.2, 5, 15.5], [2.9, 4.6, 18.5], [2.5, 4.2, 21.2], [2.0, 3.8, 23.8], [1.4, 3.4, 26.2], [0.8, 2.8, 28.4]];
  tiers.forEach(([r, h, y], i) => {
    crown.push(part(new ConeGeometry(r, h, 7, 1), 0x1f4a2a, 0x2f5f34, { y, lump: 0.18, seed: 2240 + i }));
  });
  return withCrown(wood, crown);
}

// Charred snag (volcanic highlands): a dead tree burned black by an old
// lava flow, its top snapped off.
function charredSnag() {
  const bark = 0x221e1b, barkTop = 0x3b332e;
  return mergeGeometries([
    part(new CylinderGeometry(0.1, 0.32, 5.6, 5, 2), bark, barkTop, { y: 2.8, lump: 0.1, seed: 1500 }),
    limb([0, 2.9, 0], [0.8, 3.5, 0.2], 0.08, 0.03, bark, barkTop, 1501),
    limb([0, 3.8, 0], [-0.6, 4.4, -0.3], 0.07, 0.03, bark, barkTop, 1502),
    limb([0, 2.1, 0], [0.1, 2.5, 0.7], 0.07, 0.03, bark, barkTop, 1503),
  ]);
}

// Acacia: a leaning, forked trunk under a wide, flat-topped crown (savanna).
const ACACIA_BLOBS = [
  [0.9, 4.25, 0, 1.9],
  [-0.6, 4.1, 0.3, 1.6],
  [0.2, 4.4, -0.9, 1.5],
  [0.5, 4.35, 1.0, 1.4],
  [-0.2, 4.55, -0.1, 1.3],
];

function acacia() {
  return withCrown(
    [
      part(new CylinderGeometry(0.15, 0.3, 3.3, 6), TRUNK, 0x7d6048, { x: 0.25, y: 1.6, rz: -0.18, seed: 60 }),
      part(new CylinderGeometry(0.07, 0.13, 1.9, 5), TRUNK, TRUNK, { x: 0.95, y: 3.45, rz: -0.75, seed: 61 }),
      part(new CylinderGeometry(0.07, 0.12, 1.6, 5), TRUNK, TRUNK, { x: -0.25, y: 3.35, rz: 0.8, seed: 62 }),
    ],
    ACACIA_BLOBS.map(([x, y, z, r], i) =>
      part(new DodecahedronGeometry(r, 0), 0x5b7a2f, 0x9aad4e, { x, y, z, sy: 0.3, lump: 0.2, seed: 63 + i }),
    ),
  );
}

// Saguaro cactus: a ribbed column with an arm on each side (desert).
const CACTUS = 0x3c6e3e;
const CACTUS_TOP = 0x5f9a52;

function cactus() {
  const column = (x, y, len, r, seed, rz = 0) => part(new CylinderGeometry(r, r * 1.1, len, 8), CACTUS, CACTUS_TOP, { x, y, rz, seed });
  const cap = (x, y, r, seed) => part(new IcosahedronGeometry(r, 0), CACTUS_TOP, CACTUS_TOP, { x, y, sy: 0.75, seed });
  return mergeGeometries([
    column(0, 2.2, 4.4, 0.36, 70),
    cap(0, 4.4, 0.37, 71),
    column(0.6, 1.9, 0.8, 0.21, 72, Math.PI / 2),
    column(0.98, 2.65, 1.6, 0.21, 73),
    cap(0.98, 3.45, 0.22, 74),
    column(-0.55, 2.7, 0.7, 0.2, 75, Math.PI / 2),
    column(-0.88, 3.2, 1.1, 0.2, 76),
    cap(-0.88, 3.75, 0.21, 77),
  ]);
}

// Barrel cacti: a squat clump, the biggest in flower (desert).
function smallCactus() {
  const barrel = (x, z, r, h, seed) => [
    part(new CylinderGeometry(r, r * 1.08, h, 9), CACTUS, CACTUS_TOP, { x, z, y: h / 2, seed }),
    part(new IcosahedronGeometry(r, 0), CACTUS_TOP, CACTUS_TOP, { x, z, y: h, sy: 0.45, seed: seed + 1 }),
  ];
  return mergeGeometries([
    ...barrel(0, 0, 0.42, 0.8, 80),
    ...barrel(0.72, 0.2, 0.28, 0.5, 82),
    ...barrel(-0.35, 0.6, 0.22, 0.38, 84),
    part(new IcosahedronGeometry(0.14, 0), 0xe0628a, 0xf08aa8, { y: 0.98, seed: 86 }),
  ]);
}

// Dry scrub: a sun-bleached bush (savanna, desert edges).
function dryBush() {
  return withCrown(
    [],
    BUSH_BLOBS.map(([x, y, z, r], i) =>
      part(new DodecahedronGeometry(r, 0), 0x7f7a40, 0xb8a85e, { x, y, z, sy: 0.65, lump: 0.22, seed: 90 + i }),
    ),
  );
}

// Baobab (savanna): a vast bottle-shaped trunk with stubby branches
// spreading from its top like roots, and a thin crown.
function baobab() {
  const rand = mulberry32(1601);
  const trunk = new CylinderGeometry(0.7, 1.05, 4.4, 9, 4);
  const pos = trunk.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const t = pos.getY(k) / 4.4 + 0.5;
    const bulge = 1 + 0.16 * Math.sin(Math.PI * t);
    pos.setX(k, pos.getX(k) * bulge);
    pos.setZ(k, pos.getZ(k) * bulge);
  }
  const bark = 0x8a7a6a, barkTop = 0x9c8c7a;
  const blobs = [];
  const branches = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + rand() * 0.4;
    const out = 1.7 + rand() * 0.7;
    const tip = [Math.cos(a) * out, 5.3 + rand() * 0.7, Math.sin(a) * out];
    branches.push(limb([Math.cos(a) * 0.3, 4.1, Math.sin(a) * 0.3], tip, 0.3, 0.12, barkTop, bark, 1610 + k));
    blobs.push([tip[0] * 1.1, tip[1] + 0.35, tip[2] * 1.1, 0.8 + rand() * 0.35]);
  }
  return withCrown(
    [part(trunk, bark, barkTop, { y: 2.2, lump: 0.05, seed: 1600 }), ...branches],
    blobs.map(([x, y, z, r], i) => part(new DodecahedronGeometry(r, 0), 0x5a7a30, 0x92aa4e, { x, y, z, sy: 0.55, lump: 0.2, seed: 1620 + i })),
  );
}

// Joshua tree (desert): a shaggy trunk forking into stout arms, each ending
// in a spiky tuft of leaves over a skirt of dead ones.
function joshuaTree() {
  const bark = 0x5e5140, barkTop = 0x7a6a52;
  const A = [0.05, 1.9, 0], B = [0.8, 2.7, 0.2], C = [-0.65, 2.9, -0.25];
  const tips = [[0.15, 3.4, -0.75], [1.35, 3.45, 0.5], [0.75, 3.75, -0.05], [-1.15, 3.6, -0.05], [-0.5, 3.8, -0.55]];
  const from = [A, B, B, C, C];
  return mergeGeometries([
    limb([0, 0, 0], A, 0.28, 0.22, bark, barkTop, 1700),
    limb(A, B, 0.19, 0.15, barkTop, bark, 1701),
    limb(A, C, 0.19, 0.15, barkTop, bark, 1702),
    ...tips.flatMap((t, i) => [
      limb(from[i], t, 0.14, 0.11, barkTop, bark, 1710 + i),
      part(new ConeGeometry(0.34, 0.5, 6, 1), 0x8a7b5a, 0x6e6247, { x: t[0], y: t[1] - 0.05, z: t[2], rx: Math.PI, seed: 1720 + i }),
      part(new IcosahedronGeometry(0.42, 0), 0x4f6b35, 0x86a152, { x: t[0], y: t[1] + 0.28, z: t[2], sy: 1.1, lump: 0.4, seed: 1730 + i }),
    ]),
  ]);
}

// Ocotillo (desert): a fan of long, thin, whippy stems from one root,
// tipped with red flowers.
function ocotillo() {
  const rand = mulberry32(1801);
  const parts = [];
  for (let k = 0; k < 11; k++) {
    const a = rand() * Math.PI * 2;
    const tilt = 0.12 + rand() * 0.38;
    const len = 3.0 + rand() * 1.6;
    const tip = [Math.cos(a) * Math.sin(tilt) * len, Math.cos(tilt) * len, Math.sin(a) * Math.sin(tilt) * len];
    parts.push(limb([Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08], tip, 0.055, 0.025, 0x5b5a3e, 0x7a8249, 1810 + k));
    parts.push(part(new ConeGeometry(0.07, 0.35, 4, 1), 0xc8402a, 0xe0603a, { x: tip[0], y: tip[1] + 0.15, z: tip[2], seed: 1830 + k }));
  }
  return mergeGeometries(parts);
}

function deadPine() {
  return mergeGeometries([
    part(new CylinderGeometry(0.1, 0.3, 7, 5), BARK_DEAD, 0x938070, { y: 3.5, seed: 6 }),
    part(new CylinderGeometry(0.04, 0.09, 1.8, 4), BARK_DEAD, BARK_DEAD, { x: 0.6, y: 3.6, rz: -1.0, seed: 7 }),
    part(new CylinderGeometry(0.04, 0.08, 1.4, 4), BARK_DEAD, BARK_DEAD, { x: -0.45, y: 4.8, rz: 0.9, seed: 8 }),
    part(new CylinderGeometry(0.03, 0.07, 1.2, 4), BARK_DEAD, BARK_DEAD, { z: 0.4, y: 2.6, rx: 1.0, seed: 9 }),
  ]);
}

/**
 * Leaf clusters: `count` very flat three-sided pyramids sitting on the crown
 * surface, their tips pointing outwards. Unlike single triangles they never
 * thin out to a sliver when seen edge-on, so they read as chunky low-poly
 * clumps of leaves. `placeOnShape(rand)` returns { p, n, down }: a surface
 * point, its outward normal and a direction pointing down the slope (where
 * one corner hangs). Alpha varies per cluster, so some are nearly solid and
 * others you can see through.
 */
function leaves(count, [minSize, maxSize], palette, placeOnShape, seed) {
  const rand = mulberry32(seed);
  const positions = new Float32Array(count * 36); // 4 faces x 3 corners x xyz
  const normals = new Float32Array(count * 36);
  const colors = new Float32Array(count * 48); // rgba
  const side = new Vector3();
  const a = new Vector3();
  const b = new Vector3();
  const faceNormal = new Vector3();
  const c = new Color();
  const underside = new Color();
  let v = 0;

  function face(p0, p1, p2, outward, col, alpha) {
    a.subVectors(p1, p0);
    b.subVectors(p2, p0);
    faceNormal.crossVectors(a, b).normalize();
    if (faceNormal.dot(outward) < 0) {
      faceNormal.negate();
      [p1, p2] = [p2, p1];
    }
    for (const q of [p0, p1, p2]) {
      positions.set([q.x, q.y, q.z], v * 3);
      normals.set([faceNormal.x, faceNormal.y, faceNormal.z], v * 3);
      colors.set([col.r, col.g, col.b, alpha], v * 4);
      v++;
    }
  }

  const up = new Vector3(0, 1, 0), dir = new Vector3(), across = new Vector3(), tip = new Vector3(), mid = new Vector3();
  for (let i = 0; i < count; i++) {
    const { p, n, down } = placeOnShape(rand);
    // Two leaf blades fanning out from the crown's surface, each folded
    // along its midrib, tilted out and a little up so they stand clear of
    // the crown and catch the light (rather than a lump half sunk in it).
    side.crossVectors(n, down).normalize();
    const base = p.clone().addScaledVector(n, -0.04);
    const s = minSize + rand() * (maxSize - minSize);
    c.set(palette[Math.floor(rand() * palette.length)]).multiplyScalar(0.95 + rand() * 0.18);
    underside.copy(c).multiplyScalar(0.72);
    const alpha = 0.55 + rand() * 0.4;
    const turn = rand() * Math.PI * 2;
    for (let k = 0; k < 2; k++) {
      const a2 = turn + (k ? 0.75 : -0.75) + (rand() - 0.5) * 0.4;
      // Out along the surface (a little upward-leaning), lifted off it.
      dir.copy(side).multiplyScalar(Math.cos(a2)).addScaledVector(down, -Math.sin(a2)).addScaledVector(n, 0.25 + rand() * 0.2).addScaledVector(up, 0.08).normalize();
      across.crossVectors(dir, n).normalize();
      const len = s * (1.15 + rand() * 0.35), w = s * (0.42 + rand() * 0.12);
      tip.copy(base).addScaledVector(dir, len);
      mid.copy(base).addScaledVector(dir, len * 0.45).addScaledVector(n, s * 0.12); // (the midrib, raised: the fold)
      const l = mid.clone().addScaledVector(across, w), r = mid.clone().addScaledVector(across, -w);
      face(base, l, tip, n, c, alpha);
      face(base, tip, r, n, k ? c : underside.clone().lerp(c, 0.6), alpha);
    }
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(positions, 3));
  g.setAttribute('normal', new BufferAttribute(normals, 3));
  g.setAttribute('color', new BufferAttribute(colors, 4));
  return g;
}

/**
 * Surface points on a crown mesh: a random face (bigger and more sunward
 * faces more often) and a random point on it, with that face's normal. The
 * leaf clusters are placed right on these, so they sit on the crown.
 */
function onMesh(geometry) {
  const pos = geometry.attributes.position;
  const faces = [];
  let total = 0;
  const a = new Vector3(), b = new Vector3(), c = new Vector3();
  const e1 = new Vector3(), e2 = new Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    a.fromBufferAttribute(pos, f);
    b.fromBufferAttribute(pos, f + 1);
    c.fromBufferAttribute(pos, f + 2);
    const n = new Vector3().crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
    const area = n.length() / 2;
    n.normalize();
    const weight = area * (0.35 + Math.max(0, n.y));
    faces.push({ a: a.clone(), b: b.clone(), c: c.clone(), n, weight });
    total += weight;
  }
  // (Is a point inside the crown? A ray out from it crosses the crown's
  // surface an odd number of times if so.)
  const ray = new Vector3(), h = new Vector3(), q = new Vector3(), sv = new Vector3(), qv = new Vector3();
  const inside = (p, dir) => {
    let hits = 0;
    for (const f of faces) {
      e1.subVectors(f.b, f.a);
      e2.subVectors(f.c, f.a);
      h.crossVectors(dir, e2);
      const det = e1.dot(h);
      if (Math.abs(det) < 1e-9) continue;
      const inv = 1 / det;
      sv.subVectors(p, f.a);
      const u = sv.dot(h) * inv;
      if (u < 0 || u > 1) continue;
      qv.crossVectors(sv, e1);
      const v = dir.dot(qv) * inv;
      if (v < 0 || u + v > 1) continue;
      if (e2.dot(qv) * inv > 1e-4) hits++;
    }
    return hits % 2 === 1;
  };
  const pickOne = (rand) => {
    let pick = rand() * total;
    let face = faces[faces.length - 1];
    for (const f of faces) {
      pick -= f.weight;
      if (pick <= 0) {
        face = f;
        break;
      }
    }
    let u = rand();
    let v = rand();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    const p = face.a.clone().addScaledVector(e1.subVectors(face.b, face.a), u).addScaledVector(e2.subVectors(face.c, face.a), v);
    const n = face.n.clone();
    const down = new Vector3(0, -1, 0).addScaledVector(n, n.y);
    if (down.lengthSq() < 1e-4) down.set(1, 0, 0).addScaledVector(n, -n.x);
    down.normalize();
    return { p, n, down };
  };
  // Leaves only where they'd be seen: on the crown's outside (not on a face
  // buried inside another part of it) and not hanging from its underside.
  return (rand) => {
    let best = null;
    for (let t = 0; t < 14; t++) {
      const c = pickOne(rand);
      best ??= c;
      if (c.n.y < -0.3) continue;
      q.copy(c.p).addScaledVector(c.n, 0.12);
      ray.copy(c.n).add(new Vector3(0.013, 0.021, -0.017)).normalize();
      if (inside(q, ray)) continue;
      return c;
    }
    return best;
  };
}

// Fruit and berries: little blocks dotted over the outside of a crown, each
// centred on a quarter-metre grid point (and under 0.25 m across) (so the seasons can grow each one out
// from its middle: see seasonalTrees), in `colours`.
function fruitOn(blobs, count, size, colours, seed, { low = 0.25 } = {}) {
  const rand = mulberry32(seed * 977);
  const out = [], taken = new Set();
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const [bx, by, bz, r, sy = 1] = blobs[Math.floor(rand() * blobs.length)];
    // Round the sides and underneath, where fruit hangs.
    const a = rand() * Math.PI * 2, up = -0.6 + rand() * (0.6 + low * 2);
    const c = Math.sqrt(Math.max(0, 1 - up * up));
    const px = bx + Math.cos(a) * c * r, py = by + up * r * sy, pz = bz + Math.sin(a) * c * r;
    const gx = Math.floor(px * 4), gy = Math.floor(py * 4), gz = Math.floor(pz * 4);
    const key = `${gx},${gy},${gz}`;
    if (taken.has(key)) continue;
    const x = (gx + 0.5) * 0.25, y = (gy + 0.5) * 0.25, z = (gz + 0.5) * 0.25;
    // (Still on the crown's surface once it's snapped to the grid.)
    const d = Math.hypot(x - bx, (y - by) / sy, z - bz) / r;
    if (d < 0.9 || d > 1.08) continue;
    taken.add(key);
    const k = Math.min(0.22, size * (0.8 + 0.4 * rand()));
    const colour = colours[Math.floor(rand() * colours.length)];
    out.push(part(new BoxGeometry(k, k, k), colour, colour, { x, y, z, seed: seed + out.length }));
  }
  return out;
}

// A wild apple tree: a short, crooked trunk and a low, broad, rounded crown;
// white-pink blossom in spring, and apples through late summer into the autumn.
const APPLE_BLOBS = [
  [0, 3.1, 0, 1.7, 0.8],
  [1.3, 2.8, 0.5, 1.2, 0.8],
  [-1.2, 2.9, -0.4, 1.25, 0.8],
  [0.2, 3.9, -0.3, 1.2, 0.8],
];

function appleTree() {
  return withCrown(
    [
      part(new CylinderGeometry(0.18, 0.3, 2.0, 6), TRUNK, 0x6e4c35, { y: 1.0, rz: 0.06, seed: 700 }),
      part(new CylinderGeometry(0.07, 0.12, 1.3, 4), TRUNK, TRUNK, { x: 0.5, y: 2.2, rz: -0.9, seed: 701 }),
      part(new CylinderGeometry(0.07, 0.12, 1.2, 4), TRUNK, TRUNK, { x: -0.45, y: 2.1, rz: 0.85, seed: 702 }),
      ...boughs(APPLE_BLOBS, 1.7, 2.3, TRUNK, 703),
    ],
    APPLE_BLOBS.map(([x, y, z, r, sy], i) =>
      part(new IcosahedronGeometry(r, 0), 0x4c8a38, 0x86bf58, { x, y, z, sy, lump: 0.2, seed: 710 + i }),
    ),
    fruitOn(APPLE_BLOBS, 26, 0.17, [0xc8261c, 0xb01c18, 0xd8402a, 0xd8b030], 720),
  );
}

// Berry bushes: a raspberry thicket (red berries) and blueberry bushes
// (low, in the cold woods), white flowers in spring, berries in late summer.
const BERRY_BLOBS = [
  [0, 0.7, 0, 0.95, 0.75],
  [0.8, 0.55, 0.3, 0.72, 0.75],
  [-0.7, 0.5, -0.35, 0.72, 0.75],
  [0.1, 0.5, -0.8, 0.6, 0.75],
];
const BLUEBERRY_BLOBS = [
  [0, 0.45, 0, 0.8, 0.6],
  [0.7, 0.35, 0.35, 0.6, 0.6],
  [-0.6, 0.35, -0.3, 0.62, 0.6],
];

function berryBush(blobs, low, high, berries, seed, fruit = 30) {
  return withCrown(
    blobs.flatMap(([x, y, z, r], i) => [
      limb([x * 0.2, 0, z * 0.2], [x * 1.1, y + r * 0.3, z * 1.1], 0.04, 0.018, 0x5a3e30, 0x6e4a3a, seed + i),
    ]),
    blobs.map(([x, y, z, r, sy], i) => part(new DodecahedronGeometry(r, 0), low, high, { x, y, z, sy, lump: 0.18, seed: seed + 10 + i })),
    fruitOn(blobs, fruit, 0.1, berries, seed + 20, { low: 0.5 }),
  );
}
// (Further off, a few berries, not thirty: each one far less than a pixel there. See TREE_GEOMETRIES_FAR.)
const raspberryBush = (far = false) => berryBush(BERRY_BLOBS, 0x3f7a34, 0x74ae50, [0xc01830, 0xa8142a, 0xd82a40], 730, far ? 6 : 30);
const blueberryBush = (far = false) => berryBush(BLUEBERRY_BLOBS, 0x365f34, 0x5f8c48, [0x3a3a8a, 0x2c2c6e, 0x4a4a9e], 760, far ? 6 : 30);

// Cherry blossom: a short, dark, leaning trunk forking low into many long
// boughs that reach out wide and droop at their ends, each splitting into
// smaller branches, the blossom in many small clusters along their outer
// halves and heavy at their tips: open between them, the dark wood showing.
function cherryBlossom() {
  const rand = mulberry32(905);
  const BARK = 0x4a3430, BARK_TOP = 0x5a403a;
  const wood = [], crown = [];
  const fork = [0.35, 2.1, 0.1];
  wood.push(limb([0, 0, 0], fork, 0.36, 0.26, BARK, BARK_TOP, 900));
  let seed = 920;
  // (A branch from `from`, out the way `a` faces, `len` long, rising `rise` then drooping; splitting `depth` more times.)
  const branch = (from, a, len, rise, r, depth) => {
    const out = [Math.cos(a), Math.sin(a)];
    const mid = [from[0] + out[0] * len * 0.55, from[1] + rise, from[2] + out[1] * len * 0.55];
    const end = [from[0] + out[0] * len, from[1] + rise * 0.55 - len * 0.22, from[2] + out[1] * len]; // (drooping at the end)
    wood.push(limb(from, mid, r, r * 0.75, BARK, BARK_TOP, seed++));
    wood.push(limb(mid, end, r * 0.75, r * 0.45, BARK, BARK_TOP, seed++));
    // The blossom: clusters along the outer part, and a heavier one at the tip.
    const n = 2;
    for (let k = 0; k < n; k++) {
      const t = 0.45 + 0.55 * ((k + 1) / n);
      const p = t < 0.55 ? mid : [mid[0] + (end[0] - mid[0]) * (t - 0.55) / 0.45, mid[1] + (end[1] - mid[1]) * (t - 0.55) / 0.45, mid[2] + (end[2] - mid[2]) * (t - 0.55) / 0.45];
      const cr = (depth ? 0.45 : 0.4) + rand() * 0.22 + (k === n - 1 ? 0.12 : 0);
      crown.push(part(new IcosahedronGeometry(cr, 0), 0xd88aa8, 0xf8d0e0, { x: p[0] + (rand() - 0.5) * 0.4, y: p[1] + 0.15 + rand() * 0.25, z: p[2] + (rand() - 0.5) * 0.4, sy: 0.7, lump: 0.25, seed: seed++ }));
    }
    if (depth > 0) for (const turn of [-0.55, 0.6]) branch(mid, a + turn + (rand() - 0.5) * 0.3, len * 0.55, rise * 0.45, r * 0.6, depth - 1);
  };
  const boughs = 5;
  for (let k = 0; k < boughs; k++) {
    const a = (k / boughs) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const from = [fork[0] + Math.cos(a) * 0.15, fork[1] + rand() * 0.5, fork[2] + Math.sin(a) * 0.15];
    branch(from, a, 2.8 + rand() * 1.4, 1.2 + rand() * 1.0, 0.16, 1);
  }
  // (A few clusters up over the middle, so it isn't bare on top.)
  for (let k = 0; k < 3; k++) crown.push(part(new IcosahedronGeometry(0.6 + rand() * 0.3, 0), 0xd88aa8, 0xf8d0e0, { x: (rand() - 0.5) * 1.2, y: 3.4 + rand() * 0.6, z: (rand() - 0.5) * 1.2, sy: 0.7, lump: 0.25, seed: seed++ }));
  return withCrown(wood, crown);
}

// The other cherry: a short, dark, twisting trunk forking low into wide,
// spreading boughs, under a broad, flat-topped cloud of pink blossom. (The
// cherry groves have both: see biomes.)
const CHERRY_BLOBS = [
  [0, 3.5, 0, 1.7, 0.7],
  [1.6, 3.2, 0.3, 1.35, 0.65],
  [-1.5, 3.1, -0.4, 1.4, 0.65],
  [0.3, 3.0, 1.5, 1.2, 0.65],
  [-0.2, 3.3, -1.5, 1.2, 0.65],
  [0.4, 4.1, -0.2, 1.1, 0.6],
];
function cherryRound() {
  const BARK = 0x4a3430;
  return withCrown(
    [
      part(new CylinderGeometry(0.2, 0.34, 1.6, 6), BARK, 0x5a403a, { y: 0.8, rz: 0.1, seed: 900 }),
      part(new CylinderGeometry(0.09, 0.15, 1.9, 5), BARK, BARK, { x: 0.65, y: 2.1, rz: -0.75, seed: 901 }),
      part(new CylinderGeometry(0.09, 0.15, 1.9, 5), BARK, BARK, { x: -0.6, y: 2.05, rz: 0.8, seed: 902 }),
      part(new CylinderGeometry(0.07, 0.12, 1.5, 4), BARK, BARK, { x: 0.1, y: 2.2, z: 0.5, rx: 0.7, seed: 903 }),
      ...boughs(CHERRY_BLOBS, 1.6, 2.6, BARK, 904),
    ],
    CHERRY_BLOBS.map(([x, y, z, r, sy], i) =>
      part(new IcosahedronGeometry(r, 0), 0xd88aa8, 0xf8d0e0, { x, y, z, sy, lump: 0.22, seed: 910 + i }),
    ),
  );
}

// Spinifex (the red outback): a low, round hummock of spiky silver-green
// grass, a few tussocks run together.
function spinifex() {
  const rand = mulberry32(2101);
  const blobs = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + rand() * 0.8, d = k ? 0.35 + rand() * 0.25 : 0;
    blobs.push(part(new DodecahedronGeometry(0.42 + rand() * 0.18, 0), 0x7f8f6a, 0xb8c6a0, { x: Math.cos(a) * d, y: 0.28, z: Math.sin(a) * d, sy: 0.75, lump: 0.35, seed: 2110 + k }));
  }
  // (Spiky tufts sticking up out of it.)
  for (let k = 0; k < 7; k++) {
    const a = rand() * Math.PI * 2, d = rand() * 0.5;
    blobs.push(part(new ConeGeometry(0.06, 0.45 + rand() * 0.3, 3, 1), 0x9aaa82, 0xd0dcb8, { x: Math.cos(a) * d, y: 0.6, z: Math.sin(a) * d, rx: (rand() - 0.5) * 0.6, rz: (rand() - 0.5) * 0.6, seed: 2120 + k }));
  }
  return withCrown([], blobs);
}

// A termite mound (the red outback): a tall, knobbly spire of baked red
// earth, a smaller one or two leaning against it.
function termiteMound() {
  const spire = (x, z, r, h, seed, lean = 0) => part(new CylinderGeometry(r * 0.25, r, h, 7, 3), 0x9a4422, 0xc0683c, { x, z, y: h / 2, rz: lean, lump: 0.14, seed });
  return mergeGeometries([
    spire(0, 0, 0.75, 3.4, 2201),
    spire(0.55, 0.25, 0.45, 2.1, 2202, -0.12),
    spire(-0.4, -0.35, 0.38, 1.5, 2203, 0.15),
    part(new IcosahedronGeometry(0.85, 0), 0x8a3c1e, 0xa85230, { y: 0.25, sy: 0.4, lump: 0.2, seed: 2204 }),
  ]);
}

// A ghost gum (the red outback): a lone, crooked white trunk forking into
// a few pale limbs, small tufts of dull green leaves at their ends.
function ghostGum() {
  const bark = 0xcfc6b8, barkTop = 0xe8e2d8;
  const A = [0.2, 3.2, 0], B = [1.1, 5.4, 0.3], C = [-0.8, 5.0, -0.4], D = [0.3, 6.0, -0.5];
  const wood = [
    limb([0, 0, 0], A, 0.26, 0.2, bark, barkTop, 2301),
    limb(A, B, 0.16, 0.08, barkTop, bark, 2302),
    limb(A, C, 0.15, 0.08, barkTop, bark, 2303),
    limb(A, D, 0.13, 0.07, barkTop, bark, 2304),
  ];
  const tufts = [[1.3, 5.8, 0.4, 0.8], [0.6, 6.1, 0.6, 0.6], [-1.0, 5.4, -0.5, 0.75], [0.35, 6.5, -0.6, 0.7], [-0.3, 6.0, 0.1, 0.55]];
  return withCrown(wood, tufts.map(([x, y, z, r], i) => part(new DodecahedronGeometry(r, 0), 0x5a6a3e, 0x8a9a5a, { x, y, z, sy: 0.6, lump: 0.3, seed: 2310 + i })));
}

// A jacaranda: a spreading, umbrella-shaped tree whose whole crown is a
// cloud of violet-blue blossom.
const JACARANDA_BLOBS = [
  [0, 4.6, 0, 1.6, 0.6],
  [1.7, 4.2, 0.4, 1.3, 0.55],
  [-1.6, 4.3, -0.3, 1.35, 0.55],
  [0.4, 4.1, 1.6, 1.2, 0.55],
  [-0.3, 4.4, -1.6, 1.2, 0.55],
  [0.9, 5.0, -0.8, 1.0, 0.55],
];
function jacaranda() {
  const bark = 0x4e4640, barkTop = 0x5e544c;
  return withCrown(
    [
      part(new CylinderGeometry(0.2, 0.32, 2.6, 6), bark, barkTop, { y: 1.3, rz: -0.06, seed: 2401 }),
      limb([0, 2.4, 0], [1.4, 3.9, 0.3], 0.17, 0.08, bark, barkTop, 2402),
      limb([0, 2.4, 0], [-1.3, 4.0, -0.3], 0.17, 0.08, bark, barkTop, 2403),
      limb([0, 2.5, 0], [0.3, 3.9, 1.3], 0.15, 0.07, bark, barkTop, 2404),
      limb([0, 2.5, 0], [-0.2, 4.0, -1.3], 0.15, 0.07, bark, barkTop, 2405),
      ...boughs(JACARANDA_BLOBS, 2.8, 3.6, bark, 2406),
    ],
    JACARANDA_BLOBS.map(([x, y, z, r, sy], i) => part(new IcosahedronGeometry(r, 0), 0x6a50b8, 0xa890e8, { x, y, z, sy, lump: 0.24, seed: 2410 + i })),
  );
}

// A bristlecone pine (Bristlecone heights): ancient, short and gnarled, its
// thick trunk twisted and half of it bleached dead silver, a few tufts of
// dark needles still alive on the other side.
function bristlecone() {
  const rand = mulberry32(2501);
  const live = 0x6a4a34, dead = 0xc8bca8, deadTop = 0xe0d8c8;
  const wood = [];
  // (The trunk: in short crooked lengths, twisting as it goes.)
  let at = [0, 0, 0];
  const pts = [];
  for (let k = 0; k < 4; k++) {
    const next = [at[0] + (rand() - 0.4) * 0.7, at[1] + 0.9 + rand() * 0.4, at[2] + (rand() - 0.5) * 0.6];
    wood.push(limb(at, next, 0.55 - k * 0.1, 0.45 - k * 0.1, k % 2 ? dead : live, k % 2 ? deadTop : dead, 2510 + k));
    // (A gnarled knot at each bend, so the crooked lengths join with no gap between.)
    wood.push(part(new DodecahedronGeometry(0.47 - k * 0.1, 0), k % 2 ? deadTop : dead, k % 2 ? dead : live, { x: next[0], y: next[1], z: next[2], lump: 0.12, seed: 2530 + k }));
    pts.push(next);
    at = next;
  }
  // (Dead, bleached limbs, bare and twisting.)
  for (let k = 0; k < 4; k++) {
    const from = pts[1 + (k % 3)], a = rand() * Math.PI * 2, len = 1.2 + rand() * 1.0;
    const mid = [from[0] + Math.cos(a) * len * 0.5, from[1] + 0.5 + rand() * 0.5, from[2] + Math.sin(a) * len * 0.5];
    const tip = [mid[0] + Math.cos(a + 0.6) * len * 0.5, mid[1] + (rand() - 0.3) * 0.6, mid[2] + Math.sin(a + 0.6) * len * 0.5];
    wood.push(limb(from, mid, 0.16, 0.1, dead, deadTop, 2520 + k * 2), limb(mid, tip, 0.1, 0.04, deadTop, dead, 2521 + k * 2));
  }
  // (The living side: bottle-brush tufts of dark needles.)
  const crown = [];
  for (let k = 0; k < 6; k++) {
    const from = pts[1 + (k % 3)], a = 1.2 + (rand() - 0.5) * 1.6, d = 0.7 + rand() * 0.9;
    const p = [from[0] + Math.cos(a) * d, from[1] + rand() * 0.6, from[2] + Math.sin(a) * d];
    wood.push(limb(from, p, 0.12, 0.06, live, live, 2540 + k));
    crown.push(part(new DodecahedronGeometry(0.5 + rand() * 0.25, 0), 0x22402a, 0x3e6040, { x: p[0], y: p[1] + 0.15, z: p[2], sx: 1.2, sy: 0.7, lump: 0.3, seed: 2550 + k }));
  }
  return withCrown(wood, crown);
}

// Prickly pear (the cactus bloom): a sprawl of flat, round pads, yellow and
// magenta flowers along their rims.
function pricklyPear() {
  const rand = mulberry32(2601);
  const parts = [];
  const pad = (x, y, z, r, ry, rz, seed) => {
    const g = part(new IcosahedronGeometry(r, 0), CACTUS, CACTUS_TOP, { sx: 1, sy: 1.25, sz: 0.28, lump: 0.08, seed });
    g.rotateZ(rz);
    g.rotateY(ry);
    g.translate(x, y, z);
    return g;
  };
  const spots = [[0, 0.45, 0, 0.42, 0, 0], [0.35, 0.95, 0.05, 0.34, 0.5, -0.4], [-0.3, 0.9, 0.1, 0.32, -0.6, 0.45], [0.05, 1.35, -0.05, 0.28, 1.2, 0.1], [0.6, 0.5, 0.35, 0.33, 2.0, -0.6], [-0.5, 0.45, -0.35, 0.3, 0.9, 0.7]];
  spots.forEach(([x, y, z, r, ry, rz], i) => {
    parts.push(pad(x, y, z, r, ry, rz, 2610 + i));
    // (Its flowers on the rim.)
    for (let k = 0; k < 2; k++) {
      const c = rand() < 0.55 ? [0xe8c020, 0xf8e060] : [0xd0287a, 0xf060a8];
      parts.push(part(new IcosahedronGeometry(0.09, 0), c[0], c[1], { x: x + (rand() - 0.5) * 0.3, y: y + r * 1.15, z: z + (rand() - 0.5) * 0.2, sy: 0.7, seed: 2630 + i * 2 + k }));
    }
  });
  return mergeGeometries(parts);
}

// A saguaro in bloom (the cactus bloom): crowned with waxy white flowers.
function bloomCactus() {
  const rand = mulberry32(2701);
  const flowers = [];
  for (const [x, y, n] of [[0, 4.55, 6], [0.98, 3.6, 4], [-0.88, 3.9, 4]]) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand();
      flowers.push(part(new IcosahedronGeometry(0.11, 0), 0xf0ead0, 0xfffcf0, { x: x + Math.cos(a) * 0.22, y: y + rand() * 0.12, z: Math.sin(a) * 0.22, sy: 0.7, seed: 2710 + flowers.length }));
    }
    flowers.push(part(new IcosahedronGeometry(0.08, 0), 0xe0b020, 0xf8d040, { x, y: y + 0.15, seed: 2760 + flowers.length }));
  }
  return mergeGeometries([cactus(), ...flowers]);
}

// Vines hanging over a cliff's edge (the hanging gardens): a curtain of
// green strands, leafy all the way, from a tangle of bush on the lip; out
// over the edge (along +x) and down the face below.
function cliffVines() {
  const rand = mulberry32(2801);
  const wood = [], crown = [];
  for (let k = 0; k < 7; k++) {
    const side = (k / 6 - 0.5) * 2.6 + (rand() - 0.5) * 0.25;
    const len = 6 + rand() * 7;
    let p = [0.2, 0.25, side];
    const pts = [[1.1, 0.1, side + (rand() - 0.5) * 0.2], [1.45, -0.9, side + (rand() - 0.5) * 0.3]];
    for (let d = 2; d < len; d += 1.8) pts.push([1.5 + 0.25 * Math.sin(d * 0.7 + k) + (rand() - 0.5) * 0.2, -d, side + 0.2 * Math.sin(d * 0.5 + k * 1.3)]);
    for (const q of pts) {
      wood.push(limb(p, q, 0.035, 0.03, 0x3a5a2a, 0x4a6a32, 2810 + wood.length));
      if (q[1] < 0 && (pts.indexOf(q) + k) % 2 === 0) crown.push(part(new IcosahedronGeometry(0.3 + rand() * 0.16, 0), 0x2f6a28, 0x5a9a3c, { x: q[0] + 0.1, y: q[1], z: q[2], sx: 0.7, sy: 1.6, lump: 0.3, seed: 2900 + crown.length }));
      p = q;
    }
  }
  // (The bush on the lip, spilling over.)
  for (const [x, y, z, r] of [[0.3, 0.45, 0, 0.9], [0.9, 0.2, -0.9, 0.7], [0.8, 0.25, 0.9, 0.7], [1.3, -0.2, 0.1, 0.6]]) crown.push(part(new DodecahedronGeometry(r, 0), 0x3a7a2e, 0x6aa848, { x, y, z, sy: 0.7, lump: 0.25, seed: 2990 + crown.length }));
  return withCrown(wood, crown);
}

// A limber pine (Bristlecone heights): several crooked trunks from one
// root, leaning apart, each with a ragged, open crown of dark needle tufts.
function limberPine() {
  const rand = mulberry32(3001);
  const bark = 0x5a4a3e, barkTop = 0x7a6a5a, wood = [], crown = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + rand() * 0.6, lean = 0.35 + rand() * 0.3;
    const mid = [Math.cos(a) * lean * 1.6, 2.4 + rand() * 0.6, Math.sin(a) * lean * 1.6];
    const top = [mid[0] + Math.cos(a) * 0.6, mid[1] + 2.2 + rand(), mid[2] + Math.sin(a) * 0.6];
    wood.push(limb([0, 0, 0], mid, 0.24, 0.16, bark, barkTop, 3010 + k * 2), limb(mid, top, 0.16, 0.07, barkTop, bark, 3011 + k * 2));
    for (let q = 0; q < 3; q++) {
      const p = q ? [top[0] + (rand() - 0.5) * 1.6, top[1] - 0.6 - rand() * 1.4, top[2] + (rand() - 0.5) * 1.6] : top;
      crown.push(part(new DodecahedronGeometry(0.75 + rand() * 0.35, 0), 0x24402c, 0x3e6446, { x: p[0], y: p[1], z: p[2], sy: 0.7, lump: 0.3, seed: 3030 + crown.length }));
    }
  }
  return withCrown(wood, crown);
}

// A juniper (Bristlecone heights): low, round and bushy, blue-grey-green,
// its stringy trunk twisting up out of the rock.
function juniper() {
  const bark = 0x6a5444;
  return withCrown(
    [limb([0, 0, 0], [0.2, 1.1, 0.1], 0.2, 0.14, bark, 0x8a7060, 3101), limb([0.2, 1.1, 0.1], [-0.3, 1.8, 0.2], 0.12, 0.07, bark, bark, 3102)],
    [[0, 1.8, 0, 1.2], [0.8, 1.4, 0.3, 0.9], [-0.7, 1.5, -0.4, 0.95], [0.1, 2.4, -0.2, 0.8]].map(([x, y, z, r], i) =>
      part(new DodecahedronGeometry(r, 0), 0x3e5a4e, 0x6a8a78, { x, y, z, sy: 0.85, lump: 0.28, seed: 3110 + i })),
  );
}

// A dead bristlecone (Bristlecone heights): an ancient snag, its twisted
// trunk and limbs bleached silver-white, standing on for centuries.
function deadBristlecone() {
  const rand = mulberry32(3201);
  const dead = 0xc8bca8, deadTop = 0xe6dece, wood = [];
  let at = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const next = [at[0] + (rand() - 0.5) * 0.8, at[1] + 1.0 + rand() * 0.5, at[2] + (rand() - 0.5) * 0.7];
    wood.push(limb(at, next, 0.5 - k * 0.12, 0.4 - k * 0.12, dead, deadTop, 3210 + k));
    wood.push(part(new DodecahedronGeometry(0.42 - k * 0.12, 0), deadTop, dead, { x: next[0], y: next[1], z: next[2], lump: 0.12, seed: 3230 + k }));
    for (let q = 0; q < 2; q++) {
      const a = rand() * Math.PI * 2, len = 1 + rand() * 1.2;
      const mid = [next[0] + Math.cos(a) * len * 0.5, next[1] + 0.4 + rand() * 0.4, next[2] + Math.sin(a) * len * 0.5];
      wood.push(limb(next, mid, 0.13, 0.08, dead, deadTop, 3220 + k * 4 + q * 2), limb(mid, [mid[0] + Math.cos(a + 0.8) * len * 0.5, mid[1] + (rand() - 0.2) * 0.6, mid[2] + Math.sin(a + 0.8) * len * 0.5], 0.08, 0.03, deadTop, dead, 3221 + k * 4 + q * 2));
    }
    at = next;
  }
  return mergeGeometries(wood);
}

/** Built once and shared by every chunk. */
/**
 * A rainforest tree with its foot furred over in moss: the bark of its
 * trunk green from the ground up to some `upTo` metres, patchy, thinning
 * out up the trunk and thickest on one side. (A copy: the plain one stays.)
 */
function mossyBase(g, upTo, seed) {
  const m = g.clone();
  m.userData = { ...g.userData };
  const pos = m.attributes.position, col = m.attributes.color, crown = m.attributes.aCrown;
  const c = new Color(), moss = new Color(), MOSS = [0x46702a, 0x557f2e, 0x3c6224, 0x62893a];
  for (let k = 0; k < pos.count; k++) {
    if (crown && crown.getX(k) > 0.5) continue;
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    if (y > upTo) continue;
    const a = Math.atan2(z, x);
    const patch = 0.5 + 0.5 * Math.sin(a * 3 + seed) * Math.cos(y * 2.1 + seed * 0.7) + 0.35 * Math.cos(a + seed); // (thicker on one side, in patches)
    const f = Math.min(1, Math.max(0, (1 - y / upTo) * 1.4 + patch * 0.6 - 0.35));
    if (f <= 0) continue;
    c.setRGB(col.getX(k), col.getY(k), col.getZ(k));
    moss.setHex(MOSS[Math.floor(hash2(Math.round(a * 4), Math.round(y * 3), seed) * MOSS.length)]);
    c.lerp(moss, 0.85 * f);
    col.setXYZ(k, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  return m;
}

// --- Prairie and woodland-edge trees (bur oaks, elms, cottonwoods, red
// cedars, sumac and dogwood): the oak-savanna edge where the tall grass
// meets the woods. ---

// Bur oak: a short, stout trunk and great crooked limbs spreading wide and
// low, under a broad, flat-topped crown, often wider than it is tall.
const BUR_OAK_BLOBS = [
  [0, 5.4, 0, 2.3],
  [2.9, 4.8, 0.8, 1.9],
  [-2.8, 4.9, -0.6, 2.0],
  [0.7, 4.7, -2.7, 1.8],
  [-0.9, 4.6, 2.7, 1.8],
  [2.1, 5.5, -1.9, 1.5],
  [-2.0, 5.6, 1.8, 1.5],
];
function burOak() {
  const bark = 0x4a3a2e, barkTop = 0x5d4a3a;
  const wood = [part(new CylinderGeometry(0.42, 0.68, 2.4, 7), bark, barkTop, { y: 1.2, lump: 0.1, seed: 4000 })];
  BUR_OAK_BLOBS.slice(1, 5).forEach(([x, y, z], i) => {
    // Out low and nearly level, then a crook up into the crown.
    const elbow = [x * 0.55, 2.7 + 0.3 * (i % 2), z * 0.55];
    wood.push(limb([0, 2.1, 0], elbow, 0.3, 0.2, bark, barkTop, 4001 + i));
    wood.push(limb(elbow, [x * 0.95, y - 0.6, z * 0.95], 0.2, 0.1, bark, barkTop, 4005 + i));
  });
  wood.push(...boughs(BUR_OAK_BLOBS, 2.8, 4.0, bark, 4010, { thick: 1.4 }));
  return withCrown(wood, BUR_OAK_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x3a5a2a, 0x6f9248, { x, y, z, sy: 0.62, lump: 0.24, seed: 4020 + i })));
}

// Elm: a vase. The trunk splits low into upright limbs that fan out and
// arch over at the top into a wide umbrella of leaves.
const ELM_BLOBS = [
  [0, 9.6, 0, 2.2],
  [2.6, 8.8, 0.6, 1.9],
  [-2.4, 9.0, -0.8, 1.9],
  [0.6, 8.7, -2.5, 1.8],
  [-0.8, 8.9, 2.4, 1.8],
  [1.6, 7.6, 1.6, 1.3],
  [-1.6, 7.7, -1.5, 1.3],
];
function elm() {
  const bark = 0x5a4a3e, barkTop = 0x6c5a4a;
  const wood = [part(new CylinderGeometry(0.32, 0.5, 3.2, 7), bark, barkTop, { y: 1.6, lump: 0.06, seed: 4100 })];
  ELM_BLOBS.slice(1, 5).forEach(([x, y, z], i) => wood.push(limb([0, 3.0, 0], [x * 0.8, y - 1.2, z * 0.8], 0.24, 0.09, bark, barkTop, 4101 + i)));
  wood.push(...boughs(ELM_BLOBS, 5.5, 7.5, bark, 4110, { thick: 1.1 }));
  return withCrown(wood, ELM_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x3c6a2e, 0x7aa850, { x, y, z, sy: 0.6, lump: 0.22, seed: 4120 + i })));
}

// Cottonwood: the big tree of the creeks and river bottoms out on the
// plains: tall, a heavy pale trunk, an open, ragged crown in clumps with
// sky between them; bright yellow in autumn.
const COTTONWOOD_BLOBS = [
  [0, 12.2, 0, 2.4],
  [2.8, 10.6, 0.4, 2.1],
  [-2.6, 11.0, -1.0, 2.0],
  [0.4, 9.4, -2.8, 1.9],
  [-1.0, 9.0, 2.6, 1.9],
  [1.9, 13.0, 1.6, 1.5],
  [-2.2, 8.0, 0.2, 1.5],
];
function cottonwood() {
  const bark = 0x7a7064, barkTop = 0x9a9080;
  const wood = [part(new CylinderGeometry(0.48, 0.8, 5.0, 7), bark, barkTop, { y: 2.5, lump: 0.12, seed: 4200 })];
  COTTONWOOD_BLOBS.slice(1).forEach(([x, y, z], i) => wood.push(limb([0, 4.4 + i * 0.4, 0], [x * 0.85, y - 0.8, z * 0.85], 0.28 - i * 0.02, 0.08, bark, barkTop, 4201 + i)));
  wood.push(...boughs(COTTONWOOD_BLOBS, 6, 10, bark, 4210, { thick: 1.2 }));
  return withCrown(wood, COTTONWOOD_BLOBS.map(([x, y, z, r], i) => part(new IcosahedronGeometry(r, 0), 0x46742e, 0x8ab454, { x, y, z, sy: 0.78, lump: 0.3, seed: 4220 + i })));
}

// Eastern red cedar: a dense, dark, blue-green cone, a little ragged, the
// dark spires dotted along the prairie's edges and over old fields.
function redCedar() {
  const tiers = [[1.5, 2.6, 1.9], [1.25, 2.4, 3.3], [0.95, 2.2, 4.6], [0.6, 1.9, 5.8]];
  return withCrown(
    [limb([0, 0, 0], [0, 6.4, 0], 0.22, 0.05, 0x6a4232, 0x7e5440, 4300)],
    tiers.map(([r, h, y], i) => part(new ConeGeometry(r, h, 7, 1), 0x24402e, 0x4a6a48, { y, lump: 0.22, seed: 4310 + i })),
  );
}

// Sumac: a patch of stout, forked stems with flat, open clusters of long
// leaves on top: green in summer, and the fiercest scarlet of them all in
// autumn, dark red seed cones standing up through it.
const SUMAC_BLOBS = [
  [0, 1.7, 0, 0.75],
  [0.9, 1.35, 0.4, 0.6],
  [-0.8, 1.45, -0.3, 0.62],
  [0.2, 1.25, -0.9, 0.55],
  [-0.3, 1.2, 0.9, 0.55],
];
function sumac() {
  const bark = 0x6a5446;
  return withCrown(
    SUMAC_BLOBS.map(([x, y, z], i) => limb([x * 0.3, 0, z * 0.3], [x, y - 0.1, z], 0.05, 0.03, bark, 0x7a6252, 4400 + i)),
    SUMAC_BLOBS.map(([x, y, z, r], i) => part(new DodecahedronGeometry(r, 0), 0x3f6e2c, 0x7aa64a, { x, y, z, sy: 0.45, lump: 0.25, seed: 4410 + i })),
    SUMAC_BLOBS.slice(0, 3).map(([x, y, z], i) => part(new ConeGeometry(0.1, 0.32, 5, 1), 0x6a1418, 0x9a2420, { x, y: y + 0.3, z, seed: 4420 + i })),
  );
}

// Dogwood: a low, rounded thicket of red-twigged stems, deep burgundy in
// autumn and its red stems bright against the snow all winter.
const DOGWOOD_BLOBS = [
  [0, 0.85, 0, 0.85],
  [0.7, 0.65, 0.35, 0.65],
  [-0.65, 0.7, -0.3, 0.68],
  [0.1, 0.6, -0.7, 0.6],
];
function dogwood() {
  const stem = 0x8a2a22, stemTip = 0xa8402e;
  return withCrown(
    DOGWOOD_BLOBS.flatMap(([x, y, z, r], i) => [
      limb([x * 0.2, 0, z * 0.2], [x * 1.05, y + r * 0.45, z * 1.05], 0.035, 0.015, stem, stemTip, 4500 + i),
      limb([x * 0.2, 0, z * 0.2], [x * 0.5 - z * 0.5, y + r * 0.6, z * 0.5 + x * 0.5], 0.03, 0.012, stem, stemTip, 4505 + i),
    ]),
    DOGWOOD_BLOBS.map(([x, y, z, r], i) => part(new DodecahedronGeometry(r, 0), 0x3e6e34, 0x76a452, { x, y, z, sy: 0.75, lump: 0.2, seed: 4510 + i })),
  );
}

// Brush: the thickets of young growth under and between the trees (chokecherry, serviceberry,
// young aspen suckers): a clump of thin upright stems of every height, with only a few small
// tufts of leaves on them. And the same gone bare: stems, and a leaf or two left.
function brush(seed, tufts) {
  const rand = (() => {
    let t = seed >>> 0;
    return () => ((t = (Math.imul(t, 1664525) + 1013904223) >>> 0) / 4294967296);
  })();
  const stems = [], leaves = [];
  const n = 7 + Math.floor(rand() * 4);
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2, d = 0.1 + rand() * 0.45, h = 0.6 + rand() * 1.3;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, lean = 0.15 + rand() * 0.25;
    const top = [x + Math.cos(a) * lean * h, h, z + Math.sin(a) * lean * h];
    stems.push(limb([x * 0.4, 0, z * 0.4], top, 0.03, 0.01, 0x5e4a3c, 0x7a5e48, seed + k));
    if (k < tufts) leaves.push(part(new DodecahedronGeometry(0.16 + rand() * 0.14, 0), 0x557f34, 0x8aac4e, { x: top[0], y: top[1] - 0.05, z: top[2], sy: 0.7, lump: 0.3, seed: seed + 40 + k }));
  }
  if (!leaves.length) leaves.push(part(new DodecahedronGeometry(0.1, 0), 0x557f34, 0x8aac4e, { x: stems.length ? 0.1 : 0, y: 0.9, z: 0, seed: seed + 90 }));
  return withCrown(stems, leaves);
}

// A dead paper birch or aspen standing bleached white, its top snapped off, a few bare stubs of
// limbs left on it.
function whiteSnag() {
  const bark = 0xd8d2c6, barkTop = 0xe8e4da;
  const wood = [
    part(new CylinderGeometry(0.09, 0.15, 4.2, 6), bark, barkTop, { y: 2.1, seed: 4900 }),
    part(new CylinderGeometry(0.02, 0.09, 0.5, 5), 0xb8a890, 0xc8bca8, { y: 4.4, rz: 0.25, seed: 4901 }), // (the snapped top)
    limb([0, 2.6, 0], [0.7, 3.3, 0.2], 0.05, 0.02, bark, barkTop, 4902),
    limb([0, 3.2, 0], [-0.5, 3.7, -0.3], 0.04, 0.015, bark, barkTop, 4903),
    limb([0, 1.9, 0], [0.2, 2.3, -0.6], 0.04, 0.015, bark, barkTop, 4904),
  ];
  // (Dark scars round it, as a birch's bark has.)
  const scars = [1.2, 2.0, 2.9, 3.6].map((y, i) => part(new CylinderGeometry(0.135 - y * 0.012, 0.14 - y * 0.012, 0.08, 6), 0x3a3430, 0x3a3430, { y, seed: 4910 + i }));
  return withCrown([...wood, ...scars], [part(new DodecahedronGeometry(0.06, 0), 0xc8bca8, 0xc8bca8, { y: 4.62, seed: 4920 })]);
}

export const TREE_GEOMETRIES = {
  whiteSnag: whiteSnag(),
  brush: brush(4700, 5),
  bareBrush: brush(4800, 1),
  cherryBlossom: cherryBlossom(),
  cherryRound: cherryRound(),
  cypress: cypress(),
  swampWillow: swampWillow(),
  pine: pine(),
  spruce: spruce(),
  krummholz: krummholz(),
  broadleaf: broadleaf(),
  birch: birch(),
  poplar: poplar(),
  maple: maple(),
  bush: bush(),
  deadPine: deadPine(),
  acacia: acacia(),
  cactus: cactus(),
  smallCactus: smallCactus(),
  dryBush: dryBush(),
  oak: oak(),
  larch: larch(),
  silverBirch: silverBirch(),
  aspen: aspen(),
  baobab: baobab(),
  joshuaTree: joshuaTree(),
  ocotillo: ocotillo(),
  charredSnag: charredSnag(),
  treeFern: treeFern(),
  weepingWillow: weepingWillow(),
  mangrove: mangrove(),
  jungleGiant: jungleGiant(),
  jungleCanopy: jungleCanopy(),
  junglePalm: junglePalm(),
  bamboo: bamboo(),
  redwood: redwood(),
  sitkaSpruce: sitkaSpruce(),
  cedar: cedar(),
  hemlock: hemlock(),
  youngSitka: youngSitka(),
  alder: alder(),
  appleTree: appleTree(),
  monsoonTree: monsoonTree(),
  monsoonSal: monsoonSal(),
  monsoonFig: monsoonFig(),
  monsoonFlame: monsoonFlame(),
  monsoonMango: monsoonMango(),
  raspberryBush: raspberryBush(),
  blueberryBush: blueberryBush(),
  spinifex: spinifex(),
  termiteMound: termiteMound(),
  ghostGum: ghostGum(),
  jacaranda: jacaranda(),
  bristlecone: bristlecone(),
  pricklyPear: pricklyPear(),
  bloomCactus: bloomCactus(),
  cliffVines: cliffVines(),
  limberPine: limberPine(),
  juniper: juniper(),
  deadBristlecone: deadBristlecone(),
  burOak: burOak(),
  elm: elm(),
  cottonwood: cottonwood(),
  redCedar: redCedar(),
  sumac: sumac(),
  dogwood: dogwood(),
};
// (Some of the rainforest's trees mossy at the foot, some not.)
TREE_GEOMETRIES.sitkaMossy = mossyBase(TREE_GEOMETRIES.sitkaSpruce, 6.5, 3);
TREE_GEOMETRIES.cedarMossy = mossyBase(TREE_GEOMETRIES.cedar, 5.5, 7);
TREE_GEOMETRIES.hemlockMossy = mossyBase(TREE_GEOMETRIES.hemlock, 3.5, 11);

// How each species takes the seasons: [deciduous (leaves turn and fall),
// holds snow, flowers in spring].
// (A deciduous tree's crown shrinks away to nothing in winter, leaving bare boughs.)
const SEASONAL = {
  pine: [0, 1, 0], spruce: [0, 1, 0], deadPine: [0, 1, 0], krummholz: [0, 1, 0],
  broadleaf: [1, 1, 0], birch: [1, 1, 0], poplar: [1, 1, 0], maple: [1, 1, 0], bush: [1, 1, 1],
  cypress: [1, 1, 0], swampWillow: [1, 1, 0],
  acacia: [0, 0, 0], cactus: [0, 0, 0], smallCactus: [0, 0, 0], dryBush: [0, 0, 0],
  oak: [1, 1, 0], larch: [1, 1, 0], silverBirch: [1, 1, 0], aspen: [1, 1, 0], weepingWillow: [1, 1, 0],
  mangrove: [0, 1, 0], treeFern: [0, 1, 0], charredSnag: [0, 1, 0],
  baobab: [0, 0, 0], joshuaTree: [0, 0, 0], ocotillo: [0, 0, 0],
  jungleGiant: [0, 0, 0], jungleCanopy: [0, 0, 0], junglePalm: [0, 0, 0], bamboo: [0, 0, 0], // (evergreen, and never snowed on)
  appleTree: [1, 1, 1], raspberryBush: [1, 1, 1], blueberryBush: [1, 1, 1],
  // (Below nothing: the monsoon forest's, drying yellow through the dry months: see Seasons.seasonalTrees.)
  monsoonTree: [-1, 0, 0], monsoonSal: [-1, 0, 0], monsoonFig: [-0.6, 0, 0], monsoonFlame: [-1, 0, 0], monsoonMango: [-0.4, 0, 0], // (green the year round here: its seasons are the ground's, see Seasons)
  redwood: [0, 1, 0],
  sitkaSpruce: [0, 1, 0], cedar: [0, 1, 0], hemlock: [0, 1, 0], alder: [1, 1, 0], youngSitka: [0, 1, 0], sitkaMossy: [0, 1, 0], cedarMossy: [0, 1, 0], hemlockMossy: [0, 1, 0],
  spinifex: [0, 0, 0], termiteMound: [0, 0, 0], ghostGum: [0, 0, 0], jacaranda: [0, 0, 0], bristlecone: [0, 1, 0], pricklyPear: [0, 0, 0], bloomCactus: [0, 0, 0], cliffVines: [0, 0, 0], limberPine: [0, 1, 0], juniper: [0, 1, 0], deadBristlecone: [0, 1, 0],
  cherryBlossom: [1, 1, 1], // (its blossom thickest in spring; red-gold in autumn; bare in winter)
  cherryRound: [1, 1, 1],
  burOak: [1, 1, 0], elm: [1, 1, 0], cottonwood: [1, 1, 0], redCedar: [0, 1, 0], sumac: [1, 1, 0], dogwood: [1, 1, 1],
  brush: [1, 1, 0], bareBrush: [1, 1, 0], whiteSnag: [0, 1, 0],
};
// Each deciduous species' own autumn colour (linear RGB), so every tree of
// a kind turns the same: birches a vibrant yellow, maples scarlet, oaks russet...
export const FALL = {
  birch: [0.98, 0.78, 0.04], silverBirch: [0.95, 0.72, 0.06], aspen: [1.0, 0.62, 0.02], poplar: [0.86, 0.8, 0.12],
  alder: [0.62, 0.55, 0.12], maple: [0.82, 0.07, 0.03], broadleaf: [0.95, 0.4, 0.03], oak: [0.5, 0.2, 0.05], larch: [0.9, 0.55, 0.06],
  cypress: [0.62, 0.22, 0.06], swampWillow: [0.72, 0.68, 0.14], weepingWillow: [0.85, 0.78, 0.22],
  bush: [0.68, 0.08, 0.05], appleTree: [0.85, 0.5, 0.08], raspberryBush: [0.45, 0.05, 0.1], blueberryBush: [0.75, 0.06, 0.12],
  cherryBlossom: [0.85, 0.25, 0.08],
  cherryRound: [0.85, 0.25, 0.08],
  burOak: [0.42, 0.24, 0.07], elm: [0.88, 0.7, 0.1], cottonwood: [0.98, 0.82, 0.08], sumac: [0.9, 0.04, 0.02], dogwood: [0.42, 0.04, 0.1],
  brush: [0.92, 0.52, 0.04], bareBrush: [0.75, 0.3, 0.05],
};
function markSeasons(geometries) {
  for (const [type, full] of Object.entries(geometries)) for (const g of [full, full.userData.lean].filter(Boolean)) {
    const [deciduous, snowy, flowers] = SEASONAL[type] ?? [0, 0, 0];
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    // The crown of a deciduous tree is its leaves: they turn, and fall in
    // winter; a flowering bush's flowers are on its leaves too.
    const crown = g.attributes.aCrown;
    for (let k = 0; k < n; k++) {
      const leafy = crown ? crown.getX(k) : 1;
      if (leafy > 1.5) {
        a[k * 3 + 2] = 2; // (fruit: grows and ripens with the seasons)
        continue;
      }
      a[k * 3] = deciduous * leafy;
      a[k * 3 + 1] = snowy;
      a[k * 3 + 2] = flowers * leafy;
    }
    g.setAttribute('aSeason', new BufferAttribute(a, 3));
    const fall = FALL[type] ?? [0.85, 0.45, 0.06];
    const f = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) f.set(fall, k * 3);
    g.setAttribute('aFall', new BufferAttribute(f, 3));
  }
}
markSeasons(TREE_GEOMETRIES);

/**
 * The shape to draw a species with: without the boughs inside its crown
 * while they're hidden in the leaves (always, for an evergreen; for a
 * broad-leaved tree, until its crown falls in winter: `bare`).
 */
/**
 * The heaviest trees again, plainer, for those on the further chunks (see
 * TreeLayer): a weeping willow's curtain of streamers, some 13k triangles,
 * is a few pixels across out there.
 */
export const TREE_GEOMETRIES_FAR = { weepingWillow: weepingWillow(true), junglePalm: junglePalm(true), treeFern: treeFern(true), raspberryBush: raspberryBush(true), blueberryBush: blueberryBush(true) };
markSeasons(TREE_GEOMETRIES_FAR); // (turning, falling, fruiting with the seasons, as the full ones do)

export function treeGeometry(type, bare, far = false) {
  const g = (far && TREE_GEOMETRIES_FAR[type]) || TREE_GEOMETRIES[type];
  if (!g.userData.lean) return g;
  return bare && SEASONAL[type]?.[0] > 0 ? g : g.userData.lean;
}

/** Species that are stiff (cacti): they don't sway in the wind. */
export const STIFF = new Set(['cactus', 'smallCactus', 'joshuaTree', 'baobab', 'termiteMound', 'pricklyPear', 'bloomCactus', 'cliffVines']);

/** Species too small to bump into. */
export const NO_COLLIDE = new Set(['bush', 'dryBush', 'smallCactus', 'ocotillo', 'raspberryBush', 'blueberryBush', 'spinifex', 'pricklyPear', 'cliffVines', 'sumac', 'dogwood', 'brush', 'bareBrush']);

const crown = (type) => onMesh(TREE_GEOMETRIES[type].userData.crown);

export const LEAF_GEOMETRIES = {
  cypress: leaves(40, [0.3, 0.5], [0x4a6a34, 0x5f8040, 0x7f9c52, 0x6a8a44], crown('cypress'), 23),
  swampWillow: leaves(50, [0.3, 0.55], [0x6f9a3e, 0x8fb455, 0x9dbd5a, 0x7aa344], crown('swampWillow'), 24),
  pine: leaves(40, [0.35, 0.6], [0x3f8a4a, 0x4f9c57, 0x5fae62, 0x376f3f], crown('pine'), 11),
  spruce: leaves(40, [0.3, 0.5], [0x2c5e44, 0x3a7050, 0x478260], crown('spruce'), 14),
  sitkaSpruce: leaves(90, [0.4, 0.75], [0x24503e, 0x316250, 0x3e7460], crown('sitkaSpruce'), 44),
  youngSitka: leaves(40, [0.25, 0.45], [0x24503e, 0x316250, 0x3e7460], crown('youngSitka'), 48),
  hemlock: leaves(80, [0.3, 0.55], [0x2c5a36, 0x3a6c42, 0x4a7e50], crown('hemlock'), 46),
  alder: leaves(60, [0.35, 0.65], [0x6a9a46, 0x7eae52, 0x92c060, 0x5c8a3e], crown('alder'), 47),
  cedar: leaves(110, [0.4, 0.8], [0x32602c, 0x40723a, 0x548a46, 0x2a5226], crown('cedar'), 45),
  krummholz: leaves(16, [0.2, 0.35], [0x2c5e44, 0x3a7050, 0x478260], crown('krummholz'), 15),
  broadleaf: leaves(55, [0.45, 0.8], [0x6aac4a, 0x7fbe55, 0x93cc62, 0x5a9a42, 0xa6d26c], crown('broadleaf'), 12),
  birch: leaves(40, [0.3, 0.55], [0x9cc85a, 0xb6d86c, 0x86b84c, 0xcbe07a], crown('birch'), 15),
  poplar: leaves(40, [0.35, 0.6], [0x5a9a42, 0x6fae4c, 0x84c05a], crown('poplar'), 16),
  maple: leaves(55, [0.45, 0.8], [0xe07a2c, 0xf2a33c, 0xc9502a, 0xf5c04a, 0xb33a22], crown('maple'), 17),
  bush: leaves(16, [0.25, 0.45], [0x78b556, 0x8fc663, 0x9fd06d], crown('bush'), 13),
  monsoonTree: leaves(70, [0.4, 0.7], [0x2f6a26, 0x3f7a2c, 0x5f9a3c, 0x4a8a34], crown('monsoonTree'), 36),
  monsoonSal: leaves(60, [0.35, 0.6], [0x3a6a2a, 0x4f7f34, 0x6a9a44], crown('monsoonSal'), 37),
  monsoonFig: leaves(80, [0.35, 0.6], [0x2a5a22, 0x3a6a2a, 0x4f8a34], crown('monsoonFig'), 39),
  monsoonFlame: leaves(40, [0.35, 0.6], [0x4a7a2e, 0x6a9a3e, 0xe0461c, 0xf2802a], crown('monsoonFlame'), 41),
  monsoonMango: leaves(70, [0.35, 0.6], [0x1f4a1e, 0x2f5a26, 0x3a6a2a], crown('monsoonMango'), 43),
  appleTree: leaves(40, [0.35, 0.6], [0x5a9a42, 0x6fae4c, 0x84c05a, 0x4c8a38], crown('appleTree'), 34),
  raspberryBush: leaves(16, [0.22, 0.4], [0x5f9a44, 0x74ae50, 0x86bc5c], crown('raspberryBush'), 35),
  blueberryBush: leaves(12, [0.2, 0.35], [0x4a7a40, 0x5f8c48, 0x6e9a52], crown('blueberryBush'), 36),
  acacia: leaves(55, [0.4, 0.7], [0x7f9a3c, 0x93aa48, 0xa7b858, 0x6f8a34], crown('acacia'), 18),
  dryBush: leaves(14, [0.25, 0.4], [0xa89d55, 0xbfae62, 0x9a9048], crown('dryBush'), 19),
  oak: leaves(60, [0.45, 0.8], [0x416e31, 0x55853c, 0x679747, 0x4a7a36], crown('oak'), 25),
  larch: leaves(36, [0.3, 0.5], [0x6aa447, 0x80b855, 0x94c862], crown('larch'), 26),
  silverBirch: leaves(44, [0.3, 0.5], [0x8fbf52, 0xa9d063, 0x7aaa46, 0xbfdc72], crown('silverBirch'), 27),
  aspen: leaves(36, [0.3, 0.5], [0x8cc052, 0xa6d064, 0x78ad48], crown('aspen'), 28),
  baobab: leaves(24, [0.35, 0.6], [0x6f8c3a, 0x86a048, 0x9bb458], crown('baobab'), 29),
  weepingWillow: leaves(1, [0.01, 0.01], [0x9ab856], crown('weepingWillow'), 30), // (its streamers are its leaves: nothing more to set on them)
  mangrove: leaves(50, [0.35, 0.6], [0x3a6a33, 0x4d7d3e, 0x5f8f48], crown('mangrove'), 31),
  jungleGiant: leaves(70, [0.6, 1.0], [0x2f6b2a, 0x3f7d33, 0x4f8f3c, 0x5a9a3a], crown('jungleGiant'), 32),
  jungleCanopy: leaves(60, [0.5, 0.9], [0x2a5e27, 0x3a7431, 0x4a863a, 0x55923c], crown('jungleCanopy'), 33),
  cherryBlossom: leaves(70, [0.35, 0.65], [0xf4b8cc, 0xf8d0e0, 0xe89ab4, 0xfce4ec, 0xd884a4], crown('cherryBlossom'), 37),
  cherryRound: leaves(70, [0.35, 0.65], [0xf4b8cc, 0xf8d0e0, 0xe89ab4, 0xfce4ec, 0xd884a4], crown('cherryRound'), 38),
  jacaranda: leaves(70, [0.35, 0.65], [0x8a6ad8, 0xa890e8, 0x7458c0, 0xc0aaf0, 0x9a7ae0], crown('jacaranda'), 44),
  ghostGum: leaves(24, [0.3, 0.5], [0x6a7a48, 0x82925a, 0x5a6a3e], crown('ghostGum'), 45),
  bristlecone: leaves(18, [0.25, 0.4], [0x2a4a30, 0x3a5a3a, 0x446a44], crown('bristlecone'), 46),
  burOak: leaves(95, [0.45, 0.8], [0x3e6a2e, 0x52803a, 0x64924a, 0x47742f, 0x739e52], crown('burOak'), 50),
  elm: leaves(85, [0.4, 0.75], [0x4a7a34, 0x5c8e40, 0x70a24e, 0x426e2e], crown('elm'), 51),
  cottonwood: leaves(95, [0.45, 0.8], [0x5a8a3a, 0x6f9e46, 0x86b456, 0x4f7e34, 0x98c066], crown('cottonwood'), 52),
  redCedar: leaves(40, [0.25, 0.45], [0x22402c, 0x2e4e38, 0x3a5c44, 0x445e3c], crown('redCedar'), 53),
  sumac: leaves(26, [0.25, 0.45], [0x4a7a32, 0x5c8e3e, 0x6ea04a], crown('sumac'), 54),
  dogwood: leaves(20, [0.22, 0.4], [0x4a7a3c, 0x5c8c48, 0x6e9e54], crown('dogwood'), 55),
};
LEAF_GEOMETRIES.sitkaMossy = LEAF_GEOMETRIES.sitkaSpruce;
LEAF_GEOMETRIES.cedarMossy = LEAF_GEOMETRIES.cedar;
LEAF_GEOMETRIES.hemlockMossy = LEAF_GEOMETRIES.hemlock;
// (The rainforest's: their leaves flutter with the foliage they're set on, the tree itself stiff; see rainforestSway.)
for (const type of ['sitkaSpruce', 'cedar', 'hemlock', 'alder', 'youngSitka']) {
  const g = LEAF_GEOMETRIES[type];
  if (g) g.setAttribute('aDangle', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(FLUTTER), 1));
}
markSeasons(LEAF_GEOMETRIES);
