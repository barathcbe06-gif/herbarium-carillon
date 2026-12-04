import { clamp, easeOutQuart, lerp } from '../utils/math.js';
import { GATE_STATES } from '../core/AcousticGateManager.js';

/**
 * Renders the Conservatory Sanctuary Acoustic Gate: Art-Nouveau leaded glass doors,
 * counter-rotating brass locking mandalas, chord-lit crown rune seals, golden light
 * beams, expanding resonance waves, and animated unlocking reveal choreography.
 */
export class AcousticGateRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/AcousticGateManager.js').AcousticGateManager} deps.gateManager
   */
  constructor({ config, gateManager }) {
    this.config = config;
    this.gateManager = gateManager;
    this.enabled = false;
    this._gradCache = new WeakMap();
    this._flashSprite = this._buildGoldenFlashSprite();
  }

  /**
   * Retrieve or lazily create cached gate gradients per CanvasRenderingContext2D.
   */
  _getCachedGradient(ctx, key, factory) {
    let ctxCache = this._gradCache.get(ctx);
    if (!ctxCache) {
      ctxCache = new Map();
      this._gradCache.set(ctx, ctxCache);
    }
    let grad = ctxCache.get(key);
    if (!grad) {
      grad = factory();
      if (ctxCache.size >= 64) {
        const oldestKey = ctxCache.keys().next().value;
        if (oldestKey !== undefined) ctxCache.delete(oldestKey);
      }
      ctxCache.set(key, grad);
    }
    return grad;
  }

  /**
   * Pre-bake radial golden sanctuary flash sprite for zero-allocation portal ignition bursts.
   * @returns {HTMLCanvasElement | null}
   */
  _buildGoldenFlashSprite() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const size = 96;
    const half = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const g = ctx.createRadialGradient(half, half, 4, half, half, half);
    g.addColorStop(0, 'rgba(255, 249, 234, 1)');
    g.addColorStop(0.5, 'rgba(235, 208, 139, 0.54)');
    g.addColorStop(1, 'rgba(235, 208, 139, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  /**
   * Return CanvasEngine layer configuration (enabled inside Conservatory Chamber).
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'acoustic-sanctuary-gate',
      order: this.config.LAYERS.ACOUSTIC_GATE ?? 37,
      enabled: this.enabled,
      update: (dt) => this.gateManager.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Render the Conservatory Acoustic Gate and all unlock/resonance effects in logical space.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    const gate = this.gateManager.gate;
    if (!gate) return;

    const snap = this.gateManager.getStatusSnapshot();
    const openEase = easeOutQuart(snap.openProgress);
    const unlockEase = easeOutQuart(snap.unlockProgress);
    const litRatio = snap.requiredSeals > 0 ? snap.unlockedSeals / snap.requiredSeals : 0;

    engine.withLogicalSpace((ctx) => {
      if (snap.mode === 'dual' && this.gateManager.portals?.length >= 2) {
        const portals = this.gateManager.portals;
        // 1. Dual conduits wiring Upper & Lower rails independently to Twin Portals + Symmetry Bridge
        this._drawDualFeederAndBridge(ctx, portals, snap, litRatio, elapsed);

        // 2. Render both Twin Sanctuary Portals symmetrically
        for (const portal of portals) {
          this._drawSanctuaryInterior(ctx, portal, openEase, unlockEase, elapsed);
          this._drawGateLeaves(ctx, portal, openEase, unlockEase, snap.state, elapsed);
          this._drawArchFrameAndSeals(ctx, portal, portal.seals, elapsed);
        }

        // 3. Expanding resonance shockwaves & twilight-gold flash across both portals
        this._drawWavesAndFlash(ctx, portals);

        // 4. Unified Twin Sanctuary plaque positioned safely above the bottom margin
        this._drawStatusPlaque(ctx, { ...gate, y: 353, height: 342 }, snap);
        return;
      }

      // 1. Brass energy conduits connecting split rail ends into the Gate capitals
      this._drawFeederConduits(ctx, gate, litRatio, snap.state, elapsed);

      // 2. Sanctuary radiant interior & outward-streaming golden light shafts
      this._drawSanctuaryInterior(ctx, gate, openEase, unlockEase, elapsed);

      // 3. Twin parted stained-glass botanical doors & rotating lock mandala
      this._drawGateLeaves(ctx, gate, openEase, unlockEase, snap.state, elapsed);

      // 4. Ornate Gothic brass arch frame & ignited chord rune seals
      this._drawArchFrameAndSeals(ctx, gate, this.gateManager.seals, elapsed);

      // 5. Expanding resonance shockwaves & unlock golden flash
      this._drawWavesAndFlash(ctx, [gate]);

      // 6. Status plaque beneath the threshold
      this._drawStatusPlaque(ctx, gate, snap);
    });
  }

  _drawDualFeederAndBridge(ctx, portals, snap, litRatio, elapsed) {
    const { gold } = this.config.PALETTE;
    const sync = snap.sync || {};
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.8);

    ctx.save();
    for (const portal of portals) {
      const isUpper = portal.lane === 'upper-split';
      const aligned = isUpper ? sync.upperAligned : sync.lowerAligned;
      const sx = 1134;
      const sy = isUpper ? 250 : 455;
      const ex = portal.x - portal.width * 0.46;
      const ey = portal.y;

      ctx.strokeStyle =
        snap.state === GATE_STATES.OPEN
          ? gold.pale
          : aligned
          ? portal.accent
          : 'rgba(201, 164, 92, 0.28)';
      ctx.lineWidth = aligned || snap.state !== GATE_STATES.LOCKED ? 2.6 : 1.5;
      ctx.globalAlpha = aligned ? 0.65 + pulse * 0.25 : 0.34;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + ex) * 0.5, sy, ex, ey);
      ctx.stroke();
    }

    // Symmetrical vertical phase-bridge linking Upper Spire Gate & Lower Crypt Gate
    const topGate = portals[0];
    const botGate = portals[1];
    const bx = topGate.x;
    const by1 = topGate.y + topGate.height * 0.5 + 4;
    const by2 = botGate.y - botGate.height * 0.5 - 4;
    const synced = Boolean(sync.synchronized);

    ctx.strokeStyle = synced ? gold.bright : 'rgba(168, 139, 255, 0.38)';
    ctx.lineWidth = synced ? 2.2 : 1.3;
    ctx.globalAlpha = synced ? 0.65 + pulse * 0.3 : 0.42;
    if (!synced) ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(bx, by1);
    ctx.lineTo(bx, by2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center Synchronization Crystal Node between the Twin Sanctuary Portals
    const midY = (by1 + by2) * 0.5;
    ctx.globalAlpha = 1;
    ctx.fillStyle = synced ? gold.bright : '#170f2e';
    ctx.strokeStyle = synced ? gold.pale : '#a88bff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(bx, midY - 9);
    ctx.lineTo(bx + 8, midY);
    ctx.lineTo(bx, midY + 9);
    ctx.lineTo(bx - 8, midY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    void litRatio;
  }

  _drawFeederConduits(ctx, gate, litRatio, state, elapsed) {
    const { gold } = this.config.PALETTE;
    const isLit = state !== GATE_STATES.LOCKED || litRatio > 0;
    const strokeCol =
      state === GATE_STATES.OPEN
        ? gold.pale
        : state === GATE_STATES.UNLOCKING
        ? gold.bright
        : isLit
        ? gate.accent
        : 'rgba(201, 164, 92, 0.34)';

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.4);
    const targets = [
      { sx: 1144, sy: 250, ex: gate.x - gate.width * 0.44, ey: gate.y - 72, cy: 250 },
      { sx: 1144, sy: 455, ex: gate.x - gate.width * 0.44, ey: gate.y + 72, cy: 455 },
    ];

    ctx.save();
    for (const seg of targets) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = state !== GATE_STATES.LOCKED ? 2.6 : 1.7;
      ctx.globalAlpha = 0.45 + litRatio * 0.35 + (state !== GATE_STATES.LOCKED ? pulse * 0.2 : 0);
      ctx.beginPath();
      ctx.moveTo(seg.sx, seg.sy);
      ctx.quadraticCurveTo(seg.sx + 20, seg.cy, seg.ex, seg.ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSanctuaryInterior(ctx, gate, openEase, unlockEase, elapsed) {
    const { x, y, width, height } = gate;
    const { gold } = this.config.PALETTE;
    const radiance = clamp(unlockEase * 0.65 + openEase * 1.15 + this.gateManager.goldenFlash * 0.5, 0.12, 1.4);

    ctx.save();
    this._traceArchPath(ctx, x, y, width - 8, height - 10);

    // Portal recessed luminous sanctuary gradient (cached by bright/locked state)
    const brightInterior = radiance > 0.55;
    const bgGrad = this._getCachedGradient(
      ctx,
      `bg:${x}:${y}:${Math.round(height)}:${brightInterior ? 1 : 0}`,
      () => {
        const g = ctx.createRadialGradient(x, y, 4, x, y, height * 0.55);
        g.addColorStop(0, brightInterior ? 'rgba(247, 233, 198, 0.96)' : 'rgba(63, 224, 156, 0.28)');
        g.addColorStop(0.42, brightInterior ? 'rgba(235, 208, 139, 0.68)' : 'rgba(19, 66, 50, 0.85)');
        g.addColorStop(1, 'rgba(4, 18, 13, 0.96)');
        return g;
      }
    );
    ctx.fillStyle = bgGrad;
    ctx.fill();

    // Sweeping Golden Volumetric Light Beams streaming out as portal cracks & opens
    if (radiance > 0.32) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rayAlpha = clamp((radiance - 0.3) * 0.38, 0, 0.52);

      ctx.globalAlpha = rayAlpha;
      for (let i = -2; i <= 2; i += 1) {
        const fanOffset = i * 38;
        const beamGrad = this._getCachedGradient(
          ctx,
          `beam:${x}:${y}:${i}`,
          () => {
            const g = ctx.createLinearGradient(x, y, x - 210, y + fanOffset);
            g.addColorStop(0, 'rgba(247, 233, 198, 1)');
            g.addColorStop(0.45, 'rgba(235, 208, 139, 0.45)');
            g.addColorStop(1, 'rgba(235, 208, 139, 0)');
            return g;
          }
        );
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 16 + i * 10);
        ctx.lineTo(x - 215, y + fanOffset - 24);
        ctx.lineTo(x - 215, y + fanOffset + 24);
        ctx.lineTo(x - 6, y + 16 + i * 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Glowing Sanctuary Star Emblem rotating inside the open doorway
      if (openEase > 0.1) {
        ctx.translate(x, y);
        ctx.rotate(elapsed * 0.35);
        ctx.globalAlpha = clamp(openEase * 0.92, 0, 1);
        ctx.strokeStyle = gold.pale;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < 8; k += 1) {
          const a = (Math.PI * 2 * k) / 8;
          const r = k % 2 === 0 ? 28 : 13;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = '#fff9ea';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    ctx.restore();
  }

  _drawGateLeaves(ctx, gate, openEase, unlockEase, state, elapsed) {
    const { x, y, width, height } = gate;
    const { gold } = this.config.PALETTE;
    const innerW = width - 10;
    const halfW = innerW * 0.5;
    const tumbler = this.gateManager.tumblerAngle;

    ctx.save();
    this._traceArchPath(ctx, x, y, innerW, height - 12);
    if (typeof ctx.clip === 'function') {
      ctx.clip();
    }

    // Twin stained-glass door leaves swinging outward to sides
    for (const side of [-1, 1]) {
      const hingeX = x + side * halfW;
      const swingScaleX = lerp(1, 0.22, openEase);
      const slideShift = side * openEase * 6;

      ctx.save();
      ctx.translate(hingeX + slideShift, y);
      ctx.scale(swingScaleX, 1);

      const leafLeft = side < 0 ? 0 : -halfW;
      const leafTop = -height * 0.5;

      // Deep emerald leaded stained glass
      ctx.fillStyle = 'rgba(7, 30, 22, 0.92)';
      ctx.fillRect(leafLeft, leafTop, halfW, height);

      // Decorative antique gold vertical mullion & botanical filigree curve
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.58)';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(leafLeft + 2, leafTop + 4, halfW - 4, height - 8);

      const innerEdgeX = side < 0 ? halfW : -halfW;
      const curveSpanY = Math.min(68, height * 0.28);
      const mandalaScale = Math.min(1, height / 230);
      ctx.beginPath();
      ctx.moveTo(innerEdgeX, -curveSpanY);
      ctx.quadraticCurveTo(innerEdgeX - side * halfW * 0.72, 0, innerEdgeX, curveSpanY);
      ctx.stroke();

      // Half brass lock mandala on meeting edge
      ctx.save();
      ctx.translate(innerEdgeX, 0);
      ctx.scale(mandalaScale, mandalaScale);
      ctx.rotate(tumbler * side);
      ctx.strokeStyle = state === GATE_STATES.LOCKED ? gold.antique : gold.pale;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    // Center molten golden seam crack lighting up just before portal opens
    if (state === GATE_STATES.UNLOCKING || (state === GATE_STATES.OPEN && openEase < 0.35)) {
      const seamAlpha = state === GATE_STATES.UNLOCKING ? clamp(unlockEase * 1.15, 0, 1) : 1 - openEase / 0.35;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#fff4cf';
      ctx.globalAlpha = seamAlpha;
      ctx.lineWidth = 2.5 + Math.sin(elapsed * 22) * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y - height * 0.42);
      ctx.lineTo(x, y + height * 0.46);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  _drawArchFrameAndSeals(ctx, gate, seals, elapsed) {
    const { x, y, width, height } = gate;
    const { gold } = this.config.PALETTE;

    ctx.save();
    // Outer brass portal casing
    ctx.strokeStyle = this.gateManager.state === GATE_STATES.OPEN ? gold.bright : gold.antique;
    ctx.lineWidth = 3.2;
    this._traceArchPath(ctx, x, y, width, height);
    ctx.stroke();

    // Inner filigree trim & threshold sill
    ctx.strokeStyle = 'rgba(247, 233, 198, 0.45)';
    ctx.lineWidth = 1.1;
    this._traceArchPath(ctx, x, y, width - 8, height - 10);
    ctx.stroke();

    ctx.fillStyle = '#09241a';
    ctx.strokeStyle = gold.antique;
    ctx.lineWidth = 1.8;
    ctx.fillRect(x - width * 0.56, y + height * 0.5 - 6, width * 1.12, 10);
    ctx.strokeRect(x - width * 0.56, y + height * 0.5 - 6, width * 1.12, 10);

    // Ornate zenith keystone medallion pulsing gently once seals awaken
    const litCount = seals.filter((s) => s.glow > 0.25).length;
    if (litCount > 0 || this.gateManager.state !== GATE_STATES.LOCKED) {
      const kPulse = 0.55 + 0.45 * Math.sin(elapsed * 4.2);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = this.gateManager.state === GATE_STATES.OPEN ? gold.pale : gold.bright;
      ctx.globalAlpha = clamp(0.18 + litCount * 0.1 + kPulse * 0.14, 0, 0.72);
      ctx.beginPath();
      ctx.arc(x, y - height * 0.5 + 3, 10 + kPulse * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Connecting golden arc across ignited seals
    if (seals.some((s) => s.glow > 0.1)) {
      ctx.strokeStyle = gold.bright;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      let started = false;
      for (const s of seals) {
        if (s.glow < 0.25) break;
        if (!started) {
          ctx.moveTo(s.pos.x, s.pos.y);
          started = true;
        } else {
          ctx.lineTo(s.pos.x, s.pos.y);
        }
      }
      if (started) ctx.stroke();
    }

    // Individual Chord Seal Crystal Sockets around crown
    for (const s of seals) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4 + s.index);
      const glow = s.glow;

      ctx.save();
      ctx.translate(s.pos.x, s.pos.y);

      if (glow > 0.05) {
        ctx.fillStyle = gold.pale;
        ctx.globalAlpha = glow * (0.28 + pulse * 0.18);
        ctx.beginPath();
        ctx.arc(0, 0, 14 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.fillStyle = glow > 0.4 ? gold.bright : '#082017';
      ctx.strokeStyle = glow > 0.4 ? gold.pale : 'rgba(201, 164, 92, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 7);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  _drawWavesAndFlash(ctx, targets) {
    const { gold } = this.config.PALETTE;
    const portalList = Array.isArray(targets) ? targets : [targets];

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const w of this.gateManager.waves) {
      const t = clamp(w.age / w.maxAge, 0, 1);
      const r = lerp(w.startR, w.endR, easeOutQuart(t));
      ctx.strokeStyle = w.color || gold.bright;
      ctx.globalAlpha = (1 - t) * 0.85;
      ctx.lineWidth = lerp(2.8, 0.9, t);
      ctx.beginPath();
      ctx.arc(w.x, w.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.gateManager.goldenFlash > 0.02) {
      const f = clamp(this.gateManager.goldenFlash, 0, 1.4);
      const flashAlpha = clamp(f * 0.65, 0, 0.85);
      for (const gate of portalList) {
        const rad = (gate.height < 200 ? 52 : 75) + f * 58;
        if (this._flashSprite) {
          ctx.globalAlpha = flashAlpha;
          ctx.drawImage(this._flashSprite, gate.x - rad, gate.y - rad, rad * 2, rad * 2);
        } else {
          const g = ctx.createRadialGradient(gate.x, gate.y, 4, gate.x, gate.y, rad);
          g.addColorStop(0, `rgba(255, 249, 234, ${flashAlpha})`);
          g.addColorStop(0.5, `rgba(235, 208, 139, ${clamp(f * 0.35, 0, 0.55)})`);
          g.addColorStop(1, 'rgba(235, 208, 139, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(gate.x, gate.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  _drawStatusPlaque(ctx, gate, snap) {
    const { gold, lumina } = this.config.PALETTE;
    const py = gate.y + gate.height * 0.5 + 22;

    let label = `SEALED · ${snap.unlockedSeals}/${snap.requiredSeals}`;
    let color = gold.antique;
    if (snap.state === GATE_STATES.UNLOCKING) {
      label = snap.mode === 'dual' ? 'SYNC UNLOCK…' : 'UNLOCKING…';
      color = gold.pale;
    } else if (snap.state === GATE_STATES.OPEN) {
      label = snap.mode === 'dual' ? '✦ TWIN OPEN' : '✦ OPEN';
      color = lumina.cyan;
    } else if (snap.sync?.syncRequired && !snap.sync?.synchronized) {
      label = `SYNC ${snap.sync.upperCount}/2 · ${snap.sync.lowerCount}/2`;
      color = '#c7b3ff';
    } else if (snap.mode === 'dual') {
      label = `SYNCED · ${snap.unlockedSeals}/${snap.requiredSeals}`;
      color = '#ebd08b';
    }

    ctx.save();
    ctx.fillStyle = snap.mode === 'dual' ? 'rgba(18, 10, 38, 0.90)' : 'rgba(5, 21, 15, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    this._traceRoundedRect(ctx, gate.x - 54, py - 11, 108, 22, 11);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, gate.x, py + 0.5);
    ctx.restore();
  }

  _traceArchPath(ctx, cx, cy, width, height) {
    const left = cx - width * 0.5;
    const right = cx + width * 0.5;
    const bottom = cy + height * 0.5;
    const top = cy - height * 0.5;
    const springY = top + width * 0.55;

    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, springY);
    ctx.quadraticCurveTo(left, top + 10, cx, top);
    ctx.quadraticCurveTo(right, top + 10, right, springY);
    ctx.lineTo(right, bottom);
    ctx.closePath();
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
