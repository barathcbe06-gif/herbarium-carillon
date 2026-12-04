import { clamp, easeOutQuart, lerp } from '../utils/math.js';

/**
 * Renders animated sound waves, golden resonance rings, musical spectrum halos,
 * chord constellation arcs, and celebratory harmonic banners in logical 1280×720 space.
 */
export class ResonanceVisualizerRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/HarmonicMusicManager.js').HarmonicMusicManager} deps.musicManager
   */
  constructor({ config, musicManager }) {
    this.config = config;
    this.musicManager = musicManager;
    this.enabled = false;
  }

  /**
   * Return CanvasEngine layer configuration (enabled inside Conservatory Chamber).
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'harmonic-resonance-visualizer',
      order: this.config.LAYERS.MUSIC_VISUALIZER ?? 39,
      enabled: this.enabled,
      update: (dt) => this.musicManager.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Render all musical waves, golden resonance rings, and chord arcs in logical space.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    engine.withLogicalSpace((ctx) => {
      // 1. Living Conservatory horizon acoustic wave ribbon
      this._drawAmbientWaveform(ctx, elapsed);

      // 2. Chord constellation arcs linking blooms of resolved chords
      for (const arc of this.musicManager.chordArcs) {
        this._drawChordArc(ctx, arc, elapsed);
      }

      // 3. Expanding frequency-modulated sound waves
      for (const wave of this.musicManager.soundWaves) {
        this._drawSoundWave(ctx, wave, elapsed);
      }

      // 4. Concentric golden resonance rings & crest diamonds
      for (const ring of this.musicManager.goldenRings) {
        this._drawGoldenRing(ctx, ring, elapsed);
      }

      // 5. Radial spectrum equalizer petals around struck blooms
      for (const eq of this.musicManager.nodeEqualizers) {
        this._drawNodeEqualizer(ctx, eq, elapsed);
      }

      // 6. Crest chord banner when a chord resolves or suite finishes
      if (this.musicManager.lastDetectedChord) {
        this._drawChordBanner(ctx, this.musicManager.lastDetectedChord);
      }
    });
  }

  _drawAmbientWaveform(ctx, elapsed) {
    const energy = this.musicManager.waveformEnergy;
    const motion = this.musicManager.calmMotion ? 0.35 : 1;
    const baseY = 588;
    const amp = (3.5 + energy * 18) * motion;
    const { gold, lumina } = this.config.PALETTE;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let strand = 0; strand < 2; strand += 1) {
      ctx.strokeStyle = strand === 0 ? gold.bright : lumina.cyan;
      ctx.globalAlpha = clamp((0.1 + energy * 0.24) * (strand === 0 ? 1 : 0.72), 0.04, 0.45);
      ctx.lineWidth = strand === 0 ? 1.5 : 1.1;
      ctx.beginPath();

      const steps = 48;
      for (let i = 0; i <= steps; i += 1) {
        const u = i / steps;
        const x = 140 + u * 1000;
        const env = Math.sin(u * Math.PI);
        const y =
          baseY +
          Math.sin(u * Math.PI * (5 + strand * 2) - elapsed * (2.6 + strand) * motion) *
            amp *
            env;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawSoundWave(ctx, wave, elapsed) {
    const t = clamp(wave.age / wave.maxAge, 0, 1);
    const radius = lerp(wave.startRadius, wave.endRadius, easeOutQuart(t));
    const alpha = (1 - t) * 0.72;
    const modAmp = wave.amp * (1 - t * 0.6);
    const steps = 48;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = wave.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lerp(2.2, 0.8, t);
    ctx.beginPath();

    for (let i = 0; i <= steps; i += 1) {
      const a = (Math.PI * 2 * i) / steps;
      const ripple = Math.sin(a * wave.lobes + elapsed * 7 + wave.phase) * modAmp;
      const r = radius + ripple;
      const px = wave.x + Math.cos(a) * r;
      const py = wave.y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  _drawGoldenRing(ctx, ring, elapsed) {
    const t = clamp(ring.age / ring.maxAge, 0, 1);
    const eased = easeOutQuart(t);
    const radius = lerp(ring.startRadius, ring.endRadius, eased);
    const alpha = (1 - t) * 0.88;
    const { gold } = this.config.PALETTE;

    ctx.save();
    ctx.translate(ring.x, ring.y);
    ctx.globalCompositeOperation = 'lighter';

    // Primary antique gold resonance halo
    ctx.strokeStyle = gold.bright;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lerp(2.8, 0.9, t);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    if (ring.doubleFiligree) {
      // Secondary pale gold ornate ring & rotated diamond crest nodes
      ctx.strokeStyle = gold.pale;
      ctx.globalAlpha = alpha * 0.7;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.84, elapsed * 0.8, elapsed * 0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = gold.pale;
      ctx.globalAlpha = alpha * 0.95;
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6 + elapsed * 0.9;
        const dx = Math.cos(a) * radius;
        const dy = Math.sin(a) * radius;
        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(4.5, 0);
        ctx.lineTo(0, 2.8);
        ctx.lineTo(-4.5, 0);
        ctx.lineTo(0, -2.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  _drawNodeEqualizer(ctx, eq, elapsed) {
    if (!eq.node) return;
    const t = clamp(eq.age / eq.maxAge, 0, 1);
    const env = Math.sin(t * Math.PI);
    const { x, y, radius } = eq.node;
    const bars = 16;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = eq.goldTint ? this.config.PALETTE.gold.pale : eq.color;
    ctx.globalAlpha = env * 0.78;
    ctx.lineWidth = 2.0;

    for (let i = 0; i < bars; i += 1) {
      const a = (Math.PI * 2 * i) / bars + elapsed * 0.55;
      const barH = (4 + 10 * Math.abs(Math.sin(i * 1.7 + elapsed * 11))) * (1 - t * 0.5);
      const r0 = radius * 1.38;
      const r1 = r0 + barH;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawChordArc(ctx, arc, elapsed) {
    const { fromNode, toNode } = arc;
    if (!fromNode || !toNode) return;
    const t = clamp(arc.age / arc.maxAge, 0, 1);
    const alpha = Math.sin(t * Math.PI) * 0.85;
    const midX = (fromNode.x + toNode.x) * 0.5;
    const midY = (fromNode.y + toNode.y) * 0.5 - 38;
    const { gold } = this.config.PALETTE;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = gold.bright;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(fromNode.x, fromNode.y);
    ctx.quadraticCurveTo(midX, midY, toNode.x, toNode.y);
    ctx.stroke();

    // Moving star note travelling along the chord arc
    const u = (elapsed * 0.9) % 1;
    const inv = 1 - u;
    const sx = inv * inv * fromNode.x + 2 * inv * u * midX + u * u * toNode.x;
    const sy = inv * inv * fromNode.y + 2 * inv * u * midY + u * u * toNode.y;
    ctx.fillStyle = gold.pale;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawChordBanner(ctx, chord) {
    const t = clamp(chord.age / chord.maxAge, 0, 1);
    const fadeIn = clamp(t / 0.14, 0, 1);
    const fadeOut = clamp((1 - t) / 0.25, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    const cx = 640;
    const cy = 148 - t * 8;
    const label = `✦ ${chord.name.toUpperCase()} · ${chord.notes.join(' – ')}`;

    ctx.save();
    ctx.globalAlpha = alpha * 0.96;
    ctx.fillStyle = 'rgba(7, 29, 21, 0.9)';
    ctx.strokeStyle = this.config.PALETTE.gold.bright;
    ctx.lineWidth = 1.5;
    this._traceRoundedRect(ctx, cx - 185, cy - 17, 370, 34, 17);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = this.config.PALETTE.gold.pale;
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 0.5);
    ctx.restore();
  }

  _traceRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
