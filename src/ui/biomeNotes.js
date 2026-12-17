import { ITEMS } from '../survival/items.js';

// The map's notes on each kind of country: what you've seen growing there, living there and
// lying about there, written in as you go (a few times a minute, round where you stand), and
// shown on the big map for the country under the pointer (see BiomeMap). Kept with the world.

const COMMON = new Set(['stick', 'rock', 'log']); // (everywhere: not worth a note)
const NAMES = {
  broadleaf: 'broadleaf trees', bush: 'wild bushes', dryBush: 'dry scrub', cactus: 'saguaro', krummholz: 'mountain pine', jungleCanopy: 'jungle trees', jungleGiant: 'jungle giants',
  junglePalm: 'palms', youngSitka: 'Sitka spruce', sitkaMossy: 'mossy Sitka spruce', cedarMossy: 'mossy cedar', hemlockMossy: 'mossy hemlock', monsoonTree: 'monsoon trees',
  monsoonSal: 'sal trees', monsoonFig: 'fig trees', monsoonFlame: 'flame trees', monsoonMango: 'mango trees', appleTree: 'apple trees', charredSnag: 'burnt snags',
  deadPine: 'dead pines', deadBristlecone: 'dead bristlecones', bristlecone: 'bristlecone pines', cliffVines: 'cliff vines', termiteMound: 'termite mounds', bloomCactus: 'flowering cactus',
  blackBear: 'black bear', mountainGoat: 'mountain goat', bighorn: 'bighorn sheep',
};
// (camelCase to words: "silverBirch" to "silver birch".)
const words = (k) => NAMES[k] ?? k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

export class BiomeNotes {
  constructor() {
    this.notes = new Map(); // label -> { trees: Set, animals: Set, finds: Set, beasts: Set }
  }

  /** What's round you now, written into the notes for the country you're in. */
  record(label, { trees = [], animals = [], finds = [], beasts = [] }) {
    if (!label) return;
    let n = this.notes.get(label);
    if (!n) this.notes.set(label, (n = { trees: new Set(), animals: new Set(), finds: new Set(), beasts: new Set() }));
    for (const t of trees) n.trees.add(t);
    for (const a of animals) n.animals.add(a);
    for (const f of finds) if (!COMMON.has(f) && ITEMS[f]) n.finds.add(f);
    for (const b of beasts) n.beasts.add(b);
  }

  /** The notes for a kind of country, as a few lines of HTML (or a word that you've not been). */
  html(label) {
    const n = this.notes.get(label);
    if (!n) return '<i>Not been here yet: its notes fill in as you travel through it</i>';
    const line = (head, set, name) => (set.size ? `<div><b>${head}</b> ${[...set].map(name).sort().join(', ')}</div>` : '');
    const ores = [...n.finds].filter((f) => ITEMS[f]?.group === 'Materials' || /ore|coal|iron|flint|salt|sulphur|crystal|gold/i.test(f));
    const rest = [...n.finds].filter((f) => !ores.includes(f));
    return (
      line('Grows:', n.trees, words) +
      line('Lives here:', n.animals, words) +
      line('Great beast:', n.beasts, (b) => b) +
      line('Ore and stone:', new Set(ores), (f) => ITEMS[f].name.toLowerCase()) +
      line('To gather:', new Set(rest), (f) => ITEMS[f].name.toLowerCase()) ||
      '<i>Passed through: nothing noted yet</i>'
    );
  }

  toJSON() {
    const out = {};
    for (const [label, n] of this.notes) out[label] = { t: [...n.trees], a: [...n.animals], f: [...n.finds], b: [...n.beasts] };
    return out;
  }

  load(saved) {
    this.notes.clear();
    for (const [label, n] of Object.entries(saved ?? {})) this.record(label, { trees: n.t ?? [], animals: n.a ?? [], finds: n.f ?? [], beasts: n.b ?? [] });
  }
}
