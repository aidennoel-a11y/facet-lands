import { BackSide, DoubleSide } from 'three';

/**
 * three.js keeps one shader to a material, and works out afresh which one it needs (and sends all
 * the material's settings over again) whenever the material is drawn a different way from the
 * last time. Two things here made that happen some ninety times a frame, for the same handful of
 * shaders every time:
 *  - See-through things seen from both sides (the leaves, the water) are drawn in two goes, back
 *    faces then front: three.js turns the material to one side, marks it changed, draws, turns it
 *    to the other, marks it changed again, draws.
 *  - A material shared by things drawn many to a draw (a chunk's trees of a kind, its stones) and
 *    by things drawn one by one (a felled tree, a stone in your hand), or by many-to-a-draw ones
 *    with their own colours and without: drawn one way, then the other, then back.
 *
 * Here each such material gets a copy for each other way it's drawn, made once and kept, and
 * that's what's drawn: the very same shaders three.js made for each way (a copy's are the ones the
 * material had that way), in the same order, so nothing looks any different; only the working out
 * again is gone. A copy follows its material: its shader hooks (looked up afresh, so later ones
 * count too) and its settings (colour, opacity, wireframe, side...) as they are at each drawing.
 *
 * `installDrawVariants` once, with the renderer; `scanTwoSided(scene)` now and then (every couple
 * of seconds), to find the see-through two-sided materials (till then they're drawn the old way).
 */
export const drawVariantsOn = { value: true }; // (off only to compare, in tests)
const twoSided = new WeakSet();
const home = new WeakMap(); // material -> the way it was first drawn
const variants = new WeakMap(); // material -> Map(way -> its copy)

// (Settings a material's drawing reads that could change after it's made.)
const PLAIN = ['side', 'opacity', 'alphaTest', 'wireframe', 'wireframeLinewidth', 'depthWrite', 'depthTest', 'depthFunc', 'transparent', 'blending', 'blendSrc', 'blendDst', 'blendEquation', 'colorWrite', 'shininess', 'reflectivity', 'refractionRatio', 'emissiveIntensity', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'map', 'alphaMap', 'envMap', 'lightMap', 'aoMap', 'specularMap', 'emissiveMap', 'bumpMap', 'normalMap', 'displacementMap', 'displacementScale', 'displacementBias', 'clippingPlanes', 'clipShadows', 'visible', 'depthPacking'];
// (And those that change which shader it needs.)
const SHADER = ['vertexColors', 'flatShading', 'fog', 'toneMapped', 'dithering', 'premultipliedAlpha', 'alphaToCoverage'];
const COLOURS = ['color', 'emissive', 'specular'];

function copyOf(material) {
  // (Its userData left behind while it's copied: it may hold what can't be copied.)
  const userData = material.userData;
  material.userData = {};
  let copy;
  try {
    copy = material.clone();
  } finally {
    material.userData = userData;
  }
  copy.onBeforeCompile = (shader, renderer) => material.onBeforeCompile?.call(material, shader, renderer);
  copy.customProgramCacheKey = () => (material.customProgramCacheKey ? material.customProgramCacheKey() : '');
  if (material.defines) copy.defines = material.defines;
  copy.userData.variantOf = material;
  return copy;
}

function follow(copy, material) {
  for (const k of PLAIN) if (copy[k] !== material[k]) copy[k] = material[k];
  let changed = false;
  for (const k of SHADER) if (copy[k] !== material[k]) (copy[k] = material[k]), (changed = true);
  for (const k of COLOURS) if (material[k] && copy[k] && !copy[k].equals(material[k])) copy[k].copy(material[k]);
  if (changed) copy.needsUpdate = true;
}

/** Puts the copies in (see above). */
export function installDrawVariants(renderer) {
  const draw = renderer.renderBufferDirect.bind(renderer);
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    if (material && drawVariantsOn.value && !material.isShaderMaterial) {
      // (How it's drawn: one by one, many to a draw, many with their own colours; and for a
      // see-through two-sided one, which of its two goes.)
      const many = object.isInstancedMesh ? (object.instanceColor ? 2 : 1) : 0;
      const goes = twoSided.has(material) && material.side !== DoubleSide;
      const way = goes ? (material.side === BackSide ? 3 : 6) + many : many;
      let first = home.get(material);
      if (first === undefined && !goes) home.set(material, (first = way));
      if (way !== first) {
        let list = variants.get(material);
        if (!list) variants.set(material, (list = new Map()));
        let copy = list.get(way);
        if (!copy) list.set(way, (copy = copyOf(material)));
        follow(copy, material);
        material = copy;
      }
    }
    return draw(camera, scene, geometry, material, object, group);
  };
}

/** Finds the see-through, two-sided materials in the scene (ordinary ones, not shader materials). */
export function scanTwoSided(scene) {
  scene.traverse((o) => {
    const m = o.material;
    if (!m) return;
    for (const material of Array.isArray(m) ? m : [m]) {
      if (material.transparent && material.side === DoubleSide && !material.forceSinglePass && !material.isShaderMaterial && !material.userData?.fadeOf) twoSided.add(material);
    }
  });
}
