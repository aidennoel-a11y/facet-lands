// The big map's tiles kept between visits (in the browser's IndexedDB), for each world: once a
// stretch of the map has been worked out it opens at once ever after, even after a reload. (If
// the browser won't keep them, e.g. in a private window, nothing's kept and tiles are worked
// out as before.) See BiomeMap.

const DB = 'facet-lands-map';
const STORE = 'tiles';
const CAP = 3000; // tiles kept in all (about 20 KB each), the oldest let go past that
// (Bumped whenever the map's pictures change, so old ones aren't shown.)
export const MAP_LOOK = 'v342';

export class MapCache {
  constructor() {
    this.puts = 0;
    this.db = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => {
          const store = req.result.createObjectStore(STORE);
          store.createIndex('t', 't');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  /**
   * Every tile kept for one world, read in all at once (one read, not one a tile: the browser's
   * store answers slowly while the land's loading), as a Map: "scale:tx:tz" -> { labels, shade, rgb }.
   */
  async load(seed) {
    const db = await this.db;
    if (!db) return new Map();
    return new Promise((resolve) => {
      try {
        const store = db.transaction(STORE).objectStore(STORE);
        const range = IDBKeyRange.bound(`${MAP_LOOK}|${seed}|`, `${MAP_LOOK}|${seed}|\uffff`);
        const keys = store.getAllKeys(range), values = store.getAll(range);
        values.onsuccess = () => {
          const out = new Map(), cut = `${MAP_LOOK}|${seed}|`.length;
          keys.result.forEach((k, i) => out.set(k.slice(cut), values.result[i]));
          resolve(out);
        };
        values.onerror = () => resolve(new Map());
      } catch {
        resolve(new Map());
      }
    });
  }

  /** Keeps a tile for a world (written a few seconds later, with any others, in one go). */
  put(seed, key, { labels, shade, rgb }) {
    (this.queue ??= []).push([`${MAP_LOOK}|${seed}|${key}`, { t: Date.now(), labels, shade, rgb }]);
    this.flushing ??= setTimeout(() => this.#flush(), 3000);
  }

  async #flush() {
    this.flushing = null;
    const list = this.queue ?? [];
    this.queue = [];
    const db = await this.db;
    if (!db || !list.length) return;
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      for (const [k, v] of list) store.put(v, k);
    } catch {
      return;
    }
    this.puts += list.length;
    if (this.puts > 200) (this.puts = 0), this.#trim(db);
  }

  // (Past the cap, the tiles kept longest ago let go.)
  #trim(db) {
    try {
      const store = db.transaction(STORE, 'readwrite').objectStore(STORE);
      const count = store.count();
      count.onsuccess = () => {
        let extra = count.result - CAP * 0.9;
        if (extra <= 0 || count.result <= CAP) return;
        const cursor = store.index('t').openCursor();
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c || extra-- <= 0) return;
          c.delete();
          c.continue();
        };
      };
    } catch {}
  }
}
