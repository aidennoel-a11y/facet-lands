// The first week's guidance: the first steps of a life, one at a time
// (each taught by doing it, not by reading), and three ambitions for each
// life, each with a reward. See docs/gameplay-review.md (holes 1 and 7).
//
// Every check takes `g`, the game, and looks at how things stand: what you
// carry, what you've built, your numbers this life (Stats) and your
// achievements (Progress).

const carry = (g, ...ids) => ids.some((id) => g.inventory.count(id) > 0);
const built = (g, test) => g.structures.list.some(test);
const life = (g, id) => g.stats.life[id] ?? 0;
const did = (g, id) => g.record.done.has(id);
const AXES = ['axe', 'bronzeAxe', 'steelAxe', 'forgedAxe'];
const FOOD = /^(cooked|smoked|dried|roast|baked)/;

/** The first steps, in order: what to do next, shown until it's done. */
export const STEPS = [
  { text: 'Pick up sticks and small rocks (Q)', done: (g) => (carry(g, 'stick') && carry(g, 'rock', 'flint')) || carry(g, ...AXES) },
  { text: 'Make a stone axe (Tab to craft)', done: (g) => carry(g, ...AXES) || life(g, 'trees') > 0 },
  { text: 'Fell a tree with your axe (hold the left button)', done: (g) => life(g, 'trees') > 0 || carry(g, 'log') },
  { text: 'Build a campfire and light it before dark', done: (g) => built(g, (s) => s.type === 'campfire') },
  { text: 'Cook something on the fire: meat, fish or roots', done: (g) => g.inventory.slots.some((s) => s && FOOD.test(s.id)) || did(g, 'hunt') },
  { text: 'Build a shelter: a lean-to, or walls and a roof', done: (g) => did(g, 'shelter') || built(g, (s) => s.type === 'leanTo' || /[rR]oof$/.test(s.type)) },
  { text: 'Make a bed and sleep through a night', done: (g) => life(g, 'nights') > 0 },
  { text: 'Make a chest and keep your food in it: after a few days, beasts may come for it at night', done: (g) => built(g, (s) => s.type === 'chest' && !s.ruinKey) },
  { text: 'Find an old ruin: its murals show where the great beasts roam', done: (g) => (g.ruinsSeen?.size ?? 0) > 0 || g.territories.length > 0 },
  { text: 'Read a mural (Q) to mark a great beast\'s ground on your map (B)', done: (g) => g.territories.length > 0 || did(g, 'boss') },
  { text: 'Bring down the great beasts: their trophies open the Royal Keep', done: (g) => did(g, 'boss') },
];

/** Ambitions: three of these for each life (rolled when it begins), each with a reward. */
export const AMBITIONS = [
  { id: 'fish5', text: 'Catch five fish', done: (g) => life(g, 'fish') >= 5, reward: [['cookedMeat', 4]] },
  { id: 'trees20', text: 'Fell twenty trees', done: (g) => life(g, 'trees') >= 20, reward: [['copperBar', 2]] },
  { id: 'day10', text: 'Live to see day ten', done: (g) => g.age >= 9, reward: [['salt', 4], ['cookedMeat', 3]] },
  { id: 'walk5', text: 'Walk five kilometres', done: (g) => life(g, 'walked') >= 5000, reward: [['torch', 3]] },
  { id: 'horse', text: 'Tame a wild horse', done: (g) => did(g, 'horse'), reward: [['bronzeBar', 2]] },
  { id: 'honey', text: 'Take wild honey', done: (g) => did(g, 'honey'), reward: [['arrow', 10]] },
  { id: 'harvest', text: 'Harvest a crop you sowed', done: (g) => did(g, 'harvest'), reward: [['salt', 4]] },
  { id: 'cave', text: 'Go deep underground', done: (g) => did(g, 'cave'), reward: [['torch', 4]] },
  { id: 'stone', text: 'Build eight walls of stone', done: (g) => did(g, 'stonehouse'), reward: [['ironBar', 2]] },
  { id: 'landmark', text: 'Find a landmark', done: (g) => (g.landmarksFound?.size ?? 0) > 0, reward: [['arrow', 10]] },
  { id: 'bigGame', text: 'Bring down a bear, a moose or a bison', done: (g) => did(g, 'biggame'), reward: [['salt', 6]] },
  { id: 'iron', text: 'Smelt an iron bar', done: (g) => did(g, 'iron'), reward: [['cookedMeat', 5]] },
  { id: 'ruin', text: 'Find an old ruin', done: (g) => did(g, 'ruin'), reward: [['torch', 3]] },
  { id: 'boss', text: 'Bring down a great beast', done: (g) => did(g, 'boss'), reward: [['ironBar', 4]] },
];

/** Three ambitions for a new life, by its seed: none the same. */
export function rollAmbitions(seed) {
  let h = (seed >>> 0) || 1;
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) ^ Math.imul(h ^ (h >>> 13), 3266489917)), ((h ^= h >>> 16) >>> 0) / 4294967296);
  const pool = AMBITIONS.filter((a) => a.id !== 'boss');
  const out = [];
  while (out.length < 3) {
    const a = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    out.push({ id: a.id, done: false });
  }
  return out;
}

export const ambition = (id) => AMBITIONS.find((a) => a.id === id);
