import { BufferAttribute, Color, Group, IcosahedronGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hashSeed, mulberry32 } from '../noise/random.js';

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
const tint = new Color();
const HIDDEN = new Matrix4().makeScale(0, 0, 0);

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
  return colourBy(mergeGeometries(parts), new Color(0xe6ecf4), WHITE, 1, 0.04, rand);
}

// Altocumulus: a field of small rounded puffs in loose rows (a mackerel sky).
function altoGeometry(rand) {
  const parts = [];
  const rows = 9 + Math.floor(rand() * 5), cols = 12 + Math.floor(rand() * 6), dx = 62, dz = 72; // (a wide field, covering a good part of the sky)
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const edge = Math.min(i, cols - 1 - i, j, rows - 1 - j);
      if (rand() < (edge === 0 ? 0.55 : 0.12)) continue; // (ragged at its edges, gaps within)
      const r = (15 + rand() * 11) * (edge === 0 ? 0.7 : 1);
      const g = puff(r, rand, 0.35);
      g.scale(1.3, 0.6, 1);
      g.translate((i - cols / 2) * dx + (rand() - 0.5) * 24 + j * 16, (rand() - 0.5) * 10, (j - rows / 2) * dz + (rand() - 0.5) * 20);
      parts.push(g);
    }
  }
  const g = mergeGeometries(parts);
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
  const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  g.computeVertexNormals();
  return colourBy(g, new Color(0x2c323c), new Color(0xf6f8fb), 1.1, 0.07, rand);
}

// Nimbostratus: a broad, flat, lumpy-bottomed slab of grey rain cloud.
function deckGeometry(rand) {
  const parts = [];
  for (let j = -2; j <= 2; j++) {
    for (let i = -2; i <= 2; i++) {
      const g = puff(150 + rand() * 60, rand, 0.25);
      g.scale(1, 0.28, 1);
      g.translate(i * 190 + (rand() - 0.5) * 60, (rand() - 0.5) * 12, j * 190 + (rand() - 0.5) * 60);
      parts.push(g);
    }
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return colourBy(g, new Color(0x5a616c), new Color(0x8e96a2), 1, 0.05, rand);
}

// Fading out towards the layer's edge (no fog up there), hazed into the sky's colour with distance.
function skyMaterial({ opacity = 1, fadeFrom, fadeTo, near = 0 }) {
  const m = new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity, depthWrite: opacity >= 0.99, fog: false });
  m.userData.haze = { value: new Color(0xb8c8dc) };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uHaze = m.userData.haze;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;\nvarying float vHaze;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec3 wo = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float dd = distance(wo.xz, cameraPosition.xz);
        vFade = (1.0 - smoothstep(${fadeFrom.toFixed(1)}, ${fadeTo.toFixed(1)}, dd))${near ? ` * smoothstep(${(near * 0.6).toFixed(1)}, ${near.toFixed(1)}, dd)` : ''};
        vHaze = smoothstep(${(fadeFrom * 0.25).toFixed(1)}, ${fadeTo.toFixed(1)}, dd);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;\nvarying float vHaze;\nuniform vec3 uHaze;')
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 0.55 * vHaze);\ngl_FragColor.a *= vFade;\nif (gl_FragColor.a < 0.01) discard;');
  };
  m.customProgramCacheKey = () => `skylayer-${opacity}-${fadeFrom}-${fadeTo}-${near}`;
  return m;
}

const LAYERS = {
  cirrus: { count: 40, range: 9000, low: 1050, high: 1350, drift: 2.2, opacity: 0.55, shapes: 5, make: cirrusGeometry, scale: [1.6, 3], above: true },
  alto: { count: 22, range: 7600, low: 560, high: 760, drift: 1.5, opacity: 0.9, shapes: 4, make: altoGeometry, scale: [1.3, 2.3], above: true },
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
      const material = skyMaterial({ opacity: L.opacity, fadeFrom: L.range * 0.32, fadeTo: L.range * 0.5, near: L.near ?? 0 });
      const meshes = shapes.map((g, k) => {
        const m = new InstancedMesh(g, material, Math.ceil(L.count / shapes.length));
        m.frustumCulled = false;
        m.renderOrder = name === 'deck' ? 1 : -1; // (the high ones behind the low cumulus; the rain deck over them)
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
  update(dt, focus, clouds, sky, horizon, skyGlow, generator, sea = 0) {
    const cover = sky?.cover ?? 0.3, storm = sky?.storm ?? 0, rain = sky?.weather?.rain ?? 0;
    const overcast = Math.min(1, Math.max(0, (cover - 0.5) / 0.45));
    const coming = sky?.weather?.approaching ?? { rain: 0, storm: 0 };
    const wind = clouds.wind, wl = Math.hypot(wind.x, wind.z) || 1, travel = clouds.travel;
    const drift = wl * 0.25;
    // How much of each kind the weather calls for (0..1).
    const want = {
      // (Thin streaks in fair weather; thickening ahead of a change; hidden under a grey lid.)
      cirrus: Math.min(1, 0.3 + 0.25 * (1 - cover) + 1.2 * Math.max(coming.rain, coming.storm)) * (1 - 0.95 * overcast),
      // (A mackerel sky in a part-cloudy one: not in clear blue, nor in a storm or under the deck.)
      alto: smoothstep(0.18, 0.4, cover) * (1 - smoothstep(0.7, 0.88, cover)) * (1 - storm) * 0.9,
      tower: 0, // (each by the storm where it stands: below)
      // (The rain deck: as the rain sets in under a heavy sky.)
      deck: Math.max(smoothstep(0.6, 0.9, cover) * 0.8, smoothstep(0.15, 0.6, rain)),
    };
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
          a = smoothstep(0.2, 0.55, this.weatherAt.storm);
        }
        // (Forming and dissolving slowly, in order of rank, as the weather calls for more or fewer.)
        const target = Math.min(1, Math.max(0, (a - d.rank * 0.85) / 0.15));
        d.amount += (target - d.amount) * Math.min(1, dt / 20);
        if (d.amount < 0.02) {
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
        const g = 0.35 + 0.65 * d.amount;
        p.y = y;
        o.rotation.y = name === 'tower' || name === 'cirrus' ? Math.atan2(-wind.z, wind.x) + (d.turn - Math.PI) * (name === 'cirrus' ? 0.03 : 0.15) : d.turn; // (streaks and anvils lie along the wind)
        o.scale.set(d.s * g, d.s * (name === 'tower' ? 0.4 + 0.6 * d.amount : g), d.s * g);
        o.updateMatrix();
        d.mesh.setMatrixAt(d.slot, o.matrix);
        // (Greyer as the sky darkens; the deck darker in heavy rain.)
        tint.copy(WHITE).multiplyScalar(1 - (name === 'deck' ? 0.35 * rain : 0.25 * overcast));
        d.mesh.setColorAt(d.slot, tint);
      }
      for (const m of meshes) {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  }

  set visible(v) {
    this.group.visible = v;
  }
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
