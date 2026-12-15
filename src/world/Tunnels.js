// Tunnels: dug sideways, into a hillside or the side of a pit, with a
// shovel (through the earth) or a pickaxe (through the stone). Where the
// ground's dug straight down (see Digging) it's only ever lower; a tunnel
// runs in under it, with rock or earth overhead, so it's kept apart, as
// air in the ground: a fine 3D lattice of points (25 cm apart, in blocks
// of 4 m), each with how far it is from the air dug out (negative inside
// the air, positive in the ground; at most 1).
//
// The blocks line up with Digging's 4 m tiles, so a block's column is that
// tile's key. Plain numbers, no drawing here (see TunnelLayer and DigLayer).

/** The lattice's spacing (m). */
export const VOX = 0.25;
/** Points to a block's side. */
export const TB = 16;
const SOLID = 1;

export class Tunnels {
  constructor() {
    this.blocks = new Map(); // "bi,bj,bk" -> Float32Array(TB³), x fastest, then z, then y
    this.columns = new Map(); // "bi,bk" -> how many blocks in that column
    this.changed = new Set(); // (blocks changed since last asked: see takeChanged)
    this.version = 0;
  }

  /** A lattice point's value (SOLID where nothing's been dug). */
  point(i, j, k) {
    const bi = Math.floor(i / TB), bj = Math.floor(j / TB), bk = Math.floor(k / TB);
    const b = this.blocks.get(`${bi},${bj},${bk}`);
    return b ? b[((j - bj * TB) * TB + (k - bk * TB)) * TB + (i - bi * TB)] : SOLID;
  }

  /** Whether anything's been tunnelled in the column of the 4 m tile round (x, z). */
  near(x, z) {
    return this.columns.size > 0 && this.columns.has(`${Math.floor(x / (VOX * TB))},${Math.floor(z / (VOX * TB))}`);
  }

  /** How far (roughly, m) (x, y, z) is from tunnel air: negative inside it. */
  field(x, y, z) {
    if (!this.columns.size) return SOLID;
    const fx = x / VOX, fy = y / VOX, fz = z / VOX;
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    const u = fx - i, v = fy - j, w = fz - k;
    const p = (a, b, c) => this.point(i + a, j + b, k + c);
    const x00 = p(0, 0, 0) * (1 - u) + p(1, 0, 0) * u, x10 = p(0, 1, 0) * (1 - u) + p(1, 1, 0) * u;
    const x01 = p(0, 0, 1) * (1 - u) + p(1, 0, 1) * u, x11 = p(0, 1, 1) * (1 - u) + p(1, 1, 1) * u;
    return (x00 * (1 - v) + x10 * v) * (1 - w) + (x01 * (1 - v) + x11 * v) * w;
  }

  /**
   * Digs out a round load at (x, y, z), `r` across (m), cut off where
   * `limit(x, y, z)` is above nothing (how far into what this tool can't
   * dig). How much it took from under the land (`under(x, y, z)`) (m³, roughly).
   */
  carve(x, y, z, r, limit = null, under = null) {
    const pad = r + 0.6;
    const i0 = Math.floor((x - pad) / VOX), i1 = Math.ceil((x + pad) / VOX);
    const j0 = Math.floor((y - pad) / VOX), j1 = Math.ceil((y + pad) / VOX);
    const k0 = Math.floor((z - pad) / VOX), k1 = Math.ceil((z + pad) / VOX);
    let took = 0;
    for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const px = i * VOX, py = j * VOX, pz = k * VOX;
      // (A little uneven: dug by hand.)
      const d = Math.hypot(px - x, (py - y) * 1.05, pz - z) - r * (0.92 + 0.16 * hash3(i, j, k));
      if (d >= SOLID) continue;
      // (Cut off smoothly where this tool can't go (the shovel at the stone, the pick at the earth):
      // the load's round shape met by the line between the two, not a ragged edge point by point.)
      const v = limit ? Math.max(d, limit(px, py, pz)) : d;
      const was = this.point(i, j, k);
      if (v >= was) continue;
      this.#set(i, j, k, v);
      if (was > 0 && v <= 0 && (!under || under(px, py, pz))) took += VOX * VOX * VOX;
    }
    if (took > 0) this.version++;
    return took;
  }

  #set(i, j, k, value) {
    const bi = Math.floor(i / TB), bj = Math.floor(j / TB), bk = Math.floor(k / TB), key = `${bi},${bj},${bk}`;
    let b = this.blocks.get(key);
    if (!b) {
      b = new Float32Array(TB * TB * TB).fill(SOLID);
      this.blocks.set(key, b);
      const col = `${bi},${bk}`;
      this.columns.set(col, (this.columns.get(col) ?? 0) + 1);
    }
    const li = i - bi * TB, lj = j - bj * TB, lk = k - bk * TB;
    b[(lj * TB + lk) * TB + li] = value;
    // (The blocks next door draw the faces along their shared side too: see TunnelLayer.)
    this.changed.add(key);
    for (const [di, dj, dk] of [[li === 0 ? -1 : 0, 0, 0], [0, lj === 0 ? -1 : 0, 0], [0, 0, lk === 0 ? -1 : 0], [li === TB - 1 ? 1 : 0, 0, 0], [0, lj === TB - 1 ? 1 : 0, 0], [0, 0, lk === TB - 1 ? 1 : 0]]) {
      if (di || dj || dk) this.changed.add(`${bi + di},${bj + dj},${bk + dk}`);
    }
  }

  /** The blocks changed since last asked. */
  takeChanged() {
    const out = [...this.changed];
    this.changed.clear();
    return out;
  }

  /**
   * The ground you'd stand on from feet height `feetY` at (x, z), with
   * tunnels in it (as CaveSystem.groundAt does for the caves): { height,
   * inCave, ceiling }. `surface`: the land's height there (as dug down).
   */
  groundAt(x, feetY, z, surface) {
    // (The land not there yet: as it is without tunnels, till it is.)
    if (!Number.isFinite(surface)) return { height: surface, inCave: false, ceiling: Infinity };
    const solid = (y) => y < surface && this.field(x, y, z) > 0;
    const top = feetY + 1.2;
    // (Earth or rock at step height: a wall. Where it ends above, so the move's refused as too high.)
    if (solid(top)) {
      let y = top;
      for (let k = 0; k < 40 && solid(y); k++) y += 0.25;
      return { height: y, inCave: y < surface - 1, ceiling: Infinity };
    }
    let above = Math.min(top, surface + 0.01), height = null;
    for (let k = 0; k < 60; k++) {
      const below = above - 0.2;
      if (solid(below)) {
        let lo = below, hi = above;
        for (let r = 0; r < 6; r++) {
          const mid = (lo + hi) / 2;
          if (solid(mid)) lo = mid;
          else hi = mid;
        }
        height = (lo + hi) / 2;
        break;
      }
      above = below;
    }
    if (height === null) height = above;
    const inCave = height < surface - 1;
    let ceiling = Infinity;
    if (inCave) {
      const base = Math.max(feetY, height);
      for (let y = base + 0.4; y < base + 4; y += 0.2) {
        if (solid(y)) {
          ceiling = y;
          break;
        }
      }
    }
    return { height, inCave, ceiling };
  }

  /** Whether the land's surface at (x, z) (`surface` high) has been dug through, into a tunnel. */
  holeAt(x, z, surface) {
    // (A little in from the rim: the land's edge lies just over the tops of the tunnel's walls, no gap between.)
    return this.field(x, surface - 0.03, z) < -0.06;
  }

  toJSON() {
    const out = [];
    for (const key of this.blocks.keys()) {
      const b64 = this.blockJSON(key);
      if (b64) out.push([key, b64]);
    }
    return out;
  }

  /** A block as saved (or sent online): put in place of what was there. */
  putBlock(key, b64) {
    try {
      const b = unpack(b64);
      if (!this.blocks.has(key)) {
        const [bi, , bk] = key.split(',');
        const col = `${bi},${bk}`;
        this.columns.set(col, (this.columns.get(col) ?? 0) + 1);
      }
      this.blocks.set(key, b);
      const [bi, bj, bk] = key.split(',').map(Number);
      for (let dj = -1; dj <= 1; dj++) for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) this.changed.add(`${bi + di},${bj + dj},${bk + dk}`);
      this.version++;
    } catch {
      // (A damaged block: left as it was.)
    }
  }

  /** The block `key`, as it's saved (null if there's nothing dug in it). */
  blockJSON(key) {
    const b = this.blocks.get(key);
    return b ? pack(b) : null;
  }

  load(saved) {
    for (const key of this.blocks.keys()) this.changed.add(key);
    this.blocks.clear();
    this.columns.clear();
    for (const [key, b64] of Array.isArray(saved) ? saved : []) this.putBlock(key, b64);
    this.version++;
  }
}

function hash3(i, j, k) {
  const t = Math.sin(i * 127.1 + j * 269.5 + k * 311.7) * 43758.5453;
  return t - Math.floor(t);
}

// A block packed small: each point in hundredths of a metre (-127 to 100), the long runs
// of untouched ground (100s) as 127 and how many; then as text.
function pack(b) {
  const out = [];
  let any = false;
  for (let n = 0; n < b.length; ) {
    const q = Math.max(-127, Math.min(100, Math.round(b[n] * 100)));
    if (q === 100) {
      let run = 1;
      while (n + run < b.length && run < 255 && Math.round(b[n + run] * 100) >= 100) run++;
      out.push(127, run);
      n += run;
    } else {
      out.push(q & 255);
      any = true;
      n++;
    }
  }
  if (!any) return null;
  let s = '';
  for (const v of out) s += String.fromCharCode(v);
  return btoa(s);
}

function unpack(b64) {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const b = new Float32Array(TB * TB * TB).fill(SOLID);
  let n = 0;
  for (let k = 0; k < bytes.length && n < b.length; k++) {
    if (bytes[k] === 127) n += bytes[++k];
    else b[n++] = ((bytes[k] << 24) >> 24) / 100;
  }
  return b;
}
