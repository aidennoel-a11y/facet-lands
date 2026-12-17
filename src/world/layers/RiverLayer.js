import { TORCH_GLINT, waterLit } from '../../render/torchGlint.js';
import { pixelShade, pixelNear, TRI_GLSL } from '../../render/pixelWater.js';
import { boundsOf, throwReach } from '../../render/cullBounds.js';
import {
  Float32BufferAttribute,
  BufferAttribute,
  BufferGeometry,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhongMaterial,
  PlaneGeometry,
  Color,
  DoubleSide,
} from 'three';

// How bright the waterfalls' mist is (the daylight on it): set by the caller.
export const mistLight = { value: 1 };
// How far the rivers are up in flood after heavy rain (0..1): see main, floods.
export const riverFlood = { value: 0 };
export const FLOOD_RISE = 0.45; // (m, at the height of a flood: as far up the banks as the water's sheet runs)
import { riverData, riverGrid } from '../riverData.js';
import { createTiler } from '../tileMerge.js';
import { seasonalWater, seasonUniforms } from '../../render/Seasons.js';
import { SPARKLE_HEAD, sparkleUniforms } from '../../render/waterSparkle.js';
import { RIPPLES, RIPPLE_GLSL } from '../../render/Traces.js';

/**
 * River, stream and pond water (see Rivers) as one surface that fills the
 * trenches: each chunk gets a sheet sampled every 2 m close by (coarser
 * further off: see riverGrid) at the level of the water there (see
 * Rivers.waterAt), flat, running a little way on under the banks and cut off
 * cleanly there (see riverData), so the land itself cuts the waterline. So a
 * river flows straight out of its source pond, and two rivers meeting merge
 * into one sheet. At a lake or the sea it takes on that water's colour and
 * fades into it, so the two meet without a seam (it's drawn first, so the
 * lake doesn't show through it twice).
 *
 * The water is see-through, and flows: its surface runs downstream, little
 * humps of water and the ripples over them carried along by the current
 * (quicker where it's steeper), catching the sky and the sun as they go;
 * froth races down over rapids and falls. Waterfalls
 * throw blocky spray: cubes of water tumbling over the lip and splashing
 * up where it lands (all worked out on the GPU from the time).
 */
export function createRiverLayer(skyColor, skyTop = new Color(0x7fb4e6)) {
  const uniforms = { uTime: { value: 0 }, uSky: { value: skyColor }, uSkyTop: { value: skyTop }, uWaterLit: waterLit };
  const material = new MeshPhongMaterial({
    vertexColors: true,
    transparent: true,
    // (It never hides the lake's or sea's own sheet just under it, where it
    // fades out into one at its mouth: the two blend, with no edge between.)
    depthWrite: false,
    shininess: 120,
    specular: 0x8aa4bc,
    side: DoubleSide, // (seen from underneath, too)
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, sparkleUniforms, RIPPLES);
    shader.uniforms.uFlood = riverFlood;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uFlood;
        attribute vec4 flow;
        attribute float streaks;
        attribute float aMouth;
        varying float vMouth;
        varying vec4 vFlow;
        varying float vStreaks;
        varying vec2 vRiverWorld;
        varying float vRiverY;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vFlow = flow;
        vStreaks = streaks;
        vMouth = aMouth;
        vRiverWorld = (modelMatrix * vec4(transformed, 1.0)).xz;
        vRiverY = (modelMatrix * vec4(transformed, 1.0)).y;
        // (In flood: up the banks, all but where it's become the lake or the sea.)
        transformed.y += uFlood * ${FLOOD_RISE.toFixed(2)} * aMouth;
        // The current: little humps of water running downstream (quicker
        // and higher where it's steep, heaving over rapids), none at the banks.
        {
          float run = uTime * (0.8 + 2.2 * flow.z) * (1.0 + uFlood * aMouth);
          float mid = 1.0 - smoothstep(0.6, 1.0, abs(flow.y));
          float amp = (0.025 + 0.035 * flow.z + 0.12 * flow.w) * mid * step(0.01, flow.z) * streaks;
          transformed.y += amp * (0.6 * sin(flow.x * 0.8 - run * 0.8 + flow.y * 1.3) + 0.4 * sin(flow.x * 1.9 - run * 1.9 - flow.y * 2.1));
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uFlood;
        uniform vec3 uSky;
        uniform vec3 uSkyTop;
        uniform float uWaterLit;
        varying vec4 vFlow;
        varying float vStreaks;
        varying float vMouth;
        varying vec2 vRiverWorld;
        varying float vRiverY;
        float waterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float waterNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        // The water's surface, carried along by the current: in the river's
        // own frame (metres along it, and across it), so it runs downstream
        // and bends with the river. Swirls, and finer ripples over them.
        float riverSurface(vec2 f, float run) {
          vec2 q = vec2(f.x, f.y * 2.6);
          return waterNoise(vec2(q.x * 0.3 - run * 0.3, q.y * 0.5)) * 0.5
               + waterNoise(vec2(q.x * 0.8 - run * 0.85, q.y * 1.2 + 3.1)) * 0.32
               + waterNoise(vec2(q.x * 2.1 - run * 2.3, q.y * 2.8 - 7.0)) * 0.18;
        }
        ${SPARKLE_HEAD}
        ${TRI_GLSL}
        // (How a value carried on the surface changes per metre of a 2D frame laid on it: P.)
        vec2 gradIn(vec2 P, float f) {
          vec2 wx = dFdx(P), wy = dFdy(P);
          float det = wx.x * wy.y - wx.y * wy.x;
          if (abs(det) < 1e-9) return vec2(0.0);
          float ax = dFdx(f), ay = dFdy(f);
          return vec2(ax * wy.y - ay * wx.y, wx.x * ay - wy.x * ax) / det;
        }
        // (Per metre east and south, over the ground.)
        vec2 worldGrad(float f) { return gradIn(vRiverWorld, f); }
        // The frame the little triangles are laid out in: the ground's (east, south), riding the
        // current; or, on a fall's steep face, the face's own (across it, and up it), falling.
        vec2 triP;
        float triSteep;
        // Its little triangles carried downstream with the current, as the real water's are: the way
        // downstream from how the distance along the river changes over the ground, in steps of way and
        // speed, so a stretch moves as one.
        vec2 rdrift;
        vec2 riverDrift() {
          if (vFlow.z < 0.01 || vFlow.w > 0.5) return vec2(0.0);
          vec2 g = worldGrad(vFlow.x);
          if (length(g) < 0.2) return vec2(0.0);
          float a = floor(atan(g.y, g.x) / 0.3927 + 0.5) * 0.3927, sp = floor((0.6 + 2.0 * vFlow.z) / 0.25 + 0.5) * 0.25;
          return vec2(cos(a), sin(a)) * sp * uTime * (1.0 + uFlood);
        }
        ${RIPPLE_GLSL}`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        /* glsl */ `#include <normal_fragment_begin>
        {
          // The surface's facets, then the flowing ripples over them (as a
          // bump on the surface: see perturbNormalArb).
          vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
          vec3 geo = normalize(cross(px, py));
          // (Still water, a pond's, with no current to carry its ripples: a
          // slow, gentle stir over it where it lies, not the river's run.)
          float still = 1.0 - step(0.01, vFlow.z);
          vec2 fp = mix(vFlow.xy, vec2(vRiverWorld.x * 0.5, vRiverWorld.y * 0.19), still);
          float run = uTime * mix(0.8 + 2.2 * vFlow.z, 0.1, still);
          // (Close to, sampled at the middle of its little triangle (riding the current), so each
          // triangle's a flat facet of its own, as the lakes' are; its slope's way still the river's.)
          rdrift = riverDrift();
          vec2 fpSmooth = fp;
          vec3 nW = (vec4(geo, 0.0) * viewMatrix).xyz;
          triSteep = 1.0 - smoothstep(0.45, 0.55, abs(nW.y));
          if (abs(nW.y) < 0.55) {
            // (A fall's face: across it (the way snapped to an eighth, so a face keeps one frame), and up
            // it; its triangles tumbling down it as fast as the water falls.)
            float a = floor(atan(nW.z, nW.x) / 0.7854 + 0.5) * 0.7854;
            vec2 across = vec2(-sin(a), cos(a));
            triP = vec2(dot(vRiverWorld, across), vRiverY + uTime * (3.0 + 2.0 * vFlow.z));
          } else triP = vRiverWorld - rdrift;
          {
            vec2 off = (triCentre(triP) - triP) * ${pixelNear};
            fp += vec2(dot(gradIn(triP, fpSmooth.x), off), dot(gradIn(triP, fpSmooth.y), off));
          }
          // (Its slope taken along and across the flow, then carried onto
          // the screen by the chain rule: smooth, where the screen
          // derivatives of the noise itself would sparkle pixel by pixel.)
          float e = 0.3;
          float h = riverSurface(fp, run);
          vec2 hs = vec2(riverSurface(fp + vec2(e, 0.0), run) - h, riverSurface(fp + vec2(0.0, e * 0.25), run) - h) / vec2(e, e * 0.25);
          float bump = (0.12 - 0.05 * still + 0.18 * min(1.0, vFlow.z) + 0.5 * vFlow.w) * (1.0 - smoothstep(30.0, 140.0, length(vViewPosition))) * vStreaks;
          vec2 dh = (hs.x * vec2(dFdx(fpSmooth.x), dFdy(fpSmooth.x)) + hs.y * vec2(dFdx(fpSmooth.y), dFdy(fpSmooth.y))) * bump;
          vec3 r1 = cross(py, geo), r2 = cross(geo, px);
          float det = dot(px, r1);
          vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
          float tilt = length(grad) / max(abs(det), 1e-9);
          grad *= min(1.0, 0.5 / max(tilt, 1e-6)); // (never tipped more than about 27°)
          normal = normalize(abs(det) * geo - grad);
          if (dot(normal, vec3(0.0, 0.0, 1.0)) < 0.0 && dot(geo, vec3(0.0, 0.0, 1.0)) > 0.0) normal = geo;
        }`,
      )
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `{
          // flow: x = metres along the river, y = out from its middle (1 at
          // the channel's edge), z = speed, w = white water.
          float run = uTime * (0.8 + 2.2 * vFlow.z);
          vec3 V = normalize(vViewPosition); // (towards the eye)
          float nv = clamp(dot(normal, V), 0.0, 1.0);
          float fres = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
          vec3 R = (vec4(reflect(-V, normal), 0.0) * viewMatrix).xyz;
          vec3 sky = mix(uSky, uSkyTop, pow(clamp(R.y, 0.0, 1.0), 0.35));
          gl_FragColor.rgb = mix(gl_FragColor.rgb, sky, fres * 0.75 * (1.0 - vFlow.w));
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, fres * 0.6);
          // White water: froth racing down over rapids and falls, a little
          // along the banks where it's quick.
          float froth = waterNoise(vec2(vFlow.x * 0.7 - run * 0.9, vFlow.y * 3.2)) * 0.65 + waterNoise(vec2(vFlow.x * 1.8 - run * 2.0, vFlow.y * 6.0 + 5.0)) * 0.35;
          float white = vFlow.w * smoothstep(0.55 - 0.45 * vFlow.w, 0.85 - 0.3 * vFlow.w, froth);
          white = max(white, smoothstep(0.85, 1.05, abs(vFlow.y)) * smoothstep(0.6, 0.8, froth) * 0.35 * min(1.0, vFlow.z * 0.6) * vStreaks);
          // (In flood: brown with the mud it's carrying, churning white wherever it runs.)
          float flood = uFlood * vMouth;
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.43, 0.36, 0.25) * uWaterLit, flood * 0.6);
          gl_FragColor.a = mix(gl_FragColor.a, 0.92, flood * 0.6);
          white = max(white, flood * step(0.01, vFlow.z) * smoothstep(0.6, 0.9, froth) * 0.55);
          // (Bubbles and specks of scum riding the current, always: so even a
          // slow, smooth river shows which way it's going, and how fast.)
          float drift = uTime * (0.6 + 2.0 * vFlow.z) * (1.0 + uFlood);
          float flecks = step(0.01, vFlow.z) * (1.0 - vFlow.w) * smoothstep(0.74, 0.88, waterNoise(vec2(vFlow.x * 1.4 - drift * 1.4, vFlow.y * 9.0 + 11.0))) * (0.3 + 0.25 * min(1.0, vFlow.z));
          white = max(white, flecks * vStreaks * 0.0); // (the moving triangles show the current now)
          gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.93, 0.97, 0.98) * uWaterLit, white * 0.85);
          gl_FragColor.a = mix(gl_FragColor.a, 1.0, white * 0.7);
          // Sun glitter on the smooth stretches (not under a cloud's shadow), and rings in the rain.
          float calm = (1.0 - vFlow.w) * (1.0 - white);
          // (Firelight on it: see torchGlint.)
          ${TORCH_GLINT}
          gl_FragColor.rgb += sunGlitter(vRiverWorld, normal, -V, uTime) * calm * (1.0 - uCloudStrength * texture2D(uCloudShadow, (vCloudXZ - uCloudOrigin) / uCloudSize).r * 1.6);
          gl_FragColor.rgb += rainRings(vRiverWorld, uTime) * 0.2 * calm;
          { float sr = splashRings(vRiverWorld); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.93, 0.97, 1.0) * uWaterLit, sr); gl_FragColor.a = max(gl_FragColor.a, sr); } // (splashes' rings: see Traces)
          gl_FragColor.a *= vMouth; // (giving way to the lake or sea it runs into)
          // (In little squares, close to, as the lakes are: see pixelWater.)
          ${pixelShade('triP')}
          // (On a fall's face, white as it is, each triangle stands out more: brighter and darker in turn.)
          if (triSteep > 0.0) {
            float tph = fract(sin(dot(triCentre(triP) * 3.0, vec2(41.3, 289.1))) * 43758.5453);
            gl_FragColor.rgb *= mix(1.0, 0.82 + 0.3 * tph, triSteep * ${pixelNear});
          }
        }
        #include <fog_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'river-v10';
  seasonalWater(material); // ponds freeze in winter

  // Waterfall spray: little flat triangles of water, each flying on its own arc (start, velocity,
  // how long it lives, when it starts), tumbling over and over, and shrinking away as it lands.
  const cube = new BufferGeometry();
  cube.setAttribute('position', new Float32BufferAttribute([0, 0.76, 0, -0.66, -0.38, 0, 0.66, -0.38, 0], 3));
  cube.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  const sprayMaterial = new MeshLambertMaterial({ color: 0xeef7fa, emissive: 0x4a6068, side: DoubleSide });
  sprayMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWinter = seasonUniforms.uWinter;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uTime;
uniform float uWinter;
attribute vec3 aStart;
attribute vec3 aVelocity;
attribute vec3 aLife;
attribute float aIce;
// (A drop's tumble: turned about two ways at once, by its own phase and its age.)
mat3 sprayTumble() {
  float age = fract(uTime / aLife.x + aLife.y) * aLife.x;
  float s1 = aLife.y * 40.0 + age * 5.0, s2 = aLife.y * 23.0 + age * 7.0;
  mat3 a = mat3(cos(s1), 0.0, sin(s1), 0.0, 1.0, 0.0, -sin(s1), 0.0, cos(s1));
  mat3 b = mat3(1.0, 0.0, 0.0, 0.0, cos(s2), sin(s2), 0.0, -sin(s2), cos(s2));
  return a * b;
}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = sprayTumble() * normal;')
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `// aLife: x = lifetime (s), y = phase (0..1), z = size.
        float age = fract(uTime / aLife.x + aLife.y) * aLife.x;
        float k = age / aLife.x;
        vec3 p = sprayTumble() * position * 1.35;
        float frozen = 1.0 - aIce * smoothstep(0.35, 0.8, uWinter); // (none off a frozen fall)
        vec3 transformed = p * aLife.z * (1.0 - k * k) * frozen + aStart + aVelocity * age + vec3(0.0, -4.9 * age * age, 0.0);`,
      );
  };
  sprayMaterial.customProgramCacheKey = () => 'spray-tri';

  // Waterfall mist: soft, pale puffs billowing up from the foot of a fall,
  // swelling and thinning away, always facing you.
  const mistMaterial = new MeshBasicMaterial({ color: 0xeef4f6, transparent: true, depthWrite: false });
  mistMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uMistLight = mistLight;
    shader.uniforms.uWinter = seasonUniforms.uWinter;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWinter;\nattribute vec3 aMist;\nattribute vec4 aMistLife;\nattribute float aMistIce;\nvarying vec2 vMistUv;\nvarying float vMistAlpha;')
      .replace(
        '#include <project_vertex>',
        /* glsl */ `// aMistLife: x = lifetime (s), y = phase (0..1), z = size, w = rise.
        float age = fract(uTime / aMistLife.x + aMistLife.y);
        vec3 centre = aMist + vec3(sin(aMistLife.y * 40.0 + uTime * 0.3) * 0.8 * age, age * aMistLife.w, cos(aMistLife.y * 31.0 + uTime * 0.25) * 0.8 * age);
        vec4 mvPosition = modelViewMatrix * vec4(centre, 1.0);
        mvPosition.xy += position.xy * aMistLife.z * (0.5 + 1.1 * age);
        gl_Position = projectionMatrix * mvPosition;
        vMistUv = position.xy;
        vMistAlpha = sin(3.14159 * age) * (1.0 - aMistIce * smoothstep(0.35, 0.8, uWinter));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMistLight;\nvarying vec2 vMistUv;\nvarying float vMistAlpha;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= uMistLight;\ndiffuseColor.a *= vMistAlpha * 0.3 * (1.0 - smoothstep(0.12, 0.5, length(vMistUv)));',
      );
  };
  mistMaterial.customProgramCacheKey = () => 'mist-ice';
  const puff = new PlaneGeometry(1, 1);
  puff.deleteAttribute('normal');
  puff.deleteAttribute('uv');

  function mist({ mist: at, mistLife, mistIce }) {
    const geometry = new InstancedBufferGeometry();
    geometry.index = puff.index;
    geometry.setAttribute('position', puff.attributes.position);
    geometry.setAttribute('aMist', new InstancedBufferAttribute(at, 3));
    geometry.setAttribute('aMistLife', new InstancedBufferAttribute(mistLife, 4));
    geometry.setAttribute('aMistIce', new InstancedBufferAttribute(mistIce ?? new Float32Array(at.length / 3), 1));
    geometry.instanceCount = at.length / 3;
    const mesh = new Mesh(geometry, mistMaterial);
    // (It moves on the GPU: its bounds take in where every puff rises and swells to.)
    let rise = 0, puffSize = 0;
    for (let k = 0; k < mistLife.length; k += 4) (rise = Math.max(rise, mistLife[k + 3])), (puffSize = Math.max(puffSize, mistLife[k + 2]));
    geometry.boundingSphere = boundsOf(at, rise + puffSize * 1.6 + 1);
    mesh.renderOrder = 3; // (over the water)
    mesh.name = 'mist';
    return mesh;
  }

  /** The spray of a chunk's waterfalls (see riverData), as a mesh. */
  function spray({ starts, velocities, lives, ice }) {
    const geometry = cube.clone();
    geometry.setAttribute('aStart', new InstancedBufferAttribute(starts, 3));
    geometry.setAttribute('aVelocity', new InstancedBufferAttribute(velocities, 3));
    geometry.setAttribute('aLife', new InstancedBufferAttribute(lives, 3));
    geometry.setAttribute('aIce', new InstancedBufferAttribute(ice ?? new Float32Array(lives.length / 3), 1));
    const mesh = new InstancedMesh(geometry, sprayMaterial, starts.length / 3);
    // (It moves on the GPU: its bounds take in everywhere a drop flies.)
    mesh.boundingSphere = boundsOf(starts, throwReach(velocities, (i) => lives[i * 3]) + 1);
    mesh.name = 'spray';
    return mesh;
  }

  // Far off (past some 400 m: see TILE_LOD), the rivers of several chunks
  // drawn as one (see tileMerge): one draw for a square, not one a chunk.
  const TILE_LOD = 2;
  let tiler = null;
  const tilerFor = (config) => (tiler ??= createTiler({ chunkSize: config.chunkSize, material, name: 'river', renderOrder: 0, pad: 0.5 }));

  return {
    name: 'rivers',
    material,
    get tileGroup() {
      return tiler?.group ?? null;
    },
    tilesFor: (config) => tilerFor(config).group,

    update(time) {
      uniforms.uTime.value = time;
      tiler?.flush();
    },

    // (At every level of detail, on a grid as fine as its land's: see riverGrid. Far off, merged.)
    reuseKey: ({ resolution, config, lod }) => `${lod >= TILE_LOD ? 'tiled:' : ''}grid:${riverGrid(config, resolution)}`,

    build({ cx, cz, lod, resolution, generator, config, prepared }) {
      if (!generator.rivers) return null;
      // (Worked out by the chunk's worker, or here.)
      const data = prepared && prepared.river !== undefined ? prepared.river : riverData(generator, config, cx, cz, riverGrid(config, resolution));
      if (!data) return null;
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(data.positions, 3));
      geometry.setAttribute('color', new BufferAttribute(data.colors, 4));
      geometry.setAttribute('flow', new BufferAttribute(data.flows, 4));
      geometry.setAttribute('streaks', new BufferAttribute(data.streaks, 1));
      geometry.setAttribute('aMouth', new BufferAttribute(data.mouths, 1));
      geometry.setAttribute('aFreeze', new BufferAttribute(data.freezes, 1));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius += 0.5; // (the current heaves it a little)
      const group = new Group();
      group.name = 'rivers';
      if (lod >= TILE_LOD) {
        // (Far off: into its square's one mesh; this chunk keeps only a handle on it.)
        group.userData.tile = tilerFor(config).add(cx, cz, geometry);
        group.userData.geometry = geometry;
      } else {
        const mesh = new Mesh(geometry, material);
        mesh.name = 'river';
        mesh.renderOrder = 0; // before the lake or sea, so where it runs on over one that doesn't show through
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      const falls = data.spray ? spray(data.spray) : null;
      if (falls) group.add(falls);
      if (data.spray?.mist) group.add(mist(data.spray));
      return group;
    },

    dispose(group) {
      if (group.userData.tile) (tiler?.remove(group.userData.tile), (group.userData.tile = null), group.userData.geometry?.dispose());
      for (const child of group.children) {
        if (child.name === 'mist') {
          child.geometry.index = null; // (the puff's shape is shared)
          child.geometry.deleteAttribute('position');
        }
        child.geometry.dispose();
        if (child.isInstancedMesh) child.dispose();
      }
    },
  };
}
