import { createHash } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { defineConfig } from 'vite';

/**
 * A fingerprint of a file and everything of the game's own it's made from
 * (what it imports, and what those do...). What's kept between visits is
 * kept under it: so it lasts from one build of the game to the next as long
 * as the code that made it hasn't changed, and never past that.
 */
function fingerprint(entry) {
  const seen = new Set(), hash = createHash('sha1');
  const visit = (file) => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    const text = readFileSync(file, 'utf8');
    // (Its comments left out: rewording one changes nothing.)
    hash.update(text.replace(/^\s*(\/\/|\*|\/\*).*$/gm, ''));
    for (const [, from] of text.matchAll(/(?:from|import)\s*['"](\.[^'"]+)['"]/g)) visit(resolve(dirname(file), from));
  };
  visit(resolve(import.meta.dirname, entry));
  return hash.digest('hex').slice(0, 12);
}

const define = {
  // (The lie of the land and its rivers, landmarks and caves: see riverStore. And the chunks as the builders make them: see landStore.)
  __RIVERS_ID__: JSON.stringify(fingerprint('src/world/TerrainGenerator.js') + fingerprint('src/config.js')),
  __LAND_ID__: JSON.stringify(fingerprint('src/world/chunkWorker.js')),
};

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1000 }, // three.js alone is ~700 kB
  worker: { format: 'es' }, // the cave worker is an ES module
  define,
});
