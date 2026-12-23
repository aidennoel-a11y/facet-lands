import { Box3, BufferAttribute, BufferGeometry, Frustum, Group, Matrix4, Mesh, PerspectiveCamera } from 'three';
import { buildChunkGeometry, chunkFromData } from './ChunkMesher.js';
import { FADE_SECONDS, fadeCopy, fadeOpacity } from '../render/chunkFade.js';
import { onCaveRivers, shareCaveRivers } from './caves/CaveSystem.js';
import { keepDelta, loadDeltas } from './riverStore.js';

// (This build of the game, named when it was built: see vite.config and riverStore.)
const BUILD = typeof __RIVERS_ID__ === 'undefined' ? 'dev' : __RIVERS_ID__; // (the code the rivers are laid out by: see vite.config.js)
import { REGION as RIVER_REGION } from './BigRivers.js';
import { keptLand, landKey } from './landStore.js';
import { FALLS_GROUP, FALLS_REACH } from './landmarkSites.js';
import { RIVER_LAYOUT } from './Rivers.js';

const LOOKAHEAD = 3; // seconds: the land where you'll be by then is made ready ahead of you
const NEIGHBOURS = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];

/**
 * Keeps a ring of chunks loaded around the camera.
 *
 * - Chunks within `viewDistance` are built, farther ones are dropped.
 * - Nearby chunks use more triangles than distant ones (LOD).
 * - The heavy work (the terrain mesh, where rocks lie, where far trees
 *   stand) is done by a pool of workers off the main thread, most urgent
 *   first; putting the results together (and the lighter layers) is spread
 *   over frames (`chunkBuildBudgetMs`) so moving never causes a long stall.
 *   Missing chunks are built nearest first, favouring the ones in front of
 *   the camera so what you look at fills in quickest. (Without workers,
 *   everything is built right here, the same way.)
 * - Chunks outside the camera's view stay loaded but aren't drawn (three.js
 *   frustum culling), so turning around is instant and costs nothing.
 *
 * Extending: register a layer with `addLayer({ name, build, dispose })`.
 * A layer may also give `reuseKey(context)`: a string that changes whenever
 * its output would; when a chunk changes detail level and the key is the
 * same, its object is kept instead of rebuilt.
 * `build(context)` is called every time a chunk is (re)built and may return
 * an Object3D (trees, water plane, rocks...) that is added to the chunk and
 * removed with it; `update(time)`, if present, runs every frame. See
 * layers/WaterLayer.js and layers/TreeLayer.js.
 */
export class ChunkManager {
  constructor(scene, generator, config, material) {
    this.scene = scene;
    this.generator = generator;
    this.config = config;
    this.material = material;

    this.root = new Group();
    this.root.name = 'terrain';
    scene.add(this.root);

    this.chunks = new Map(); // "cx,cz" -> chunk record
    this.fades = []; // chunks melting from one level of detail to another (see #crossFade)
    this.queue = []; // chunks waiting to be built, nearest first
    this.layers = [];
    this.centerKey = null;
    this.triangleCount = 0;
    // What to draw (on top of three's per-mesh view-frustum culling):
    //   surface  terrain and every non-cave layer (trees, grass, water...)
    //   caves    'all', or 'mouths' for only the chunks with a cave mouth
    this.visibility = { surface: true, caves: 'all' };
    // Far chunks' ground is drawn in tiles of several chunks merged into one
    // mesh (they're only a few dozen triangles each, and a draw call apiece
    // would cost far more than drawing them): "tx,tz" -> { members, mesh, dirty }.
    this.tiles = new Map();

    // Workers, if there can be any.
    this.workers = [];
    this.epoch = 0; // bumped when everything's rebuilt: older results are dropped
    this.wanted = new Map(); // "cx,cz" -> the LOD it should be at
    this.inFlight = new Map(); // "cx,cz" -> job handed to a worker
    this.ready = []; // jobs back from a worker, to put together
    // (As many as the processor has cores to spare, leaving one for the page
    // itself: 3 on a 4-thread laptop, 14 on a 16-thread one. They sleep
    // when there's no land to build, so they cost nothing standing still.)
    const count = typeof Worker !== 'undefined' && typeof window !== 'undefined'
      ? Math.max(1, Math.min(14, (navigator.hardwareConcurrency || 4) - 1))
      : 0;
    for (let k = 0; k < count; k++) {
      const worker = this.#landWorker();
      if (!worker) break;
      this.workers.push(worker);
    }
    this.nextId = 1;
    this.tasks = new Map(); // id -> { resolve, reject } for other work handed to the workers (see task)
    this.#makeMapWorkers(); // (the big map's: see mapTask)
    // For tuning: main-thread time spent putting chunks together, per layer.
    this.stats = { builds: 0, ms: 0, terrainMs: 0, layers: {} };
    // (How much more of each frame than usual goes to putting chunks
    // together: more while a world's loading, behind the loading screen.)
    this.budgetScale = 1;
    this.velocity = { x: 0, z: 0 }; // (how you're moving, for the land ahead: see update)
    this.rugged = new Map(); // (see rebuildAll)
  }

  /** Changes what's drawn; see `visibility`. Cheap to call every frame. */
  setVisibility(surface, caves, eye = null) {
    // (From the surface the caves shown depend on where you stand: looked at again as you move.)
    const moved = caves === 'mouths' && eye && (!this.eye || Math.hypot(eye.x - this.eye.x, eye.z - this.eye.z) > 2);
    if (surface === this.visibility.surface && caves === this.visibility.caves && !moved) return;
    if (eye) this.eye = { x: eye.x, y: eye.y, z: eye.z };
    this.visibility = { surface, caves };
    for (const chunk of this.chunks.values()) this.#applyVisibility(chunk);
  }

  /**
   * Underground: only these chunks' caves drawn ("cx,cz": those you could
   * see into, see CaveSystem.visibleChunks), or all of them (null).
   */
  setCaveSet(set) {
    const same = set === this.caveSet || (set && this.caveSet && set.size === this.caveSet.size && [...set].every((k) => this.caveSet.has(k)));
    if (same) return;
    this.caveSet = set;
    if (this.visibility.caves === 'all') for (const chunk of this.chunks.values()) this.#applyVisibility(chunk);
  }

  #applyVisibility(chunk) {
    const { surface, caves } = this.visibility;
    chunk.mesh.visible = surface && !chunk.merged;
    for (const tile of this.tiles.values()) if (tile.mesh) tile.mesh.visible = surface;
    for (const layer of this.layers) if (layer.tileGroup) layer.tileGroup.visible = surface;
    // (From the surface, only the caves behind a mouth within a few dozen
    // metres: any further and the opening is too small to see into, and
    // the tunnels would only cost triangles.)
    const eye = this.eye;
    const near = (object) => !!eye && object.userData.mouths?.some((m) => Math.hypot(m.x - eye.x, m.z - eye.z) < 45);
    for (const { layer, object } of chunk.layerObjects) {
      object.visible = layer.name === 'caves' ? (caves === 'all' && (!this.caveSet || this.caveSet.has(chunk.key))) || (object.userData.hasMouth === true && near(object)) : surface;
    }
  }

  /**
   * A cave's materials got ready on the graphics card in the background, as
   * soon as it's built, while it's still hidden (see setCaveVisibility): else
   * the first time you come near its mouth, or go down into it, they're
   * made all at once in the middle of a frame, and on some machines that
   * holds everything up for seconds. Each material (and kind of mesh) once.
   * `precompile` (object) is given by whoever has the renderer.
   */
  warm(object) {
    if (!this.precompile) return;
    this.warmed ??= new Set();
    let fresh = false;
    object.traverse((o) => {
      if (!o.material) return;
      for (const m of [].concat(o.material)) {
        const key = `${m.uuid}:${o.isInstancedMesh ? 'i' : ''}${o.isPoints ? 'p' : ''}${o.isLine ? 'l' : ''}${o.geometry?.attributes?.color ? 'c' : ''}`;
        if (!this.warmed.has(key)) (this.warmed.add(key), (fresh = true));
      }
    });
    if (!fresh) return;
    // (Shown for a moment, as it's looked over: only what's shown is made ready.)
    const was = [];
    object.traverse((o) => (was.push([o, o.visible]), (o.visible = true)));
    try {
      this.precompile(object);
    } catch {
      // (Not ready-made then: made when it's first drawn, as before.)
    } finally {
      for (const [o, v] of was) o.visible = v;
    }
  }

  addLayer(layer) {
    // (A cave layer's caves, once filled in: their materials got ready ahead of time. See warm.)
    if (layer.name === 'caves') layer.onBuilt = (group) => this.warm(group);
    this.layers.push(layer);
    // (A layer that merges its far chunks' meshes into squares: those drawn from here too. See tileMerge.)
    if (layer.tilesFor) this.root.add(layer.tilesFor(this.config));
    this.rebuildAll();
  }

  #landWorker() {
    try {
      const worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' });
      worker.busy = 0;
      worker.onmessage = (event) => this.#received(worker, event.data);
      worker.onerror = () => {
        // A broken worker: carry on without it (its jobs are built here).
        this.workers = this.workers.filter((w) => w !== worker);
        for (const [key, job] of this.inFlight) if (job.worker === worker) this.inFlight.delete(key), this.queue.push(job);
      };
      return worker;
    } catch {
      return null;
    }
  }

  /** Swap in a new generator (e.g. new seed) and rebuild everything. */
  setGenerator(generator) {
    const fresh = generator !== this.generator, same = generator.seedText === this.generator?.seedText;
    this.generator = generator;
    // (A new world: any builder still busy on the last one's work (the land
    // round the start menu, say, and its rivers, which can take it a minute)
    // let go and a fresh one started in its place, so all of them are free
    // for the new world at once. What it was asked for is dropped.)
    // (And the same world set up afresh: all of them. They'd have its rivers already, and say nothing of
    // them when asked; this thread, starting over without them, would wait and wait.)
    if (fresh) {
      this.#freeWorkers(same);
      this.preparing = this.finding = this.recalled = this.recalling = this.gate = this.land = null;
    }
    this.rebuildAll();
  }

  #freeWorkers(all = false) {
    const drop = (w) => {
      w.terminate();
      for (const [id, t] of this.tasks) if (t.worker === w) this.tasks.delete(id), t.reject(new Error('a new world'));
    };
    this.workers = this.workers.map((w) => {
      if (w.busy === 0 && !all) return w;
      drop(w);
      return this.#landWorker() ?? w;
    });
    if (this.mapWorkers) {
      const busy = this.mapWorkers.filter((w) => all || w.busy > 0);
      for (const w of busy) drop(w);
      this.mapWorkers = this.mapWorkers.filter((w) => !busy.includes(w));
      if (busy.length) {
        const keep = this.mapWorkers;
        this.mapWorkers = null;
        this.#makeMapWorkers(busy.length);
        this.mapWorkers.push(...keep);
      }
    }
  }

  /**
   * Rivers one thread has worked out, for all the others: taken in here
   * (the main thread's world), and passed on to the other workers. Working
   * them out is most of the time a new stretch of land takes; this way
   * it's done once, not once on every thread.
   */
  /**
   * Like task, but for the big map: on workers of its own (two or three,
   * made with the others, so they've taken in every river the others have
   * worked out by the time it's opened), or on any of the land's own
   * workers sitting idle, so the map never waits behind the land being built.
   */
  mapTask(message) {
    this.#makeMapWorkers();
    // (Worked out ahead of time, `background`: only on the map's own workers.)
    const idle = this.queue?.length || message.background ? null : this.workers.find((w) => w.busy === 0);
    if (idle) {
      const id = this.nextId++;
      idle.busy++;
      return new Promise((resolve, reject) => {
        this.tasks.set(id, { resolve, reject, worker: idle });
        idle.postMessage({ ...message, id, seed: this.generator.seedText, config: this.config });
      });
    }
    const worker = this.mapWorkers.reduce((best, w) => (!best || w.busy < best.busy ? w : best), null);
    if (!worker) return this.task(message);
    const id = this.nextId++;
    worker.busy++;
    return new Promise((resolve, reject) => {
      this.tasks.set(id, { resolve, reject, worker });
      worker.postMessage({ ...message, id, seed: this.generator.seedText, config: this.config });
    });
  }

  /**
   * While there's no land waiting to be built, has one of the big map's
   * workers lay out the great rivers of the nearest stretch round (x, z)
   * not yet done (out to some 25 km), one at a time: shared with every
   * worker, so neither the map nor the land has to wait for them there.
   */
  planAhead(x, z) {
    if (this.queue.length || this.inFlight.size) return;
    const worker = this.mapWorkers?.find((w) => w.busy === 0);
    if (!worker) return;
    if (this.plannedSeed !== this.generator.seedText) (this.plannedSeed = this.generator.seedText), (this.planned = new Set());
    const ci = Math.floor(x / RIVER_REGION), cj = Math.floor(z / RIVER_REGION);
    let best = null;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const key = `${ci + di},${cj + dj}`, d = di * di + dj * dj;
      if (!this.planned.has(key) && (!best || d < best.d)) best = { key, i: ci + di, j: cj + dj, d };
    }
    if (!best) return;
    this.planned.add(best.key);
    const id = this.nextId++;
    worker.busy++;
    this.tasks.set(id, { resolve: () => {}, reject: () => {}, worker });
    worker.postMessage({ kind: 'plan', x: (best.i + 0.5) * RIVER_REGION, z: (best.j + 0.5) * RIVER_REGION, id, seed: this.generator.seedText, config: this.config });
  }

  /**
   * The rivers round (x, z) laid out ahead of time on every builder sitting
   * idle (the land's and the big map's), each a region at a time, nearest
   * first: while a new world works out where you start, on one thread,
   * that's most of the wait. First the great rivers' courses round about
   * (each region's alone, and the slowest part); once they're all in (and
   * this thread has finished them off), each smaller region's rivers; once
   * those are in, its streams. Each comes back shared with every thread
   * (see #shareRivers), the same as it would have come out here, and this
   * thread's own search goes on past what's already done. Call each frame
   * while it's searching. Returns what's left: 'raws' (the great rivers'
   * courses still being laid out), 'finals' (each being finished), 'finish' (those in: the great rivers to
   * be finished off on this thread, see BigRivers.prepare), 'regions' (the
   * smaller regions still being laid out), 'done', or 'none' (no builders:
   * all of it to do here). `greatOnly`: just the great rivers ('regions' once they're done).
   */
  prepareAround(x, z, greatOnly = false) {
    if (this.workers.length && !this.#recall()) return 'raws'; // (what's kept of this world, first: it may all be there)
    const rivers = this.generator.rivers, big = rivers?.big;
    if (!big?.prepareRaw || !this.workers.length) return 'none';
    // (What this thread's search has worked out, passed on to the builders first: see update, not running yet.)
    const fresh = this.workers.length ? rivers.takeFresh() : null;
    if (fresh) this.#shareRivers({ seed: this.generator.seedText, delta: fresh });
    const idle = [...this.workers, ...(this.mapWorkers ?? [])].filter((w) => w.busy === 0);
    const seed = this.generator.seedText;
    if (this.preparing?.seed !== seed) this.preparing = { seed, asked: new Set(), out: 0 };
    const asked = this.preparing.asked, prep = this.preparing;
    const jobs = [];
    const ring = (ci, cj, reach, what, has) => {
      const out = [];
      for (let dj = -reach; dj <= reach; dj++) for (let di = -reach; di <= reach; di++) {
        const key = `${what}:${ci + di},${cj + dj}`;
        if (!asked.has(key) && !has(ci + di, cj + dj)) out.push({ what, i: ci + di, j: cj + dj, key, d: di * di + dj * dj });
      }
      return out.sort((a, b) => a.d - b.d);
    };
    // (In stages, each only once the one before is all back, and so taken in on every thread:
    // else each builder would work out what the next needs over again for itself.)
    const back = (what) => ![...asked].some((k) => k.startsWith(`${what}:`) && !done(what, ...k.slice(what.length + 1).split(',').map(Number)));
    const done = (what, i, j) => (what === 'raw' ? big.hasRaw(i, j) : what === 'final' ? big.hasFinal(i, j) : rivers.hasRegion(what, i, j));
    const { REGION, RIVER_REACH, STREAM_REACH } = RIVER_LAYOUT;
    // (The jobs of one kind still to ask for, nearest first.)
    const wanted = (what, list, has) => {
      const at = (q) => Math.hypot((q[0] + 0.5) * RIVER_REGION - x, (q[1] + 0.5) * RIVER_REGION - z);
      return list
        .filter(([i, j]) => !asked.has(`${what}:${i},${j}`) && !has(i, j))
        .sort((a, b) => at(a) - at(b))
        .map(([i, j]) => ({ what, i, j, key: `${what}:${i},${j}` }));
    };
    // (Only the great rivers that can reach the land the smaller ones here are traced over: those rise
    // up to RIVER_REACH regions off, and run a couple of kilometres. The great rivers' regions are
    // 12 km across: every one more laid out is a good deal more to wait for.)
    const needs = big.needs(x, z, (RIVER_REACH + 1) * REGION + 2300);
    const ri = Math.floor(x / REGION), rj = Math.floor(z / REGION);
    // 1. The great rivers' courses, and those of the ones they may run into.
    let stage = 'raws';
    jobs.push(...wanted('raw', needs.raws, (i, j) => big.hasRaw(i, j)));
    if (!jobs.length && back('raw')) {
      // 2. Each finished.
      stage = 'finals';
      jobs.push(...wanted('final', needs.finals, (i, j) => big.hasFinal(i, j)));
      if (!jobs.length && back('final')) {
        // (Then put in the index, by one builder, and shared: see BigRivers.prepare.)
        stage = needs.covers.every(([i, j]) => big.hasCover(i, j)) ? 'regions' : 'finish';
        if (stage === 'finish') jobs.push(...wanted('cover', needs.covers, (i, j) => big.hasCover(i, j)));
        if (stage === 'regions' && greatOnly) return stage;
        if (stage === 'regions') {
          // 3. The smaller regions' rivers; 4. then their streams.
          jobs.push(...ring(ri, rj, RIVER_REACH, 'rivers', (i, j) => rivers.hasRegion('rivers', i, j)));
          if (!jobs.length && back('rivers')) jobs.push(...ring(ri, rj, STREAM_REACH, 'streams', (i, j) => rivers.hasRegion('streams', i, j)));
        }
      }
    }
    for (const w of idle) {
      const job = jobs.shift();
      if (!job) break;
      asked.add(job.key);
      const id = this.nextId++;
      w.busy++;
      prep.out++;
      const settle = () => prep.out--;
      this.tasks.set(id, { resolve: settle, reject: settle, worker: w });
      w.postMessage({ kind: 'prepare', what: job.what, i: job.i, j: job.j, id, seed, config: this.config });
    }
    // (What's left: asked of the builders and not back, or not yet asked.)
    if (stage !== 'regions') return stage;
    if (jobs.length || !back('rivers') || !back('streams')) return 'regions';
    return 'done';
  }

  #makeMapWorkers(only = null) {
    if (!this.mapWorkers) {
      this.mapWorkers = [];
      const count = only ?? (typeof Worker !== 'undefined' && typeof window !== 'undefined' ? ((navigator.hardwareConcurrency || 4) >= 8 ? 3 : 2) : 0);
      for (let k = 0; k < count; k++) {
        try {
          const worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' });
          worker.busy = 0;
          worker.onmessage = (event) => {
            const m = event.data;
            if (m.kind === 'rivers') return this.#shareRivers(m, worker);
            const task = this.tasks.get(m.id);
            worker.busy--;
            if (task) this.tasks.delete(m.id), task.resolve(m.result);
          };
          worker.onerror = () => (this.mapWorkers = this.mapWorkers.filter((w) => w !== worker));
          this.mapWorkers.push(worker);
        } catch {
          break;
        }
      }
    }
  }

  #shareRivers(message, from = null, fromCaves = false, kept = false) {
    if (message.seed !== this.generator.seedText) return;
    if (from || fromCaves || kept) this.generator.rivers.share(message.delta);
    // (The coarse grids aren't kept, nor needed by the caves' builders.)
    const { grids, ...rest } = message.delta;
    // (Kept for the next time this world's opened: see riverStore.)
    if (!kept) keepDelta(message.seed, BUILD, rest);
    for (const w of [...this.workers, ...(this.mapWorkers ?? [])]) if (w !== from) w.postMessage({ kind: 'rivers', seed: message.seed, config: this.config, delta: message.delta });
    if (!fromCaves) shareCaveRivers(message.seed, this.config, rest);
  }

  /**
   * What was kept of this world from the last time it was open (its rivers
   * and landmarks: see riverStore), given to every builder before any of
   * them starts; no building till it's in (a moment), so none of them works
   * it all out again. Called for each new world: see #dispatch.
   */
  #recall() {
    const seed = this.generator.seedText;
    if (this.recalled === seed) return true;
    if (this.recalling === seed) return false;
    this.recalling = seed;
    const key = landKey(seed, this.config);
    const done = ([list, land]) => {
      if (this.recalling !== seed || this.generator.seedText !== seed) return;
      this.recalled = seed;
      this.land = { seed, key, list: land }; // (its chunks kept from before: see landStore)
      for (const delta of list) this.#shareRivers({ seed, delta }, null, false, true);
      if (list.length) this.scouted = true; // (nothing to scout: they all have the rivers already)
      this.keepAsked = list.some((d) => d.keep);
    };
    // (Given four seconds, counted in turns of the page: while it's busy starting up, seconds go by in
    // which it can't hear the answer, and what was kept would be given up on for nothing.)
    const soon = (p, or) =>
      Promise.race([
        p,
        new Promise((r) => {
          let turns = 0;
          const tick = () => (++turns > 40 ? r(or) : setTimeout(tick, 100));
          tick();
        }),
      ]).catch(() => or);
    Promise.all([soon(loadDeltas(seed, BUILD), []), soon(keptLand(key), null)]).then(done);
    return false;
  }

  /** The cave builders' own rivers and openings, handed on to the land's builders (see CaveSystem). */
  takeCaveRivers() {
    onCaveRivers((m) => this.#shareRivers(m, null, true));
  }

  rebuildAll() {
    this.scouted = false;
    this.rugged = new Map(); // "cx,cz" -> how rugged its land is (see #rugged)
    if (this.current) (this.#abort(this.current.job), (this.current = null));
    this.#tickFades(true);
    for (const chunk of this.chunks.values()) this.#unload(chunk);
    this.chunks.clear();
    this.near9 = null; // (see groundHeightAt)
    this.queue.length = 0;
    this.centerKey = null;
    this.epoch++;
    this.inFlight.clear();
    this.ready.length = 0;
    this.wanted.clear();
  }

  lodFor(distance) {
    const { lods } = this.config;
    for (let i = 0; i < lods.length; i++) if (distance <= lods[i].maxDistance) return i;
    return lods.length - 1;
  }

  /**
   * Call once per frame.
   * @param position  camera (or player) position
   * @param time      seconds, passed on to layers' update()
   * @param forward   optional camera view direction, to build what's in view first
   */
  update(position, time = 0, forward = null) {
    for (const layer of this.layers) layer.update?.(time, position);
    this.#tickFades();
    // (Rivers worked out here, on the main thread, for the workers too.)
    const fresh = this.workers.length ? this.generator.rivers?.takeFresh() : null;
    if (fresh) this.#shareRivers({ seed: this.generator.seedText, delta: fresh });
    const { chunkSize } = this.config;
    const ccx = Math.floor(position.x / chunkSize);
    const ccz = Math.floor(position.z / chunkSize);
    // Where you'll be in a few seconds, going the way you're going: the
    // land there is made ready ahead of you, a chunk or two at a time as
    // you go, rather than all at once as you come into it.
    const now = performance.now();
    if (this.lastPos) {
      const dt = Math.max(1e-3, (now - this.lastPos.t) / 1000);
      const k = Math.min(1, dt * 2); // (smoothed over half a second or so)
      this.velocity.x += ((position.x - this.lastPos.x) / dt - this.velocity.x) * k;
      this.velocity.z += ((position.z - this.lastPos.z) / dt - this.velocity.z) * k;
    }
    this.lastPos = { x: position.x, z: position.z, t: now };
    let ahead = LOOKAHEAD;
    const reach = Math.hypot(this.velocity.x, this.velocity.z) * ahead;
    if (reach > chunkSize * 2.5) ahead *= (chunkSize * 2.5) / reach; // (flying fast: no further than a few chunks on)
    const pcx = Math.floor((position.x + this.velocity.x * ahead) / chunkSize);
    const pcz = Math.floor((position.z + this.velocity.z * ahead) / chunkSize);
    const key = `${ccx},${ccz}|${pcx},${pcz}|${this.underground ? 1 : 0}`;
    if (key !== this.centerKey) {
      this.centerKey = key;
      this.centre = [ccx, ccz];
      this.#refreshWanted(ccx, ccz, pcx, pcz);
      for (const chunk of this.chunks.values()) this.#applyVisibility(chunk);
    }
    if (this.queue.length && forward) this.#prioritise(position, forward);
    this.#processQueue();
    this.#rebuildTiles(); // (after this frame's chunks are in, so none is ever missing)
  }

  /** Re-order pending chunks: near first, and chunks behind you count double. */
  #prioritise(position, forward) {
    const { chunkSize } = this.config;
    const flen = Math.hypot(forward.x, forward.z) || 1;
    const fx = forward.x / flen;
    const fz = forward.z / flen;
    for (const job of this.queue) {
      const dx = (job.cx + 0.5) * chunkSize - position.x;
      const dz = (job.cz + 0.5) * chunkSize - position.z;
      const d = Math.hypot(dx, dz);
      const facing = d > 0 ? (dx * fx + dz * fz) / d : 1; // 1 ahead, -1 behind
      job.priority = d * (1.5 - 0.5 * facing);
    }
    // Most urgent last, since the queue is consumed with pop().
    this.queue.sort((a, b) => b.priority - a.priority);
  }

  #refreshWanted(ccx, ccz, pcx = ccx, pcz = ccz) {
    let { viewDistance } = this.config;
    const wanted = this.wanted;
    wanted.clear();
    this.queue.length = 0;
    // Underground the surface can't be seen: nothing more of it is loaded
    // or sharpened, but the chunks round you (whose caves you're in: out
    // to the caves' ring) still are, and what's loaded already stays as it
    // is, for when you come up. (The world goes on: only the drawing waits.)
    if (this.underground) {
      viewDistance = this.config.lods[this.config.caveMaxLod].maxDistance;
      (pcx = ccx), (pcz = ccz);
      for (const [key, chunk] of this.chunks) wanted.set(key, chunk.lod);
    }

    // (Round where you are, and round where you're going: each chunk at the
    // detail the nearer of the two wants.)
    const x0 = Math.min(ccx, pcx) - viewDistance, x1 = Math.max(ccx, pcx) + viewDistance;
    const z0 = Math.min(ccz, pcz) - viewDistance, z1 = Math.max(ccz, pcz) + viewDistance;
    for (let cz = z0; cz <= z1; cz++) {
      for (let cx = x0; cx <= x1; cx++) {
        const dx = cx - ccx, dz = cz - ccz, px = cx - pcx, pz = cz - pcz;
        const distance = Math.sqrt(dx * dx + dz * dz);
        if (this.underground ? Math.max(Math.abs(dx), Math.abs(dz)) > viewDistance : distance > viewDistance + 0.5 && Math.sqrt(px * px + pz * pz) > viewDistance + 0.5) continue;
        const key = `${cx},${cz}`;
        const lod = Math.min(this.lodFor(Math.max(Math.abs(dx), Math.abs(dz))), this.lodFor(Math.max(Math.abs(px), Math.abs(pz))));
        wanted.set(key, lod);
        const resolution = this.#resolutionFor(key, lod);

        const existing = this.chunks.get(key);
        const pending = this.inFlight.get(key);
        if ((!existing || existing.lod !== lod || existing.resolution !== resolution) && !(pending && pending.lod === lod && pending.resolution === resolution)) {
          this.queue.push({ key, cx, cz, lod, resolution, distance });
        }
      }
    }

    // Drop chunks that fell out of range.
    for (const [key, chunk] of this.chunks) {
      if (!wanted.has(key)) {
        this.#unload(chunk);
        this.chunks.delete(key);
        this.near9 = null;
      }
    }

    // Nearest first; pop() takes from the end.
    this.queue.sort((a, b) => b.distance - a.distance);
  }

  #processQueue() {
    // (With a pile of finished chunks waiting, starting a world or flying
    // fast, more of the frame goes to putting them in; walking, the usual
    // small slice, so it stays smooth.)
    // (And when the frames are coming slow, less: the land fills in a
    // little later, rather than the game stuttering while it does.)
    const start = performance.now(), gap = start - (this.lastProcess ?? start);
    this.lastProcess = start;
    this.slow = gap > 19 ? Math.min(1, (this.slow ?? 0) + 0.2) : Math.max(0, (this.slow ?? 0) - 0.05);
    const backlog = this.ready.length > 6;
    let budget = this.config.chunkBuildBudgetMs * (backlog ? 2.5 - 1.5 * this.slow : 1 - 0.5 * this.slow);
    // (And whatever's spare of the frame besides, when there's land waiting:
    // the time the rest of the last frame's work left before the next is
    // due (see main's tick). Never more than that, so it fills in as fast as
    // it can without a frame running long.)
    if (this.ready.length || this.queue.length) budget = Math.max(budget, Math.min(12, this.spare ?? 0));
    // (A world starting, behind the loading screen: nothing moving, so most
    // of each frame, whatever it cost the last; and the land nearest you,
    // the land you're waiting on, put together first.)
    const rush = this.budgetScale > 1;
    const deadline = rush ? start + 90 : start + budget;
    if (rush && this.ready.length > 1) this.ready.sort((a, b) => a.distance - b.distance);
    this.#dispatch();
    // Put together what's ready (at least one, so progress is guaranteed).
    let steps = 0;
    while (steps === 0 || performance.now() < deadline) {
      if (!this.current) {
        let job = this.ready.shift();
        if (!job) {
          // Without workers, build one right here.
          const k = this.#nextLocal();
          if (k < 0) return;
          job = this.queue.splice(k, 1)[0];
        }
        if (this.#stale(job)) continue;
        this.current = { job, steps: this.#steps(job) };
      }
      // (One part way through: carried on with, unless it's gone out of range meanwhile.)
      const { job } = this.current;
      if (!this.wanted.has(job.key)) {
        this.#abort(job);
        this.current = null;
        continue;
      }
      const t = performance.now();
      const { done } = this.current.steps.next();
      this.stats.ms += performance.now() - t;
      steps++;
      if (done) {
        this.current = null;
        this.stats.builds++;
      }
    }
    this.spent = performance.now() - start;
  }

  // A chunk part way put together, no longer wanted: what was made for it thrown away.
  #abort(job) {
    const p = job.partial;
    if (!p) return;
    job.partial = null;
    if (!p.sameMesh) p.chunk.mesh.geometry.dispose();
    for (const { layer, object } of p.chunk.layerObjects) if (!p.kept.has(object)) layer.dispose?.(object);
  }

  /**
   * Hands the most urgent jobs to the workers (a few each, so none sits
   * idle between jobs). Even a chunk keeping its mesh at a new level of
   * detail goes to one, for the trees, rocks and so on it now needs.
   * Called every frame and whenever a worker finishes one.
   */
  #dispatch() {
    if (this.workers.length && !this.#recall()) return;
    const gated = this.#gating();
    // (What this thread's worked out of the rivers, passed on before any land's handed out.)
    if (gated) {
      const fresh = this.generator.rivers.takeFresh();
      if (fresh) this.#shareRivers({ seed: this.generator.seedText, delta: fresh });
    }
    // (Land whose rivers aren't laid out yet waits: they're asked of the
    // idle builders a region each, all at once (see #riversAhead), not
    // worked out by every builder that's given land there, each for itself.)
    let i = this.queue.length - 1, waiting = false, passed = 0;
    while (this.workers.length && i >= 0 && passed < 80) {
      // (A new world: one job at first, to one worker, which works out the
      // rivers round about; the rest start once they have its rivers to
      // build on, instead of all working out the same ones at once. See #shareRivers.)
      if (!gated && !this.scouted && this.inFlight.size) break;
      // (Kept from before, it only has to be read back: nothing to wait for, and a builder can have several in hand.)
      const kept = this.#keptReady(this.queue[i]);
      if (kept) {
        const worker = this.#idleWorker(6);
        if (!worker) break;
        this.#send(worker, this.queue.splice(i, 1)[0]);
        i--;
        continue;
      }
      if (gated && !this.#riversReady(this.queue[i])) {
        if (!waiting) (waiting = true), (this.gate.first = this.gate.lacks);
        i--;
        passed++;
        continue;
      }
      // (Nor before what else it needs is found: see #lacks.)
      if (gated && this.#lacks(this.queue[i])) {
        i--;
        passed++;
        continue;
      }
      // (Far-off land only to a builder with at most one job in hand: so the
      // land round you, its grass and all, never waits behind a queue of
      // far-off land when you're moving fast. Near land, up to three ahead.)
      const worker = this.#idleWorker(this.queue[i].lod <= 1 ? 3 : 2);
      if (!worker) break;
      this.#send(worker, this.queue.splice(this.#nearestTo(worker, i), 1)[0]);
      i--;
    }
    if (waiting) this.#riversAhead(...this.gate.first);
  }

  /**
   * Of the most urgent jobs from `i` on that are ready to go, the one nearest the land the builder
   * worked on last: it still has the lie of the country there in mind, and working that out again is
   * most of the time a chunk takes. (Moving about, only among the very next few, so what's right ahead
   * of you is never kept waiting; starting a world, among more.)
   */
  #nearestTo(worker, i) {
    const last = worker.last;
    if (!last) return i;
    let best = i, bestD = Infinity;
    for (let k = i, n = this.budgetScale > 1 ? 40 : this.queue[i].lod <= 1 ? 4 : 24; k >= 0 && n > 0; k--, n--) {
      const job = this.queue[k], d = (job.cx - last.cx) ** 2 + (job.cz - last.cz) ** 2;
      if (d < bestD && (job.found || k === i)) (bestD = d), (best = k);
    }
    return best;
  }

  /**
   * Whether a chunk still waits on something the builders have to find first: the falls near it, and
   * (cut into the ground, so only close to you) the openings into the caves. Each is asked of an idle
   * builder once, and what it finds shared with them all (as the rivers are), instead of every builder
   * given land near by searching it all out for itself at the same time.
   */
  #lacks(job) {
    if (job.found) return false;
    const C = this.config.chunkSize, x0 = job.cx * C, z0 = job.cz * C, x1 = x0 + C, z1 = z0 + C;
    if (this.finding?.seed !== this.generator.seedText) this.finding = { seed: this.generator.seedText, asked: new Set(), done: new Set() };
    const { asked, done } = this.finding;
    let lacks = false;
    const need = (what, i, j) => {
      const key = `${what}${i},${j}`;
      if (done.has(key)) return;
      lacks = true;
      if (asked.has(key)) return;
      if (this.#find(what, i, j, () => done.add(key))) asked.add(key);
    };
    const G = FALLS_GROUP, r = FALLS_REACH;
    if (this.generator.landmarks?.findFalls) for (let j = Math.floor((z0 - r) / G); j <= Math.floor((z1 + r) / G); j++) for (let i = Math.floor((x0 - r) / G); i <= Math.floor((x1 + r) / G); i++) need('f', i, j);
    const field = this.generator.caves?.field;
    if (!lacks && field?.lazy && (job.resolution ?? 0) >= this.config.detailResolution) for (const [what, i, j] of field.openingsWanted(x0 - 16, z0 - 16, x1 + 16, z1 + 16)) need(what, i, j);
    if (!lacks) job.found = true;
    return lacks;
  }

  // One thing found by an idle builder (see chunkWorker's 'find'), and shared. Whether there was one to ask.
  #find(what, i, j, done = () => {}) {
    const worker = this.#idleWorker(2);
    if (!worker) return false;
    const id = this.nextId++;
    worker.busy++;
    this.tasks.set(id, { resolve: done, reject: done, worker });
    worker.postMessage({ kind: 'find', what, i, j, id, seed: this.generator.seedText, config: this.config });
    return true;
  }

  /**
   * The land round `position` made ready by the builders, but none of it put together yet: for the
   * world you're most likely to go into, while the start menu's up and there's nothing else to do.
   * Call each frame; the first update then finds it all waiting.
   */
  getReady(position) {
    const { chunkSize } = this.config, ccx = Math.floor(position.x / chunkSize), ccz = Math.floor(position.z / chunkSize);
    const key = `${ccx},${ccz}|${ccx},${ccz}|0`;
    if (key !== this.centerKey) (this.centerKey = key), (this.centre = [ccx, ccz]), this.#refreshWanted(ccx, ccz);
    this.#dispatch();
  }

  // Whether land waits for its rivers (see #dispatch): with builders that can
  // lay them out a region at a time, till they've gone quiet a long while.
  #gating() {
    const g = this.gate;
    if (!this.workers.length || !this.generator.rivers?.big?.prepareRaw || !this.generator.rivers.hasRegion) return false;
    if (g?.seed !== this.generator.seedText) this.gate = { seed: this.generator.seedText, ready: new Set(), off: false, since: performance.now(), last: '' };
    return !this.gate.off;
  }

  // Whether the rivers a chunk's land needs are all known here (so every
  // builder has them too): those of each region it reaches into.
  #riversReady(job) {
    const { REGION, RIVER_REACH, STREAM_REACH } = RIVER_LAYOUT, rivers = this.generator.rivers, ready = this.gate.ready;
    const C = this.config.chunkSize, m = 24, big = rivers.big;
    // (The great rivers' index, first: for each of their regions it reaches into.)
    for (const [x, z] of [[job.cx * C - m, job.cz * C - m], [(job.cx + 1) * C + m, job.cz * C - m], [job.cx * C - m, (job.cz + 1) * C + m], [(job.cx + 1) * C + m, (job.cz + 1) * C + m]]) {
      const bi = Math.floor(x / RIVER_REGION), bj = Math.floor(z / RIVER_REGION);
      if (!big.covered.has((bi + 32768) * 65536 + (bj + 32768))) return (this.gate.lacks = [x, z]), false;
    }
    const r0 = Math.floor((job.cx * C - m) / REGION), r1 = Math.floor(((job.cx + 1) * C + m) / REGION);
    const q0 = Math.floor((job.cz * C - m) / REGION), q1 = Math.floor(((job.cz + 1) * C + m) / REGION);
    for (let rj = q0; rj <= q1; rj++) {
      for (let ri = r0; ri <= r1; ri++) {
        const key = ri * 100003 + rj;
        if (ready.has(key)) continue;
        if (!rivers.coveredAt((ri + 0.5) * REGION, (rj + 0.5) * REGION)) {
          const lacks = () => ((this.gate.lacks = [(ri + 0.5) * REGION, (rj + 0.5) * REGION]), false);
          for (let dj = -RIVER_REACH; dj <= RIVER_REACH; dj++) for (let di = -RIVER_REACH; di <= RIVER_REACH; di++) if (!rivers.hasRegion('rivers', ri + di, rj + dj)) return lacks();
          for (let dj = -STREAM_REACH; dj <= STREAM_REACH; dj++) for (let di = -STREAM_REACH; di <= STREAM_REACH; di++) if (!rivers.hasRegion('streams', ri + di, rj + dj)) return lacks();
        }
        ready.add(key);
      }
    }
    return true;
  }

  // The rivers round a region land's waiting on, asked of the idle
  // builders (see prepareAround); the great rivers' index finished off
  // here once their courses are in (quick, then). If nothing comes of it
  // for a long while, land no longer waits.
  #riversAhead(x, z) {
    const g = this.gate;
    const state = this.prepareAround(x, z);
    if (state === 'none') return void (g.off = true);
    const now = `${state} ${this.preparing?.asked.size} ${this.preparing?.out}`;
    if (now !== g.last) (g.last = now), (g.since = performance.now());
    else if (performance.now() - g.since > 30000) g.off = true;
  }

  /** The most urgent queued job to build here (without workers), or -1. */
  #nextLocal() {
    return this.workers.length ? -1 : this.queue.length - 1;
  }

  // Whether a chunk's kept from before (see landStore), and the openings into the caves round it known
  // here too (they're kept with the rivers: all but always, then), so that it's ready to be read back.
  #keptReady(job) {
    const land = this.land;
    if (!land?.list || land.seed !== this.generator.seedText || !land.list.has(this.#landKey(job))) return false;
    const field = this.generator.caves?.field, C = this.config.chunkSize;
    if (!field?.lazy || job.resolution < this.config.detailResolution) return true;
    return !field.openingsWanted(job.cx * C - 16, job.cz * C - 16, (job.cx + 1) * C + 16, (job.cz + 1) * C + 16).length;
  }

  // (What a chunk's kept under, with its world's (see landStore.landKey): which one, how fine, and what's on it at its level of detail.)
  #landKey({ cx, cz, resolution, lod }) {
    return `${cx},${cz},${resolution},${lod}`;
  }

  #idleWorker(most = 3) {
    let best = null;
    for (const w of this.workers) if (w.busy < most && (!best || w.busy < best.busy)) best = w;
    return best;
  }

  #send(worker, job) {
    const { config } = this;
    // (Kept from another time, it's read back; if not, kept once it's made. See landStore.)
    const land = this.land?.seed === this.generator.seedText ? this.land : null, kept = land?.list && this.#landKey(job);
    job.id = this.nextId++;
    job.epoch = this.epoch;
    job.worker = worker;
    job.resolution ??= config.lods[job.lod].resolution;
    worker.busy++;
    worker.last = job;
    this.inFlight.set(job.key, job);
    // (Where the Royal Keep stands, asked for in every chunk: found by a builder, not here. Once the first land's under way.)
    this.keepAsked ||= this.#find('k', 0, 0);
    worker.postMessage({
      id: job.id,
      seed: this.generator.seedText,
      config,
      cx: job.cx,
      cz: job.cz,
      resolution: job.resolution,
      kept: kept && land.list.has(kept) ? land.key + kept : undefined,
      keep: kept ? land.key + kept : undefined,
      wantRocks: job.lod <= Math.max(config.rockMaxLod, config.treeMaxLod),
      wantTrees: job.lod <= config.treeMaxLod,
      wantGrass: job.lod <= config.grassMaxLod,
      wantFarGrass: job.lod <= (config.farGrassMaxLod ?? -1),
      wantFarTrees: job.lod > config.treeMaxLod && job.lod <= (config.farTreeMaxLod ?? -1),
      wantRivers: true,
      wantReeds: job.lod <= 1,
      wantUnderstory: job.lod === 0,
    });
  }

  /**
   * Hands some other job to the least busy worker (see chunkWorker: e.g.
   * { kind: 'minimap', ... }): a Promise of its result. Rejects if there
   * are no workers.
   */
  task(message) {
    // (While the first worker's working out a new world's rivers, to it: another would only work them out again.)
    const scout = !this.scouted && [...this.inFlight.values()][0]?.worker;
    const worker = scout || this.workers.reduce((best, w) => (!best || w.busy < best.busy ? w : best), null);
    if (!worker) return Promise.reject(new Error('no workers'));
    const id = this.nextId++;
    worker.busy++;
    return new Promise((resolve, reject) => {
      this.tasks.set(id, { resolve, reject, worker });
      worker.postMessage({ ...message, id, seed: this.generator.seedText, config: this.config });
    });
  }

  #received(worker, message) {
    if (message.kind === 'rivers') return this.#shareRivers(message, worker);
    const task = this.tasks.get(message.id);
    if (task) {
      worker.busy--;
      this.tasks.delete(message.id);
      task.resolve(message.result);
      this.#dispatch();
      return;
    }
    worker.busy--;
    for (const [key, job] of this.inFlight) {
      if (job.id !== message.id) continue;
      this.inFlight.delete(key);
      if (job.epoch === this.epoch) {
        job.prepared = message;
        if (this.land?.list && this.land.seed === this.generator.seedText) this.land.list.add(this.#landKey(job));
        this.ready.push(job);
        this.scouted = true;
      }
      break;
    }
    this.#dispatch();
  }

  /**
   * Whether a job is no longer needed: its chunk is out of range, or
   * already built at the level it's wanted at. (A chunk now wanted at
   * another level still takes a worker's mesh if that level uses the same
   * resolution; a job here just builds whatever level is wanted.)
   */
  #stale(job) {
    const lod = this.wanted.get(job.key);
    if (lod === undefined) return true;
    const resolution = this.#resolutionFor(job.key, lod), built = this.chunks.get(job.key);
    if (built?.lod === lod && built.resolution === resolution) return true;
    if (lod === job.lod && resolution === job.resolution) return false;
    if (job.prepared && resolution !== job.resolution) return true;
    job.lod = lod;
    job.resolution = resolution;
    return false;
  }

  /**
   * The ground's detail for a chunk at level `lod`: the level's own, or,
   * where the land's rugged (mountains, mesas' walls, sea cliffs, the
   * badlands: what's seen from far off), finer, up to the level used out
   * to 640 m. (Only the ground: what stands on it goes by `lod`.) See #rugged.
   */
  #resolutionFor(key, lod) {
    const base = this.config.lods[lod].resolution;
    const level = this.noRugged ? 0 : this.rugged.get(key);
    // (Plain land, open sea or deep woods, off away from you: coarser, for
    // nothing shows the difference there; full detail again as you come near.)
    if (level === -2) return lod <= 1 ? base : Math.max(2, base / 4); // (the sea bed out in open water: a quarter the detail off away from you; full round you, where you swim down to it)
    if (level < 0 && lod >= 1) return Math.max(4, base / 2);
    if (!level || level < 0) return base;
    // (The steepest, spikiest land, seen from far off: as fine as the land
    // round you out to a kilometre and a half, so its peaks aren't cut down
    // and blunted at a distance; broken land finer too.)
    const L = this.config.lods, finest = level === 2 && lod <= 4 ? L[Math.min(1, L.length - 1)].resolution : L[Math.min(2, L.length - 1)].resolution;
    return Math.max(base, Math.min(finest, base * (level === 2 ? 8 : 4)));
  }

  /**
   * Whether a chunk's ground can be drawn coarser when it's off away from
   * you: -2 open sea well under the water (nothing of the bed shows), -1
   * flat plain land or ground deep under thick woods; 0 not. Never where a
   * creek or river runs, nor along a shore (their banks need the detail).
   */
  #simple(heights, cx, cz) {
    const { gridY, size: n } = heights, C = this.config.chunkSize, sea = this.config.seaLevel;
    let lo = Infinity, hi = -Infinity;
    for (let a = 0; a < n * n; a += 3) {
      const y = gridY[a];
      if (y < lo) lo = y;
      if (y > hi) hi = y;
    }
    if (hi < sea - 4) return -2;
    if (lo < sea + 1.5) return 0; // (a shore)
    const g = this.generator, x0 = cx * C, z0 = cz * C;
    if (g.rivers?.inBox(x0 - 8, z0 - 8, x0 + C + 8, z0 + C + 8)?.length) return 0;
    if (hi - lo < 7) return -1; // (flat)
    let wood = 0;
    for (const [u, v] of [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) wood += g.getForestDensity(x0 + u * C, z0 + v * C) / 5;
    return wood > 0.72 && hi - lo < 40 ? -1 : 0; // (the ground hardly seen under the trees)
  }

  /**
   * How rugged a chunk's land is, from its ground as built: 2 steep and
   * high (mountainsides, cliffs), 1 broken (badlands, crags), 0 plain or
   * rolling. Its slopes are looked at some 32 m apart, whatever its
   * detail, so it comes out the same however it was built.
   */
  #rugged(heights, resolution, cx = null, cz = null) {
    const { gridX, gridY, gridZ, size: n } = heights;
    const simple = cx === null ? 0 : this.#simple(heights, cx, cz);
    if (simple) return simple;
    const cell = this.config.chunkSize / resolution, k = Math.max(1, Math.round(32 / cell));
    let lo = Infinity, hi = -Infinity, steep = 0;
    for (let j = 0; j < n; j += k) {
      for (let i = 0; i < n; i += k) {
        const a = j * n + i, y = gridY[a];
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        for (const b of [i + k < n ? a + k : -1, j + k < n ? a + k * n : -1]) {
          if (b < 0) continue;
          const run = Math.hypot(gridX[b] - gridX[a], gridZ[b] - gridZ[a]) || 1;
          steep = Math.max(steep, Math.abs(gridY[b] - y) / run);
        }
      }
    }
    const range = hi - lo;
    // (Tuned over the world: badlands, mesas, cliffs and the high mountains, not
    // rolling hills; some one chunk in seven, and one in fourteen of ordinary country.)
    return range > 70 || (steep > 0.8 && range > 45) ? 2 : steep > 0.55 && range > 25 ? 1 : 0;
  }

  /**
   * Puts a chunk together, a step at a time (its ground, then each layer:
   * trees, grass, rocks...), so a chunk with a lot on it is spread over a
   * few frames instead of making one of them long. Its old self (at
   * another level of detail) stays till it's all there (see #processQueue).
   */
  *#steps(job) {
    const { key, cx, cz, lod, prepared = null } = job;
    const { chunkSize, lods } = this.config;
    const resolution = job.resolution ?? lods[lod].resolution;
    // A chunk changing detail level keeps whatever wouldn't change: its
    // terrain if the resolution is the same, and any layer whose output
    // depends on nothing that changed (see layer.reuseKey).
    const previous = this.chunks.get(key);
    // (Its ground has the trees' shade in its colours where they're too far off to cast any: see canopyShade.)
    const shaded = lod > this.config.treeMaxLod && lod <= (this.config.farTreeMaxLod ?? -1);
    const sameMesh = previous && previous.resolution === resolution && previous.shaded === shaded;
    const t0 = performance.now();
    const { geometry, triangles, heights, groundHeightAt, surface } = sameMesh
      ? previous.terrain
      : prepared
        ? chunkFromData(this.generator, this.config, cx, cz, resolution, prepared.data)
        : buildChunkGeometry(this.generator, this.config, cx, cz, resolution);
    this.stats.terrainMs += performance.now() - t0;
    // What a worker worked out for the layers (rock candidates...).
    if (prepared) for (const layer of this.layers) layer.accept?.(prepared, this.generator);

    const group = new Group();
    group.name = `chunk ${key}`;
    group.position.set(cx * chunkSize, 0, cz * chunkSize);

    const mesh = new Mesh(geometry, this.material);
    mesh.name = 'ground';
    mesh.castShadow = true; // hills shade the valleys behind them
    mesh.userData.solid = true; // things (torches) can be placed on it
    mesh.receiveShadow = true;
    group.add(mesh);

    const merged = lod >= (this.config.groundMergeLod ?? Infinity);
    if (merged) mesh.castShadow = mesh.receiveShadow = false;
    const chunk = {
      key, cx, cz, lod, resolution, shaded, group, mesh, triangles, groundHeightAt, merged,
      terrain: { geometry, triangles, heights, groundHeightAt, surface },
      surface,
      layerObjects: [],
      reuseKeys: new Map(), // layer -> its reuse key for this build
    };
    const kept = new Set(); // objects handed over from `previous`
    job.partial = { chunk, kept, sameMesh }; // (to be thrown away, if it's no longer wanted part way: see #abort)
    yield;

    for (const layer of this.layers) {
      const context = { chunk, cx, cz, lod, resolution, heights, groundHeightAt, generator: this.generator, config: this.config, prepared };
      const reuseKey = layer.reuseKey?.(context) ?? null;
      let object;
      if (reuseKey !== null && previous && previous.reuseKeys.get(layer) === reuseKey) {
        object = previous.layerObjects.find((o) => o.layer === layer)?.object ?? null;
        if (object) kept.add(object);
      } else {
        const t = performance.now();
        object = layer.build(context);
        this.stats.layers[layer.name] = (this.stats.layers[layer.name] || 0) + performance.now() - t;
      }
      chunk.reuseKeys.set(layer, reuseKey);
      if (object) {
        group.add(object);
        chunk.layerObjects.push({ layer, object });
        // (The little things on it, whose shadows are only cast close by: see cull.)
        object.traverse((m) => m.userData?.smallShadow && ((m.userData.baseCast ??= m.castShadow), (chunk.smallCasters ??= []).push(m)));
        chunk.smallOn = undefined;
        this.cullDirty = true;
      }
      // (A pause after each layer that took real work.)
      if (object && !kept.has(object)) yield;
    }
    job.partial = null;

    // What on it casts the sun's shadow (its trees, rocks, logs...; not its ground, nor the caves):
    // left out of the shadow maps while no shadow of theirs could fall anywhere in view (see shadowCull).
    chunk.casters = [];
    for (const { layer, object } of chunk.layerObjects) {
      if (layer.name === 'caves') continue;
      object.traverse((o) => {
        if (!o.isMesh) return;
        o.userData.baseCast ??= o.castShadow;
        if (o.userData.baseCast) chunk.casters.push(o);
      });
    }
    chunk.inView = undefined;

    // What in it can receive shadows, and the box it all lies in (see setShadowVolume).
    chunk.shadowMeshes = [];
    group.traverse((o) => {
      if (!o.isMesh) return;
      o.userData.shadowReceive ??= o.receiveShadow;
      if (o.userData.shadowReceive) chunk.shadowMeshes.push(o);
    });
    geometry.boundingBox ?? geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    chunk.box = new Box3().set(b.min, b.max).translate(group.position);
    chunk.box.min.y -= 8; // (skirts, and anything sunk in the ground)
    chunk.box.max.y += 45; // trees, rocks and needles standing on it
    // (The very top of anything on it, for hiding it behind the hills: the
    // tallest trees, redwoods and the jungle's giants, stand some 65 m.)
    chunk.top = b.max.y + (this.#tall(cx, cz) ? 70 : 30);
    // (The far trees, drawn a little taller the further off they are, know just how high they reach.)
    for (const { object } of chunk.layerObjects) if (object.userData?.top > chunk.top) chunk.top = object.userData.top;
    this.cullDirty = true;
    chunk.shadowed = null;
    this.#applyShadow(chunk);

    // Replace an older LOD of the same chunk only once the new one is ready,
    // so there is never a hole.
    // (Melting from one to the other over half a second, not popping: see
    // chunkFade. Far off, where the ground's merged into tiles, the far
    // trees fade themselves.)
    if (previous && !merged && !previous.merged && this.fadeChanges !== false) this.#crossFade(previous, chunk, sameMesh, kept);
    else if (previous) this.#unload(previous, sameMesh ? geometry : null, kept);

    this.chunks.set(key, chunk);
    this.near9 = null;
    if (merged) this.#tileOf(chunk, true);
    // (Rugged land, seen for the first time: wanted in finer detail, now and from now on.)
    if (!this.rugged.has(key)) {
      this.rugged.set(key, this.#rugged(heights, resolution, cx, cz));
      const finer = this.#resolutionFor(key, lod);
      if (finer !== resolution && this.wanted.get(key) === lod) this.queue.push({ key, cx, cz, lod, resolution: finer, distance: Math.hypot(cx - (this.centre?.[0] ?? cx), cz - (this.centre?.[1] ?? cz)) });
    }
    this.#applyVisibility(chunk);
    // (Nothing in a chunk moves once it's built, the caves' life aside: where each piece of it
    // stands worked out once, now, not again every frame for every one of thousands of them.)
    const fix = (o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    };
    fix(group);
    fix(mesh);
    for (const { layer, object } of chunk.layerObjects) if (layer.name !== 'caves' && !kept.has(object)) object.traverse(fix);
    this.root.add(group);
    this.triangleCount += triangles;
  }

  /**
   * Tells the chunks where the shadow map reaches (a Frustum: the
   * shadow-casting light's view volume), or null for everywhere. Chunks
   * wholly outside it can't be in shadow (the shadow map would find them
   * lit anyway), so they skip sampling it: the picture is exactly the same
   * but the GPU is spared most of the land in view. Call now and then as
   * the light and the player move.
   */
  setShadowVolume(frustum) {
    this.shadowVolume = frustum;
    for (const chunk of this.chunks.values()) this.#applyShadow(chunk);
  }

  #applyShadow(chunk) {
    const on = !this.shadowVolume || this.shadowVolume.intersectsBox(chunk.box);
    if (chunk.shadowed === on) return;
    chunk.shadowed = on;
    for (const mesh of chunk.shadowMeshes) mesh.receiveShadow = on;
  }

  /**
   * Leaves out of the shadow maps whatever on a chunk can't throw a shadow anywhere you can see:
   * the chunk's box, swept along the light's way as far as its shadows could reach (down to well
   * below its lowest ground), wholly outside the view (widened by `margin` radians all round, for
   * the maps drawn only every other or fourth frame: see main, which redraws them sooner as you
   * turn). Nothing you see changes; the shadow maps are spared the trees behind you and off to the
   * sides. Never within 40 m of you (a torch's shadows). `toLight`: unit vector towards the sun or moon;
   * `back`: how far you can come on before the maps are drawn again (see main).
   */
  shadowCull(camera, toLight, margin = 0.26, back = 12) {
    const cam = (this.cullCam ??= new PerspectiveCamera());
    const vHalf = (camera.fov * Math.PI) / 360, hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    const v2 = Math.min(1.5, vHalf + margin), h2 = Math.min(1.5, hHalf + margin);
    cam.fov = (v2 * 360) / Math.PI;
    cam.aspect = Math.tan(h2) / Math.tan(v2);
    cam.near = 0.1;
    cam.far = camera.far;
    cam.position.copy(camera.getWorldPosition(cam.position));
    camera.getWorldQuaternion(cam.quaternion);
    // (Looked at from `back` metres behind you: so it takes in all you'll see as you come that far on.)
    const ex = cam.position.x, ez = cam.position.z;
    cam.updateMatrixWorld(true);
    cam.position.addScaledVector(cam.getWorldDirection((this.cullLook ??= cam.position.clone())), -back);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    const frustum = (this.cullFrustum ??= new Frustum());
    frustum.setFromProjectionMatrix((this.cullMatrix ??= new Matrix4()).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const swept = (this.sweptBox ??= new Box3()), moved = (this.movedBox ??= new Box3());
    const dy = Math.max(toLight.y, 0.05), C = this.config.chunkSize;
    for (const chunk of this.chunks.values()) {
      if (!chunk.casters?.length) continue;
      const b = chunk.box, top = Math.max(b.max.y, chunk.top ?? -Infinity);
      // (Its shadows fall from its top down to well under its lowest ground: that far along the light.)
      const drop = top - (b.min.y - 80);
      let ox = (-toLight.x * drop) / dy, oz = (-toLight.z * drop) / dy;
      const reach = Math.hypot(ox, oz);
      if (reach > 700) (ox *= 700 / reach), (oz *= 700 / reach);
      swept.min.set(b.min.x, b.min.y, b.min.z);
      swept.max.set(b.max.x, top, b.max.z);
      moved.copy(swept).translate({ x: ox, y: -drop, z: oz });
      swept.union(moved);
      const x0 = chunk.cx * C, z0 = chunk.cz * C, dx = Math.max(x0 - ex, 0, ex - x0 - C), dz = Math.max(z0 - ez, 0, ez - z0 - C);
      const inView = dx * dx + dz * dz < 40 * 40 || frustum.intersectsBox(swept);
      if (chunk.inView === inView) continue;
      chunk.inView = inView;
      for (const m of chunk.casters) m.castShadow = inView && m.userData.baseCast && (!m.userData.smallShadow || chunk.smallOn !== false);
    }
  }

  // Whether the tallest trees (redwoods, the jungle's giants) may stand on a chunk. (Remembered.)
  #tall(cx, cz) {
    const key = `${cx},${cz}`, cache = (this.tallCache ??= new Map());
    if (!cache.has(key)) {
      const C = this.config.chunkSize;
      let tall = false;
      for (const [u, v] of [[0.5, 0.5], [0, 0], [1, 0], [0, 1], [1, 1]]) {
        const w = this.generator.getBiomeWeights((cx + u) * C, (cz + v) * C, {});
        if (w.redwood + w.jungle + w.mangrove + (w.rainforest ?? 0) > 0.001) tall = true;
      }
      if (cache.size > 20000) cache.clear();
      cache.set(key, tall);
    }
    return cache.get(key);
  }

  /**
   * Hides the chunks the land between hides from `eye` (behind a ridge, a
   * hill, a mountain): they cost nothing to draw. Worked out on the CPU,
   * from the land as drawn, afresh whenever you move or new land comes in,
   * so it never lags behind (nothing pops in a moment late), and only ever
   * hides what's certainly out of sight:
   *  - every patch of land (see ChunkMesher's occluder) is solid only up to
   *    the lowest point of it, and blocks the view only along the ways that
   *    wholly cross it; nearer patches first, each raising the skyline
   *    round you, as the slope up to it from your eye;
   *  - a chunk's hidden when the top of anything on it (its tallest trees)
   *    is below the skyline along every way it spans, from nearer land only;
   *  - never within 250 m (it'd cast shadows you can see), nor underground.
   */
  cull(eye) {
    const moved = !this.cullEye || Math.abs(eye.x - this.cullEye.x) + Math.abs(eye.z - this.cullEye.z) > 0.25 || Math.abs(eye.y - this.cullEye.y) > 0.1;
    // (New land in, while you stand still: four times a second is plenty;
    // a chunk just built is drawn till then, which only ever costs a little.)
    const now = performance.now();
    if (!moved && (!this.cullDirty || now - (this.culledAt ?? 0) < 250)) return;
    this.culledAt = now;
    this.cullEye = { x: eye.x, y: eye.y, z: eye.z };
    this.cullDirty = false;
    const ground = this.groundHeightAt(eye.x, eye.z);
    const on = this.occlusion !== false && this.visibility.surface && eye.y > ground - 0.5;
    this.culled = 0;
    // Small things (bushes, sticks, fallen logs) cast their shadows only
    // close by, where they show: further off they're left out of the
    // shadow maps altogether.
    {
      const C = this.config.chunkSize;
      for (const chunk of this.chunks.values()) {
        if (!chunk.smallCasters) continue;
        const x0 = chunk.cx * C, z0 = chunk.cz * C, dx = Math.max(x0 - eye.x, 0, eye.x - x0 - C), dz = Math.max(z0 - eye.z, 0, eye.z - z0 - C);
        const near = dx * dx + dz * dz < 45 * 45;
        if (chunk.smallOn === near) continue;
        chunk.smallOn = near;
        chunk.smallCasters = chunk.smallCasters.filter((m) => m.parent);
        for (const m of chunk.smallCasters) m.castShadow = near && m.userData.baseCast && chunk.inView !== false;
      }
    }
    // The roots at the trees' feet: a pixel or two across from 170 m, and hidden in the grass; not drawn past that.
    for (const chunk of this.chunks.values()) {
      if (chunk.lod > 1) continue;
      const C = this.config.chunkSize, x0 = chunk.cx * C, z0 = chunk.cz * C, dx = Math.max(x0 - eye.x, 0, eye.x - x0 - C), dz = Math.max(z0 - eye.z, 0, eye.z - z0 - C);
      const near = dx * dx + dz * dz < 170 * 170;
      for (const { layer, object } of chunk.layerObjects) if (layer.near) object.visible = near;
    }
    if (!on) {
      for (const chunk of this.chunks.values()) chunk.group.visible = true;
      return;
    }
    const C = this.config.chunkSize, ex = eye.x, ey = eye.y + 0.5, ez = eye.z; // (a little high: a step up never shows what was hidden)
    const ccx = Math.floor(ex / C), ccz = Math.floor(ez / C);
    // (Worked in arrays kept from one time to the next: nothing new made
    // each time, so no pauses to clear away the old.)
    const sc = (this.cullScratch ??= { n: 0, far: new Float64Array(0), a0: new Float64Array(0), a1: new Float64Array(0), slope: new Float64Array(0), order: [], targets: [] });
    const grow = (need) => {
      if (sc.far.length >= need) return;
      const size = Math.max(need, sc.far.length * 2, 1024);
      for (const k of ['far', 'a0', 'a1', 'slope']) sc[k] = new Float64Array(size);
    };
    // The box (x0, z0)-(x1, z1) seen from the eye: its nearest and farthest
    // distances and the ways it spans (left in `box`).
    const box = (this.cullBox ??= { near: 0, far: 0, a0: 0, a1: 0 });
    const span = (x0, z0, x1, z1) => {
      const dx = Math.max(x0 - ex, 0, ex - x1), dz = Math.max(z0 - ez, 0, ez - z1);
      const fx = Math.max(Math.abs(x0 - ex), Math.abs(x1 - ex)), fz = Math.max(Math.abs(z0 - ez), Math.abs(z1 - ez));
      box.near = Math.sqrt(dx * dx + dz * dz);
      box.far = Math.sqrt(fx * fx + fz * fz);
      const mid = Math.atan2((z0 + z1) / 2 - ez, (x0 + x1) / 2 - ex);
      let lo = 0, hi = 0;
      for (let c = 0; c < 4; c++) {
        const x = c & 1 ? x1 : x0, z = c & 2 ? z1 : z0;
        let d = Math.atan2(z - ez, x - ex) - mid;
        if (d > Math.PI) d -= Math.PI * 2;
        else if (d < -Math.PI) d += Math.PI * 2;
        if (d < lo) lo = d;
        if (d > hi) hi = d;
      }
      box.a0 = mid + lo;
      box.a1 = mid + hi;
    };
    let n = 0;
    const addOccluder = (x0, z0, x1, z1, low) => {
      if (!Number.isFinite(low)) return;
      span(x0, z0, x1, z1);
      if (box.near < 20) return; // (right by you: it spans too much to tell)
      grow(n + 1);
      sc.far[n] = box.far;
      sc.a0[n] = box.a0;
      sc.a1[n] = box.a1;
      // (The least it rises over the line of sight, anywhere across it.)
      sc.slope[n] = (low - ey) / (low > ey ? box.far : box.near);
      n++;
    };
    const targets = sc.targets;
    targets.length = 0;
    for (const chunk of this.chunks.values()) {
      const x0 = chunk.cx * C, z0 = chunk.cz * C;
      const mins = chunk.surface?.occluder;
      if (mins) {
        // The land that blocks the view: each patch its lowest point (finer near).
        const S = Math.round(Math.sqrt(mins.length));
        if (Math.max(Math.abs(chunk.cx - ccx), Math.abs(chunk.cz - ccz)) <= 4) {
          const P = C / S;
          for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) addOccluder(x0 + i * P, z0 + j * P, x0 + (i + 1) * P, z0 + (j + 1) * P, mins[j * S + i]);
        } else {
          chunk.occLow ??= mins.reduce((a, b) => Math.min(a, b), Infinity);
          addOccluder(x0, z0, x0 + C, z0 + C, chunk.occLow);
        }
      }
      // (With what leans out over its edges: far trees are drawn up to twice as broad.)
      const lean = chunk.lod > 1 ? 14 : 0;
      span(x0 - lean, z0 - lean, x0 + C + lean, z0 + C + lean);
      // (Within 250 m never hidden: its shadows might show beyond the hill. With the sun high, they're short: 150 m.)
      if (box.near < (this.sunHigh ? 150 : 250)) {
        if (!chunk.group.visible) chunk.group.visible = true;
        continue;
      }
      const top = chunk.top ?? Infinity;
      const t = (chunk.cullTarget ??= {});
      t.chunk = chunk;
      t.near = box.near;
      t.a0 = box.a0;
      t.a1 = box.a1;
      t.slope = (top - ey) / (top > ey ? box.near : box.far);
      targets.push(t);
    }
    const order = sc.order;
    order.length = n;
    for (let i = 0; i < n; i++) order[i] = i;
    const far = sc.far;
    order.sort((a, b) => far[a] - far[b]);
    targets.sort((a, b) => a.near - b.near);
    const N = 720, step = (Math.PI * 2) / N, sky = (this.sky ??= new Float64Array(N));
    sky.fill(-Infinity);
    let k = 0;
    for (const t of targets) {
      // (The skyline from the land nearer than it: the ways each patch wholly covers.)
      for (; k < n && far[order[k]] <= t.near; k++) {
        const o = order[k], slope = sc.slope[o];
        for (let b = Math.ceil(sc.a0[o] / step), end = Math.floor(sc.a1[o] / step); b < end; b++) {
          const i = ((b % N) + N) % N;
          if (slope > sky[i]) sky[i] = slope;
        }
      }
      let hidden = true;
      for (let b = Math.floor(t.a0 / step), end = Math.floor(t.a1 / step); b <= end && hidden; b++) if (!(sky[((b % N) + N) % N] > t.slope)) hidden = false;
      if (t.chunk.group.visible === hidden) t.chunk.group.visible = !hidden;
      if (hidden) this.culled++;
    }
  }

  /**
   * The old chunk (at its old detail) fading out as the new one fades in;
   * what the new one took over from the old (`kept`) just stays.
   */
  #crossFade(previous, chunk, sameMesh, kept) {
    const start = performance.now();
    // (Its ground, if it's the same, moved over: the old mesh of it goes now.)
    if (sameMesh) previous.group.remove(previous.mesh);
    const fadeIn = [], fadeOut = [];
    const collect = (root, list, skip) => root.traverse((o) => {
      if (!o.isMesh || skip?.has(o)) return;
      const original = o.material?.userData?.fadeOf ?? o.material;
      const copy = fadeCopy(original);
      if (!copy) return;
      list.push({ mesh: o, original, copy });
      o.material = copy;
    });
    if (!sameMesh) collect(chunk.mesh, fadeIn);
    for (const { object } of chunk.layerObjects) if (!kept.has(object)) collect(object, fadeIn);
    collect(previous.group, fadeOut);
    for (const { layer, object } of previous.layerObjects) if (!kept.has(object)) layer.fadeOut?.(object);
    for (const f of fadeIn) f.copy.opacity = fadeOpacity(0, false);
    for (const f of fadeOut) f.copy.opacity = fadeOpacity(0, true);
    this.fades.push({ start, fadeIn, fadeOut, done: () => this.#unload(previous, sameMesh ? chunk.mesh.geometry : null, kept) });
  }

  /** The fades under way, moved on (see #crossFade); `all`: finished now. */
  #tickFades(all = false) {
    if (!this.fades.length) return;
    const now = performance.now();
    this.fades = this.fades.filter((fade) => {
      const v = all ? 1 : (now - fade.start) / 1000 / FADE_SECONDS;
      if (v < 1) {
        for (const f of fade.fadeIn) f.copy.opacity = fadeOpacity(v, false);
        for (const f of fade.fadeOut) f.copy.opacity = fadeOpacity(v, true);
        return true;
      }
      for (const f of [...fade.fadeIn, ...fade.fadeOut]) {
        if (f.mesh.material === f.copy) f.mesh.material = f.original;
        f.copy.dispose();
      }
      fade.done();
      return false;
    });
  }

  /** Removes a chunk; `keepGeometry` and `keep` (layer objects) were handed on to its replacement. */
  #unload(chunk, keepGeometry = null, keep = null) {
    this.cullDirty = true;
    this.root.remove(chunk.group);
    if (chunk.merged) this.#tileOf(chunk, false);
    if (chunk.mesh.geometry !== keepGeometry) chunk.mesh.geometry.dispose();
    for (const { layer, object } of chunk.layerObjects) if (!keep || !keep.has(object)) layer.dispose?.(object);
    this.triangleCount -= chunk.triangles;
  }

  // Adds a far chunk's ground to its tile (or takes it out).
  #tileOf(chunk, add) {
    const T = this.config.groundTile ?? 4;
    const tkey = `${Math.floor(chunk.cx / T)},${Math.floor(chunk.cz / T)}`;
    let tile = this.tiles.get(tkey);
    if (!tile) {
      if (!add) return;
      tile = { tx: Math.floor(chunk.cx / T), tz: Math.floor(chunk.cz / T), members: new Map(), mesh: null, dirty: true };
      this.tiles.set(tkey, tile);
    }
    if (add) tile.members.set(chunk.key, chunk);
    else if (tile.members.get(chunk.key) === chunk) tile.members.delete(chunk.key);
    else return;
    tile.dirty = true;
  }

  // Rebuilds the merged meshes of tiles whose chunks have changed.
  #rebuildTiles() {
    const { chunkSize } = this.config;
    const T = this.config.groundTile ?? 4;
    for (const [tkey, tile] of this.tiles) {
      if (!tile.dirty) continue;
      tile.dirty = false;
      if (tile.mesh) {
        this.root.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        tile.mesh = null;
      }
      if (!tile.members.size) {
        this.tiles.delete(tkey);
        continue;
      }
      const ox = tile.tx * T * chunkSize, oz = tile.tz * T * chunkSize;
      let count = 0;
      for (const c of tile.members.values()) count += c.mesh.geometry.attributes.position.count;
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3), cold = new Float32Array(count);
      let at = 0;
      for (const c of tile.members.values()) {
        const g = c.mesh.geometry;
        const p = g.attributes.position.array, n = g.attributes.position.count;
        const dx = c.cx * chunkSize - ox, dz = c.cz * chunkSize - oz;
        for (let i = 0; i < n; i++) {
          pos[(at + i) * 3] = p[i * 3] + dx;
          pos[(at + i) * 3 + 1] = p[i * 3 + 1];
          pos[(at + i) * 3 + 2] = p[i * 3 + 2] + dz;
        }
        nor.set(g.attributes.normal.array, at * 3);
        col.set(g.attributes.color.array, at * 3);
        cold.set(g.attributes.aCold.array, at);
        at += n;
      }
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(pos, 3));
      geometry.setAttribute('normal', new BufferAttribute(nor, 3));
      geometry.setAttribute('color', new BufferAttribute(col, 3));
      geometry.setAttribute('aCold', new BufferAttribute(cold, 1));
      geometry.computeBoundingSphere();
      const mesh = new Mesh(geometry, this.material);
      mesh.name = 'ground';
      mesh.position.set(ox, 0, oz);
      mesh.visible = this.visibility.surface;
      tile.mesh = mesh;
      this.root.add(mesh);
    }
  }

  /**
   * Height of the loaded triangle surface at a world position (what you'd
   * actually stand on). Falls back to the generator where nothing is loaded.
   * NaN means there's a cave mouth here: no ground surface at all.
   */
  /** Whether the land at (x, z) is drawn yet (its chunk built). */
  hasChunkAt(x, z) {
    const { chunkSize } = this.config;
    return this.chunks.has(`${Math.floor(x / chunkSize)},${Math.floor(z / chunkSize)}`);
  }

  /** The ground at (x, z) as it's drawn. */
  groundHeightAt(x, z) {
    return this.baseHeightAt(x, z);
  }

  /** The land's height at (x, z) as it's drawn, not counting what's been dug. */
  baseHeightAt(x, z) {
    const { chunkSize } = this.config;
    const cx = Math.floor(x / chunkSize);
    const cz = Math.floor(z / chunkSize);
    // Vertex jitter lets a chunk's surface poke slightly past its square,
    // so check the neighbours before giving up. (The nine chunks round each
    // square, looked up once and remembered till a chunk comes or goes:
    // asked for many times a frame, by every animal.)
    const cache = (this.near9 ??= new Map()), ck = (cx + 32768) * 65536 + (cz + 32768);
    let near = cache.get(ck);
    if (!near) {
      near = NEIGHBOURS.map(([dx, dz]) => this.chunks.get(`${cx + dx},${cz + dz}`) ?? null);
      if (cache.size > 512) cache.clear();
      cache.set(ck, near);
    }
    for (let k = 0; k < 9; k++) {
      const chunk = near[k];
      if (!chunk) continue;
      const [dx, dz] = NEIGHBOURS[k];
      const h = chunk.groundHeightAt(x - (cx + dx) * chunkSize, z - (cz + dz) * chunkSize);
      if (h !== null) return h;
    }
    if (this.generator.caves?.isHole(x, z)) return NaN; // a cave mouth
    return this.generator.getBaseHeight(x, z); // (no chunk here yet: roughly, without working out the rivers)
  }

  /**
   * How much of the land round `position` is in: { done, total } of the
   * chunks within `rings` of the one you're on, each at the detail it
   * should be (see the loading screen in main).
   */
  readyNear(position, rings) {
    const { chunkSize } = this.config;
    const ccx = Math.floor(position.x / chunkSize), ccz = Math.floor(position.z / chunkSize);
    let done = 0, total = 0;
    for (let dz = -rings; dz <= rings; dz++) {
      for (let dx = -rings; dx <= rings; dx++) {
        total++;
        const chunk = this.chunks.get(`${ccx + dx},${ccz + dz}`);
        if (chunk && chunk.lod === this.lodFor(Math.max(Math.abs(dx), Math.abs(dz)))) done++;
      }
    }
    return { done, total };
  }

  get loadedCount() {
    return this.chunks.size;
  }

  get pendingCount() {
    return this.queue.length + this.inFlight.size + this.ready.length;
  }
}
