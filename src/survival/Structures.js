import { goldStatueModel } from './goldStatue.js';
import { Box3, Matrix4, Ray, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { Puffs } from '../render/Puffs.js';
import { seasonUniforms, withering } from '../render/Seasons.js';
import { addWind, CROP_WIND } from '../render/wind.js';
import { Inventory } from './Inventory.js';
import {
  stallModel, hitchPostModel, troughModel, hayRackModel, anvilModel, bedModel, campfireModel, caughtModel, chestModel, cropModel, dryingRackModel, FENCE_LENGTH, fenceGateDoorModel, fenceGatePostsModel, fenceModel,
  furnaceModel, bellowsModel, GATE_DOOR_WIDTH, gateDoorModel, gateFrameModel, grindstoneModel, meatStripModel, plotModel, raftModel, ROOF_SIZE, roofModel,
  ropeLengthModel, ropePathModel, ropeStakeModel, stoneWallModel, stoneFenceModel, chimneyModel, CHIMNEY_TOP, slateRoofModel, woodFloorModel, stoneFloorModel, FLOOR_SIZE, FLOOR_TOP, cellarModel, fishTrapModel, smokingRackModel, stoneWindowModel, woodWindowModel, thatchRoofModel, slateRoofPieceModel, ROOF_RISE, snareModel, stakeModel, stretchedHideModel, tanningRackModel, WALL_LENGTH, wallModel,
  logWallModel, plankWallModel, cutStoneWallModel, logFloorModel, cutStoneFloorModel, logStairsModel, plankStairsModel, stoneStairsModel, cutStairsModel, STAIRS_LENGTH, STAIRS_WIDTH, STAIRS_RISE,
  logRoofModel, shingleRoofModel, tileRoofModel, bedrollModel, strawBedModel, fancyBedModel, openWallModel, houseDoorModel, HOUSE_DOOR_WIDTH, altarModel, muralModel, altarSocket, altarStoneModel, leanToModel, waterFilterModel, repairBenchModel, workbenchModel, bridgeModel, bridgeSag, BRIDGE_WIDTH, chairModel, tableModel, shelfModel, trophyRackModel, plantingModel, wildflowersModel, waterMillModel, millWheelModel, windmillModel, windmillSailsModel, barnWallModel, barnDoorModel, barnRoofModel, stoneRoadModel, zipLineModel, ditchModel, gatehouseModel, fireplaceModel, chimneyWallModel, roofGableModel, flatRoofModel, withLogLift, stepModel, lanternPostModel, flowerBedModel, dockModel, coopModel, beeBoxModel, signModel, canoeModel, sailboatModel, ladderModel, ladderLean, RAISED_MODELS, wallFootingModel,
  greenhouseFrameModel, greenhouseGlassModel, armourStandModel, weaponRackModel, rugModel, paintingModel, bannerModel, BANNER_DESIGNS, flagModel, gableModel, hatchFloorModel, hatchLidModel, HATCH } from './models.js';
import { BLUEPRINT_TYPES, RELICS, RELIC_COLOURS, TRANSPLANTS } from './items.js';
import { splitPieces } from './blueprintPieces.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const FLAMES = [new Color(1, 0.55, 0.12), new Color(1, 0.75, 0.25), new Color(1, 0.38, 0.08)];
const SMOKE = new Color(0.55, 0.53, 0.5);
const FUEL_START = 450; // seconds a new fire burns
const FUEL_LOG = 270; // and each log added
const FUEL_MAX = 1350;
// How long a crop takes to ripen (seconds, in a good season).
export const GROW = { wheat: 420, corn: 600, potato: 480, carrot: 360, pumpkin: 720 };
const UP = new Vector3(0, 1, 0), tq = new Quaternion(), yq = new Quaternion(), nv = new Vector3();
const R = ROOF_SIZE / 2 - 0.15;

// Each kind: its model, its footprint for collisions (a box half-length ×
// half-depth, or a circle, or nothing), how tall (for standing on top),
// whether it burns (`fire`), and how many things it can work on at once
// (`jobs`: meat cooking on a fire, ore smelting, strips drying on a rack).
// (`line`: a wall, a fence: they join end to end, `len` long; `door`: a gate;
// `posts`: a roof's, what's solid of it; `tilt`: laid on the slope of the ground.)
// The part of a model up to height `cut`: the faces wholly below it (a building part-way up).
// (`axis` 2: along its length instead, out from the near end: a bridge going across.)
function partOf(geometry, cut, axis = 1) {
  const pos = geometry.attributes.position.array, names = Object.keys(geometry.attributes), keep = [];
  for (let i = 0; i < pos.length / 3; i += 3) if (Math.max(pos[i * 3 + axis], pos[i * 3 + 3 + axis], pos[i * 3 + 6 + axis]) <= cut + 0.05) keep.push(i);
  const g = new BufferGeometry();
  for (const n of names) {
    const a = geometry.attributes[n], size = a.itemSize, out = new Float32Array(keep.length * 3 * size);
    keep.forEach((i, k) => out.set(a.array.subarray(i * size, (i + 3) * size), k * 3 * size));
    g.setAttribute(n, new BufferAttribute(out, size));
  }
  return g;
}

const KINDS = {
  campfire: { make: campfireModel, circle: 0, fire: 'open', jobs: 3, tilt: true, reach: 0.8 },
  furnace: { make: furnaceModel, circle: 0.72, tall: 1.4, fire: 'closed', jobs: 4 },
  wall: { make: wallModel, box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  gate: { make: gateFrameModel, box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH, door: true },
  fence: { make: fenceModel, box: [FENCE_LENGTH / 2, 0.12], tall: 1.2, line: 'fence', len: FENCE_LENGTH },
  fenceGate: { make: fenceGatePostsModel, box: [FENCE_LENGTH / 2, 0.12], tall: 1.2, line: 'fence', len: FENCE_LENGTH, door: true },
  // (Roofs: a sloped piece set up on top of the walls, square to the floor under it.)
  roof: { make: thatchRoofModel, roof: true, steep: 99, gableEnd: 'thatch' },
  slateRoof: { make: slateRoofPieceModel, roof: true, steep: 99, stone: true, gableEnd: 'slate' },
  woodWindow: { make: woodWindowModel, box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  stoneWindow: { make: stoneWindowModel, box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true },
  stoneWall: { make: stoneWallModel, box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true },
  stoneFence: { make: stoneFenceModel, box: [FENCE_LENGTH / 2, 0.28], tall: 1.05, line: 'fence', len: FENCE_LENGTH, stone: true },
  chimney: { make: chimneyModel, box: [0.6, 0.6], tall: CHIMNEY_TOP, stone: true },
  // (Floors: stood on, not walked into; things are built on them. They
  // join edge to edge into one floor: see plan.)
  woodFloor: { make: woodFloorModel, box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, steep: 1.6 },
  // (Raised floors: a treehouse's platform round a trunk and the decks laid on out from it;
  // a stilt house's floor on piles, over the ground or out in shallow water. Walls, doors,
  // windows and roofs go on them as on any floor: see #raisedPlan.)
  treePlatform: { make: () => RAISED_MODELS.treePlatform(4), box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, raised: 'tree', steep: 99 },
  treeDeck: { make: () => RAISED_MODELS.treeDeck(4), box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, raised: 'tree', steep: 99 },
  stiltFloor: { make: () => RAISED_MODELS.stiltFloor(2), box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, raised: 'stilt', steep: 99 },
  stoneFloor: { make: stoneFloorModel, box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, steep: 1.6, stone: true },
  // The building sets: log (with the palisade), plank, rough stone, cut stone.
  // (A log wall with a stone fireplace and chimney built into it: the fire in the room, the smoke out over the roof.)
  chimneyWall: { make: chimneyWallModel, box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH, fire: 'closed', jobs: 3 },
  logWall: { make: logWallModel, box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  plankWall: { make: plankWallModel, box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  cutStoneWall: { make: cutStoneWallModel, box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true },
  logFloor: { make: logFloorModel, box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, steep: 1.6 },
  cutStoneFloor: { make: cutStoneFloorModel, box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, steep: 1.6, stone: true },
  // (Stairs: walked up, from a floor to the top of the walls: see floorTop.)
  logStairs: { make: logStairsModel, box: [STAIRS_WIDTH / 2, STAIRS_LENGTH / 2], stairs: true, steep: 1.2 },
  plankStairs: { make: plankStairsModel, box: [STAIRS_WIDTH / 2, STAIRS_LENGTH / 2], stairs: true, steep: 1.2 },
  stoneStairs: { make: stoneStairsModel, box: [STAIRS_WIDTH / 2, STAIRS_LENGTH / 2], stairs: true, steep: 1.2, stone: true },
  cutStairs: { make: cutStairsModel, box: [STAIRS_WIDTH / 2, STAIRS_LENGTH / 2], stairs: true, steep: 1.2, stone: true },
  // (Windows and doors in each set: a door swings open in the middle, the wall either side stays.)
  logWindow: { make: () => openWallModel('log', 'window'), box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  logDoor: { make: () => openWallModel('log', 'door'), box: [WALL_LENGTH / 2, 0.28], tall: 3.3, line: 'wall', len: WALL_LENGTH, door: true, doorWidth: HOUSE_DOOR_WIDTH, doorStyle: 'log' },
  plankWindow: { make: () => openWallModel('plank', 'window'), box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  plankDoor: { make: () => openWallModel('plank', 'door'), box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH, door: true, doorWidth: HOUSE_DOOR_WIDTH, doorStyle: 'plank' },
  stoneDoor: { make: () => openWallModel('stone', 'door'), box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true, door: true, doorWidth: HOUSE_DOOR_WIDTH, doorStyle: 'stone' },
  cutWindow: { make: () => openWallModel('cut', 'window'), box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true },
  cutDoor: { make: () => openWallModel('cut', 'door'), box: [WALL_LENGTH / 2, 0.32], tall: 3.2, line: 'wall', len: WALL_LENGTH, stone: true, door: true, doorWidth: HOUSE_DOOR_WIDTH, doorStyle: 'cut' },
  logRoof: { make: logRoofModel, roof: true, steep: 99, gableEnd: 'log' },
  // (A step or two up to a floor standing a little high off the ground: set at its edge, as tall as it needs.)
  step: { make: () => stepModel(0.6), box: [0.65, 0.45], steps: true, steep: 1.6 },
  // (A flat roof, level on the wall tops: to walk about on, or to cap a room.)
  flatRoof: { make: flatRoofModel, roof: true, flat: true, steep: 99 },
  shingleRoof: { make: shingleRoofModel, roof: true, steep: 99, gableEnd: 'shingle' },
  // (The barn: board-and-batten walls, a board roof, painted with dye: see dye.)
  barnWall: { make: () => barnWallModel('natural', 'wall'), dyeWith: (d) => barnWallModel(d, 'wall'), box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  barnWindow: { make: () => barnWallModel('natural', 'window'), dyeWith: (d) => barnWallModel(d, 'window'), box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH },
  barnDoor: { make: () => barnWallModel('natural', 'door'), dyeWith: (d) => barnWallModel(d, 'door'), box: [WALL_LENGTH / 2, 0.22], tall: 3.3, line: 'wall', len: WALL_LENGTH, door: true, doorWidth: HOUSE_DOOR_WIDTH, doorStyle: 'barn' },
  barnRoof: { make: () => barnRoofModel('natural'), dyeWith: (d) => barnRoofModel(d), roof: true, steep: 99, gableEnd: 'barn' },
  tileRoof: { make: tileRoofModel, roof: true, steep: 99, stone: true, gableEnd: 'tile' },
  bedroll: { make: bedrollModel, box: [0.5, 1.0], tall: 0.2, bed: true, tilt: true },
  strawBed: { make: strawBedModel, box: [0.55, 1.0], tall: 0.3, bed: true, tilt: true },
  fancyBed: { make: fancyBedModel, box: [0.8, 1.15], tall: 0.8, bed: true },
  // (The Royal Keep's altar: not built, found. See Game.#offer.)
  keepAltar: { make: altarModel, box: [1.0, 0.7], tall: 1.1 },
  // (A mural on a ruin's wall, of a great beast and where it roams: not built, found. See Game.#readMural.)
  mural: { make: muralModel, box: [1.25, 0.08], tall: 2.2 }, // (flat on a ruin's wall: see RuinLayer's muralOn)
  anvil: { make: anvilModel, box: [0.5, 0.3], tall: 0.95 },
  grindstone: { make: grindstoneModel, box: [0.3, 0.45], tall: 1.2 },
  tanningRack: { make: tanningRackModel, box: [0.9, 0.2], jobs: 1 },
  // (A lean-to: a roof on poles, sheltering what's under it.)
  leanTo: { make: leanToModel, posts: [[-1.2, 0.9], [1.2, 0.9]], shelter: [1.5, 1.4] },
  // (Bridges: laid across a gorge or a river from where you stand; walked on, see floorTop. Each its own length: see build.)
  // (Laid from one end to the other, two clicks: see Game's spans.)
  stoneRoad: { make: () => stoneRoadModel(1, [0, 0]), span: true, circle: 0 },
  zipLine: { make: () => zipLineModel(10, -3), span: true, circle: 0.2 },
  ditch: { make: () => ditchModel(1, [0, 0]), span: true, circle: 0 },
  logBridge: { make: () => bridgeModel('log', 0.1, 0), bridge: 'log', circle: 0 },
  ropeBridge: { make: () => bridgeModel('rope', 0.1, 0), bridge: 'rope', circle: 0 },
  // (Furniture.)
  chair: { make: chairModel, box: [0.26, 0.26], tall: 0.5 },
  table: { make: tableModel, box: [0.7, 0.43], tall: 0.8 },
  shelf: { make: shelfModel, box: [0.65, 0.2], tall: 1.6 },
  trophyRack: { make: trophyRackModel, circle: 0.2, tall: 1.9 },
  goldStatue: { make: () => goldStatueModel('grizzly'), circle: 0.5, tall: 1.2 }, // (a great beast you brought down, cast in gold: see goldStatue)
  // (The big ones go up in stages: a site marked out, then each stage
  // built as you bring its materials: see addToSite.)
  waterMill: { make: waterMillModel, box: [0.5, 0.5], tall: 1.7, jobs: 4, mill: 'water', stages: [
    { name: 'the stone pier', needs: { rock: 8 }, upTo: 0.6 },
    { name: 'the trestle and axle', needs: { log: 3, rope: 1 }, upTo: 1 },
    { name: 'the wheel and millstones', needs: { log: 2, rope: 2, ironBar: 1 }, upTo: 1 },
  ] },
  windmill: { make: windmillModel, circle: 1.5, tall: 7, jobs: 4, mill: 'wind', stages: [
    { name: 'the stone footing', needs: { rock: 20 }, upTo: 0.3 },
    { name: 'the tower', needs: { log: 8, rock: 6 }, upTo: 0.82 },
    { name: 'the cap', needs: { log: 2, stick: 6 }, upTo: 1 },
    { name: 'the sails and millstones', needs: { deerSkin: 2, rope: 3, ironBar: 1 }, upTo: 1 },
  ] },
  gatehouse: { make: gatehouseModel, box: [WALL_LENGTH / 2, 0.28], tall: 6.5, line: 'wall', len: WALL_LENGTH, door: true, stages: [
    { name: 'the tower footings', needs: { rock: 12 }, upTo: 0.08 },
    { name: 'the towers', needs: { log: 12 }, upTo: 0.62 },
    { name: 'the walkway and parapet', needs: { log: 4, stick: 12 }, upTo: 0.82 },
    { name: 'the gates and roofs', needs: { log: 4, rope: 2, ironBar: 1 }, upTo: 1 },
  ] },
  fireplace: { make: fireplaceModel, box: [0.95, 0.6], tall: 4.7, fire: 'closed', jobs: 3, stages: [
    { name: 'the hearth', needs: { rock: 10 }, upTo: 0.08 },
    { name: 'the firebox and chimney', needs: { rock: 18 }, upTo: 1 },
    { name: 'the crane and grate', needs: { ironBar: 1, stick: 2 }, upTo: 1 },
  ] },
  lanternPost: { make: lanternPostModel, circle: 0.15, tall: 2.8, lamp: true, stages: [
    { name: 'the post', needs: { log: 1, stick: 2 }, upTo: 0.78 },
    { name: 'the lantern', needs: { ironBar: 1, candle: 1 }, upTo: 1 },
  ] },
  flowerBed: { make: flowerBedModel, circle: 0, steep: 0.6, stages: [
    { name: 'the stone border and earth', needs: { rock: 8 }, upTo: 0.35 },
    { name: 'the planting', needs: { berries: 2, vine: 2 }, upTo: 1 },
  ] },
  dock: { make: dockModel, box: [1.2, 0.5], tall: 1.2, dock: true, stages: [
    { name: 'the piles', needs: { log: 6 }, upTo: 0.8 },
    { name: 'the deck', needs: { log: 4, stick: 8 }, upTo: 0.92 },
    { name: 'the rail and mooring post', needs: { stick: 6, rope: 2 }, upTo: 1 },
  ] },
  orchardApple: { make: plantingModel, circle: 0.25, tall: 3, grows: 'appleTree' },
  orchardBerry: { make: plantingModel, circle: 0, grows: 'raspberryBush' },
  plantedOak: { make: plantingModel, circle: 0.3, tall: 6, grows: 'oak' },
  wildflowers: { make: wildflowersModel, circle: 0 }, // (dug from a meadow with the shovel: see Game #shovel)
  coop: { make: coopModel, box: [0.85, 0.7], tall: 1.6 },
  // (A stable's fittings: stall sides (they join like fences), a rail to tie a horse to, water and hay for them.)
  stall: { make: stallModel, box: [FENCE_LENGTH / 2, 0.1], tall: 1.6, line: 'fence', len: FENCE_LENGTH },
  hitchPost: { make: hitchPostModel, box: [0.95, 0.1], tall: 1.1 },
  trough: { make: troughModel, box: [0.9, 0.3], tall: 0.65 },
  hayRack: { make: hayRackModel, box: [0.8, 0.45], tall: 1.3 },
  beeBox: { make: beeBoxModel, box: [0.3, 0.25], tall: 1.15 },
  sign: { make: signModel, box: [0.45, 0.06], tall: 1.55 },
  repairBench: { make: repairBenchModel, box: [0.8, 0.3], tall: 0.95 },
  // (Workbenches, by their level: each unlocks better things to make at it. See Game.craft.)
  workbench: { make: () => workbenchModel(1), box: [0.85, 0.38], tall: 0.95 },
  carpenterBench: { make: () => workbenchModel(2), box: [0.85, 0.38], tall: 1.8 },
  masterBench: { make: () => workbenchModel(3), box: [0.85, 0.38], tall: 1.8 },
  waterFilter: { make: waterFilterModel, circle: 0.35, tall: 1.3, jobs: 2 },
  plot: { make: plotModel, circle: 0, tilt: true, reach: 1 },
  rope: { make: ropeStakeModel, circle: 0 },
  stake: { make: stakeModel, circle: 0.26, tall: 3.3 },
  chest: { make: chestModel, box: [0.52, 0.32], tall: 0.6 },
  bed: { make: bedModel, box: [0.62, 1.08], tall: 0.45, bed: true },
  dryingRack: { make: dryingRackModel, circle: 0, jobs: 4 },
  // (Stood over a campfire: what hangs in it smokes while the fire burns.)
  smokingRack: { make: smokingRackModel, jobs: 4, over: true },
  fishTrap: { make: fishTrapModel, circle: 0, water: true },
  cellar: { make: cellarModel, box: [1.3, 1.3], tall: 1.6 },
  snare: { make: snareModel, circle: 0 },
  raft: { make: raftModel, circle: 0, boat: true },
  canoe: { make: canoeModel, circle: 0, boat: true },
  // (A sailing boat, built afloat in stages; it has a hold to keep things in.)
  sailboat: { make: sailboatModel, box: [1.2, 3.6], tall: 7.2, boat: true, deep: 1, stages: [
    { name: 'the keel and ribs', needs: { log: 4, stick: 6 }, upTo: 0.06 },
    { name: 'the hull planking', needs: { log: 8 }, upTo: 0.14 },
    { name: 'the deck and the hold', needs: { log: 3, stick: 8, rope: 1 }, upTo: 0.17 },
    { name: 'the mast and sail', needs: { log: 1, rope: 4, deerSkin: 4 }, upTo: 1 },
  ] },
  ladder: { make: () => ladderModel(3), circle: 0 },
  // (A greenhouse: glass walls on a frame, its doorway in front; plots dug inside grow all year: see update.)
  greenhouse: { make: greenhouseFrameModel, posts: [[-1.95, -1.95], [1.95, -1.95], [-1.95, 1.95], [1.95, 1.95]], shelter: [2, 2], walls: [[0, 1.95, 2, 0.08], [-1.95, 0, 0.08, 2], [1.95, 0, 0.08, 2], [-1.3, -1.95, 0.65, 0.08], [1.3, -1.95, 0.65, 0.08]], tall: 3.2, over: true },
  // (Furniture that shows what's put on it: see #showShelf.)
  armourStand: { make: armourStandModel, box: [0.3, 0.3], tall: 1.9 },
  weaponRack: { make: weaponRackModel, box: [0.75, 0.2], tall: 1.5 },
  // (On the floor, walked over; on a wall, hung; over a wall's top, closing a roof's end.)
  rug: { make: () => rugModel(false), flat: true, over: true, steep: 0.6 },
  painting: { make: () => paintingModel(0), hung: true, over: true },
  // (A banner on its pole, to mark your ground: Q changes its design, paint colours it.)
  banner: { make: () => bannerModel(), dyeWith: true, box: [0.12, 0.12], tall: 3.4 },
  // (A flag: planted anywhere, its planter's name and colour on it. See showFlag.)
  flag: { make: () => flagModel(), box: [0.06, 0.06], tall: 2.3 },
  gable: { make: gableModel, gable: true, over: true },
  // (A floor with a trapdoor: Q opens it; open, you can go up and down through it.)
  hatchFloor: { make: hatchFloorModel, box: [FLOOR_SIZE / 2, FLOOR_SIZE / 2], floor: true, steep: 1.6, hatch: true },
};
// (Every wild tree and bush dug up with the shovel, planted: grows into its own kind. See items TRANSPLANTS.)
const BUSHES = new Set(['bush', 'dryBush', 'smallCactus', 'ocotillo', 'spinifex', 'pricklyPear', 'sumac', 'dogwood', 'brush', 'bareBrush', 'bamboo', 'treeFern', 'bloomCactus']);
for (const [id, kind] of Object.entries(TRANSPLANTS)) KINDS[id] = { make: plantingModel, circle: BUSHES.has(kind) ? 0 : 0.25, tall: BUSHES.has(kind) ? 0 : 4, grows: kind, growTime: BUSHES.has(kind) ? 1100 : 2200 };


// What of it can catch fire: the wooden buildings (walls, doors, windows, floors, stairs, roofs,
// fences) and the furniture; never stone, nor a fire's own hearth, nor what's still growing.
const FURNITURE_BURNS = new Set(['chair', 'table', 'shelf', 'chest', 'bed', 'bedroll', 'strawBed', 'fancyBed', 'workbench', 'carpenterBench', 'masterBench', 'repairBench', 'coop', 'beeBox', 'hayRack', 'sign', 'trophyRack', 'weaponRack', 'armourStand', 'hitchPost', 'trough', 'rug', 'painting', 'banner', 'flag', 'ladder', 'dryingRack', 'smokingRack', 'tanningRack', 'stake', 'leanTo', 'dock']);
const DRY = new Set(['roof', 'leanTo', 'strawBed', 'hayRack', 'bedroll']); // (thatch and straw: catch quickest, burn quickest)
export function burns(type) {
  const k = KINDS[type];
  if (!k || k.stone || k.fire || k.grows || k.boat || k.span || k.bridge) return false;
  return !!(k.line || k.roof || k.floor || k.stairs || k.gable || k.hatch || FURNITURE_BURNS.has(type));
}
// (How long, burning, before it falls in: s.)
const burnLife = (type) => (DRY.has(type) ? 40 : KINDS[type].line === 'fence' || FURNITURE_BURNS.has(type) ? 55 : 95);
// (How far it reaches out from its middle, along the ground: m.)
const extentOf = (type) => {
  const k = KINDS[type];
  return k.len ? k.len / 2 : k.roof || k.floor ? ROOF_SIZE / 2 : k.box ? Math.max(...k.box) : 0.6;
};
const charMaterials = new Map(); // ("material uuid:level" -> the same material, blackened that much)

/**
 * What you've built: campfires, furnaces, palisade walls and gates,
 * sharpened logs, chests, beds, drying racks, snares, rafts.
 *
 * Set down where you point (a see-through preview shows where first: green
 * where it can go, red where it can't); walls and gates snap end to end to
 * make a line of palisade. Solid to you and the animals (a gate only when
 * shut). Fires are lit with flint and steel and burn on their logs (add
 * more to keep one going), warming you when near; on a campfire meat cooks
 * (a minute), a waterskin boils and a pot of stew bubbles; in a furnace iron
 * ore smelts into bars; on a drying rack meat and fish dry into jerky. A
 * snare catches rabbits; a raft floats. Everything is saved with the world.
 */
const LOG_WALLS = new Set(['logWall', 'logWindow', 'logDoor', 'chimneyWall']);
// (Which of the two ways round a wall runs: one way or square across it.)
const crossWise = (rot) => {
  const m = (((rot % Math.PI) + Math.PI) % Math.PI) / (Math.PI / 2);
  return Math.floor(m + 1e-4) % 2 === 1;
};

export class Structures {
  /** @param modelOf (id) => geometry: how a thing (meat, a pot...) looks, for what's cooking */
  constructor(scene, modelOf) {
    this.scene = scene;
    this.modelOf = modelOf;
    this.material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    // (Roofs, and floors out under the sky: snow settling on their tops after a snowfall, here where it snows.)
    this.snowMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.snowHere = { value: 0 };
    this.snowMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uSnowfall = seasonUniforms.uSnowfall;
      shader.uniforms.uSnowDepth = seasonUniforms.uSnowDepth;
      shader.uniforms.uSnowHere = this.snowHere;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vSnowUp;\nvarying vec3 vSnowW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnowUp = normalize(mat3(modelMatrix) * objectNormal).y;\nvSnowW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uSnowfall;\nuniform float uSnowDepth;\nuniform float uSnowHere;\nvarying float vSnowUp;\nvarying vec3 vSnowW;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float n = fract(sin(dot(floor(vSnowW.xz * 2.0), vec2(12.9898, 78.233))) * 43758.5453);
            float amount = clamp(max(uSnowfall * 0.9, uSnowDepth * 1.4), 0.0, 1.0) * uSnowHere;
            float snow = smoothstep(0.45, 0.8, vSnowUp) * smoothstep(n * 0.5, n * 0.5 + 0.3, amount);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.91, 0.95), snow);
          }`,
        );
    };
    this.snowMaterial.customProgramCacheKey = () => 'structure-snow';
    this.models = {};
    this.list = [];
    this.group = new Group();
    this.group.name = 'structures';
    scene.add(this.group);
    this.ghostMaterial = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, emissive: 0x2a8a3a });
    this.ghost = null;
    this.ghostType = null;
    this.nextId = 1;
    this.onChange = null; // (called whenever something's built, lit or taken: to save)
    this.onDone = null; // (s, stack): something's finished cooking, smelting or drying
  }

  // A painted piece's model, in its dye.
  #dyed(type, dye) {
    const k = KINDS[type];
    if (k.dyeWith === true) return this.model(type);
    return k.dyeWith ? (this.models[`${type}:${dye}`] ??= k.dyeWith(dye)) : this.model(type);
  }

  #bannerGeo(d = {}) {
    const key = `banner:${d.dye ?? 'red'}:${d.mark ?? 'white'}:${d.design ?? 0}`;
    return (this.models[key] ??= bannerModel(d.dye ?? 'red', d.mark ?? 'white', d.design ?? 0));
  }

  #flagGeo(d = {}) {
    const c = d.colour ?? 0xd8442e;
    return (this.models[`flag:${c}`] ??= flagModel(c));
  }

  /**
   * A flag's words, on a little card floating over it: who planted it, and
   * when (and what they called the place, if anything). Seen from a way
   * off, never in the way.
   */
  showFlag(s) {
    const d = s.data ?? {}, key = `${d.owner}|${d.day}|${d.note ?? ''}`;
    if (s.flagKey === key) return;
    s.flagKey = key;
    if (s.flagLabel) (s.mesh.remove(s.flagLabel), s.flagLabel.material.map.dispose(), s.flagLabel.material.dispose());
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(16, 20, 18, 0.72)';
    g.beginPath();
    g.roundRect?.(4, 14, 504, 100, 18);
    g.fill();
    const hex = `#${(d.colour ?? 0xd8442e).toString(16).padStart(6, '0')}`;
    g.fillStyle = hex;
    g.fillRect(22, 34, 14, 60);
    g.fillStyle = '#fff6dc';
    g.font = 'bold 44px system-ui, sans-serif';
    g.textBaseline = 'middle';
    g.fillText(String(d.owner ?? 'Someone').slice(0, 18), 52, 52);
    g.fillStyle = '#d8cca8';
    g.font = '30px system-ui, sans-serif';
    g.fillText(`${d.place ? `${d.place} · ` : ''}day ${d.day ?? 1}`.slice(0, 34), 52, 92);
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const label = new Sprite(new SpriteMaterial({ map: tex, depthWrite: false, transparent: true, fog: true }));
    label.scale.set(1.6, 0.4, 1);
    label.position.set(0, 2.85, 0);
    label.renderOrder = 4;
    s.mesh.add(label);
    s.flagLabel = label;
  }

  /** A banner's next design; returns its name. */
  nextDesign(s) {
    s.data = { dye: 'red', mark: 'white', ...(s.data ?? {}), design: ((s.data?.design ?? 0) + 1) % BANNER_DESIGNS.length };
    if (s.body) s.body.geometry = this.#bannerGeo(s.data);
    this.onChange?.();
    return BANNER_DESIGNS[s.data.design];
  }

  /** Whether it can be painted (the barn's pieces). */
  canDye(s) {
    return !!KINDS[s.type]?.dyeWith;
  }

  /** Paints it with `dye` ('red', 'white', 'black', 'green', 'yellow', or 'natural' to scrub it back). */
  dye(s, dye) {
    if (!this.canDye(s)) return false;
    if (s.type === 'banner') {
      // (A banner: the field first, then the design on it, then the field again…)
      const d = s.data ?? {}, part = d.next === 'mark' ? 'mark' : 'dye';
      s.data = { ...d, [part]: dye, next: part === 'mark' ? 'dye' : 'mark' };
      if (s.body) s.body.geometry = this.#bannerGeo(s.data);
      this.onChange?.();
      return part;
    }
    s.data = { ...(s.data ?? {}), dye };
    if (s.body) s.body.geometry = this.#dyed(s.type, dye);
    if (s.door) s.door.geometry = this.doorModel(s.type, dye);
    this.onChange?.();
    return true;
  }

  /** Whether (x, z) is on a paved road (you walk faster on it). */
  onRoad(x, z) {
    for (const s of this.list) {
      if (s.type !== 'stoneRoad' || !this.isBuilt(s)) continue;
      const ox = x - s.x, oz = z - s.z;
      if (Math.abs(ox) > s.len + 2 || Math.abs(oz) > s.len + 2) continue;
      const u = ox * Math.cos(s.rot) - oz * Math.sin(s.rot), v = ox * Math.sin(s.rot) + oz * Math.cos(s.rot);
      if (Math.abs(u) < 1.3 && v > -0.3 && v < s.len + 0.3) return true;
    }
    return false;
  }

  /** How far (x, z) is from the nearest ditch running from water, in m (Infinity if none near). */
  ditchDistance(x, z) {
    let best = Infinity;
    for (const s of this.list) {
      if (s.type !== 'ditch' || !s.data?.fed || !this.isBuilt(s)) continue;
      const ox = x - s.x, oz = z - s.z;
      if (Math.abs(ox) > s.len + 5 || Math.abs(oz) > s.len + 5) continue;
      const u = ox * Math.cos(s.rot) - oz * Math.sin(s.rot), v = ox * Math.sin(s.rot) + oz * Math.cos(s.rot);
      const along = Math.min(s.len, Math.max(0, v));
      best = Math.min(best, Math.hypot(u, v - along));
    }
    return best;
  }

  /** A big build's stages (see KINDS), or null. */
  stagesOf(type) {
    return KINDS[type]?.stages ?? null;
  }

  // (A span's own stages, sized to its length, kept with it; else its kind's.)
  #stages(s) {
    return s.data?.stages ?? KINDS[s.type]?.stages ?? null;
  }

  /** Finished outright, nothing brought (testing and creative). */
  finish(s) {
    const st = this.#stages(s);
    if (!st || this.isBuilt(s)) return false;
    s.data.stage = st.length;
    s.data.got = {};
    this.#showSite(s);
    this.onChange?.();
    return true;
  }

  /** One stage on, nothing brought (creative): returns the stage just finished ({ name, index, of, built }), or null. */
  advance(s) {
    const st = this.#stages(s);
    if (!st || this.isBuilt(s)) return null;
    const k = s.data.stage ?? 0;
    s.data.stage = k + 1;
    s.data.got = {};
    this.#showSite(s);
    this.onChange?.();
    return { name: st[k].name, index: k + 1, of: st.length, built: this.isBuilt(s) };
  }

  /** Whether it's finished (anything without stages always is). */
  isBuilt(s) {
    if (s.data?.bpOf) return (s.data.bp ?? 0) >= s.data.bpOf;
    const st = this.#stages(s);
    return !st || (s.data?.stage ?? st.length) >= st.length;
  }

  /** The stage under way at a site, and what it still wants: { index, of, name, wants: { id: n } }, or null if it's built. */
  siteNeeds(s) {
    const st = this.#stages(s);
    if (!st || this.isBuilt(s)) return null;
    const k = s.data.stage, got = s.data.got ?? {}, wants = {};
    for (const [id, n] of Object.entries(st[k].needs)) if ((got[id] ?? 0) < n) wants[id] = n - (got[id] ?? 0);
    return { index: k, of: st.length, name: st[k].name, wants };
  }

  /**
   * Brings `n` of `id` to a site: as many as its stage still wants (the
   * count taken back); the stage done, on to the next, the building going
   * up. Returns { took, stageDone, built }.
   */
  addToSite(s, id, n) {
    const need = this.siteNeeds(s);
    if (!need || !need.wants[id]) return { took: 0 };
    const took = Math.min(n, need.wants[id]);
    s.data.got = { ...(s.data.got ?? {}), [id]: (s.data.got?.[id] ?? 0) + took };
    const left = this.siteNeeds(s);
    let stageDone = false;
    if (!Object.keys(left.wants).length) {
      s.data.stage++;
      s.data.got = {};
      stageDone = true;
      this.#showSite(s);
    }
    this.onChange?.();
    return { took, stageDone, built: this.isBuilt(s), name: need.name };
  }

  /** Whether this kind goes up as a blueprint, a piece at a time (walls, floors, roofs...). */
  isBlueprintType(type) {
    return BLUEPRINT_TYPES.has(type) && !!KINDS[type];
  }

  /** The blueprint under your crosshair (or null): its ghost shown, every other one's hidden. */
  hoverBlueprint(s, all = false) {
    const b = s && this.isBlueprint(s) ? s : null;
    // (A building piece in hand: every blueprint round about shown, to build on.)
    if (all !== !!this.allGhosts) {
      this.allGhosts = all;
      for (const o of this.list) if (o.bpGhost) o.bpGhost.visible = all || o === b;
    }
    if (b === this.hovered) return;
    if (this.hovered?.bpGhost) this.hovered.bpGhost.visible = all;
    this.hovered = b;
    if (b?.bpGhost) b.bpGhost.visible = true;
  }

  /** Whether it's a blueprint still going up. */
  isBlueprint(s) {
    return !!s.data?.bpOf && !this.isBuilt(s);
  }

  // Its pieces, in the order they go up (remembered per model).
  #bpPieces(s) {
    s.fullGeometry ??= s.body.geometry;
    this.bpCache ??= new WeakMap();
    let p = this.bpCache.get(s.fullGeometry);
    if (!p) this.bpCache.set(s.fullGeometry, (p = splitPieces(s.fullGeometry, 6)));
    return p;
  }

  /** Makes a just-placed piece a blueprint: nothing of it up yet. Returns how many pieces it takes. */
  startBlueprint(s) {
    const n = this.#bpPieces(s).length;
    s.data = { ...(s.data ?? {}), bp: 0, bpOf: n };
    this.#showBlueprint(s);
    this.onChange?.();
    return n;
  }

  /**
   * One more piece on a blueprint, carried from `from` (world: your hands)
   * and set in its place. Returns { n, of, built }, or null.
   */
  addPiece(s, from = null) {
    if (!this.isBlueprint(s)) return null;
    const pieces = this.#bpPieces(s), k = s.data.bp;
    s.data = { ...s.data, bp: k + 1 };
    // (Seen carried there: from your hands, up and over, settling into its place.)
    if (from && s.mesh) {
      const m = new Mesh(pieces[k], this.material);
      const bb = pieces[k].boundingBox, centre = new Vector3().addVectors(bb.min, bb.max).multiplyScalar(0.5);
      s.mesh.updateMatrixWorld(true);
      const start = s.mesh.worldToLocal(from.clone()).sub(centre);
      m.position.copy(start);
      m.castShadow = true;
      s.mesh.add(m);
      (this.flying ??= []).push({ s, m, start, t: 0, dur: 0.55 });
      this.#showBlueprint(s, 1); // (the rest as it was, this one still on its way)
    } else this.#showBlueprint(s);
    this.onChange?.();
    return { n: k + 1, of: s.data.bpOf, built: this.isBuilt(s) };
  }

  // The pieces in flight to their places.
  #flyPieces(dt) {
    if (!this.flying?.length) return;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt;
      const e = Math.min(1, f.t / f.dur), ease = 1 - (1 - e) * (1 - e);
      f.m.position.copy(f.start).multiplyScalar(1 - ease);
      f.m.position.y += Math.sin(Math.PI * e) * 0.7;
      f.m.rotation.set((1 - ease) * 0.35, 0, (1 - ease) * -0.5);
      if (e >= 1) {
        f.m.parent?.remove(f.m);
        this.flying.splice(i, 1);
        if (!this.flying.some((o) => o.s === f.s)) this.#showBlueprint(f.s);
      }
    }
  }

  // A blueprint as far as it's got: the pieces put up so far (all but the
  // last `held` of them, still on their way), and a faint ghost of the whole.
  #showBlueprint(s, held = 0) {
    if (!s.body || !s.data?.bpOf) return;
    const pieces = this.#bpPieces(s), full = s.fullGeometry;
    s.siteBits?.forEach((m) => m.parent?.remove(m));
    s.siteBits = [];
    const built = this.isBuilt(s) && !held;
    if (s.door) s.door.visible = built;
    if (s.lid) s.lid.visible = built;
    s.gables?.forEach((g) => (g.visible = built));
    if (built) {
      s.body.geometry = full;
      return;
    }
    const n = Math.max(0, Math.min(pieces.length, (s.data.bp ?? 0) - held));
    s.bpMade ??= new Map();
    let g = s.bpMade.get(n);
    if (!g) {
      g = n ? mergeGeometries(pieces.slice(0, n).map((p) => (p.index ? p.toNonIndexed() : p))) : new BufferGeometry();
      if (s.bpMade.size > 6) s.bpMade.clear();
      s.bpMade.set(n, g);
    }
    s.body.geometry = g;
    this.blueprintGhost ??= new MeshLambertMaterial({ color: 0x9cc8f0, transparent: true, opacity: 0.22, depthWrite: false, emissive: 0x2a4a6a });
    const ghost = new Mesh(full, this.blueprintGhost);
    ghost.renderOrder = 2;
    ghost.visible = this.hovered === s || !!this.allGhosts; // (only while you're looking at it, or holding a building piece: see hoverBlueprint)
    s.bpGhost = ghost;
    s.body.parent.add(ghost);
    s.siteBits.push(ghost);
  }

  // A site as far as it's got: what's built of it so far (the model up to
  // that stage's height, or a span as far out as it's got), the rest a faint outline.
  #showSite(s) {
    const st = this.#stages(s);
    if (!st || !s.body) return;
    const span = !!s.data?.stages;
    s.fullGeometry ??= span ? s.body.geometry : this.model(s.type, !!s.upper, s.rot);
    const built = this.isBuilt(s), full = s.fullGeometry;
    s.siteBits?.forEach((m) => m.parent?.remove(m));
    s.siteBits = [];
    if (s.rotor) s.rotor.visible = built;
    if (s.door) s.door.visible = built;
    if (built) {
      s.body.geometry = full;
      return;
    }
    const k = s.data.stage, f = k > 0 ? st[k - 1].upTo : 0;
    full.computeBoundingBox();
    const bb = full.boundingBox;
    if (span) s.body.geometry = partOf(full, bb.min.z + (bb.max.z - bb.min.z) * f, 2);
    else s.body.geometry = this.models[`${s.type}:part${k}`] ??= partOf(full, bb.min.y + (bb.max.y - bb.min.y) * f);
    this.siteGhost ??= new MeshLambertMaterial({ color: 0xd8e4ec, transparent: true, opacity: 0.16, depthWrite: false });
    const ghost = new Mesh(full, this.siteGhost);
    s.body.parent.add(ghost);
    s.siteBits.push(ghost);
  }

  /** What kind of thing `type` is (see KINDS). */
  kind(type) {
    return KINDS[type];
  }

  model(type, upper = false, rot = 0) {
    // (A log wall square across the others: its courses half a log higher, to lie notched over theirs at the corners.)
    const lift = LOG_WALLS.has(type) && crossWise(rot);
    const key = `${type}${upper ? ':upper' : ''}${lift ? ':lift' : ''}`;
    return this.models[key] ?? (this.models[key] = withLogLift(lift, () => KINDS[type].make(upper)));
  }

  // --- Building ------------------------------------------------------------------

  /**
   * Where `type` would go if set down at `point`, facing `yaw` (the way you
   * look): { x, y, z, rot, ok, why }. Walls and gates lie across your view
   * and snap onto the end of one nearby. `ground(x, z)` is the height;
   * `water(x, z)` the water's level there, or null. (A raft goes on water;
   * nothing else does.)
   */
  plan(type, point, yaw, ground, water, blocked = null) {
    let x = point.x, z = point.z;
    let rot = yaw;
    const kind = KINDS[type];
    if (kind.raised) return this.#raisedPlan(type, kind, point, yaw, ground, water);
    if (kind.hung || kind.gable) return this.#onWallPlan(type, kind, point, yaw);
    // (On a floor, things stand on its boards or flags, not the ground under it.)
    if (!kind.floor) {
      // (Not one laid up over where you're pointing: a floor upstairs isn't in the way of building under it.)
      const bare = ground, below = (point.y ?? Infinity) + 0.3;
      ground = (px, pz) => Math.max(bare(px, pz), this.floorTop(px, pz, below) ?? -Infinity);
    }
    let level = null, upper = null;
    if (kind.floor) {
      // (Pointed up at the top of the walls round a floor: one laid up there, a storey higher, on the walls.)
      for (const f of this.list) {
        if (!KINDS[f.type].floor || Math.hypot(f.x - x, f.z - z) > FLOOR_SIZE * 1.6) continue;
        const up = f.y + 3.2;
        if (Math.abs(point.y - (up + FLOOR_TOP)) < 1.2 && point.y > f.y + 2) upper = up;
      }
      // (Or up on the tops of the walls themselves, with no floor under them: a
      // second storey's floor laid across them, in the room they close, its
      // boards level with their tops.)
      if (upper === null && point.y !== undefined) {
        let wall = null, wd = FLOOR_SIZE * 1.6;
        for (const f of this.list) {
          if (KINDS[f.type].line !== 'wall') continue;
          const top = f.y + 3.2;
          if (Math.abs(point.y - top) > 1.2 || point.y < f.y + 2) continue;
          const d = Math.hypot(f.x - x, f.z - z);
          if (d < wd) (wd = d), (wall = f);
        }
        if (wall) {
          const L = FLOOR_SIZE, ux = Math.cos(wall.rot), uz = -Math.sin(wall.rot), vx = Math.sin(wall.rot), vz = Math.cos(wall.rot);
          const u = (x - wall.x) * ux + (z - wall.z) * uz, v = (x - wall.x) * vx + (z - wall.z) * vz;
          const gu = Math.round(u / L) * L, gv = (Math.floor(v / L) + 0.5) * L;
          x = wall.x + ux * gu + vx * gv;
          z = wall.z + uz * gu + vz * gv;
          rot = wall.rot;
          upper = wall.y + 3.2 - FLOOR_TOP;
        }
      }
    }
    let stairLevel = null;
    if (kind.stairs) {
      // (Square to the floor or the wall nearest, on their grid: set in
      // half metres, so a flight lies snug along a wall or squarely across
      // a room; at the walls' level, where there's no floor under it.)
      let near = null, bd = FLOOR_SIZE * 2.5;
      for (const f of this.list) {
        const k = KINDS[f.type];
        if (!k.floor && k.line !== 'wall') continue;
        const d = Math.hypot(f.x - x, f.z - z) + (k.floor ? 0 : 0.5);
        if (d < bd) (bd = d), (near = f);
      }
      const base = near ? near.rot : Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
      rot = base + Math.round((rot - base) / (Math.PI / 2)) * (Math.PI / 2);
      if (near) {
        const ux = Math.cos(base), uz = -Math.sin(base), vx = Math.sin(base), vz = Math.cos(base);
        const u = (x - near.x) * ux + (z - near.z) * uz, v = (x - near.x) * vx + (z - near.z) * vz;
        // (Its own half-sizes across and along the wall's frame; a wall's face half its thickness off its middle line.)
        const odd = Math.abs(Math.round((rot - base) / (Math.PI / 2))) % 2 === 1;
        const hu = odd ? STAIRS_LENGTH / 2 : STAIRS_WIDTH / 2, hv = odd ? STAIRS_WIDTH / 2 : STAIRS_LENGTH / 2;
        let gu, gv;
        if (KINDS[near.type].floor) (gu = Math.round(u / 0.5) * 0.5), (gv = Math.round(v / 0.5) * 0.5);
        else {
          // (Snug against the wall's face, on whichever side you're on; along it, in half metres.)
          const face = 0.3 + hv, sv = Math.sign(v) || 1;
          gv = sv * Math.max(face, Math.round((Math.abs(v) - face) / 0.5) * 0.5 + face);
          gu = Math.round(u / 0.5) * 0.5; // (in half metres along it: the middle of a room's side among them)
        }
        x = near.x + ux * gu + vx * gv;
        z = near.z + uz * gu + vz * gv;
        if (KINDS[near.type].line === 'wall') stairLevel = near.y;
      }
    }
    let stepTop = null;
    if (kind.steps) {
      // Up against the edge of the nearest floor, square to it, facing out
      // from it, its top level with the boards.
      let edge = null, bestE = 2.5;
      for (const f of this.list) {
        if (!KINDS[f.type].floor || Math.hypot(f.x - x, f.z - z) > FLOOR_SIZE * 1.5) continue;
        const fa = [Math.cos(f.rot), -Math.sin(f.rot)], fb = [Math.sin(f.rot), Math.cos(f.rot)];
        for (const [dir, sign] of [[fa, 1], [fa, -1], [fb, 1], [fb, -1]]) {
          const nx = dir[0] * sign, nz = dir[1] * sign;
          // (Along that edge, where you're pointing, kept on it.)
          const along = [-nz, nx], t = Math.max(-FLOOR_SIZE / 2 + 0.65, Math.min(FLOOR_SIZE / 2 - 0.65, (x - f.x) * along[0] + (z - f.z) * along[1]));
          const ex = f.x + nx * (FLOOR_SIZE / 2 + 0.45) + along[0] * t, ez = f.z + nz * (FLOOR_SIZE / 2 + 0.45) + along[1] * t;
          const d = Math.hypot(ex - x, ez - z);
          if (d < bestE) (bestE = d), (edge = { x: ex, z: ez, rot: Math.atan2(-nx, -nz), top: f.y + FLOOR_TOP });
        }
      }
      if (edge) (x = edge.x), (z = edge.z), (rot = edge.rot), (stepTop = edge.top);
    }
    if (type === 'plot') {
      // Plots side by side, square to the nearest, on its 2 m grid: a field.
      let near = null, bd = 4.5;
      for (const f of this.list) {
        if (f.type !== 'plot') continue;
        const d = Math.hypot(f.x - x, f.z - z);
        if (d < bd) (bd = d), (near = f);
      }
      if (near) {
        const base = near.rot ?? 0, ux = Math.cos(base), uz = -Math.sin(base), vx = Math.sin(base), vz = Math.cos(base);
        let gu = Math.round(((x - near.x) * ux + (z - near.z) * uz) / 2) * 2, gv = Math.round(((x - near.x) * vx + (z - near.z) * vz) / 2) * 2;
        if (gu === 0 && gv === 0) {
          // (Pointed at the plot itself: the next one along, on your side of it.)
          const du = (x - near.x) * ux + (z - near.z) * uz, dv = (x - near.x) * vx + (z - near.z) * vz;
          if (Math.abs(du) > Math.abs(dv)) gu = Math.sign(du || 1) * 2;
          else gv = Math.sign(dv || 1) * 2;
        }
        x = near.x + ux * gu + vx * gv;
        z = near.z + uz * gu + vz * gv;
        rot = base;
      }
    }
    if (kind.floor) {
      // Square to the nearest floor, and edge to edge with it: one floor,
      // laid out on its grid (and level with it, where the ground allows).
      let best = null, bestD = FLOOR_SIZE * 1.6;
      for (const s of this.list) {
        if (!KINDS[s.type].floor) continue;
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < bestD) (bestD = d), (best = s);
      }
      if (best) {
        const ax = Math.cos(best.rot), az = -Math.sin(best.rot), bx = Math.sin(best.rot), bz = Math.cos(best.rot);
        const fu = ((x - best.x) * ax + (z - best.z) * az) / FLOOR_SIZE, fv = ((x - best.x) * bx + (z - best.z) * bz) / FLOOR_SIZE;
        // (On out from it on its grid, edge to edge; and along that edge in half
        // steps too, wherever you're pointing: not the one place only.)
        let u = Math.round(fu), v = Math.round(fv);
        if (u && !v) v = Math.round(fv * 2) / 2;
        else if (v && !u) u = Math.round(fu * 2) / 2;
        if (u || v) {
          x = best.x + ax * u * FLOOR_SIZE + bx * v * FLOOR_SIZE;
          z = best.z + az * u * FLOOR_SIZE + bz * v * FLOOR_SIZE;
          rot = best.rot;
          // (At its level; or, pointed down at the ground well below it, down there on the ground.)
          const g = ground(x, z);
          level = point.y !== undefined && Number.isFinite(g) && best.y - g > 0.6 && point.y < (best.y + g) / 2 ? null : best.y;
        }
      } else rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
    }
    let lineLevel = null;
    if (kind.line) {
      // On the grid of the walls (or fences) already up near by: square to
      // them, end to end and corner to corner with them, at their level.
      // (The grid: the nearest one's own, its length a square; a wall
      // along it sits on the grid's lines, one across it at its ends.)
      const L = kind.len;
      let ref = null, refD = 12;
      for (const s of this.list) {
        const k = KINDS[s.type];
        if (k.line !== kind.line || (point.y !== undefined && Math.abs(s.y - point.y) > 2.5)) continue;
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < refD) (refD = d), (ref = s);
      }
      if (ref) {
        const turns = Math.round((rot - ref.rot) / (Math.PI / 2));
        rot = ref.rot + turns * (Math.PI / 2);
        const across = Math.abs(turns) % 2 === 1;
        const ux = Math.cos(ref.rot), uz = -Math.sin(ref.rot), vx = Math.sin(ref.rot), vz = Math.cos(ref.rot);
        const u = (x - ref.x) * ux + (z - ref.z) * uz, v = (x - ref.x) * vx + (z - ref.z) * vz;
        const half = across ? L / 2 : 0, halfV = across ? L / 2 : 0;
        const gu = Math.round((u - half) / L) * L + half, gv = Math.round((v - halfV) / L) * L + halfV;
        x = ref.x + ux * gu + vx * gv;
        z = ref.z + uz * gu + vz * gv;
        lineLevel = ref.y;
      } else if (kind.line === 'wall') {
        // (Or along the edge of a floor, end to end with its corners.)
        let edge = null, bestE = 2.6;
        for (const f of this.list) {
          if (!KINDS[f.type].floor || Math.hypot(f.x - x, f.z - z) > FLOOR_SIZE * 1.5) continue;
          const fa = [Math.cos(f.rot), -Math.sin(f.rot)], fb = [Math.sin(f.rot), Math.cos(f.rot)];
          for (const [dir, along, turn] of [[fa, 1, Math.PI / 2], [fa, -1, Math.PI / 2], [fb, 1, 0], [fb, -1, 0]]) {
            const ex = f.x + dir[0] * along * (FLOOR_SIZE / 2), ez = f.z + dir[1] * along * (FLOOR_SIZE / 2);
            const d = Math.hypot(ex - x, ez - z);
            if (d < bestE) (bestE = d), (edge = { x: ex, z: ez, rot: f.rot + turn });
          }
        }
        if (edge) (x = edge.x), (z = edge.z), (rot = edge.rot);
      }
    }
    // A roof piece: square over the floor under it, up at the top of the
    // walls, sloping up away from you.
    let roofY = null;
    if (kind.roof) {
      rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2);
      let near = null, bd = FLOOR_SIZE * 1.6;
      for (const f of this.list) {
        if (!KINDS[f.type].floor && !KINDS[f.type].roof) continue;
        // (Of the storeys there, the one whose wall tops you're pointing at.)
        const top = KINDS[f.type].roof ? f.y : f.y + FLOOR_TOP + 3.2;
        const d = Math.hypot(f.x - x, f.z - z) + Math.abs(top - (point.y ?? top)) * 0.5;
        if (d < bd) (bd = d), (near = f);
      }
      if (near) {
        const ax2 = Math.cos(near.rot), az2 = -Math.sin(near.rot), bx2 = Math.sin(near.rot), bz2 = Math.cos(near.rot);
        let u = Math.round(((x - near.x) * ax2 + (z - near.z) * az2) / FLOOR_SIZE) * FLOOR_SIZE, v = Math.round(((x - near.x) * bx2 + (z - near.z) * bz2) / FLOOR_SIZE) * FLOOR_SIZE;
        // (Pointed at a roof piece itself: the next place along from it, on the side you're pointing at, sloped or flat alike.)
        if (KINDS[near.type].roof && !u && !v) {
          const du = (x - near.x) * ax2 + (z - near.z) * az2, dv = (x - near.x) * bx2 + (z - near.z) * bz2;
          if (Math.abs(du) >= Math.abs(dv)) u = (Math.sign(du) || 1) * FLOOR_SIZE;
          else v = (Math.sign(dv) || 1) * FLOOR_SIZE;
        }
        x = near.x + ax2 * u + bx2 * v;
        z = near.z + az2 * u + bz2 * v;
        rot = near.rot + Math.round((rot - near.rot) / (Math.PI / 2)) * (Math.PI / 2);
        roofY = KINDS[near.type].roof ? near.y : near.y + FLOOR_TOP + 3.2;
      } else {
        // (No floor: over the walls themselves, square in the room they close, right down on their tops.)
        let wall = null, wd = FLOOR_SIZE * 2;
        for (const f of this.list) {
          if (KINDS[f.type].line !== 'wall') continue;
          const d = Math.hypot(f.x - x, f.z - z) + Math.abs(f.y + 3.2 - (point.y ?? f.y + 3.2)) * 0.5;
          if (d < wd) (wd = d), (wall = f);
        }
        if (wall) {
          const L = FLOOR_SIZE, ux = Math.cos(wall.rot), uz = -Math.sin(wall.rot), vx = Math.sin(wall.rot), vz = Math.cos(wall.rot);
          const u = (x - wall.x) * ux + (z - wall.z) * uz, v = (x - wall.x) * vx + (z - wall.z) * vz;
          const gu = Math.round(u / L) * L, gv = (Math.floor(v / L) + 0.5) * L;
          x = wall.x + ux * gu + vx * gv;
          z = wall.z + uz * gu + vz * gv;
          rot = wall.rot + Math.round((rot - wall.rot) / (Math.PI / 2)) * (Math.PI / 2);
          roofY = wall.y + 3.2;
        }
      }
    }
    // (Then down onto the walls actually round its edges, so it never hangs
    // over them: on the highest of that storey's, none poking up through it.)
    if (kind.roof && roofY !== null) {
      const ux = Math.cos(rot), uz = -Math.sin(rot), vx = Math.sin(rot), vz = Math.cos(rot), h = FLOOR_SIZE / 2;
      const tops = [];
      for (const w of this.list) {
        const k = KINDS[w.type];
        if (k.line !== 'wall' || Math.abs(w.x - x) > 4 || Math.abs(w.z - z) > 4) continue;
        const u = (w.x - x) * ux + (w.z - z) * uz, v = (w.x - x) * vx + (w.z - z) * vz;
        if ((Math.abs(Math.abs(u) - h) < 0.6 && Math.abs(v) < 0.8) || (Math.abs(Math.abs(v) - h) < 0.6 && Math.abs(u) < 0.8)) tops.push(w.y + 3.2);
      }
      if (tops.length) {
        const base = tops.reduce((a, t) => (Math.abs(t - roofY) < Math.abs(a - roofY) ? t : a));
        roofY = Math.max(...tops.filter((t) => t > base - 2.2 && t < base + 2.2));
      }
    }
    const half = kind.box ? kind.box : type === 'raft' ? [1.2, 1.3] : type === 'canoe' ? [0.4, 2.1] : [kind.circle || kind.reach || 0.5, kind.circle || kind.reach || 0.5];
    const ax = Math.cos(rot), az = -Math.sin(rot), bx = Math.sin(rot), bz = Math.cos(rot);
    let lo = Infinity, hi = -Infinity, wet = 0, wetLevel = -Infinity, deep = Infinity;
    const corners = [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0]];
    for (const [u, v] of corners) {
      const px = x + ax * u * half[0] + bx * v * half[1], pz = z + az * u * half[0] + bz * v * half[1];
      const h = ground(px, pz);
      if (!Number.isFinite(h)) continue;
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      const w = water(px, pz);
      if (w !== null && w > h + 0.05) {
        wet++;
        wetLevel = Math.max(wetLevel, w);
        deep = Math.min(deep, w - h);
      }
    }
    let y = kind.line || type === 'stake' || kind.posts ? lo - 0.05 : kind.tilt ? ground(x, z) + 0.01 : kind.floor ? hi : lo;
    // (A wall on the grid of the others: at their level, so its courses run on round the corner with theirs;
    // so long as that's not far up off the ground under it, nor sunk deep into it.)
    if (lineLevel !== null && lineLevel > lo - 1.6 && lineLevel < lo + 1.4) y = lineLevel;
    if (stairLevel !== null && stairLevel > lo - 0.8 && stairLevel < lo + 0.6) y = stairLevel;
    if (kind.roof) y = roofY ?? hi + 3.2;
    // (A floor laid on from another, at its level if the ground's not in the way.)
    // (Level with the one it's laid on from, always, unless the ground rises well up through its boards: a floor is one floor.)
    if (kind.floor && level !== null && level >= hi - 0.45 && level < lo + 1.6) y = level;
    if (upper !== null) y = upper;
    // (A wall along the edge of a floor: stood on the floor's boards, never sunk under them, whatever the ground.)
    let onFloor = false;
    if (kind.line === 'wall') {
      let fy = -Infinity;
      for (const f of this.list) {
        if (!KINDS[f.type].floor || Math.abs(f.x - x) > FLOOR_SIZE || Math.abs(f.z - z) > FLOOR_SIZE) continue;
        const fu = Math.abs((x - f.x) * Math.cos(f.rot) - (z - f.z) * Math.sin(f.rot)), fv = Math.abs((x - f.x) * Math.sin(f.rot) + (z - f.z) * Math.cos(f.rot));
        const edge = (Math.abs(fu - FLOOR_SIZE / 2) < 0.35 && fv < 0.35) || (Math.abs(fv - FLOOR_SIZE / 2) < 0.35 && fu < 0.35);
        const top = f.y + FLOOR_TOP;
        // (Of the storeys there, the one you're pointing at: its floor nearest under your aim.)
        if (edge && (!Number.isFinite(fy) || Math.abs(top - (point.y ?? top) + 1) < Math.abs(fy - (point.y ?? fy) + 1))) fy = top;
      }
      if (Number.isFinite(fy)) (y = fy), (onFloor = true);
    }
    // (A wall stacked on the wall already there: pointed low, under it (where
    // it stands up off the ground); pointed high, on top of it. Courses running on.)
    let stacked = false;
    if (kind.line === 'wall' && point.y !== undefined) {
      const col = this.list.filter((o) => KINDS[o.type].line === 'wall' && Math.hypot(o.x - x, o.z - z) < 0.4 && Math.abs(Math.sin(o.rot - rot)) < 0.1);
      if (col.length) {
        const STEP = 3.3, lowY = Math.min(...col.map((o) => o.y)), highY = Math.max(...col.map((o) => o.y));
        if (point.y < lowY + 0.9 && lowY > lo + 0.25 && !onFloor) (y = lowY - STEP), (stacked = true), (rot = col[0].rot);
        else if (point.y > highY + STEP - 0.9) (y = highY + STEP), (stacked = true), (rot = col[0].rot);
      }
    }
    // (Laid on the slope: its tilt, from the lie of the ground under it.)
    let tilt = null;
    if (kind.tilt) {
      const e = half[0];
      const gx = (ground(x + e, z) - ground(x - e, z)) / (2 * e), gz = (ground(x, z + e) - ground(x, z - e)) / (2 * e);
      if (Number.isFinite(gx) && Number.isFinite(gz)) {
        tilt = [-gx, -gz];
        // (Sat on the ground's bumps, never sunk into them: raised until
        // nothing of its footprint is under the ground.)
        let under = 0;
        for (const [u, v] of corners) {
          const dx = ax * u * half[0] + bx * v * half[1], dz = az * u * half[0] + bz * v * half[1];
          const h = ground(x + dx, z + dz);
          if (Number.isFinite(h)) under = Math.max(under, h - (y + gx * dx + gz * dz));
        }
        y += under;
      }
    }
    let ok = true, why = '';
    let stepRise;
    if (kind.steps) {
      // (From the ground at its foot up to the floor: a step or two, never a flight.)
      const foot = ground(x - Math.sin(rot) * 0.3, z - Math.cos(rot) * 0.3);
      y = Number.isFinite(foot) ? foot : y;
      stepRise = stepTop === null ? 0.6 : stepTop - y;
      if (stepTop === null) (ok = false), (why = 'Set it against the edge of a floor');
      else if (stepRise < 0.12) (ok = false), (why = 'No step needed here: the floor is level with the ground');
      else if (stepRise > 1.1) (ok = false), (why = 'Too high for a step: build stairs');
      stepRise = Math.min(1.1, Math.max(0.12, stepRise));
    }
    if (kind.boat) {
      if (wet < corners.length || deep < (kind.deep ?? 0.4)) (ok = false), (why = kind.deep ? 'It needs deeper water: a metre or more' : `A ${type} needs open water`);
      y = wetLevel - 0.12;
    } else if (kind.water) {
      // (Set in the shallows, half under: at the water's edge or out in it.)
      if (wet < 4 || deep < 0.2) (ok = false), (why = 'Set it in water');
      y = wetLevel - 0.4;
    } else if (wet) (ok = false), (why = "Can't build in the water");
    else if (kind.steps) {} // (worked out above)
    else if (upper === null && !stacked && !onFloor && hi - lo > (kind.line ? 1.4 : kind.steep ?? (kind.tilt ? 1.4 : 0.6))) (ok = false), (why = 'The ground is too steep here');
    // Nothing in the way: across its whole footprint (a wall along its
    // length; a roof just where its posts stand, as it goes over things),
    // no tree, bush, boulder, log or other thing built.
    if (ok && !kind.boat && !kind.water && !stacked) {
      const spots = [];
      if (kind.roof) spots.length = 0;
      else if (kind.posts) for (const [u, v] of kind.posts) spots.push([u, v, 0.2]);
      else if (kind.floor) { if (upper === null) spots.push([0, 0, 0.1]); }
      else if (kind.line) for (let u = -half[0] + 0.15; u <= half[0] - 0.15 + 1e-6; u += 0.4) spots.push([u, 0, half[1]]);
      else for (const fu of [-1, -0.5, 0, 0.5, 1]) for (const fv of [-1, -0.5, 0, 0.5, 1]) spots.push([fu * half[0] * 0.85, fv * half[1] * 0.85, 0.12]);
      for (const [u, v, r] of spots) {
        const px = x + ax * u + bx * v, pz = z + az * u + bz * v;
        const what = blocked?.(px, pz, r) ?? this.#builtAt(px, pz, r, type, x, z);
        if (what) {
          ok = false;
          why = what;
          break;
        }
      }
    }
    // (A door or a window set right where a plain wall stands (or the other
    // way about): it takes that wall's place, the wall back in your pack.)
    let replace = null;
    if (!ok && kind.line === 'wall') {
      const s = this.list.find((o) => KINDS[o.type].line === 'wall' && o.type !== type && Math.hypot(o.x - x, o.z - z) < 0.4 && Math.abs(Math.sin(o.rot - rot)) < 0.1);
      if (s && !this.list.some((o) => o !== s && KINDS[o.type].line === 'wall' && Math.hypot(o.x - x, o.z - z) < 0.4)) (replace = s), (ok = true), (why = ''), (y = s.y), (rot = s.rot);
    }
    return { type, x, y, z, rot, ok, why, tilt, upper: upper !== null, replace, stacked, ...(kind.steps ? { len: Math.round(stepRise * 20) / 20 } : {}) };
  }

  /**
   * A raised floor's place. A tree platform: round the trunk of the tree
   * you point at, a good height up it. A tree deck: edge to edge with a
   * tree platform or deck, at its height. A stilt floor: edge to edge with
   * another at its height, or on its own a metre and a half up over the
   * ground or out in water up to three metres deep. (`treeNear(x, z, r)`:
   * the nearest tree trunk, set by the game.) Gives `len`: how far down the
   * ground is under it, for its piles and braces.
   */
  #raisedPlan(type, kind, point, yaw, ground, water) {
    let x = point.x, z = point.z, rot = Math.round(yaw / (Math.PI / 2)) * (Math.PI / 2), y = null, ok = true, why = '';
    // (The nearest raised floor of its kind: snapped edge to edge with it, on its grid, at its height.)
    let best = null, bestD = FLOOR_SIZE * 1.6;
    for (const s of this.list) {
      if (KINDS[s.type].raised !== kind.raised) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bestD) (bestD = d), (best = s);
    }
    if (best && type !== 'treePlatform') {
      const ax = Math.cos(best.rot), az = -Math.sin(best.rot), bx = Math.sin(best.rot), bz = Math.cos(best.rot);
      let u = Math.round(((x - best.x) * ax + (z - best.z) * az) / FLOOR_SIZE), v = Math.round(((x - best.x) * bx + (z - best.z) * bz) / FLOOR_SIZE);
      if (!u && !v) Math.abs((x - best.x) * ax + (z - best.z) * az) > Math.abs((x - best.x) * bx + (z - best.z) * bz) ? (u = Math.sign((x - best.x) * ax + (z - best.z) * az) || 1) : (v = Math.sign((x - best.x) * bx + (z - best.z) * bz) || 1);
      x = best.x + ax * u * FLOOR_SIZE + bx * v * FLOOR_SIZE;
      z = best.z + az * u * FLOOR_SIZE + bz * v * FLOOR_SIZE;
      rot = best.rot;
      y = best.y;
    }
    if (type === 'treePlatform') {
      const tree = this.treeNear?.(point.x, point.z, 3.5);
      if (!tree) return { type, x, y: ground(x, z), z, rot, ok: false, why: 'Build it round the trunk of a tree: point at one', tilt: null };
      x = tree.x;
      z = tree.z;
      const g = ground(x, z);
      y = g + Math.max(3.2, Math.min(6.5, (tree.bottom - g) * 0.75));
    } else if (type === 'treeDeck' && y === null) return { type, x, y: ground(x, z), z, rot, ok: false, why: 'Lay it on from the edge of a tree platform', tilt: null };
    // (The ground under it, and the water over that.)
    let lo = Infinity, hi = -Infinity, top = -Infinity;
    for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const px = x + Math.cos(rot) * u * 1.85 + Math.sin(rot) * v * 1.85, pz = z - Math.sin(rot) * u * 1.85 + Math.cos(rot) * v * 1.85;
      const h = ground(px, pz);
      if (!Number.isFinite(h)) continue;
      const w = water(px, pz);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
      top = Math.max(top, h, w ?? -Infinity);
    }
    if (!Number.isFinite(lo)) return { type, x, y: 0, z, rot, ok: false, why: 'Point at the ground nearby', tilt: null };
    if (y === null) y = top + 1.6;
    if (type === 'stiltFloor' && top - lo > 3) (ok = false), (why = 'Too deep for stilts: three metres of water at most');
    else if (y < hi + 1.2) (ok = false), (why = 'Too close to the ground here');
    else if (y - lo > 14) (ok = false), (why = 'Too high above the ground');
    // (Not on top of another floor.)
    if (ok) for (const s of this.list) if (KINDS[s.type].floor && Math.hypot(s.x - x, s.z - z) < FLOOR_SIZE * 0.6 && Math.abs(s.y - y) < 2.5) (ok = false), (why = 'Something is in the way');
    return { type, x, y, z, rot, ok, why, tilt: null, upper: false, len: y - lo };
  }

  /**
   * A painting, hung on the face of the wall you point at (the side you're
   * on), at eye height, in the middle of the wall or a quarter along; a
   * gable end, set up on top of the wall you point at, rising to the end
   * you face (R turns it to rise the other way).
   */
  #onWallPlan(type, kind, point, yaw) {
    let wall = null, bd = 2.2;
    for (const s of this.list) {
      if (KINDS[s.type].line !== 'wall') continue;
      const d = Math.hypot(s.x - point.x, s.z - point.z) + (kind.gable ? Math.abs(s.y + 3.2 - (point.y ?? s.y + 3.2)) * 0.3 : 0);
      if (d < bd) (bd = d), (wall = s);
    }
    if (!wall) return { type, x: point.x, y: point.y ?? 0, z: point.z, rot: yaw, ok: false, why: kind.gable ? 'Point at the top of a wall' : 'Point at a wall to hang it on', tilt: null };
    const ux = Math.cos(wall.rot), uz = -Math.sin(wall.rot), vx = Math.sin(wall.rot), vz = Math.cos(wall.rot);
    const u = (point.x - wall.x) * ux + (point.z - wall.z) * uz, v = (point.x - wall.x) * vx + (point.z - wall.z) * vz;
    if (kind.gable) {
      // (Rising toward the end you're facing.)
      const up = Math.cos(yaw - wall.rot) > 0 ? 0 : Math.PI;
      const taken = this.list.some((o) => o.type === 'gable' && Math.hypot(o.x - wall.x, o.z - wall.z) < 0.3 && Math.abs(o.y - (wall.y + 3.2)) < 0.3);
      return { type, x: wall.x, y: wall.y + 3.2, z: wall.z, rot: wall.rot + up, ok: !taken, why: taken ? 'There is one there already' : '', tilt: null };
    }
    const side = Math.sign(v) || 1, gu = Math.max(-1, Math.min(1, Math.round(u))), off = 0.3;
    const x = wall.x + ux * gu + vx * side * off, z = wall.z + uz * gu + vz * side * off;
    const taken = this.list.some((o) => o.type === 'painting' && Math.hypot(o.x - x, o.z - z) < 0.6);
    return { type, x, y: wall.y + 1.4, z, rot: wall.rot + (side > 0 ? 0 : Math.PI), ok: !taken, why: taken ? 'There is one there already' : '', tilt: null, variant: Math.floor(Math.random() * 4) };
  }

  // Whether something already built stands at (px, pz) (within `r`), in the
  // way of `type` going up at (x, z): why not, or null. (Lengths of the same
  // wall or fence may meet end to end; a roof goes over things.)
  #builtAt(px, pz, r, type, x, z) {
    const kind = KINDS[type];
    for (const s of this.list) {
      const k = KINDS[s.type];
      if (s.type === 'rope' || k.posts || kind.posts || k.over || kind.over || k.roof || kind.roof) continue;
      // (Plots lie edge to edge in a field: only one right on top of another's in its way.)
      if (type === 'plot' && s.type === 'plot') {
        if (Math.hypot(s.x - x, s.z - z) < 1.5) return 'There is a plot there already';
        continue;
      }
      // (A floor's under things, not in their way; and floors meet edge to edge.)
      if (k.floor && !kind.floor) continue;
      if (kind.floor && !k.floor) continue;
      if (kind.line && k.line === kind.line) {
        if (Math.hypot(s.x - x, s.z - z) < k.len * 0.5) return 'Something is in the way';
        continue;
      }
      const half = k.box ? k.box : [k.circle || k.reach || 0.5, k.circle || k.reach || 0.5];
      const ax = Math.cos(s.rot), az = -Math.sin(s.rot), bx = Math.sin(s.rot), bz = Math.cos(s.rot);
      const u = (px - s.x) * ax + (pz - s.z) * az, v = (px - s.x) * bx + (pz - s.z) * bz;
      if (Math.abs(u) < half[0] + r && Math.abs(v) < half[1] + r) return 'Something is in the way';
    }
    return null;
  }

  /** Shows the see-through preview of `plan` (or hides it: null). */
  preview(plan) {
    if (!plan) {
      if (this.ghost) this.ghost.visible = false;
      return;
    }
    const raised = KINDS[plan.type].raised;
    const lifted = LOG_WALLS.has(plan.type) && crossWise(plan.rot);
    if (this.ghostType !== plan.type || this.ghostUpper !== !!plan.upper || this.ghostLift !== lifted || ((raised || KINDS[plan.type].steps) && Math.abs((plan.len ?? 0) - (this.ghostLen ?? 0)) > 0.05)) {
      this.ghostUpper = !!plan.upper;
      this.ghostLift = lifted;
      this.ghostLen = plan.len ?? 0;
      if (this.ghost) this.scene.remove(this.ghost);
      this.ghost = new Group();
      this.ghost.add(new Mesh(raised ? RAISED_MODELS[plan.type](plan.len ?? 3) : KINDS[plan.type].steps ? stepModel(plan.len ?? 0.6) : this.model(plan.type, !!plan.upper, plan.rot), this.ghostMaterial));
      if (KINDS[plan.type].door) {
        const door = new Mesh(this.doorModel(plan.type), this.ghostMaterial);
        door.position.x = -this.#doorWidth(plan.type) / 2;
        this.ghost.add(door);
      }
      for (const m of this.ghost.children) m.renderOrder = 4;
      this.scene.add(this.ghost);
      this.ghostType = plan.type;
    }
    this.ghost.visible = true;
    this.ghost.position.set(plan.x, plan.y, plan.z);
    this.#orient(this.ghost, plan.rot, plan.tilt);
    this.ghostMaterial.emissive.setHex(plan.ok ? 0x2a8a3a : 0xa02a2a);
  }

  doorModel(type = 'gate', dye = null) {
    if (KINDS[type]?.doorStyle === 'barn') return this.models[`barnDoor:${dye ?? 'natural'}`] ??= barnDoorModel(dye ?? 'natural');
    const key = `${type}Door`;
    const style = KINDS[type]?.doorStyle;
    return this.models[key] ?? (this.models[key] = style ? houseDoorModel(style) : type === 'fenceGate' ? fenceGateDoorModel() : gateDoorModel());
  }

  #doorWidth(type) {
    return KINDS[type]?.doorWidth ?? (type === 'fenceGate' ? FENCE_LENGTH - 0.3 : GATE_DOOR_WIDTH);
  }

  // Turned to face `rot`, and laid on the slope (`tilt`: the ground's slope, [-dy/dx, -dy/dz]).
  #orient(obj, rot, tilt) {
    yq.setFromAxisAngle(UP, rot);
    if (tilt) {
      nv.set(tilt[0], 1, tilt[1]).normalize();
      obj.quaternion.copy(tq.setFromUnitVectors(UP, nv)).multiply(yq);
    } else obj.quaternion.copy(yq);
  }

  /** Builds it. Returns the new structure. */
  build(plan, extra = {}) {
    const s = { id: this.nextId++, type: plan.type, x: plan.x, y: plan.y, z: plan.z, rot: plan.rot, tilt: plan.tilt ?? null, upper: !!plan.upper, stacked: !!plan.stacked || undefined, lit: false, fuel: 0, jobs: [], ...(plan.len !== undefined ? { len: plan.len } : {}), ...extra };
    s.jobs = (s.jobs ?? []).map((j) => ({ ...j }));
    if (s.type === 'banner') s.data = { dye: 'red', mark: 'white', design: 0, ...(s.data ?? {}) };
    if (s.type === 'painting') s.data = { ...(s.data ?? {}), variant: s.data?.variant ?? plan.variant ?? Math.floor(Math.random() * 4) };
    if (s.type === 'chest' || s.type === 'cellar' || s.type === 'shelf' || s.type === 'sailboat' || s.type === 'armourStand' || s.type === 'weaponRack') {
      const inv = new Inventory(s.type === 'cellar' ? 24 : s.type === 'shelf' ? 6 : s.type === 'sailboat' ? 16 : s.type === 'armourStand' || s.type === 'weaponRack' ? 4 : 10);
      if (extra.contents) extra.contents.forEach((st, i) => (inv.slots[i] = st));
      s.contents = inv;
    }
    const mesh = new Group();
    // (A bridge: its own length and rise, from here to the far side.)
    const bk = KINDS[s.type].bridge;
    const ys = s.data?.ys ?? [0, 0];
    const spanModel = s.type === 'stoneRoad' ? stoneRoadModel(s.len ?? 1, ys) : s.type === 'zipLine' ? zipLineModel(s.len ?? 10, s.rise ?? -3) : s.type === 'ditch' ? ditchModel(s.len ?? 1, ys) : null;
    const body = new Mesh(s.type === 'goldStatue' ? (this.models[`goldStatue:${s.data?.kind}`] ??= goldStatueModel(s.data?.kind)) : spanModel ? spanModel : bk ? bridgeModel(bk, s.len ?? 6, s.rise ?? 0) : s.type === 'ladder' ? ladderModel(s.len ?? 3) : KINDS[s.type].steps ? (this.models[`step:${(s.len ?? 0.6).toFixed(2)}`] ??= stepModel(s.len ?? 0.6)) : KINDS[s.type].raised ? RAISED_MODELS[s.type](s.len ?? 3) : s.type === 'painting' ? (this.models[`painting${s.data.variant}`] ??= paintingModel(s.data.variant)) : s.type === 'banner' ? this.#bannerGeo(s.data) : s.type === 'flag' ? this.#flagGeo(s.data) : s.data?.dye ? this.#dyed(s.type, s.data.dye) : this.model(s.type, !!s.upper, s.rot), this.material);
    body.castShadow = true;
    body.receiveShadow = true;
    mesh.add(body);
    s.body = body;
    // (A sloped roof's gable ends: shown only where no roof runs on from it. See #roofGables.)
    if (KINDS[s.type].gableEnd) {
      const geo = (this.models[`gableEnd:${KINDS[s.type].gableEnd}`] ??= roofGableModel(KINDS[s.type].gableEnd));
      s.gables = [-1, 1].map((side) => {
        const m = new Mesh(geo, this.material);
        m.position.x = side * (FLOOR_SIZE / 2 - 0.06);
        mesh.add(m);
        return m;
      });
    }
    if (s.type === 'furnace' && s.data?.bellows) this.fitBellows(s, mesh);
    if (KINDS[s.type].line === 'wall') mesh.add((s.footing = new Mesh(this.models.wallFooting ??= wallFootingModel(), this.material))); // (its footing: see wallFootingModel)
    if (s.type === 'greenhouse') {
      // (Its glass: pale, seen through.)
      this.glassMaterial ??= new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false, side: 2 });
      const glass = new Mesh(this.models.greenhouseGlass ??= greenhouseGlassModel(), this.glassMaterial);
      glass.renderOrder = 3;
      mesh.add(glass);
    }
    if (KINDS[s.type].hatch) {
      // (The trapdoor's lid, hinged at the opening's near edge.)
      s.lid = new Mesh(this.models.hatchLid ??= hatchLidModel(), this.material);
      s.lid.position.set(HATCH.u, FLOOR_TOP - 0.04, HATCH.v - HATCH.hv);
      s.lid.rotation.x = s.open ? -Math.PI * 0.55 : 0;
      mesh.add(s.lid);
    }
    if (KINDS[s.type].door) {
      // (The door swings on its hinge at the left post.)
      s.door = new Mesh(this.doorModel(s.type, s.data?.dye), this.material);
      s.door.castShadow = true;
      s.door.position.x = -this.#doorWidth(s.type) / 2;
      s.door.rotation.y = s.open ? -Math.PI / 2 : 0;
      mesh.add(s.door);
    }
    if (s.type === 'rope') {
      // (Hanging from its stake, over the edge and down the cliff.)
      s.len = s.len ?? 5;
      let rope;
      if (s.path?.length > 1) rope = new Mesh(ropePathModel(s.path), this.material);
      else {
        rope = new Mesh(this.models.ropeLength ?? (this.models.ropeLength = ropeLengthModel()), this.material);
        rope.position.set(0, 0.28, 0.35);
        rope.scale.set(1, s.len + 0.3, 1);
      }
      rope.castShadow = true;
      mesh.add(rope);
    }
    if (s.type === 'keepAltar') {
      // Its sockets: a stone in each, shown once that trophy is set (see showOffered).
      s.offered ??= [];
      s.stones = RELIC_COLOURS.map((c, k) => {
        const m = new Mesh(this.models.altarStone ??= altarStoneModel(), new MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: 0.6 }));
        const [x, z] = altarSocket(k);
        m.position.set(x, 0, z);
        mesh.add(m);
        return m;
      });
      this.showOffered(s);
    }
    if (s.type === 'trophyRack') {
      // (A great beast's trophy hung on its board: see showTrophy.)
      s.trophyMesh = new Mesh(undefined, this.material);
      s.trophyMesh.position.set(0, 1.25, 0.2);
      s.trophyMesh.rotation.x = -Math.PI / 2 + 0.25;
      s.trophyMesh.scale.setScalar(1.5);
      s.trophyMesh.visible = false;
      mesh.add(s.trophyMesh);
      this.showTrophy(s);
    }
    if (KINDS[s.type].grows) {
      // (A tree or bush growing there: see showPlant, and Game's plantModel.)
      s.growth ??= 0;
      s.plant = new Group();
      mesh.add(s.plant);
      this.showPlant(s);
    }
    if (s.type === 'plot') {
      s.cropMesh = new Mesh(undefined, (this.cropMaterial ??= addWind(withering(new MeshLambertMaterial({ vertexColors: true, flatShading: true })), CROP_WIND)));
      s.cropMesh.castShadow = true;
      mesh.add(s.cropMesh);
      this.#showCrop(s);
    }
    if (s.type === 'fishTrap') {
      s.catchMesh = new Mesh(this.modelOf('rawFish'), this.material);
      s.catchMesh.position.set(0, 0.3, -0.1);
      s.catchMesh.rotation.y = Math.PI / 2;
      s.catchMesh.visible = (s.caught || 0) > 0;
      mesh.add(s.catchMesh);
    }
    if (s.type === 'snare') {
      s.catchMesh = new Mesh(caughtModel(), this.material);
      s.catchMesh.visible = !!s.caught;
      mesh.add(s.catchMesh);
    }
    if (KINDS[s.type].mill) {
      // (Its wheel, or its sails: turning as the water runs, as the wind blows.)
      const water = KINDS[s.type].mill === 'water';
      s.rotor = new Mesh(this.models[s.type + 'Rotor'] ??= water ? millWheelModel() : windmillSailsModel(), this.material);
      s.rotor.position.set(water ? 2.05 : 0, water ? 1.3 : 5.9, water ? 0 : 1.65);
      s.rotor.castShadow = true;
      mesh.add(s.rotor);
    }
    s.jobGroup = new Group();
    mesh.add(s.jobGroup);
    if (this.#stages(s)) this.#showSite(s);
    if (s.data?.bpOf) this.#showBlueprint(s);
    mesh.position.set(s.x, s.y, s.z);
    this.#orient(mesh, s.rot, s.tilt);
    mesh.userData.structure = s;
    this.group.add(mesh);
    s.mesh = mesh;
    if (s.type === 'sign') this.showSign(s);
    if (s.type === 'flag') this.showFlag(s);
    this.list.push(s);
    if (KINDS[s.type].fire && s.lit) this.#kindle(s);
    this.#showJobs(s);
    this.#footings(s);
    this.onChange?.();
    return s;
  }

  /** Takes a structure down (it goes back in your pack as the item it was). */
  // (A run of roof pieces side by side, sloping the same way at the same
  // height, is one roof: no gable ends in between them, only at its ends.)
  #roofGables(s) {
    if (!KINDS[s.type]?.roof) return;
    for (const r of this.list) {
      if (!r.gables || Math.abs(r.x - s.x) > 9 || Math.abs(r.z - s.z) > 9) continue;
      const ux = Math.cos(r.rot), uz = -Math.sin(r.rot);
      r.gables.forEach((g, i) => {
        const side = i ? 1 : -1, nx = r.x + ux * side * FLOOR_SIZE, nz = r.z + uz * side * FLOOR_SIZE;
        g.visible = !this.list.some((o) => o !== r && KINDS[o.type].roof && !KINDS[o.type].flat && Math.hypot(o.x - nx, o.z - nz) < 0.6 && Math.abs(o.y - r.y) < 0.3 && Math.abs(Math.sin((o.rot - r.rot) / 2)) < 0.1);
      });
    }
  }

  // (Snow on a roof, and on a floor with no roof over it.)
  #snowCover(s) {
    const k = KINDS[s.type];
    if (!k?.roof && !k?.floor) return;
    for (const f of this.list) {
      const kf = KINDS[f.type];
      if (!f.body || (!kf.roof && !kf.floor) || Math.abs(f.x - s.x) > 9 || Math.abs(f.z - s.z) > 9) continue;
      const open = kf.roof || !this.list.some((r) => KINDS[r.type].roof && r.y > f.y + 1 && Math.abs(r.x - f.x) < 2.2 && Math.abs(r.z - f.z) < 2.2) && !this.list.some((u) => u !== f && KINDS[u.type].floor && u.y > f.y + 1 && Math.abs(u.x - f.x) < 2.2 && Math.abs(u.z - f.z) < 2.2);
      f.body.material = open ? this.snowMaterial : this.material;
    }
  }

  // (A wall stacked on another stands on it, not on a footing: only the bottom one of a column has its stones.)
  #footings(s) {
    this.#snowCover(s);
    this.#roofGables(s);
    if (!KINDS[s.type]?.line) return;
    for (const w of this.list) {
      if (!w.footing || Math.hypot(w.x - s.x, w.z - s.z) > 0.4) continue;
      w.footing.visible = !this.list.some((o) => o !== w && KINDS[o.type].line === 'wall' && Math.hypot(o.x - w.x, o.z - w.z) < 0.4 && o.y < w.y - 1 && o.y > w.y - 3.6);
    }
  }

  remove(s) {
    this.#douse(s);
    this.#unblaze(s);
    this.group.remove(s.mesh);
    this.list.splice(this.list.indexOf(s), 1);
    this.#footings(s);
    this.onChange?.();
  }

  /** Whether it's a door, gate or hatch (something that opens). */
  isDoorLike(s) {
    return !!(KINDS[s.type]?.door || KINDS[s.type]?.hatch);
  }

  /** Opens or shuts a gate. */
  toggle(s) {
    if (!KINDS[s.type].door && !KINDS[s.type].hatch) return;
    s.open = !s.open;
    this.onChange?.();
  }

  // --- Fires, and what's worked on at them ---------------------------------------

  /** Lights a campfire or furnace (with flint and steel). Returns false if it has nothing to burn. */
  /** Puts a fire out (a bucket of water thrown on it): its fuel kept, to light again once it's dried. */
  quench(s) {
    if (!s.lit) return false;
    s.lit = false;
    this.#douse(s);
    this.onChange?.();
    return true;
  }

  light(s) {
    if (!KINDS[s.type].fire || s.lit || !this.isBuilt(s)) return false;
    if (s.fuel <= 0) s.fuel = s.burnt ? 0 : FUEL_START;
    if (s.fuel <= 0) return false;
    s.lit = true;
    s.litTime = 0;
    this.#kindle(s);
    this.onChange?.();
    return true;
  }

  /** Adds a log to a fire: it burns on longer (and can be lit again once burnt out). */
  feed(s) {
    if (!KINDS[s.type].fire || s.fuel >= FUEL_MAX - 30) return false;
    s.fuel = Math.min(FUEL_MAX, s.fuel + FUEL_LOG);
    s.burnt = false;
    this.onChange?.();
    return true;
  }

  /**
   * Sets something to work at `s`: `stack` (one thing: meat, a waterskin, a
   * pot, ore) becomes `out` (a stack) after `seconds` (of burning, for a
   * fire). Returns false if there's no room.
   */
  work(s, stack, out, seconds) {
    const room = KINDS[s.type].jobs ?? 0;
    if (s.jobs.length >= room) return false;
    s.jobs.push({ stack, out, left: seconds, total: seconds, done: false });
    this.#showJobs(s);
    this.onChange?.();
    return true;
  }

  /** Takes everything that's finished at `s` (its stacks), leaving the rest working. */
  takeDone(s) {
    const done = s.jobs.filter((j) => j.done).map((j) => j.out);
    s.jobs = s.jobs.filter((j) => !j.done);
    if (done.length) {
      this.#showJobs(s);
      this.onChange?.();
    }
    return done;
  }

  /** Takes everything at `s`, done or not (as it is). */
  takeAll(s) {
    const all = s.jobs.map((j) => (j.done ? j.out : j.stack));
    s.jobs = [];
    this.#showJobs(s);
    this.onChange?.();
    return all;
  }

  // What's being worked on, drawn: meat over the fire, strips on the rack.
  #showJobs(s) {
    const g = s.jobGroup;
    if (!g) return;
    g.clear();
    s.jobs.forEach((j, k) => {
      const id = j.done ? j.out.id : j.stack.id;
      let mesh;
      if (s.type === 'dryingRack') {
        mesh = new Mesh(meatStripModel(j.done), this.material);
        mesh.position.set(-0.5 + k * 0.33, 1.18, 0);
      } else if (s.type === 'smokingRack') {
        mesh = new Mesh(meatStripModel(j.done), this.material);
        mesh.position.set(-0.55 + (k >> 1) * 0.5 + (k % 2) * 0.2, 1.75, (k % 2 ? -1 : 1) * 0.18);
      } else if (s.type === 'tanningRack') {
        mesh = new Mesh(this.models[`hide${j.done}`] ?? (this.models[`hide${j.done}`] = stretchedHideModel(j.done)), this.material);
      } else if (s.type === 'campfire') {
        mesh = new Mesh(this.modelOf(id), this.material);
        if (id === 'pot' || id === 'waterskin' || id === 'stew') {
          const a = (k / 3) * Math.PI * 2;
          mesh.position.set(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3);
        } else {
          // (Meat, fish, bread... laid on the stones of the ring, leaning in to the flames.)
          const a = ((1 + 3 * k) / 9) * Math.PI * 2; // (on a stone: see campfireModel)
          mesh.position.set(Math.cos(a) * 0.58, 0.2, Math.sin(a) * 0.58);
          mesh.rotation.set(0, Math.PI / 2 - a, -0.35, 'YXZ'); // (its length along the ring, tipped towards the fire)
          mesh.scale.setScalar(0.8);
        }
      } else return;
      mesh.castShadow = true;
      g.add(mesh);
    });
  }

  // --- The farm ------------------------------------------------------------------

  /** Sows a plot with `crop` (wheat, corn, potato, carrot). */
  sow(s, crop) {
    if (s.type !== 'plot' || s.crop) return false;
    s.crop = crop;
    s.growth = 0;
    this.#showCrop(s);
    this.onChange?.();
    return true;
  }

  /** What's growing in an orchard planting, drawn at its size now (and the season's: bare in winter). */
  showPlant(s) {
    if (!s.plant) return;
    s.plant.clear();
    const kind = s.type === 'orchardBerry' ? (Math.abs(Math.sin(s.x * 12.9898 + s.z * 78.233) * 43758.5453) % 1 < 0.5 ? 'raspberryBush' : 'blueberryBush') : KINDS[s.type].grows;
    const made = this.plantModel?.(kind, 0.12 + 0.88 * Math.min(1, s.growth ?? 0));
    if (made) s.plant.add(made);
    s.plantShown = Math.floor((s.growth ?? 0) * 20);
  }

  /** Waters a plot: it grows faster a while. */
  water(s) {
    s.watered = 240;
    this.onChange?.();
  }

  /** Spreads bat guano on a plot: it grows twice as fast for a good while (and saved). */
  feed(s) {
    s.fed = 900;
    this.onChange?.();
  }

  /** A plot's crop lost (washed out by a flood): bare again. Returns whether there was one. */
  washOut(s) {
    if (s.type !== 'plot' || !s.crop) return false;
    s.crop = null;
    s.growth = 0;
    this.#showCrop(s);
    this.onChange?.();
    return true;
  }

  /** Takes a ripe crop in: what it was ({ crop }), and the plot's bare again. */
  harvest(s) {
    if (!s.crop || s.growth < 1) return null;
    const crop = s.crop;
    s.crop = null;
    s.growth = 0;
    this.#showCrop(s);
    this.onChange?.();
    return crop;
  }

  // The crop in a plot, drawn as it grows (and ripens).
  #showCrop(s) {
    const m = s.cropMesh;
    if (!m) return;
    m.visible = !!s.crop;
    if (!s.crop) return;
    const ripe = s.growth >= 1;
    const key = `crop:${s.crop}:${ripe}`;
    m.geometry = this.models[key] ?? (this.models[key] = cropModel(s.crop, ripe));
    const g = 0.12 + 0.88 * Math.min(1, s.growth);
    m.scale.set(1, g, 1); // (growing up, not drawn in to the middle: the rows run on from plot to plot, one field)
    m.position.y = 0.06;
    s.shown = Math.floor(s.growth * 20);
  }

  /**
   * What's on a shelf, set out on its boards: two things to a board, low to
   * high, each shrunk to fit its place (a stack shown as two or three side
   * by side); worked out again only when what's on it changes.
   */
  #showShelf(s) {
    const slots = s.contents.slots, key = slots.map((st) => (st ? `${st.id}:${Math.min(3, st.count)}` : '-')).join(',');
    if (key === s.shelfKey) return;
    s.shelfKey = key;
    if (s.shelfShown) for (const m of s.shelfShown) s.mesh.remove(m);
    s.shelfShown = [];
    const fitted = (s.shelfFits ??= this.shelfFits ??= new Map());
    slots.forEach((st, k) => {
      if (!st) return;
      const geo = this.modelOf(st.id);
      if (!geo) return;
      // (Shrunk to fit its place, 0.45 m wide and 0.4 high, never grown; stood on the board.)
      let fit = fitted.get(st.id);
      if (!fit) {
        geo.computeBoundingBox();
        const bb = geo.boundingBox, sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z;
        const scale = Math.min(1, 0.45 / Math.max(sx, sz, 0.01), 0.4 / Math.max(sy, 0.01));
        fit = { scale, lift: -bb.min.y * scale, cx: -(bb.min.x + bb.max.x) / 2 * scale, cz: -(bb.min.z + bb.max.z) / 2 * scale };
        fitted.set(st.id, fit);
      }
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (s.type !== 'shelf') {
        // An armour stand: what's worn, on the figure (a hat on its head, armour or a coat on its body, gloves at its hips, boots at its foot).
        // A weapon rack: each standing on end in its place, leaning on the top bar.
        const m = new Mesh(geo, this.material);
        if (s.type === 'armourStand') {
          const at = [[0, 1.6, 0, 0.42], [0, 0.95, 0, 0.75], [0, 0.85, 0.12, 0.35], [0, 0.04, 0.1, 0.4]][k];
          m.scale.setScalar(Math.min(1.5, fit.scale * 2.2));
          m.position.set(at[0] + fit.cx, at[1] + fit.lift * 0.5, at[2] + fit.cz);
        } else {
          m.position.set(-0.52 + k * 0.35, 0.18, 0.06);
          m.rotation.set(0, 0, 0.12);
          m.scale.setScalar(Math.min(1.3, 1.25 / Math.max(0.01, (geo.boundingBox.max.y - geo.boundingBox.min.y))));
        }
        m.castShadow = true;
        s.mesh.add(m);
        s.shelfShown.push(m);
        return;
      }
      const board = [0.125, 0.625, 1.125][Math.floor(k / 2)] ?? 1.6, x = k % 2 ? 0.3 : -0.3, copies = Math.min(3, st.count);
      for (let c = 0; c < copies; c++) {
        const m = new Mesh(geo, this.material);
        m.scale.setScalar(fit.scale * (copies > 1 ? 0.75 : 1));
        m.position.set(x + fit.cx + (c - (copies - 1) / 2) * 0.13, board + fit.lift * (copies > 1 ? 0.75 : 1), fit.cz + (c % 2) * 0.04);
        m.rotation.y = (c * 0.7 + k) % 1.2 - 0.6;
        m.castShadow = true;
        s.mesh.add(m);
        s.shelfShown.push(m);
      }
    });
  }

  #kindle(s) {
    if (s.flames) return;
    const closed = KINDS[s.type].fire === 'closed';
    const flames = new Puffs(this.scene, closed ? 14 : 26, () => {
      const a = Math.random() * Math.PI * 2, d = Math.random() * (closed ? 0.15 : 0.25);
      return { offset: [Math.cos(a) * d, closed ? 0.2 : 0.15, Math.sin(a) * d], velocity: [0, rnd(0.6, 1.2), 0], period: rnd(0.6, 1.0), phase: Math.random(), from: rnd(0.18, 0.3), to: 0.04, colour: FLAMES[Math.floor(Math.random() * 3)], glow: 1 };
    }, { opacity: 0.9 });
    const smoke = new Puffs(this.scene, 16, () => {
      const a = Math.random() * Math.PI * 2;
      return { offset: [Math.cos(a) * 0.1, closed ? 1.45 : 0.9, Math.sin(a) * 0.1], velocity: [0, rnd(1.1, 1.7), 0], period: rnd(5, 8), phase: Math.random(), from: rnd(0.2, 0.35), to: rnd(1.4, 2.4), colour: SMOKE.clone().multiplyScalar(rnd(0.85, 1.2)), glow: 0 };
    }, { opacity: 0.4 });
    // (A furnace's fire is in its mouth, at the front.)
    const fx = closed ? Math.sin(s.rot) * 0.45 : 0, fz = closed ? Math.cos(s.rot) * 0.45 : 0;
    flames.uniforms.uCentre.value.set(s.x + fx, s.y, s.z + fz);
    smoke.uniforms.uCentre.value.set(s.x, s.y + (s.type === 'fireplace' ? 3.4 : s.type === 'chimneyWall' ? 4.2 : 0), s.z);
    // (And the thin column it sends up, rising high and leaning off on the
    // wind: a camp's fire seen from far across the land, as it would be.)
    const column = new Puffs(this.scene, 26, () => {
      const a = Math.random() * Math.PI * 2, g = rnd(0.62, 0.78);
      return { offset: [Math.cos(a) * 0.15, closed ? 1.6 : 1.2, Math.sin(a) * 0.15], velocity: [0, rnd(2.2, 3.2), 0], period: rnd(22, 30), phase: Math.random(), from: rnd(0.8, 1.4), to: rnd(7, 12), colour: new Color(g, g * 0.98, g * 0.96), glow: 0 };
    }, { opacity: 0.22 });
    column.uniforms.uCentre.value.copy(smoke.uniforms.uCentre.value);
    s.flames = flames;
    s.smoke = smoke;
    s.column = column;
  }

  #douse(s) {
    if (!s.flames) return;
    s.flames.dispose();
    s.smoke.dispose();
    s.column?.dispose();
    s.flames = s.smoke = s.column = null;
  }

  // --- Buildings on fire ------------------------------------------------------------

  /** Whether it can catch fire (a wooden building's piece, furniture: see burns). */
  canBurn(s) {
    return burns(s.type) && this.isBuilt(s) && !(s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf);
  }

  /**
   * Sets a piece alight (a wildfire reached it, lightning struck it, a spark from a fire beside
   * it caught). It burns, blackening, setting what's next to it alight, until it falls in, unless
   * it's put out: a bucket of water thrown on it, or the rain. Returns whether it caught.
   */
  catchFire(s, quiet = false) {
    if (s.ablaze || !this.canBurn(s) || (s.wet ?? 0) > 0) return false;
    s.ablaze = true;
    s.burnFor = 0;
    this.#blaze(s);
    if (!quiet) this.onCatch?.(s);
    this.onChange?.();
    return true;
  }

  /** Puts a burning piece out (water thrown on it): it stays wet, not to catch again for a while. */
  putOut(s) {
    if (!s.ablaze) return false;
    s.ablaze = false;
    s.wet = 90;
    this.#unblaze(s);
    this.onChange?.();
    return true;
  }

  /** Puts out every burning piece within r of (x, y, z) (a bucket thrown there): how many. */
  douseAround(x, y, z, r = 2.5) {
    let n = 0;
    for (const s of [...this.list]) if (s.ablaze && this.#reachTo(s, x, z) < r && Math.abs(y - (s.y + 1.5)) < 4.5 && this.putOut(s)) n++;
    return n;
  }

  /** The burning pieces near (x, z) within r: [s]. */
  burningNear(x, z, r) {
    return this.list.filter((s) => s.ablaze && this.#reachTo(s, x, z) < r);
  }

  /** Lightning striking at (x, y, z): the wooden roof or wall it hit, if it's near enough, catches. */
  struck(x, y, z) {
    let best = null;
    for (const s of this.list) {
      if (!burns(s.type)) continue;
      const d = this.#reachTo(s, x, z);
      if (d < 3 && (!best || s.y > best.y)) best = s; // (the highest: a roof before the floor under it)
    }
    return best && this.catchFire(best) ? best : null;
  }

  // (How far (x, z) is from the piece, along the ground: to the nearest point of a wall's
  // length or a floor's square; from the middle of anything else.)
  #reachTo(s, x, z) {
    const k = KINDS[s.type], dx = x - s.x, dz = z - s.z;
    const ax = Math.cos(s.rot), az = -Math.sin(s.rot);
    const u = dx * ax + dz * az, v = -dx * az + dz * ax;
    if (k.len) return Math.hypot(Math.max(0, Math.abs(u) - k.len / 2), Math.max(0, Math.abs(v) - 0.3));
    if (k.roof || k.floor) return Math.hypot(Math.max(0, Math.abs(u) - ROOF_SIZE / 2), Math.max(0, Math.abs(v) - ROOF_SIZE / 2));
    if (k.box) return Math.hypot(Math.max(0, Math.abs(u) - k.box[0]), Math.max(0, Math.abs(v) - k.box[1]));
    return Math.max(0, Math.hypot(dx, dz) - 0.4);
  }

  // The flames over a burning piece, licking up off its timbers (from points all over its
  // model), and the thick smoke rolling up off it.
  #blaze(s) {
    if (s.blazeFlames) return;
    const pts = [];
    s.mesh.updateMatrixWorld(true);
    const v = new Vector3();
    s.mesh.traverse((m) => {
      if (!m.isMesh || !m.visible || !m.geometry?.attributes?.position) return;
      const pos = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(pos.count / 120));
      for (let i = 0; i < pos.count; i += step) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).clone());
    });
    if (!pts.length) pts.push(new Vector3(s.x, s.y + 0.5, s.z));
    const big = KINDS[s.type].line || KINDS[s.type].roof || KINDS[s.type].floor;
    let top = -Infinity;
    for (const p of pts) top = Math.max(top, p.y);
    const flames = new Puffs(this.scene, big ? 34 : 14, () => {
      const p = pts[Math.floor(Math.random() * pts.length)];
      return { offset: [p.x - s.x + rnd(-0.15, 0.15), p.y - s.y + 0.1, p.z - s.z + rnd(-0.15, 0.15)], velocity: [0, rnd(1.4, 2.6), 0], period: rnd(0.6, 1.1), phase: Math.random(), from: rnd(0.45, 0.95) * (big ? 1 : 0.7), to: 0.1, colour: FLAMES[Math.floor(Math.random() * 3)], glow: 1 };
    }, { opacity: 0.9 });
    const smoke = new Puffs(this.scene, big ? 18 : 8, () => {
      const p = pts[Math.floor(Math.random() * pts.length)];
      const g = rnd(0.2, 0.34);
      return { offset: [p.x - s.x, top - s.y + 0.4, p.z - s.z], velocity: [0, rnd(2.4, 3.6), 0], period: rnd(7, 11), phase: Math.random(), from: rnd(0.8, 1.4), to: rnd(5, 9), colour: new Color(g, g * 0.97, g * 0.95), glow: 0 };
    }, { opacity: 0.5 });
    flames.uniforms.uCentre.value.set(s.x, s.y, s.z);
    smoke.uniforms.uCentre.value.set(s.x, s.y, s.z);
    s.blazeFlames = flames;
    s.blazeSmoke = smoke;
    s.blazeTop = top;
  }

  #unblaze(s) {
    if (!s.blazeFlames) return;
    s.blazeFlames.dispose();
    s.blazeSmoke.dispose();
    s.blazeFlames = s.blazeSmoke = null;
  }

  // (Its timbers blackened as far as it's burnt, in steps: each mesh of it given the same
  // material darkened, shared between every piece burnt as far.)
  #charLook(s) {
    const level = Math.min(8, Math.round((s.char ?? 0) * 8));
    if (level === (s.charShown ?? 0)) return;
    s.charShown = level;
    s.mesh.traverse((m) => {
      if (!m.isMesh) return;
      const base = (m.userData.unburnt ??= m.material);
      if (base !== this.material && base !== this.snowMaterial) return;
      if (!level) return void (m.material = base);
      const key = `${base.uuid}:${level}`;
      let mat = charMaterials.get(key);
      if (!mat) {
        mat = base.clone();
        mat.onBeforeCompile = base.onBeforeCompile;
        mat.customProgramCacheKey = base.customProgramCacheKey;
        mat.color.setScalar(1 - 0.09 * level);
        charMaterials.set(key, mat);
      }
      m.material = mat;
    });
  }

  // The fires in what's built: each burning piece blackening as it burns, catching what's
  // beside it, setting the grass under it alight, put out by the rain, falling in at the end.
  // And, once a second, what catches: a piece a wildfire's reached; one right against an open
  // fire on a windy day, from its sparks.
  #burn(dt, ctx, lights) {
    const rain = Math.min(1, ctx.rain ?? 0), wind = Math.hypot(ctx.wind?.x ?? 0, ctx.wind?.z ?? 0);
    this.burnTick = (this.burnTick ?? 0) - dt;
    const tick = this.burnTick <= 0;
    if (tick) this.burnTick = 1;
    const sparking = tick && wind > 4 && rain < 0.2 ? this.list.filter((f) => f.type === 'campfire' && f.lit) : [];
    for (const s of [...this.list]) {
      if (s.wet > 0) s.wet = Math.max(0, s.wet - dt * (1 - 0.8 * rain));
      if (!s.ablaze) {
        if (!tick || !burns(s.type)) continue;
        const dry = DRY.has(s.type) ? 2 : 1;
        // (A wildfire at it.)
        if (this.fireAt?.(s.x, s.z, extentOf(s.type) + 1.5) && Math.random() < 0.3 * dry * (1 - 0.8 * rain)) this.catchFire(s);
        // (Sparks off an open fire right against it, blown on the wind.)
        else {
          for (const f of sparking) {
            if (Math.abs(f.y - s.y) > 2.2 || this.#reachTo(s, f.x, f.z) > 1.1) continue;
            if (Math.random() < 0.012 * dry * Math.min(2, (wind - 4) / 3)) this.catchFire(s);
            break;
          }
        }
        continue;
      }
      if (!s.blazeFlames) this.#blaze(s);
      s.burnFor = (s.burnFor ?? 0) + dt;
      s.char = Math.min(1, (s.char ?? 0) + dt / burnLife(s.type));
      this.#charLook(s);
      for (const pf of [s.blazeFlames, s.blazeSmoke]) {
        pf.uniforms.uTime.value = ctx.time;
        pf.uniforms.uWind.value.set((ctx.wind?.x ?? 0) * (pf === s.blazeSmoke ? 0.3 : 0.1), 0, (ctx.wind?.z ?? 0) * (pf === s.blazeSmoke ? 0.3 : 0.1));
        pf.uniforms.uAmount.value = pf === s.blazeFlames ? Math.min(1, 0.35 + s.burnFor / 8) * (1 - 0.4 * rain) : 1;
        pf.uniforms.uLight.value.copy(ctx.light);
      }
      lights.push({ x: s.x, y: (s.y + (s.blazeTop ?? s.y + 1)) / 2, z: s.z, strength: 15, reach: 22 });
      if (s.char >= 1) {
        // Burnt through: it falls in.
        this.onBurnt?.(s);
        this.remove(s);
        continue;
      }
      if (!tick) continue;
      // (The rain beating it down.)
      if (rain > 0.3 && Math.random() < 0.05 * rain) {
        this.putOut(s);
        continue;
      }
      if (s.burnFor < 8) continue; // (not yet taken hold)
      // (What's beside it catching: a wall to the wall it meets, the roof over it, the floor
      // under it, the table against it; quicker on the wind.)
      const reach = extentOf(s.type) + 0.9;
      for (const o of this.list) {
        if (o === s || o.ablaze || !burns(o.type) || Math.abs(o.y - s.y) > 4.5 || this.#reachTo(o, s.x, s.z) > reach) continue;
        if (Math.random() < 0.07 * (DRY.has(o.type) ? 2 : 1) * (1 + Math.min(1, wind / 8)) * (1 - 0.8 * rain)) this.catchFire(o);
      }
      // (And the grass round it.)
      if (s.y < (this.groundAt?.(s.x, s.z) ?? s.y) + 1.5 && Math.random() < 0.06) this.onSpark?.(s.x, s.y, s.z);
    }
  }

  /**
   * Burns the fires down, works on what's at them, swings the gates, and
   * gives back the fires' lights (for the torches' pool of lights: see
   * Torches.update). @param ctx { time, wind, light (Color), rain }
   */
  update(dt, ctx) {
    this.#flyPieces(dt);
    const lights = [];
    this.#burn(dt, ctx, lights);
    for (const s of this.list) {
      const kind = KINDS[s.type];
      // (A lantern post, finished: lit from dusk to dawn.)
      if (kind.lamp && (ctx.night ?? 0) > 0.3 && this.isBuilt(s)) lights.push({ x: s.x + Math.cos(s.rot) * 0.55, y: s.y + 2.15, z: s.z - Math.sin(s.rot) * 0.55, strength: 6, reach: 14 });
      if (KINDS[s.type].grows && (s.growth ?? 0) < 1) {
        // A sapling growing: a few days to a tree (a bush sooner); not in the winter.
        const season = (ctx.winter ?? 0) > 0.6 ? 0 : 0.35 + 0.8 * (ctx.spring ?? 0) + 0.65 * (ctx.summer ?? 0) + 0.25 * (ctx.autumn ?? 0);
        s.growth = Math.min(1, (s.growth ?? 0) + (dt * season * (1 + 0.4 * Math.min(1, ctx.rain ?? 0))) / (KINDS[s.type].growTime ?? (s.type === 'orchardBerry' ? 1100 : s.type === 'plantedOak' ? 1700 : 1900)));
        if (Math.floor(s.growth * 20) !== s.plantShown) (this.showPlant(s), this.onChange?.());
      }
      // (A plot by a ditch running from water: watered, always.)
      if (s.type === 'plot' && (!s.ditchCheck || ctx.time > s.ditchCheck)) {
        s.ditchCheck = ctx.time + 3;
        // (Or water lying by it, let in from a river or poured from a bucket: see WaterSim.)
        s.ditched = this.ditchDistance(s.x, s.z) < 3.2 || !!this.wetNear?.(s.x, s.z, 1.6);
      }
      if (s.ditched) s.watered = Math.max(s.watered ?? 0, 60);
      // (Out in the open, the winter's first snowfall kills what's in the ground: withered, then gone. Under glass it lives on.)
      if (s.type === 'plot' && s.crop && s.cropMesh) {
        if (!s.glassCheck || ctx.time > s.glassCheck) (s.glassCheck = ctx.time + 3), (s.underGlass = this.list.some((g) => g.type === 'greenhouse' && Math.abs(g.x - s.x) < 1.9 && Math.abs(g.z - s.z) < 1.9));
        s.cropMesh.material = s.underGlass ? this.material : this.cropMaterial;
        if (!s.underGlass && seasonUniforms.uCropGone.value > 0.97) {
          s.crop = null;
          s.growth = 0;
          this.#showCrop(s);
          this.onChange?.();
        }
      }
      if (s.type === 'plot' && s.crop && s.growth < 1 && (s.underGlass || seasonUniforms.uCropWither.value < 0.05)) {
        // Growing: best in the spring and summer, none in the winter;
        // faster watered, or in the rain.
        // (Under glass: as in high summer all year, and a little quicker still.)
        const season = s.underGlass ? 1.4 : (ctx.winter ?? 0) > 0.6 ? 0 : 0.35 + 0.8 * (ctx.spring ?? 0) + 0.65 * (ctx.summer ?? 0) + 0.25 * (ctx.autumn ?? 0);
        s.watered = Math.max(0, (s.watered ?? 0) - dt);
        const wet = 1 + 0.6 * Math.min(1, (ctx.rain ?? 0) + (s.watered > 0 ? 1 : 0));
        s.fed = Math.max(0, (s.fed ?? 0) - dt);
        const fed = s.fed > 0 ? 2 : 1; // (guano on it)
        s.growth = Math.min(1, s.growth + (dt * season * wet * fed) / (GROW[s.crop] ?? 480));
        if (Math.floor(s.growth * 20) !== s.shown) this.#showCrop(s);
        if (s.growth >= 1) this.onChange?.();
      }
      if (s.lid) s.lid.rotation.x += Math.max(-dt * 2.5, Math.min(dt * 2.5, (s.open ? -Math.PI * 0.55 : 0) - s.lid.rotation.x));
      if ((s.type === 'shelf' || s.type === 'armourStand' || s.type === 'weaponRack') && s.contents && (!s.shelfCheck || ctx.time > s.shelfCheck)) {
        s.shelfCheck = ctx.time + 0.4;
        this.#showShelf(s);
      }
      if (s.door) {
        const want = s.open ? -Math.PI / 2 : 0;
        s.door.rotation.y += Math.max(-dt * 2.5, Math.min(dt * 2.5, want - s.door.rotation.y));
      }
      // What's being worked on: at a fire, while it burns; on a rack, always (slower in the rain).
      // (A smoking rack smokes only over a burning fire.)
      if (kind.over && s.jobs.length && (!s.fireCheck || ctx.time > s.fireCheck)) {
        s.fireCheck = ctx.time + 1;
        s.smoking = this.list.some((f) => f.type === 'campfire' && f.lit && Math.hypot(f.x - s.x, f.z - s.z) < 1.4);
      }
      if (kind.mill && this.isBuilt(s)) {
        // A mill's power: the stream running past its wheel; the wind in its sails.
        if (kind.mill === 'water') {
          if (!s.flowCheck || ctx.time > s.flowCheck) (s.flowCheck = ctx.time + 5), (s.power = this.flowAt?.(s) ?? 0);
        } else s.power = Math.min(1, Math.max(0, (Math.hypot(ctx.wind?.x ?? 0, ctx.wind?.z ?? 0) - 1.5) / 7));
        if (s.rotor) {
          if (kind.mill === 'water') s.rotor.rotation.x -= dt * 1.1 * s.power;
          else s.rotor.rotation.z -= dt * 1.4 * s.power;
        }
      }
      if (s.jobs.length && (!kind.fire || s.lit) && (!kind.over || s.smoking) && (!kind.mill || (s.power ?? 0) > 0.08)) {
        const rate = kind.mill ? s.power : kind.fire || kind.over ? 1 : 1 - 0.6 * (ctx.rain ?? 0);
        for (const j of s.jobs) {
          if (j.done) continue;
          j.left -= dt * rate;
          if (j.left <= 0) {
            j.done = true;
            this.#showJobs(s);
            this.onDone?.(s, j.out);
            this.onChange?.();
          }
        }
      }
      if (!kind.fire || !s.lit) continue;
      // (In a cave, out of the wind, a fire burns slow: twice as long.)
      s.underground ??= !!this.underground?.(s.x, s.y, s.z);
      s.fuel -= dt * (s.underground ? 0.5 : 1);
      s.litTime = (s.litTime ?? 0) + dt;
      if (s.fuel <= 0) {
        s.lit = false;
        s.burnt = true;
        s.fuel = 0;
        this.#douse(s);
        this.onChange?.();
        continue;
      }
      const dying = Math.min(1, s.fuel / 30);
      // (A chimney beside the fire draws its smoke: it rises from the top of the stack.)
      if (!s.chimneyCheck || ctx.time > s.chimneyCheck) {
        s.chimneyCheck = ctx.time + 2;
        const ch = this.list.find((c) => c.type === 'chimney' && Math.hypot(c.x - s.x, c.z - s.z) < 3);
        if (ch) s.smoke.uniforms.uCentre.value.set(ch.x, ch.y + CHIMNEY_TOP - (kind.fire === 'closed' ? 1.45 : 0.9) + 0.3, ch.z);
        // (Or up its own stack, a fireplace's or a chimney wall's: out of the top, never in the room.)
        else s.smoke.uniforms.uCentre.value.set(s.x, s.y + (s.type === 'fireplace' ? 3.4 : s.type === 'chimneyWall' ? 4.2 : 0), s.z);
        s.column?.uniforms.uCentre.value.copy(s.smoke.uniforms.uCentre.value);
      }
      for (const pf of [s.flames, s.smoke, s.column]) {
        if (!pf) continue;
        pf.uniforms.uTime.value = ctx.time;
        pf.uniforms.uWind.value.set(ctx.wind.x * (pf === s.column ? 0.35 : 0.08), 0, ctx.wind.z * (pf === s.column ? 0.35 : 0.08));
        pf.uniforms.uAmount.value = pf === s.flames ? 0.5 + 0.5 * dying : pf === s.column ? dying * (1 - 0.6 * Math.min(1, ctx.rain ?? 0)) : 1;
        pf.uniforms.uLight.value.copy(ctx.light);
      }
      lights.push({ x: s.x, y: s.y + 0.8, z: s.z, strength: (kind.fire === 'closed' ? 9 : 13) * (0.4 + 0.6 * dying), reach: 18 });
    }
    return lights;
  }

  /** How warm a lit fire keeps you at (x, y, z): 1 right by it, fading out by 8 m (a furnace, 6 m; `extra` m further, in a shelter). */
  warmthAt(x, y, z, extra = 0) {
    let w = 0;
    for (const s of this.list) {
      if (!KINDS[s.type].fire || !s.lit) continue;
      const d = Math.hypot(s.x - x, (s.y - y) * 0.5, s.z - z);
      w = Math.max(w, 1 - Math.max(0, d - (s.type === 'furnace' ? 2 : 3) - extra) / (s.type === 'furnace' ? 4 : 5));
    }
    return Math.max(0, w);
  }

  /** Whether (x, z) is right in a burning campfire (it hurts). */
  inFire(x, z) {
    return this.list.some((s) => s.type === 'campfire' && s.lit && Math.hypot(s.x - x, s.z - z) < 0.55);
  }

  // --- Solid to you and to the animals ------------------------------------------

  /** Pushes a circle (you, walking: feet at `feetY`) out of what's built. */
  collide(position, radius, feetY) {
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      const k = KINDS[s.type];
      if (Math.abs(s.x - position.x) > 5 || Math.abs(s.z - position.z) > 5) continue;
      if (k.floor || k.stairs) continue; // (stood on: see floorTop)
      if (feetY + 1.7 < s.y) continue; // (up a storey, over your head)
      if (feetY > s.y + (k.tall ?? 0.5) - 0.05 && !k.posts) continue; // (up on top)
      if (k.door && s.open && k.doorWidth) {
        // (A house door open: only the doorway's clear; the wall either side of it is in the way.)
        const side = (k.len - k.doorWidth) / 4;
        for (const end of [-1, 1]) this.#pushBox(position, radius, s, end * (k.doorWidth / 2 + side), side, k.box[1]);
        continue;
      }
      if (k.door && s.open) {
        // (Only its posts are in the way.)
        const ax = Math.cos(s.rot), az = -Math.sin(s.rot);
        for (const end of [-1, 1]) this.#pushCircle(position, radius, s.x + ax * end * (k.len / 2 - 0.2), s.z + az * end * (k.len / 2 - 0.2), k.line === 'fence' ? 0.12 : 0.26);
        continue;
      }
      if (k.walls) {
        // (A greenhouse: its glass sides, the doorway in its front open.)
        for (const [u, v, hu, hv] of k.walls) this.#pushBox(position, radius, s, u, hu, hv, v);
        continue;
      }
      if (k.posts) {
        // (A roof: only its posts, below it.)
        const c = Math.cos(s.rot), sn = Math.sin(s.rot);
        for (const [u, v] of k.posts) this.#pushCircle(position, radius, s.x + u * c + v * sn, s.z - u * sn + v * c, 0.14);
        continue;
      }
      if (k.circle) this.#pushCircle(position, radius, s.x, s.z, k.circle);
      else if (k.box) {
        // Into the box's own frame, out of it by the nearest side, and back.
        const ax = Math.cos(s.rot), az = -Math.sin(s.rot), bx = Math.sin(s.rot), bz = Math.cos(s.rot);
        const ox = position.x - s.x, oz = position.z - s.z;
        const u = ox * ax + oz * az, v = ox * bx + oz * bz;
        const cu = Math.max(-k.box[0], Math.min(k.box[0], u)), cv = Math.max(-k.box[1], Math.min(k.box[1], v));
        let du = u - cu, dv = v - cv, d = Math.hypot(du, dv);
        if (d >= radius) continue;
        if (d === 0) {
          // (Right inside: out the nearest face.)
          const pu = k.box[0] - Math.abs(u), pv = k.box[1] - Math.abs(v);
          if (pu < pv) (du = Math.sign(u) || 1), (dv = 0), (d = -pu);
          else (du = 0), (dv = Math.sign(v) || 1), (d = -pv);
          const push = radius - d;
          position.x += (ax * du + bx * dv) * push;
          position.z += (az * du + bz * dv) * push;
          continue;
        }
        const push = radius - d;
        position.x += ((ax * du + bx * dv) / d) * push;
        position.z += ((az * du + bz * dv) / d) * push;
      }
    }
  }

  // Out of a box in a structure's frame: its middle `uc` along it, half-sizes hu x hv.
  #pushBox(position, radius, s, uc, hu, hv, vc = 0) {
    const ax = Math.cos(s.rot), az = -Math.sin(s.rot), bx = Math.sin(s.rot), bz = Math.cos(s.rot);
    const ox = position.x - s.x, oz = position.z - s.z;
    const u = ox * ax + oz * az - uc, v = ox * bx + oz * bz - vc;
    const cu = Math.max(-hu, Math.min(hu, u)), cv = Math.max(-hv, Math.min(hv, v));
    let du = u - cu, dv = v - cv, d = Math.hypot(du, dv);
    if (d >= radius) return;
    if (d === 0) {
      const pu = hu - Math.abs(u), pv = hv - Math.abs(v);
      if (pu < pv) (du = Math.sign(u) || 1), (dv = 0), (d = -pu);
      else (du = 0), (dv = Math.sign(v) || 1), (d = -pv);
      position.x += (ax * du + bx * dv) * (radius - d);
      position.z += (az * du + bz * dv) * (radius - d);
      return;
    }
    position.x += ((ax * du + bx * dv) / d) * (radius - d);
    position.z += ((az * du + bz * dv) / d) * (radius - d);
  }

  #pushCircle(position, radius, x, z, r) {
    const ox = position.x - x, oz = position.z - z, d = Math.hypot(ox, oz), min = radius + r;
    if (d < min && d > 0) (position.x += (ox / d) * (min - d)), (position.z += (oz / d) * (min - d));
  }

  /** The top of a wall at (x, z) (within `r`), for a ladder to lean on: its height, or -Infinity. */
  wallTopAt(x, z, r = 0.4) {
    let top = -Infinity;
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      const k = KINDS[s.type];
      if (!k.line || Math.abs(s.x - x) > 4 || Math.abs(s.z - z) > 4) continue;
      const ax = Math.cos(s.rot), az = -Math.sin(s.rot);
      const u = (x - s.x) * ax + (z - s.z) * az, v = Math.abs((x - s.x) * -az + (z - s.z) * ax);
      if (Math.abs(u) <= k.len / 2 && v < r + (k.box?.[1] ?? 0.25)) top = Math.max(top, s.y + (k.tall ?? 2));
    }
    return top;
  }

  /** What's built near (x, z), as circles for the animals to steer round: [x, z, radius, ...]. */
  obstacles(x, z, reach) {
    const out = [];
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      if (Math.abs(s.x - x) > reach + 3 || Math.abs(s.z - z) > reach + 3) continue;
      if (s.type === 'snare' || KINDS[s.type].boat || s.type === 'rope' || s.type === 'ladder' || s.type === 'plot') continue;
      const kind = KINDS[s.type];
      if (kind.line) {
        // (Close-set, so nothing slips through: a fence pens sheep in.)
        const ax = Math.cos(s.rot), az = -Math.sin(s.rot), n = Math.round(kind.len / 0.5);
        for (let k = 0; k <= n; k++) {
          const u = -kind.len / 2 + (k / n) * kind.len;
          if (kind.door && s.open && Math.abs(u) < (kind.doorWidth ? kind.doorWidth / 2 : kind.len / 2 - 0.3)) continue;
          out.push(s.x + ax * u, s.z + az * u, 0.3);
        }
      } else if (kind.posts) {
        const c = Math.cos(s.rot), sn = Math.sin(s.rot);
        for (const [u, v] of kind.posts) out.push(s.x + u * c + v * sn, s.z - u * sn + v * c, 0.2);
      } else out.push(s.x, s.z, s.type === 'campfire' || s.type === 'furnace' ? 0.85 : KINDS[s.type].bed ? 1 : 0.5);
    }
    return out;
  }

  /** The structure nearest a ray (from `origin` along unit `dir`), within `reach`: { structure, distance }, or null. */
  pick(origin, dir, reach) {
    let best = null;
    for (const s of this.list) {
      // (A rope reaches far from its stake: down a slope it may end tens of metres off.)
      const spread = s.type === 'rope' ? 4 + (s.path?.length ? Math.max(...s.path.map(([d]) => Math.abs(d))) : 1) : 4;
      if (Math.abs(s.x - origin.x) > reach + spread || Math.abs(s.z - origin.z) > reach + spread) continue;
      // Points on it to aim at: along a wall's length; up a stake.
      const ax = Math.cos(s.rot), az = -Math.sin(s.rot), bx = Math.sin(s.rot), bz = Math.cos(s.rot);
      const points = [];
      const kd = KINDS[s.type];
      if (kd.line === 'fence') for (let k = -3; k <= 3; k++) for (const h of [0.4, 0.9]) points.push([s.x + ax * k * 0.48, s.y + h, s.z + az * k * 0.48, 0.4]);
      else if (kd.line) for (let k = -4; k <= 4; k++) for (const h of [0.6, 1.6, 2.6]) points.push([s.x + ax * k * 0.48, s.y + h, s.z + az * k * 0.48, 0.45]);
      else if (kd.posts) for (const [u, v] of kd.posts) for (const h of [0.8, 1.8]) points.push([s.x + u * Math.cos(s.rot) + v * Math.sin(s.rot), s.y + h, s.z - u * Math.sin(s.rot) + v * Math.cos(s.rot), 0.35]);
      else if (s.type === 'rope' && s.path?.length > 1) {
        for (let k = 1; k < s.path.length; k++) {
          const [d0, y0] = s.path[k - 1], [d1, y1] = s.path[k], n = Math.max(1, Math.ceil(Math.hypot(d1 - d0, y1 - y0) / 0.8));
          for (let t = 0; t <= n; t++) {
            const d = d0 + ((d1 - d0) * t) / n + 0.05, y = y0 + ((y1 - y0) * t) / n + 0.1;
            points.push([s.x + bx * d, s.y + y, s.z + bz * d, 0.5]);
          }
        }
        // (Its foot, easy to take hold of from below: the last metre or two, at a man's height over it.)
        const [fd, fy] = s.path[s.path.length - 1];
        for (const h of [0.5, 1.2, 1.9]) points.push([s.x + bx * fd, s.y + fy + h, s.z + bz * fd, 0.9]);
      } else if (s.type === 'rope') for (let h = 0; h <= s.len + 0.5; h += 0.8) points.push([s.x + bx * 0.35, s.y + 0.3 - h, s.z + bz * 0.35, 0.5]);
      else if (s.type === 'ladder') for (let h = 0.3, L = s.len ?? 3; h < L; h += 0.5) points.push([s.x + bx * ((h / L) * ladderLean(L) - 0.05), s.y + h, s.z + bz * ((h / L) * ladderLean(L) - 0.05), 0.5]);
      else if (s.type === 'plot') points.push([s.x, s.y + 0.25, s.z, 1.1]);
      else if (kd.bridge) for (const v of [0, s.len ?? 6]) for (const side of [-1, 1]) points.push([s.x + ax * side * BRIDGE_WIDTH * 0.5 + bx * v, s.y + (s.rise ?? 0) * (v / (s.len ?? 6)) + 0.7, s.z + az * side * BRIDGE_WIDTH * 0.5 + bz * v, 0.4]);
      else if (s.type === 'trophyRack') points.push([s.x, s.y + 1.5, s.z, 0.6]);
      else if (s.type === 'coop') for (const h of [0.6, 1.2]) points.push([s.x, s.y + h, s.z, 0.9]);
      else if (s.type === 'shelf') for (const h of [0.5, 1.2]) points.push([s.x, s.y + h, s.z, 0.7]);
      else if (s.type === 'anvil' || s.type === 'grindstone') points.push([s.x, s.y + 0.8, s.z, 0.6]);
      else if (s.type === 'tanningRack') for (const h of [0.6, 1.3]) points.push([s.x, s.y + h, s.z, 0.75]);
      else if (s.type === 'stake') for (const h of [0.5, 1.4, 2.3]) points.push([s.x, s.y + h, s.z, 0.4]);
      else if (KINDS[s.type].bed) for (const v of [-0.7, 0, 0.7]) points.push([s.x + bx * v, s.y + (s.type === 'bedroll' ? 0.15 : s.type === 'strawBed' ? 0.25 : 0.35), s.z + bz * v, 0.55]);
      else if (KINDS[s.type].stairs) for (const f of [0.125, 0.375, 0.625, 0.875]) points.push([s.x + bx * (f - 0.5) * STAIRS_LENGTH, s.y + STAIRS_RISE * f, s.z + bz * (f - 0.5) * STAIRS_LENGTH, 0.8]);
      else if (s.type === 'raft') for (const v of [-0.8, 0, 0.8]) points.push([s.x + bx * v, s.y + 0.3, s.z + bz * v, 1]);
      else if (s.type === 'canoe') for (const v of [-1.5, -0.5, 0.5, 1.5]) points.push([s.x + bx * v, s.y + 0.25, s.z + bz * v, 0.45]);
      else if (s.type === 'sailboat') for (const v of [-2.8, -1.6, -0.5, 0.6, 1.7, 2.8]) points.push([s.x + bx * v, s.y + 0.9, s.z + bz * v, Math.abs(v) > 2.5 ? 0.6 : 1.05]);
      else if (s.type === 'furnace') for (const h of [0.4, 1]) points.push([s.x, s.y + h, s.z, 0.75]);
      else if (s.type === 'dryingRack') for (const h of [0.5, 1.1]) points.push([s.x, s.y + h, s.z, 0.6]);
      else points.push([s.x, s.y + (s.type === 'chest' ? 0.35 : 0.25), s.z, s.type === 'campfire' ? 0.75 : 0.6]);
      for (const [cx, cy, cz, r] of points) {
        const ox = cx - origin.x, oy = cy - origin.y, oz = cz - origin.z;
        const t = ox * dir.x + oy * dir.y + oz * dir.z;
        if (t < 0 || t > reach + r) continue;
        const off = Math.sqrt(Math.max(0, ox * ox + oy * oy + oz * oz - t * t));
        if (off > r) continue;
        if (!best || t < best.distance) best = { structure: s, distance: t };
      }
      // (A blueprint: aimed at anywhere on the whole of it, ghost and all.)
      if (s.data?.bpOf && s.fullGeometry && s.mesh && !this.isBuilt(s)) {
        s.fullGeometry.boundingBox ?? s.fullGeometry.computeBoundingBox();
        s.mesh.updateMatrixWorld();
        const inv = (this._bpInv ??= new Matrix4()).copy(s.mesh.matrixWorld).invert();
        const ray = (this._bpRay ??= new Ray()).set(origin.clone(), dir.clone()).applyMatrix4(inv);
        const box = (this._bpBox ??= new Box3()).copy(s.fullGeometry.boundingBox), at = (this._bpHit ??= origin.clone());
        if (ray.intersectBox(box, at)) {
          const t = this._bpHit.applyMatrix4(s.mesh.matrixWorld).distanceTo(origin);
          if (t <= reach + 0.5 && (!best || t < best.distance)) best = { structure: s, distance: t };
        }
      }
    }
    return best;
  }

  /** The altar's stones: one lit in each socket whose trophy has been set (see RELICS). */
  showOffered(s) {
    s.stones?.forEach((m, k) => (m.visible = s.offered.includes(RELICS[k])));
  }

  /** Moves a structure (a raft being paddled). */
  move(s, x, y, z, rot) {
    Object.assign(s, { x, y, z, rot });
    s.mesh.position.set(x, y, z);
    s.mesh.rotation.y = rot;
  }

  // --- Saving ----------------------------------------------------------------------

  toJSON() {
    const r = (v) => +v.toFixed(2);
    return this.list.map((s) => ({
      type: s.type, x: r(s.x), y: r(s.y), z: r(s.z), rot: +s.rot.toFixed(3), lit: s.lit, fuel: Math.round(s.fuel), burnt: !!s.burnt,
      contents: s.contents?.slots, open: !!s.open, rise: s.rise, trophy: s.trophy, eggs: s.eggs, feathers: s.feathers, data: s.data, caught: s.type === 'fishTrap' ? s.caught || 0 : !!s.caught, jobs: s.jobs.map(({ stack, out, left, total, done }) => ({ stack, out, left, total, done })),
      tilt: s.tilt?.map((v) => +v.toFixed(3)) ?? null, len: s.len, path: s.path, ruinKey: s.ruinKey, crop: s.crop, growth: s.growth, watered: s.watered ? Math.round(s.watered) : 0, fed: s.fed ? Math.round(s.fed) : 0, upper: s.upper || undefined, stacked: s.stacked || undefined, offered: s.offered, read: s.read || undefined,
      ablaze: s.ablaze || undefined, char: s.char ? +s.char.toFixed(1) : undefined,
    }));
  }

  /**
   * A sign's words, painted on both faces of its board (dark letters on
   * the planks, as burnt in with a hot iron), wrapped to fit.
   */
  showSign(s) {
    const text = (s.data?.text ?? '').trim();
    if (s.signText === text) return;
    s.signText = text;
    for (const m of s.signFaces ?? []) (s.mesh.remove(m), m.material.map?.dispose(), m.material.dispose());
    s.signFaces = [];
    if (!text) return;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 284;
    const g = c.getContext('2d');
    g.fillStyle = '#9a7048';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < c.height; y += 36) g.fillRect(0, y, c.width, 2);
    g.fillStyle = '#2a1a10';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // (Wrapped to the board, the type as big as will fit.)
    let size = 64, lines;
    for (; size >= 22; size -= 4) {
      g.font = `bold ${size}px Georgia, serif`;
      lines = [];
      for (const para of text.split(/\n/)) {
        let line = '';
        for (const w of para.split(/\s+/)) {
          const t = line ? `${line} ${w}` : w;
          if (g.measureText(t).width > c.width - 40 && line) (lines.push(line), (line = w));
          else line = t;
        }
        lines.push(line);
      }
      if (lines.length * size * 1.15 < c.height - 30) break;
    }
    lines.forEach((l, k) => g.fillText(l, c.width / 2, c.height / 2 + (k - (lines.length - 1) / 2) * size * 1.15));
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    for (const side of [1, -1]) {
      const m = new Mesh((this.signPlane ??= new PlaneGeometry(0.86, 0.46)), new MeshLambertMaterial({ map: tex }));
      m.position.set(0, 1.25, 0.027 * side);
      if (side < 0) m.rotation.y = Math.PI;
      s.mesh.add(m);
      s.signFaces.push(m);
    }
  }

  /** A trophy rack: what's hung on it (s.trophy, an item id), shown. */
  showTrophy(s) {
    if (!s.trophyMesh) return;
    s.trophyMesh.visible = !!s.trophy;
    if (s.trophy) {
      s.trophyMesh.geometry = this.modelOf(s.trophy);
      // (Antlers and skulls mounted upright, facing out; a fish side-on along the board; pelts and the rest laid flat on it.)
      const upright = /Antlers$|Skull$|^bearClaws$/.test(s.trophy), fish = s.trophy === 'trophyFish';
      s.trophyMesh.rotation.set(upright ? 0.15 : fish ? 0 : -Math.PI / 2 + 0.25, fish ? Math.PI / 2 : 0, fish ? Math.PI / 2 : 0);
      s.trophyMesh.position.set(0, upright ? 1.45 : 1.25, upright ? 0.16 : 0.2);
      s.trophyMesh.scale.setScalar(fish ? 2.2 : 1.5);
    }
    this.onChange?.();
  }

  /** A structure's name online: what it is and where (they never move). */
  static key(s) {
    const r = (v) => (+(+v).toFixed(2)).toFixed(1); // (the same from a structure and from its record, rounded to centimetres)
    return `${s.type}:${r(s.x)}:${r(s.y)}:${r(s.z)}`;
  }

  /**
   * One structure as someone else has it (online: built, lit, opened,
   * worked at): made, or brought up to date. (Its record as in toJSON.)
   */
  apply(rec) {
    if (!KINDS[rec.type]) return;
    const key = Structures.key(rec);
    const s = this.list.find((o) => Structures.key(o) === key);
    const quiet = this.onChange;
    this.onChange = null;
    try {
      if (!s) {
        this.#fireFrom(rec, this.build({ type: rec.type, x: rec.x, y: rec.y, z: rec.z, rot: rec.rot, tilt: rec.tilt }, { lit: rec.lit, fuel: rec.fuel, burnt: rec.burnt, contents: rec.contents, open: rec.open, caught: rec.caught, jobs: rec.jobs ?? [], len: rec.len, path: rec.path, ruinKey: rec.ruinKey, crop: rec.crop ?? null, growth: rec.growth ?? 0, watered: rec.watered ?? 0, fed: rec.fed ?? 0, rise: rec.rise, trophy: rec.trophy, eggs: rec.eggs ?? 0, feathers: rec.feathers ?? 0, data: rec.data ? { ...rec.data } : undefined }));
        return;
      }
      this.#fireFrom(rec, s);
      s.fuel = rec.fuel;
      s.burnt = rec.burnt;
      if (rec.lit && !s.lit) this.light(s);
      else if (!rec.lit && s.lit) (s.lit = false), this.#douse(s);
      s.fuel = rec.fuel;
      if (s.door && !!rec.open !== !!s.open) {
        s.open = !!rec.open;
        s.door.rotation.y = s.open ? -Math.PI / 2 : 0;
      }
      if (s.contents && rec.contents) rec.contents.forEach((st, i) => (s.contents.slots[i] = st)), this.onContents?.(s);
      s.jobs = (rec.jobs ?? []).map((j) => ({ ...j }));
      this.#showJobs(s);
      s.caught = s.type === 'fishTrap' ? rec.caught || 0 : !!rec.caught;
      if (s.catchMesh) s.catchMesh.visible = !!s.caught;
      if (rec.data) s.data = { ...rec.data };
      if (s.data?.bpOf && !this.flying?.some((f) => f.s === s)) this.#showBlueprint(s);
      if (s.type === 'banner' && s.body) s.body.geometry = this.#bannerGeo(s.data);
      if (s.type === 'sign') this.showSign(s);
      if (s.type === 'flag' && s.body) (s.body.geometry = this.#flagGeo(s.data), this.showFlag(s));
      if (s.type === 'plot') {
        s.crop = rec.crop ?? null;
        s.growth = rec.growth ?? 0;
        s.watered = rec.watered ?? 0;
        s.fed = rec.fed ?? 0;
        this.#showCrop(s);
      }
    } finally {
      this.onChange = quiet;
    }
  }

  // (How burnt it is and whether it's burning, from a record: saved, or someone else's online.)
  #fireFrom(rec, s) {
    if (!s) return;
    if (rec.char !== undefined || s.char) s.char = rec.char ?? 0;
    this.#charLook(s);
    if (rec.ablaze && !s.ablaze) this.catchFire(s, true);
    else if (!rec.ablaze && s.ablaze) (s.ablaze = false), this.#unblaze(s);
  }

  /** Takes down a structure by its key (someone else did, online). */
  removeKey(key) {
    const s = this.list.find((o) => Structures.key(o) === key);
    if (!s) return;
    const quiet = this.onChange;
    this.onChange = null;
    this.remove(s);
    this.onChange = quiet;
  }

  load(list) {
    for (const s of [...this.list]) this.remove(s);
    const quiet = this.onChange;
    this.onChange = null;
    for (const s of list ?? []) {
      if (!KINDS[s.type]) continue;
      this.#fireFrom(s, this.build({ type: s.type, x: s.x, y: s.y, z: s.z, rot: s.rot, tilt: s.tilt }, { lit: s.lit, fuel: s.fuel, burnt: s.burnt, contents: s.contents, open: s.open, caught: s.caught, jobs: s.jobs ?? [], len: s.len, path: s.path, ruinKey: s.ruinKey, crop: s.crop ?? null, growth: s.growth ?? 0, watered: s.watered ?? 0, fed: s.fed ?? 0, upper: !!s.upper, stacked: s.stacked, offered: s.offered, read: s.read, rise: s.rise, trophy: s.trophy, eggs: s.eggs ?? 0, feathers: s.feathers ?? 0, data: s.data ? { ...s.data } : undefined }));
    }
    this.onChange = quiet;
  }

  /**
   * How sheltered (x, y, z) is: `roof` (1 under a roof), `walls` (how much
   * of the way round, 0..1, walls and shut gates close it in, within 7 m).
   */
  /**
   * The top of a floor at (x, z), or null if there's none: what you stand on
   * there (from `feetY`, if it's not far over your head).
   */
  /** Whether (x, z) is under a roof or on a floor (for the lying snow: none there). */
  snowShelterAt(x, z) {
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      const k = KINDS[s.type];
      if (!(k.roof || k.floor) || Math.abs(s.x - x) > 3.4 || Math.abs(s.z - z) > 3.4) continue;
      const ox = x - s.x, oz = z - s.z, u = ox * Math.cos(s.rot) - oz * Math.sin(s.rot), v = ox * Math.sin(s.rot) + oz * Math.cos(s.rot);
      if (Math.abs(u) < FLOOR_SIZE / 2 + 0.9 && Math.abs(v) < FLOOR_SIZE / 2 + 0.9) return true;
    }
    return false;
  }

  floorTop(x, z, feetY = Infinity) {
    let top = null;
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      const k = KINDS[s.type];
      if (k.bridge) {
        // (A bridge: along its length, its deck, sagging in the middle if it's a rope one.)
        const len = s.len ?? 6;
        if (!this.isBuilt(s)) continue;
        if (Math.abs(s.x - x) > len + 2 || Math.abs(s.z - z) > len + 2) continue;
        const ox = x - s.x, oz = z - s.z, u = ox * Math.cos(s.rot) - oz * Math.sin(s.rot), v = ox * Math.sin(s.rot) + oz * Math.cos(s.rot);
        if (Math.abs(u) > BRIDGE_WIDTH / 2 + 0.1 || v < -0.4 || v > len + 0.4) continue;
        const f = Math.min(1, Math.max(0, v / len));
        const t = s.y + (s.rise ?? 0) * f - bridgeSag(k.bridge, len) * Math.sin(Math.PI * f) + 0.03;
        if (t > feetY + 0.7) continue;
        if (top === null || t > top) top = t;
        continue;
      }
      if (k.dock) {
        // (A dock: its deck, out over the water, once it's laid.)
        if (Math.abs(s.x - x) > 10 || Math.abs(s.z - z) > 10 || (s.data?.stage ?? 9) < 2) continue;
        const ox = x - s.x, oz = z - s.z, u = ox * Math.cos(s.rot) - oz * Math.sin(s.rot), v = ox * Math.sin(s.rot) + oz * Math.cos(s.rot);
        if (Math.abs(u) > 1.25 || v < -0.3 || v > 8.1) continue;
        const t = s.y + 0.23;
        if (t > feetY + 0.7) continue;
        if (top === null || t > top) top = t;
        continue;
      }
      if (!(k.floor || k.stairs || k.roof || k.steps) || Math.abs(s.x - x) > 3 || Math.abs(s.z - z) > 3) continue;
      const ox = x - s.x, oz = z - s.z, c = Math.cos(s.rot), sn = Math.sin(s.rot);
      const u = ox * c - oz * sn, v = ox * sn + oz * c;
      let t;
      if (k.steps) {
        // (A step or two: up its treads to the floor.)
        if (Math.abs(u) > 0.7 || v < -0.5 || v > 0.5) continue;
        const n = (s.len ?? 0.6) > 0.38 ? 2 : 1, rise = s.len ?? 0.6;
        t = s.y + (rise * Math.min(n, Math.floor(((v + 0.45) / 0.9) * n) + 1)) / n;
        if (t > feetY + 0.7) continue;
        if (top === null || t > top) top = t;
        continue;
      }
      if (k.roof) {
        // (A roof: stood on, its boards or its slope, out to the edge of its overhang.)
        const h = FLOOR_SIZE / 2, over = 0.28;
        if (Math.abs(u) > h + over || Math.abs(v) > h + over) continue;
        t = k.flat ? s.y + 0.22 : s.y + 0.3 + (Math.min(h + over, Math.max(-h - over, v)) + h) * (ROOF_RISE / FLOOR_SIZE);
        if (t > feetY + 0.7) continue;
        if (top === null || t > top) top = t;
        continue;
      }
      if (k.stairs) {
        // (Up the flight: from its foot to the top of the walls at its head.)
        if (Math.abs(u) > STAIRS_WIDTH / 2 + 0.05 || Math.abs(v) > STAIRS_LENGTH / 2 + 0.05) continue;
        t = s.y + STAIRS_RISE * Math.min(1, Math.max(0, (v + STAIRS_LENGTH / 2) / STAIRS_LENGTH));
        if (t > feetY + 0.7) continue;
        if (top === null || t > top) top = t;
        continue;
      }
      if (Math.abs(u) > FLOOR_SIZE / 2 + 0.05 || Math.abs(v) > FLOOR_SIZE / 2 + 0.05) continue;
      // (Its trapdoor open: nothing to stand on over the opening.)
      if (k.hatch && s.open && Math.abs(u - HATCH.u) < HATCH.hu && Math.abs(v - HATCH.v) < HATCH.hv) continue;
      t = s.y + FLOOR_TOP;
      if (t > feetY + 0.7) continue;
      if (top === null || t > top) top = t;
    }
    return top;
  }

  /** What a footstep at (x, z) lands on, if it's something built (a floor, stairs) right under your feet: 'wood' or 'rock', or null. */
  surfaceKind(x, z, feetY) {
    const top = this.floorTop(x, z, feetY);
    if (top === null || Math.abs(top - feetY) > 0.35) return null;
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      const k = KINDS[s.type];
      if (k.bridge && Math.hypot(s.x - x, s.z - z) < (s.len ?? 6) + 1) return 'wood';
      if (k.dock && Math.hypot(s.x - x, s.z - z) < 9) return 'wood';
      if (!(k.floor || k.stairs) || Math.abs(s.x - x) > 3 || Math.abs(s.z - z) > 3) continue;
      return k.stone ? 'rock' : 'wood';
    }
    return null;
  }

  shelterAt(x, y, z) {
    let roof = 0;
    const lines = [];
    for (const s of this.list) {
      if (s.data?.bpOf && (s.data.bp ?? 0) < s.data.bpOf) continue; // (a blueprint still going up: nothing to stand on, bump into or shelter under yet)
      if (Math.abs(s.x - x) > 9 || Math.abs(s.z - z) > 9) continue;
      const k = KINDS[s.type];
      if (k.posts || k.roof) {
        const ox = x - s.x, oz = z - s.z, c = Math.cos(s.rot), sn = Math.sin(s.rot);
        const u = ox * c - oz * sn, v = ox * sn + oz * c;
        const [hu, hv] = k.shelter ?? [ROOF_SIZE / 2 + 0.3, ROOF_SIZE / 2 + 0.3];
        if (Math.abs(u) < hu && Math.abs(v) < hv && (k.roof ? y < s.y + ROOF_RISE && y > s.y - 4.5 : y > s.y - 1 && y < s.y + 3.6)) roof = 1;
      } else if (k.line === 'wall' && !(k.door && s.open)) {
        const ax = Math.cos(s.rot), az = -Math.sin(s.rot);
        lines.push([s.x - (ax * k.len) / 2, s.z - (az * k.len) / 2, s.x + (ax * k.len) / 2, s.z + (az * k.len) / 2]);
      }
    }
    let shut = 0;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2, dx = Math.sin(a) * 7, dz = Math.cos(a) * 7;
      if (lines.some(([x1, z1, x2, z2]) => {
        const ex = x2 - x1, ez = z2 - z1, den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-6) return false;
        const t = ((x1 - x) * ez - (z1 - z) * ex) / den, u = ((x1 - x) * dz - (z1 - z) * dx) / den;
        return t > 0 && t < 1 && u > -0.05 && u < 1.05;
      })) shut++;
    }
    return { roof, walls: shut / 12 };
  }

  /** The nearest of `type` built within `r` of (x, z), or null. */
  nearest(type, x, z, r) {
    let best = null, bd = r;
    for (const s of this.list) {
      if (s.type !== type) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bd) (bd = d), (best = s);
    }
    return best;
  }

  /** Where the nearest lit fire is to (x, z) and how far: for its crackle. */
  nearestFire(x, z) {
    let best = null;
    for (const s of this.list) {
      if (!KINDS[s.type].fire || !s.lit) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (!best || d < best.d) best = { s, d };
    }
    return best;
  }

  /** Bellows fitted to a furnace (see Game: iron and steel want them): set on its side, the nozzle into the fire. */
  fitBellows(s, mesh = s.mesh) {
    s.data = { ...(s.data ?? {}), bellows: true };
    if (!mesh || mesh.getObjectByName('bellows')) return;
    const b = new Mesh(this.models.bellows ??= bellowsModel(), this.material);
    b.name = 'bellows';
    b.position.set(-0.58, 0, 0);
    b.castShadow = true;
    mesh.add(b);
  }

  /** Whether `s` is a fire (campfire or furnace). */
  isFire(s) {
    return !!KINDS[s?.type]?.fire;
  }
}
