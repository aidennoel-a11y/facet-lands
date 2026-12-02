import {
  AdditiveBlending, BoxGeometry, BufferGeometry, DoubleSide, Float32BufferAttribute, BufferAttribute, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Euler, Group, IcosahedronGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, PlaneGeometry, Quaternion, RepeatWrapping, Sprite, SpriteMaterial, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../noise/random.js';
import { LANDMARKS } from './landmarkSites.js';
const MOSS_GREEN = new Color(0x4a6a3a);
import { fallIce } from './riverData.js';

const tint = new Color(), m4 = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s3 = new Vector3();

/** A faceted model from coloured pieces (as the game's other things), merged into one geometry. */
class Kit {
  constructor(seed) {
    this.list = [];
    this.rand = mulberry32(seed);
  }

  add(geo, color, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], jitter = 0.08) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s3.set(sx, sy, sz)));
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let k = 0; k < pos.count; k += 3) {
      tint.set(color).multiplyScalar(1 - jitter + this.rand() * jitter * 2);
      for (let v = 0; v < 3; v++) col.set([tint.r, tint.g, tint.b], (k + v) * 3);
    }
    g.setAttribute('color', new BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }

  /** A limb or a trunk from a to b, radius r0 tapering to r1. */
  limb(a, b, r0, r1, color, sides = 7) {
    const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    const g = new CylinderGeometry(r1, r0, len, sides).translate(0, len / 2, 0);
    g.applyQuaternion(q.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize()));
    return this.add(g, color, a);
  }

  build(ground = null) {
    const g = mergeGeometries(this.list);
    // (The faces sunk wholly in the ground, never seen, left out.)
    if (ground) {
      const pos = g.attributes.position.array, col = g.attributes.color.array, n = pos.length / 3;
      const below = (i) => {
        const d = ground(pos[i * 3], pos[i * 3 + 2]) - pos[i * 3 + 1];
        return d > 0.1 && d < 4; // (just under the surface: not a vault or a tunnel built down there)
      };
      let w = 0;
      for (let i = 0; i + 2 < n; i += 3) {
        if (below(i) && below(i + 1) && below(i + 2)) continue;
        if (w !== i) (pos.copyWithin(w * 3, i * 3, i * 3 + 9), col.copyWithin(w * 3, i * 3, i * 3 + 9));
        w += 3;
      }
      if (w < n) {
        g.setAttribute('position', new BufferAttribute(pos.slice(0, w * 3), 3));
        g.setAttribute('color', new BufferAttribute(col.slice(0, w * 3), 3));
      }
    }
    g.computeVertexNormals();
    return g;
  }
}


// (A shape's corners pushed in and out a little, the same for every face
// that shares one: rock and ice and bark, not boxes.)
function jitter(geo, amount, seed) {
  const g = geo.index ? geo.toNonIndexed() : geo, pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const h = Math.sin(Math.round(x * 50) * 12.9898 + Math.round(y * 50) * 78.233 + Math.round(z * 50) * 37.719 + seed) * 43758.5453;
    const f = 1 + amount * ((h - Math.floor(h)) * 2 - 1);
    pos.setXYZ(i, x * f, y * f, z * f);
  }
  return g;
}

// (Smooth wobble, and a colour picked by place: the same each time it's built.)
/**
 * A landmark's water seen from under it, as water is: past Snell's window
 * (some 49° off straight up) a silvery mirror, the water under it shown
 * back rippling; a bright ring at the window's edge; inside it the sky,
 * wavering. (Its top side as before.)
 */
function underside(material, time) {
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;\nuniform float uWaterTime;')
      .replace(
        '#include <fog_fragment>',
        /* glsl */ `#include <fog_fragment>
        if (cameraPosition.y < vWaterWorld.y) { // (from below: a flat sheet, so where the eye is says which side's seen)
          vec3 V = normalize(cameraPosition - vWaterWorld);
          float sh = 0.5 + 0.5 * sin(vWaterWorld.x * 0.9 + uWaterTime * 1.3) * sin(vWaterWorld.z * 0.8 - uWaterTime * 1.1);
          float nv = abs(V.y) + (sh - 0.5) * 0.08;
          float rd = (nv - 0.7) / 0.06, win = smoothstep(0.62, 0.78, nv), ring = exp(-rd * rd);
          #ifdef USE_FOG
          vec3 deep = fogColor;
          #else
          vec3 deep = vec3(0.08, 0.3, 0.34);
          #endif
          vec3 mirrored = deep * (1.5 + 0.6 * sh) + vec3(0.1, 0.14, 0.15) * (0.6 + 0.8 * sh);
          vec3 through = vec3(0.55, 0.72, 0.85) * (0.85 + 0.3 * sh);
          gl_FragColor = vec4(mix(mirrored, through, win) + vec3(0.35, 0.42, 0.46) * ring, 0.97);
          #ifdef USE_FOG
          gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
          #endif
        }`,
      );
  };
  material.customProgramCacheKey = () => 'landmark-water-under';
}

const wob2 = (x, z) => Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.41 - x * 0.07) * 0.7 + 0.3 * Math.sin(x * 1.3 + z * 1.7);
const pick2 = (list, x, z) => list[Math.abs(Math.floor(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453)) % list.length];

/** A rounded lump (a rock, a clump of leaves, a mass of ice): `size` m, squashed by `scale`. */
function blob(k, col, at, size, scale = [1, 1, 1], rough = 0.2) {
  return k.add(jitter(new IcosahedronGeometry(size, 1), rough, at[0] * 3.1 + at[2] * 1.7), col, at, [0, (at[0] * 7 + at[2] * 3) % 6.28, 0], scale, 0.1);
}

/** A crystal: a six-sided prism with a pointed tip, from its foot `at`, tilted. */
function crystal(k, col, at, len, rad, tilt = [0, 0, 0]) {
  const geo = mergeGeometries([new CylinderGeometry(rad, rad, len, 6).translate(0, len / 2, 0).toNonIndexed(), new ConeGeometry(rad, rad * 2.2, 6).translate(0, len + rad * 1.1, 0).toNonIndexed()]);
  return k.add(geo, col, at, tilt, [1, 1, 1], 0.06);
}


/**
 * The landmarks themselves (where: see landmarkSites): each one's model,
 * what of it is solid (circles you can't walk through, or stand on top
 * of), its water (a lake, a pool, the falls' basin: to swim in and drink,
 * clean or hot), and what it gives the first time it's found. Only the
 * ones within 900 m are built.
 */
export class Landmarks {
  constructor(scene, generator) {
    this.scene = scene;
    this.generator = generator;
    this.built = new Map(); // key -> { site, group, solids, water }
    this.material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.iceMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.86 });
    this.glowMaterial = new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85 });
    this.waterMats = {
      clear: new MeshLambertMaterial({ color: 0x2e7a8a, transparent: true, opacity: 0.78, depthWrite: false }),
      crystal: new MeshLambertMaterial({ color: 0x3aa8c0, transparent: true, opacity: 0.72, depthWrite: false }),
      dark: new MeshLambertMaterial({ color: 0x2a4a3a, transparent: true, opacity: 0.86, depthWrite: false }),
      hot: new MeshLambertMaterial({ color: 0x5ac8c0, transparent: true, opacity: 0.8, depthWrite: false }),
      turq: new MeshLambertMaterial({ color: 0x3ab4b0, transparent: true, opacity: 0.8, depthWrite: false }),
      tar: new MeshLambertMaterial({ color: 0x0d0c0b, emissive: 0x050505 }), // (thick and black: nothing shows through it)
      deep: new MeshLambertMaterial({ color: 0x1d4f86, transparent: true, opacity: 0.84, depthWrite: false }),
    };
    // (Seen from under it too: see underside.)
    this.waterTime = { value: 0 };
    for (const [k, m] of Object.entries(this.waterMats)) if (k !== 'tar') underside(m, this.waterTime);
    this.wait = 0;
    this.time = 0;
  }

  #ground(x, z) {
    return this.generator.getHeight(x, z);
  }

  /** The water of a basin site: its level (lowest of its rim, a little under), and how far it reaches. */
  #lake(site) {
    const b = LANDMARKS[site.kind].basin;
    return { level: this.generator.landmarks.levelOf(site), r: b.r * 1.02 };
  }

  /**
   * The land of a hollow drawn again, finer than the land round about (a
   * vertex every metre or so out to `R`), a little rough, coloured by
   * `paint(x, z, y, slope, t)` (t: how far out, 0..1), laid just over the
   * land so it shows instead.
   */
  #surface(site, R, paint, rough = 0.5, lift = 0.06) {
    const rings = 46, segs = 140, pos = [], col = [], c = new Color();
    const P = [];
    for (let i = 0; i <= rings; i++) {
      const row = [], rr = (i / rings) * R;
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr, t = i / rings;
        row.push([x, this.#ground(site.x + x, site.z + z) + lift + rough * (1 - t) * (0.5 + 0.5 * wob2(x * 2.3, z * 2.3)), z, t]);
      }
      P.push(row);
    }
    const tri = (a, b, d) => {
      const slope = Math.hypot(b[1] - a[1], d[1] - a[1]) / Math.max(0.5, Math.hypot(b[0] - a[0], b[2] - a[2]));
      const m = [(a[0] + b[0] + d[0]) / 3, (a[1] + b[1] + d[1]) / 3, (a[2] + b[2] + d[2]) / 3];
      c.set(paint(m[0], m[2], m[1], slope, a[3])).multiplyScalar(0.92 + 0.16 * (0.5 + 0.5 * wob2(m[0] * 7, m[2] * 7)));
      for (const v of [a, b, d]) (pos.push(v[0], v[1], v[2]), col.push(c.r, c.g, c.b));
    };
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const j2 = (j + 1) % segs, a = P[i][j], b = P[i + 1][j], d = P[i + 1][j2], e2 = P[i][j2];
        tri(a, d, b);
        tri(a, e2, d);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new Mesh(geo, this.material);
    m.receiveShadow = true;
    return m;
  }

  /** A sheet of ice, its top `top(x, z)` (-Infinity where there's none), out to `R`: hidden under the land where it's thinner than nothing. */
  #iceSheet(top, R, paint) {
    const rings = 34, segs = 90, pos = [], col = [], c = new Color(), P = [];
    for (let i = 0; i <= rings; i++) {
      const row = [], rr = (i / rings) * R * 0.999;
      for (let j = 0; j < segs; j++) {
        const a = (j / segs) * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr, gr = this.#ground(this.siteX + x, this.siteZ + z);
        const t = top(x, z), y = Number.isFinite(t) && t > gr ? t : gr - 1.5;
        row.push([x, y, z, y - gr]);
      }
      P.push(row);
    }
    const tri = (a, b, d) => {
      const slope = Math.hypot(b[1] - a[1], d[1] - a[1]) / Math.max(0.5, Math.hypot(b[0] - a[0], b[2] - a[2]));
      c.set(paint((a[0] + b[0] + d[0]) / 3, (a[2] + b[2] + d[2]) / 3, a[1], slope, Math.min(a[3], b[3], d[3])));
      for (const v of [a, b, d]) (pos.push(v[0], v[1], v[2]), col.push(c.r, c.g, c.b));
    };
    for (let i = 0; i < rings; i++) {
      for (let j = 0; j < segs; j++) {
        const j2 = (j + 1) % segs;
        tri(P[i][j], P[i + 1][j2], P[i + 1][j]);
        tri(P[i][j], P[i][j2], P[i + 1][j2]);
      }
    }
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new Mesh(geo, this.material);
    m.castShadow = m.receiveShadow = true;
    return m;
  }

  // (A soft round puff, for steam, mist and spray.)
  #puff() {
    return (this.puffTex ??= (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      return new CanvasTexture(c);
    })());
  }

  #disc(group, r, level, mat, x = 0, z = 0) {
    const m = new Mesh(new CircleGeometry(r, 40).rotateX(-Math.PI / 2), mat);
    m.position.set(x, level, z);
    m.renderOrder = 2;
    group.add(m);
    return m;
  }

  // (The white water of falls, its spray and foam.)
  #fallsMaterials() {
    const tex = (this.fallsTexture ??= (() => {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 128;
      const x = c.getContext('2d');
      x.fillStyle = 'rgba(200,230,255,0.35)';
      x.fillRect(0, 0, 32, 128);
      for (let i = 0; i < 60; i++) {
        x.fillStyle = `rgba(255,255,255,${0.3 + Math.random() * 0.6})`;
        x.fillRect(Math.random() * 32, Math.random() * 128, 1 + Math.random() * 4, 10 + Math.random() * 40);
      }
      const t = new CanvasTexture(c);
      t.wrapS = t.wrapT = RepeatWrapping;
      return t;
    })());
    this.fallsMat ??= new MeshBasicMaterial({ map: tex, color: 0xeef8ff, transparent: true, opacity: 0.9, depthWrite: false, side: DoubleSide });
    this.sprayMat ??= new SpriteMaterial({ map: this.#puff(), color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    this.foamMat ??= new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
    this.veilMat ??= new MeshBasicMaterial({ map: tex, color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, side: DoubleSide });
  }

  // --- Each kind ------------------------------------------------------------------

  #build(site) {
    // (The falls come down the uphill side of their pool: the cliff there faces downhill.)
    if (site.kind === 'hotPools') {
      let best = -Infinity, up = 0;
      for (let n = 0; n < 16; n++) {
        const a = (n / 16) * Math.PI * 2, h = this.#ground(site.x + Math.cos(a) * 24, site.z + Math.sin(a) * 24);
        if (h > best) (best = h), (up = a);
      }
      site = { ...site, rot: up };
    }
    const g = new Group(), solids = [], R = mulberry32(site.seed), r = (a, b) => a + (b - a) * R();
    (this.siteX = site.x), (this.siteZ = site.z);
    const pick = (list) => list[Math.floor(R() * list.length)];
    const y0 = this.#ground(site.x, site.z);
    g.position.set(site.x, 0, site.z);
    const local = (u, v) => [Math.cos(site.rot) * u - Math.sin(site.rot) * v, Math.sin(site.rot) * u + Math.cos(site.rot) * v];
    const gy = (dx, dz) => this.#ground(site.x + dx, site.z + dz);
    const at = (u, v) => {
      const [dx, dz] = local(u, v);
      return [dx, gy(dx, dz), dz];
    };
    const solid = (dx, dz, rad, top) => solids.push({ x: site.x + dx, z: site.z + dz, r: rad, top });
    const waters = [];
    let steam = null, falls = null, ribbons = null, frozen = null;
    const k = new Kit(site.seed), glow = new Kit(site.seed + 1), icy = new Kit(site.seed + 2);
    // (Grass tufts and ferns, the little green round a place that makes it sit in the land.)
    const tufts = (n, rad, cols = [0x5a8a3a, 0x4a7a32, 0x6a9a44]) => {
      for (let i = 0; i < n; i++) {
        const a = r(0, Math.PI * 2), d = r(0.3, 1) * rad, x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z);
        for (let j = 0; j < 4; j++) k.add(new ConeGeometry(0.06, r(0.4, 0.9), 3), pick(cols), [x + r(-0.25, 0.25), y + 0.2, z + r(-0.25, 0.25)], [r(-0.4, 0.4), r(0, 3), r(-0.4, 0.4)]);
      }
    };
    const fern = (x, y, z, size = 1, col = 0x4a7a32) => {
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2;
        k.add(new BoxGeometry(0.22 * size, 0.03, 0.9 * size), col, [x + Math.cos(a) * 0.35 * size, y + 0.3 * size, z + Math.sin(a) * 0.35 * size], [0.5, -a + Math.PI / 2, 0]);
      }
    };
    switch (site.kind) {
      case 'elderTree': {
        // A vast old oak, centuries old: a fluted, leaning trunk swelling at
        // its foot into buttress roots that crawl out over the ground; bark
        // in deep ridges, a hollow in its side, moss on its north face; great
        // crooked boughs and a crown of a hundred clumps of leaves; ferns and
        // mushrooms and fallen leaves round its foot.
        const bark = [0x4e3c2a, 0x5a4632, 0x46362a], moss = [0x4a6a34, 0x56783a], leaf = [0x2e5a24, 0x3a6a2a, 0x467a32, 0x2a4e20, 0x52843a];
        const S = 1.5; // (everything half again as big as it's laid out)
        const P = (x, y, z) => [x * S, y0 - 0.6 + y * S, z * S];
        // The trunk: five lengths, each leaning a little and narrowing.
        let px = 0, py = -0.5, pz = 0, rad = 3.4;
        const spine = [];
        for (let i = 0; i < 5; i++) {
          const nx = px + r(-0.5, 0.5), ny = py + 3.6, nz = pz + r(-0.5, 0.5), nr = rad * 0.86;
          k.limb(P(px, py, pz), P(nx, ny, nz), rad * S, nr * S, bark[i % 3], 10);
          spine.push([nx, ny, nz, nr]);
          (px = nx), (py = ny), (pz = nz), (rad = nr);
        }
        // Bark ridges up the trunk.
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2, h = r(5, 12);
          k.add(new BoxGeometry(0.35 * S, h * S, 0.4 * S), bark[i % 3], P(Math.cos(a) * 3.0, h / 2 - 0.2, Math.sin(a) * 3.0), [0, -a, r(-0.06, 0.06)]);
        }
        // The hollow, and moss on the trunk's shady side.
        k.add(new BoxGeometry(1.4 * S, 2.2 * S, 0.6 * S), 0x1a1410, P(Math.cos(0.6) * 3.0, 3.2, Math.sin(0.6) * 3.0), [0, -0.6 + Math.PI / 2, 0]);
        for (let i = 0; i < 10; i++) k.add(new BoxGeometry(r(0.6, 1.4) * S, r(0.8, 2) * S, 0.25 * S), pick(moss), P(Math.cos(-1.6 + r(-0.7, 0.7)) * 3.15, r(0.3, 6), Math.sin(-1.6 + r(-0.7, 0.7)) * 3.15), [0, r(0, 3), 0]);
        // Buttress roots, two lengths each, down into the ground.
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + r(-0.2, 0.2), o1 = r(4, 5.5), o2 = o1 + r(2, 4);
          k.limb(P(Math.cos(a) * 1.8, 2.6, Math.sin(a) * 1.8), P(Math.cos(a) * o1, 0.2, Math.sin(a) * o1), 1.25 * S, 0.7 * S, bark[i % 3], 6);
          k.limb(P(Math.cos(a) * o1, 0.2, Math.sin(a) * o1), P(Math.cos(a + r(-0.2, 0.2)) * o2, -0.6, Math.sin(a + r(-0.2, 0.2)) * o2), 0.7 * S, 0.25 * S, i % 3 ? bark[1] : moss[0], 5);
        }
        // Great boughs, crooked, each splitting into two or three, leaves at their ends.
        const tips = [];
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + r(-0.3, 0.3), from = spine[Math.floor(r(2, 4.99))];
          const mid = [from[0] + Math.cos(a) * r(4, 6), from[1] + r(2, 4), from[2] + Math.sin(a) * r(4, 6)];
          k.limb(P(from[0], from[1], from[2]), P(...mid), 1.3 * S, 0.8 * S, bark[i % 3], 7);
          for (let j = 0; j < 3; j++) {
            const b = a + r(-0.7, 0.7), end = [mid[0] + Math.cos(b) * r(3, 6), mid[1] + r(1, 4), mid[2] + Math.sin(b) * r(3, 6)];
            k.limb(P(...mid), P(...end), 0.75 * S, 0.3 * S, bark[(i + j) % 3], 5);
            tips.push(end);
          }
        }
        tips.push([px, py + 3, pz]);
        // The crown: clumps of leaves round every bough's end, in many greens, heavier and darker below.
        for (const [tx, ty, tz] of tips) {
          for (let j = 0; j < 5; j++) blob(k, pick(leaf), P(tx + r(-3, 3), ty + r(-1.5, 2.5), tz + r(-3, 3)), r(2.2, 3.6) * S, [1, r(0.6, 0.85), 1], 0.3);
        }
        for (let j = 0; j < 12; j++) blob(k, leaf[3], P(r(-9, 9), r(13, 16), r(-9, 9)), r(2.5, 3.5) * S, [1, 0.5, 1], 0.25); // (the shaded underside)
        // Round its foot: ferns, mushrooms, fallen leaves and acorns.
        for (let i = 0; i < 14; i++) {
          const a = r(0, Math.PI * 2), d = r(6, 13) * S, x = Math.cos(a) * d, z = Math.sin(a) * d;
          fern(x, gy(x, z), z, r(0.9, 1.5));
        }
        for (let i = 0; i < 12; i++) {
          const a = r(0, Math.PI * 2), d = r(5, 9) * S, x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z);
          k.add(new CylinderGeometry(0.05, 0.06, 0.25, 5), 0xe8dcc0, [x, y + 0.12, z]).add(new CylinderGeometry(0.22, 0.05, 0.12, 7), pick([0xb8502a, 0xc8a060, 0x8a5a3a]), [x, y + 0.28, z]);
        }
        // (Fallen leaves, lying flat on the ground as it slopes.)
        for (let i = 0; i < 60; i++) {
          const a = r(0, Math.PI * 2), d = r(4, 16) * S, x = Math.cos(a) * d, z = Math.sin(a) * d;
          const sx = (gy(x + 0.4, z) - gy(x - 0.4, z)) / 0.8, sz = (gy(x, z + 0.4) - gy(x, z - 0.4)) / 0.8;
          k.add(new BoxGeometry(0.35, 0.01, 0.25), pick([0x8a6a2a, 0x6a7a2a, 0xa07a3a]), [x, gy(x, z) + 0.015, z], [Math.atan(sz), 0, -Math.atan(sx)], [1, 1, 1], 0.15);
        }
        tufts(20, 18 * S);
        solid(0, 0, 3.4 * S, y0 + 40);
        break;
      }
      case 'stoneArch': {
        // A great arch of banded sandstone, weathered round, some 40 m
        // across and 28 m high: two massive legs on aprons of rubble, the
        // span thinning to its crown, streaked dark with desert varnish. All
        // round it, the rock country it stands in: massive boulders, some
        // balanced on pedestals, hoodoos with capstones, a fin of rock and a
        // little mesa, smaller rocks and pebbles everywhere, a juniper or two.
        // (Its rock the country's own: red sandstone in the dry country, the Black Hills' grey granite there.)
        const granite = (this.generator?.getBiomeWeights(site.x, site.z, {}).blackHills ?? 0) > 0.4;
        const band = granite ? [0xa8a0a2, 0x9a9294, 0xb2a8a6, 0x8e878c, 0xa49890] : [0xb4603a, 0xc87a4a, 0x9a4a30, 0xd09060, 0xa85a38], varnish = granite ? 0x5a5658 : 0x5a3424, S = 1.5;
        const half = 13 * S, rise = 17 * S;
        for (const sd of [-1, 1]) {
          const [lx, ly, lz] = at(sd * half, 0);
          for (let i = 0; i < 9; i++) {
            const w = (7.2 - i * 0.35) * S;
            for (let j = 0; j < 3; j++) {
              const [ox, oz] = local(r(-1.5, 1.5), r(-1.5, 1.5));
              blob(k, band[(i + j) % 5], [lx + ox, ly + i * 2.1 * S - 0.6, lz + oz], w * 0.42, [1.25, 0.55, 1], 0.18);
            }
            if (i % 3 === 1) {
              const [vx, vz] = local(sd * -w * 0.45, 0);
              k.add(new BoxGeometry(0.6, 2.7, 0.3), varnish, [lx + vx, ly + i * 2.1 * S, lz + vz], [0, site.rot, 0]);
            }
          }
          solid(lx, lz, 5.4, ly + rise);
          for (let i = 0; i < 14; i++) blob(k, pick(band), [lx + r(-9, 9), ly + 0.2, lz + r(-9, 9)], r(0.6, 2.1), [1, 0.7, 1], 0.3);
        }
        const [, ya] = at(-half, 0), [, yb] = at(half, 0), base = Math.max(ya, yb);
        for (let i = 0; i <= 34; i++) {
          const t = i / 34, a = Math.PI * t, u = -Math.cos(a) * half, thick = (2.2 + 1.8 * Math.abs(Math.cos(a))) * S;
          const [dx, dz] = local(u, 0);
          blob(k, band[i % 5], [dx, base + Math.sin(a) * rise + 2.2, dz], thick, [1.1, 0.8, 1.35], 0.15);
        }
        // Massive boulders all round: some half sunk, some sitting up, a few heaped together.
        const boulder = (x, z, size) => {
          const y = gy(x, z);
          blob(k, pick(band), [x, y + size * 0.35, z], size, [r(0.9, 1.3), r(0.6, 0.9), r(0.9, 1.3)], 0.22);
          solid(x, z, size * 0.9, y + size * 1.1);
        };
        for (let i = 0; i < 26; i++) {
          const a = r(0, Math.PI * 2), d = r(24, 60);
          boulder(Math.cos(a) * d, Math.sin(a) * d, r(2.5, 7));
        }
        for (let n = 0; n < 3; n++) {
          // (A heap of them, piled.)
          const a = r(0, Math.PI * 2), d = r(30, 55), x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z);
          for (let j = 0; j < 5; j++) blob(k, pick(band), [x + r(-4, 4), y + j * 2.2, z + r(-4, 4)], r(3, 5) - j * 0.5, [1.1, 0.8, 1.1], 0.2);
          solid(x, z, 6, y + 10);
        }
        // Balanced rocks: a great boulder on a narrow pedestal.
        for (let n = 0; n < 3; n++) {
          const a = r(0, Math.PI * 2), d = r(28, 58), x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z), ph = r(5, 9);
          blob(k, band[2], [x, y + ph / 2, z], 1.4, [1, ph / 2.8, 1], 0.2);
          blob(k, band[(n + 1) % 5], [x + r(-0.6, 0.6), y + ph + 2.6, z], 3.8, [1.3, 0.75, 1.1], 0.18);
          solid(x, z, 2, y + ph + 5);
        }
        // Hoodoos: stacked, banded, a hard capstone on each.
        for (let n = 0; n < 6; n++) {
          const a = r(0, Math.PI * 2), d = r(22, 62), x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z), n2 = Math.floor(r(4, 8));
          for (let i = 0; i < n2; i++) blob(k, band[i % 5], [x, y + i * 1.9, z], 1.8 - i * 0.12, [1, 0.7, 1], 0.2);
          blob(k, 0x8a7a6a, [x, y + n2 * 1.9 + 0.4, z], 2.4, [1.2, 0.5, 1.2], 0.15);
          solid(x, z, 1.8, y + n2 * 1.9 + 1);
        }
        // A fin of rock, long and narrow, and a little flat-topped mesa.
        {
          const a = r(0, Math.PI * 2), d = r(40, 60), x = Math.cos(a) * d, z = Math.sin(a) * d, along = a + Math.PI / 2;
          for (let i = -4; i <= 4; i++) {
            const fx = x + Math.cos(along) * i * 3, fz = z + Math.sin(along) * i * 3, fy = gy(fx, fz), fh = 14 - Math.abs(i) * 2.2;
            blob(k, band[(i + 8) % 5], [fx, fy + fh / 2, fz], 2.2, [1.4, fh / 4.4, 0.6], 0.15);
            solid(fx, fz, 1.6, fy + fh);
          }
          const b = a + r(1.5, 3), md = r(45, 65), mx = Math.cos(b) * md, mz = Math.sin(b) * md, my = gy(mx, mz);
          for (let i = 0; i < 5; i++) blob(k, band[i % 5], [mx, my + i * 2.4, mz], 9 - i * 0.4, [1, 0.3, 1], 0.12);
          blob(k, 0x9a6a4a, [mx, my + 12, mz], 8.2, [1, 0.12, 1], 0.08);
          solid(mx, mz, 8, my + 12.5);
        }
        // Junipers clinging on, and pebbles everywhere.
        for (let n = 0; n < 4; n++) {
          const [jx, jy, jz] = at(r(-50, 50), r(-50, 50));
          k.limb([jx, jy, jz], [jx + 0.8, jy + 2.2, jz + 0.4], 0.25, 0.12, 0x6a5040, 5);
          for (let j = 0; j < 4; j++) blob(k, 0x4a5a3a, [jx + r(-1, 1.6), jy + r(2, 3.2), jz + r(-1, 1.4)], r(0.7, 1.1), [1, 0.7, 1], 0.3);
        }
        for (let i = 0; i < 70; i++) {
          const [x, y, z] = at(r(-60, 60), r(-60, 60));
          blob(k, pick(band), [x, y + 0.1, z], r(0.2, 1.1), [1, 0.6, 1], 0.3);
        }
        break;
      }
      case 'crystalLake': {
        // A clear lake in a high bowl, its shore of grey boulders and
        // clusters of great crystals, violet and ice-blue and white, rooted
        // in the ground (and some out in the shallows, rising from the bed);
        // here and there a single giant crystal, three times the rest, long
        // as a tree, leaning out; reeds in its bays.
        const lake = this.#lake(site);
        waters.push({ ...lake, clean: true, mat: 'crystal' });
        const B = LANDMARKS.crystalLake.basin.r;
        const cols = [[0x9ae8ff, 0xc8f4ff], [0xc8a0ff, 0xe0c8ff], [0xf0f4ff, 0xc8e0ff]];
        const cluster = (x, z, size) => {
          const y = gy(x, z), col = pick(cols);
          blob(k, 0x7a7a80, [x, y - 0.2, z], 0.9 * size, [1.3, 0.45, 1.3], 0.25);
          for (let j = 0; j < 9; j++) {
            const cx = x + r(-0.8, 0.8) * size, cz = z + r(-0.8, 0.8) * size;
            crystal(glow, col[j % 2], [cx, gy(cx, cz) - 0.3, cz], r(1.2, 3.6) * size, r(0.18, 0.4) * size, [r(-0.5, 0.5), 0, r(-0.5, 0.5)]);
          }
        };
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + r(-0.15, 0.15), d = B * r(0.95, 1.25);
          cluster(Math.cos(a) * d, Math.sin(a) * d, r(0.8, 1.6));
        }
        for (let i = 0; i < 4; i++) {
          const a = r(0, Math.PI * 2), d = B * r(0.25, 0.7);
          cluster(Math.cos(a) * d, Math.sin(a) * d, r(1.3, 2)); // (out in the water, rising from the lake bed)
        }
        // The giant crystals, alone.
        for (let i = 0; i < 6; i++) {
          const a = r(0, Math.PI * 2), d = B * r(0.6, 1.35), x = Math.cos(a) * d, z = Math.sin(a) * d, y = gy(x, z);
          const out = [Math.cos(a) * r(0.3, 0.7), Math.sin(a) * r(0.3, 0.7)];
          crystal(glow, pick(cols)[0], [x, y - 1.2, z], r(11, 20), r(1.0, 1.8), [out[1], 0, -out[0]]);
          blob(k, 0x6a6a70, [x, y - 0.4, z], 2.2, [1.3, 0.4, 1.3], 0.25);
          solid(x, z, 1.4, y + 3);
        }
        for (let i = 0; i < 30; i++) {
          const a = r(0, Math.PI * 2), d = B * r(1.02, 1.35), x = Math.cos(a) * d, z = Math.sin(a) * d;
          blob(k, pick([0x7a7a78, 0x8a8a86, 0x6a6c6a]), [x, gy(x, z), z], r(0.6, 2), [1, 0.6, 1], 0.3);
        }
        for (let i = 0; i < 10; i++) {
          const a = r(0, Math.PI * 2), d = B * r(0.9, 1.0), x = Math.cos(a) * d, z = Math.sin(a) * d;
          for (let j = 0; j < 7; j++) {
            const rx = x + r(-0.8, 0.8), rz = z + r(-0.8, 0.8), rh = r(1.2, 2.2);
            k.add(new CylinderGeometry(0.03, 0.04, rh, 3), pick([0x6a8a3a, 0x8a9a4a]), [rx, gy(rx, rz) + rh / 2 - 0.1, rz], [r(-0.15, 0.15), 0, r(-0.15, 0.15)]);
          }
        }
        tufts(18, B * 1.4);
        break;
      }
      case 'standingStones': {
        // A ring of tall rough stones on the crown of a hill, each tapering
        // and leaning a little, blotched with lichen; a trilithon (two
        // uprights, a lintel across) facing the rising sun; an altar slab
        // on two stones at the heart; one stone fallen and broken; a worn
        // ring in the turf; a cairn.
        const grey = [0x8a8a84, 0x7a7c78, 0x9a9890, 0x6e706c], lichen = [0xc8b84a, 0x9aa848, 0xd8d0a0];
        const stone = (x, z, h, w, lean, spin) => {
          const y = gy(x, z);
          const geo = jitter(new CylinderGeometry(w * 0.32, w * 0.5, h, 5, 3), 0.12, site.seed + Math.round(x * 7 + z * 13));
          k.add(geo, pick(grey), [x, y + h / 2 - 0.5, z], [lean, spin, r(-0.06, 0.06)], [1, 1, 0.75]);
          for (let j = 0; j < 4; j++) k.add(new CircleGeometry(r(0.15, 0.35), 6), pick(lichen), [x + Math.cos(spin) * w * 0.33, y + r(0.4, h - 1), z - Math.sin(spin) * w * 0.33], [0, spin + Math.PI / 2, 0]);
          solid(x, z, w * 0.45, y + h);
        };
        for (let i = 0; i < 13; i++) {
          const a = (i / 13) * Math.PI * 2, x = Math.cos(a) * 11, z = Math.sin(a) * 11;
          if (i === 4 || i === 5) continue; // (the trilithon stands there)
          if (i === 9) {
            // (Fallen, and broken in two.)
            const y = gy(x, z);
            k.add(jitter(new CylinderGeometry(0.5, 0.65, 2.4, 5, 2), 0.1, 3), grey[1], [x, y + 0.3, z], [Math.PI / 2, 0, a + 0.3]);
            k.add(jitter(new CylinderGeometry(0.4, 0.5, 1.8, 5, 2), 0.1, 4), grey[2], [x + Math.cos(a + 1.9) * 2.3, y + 0.25, z + Math.sin(a + 1.9) * 2.3], [Math.PI / 2, 0, a + 0.1]);
            continue;
          }
          stone(x, z, r(3.6, 5.2), r(1.8, 2.4), r(-0.08, 0.08), -a + Math.PI / 2);
        }
        // The trilithon.
        const ta = (4.5 / 13) * Math.PI * 2, tx = Math.cos(ta) * 11, tz = Math.sin(ta) * 11;
        const ux = -Math.sin(ta) * 1.6, uz = Math.cos(ta) * 1.6;
        stone(tx + ux, tz + uz, 5.6, 1.7, 0, -ta + Math.PI / 2);
        stone(tx - ux, tz - uz, 5.6, 1.7, 0, -ta + Math.PI / 2);
        k.add(jitter(new BoxGeometry(5.2, 1.1, 1.3), 0.08, 9), grey[0], [tx, gy(tx, tz) + 5.6, tz], [0, -ta + Math.PI / 2, 0]);
        // The altar.
        for (const s2 of [-1, 1]) k.add(jitter(new BoxGeometry(0.8, 0.9, 0.8), 0.06, 11 + s2), grey[3], [s2 * 1.1, y0 + 0.35, 0]);
        k.add(jitter(new BoxGeometry(3.4, 0.4, 1.6), 0.06, 13), grey[2], [0, y0 + 0.95, 0], [0, 0.3, 0]);
        solid(0, 0, 1.6, y0 + 1.15);
        // A cairn outside the ring.
        const [cx, cy, cz] = at(19, 5);
        for (let i = 0; i < 9; i++) blob(k, pick(grey), [cx + r(-0.6, 0.6), cy + 0.3 + Math.floor(i / 3) * 0.55, cz + r(-0.6, 0.6)], 0.5 - Math.floor(i / 3) * 0.1, [1, 0.6, 1], 0.2);
        tufts(30, 22, [0x6a8a3a, 0x8a9a4a, 0x7a9440]);
        break;
      }
      case 'sunkenForest': {
        // Still dark water over a drowned forest: grey dead trunks standing
        // in it, their roots flared at the waterline, tops snapped off, bare
        // branches, beards of moss hanging; lily pads, floating logs,
        // stumps showing; mist lying low over it.
        const lake = this.#lake(site);
        waters.push({ ...lake, clean: false, mat: 'dark' });
        const B = LANDMARKS.sunkenForest.basin.r;
        const dead = [0x8a8478, 0x6e685e, 0x9a9488, 0x7a7468];
        for (let i = 0; i < 34; i++) {
          const a = r(0, Math.PI * 2), d = Math.sqrt(R()) * B * 0.92, x = Math.cos(a) * d, z = Math.sin(a) * d, foot = Math.min(gy(x, z), lake.level) - 0.4;
          const h = r(4, 14), lean = [r(-0.8, 0.8), r(-0.8, 0.8)], col = pick(dead), rad = r(0.3, 0.6);
          if (R() < 0.18) {
            // (A stump, just showing.)
            k.limb([x, foot, z], [x, lake.level + r(0.3, 1.2), z], rad * 1.2, rad, col, 6);
            continue;
          }
          k.limb([x, foot, z], [x + lean[0], lake.level + h, z + lean[1]], rad, rad * 0.25, col, 6);
          for (let j = 0; j < 4; j++) {
            const b = r(0, Math.PI * 2);
            k.limb([x + Math.cos(b) * rad, lake.level + 0.2, z + Math.sin(b) * rad], [x + Math.cos(b) * rad * 3, lake.level - 0.3, z + Math.sin(b) * rad * 3], rad * 0.4, rad * 0.15, col, 4); // (roots at the waterline)
          }
          for (let j = 0; j < (h > 8 ? 3 : 1); j++) {
            const by = lake.level + h * r(0.45, 0.9), b = r(0, Math.PI * 2), len = r(1.2, 3);
            k.limb([x + lean[0] * (by - lake.level) / h, by, z + lean[1] * (by - lake.level) / h], [x + Math.cos(b) * len, by + r(0.4, 1.6), z + Math.sin(b) * len], 0.12, 0.04, col, 4);
            if (R() < 0.5) k.add(new BoxGeometry(0.05, r(0.6, 1.4), 0.3), 0x6a7a4a, [x + Math.cos(b) * len * 0.6, by - 0.3, z + Math.sin(b) * len * 0.6], [0, b, 0]); // (moss hanging)
          }
          solid(x, z, rad + 0.1, lake.level + h);
        }
        for (let i = 0; i < 40; i++) {
          const a = r(0, Math.PI * 2), d = Math.sqrt(R()) * B * 0.9;
          k.add(new CircleGeometry(r(0.35, 0.7), 7, 0.3, Math.PI * 1.8), pick([0x4a7a3a, 0x3a6a30, 0x5a8a44]), [Math.cos(a) * d, lake.level + 0.03, Math.sin(a) * d], [-Math.PI / 2, 0, r(0, 6)]);
          if (R() < 0.15) k.add(new IcosahedronGeometry(0.12, 0), 0xf0e8f0, [Math.cos(a) * d, lake.level + 0.1, Math.sin(a) * d]); // (a water lily)
        }
        for (let i = 0; i < 5; i++) {
          const a = r(0, Math.PI * 2), d = r(0.2, 0.8) * B, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r(0, Math.PI);
          k.limb([x, lake.level, z], [x + Math.cos(b) * r(4, 8), lake.level + 0.05, z + Math.sin(b) * r(4, 8)], 0.4, 0.3, pick(dead), 6);
        }
        steam = { r: B * 0.8, level: lake.level, mist: true };
        break;
      }
      case 'petrifiedLog': {
        // A giant tree that fell and turned to stone, half sunk in the
        // flats: broken into lengths, its bark still showing in ridges of
        // rust and ochre stone, the breaks showing its rings in bands of
        // agate; its root-ball at one end; chips and agates all round.
        const cols = [0xa87a50, 0x8a5a3e, 0xc0a080, 0x7a6a6a, 0xb06a4a, 0x9a6a5a];
        const L = 34, n = 7;
        let rad = 1.9;
        for (let i = 0; i < n; i++) {
          const u0 = -L / 2 + (i * L) / n + r(0, 0.4), u1 = u0 + L / n - r(0.5, 1.2);
          const [ax, ay, az] = at(u0, r(-0.4, 0.4)), [bx, by, bz] = at(u1, r(-0.4, 0.4));
          const base = (ay + by) / 2 + rad * 0.45, nr = rad * 0.94;
          k.limb([ax, base, az], [bx, base + (by - ay) * 0.3, bz], rad, nr, cols[i % 6], 11);
          // (Bark ridges along it.)
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * Math.PI * 2, oy = Math.sin(a) * rad, ov = Math.cos(a) * rad;
            if (oy < -rad * 0.4) continue;
            const [ox, oz] = local(0, ov);
            k.limb([ax + ox, base + oy, az + oz], [bx + ox, base + oy + (by - ay) * 0.3, bz + oz], 0.16, 0.14, cols[(i + j + 1) % 6], 4);
          }
          // (The rings at the break, as bands of colour.)
          for (let j = 0; j < 4; j++) {
            const disc = new CylinderGeometry(rad * (1 - j * 0.22), rad * (1 - j * 0.22), 0.06, 11).rotateZ(Math.PI / 2).rotateY(-site.rot);
            k.add(disc, [0xd8c0a0, 0xc87a5a, 0xe8d8c0, 0x9a6a8a][j], [ax - Math.cos(site.rot) * (0.02 + j * 0.02), base, az - Math.sin(site.rot) * (0.02 + j * 0.02)]);
          }
          for (let t = 0; t <= 1; t += 0.34) solid(ax + (bx - ax) * t, az + (bz - az) * t, rad, base + rad * 0.9);
          rad = nr;
        }
        // The root-ball, turned to stone too.
        const [rx, ry, rz] = at(-L / 2 - 1.5, 0);
        for (let j = 0; j < 9; j++) {
          const a = (j / 9) * Math.PI * 2;
          k.limb([rx, ry + 1.4, rz], [rx + Math.cos(a) * 0.4 - Math.cos(site.rot) * 2, ry + 1.4 + Math.sin(a) * r(2, 3.4), rz + Math.sin(a) * 0.4 - Math.sin(site.rot) * 2], 0.5, 0.15, pick(cols), 5);
        }
        blob(k, cols[1], [rx, ry + 1.2, rz], 2, [0.7, 1, 1], 0.2);
        // Chips and agates weathered out of it.
        for (let i = 0; i < 50; i++) {
          const [x, y, z] = at(r(-L / 2 - 4, L / 2 + 4), r(-6, 6));
          blob(k, pick(cols), [x, y + 0.05, z], r(0.12, 0.45), [1, 0.5, 1], 0.3);
        }
        for (let i = 0; i < 12; i++) {
          const [x, y, z] = at(r(-L / 2, L / 2), r(-5, 5));
          glow.add(new OctahedronGeometry(r(0.1, 0.2), 0), pick([0xe08a6a, 0xc8a0e0, 0x9ad8c8]), [x, y + 0.12, z]);
        }
        break;
      }
      case 'boneField': {
        // The bleached skeleton of something enormous, half buried in the
        // sand: a spine of great vertebrae with their spines up, the ribs
        // arching over, its skull with dark sockets and a row of teeth, two
        // curving tusks; leg bones scattered; smaller skeletons about; and
        // the camp of the hunters who found it: a hide tent, a fire ring,
        // spears stood in the sand, a drying rack.
        const bone = [0xe8e0cc, 0xd8ceb6, 0xf0e8d6, 0xc8bea4];
        const N = 18, len = 26;
        const spine = [];
        for (let i = 0; i < N; i++) {
          const u = -len / 2 + (i / (N - 1)) * len, [dx, y, dz] = at(u, 0), lift = 3.4 * Math.sin(((i + 1) / (N + 1)) * Math.PI);
          const sy = y + 0.4 + lift * 0.5;
          spine.push([dx, sy, dz, lift]);
          k.add(jitter(new BoxGeometry(1.0, 0.9, 1.1), 0.06, i), bone[i % 4], [dx, sy, dz], [0, -site.rot, 0]);
          k.add(new ConeGeometry(0.22, 1.2 + lift * 0.3, 4), bone[(i + 1) % 4], [dx, sy + 0.9 + lift * 0.15, dz], [0, 0, 0]);
          if (i > 2 && i < N - 4) {
            for (const sd of [-1, 1]) {
              // (A rib: five lengths, arching out and over and down into the sand.)
              let [px, py, pz] = [dx, sy, dz];
              const span = 2.2 + lift * 0.7;
              for (let j = 1; j <= 5; j++) {
                const t = j / 5, out = Math.sin(t * Math.PI * 0.62) * span, down = (1 - Math.cos(t * Math.PI * 0.95)) * (sy - y + 0.6);
                const [ox, oz] = local(r(-0.1, 0.1), sd * out);
                const ny = sy + 0.8 * Math.sin(t * Math.PI) - down;
                k.limb([px, py, pz], [dx + ox, ny, dz + oz], 0.2 - j * 0.02, 0.18 - j * 0.02, bone[j % 4], 5);
                [px, py, pz] = [dx + ox, ny, dz + oz];
              }
            }
          }
        }
        // The skull.
        const [hx, hy, hz] = at(len / 2 + 2.6, 0);
        k.add(jitter(new BoxGeometry(3.4, 2.4, 4.6), 0.1, 31), bone[0], [hx, hy + 1.2, hz], [0.08, -site.rot, 0]);
        k.add(jitter(new BoxGeometry(2.6, 0.7, 3.8), 0.08, 32), bone[3], [hx, hy + 0.1, hz], [0.25, -site.rot, 0]); // (the jaw, dropped open)
        for (const sd of [-1, 1]) {
          const [ex, ez] = local(0.6, sd * 1.2);
          k.add(new BoxGeometry(0.9, 0.8, 0.9), 0x1e1a14, [hx + ex, hy + 1.7, hz + ez], [0, -site.rot, 0]); // (the eye sockets)
          // (A tusk, curving up and out.)
          let [tx, ty, tz] = [hx + local(1.8, sd * 0.9)[0], hy + 0.6, hz + local(1.8, sd * 0.9)[1]];
          for (let j = 1; j <= 5; j++) {
            const [nx, nz] = local(1.8 + j * 0.9, sd * (0.9 + j * 0.35));
            const ny = hy + 0.6 - j * 0.15 + j * j * 0.12;
            k.limb([tx, ty, tz], [hx + nx, ny, hz + nz], 0.32 - j * 0.04, 0.28 - j * 0.04, 0xf4ecd8, 6);
            [tx, ty, tz] = [hx + nx, ny, hz + nz];
          }
        }
        for (let j = 0; j < 8; j++) {
          const [ox, oz] = local(2.2, -1 + j * 0.28);
          k.add(new ConeGeometry(0.1, 0.4, 4), 0xf4ecd8, [hx + ox, hy - 0.2, hz + oz], [Math.PI, 0, 0]); // (teeth)
        }
        solid(hx, hz, 2.5, hy + 2.4);
        // Leg bones, scattered where they fell.
        for (let i = 0; i < 6; i++) {
          const [x, y, z] = at(r(-len / 2, len / 2), pick([-1, 1]) * r(5, 9)), a = r(0, Math.PI);
          const ex = x + Math.cos(a) * r(3, 5), ez = z + Math.sin(a) * r(3, 5);
          k.limb([x, y + 0.3, z], [ex, gy(ex, ez) + 0.3, ez], 0.35, 0.28, pick(bone), 6);
          blob(k, pick(bone), [x, y + 0.35, z], 0.6, [1, 0.8, 1], 0.1);
          blob(k, pick(bone), [ex, gy(ex, ez) + 0.35, ez], 0.55, [1, 0.8, 1], 0.1);
        }
        // Smaller skeletons about: an antelope's skull and horns, a scatter of bones.
        for (let i = 0; i < 4; i++) {
          const [x, y, z] = at(r(-22, 22), r(-16, 16));
          k.add(new BoxGeometry(0.4, 0.3, 0.6), bone[0], [x, y + 0.15, z], [0, r(0, 3), 0]);
          for (const sd of [-1, 1]) k.limb([x + sd * 0.12, y + 0.3, z], [x + sd * 0.4, y + 1.0, z - 0.3], 0.05, 0.03, 0x3a3028, 4);
          for (let j = 0; j < 5; j++) k.add(new CylinderGeometry(0.05, 0.05, r(0.4, 0.9), 4), pick(bone), [x + r(-1.5, 1.5), y + 0.05, z + r(-1.5, 1.5)], [Math.PI / 2, r(0, 3), 0]);
        }
        // The hunters' camp.
        const [cx, cy, cz] = at(-6, 12);
        for (let i = 0; i < 9; i++) blob(k, 0x6a6662, [cx + Math.cos(i * 0.7) * 1.0, cy + 0.1, cz + Math.sin(i * 0.7) * 1.0], 0.28, [1, 0.7, 1], 0.2);
        k.add(new CircleGeometry(0.75, 8), 0x1e1a18, [cx, cy + 0.04, cz], [-Math.PI / 2, 0, 0]);
        for (let i = 0; i < 4; i++) k.limb([cx + r(-0.4, 0.4), cy + 0.05, cz + r(-0.4, 0.4)], [cx + r(-0.5, 0.5), cy + 0.15, cz + r(-0.5, 0.5)], 0.07, 0.06, 0x2a2018, 4);
        for (let i = 0; i < 3; i++) {
          const [sx, sy, sz] = at(-3 + i * 0.8, 9.5);
          k.limb([sx, sy - 0.3, sz], [sx + 0.2, sy + 2.2, sz], 0.04, 0.03, 0x6a5038, 4).add(new ConeGeometry(0.07, 0.3, 4), 0x3e4250, [sx + 0.2, sy + 2.35, sz]);
        }
        const [dx, dy, dz] = at(-2, 15);
        for (const sd of [-1, 1]) k.limb([dx + sd, dy, dz], [dx + sd, dy + 1.6, dz], 0.05, 0.05, 0x6a5038, 4);
        k.limb([dx - 1, dy + 1.5, dz], [dx + 1, dy + 1.5, dz], 0.04, 0.04, 0x6a5038, 4);
        for (let i = 0; i < 4; i++) k.add(new BoxGeometry(0.15, 0.5, 0.04), 0x7a3a2a, [dx - 0.7 + i * 0.45, dy + 1.2, dz]);
        tufts(10, 25, [0xa89a5a, 0xb8a868, 0x8a8a4a]);
        break;
      }
      case 'hotPools': {
        // Steaming pools on terraces of white travertine stepping down a
        // slope: the great pool at the top, and below it pool after pool,
        // each held in a scalloped rim of stone, the rims stained cream and
        // orange where the water spills over; mineral crust all round; the
        // water milky turquoise; steam rising.
        const lake = this.#lake(site);
        waters.push({ ...lake, clean: false, hot: true, mat: 'hot' });
        const white = [0xf0ece0, 0xe4dcc8, 0xf8f4ea, 0xe8d8b8], stain = [0xd89a5a, 0xc8803a, 0xe0b880];
        const B = LANDMARKS.hotPools.basin.r;
        // The great pool's rim.
        for (let i = 0; i < 44; i++) {
          const a = (i / 44) * Math.PI * 2, d = B * 1.02;
          k.add(new BoxGeometry(2.2, 0.6, 1.0), i % 6 === 0 ? pick(stain) : pick(white), [Math.cos(a) * d, lake.level + 0.15, Math.sin(a) * d], [0, -a, 0]);
        }
        // Terraces stepping down the slope (away from the uphill side): each a little pool in its scalloped rim.
        let level = lake.level;
        for (let t = 0; t < 6; t++) {
          const u = -(B + 4 + t * 5.5), v = r(-4, 4) + Math.sin(t * 1.7) * 3;
          const [tx, ty, tz] = at(u, v);
          level = Math.min(level - 0.7, ty + 0.5);
          const rad = r(3, 4.5);
          for (let i = 0; i < 18; i++) {
            const a = (i / 18) * Math.PI * 2, scal = 1 + 0.12 * Math.sin(a * 6);
            k.add(new BoxGeometry(1.5, 0.5, 0.6), i % 4 === 0 ? pick(stain) : pick(white), [tx + Math.cos(a) * rad * scal, level - 0.05, tz + Math.sin(a) * rad * scal], [0, -a, 0]);
          }
          k.add(new CylinderGeometry(rad * 1.15, rad * 1.35, Math.max(0.6, level - ty + 0.6), 14), pick(white), [tx, (level + ty) / 2 - 0.35, tz]);
          waters.push({ level: level + 0.05, r: rad * 0.95, clean: false, hot: true, mat: 'hot', x: tx, z: tz, small: true });
          // (Its overflow, a sheet of stain down the front of its rim.)
          k.add(new BoxGeometry(2, Math.max(0.5, level - ty + 0.4), 0.15), pick(stain), [tx + local(-rad, 0)[0], (level + ty) / 2 - 0.2, tz + local(-rad, 0)[1]], [0, -site.rot + Math.PI / 2, 0]);
        }
        // Mineral crust all round, lying on the ground's own slope.
        for (let i = 0; i < 40; i++) {
          const a = r(0, Math.PI * 2), d = r(B * 1.05, B * 2.2), x = Math.cos(a) * d, z = Math.sin(a) * d;
          blob(k, pick([...white, ...stain]), [x, gy(x, z) - 0.1, z], r(1, 2.4), [1, 0.12, 1], 0.1);
        }
        steam = { r: B * 0.85, level: lake.level };
        break;
      }
      case 'greatSinkhole':
      case 'jungleSinkhole': {
        // (The jungle's: greener all down its walls, hung thick with vines, a clear turquoise pool.)
        const jungle = site.kind === 'jungleSinkhole';
        // A vast round pit where the limestone gave way, 100 m across and
        // 80 m deep: the land itself (see landmarkSites.basinAt), its walls
        // rough, ledged and gullied, banded grey and cream, green with moss
        // and ferns where they lean back enough; vines hanging down them; a
        // spring's thin fall down one side; at the bottom, trees fallen in,
        // mossy boulders, a dark pool. (Its walls drawn here finer than the
        // land round about, so their roughness shows.)
        const b = LANDMARKS[site.kind].basin;
        // (The jungle's: a small clear pond in its floor, and mostly a spring's stream falling to it: see landmarkSites.)
        const pools = jungle ? this.generator.landmarks.poolsOf(site) : null;
        const floor = y0;
        // (Its walls and floor coloured as the land round it is, by its own
        // biome: the rock of these hills, their grass and earth, with the
        // same mottling as anywhere; only faintly banded down the walls.)
        const tint = new Color(), gen = this.generator;
        g.add(this.#surface(site, b.r * 1.06, (x, z, y, slope, t) => {
          const wx = site.x + x, wz = site.z + z, jitter = gen.getColorJitter(wx, wz);
          gen.surfaceColor(wx, wz, y + jitter, 1 / Math.sqrt(1 + slope * slope), tint, jitter);
          if (slope > 0.9) tint.multiplyScalar(0.94 + 0.12 * (0.5 + 0.5 * Math.sin((y - floor) / 3.2 + wob2(x, z) * 2)));
          if (jungle && slope > 0.55 && wob2(x * 0.9, z * 0.9) > 0.55) tint.lerp(MOSS_GREEN, 0.5); // (moss in the cracks)
          return tint.getHex();
        }, 0.6));
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * Math.PI * 2 + r(-0.05, 0.05), top = gy(Math.cos(a) * b.r * 1.02, Math.sin(a) * b.r * 1.02);
          if (i % 2 === 0) {
            const d = r(0.55, 0.85) * b.r, x = Math.cos(a) * d, z = Math.sin(a) * d;
            fern(x, gy(x, z), z, r(0.8, 1.4));
          }
          if (i % (jungle ? 1 : 3) === 0) {
            // (Vines hanging down the walls, long ones in the jungle's, some right down to the water.)
            for (let v = 0; v < (jungle ? 2 : 1); v++) {
              const av = a + v * 0.07, x0 = Math.cos(av) * b.r * 0.98, z0 = Math.sin(av) * b.r * 0.98, len = jungle ? r(12, 34) : r(10, 30);
              k.limb([x0, top, z0], [x0 * 0.92, top - len, z0 * 0.92], 0.08, 0.04, pick([0x3e6a2a, 0x4a7a32, 0x5a8a3a]), 4);
            }
          }
        }
        if (false && site.spring) { // (no falls down its walls)
          // The spring's stream: from its pool out to the lip, then down the
          // wall (steep, not sheer: the water running down the rock, white),
          // to the pond at its foot.
          const sp = site.spring, dx = -Math.cos(sp.a), dz = -Math.sin(sp.a), prof = [];
          const pond = pools[1], end = sp.from - (sp.pond + pond.r * 0.4);
          for (let o = 0; o <= end; o += 1.5) prof.push([o, gy(Math.cos(sp.a) * (sp.from - o), Math.sin(sp.a) * (sp.from - o)) + 0.25]);
          ribbons = [{ x: site.x + Math.cos(sp.a) * sp.from, z: site.z + Math.sin(sp.a) * sp.from, dx, dz, w: 2.2, prof, top: prof[0][1], bottom: prof[prof.length - 1][1] }];
          const sx = pools[2].x - site.x, sz = pools[2].z - site.z;
          waters.push({ level: pools[2].level, r: pools[2].r * 1.02, clean: true, mat: 'turq', x: sx, z: sz, small: true });
          // (Ferns round the spring.)
          for (let i = 0; i < 6; i++) {
            const a2 = r(0, Math.PI * 2), x = sx + Math.cos(a2) * pools[2].r * 1.3, z = sz + Math.sin(a2) * pools[2].r * 1.3;
            fern(x, gy(x, z), z, r(0.8, 1.3));
          }
        }
        for (let i = 0; i < 6; i++) {
          const a = r(0, Math.PI * 2), x = Math.cos(a) * b.r * 0.35, z = Math.sin(a) * b.r * 0.35, b2 = a + r(1, 2);
          k.limb([x, gy(x, z) + 0.6, z], [x + Math.cos(b2) * 12, gy(x, z) + r(3, 10), z + Math.sin(b2) * 12], 0.45, 0.2, 0x5a4632, 6);
        }
        for (let i = 0; i < 18; i++) {
          const a = r(0, Math.PI * 2), d = r(0.1, 0.45) * b.r, x = Math.cos(a) * d, z = Math.sin(a) * d, sz = r(0.8, 3), y = gy(x, z);
          blob(k, pick([0x9a968c, 0x8a867c, 0x7a766e]), [x, y + 0.3, z], sz, [1, 0.7, 1], 0.25);
          k.add(new BoxGeometry(sz * 1.1, 0.14, sz * 1.1), 0x4a6a34, [x, y + 0.3 + sz * 0.62, z], [0, r(0, 3), 0]);
        }
        if (jungle) waters.push({ level: pools[1].level, r: pools[1].r * 1.02, clean: true, mat: 'turq', x: pools[1].x - site.x, z: pools[1].z - site.z });
        else waters.push({ level: floor + 1.2, r: b.r * 0.3, clean: false, mat: 'dark' });
        break;
      }
      case 'tarPits': {
        // A pond of black tar welling up in a hollow in the savanna, glossy,
        // bubbling here and there; its shore stained dark with it; the dry
        // grass round about. (You wade in it, stuck: see the collide hook.)
        const lake = this.#lake(site);
        waters.push({ ...lake, clean: false, mat: 'tar' });
        // (Bubbles welling up on the tar: glossy black domes.)
        for (let i = 0; i < 22; i++) {
          const a = r(0, Math.PI * 2), d = Math.sqrt(R()) * lake.r * 0.85;
          blob(k, 0x141210, [Math.cos(a) * d, lake.level + 0.02, Math.sin(a) * d], r(0.15, 0.5), [1, 0.55, 1], 0.05);
        }
        // (Its shore: the earth round it soaked dark with tar, fading out into
        // the grass; drawn over the land itself, so it lies on every slope.)
        const shore = new Color(0x2a241c), land = new Color(), G = this.generator;
        g.add(this.#surface(site, lake.r * 1.45, (x, z, y, slope, t) => {
          const f = Math.min(1, Math.max(0, (t + 0.05 * wob2(x * 1.7, z * 1.7) - 0.62) / 0.35)), wx = site.x + x, wz = site.z + z, jit = G.getColorJitter(wx, wz);
          G.surfaceColor(wx, wz, y + jit, 0.97, land, jit); // (the land's own colour, out at its edge)
          return land.lerp(shore, 1 - f * f * (3 - 2 * f)).getHex();
        }, 0.2, 0.3)); // (lifted a little more: the land's coarser triangles never poke through)
        tufts(30, lake.r * 1.8, [0xb8a25a, 0xa89048, 0xc8b06a]);
        break;
      }
      case 'craterLake': {
        // An old volcano's crater: its round lake, deep blue, filling it to
        // the lowest point of its rim, the island in its middle (the land
        // itself: see landmarkSites.basinAt). Its shores the country's own.
        waters.push({ ...this.#lake(site), clean: true, mat: 'deep' });
        break;
      }
      case 'beaverPond': {
        // The beavers' work: the dam (a bank of crossed sticks and logs, mud
        // packed between, curving across the creek), their lodge out in the
        // pond (a dome of sticks), drowned trees standing grey in the water,
        // the stumps they've gnawed to points round the banks.
        const L = this.generator.landmarks, p = L.poolsOf(site)[0];
        if (!p) break;
        const px = p.x - site.x, pz = p.z - site.z, sticks = [0x6a5038, 0x7a5e42, 0x5a4430, 0x8a6e4e], mud = [0x4a3a2a, 0x5a4632];
        for (let i = 0; i < 70; i++) {
          const a = p.dam.a + r(-0.95, 0.95), rr = p.r * r(0.9, 1.05) * L.constructor.wob(p, a), x = px + Math.cos(a) * rr, z = pz + Math.sin(a) * rr;
          const y = Math.min(gy(x, z), p.dam.top) + r(-0.1, 0.25), len = r(1.2, 3);
          k.add(new CylinderGeometry(r(0.04, 0.09), r(0.05, 0.1), len, 5), pick(sticks), [x, y, z], [Math.PI / 2 + r(-0.4, 0.4), a + Math.PI / 2 + r(-0.7, 0.7), r(-0.3, 0.3)]);
          if (i % 4 === 0) blob(k, pick(mud), [x, y - 0.2, z], r(0.4, 0.7), [1.4, 0.4, 1], 0.3);
        }
        // (The lodge: off-centre in the pond.)
        const la = r(0, 6.28), lx = px + Math.cos(la) * p.r * 0.35, lz = pz + Math.sin(la) * p.r * 0.35;
        blob(k, 0x5a4632, [lx, p.level - 0.4, lz], 2.2, [1.2, 0.75, 1.2], 0.3);
        for (let i = 0; i < 46; i++) {
          const a = r(0, 6.28), up = r(0, 1), rad = 2.4 * (1 - up * 0.8);
          k.add(new CylinderGeometry(0.04, 0.06, r(1, 2.2), 4), pick(sticks), [lx + Math.cos(a) * rad, p.level - 0.2 + up * 1.4, lz + Math.sin(a) * rad], [r(-1.2, 1.2), r(0, 6.28), r(-1.2, 1.2)]);
        }
        solid(lx, lz, 2.2, p.level + 1.2);
        // Drowned trees, grey and bare, standing in the water.
        for (let i = 0, n = 3 + Math.floor(R() * 4); i < n; i++) {
          const a = r(0, 6.28), d = p.r * r(0.3, 0.8), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, hgt = r(3, 7), bot = Math.min(gy(x, z), p.level - 0.3);
          k.limb([x, bot, z], [x + r(-0.3, 0.3), bot + hgt, z + r(-0.3, 0.3)], r(0.12, 0.2), 0.04, 0x8a8478, 5);
          for (let j = 0; j < 3; j++) {
            const h0 = bot + hgt * r(0.45, 0.85), b = r(0, 6.28);
            k.limb([x, h0, z], [x + Math.cos(b) * r(0.8, 1.6), h0 + r(0.3, 1), z + Math.sin(b) * r(0.8, 1.6)], 0.05, 0.02, 0x9a9488, 4);
          }
        }
        // Stumps gnawed to a point round the banks, chips of wood about them.
        for (let i = 0; i < 7; i++) {
          const a = r(0, 6.28), d = p.r * r(1.1, 1.5), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, y = gy(x, z);
          if (y < p.level) continue;
          k.add(new CylinderGeometry(0.16, 0.2, 0.4, 6), 0x7a5a3a, [x, y + 0.2, z]);
          k.add(new ConeGeometry(0.16, 0.3, 6), 0xd8b888, [x, y + 0.55, z]);
          for (let j = 0; j < 4; j++) k.add(new BoxGeometry(0.08, 0.02, 0.05), 0xe0c898, [x + r(-0.6, 0.6), y + 0.02, z + r(-0.6, 0.6)], [0, r(0, 3), 0]);
        }
        break;
      }
      case 'mere':
      case 'falls': {
        // (A pond on the flats below: only the mossy rocks and ferns round it.)
        // The Cascades' falls: the water itself (pools, notches, the falls)
        // is the rivers' (see Rivers.waterAt, riverData); here only what's
        // round it: mossy boulders on the banks of the pools, ferns among
        // them, rocks either side of each notch at the lip.
        const L = this.generator.landmarks, pools = L.poolsOf(site);
        const moss = [0x4a7a32, 0x5a8a3a, 0x3e6a2a, 0x66963e], rockc = [0x4a4c4a, 0x55575a, 0x3f4241, 0x5f605c], basalt = [0x4a4d4c, 0x585b58, 0x3f4342];
        const mossOver = (x, y, z, sz, sc) => blob(k, pick(moss), [x, y + sz * sc[1] * r(0.14, 0.24), z], sz * 1.04, sc, 0.25);
        pools.forEach((p) => {
          const px = p.x - site.x, pz = p.z - site.z;
          for (let i = 0; i < Math.round(p.r * 1.3); i++) {
            const a = r(0, Math.PI * 2), d = p.r * (p.st ?? 1) * r(1.02, 1.45), x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d, y = gy(x, z), sz = R() < 0.25 ? r(1.3, 2.4) : r(0.4, 1.3);
            if (y < p.level + 0.1 || y > p.level + 4 || L.nearFalls(site.x + x, site.z + z, 0.8)) continue;
            blob(k, pick(rockc), [x, y, z], sz, [1, 0.7, 1], 0.25);
            // (Moss grown over it: the same stone's shape a touch larger and
            // lifted, so it wraps its top and shoulders, the rock showing below.)
            mossOver(x, y, z, sz, [1, 0.7, 1]);
            if (sz > 1.2) solid(x, z, sz * 0.8, y + sz * 0.6);
            if (R() < 0.6) fern(x + r(-1.5, 1.5), gy(x, z), z + r(-1.5, 1.5), r(0.8, 1.4), pick(moss));
          }
        });
        // (A fall's shelf, where it has one, is the land itself: see landmarkSites.basinAt.)
        // Great boulders: fallen from the cliff round the foot of each fall,
        // half in the water, and a few out in the pools.
        for (const d of site.drops) {
          const px = -d.dz, pz = d.dx;
          for (let i = 0, n = 2 + Math.floor(R() * 3); i < n; i++) {
            const side = R() < 0.5 ? -1 : 1, u = side * (d.w / 2 + r(0.8, 3.5)), out = r(0.5, 4), size = r(1.4, 3.2);
            const x = d.ix - site.x + px * u + d.dx * out, z = d.iz - site.z + pz * u + d.dz * out, y = d.bottom - size * 0.45;
            blob(k, pick(rockc), [x, y, z], size, [1.1, 0.8, 1], 0.22);
            if (R() < 0.6) mossOver(x, y, z, size, [1.1, 0.8, 1]);
            solid(x, z, size * 0.9, y + size * 0.8);
          }
        }
        // In the coldest lands, in the depth of winter: the falls frozen,
        // icicles hanging all along the lip, columns of ice down the cliff
        // where the water ran, a cone of ice built up at the foot (shown
        // only in the deep of winter: see update).
        if (site.drops.length && fallIce(this.generator, site.x, site.z) > 0.15) {
          const frost = new Kit(site.seed + 5), ices = [0xcfe6f4, 0xb8dcf0, 0xe4f2fa, 0xa8d0ea];
          for (const d of site.drops) {
            const px = -d.dz, pz = d.dx, H = d.top - d.bottom, lx = d.x - site.x + d.dx * (d.ledge + 0.2), lz = d.z - site.z + d.dz * (d.ledge + 0.2);
            const n = Math.round(d.w * 2.2) + 4;
            for (let i = 0; i < n; i++) {
              const u = (i / (n - 1) - 0.5) * d.w * 1.15 + r(-0.2, 0.2), len = R() < 0.25 ? r(H * 0.5, H * 0.95) : r(0.6, Math.min(4, H * 0.4)), rad = 0.12 + len * r(0.05, 0.09);
              frost.add(new ConeGeometry(rad, len, 5), pick(ices), [lx + px * u + d.dx * r(-0.2, 0.4), d.top - len / 2 + 0.1, lz + pz * u + d.dz * r(-0.2, 0.4)], [Math.PI + r(-0.06, 0.06), r(0, 3), r(-0.06, 0.06)], [1, 1, 1], 0.1);
            }
            // (Columns of ice down the face, thick where the water fell hardest.)
            for (let i = 0, m = 2 + Math.round(d.w / 2); i < m; i++) {
              const u = (R() - 0.5) * d.w * 0.9, [out] = d.prof[d.prof.length - 1], o = out * r(0.4, 0.8);
              frost.limb([d.x - site.x + d.dx * o + px * u, d.bottom - 0.3, d.z - site.z + d.dz * o + pz * u], [lx + px * u, d.top - 0.2, lz + pz * u], r(0.5, 1.1) * Math.min(1.6, d.w / 4 + 0.4), r(0.25, 0.5), pick(ices), 6);
            }
            // (The cone of ice at its foot.)
            const [out] = d.prof[d.prof.length - 1];
            blob(frost, pick(ices), [d.x - site.x + d.dx * out, d.bottom - 0.2, d.z - site.z + d.dz * out], d.w * 0.55 + 1, [1.2, 0.7, 1.1], 0.25);
          }
          frozen = new Mesh(frost.build(), this.iceMaterial);
          frozen.visible = false;
        }
        for (const p of pools) {
          if (!p.basin) continue;
          for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) {
            const a = r(0, Math.PI * 2), f = r(0.3, 0.75), u = Math.cos(a) * f * p.r * p.st, v = Math.sin(a) * f * p.r;
            const x = p.x - site.x + p.ux * u + p.uz * v, z = p.z - site.z + p.uz * u - p.ux * v, size = r(1.6, 3.6), y = p.level - size * 0.55;
            blob(k, pick(rockc), [x, y, z], size, [1.15, 0.75, 1], 0.22);
            solid(x, z, size * 0.9, y + size * 0.75);
          }
        }
        break;
      }
      case 'glacier': {
        // A glacier lying in a high valley among the snowy peaks: the ice
        // itself is the land there (see LandmarkSites.glacierAt); here only
        // the blocks of ice broken from its front, lying tumbled below it.
        const G = this.generator.landmarks.glacierShape(site);
        for (let i = 0; i < 16; i++) {
          const u = r(150, 200), v = r(-35, 35), x = G.dx * u - G.dz * v, z = G.dz * u + G.dx * v, g0 = gy(x, z);
          if (!Number.isFinite(g0) || this.generator.landmarks.glacierAt(site.x + x, site.z + z, g0)) continue;
          const sx = r(1.5, 4.5), sy = r(1.2, 3.5), sz = r(1.5, 4);
          k.add(new BoxGeometry(sx, sy, sz), pick([0x88c4e8, 0xa8d8f0, 0x6aa8d8, 0xd8ecf6]), [x, g0 + sy * 0.3, z], [r(-0.4, 0.4), r(0, 3), r(-0.4, 0.4)], [1, 1, 1], 0.05);
          solid(x, z, Math.max(sx, sz) * 0.5, g0 + sy * 0.8);
        }
        break;
      }
    }
    if (k.list.length) g.add(new Mesh(k.build(gy), this.material));
    if (icy.list.length) g.add(new Mesh(icy.build(), this.iceMaterial));
    if (glow.list.length) g.add(new Mesh(glow.build(), this.glowMaterial));
    for (const m of g.children) (m.castShadow = true), (m.receiveShadow = true);
    for (const w of waters) {
      if (w.run) {
        // (A falls' notch: a strip of water from the pool to the lip.)
        const q = w.run, len = Math.hypot(q.x1 - q.x0, q.z1 - q.z0);
        const m = new Mesh(new PlaneGeometry(len, q.w + 0.8).rotateX(-Math.PI / 2), this.waterMats[w.mat]);
        m.position.set((q.x0 + q.x1) / 2 - site.x, q.level, (q.z0 + q.z1) / 2 - site.z);
        m.rotation.y = -Math.atan2(q.z1 - q.z0, q.x1 - q.x0);
        m.renderOrder = 2;
        g.add(m);
        w.mesh = m;
        continue;
      }
      // (Positions given relative to the site; the ones from at() and local() are already.)
      w.mesh = this.#disc(g, w.r, w.level, this.waterMats[w.mat], w.x ?? 0, w.z ?? 0);
      w.mesh.castShadow = false;
      w.cx = site.x + (w.x ?? 0);
      w.cz = site.z + (w.z ?? 0);
    }
    if (falls) {
      // The falls: ribbons of white water streaming down, spray and foam where they land.
      this.#fallsMaterials();
      for (const f of falls) {
        const h = f.top - f.bottom;
        const m = new Mesh(new PlaneGeometry(f.width ?? 3.4, h), this.fallsMat);
        m.position.set(f.x - site.x, f.bottom + h / 2, f.z - site.z);
        m.rotation.y = Math.atan2(-Math.cos(f.rot), -Math.sin(f.rot)); // (facing out over the pool)
        g.add(m);
        for (let i = 0; i < 4; i++) {
          const spray = new Sprite(this.sprayMat);
          spray.position.set(f.x - site.x + r(-1.2, 1.2), f.bottom + r(0.5, 2), f.z - site.z + r(-1.2, 1.2));
          spray.scale.set(r(3, 6), r(2, 3.5), 1);
          g.add(spray);
        }
        const foam = new Mesh(new CircleGeometry((f.width ?? 3.4) * 0.9, 12).rotateX(-Math.PI / 2), this.foamMat);
        foam.position.set(f.x - site.x, f.bottom + 0.06, f.z - site.z);
        g.add(foam);
      }
    }
    if (ribbons?.length) {
      // The falls down the cliffs: a ribbon of white water from the lip,
      // out over the rock as it's thrown and down the face, spreading a
      // little as it falls; spray and foam where it lands.
      this.#fallsMaterials();
      for (const d of ribbons) {
        const pos = [], uv = [], idx = [], px = -d.dz, pz = d.dx;
        let along = 0;
        d.prof.forEach(([out, y], i) => {
          if (i) along += Math.hypot(out - d.prof[i - 1][0], y - d.prof[i - 1][1]);
          const v = i / (d.prof.length - 1), half = d.w * (0.5 + 0.25 * v);
          const cx = d.x - site.x + d.dx * out, cz = d.z - site.z + d.dz * out;
          pos.push(cx - px * half, y, cz - pz * half, cx + px * half, y, cz + pz * half);
          uv.push(0, -along / 5, 1, -along / 5); // (the texture scrolls down it)
          if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        });
        const geo = new BufferGeometry();
        geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        const m = new Mesh(geo, this.fallsMat);
        m.renderOrder = 3;
        g.add(m);
        // (And round it a thin veil of spray, wider, a little out in front.)
        const vpos = [];
        d.prof.forEach(([out, y], i) => {
          const v = i / (d.prof.length - 1), half = d.w * (0.8 + 0.5 * v), o = out + 0.3 + 0.8 * v;
          const cx = d.x - site.x + d.dx * o, cz = d.z - site.z + d.dz * o;
          vpos.push(cx - px * half, y, cz - pz * half, cx + px * half, y, cz + pz * half);
        });
        const vgeo = new BufferGeometry();
        vgeo.setAttribute('position', new Float32BufferAttribute(vpos, 3));
        vgeo.setAttribute('uv', new Float32BufferAttribute(uv.map((u, i) => (i % 2 ? u * 0.7 : u)), 2));
        vgeo.setIndex(idx);
        const veil = new Mesh(vgeo, this.veilMat);
        veil.renderOrder = 4;
        g.add(veil);
        const [out, y] = d.prof[d.prof.length - 1], fx = d.x - site.x + d.dx * out, fz = d.z - site.z + d.dz * out;
        for (let i = 0; i < 3 + Math.round((d.top - d.bottom) / 8); i++) {
          const spray = new Sprite(this.sprayMat);
          spray.position.set(fx + r(-1.5, 1.5) + d.dx * r(0, 2), y + r(0.5, 3), fz + r(-1.5, 1.5) + d.dz * r(0, 2));
          spray.scale.set(r(4, 7), r(2.5, 4.5), 1);
          g.add(spray);
        }
        const foam = new Mesh(new CircleGeometry(d.w * 1.1, 14).rotateX(-Math.PI / 2), this.foamMat);
        foam.position.set(fx + d.dx * 0.8, y + 0.05, fz + d.dz * 0.8);
        foam.renderOrder = 3;
        g.add(foam);
      }
    }
    if (steam) {
      this.steamMat ??= new SpriteMaterial({ map: this.#puff(), color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, blending: AdditiveBlending });
      this.mistMat ??= new SpriteMaterial({ map: this.#puff(), color: 0xd8e0e0, transparent: true, opacity: 0.22, depthWrite: false });
      steam.puffs = [];
      for (let i = 0; i < (steam.mist ? 16 : 12); i++) {
        const sp = new Sprite(steam.mist ? this.mistMat : this.steamMat);
        sp.userData = { a: (i / 12) * Math.PI * 2 + Math.random(), d: Math.random() * steam.r, t: Math.random() * 6 };
        g.add(sp);
        steam.puffs.push(sp);
      }
    }
    if (frozen) g.add(frozen);
    this.scene.add(g);
    return { site, group: g, solids, waters, steam, falls: !!falls, surface: site.surface ?? null, frozen, iceAt: frozen ? fallIce(this.generator, site.x, site.z) : 0 };
  }

  // --- Each frame -----------------------------------------------------------------

  /** Builds those near (x, z), drops those gone far; steam and falls moving. Returns the sites built. */
  update(dt, x, z) {
    this.time += dt;
    this.waterTime.value = this.time;
    this.wait -= dt;
    // (The squares round you not yet worked out: two a frame, so finding
    // where the landmarks are never stalls a frame for long.)
    const L = this.generator.landmarks;
    let todo = 2;
    if (L.lazy) {
      // (Worked out by the chunk workers, all the squares round about at
      // once, a batch at a time; and any others asked about meanwhile.)
      for (const kind of Object.keys(LANDMARKS)) {
        const C = LANDMARKS[kind].cell;
        for (let k = Math.floor((z - 900) / C); k <= Math.floor((z + 900) / C); k++) {
          for (let i = Math.floor((x - 900) / C); i <= Math.floor((x + 900) / C); i++) if (!L.known(kind, i, k)) (L.site(kind, i, k), todo = 0);
        }
      }
      // (A few batches out at once, so a map's worth comes in quickly.)
      while ((this.asking ?? 0) < 4 && this.askSites) {
        const squares = L.takeWanted(24);
        if (!squares.length) break;
        this.asking = (this.asking ?? 0) + 1;
        const g = this.generator;
        this.askSites(squares)
          .then((sites) => g === this.generator && squares.forEach(([kind, i, k], n) => L.prime(kind, i, k, sites[n])))
          .catch((e) => e?.message !== 'a new world' && (L.lazy = false)) // (no workers after all: worked out here)
          .finally(() => this.asking--);
      }
      todo = 1; // (what's known is built meanwhile)
    } else {
      for (const kind of Object.keys(LANDMARKS)) {
        const C = LANDMARKS[kind].cell;
        for (let k = Math.floor((z - 900) / C); k <= Math.floor((z + 900) / C) && todo > 0; k++) {
          for (let i = Math.floor((x - 900) / C); i <= Math.floor((x + 900) / C) && todo > 0; i++) if (!L.known(kind, i, k)) (L.site(kind, i, k), todo--);
        }
      }
    }
    this.bigWait = (this.bigWait ?? 0) - dt;
    if (this.wait <= 0 && todo > 0) {
      this.wait = 0.3;
      const near = L.near(x, z, 900);
      const keep = new Set(near.map((s) => s.key));
      for (const [key, b] of this.built) if (!keep.has(key)) (this.scene.remove(b.group), this.built.delete(key));
      // (One built a time, the nearest first: a big one's a moment's work,
      // so those no more than one every second and a half; the falls,
      // quick, as often as asked.)
      near.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      const next = near.find((s) => !this.built.has(s.key) && (s.kind === 'falls' || s.kind === 'mere' || s.kind === 'beaverPond' || this.bigWait <= 0));
      if (next) {
        if (next.kind !== 'falls') this.bigWait = 1.5;
        this.built.set(next.key, this.#build(next));
      }
    }
    if (this.fallsMat) this.fallsMat.map.offset.y = (this.fallsMat.map.offset.y + dt * 1.6) % 1;
    for (const b of this.built.values()) {
      // (The falls' winter ice: there only in the deep of winter, where it's cold enough, growing as it deepens.)
      if (b.frozen) {
        const f = Math.max(0, Math.min(1, ((this.winter ?? 0) - 0.55) / 0.3)) * Math.min(1, b.iceAt * 1.3);
        b.frozen.visible = f > 0.05;
        if (b.frozen.visible) b.frozen.scale.set(1, 0.4 + 0.6 * f, 1), (b.frozen.position.y = (1 - (0.4 + 0.6 * f)) * (b.site.drops[0]?.top ?? 0));
      }
      if (!b.steam) continue;
      for (const sp of b.steam.puffs) {
        const u = sp.userData;
        u.t += dt;
        const f = (u.t % 6) / 6;
        if (b.steam.mist) {
          // (Mist lying over still water: drifting, never rising far.)
          sp.position.set(Math.cos(u.a + u.t * 0.03) * u.d, b.steam.level + 0.8 + Math.sin(u.t * 0.4) * 0.3, Math.sin(u.a + u.t * 0.03) * u.d);
          sp.scale.set(14, 3, 1);
        } else {
          sp.position.set(Math.cos(u.a) * u.d, b.steam.level + 0.3 + f * 5, Math.sin(u.a) * u.d);
          sp.scale.setScalar(1.5 + f * 4);
        }
      }
    }
    return this.built;
  }

  /** The top of what's solid at (x, z) (a rock's, a trunk's: walls to walk into, or tops to stand on), or -Infinity. */
  surfaceAt(x, z) {
    let top = -Infinity;
    for (const b of this.built.values()) {
      const s = b.site;
      if (Math.abs(s.x - x) > 70 || Math.abs(s.z - z) > 70) continue;
      for (const c of b.solids) if (Math.abs(c.x - x) < c.r && Math.hypot(c.x - x, c.z - z) < c.r) top = Math.max(top, c.top);
    }
    // (On a glacier: its ice.)
    for (const b of this.built.values()) if (b.surface && Math.abs(b.site.x - x) < 100 && Math.abs(b.site.z - z) < 100) top = Math.max(top, b.surface(x, z));
    return top;
  }

  /** A landmark's water at (x, z), lying over `ground`: { level, clean, hot, landmark }, or null. */
  waterAt(x, z, ground) {
    for (const b of this.built.values()) {
      for (const w of b.waters) {
        if (w.run) {
          const q = w.run, ux = q.x1 - q.x0, uz = q.z1 - q.z0, L2 = ux * ux + uz * uz || 1;
          const t = Math.min(1, Math.max(0, ((x - q.x0) * ux + (z - q.z0) * uz) / L2));
          if (ground < q.level && Math.hypot(x - q.x0 - ux * t, z - q.z0 - uz * t) < q.w / 2 + 0.4) return { level: q.level, fx: 0, fz: 0, speed: 0, clean: true, hot: false, pond: false, landmark: b.site.kind };
          continue;
        }
        if (Math.abs(w.cx - x) > w.r || Math.abs(w.cz - z) > w.r) continue;
        if (Math.hypot(w.cx - x, w.cz - z) < w.r && ground < w.level) return { level: w.level, fx: 0, fz: 0, speed: 0, clean: w.clean, hot: !!w.hot, pond: !w.clean, landmark: b.site.kind, tar: w.mat === 'tar' };
      }
    }
    return null;
  }

  /** The landmark you're at (within its reach), or null. */
  at(x, z) {
    let best = null, bd = Infinity;
    for (const b of this.built.values()) {
      if (LANDMARKS[b.site.kind].hidden) continue;
      const d = Math.hypot(b.site.x - x, b.site.z - z);
      const reach = b.site.extent ? b.site.extent + 10 : LANDMARKS[b.site.kind].basin ? LANDMARKS[b.site.kind].basin.r + 20 : b.site.kind === 'stoneArch' ? 60 : 40;
      if (d < reach && d < bd) (bd = d), (best = b.site);
    }
    return best;
  }
}
