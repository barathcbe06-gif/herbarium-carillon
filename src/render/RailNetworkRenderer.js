import { clamp, lerp } from '../utils/math.js';

/**
 * Renders the Living Musical Rail Network as luminous Art-Nouveau botanical circuits:
 * twin etched brass tracks, braided emerald vine tendrils, a Harmonic Splitter prism,
 * flowing musical energy pulses, and per-rail alignment indicator badges.
 */
export class RailNetworkRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/RailNetworkManager.js').RailNetworkManager} deps.railManager
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   */
  constructor({ config, railManager, carillonManager }) {
    this.config = config;
    this.railManager = railManager;
    this.carillonManager = carillonManager;
    this.enabled = false;
    this._junctionHaloSprite = this._buildJunctionHaloSprite();
  }

  /**
   * Pre-bake radial splitter prism halo sprite to eliminate per-frame gradient allocation.
   * @returns {HTMLCanvasElement | null}
   */
  _buildJunctionHaloSprite() {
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

    const halo = ctx.createRadialGradient(half, half, 4, half, half, half);
    halo.addColorStop(0, 'rgba(110, 242, 214, 0.34)');
    halo.addColorStop(0.5, 'rgba(201, 164, 92, 0.16)');
    halo.addColorStop(1, 'rgba(7, 29, 21, 0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  /**
   * Return CanvasEngine layer configuration (active inside Conservatory Chamber).
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'living-musical-rail-network',
      order: this.config.LAYERS.RAIL_NETWORK,
      enabled: this.enabled,
      update: (dt) => this.railManager.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Draw all split-lane rails, pulses, botanical splitter junction, and alignment indicators.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    engine.withLogicalSpace((ctx) => {
      for (const rail of this.railManager.rails) {
        this._drawBotanicalRail(ctx, rail, elapsed);
      }

      if (this.railManager.junction) {
        this._drawSplitterJunction(ctx, this.railManager.junction, elapsed);
      }

      for (const rail of this.railManager.rails) {
        this._drawAlignmentIndicator(ctx, rail);
      }
    });
  }

  /**
   * Render a single botanical musical circuit rail with outer glow, twin brass rails,
   * sprouting circuit leaves, and animated harmonic energy pulses.
   */
  _drawBotanicalRail(ctx, rail, elapsed) {
    const { start, control, end } = rail;
    const { validColor, invalidColor } = this.config.INTERACTION;

    const harmony = rail.harmonyLevel;
    const highlight = rail.highlightLevel;
    const conflict = rail.conflictLevel;

    // Determine blended filament color based on live alignment / preview state
    let coreColor = rail.color;
    if (conflict > 0.2) {
      coreColor = invalidColor;
    } else if (harmony > 0.25 || highlight > 0.35) {
      coreColor = validColor;
    }

    const glowStrength = clamp(0.18 + harmony * 0.55 + highlight * 0.45 + conflict * 0.6, 0.15, 0.95);

    ctx.save();

    // 1. Soft atmospheric rail glow corridor
    ctx.strokeStyle = coreColor;
    ctx.globalAlpha = glowStrength * 0.24;
    ctx.lineWidth = 14 + harmony * 6 + highlight * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
    ctx.stroke();

    // 2. Twin outer etched antique-brass tracks (upper & lower offset curves)
    for (const offset of [-5, 5]) {
      ctx.strokeStyle = conflict > 0.25 ? 'rgba(232, 107, 122, 0.55)' : 'rgba(201, 164, 92, 0.48)';
      ctx.globalAlpha = 0.72 + highlight * 0.25;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y + offset);
      ctx.quadraticCurveTo(control.x, control.y + offset, end.x, end.y + offset);
      ctx.stroke();
    }

    // 3. Central bioluminescent musical circuit filament
    ctx.strokeStyle = coreColor;
    ctx.globalAlpha = clamp(0.45 + glowStrength * 0.5, 0.35, 0.98);
    ctx.lineWidth = 2.4 + harmony * 0.9;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(control.x, control.y, end.x, end.y);
    ctx.stroke();

    // 4. Delicate botanical circuit leaf nodes along the trace
    const leafSamples = [0.22, 0.48, 0.74, 0.92];
    for (let i = 0; i < leafSamples.length; i += 1) {
      const pt = this.railManager.sampleRailPoint(rail, leafSamples[i]);
      const side = i % 2 === 0 ? -1 : 1;
      const sway = Math.sin(elapsed * 1.4 + i + rail.pulsePhase * 4) * 0.08;

      ctx.save();
      ctx.translate(pt.x, pt.y + side * 6);
      ctx.rotate(side * 0.55 + sway);
      ctx.fillStyle = conflict > 0.3 ? 'rgba(232, 107, 122, 0.45)' : 'rgba(19, 66, 50, 0.85)';
      ctx.strokeStyle = coreColor;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, side * 5, 3.2, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 5. Flowing animated musical energy pulses traveling along the spline
    const pulseCount = harmony > 0.35 ? 3 : 2;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pulseCount; i += 1) {
      const t = (rail.pulsePhase + i / pulseCount) % 1;
      const p = this.railManager.sampleRailPoint(rail, t);
      const pulseAlpha = Math.sin(t * Math.PI) * clamp(0.45 + glowStrength * 0.55, 0.3, 1);

      ctx.fillStyle = coreColor;
      ctx.globalAlpha = pulseAlpha * 0.45;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = conflict > 0.3 ? '#ffd6db' : '#fff8e1';
      ctx.globalAlpha = pulseAlpha;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Render the ornate Botanical Splitter Prism where the trunk rail branches into split lanes.
   */
  _drawSplitterJunction(ctx, junction, elapsed) {
    const { gold, lumina } = this.config.PALETTE;
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 2.0);

    ctx.save();
    ctx.translate(junction.x, junction.y);

    // Soft prism aura (cached sprite with fallback)
    const haloRadius = 42 + breath * 6;
    if (this._junctionHaloSprite) {
      ctx.drawImage(this._junctionHaloSprite, -haloRadius, -haloRadius, haloRadius * 2, haloRadius * 2);
    } else {
      const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, haloRadius);
      halo.addColorStop(0, 'rgba(110, 242, 214, 0.34)');
      halo.addColorStop(0.5, 'rgba(201, 164, 92, 0.16)');
      halo.addColorStop(1, 'rgba(7, 29, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 48, 0, Math.PI * 2);
      ctx.fill();
    }

    // Octagonal brass splitter housing
    ctx.fillStyle = '#082319';
    ctx.strokeStyle = gold.bright;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8 + Math.PI / 8;
      const rx = Math.cos(a) * 24;
      const ry = Math.sin(a) * 24;
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating internal botanical split-prism star
    ctx.save();
    ctx.rotate(elapsed * 0.45);
    ctx.strokeStyle = lumina.cyan;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const a = (Math.PI * 2 * i) / 4;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = gold.pale;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Label beneath splitter
    ctx.fillStyle = 'rgba(235, 208, 139, 0.85)';
    ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SPLIT JUNCTION', 0, 38);

    ctx.restore();
  }

  /**
   * Render a crisp per-rail Alignment Indicator Badge showing slot charges & status.
   */
  _drawAlignmentIndicator(ctx, rail) {
    const pos = rail.indicator;
    if (!pos) return;

    const railSlots = this.carillonManager.slots.filter((s) => s.railId === rail.id);
    const { validColor, invalidColor } = this.config.INTERACTION;
    const { gold } = this.config.PALETTE;

    let badgeColor = 'rgba(201, 164, 92, 0.72)';
    let statusLabel = 'OPEN';
    if (rail.conflictLevel > 0.25 || rail.status === 'conflict') {
      badgeColor = invalidColor;
      statusLabel = 'CONFLICT !';
    } else if (rail.status === 'aligned') {
      badgeColor = validColor;
      statusLabel = 'ALIGNED ✓';
    } else if (rail.status === 'active') {
      badgeColor = gold.bright;
      statusLabel = '1 NODE';
    }

    const boxW = 92;
    const boxH = 52;

    ctx.save();
    ctx.translate(pos.x, pos.y);

    ctx.fillStyle = 'rgba(5, 21, 15, 0.84)';
    ctx.strokeStyle = badgeColor;
    ctx.lineWidth = lerp(1.2, 2.0, Math.max(rail.harmonyLevel, rail.conflictLevel));
    this._traceRoundedRect(ctx, -boxW * 0.5, -boxH * 0.5, boxW, boxH, 10);
    ctx.fill();
    ctx.stroke();

    // Rail name
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4efe3';
    ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(rail.name.toUpperCase(), 0, -10);

    // Slot polarity pips
    const pipSpacing = 18;
    const startPipX = -((railSlots.length - 1) * pipSpacing) * 0.5;
    for (let i = 0; i < railSlots.length; i += 1) {
      const slot = railSlots[i];
      const occ = this.carillonManager.getNodeInSlot(slot);
      const px = startPipX + i * pipSpacing;
      const py = 5;

      let pipFill = 'rgba(127, 156, 141, 0.35)';
      let sym = '○';
      if (slot.sealed) {
        pipFill = 'rgba(232, 107, 122, 0.55)';
        sym = '×';
      } else if (occ) {
        pipFill = occ.charge.color;
        sym = occ.charge.symbol;
      }

      ctx.fillStyle = pipFill;
      ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
      ctx.fillText(sym, px, py + 3);
    }

    // Status pill text
    ctx.fillStyle = badgeColor;
    ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(statusLabel, 0, 20);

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
