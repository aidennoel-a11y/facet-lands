import { Box3, BufferAttribute, Color, Frustum, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, PerspectiveCamera, LinearFilter, LinearMipmapLinearFilter, OrthographicCamera, Scene, ShaderMaterial, WebGLRenderTarget, DynamicDrawUsage, Group, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Vector3, MeshDepthMaterial, RGBADepthPacking } from 'three';
import { FADE_SECONDS } from '../../render/chunkFade.js';
import { seasonalTrees } from '../../render/Seasons.js';
import { simplify } from '../../render/simplify.js';
import { FALL, TREE_GEOMETRIES, TREE_GEOMETRIES_FAR } from '../trees.js';
import { plainTree } from '../plainTrees.js';
import { packFarTrees, placeTrees } from '../treePlacement.js';
import { SMALL_PLANTS } from './TreeLayer.js';

const CONES = new Set(['pine', 'spruce', 'larch', 'redwood', 'redCedar', 'sitkaSpruce', 'cedar', 'hemlock', 'youngSitka', 'sitkaMossy', 'cedarMossy', 'hemlockMossy']);
// (Drawn as their real model however far off: the redwoods, giants seen from far away, and few.)
const FULL = new Set(['redwood']);
// (Fronds and curtains of leaves too thin to be simplified: these keep shapes made by hand.)
const BY_HAND = new Set(['junglePalm', 'treeFern', 'weepingWillow']);
// The middle distance's trees: their real models, simplified to so many
// triangles (see simplify): just past the full trees ('mid'), and further on, where they're wanted so far ('far': see config's farTreeDetailLod).
const TRIANGLES = { mid: 120, far: 54 };
// (A blossoming cherry is dozens of little clouds of blossom: more of them kept near by, and one crown further off.)
const MORE = { cherryBlossom: { mid: 280, far: 0 } };
// (How far the stand-ins' foliage is lit as though it faced the sky: see farGeometry.)
const FOLIAGE_UP = 0.5;
const SPIKES = new Set(['deadPine', 'cactus', 'charredSnag', 'bamboo', 'bloomCactus', 'termiteMound']); // (bamboo: a single cane)
const CLUMPS = new Set();
// Crowns held high on a bare trunk (and its bark colour).
const UMBRELLAS = { jungleGiant: 0x857560, jungleCanopy: 0x6e604c, junglePalm: 0x7d6a52, treeFern: 0x44342a };
const BARK = { ...UMBRELLAS, ghostGum: 0xe0d8cc, bristlecone: 0xc8bca8, birch: 0xd9d6cc, silverBirch: 0xe0ddd2, aspen: 0xcfd0c4, baobab: 0x8a7a66, acacia: 0x6a5240 };

/**
 * A tree of the middle distance: its real model (as it's drawn close by),
 * its edges folded up till only so many triangles are left (see simplify),
 * so its clumps, its lean and its outline are its own, and coming nearer
 * nothing about it changes. `tier`: 'mid' or 'far' (see TRIANGLES), or just how many.
 */
function simplified(type, tier) {
  const target = tier > 0 ? tier : MORE[type]?.[tier] ?? TRIANGLES[tier];
  // (The palms and tree ferns: as they're drawn a little way off, just past the full ones.)
  if (tier === 'mid' && type !== 'weepingWillow' && BY_HAND.has(type)) {
    const { position, color, aSeason } = TREE_GEOMETRIES_FAR[type].attributes;
    return finish(type, position.array, color.array, aSeason.array, new Array(position.count).fill(1));
  }
  if (BY_HAND.has(type) || !target) return null;
  const real = TREE_GEOMETRIES[type].userData.lean ?? TREE_GEOMETRIES[type];
  const { positions, colors, seasons, wood } = simplify(real, target);
  // Its boughs are the first to go, and where they carried the crown it's left in the air:
  // the trunk goes on up into it, slimmer, along where they stood.
  let top = -Infinity, low = Infinity;
  for (let k = 0; k < wood.length; k++) {
    const y = positions[k * 3 + 1];
    if (wood[k]) top = Math.max(top, y);
    else low = Math.min(low, y);
  }
  // (Or, every bit of its wood gone, a slim one from the ground.)
  const bare = top === -Infinity && low > 0.8;
  if (low < Infinity && (bare || (top > 0 && low > top - 0.3))) {
    const mid = (test) => {
      const at = [0, 0, 0];
      let n = 0;
      for (let k = 0; k < wood.length; k++) if (test(k, positions[k * 3 + 1])) n++, (at[0] += positions[k * 3]), (at[1] += positions[k * 3 + 1]), (at[2] += positions[k * 3 + 2]);
      return at.map((v) => v / Math.max(1, n));
    };
    const crown = mid((k) => !wood[k]), foot = bare ? [0, 0, 0] : mid((k, y) => wood[k] && y > top - 0.4);
    let wide = 0, bark = bare ? new Color(BARK[type] ?? 0x5e4a38).toArray() : null;
    for (let k = 0; k < wood.length; k++) if (wood[k]) {
      bark ??= [colors[k * 3], colors[k * 3 + 1], colors[k * 3 + 2]];
      if (positions[k * 3 + 1] > top - 0.4) wide = Math.max(wide, Math.hypot(positions[k * 3] - foot[0], positions[k * 3 + 2] - foot[2]));
    }
    if (bare) (top = 0), (wide = low * 0.05);
    const r = Math.max(0.09, wide * 0.8);
    const ring = (c, q, y) => [0, 1, 2].map((k) => [c[0] + Math.cos((k / 3) * Math.PI * 2) * q, y, c[2] + Math.sin((k / 3) * Math.PI * 2) * q]);
    const a = ring(foot, r, top - Math.min(0.5, top * 0.1)), b = ring(crown, r * 0.6, Math.max(crown[1], low + 0.3));
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3;
      for (const p of [a[k], b[m], a[m], a[k], b[k], b[m]]) positions.push(...p), colors.push(...bark), seasons.push(0, seasons[1], 0), wood.push(1);
    }
  }
  return finish(type, positions, colors, seasons, new Array(wood.length).fill(1)); // (lit just as the real one is)
}

/**
 * A few-triangle stand-in for each kind of tree, fitted to its real
 * model, in its crown's colours. In the middle distance (`tier` 'mid' or
 * 'far') most are their real model, simplified (see simplified); for the
 * few that can't be, the shapes here keep each tree's character: a conifer two tiers of boughs on a
 * trunk, a broad-leaved tree a lumpy round crown on its trunk (white for
 * the birches), shaded darker underneath; the jungle's giants, palms and
 * tree ferns a flat crown up on a trunk. Further off, the simplest shapes:
 * conifers a cone, dead trees and cacti a spike, bamboo a tall clump,
 * everything else a diamond.
 */
export function farGeometry(type, tier) {
  const detailed = tier === 'mid' || tier === 'far';
  let real = TREE_GEOMETRIES[type];
  if (FULL.has(type)) {
    // (Without the triangles too fine to see from there; past 640 m, and past a kilometre, plainer again.)
    real = tier === 'full' ? plainTree(type, false) ?? real : simplified(type, tier === 'fullMid' ? 130 : 70);
    const g = new InstancedBufferGeometry();
    for (const k of ['position', 'normal', 'color', 'aSeason', 'aFall']) g.setAttribute(k, real.attributes[k].clone());
    g.setAttribute('aWood', new BufferAttribute(new Float32Array(real.attributes.position.count).fill(1), 1)); // (lit just as near)
    return g;
  }
  const own = detailed && simplified(type, tier);
  if (own) return own;
  const crown = real.userData.crown ?? real;
  crown.computeBoundingBox();
  const box = crown.boundingBox;
  // Average colour of the crown (or the whole tree).
  const colours = crown.attributes.color;
  const avg = new Color(0, 0, 0);
  for (let k = 0; k < colours.count; k++) avg.r += colours.getX(k), avg.g += colours.getY(k), avg.b += colours.getZ(k);
  avg.multiplyScalar(1 / Math.max(1, colours.count));
  const season = real.attributes.aSeason;
  const most = (get) => (season ? Math.max(...Array.from({ length: season.count }, (_, k) => get(k))) : 0);
  const deciduous = most((k) => season.getX(k));
  const snowy = season ? season.getY(0) : 0;
  const flowers = Math.min(1, most((k) => season.getZ(k))); // (not the fruit)
  const leafy = [deciduous, snowy, flowers], woody = [0, snowy, 0];

  const centre = box.getCenter(new Vector3());
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const r = (half.x + half.z) / 2;
  const y0 = box.min.y, h = box.max.y - box.min.y;
  const positions = [], cols = [], seasons = [], wood = [];
  const shade = (k) => avg.clone().multiplyScalar(k);
  const bark = new Color(BARK[type] ?? 0x5e4a38);
  const ring = (y, radius, sides, turn = 0, lumpy = 0) =>
    Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + turn;
      const q = radius * (1 + lumpy * (Math.sin(k * 12.9898 + y * 78.233 + type.length * 3.1) * 0.5));
      return [centre.x + Math.cos(a) * q, y, centre.z + Math.sin(a) * q];
    });
  const tri = (a, b, c, ca = avg, cb = ca, cc = ca, sea = leafy) => {
    positions.push(...a, ...b, ...c);
    for (const col of [ca, cb, cc]) cols.push(col.r, col.g, col.b);
    for (let k = 0; k < 3; k++) seasons.push(...sea), wood.push(sea === woody ? 1 : 0);
  };
  // A slim three-sided trunk from the ground up to `top` under the crown.
  const trunk = (top, tw) => {
    const foot = Array.from({ length: 3 }, (_, k) => [Math.cos((k / 3) * Math.PI * 2) * tw * 1.4, 0, Math.sin((k / 3) * Math.PI * 2) * tw * 1.4]);
    const head = Array.from({ length: 3 }, (_, k) => [centre.x + Math.cos((k / 3) * Math.PI * 2) * tw, top, centre.z + Math.sin((k / 3) * Math.PI * 2) * tw]);
    for (let k = 0; k < 3; k++) {
      const m = (k + 1) % 3;
      tri(foot[k], head[m], foot[m], bark, bark, bark, woody);
      tri(foot[k], head[k], head[m], bark, bark, bark, woody);
    }
  };
  if (UMBRELLAS[type]) {
    // The crown's bulk (not the vines or fronds trailing below it): from
    // under its middle, to its top.
    const ys = Array.from({ length: crown.attributes.position.count }, (_, k) => crown.attributes.position.getY(k)).sort((a, b) => a - b);
    const mid = ys[Math.floor(ys.length * 0.6)];
    const low = Math.max(box.min.y, mid - (box.max.y - mid) * 1.1);
    const dark = shade(0.72), light = shade(1.15), deep = shade(0.58);
    if (type === 'junglePalm' || type === 'treeFern') {
      // Palms and tree ferns: a star of fronds arching out and drooping
      // from the crown, each a long narrow blade creased down its middle.
      const fronds = detailed ? 7 : 5;
      const crownY = box.max.y - (box.max.y - low) * 0.25;
      const hub = [centre.x, crownY, centre.z];
      for (let k = 0; k < fronds; k++) {
        const a = (k / fronds) * Math.PI * 2 + type.length;
        const ca = Math.cos(a), sa = Math.sin(a);
        const reach = r * (0.9 + 0.15 * Math.sin(k * 2.3));
        const tip = [centre.x + ca * reach, crownY - (crownY - low) * 0.9, centre.z + sa * reach];
        const w = reach * 0.22;
        const midR = reach * 0.55, midY = crownY + (box.max.y - crownY) * 0.6;
        const left = [centre.x + ca * midR - sa * w, midY, centre.z + sa * midR + ca * w];
        const right = [centre.x + ca * midR + sa * w, midY, centre.z + sa * midR - ca * w];
        tri(hub, left, tip, light, avg, dark);
        tri(hub, tip, right, light, dark, avg);
        tri(hub, tip, left, dark, deep, dark); // (and seen from below)
        tri(hub, right, tip, dark, dark, deep);
      }
      trunk(crownY, Math.max(0.2, r * 0.06));
    } else {
      // Jungle giants and the canopy trees: a broad, flattened, lumpy crown
      // (clumps of foliage, dark underneath) high on a bare trunk, with a
      // smaller clump off to one side up close, so it's never a neat shape.
      const sides = detailed ? 8 : 6;
      const lobe = (cx, cz, yb, yt, rad, turn, lump) => {
        const lo = Array.from({ length: sides }, (_, k) => {
          const a = (k / sides) * Math.PI * 2 + turn, q = rad * (1 + lump * Math.sin(k * 12.9898 + type.length * 3.1));
          return [cx + Math.cos(a) * q, yb + (yt - yb) * 0.3, cz + Math.sin(a) * q];
        });
        const hi = Array.from({ length: sides }, (_, k) => {
          const a = ((k + 0.5) / sides) * Math.PI * 2 + turn, q = rad * 0.72 * (1 + lump * Math.sin(k * 7.13 + type.length));
          return [cx + Math.cos(a) * q, yb + (yt - yb) * (0.72 + 0.12 * Math.sin(k * 3.7)), cz + Math.sin(a) * q];
        });
        const top = [cx, yt, cz], under = [cx, yb, cz];
        for (let k = 0; k < sides; k++) {
          const m = (k + 1) % sides;
          const p = (k + sides - 1) % sides;
          // (Wound as the other crowns here are, facing out.)
          tri(lo[k], lo[m], under, dark, dark, deep);
          tri(lo[m], lo[k], hi[k], avg, avg, light);
          tri(hi[p], hi[k], lo[k], light, light, avg);
          tri(hi[p], top, hi[k], light, light, light);
        }
      };
      const yb = low + (box.max.y - low) * 0.1;
      lobe(centre.x, centre.z, yb, box.max.y, r * 0.95, Math.PI / 6, 0.22);
      if (detailed) {
        const a = type.length * 1.7;
        lobe(centre.x + Math.cos(a) * r * 0.55, centre.z + Math.sin(a) * r * 0.55, yb - (box.max.y - yb) * 0.25, yb + (box.max.y - yb) * 0.55, r * 0.5, 0, 0.3);
      }
      trunk(yb + (box.max.y - yb) * 0.2, Math.max(0.25, r * 0.07));
    }
  } else if (type === 'oak' || type === 'weepingWillow') {
    // A lumpy ball of foliage: two rings of `sides` round its middle, dark
    // under, bright on top (for the clumps of an oak's crown).
    const sides = detailed ? 7 : 5;
    const under = shade(0.66), low = shade(0.88), high = shade(1.06), crest = shade(1.2);
    const ball = (cx, cy, cz, rad, ry, turn) => {
      const ringAt = (y, q, t) => Array.from({ length: sides }, (_, k) => {
        const a = (k / sides) * Math.PI * 2 + t, l = q * (1 + 0.16 * Math.sin(k * 12.9898 + cx * 3.1 + cz * 1.7));
        return [cx + Math.cos(a) * l, y, cz + Math.sin(a) * l];
      });
      const lo = ringAt(cy - ry * 0.35, rad * 0.95, turn), hi = ringAt(cy + ry * 0.4, rad * 0.8, turn + Math.PI / sides);
      const top = [cx, cy + ry, cz], bottom = [cx, cy - ry * 0.85, cz];
      for (let k = 0; k < sides; k++) {
        const m = (k + 1) % sides;
        tri(lo[k], lo[m], bottom, low, low, under);
        tri(lo[m], lo[k], hi[k], low, low, high);
        tri(hi[k], hi[m], lo[m], high, high, low);
        tri(hi[m], hi[k], top, high, high, crest);
      }
    };
    if (type === 'oak') {
      // An old oak: a broad, low, irregular crown of several great clumps,
      // wider than it's tall, on a thick short trunk.
      const cy = y0 + h * 0.62, ry = h * 0.3;
      ball(centre.x, cy + ry * 0.25, centre.z, r * 0.62, ry, 0);
      for (let k = 0; k < (detailed ? 4 : 3); k++) {
        const a = (k / (detailed ? 4 : 3)) * Math.PI * 2 + 0.6, d = r * 0.48;
        ball(centre.x + Math.cos(a) * d, cy - ry * (0.15 + 0.12 * (k % 2)), centre.z + Math.sin(a) * d, r * 0.5, ry * 0.78, a);
      }
      trunk(y0 + h * 0.45, Math.max(0.3, r * 0.12));
    } else {
      // A weeping willow: a rounded head, and from it a curtain of hanging
      // strands sweeping out and down nearly to the ground, its hem ragged.
      const n = detailed ? 10 : 7, headY = y0 + h * 0.78;
      ball(centre.x, headY, centre.z, r * 0.62, h * 0.22, 0);
      const shoulder = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2;
        return [centre.x + Math.cos(a) * r * 0.7, headY + h * 0.02, centre.z + Math.sin(a) * r * 0.7];
      });
      const hem = Array.from({ length: n }, (_, k) => {
        const a = ((k + 0.5) / n) * Math.PI * 2, drop = 0.08 + 0.26 * (0.5 + 0.5 * Math.sin(k * 2.7));
        return [centre.x + Math.cos(a) * r * 1.02, y0 + h * drop, centre.z + Math.sin(a) * r * 1.02];
      });
      const inside = shade(0.55);
      for (let k = 0; k < n; k++) {
        const m = (k + 1) % n;
        // (Each strand-hang a long drooping panel, seen from outside and in.)
        // (No two hangs quite the same green: strands, not a smooth dome.)
        const green = 0.8 + 0.34 * Math.abs(Math.sin(k * 4.7 + 1)), curtain = shade(green), hemC = shade(green * 0.74);
        tri(shoulder[m], shoulder[k], hem[k], curtain, curtain, hemC);
        tri(shoulder[k], shoulder[m], hem[k], inside, inside, inside);
        const nextHem = hem[m];
        tri(shoulder[m], hem[k], nextHem, curtain, hemC, hemC);
        tri(hem[k], shoulder[m], nextHem, inside, inside, inside);
      }
      trunk(headY, Math.max(0.25, r * 0.08));
    }
  } else if (CLUMPS.has(type) || SPIKES.has(type) || (CONES.has(type) && !detailed)) {
    const spike = SPIKES.has(type), clump = CLUMPS.has(type);
    const sides = spike ? 3 : 5;
    const base = ring(spike || clump ? 0 : y0, spike ? Math.min(r, 0.45) : r * (clump ? 0.7 : 0.95), sides);
    const top = [centre.x, box.max.y, centre.z];
    for (let k = 0; k < sides; k++) tri(base[(k + 1) % sides], base[k], top);
  } else if (CONES.has(type)) {
    // Two tiers of boughs, darker at their skirts, on a short trunk.
    const dark = shade(0.78), light = shade(1.15);
    const tier = (yb, yt, rad, turn) => {
      const base = ring(yb, rad, 6, turn);
      const top = [centre.x, yt, centre.z];
      for (let k = 0; k < 6; k++) tri(base[(k + 1) % 6], base[k], top, dark, dark, light);
    };
    tier(y0, y0 + h * 0.7, r * 0.95, 0);
    tier(y0 + h * 0.42, box.max.y, r * 0.62, Math.PI / 6);
    trunk(y0 + h * 0.1, Math.max(0.2, r * 0.09));
  } else if (detailed) {
    // A lumpy, rounded crown, dark underneath and bright on top, on its trunk.
    const lo = ring(y0 + h * 0.3, r * 0.88, 6, 0, 0.25), hi = ring(y0 + h * 0.66, r * 0.9, 6, Math.PI / 6, 0.25);
    const top = [centre.x, box.max.y, centre.z], bottom = [centre.x, y0, centre.z];
    const under = shade(0.7), low = shade(0.9), high = shade(1.05), crest = shade(1.18);
    for (let k = 0; k < 6; k++) {
      const m = (k + 1) % 6;
      tri(lo[k], lo[m], bottom, low, low, under);
      tri(lo[m], lo[k], hi[k], low, low, high);
      tri(hi[k], hi[m], lo[m], high, high, low);
      tri(hi[m], hi[k], top, high, high, crest);
    }
    trunk(y0 + h * 0.35, Math.max(0.18, r * 0.08));
  } else {
    const mid = ring(centre.y, r, 4, Math.PI / 4);
    const top = [centre.x, box.max.y, centre.z], bottom = [centre.x, box.min.y, centre.z];
    for (let k = 0; k < 4; k++) {
      tri(mid[(k + 1) % 4], mid[k], top);
      tri(mid[k], mid[(k + 1) % 4], bottom);
    }
  }
  return finish(type, positions, cols, seasons, wood);
}

/** A stand-in's shape, from its corners. */
function finish(type, positions, cols, seasons, wood) {
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.computeVertexNormals();
  // (Which of it is wood: the foliage is lit as though it faced the sky, see createFarTreeLayer.)
  g.setAttribute('aWood', new BufferAttribute(new Float32Array(wood), 1));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cols), 3));
  g.setAttribute('aSeason', new BufferAttribute(new Float32Array(seasons), 3));
  // (Its species' own autumn colour: see FALL.)
  const fall = FALL[type] ?? [0.85, 0.45, 0.06], falls = new Float32Array(seasons.length);
  for (let k = 0; k < falls.length; k += 3) falls.set(fall, k);
  g.setAttribute('aFall', new BufferAttribute(falls, 3));
  return g;
}

/**
 * The furthest trees of all (past 640 m): each just a picture of
 * the tree, a flat card turned to face you (two triangles), drawn once from
 * the tree's real model, head on, into a sheet of them (see buildImpostors).
 * At that distance a tree's a handful of pixels, and a picture of it looks
 * more like it than a few-sided solid. The sheet's top half holds the
 * trees' colours; its bottom half, for each pixel, what it is (leaves or
 * not, snow-catching or not, and which way it faces): so the cards still
 * turn with the seasons like the rest.
 */
const CELL = 128; // (pixels a side of each picture)
const COLS = 8;
const impostors = { target: null, cells: new Map(), rows: 1 };

function impostorTypes() {
  return Object.keys(TREE_GEOMETRIES).filter((t) => !SMALL_PLANTS.has(t));
}

/** Each kind of tree's size, for its card: half its width (from the trunk out), and its height. */
function treeBox(type) {
  const g = TREE_GEOMETRIES[type];
  g.computeBoundingBox();
  const b = g.boundingBox;
  const half = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.z), Math.abs(b.max.z)) * 1.04;
  return { half, top: b.max.y * 1.03 };
}

/** Draws every kind of tree into the sheet of pictures (once, at the start). */
export function buildImpostors(renderer) {
  if (impostors.target) return impostors.target.texture;
  const types = impostorTypes();
  const rows = Math.ceil(types.length / COLS);
  const target = new WebGLRenderTarget(COLS * CELL, rows * CELL * 2, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true });
  const vertex = /* glsl */ `
    attribute vec3 aSeason;
    varying vec3 vCol;
    varying vec3 vSea;
    varying vec3 vNorm;
    void main() {
      vCol = color;
      vSea = aSeason;
      vNorm = normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`;
  const colour = new ShaderMaterial({
    vertexColors: true,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying vec3 vSea;
      varying vec3 vNorm;
      void main() {
        if (vSea.z > 1.5) discard; // (no fruit)
        gl_FragColor = vec4(vCol, 1.0); // (no light on it: that falls as the card's drawn, by the way each spot faces)
      }`,
  });
  const kind = new ShaderMaterial({
    vertexColors: true,
    vertexShader: vertex,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying vec3 vSea;
      varying vec3 vNorm;
      void main() {
        if (vSea.z > 1.5) discard;
        vec2 faces = normalize(vNorm).yx * 0.5 + 0.5; // (up, and across; it always faces out of the picture, so that says the rest)
        gl_FragColor = vec4(clamp(vSea.x, 0.0, 1.0), clamp(vSea.y, 0.0, 1.0), faces);
      }`,
  });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, 0, 0.1, 400);
  camera.position.set(0, 0, 200);
  camera.lookAt(0, 0, 0);
  const before = { target: renderer.getRenderTarget(), colour: renderer.getClearColor(new Color()), alpha: renderer.getClearAlpha(), autoClear: renderer.autoClear, scissor: renderer.getScissorTest() };
  renderer.setRenderTarget(target);
  renderer.autoClear = false;
  renderer.setScissorTest(true);
  types.forEach((type, k) => {
    const geometry = TREE_GEOMETRIES[type];
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    // (Each picture with a margin of empty space above and to the sides, so
    // far off, blurred, it never picks up the edge of the next one on the
    // sheet: no stray streaks over the trees. The card is made as much bigger.)
    const box = treeBox(type), half = box.half * 1.12, top = box.top * 1.1;
    Object.assign(camera, { left: -half, right: half, top, bottom: 0 });
    camera.position.y = 0;
    camera.updateProjectionMatrix();
    const col = k % COLS, row = Math.floor(k / COLS);
    impostors.cells.set(type, { col, row, half, top });
    const mesh = new Mesh(geometry, colour);
    scene.add(mesh);
    for (const [material, y0, avg] of [[colour, (rows + row) * CELL, true], [kind, row * CELL, false]]) {
      mesh.material = material;
      // (Cleared to the tree's own colour, see-through: so its edges, blurred into the background far off, don't darken.)
      // (And in the lower sheet, as leaves of its kind facing you and a little up, so its edges don't darken there either.)
      const sea = geometry.attributes.aSeason;
      let turns = 0;
      for (let k = 0; sea && k < sea.count; k++) turns = Math.max(turns, sea.getX(k));
      renderer.setClearColor(avg ? crownColour(type) : new Color().setRGB(Math.min(1, turns), sea ? Math.min(1, Math.max(0, sea.getY(0))) : 0, 0.68), avg ? 0 : 0.5);
      renderer.setViewport(col * CELL, y0, CELL, CELL);
      renderer.setScissor(col * CELL, y0, CELL, CELL);
      renderer.clear();
      renderer.render(scene, camera);
    }
    scene.remove(mesh);
  });
  renderer.setScissorTest(before.scissor);
  renderer.autoClear = before.autoClear;
  renderer.setClearColor(before.colour, before.alpha);
  renderer.setRenderTarget(before.target);
  colour.dispose();
  kind.dispose();
  impostors.target = target;
  impostors.rows = rows;
  return target.texture;
}

function crownColour(type) {
  const real = TREE_GEOMETRIES[type], crown = real.userData.crown ?? real, c = crown.attributes.color, avg = new Color(0, 0, 0);
  for (let k = 0; k < c.count; k++) avg.r += c.getX(k), avg.g += c.getY(k), avg.b += c.getZ(k);
  return avg.multiplyScalar(1 / Math.max(1, c.count));
}

/** A tree's card: two triangles, as wide and tall as the tree, mapped to its picture. */
/**
 * One card shape for every kind (a unit quad: x -1..1 across, y 0..1 up):
 * all the cards of a square of land, whatever their kind, are one draw;
 * each card carries its own kind's place on the sheet and its size
 * (aCard: column, row, half-width, height) and its autumn colour (aFall).
 */
function cardQuad() {
  // (Not quite to the edges of its picture: those are empty, and far off, blurred, they pick up the foot of
  // the tree above it on the sheet: little dark dashes hanging in the sky over every distant wood.)
  const X = 0.95, Y = 0.94;
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-X, 0, 0, X, 0, 0, X, Y, 0, -X, Y, 0]), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0.5 - X / 2, 0, 0.5 + X / 2, 0, 0.5 + X / 2, Y, 0.5 - X / 2, Y]), 2));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(12).fill(0), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aSeason', new BufferAttribute(new Float32Array(12), 3));
  return g;
}

/**
 * Far trees coming and going (a chunk's changing its detail, its trees
 * handed between the full ones and these, or these and their cards) fade
 * in and out over half a second, dithered like the land's own changes (see
 * chunkFade), rather than popping. `aFade`: when the instance's fade began
 * (seconds, on `fadeNow`'s clock), negative if it's fading out.
 */
const fadeNow = { value: 0 };
const clockStart = performance.now();
function fadingInstances(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.uFadeNow = fadeNow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aFade;\nuniform float uFadeNow;\nvarying float vFade;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float v = clamp((uFadeNow - abs(aFade)) / ${FADE_SECONDS.toFixed(3)}, 0.0, 1.0);
          vFade = aFade >= 0.0 ? v : 2.0 + v; // (in: shown on pixels below v; out: on those above)
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        {
          float fadeAt = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (vFade < 1.5 ? fadeAt >= vFade : fadeAt < vFade - 2.0) discard;
        }`,
      );
  };
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|fading`;
}

/**
 * Trees out to the edge of the view, beyond the full-detail ones: a
 * handful of triangles each (see farGeometry), standing exactly where the
 * real trees do (see placeTrees), so as you come closer they simply gain
 * their detail. All the far trees of a kind in view are one draw (see cull).
 * They turn with the seasons like the near trees, and cast no shadows
 * (they're beyond the shadows' reach anyway), but for the redwoods.
 */
export function createFarTreeLayer(config) {
  const group = new Group();
  group.name = 'far trees';
  // (Faceted by its own normals, one to each face (see farGeometry), turned with the tree.)
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSpot;\nattribute vec4 aShape;\nattribute float aWood;\nvarying float vShade;')
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        {
          float c = cos(aShape.y), s = sin(aShape.y);
          objectNormal.xz = mat2(c, -s, s, c) * objectNormal.xz;
          // (Its foliage lit as the real tree's is: a crown's bulk is boughs and leaves facing
          // every way, their tops to the sky, so it takes the sun like the ground does, not like
          // the steep side of a cone or the flank of a ball, which left these dull and dark
          // beside the real trees nearer you.)
          objectNormal = normalize(objectNormal + vec3(0.0, ${FOLIAGE_UP.toFixed(2)} * (1.0 - aWood), 0.0));
        }`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        // aSpot: position (world), size; aShape: height, turn, shade, warmth.
        {
          float c = cos(aShape.y), s = sin(aShape.y);
          transformed.xz = mat2(c, -s, s, c) * transformed.xz;
          // Fuller with distance: a tree a kilometre or two off is a
          // pixel or less, and a forest of them would read as thin and
          // patchy; broadened (and a little taller), they keep its cover.
          float far = smoothstep(300.0, 1800.0, distance(aSpot.xz, cameraPosition.xz));
          transformed *= vec3(aSpot.w * (1.0 + 0.9 * far), aShape.x * (1.0 + 0.25 * far), aSpot.w * (1.0 + 0.9 * far));
          transformed += aSpot.xyz;
          vShade = 0.82 + aShape.z * 0.3;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vShade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vec3(vShade * (0.96 + (vShade - 0.82) * 0.27), vShade, vShade * 0.95);');
  };
  material.customProgramCacheKey = () => 'far-trees';
  seasonalTrees(material, false, 'aShape.z', 'aShape.w', 'aSpot.y');
  fadingInstances(material);

  // (The redwoods, giants seen from far off, cast their shadows however far
  // off they are, out to the shadows' reach: their depth drawn the same way.)
  const depthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  depthMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSpot;\nattribute vec4 aShape;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float c = cos(aShape.y), s = sin(aShape.y);
          transformed.xz = mat2(c, -s, s, c) * transformed.xz;
          transformed *= vec3(aSpot.w, aShape.x, aSpot.w);
          transformed += aSpot.xyz;
        }`,
      );
  };
  depthMaterial.customProgramCacheKey = () => 'far-trees-depth';

  // The furthest: the cards (see buildImpostors), turned about their upright to face you.
  const impostorUniform = { value: null }, impRowsUniform = { value: 1 };
  const cardMaterial = new MeshLambertMaterial();
  cardMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uImpostor = impostorUniform;
    shader.uniforms.uImpRows = impRowsUniform;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSpot;\nattribute vec4 aShape;\nattribute vec4 aCard;\nuniform float uImpRows;\nvarying float vShade;\nvarying vec2 vImpUv;\nvarying vec3 vCardTurn;')
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `vec3 toCam = cameraPosition - aSpot.xyz;
        vec2 camFlat = normalize(toCam.xz + vec2(1e-4, 0.0));
        vec3 objectNormal = vec3(0.0, 1.0, 0.0); // (its own, spot by spot, from the picture: below)`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float far = smoothstep(300.0, 1800.0, length(toCam.xz));
        // (Mirrored or not, tree by tree, so a wood isn't all one tree: its picture, not the card,
        // which would then face away from you, and not be drawn at all.)
        float mirror = sin(aShape.y) < 0.0 ? -1.0 : 1.0;
        vec3 right = vec3(camFlat.y, 0.0, -camFlat.x);
        vCardTurn = vec3(camFlat, mirror);
        transformed = right * position.x * aCard.z * aSpot.w * (1.0 + 0.9 * far) + vec3(0.0, position.y * aCard.w * aShape.x * (1.0 + 0.25 * far), 0.0) + aSpot.xyz;
        // (Its own kind's picture on the sheet: the colour pictures are its top half.)
        vImpUv = vec2((aCard.x + 0.5 + (uv.x - 0.5) * mirror) / ${COLS}.0, (uImpRows + aCard.y + uv.y) / (uImpRows * 2.0));
        vShade = 0.82 + aShape.z * 0.3;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uImpostor;\nvarying float vShade;\nvarying vec2 vImpUv;\nvarying vec3 vCardTurn;')
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `#include <normal_fragment_begin>
        {
          // (Which way this spot of the tree faces, turned as the card is: so it takes the light as the solid ones do.)
          vec2 faces = impKind.ab * 2.0 - 1.0; // across, up
          vec3 out3 = vec3(vCardTurn.x, 0.0, vCardTurn.y) * sqrt(max(0.0, 1.0 - dot(faces, faces)));
          normal = normalize((viewMatrix * vec4(out3 + vec3(vCardTurn.y, 0.0, -vCardTurn.x) * faces.x * vCardTurn.z + vec3(0.0, faces.y + 0.12, 0.0), 0.0)).xyz); // (a little up: you mostly look down on them, on more of their tops than the picture shows)
        }`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `vec4 impColour = texture2D(uImpostor, vImpUv);
        if (impColour.a < 0.4) discard;
        diffuseColor.rgb = impColour.rgb;
        diffuseColor.rgb *= vec3(vShade * (0.96 + (vShade - 0.82) * 0.27), vShade, vShade * 0.95);
        vec4 impKind = texture2D(uImpostor, vImpUv - vec2(0.0, 0.5));
        #define vSeason vec3(impKind.r, impKind.g, 0.0)
        #define vSeasonUp (impKind.b * 2.0 - 1.0)
        #include <color_fragment>`,
      );
  };
  cardMaterial.customProgramCacheKey = () => 'far-tree-cards';
  seasonalTrees(cardMaterial, false, 'aShape.z', 'aShape.w', 'aSpot.y');
  fadingInstances(cardMaterial);

  /*
   * How they're drawn. Each kind of tree (and, past 640 m, all the
   * cards together) is one draw for the whole world, and what's drawn is
   * only what's in view: each chunk keeps its own list of trees on this
   * side, with the box they stand in, and the lists of the chunks in view
   * (a little wider than the view, so turning your head a little needs
   * nothing new; and not those behind the hills) are gathered, nearest first
   * (so what's behind them is skipped by the graphics card), into the one
   * buffer that's drawn. Gathered again only when something in view isn't
   * in it, or a chunk's trees come or go.
   */
  const MARGIN = 0.2; // (radians wider than the view, all round)
  const BACK = 24; // (metres you can come on before it's gathered again)
  const kinds = new Map(); // key -> { mesh, geometry, spots, extra, capacity, count, dirty, card, total }
  const handles = new Set(); // each chunk's trees: { blocks: [{ kind, data, n, fade }], box, stub, shown, near }
  const leaving = []; // ({ handle, at }) trees fading out, oldest first
  const sizes = new Map(); // (each kind's half-width and height: see treeBox)
  const sizeOf = (type) => sizes.get(type) ?? (sizes.set(type, treeBox(type)), sizes.get(type));

  // Shapes worked out ahead, while the world loads (see warm): some take a few hundredths of a
  // second to simplify, which would show as a hitch the first time you came on a new kind of tree.
  const ready = new Map();
  const shapeOf = (type, tier) => {
    const key = `${type}:${tier}`, shape = ready.get(key) ?? farGeometry(type, tier);
    ready.delete(key); // (each drawn by one mesh, which keeps it)
    return shape;
  };
  function* warming() {
    const tiers = config.farTreeDetailLod > (config.farTreeMidLod ?? config.treeMaxLod + 1) ? ['mid', 'far'] : ['mid'];
    if (config.farTreeMidLod !== undefined && config.farTreeMidLod <= config.treeMaxLod) tiers.shift();
    for (const type of impostorTypes()) {
      for (const far of [false, true]) yield plainTree(type, false, far);
      for (const tier of FULL.has(type) ? ['full', 'fullMid', 'fullFar'] : tiers) {
        const key = `${type}:${tier}`;
        if (!kinds.has(key) && !ready.has(key)) yield ready.set(key, farGeometry(type, tier));
      }
    }
  }
  let warm = null;

  function newKind(type, tier, forShadows = false) {
    const card = tier === 'card';
    const geometry = card ? cardQuad() : shapeOf(type, tier);
    const kind = { geometry, mesh: new Mesh(geometry, card ? cardMaterial : material), spots: null, extra: null, capacity: 0, count: 0, need: 0, total: 0, dirty: false, card, type };
    kind.mesh.name = card ? 'far cards' : `far ${type}`;
    // (Only what's in view is ever in it: see cull.)
    kind.mesh.frustumCulled = false;
    kind.mesh.visible = false;
    if (forShadows) {
      // (Drawn into the shadow maps only: nothing of it anywhere else.)
      kind.mesh.name = `far ${type} shadows`;
      kind.mesh.castShadow = true;
      kind.mesh.customDepthMaterial = depthMaterial;
      kind.mesh.onBeforeShadow = () => (geometry.instanceCount = kind.count);
      kind.mesh.onAfterShadow = () => (geometry.instanceCount = 0);
    }
    group.add(kind.mesh);
    return kind;
  }
  // (The furthest are cards, once their pictures are drawn.)
  const kindFor = (type, near, lod) => {
    const tier = FULL.has(type) ? (near === 'mid' ? 'full' : lod <= 3 ? 'fullMid' : 'fullFar') : near ?? (impostors.cells.has(type) ? 'card' : 'simple');
    const key = tier === 'card' ? 'cards' : `${type}:${tier}`;
    let kind = kinds.get(key);
    if (!kind) kinds.set(key, (kind = newKind(type, tier)));
    return kind;
  };

  /** Room for `need` trees in a kind's buffers (what was in them is gathered afresh anyway). */
  function room(kind, need) {
    if (need <= kind.capacity) return;
    const capacity = Math.max(64, Math.ceil(need * 1.4));
    if (kind.capacity) kind.geometry.dispose(); // (the old buffers let go of on the graphics card)
    // (Laid out as each chunk's list is, so a whole list is copied in at once: x, y, z, size; height, turn, shade, warmth.)
    kind.spots = new InstancedInterleavedBuffer(new Float32Array(capacity * 8), 8).setUsage(DynamicDrawUsage);
    kind.geometry.setAttribute('aSpot', new InterleavedBufferAttribute(kind.spots, 4, 0));
    kind.geometry.setAttribute('aShape', new InterleavedBufferAttribute(kind.spots, 4, 4));
    // (And when each began to fade; for the cards, its place on the sheet, size and autumn colour as well.)
    const wide = kind.card ? 8 : 1;
    kind.extra = new InstancedInterleavedBuffer(new Float32Array(capacity * wide), wide).setUsage(DynamicDrawUsage);
    kind.geometry.setAttribute('aFade', new InterleavedBufferAttribute(kind.extra, 1, 0));
    if (kind.card) {
      kind.geometry.setAttribute('aCard', new InterleavedBufferAttribute(kind.extra, 4, 1));
      kind.geometry.setAttribute('aFall', new InterleavedBufferAttribute(kind.extra, 3, 5));
    }
    // (three.js caps how many it'll draw at the count of the attributes it
    // first saw, and never looks again: without this, a kind that's grown
    // only ever drew as many as it first had room for.)
    delete kind.geometry._maxInstanceCount;
    kind.capacity = capacity;
  }

  /** One chunk's trees of a kind, onto the end of what's gathered. */
  function put(kind, block) {
    const at = kind.count, end = at + block.n;
    kind.spots.array.set(block.data, at * 8);
    const extra = kind.extra.array;
    if (kind.card) {
      const c = block.cell, f = block.fall, k = at * 8;
      extra[k] = block.fade;
      (extra[k + 1] = c.col), (extra[k + 2] = c.row), (extra[k + 3] = c.half), (extra[k + 4] = c.top);
      (extra[k + 5] = f[0]), (extra[k + 6] = f[1]), (extra[k + 7] = f[2]);
      // (The same for each of them: doubled up until they all have it.)
      for (let done = 1; done < block.n; done *= 2) extra.copyWithin(k + done * 8, k, k + Math.min(done, block.n - done) * 8);
    } else extra.fill(block.fade, at, end);
    kind.count = end;
  }

  function sent(kind) {
    for (const b of [kind.spots, kind.extra]) {
      if (!b) continue;
      b.clearUpdateRanges();
      b.addUpdateRange(0, kind.count * b.stride);
      b.needsUpdate = true;
    }
    kind.dirty = false;
  }

  const byNear = (a, b) => a.near - b.near;
  const order = [];
  /** Gathers what's shown into the buffers: every kind, or only the ones that changed. */
  function gather(every) {
    order.length = 0;
    for (const h of handles) if (h.shown) order.push(h);
    order.sort(byNear);
    for (const k of kinds.values()) if ((k.dirty ||= every)) (k.need = 0), (k.count = 0);
    for (const h of order) for (const b of h.blocks) if (b.kind.dirty) b.kind.need += b.n;
    for (const k of kinds.values()) if (k.dirty) room(k, k.need);
    for (const h of order) for (const b of h.blocks) if (b.kind.dirty) put(b.kind, b);
    for (const k of kinds.values()) {
      if (!k.dirty) continue;
      k.geometry.instanceCount = k.count;
      k.mesh.visible = k.count > 0;
      sent(k);
    }
  }

  const exact = new Frustum(), wide = new Frustum(), matrix = new Matrix4(), wideCam = new PerspectiveCamera(), look = new Vector3();
  const gathered = { at: new Vector3(Infinity, 0, 0), look: new Vector3(), fov: 0, aspect: 0 };
  // (Chunks the hills hide: see ChunkManager.cull.)
  const open = (h) => h.stub.parent?.visible !== false;

  // The redwoods whose shadows could fall within the shadow maps, gathered apart.
  const shadows = { kind: null, wait: 0, set: '' };
  function gatherShadows(volume) {
    shadows.wait = 8;
    let any = 0;
    const cast = [];
    if (volume) for (const h of handles) if (h.casts && volume.intersectsBox(h.box)) cast.push(h), (any += h.id);
    const set = `${cast.length}:${any}`;
    if (set === shadows.set) return;
    shadows.set = set;
    if (!cast.length && !shadows.kind) return;
    const kind = (shadows.kind ??= newKind('redwood', 'full', true));
    const blocks = cast.flatMap((h) => h.blocks.filter((b) => FULL.has(b.type)));
    kind.count = 0;
    room(kind, blocks.reduce((n, b) => n + b.n, 0));
    for (const b of blocks) put(kind, b);
    kind.geometry.instanceCount = 0;
    kind.mesh.visible = kind.count > 0;
    if (kind.count) sent(kind);
  }

  function remove(handle) {
    handles.delete(handle);
    for (const b of handle.blocks) {
      b.kind.total -= b.n;
      if (handle.shown) b.kind.dirty = true;
    }
    if (handle.casts) shadows.wait = 0;
  }

  // How finely a chunk's trees are drawn: null, the simplest (cards).
  const tierOf = (lod, config) => (lod > config.farTreeDetailLod ? null : lod <= (config.farTreeMidLod ?? config.treeMaxLod + 1) ? 'mid' : 'far');

  let ids = 0;
  const layer = {
    name: 'farTrees',
    group,
    material,
    cardMaterial,
    count: 0,

    /** Draws the furthest trees' pictures (needs the renderer): call once, before the world's built. */
    prepare(renderer) {
      impostorUniform.value = buildImpostors(renderer);
      impRowsUniform.value = impostors.rows;
    },

    /** Works out some of the trees' simpler shapes ahead, for about `ms`: call while loading, till it says true. */
    warm(ms) {
      warm ??= warming();
      for (const end = performance.now() + ms; performance.now() < end; ) if (warm.next().done) return true;
      return false;
    },

    update() {
      fadeNow.value = (performance.now() - clockStart) / 1000;
      // (Trees faded out: gone now.)
      while (leaving.length && fadeNow.value - leaving[0].at > FADE_SECONDS) remove(leaving.shift().handle);
    },

    /**
     * What's in view of `camera`, made ready to draw: call before each frame's drawn (and after
     * ChunkManager.cull, which says what the hills hide). `volume`: where the shadow maps reach.
     */
    cull(camera, volume = null) {
      if (--shadows.wait < 0) gatherShadows(volume);
      exact.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      camera.getWorldDirection(look);
      // (Turned well away from, or gone well on from, where it was gathered: some of what's drawn may be out of view by now.)
      let every = gathered.fov !== camera.fov || gathered.aspect !== camera.aspect || gathered.look.dot(look) < 0.94 || gathered.at.distanceToSquared(camera.position) > 60 * 60;
      if (!every) for (const h of handles) if (h.shown === false && open(h) && exact.intersectsBox(h.box)) {
        every = true;
        break;
      }
      if (every) {
        gathered.at.copy(camera.position);
        gathered.look.copy(look);
        gathered.fov = camera.fov;
        gathered.aspect = camera.aspect;
        // (The view, wider all round, from a little behind you.)
        const v = Math.min(1.5, (camera.fov * Math.PI) / 360 + MARGIN), w = Math.min(1.5, Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + MARGIN);
        wideCam.fov = (v * 360) / Math.PI;
        wideCam.aspect = Math.tan(w) / Math.tan(v);
        wideCam.near = 0.1;
        wideCam.far = camera.far + BACK * 4;
        camera.getWorldPosition(wideCam.position).addScaledVector(look, -BACK);
        camera.getWorldQuaternion(wideCam.quaternion);
        wideCam.updateProjectionMatrix();
        wideCam.updateMatrixWorld(true);
        wide.setFromProjectionMatrix(matrix.multiplyMatrices(wideCam.projectionMatrix, wideCam.matrixWorldInverse));
      }
      let changed = every;
      const ex = camera.position.x, ez = camera.position.z;
      for (const h of handles) if (every || h.shown === undefined) {
        const was = h.shown;
        h.shown = open(h) && wide.intersectsBox(h.box);
        h.near = Math.hypot((h.box.min.x + h.box.max.x) / 2 - ex, (h.box.min.z + h.box.max.z) / 2 - ez);
        if (was === undefined && h.shown) for (const b of h.blocks) b.kind.dirty = true;
      }
      if (!changed) for (const k of kinds.values()) if (k.dirty) changed = true;
      if (changed) gather(every);
    },

    /** Every far tree there is made ready to draw, wherever it stands (for the map's picture of the land); the next cull puts it right. */
    showAll() {
      for (const h of handles) h.shown = true;
      gather(true);
      gathered.at.set(Infinity, 0, 0);
    },

    reuseKey: ({ lod, resolution, config }) => (lod > config.treeMaxLod && lod <= config.farTreeMaxLod ? `far:${resolution}:${tierOf(lod, config)}:${lod <= 3}` : 'none'),

    build({ cx, cz, lod, groundHeightAt, generator, config, prepared }) {
      if (lod <= config.treeMaxLod || lod > config.farTreeMaxLod) return null;
      // Worked out by the chunk's worker, or here.
      const trees = prepared?.farTrees ?? packFarTrees(placeTrees(generator, config, cx, cz, groundHeightAt, null), cx, cz, config.chunkSize);
      // A stand-in for the chunk's trees (they're drawn all together: see cull).
      const stub = new Group();
      stub.name = 'far trees';
      const handle = { id: ++ids, blocks: [], box: new Box3(), stub, shown: undefined, near: 0, casts: false };
      let count = 0;
      // (Their character out to the middle distance; the simplest shapes beyond.)
      const tier = tierOf(lod, config);
      const { min, max } = handle.box;
      for (const [type, data] of Object.entries(trees)) {
        if (!data.length || SMALL_PLANTS.has(type)) continue; // (no bushes far off)
        const n = data.length / 8, kind = kindFor(type, tier, lod);
        handle.blocks.push({ kind, type, data, n, fade: fadeNow.value, cell: kind.card ? impostors.cells.get(type) : null, fall: kind.card ? FALL[type] ?? [0.85, 0.45, 0.06] : null }); // (fading in from now)
        kind.total += n;
        count += n;
        if (FULL.has(type)) handle.casts = true;
        // (The box they stand in: as wide and tall as they're ever drawn, see the shaders above.)
        const size = sizeOf(type), half = size.half * 1.42 * 1.9, top = size.top * 1.1 * 1.25;
        for (let k = 0; k < data.length; k += 8) {
          const x = data[k], y = data[k + 1], z = data[k + 2], r = half * data[k + 3], h = top * data[k + 4];
          if (x - r < min.x) min.x = x - r;
          if (x + r > max.x) max.x = x + r;
          if (z - r < min.z) min.z = z - r;
          if (z + r > max.z) max.z = z + r;
          if (y - 2 < min.y) min.y = y - 2;
          if (y + h > max.y) max.y = y + h;
        }
      }
      if (!count) return null;
      handles.add(handle);
      if (handle.casts) shadows.wait = 0;
      stub.userData.handle = handle;
      stub.userData.count = count;
      stub.userData.top = max.y; // (see ChunkManager: hidden behind the hills only if all of it is)
      layer.count += count;
      return stub;
    },

    /** The chunk's trees starting to fade out (the chunk is changing its detail: see ChunkManager.#crossFade). */
    fadeOut(stub) {
      if (stub.userData.fadingSince !== undefined) return;
      const at = (stub.userData.fadingSince = fadeNow.value), handle = stub.userData.handle;
      for (const b of handle.blocks) {
        b.fade = -Math.max(at, 1e-3);
        if (handle.shown) b.kind.dirty = true;
      }
    },

    dispose(stub) {
      layer.count -= stub.userData.count;
      // (Faded out first: see fadingInstances.)
      layer.fadeOut(stub);
      const at = stub.userData.fadingSince;
      if (fadeNow.value - at > FADE_SECONDS) remove(stub.userData.handle);
      else leaving.push({ handle: stub.userData.handle, at });
    },
  };
  return layer;
}
