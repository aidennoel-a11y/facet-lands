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
    // (And over a tunnel's mouth, the dug floor too: the tunnel's own walls meet the land there. See TunnelLayer.)
    inject(shader, '#ifndef USE_COLOR_ALPHA\nif (dugHere()) discard;\n#else\nif (holeHere()) discard;\n#endif');
  };
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|dug-holes`;
  return material;
}

// The land's shadows (the sun's and a torch's), left out over the dug squares too.
export const dugDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: FrontSide });
dugDepth.onBeforeCompile = (shader) => inject(shader, 'if (dugHere()) discard;');
dugDepth.customProgramCacheKey = () => 'dug depth';
export const dugDistance = new MeshDistanceMaterial({ side: FrontSide });
dugDistance.onBeforeCompile = (shader) => inject(shader, 'if (dugHere()) discard;');
dugDistance.customProgramCacheKey = () => 'dug distance';

const EARTH = [0x5a4030, 0x4e3828, 0x634634, 0x55402e].map((h) => new Color(h));
const TOPSOIL = new Color(0x3a2a1e);
const SAND = [0xc8b07a, 0xbca46e, 0xd2bc88].map((h) => new Color(h));
const STONE = [0x77736c, 0x6a665f, 0x827d74, 0x5e5a54].map((h) => new Color(h));
const tint = new Color();
const hash = (a, b) => {
  const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return t - Math.floor(t);
};

export class DigLayer {
  /**
   * @param baseHeightAt (x, z) => the land's height there as it's drawn, not dug (NaN/undefined where there's none yet)
   */
  constructor(scene, digging, material, baseHeightAt) {
    this.scene = scene;
    this.digging = digging;
    this.material = material;
    this.baseHeightAt = baseHeightAt;
    this.meshes = new Map(); // tile key -> mesh
    this.pending = new Set(); // (tiles to draw, when the land under them is there)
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

  /** Every frame (cheap when nothing's changed). */
  update(eye) {
    for (const key of this.digging.takeChanged()) this.pending.add(key);
    // (The map of dug squares, kept round you.)
    const ox = Math.round((eye.x - SPAN / 2) / 8) * 8, oz = Math.round((eye.z - SPAN / 2) / 8) * 8;
    const moved = !this.origin || Math.abs(ox - this.origin[0]) > 48 || Math.abs(oz - this.origin[1]) > 48;
    if (moved) {
      this.origin = [ox, oz];
      digOrigin.value.set(ox, oz, SPAN);
      maskData.fill(0);
      for (const key of new Set([...this.digging.tiles.keys(), ...this.holeColumns()])) this.#paint(key);
      digMask.needsUpdate = true;
    }
    let painted = false;
    for (const key of this.pending) {
      if (!moved) (this.#paint(key), (painted = true));
      if (this.#build(key)) this.pending.delete(key);
    }
    if (painted) digMask.needsUpdate = true;
    // (Those far off: not drawn, and the land there as it is.)
    for (const [key, mesh] of this.meshes) {
      const [ti, tk] = key.split(',').map(Number), cx = (ti + 0.5) * DIG_TILE * DIG_CELL, cz = (tk + 0.5) * DIG_TILE * DIG_CELL;
      mesh.visible = Math.abs(cx - (this.origin[0] + SPAN / 2)) < SPAN / 2 - 8 && Math.abs(cz - (this.origin[1] + SPAN / 2)) < SPAN / 2 - 8;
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

  // The tile's dug squares drawn (afresh). False if the land under it isn't there yet.
  #build(key) {
    const old = this.meshes.get(key);
    const t = this.digging.tile(key);
    const [ti, tk] = key.split(',').map(Number);
    const I0 = ti * DIG_TILE, K0 = tk * DIG_TILE, x0 = I0 * DIG_CELL, z0 = K0 * DIG_CELL;
    if (!t || !t.some((v) => v > 0)) {
      if (old) (this.scene.remove(old), old.geometry.dispose(), this.meshes.delete(key));
      return true;
    }
    const dig = this.digging, C = DIG_CELL;
    // (Each corner's height on the land, and how far down it's dug: worked out once.)
    const bases = new Map(), corners = new Map();
    let missing = false;
    const base = (i, k) => {
      const ck = (i - I0 + 1) * 4096 + (k - K0 + 1);
      let h = bases.get(ck);
      if (h === undefined) {
        h = this.baseHeightAt(i * C, k * C);
        if (!Number.isFinite(h)) (missing = true), (h = 0);
        bases.set(ck, h);
      }
      return h;
    };
    const down = (i, k) => {
      const ck = (i - I0 + 1) * 4096 + (k - K0 + 1);
      let d = corners.get(ck);
      if (d === undefined) corners.set(ck, (d = dig.corner(i, k)));
      return d;
    };
    const pos = [], col = [];
    const colour = (x, z, depth, wall) => {
      const s = dig.soilAt(x, z), h = hash(Math.round(x * 8), Math.round(z * 8 + depth * 13));
      if (depth + 0.02 >= s.soil) tint.copy(STONE[Math.floor(h * STONE.length)]);
      else if (s.sand) tint.copy(SAND[Math.floor(h * SAND.length)]);
      else {
        tint.copy(EARTH[Math.floor(h * EARTH.length)]);
        // (The topsoil darker, its first hand's breadth: you see it in the walls.)
        if (wall && depth < 0.18) tint.lerp(TOPSOIL, 0.6);
      }
      // (Deeper, darker: less light gets down.)
      tint.multiplyScalar(1 - Math.min(0.35, depth * 0.12));
      col.push(tint.r, tint.g, tint.b, 1);
    };
    const v = (x, y, z, depth, wall) => {
      pos.push(x - x0, y, z - z0);
      colour(x, z, depth, wall);
    };
    // (A triangle, turned to face `want` (a direction), whichever way round it came.)
    const tri = (a, b, c, want) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * want[0] + ny * want[1] + nz * want[2] < 0) [b, c] = [c, b];
      for (const p of [a, b, c]) v(p[0], p[1], p[2], p[3], p[4]);
    };
    const P = (i, k) => [i * C, base(i, k) - down(i, k), k * C, down(i, k), false];
    const UP = [0, 1, 0];
    for (let k = 0; k < DIG_TILE; k++) {
      for (let i = 0; i < DIG_TILE; i++) {
        const gi = I0 + i, gk = K0 + k;
        if (!(dig.cell(gi, gk) > 0)) continue;
        const a = P(gi, gk), b = P(gi + 1, gk), c = P(gi, gk + 1), d = P(gi + 1, gk + 1);
        // The ground, bent down: split from corner (i, k) to (i + 1, k + 1), as Digging.depthAt reads it.
        tri(a, c, d, UP);
        tri(a, d, b, UP);
        // (At the dip's rim, against ground not dug: a lip turned a hand's breadth down under the land's
        // edge, so no hairline crack can open between the two where the land's own facets bend.)
        for (const [di, dk, p, q, want] of [[-1, 0, a, c, [-1, 0, 0]], [1, 0, b, d, [1, 0, 0]], [0, -1, a, b, [0, 0, -1]], [0, 1, c, d, [0, 0, 1]]]) {
          if (dig.cell(gi + di, gk + dk) > 0) continue;
          const pb = [p[0], p[1] - 0.06, p[2], p[3], true], qb = [q[0], q[1] - 0.06, q[2], q[3], true];
          tri(p, q, qb, want);
          tri(p, qb, pb, want);
        }
      }
    }
    if (missing) return false;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 4)); // (with an alpha: see addDigMask)
    g.setAttribute('aCold', new BufferAttribute(new Float32Array(pos.length / 3), 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (old) {
      old.geometry.dispose();
      old.geometry = g;
    } else {
      const mesh = new Mesh(g, this.material);
      mesh.name = 'dug ground';
      mesh.position.set(x0, 0, z0);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.solid = true; // (torches can be set on it)
      this.scene.add(mesh);
      this.meshes.set(key, mesh);
    }
    return true;
  }

  /** Everything forgotten (a new world). */
  clear() {
    for (const m of this.meshes.values()) (this.scene.remove(m), m.geometry.dispose());
    this.meshes.clear();
    this.pending.clear();
    this.origin = null;
  }
}
