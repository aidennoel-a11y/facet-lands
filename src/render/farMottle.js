/**
 * The far ground mottled like the near ground. Near you the land's faces are 2 m across, each a
 * shade lighter or darker than the next (see ChunkMesher's pushTri), and that patchwork is what
 * makes the ground look like ground. Far off the faces are 16 to 32 m across, so the same shading
 * makes big flat patches, and the far land looks smoother than the near. (Near, each face's own tilt
 * to the light varies it too, more than its shade.) Here the far ground (past
 * about 450 m; nothing nearer changes) gets the same light-and-dark faceting again, finer: little
 * triangles 8 m across, 16 m past a kilometre and a half, 13% lighter or darker at most (as the
 * near faces look, light and shade together), fixed to the land so they never swim as
 * you move, and only where they're at least a few pixels across (where they'd be smaller, they'd
 * shimmer, so they fade away: on flat land seen edge-on far off, for one).
 */
export const farMottle = { value: 1 }; // (how strongly: 0 for none, for comparing)

export function addFarMottle(material) {
  const previous = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    previous?.call(material, shader, renderer);
    shader.uniforms.uFarMottle = farMottle;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMottleXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMottleXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vMottleXZ;\nuniform float uFarMottle;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          vec2 mw = fwidth(vMottleXZ);
          float metresPerPixel = max(sqrt(mw.x * mw.y), 1e-4); // (a cell's size on screen, both ways taken together)
          float dist = distance(vMottleXZ, cameraPosition.xz);
          float on = uFarMottle * smoothstep(450.0, 700.0, dist), coarse = smoothstep(1100.0, 1600.0, dist);
          float shade = 0.0;
          // (Nearer than 450 m, none: nothing worked out for the near ground at all.)
          if (on > 0.0) for (int k = 0; k < 2; k++) {
            float size = k == 0 ? 8.0 : 16.0, part = k == 0 ? 1.0 - coarse : coarse;
            // (Only where a cell is two to four pixels across or more.)
            float sharp = smoothstep(2.0, 4.0, size / metresPerPixel);
            vec2 p = vMottleXZ / size, cell = floor(p), f = p - cell;
            float half_ = step(f.y, f.x); // (each square cell two triangles, like the land's own)
            float h = fract(sin(dot(cell + half_ * vec2(0.37, 0.71), vec2(12.9898, 78.233))) * 43758.5453);
            shade += part * sharp * (h - 0.5) * 0.26; // (as the near faces look, their shading and their light together: 0.87 to 1.13)
          }
          diffuseColor.rgb *= 1.0 + on * shade;
        }`,
      );
  };
  const previousKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${previousKey ? previousKey() : ''}|farMottle`;
  return material;
}
