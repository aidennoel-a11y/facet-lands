// (Its own squares, 25 cm, coarser than the digging's lattice: the water's worked out on these.)
const DIG_CELL = 0.25, DIG_TILE = 32;
export const WATER_CELL = DIG_CELL, WATER_TILE = DIG_TILE;

// Water that moves: poured from a bucket, or let out of a river, a lake or
// the sea into a trench you've dug. Kept on 25 cm squares (coarser than the
// digging's lattice; how deep the water lies on each), in tiles of 8 m: each moment
// every square passes water to the squares beside it that lie lower (ground
// and water together), so it runs downhill, fills a trench from its low
// end, pools in a dip and levels out. A river, lake or the sea where a
// trench breaks into it is an endless supply, at its own level. Water lying
// out on ground you haven't dug soaks in quickly, so a flood spreads thin
// and dies away; in a dug channel it soaks away slowly. Only round you
// (tiles that have water, or have been dug near water); far off, what's
// there keeps till you come back.

const N = DIG_TILE, CELL_AREA = DIG_CELL * DIG_CELL;
const STEP = 1 / 20; // (s: the water moved this often)
const PASS = 0.22; // (of the difference in level between two squares, passed each step: under a quarter, so it never sloshes)
const DRY = 0.004; // (m: thinner than this, it's gone)
const SOAK_GROUND = 0.004, SOAK_DUG = 0.0005; // (m a second soaked away: on the ground as it is; in a dug channel)
const REACH = 140; // (m: the water's worked out within this of you)
// (The eight squares round: straight across, and corner to corner, less (they touch less), so a
// trench dug on the slant runs as well as one dug square to the grid.)
const DI = [-1, 1, 0, 0, -1, 1, -1, 1], DK = [0, 0, -1, 1, -1, -1, 1, 1];
const SHARE = [1, 1, 1, 1, 0.45, 0.45, 0.45, 0.45].map((f) => f * 0.6);
const QUARTERS = [[-0.0625, -0.0625], [0.0625, -0.0625], [-0.0625, 0.0625], [0.0625, 0.0625]];
const OUT = new Float64Array(8), TO_T = new Array(8).fill(null), TO_D = new Int32Array(8);

export class WaterSim {
  /**
   * @param ground (x, z) => the ground's height there, as dug (NaN where unknown yet)
   * @param fixed (x, z) => the level of a river, lake or the sea there (a supply), or null
   * @param dug (x, z) => whether the square at (x, z) has been dug
   */
  constructor(ground, fixed, dug) {
    this.ground = ground;
    this.fixed = fixed;
    this.dug = dug;
    this.tiles = new Map(); // "ti,tk" -> { ti, tk, water: Float32Array, ground: Float32Array | null, source: Float32Array | null, flow (Float32Array, x and z), wet (any water), still (steps without change) }
    this.time = 0;
    this.version = 0;
  }

  static key(ti, tk) {
    return `${ti},${tk}`;
  }

  #tile(ti, tk, make = true) {
    const key = `${ti},${tk}`;
    let t = this.tiles.get(key);
    if (!t && make) {
      t = { ti, tk, key, water: new Float32Array(N * N), ground: null, source: null, flow: new Float32Array(N * N * 2), wet: false, still: 0, drawn: -1 };
      this.tiles.set(key, t);
    }
    return t ?? null;
  }

  // The tile's ground and supplies, worked out (again, when it's been dug: see dugAt).
  #prepare(t) {
    if (t.ground) return true;
    const g = new Float32Array(N * N), src = new Float32Array(N * N).fill(NaN), dug = new Uint8Array(N * N);
    let sources = false;
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      const x = (t.ti * N + i + 0.5) * DIG_CELL, z = (t.tk * N + k + 0.5) * DIG_CELL;
      let h = this.ground(x, z);
      if (!Number.isFinite(h)) return false;
      dug[k * N + i] = this.dug(x, z) ? 1 : 0;
      // (A dug square: as deep as the deepest of it, so water finds its way
      // along a trench that only crosses a corner of the square.)
      if (dug[k * N + i]) for (const [ox, oz] of QUARTERS) h = Math.min(h, this.ground(x + ox, z + oz));
      g[k * N + i] = h;
      const lv = this.fixed(x, z);
      // (Not where it's been dug: there the river or lake runs in and fills it, the water drawn as it lies. See SimWaterLayer.)
      if (!dug[k * N + i] && lv !== null && lv !== undefined && lv > h + 0.02) (src[k * N + i] = lv), (sources = true);
    }
    t.ground = g;
    t.source = src;
    t.dug = dug;
    t.sources = sources;
    return true;
  }

  /** The ground's changed round (x, z) (dug): worked out afresh there, and the water there woken. */
  dugAt(x, z) {
    const ti = Math.floor(x / DIG_CELL / N), tk = Math.floor(z / DIG_CELL / N);
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      // (The tiles round it made too: the river feeding a trench dug up to it may lie in the next one over.)
      const t = this.#tile(ti + di, tk + dk);
      if (t) (t.ground = null), (t.still = 0);
    }
  }

  /** Water poured out at (x, z): `volume` m³, into the square there (it runs from there). */
  pour(x, z, volume) {
    const i = Math.floor(x / DIG_CELL), k = Math.floor(z / DIG_CELL);
    const t = this.#tile(Math.floor(i / N), Math.floor(k / N));
    t.water[(k - t.tk * N) * N + (i - t.ti * N)] += volume / CELL_AREA;
    t.wet = true;
    t.still = 0;
    // (The tiles round it woken too: it may run into them.)
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) this.#tile(t.ti + di, t.tk + dk);
    this.version++;
  }

  /** How deep the water lies at (x, z) (m), and its surface: { depth, level, fx, fz } or null where there's none. */
  at(x, z) {
    const i = Math.floor(x / DIG_CELL), k = Math.floor(z / DIG_CELL);
    const t = this.tiles.get(`${Math.floor(i / N)},${Math.floor(k / N)}`);
    if (!t?.ground) return null;
    const c = (k - t.tk * N) * N + (i - t.ti * N), w = t.water[c];
    if (!(w > DRY * 2)) return null;
    return { depth: w, level: t.ground[c] + w, fx: t.flow[c * 2], fz: t.flow[c * 2 + 1] };
  }

  /** Whether there's water lying within `r` of (x, z). */
  wetNear(x, z, r) {
    for (let dz = -r; dz <= r; dz += DIG_CELL) for (let dx = -r; dx <= r; dx += DIG_CELL) if (this.at(x + dx, z + dz)?.depth > 0.02) return true;
    return false;
  }

  /** Takes up to `volume` m³ of water from round (x, z) (a bucket dipped in it): how much it got. */
  scoop(x, z, volume) {
    let got = 0;
    for (let r = 0; r <= 3 && got < volume; r++) {
      for (let dk = -r; dk <= r; dk++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dk)) !== r) continue;
        const i = Math.floor(x / DIG_CELL) + di, k = Math.floor(z / DIG_CELL) + dk;
        const t = this.tiles.get(`${Math.floor(i / N)},${Math.floor(k / N)}`);
        if (!t) continue;
        const c = (k - t.tk * N) * N + (i - t.ti * N), take = Math.min(t.water[c], (volume - got) / CELL_AREA);
        if (take <= 0) continue;
        t.water[c] -= take;
        got += take * CELL_AREA;
        t.still = 0;
      }
    }
    return got;
  }

  /** Moves the water on (call each frame), round `eye`. */
  update(dt, eye) {
    this.time += Math.min(dt, 0.25);
    let steps = 0;
    while (this.time >= STEP && steps < 3) {
      this.time -= STEP;
      this.#step(eye);
      steps++;
    }
    if (this.time > STEP) this.time = 0; // (fallen behind: let it go)
  }

  #step(eye) {
    const tiles = [];
    for (const t of this.tiles.values()) {
      const cx = (t.ti + 0.5) * N * DIG_CELL, cz = (t.tk + 0.5) * N * DIG_CELL;
      if (Math.abs(cx - eye.x) > REACH || Math.abs(cz - eye.z) > REACH) continue;
      if (!this.#prepare(t)) continue;
      if (t.still > 40 && !t.wet && !t.sources) continue; // (nothing moving here: asleep, till something changes)
      tiles.push(t);
    }
    if (!tiles.length) return;
    // The flows between squares, worked out from where the water is now, then all moved at once.
    const moved = new Map(); // tile -> Float32Array of changes
    const change = (t) => {
      let a = moved.get(t);
      if (!a) moved.set(t, (a = new Float32Array(N * N)));
      return a;
    };
    for (const t of tiles) {
      const W = t.water, G = t.ground, S = t.source, F = t.flow;
      let any = false;
      for (let k = 0; k < N; k++) {
        for (let i = 0; i < N; i++) {
          const c = k * N + i;
          // (A supply: a river's, a lake's or the sea's water, at its own level, always.)
          const supply = S[c] === S[c];
          const w = supply ? S[c] - G[c] : W[c];
          F[c * 2] *= 0.8;
          F[c * 2 + 1] *= 0.8;
          if (!(w > DRY)) continue;
          any = true;
          const h = G[c] + w;
          // How much would go to each lower neighbour; no more than the water there, in all.
          let total = 0;
          for (let n = 0; n < 8; n++) {
            OUT[n] = 0;
            TO_T[n] = null;
            const ni = i + DI[n], nk = k + DK[n];
            let u = t, d;
            if (ni >= 0 && ni < N && nk >= 0 && nk < N) d = nk * N + ni;
            else {
              u = this.tiles.get(`${t.ti + (ni < 0 ? -1 : ni >= N ? 1 : 0)},${t.tk + (nk < 0 ? -1 : nk >= N ? 1 : 0)}`);
              if (!u?.ground) continue;
              d = ((nk + N) % N) * N + ((ni + N) % N);
            }
            if (u.source[d] === u.source[d]) continue; // (into the river: it's the river's)
            // (From a supply, only into what's been dug, or is wet already: a river doesn't spill over its own banks.)
            if (supply && !(u.water[d] > DRY) && !u.dug[d]) continue;
            const dh = h - (u.ground[d] + u.water[d]);
            if (dh <= 0) continue;
            OUT[n] = dh * PASS * SHARE[n];
            TO_T[n] = u;
            TO_D[n] = d;
            total += OUT[n];
          }
          if (total <= 0) continue;
          const scale = supply ? 1 : Math.min(1, (w * 0.98) / total);
          for (let n = 0; n < 8; n++) {
            const u = TO_T[n];
            if (!u) continue;
            const amt = OUT[n] * scale;
            if (!supply) change(t)[c] -= amt;
            change(u)[TO_D[n]] += amt;
            u.still = 0;
            F[c * 2] += DI[n] * amt * 20;
            F[c * 2 + 1] += DK[n] * amt * 20;
          }
        }
      }
      if (!any) t.wet = false;
    }
    for (const [t, a] of moved) {
      const W = t.water;
      let changed = false;
      for (let c = 0; c < N * N; c++) {
        if (a[c] !== 0) (W[c] += a[c]), (changed = true);
      }
      if (changed) (t.wet = true), (t.still = 0);
    }
    // Soaking away: fast on the ground as it is, slow in a dug channel. (Thin enough: gone.)
    for (const t of tiles) {
      const W = t.water;
      let wet = false;
      for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
        const c = k * N + i;
        if (!(W[c] > 0)) continue;
        W[c] -= (t.dug[c] ? SOAK_DUG : SOAK_GROUND) * STEP;
        if (W[c] < DRY) W[c] = 0;
        else {
          wet = true;
          // (At the tile's edge: the tile beyond made ready, for it to run on into.)
          if (i === 0 || k === 0 || i === N - 1 || k === N - 1) this.#tile(t.ti + (i === 0 ? -1 : i === N - 1 ? 1 : 0), t.tk + (k === 0 ? -1 : k === N - 1 ? 1 : 0));
        }
      }
      t.wet = wet;
      if (!moved.has(t)) t.still++;
    }
    this.version++;
  }

  /** Saved: the water lying in each tile (in millimetres), where there is any. */
  toJSON() {
    const out = [];
    for (const t of this.tiles.values()) {
      if (!t.wet) continue;
      const mm = new Uint16Array(N * N);
      for (let c = 0; c < N * N; c++) mm[c] = Math.min(65535, Math.round(t.water[c] * 1000));
      out.push([t.key, btoa(String.fromCharCode(...new Uint8Array(mm.buffer)))]);
    }
    return out;
  }

  load(saved) {
    this.tiles.clear();
    for (const [key, b64] of Array.isArray(saved) ? saved : []) {
      try {
        const [ti, tk] = key.split(',').map(Number), t = this.#tile(ti, tk);
        const mm = new Uint16Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer);
        for (let c = 0; c < N * N && c < mm.length; c++) t.water[c] = mm[c] / 1000;
        t.wet = true;
      } catch {
        // (A damaged tile: dry.)
      }
    }
    this.version++;
  }
}
