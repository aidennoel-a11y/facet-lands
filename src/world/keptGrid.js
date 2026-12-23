/*
 * What the land's makers remember of the broad lie of the country (how dry
 * it is within 600 m, how near the mountains, where the jungles lie...),
 * each on a coarse grid: a point of it can take a millisecond to work out,
 * and every builder needs the same ones. So each builder's are handed on to
 * the others with the rivers (see Rivers.takeFresh), and a point is worked
 * out once, not once by every builder. They depend on nothing but the
 * world's seed and the point, so it makes no difference who worked them out.
 */
export class KeptGrid extends Map {
  constructor() {
    super();
    this.newKeys = [];
    this.newValues = [];
  }

  /** A point worked out here (a number, or a short list of them). */
  set(key, value) {
    // (Never asked for: a tool, or a world on its own. Not kept for ever.)
    if (this.newKeys.length > 20000) (this.newKeys.length = 0), (this.newValues.length = 0);
    this.newKeys.push(key);
    this.newValues.push(value);
    return super.set(key, value);
  }
}

export class KeptGrids {
  constructor() {
    this.grids = new Map();
  }

  /** The grid of that name (made the first time it's asked for). */
  get(name) {
    let g = this.grids.get(name);
    if (!g) this.grids.set(name, (g = new KeptGrid()));
    return g;
  }

  /** What's been worked out here since last asked: [[name, keys, values, how many values a point (0: a plain number)]...], or null. */
  takeFresh() {
    let out = null;
    for (const [name, g] of this.grids) {
      if (!g.newKeys.length) continue;
      const n = g.newValues[0].length ?? 0;
      (out ??= []).push([name, Float64Array.from(g.newKeys), Float64Array.from(n ? g.newValues.flat() : g.newValues), n]);
      g.newKeys = [];
      g.newValues = [];
    }
    return out;
  }

  /** Another thread's (from its takeFresh), taken in. */
  share(list) {
    for (const [name, keys, values, n] of list) {
      const g = this.get(name);
      for (let k = 0; k < keys.length; k++) if (!g.has(keys[k])) Map.prototype.set.call(g, keys[k], n ? Array.from(values.subarray(k * n, k * n + n)) : values[k]);
    }
  }
}
