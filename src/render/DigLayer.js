import { BufferAttribute, BufferGeometry, Color, DataTexture, FrontSide, Mesh, MeshDepthMaterial, MeshDistanceMaterial, NearestFilter, RedFormat, RGBADepthPacking, Vector3 } from 'three';
import { DIG_CELL, DIG_TILE } from '../world/Digging.js';

/**
 * What you've dug, drawn: the ground itself bent down into it, a fine sheet
 * of facets (two triangles to every 12.5 cm square of the dig's lattice)
 * sinking from the land's surface at the dip's rim to its depth in the
 * middle, round and smooth-sided, earth, sand or stone by how deep. The
 * land's own (coarser) surface is left out over exactly those squares (a
 * map of them round you, a texel to a square: see addDigMask), and over
 * them it casts no shadow, so light gets down into a hole.
 */
const N = 2048; // (texels a side: 256 m round you)
const SPAN = N * DIG_CELL;
const maskData = new Uint8Array(N * N);
export const digMask = new DataTexture(maskData, N, N, RedFormat);
digMask.magFilter = NearestFilter;
digMask.minFilter = NearestFilter;
digMask.needsUpdate = true;
// (x0, z0, size): where the map lies.
export const digOrigin = { value: new Vector3(1e9, 1e9, SPAN) };

const MASK_GLSL = /* glsl */ `
uniform sampler2D uDigMask;
uniform vec3 uDigOrigin;
varying vec2 vDigXZ;
bool dugHere() {
  vec2 duv = (vDigXZ - uDigOrigin.xy) / uDigOrigin.z;
  return duv.x > 0.0 && duv.y > 0.0 && duv.x < 1.0 && duv.y < 1.0 && texture2D(uDigMask, duv).r > 0.5;
}
bool holeHere() {
  vec2 duv = (vDigXZ - uDigOrigin.xy) / uDigOrigin.z;
  return duv.x > 0.0 && duv.y > 0.0 && duv.x < 1.0 && duv.y < 1.0 && texture2D(uDigMask, duv).r > 0.9;
}`;

function inject(shader, discardWhere) {
  shader.uniforms.uDigMask = { value: digMask };
  shader.uniforms.uDigOrigin = digOrigin;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vDigXZ;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDigXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${MASK_GLSL}`)
    .replace('void main() {', `void main() {\n${discardWhere}`);
}

/**
 * The land's material, left out over the squares you've dug. (The dug
 * floors are drawn with it too, their colours with an alpha: those never
 * left out.)
 */
export function addDigMask(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    // (Over a tunnel's mouth, the land and the dug ground both: the tunnel's own walls meet the land there.
    // See TunnelLayer. Where it's only dug down, the land's own triangles are taken out: see DigLayer.)
    inject(shader, 'if (holeHere()) discard;');
  };
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|dug-holes-2`;
  return material;
}

/**
 * A sheet of water (the lakes', the sea's, a river's) left out over the ground you've dug: there,
 * the water that's let in fills the hole itself (see WaterSim, SimWaterLayer), not a flat sheet
 * running on over it at the lake's level.
 */
export function addDigWaterMask(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    inject(shader, 'if (dugHere()) discard;');
  };
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|dug-water`;
  return material;
}

// The land's shadows (the sun's and a torch's), left out over the dug squares too.
export const dugDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: FrontSide });
dugDepth.onBeforeCompile = (shader) => inject(shader, 'if (holeHere()) discard;');
dugDepth.customProgramCacheKey = () => 'dug depth 2';
export const dugDistance = new MeshDistanceMaterial({ side: FrontSide });
dugDistance.onBeforeCompile = (shader) => inject(shader, 'if (holeHere()) discard;');
dugDistance.customProgramCacheKey = () => 'dug distance 2';

const EARTH = [0x5a4030, 0x4e3828, 0x634634, 0x55402e].map((h) => new Color(h));
const TOPSOIL = new Color(0x3a2a1e);
const SAND = [0xc8b07a, 0xbca46e, 0xd2bc88].map((h) => new Color(h));
const STONE = [0x77736c, 0x6a665f, 0x827d74, 0x5e5a54].map((h) => new Color(h));
const tint = new Color();
const landTint = new Color();
const hash = (a, b) => {
  const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return t - Math.floor(t);
};

export class DigLayer {
  /**
   * @param baseHeightAt (x, z) => the land's height there as it's drawn, not dug (NaN/undefined where there's none yet)
   * @param chunkAt      ("cx,cz") => the land's chunk there ({ mesh, group }), or undefined
   */
  constructor(scene, digging, material, baseHeightAt, chunkAt = () => undefined, chunkSize = 128) {
    this.scene = scene;
    this.digging = digging;
    this.material = material;
    this.baseHeightAt = baseHeightAt;
    this.chunkAt = chunkAt;
    this.chunkSize = chunkSize;
    this.cuts = new Map(); // chunk key -> { geometry, taken: Map(triangle -> its corners as they were), mesh }
    this.dugChunks = new Set(); // (chunks with digging in them or by their edge)
    this.pending = new Set(); // (4 m tiles to paint into the map again)
    this.pendingChunks = new Set(); // (chunks to cut and fill again)
    this.origin = null;
    /** (x, z) => whether the land's surface there's been dug through into a tunnel (see Tunnels.holeAt), or null. */
    this.holeAt = null;
    /** () => the keys of the 4 m tiles with tunnels under them. */
    this.holeColumns = () => [];
  }

  /** The 4 m tiles `keys` painted again (a tunnel dug under them). */
  repaint(keys) {
    for (const key of keys) this.pending.add(key);
  }

  // The chunks a 4 m tile's digging could reach the triangles of (its own, and one beside it if it's at the edge).
  #chunksOf(key) {
    const [ti, tk] = key.split(',').map(Number), T = DIG_TILE * DIG_CELL, C = this.chunkSize, out = new Set();
    for (const x of [ti * T - 3, ti * T + T + 3]) for (const z of [tk * T - 3, tk * T + T + 3]) out.add(`${Math.floor(x / C)},${Math.floor(z / C)}`);
    return out;
  }

  /** Every frame (cheap when nothing's changed). */
  update(eye) {
    for (const key of this.digging.takeChanged()) {
      this.pending.add(key);
      for (const ck of this.#chunksOf(key)) (this.dugChunks.add(ck), this.pendingChunks.add(ck));
    }
    // (The map of dug squares, kept round you: for the grass, and tunnels' mouths.)
    const ox = Math.round((eye.x - SPAN / 2) / 8) * 8, oz = Math.round((eye.z - SPAN / 2) / 8) * 8;
    const moved = !this.origin || Math.abs(ox - this.origin[0]) > 48 || Math.abs(oz - this.origin[1]) > 48;
    if (moved) {
      this.origin = [ox, oz];
      digOrigin.value.set(ox, oz, SPAN);
      maskData.fill(0);
      for (const key of new Set([...this.digging.tiles.keys(), ...this.holeColumns()])) this.#paint(key);
      digMask.needsUpdate = true;
    }
    if (this.pending.size) {
      if (!moved) for (const key of this.pending) this.#paint(key);
      this.pending.clear();
      digMask.needsUpdate = true;
    }
    // (A chunk built afresh, at another level of detail, or come back: cut again.)
    for (const ck of this.dugChunks) {
      const chunk = this.chunkAt(ck), cut = this.cuts.get(ck);
      if ((chunk?.mesh?.geometry ?? null) !== (cut?.geometry ?? null)) this.pendingChunks.add(ck);
    }
    let n = 0;
    for (const ck of this.pendingChunks) {
      if (n++ >= 2) break; // (a couple a frame)
      this.#cut(ck);
      this.pendingChunks.delete(ck);
    }
  }

  // The tile's dug squares into the map.
  #paint(key) {
    if (!this.origin) return;
    const [ti, tk] = key.split(',').map(Number);
    const holes = this.holeAt && this.holeColumns().includes(key);
    const i0 = Math.round((ti * DIG_TILE * DIG_CELL - this.origin[0]) / DIG_CELL), k0 = Math.round((tk * DIG_TILE * DIG_CELL - this.origin[1]) / DIG_CELL);
    for (let k = 0; k < DIG_TILE; k++) {
      const v = k0 + k;
      if (v < 0 || v >= N) continue;
      for (let i = 0; i < DIG_TILE; i++) {
        const u = i0 + i;
        if (u < 0 || u >= N) continue;
        // (Dug: 160. Dug through, into a tunnel: 255.)
        const gi = ti * DIG_TILE + i, gk = tk * DIG_TILE + k;
        maskData[v * N + u] = holes && this.holeAt((gi + 0.5) * DIG_CELL, (gk + 0.5) * DIG_CELL) ? 255 : this.digging.cell(gi, gk) > 0 ? 160 : 0;
      }
    }
  }

  // The land's own triangles the digging reaches in chunk `ck`, taken out of its mesh, and each
  // drawn again in their place, split fine (a lattice of small triangles across it) and bent down
  // into the dip: so a hole's edge is the land's own facets', and no crack can open between them.
  #cut(ck) {
    const chunk = this.chunkAt(ck), g = chunk?.mesh?.geometry ?? null;
    let cut = this.cuts.get(ck);
    if (cut && cut.geometry !== g) {
      // (Its old mesh is gone: forget what was taken from it.)
      if (cut.mesh) (this.scene.remove(cut.mesh), cut.mesh.geometry.dispose());
      this.cuts.delete(ck);
      cut = null;
    }
    if (!g) return;
    if (!cut) this.cuts.set(ck, (cut = { geometry: g, taken: new Map(), mesh: null }));
    const pos = g.attributes.position.array, colA = g.attributes.color?.array, coldA = g.attributes.aCold?.array;
    // Put back what was taken last time (the digging's changed: worked out afresh).
    for (const [t, orig] of cut.taken) pos.set(orig.p, t * 9);
    cut.taken.clear();
    const [cx, cz] = ck.split(',').map(Number), C = this.chunkSize, X0 = cx * C, Z0 = cz * C;
    // Where it's dug, tile by tile: the box round each tile's dug squares.
    const boxes = [], dig = this.digging, T = DIG_TILE * DIG_CELL;
    for (const key of dig.tiles.keys()) {
      const [ti, tk] = key.split(',').map(Number);
      if (ti * T > X0 + C + 4 || ti * T + T < X0 - 4 || tk * T > Z0 + C + 4 || tk * T + T < Z0 - 4) continue;
      let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
      for (let k = 0; k < DIG_TILE; k++) for (let i = 0; i < DIG_TILE; i++) {
        if (!(dig.cell(ti * DIG_TILE + i, tk * DIG_TILE + k) > 0)) continue;
        a = Math.min(a, i);
        b = Math.max(b, i + 1);
        c = Math.min(c, k);
        d = Math.max(d, k + 1);
      }
      if (a < Infinity) boxes.push([ti * T + a * DIG_CELL - X0, ti * T + b * DIG_CELL - X0, tk * T + c * DIG_CELL - Z0, tk * T + d * DIG_CELL - Z0, ti, tk]);
    }
    const out = [], col = [], colds = [];
    if (boxes.length) {
      const tris = pos.length / 9;
      for (let t = 0; t < tris; t++) {
        const o = t * 9;
        const ax = pos[o], az = pos[o + 2], bx = pos[o + 3], bz = pos[o + 5], qx = pos[o + 6], qz = pos[o + 8];
        // (Not the skirts hanging down the chunk's edges: those have no breadth seen from above.)
        if (Math.abs((bx - ax) * (qz - az) - (qx - ax) * (bz - az)) < 1e-4) continue;
        const minX = Math.min(ax, bx, qx), maxX = Math.max(ax, bx, qx), minZ = Math.min(az, bz, qz), maxZ = Math.max(az, bz, qz);
        let hit = false;
        for (const [x0, x1, z0, z1] of boxes) {
          if (maxX < x0 || minX > x1 || maxZ < z0 || minZ > z1) continue;
          // (Any dug square under the triangle's box.)
          for (let k = Math.floor((Z0 + Math.max(minZ, z0)) / DIG_CELL); !hit && k * DIG_CELL < Z0 + Math.min(maxZ, z1); k++) {
            for (let i = Math.floor((X0 + Math.max(minX, x0)) / DIG_CELL); i * DIG_CELL < X0 + Math.min(maxX, x1); i++) {
              if (dig.cell(i, k) > 0) {
                hit = true;
                break;
              }
            }
          }
          if (hit) break;
        }
        if (!hit) continue;
        const p = pos.slice(o, o + 9);
        cut.taken.set(t, { p });
        // (Gone from the land's mesh: its three corners all one point, under the ground.)
        for (let q = 0; q < 9; q += 3) (pos[o + q] = p[0]), (pos[o + q + 1] = p[1] - 30), (pos[o + q + 2] = p[2]);
        this.#fill(p, X0, Z0, colA ? [colA[o], colA[o + 1], colA[o + 2]] : [0.4, 0.5, 0.3], coldA ? coldA[t * 3] : 0, out, col, colds);
      }
    }
    g.attributes.position.needsUpdate = true;
    if (cut.mesh) (this.scene.remove(cut.mesh), cut.mesh.geometry.dispose(), (cut.mesh = null));
    if (!out.length) return;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
    geo.setAttribute('color', new BufferAttribute(new Float32Array(col), 4)); // (with an alpha: see addDigMask)
    geo.setAttribute('aCold', new BufferAttribute(new Float32Array(colds), 1));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const mesh = new Mesh(geo, this.material);
    mesh.name = 'dug ground';
    mesh.position.set(X0, 0, Z0);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.solid = true; // (torches can be set on it)
    this.scene.add(mesh);
    cut.mesh = mesh;
  }

  // One of the land's triangles (`p`, its corners, chunk-local), drawn again split fine, each small
  // triangle's corners let down by how deep it's dug there; the land's own colour where it isn't.
  #fill(p, X0, Z0, land, cold, out, col, colds) {
    const S = 14; // (each side in fourteen: some 15 to 20 cm a side on the land's 2 to 3 m triangles)
    const dig = this.digging;
    const pts = [];
    for (let v = 0; v <= S; v++) for (let u = 0; u <= S - v; u++) {
      const a = 1 - (u + v) / S, b = u / S, c = v / S;
      const x = p[0] * a + p[3] * b + p[6] * c, y = p[1] * a + p[4] * b + p[7] * c, z = p[2] * a + p[5] * b + p[8] * c;
      const d = dig.depthAt(X0 + x, Z0 + z);
      pts.push([x, y - d, z, d]);
    }
    const at = (u, v) => pts[v * (S + 1) - (v * (v - 1)) / 2 + u];
    const tri = (A, B, Q) => {
      out.push(A[0], A[1], A[2], B[0], B[1], B[2], Q[0], Q[1], Q[2]);
      const depth = (A[3] + B[3] + Q[3]) / 3;
      const cx = (A[0] + B[0] + Q[0]) / 3 + X0, cz = (A[2] + B[2] + Q[2]) / 3 + Z0;
      if (depth < 0.01) tint.setRGB(land[0], land[1], land[2]);
      else {
        const s = dig.soilAt(cx, cz), h = hash(Math.round(cx * 8), Math.round(cz * 8 + depth * 13));
        if (depth + 0.02 >= s.soil) tint.copy(STONE[Math.floor(h * STONE.length)]);
        else if (s.sand) tint.copy(SAND[Math.floor(h * SAND.length)]);
        else {
          tint.copy(EARTH[Math.floor(h * EARTH.length)]);
          // (The topsoil, darker, just under the turf at the rim.)
          if (depth < 0.12) tint.lerp(TOPSOIL, 0.5);
        }
        // (Deeper, darker: less light gets down.)
        tint.multiplyScalar(1 - Math.min(0.35, depth * 0.12));
        // (At the rim, the turf giving way to the earth gradually, not facet by facet.)
        if (depth < 0.09) tint.lerp(landTint.setRGB(land[0], land[1], land[2]), 1 - (depth - 0.01) / 0.08);
      }
      for (let k = 0; k < 3; k++) col.push(tint.r, tint.g, tint.b, 1), colds.push(cold);
    };
    for (let v = 0; v < S; v++) for (let u = 0; u < S - v; u++) {
      tri(at(u, v), at(u + 1, v), at(u, v + 1));
      if (u + v < S - 1) tri(at(u + 1, v), at(u + 1, v + 1), at(u, v + 1));
    }
  }

  /** Everything forgotten (a new world): the land's triangles put back. */
  clear() {
    for (const cut of this.cuts.values()) {
      if (cut.mesh) (this.scene.remove(cut.mesh), cut.mesh.geometry.dispose());
      const pos = cut.geometry.attributes.position;
      for (const [t, orig] of cut.taken) pos.array.set(orig.p, t * 9);
      pos.needsUpdate = true;
    }
    this.cuts.clear();
    this.dugChunks.clear();
    this.pending.clear();
    this.pendingChunks.clear();
    this.origin = null;
  }
}
