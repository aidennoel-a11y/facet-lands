// The lava in the volcanic caves now and then surges up its banks: first
// its crust cracks open and glows (a warning), then it swells up over the
// low rock round it for a few seconds and sinks back. Not every time: some
// swells only crack it. Smooth over the land (a slow wave rolling across a
// lake, never a step between one part of it and the next) and the same here
// as in the lava's shader (see CaveLayer), so what you see is what burns.

/** The time (s) the caves run on: the lava's shimmer, the fish, the surges. Set each frame (see CaveLayer.updateCaveLife). */
export const caveTime = { value: 0 };

/** How far (m) a full surge lifts the lava. */
export const SURGE_RISE = 0.7;

const W1 = (Math.PI * 2) / 75, W2 = (Math.PI * 2) / 230;
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The swell at (x, z), -1..1 (see surgeAt). */
function swell(x, z, t) {
  const a = Math.sin(t * W1 + x * 0.013 + z * 0.011 + Math.sin(x * 0.004 - z * 0.005) * 3);
  const g = 0.5 + 0.5 * Math.sin(t * W2 + x * 0.007 - z * 0.009 + 1.7);
  return a * (0.6 + 0.4 * g);
}

/** { crack (0..1: the crust cracking, glowing), rise (m: how far the lava's up) } at (x, z), time t. */
export function surgeAt(x, z, t = caveTime.value) {
  const s = swell(x, z, t);
  return { crack: smooth(0.45, 0.85, s), rise: smooth(0.8, 0.98, s) * SURGE_RISE };
}

/** The same in GLSL (uCaveTime the time): vec2(crack, rise in m). */
export const SURGE_GLSL = `
vec2 lavaSurge(vec2 p, float t) {
  float a = sin(t * ${W1.toFixed(6)} + p.x * 0.013 + p.y * 0.011 + sin(p.x * 0.004 - p.y * 0.005) * 3.0);
  float g = 0.5 + 0.5 * sin(t * ${W2.toFixed(6)} + p.x * 0.007 - p.y * 0.009 + 1.7);
  float s = a * (0.6 + 0.4 * g);
  return vec2(smoothstep(0.45, 0.85, s), smoothstep(0.8, 0.98, s) * ${SURGE_RISE.toFixed(2)});
}`;
