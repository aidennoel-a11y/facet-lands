import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector4,
  WebGLRenderTarget,
} from 'three';

/**
 * Real water: the water round you, simulated.
 *
 * The ground round you (about 192 m across, `SIZE` half-metre squares a side)
 * holds water, each square so deep, and every frame the water flows from
 * square to square by the difference in their levels, keeping its way (the
 * "virtual pipes" method: four pipes out of each square, the flow in each
 * pushed by the drop and carried on from the frame before). So it runs
 * downhill, sloshes, finds its level, fills what's dug and drains out of
 * what's breached. It's worked out on the graphics card, a few steps a frame,
 * all the squares at once.
 *
 * What it's given, square by square (worked out a few thousand squares a
 * frame here, as the land comes, and again where it changes):
 *  - the ground: the land as dug, or, where you've tunnelled under it, the
 *    tunnel's floor (so water that reaches a tunnel's mouth runs in along it);
 *  - the natural water there, if any (a lake's, a pond's, a river's, the
 *    sea's level): the water there's held towards it, gently, so rivers keep
 *    running (fed at the top, drained at the bottom), and lakes and the sea
 *    stay full however much runs out of them into what you dig;
 *  - the water table: how far down the ground water lies (near the surface by
 *    lakes and rivers and in wet country, deep in the dry country and up the
 *    mountains). Dig below it and the hole seeps full from beneath, slowly.
 *
 * It's drawn as one surface with the lakes' own water (see WaterLayer), and
 * the lakes' and rivers' flat sheets are left out over it. (The open sea keeps
 * its own: its waves and surf. Dug ground by it is drawn from here.) Further
 * off than this, the sheets are as they were.
 *
 * What's here for the rest of the game (read back from the graphics card a
 * little at a time, round you): at(x, z), wetNear, pour, scoop; and dugAt
 * when the ground changes. Where the graphics card can't do it (no float
 * render targets), `enabled` is false and the water is as it was.
 */
export const CELL = 0.5;
export const SIZE = 384;
const SPAN = SIZE * CELL;
const NONE = -1e4;
const STEP = 1 / 90;
const READ = 64; // (squares a side read back round you)

const REAL_GLSL = /* glsl */ `
// (Shared by the real water's surface and the sheets: see maskSheet.) Where the water's surface falls
// steeply from a square to the next (a waterfall, a cascade's lip): there the land's own falls are drawn.
float realSteep(sampler2D w, sampler2D g, sampler2D inf, vec2 uv) {
  float px = 1.0 / ${SIZE.toFixed(1)};
  float d = texture2D(w, uv).r;
  float nat = texture2D(inf, uv).r;
  if (d < 0.004 && nat < -9000.0) return 0.0;
  float lvl = texture2D(g, uv).r + d, mx = 0.0, nmx = 0.0;
  for (int n = 0; n < 8; n++) {
    float s = n < 4 ? 1.0 : 2.0;
    int m = n < 4 ? n : n - 4;
    vec2 q = uv + s * (m == 0 ? vec2(px, 0.0) : m == 1 ? vec2(-px, 0.0) : m == 2 ? vec2(0.0, px) : vec2(0.0, -px));
    float nd = texture2D(w, q).r;
    if (n < 4 && nd > 0.004 && d > 0.004) mx = max(mx, abs(texture2D(g, q).r + nd - lvl));
    // (The land's own water stepping down (a cascade's lip, a waterfall): the land's own falls are drawn
    // there, a little way round it too.)
    float nn = texture2D(inf, q).r;
    if (nat > -9000.0 && nn > -9000.0) nmx = max(nmx, abs(nn - nat));
  }
  return max(step(0.45, mx), step(0.2, nmx));
}
// (How far in from the area's edge, faded over its last 12 m: the real water giving way to the sheets
// gradually there, not along a line.)
float realEdge(vec2 uv) {
  return smoothstep(0.0, 12.0, min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)) * ${SPAN.toFixed(1)});
}
`;

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Each square's four pipes out: +x, -x, +z, -z (m³/s).
const FLUX_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uWater;
uniform sampler2D uFlux;
uniform sampler2D uGround;
uniform sampler2D uInfo;
uniform float uDt;
uniform vec2 uPx;
varying vec2 vUv;
bool fromNatural;
float level(vec2 p) {
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) return 1e9;
  vec4 i = texture2D(uInfo, p);
  if (i.a < 0.5) return 1e9; // (not worked out yet: no water goes there)
  float g = texture2D(uGround, p).r;
  // (The land's own water never spills out over land that isn't dug: it only runs into what's dug.)
  if (fromNatural && i.r < -9000.0 && (i.g < 0.5 ? i.b < -9000.0 : g > i.b - 0.03)) return 1e9;
  return g + texture2D(uWater, p).r;
}
void main() {
  vec4 f = texture2D(uFlux, vUv);
  float d = texture2D(uWater, vUv).r;
  vec4 me = texture2D(uInfo, vUv);
  if (me.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  fromNatural = me.r > -9000.0;
  float h = texture2D(uGround, vUv).r + d;
  vec4 nb = vec4(level(vUv + vec2(uPx.x, 0.0)), level(vUv - vec2(uPx.x, 0.0)), level(vUv + vec2(0.0, uPx.y)), level(vUv - vec2(0.0, uPx.y)));
  // (Pushed by the drop to each neighbour; a little drag, so it settles.)
  vec4 nf = max(vec4(0.0), f * 0.996 + uDt * 9.81 * ${CELL.toFixed(2)} * (h - nb));
  float out_ = nf.x + nf.y + nf.z + nf.w;
  // (Never more out than there is.)
  float k = out_ > 0.0 ? min(1.0, d * ${(CELL * CELL).toFixed(4)} / (out_ * uDt)) : 0.0;
  gl_FragColor = nf * k;
}`;

// The water: r its depth, g, b how fast it's going (m/s, x and z).
const WATER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uWater;
uniform sampler2D uFlux;
uniform sampler2D uGround;
uniform sampler2D uInfo;
uniform float uDt;
uniform vec2 uPx;
uniform float uFlood;
uniform vec4 uSplats[8];
varying vec2 vUv;
vec4 fx(vec2 p) { return (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) ? vec4(0.0) : texture2D(uFlux, p); }
void main() {
  vec4 info = texture2D(uInfo, vUv); // (r: the natural water's level, or none; g: 1 the sea, 2 a river or pond; b: the water table; a: ready)
  float ground = texture2D(uGround, vUv).r;
  if (info.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  float d = texture2D(uWater, vUv).r;
  vec4 f = texture2D(uFlux, vUv);
  vec4 fl = fx(vUv - vec2(uPx.x, 0.0)), fr = fx(vUv + vec2(uPx.x, 0.0)), fd = fx(vUv - vec2(0.0, uPx.y)), fu = fx(vUv + vec2(0.0, uPx.y));
  float inflow = fl.x + fr.y + fd.z + fu.w, outflow = f.x + f.y + f.z + f.w;
  float d0 = d;
  d = max(0.0, d + uDt * (inflow - outflow) / ${(CELL * CELL).toFixed(4)});
  // How fast it's going: the flow through it, over its depth.
  float mean = max(0.05, (d0 + d) * 0.5);
  vec2 vel = vec2((fl.x - f.y + f.x - fr.y) * 0.5, (fd.z - f.w + f.z - fu.w) * 0.5) / (${CELL.toFixed(2)} * mean);
  // The natural water: held towards its level (a river's in flood, higher).
  float target = info.r + (info.g > 1.5 ? uFlood : 0.0);
  float want = info.r > -9000.0 ? max(0.0, target - ground) : -1.0;
  // (The land's own water (a lake, a pond, a river, a creek's run down a slope, the sea): held at its own level
  // exactly, as it is; water runs out of it into what's dug, and it stays as it is. Only water let in or
  // poured, on ground that isn't the land's own water, is moved by the pipes alone.)
  if (want >= 0.0) d = want;
  else {
    // The ground water: seeping into a hole dug down below it, slowly; or water on dry ground, soaking away.
    float table = info.b - ground;
    if (table > 0.0 && d < table) d += (table - d) * 0.0004;
    else d = max(0.0, d - uDt * 0.002);
  }
  // (Poured in, or taken up: see pour and scoop.)
  for (int i = 0; i < 8; i++) {
    vec4 s = uSplats[i];
    if (s.z <= 0.0) continue;
    float r = length((vUv - s.xy) / uPx) ;
    if (r < s.z) d = max(0.0, d + s.w * (1.0 - r / s.z));
  }
  // (At the edge of what's worked out: what runs out is gone, and the natural water held as it is.)
  if (vUv.x < uPx.x || vUv.y < uPx.y || vUv.x > 1.0 - uPx.x || vUv.y > 1.0 - uPx.y) d = max(want, 0.0);
  gl_FragColor = vec4(d, vel, 0.0);
}`;

// (Moved over, when you've gone far enough that the area round you moves with you.)
const SHIFT_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uShift;
varying vec2 vUv;
void main() {
  vec2 p = vUv + uShift;
  gl_FragColor = (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) ? vec4(0.0) : texture2D(uSrc, p);
}`;

const target = () =>
  new WebGLRenderTarget(SIZE, SIZE, { type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });

export class RealWater {
  /**
   * @param o {
   *   renderer, scene, material (the lakes' water: WaterLayer.simMaterial),
   *   groundAt(x, z)  the land's height as dug (NaN where it isn't there yet),
   *   floorAt(x, z, ground)  under a tunnel there, its floor; else the ground,
   *   naturalAt(x, z) { level, sea, river } of the land's own water there, or null,
   *   tableAt(x, z, ground)  the water table's height there,
   *   freezeAt(x, z)  how readily it freezes there (0..1, see waterData),
   *   ready(x, z)  whether the land at (x, z) has come (its chunk built),
   * }
   */
  constructor(o) {
    Object.assign(this, o);
    const gl = this.renderer.getContext();
    this.enabled = !!(this.renderer.capabilities.isWebGL2 && gl.getExtension('EXT_color_buffer_float'));
    this.origin = null; // [i0, k0]: the area's corner, in squares
    this.on = { value: 0 }; // (for the sheets: see maskSheet)
    this.rect = { value: new Vector4(1e9, 1e9, -1e9, -1e9) }; // (unused now: see area)
    this.area = { value: new Vector4(1e9, 1e9, SPAN, 0) };
    this.waterNow = { value: null }; // (the water as it is: for the sheets, see maskSheet) // (x0, z0, span, on: where it is, for the sheets: see maskSheet)
    this.flood = { value: 0 };
    if (!this.enabled) return;
    this.ground = new Float32Array(SIZE * SIZE * 4); // (r: the ground; four to a square, as the graphics card reads a float texture surely)
    this.info = new Float32Array(SIZE * SIZE * 4);
    this.groundTex = new DataTexture(this.ground, SIZE, SIZE, RGBAFormat, FloatType);
    this.infoTex = new DataTexture(this.info, SIZE, SIZE, RGBAFormat, FloatType);
    // (A river's own current there, x and z, m/s: for drawing it running. See the surface's shader.)
    this.flowData = new Float32Array(SIZE * SIZE * 4);
    this.flowTex = new DataTexture(this.flowData, SIZE, SIZE, RGBAFormat, FloatType);
    for (const t of [this.groundTex, this.infoTex, this.flowTex]) (t.minFilter = t.magFilter = NearestFilter), (t.needsUpdate = true);
    this.water = [target(), target()];
    this.flux = [target(), target()];
    this.cur = 0;
    this.camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new Mesh(new PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.passScene = new Scene();
    this.passScene.add(this.quad);
    const common = { uWater: { value: null }, uFlux: { value: null }, uGround: { value: this.groundTex }, uInfo: { value: this.infoTex }, uDt: { value: STEP }, uPx: { value: [1 / SIZE, 1 / SIZE] } };
    this.fluxPass = new ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: FLUX_FRAG, uniforms: { ...common } });
    this.splats = Array.from({ length: 8 }, () => new Vector4(0, 0, 0, 0));
    this.waterPass = new ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: WATER_FRAG, uniforms: { ...common, uFlood: this.flood, uSplats: { value: this.splats } } });
    this.shiftPass = new ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: SHIFT_FRAG, uniforms: { uSrc: { value: null }, uShift: { value: [0, 0] } } });
    for (const rt of [...this.water, ...this.flux]) this.#clear(rt);
    this.pendingSplats = [];
    this.queue = []; // rects of squares to work out: [i0, k0, i1, k1] (area-local), with a cursor
    this.freshUntil = 0;
    this.time = 0;
    this.read = { buf: new Float32Array(READ * READ * 4), i0: 0, k0: 0, at: -1, wait: 0 };
    this.#makeMesh();
  }

  #clear(rt) {
    this.renderer.setRenderTarget(rt);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
    this.renderer.setRenderTarget(null);
  }

  #pass(material, out) {
    this.quad.material = material;
    const was = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(out);
    this.renderer.render(this.passScene, this.camera);
    this.renderer.setRenderTarget(was);
  }

  // The surface: a vertex at every square's middle, raised to its water's level (or sunk under the
  // ground where it's dry), with the lakes' own water on it. See WaterLayer.
  #makeMesh() {
    const n = SIZE, V = n * n;
    const pos = new Float32Array(V * 3), uv = new Float32Array(V * 2);
    for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
      const v = k * n + i;
      pos[v * 3] = (i + 0.5) * CELL;
      pos[v * 3 + 2] = (k + 0.5) * CELL;
      uv[v * 2] = (i + 0.5) / n;
      uv[v * 2 + 1] = (k + 0.5) / n;
    }
    const index = new Uint32Array((n - 1) * (n - 1) * 6);
    let q = 0;
    for (let k = 0; k < n - 1; k++) for (let i = 0; i < n - 1; i++) {
      const a = k * n + i, b = a + 1, c = a + n, d = c + 1;
      index.set([a, c, b, b, c, d], q);
      q += 6;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('aSimUv', new BufferAttribute(uv, 2));
    g.setIndex(new BufferAttribute(index, 1));
    const one = (v, size = 1) => new BufferAttribute(new Float32Array(V * size).fill(v), size);
    // (What the lakes' water reads besides: a lake's, barely a lap on it, never the sea's surf.)
    g.setAttribute('color', one(1, 4));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(V * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('waveScale', one(0.08));
    g.setAttribute('foam', one(0));
    this.freeze = one(0);
    g.setAttribute('aFreeze', this.freeze);
    g.setAttribute('aDepth', one(1));
    g.setAttribute('aCoast', one(0));
    g.setAttribute('aShore', one(0, 3));
    for (const a of ['aEdgeAB', 'aEdgeW', 'aEdgeD']) g.setAttribute(a, one(0, 4));
    g.boundingSphere = null;
    const m = this.material;
    // The lakes' water, its surface where this says. (Its depth, and how it's coloured by it, from the
    // simulation: the lakes' own colours, see waterData.)
    const prev = m.onBeforeCompile;
    const uniforms = { uSimWater: { value: null }, uSimGround: { value: this.groundTex }, uSimInfo: { value: this.infoTex }, uSimShallow: { value: new Color(0x39a9b2) }, uSimDeep: { value: new Color(0x1b4a8c) }, uSimFlow: { value: this.flowTex } };
    this.meshUniforms = uniforms;
    m.onBeforeCompile = (shader, renderer) => {
      prev?.call(m, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('attribute float aDepth;', 'float aDepth;')
        .replace(
          'void main() {',
          /* glsl */ `uniform sampler2D uSimWater;
          uniform sampler2D uSimGround;
          uniform sampler2D uSimInfo;
          uniform vec3 uSimShallow;
          uniform vec3 uSimDeep;
          varying float vSimHide;
          varying vec2 vSimFlow;
          uniform sampler2D uSimFlow;
          attribute vec2 aSimUv;
          varying float vSimEdge;
          varying float vSimDry;
          ${REAL_GLSL}
          vec3 simPos;
          vec3 simRaw() { return position; }
          #define position simPos
          void main() {
            vec4 sw = texture2D(uSimWater, aSimUv);
            vec4 si = texture2D(uSimInfo, aSimUv);
            float sg = texture2D(uSimGround, aSimUv).r;
            float sd = sw.r;
            vec3 rp = simRaw();
            float wl = -1e9;
            {
              float px = 1.0 / ${SIZE.toFixed(1)};
              for (int n = 0; n < 4; n++) {
                vec2 q = aSimUv + (n == 0 ? vec2(px, 0.0) : n == 1 ? vec2(-px, 0.0) : n == 2 ? vec2(0.0, px) : vec2(0.0, -px));
                float nd = texture2D(uSimWater, q).r;
                if (nd > 0.004) wl = max(wl, texture2D(uSimGround, q).r + nd);
              }
            }
            // (Dry, by water: level with it, under the bank, so the water's edge is where it meets the land,
            // never riding up the slope.)
            simPos = vec3(rp.x, sd > 0.004 ? sg + sd : min(sg - 0.25, wl > -1e8 ? wl - 0.02 : sg - 0.25), rp.z);
            aDepth = sd;
            // (Not where it isn't worked out yet, nor where it's dry; nor the open sea itself, which has its own.)
            // (The sea: info.b its bed as it was, so dug ground under it, lower, is drawn from here.)
            // (Dry: left in, sunk under the ground, its see-through-ness fading it out to the water's edge
            // smoothly. A waterfall's steep face: the land's own falls drawn there instead.)
            vSimHide = (si.a < 0.5 || ((si.r > -9000.0 || si.g > 0.5) && sg > si.b - 0.03)) ? 1.0 : 0.0;
            vSimDry = sd < 0.004 ? 1.0 : 0.0;
            vSimEdge = realEdge(aSimUv);
            vSimFlow = texture2D(uSimFlow, aSimUv).rg; // (a river's current)`,
        )
        .replace(
          '#include <color_vertex>',
          /* glsl */ `#include <color_vertex>
          {
            float speed = length(sw.gb);
            vec3 c = mix(uSimShallow, uSimDeep, smoothstep(-1.0, 16.0, sd));
            c = mix(c, vec3(0.85, 0.9, 0.92), smoothstep(1.2, 3.5, speed) * 0.5);
            vColor = vec4(c, (0.6 + 0.38 * smoothstep(-0.5, 8.0, sd)) * smoothstep(0.0, 0.3, sd) * vSimEdge);
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying float vSimHide;\nvarying float vSimDry;\nvoid main() {\nif (vSimHide > 0.5 || vSimDry > 0.999) discard;')
        // (The water's squares carried downstream with a river's current, as it runs: see pixelWater. Its way
        // and speed taken in steps, so a stretch of river moves as one, not each square drifting apart.)
        .replace(/triCentre\(vWorld\)/g, 'triCentre(vWorld - simDrift())')
        .replace('void main() {', `varying vec2 vSimFlow;
          vec2 simDrift() {
            float sp = length(vSimFlow);
            if (sp < 0.08) return vec2(0.0);
            float a = floor(atan(vSimFlow.y, vSimFlow.x) / 0.3927 + 0.5) * 0.3927, s = floor(sp / 0.25 + 0.5) * 0.25;
            return vec2(cos(a), sin(a)) * s * uTime;
          }
          void main() {`);
    };
    const prevKey = m.customProgramCacheKey?.bind(m);
    m.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|real-water-6`;
    this.mesh = new Mesh(g, m);
    this.mesh.name = 'real water';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.scene.add(this.mesh);
  }

  // Squares a side (area-local) to world, and back.
  #world(i, k) {
    return [(this.origin[0] + i + 0.5) * CELL, (this.origin[1] + k + 0.5) * CELL];
  }

  /** Every frame. */
  update(dt, eye) {
    if (!this.enabled) return;
    // (The area round you: moved with you, once you've gone a fair way from its middle.)
    const ci = Math.floor(eye.x / CELL) - SIZE / 2, ck = Math.floor(eye.z / CELL) - SIZE / 2;
    if (!this.origin) {
      this.origin = [ci, ck];
      this.queue = [[0, 0, SIZE, SIZE, 0]];
      this.on.value = 1; // (square by square, as each's worked out: see maskSheet)
    } else if (Math.abs(ci - this.origin[0]) > 64 || Math.abs(ck - this.origin[1]) > 64) this.#shift(ci - this.origin[0], ck - this.origin[1]);
    this.#work(eye);
    if (this.paused) return;
    // (The steps: a few a frame, as the time's gone.)
    this.time = Math.min(this.time + dt, STEP * 4);
    let steps = 0;
    while (this.time >= STEP && steps < 4) {
      this.time -= STEP;
      this.#step();
      steps++;
    }
    this.meshUniforms.uSimWater.value = this.waterNow.value = this.water[this.cur].texture;
    this.mesh.position.set(this.origin[0] * CELL, 0, this.origin[1] * CELL);
    this.mesh.visible = this.on.value > 0;
    this.area.value.set(this.origin[0] * CELL, this.origin[1] * CELL, SPAN, this.on.value);
    this.#readBack(eye);
  }

  /** Runs the water on `seconds` at once (for testing, or time skipped). */
  simulate(seconds) {
    if (!this.enabled || !this.origin) return;
    for (let n = Math.round(seconds / STEP); n > 0; n--) this.#step();
    this.meshUniforms.uSimWater.value = this.water[this.cur].texture;
    this.read.wait = 0;
  }

  #step() {
    for (const p of [this.fluxPass, this.waterPass]) {
      p.uniforms.uWater.value = this.water[this.cur].texture;
      p.uniforms.uFlux.value = this.flux[this.cur].texture;
    }
    // (The pipes from the water as it is; then the water moved by them.)
    this.#pass(this.fluxPass, this.flux[1 - this.cur]);
    this.waterPass.uniforms.uFlux.value = this.flux[1 - this.cur].texture;
    for (let s = 0; s < 8; s++) {
      const p = this.pendingSplats.shift();
      this.splats[s].set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0, p ? p[3] : 0);
    }
    this.#pass(this.waterPass, this.water[1 - this.cur]);
    this.cur = 1 - this.cur;
  }

  // The area moved over by (di, dk) squares: the water and what's known of the ground moved with it,
  // what's come into it to be worked out.
  #shift(di, dk) {
    const n = SIZE;
    for (const pair of [this.water, this.flux]) {
      this.shiftPass.uniforms.uSrc.value = pair[this.cur].texture;
      this.shiftPass.uniforms.uShift.value = [di / n, dk / n];
      this.#pass(this.shiftPass, pair[1 - this.cur]);
    }
    this.cur = 1 - this.cur;
    const g0 = this.ground.slice(), i0 = this.info.slice(), f0 = this.freeze.array.slice(), fl0 = this.flowData.slice();
    this.flowData.fill(0);
    this.ground.fill(0);
    this.info.fill(0);
    this.freeze.array.fill(0);
    for (let k = 0; k < n; k++) {
      const sk = k + dk;
      if (sk < 0 || sk >= n) continue;
      for (let i = 0; i < n; i++) {
        const si = i + di;
        if (si < 0 || si >= n) continue;
        const a = k * n + i, b = sk * n + si;
        this.ground[a * 4] = g0[b * 4];
        this.flowData[a * 4] = fl0[b * 4];
        this.flowData[a * 4 + 1] = fl0[b * 4 + 1];
        this.freeze.array[a] = f0[b];
        for (let c = 0; c < 4; c++) this.info[a * 4 + c] = i0[b * 4 + c];
      }
    }
    this.origin = [this.origin[0] + di, this.origin[1] + dk];
    // (What's come in: strips along the sides it moved towards.)
    this.queue = this.queue.map(([a, b, c, d, cur]) => [a - di, b - dk, c - di, d - dk, cur]).filter(([a, b, c, d]) => c > 0 && d > 0 && a < n && b < n);
    if (di > 0) this.queue.push([n - di, 0, n, n, 0]);
    if (di < 0) this.queue.push([0, 0, -di, n, 0]);
    if (dk > 0) this.queue.push([0, n - dk, n, n, 0]);
    if (dk < 0) this.queue.push([0, 0, n, -dk, 0]);
    this.groundTex.needsUpdate = this.infoTex.needsUpdate = this.flowTex.needsUpdate = true;
    this.freeze.needsUpdate = true;
    // (Moving over: drawn from here only over what the old and new areas share, till the rest is worked out.)
    const a = this.origin[0] + Math.max(0, -di) + 2, b = this.origin[1] + Math.max(0, -dk) + 2;
    const c = this.origin[0] + SIZE - Math.max(0, di) - 2, d = this.origin[1] + SIZE - Math.max(0, dk) - 2;
    this.rect.value.set(a * CELL, b * CELL, c * CELL, d * CELL);
  }

  // Squares worked out, a few thousand a frame (nearest you first), from the queue.
  #work(eye) {
    if (!this.queue.length) return;
    const t0 = performance.now(), n = SIZE;
    let changed = false;
    // (Nearest you first.)
    const ei = Math.floor(eye.x / CELL) - this.origin[0], ek = Math.floor(eye.z / CELL) - this.origin[1];
    this.queue.sort((p, q) => Math.hypot((p[0] + p[2]) / 2 - ei, (p[1] + p[3]) / 2 - ek) - Math.hypot((q[0] + q[2]) / 2 - ei, (q[1] + q[3]) / 2 - ek));
    while (this.queue.length && performance.now() - t0 < 4) {
      const r = this.queue[0];
      const [i0, k0, i1, k1] = r, w = i1 - i0, total = w * (k1 - k0);
      let done = 0;
      for (; r[4] < total && done < 400; r[4]++, done++) {
        const i = i0 + (r[4] % w), k = k0 + Math.floor(r[4] / w);
        if (i < 0 || k < 0 || i >= n || k >= n) continue;
        const [x, z] = this.#world(i, k);
        const c = k * n + i;
        if (!this.ready(x, z)) {
          // (Its land not come yet: later. One worked out already is kept as it is meanwhile, its land
          // being built again.)
          if (this.info[c * 4 + 3] < 0.5) (this.later ??= []).push(c);
          continue;
        }
        const surface = this.groundAt(x, z);
        if (!Number.isFinite(surface)) continue;
        const ground = this.floorAt(x, z, surface);
        const nat = this.naturalAt(x, z);
        const was = this.info[c * 4 + 3];
        this.ground[c * 4] = ground;
        this.info[c * 4] = nat ? nat.level : NONE;
        this.info[c * 4 + 1] = nat ? (nat.sea ? 1 : 2) : 0;
        this.info[c * 4 + 2] = nat ? nat.bed : this.tableAt(x, z, surface); // (the land's own water: its bed as it was, so what's dug under it shows)
        this.info[c * 4 + 3] = was > 0.5 ? 1 : 2; // (2: just come, its water as it is straight away)
        this.freeze.array[c] = nat ? this.freezeAt(x, z) : 0;
        this.flowData[c * 4] = nat?.fx ?? 0;
        this.flowData[c * 4 + 1] = nat?.fz ?? 0;
        changed = true;
      }
      if (r[4] >= total) this.queue.shift();
      if (performance.now() - t0 >= 4) break;
    }
    // (Squares whose land hadn't come: looked at again in a while.)
    if (!this.queue.length && this.later?.length) {
      const cells = this.later;
      this.later = [];
      let a = n, b = n, c2 = 0, d2 = 0;
      for (const c of cells) {
        const i = c % n, k = Math.floor(c / n);
        a = Math.min(a, i);
        b = Math.min(b, k);
        c2 = Math.max(c2, i + 1);
        d2 = Math.max(d2, k + 1);
      }
      if (c2 > a) this.retry = [a, b, c2, d2, 0];
    }
    if (this.retry && !this.queue.length && (this.retryWait = (this.retryWait ?? 0) + 1) > 60) {
      this.queue.push(this.retry);
      this.retry = null;
      this.retryWait = 0;
    }
    if (changed) {
      this.groundTex.needsUpdate = this.infoTex.needsUpdate = this.flowTex.needsUpdate = true;
      this.freeze.needsUpdate = true;
      this.freshUntil = 3; // (the "just come" marks cleared a few frames on)
    } else if (this.freshUntil > 0 && --this.freshUntil === 0) {
      for (let c = 0; c < SIZE * SIZE; c++) if (this.info[c * 4 + 3] > 1.5) this.info[c * 4 + 3] = 1;
      this.infoTex.needsUpdate = true;
    }
    if (!this.queue.length) this.#rect();
  }

  // Where it's drawn from here (and the sheets left out): all of the area that's been worked out, a
  // square in from its edge.
  #rect() {
    if (!this.origin || this.queue.length) return;
    const x0 = (this.origin[0] + 2) * CELL, z0 = (this.origin[1] + 2) * CELL;
    this.rect.value.set(x0, z0, x0 + SPAN - 4 * CELL, z0 + SPAN - 4 * CELL);
    this.on.value = 1;
  }

  /** The ground's changed round (x, z) (dug, a tunnel): worked out afresh there. */
  dugAt(x, z, r = 1) {
    if (!this.enabled || !this.origin) return;
    let i0 = Math.max(0, Math.floor((x - r) / CELL) - this.origin[0]), k0 = Math.max(0, Math.floor((z - r) / CELL) - this.origin[1]);
    let i1 = Math.min(SIZE, Math.ceil((x + r) / CELL) - this.origin[0]), k1 = Math.min(SIZE, Math.ceil((z + r) / CELL) - this.origin[1]);
    if (i1 <= i0 || k1 <= k0) return;
    // (Dug again where it's still to be worked out, or next to it: the one patch made bigger, not another.)
    for (const q of this.queue) {
      if (q[4] !== 0 || (q[2] - q[0]) * (q[3] - q[1]) > 4096) continue;
      if (q[0] <= i1 + 2 && q[2] >= i0 - 2 && q[1] <= k1 + 2 && q[3] >= k0 - 2) {
        q[0] = Math.min(q[0], i0);
        q[1] = Math.min(q[1], k0);
        q[2] = Math.max(q[2], i1);
        q[3] = Math.max(q[3], k1);
        return;
      }
    }
    this.queue.unshift([i0, k0, i1, k1, 0]);
  }

  /** (Testing:) whether everything's worked out. */
  get settled() {
    return !this.queue.length;
  }

  /** The land's changed over a wider area (a chunk come): worked out afresh there, when there's time. */
  refresh(x0, z0, x1, z1) {
    if (!this.enabled || !this.origin) return;
    const i0 = Math.floor(x0 / CELL) - this.origin[0], k0 = Math.floor(z0 / CELL) - this.origin[1];
    const i1 = Math.ceil(x1 / CELL) - this.origin[0], k1 = Math.ceil(z1 / CELL) - this.origin[1];
    if (i1 < 0 || k1 < 0 || i0 >= SIZE || k0 >= SIZE) return;
    this.queue.push([Math.max(0, i0), Math.max(0, k0), Math.min(SIZE, i1), Math.min(SIZE, k1), 0]);
  }

  // The water round you read back from the graphics card (a 32 m square of it, every few frames), for the
  // rest of the game: swimming, drinking, the bucket, crops.
  #readBack(eye) {
    const r = this.read;
    if (--r.wait > 0) return;
    r.wait = 5;
    const i0 = Math.max(0, Math.min(SIZE - READ, Math.floor(eye.x / CELL) - this.origin[0] - READ / 2));
    const k0 = Math.max(0, Math.min(SIZE - READ, Math.floor(eye.z / CELL) - this.origin[1] - READ / 2));
    this.renderer.readRenderTargetPixels(this.water[this.cur], i0, k0, READ, READ, r.buf);
    r.i0 = i0 + this.origin[0];
    r.k0 = k0 + this.origin[1];
    r.at = performance.now();
  }

  /** How deep the water is at (x, z) and its surface: { depth, level, fx, fz }, or null (none, or too far off to know). */
  at(x, z) {
    if (!this.enabled || this.read.at < 0 || !this.on.value) return null;
    const I = Math.floor(x / CELL), K = Math.floor(z / CELL), i = I - this.read.i0, k = K - this.read.k0;
    if (i < 0 || k < 0 || i >= READ || k >= READ) return null;
    const b = (k * READ + i) * 4, d = this.read.buf[b];
    if (!(d > 0.004)) return null;
    const li = I - this.origin[0], lk = K - this.origin[1];
    if (li < 0 || lk < 0 || li >= SIZE || lk >= SIZE) return null;
    const c = lk * SIZE + li;
    return { depth: d, level: this.ground[c * 4] + d, fx: this.read.buf[b + 1], fz: this.read.buf[b + 2], natural: this.info[c * 4] > -9000 };
  }

  /** (Testing:) the square at (x, z) as the graphics card has it now: [depth, vx, vz, the four pipes...], and what's known of it. */
  probe(x, z) {
    const i = Math.floor(x / CELL) - this.origin[0], k = Math.floor(z / CELL) - this.origin[1];
    const w = new Float32Array(4), f = new Float32Array(4);
    this.renderer.readRenderTargetPixels(this.water[this.cur], i, k, 1, 1, w);
    this.renderer.readRenderTargetPixels(this.flux[this.cur], i, k, 1, 1, f);
    const c = k * SIZE + i;
    // (What the graphics card has of the ground and the rest there: copied out through a pass.)
    this.probeRT ??= target();
    const gpu = {};
    for (const [name, tex] of [['ground', this.groundTex], ['info', this.infoTex]]) {
      this.shiftPass.uniforms.uSrc.value = tex;
      this.shiftPass.uniforms.uShift.value = [0, 0];
      this.#pass(this.shiftPass, this.probeRT);
      const o = new Float32Array(4);
      this.renderer.readRenderTargetPixels(this.probeRT, i, k, 1, 1, o);
      gpu[name] = Array.from(o).map((v) => +v.toFixed(2));
    }
    return { d: w[0], v: [w[1], w[2]], f: Array.from(f), ground: this.ground[c * 4], info: Array.from(this.info.slice(c * 4, c * 4 + 4)), gpu };
  }

  /** Whether there's water lying within `r` of (x, z) (not the land's own: water let in or poured). */
  wetNear(x, z, r) {
    for (let dz = -r; dz <= r; dz += CELL) for (let dx = -r; dx <= r; dx += CELL) {
      const a = this.at(x + dx, z + dz);
      if (a && a.depth > 0.02) return true;
    }
    return false;
  }

  /** Water poured out at (x, z): `volume` m³ of it. */
  pour(x, z, volume) {
    this.#splat(x, z, volume);
  }

  /** Takes up to `volume` m³ from round (x, z) (a bucket dipped in): how much it got. */
  scoop(x, z, volume) {
    let have = 0;
    for (let dz = -0.75; dz <= 0.75; dz += CELL) for (let dx = -0.75; dx <= 0.75; dx += CELL) have += (this.at(x + dx, z + dz)?.depth ?? 0) * CELL * CELL;
    const got = Math.min(volume, have * 0.9);
    if (got > 0) this.#splat(x, z, -got);
    return got;
  }

  #splat(x, z, volume) {
    if (!this.enabled || !this.origin) return;
    const u = (x / CELL - this.origin[0]) / SIZE, v = (z / CELL - this.origin[1]) / SIZE, R = 3; // (over a metre and a half or so)
    // (Spread as a cone R squares round: its volume a third of the cylinder's.)
    const peak = (3 * volume) / (Math.PI * (R * CELL) ** 2);
    this.pendingSplats.push([u, v, R, peak]);
  }

  /** Nothing kept from one visit to the next (the natural water's put back as it was). */
  toJSON() {
    return [];
  }

  load() {
    this.reset();
  }

  /** A new world: everything worked out afresh. */
  reset() {
    if (!this.enabled) return;
    this.origin = null;
    this.queue = [];
    this.later = [];
    this.retry = null;
    this.on.value = 0;
    this.rect.value.set(1e9, 1e9, -1e9, -1e9);
    this.info.fill(0);
    this.ground.fill(0);
    this.flowData.fill(0);
    this.infoTex.needsUpdate = this.groundTex.needsUpdate = true;
    for (const rt of [...this.water, ...this.flux]) this.#clear(rt);
    if (this.mesh) this.mesh.visible = false;
  }
}

/**
 * A sheet of water (the lakes', the rivers') left out where the real water's
 * drawn instead (see RealWater). `keepSea`: the sea's own sheet kept (its
 * waves and surf), only the lakes' left out.
 */
export function maskSheet(material, real, keepSea = false) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev?.call(material, shader, renderer);
    shader.uniforms.uRealArea = real.area;
    shader.uniforms.uRealInfo = { value: real.infoTex ?? null };
    shader.uniforms.uRealWater = real.waterNow;
    shader.uniforms.uRealGround = { value: real.groundTex ?? null };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRealXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRealXZ = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uRealArea;\nuniform sampler2D uRealInfo;\nuniform sampler2D uRealWater;\nuniform sampler2D uRealGround;\nvarying vec3 vRealXZ;\n' + REAL_GLSL)
      .replace(
        'void main() {',
        `void main() {
        if (uRealArea.w > 0.5) {
          // (Left out square by square, only where the real water has water and is drawn instead: anywhere
          // it doesn't know of this water, the sheet's kept.)
          vec2 ruv = (vRealXZ.xz - uRealArea.xy) / uRealArea.z;
          if (ruv.x > 0.0 && ruv.y > 0.0 && ruv.x < 1.0 && ruv.y < 1.0) {
            // (Exactly where the real water's drawn in full (see its own hiding): worked out; its water, or the
            // land's own water's square, even dry; not the open sea's undug bed, which keeps its own sheet; not a
            // waterfall's steep face; and in from the area's edge, where the two fade one into the other.)
            vec4 ri = texture2D(uRealInfo, ruv);
            float rd = texture2D(uRealWater, ruv).r;
            float rg = texture2D(uRealGround, ruv).r;
            bool seaKept = ri.g > 0.5 && ri.g < 1.5 && rg > ri.b - 0.03;
            // (Only the sheet lying at the real water's own height: a waterfall's curtain hanging down past
            // it, or a cascade's lower pool, kept whole.)
            // (The land's own water, undug, is always the sheet's: only where it's dug, or water's been poured
            // on land, is the real water drawn, and only there is the sheet left out.)
            bool undugOwn = (ri.r > -9000.0 || ri.g > 0.5) && rg > ri.b - 0.03;
            if (ri.a > 0.5 && !seaKept && !undugOwn && rd > 0.004 && abs(vRealXZ.y - (rg + rd)) < 0.4 && realEdge(ruv) > 0.999) discard;
          }
        }`,
      );
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}|real-mask-7`;
}
