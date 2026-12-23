import { minimapPixels } from './minimapPixels.js';
import { paintFog } from './mapFog.js';

/**
 * Top-down, hill-shaded map of the terrain around the camera, drawn
 * straight from the generator (no chunks needed), north up.
 */
export class Minimap {
  constructor(canvas, { samples = 96, metersPerSample = 24 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.samples = samples;
    this.metersPerSample = metersPerSample;

    this.buffer = document.createElement('canvas');
    this.buffer.width = this.buffer.height = samples;
    this.bufferCtx = this.buffer.getContext('2d');
    this.image = this.bufferCtx.createImageData(samples, samples);

    this.center = null; // world x/z the buffer was rendered around
    this.generator = null;
    this.caveMouths = [];
    // (message) => Promise of the pixels: a worker to draw the map in (see ChunkManager.task).
    this.worker = null;
    this.pending = false;
  }

  invalidate() {
    this.center = null;
    this.pending = false;
  }

  /**
   * Redraws the map around (cx, cz): in a worker if one's offered (the
   * old picture stays up, shifted, until the new one's ready), else here.
   */
  #render(generator, cx, cz, seaLevel) {
    const { samples: n, metersPerSample: s } = this;
    const finish = (pixels) => {
      this.image.data.set(pixels);
      this.bufferCtx.putImageData(this.image, 0, 0);
      const half = (n * s) / 2;
      // Cave mouths in view, drawn as markers on top.
      this.caveMouths = generator.caves
        ? generator.caves.mouthsNear(cx - half, cz - half, cx + half, cz + half).map((e) => e.mouth)
        : [];
      this.center = { x: cx, z: cz };
    };
    this.generator = generator;
    if (this.worker) {
      if (this.pending) return; // one at a time
      this.pending = true;
      this.worker({ kind: 'minimap', cx, cz, n, s, seaLevel }).then(
        (pixels) => {
          this.pending = false;
          if (this.generator === generator) finish(pixels);
        },
        () => {
          this.pending = false;
          if (this.generator === generator) finish(minimapPixels(generator, cx, cz, n, s, seaLevel));
        },
      );
      return;
    }
    finish(minimapPixels(generator, cx, cz, n, s, seaLevel));
  }

  /** Call every frame; re-samples the terrain only after moving a while. */
  update(generator, position, heading, seaLevel) {
    const { samples: n, metersPerSample: s } = this;
    const redrawDistance = (n * s) / 8;
    if (
      !this.center ||
      this.generator !== generator ||
      Math.abs(position.x - this.center.x) > redrawDistance ||
      Math.abs(position.z - this.center.z) > redrawDistance
    ) {
      this.#render(generator, position.x, position.z, seaLevel);
    }

    const { ctx, canvas } = this;
    const w = canvas.width;
    if (!this.center) return void ctx.clearRect(0, 0, w, w); // (a world just begun: its first picture's on the way)
    const scale = w / (n * 0.75); // show the middle 75% so offsets never reveal edges
    const ox = (position.x - this.center.x) / s;
    const oz = (position.z - this.center.z) / s;

    ctx.save();
    ctx.clearRect(0, 0, w, w);
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(w / 2, w / 2);
    ctx.scale(scale, scale);
    ctx.drawImage(this.buffer, -n / 2 - ox, -n / 2 - oz);
    // (In survival: only the land you've explored; the rest under the fog.)
    const fog = this.fog;
    if (fog) {
      const key = `${this.center.x},${this.center.z},${fog.version}`;
      if (this.fogKey !== key) {
        this.fogKey = key;
        const x0 = this.center.x - (n * s) / 2, z0 = this.center.z - (n * s) / 2;
        paintFog((this.fogMask ??= document.createElement('canvas')), n, n, fog.explored, fog.size, (x, z) => [(x - x0) / s, (z - z0) / s], s);
      }
      ctx.drawImage(this.fogMask, -n / 2 - ox, -n / 2 - oz);
    }
    const hidden = (x, z) => fog && !fog.explored.has(`${Math.floor(x / fog.size)},${Math.floor(z / fog.size)}`);
    for (const mouth of this.caveMouths) {
      if (hidden(mouth.x, mouth.z)) continue;
      const x = (mouth.x - position.x) / s;
      const z = (mouth.z - position.z) / s;
      ctx.beginPath();
      ctx.arc(x, z, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#1b1720';
      ctx.fill();
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = '#f4efe6';
      ctx.stroke();
    }
    // The flags planted: a tiny pennant each (only those on the map's face).
    for (const f of this.flags ?? []) {
      const x = (f.x - position.x) / s, z = (f.z - position.z) / s;
      if (Math.hypot(x, z) > (n * 0.75) / 2 - 2 || hidden(f.x, f.z)) continue;
      ctx.lineWidth = 0.7;
      ctx.strokeStyle = '#1a1612';
      ctx.beginPath();
      ctx.moveTo(x, z + 1.5);
      ctx.lineTo(x, z - 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, z - 4);
      ctx.lineTo(x + 3.4, z - 3);
      ctx.lineTo(x, z - 2);
      ctx.closePath();
      ctx.fillStyle = f.colour;
      ctx.fill();
    }
    // The others online: a dot in each one's colour (at the edge, pointing, if they're further off).
    for (const o of this.others ?? []) {
      let x = (o.x - position.x) / s, z = (o.z - position.z) / s;
      const d = Math.hypot(x, z), lim = (n * 0.75) / 2 - 3;
      const far = d > lim;
      if (far) (x *= lim / d), (z *= lim / d);
      ctx.beginPath();
      ctx.arc(x, z, far ? 1.8 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = o.colour ?? '#5ab0ff';
      ctx.fill();
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }
    // Ruins you've found (a small grey keep), and the mark an old map
    // made (a red cross: at the map's edge, pointing, if it's further off).
    const edge = (n * 0.75) / 2 - 4;
    for (const m of this.marks ?? []) {
      let x = (m.x - position.x) / s, z = (m.z - position.z) / s;
      const d = Math.hypot(x, z);
      if (m.kind === 'keep') {
        // The Royal Keep: a ring where the old maps put it (a mark at the edge, if it's off the map), a gold tower in it.
        const far = d > edge;
        if (far) (x *= edge / d), (z *= edge / d);
        ctx.save();
        ctx.translate(x, z);
        if (!far && m.r) {
          ctx.beginPath();
          ctx.arc(0, 0, m.r / s, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(232, 184, 64, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([3, 2]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = '#e8b840';
        ctx.strokeStyle = '#2a2420';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(-3, 3); ctx.lineTo(-3, -2); ctx.lineTo(-1.5, -2); ctx.lineTo(-1.5, -4); ctx.lineTo(1.5, -4); ctx.lineTo(1.5, -2); ctx.lineTo(3, -2); ctx.lineTo(3, 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        continue;
      }
      if (m.kind === 'goal') {
        if (d > edge) (x *= edge / d), (z *= edge / d);
        ctx.save();
        ctx.translate(x, z);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-3, -3); ctx.lineTo(3, 3); ctx.moveTo(3, -3); ctx.lineTo(-3, 3);
        ctx.stroke();
        ctx.strokeStyle = '#c0281a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      } else if (d >= edge && m.edge) {
        // (A ruin off the map: a small mark at its edge, the way to go.)
        x *= edge / d;
        z *= edge / d;
        ctx.fillStyle = '#e0a040';
        ctx.strokeStyle = '#2a2420';
        ctx.lineWidth = 0.8;
        ctx.fillRect(x - 1.6, z - 1.6, 3.2, 3.2);
        ctx.strokeRect(x - 1.6, z - 1.6, 3.2, 3.2);
      } else if (d < edge) {
        ctx.fillStyle = m.edge ? '#e0a040' : '#6e6c68';
        ctx.strokeStyle = '#f4efe6';
        ctx.lineWidth = 0.8;
        ctx.fillRect(x - 2.2, z - 2.2, 4.4, 4.4);
        ctx.strokeRect(x - 2.2, z - 2.2, 4.4, 4.4);
      }
    }
    ctx.restore();

    // Player marker, pointing the way the camera faces.
    ctx.save();
    ctx.translate(w / 2, w / 2);
    ctx.rotate(heading);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fillStyle = '#ff3b5c';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}
