/**
 * The land itself kept from one visit to the next: each chunk as its builder
 * made it (its ground, trees, grass, rocks, water), in the browser's own
 * store (IndexedDB). Reading one back takes a few milliseconds, making it
 * again up to a second or more; so a world you've been in comes up where
 * you left it nearly at once, and land you walk back into needs no building.
 *
 * Only what the builders make from the seed is kept: nothing you've done to
 * the world (that's in its save). Each is kept under what it depends on: the
 * code that makes it (LAND, worked out when the game's built: see
 * vite.config.js), the settings that shape it, the seed, and which chunk at
 * which detail. When any of those is different, it's simply made afresh.
 *
 * The page keeps the list (what's there, and letting go of the oldest past
 * CAP); the builders read and write the chunks (see chunkWorker). Where
 * there's no store (a private window, say) nothing's kept, and all's as it was.
 */
const DB = 'facet-lands-land', CHUNKS = 'chunks', LIST = 'list';
const CAP = 260e6; // bytes in all: about two places' worth, everything to the horizon
export const LAND = typeof __LAND_ID__ === 'undefined' ? null : __LAND_ID__;

let opening = null, opened = null;
function open() {
  return (opening ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(CHUNKS);
        req.result.createObjectStore(LIST);
      };
      req.onsuccess = () => {
        // (Another tab with a newer game, wanting to change it: out of its way.)
        req.result.onversionchange = () => (req.result.close(), (opened = null), (opening = Promise.resolve(null)));
        resolve((opened = req.result));
      };
      req.onerror = req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

// The settings that make no difference to what the builders make.
const NOT_LAND = new Set(['seed', 'viewDistance', 'chunkBuildBudgetMs', 'shadowExtent', 'shadowMapSize', 'grassFade', 'farGrassFade', 'groundTile', 'farTreeMidLod', 'farTreeDetailLod']);

/** What a world's chunks are kept under: the code, the settings and the seed. */
export function landKey(seed, config) {
  const text = JSON.stringify(config, (k, v) => (NOT_LAND.has(k) ? undefined : v));
  let h = 0x811c9dc5, g = 5381;
  for (let i = 0; i < text.length; i++) (h = Math.imul(h ^ text.charCodeAt(i), 16777619)), (g = (Math.imul(g, 33) + text.charCodeAt(i)) | 0);
  return `${LAND}|${(h >>> 0).toString(36)}${(g >>> 0).toString(36)}|${seed}|`;
}

/** The chunks kept for a world (the ends of their keys), and the oldest of everything let go of past CAP. For the page, as a world starts. */
export async function keptLand(world) {
  const db = LAND && typeof indexedDB !== 'undefined' ? await open() : null;
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const store = db.transaction(LIST).objectStore(LIST), keys = store.getAllKeys(), values = store.getAll();
      values.onerror = () => resolve(null);
      values.onsuccess = () => {
        const here = new Set(), all = [];
        let bytes = 0;
        keys.result.forEach((k, i) => {
          const [n, at] = values.result[i], old = !k.startsWith(`${LAND}|`);
          if (!old) bytes += n;
          all.push([k, old ? 0 : at, n]);
        });
        // (Other code's first, then whatever was looked at longest ago.)
        all.sort((a, b) => a[1] - b[1]);
        const gone = [];
        for (const [k, at, n] of all) {
          if (at === 0 || bytes > CAP) {
            gone.push(k);
            if (at) bytes -= n;
          } else if (k.startsWith(world)) here.add(k.slice(world.length));
        }
        if (gone.length) forget(db, gone);
        resolve(here);
      };
    } catch {
      resolve(null);
    }
  });
}

function forget(db, keys) {
  try {
    const tx = db.transaction([CHUNKS, LIST], 'readwrite'), a = tx.objectStore(CHUNKS), b = tx.objectStore(LIST);
    for (const k of keys) a.delete(k), b.delete(k);
    tx.onerror = tx.onabort = () => {};
  } catch {
    // (next time, then)
  }
}

/** A chunk as it was made, or null. (For the builders.) */
export async function readChunk(key) {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const get = db.transaction(CHUNKS).objectStore(CHUNKS).get(key);
      get.onsuccess = () => {
        resolve(get.result ?? null);
        if (get.result) list(db, key, get.result.bytes ?? 0);
      };
      get.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

// (Noted as looked at just now, so the places you go to stay kept; a few at a time.)
let looked = [];
function list(db, key, bytes) {
  looked.push([key, bytes]);
  if (looked.length > 1) return;
  setTimeout(() => {
    const batch = looked;
    looked = [];
    try {
      const store = db.transaction(LIST, 'readwrite', { durability: 'relaxed' }).objectStore(LIST);
      for (const [k, n] of batch) store.put([n, Date.now()], k);
    } catch {
      // (no matter)
    }
  }, 3000);
}

const size = (o) => {
  if (o === null || typeof o !== 'object') return 8;
  if (ArrayBuffer.isView(o)) return o.byteLength;
  let n = 0;
  for (const k in o) n += size(o[k]);
  return n;
};

let written = 0; // (bytes, by this builder, since the store was last looked over)
/** Keeps a chunk (copied here and now, so call it before the chunk's sent on, which takes what it's made of with it). */
export function keepChunk(key, made) {
  const db = opened;
  if (!db) return void open(); // (not open yet: the next one, then)
  try {
    const bytes = size(made), tx = db.transaction([CHUNKS, LIST], 'readwrite', { durability: 'relaxed' });
    tx.objectStore(CHUNKS).put({ made, bytes }, key);
    tx.objectStore(LIST).put([bytes, Date.now()], key);
    tx.onerror = tx.onabort = () => {}; // (no room: made again next time)
    // (On a long walk it adds up: past CAP, the oldest let go of as you go.)
    if ((written += bytes) > 20e6) (written = 0), setTimeout(() => keptLand(''), 1000);
  } catch {
    // (made again next time)
  }
}
