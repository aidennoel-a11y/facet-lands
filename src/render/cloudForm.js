import { BufferAttribute, InstancedBufferAttribute } from 'three';

/**
 * Clouds forming and dissolving a puff at a time, as real ones do: each puff
 * of a cloud (or of a field of altocumulus) swelling into being at its own
 * moment, from its own middle, not the whole cloud grown out of one point.
 *
 * markPuff tags a puff's geometry (before the puffs are merged into one
 * cloud) with its middle and a random moment; addForming has a material
 * scale each puff about its middle by `aForm`, the instance's formed-ness
 * (0..1, an instanced attribute: see formAttribute).
 */
export function markPuff(geometry, centre, seed) {
  const n = geometry.attributes.position.count;
  const c = new Float32Array(n * 3), s = new Float32Array(n).fill(seed);
  for (let k = 0; k < n; k++) c.set(centre, k * 3);
  geometry.setAttribute('aCentre', new BufferAttribute(c, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(s, 1));
  return geometry;
}

/** The instanced `aForm` for a mesh of `count` clouds (all formed, to start). */
export function formAttribute(geometry, count) {
  const a = new InstancedBufferAttribute(new Float32Array(count).fill(1), 1);
  geometry.setAttribute('aForm', a);
  return a;
}

export function addForming(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aCentre;\nattribute float aSeed;\nattribute float aForm;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // (Each puff in its own time: the first ones as it starts to form, the last as it's nearly whole.)
        float fg = clamp((aForm - aSeed * 0.7) / 0.3, 0.0, 1.0);
        fg = fg * fg * (3.0 - 2.0 * fg);
        transformed = aCentre + (transformed - aCentre) * fg;`,
      );
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${key ? key() : ''}|forming`;
  return material;
}
