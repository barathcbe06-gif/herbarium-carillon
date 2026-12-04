import { clamp, lerp } from '../utils/math.js';

/**
 * Renders the hero glowing bioluminescent flower centerpiece, rotating brass
 * carillon rings, resonance ripples, and swaying botanical stems behind the menu.
 */
export class MenuArtworkRenderer {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(config, performanceManager) {
    this.config = config;
    this.performanceManager = performanceManager;

    this.calmMotion = false;
    this.targetFocusX = 0.69;
    this.focusX = 0.69;
    this.targetFocusY = 0.5;
    this.focusY = 0.5;
    this.accentKey = 'cyan';

    this._pointerOffsetX = 0;
    this._pointerOffsetY = 0;
    this._targetPointerX = 0;
    this._targetPointerY = 0;

    this._pulseBoost = 0;
    this._ripples = [0.15, 0.48, 0.82];
  }

  /**
   * Return the CanvasEngine render layer configuration.
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'menu-floral-sanctuary',
      order: this.config.LAYERS.WORLD_MAIN,
      update: (dt) => this.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Set normalized logical focal center (e.g., right-balanced on menu, centered in chamber).
   * @param {number} normX
   * @param {number} [normY=0.5]
   */
  setFocalPoint(normX, normY = 0.5) {
    this.targetFocusX = clamp(normX, 0.25, 0.8);
    this.targetFocusY = clamp(normY, 0.25, 0.75);
  }

  /**
   * Update active accent glow palette ('cyan' | 'amber').
   * @param {string} accentKey
   */
  setAccent(accentKey) {
    this.accentKey = accentKey || 'cyan';
  }

  /**
   * Enable or disable calm-motion mode.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
  }

  /**
   * Provide subtle normalized pointer offset [-1, 1] for parallax depth.
   * @param {number} nx
   * @param {number} ny
   */
  setPointerParallax(nx, ny) {
    this._targetPointerX = clamp(nx, -1, 1);
    this._targetPointerY = clamp(ny, -1, 1);
  }

  /**
   * Trigger a soft luminous harmonic pulse (e.g., when hovering Play or clicking).
   * @param {number} [strength=0.65]
   */
  triggerPulse(strength = 0.65) {
    this._pulseBoost = Math.max(this._pulseBoost, clamp(strength, 0, 1));
  }

  /**
   * Advance spring interpolation, parallax smoothing, and resonance waves.
   * @param {number} dt
   */
  update(dt) {
    const smooth = 1 - Math.exp(-dt * 4.5);
    this.focusX = lerp(this.focusX, this.targetFocusX, smooth);
    this.focusY = lerp(this.focusY, this.targetFocusY, smooth);
    this._pointerOffsetX = lerp(this._pointerOffsetX, this._targetPointerX, smooth);
    this._pointerOffsetY = lerp(this._pointerOffsetY, this._targetPointerY, smooth);

    this._pulseBoost = Math.max(0, this._pulseBoost - dt * 1.4);

    const rippleSpeed = this.calmMotion ? 0.12 : 0.24;
    for (let i = 0; i < this._ripples.length; i += 1) {
      this._ripples[i] = (this._ripples[i] + dt * rippleSpeed) % 1;
    }
  }

  /**
   * Render the glowing botanical sanctuary in logical 1280×720 space.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    const { gold, lumina, emerald } = this.config.PALETTE;
    const motionScale = this.calmMotion ? 0.25 : 1;
    const accent = this.accentKey === 'amber' ? lumina.amber : lumina.cyan;
    const accentRgb = this.accentKey === 'amber' ? '255, 190, 92' : '110, 242, 214';

    engine.withLogicalSpace((ctx, metrics) => {
      const { logicalWidth: w, logicalHeight: h, orientation } = metrics;

      // Shift bloom gracefully behind upper center on portrait mobile screens
      const responsiveX = orientation === 'portrait' ? 0.5 : this.focusX;
      const responsiveY = orientation === 'portrait' ? 0.3 : this.focusY;

      const cx = w * responsiveX + this._pointerOffsetX * 14 * motionScale;
      const cy = h * responsiveY + this._pointerOffsetY * 10 * motionScale;
      const breath = 0.5 + 0.5 * Math.sin(elapsed * 1.35 * motionScale);
      const glowRadius = 250 + breath * 22 + this._pulseBoost * 36;

      ctx.save();

      // 1. Deep bioluminescent sanctuary halo behind bloom
      const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, glowRadius);
      halo.addColorStop(0, `rgba(${accentRgb}, ${0.26 + breath * 0.08 + this._pulseBoost * 0.12})`);
      halo.addColorStop(0.45, `rgba(63, 224, 156, ${0.11 + breath * 0.04})`);
      halo.addColorStop(0.75, 'rgba(201, 164, 92, 0.04)');
      halo.addColorStop(1, 'rgba(7, 29, 21, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Expanding harmonic resonance rings
      for (const t of this._ripples) {
        const radius = 58 + t * 215;
        const alpha = (1 - t) * (0.26 + this._pulseBoost * 0.16);
        ctx.strokeStyle = `rgba(${accentRgb}, ${alpha})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 3. Botanical curved stems & secondary buds anchoring the bloom
      this._drawBotanicalStems(ctx, cx, cy, h, elapsed, motionScale, accent, gold);

      // 4. Counter-rotating antique-gold astrolabe / carillon rings
      this._drawCarillonRings(ctx, cx, cy, elapsed, motionScale, gold, accent);

      // 5. Layered glowing floral petals & harmonic heart
      this._drawCarillonBlossom(ctx, cx, cy, elapsed, motionScale, breath, emerald, gold, accent, accentRgb);

      ctx.restore();
    });
  }

  /**
   * Draw swaying curved botanical stems and companion glowing buds beneath the centerpiece.
   */
  _drawBotanicalStems(ctx, cx, cy, h, elapsed, motionScale, accent, gold) {
    const sway = Math.sin(elapsed * 0.9 * motionScale) * 14;

    ctx.save();
    // Main central stem rising gently into the blossom
    const stemGrad = ctx.createLinearGradient(cx, cy + 40, cx, h + 10);
    stemGrad.addColorStop(0, gold.antique);
    stemGrad.addColorStop(0.4, '#246b51');
    stemGrad.addColorStop(1, 'rgba(7, 29, 21, 0.15)');

    ctx.strokeStyle = stemGrad;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 48);
    ctx.bezierCurveTo(cx - 28 + sway * 0.4, cy + 160, cx + 24 + sway * 0.7, cy + 250, cx + sway * 0.3, h + 20);
    ctx.stroke();

    // Two companion arched stems with glowing lantern buds
    const sideStems = [
      { dir: -1, endX: cx - 148 + sway * 0.65, endY: cy + 88, ctrlX: cx - 95, ctrlY: cy + 165, phase: 0.4 },
      { dir: 1, endX: cx + 154 + sway * 0.55, endY: cy + 72, ctrlX: cx + 100, ctrlY: cy + 155, phase: 2.1 },
    ];

    for (const s of sideStems) {
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.42)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx + s.dir * 8, cy + 145);
      ctx.quadraticCurveTo(s.ctrlX, s.ctrlY, s.endX, s.endY);
      ctx.stroke();

      // Companion leaf & luminous bud
      const budGlow = 0.55 + 0.45 * Math.sin(elapsed * 1.7 * motionScale + s.phase);
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.25 + budGlow * 0.25;
      ctx.beginPath();
      ctx.arc(s.endX, s.endY, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = gold.pale;
      ctx.beginPath();
      ctx.arc(s.endX, s.endY, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * Draw twin counter-rotating brass carillon rings with harmonic chime ticks.
   */
  _drawCarillonRings(ctx, cx, cy, elapsed, motionScale, gold, accent) {
    const rotOuter = elapsed * 0.11 * motionScale;
    const rotInner = -elapsed * 0.16 * motionScale;

    // Outer dashed brass ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotOuter);
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.34)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 174, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 8 harmonic brass chime nodes around outer perimeter
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8;
      const nx = Math.cos(a) * 174;
      const ny = Math.sin(a) * 174;
      ctx.fillStyle = i % 2 === 0 ? gold.bright : accent;
      ctx.globalAlpha = i % 2 === 0 ? 0.72 : 0.65;
      ctx.beginPath();
      ctx.arc(nx, ny, i % 2 === 0 ? 3.4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Inner precision filigree ring
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotInner);
    ctx.strokeStyle = 'rgba(235, 208, 139, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 132, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i += 1) {
      const a = (Math.PI * 2 * i) / 12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 126, Math.sin(a) * 126);
      ctx.lineTo(Math.cos(a) * 138, Math.sin(a) * 138);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draw the multi-tiered luminous pressed-flora carillon blossom.
   */
  _drawCarillonBlossom(ctx, cx, cy, elapsed, motionScale, breath, emerald, gold, accent, accentRgb) {
    const swayAngle = Math.sin(elapsed * 0.6 * motionScale) * 0.04;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(swayAngle);

    // Outer 8 emerald-and-gold sepals with gentle per-petal wave motion
    const outerCount = 8;
    for (let i = 0; i < outerCount; i += 1) {
      const petalWave = Math.sin(elapsed * 1.45 * motionScale + i * 0.9);
      const angle =
        (Math.PI * 2 * i) / outerCount +
        elapsed * 0.03 * motionScale +
        petalWave * 0.035;
      this._drawPetal(ctx, {
        angle,
        length: 112 + breath * 5 + petalWave * 2.5,
        width: 34 + Math.cos(elapsed * 1.2 * motionScale + i) * 1.4,
        fillTop: `rgba(${accentRgb}, 0.26)`,
        fillBase: 'rgba(13, 52, 38, 0.78)',
        stroke: 'rgba(201, 164, 92, 0.64)',
        veinColor: `rgba(${accentRgb}, ${0.34 + breath * 0.14})`,
        veinPulseT: (elapsed * 0.35 * motionScale + i / outerCount) % 1,
      });
    }

    // Inner 6 luminous bioluminescent petals offset halfway
    const innerCount = 6;
    for (let i = 0; i < innerCount; i += 1) {
      const innerWave = Math.sin(elapsed * 1.85 * motionScale + i * 1.1 + 0.6);
      const angle =
        (Math.PI * 2 * i) / innerCount +
        Math.PI / innerCount -
        elapsed * 0.04 * motionScale +
        innerWave * 0.042;
      this._drawPetal(ctx, {
        angle,
        length: 78 + breath * 4 + this._pulseBoost * 9 + innerWave * 2.8,
        width: 26 + this._pulseBoost * 2.2,
        fillTop: `rgba(${accentRgb}, ${0.48 + this._pulseBoost * 0.16})`,
        fillBase: emerald.rich,
        stroke: gold.bright,
        veinColor: `rgba(247, 233, 198, ${0.48 + this._pulseBoost * 0.25})`,
        veinPulseT: (elapsed * 0.45 * motionScale + i / innerCount) % 1,
      });
    }

    // Radiant golden stamen crown
    const coreRadius = 18 + breath * 2.5 + this._pulseBoost * 4;
    const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, coreRadius * 1.9);
    coreGrad.addColorStop(0, '#ffffff');
    coreGrad.addColorStop(0.28, gold.pale);
    coreGrad.addColorStop(0.62, accent);
    coreGrad.addColorStop(1, 'rgba(110, 242, 214, 0)');

    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreRadius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting golden pollen crown motes
    ctx.fillStyle = '#fff9e6';
    for (let i = 0; i < 6; i += 1) {
      const a = (Math.PI * 2 * i) / 6 + elapsed * 0.35 * motionScale;
      const r = 16 + breath * 2 + this._pulseBoost * 3;
      ctx.globalAlpha = 0.72 + breath * 0.22;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.0 + this._pulseBoost * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Fine gold core seal ring
    ctx.strokeStyle = gold.pale;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw an individual botanical petal with translucent gradient and central vein.
   */
  _drawPetal(ctx, { angle, length, width, fillTop, fillBase, stroke, veinColor, veinPulseT = 0.5 }) {
    ctx.save();
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(0, 0, 0, -length);
    grad.addColorStop(0, fillBase);
    grad.addColorStop(0.65, fillTop);
    grad.addColorStop(1, 'rgba(247, 233, 198, 0.72)');

    ctx.fillStyle = grad;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.15;

    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.bezierCurveTo(width, -length * 0.35, width * 0.72, -length * 0.8, 0, -length);
    ctx.bezierCurveTo(-width * 0.72, -length * 0.8, -width, -length * 0.35, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Delicate glowing central botanical vein & nectar shimmer bead
    ctx.strokeStyle = veinColor;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(0, -length * 0.82);
    ctx.stroke();

    const pulseY = lerp(-14, -length * 0.82, veinPulseT);
    ctx.fillStyle = '#fff9e6';
    ctx.globalAlpha = Math.sin(veinPulseT * Math.PI) * 0.62;
    ctx.beginPath();
    ctx.arc(0, pulseY, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

