import { BufferAttribute, Color, Group, Vector3, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashSeed, mulberry32 } from '../noise/random.js';
import { addForming, formAttribute, markPuff } from '../render/cloudForm.js';

/**
 * The other kinds of cloud, at their own heights in the sky, each with the
 * weather it goes with (the low cumulus are Clouds'):
 *
 *  - cirrus: high, thin, white streaks and mares' tails, a kilometre and
 *    more up; out in fair weather, and thickening as a change comes;
 *  - altocumulus: a mackerel sky, fields of small puffs in rows, half a
 *    kilometre up; in a partly cloudy sky, gone in a storm;
 *  - cumulonimbus: towering thunderheads, dark at the foot and boiling
 *    white up to a flat anvil spread downwind; out where a storm is, or
 *    coming (seen on the horizon);
 *  - nimbostratus: a low, flat, grey deck of rain cloud, thickening as the
 *    rain sets in, hiding the clouds above it.
 *
 * Each layer drifts with the wind (the higher, the quicker), wrapped round
 * you as the cumulus are, fading out towards its edge; drawn without the
 * fog (they're far above it), hazed into the sky with distance instead.
 */

const WHITE = new Color(0xffffff);
const FAR = { value: 3000 }; // (the camera's far plane, for the fade: set each frame)
const tint = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

// The puffs merged into one cloud, each tagged with its middle and the moment it forms (see
// cloudForm): `when(centre)` for that moment, 0 first .. 1 last (by default, any time).
function mergePuffs(parts, rand, when = () => rand()) {
  for (const p of parts) {
    p.computeBoundingBox();
    const c = p.boundingBox.getCenter(new Vector3());
    markPuff(p, [c.x, c.y, c.z], Math.min(1, Math.max(0, when(c))));
  }
  return mergeGeometries(parts);
}

function colourBy(g, low, high, bend = 0.7, vary = 0.08, rand = Math.random) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, pos = g.attributes.position, colors = new Float32Array(pos.count * 3), c = new Color();
  for (let f = 0; f < pos.count; f += 3) {
    const cy = (pos.getY(f) + pos.getY(f + 1) + pos.getY(f + 2)) / 3;
    c.copy(low).lerp(high, Math.pow((cy - min.y) / Math.max(1e-3, max.y - min.y), bend)).multiplyScalar(1 - vary / 2 + rand() * vary);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (f + k) * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  return g;
}

function puff(r, rand, flat = 0.3, detail = 0) {
  const g = new IcosahedronGeometry(r, detail);
  const pos = g.attributes.position;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    const s = 0.85 + (h - Math.floor(h)) * 0.3;
    pos.setXYZ(k, x * s, Math.max(y * s, -r * flat), z * s);
  }
  g.deleteAttribute('uv');
  return g;
}

// Cirrus: a few long, thin, curving streaks, frayed at the ends, side by side.
function cirrusGeometry(rand) {
  const parts = [];
  const n = 9 + Math.floor(rand() * 7); // (a broad sheet of streaks)
  for (let i = 0; i < n; i++) {
    const len = 300 + rand() * 450, segs = 9, off = (rand() - 0.5) * 520, curl = (rand() - 0.5) * 0.22; // (all lying much the one way, in a sheet)
    for (let k = 0; k < segs; k++) {
      const t = k / (segs - 1), w = Math.sin(Math.PI * (0.1 + 0.8 * t)); // (fraying thin at each end)
      const g = new IcosahedronGeometry(1, 0);
      g.deleteAttribute('uv');
      g.scale((len / segs) * 1.6, 1.5 + 1.5 * w, 4 + 9 * w); // (overlapping, one long unbroken wisp)
      g.rotateY(curl * (t - 0.5));
      g.translate((t - 0.5) * len, (rand() - 0.5) * 6, off + curl * 120 * (t - 0.5) * (t - 0.5) * 4);
      parts.push(g);
    }
  }
  return colourBy(mergePuffs(parts, rand), new Color(0xe6ecf4), WHITE, 1, 0.04, rand);
}

// Altocumulus: a broad field of small rounded puffs, as real ones are: no
// rows, a loose scatter, crowded and merging in places, thinning and broken
// open in others, some clumped two or three together; ragged at its edge.
function altoGeometry(rand) {
  const parts = [];
  const W = 1500, D = 1300, cell = 58;
  const lump = (x, z) => Math.sin(x * 0.004 + rand.k1) * Math.cos(z * 0.0035 + rand.k2) + 0.6 * Math.sin((x + z) * 0.009 + rand.k3);
  rand.k1 = rand() * 6; rand.k2 = rand() * 6; rand.k3 = rand() * 6;
  for (let z = -D / 2; z < D / 2; z += cell) {
    for (let x = -W / 2; x < W / 2; x += cell) {
      const px = x + (rand() - 0.5) * cell * 1.1, pz = z + (rand() - 0.5) * cell * 1.1;
      // (Thicker where the field's lumped up, holes where it's thin; fading out ragged at the edge.)
      const edge = Math.min(1, (W / 2 - Math.abs(px)) / 260, (D / 2 - Math.abs(pz)) / 260);
      const dense = 0.5 + 0.35 * lump(px, pz);
      if (rand() > dense * Math.max(0, edge)) continue;
      const n = rand() < 0.3 ? 2 + Math.floor(rand() * 2) : 1;
      for (let k = 0; k < n; k++) {
        const r = (11 + rand() * 14) * (0.6 + 0.4 * Math.max(0, edge)) * (0.8 + 0.3 * dense);
        const g = puff(r, rand, 0.35);
        g.scale(1.15 + rand() * 0.5, 0.55 + rand() * 0.2, 0.9 + rand() * 0.4);
        g.rotateY(rand() * Math.PI);
        g.translate(px + (rand() - 0.5) * r * 1.6 * (k ? 1 : 0), (rand() - 0.5) * 14, pz + (rand() - 0.5) * r * 1.6 * (k ? 1 : 0));
        parts.push(g);
      }
    }
  }
  const g = mergePuffs(parts, rand); // (puffs gathering here and there all over the field)
  g.computeVertexNormals();
  return colourBy(g, new Color(0xc4ccda), WHITE, 0.6, 0.06, rand);
}

// Cumulonimbus: a great tower of boiling puffs, dark at its foot, up to a
// flat, wide anvil sheared out downwind (+x).
function towerGeometry(rand) {
  const parts = [];
  const H = 900 + rand() * 400;
  // (The column: broad, boiling, swelling as it climbs, leaning a little downwind.)
  for (let y = 0; y < H; y += 80) {
    const t = y / H, r = 230 + 120 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 1.1)) + rand() * 40;
    for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2, d = r * 0.5 * rand();
      const g = puff(r * (0.5 + 0.25 * rand()), rand, y === 0 ? 0.2 : 0.7, 1); // (a flat, dark base)
      g.translate(Math.cos(a) * d + t * 140, y + (rand() - 0.5) * 40, Math.sin(a) * d);
      parts.push(g);
    }
  }
  // (The anvil: where it meets the ceiling of the sky, the cloud spreads out flat, a great lumpy
  // sheet sheared far out downwind, thick over the tower and thinning to its edge.)
  for (let k = 0; k < 26; k++) {
    const u = rand(), a = (rand() - 0.5) * Math.PI * 1.3;
    const reach = 200 + u * 750, side = Math.sin(a) * reach * 0.55;
    const g = puff(150 + 90 * (1 - u) + rand() * 40, rand, 0.4, 1);
    g.scale(1.3, 0.32 * (1 - 0.5 * u), 1);
    g.translate(140 + Math.cos(a) * reach * 0.8, H - 30 + (rand() - 0.5) * 30 - u * 20, side);
    parts.push(g);
  }
  // (Building up from its base, as a thunderhead does, the anvil spreading out last.)
  const g = mergePuffs(parts.map((p) => (p.index ? p.toNonIndexed() : p)), rand, (c) => c.y / (H + 60) + (rand() - 0.5) * 0.15);
  g.computeVertexNormals();
  return colourBy(g, new Color(0x2c323c), new Color(0xf6f8fb), 1.1, 0.07, rand);
}

// Nimbostratus: a broad, flat, lumpy-bottomed slab of grey rain cloud.
function deckGeometry(rand) {
  const parts = [];
  // (Many soft rounded billows run together, not a few great slabs.)
  for (let j = -3; j <= 3; j++) {
    for (let i = -3; i <= 3; i++) {
      const g = puff(85 + rand() * 35, rand, 0.3, 1);
      g.scale(1, 0.32, 1);
      g.translate(i * 135 + (rand() - 0.5) * 50, (rand() - 0.5) * 14, j * 135 + (rand() - 0.5) * 50);
      parts.push(g);
    }
  }
  const g = mergePuffs(parts, rand);
  g.computeVertexNormals();
  return colourBy(g, new Color(0x5a616c), new Color(0x8e96a2), 1, 0.05, rand);
}

// Fading out towards the layer's edge (no fog up there), hazed into the sky's colour with distance.
function skyMaterial({ opacity = 1, fadeFrom, fadeTo, near = 0, flat = true }) {
  const m = new MeshLambertMaterial({ vertexColors: true, flatShading: flat, transparent: true, opacity, depthWrite: opacity >= 0.99, fog: false });
  m.userData.haze = { value: new Color(0xb8c8dc) };
  m.userData.far = FAR; // (the camera's far plane: see update)
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = m.userData.haze;
    shader.uniforms.uFar = m.userData.far;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;\nvarying float vHaze;\nuniform float uFar;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 wo = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float dd = distance(wo.xz, cameraPosition.xz);
        vFade = (1.0 - smoothstep(${fadeFrom.toFixed(1)}, ${fadeTo.toFixed(1)}, dd))${near ? ` * smoothstep(${(near * 0.6).toFixed(1)}, ${near.toFixed(1)}, dd)` : ''};
        vHaze = smoothstep(${(fadeFrom * 0.25).toFixed(1)}, ${fadeTo.toFixed(1)}, dd);
        // (And well before the far edge of what's drawn at all: never sliced off by it, however short the view.)
        vFade *= 1.0 - smoothstep(uFar * 0.62, uFar * 0.9, -mvPosition.z);
        vHaze = max(vHaze, smoothstep(uFar * 0.3, uFar * 0.9, -mvPosition.z));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;\nvarying float vHaze;\nuniform vec3 uHaze;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 0.55 * vHaze);\ngl_FragColor.a *= vFade;\nif (gl_FragColor.a < 0.01) discard;');
  };
  m.customProgramCacheKey = () => `skylayer-${opacity}-${fadeFrom}-${fadeTo}-${near}-${flat}`;
  return m;
}

const LAYERS = {
  cirrus: { count: 40, range: 9000, low: 1050, high: 1350, drift: 2.2, opacity: 0.55, shapes: 5, make: cirrusGeometry, scale: [1.6, 3], above: true },
  alto: { count: 36, range: 7600, low: 560, high: 760, drift: 1.5, opacity: 0.9, shapes: 4, make: altoGeometry, scale: [1, 1.4], above: true },
  tower: { count: 9, range: 11000, low: 120, high: 180, drift: 0.9, opacity: 1, shapes: 3, make: towerGeometry, scale: [0.8, 1.2], near: 1800 },
  deck: { count: 16, range: 3600, low: 150, high: 175, drift: 1, opacity: 0.88, shapes: 3, make: deckGeometry, scale: [1, 1.4], ground: true },
};

export class SkyLayers {
  constructor(scene, seed = 'sky') {
    const rand = mulberry32(hashSeed(seed));
    this.group = new Group();
    this.group.name = 'sky layers';
    this.layers = {};
    for (const [name, L] of Object.entries(LAYERS)) {
      const shapes = Array.from({ length: L.shapes }, () => L.make(rand));
      const material = addForming(skyMaterial({ opacity: L.opacity, fadeFrom: L.range * 0.32, fadeTo: L.range * 0.5, near: L.near ?? 0, flat: name !== 'deck' }));
      const meshes = shapes.map((g, k) => {
        const m = new InstancedMesh(g, material, Math.ceil(L.count / shapes.length));
        m.userData.form = formAttribute(g, Math.ceil(L.count / shapes.length)); // (each cloud's formed-ness: see cloudForm)
        m.frustumCulled = false;
        // (Drawn highest first, so a higher cloud never shows over a lower one: cirrus, then the
        // altocumulus, then the thunderheads, the low cumulus (Clouds) after them, the rain deck last.)
        m.renderOrder = { cirrus: -4, alto: -3, tower: -2, deck: 1 }[name];
        m.name = `clouds: ${name}`;
        m.count = 0;
        this.group.add(m);
        return m;
      });
      const items = [];
      for (let i = 0; i < L.count; i++) {
        const o = new Object3D(), k = i % shapes.length;
        const s = L.scale[0] + rand() * (L.scale[1] - L.scale[0]);
        o.userData = { x0: (rand() - 0.5) * L.range, z0: (rand() - 0.5) * L.range, y: L.low + rand() * (L.high - L.low), s, rank: rand(), mesh: meshes[k], slot: Math.floor(i / shapes.length), amount: 0, turn: rand() * Math.PI * 2 };
        meshes[k].count = Math.max(meshes[k].count, o.userData.slot + 1);
        items.push(o);
      }
      this.layers[name] = { L, material, meshes, items };
    }
    scene.add(this.group);
    this.weatherAt = { cover: 0, rain: 0, storm: 0 };
  }

  /**
   * @param clouds   the cumulus (their wind and drift: these drift with them, online too)
   * @param sky      { cover, storm, weather }
   * @param horizon  the sky's colour low down (for the haze)
   * @param skyGlow  the clouds' self-light (as Clouds')
   */
  update(dt, focus, clouds, sky, horizon, skyGlow, generator, sea = 0, far = null) {
    if (far) FAR.value = far;
    const cover = sky?.cover ?? 0.3, storm = sky?.storm ?? 0, rain = sky?.weather?.rain ?? 0;
    const overcast = Math.min(1, Math.max(0, (cover - 0.5) / 0.45));
    const wind = clouds.wind, wl = Math.hypot(wind.x, wind.z) || 1, travel = clouds.travel;
    const drift = wl * 0.25;
    // How much of each kind the weather calls for (0..1): one kind of sky at a time (see skyRegime).
    // (`forceDay`: for testing, a given day's sky.)
    const want = skyRegime(this.forceDay != null ? { ...sky, day: this.forceDay } : sky, cover, storm, rain);
    this.regime = want.name;
    this.lowShare = want.low;
    clouds.lowShareTarget = want.low;
    for (const [name, { L, material, meshes, items }] of Object.entries(this.layers)) {
      const half = L.range / 2;
      const wrap = (v, f) => f + ((((v - f + half) % L.range) + L.range) % L.range) - half;
      material.userData.haze.value.copy(horizon);
      material.emissive.copy(skyGlow).multiplyScalar((name === 'cirrus' ? 0.55 : 0.3) * (1 - 0.5 * overcast));
      for (const o of items) {
        const d = o.userData, p = o.position;
        p.x = wrap(d.x0 + wind.x * travel * L.drift, focus.x);
        p.z = wrap(d.z0 + wind.z * travel * L.drift, focus.z);
        let a = want[name];
        if (name === 'tower') {
          // (A thunderhead stands where the storm is: upwind, the storm on its way; downwind, the one gone by.)
          const upwind = -((p.x - focus.x) * wind.x + (p.z - focus.z) * wind.z) / wl;
          sky?.weather?.at ? sky.weather.at(upwind / drift, this.weatherAt) : Object.assign(this.weatherAt, { storm });
          a = 0.55 * smoothstep(0.2, 0.55, this.weatherAt.storm); // (a few at a time, not a crowd)
        }
        // (Forming and dissolving slowly, in order of rank, as the weather calls for more or fewer.)
        const target = Math.min(1, Math.max(0, (a - d.rank * 0.85) / 0.15));
        // (Slowly, a couple of minutes to form or to clear away, a puff at a time.)
        d.amount += Math.sign(target - d.amount) * Math.min(Math.abs(target - d.amount), dt / (name === 'tower' ? 120 : 180));
        d.mesh.userData.form.array[d.slot] = d.amount;
        if (d.amount < 0.005) {
          d.mesh.setMatrixAt(d.slot, HIDDEN);
          continue;
        }
        // (Up at their own height above the sea; the rain deck over the land under it, and clear of the hills.)
        let y = sea + d.y;
        if (L.ground) {
          if (d.gx !== Math.round(p.x / 200) || d.gz !== Math.round(p.z / 200)) (d.gx = Math.round(p.x / 200)), (d.gz = Math.round(p.z / 200)), (d.groundY = generator?.getBaseHeight(p.x, p.z) ?? 0);
          y = Math.max(sea + d.y, (d.groundY ?? 0) + d.y * 0.8);
          d.ly = d.ly === undefined ? y : d.ly + (y - d.ly) * Math.min(1, dt * 0.2);
          y = d.ly;
        }
        const g = 0.9 + 0.1 * d.amount; // (each puff swells into being itself: see cloudForm)
        p.y = y;
        o.rotation.y = name === 'tower' || name === 'cirrus' ? Math.atan2(-wind.z, wind.x) + (d.turn - Math.PI) * (name === 'cirrus' ? 0.03 : 0.15) : d.turn; // (streaks and anvils lie along the wind)
        o.scale.set(d.s * g, d.s * g, d.s * g);
        o.updateMatrix();
        d.mesh.setMatrixAt(d.slot, o.matrix);
        // (Greyer as the sky darkens; the deck darker in heavy rain.)
        tint.copy(WHITE).multiplyScalar(1 - (name === 'deck' ? 0.35 * rain : 0.25 * overcast));
        d.mesh.setColorAt(d.slot, tint);
      }
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.userData.form.needsUpdate = true;
      }
    }
  }

  set visible(v) {
    this.group.visible = v;
  }
}

/**
 * Which sky it is, as the real sky goes (see docs/CLOUDS.md): one kind of
 * cloud holding the sky at a time, by the weather, the time of day and
 * what's on its way. Returns how much of each layer it calls for, and
 * `low`, the share of the low cumulus (Clouds) it allows (0..1).
 *
 *  - clear: blue, a few faint cirrus at most;
 *  - fair: fair-weather cumulus, building from late morning, biggest in
 *    the afternoon, gone by evening; or, some spells, a mackerel sky
 *    (altocumulus) or a sheet of cirrus instead;
 *  - cloudy: cumulus, or now and then a grey altocumulus sky;
 *  - overcast, rain: the grey deck (stratus, nimbostratus), the low cloud dark under it;
 *  - storm: thunderheads (where the storm is), the deck and dark low cloud;
 *  - a front on its way (rain or overcast next): first cirrus, thickening;
 *    then the mid cloud (altostratus, altocumulus), the cumulus dying away
 *    under it; then the deck, as the rain comes. A storm on its way: the
 *    cumulus building, an anvil's cirrus blowing out ahead of it.
 */
export function skyRegime(sky, cover, storm, rain) {
  const w = sky?.weather, kind = w?.kind ?? 'fair', hour = w?.hour ?? 12;
  // (Each day its own sky, all day long (only the weather changing it): the same for everyone.)
  const block = Math.floor(sky?.day ?? 0);
  const pick = (Math.sin(block * 91.345 + 17.2) * 43758.5453) % 1, roll = pick < 0 ? pick + 1 : pick;
  // (Fair-weather cumulus: risen out of the morning's warming air, biggest in the afternoon, gone at dusk.)
  const daytime = smoothstep(8.5, 11.5, hour) * (1 - smoothstep(17.5, 20, hour));
  const out = { name: kind, cirrus: 0, alto: 0, tower: 0, deck: 0, low: 1 };
  if (kind === 'clear') Object.assign(out, { cirrus: roll < 0.4 ? 0.25 : 0, low: 0 });
  else if (kind === 'fair') {
    if (roll < 0.62) Object.assign(out, { name: 'fair cumulus', cirrus: roll < 0.15 ? 0.3 : 0, low: 0.15 + 0.85 * daytime });
    else if (roll < 0.82) Object.assign(out, { name: 'mackerel sky', alto: 1, low: 0.1 });
    else Object.assign(out, { name: 'cirrus', cirrus: 0.9, low: 0.15 });
  } else if (kind === 'cloudy') {
    if (roll < 0.75) Object.assign(out, { name: 'cumulus', low: 0.55 + 0.45 * daytime });
    else Object.assign(out, { name: 'altocumulus', alto: 1, low: 0.2 });
  } else if (kind === 'overcast') Object.assign(out, { name: 'stratus', deck: 0.7 });
  else if (kind === 'rain') Object.assign(out, { name: 'nimbostratus', deck: 1 });
  else if (kind === 'storm') Object.assign(out, { name: 'thunderstorm', deck: 0.6 });
  // What's on its way, over the last two minutes before it.
  const next = w?.auto && w.upcoming && w.upcoming !== kind ? w.upcoming : null;
  if (next) {
    const f = 1 - smoothstep(0, 120, w.nextChange ?? 999); // (0 two minutes off, 1 as it comes)
    const wetter = (k) => ['clear', 'fair', 'cloudy', 'overcast', 'rain', 'storm'].indexOf(k);
    if ((next === 'rain' || next === 'overcast') && wetter(next) > wetter(kind) && kind !== 'storm') {
      // (A warm front: cirrus first, then the mid cloud thickening, the cumulus dying away, then the deck.)
      out.name = 'front coming';
      out.cirrus = Math.max(out.cirrus, smoothstep(0, 0.3, f) * (1 - smoothstep(0.55, 0.85, f)));
      out.alto = Math.max(out.alto * (1 - f), smoothstep(0.35, 0.7, f));
      out.low = Math.min(out.low, 1 - 0.75 * smoothstep(0.25, 0.7, f));
      out.deck = Math.max(out.deck, smoothstep(0.75, 1, f) * 0.8);
    } else if (next === 'storm') {
      // (A storm: the cumulus heaping up; the anvils' cirrus out ahead of it.)
      out.name = 'storm coming';
      // (The rest of the sky clearing out of its way: no mackerel sky, no cirrus; only the cumulus
      // heaping up, and its thunderheads standing on the horizon.)
      out.low = Math.max(out.low, smoothstep(0.2, 0.7, f));
      out.cirrus *= 1 - smoothstep(0, 0.35, f);
      out.alto *= 1 - smoothstep(0, 0.35, f);
    } else if (wetter(next) < wetter(kind)) {
      // (Clearing: the deck breaking up first.)
      out.deck *= 1 - smoothstep(0.4, 1, f);
    }
  }
  // (Under a lid of grey, the high cloud's hidden; storms put out the mackerel.)
  const overcast = Math.min(1, Math.max(0, (cover - 0.5) / 0.45));
  out.cirrus *= 1 - 0.95 * overcast;
  out.alto *= 1 - storm;
  return out;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
