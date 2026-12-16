import { BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { placeFlowers } from '../decorPlacement.js';
import { seasonUniforms } from '../../render/Seasons.js';
import { addWind, windDirection, windStrength, windTime } from '../../render/wind.js';

// Wildflowers: lupins, buttercups, daisies, poppies, cornflowers, clover...
const COLOURS = [0x8a5cc9, 0xf2d23c, 0xf4f1e6, 0xd8322e, 0x4f7fd6, 0xe07ab8, 0xf29a3a].map((c) => new Color(c));
// (And the heather, high in the mountains: its purples and pinks, from 7 on in the data.)
const HEATHER = [0xffffff, 0xf0e4f4, 0xe4ece0].map((c) => new Color(c)); // (shades only: the clump has its own colours)

/**
 * A clump of heather: a low cushion of dark, needle-fine foliage, and
 * rising from it wiry stems, each ending in a spike of tiny purple-pink
 * bells; the colours its own (the instance colour only shades it).
 * Some 50 triangles.
 */
function heatherClump(far = false) {
  const pos = [], col = [];
  const tri = (a, b, c, hex) => {
    pos.push(...a, ...b, ...c);
    const k = new Color(hex);
    for (let v = 0; v < 3; v++) col.push(k.r, k.g, k.b);
  };
  const FOLIAGE = [0x34512a, 0x42602e, 0x3a4a26], STEM = 0x5a4a30, BELLS = [0x9a4fa8, 0xb868b0, 0x86408e, 0xa85aa0];
  // (The cushion: narrow blades fanning out low from the middle. Further off, half as many,
  // and the bells a single face each: there it's a few pixels, its colours all that shows.)
  for (let k = 0; k < 8; k += far ? 2 : 1) {
    const a = (k / 8) * Math.PI * 2 + (k % 2) * 0.3, r = 0.26 + (k % 3) * 0.05, w = 0.07;
    const tip = [Math.cos(a) * r, 0.1 + (k % 2) * 0.05, Math.sin(a) * r];
    tri([-Math.sin(a) * w, 0.02, Math.cos(a) * w], [Math.sin(a) * w, 0.02, -Math.cos(a) * w], tip, FOLIAGE[k % 3]);
    tri([0, 0.14, 0], [-Math.sin(a) * w * 0.6, 0.03, Math.cos(a) * w * 0.6], tip, FOLIAGE[(k + 1) % 3]);
  }
  // (The stems, each with its spike of bells: a slim three-sided spire, purple.)
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.5, r = k === 0 ? 0 : 0.08 + (k % 3) * 0.06, lean = 0.06 + (k % 2) * 0.05;
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, h = 0.3 + (k % 3) * 0.07;
    const tx = bx + Math.cos(a) * lean, tz = bz + Math.sin(a) * lean, mid = h * 0.5;
    const mx = bx + (tx - bx) * 0.5, mz = bz + (tz - bz) * 0.5;
    if (far && k % 2) continue;
    if (!far) tri([bx - 0.012, 0.02, bz], [bx + 0.012, 0.02, bz], [mx, mid, mz], STEM);
    const sw = 0.035 * (far ? 1.4 : 1), bell = BELLS[k % BELLS.length];
    for (let f = 0; f < (far ? 1 : 3); f++) {
      const b0 = (f / 3) * Math.PI * 2, b1 = b0 + (Math.PI * 2) / 3;
      tri([mx + Math.cos(b0) * sw, mid, mz + Math.sin(b0) * sw], [mx + Math.cos(b1) * sw, mid, mz + Math.sin(b1) * sw], [tx, h, tz], bell);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}


// --- More of the high meadows' flowers (data colours 11 on): low clumps, their colours their own ---------
// (Moss campion's pink cushions, Indian paintbrush's scarlet spikes, edelweiss's woolly white stars, and
// globeflowers' yellow balls. A few dozen triangles each.)
function alpineClump(kind) {
  const pos = [], col = [];
  const tri = (a, b, c, hex) => {
    pos.push(...a, ...b, ...c);
    const k = new Color(hex);
    for (let v = 0; v < 3; v++) col.push(k.r, k.g, k.b);
  };
  const leaves = (n, r, h, colours) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + (k % 2) * 0.4, w = r * 0.28, rr = r * (0.8 + 0.25 * (k % 3));
      tri([-Math.sin(a) * w, 0.02, Math.cos(a) * w], [Math.sin(a) * w, 0.02, -Math.cos(a) * w], [Math.cos(a) * rr, h * (0.6 + 0.4 * (k % 2)), Math.sin(a) * rr], colours[k % colours.length]);
    }
  };
  const stemTo = (bx, bz, tx, ty, tz, hex) => tri([bx - 0.012, 0.02, bz], [bx + 0.012, 0.02, bz], [tx, ty, tz], hex);
  if (kind === 11) {
    // Moss campion: a low, round cushion, bright green, starred all over with little pink flowers.
    const G = [0x4f7a34, 0x5c8a3c, 0x46702e];
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2, r = 0.26;
      tri([0, 0.12, 0], [Math.cos(a0) * r, 0.01, Math.sin(a0) * r], [Math.cos(a1) * r, 0.01, Math.sin(a1) * r], G[k % 3]);
    }
    const P = [0xe07ab0, 0xd0609e, 0xf094c4];
    for (let k = 0; k < 12; k++) {
      const a = k * 2.399, r = 0.05 + 0.18 * Math.sqrt((k + 0.5) / 12), x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.125 - r * 0.38, f = 0.035;
      tri([x - f, y, z - f * 0.5], [x + f, y, z - f * 0.5], [x, y + 0.006, z + f], P[k % 3]);
    }
  } else if (kind === 12) {
    // Indian paintbrush: a few stems, leaning, each tipped with a spike of scarlet-orange bracts.
    leaves(5, 0.14, 0.1, [0x4a6a30, 0x56763a]);
    const R = [0xd8402a, 0xe8642e, 0xc8322a];
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.3, bx = Math.cos(a) * 0.05, bz = Math.sin(a) * 0.05, h = 0.26 + 0.06 * (k % 2);
      const tx = bx + Math.cos(a) * 0.06, tz = bz + Math.sin(a) * 0.06, my = h * 0.55;
      stemTo(bx, bz, tx * 0.6 + bx * 0.4, my, tz * 0.6 + bz * 0.4, 0x4e6a34);
      for (let f = 0; f < 3; f++) {
        const b0 = (f / 3) * Math.PI * 2, b1 = b0 + (Math.PI * 2) / 3, sw = 0.04;
        const mx = tx * 0.6 + bx * 0.4, mz = tz * 0.6 + bz * 0.4;
        tri([mx + Math.cos(b0) * sw, my, mz + Math.sin(b0) * sw], [mx + Math.cos(b1) * sw, my, mz + Math.sin(b1) * sw], [tx, h, tz], R[(k + f) % 3]);
      }
    }
  } else if (kind === 13) {
    // Edelweiss: a rosette of woolly grey-green leaves, and short stems each with a white star of felted bracts.
    leaves(6, 0.12, 0.06, [0x8a9a80, 0x9aa890]);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.2, x = Math.cos(a) * 0.06, z = Math.sin(a) * 0.06, h = 0.14 + 0.04 * k;
      stemTo(x * 0.3, z * 0.3, x, h, z, 0x8a9a80);
      for (let p = 0; p < 6; p++) {
        const b = (p / 6) * Math.PI * 2, c = b + 0.35, d = b - 0.35;
        tri([x, h + 0.005, z], [x + Math.cos(d) * 0.025, h, z + Math.sin(d) * 0.025], [x + Math.cos(b) * 0.065, h - 0.01, z + Math.sin(b) * 0.065], p % 2 ? 0xf2f0e8 : 0xe0e2d8);
        tri([x, h + 0.005, z], [x + Math.cos(b) * 0.065, h - 0.01, z + Math.sin(b) * 0.065], [x + Math.cos(c) * 0.025, h, z + Math.sin(c) * 0.025], p % 2 ? 0xe8e6dc : 0xf4f2ea);
      }
      tri([x - 0.015, h + 0.012, z], [x + 0.015, h + 0.012, z], [x, h + 0.012, z + 0.02], 0xd8c860); // (the yellow middle)
    }
  } else {
    // Globeflower: deep-cut leaves low down, and two or three stems each holding up a ball of butter-yellow petals.
    leaves(6, 0.16, 0.12, [0x3f6a2c, 0x4c7a34]);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.9, x = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07, h = 0.3 + 0.05 * (k % 2), r = 0.045;
      stemTo(x * 0.3, z * 0.3, x, h - r, z, 0x4a6e30);
      // (An octahedron of petals.)
      const top = [x, h + r, z], bot = [x, h - r, z], ring = [0, 1, 2, 3].map((q) => [x + Math.cos((q * Math.PI) / 2 + a) * r, h, z + Math.sin((q * Math.PI) / 2 + a) * r]);
      for (let q = 0; q < 4; q++) {
        tri(top, ring[q], ring[(q + 1) % 4], q % 2 ? 0xf2d23c : 0xf8de4a);
        tri(bot, ring[(q + 1) % 4], ring[q], 0xd8b82e);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}
/** The first data colour of these (see placeFlowers): 11 moss campion, 12 paintbrush, 13 edelweiss, 14 globeflower. */
export const ALPINE_CLUMPS = 11;

/** A flower's stem, 0.45 m tall. */
function stem() {
  const g = new ConeGeometry(0.018, 0.45, 3, 1).toNonIndexed();
  g.translate(0, 0.225, 0);
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** Its heads: a little bunch of three, each five petals round a centre, at the top. */
function head() {
  const pos = [];
  const R = 0.12;
  for (const [ox, oy, oz, sc] of [[0, 0.47, 0, 1], [0.1, 0.4, 0.06, 0.8], [-0.07, 0.36, -0.09, 0.7]]) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2, b = a + 0.5, c = a - 0.5, r = R * sc;
      pos.push(ox, oy + 0.02, oz, ox + Math.cos(c) * r, oy, oz + Math.sin(c) * r, ox + Math.cos(b) * r, oy, oz + Math.sin(b) * r);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

// --- Sunflowers ---------------------------------------------------------------------
// (The flowers of some of the meadows: data colour 10. See placeFlowers.)
export const SUNFLOWER = 10;
/** The sun's direction, for the sunflowers to turn to (set to DayNight's sunDir by main). */
export const sunflowerSun = { value: new Vector3(1, 0.5, 0) };

/** Coloured triangles into a geometry: [[a, b, c, colour], ...]. */
function painted(tris) {
  const pos = [], col = [], c = new Color();
  for (const [a, b, d, colour] of tris) {
    pos.push(...a, ...b, ...d);
    c.set(colour);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.computeVertexNormals();
  return g;
}

/** A sunflower's stalk, 1 m tall (scaled up to its height), thick and hairy-green, with big heart-shaped leaves up it. */
function sunflowerStalk() {
  const tris = [], G = 0x4a7a2a, GL = 0x5f9434, GD = 0x3a6422;
  const ring = (y, r) => [0, 1, 2, 3, 4].map((k) => [Math.cos((k / 5) * Math.PI * 2) * r, y, Math.sin((k / 5) * Math.PI * 2) * r]);
  const a = ring(0, 0.03), b = ring(1, 0.02);
  for (let k = 0; k < 5; k++) {
    const m = (k + 1) % 5;
    tris.push([a[k], b[k], b[m], G], [a[k], b[m], a[m], G]);
  }
  // (The leaves: broad, pointed, drooping a little, round the stalk.)
  for (let k = 0; k < 5; k++) {
    const y = 0.22 + k * 0.15, ang = k * 2.4, ca = Math.cos(ang), sa = Math.sin(ang), L = 0.3 - k * 0.03, W = 0.12 - k * 0.01;
    const base = [ca * 0.02, y, sa * 0.02], tip = [ca * L, y - 0.08, sa * L];
    const side = (s) => [ca * L * 0.45 - sa * W * s, y + 0.03, sa * L * 0.45 + ca * W * s];
    tris.push([base, side(1), tip, k % 2 ? GL : GD], [base, tip, side(-1), k % 2 ? GD : GL]);
  }
  return painted(tris);
}

/**
 * A sunflower's head, facing +z, its middle at the origin: the big brown
 * seed-disc, a ring of golden petals round it, green bracts behind. (Turned
 * to the sun in the shader: see sunflowerMaterial.)
 */
function sunflowerHead() {
  const tris = [], N = 16, R0 = 0.13, R1 = 0.3;
  const DISC = 0x4a2c14, DISC_RIM = 0x6a4420, PETAL = 0xf2c018, PETAL_TIP = 0xf6d84a, BRACT = 0x4f7a2a;
  for (let k = 0; k < N; k++) {
    const a0 = (k / N) * Math.PI * 2, a1 = ((k + 1) / N) * Math.PI * 2, am = (a0 + a1) / 2;
    const at = (a, r, z = 0) => [Math.cos(a) * r, Math.sin(a) * r, z];
    tris.push([[0, 0, 0.035], at(a1, R0, 0.01), at(a0, R0, 0.01), k % 2 ? DISC : DISC_RIM]); // (the disc, domed a little)
    tris.push([at(a0, R0 * 0.95, 0.005), at(a1, R0 * 0.95, 0.005), at(am, R1, -0.02), k % 2 ? PETAL : PETAL_TIP]); // (a petal)
    tris.push([at(a1, R0 * 0.9, -0.02), at(a0, R0 * 0.9, -0.02), [0, 0, -0.07], BRACT]); // (the green back)
  }
  return painted(tris);
}

/** The heads' material: each turned to face the sun (east before dawn), drooping at night; seasonal, swaying a little. */
// A sunflower's sway, the stalk and its head as one: the stalk bending more the higher up it,
// the head carried at its top by just as much (it's offset from its own middle, so swayed
// by the stalk's height, `aStalk`, not its own). In metres, the same for both.
const SUN_SWAY = /* glsl */ `
  uniform float uWindTime;
  uniform float uWindStrength;
  uniform vec2 uWindDir;
  vec3 sunSway(float h, float f) {
    vec3 o = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    float sp = uWindTime * 1.4 + o.x * 0.045 + o.z * 0.037;
    vec2 sw = (vec2(sin(sp) + 0.3 * sin(sp * 2.3), 0.6 * cos(sp * 0.8)) * (0.02 + 0.05 * uWindStrength) + uWindDir * 0.07 * uWindStrength) * h * f;
    return inverse(mat3(instanceMatrix)) * vec3(sw.x, 0.0, sw.y);
  }`;
function sunSwayUniforms(shader) {
  shader.uniforms.uWindTime = windTime;
  shader.uniforms.uWindStrength = windStrength;
  shader.uniforms.uWindDir = windDirection;
}
function sunflowerStalkMaterial(bloom) {
  const m = bloom(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide, flatShading: true }), 'sunflower-stalk', false);
  const previous = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    sunSwayUniforms(shader);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SUN_SWAY}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += sunSway(length(instanceMatrix[1].xyz), max(position.y, 0.0) * max(position.y, 0.0));');
    previous?.call(m, shader, renderer);
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `${key ? key() : ''}|sunsway`;
  return m;
}

function sunflowerMaterial(bloom) {
  const m = bloom(new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), 'sunflower-head', false);
  const previous = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => {
    shader.uniforms.uSunflowerSun = sunflowerSun;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform vec3 uSunflowerSun;
mat3 sunflowerTurn() {
  vec3 sd = normalize(uSunflowerSun);
  float day = smoothstep(-0.08, 0.12, sd.y);
  // (By day the sun's way, tilted up towards it; by night east, waiting for it, and drooping.)
  vec3 face = normalize(mix(vec3(1.0, -0.45, 0.0), vec3(sd.x, clamp(sd.y, -0.1, 0.75) * 0.8, sd.z), day));
  float yaw = atan(face.x, face.z), pitch = -asin(clamp(face.y, -0.95, 0.95));
  float cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, cp, sp, 0.0, -sp, cp);
  mat3 ry = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  return ry * rx;
}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = sunflowerTurn() * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = sunflowerTurn() * transformed;\ntransformed += sunSway(aStalk, 1.0);')
      .replace('uniform vec3 uSunflowerSun;', `uniform vec3 uSunflowerSun;\nattribute float aStalk;\n${SUN_SWAY}`);
    sunSwayUniforms(shader);
    previous?.call(m, shader, renderer);
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => `${key ? key() : ''}|sunturn`;
  return m;
}

const m4 = new Matrix4(), p = new Vector3(), q = new Quaternion(), s = new Vector3(), yAxis = new Vector3(0, 1, 0);
const tilt = new Quaternion(), lean = new Vector3();

/**
 * Wildflower meadows (see TerrainGenerator.getMeadow): flowers thick in
 * the grass, a few colours to a patch, swaying in the wind; they come out
 * in spring, are at their best in summer and fade away in autumn. On the
 * chunks right around you.
 */
export function createFlowerLayer(config) {
  const stems = stem(), heads = head(), clump = heatherClump(), clumpFar = heatherClump(true);
  // (Shrinking away with distance, as the grass does: past these (m) each is a speck, then nothing.
  // Those further off than that aren't drawn at all: see pack.)
  const FLOWER_FADE = [110, 140], HEATHER_FADE = [130, 170];
  const alpineShapes = {};
  const heatherMaterial = addWind(new MeshLambertMaterial({ side: DoubleSide, flatShading: true, vertexColors: true }), { strength: 0.012, speed: 1.4, fade: HEATHER_FADE });
  const bloom = (material, key, wind = true) => {
    if (wind) addWind(material, { strength: 0.03, speed: 1.6, ...(key === 'flower-stem' || key === 'flower-head' ? { fade: FLOWER_FADE } : {}) });
    const previous = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      previous?.call(material, shader, renderer);
      shader.uniforms.uAutumn = seasonUniforms.uAutumn;
      shader.uniforms.uWinter = seasonUniforms.uWinter;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uAutumn;\nuniform float uWinter;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= (1.0 - smoothstep(0.2, 0.8, uAutumn)) * (1.0 - smoothstep(0.0, 0.3, uWinter));');
    };
    const prevKey = material.customProgramCacheKey?.bind(material);
    material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|${key}`;
    return material;
  };
  const stemMaterial = bloom(new MeshLambertMaterial({ color: 0x4f7a32 }), 'flower-stem');
  const sunStalks = sunflowerStalk(), sunHeads = sunflowerHead();
  const sunStalkMaterial = sunflowerStalkMaterial(bloom);
  const sunHeadMaterial = sunflowerMaterial(bloom);
  const headMaterial = bloom(new MeshLambertMaterial({ side: DoubleSide }), 'flower-head');

  // Each chunk's flowers and heather, all of them as placed; of those, only
  // the ones near enough to be seen are put in their meshes (packed to the
  // front), looked at again each time you've gone a few metres.
  const packs = new Set();
  let packedAt = null;
  // (`far`, a plainer mesh for those past `near`: each goes in the one or the other.)
  const track = (mesh, reach, far = null, near = 0) => {
    const entry = { mesh, reach, far, near, all: mesh.instanceMatrix.array.slice(), col: mesh.instanceColor?.array.slice() ?? null, n: mesh.count };
    packs.add(entry);
    packedAt = null; // (packed again at once, with these)
    return entry;
  };
  const pack = (eye) => {
    for (const e of packs) {
      const { mesh, all, col, reach, n, far, near } = e;
      mesh.updateWorldMatrix(true, false);
      const ox = mesh.matrixWorld.elements[12] - eye.x, oz = mesh.matrixWorld.elements[14] - eye.z, r2 = reach * reach, n2 = far ? near * near : Infinity;
      let m = 0, f = 0;
      for (let k = 0; k < n; k++) {
        const dx = all[k * 16 + 12] + ox, dz = all[k * 16 + 14] + oz, d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const into = d2 < n2 ? mesh : far, at = into === mesh ? m++ : f++;
        into.instanceMatrix.array.set(all.subarray(k * 16, k * 16 + 16), at * 16);
        if (col && into.instanceColor) into.instanceColor.array.set(col.subarray(k * 3, k * 3 + 3), at * 3);
      }
      for (const [x, c] of [[mesh, m], [far, f]]) {
        if (!x) continue;
        x.count = c;
        x.instanceMatrix.needsUpdate = true;
        if (x.instanceColor) x.instanceColor.needsUpdate = true;
      }
    }
  };

  return {
    name: 'flowers',
    material: headMaterial,

    update(time, eye) {
      // (Out of bloom, late in the autumn and through the winter, the flowers are each shrunk
      // to nothing (see bloom): not drawn at all then. The heather's there all year.)
      const sm = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const out = (1 - sm(0.2, 0.8, seasonUniforms.uAutumn.value)) * (1 - sm(0, 0.3, seasonUniforms.uWinter.value)) > 0.001;
      for (const m of [stemMaterial, headMaterial, sunStalkMaterial, sunHeadMaterial]) if (m.visible !== out) m.visible = out;
      if (!eye || !packs.size) return;
      if (packedAt && Math.hypot(eye.x - packedAt.x, eye.z - packedAt.z) < 6) return;
      packedAt = { x: eye.x, z: eye.z };
      pack(eye);
    },

    reuseKey: ({ lod }) => (lod > config.grassMaxLod ? 'none' : 'near'),

    build({ cx, cz, lod, generator, groundHeightAt, prepared }) {
      if (lod > config.grassMaxLod || !generator.getMeadow) return null;
      // (Where they go: worked out by a chunk worker; here only if it wasn't.)
      const data = prepared && prepared.flowers !== undefined ? prepared.flowers : placeFlowers(generator, config, cx, cz, groundHeightAt, COLOURS.length);
      if (!data) return null;
      const list = [], heather = [], suns = [], clumps = new Map();
      for (let k = 0; k < data.length; k += 8) if (data[k + 5] === SUNFLOWER) suns.push([data[k], data[k + 1], data[k + 2], data[k + 3], data[k + 4], data[k + 6], data[k + 7]]);
      else if (data[k + 5] >= ALPINE_CLUMPS) {
        const kind = data[k + 5];
        if (!clumps.has(kind)) clumps.set(kind, []);
        clumps.get(kind).push([data[k], data[k + 1], data[k + 2], data[k + 3], data[k + 4], data[k + 6], data[k + 7]]);
      }
      else (data[k + 5] >= 7 ? heather : list).push([data[k], data[k + 1], data[k + 2], data[k + 3], data[k + 4], data[k + 5] >= 7 ? HEATHER[data[k + 5] - 7] : COLOURS[data[k + 5]], data[k + 6], data[k + 7]]);
      const stemMesh = new InstancedMesh(stems, stemMaterial, list.length);
      const headMesh = new InstancedMesh(heads, headMaterial, list.length);
      list.forEach(([x, y, z, sc, r, colour, nx, nz], k) => {
        p.set(x, y - 0.03, z);
        // (Growing out of the slope: leaning part of the way with the
        // ground, as a stem does, turning back up to the light.)
        tilt.setFromUnitVectors(yAxis, lean.set(nx * 0.6, 1, nz * 0.6).normalize());
        q.setFromAxisAngle(yAxis, r * Math.PI * 2).premultiply(tilt);
        s.set(sc, sc * (0.8 + 0.5 * r), sc);
        m4.compose(p, q, s);
        stemMesh.setMatrixAt(k, m4);
        headMesh.setMatrixAt(k, m4);
        headMesh.setColorAt(k, colour);
      });
      stemMesh.computeBoundingSphere();
      headMesh.computeBoundingSphere();
      headMesh.add(stemMesh);
      headMesh.name = 'flowers';
      headMesh.userData.packs = [track(headMesh, FLOWER_FADE[1] + 2), track(stemMesh, FLOWER_FADE[1] + 2)];
      // (The sunflowers: tall stalks, their heads turned to the sun.)
      if (suns.length) {
        // (Each head knows its stalk's height, to sway with its top: see SUN_SWAY.)
        const headGeo = sunHeads.clone();
        headGeo.setAttribute('aStalk', new InstancedBufferAttribute(Float32Array.from(suns, (u) => u[3]), 1));
        const stalks = new InstancedMesh(sunStalks, sunStalkMaterial, suns.length), hds = new InstancedMesh(headGeo, sunHeadMaterial, suns.length);
        suns.forEach(([x, y, z, sc, r], k) => {
          const h = sc; // (the stalk's height, m)
          p.set(x, y - 0.05, z);
          q.setFromAxisAngle(yAxis, r * Math.PI * 2);
          s.set(1 + 0.3 * r, h, 1 + 0.3 * r);
          stalks.setMatrixAt(k, m4.compose(p, q, s));
          // (The head on top: no turn of its own, so it faces the sun the same as all the rest.)
          p.set(x, y - 0.05 + h * 0.99, z);
          q.identity();
          s.setScalar(0.85 + 0.45 * r);
          hds.setMatrixAt(k, m4.compose(p, q, s));
        });
        stalks.computeBoundingSphere();
        hds.computeBoundingSphere();
        stalks.castShadow = hds.castShadow = true;
        stalks.receiveShadow = hds.receiveShadow = true;
        stalks.name = 'sunflower stalks';
        hds.name = 'sunflowers';
        headMesh.add(stalks, hds);
      }
      // (The heather: low clumps hugging the ground, not on stems; there all year.)
      if (heather.length) {
        const hm = new InstancedMesh(clump, heatherMaterial, heather.length);
        heather.forEach(([x, y, z, sc, r, colour, nx, nz], k) => {
          p.set(x, y - 0.02, z);
          tilt.setFromUnitVectors(yAxis, lean.set(nx, 1, nz).normalize());
          q.setFromAxisAngle(yAxis, r * Math.PI * 2).premultiply(tilt);
          s.set(sc, sc * (0.7 + 0.6 * r), sc);
          hm.setMatrixAt(k, m4.compose(p, q, s));
          hm.setColorAt(k, colour);
        });
        hm.computeBoundingSphere();
        hm.receiveShadow = true;
        hm.name = 'heather';
        headMesh.add(hm);
        // (And the plainer clumps, for those further off: see pack.)
        const hf = new InstancedMesh(clumpFar, heatherMaterial, heather.length);
        hf.instanceMatrix.array.set(hm.instanceMatrix.array);
        hf.instanceColor = hm.instanceColor.clone();
        hf.boundingSphere = hm.boundingSphere.clone();
        hf.receiveShadow = true;
        hf.name = 'heather far';
        hf.count = 0;
        headMesh.add(hf);
        headMesh.userData.packs.push(track(hm, HEATHER_FADE[1] + 2, hf, 45));
      }
      // (The other high flowers' clumps: see alpineClump.)
      for (const [kind, items] of clumps) {
        const cm = new InstancedMesh((alpineShapes[kind] ??= alpineClump(kind)), heatherMaterial, items.length);
        items.forEach(([x, y, z, sc, r, nx, nz], k) => {
          p.set(x, y - 0.02, z);
          tilt.setFromUnitVectors(yAxis, lean.set(nx * 0.7, 1, nz * 0.7).normalize());
          q.setFromAxisAngle(yAxis, r * Math.PI * 2).premultiply(tilt);
          s.set(sc, sc * (0.8 + 0.4 * r), sc);
          cm.setMatrixAt(k, m4.compose(p, q, s));
          cm.setColorAt(k, HEATHER[Math.floor(r * 3) % 3]);
        });
        cm.computeBoundingSphere();
        cm.receiveShadow = true;
        cm.name = 'alpine flowers';
        headMesh.add(cm);
        headMesh.userData.packs.push(track(cm, HEATHER_FADE[1] + 2));
      }
      return headMesh;
    },

    dispose(mesh) {
      for (const e of mesh.userData.packs ?? []) packs.delete(e);
      for (const child of mesh.children) {
        if (child.name === 'sunflowers') child.geometry.dispose(); // (its own copy, with the stalks' heights)
        child.dispose();
      }
      mesh.dispose(); // (the shapes are shared)
    },
  };
}
