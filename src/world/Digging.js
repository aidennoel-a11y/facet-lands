// The ground you've dug: a shovel-load at a time out of the earth (or
// sand), a pickaxe's bite at a time out of the stone under it. Each load
// presses a round dip into the ground, deepest in its middle and easing
// out to nothing at its edge; kept as how far down the ground's been dug at
// each point of a fine lattice (12.5 cm apart), in tiles of 4 m. What's
// drawn (see DigLayer: the ground itself bent down, in facets like the rest
// of the land) and what you walk on (see ChunkManager.groundHeightAt) both
// read it. Plain numbers, no drawing here.

/** The lattice's spacing (m): the squares between its points are drawn as two triangles each. */
export const DIG_CELL = 0.125;
/** Points to a tile's side. */
export const DIG_TILE = 32;
const TILE_M = DIG_CELL * DIG_TILE;
/** As deep as you can dig (m): past it, bedrock. */
export const DIG_MAX = 6;

const hash = (i, k) => {
  const t = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return t - Math.floor(t);
};

export class Digging {
  constructor(generator) {
    this.generator = generator;
    this.tiles = new Map(); // "ti,tk" -> Float32Array(DIG_TILE²): how far down each point of the lattice is dug
    this.version = 0; // (counts up with every change: see DigLayer)
    this.changed = new Set(); // (tiles changed since last asked: see takeChanged)
    this.soils = new Map(); // (each 8 m tile's ground, worked out once: see soilAt)
  }

  static key(ti, tk) {
    return `${ti},${tk}`;
  }

  /** How far down the lattice point (i, k) is dug. */
  corner(i, k) {
    const ti = Math.floor(i / DIG_TILE), tk = Math.floor(k / DIG_TILE);
    const t = this.tiles.get(`${ti},${tk}`);
    return t ? t[(k - tk * DIG_TILE) * DIG_TILE + (i - ti * DIG_TILE)] : 0;
  }

  /** How deep the square (i, k) (its corners the points i..i+1, k..k+1) is dug at its deepest: 0 where it's not dug at all. */
  cell(i, k) {
    return Math.max(this.corner(i, k), this.corner(i + 1, k), this.corner(i, k + 1), this.corner(i + 1, k + 1));
  }

  #set(i, k, v) {
    const ti = Math.floor(i / DIG_TILE), tk = Math.floor(k / DIG_TILE), key = `${ti},${tk}`;
    let t = this.tiles.get(key);
    if (!t) this.tiles.set(key, (t = new Float32Array(DIG_TILE * DIG_TILE)));
    t[(k - tk * DIG_TILE) * DIG_TILE + (i - ti * DIG_TILE)] = v;
    this.changed.add(key);
    // (A point on a tile's low edge is a corner of squares in the tiles beside it too: drawn afresh there as well.)
    const li = i - ti * DIG_TILE, lk = k - tk * DIG_TILE;
    if (li === 0) this.changed.add(`${ti - 1},${tk}`);
    if (lk === 0) this.changed.add(`${ti},${tk - 1}`);
    if (li === 0 && lk === 0) this.changed.add(`${ti - 1},${tk - 1}`);
  }

  /** How far the ground at (x, z) is dug down (m), as it's drawn: 0 where it's not. */
  depthAt(x, z) {
    if (!this.tiles.size) return 0;
    const fx = x / DIG_CELL, fz = z / DIG_CELL, i = Math.floor(fx), k = Math.floor(fz);
    const u = fx - i, v = fz - k;
    const a = this.corner(i, k), b = this.corner(i + 1, k), c = this.corner(i, k + 1), d = this.corner(i + 1, k + 1);
    if (!(a > 0 || b > 0 || c > 0 || d > 0)) return 0;
    // (On the square's two triangles, split the way DigLayer draws it: corner (i, k) to (i + 1, k + 1).)
    return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v;
  }

  /**
   * The ground at (x, z): { soil (m of earth, or sand, over the stone), sand (whether it's sand) }.
   * Thin to nothing on the mountains and the bare rock; deep sand in the deserts and on the beaches;
   * a metre or two of earth most places.
   */
  soilAt(x, z) {
    const ti = Math.floor(x / TILE_M), tk = Math.floor(z / TILE_M), key = `${ti},${tk}`;
    let s = this.soils.get(key);
    if (!s) {
      const g = this.generator, cx = (ti + 0.5) * TILE_M, cz = (tk + 0.5) * TILE_M;
      const w = g.getBiomeWeights(cx, cz, {});
      // (Thin to nothing where the ground's steep or high up, where rock shows through: a valley
      // floor in the mountains has its earth like anywhere. The slope from a few samples round it.)
      const h = g.getHeight(cx, cz), d = 3;
      const slope = Math.hypot(g.getHeight(cx + d, cz) - g.getHeight(cx - d, cz), g.getHeight(cx, cz + d) - g.getHeight(cx, cz - d)) / (2 * d);
      const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const thin = Math.max(smooth(0.45, 1.1, slope), smooth(150, 230, h));
      const sandy = (w.desert ?? 0) + (w.saltFlat ?? 0) * 0.6 + (w.cactusBloom ?? 0) * 0.6;
      const beach = Math.abs(h - (g.rivers?.seaLevel ?? 2)) < 2.5 ? 1 : 0;
      const rocky = (w.badlands ?? 0) * 0.7 + (w.volcanic ?? 0) * 0.6 + (w.outback ?? 0) * 0.3;
      s = { soil: Math.max(0, (sandy > 0.5 || beach ? 3 : 1.5) * (1 - thin * 0.95) * (1 - rocky * 0.8)), sand: sandy > 0.5 || !!beach };
      if (this.soils.size > 4000) this.soils.clear();
      this.soils.set(key, s);
    }
    // (A little more or less from spot to spot.)
    const wob = 0.25 * (Math.sin(x * 0.37 + z * 0.21) + Math.sin(z * 0.43 - x * 0.17)) * Math.min(1, s.soil);
    return { soil: Math.max(0, s.soil + wob), sand: s.sand };
  }

  /** What you'd strike at (x, z), dug down `depth`: 'earth', 'sand' or 'stone'. */
  materialAt(x, z, depth = this.depthAt(x, z)) {
    const s = this.soilAt(x, z);
    return depth + 0.02 >= s.soil ? 'stone' : s.sand ? 'sand' : 'earth';
  }

  /**
   * Digs a load out round (x, z): a round dip `r` in radius (m), `amount`
   * deep at its middle, easing out to nothing at its edge; of `what`
   * ('soil': earth or sand, down to the stone; 'stone': the stone, below the
   * soil). Returns how much it took (m³), 0 if none.
   */
  dig(x, z, r, amount, what) {
    let took = 0;
    const R = r / DIG_CELL;
    const ci = x / DIG_CELL, ck = z / DIG_CELL;
    for (let k = Math.floor(ck - R); k <= Math.ceil(ck + R); k++) {
      for (let i = Math.floor(ci - R); i <= Math.ceil(ci + R); i++) {
        const d = Math.hypot(i - ci, k - ck) / R;
        if (d >= 1) continue;
        // (Deepest in the middle, easing out round its edge; a little rough.)
        const fall = 1 - d * d;
        const want = amount * fall * fall * (0.9 + 0.2 * hash(i, k));
        const was = this.corner(i, k), px = i * DIG_CELL, pz = k * DIG_CELL, soil = this.soilAt(px, pz).soil;
        let to;
        if (what === 'soil') to = Math.min(Math.max(was, soil), was + want);
        else to = was < soil - 0.02 ? was : Math.min(DIG_MAX, was + want);
        to = Math.min(DIG_MAX, to);
        if (to > was + 1e-4) {
          took += (to - was) * DIG_CELL * DIG_CELL;
          this.#set(i, k, to);
        }
      }
    }
    if (took > 0) (this.version++, this.onDig?.(x, z));
    return took;
  }

  /** The tiles changed since last asked (keys), and forgets them. */
  takeChanged() {
    const out = [...this.changed];
    this.changed.clear();
    return out;
  }

  /** The tile's depths (or null), by key. */
  tile(key) {
    return this.tiles.get(key) ?? null;
  }

  /** Saved: each tile's depths in centimetres. */
  /** The tile `key` as it's saved (or sent online): null if nothing's dug in it. */
  tileJSON(key) {
    const t = this.tiles.get(key);
    if (!t) return null;
    const cm = new Int16Array(t.length);
    let any = false;
    for (let n = 0; n < t.length; n++) if ((cm[n] = Math.round(t[n] * 100))) any = true;
    return any ? btoa(String.fromCharCode(...new Uint8Array(cm.buffer))) : null;
  }

  /** A tile as saved (or sent online, someone else's digging): put in place of what was there. */
  putTile(key, b64) {
    try {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const cm = new Int16Array(bytes.buffer), t = new Float32Array(DIG_TILE * DIG_TILE);
      for (let n = 0; n < t.length && n < cm.length; n++) t[n] = cm[n] / 100;
      this.tiles.set(key, t);
      const [ti, tk] = key.split(',').map(Number);
      for (const k of [key, `${ti - 1},${tk}`, `${ti},${tk - 1}`, `${ti - 1},${tk - 1}`]) this.changed.add(k);
      this.version++;
      // (The water round it woken: it may run in now. See WaterSim.dugAt.)
      this.onDig?.((ti + 0.5) * TILE_M, (tk + 0.5) * TILE_M);
    } catch {
      // (A damaged tile: left as it was.)
    }
  }

  toJSON() {
    const out = [];
    for (const key of this.tiles.keys()) {
      const b64 = this.tileJSON(key);
      if (b64) out.push([key, b64]);
    }
    return out;
  }

  load(saved) {
    this.tiles.clear();
    for (const [key, b64] of Array.isArray(saved) ? saved : []) {
      try {
        const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const cm = new Int16Array(bytes.buffer), t = new Float32Array(DIG_TILE * DIG_TILE);
        for (let n = 0; n < t.length && n < cm.length; n++) t[n] = cm[n] / 100;
        this.tiles.set(key, t);
        this.changed.add(key);
      } catch {
        // (A damaged tile: left undug.)
      }
    }
    this.version++;
  }
}
