/**
 * The water's faceted look (all of it: the sea, the lakes, the rivers and the
 * real water round you, see RealWater): close to, its surface broken up into
 * little triangles (squares of `PIXEL_CELL`, each cut corner to corner, which
 * way by a hash, as the land's are), each its own shade and shimmering slowly
 * on its own, the light glancing off each as a flat facet, in keeping with the
 * land's facets. Fading back to smooth water further off, where they'd only
 * crawl.
 *
 * `wp`: the GLSL expression for the point's world x, z. TRI_GLSL must be in
 * the shader (with the other functions) for these.
 */
export const PIXEL_CELL = 0.6;
export const pixelNear = `(1.0 - smoothstep(35.0, 110.0, length(vViewPosition)))`;
export const TRI_GLSL = /* glsl */ `
// The middle of the little triangle (x, z) is in: see pixelWater.
vec2 triCentre(vec2 p) {
  vec2 q = p / ${PIXEL_CELL.toFixed(2)}, c = floor(q), f = q - c;
  bool flip = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453) > 0.5;
  vec2 m = flip ? (f.x + f.y < 1.0 ? vec2(1.0 / 3.0) : vec2(2.0 / 3.0)) : (f.x > f.y ? vec2(2.0 / 3.0, 1.0 / 3.0) : vec2(1.0 / 3.0, 2.0 / 3.0));
  return (c + m) * ${PIXEL_CELL.toFixed(2)};
}`;
/** Where a ripple's to be sampled: the middle of its triangle, close to. */
export const pixelSnap = (wp) => `mix(${wp}, triCentre(${wp}), ${pixelNear})`;
/** Each triangle its own shade, shimmering. (Needs uTime.) */
export const pixelShade = (wp) => /* glsl */ `{
  vec2 pc = triCentre(${wp}) * 3.0;
  float ph = fract(sin(dot(pc, vec2(127.1, 311.7))) * 43758.5453);
  float pshim = 0.91 + 0.09 * sin(pc.x * 0.7 + uTime * 1.7 + ph * 6.0) * sin(pc.y * 0.6 - uTime * 1.3);
  gl_FragColor.rgb *= mix(1.0, pshim * (0.93 + 0.14 * ph), ${pixelNear});
}`;
