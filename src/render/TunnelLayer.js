import { BufferAttribute, BufferGeometry, Color, Mesh, MeshLambertMaterial } from 'three';
import { TB, VOX } from '../world/Tunnels.js';

/**
 * The tunnels you've dug, drawn: their walls, roof and floor, a sheet of
 * facets round the air dug out (a point on it in each 25 cm cell the
 * surface passes through, joined up: "surface nets"), earth or stone by
 * how deep it is, darker further in. Where a wall would stand up out of
 * the land (the mouth of a tunnel dug into a hillside), it's pressed down
 * onto the land's surface, so the two meet; the land itself is left out
 * over the mouth (see DigLayer: the map of holes).
 */
const EARTH = [0x5a4030, 0x4e3828, 0x634634, 0x55402e].map((h) => new Color(h));
const SAND = [0xc8b07a, 0xbca46e, 0xd2bc88].map((h) => new Color(h));
const STONE = [0x77736c, 0x6a665f, 0x827d74, 0x5e5a54].map((h) => new Color(h));
const tint = new Color();
const hash = (a, b, c) => {
  const t = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return t - Math.floor(t);
};

export class TunnelLayer {
  /**
   * @param surfaceAt (x, z) => the land's height there as dug down (NaN where it's not there yet)
   * @param baseAt    (x, z) => the land's height as it was, before any digging
   * @param soilAt    (x, z) => { soil, sand }: how deep the earth goes there (see Digging.soilAt)
   */
  constructor(scene, tunnels, { surfaceAt, baseAt, soilAt }) {
    this.scene = scene;
    this.tunnels = tunnels;
    this.surfaceAt = surfaceAt;
    this.baseAt = baseAt;
    this.soilAt = soilAt;
    this.material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.meshes = new Map();
    this.pending = new Set();
    /** Columns ("bi,bk") whose holes in the land need painting again (see DigLayer). */
    this.onColumns = null;
  }

  update() {
    const cols = new Set();
    for (const key of this.tunnels.takeChanged()) {
      this.pending.add(key);
      const [bi, , bk] = key.split(',');
      cols.add(`${bi},${bk}`);
    }
    if (cols.size) this.onColumns?.(cols);
    let built = 0;
    for (const key of this.pending) {
      if (built >= 6) break; // (a few a frame)
      if (this.#build(key)) this.pending.delete(key);
      built++;
    }
  }

  #build(key) {
    const [bi, bj, bk] = key.split(',').map(Number);
    const old = this.meshes.get(key);
    const T = this.tunnels;
    const I0 = bi * TB, J0 = bj * TB, K0 = bk * TB;
    // (Nothing dug here or next door: nothing to draw.)
    const near = [];
    for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) if (T.blocks.has(`${bi + di},${bj + dj},${bk + dk}`)) near.push(1);
    if (!near.length) {
      if (old) (this.scene.remove(old), old.geometry.dispose(), this.meshes.delete(key));
      return true;
    }
    // The lattice's values over the block and one point round it: the ground as it is, the land's
    // surface and the tunnels' air together (solid where it's under the surface and not dug out). The
    // sheet's drawn only where it's a tunnel's (the land draws its own surface), so the two meet
    // cleanly along the mouth's rim.
    const S = TB + 2;
    const at = (i, j, k) => ((j + 1) * S + (k + 1)) * S + (i + 1);
    const fv = new Float32Array(S * S * S), sv = new Float32Array(S * S * S), val = new Float32Array(S * S * S);
    const surfCol = new Float64Array(S * S);
    let missing = false;
    for (let k = -1; k <= TB; k++) for (let i = -1; i <= TB; i++) {
      const h = this.surfaceAt((I0 + i) * VOX, (K0 + k) * VOX);
      if (!Number.isFinite(h)) missing = true;
      surfCol[(k + 1) * S + (i + 1)] = h;
    }
    if (missing) return false;
    let anyAir = false;
    for (let j = -1; j <= TB; j++) for (let k = -1; k <= TB; k++) for (let i = -1; i <= TB; i++) {
      const c = at(i, j, k), f = T.point(I0 + i, J0 + j, K0 + k), down = surfCol[(k + 1) * S + (i + 1)] - (J0 + j) * VOX;
      fv[c] = f;
      sv[c] = down;
      val[c] = Math.min(f, down);
      if (f < 0) anyAir = true;
    }
    if (!anyAir) {
      if (old) (this.scene.remove(old), old.geometry.dispose(), this.meshes.delete(key));
      return true;
    }
    // A point for each cell the surface passes through (cells -1..TB-1 on each side, their corners at
    // lattice points -1..TB): the average of where the surface crosses the cell's edges.
    const C = TB + 1;
    const cellAt = (i, j, k) => ((j + 1) * C + (k + 1)) * C + (i + 1);
    const vert = new Float32Array(C * C * C * 3).fill(NaN);
    const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const corner = new Float32Array(8);
    for (let j = -1; j < TB; j++) for (let k = -1; k < TB; k++) for (let i = -1; i < TB; i++) {
      let neg = 0;
      for (let n = 0; n < 8; n++) {
        corner[n] = val[at(i + (n & 1), j + ((n >> 2) & 1), k + ((n >> 1) & 1))];
        if (corner[n] < 0) neg++;
      }
      if (neg === 0 || neg === 8) continue;
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const [a, b] of EDGES) {
        const va = corner[a], vb = corner[b];
        if (va < 0 === vb < 0) continue;
        const t = va / (va - vb);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
        sz += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        cnt++;
      }
      const c = cellAt(i, j, k) * 3;
      vert[c] = (I0 + i + sx / cnt) * VOX;
      vert[c + 1] = (J0 + j + sy / cnt) * VOX;
      vert[c + 2] = (K0 + k + sz / cnt) * VOX;
    }
    const pos = [], col = [];
    const colour = (x, y, z) => {
      const base = this.baseAt(x, z), s = this.soilAt(x, z), depth = (Number.isFinite(base) ? base : y) - y;
      const h = hash(Math.round(x * 4), Math.round(y * 4), Math.round(z * 4));
      if (depth >= s.soil) tint.copy(STONE[Math.floor(h * STONE.length)]);
      else if (s.sand) tint.copy(SAND[Math.floor(h * SAND.length)]);
      else tint.copy(EARTH[Math.floor(h * EARTH.length)]);
      tint.multiplyScalar(1 - Math.min(0.4, Math.max(0, depth) * 0.1));
      return tint;
    };
    const tri = (a, b, c, want) => {
      const A = [vert[a * 3], vert[a * 3 + 1], vert[a * 3 + 2]], B = [vert[b * 3], vert[b * 3 + 1], vert[b * 3 + 2]], Cc = [vert[c * 3], vert[c * 3 + 1], vert[c * 3 + 2]];
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = Cc[0] - A[0], vy = Cc[1] - A[1], vz = Cc[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1e-10) return;
      const flip = nx * want[0] + ny * want[1] + nz * want[2] < 0;
      const t = colour((A[0] + B[0] + Cc[0]) / 3, (A[1] + B[1] + Cc[1]) / 3, (A[2] + B[2] + Cc[2]) / 3);
      for (const p of flip ? [A, Cc, B] : [A, B, Cc]) {
        pos.push(p[0] - I0 * VOX, p[1], p[2] - K0 * VOX);
        col.push(t.r, t.g, t.b);
      }
    };
    // A quad for each lattice edge the sheet crosses (the edges starting in this block), joining the
    // points of the four cells round it, turned to face the air: where it's the tunnel's wall, not
    // the land's own surface.
    for (let j = 0; j < TB; j++) for (let k = 0; k < TB; k++) for (let i = 0; i < TB; i++) {
      const c0 = at(i, j, k), v0 = val[c0];
      for (let axis = 0; axis < 3; axis++) {
        const c1 = axis === 0 ? at(i + 1, j, k) : axis === 1 ? at(i, j + 1, k) : at(i, j, k + 1), v1 = val[c1];
        if (v0 < 0 === v1 < 0) continue;
        const t = v0 / (v0 - v1), f = fv[c0] + (fv[c1] - fv[c0]) * t, d = sv[c0] + (sv[c1] - sv[c0]) * t;
        if (f > d + 0.01) continue; // (the land's surface here: drawn by the land)
        let cells;
        if (axis === 0) cells = [cellAt(i, j, k), cellAt(i, j - 1, k), cellAt(i, j - 1, k - 1), cellAt(i, j, k - 1)];
        else if (axis === 1) cells = [cellAt(i, j, k), cellAt(i - 1, j, k), cellAt(i - 1, j, k - 1), cellAt(i, j, k - 1)];
        else cells = [cellAt(i, j, k), cellAt(i - 1, j, k), cellAt(i - 1, j - 1, k), cellAt(i, j - 1, k)];
        if (cells.some((c) => Number.isNaN(vert[c * 3]))) continue;
        const sg = v0 < 0 ? -1 : 1; // (towards the air)
        const want = axis === 0 ? [sg, 0, 0] : axis === 1 ? [0, sg, 0] : [0, 0, sg];
        tri(cells[0], cells[1], cells[2], want);
        tri(cells[0], cells[2], cells[3], want);
      }
    }
    if (!pos.length) {
      if (old) (this.scene.remove(old), old.geometry.dispose(), this.meshes.delete(key));
      return true;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    if (old) {
      old.geometry.dispose();
      old.geometry = g;
    } else {
      const mesh = new Mesh(g, this.material);
      mesh.name = 'tunnel';
      mesh.position.set(I0 * VOX, 0, K0 * VOX);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.solid = true; // (torches can be set on its walls)
      this.scene.add(mesh);
      this.meshes.set(key, mesh);
    }
    return true;
  }

  clear() {
    for (const m of this.meshes.values()) (this.scene.remove(m), m.geometry.dispose());
    this.meshes.clear();
    this.pending.clear();
  }
}
