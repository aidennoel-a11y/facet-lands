import { BufferAttribute, BufferGeometry } from 'three';
import { simplify } from '../render/simplify.js';
import { treeGeometry } from './trees.js';

/*
 * The heaviest trees with their hidden and hair-thin triangles folded away
 * (see simplify): for the chunks past the ones round you, and for every
 * tree's shadow. How many triangles each keeps was picked by measuring its
 * outline from three sides, at eight centimetres a pixel, against the full
 * one's: two or three pixels in a hundred differ, at most, all along the
 * very edge, less than the shadow maps or the screen can show from there.
 */
const KEEP = {
  sitkaSpruce: 244, youngSitka: 244, sitkaMossy: 244, cedar: 390, cedarMossy: 390, hemlock: 390, hemlockMossy: 390,
  alder: 172, silverBirch: 172, birch: 138, aspen: 112, krummholz: 380, cactus: 112, appleTree: 136,
  monsoonTree: 178, monsoonSal: 170, monsoonFig: 336, monsoonFlame: 340, monsoonMango: 170, redwood: 208,
  raspberryBush: 150, blueberryBush: 132, pricklyPear: 210, bloomCactus: 290, jungleGiant: 300, jungleCanopy: 210,
};
const made = new Map();

/** A tree's plain shape, or null where the one it has is as light as it can be. `far`: as treeGeometry's. */
export function plainTree(type, bare, far = false) {
  const from = treeGeometry(type, bare, far), keep = KEEP[type];
  // (Bare in winter, its boughs all showing: left whole.)
  if (!keep || from !== treeGeometry(type, false, far) || from.attributes.position.count / 3 < keep * 1.2) return null;
  if (!made.has(from)) made.set(from, build(from, keep));
  return made.get(from);
}

function build(from, keep) {
  const { positions, colors, sources } = simplify(from, keep, true);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  g.computeVertexNormals();
  // (Everything else each corner carries, for the wind and the seasons: as the corner it was had it.)
  for (const [name, a] of Object.entries(from.attributes)) {
    if (g.attributes[name]) continue;
    const out = new a.array.constructor(sources.length * a.itemSize);
    for (let k = 0; k < sources.length; k++) for (let c = 0; c < a.itemSize; c++) out[k * a.itemSize + c] = a.array[sources[k] * a.itemSize + c];
    g.setAttribute(name, new BufferAttribute(out, a.itemSize, a.normalized));
  }
  g.userData = { ...from.userData, plain: true };
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
