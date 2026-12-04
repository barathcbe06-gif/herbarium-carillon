/**
 * Renders the deep nocturnal emerald conservatory atmosphere, offscreen-cached
 * twilight sky & horizon silhouettes, and dynamic volumetric sunbeams.
 */
export class BackgroundRenderer {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('../core/AssetManager.js').AssetManager} assetManager
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(config, assetManager, performanceManager) {
    this.config = config;
    this.assetManager = assetManager;
    this.performanceManager = performanceManager;

    this._backdropCanvas = null;
    this._cachedKey = '';
    this.calmMotion = false;
    this.accentKey = 'emerald';
  }

  /**
   * Switch conservatory sky & twilight volumetric beam palette (e.g. 'emerald' vs 'amber').
   * @param {string} accentKey
   */
  setAccent(accentKey = 'emerald') {
    const next = accentKey === 'amber' ? 'amber' : 'emerald';
    if (this.accentKey !== next) {
      this.accentKey = next;
      this._cachedKey = '';
    }
  }

  /**
   * Toggle gentle calm-motion mode for atmospheric shafts.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
  }

  /**
   * Return ordered background & volumetric atmosphere layers.
   * @returns {Array<Object>}
   */
  getLayers() {
    const { LAYERS } = this.config;
    return [
      {
        id: 'conservatory-static-backdrop',
        order: LAYERS.DEEP_BACKGROUND,
        render: (ctx, metrics, _elapsed, engine) => {
          this._renderBakedBackdrop(ctx, metrics, engine);
        },
      },
      {
        id: 'conservatory-atmosphere-rays',
        order: LAYERS.ATMOSPHERE_RAYS,
        render: (ctx, metrics, elapsed, engine) => {
          this._renderAtmosphere(ctx, metrics, elapsed, engine);
        },
      },
    ];
  }

  /**
   * Draw offscreen-baked nocturnal canopy wash, regenerating only on size/DPR changes.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} metrics
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderBakedBackdrop(ctx, metrics, engine) {
    const key = `${metrics.pixelWidth}x${metrics.pixelHeight}@${metrics.scale.toFixed(3)}:${this.accentKey}`;
    if (!this._backdropCanvas || this._cachedKey !== key) {
      this._bakeBackdrop(metrics, engine);
      this._cachedKey = key;
    }

    ctx.drawImage(this._backdropCanvas, 0, 0, metrics.cssWidth, metrics.cssHeight);
  }

  /**
   * Pre-render gradient wash, distant mist horizon, and wing-specific sanctuary mood.
   * @param {Object} metrics
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _bakeBackdrop(metrics, engine) {
    if (!this._backdropCanvas) {
      this._backdropCanvas = document.createElement('canvas');
    }
    this._backdropCanvas.width = metrics.pixelWidth;
    this._backdropCanvas.height = metrics.pixelHeight;

    const bCtx = this._backdropCanvas.getContext('2d');
    const { emerald } = this.config.PALETTE;
    const isTwilight = this.accentKey === 'amber';

    bCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);

    // 1. Multi-stop sky wash (Wing I emerald greenhouse vs Wing II indigo-amethyst Sanctuary)
    const cx = metrics.cssWidth * (isTwilight ? 0.48 : 0.52);
    const cy = metrics.cssHeight * (isTwilight ? 0.34 : 0.36);
    const outerRadius = Math.hypot(metrics.cssWidth, metrics.cssHeight) * 0.72;

    const bgGrad = bCtx.createRadialGradient(cx, cy, 18, cx, cy, outerRadius);
    if (isTwilight) {
      bgGrad.addColorStop(0, '#36215c');
      bgGrad.addColorStop(0.32, '#221442');
      bgGrad.addColorStop(0.64, '#130c29');
      bgGrad.addColorStop(0.86, '#090616');
      bgGrad.addColorStop(1, '#04020b');
    } else {
      bgGrad.addColorStop(0, '#164c3a');
      bgGrad.addColorStop(0.32, emerald.rich);
      bgGrad.addColorStop(0.64, emerald.mid);
      bgGrad.addColorStop(0.86, emerald.deep);
      bgGrad.addColorStop(1, emerald.abyss);
    }
    bCtx.fillStyle = bgGrad;
    bCtx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

    // 2. Distant horizon flora & twin conservatory dome silhouettes in logical coordinates
    bCtx.save();
    bCtx.setTransform(
      metrics.dpr * metrics.scale,
      0,
      0,
      metrics.dpr * metrics.scale,
      metrics.dpr * metrics.offsetX,
      metrics.dpr * metrics.offsetY
    );

    const w = metrics.logicalWidth;
    const h = metrics.logicalHeight;

    // Wing II upper twilight constellations & sanctuary dome glow
    if (isTwilight) {
      bCtx.fillStyle = 'rgba(247, 233, 198, 0.42)';
      for (let i = 0; i < 36; i += 1) {
        const sx = ((i * 197 + 41) % Math.max(100, w));
        const sy = 24 + ((i * 89 + 19) % Math.max(80, Math.round(h * 0.44)));
        const sr = (i % 4 === 0) ? 1.6 : 1.0;
        bCtx.beginPath();
        bCtx.arc(sx, sy, sr, 0, Math.PI * 2);
        bCtx.fill();
      }
    }

    // Distant twilight mist band along lower third
    const mistGrad = bCtx.createLinearGradient(0, h * 0.56, 0, h);
    if (isTwilight) {
      mistGrad.addColorStop(0, 'rgba(168, 139, 255, 0)');
      mistGrad.addColorStop(0.55, 'rgba(46, 26, 78, 0.34)');
      mistGrad.addColorStop(1, 'rgba(7, 4, 16, 0.78)');
    } else {
      mistGrad.addColorStop(0, 'rgba(110, 242, 214, 0)');
      mistGrad.addColorStop(0.55, 'rgba(19, 66, 50, 0.28)');
      mistGrad.addColorStop(1, 'rgba(3, 13, 9, 0.72)');
    }
    bCtx.fillStyle = mistGrad;
    bCtx.fillRect(-120, h * 0.56, w + 240, h * 0.48);

    // Soft far silhouette mounds / outer conservatory apses behind glass walls
    bCtx.fillStyle = isTwilight ? 'rgba(12, 7, 24, 0.72)' : 'rgba(4, 20, 14, 0.65)';
    bCtx.beginPath();
    bCtx.moveTo(-100, h + 40);
    bCtx.quadraticCurveTo(w * 0.16, h * 0.68, w * 0.38, h * 0.8);
    bCtx.quadraticCurveTo(w * 0.62, h * 0.64, w * 0.86, h * 0.79);
    bCtx.quadraticCurveTo(w * 1.02, h * 0.72, w + 120, h + 40);
    bCtx.closePath();
    bCtx.fill();

    if (isTwilight) {
      // Distant twin bell-spire silhouettes flanking the eastern sanctum
      bCtx.fillStyle = 'rgba(26, 15, 50, 0.52)';
      for (const spireY of [h * 0.34, h * 0.64]) {
        bCtx.beginPath();
        bCtx.arc(w * 0.91, spireY, 72, Math.PI, Math.PI * 2);
        bCtx.lineTo(w * 0.91 + 72, spireY + 75);
        bCtx.lineTo(w * 0.91 - 72, spireY + 75);
        bCtx.closePath();
        bCtx.fill();
      }
    }

    bCtx.restore();

    // 3. Cached procedural vignette overlay in screen space
    bCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
    const vignette = this.assetManager.get('conservatory-vignette');
    if (vignette) {
      bCtx.save();
      bCtx.globalAlpha = isTwilight ? 0.78 : 0.74;
      bCtx.drawImage(vignette, 0, 0, metrics.cssWidth, metrics.cssHeight);
      bCtx.restore();
    }

    void engine;
  }

  /**
   * Render softly drifting volumetric skylight shafts and horizontal breathing mist.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} metrics
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderAtmosphere(ctx, metrics, elapsed, engine) {
    const motion = this.calmMotion ? 0.3 : 1;
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 0.75 * motion);
    const isTwilight = this.accentKey === 'amber';
    const cx = metrics.cssWidth * 0.52;
    const cy = metrics.cssHeight * 0.4;
    const radius = Math.hypot(metrics.cssWidth, metrics.cssHeight) * 0.48;

    // Wing I emerald-gold radiance vs Wing II twilight amethyst-amber Sanctuary aura
    const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, radius);
    if (isTwilight) {
      aura.addColorStop(0, `rgba(255, 190, 92, ${0.08 + breath * 0.035})`);
      aura.addColorStop(0.45, `rgba(168, 139, 255, ${0.075 + breath * 0.03})`);
      aura.addColorStop(1, 'rgba(9, 6, 22, 0)');
    } else {
      aura.addColorStop(0, `rgba(110, 242, 214, ${0.075 + breath * 0.035})`);
      aura.addColorStop(0.45, `rgba(201, 164, 92, ${0.045 + breath * 0.025})`);
      aura.addColorStop(1, 'rgba(7, 29, 21, 0)');
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

    if (!this.performanceManager.tier.volumetricRays) return;

    engine.withLogicalSpace((lCtx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;
      lCtx.save();
      lCtx.globalCompositeOperation = 'screen';

      const beams = [
        { x: w * 0.18, width: 150, sway: 0.32, phase: 0.2, alpha: 0.055 },
        { x: w * 0.42, width: 220, sway: 0.24, phase: 1.4, alpha: 0.075 },
        { x: w * 0.67, width: 250, sway: 0.28, phase: 2.3, alpha: 0.08 },
        { x: w * 0.87, width: 155, sway: 0.36, phase: 3.1, alpha: 0.05 },
      ];

      for (const beam of beams) {
        const drift = Math.sin(elapsed * beam.sway * motion + beam.phase) * 28 * motion;
        const pulse = 0.8 + 0.2 * Math.sin(elapsed * 0.6 * motion + beam.phase);
        const topX = beam.x + drift;
        const bottomX = beam.x + 135 + drift * 1.25;

        const beamGrad = lCtx.createLinearGradient(topX, 0, bottomX, h * 0.94);
        if (isTwilight) {
          beamGrad.addColorStop(0, `rgba(255, 204, 128, ${beam.alpha * 1.12 * pulse})`);
          beamGrad.addColorStop(0.55, `rgba(168, 139, 255, ${beam.alpha * 0.72 * pulse})`);
          beamGrad.addColorStop(1, 'rgba(168, 139, 255, 0)');
        } else {
          beamGrad.addColorStop(0, `rgba(247, 233, 198, ${beam.alpha * pulse})`);
          beamGrad.addColorStop(0.55, `rgba(110, 242, 214, ${beam.alpha * 0.58 * pulse})`);
          beamGrad.addColorStop(1, 'rgba(110, 242, 214, 0)');
        }

        lCtx.fillStyle = beamGrad;
        lCtx.beginPath();
        lCtx.moveTo(topX - beam.width * 0.36, -24);
        lCtx.lineTo(topX + beam.width * 0.36, -24);
        lCtx.lineTo(bottomX + beam.width * 0.86, h + 24);
        lCtx.lineTo(bottomX - beam.width * 0.52, h + 24);
        lCtx.closePath();
        lCtx.fill();
      }

      // Gently drifting lower conservatory mist ribbon
      const mistOffset = Math.sin(elapsed * 0.22 * motion) * 70;
      const floorGlow = lCtx.createLinearGradient(0, h * 0.72, 0, h + 20);
      if (isTwilight) {
        floorGlow.addColorStop(0, 'rgba(168, 139, 255, 0)');
        floorGlow.addColorStop(0.65, `rgba(168, 139, 255, ${0.055 + breath * 0.028})`);
        floorGlow.addColorStop(1, 'rgba(255, 190, 92, 0.045)');
      } else {
        floorGlow.addColorStop(0, 'rgba(110, 242, 214, 0)');
        floorGlow.addColorStop(0.65, `rgba(63, 224, 156, ${0.04 + breath * 0.02})`);
        floorGlow.addColorStop(1, 'rgba(201, 164, 92, 0.03)');
      }
      lCtx.fillStyle = floorGlow;
      lCtx.fillRect(-80 + mistOffset * 0.3, h * 0.72, w + 160, h * 0.32);

      lCtx.restore();
    });
  }
}
