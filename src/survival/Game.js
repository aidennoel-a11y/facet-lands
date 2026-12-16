import { createFlame } from '../items/flame.js';
import { difficulty, pressure } from '../settings.js';
import { mulberry32 } from '../noise/random.js';
import { keyOf } from '../keys.js';
import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Line, LineBasicMaterial, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry, Quaternion, Vector3 } from 'three';
import { seasonUniforms } from '../render/Seasons.js';
import { LEAF_GEOMETRIES, treeGeometry } from '../world/trees.js';
import { Felling } from './Felling.js';
import { GroundItems } from './GroundItems.js';
import { Hud } from './Hud.js';
import { Inventory } from './Inventory.js';
import { BLADES, BLUEPRINT_MATS, GRINDS, ITEMS, RECIPES, RELICS, TIERS, stackOf, weightOf, tierOf, usesText } from './items.js';
import { bobberModel, bowModel, ladderLean, pailModel } from './models.js';
import { Structures } from './Structures.js';
import { Survival } from './Survival.js';
import { TreeFinds } from './TreeFinds.js';
import { Stats } from './Stats.js';
import { Progress, SKILLS } from './Progress.js';
import { STEPS, rollAmbitions, ambition } from './Guide.js';
import { EQUINE, Wildlife } from '../wildlife/Wildlife.js';
import { LANDMARKS, FOUND_KINDS } from '../world/landmarkSites.js';

/** Your longest survival life yet, in days (kept in this browser): records `days`, returns the longest. */
export function recordRun(days) {
  let best = longestRun();
  if (days > best) {
    best = days;
    try {
      localStorage.setItem('facet-lands:longest', String(best));
    } catch {
      // (No storage: it isn't remembered.)
    }
  }
  return best;
}
export function longestRun() {
  try {
    return Math.max(0, parseInt(localStorage.getItem('facet-lands:longest') ?? '0', 10) || 0);
  } catch {
    return 0;
  }
}

const rnd = (a, b) => a + Math.random() * (b - a);
const v = new Vector3(), dir = new Vector3(), q = new Quaternion(), FORWARD = new Vector3(0, 0, 1);

// How far you can reach, on foot.
const REACH = 3;
const QUIVERED = new Set(['arrow', 'poisonArrow', 'fireArrow', 'bolt', 'poisonBolt']);
const ARROWS = ['arrow', 'poisonArrow', 'fireArrow'];
const WORN_SLOT = { coat: 'worn', armour: 'armour', back: 'back', head: 'head', hands: 'hands', feet: 'feet' }; // (where each kind of thing worn goes: see Inventory)
const CACTI = new Set(['smallCactus', 'ocotillo']); // (bushes, but no vines on them)
const FRUIT = { raspberryBush: 'berries', blueberryBush: 'berries', appleTree: 'apple' };
const NAMES = {
  deer: 'deer', elk: 'elk', moose: 'moose', bison: 'bison', blackBear: 'black bear', grizzly: 'grizzly bear', wolf: 'wolf', wolfPup: 'wolf pup', coyote: 'coyote', fox: 'fox', beaver: 'beaver',
  rabbit: 'rabbit', hare: 'hare', sheep: 'sheep', boar: 'boar', cougar: 'cougar', turkey: 'turkey', duck: 'duck', snake: 'rattlesnake',
  tiger: 'tiger', jaguar: 'jaguar', monkey: 'monkey', panther: 'black panther', panda: 'giant panda', crocodile: 'crocodile', mountainGoat: 'mountain goat',
  songbird: 'bird', starling: 'starling', crow: 'crow', gull: 'gull', hawk: 'hawk',
  lion: 'lion', hyena: 'hyena', elephant: 'elephant', hippo: 'hippo', camel: 'camel', scorpion: 'scorpion', crab: 'crab', seaTurtle: 'sea turtle', seal: 'seal', salamander: 'giant salamander', python: 'python', bat: 'bat', eagle: 'eagle',
  horse: 'horse', donkey: 'donkey', mule: 'mule', vulture: 'vulture', goat: 'goat',
};
const ATTACKERS = { wolf: 'a wolf', grizzly: 'a grizzly bear', blackBear: 'a black bear', cougar: 'a cougar', moose: 'a moose', boar: 'a wild boar', elk: 'a bull elk', deer: 'a buck', bison: 'a bison', snake: 'a rattlesnake', tiger: 'a tiger', jaguar: 'a jaguar', panther: 'a black panther', crocodile: 'a crocodile', panda: 'a giant panda', mountainGoat: 'a mountain goat', lion: 'a lion', hyena: 'a hyena', elephant: 'an elephant', hippo: 'a hippo', camel: 'a camel', scorpion: 'a scorpion', python: 'a python' };
const AXES = { axe: 1, bronzeAxe: 1.5, steelAxe: 2, forgedAxe: 3 };
const PICKS = { pickaxe: 1, bronzePickaxe: 1.3, steelPickaxe: 1.6, forgedPickaxe: 2.2, tuskPickaxe: 3, starPickaxe: 3.6 };
const SPEARS = new Set(['harpoon', 'spear', 'obsidianSpear', 'bronzeSpear', 'steelSpear', 'forgedSpear']);
const CLUBS = new Set(['club', 'mace', 'warHammer']);
const SWORDS = new Set(['sword', 'fangSword', 'oldSword', 'starBlade', 'bronzeSword']);
const BOWS = new Set(['bow', 'antlerBow', 'longbow']);
// (How long a bow takes to draw full, seconds: a longbow's slower.)
const drawTime = (id) => ITEMS[id]?.draw ?? 0.9;
// (Torches: the plain one, and the coal torch: brighter, further, the one for the caves.)
const TORCHES = new Set(['torch', 'coalTorch']);
// What a horse (a donkey, a mule) will come to you for, and eat.
const HORSE_FOOD = { apple: 25, carrot: 25, wheat: 20, corn: 20, berries: 10 };
// How much each carries in its packs (a donkey and a mule more than a horse:
// what they're for), and how fast a mule goes, ridden (steadier, not so quick).
const FOWL_FOOD = new Set(['wheat', 'seedWheat', 'seedCorn', 'corn']);
const PACK_SLOTS = { horse: 8, donkey: 14, mule: 16 };
const RIDE = { horse: { walk: 1.5, trot: 5, gallop: 14, great: 16, tire: 1 }, mule: { walk: 1.4, trot: 4.5, gallop: 11.5, great: 12.5, tire: 0.6 } };
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const UP = new Vector3(0, 1, 0);
// How far into a creature each goes (its point: along +z from its middle), and how deep it wounds.
const SHOTS = { spear: { tip: 1.16, bury: 0.3 }, arrow: { tip: 0.42, bury: 0.16, sharp: 1 }, bolt: { tip: 0.27, bury: 0.14, sharp: 2 } };
const LIGHTERS = new Set(['flintSteel', 'fineFlintSteel']);
const VEG = ['berries', 'mushroom', 'apple'];
const MEATS = ['rawMeat', 'cookedMeat', 'rawFowl', 'rawFish', 'cookedFish'];
// What you can catch: its name, how heavy (kg, the most of it rare), how hard it fights.
// What's laid from one point to another, two clicks: the near end, then
// the far (see #spanPlan). Its reach (m), how steep it may be, and what
// it takes for its length ([item, metres each]) beyond the kit in hand.
// "3 logs", "1 rope", "6 small rocks".
const countOf = (id, n) => {
  const name = ITEMS[id]?.name.toLowerCase() ?? id;
  return `${n} ${n > 1 && !/s$/.test(name) ? name.replace(/^(.*?)( of .*)?$/, (m, a, b) => `${a}s${b ?? ''}`) : name}`;
};

const SPANS = {
  logBridge: { max: 18, steep: 0.35, per: [['log', 2.5]], name: 'log bridge' },
  ropeBridge: { max: 36, steep: 0.35, per: [['rope', 4], ['stick', 1]], name: 'rope bridge' },
  stoneRoad: { max: 30, min: 2, steep: 0.35, per: [['rock', 0.25]], tool: ['forgedPickaxe', 'tuskPickaxe'], name: 'stone road', drape: true },
  zipLine: { max: 120, min: 12, drop: 3, steep: 0.6, per: [['rope', 5]], name: 'zip line' },
  ditch: { max: 40, min: 2, steep: 0.25, per: [], tool: ['hoe'], name: 'ditch', drape: true, water: true },
};

export const FISH_KINDS = Object.fromEntries(Object.entries({
  brookTrout: ['Brook trout', 0.2, 1.5, 0.7], rainbowTrout: ['Rainbow trout', 0.3, 3.5, 0.9], steelhead: ['Steelhead', 2, 9, 1.4], salmon: ['Chinook salmon', 3, 20, 1.6],
  lakeTrout: ['Lake trout', 1, 12, 1.1], pike: ['Northern pike', 1, 11, 1.3], perch: ['Yellow perch', 0.1, 0.8, 0.5], bluegill: ['Bluegill', 0.1, 0.6, 0.5],
  largemouth: ['Largemouth bass', 0.5, 5, 1.0], smallmouth: ['Smallmouth bass', 0.4, 3.5, 1.1], carp: ['Carp', 1, 14, 1.2], catfish: ['Channel catfish', 1, 15, 1.3], gar: ['Longnose gar', 1, 10, 1.2],
  striper: ['Striped bass', 2, 18, 1.4], mackerel: ['Mackerel', 0.3, 2, 0.9], cod: ['Cod', 1, 15, 1.1], snapper: ['Red snapper', 1, 10, 1.2], redfish: ['Redfish', 1, 12, 1.3],
  blind: ['Blind cave fish', 0.05, 0.4, 0.4, 'blindFish'],
}).map(([id, [name, min, max, pull, item]]) => [id, { id, name, min, max, pull, item }]));
// How long things take: meat on the fire a minute; ore in the furnace half
// a minute; meat on the drying rack three; a waterskin coming to the boil.
const TIMES = { cook: 60, smelt: 30, dry: 180, boil: 20, stew: 60, tan: 240, char: 20, steel: 45, smoke: 150 };
// What's left in the chests in the ruins: [id, least, most, chance] (in a
// chest up the tower, the better things more likely).
// (A steady number 0..1 from a whole number: the old maps' marks.)
const hashOf = (n) => ((Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;
const RUIN_LOOT = [
  ['arrow', 4, 10, 0.4], ['bandage', 2, 3, 0.35], ['rope', 1, 2, 0.3], ['coal', 2, 5, 0.35], ['ironBar', 1, 3, 0.35], ['flint', 2, 3, 0.3],
  ['jerky', 2, 4, 0.35], ['torch', 2, 3, 0.3], ['seedWheat', 2, 4, 0.15], ['seedCarrot', 2, 4, 0.15], ['crystal', 1, 2, 0.15],
  ['goldBar', 1, 2, 0.15], ['steelBar', 1, 2, 0.12], ['bolt', 4, 8, 0.1], ['coalTorch', 2, 3, 0.15], ['smokedMeat', 2, 3, 0.15],
];
const RUIN_RARE = [['oldMap', 0.4, 0.5], ['oldSword', 0.06, 0.25], ['forgedPickaxe', 0.04, 0.1], ['steelArmour', 0.02, 0.08]];
// What a ripe crop gives.
const HARVEST = { pumpkin: [['pumpkin', 2], ['seedPumpkin', 2]], wheat: [['wheat', 3], ['seedWheat', 2]], corn: [['corn', 2], ['seedCorn', 2]], potato: [['potato', 4], ['seedPotato', 1]], carrot: [['carrot', 3], ['seedCarrot', 2]] };
// Past this much in your pack (kg) you slow down; past twice it, you can't run.
const LOAD = 55;
// The workbenches by level (see craft).
const BENCH_NAMES = { 1: 'workbench (or better)', 2: "carpenter's bench (or better)", 3: "master's bench" };

/** What you start with (for testing: the makings of most things; Z has the rest). */
export const TEST_KIT = [['axe', 1], ['spear', 1], ['flintSteel', 1], ['bow', 1], ['arrow', 10], ['log', 3], ['vine', 10], ['campfire', 1], ['cookedMeat', 10]];

/**
 * The game of staying alive, on foot: your pack (the hotbar), your health,
 * hunger, thirst, warmth and energy, what you can do with what's in front
 * of you, crafting, building, felling, mining, hunting, fishing, and the
 * world remembering it all.
 *
 * Keys (walking): click to use what's in your hand (chop, mine, stab, eat,
 * light a fire, put meat on it, set something down; hold with a bow to draw
 * it), right-click to throw a spear (or the same as Q otherwise), Q to pick
 * up, pick fruit, drink or fill a waterskin, butcher, open a chest, open a
 * gate, sleep, board a raft, take what's cooked; Shift+Q to take something
 * you built back down; R to drop one (Shift+R the stack), E for what you carry, Tab to craft, Z
 * for every item (testing), C / Ctrl to crouch.
 */
const handDir = new Vector3(); // (scratch: see the hand's sway)

export class Game {
  /**
   * @param o { scene, camera, controls, chunks, trees, rocks, mushrooms, fish,
   *            torches, wildlife, sound, hudRoot, config, generator(),
   *            waterAt(x, z), groundAt(x, z, fromY), solidHit(origin, dir,
   *            reach), ignite(x, y, z), sleep() (on to the morning) }
   */
  constructor(o) {
    Object.assign(this, o);
    this.inventory = new Inventory(15, 9); // (nine slots; six more with a backpack)
    // (A quiver: three times as many arrows or bolts to a slot.)
    this.wildlife.makeBags = (n = 8) => new Inventory(n); // (a horse's saddlebags, a donkey's packs, brought back from a save)
    this.inventory.stackBonus = (id) => (QUIVERED.has(id) && this.inventory.slots.some((s) => s?.id === 'quiver') ? 3 : 1);
    this.progress = new Set(); // what's opened tiers of the crafting tree (see unlocked)
    this.treeFinds = new TreeFinds(this.scene, this.trees); // (birds' nests and wild bees' nests up in the trees)
    this.treeFinds.onSting = () => {
      this.survival.hurt((2 + Math.random() * 2.5) * (this.inventory.hands ? 0.6 : 1) * (this.inventory.head ? 0.7 : 1), 'bee stings');
      this.survival.hurtFlash = Math.max(this.survival.hurtFlash ?? 0, 0.5);
    };
    this.record = new Progress(); // (your skills, and what you've achieved, this life)
    this.stats = new Stats(); // (how far, how many, how high: this life and every life, see Stats)
    this.survival = new Survival();
    this.hud = new Hud(o.hudRoot);
    this.hud.stats = this.stats;
    Object.defineProperty(this.hud, 'spawners', { get: () => this.mode === 'testing' }); // (the animal spawners: for testing only)
    this.items = new GroundItems(o.scene, o.config);
    this.structures = new Structures(o.scene, (id) => this.items.model(id));
    this.structures.underground = (x, y, z) => y < this.generator().getHeight(x, z) - 3; // (a fire in a cave: see Structures.update)
    this.structures.onDone = (s, out) => {
      const d = Math.hypot(s.x - this.camera.position.x, s.z - this.camera.position.z);
      if (d < 30) this.hotbar?.flash(`${ITEMS[out.id].name} ready at the ${ITEMS[s.type].name.toLowerCase()}`);
    };
    this.felling = new Felling(o.scene, o.trees, this.items);
    this.inventory.onBreak = (id) => this.#toolBroke(id);
    this.treeFinds.felling = this.felling; // (a struck tree rocks its nests with it)
    // (What grows in an orchard planting: the same trees and bushes as the wild ones, at its size.)
    // (A water mill's wheel: turned by running water just off its side.)
    this.structures.flowAt = (s) => {
      let best = 0;
      for (const d of [2, 2.8, 3.6]) {
        const x = s.x + Math.cos(s.rot) * d, z = s.z - Math.sin(s.rot) * d, w = this.waterAt?.(x, z);
        if (w && w.speed > 0.2 && !w.frozen) best = Math.max(best, Math.min(1, 0.35 + w.speed * 0.4));
      }
      return best;
    };
    this.structures.plantModel = (type, size) => {
      const g = new Group(), m = new Matrix4().makeScale(size, size, size);
      for (const [geo, mat] of [[treeGeometry(type, this.trees.bare), this.trees.material], [this.trees.bare ? null : LEAF_GEOMETRIES[type], this.trees.leafMaterial]]) {
        if (!geo) continue;
        const mesh = new InstancedMesh(geo, mat, 1);
        mesh.setMatrixAt(0, m);
        mesh.castShadow = true;
        mesh.frustumCulled = false;
        g.add(mesh);
      }
      return g;
    };
    this.flying = []; // spears and arrows in flight: { kind, mesh, pos, vel, stack, life }
    this.ghosts = []; // (online: the others' in flight, only to be seen: see ghostShot)
    this.harvested = new Map(); // tree key -> time picked (the fruit comes again after a while)
    this.time = 0;
    this.ruinChests = new Set(); // (the ruins' chests set out already: see ruinChest)
    this.crownTaken = false; // (the last king's crown, off his head: see ruinChest)
    this.crownOut = false;
    this.ruinsSeen = new Set(); // (the ruins you've been to)
    this.explored = new Set(); // ("cx,cz": the chunks you've been near, the 5 x 5 round you: all the survival map shows)
    // The Royal Keep: its gate opened (all the trophies set in its altar), its heart reached, what the old maps have told of it.
    this.keep = { open: false, won: false, clues: 0, mark: null };
    this.territories = [];
    this.guide = { step: 0, ambitions: [] };
    this.waypoint = null; // (where an old map showed ruins: { x, z, key })
    this.cooldown = 0;
    this.pending = []; // blows landing a moment after the swing: { time, fn }
    this.lastHeat = { wait: 0, heat: 0, seasonality: 0 };
    this.dirty = false;
    this.saveWait = 10;
    this.seed = null;
    this.mode = 'testing'; // or 'creative' or 'survival' (see StartMenu)
    this.saveKey = null; // the world's save (none for a testing world)
    this.spawn = null;
    this.drawing = null; // a bow being drawn: { since }
    this.line = null; // a fishing line out
    this.riding = null; // the raft you're on
    this.mount = null; // the horse you're on
    this.sleeping = null;
    this.snareWait = 1;
    this.age = 0; // (game days this life has lasted: see passDays)
    this.online = () => false; // (playing online? set by main)
    this.onDeath = null; // (survival: told first, before the death screen; see #die)
    this.onLeave = null; // (the death screen's way back to the menu)
    this.onNewLife = null; // (online: a new life starts at the world's start)
    this.clock = null; // (the world's time of day and season, to save and restore: set by main)
    this.structures.onChange = () => (this.dirty = true);
    this.#heldModel();
    this.#bind();
  }

  get walking() {
    return this.controls.mode === 'walk';
  }

  /**
   * Boats left moored or drifting, not only the one you're in: each riding
   * the water as it is now (the tide in or out), lifted and dropped by the
   * swell and pitching and rolling on it, each a little out of time with
   * the next; on a river or a pond, just a gentle rocking.
   */
  #bobBoats() {
    const cam = this.camera.position, t = this.time;
    for (const s of this.structures.list) {
      const k = this.structures.kindOf?.(s.type);
      if (!(s.type === 'raft' || s.type === 'canoe' || s.type === 'sailboat') || s === this.riding || !s.mesh) continue;
      if (Math.abs(s.x - cam.x) > 220 || Math.abs(s.z - cam.z) > 220) continue;
      const w = this.waterAt(s.x, s.z);
      if (!w) continue;
      void k;
      const sink = s.type === 'sailboat' ? 0.05 : s.type === 'canoe' ? -0.05 : 0.12, ph = s.id * 1.7;
      const wave = w.lake && this.waveAt ? this.waveAt(s.x, s.z) : { y: Math.sin(t * 1.3 + ph) * 0.035, nx: Math.sin(t * 0.9 + ph) * 0.03, nz: Math.cos(t * 1.1 + ph) * 0.03 };
      const fx = Math.sin(s.rot), fz = Math.cos(s.rot), size = s.type === 'sailboat' ? 0.5 : 0.8;
      s.mesh.position.y = w.level - sink + wave.y + Math.sin(t * 0.8 + ph) * 0.02;
      s.mesh.rotation.order = 'YXZ';
      s.mesh.rotation.x = Math.atan(fx * wave.nx + fz * wave.nz) * size + Math.sin(t * 0.7 + ph) * 0.012;
      s.mesh.rotation.z = -Math.atan(fz * wave.nx - fx * wave.nz) * size + Math.sin(t * 0.55 + ph * 1.3) * 0.02;
    }
  }

  /** On foot or flying (creative): either way, you can use what's in your hand and build. */
  get acting() {
    return this.controls.mode === 'walk' || this.controls.mode === 'fly';
  }

  /** Starts you afresh: full health, and (but in survival) the test kit. */
  newLife() {
    this.age = 0;
    // (The first steps from the start, and three ambitions for this life: see Guide.js.)
    this.guide = { step: 0, ambitions: rollAmbitions((Date.now() ^ (Math.random() * 1e9)) >>> 0) };
    this.beastsDown = [];
    this.record.reset();
    this.stats.reset();
    this.dead = false;
    this.grime = 0;
    this.survival.reset();
    this.inventory.clear();
    if (this.mode !== 'survival') for (const [id, n] of TEST_KIT) this.inventory.add(Inventory.stack(id, n));
    // (A world set to start you with a few tools.)
    else if (this.worldOpts?.kit) for (const [id, n] of [['axe', 1], ['spear', 1], ['flintSteel', 1], ['waterskin', 1], ['cookedMeat', 3]]) this.inventory.add(Inventory.stack(id, n));
    this.hud.alive();
    this.controls.frozen = false;
  }

  // --- The world remembering what you've done ------------------------------------

  /**
   * Starts on a world: `key` names its save (see StartMenu), or null for a
   * world that's never saved (testing): fresh each time.
   */
  loadWorld(seed, key = this.saveKey ?? null) {
    this.seed = seed;
    this.saveKey = key;
    this.items.clear();
    this.felling.clear();
    this.trees.removed.clear();
    this.rocks?.removed.clear();
    this.mushrooms?.taken.clear();
    this.harvested.clear();
    this.pickedAt?.clear();
    for (const v of seasonUniforms.uPicked.value) v.set(1e9, 1e9);
    this.#getOff();
    let saved = null;
    try {
      saved = key ? JSON.parse(localStorage.getItem(`facet-lands:survival:${key}`) || 'null') : null;
    } catch {
      saved = null;
    }
    for (const k of saved?.taken ?? []) this.items.taken.add(k);
    for (const k of saved?.felled ?? []) this.trees.removed.add(k);
    for (const k of saved?.broken ?? []) this.rocks?.removed.add(k);
    this.treeFinds.load(saved?.finds);
    this.worldDays = saved?.worldDays ?? 0;
    this.stormPaths = Array.isArray(saved?.stormPaths) ? saved.stormPaths : []; // (tornadoes' tracks: [x, z, r, day], see main's wreck)
    for (const k of saved?.mushrooms ?? []) this.mushrooms?.taken.add(k);
    this.felling.loadStumps(saved?.stumps);
    this.loadBurns?.(saved?.burns ?? []);
    this.loadCut?.(saved?.cut ?? []);
    if (this.shrooms) {
      this.shrooms.cut.clear();
      for (const k of saved?.shrooms ?? []) this.shrooms.cut.add(k);
    }
    this.digging?.load(saved?.digs ?? []);
    this.digging?.tunnels?.load(saved?.tunnels ?? []);
    this.waterSim?.load(saved?.water ?? []);
    if (this.eggs) {
      this.eggs.burnt.clear();
      for (const k of saved?.eggs ?? []) this.eggs.burnt.add(k);
      this.eggs.websBurnt.clear();
      for (const k of saved?.webs ?? []) this.eggs.websBurnt.add(k);
    }
    this.ruinChests = new Set(saved?.ruins?.chests ?? []);
    this.crownTaken = !!saved?.ruins?.crown;
    this.crownOut = false;
    this.ruinsSeen = new Set(saved?.ruins?.seen ?? []);
    this.explored = new Set(saved?.explored ?? []);
    this.landmarksFound = new Set(saved?.landmarks?.found ?? []); // (the landmarks' keys: found, by you or, online, another)
    // (Your journal: the kinds of country you've been in, the creatures you've seen, by the day each was first.)
    this.journal = { places: new Map(saved?.journal?.places ?? []), animals: new Map(saved?.journal?.animals ?? []) };
    this.landmarkHints = new Set(saved?.landmarks?.hints ?? []); // (those the standing stones showed you)
    this.keep = { open: false, won: false, clues: 0, mark: null, ...(saved?.keep ?? {}) };
    this.territories = saved?.territories ?? []; // (the great beasts' grounds marked on your map: see #readMural)
    this.onKeep?.(this.keep.open);
    this.waypoint = saved?.ruins?.waypoint ?? null;
    this.structures.load(saved?.structures ?? []);
    this.wildlife.loadTame(saved?.tame ?? []);
    this.wildlife.loadBosses(saved?.bosses ?? {});
    // How far up the crafting tree you've come (in a world saved before
    // there was one: worked out from what's in it).
    this.progress = new Set(saved?.progress ?? []);
    if (saved?.clock) this.clock?.set(saved.clock);
    if (!saved?.progress && saved) {
      const has = (id) => JSON.stringify(saved).includes(`"${id}"`);
      if (has('campfire') || has('furnace')) this.progress.add('campfire');
      if (has('bronzeBar') || has('bronzeAxe') || has('ironBar') || has('steelBar')) this.progress.add('bronzeBar');
      if (has('ironBar') || has('anvil') || has('steelAxe') || has('steelBar')) this.progress.add('ironBar');
      if (has('steelBar') || has('forgedAxe') || has('forgedPickaxe') || has('forgedSpear') || has('crossbow') || has('sword') || has('steelArmour')) this.progress.add('steelBar');
    }
    // You, as you were (or afresh).
    if (saved?.player) {
      this.inventory.load(saved.player.inventory);
      this.survival.reset();
      this.survival.load(saved.player.stats);
      this.dead = false;
      this.spawn = saved.player.spawn ?? null;
      this.age = saved.player.age ?? 0;
      this.record.load(saved.player.record);
      this.stats.load(saved.player.numbers);
      this.beastsDown = saved.player.beasts ?? [];
      this.guide = saved.player.guide ?? { step: STEPS.length, ambitions: rollAmbitions(Date.now()) }; // (a life begun before there were first steps: none for it)
      this.hud.alive();
      this.controls.frozen = false;
    } else {
      this.spawn = null;
      this.newLife();
    }
    this.dirty = false;
  }

  save() {
    if (this.seed === null || !this.saveKey) return; // (a testing world is never saved)
    const data = {
      structures: this.structures.toJSON(), taken: [...this.items.taken], felled: [...this.trees.removed], broken: [...(this.rocks?.removed ?? [])], finds: this.treeFinds.toJSON(), worldDays: +(this.worldDays ?? 0).toFixed(3), stormPaths: this.stormPaths ?? [], stumps: this.felling.stumpsJSON(),
      mushrooms: [...(this.mushrooms?.taken ?? [])],
      tame: this.wildlife.tameJSON(),
      bosses: this.wildlife.bossJSON(),
      clock: this.clock?.get() ?? null,
      progress: [...this.progress],
      burns: this.burnsJSON?.() ?? null,
      cut: this.cutJSON?.() ?? null,
      shrooms: this.shrooms ? [...this.shrooms.cut] : [],
      eggs: this.eggs ? [...this.eggs.burnt] : [],
      digs: this.digging?.toJSON() ?? [],
      tunnels: this.digging?.tunnels?.toJSON() ?? [],
      water: this.waterSim?.toJSON() ?? [],
      webs: this.eggs ? [...this.eggs.websBurnt] : [],
      ruins: { crown: this.crownTaken, chests: [...this.ruinChests], seen: [...this.ruinsSeen], waypoint: this.waypoint },
      explored: [...this.explored],
      landmarks: { found: [...this.landmarksFound], hints: [...this.landmarkHints] },
      journal: { places: [...this.journal.places], animals: [...this.journal.animals] },
      keep: this.keep,
      territories: this.territories,
      player: this.survival.alive ? { inventory: this.inventory.toJSON(), stats: this.survival.toJSON(), record: this.record.toJSON(), numbers: this.stats.toJSON(), spawn: this.spawn, age: Math.round(this.age * 1000) / 1000, guide: this.guide, beasts: this.beastsDown ?? [] } : null,
    };
    this.stats.saveTotals();
    try {
      localStorage.setItem(`facet-lands:survival:${this.saveKey}`, JSON.stringify(data));
    } catch {
      // (No storage: the world just won't remember.)
    }
    this.dirty = false;
  }

  // --- Input -------------------------------------------------------------------------

  #bind() {
    window.addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement && e.target.type === 'text') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        if (!this.survival.alive) return;
        this.#menu(this.hud.toggleCraft(this.inventory));
        return;
      }
      if (e.code === 'KeyY' && this.survival.alive) {
        this.#menu(this.hud.toggleJournal(this.#journalPage()));
        return;
      }
      if (e.code === 'KeyK' && this.survival.alive && this.mode === 'survival') {
        this.#menu(this.hud.toggleSkills(this.record));
        return;
      }
      // Delete (creative): everything you carry gone, to start afresh.
      if (e.code === 'Delete' && this.survival.alive && this.mode === 'creative' && !this.hud.busy) {
        this.inventory.clear();
        this.inventory.changed?.();
        this.sound?.call('place', 0, 0.3);
        this.hotbar?.flash('Inventory cleared');
        return;
      }
      if (e.code === 'KeyZ' && this.survival.alive) {
        this.#menu(this.hud.toggleCreative());
        return;
      }
      if ((e.code === 'Escape' || e.code === 'Space') && this.sleeping?.phase === 'wait' && this.getUp()) return;
      if (e.code === 'Escape' && this.hud.busy && this.survival.alive) {
        this.hud.closeAll();
        this.#menu(false);
        return;
      }
      if (!this.acting || !this.survival.alive || this.sleeping) return;
      // E: what you carry (and wear), to sort; or, with a chest open, shut it.
      if (e.code === 'KeyE' || e.code === 'KeyI') {
        if (this.hud.chest) {
          this.hud.closeAll();
          this.#menu(false);
        } else if (!this.hud.busy || !this.hud.el('.inv-ui').hidden) this.#menu(this.hud.toggleInventory(this.inventory));
      }
      // Q: pick up, or use what you're pointing at; R: drop what's in your hand.
      // (C and Q together, either first: whatever you're looking at that's going up, built at once.)
      const both = (e.code === 'KeyQ' && this.controls.keys?.has(keyOf('crouch'))) || (e.code === keyOf('crouch') && this.controls.keys?.has('KeyQ'));
      if (both && !this.hud.busy && !e.repeat) {
        this.insta = true;
        try {
          this.interact(null, false);
        } finally {
          this.insta = false;
        }
      } else if (e.code === 'KeyQ' && !this.hud.busy) this.interact(null, e.shiftKey);
      if (e.code === 'KeyR' && !this.hud.busy) {
        // (Holding something to build: R turns it a quarter round instead; Shift+R still drops it.)
        const held = this.inventory.slots[this.hotbar.index];
        if (!e.shiftKey && ITEMS[held?.id]?.place && this.plan) {
          this.buildTurn = ((this.buildTurn ?? 0) + Math.PI / 2) % (Math.PI * 2);
          this.sound?.call('place', 0, 0.15);
        } else this.drop(e.shiftKey);
      }
      // G: a wave; T: the emotes to pick from.
      if (e.code === 'KeyG' && !this.hud.busy && this.mode !== 'testing') this.emote('wave');
      if (e.code === 'KeyT' && this.mode !== 'testing') {
        if (!this.hud.el('.emotes').hidden) (this.hud.closeAll(), this.#menu(false));
        else if (!this.hud.busy) this.#menu(this.hud.toggleEmotes());
      }
      if (!this.hud.el('.emotes').hidden && /^Digit[1-6]$/.test(e.code)) {
        this.emote(['wave', 'cheer', 'point', 'bow', 'sit', 'shrug'][Number(e.code.slice(5)) - 1]);
        this.hud.closeAll();
        this.#menu(false);
      }
      if (e.code === 'KeyB') {
        if (this.hud.chest) (this.hud.closeAll(), this.#menu(false));
        else if (!this.hud.busy) this.#openBags();
      }
    });
    this.hud.onCraft = (id, ri) => this.craft(id, ri);
    this.hud.onEmote = (kind) => (this.emote(kind), this.hud.closeAll(), this.#menu(false));
    // The inventory (E): stacks moved and sorted, things put on and taken off.
    this.hud.onInvMove = (a, b) => {
      if (this.inventory.move(a, b)) this.sound?.call('pickup', 0, 0.25);
      this.hud.renderInventory();
    };
    this.hud.onInvSort = () => {
      this.inventory.sort(['Tools', 'Worn', 'Food', 'Materials', 'Farming', 'Building', 'Trophies', 'Spawners']);
      this.hud.renderInventory();
    };
    this.hud.onInvWear = (i) => {
      this.#putOn(i);
      this.hud.renderInventory();
    };
    this.hud.onInvTakeOff = (slot) => {
      this.#takeOff(slot);
      this.hud.renderInventory();
    };
    this.hud.onSkills = () => this.survival.alive && this.mode === 'survival' && this.#menu(this.hud.toggleSkills(this.record));
    this.hud.onTake = (id) => {
      const left = this.inventory.add(Inventory.stack(id, stackOf(id)), this.hotbar?.index);
      this.hotbar?.flash(left ? 'No room' : `Took ${ITEMS[id].name}`);
    };
    this.hud.onChestMove = (side, i) => {
      const { chest, pack } = this.hud.chest ?? {};
      if (!chest) return;
      const from = side === 'chest' ? chest : pack, to = side === 'chest' ? pack : chest;
      const s = from.slots[i];
      if (!s) return;
      const left = to.add({ ...s });
      if (left === s.count) return this.hotbar?.flash('No room');
      if (left) s.count = left;
      else from.slots[i] = null;
      from.changed();
      this.dirty = true;
      this.hud.renderChest();
    };
    this.hud.onRespawn = () => this.respawn();
    this.hud.onGhost = () => this.ghostMode();
    // (The inventory's list of how you are: see Hud.renderInventory.)
    this.hud.statsOf = () => {
      const s = this.survival, pct = (v) => `${Math.round(v * 100)}%`, f = this.#warmClothes(), clothes = f > 0 ? 1 - f : 0;
      const load = this.inventory.slots.reduce((n, st) => n + weightOf(st), 0) + ['back', 'head', 'hands', 'feet'].reduce((n, k) => n + weightOf(this.inventory[k]), 0);
      return [
        ['Cold tolerance', pct(s.coldHardy ?? 0), s.coldHardy ?? 0],
        ['Heat tolerance', pct(s.heatHardy ?? 0), s.heatHardy ?? 0],
        ['Clothes\' warmth', pct(clothes), clothes],
        ['Wet', pct(s.wet ?? 0), s.wet ?? 0],
        ['Blood and dirt', pct(this.grime ?? 0), this.grime ?? 0],
        ['Carrying', `${Math.round(load)} kg`],
        ['Days survived', `${Math.floor(this.age ?? 0)}`],
      ];
    };
    // (A chest open in front of you, and a friend online takes from it or puts in: you see it change.)
    this.structures.onContents = (s) => this.hud.chest?.chest === s.contents && this.hud.renderChest();
    this.hud.onLeave = () => this.onLeave?.();
    // (The crafting tree: which tiers you've opened. See #learn.)
    this.hud.unlocked = (tier) => this.unlocked(tier);
    this.inventory.onChange(() => {
      // (A backpack on your back: six more slots. Taken off, what was in them
      // goes into the first nine where there's room; the rest falls out on the ground.)
      const inv = this.inventory, open = inv.back?.id === 'backpack' ? 15 : 9;
      if (open !== inv.open) {
        inv.open = open;
        if (open === 9) {
          const p = this.camera.position;
          for (let k = 9; k < inv.slots.length; k++) {
            if (!inv.slots[k]) continue;
            const free = inv.slots.slice(0, 9).findIndex((x) => !x);
            if (free >= 0) inv.slots[free] = inv.slots[k];
            else this.items.drop(inv.slots[k], p.x + (Math.random() - 0.5), p.y - 1.2, p.z + (Math.random() - 0.5));
            inv.slots[k] = null;
          }
          if (this.hotbar && this.hotbar.index >= 9) this.hotbar.select(0, true);
        }
        this.hotbar?.render();
      }
      for (const id of ['bronzeBar', 'ironBar', 'steelBar']) if (this.inventory.count(id)) this.#learn(id);
      if (this.inventory.slots.some((s) => s && ITEMS[s.id]?.group === 'Trophies')) this.#learn('trophy');
      if (!this.hud.el('.craft').hidden) this.hud.renderCraft(this.inventory);
      this.hud.renderChest();
      this.hud.renderInventory();
      this.dirty = true;
    });
  }

  /**
   * Whether a tier of the crafting tree is open to you: the first always,
   * each of the others once you've done what opens it (see TIERS: set down
   * a campfire, made an iron bar, a steel one). In creative or testing,
   * all of them.
   */
  unlocked(tier) {
    return !tier.unlock || this.mode === 'creative' || this.mode === 'testing' || this.progress.has(tier.unlock);
  }

  // Something done that may open a tier of the crafting tree (`what`: a
  // thing set down, or made): if it does, said so.
  #learn(what) {
    if (this.progress.has(what)) return;
    this.progress.add(what);
    this.dirty = true;
    const tier = TIERS.find((t) => t.unlock === what);
    if (tier && this.mode === 'survival') {
      this.hotbar?.flash(`New things to make: the ${tier.name} tier (Tab)`);
      this.sound?.call('craft', 0, 0.6);
    }
    if (!this.hud.el('.craft').hidden) this.hud.renderCraft(this.inventory);
  }

  // A menu opened (let go of the mouse to click in it) or closed.
  #menu(open) {
    // (A chest's lid let down as you close it.)
    if (open && this.hud.el?.('.chest-ui') && !this.hud.el('.chest-ui').hidden) this.chestOpen = true;
    if (!open && this.chestOpen) (this.chestOpen = false), this.sound?.call('lidShut', 0, 0.9);
    this.controls.frozen = open || (!this.survival.alive && !this.ghost);
    if (open && document.pointerLockElement) document.exitPointerLock();
  }

  /** Where the crosshair points (or the click, unlocked): a ray from the eye. */
  #ray(ray) {
    return ray ?? { origin: this.camera.position.clone(), direction: this.camera.getWorldDirection(new Vector3()) };
  }

  /** What's in front of you that Q would do something with. */
  #target(ray, down = false) {
    const { origin, direction } = this.#ray(ray);
    const reach = REACH;
    const found = [];
    const held = this.inventory.slots[this.hotbar?.index ?? 0];
    globalThis.__prof?.mark('  t: before items');
    const item = this.items.pick(origin, direction, reach);
    globalThis.__prof?.mark('  t: items');
    if (item && ITEMS[item.id]?.wild) found.push({ kind: 'vein', distance: item.distance, item, text: `${ITEMS[item.id].name}: cut it with a sickle` });
    else if (item?.item.node); // (Ore in the rock: no words over it. You see it, and break it out with a pickaxe.)
    else if (item) found.push({ kind: 'item', distance: item.distance, item, text: `Pick up ${ITEMS[item.id].name.toLowerCase()}` });
    globalThis.__prof?.mark('  t: before animals');
    const carcass = this.wildlife.aim(origin, direction, reach, true);
    globalThis.__prof?.mark('  t: animals');
    if (carcass && !carcass.animal.alive) {
      const big = this.#draggable(carcass.animal), rope = this.inventory.slots[this.hotbar?.index ?? 0]?.id === 'rope';
      found.push({ kind: 'carcass', distance: carcass.distance, animal: carcass.animal, text: big && rope ? `Tie the rope on the ${NAMES[carcass.animal.kind] ?? 'animal'} to drag it home` : `Butcher the ${NAMES[carcass.animal.kind] ?? 'animal'}${big ? ' (a rope in hand: drag it)' : ''}` });
    }
    // A tame sheep: to shear, or to feed.
    const beast = carcass?.animal.alive ? carcass.animal : null;
    if (beast?.kind === 'sheep' && beast.tame) {
      const regrown = !beast.sheared || this.wildlife.time - beast.sheared > 480;
      const text = held?.id === 'shears' ? (regrown && !beast.young ? 'Shear the sheep' : 'Its wool is still growing back') : held?.id === 'wheat' ? 'Feed the sheep (two fed: a lamb)' : 'Your sheep (shears to shear it, wheat to feed it)';
      found.push({ kind: 'sheep', distance: carcass.distance, animal: beast, text });
    }
    // A tame goat: a bucket in hand to milk a nanny; grain to feed it (two fed: a kid).
    if (beast?.kind === 'goat' && beast.tame) {
      const ready = !beast.billy && !beast.young && this.wildlife.time - (beast.milked ?? -1e9) > 720;
      const text = held?.id === 'pail' ? (beast.billy ? 'A billy goat: no milk from him' : beast.young ? 'Too young to milk' : ready ? 'Milk the goat' : 'Milked not long ago: give her half a day')
        : held && FOWL_FOOD.has(held.id) ? 'Feed the goat (two fed close: a kid)' : `Your ${beast.billy ? 'billy ' : ''}goat (a bucket to milk her, grain to feed)`;
      found.push({ kind: 'goat', distance: carcass.distance, animal: beast, ready, text });
    }
    // A tame turkey or duck: grain in hand to feed it (two fed close: a chick).
    if ((beast?.kind === 'turkey' || beast?.kind === 'duck') && beast.tame) {
      const grain = held && FOWL_FOOD.has(held.id);
      found.push({ kind: 'fowl', distance: carcass.distance, animal: beast, text: beast.young ? `A young ${beast.kind}` : grain ? `Feed the ${beast.kind} (two fed close: a chick)` : `Your ${beast.kind} (wheat, seeds or corn to feed it)` });
    }
    // A tame horse (donkey, mule): to feed, saddle, pack, lead, or ride.
    if (EQUINE.has(beast?.kind) && beast.tame) {
      const name = NAMES[beast.kind], donkey = beast.kind === 'donkey';
      const needs = [beast.hunger < 30 ? 'hungry' : '', beast.thirst < 30 ? 'thirsty' : '', beast.young ? 'young' : ''].filter(Boolean).join(' and ');
      const text = HORSE_FOOD[held?.id] ? `Feed the ${name}${beast.kind === 'mule' || beast.young ? '' : ' (two fed close: a foal)'}`
        : held?.id === 'saddle' || held?.id === 'greatSaddle' ? (donkey ? 'A donkey won\'t take a saddle: it carries packs' : beast.saddled ? 'It has a saddle' : beast.young ? 'Too young for a saddle' : `Saddle the ${name}`)
        : held?.id === 'saddlebags' && !beast.bags && !beast.young ? `Put the ${donkey || beast.kind === 'mule' ? 'packs' : 'saddlebags'} on (${PACK_SLOTS[beast.kind]} slots)`
        : beast.saddled ? 'Ride (Shift+Q: lead it)' : beast.led ? 'Let it go' : donkey ? 'Lead it (saddlebags for it to carry)' : 'Lead it (a saddle to ride it)';
      found.push({ kind: 'horse', distance: carcass.distance, animal: beast, text: needs ? `${text} · ${needs}` : text });
    }
    globalThis.__prof?.mark('  t: before trees');
    const tree = this.trees.pick(origin, direction, reach);
    globalThis.__prof?.mark('  t: trees');
    // (Ripe from midsummer: berries till the fourth day of autumn, apples till the ninth.)
    const year = seasonUniforms.uSeasonTime.value, days = this.config.daysPerSeason ?? 12;
    const ripe = tree && FRUIT[tree.type] && year >= 1.45 && year < 2 + (FRUIT[tree.type] === 'apple' ? 9 : 4) / days;
    const picked = tree && this.harvested.has(tree.key) && this.time - this.harvested.get(tree.key) < 900;
    if (tree && FRUIT[tree.type] && (ripe || !tree.bush)) {
      found.push({ kind: 'fruit', distance: tree.distance, tree, ripe, picked, text: picked ? 'Picked clean' : ripe ? `Pick ${FRUIT[tree.type] === 'apple' ? 'apples' : 'berries'}` : year > 1 && year < 1.45 ? 'Not ripe yet' : 'No fruit this time of year' });
    } else if (tree?.bush && !CACTI.has(tree.type)) {
      // (Any bush: pull a plant vine or two from it, then leave it be a while.)
      const pulled = this.vined?.has(tree.key) && this.time - this.vined.get(tree.key) < 600;
      found.push({ kind: 'vine', distance: tree.distance, tree, pulled, text: pulled ? 'No good vines left on it' : 'Pull plant vines' });
    }
    globalThis.__prof?.mark('  t: before nests');
    const tf = this.treeFinds.pick(origin, direction, reach + 2.5);
    globalThis.__prof?.mark('  t: nests');
    if (tf) {
      const f = tf.find, empty = this.treeFinds.empty(f, this.worldDays ?? 0), season = seasonUniforms.uSeasonTime.value;
      const torch = held?.id === 'torch' || held?.id === 'coalTorch';
      const text = f.kind === 'nest'
        ? (empty || season <= 0.25 || season >= 1.6 ? 'A bird\'s nest: empty' : 'A bird\'s nest: take the eggs')
        : empty ? 'A wild bees\' nest: no honey left in it yet' : torch ? 'A wild bees\' nest: smoke them quiet and take the honey' : 'A wild bees\' nest: take the honey (they\'ll sting: a lit torch in hand smokes them quiet)';
      found.push({ kind: 'treeFind', distance: tf.distance, find: f, empty, text });
    }
    globalThis.__prof?.mark('  t: before mushrooms');
    const mushroom = this.mushrooms?.pick(origin, direction, reach);
    globalThis.__prof?.mark('  t: mushrooms');
    if (mushroom) found.push({ kind: 'mushroom', distance: mushroom.distance, mushroom, text: 'Pick the mushroom' });
    globalThis.__prof?.mark('  t: before built');
    const built = this.structures.pick(origin, direction, reach);
    globalThis.__prof?.mark('  t: built');
    if (built) {
      const s = built.structure;
      found.push({ kind: 'structure', distance: built.distance, structure: s, text: down ? `Take down the ${(ITEMS[s.type]?.name ?? (s.type === 'mural' ? 'mural' : 'altar')).toLowerCase()}` : this.#structureText(s, held) });
    }
    globalThis.__prof?.mark('  t: before water');
    const water = this.underwater ? null : this.#waterAlong(origin, direction, reach);
    globalThis.__prof?.mark('  t: water');
    if (water) {
      const fill = held?.id === 'waterskin';
      found.push({ kind: 'water', distance: water.distance, ...water, text: water.salty && held?.id === 'pot' ? 'Fill the pot with sea water (boil it for salt)' : water.salty ? 'Sea water: too salty to drink' : fill ? `Fill the waterskin${water.clean ? '' : ' (still water: boil it)'}` : `Drink${water.clean ? '' : ' (still water: it may make you ill)'}` });
    }
    // The ground itself: salt to scrape up on the salt flats, sand to scoop up on a beach or in the desert.
    // (Where the line of sight meets the land: stepped along it over the
    // land's heights, not cast against its every triangle. Not in a cave.)
    if (!found.length && !this.lastCtx?.cave) {
      for (let d = 0.25; d <= reach; d += 0.25) {
        const x = origin.x + direction.x * d, y = origin.y + direction.y * d, z = origin.z + direction.z * d;
        const g = this.chunks.groundHeightAt(x, z);
        if (!Number.isFinite(g) || y > g) continue;
        const what = this.#groundStuff(x, z);
        if (what) found.push({ kind: 'scoop', distance: d, id: what, text: what === 'salt' ? 'Scrape up salt' : what === 'sulphur' ? 'Scrape up sulphur' : 'Scoop up sand' });
        break;
      }
    }
    globalThis.__prof?.mark('  t: ground');
    found.sort((a, b) => a.distance - b.distance);
    return found[0] ?? null;
  }

  // C and Q together: a blueprint put up all at once (in survival, as far as what you carry goes);
  // in testing and creative, a staged building's every stage up at once too.
  #instaBuild(s) {
    const name = ITEMS[s.type]?.name.toLowerCase() ?? 'building';
    let n = 0;
    if (this.structures.isBlueprint(s)) {
      const mats = BLUEPRINT_MATS[s.type] ?? ['log'];
      while (this.structures.isBlueprint(s) && !this.structures.isBuilt(s) && n < 2000) {
        if (this.mode === 'survival') {
          const slot = this.inventory.slots.findIndex((st) => st && mats.includes(st.id));
          if (slot < 0) break;
          this.inventory.take(slot);
        }
        if (!this.structures.addPiece(s)) break;
        n++;
      }
    }
    if (this.mode !== 'survival') for (let k = 0; k < 50 && this.structures.siteNeeds(s); k++) if (!this.structures.advance(s)) break; else n++;
    if (!n) return this.hotbar?.flash(`Nothing to put up on the ${name}${this.mode === 'survival' ? ' with what you carry' : ''}`);
    this.sound?.call('place', 0, 0.8);
    this.dirty = true;
    const done = this.structures.isBuilt?.(s) && !this.structures.siteNeeds(s);
    if (done) this.#achieve?.('builder');
    return this.hotbar?.flash(done ? `The ${name} is built` : `${n} pieces of the ${name} put up at once: more wanted to finish it`);
  }

  #addPiece(s) {
    if (this.cooldown > 0) return;
    const mats = BLUEPRINT_MATS[s.type] ?? ['log'];
    const name = ITEMS[s.type]?.name.toLowerCase() ?? 'building';
    let used = mats[0];
    if (this.mode === 'survival') {
      const slot = this.inventory.slots.findIndex((st) => st && mats.includes(st.id));
      if (slot < 0) return this.hotbar?.flash(`The ${name} wants ${mats.map((m) => countOf(m, 1)).join(' or ')} for its next piece (${s.data.bpOf - s.data.bp} to go)`);
      used = this.inventory.slots[slot].id;
      this.inventory.take(slot);
    }
    const cam = this.camera.position, dir = new Vector3();
    this.camera.getWorldDirection(dir);
    const hands = cam.clone().addScaledVector(dir, 0.7).add(new Vector3(0, -0.45, 0));
    const r = this.structures.addPiece(s, hands);
    if (!r) return;
    this.#animate('chop', 0.4);
    this.cooldown = 0.35;
    this.sound?.call(used === 'rock' ? 'dig' : 'chop', 0, 0.45);
    this.dirty = true;
    if (r.built) {
      this.#achieve?.('builder');
      return this.hotbar?.flash(`The ${name} is built`);
    }
    return this.hotbar?.flash(`${ITEMS[used]?.name ?? used} set in place: ${r.n} of ${r.of}${this.mode !== 'survival' ? ` (free in ${this.mode})` : ''}`);
  }

  #structureText(s, held) {
    // (A blueprint going up: a piece at a time.)
    if (this.structures.isBlueprint(s)) {
      const mat = BLUEPRINT_MATS[s.type]?.[0] ?? 'log';
      return `Blueprint: ${ITEMS[s.type]?.name.toLowerCase()} · add a ${ITEMS[mat]?.name.toLowerCase() ?? mat} (${s.data.bp} of ${s.data.bpOf})${this.mode !== 'survival' ? ` · free in ${this.mode}` : ''}`;
    }
    // (A site going up: how far along, and what it wants next.)
    const need = this.structures.siteNeeds(s);
    if (need && this.mode !== 'survival') return `Build the ${ITEMS[s.type]?.name.toLowerCase()} (free in ${this.mode})`;
    if (need) return `Building the ${ITEMS[s.type]?.name.toLowerCase()} (stage ${need.index + 1} of ${need.of}: ${need.name}): bring ${this.#wantsText(need.wants)}`;
    const done = s.jobs?.some((j) => j.done);
    if (done) return `Take what's ready`;
    switch (s.type) {
      case 'chest': return s.ruinKey === 'keep:heart' ? 'The heart of the Royal Keep: open it' : 'Open the chest';
      case 'mural': return s.read ? `A mural of ${s.read}` : 'An old mural of a great beast: look closer';
      case 'keepAltar': {
        const n = s.offered.length;
        return n >= RELICS.length ? 'The altar of the Royal Keep: every trophy set' : `The altar of the Royal Keep: ${n} of ${RELICS.length} trophies set (Q: set those you carry)`;
      }
      case 'cellar': return 'Open the root cellar';
      case 'shelf': return 'Open the shelves';
      case 'armourStand': return 'Hang your gear on the stand';
      case 'weaponRack': return 'Put weapons in the rack';
      case 'hatchFloor': return s.open ? 'Shut the trapdoor' : 'Open the trapdoor';
      case 'greenhouse': return 'A greenhouse: dig plots inside it; they grow all year';
      case 'painting': return 'A painting (Shift+Q: take it down)';
      case 'banner': return 'Change the banner\'s design (hold a paint to colour it)';
      case 'rug': return 'A rug (Shift+Q: take it up)';
      case 'chair': return 'Sit and rest';
      case 'repairBench': return held && ITEMS[held.id]?.durability ? (held.dur >= ITEMS[held.id].durability && ITEMS[held.id].tool && !held.wrapped ? `Bind the ${ITEMS[held.id].name.toLowerCase()}'s grip in leather` : `Mend the ${ITEMS[held.id].name.toLowerCase()}`) : 'The repair bench: Q with a worn tool in hand';
      case 'waterMill':
      case 'windmill': {
        const need = this.structures.siteNeeds(s);
        if (need) return `Building (stage ${need.index + 1} of ${need.of}: ${need.name}): wants ${this.#wantsText(need.wants)}`;
        const p = s.power ?? 0, working = s.jobs.length ? ` · ${s.type === 'waterMill' ? 'grinding and sawing' : 'grinding'}: ${s.jobs.map((j) => (j.done ? `${ITEMS[j.out?.id]?.name?.toLowerCase() ?? 'flour'} ready` : `${Math.round(100 - (j.left / j.total) * 100)}%`)).join(', ')}` : s.type === 'waterMill' ? ' · click it with wheat or corn to grind, or a log to saw into planks' : ' · click it with wheat or corn';
        const power = s.type === 'waterMill' ? (p > 0.08 ? 'The wheel turns in the current' : 'No running water at its wheel: set it by a stream') : p > 0.6 ? 'Sails spinning in a stiff wind' : p > 0.08 ? 'Sails turning slowly' : 'Becalmed: waiting for the wind';
        return power + working;
      }
      case 'orchardApple':
      case 'orchardBerry':
      case 'plantedOak': {
        const what = s.type === 'orchardApple' ? 'apple tree' : s.type === 'orchardBerry' ? 'berry bush' : 'oak';
        if ((s.growth ?? 0) < 1) return `A young ${what}: ${Math.round((s.growth ?? 0) * 100)}% grown (Shift+Q: dig it up)`;
        if (s.type === 'plantedOak') return 'A grown oak: fell it for logs (Q); it grows back from the stump';
        const r = this.#orchardRipe(s);
        return r.picked ? 'Picked clean this year' : r.ripe ? `Pick ${s.type === 'orchardApple' ? 'apples' : 'berries'}` : `Your ${what}: fruit from midsummer`;
      }
      case 'trophyRack': return s.trophy ? `${ITEMS[s.trophy].name} (Q: take it down)` : 'Hang a great beast\'s trophy here';
      case 'waterFilter': return 'Click with a waterskin of still water to filter it clean';
      case 'leanTo': return 'A lean-to: out of the rain under it (sleep under it in a bedroll)';
      case 'sign': return s.data?.text ? `“${s.data.text.length > 40 ? `${s.data.text.slice(0, 40)}…` : s.data.text}” (Q: write it again)` : 'A blank sign: Q to write on it';
      case 'beeBox': {
        const d = s.data ?? {}, honey = Math.floor(d.honey ?? 0), wax = Math.floor(d.wax ?? 0);
        if (!d.bees) return 'A bee box: no bees in it yet (a swarm comes among flowers, in the warm months)';
        const torch = TORCHES.has(held?.id);
        if (!honey && !wax) return `Bees busy in it: no honey to take yet${(this.winter ?? 0) > 0.3 ? ' (living on their stores)' : ''}`;
        return `Take ${[honey ? `${honey} honey` : '', wax ? `${wax} beeswax` : ''].filter(Boolean).join(' and ')}${torch ? ' (the smoke keeps them quiet)' : ': they\'ll sting (a lit torch in hand smokes them quiet)'}`;
      }
      case 'coop': {
        const birds = this.#coopBirds(s);
        const eggs = Math.floor(s.eggs ?? 0), feathers = Math.floor(s.feathers ?? 0);
        return eggs || feathers ? `Collect ${[eggs ? `${eggs} egg${eggs > 1 ? 's' : ''}` : '', feathers ? `${feathers} feather${feathers > 1 ? 's' : ''}` : ''].filter(Boolean).join(' and ')}` : birds ? `${birds} bird${birds > 1 ? 's' : ''} living here: nothing laid yet` : 'No birds: lure tame turkeys or ducks here (wheat, seeds or corn in hand)';
      }
      case 'fishTrap': return s.caught ? `Take the fish (${s.caught})` : (this.winter ?? 0) > 0.7 ? 'Iced in: nothing swims into it' : 'Set, and waiting (Shift+Q to take it up)';
      case 'smokingRack':
        return s.jobs.length ? `Smoking: ${s.jobs.map((j) => `${Math.round(100 - (j.left / j.total) * 100)}%`).join(', ')}${s.smoking ? '' : ' (no fire under it)'}` : 'Hang raw meat or fish in it (click with it), over a burning campfire';
      case 'gate':
      case 'fenceGate': return s.open ? 'Shut the gate' : 'Open the gate';
      case 'barnDoor':
      case 'logDoor':
      case 'plankDoor':
      case 'stoneDoor':
      case 'cutDoor': return s.open ? 'Shut the door' : 'Open the door';
      case 'plot': {
        if (!s.crop) return 'Dug and ready: sow seeds in it (click with them)';
        if (s.growth >= 1) return `Harvest the ${s.crop === 'potato' ? 'potatoes' : s.crop === 'carrot' ? 'carrots' : s.crop}`;
        return `${s.crop[0].toUpperCase() + s.crop.slice(1)}: ${Math.round(s.growth * 100)}% grown${s.watered > 0 ? ' (watered)' : ' (water it to hurry it)'}${s.fed > 0 ? ' (fed with guano)' : ''}`;
      }
      case 'rope': return 'Climb the rope';
      case 'ladder': return 'Climb the ladder (Shift+Q: take it down)';
      case 'anvil': return 'Forge at the anvil';
      case 'grindstone': return 'Click it with a worn blade to grind it keen, or a keen one to hone it finer';
      case 'tanningRack': return s.jobs.length ? `Tanning: ${Math.round(100 - (s.jobs[0].left / s.jobs[0].total) * 100)}%` : 'Stretch a raw hide or fur on it (click with it)';
      case 'bed':
      case 'bedroll':
      case 'strawBed':
      case 'fancyBed': return 'Sleep';
      case 'raft': return 'Climb aboard';
      case 'canoe': return 'Climb in (Shift+Q: carry it)';
      case 'sailboat': return this.controls.crouch ? 'Open the hold' : 'Go aboard (crouch and click: open the hold)';
      case 'zipLine': return Math.hypot(this.camera.position.x - s.x, this.camera.position.z - s.z) < 5 ? `Ride the zip line down (${Math.round(s.len)} m)` : 'The foot of the zip line: ride it from the top';
      case 'stoneRoad': return 'A paved road: quicker going on it (Shift+Q: take it up)';
      case 'ditch': return s.data?.fed ? 'A ditch running from the water: plots beside it never need watering' : 'A ditch (dry: it needs to start at water)';
      case 'snare': return s.caught ? 'Take the rabbit' : 'Set, and waiting (Shift+Q to take it up)';
      case 'dock': return 'Your dock: walk out on it over the water';
      case 'lanternPost': return 'A lantern post: lit from dusk to dawn (Shift+Q: take it down)';
      case 'flowerBed': return 'A flower bed: bees about it make more honey in your bee boxes near by';
      case 'campfire':
      case 'fireplace':
      case 'chimneyWall':
      case 'furnace': {
        const working = s.jobs.length ? ` · ${s.jobs.map((j) => `${ITEMS[j.stack.id].name.toLowerCase()} ${Math.round(100 - (j.left / j.total) * 100)}%`).join(', ')}` : '';
        return s.lit ? `Burning${working}` : `Cold${working}: light it with flint and steel`;
      }
      case 'dryingRack':
        return s.jobs.length ? `Drying: ${s.jobs.map((j) => `${Math.round(100 - (j.left / j.total) * 100)}%`).join(', ')}` : 'Hang raw meat or fish on it (click with it)';
      default: return `Shift+Q: take down the ${ITEMS[s.type].name.toLowerCase()}`;
    }
  }

  // An orchard tree's or bush's fruit: ripe from midsummer (as the wild
  // ones: berries till the fourth day of autumn, apples till the ninth),
  // picked once a year.
  #orchardRipe(s) {
    const t = seasonUniforms.uSeasonTime.value, days = this.config.daysPerSeason ?? 12, year = Math.floor((this.age ?? 0) / (4 * days));
    const ripe = t >= 1.45 && t < 2 + (s.type === 'orchardApple' ? 9 : 4) / days;
    return { ripe, year, picked: s.data?.picked === year };
  }

  // Sitting in a warm spring (one of the cooler hot pools: see Rivers), in it to the waist or more.
  #inHotSpring(cam) {
    const w = this.waterAt?.(cam.x, cam.z);
    return !!w?.hot && !!w.warm && cam.y - this.controls.eyeHeight < w.level - 0.3;
  }

  // In a scalding hot spring (most of them: near boiling), feet or more in it: it burns.
  #scalding(cam, dt) {
    const w = this.waterAt?.(cam.x, cam.z);
    const deep = w?.hot && !w.warm ? w.level - (cam.y - this.controls.eyeHeight) : -1;
    if (!(deep > 0.05)) return void (this.scaldWait = 0);
    this.scaldWait = (this.scaldWait ?? 0) - dt;
    if (this.scaldWait > 0) return;
    this.scaldWait = 0.5;
    this.hurt(deep > 0.6 ? 4 : 2, 'a scalding hot spring');
    if ((this.scaldSaid = (this.scaldSaid ?? 0) - 0.5) <= 0) (this.scaldSaid = 4), this.hotbar?.flash('Scalding! This spring is near boiling: get out');
  }

  // What the bare ground at (x, z) gives by the handful: 'salt' on the salt flats, 'sand' on a beach or the desert's sand, else null.
  #groundStuff(x, z) {
    // (Remembered for each square metre: it's asked every frame you look at the ground.)
    if (this.stuffGen !== this.generator()) (this.stuffGen = this.generator()), this.stuffMemo?.clear();
    const key = `${Math.floor(x)},${Math.floor(z)}`, memo = (this.stuffMemo ??= new Map());
    if (memo.has(key)) return memo.get(key);
    if (memo.size > 4000) memo.clear();
    const v = this.#groundStuffAt(x, z);
    memo.set(key, v);
    return v;
  }

  #groundStuffAt(x, z) {
    const g = this.generator();
    const w = g.getBiomeWeights(x, z, {});
    if ((w.saltFlat ?? 0) > 0.45) return 'salt';
    // (Sulphur: yellow crusts on the bare volcanic ground, in patches, and round the hot springs.)
    if ((w.volcanic ?? 0) > 0.55 && Math.sin(x * 0.11 + Math.sin(z * 0.07) * 3) * Math.sin(z * 0.13 + x * 0.02) > 0.55) return 'sulphur';
    for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (this.waterAt(x + dx, z + dz)?.hot && !this.waterAt(x, z)) return 'sulphur';
    const h = g.getHeight(x, z), sea = this.config.seaLevel;
    if ((w.desert ?? 0) > 0.55 || ((g.getOceanness?.(x, z) ?? 0) > 0.35 && h < sea + 2.5 && h > sea - 0.5)) return 'sand';
    return null;
  }

  // The water a ray meets (within reach), if any: { distance, salty, clean (running water) }.
  #waterAlong(origin, direction, reach) {
    const kind = (w, x, z) => ({ salty: !!w.lake && this.generator().getOceanness(x, z) > 0.5, clean: !w.lake && !w.pond });
    for (let t = 0.3; t <= reach + 0.8; t += 0.25) {
      const x = origin.x + direction.x * t, y = origin.y + direction.y * t, z = origin.z + direction.z * t;
      const w = this.waterAt(x, z);
      if (w && y < w.level + 0.05) return { distance: t, ...kind(w, x, z) };
      const g = this.groundAt(x, z);
      if (Number.isFinite(g) && y < g) return null;
    }
    // (Standing in it, looking down at it.)
    const here = this.waterAt(origin.x, origin.z);
    if (here && direction.y < -0.5 && origin.y - here.level < 2.2) return { distance: 1, ...kind(here, origin.x, origin.z) };
    return null;
  }

  #give(id, n = 1, at = null) {
    const left = this.inventory.add(Inventory.stack(id, n), this.hotbar?.index);
    if (left) {
      const p = at ?? this.camera.position;
      this.items.drop(Inventory.stack(id, left), p.x, p.y - (at ? -0.5 : 1), p.z);
    }
    return n - left;
  }

  /** Q: picks up, picks fruit, drinks, butchers, and uses what you've built (Shift: takes it down). */
  interact(ray, down = false) {
    if (this.ghost) return;
    // (Dragging a carcass: Q lets it go.)
    if (this.dragging) {
      const a = this.dragging;
      this.dragging = null;
      a.dragged = false;
      this.sound?.call('thump', 0, 0.4);
      return this.hotbar?.flash(`You let go of the ${NAMES[a.kind] ?? 'carcass'}`);
    }
    if (this.mount) return this.#dismount(true);
    if (this.riding) return this.#getOff(true);
    if (this.climbing) return this.#letGo(true);
    const t = this.#target(ray, down);
    // (An old mine cart on its rails, close by: in you get.)
    const cartAt = !t || t.kind !== 'item' ? this.mineCarts?.cartNear(this.camera.position.x, this.camera.position.y - this.controls.eyeHeight, this.camera.position.z) : null;
    if (cartAt) return this.#rideCart(cartAt);
    // (A pot held over snow: packed full of it, to melt over a fire for clean water.)
    const heldPot = this.inventory.slots[this.hotbar?.index ?? 0];
    if ((!t || t.kind === 'water') && heldPot?.id === 'pot' && !heldPot.brine && !heldPot.snow && this.onSnow?.()) {
      heldPot.snow = true;
      this.inventory.changed();
      this.sound?.call('step', 0, 0.4);
      this.#reach();
      return this.hotbar?.flash('The pot packed with snow: melt it over a fire for clean water');
    }
    if (!t) return this.hotbar?.flash('Nothing to pick up here');
    if (t.kind === 'vein') return this.hotbar?.flash(t.text);
    if (t.kind === 'item') {
      const stack = this.items.take(t.item);
      const left = this.inventory.add(stack, this.hotbar?.index);
      if (stack.id === 'kingsCrown' && !left && !this.crownTaken) {
        this.crownTaken = true;
        this.dirty = true;
        this.hotbar?.flash("The last king's crown: his reign is over");
      }
      if (left) {
        if (left === stack.count) {
          // (Your pack full: what's in your hand goes down where this lay, and this goes into your hand.)
          const i = this.hotbar?.index ?? 0, held = this.inventory.slots[i];
          if (!held) {
            this.items.untake(t.item);
            return this.hotbar?.flash('Your hands are full');
          }
          const at = t.item.item ?? t.item;
          this.inventory.slots[i] = null;
          this.inventory.changed();
          this.items.drop(held, at.x ?? this.camera.position.x, (at.y ?? this.camera.position.y - 1) + 0.2, at.z ?? this.camera.position.z);
          const rest = this.inventory.add(stack, i);
          if (rest) this.items.drop({ ...stack, count: rest }, this.camera.position.x, this.camera.position.y - 1, this.camera.position.z);
          this.sound?.call('pickup', 0, 0.5), this.#reach();
          this.dirty = true;
          return this.hotbar?.flash(`Dropped ${ITEMS[held.id].name.toLowerCase()}, took ${ITEMS[stack.id].name.toLowerCase()}`);
        }
        this.items.drop({ ...stack, count: left }, this.camera.position.x, this.camera.position.y - 1, this.camera.position.z);
      }
      this.sound?.call('pickup', 0, 0.5), this.#reach();
      this.dirty = true;
      // (An oyster prised off the sea bed: now and then there's a pearl in it.)
      if (stack.id === 'oyster' && Math.random() < 0.08) {
        this.#give('pearl', 1);
        this.#achieve('pearl');
        return this.hotbar?.flash('An oyster, and inside it, a pearl!');
      }
      return this.hotbar?.flash(`${ITEMS[stack.id].name}${stack.count > 1 ? ` ×${stack.count}` : ''}`);
    }
    if (t.kind === 'carcass' && this.#draggable(t.animal) && this.inventory.slots[this.hotbar?.index ?? 0]?.id === 'rope') {
      if (t.animal.mirrored) return this.hotbar?.flash('Online, only the host can drag a carcass');
      this.dragging = t.animal;
      t.animal.dragged = true;
      this.sound?.call('brush', 0, 0.5);
      return this.hotbar?.flash(`The rope round the ${NAMES[t.animal.kind] ?? 'carcass'}: drag it home, slowly (Q: let go)`);
    }
    if (t.kind === 'carcass') {
      const got = this.wildlife.butcher(t.animal);
      this.grime = Math.min(1, (this.grime ?? 0) + 0.25); // (bloody work)
      if (!got) return;
      const lines = [];
      for (const st of got.stuck ?? []) this.#give(st.id, st.count ?? 1, t.animal) && lines.push(ITEMS[st.id].name);
      for (const [id, n] of Object.entries(got)) {
        this.#give(id, n, t.animal);
        lines.push(`${ITEMS[id].name} ×${n}`);
      }
      this.sound?.call('chop', 0, 0.4);
      return this.hotbar?.flash(lines.join(', '));
    }
    if (t.kind === 'sheep') {
      const a = t.animal, i = this.hotbar.index, held = this.inventory.slots[i];
      if (held?.id === 'shears') {
        if (a.young || (a.sheared && this.wildlife.time - a.sheared <= 480)) return this.hotbar?.flash(t.text);
        this.wildlife.shear(a);
        this.inventory.wear(i, 1);
        this.#give('wool', 2 + Math.floor(Math.random() * 2), a);
        this.sound?.call('shear', 0, 0.5);
        this.sound?.call('baa', 0, 0.4);
        this.dirty = true;
        return this.hotbar?.flash('Sheared: wool');
      }
      if (held?.id === 'wheat') {
        this.inventory.remove('wheat', 1);
        const lamb = this.wildlife.feed(a);
        this.sound?.call('baa', 0, 0.4);
        this.dirty = true;
        return this.hotbar?.flash(lamb ? 'A lamb!' : 'Fed');
      }
      return this.hotbar?.flash(t.text);
    }
    if (t.kind === 'goat') {
      const a = t.animal, i = this.hotbar.index, held = this.inventory.slots[i];
      if (held?.id === 'pail') {
        if (!t.ready) return this.hotbar?.flash(t.text);
        a.milked = this.wildlife.time;
        this.inventory.wear(i, 1);
        // (Less in the winter, more with her kid at foot in the spring.)
        const n = (this.winter ?? 0) > 0.6 ? 1 : 2;
        this.#give('milk', n, a);
        this.sound?.call('pour', 0, 0.4);
        this.sound?.call('goat', 0, 0.3);
        this.dirty = true;
        return this.hotbar?.flash(`Goat's milk ×${n}: drink it fresh or make cheese by a fire (it sours in a day)`);
      }
      if (held && FOWL_FOOD.has(held.id) && !a.young) {
        this.inventory.remove(held.id, 1);
        const kid = this.wildlife.feed(a);
        this.sound?.call('goat', 0, 0.4);
        this.dirty = true;
        return this.hotbar?.flash(kid ? 'A kid!' : 'Fed');
      }
      return this.hotbar?.flash(t.text);
    }
    if (t.kind === 'fowl') {
      const a = t.animal, held = this.inventory.slots[this.hotbar.index];
      if (!held || !FOWL_FOOD.has(held.id) || a.young) return this.hotbar?.flash(t.text);
      this.inventory.remove(held.id, 1);
      const chick = this.wildlife.feed(a);
      this.sound?.call(a.kind === 'turkey' ? 'gobble' : 'quack', 0, 0.4);
      this.dirty = true;
      return this.hotbar?.flash(chick ? `A ${a.kind === 'duck' ? 'duckling' : 'poult'}!` : 'Fed');
    }
    if (t.kind === 'horse') {
      const a = t.animal, held = this.inventory.slots[this.hotbar.index];
      if (HORSE_FOOD[held?.id]) {
        this.inventory.remove(held.id, 1);
        a.hunger = Math.min(100, (a.hunger ?? 50) + HORSE_FOOD[held.id]);
        this.sound?.call('eat', 0, 0.4);
        this.dirty = true;
        const foal = this.wildlife.feed(a);
        if (foal) return this.hotbar?.flash(foal.kind === 'mule' ? 'A foal: a mule!' : `A foal: a little ${NAMES[foal.kind]}!`);
        return this.hotbar?.flash(a.hunger > 90 ? 'Fed: it has had its fill' : 'Fed');
      }
      if ((held?.id === 'saddle' || held?.id === 'greatSaddle') && a.kind === 'donkey') return this.hotbar?.flash(t.text);
      if ((held?.id === 'saddle' || held?.id === 'greatSaddle') && !a.saddled && !a.young) {
        this.inventory.remove(held.id, 1);
        a.saddled = held.id === 'greatSaddle' ? 'great' : true;
        this.dirty = true;
        this.sound?.call('place', 0, 0.5);
        return this.hotbar?.flash('Saddled: Q to ride');
      }
      if (held?.id === 'saddlebags' && !a.bags && !a.young) {
        this.inventory.remove('saddlebags', 1);
        a.bags = new Inventory(PACK_SLOTS[a.kind] ?? 8);
        this.dirty = true;
        this.sound?.call('place', 0, 0.45);
        return this.hotbar?.flash(`${a.kind === 'horse' ? 'Saddlebags' : 'Packs'} on: B close by it (or riding it) to open them`);
      }
      if (a.saddled && !down) return this.#ride(a);
      a.led = !a.led;
      return this.hotbar?.flash(a.led ? `Leading the ${NAMES[a.kind]}` : 'You let it go: it will stay about here');
    }
    if (t.kind === 'fruit') {
      if (!t.ripe || t.picked) return this.hotbar?.flash(t.text);
      const id = FRUIT[t.tree.type];
      const n = id === 'apple' ? 2 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 3);
      this.#give(id, n);
      this.harvested.set(t.tree.key, this.time);
      (this.pickedAt ??= new Map()).set(t.tree.key, { x: t.tree.x, z: t.tree.z });
      this.sound?.call('pickup', 0, 0.5), this.#reach();
      return this.hotbar?.flash(`${ITEMS[id].name} ×${n}`);
    }
    if (t.kind === 'vine') {
      if (t.pulled) return this.hotbar?.flash(t.text);
      const n = 1 + (Math.random() < 0.5 ? 1 : 0);
      this.#give('vine', n);
      (this.vined ??= new Map()).set(t.tree.key, this.time);
      this.sound?.call('rustle', 0, 0.5);
      if (this.#thorns(0.2, 'thorny stems')) return;
      return this.hotbar?.flash(`${ITEMS.vine.name} ×${n}`);
    }
    if (t.kind === 'mushroom') {
      this.mushrooms.take(t.mushroom);
      this.#give('mushroom', 1);
      this.dirty = true;
      this.sound?.call('pickup', 0, 0.4);
      return this.hotbar?.flash('Mushroom');
    }
    if (t.kind === 'structure') return this.#useStructure(t.structure, down);
    if (t.kind === 'treeFind') {
      const f = t.find, season = seasonUniforms.uSeasonTime.value;
      if (t.empty || (f.kind === 'nest' && (season <= 0.25 || season >= 1.6))) return this.hotbar?.flash(t.text);
      this.treeFinds.take(f, this.worldDays ?? 0);
      this.dirty = true;
      if (f.kind === 'nest') {
        const n = 2 + Math.floor(Math.random() * 3);
        this.#give('rawEgg', n);
        this.sound?.call('pickup', 0, 0.4);
        return this.hotbar?.flash(`Eggs ×${n}`);
      }
      const held = this.inventory.slots[this.hotbar.index], torch = (held?.id === 'torch' || held?.id === 'coalTorch');
      const n = 2 + Math.floor(Math.random() * 3);
      this.#give('honey', n);
      this.sound?.call('flybuzz', 0, 0.8);
      this.#give('beeswax', 1);
      if (!torch) {
        this.survival.hurt((6 + Math.random() * 6) * (this.inventory.hands ? 0.6 : 1) * (this.inventory.head ? 0.7 : 1), 'bee stings');
        this.survival.hurtFlash = 1;
        return this.hotbar?.flash(`Honey ×${n}, and stung all over`);
      }
      return this.hotbar?.flash(`Honey ×${n}: the smoke kept them quiet`);
    }
    if (t.kind === 'scoop') {
      if (this.cooldown > 0) return;
      // (The salt flats: a crust of it, thick: far more than a pot of sea water gives.)
      const n = t.id === 'salt' ? 3 + Math.floor(Math.random() * 4) : 2;
      this.#give(t.id, n);
      this.cooldown = 0.8;
      this.#animate('chop', 0.4);
      this.sound?.call('dig', 0, 0.5);
      return this.hotbar?.flash(`${ITEMS[t.id].name} ×${n}`);
    }
    if (t.kind === 'water') {
      const i = this.hotbar.index, held = this.inventory.slots[i];
      if (held?.id === 'pot' && t.salty) {
        held.brine = true;
        this.inventory.changed();
        this.sound?.call('drink', 0, 0.4);
        return this.hotbar?.flash('A pot of sea water: boil it on a fire for salt');
      }
      if (t.salty) return this.hotbar?.flash(t.text);
      if (held?.id === 'waterskin') {
        held.water = ITEMS.waterskin.holds;
        held.clean = t.clean;
        this.inventory.changed();
        this.sound?.call('drink', 0, 0.4);
        return this.hotbar?.flash(t.clean ? 'Filled with running water' : 'Filled with still water: boil it on a fire first');
      }
      const sick = this.survival.consume({ thirst: 22, sick: t.clean ? 0.03 : 0.15 });
      this.sound?.call('drink', 0, 0.5), this.#reach();
      return this.hotbar?.flash(sick ? 'You drink... it tastes foul: you feel feverish' : 'You drink');
    }
  }

  #useStructure(s, down) {
    if (down && s.type === 'keepAltar') return this.hotbar?.flash('It is cut from the living rock: it will not move');
    if (down && s.type === 'mural') return this.hotbar?.flash('The old stone is set deep: it will not move');
    if (down) {
      // Taking it back down.
      if (s.lit) return this.hotbar?.flash('Too hot to take down: let it burn out');
      if (s.contents && s.contents.slots.some(Boolean)) return this.hotbar?.flash('Empty it first');
      // (A blueprint half up: what's been put into it comes back too.)
      if (s.data?.bpOf && this.mode === 'survival' && s.data.bp > 0 && !this.structures.isBuilt(s)) this.#give(BLUEPRINT_MATS[s.type]?.[0] ?? 'log', s.data.bp, s);
      for (const st of this.structures.takeAll(s)) this.#give(st.id, st.count ?? 1, s);
      if (s.type === 'plot') {
        this.structures.remove(s);
        this.sound?.call('dig', 0, 0.6);
        return this.hotbar?.flash('The plot filled in');
      }
      if (this.inventory.room(s.type) < 1) return this.hotbar?.flash('Your hands are full');
      this.inventory.add(Inventory.stack(s.type, 1));
      this.structures.remove(s);
      this.sound?.call('place', 0, 0.5);
      return this.hotbar?.flash(`${ITEMS[s.type].name} taken down`);
    }
    // A blueprint: one more piece of it put up, carried from your hands to
    // its place (in testing and creative, nothing needed; else one of what
    // it's made of, from your pack).
    if (this.structures.isBlueprint(s)) return this.insta ? this.#instaBuild(s) : this.#addPiece(s);
    if (this.insta && this.mode !== 'survival' && this.structures.siteNeeds(s)) return this.#instaBuild(s);
    // (Testing and creative: the blueprint first, then each stage of it
    // put up in turn, one a press, nothing brought.)
    const step = this.mode !== 'survival' ? this.structures.advance(s) : null;
    if (step) {
      this.sound?.call('place', 0, 0.6);
      this.dirty = true;
      return this.hotbar?.flash(step.built ? `The ${ITEMS[s.type]?.name.toLowerCase() ?? 'building'} is built` : `Stage ${step.index} of ${step.of} up: ${step.name}. Q again for the next`);
    }
    // What's done at it: cooked meat, bars, jerky, stew, a boiled waterskin.
    const done = this.structures.takeDone(s);
    if (done.length) {
      for (const st of done) {
        const left = this.inventory.add({ ...st }, this.hotbar.index);
        if (left) this.items.drop({ ...st, count: left }, s.x, s.y + 1, s.z);
      }
      this.sound?.call('pickup', 0, 0.5), this.#reach();
      return this.hotbar?.flash(done.map((st) => ITEMS[st.id].name).join(', '));
    }
    switch (s.type) {
      case 'keepAltar':
        return this.#offer(s);
      case 'mural':
        return this.#readMural(s);
      case 'chest':
        if (s.ruinKey?.startsWith('wreck:')) this.#achieve('wreck');
        if (s.ruinKey?.startsWith('sunken:')) this.#achieve('sunkenWreck');
        this.sound?.call('chestOpen', 0, 0.8);
        this.hud.openChest(s.contents, this.inventory);
        return this.#menu(true);
      case 'cellar':
        this.sound?.call('chestOpen', 0, 0.8);
        this.hud.openChest(s.contents, this.inventory, 'Root cellar', 'Click to move a stack across · cool and dark: food in here never spoils · E or Esc to close');
        return this.#menu(true);
      case 'fishTrap': {
        if (!s.caught) return this.hotbar?.flash('Nothing in it yet');
        const n = s.caught;
        s.caught = 0;
        s.catchMesh.visible = false;
        this.#give('rawFish', n, s);
        this.dirty = true;
        this.sound?.call('splash', 0, 0.3);
        return this.hotbar?.flash(n > 1 ? `${n} fish from the trap` : 'A fish from the trap');
      }
      case 'gate':
      case 'fenceGate':
      case 'barnDoor':
      case 'logDoor':
      case 'plankDoor':
      case 'stoneDoor':
      case 'cutDoor':
        // (A door, a gate: swung open or shut. Not while you're standing in its way.)
        this.structures.toggle(s);
        this.#reach();
        return this.sound?.call(s.open ? 'doorOpen' : 'doorClose', 0, s.type === 'stoneDoor' || s.type === 'cutDoor' ? 0.8 : 0.65);
      case 'plot': {
        const crop = this.structures.harvest(s);
        if (!crop) return this.hotbar?.flash(this.#structureText(s));
        this.#achieve('harvest');
        const got = HARVEST[crop].map(([id, n]) => (this.#give(id, n, s), `${ITEMS[id].name} ×${n}`));
        this.sound?.call('pickup', 0, 0.5), this.#reach();
        this.dirty = true;
        return this.hotbar?.flash(got.join(', '));
      }
      case 'rope':
        return this.#climb(s);
      case 'ladder':
        return this.#climbLadder(s);
      case 'anvil':
        return this.#menu(this.hud.toggleCraft(this.inventory));
      case 'repairBench':
        return this.#repair();
      case 'shelf':
      case 'armourStand':
      case 'weaponRack':
        this.sound?.call('wood', 0, 0.35);
        this.hud.openChest(s.contents, this.inventory, s.type === 'shelf' ? 'Shelves' : s.type === 'armourStand' ? 'Armour stand' : 'Weapon rack', 'Click to move a stack across · E or Esc to close');
        return this.#menu(true);
      case 'hatchFloor':
        this.structures.toggle(s);
        return this.sound?.call(s.open ? 'doorOpen' : 'doorClose', 0, 0.6);
      case 'banner':
        this.sound?.call('brush', 0, 0.4);
        return this.hotbar?.flash(`The banner now bears ${this.structures.nextDesign(s)} (Q again: another; paint it with dyes)`);
      case 'chair':
        // (Sitting a while: rested, a little.)
        if (this.time < (this.satUntil ?? 0)) return this.hotbar?.flash('You sit, resting');
        this.satUntil = this.time + 8;
        this.sound?.call('creak', 0, 0.3);
        return this.hotbar?.flash('You sit a while and rest');
      case 'orchardApple':
      case 'orchardBerry':
      case 'plantedOak': {
        if ((s.growth ?? 0) < 1) return this.hotbar?.flash(this.#structureText(s));
        if (s.type === 'plantedOak') {
          // Felled: logs and sticks, and it comes again from the stump.
          s.growth = 0.2;
          this.structures.showPlant(s);
          this.#give('log', 4, s);
          this.#give('stick', 2, s);
          if (Math.random() < 0.4) this.#give('sapling', 1, s);
          this.sound?.call('treefall', 0, 0.6);
          this.stats.add('trees');
          this.dirty = true;
          return this.hotbar?.flash('Timber! Logs ×4, sticks ×2');
        }
        const r = this.#orchardRipe(s);
        if (!r.ripe || r.picked) return this.hotbar?.flash(this.#structureText(s));
        const id = s.type === 'orchardApple' ? 'apple' : 'berries', n = id === 'apple' ? 4 + Math.floor(Math.random() * 3) : 4 + Math.floor(Math.random() * 3);
        s.data = { ...(s.data ?? {}), picked: r.year };
        this.#give(id, n, s);
        this.sound?.call('pickup', 0, 0.5), this.#reach();
        this.dirty = true;
        this.structures.onChange?.();
        return this.hotbar?.flash(`${ITEMS[id].name} ×${n}`);
      }
      case 'trophyRack': {
        const i = this.hotbar.index, held = this.inventory.slots[i];
        if (s.trophy) {
          this.#give(s.trophy, 1, s);
          const was = s.trophy;
          s.trophy = null;
          this.structures.showTrophy(s);
          this.sound?.call('place', 0, 0.4);
          return this.hotbar?.flash(`${ITEMS[was].name} taken down`);
        }
        if (!held || ITEMS[held.id]?.group !== 'Trophies') return this.hotbar?.flash('Q with a trophy in hand to hang it up (antlers, claws, a skull, a fine fish, a great beast\'s)');
        s.trophy = held.id;
        this.inventory.take(i);
        this.structures.showTrophy(s);
        this.sound?.call('place', 0, 0.5);
        return this.hotbar?.flash(`${ITEMS[held.id].name} hung up for all to see`);
      }
      case 'sign':
        return this.#menu(this.hud.ask('What to write on the sign', s.data?.text ?? '', (text) => {
          this.#menu(false);
          if (text === null) return;
          s.data = { ...(s.data ?? {}), text: text.trim() };
          this.structures.showSign(s);
          this.structures.onChange?.();
          this.sound?.call('scrape', 0, 0.3);
        }));
      case 'beeBox': {
        const d = s.data ?? {}, honey = Math.floor(d.honey ?? 0), wax = Math.floor(d.wax ?? 0);
        if (!d.bees || (!honey && !wax)) return this.hotbar?.flash(this.#structureText(s));
        // (Taken with smoke, the bees stay quiet; taken bare, they sting, and
        // in the autumn, take it all and they've nothing for the winter.)
        const torch = TORCHES.has(this.inventory.slots[this.hotbar.index]?.id);
        if (honey) this.#give('honey', honey, s);
        if (wax) this.#give('beeswax', wax, s);
        d.honey -= honey;
        d.wax -= wax;
        this.dirty = true;
        this.sound?.call('flybuzz', 0, 0.8);
        this.#achieve('honey');
        const got = [honey ? `Honey ×${honey}` : '', wax ? `beeswax ×${wax}` : ''].filter(Boolean).join(', ');
        const late = seasonUniforms.uSeasonTime.value > 2.2 ? ' (leave them some for the winter)' : '';
        if (!torch) {
          this.survival.hurt((4 + Math.random() * 5) * (this.inventory.hands ? 0.6 : 1) * (this.inventory.head ? 0.7 : 1), 'bee stings');
          this.survival.hurtFlash = 1;
          return this.hotbar?.flash(`${got}, and stung${late}`);
        }
        return this.hotbar?.flash(`${got}: the smoke kept them quiet${late}`);
      }
      case 'coop': {
        const eggs = Math.floor(s.eggs ?? 0), feathers = Math.floor(s.feathers ?? 0);
        if (!eggs && !feathers) return this.hotbar?.flash(this.#structureText(s));
        if (eggs) this.#give('rawEgg', eggs, s);
        if (feathers) this.#give('feather', feathers, s);
        s.eggs -= eggs;
        s.feathers -= feathers;
        this.dirty = true;
        this.sound?.call('pickup', 0, 0.5), this.#reach();
        return this.hotbar?.flash([eggs ? `Eggs ×${eggs}` : '', feathers ? `feathers ×${feathers}` : ''].filter(Boolean).join(', '));
      }
      case 'bed':
      case 'bedroll':
      case 'strawBed':
      case 'fancyBed':
        return this.#sleep(s);
      case 'sailboat':
        if (!this.structures.isBuilt(s)) return this.hotbar?.flash('She isn\'t finished yet');
        if (this.controls.crouch) {
          this.sound?.call('chestOpen', 0, 0.8);
          this.hud.openChest(s.contents, this.inventory, 'The hold', 'Click to move a stack across · E or Esc to close');
          return this.#menu(true);
        }
        return this.#board(s);
      case 'raft':
      case 'canoe':
        return this.#board(s);
      case 'zipLine':
        if (!this.structures.isBuilt(s)) return this.hotbar?.flash('Not strung yet');
        return this.#zip(s);
      case 'snare':
        if (!s.caught) return this.hotbar?.flash('Nothing yet');
        s.caught = false;
        s.catchMesh.visible = false;
        this.sound?.call('pickup', 0, 0.5), this.#reach();
        this.#give('rawMeat', 1);
        this.dirty = true;
        return this.hotbar?.flash('A rabbit: raw meat');
      default:
        return this.hotbar?.flash(this.#structureText(s));
    }
  }

  // --- Skills and achievements ------------------------------------------------------

  /** Points in a skill (see Progress): a word when it goes up a level. */
  skill(id, n) {
    if (this.mode !== 'survival' || !this.survival.alive) return;
    const up = this.record.add(id, n);
    if (!up) return;
    const sk = SKILLS.find((s) => s.id === id);
    this.hud.toast(`${sk.name}: level ${up}. ${sk.what}`);
    if (up >= 5) this.#achieve('skill5');
    if (up >= 10) this.#achieve('skill10');
    this.hud.renderSkills(this.record);
    this.dirty = true;
  }

  skillLevel(id) {
    return this.record.level(id);
  }

  #achieve(id) {
    if (this.mode !== 'survival') return;
    const a = this.record.achieve(id, this.age);
    if (!a) return;
    this.hud.toast(`★ Achievement: ${a.name}. ${a.what}`);
    this.sound?.call('craft', 0, 0.6);
    this.hud.renderSkills(this.record);
    this.dirty = true;
  }

  // Now and then: the achievements that come of how things stand (and points for creeping up on animals).
  #progressStep(dt, e) {
    if (this.mode !== 'survival' || !this.survival.alive) return;
    const c = this.controls, cam = this.camera.position;
    if (c.crouch && c.moving && this.walking) {
      const near = this.wildlife.animals.some((a) => a.alive && !a.tame && !a.boss && Math.abs(a.x - cam.x) < 30 && Math.abs(a.z - cam.z) < 30 && (a.fear ?? 0) < 0.5 && !(a.herd?.fleeTime > 0));
      if (near) this.skill('sneaking', dt * 0.6);
    }
    if (e.hotSpring) this.#achieve('hotspring');
    if (e.cave !== null && e.cave !== undefined && cam.y < this.generator().getHeight(cam.x, cam.z) - 12) this.#achieve('cave');
    this.progressWait = (this.progressWait ?? 0) - dt;
    if (this.progressWait > 0) return;
    this.progressWait = 2;
    const has = (id) => this.inventory.count(id) > 0;
    if (this.age >= 7) this.#achieve('week');
    if (this.age >= 30) this.#achieve('month');
    if (this.age >= 4 * (this.config.daysPerSeason ?? 12)) this.#achieve('year');
    if (this.progress.has('ironBar') || has('ironBar')) this.#achieve('iron');
    if (this.progress.has('steelBar') || has('steelBar')) this.#achieve('steel');
    if (has('salt')) this.#achieve('salt');
    if (has('honey')) this.#achieve('honey');
    if (has('rawEgg')) this.#achieve('eggs');
    const built = this.structures.list;
    if (built.some((s) => s.type === 'campfire' && s.lit)) this.#achieve('fire');
    if (built.some((s) => s.type === 'leanTo' || /[rR]oof$/.test(s.type))) this.#achieve('shelter');
    if (built.some((s) => s.type === 'logBridge' || s.type === 'ropeBridge')) this.#achieve('bridge');
    if (built.filter((s) => /^(stone|cut)(StoneWall|Wall|Window|Door)$/.test(s.type) || s.type === 'cutStoneWall').length >= 8) this.#achieve('stonehouse');
    const tame = this.wildlife.animals.filter((a) => a.tame && a.alive);
    if (tame.some((a) => EQUINE.has(a.kind))) this.#achieve('horse');
    if (tame.some((a) => a.kind === 'sheep' || a.kind === 'goat' || a.kind === 'turkey' || a.kind === 'duck')) this.#achieve('flock');
    if ((this.ruinsSeen?.size ?? 0) > 0) this.#achieve('ruin');
    if (this.keep?.open) this.#achieve('keep');
    this.hud.skillsButton(this.record);
    this.#guideStep();
  }

  // The first steps of a life, one at a time (the next shown at the top of
  // the screen till it's done), and this life's three ambitions, each with
  // its reward (in your pack, or at your feet). See Guide.js.
  #guideStep() {
    const g = this.guide;
    if (!g) return;
    while (g.step < STEPS.length && STEPS[g.step].done(this)) {
      g.step++;
      this.dirty = true;
      this.sound?.call('pickup', 0, 0.35);
      if (g.step < STEPS.length) this.hotbar?.flash(`Done. Next: ${STEPS[g.step].text}`);
    }
    this.hud.goal?.(g.step < STEPS.length && this.mode === 'survival' ? `${g.step + 1} of ${STEPS.length}: ${STEPS[g.step].text}` : null);
    for (const a of g.ambitions) {
      const def = ambition(a.id);
      if (a.done || !def?.done(this)) continue;
      a.done = true;
      this.dirty = true;
      const got = [];
      for (const [id, n] of def.reward) {
        const st = Inventory.stack(id, n);
        const left = this.inventory.add(st);
        if (left) { const p = this.camera.position; this.items.drop({ ...st, count: left }, p.x, p.y - 1.4, p.z); }
        got.push(`${n} ${(ITEMS[id]?.name ?? id).toLowerCase()}`);
      }
      this.hud.toast(`◆ Ambition: ${def.text}. Your reward: ${got.join(', ')}`);
      this.sound?.call('craft', 0, 0.6);
    }
    this.hud.ambitions = g.ambitions.map((a) => ({ text: ambition(a.id)?.text ?? a.id, done: a.done, reward: (ambition(a.id)?.reward ?? []).map(([id, n]) => `${n} ${(ITEMS[id]?.name ?? id).toLowerCase()}`).join(', ') }));
  }

  // B: your horse's saddlebags (riding it, or close by it).
  #openBags() {
    const p = this.camera.position;
    const a = this.mount ?? this.wildlife.animals.filter((h) => h.tame && h.bags && h.alive && !h.gone && Math.hypot(h.x - p.x, h.z - p.z) < 5).sort((u, v) => Math.hypot(u.x - p.x, u.z - p.z) - Math.hypot(v.x - p.x, v.z - p.z))[0];
    if (!a?.bags) return this.hotbar?.flash(this.mount ? 'It has no saddlebags' : 'No horse, donkey or mule with packs close by');
    this.sound?.call('rustle', 0, 0.4);
    this.hud.openChest(a.bags, this.inventory, a.kind === 'horse' ? 'Saddlebags' : `The ${NAMES[a.kind]}'s packs`, `Click to move a stack across · your ${NAMES[a.kind]} carries these · B, E or Esc to close`);
    return this.#menu(true);
  }

  // At the repair bench, a worn tool in hand: mended good as new, for a
  // little of what it was made of (less the less worn it is: never more
  // than half a new one's).
  #repair() {
    const i = this.hotbar.index, s = this.inventory.slots[i], item = s && ITEMS[s.id];
    if (!item?.durability) return this.hotbar?.flash('Hold a worn tool, weapon or armour and Q at the bench to mend it');
    // (A tool or weapon as good as new, and leather to hand: its grip bound in leather, and it lasts half as long again.)
    if (s.dur >= item.durability) {
      if (s.wrapped || !item.tool) return this.hotbar?.flash(s.wrapped ? 'It needs no mending, and its grip is bound already' : 'It needs no mending');
      if (!this.inventory.count('deerSkin')) return this.hotbar?.flash('It needs no mending. With leather (tanned hide) you could bind its grip: it would last half as long again');
      this.inventory.remove('deerSkin', 1);
      s.wrapped = true;
      this.inventory.changed();
      this.sound?.call('rustle', 0, 0.5);
      this.skill?.('crafting', 2);
      return this.hotbar?.flash(`${item.name}: its grip bound in leather. It will last half as long again`);
    }
    const r = RECIPES.find((x) => x.id === s.id);
    const worn = 1 - s.dur / item.durability;
    const cost = Object.entries(r?.needs ?? { stick: 1 }).map(([k, n]) => [k, Math.max(1, Math.round(n * 0.45 * worn * (1 - 0.05 * this.skillLevel('crafting'))))]);
    const short = cost.filter(([k, n]) => this.inventory.count(k) < n);
    if (short.length) return this.hotbar?.flash(`To mend it: ${cost.map(([k, n]) => `${ITEMS[k].name.toLowerCase()} ×${n}`).join(', ')}`);
    for (const [k, n] of cost) this.inventory.remove(k, n);
    s.dur = item.durability;
    this.inventory.changed();
    this.sound?.call('grind', 0, 0.6);
    this.skill?.('crafting', 2);
    return this.hotbar?.flash(`${item.name} mended (${cost.map(([k, n]) => `${ITEMS[k].name.toLowerCase()} ×${n}`).join(', ')})`);
  }

  /** R: drops one of what's in your hand (Shift: the whole stack). */
  drop(all) {
    const i = this.hotbar.index;
    const s = this.inventory.take(i, all);
    if (!s) return;
    this.camera.getWorldDirection(dir);
    const p = this.camera.position;
    this.items.drop(s, p.x + dir.x * 1.2, p.y - 0.4, p.z + dir.z * 1.2);
    this.sound?.call('thump', 0, 0.25);
    this.hotbar?.flash(`Dropped ${ITEMS[s.id].name.toLowerCase()}${s.count > 1 ? ` ×${s.count}` : ''}`);
  }

  /** Makes something (if you've what it needs). */
  craft(id, ri = null) {
    // (The way of making it that was clicked; or the first you've the makings for.)
    const ways = RECIPES.filter((x) => x.id === id);
    const r = (ri !== null && RECIPES[ri]?.id === id ? RECIPES[ri] : null) ?? ways.find((x) => Object.entries(x.needs).every(([k, n]) => this.inventory.count(k) >= n)) ?? ways[0];
    if (!r) return;
    const tier = tierOf(id);
    if (!this.unlocked(tier)) return this.hotbar?.flash(`Not yet: ${tier.tag.toLowerCase()} first`);
    if (r.at === 'anvil' && !this.hud.stations?.anvil) return this.hotbar?.flash('Forge that at an anvil: stand by one');
    if (r.at === 'fire' && !this.hud.stations?.fire) return this.hotbar?.flash('Make that by a lit fire: stand by one');
    if (r.at === 'bench' && (this.hud.stations?.bench ?? 0) < (r.bench ?? 1) && this.mode === 'survival') return this.hotbar?.flash(`Make that at a ${BENCH_NAMES[r.bench ?? 1]}: stand by one`);
    if (r.uses && !r.uses.some((t) => this.inventory.count(t) > 0)) return this.hotbar?.flash(`That needs ${usesText(r)} in your pack to make`);
    if (!Object.entries(r.needs).every(([k, n]) => this.inventory.count(k) >= n)) return this.hotbar?.flash('Not enough to make that');
    for (const [k, n] of Object.entries(r.needs)) this.inventory.remove(k, n);
    const n = r.makes ?? 1;
    const got = this.#give(id, n);
    this.skill('crafting', 1);
    this.stats.add('crafted', n);
    this.sound?.call('craft', 0, 0.5);
    this.hotbar?.flash(`Made: ${ITEMS[id].name}${n > 1 ? ` ×${n}` : ''}${got < n ? ' (some on the ground: no room)' : ''}`);
  }

  // --- Using what's in your hand -------------------------------------------------------

  /** The mouse pressed down (a bow starts to draw). */
  press() {
    if (this.ghost) return;
    if (!this.acting || !this.survival.alive || this.hud.busy || this.riding) return;
    if (this.line?.fight) return void (this.reeling = true);
    const s = this.inventory.slots[this.hotbar.index];
    if (BOWS.has(s?.id) && this.cooldown <= 0) {
      if (!this.#ammo()) return this.hotbar?.flash('No arrows (make some: a stick and a flint)');
      this.drawing = { since: this.time };
      this.sound?.call('creak', 0, 0.12);
    }
  }

  /** Click: uses what you're holding, at what you point at. */
  use(ray, placeTorch) {
    if (this.ghost) return;
    if (!this.acting || !this.survival.alive || this.hud.busy || this.sleeping) return;
    const i = this.hotbar.index;
    const s = this.inventory.slots[i];
    const { origin, direction } = this.#ray(ray);
    // (Letting fly with a bow, and reeling in, don't wait on the cooldown.)
    if (BOWS.has(s?.id)) return this.#loose(i, origin, direction);
    if (s?.id === 'fishingRod') return this.#fish(i, origin, direction);
    if (s?.id === 'crossbow') return this.#crossbow(i, origin, direction);
    if (this.cooldown > 0) return;
    const item = s && ITEMS[s.id];
    if (!s) return this.#bareHands(origin, direction);
    // A blade to the grindstone.
    // (Testing: a spawner sets its animal down where you click.)
    if (ITEMS[s.id]?.spawns) {
      const hit = this.solidHit(origin, direction, 60);
      const at = hit?.point ?? origin.clone().addScaledVector(direction, 8);
      const a = ITEMS[s.id].boss ? this.wildlife.spawnBoss(ITEMS[s.id].boss, at.x, at.z) : this.wildlife.spawn(ITEMS[s.id].spawns, at.x, at.z);
      if (a && ITEMS[s.id].male) (a.antlers = true), (a.scale *= 1.12);
      this.cooldown = 0.3;
      return this.hotbar?.flash(a ? (a.boss ? a.boss.name : `A ${ITEMS[s.id].name.replace(' spawner', '').toLowerCase()}`) : 'It can\'t stand there');
    }
    const stone = BLADES.has(s.id) ? this.structures.pick(origin, direction, REACH)?.structure : null;
    if (stone?.type === 'grindstone') return this.#grind(i, s);
    if (s.id === 'sickle') {
      // Cutting the long grass: round where you look, on the ground ahead.
      const at = this.solidHit?.(origin, direction, 4)?.point ?? origin.clone().addScaledVector(direction.clone().setY(0).normalize(), 1.8);
      const mown = this.cutGrass?.(at.x, at.z, 1.8) ?? 0;
      this.inventory.wear(i, 1);
      // (Wild crops in the sweep of the blade: their grain or roots, and maybe their seed.)
      const reaped = this.items.wildNear?.(at.x, at.z, 2.4) ?? []; // (anywhere in a patch)
      if (reaped.length) {
        this.cooldown = 0.45;
        this.#animate('chop', 0.35);
        this.sound?.call('brush', 0, 0.8);
        const got = {};
        for (const it of reaped) {
          this.items.take({ kind: 'ground', item: it });
          const crop = ITEMS[it.id].wild, seed = `seed${crop[0].toUpperCase()}${crop.slice(1)}`;
          const n = crop === 'corn' ? 1 + Math.floor(Math.random() * 2) : 2 + Math.floor(Math.random() * 2);
          got[crop] = (got[crop] ?? 0) + n;
          if (Math.random() < 0.6) got[seed] = (got[seed] ?? 0) + 1 + Math.floor(Math.random() * 2);
        }
        for (const [id, n] of Object.entries(got)) this.#give(id, n, { x: at.x, y: at.y + 0.3, z: at.z });
        this.dirty = true;
        return this.hotbar?.flash(Object.entries(got).map(([id, n]) => `${ITEMS[id].name} ×${n}`).join(', '));
      }
      this.cooldown = 0.45;
      this.#animate('chop', 0.35);
      this.sound?.call('brush', 0, 0.7);
      if (!mown) return; // (nothing standing there to cut)
      // (Straight into your pack, never left lying about: if there's no room, it's left in the swathe.)
      if (Math.random() < 0.08) {
        const seed = ['seedWheat', 'seedCarrot'][Math.floor(Math.random() * 2)];
        if (this.inventory.add(Inventory.stack(seed, 1), this.hotbar?.index)) return this.hotbar?.flash('No room for the seeds');
        return this.hotbar?.flash('Seeds, in the cut grass');
      }
      // (Standing grass, cut: an armful of straw, for a bed.)
      if (mown >= 4) {
        const n = mown >= 12 ? 2 : 1;
        const left = this.inventory.add(Inventory.stack('straw', n), this.hotbar?.index);
        if (left >= n) return this.hotbar?.flash('No room for the straw');
        this.sound?.call('brush', 0, 0.6);
        return this.hotbar?.flash(`Straw ×${n - left}`);
      }
      return;
    }
    if (s.id === 'hoe') {
      const plotAt = this.structures.pick(origin, direction, REACH)?.structure;
      if (plotAt?.type === 'plot') return this.hotbar?.flash(this.#structureText(plotAt));
      return this.#dig(i);
    }
    if (s.id === 'shovel') return this.digging ? this.#shovel(i, origin, direction) : this.hotbar?.flash('No digging any more: the shovel can be dropped');
    if (s.id === 'pail') return this.#bucket(s, origin, direction);
    if (AXES[s.id]) return this.#axe(i, origin, direction, AXES[s.id] * (1 + 0.06 * this.skillLevel('woodcutting')) * (s.honed > 0 ? 1.33 : 1));
    if (PICKS[s.id]) return this.#mine(i, origin, direction, PICKS[s.id] * (1 + 0.06 * this.skillLevel('mining')));
    if (SPEARS.has(s.id)) return this.#stab(i, origin, direction);
    if (SWORDS.has(s.id)) return this.#stab(i, origin, direction, true);
    const built = this.structures.pick(origin, direction, REACH);
    const at = built?.structure;
    // A torch you've set down, cold, to light.
    const torch = this.torches?.alongRay(origin, direction, REACH);
    const toLight = torch && !torch.lit && (!built || torch.group.position.distanceTo(origin) < built.distance + 0.3) ? torch : null;
    if (toLight && (LIGHTERS.has(s.id) || TORCHES.has(s.id))) {
      this.#animate('use', 0.3);
      this.cooldown = 0.5;
      if (!TORCHES.has(s.id)) {
        this.sound?.call('strike', 0, 0.5);
        this.inventory.wear(i, 1);
        if (Math.random() < 0.3) return this.hotbar?.flash('Sparks, but it didn’t catch: again');
      }
      this.torches.light(toLight);
      this.sound?.call('ignite', 0, 0.5);
      return this.hotbar?.flash('The torch is burning');
    }
    // A clutch of spiders' egg sacs in a den, burnt with the torch in your
    // hand: they flare up and shrivel, and fewer spiders will come out of
    // the den. Those about come for you.
    const clutch = TORCHES.has(s.id) ? this.eggs?.pick(origin, direction, REACH) : null;
    // (Or a web: it flares up and is gone, and won't catch you.)
    const web = TORCHES.has(s.id) ? this.eggs?.pickWeb(origin, direction, REACH) : null;
    if (web && (!clutch || web.distance < clutch.distance) && (!built || web.distance < built.distance + 0.3)) {
      this.#animate('use', 0.3);
      this.cooldown = 0.5;
      this.eggs.burnWeb(web);
      this.sound?.call('ignite', 0, 0.5);
      this.sound?.call('crackle', 0, 0.5);
      this.spiders?.webBurnt?.(web.web);
      this.dirty = true;
      return this.hotbar?.flash('The web flares up and shrivels away');
    }
    if (clutch && (!built || clutch.distance < built.distance + 0.3)) {
      this.#animate('use', 0.3);
      this.cooldown = 0.5;
      this.eggs.burn(clutch);
      this.sound?.call('ignite', 0, 0.6);
      this.sound?.call('crackle', 0, 0.7);
      this.sound?.call('hiss', 0, 0.35);
      this.spiders?.alarm?.(clutch.clutch.x, clutch.clutch.y, clutch.clutch.z, 30);
      this.dirty = true;
      return this.hotbar?.flash('The egg sacs catch and shrivel: fewer spiders will come out of this den');
    }
    // A campfire lit from the torch in your hand.
    if (TORCHES.has(s.id) && this.structures.isFire(at) && !at.lit) {
      this.#animate('use', 0.3);
      this.cooldown = 0.5;
      if (!this.structures.light(at)) return this.hotbar?.flash('Nothing to burn: add a log');
      this.sound?.call('ignite', 0, 0.6);
      return this.hotbar?.flash('The fire catches');
    }
    if (LIGHTERS.has(s.id)) {
      this.#animate('use', 0.3);
      this.cooldown = 0.5;
      this.sound?.call('strike', 0, 0.5);
      this.inventory.wear(i, 1);
      // Struck at something that'll burn (a tree, a bush, a fallen log,
      // something built of wood): it may catch, and the fire spreads.
      if (!this.structures.isFire(at)) {
        const tree = this.trees.pick(origin, direction, REACH);
        const fallen = this.felling.pickFallen(origin, direction, REACH);
        const WOODEN = new Set(['wall', 'gate', 'fence', 'fenceGate', 'stall', 'hitchPost', 'trough', 'hayRack', 'stake', 'chest', 'bed', 'bedroll', 'strawBed', 'fancyBed', 'dryingRack', 'tanningRack', 'roof', 'raft', 'woodFloor', 'woodWindow', 'logWall', 'plankWall', 'logFloor', 'logStairs', 'plankStairs', 'logRoof', 'shingleRoof', 'logWindow', 'logDoor', 'plankWindow', 'plankDoor', 'barnWall', 'barnWindow', 'barnDoor', 'barnRoof']);
        const wooden = at && WOODEN.has(at.type) ? built : null;
        const near = [tree && { d: tree.distance }, fallen && { d: fallen.distance }, wooden && { d: wooden.distance ?? REACH }].filter(Boolean).sort((a, b) => a.d - b.d)[0];
        if (!near) return this.hotbar?.flash('Strike it at something that will burn: a campfire, a torch, wood, a tree');
        const wet = (this.lastCtx?.rain ?? 0) > 0.3 || (this.winter ?? 0) > 0.6;
        if (Math.random() < (wet ? 0.85 : 0.45)) return this.hotbar?.flash(wet ? 'Sparks, but it’s too wet to catch' : 'Sparks, but it didn’t catch: again');
        const p = origin.clone().addScaledVector(direction, near.d);
        this.ignite?.(p.x, p.y, p.z);
        this.sound?.call('crackle', 0, 0.8);
        return this.hotbar?.flash('It catches: get back from it');
      }
      if (at.lit) return this.hotbar?.flash('It is already burning');
      if (Math.random() < 0.35) return this.hotbar?.flash('Sparks, but it didn’t catch: again');
      if (!this.structures.light(at)) return this.hotbar?.flash('Nothing left to burn: add a log');
      this.sound?.call('crackle', 0, 0.6);
      return this.hotbar?.flash('The fire catches');
    }
    // Things for a fire, a furnace or a drying rack.
    if (at && this.#workAt(i, s, at)) return;
    if (s.id === 'waterskin') {
      if (!s.water) return this.hotbar?.flash('Empty: fill it at water (Q)');
      s.water--;
      this.inventory.changed();
      const sick = this.survival.consume({ thirst: 22, sick: s.clean ? 0 : 0.15 });
      this.#animate('use', 0.4);
      this.cooldown = 0.5;
      this.sound?.call('drink', 0, 0.5), this.#reach();
      return this.hotbar?.flash(sick ? 'It tasted foul: you feel feverish' : `You drink (${s.water} left)`);
    }
    if (s.id === 'oldMap') return this.#readMap(i);
    if (s.id === 'bandage') {
      const was = this.survival.bandage();
      this.inventory.take(i);
      this.cooldown = 0.6;
      return this.hotbar?.flash(was ? 'Bandaged: the bleeding stops' : 'Bandaged');
    }
    if (item.food) {
      this.inventory.take(i);
      const sick = this.survival.consume(item.food);
      this.cooldown = 0.6;
      this.#animate('use', 0.35);
      this.sound?.call(item.food.thirst > 0 && !item.food.hunger ? 'drink' : 'eat', 0, 0.5);
      // (What it was in, left over: the pot the meltwater was in.)
      if (item.returns) this.#give(item.returns, 1);
      // (A medicinal plant: what it does, learnt the first time, in your journal of herbs.)
      if (item.herb) {
        this.herbsKnown ??= new Set();
        if (!this.herbsKnown.has(s.id)) (this.herbsKnown.add(s.id), this.hud.toast(`${item.name}: ${item.herb}`), (this.dirty = true));
        return this.hotbar?.flash(`${item.name}: ${item.herb}`);
      }
      return this.hotbar?.flash(`Ate: ${item.name}${sick ? ' (raw: you feel feverish)' : item.food.health < 0 ? ' (raw: it turns your stomach)' : ''}`);
    }
    if (item.wear) return this.#putOn(i);
    if (item.place === 'caveLamp') {
      if (placeTorch?.(origin, direction, true)) {
        this.inventory.take(i);
        this.cooldown = 0.3;
        this.hotbar?.flash('Crystal lamp set down: it glows of itself, and never goes out');
      }
      return;
    }
    if (item.place === 'lantern' || item.place === 'candle') {
      if (placeTorch?.(origin, direction, item.place)) {
        this.inventory.take(i);
        this.cooldown = 0.3;
        this.sound?.call('ignite', 0, 0.3);
        this.hotbar?.flash(item.place === 'lantern' ? 'Lantern hung up and lit: the rain and the wind won\'t put it out' : 'Candle set down and lit');
      }
      return;
    }
    if (item.place === 'torch') {
      if (placeTorch?.(origin, direction, s.id === 'coalTorch' ? 'coal' : false)) {
        this.inventory.take(i);
        this.cooldown = 0.3;
        this.sound?.call('place', 0, 0.35);
        this.hotbar?.flash('Torch set down: light it with flint and steel (or a burning torch)');
      }
      return;
    }
    if (SPANS[item.place]) {
      const plan = this.plan, sp = SPANS[item.place];
      if (!plan?.at) return this.hotbar?.flash('Point at the ground');
      if (!this.spanStart || this.spanStart.type !== item.place) {
        // The near end: marked.
        if (plan.why && !plan.at) return this.hotbar?.flash(plan.why);
        if (sp.water && !this.#nearWater(plan.at.x, plan.at.z)) return this.hotbar?.flash('Start a ditch at a river, a stream or a lake');
        this.spanStart = { type: item.place, x: plan.at.x, y: plan.at.y, z: plan.at.z };
        this.sound?.call('place', 0, 0.3);
        return this.hotbar?.flash(`Near end marked. Now click where the far end of the ${sp.name} goes`);
      }
      if (!plan.ok) return this.hotbar?.flash(plan.why);
      if (sp.tool && this.mode === 'survival') {
        const ti = this.inventory.slots.findIndex((x) => x && sp.tool.includes(x.id));
        if (ti >= 0) this.inventory.wear(ti, Math.ceil(plan.len / 4));
      }
      this.inventory.take(i);
      // (Its site marked out end to end, built across a stage at a time as you bring what it takes.)
      const stages = this.#spanStages(item.place, plan.len);
      const extra = { len: plan.len, rise: plan.rise, data: { stage: 0, got: {}, stages } };
      if (sp.drape || sp.water) Object.assign(extra.data, { ys: plan.ys, fed: !!sp.water });
      const site = this.structures.build({ type: item.place, x: plan.x, y: plan.y, z: plan.z, rot: plan.rot, ok: true }, extra);
      if (item.place === 'stoneRoad') for (let d = 0; d <= plan.len; d += 1) this.pave?.(plan.x + Math.sin(plan.rot) * d, plan.z + Math.cos(plan.rot) * d);
      this.spanStart = null;
      this.cooldown = 0.5;
      this.sound?.call(item.place === 'stoneRoad' ? 'dig' : 'place', 0, 0.6);
      this.#learn(item.place);
      this.dirty = true;
      if (this.mode !== 'survival' && stages) return this.hotbar?.flash(`The ${sp.name}'s blueprint, marked out (${Math.round(plan.len)} m): Q on it to put up each stage in turn (${stages.length} of them)`);
      const need = this.structures.siteNeeds(site);
      if (!need) return this.hotbar?.flash(`The ${sp.name} is laid: ${Math.round(plan.len)} m`);
      return this.hotbar?.flash(`The ${sp.name} is marked out (${Math.round(plan.len)} m). First, ${need.name}: bring ${this.#wantsText(need.wants)} (click the site with them)`);
    }
    if (item.place === 'ladder') {
      const plan = this.plan;
      if (!plan?.ok) return this.hotbar?.flash(plan?.why ?? 'Face a rock wall or the wall of a house');
      this.structures.build(plan, { len: plan.len });
      this.inventory.take(i);
      this.cooldown = 0.4;
      this.sound?.call('place', 0, 0.5);
      return this.hotbar?.flash(`The ladder leans up ${Math.round(plan.top - plan.y)} m: Q on it to climb`);
    }
    if (item.place === 'rope') {
      const plan = this.plan;
      if (!plan?.ok) return this.hotbar?.flash(plan?.why ?? 'Stand at the edge of a cliff, looking out over it');
      this.structures.build(plan, { len: plan.len, path: plan.path });
      this.inventory.take(i);
      this.cooldown = 0.4;
      this.sound?.call('place', 0, 0.4);
      return this.hotbar?.flash(`The rope runs ${Math.round(plan.len)} m down: Q on it to climb`);
    }
    if (item.place) {
      const plan = this.plan;
      if (!plan) return this.hotbar?.flash('Point at the ground nearby');
      if (!plan.ok) return this.hotbar?.flash(plan.why);
      // (Taking a wall's place: that wall comes down, back into your pack.)
      if (plan.replace) {
        const old = plan.replace;
        this.structures.remove(old);
        if (this.mode === 'survival') this.inventory.add(Inventory.stack(Object.keys(ITEMS).find((id) => ITEMS[id].place === old.type) ?? old.type, 1));
      }
      // (A big one: its site marked out, to be built up stage by stage.)
      const stages = this.structures.stagesOf(plan.type);
      // (A flag: its planter's name and colour on it, the day, and where it stands. See Structures.showFlag.)
      const me = plan.type === 'flag' ? this.flagger?.() ?? {} : null;
      // (A gold statue: of the next great beast you've brought down that has none yet.)
      if (plan.type === 'goldStatue') {
        const cast = new Set(this.structures.list.filter((t) => t.type === 'goldStatue').map((t) => t.data?.name));
        const beast = (this.beastsDown ?? []).find((b) => !cast.has(b.name)) ?? this.beastsDown?.at(-1) ?? { kind: 'grizzly', name: 'a great beast' };
        this.structures.build(plan, { data: { kind: beast.kind, name: beast.name } });
        this.inventory.take(i);
        this.sound?.call('thump', 0, 0.5);
        this.dirty = true;
        return this.hotbar?.flash(`The gold statue of ${beast.name}`);
      }
      const site = this.structures.build(plan, stages ? { data: { stage: 0, got: {} } } : me ? { data: { owner: me.name ?? 'You', colour: me.colour ?? 0xd8442e, day: Math.floor(this.age ?? 0) + 1, place: me.place ?? '' } } : {});
      if (me) this.hotbar?.flash(`Your flag, planted${me.place ? ` in the ${me.place.toLowerCase()}` : ''}: it shows on the map`);
      // (The big pieces of a building: set down as a blueprint, then put up a piece at a time.)
      if (!stages && this.structures.isBlueprintType(plan.type)) {
        const n = this.structures.startBlueprint(site);
        const mat = BLUEPRINT_MATS[plan.type]?.[0] ?? 'log';
        this.#learn(plan.type);
        this.inventory.take(i);
        this.cooldown = 0.4;
        this.sound?.call('place', 0, 0.4);
        return this.hotbar?.flash(`Blueprint of the ${item.name.toLowerCase()}: Q on it to add a ${ITEMS[mat]?.name.toLowerCase() ?? mat} at a time (${n} in all)${this.mode !== 'survival' ? `, free in ${this.mode}` : ''}`);
      }
      if (stages) {
        this.#learn(plan.type);
        this.inventory.take(i);
        this.cooldown = 0.4;
        this.sound?.call('place', 0, 0.5);
        if (this.mode !== 'survival') return this.hotbar?.flash(`The ${item.name.toLowerCase()}'s blueprint, marked out: Q on it to put up each stage in turn (${stages.length} of them)`);
        const need = this.structures.siteNeeds(site);
        return this.hotbar?.flash(`Site marked out for the ${item.name.toLowerCase()}. First, ${need.name}: bring ${this.#wantsText(need.wants)} (click the site with them)`);
      }
      this.#learn(plan.type);
      this.inventory.take(i);
      this.cooldown = 0.4;
      this.sound?.call('place', 0, 0.5);
      return;
    }
    if (item.carried) return this.hotbar?.flash(item.carried);
    this.hotbar?.flash(`${item.name}: craft it into something (Tab)`);
  }

  // A span's stages, sized to its length: across from the near end, a stretch at a time.
  #spanStages(type, len) {
    const n = (m) => Math.max(1, Math.ceil(len / m));
    switch (type) {
      case 'logBridge': return [
        { name: 'the end posts', needs: { log: 2 }, upTo: 0.08 },
        { name: 'the stringers', needs: { log: n(2.5) }, upTo: 0.55 },
        { name: 'the deck', needs: { stick: n(1), rope: 2 }, upTo: 1 },
      ];
      case 'ropeBridge': return [
        { name: 'the anchor posts', needs: { log: 2 }, upTo: 0.08 },
        { name: 'the hand ropes', needs: { rope: n(4) + 1 }, upTo: 0.5 },
        { name: 'the deck', needs: { stick: n(1), rope: 1 }, upTo: 1 },
      ];
      case 'stoneRoad': return [
        { name: 'the first stretch', needs: { rock: n(0.75) }, upTo: 0.34 },
        { name: 'the middle stretch', needs: { rock: n(0.75) }, upTo: 0.67 },
        { name: 'the last stretch', needs: { rock: n(0.75) }, upTo: 1 },
      ];
      case 'zipLine': return [
        { name: 'the top post', needs: { log: 2 }, upTo: 0.1 },
        { name: 'the cable', needs: { rope: n(5) }, upTo: 0.9 },
        { name: 'the foot post', needs: { log: 2 }, upTo: 1 },
      ];
      default: return null; // (a ditch: dug as it's marked)
    }
  }

  // What a site still wants, in words: "6 logs, 2 rope".
  #wantsText(wants) {
    return Object.entries(wants).map(([id, n]) => countOf(id, n)).join(', ');
  }

  // Something in hand, put to work at a fire, furnace or rack. Returns whether it was.
  #workAt(i, s, at) {
    const say = (t) => (this.hotbar?.flash(t), true);
    const take = () => this.inventory.take(i);
    // Paint on a barn's wall, door or roof.
    if (ITEMS[s.id]?.dye && this.structures.canDye(at)) {
      if (at.type !== 'banner' && at.data?.dye === ITEMS[s.id].dye) return say('It is that colour already');
      const part = this.structures.dye(at, ITEMS[s.id].dye);
      take();
      this.cooldown = 0.3;
      this.sound?.call('pour', 0, 0.35);
      this.dirty = true;
      if (at.type === 'banner') return say(part === 'mark' ? `Its design painted ${ITEMS[s.id].dye} (paint again: the field)` : `The banner's field painted ${ITEMS[s.id].dye} (paint again: its design)`);
      return say(`Painted ${ITEMS[s.id].dye}`);
    }
    // A building site: what it's wanting, brought to it (all you have of it, as far as it's needed).
    const need = this.structures.siteNeeds(at);
    if (need) {
      if (!need.wants[s.id]) return say(`For ${need.name} it wants ${this.#wantsText(need.wants)}`);
      const r = this.structures.addToSite(at, s.id, s.count ?? 1);
      for (let k = 0; k < r.took; k++) this.inventory.take(i);
      this.cooldown = 0.4;
      this.sound?.call(s.id === 'rock' ? 'dig' : 'chop', 0, 0.5);
      this.dirty = true;
      if (r.built) {
        this.#achieve?.('builder');
        return say(`The ${ITEMS[at.type]?.name.toLowerCase() ?? 'building'} is finished!`);
      }
      const next = this.structures.siteNeeds(at);
      return say(r.stageDone ? `${r.name[0].toUpperCase() + r.name.slice(1)} done. Next, ${next.name}: ${this.#wantsText(next.wants)}` : `Still wants ${this.#wantsText(next.wants)} for ${next.name}`);
    }
    if (s.id === 'log' && this.structures.isFire(at)) {
      if (!this.structures.feed(at)) return say('It has all the wood it can take');
      take();
      this.cooldown = 0.3;
      return say(at.lit ? 'The fire burns on' : 'Wood on the fire: light it with flint and steel');
    }
    const item = ITEMS[s.id];
    if (at.type === 'campfire' && item.cooks) {
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack(item.cooks, 1), TIMES.cook)) return say('No room on the fire');
      take();
      this.cooldown = 0.3;
      return say(at.lit ? `${item.name} on the fire: a minute to cook` : `${item.name} on the fire: light it`);
    }
    // A pot of snow on the fire: melted down to clean water (slowly: a pot of
    // snow gives a lot less water than you'd think).
    if (at.type === 'campfire' && s.id === 'pot' && s.snow) {
      if (!this.structures.work(at, { id: 'pot', count: 1 }, Inventory.stack('meltwater', 1), TIMES.stew * 1.5)) return say('No room on the fire');
      s.snow = false;
      this.inventory.changed();
      this.cooldown = 0.3;
      return say(at.lit ? 'The snow on the fire, melting: clean water in a while' : 'The snow on the fire: light it');
    }
    // A pot of sea water on a burning fire: boiled away to salt.
    if (at.type === 'campfire' && s.id === 'pot' && s.brine) {
      if (!this.structures.work(at, { id: 'pot', count: 1 }, Inventory.stack('salt', 3), TIMES.stew)) return say('No room on the fire');
      s.brine = false;
      this.inventory.wear(i, 1);
      this.inventory.changed();
      this.cooldown = 0.3;
      return say(at.lit ? 'The sea water on to boil away: salt in a minute' : 'The sea water on the fire: light it');
    }
    // Still water through the filter: sand and charcoal, and out it comes clean.
    if (at.type === 'waterFilter' && s.id === 'waterskin') {
      if (!s.water) return say('Fill it first');
      if (s.clean) return say('It is clean already');
      const skin = this.inventory.slots[i];
      this.inventory.slots[i] = null;
      this.inventory.changed();
      if (!this.structures.work(at, { ...skin }, { ...skin, clean: true }, 15)) {
        this.inventory.slots[i] = skin;
        this.inventory.changed();
        return say('The filter is full');
      }
      this.sound?.call('pour', 0, 0.4);
      return say('Pouring it through the sand and charcoal: clean in a moment');
    }
    if (at.type === 'campfire' && s.id === 'waterskin') {
      if (!s.water) return say('Fill it first');
      if (s.clean) return say('It is clean already');
      const skin = this.inventory.slots[i];
      this.inventory.slots[i] = null;
      this.inventory.changed();
      if (!this.structures.work(at, { ...skin }, { ...skin, clean: true }, TIMES.boil)) {
        this.inventory.slots[i] = skin;
        this.inventory.changed();
        return say('No room on the fire');
      }
      return say('The waterskin is on the fire, to boil');
    }
    if (at.type === 'campfire' && s.id === 'pot') {
      const meat = MEATS.find((id) => this.inventory.count(id));
      const veg = VEG.find((id) => this.inventory.count(id));
      if (!meat || !veg) return say('A stew wants meat or fish, and berries, an apple or mushrooms');
      if (!this.structures.work(at, { id: 'pot', count: 1 }, Inventory.stack('stew', 1), TIMES.stew)) return say('No room on the fire');
      this.inventory.remove(meat, 1);
      this.inventory.remove(veg, 1);
      this.inventory.wear(i, 1);
      return say(`A stew on: ${ITEMS[meat].name.toLowerCase()} and ${ITEMS[veg].name.toLowerCase()}`);
    }
    // Copper and tin, and glass: smelted, melted.
    if (at.type === 'furnace' && (s.id === 'copperOre' || s.id === 'sand')) {
      const out = s.id === 'sand' ? 'glass' : 'copperBar';
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack(out, 1), TIMES.smelt)) return say('The furnace is full');
      take();
      this.cooldown = 0.3;
      return say(`${ITEMS[s.id].name} in the furnace: ${s.id === 'sand' ? 'it will melt to glass' : 'a copper bar'} in half a minute${at.lit ? '' : ' (light it)'}`);
    }
    if (at.type === 'furnace' && s.id === 'tinOre') {
      // (Bronze: tin melted in with copper, two bars of it to the one of tin.)
      if (this.inventory.count('copperBar') < 2) return say('Tin wants two copper bars with it to make bronze: smelt copper ore first');
      if (!this.structures.work(at, { id: 'tinOre', count: 1 }, Inventory.stack('bronzeBar', 2), TIMES.steel)) return say('The furnace is full');
      take();
      this.inventory.remove('copperBar', 2);
      this.cooldown = 0.3;
      return say(`Tin and copper in the furnace: two bronze bars soon${at.lit ? '' : ' (light it)'}`);
    }
    // Bellows fitted to a furnace: it can burn hot enough for iron and steel.
    if (at.type === 'furnace' && s.id === 'bellows') {
      if (at.data?.bellows) return say('This furnace has its bellows already');
      take();
      this.structures.fitBellows(at);
      this.structures.onChange?.();
      this.sound?.call('wood', 0, 0.5);
      return say('Bellows fitted: the furnace will burn hot enough for iron and steel');
    }
    const noBellows = 'Not hot enough: a furnace wants bronze-fitted bellows for that (made at a workbench from bronze, leather and a log)';
    if (at.type === 'furnace' && (s.id === 'iron' || s.id === 'mountainOre') && !at.data?.bellows) return say(noBellows);
    if (at.type === 'furnace' && s.id === 'iron') {
      // (A wood fire's not hot enough for iron: it wants charcoal, charred from sticks in this same furnace.)
      if (!this.inventory.count('charcoal')) return say('Iron wants charcoal to smelt it, a wood fire\'s not hot enough: char sticks in the furnace first');
      if (!this.structures.work(at, { id: 'iron', count: 1 }, Inventory.stack('ironBar', 1), TIMES.smelt)) return say('The furnace is full');
      take();
      this.inventory.remove('charcoal', 1);
      this.cooldown = 0.3;
      return say(at.lit ? 'Iron ore in the furnace: it will be a bar in half a minute' : 'Iron ore in the furnace: light it');
    }
    if ((at.type === 'waterMill' || at.type === 'windmill') && (s.id === 'wheat' || s.id === 'corn') && this.structures.isBuilt(at)) {
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack('flour', s.id === 'wheat' ? 2 : 1), 40)) return say('The mill is full: take the flour first');
      take();
      this.cooldown = 0.3;
      return say((at.power ?? 0) > 0.08 ? `${ITEMS[s.id].name} in the hopper: flour soon` : at.type === 'windmill' ? `${ITEMS[s.id].name} in the hopper: it will grind when the wind gets up` : `${ITEMS[s.id].name} in the hopper, but there’s no running water here to turn the wheel`);
    }
    // The water wheel's saw bench: a log sawn into planks (far more than an axe gets from it).
    if (at.type === 'waterMill' && s.id === 'log' && this.structures.isBuilt(at)) {
      if (!this.structures.work(at, { id: 'log', count: 1 }, Inventory.stack('planks', 4), 25)) return say('The saw bench is busy: take the planks first');
      take();
      this.cooldown = 0.3;
      this.sound?.call('wood', 0, 0.5);
      return say((at.power ?? 0) > 0.08 ? 'A log on the saw bench: four planks soon' : 'A log on the saw bench, but there’s no running water here to drive the saw');
    }
    if (at.type === 'tanningRack' && item.tans) {
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack(item.tans, 1), TIMES.tan)) return say('There is a hide on it already');
      take();
      this.cooldown = 0.3;
      return say(`${item.name} stretched on the rack: tanned in four minutes`);
    }
    if (at.type === 'furnace' && s.id === 'stick') {
      if (!this.structures.work(at, { id: 'stick', count: 1 }, Inventory.stack('charcoal', 1), TIMES.char)) return say('The furnace is full');
      take();
      this.cooldown = 0.3;
      return say(at.lit ? 'A stick in the furnace: it will char into charcoal' : 'A stick in the furnace: light it');
    }
    if (at.type === 'furnace' && s.id === 'ironBar') return say('Steel is made from magnetite (high in the great ranges, or deep in the caves above the volcanic layer), smelted with coal');
    // Steel: the mountains' dark ore, smelted with their coal.
    if (at.type === 'furnace' && s.id === 'mountainOre') {
      // (Coal from up high, or, if you've none, twice as much charcoal: a lot of wood burnt.)
      const coal = this.inventory.count('coal') > 0, char = this.inventory.count('charcoal') >= 2;
      if (!coal && !char) return say('Magnetite wants coal with it to make steel (black seams in the rock up high), or two charcoal');
      if (!this.structures.work(at, { id: 'mountainOre', count: 1 }, Inventory.stack('steelBar', 1), TIMES.steel)) return say('The furnace is full');
      take();
      if (coal) this.inventory.remove('coal', 1);
      else this.inventory.remove('charcoal', 2);
      this.cooldown = 0.3;
      return say(at.lit ? 'Magnetite and coal in the furnace: steel in under a minute' : 'Magnetite and coal in the furnace: light it');
    }
    if (at.type === 'furnace' && s.id === 'goldOre') {
      if (!this.structures.work(at, { id: 'goldOre', count: 1 }, Inventory.stack('goldBar', 1), TIMES.smelt)) return say('The furnace is full');
      take();
      this.cooldown = 0.3;
      return say(at.lit ? 'Gold ore in the furnace: a bar in half a minute' : 'Gold ore in the furnace: light it');
    }
    if (at.type === 'plot') {
      if (item.sow) {
        if (at.crop) return say('Something is growing there already');
        if (!this.structures.sow(at, item.sow)) return say('It needs digging again');
        take();
        this.cooldown = 0.3;
        this.sound?.call('dig', 0, 0.3);
        return say(`Sown with ${item.sow}${(this.winter ?? 0) > 0.6 ? ': nothing will grow till the spring' : ''}`);
      }
      if (s.id === 'guano') {
        take();
        this.structures.feed(at);
        this.cooldown = 0.3;
        this.sound?.call('dig', 0, 0.3);
        return say('Bat guano dug in: it will grow twice as fast a good while');
      }
      if (s.id === 'waterskin') {
        if (!s.water) return say('Empty: fill it at water');
        s.water--;
        this.inventory.changed();
        this.structures.water(at);
        this.sound?.call('pour', 0, 0.4);
        return say('Watered');
      }
    }
    if (at.type === 'smokingRack' && item.smokes) {
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack(item.smokes, 1), TIMES.smoke)) return say('The rack is full');
      take();
      this.cooldown = 0.3;
      return say(`${item.name} hung in the smoke${at.smoking ? '' : ': it wants a campfire burning under it'}`);
    }
    if (at.type === 'dryingRack' && item.dries) {
      if (!this.structures.work(at, { id: s.id, count: 1 }, Inventory.stack(item.dries, 1), TIMES.dry)) return say('The rack is full');
      take();
      this.cooldown = 0.3;
      return say(`${item.name} hung up to dry: jerky in three minutes`);
    }
    // (Food that won't go on it: not eaten by mistake, looking at a rack or a fire.)
    const RACKS = { dryingRack: 'drying rack', smokingRack: 'smoking rack', tanningRack: 'tanning rack', campfire: 'fire' };
    if (item.food && RACKS[at.type]) return say(`${item.name} won't go on the ${RACKS[at.type]}: look away from it to eat`);
    return false;
  }

  // Something to wear, from slot `i`, put on (what was worn there before into the slot).
  #putOn(i) {
    const s = this.inventory.slots[i], item = ITEMS[s?.id];
    if (!item?.wear) return;
    const slot = WORN_SLOT[item.wear];
    const was = this.inventory[slot];
    if (slot === 'back' && was && i >= 9) return this.hotbar?.flash('Take it from the pack first');
    this.inventory[slot] = { ...s, count: 1 };
    this.inventory.slots[i] = s.count > 1 ? { ...s, count: s.count - 1 } : was;
    if (s.count > 1 && was && this.inventory.add(was)) this.items.drop(was, this.camera.position.x, this.camera.position.y - 1, this.camera.position.z);
    this.inventory.changed();
    this.sound?.call('pickup', 0, 0.4);
    return this.hotbar?.flash(slot === 'back' ? `On your back: ${item.name} (six more slots)` : `Wearing: ${item.name}`);
  }

  // What's worn (`slot`: worn, armour or back) taken off, into what you carry.
  #takeOff(slot) {
    const inv = this.inventory, st = inv[slot];
    if (!st) return;
    // (A backpack: into one of the first nine slots, and what was in it with it,
    // where there's room; the rest falls to the ground.)
    const free = inv.slots.slice(0, 9).findIndex((x) => !x);
    if (free < 0) return this.hotbar?.flash('No room to take it off: free a slot first');
    inv[slot] = null;
    inv.slots[free] = st;
    inv.changed();
    this.sound?.call('pickup', 0, 0.4);
    this.hotbar?.flash(`Took off: ${ITEMS[st.id].name}`);
  }

  // A blade ground keen again on the grindstone (as good as new), three
  // times at most: after that it's worn too thin.
  #grind(i, s) {
    const item = ITEMS[s.id];
    // (Keen already: honed finer still on the stone, an edge that bites deeper a good while: see honed.)
    if (item.durability && s.dur >= item.durability) {
      if ((s.honed ?? 0) > 10) return this.hotbar?.flash('It is honed fine already');
      s.honed = 40;
      this.inventory.changed();
      this.#animate('use', 0.5);
      this.cooldown = 0.8;
      this.sound?.call('grind', 0, 0.7);
      return this.hotbar?.flash(`${item.name} honed: it bites a third deeper for the next forty blows`);
    }
    if ((s.ground ?? 0) >= GRINDS) return this.hotbar?.flash(`${item.name}: ground down too thin to grind again`);
    if (!item.durability) return this.hotbar?.flash('It is keen already');
    s.dur = item.durability;
    s.ground = (s.ground ?? 0) + 1;
    this.inventory.changed();
    this.#animate('use', 0.5);
    this.cooldown = 0.8;
    this.sound?.call('grind', 0, 0.7);
    this.hotbar?.flash(`${item.name} ground keen (${GRINDS - s.ground} more grinding${GRINDS - s.ground === 1 ? '' : 's'} left in it)`);
  }

  // A plot dug with the hoe, where you point.
  #dig(i) {
    const plan = this.plan;
    if (!plan || plan.type !== 'plot') return this.hotbar?.flash('Point at open ground nearby');
    if (!plan.ok) return this.hotbar?.flash(plan.why);
    this.#animate('chop', 0.5);
    this.cooldown = 0.6;
    this.#later(0.3, () => {
      this.structures.build(plan);
      this.inventory.wear(i, 1);
      this.sound?.call('dig', 0, 0.6);
      this.hotbar?.flash('A plot dug: sow seeds in it');
    });
  }

  // Where a rope would go: from where you stand at the edge of a drop or a
  // slope too steep to walk (on a mountain, or in a cave), looking out over
  // it, down along the ground to where it levels off. The rope lies on the
  // ground as it goes: path, [distance out, height below the stake] at each
  // bend. { type, ok, why, x, y, z, rot, len, path }
  // How many of your tame turkeys and ducks live near a hen-house.
  #coopBirds(s) {
    return this.wildlife.animals.filter((a) => a.tame && a.alive && !a.gone && (a.kind === 'turkey' || a.kind === 'duck') && Math.hypot(a.x - s.x, a.z - s.z) < 18).length;
  }

  // The hen-houses: each bird living near one lays an egg every five
  // minutes or so (fewer in winter), and now and then drops a feather.
  #coops(dt) {
    this.coopWait = (this.coopWait ?? 0) - dt;
    if (this.coopWait > 0) return;
    const step = 5 - this.coopWait;
    this.coopWait = 5;
    for (const s of this.structures.list) {
      if (s.type !== 'coop') continue;
      const n = Math.min(8, this.#coopBirds(s));
      if (!n) continue;
      s.eggs = Math.min(20, (s.eggs ?? 0) + n * step / 300 * (1 - 0.7 * (this.winter ?? 0)));
      s.feathers = Math.min(20, (s.feathers ?? 0) + n * step / 600);
    }
  }

  // Bee boxes: set down where there are flowers about, with honey in for
  // bait, a wild swarm moves in within a day or so (not in the winter).
  // Through the spring and summer they fill it with honey and comb (a
  // little in autumn); through the winter they live on what's left in it,
  // and with none left, they starve. (`data`: { forage, wait, bees, honey, wax, starving })
  #beeBoxes(dt) {
    this.beeWait = (this.beeWait ?? 0) - dt;
    if (this.beeWait > 0) return;
    const step = 5 - this.beeWait;
    this.beeWait = 5;
    const winter = this.winter ?? 0, season = seasonUniforms.uSeasonTime.value; // (0 spring .. 1 summer .. 2 autumn .. 3 winter)
    const flowering = winter > 0.5 ? 0 : season < 1 ? 0.7 : season < 2 ? 1 : 0.35 * (1 - winter);
    for (const s of this.structures.list) {
      if (s.type !== 'beeBox') continue;
      const d = (s.data ??= { wait: 0, bees: false, honey: 0, wax: 0 });
      if (d.forage === undefined) {
        // (What there is for them to forage round here.)
        const w = this.generator().getBiomeWeights(s.x, s.z, {});
        d.forage = Math.max(0.05, 1 - (w.desert ?? 0) - (w.saltFlat ?? 0) - (w.snowy ?? 0) * 0.9 - (w.badlands ?? 0) * 0.6 - (w.volcanic ?? 0) * 0.5 - (s.y > 190 ? 0.6 : 0));
      }
      if (!d.bees) {
        if (flowering > 0 && d.forage > 0.25) d.wait += step * flowering;
        if (d.wait > 1500 + (s.id % 7) * 120) {
          d.bees = true;
          d.honey = 0;
          if (Math.hypot(s.x - this.camera.position.x, s.z - this.camera.position.z) < 60) this.hotbar?.flash('A swarm of wild bees has moved into your bee box');
        }
        continue;
      }
      // (A flower bed of yours near by: more for them to work.)
      const beds = this.structures.list.some((f) => f.type === 'flowerBed' && this.structures.isBuilt(f) && Math.hypot(f.x - s.x, f.z - s.z) < 15) ? 1.6 : 1;
      if (flowering > 0) {
        d.honey = Math.min(8, d.honey + (step / 720) * flowering * d.forage * beds);
        d.wax = Math.min(4, d.wax + (step / 2400) * flowering * d.forage);
        d.starving = 0;
      } else if (winter > 0.3) {
        // (The winter: living on their stores.)
        d.honey = Math.max(0, d.honey - step / 2880);
        if (d.honey <= 0) d.starving = (d.starving ?? 0) + step;
        if (d.starving > 1440) {
          Object.assign(d, { bees: false, wait: 0, starving: 0 });
          if (Math.hypot(s.x - this.camera.position.x, s.z - this.camera.position.z) < 60) this.hotbar?.flash('The bees in your box have starved: leave them honey for the winter');
        }
      }
    }
  }

  // Where a bridge would go: from the edge you stand at, straight out the
  // way you look, over the gap (a drop, or water) to the first ground on
  // the far side about as high as this. { type, ok, why, x, y, z, rot, len, rise }
  #bridgePlan(type) {
    const cam = this.camera.position, yaw = this.controls.euler.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const feet = cam.y - this.controls.eyeHeight, max = type === 'ropeBridge' ? 26 : 14;
    const g = (d) => this.groundAt(cam.x + fx * d, cam.z + fz * d);
    const wet = (d) => (this.waterAt(cam.x + fx * d, cam.z + fz * d)?.level ?? -Infinity) > g(d) + 0.1;
    const no = (why) => ({ type, ok: false, why });
    let a = 0;
    while (a < 4 && g(a + 0.5) > feet - 0.7 && !wet(a + 0.5)) a += 0.5;
    if (a >= 4) return no('Stand at the edge of a river or a drop, looking across it');
    let gap = false, b = null;
    for (let d = a + 0.5; d <= a + max; d += 0.5) {
      const h = g(d);
      if (!Number.isFinite(h)) break;
      if (h < feet - 1.2 || wet(d)) gap = true;
      else if (gap && Math.abs(h - feet) < 3.5) {
        b = d;
        break;
      }
    }
    if (!gap) return no('Nothing to cross there: look out over a river or a drop');
    if (b === null) return no(`Too far to the other side (a ${type === 'ropeBridge' ? 'rope bridge reaches 26 m' : 'log bridge reaches 14 m'})`);
    const y0 = g(a), y1 = g(b + 0.4);
    return { type, ok: true, x: cam.x + fx * a, y: y0, z: cam.z + fz * a, rot: Math.atan2(fx, fz), len: b - a + 0.8, rise: y1 - y0 };
  }

  // Whether there's water (a river, a stream, a lake) within a few metres of (x, z).
  #nearWater(x, z) {
    for (let a = 0; a < 8; a++) for (const d of [0, 1.5, 3]) if (this.waterAt(x + Math.cos(a * 0.785) * d, z + Math.sin(a * 0.785) * d)) return true;
    return false;
  }

  // Something laid from end to end (a bridge, a road, a zip line, a ditch):
  // the near end clicked, then the far one. What it would be, aimed at
  // `at`: { at, ok, why, prompt, x, y, z, rot, len, rise, ys, cost }. Its
  // line shown on the ground as you aim.
  #spanPlan(type, at) {
    const sp = SPANS[type], start = this.spanStart?.type === type ? this.spanStart : null;
    if (!this.spanGuide) {
      const mat = new MeshBasicMaterial({ color: 0xf0e0a0, transparent: true, opacity: 0.55, depthWrite: false });
      this.spanGuide = new Mesh(new BoxGeometry(1, 1, 1).translate(0, 0, 0.5), mat);
      this.spanMark = new Mesh(new CylinderGeometry(0.08, 0.08, 1.6, 6).translate(0, 0.8, 0), mat);
      this.scene.add(this.spanGuide, this.spanMark);
    }
    if (!at) return { prompt: start ? 'Point at the ground for the far end' : `Point at the ground for the near end of the ${sp.name}` };
    const where = { x: at.x, y: at.y, z: at.z };
    if (!start) {
      this.spanMark.position.copy(at);
      this.spanMark.visible = true;
      const needWater = sp.water && !this.#nearWater(at.x, at.z);
      return { at: where, prompt: needWater ? 'A ditch starts at the water: point at a river bank, a stream or a lake shore' : `<kbd>Click</kbd> Mark the near end of the ${sp.name} here` };
    }
    const dx = at.x - start.x, dz = at.z - start.z, len = Math.hypot(dx, dz), rise = at.y - start.y, rot = Math.atan2(dx, dz);
    this.spanMark.position.set(start.x, start.y, start.z);
    this.spanMark.visible = true;
    this.spanGuide.position.set(start.x, start.y + 0.15, start.z);
    this.spanGuide.rotation.set(-Math.atan2(rise, Math.max(0.01, len)), rot, 0, 'YXZ');
    this.spanGuide.scale.set(type === 'stoneRoad' ? 2.4 : 0.25, 0.08, Math.hypot(len, rise));
    this.spanGuide.visible = true;
    const plan = { at: where, x: start.x, y: start.y, z: start.z, rot, len, rise, ok: false };
    // What it takes, for this length.
    const cost = {};
    for (const st of this.#spanStages(type, len) ?? []) for (const [id, n] of Object.entries(st.needs)) cost[id] = (cost[id] ?? 0) + n;
    plan.cost = cost;
    const costText = Object.entries(cost).map(([id, n]) => countOf(id, n)).join(', ');
    const no = (why) => ((plan.why = why), (plan.prompt = why), plan);
    if (len > sp.max) return no(`Too long: a ${sp.name} reaches ${sp.max} m (this is ${Math.round(len)} m)`);
    if (len < (sp.min ?? 3)) return no('Too short: click further off');
    if (type === 'zipLine') {
      if (-rise < sp.drop) return no('The far end must be well below the near one (3 m or more): a zip line runs downhill');
      if (-rise / len > sp.steep) return no('Too steep: you would come down too fast');
    } else if (Math.abs(rise) / len > sp.steep) return no('Too steep from end to end');
    const wet = (x, z) => (this.waterAt(x, z)?.level ?? -Infinity) > this.groundAt(x, z) + 0.15;
    if (!sp.water && (wet(start.x, start.z) || wet(at.x, at.z))) return no('Each end on dry ground');
    const free = this.mode !== 'survival';
    if (sp.tool && !free && !this.inventory.slots.some((x) => x && sp.tool.includes(x.id))) return no(`You need ${sp.tool.map((id) => ITEMS[id].name.toLowerCase()).join(' or ')} for this`);
    // (Over the lie of the land, a metre at a time, from the near end.)
    if (sp.drape || sp.water) {
      plan.ys = [];
      for (let d = 0; d <= Math.ceil(len); d++) {
        const g = this.groundAt(start.x + Math.sin(rot) * Math.min(d, len), start.z + Math.cos(rot) * Math.min(d, len));
        plan.ys.push(+((Number.isFinite(g) ? g : start.y) - start.y).toFixed(2));
      }
    }
    plan.ok = true;
    plan.prompt = `<kbd>Click</kbd> Mark out the ${sp.name} here: ${Math.round(len)} m${costText && !free ? ` (built in stages: ${costText} in all)` : ''}`;
    return plan;
  }

  // Down a zip line from its top: hanging from the pulley, faster and
  // faster down the cable, slowing at its foot, off onto the ground there.
  #zip(s) {
    const p = this.camera.position, eye = this.controls.eyeHeight, fx = Math.sin(s.rot), fz = Math.cos(s.rot);
    if (Math.hypot(p.x - s.x, p.z - s.z) > 5) return this.hotbar?.flash('Ride it from its top end');
    const len = s.len, top = 4.2, low = 2.8, sag = Math.min(2, len * 0.025);
    const cable = (d) => s.y + top + (s.rise + low - top) * (d / len) - sag * Math.sin((Math.PI * d) / len);
    let d = 0.4, v = 1.5, whoosh = 0;
    this.zipping = s;
    this.controls.velocityY = 0;
    this.controls.vehicle = (dt, input) => {
      const slope = (cable(Math.min(len, d + 0.5)) - cable(Math.max(0, d - 0.5)));
      v = Math.max(1, v + (-slope * 9.8 - 0.012 * v * v) * dt);
      d += v * dt;
      if ((whoosh -= dt) <= 0) (whoosh = 0.6), this.sound?.call('whoosh', 0, Math.min(0.6, v / 25));
      if (d >= len - 1.2) {
        // At the foot: let go, onto the ground just past the post.
        this.controls.vehicle = null;
        this.zipping = null;
        const x = s.x + fx * (len + 1), z = s.z + fz * (len + 1), g = this.groundAt(x, z);
        p.set(x, (Number.isFinite(g) ? g : p.y - eye) + eye + 0.05, z);
        return;
      }
      p.set(s.x + fx * d, cable(d) - 0.45, s.z + fz * d);
      this.controls.grounded = true;
      this.controls.moving = true;
    };
    this.hotbar?.flash('Hold on!');
  }

  #ropePlan() {
    const cam = this.camera.position, yaw = this.controls.euler.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const feet = cam.y - this.controls.eyeHeight;
    // (From a height: the ground there, the cave floor if you're in a cave.)
    // (Where the ground is as drawn, the faceted rock and earth, so the rope
    // lies on it: a ray straight down from just above; or, if that finds
    // nothing near where the ground should be, the ground as walked on.)
    const at = (d, from) => {
      const x = cam.x + fx * d, z = cam.z + fz * d, g = this.groundAt(x, z, from);
      if (!Number.isFinite(g)) return g;
      const rock = this.generator?.()?.caves?.meshFloor?.(x, z, Math.max(g, from ?? g) + 0.9);
      return rock !== null && rock !== undefined && Math.abs(rock - g) < 1.2 ? rock : g;
    };
    const no = { type: 'rope', ok: false, why: 'Stand at the edge of a drop or a steep slope, looking down it' };
    const y0 = at(0, feet + 0.3);
    if (!Number.isFinite(y0)) return no;
    // (The lip: out to where the ground starts to go down from under your feet.)
    let a = 0;
    while (a < 3 && at(a + 0.2, y0 + 0.3) > y0 - 0.3) a += 0.2;
    const y = at(a, y0 + 0.3);
    if (!Number.isFinite(y) || y < y0 - 1) return no;
    // (Down the fall line, the ground a quarter metre at a time; it ends
    // where the ground levels off for a couple of metres, or rises (a wall
    // across a cave).)
    const STEP = 0.25, climb = this.controls.maxClimb ?? 1.1;
    const prof = [[0, y]];
    let steep = false, flat = 0;
    for (let d = STEP; d <= 45; d += STEP) {
      const prev = prof[prof.length - 1][1];
      const g = at(a + d, prev + 0.3);
      if (!Number.isFinite(g) || g > prev + 0.4) break;
      prof.push([d, g]);
      if (prev - g > climb * STEP) (steep = true), (flat = 0);
      else if ((flat += STEP) >= 2 && steep) break;
      if (y - g > 45) return { ...no, why: 'Too far down for one rope' };
      if (!steep && d >= 4) break; // (no drop just ahead: not an edge)
    }
    while (prof.length > 2 && prof[prof.length - 2][1] - prof[prof.length - 1][1] < 0.05) prof.pop();
    const drop = y - prof[prof.length - 1][1];
    if (!steep) return no;
    if (drop < 2.5) return { ...no, why: 'Not drop enough for a rope: climb down' };
    // (The bends: a point wherever the slope changes, so a cliff hangs
    // straight down and a slope lies along the rock.)
    const path = [[0, 0]];
    const add = (d, g) => {
      const last = path[path.length - 1];
      if (d - last[0] > 1e-3 || Math.abs(g - y - last[1]) > 1e-3) path.push([d, +(g - y).toFixed(2)]);
    };
    for (let k = 1; k < prof.length; k++) {
      const [d, g] = prof[k], [pd, pg] = prof[k - 1], nx = prof[k + 1];
      if (pg - g > 1.5) {
        // (Over a sheer drop the rope hangs: off the edge, straight down.)
        add(pd, pg);
        add(d, pg);
        add(d, g);
        continue;
      }
      // (Every bend in the ground, however small: only where it runs
      // straight on are points left out.)
      const s1 = (g - pg) / STEP, s2 = nx ? (nx[1] - g) / STEP : s1;
      if (!nx || Math.abs(s2 - s1) > 0.04 || nx[1] < g - 1.5) add(d, g);
    }
    return { type: 'rope', ok: true, x: cam.x + fx * a, y, z: cam.z + fz * a, rot: Math.atan2(fx, fz), len: drop, path };
  }

  // Where a ladder would go: stood at your feet, leant on the rock face or
  // the wall just ahead, reaching its top (7 m at most).
  #ladderPlan() {
    const cam = this.camera.position, yaw = this.controls.euler.y, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const feet = cam.y - this.controls.eyeHeight;
    const no = (why) => ({ type: 'ladder', ok: false, why });
    const top = (d) => Math.max(this.groundAt(cam.x + fx * d, cam.z + fz * d) ?? -Infinity, this.structures.wallTopAt(cam.x + fx * d, cam.z + fz * d, 0));
    let face = null;
    for (let d = 0.3; d <= 2.8; d += 0.04) if (top(d) > feet + 1.3) { face = d; break; }
    if (face === null) return no('Face a rock wall or the wall of a house, close to it');
    let high = -Infinity;
    for (let d = face; d <= face + 1.2; d += 0.2) high = Math.max(high, top(d));
    const rise = high - feet;
    if (rise > 7) return no('Too high for a ladder (7 m at most): let a rope down from the top');
    const len = rise + 0.7;
    // (Its feet just out from the foot of the face, its rails flat against it.)
    const base = Math.max(0.25, face - ladderLean(len) - 0.05);
    const x = cam.x + fx * base, z = cam.z + fz * base, y = this.groundAt(x, z, feet + 0.6);
    if (!Number.isFinite(y) || Math.abs(y - feet) > 0.8) return no('Stand on firm ground at its foot');
    return { type: 'ladder', ok: true, x, y, z, rot: Math.atan2(fx, fz), len: high - y + 0.7, top: high };
  }

  // Up or down a ladder, rung by rung: W up, S down; at the top, off it
  // onto what it leans on; at the foot, off it.
  #climbLadder(s) {
    const fx = Math.sin(s.rot), fz = Math.cos(s.rot), p = this.camera.position, eye = this.controls.eyeHeight;
    const h = s.len * 0.999, off = ladderLean(s.len), topY = s.y + h - 0.6;
    this.climbing = s;
    this.climbH = Math.max(s.y, Math.min(topY - 0.3, p.y - eye));
    let rungAt = this.climbH;
    this.controls.velocityY = 0;
    this.controls.vehicle = (dt, input) => {
      this.climbH += input.forward * 1.6 * (this.controls.burden ?? 1) * dt;
      if (Math.abs(this.climbH - rungAt) > 0.3) (rungAt = this.climbH), this.sound?.step?.('wood', 0.25);
      if (this.climbH >= topY) {
        // Over the top: onto the ledge, or the top of the wall.
        this.#letGo();
        const x = s.x + fx * (off + 0.9), z = s.z + fz * (off + 0.9);
        const g = Math.max(this.groundAt(x, z, topY + 1.5) ?? -Infinity, this.structures.wallTopAt(x, z));
        p.set(x, (Number.isFinite(g) ? g : topY + 0.6) + eye + 0.05, z);
        return;
      }
      if (input.forward < 0 && this.climbH <= s.y + 0.05) return this.#letGo();
      this.climbH = Math.max(s.y, this.climbH);
      // (On the rungs: a little back from them, as the ladder leans.)
      const along = (this.climbH - s.y) / h * off - 0.38;
      p.set(s.x + fx * along, this.climbH + eye, s.z + fz * along);
      this.controls.velocityY = 0;
      this.controls.grounded = true;
      this.controls.moving = input.forward !== 0;
    };
    this.sound?.call('creak', 0, 0.35);
    this.hotbar?.flash('On the ladder: W to climb, S to go down, Q to step off');
  }

  // Up or down a rope, hand over hand, your feet against the rock: W up, S
  // down, Q to let go (and off at the top onto the ledge, at the bottom
  // onto the ground). Along its path: down the face, over the slopes.
  #climb(s) {
    const bx = Math.sin(s.rot), bz = Math.cos(s.rot), p = this.camera.position, eye = this.controls.eyeHeight;
    const path = s.path ?? [[0, 0], [0.1, -s.len]];
    const bottom = s.y + path[path.length - 1][1];
    // (How far out the rope is at a height: between the bends.)
    const outAt = (h) => {
      const dy = h - s.y;
      for (let k = 1; k < path.length; k++) {
        const [d0, y0] = path[k - 1], [d1, y1] = path[k];
        if (dy >= y1) return d0 + (d1 - d0) * (y1 < y0 ? Math.min(1, Math.max(0, (dy - y0) / (y1 - y0))) : 1);
      }
      return path[path.length - 1][0];
    };
    this.climbing = s;
    this.climbH = Math.max(bottom + 0.2, Math.min(s.y - 0.6, p.y - eye));
    this.sound?.call('creak', 0, 0.3);
    let creakAt = this.climbH;
    this.controls.velocityY = 0;
    this.controls.vehicle = (dt, input) => {
      const speed = 1.5 * (this.controls.burden ?? 1) * (this.survival.energy < 20 ? 0.6 : 1);
      this.climbH += input.forward * speed * dt;
      // (Hand over hand: the rope creaking under you as you go.)
      if (Math.abs(this.climbH - creakAt) > 0.6) (creakAt = this.climbH), this.sound?.call('creak', (Math.random() - 0.5) * 0.3, 0.22);
      if (this.climbH >= s.y - 0.1) {
        // Over the top, onto the ledge.
        this.#letGo();
        p.set(s.x - bx * 0.9, this.groundAt(s.x - bx * 0.9, s.z - bz * 0.9, s.y + 0.5) + eye + 0.05, s.z - bz * 0.9);
        return;
      }
      if (input.forward < 0 && this.climbH <= bottom + 0.1) return this.#letGo();
      // (Your feet against the rock: a little out from the rope, and never in the ground.)
      const out = outAt(this.climbH) + 0.4, x = s.x + bx * out, z = s.z + bz * out;
      const g = this.groundAt(x, z, this.climbH + 0.3);
      const h = Number.isFinite(g) && g > this.climbH && g < this.climbH + 0.6 ? g : this.climbH;
      p.set(x, h + eye, z);
      this.controls.velocityY = 0;
      this.controls.grounded = true;
      this.controls.moving = input.forward !== 0;
    };
    this.sound?.call('brush', 0, 0.4);
    this.hotbar?.flash('On the rope: W to climb, S to go down, Q to let go');
  }

  #letGo(say = false) {
    if (!this.climbing) return;
    this.climbing = null;
    this.controls.vehicle = null;
    this.sound?.call('thump', 0, 0.3);
    if (say) this.hotbar?.flash('You let go');
  }

  /** Right-click: throws a spear; otherwise the same as Q. */
  /** Right mouse down, holding a blade, an axe or a club: guard up (see hurt). */
  blockStart() {
    if (this.ghost) return;
    const s = this.inventory.slots[this.hotbar?.index ?? 0];
    if (!this.walking || !this.survival.alive || this.hud.busy || !s) return;
    if (SWORDS.has(s.id) || AXES[s.id] || CLUBS.has(s.id)) this.blocking = { since: this.time };
  }

  /** Right mouse up: guard down. Whether it was held up long enough not to count as a click. */
  blockEnd() {
    const b = this.blocking;
    this.blocking = null;
    return !!b && this.time - b.since > 0.3;
  }

  alt(ray) {
    if (this.ghost) return;
    if (!this.walking || !this.survival.alive || this.hud.busy) return;
    const i = this.hotbar.index;
    const s = this.inventory.slots[i];
    if (SPEARS.has(s?.id) && this.cooldown <= 0) return this.#throw(i, ray);
    if (s?.id === 'powderCharge' && this.cooldown <= 0) return this.#lightCharge(i, ray);
    this.interact(ray);
  }

  #bareHands(origin, direction) {
    const t = this.#target({ origin, direction });
    if (t) return this.interact({ origin, direction });
    this.hotbar?.flash('Empty hand: pick things up with Q');
  }

  // A blow that lands a moment after the swing starts (on the down stroke).
  #later(time, fn) {
    this.pending.push({ time, fn });
  }

  #axe(i, origin, direction, power) {
    this.#animate('chop', 0.62);
    this.cooldown = 0.66;
    this.#later(0.36, () => {
      origin = this.camera.position.clone();
      direction = this.camera.getWorldDirection(new Vector3());
      const animal = this.#aimNear(origin, direction, REACH);
      const fallen = this.felling.pickFallen(origin, direction, REACH);
      const tree = this.trees.pick(origin, direction, REACH);
      const shroom = this.shrooms?.pick(origin, direction, REACH);
      const near = [animal && { k: 'animal', d: animal.distance }, fallen && { k: 'fallen', d: fallen.distance }, tree && { k: 'tree', d: tree.distance }, shroom && { k: 'shroom', d: shroom.distance }].filter(Boolean).sort((a, b) => a.d - b.d)[0];
      if (!near) return this.sound?.call('whoosh', 0, 0.2);
      if (near.k === 'animal') return this.#strike(i, animal, origin);
      if (near.k === 'shroom') {
        // A giant mushroom: soft, a few blows, and down it comes, falling apart.
        this.inventory.wear(i, 1);
        this.sound?.call('chop', 0, 0.5);
        this.felling.spray(new Vector3(shroom.x, origin.y - 0.3, shroom.z), origin, 0xe8dcc8);
        this.shroomHits ??= new Map();
        const hits = (this.shroomHits.get(shroom.key) ?? 0) + power;
        const needs = Math.max(2, Math.round(shroom.height / 2.5));
        if (hits < needs) {
          this.shroomHits.set(shroom.key, hits);
          this.breaking = { label: 'Cutting the mushroom', frac: hits / needs, until: this.time + 2.5 };
          return;
        }
        this.shroomHits.delete(shroom.key);
        const away = Math.atan2(shroom.x - origin.x, shroom.z - origin.z);
        for (const [id, n] of this.shrooms.fell(shroom, away)) this.#give(id, n, { x: shroom.x, y: shroom.y + 0.5, z: shroom.z });
        this.sound?.call('treefall', 0, 0.35);
        this.dirty = true;
        return this.hotbar?.flash('Down it comes, falling apart');
      }
      this.inventory.wear(i, 1);
      if (this.anim?.kind === 'chop') this.anim.bite = true; // (the blade sticks a moment: see drawHeld)
      this.sound?.call('chop', 0, 0.7);
      this.skill('woodcutting', 1);
      const ground = (x, z) => this.groundAt(x, z);
      this.dirty = true;
      if (near.k === 'fallen') {
        if (this.felling.chopFallen(fallen.fallen, origin, ground)) this.hotbar?.flash('Chopped into logs');
        return;
      }
      // (Where along the trunk the blade bites: where you aimed.)
      const at = origin.y + direction.y * tree.distance;
      const result = this.felling.chop(tree, origin, at, this.wind?.() ?? { x: 0, z: 0 }, power);
      this.onChop?.(tree.x, tree.z, result === 'fell'); // (leaves shaken down from it: see FallingLeaves.shake)
      this.wildlife.noise?.(tree.x, tree.z, result === 'fell' ? 1.6 : 1); // (the axe's knock carries, far by night: see Wildlife.noise)
      // (A wild bees' nest up in it: stirred up by the blows, they come out after you.)
      {
        const held = this.inventory.slots[this.hotbar.index], smoked = held?.id === 'torch' || held?.id === 'coalTorch';
        if (this.treeFinds.stir(tree.x, tree.z, seasonUniforms.uSeasonTime.value, smoked)) this.hotbar?.flash('The bees pour out of their nest, after you!');
      }
      if (result === 'fell') {
        this.sound?.call('creak', 0, 0.7);
        // (Now and then a seedling from round its foot: to plant.)
        if (Math.random() < 0.3 && !CACTI.has(tree.type)) this.items.drop(Inventory.stack('sapling', 1), tree.x + 0.6, tree.y + 0.5, tree.z);
        this.stats.add('trees');
        this.hotbar?.flash('Timber!');
      } else if (result === 'bush') {
        this.items.drop(Inventory.stack('stick', 1 + Math.floor(Math.random() * 2)), tree.x, tree.y + 0.8, tree.z);
        if (!CACTI.has(tree.type)) this.items.drop(Inventory.stack('vine', 1 + Math.floor(Math.random() * 2)), tree.x + 0.3, tree.y + 0.8, tree.z + 0.2); // (and its vines)
        else this.#thorns(0.5, 'cactus spines');
      }
    });
  }

  // A pickaxe at rock: a boulder, a rock face, a cave wall. Stone, and now and then flint or iron ore.
  /**
   * A blow with a pickaxe. Rock takes a few blows to break (a better pick,
   * fewer): bare rock or a boulder gives stone, now and then flint; a vein
   * of ore (lying in the rock, each its own look: see oreNodeModel) gives
   * its ore, the harder ones taking more blows.
   */
  // Where a ray from `origin` first goes into the ground (as it's dug: see Digging), within `reach`: { x, y, z } or null.
  #groundAlong(origin, direction, reach) {
    let prev = null;
    for (let t = 0.2; t <= reach; t += 0.04) {
      const x = origin.x + direction.x * t, y = origin.y + direction.y * t, z = origin.z + direction.z * t, g = this.groundAt(x, z);
      if (Number.isFinite(g) && y <= g) {
        // (Back half a step, then halved down onto it.)
        let lo = prev ?? t - 0.04, hi = t;
        for (let k = 0; k < 5; k++) {
          const m = (lo + hi) / 2, gy = this.groundAt(origin.x + direction.x * m, origin.z + direction.z * m);
          if (origin.y + direction.y * m <= gy) hi = m;
          else lo = m;
        }
        return { x: origin.x + direction.x * hi, y: origin.y + direction.y * hi, z: origin.z + direction.z * hi, distance: hi };
      }
      prev = t;
    }
    return null;
  }

  // The shovel: a load of earth (or sand) dug out where you look, if it's
  // in reach, the length and breadth of the blade, a hand's breadth or so
  // deep. You stand to it a moment as you dig. (Down to the stone: past
  // that, the pickaxe.)
  #shovel(i, origin, direction) {
    if (!this.digging) return;
    // (Into a hillside, a pit's side or a tunnel: a tunnel, dug on in. Down at the ground: dug down.)
    const side = this.#tunnelHit(origin, direction, REACH);
    if (side?.sideways) return this.#tunnel(i, side, direction, 'soil');
    const ground = this.#groundAlong(origin, direction, REACH);
    if (!ground) return this.hotbar?.flash('Point at the ground in front of you to dig');
    if (this.digging.materialAt(ground.x, ground.z) === 'stone') return this.hotbar?.flash('Stone: break into it with a pickaxe');
    this.#digGround(i, ground, 'soil');
  }

  // Where the look first meets the ground, tunnels and all (the land's surface, or a tunnel's wall,
  // roof or floor): { x, y, z, distance, sideways }, sideways if it's one to tunnel into (a tunnel's
  // own wall, a steep bank or hillside, or the ground looked at across rather than down at).
  #tunnelHit(origin, direction, reach) {
    const tunnels = this.digging?.tunnels;
    if (!tunnels) return null;
    const solid = (x, y, z) => {
      const g = this.groundAt(x, z);
      return Number.isFinite(g) && y <= g && tunnels.field(x, y, z) > 0;
    };
    let prev = 0.2;
    for (let t = 0.2; t <= reach; t += 0.04) {
      if (!solid(origin.x + direction.x * t, origin.y + direction.y * t, origin.z + direction.z * t)) {
        prev = t;
        continue;
      }
      let lo = prev, hi = t;
      for (let k = 0; k < 5; k++) {
        const m = (lo + hi) / 2;
        if (solid(origin.x + direction.x * m, origin.y + direction.y * m, origin.z + direction.z * m)) hi = m;
        else lo = m;
      }
      const x = origin.x + direction.x * hi, y = origin.y + direction.y * hi, z = origin.z + direction.z * hi;
      const g = this.groundAt(x, z);
      const inside = g - y > 0.25 || tunnels.field(x, y + 0.3, z) < 0 || tunnels.field(x, y - 0.3, z) < 0;
      const slope = Math.max(Math.abs(this.groundAt(x + 0.3, z) - this.groundAt(x - 0.3, z)), Math.abs(this.groundAt(x, z + 0.3) - this.groundAt(x, z - 0.3))) / 0.6;
      return { x, y, z, distance: hi, inside, sideways: inside || slope > 1 || direction.y > -0.4 };
    }
    return null;
  }

  // A load dug out sideways (the shovel's of earth, the pick's of stone), on into a tunnel: see Tunnels.
  #tunnel(i, hit, direction, what) {
    this.#animate('dig', 0.75);
    this.cooldown = 0.75;
    this.rootedUntil = this.time + 0.75;
    this.#later(0.32, () => {
      const stone = what === 'stone', dig = this.digging, gen = dig.generator;
      // (Each tool only its own: earth by the shovel, stone by the pick; the load cut off smoothly where
      // the one meets the other, how far past that line a point is.)
      const limit = (x, y, z) => {
        const past = gen.getHeight(x, z) - y - dig.soilAt(x, z).soil; // (into the stone: above nothing)
        return stone ? -past : past;
      };
      const under = (x, y, z) => y < this.groundAt(x, z);
      const c = { x: hit.x + direction.x * 0.3, y: hit.y + direction.y * 0.3, z: hit.z + direction.z * 0.3 };
      const took = dig.tunnels.carve(c.x, c.y, c.z, stone ? 0.43 : 0.53, limit, under); // (a fifth bigger than the first loads)
      if (took < 0.004) return this.hotbar?.flash(stone ? 'Earth here: dig it with a shovel' : 'Stone: break into it with a pickaxe');
      this.inventory.wear(i, 1);
      this.sound?.call(stone ? 'strike' : 'dig', 0, stone ? 0.6 : 0.55);
      if (stone) {
        this.sound?.call('pebbles', 0, 0.35);
        this.wildlife.noise?.(c.x, c.z, 0.9);
        // (Broken stone: a rock in hand now and then.)
        this.tunnelRock = (this.tunnelRock ?? 0) + took;
        if (this.tunnelRock > 0.35) (this.tunnelRock = 0), this.#give('rock', 1, { x: c.x, y: c.y + 0.3, z: c.z });
      }
      this.dirty = true;
    });
  }

  // The bucket: dipped in water (a river, a lake, the sea, or water you've
  // let run), it's full; full, it's emptied out where you look, and the water
  // runs from there (watering what's growing where it goes). See WaterSim.
  #bucket(s, origin, direction) {
    const BUCKET = 0.08; // (m³: a big wooden bucket's worth)
    // (Where the look first meets water or the ground.)
    let hit = null, wet = null;
    for (let t = 0.3; t <= REACH + 0.5 && !hit; t += 0.05) {
      const x = origin.x + direction.x * t, y = origin.y + direction.y * t, z = origin.z + direction.z * t;
      const w = this.waterAt?.(x, z);
      if (w && !w.frozen && y <= w.level) (hit = { x, y, z }), (wet = w);
      else if (y <= this.groundAt(x, z)) hit = { x, y, z };
    }
    if (!hit) return this.hotbar?.flash(s.full ? 'Point at the ground to pour it out' : 'Point at water to fill it');
    this.#animate('use', 0.45);
    this.cooldown = 0.5;
    if (!s.full) {
      if (!wet) return this.hotbar?.flash('Dip it in water to fill it: a river, a lake, a pool');
      // (Water you've let run: some of it taken up; a river, a lake or the sea: as much as it holds.)
      if (wet.sim && this.waterSim.scoop(hit.x, hit.z, BUCKET) < BUCKET * 0.3) return this.hotbar?.flash('Too shallow to fill it here');
      if (wet.sim) this.onWater?.('scoop', hit.x, hit.z, BUCKET);
      s.full = true;
      this.sound?.call('splash', 0, 0.4);
      this.dirty = true;
      return this.hotbar?.flash('A bucket of water: click to pour it out');
    }
    if (wet && !wet.sim) return this.hotbar?.flash('Pour it out on the ground');
    s.full = false;
    this.waterSim?.pour(hit.x, hit.z, BUCKET);
    this.onWater?.('pour', hit.x, hit.z, BUCKET); // (online: the others' water too)
    this.sound?.call('pour', 0, 0.6);
    // (Poured over a plot: watered, there and then.)
    for (const p of this.structures.list) if (p.type === 'plot' && Math.hypot(p.x - hit.x, p.z - hit.z) < 1.6) this.structures.water(p);
    this.dirty = true;
  }

  // One load dug (the shovel's of earth, the pick's of stone): the stroke, and you held still for it.
  #digGround(i, ground, what) {
    this.#animate('dig', 0.75);
    this.cooldown = 0.75;
    this.rootedUntil = this.time + 0.75;
    this.#later(0.32, () => {
      const stone = what === 'stone';
      const took = this.digging.dig(ground.x, ground.z, stone ? 0.26 : 0.34, stone ? 0.17 : 0.26, what); // (a fifth bigger and deeper than the first loads)
      if (!took) return this.hotbar?.flash(stone ? 'As deep as it goes: bedrock' : 'Down to the stone: the pickaxe from here');
      this.inventory.wear(i, 1);
      this.sound?.call(stone ? 'strike' : 'dig', 0, stone ? 0.6 : 0.55);
      if (stone) this.sound?.call('pebbles', 0, 0.35);
      if (stone) this.wildlife.noise?.(ground.x, ground.z, 0.9);
      this.dirty = true;
    });
  }

  #mine(i, origin, direction, power) {
    this.#animate('chop', 0.62);
    this.cooldown = 0.7 / Math.sqrt(power);
    this.#later(0.36, () => {
      this.wildlife.noise?.(origin.x, origin.z, 0.9); // (the ring of the pick on rock)
      const vein = this.items.pick(origin, direction, REACH + 0.3);
      const boulder = this.#boulderAlong(origin, direction, REACH + 0.3);
      const face = this.solidHit(origin, direction, REACH + 0.3);
      const faceD = face ? face.point.distanceTo(origin) : Infinity;
      let where = null, target = null, stone = null, side = null;
      if (vein?.item.node && vein.distance <= Math.min(faceD, boulder?.distance ?? Infinity) + 0.4) {
        target = vein;
        where = new Vector3(vein.item.x, vein.item.y + 0.2, vein.item.z);
      } else if (boulder && boulder.distance <= faceD + 0.3) (where = boulder.point), (stone = boulder);
      else if (!face?.cave && (side = this.#tunnelHit(origin, direction, REACH + 0.3)) && (side.inside || (side.sideways && this.digging.materialAt(side.x, side.z, this.digging.generator.getHeight(side.x, side.z) - side.y) === 'stone')) && side.distance <= faceD + 0.3) {
        // (Into the stone of a tunnel, a pit's side or a hillside: dug on in. See #tunnel.)
        return this.#tunnel(i, side, direction, 'stone');
      } else if (face && (face.cave || face.normal.y < 0.6 || this.#mesaTop(face.point))) where = face.point; // (a mesa's top is bare caprock: you can break it, flat as it is)
      if (!where) {
        // The ground itself: where it's stone (bare rock, or dug down to the stone), the pick bites into it.
        const ground = this.digging && !face?.cave ? this.#groundAlong(origin, direction, REACH + 0.3) : null;
        if (ground && this.digging.materialAt(ground.x, ground.z) === 'stone') return this.#digGround(i, ground, 'stone');
        if (ground || face) this.hotbar?.flash(this.digging ? 'Earth here: dig it with a shovel. The pick is for stone: bare rock, a boulder, a vein of ore' : 'The pick is for stone: bare rock, a boulder, a vein of ore');
        return this.sound?.call('whoosh', 0, 0.2);
      }
      this.inventory.wear(i, 1);
      this.sound?.call('strike', 0, 0.7);
      this.skill('mining', 1);
      this.sound?.call('thunk', 0, 0.5);
      const id = target ? target.id : 'rock';
      this.felling.spray(where, origin, { iron: 0xa0502c, coal: 0x24201e, goldOre: 0xf0c030, mountainOre: 0x9ab0c8 }[id] ?? 0x8e8a84);
      // How many blows it wants, and how many it's had (a crack in the rock
      // here keeps for half a minute).
      const needs = Math.max(1, Math.ceil(({ rock: stone ? Math.min(8, 3 + Math.round(stone.size)) : 4, coal: 5, iron: 6, mountainOre: 8, goldOre: 8 }[id] ?? 4) / power));
      this.cracks ??= new Map();
      const key = target ? target.item.key : stone?.key ? `boulder:${stone.key}` : `${Math.round(where.x / 1.5)},${Math.round(where.y / 1.5)},${Math.round(where.z / 1.5)}`;
      for (const [k, c] of this.cracks) if (this.time - c.at > 30) this.cracks.delete(k);
      const crack = this.cracks.get(key) ?? { hits: 0 };
      crack.hits++;
      crack.at = this.time;
      this.cracks.set(key, crack);
      const label = target ? ITEMS[id].name : 'rock';
      if (crack.hits < needs) {
        this.breaking = { label: `Breaking the ${label.toLowerCase()}`, frac: crack.hits / needs, until: this.time + 2.5 };
        return;
      }
      // Broken.
      this.cracks.delete(key);
      this.breaking = { label: `Breaking the ${label.toLowerCase()}`, frac: 1, until: this.time + 0.8 };
      this.sound?.call('crack', 0, 0.6);
      const at = { x: where.x, y: where.y + 0.3, z: where.z };
      if (target) {
        this.items.take(target);
        const n = 1 + (Math.random() < 0.2 * power ? 1 : 0);
        this.#give(id, n, at);
        this.#give('rock', 1, at);
        this.hotbar?.flash(`${ITEMS[id].name}${n > 1 ? ` ×${n}` : ''}, and a stone`);
      } else {
        // (A boulder broken up: it falls apart into stone and is gone, in a burst of chips and dust.)
        if (stone?.key && this.rocks.removeKey?.(stone.key)) {
          const c = { x: where.x, y: where.y, z: where.z };
          this.felling.burst(c, stone.size);
          this.sound?.call('thump', 0, 0.8);
          this.dirty = true;
        }
        const flint = Math.random() < (stone ? 0.3 : 0.14);
        // (Iron ore in the rock, now and then: only up in the mountains, or down in the caves; never in the lowlands.)
        const gen = this.generator?.(), mount = gen?.getMountainness?.(where.x, where.z) ?? 0;
        const under = gen ? where.y < gen.getHeight(where.x, where.z) - 3 : false;
        const ore = (under || mount > 0.38) && Math.random() < (stone ? 0.04 : 0.02) + 0.1 * Math.min(1, Math.max(0, (mount - 0.3) / 0.3));
        if (ore) this.#give('iron', 1, at);
        const n = 1 + (Math.random() < 0.4 ? 1 : 0) + (stone ? Math.min(2, Math.floor(stone.size)) : 0);
        this.#give('rock', n, at);
        if (flint) this.#give('flint', 1, at);
        this.hotbar?.flash(`${ITEMS.rock.name}${n > 1 ? ` ×${n}` : ''}${flint ? ', and flint' : ''}${ore ? ', and iron ore!' : ''}`);
      }
    });
  }

  // Whether (x, z) is up on a mesa (its caprock), not down on the flats.
  #mesaTop(p) {
    const f = this.generator().getFeatures(p.x, p.z);
    return f.mesa > 0.35 && f.mesaHeight > 17 * f.mesa;
  }

  // The boulder a ray meets (within reach): { point, distance }, or null.
  #boulderAlong(origin, direction, reach) {
    const C = this.config.chunkSize, ccx = Math.floor(origin.x / C), ccz = Math.floor(origin.z / C);
    let best = null;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const list = this.rocks?.boulders.get(`${ccx + dx},${ccz + dz}`);
      if (!list) continue;
      for (let k = 0; k < list.length; k += 7) {
        const [bx, bz, by, hx, hy, hz] = list.slice(k, k + 6);
        if (hy < 0.25 || Math.abs(bx - origin.x) > reach + 4 || Math.abs(bz - origin.z) > reach + 4) continue;
        const r = Math.max(hx, hz) * 0.95;
        const ox = bx - origin.x, oy = by + hy * 0.3 - origin.y, oz = bz - origin.z;
        const t = ox * direction.x + oy * direction.y + oz * direction.z;
        const off2 = ox * ox + oy * oy + oz * oz - t * t;
        if (t < 0 || off2 > r * r) continue;
        const d = t - Math.sqrt(r * r - off2);
        if (d > reach) continue;
        if (!best || d < best.distance) best = { distance: d, point: origin.clone().addScaledVector(direction, Math.max(0, d)), key: this.rocks.keyOf?.(bx, bz), size: Math.max(hx, hy, hz) };
      }
    }
    return best;
  }

  // (A sword: a swing, quicker than a spear's thrust.)
  #stab(i, origin, direction, swing = false) {
    this.#animate(swing ? 'chop' : 'thrust', swing ? 0.36 : 0.4);
    this.cooldown = swing ? 0.55 : 0.75;
    this.#later(swing ? 0.18 : 0.12, () => {
      // (Where you're pointing as the blow lands, not where you were.)
      const o = this.camera.position.clone(), d = this.camera.getWorldDirection(new Vector3());
      const hit = this.#aimNear(o, d, REACH + 0.5);
      if (hit) return this.#strike(i, hit, o);
      // A fish, in the water in front of you?
      if (this.#spearFish(o, d, REACH + 0.8, 0.6, ITEMS[this.inventory.slots[i]?.id]?.harpoon)) this.inventory.wear(i, 1);
      else this.sound?.call('whoosh', 0, 0.25);
    });
  }

  // A blow's aim: along the ray, or a hand's breadth off it (a thrust or a
  // swing isn't a pin-point).
  #aimNear(o, d, reach) {
    const direct = this.#aimAny(o, d, reach);
    if (direct) return direct;
    const right = new Vector3().crossVectors(d, UP).normalize(), up = new Vector3().crossVectors(right, d);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const hit = this.#aimAny(o.clone().addScaledVector(right, a * 0.13).addScaledVector(up, b * 0.13), d, reach);
      if (hit) return hit;
    }
    return null;
  }

  // The nearest creature along a ray: an animal, or a spider in the caves.
  #aimAny(o, d, reach) {
    const a = this.wildlife.aim(o, d, reach), s = this.spiders?.aim(o, d, reach), w = this.sea?.aim(o, d, reach);
    let best = a;
    for (const h of [s, w]) if (h && (!best || h.distance < best.distance)) best = h;
    return best;
  }

  // A spider struck or shot.
  #hitSpider(hit, sharp, from) {
    if (hit.sea) return this.#hitSea(hit, sharp, from);
    const out = this.spiders.wound(hit.animal, sharp);
    this.#wounded(hit, from);
    this.sound?.call('stab', 0, 0.5);
    this.sound?.call(out === 'dead' ? 'thump' : 'hiss', 0, hit.animal.boss ? 0.9 : 0.5);
    if (hit.animal.boss) {
      this.#bossFight(hit.animal);
      return this.hotbar?.flash(out === 'dead' ? `${hit.animal.boss.name} is dead` : 'A hit: she shrieks');
    }
    this.hotbar?.flash(out === 'dead' ? 'The spider curls up, dead' : 'A hit: it hisses');
  }

  // A creature of the sea struck or shot: a dolphin, a whale, the Deep Coil (all hard to kill).
  #hitSea(hit, sharp, from) {
    const c = hit.animal, out = this.sea.wound(c, sharp);
    this.#wounded(hit, from);
    this.sound?.call('stab', 0, 0.5);
    if (c.boss) {
      this.#bossFight(c);
      if (out !== 'dead') this.sound?.call('roar', 0, 0.8);
      return this.hotbar?.flash(out === 'dead' ? `${c.boss.name} is dead: it sinks into the dark` : 'A hit: it thrashes');
    }
    const name = c.kind === 'whale' ? 'whale' : 'dolphin';
    this.hotbar?.flash(out === 'dead' ? `The ${name} rolls over, dead` : c.kind === 'whale' ? 'A hit: it hardly notices, and sounds' : 'A hit: the pod dives and flees');
  }

  // Spearing a fish (along a ray, or where a thrown spear goes in): whether one was caught.
  #spearFish(origin, direction, reach, wide = 0.6, harpoon = false) {
    for (const f of this.fish?.list ?? []) {
      if (f.hidden || f.leap || f.salmon) continue;
      const ox = f.x - origin.x, oy = f.y - origin.y, oz = f.z - origin.z;
      const t = ox * direction.x + oy * direction.y + oz * direction.z;
      if (t < 0 || t > reach) continue;
      const r = Math.max(wide, (f.size ?? 0.3) * 0.7);
      if (ox * ox + oy * oy + oz * oz - t * t > r * r) continue;
      // (A big fish: a spear tears out of it; a harpoon's barbs hold, and you haul it in on the line.)
      const big = (f.made ?? f.size ?? 0.3) > 1; // (as made, not as drawn: see Fish's grown)
      if (big && !harpoon) {
        this.sound?.call('bigsplash', 0, 0.5);
        this.hotbar?.flash('The spear tears out of it: too big to hold on a spear. A harpoon would');
        return true;
      }
      this.fish.take(f);
      this.#give('rawFish', big ? Math.round(2 + (f.made ?? f.size ?? 1) * 2) : 1);
      this.sound?.call(big ? 'bigsplash' : 'splash', 0, 0.5);
      this.hotbar?.flash(big ? 'Harpooned: you haul the big fish in on the line, fighting all the way' : 'You speared a fish');
      if (big) this.skill('fishing', 4);
      return true;
    }
    return false;
  }

  #strike(i, hit, from = this.camera.position) {
    const a = hit.animal;
    const sharp = (ITEMS[this.inventory.slots[i]?.id]?.sharp ?? 1) * (this.inventory.slots[i]?.honed > 0 ? 1.33 : 1);
    if (hit.spider) {
      this.inventory.wear(i, 1);
      return this.#hitSpider(hit, sharp, from);
    }
    const outcome = this.wildlife.wound(a, { head: hit.head, from, hit, sharp });
    this.inventory.wear(i, 1);
    this.#wounded(hit, from);
    this.#report(a, outcome, hit.head);
    if (a.boss) this.#bossFight(a);
  }

  // A hit that went in: the sound of it, blood, the mark at the crosshair.
  #wounded(hit, from) {
    this.sound?.call('stab', 0, 0.8);
    if (hit.point) this.felling.spray(hit.point, from, 0x7a0a0a);
    this.hud.hitMark(hit.head);
  }

  // A fight with a great beast: its name and health at the top of the
  // screen, till it's dead or you've been out of the fight a while.
  #bossFight(a) {
    this.bossFight = { a, until: this.time + 10, drum: this.bossFight?.a === a ? this.bossFight.drum : 0 };
  }

  /** What a great beast is up to (see Wildlife.onBoss): its coming announced, its moves warned of. */
  bossEvent(type, a, text) {
    if (!a.boss || a.mirrored) return;
    this.#bossFight(a);
    if (type === 'intro' || type === 'rage') this.onFright?.(a.x, a.y, a.z, 2); // (its roar: every bird for a long way round up out of the trees)
    if (type === 'intro') {
      this.hud.bossIntro?.(a.boss.name, a.boss.title);
      this.shake = Math.max(this.shake ?? 0, 0.8);
    } else if (text) this.hud.bossWarn?.(text, type === 'rage');
  }

  // The numbers kept as you go (see Stats): how far you've gone and how, how high, how deep.
  #tally(dt, ctx) {
    if (this.mode !== 'survival' || !this.survival.alive || this.sleeping) return;
    const cam = this.camera.position, last = (this._tallyAt ??= { x: cam.x, z: cam.z });
    const d = Math.hypot(cam.x - last.x, cam.z - last.z);
    last.x = cam.x;
    last.z = cam.z;
    if (d > 0.005 && d < 20 * Math.max(dt, 0.016)) {
      const c = this.controls;
      if (this.riding || c.vehicle) this.stats.add('ridden', d);
      else if (c.swimming) this.stats.add('swum', d);
      else if (c.gliding) this.stats.add('glided', d);
      else if (c.mode === 'walk') this.stats.add('walked', d);
    }
    if ((this.tallyWait = (this.tallyWait ?? 0) - dt) > 0) return;
    this.tallyWait = 1;
    const feet = cam.y - (this.controls.eyeHeight ?? 1.7);
    if (!ctx?.cave) this.stats.max('highest', feet);
    else {
      const depth = this.generator().getHeight(cam.x, cam.z) - feet;
      if (depth > 2) this.stats.max('deepest', depth);
    }
  }

  /**
   * Your shot went home: a soft thunk, and the crosshair flicks (redder for
   * a head shot, a ring for a kill), so you know it hit, however far off.
   */
  /**
   * A tool worn through, breaking in your hand: a sharp crack, splinters (or
   * shards of stone, or of metal) flying out in front of you, and word of it.
   */
  #toolBroke(id) {
    const item = ITEMS[id];
    if (!item) return;
    this.sound?.call('crack', 0, 0.7);
    const c = this.camera, f = new Vector3();
    c.getWorldDirection(f);
    const right = new Vector3().crossVectors(f, c.up).normalize();
    const at = c.position.clone().addScaledVector(f, 0.7).addScaledVector(right, 0.28);
    at.y -= 0.3;
    const name = `${id} ${item.name}`.toLowerCase();
    const colour = /iron|steel|bronze|copper|metal/.test(name) ? 0x8a8e94 : /stone|flint|obsidian|rock/.test(name) ? 0x7a756c : 0x9a7448;
    this.felling.spray(at, c.position.clone().addScaledVector(f, -2), colour);
    this.felling.spray(at, c.position.clone().addScaledVector(f, -2), 0x6a4a2a); // (and its haft)
    this.hotbar?.flash(`Your ${item.name.toLowerCase()} broke`);
  }

  #hitMark(head, killed) {
    this.sound?.call('thunk', 0, head ? 0.75 : 0.55);
    const c = document.getElementById('crosshair');
    if (!c) return;
    c.classList.remove('ch-hit', 'ch-head', 'ch-kill');
    void c.offsetWidth; // (so it plays again, hit after hit)
    c.classList.add('ch-hit');
    if (head) c.classList.add('ch-head');
    if (killed) c.classList.add('ch-kill');
    clearTimeout(this._hitMarkT);
    this._hitMarkT = setTimeout(() => c.classList.remove('ch-hit', 'ch-head', 'ch-kill'), 450);
  }

  #report(a, outcome, head) {
    // (Points for a hit: archery, if it was a bow or crossbow in your hand. And a kill, achieved.)
    const held = this.inventory.slots[this.hotbar?.index ?? 0]?.id;
    if (held === 'bow' || held === 'antlerBow' || held === 'crossbow') this.skill('archery', outcome === 'dead' ? 5 : 3);
    if (outcome === 'dead') {
      this.stats.add(a.boss ? 'beasts' : 'hunted');
      this.#achieve('hunt');
      if (['grizzly', 'blackBear', 'moose', 'bison'].includes(a.kind)) this.#achieve('biggame');
      if (a.boss) {
        this.#achieve('boss');
        // (Remembered, for its gold statue: see goldStatue.)
        this.beastsDown ??= [];
        if (!this.beastsDown.some((b) => b.name === a.boss.name)) this.beastsDown.push({ kind: a.boss.kind, name: a.boss.name });
      }
    }
    if (a.boss) {
      if (outcome === 'dead') this.hotbar?.flash(`${a.boss.name} is dead`);
      return;
    }
    const name = NAMES[a.kind] ?? 'animal';
    const text = { dead: `The ${name} is dead`, down: head ? `A blow to the head: the ${name} is down` : `The ${name} is down: finish it`, lame: `The ${name} is limping`, hit: `You wounded the ${name}` }[outcome];
    if (text) this.hotbar?.flash(text);
  }

  // Launching a spear or an arrow along a ray.
  #launch(kind, stack, origin, direction, speed, power = 1) {
    const mesh = new Mesh(this.items.model(kind === 'spear' ? stack.id : kind), this.items.material);
    mesh.castShadow = true;
    const pos = origin.clone().addScaledVector(direction, 0.6);
    pos.y -= 0.12;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const vel = direction.clone().multiplyScalar(speed).add(new Vector3(0, kind === 'spear' ? 1.2 : kind === 'arrow' ? 0.4 : 0.1, 0));
    // (A fire arrow: its waxed head alight as it flies.)
    const fire = !!ITEMS[stack.id]?.fire;
    if (fire) {
      const flame = new Mesh((this.flameGeo ??= new OctahedronGeometry(0.06, 0)), (this.flameMat ??= new MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.9, depthWrite: false })));
      flame.position.z = 0.36;
      flame.scale.set(0.8, 0.8, 1.8);
      mesh.add(flame);
      this.sound?.call('ignite', 0, 0.35);
    }
    this.flying.push({ kind, mesh, pos, vel, stack, life: 7, power, fire });
    // (Online: for the others to see it fly.)
    const r = (v) => Math.round(v * 100) / 100;
    this.onShot?.({ m: kind === 'spear' ? stack.id : kind, p: [r(pos.x), r(pos.y), r(pos.z)], v: [r(vel.x), r(vel.y), r(vel.z)] });
  }

  /**
   * Someone else's spear or arrow, online, flying as theirs does: only to
   * be seen (where it ends up comes as a dropped item, and what it hit,
   * from them).
   */
  ghostShot(f) {
    if (!ITEMS[f.m] || !Array.isArray(f.p) || !Array.isArray(f.v)) return;
    const mesh = new Mesh(this.items.model(f.m), this.items.material);
    mesh.castShadow = true;
    const pos = new Vector3(...f.p);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.ghosts.push({ mesh, pos, vel: new Vector3(...f.v), life: 7 });
  }

  #flyGhosts(dt) {
    for (const g of this.ghosts) {
      g.life -= dt;
      const step = g.vel.length() * dt;
      dir.copy(g.vel).normalize();
      // (Into a creature, or the ground: gone, as theirs stops there.)
      const ground = this.groundAt(g.pos.x, g.pos.z, g.pos.y + 1);
      if (this.wildlife.aim(g.pos, dir, step + 0.3) || (Number.isFinite(ground) && g.pos.y < ground + 0.1) || g.life <= 0) {
        g.done = true;
        const d = Math.hypot(g.pos.x - this.camera.position.x, g.pos.z - this.camera.position.z);
        if (d < 40) this.sound?.call('thunk', 0, 0.3 * Math.min(1, 6 / (d + 3)));
        continue;
      }
      g.pos.addScaledVector(g.vel, dt);
      g.vel.y -= 9.8 * dt;
      g.mesh.position.copy(g.pos);
      g.mesh.quaternion.setFromUnitVectors(FORWARD, dir);
      const w = this.waterAt(g.pos.x, g.pos.z);
      if (w && g.pos.y < w.level && !g.wet) {
        g.wet = true;
        g.vel.multiplyScalar(0.25);
        this.traces?.splash(g.pos.x, w.level, g.pos.z, 6, 1.5, 0.6);
      }
    }
    for (const g of this.ghosts) if (g.done) this.scene.remove(g.mesh);
    this.ghosts = this.ghosts.filter((g) => !g.done);
  }

  // --- Black powder ------------------------------------------------------------------

  // A powder charge: its fuse lit and thrown (right-click). It rolls to a
  // stop and, four seconds after it was lit, goes off (see #blast).
  #lightCharge(i, ray) {
    const st = this.inventory.slots[i];
    if (!st) return;
    const { origin, direction } = this.#ray(ray);
    const w = this.waterAt(origin.x, origin.z);
    if (w && origin.y < w.level + 0.2) return this.hotbar?.flash('The fuse won\'t light under water');
    this.inventory.remove('powderCharge', 1);
    this.#animate('throw', 0.5);
    this.cooldown = 0.8;
    this.sound?.call('hiss', 0, 0.5);
    const mesh = new Mesh(this.items.model('powderCharge'), this.items.material);
    const spark = new Mesh((this.sparkGeo ??= new OctahedronGeometry(0.05, 0)), (this.sparkMat ??= new MeshBasicMaterial({ color: 0xffc040 })));
    spark.position.set(0.05, 0.38, 0);
    mesh.add(spark);
    const pos = origin.clone().addScaledVector(direction, 0.6);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const vel = direction.clone().multiplyScalar(14);
    vel.y += 2.5;
    (this.lit ??= []).push({ mesh, spark, pos, vel, fuse: 4, spin: rnd(-6, 6) });
    this.hotbar?.flash('The fuse is lit: get clear!');
  }

  #charges(dt) {
    if (!this.lit?.length) return;
    for (const c of this.lit) {
      c.fuse -= dt;
      c.spark.visible = Math.random() < 0.8;
      c.spark.scale.setScalar(0.6 + Math.random() * 0.9);
      if (!c.rest) {
        c.vel.y -= 9.8 * dt;
        c.pos.addScaledVector(c.vel, dt);
        c.mesh.rotation.x += c.spin * dt;
        const g = this.groundAt(c.pos.x, c.pos.z, c.pos.y + 1);
        if (Number.isFinite(g) && c.pos.y < g) {
          c.pos.y = g;
          // (A bounce, smaller each time; then it rolls to a stop.)
          if (Math.abs(c.vel.y) > 2) (c.vel.y *= -0.3), c.vel.x *= 0.6, c.vel.z *= 0.6, this.sound?.call('thunk', 0, 0.25);
          else {
            c.vel.y = 0;
            c.vel.x *= Math.max(0, 1 - 4 * dt);
            c.vel.z *= Math.max(0, 1 - 4 * dt);
            if (Math.hypot(c.vel.x, c.vel.z) < 0.2) c.rest = true;
          }
        }
        // (Into the water: the fuse is out, and the powder's spoilt.)
        const w = this.waterAt(c.pos.x, c.pos.z);
        if (w && c.pos.y < w.level - 0.1) {
          this.traces?.splash(c.pos.x, w.level, c.pos.z, 4, 1, 0.5);
          this.sound?.call('hiss', 0, 0.3);
          c.fuse = Infinity;
          c.dead = true;
        }
        c.mesh.position.copy(c.pos);
      }
      if (c.fuse <= 0) {
        c.dead = true;
        this.#blast(c.pos.clone());
      }
    }
    for (const c of this.lit) if (c.dead) this.scene.remove(c.mesh);
    this.lit = this.lit.filter((c) => !c.dead);
    this.#blastFx(dt);
  }

  /**
   * Black powder going off at `p`: everything near it hurt (you too), the
   * animals round about scattered, boulders and ore veins broken up (their
   * stone and ore thrown out), the trees close by brought down, the ground
   * scorched, dry grass maybe set alight. `power` 1 is one charge.
   */
  #blast(p, power = 1) {
    this.wildlife.noise?.(p.x, p.z, 3 * power); // (heard for kilometres)
    const R = 6 * power, cam = this.camera.position;
    const d = Math.hypot(p.x - cam.x, p.y - cam.y, p.z - cam.z);
    this.sound?.thunder?.(Math.max(40, d * 3), Math.max(-1, Math.min(1, (p.x - cam.x) / Math.max(1, d))));
    this.sound?.call('crack', 0, Math.min(1, 12 / (d + 4)));
    this.shake = Math.min(1.5, Math.max(this.shake ?? 0, 1.3 * (1 - d / 60)));
    this.wildlife.startle?.(p.x, p.z, 140);
    this.onFright?.(p.x, p.y, p.z, 1.5);
    // The flash and the fireball, and the smoke after.
    this.#blastShow(p, power);
    // The beasts close by.
    for (const a of this.wildlife.animals) {
      if (!a.alive || a.tame && a.inPen) continue;
      const ad = Math.hypot(a.x - p.x, (a.y ?? p.y) - p.y, a.z - p.z);
      if (ad > R * 1.4) continue;
      const f = 1 - ad / (R * 1.4);
      const outcome = this.wildlife.wound(a, { from: p, sharp: (a.boss ? 4 : 7) * f * f * power + 0.5 });
      if (a.boss && a.alive) this.#bossFight(a);
      if (outcome === 'dead' || !a.alive) this.#report?.(a, 'dead', false);
    }
    // You.
    if (d < R * 1.5) this.hurt(75 * power * (1 - d / (R * 1.5)) ** 1.5, 'your own black powder');
    // Boulders: broken up and gone, their stone thrown out.
    const C = this.config.chunkSize, ccx = Math.floor(p.x / C), ccz = Math.floor(p.z / C);
    let broke = 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const list = this.rocks?.boulders.get(`${ccx + dx},${ccz + dz}`);
      if (!list) continue;
      const hits = [];
      for (let k = 0; k < list.length; k += 7) {
        const [bx, bz, by, hx, hy, hz] = list.slice(k, k + 6);
        const size = Math.max(hx, hy, hz);
        if (Math.hypot(bx - p.x, bz - p.z) - size > R * 0.75 || Math.abs(by - p.y) > R) continue;
        hits.push({ x: bx, y: by + hy * 0.5, z: bz, size, key: this.rocks.keyOf?.(bx, bz) });
      }
      for (const b of hits) {
        if (!b.key || !this.rocks.removeKey?.(b.key)) continue;
        broke++;
        this.felling.burst(b, b.size);
        this.#give('rock', 2 + Math.min(4, Math.floor(b.size * 1.5)), b);
        if (Math.random() < 0.35) this.#give('flint', 1, b);
      }
    }
    // Ore veins: broken out, ore and all.
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (const src of [this.items.chunks?.get(`${ccx + dx},${ccz + dz}`), this.items.caves?.get(`${ccx + dx},${ccz + dz}`)]) {
        for (const it of src?.items ?? []) {
          if (it.gone || !it.node || Math.hypot(it.x - p.x, it.y - p.y, it.z - p.z) > R * 0.7) continue;
          this.items.take({ kind: 'ground', item: it, id: it.id, distance: 0 });
          const at = { x: it.x, y: it.y + 0.4, z: it.z };
          this.#give(it.id, 2, at);
          this.#give('rock', 1, at);
          broke++;
        }
      }
    }
    // The trees close by: down they come, away from the blast.
    const seen = new Set(), o = new Vector3(p.x, p.y + 0.8, p.z), wind = this.wind?.() ?? { x: 0, z: 0 };
    for (let k = 0; k < 20; k++) {
      const a = (k / 20) * Math.PI * 2, dir = new Vector3(Math.cos(a), 0, Math.sin(a));
      const t = this.trees.pick(o, dir, R * 0.6);
      if (!t || t.bush || seen.has(t.key)) continue;
      seen.add(t.key);
      if (this.felling.chop(t, o, t.y + 0.5, wind, 999) === 'fell') this.stats.add('trees');
    }
    // The ground scorched; dry grass or brush may catch.
    if (Math.random() < 0.3) this.ignite?.(p.x, p.y, p.z);
    if (broke || seen.size) this.dirty = true;
    this.cracks?.clear?.();
  }

  #blastShow(p, power) {
    const fx = (this.blasts ??= []);
    const ball = new Mesh((this.blastGeo ??= new OctahedronGeometry(1, 2)), new MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.95, depthWrite: false }));
    ball.position.set(p.x, p.y + 0.6, p.z);
    this.scene.add(ball);
    fx.push({ mesh: ball, t: 0, life: 0.45, grow: 4.2 * power, fade: true, fire: true });
    for (let k = 0; k < 7; k++) {
      const m = new Mesh(this.blastGeo, new MeshLambertMaterial({ color: 0x5a5652, transparent: true, opacity: 0.7, depthWrite: false }));
      m.position.set(p.x + rnd(-1.5, 1.5), p.y + 0.8 + rnd(0, 1.2), p.z + rnd(-1.5, 1.5));
      this.scene.add(m);
      fx.push({ mesh: m, t: -k * 0.04, life: 4 + rnd(0, 2), grow: (2 + rnd(0, 1.5)) * power, rise: rnd(0.8, 2), fade: true });
    }
    // (A black scorch on the ground, a while.)
    const g = this.groundAt(p.x, p.z, p.y + 1);
    const scorch = new Mesh((this.scorchGeo ??= new CylinderGeometry(1, 1, 0.04, 10)), new MeshBasicMaterial({ color: 0x1a1612, transparent: true, opacity: 0.7, depthWrite: false }));
    scorch.position.set(p.x, (Number.isFinite(g) ? g : p.y) + 0.05, p.z);
    scorch.scale.set(2.6 * power, 1, 2.6 * power);
    this.scene.add(scorch);
    fx.push({ mesh: scorch, t: 0, life: 90, grow: 0, fade: true, still: true });
    this.felling.burst({ x: p.x, y: p.y + 0.3, z: p.z }, 1.4 * power, 0x4a4036);
  }

  #blastFx(dt) {
    if (!this.blasts?.length) return;
    for (const b of this.blasts) {
      b.t += dt;
      if (b.t < 0) continue;
      const k = Math.min(1, b.t / b.life);
      if (!b.still) {
        const s = b.fire ? 0.3 + b.grow * Math.sqrt(k) : 0.5 + b.grow * (1 - (1 - k) ** 3);
        b.mesh.scale.setScalar(s);
        if (b.rise) b.mesh.position.y += b.rise * dt * (1 - k);
      }
      if (b.fade) b.mesh.material.opacity = (b.fire ? 0.95 : b.still ? 0.7 : 0.7) * (b.still ? Math.min(1, (1 - k) * 4) : 1 - k);
      if (b.fire) b.mesh.material.color.setHSL(0.09 - 0.06 * k, 1, 0.6 - 0.35 * k);
      if (k >= 1) b.done = true;
    }
    for (const b of this.blasts) if (b.done) this.scene.remove(b.mesh), b.mesh.material.dispose();
    this.blasts = this.blasts.filter((b) => !b.done);
  }

  #throw(i, ray) {
    const s = this.inventory.take(i);
    const { origin, direction } = this.#ray(ray);
    this.#animate('throw', 0.5);
    this.#launch('spear', s, origin, direction, 28);
    this.cooldown = 0.6;
    this.sound?.call('whoosh', 0, 0.5);
  }

  // Where a fire arrow comes down: it may set what's there burning (the
  // grass, the leaf litter, a tree, something built of wood), less likely
  // in the wet, hardly at all in the snow.
  #fireArrowLands(x, y, z, chance) {
    const wet = (this.lastCtx?.rain ?? 0) > 0.3 ? 0.15 : (this.winter ?? 0) > 0.6 ? 0.1 : 1;
    if (Math.random() > chance * wet) return;
    this.ignite?.(x, y, z);
    this.sound?.call('crackle', 0, 0.6);
  }

  // Which arrows you shoot: of the kinds you carry, those in the slot
  // nearest your bow (plain arrows if they're only in the pack).
  #ammo() {
    const at = this.hotbar?.index ?? 0, slots = this.inventory.slots;
    let best = null, bd = Infinity;
    slots.forEach((st, k) => {
      if (!st || !ARROWS.includes(st.id)) return;
      const d = Math.abs(k - at) + (k >= 9 ? 20 : 0);
      if (d < bd) (bd = d), (best = st.id);
    });
    return best;
  }

  // Letting an arrow fly: the longer the bow's been drawn (up to a second), the harder.
  #loose(i, origin, direction) {
    if (!this.drawing) return;
    const draw = Math.min(1, (this.time - this.drawing.since) / drawTime(this.inventory.slots[i]?.id));
    this.drawing = null;
    // (The arrows nearest the bow in your hotbar: those are the ones on the string.)
    const ammo = this.#ammo();
    if (draw < 0.15 || !ammo || !this.inventory.remove(ammo, 1)) return;
    const power = ITEMS[this.inventory.slots[i]?.id]?.power ?? 1;
    this.inventory.wear(i, 1);
    this.#animate('loose', 0.25);
    this.#launch('arrow', Inventory.stack(ammo, 1), origin, this.#sway(direction), (16 + 34 * draw) * power * (1 + 0.03 * this.skillLevel('archery')), power);
    this.skill('archery', 0.5);
    this.cooldown = 0.35;
    this.sound?.call('whoosh', 0, 0.35 + 0.3 * draw);
  }

  // Shooting on the move: running, the shot goes wild (some degrees off,
  // any way); walking, a little off; standing still (or crouched), true.
  #sway(direction) {
    const c = this.controls, moving = c.moving ?? (c.currentSpeed ?? 0) > 0.5;
    const spread = (c.sprinting ? 0.14 : moving && !c.crouch ? 0.025 : 0) * (1 - 0.06 * this.skillLevel('archery'));
    if (!spread) return direction;
    const d = direction.clone();
    d.x += (Math.random() - 0.5) * 2 * spread;
    d.y += (Math.random() - 0.5) * 2 * spread * 0.8;
    d.z += (Math.random() - 0.5) * 2 * spread;
    return d.normalize();
  }

  // The crossbow: wind it (a bolt from your pack, two seconds), then a
  // click looses it: fast and flat, and it strikes hard.
  #crossbow(i, origin, direction) {
    const s = this.inventory.slots[i];
    if (this.winding || this.cooldown > 0) return;
    if (s.loaded) {
      s.loaded = false;
      this.inventory.wear(i, 1);
      this.inventory.changed();
      this.#launch('bolt', Inventory.stack(s.venom ? 'poisonBolt' : 'bolt', 1), origin, this.#sway(direction), 75);
      this.cooldown = 0.3;
      this.#animate('kick', 0.3);
      this.sound?.call('twang', 0, 0.7);
      return;
    }
    const venom = this.inventory.count('poisonBolt') > 0;
    if (!this.inventory.remove(venom ? 'poisonBolt' : 'bolt', 1)) return this.hotbar?.flash('No bolts (make them at an anvil)');
    s.venom = venom;
    this.winding = { i, t: 0, dur: 2.2 };
    this.sound?.call('winch', 0, 0.5);
    this.hotbar?.flash('Winding the crossbow…');
  }

  #wind(dt, held) {
    const w = this.winding;
    if (!w) return;
    if (this.hotbar.index !== w.i || held?.id !== 'crossbow') {
      this.winding = null;
      this.#give('bolt', 1);
      return;
    }
    w.t += dt;
    if (w.t >= w.dur) {
      held.loaded = true;
      this.inventory.changed();
      this.winding = null;
      this.sound?.call('click', 0, 0.5);
      this.hotbar?.flash('Loaded: click to shoot');
    }
  }

  #flyAll(dt) {
    for (const sp of this.flying) {
      sp.life -= dt;
      const step = sp.vel.length() * dt;
      dir.copy(sp.vel).normalize();
      // Into a creature?
      const hit = this.#aimAny(sp.pos, dir, step + 0.3);
      if (hit?.spider && !sp.done) {
        const shot = SHOTS[sp.kind];
        this.#hitSpider(hit, (shot.sharp ?? ITEMS[sp.stack.id]?.sharp ?? 1) * (sp.power ?? 1) * (ITEMS[sp.stack.id]?.venom ? 2 : 1), sp.pos);
        this.#hitMark(false, !hit.animal?.alive);
        sp.done = true;
        sp.life = 0;
        continue;
      }
      if (hit && !sp.done) {
        const shot = SHOTS[sp.kind];
        // (A stiffer bow's arrow strikes harder; venom doubles a hit, and lames.)
        const venom = !!ITEMS[sp.stack.id]?.venom;
        const sharp = (shot.sharp ?? ITEMS[sp.stack.id]?.sharp ?? 1) * (sp.power ?? 1) * (venom ? 2 : 1);
        const outcome = this.wildlife.wound(hit.animal, { head: hit.head, from: this.camera.position, hit, sharp: sharp * (sp.fire ? 1.15 : 1) });
        if (venom && hit.animal.alive && !hit.animal.boss) hit.animal.lame = true;
        // (Alight: it bolts in a panic, the beasts round it too; dry grass under it may catch.)
        if (sp.fire) {
          this.wildlife.startle?.(hit.animal.x, hit.animal.z, 25);
          this.#fireArrowLands(hit.animal.x, hit.animal.y, hit.animal.z, 0.25);
        }
        this.#wounded(hit, sp.pos);
        this.#hitMark(hit.head, outcome === 'dead');
        this.#report(hit.animal, outcome, hit.head);
        if (hit.animal.boss) this.#bossFight(hit.animal);
        sp.done = true;
        // It stays in it where it went in (till the carcass is butchered);
        // a spear may break.
        if (sp.kind === 'spear') sp.stack.dur = (sp.stack.dur ?? 1) - 2;
        const broken = sp.kind === 'spear' ? sp.stack.dur <= 0 : Math.random() < 0.2;
        if (broken) {
          if (sp.kind === 'spear') this.hotbar?.flash('The spear broke'), this.sound?.call('crack', 0, 0.6);
          continue;
        }
        sp.mesh.quaternion.setFromUnitVectors(FORWARD, dir);
        sp.mesh.position.copy(hit.point).addScaledVector(dir, shot.bury - shot.tip);
        sp.mesh.clear(); // (a fire arrow's flame out in the wound)
        if (this.wildlife.stick(hit.animal, hit, sp.mesh, sp.stack)) sp.kept = true;
        else this.items.drop(sp.stack, hit.animal.x + rnd(-0.5, 0.5), hit.animal.y + 1, hit.animal.z + rnd(-0.5, 0.5));
        continue;
      }
      sp.pos.addScaledVector(sp.vel, dt);
      sp.vel.y -= 9.8 * dt;
      // (Whistling past one: it's startled.)
      if (!sp.done && sp.kind !== 'spear') this.wildlife.startle?.(sp.pos.x, sp.pos.z, 4);
      sp.mesh.position.copy(sp.pos);
      sp.mesh.quaternion.setFromUnitVectors(FORWARD, dir);
      // Into the water: a splash (and maybe a fish).
      const w = this.waterAt(sp.pos.x, sp.pos.z);
      if (w && sp.pos.y < w.level && !sp.wet) {
        sp.wet = true;
        sp.vel.multiplyScalar(0.25);
        this.traces?.splash(sp.pos.x, w.level, sp.pos.z, 6, 1.5, 0.6);
        if (sp.fire) (sp.fire = false), sp.mesh.clear(), this.sound?.call('hiss', 0, 0.25); // (doused)
        if (sp.kind === 'spear' && this.#spearFish(sp.pos.clone().addScaledVector(dir, -1), dir, 2.5, 0.6, sp.stack.id === 'harpoon')) sp.vel.multiplyScalar(0.2);
      } else if (w && sp.pos.y < w.level && sp.kind === 'spear' && !sp.done && sp.vel.lengthSq() > 4) {
        // (On through the water, thrown under it: anything in its way.)
        if (this.#spearFish(sp.pos, dir, sp.vel.length() * dt + 0.3, 0.45, sp.stack.id === 'harpoon')) sp.vel.multiplyScalar(0.2);
      }
      // Into the ground: it sticks there.
      const g = this.groundAt(sp.pos.x, sp.pos.z, sp.pos.y + 1);
      if ((Number.isFinite(g) && sp.pos.y < g + 0.1) || sp.life <= 0) {
        if (!sp.done) this.wildlife.startle?.(sp.pos.x, sp.pos.z, 9); // (thudding in close by)
        if (!sp.done && sp.fire) this.#fireArrowLands(sp.pos.x, Number.isFinite(g) ? g : sp.pos.y, sp.pos.z, 0.75);
        sp.done = true;
        sp.stack.dur = (sp.stack.dur ?? 1) - 1;
        const lost = ITEMS[sp.stack.id]?.fire && !sp.wet ? true : sp.kind !== 'spear' ? Math.random() < 0.25 : sp.stack.dur <= 0; // (a fire arrow burns out where it lands)
        // (A harpoon's on its line: you haul it back in, if it's not run out too far.)
        const reel = !lost && sp.stack.id === 'harpoon' && sp.pos.distanceTo(this.camera.position) < 32;
        if (reel) {
          const left = this.inventory.add(sp.stack, this.hotbar?.index);
          if (!left) this.sound?.call('brush', 0, 0.35), this.hotbar?.flash('You haul the harpoon back in on its line');
        }
        if (!lost && !reel) {
          const tilt = q.setFromUnitVectors(FORWARD, dir).clone();
          const y = Number.isFinite(g) ? g : sp.pos.y;
          const short = sp.kind !== 'spear';
          const d = this.items.drop(sp.stack, sp.pos.x - dir.x * (short ? 0.2 : 0.5), y + 0.3, sp.pos.z - dir.z * (short ? 0.2 : 0.5), { tilt });
          d.settled = true;
          d.y = y + (short ? 0.15 : 0.35);
          d.mesh.position.set(d.x, d.y, d.z);
          this.sound?.call('thunk', 0, 0.3);
        } else if (sp.kind === 'spear') this.hotbar?.flash('The spear broke');
      }
    }
    for (const sp of this.flying.filter((x) => x.done && !x.kept)) this.scene.remove(sp.mesh);
    this.flying = this.flying.filter((x) => !x.done);
  }

  // --- Fishing ----------------------------------------------------------------------

  // A click with the rod: cast (into water within 14 m), or reel in (with a
  // fish, if it's biting just then).
  #fish(i, origin, direction) {
    if (this.line?.fight) return; // (playing a fish: the button held reels in, see press/release)
    if (this.line) {
      const biting = this.line.bite > 0;
      this.#animate('cast', 0.4);
      if (!biting) {
        this.#reel();
        return this.hotbar?.flash('Nothing on the line');
      }
      // Hooked! Now to bring it in: hold the button to reel, let go when
      // the line's too tight, or it snaps; too slack too long and it's off.
      const l = this.line, kind = this.#fishKind(l.x, l.z, l.salty);
      const kg = kind.min + (kind.max - kind.min) * Math.pow(Math.random(), 2.2);
      l.fight = { kind, kg, slot: i, tension: 0.35, progress: 0.08, burst: 0, nextBurst: rnd(0.8, 2), slack: 0, pull: kind.pull * (0.7 + 0.6 * (kg - kind.min) / Math.max(0.01, kind.max - kind.min)) };
      l.bite = 0;
      this.reeling = false;
      this.sound?.call('splash', 0, 0.5);
      return this.hotbar?.flash('Hooked! Hold to reel in, ease off when the line’s tight');
    }
    if (this.cooldown > 0) return;
    // Where the float lands: the first water along a gentle arc out in front.
    let at = null;
    const flat = new Vector3(direction.x, 0, direction.z).normalize();
    const reach = 5 + 9 * Math.max(0, Math.min(1, direction.y + 0.6));
    for (let t = 2; t <= reach; t += 0.5) {
      const x = origin.x + flat.x * t, z = origin.z + flat.z * t;
      const w = this.waterAt(x, z);
      if (w && this.groundAt(x, z) < w.level - 0.3) at = { x, z, level: w.level, salty: !!w.lake && this.generator().getOceanness(x, z) > 0.5 };
    }
    this.#animate('cast', 0.6);
    this.cooldown = 0.6;
    if (!at) return this.hotbar?.flash('Cast into deeper water');
    const bobber = new Mesh(this.bobberGeometry ?? (this.bobberGeometry = bobberModel()), this.items.material);
    bobber.position.set(at.x, at.level, at.z);
    this.scene.add(bobber);
    const line = new Line(new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(6), 3)), new LineBasicMaterial({ color: 0xe8e4d8 }));
    line.frustumCulled = false;
    this.scene.add(line);
    // (Sooner where there are fish about.)
    const near = (this.fish?.list ?? []).some((f) => Math.hypot(f.x - at.x, f.z - at.z) < 10);
    this.line = { ...at, bobber, line, wait: rnd(4, 14) * (near ? 0.5 : 1) * (this.generator().getBiomeWeights(at.x, at.z, {}).cascades > 0.5 ? 0.6 : 1) * (1 - 0.06 * this.skillLevel('fishing')), bite: 0 };
    this.sound?.call('whoosh', 0, 0.3);
    this.traces?.splash(at.x, at.level, at.z, 4, 1, 0.4);
  }

  // What bites, where: by the water (a river, a still pond or lake, the
  // sea, the dark water underground) and the country round it.
  #fishKind(x, z, salty) {
    const w = this.waterAt(x, z), g = this.generator(), b = g.getBiomeWeights(x, z, {});
    const pickOf = (list) => list[Math.floor(Math.random() * list.length)];
    if (w?.cave) return FISH_KINDS.blind;
    const warm = (b.jungle ?? 0) + (b.mangrove ?? 0) + (b.wetland ?? 0) + (b.savanna ?? 0) > 0.4;
    const cold = g.getSeasonality(x, z) > 0.6 || (b.cascades ?? 0) > 0.4 || g.getMountainness(x, z) > 0.4;
    if (salty) return FISH_KINDS[pickOf((b.mangrove ?? 0) > 0.3 ? ['snapper', 'redfish', 'mackerel'] : cold ? ['cod', 'mackerel', 'striper'] : ['striper', 'mackerel', 'snapper'])];
    const autumn = (this.lastCtx?.autumn ?? 0) > 0.3;
    if (w && !w.pond && !w.lake) {
      // Running water.
      const list = cold ? ['brookTrout', 'rainbowTrout', 'rainbowTrout', ...(autumn || (b.cascades ?? 0) > 0.4 ? ['salmon', 'steelhead'] : [])] : warm ? ['catfish', 'smallmouth', 'gar'] : ['smallmouth', 'rainbowTrout', 'catfish', 'perch'];
      return FISH_KINDS[pickOf(list)];
    }
    // Still water.
    const list = cold ? ['lakeTrout', 'pike', 'perch', 'brookTrout'] : warm ? ['catfish', 'gar', 'largemouth', 'bluegill'] : ['largemouth', 'bluegill', 'perch', 'carp', 'pike'];
    return FISH_KINDS[pickOf(list)];
  }

  /** The button held down, then let go: reeling in a fish on the line. */
  release() {
    this.reeling = false;
  }

  #reel() {
    if (!this.line) return;
    this.reeling = false;
    this.hud?.meter(null, null);
    this.scene.remove(this.line.bobber);
    this.scene.remove(this.line.line);
    this.line.line.geometry.dispose();
    this.line = null;
  }

  #fishing(dt, held) {
    const l = this.line;
    if (!l) return;
    if (held?.id !== 'fishingRod' || !this.walking || Math.hypot(l.x - this.camera.position.x, l.z - this.camera.position.z) > 25) return this.#reel();
    if (l.fight) return this.#playFish(dt, l);
    // Waiting; then a bite: the float bobs under (click now!), then it's gone.
    if (l.bite > 0) {
      l.bite -= dt;
      if (l.bite <= 0) (l.wait = rnd(5, 15)), this.hotbar?.flash('It got away'), this.sound?.call('splash', 0, 0.3);
    } else {
      l.wait -= dt;
      if (l.wait <= 0) {
        l.bite = 1.3;
        this.sound?.call('splash', 0, 0.4);
        this.traces?.splash(l.x, l.level, l.z, 5, 1.2, 0.5);
        this.hotbar?.flash('A bite! Click!');
      }
    }
    l.bobber.position.y = l.level + (l.bite > 0 ? -0.12 : Math.sin(this.time * 2) * 0.02);
    // The line, from the rod's tip to the float.
    const tip = this.rodTip ? this.rodTip.getWorldPosition(v) : this.camera.position;
    const a = l.line.geometry.attributes.position;
    a.setXYZ(0, tip.x, tip.y, tip.z);
    a.setXYZ(1, l.bobber.position.x, l.bobber.position.y + 0.04, l.bobber.position.z);
    a.needsUpdate = true;
  }

  // Playing a fish: it runs and pulls in bursts (the line goes tight); you
  // reel in between. Too tight, it snaps; slack too long, it throws the hook.
  #playFish(dt, l) {
    const f = l.fight, k = f.kind;
    f.nextBurst -= dt;
    if (f.nextBurst <= 0 && f.burst <= 0) (f.burst = rnd(0.5, 1.4) * (0.8 + 0.4 * f.pull)), (f.nextBurst = rnd(1.2, 3.2) / (0.7 + 0.4 * f.pull));
    const running = f.burst > 0;
    if (running) f.burst -= dt;
    const skill = 1 - 0.05 * this.skillLevel('fishing');
    if (this.reeling) {
      f.tension += dt * (0.42 + (running ? 0.75 * f.pull : 0)) * skill;
      f.progress += dt * (running ? 0.02 : 0.16) / (0.6 + 0.4 * f.pull);
    } else {
      f.tension -= dt * (running ? 0.15 : 0.55);
      f.progress -= dt * (running ? 0.07 * f.pull : 0.015);
    }
    f.tension = Math.max(0, f.tension);
    f.progress = Math.max(0, f.progress);
    f.slack = f.tension < 0.08 ? f.slack + dt : 0;
    // The float dragged about by it, and in towards you as it comes.
    const cam = this.camera.position;
    const base = l.start ??= { x: l.x, z: l.z };
    const k2 = Math.min(0.85, f.progress);
    const jig = running ? Math.sin(this.time * 23) * 0.25 : 0;
    l.bobber.position.x = base.x + (cam.x - base.x) * k2 + jig;
    l.bobber.position.z = base.z + (cam.z - base.z) * k2 + jig * 0.6;
    l.bobber.position.y = l.level - (running ? 0.15 : 0.05);
    if (running && Math.random() < dt * 4) this.traces?.splash(l.bobber.position.x, l.level, l.bobber.position.z, 3, 0.6, 0.3);
    const word = f.tension > 0.82 ? 'line about to snap: ease off!' : f.tension < 0.15 ? 'line slack: reel!' : running ? 'it’s running!' : 'reeling…';
    this.hud?.meter(`${k.name} · ${word}`, f.progress);
    const tip = this.rodTip ? this.rodTip.getWorldPosition(v) : cam;
    const a = l.line.geometry.attributes.position;
    a.setXYZ(0, tip.x, tip.y, tip.z);
    a.setXYZ(1, l.bobber.position.x, l.bobber.position.y + 0.04, l.bobber.position.z);
    a.needsUpdate = true;
    if (f.tension >= 1) {
      this.inventory.wear(f.slot, 3);
      this.#reel();
      this.sound?.call('twig', 0, 0.7);
      return this.hotbar?.flash('The line snapped!');
    }
    if (f.slack > 1.6) {
      this.#reel();
      return this.hotbar?.flash('It threw the hook');
    }
    if (f.progress < 1) return;
    // Landed!
    this.#reel();
    this.inventory.wear(f.slot, 1);
    const near = (this.fish?.list ?? []).find((q) => !q.hidden && !q.leap && Math.hypot(q.x - l.x, q.z - l.z) < 12);
    if (near) this.fish.take(near);
    const kg = Math.round(f.kg * 10) / 10;
    this.#give(k.item ?? 'rawFish', Math.max(1, Math.min(4, Math.round(kg / 1.4))));
    this.skill('fishing', 4 + Math.round(f.pull * 3));
    this.stats.add('fish');
    if (this.record.count('fish') >= 10) this.#achieve('fish10');
    const key = `bestFish:${k.id}`, best = this.record.counts[key] ?? 0;
    const record = kg * 10 > best;
    if (record) this.record.counts[key] = Math.round(kg * 10);
    // (A fish near the biggest of its kind: worth mounting on the trophy rack.)
    const trophy = kg >= k.min + (k.max - k.min) * 0.6 && k.max >= 2;
    if (trophy) this.#give('trophyFish', 1);
    this.sound?.call('splash', 0, 0.6);
    this.hotbar?.flash(`${k.name}, ${kg} kg!${record && best ? ' Your biggest yet!' : ''}${trophy ? ' A trophy: hang it on a trophy rack' : ''}`);
  }

  // --- A horse ----------------------------------------------------------------------

  // Up into the saddle: W to go (walking, trotting; Shift to gallop, as
  // long as its wind holds), steering where you look, Space to jump. It
  // carries what you can't (saddlebags). Not into the caves.
  #ride(a) {
    this.mount = a;
    a.ridden = true;
    a.led = false;
    this.controls.velocityY = 0;
    const r = RIDE[a.kind] ?? RIDE.horse, sp = { walk: r.walk, trot: r.trot, gallop: a.saddled === 'great' ? r.great : r.gallop };
    this.controls.vehicle = (dt, input) => {
      if (!a.alive) return this.#dismount();
      const keys = this.controls.keys;
      const gallop = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && (a.stamina ?? 100) > 4;
      const yaw = this.controls.euler.y;
      a.rideWant = yaw + Math.PI - input.strafe * 0.6;
      a.rideSpeed = input.forward > 0 ? (gallop ? sp.gallop : sp.trot) : input.forward < 0 ? 0 : input.strafe ? sp.walk : 0;
      if (r.tire < 1 && gallop) a.stamina = Math.min(100, a.stamina + dt * 9 * (1 - r.tire)); // (a mule: it keeps going)
      if (keys.has('Space') && !a.hop && (a.stamina ?? 100) > 10) {
        a.hop = { vy: 4.2 };
        a.stamina -= 8;
      }
      const p = this.camera.position;
      // (On its back: the eye a little behind its withers.)
      const back = -0.05 * a.scale;
      // (Bounced in the saddle with its stride: a gentle sway at a walk, the
      // up-and-down jolt of a trot, the long rocking of a gallop.)
      const v = a.speed ?? 0, beat = v < 2 ? 1.6 : v < 6 ? 2.6 : 1.9, amp = v < 0.3 ? 0 : v < 2 ? 0.03 : v < 6 ? 0.09 : 0.13;
      this.ridePhase = (this.ridePhase ?? 0) + dt * beat * Math.PI;
      const target = Math.abs(Math.sin(this.ridePhase)) * amp;
      this.rideBob = (this.rideBob ?? 0) + (target - (this.rideBob ?? 0)) * Math.min(1, dt * 18);
      p.set(a.x - Math.sin(a.heading) * back, a.y + 2.65 * a.scale + this.rideBob, a.z - Math.cos(a.heading) * back);
      this.controls.grounded = true;
      this.controls.moving = a.speed > 0.3;
      if (a.balked && !this.balkSaid) (this.balkSaid = true), this.hotbar?.flash('It won\'t go into the cave');
      if (!a.balked) this.balkSaid = false;
    };
    this.sound?.call(a.kind === 'horse' ? 'neigh' : 'bray', 0, 0.4);
    this.hotbar?.flash('Riding: W to go, Shift to gallop, Space to jump, Q to get down');
  }

  // Down from the saddle, beside it.
  #dismount(say = false) {
    const a = this.mount;
    if (!a) return;
    this.mount = null;
    a.ridden = false;
    a.rideSpeed = 0;
    a.home = { x: a.x, z: a.z };
    this.controls.vehicle = null;
    const p = this.camera.position;
    const side = a.heading + Math.PI / 2;
    const x = a.x + Math.sin(side) * 1.4, z = a.z + Math.cos(side) * 1.4;
    p.set(x, this.groundAt(x, z) + this.controls.eyeHeight + 0.1, z);
    this.dirty = true;
    this.sound?.call('thump', 0, 0.35);
    if (say) this.hotbar?.flash(a.alive ? 'Down from the saddle' : `Your ${NAMES[a.kind]} is dead`);
  }

  // --- A raft -----------------------------------------------------------------------

  /**
   * Into an old mine cart: it runs along the mine's rails, pushed on (W)
   * or braked and pushed back (S), rolling on by itself down the inclines
   * and slowing on the level. Where a drift branches off, it takes the
   * branch you're looking down; at the end of the line it stops with a bump.
   */
  #rideCart({ mine, cart }) {
    const segs = mine.segments, props = this.mineCarts;
    // (Which stretch of rail it's on, and how far along.)
    let seg = 0, u = 0, best = Infinity;
    segs.forEach((q, k) => {
      const ex = q.bx - q.ax, ez = q.bz - q.az, len = Math.hypot(ex, ez);
      const t = Math.max(0, Math.min(len, ((cart.x - q.ax) * ex + (cart.z - q.az) * ez) / len));
      const d = Math.hypot(q.ax + (ex * t) / len - cart.x, q.az + (ez * t) / len - cart.z);
      if (d < best) (best = d), (seg = k), (u = t);
    });
    const length = (q) => Math.hypot(q.bx - q.ax, q.bz - q.az);
    const point = (q, t) => {
      const len = length(q), f = Math.max(0, Math.min(1, t / len));
      return { x: q.ax + (q.bx - q.ax) * f, y: q.ay + (q.by - q.ay) * f, z: q.az + (q.bz - q.az) * f };
    };
    // (Facing the way you look along it.)
    const look = this.controls.euler.y, lx = -Math.sin(look), lz = -Math.cos(look);
    const q0 = segs[seg];
    let dir = (q0.bx - q0.ax) * lx + (q0.bz - q0.az) * lz >= 0 ? 1 : -1;
    let speed = 0, clack = 0;
    const ride = { cart, mine, x: cart.x, z: cart.z, type: 'mineCart' };
    this.riding = ride;
    this.controls.velocityY = 0;
    this.sound?.call('creak', 0, 0.45);
    // Where the rails go on from the point `p` (the end of one stretch, or a drift's start along it): [{ seg, u, dir }].
    const onFrom = (p, not) => {
      const out = [];
      segs.forEach((q, k) => {
        if (k === not) return;
        if (Math.hypot(q.ax - p.x, q.az - p.z) < 1.6) out.push({ seg: k, u: 0, dir: 1 });
        else if (Math.hypot(q.bx - p.x, q.bz - p.z) < 1.6) out.push({ seg: k, u: length(q), dir: -1 });
      });
      return out;
    };
    const heading = (q, d) => ({ x: (q.bx - q.ax) * d, z: (q.bz - q.az) * d });
    this.controls.vehicle = (dt, input) => {
      const look = this.controls.euler.y, lx = -Math.sin(look), lz = -Math.cos(look);
      let q = segs[seg], len = length(q);
      // (Down an incline it rolls by itself; on the level it slows; S brakes, and from a stop pushes it back the other way.)
      const fall = ((q.ay - q.by) / len) * dir; // (> 0: going down)
      if (speed < 0.05 && input.forward < 0) (dir = -dir), (speed = 0.6);
      speed += (fall * 9.8 * 0.6 + Math.max(0, input.forward) * 2.2) * dt;
      speed -= Math.min(speed, (0.35 + (input.forward < 0 ? 4 : 0)) * dt);
      speed = Math.max(0, Math.min(11, speed));
      const before = u;
      u += speed * dt * dir;
      // (Passing where a drift branches off: into it, if that's the way you look.)
      for (const [k, b] of segs.entries()) {
        if (k === seg || speed < 0.2) continue;
        const ex = q.bx - q.ax, ez = q.bz - q.az;
        const t = ((b.ax - q.ax) * ex + (b.az - q.az) * ez) / len, off = Math.abs((b.ax - q.ax) * ez - (b.az - q.az) * ex) / len;
        if (off > 1.6 || t < Math.min(before, u) || t > Math.max(before, u) || t < 2 || t > len - 2) continue;
        const bh = heading(b, 1);
        if ((bh.x * lx + bh.z * lz) / Math.hypot(bh.x, bh.z) > 0.75) {
          (seg = k), (u = Math.abs(u - t)), (dir = 1);
          this.sound?.call('creak', 0, 0.4);
          break;
        }
      }
      q = segs[seg];
      len = length(q);
      if (u > len || u < 0) {
        // (Off the end of this stretch: on along the next, the one most the way you look; else a bump to a stop.)
        const end = point(q, u > len ? len : 0), over = u > len ? u - len : -u;
        let pick = null, score = -0.3;
        for (const w of onFrom(end, seg)) {
          const h = heading(segs[w.seg], w.dir), v = (h.x * lx + h.z * lz) / Math.hypot(h.x, h.z);
          if (v > score) (score = v), (pick = w);
        }
        if (pick) (seg = pick.seg), (dir = pick.dir), (u = pick.u + over * pick.dir);
        else {
          u = u > len ? len : 0;
          if (speed > 1.5) this.sound?.call('crash', 0, Math.min(0.5, 0.06 * speed)), this.hotbar?.flash('The end of the line');
          speed = 0;
        }
      }
      const r = segs[seg], at = point(r, u), h = heading(r, dir);
      props.moveCart(mine, at.x, at.y, at.z, Math.atan2(h.x, h.z), Math.atan2(r.ay - r.by, length(r)) * dir);
      (ride.x = at.x), (ride.z = at.z);
      this.camera.position.set(at.x, at.y + 0.55 + this.controls.eyeHeight * 0.75, at.z);
      this.controls.grounded = true;
      this.controls.moving = speed > 0.2;
      // (The wheels clacking over the rail joints, quicker the faster it goes.)
      if (speed > 0.5 && (clack -= dt * speed) <= 0) (clack = 3), this.sound?.call('click', 0, Math.min(0.35, 0.05 + 0.03 * speed));
    };
    this.hotbar?.flash('In the mine cart: W to push on, S to brake; it rolls down the inclines. Look down a branch to take it. Q to get out');
  }

  #board(s) {
    this.riding = s;
    this.sound?.call('splash', 0, 0.35);
    const p = this.camera.position;
    // (A raft: poled along, slow, steady. A canoe: sat low in it, quick
    // under the paddle, gliding on between strokes, turning as you steer.)
    const canoe = s.type === 'canoe', sail = s.type === 'sailboat';
    const top = canoe ? 4.8 : 3, grip = sail ? 0.22 : canoe ? 0.55 : 0.8, turn = sail ? 0.5 : canoe ? 1.1 : 1.5, seat = sail ? 1.0 : canoe ? 0.22 : 0.45, sink = sail ? 0.05 : canoe ? -0.05 : 0.12; // (a canoe rides high: its floor well above the water)
    const eye = canoe ? this.controls.eyeHeight * 0.55 : this.controls.eyeHeight;
    p.set(s.x, s.y + seat + eye, s.z);
    this.controls.velocityY = 0;
    let stroke = 0;
    // Paddling: forward and back, turning as you look; never onto land. A
    // river's current carries you along with it.
    this.controls.vehicle = (dt, input) => {
      const w = this.waterAt(s.x, s.z) ?? { level: s.y + sink };
      const yaw = this.controls.euler.y;
      // (Under sail: as fast as the wind and the way it blows across her
      // allow: best with it on the beam or the quarter, a crawl head to
      // wind; the sail let fly (S), she drifts to a stop. W hauls it in.)
      let want = input.forward * top;
      if (sail) {
        const wv = this.wind?.() ?? { x: 0, z: 0 }, ws = Math.hypot(wv.x, wv.z);
        s.heading ??= s.rot + Math.PI;
        const bowX = -Math.sin(s.heading), bowZ = -Math.cos(s.heading), from = ws > 0.1 ? (bowX * wv.x + bowZ * wv.z) / ws : 0; // (1: wind dead behind; -1: dead ahead)
        const point = from < -0.75 ? 0.08 : 0.55 + 0.45 * Math.sin(Math.acos(Math.max(-1, Math.min(1, from))) * 0.9 + 0.35);
        s.sheet = Math.max(0, Math.min(1, (s.sheet ?? 0) + (input.forward > 0 ? 0.6 : input.forward < 0 ? -0.8 : 0) * dt));
        want = s.sheet * point * Math.min(9, 1.2 + ws * 0.75);
      }
      s.speed = (s.speed ?? 0) + (want - (s.speed ?? 0)) * Math.min(1, dt * (input.forward || sail ? grip : grip * 0.35));
      const drift = (w.speed ?? 0) * (canoe ? 0.85 : 0.7);
      // (Its heading is the way it goes, bow first: the model's bow is the way it was set down facing.)
      s.heading ??= s.rot + Math.PI;
      const nx = s.x - Math.sin(s.heading) * s.speed * dt + (w.fx ?? 0) * drift * dt, nz = s.z - Math.cos(s.heading) * s.speed * dt + (w.fz ?? 0) * drift * dt;
      const next = this.waterAt(nx, nz);
      if (next && (next.cave ? this.groundAt(nx, nz, next.level + 0.5) : this.groundAt(nx, nz)) < next.level - (sail ? 0.9 : canoe ? 0.12 : 0.2)) {
        // (It comes round to where you look as you paddle; adrift, it hardly turns.)
        const pull = Math.min(1, dt * turn * (canoe || sail ? Math.min(1, 0.25 + Math.abs(s.speed) / 2) : 1));
        s.heading += Math.atan2(Math.sin(yaw - s.heading), Math.cos(yaw - s.heading)) * pull;
        this.structures.move(s, nx, next.level - sink, nz, s.heading + Math.PI);
      } else s.speed = 0;
      // Riding the waves: lifted and dropped with them, pitching and rolling
      // on their slopes (on a lake or the sea; a river's water runs smooth).
      const wave = w.lake && this.waveAt ? this.waveAt(s.x, s.z) : { y: Math.sin(this.time * 1.6) * 0.03, nx: 0, nz: 0 };
      const fx = Math.sin(s.rot), fz = Math.cos(s.rot);
      s.mesh.position.y = s.y + wave.y;
      s.mesh.rotation.order = 'YXZ';
      s.mesh.rotation.x = Math.atan(fx * wave.nx + fz * wave.nz) * 0.8;
      s.mesh.rotation.z = -Math.atan(fz * wave.nx - fx * wave.nz) * 0.8;
      // (The dip of the paddle, stroke by stroke.)
      if (!sail && input.forward && (stroke -= dt) <= 0) (stroke = canoe ? 0.85 : 1.3), this.sound?.call('paddle', (Math.random() - 0.5) * 0.6, canoe ? 0.35 : 0.3);
      if (sail && Math.abs(s.speed) > 1 && (stroke -= dt) <= 0) (stroke = 2.2 + Math.random()), this.sound?.call('splash', (Math.random() - 0.5) * 0.6, Math.min(0.3, 0.06 * s.speed)); // (the bow wave)
      p.set(s.x, w.level - sink + seat + eye + wave.y, s.z);
      this.controls.grounded = true;
      this.controls.moving = Math.abs(s.speed) > 0.2;
    };
    this.hotbar?.flash(sail ? 'Aboard: W hauls in the sail, S lets it fly; look where to steer. Fastest with the wind across or behind you. Q to go ashore' : canoe ? 'In the canoe: W to paddle (it glides on), look where to go, S to back-paddle, Q to get out' : 'On the raft: W to paddle, Q to get off');
  }

  // Off the raft: onto land close by, if there's any, else into the water.
  #getOff(say = false) {
    const s = this.riding;
    if (!s) return;
    if (s.cart) {
      // (Out of the cart: down beside it, on the gallery floor.)
      this.riding = null;
      this.controls.vehicle = null;
      const c = s.cart, side = c.yaw + Math.PI / 2;
      this.camera.position.set(c.x + Math.sin(side) * 1.4, c.y + this.controls.eyeHeight + 0.15, c.z + Math.cos(side) * 1.4);
      this.controls.velocityY = 0;
      this.sound?.call('creak', 0, 0.3);
      if (say) this.hotbar?.flash('Out of the cart');
      return;
    }
    this.riding = null;
    this.controls.vehicle = null;
    this.dirty = true;
    const p = this.camera.position;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      for (const d of [2, 3, 4]) {
        const x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
        const w = this.waterAt(x, z), g = this.groundAt(x, z);
        if (!w || g > w.level - 0.1) {
          p.set(x, g + this.controls.eyeHeight + 0.1, z);
          this.sound?.call('splash', 0, 0.3);
          if (say) this.hotbar?.flash('Ashore');
          return;
        }
      }
    }
    if (say) this.hotbar?.flash('Into the water');
  }

  // --- Sleep ------------------------------------------------------------------------

  #sleep(bed) {
    if (this.wildlife.animals.some((a) => a.hunting)) return this.hotbar?.flash("You can't sleep with danger this close");
    if (this.night < 0.5) return this.hotbar?.flash('You can only sleep at night');
    this.spawn = { x: bed.x, y: bed.y + 0.5 + this.controls.standingEye, z: bed.z };
    this.sleeping = { t: 0, bed, phase: 'down', morning: false };
    this.sound?.call('rustle', 0, 0.4);
    this.#menu(true);
    this.dirty = true;
    this.onBed?.(true); // (online: the others told you're in bed: see Social)
  }

  /** Out of bed before the night's over (online, waiting on the others: Esc or Space). */
  getUp() {
    const s = this.sleeping;
    if (!s || s.phase !== 'wait') return false;
    this.sleeping = null;
    this.hud.sleepAmount = 0;
    this.hud.sleepNote(null);
    this.#menu(false);
    this.onBed?.(false);
    return true;
  }

  /**
   * The night in bed: the view darkening (not to black: the night sky still
   * shows), then, once everyone's in bed (alone, at once), the night going by
   * in a few seconds, the stars wheeling over and the sun coming up; then
   * awake, the morning's card, and up. See sleepLapse (main) and Social.
   */
  #sleepStep(dt) {
    const s = this.sleeping;
    s.t += dt;
    const DIM = 0.62;
    if (s.phase === 'down') {
      this.hud.sleepAmount = DIM * Math.min(1, s.t / 1.2);
      if (s.t >= 1.2) (s.phase = 'wait'), (s.t = 0);
      return;
    }
    if (s.phase === 'wait') {
      this.hud.sleepAmount = DIM;
      const ready = this.sleepReady?.() ?? { all: true };
      if (!ready.all) {
        this.hud.sleepNote(`Waiting for everyone to sleep: ${ready.inBed} of ${ready.of} in bed · Esc to get up`);
        return;
      }
      this.hud.sleepNote(null);
      s.phase = 'lapse';
      s.t = 0;
      this.sleepLapse?.start();
      return;
    }
    if (s.phase === 'lapse') {
      // (The night going by: a little lighter, to watch it.)
      this.hud.sleepAmount = DIM - 0.18 * Math.min(1, s.t / 1.5);
      const done = this.sleepLapse ? this.sleepLapse.step(dt) : true;
      if (!done) return;
      s.phase = 'up';
      s.t = 0;
      this.#wake(s);
      return;
    }
    // Up: the dark lifting.
    const from = DIM - 0.18;
    this.hud.sleepAmount = Math.max(0, from * (1 - s.t / 1.4));
    if (s.t > 1.4) {
      this.sleeping = null;
      this.hud.sleepAmount = 0;
      this.#menu(false);
      this.onBed?.(false);
    }
  }

  // Awake, the night over: rested (as well as the bed allows), and the morning's card.
  #wake(s) {
    this.survival.sleep();
    // (A great bed: you wake whole. A bedroll on the hard ground: stiff, not quite rested.)
    if (s.bed.type === 'fancyBed') (this.survival.health = Math.min(100, this.survival.health + 40)), this.hotbar?.flash('You wake in the great bed, rested and whole');
    else if (s.bed.type === 'bedroll') this.hotbar?.flash('You wake stiff from the hard ground');
    else if (s.bed.type === 'strawBed') this.hotbar?.flash('You wake on the straw, rested, if a little itchy');
    else this.hotbar?.flash('You wake, rested');
    // (Out in the rain all night, no roof over you: soaked, chilled, hardly rested.)
    if ((this.rainOnYou ?? 0) > 0.2) {
      const sv = this.survival;
      sv.wet = 1;
      sv.warmth = Math.max(5, sv.warmth - 35);
      sv.health = Math.max(5, sv.health - 6);
      this.hotbar?.flash('A night out in the rain, no roof over you: soaked and chilled to the bone');
    }
    this.stats.add('nights', 1);
    const label = this.dayLabel?.();
    if (label) {
      const open = (this.guide?.ambitions ?? []).filter((a) => !a.done).map((a) => ambition(a.id)?.text).filter(Boolean);
      const raidsNow = pressure.raids > 0 && !this.raidsTold;
      if (raidsNow) this.raidsTold = true;
      const note = raidsNow ? 'You have been here long enough to be noticed: keep your stores shut tight at night'
        : this.guide?.step < STEPS.length ? `Today: ${STEPS[this.guide.step].text}`
        : open.length ? `Ambition: ${open[Math.floor(this.age) % open.length]}` : '';
      this.hud.morningCard(label.big, label.small, note);
    }
  }

  // --- Snares, and fires left burning ---------------------------------------------------

  #snares(dt) {
    this.snareWait -= dt;
    if (this.snareWait > 0) return;
    this.snareWait = 1;
    const cam = this.camera.position;
    for (const s of this.structures.list) {
      if (s.type !== 'snare' || s.caught) continue;
      // A rabbit running into it; or, left a while out of your way, one that did.
      const rabbit = this.wildlife.animals.find((a) => a.kind === 'rabbit' && a.alive && Math.hypot(a.x - s.x, a.z - s.z) < 1.3);
      const away = Math.hypot(s.x - cam.x, s.z - cam.z) > 30;
      if (rabbit || (away && Math.random() < 1 / 240)) {
        if (rabbit) rabbit.gone = true;
        s.caught = true;
        s.catchMesh.visible = true;
        this.dirty = true;
      }
    }
    // Fish traps: now and then a fish swims in (not when the water's iced over).
    for (const s of this.structures.list) {
      if (s.type !== 'fishTrap' || (s.caught || 0) >= 3 || (this.winter ?? 0) > 0.7) continue;
      if (Math.random() < 1 / 300) {
        s.caught = (s.caught || 0) + 1;
        s.catchMesh.visible = true;
        this.dirty = true;
      }
    }
    // A campfire left burning with nobody by it, in the dry: the grass may catch.
    for (const s of this.structures.list) {
      if (s.type !== 'campfire' || !s.lit) continue;
      const d = Math.hypot(s.x - cam.x, s.z - cam.z);
      s.alone = d > 30 ? (s.alone ?? 0) + 1 : 0;
      if (s.alone > 60 && this.dry > 0.5 && Math.random() < 1 / 90) {
        const a = rnd(0, 6.28);
        this.ignite?.(s.x + Math.cos(a) * 2, s.y, s.z + Math.sin(a) * 2);
        s.alone = 0;
      }
    }
  }

  // --- Each frame --------------------------------------------------------------------------

  /**
   * @param ctx { time, wind, light (Color), night, rain, snowing, day,
   *              winter, spring, autumn, summer, planPoint(origin, dir,
   *              reach) (where the ground is under the crosshair) }
   * Returns the extra lights (fires, a torch in your hand) for the torches' pool.
   */
  update(dt, ctx) {
    this.lastCtx = ctx; // (the weather, for striking a fire: see use)
    this.time += dt;
    this.#tally(dt, ctx);
    this.night = ctx.night;
    this.winter = ctx.winter;
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const p of this.pending) p.time -= dt;
    for (const p of this.pending.filter((p) => p.time <= 0)) p.fn();
    this.pending = this.pending.filter((p) => p.time > 0);
    const cam = this.camera.position;
    globalThis.__prof?.mark('  g: start');
    // (Down in the caves: the cave's floor, not the land far overhead.)
    const ground = (x, z) => (ctx.cave ? this.groundAt(x, z, cam.y) : this.groundAt(x, z));
    // (The trees and bushes picked clean lately, nearest first: drawn without their fruit.)
    if (this.pickedAt?.size && (this.pickWait = (this.pickWait ?? 0) - dt) <= 0) {
      this.pickWait = 0.5;
      const near = [];
      for (const [key, p] of this.pickedAt) {
        if (this.time - (this.harvested.get(key) ?? -1e9) >= 900) this.pickedAt.delete(key);
        else near.push(p);
      }
      near.sort((a, b) => Math.hypot(a.x - cam.x, a.z - cam.z) - Math.hypot(b.x - cam.x, b.z - cam.z));
      seasonUniforms.uPicked.value.forEach((v, k) => v.set(near[k]?.x ?? 1e9, near[k]?.z ?? 1e9));
    }
    this.items.update(dt, (x, z, y) => this.groundAt(x, z, y));
    // (The ruins you've been to: and the map's mark, once you're there.)
    // The land round you, filled in on your map.
    if (this.mode === 'survival') {
      const size = this.config.chunkSize ?? 128, cx = Math.floor(cam.x / size), cz = Math.floor(cam.z / size);
      if (cx !== this.exploredAt?.[0] || cz !== this.exploredAt?.[1]) {
        this.exploredAt = [cx, cz];
        for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
          const key = `${cx + dx},${cz + dz}`;
          if (!this.explored.has(key)) (this.explored.add(key), (this.dirty = true), (this.exploredVersion = (this.exploredVersion ?? 0) + 1));
        }
      }
    }
    // Up on a big mountain, looking out: the country you can see from there,
    // the way you're looking, goes onto your map (what a ridge hides stays
    // hidden: each line of sight stops showing land once higher ground's
    // come between).
    if (this.mode === 'survival' && this.walking && (this.lookoutWait = (this.lookoutWait ?? 0) - dt) <= 0) {
      this.lookoutWait = 0.6;
      const size = this.config.chunkSize ?? 128, sea = this.config.seaLevel ?? 0;
      const high = cam.y - sea;
      if (high > 85 && !this.sheltered) {
        const fwd = this.camera.getWorldDirection(this._look ??= this.camera.position.clone());
        const yaw = Math.atan2(fwd.x, fwd.z), range = Math.min(2600, 500 + (high - 85) * 14);
        let found = 0;
        for (let k = 0; k < 4; k++) {
          const ang = yaw + (Math.random() - 0.5) * 1.1, sx = Math.sin(ang), sz = Math.cos(ang);
          let horizon = -Infinity;
          for (let d = size * 1.5; d < range; d += size * 0.75) {
            const x = cam.x + sx * d, z = cam.z + sz * d;
            // (The land as it's drawn out there: none drawn yet, none seen.)
            const hy = this.landHeightAt?.(x, z);
            if (!Number.isFinite(hy)) break;
            const slope = (Math.max(sea, hy) - cam.y) / d;
            if (slope < horizon - 0.004) continue; // (behind higher ground)
            horizon = Math.max(horizon, slope);
            const key = `${Math.floor(x / size)},${Math.floor(z / size)}`;
            if (!this.explored.has(key)) this.explored.add(key), found++;
          }
        }
        if (found) {
          this.dirty = true;
          this.exploredVersion = (this.exploredVersion ?? 0) + 1;
          if (this.time > (this.lookoutSaid ?? 0)) this.hotbar?.flash('From up here you can see a long way: what you look out over goes onto your map (B)');
          this.lookoutSaid = this.time + 120;
        }
      }
    }
    // Your journal, kept as you go: where you are (every few seconds), and
    // the creatures you've had a good look at (near, and in front of you).
    this.journalWait = (this.journalWait ?? 0) - dt;
    if (this.journalWait <= 0 && this.generator) {
      this.journalWait = 2.5;
      const day = Math.floor(this.worldDays ?? 0) + 1, g = this.generator();
      const place = g?.describe?.(cam.x, cam.z, true);
      if (place && !this.journal.places.has(place)) {
        this.journal.places.set(place, day);
        this.dirty = true;
        if (this.journal.places.size > 1 && this.mode === 'survival') this.hud.toast(`New in your journal: ${place} (Y)`);
      }
      const look = new Vector3();
      this.camera.getWorldDirection(look);
      for (const a of this.wildlife?.animals ?? []) {
        if (this.journal.animals.has(a.kind) || !NAMES[a.kind]) continue;
        const dx = a.x - cam.x, dz = a.z - cam.z, d = Math.hypot(dx, dz);
        if (d > 40 || (dx * look.x + dz * look.z) / (d || 1) < 0.5) continue;
        this.journal.animals.set(a.kind, day);
        this.dirty = true;
        if (this.mode === 'survival') this.hud.toast(`New in your journal: the ${NAMES[a.kind]} (Y)`);
      }
    }
    this.ruinWait = (this.ruinWait ?? 0) - dt;
    if (this.ruinWait <= 0 && this.ruinsNear) {
      this.ruinWait = 2;
      for (const r of this.ruinsNear(cam.x, cam.z, 30)) {
        if (!this.ruinsSeen.has(r.key)) (this.ruinsSeen.add(r.key), (this.dirty = true));
        if (this.waypoint?.key === r.key) (this.waypoint = null), this.hotbar?.flash('The ruins the map showed');
      }
    }
    // (The burnt woods growing back.)
    this.regrowWait = (this.regrowWait ?? 0) - dt;
    if (this.regrowWait <= 0 && this.worldDay) {
      this.regrowWait = 5;
      if (this.felling.regrow(this.worldDay())) this.dirty = true;
    }
    this.felling.update(dt, ground, (x, y, z, size) => {
      const d = Math.hypot(x - cam.x, z - cam.z);
      this.sound?.call('treefall', 0, Math.min(1, 0.4 + size / 20) / (1 + d / 30));
      this.onFright?.(x, y, z, Math.min(1.5, 0.5 + size / 14)); // (the birds in the trees round it up and away: see BirdBurst)
    });
    this.#flyAll(dt);
    this.#charges(dt);
    globalThis.__prof?.mark('  g: flyAll');
    this.#flyGhosts(dt);
    globalThis.__prof?.mark('  g: flyGhosts');
    const lights = this.structures.update(dt, ctx);
    const walking = this.walking;
    const i = this.hotbar.index;
    const held = this.inventory.slots[i];
    if (this.sleeping) this.#sleepStep(dt);
    this.#coops(dt);
    globalThis.__prof?.mark('  g: coops');
    this.#beeBoxes(dt);
    globalThis.__prof?.mark('  g: beeBoxes');
    this.#hintStep();
    globalThis.__prof?.mark('  g: hintStep');
    this.treeFinds.update(dt, this.camera, this.config.chunkSize, this.worldDays ?? 0, seasonUniforms.uSeasonTime.value, this.sound, (x, z) => this.panAt?.(x, z) ?? 0);
    this.#fishing(dt, held);
    globalThis.__prof?.mark('  g: fishing');
    this.#wind(dt, held);
    globalThis.__prof?.mark('  g: wind');
    this.#snares(dt);
    globalThis.__prof?.mark('  g: snares');
    if (this.drawing && !BOWS.has(held?.id)) this.drawing = null;

    // Warm by a fire? How hot and thirsty the country is, and how cold its winters.
    const heat = this.lastHeat;
    heat.wait -= dt;
    if (heat.wait <= 0) {
      heat.wait = 0.5;
      const g = this.generator();
      const w = g.getBiomeWeights(cam.x, cam.z, {});
      const erg = g.getFeatures(cam.x, cam.z).erg ?? 0;
      heat.heat = w.savanna * 1 + w.desert * 2.5 + erg * 0.5 + w.volcanic * 0.4;
      heat.seasonality = g.getSeasonality(cam.x, cam.z);
      this.dry = (w.savanna + 0.6 * w.temperate + w.desert * 0.3) * (1 - ctx.rain) * (1 - ctx.winter) * (0.4 + 0.6 * ctx.summer);
    }
    // Under a roof, with walls round you: out of the rain, out of the wind,
    // and a fire in there warms the whole of it.
    const shelter = this.structures.shelterAt(cam.x, cam.y - this.controls.eyeHeight, cam.z);
    this.indoors = shelter; // (for the sounds: the rain on the roof, the wind outside; see Sound.update)
    // In a cave: out of the rain and the wind altogether (see Survival.coldness for its warmth).
    const cave = ctx.cave ?? null;
    if (cave !== null) (shelter.roof = 1), (shelter.walls = 1);
    const sheltered = shelter.roof * (0.35 + 0.65 * shelter.walls);
    this.sheltered = sheltered;
    // Indoors (a roof over you, walls round you): only what light gets in
    // through the windows and open doors (and a little through the chinks),
    // the room the darker the fewer there are. (See main: the daylight dimmed.)
    let gloom = 0;
    if (shelter.roof && shelter.walls > 0.6 && cave === null) {
      let panes = 0;
      for (const st of this.structures.list) {
        if (Math.abs(st.x - cam.x) > 7 || Math.abs(st.z - cam.z) > 7 || Math.abs(st.y - (cam.y - this.controls.eyeHeight)) > 3) continue;
        if (/Window$/.test(st.type)) panes += 1;
        else if (/Door$|^gate$/.test(st.type) && st.open) panes += 1.6;
      }
      gloom = (shelter.walls - 0.6) / 0.4 * Math.max(0, 0.82 - 0.24 * panes);
    }
    this.indoorGloom = gloom;
    this.rainOnYou = cave !== null ? 0 : (ctx.rain ?? 0) * (1 - shelter.roof); // (for a night slept out in it)
    const fire = Math.max(this.structures.warmthAt(cam.x, cam.y - this.controls.eyeHeight, cam.z), sheltered > 0.6 ? this.structures.warmthAt(cam.x, cam.y - this.controls.eyeHeight, cam.z, 4) : 0);
    // Out in the open desert sun at midday (no shade, no water on you): heatstroke, if you let yourself dry out.
    const exposed = walking && !this.controls.swimming && shelter.roof < 0.5 && heat.heat > 1.4 && ctx.day > 0.6 && ctx.rain < 0.2 ? (ctx.sun ?? 1) * (ITEMS[this.inventory.head?.id]?.shade ? 0.35 : 1) : 0;
    const jumped = this.controls.takeJumps();
    // What you carry weighs you down.
    const load = this.inventory.slots.reduce((n, s) => n + weightOf(s), 0) + ['back', 'head', 'hands', 'feet'].reduce((n, k) => n + weightOf(this.inventory[k]), 0);
    const heavy = this.mode === 'survival' ? Math.max(0, (load - LOAD - (this.mount ? 40 : 0)) / LOAD) : 0; // (a horse's saddlebags carry 40 kg more; testing and creative: no weight)
    this.controls.burden = Math.max(0.45, 1 - heavy * 0.5) * (1 - 0.4 * (this.survival.hypo ?? 0)); // (and stumbling with the cold: see Survival's hypothermia)
    // (Climbing picks in your pack: you can scramble up rock far too steep to
    // walk, an ice-axe in each hand; it's hard going, and wears them.)
    const picks = this.inventory.slots.findIndex((st) => st?.id === 'climbingPicks');
    this.controls.maxClimb = picks >= 0 ? 2.6 : 1.1;
    // (A glider in your pack: hold Space as you fall and you glide; it wears a little each flight.)
    const glider = this.inventory.slots.findIndex((st) => st?.id === 'glider');
    this.controls.canGlide = glider >= 0;
    // (Skis in your hand: on deep snow, once the winter's second snowfall has come, you slide: see PlayerControls.)
    const skiHeld = this.inventory.slots[this.hotbar?.index ?? 0]?.id === 'skis';
    const snowDeep = skiHeld && seasonUniforms.uSnowfalls.value >= 2 && (this.snowDepthAt?.(cam.x, cam.z) ?? 0) > 0.08;
    if (skiHeld && !snowDeep && !this.skiTold) this.hotbar?.flash(seasonUniforms.uSnowfalls.value >= 2 ? 'No deep snow here to ski on' : 'Skis need deep snow: not till the winter\'s second snowfall has lain');
    else if (snowDeep && !this.controls.skiOn) this.hotbar?.flash('Skis on: downhill you slide. W to push, S to brake, look to turn, Space to hop');
    this.skiTold = skiHeld;
    this.controls.skiOn = snowDeep && this.walking && !this.riding;
    if (this.controls.skiing && (this.controls.skiSpeed ?? 0) > 2) {
      if ((this.skiSwish = (this.skiSwish ?? 0) - dt) <= 0) (this.skiSwish = Math.max(0.12, 0.6 - this.controls.skiSpeed * 0.02)), this.sound?.call('brush', 0, Math.min(0.5, 0.1 + this.controls.skiSpeed * 0.02));
      if ((this.skiWear = (this.skiWear ?? 0) + dt) > 10) (this.skiWear = 0), this.inventory.wear(this.hotbar.index, 1);
    }
    this.controls.onSkiCrash = (v) => (this.hurt(Math.min(40, (v - 9) * 2.2), 'a fall on your skis'), this.hotbar?.flash('You crash: too fast into that'));
    if (this.controls.gliding && glider >= 0 && (this.glideWear = (this.glideWear ?? 0) + dt) > 6) (this.glideWear = 0), this.inventory.wear(glider, 1);
    if (picks >= 0 && walking && this.controls.moving && this.controls.climbingSteep) {
      if ((this.pickWear = (this.pickWear ?? 0) + dt) > 4) (this.pickWear = 0), this.inventory.wear(picks, 1);
    }
    // (Out of breath: no running till you've got some of it back.)
    this.controls.noSprint = heavy > 0.5;
    // The day of this life, the season, the longest yet (survival only).
    // A great beast you're fighting: its name and health, till it's dead (a
    // moment more) or you've been out of the fight ten seconds.
    const bf = this.bossFight;
    if (bf && bf.a.alive && !bf.a.gone && Math.hypot(bf.a.x - cam.x, bf.a.z - cam.z) < 40) bf.until = Math.max(bf.until, bf.a.hunting || bf.a.charging > 0 ? this.time + 10 : bf.until);
    if (bf && (!bf.a.alive || bf.a.gone)) bf.until = Math.min(bf.until, (bf.dead ??= this.time) + 3);
    if (bf && this.time < bf.until) {
      const left = bf.a.spider ? Math.max(0, bf.a.health / bf.a.maxHealth) : Wildlife.bossHealth(bf.a);
      this.hud.boss(bf.a.boss.name, left, !!bf.a.enraged);
      // (The fight's own pulse: a drum, quicker as the beast weakens, quicker still in its rage.)
      if (bf.a.alive && this.time >= (bf.drum ?? 0)) {
        const gap = (bf.a.enraged ? 0.36 : 0.62) * (0.75 + 0.25 * left);
        bf.beat = ((bf.beat ?? 0) + 1) % 4;
        bf.drum = this.time + gap;
        this.sound?.call('bossDrum', 0, bf.beat === 0 ? 0.9 : bf.beat === 2 ? 0.6 : 0.35);
      }
    }
    else (this.bossFight = null), this.hud.boss(null);
    // Settling a wild horse (how calm it is), or riding one (its wind).
    const calming = this.wildlife.calming;
    if (this.mount) this.hud.meter(`Your ${NAMES[this.mount.kind]}'s wind`, (this.mount.stamina ?? 100) / 100);
    else if (calming && !calming.a.tame && calming.calm > 0.02) this.hud.meter(`The ${NAMES[calming.a.kind]} is settling`, calming.calm);
    else if (this.breaking && this.time < this.breaking.until) this.hud.meter(this.breaking.label, this.breaking.frac);
    else if ((this.survival.breath ?? 100) < 99.5 && this.mode === 'survival') this.hud.meter('Breath', this.survival.breath / 100);
    else if (this.controls.crouch && this.walking && !this.controls.swimming) {
      // (Crouched: how much of you shows: moving or still, in the grass or out in the open, lit by a torch or in the dark, in a leaf cloak.)
      const pl = this.player, stance = pl.moving ? 0.45 : 0.3, night = ctx.night ?? (1 - (ctx.day ?? 1));
      const seen = stance * (1 - 0.55 * pl.cover) * (pl.camo ? 0.6 : 1) * (pl.torch ? 1.8 : 1) * (0.55 + 0.45 * (1 - night)) * (1 - 0.04 * (pl.sneak ?? 0));
      this.hud.meter(seen < 0.12 ? 'Hidden' : seen < 0.22 ? 'Barely seen' : 'Seen', Math.min(1, seen / 0.45));
    }
    else this.hud.meter(null, null);
    this.hud.almanac(this.mode === 'survival' && this.survival.alive ? { day: Math.floor(this.age) + 1, season: ctx.season ?? '', longest: Math.max(longestRun(), Math.floor(this.age)) } : null);
    // (Under thick trees the rain comes through slower; standing in the
    // water you're wet to the knees.)
    const canopy = cave === null ? Math.min(1, this.generator().getForestDensity(cam.x, cam.z) * 1.2) : 0;
    const feetY = cam.y - this.controls.eyeHeight, wadeW = this.controls.swimming ? null : this.waterAt(cam.x, cam.z);
    const wading = wadeW && wadeW.level > feetY + 0.05 ? Math.min(1, (wadeW.level - feetY) / 0.6) : 0;
    this.controls.wadeDepth = wadeW ? Math.max(0, wadeW.level - feetY) : 0; // (slows you: see PlayerControls.currentSpeed)
    const e = {
      active: walking && this.survival.alive && !this.sleeping,
      moving: this.controls.moving, sprinting: this.controls.sprinting, swimming: this.controls.swimming, jumped, load: heavy,
      heat: heat.heat, day: ctx.day, coat: this.#warmClothes(), fire, inFire: walking && (this.structures.inFire(cam.x, cam.z) || (this.fireHeat?.(cam.x, cam.y - this.controls.eyeHeight, cam.z) ?? 0) > 0.3),
      winter: ctx.winter, spring: ctx.spring, autumn: ctx.autumn, summer: ctx.summer,
      seasonality: heat.seasonality, altitude: cam.y - this.controls.eyeHeight, night: ctx.night, rain: ctx.rain * (1 - shelter.roof) * (1 - 0.45 * canopy), wading, snowing: ctx.snowing && shelter.roof < 0.5,
      shelter: sheltered, exposed, storm: cave !== null ? 0 : ctx.blizzard ?? 0, dust: (ctx.dust ?? 0) * (1 - sheltered),
      hotSpring: this.#inHotSpring(cam),
      scald: walking && this.survival.alive ? this.#scalding(cam, dt) : undefined,
      cave, inLava: !!ctx.lava,
      // (The volcanic depths' heat: from some 80 m down, fiercest past 110 m; the more so in the volcanic caverns themselves.)
      deepHeat: cave !== null && walking ? Math.min(1, Math.max(0, (-80 - (cam.y - this.controls.eyeHeight)) / 30) * (cave === 2 ? 1 : 0.6)) : 0,
      sun: 1 - Math.min(1, (ctx.rain ?? 0) * 1.4), wind: Math.min(1, Math.hypot(ctx.wind?.x ?? 0, ctx.wind?.z ?? 0) / 14) * (1 - sheltered),
    };
    // Blood and dirt: building up slowly as you live rough, and washed off in
    // the water (a swim, wading deep, a long while in the rain; a hot spring best of all).
    if (e.active) {
      const was = this.grime ?? 0;
      let g = was + dt * 0.0008;
      if (e.hotSpring) g -= dt * 0.5;
      else if (this.controls.swimming) g -= dt * 0.3;
      else if (wading > 0.5) g -= dt * 0.08;
      g -= dt * 0.006 * (e.rain || 0);
      this.grime = Math.max(0, Math.min(1, g));
      if (was > 0.3 && this.grime < 0.05 && (e.hotSpring || this.controls.swimming)) this.hotbar?.flash(e.hotSpring ? 'A hot bath: the blood and dirt soaked off you, warm through' : 'You wash the blood and dirt off');
      if (e.hotSpring && this.grime < 0.05 && !this.bathed) (this.bathed = true), this.survival.energy = Math.min(100, this.survival.energy + 10);
      if (!e.hotSpring) this.bathed = false;
    }
    // (Running through the dark: heard, crashing through the brush. See Wildlife.noise.)
    if (e.active && e.sprinting && e.moving && (e.night ?? 0) > 0.5 && (this.runNoise = (this.runNoise ?? 0) - dt) <= 0) (this.runNoise = 2), this.wildlife.noise?.(cam.x, cam.z, 0.35);
    // Panting after a long run: a while of hard breathing once you stop (longer, the longer you ran). Only heard: no bar for it.
    if (e.active && this.controls.sprinting && this.controls.moving) this.runFor = (this.runFor ?? 0) + dt;
    else if ((this.runFor ?? 0) > 0) {
      if (this.runFor > 7) this.panting = Math.max(this.panting ?? 0, Math.min(10, 2 + this.runFor * 0.3));
      this.runFor = 0;
    }
    if (this.survival.deepHot > 50 && e.active) this.panting = Math.max(this.panting ?? 0, 1 + (this.survival.deepHot - 50) / 40); // (gasping in the heat)
    if ((this.panting ?? 0) > 0 && e.active && !this.controls.swimming) {
      this.panting -= dt;
      if ((this.pantWait = (this.pantWait ?? 0) - dt) <= 0) {
        this.pantWait = 0.75 + Math.random() * 0.15 + (this.panting < 2 ? 0.4 : 0);
        this.sound?.call('pant', 0, Math.min(0.6, 0.18 + this.panting * 0.06));
      }
    }
    // A carcass on the rope, hauled along behind you over the ground.
    if (this.dragging) {
      const a = this.dragging, gap = 1.6 + (a.scale ?? 1) * 1.2;
      if (a.gone || a.alive || !e.active || this.controls.swimming || this.riding) (this.dragging = null), (a.dragged = false);
      else {
        const dx = cam.x - a.x, dz = cam.z - a.z, d = Math.hypot(dx, dz) || 1;
        if (d > gap + 6) (this.dragging = null), (a.dragged = false), this.hotbar?.flash('The rope slipped off it');
        else if (d > gap) {
          const pull = d - gap;
          a.x += (dx / d) * pull;
          a.z += (dz / d) * pull;
          a.heading = Math.atan2(dx, dz);
          if (Math.random() < dt * 2) this.sound?.call('brush', 0, 0.25);
        }
        a.deadTime = Math.min(a.deadTime ?? 0, 100); // (fresh enough: it won't be left to rot while you haul it)
        a.claimed = true; // (no scavenger takes it off your rope)
      }
    }
    // (Back by stores a bear got into while you were away: its sign there.)
    if (this.raided && e.active && Math.hypot(this.raided.x - cam.x, this.raided.z - cam.z) < 14) {
      this.hotbar?.flash(`Something got into ${this.raided.what} in the night: claw marks, scat, prints as big as your hand spread. A bear`);
      this.raided = null;
    }
    // How cold the water is that you're in: snow-fed and bitter in the
    // winter, cold in the spring (the melt), up in the mountains, and at
    // night; warm only in the jungle, the swamp, the savanna in summer. In it,
    // it takes your warmth five times as fast as the air (a coat no help).
    e.waterCold = 0;
    if (this.controls.swimming && cave === null) {
      const sea = heat.seasonality ?? 0.5, alt = e.altitude;
      const winterWater = e.winter * (0.35 + 0.95 * smooth(0.15, 0.6, sea));
      const melt = e.spring * (0.25 + 0.4 * smooth(0.2, 0.6, sea)) + e.autumn * 0.3 * smooth(0.2, 0.6, sea);
      const high = smooth(80, 200, alt) * (0.6 + 0.4 * (1 - e.summer));
      const warm = Math.min(1, (heat.heat ?? 0) * 0.5) * 0.6;
      e.waterCold = Math.max(0, Math.min(1.5, winterWater + melt + high + 0.08 * e.night + 0.05 - warm));
    } else if (cave !== null && this.controls.swimming) e.waterCold = cave === 3 ? 1.4 : cave === 2 ? 0 : 0.35;
    this.waterCold = e.waterCold;
    if (cave !== null) {
      // (Deep in the rock it's the same all year: cool in the plain caves,
      // mild where the moss grows, bitter in the ice, hot as an oven by the lava.)
      e.rain = 0;
      e.snowing = false;
      e.heat = cave === 2 ? 2.2 : 0;
    }
    // (Resting under the Elder Tree's boughs: wounds close fast.)
    if (this.landmarkHere?.kind === 'elderTree' && e.active && !this.controls.moving && this.survival.bleeding <= 0) this.survival.health = Math.min(100, this.survival.health + dt * 0.8);
    // Holding your breath under the water: half a minute or so, then you're
    // drowning (back to the top, quick). It comes back fast once you're up.
    this.underwater = !!ctx.underwater;
    const sv = this.survival;
    sv.breath ??= 100;
    if (this.underwater && this.mode === 'survival' && sv.alive) {
      sv.breath = Math.max(0, sv.breath - dt * (100 / 35));
      if (sv.breath <= 0) {
        this.drownWait = (this.drownWait ?? 0) - dt;
        if (this.drownWait <= 0) (this.drownWait = 1), this.hurt(9, 'drowning'), this.hotbar?.flash('You need air! Up to the surface');
      }
    } else {
      if (sv.breath < 40 && !this.underwater) this.sound?.call('splash', 0, 0.25); // (a gasp at the top)
      sv.breath = Math.min(100, sv.breath + dt * (this.underwater ? 0 : 45));
    }
    // (In creative there's no hunger, thirst or cold: you stay as you are.)
    if (this.mode !== 'creative') this.survival.update(dt, e);
    this.#progressStep(dt, e);
    globalThis.__prof?.mark('  g: progressStep');
    if (this.mode !== 'survival') this.hud.skillsButton(null);
    if (this.survival.retched) {
      this.survival.retched = false;
      this.sound?.call('hurt', 0, 0.4);
      this.hotbar?.flash('You are sick');
    }
    globalThis.__prof?.mark('  g: before food');
    this.#bobBoats();
    // Food spoils (not in a chest; jerky keeps).
    this.spoilWait = (this.spoilWait ?? 0) - dt;
    if (this.spoilWait <= 0) {
      const rotted = this.inventory.spoil(5);
      this.items.spoil(5);
      // (In a chest food keeps three times as long; in a root cellar, for good.)
      for (const st of this.structures.list) if (st.type === 'chest') st.contents.spoil(5 / 3);
      this.spoilWait = 5;
      if (rotted.length) this.hotbar?.flash(`${rotted[0]} has gone off`);
    }
    // (However it came: hunger or cold here, or a bite, a fall, a blow since the last frame.)
    if (!this.survival.alive && !this.dead) this.#die();

    globalThis.__prof?.mark('  g: before crosshair');
    // What's under the crosshair: what Q would do, and where a thing to be built would go.
    let prompt = null;
    this.plan = null;
    if (this.spanGuide) this.spanGuide.visible = this.spanMark.visible = false;
    // (Changed what's in hand: a half-laid span forgotten.)
    if (this.spanStart && held?.id !== this.spanStart.type && ITEMS[held?.id]?.place !== this.spanStart.type) this.spanStart = null;
    if ((walking || this.acting) && this.survival.alive && !this.hud.busy && !this.riding) {
      const origin = cam, direction = this.camera.getWorldDirection(dir.clone());
      const t = this.#target({ origin, direction });
      this.structures.hoverBlueprint(t?.kind === 'structure' ? t.structure : null, !!held && this.structures.isBlueprintType(ITEMS[held.id]?.place)); // (a blueprint's ghost: only while you look at it, or hold a building piece)
      const item = held && ITEMS[held.id];
      const placing = item?.place === 'caveLamp' || item?.place === 'lantern' || item?.place === 'candle' ? 'torch' : item?.place ?? (held?.id === 'hoe' ? 'plot' : null);
      if (SPANS[placing]) {
        this.plan = this.#spanPlan(placing, ctx.planPoint(origin, direction, 60));
        this.structures.preview(null);
        prompt = this.plan.prompt;
      } else if (placing === 'ladder') {
        this.plan = this.#ladderPlan();
        this.structures.preview(this.plan.ok ? this.plan : null);
        prompt = this.plan.ok ? `<kbd>Click</kbd> Set the ladder up (${Math.round(this.plan.top - this.plan.y)} m)` : this.plan.why;
      } else if (placing === 'rope') {
        // (Worked out again only now and then, or as you move or turn: it
        // feels along the ground a good way down.)
        const key = `${Math.round(cam.x * 5)},${Math.round(cam.y * 5)},${Math.round(cam.z * 5)},${Math.round(this.controls.euler.y * 20)}`;
        if (this.plan?.type !== 'rope' || (key !== this.ropeKey && this.time > (this.ropeAt ?? 0) + 0.25) || this.time > (this.ropeAt ?? 0) + 1) {
          this.plan = this.#ropePlan();
          this.ropeKey = key;
          this.ropeAt = this.time;
        }
        this.structures.preview(null);
        prompt = this.plan.ok ? `<kbd>Click</kbd> Let the rope down (${Math.round(this.plan.len)} m)` : null;
      } else if (placing && placing !== 'torch') {
        let at = ctx.planPoint(origin, direction, placing === 'plot' ? REACH + 1 : 6.5) ?? v.copy(origin).addScaledVector(direction.clone().setY(0).normalize(), 3);
        // (A floor, looked up at the tops of the walls round you: laid up there, a storey up, not only when you jump.)
        if (this.structures.kind(placing)?.floor && direction.y > 0.08) {
          const up = this.camera.position.y - this.controls.eyeHeight + 3.2, t = (up - origin.y) / direction.y;
          if (t > 0 && t < 9 && (!at || at.y < up - 1.3)) at = v.copy(origin).addScaledVector(direction, t);
        }
        const yaw = this.controls.euler.y + (['wall', 'gate', 'fence', 'fenceGate', 'stall', 'stoneWall', 'stoneFence', 'woodWindow', 'stoneWindow', 'logWall', 'plankWall', 'cutStoneWall', 'chimneyWall', 'logWindow', 'logDoor', 'plankWindow', 'plankDoor', 'stoneDoor', 'cutWindow', 'cutDoor', 'barnWall', 'barnWindow', 'barnDoor', 'gatehouse', 'dock'].includes(placing) ? Math.PI : 0);
        this.plan = this.structures.plan(placing, at, yaw + (this.buildTurn ?? 0), ground, (x, z) => this.waterAt(x, z)?.level ?? null, (x, z, r) => this.#inTheWay(x, z, r));
        // (A dock: set at the water's edge, out over the water.)
        if (placing === 'dock' && this.plan.ok) {
          const out = (d) => this.waterAt(this.plan.x + Math.sin(this.plan.rot) * d, this.plan.z + Math.cos(this.plan.rot) * d);
          if (!out(4) || !out(7.5)) Object.assign(this.plan, { ok: false, why: 'Set it at the water\'s edge, facing out over the water' });
        }
        const onPlot = placing === 'plot' && t?.kind === 'structure' && t.structure.type === 'plot';
        this.structures.preview(onPlot ? null : this.plan);
        if (!onPlot) prompt = this.plan.ok ? `<kbd>Click</kbd> ${placing === 'plot' ? 'Dig a plot' : this.plan.replace ? `Put ${item.name.toLowerCase()} in that wall's place` : `Build ${item.name.toLowerCase()}`}${placing === 'plot' ? '' : ' · <kbd>R</kbd> Turn it'}` : this.plan.why;
      } else this.structures.preview(null);
      if (!prompt && t) prompt = `<kbd>Q</kbd> ${t.text}`;
      if (!prompt && this.mineCarts?.cartNear(cam.x, cam.y - this.controls.eyeHeight, cam.z)) prompt = '<kbd>Q</kbd> Get in the mine cart';
      // Crouched, looking at the ground: the tracks there, read (the better your tracking, the older the tracks you can make out).
      if (!prompt && this.controls.crouch && this.readTracks) {
        const hit = this.solidHit?.(origin, direction, 8);
        const lvl = this.skillLevel?.('tracking') ?? 0;
        const tr = hit && this.readTracks(hit.point.x, hit.point.z, 1.5 + lvl * 0.4);
        if (tr && tr.age < 120 + lvl * 90) {
          const view = this.controls.euler.y, way = Math.atan2(Math.sin(tr.heading - (view + Math.PI)), Math.cos(tr.heading - (view + Math.PI)));
          const where = Math.abs(way) < 0.6 ? 'on ahead of you' : Math.abs(way) > 2.5 ? 'back the way you came' : way > 0 ? 'off to your left' : 'off to your right';
          const age = tr.age < 40 ? 'fresh' : tr.age < 150 ? 'a few minutes old' : 'old';
          prompt = `Tracks: ${NAMES[tr.kind] ?? tr.kind}, ${age}, going ${where}`;
          if (this.time > (this.trackedAt ?? 0) + 6) (this.trackedAt = this.time), this.skill?.('tracking', 1);
        }
      }
      if (!prompt && held) {
        if (AXES[held.id] && (this.felling.pickFallen(origin, direction, REACH) || this.trees.pick(origin, direction, REACH) || this.shrooms?.pick(origin, direction, REACH))) prompt = '<kbd>Click</kbd> Chop';
        if (PICKS[held.id] && this.#boulderAlong(origin, direction, REACH)) prompt = '<kbd>Click</kbd> Break rock';
        if (TORCHES.has(held.id) && this.eggs?.pick(origin, direction, REACH)) prompt = '<kbd>Click</kbd> Burn the egg sacs';
        else if (TORCHES.has(held.id) && this.eggs?.pickWeb(origin, direction, REACH)) prompt = '<kbd>Click</kbd> Burn the web';
      }
    } else this.structures.preview(null);
    if (this.riding) prompt = this.riding.cart ? '<kbd>W</kbd> Push on · <kbd>S</kbd> Brake / back · look to choose a branch · <kbd>Q</kbd> Get out' : '<kbd>W</kbd> Paddle · <kbd>Q</kbd> Get off';
    if (this.mount) prompt = '<kbd>W</kbd> Ride · <kbd>Shift</kbd> Gallop · <kbd>Space</kbd> Jump · <kbd>Q</kbd> Get down';
    if (this.climbing) prompt = '<kbd>W</kbd> Climb · <kbd>S</kbd> Down · <kbd>Q</kbd> Let go';
    this.hud.stations = { bench: this.structures.nearest('masterBench', cam.x, cam.z, 5) ? 3 : this.structures.nearest('carpenterBench', cam.x, cam.z, 5) ? 2 : this.structures.nearest('workbench', cam.x, cam.z, 5) ? 1 : 0, anvil: !!this.structures.nearest('anvil', cam.x, cam.z, 5), fire: this.structures.warmthAt(cam.x, cam.y - this.controls.eyeHeight, cam.z) > 0.05 };
    this.hud.prompt(prompt);
    this.hud.draw(this.drawing ? Math.min(1, (this.time - this.drawing.since) / drawTime(held?.id)) : null);
    // (Which way the wind blows, as you look.)
    const w = this.wind?.() ?? { x: 0, z: 0 }, yaw = this.controls.euler.y;
    const along = -w.x * Math.sin(yaw) - w.z * Math.cos(yaw), across = w.x * Math.cos(yaw) - w.z * Math.sin(yaw);
    this.hud.update(this.survival, this.inventory, { active: walking, load, heavy, wind: Math.atan2(across, along), sheltered: sheltered > 0.5, heatstroke: this.survival.hot > 90 && this.survival.thirst < 40, overheating: this.survival.deepHot, blizzard: (ctx.blizzard ?? 0) > 0.3 && walking, hotSpring: e.hotSpring, grime: this.survival.alive ? (this.grime ?? 0) : 0, coldWater: this.controls.swimming && !e.hotSpring ? e.waterCold : 0, drying: fire > 0.2 });

    // Held in your hand.
    this.#drawHeld(dt, held, walking);
    if (TORCHES.has(held?.id) && walking) lights.push(held.id === 'coalTorch' ? { x: cam.x, y: cam.y - 0.2, z: cam.z, strength: 44, reach: 42, held: true } : { x: cam.x, y: cam.y - 0.2, z: cam.z, strength: 22, reach: 22, held: true }); // (its own light, casting shadows: see main, heldTorchLight)

    // Saving now and then.
    this.saveWait -= dt;
    if (this.saveWait <= 0) {
      this.saveWait = 10;
      if (this.wildlife.animals.some((a) => a.tame)) this.dirty = true; // (where your sheep have got to)
      if (this.dirty && walking) this.save();
    }
    return lights;
  }

  /** You've been hurt (by a wolf, a bear, a fall...). */
  hurt(amount, cause, { bite = false } = {}) {
    if (!this.walking || this.sleeping || this.mode === 'creative') return;
    amount *= difficulty.hurt * pressure.hurt; // (the difficulty, and the pressure of the days: see settings)
    // (Rolling clear just as it came at you: it misses.)
    if (bite && this.controls.dodging > 0.08) {
      this.hotbar?.flash('You roll clear');
      return;
    }
    // (Your weapon up to take it: a parry, if it's raised just as the blow
    // comes, and you hardly feel it; else blocked, much of it taken on the
    // blade or haft, at a cost to your strength and the weapon.)
    if (bite && this.blocking) {
      const quick = this.time - this.blocking.since < 0.3, i = this.hotbar.index;
      amount *= quick ? 0.1 : 0.4;
      if (this.inventory.slots[i]) this.inventory.wear(i, 1);
      this.sound?.call(quick ? 'clang' : 'thump', 0, 0.7);
      this.shake = Math.min(1, (this.shake ?? 0) + 0.25);
      if (quick) this.hotbar?.flash('Parried!');
      this.survival.hurt(amount, cause);
      if (amount > 10) this.grime = Math.min(1, (this.grime ?? 0) + amount / 50); // (blood and dirt, after a hard hit)
      return;
    }
    // Armour takes the worst of a bite or a swipe (and wears for it).
    const armour = this.inventory.armour;
    if (bite && armour) {
      amount *= ITEMS[armour.id]?.protect ?? 0.55;
      armour.dur -= 1;
      if (armour.dur <= 0) {
        this.inventory.armour = null;
        this.sound?.call('crack', 0, 0.7);
        this.hotbar?.flash('Your armour is torn to pieces');
      }
      this.inventory.changed();
    }
    // A helmet takes some of it too (a hat, none).
    const helmet = this.inventory.head, guard = helmet && ITEMS[helmet.id]?.guard;
    if (bite && guard) {
      amount *= guard;
      helmet.dur = (helmet.dur ?? ITEMS[helmet.id].durability) - 1;
      if (helmet.dur <= 0) {
        this.inventory.head = null;
        this.sound?.call('crack', 0, 0.6);
        this.hotbar?.flash('Your helmet is split');
      }
      this.inventory.changed();
    }
    this.survival.hurt(amount, cause);
    const tough = armour && (armour.id === 'steelArmour' || ITEMS[armour.id]?.stopsCuts || (ITEMS[armour.id]?.protect ?? 1) < 0.3);
    if (bite && Math.random() < (armour ? (tough ? 0.05 : 0.15) : 0.4)) {
      this.survival.bleed(60 + Math.random() * 60);
      this.hotbar?.flash('You are bleeding: bandage it');
    }
    this.sound?.call('hurt', 0, Math.min(1, 0.4 + amount / 30));
    this.shake = Math.min(1, (this.shake ?? 0) + amount / 25);
  }

  /**
   * How much tall grass hides you at (x, z) (0..1): the long grass of the
   * plains, the savanna and the parkland, and its rank, tall patches.
   * (Remembered a moment: asked for every animal, every frame.)
   */
  #grassCover(x, z) {
    const c = this._cover;
    if (c && Math.abs(c.x - x) < 1 && Math.abs(c.z - z) < 1) return c.v;
    const g = this.generator();
    const w = g.getBiomeWeights(x, z, {});
    const tallLand = Math.max(g.getPlainness(x, z), 0.9 * w.savanna, w.parkland);
    const n = g.grassNoise.fbm(x * 0.006 + 50, z * 0.006 - 50, 2);
    const tall = Math.min(1, tallLand + 0.8 * Math.max(0, Math.min(1, (n - 0.08) / 0.3)));
    // (Tall grass hides you best in summer, at its full height; in spring it's still short, through
    // the autumn it lies over, and in winter there's little standing: see Seasons.seasonalGrass.)
    const c2 = this.lastCtx ?? {}, season = (c2.summer ?? 1) + 0.55 * (c2.spring ?? 0) + 0.75 * (c2.autumn ?? 0) + 0.25 * (c2.winter ?? 0);
    const density = g.getGrassDensity(x, z);
    const v = tall * Math.min(1, density * 1.3) * Math.min(1, season);
    this._cover = { x, z, v, density };
    return v;
  }

  // How the grass underfoot sounds as you go through it: dry autumn and winter grass crackles
  // (`rustle`: heard further off); damp green grass in spring and summer, or after rain, hushes your steps.
  #grassSound(x, z) {
    this.#grassCover(x, z);
    const c = this.lastCtx ?? {}, density = Math.min(1, (this._cover?.density ?? 0) * 1.3), rain = Math.min(1, c.rain ?? 0);
    const dry = Math.min(1, 0.8 * (c.autumn ?? 0) + (c.winter ?? 0)) * (1 - rain) * (1 - (c.snow ?? 0));
    const damp = Math.min(1, (c.spring ?? 0) + (c.summer ?? 0) * 0.6 + rain);
    return { rustle: density * dry, hush: density * damp * (1 - dry) };
  }

  /** For the animals: where you are and what you're doing. */
  get player() {
    const p = this.camera.position, c = this.controls;
    return {
      x: p.x, y: p.y, z: p.z, mode: c.mode, crouch: c.crouch, moving: c.moving, sprint: c.sprinting, sneak: this.skillLevel('sneaking'), quiet: !!ITEMS[this.inventory.feet?.id]?.quiet, alive: this.survival.alive && !this.riding && !this.climbing,
      cover: Math.min(1, this.#grassCover(p.x, p.z) + (ITEMS[this.inventory.worn?.id]?.hush ? 0.35 : 0)),
      ...this.#grassSound(p.x, p.z),
      camo: !!ITEMS[this.inventory.worn?.id]?.camo,
      smell: this.grime ?? 0, // (blood and dirt on you: smelt further off)
      lure: ['wheat', 'seedWheat', 'seedCorn', 'corn'].includes(this.inventory.slots[this.hotbar?.index ?? 0]?.id),
      torch: TORCHES.has(this.inventory.slots[this.hotbar?.index ?? 0]?.id),
      food: !!HORSE_FOOD[this.inventory.slots[this.hotbar?.index ?? 0]?.id],
      damage: (amount, kind, a) => {
        if (a?.boss) this.#bossFight(a);
        // (Low down, at your feet, a bite's mostly into a boot's leather.)
        if ((kind === 'snake' || kind === 'scorpion') && this.inventory.feet) amount *= 0.5;
        this.hurt(amount, a?.boss ? a.boss.name : ATTACKERS[kind] ?? `a ${NAMES[kind] ?? kind}`, { bite: kind !== 'snake' && kind !== 'scorpion' });
      },
      // (A great beast's blow: thrown back; the ground shaking; your strength drained.)
      shove: (vx, vz, vy = 0) => (vy > 0 ? c.launch(vx, vy, vz) : ((c.push.x += vx), (c.push.z += vz))),
      shakeCam: (v) => (this.shake = Math.min(1.5, Math.max(this.shake ?? 0, v))),
      drain: (n, text) => text && this.hotbar?.flash(text), // (your wind's only for running now: see Survival)
      poison: (kind = 'snake') => {
        if (this.inventory.feet && Math.random() < 0.6) return this.hotbar?.flash(kind === 'scorpion' ? 'A scorpion: its sting caught in your boot' : 'A rattlesnake struck: its fangs caught in your boot leather');
        this.survival.poison();
        this.hotbar?.flash(kind === 'scorpion' ? 'Stung by a scorpion: the venom burns' : 'Bitten by a rattlesnake: the venom burns');
      },
    };
  }

  // How much what you wear slows the cold getting into you: a coat's
  // `warmth` times a hat's, gloves', boots' (0: nothing on at all).
  #warmClothes() {
    const inv = this.inventory;
    let f = inv.worn ? ITEMS[inv.worn.id]?.warmth ?? 0.3 : 1;
    for (const k of ['head', 'hands', 'feet']) if (inv[k]) f *= ITEMS[inv[k].id]?.warmth ?? 1;
    return inv.worn || inv.head || inv.hands || inv.feet ? f : 0;
  }

  // Thorns: picking berries, pulling vines, handling cactus bare-handed,
  // now and then a scratch (gloves and you're spared it).
  #thorns(chance, what) {
    if (this.inventory.hands || Math.random() > chance) return false;
    this.survival.hurt(1 + Math.random() * 2, 'thorns');
    this.survival.hurtFlash = Math.max(this.survival.hurtFlash, 0.4);
    this.sound?.call('hurt', 0, 0.25);
    this.hotbar?.flash(`Scratched on the ${what} (gloves would spare your hands)`);
    return true;
  }

  #die() {
    this.dead = true;
    if (this.mode === 'survival') (this.stats.add('deaths'), this.stats.saveTotals());
    // What you carried lies where you fell.
    this.#getOff();
    this.#dismount();
    this.#reel();
    const p = this.camera.position;
    this.inventory.slots.forEach((s, i) => {
      if (!s) return;
      const a = (i / 9) * Math.PI * 2;
      this.items.drop(s, p.x + Math.cos(a) * 0.8, p.y, p.z + Math.sin(a) * 0.8);
    });
    // (And what you wore.)
    ['worn', 'armour', 'back', 'head', 'hands', 'feet'].forEach((k, n) => {
      const st = this.inventory[k];
      if (st && k !== 'back') this.items.drop(st, p.x + Math.cos(n) * 0.5, p.y, p.z + Math.sin(n) * 0.5);
    });
    this.inventory.clear();
    // In survival, a life is over for good (online, you start a new one in
    // the same world). The days it lasted, and the longest yet. The world is
    // told first, so its save is gone before the screen shows: closing the
    // tab now can't bring you back.
    const survival = this.mode === 'survival';
    const days = Math.floor(this.age);
    const longest = survival ? recordRun(days) : null;
    const hardcore = survival && !this.online();
    this.onDeath?.({ days, cause: this.survival.cause, hardcore, survival });
    if (hardcore) this.saveKey = null; // (nothing more of this life is saved)
    this.hud.death({ cause: this.survival.cause, days: survival ? days : null, longest, button: hardcore ? 'leave' : survival ? 'new' : 'again' });
    this.#menu(true);
    this.controls.frozen = true;
    this.dirty = true;
  }

  /**
   * After a death in survival: a while as a ghost, unseen, drifting through
   * the world, watching your friends go on (Tab: from one to the next).
   */
  ghostMode() {
    if (this.survival.alive) return;
    this.ghost = true;
    this.ghostFollow = null;
    this.hud.el('.death').hidden = true;
    this.hud.el('.ghost-bar').hidden = false;
    this.controls.setMode('fly');
    this.controls.frozen = false;
    this.onGhost?.(true);
  }

  /** Done watching: back to the death screen, for a new life (or the menu). */
  endGhost() {
    if (!this.ghost) return;
    this.ghost = false;
    this.ghostFollow = null;
    this.hud.el('.ghost-bar').hidden = true;
    this.hud.el('.death').hidden = false;
    this.controls.frozen = true;
    this.onGhost?.(false);
    this.#menu(true);
  }

  respawn() {
    if (this.ghost) (this.ghost = false), (this.hud.el('.ghost-bar').hidden = true), this.controls.setMode('walk'), this.onGhost?.(false);
    // (Online in survival: a new life, someone new, from the world's start.)
    const fresh = this.mode === 'survival';
    if (fresh) this.spawn = null;
    if (this.spawn) this.camera.position.set(this.spawn.x, this.spawn.y, this.spawn.z);
    this.controls.velocityY = 0;
    this.controls.softLanding = true;
    this.newLife();
    if (fresh) this.onNewLife?.();
    this.#menu(false);
  }

  /**
   * The pressure of the wild, rising with the days this life has lasted (see
   * settings' pressure): the first days gentle (hunger and thirst slower,
   * blows softer, the hunters slower to notice you, no raids), growing over
   * two or three weeks to a little harder than the difficulty's own. Survival
   * only; in creative and testing, as the difficulty has it.
   */
  #pressure() {
    if (this.mode !== 'survival') return Object.assign(pressure, { drain: 1, hurt: 1, wild: 1, raids: 0, level: 1 });
    const d = this.age ?? 0, r = smoothstep(1, 18, d);
    Object.assign(pressure, {
      drain: 0.6 + 0.55 * r,
      hurt: 0.55 + 0.6 * r,
      wild: 0.7 + 0.45 * r,
      raids: smoothstep(3, 6, d) * (0.4 + 0.6 * smoothstep(6, 24, d)), // (from the fourth night or so)
      level: r,
    });
  }

  /** Time going by (game days), for how long this life has lasted. */
  passDays(days) {
    if (this.mode === 'survival' && this.survival.alive) this.stats.add('days', days);
    this.worldDays = (this.worldDays ?? 0) + days; // (the world's own days, for what grows back)
    this.#pressure();
    if (!this.survival.alive || this.mode !== 'survival') return;
    const before = this.age;
    this.age += days;
    // (Quietly, at a week, a month and a year.)
    const year = 4 * (this.config.daysPerSeason ?? 2);
    for (const [at, text] of [[7, 'Seven days. You are still here.'], [30, 'Thirty days in the wild.'], [year, 'A year has turned. You have seen every season.']]) {
      if (before < at && this.age >= at) this.hud.toast(text);
    }
  }

  // --- What's in your hand, drawn in front of you -----------------------------------------

  #heldModel() {
    this.hand = new Group(); // (where your hand is: bobbing as you walk)
    this.hand.name = 'held item';
    this.camera.add(this.hand);
    this.grip = new Group(); // (turned about your grip, to swing)
    this.hand.add(this.grip);
    // (Solid: depth-tested against itself, so its far side never shows
    // through; drawn into the nearest sliver of the depth range, so it's
    // always in front of the world, never sinking into a wall.)
    this.handMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
    // (A torch in your hand has its light right on the stick: lit full on it, at a hand's
    // breadth, it was blown out to white, worst in the dark, where your eyes have opened up.
    // What's in your hand is lit no brighter than full daylight makes it: the stick stays wood.)
    this.handMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse = min(reflectedLight.directDiffuse, diffuseColor.rgb * 0.9);');
    };
    this.handMaterial.customProgramCacheKey = () => 'held item lit no brighter than day';
    this.nearest = {
      before: (renderer) => renderer.getContext().depthRange(0, 0.01),
      after: (renderer) => renderer.getContext().depthRange(0, 1),
    };
    // (The flame of a torch in your hand: drawn over everything, close as it is. See flame.js.)
    this.handFlameFx = createFlame(0.38, { onTop: true });
    this.handFlame = this.handFlameFx.group;
    this.heldId = null;
    this.anim = null;
  }

  // What's standing at (x, z), within `r`, that nothing can be built over: why not, or null.
  #inTheWay(x, z, r) {
    const what = this.trees.solidAt?.(x, z, r, this.config.chunkSize);
    if (what === 'tree') return 'A tree is in the way';
    if (what === 'bush') return 'A bush is in the way';
    const g = this.chunks.groundHeightAt(x, z);
    if (Number.isFinite(g)) {
      for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
        if (this.rocks?.surfaceAt(x + dx, z + dz) > g + 0.15) return 'A rock is in the way';
        if (this.logs?.surfaceAt(x + dx, z + dz) > g + 0.1) return 'A log is in the way';
      }
    }
    for (const st of this.felling.stumps) if (Math.hypot(st.m[12] - x, st.m[14] - z) < r + 0.55) return 'A stump is in the way';
    return null;
  }

  // (Reaching out a hand: picking a thing up, opening a door, drinking. Not over a swing already going.)
  #reach() {
    if (!this.anim || this.anim.t >= this.anim.duration) this.#animate('use', 0.35);
  }

  #animate(kind, duration) {
    this.anim = { kind, t: 0, duration };
    this.anims = (this.anims ?? 0) + 1; // (online: a new one, for the others to see: see pose)
  }

  /**
   * How you stand, for the others to see online: what's in your hand (its
   * id, or null), what you're doing with it (chop, throw, thrust, cast,
   * kick, use, loose; `n`: which one, so two chops running are two) and
   * how far a bow's drawn (0..1).
   */
  pose() {
    const held = this.heldId;
    const draw = this.drawing && BOWS.has(held) ? Math.min(1, (this.time - this.drawing.since) / drawTime(held)) : 0;
    return { held, act: this.anim?.kind ?? null, n: this.anims ?? 0, draw, emote: this.emoting };
  }

  /** An emote (wave, cheer, point, bow, sit, shrug): for the others to see, online (and you, from behind: F3). */
  emote(kind) {
    this.emoting = { kind, n: (this.emoting?.n ?? 0) + 1 };
    const say = { wave: 'You wave', cheer: 'You cheer', point: 'You point', bow: 'You bow', sit: 'You sit down (move to get up)', shrug: 'You shrug' }[kind];
    if (say) this.hotbar?.flash(say);
  }

  /** Where an item sits in a hand (`mesh` of it, in the hand's frame: forward is -z, up +y). */
  static holdPose(id, mesh) {
    if (SWORDS.has(id)) {
      // (Held out in front, the blade tipped forward.)
      mesh.rotation.set(-0.75, Math.PI / 2, 0);
      mesh.scale.setScalar(0.5);
      mesh.position.set(0, -0.12, 0);
    } else if (AXES[id] || PICKS[id]) {
      // (Blade forward, the handle in your fist near its end.)
      mesh.rotation.set(0, Math.PI / 2, 0);
      mesh.scale.setScalar(0.62);
      mesh.position.set(0, -0.06, 0);
    } else if (SPEARS.has(id)) mesh.rotation.set(0, Math.PI, 0), mesh.scale.setScalar(0.7), mesh.position.set(0, 0, -0.2);
    else if (id === 'shovel') mesh.rotation.set(0.95, 0, 0.12), mesh.scale.setScalar(0.62), mesh.position.set(0, -0.02, -0.1); // (the blade down and out in front of you, the handle back to your hands)
    else if (BOWS.has(id)) mesh.rotation.set(0, 0, 0.25), mesh.scale.setScalar(0.75), mesh.position.set(-0.12, 0.1, -0.05);
    else if (id === 'crossbow') mesh.rotation.set(0, Math.PI, 0), mesh.scale.setScalar(0.9), mesh.position.set(-0.14, 0.08, -0.12);
    else if (id === 'fishingRod') mesh.rotation.set(-1.05, 0, 0), mesh.scale.setScalar(0.75), mesh.position.set(0, -0.05, 0);
    else if (TORCHES.has(id)) mesh.rotation.set(0, 0, Math.PI / 2 - 0.2), mesh.scale.setScalar(0.7);
    else if (id === 'log') mesh.rotation.set(0.1, Math.PI / 2 - 0.45, 0.1), mesh.scale.setScalar(0.55), mesh.position.set(0.12, -0.02, -0.28); // (carried low on your right, out in front: never back through your head)
    else {
      // (Anything else held small enough to sit in your hand.)
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      mesh.scale.setScalar(Math.min(0.8, 0.14 / mesh.geometry.boundingSphere.radius));
    }
  }

  /**
   * Swimming, your arms before you: a breaststroke, both hands reaching
   * out ahead together, sweeping wide and back, drawn in to the chest and
   * shot forward again; quicker the faster you swim, a slow scull treading
   * water. (What's in your hand put by meanwhile, but for using it.)
   */
  #swimArms(dt, busy) {
    const on = this.controls.swimming && this.controls.mode === 'walk' && !busy && this.survival.alive && this.hand.visible;
    if (!this.swimArmsMesh) {
      if (!on) return;
      const skin = new MeshLambertMaterial({ color: this.look?.skin ?? 0xd8a47a, flatShading: true }), sleeve = new MeshLambertMaterial({ color: this.look?.shirt ?? 0xb8864e, flatShading: true });
      this.armMaterials = [skin, sleeve];
      const arm = () => {
        const g = new Group();
        const parts = [
          [new BoxGeometry(0.1, 0.1, 0.24), sleeve, 0.2],
          [new BoxGeometry(0.075, 0.075, 0.26), skin, -0.03],
          [new BoxGeometry(0.1, 0.035, 0.12), skin, -0.21],
        ];
        for (const [geo, mat, z] of parts) {
          const m = new Mesh(geo, mat);
          m.position.z = z;
          m.renderOrder = 999;
          m.onBeforeRender = this.nearest.before;
          m.onAfterRender = this.nearest.after;
          g.add(m);
        }
        this.camera.add(g);
        return g;
      };
      this.swimArmsMesh = [arm(), arm()];
      this.swimT = 0;
    }
    for (const g of this.swimArmsMesh) g.visible = on;
    this.grip.visible = !on;
    if (!on) return;
    const v = this.controls.swimVel ?? { x: 0, y: 0, z: 0 }, speed = Math.hypot(v.x, v.y, v.z);
    const swimming = speed > 0.4;
    this.swimT += dt * (swimming ? 4 + speed * 1.2 : 2.2);
    const T = this.swimT % (Math.PI * 2), u = T / (Math.PI * 2);
    // (Out ahead, together; wide and back; in to the chest; and forward. A scull: small circles low in front.)
    const keys = [[0.08, -0.2, -0.62, 0], [0.42, -0.26, -0.48, 0.5], [0.2, -0.36, -0.28, 0.2], [0.08, -0.2, -0.62, 0]];
    const seg = Math.min(2, Math.floor(u * 3)), f = u * 3 - seg, e = f * f * (3 - 2 * f), A = keys[seg], B = keys[seg + 1];
    let x = A[0] + (B[0] - A[0]) * e, y = A[1] + (B[1] - A[1]) * e, z = A[2] + (B[2] - A[2]) * e, yaw = A[3] + (B[3] - A[3]) * e;
    if (!swimming) (x = 0.22 + Math.cos(T) * 0.08), (y = -0.3 + Math.sin(T) * 0.03), (z = -0.5 + Math.sin(T) * 0.06), (yaw = 0.15 + Math.cos(T) * 0.25);
    this.swimArmsMesh.forEach((g, k) => {
      const s = k ? -1 : 1;
      g.position.set(x * s, y, z);
      g.rotation.set(-0.15, -yaw * s, 0.4 * s * (x - 0.08));
    });
  }

  /**
   * Gliding: the glider's wing spread over your head (its leading edge just
   * showing at the top of your view, the silk catching the light), and
   * your two hands up on its bar; banking as you turn, buffeting a little
   * in the wind of your going. (What's in your hand put by meanwhile.)
   */
  #gliderView(dt) {
    const on = !!this.controls.gliding && this.survival.alive;
    if (!this.gliderMesh) {
      if (!on) return;
      const g = new Group();
      const silk = new MeshLambertMaterial({ color: 0xece4d4, flatShading: true, side: 2 }), frame = new MeshLambertMaterial({ color: 0x7a5432, flatShading: true });
      const skin = new MeshLambertMaterial({ color: this.look?.skin ?? 0xd8a47a, flatShading: true }), sleeve = new MeshLambertMaterial({ color: this.look?.shirt ?? 0xb8864e, flatShading: true });
      this.gliderArmMaterials = [skin, sleeve];
      const near = (m) => ((m.renderOrder = 999), (m.onBeforeRender = this.nearest.before), (m.onAfterRender = this.nearest.after), m);
      // The wing: a broad delta of silk, swept back from its nose, a little arched.
      const wing = new BufferGeometry();
      wing.setAttribute('position', new Float32BufferAttribute([0, 0.12, -0.9, -1.5, -0.08, 0.5, 0, 0.02, 0.25, 0, 0.12, -0.9, 0, 0.02, 0.25, 1.5, -0.08, 0.5], 3));
      wing.computeVertexNormals();
      g.add(near(new Mesh(wing, silk)));
      // Its frame: the keel, the leading edges, the bar you hold.
      const rod = (ax, ay, az, bx, by, bz, r = 0.018) => {
        const len = Math.hypot(bx - ax, by - ay, bz - az), m = near(new Mesh(new CylinderGeometry(r, r, len, 5), frame));
        m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2);
        m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(bx - ax, by - ay, bz - az).normalize());
        g.add(m);
      };
      rod(0, 0.1, -0.9, 0, 0.0, 0.3);
      rod(0, 0.12, -0.9, -1.5, -0.1, 0.5);
      rod(0, 0.12, -0.9, 1.5, -0.1, 0.5);
      rod(-0.32, -0.34, -0.42, 0.32, -0.34, -0.42, 0.016); // (the bar)
      rod(-0.32, -0.34, -0.42, 0, 0.02, -0.5, 0.01);
      rod(0.32, -0.34, -0.42, 0, 0.02, -0.5, 0.01);
      // Your arms, up from below to the bar, a hand round it each side.
      for (const side of [-1, 1]) {
        const arm = new Group();
        for (const [geo, mat, y] of [[new BoxGeometry(0.1, 0.34, 0.1), sleeve, -0.22], [new BoxGeometry(0.075, 0.26, 0.075), skin, 0.04], [new BoxGeometry(0.11, 0.1, 0.1), skin, 0.2]]) {
          const m = near(new Mesh(geo, mat));
          m.position.y = y;
          arm.add(m);
        }
        arm.position.set(side * 0.28, -0.6, -0.36);
        arm.rotation.set(-0.35, 0, side * -0.18);
        g.add(arm);
      }
      g.position.set(0, 0.5, -0.15);
      this.camera.add(g);
      this.gliderMesh = g;
      this.gliderYaw = this.controls.euler.y;
    }
    const g = this.gliderMesh;
    g.visible = on;
    if (!on) {
      this.gliderYaw = this.controls.euler.y;
      return;
    }
    this.grip.visible = false;
    // (Banking into a turn, by how fast you're turning; and a shiver in the airflow, more the faster you go.)
    const yaw = this.controls.euler.y, turn = Math.atan2(Math.sin(yaw - this.gliderYaw), Math.cos(yaw - this.gliderYaw)) / Math.max(dt, 1e-3);
    this.gliderYaw = yaw;
    this.gliderBank = (this.gliderBank ?? 0) + (Math.max(-0.5, Math.min(0.5, turn * 0.25)) - (this.gliderBank ?? 0)) * Math.min(1, dt * 4);
    const speed = this.controls.glideSpeed ?? 10, t = this.time;
    g.rotation.set(-0.12 - this.controls.euler.x * 0.25 + Math.sin(t * 9) * 0.004 * speed * 0.1, 0, this.gliderBank + Math.sin(t * 13) * 0.0025 * speed * 0.1);
  }

  #drawHeld(dt, held, walking) {
    const id = (walking || this.acting) && this.survival.alive && !this.hud.busy ? held?.id ?? null : null;
    const full = id === 'pail' && !!held?.full; // (a bucket of water: water to the brim)
    if (id !== this.heldId || full !== this.heldFull) {
      this.heldId = id;
      this.heldFull = full;
      this.grip.clear();
      this.rodTip = null;
      this.bowString = null;
      if (id) {
        // (The bow without its string: that's drawn back, below.)
        const geometry = TORCHES.has(id) ? this.items.model('stick') : BOWS.has(id) ? (id === 'longbow' ? (this.bareLongbow ??= bowModel(false, 0xb8885a).scale(1, 1.35, 1.1)) : (this.bareBow ??= bowModel(false))) : full ? (this.fullBucket ??= pailModel(true, 0x4f86a8)) : this.items.model(id);
        const mesh = new Mesh(geometry, this.handMaterial);
        mesh.renderOrder = 999;
        mesh.onBeforeRender = this.nearest.before;
        mesh.onAfterRender = this.nearest.after;
        this.handFlame.renderOrder = 1000;
        // Each held its own way (in your hand's frame: forward is -z).
        Game.holdPose(id, mesh);
        if (id === 'fishingRod') {
          this.rodTip = new Group();
          this.rodTip.position.set(0, 1.8, 0);
          mesh.add(this.rodTip);
        } else if (TORCHES.has(id)) {
          this.handFlame.position.set(0.02, 0.27, 0);
          this.grip.add(this.handFlame);
        } else if (BOWS.has(id)) {
          // Its string, in two (drawn back to a point as you draw), and an
          // arrow on it while you do.
          const near = (m) => ((m.renderOrder = 999), (m.onBeforeRender = this.nearest.before), (m.onAfterRender = this.nearest.after), mesh.add(m), m);
          this.stringMaterial ??= new MeshBasicMaterial({ color: 0xe8e0cc });
          this.stringGeometry ??= new CylinderGeometry(0.005, 0.005, 1, 3).translate(0, 0.5, 0);
          this.bowString = [0, 1].map(() => near(new Mesh(this.stringGeometry, this.stringMaterial)));
          this.nocked = near(new Mesh(this.items.model('arrow'), this.handMaterial));
          this.nocked.rotation.set(0, Math.PI, 0); // (its point forward)
        }
        this.grip.add(mesh);
      }
    }
    // Bobbing as you walk, in step with how fast you're really going (eased
    // in and out, never stopping dead); swaying a little behind as you turn
    // and look up or down; and at rest, the slow rise and fall of breathing.
    const cam = this.camera.position, last = (this._handLast ??= { x: cam.x, z: cam.z, yaw: 0, pitch: 0, sway: { x: 0, y: 0 }, pace: 0 });
    const speed = dt > 0 ? Math.min(12, Math.hypot(cam.x - last.x, cam.z - last.z) / dt) : 0;
    last.x = cam.x;
    last.z = cam.z;
    const grounded = this.controls.mode === 'walk' && this.controls.grounded !== false && !this.controls.swimming;
    last.pace += ((grounded ? Math.min(1, speed / 6) : 0) - last.pace) * Math.min(1, dt * 6);
    this.bob = (this.bob ?? 0) + dt * (5 + 1.25 * Math.min(speed, 8)) * (last.pace > 0.02 ? 1 : 0);
    const fwd = this.camera.getWorldDirection(handDir), yaw = Math.atan2(fwd.x, fwd.z), pitch = Math.asin(Math.max(-1, Math.min(1, fwd.y)));
    let dyaw = yaw - last.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    const dpitch = pitch - last.pitch;
    last.yaw = yaw;
    last.pitch = pitch;
    const k = Math.min(1, dt * 9);
    last.sway.x += (Math.max(-0.06, Math.min(0.06, dyaw * 0.9)) - last.sway.x) * k; // (it lags behind as you turn)
    last.sway.y += (Math.max(-0.05, Math.min(0.05, -dpitch * 0.9)) - last.sway.y) * k;
    const low = this.controls.crouch ? 0.03 : 0;
    const heavy = id === 'log' ? 0.05 : 0;
    const amp = last.pace * (0.6 + 0.6 * Math.min(1, speed / 7)), breathe = Math.sin((this.time ?? 0) * 1.7) * 0.004 * (1 - last.pace);
    this.hand.position.set(
      0.3 + Math.sin(this.bob) * 0.022 * amp + last.sway.x,
      -0.33 - Math.abs(Math.cos(this.bob)) * (0.028 + heavy) * amp - low + breathe + last.sway.y,
      -0.62 + Math.abs(Math.cos(this.bob)) * 0.01 * amp,
    );
    // Resting pose, and the swing on top of it.
    let rx = AXES[id] || PICKS[id] ? -0.25 : 0, ry = 0, rz = AXES[id] || PICKS[id] ? 0.12 : 0, px = 0, py = 0, pz = 0;
    const a = this.anim;
    if (a) {
      a.t += dt;
      const u = Math.min(1, a.t / a.duration);
      if (a.kind === 'chop') {
        // Wound up back over the shoulder (a beat at the top), a hard
        // stroke down and across; biting into the wood with a jolt, it
        // sticks a moment, and is worked free and brought back.
        const back = a.bite ? 0.74 : 0.58;
        let lift;
        if (u < 0.42) lift = Math.sin((u / 0.42) * Math.PI / 2);
        else if (u < 0.5) lift = 1 + 0.06 * Math.sin(((u - 0.42) / 0.08) * Math.PI);
        else if (u < 0.58) lift = 1 - ((u - 0.5) / 0.08) * 1.9;
        else if (u < back) lift = -0.9 + 0.05 * Math.sin((u - 0.58) * 120) * ((back - u) / 0.16);
        else lift = -0.9 * (1 - (u - back) / (1 - back));
        rx += lift * 1.2;
        rz += lift * -0.35;
        ry += Math.min(0, lift) * 0.25; // (across you)
        px -= Math.min(0, lift) * 0.06;
        py += Math.max(0, lift) * 0.14;
        pz += Math.max(0, lift) * 0.12;
      } else if (a.kind === 'dig') {
        // A stroke of the shovel (or pick, into the ground): driven down and
        // in, the load levered up, and swung off to the side.
        if (u < 0.35) {
          const e = u / 0.35;
          rx -= e * 0.5;
          py -= e * 0.16;
          pz -= e * 0.14;
        } else if (u < 0.7) {
          const e = (u - 0.35) / 0.35;
          rx += -0.5 + e * 0.95;
          py += -0.16 + e * 0.24;
          pz -= 0.14 * (1 - e);
          rz += e * 0.35;
          px += e * 0.08;
        } else {
          const e = (u - 0.7) / 0.3;
          rx += 0.45 * (1 - e);
          py += 0.08 * (1 - e);
          rz += 0.35 * (1 - e);
          px += 0.08 * (1 - e);
        }
      } else if (a.kind === 'thrust' || a.kind === 'throw') {
        const out = u < 0.3 ? -u / 0.3 * 0.12 : u < 0.5 ? -0.12 + ((u - 0.3) / 0.2) * 0.5 : 0.38 * (1 - (u - 0.5) / 0.5);
        pz -= out;
        if (a.kind === 'throw') py += out * 0.4;
      } else if (a.kind === 'cast') {
        rx += u < 0.4 ? (u / 0.4) * 0.9 : 0.9 - ((u - 0.4) / 0.6) * 1.3;
      } else if (a.kind === 'loose') {
        // (The string snapping forward, the bow jumping in your hand.)
        rx += Math.sin(u * Math.PI) * 0.12;
        pz -= Math.sin(u * Math.PI) * 0.03;
      } else if (a.kind === 'kick') {
        rx -= Math.sin(u * Math.PI) * 0.25;
        pz += Math.sin(u * Math.PI) * 0.06;
      } else py += Math.sin(u * Math.PI) * 0.08;
      if (u >= 1) this.anim = null;
    }
    if (BOWS.has(id) && this.bowString) {
      // Drawing: the bow brought up in front of you and stood upright, the
      // arrow on the string and pulled back to your cheek; held at full
      // draw, your arm starts to tremble.
      const held = this.drawing ? this.time - this.drawing.since : 0;
      const draw = Math.min(1, held / drawTime(id)), e = draw * draw * (3 - 2 * draw);
      px -= 0.25 * e; // (just left of your aim, the arrow pointing at it)
      py += 0.06 * e;
      pz += 0.03 * e;
      rz -= 0.22 * e;
      if (held > 0.9) {
        const shake = Math.min(0.012, 0.002 + (held - 0.9) * 0.004);
        px += Math.sin(this.time * 23) * shake;
        py += Math.sin(this.time * 31 + 1) * shake * 0.8;
      }
      const nock = 0.055 + 0.42 * e;
      for (const [k, m] of this.bowString.entries()) {
        const ty = (k ? -0.375 : 0.375) * (id === 'longbow' ? 1.35 : 1);
        v.set(0, -ty, nock - 0.048);
        m.position.set(0, ty, 0.048);
        m.scale.set(1, v.length(), 1);
        m.quaternion.setFromUnitVectors(UP, v.normalize());
      }
      this.nocked.visible = !!this.drawing;
      this.nocked.position.set(0.02, 0, nock - 0.375);
    }
    if (this.winding && id === 'crossbow') (rx += 0.7 * Math.min(1, this.winding.t * 4)), (py -= 0.08), (pz += 0.04 * Math.sin(this.winding.t * 14));
    this.grip.rotation.set(rx, ry, rz);
    this.grip.position.set(px, py, pz);
    this.#swimArms(dt, !!this.anim);
    this.#gliderView(dt);
    if (TORCHES.has(this.heldId)) {
      const f = 0.85 + 0.15 * Math.sin(this.time * 17) * Math.sin(this.time * 7);
      this.handFlameFx.update(this.time, f);
    }
    // The jolt of being hit.
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.5);
      this.hand.position.x += Math.sin(this.time * 40) * 0.04 * this.shake;
      this.hand.position.y -= 0.08 * this.shake;
    }
  }

  /**
   * The light the hunters (wolves, bears, a cougar) won't come into: lit
   * campfires and furnaces, lit torches, a torch in your hand. [{ x, z, r }]
   */
  /** A campfire with meat or fish cooking on it, near you: its smell carries (see Wildlife). { x, z } or null. */
  cooking() {
    const cam = this.camera.position;
    for (const s of this.structures.list) {
      if (s.type !== 'campfire' || !s.lit || !s.jobs?.length || Math.hypot(s.x - cam.x, s.z - cam.z) > 80) continue;
      if (s.jobs.some((j) => !j.done && MEATS.includes(j.stack?.id))) return { x: s.x, z: s.z };
    }
    return null;
  }

  fearLights() {
    const out = [];
    for (const s of this.structures.list) if (s.lit) out.push({ x: s.x, y: s.y, z: s.z, r: s.type === 'furnace' ? 7 : 10 });
    for (const t of this.torches?.torches ?? []) if (t.lit) out.push({ x: t.point.x, y: t.point.y, z: t.point.z, r: 7 });
    const held = this.inventory.slots[this.hotbar?.index ?? 0];
    if (TORCHES.has(held?.id) && this.walking && this.survival.alive) out.push({ x: this.camera.position.x, z: this.camera.position.z, r: 8 });
    return out;
  }

  // A carcass big enough to want dragging (a deer and up): not carried on your back.
  #draggable(a) {
    return !!a && !a.alive && !a.gone && ['large', 'huge'].includes(this.wildlife.bulkOf?.(a.kind));
  }

  /** How much a dragged carcass slows you (0..1 of your speed). */
  get dragSlow() {
    const a = this.dragging;
    return a ? (this.wildlife.bulkOf?.(a.kind) === 'huge' ? 0.35 : 0.55) : 1;
  }

  /** The food at your camp a bear might come for in the night: chests with food in them, racks with meat on. */
  caches() {
    const out = this.structures.list
      .filter((s) => (s.type === 'chest' && s.contents.slots.some((st) => st && ITEMS[st.id].food)) || ((s.type === 'dryingRack' || s.type === 'smokingRack') && s.jobs.length))
      .map((s) => ({ x: s.x, z: s.z, s }));
    // (And food left lying out on the ground: meat, fish, fruit, a carcass's worth: the smell carries.)
    const seen = [];
    for (const d of this.items.drops ?? []) {
      if (!ITEMS[d.stack?.id]?.food || seen.some((c) => Math.abs(c.x - d.x) < 6 && Math.abs(c.z - d.z) < 6)) continue;
      const c = { x: d.x, z: d.z, ground: true };
      seen.push(c);
      out.push(c);
    }
    return out;
  }

  /** Raiders at your walls: the nearest shut door or gate within a few metres forced open. Returns whether one gave. */
  forceDoor(x, z, kind) {
    let best = null, bd = 7;
    for (const s of this.structures.list) {
      if (s.open || !this.structures.isDoorLike?.(s)) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < bd) (bd = d), (best = s);
    }
    if (!best) return false;
    this.structures.toggle(best);
    this.dirty = true;
    if (Math.hypot(best.x - this.camera.position.x, best.z - this.camera.position.z) < 80) this.hotbar?.flash(`Something has forced your ${ITEMS[best.type]?.name.toLowerCase() ?? 'door'} open!`);
    return true;
  }

  /** A bear gets into one: the food's gone. Returns whether there was any. */
  raid(c) {
    const s = c.s;
    let took = false;
    if (c.ground) {
      // (The food left out: eaten where it lay, what it couldn't eat scattered.)
      for (const d of [...(this.items.drops ?? [])]) {
        if (!ITEMS[d.stack?.id]?.food || Math.hypot(d.x - c.x, d.z - c.z) > 6) continue;
        this.items.removeDrop(d.uid);
        took = true;
      }
      if (took) this.raided = { x: c.x, z: c.z, what: 'the food you left out' };
    } else if (s.type === 'chest') {
      s.contents.slots.forEach((st, k) => {
        if (st && ITEMS[st.id].food) (s.contents.slots[k] = null), (took = true);
      });
      if (took) s.contents.changed?.(), (this.raided = { x: s.x, z: s.z, what: 'a chest' });
    } else if (s.jobs?.length) (s.jobs.length = 0), (took = true), this.structures.onChange?.(), (this.raided = { x: s.x, z: s.z, what: 'the meat on the rack' });
    if (took) {
      this.dirty = true;
      if (Math.hypot(c.x - this.camera.position.x, c.z - this.camera.position.z) < 60) {
        this.sound?.call('crash', 0, 0.6);
        this.hotbar?.flash('Something is into your stores!');
        this.raided = null;
      } else this.raided.seen = false; // (found when you come back by: see #checkRaided)
    }
    return took;
  }

  // --- Landmarks ---------------------------------------------------------------------

  /** A landmark's site from its key ("kind:i,k"), or null. */
  #landmarkSite(key) {
    const [kind, cell] = key.split(':'), [i, k] = (cell ?? '').split(',').map(Number);
    return LANDMARKS[kind] ? this.generator().landmarks.site(kind, i, k) : null;
  }

  /**
   * At a landmark for the first time: on your map, an achievement (the
   * first of its kind), what it holds for whoever finds it (laid out round
   * you), and what being there does (a stone arch or a spire's view: the
   * land round about on your map; the standing stones: where the other
   * landmarks are).
   */
  // Your journal's pages (see Hud.renderJournal): places, creatures, landmarks.
  #journalPage() {
    const kinds = Object.keys(NAMES).filter((k) => !['wolfPup', 'songbird'].includes(k));
    const found = [...this.landmarksFound].map((k) => k.split(':')[0]).filter((k) => LANDMARKS[k]);
    return {
      places: [...this.journal.places].sort((a, b) => a[1] - b[1]),
      animals: [...this.journal.animals].sort((a, b) => a[1] - b[1]).map(([k, day]) => [NAMES[k][0].toUpperCase() + NAMES[k].slice(1), day]),
      animalsOf: kinds.length,
      landmarks: [...new Set(found)].map((k) => [LANDMARKS[k].name, LANDMARKS[k].what]),
      landmarksOf: FOUND_KINDS.length,
    };
  }

  discoverLandmark(site) {
    if (LANDMARKS[site.kind]?.hidden || this.landmarksFound.has(site.key)) return;
    this.landmarksFound.add(site.key);
    this.dirty = true;
    const L = LANDMARKS[site.kind];
    this.hud.toast(`${L.name}. ${L.what}`);
    this.sound?.call('craft', 0, 0.5);
    this.#achieve(`lm_${site.kind}`);
    const kinds = new Set([...this.landmarksFound].map((k) => k.split(':')[0]));
    if (FOUND_KINDS.every((k) => kinds.has(k))) this.#achieve('landmarks');
    const GIFTS = {
      elderTree: [['honey', 3], ['apple', 4]], stoneArch: [['flint', 4]], crystalLake: [['crystal', 4]],
      standingStones: [['oldMap', 1]], sunkenForest: [['iron', 4]], petrifiedLog: [['flint', 6], ['crystal', 1]], boneField: [['arrow', 10], ['oldMap', 1]],
      hotPools: [['salt', 5]], greatSinkhole: [['coal', 4], ['guano', 3]],
    };
    const p = this.camera.position, y = p.y - this.controls.eyeHeight + 0.5;
    (GIFTS[site.kind] ?? []).forEach(([id, n], j) => this.items.drop(Inventory.stack(id, n), p.x + Math.cos(j * 2.1 + 0.5) * 1.6, y, p.z + Math.sin(j * 2.1 + 0.5) * 1.6));
    // (The view from it: the land for 1.2 km round marked out on your map.)
    if (site.kind === 'stoneArch') this.#revealAround(site.x, site.z, 1200);
    if (site.kind === 'standingStones') {
      // (The nearest of every other kind within 6 km, marked as roughly
      // where: looked for a square of land at a time, a frame at a time.)
      const queue = [];
      for (const kind of FOUND_KINDS) {
        const C = LANDMARKS[kind].cell, R = 6000;
        for (let k = Math.floor((site.z - R) / C); k <= Math.floor((site.z + R) / C); k++) for (let i = Math.floor((site.x - R) / C); i <= Math.floor((site.x + R) / C); i++) queue.push([kind, i, k]);
      }
      this.hinting = { site, queue, best: {} };
      this.hotbar?.flash('The stones are set to the old places: they will be marked on your map (B)');
    }
  }

  // (The standing stones' hints, worked out a square at a time.)
  #hintStep() {
    const h = this.hinting;
    if (!h) return;
    const g = this.generator().landmarks;
    for (let n = 0; n < 2 && h.queue.length; n++) {
      const [kind, i, k] = h.queue.pop(), s = g.site(kind, i, k);
      if (!s || this.landmarksFound.has(s.key)) continue;
      const d = Math.hypot(s.x - h.site.x, s.z - h.site.z);
      if (d < 6000 && (!h.best[kind] || d < h.best[kind].d)) h.best[kind] = { key: s.key, d };
    }
    if (h.queue.length) return;
    for (const b of Object.values(h.best)) this.landmarkHints.add(b.key);
    this.hinting = null;
    this.dirty = true;
    this.hotbar?.flash(`The stones showed you ${Object.keys(h.best).length} places: they're on your map (B)`);
  }

  /** In an old mine's workings (see MineProps): the first time, a word and an achievement. */
  inMine(id) {
    if ((this.minesSeen ??= new Set()).has(id)) return;
    this.minesSeen.add(id);
    this.hotbar?.flash('Old mine workings: timbered galleries, rails, an ore cart. Mind the rotten props');
    this.#achieve('mine');
  }

  /** Found by someone else, online: on your map too (what it held was theirs to take). */
  landmarkShared(key) {
    if (this.landmarksFound.has(key)) return;
    this.landmarksFound.add(key);
    this.dirty = true;
    const site = this.#landmarkSite(key);
    if (site) this.hotbar?.flash(`Another found ${LANDMARKS[site.kind].name}: it's on your map`);
  }

  /** The landmarks for the map: those found, and those the stones showed (or, testing, all near). */
  landmarksForMap(x, z, r) {
    if (this.mode === 'testing') {
      // (Testing: every one on the map, worked out a few squares of land each time it's drawn, nearest first.)
      const { sites, more } = this.generator().landmarks.survey(x, z, Math.min(r, 16000), 3);
      this.landmarkMore = more;
      return sites.filter((s) => !LANDMARKS[s.kind].hidden).map((s) => ({ ...s, name: LANDMARKS[s.kind].name, found: true }));
    }
    const out = [];
    for (const key of this.landmarksFound) {
      const s = this.#landmarkSite(key);
      if (s) out.push({ ...s, name: LANDMARKS[s.kind].name, found: true });
    }
    for (const key of this.landmarkHints) {
      if (this.landmarksFound.has(key)) continue;
      const s = this.#landmarkSite(key);
      if (s) out.push({ ...s, name: `${LANDMARKS[s.kind].name}?`, found: false });
    }
    return out;
  }

  #revealAround(x, z, r) {
    const C = this.config.chunkSize ?? 128;
    this.exploredVersion = (this.exploredVersion ?? 0) + 1;
    for (let cz = Math.floor((z - r) / C); cz <= Math.floor((z + r) / C); cz++) {
      for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++) if (Math.hypot((cx + 0.5) * C - x, (cz + 0.5) * C - z) < r) this.explored.add(`${cx},${cz}`);
    }
    this.hotbar?.flash('From up here you see the land for a long way round: it\'s on your map (B)');
  }

  /**
   * A chest in a ruin (see RuinLayer): set there, full of what was left,
   * the first time you come near it; there for good after (opened or not).
   */
  ruinChest(c) {
    if (c.mural) {
      // A mural painted on one of a ruin's walls (see RuinLayer's muralOn, #readMural).
      if (this.ruinChests.has(c.key) || this.structures.list.some((s) => s.ruinKey === c.key)) return;
      this.ruinChests.add(c.key);
      // (An older world's: its mural stood by one of the place's chests; now it's on the wall, read or not as it was.)
      const site = String(c.key).slice(0, -':mural'.length);
      let read = null;
      for (const o of this.structures.list.filter((s) => s.type === 'mural' && String(s.ruinKey).startsWith(`mural:${site}:`))) (read ??= o.read ?? null), this.structures.remove(o);
      const m = this.structures.build({ type: 'mural', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { ruinKey: c.key });
      m.ruinKey = c.key;
      if (read) m.read = read;
      this.dirty = true;
      return;
    }
    if (c.crown) {
      // The last king's crown, still on his head (until you take it).
      if (!this.crownTaken && !this.crownOut) {
        this.crownOut = true;
        const d = this.items.drop(Inventory.stack('kingsCrown', 1), c.x, c.y, c.z, { turn: c.rot });
        d.settled = d.stuck = true;
      }
      return;
    }
    if (c.loot) {
      // (A chest with set contents: the Keep's library and chapel.)
      if (this.ruinChests.has(c.key) || this.structures.list.some((s) => s.ruinKey === c.key)) return;
      this.ruinChests.add(c.key);
      const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents: c.loot.map(([id, n]) => Inventory.stack(id, n)), ruinKey: c.key });
      s.ruinKey = c.key;
      this.dirty = true;
      return;
    }
    if (this.ruinChests.has(c.key) || this.structures.list.some((s) => s.ruinKey === c.key)) return;
    this.ruinChests.add(c.key);
    // (What's in it rolled from the world and the chest's place: the same for everyone, online.)
    let h = 2166136261;
    for (const ch of String(c.key)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const rand = mulberry32(h >>> 0);
    if (c.altar) {
      // The Royal Keep's altar (see #offer).
      const s = this.structures.build({ type: 'keepAltar', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { ruinKey: c.key, offered: [] });
      s.ruinKey = c.key;
      this.dirty = true;
      return;
    }
    if (c.city) {
      // A strongroom of the drowned city: its people's gold, pearls, old blades and a map.
      const contents = [];
      const roll = (id, lo, hi, chance) => rand() < chance && contents.push(Inventory.stack(id, lo + Math.floor(rand() * (hi - lo + 1))));
      roll('goldBar', 2, 5, 0.9);
      roll('pearl', 2, 6, 0.8);
      roll('crystal', 1, 3, 0.5);
      roll('oldSword', 1, 1, 0.5);
      roll('oldMap', 1, 1, 0.5);
      roll('steelBar', 1, 3, 0.4);
      roll('seashell', 3, 8, 0.6);
      roll('lantern', 1, 1, 0.3);
      if (!contents.length) contents.push(Inventory.stack('goldBar', 2));
      const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents: contents.slice(0, 10), ruinKey: c.key });
      s.ruinKey = c.key;
      this.dirty = true;
      this.#achieve('sunkenCity');
      return;
    }
    if (c.wreck) {
      // A wrecked ship's sea chest: rope, iron, a cutlass, salted stores, a little gold.
      const contents = [];
      const roll = (id, lo, hi, chance) => rand() < chance && contents.push(Inventory.stack(id, lo + Math.floor(rand() * (hi - lo + 1))));
      roll('rope', 2, 5, 0.9);
      roll('ironBar', 1, 3, 0.7);
      roll('saltedFish', 2, 4, 0.6);
      roll('salt', 2, 5, 0.6);
      roll('goldBar', 1, 2, 0.35);
      roll('oldSword', 1, 1, 0.3);
      roll('oldMap', 1, 1, 0.4);
      roll('deerSkin', 1, 3, 0.4);
      roll('pot', 1, 1, 0.3);
      roll('coalTorch', 2, 4, 0.4);
      // (One gone down out at sea, untouched all these years: richer.)
      if (c.sunken) roll('goldBar', 1, 3, 0.7), roll('pearl', 1, 3, 0.5), roll('seashell', 2, 5, 0.6);
      if (!contents.length) contents.push(Inventory.stack('rope', 3));
      const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents: contents.slice(0, 10), ruinKey: c.key });
      s.ruinKey = c.key;
      this.dirty = true;
      return;
    }
    if (c.mine) {
      // An old miner's chest at the far end of the workings: his tools, his
      // ore, his lamp oil long gone.
      this.#achieve('mine');
      const contents = [];
      const roll = (id, lo, hi, chance) => rand() < chance && contents.push(Inventory.stack(id, lo + Math.floor(rand() * (hi - lo + 1))));
      roll('steelPickaxe', 1, 1, 0.5);
      roll('iron', 3, 6, 0.9);
      roll('coal', 3, 8, 0.8);
      roll('mountainOre', 2, 4, 0.5);
      roll('goldOre', 1, 3, 0.35);
      roll('coalTorch', 3, 6, 0.7);
      roll('rope', 2, 4, 0.6);
      roll('climbingPicks', 1, 1, 0.25);
      roll('lantern', 1, 1, 0.3);
      roll('crystal', 1, 3, 0.3);
      if (!contents.length) contents.push(Inventory.stack('iron', 4));
      const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents: contents.slice(0, 10), ruinKey: c.key });
      s.ruinKey = c.key;
      this.dirty = true;
      return;
    }
    if (c.heart) {
      // The heart of the Royal Keep: the best of everything.
      const contents = [['goldBar', 6], ['steelBar', 6], ['oldSword', 1], ['crystal', 6], ['forgedPickaxe', 1], ['steelArmour', 1], ['smokedMeat', 6], ['coalTorch', 6]].map(([id, n]) => Inventory.stack(id, n));
      const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents, ruinKey: c.key });
      s.ruinKey = c.key;
      this.dirty = true;
      return;
    }
    const contents = [];
    const room = (st) => contents.length < 10 && contents.push(st);
    for (const [id, lo, hi, chance] of RUIN_LOOT) if (rand() < chance * (c.best ? 1.4 : 1)) room(Inventory.stack(id, lo + Math.floor(rand() * (hi - lo + 1))));
    for (const [id, low, best] of RUIN_RARE) if (rand() < (c.best ? best : low)) room(Inventory.stack(id, 1));
    if (!contents.length) room(Inventory.stack('arrow', 5));
    const s = this.structures.build({ type: 'chest', x: c.x, y: c.y, z: c.z, rot: c.rot, tilt: null }, { contents, ruinKey: c.key });
    s.ruinKey = c.key;
    // (The murals: on the old places' walls now, see the `mural` ones above.)
    this.dirty = true;
  }

  /**
   * A mural in a ruin: a great beast painted on the old stone, and the land
   * round where it roams. Its territory marked on your map (a ring where it
   * roams: not the very spot), the nearest of them not marked yet that's
   * still about.
   */
  #readMural(s) {
    if (s.read) return this.hotbar?.flash(`The mural of ${s.read}: its ground is marked on your map (B)`);
    const lairs = (this.wildlife.lairsNear?.(s.x, s.z, 9000) ?? []).filter((l) => !l.down && !this.territories.some((t) => t.key === l.key));
    if (!lairs.length) return this.hotbar?.flash('The paint is too faded to make out any more');
    lairs.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
    const l = lairs[0];
    this.#markTerritory(l);
    s.read = l.name;
    const d = Math.hypot(l.x - s.x, l.z - s.z);
    this.sound?.call('pickup', 0, 0.4);
    this.dirty = true;
    return this.hotbar?.flash(`A mural of ${l.name}, and the land where it roams, ${d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`} off: marked on your map (B)`);
  }

  /** A great beast's territory marked on the map: a ring some 450 m across round its lair (not centred on it). */
  #markTerritory(l) {
    if (this.territories.some((t) => t.key === l.key)) return;
    const a = hashOf(l.x * 0.13 + l.z * 0.29) * Math.PI * 2, r = 230;
    this.territories.push({ key: l.key, name: l.name, x: Math.round(l.x + Math.cos(a) * r * 0.45), z: Math.round(l.z + Math.sin(a) * r * 0.45), r });
  }

  /** Come among the signs of a great beast's ground (see Wildlife.onTerritory): word of it, and its ground on the map. */
  enterTerritory(l) {
    if (this.mode === 'creative') return;
    this.#markTerritory(l);
    this.dirty = true;
    this.hud.toast?.(`The ground of ${l.name}`);
    this.hotbar?.flash('Old bones, torn fur, the earth churned: something very big hunts here');
  }

  /**
   * At the Royal Keep's altar: every trophy you carry that's still wanted is
   * set in its socket. With the last of them, the sealed gate opens.
   */
  #offer(s) {
    if (s.offered.length >= RELICS.length) return this.hotbar?.flash('Every socket is filled: the heart of the Keep is yours');
    const given = RELICS.filter((id) => !s.offered.includes(id) && this.inventory.count(id) > 0);
    for (const id of given) {
      this.inventory.remove(id, 1);
      s.offered.push(id);
    }
    this.structures.showOffered(s);
    this.dirty = true;
    const missing = RELICS.filter((id) => !s.offered.includes(id));
    if (!given.length) return this.hotbar?.flash(`It wants the trophies of the great beasts. Still wanted: ${missing.map((id) => ITEMS[id].name).join(', ')}`);
    this.sound?.call('craft', 0, 0.6);
    if (missing.length) return this.hotbar?.flash(`Set in the altar: ${given.map((id) => ITEMS[id].name).join(', ')}. ${missing.length} still wanted`);
    // The last: the stones blaze up, and out of the altar's foot, the heart of the Keep.
    this.keep.open = true;
    this.onKeep?.(true);
    this.sound?.call('treefall', 0, 1);
    const bx = Math.cos(s.rot), bz = -Math.sin(s.rot);
    this.ruinChest({ key: 'keep:heart', heart: true, x: s.x + bx * 1.8, y: s.y, z: s.z + bz * 1.8, rot: s.rot });
    this.hud.toast('The heart of the Royal Keep');
    this.#won();
    return this.hotbar?.flash('The stones blaze up one by one, and a chest rises beside the altar');
  }

  // Every trophy set at the top of the Royal Keep: the end of the long road (play goes on).
  #won() {
    if (this.keep.won) return;
    this.keep.won = true;
    this.dirty = true;
    this.hud.won?.({ days: Math.floor(this.age ?? 0), bosses: Object.keys(this.wildlife.bossDeaths ?? {}).length });
    this.hud.onWonClose = () => this.#menu(this.hud.busy);
  }

  // An old map: it shows where the nearest ruin you've not been to lies.
  #readMap(i) {
    const p = this.camera.position;
    const sites = (this.ruinsNear?.(p.x, p.z, 2500) ?? []).filter((r) => !r.keep && !this.ruinsSeen.has(r.key) && Math.hypot(r.x - p.x, r.z - p.z) > 40);
    if (!sites.length) return this.hotbar?.flash('The map is too faded to make out');
    sites.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const r = sites[0], d = Math.hypot(r.x - p.x, r.z - p.z);
    const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
    const a = Math.atan2(r.x - p.x, -(r.z - p.z));
    const way = dirs[Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
    this.waypoint = { x: r.x, z: r.z, key: r.key };
    this.inventory.take(i);
    this.cooldown = 0.6;
    this.sound?.call('pickup', 0, 0.4);
    this.dirty = true;
    // And in its corner, in another hand, where the Royal Keep lies: rough
    // at first, closer with every old map read.
    const keep = this.keepAt?.();
    let more = '';
    if (keep && !this.keep.open) {
      this.keep.clues = (this.keep.clues ?? 0) + 1;
      const r2 = [700, 300, 0][Math.min(2, this.keep.clues - 1)], a2 = hashOf(this.keep.clues) * Math.PI * 2;
      this.keep.mark = { x: keep.x + Math.cos(a2) * r2 * 0.6, z: keep.z + Math.sin(a2) * r2 * 0.6, r: r2 };
      more = r2 ? ` In its corner, in an older hand, the Royal Keep, somewhere within ${r2} m of a mark` : ' In its corner, the Royal Keep, marked plain';
    }
    return this.hotbar?.flash(`The map marks ruins ${d > 1000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 10) * 10} m`} to the ${way} (on your map).${more}`);
  }

  /** How near the nearest lit fire is (for its crackle). */
  fireNear() {
    return this.structures.nearestFire(this.camera.position.x, this.camera.position.z);
  }
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
