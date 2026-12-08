/**
 * Firelight on water: a torch, a campfire, a lantern near the water lights
 * its surface (a warm pool on it, faint) and is mirrored in it (a bright,
 * rippling glint where the light bounces up to your eye). Added on top of
 * the water's own colour, after the sky's reflection has been mixed in
 * (which would otherwise wash the fire's light out). Needs `normal` (the
 * surface's, view space) and `vViewPosition`, as three's Phong shader has
 * them. GLSL, for a fragment shader.
 */
export const TORCH_GLINT = /* glsl */ `
  #if NUM_POINT_LIGHTS > 0
  {
    vec3 Vt = normalize(vViewPosition), here = -vViewPosition, fire = vec3(0.0);
    // (A plain loop, not unrolled: three's unrolling repeats the body without
    // its braces, so the names in it would clash with two lights or more.)
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      vec3 toL = pointLights[i].position - here;
      float dl = length(toL);
      float att = getDistanceAttenuation(dl, pointLights[i].distance, pointLights[i].decay);
      vec3 L = toL / max(dl, 1e-3);
      float spec = pow(max(dot(normal, normalize(L + Vt)), 0.0), 60.0);
      fire += pointLights[i].color * att * (0.01 * max(dot(normal, L), 0.0) + 0.18 * spec);
    }
    gl_FragColor.rgb += fire;
    gl_FragColor.a = max(gl_FragColor.a, min(1.0, dot(fire, vec3(0.33))));
  }
  #endif
`;

/**
 * How much light there is on the water (0 a black night .. 1 broad day), for
 * what's drawn on it in colours of its own, not lit by three's lights: foam,
 * ice, a splash's rings, the swash. Without it they'd shine white on a night
 * with no moon. Set each frame (see main).
 */
export const waterLit = { value: 1 };

/**
 * Frozen water's look (GLSL: `iceColour(worldXZ, lit)`): dull grey-blue ice,
 * clearer and darker where the wind swept it bare, fine cracks running across
 * it, and drifts of snow lying on it in patches; all as lit as the day is
 * (`lit`, see waterLit), so it never glares on an overcast day.
 */
export const ICE_GLSL = /* glsl */ `
  float iceHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float iceNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(iceHash(i), iceHash(i + vec2(1.0, 0.0)), f.x), mix(iceHash(i + vec2(0.0, 1.0)), iceHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec3 iceColour(vec2 q, float lit) {
    float big = iceNoise(q * 0.05), mid = iceNoise(q * 0.21 + 7.0), fine = iceNoise(q * 1.6 - 3.0);
    vec3 ice = mix(vec3(0.3, 0.4, 0.48), vec3(0.47, 0.56, 0.62), smoothstep(0.25, 0.75, mid));
    ice *= 0.92 + 0.12 * fine;
    // (Cracks: thin dark lines where a slow noise crosses its middle, here and there.)
    float cr = abs(iceNoise(q * 0.38 + 13.0) - 0.5), cr2 = abs(iceNoise(q * 0.9 - 21.0) - 0.5);
    float crack = (1.0 - smoothstep(0.0, 0.02, cr)) * smoothstep(0.35, 0.65, iceNoise(q * 0.08 + 5.0)) + 0.6 * (1.0 - smoothstep(0.0, 0.012, cr2)) * smoothstep(0.5, 0.8, big);
    ice = mix(ice, vec3(0.24, 0.31, 0.37), min(1.0, crack) * 0.55);
    // (Snow drifted onto it: in soft patches, thinner at their edges.)
    float snow = smoothstep(0.55, 0.8, big * 0.6 + mid * 0.3 + fine * 0.1);
    vec3 drift = vec3(0.8, 0.83, 0.86) * (0.94 + 0.08 * fine);
    return mix(ice, drift, snow) * lit;
  }
`;
