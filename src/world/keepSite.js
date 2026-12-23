import { hash2 } from '../noise/random.js';

export const KEEP_SIZE = 34;

/**
 * The Royal Keep: one in each world, very far out (15 to 20 km from its
 * middle, where you start), on open, dry, fairly level ground (the first of
 * a ring of places round that the land will take). A great castle, its
 * walls whole and too high to climb; in the middle, the great keep, a stair
 * winding up round it to its top, and up there an altar that wants the
 * trophies of all the great beasts (see Game.#offer). Set them all: the end
 * of the long road, and the last chest.
 */
// (Read from the land before its rivers: quick, so far out, where nothing's been worked out yet.)
function keepFits(site, generator, seaLevel) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < 17; k++) {
    const a = (k / 8) * Math.PI * 2, r = k === 16 ? 0 : k < 8 ? site.size : site.size / 2;
    const h = generator.landHeight(site.x + Math.cos(a) * r, site.z + Math.sin(a) * r);
    lo = Math.min(lo, h);
    hi = Math.max(hi, h);
  }
  return lo > seaLevel + 4 && hi - lo < 8 && generator.getMountainness(site.x, site.z) < 0.7;
}
const keeps = new WeakMap();
/** Its site as another thread found it, taken in (so the page needn't: it's a second's work). */
export function primeKeep(generator, site) {
  if (site && !keeps.has(generator)) keeps.set(generator, site);
}
export function keepSite(generator, seaLevel) {
  if (keeps.has(generator)) return keeps.get(generator);
  let found = null, last = null;
  for (let k = 0; k < 64 && !found; k++) {
    const a = hash2(k, 7, generator.seed ^ 0x6ee9) * Math.PI * 2, r = 15000 + 5000 * hash2(k, 8, generator.seed ^ 0x6ee9);
    const site = { x: Math.cos(a) * r, z: Math.sin(a) * r, rot: hash2(k, 9, generator.seed ^ 0x6ee9) * Math.PI * 2, seed: 4242 + k, key: 'keep', kind: 10, size: KEEP_SIZE, keep: true };
    last = site;
    if (keepFits(site, generator, seaLevel)) found = site;
  }
  found ??= last;
  keeps.set(generator, found);
  return found;
}
