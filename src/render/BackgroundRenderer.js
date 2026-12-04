/**
 * Multi-layered conservatory background renderer combining an offscreen-cached
 * architectural glasshouse backdrop with lightweight animated volumetric rays
 * and antique gold filigree framing.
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
  }

  /**
   * Return ordered render layers for registration with CanvasEngine.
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
      {
        id: 'conservatory-glass-framing',
        order: LAYERS.GLASS_OVERLAY,
        render: (_ctx, _metrics, elapsed, engine) => {
          this._renderGlassFrame(elapsed, engine);
        },
      },
    ];
  }

  /**
   * Draw offscreen-baked conservatory depths, regenerating only on size/DPR changes.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} metrics
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderBakedBackdrop(ctx, metrics, engine) {
    const key = `${metrics.pixelWidth}x${metrics.pixelHeight}@${metrics.scale.toFixed(3)}`;
    if (!this._backdropCanvas || this._cachedKey !== key) {
      this._bakeBackdrop(metrics, engine);
      this._cachedKey = key;
    }

    ctx.drawImage(this._backdropCanvas, 0, 0, metrics.cssWidth, metrics.cssHeight);
  }

  /**
   * Pre-render static emerald dome washes, glass mullions, and botanical silhouettes.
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

    bCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);

    // 1. Deep emerald radial conservatory dome wash
    const cx = metrics.cssWidth * 0.5;
    const cy = metrics.cssHeight * 0.4;
    const outerRadius = Math.hypot(metrics.cssWidth, metrics.cssHeight) * 0.68;

    const bgGrad = bCtx.createRadialGradient(cx, cy, 20, cx, cy, outerRadius);
    bgGrad.addColorStop(0, emerald.rich);
    bgGrad.addColorStop(0.38, emerald.mid);
    bgGrad.addColorStop(0.74, emerald.deep);
    bgGrad.addColorStop(1, emerald.abyss);
    bCtx.fillStyle = bgGrad;
    bCtx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

    // 2. Logical space botanical conservatory arches & silhouette foliage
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

    // Distant conservatory cathedral ribs (soft muted emerald-gold glass lines)
    bCtx.strokeStyle = 'rgba(201, 164, 92, 0.1)';
    bCtx.lineWidth = 1.4;
    const ribRadii = [0.28, 0.39, 0.5];
    for (const factor of ribRadii) {
      bCtx.beginPath();
      bCtx.ellipse(w * 0.5, h * 0.92, w * factor, h * (factor + 0.34), 0, Math.PI, Math.PI * 2);
      bCtx.stroke();
    }

    // Radial skylight spokes
    bCtx.strokeStyle = 'rgba(201, 164, 92, 0.065)';
    bCtx.lineWidth = 1;
    const hubX = w * 0.5;
    const hubY = h * 0.92;
    for (let i = 1; i <= 7; i += 1) {
      const angle = Math.PI + (Math.PI * i) / 8;
      bCtx.beginPath();
      bCtx.moveTo(hubX + Math.cos(angle) * (w * 0.22), hubY + Math.sin(angle) * (h * 0.42));
      bCtx.lineTo(hubX + Math.cos(angle) * (w * 0.62), hubY + Math.sin(angle) * (h * 0.96));
      bCtx.stroke();
    }

    // Distant silhouette botanical fronds framing left & right canopy
    this._drawCanopyFronds(bCtx, w, h);

    bCtx.restore();

    // 3. Cached vignette overlay in full screen space
    bCtx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
    const vignette = this.assetManager.get('conservatory-vignette');
    if (vignette) {
      bCtx.save();
      bCtx.globalAlpha = 0.72;
      bCtx.drawImage(vignette, 0, 0, metrics.cssWidth, metrics.cssHeight);
      bCtx.restore();
    }

    // Keep reference check clean for callers passing engine
    void engine;
  }

  /**
   * Draw subtle silhouette botanical leaves along peripheral conservatory edges.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w
   * @param {number} h
   */
  _drawCanopyFronds(ctx, w, h) {
    const fronds = [
      { x: 40, y: 120, angle: 0.52, scale: 1.0, alpha: 0.22 },
      { x: 95, y: 635, angle: -0.68, scale: 1.15, alpha: 0.24 },
      { x: w - 40, y: 120, angle: Math.PI - 0.52, scale: 1.0, alpha: 0.22 },
      { x: w - 95, y: 635, angle: Math.PI + 0.68, scale: 1.15, alpha: 0.24 },
    ];

    for (const frond of fronds) {
      ctx.save();
      ctx.translate(frond.x, frond.y);
      ctx.rotate(frond.angle);
      ctx.scale(frond.scale, frond.scale);
      ctx.fillStyle = `rgba(5, 22, 16, ${frond.alpha})`;
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.08)';
      ctx.lineWidth = 1;

      // Central stem
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(85, -18, 175, 4);
      ctx.stroke();

      // Paired botanical leaflets
      for (let i = 0; i < 6; i += 1) {
        const t = (i + 1) / 7;
        const bx = t * 165;
        const by = -Math.sin(t * Math.PI) * 10;
        const len = 36 * (1 - t * 0.42);
        const wid = 11 * (1 - t * 0.35);

        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(bx, by);
          ctx.quadraticCurveTo(bx + len * 0.45, by + side * wid * 1.4, bx + len, by + side * wid * 0.3);
          ctx.quadraticCurveTo(bx + len * 0.45, by + side * wid * 0.2, bx, by);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  /**
   * Render softly drifting skylight shafts and ambient caustic glow.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} metrics
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderAtmosphere(ctx, metrics, elapsed, engine) {
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 0.8);
    const cx = metrics.cssWidth * 0.5;
    const cy = metrics.cssHeight * 0.42;
    const radius = Math.hypot(metrics.cssWidth, metrics.cssHeight) * 0.46;

    // Warm golden-cyan central botanical radiance
    const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius);
    aura.addColorStop(0, `rgba(110, 242, 214, ${0.065 + breath * 0.035})`);
    aura.addColorStop(0.45, `rgba(201, 164, 92, ${0.04 + breath * 0.025})`);
    aura.addColorStop(1, 'rgba(7, 29, 21, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

    if (!this.performanceManager.tier.volumetricRays) return;

    engine.withLogicalSpace((lCtx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;
      lCtx.save();
      lCtx.globalCompositeOperation = 'screen';

      const beams = [
        { x: w * 0.24, width: 170, sway: 0.35, phase: 0.2, alpha: 0.055 },
        { x: w * 0.5, width: 240, sway: 0.25, phase: 1.4, alpha: 0.07 },
        { x: w * 0.76, width: 165, sway: 0.38, phase: 2.7, alpha: 0.05 },
      ];

      for (const beam of beams) {
        const drift = Math.sin(elapsed * beam.sway + beam.phase) * 26;
        const topX = beam.x + drift;
        const bottomX = beam.x + 120 + drift * 1.3;

        const beamGrad = lCtx.createLinearGradient(topX, 0, bottomX, h * 0.92);
        beamGrad.addColorStop(0, `rgba(247, 233, 198, ${beam.alpha})`);
        beamGrad.addColorStop(0.55, `rgba(110, 242, 214, ${beam.alpha * 0.55})`);
        beamGrad.addColorStop(1, 'rgba(110, 242, 214, 0)');

        lCtx.fillStyle = beamGrad;
        lCtx.beginPath();
        lCtx.moveTo(topX - beam.width * 0.38, -20);
        lCtx.lineTo(topX + beam.width * 0.38, -20);
        lCtx.lineTo(bottomX + beam.width * 0.85, h + 20);
        lCtx.lineTo(bottomX - beam.width * 0.55, h + 20);
        lCtx.closePath();
        lCtx.fill();
      }

      lCtx.restore();
    });
  }

  /**
   * Render delicate architectural antique-gold glass pane border & corner filigree.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderGlassFrame(elapsed, engine) {
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 0.85);
    const pad = this.config.VIEWPORT.safePadding;

    engine.withLogicalSpace((lCtx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;

      lCtx.save();
      lCtx.strokeStyle = 'rgba(201, 164, 92, 0.16)';
      lCtx.lineWidth = 1.25;
      lCtx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      // Skylight arch accent
      lCtx.beginPath();
      lCtx.ellipse(w * 0.5, h * 0.5, w * 0.44, h * 0.41, 0, Math.PI * 1.08, Math.PI * 1.92);
      lCtx.strokeStyle = `rgba(235, 208, 139, ${0.13 + breath * 0.06})`;
      lCtx.lineWidth = 1.35;
      lCtx.stroke();

      // Corner filigree sprites
      const filigree = this.assetManager.get('filigree-corner');
      if (filigree) {
        const fSize = 72;
        const inset = pad - 4;
        const corners = [
          { x: inset, y: inset, sx: 1, sy: 1 },
          { x: w - inset, y: inset, sx: -1, sy: 1 },
          { x: inset, y: h - inset, sx: 1, sy: -1 },
          { x: w - inset, y: h - inset, sx: -1, sy: -1 },
        ];

        for (const corner of corners) {
          lCtx.save();
          lCtx.translate(corner.x, corner.y);
          lCtx.scale(corner.sx, corner.sy);
          lCtx.drawImage(filigree, 0, 0, fSize, fSize);
          lCtx.restore();
        }
      }

      lCtx.restore();
    });
  }
}

