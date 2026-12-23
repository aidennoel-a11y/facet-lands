import './keys.js'; // (first of all: your own keys, heard before anything else: see keys.js)
import * as THREE from 'three';
import './render/splitShadow.js'; // (first: the sun's shadow in two maps, before any material copies the shader code)
import './render/chunkFade.js'; // (likewise: the dither that fades the land's changes of detail)
import { WORLD } from './config.js';
import { BossFx } from './render/BossFx.js';
import { GreatBoulderLayer } from './world/layers/GreatBoulderLayer.js';
import { DIFFICULTIES, settings } from './settings.js';
import { loadLook, onLook } from './character.js';
import { TerrainGenerator } from './world/TerrainGenerator.js';
import { ChunkManager } from './world/ChunkManager.js';
import { createWaterLayer, seaStorm, tide } from './world/layers/WaterLayer.js';
import { createTreeLayer } from './world/layers/TreeLayer.js';
import { createGrassLayer, grassClearings, grassPushers } from './world/layers/GrassLayer.js';
import { plantsAt } from './world/layers/UnderstoryLayer.js';
import { Geese } from './render/Geese.js';
import { createWreckLayer } from './world/layers/WreckLayer.js';
import { createSunkenCityLayer } from './world/layers/SunkenCityLayer.js';
import { addTilledSoil, paintTilled, tilledOrigin } from './render/tilledSoil.js';
import { addFarMottle, farMottle } from './render/farMottle.js';
import { drawVariantsOn, installDrawVariants, scanTwoSided } from './render/drawVariants.js';
import { GrassCut } from './render/grassCut.js';
import { CutBlades } from './render/cutBlades.js';
import { LavaBubbles } from './render/lavaBubbles.js';
import { FlashFloods } from './world/flashFlood.js';
import { SeaLife } from './wildlife/SeaLife.js';
import { CaveSpiders } from './wildlife/CaveSpiders.js';
import { cutShroomKey, fellShroom, pickShroom, shroomCapAt, shroomCollide, shroomsCut } from './world/layers/CaveLayer.js';
import { surgeAt } from './world/caves/lavaSurge.js';
import { burnEggs, burnWeb, caveFocus, caveGlowLights, caveNightVision, caveTorch, createCaveLayer, eggsBurnt, eggsNear, pickEggs, pickWeb, roostFlocks, updateCaveLife, websNear } from './world/layers/CaveLayer.js';
import { websBurnt } from './world/caves/CaveSystem.js';
import { endLife, StartMenu, rememberWorld } from './ui/StartMenu.js';
import { parseSeed } from './worldOptions.js';
import { createRockLayer } from './world/layers/RockLayer.js';
import { createRuinLayer } from './world/layers/RuinLayer.js';
import { createEntranceLayer } from './world/layers/EntranceLayer.js';
import { createRiverLayer, mistLight, riverFlood, FLOOD_RISE } from './world/layers/RiverLayer.js';
import { createReedLayer } from './world/layers/ReedLayer.js';
import { createLilyLayer } from './world/layers/LilyLayer.js';
import { createVentLayer } from './world/layers/VentLayer.js';
import { createGeyserLayer } from './world/layers/GeyserLayer.js';
import { createCoralLayer } from './world/layers/CoralLayer.js';
import { createLeafLayer } from './world/layers/LeafLayer.js';
import { createMushroomLayer } from './world/layers/MushroomLayer.js';
import { createSeaCoastLayer } from './world/layers/SeaCoastLayer.js';
import { createKelpLayer } from './world/layers/KelpLayer.js';
import { createSeaweedLayer } from './world/layers/SeaweedLayer.js';
import { createMushroomIslandLayer } from './world/layers/MushroomIslandLayer.js';
import { Profiler } from './render/Profiler.js';
import { createLogLayer } from './world/layers/LogLayer.js';
import { createRootLayer } from './world/layers/RootLayer.js';
import { createFlowerLayer, sunflowerSun } from './world/layers/FlowerLayer.js';
import { createSnowLayer } from './world/layers/SnowLayer.js';
import { SnowBlanket } from './world/SnowBlanket.js';
import { TREE_GEOMETRIES } from './world/trees.js';
import { createUnderstoryLayer } from './world/layers/UnderstoryLayer.js';
import { createLavaLayer } from './world/layers/LavaLayer.js';
import { createFarTreeLayer } from './world/layers/FarTreeLayer.js';
import { createWonderLayer, wonderCollide } from './world/layers/WonderLayer.js';
import { placeTrees } from './world/treePlacement.js';
import { Torches } from './items/Torches.js';
import { Hotbar } from './ui/Hotbar.js';
import { Game } from './survival/Game.js';
import { ITEMS, RECIPES } from './survival/items.js';
import { PlayerControls } from './controls/PlayerControls.js';
import { PlayerBody } from './player/PlayerBody.js';
import { DayNight } from './render/DayNight.js';
import { RayEffects } from './render/RayEffects.js';
import { Clouds } from './world/Clouds.js';
import { SkyLayers } from './world/SkyLayers.js';
import { Weather, WEATHER } from './render/Weather.js';
import { Tornadoes } from './render/Tornado.js';
import { Avalanches, SnowLoad } from './render/Avalanche.js';
import { Landmarks } from './world/Landmarks.js';
import { MineProps } from './world/caves/MineProps.js';
import { Lightning, panTowards, Rain } from './render/Storm.js';
import { Sound } from './render/Sound.js';
import { Showers } from './render/Showers.js';
import { PRINT, Traces } from './render/Traces.js';
import { Fish } from './wildlife/Fish.js';
import { Piranha } from './wildlife/Piranha.js';
import { ShootingStars } from './render/ShootingStars.js';
import { DustDevils, Sandstorm, Volcanoes, Wildfires } from './render/Phenomena.js';
import { Seasons, seasonalTerrain, seasonUniforms } from './render/Seasons.js';
import { waterLit } from './render/torchGlint.js';
import { Social } from './net/Social.js';
import { BirdBurst } from './render/BirdBurst.js';
import { describeWind, distanceLike, gustAt, updateWind, windDirection, windStrength } from './render/wind.js';
import { FallingLeaves } from './render/FallingLeaves.js';
import { Wildlife } from './wildlife/Wildlife.js';
import { Insects } from './wildlife/Insects.js';
import { sparkleUniforms } from './render/waterSparkle.js';
import { addCloudShadow, cloudShadowUniforms } from './render/cloudShadow.js';
import { Minimap } from './ui/Minimap.js';
import { BiomeMap } from './ui/BiomeMap.js';
import { Multiplayer, Remote, packFlags } from './net/Multiplayer.js';
import { WorldSync } from './net/WorldSync.js';
import { landKey } from './world/landStore.js';
import { applyQuality, MAX_VIEW } from './quality.js';

// --- Renderer, scene, camera -------------------------------------------------
// (How much to ask of this computer: see quality.js, chosen on the start menu.)
let QUALITY = applyQuality();
const canvas = document.getElementById('scene');
// (The fog's fade: three.js's own, an S-curve, clear and then quickly gone; but
// under the water, flagged by a fog that starts behind you (near < 0), a haze
// thickening from right in front of you, as real water's does: see applyUnderwater.)
THREE.ShaderChunk.fog_fragment = THREE.ShaderChunk.fog_fragment.replace(
  'float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );',
  'float fogFactor = fogNear < 0.0 ? clamp((1.0 - exp(-3.2 * vFogDepth / fogFar)) / 0.959, 0.0, 1.0) : smoothstep( fogNear, fogFar, vFogDepth );',
);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY.antialias, powerPreference: 'high-performance' }); // (the strong graphics chip, on a laptop with two)
// (Where each frame's time goes: see Profiler; U shows it, testing.)
const prof = new Profiler(renderer);
let profLayers = {}, profTerrain = 0;
renderer.shadowMap.enabled = true;
// The solid things close round you (within 60 m) drawn first, then the
// rest (and in each, those sharing a material together, nearest first):
// what's behind the near ground and trees is then mostly found hidden
// before its colour is worked out, not painted over. (three.js's own order
// puts the material first: trees far off before the ground at your feet.)
const nearFirst = (a, b) => {
  if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
  if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
  const ba = a.z < 60 ? 0 : 1, bb = b.z < 60 ? 0 : 1;
  if (ba !== bb) return ba - bb;
  if (a.material.id !== b.material.id) return a.material.id - b.material.id;
  if (a.z !== b.z) return a.z - b.z;
  return a.id - b.id;
};
renderer.setOpaqueSort(nearFirst);
renderer.__sort = nearFirst; // (for tools/_abbench.mjs, to time it against three.js's own order)
renderer.shadowMap.type = THREE.PCFShadowMap;
// (The soft edge of a shadow is sampled in the same pattern everywhere, not
// turned by a noise from pixel to pixel: that noise wants a frame-blending
// pass to smooth it, which this game doesn't have, and without one the
// edges look grainy and shimmer as you move.)
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;', 'float phi = 0.7;');
// Shadows fade out over the outer edge of the sun's shadow map, rather
// than stopping on a line across the land.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll(
  '\t\t\treturn mix( 1.0, shadow, shadowIntensity );',
  '\t\t\tvec2 shadowEdge = abs( shadowCoord.xy * 2.0 - 1.0 );\n\t\t\treturn mix( 1.0, shadow, shadowIntensity * ( 1.0 - smoothstep( 0.78, 0.97, max( shadowEdge.x, shadowEdge.y ) ) ) );',
);

const scene = new THREE.Scene();
// Playing together (see net/Multiplayer and server/server.mjs): the others
// in your world, and the world's code and how many are here, up top.
const mp = new Multiplayer(scene);
const mpBadge = document.createElement('div');
mpBadge.className = 'mp-badge';
mpBadge.hidden = true;
document.body.append(mpBadge);
mp.onChange = () => {
  mpBadge.hidden = !mp.connected;
  if (mp.connected) mpBadge.textContent = `Online · ${mp.code} · ${mp.count} ${mp.count === 1 ? 'player' : 'players'}${mp.warning ? ' · ⚠ ' + mp.warning : ''}`;
  mpBadge.classList.toggle('warn', !!mp.warning);
};
mp.onHour = (hour) => {
  dayNight.hour = hour;
};
// (The sky and the camera's reach made for the furthest view; the fog is set for the chosen one: see useQuality.)
const drawDistance = MAX_VIEW * WORLD.chunkSize;
const viewDistance = () => WORLD.viewDistance * WORLD.chunkSize;
scene.fog = new THREE.Fog(0xd6e8f7, viewDistance() * 0.45, viewDistance() * 0.95);

const camera = new THREE.PerspectiveCamera(60, 1, 0.3, drawDistance * 1.5);
prof.watchDraws(renderer, scene, camera); // (the draw calls counted by kind, for the timings panel: U)
// (Materials drawn more than one way (the leaves and the water front and back; one shared by
// instanced and single things) without three.js working out their shaders afresh each time: see
// drawVariants. The see-through two-sided ones looked for every couple of seconds.)
installDrawVariants(renderer);
setInterval(() => scanTwoSided(scene), 2000);
const fullFar = camera.far; // (see applyUnderwater: drawn only as far as you can see under the water)
scene.add(camera); // (so what you hold, drawn in front of you, is in the scene)

// Sky dome, sun, moon, stars, lighting and shadows, driven by the time of day.
const dayNight = new DayNight(scene, WORLD, drawDistance * 1.2);
// The sun sets on the horizon you can see (lower, from up high): the land
// out to where the fog hides it, or the sea.
dayNight.groundAt = (x, z) => Math.max(generator.getBaseHeight(x, z), WORLD.seaLevel);
dayNight.horizonDistance = viewDistance() * 0.9;
const clouds = new Clouds(scene);
// (And the other kinds of cloud, at their own heights: cirrus, altocumulus, thunderheads, the rain deck. See SkyLayers.)
const skyLayers = new SkyLayers(scene);
windDirection.value.set(clouds.wind.x, clouds.wind.z).normalize(); // (the gusts roll the way the clouds drift)
// The weather: cloud cover, rain and thunderstorms, changing by itself.
const weather = new Weather('fair');
const rain = new Rain(scene);
const lightning = new Lightning(scene);
const tornadoes = new Tornadoes(scene);
// (Online: the host's tornado goes out with the weather; the others draw it where it is: see Weather.toSky.)
weather.tornado = () => tornadoes.toJSON();
weather.onTornado = (j) => tornadoes.follow(j);
const sound = new Sound();
sound.hearing = (x, z) => hearing(x, z); // (the land between you and a sound: see hearing)

// Ray-marched ambient occlusion and light shafts, drawn after the scene.
const rayEffects = new RayEffects(renderer);
const light = { direction: dayNight.shaftDirection, color: dayNight.shaftColor, strength: 1, reach: 1.6 };

// --- Terrain -----------------------------------------------------------------
// Double-sided so that, from inside a cave, a lip of ground overhanging the
// mouth shows as ground rather than letting the sky through.
const terrainMaterial = addFarMottle(addTilledSoil(seasonalTerrain(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), WORLD.seaLevel))); // (and the far ground mottled like the near: see farMottle)
// The seasons turn over every few game days (see Seasons).
const seasons = new Seasons(WORLD.daysPerSeason, WORLD.seasonTurnDays);
// A heightfield has no back faces, so render its front faces into the shadow map.
terrainMaterial.shadowSide = THREE.FrontSide;
// For testing (and for sharing a spot): ?seed=…&x=…&z=…&y=…&yaw=…&pitch=…
// &hour=…&vd=… (view distance, chunks)&hide (no panels)&season=0..3&weather=…
const TEST = new URLSearchParams(location.search);
// (A test address: one of the game's own settings in it, which goes straight
// into a world, without the title screen. Anything else in the address,
// put there by wherever the game's hosted, is no business of the game's.)
const TESTING = ['seed', 'x', 'z', 'y', 'up', 'yaw', 'pitch', 'hour', 'vd', 'mp', 'hide', 'loadscreen', 'weather', 'season', 'noocclude', 'norugged'].some((k) => TEST.has(k));
// (Each new shader checked for mistakes as it's made: that check makes the
// page wait for the graphics driver to finish compiling it, a stall. Kept for
// testing and development, and with ?shadercheck; off for play, where it
// changes nothing you see.)
renderer.debug.checkShaderErrors = TESTING || import.meta.env.DEV || TEST.has('shadercheck');
if (TEST.get('seed')) WORLD.seed = TEST.get('seed');
if (TEST.get('vd')) WORLD.viewDistance = +TEST.get('vd');
let generator = new TerrainGenerator(WORLD.seed, WORLD);
const chunks = new ChunkManager(scene, generator, WORLD, terrainMaterial);
chunks.takeCaveRivers(); // (the cave builders' rivers handed on to the land's, and back)
// (Each cave's materials made ready on the graphics card in the background as it's built: see ChunkManager.#warm.)
chunks.precompile = (object) => renderer.compileAsync?.(object, camera, scene).catch(() => {});
const water = createWaterLayer({ skyColor: dayNight.horizon, skyTop: dayNight.top });
const rocks = createRockLayer(WORLD);
// The great boulders of the Black Hills and Bristlecone heights: real rock standing on the land (see GreatBoulderLayer).
const greatBoulders = new GreatBoulderLayer(scene);
const trees = createTreeLayer({ rocks });
const grass = createGrassLayer(WORLD);
const farGrass = createGrassLayer(WORLD, { far: true });
chunks.addLayer(water);
const rivers = createRiverLayer(dayNight.horizon, dayNight.top);
// Leaves drifting down from the trees round about (see FallingLeaves).
const fallingLeaves = new FallingLeaves(scene);
// The animals (deer, bison, rabbits, birds), and the bees, their nests and the fireflies.
const wildlife = new Wildlife(scene, addCloudShadow);
// (One of yours taken by a hunter: you're told, wherever you are.)
wildlife.onLivestock = (b, a) => {
  const names = { sheep: 'sheep', turkey: 'turkey', duck: 'duck', horse: 'horse', donkey: 'donkey', mule: 'mule' };
  const by = { wolf: 'wolves', coyote: 'a coyote', fox: 'a fox', cougar: 'a cougar', grizzly: 'a bear', blackBear: 'a bear', lion: 'lions', hyena: 'hyenas', tiger: 'a tiger', panther: 'a panther', jaguar: 'a jaguar', crocodile: 'a crocodile' };
  game.hud?.toast?.(`Something has killed one of your ${names[b.kind] ?? b.kind}s: ${by[a.kind] ?? 'a hunter'}. Pen them in, or keep a fire burning by them at night.`);
};

// The animals-only view (testing): a label over each animal's head.
const animalsOnlyBox = document.getElementById('animals-only');
const animalLabels = document.createElement('div');
animalLabels.className = 'animal-labels';
document.body.append(animalLabels);
const labelPool = [];
const labelAt = new THREE.Vector3();
const animalName = (kind) => kind.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
function labelAnimals(on) {
  let used = 0;
  if (on) {
    const w = window.innerWidth, h = window.innerHeight;
    for (const a of wildlife.animals) {
      if (!a.alive || used >= 120) continue;
      const d = Math.hypot(a.x - camera.position.x, a.z - camera.position.z);
      if (d > 300) continue;
      labelAt.set(a.x, (a.y ?? 0) + 1.6 * (a.scale ?? 1) + 0.4, a.z).project(camera);
      if (labelAt.z > 1 || Math.abs(labelAt.x) > 1.05 || Math.abs(labelAt.y) > 1.05) continue;
      const el = labelPool[used] ?? animalLabels.appendChild(Object.assign(document.createElement('span'), { className: 'animal-label' }));
      labelPool[used] = el;
      const text = `${animalName(a.kind)}${a.young ? ' (young)' : ''} · ${Math.round(d)} m`;
      if (el.textContent !== text) el.textContent = text;
      el.style.transform = `translate(${((labelAt.x + 1) / 2) * w}px, ${((1 - labelAt.y) / 2) * h}px) translate(-50%, -100%)`;
      el.hidden = false;
      used++;
    }
  }
  for (let k = used; k < labelPool.length; k++) labelPool[k].hidden = true;
}
const traces = new Traces(scene);
const fish = new Fish(scene, addCloudShadow);
const piranha = new Piranha(scene);
const shootingStars = new ShootingStars(scene);
// (Word of what's in the sky tonight, as the evening comes on: an eclipse, a meteor shower.)
let skyTold = null;
function skyNews() {
  const tonight = dayNight.tonight, key = tonight && `${dayNight.hour >= 12 ? dayNight.day : dayNight.day - 1}${tonight}`;
  if (!tonight || skyTold === key || !(dayNight.hour > 19 || dayNight.hour < 3)) return;
  skyTold = key;
  game.hotbar?.flash(tonight === 'eclipse' ? 'The full moon will be eclipsed tonight: a blood moon. The hunters will be about.' : 'Look up: a meteor shower tonight');
}
// Lightning may set the land alight where it strikes: dry ground with
// something on it to burn (not sand, snow, bare rock or water).
lightning.onStrike = (x, y, z, distance) => {
  if (distance < 400) birdBurst.fright(x, y, z, 1.2); // (a strike near the trees: the birds in them up and away)
  // Right by you: it knocks you flat, or kills you.
  if (distance < 14 && controls.mode === 'walk') {
    const hurt = distance < 3 ? 70 : 120 / (distance * distance) * 9;
    game.hurt(hurt, 'lightning');
    game.hotbar?.flash(distance < 3 ? 'Struck by lightning!' : 'Lightning, right beside you!');
  }
  // (A wooden roof or wall it hit catches, rain or not: the rain may put it out again.)
  if (game.structures.struck(x, y, z)) return;
  // (Only near enough to see it start, and only in a real storm: never a fire out of sight, nor out of a clear sky.)
  if (distance > 500 || y < WORLD.seaLevel + 2 || waterAt(x, z, true)) return;
  if (!(weather.storm > 0.25)) return;
  // (Never in the rain: only dry lightning sets the grass alight.)
  if (weather.rain > 0.12) return;
  const w = generator.getBiomeWeights(x, z, {});
  if (w.desert > 0.4 || seasonUniforms.uWinter.value * generator.getSeasonality(x, z) > 0.4) return;
  const summer = 1 - seasonUniforms.uSpring.value - seasonUniforms.uWinter.value;
  // (Whether it catches: by where it struck, so it's the same for everyone online.)
  const chance = (((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) + 1) % 1;
  if (chance < 0.18 + 0.2 * summer + 0.15 * w.savanna + 0.3 * fireSeason.dryness) fires.ignite(x, y, z, (px, pz) => generator.getBaseHeight(px, pz));
};
const grassCut = new GrassCut();
const cutBlades = new CutBlades(scene);
const lavaBubbles = new LavaBubbles(scene);
const constellationSeen = { wait: 0 };
const flashFloods = new FlashFloods(scene);
const aridHere = { v: 0, wait: 0 };

// --- The climate, and the tornadoes ---------------------------------------------------------
//
// How much of the weather's rain falls here (`climate.wet`): the desert
// hardly gets any (a storm there is mostly wind and lightning, dry
// lightning that sets the grass alight), the savanna some, more in its
// summer rains, the woods and plains their share, the jungle and the
// swamps more than any.
const climate = { wet: 1, target: 1, wait: 0 };
function climateHere(dt) {
  climate.wait -= dt;
  if (climate.wait <= 0) {
    climate.wait = 2;
    const p = camera.position, w = generator.getBiomeWeights(p.x, p.z, {});
    const summer = Math.max(0, 1 - seasonUniforms.uSpring.value - seasonUniforms.uAutumn.value - seasonUniforms.uWinter.value);
    const v = (w.desert ?? 0) * 0.12 + (w.saltFlat ?? 0) * 0.08 + (w.badlands ?? 0) * 0.35 + (w.savanna ?? 0) * (0.35 + 0.45 * summer)
      + ((w.jungle ?? 0) + (w.mangrove ?? 0) + (w.wetland ?? 0) + (w.redwood ?? 0) + 1.3 * (w.rainforest ?? 0)) * 1.25; // (the rainforest: rain most days)
    const known = (w.desert ?? 0) + (w.saltFlat ?? 0) + (w.badlands ?? 0) + (w.savanna ?? 0) + (w.jungle ?? 0) + (w.mangrove ?? 0) + (w.wetland ?? 0) + (w.redwood ?? 0) + (w.rainforest ?? 0);
    climate.target = Math.min(1.3, v + Math.max(0, 1 - known)); // (everywhere else: its full share)
  }
  climate.wet += (climate.target - climate.wet) * Math.min(1, dt / 8);
}

// A tornado's track: where it's torn the woods out (kept, so trees far
// off, not yet built when it passed, are gone too when you get there; and
// none grows on it till the woods come back, a week on).
function stormTrack(x0, z0, x1, z1) {
  const out = [], day = game.worldDay?.() ?? 0;
  for (const [x, z, r, d] of game.stormPaths ?? []) {
    if (day - d > 7.5) continue;
    if (x + r < x0 || x - r > x1 || z + r < z0 || z - r > z1) continue;
    out.push([x, z, r]);
  }
  return out;
}

// What the tornado tears up as it goes: every few metres of its track,
// round (x, z) within about `r` (its core: in it everything is taken; at its
// edge, some), `strength` 0..1, going along `dir`.
const BUILT_TOUGH = { stoneWall: 0.75, stoneFloor: 0.95, cutStoneWall: 0.8, cutStoneFloor: 0.95, stoneStairs: 0.9, cutStairs: 0.9, chimney: 0.6, stoneFence: 0.6, stoneWindow: 0.7, stoneDoor: 0.7, cutWindow: 0.75, cutDoor: 0.75, cellar: 1, anvil: 0.85, furnace: 0.6, logWall: 0.4, logFloor: 0.5, plankWall: 0.35 };
const unitHash = (x, z) => (((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) + 1) % 1;
function wreck(x, z, r, strength, dir) {
  const day = game.worldDay?.() ?? 0, cam = camera.position;
  const reach = r * 1.35;
  // (The track, kept: a mark every 30 m or so.)
  const paths = (game.stormPaths ??= []);
  const last = paths[paths.length - 1];
  if (!last || Math.hypot(last[0] - x, last[1] - z) > 25) {
    paths.push([Math.round(x), Math.round(z), Math.round(reach), +day.toFixed(3)]);
    if (paths.length > 600) paths.splice(0, paths.length - 600);
    game.dirty = true;
  }
  // The grass and turf stripped off it.
  grassCut.cut(x, z, reach, dayNight.day + dayNight.hour / 24);
  fires.scour(x, z, reach, 0.55 + 0.45 * strength);
  // The trees: snapped off or torn up and thrown down, the way the wind
  // goes round it (and on with it). Near you, each one comes crashing down;
  // further off, they're simply gone (its track keeps them so).
  let falls = 0;
  for (const hit of trees.within(x, z, reach)) {
    if (hit.t.removed) continue;
    const dx = hit.x - x, dz = hit.z - z, d = Math.hypot(dx, dz) || 0.01;
    const take = strength * (d < r ? 1.2 : 1 - (d - r) / (reach - r));
    if (unitHash(hit.x, hit.z) > take) continue;
    // (Thrown round with the winds: anticlockwise round it, and on with it.)
    const tx = -dz / d + dir.x * 0.8, tz = dx / d + dir.z * 0.8;
    const away = Math.atan2(tx, tz);
    const near = Math.hypot(hit.x - cam.x, hit.z - cam.z) < 220;
    // (In its heart, near you: some torn out whole and carried up and round in it.)
    const flying = game.felling.falling.filter((f) => f.fly).length;
    if (!hit.bush && near && d < r * 0.9 && strength > 0.4 && flying < 8 && unitHash(hit.z, hit.x) < 0.45) {
      game.felling.liftUp(hit, { x, z });
      falls++;
    } else if (!hit.bush && falls < 4 && near) {
      game.felling.blowDown(hit, away);
      falls++;
    } else game.felling.uproot(hit);
    game.dirty = true;
  }
  // What's built: ripped apart, the bits flung away round it. (A
  // stone house may stand through the edge of one; nothing of wood does
  // through its heart. The host's work, online: theirs is shared.)
  if (!weather.following) {
    for (const st of [...game.structures.list]) {
      const d = Math.hypot(st.x - x, st.z - z);
      if (d > reach) continue;
      const force = strength * (d < r ? 1 : 1 - (d - r) / (reach - r));
      const tough = BUILT_TOUGH[st.type] ?? 0;
      if (unitHash(st.x * 1.7 + st.id, st.z) > force * 1.25 - tough) continue;
      blowApart(st, x, z, strength, dir);
    }
  }
  // The animals caught in it: lifted and flung, and killed.
  for (const a of wildlife.animals) {
    if (!a.alive || Math.hypot(a.x - x, a.z - z) > r * 0.9 || (a.y ?? 0) > (chunks.groundHeightAt(a.x, a.z) || 0) + 6) continue;
    wildlife.hit(a, 999, { x, z });
  }
  // And anything lying about: swept up and flung.
  for (const dr of game.items.drops) {
    const d = Math.hypot(dr.x - x, dr.z - z);
    if (d > r || dr.stuck) continue;
    const vt = 24 * strength;
    dr.settled = false;
    dr.vy = 8 + 10 * Math.random() * strength;
    dr.vx = (-(dr.z - z) / (d || 1)) * vt + dir.x * 6;
    dr.vz = ((dr.x - x) / (d || 1)) * vt + dir.z * 6;
  }
}

// Something built, torn apart by a tornado: gone, and what it was made of
// (some of it), and whatever was in it, flung about in pieces.
function blowApart(st, x, z, strength, dir) {
  const pieces = [];
  const recipe = RECIPES.find((rc) => rc.id === st.type);
  for (const [id, n] of Object.entries(recipe?.needs ?? { stick: 2 })) {
    if (!ITEMS[id]?.weight || ITEMS[id].group === 'Trophies') continue;
    const keep = Math.floor(n * (0.25 + 0.3 * Math.random()));
    if (keep > 0) pieces.push({ id, count: keep });
  }
  for (const s of st.contents?.slots ?? []) if (s) pieces.push(s);
  game.structures.remove(st);
  const d = Math.hypot(st.x - x, st.z - z) || 1;
  for (const s of pieces) {
    const k = (0.6 + Math.random() * 0.8) * (14 + 16 * strength);
    game.items.drop({ ...s }, st.x, st.y + 1.5, st.z, {
      vy: 6 + Math.random() * 10 * strength,
      vx: (-(st.z - z) / d) * k + dir.x * 8 + (Math.random() - 0.5) * 6,
      vz: ((st.x - x) / d) * k + dir.z * 8 + (Math.random() - 0.5) * 6,
    });
  }
  if (Math.hypot(st.x - camera.position.x, st.z - camera.position.z) < 120) sound.call('crack', panTowards(camera, st.x, st.z), 1);
}

// Whether a tornado is in the offing: once a strong thunderstorm's built,
// in its season (late spring into early summer), over open country (the
// plains, the parkland, the savanna: not the woods, the mountains, the
// desert), in the afternoon or evening. Then one may drop out of it (about
// one storm in three like that), touching down a kilometre or so off,
// upwind, and coming on with the storm (from the south-west, mostly);
// passing by, or right over you.
const NATURAL_TORNADOES = false; // (set aside for now: they come only from the testing button)
function tornadoWatch(dt) {
  if (!NATURAL_TORNADOES) return;
  if (weather.following || game.mode === 'testing' && !weather.auto) return;
  if (weather.storm < 0.3) tornadoes.rolled = false;
  if (tornadoes.active || tornadoes.rolled || weather.storm < 0.75 || controls.mode !== 'walk' && game.mode !== 'creative') return;
  tornadoes.rolled = true;
  const t = seasons.time % 4, season = smoothstep(0.35, 0.65, t) * (1 - smoothstep(1.2, 1.45, t));
  const h = dayNight.hour, hours = h >= 12 && h < 22 ? 1 : h >= 22 || h < 2 ? 0.35 : 0.1;
  const p = camera.position, w = generator.getBiomeWeights(p.x, p.z, {});
  const open = Math.min(1, (w.temperate ?? 0) + (w.parkland ?? 0) + 0.8 * (w.savanna ?? 0) + 0.6 * (w.blackHills ?? 0)) * (1 - 0.7 * generator.getForestDensity(p.x, p.z)) * (1 - smoothstep(0.3, 0.6, generator.getMountainness(p.x, p.z)));
  if (Math.random() > 0.38 * season * hours * smoothstep(0.25, 0.6, open)) return;
  spawnTornado();
}
function spawnTornado({ near = null, delay = 50, back = null } = {}) {
  const p = camera.position;
  // (Coming from the south-west, give or take; a kilometre off, so it can be seen coming.)
  const heading = Math.PI * 0.25 + (Math.random() - 0.5) * 0.9; // (towards the north-east: +x, +z)
  const miss = near ?? (Math.random() < 0.45 ? (Math.random() - 0.5) * 120 : (Math.random() - 0.5) * 900);
  back ??= 700 + Math.random() * 500;
  const x = p.x - Math.sin(heading) * back + Math.cos(heading) * miss, z = p.z - Math.cos(heading) * back - Math.sin(heading) * miss;
  const o = { speed: 10 + Math.random() * 7, life: 170 + Math.random() * 170, R: 50 + Math.random() * 70, delay, seed: Math.floor(Math.random() * 1e9) };
  // (Online: the same one for everyone, on its way.)
  if (sync.online) sync.fx.push({ k: 'tornado', x: Math.round(x), z: Math.round(z), heading, ...o });
  return tornadoes.spawn(x, z, heading, o);
}

// Avalanches: after heavy snow, on the steep snowy slopes high above you,
// now and then one breaks away and comes down (see Avalanche); or you set
// one off yourself, running across a steep slope of deep snow.
const avalanches = new Avalanches(scene);
const snowLoad = new SnowLoad(scene); // (the snow building up where an avalanche may come down)
const slide = { wait: 5, rumble: 0, hit: 0 };
// Earthquakes, in the volcanic country: the ground heaving under you for
// a few seconds, a deep roar; rock shaken loose tumbling down the steep
// slopes; cracks torn open in the ground; every animal bolting.
const rockfalls = new Avalanches(scene, true);
// (How heavy each big one's tread is: see the animals' footfalls.)
const HEAVY_TREAD = { elephant: 1, hippo: 0.6, rhino: 0.7, mammoth: 1.1, bison: 0.38, moose: 0.32 };
const quake = { at: null, slot: -1, strength: 0, rumble: 0, hit: 0, fell: false, shake: 0 };
const CRACK = new THREE.Color(0x1c1612);
function quakeUpdate(dt) {
  const p = camera.position, T = mp.roomTime() ?? performance.now() / 1000;
  // (When: by the clock, so everyone near feels the same one. Where the
  // land's volcanic, or near a volcano that's awake: more often the nearer.)
  const volcanic = generator.getBiomeWeights(p.x, p.z, {}).volcanic ?? 0;
  const nearVolcano = Number.isFinite(volcanoes.nearest) ? Math.max(0, 1 - volcanoes.nearest / 2500) : 0;
  const prone = Math.max(smooth(0.2, 0.7, volcanic), nearVolcano);
  const slot = Math.floor(T / 300);
  if (slot !== quake.slot) {
    quake.slot = slot;
    if (prone > 0.05 && hash01(slot, 31) < 0.55 * prone && !quake.at) quake.at = { start: slot * 300 + 280 * hash01(slot, 32), dur: 7 + 8 * hash01(slot, 33), power: 0.5 + 0.5 * hash01(slot, 34) * prone };
  }
  quake.shake = 0;
  if (quake.at && T >= quake.at.start) {
    const q = quake.at, u = (T - q.start) / q.dur;
    if (u >= 1) {
      quake.at = null;
      quake.fell = false;
    } else {
      // (Swelling in, the worst of it, dying away.)
      quake.strength = q.power * smooth(0, 0.15, u) * (1 - smooth(0.6, 1, u));
      quake.shake = quake.strength;
      if ((quake.rumble -= dt) <= 0) (quake.rumble = 1.1), sound.call('rumble', 0, 0.5 + 0.5 * quake.strength);
      if (!quake.fell && u > 0.15 && !sheltered) {
        quake.fell = true;
        game.hotbar?.flash('Earthquake! Keep clear of the steep slopes');
        wildlife.startle(p.x, p.z, 180);
        // Cracks torn open in the ground round you: jagged, dark.
        for (let c = 0; c < 2 + Math.floor(q.power * 4); c++) {
          let x = p.x + (Math.random() - 0.5) * 50, z = p.z + (Math.random() - 0.5) * 50, h = Math.random() * 6.28;
          for (let s = 0, n = 6 + Math.floor(Math.random() * 10); s < n; s++) {
            const len = 0.8 + Math.random() * 1.8, y = chunks.groundHeightAt(x, z);
            if (!Number.isFinite(y) || waterAt(x, z)) break;
            traces.print(x, y, z, h, PRINT.square, len, 'crack', CRACK, groundNormal(x, z), 0.08 + 0.18 * q.power * (1 - s / n));
            x += Math.sin(h) * len * 0.9;
            z += Math.cos(h) * len * 0.9;
            h += (Math.random() - 0.5) * 1.1;
          }
        }
        // Rock shaken loose above you: a slope steep and high in view.
        if (!rockfalls.now) {
          for (let k = 0; k < 20; k++) {
            const a = Math.random() * 6.28, d = 30 + Math.random() * 120, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
            const g = chunks.groundHeightAt(x, z), e = 3, slope = Math.hypot(chunks.groundHeightAt(x + e, z) - chunks.groundHeightAt(x - e, z), chunks.groundHeightAt(x, z + e) - chunks.groundHeightAt(x, z - e)) / (2 * e);
            if (Number.isFinite(g) && slope > 0.7 && g > p.y + 6) {
              rockfalls.start(x, z, (px, pz) => chunks.groundHeightAt(px, pz), 12 + 18 * q.power);
              break;
            }
          }
        }
      }
    }
  }
  rockfalls.update(dt, (x, z) => chunks.groundHeightAt(x, z));
  // What the falling rock hits.
  const a = rockfalls.now;
  if (!a || controls.mode !== 'walk') return;
  quake.hit -= dt;
  const feet = p.y - controls.eyeHeight;
  for (const b of a.bits) {
    const v = Math.hypot(b.vx, b.vz);
    if (v < 3 || Math.abs(b.y - feet - 0.8) > 1.6 || Math.hypot(b.x - p.x, b.z - p.z) > b.size + 0.6) continue;
    if (quake.hit <= 0) {
      quake.hit = 1;
      game.hurt(6 + v * 1.5 * b.size, 'a rockfall');
      game.hotbar?.flash('Hit by falling rock!');
    }
    break;
  }
}
function snowSlopeAt(x, z) {
  const g = chunks.groundHeightAt(x, z), h = 2;
  const gx = (chunks.groundHeightAt(x + h, z) - chunks.groundHeightAt(x - h, z)) / (2 * h), gz = (chunks.groundHeightAt(x, z + h) - chunks.groundHeightAt(x, z - h)) / (2 * h);
  return { g, slope: Math.hypot(gx, gz), snow: printGround(x, z, g) === 'snow', down: Math.atan2(-gx, -gz) };
}
function startAvalanche(x, z) {
  avalanches.start(x, z, (px, pz) => chunks.groundHeightAt(px, pz), 35 + Math.random() * 40);
  slide.rumble = 0;
}
function avalancheUpdate(dt) {
  const p = camera.position;
  slide.wait -= dt;
  if (slide.wait <= 0 && !avalanches.now && !sheltered) {
    slide.wait = 2;
    // (Deep fresh snow on the mountains: after it's been snowing, in the winter.)
    const load = Math.min(1, seasonUniforms.uSnowfall.value * 1.2) * (0.4 + 0.6 * Math.min(1, weather.rain * 2 * (seasonUniforms.uWinter.value > 0.4 ? 1 : 0.3)));
    // (The snow building up on the steep slopes round you: see SnowLoad. An avalanche breaks away from the worst loaded, a crack opening first.)
    const ripe = load > 0.15 && Math.random() < 0.02 * load ? snowLoad.ripest(p.x, p.z, p.y) : null;
    if (ripe && !snowLoad.sites.some((s) => s.crack > 0)) {
      snowLoad.release(ripe, (s) => !avalanches.now && startAvalanche(s.x, s.z));
      sound.call('crack', 0, 0.35);
    } else if (load > 0.15 && generator.getMountainness(p.x, p.z) > 0.35 && Math.random() < 0.006 * load) {
      // Somewhere high above, steep and snowy, that you can see.
      const fwd = Math.atan2(-Math.sin(controls.euler?.y ?? 0), -Math.cos(controls.euler?.y ?? 0));
      for (let k = 0; k < 14; k++) {
        const a = fwd + (Math.random() - 0.5) * 2.2, d = 140 + Math.random() * 260, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d;
        const s = snowSlopeAt(x, z);
        if (s.snow && s.slope > 0.65 && s.g > p.y + 25) {
          startAvalanche(x, z);
          break;
        }
      }
    }
    // (Or set off under your own feet: sprinting across a steep slope of deep snow.)
    if (!avalanches.now && controls.mode === 'walk' && controls.sprinting && load > 0.3) {
      const s = snowSlopeAt(p.x, p.z);
      if (s.snow && s.slope > 0.75 && Math.random() < 0.08 * load) {
        startAvalanche(p.x - Math.sin(s.down) * 22, p.z - Math.cos(s.down) * 22);
        game.hotbar?.flash('The snow’s giving way above you: run sideways!');
      }
    }
  }
  avalanches.update(dt, (x, z) => chunks.groundHeightAt(x, z));
  {
    const load = Math.min(1, seasonUniforms.uSnowfall.value * 1.2) * (0.4 + 0.6 * Math.min(1, weather.rain * 2 * (seasonUniforms.uWinter.value > 0.4 ? 1 : 0.3)));
    snowLoad.update(dt, { eye: p, load: sheltered ? 0 : load, forward: Math.atan2(-Math.sin(controls.euler?.y ?? 0), -Math.cos(controls.euler?.y ?? 0)), slopeAt: snowSlopeAt, mountains: (x, z) => generator.getMountainness(x, z) });
  }
  const a = avalanches.now;
  if (!a) return;
  // Its roar, rolling down the mountain.
  slide.rumble -= dt;
  if (a.speed > 3 && slide.rumble <= 0 && a.front) {
    slide.rumble = 1.1;
    const d = Math.hypot(a.front.x - p.x, a.front.z - p.z);
    sound.call('rumble', panTowards(camera, a.front.x, a.front.z), Math.min(1, 0.25 + 120 / (d + 60)));
  }
  // What it catches: knocked down, carried along, buried.
  slide.hit -= dt;
  if (controls.mode !== 'walk') return;
  const feet = p.y - controls.eyeHeight;
  for (const b of a.bits) {
    const v = Math.hypot(b.vx, b.vz);
    if (v < 4 || Math.abs(b.y - feet - 0.8) > 2.5 || Math.hypot(b.x - p.x, b.z - p.z) > b.size + 1) continue;
    p.x += b.vx * dt * 0.85;
    p.z += b.vz * dt * 0.85;
    if (slide.hit <= 0) {
      slide.hit = 1.2;
      game.hurt(8 + v * 1.2, 'an avalanche');
      game.hotbar?.flash('Caught in the avalanche!');
    }
    break;
  }
}

const tornadoWind = {};
function tornadoUpdate(dt) {
  avalancheUpdate(dt);
  quakeUpdate(dt);
  tornadoWatch(dt);
  tornadoes.update(dt, {
    camera, light: ambientLight, wind: clouds.wind,
    ground: (x, z) => {
      const g = chunks.groundHeightAt(x, z);
      return Number.isFinite(g) ? g : generator.getBaseHeight(x, z);
    },
    wreck,
  });
  const p = camera.position;
  // The warning signs: hail, the sky going green-black. Said once.
  const threat = tornadoes.threat * smoothstep(0.4, 0.9, weather.storm + (tornadoes.active ? 1 : 0));
  if (tornadoes.active && !tornadoes.warned && threat > 0.3 && !sheltered) {
    tornadoes.warned = true;
    game.hud?.toast?.('The sky has gone a sickly green-black, and it is hailing: a tornado is coming. Get underground, into a cave, or get out of its way.');
  }
  rain.hail = threat * (tornadoes.now?.strength > 0 ? 0.5 : 1) * 0.8;
  // Its wind, where you are: blown about; in its core, lifted and thrown, battered by what's flying in it.
  const w = tornadoes.windAt(p.x, p.z, tornadoWind);
  let loud = 0, pan = 0;
  if (w) {
    loud = Math.min(1, 2.2 * Math.exp(-Math.max(0, w.d - w.R) / 450)) * (tornadoes.now?.strength ?? 0);
    pan = panTowards(camera, tornadoes.now.x, tornadoes.now.z);
    const outside = controls.mode === 'walk' && !sheltered && !game.sleeping; // (underground, in a cave: safe)
    if (outside && w.d < w.R * 4) {
      const k = w.d < w.R ? 0.6 : 0.35 * (w.R * 4 - w.d) / (w.R * 3);
      controls.blow(w.x * k, w.z * k, dt);
      if (w.core > 0.15 && controls.grounded) {
        // (Caught: up and away. The landing does the rest: see onLand.)
        controls.launch(w.x * 0.45, 10 + 14 * w.core, w.z * 0.45);
        game.hurt(8 + 14 * w.core, 'tornado');
      } else if (w.d < w.R * 1.6 && Math.random() < dt * 1.5) game.hurt(3 + Math.random() * 6, 'tornado'); // (struck by what's flying)
    }
  }
  tornadoes.sound = { loud, pan, hail: rain.hail * (sheltered ? 0.2 : 1) * Math.min(1, weather.rain + 0.3) };
}

// The sky under a tornadic storm: a sick green-black light.
const STORM_GREEN = new THREE.Color(0.32, 0.4, 0.32);
function stormTint() {
  const g = tornadoes.threat * smoothstep(0.4, 0.9, weather.storm) * (sheltered ? 0 : 1);
  if (g > 0.01) scene.fog.color.lerp(STORM_GREEN.clone().multiplyScalar(0.5 + 0.5 * Math.min(1, dayNight.light.intensity / 2)), 0.5 * g);
}
const fires = new Wildfires(scene);
// (Big spiders in the dark of the caves: see CaveSpiders. Killed, one leaves its silk.)
const spiders = new CaveSpiders(scene);
// (Out on the open sea: dolphins, whales, and in the trenches the Deep Coil. See SeaLife.)
const sea = new SeaLife(scene, addCloudShadow);
sea.onKill = (c) => {
  // (What's left to butcher: a great deal of meat and hide; the serpent, its trophy, sinking with it but not before it's cut free.)
  const y = Math.max(c.y + 0.5, camera.position.y - 1);
  if (c.kind === 'dolphin') game.items.drop({ id: 'rawMeat', count: 6 }, c.x, y, c.z);
  else if (c.kind === 'whale') (game.items.drop({ id: 'rawMeat', count: 30 }, c.x, y, c.z), game.items.drop({ id: 'hide', count: 6 }, c.x + 1, y, c.z));
  else {
    game.items.drop({ id: 'serpentScale', count: 1 }, camera.position.x, camera.position.y - 0.5, camera.position.z);
    game.items.drop({ id: 'rawMeat', count: 10 }, camera.position.x + 1, camera.position.y - 0.5, camera.position.z);
    (game.wildlife.bossDeaths ??= {})[c.key] = Math.round((dayNight.day + dayNight.hour / 24) * 100) / 100;
    game.progress?.add?.('trophy');
  }
  game.dirty = true;
};
const landmarks = new Landmarks(scene, generator); // (the twelve kinds of landmark: see landmarkSites)
// (Where the landmarks lie: worked out by the chunk workers, which know the
// land and its rivers already, not here: see LandmarkSites.lazy.)
landmarks.askSites = (squares) => chunks.mapTask({ kind: 'sites', squares }); // (on the map's workers, or any idle: see ChunkManager.mapTask)
generator.landmarks.lazy = chunks.workers.length > 0;
if (generator.caves) generator.caves.field.lazy = chunks.workers.length > 0; // (and the caves' natural openings: see CaveField.share)
const mineProps = new MineProps(scene); // (the old mines' timbers, rails and carts)
let mineWait = 0;
spiders.onKill = (s) => {
  if (!s.boss) return game.items.drop({ id: 'silk', count: 2 }, s.x, s.y + 0.5, s.z);
  // The Broodmother: her heart (one of the great beasts' trophies) and a mass of silk; not back in her chamber for some days.
  game.items.drop({ id: 'broodHeart', count: 1 }, s.x, s.y + 1, s.z);
  game.items.drop({ id: 'silk', count: 12 }, s.x + 1, s.y + 1, s.z);
  (game.wildlife.bossDeaths ??= {})[s.key] = Math.round((dayNight.day + dayNight.hour / 24) * 100) / 100;
  game.progress?.add?.('trophy');
  game.dirty = true;
};
// (What burns: the trees and bushes, each losing its leaves if it burns long: see Felling.scorch.)
fires.fuel = (x, z, r) => trees.within(x, z, r);
// (How much there is to burn at (x, z): the grass, thickest and driest on
// the savanna and the open plains; the woods and their litter; none on the
// water, the sand and salt, the snow, nor the bare rock up high.)
fires.fuelAt = (x, z) => {
  const h = generator.getBaseHeight(x, z);
  if (h < WORLD.seaLevel + 0.3 || waterAt(x, z, true)) return 0;
  const w = generator.getBiomeWeights(x, z, {});
  const dry = 1.15 * (w.savanna ?? 0) + 0.85 * ((w.temperate ?? 0) + (w.parkland ?? 0) + (w.cascades ?? 0) + (w.blackHills ?? 0)) + 0.75 * ((w.pine ?? 0) + (w.redwood ?? 0) + (w.smoky ?? 0))
    + 0.45 * ((w.jungle ?? 0) + (w.volcanic ?? 0) + (w.badlands ?? 0)) + 0.25 * ((w.wetland ?? 0) + (w.mangrove ?? 0)) + 0.03 * ((w.desert ?? 0) + (w.saltFlat ?? 0));
  // (Any other land, the newer kinds: as much as an ordinary wood; the rainforest, dripping wet, little.)
  const named = ['savanna', 'temperate', 'parkland', 'cascades', 'blackHills', 'pine', 'redwood', 'smoky', 'jungle', 'volcanic', 'badlands', 'wetland', 'mangrove', 'desert', 'saltFlat', 'rainforest'].reduce((a, k) => a + (w[k] ?? 0), 0);
  const fuelOther = 0.7 * Math.max(0, 1 - named) + 0.3 * (w.rainforest ?? 0);
  const dryAll = dry + fuelOther;
  let f = dryAll * (0.45 + 0.55 * generator.getGrassDensity(x, z)) + 0.45 * generator.getForestDensity(x, z) * Math.min(1, dryAll * 1.5);
  // (Green grass, growing and full of sap, hardly takes; dry grass goes up:
  // the savanna and the dry country, and everywhere late in the year.)
  const dryness = Math.min(1, Math.max(0, 0.3 + 0.7 * ((w.savanna ?? 0) + (w.desert ?? 0) + (w.badlands ?? 0)) + 0.35 * seasonUniforms.uAutumn.value - 0.25 * seasonUniforms.uSpring.value));
  f *= 0.35 + 0.65 * dryness;
  // (High up: thin grass, then bare rock and snow.)
  f *= 1 - Math.max(0, Math.min(1, (h - 110) / 60));
  // (Under the winter's snow, nothing burns.)
  f *= 1 - Math.min(1, seasonUniforms.uWinter.value * generator.getSeasonality(x, z) * 1.6);
  return Math.max(0, Math.min(1.5, f));
};
fires.onScorch = (t) => game.felling.scorch(t);
// Firebreaks: cut grass, worn paths, roads, dug plots and ditches (little left there to burn).
fires.bareAt = (x, z, size) => {
  let bare = grassCut.bareAt(x, z, size, dayNight.day + dayNight.hour / 24);
  if (bare < 0.9 && game.structures?.onRoad(x, z)) bare = 0.9;
  if (bare < 0.8) for (const s of game.structures?.list ?? []) if ((s.type === 'plot' || s.type === 'ditch') && Math.abs(s.x - x) < size + (s.len ?? 0) && Math.abs(s.z - z) < size + (s.len ?? 0)) (bare = Math.max(bare, s.type === 'plot' ? 0.8 : 0.6));
  return bare;
};
// Floods: after long heavy rain the rivers rise, brown and fast, up their
// banks; crops planted down by the water are washed out, and a bridge
// built low over a river can be carried away. They go down again when the
// rain stops.
const flood = { wet: 0, said: false, check: 0 };
function updateFloods(dt) {
  const heavy = weather.rain > 0.55 && !(seasonUniforms.uWinter.value > 0.6);
  flood.wet = Math.max(0, Math.min(420, flood.wet + (heavy ? dt : -dt * 0.6)));
  const target = smooth(90, 300, flood.wet);
  riverFlood.value += (target - riverFlood.value) * Math.min(1, dt / 40);
  if (riverFlood.value > 0.3 && !flood.said && !sheltered) {
    flood.said = true;
    game.hotbar?.flash('The rivers are rising after all this rain: keep your crops and camp off the low ground by the water');
  }
  if (riverFlood.value < 0.1) flood.said = false;
  if ((flood.check -= dt) > 0 || riverFlood.value < 0.5) return;
  flood.check = 3;
  const rise = riverFlood.value * FLOOD_RISE;
  for (const s of [...(game.structures?.list ?? [])]) {
    if (Math.hypot(s.x - camera.position.x, s.z - camera.position.z) > 400) continue;
    if (s.type === 'plot' && s.crop) {
      const w = generator.rivers.waterAt(s.x, s.z, 4);
      if (w && !w.pond && w.level + rise > chunks.groundHeightAt(s.x, s.z) - 0.05 && game.structures.washOut(s)) game.hotbar?.flash('The flood washed out a crop by the river');
    } else if ((s.type === 'logBridge' || s.type === 'ropeBridge') && game.structures.isBuilt(s) && riverFlood.value > 0.8) {
      const mx = s.x + Math.sin(s.rot) * (s.len ?? 6) / 2, mz = s.z + Math.cos(s.rot) * (s.len ?? 6) / 2;
      const w = generator.rivers.waterAt(mx, mz, 0);
      if (w && !w.pond && s.y + (s.rise ?? 0) / 2 < w.level + rise + 0.35) {
        game.structures.remove(s);
        game.dirty = true;
        sound.call('crack', panTowards(camera, mx, mz), 0.8);
        traces.splash(mx, w.level + rise, mz, 20, 3, 1.5);
        game.hotbar?.flash('The flood has carried away a bridge');
      }
    }
  }
}
// Fire season: how long since it last rained, in the hot months. A long
// dry spell leaves the land tinder-dry: fires catch more and spread far faster.
const fireSeason = { spell: 1, dryness: 0, lastDay: null, warned: false };
function updateFireSeason(raining) {
  const day = dayNight.day + dayNight.hour / 24;
  if (fireSeason.lastDay !== null) fireSeason.spell = raining ? 0 : fireSeason.spell + Math.max(0, Math.min(1, day - fireSeason.lastDay));
  fireSeason.lastDay = day;
  const summer = Math.max(0, 1 - seasonUniforms.uAutumn.value - seasonUniforms.uSpring.value - seasonUniforms.uWinter.value);
  fireSeason.dryness = smooth(0.6, 4, fireSeason.spell) * (0.25 + 0.75 * Math.max(summer, 0.6 * seasonUniforms.uAutumn.value)) * (1 - seasonUniforms.uWinter.value);
  if (fireSeason.dryness > 0.7 && !fireSeason.warned && controls.mode === 'walk') {
    fireSeason.warned = true;
    game.hotbar?.flash('A long dry spell: the land is tinder-dry and fire will race through it. Cut firebreaks (a sickle, a path) round your camp');
  }
  if (fireSeason.dryness < 0.3) fireSeason.warned = false;
}
const volcanoes = new Volcanoes(scene);
const sandstorm = new Sandstorm(scene, Rain);
const devils = new DustDevils(scene);
const ambientLight = new THREE.Color();
const insects = new Insects(scene, addCloudShadow);
chunks.addLayer(rivers);
chunks.addLayer(createReedLayer(WORLD));
chunks.addLayer(createLilyLayer(WORLD));
chunks.addLayer(createVentLayer(WORLD));
let screeWait = 0;
const geysers = createGeyserLayer(WORLD);
chunks.addLayer(geysers);
const coralLayer = createCoralLayer(WORLD);
chunks.addLayer(coralLayer);
chunks.addLayer(createMushroomIslandLayer(WORLD));
chunks.addLayer(createLeafLayer());
const mushrooms = createMushroomLayer();
chunks.addLayer(mushrooms);
const lavaLayer = createLavaLayer(WORLD);
lavaLayer.ground = (x, z) => chunks.groundHeightAt(x, z); // (flows settle onto the land as drawn: see LavaLayer)
chunks.addLayer(lavaLayer);
const seaCoast = createSeaCoastLayer(WORLD, terrainMaterial);
chunks.addLayer(seaCoast);
chunks.addLayer(createKelpLayer(WORLD));
chunks.addLayer(createSeaweedLayer(WORLD));
const logs = createLogLayer(WORLD);
chunks.addLayer(logs);
const roots = createRootLayer(WORLD); // (the roots at big trees' feet, and bare over cut banks)
chunks.addLayer(roots);
chunks.addLayer(createFlowerLayer(WORLD));
// Petrified forests, giant flower meadows, glowing swamps (see WonderLayer).
const wonders = createWonderLayer(WORLD);
scene.add(wonders.swarm);
chunks.addLayer(wonders);
const understory = createUnderstoryLayer(WORLD);
chunks.addLayer(understory);
chunks.addLayer(trees);
const farTrees = createFarTreeLayer(WORLD);
farTrees.prepare(renderer); // (the furthest trees' pictures)
scene.add(farTrees.group);
chunks.addLayer(farTrees);
// (The trees' shadows drawn from plainer shapes than the trees, the difference finer than a shadow shows: see plainTree.)
{
  const draw = renderer.shadowMap.render;
  renderer.shadowMap.render = (lights, scene, camera) => {
    if (!lights.length) return;
    trees.forShadows(true);
    try {
      draw.call(renderer.shadowMap, lights, scene, camera);
    } finally {
      trees.forShadows(false);
    }
  };
}
chunks.addLayer(grass);
chunks.addLayer(farGrass);
const caves = createCaveLayer(WORLD);
chunks.addLayer(caves);
// (The iron ore lying in the caves, to pick up: see GroundItems.addCave.)
caves.onFinds = (cx, cz, features, group) => game.items.addCave(cx, cz, features, group);
caves.onGone = (cx, cz) => game.items.removeCave(cx, cz);
chunks.addLayer(createEntranceLayer(WORLD, caves.material));
chunks.addLayer(rocks);
// Ships wrecked on the beaches (see WreckLayer): their sea chests set out by the Game.
const wrecks = createWreckLayer(WORLD);
chunks.addLayer(wrecks);
// Drowned cities far out at sea (see SunkenCityLayer): their strongrooms' chests set out by the Game.
const cities = createSunkenCityLayer(WORLD);
chunks.addLayer(cities);
// The ruins of old strongholds, here and there (see RuinLayer): their chests set out by the Game.
const ruins = createRuinLayer(WORLD);
chunks.addLayer(ruins);
// (No trees growing up through them: each stands in its own clearing.)
const LANDMARK_CLEAR = { elderTree: 26, stoneArch: 34, crystalLake: 40, standingStones: 16, sunkenForest: 46, petrifiedLog: 20, boneField: 18, hotPools: 22, greatSinkhole: 60, glacier: 95 };
trees.keepOut = (x0, z0, x1, z1) => [
  ...ruins.sitesNear((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 80, generator).map((s) => [s.x, s.z, s.keep ? 72 : s.size + 3]), // (the Royal Keep's town round it too)
  // (And none along a tornado's track, till the woods grow back over it: see wreck.)
  ...stormTrack(x0, z0, x1, z1),
  // (Nor in a landmark's hollow or about it: each stands in its own clearing.)
  // (The Cascades' falls keep their own clear of trees where they're placed: see treePlacement.)
  ...generator.landmarks.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 300).filter((s) => s.kind !== 'falls' && s.kind !== 'glacier').map((s) => [s.x, s.z, LANDMARK_CLEAR[s.kind] ?? 16]),
  // (A glacier's long tongue of ice: clear all down it.)
  ...generator.landmarks.near((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 300).filter((s) => s.kind === 'glacier').flatMap((s) => {
    const G = generator.landmarks.glacierShape(s), out = [];
    for (let u = -150; u <= 170; u += 40) out.push([s.x + G.dx * u, s.z + G.dz * u, u > 100 ? 50 : 75]);
    return out;
  }),
];
chunks.addLayer(createSnowLayer(WORLD, rocks)); // (after the rocks: it caps their boulders)
// The clouds' shadows slide over the land, the trees, grass, rocks and water (see cloudShadow).
for (const m of [terrainMaterial, trees.material, trees.leafMaterial, grass.material, farGrass.material, rocks.material, farTrees.material, farTrees.cardMaterial, logs.material, roots.material, water.material, water.simMaterial, rivers.material]) if (m) addCloudShadow(m);

/**
 * What you'd stand on at (x, z) from feet height `feetY`: the terrain, or a
 * cave floor underground. The cave system reads the same procedural field
 * the cave meshes are built from, so floors, walls and roofs match them.
 */
let floorTop = null; // (see the Game, below: what's laid on the ground)
// (Trees you've felled, lying where they came down: see Felling.trunkTopAt; set once the game's made.)
let felledTop = null;
function groundAt(x, feetY, z) {
  const g = generator.caves.groundAt(x, feetY, z, chunks.groundHeightAt(x, z));
  // Boulders are solid: you stand on their tops (and walk into their sides as walls).
  if (!g.inCave) g.height = Math.max(g.height, rocks.surfaceAt(x, z), ruins.surfaceAt(x, z, feetY), landmarks.surfaceAt(x, z), geysers.surfaceAt?.(x, z) ?? -Infinity, felledTop?.(x, z) ?? -Infinity); // (and a tree you've felled, lying where it came down)
  // (A log: stood on; but one lying up across a boulder, with head room
  // under it, walked in under, its trunk the roof overhead.)
  if (!g.inCave) {
    const lg = logs.spanAt(x, z);
    if (lg && lg.top > g.height) {
      if (feetY > (lg.bottom + lg.top) / 2 || lg.bottom - g.height < 2.0) g.height = lg.top;
      else (g.inCave = true), (g.ceiling = Math.min(g.ceiling ?? Infinity, lg.bottom));
    }
  }
  // (On a floor you've laid: its boards or flags.)
  const floor = floorTop?.(x, z, feetY);
  if (floor !== null && floor !== undefined) g.height = Math.max(g.height, floor);
  // (The giant mushrooms' caps, underground and on the mushroom islands: stood on, once you're up there.)
  const cap = shroomCapAt(x, z, feetY);
  if (cap > g.height) g.height = cap;
  // The great boulders: stood on from above; under the curve of a side,
  // where there's room to stand, walked in under (its rock the roof
  // overhead); and where the gap's too low, a wall.
  if (!g.inCave) {
    const span = generator.greatBoulderAt(x, z);
    if (span && span[1] > g.height) {
      if (feetY > (span[0] + span[1]) / 2 || span[0] - g.height < 2.2) g.height = span[1];
      else (g.inCave = true), (g.ceiling = Math.min(g.ceiling ?? Infinity, span[0]));
    }
  }
  // The roofs of sea caves and spans of sea arches: stood on from above,
  // swum or walked under from below.
  const over = g.height < WORLD.seaLevel + 40 ? generator.overhangAt(x, z) : null;
  if (over && feetY > over.bottom) g.height = Math.max(g.height, over.top);
  // A frozen lake or pond: you walk out on the ice.
  if (!g.inCave) {
    const water = waterAt(x, z, true);
    if (water?.frozen) g.height = Math.max(g.height, water.level);
  }
  return g;
}

/**
 * The water's surface at (x, z) and its current: { level, fx, fz, speed },
 * or null on dry land. The sea or a lake where the land dips under it; a
 * river, stream or pond where one runs (the higher of the two). Frozen
 * over (a lake or pond in a cold winter, as the water draws its ice) it's
 * no water to swim in, but ice to walk on: null, unless `ice` is asked for,
 * then with `frozen` set.
 */
// The beavers on their ponds round about (see landmarkSites: beaverPond).
const dens = new Map(); // site key -> { animals, back }
let denWait = 0;
function denLife(dt) {
  denWait -= dt;
  const p = camera.position;
  if (denWait <= 0 && !sheltered) {
    denWait = 1;
    for (const b of landmarks.built.values()) {
      const s = b.site;
      if (s.kind !== 'beaverPond') continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      let den = dens.get(s.key);
      if (d > 160) {
        if (den) for (const a of den.animals) a.gone = true;
        dens.delete(s.key);
        continue;
      }
      if (d > 140 || (den && (den.animals.some((a) => a.alive && !a.gone) || worldTime() < den.back))) continue;
      if (den?.emptied) continue; // (all of them killed: none here now)
      den = { animals: [], back: 0 };
      const home = { x: s.x, z: s.z };
      if (s.kind === 'beaverPond') {
        // (The beavers: out on their pond, about the lodge.)
        const pool = generator.landmarks.poolsOf(s)[0];
        if (!pool) continue;
        home.x = pool.x;
        home.z = pool.z;
        for (let k = 0; k < 2 + Math.floor(Math.random() * 2); k++) {
          const a = Math.random() * Math.PI * 2, d = pool.r * (0.2 + Math.random() * 0.5);
          const b = wildlife.spawn('beaver', pool.x + Math.cos(a) * d, pool.z + Math.sin(a) * d, { water: true });
          if (b) (b.home = home), den.animals.push(b);
        }
      }
      dens.set(s.key, den);
    }
  }
  for (const den of dens.values()) if (den.animals.length && den.animals.every((a) => !a.alive && !a.gone)) den.emptied = true;
}
const worldTime = () => performance.now() / 1000;

// Thin ice: early in the winter and at the thaw it creaks and cracks under
// you; run on it, or stand too long where it's thinnest, and you go
// through into the freezing water. The hole stays open a while.
var iceHoles = []; // { x, z, r, until (world day), mesh } (var: waterAt may be asked before this line runs)
const iceWalk = { stress: 0, crackWait: 0 };
function thinIce(dt) {
  const day = dayNight.day + dayNight.hour / 24;
  for (let k = iceHoles.length - 1; k >= 0; k--) {
    if (day < iceHoles[k].until) continue;
    scene.remove(iceHoles[k].mesh);
    iceHoles.splice(k, 1);
  }
  if (controls.mode !== 'walk' || controls.swimming || sheltered) return (iceWalk.stress = 0);
  const p = camera.position, feet = p.y - controls.eyeHeight, w = waterAt(p.x, p.z, true);
  if (!w?.frozen || Math.abs(feet - w.level) > 0.3 || !(w.thick < 0.14)) return (iceWalk.stress = Math.max(0, iceWalk.stress - dt));
  const thin = 1 - w.thick / 0.14; // (0 sound enough .. 1 hardly there)
  const load = controls.sprinting ? 2.2 : controls.moving ? 0.6 : 0.35;
  iceWalk.stress += dt * load * thin * thin * 0.5;
  iceWalk.crackWait -= dt * (0.5 + load) * (0.3 + thin);
  if (iceWalk.crackWait <= 0) {
    iceWalk.crackWait = 1.2 + Math.random() * 2;
    sound.call('crack', (Math.random() - 0.5) * 0.6, 0.35 + 0.4 * thin);
    if (thin > 0.4 && iceWalk.stress > 0.4) game.hotbar?.flash('The ice is cracking under you!');
  }
  if (iceWalk.stress < 1) return;
  // Through it!
  iceWalk.stress = 0;
  const geo = new THREE.CircleGeometry(1.6, 9);
  const pos = geo.attributes.position;
  for (let i = 1; i < pos.count; i++) pos.setXY(i, pos.getX(i) * (0.8 + Math.random() * 0.4), pos.getY(i) * (0.8 + Math.random() * 0.4));
  const hole = new THREE.Group();
  const water = new THREE.Mesh(geo.rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1c3440, flatShading: true }));
  water.position.y = 0.02;
  hole.add(water);
  // (Broken slabs of ice tipped up round its edge.)
  const slabMat = new THREE.MeshLambertMaterial({ color: 0xcfe4ee, flatShading: true });
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + Math.random() * 0.5, slab = new THREE.Mesh(new THREE.BoxGeometry(0.5 + Math.random() * 0.6, 0.1, 0.4 + Math.random() * 0.5), slabMat);
    slab.position.set(Math.cos(a) * 1.5, 0.05, Math.sin(a) * 1.5);
    slab.rotation.set((Math.random() - 0.5) * 0.7, -a, (Math.random() - 0.5) * 0.7);
    hole.add(slab);
  }
  hole.position.set(p.x, w.level, p.z);
  scene.add(hole);
  iceHoles.push({ x: p.x, z: p.z, r: 1.4, until: day + 0.6, mesh: hole });
  traces.splash(p.x, w.level, p.z, 14, 2.2, 1.2);
  sound.call('bigsplash', 0, 0.9);
  sound.call('crack', 0, 1);
  game.hotbar?.flash('You went through the ice! Get out before the cold takes you');
}

// The kinds of cave, for the panel (in the order of CaveField.biomeAt).
const CAVE_NAMES = ['Cave', 'Lush cave', 'Volcanic cave', 'Ice cave', 'Sandstone cave', 'Crystal caverns', 'Mushroom forest', 'Root cave', "Spiders' den", 'Silver Mist Caverns', 'Firefly Hollow'];

// How much (x, z) is the open sea, for the tide (as the water's drawn: see waterData), remembered by 32 m squares.
const seaShares = new Map();
function seaShare(x, z) {
  const key = Math.floor(x / 32) * 65536 + Math.floor(z / 32);
  let v = seaShares.get(key);
  if (v === undefined) {
    if (seaShares.size > 20000) seaShares.clear();
    v = smooth(0.35, 0.6, generator.getOceanness(Math.floor(x / 32) * 32 + 16, Math.floor(z / 32) * 32 + 16));
    seaShares.set(key, v);
  }
  return v;
}
// The surf at (x, z) on an open beach (see WaterLayer.surfAt): the swash's
// sheet over the sand, a breaker coming down. Null off the open coast.
function surfAt(x, z) {
  if (sheltered) return null;
  const ground = chunks.groundHeightAt(x, z);
  if (!Number.isFinite(ground) || ground > WORLD.seaLevel + 3 || ground < WORLD.seaLevel - 5) return null;
  const share = seaShare(x, z);
  if (share < 0.05) return null;
  const e = 6, gx = (chunks.groundHeightAt(x + e, z) - chunks.groundHeightAt(x - e, z)) / (2 * e), gz = (chunks.groundHeightAt(x, z + e) - chunks.groundHeightAt(x, z - e)) / (2 * e);
  const still = WORLD.seaLevel + tide.value * share;
  const s = water.surfAt(x, z, still - ground, Math.hypot(gx, gz), share);
  if (!s) return null;
  s.ground = ground;
  s.still = still;
  s.upX = gx;
  s.upZ = gz;
  return s;
}
function waterAt(x, z, ice = false, natural = false) {
  // Underground: the still lakes of the great chambers, the rivers in the
  // rock, the pools on cave floors (or lava). Not the sea or the rivers
  // far overhead.
  if (sheltered && !natural) {
    const w = generator.caves.waterAt(x, camera.position.y - 1.2, z);
    // (An underground river runs, and carries you, or your raft, along it.)
    const fl = w?.river ? generator.caves.field.riverFlow(x, z) : null;
    return w ? { level: w.level, fx: fl?.fx ?? 0, fz: fl?.fz ?? 0, speed: w.river ? 1.6 : 0, cave: true, lava: w.lava } : null;
  }
  const ground = chunks.groundHeightAt(x, z);
  // (The sea's level, with the tide: risen up the beaches or fallen back off them; on the open sea only.)
  const seaLevel = tide.value !== 0 && ground < WORLD.seaLevel + 1 ? WORLD.seaLevel + tide.value * seaShare(x, z) : WORLD.seaLevel;
  let found = ground < seaLevel ? { level: seaLevel, fx: 0, fz: 0, speed: 0, lake: true } : null;
  // (A river in flood: up its banks, and quicker. Out to where it's spilt over them.)
  const rise = riverFlood.value * FLOOD_RISE;
  let r = generator.rivers.waterAt(x, z, rise > 0.02 ? 4.5 : 0);
  // (The monsoon forest's creeks and ponds: dry beds outside the rains, as Seasons.seasonalWater draws them.)
  if (r?.dry) {
    const st = ((seasonUniforms.uSeasonTime.value % 4) + 4) % 4;
    const rains = smoothstep(0.05, 0.3, st) * (1 - smoothstep(1.9, 2.2, st)); // (wet through spring and summer, dry through autumn and winter)
    if (rains < 0.5) r = null;
  }
  const up = r && !r.pond && r.level > WORLD.seaLevel + 0.35 ? rise : 0;
  if (r && (rise <= 0.02 || r.level + up > ground + 0.02) && (!found || r.level + up > found.level)) found = { level: r.level + up, fx: r.fx, fz: r.fz, speed: r.pond ? 0 : (0.6 + Math.min(2.4, Math.max(0, r.drop) * 6)) * (1 + riverFlood.value), pond: r.pond, big: !!r.big, half: r.half, hot: r.tint === 2, warm: !!r.warm, flood: up > 0.05 };
  // (A flash flood down a dry wash: see FlashFloods.)
  const ff = flashFloods.waterAt(x, z);
  if (ff && ff.level > ground + 0.02 && (!found || ff.level > found.level)) found = ff;
  // (A landmark's lake or pool: the crystal lake, the falls' basin, the hot pools...)
  const lw = landmarks.waterAt(x, z, ground);
  // (Tar's no water: you wade in it, stuck, never swim. See the collide hook.)
  if (lw && !lw.tar && (!found || lw.level > found.level)) found = lw;
  if (found && (found.lake || (found.pond && !found.hot))) {
    const winter = smooth(0.35, 0.8, seasonUniforms.uWinter.value);
    if (winter > 0.5) {
      const cold = generator.getSeasonality(x, z) * (found.lake ? 1 - generator.getOceanness(x, z) : 1);
      found.frozen = winter * cold > 0.6;
      found.thick = winter * cold - 0.6; // (how sound the ice is: thin at first, and as the thaw comes)
      // (Where you've gone through it: open water, till it freezes over again.)
      if (found.frozen && iceHoles?.length) for (const h of iceHoles) if (Math.hypot(x - h.x, z - h.z) < h.r) found.frozen = false;
    }
  }
  if (found?.frozen && !ice) return null;
  return found;
}

// The water the animals (and the fish and insects) ask about: the same spot asked again in the same
// frame (an animal standing still, or looked at twice in one step) answered from memory, not
// worked out again. Only the very same spot, and only till the next frame.
const wildWater = new Map();
function wildWaterAt(x, z) {
  const key = `${x},${z}`;
  let w = wildWater.get(key);
  if (w === undefined) {
    if (wildWater.size > 20000) wildWater.clear();
    wildWater.set(key, (w = waterAt(x, z)));
  }
  return w;
}

// --- Tracks and splashes --------------------------------------------------------
const printColour = new THREE.Color(), SNOW_PRINT = new THREE.Color(0.42, 0.48, 0.62);
const printNormal = new THREE.Vector3();
/**
 * What the ground at (x, z) takes a footprint in: 'snow', 'sand' or
 * 'mud' (with the print's colour in printColour), or null (grass, rock).
 */
function printGround(x, z, y) {
  const cold = generator.getSeasonality(x, z);
  const jitter = generator.getColorJitter(x, z);
  generator.surfaceColor(x, z, y + jitter, 1, printColour, jitter);
  const c = printColour;
  const snowy = (seasonUniforms.uSnowfall.value > 0.3 && cold > 0.3) || seasonUniforms.uWinter.value * cold > 0.55 || Math.min(c.r, c.g, c.b) > 0.78;
  if (snowy) return printColour.copy(SNOW_PRINT).multiplyScalar(0.5 + 0.5 * Math.min(1, dayNight.hemi.intensity)), 'snow';
  const w = generator.getBiomeWeights(x, z, {});
  const shore = y < WORLD.seaLevel + 5.5 ? generator.getShore(x, z, y) : null;
  const river = generator.rivers.at(x, z, 3.5);
  const muddy = (river && river.d < river.half + 3.5) || w.wetland > 0.5;
  const sandy = w.desert > 0.5 || shore?.kind === 'sand';
  if (!muddy && !sandy) return null;
  printColour.multiplyScalar(muddy ? 0.45 : 0.6);
  return muddy ? 'mud' : 'sand';
}
function groundNormal(x, z) {
  const e = 0.5;
  return printNormal.set(chunks.groundHeightAt(x - e, z) - chunks.groundHeightAt(x + e, z), 2 * e, chunks.groundHeightAt(x, z - e) - chunks.groundHeightAt(x, z + e)).normalize();
}
/**
 * A footfall at (x, z) heading `heading` (the player's boot, or an
 * animal's hoof or paw): a print in soft ground, a splash in water.
 */
// (The top of the deep snow, where it lies: its slope, for a footprint to lie flat on it.)
const snowTop = (x, z) => chunks.groundHeightAt(x, z) + snowBlanket.depthAt(x, z);
function snowNormal(x, z) {
  const e = 0.3;
  return printNormal.set(snowTop(x - e, z) - snowTop(x + e, z), 2 * e, snowTop(x, z - e) - snowTop(x, z + e)).normalize();
}
function footfall(x, z, heading, shape, size, loud = 0.5, track = false) {
  const water = waterAt(x, z, true);
  const deep = snowBlanket.depthAt(x, z);
  const y = chunks.groundHeightAt(x, z) + deep; // (in the deep snow: on its top)
  if (!Number.isFinite(y) || water?.frozen) return; // (none on the ice)
  // (Splashing through the swash running up the beach, too.)
  const surf = !water && surfAt(x, z);
  if (surf?.swash) {
    traces.splash(x, y + surf.thick, z, 4 + Math.round(loud * 5), 1 + loud * 1.4, 0.4 + loud * 0.5);
    if (Math.hypot(x - camera.position.x, z - camera.position.z) < 25) sound.call('splash', panTowards(camera, x, z), 0.2 + 0.3 * loud);
    return;
  }
  if (water && water.level > y + 0.02) {
    traces.splash(x, water.level, z, 5 + Math.round(loud * 6), 1.2 + loud * 1.6, 0.5 + loud * 0.6);
    if (Math.hypot(x - camera.position.x, z - camera.position.z) < 25) sound.call('splash', panTowards(camera, x, z), 0.25 + 0.4 * loud);
    return;
  }
  let kind = deep > 0.04 ? (printColour.copy(SNOW_PRINT).multiplyScalar(0.5 + 0.5 * Math.min(1, dayNight.hemi.intensity)), 'snow') : printGround(x, z, y);
  // (An animal's tracks show faintly even in the grass and the dirt: to follow.)
  if (!kind && track) {
    const jitter = generator.getColorJitter(x, z);
    generator.surfaceColor(x, z, y + jitter, 1, printColour, jitter);
    printColour.multiplyScalar(0.72);
    kind = 'grass';
  }
  if (kind) traces.print(x, y, z, heading, shape, size, kind, printColour, deep > 0.04 ? snowNormal(x, z) : groundNormal(x, z));
}
// Tracks to follow: where the animals have gone lately (a mark every few
// metres of each one's way), with now and then its droppings, and a twig
// snapped where a big one's pushed through the woods. Read when you crouch
// and look at the ground (see Game: readTracks).
const trackLog = [];
const DUNG = new THREE.Color(0x3a2a1a), TWIG = new THREE.Color(0xb89868);
function logTrack(a, x, z, size) {
  const last = a.lastTrack;
  if (last && Math.hypot(x - last.x, z - last.z) < 2.5) return;
  a.lastTrack = { x, z };
  trackLog.push({ x, z, kind: a.kind, heading: a.heading, t: performance.now() / 1000 });
  if (trackLog.length > 2400) trackLog.splice(0, 400);
  const y = chunks.groundHeightAt(x, z);
  if (!Number.isFinite(y) || waterAt(x, z)) return;
  if (Math.random() < 0.035) {
    // (Droppings: a little heap of them.)
    for (let k = 0; k < 4; k++) traces.print(x + (Math.random() - 0.5) * 0.18, y, z + (Math.random() - 0.5) * 0.18, Math.random() * 6.28, PRINT.rabbit, 0.05 + size * 0.15, 'dung', printColour.copy(DUNG).multiplyScalar(0.8 + Math.random() * 0.4), groundNormal(x, z));
  }
  if (size * a.scale > 0.1 && Math.random() < 0.06 && stepSurface(x, z) === 'leaves') {
    // (A twig snapped under a big one's weight, its pale broken wood showing.)
    traces.print(x, y, z, Math.random() * 6.28, PRINT.rabbit, 0.35, 'twig', printColour.copy(TWIG), groundNormal(x, z));
  }
}
/** The freshest tracks near (x, z) (within r): { kind, heading, age (s) }, or null. */
function readTracks(x, z, r) {
  let best = null;
  const now = performance.now() / 1000;
  for (let k = trackLog.length - 1; k >= 0; k--) {
    const t = trackLog[k];
    if (now - t.t > 600) break;
    if (Math.abs(t.x - x) > r || Math.abs(t.z - z) > r || Math.hypot(t.x - x, t.z - z) > r) continue;
    best = { kind: t.kind, heading: t.heading, age: now - t.t };
    break;
  }
  return best;
}
// Blood, where a wounded animal's been.
const BLOOD = new THREE.Color(0x6a0a0a);
function bleed(x, z, amount = 1) {
  const y = chunks.groundHeightAt(x, z);
  if (!Number.isFinite(y) || waterAt(x, z)) return;
  traces.print(x, y, z, Math.random() * 6.28, PRINT.paw, 0.12 + 0.12 * amount * Math.random(), 'blood', printColour.copy(BLOOD).multiplyScalar(0.8 + Math.random() * 0.4), groundNormal(x, z));
}
// Your own heart, loud in your ears: when you're badly hurt, or when
// something is stalking you, coming for you (quicker, the nearer it is).
const crownFrom = { x: 0, z: 0, set: false };
const pulse = { wait: 0 }, hushState = { v: 0 }, daySeason = { wait: 0, k: 0 }, chill = { blur: 0 };
function heartbeat(dt) {
  if (controls.mode !== 'walk' || !game.survival?.alive || game.mode === 'creative') return;
  const p = camera.position;
  const near = wildlife.menace(p.x, p.z);
  const fear = Math.max(Math.min(1, Math.max(0, (35 - near) / 30)), Math.min(1, Math.max(0, (35 - game.survival.health) / 30)), Math.min(1, Math.max(0, ((game.survival.deepHot ?? 0) - 40) / 80)));
  if (fear <= 0.02) return void (pulse.wait = 0);
  pulse.wait -= dt;
  if (pulse.wait > 0) return;
  pulse.wait = 60 / (72 + 70 * fear); // (beats a minute)
  sound.call('heartbeat', 0, 0.25 + 0.5 * fear);
}
// The player's steps and strokes.
const walker = { x: null, z: null, left: false, wet: false, stroke: 0, since: 0, airborne: false, fall: 0, hit: 0 };
function playerTraces(dt) {
  const pos = camera.position;
  if (walker.x === null) (walker.x = pos.x), (walker.z = pos.z);
  const moved = Math.hypot(pos.x - walker.x, pos.z - walker.z);
  const water = controls.mode === 'walk' ? waterAt(pos.x, pos.z) : null;
  const feet = pos.y - controls.eyeHeight;
  const inWater = !!water && feet < water.level + 0.05;
  // Into the water from above: a big splash.
  if (inWater && !walker.wet && controls.velocityY < -3) {
    traces.splash(pos.x, water.level, pos.z, 30, 4, 2.2);
    sound.call('bigsplash', 0, 0.8);
  }
  walker.wet = inWater;
  // In the surf: jumping in it and landing back in it splash; a breaker
  // coming down on you, or the swash's white water rushing past, throws
  // spray all round you (and shoves you a little up the beach).
  if (controls.mode === 'walk') {
    const air = !controls.grounded && !controls.swimming;
    const surf = feet < WORLD.seaLevel + 3.5 ? surfAt(pos.x, pos.z) : null;
    const wetFeet = (water && feet < water.level + 0.3) || surf?.swash;
    const level = water ? water.level : surf ? surf.ground + surf.thick : feet;
    if (air && !walker.airborne && wetFeet && controls.velocityY > 1) {
      traces.splash(pos.x, level, pos.z, 12, 2, 1.4); // (jumping up out of it)
      sound.call('splash', 0, 0.45);
    }
    if (!air && walker.airborne && wetFeet && walker.fall < -2) {
      traces.splash(pos.x, level, pos.z, 18 + Math.round(Math.min(20, -walker.fall * 2)), 2.5, 1.8); // (coming down in it)
      sound.call(walker.fall < -6 ? 'bigsplash' : 'splash', 0, 0.6);
    }
    walker.fall = air ? Math.min(walker.fall, controls.velocityY) : 0;
    walker.airborne = air;
    walker.hit -= dt;
    if (surf && walker.hit <= 0) {
      const breaking = surf.breaker && feet < surf.still + surf.height + 0.6;
      const rush = surf.swash && surf.front && surf.rushing > 0.6;
      if (breaking || rush) {
        walker.hit = breaking ? 1.6 : 1.2;
        const big = breaking ? Math.min(1.6, 0.6 + surf.height) : 0.5;
        const y = breaking ? surf.still + surf.height * 0.6 : surf.ground + surf.thick;
        for (let k = 0; k < 3; k++) {
          const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 0.9;
          traces.splash(pos.x + Math.cos(a) * r, y, pos.z + Math.sin(a) * r, Math.round(10 * big), 2 * big, 1.6 * big);
        }
        sound.call(breaking ? 'bigsplash' : 'splash', 0, 0.35 + 0.4 * big);
        if (breaking && controls.push) {
          const g = Math.hypot(surf.upX, surf.upZ) || 1;
          controls.push.x += (surf.upX / g) * 2.2 * big;
          controls.push.z += (surf.upZ / g) * 2.2 * big;
        }
      }
    }
  }
  if (controls.swimming && inWater) {
    walker.stroke -= dt;
    if (walker.stroke <= 0 && moved > 0.3) {
      walker.stroke = 0.7;
      traces.splash(pos.x, water ? water.level : pos.y, pos.z, 4, 1.3, 1.1);
      sound.call('swim', 0, 0.4);
    }
    if (moved > 0.3) (walker.x = pos.x), (walker.z = pos.z);
    return;
  }
  if (moved > 20) (walker.x = pos.x), (walker.z = pos.z); // (flown or teleported)
  // (A step at a person's own pace: about two a second walking, three
  // running, slower creeping; never a rapid patter however fast you go.)
  walker.since += dt;
  const pace = controls.crouch ? 0.72 : controls.sprinting ? 0.34 : 0.52;
  if (controls.mode !== 'walk' || !controls.grounded || moved < 0.35 || walker.since < pace) return;
  walker.since = 0;
  const heading = Math.atan2(pos.x - walker.x, pos.z - walker.z);
  walker.left = !walker.left;
  const side = walker.left ? 0.13 : -0.13;
  footfall(pos.x + Math.cos(heading) * side, pos.z - Math.sin(heading) * side, heading, PRINT.square, 0.28, 0.6); // (square: a blocky foot)
  snowBlanket.wade(pos.x, pos.z, (x, z) => chunks.groundHeightAt(x, z)); // (and the furrow through the deep snow)
  // The sound of it: the footstep on what's underfoot, and now and then (and
  // always over a stick lying there) a branch cracking under it in the woods.
  const loud = (controls.crouch ? 0.35 : controls.sprinting ? 1.1 : 0.7) * (game.inventory.feet ? 0.7 : 1); // (soft boots: quieter)
  const surface = stepSurface(pos.x, pos.z, pos.y - controls.eyeHeight);
  if (surface !== 'water') sound.step(surface, loud);
  // Pushing through tall grass, or the bushes and low leaves: their rustle round your legs.
  const cover = surface === 'grass' || surface === 'leaves' ? game.player.cover ?? 0 : 0;
  if (cover > 0.4) sound.call('brush', (Math.random() - 0.5) * 0.4, loud * Math.min(1, 0.4 + cover));
  else if (controls.speedFactor < 0.9) sound.call('brush', (Math.random() - 0.5) * 0.4, loud * 0.8);
  else {
    // (Through the ferns and big-leaved plants of the forest floor: their leaves swishing past your legs.)
    const fern = plantsAt(pos.x, pos.z);
    if (fern > 0.1) sound.call('brush', (Math.random() - 0.5) * 0.4, loud * (0.5 + 0.5 * fern));
  }
  const stick = game.items.lying?.(pos.x, pos.z, 0.6, 'stick');
  if (stick || (surface === 'leaves' && Math.random() < (controls.sprinting ? 0.12 : 0.05))) sound.call('crack', 0, (stick ? 0.8 : 0.55) * (controls.crouch ? 0.5 : 1));
  walker.x = pos.x;
  walker.z = pos.z;
}
// The surf: every wave you see burst against the rocks near you, you hear
// (each spot's spray bursts on its own beat, see SeaCoastLayer; the crashes
// of those near you in the same moment heard as one, from where they are).
const surfHeard = { t: null, last: -1 };
function surfSound() {
  const T = seaCoast.time, P = seaCoast.surfPeriod;
  const prev = surfHeard.t;
  surfHeard.t = T;
  if (prev === null || T <= prev || T - prev > 1) return;
  const p = camera.position, C = WORLD.chunkSize;
  const ccx = Math.floor(p.x / C), ccz = Math.floor(p.z / C);
  let loud = 0, px = 0, pz = 0, rockW = 0, rockSum = 0;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const spots = seaCoast.surfNear.get(`${ccx + dx},${ccz + dz}`);
      if (!spots) continue;
      for (const s of spots) {
        const d = Math.hypot(s.x - p.x, s.z - p.z);
        if (d > 110) continue;
        // (How rocky the shore round you is, for the surf's sound: see Sound.ambience.)
        const near = Math.min(1, 30 / (d + 12));
        rockW += near;
        rockSum += s.rock * near;
        // (Its burst comes at when·P past each whole period.)
        if (Math.floor((T - s.when * P) / P) === Math.floor((prev - s.when * P) / P)) continue;
        if (s.rock < 0.35) continue; // (on sand the surf rolls in: no burst on rocks)
        const v = (0.4 + 0.6 * s.rock) * near * seaCoast.surfShown(s.open ?? 1); // (none in a still, sheltered cove)
        if (v <= 0.01) continue;
        loud += v;
        px += s.x * v;
        pz += s.z * v;
      }
    }
  }
  if (rockW > 0.05) sound.coastRock = (sound.coastRock ?? 0.5) + (rockSum / rockW - (sound.coastRock ?? 0.5)) * 0.05;
  if (loud > 0.05 && T - surfHeard.last > 0.9) {
    surfHeard.last = T;
    sound.call('wave', panTowards(camera, px / loud, pz / loud), Math.min(0.4, 0.1 + loud * 0.12)); // (over the rocky coast's own roar)
  }
}
/**
 * How the land between you and a sound at (x, z) changes it (see
 * Sound.from): thick woods soak it up and take its highs; a hill or a
 * ridge in the way all but cuts it off, leaving the low rumble; over open
 * water it carries, clear, further than it would. { gain, cutoff (Hz) }.
 */
const heard = { gain: 1, cutoff: 20000 };
function hearing(x, z) {
  const c = camera.position, d = Math.hypot(x - c.x, z - c.z);
  heard.gain = 1;
  heard.cutoff = 20000;
  if (d < 10 || sheltered) return heard;
  const n = Math.min(10, Math.ceil(d / 14)), step = d / n;
  const sy = chunks.groundHeightAt(x, z) + 1;
  let woods = 0, blocked = 0, water = 0;
  for (let k = 1; k < n; k++) {
    const u = k / n, px = c.x + (x - c.x) * u, pz = c.z + (z - c.z) * u;
    const g = chunks.groundHeightAt(px, pz);
    if (!Number.isFinite(g)) continue;
    const line = c.y + ((Number.isFinite(sy) ? sy : c.y) - c.y) * u;
    if (g > line + 1.5) blocked += Math.min(1, (g - line - 1.5) / 6);
    if (waterAt(px, pz)) water++;
    else woods += generator.getForestDensity(px, pz) * step;
  }
  const wf = water / Math.max(1, n - 1), bf = Math.min(1, blocked / Math.max(1, (n - 1) * 0.35));
  heard.gain = Math.exp(-woods * 0.012) * (1 - 0.75 * bf) * (1 + 0.8 * wf * Math.min(1, d / 60));
  heard.cutoff = Math.max(500, 20000 * Math.exp(-woods / 70) * (1 - 0.85 * bf));
  return heard;
}

/** What's underfoot at (x, z), for the sound of a footstep (see Sound.step). */
function stepSurface(x, z, feetY = null) {
  // (On something built, a floor or stairs, or up on a ruin's stone: wood or stone underfoot.)
  if (feetY !== null) {
    const built = game.structures.surfaceKind(x, z, feetY);
    if (built) return built;
    if (Math.abs(ruins.surfaceAt(x, z, feetY) - feetY) < 0.35) return 'rock';
  }
  // (Down in the caves: the rock, or the crystal of the crystal caverns, the moss of the lush caves, the ash and cinders of the volcanic ones.)
  if (sheltered && feetY !== null) {
    const kind = generator.caves.biomeAt(x, feetY + 0.5, z);
    const w = waterAt(x, z, true);
    if (w && w.level > feetY - 0.05 && !w.lava) return 'water';
    return { 1: 'moss', 2: 'gravel', 3: 'ice', 5: 'crystal', 6: 'moss', 7: 'dirt', 10: 'moss' }[kind] ?? 'rock';
  }
  const y = chunks.groundHeightAt(x, z);
  const water = waterAt(x, z, true);
  if (water && !water.frozen && water.level > y + 0.02) return 'water';
  if (water?.frozen && water.level > y - 0.3) return 'ice'; // (out on a frozen lake or pond)
  if (rocks.surfaceAt(x, z) > y + 0.1) return 'rock'; // (up on a boulder)
  const kind = printGround(x, z, y);
  if (kind) return kind; // (snow, mud or sand)
  // Grey ground (rock, scree, the bare mountains) or steep ground: rock.
  generator.surfaceColor(x, z, y + generator.getColorJitter(x, z), groundNormal(x, z).y, printColour, generator.getColorJitter(x, z));
  const hi = Math.max(printColour.r, printColour.g, printColour.b), lo = Math.min(printColour.r, printColour.g, printColour.b);
  const w = generator.getBiomeWeights(x, z, {});
  // (The black cinders of the volcanic country, and the loose scree of the badlands and the mountains' grey slopes: gravel.)
  if (w.volcanic > 0.5 || (hi - lo < 0.18 * hi && (w.badlands > 0.4 || generator.getMountainness(x, z) > 0.55) && groundNormal(x, z).y > 0.8)) return 'gravel';
  if (hi - lo < 0.18 * hi) return 'rock';
  const forest = generator.getForestDensity(x, z);
  if (w.pine + w.redwood + (w.rainforest ?? 0) + w.jungle > 0.5 || (w.temperate + w.smoky > 0.5 && forest > 0.55)) return 'leaves';
  if (w.savanna + w.badlands > 0.6) return 'dirt';
  return 'grass';
}
const ANIMAL_PRINTS = {
  deer: [PRINT.hoof, 0.11], elk: [PRINT.hoof, 0.1], moose: [PRINT.hoof, 0.16], bison: [PRINT.hoof, 0.17], blackBear: [PRINT.paw, 0.22], grizzly: [PRINT.paw, 0.26],
  rabbit: [PRINT.rabbit, 0.09], hare: [PRINT.rabbit, 0.06], wolf: [PRINT.paw, 0.12], wolfPup: [PRINT.paw, 0.07], coyote: [PRINT.paw, 0.09], fox: [PRINT.paw, 0.07],
  sheep: [PRINT.hoof, 0.08], boar: [PRINT.hoof, 0.1], cougar: [PRINT.paw, 0.12], turkey: [PRINT.paw, 0.1], duck: [PRINT.paw, 0.05],
  tiger: [PRINT.paw, 0.15], lion: [PRINT.paw, 0.14], jaguar: [PRINT.paw, 0.12], panther: [PRINT.paw, 0.12], hyena: [PRINT.paw, 0.1], panda: [PRINT.paw, 0.18],
  mountainGoat: [PRINT.hoof, 0.07], horse: [PRINT.hoof, 0.13], camel: [PRINT.paw, 0.17], elephant: [PRINT.square, 0.4], hippo: [PRINT.square, 0.26],
  crocodile: [PRINT.paw, 0.14], scorpion: [PRINT.square, 0.025], crab: [PRINT.square, 0.02], seaTurtle: [PRINT.square, 0.12], seal: [PRINT.square, 0.14], salamander: [PRINT.paw, 0.05],
  // (Those without legs of their own to step with: see Wildlife.#prints. A snake's a smooth trail; a bird on the ground, its little forked feet.)
  snake: [PRINT.square, 0.06], python: [PRINT.square, 0.12], monkey: [PRINT.paw, 0.06],
  songbird: [PRINT.paw, 0.025], starling: [PRINT.paw, 0.025], crow: [PRINT.paw, 0.04], gull: [PRINT.paw, 0.045], hawk: [PRINT.paw, 0.05], owl: [PRINT.paw, 0.05], eagle: [PRINT.paw, 0.06],
};

// Start somewhere with mountains in view: scan a few spots for a tall one.
// (later: survival's search for green ground done a little at a time,
// behind the loading screen, see loadingFrame: it can take a while, laying
// out the rivers as it goes, and the page mustn't freeze meanwhile.)
let spawnSearch = null; // { steps, done(at) }
const WAIT = Symbol('wait'); // (what a step of the search yields when it's only waiting on the builders: see loadingFrame)
let searchAt = null; // (the spot the search is looking at just now: its rivers laid out on the builders too, see loadingFrame)
// The highest land round the middle of the world (a 3.2 km square, every 160 m): where you start
// is found from it (see placeCamera). The same answer worked out here or by a builder.
function highestNearMiddle() {
  let best = { x: 0, z: 0, h: -Infinity };
  for (let i = 0; i < 400; i++) {
    const x = (i % 20) * 160 - 1600;
    const z = Math.floor(i / 20) * 160 - 1600;
    const h = generator.landHeight(x, z); // (the land before any rivers: quick, and near enough)
    if (h > best.h) best = { x, z, h };
  }
  return best;
}

let readyPeak = null; // (the highest land, asked for already while the menu was up: see getReady)
function placeCamera(onGround = false, later = false) {
  if (onGround && later && chunks.workers.length) {
    // (A new world, the builders there: the highest land looked for by one of them, the search
    // for where you start waiting on it (as the land does, till it's found: see loadingFrame).
    // The same answer; and whatever rivers it lays out on the way (a volcano's lava running down
    // to one, say: many seconds' work) are shared with the other builders, who'll want them for
    // the land round where you start, rather than worked out here and then again there.)
    let best = null, found = null;
    const peak = readyPeak;
    spawnSearch = {
      steps: (function* () {
        // (The great rivers round the middle first, by all the builders at once: they're needed for
        // where you start anyway, and if the highest land's a volcano, whose lava runs down to one,
        // the one builder looking for it would lay them all out by itself.)
        for (let since = performance.now(); !peak && !['regions', 'done', 'none'].includes(chunks.prepareAround(0, 0, true)) && performance.now() - since < 40000; ) yield WAIT;
        (peak ?? chunks.task({ kind: 'peak' })).then((b) => (best = b), () => (best = highestNearMiddle()));
        while (!best) yield WAIT;
        found = placeFrom(best, true, true);
        return yield* found.steps;
      })(),
      done: (at) => found.done(at),
    };
    return;
  }
  const s = placeFrom(highestNearMiddle(), onGround, later);
  if (s) spawnSearch = s;
}

// Where you start, from the highest land round the middle (see highestNearMiddle): off to its
// south-east, looking at it. Returns the search for green ground still to make ({ steps, done }),
// if it's to be made a step at a time; else places you now.
function placeFrom(best, onGround, later) {
  // Stand off to the south-east of the peak, looking at it.
  const x = best.x + 300;
  const z = best.z + 360;
  // (Survival: standing on the ground, somewhere green: out of the desert, on dry land. Otherwise high above it, flying: the rivers needn't be worked out for this.)
  const look = () => controls.lookAt(new THREE.Vector3(best.x, best.h * 0.5, best.z));
  const stand = (at) => {
    camera.position.set(at.x, Math.max(generator.getHeight(at.x, at.z), WORLD.seaLevel) + controls.eyeHeight + 0.3, at.z);
    look();
  };
  if (onGround && later) {
    camera.position.set(x, Math.max(generator.landHeight(x, z) + 50, 70), z); // (meanwhile)
    return { steps: greenGroundSteps(x, z), done: stand };
  }
  if (onGround) stand(greenGround(x, z));
  else camera.position.set(x, Math.max(generator.landHeight(x, z) + 50, 70), z);
  look();
  return null;
}

// The nearest spot to (x, z) that's dry land, not high on a peak, well
// away from desert, salt flat and badlands, in woods or foothills where
// flint and stones lie about, and by a stream or river (searched outward in rings).
function greenGround(x, z) {
  const steps = greenGroundSteps(x, z);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
/**
 * The rivers round (px, pz) laid out, a step at a time: by the idle
 * builders where there are any (many at once: see ChunkManager.prepareAround),
 * this thread only waiting on them and finishing off the great rivers once
 * their courses are in; by this thread alone where there are none (or if
 * they've gone quiet a good while: it carries on itself).
 */
function* riversAround(px, pz) {
  let since = performance.now(), last = null;
  for (;;) {
    const state = chunks.prepareAround(px, pz);
    if (state === 'none' || state === 'done') break;
    const p = chunks.preparing, now = `${state} ${p?.asked.size} ${p?.out}`;
    if (now !== last) (last = now), (since = performance.now());
    if (performance.now() - since > 25000) break; // (no word from them a good while: on alone)
    // (On 'finish' too: a builder's putting the great rivers in the index, see ChunkManager.prepareAround.)
    // (Only waiting: nothing more to do this frame, see loadingFrame.)
    yield WAIT;
  }
  yield* generator.rivers.prepare?.(px, pz) ?? [];
}

/** The same, a step at a time (each yield a moment to let the page breathe). */
function* greenGroundSteps(x, z) {
  const dry = (w) => (w.desert ?? 0) + (w.saltFlat ?? 0) + (w.badlands ?? 0);
  const ok = (px, pz) => {
    const h = generator.landHeight(px, pz);
    if (!(h > WORLD.seaLevel + 2 && h < WORLD.seaLevel + 260)) return false;
    const w = generator.getBiomeWeights(px, pz, {});
    if (dry(w) >= 0.02) return false;
    // (And where flint and stones lie about to be picked up: woods, or the foothills. See GroundItems.)
    const wooded = Math.max(generator.getForestDensity(px, pz) * ((w.temperate ?? 0) + (w.smoky ?? 0) + (w.pine ?? 0) + (w.blackHills ?? 0) + (w.wetland ?? 0)), w.jungle ?? 0, 0.6 * (w.pine ?? 0), 0.6 * (w.smoky ?? 0));
    const mount = generator.getMountainness(px, pz);
    return wooded > 0.45 || (mount > 0.35 && mount < 0.75);
  };
  // (Best of all, by running water: a stream or a river within a short walk, not standing in it.)
  const byWater = (px, pz) => {
    const w = generator.rivers.at(px, pz, 45);
    return !!w && !w.pond && w.d > w.half + 3;
  };
  let fallback = null;
  if (ok(x, z)) {
    searchAt = { x, z };
    yield* riversAround(x, z);
    if (byWater(x, z)) return { x, z };
    fallback = { x, z };
  }
  for (let r = 100; r <= 9000; r += 100) {
    const n = Math.max(8, Math.round(r / 50));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (!ok(px, pz)) continue;
      fallback ??= { x: px, z: pz };
      searchAt = { x: px, z: pz };
      yield* riversAround(px, pz); // (the rivers there laid out, a piece at a time)
      if (byWater(px, pz)) return { x: px, z: pz };
      yield; // (the rivers there laid out: that's the slow part)
    }
    yield;
    if (fallback && r > 4000) return fallback; // (no running water anywhere near: green ground will do)
  }
  if (fallback) return fallback;
  return { x, z };
}

// Walking into a tree: a knock on the trunk and its leaves shaking, once
// as you come up against it (not again while you lean on it).
const bumped = { touching: false, at: 0 };
function treeBump(dx, dz) {
  const push = Math.hypot(dx, dz), now = performance.now();
  const touching = push > 0.002;
  if (touching && !bumped.touching && now - bumped.at > 700 && controls.mode === 'walk') {
    bumped.at = now;
    // (From the side the trunk is on: opposite the way it pushed you.)
    const k = 50 / push;
    sound.call('treebump', panTowards(camera, camera.position.x - dx * k, camera.position.z - dz * k) * 0.6, controls.sprinting ? 0.9 : controls.crouch ? 0.35 : 0.6);
  }
  bumped.touching = touching;
}

// Third person (F3): you, seen from a few metres behind and a little above,
// the camera drawn in short of anything in the way (the ground, a hill).
// Only the drawing: everything else goes on from your own eyes.
let thirdPerson = false;
let selfFigure = null;
let EMPTY_GEO = null;
// (Your look: see character.js and the Character page.)
let myLook = loadLook(), lookKey = JSON.stringify(myLook);
onLook((l) => {
  myLook = l;
  lookKey = JSON.stringify(l);
  game.look = l;
  // (The arms you see in front of you, swimming and gliding: your skin, your sleeves.)
  for (const m of [game.armMaterials, game.gliderArmMaterials]) if (m) m[0].color.setHex(l.skin), m[1].color.setHex(l.shirt);
});
const eyeSaved = new THREE.Vector3(), behind = new THREE.Vector3();
// (Off the ground: jumping, falling, gliding. For your figure's pose, and the others' view of you online.)
function airFlags() {
  const walk = controls.mode === 'walk' && !controls.swimming;
  return { air: walk && !controls.grounded && !game.mount, rising: controls.velocityY > 0.5, glide: walk && !!controls.gliding };
}
function thirdPersonView(dt, now) {
  const on = thirdPerson && !loading && (controls.mode === 'walk' || controls.mode === 'fly') && !game.sleeping;
  if (game.hand) game.hand.visible = !on;
  // (Through your own eyes, on foot: your body and legs there under you when you look down; no head, and the arms are the hand's.)
  const legs = !on && !loading && controls.mode === 'walk' && !controls.swimming && !game.sleeping && !game.ghost && !game.mount && game.survival.alive && !game.climbing;
  if (!on && !legs) {
    if (selfFigure) selfFigure.root.visible = false;
    return null;
  }
  if (selfFigure && selfFigure.lookKey !== lookKey) (scene.remove(selfFigure.root), (selfFigure = null)); // (your look changed: dressed anew)
  if (!selfFigure) (selfFigure = new Remote(scene, { id: 'me', name: 'You', colour: '#c8965a', look: myLook })), (selfFigure.lookKey = lookKey);
  selfFigure.tag.visible = false;
  selfFigure.head.visible = !legs;
  for (const a of selfFigure.arms) a.visible = !legs;
  // (Through your own eyes: the body itself left out too, only the legs under it; it would fill the view looking down.)
  selfFigure.bodyGeo ??= selfFigure.body.geometry;
  // (Your body there under you too, looking down: chest, belly and legs; only the head and the arms left out.)
  selfFigure.body.geometry = selfFigure.bodyGeo;
  if (legs) {
    const p = camera.position, yaw = controls.euler.y, back = 0.3;
    const moved = selfFigure.last ? Math.hypot(p.x - selfFigure.last.x, p.z - selfFigure.last.z) / Math.max(dt, 1e-3) : 0;
    selfFigure.last = { x: p.x, z: p.z };
    selfFigure.speedOverride = (selfFigure.speedOverride ?? 0) + (Math.min(moved, 12) - (selfFigure.speedOverride ?? 0)) * Math.min(1, dt * 8);
    const t = now / 1000, me = { crouch: controls.crouch, sprint: controls.sprinting, swim: false, fly: false, pose: null, ...airFlags() };
    selfFigure.push([p.x + Math.sin(yaw) * back, p.y - controls.eyeHeight, p.z + Math.cos(yaw) * back, yaw, 0, packFlags(me, mp.items)], t);
    selfFigure.update(dt, t + 0.15, mp.items);
    selfFigure.setWet(game.survival?.wet ?? 0);
    return null;
  }
  // (How fast you're going, eased: so the stride's swing and rhythm follow it.)
  const p = camera.position, moved = selfFigure.last ? Math.hypot(p.x - selfFigure.last.x, p.z - selfFigure.last.z) / Math.max(dt, 1e-3) : 0;
  selfFigure.last = { x: p.x, z: p.z };
  selfFigure.speedOverride = (selfFigure.speedOverride ?? 0) + (Math.min(moved, 12) - (selfFigure.speedOverride ?? 0)) * Math.min(1, dt * 8);
  const flying = controls.mode === 'fly';
  const t = now / 1000, me = { crouch: controls.crouch, sprint: controls.sprinting || (flying && selfFigure.speedOverride > 4.5), swim: controls.swimming || (flying && controls.underwater), fly: false, pose: game.pose(), ...airFlags() };
  // (On a horse: sat in its saddle, facing the way it goes, bounced with its stride.)
  const m = game.mount;
  if (m) me.ride = true;
  const seatY = m ? m.y + 1.5 * m.scale - 0.92 + (game.rideBob ?? 0) : camera.position.y - controls.eyeHeight;
  selfFigure.push([m ? m.x : camera.position.x, seatY, m ? m.z : camera.position.z, m ? m.heading + Math.PI : controls.euler.y, controls.euler.x, packFlags(me, mp.items)], t);
  selfFigure.update(dt, t + 0.15, mp.items); // (drawn as you are now, not a moment behind as the others are)
  selfFigure.setWet(game.survival?.wet ?? 0); // (soaked: darker, see Remote.setWet)
  eyeSaved.copy(camera.position);
  camera.getWorldDirection(behind);
  // (Back along the way you look, a little up: stopped short of the ground.)
  const want = 3.6;
  let reach = want;
  // (Not through a tree trunk, a wall or a roof behind you, either.)
  const back = behind.clone().negate();
  const trunk = trees.pick(eyeSaved, back, want);
  if (trunk) reach = Math.min(reach, Math.max(0.4, trunk.distance - 0.5));
  const built = game.structures.pick(eyeSaved, back, want);
  if (built) reach = Math.min(reach, Math.max(0.4, built.distance - 0.4));
  for (let d = 0.4; d <= reach; d += 0.3) {
    const x = eyeSaved.x - behind.x * d, y = eyeSaved.y - behind.y * d + d * 0.12, z = eyeSaved.z - behind.z * d;
    const g = chunks.groundHeightAt(x, z);
    if (Number.isFinite(g) && y < g + 0.35) {
      reach = Math.max(0.4, d - 0.3);
      break;
    }
  }
  camera.position.set(eyeSaved.x - behind.x * reach, eyeSaved.y - behind.y * reach + reach * 0.12, eyeSaved.z - behind.z * reach);
  return eyeSaved;
}

const webStuck = { on: false };
const seaBoat = {}; // (where the boat you're in was a frame ago: its speed, for the dolphins to ride its bow)
const controls = new PlayerControls(camera, canvas, {
  groundAt,
  terrainAt: (x, z) => chunks.groundHeightAt(x, z),
  seaLevel: WORLD.seaLevel,
  waterAt,
  // (Where the water's surface is just now, its waves and all: see waterSurface.)
  surfaceAt: (x, z, w) => waterSurface(x, z, w),
  collide: (position, radius) => {
    const feet = position.y - controls.eyeHeight;
    const bx = position.x, bz = position.z;
    trees.collide(position, radius, WORLD.chunkSize);
    shroomCollide(position, radius, feet);
    wonderCollide(position, radius, feet, WORLD.chunkSize);
    treeBump(position.x - bx, position.z - bz);
    // (Into the leaves a little way, not through them; and they slow you.)
    controls.speedFactor = trees.leaves(position, radius, feet, controls.eyeHeight + 0.1, crownFrom.set ? crownFrom : null) * (game.structures.onRoad(position.x, position.z) ? 1.3 : 1); // (quicker on a paved road)
    if (game.time < (game.rootedUntil ?? 0)) controls.speedFactor = 0; // (standing to a stroke of the shovel)
    // (Wading in a tar pit: stuck fast, a slow drag through it, no jumping out.)
    const tar = landmarks.waterAt(position.x, position.z, feet - 0.05);
    controls.noJump = !!tar?.tar;
    if (tar?.tar) controls.speedFactor *= 0.3;
    // (Wading in a river: its current pulls at your legs, the deeper the
    // harder, and far harder in a flood, during and after a storm.)
    if (!controls.swimming && controls.mode === 'walk' && !sheltered) {
      const rw = waterAt(position.x, position.z);
      if (rw && !rw.lake && !rw.pond && rw.speed > 0 && rw.level > feet + 0.15) {
        const deep = Math.min(1, (rw.level - feet) / 1.1), pull = rw.speed * (0.25 + 0.75 * deep) * (0.6 + 0.8 * riverFlood.value);
        controls.blow((rw.fx ?? 0) * pull * 3, (rw.fz ?? 0) * pull * 3, 1 / 60);
      }
    }
    if (sand.slow < 1) (controls.speedFactor *= sand.slow), (controls.noJump = true); // (in quicksand)
    if (game.blocking) controls.speedFactor *= 0.55; // (guard up: going carefully)
    controls.speedFactor *= game.dragSlow; // (hauling a carcass on a rope)
    // (Through a spider's web in the caves: it clings, and you tear through it slowly.)
    const web = sheltered ? generator.caves?.webAt?.(position.x, feet + 1, position.z) ?? 0 : 0;
    if (web > 0) {
      controls.speedFactor *= 1 - 0.8 * Math.min(1, web * 1.6);
      if (!webStuck.on) (webStuck.on = true), game.hotbar?.flash('Caught in a web: tear through it slowly (or burn it with a torch). The spiders feel it'), sound.call('brush', 0, 0.6), spiders.tugged?.(position.x, feet + 1, position.z);
    } else webStuck.on = false;
    game.structures.collide(position, radius, feet);
    ruins.collide(position, radius, feet);
    generator.caves.collide(position, radius, feet);
    bodiesCollide(position, radius, feet);
    // (Where you were, clear: see trees.leaves.)
    crownFrom.x = position.x;
    crownFrom.z = position.z;
    crownFrom.set = true;
  },
});

// The jungle temples' traps (see RuinLayer): a plate that shoots darts from
// the walls when it's trodden on, then has to be reset (a while); spikes
// that hurt as long as you're among them.
const trapState = { sprung: new Map(), spikeWait: 0 };
function templeTraps(dt) {
  trapState.spikeWait = Math.max(0, trapState.spikeWait - dt);
  const p = camera.position, now = performance.now() / 1000;
  // (A sprung trap setting itself again, after a while: heard if you're near it.)
  for (const [key, at] of trapState.sprung) {
    if (now - at < 20) continue;
    trapState.sprung.delete(key);
    const [x, z] = trapState.where?.get(key) ?? [p.x, p.z], d = Math.hypot(x - p.x, z - p.z);
    if (d < 40) sound.from(x, z), sound.call('trapReset', panTowards(camera, x, z), 0.7 * (1 - d / 40));
  }
  if (controls.mode !== 'walk' || !game.survival.alive || (peaceful?.checked ?? false)) return;
  const feet = p.y - controls.eyeHeight, t = ruins.trapAt(p.x, p.z, feet);
  if (!t) return;
  if (t.kind === 'darts') {
    if (trapState.sprung.has(t.key)) return;
    trapState.sprung.set(t.key, now);
    (trapState.where ??= new Map()).set(t.key, [t.x, t.z]);
    sound.call('plate', 0, 0.9);
    // (The darts from the walls either side, a moment after the plate goes down.)
    setTimeout(() => sound.call('darts', (Math.random() - 0.5) * 1.2, 0.85), 120 + Math.random() * 120);
    game.hurt(controls.crouch ? 6 : 14, 'a dart trap');
    if (Math.random() < 0.4) game.survival.poison(15);
    game.hotbar?.flash('Click... darts fly from the walls!');
  } else if (trapState.spikeWait <= 0) {
    trapState.spikeWait = 0.7;
    game.hurt(9, 'a spike pit');
    sound.call('spikes', (Math.random() - 0.5) * 0.4, 0.8);
    game.hotbar?.flash('Spikes!');
  }
}

// The jungle's lost temples, heard as you come near and go in among them:
// water dripping in their chambers, the old stone settling and grit
// trickling down, the vines stirring, the wind moaning through their
// doorways, bats in the dark, a snake in the stones; and round about, up in
// the canopy, the monkeys, parrots and frogs. Each from somewhere of its own
// in or round the temple, and never twice alike (see Sound's own).
const TEMPLE_SOUNDS = [
  // [sound, how often (a second, close by), where ('in' its middle, 'walls', 'canopy' round about), how loud]
  ['chamberDrip', 0.3, 'in', 0.7],
  ['stoneSettle', 0.05, 'walls', 0.7],
  ['pebbles', 0.06, 'walls', 0.55],
  ['vines', 0.18, 'walls', 0.55],
  ['templeWind', 0.04, 'in', 0.6],
  ['bats', 0.02, 'in', 0.5],
  ['whine', 0.06, 'walls', 0.35],
  ['flybuzz', 0.05, 'walls', 0.35],
  ['hiss', 0.012, 'walls', 0.35],
  ['chatter', 0.035, 'canopy', 0.7],
  ['howler', 0.01, 'canopy', 0.9],
  ['parrot', 0.03, 'canopy', 0.6],
  ['toucan', 0.02, 'canopy', 0.6],
  ['treefrog', 0.03, 'canopy', 0.5],
];
function templeAmbience(dt) {
  if (!ruins.templesNear || game.sleeping) return;
  const p = camera.position, t = ruins.templesNear(p.x, p.z, 50)[0];
  if (!t) return;
  const d = Math.hypot(p.x - t.x, p.z - t.z), near = Math.max(0, Math.min(1, 1.3 - d / (t.r + 40)));
  if (near <= 0) return;
  for (const [kind, rate, where, vol] of TEMPLE_SOUNDS) {
    if (Math.random() > rate * dt * near) continue;
    const a = Math.random() * Math.PI * 2, rr = where === 'in' ? Math.random() * t.r * 0.4 : where === 'walls' ? t.r * (0.5 + Math.random() * 0.6) : t.r + 8 + Math.random() * 25;
    const x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr, v = vol * Math.max(0, 1 - Math.hypot(x - p.x, z - p.z) / 45);
    if (v < 0.04) continue;
    sound.from(x, z);
    sound.call(kind, panTowards(camera, x, z), v);
  }
}

// Quicksand (see TerrainGenerator.quicksandAt): stood in, you sink, slowly;
// struggle, run, try to jump, and you sink faster; crouch and move slowly,
// and you work yourself up and out. Up to your chin, it's suffocating you.
const sand = { sink: 0, slow: 1, told: 0 };
function quicksand(dt) {
  const p = camera.position, walking = controls.mode === 'walk' && !controls.swimming && !sheltered;
  let q = 0;
  if (walking) {
    const g = chunks.groundHeightAt(p.x, p.z), feet = p.y - controls.eyeHeight;
    if (Number.isFinite(g) && feet < g + 0.4) q = generator.quicksandAt(p.x, p.z);
  }
  // (In it till you're well clear of it: no flicking in and out at its edge.)
  if (q > (sand.sink > 0.02 ? 0.12 : 0.3)) {
    const slowly = controls.crouch && controls.moving, struggle = controls.moving && !controls.crouch ? (controls.sprinting ? 0.5 : 0.25) : 0;
    const rate = slowly ? -0.25 : 0.05 + struggle + (controls.takeJumpsPeek?.() ? 0.3 : 0);
    // (Never deeper than your chin: your eyes stay above the sand, never down in the ground.)
    sand.sink = Math.max(0, Math.min(1.3, sand.sink + rate * dt * (0.6 + 0.6 * q)));
    sand.slow = slowly ? 0.35 : 0.12;
    if (performance.now() - sand.told > 9000 && sand.sink > 0.15) (sand.told = performance.now()), game.hotbar?.flash(sand.sink > 1 ? 'Sinking! Stop struggling: crouch (C) and move slowly to work free' : 'Quicksand! Struggling sinks you faster: crouch and edge out slowly');
    if (sand.sink > 1.15 && game.survival.alive) game.hurt(9 * dt, 'quicksand');
    if (Math.random() < dt * 2) sound.call('brush', 0, 0.3);
  } else {
    sand.sink = Math.max(0, sand.sink - dt * (walking ? 0.6 : 3)); // (out of it: hauling yourself up onto the firm ground, steadily)
    sand.slow = 1;
  }
  controls.sinkDepth = sand.sink;
}

// No walking through the animals (standing ones), nor through the others online.
function bodiesCollide(position, radius, feet) {
  const push = (x, z, r, bottom, top) => {
    if (feet > top || feet + controls.eyeHeight < bottom) return;
    const dx = position.x - x, dz = position.z - z, d = Math.hypot(dx, dz), min = r + radius;
    if (d >= min || d < 1e-4) return;
    position.x = x + (dx / d) * min;
    position.z = z + (dz / d) * min;
  };
  for (const a of wildlife.animals) {
    const sp = Wildlife.species(a.kind);
    if (!sp?.ground || !a.alive || a.down || a.gone || (a.lie ?? 0) > 0.5) continue;
    if (Math.abs(a.x - position.x) > 4 || Math.abs(a.z - position.z) > 4) continue;
    push(a.x, a.z, (sp.radius ?? 0.4) * a.scale, a.y - 0.2, a.y + (sp.height ?? 1) * a.scale);
  }
  for (const r of mp.others.values()) {
    if (!r.root.visible) continue;
    const p = r.root.position;
    push(p.x, p.z, 0.35, p.y - 0.2, p.y + 1.8);
  }
}
// (Not behind the title screen: the world you pick is placed when it starts.)
if (TESTING && !TEST.has('x') && !TEST.has('z')) placeCamera(); // (a spot asked for: placed there below, see testView)
// (A spot asked for in the address: see TEST above.)
function testView() {
  if (!TEST.has('x') && !TEST.has('z')) return;
  const x = +(TEST.get('x') ?? 0), z = +(TEST.get('z') ?? 0);
  const y = TEST.has('y') ? +TEST.get('y') : Math.max(generator.getBaseHeight(x, z), WORLD.seaLevel) + 40;
  camera.position.set(x, y, z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(+(TEST.get('pitch') ?? -0.3), +(TEST.get('yaw') ?? 0), 0);
  controls.euler.set(camera.rotation.x, camera.rotation.y, 0, 'YXZ');
}
testView();
const body = new PlayerBody(scene);
const torches = new Torches(scene, { maxLights: 14 });

// The torch in your hand: its own light, held out a little to your right
// and below your eyes, casting shadows all round you (the grass, the trees,
// the rocks, everything near) so the dark beyond its reach closes in.
// Its shadows redrawn every other frame (thirty times a second: enough to
// sway as the grass and the leaves sway, at half the cost), sharp.
const heldLight = new THREE.PointLight(0xffa24a, 0, 22, 1.35);
heldLight.castShadow = true;
heldLight.shadow.mapSize.set(1024, 1024);
heldLight.shadow.camera.near = 0.15;
heldLight.shadow.camera.far = 30;
heldLight.shadow.bias = -0.004;
heldLight.shadow.normalBias = 0.03;
heldLight.shadow.autoUpdate = false;
heldLight.visible = false;
scene.add(heldLight);
// (The grass casts its shadows for the torch alone: in the sun's and the
// moon's maps it's thrown away before anything's drawn, see grassNoSun.)
const grassNoSun = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
grassNoSun.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
};
grassNoSun.customProgramCacheKey = () => 'grass-no-sun';
// (Nor do you cast a shadow from your own torch, nor the torch itself: it's
// held out by you, and your body, your arm and its stick would only put
// everything round you in the dark. Their depth from it thrown away.)
const noTorchShadow = new THREE.MeshDistanceMaterial();
noTorchShadow.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = vec4(0.0, 0.0, -2.0, 1.0);');
};
noTorchShadow.customProgramCacheKey = () => 'no-torch-shadow';
function unshadowed(root) {
  root?.traverse((m) => m.isMesh && m.customDistanceMaterial !== noTorchShadow && (m.customDistanceMaterial = noTorchShadow));
}
const torchGrass = { at: null, on: new Set(), frame: 0, distance: null };
const _hand = new THREE.Vector3(), _right = new THREE.Vector3(), _fwd = new THREE.Vector3();
function heldTorchLight(held, time) {
  const on = !!held && controls.mode === 'walk';
  if (on !== heldLight.visible) heldLight.visible = on;
  caveTorch.on = on; // (the fireflies scatter from it: see CaveLayer)
  if (!on) {
    for (const m of torchGrass.on) m.castShadow = false;
    torchGrass.on.clear();
    torchGrass.at = null;
    return;
  }
  camera.getWorldDirection(_fwd);
  _right.crossVectors(_fwd, camera.up).normalize();
  _hand.copy(camera.position).addScaledVector(_right, 0.32).addScaledVector(_fwd, 0.35);
  _hand.y -= 0.28;
  heldLight.position.copy(_hand);
  (caveTorch.x = _hand.x), (caveTorch.y = _hand.y), (caveTorch.z = _hand.z);
  // (The flame dances a little, and the shadows with it.)
  heldLight.position.x += 0.025 * Math.sin(time * 9.1) * Math.sin(time * 3.7 + 0.6);
  heldLight.position.y += 0.03 * Math.abs(Math.sin(time * 11.3 + 1.1));
  heldLight.position.z += 0.025 * Math.sin(time * 8.3 + 2.1) * Math.sin(time * 4.1);
  unshadowed(game.hand);
  unshadowed(selfFigure?.root);
  const f = 0.85 + 0.15 * Math.sin(time * 13) * Math.sin(time * 7.3 + 1.7);
  heldLight.intensity = held.strength * f;
  heldLight.distance = held.reach;
  heldLight.color.setHex(held.strength > 30 ? 0xffe2b8 : 0xffa24a);
  heldLight.shadow.camera.far = held.reach + 4;
  if (++torchGrass.frame % 2 === 0) {
    heldLight.shadow.needsUpdate = true;
    // (Underground the shadows aren't redrawn every frame, the sun's not
    // at all: the torch's own asked for, and only it.)
    if (!renderer.shadowMap.autoUpdate) {
      renderer.shadowMap.needsUpdate = true;
      dayNight.light.shadow.needsUpdate = false;
      dayNight.farLight.shadow.needsUpdate = false;
    }
  }
  // (The grass of the chunks round you set casting, every few metres you go.)
  const p = camera.position;
  if (!torchGrass.at || Math.hypot(p.x - torchGrass.at.x, p.z - torchGrass.at.z) > 6) {
    torchGrass.at = { x: p.x, z: p.z };
    const C = WORLD.chunkSize, want = new Set();
    for (const chunk of chunks.chunks.values()) {
      const x0 = chunk.cx * C, z0 = chunk.cz * C, dx = Math.max(x0 - p.x, 0, p.x - x0 - C), dz = Math.max(z0 - p.z, 0, p.z - z0 - C);
      if (dx * dx + dz * dz > Math.min(held.reach + 6, 18) ** 2) continue; // (beyond that, a blade's shadow is lost in the dark anyway)
      for (const { layer, object } of chunk.layerObjects) {
        if (layer !== grass) continue;
        object.traverse((m) => m.isMesh && want.add(m));
      }
    }
    for (const m of torchGrass.on) if (!want.has(m)) m.castShadow = false;
    // (Its shadows from the torch moved as the grass is: swaying, bent aside, cut.)
    torchGrass.distance ??= distanceLike(grass.material);
    for (const m of want) (m.castShadow = true), (m.customDepthMaterial = grassNoSun), (m.customDistanceMaterial = torchGrass.distance);
    torchGrass.on = want;
  }
}
torches.loadWorld(WORLD.seed);

// --- Staying alive -----------------------------------------------------------------
// (See Game: your pack, health, hunger, thirst, warmth; crafting, building,
// felling and hunting; and the world remembering what you've done.)
const geese = new Geese(scene); // (skeins of geese passing over, spring and autumn)

const game = new Game({
  scene, camera, controls, chunks, trees, rocks, logs, mushrooms, fish, traces, torches, wildlife, sound, config: WORLD,
  solidHit: (origin, direction, reach) => solidHit(origin, direction, reach),
  readTracks: (x, z, r) => readTracks(x, z, r),
  panAt: (x, z) => (sound.from(x, z), panTowards(camera, x, z)),
  wind: () => clouds.wind,
  // (A campfire left burning in the dry sets the grass alight.)
  ignite: (x, y, z) => {
    fires.ignite(x, y, z, (px, pz) => generator.getBaseHeight(px, pz));
    if (sync.online) sync.fx.push({ k: 'ignite', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10 }); // (for the others: the same fire, running the same way)
  },
  // (Standing in a burning wood or on burning ground: see Wildfires.heatAt.)
  fireHeat: (x, y, z) => fires.heatAt(x, y, z, (px, pz) => generator.getBaseHeight(px, pz)),
  // (The burnt ground, saved with the world; and the days, for the burnt woods growing back.)
  spiders,
  sea,
  // (The giant mushrooms in the caves: cut down with an axe, see CaveLayer.)
  shrooms: { pick: (o, d, r) => pickShroom(o, d, r), fell: (hit, away) => fellShroom(hit, scene, away), cut: shroomsCut },
  // (The spiders' egg sacs in their dens: burnt with a torch, see CaveLayer.)
  eggs: { pick: (o, d, r) => pickEggs(o, d, r), burn: (hit) => burnEggs(hit), burnt: eggsBurnt, pickWeb: (o, d, r) => pickWeb(o, d, r), burnWeb: (hit) => burnWeb(hit), websBurnt },
  // (The long grass cut with a sickle: see GrassCut.)
  // (How much standing grass the blade went through: none on rock, sand, snow or in the water.)
  cutGrass: (x, z, r) => {
    // (The tufts really standing where the blade swept, not yet cut: none once the winter's killed the grass.)
    const tufts = seasonUniforms.uGrassGone.value > 0.5 ? [] : grass.tuftsNear(x, z, r + 0.75, (tx, tz) => grassCut.isCut(tx, tz) || !GrassCut.reaches(tx, tz, x, z, r));
    grassCut.cut(x, z, r, dayNight.day + dayNight.hour / 24);
    if (sync.online) sync.fx.push({ k: 'mow', x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, r });
    if (tufts.length) {
      // (Each sheared off at the foot, falling over the way the blade swept.)
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      cutBlades.fell(tufts, (px, pz) => chunks.groundHeightAt(px, pz), Math.atan2(fwd.x, fwd.z) + Math.PI / 2);
    }
    return tufts.length;
  },
  cutJSON: () => grassCut.toJSON(),
  loadCut: (list) => grassCut.load(list),
  burnsJSON: () => fires.toJSON(),
  loadBurns: (list) => fires.load(list),
  worldDay: () => dayNight.day + dayNight.hour / 24,
  // (Sleeping the night through: on to the next morning.)
  sleepUntilMorning: () => {
    const h = dayNight.hour;
    const days = (h > 6.5 ? 24 - h + 6.5 : 6.5 - h) / 24;
    dayNight.hour = 6.5;
    seasons.update(days, 1);
    game.passDays(days);
  },
  hudRoot: document.getElementById('hud'),
  generator: () => generator,
  waterAt: (x, z) => waterAt(x, z),
  // (The ground at (x, z); from height y, the cave floor if there's one under it.)
  groundAt: (x, z, y) => {
    if (y !== undefined) return groundAt(x, y, z).height;
    const h = chunks.groundHeightAt(x, z);
    return Number.isFinite(h) ? Math.max(h, rocks.surfaceAt(x, z)) : generator.getHeight(x, z);
  },
});
// (Tin and copper lying at the boulders' feet: see GroundItems.)
game.items.rocksIn = (cx, cz, g) => rocks.candidates(cx, cz, g);
felledTop = (x, z) => game.felling.trunkTopAt(x, z);
game.wildfires = fires; // (a bucket of water thrown on them: see Game #bucket)
game.structures.fireAt = (x, z, r) => fires.burningNear(x, z, r); // (a wildfire reaching what's built: see Structures.#burn)
// The deep snow lying over the land round about you (see SnowBlanket).
const snowColds = new Map();
const snowBlanket = new SnowBlanket(scene, {
  ground: (x, z) => chunks.groundHeightAt(x, z),
  cold: (x, z) => {
    const key = Math.floor(x / 16) * 65536 + Math.floor(z / 16);
    let v = snowColds.get(key);
    if (v === undefined) {
      if (snowColds.size > 20000) snowColds.clear();
      const c = generator.getSeasonality(Math.floor(x / 16) * 16 + 8, Math.floor(z / 16) * 16 + 8);
      const t = Math.min(1, Math.max(0, (c - 0.3) / 0.3));
      snowColds.set(key, (v = t * t * (3 - 2 * t)));
    }
    return v;
  },
  wet: (x, z) => {
    const w = waterAt(x, z, true);
    return !!w && w.level > chunks.groundHeightAt(x, z) - 0.3;
  },
  sheltered: (x, z) => game.structures.snowShelterAt(x, z) || chunks.groundHeightAt(x, z) < WORLD.seaLevel + 0.6,
});
game.look = myLook;

game.felling.vortex = () => tornadoes.now;
game.pave = (x, z) => grassCut.pave(x, z);
// (A dodge: it takes your wind; none to spare, none to be had.)
controls.canDodge = () => true;
controls.onDodge = () => {
  sound.call('brush', 0, 0.5);
};
wildlife.onCrit = () => game.hotbar?.flash('A telling blow, to the head');
const bossFx = new BossFx(scene);
game.landHeightAt = (x, z) => chunks.groundHeightAt(x, z); // (for the view from a mountain: see Game)
game.snowDepthAt = (x, z) => snowBlanket.depthAt(x, z); // (for skis: see Game)
wildlife.onBoss = (type, a, text) => game.bossEvent(type, a, text);
wildlife.onTerritory = (l) => game.enterTerritory(l);
wildlife.onKeepCleared = () => game.hotbar?.flash('The royal town falls quiet: its keepers are down, for now');
const keepOf = () => ruins.keep(generator); // (where the Royal Keep stands: its keepers see to it, see Wildlife.#keepGarrison)
game.onSnow = () => controls.mode === 'walk' && !sheltered && stepSurface(camera.position.x, camera.position.z) === 'snow'; // (where there's snow to pack a pot with) // (a stone road laid: the grass gone under it)
// (The sea's and the lakes' waves under a boat: see WaterLayer.waveAt.)
game.waveAt = (x, z) => water.waveAt(x, z, WORLD.seaLevel - chunks.groundHeightAt(x, z), generator.getOceanness(x, z)); // (trees carried round in a tornado: see Felling.liftUp)
floorTop = (x, z, feetY) => game.structures.floorTop(x, z, feetY);
ruins.onChest = (c) => game.ruinChest(c);
ruins.sun = dayNight.sunDir;
sunflowerSun.value = dayNight.sunDir; // (the sunflowers turn to it) // (the Keep's chapel window: see RuinLayer.update)
// (A treehouse's platform goes round a tree trunk: the nearest one to where you point.)
game.structures.treeNear = (x, z, r) => {
  let best = null;
  for (const t of trees.within(x, z, r)) {
    if (t.bush) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (!best || d < best.d) best = { x: t.x, z: t.z, bottom: t.crown.bottom, d };
  }
  return best;
};
wrecks.onChest = (c) => game.ruinChest(c); // (a wreck's sea chest)
cities.onChest = (c) => game.ruinChest(c); // (a drowned city's strongroom)
game.mineCarts = mineProps; // (the old mines' carts, to ride: see Game.#rideCart)
game.onKeep = (open) => ruins.openKeep(open);
game.keepAt = () => ruins.keep(generator);
game.ruinsNear = (x, z, r) => ruins.sitesNear(x, z, r, generator);
// (Online: what the others hold, drawn in their hands: see Multiplayer.)
mp.items = { ids: Object.keys(ITEMS), geometry: (id) => game.items.model(id), material: game.items.material, holdPose: Game.holdPose };
// Online, one world for everyone: what's done to it, the sky, the animals
// and their calls (see net/WorldSync).
const sync = new WorldSync({
  mp, game, trees, mushrooms, torches, weather, clouds, seasons, wildlife, lightning, sound,
  pan: (x, z) => (sound.from(x, z), panTowards(camera, x, z)),
  windStrength: () => windStrength.value,
  dayNight, dayLength: () => WORLD.dayLengthMinutes,
});
sync.mow = (x, z, r) => grassCut.cut(x, z, r, dayNight.day + dayNight.hour / 24);
sync.shrooms = shroomsCut;
sync.tornado = (f) => tornadoes.spawn(f.x, f.z, f.heading, { speed: f.speed, life: f.life, R: f.R, delay: f.delay, seed: f.seed });
sync.ignite = (x, y, z) => fires.ignite(x, y, z, (px, pz) => generator.getBaseHeight(px, pz));
sync.cutShroom = cutShroomKey;
// Playing together: talk, who's here, the host's say, the night slept through together (see Social).
let myName = 'You';
const social = new Social({
  mp, sound,
  setHour: (h) => (dayNight.hour = h),
  where: () => camera.position,
  myName: () => myName,
  myColour: () => '#c8965a',
  relock: () => {
    try {
      renderer.domElement.requestPointerLock?.()?.catch?.(() => {});
    } catch {
      // (Click to take the mouse again.)
    }
  },
  onKicked: () => {
    mp.leave();
    game.hotbar?.flash('The host removed you from this world: you play on in it alone');
  },
});
social.roomDifficulty = settings().difficulty ?? 'normal';
sync.onSocial = (f, from) => social.receive(f, from);
mp.onPeople = (joined, leftId) => social.changed(joined, leftId);
mp.onError = (message) => game.hotbar?.flash(message);
game.onBed = (on) => social.bed(on);
game.sleepReady = () => social.ready();
// The night going by while you sleep: the hours run on in a few seconds, the
// stars wheeling over and the sun coming up (alone, or the host, for
// everyone; a guest watches the host's sky and waits for its morning).
game.sleepLapse = {
  start() {
    const h = dayNight.hour;
    this.from = h;
    this.span = h > 6.5 ? 24 - h + 6.5 : 6.5 - h;
    this.t = 0;
    this.dur = Math.min(6, 2.5 + this.span * 0.3);
    this.guest = mp.connected && !mp.isHost;
  },
  step(dt) {
    this.t += dt;
    if (this.guest) {
      const days = social.takeMorning();
      if (days === null && this.t < 20 && mp.connected) return false; // (still the host's night: or, the host gone, given up on)
      game.passDays(days ?? this.span / 24);
      return true;
    }
    const u = Math.min(1, this.t / this.dur), e = u * u * (3 - 2 * u);
    dayNight.hour = (this.from + this.span * e) % 24;
    if (u < 1) return false;
    const days = this.span / 24;
    dayNight.hour = 6.5;
    seasons.update(days, 1);
    game.passDays(days);
    if (mp.connected) (mp.setHour(6.5), social.morning(days));
    return true;
  },
};
// (The morning's card: the days of this life, and the season's.)
game.dayLabel = () => {
  const d = WORLD.daysPerSeason, into = (seasons.time % 1) * d;
  return { big: game.mode === 'survival' ? `Day ${Math.floor(game.age) + 1}` : 'Morning', small: `${seasons.name} · day ${Math.floor(into) + 1} of ${d}` };
};
game.treeFinds.onStir = (f) => sync.online && sync.fx.push({ k: 'bees', x: Math.round((f.tx ?? f.x) * 10) / 10, z: Math.round((f.tz ?? f.z) * 10) / 10 });
chunks.addLayer(game.items.layer);
// (The world's time of day, moon and season, kept with its save.)
game.clock = {
  get: () => ({ hour: +dayNight.hour.toFixed(3), day: dayNight.day, season: +seasons.time.toFixed(4) }),
  set: (c) => {
    if (Number.isFinite(c.hour) && !mp.connected) dayNight.hour = c.hour; // (online, the room keeps the time)
    if (Number.isFinite(c.day)) dayNight.day = c.day;
    if (Number.isFinite(c.season) && seasons.auto) seasons.time = c.season;
  },
};
game.loadWorld(WORLD.seed);
window.addEventListener('beforeunload', () => game.dirty && game.save());
// Falls from too high hurt (not into the water).
// (How far you can drop before it hurts, by what you land on: rock the
// least; grass and leaf litter a little more; sand, snow and mud more; a bush
// most of all. As a share of the fall height: speed goes as its square root.)
const LANDING = { rock: 1.1, dirt: 1.2, grass: 1.25, leaves: 1.3, sand: 1.4, snow: 1.6, mud: 1.6, bush: 1.75 };
controls.onLand = (speed) => {
  const p = camera.position;
  let surface = caveFocus.under ? 'rock' : stepSurface(p.x, p.z, p.y - controls.eyeHeight);
  if (surface === 'water') return;
  if (!caveFocus.under && (controls.speedFactor < 0.9 || (game.player.cover ?? 0) > 0.6)) surface = 'bush';
  const harm = Math.max(0, speed - 13 * Math.sqrt(LANDING[surface] ?? 1.1)) * 6.5;
  if (harm > 0) game.hurt(harm, 'a fall');
  // (A puff of whatever you came down on, kicked up round your feet: the harder, the bigger.)
  if (speed > 9.5 && controls.mode === 'walk') {
    const DUST = { snow: 0xeef2f6, sand: 0xd8c49a, rock: 0x9a958c, gravel: 0x8a857c, mud: 0x6a5a44, grass: 0xa89c78, leaves: 0x8a6a40, dirt: 0x9a8466, wood: 0x9a7a54, bush: 0x7a8a5a };
    game.felling.dust({ x: p.x, y: p.y - controls.eyeHeight, z: p.z }, Math.min(1.6, 0.6 + (speed - 9.5) * 0.08), DUST[surface] ?? 0xa89c80, 9);
    if (harm <= 0) sound.call('thump', 0, Math.min(0.7, 0.25 + (speed - 9.5) * 0.04));
  }
};

// Birds bursting up out of the trees at a fright: see BirdBurst. Only where
// there are trees round it to hold birds, by day mostly (at night, a few).
const birdBurst = new BirdBurst(scene);
birdBurst.fright = (x, y, z, scale = 1) => {
  if (Math.hypot(x - camera.position.x, z - camera.position.z) > 220 || sheltered) return;
  const w = generator.getBiomeWeights(x, z, {});
  const wooded = (w.temperate ?? 0) * 0.8 + (w.pine ?? 0) + (w.jungle ?? 0) + (w.redwood ?? 0) + (w.rainforest ?? 0) + (w.parkland ?? 0) * 0.6 + (w.smoky ?? 0) + (w.cascades ?? 0) + (w.bamboo ?? 0) * 0.7 + (w.cherry ?? 0) + (w.wetland ?? 0) * 0.5;
  if (wooded < 0.25) return;
  const day = 1 - (game.night ?? 0) * 0.75;
  const n = Math.round((8 + 10 * Math.min(1, wooded)) * scale * day);
  if (n < 2) return;
  birdBurst.burst(x, y, z, { n, r: 14 * scale + 6, canopy: (w.redwood ?? 0) > 0.5 ? 30 : (w.jungle ?? 0) > 0.5 ? 20 : 11 });
  const d = Math.hypot(x - camera.position.x, z - camera.position.z), loud = Math.max(0.1, 0.8 - d / 250);
  sound.from(x, z);
  sound.call('flutter', panTowards(camera, x, z), loud);
  sound.from(x, z);
  setTimeout(() => sound.call(Math.random() < 0.5 ? 'caw' : 'peep', panTowards(camera, x, z), loud * 0.7), 250);
};
game.onFright = (x, y, z, scale) => birdBurst.fright(x, y, z, scale);
// (A flag you plant: your name (online, as the room knows you; alone, the name you play under), your
// character's accent colour, and the kind of country it stands in. See Structures.showFlag.)
game.flagger = () => {
  let name = mp.connected ? myName : null;
  try {
    name ??= localStorage.getItem('facet-lands:name') || 'Wanderer';
  } catch {
    name ??= 'Wanderer';
  }
  return { name, colour: myLook?.accent ?? 0xd8442e, place: sheltered ? '' : ui.biome?.textContent ?? '' };
};
// (Every flag planted, for the maps: { x, z, name, colour }.)
const flagsOnMap = () => game.structures.list.filter((s) => s.type === 'flag').map((s) => ({ x: s.x, z: s.z, name: s.data?.owner ?? '', colour: `#${(s.data?.colour ?? 0xd8442e).toString(16).padStart(6, '0')}` }));
game.onChop = (x, z, fell) => fallingLeaves.shake(x, z, fell ? 25 : 5 + Math.floor(Math.random() * 4));

// --- HUD -----------------------------------------------------------------------
// (Everyone else online, for the maps: where each is, which way they face, their name and colour.)
function othersOnMap() {
  if (!mp.connected) return [];
  const out = [];
  for (const r of mp.others.values()) {
    const s = r.snaps.at(-1)?.s;
    if (!s) continue;
    const at = r.root.visible ? r.root.position : { x: s[0], z: s[2] };
    out.push({ x: at.x, z: at.z, heading: -s[3], name: r.name, colour: r.colour });
  }
  return out;
}
const minimap = new Minimap(document.getElementById('minimap'));
minimap.worker = (message) => chunks.task(message); // redrawn off the main thread

// The land already built round you, seen straight down from high above, as it's drawn: for the
// big map in the land's own colours, fine detail there the moment it opens (see BiomeMap's
// snapshot), the tiles worked out further off only filling in beyond it. Only the land and
// what's on it: no sky, clouds, rain, animals or you. (Lit as it is just now, brightened at night.)
const SNAP_SHOWN = new Set(['terrain', 'far trees', 'structures', 'great boulders', 'stumps', 'tree finds', 'dropped items']);
let snapTarget = null, snapCurve = null;
async function mapSnapshot() {
  const C = WORLD.chunkSize;
  let reach = 0;
  const pcx = Math.floor(camera.position.x / C), pcz = Math.floor(camera.position.z / C);
  for (const chunk of chunks.chunks.values()) reach = Math.max(reach, Math.abs(chunk.cx - pcx), Math.abs(chunk.cz - pcz));
  if (!reach) return null;
  reach = Math.min(reach, 24); // (out to 3 km each way: as far as one picture can show in fine detail)
  const x0 = (pcx - reach) * C, z0 = (pcz - reach) * C, size = (2 * reach + 1) * C;
  const n = Math.min(2048, Math.max(256, Math.ceil(size / 2)));
  snapTarget ??= new THREE.WebGLRenderTarget(n, n);
  if (snapTarget.width !== n) snapTarget.setSize(n, n);
  const eye = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 8000);
  eye.position.set(x0 + size / 2, 3500, z0 + size / 2);
  eye.up.set(0, 0, -1);
  eye.lookAt(x0 + size / 2, 0, z0 + size / 2);
  eye.updateMatrixWorld();
  const hidden = [];
  for (const c of scene.children) if (c.visible && !c.isLight && c.type !== 'Object3D' && !SNAP_SHOWN.has(c.name)) (c.visible = false), hidden.push(c);
  const fog = scene.fog, fogFar = fog?.far, fogNear = fog?.near, clear = renderer.getClearColor(new THREE.Color()), clearAlpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate;
  if (fog) (fog.near = 1e7), (fog.far = 2e7);
  renderer.shadowMap.autoUpdate = false;
  const was = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(snapTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    farTrees.showAll();
    renderer.render(scene, eye);
  } finally {
    renderer.setRenderTarget(was);
    renderer.setClearColor(clear, clearAlpha);
    renderer.shadowMap.autoUpdate = shadows;
    if (fog) (fog.near = fogNear), (fog.far = fogFar);
    for (const c of hidden) c.visible = true;
  }
  // (Copied off the graphics card while it gets on with other things: waiting for it there and then held
  // the page up for a good part of a second, just as the map opened.)
  const px = new Uint8Array(n * n * 4);
  await renderer.readRenderTargetPixelsAsync(snapTarget, 0, 0, n, n, px);
  // (Drawn into the picture in linear light: made the screen's colours, as the game's own view is.
  // And brightened to a daylit look, however dark it is out: the land's own colours, not the night's.)
  let lum = 0, count = 0;
  for (let k = 0; k < px.length; k += 64) if (px[k + 3]) (lum += px[k] * 0.3 + px[k + 1] * 0.55 + px[k + 2] * 0.15), count++;
  const gain = count ? Math.min(6, Math.max(1, 30 / (lum / count))) : 1;
  const toScreen = (snapCurve ??= Array.from({ length: 256 * 6 }, (_, v) => {
    const c = Math.min(1, v / 255);
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
  }));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d'), img = ctx.createImageData(n, n);
  // (Four million pixels: each looked up once, and written whole.)
  const lit = Uint8Array.from({ length: 256 }, (_, v) => toScreen[Math.round(v * gain)]), out = new Uint32Array(img.data.buffer);
  for (let row = 0; row < n; row++) {
    const to = row * n;
    for (let i = 0, from = (n - 1 - row) * n * 4; i < n; i++, from += 4) if (px[from + 3]) out[to + i] = lit[px[from]] | (lit[px[from + 1]] << 8) | (lit[px[from + 2]] << 16) | 0xff000000; // (read bottom up)
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, x0, z0, size };
}

// The big map (B): the country for kilometres round; click to fly there.
const bigMap = new BiomeMap({
  snapshot: () => mapSnapshot(),
  task: (message) => chunks.mapTask(message), // (on the map's own workers: see ChunkManager.mapTask)
  seed: () => generator.seedText,
  // (Ahead of time, all but one of the map's own workers: that one's left for the rivers, see planAhead.)
  slots: () => Math.max(1, (chunks.mapWorkers?.length ?? 2) - 1),
  where: () => {
    const dir = new THREE.Vector3();
    camera.getWorldDirection(dir);
    return { x: camera.position.x, z: camera.position.z, heading: Math.atan2(dir.x, -dir.z) };
  },
  fog: () => (game.mode === 'survival' ? { explored: game.explored, size: WORLD.chunkSize } : null),
  // (The Royal Keep: where the old maps put it, or, testing, where it is.)
  keep: () => (game.mode === 'testing' ? { ...ruins.keep(generator), r: 0 } : game.keep?.mark ?? null),
  // (Testing: the ruins marked on it too.)
  // (A few new places worked out each time it's drawn: it fills in over a moment, never freezing. In survival, only those you've been to.)
  landmarks: (x, z, r) => game.landmarksForMap(x, z, r),
  territories: () => game.territories ?? [],
  notes: (label) => game.biomeNotes.html(label),
  others: () => othersOnMap(),
  flags: () => flagsOnMap(),
  more: () => game.mode === 'testing' && !!game.landmarkMore, // (testing: the landmarks still being found, drawn again in a moment)
  ruins: (x, z, r, labelAt) => (game.mode === 'testing' ? ruins.sitesRoughly(x, z, Math.min(r, 20000), generator, labelAt) : ruins.sitesOf(game.ruinsSeen, generator)),
  // (Testing: the shipwrecks too, on the beaches and sunk out at sea.)
  wrecks: (x, z, r) => (game.mode === 'testing' ? [...wrecks.near(x, z, Math.min(r, 4000), generator), ...wrecks.sunkenNear(x, z, Math.min(r, 3000), generator), ...cities.near(x, z, Math.min(r, 20000), generator).map((c) => ({ ...c, sunken: true, city: true }))] : []),
  teleport: (x, z) => {
    if (!ui.fly.checked) ui.fly.click();
    camera.position.set(x, Math.max(generator.getBaseHeight(x, z), WORLD.seaLevel) + 45, z);
  },
});
// (The great rivers round you laid out ahead of time, while no land's waiting to be built: see ChunkManager.planAhead.)
setInterval(() => chunks.planAhead(camera.position.x, camera.position.z), 2000);
// (The map worked out round you ahead of time while it's shut, so it opens filled in: in
// survival, only the land you've explored. Each tile kept, so it's never worked out twice.)
setInterval(() => bigMap.prefetch(camera.position.x, camera.position.z), 1500);
const ui = {
  seed: document.getElementById('seed'),
  seedForm: document.getElementById('seed-form'),
  randomSeed: document.getElementById('random-seed'),
  wireframe: document.getElementById('wireframe'),
  fly: document.getElementById('fly'),
  automove: document.getElementById('automove'),
  panel: document.querySelector('.panel'),
  fps: document.getElementById('stat-fps'),
  tris: document.getElementById('stat-tris'),
  draws: document.getElementById('stat-draws'),
  cpu: document.getElementById('stat-cpu'),
  chunks: document.getElementById('stat-chunks'),
  trees: document.getElementById('stat-trees'),
  wind: document.getElementById('stat-wind'),
  time: document.getElementById('time'),
  clock: document.getElementById('clock'),
  cycle: document.getElementById('cycle'),
  shadows: document.getElementById('shadows'),
  rays: document.getElementById('rays'),
  night: document.getElementById('night'),
  noclip: document.getElementById('noclip'),
  weather: document.getElementById('weather'),
  season: document.getElementById('season'),
  seasonAuto: document.querySelector('#season option[value=auto]'),
  weatherAuto: document.querySelector('#weather option[value=auto]'),
  sunset: document.getElementById('sunset'),
  sound: document.getElementById('sound'),
  mouseLock: document.getElementById('mouselock'),
  minimap: document.getElementById('minimap'),
  hotbar: document.getElementById('hotbar'),
  presets: document.querySelectorAll('[data-hour]'),
  alt: document.getElementById('stat-alt'),
  speed: document.getElementById('stat-speed'),
  biome: document.getElementById('stat-biome'),
  pos: document.getElementById('stat-pos'),
};
ui.seed.value = WORLD.seed;

// The world a seed makes: the one that's there, if it's the same seed at the same settings (all that's
// been worked out of it still good), or a new one.
const worldKey = (seed) => `${landKey(seed, WORLD)}${WORLD.viewDistance}`;
let theWorld = { key: null, generator: null };
function worldFor(seed) {
  const key = worldKey(seed);
  if (theWorld.key === key) return theWorld.generator;
  const g = new TerrainGenerator(seed, WORLD);
  g.landmarks.lazy = chunks.workers.length > 0;
  if (g.caves) g.caves.field.lazy = chunks.workers.length > 0;
  return (theWorld = { key, generator: g }).generator;
}
// The world you're most likely to go into, made ready while the start menu's up (its builders would
// only be sitting idle): the one you played last, or the new one whose seed is on the page. Its
// rivers laid out and the land where you'll stand made, though none of it put together till you're in
// (what's been felled and built there is only known then). Go into another, and it's let go of.
let readying = null; // { key, at: { x, z } (where you'll be), or null (a new world: near its middle), peak }
function getReady(world) {
  if (startMenu?.world || !chunks.workers.length) return;
  useQuality();
  const key = worldKey(world.seed), at = world.camera ?? null;
  if (readying?.key === key) return void (at && (readying.at = at));
  readying = { key, at, peak: null };
  if (worldFor(world.seed) !== chunks.generator || chunks.chunks.size) chunks.setGenerator(worldFor(world.seed));
}
function readyFrame() {
  farTrees.warm(12); // (and the far trees' shapes worked out: nothing else is going on)
  const r = readying;
  if (!r) return;
  if (r.at) return chunks.getReady(r.at);
  if (!r.peak) {
    if (['regions', 'done', 'none'].includes(chunks.prepareAround(0, 0, true))) {
      r.peak = chunks.task({ kind: 'peak' });
      r.peak.then((b) => (r.near = { x: b.x + 300, z: b.z + 360 }), () => {}); // (where the search for a place to start sets out from: see placeFrom)
    }
  } else if (r.near) chunks.prepareAround(r.near.x, r.near.z);
}

function setSeed(seed, saveKey = null, place = true, later = false) {
  WORLD.seed = seed;
  generator = worldFor(seed);
  const ready = readying?.key === theWorld.key && chunks.generator === generator && !chunks.chunks.size ? readying : null;
  readying = null;
  readyPeak = ready?.peak ?? null;
  // (The world's own settings, from its seed: see worldOptions.js.)
  const opts = parseSeed(seed).values;
  wildlife.worldOpts = opts;
  weather.wild = opts.weather ?? 1;
  game.worldOpts = opts;
  game.trees.removed.clear(); // (the new world's felled trees are loaded below)
  if (!ready) chunks.setGenerator(generator);
  minimap.invalidate();
  bigMap.reset(); // (the old world's map tiles are no good now)
  torches.loadWorld(seed);
  if (game.dirty) game.save();
  game.loadWorld(seed, saveKey);
  wildlife.clear();
  fish.clear();
  fires.clear();
  volcanoes.clear();
  insects.clear();
  if (place && game.mode !== 'testing') (seasons.time = opts.season ?? 1.5), (dayNight.hour = 8); // (a new world starts on a morning in the season it's set to: midsummer, unless chosen)
  if (place) {
    const t = performance.now();
    placeCamera(game.mode === 'survival', later); // (not when you'll be put back where you were)
    performance.measure('placeCamera', { start: t });
  }
}

ui.seedForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const value = ui.seed.value.trim() || 'polaris';
  ui.seed.value = value;
  setSeed(value);
});
ui.randomSeed.addEventListener('click', () => {
  const value = Math.random().toString(36).slice(2, 8);
  ui.seed.value = value;
  setSeed(value);
});
ui.wireframe.addEventListener('change', () => {
  for (const m of [terrainMaterial, water.material, trees.material, trees.leafMaterial, grass.material, farGrass.material, caves.material, rocks.material, ...clouds.materials]) {
    m.wireframe = ui.wireframe.checked;
  }
});
ui.time.addEventListener('input', () => {
  dayNight.hour = Number(ui.time.value);
  ui.clock.textContent = dayNight.clock;
  mp.setHour(dayNight.hour); // (online: the others' sun moves with yours)
});
ui.cycle.addEventListener('change', () => {
  dayNight.playing = ui.cycle.checked;
});
// (Testing: a day on, the season with it, to see the seasons turn.)
const seasonDay = document.getElementById('season-day');
const showSeasonDay = () => {
  if (!seasonDay) return;
  const d = WORLD.daysPerSeason, into = (seasons.time % 1) * d;
  seasonDay.textContent = `${seasons.name}, day ${Math.floor(into) + 1} of ${d}${into > d - WORLD.seasonTurnDays / 2 || into < WORLD.seasonTurnDays / 2 ? ' (turning)' : ''}`;
};
document.getElementById('skip-day')?.addEventListener('click', () => {
  dayNight.day++;
  seasons.update(1, 1);
  game.passDays(1);
  showSeasonDay();
});
setInterval(showSeasonDay, 1000);
showSeasonDay();
for (const button of ui.presets) {
  button.addEventListener('click', () => {
    dayNight.hour = Number(button.dataset.hour);
    ui.time.value = dayNight.hour;
    ui.clock.textContent = dayNight.clock;
    mp.setHour(dayNight.hour);
  });
}
// Night vision, for testing: a soft green-white light everywhere, caves
// no longer dimmed and no underground haze.
const nightVisionLight = new THREE.AmbientLight(0xd4ffdc, 0);
scene.add(nightVisionLight);
ui.night.addEventListener('change', () => {
  nightVisionLight.intensity = ui.night.checked ? 1.6 : 0;
  caveNightVision.value = ui.night.checked ? 1 : 0;
});
// Weather, for testing: pin a kind of weather, or let it change by itself.
ui.weather.addEventListener('change', () => weather.set(ui.weather.value));
ui.sunset.addEventListener('change', () => weather.setSunset(ui.sunset.value));
ui.season.addEventListener('change', () => seasons.set(ui.season.value));
ui.sound.addEventListener('change', () => sound.setEnabled(ui.sound.checked));
// Holding the mouse in the middle of the screen (click, and look by moving
// it), or not (drag to look, click where you point).
ui.mouseLock?.addEventListener('change', () => controls.setMouseLock(ui.mouseLock.checked));
// (For testing: a dust storm blowing in, or a dust devil close by, wherever you are.)
document.getElementById('test-storm')?.addEventListener('click', (e) => {
  sandstorm.start(true);
  e.currentTarget.blur();
});
// (A tornado for testing: forming a few hundred metres off, coming your way.)
// (An avalanche for testing: down the steepest snowy slope above you, or the slope nearest.)
document.getElementById('test-avalanche')?.addEventListener('click', (e) => {
  const p = camera.position;
  let best = null;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 300, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d, s = snowSlopeAt(x, z);
    const score = s.slope * (s.snow ? 2 : 1) + (s.g - p.y) / 200;
    if (!best || score > best.score) best = { x, z, score };
  }
  if (best) startAvalanche(best.x, best.z);
  e.currentTarget.blur();
});
// (A flash flood for testing: down the nearest wash, now.)
document.getElementById('test-flood')?.addEventListener('click', (e) => {
  flashFloods.test({ eye: camera.position, height: (x, z) => { const h = chunks.groundHeightAt(x, z); return Number.isFinite(h) ? h : generator.getHeight(x, z); } });
  hotbar.flash(flashFloods.flood ? 'A flash flood coming down the wash' : 'No wash here for a flood to come down');
  e.currentTarget.blur();
});
// (A volcano's eruption for testing: the nearest one awake blows now.)
document.getElementById('test-volcano')?.addEventListener('click', (e) => {
  const d = volcanoes.erupt(camera.position.x, camera.position.z);
  hotbar.flash(d == null ? 'No erupting volcano near enough: go nearer one (they smoke)' : `The volcano ${Math.round(d)} m off erupts`);
  e.currentTarget.blur();
});
document.getElementById('test-tornado')?.addEventListener('click', (e) => {
  spawnTornado({ near: (Math.random() - 0.5) * 80, delay: 4, back: 350 });
  e.currentTarget.blur();
});
document.getElementById('test-devil')?.addEventListener('click', (e) => {
  devils.spawn(camera.position.x, camera.position.z, true);
  e.currentTarget.blur();
});
const WEATHER_ORDER = ['auto', ...Object.keys(WEATHER)];
ui.shadows.addEventListener('change', () => {
  dayNight.shadows = ui.shadows.checked;
});
ui.automove.addEventListener('change', () => {
  controls.autoMove = ui.automove.checked;
});
// No clip (testing and creative): fly through the ground and the rock, straight down into the caves.
ui.noclip?.addEventListener('change', () => {
  if (game.mode === 'survival') ui.noclip.checked = false;
  controls.noclip = ui.noclip.checked;
  if (controls.noclip && !ui.fly.checked) ui.fly.click();
  hotbar.flash(controls.noclip ? 'No clip: fly through the ground and rock' : 'Solid again');
});
ui.fly.addEventListener('change', () => {
  const mode = ui.fly.checked ? 'fly' : 'walk';
  if (mode === 'walk' && ui.noclip?.checked) (ui.noclip.checked = false), (controls.noclip = false); // (walking, the ground's solid)
  controls.setMode(mode);
  // (Where you first set foot in a world is where you come back to after dying.)
  if (mode === 'walk' && !game.spawn) {
    const { x, z } = camera.position;
    game.spawn = { x, y: Math.max(chunks.groundHeightAt(x, z) || generator.getHeight(x, z), WORLD.seaLevel) + 1.8, z };
  }
});
// Peaceful (for testing): the wolves and bears leave you be, and nothing runs from you.
const peaceful = document.getElementById('peaceful');
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
  // A ghost: Tab from one friend to the next to watch them; Enter, done watching.
  if (game.ghost && (e.code === 'Tab' || e.code === 'Enter')) {
    e.preventDefault();
    if (e.code === 'Enter') return void game.endGhost();
    const ids = [...mp.others.keys()];
    if (!ids.length) return void hotbar.flash('No one else is here to watch');
    const at = ids.indexOf(game.ghostFollow);
    game.ghostFollow = at + 1 < ids.length ? ids[at + 1] : null;
    const r = game.ghostFollow != null ? mp.others.get(game.ghostFollow) : null;
    hotbar.flash(r ? `Watching ${r.name ?? 'a friend'}` : 'Drifting free');
    return;
  }
  // U: where each frame's time goes (see Profiler).
  if (e.code === 'KeyU' && !e.metaKey && !e.ctrlKey) {
    prof.toggle();
    return;
  }
  // F3 (or O: on a Mac, F3 is the windows' key): seen from behind, or through your own eyes.
  if (e.code === 'F3' || (e.code === 'KeyO' && !e.metaKey && !e.ctrlKey)) {
    e.preventDefault();
    thirdPerson = !thirdPerson;
    return;
  }
  // P shows and hides everything on screen: the panel, the minimap, the
  // hotbar, the crosshair.
  if (e.code === 'KeyP') {
    e.preventDefault();
    const hud = document.getElementById('hud');
    const hide = !hud.hidden;
    // (The debug panel only ever in testing.)
    for (const el of [game.mode === 'testing' ? ui.panel : null, ui.minimap, ui.hotbar, hud, document.getElementById('crosshair')]) if (el) el.hidden = hide;
    return;
  }
  if (e.code === 'KeyX') ui.mouseLock?.click();
  if (e.code === 'KeyB') {
    if (document.pointerLockElement) document.exitPointerLock(); // (to point at the map)
    bigMap.toggle();
  }
  if (e.code === 'KeyV' && game.mode !== 'survival') ui.fly.click(); // (no flying in survival)
  if (e.code === 'KeyJ' && game.mode !== 'survival') ui.noclip?.click();
  if (e.code === 'KeyF') ui.automove.click();
  if (e.code === 'KeyG' && game.mode === 'testing') ui.wireframe.click(); // (playing: G waves, T the emotes)
  if (e.code === 'KeyT' && game.mode === 'testing') ui.cycle.click();
  if (e.code === 'KeyH') ui.shadows.click();
  if (e.code === 'KeyR' && game.mode === 'testing') ui.rays.click(); // (R drops things, playing)
  if (e.code === 'KeyN') ui.night.click();
  if (e.code === 'KeyM') ui.sound.click();
  if (e.code === 'KeyL') {
    const order = ['auto', '0', '1', '2', '3'];
    ui.season.value = order[(order.indexOf(ui.season.value) + 1) % order.length];
    seasons.set(ui.season.value);
  }
  if (e.code === 'KeyK') {
    ui.weather.value = WEATHER_ORDER[(WEATHER_ORDER.indexOf(ui.weather.value) + 1) % WEATHER_ORDER.length];
    weather.set(ui.weather.value);
  }
});

// --- Hotbar, and using what's in your hand -----------------------------------------
const hotbar = new Hotbar(document.getElementById('hotbar'), game.inventory);
game.hotbar = hotbar;

// Scroll through the hotbar while walking (flying uses the wheel for speed).
canvas.addEventListener(
  'wheel',
  (e) => {
    if (controls.mode === 'walk' && !game.hud.busy) hotbar.step(e.deltaY > 0 ? 1 : -1);
  },
  { passive: true },
);

// A quick click (not a drag to look around) uses what's in your hand where
// you point (see Game.use); right-click throws a spear, or picks up.
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let press = null;
canvas.addEventListener('pointerdown', (e) => {
  press = { x: e.clientX, y: e.clientY, time: performance.now(), button: e.button, locked: controls.locked };
  if (e.button === 0 && (controls.locked || controls.lockFailed || !controls.mouseLock)) game.press(); // (a bow starts to draw)
  if (e.button === 2) game.blockStart(); // (guard up, holding a weapon)
});
canvas.addEventListener('pointerup', (e) => {
  game.release(); // (a fish on the line: no longer reeling)
  // (Guard held up a while: lowered, and that's all the right button did.)
  if (e.button === 2 && game.blockEnd()) return void (press = null);
  if (!press) return;
  let at = null;
  if (press.locked) {
    // (The mouse held in the middle: where the crosshair is.)
    const r = canvas.getBoundingClientRect();
    at = [r.left + r.width / 2, r.top + r.height / 2];
  } else if (controls.lockFailed || !controls.mouseLock || press.button === 2) {
    // (The click that takes hold of the mouse doesn't use the item too; a bow may be held drawn.)
    const quick = (performance.now() - press.time < 400 || game.drawing) && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6;
    if (quick) at = [e.clientX, e.clientY];
  }
  if (at) {
    const ray = rayAt(at[0], at[1]);
    if (press.button === 2) game.alt(ray);
    else game.use(ray, placeTorch);
  }
  press = null;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function rayAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  return { origin: raycaster.ray.origin.clone(), direction: raycaster.ray.direction.clone() };
}

/** Terrain and cave meshes you can put things on, near the camera. */
function solidTargets(built = false) {
  const size = WORLD.chunkSize;
  const ccx = Math.floor(camera.position.x / size);
  const ccz = Math.floor(camera.position.z / size);
  const reachChunks = controls.mode === 'walk' ? 1 : 2;
  const out = [];
  for (const chunk of chunks.chunks.values()) {
    const near = Math.abs(chunk.cx - ccx) <= reachChunks && Math.abs(chunk.cz - ccz) <= reachChunks;
    // Caves can reach far from the chunk that owns them, so always include those.
    // (Only the near chunks looked all through; of the rest, only their caves, which hang straight off them.)
    if (near) chunk.group.traverse((o) => o.userData.solid && out.push(o));
    else for (const c of chunk.group.children) if (c.name.startsWith('cave')) c.traverse((o) => o.userData.solid && out.push(o));
  }
  // (And what's built near you: a torch, a lantern on a wall of your house, a candle on its table.)
  const p = camera.position;
  if (built) for (const s of game.structures.list) if (s.mesh && Math.abs(s.x - p.x) < 12 && Math.abs(s.z - p.z) < 12) s.mesh.traverse((o) => o.isMesh && o.visible && out.push(o));
  return out;
}

/** Where a ray meets the ground (or a cave's rock) within `reach`: { point, normal }, or null. */
function solidHit(origin, direction, reach, built = false) {
  raycaster.set(origin, direction);
  raycaster.far = reach;
  const hit = raycaster.intersectObjects(solidTargets(built), false)[0];
  if (!hit) return null;
  const normal = hit.face.normal.clone();
  if (hit.instanceId !== undefined) {
    // Rocks are instanced: turn the normal by that rock's own transform too.
    const instance = new THREE.Matrix4();
    hit.object.getMatrixAt(hit.instanceId, instance);
    normal.transformDirection(instance);
  }
  normal.transformDirection(hit.object.matrixWorld);
  if (normal.dot(direction) > 0) normal.negate(); // caves are seen from inside
  return { point: hit.point, normal, cave: hit.object.name.startsWith('cave') };
}

/** Sets a torch where you point: returns whether it went. */
function placeTorch(origin, direction, lamp = false) {
  const hit = solidHit(origin, direction, 6, true);
  if (!hit) {
    hotbar.flash('Point at the ground or a wall nearby');
    return false;
  }
  if (!torches.place(hit.point, hit.normal, true, lamp === 'lantern' || lamp === 'candle', lamp)) {
    hotbar.flash("Torches can't hang from a ceiling");
    return false;
  }
  return true;
}

// --- What to draw ---------------------------------------------------------------
// three.js already skips anything outside the view. On top of that, caves are
// sealed in rock: from the surface you can only see into them through a mouth,
// and from deep inside you can't see the surface at all. So skip drawing what
// the rock hides.
function updateVisibility() {
  const p = camera.position;
  const here = chunks.groundHeightAt(p.x, p.z);
  const underground = p.y < (Number.isFinite(here) ? here : generator.getBaseHeight(p.x, p.z)) - 1.5;
  const mouths = generator.caves.mouthsNear(p.x - 70, p.z - 70, p.x + 70, p.z + 70);
  const nearMouth = mouths.some((e) => Math.hypot(e.mouth.x - p.x, e.mouth.y - p.y, e.mouth.z - p.z) < 35);
  const surface = !underground || nearMouth;
  // Near a mouth you can see down the tunnel beyond it, so show all caves.
  chunks.setVisibility(surface, underground || nearMouth ? 'all' : 'mouths', p);
  // (Deep in, only the caves you could see into from where you are: see
  // CaveSystem.visibleChunks. Looked at again a few times a second.)
  // (Just inside a mouth too: what's beyond it you see down the tunnels from where you
  // stand, not through the rock. Standing out in the open air, it can't tell: all of them.)
  if (underground) {
    const now = performance.now();
    if (now >= caveSight.next) (caveSight.next = now + 150), chunks.setCaveSet(generator.caves.visibleChunks(p));
  } else chunks.setCaveSet(null);
  clouds.group.visible = surface;
  // (Deep underground, no sun reaches: its shadows aren't redrawn, which
  // would mean drawing all the cave round you over again each frame.)
  if (renderer.shadowMap.autoUpdate !== surface) {
    renderer.shadowMap.autoUpdate = surface;
    renderer.shadowMap.needsUpdate = true;
  }
  farTrees.group.visible = surface;
  if (!surface) rain.mesh.visible = false;
  // (Deep underground, the animals up on the surface aren't drawn. The
  // fish, insects and falling leaves hide themselves when sheltered.)
  wildlife.hideAbove = surface ? Infinity : p.y + 18;
  sheltered = underground;
  // (Which caves to build: all round you underground; on the surface only those by a mouth near you.)
  caveFocus.under = underground;
  caveFocus.atMouth = mouths.some((e) => Math.hypot(e.mouth.x - p.x, e.mouth.y - p.y, e.mouth.z - p.z) < 14);
  chunks.underground = underground && !nearMouth; // (the surface not loaded further while you're down there: see ChunkManager)
  caveFocus.x = p.x;
  caveFocus.y = p.y;
  caveFocus.fogFar = scene.fog?.far ?? Infinity; // (what's all out in the haze isn't drawn: see CaveLayer)
  caveFocus.z = p.z;

  // Underground, a short dark haze replaces the sky: caves fade into darkness
  // rather than showing gaps where far-off tunnels aren't built yet.
  const toMouth = mouths.reduce((d, e) => Math.min(d, Math.hypot(e.mouth.x - p.x, e.mouth.y - p.y, e.mouth.z - p.z)), Infinity);
  caveHaze.target = underground && !ui.night.checked ? Math.min(1, Math.max(0, (toMouth - 4) / 16)) : 0;
  // (In a great chamber, the dark goes back and back: the haze much further off.)
  const ch = underground ? generator.caves.field.chamberAt(p.x, p.z) : null;
  caveHaze.vast += ((ch && ch.e < 1 && p.y < ch.c.y + ch.c.ry ? 1 : 0) - caveHaze.vast) * 0.05;
}

// Underground: water dripping somewhere in the dark; the rush of an
// underground river near you.
function caveSounds(dt) {
  if (!sheltered) {
    caveSounds.brook = 0;
    return;
  }
  caveSounds.wait = (caveSounds.wait ?? 2) - dt;
  if (caveSounds.wait <= 0) {
    caveSounds.wait = 1.5 + Math.random() * 5;
    sound.call('drip', (Math.random() - 0.5) * 1.6, 0.25 + Math.random() * 0.5);
  }
  const p = camera.position, H = generator.getHeight(p.x, p.z);
  // (Bats squeaking at their roost, near you.)
  caveSounds.bats = (caveSounds.bats ?? 3) - dt;
  if (caveSounds.bats <= 0) {
    caveSounds.bats = 3 + Math.random() * 6;
    let near = null, nd = 30;
    for (const f of roostFlocks) {
      const d = Math.hypot(f.x - p.x, f.y - p.y, f.z - p.z);
      if (d < nd) (nd = d), (near = f);
    }
    // (No bats squeaking down in the lava caves: too hot for them.)
    if (near && generator.caves.biomeAt?.(p.x, p.y, p.z) !== 2) sound.call('bats', panTowards(camera, near.x, near.z), Math.min(0.8, 6 / (nd + 4)));
  }
  // (Lava close by beginning to swell, its crust cracking: a rumble, and a warning, before it surges up its banks. See lavaSurge.)
  caveSounds.lava = (caveSounds.lava ?? 0) - dt;
  if (caveSounds.lava <= 0) {
    caveSounds.lava = 0.5;
    const feet = p.y - controls.eyeHeight;
    let crack = 0;
    for (const [dx, dz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [8, 0], [-8, 0], [0, 8], [0, -8]]) {
      const w = generator.caves.waterAt(p.x + dx, feet, p.z + dz);
      if (w?.lava && feet - w.level < 2.4) crack = Math.max(crack, surgeAt(p.x + dx, p.z + dz).crack);
    }
    if (crack > 0.5 && (caveSounds.crack ?? 0) <= 0.5) {
      sound.call('rumble', 0, 0.3);
      if (performance.now() > (caveSounds.warned ?? 0)) (caveSounds.warned = performance.now() + 90000), game.hotbar?.flash('The lava’s crust is cracking: it’s about to surge up its banks. Back from the edge');
    }
    caveSounds.crack = crack;
  }
  const rv = generator.caves.field.riverAt(p.x, p.z, H);
  caveSounds.brook = rv && Math.abs(p.y - rv.level) < 8 ? Math.max(0, 1 - Math.max(0, rv.across - rv.half) / 14) * rv.fade : 0;
}

let sheltered = false; // underground: no rain or lightning, sounds muffled
const glowSwampHere = { v: 0, next: 0 };
let indoorDim = 0; // (indoors: how much of the daylight the walls keep out, eased)
const caveSight = { next: 0 }; // (see updateVisibility)
// What casts the sun's shadow left out of the shadow maps where no shadow of it could fall in view
// (see ChunkManager.shadowCull: a margin of SHADOW_MARGIN all round the view). The maps are drawn
// only every other frame (the near) and every fourth (the far), so turned or moved further than the
// margin allows since one was last drawn, it's drawn again now: nothing is ever missing.
const SHADOW_MARGIN = 0.26; // (15 degrees)
const SHADOW_BACK = 12; // (and from this far behind you: what you'll see as you come on that far)
const toLight = new THREE.Vector3(), lookNow = new THREE.Vector3();
const shadowLook = new Map(); // light -> { dir, pos } as it was last drawn
function shadowCull() {
  const sun = dayNight.light;
  if (!renderer.shadowMap.enabled || !renderer.shadowMap.autoUpdate || !sun.castShadow) return;
  toLight.subVectors(sun.position, sun.target.position).normalize();
  chunks.shadowCull(camera, toLight, SHADOW_MARGIN, SHADOW_BACK);
  camera.getWorldDirection(lookNow);
  for (const l of [sun, dayNight.farLight]) {
    let last = shadowLook.get(l);
    if (!last) shadowLook.set(l, (last = { dir: new THREE.Vector3(), pos: new THREE.Vector3(Infinity, 0, 0) }));
    if (!l.shadow.needsUpdate && (last.dir.angleTo(lookNow) > SHADOW_MARGIN * 0.6 || last.pos.distanceTo(camera.position) > SHADOW_BACK)) l.shadow.needsUpdate = true;
    if (l.shadow.needsUpdate) last.dir.copy(lookNow), last.pos.copy(camera.position);
  }
}
let shadowTurn = 0, cloudOwed = 0; // (see the frame: the clouds moved every other frame)

// Where the sun's (or moon's) shadow map reaches: only chunks there need
// sample it (see ChunkManager.setShadowVolume). A little bigger than the
// shadow camera's box, so nothing at its edge is ever missed as it moves.
const shadowFrustum = new THREE.Frustum();
const shadowMatrix = new THREE.Matrix4();
const shadowCheck = { wait: 0 };
function shadowReach(dt) {
  shadowCheck.wait -= dt;
  if (shadowCheck.wait > 0) return;
  shadowCheck.wait = 0.25;
  const light = dayNight.farLight; // (the far map's box: the whole reach)
  if (!light.castShadow || !renderer.shadowMap.enabled) {
    chunks.setShadowVolume(null);
    return;
  }
  const cam = light.shadow.camera.clone();
  cam.left *= 1.15; cam.right *= 1.15; cam.top *= 1.15; cam.bottom *= 1.15; cam.far += 100;
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  cam.position.copy(light.position);
  cam.lookAt(light.target.position);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  shadowFrustum.setFromProjectionMatrix(shadowMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  chunks.setShadowVolume(shadowFrustum);
}

// How much the land under you has a cold winter (so snow rather than rain).
const cold = { value: 1, wait: 0 };
// The first snow: late in the autumn, two days or so before the turn into
// winter, one snowfall that settles for a while and melts away again,
// before the winter comes in earnest. (Online, the host's weather brings it.)
// (And up in the mountains, now and then from mid autumn to mid spring:
// see highSnow. Up there, it snows instead of raining then.)
let wasSnowing = false;
const roofScan = { wait: 0 };
let firstSnowFalling = false;
function firstSnow() {
  const d = WORLD.daysPerSeason, t = seasons.time;
  const start = 2 + (d - WORLD.seasonTurnDays - 2) / d, end = start + 0.4 / d;
  const now = seasons.auto && ((t >= start && t < end) || (seasons.highSnowing && camera.position.y > 70));
  if (now && !firstSnowFalling && weather.auto && !weather.following) {
    firstSnowFalling = true;
    weather.set('rain');
  } else if (!now && firstSnowFalling) {
    firstSnowFalling = false;
    weather.set('auto');
  }
  return now;
}

function coldHere(dt) {
  cold.wait -= dt;
  if (cold.wait <= 0) {
    cold.wait = 0.5;
    cold.target = generator.getSeasonality(camera.position.x, camera.position.z);
  }
  cold.value += ((cold.target ?? 1) - cold.value) * Math.min(1, dt / 3);
  return cold.value;
}

// What's around you, for the sounds of the place (see Sound.ambience):
// sampled every second from the land round about.
const around = { wait: 0, surf: { x: 0, z: 0 }, env: { woods: 0, jungle: 0, grass: 0, wetland: 0, ocean: 0, lava: 0, high: 0, snowy: 0, day: 1, dawn: 0, dusk: 0, wind: 0, rain: 0,
  exposure: 0, hollow: 0, canopy: 0, bare: 0, gust: 0, fall: 0, fallPan: 0, brook: 0, brookPan: 0, river: 0, riverPan: 0, surfPan: 0 } };
function* lookAround(e) {
  {
    const { x, z } = camera.position;
    let woods = 0, jungle = 0, grass = 0, wetland = 0, ocean = 0, desert = 0, pine = 0;
    const pts = [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]];
    yield;
    for (const [dx, dz] of pts) {
      const w = generator.getBiomeWeights(x + dx, z + dz, {});
      const forest = generator.getForestDensity(x + dx, z + dz);
      woods += (w.temperate * smoothstep(0.35, 0.7, forest) + w.blackHills * 0.7 + w.pine + (w.smoky ?? 0)) / pts.length;
      grass += (w.temperate * (1 - smoothstep(0.35, 0.7, forest)) + w.savanna) / pts.length;
      jungle += Math.min(1, w.jungle + (w.jungleMountains ?? 0) + (w.jungleFoothills ?? 0)) / pts.length; // (the jungle mountains are jungle too, to the ear)
      wetland += (w.wetland + w.mangrove) / pts.length;
      desert += (w.desert + w.saltFlat + 0.6 * w.badlands) / pts.length;
      pine += (w.pine + w.redwood + (w.rainforest ?? 0)) / pts.length;
    }
    yield;
    const surf = { x: 0, z: 0 };
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (const d of [40, 120]) {
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (generator.getBaseHeight(px, pz) < WORLD.seaLevel - 0.5 && generator.getOceanness(px, pz) > 0.5) {
          ocean = Math.max(ocean, d < 100 ? 1 : 0.6);
          surf.x += Math.cos(a) / d; // (which way the sea is)
          surf.z += Math.sin(a) / d;
        }
      }
    }
    // The lie of the land: up on a ridge or a peak (the wind blows harder
    // and whistles), or down in a valley or a canyon (hushed).
    yield;
    const here = generator.getBaseHeight(x, z);
    let ring = 0;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      for (const d of [120, 300]) ring += generator.getBaseHeight(x + Math.cos(a) * d, z + Math.sin(a) * d) / 16;
    }
    const above = camera.position.y - here;
    // (A still lake or a big pond close by; and is it the cool north, for the loons.)
    yield;
    let lake = 0;
    for (let k = 0; k < 8 && !lake; k++) {
      const a = (k / 8) * Math.PI * 2, px = x + Math.cos(a) * 70, pz = z + Math.sin(a) * 70, w = waterAt(px, pz, true);
      if (w && (w.pond || (w.lake && generator.getOceanness(px, pz) < 0.4))) lake = 1;
    }
    const cool = smoothstep(0.35, 0.65, generator.getSeasonality(x, z)) * Math.min(1, pine * 2 + woods);
    Object.assign(around.surf, surf);
    Object.assign(e, {
      lake, cool,
      woods, jungle, grass, wetland, desert, pine, ocean: ocean * (1 - smoothstep(30, 90, camera.position.y - WORLD.seaLevel)), lava: heat.lava,
      exposure: smoothstep(4, 40, here - ring) * (1 - smoothstep(40, 150, above)),
      hollow: smoothstep(4, 40, ring - here) * (1 - smoothstep(15, 80, above)),
      canopy: Math.min(1, woods + jungle) * (1 - smoothstep(12, 50, above)),
    });
  }
}

function surroundings(dt, snow) {
  const e = around.env;
  around.wait -= dt;
  // (Looked at about you once a second; the looking spread over a few frames, a little each, so no frame stalls on it.)
  if (around.wait <= 0 && !around.job) {
    around.wait = 1;
    around.job = lookAround(e);
  }
  if (around.job && around.job.next().done) around.job = null;
  const sun = dayNight.sunDir.y;
  e.day = smoothstep(-0.05, 0.12, sun);
  e.dawn = dayNight.hour < 12 ? smoothstep(-0.08, 0.02, sun) * (1 - smoothstep(0.12, 0.3, sun)) : 0;
  e.dusk = dayNight.hour > 12 ? (1 - smoothstep(0.02, 0.2, sun)) * smoothstep(-0.35, -0.1, sun) : 0;
  e.high = smoothstep(90, 220, camera.position.y);
  e.snowy = Math.max(snow, seasonUniforms.uSnowfall.value * 0.7);
  e.wind = Math.min(1, windStrength.value / 1.6);
  e.rain = localRain;
  e.bare = seasonUniforms.uWinter.value;
  e.gust = gustAt(camera.position.x, camera.position.z);
  // A winter storm: snow driving on a strong wind.
  e.storm = seasonUniforms.uWinter.value > 0.4 && cold.value > 0.3 ? smoothstep(0.25, 0.75, localRain) * smoothstep(0.25, 0.75, e.wind) : 0;
  e.surfPan = around.surf.x || around.surf.z ? panTowards(camera, camera.position.x + around.surf.x * 1e4, camera.position.z + around.surf.z * 1e4) : 0;
  waterSounds(dt, e);
  return e;
}

// Running water near you, for its sound: the waterfalls and the nearest
// stretch of each stream and river, looked up now and then by a chunk
// worker (which knows the rivers); how loud each is, and from which side,
// worked out every frame as you move.
const waterNear = { wait: 0, busy: false, falls: [], runs: [] };
function waterSounds(dt, e) {
  waterNear.wait -= dt;
  const p = camera.position;
  if (waterNear.wait <= 0 && !waterNear.busy && !sheltered) {
    waterNear.wait = 1.5;
    waterNear.busy = true;
    chunks
      .task({ kind: 'waterSounds', x: p.x, z: p.z })
      .then((r) => Object.assign(waterNear, r))
      .catch(() => {})
      .finally(() => (waterNear.busy = false));
  }
  let fall = 0, fallPan = 0, brook = 0, brookPan = 0, river = 0, riverPan = 0;
  for (const f of waterNear.falls) {
    const d = Math.hypot(f.x - p.x, (f.y - p.y) * 0.7, f.z - p.z);
    const v = Math.min(1, 0.35 + f.drop / 10 + f.width / 12) / (1 + (d / (10 + f.drop * 2)) ** 2);
    fall += v;
    fallPan += v * panTowards(camera, f.x, f.z);
  }
  // (And the Cascades' falls near you: see Landmarks.)
  for (const b of landmarks.built.values()) {
    if (b.site.kind !== 'falls' || Math.abs(b.site.x - p.x) > 400 || Math.abs(b.site.z - p.z) > 400) continue;
    for (const f of b.site.drops ?? []) {
      const drop = f.top - f.bottom, y = f.bottom + drop * 0.3;
      const d = Math.hypot(f.ix - p.x, (y - p.y) * 0.7, f.iz - p.z);
      const v = Math.min(1, 0.45 + drop / 10 + f.w / 10) / (1 + (d / (14 + drop * 2.5)) ** 2);
      fall += v;
      fallPan += v * panTowards(camera, f.ix, f.iz);
    }
  }
  for (const r of waterNear.runs) {
    const d = Math.hypot(r.x - p.x, (r.y - p.y) * 0.7, r.z - p.z);
    if (r.stream && r.width < 6) {
      const v = (0.15 + Math.min(0.85, r.steep * 6)) / (1 + (d / 10) ** 2); // (a slow, level stream all but silent)
      brook += v;
      brookPan += v * panTowards(camera, r.x, r.z);
    } else {
      // (A broad river on the level slides by all but silent; it's the fall of the ground that makes it rush.)
      const v = (Math.min(1, 0.3 + r.width / 10) * Math.min(1, 0.12 + r.steep * 45)) / (1 + (d / 22) ** 2);
      river += v;
      riverPan += v * panTowards(camera, r.x, r.z);
    }
  }
  Object.assign(e, {
    fall: Math.min(1, fall), fallPan: fall ? fallPan / fall : 0,
    brook: Math.min(1, brook), brookPan: brook ? brookPan / brook : 0,
    river: Math.min(1, river), riverPan: river ? riverPan / river : 0,
  });
}

// Heat haze: in the desert and the dune seas, in the heat of a clear
// summer day, the air shimmers off the sand (see RayEffects). (Also keeps
// track of how near molten lava is, for its sound.)
const heat = { wait: 0, hot: 0, lava: 0, value: 0 };
function heatHaze(dt) {
  heat.wait -= dt;
  if (heat.wait <= 0) {
    heat.wait = 0.5;
    const { x, z } = camera.position;
    heat.hot = smoothstep(0.4, 0.8, generator.getBiomeWeights(x, z, {}).desert);
    heat.lava = 0;
    for (const c of generator.volcanoes?.(x - 400, z - 400, x + 400, z + 400) ?? []) {
      if (c.lava) heat.lava = Math.max(heat.lava, 1 - Math.hypot(c.x - x, c.z - z) / 400);
    }
  }
  const midday = smoothstep(0.25, 0.65, dayNight.sunDir.y);
  const sunny = (1 - smoothstep(0.4, 0.8, weather.cover)) * (1 - weather.rain);
  const low = 1 - smoothstep(60, 160, camera.position.y); // (not from high above)
  const target = sheltered ? 0 : heat.hot * midday * sunny * low * (1 - seasonUniforms.uWinter.value) * (1 - 0.5 * seasonUniforms.uAutumn.value);
  heat.value += (target - heat.value) * Math.min(1, dt / 3);
  return heat.value;
}

// Near molten lava: the edges of the screen glowing red as you come too
// close (from some 25 m off), its heat burning you closer still (within
// 6 m), and in it, terribly. (Creative mode takes no harm: see Game.hurt.)
const lavaGlow = document.createElement('div');
lavaGlow.className = 'lava-glow';
document.body.append(lavaGlow);
let lavaGlowLevel = 0;
function lavaHeat(dt) {
  const feet = camera.position.y - controls.eyeHeight;
  const near = generator.lavaNear?.(camera.position.x, camera.position.z);
  let target = 0;
  if (near) {
    const D = Math.hypot(near.d, Math.max(0, feet - near.y));
    target = smoothstep(25, 4, D);
    if (game.mode !== 'creative' && controls.mode === 'walk') {
      if (near.d <= 0 && feet < near.y + 0.8) game.hurt(dt * 40, 'lava');
      else if (D < 6) game.hurt(dt * 6 * (1 - D / 6), 'the heat of the lava');
    }
  }
  lavaGlowLevel += (target - lavaGlowLevel) * Math.min(1, dt * 4);
  lavaGlow.style.opacity = lavaGlowLevel.toFixed(3);
}

// --- The dark -------------------------------------------------------------------
// At night you see only so far: a few dozen metres on a night without a
// moon (the land fading into black beyond), a few hundred under a bright
// full one. And your eyes take their time: out of the daylight, or away
// from a fire, it's black at first, and what little light there is comes
// up slowly, over ten seconds or so; into the light again, they adjust
// at once (and the dark round a fire looks blacker). A dark veil over the
// world (under the HUD) does it, like closing down a camera's exposure.
const eyes = { adapted: 0, veil: 0 };
const _glareLook = new THREE.Vector3(), _glareDir = new THREE.Vector3();
const NIGHT_BLACK = new THREE.Color(0x010204);
const eyeVeil = document.createElement('div');
eyeVeil.className = 'eye-veil';
canvas.after(eyeVeil);
function nightSight(dt) {
  const e = dayNight.sunDir.y, moon = dayNight.moonlight ?? 0;
  const dark = smooth(-0.04, -0.2, e) * (ui.night?.checked ? 0 : 1);
  // How far you can see: the fog closing in to it.
  // (A moonless night truly black: some 55 m and gone; a full moon, far further.
  // Less, till your eyes have come round to the dark: see below.)
  const sight = (55 + 295 * moon) * (0.55 + 0.45 * eyes.adapted);
  scene.fog.far += (Math.min(scene.fog.far, sight) - scene.fog.far) * dark;
  scene.fog.near += (Math.min(scene.fog.near, sight * 0.02) - scene.fog.near) * dark;
  // (Into black, not a glowing haze: the land fades out, and stands dark against the sky.)
  scene.fog.color.lerp(NIGHT_BLACK, dark * (1 - 0.6 * moon) * 0.95);
  // How bright it is where you are: daylight, the moon, a fire or a torch near.
  let lit = 0;
  for (const l of game.fearLights()) lit = Math.max(lit, 1 - Math.hypot(l.x - camera.position.x, l.z - camera.position.z) / l.r);
  // In the firelight your eyes are set to the light: past its edge, the
  // dark's a wall; the treeline beyond, black. (Walk out of it, and it takes
  // your eyes a while to come round: see the veil below.)
  if (lit > 0 && dark > 0) {
    const blind = Math.min(1, lit * 1.3) * dark * (1 - 0.5 * moon);
    scene.fog.far += (Math.min(scene.fog.far, 26) - scene.fog.far) * blind * 0.85;
    scene.fog.near = Math.min(scene.fog.near, scene.fog.far * 0.3);
  }
  const cave = caveHaze.amount;
  const bright = Math.max((1 - dark) * (1 - 0.9 * cave), 0.35 * moon * (1 - cave), 0.6 * lit);
  // Your eyes come round to it: slowly into the dark, quickly into the light.
  const want = 1 - bright;
  eyes.adapted += (want - eyes.adapted) * (want > eyes.adapted ? Math.min(1, dt / 15) : Math.min(1, dt / 0.4)); // (into the dark: 10 to 20 seconds before you can make much out)
  // Come round to the dark, your eyes make more of what little light there
  // is: what's near you comes up out of the black, slowly, the land round
  // you takes shape (the light over the land lifted; in the caves, the
  // faint daylight that finds its way down). Out of a fire's light, or
  // holding a torch, they're set to the light, and the dark stays dark.
  const seeing = eyes.adapted * (1 - Math.min(1, lit * 1.3));
  dayNight.hemi.intensity += 0.12 * seeing * dark * (1 - cave);
  if (!ui.night.checked) caveNightVision.value = 0.03 + 0.05 * seeing * cave;
  // Dazzled: look straight at a fire in the dark (a campfire, a furnace, a
  // torch on a wall, the lava) and your eyes close down to it; look away,
  // and for a second or two the dark in front of you is black, until they
  // open up again. (Not through a wall: the brightest one in view only, if
  // nothing's in the way. Not the torch in your own hand: that's held out
  // of your eyes.)
  if ((eyes.glareWait = (eyes.glareWait ?? 0) - dt) <= 0) {
    eyes.glareWait = 0.12;
    let g = 0, best = null;
    if (dark > 0.05 || cave > 0.3) {
      camera.getWorldDirection(_glareLook);
      const cam = camera.position, look = (x, y, z, power, reach) => {
        const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, d = Math.hypot(dx, dy, dz);
        if (d < 1.6 || d > reach) return;
        const v = smooth(0.93, 0.995, (dx * _glareLook.x + dy * _glareLook.y + dz * _glareLook.z) / d) * power * (1 - d / reach);
        if (v > g) (g = v), (best = [dx / d, dy / d, dz / d, d]);
      };
      for (const l of game.fearLights()) look(l.x, (Number.isFinite(l.y) ? l.y : chunks.groundHeightAt(l.x, l.z)) + 0.5, l.z, 1, 45);
      for (const l of caveGlowLights) if (l.lava) look(l.x, l.y - 1.2, l.z, 0.8, 60);
      if (best && g > 0.05 && solidHit(cam, _glareDir.set(best[0], best[1], best[2]), best[3] - 1)) g = 0;
    }
    eyes.glare = g * Math.max(dark, cave);
  }
  eyes.dazzle = (eyes.dazzle ?? 0) + ((eyes.glare ?? 0) - (eyes.dazzle ?? 0)) * (eyes.glare > eyes.dazzle ? Math.min(1, dt / 0.3) : Math.min(1, dt / 1.1));
  // The veil: as much darker as your eyes have yet to come round to the dark
  // (and darker while they're closed down from a fire just looked at: less on the fire itself).
  const veil = Math.max(Math.max(0, want - eyes.adapted) * 0.85, Math.max(0, eyes.dazzle - 0.65 * (eyes.glare ?? 0)) * 0.85);
  const edge = 0.4 * Math.max(dark, cave) * (1 - 0.5 * lit); // (and a little darker round the edges)
  if (Math.abs(veil - eyes.veil) > 0.003 || Math.abs(edge - (eyes.edge ?? 0)) > 0.003) {
    eyes.veil = veil;
    eyes.edge = edge;
    eyeVeil.style.background = veil < 0.003 && edge < 0.003 ? 'none' : `radial-gradient(ellipse at center, rgba(0,0,0,${veil.toFixed(3)}) 35%, rgba(0,0,0,${(1 - (1 - veil) * (1 - edge)).toFixed(3)}) 100%)`;
  }
}

// Weather you can see coming: rain hanging under the clouds that bring it
// (see Showers), and before a storm, lightning flickering inside it far
// off, the thunder a long, low rumble arriving seconds later.
// (A number 0..1 for these, the same for everyone online.)
function hash01(...n) {
  let h = n.reduce((h, v) => Math.imul(h ^ Math.round(v), 0x85ebca6b) ^ (h >>> 13), 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 12)) >>> 0) / 4294967296;
}
const showers = new Showers(scene, clouds);
let localRain = 0; // the rain where you are: the weather's, or a shower's overhead
const far = { slot: 0 };
function farLightning(dt) {
  showers.flash = Math.max(0, showers.flash - dt * 6);
  const storm = weather.approaching.storm;
  if (storm > 0.1 && !sheltered) {
    // (Every few seconds, a chance in each heavy shower far off, by the clock:
    // online, the room's, so everyone sees the same flicker in the same cloud.)
    const T = mp.roomTime() ?? performance.now() / 1000, slot = Math.floor(T / 3);
    if (slot !== far.slot) {
      far.slot = slot;
      const s = showers.pick(camera.position, (s) => hash01(slot, Math.round(s.x / 300), Math.round(s.z / 300)) < 0.12 * storm);
      if (s) {
        showers.flash = 1;
        showers.flashAt = s;
        const d = Math.hypot(s.x - camera.position.x, s.z - camera.position.z);
        setTimeout(() => sound.thunder(d, panTowards(camera, s.x, s.z)), (d / 343) * 1000);
      }
    }
  }
  dayNight.flash = Math.max(dayNight.flash, showers.flash * 0.12);
}

// A rainbow: as the rain clears, with the sun out and not too high, for a
// minute or so.
const bow = { rained: 0, value: 0 };
function afterRain(dt) {
  if (weather.rain > 0.3) bow.rained = 1;
  else bow.rained = Math.max(0, bow.rained - dt / 90);
  const sunUp = dayNight.sunDir.y;
  const clearing = weather.rain < 0.12 && weather.cover < 0.93 && seasonUniforms.uWinter.value < 0.6;
  const target = bow.rained > 0 && clearing && sunUp > 0.03 && sunUp < 0.65 ? Math.min(1, bow.rained * 1.5) * (1 - smoothstep(0.45, 0.65, sunUp)) : 0;
  bow.value += (target - bow.value) * Math.min(1, dt / 6);
  dayNight.rainbow = sheltered ? 0 : bow.value;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// The northern lights: out on every clear winter night, and on about one
// night in three the rest of the year; strongest over cold, snowy country
// and high up.
const aurora = { value: 0 };
function northernLights(dt) {
  const winter = seasonUniforms.uWinter.value;
  const h = Math.sin(dayNight.day * 12.9898 + 4.1) * 43758.5453;
  // (Only some nights: three or so in a winter, and hardly ever at other times of the year.)
  const tonight = h - Math.floor(h) < (winter > 0.5 ? 0.25 : 0.03);
  const high = THREE.MathUtils.smoothstep(camera.position.y, 110, 220);
  const target = tonight ? Math.min(1, (0.55 + 0.45 * winter) * (0.6 + 0.4 * Math.max(cold.value, high))) : 0;
  aurora.value += ((aurora.force ?? target) - aurora.value) * Math.min(1, dt / 8);
  dayNight.aurora = aurora.value;
}

// Morning fog: on most mornings mist lies over the low country and in
// the valleys, thickest around sunrise and burnt off by mid-morning (fly
// up out of it); thinner over dry land, and always there over the
// wetlands.
const MIST = new THREE.Color(0xdfe5e8);
const mistState = { marsh: 0, dry: 0, wait: 0, value: 0, day: 0, lastHour: 0 };
function marshMist(dt) {
  mistState.wait -= dt;
  if (mistState.wait <= 0) {
    mistState.wait = 0.5;
    const p = camera.position;
    const w = generator.getBiomeWeights(p.x, p.z, {});
    mistState.marsh = sheltered ? 0 : w.wetland;
    mistState.dry = w.desert + 0.5 * w.savanna;
    mistState.desert = w.desert;
    mistState.devilCountry = w.desert + w.savanna;
    mistState.mossy = Math.min(1, 0.55 * w.temperate + 0.9 * w.pine + w.jungle + w.wetland + 0.9 * (w.smoky ?? 0) + (w.monsoon ?? 0) + (w.hangingGardens ?? 0) + (w.bambooGorge ?? 0) + 1.5 * (w.rainforest ?? 0));
    mistState.smoky = w.smoky ?? 0;
    mistState.gorge = w.bambooGorge ?? 0;
    mistState.rain = sheltered ? 0 : w.rainforest ?? 0;
  }
  // (Moss on the trees in damp country round about.)
  seasonUniforms.uMossy.value += ((mistState.mossy ?? 0) - seasonUniforms.uMossy.value) * Math.min(1, dt / 4);
  const h = dayNight.hour;
  if (h < mistState.lastHour - 12) mistState.day++;
  mistState.lastHour = h;
  // Each morning is foggy or not (about three in five are).
  const roll = Math.abs(Math.sin(mistState.day * 12.9898 + 0.2) * 43758.5453) % 1;
  const foggy = roll < 0.6 ? 0.45 + roll * 0.6 : 0;
  const dawn = smooth(4.3, 5.8, h) * (1 - smooth(8, 9.8, h));
  const low = 1 - smooth(20, 90, camera.position.y);
  // (And in a bamboo mist gorge, mist hanging in it all day, thickest at dawn.)
  const target = Math.max(0.25 * mistState.marsh * low * dawn, 0.3 * (mistState.gorge ?? 0) * (0.55 + 0.45 * dawn), 0.22 * (mistState.rain ?? 0) * (0.5 + 0.5 * dawn)); // (a light veil: a quarter of what it was) (and the temperate rainforest: a damp mist among the trunks all day)
  mistState.value += (target - mistState.value) * Math.min(1, dt / 2);
  valleyMist(dt, foggy * dawn * (1 - 0.8 * mistState.dry));
  return mistState.value < 0.002 ? 0 : mistState.value;
}

// Grass never grows up through what you've built: the spots under the
// things nearest you are cleared (see GrassLayer).
const CLEARED = { campfire: 1, furnace: 1.1, bed: 1.2, chest: 0.7, anvil: 0.7, grindstone: 0.7, dryingRack: 0.8, tanningRack: 0.9, plot: 1.3, snare: 0.4, stake: 0.3,
  woodFloor: 2.9, stoneFloor: 2.9, chimney: 0.95, cellar: 1.9, smokingRack: 1.1, roof: 0.3, slateRoof: 0.3,
  logFloor: 2.9, cutStoneFloor: 2.9, logStairs: 2.2, plankStairs: 2.2, stoneStairs: 2.2, cutStairs: 2.2, logRoof: 0.3, shingleRoof: 0.3, tileRoof: 0.3, bedroll: 1.1, fancyBed: 1.3 };
// (Walls and fences: a strip of clearings along their length; see clearGrass.)
const CLEARED_LINE = { wall: 0.55, gate: 0.55, stoneWall: 0.6, fence: 0.4, fenceGate: 0.4, stall: 0.4, stoneFence: 0.5, woodWindow: 0.55, stoneWindow: 0.6, logWall: 0.55, plankWall: 0.5, cutStoneWall: 0.6, logWindow: 0.55, logDoor: 0.55, plankWindow: 0.5, plankDoor: 0.5, stoneDoor: 0.6, cutWindow: 0.6, cutDoor: 0.6, barnWall: 0.5, barnWindow: 0.5, barnDoor: 0.5 };
// The grass round you and the bigger animals near you bends away from them.
const SMALL = new Set(['rabbit', 'hare', 'duck', 'snake', 'songbird', 'parrot', 'toucan', 'starling', 'crow', 'gull', 'hawk', 'wolfPup', 'bat', 'eagle', 'scorpion', 'crab']);
// (Where you've just been: the plants you pushed through spring back up
// slowly over a couple of seconds after you've gone, not at once.)
const pushTrail = [];
function pushGrass() {
  const p = camera.position, list = [], now = performance.now() / 1000;
  if (controls.mode === 'walk') {
    list.push([0, p.x, p.z, 0.9]);
    const last = pushTrail[pushTrail.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.5) pushTrail.push({ x: p.x, z: p.z, t: now });
  }
  while (pushTrail.length && (now - pushTrail[0].t > 2.5 || pushTrail.length > 6)) pushTrail.shift();
  for (const q of pushTrail) {
    const age = (now - q.t) / 2.5, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > 0.3) list.push([d * 0.5 + 0.1, q.x, q.z, Math.max(0.02, 0.9 * (1 - age) * (1 - age))]);
  }
  for (const a of wildlife.animals) {
    if (!a.alive || SMALL.has(a.kind)) continue;
    const d = Math.hypot(a.x - p.x, a.z - p.z);
    if (d < 70) list.push([d, a.x, a.z, 0.7 + 0.55 * (a.scale ?? 1)]);
  }
  list.sort((a, b) => a[0] - b[0]);
  grassPushers.value.forEach((v, k) => (list[k] ? v.set(list[k][1], list[k][2], list[k][3], 0) : v.set(0, 0, 0, 0)));
}
const tilled = { sign: null }; // (the plots last painted: see clearGrass)
function clearGrass() {
  const p = camera.position;
  const near = [];
  for (const s of game.structures.list) {
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d > 130) continue;
    const line = CLEARED_LINE[s.type];
    if (line) {
      // (Along the wall: a clearing every metre of it.)
      const len = s.type.toLowerCase().includes('fence') || s.type === 'stall' ? 3 : 4, ax = Math.cos(s.rot), az = -Math.sin(s.rot);
      for (let u = -len / 2 + 0.5; u <= len / 2 - 0.5 + 1e-6; u += 1) near.push([d, { x: s.x + ax * u, z: s.z + az * u, type: s.type }, line]);
      continue;
    }
    const r = CLEARED[s.type];
    if (r) near.push([d, s, r]);
  }
  near.sort((a, b) => a[0] - b[0]);
  grassClearings.value.forEach((v, k) => (near[k] ? v.set(near[k][1].x, near[k][1].z, near[k][2], 0) : v.set(0, 0, 0, 0)));
  // (And the plots you've dug, painted onto the ground: see tilledSoil.)
  // (Painted into a map of the ground round you, afresh when a plot's dug,
  // watered or gone, or you've walked off towards the map's edge.)
  const plots = [];
  for (const s of game.structures.list) if (s.type === 'plot' && Math.abs(s.x - p.x) < 70 && Math.abs(s.z - p.z) < 70) plots.push({ x: s.x, z: s.z, rot: s.rot ?? 0, watered: s.watered > 0 });
  const sign = plots.map((q) => `${q.x.toFixed(1)},${q.z.toFixed(1)},${q.watered ? 1 : 0}`).join(';') + `|${grassCut.pathVersion}`;
  const o = tilledOrigin.value, mid = { x: o.x + o.z / 2, z: o.y + o.z / 2 };
  if (sign !== tilled.sign || Math.abs(p.x - mid.x) > 24 || Math.abs(p.z - mid.z) > 24) {
    tilled.sign = sign;
    paintTilled(p.x, p.z, plots, grassCut.pathsNear(p.x, p.z, 70, dayNight.day + dayNight.hour / 24));
  }
}

// Mist in the valleys on a still morning: a layer lying over the low
// ground round about, some ten metres deep (see addCloudShadow), thicker
// in spring and autumn and after rain, thinned by the wind, burning off
// as the morning goes on.
const valley = { floor: null, wait: 0, amount: 0 };
function valleyMist(dt, morning) {
  valley.wait -= dt;
  if (valley.wait <= 0) {
    valley.wait = 2;
    const p = camera.position;
    // (The low ground: the lowest fifth of the land round about.)
    const heights = [];
    for (const r of [0, 120, 260, 450]) {
      for (let k = 0; k < (r ? 12 : 1); k++) {
        const a = (k / 12) * Math.PI * 2;
        const h = chunks.groundHeightAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r);
        if (Number.isFinite(h)) heights.push(Math.max(h, WORLD.seaLevel));
      }
    }
    if (heights.length > 8) valley.target = heights.sort((a, b) => a - b)[Math.floor(heights.length * 0.2)];
  }
  if (valley.target !== undefined) valley.floor = valley.floor === null ? valley.target : valley.floor + (valley.target - valley.floor) * Math.min(1, dt / 8);
  const s = seasonUniforms;
  const damp = 1 + 0.5 * (s.uSpring.value + s.uAutumn.value) + 0.6 * s.uWet.value;
  const calm = 1 - 0.75 * smooth(0.3, 0.8, windStrength.value);
  const target = sheltered ? 0 : 0.25 * Math.min(0.85, morning * damp * calm); // (a light veil, a quarter as thick)
  valley.amount += (target - valley.amount) * Math.min(1, dt / 3);
  cloudShadowUniforms.uMist.value = valley.amount;
  cloudShadowUniforms.uMistTop.value = (valley.floor ?? 0) + 4 + 8 * valley.amount; // (lying low, a few metres deep)
  cloudShadowUniforms.uMistColor.value.copy(scene.fog.color).lerp(MIST_WHITE, 0.35);
}
const MIST_WHITE = new THREE.Color(0xf2f4f5);
function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
const caveHaze = { target: 0, amount: 0, vast: 0, color: new THREE.Color(0x07080b) };
const openFog = { near: scene.fog.near, far: scene.fog.far };
// The graphics quality chosen on the start menu, put into effect as a
// world starts (before its land is built): the view, the fog, the
// shadows, the resolution.
function useQuality() {
  QUALITY = applyQuality();
  const d = viewDistance();
  openFog.near = d * 0.45;
  openFog.far = d * 0.95;
  dayNight.horizonDistance = d * 0.9;
  dayNight.setShadowSize(WORLD.shadowExtent, WORLD.shadowMapSize);
  PIXEL_RATIO = Math.min(window.devicePixelRatio, QUALITY.pixelRatio);
  resize();
  perfCheck.step = 0;
  perfCheck.settle = 0;
  perfCheck.frames = 0;
  perfCheck.time = 0;
}

// Once a world's land is in, a few seconds of play are timed; if this
// computer can't keep it smooth (under 32 frames a second), the game eases
// off, a step at a time: first the screen resolution, then the shadows'
// detail. Never back up again, and only these two (nothing is rebuilt), so
// no flicker or hitch.
let lightsWarmed = false;
const perfCheck = { step: 0, settle: 0, frames: 0, time: 0 };
function checkPerformance(dt) {
  const P = perfCheck;
  if (P.step >= 2 || !startMenu?.world || startMenu.open || chunks.pendingCount > 8) return;
  if ((P.settle += dt) < 3) return;
  P.frames++;
  P.time += dt;
  if (P.time < 8) return;
  const fps = P.frames / P.time;
  P.frames = P.time = P.settle = 0;
  if (fps >= 32) return void (P.step = 2);
  P.step++;
  if (PIXEL_RATIO > 1) {
    PIXEL_RATIO = 1;
    resize();
    return perfNote('Lowered the resolution a little to keep it smooth');
  }
  if (dayNight.shadowMapSize > 1024) {
    dayNight.setShadowSize(WORLD.shadowExtent, dayNight.shadowMapSize / 2);
    return perfNote('Softened the shadows a little to keep it smooth');
  }
}
function perfNote(text) {
  const el = document.createElement('div');
  el.className = 'perf-note';
  el.textContent = `${text} (Graphics on the title screen to change).`;
  document.body.append(el);
  setTimeout(() => (el.style.opacity = '0'), 5000);
  setTimeout(() => el.remove(), 6500);
}
// Under the water: a murky blue-green haze closing in (darker at night and
// in the depths), the sky gone, the sounds muffled.
const UNDERWATER = new THREE.Color(0x14505c);
const SEA_BLUE = new THREE.Color(0x1868a8), underwaterClear = { at: false, x: 0, z: 0, v: 0 };
let underwater = false;
/** The water's surface over (x, z) as it's drawn just now: a lake's or the sea's with its waves on it. */
function waterSurface(x, z, w) {
  return w.level + (w.lake && game.waveAt ? game.waveAt(x, z).y : 0);
}
function applyUnderwater() {
  const w = sheltered ? null : waterAt(camera.position.x, camera.position.z);
  underwater = !!w && camera.position.y < waterSurface(camera.position.x, camera.position.z, w) - 0.02;
  // (Under the water nothing shows past the murk: so nothing past it is
  // drawn at all, the land, the trees, the far hills; back up, the whole
  // view again.)
  const far = underwater ? null : fullFar;
  if (!underwater && camera.far !== far) (camera.far = far), camera.updateProjectionMatrix();
  if (!underwater) {
    scene.background = null;
    return;
  }
  const depth = w.level - camera.position.y;
  const light = (0.25 + 0.75 * smoothstep(-0.1, 0.3, dayNight.sunDir.y)) * (1 - 0.5 * smoothstep(2, 25, depth));
  // (The open sea is blue and clear, clearest in the warm seas over the
  // reefs; lakes, rivers and the cold seas murkier and greener.)
  if (!underwaterClear.at || Math.hypot(camera.position.x - underwaterClear.x, camera.position.z - underwaterClear.z) > 20) {
    const sea = w.lake ? smoothstep(0.35, 0.65, generator.getOceanness(camera.position.x, camera.position.z)) : 0;
    const warm = 1 - generator.getSeasonality(camera.position.x, camera.position.z);
    underwaterClear.v = sea * (0.45 + 0.55 * warm);
    Object.assign(underwaterClear, { at: true, x: camera.position.x, z: camera.position.z });
  }
  const clear = underwaterClear.v;
  scene.fog.color.copy(UNDERWATER).lerp(SEA_BLUE, clear).multiplyScalar(light);
  scene.fog.near = -1; // (the underwater haze: see the fog_fragment above)
  scene.fog.far = 1.3 * ((38 + 34 * clear) - (14 + 10 * clear) * smoothstep(5, 30, depth));
  dayNight.sky.visible = false;
  scene.background = scene.fog.color;
  const murk = scene.fog.far + 25;
  if (Math.abs(camera.far - murk) > 1) (camera.far = murk), camera.updateProjectionMatrix();
}

// The blue haze that hangs over the Smoky Mountains (from the trees): the
// far ridges fading into blue, softer after rain, gone at night.
const SMOKY_BLUE = new THREE.Color(0x8fa8c8);
const smokyState = { value: 0 };
function smokyHaze(dt) {
  const target = sheltered || underwater ? 0 : (mistState.smoky ?? 0) * (1 - 0.6 * weather.rain);
  smokyState.value += (target - smokyState.value) * Math.min(1, dt / 3);
  const a = smokyState.value;
  if (a < 0.002) return;
  const lum = Math.min(1, 0.25 + 0.75 * Math.min(1, dayNight.light.intensity / 2 + dayNight.hemi.intensity / 3));
  scene.fog.color.lerp(printColour.copy(SMOKY_BLUE).multiplyScalar(lum), 0.4 * a);
  scene.fog.far *= 1 - 0.3 * a;
}

// In a sandstorm the air is thick with dust: the view closes right in, all
// a brown haze, the sun gone.
const SAND = new THREE.Color(0xb89a6a);
function applySandstorm() {
  const a = sandstorm.amount;
  if (a < 0.001 || underwater || sheltered) return;
  const lum = Math.min(1, 0.3 + 0.7 * Math.min(1, dayNight.light.intensity / 2 + dayNight.hemi.intensity / 3));
  scene.fog.color.lerp(printColour.copy(SAND).multiplyScalar(lum), a);
  scene.fog.near += (1 - scene.fog.near) * a;
  scene.fog.far += (55 - scene.fog.far) * a;
  if (a > 0.85) {
    dayNight.sky.visible = false;
    scene.background = scene.fog.color;
  }
}

// Heavy snow: the view closes in, all white, a few tens of metres; worst
// up in the mountains in a blizzard, where you can hardly see your hand.
const WHITEOUT = new THREE.Color(0xd4dae0);
const whiteout = { value: 0, snow: 0 };
function applyWhiteout(dt) {
  const mountain = smoothstep(55, 110, camera.position.y);
  const target = underwater || sheltered ? 0 : whiteout.snow * smoothstep(0.35, 0.85, localRain) * (0.6 + 0.4 * mountain) * (0.75 + 0.25 * Math.max(weather.storm, mountain));
  whiteout.value += (target - whiteout.value) * Math.min(1, dt / 8);
  const a = whiteout.value;
  if (a < 0.002) return;
  const lum = Math.min(1, 0.3 + 0.7 * Math.min(1, dayNight.light.intensity / 2 + dayNight.hemi.intensity / 3));
  scene.fog.color.lerp(printColour.copy(WHITEOUT).multiplyScalar(lum), Math.min(1, a * 1.2));
  scene.fog.near *= 1 - 0.95 * a;
  const far = 140 - 95 * mountain; // (some 140 m down low; 45 m on the mountains)
  scene.fog.far += (Math.min(scene.fog.far, far) - scene.fog.far) * a;
  if (a > 0.7) {
    dayNight.sky.visible = false;
    scene.background = scene.fog.color;
  }
}

function applyCaveHaze(dt) {
  caveHaze.amount += (caveHaze.target - caveHaze.amount) * Math.min(1, dt * 3);
  const a = caveHaze.amount;
  if (a < 0.001) return;
  scene.fog.near = openFog.near + (12 + 40 * caveHaze.vast - openFog.near) * a;
  scene.fog.far = openFog.far + (170 + 230 * caveHaze.vast - openFog.far) * a;
  scene.fog.color.lerp(caveHaze.color, a);
  dayNight.sky.visible = a < 0.98;
}

// --- Loop --------------------------------------------------------------------
let PIXEL_RATIO = Math.min(window.devicePixelRatio, QUALITY.pixelRatio);
// The resolution, eased down a step at a time while the frames run slow (a
// screenful of sea to shade, say) and back up once there's room again: the
// framerate kept up, the picture only a little softer for it.
const dynRes = { scale: 1, time: 0, frames: 0, good: 0 };
function adaptResolution(dt) {
  if (!startMenu?.world || startMenu.open || dt > 0.25) return;
  const R = dynRes;
  R.time += dt;
  R.frames++;
  if (R.time < 1.5) return;
  const fps = R.frames / R.time;
  R.time = R.frames = 0;
  const least = Math.min(1, 0.75 / PIXEL_RATIO); // (never below three quarters of a pixel to a pixel)
  if (fps < 48 && R.scale > least + 0.01) {
    R.scale = Math.max(least, R.scale - (fps < 35 ? 0.15 : 0.08));
    R.good = 0;
    resize();
  } else if (fps >= 57 && R.scale < 1 && ++R.good >= 4) {
    R.scale = Math.min(1, R.scale + 0.05);
    R.good = 0;
    resize();
  } else if (fps < 57) R.good = 0;
}
function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setPixelRatio(PIXEL_RATIO * dynRes.scale);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  rayEffects.setSize();
}
window.addEventListener('resize', resize);
resize();

let lastTime = performance.now();
// What the clouds need to know about the sky each frame.
const cloudSky = { cover: 0, storm: 0, glowColor: dayNight.glowColor, get glowStrength() { return dayNight.glowStrength; }, sunDir: dayNight.sunDir, viewMatrix: null,
  lightDir: dayNight.lightDirection, get lightStrength() { return dayNight.light.intensity / 2.2; } };
const dir = new THREE.Vector3();
let frames = 0;
let fpsTime = 0;

let cpuTime = 0;
renderer.info.autoReset = false; // (counted over the whole frame: see tick)

// --- Loading a world ------------------------------------------------------------
// After you start or join a world, a screen while the land round you is
// built: you come in once it's all there (the chunks two out from yours,
// each at its full detail), not onto bare ground with the land popping in.
// Meanwhile nothing else is worked out (no animals, weather or player)
// and the world's drawn only now and then, so the building gets nearly
// all the time there is.
const RINGS = 2; // (5 x 5 chunks: 640 m across)
const loadScreen = document.createElement('div');
loadScreen.className = 'load-screen';
loadScreen.hidden = true;
loadScreen.innerHTML = `<div class="ls-card"><h2 class="ls-head">Creating world</h2><p class="ls-name"></p><div class="ls-bar"><span></span></div><p class="ls-note"></p></div>`;
document.body.append(loadScreen);
// (Under the bar while you wait: a few words about the world you're coming into, a new one every few seconds.)
const LOAD_LINES = [
  'Teaching the deer to be suspicious of you…',
  'Hiding the good flint just out of reach…',
  'Counting every tree. Lost count. Starting again…',
  'Reminding the crocodiles to be patient…',
  'Sharpening the rocks. Well, some of them…',
  'Planting forests one acorn at a time…',
  'Convincing the rivers to run downhill…',
  'Telling the wolves it’s not night yet…',
  'Folding the mountains into neat triangles…',
  'Polishing the pearls in the oyster beds…',
  'The fish are rehearsing their escape…',
  'Raspberries ripening (please don’t eat them all at once)…',
  'Lighting the volcanoes. Carefully…',
  'Tip: a cave is a fine roof on a rainy night.',
  'Tip: cooked meat is much kinder to your stomach.',
  'Tip: the Royal Keep wants a relic from every boss.',
  'Tip: rabbits are fast, but they do run in circles.',
  'Tip: a sickle cuts grass. A tornado does too, but less politely.',
  'Tip: follow the river and you’ll find the sea.',
  'Tip: winter is coming. It comes every twelve days, in fact.',
  'Ruins are full of chests. Chests are full of ruins’ secrets.',
  'Making sure no two snowflakes are the same. Mostly…',
  'The goats are climbing things they shouldn’t…',
  'Giant spiders are told to stay in the big caves. They promised…',
  'Mixing a fresh batch of fog for the mornings…',
  'Every leaf here has exactly three corners. We checked.',
  'Ducks are lining up in a row…',
  'Bees are rehearsing their buzz…',
  'Every world grows from its seed: share yours with a friend…',
];
let loadLine = { at: 0, order: [], k: 0 };
function loadingJoke(now) {
  if (now - loadLine.at < 3800) return;
  if (loadLine.k >= loadLine.order.length) (loadLine.order = LOAD_LINES.map((s) => [Math.random(), s]).sort((a, b) => a[0] - b[0]).map((p) => p[1])), (loadLine.k = 0);
  loadLine.at = now;
  const note = loadScreen.querySelector('.ls-note');
  note.classList.remove('ls-fresh');
  void note.offsetWidth; // (so the fade-in plays again)
  note.textContent = loadLine.order[loadLine.k++];
  note.classList.add('ls-fresh');
}
let loading = null; // { since, drawn }
function startLoading(name, waiting = false) {
  loading = { since: performance.now(), drawn: 0, waiting }; // (waiting: the world's still to be set up)
  loadScreen.querySelector('.ls-name').textContent = name ?? '';
  loadScreen.querySelector('.ls-bar span').style.width = '0%';
  loadScreen.classList.remove('ls-done');
  loadScreen.hidden = false;
  loadLine.at = 0;
  loadingJoke(performance.now());
  chunks.budgetScale = 8; // (no need to keep it smooth: nothing's moving)
  chunks.fadeChanges = false; // (and no fading between levels of detail, unseen)
}
function loadingFrame(now) {
  loadingJoke(now);
  if (spawnSearch) {
    // (A slice of the search for where you start, each frame, till it's found;
    // the rivers round where it's looking laid out on the idle builders too,
    // many at once: see ChunkManager.prepareAround.)
    const end = performance.now() + 30;
    let r;
    // (Till its slice of time's up; or it's only waiting on the builders, with nothing to do till
    // they answer: then no more this frame, rather than asking them over and over meanwhile.)
    do r = spawnSearch.steps.next();
    while (!r.done && r.value !== WAIT && performance.now() < end);
    if (!r.done) return;
    searchAt = null;
    performance.measure('spawn search', { start: loading.since });
    const { done, after } = spawnSearch;
    spawnSearch = null;
    done(r.value);
    after?.();
    loading.since = performance.now();
  }
  if (loading.waiting) return;
  camera.getWorldDirection(dir);
  loading.shapes ||= farTrees.warm(20); // (the far trees' shapes, a few at a time)
  chunks.update(camera.position, mp.roomTime() ?? now / 1000, dir);
  // (Online: what the others do comes in meanwhile, and the time of day.)
  sync.update();
  // (Drawn about once a second: so the graphics card has everything ready
  // to draw before you come in, and the first frames don't stall.)
  // (The very first, after the graphics card has got its shaders ready in
  // the background: made all at once, in the middle of a draw, they can
  // hold up the page for seconds.)
  if (!loading.compiled) {
    loading.compiling ??= (renderer.compileAsync ? renderer.compileAsync(scene, camera) : Promise.resolve()).catch(() => {}).then(() => loading && (loading.compiled = true));
  } else if (now - loading.drawn > 1000) {
    loading.drawn = now;
    const t = performance.now();
    camera.updateMatrixWorld();
    farTrees.cull(camera, chunks.shadowVolume);
    renderer.render(scene, camera);
    performance.measure('loading draw', { start: t });
  }
  const { done, total } = chunks.readyNear(camera.position, RINGS);
  loadScreen.querySelector('.ls-bar span').style.width = `${Math.round((100 * done) / total)}%`;
  const waited = (now - loading.since) / 1000;
  // (The rivers and caves round you worked out here too, for the water and
  // the ground underfoot: done now, behind this screen, rather than as a
  // stall the moment you come in. Said first, then done the frame after.)
  if (done >= 1 && loading.warm === undefined) {
    loading.warm = 0;
    return;
  }
  if (loading.warm === 0) {
    loading.warm = 1;
    const p = camera.position, t = performance.now();
    groundAt(p.x, p.y, p.z);
    waterAt(p.x, p.z);
    performance.measure('rivers warm', { start: t });
    return;
  }
  // (In when it's all there; or, if something's gone wrong, after two minutes anyway.)
  if (done < total && waited < 120) return;
  // Then onto your feet, on the ground (or the floor you'd laid), not
  // dropped in from the sky; and a moment more behind this screen with the
  // world running as it will (the animals about, the land further out
  // filling in), so all's ready when you come in.
  loading.settle = now;
  standOnGround();
  // (And the cave workers set going: ready, with the caves round here, before you come to one.)
  generator.caves?.warm?.(Math.floor(camera.position.x / WORLD.chunkSize), Math.floor(camera.position.z / WORLD.chunkSize));
}

/** You (walking), set down on whatever's under you: not left in the air, nor in the ground. */
function standOnGround() {
  if (controls.mode !== 'walk') return;
  const p = camera.position, eye = controls.eyeHeight, feet = p.y - eye;
  // (What's right under your feet, if anything is: a floor you've laid, a
  // cave's floor; else the land itself, looked for from just above it, not
  // from high in the air, where the ground underfoot can't be told.)
  let g = groundAt(p.x, feet + 0.6, p.z);
  if (!(g.height > feet - 3)) {
    const land = chunks.groundHeightAt(p.x, p.z);
    if (!Number.isFinite(land)) return;
    g = groundAt(p.x, land + 2, p.z);
  }
  if (!Number.isFinite(g.height)) return;
  const water = waterAt(p.x, p.z);
  if (water && water.level > g.height + 0.5) return; // (swimming: left afloat)
  p.y = g.height + eye;
  controls.velocityY = 0;
}

/** The moment behind the loading screen with the world running (see loadingFrame), then in. */
function settleFrame(now) {
  loadingJoke(now);
  const since = now - loading.settle;
  const { done, total } = chunks.readyNear(camera.position, RINGS + 1);
  if (since < 400 || (done < total && since < 6000)) return;
  standOnGround();
  loading = null;
  // (The cave builders made ready now, in the background, each with the
  // cave nearest you: else each's first cave, the first you walk into,
  // waits on it working out the lie of the land from scratch.)
  generator.caves.warm(Math.floor(camera.position.x / WORLD.chunkSize), Math.floor(camera.position.z / WORLD.chunkSize));
  chunks.budgetScale = 1;
  chunks.fadeChanges = true;
  loadScreen.classList.add('ls-done');
  setTimeout(() => loading || (loadScreen.hidden = true), 600);
}

// (The start menu: on the title screens the world behind isn't seen at all,
// so nothing is worked out or drawn; paused in a world, a few frames a
// second are enough to show it there behind the menu.)
let startMenu = null, menuFrame = 0;
function tick(now) {
  if (startMenu?.open && (!startMenu.world || now - menuFrame < 125)) {
    lastTime = now;
    if (!startMenu.world) readyFrame(); // (the world you'll likely go into, made ready meanwhile)
    requestAnimationFrame(tick);
    return;
  }
  // (The frame-rate limit, if one's set in Settings: frames skipped till it's time for the next.)
  if (frameCap.fps) {
    const period = 1000 / frameCap.fps;
    if (now - frameCap.last < period - 2) {
      requestAnimationFrame(tick);
      return;
    }
    frameCap.last = now - Math.min(period, Math.max(0, now - frameCap.last - period)); // (kept in step, not drifting late)
  }
  menuFrame = now;
  const started = performance.now();
  prof.begin();
  renderer.info.reset();
  const elapsed = (now - lastTime) / 1000;
  // (Big hitches shouldn't teleport the player; and never backwards: a frame
  // stamped before the last, which some browsers give, would run things in
  // reverse, a fading flash growing ever brighter.)
  const dt = Math.max(0, Math.min(elapsed, 0.1));
  checkPerformance(elapsed);
  adaptResolution(elapsed);
  // (Once the land's in: the drawing made ready for each number of fire
  // lights, so the first torch lit doesn't stall a frame. See Torches.)
  if (!lightsWarmed && startMenu?.world && chunks.pendingCount === 0) (lightsWarmed = true), torches.prewarm(renderer, scene, camera);
  lastTime = now;
  // (A world starting: only the land built, behind the loading screen.)
  if (loading && !loading.settle) {
    loadingFrame(now);
    requestAnimationFrame(tick);
    return;
  }
  if (loading) settleFrame(now);
  controls.update(dt);
  // (Skidding down a cliff face: the grinding rush of boots and loose stone.)
  if (controls.sliding) {
    screeWait -= dt;
    if (screeWait <= 0) (screeWait = 0.32 + Math.random() * 0.1), sound.call('scree', (Math.random() - 0.5) * 0.3, 0.55);
  } else screeWait = 0;
  playerTraces(dt);
  camera.getWorldDirection(dir);
  prof.mark('you (moving)');
  const worldNow = mp.roomTime() ?? now / 1000; // (online, the room's clock: the same for everyone)
  chunks.update(camera.position, worldNow, dir); // (online, by the room's clock: the lava creeping, the water rippling, the same for all)
  prof.mark('land (chunks)');
  weather.spring = seasonUniforms.uSpring.value;
  weather.winter = seasonUniforms.uWinter.value;
  weather.summer = Math.max(0, 1 - seasonUniforms.uSpring.value - seasonUniforms.uAutumn.value - seasonUniforms.uWinter.value);
  weather.update(dt, dayNight.hour);
  climateHere(dt);
  // (Online, by the room's clock: the same gusts for everyone.)
  // (And a dust storm's gale: everything that sways bends hard over in it.)
  const wind = updateWind(worldNow, Math.max(0.95 * weather.storm + 0.35 * weather.rain, 1.05 * sandstorm.amount));
  // (Where a bolt strikes, far off: the land before rivers, which is quick to work out.)
  // (Out on high open ground in a storm, not under a roof: the lightning may find you.)
  lightning.exposed = controls.mode === 'walk' && !sheltered && (game.sheltered ?? 0) < 0.5 ? 0.12 * (around.env?.exposure ?? 0) * (1 - (around.env?.canopy ?? 0)) : 0;
  // (No thunder and lightning in a winter storm: it's a blizzard, the snow driving.)
  lightning.update(dt, weather.storm * (seasonUniforms.uWinter.value > 0.5 || firstSnowFalling ? 0 : 1), camera, dayNight, (x, z) => generator.getBaseHeight(x, z), sound, sheltered);
  farLightning(dt);
  afterRain(dt);
  dayNight.viewDir = dir;
  dayNight.yearFrac = ((seasons.time ?? 0) / 4) % 1; // (for the constellations: which are up, and when)
  // (How far into summer or winter it is, for the length of the days: none in the tropics, where the seasons aren't.)
  if ((daySeason.wait -= dt) <= 0) (daySeason.wait = 3), (daySeason.k = Math.min(1, generator.getSeasonality(camera.position.x, camera.position.z) * 1.5));
  dayNight.summerness = (Math.max(0, 1 - seasonUniforms.uSpring.value - seasonUniforms.uAutumn.value - seasonUniforms.uWinter.value) - seasonUniforms.uWinter.value) * daySeason.k;
  dayNight.update(dt, camera.position, weather);
  // (The light on the water, for its foam and ice: see waterLit. A night with no moon, near black.)
  waterLit.value = Math.min(1, 0.03 + dayNight.hemi.intensity / 1.2 + dayNight.light.intensity * 0.3);
  // (Looking up at one of the constellations on a clear night: its name, and its season, once a night.)
  if (false && dayNight.constellationsUp && (1 - (around.env?.day ?? 1)) > 0.7 && !sheltered && (constellationSeen.wait -= dt) <= 0) {
    constellationSeen.wait = 1;
    const look = camera.getWorldDirection(new THREE.Vector3());
    for (const c of dayNight.constellationsUp) {
      if (c.dir.y < 0.17 || look.dot(c.dir) < 0.985) continue;
      const night = Math.floor(dayNight.day);
      if (constellationSeen[c.name] === night) break;
      constellationSeen[c.name] = night;
      game.hotbar?.flash(`${c.name}: the stars of ${c.season}${c.season === seasons.name?.toLowerCase() ? ', high now' : ''}`);
      break;
    }
  }
  // Indoors, the daylight only what comes in through the windows and an
  // open door (see Game: indoorGloom): your eyes adjusting, a moment, as
  // you come in out of the sun or go back out into it.
  indoorDim += ((game.indoorGloom ?? 0) - indoorDim) * Math.min(1, dt * 1.5);
  if (indoorDim > 0.01) {
    const daylight = 1 - (dayNight._w?.night ?? 0);
    dayNight.hemi.intensity *= 1 - indoorDim * 0.75 * daylight;
    dayNight.light.intensity *= 1 - indoorDim * 0.35 * daylight;
  }
  // The ground gets wet in the rain (puddles), and dries off over a few minutes.
  seasonUniforms.uWet.value = Math.min(1, Math.max(0, seasonUniforms.uWet.value + (localRain > 0.2 ? dt / 20 : -dt / 240)));
  // Snow lies over everything after a snowfall, and stays: through the
  // depth of winter it doesn't melt at all; only in the sunshine early and
  // late in the winter (and for good once it's spring).
  const winterNow = seasonUniforms.uWinter.value;
  const firstSnowing = firstSnow();
  const snowing = weather.rain > 0.2 && (winterNow > 0.5 || firstSnowing);
  const sunshine = smooth(0.05, 0.25, dayNight.sunDir.y) * (1 - smooth(0.5, 0.8, weather.cover)) * (weather.rain > 0.05 ? 0 : 1);
  const thaw = sunshine * (1 - smooth(0.6, 0.9, winterNow)) / 240 + (winterNow < 0.05 ? 1 / 120 : 0);
  seasonUniforms.uSnowfall.value = Math.min(1, Math.max(0, seasonUniforms.uSnowfall.value + (snowing ? dt / 60 : -dt * thaw)));
  // (And it builds up deep, slowly: a foot of it after ten minutes or so of snowing; melting a little slower than the fresh dusting.)
  seasonUniforms.uSnowDepth.value = Math.min(1, Math.max(0, seasonUniforms.uSnowDepth.value + (snowing ? dt / 600 : -dt * thaw * 0.5)));
  snowBlanket.update(camera.position.x, camera.position.z);
  // The winter's snowfalls, counted: after the first the crops die; after the
  // second the grass dies back and is gone under the snow, till spring.
  const st = seasons.time;
  if (snowing && !wasSnowing && (st > 2.5 || st < 0.15)) seasonUniforms.uSnowfalls.value++;
  wasSnowing = snowing;
  if (st > 0.3 && st < 2.4) seasonUniforms.uSnowfalls.value = 0;
  const grassGone = seasonUniforms.uSnowfalls.value >= 2 && (st > 2.5 || st < 0.15) ? 1 : 0;
  const cropsDead = seasonUniforms.uSnowfalls.value >= 1 && (st > 2.5 || st < 0.15);
  seasonUniforms.uCropWither.value += Math.max(-dt / 60, Math.min(dt / 45, (cropsDead ? 1 : 0) - seasonUniforms.uCropWither.value));
  seasonUniforms.uCropGone.value += Math.max(-dt / 60, Math.min(dt / 90, (cropsDead && seasonUniforms.uCropWither.value > 0.95 ? 1 : 0) - seasonUniforms.uCropGone.value));
  seasonUniforms.uGrassGone.value += Math.max(-dt / 300, Math.min(dt / 60, grassGone - seasonUniforms.uGrassGone.value));
  game.structures.snowHere.value = snowBlanket.cold(camera.position.x, camera.position.z);
  prof.mark('sky, weather, light');
  shadowReach(dt);
  northernLights(dt);
  // Rain closes the view in, and so does the mist that lies over the
  // wetlands at dawn.
  clearGrass();
  pushGrass();
  const mist = marshMist(dt);
  // (Under a lid of grey cloud a grey haze lies over everything, softening the distance.)
  const lid = smooth(0.6, 0.92, weather.cover);
  scene.fog.near = openFog.near * (1 - 0.75 * localRain) * (1 - 0.85 * mist) * (1 - 0.7 * lid);
  scene.fog.far = openFog.far * (1 - 0.5 * localRain) * (1 - 0.75 * mist) * (1 - 0.3 * lid);
  if (mist > 0) scene.fog.color.lerp(MIST, 0.45 * mist);
  stormTint();
  smokyHaze(dt);
  nightSight(dt);
  dayNight.sky.visible = true;
  applyCaveHaze(dt);
  applyUnderwater();
  applySandstorm();
  applyWhiteout(dt);
  prof.mark('fog, haze, water look');
  cloudSky.cover = weather.cover;
  cloudSky.storm = weather.storm;
  cloudSky.weather = weather;
  cloudSky.day = dayNight.day;
  cloudSky.viewMatrix = camera.matrixWorldInverse;
  // (Every other frame, with the time since: they drift a few centimetres a frame.)
  cloudOwed += dt;
  if (shadowTurn === 0 || cloudOwed > 0.1) {
    clouds.update(cloudOwed, camera.position, dayNight.horizon, generator, wind, cloudSky);
    skyLayers.visible = clouds.group.visible;
    if (clouds.group.visible) skyLayers.update(cloudOwed, camera.position, clouds, cloudSky, dayNight.horizon, dayNight.horizon, generator, WORLD.seaLevel, camera.far);
    cloudOwed = 0;
  }
  showers.update(dt, camera, clouds.wind, wind, dayNight.horizon, scene.fog);
  // (Under one of the showers you can see, it's raining on you too.)
  localRain = Math.max(weather.rain * Math.min(1, climate.wet), showers.rainAt(camera.position)); // (the desert hardly gets any: see climateHere)
  prof.mark('clouds & showers');
  tornadoUpdate(dt);
  seasons.update(dayNight.playing ? dt / (WORLD.dayLengthMinutes * 60) : 0, dt);
  if (dayNight.playing) game.passDays(dt / (WORLD.dayLengthMinutes * 60));
  // In a cold winter, it snows (over the lands that have one).
  const snow = Math.max(seasonUniforms.uWinter.value, firstSnowing ? (seasons.highSnowing ? smoothstep(60, 85, camera.position.y) : 1) : 0, seasonUniforms.uHighSnow.value * smoothstep(80, 100, camera.position.y)) * coldHere(dt);
  whiteout.snow = snow;
  // (The rain and snow kept off under the roofs and floors near by: looked for twice a second.)
  if ((roofScan.wait -= dt) <= 0) {
    roofScan.wait = 0.5;
    const c = camera.position, near = [];
    for (const s of game.structures.list) {
      const k = game.structures.kind?.(s.type);
      if (!k || !(k.roof || k.floor) || Math.abs(s.x - c.x) > 40 || Math.abs(s.z - c.z) > 40) continue;
      near.push({ x: s.x, z: s.z, rot: s.rot, top: s.y + (k.roof ? (k.flat ? 0.25 : 1.9) : 0.15), d: Math.hypot(s.x - c.x, s.z - c.z) });
    }
    near.sort((a, b) => a.d - b.d);
    rain.setRoofs(near);
  }
  // (Snow comes down thicker than rain: a heavy fall, more of it in the air.)
  rain.update(worldNow, camera.position, Math.min(1, localRain * (1 + 0.6 * snow)), clouds.wind, wind, dayNight.horizon, snow);
  // The tide: in and out twice a day, some 60 cm either way (higher at a storm's surge).
  tide.value = 0.6 * Math.sin((dayNight.day + dayNight.hour / 24) * Math.PI * 4) + 0.5 * (seaStorm.value ?? 0);
  prof.mark('rain, snow, tornado');
  // Water: the sun's glitter on it (not behind cloud), rings where the rain falls; the waterfalls' mist in the daylight.
  sparkleUniforms.uSunView.value.copy(dayNight.lightDirection).transformDirection(camera.matrixWorldInverse);
  sparkleUniforms.uSunColor.value.copy(dayNight.light.color);
  sparkleUniforms.uGlitter.value = Math.min(1, dayNight.light.intensity / 2.2) * (1 - smoothstep(0.55, 0.85, weather.cover)) * (1 - weather.rain);
  sparkleUniforms.uRainfall.value = localRain * (1 - snow);
  mistLight.value = 0.2 + 0.8 * smoothstep(-0.1, 0.25, dayNight.sunDir.y);
  // Leaves drifting down from the trees round about.
  const autumn = seasonUniforms.uAutumn.value, spring = seasonUniforms.uSpring.value, winter = seasonUniforms.uWinter.value;
  // (In and near the jungle no leaves turn and fall.)
  const turning = smoothstep(0.3, 0.6, cold.value);
  birdBurst.update(dt);
  if (!underwater) fallingLeaves.update(dt, camera, trees.crowns, WORLD.chunkSize, (x, z) => chunks.groundHeightAt(x, z), { autumn: autumn * turning, spring, winter: winter * turning, summer: Math.max(0, 1 - (autumn + winter) * turning - spring) }, wind, windDirection.value, sheltered);
  prof.mark('falling leaves');
  body.update(controls, dt);
  prof.mark('  body');
  geese.update(dt, camera, { spring, autumn: autumn * turning }, sound, (x, z) => (sound.from(x, z), panTowards(camera, x, z)));
  prof.mark('  geese');
  const gameLights = game.update(dt, {
    time: now / 1000, wind: clouds.wind, light: ambientLight, day: around.env.day, night: 1 - around.env.day, rain: localRain, underwater,
    snowing: weather.rain > 0.2 && seasonUniforms.uWinter.value > 0.5 && cold.value > 0.3,
    // A blizzard: a hard snowstorm (bitter cold in the wind).
    dust: sandstorm.amount,
    blizzard: seasonUniforms.uWinter.value > 0.5 && cold.value > 0.3 ? smoothstep(0.45, 0.85, weather.rain) * (0.5 + 0.5 * weather.storm) : 0,
    winter: seasonUniforms.uWinter.value, spring: seasonUniforms.uSpring.value, autumn: seasonUniforms.uAutumn.value,
    summer: Math.max(0, 1 - seasonUniforms.uWinter.value - seasonUniforms.uSpring.value - seasonUniforms.uAutumn.value),
    planPoint: (origin, direction, reach) => solidHit(origin, direction, reach)?.point ?? null,
    season: seasons.name,
    // (Underground: what kind of cave, see CaveField.biomeAt; and lava under your feet.)
    cave: sheltered ? generator.caves.biomeAt(camera.position.x, camera.position.y, camera.position.z) : null,
    lava: sheltered && !!waterAt(camera.position.x, camera.position.z)?.lava && camera.position.y - controls.eyeHeight < (waterAt(camera.position.x, camera.position.z)?.level ?? -1e9) + 0.3,
  });
  prof.mark('game (survival, building)');
  caveSounds(dt);
  const swampLamps = glowSwampHere.v > 0.05 ? wonders.lightsNear(camera.position) : [];
  torches.update(worldNow, camera.position, caveGlowLights.length || swampLamps.length ? [...gameLights, ...caveGlowLights, ...swampLamps] : gameLights);
  heldTorchLight(gameLights.find((l) => l.held), worldNow);
  if ((aridHere.wait -= dt) <= 0) {
    aridHere.wait = 3;
    const w = generator.getBiomeWeights(camera.position.x, camera.position.z, {});
    aridHere.v = Math.min(1, (w.desert ?? 0) + (w.badlands ?? 0) + (w.saltFlat ?? 0) + 0.6 * (w.savanna ?? 0));
  }
  flashFloods.update(dt, { eye: camera.position, arid: aridHere.v, storm: weather.storm, rain: localRain, height: (x, z) => { const h = chunks.groundHeightAt(x, z); return Number.isFinite(h) ? h : generator.getHeight(x, z); }, sound, flash: (t) => game.hotbar?.flash(t), sheltered });
  lavaBubbles.update(dt, sheltered ? camera.position : null, caveGlowLights, sound, (x, z) => panTowards(camera, x, z));
  // (The ore and the rest on the cave floors: only what could be made out from here drawn. See GroundItems.packCave.)
  game.items.packNear(camera.position.x, camera.position.z); // (the small things lying about: only those near enough to see. See GroundItems.packNear.)
  if (sheltered) game.items.packCave(camera.position.x, camera.position.y, camera.position.z, 70, scene.fog?.far ?? 400);
  updateCaveLife(now / 1000, sheltered ? camera.position : null, (x, y, z) => generator.caves.clearLine(camera.position.x, camera.position.y, camera.position.z, x, y, z));
  // The spiders in the dark, round you when you're down in the caves.
  // The landmarks near you (found, the first time you come to one), and the old mines' timbers.
  if (landmarks.generator !== generator) (landmarks.generator = generator), landmarks.built.forEach((b) => scene.remove(b.group)), landmarks.built.clear();
  landmarks.winter = seasonUniforms.uWinter.value;
  greatBoulders.update(camera.position.x, camera.position.z, dt, generator, viewDistance() * 0.85, (x, z) => chunks.hasChunkAt(x, z));
  prof.mark('torches & cave life');
  denLife(dt);
  thinIce(dt);
  prof.mark('  lm: dens & ice');
  landmarks.update(dt, camera.position.x, camera.position.z);
  prof.mark('  lm: landmarks.update');
  game.landmarkHere = sheltered ? null : landmarks.at(camera.position.x, camera.position.z);
  if (game.landmarkHere && controls.mode === 'walk' && game.mode !== 'creative') game.discoverLandmark(game.landmarkHere);
  prof.mark('  lm: dens, ice, discover');
  if ((mineWait -= dt) <= 0) {
    mineWait = 1;
    mineProps.update(camera.position.x, camera.position.z, generator.caves.field);
    for (const c of mineProps.chests) if (Math.hypot(c.x - camera.position.x, c.y - camera.position.y, c.z - camera.position.z) < 30) game.ruinChest(c);
    if (sheltered) for (const m of generator.caves.field.minesNear(camera.position.x, camera.position.z, camera.position.x, camera.position.z)) if (generator.caves.field.mineAt(m, camera.position.x, camera.position.y - 1, camera.position.z) < 0) game.inMine(m.id);
  }
  prof.mark('landmarks & mines');
  templeTraps(dt);
  templeAmbience(dt);
  quicksand(dt);
  spiders.update(Math.min(dt, 0.1), {
    eye: camera.position, under: caveFocus.under && controls.mode === 'walk', caves: generator.caves, terrain: (x, z) => chunks.groundHeightAt(x, z),
    hurt: (d) => game.hurt(d, 'a cave spider'), poison: () => game.survival.poison(25), fear: game.fearLights(),
    sound, pan: (x, z) => panTowards(camera, x, z), alive: game.survival.alive && !(peaceful?.checked ?? false),
    chamberAt: (x, z) => generator.caves.field.chamberAt(x, z),
    nests: (x, z) => eggsNear(x, z, 45),
    webs: (x, z, r) => websNear(x, z, r),
    broodGone: (key) => { const died = game.wildlife.bossDeaths?.[key]; return died !== undefined && dayNight.day + dayNight.hour / 24 - died < 6; },
  });
  prof.mark('cave spiders');
  {
    // (The boat you're in: where it is, the way it's going, how fast.)
    const r = game.riding, mx = r ? r.x - (seaBoat.x ?? r.x) : 0, mz = r ? r.z - (seaBoat.z ?? r.z) : 0;
    const boat = r ? { x: r.x, z: r.z, rot: Math.hypot(mx, mz) > 1e-4 ? Math.atan2(mx, mz) : r.rot, speed: Math.hypot(mx, mz) / Math.max(dt, 1e-3) } : null;
    if (r) (seaBoat.x = r.x), (seaBoat.z = r.z);
    sea.update(Math.min(dt, 0.1), {
      eye: camera.position, waterAt: (x, z) => waterAt(x, z), ground: (x, z) => chunks.groundHeightAt(x, z), ocean: (x, z) => generator.getOceanness(x, z),
      boat, swimming: controls.swimming, time: now / 1000, sound, pan: (x, z) => panTowards(camera, x, z), splash: (x, y, z, size = 1) => traces.splash(x, y, z, 6, 1.2 * size, 0.6 * size),
      hurt: (d) => game.hurt(d, 'the Deep Coil', { bite: true }), bleed: () => game.survival.bleed(120), alive: game.survival.alive && !(peaceful?.checked ?? false),
      wind: windDirection.value,
      broodGone: (key) => { const died = game.wildlife.bossDeaths?.[key]; return died !== undefined && dayNight.day + dayNight.hour / 24 - died < 6; },
    });
  }
  prof.mark('sea life');
  updateVisibility();
  const haze = heatHaze(dt);
  sound.update(underwater ? 0 : localRain * (1 - snow), sheltered || underwater, game.indoors?.roof ?? 0, game.indoors?.walls ?? 0);
  const env = surroundings(dt, snow);
  if (!sheltered && !underwater) surfSound();
  // The wildlife round you. (In a hard winter they walk out on the ice of
  // a frozen lake or pond, not along its bed.)
  const wildGround = seasonUniforms.uWinter.value > 0.5 ? (x, z) => {
    const g = chunks.groundHeightAt(x, z), w = waterAt(x, z, true);
    return w?.frozen ? Math.max(g, w.level) : g;
  } : (x, z) => chunks.groundHeightAt(x, z);
  // (How much of a glowing swamp you're in, looked at again now and then: its fireflies, its mist, its lights.)
  if (!(worldNow < glowSwampHere.next && glowSwampHere.next - worldNow < 1)) (glowSwampHere.next = worldNow + 0.7), (glowSwampHere.v = sheltered ? 0 : generator.glowSwampAt(camera.position.x, camera.position.z));
  wildWater.clear(); // (afresh each frame: the tide, a flood, the ice all as they are now)
  const life = {
    snowDepth: (x, z) => snowBlanket.depthAt(x, z), // (the deep snow: the birds land on top of it)
    lava: (x, z) => generator.onLiveLava(x, z), // (a live lava flow: kept off; dies in it)
    waveAt: (x, z) => (game.waveAt ? game.waveAt(x, z).y : 0), // (the swell, for a body afloat)
    glowSwamp: glowSwampHere.v,
    bloodMoon: dayNight.bloodMoon ?? 0,
    waterAt: wildWaterAt,
    splash: (x, y, z, size = 1) => traces.splash(x, y, z, 6, 1.2 * size, 0.6 * size),
    bleed,
    fires: game.fearLights(), cooking: () => game.cooking(), wildfires: tornadoes.now?.strength > 0 ? [...fires.zones(), { x: tornadoes.now.x, z: tornadoes.now.z, r: tornadoes.now.r * 6 + 150 }] : fires.zones(), caches: () => game.caches(), raid: (c) => game.raid(c), forceDoor: (x, z, kind) => game.forceDoor(x, z, kind), worldDay: dayNight.day + dayNight.hour / 24, keep: keepOf, keepWon: !!game.keep?.won || game.mode === 'creative',
    autumn: seasonUniforms.uAutumn.value,
    step: (a, x, z, running) => {
      const [shape, size] = ANIMAL_PRINTS[a.kind] ?? [PRINT.hoof, 0.12];
      footfall(x, z, a.heading, shape, size * a.scale, running ? 1 : 0.35, size >= 0.07); // (the faint tracks in grass to follow: not a bird's or a snake's)
      logTrack(a, x, z, size);
      // (Close by, you hear them: hooves and paws on the ground, a branch
      // cracking as a big one comes through the woods.)
      const d = Math.hypot(x - camera.position.x, z - camera.position.z);
      // (The giants: an elephant's tread a deep, heavy thud heard a long way off, the ground trembling under you when it's close.)
      const heavy = (HEAVY_TREAD[a.kind] ?? 0) * (a.scale ?? 1);
      if (heavy > 0 && d < 30 + 60 * heavy && Math.random() < 0.75) {
        const pan = panTowards(camera, x, z), loud = Math.min(0.95, heavy * (running ? 1.3 : 0.9) * 14 / (d + 10));
        sound.from(x, z);
        sound.call('thump', pan, loud);
        if (d < 14 * heavy) game.shake = Math.max(game.shake ?? 0, 0.31 + 0.25 * heavy * (1 - d / (14 * heavy)));
      }
      if (d < 22 && size * a.scale > 0.09) {
        const pan = panTowards(camera, x, z), loud = Math.min(1, 8 / (d + 4)) * (running ? 1 : 0.55) * Math.min(1.4, size * a.scale * 7);
        const surface = stepSurface(x, z);
        if (surface !== 'water') sound.step(surface, loud * 0.6);
        if (surface === 'leaves' && Math.random() < 0.04 * (running ? 2 : 1)) sound.call('crack', pan, loud * 0.8);
      }
    },
    camera, forward: dir, generator, ground: wildGround, trees, rocks, chunkSize: WORLD.chunkSize, seaLevel: WORLD.seaLevel, seed: generator.seed,
    worldDay: dayNight.day + dayNight.hour / 24, // (for the great beasts' coming back: see Wildlife.#bosses)
    // (A torch in your hand, or a fire or torch close by: the animals' eyes shine back out of the dark. See Wildlife.#eyeshine.)
    eyeLight: gameLights.some((l) => Math.hypot(l.x - camera.position.x, l.z - camera.position.z) < 12) || torches.torches.some((t) => t.lit && t.point.distanceTo(camera.position) < 10),
    day: env.day, dawn: env.dawn, dusk: env.dusk, night: 1 - env.day, winter, spring, summer: Math.max(0, 1 - autumn - spring - winter),
    underwater, rain: localRain, storm: weather.storm, stormComing: weather.approaching?.storm ?? 0, snowing: snowing ? snow : 0, wind, windDir: windDirection.value, meadow: Math.min(1, env.grass + env.wetland + 0.3 * env.woods),
    sheltered, sound, pan: (x, z) => (sound.from(x, z), panTowards(camera, x, z)), tame: peaceful?.checked ?? WORLD.tameWildlife,
    player: game.player, structures: game.structures, ruins, // (and the ruins' walls, to keep out of: see RuinLayer.obstacles)
    fx: bossFx, // (a great beast's moves, shown: see BossFx)
    // (Online: the others, for the host's animals to mind; their calls, to be heard by everyone.)
    others: sync.others(), people: sync.people(), netTime: mp.roomTime(),
    emit: (n, x, z, v, d, heard) => sync.emit(n, x, z, v, d, heard), emitTo: (id, what) => sync.emitTo(id, what),
  };
  prof.mark('sound & surroundings');
  wildlife.update(dt, life);
  bossFx.update(dt, wildGround);
  heartbeat(dt);
  coralLayer.refresh(camera.position);
  mushrooms.refresh(camera.position);
  understory.refresh(camera.position);
  if (controls.mode === 'walk' && !sheltered) {
    const pp = camera.position;
    piranha.update(dt, {
      camera, feet: pp.y - controls.eyeHeight, water: waterAt(pp.x, pp.z), generator, bleeding: game.survival.bleeding > 0, alive: game.survival.alive && !(peaceful?.checked ?? false) && game.mode !== 'creative',
      hurt: (d) => game.hurt(d, 'piranha', { bite: true }), bleed: () => game.survival.bleed(50), splash: (x, y, z, n, sp, r) => traces.splash(x, y, z, n, sp, r), sound, flash: (t) => game.hotbar?.flash(t),
    });
  } else piranha.update(dt, { camera, feet: 0, water: null, generator, alive: false });
  prof.mark('animals');
  // (A ghost following a friend: drifting along behind and above them.)
  if (game.ghost && game.ghostFollow != null) {
    const r = mp.others.get(game.ghostFollow);
    if (!r) game.ghostFollow = null;
    else {
      const p = r.root.position, yaw = controls.euler.y, k = 1 - Math.exp(-dt * 3);
      camera.position.x += (p.x + Math.sin(yaw) * 4 - camera.position.x) * k;
      camera.position.y += (p.y + 3 - camera.position.y) * k;
      camera.position.z += (p.z + Math.cos(yaw) * 4 - camera.position.z) * k;
    }
  }
  social.update(dt);
  mp.update(dt, {
    ghost: !!game.ghost, // (unseen: nothing sent)
    x: camera.position.x, y: camera.position.y - controls.eyeHeight, z: camera.position.z, yaw: controls.euler.y, pitch: controls.euler.x, // (the way you look: yaw first, then pitch)
    crouch: controls.crouch, sprint: controls.sprinting, swim: controls.swimming, fly: controls.mode !== 'walk', ...airFlags(), ride: !!game.mount,
    pose: game.pose(), // (what's in your hand, what you're doing with it)
  });
  sync.update();
  prof.mark('online');
  fish.shared = game.items.taken; // (the fish caught, online: shared like what's picked up)
  fish.update(dt, { ...life, traces, autumn, ground: (x, z) => chunks.groundHeightAt(x, z) });
  prof.mark('fish');
  traces.update(dt);
  cutBlades.update(dt);
  prof.mark('tracks & splashes');
  // Fire, smoke and dust, lit by the light of the sky.
  ambientLight.copy(scene.fog.color).lerp(MIST_WHITE, 0.25).multiplyScalar(0.6 + 0.5 * Math.min(1, dayNight.light.intensity / 2));
  const night = dayNight._w?.night ?? 0;
  wonders.night = night;
  wonders.eye = camera.position;
  updateFireSeason(weather.rain > 0.3 && !snowing);
  seaCoast.storm = weather.storm;
  seaStorm.value = weather.storm;
  updateFloods(dt);
  const air = { time: worldNow, netTime: worldNow, clock: worldNow, day: dayNight.day + dayNight.hour / 24, camera, generator, wind: clouds.wind, rain: localRain, dryness: fireSeason.dryness, light: ambientLight, night, sound, pan: (x, z) => (sound.from(x, z), panTowards(camera, x, z)), ground: (x, z) => generator.getBaseHeight(x, z) };
  fires.update(dt, air);
  prof.mark('fires');
  // (Where you walk, over and over, a path wears into the grass.)
  if (controls.mode === 'walk' && !controls.swimming && !sheltered && controls.moving && !game.riding) {
    const fx = camera.position.x, fz = camera.position.z, cell = `${Math.floor(fx)},${Math.floor(fz)}`;
    if (cell !== grassCut.lastTread && Math.abs(camera.position.y - controls.eyeHeight - chunks.groundHeightAt(fx, fz)) < 0.4) {
      const s = stepSurface(fx, fz);
      if (s === 'grass' || s === 'dirt' || s === 'leaves') grassCut.tread(fx, fz, air.day);
    }
  }
  grassCut.update(dt, camera.position, air.day);
  volcanoes.update(dt, air);
  sandstorm.update(dt, { ...air, desert: sheltered ? 0 : mistState.desert ?? 0, ground: (x, z) => chunks.groundHeightAt(x, z) || camera.position.y, fog: scene.fog.color });
  devils.update(dt, { ...air, seed: generator.seed, hour: dayNight.hour, winter: seasonUniforms.uWinter.value, ground: (x, z) => chunks.groundHeightAt(x, z) });
  shootingStars.update(dt, camera, sheltered || underwater ? 0 : (dayNight._w?.night ?? 0) * (1 - smooth(0.3, 0.6, weather.cover)), worldNow, dayNight.meteors ?? 0, dayNight.radiant ?? 0);
  prof.mark('dust, volcanoes, stars');
  skyNews();
  life.beeBoxes = game.structures.list.filter((st) => st.type === 'beeBox' && st.data?.bees);
  insects.update(dt, life);
  prof.mark('insects');
  env.tornado = tornadoes.sound?.loud ?? 0;
  env.tornadoPan = tornadoes.sound?.pan ?? 0;
  env.hail = tornadoes.sound?.hail ?? 0;
  env.buzz = insects.buzz.level;
  env.buzzPan = insects.buzz.pan;
  // (The calls round about by the room's clock and where you are: see Sound's ambience.)
  env.clock = worldNow;
  env.cell = [Math.round(camera.position.x / 150), Math.round(camera.position.z / 150)];
  env.panTo = (a) => panTowards(camera, camera.position.x + Math.cos(a) * 40, camera.position.z + Math.sin(a) * 40);
  // (Underground the wind and the water above are shut out: only the river in the rock, if there's one near.)
  env.rush = controls.gliding ? Math.min(1, Math.max(0, ((controls.glideSpeed ?? 0) - 5) / 30)) : 0;
  sound.approaching(weather.auto !== false ? weather.coming : null, dt, sheltered || (game.indoors?.walls ?? 0) > 0.5); // (rain on its way, heard before it's here)
  // (The woods going still: a hunter near. See Wildlife.hushAt; the silence falls quickly and lifts slowly.)
  {
    const h = sheltered || controls.mode !== 'walk' ? 0 : wildlife.hushAt(camera.position.x, camera.position.z);
    hushState.v += (h - hushState.v) * Math.min(1, dt / (h > hushState.v ? 1.5 : 12));
    env.hush = hushState.v;
  }
  sound.ambience(sheltered ? { ...env, woods: 0, jungle: 0, grass: 0, wetland: 0, wind: 0, gust: 0, fall: 0, river: 0, brook: caveSounds.brook ?? 0, brookPan: 0, canopy: 0, exposure: 0, storm: 0 } : env);
  // (The ground trembles as a volcano rumbles.)
  lavaHeat(dt);
  const tremble = !controls.swimming ? (volcanoes.shake > 0 ? Math.sin(now * 0.05) * 0.07 * volcanoes.shake : 0) + (quake.shake > 0 ? (Math.sin(now * 0.041) + 0.6 * Math.sin(now * 0.097 + 1.3)) * 0.16 * quake.shake : 0) + ((game.shake ?? 0) > 0.3 ? Math.sin(now * 0.06) * 0.09 * Math.min(1.5, game.shake) : 0) : 0; // (and a great beast's blows: see Game.bossEvent)
  camera.position.y += tremble;
  // (Shaking with the cold: hypothermia. And the world blurring with it.)
  const hypo = controls.mode === 'walk' ? game.survival?.hypo ?? 0 : 0;
  const shiverX = hypo > 0.05 ? Math.sin(now * 0.13) * 0.006 * hypo : 0, shiverY = hypo > 0.05 ? Math.sin(now * 0.171 + 1) * 0.008 * hypo : 0;
  camera.position.x += shiverX;
  camera.position.y += shiverY;
  const blur = hypo > 0.35 ? Math.round((hypo - 0.35) * 40) / 10 : 0;
  if (blur !== chill.blur) (chill.blur = blur), (canvas.style.filter = blur ? `blur(${blur}px)` : '');
  prof.mark('ambient sound');
  const eye = thirdPersonView(dt, now);
  camera.updateMatrixWorld();
  chunks.sunHigh = dayNight.sunDir.y > 0.6; // (the sun high: shadows short)
  chunks.cull(camera.position); // (the land behind the hills not drawn)
  shadowCull();
  farTrees.cull(camera, chunks.shadowVolume); // (and only the far trees in view)
  prof.mark('culling');
  // (Every other frame, for what can wait a frame: see the clouds.)
  shadowTurn = (shadowTurn + 1) % 2;
  // (Animals only, for testing: everything else hidden, each animal labelled.)
  const animalsOnly = animalsOnlyBox?.checked;
  const hidden = [];
  if (animalsOnly) {
    for (const child of scene.children) if (child.visible && !child.isLight && !child.userData.wildlife) (child.visible = false), hidden.push(child);
  }
  labelAnimals(animalsOnly);
  prof.gpuBegin();
  if (ui.rays.checked && !animalsOnly) {
    light.strength = dayNight.lightStrength;
    light.reach = dayNight.shaftReach;
    light.haze = haze;
    rayEffects.render(scene, camera, light);
  } else {
    renderer.render(scene, camera);
  }
  for (const child of hidden) child.visible = true;
  prof.gpuEnd();
  prof.mark('drawing (CPU side)');

  if (eye) camera.position.copy(eye); // (back to your own eyes, for everything else)
  camera.position.y -= tremble + shiverY;
  camera.position.x -= shiverX;
  // (On the map: the ruins you've been to, and where an old map showed more.)
  // (Testing: every ruin for 2 km round, the far ones pointed to from the map's edge.)
  const testing = game.mode === 'testing';
  const keepMark = testing ? { ...ruins.keep(generator), r: 0 } : game.keep?.mark;
  // (The ruins round about: looked for twice a second, not every frame; a few new squares at a time.)
  if ((ruinMarks.wait -= elapsed) <= 0 || ruinMarks.testing !== testing) {
    ruinMarks.wait = 0.5;
    ruinMarks.testing = testing;
    ruinMarks.list = (testing ? ruins.sitesNear(camera.position.x, camera.position.z, 2000, generator, 4) : ruins.sitesOf(game.ruinsSeen, generator)).filter((r) => !r.keep).map((r) => ({ x: r.x, z: r.z, kind: 'ruin', edge: testing }));
  }
  // (The ruins and the Keep as the map's set to show them: see BiomeMap.show.)
  const shown = bigMap?.show ?? {};
  minimap.marks = [...(keepMark && shown.keep !== false ? [{ x: keepMark.x, z: keepMark.z, r: keepMark.r, kind: 'keep' }] : []), ...(game.waypoint ? [{ x: game.waypoint.x, z: game.waypoint.z, kind: 'goal' }] : []), ...(shown.ruins !== false ? ruinMarks.list : [])];
  prof.mark('map marks (ruins)');
  minimap.fog = game.mode === 'survival' ? { explored: game.explored, size: WORLD.chunkSize, version: game.exploredVersion ?? 0 } : null;
  minimap.others = othersOnMap();
  minimap.flags = flagsOnMap();
  minimap.update(generator, camera.position, Math.atan2(dir.x, -dir.z), WORLD.seaLevel);
  // (The big map, open online: redrawn now and then, so the others move on it.)
  if (mp.connected && bigMap.isOpen && (mapOthersWait = (mapOthersWait ?? 0) - dt) <= 0) (mapOthersWait = 1), bigMap.draw();
  prof.mark('minimap');

  // (And within the land's share: each layer's building, and the terrain's.)
  const extra = {};
  for (const [k, ms] of Object.entries(chunks.stats.layers)) {
    const d = ms - (profLayers[k] ?? 0);
    if (d > 0) extra[`  land: ${k}`] = d;
  }
  extra['  land: terrain mesh'] = chunks.stats.terrainMs - profTerrain;
  profLayers = { ...chunks.stats.layers };
  profTerrain = chunks.stats.terrainMs;
  prof.end(elapsed, extra);
  // (What's spare of the next frame for the land to be built in: the frame's
  // length, as the screen gives them, less what everything but the land
  // took this time, and a little to keep in hand.)
  frameLength += (Math.min(0.034, Math.max(0.0069, elapsed)) - frameLength) * 0.05;
  chunks.spare = frameLength * 1000 - 2.5 - (performance.now() - started - (chunks.spent ?? 0));
  frames++;
  fpsTime += elapsed;
  cpuTime += performance.now() - started;
  if (fpsTime >= 0.5) {
    const fps = frames / fpsTime;
    ui.fps.textContent = Math.round(fps);
    // (How long the frame's own work takes, and how much it draws (shadows
    // included): with a low FPS, a low CPU time means the graphics card is
    // the limit.)
    ui.cpu.textContent = `${(cpuTime / frames).toFixed(1)} ms`;
    ui.draws.textContent = renderer.info.render.calls;
    const tris = renderer.info.render.triangles;
    ui.tris.textContent = tris >= 1e6 ? `${(tris / 1e6).toFixed(1)}M` : `${Math.round(tris / 1e3)}k`;
    cpuTime = 0;
    frames = 0;
    fpsTime = 0;
    ui.chunks.textContent = chunks.pendingCount
      ? `${chunks.loadedCount} +${chunks.pendingCount}`
      : `${chunks.loadedCount}`;
    ui.trees.textContent = `${((trees.count + farTrees.count) / 1000).toFixed(1)}k`;
    ui.wind.textContent = describeWind(wind);
    ui.weatherAuto.textContent = `Auto · ${weather.label}`;
    ui.seasonAuto.textContent = `Auto · ${seasons.name}`;
    ui.clock.textContent = game.mode === 'survival' ? dayNight.roughClock : dayNight.clock; // (living, you judge it by the light)
    if (document.activeElement !== ui.time) ui.time.value = dayNight.hour.toFixed(2);
    ui.alt.textContent = `${Math.round(camera.position.y)} m`;
    // (Where you are, so a screenshot says where to look.)
    if (ui.pos) ui.pos.textContent = `x ${Math.round(camera.position.x)} · z ${Math.round(camera.position.z)}`;
    ui.speed.textContent = `${Math.round(controls.currentSpeed)} m/s`;
    // (Worked out by a chunk worker, which knows the rivers already: the
    // main thread never has to.)
    if (sheltered) {
      // (Which kind of cave: see CaveField.biomeAt.)
      const { x, y, z } = camera.position, ch = generator.caves.field.chamberAt(x, z);
      ui.biome.textContent = ch?.c.shaft && ch.e < 1.1 && y < ch.c.y + ch.c.ry ? 'Giant Crystal Shaft' : CAVE_NAMES[generator.caves.biomeAt(x, y, z)] ?? 'Cave';
    }
    else if (!describing) {
      describing = true;
      const { x, z } = camera.position;
      chunks
        .task({ kind: 'describe', x, z })
        .catch(() => generator.describe(x, z))
        .then((label) => {
          if (sheltered) return;
          ui.biome.textContent = label;
          noteCountry(label);
        })
        .finally(() => (describing = false));
    }
  }
  requestAnimationFrame(tick);
}
let describing = false;
// (Every few seconds: what's round you written into the map's notes on this kind of country. See biomeNotes.)
let notedAt = 0;
function noteCountry(label) {
  const now = performance.now();
  if (now - notedAt < 4000 || !label || ui.fly?.checked) return; // (not flying about, testing)
  notedAt = now;
  const { x, z } = camera.position;
  const animals = [], beasts = [];
  for (const a of wildlife.animals) {
    if (!a.alive || a.tame || a.home || Math.abs(a.x - x) > 70 || Math.abs(a.z - z) > 70) continue;
    if (a.boss) beasts.push(a.boss.name);
    else animals.push(a.kind);
  }
  game.biomeNotes.record(label, { trees: trees.kindsNear(x, z, 45), animals, beasts, finds: game.items.idsNear(x, z, 40) });
}
var frameLength = 1 / 60;
var mapOthersWait = 0;
var frameCap = { fps: 0, last: 0 }; // (see Settings: the frame-rate limit)

// The menus' sounds (see Sound.ui): a soft wooden click for a button, a page
// turning as a menu page changes, and the inventory, crafting, journal and
// chests opening and shutting.
if (!TESTING) {
  document.addEventListener('click', (e) => {
    if (e.target.closest?.('button, .slot, [role=tab], [role=radio], summary')) sound.ui('click');
  }, true);
  let lastHover = null;
  document.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.('.start-menu button, .start-menu .cc-sw');
    if (b && b !== lastHover) sound.ui('hover');
    lastHover = b;
  });
  const panels = ['.craft', '.chest-ui', '.inv-ui', '.journal-ui', '.skills-ui', '.stats-ui'];
  const seen = new WeakMap();
  new MutationObserver((list) => {
    for (const m of list) {
      const el = m.target;
      if (m.attributeName !== 'hidden' || !panels.some((p) => el.matches?.(p))) continue;
      if (seen.get(el) === el.hidden) continue;
      seen.set(el, el.hidden);
      sound.ui(el.hidden ? 'close' : 'open');
    }
  }).observe(document.body, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  // (A menu page changed: see StartMenu.#show.)
  window.addEventListener('sm-page', () => sound.ui('page'));
}
var ruinMarks = { wait: 0, list: [], testing: null };
requestAnimationFrame(tick);

// Exposed for tinkering from the dev console.
globalThis.__prof = prof;
window.world = { farMottle, drawVariantsOn, eyes, skyLayers, ruins, social, birdBurst, greatBoulders, prof, flood, riverFlood, startQuake: (power = 1) => (quake.at = { start: mp.roomTime() ?? performance.now() / 1000, dur: 10, power }), rockfalls, fireSeason, avalanches, startAvalanche, THREE, landmarks, mineProps, geese, tornadoes, spawnTornado, dayNight, spiders, bigMap, mp, sync, waterAt, game, traces, fish, fires, spiders, volcanoes, sandstorm, devils, renderer, scene, camera, chunks, farTrees, trees, fallingLeaves, cloudShadowUniforms, wildlife, insects, water, rivers, controls, dayNight, clouds, weather, seasons, rain, lightning, sound, showers, aurora, bow, rayEffects, torches, hotbar, groundAt, placeTrees, snowBlanket, seasonUniforms, TREE_GEOMETRIES, whiteout, get localRain() { return localRain; }, get generator() { return generator; }, WORLD };

// (The rest of a test address: the time of day, weather and season, and
// the panels hidden for a clean picture. See TEST.)
if (TEST.has('hour')) {
  const cycle = document.getElementById('cycle');
  if (cycle?.checked) cycle.click();
  ui.time.value = TEST.get('hour');
  ui.time.dispatchEvent(new Event('input'));
}
for (const [key, id] of [['weather', 'weather'], ['season', 'season']]) {
  const el = TEST.has(key) && document.getElementById(id);
  if (el) (el.value = TEST.get(key)), el.dispatchEvent(new Event('change'));
}
if (TEST.has('hide')) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p' }));
// (For comparing: everything drawn, the land behind the hills too.)
if (TEST.has('noocclude')) chunks.occlusion = false;
if (TEST.has('norugged')) chunks.noRugged = true; // (rugged land far off no finer than the rest)
// (For testing it: the loading screen, as a world starts.)
if (TEST.has('loadscreen')) startLoading('Test world');

// --- Title screen, game modes, saved worlds (see StartMenu) ---------------------
// (Not for a test address, e.g. the screenshot tool's: that's straight into testing.)
function applyMode(mode) {
  game.mode = mode;
  // The debug panel is for testing; creative and survival play without it.
  if (ui.panel) ui.panel.hidden = mode !== 'testing';
  const vitals = document.querySelector('#hud .vitals');
  if (vitals) vitals.hidden = mode === 'creative';
  if (mode === 'creative' && !ui.fly.checked) ui.fly.click();
  if (mode === 'survival' && ui.fly.checked) ui.fly.click();
  if (mode === 'creative') game.survival.reset();
}
function whereYouAre() {
  return { x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw: controls.euler.y, pitch: controls.euler.x };
}
function saveWorld(world) {
  if (!world || world.mode === 'testing' || world.dead) return; // (a life that's over is never saved again)
  game.save();
  torches.save?.();
  rememberWorld({ ...world, camera: whereYouAre() });
}
let joinedHour = null;
// For testing online play: ?mp=host (open this world) or ?mp=<code> (join
// one), with &server=ws://… and &name=….
if (TEST.get('mp')) {
  const url = TEST.get('server') ?? 'ws://localhost:8787', name = TEST.get('name') ?? 'Tester';
  myName = name;
  const go = TEST.get('mp') === 'host'
    ? mp.host(url, name, { name: 'Test world', seed: WORLD.seed, mode: 'creative' }, dayNight.hour, WORLD.dayLengthMinutes)
    : mp.join(url, TEST.get('mp'), name).then((w) => (dayNight.hour = w.hour));
  go.catch((e) => console.error('online:', e.message));
}
if (!TESTING) {
  // Your settings (see settings.js): put into effect now, and as you change them.
  const useSettings = (s, live) => {
    controls.lookSensitivity = 0.0035 * s.sensitivity;
    camera.fov = s.fov;
    camera.updateProjectionMatrix();
    if ((s.shadows === 'off') === ui.shadows.checked) ui.shadows.click();
    // (Brightness, the sound's loudness, the light rays; and the difficulty's peace.)
    renderer.domElement.style.filter = (s.brightness ?? 1) === 1 ? '' : `brightness(${s.brightness})`;
    sound.volume = s.volume ?? 1;
    sound.setEnabled?.(sound.enabled ?? true);
    sound.setLevels({ effects: s.effectsVol ?? 1, animals: s.animalsVol ?? 1, weather: s.weatherVol ?? 1, ambience: s.ambienceVol ?? 1, menu: s.menuVol ?? 1 });
    frameCap.fps = s.fpsCap ?? 0;
    if ((s.rays ?? true) !== ui.rays.checked) ui.rays.click();
    if (peaceful && !!peaceful.checked !== !!DIFFICULTIES[s.difficulty]?.peaceful && (live || DIFFICULTIES[s.difficulty]?.peaceful)) peaceful.click();
    if (live && startMenu?.world) {
      // (In a world: the view and shadows' detail changed at once, the fog with them.)
      useQuality();
      scene.fog.near = openFog.near;
      scene.fog.far = openFog.far;
    }
  };
  useSettings(settings(), false);
  const menu = new StartMenu({
    onReady: (world) => getReady(world),
    onPlay: (world) => {
      // (The loading screen up first, then the world set up behind it: working
      // out where you start can take a moment, and the screen shouldn't freeze.)
      startLoading(world.name, true);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const t = performance.now();
        useQuality();
        game.mode = world.mode;
        setSeed(world.seed, world.mode === 'testing' ? null : world.id, !world.camera, true);
        performance.measure('world setup', { start: t });
        ui.seed.value = world.seed;
        // (Survival: onto your feet once where you start is found, not before: see loadingFrame.)
        if (spawnSearch) spawnSearch.after = () => applyMode(world.mode);
        else applyMode(world.mode);
        // (Back where you left off.)
        // (Joined online: the room's time of day.)
        if (world.guest && joinedHour !== null) (dayNight.hour = joinedHour), (joinedHour = null);
        const c = world.camera;
        if (c) {
          camera.position.set(c.x, c.y, c.z);
          camera.rotation.order = 'YXZ';
          camera.rotation.set(c.pitch ?? 0, c.yaw ?? 0, 0);
          controls.euler.set(c.pitch ?? 0, c.yaw ?? 0, 0, 'YXZ'); // (the controls look on from there)
        }
        controls.softLanding = true; // (however high you start, coming down to the ground doesn't hurt)
        loading.since = performance.now();
        loading.waiting = false;
      }));
    },
    onSave: (world) => saveWorld(world),
    onQuit: () => mp.leave(),
    // Online: open your new world to others (the room keeps its clock from
    // yours), or join someone's (their world's seed, their time of day).
    onHost: ({ url, name, world }) => ((myName = name || 'You'), mp.host(url, name, { name: world.name, seed: world.seed, mode: world.mode }, dayNight.hour, WORLD.dayLengthMinutes)),
    onJoin: ({ url, code, name }) =>
      ((myName = name || 'You'), mp.join(url, code, name)).then((w) => {
        joinedHour = w.hour;
        return { id: `online-${w.code}`, name: w.world.name, seed: w.world.seed, mode: w.world.mode, guest: true };
      }),
  });
  menu.onlineCode = () => (mp.connected ? mp.code : null);
  menu.onSettings = (s) => useSettings(s, true);
  // Survival is for keeps: when you die (but online), that life's world is
  // wiped at once, before the death screen shows (see Game.#die), and the
  // way out is back to the menu, where the seed waits for a new life.
  game.online = () => mp.connected;
  // (A ghost: the world gone grey and pale, and nothing solid to it.)
  game.onGhost = (on) => {
    canvas.style.filter = on ? 'grayscale(0.85) brightness(1.08) contrast(0.9)' : '';
    controls.noclip = on;
  };
  game.onDeath = ({ days, hardcore }) => {
    if (!hardcore || !menu.world) return;
    torches.clearWorld?.();
    endLife(menu.world, days);
    menu.world.dead = true;
  };
  game.onLeave = () => menu.leaveDead();
  // (Online, a new life starts where the world began.)
  game.onNewLife = () => placeCamera(true);
  startMenu = menu;
  window.addEventListener('beforeunload', () => saveWorld(menu.world));
  // (Every couple of minutes, quietly, too.)
  setInterval(() => menu.world && !menu.open && saveWorld(menu.world), 120000);
}

