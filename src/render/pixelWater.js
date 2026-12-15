/**
 * The water's pixelated look (all of it: the sea, the lakes, the rivers and
 * the water you let run, see SimWaterLayer): close to, its surface broken up
 * into little squares half a metre across, each its own shade and shimmering
 * slowly on its own, the light glancing off each as a flat facet, in keeping
 * with the land's facets. Fading back to smooth water further off, where the
 * squares would only crawl.
 *
 * `wp`: the GLSL expression for the point's world x, z.
 */
export const PIXEL_CELL = 0.5;
export const pixelNear = `(1.0 - smoothstep(35.0, 110.0, length(vViewPosition)))`;
/** Where a ripple's to be sampled: the middle of its square, close to. */
export const pixelSnap = (wp) => `mix(${wp}, floor(${wp} / ${PIXEL_CELL.toFixed(2)}) * ${PIXEL_CELL.toFixed(2)} + ${(PIXEL_CELL / 2).toFixed(2)}, ${pixelNear})`;
/** Each square its own shade, shimmering. (Needs uTime.) */
export const pixelShade = (wp) => /* glsl */ `{
  vec2 pc = floor(${wp} / ${PIXEL_CELL.toFixed(2)});
  float ph = fract(sin(dot(pc, vec2(127.1, 311.7))) * 43758.5453);
  float pshim = 0.91 + 0.09 * sin(pc.x * 1.15 + uTime * 1.7 + ph * 6.0) * sin(pc.y * 0.95 - uTime * 1.3);
  gl_FragColor.rgb *= mix(1.0, pshim * (0.93 + 0.14 * ph), ${pixelNear});
}`;
