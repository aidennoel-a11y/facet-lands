/**
 * Where each frame's time goes: the frame's work marked off, part by part
 * (see main's tick), averaged over half a second; and, where the browser
 * can tell, how long the graphics card took to draw it. Shown (testing,
 * U) in a panel at the top right, worst first, with the draw calls counted by
 * what they draw (see watchDraws); and kept on `last` for the headless tests.
 */
export class Profiler {
  constructor(renderer) {
    this.sums = new Map();
    this.frames = 0;
    this.t = 0;
    this.last = { parts: [], frame: 0, gpu: null, longest: 0 };
    this.longest = 0;
    this.frameStart = 0;
    // (The graphics card's own time, by a timer query, where there's one to be had.)
    const gl = renderer.getContext();
    this.gl = gl;
    this.ext = gl.getExtension?.('EXT_disjoint_timer_query_webgl2') ?? null;
    this.queries = [];
    this.gpuSum = 0;
    this.gpuCount = 0;
    this.panel = null;
    this.shown = false;
    // (The draw calls, counted by what they draw: see watchDraws.)
    this.draws = new Map(); // kind -> [in view, into the sun's shadow maps, into a torch's]
    this.kinds = new WeakMap(); // object -> its kind
    this.countDraws = false; // (counted while the panel's up, or when a test asks)
    this.detail = false; // (the finer marks kept with the panel down too: for tests)
  }

  /**
   * Counts every draw call by what it draws (trees, grass, ground, far trees, water...), and
   * whether it's for the picture itself or for the shadow maps: shown in the panel. `scene`, `camera`:
   * the world's, to tell what's drawn into a shadow map from what's drawn for you to see.
   */
  watchDraws(renderer, scene, camera) {
    const draw = renderer.renderBufferDirect.bind(renderer);
    renderer.renderBufferDirect = (cam, sc, geometry, material, object, group) => {
      if (this.shown || this.countDraws) {
        const kind = this.#kindOf(object, scene);
        let c = this.draws.get(kind);
        if (!c) this.draws.set(kind, (c = [0, 0, 0]));
        c[cam === camera ? 0 : cam.isOrthographicCamera ? 1 : 2]++;
      }
      return draw(cam, sc, geometry, material, object, group);
    };
  }

  // (What a thing is, by the name of the layer it belongs to: a chunk's trees, grass, roots... all
  // the trees of every chunk counted together; or what's in the scene at the top, the clouds, the
  // far trees, the far ground's tiles.)
  #kindOf(object, scene) {
    let kind = this.kinds.get(object);
    if (kind) return kind;
    const chain = [];
    for (let o = object; o && o !== scene; o = o.parent) chain.push(o);
    const chunk = chain.findIndex((o) => o.name.startsWith('chunk '));
    let named;
    if (chunk > 0) named = chain[chunk - 1];
    else {
      const top = chain.length - 1;
      named = chain[top]?.name === 'terrain' && top > 0 ? chain[top - 1] : chain[top];
    }
    kind = named?.name || object.name || (object.isInstancedMesh ? 'unnamed (instanced)' : 'unnamed');
    if (kind === 'ground' || (chain[chain.length - 1]?.name === 'terrain' && chunk < 0 && !named?.name)) kind = 'ground';
    if (chunk >= 0) this.kinds.set(object, kind); // (a chunk's things stay what they are; the rest may move about)
    return kind;
  }

  begin() {
    this.frameStart = this.t = performance.now();
  }

  /**
   * The time since the last mark, put down to `name`. (The finer marks, the indented ones, many
   * of them made once for each animal, each frame: only while the panel's up, or `detail` is set
   * for a test. Otherwise their time goes to the part they're in.)
   */
  mark(name) {
    if (name.charCodeAt(0) === 32 && !this.shown && !this.detail) return;
    const now = performance.now();
    this.sums.set(name, (this.sums.get(name) ?? 0) + now - this.t);
    this.t = now;
  }

  gpuBegin() {
    if (!this.ext || this.queries.length > 4) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = q;
  }

  gpuEnd() {
    if (!this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.queries.push(this.open);
    this.open = null;
    // (The answers come a frame or two later.)
    while (this.queries.length) {
      const q = this.queries[0];
      if (!this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) break;
      if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) {
        this.gpuSum += this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6;
        this.gpuCount++;
      }
      this.gl.deleteQuery(q);
      this.queries.shift();
    }
  }

  /** The frame done; every half second, the averages worked out (and shown, if the panel's up). */
  end(elapsed, extra) {
    this.longest = Math.max(this.longest, performance.now() - this.frameStart);
    this.frames++;
    this.span = (this.span ?? 0) + elapsed;
    if (this.span < 0.5) return;
    const n = this.frames;
    const parts = [...this.sums].map(([name, ms]) => [name, ms / n]);
    for (const [name, ms] of Object.entries(extra ?? {})) parts.push([name, ms / n]);
    parts.sort((a, b) => b[1] - a[1]);
    const draws = [...this.draws].map(([kind, c]) => [kind, c[0] / n, c[1] / n, c[2] / n]).sort((a, b) => b[1] + b[2] + b[3] - (a[1] + a[2] + a[3]));
    this.draws.clear();
    this.last = { parts, frame: parts.reduce((s, p) => s + (p[0].startsWith('  ') ? 0 : p[1]), 0), gpu: this.gpuCount ? this.gpuSum / this.gpuCount : null, longest: this.longest, fps: n / this.span, draws };
    this.sums.clear();
    this.frames = 0;
    this.span = 0;
    this.longest = 0;
    this.gpuSum = 0;
    this.gpuCount = 0;
    if (this.shown) this.#draw();
  }

  toggle() {
    this.shown = !this.shown;
    if (!this.panel) {
      this.panel = document.createElement('pre');
      Object.assign(this.panel.style, {
        position: 'fixed', top: '64px', right: '12px', zIndex: 40, margin: 0, padding: '10px 12px', minWidth: '250px',
        background: 'rgba(20, 22, 18, 0.82)', color: '#f2ead8', font: '12px/1.45 ui-monospace, Menlo, monospace', borderRadius: '6px', pointerEvents: 'none',
      });
      document.body.appendChild(this.panel);
    }
    this.panel.hidden = !this.shown;
    if (this.shown) this.#draw();
  }

  #draw() {
    const L = this.last, bar = (ms) => '█'.repeat(Math.min(20, Math.round(ms * 2)));
    const rows = L.parts.filter((p) => p[1] >= 0.05).map(([name, ms]) => `${name.padEnd(22).slice(0, 22)} ${ms.toFixed(2).padStart(6)} ${bar(ms)}`);
    // (The draw calls a frame, by what they draw: for the picture, and into the shadow maps.)
    const D = L.draws ?? [], sum = (k) => D.reduce((s, d) => s + d[k], 0);
    const view = sum(1), shadow = sum(2) + sum(3);
    const drawRows = D.filter((d) => d[1] + d[2] + d[3] >= 0.5).slice(0, 14).map(([kind, v, sh, torch]) => {
      const total = v + sh + torch;
      return `${kind.padEnd(22).slice(0, 22)} ${String(Math.round(total)).padStart(5)}  ${String(Math.round(v)).padStart(4)}${sh + torch >= 0.5 ? ` + ${Math.round(sh + torch)} shadow` : ''}`;
    });
    this.panel.textContent = [
      `FRAME WORK   ${L.frame.toFixed(1)} ms  (worst ${L.longest.toFixed(0)} ms)`,
      `GRAPHICS CARD ${L.gpu === null ? 'n/a' : `${L.gpu.toFixed(1)} ms`}   ${Math.round(L.fps ?? 0)} fps`,
      '',
      ...rows,
      '',
      `DRAW CALLS   ${Math.round(view + shadow)} a frame (${Math.round(view)} seen + ${Math.round(shadow)} shadow)`,
      ...drawRows,
    ].join('\n');
  }
}
