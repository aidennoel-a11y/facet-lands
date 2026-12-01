// Times cave chunk building (the work the cave workers do), stage by stage.
// node tools/bench/caves.mjs [seed] [cx] [cz] [radius]
import { performance } from 'node:perf_hooks';
import { WORLD } from '../../src/config.js';
import { TerrainGenerator } from '../../src/world/TerrainGenerator.js';
import * as M from '../../src/world/caves/caveMesher.js';

const [seed = 'fhnoyp', cx0 = '0', cz0 = '0', R = '2'] = process.argv.slice(2);
let t = performance.now();
const gen = new TerrainGenerator(seed, WORLD);
const field = gen.caves.field;
console.log('generator', (performance.now() - t).toFixed(0), 'ms');
// (Warmed first, untimed: the lie of the land and its rivers, worked out once, as the land's builders do and share.)
const warn = console.warn; console.warn = () => {};
if (!process.env.COLD) { t = performance.now(); M.buildChunkData(field, +cx0 - +R - 2, +cz0 - +R - 2, WORLD.chunkSize); console.log('warm-up', (performance.now() - t).toFixed(0), 'ms'); }
const S = WORLD.chunkSize, tot = { sample: 0, mesh: 0, deco: 0, liquid: 0, portals: 0, all: 0 };
let n = 0, caves = 0, tris = 0, farTris = 0, decoTris = 0, plantTris = 0;
const timed = (k, f) => { const a = performance.now(); const r = f(); tot[k] += performance.now() - a; return r; };
for (let dz = -R; dz <= +R; dz++) for (let dx = -R; dx <= +R; dx++) {
  const cx = +cx0 + dx, cz = +cz0 + dz, a = performance.now();
  const grid = timed('sample', () => M.sampleChunk(field, cx, cz, S));
  if (grid) {
    caves++;
    const plain = {};
    const rock = timed('mesh', () => M.meshChunk(grid, field, plain));
    const deco = timed('deco', () => M.decorateChunk(grid, field));
    timed('liquid', () => M.liquidChunk(grid, field, deco.pools));
    timed('portals', () => M.cavePortals(grid));
    tris += (rock?.attributes.position.count ?? 0) / 3;
    farTris += (plain.far?.attributes.position.count ?? 0) / 3;
    decoTris += (deco.geometry?.attributes.position.count ?? 0) / 3;
    plantTris += (deco.plants?.attributes.position.count ?? 0) / 3;
  }
  const d = performance.now() - a;
  tot.all += d;
  n++;
  if (process.env.V) console.log(cx, cz, grid ? 'cave' : '-', d.toFixed(0), 'ms');
}
console.log(`${n} chunks, ${caves} with caves`);
for (const [k, v] of Object.entries(tot)) console.log(k.padEnd(8), v.toFixed(0).padStart(7), 'ms', (v / Math.max(1, k === 'all' || k === 'sample' ? n : caves)).toFixed(0).padStart(6), 'ms each');
console.log('tris: rock', Math.round(tris), 'far', Math.round(farTris), 'deco', Math.round(decoTris), 'plants', Math.round(plantTris), '(per cave chunk:', Math.round(tris / Math.max(1, caves)), Math.round(decoTris / Math.max(1, caves)), ')');
