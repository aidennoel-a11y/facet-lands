import { AdditiveBlending, Group, LatheGeometry, Mesh, MeshBasicMaterial, NormalBlending, Vector2 } from 'three';

// A flame: soft, glowing teardrops of fire one inside another (a red-orange
// outside, orange through it, a hot pale core low down at its root) and a
// couple of smaller tongues licking up beside them, each stretching,
// swaying and turning on its own as it burns, so it never just pulses.
// For the torches you set down and the one in your hand.

// A teardrop of fire, `h` tall, `r` across at its widest (low down), its root at 0.
function tongue(r, h, sides = 7) {
  const pts = [];
  for (let k = 0; k <= 9; k++) {
    const t = k / 9;
    // (Round at the root, widest a quarter of the way up, drawn out to a point.)
    const w = r * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.55) * 1.0)) * Math.pow(1 - t, 0.35) * (t < 0.04 ? 0.6 : 1);
    pts.push(new Vector2(Math.max(0.0005, w), t * h));
  }
  pts[pts.length - 1].x = 0;
  return new LatheGeometry(pts, sides);
}

const shapes = new Map();
const materials = new Map();
// (The outer layers of the fire a colour of their own, the hot core added on as light: so it reads against a bright background as well as in the dark.)
function material(colour, opacity, additive = false) {
  const key = `${colour}:${opacity}:${additive}`;
  if (!materials.has(key)) materials.set(key, new MeshBasicMaterial({ color: colour, transparent: true, opacity, blending: additive ? AdditiveBlending : NormalBlending, depthWrite: false, fog: false }));
  return materials.get(key);
}

const PALETTES = {
  // (outer, middle, core)
  wood: [0xe8400e, 0xff8c1e, 0xfff0b8],
  coal: [0xffa040, 0xffd890, 0xffffff],
};

/**
 * A flame `size` (1: a torch's, about 0.45 m tall), its root at the
 * group's middle. `update(time, strength)` makes it burn (`strength` 0..1+,
 * how lively: a torch's flicker); `onTop` draws it over everything (a
 * flame held up close, in your hand).
 */
export function createFlame(size = 1, { palette = 'wood', onTop = false } = {}) {
  const key = size.toFixed(3);
  if (!shapes.has(key)) shapes.set(key, { outer: tongue(0.12 * size, 0.46 * size), middle: tongue(0.085 * size, 0.34 * size), core: tongue(0.05 * size, 0.17 * size, 6), side: tongue(0.045 * size, 0.24 * size, 5) });
  const s = shapes.get(key), [o, m, c] = PALETTES[palette] ?? PALETTES.wood;
  const group = new Group();
  // (Drawn outside in, `order` the layer's place: the hotter inner fire over the outer, whichever's nearer.)
  const make = (geometry, colour, opacity, additive = false, order = 1) => {
    const mesh = new Mesh(geometry, onTop ? material(colour, opacity, additive).clone() : material(colour, opacity, additive));
    mesh.renderOrder = (onTop ? 1000 : 10) + order;
    if (onTop) mesh.material.depthTest = false;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const outer = make(s.outer, o, 0.62, false, 1), middle = make(s.middle, m, 0.8, false, 2), core = make(s.core, c, 1, true, 3);
  const sides = [0, 1].map((k) => {
    const t = make(s.side, k ? m : o, 0.6);
    t.position.set((k ? -1 : 1) * 0.05 * size, 0.02 * size, (k ? 0.02 : -0.03) * size);
    return t;
  });
  core.position.y = 0.01 * size;
  const phase = Math.random() * 100;
  return {
    group,
    update(time, strength = 1) {
      const t = time + phase, j = (a, b) => Math.sin(t * a) * Math.sin(t * b + 1.3); // (an uneven flicker: two waves beating)
      const live = 0.8 + 0.2 * strength;
      outer.scale.set(live * (0.92 + 0.1 * j(9.1, 4.3)), live * (0.85 + 0.25 * j(11.7, 6.1) + 0.1 * Math.sin(t * 23)), live * (0.92 + 0.1 * j(8.3, 5.2)));
      outer.rotation.set(0.12 * j(5.3, 2.1), t * 1.7, 0.12 * j(4.7, 2.9));
      middle.scale.set(live * (0.95 + 0.08 * j(10.3, 3.7)), live * (0.88 + 0.22 * j(13.1, 5.3)), live * 0.98);
      middle.rotation.set(0.08 * j(6.1, 3.3), -t * 2.3, 0.08 * j(5.9, 2.2));
      core.scale.setScalar(live * (0.9 + 0.12 * j(17, 7)));
      sides.forEach((sd, k) => {
        // (The tongues come and go: licking up, then falling back to nothing.)
        const lick = Math.max(0, Math.sin(t * (3.1 + k * 1.7) + k * 2));
        sd.scale.set(0.8 + 0.3 * lick, 0.2 + 1.0 * lick * live, 0.8 + 0.3 * lick);
        sd.rotation.z = (k ? 1 : -1) * (0.2 + 0.25 * lick);
      });
    },
  };
}
