import { BufferAttribute, CylinderGeometry, BoxGeometry, Color, Matrix4 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as A from '../wildlife/models.js';

// A gold statue of a great beast you've brought down: the beast itself, cast
// in gold a third of its size, standing on a dark stone plinth.

const MAKERS = { grizzly: A.grizzly, wolf: A.wolf, cougar: A.cougar, moose: A.moose, bison: A.bison, crocodile: A.crocodile, lion: A.lion, tiger: A.tiger, snake: A.snake, boar: A.boar };
const GOLD = new Color(0xe8b830), GOLD_DARK = new Color(0x9a6a10), STONE = new Color(0x3a3634);

// (Just position, normal and a colour: every piece alike, to merge.)
function plain(g, colour) {
  g = g.index ? g.toNonIndexed() : g.clone();
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count, c = new Float32Array(n * 3), old = g.attributes.color;
  for (let k = 0; k < n; k++) {
    // (Gold, darker where the beast's own coat was dark: its markings still show in the casting.)
    let col = colour;
    if (old && colour === GOLD) {
      const lum = 0.3 * old.getX(k) + 0.59 * old.getY(k) + 0.11 * old.getZ(k);
      col = GOLD_DARK.clone().lerp(GOLD, Math.min(1, 0.35 + lum * 1.4));
    }
    c[k * 3] = col.r;
    c[k * 3 + 1] = col.g;
    c[k * 3 + 2] = col.b;
  }
  g.setAttribute('color', new BufferAttribute(c, 3));
  return g;
}

/** The statue of a beast of `kind` (as in Wildlife's BOSSES), its plinth's foot at the origin. */
export function goldStatueModel(kind = 'grizzly') {
  const parts = [plain(new CylinderGeometry(0.42, 0.48, 0.5, 8).translate(0, 0.25, 0), STONE), plain(new BoxGeometry(0.7, 0.06, 0.7).translate(0, 0.53, 0), STONE)];
  const scale = 0.34, lift = 0.56;
  try {
    const m = (MAKERS[kind] ?? A.grizzly)();
    const beast = [];
    if (m.body) beast.push(plain(m.body, GOLD));
    if (m.head) beast.push(plain(m.head, GOLD).translate(...(m.headPivot ?? [0, 0, 0])));
    if (m.antlers) beast.push(plain(m.antlers, GOLD).translate(...(m.headPivot ?? [0, 0, 0])));
    if (m.legs && m.fore && m.hind) {
      m.legs.forEach(([x, y, z], k) => {
        const l = k < 2 ? m.fore : m.hind;
        if (l.upper) beast.push(plain(l.upper, GOLD).translate(x, y, z));
        if (l.lower) beast.push(plain(l.lower, GOLD).translate(x, y - l.l1, z));
      });
    }
    for (const g of beast) parts.push(g.scale(scale, scale, scale).translate(0, lift, 0));
    if (m.segment) {
      // (A serpent: coiled up on the plinth, its head reared up out of the coil.)
      const S = 2.6, n = 26, mat = new Matrix4();
      for (let k = 0; k < n; k++) {
        const a = k * 0.42, r = 0.27 - k * 0.0075, y = lift + k * 0.006;
        const seg = plain(m.segment, GOLD).applyMatrix4(mat.makeScale(S, S, S)).applyMatrix4(mat.makeRotationY(-a)).translate(Math.cos(a) * r, y, Math.sin(a) * r);
        parts.push(seg);
      }
      if (m.rattle) parts.push(plain(m.rattle, GOLD).applyMatrix4(mat.makeScale(S, S, S)).translate(0.27, lift, -0.12));
      parts.push(plain(m.head, GOLD).applyMatrix4(mat.makeScale(S, S, S)).applyMatrix4(mat.makeRotationX(-0.3)).translate(0, lift + 0.32, 0.02));
      parts.push(plain(new CylinderGeometry(0.05, 0.07, 0.32, 6), GOLD).translate(0, lift + 0.17, -0.02)); // (the reared neck)
    }
  } catch {
    // (A beast whose model won't come apart: a gold block on the plinth, at least.)
    parts.push(plain(new BoxGeometry(0.4, 0.3, 0.6).translate(0, lift + 0.15, 0), GOLD));
  }
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  return g;
}
