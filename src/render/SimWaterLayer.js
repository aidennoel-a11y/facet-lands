import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshLambertMaterial } from 'three';
import { WATER_CELL as DIG_CELL, WATER_TILE as DIG_TILE } from '../world/WaterSim.js';

/**
 * The moving water (see WaterSim), drawn: over every wet 25 cm square a
 * piece of surface, its corners at the level of the water round them, so
 * it lies smooth, slopes where it's running and steps down a channel; clear
 * and dark where it's still and deep, paler and streaked where it runs
 * fast, a slow shimmer over it. Each tile's mesh made once and its numbers
 * rewritten as the water moves.
 */
const N = DIG_TILE, C = DIG_CELL;
// (The lakes' own colours, and their water itself (see WaterLayer): one water, wherever it lies.)
const DEEP = new Color(0x1b4a8c), SHALLOW = new Color(0x39a9b2), FOAM = new Color(0xd8e8ea);
const tint = new Color();

export class SimWaterLayer {
  /** @param material the lakes' water (WaterLayer's simMaterial), or a plain one */
  constructor(scene, sim, material = null) {
    this.scene = scene;
    this.sim = sim;
    this.meshes = new Map(); // tile key -> mesh
    this.material = material ?? new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false });
    this.drawn = -1;
    this.clock = 0;
  }

  update(dt, eye) {
    this.clock += dt;
    if (this.sim.version === this.drawn) return;
    this.drawn = this.sim.version;
    for (const t of this.sim.tiles.values()) {
      let mesh = this.meshes.get(t.key);
      const near = Math.abs((t.ti + 0.5) * N * C - eye.x) < 160 && Math.abs((t.tk + 0.5) * N * C - eye.z) < 160;
      if (!t.wet || !t.ground || !near) {
        if (mesh) mesh.visible = false;
        continue;
      }
      if (!mesh) {
        const g = new BufferGeometry();
        const pos = new BufferAttribute(new Float32Array(N * N * 18), 3).setUsage(DynamicDrawUsage);
        const col = new BufferAttribute(new Float32Array(N * N * 24), 4).setUsage(DynamicDrawUsage);
        const depth = new BufferAttribute(new Float32Array(N * N * 6), 1).setUsage(DynamicDrawUsage);
        g.setAttribute('position', pos);
        g.setAttribute('color', col);
        g.setAttribute('aDepth', depth);
        // (What the lakes' water wants besides: a lake's, barely a lap on it, never the sea's surf. See WaterLayer.)
        const V = N * N * 6, one = (v) => new BufferAttribute(new Float32Array(V).fill(v), 1);
        g.setAttribute('waveScale', one(0.04));
        g.setAttribute('foam', one(0));
        g.setAttribute('aFreeze', one(0));
        g.setAttribute('aCoast', one(0));
        g.setAttribute('aShore', new BufferAttribute(new Float32Array(V * 3), 3));
        for (const a of ['aEdgeAB', 'aEdgeW', 'aEdgeD']) g.setAttribute(a, new BufferAttribute(new Float32Array(V * 4), 4));
        g.setAttribute('normal', new BufferAttribute(new Float32Array(N * N * 18), 3));
        mesh = new Mesh(g, this.material);
        mesh.name = 'running water';
        mesh.position.set(t.ti * N * C, 0, t.tk * N * C);
        mesh.renderOrder = 2;
        mesh.frustumCulled = false; // (its bounds change as it fills)
        this.scene.add(mesh);
        this.meshes.set(t.key, mesh);
        // (Facing up, all of it.)
        const nor = g.attributes.normal.array;
        for (let v = 0; v < nor.length; v += 3) nor[v + 1] = 1;
      }
      mesh.visible = true;
      this.#fill(t, mesh);
    }
  }

  // The surface's level at a corner (i, k) of the tile's squares: the average of the wet squares round it.
  #corner(t, i, k) {
    let sum = 0, n = 0;
    for (let dk = -1; dk <= 0; dk++) for (let di = -1; di <= 0; di++) {
      const ii = i + di, kk = k + dk;
      if (ii < 0 || kk < 0 || ii >= N || kk >= N) continue;
      const c = kk * N + ii, w = t.water[c];
      if (w > 0.004) (sum += t.ground[c] + w), n++;
    }
    return n ? sum / n : NaN;
  }

  #fill(t, mesh) {
    const pos = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, dep = mesh.geometry.attributes.aDepth, P = pos.array, Q = col.array, D = dep.array;
    let v = 0;
    const time = this.clock;
    for (let k = 0; k < N; k++) {
      for (let i = 0; i < N; i++) {
        const c = k * N + i, w = t.water[c];
        if (!(w > 0.006)) continue;
        const own = t.ground[c] + w;
        // (Each corner the level round it, but never above this square's own water by much, nor below its ground.)
        const h = (a, b) => {
          const y = this.#corner(t, a, b);
          return Number.isFinite(y) ? Math.max(t.ground[c] + 0.004, Math.min(own + 0.05, y)) : own;
        };
        const y00 = h(i, k), y10 = h(i + 1, k), y01 = h(i, k + 1), y11 = h(i + 1, k + 1);
        const x0 = i * C, z0 = k * C, x1 = x0 + C, z1 = z0 + C;
        // (Its colour: deep and dark, or shallow and paler; streaked pale where it runs.)
        const speed = Math.min(1, Math.hypot(t.flow[c * 2], t.flow[c * 2 + 1]) * 6);
        const wx = (t.ti * N + i) * C, wz = (t.tk * N + k) * C;
        // (Exactly as the lakes' water is coloured and see-through by its depth (see waterData); only white
        // where it's racing; fading out to nothing at its thin edge, as a lake's shore does. Its squares,
        // shimmer and all, are the lakes' own: see pixelWater.)
        const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
        tint.copy(SHALLOW).lerp(DEEP, sm(-1, 16, w)).lerp(FOAM, speed > 0.5 ? (speed - 0.5) * 0.6 : 0);
        const alpha = (0.6 + 0.38 * sm(-0.5, 8, w)) * sm(-0.15, 0.5, w) * Math.min(1, w / 0.08);
        const quad = [x0, y00, z0, x0, y01, z1, x1, y11, z1, x0, y00, z0, x1, y11, z1, x1, y10, z0];
        for (let n = 0; n < 18; n++) P[v * 3 + n] = quad[n];
        // (Its depth, to the shader, as a lake's away from its shore: no shore's lapping and foam all over a shallow trench.)
        for (let n = 0; n < 6; n++) (Q[(v + n) * 4] = tint.r), (Q[(v + n) * 4 + 1] = tint.g), (Q[(v + n) * 4 + 2] = tint.b), (Q[(v + n) * 4 + 3] = alpha), (D[v + n] = Math.max(w, 1.2));
        v += 6;
      }
    }
    mesh.geometry.setDrawRange(0, v);
    pos.addUpdateRange(0, v * 3);
    col.addUpdateRange(0, v * 4);
    dep.addUpdateRange(0, v);
    pos.needsUpdate = col.needsUpdate = dep.needsUpdate = true;
  }

  clear() {
    for (const m of this.meshes.values()) (this.scene.remove(m), m.geometry.dispose());
    this.meshes.clear();
  }
}
