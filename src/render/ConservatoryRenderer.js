import { clamp, lerp } from '../utils/math.js';

const BLEED = 44;

/**
 * Multi-layer Magical Glass Conservatory renderer featuring an offscreen-cached
 * Victorian glasshouse, layered botanical foliage, swaying hanging vines,
 * glowing bioluminescent plants, glass reflections, and cursor parallax.
 */
export class ConservatoryRenderer {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('../core/AssetManager.js').AssetManager} assetManager
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(config, assetManager, performanceManager) {
    this.config = config;
    this.assetManager = assetManager;
    this.performanceManager = performanceManager;

    this.calmMotion = false;
    this.accentKey = 'cyan';

    this._pointerX = 0;
    this._pointerY = 0;
    this._targetPointerX = 0;
    this._targetPointerY = 0;

    this._greenhouseBuffer = null;
    this._floraStaticBuffer = null;
    this._glassSheenSprites = {};
    this._cachedDprKey = '';
    this._glowSprites = this._buildFlowerGlowSprites();
  }

  /**
   * Return depth-sorted conservatory layers for CanvasEngine registration.
   * @returns {Array<Object>}
   */
  getLayers() {
    const { LAYERS } = this.config;
    return [
      {
        id: 'conservatory-glass-architecture',
        order: LAYERS.CONSERVATORY_DEPTH,
        update: (dt) => this.update(dt),
        render: (_ctx, metrics, elapsed, engine) => {
          this._renderGreenhouseLayer(metrics, elapsed, engine);
        },
      },
      {
        id: 'conservatory-botanical-scenery',
        order: LAYERS.CONSERVATORY_SCENERY,
        render: (_ctx, metrics, elapsed, engine) => {
          this._renderBotanicalLayer(metrics, elapsed, engine);
        },
      },
      {
        id: 'conservatory-glass-reflections',
        order: LAYERS.GLASS_OVERLAY,
        render: (_ctx, metrics, elapsed, engine) => {
          this._renderGlassReflectionsAndFrame(metrics, elapsed, engine);
        },
      },
    ];
  }

  /**
   * Set normalized pointer coordinates [-1, 1] for smooth multi-layer parallax.
   * @param {number} nx
   * @param {number} ny
   */
  setPointerParallax(nx, ny) {
    this._targetPointerX = clamp(nx, -1, 1);
    this._targetPointerY = clamp(ny, -1, 1);
  }

  /**
   * Switch botanical luminescence mood ('cyan' | 'amber').
   * @param {string} accentKey
   */
  setAccent(accentKey) {
    const next = accentKey === 'amber' ? 'amber' : 'cyan';
    if (this.accentKey !== next) {
      this.accentKey = next;
      this._cachedDprKey = '';
    }
  }

  /**
   * Enable or disable calm-motion amplitude scaling.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
  }

  /**
   * Smoothly interpolate parallax coordinates.
   * @param {number} dt
   */
  update(dt) {
    const smooth = 1 - Math.exp(-dt * 4.0);
    this._pointerX = lerp(this._pointerX, this._targetPointerX, smooth);
    this._pointerY = lerp(this._pointerY, this._targetPointerY, smooth);
  }

  /**
   * Layer 1: Offscreen-cached monumental glass greenhouse structure with slow parallax.
   */
  _renderGreenhouseLayer(metrics, elapsed, engine) {
    this._ensureBakedBuffers(metrics);

    const motion = this.calmMotion ? 0.25 : 1;
    const pBack = this.config.CONSERVATORY.parallaxBack * motion;
    const px = -this._pointerX * pBack + Math.sin(elapsed * 0.16 * motion) * 2.5;
    const py = -this._pointerY * (pBack * 0.65);

    engine.withLogicalSpace((ctx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;
      ctx.drawImage(
        this._greenhouseBuffer,
        -BLEED + px,
        -BLEED + py,
        w + BLEED * 2,
        h + BLEED * 2
      );
    });
  }

  /**
   * Layer 2: Cached midground botanical beds + live swaying hanging vines & glowing flowers.
   */
  _renderBotanicalLayer(metrics, elapsed, engine) {
    this._ensureBakedBuffers(metrics);

    const motion = this.calmMotion ? 0.25 : 1;
    const pMid = this.config.CONSERVATORY.parallaxMid * motion;
    const px = -this._pointerX * pMid;
    const py = -this._pointerY * (pMid * 0.65);

    engine.withLogicalSpace((ctx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;

      ctx.save();
      ctx.translate(px, py);

      // Static lush fern beds & broad-leaf foliage offscreen buffer
      ctx.drawImage(this._floraStaticBuffer, -BLEED, -BLEED, w + BLEED * 2, h + BLEED * 2);

      // Animated cascading vines from the upper greenhouse arches
      this._drawHangingVines(ctx, w, h, elapsed, motion);

      // Animated glowing botanical flowers in left & right terrarium alcoves
      this._drawGlowingFloraClusters(ctx, w, h, elapsed, motion);

      ctx.restore();
    });
  }

  /**
   * Layer 3: Animated glass dome reflections, foreground foliage tips, and filigree border.
   */
  _renderGlassReflectionsAndFrame(_metrics, elapsed, engine) {
    const motion = this.calmMotion ? 0.25 : 1;
    const pFore = this.config.CONSERVATORY.parallaxFore * motion;
    const px = -this._pointerX * pFore;
    const py = -this._pointerY * (pFore * 0.6);
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 0.85 * motion);
    const pad = this.config.VIEWPORT.safePadding;

    engine.withLogicalSpace((ctx, lMetrics) => {
      const { logicalWidth: w, logicalHeight: h } = lMetrics;

      // 1. Animated specular glass reflections sweeping gently across curved dome panes
      if (this.performanceManager.tier.glassReflections) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';

        const sweep = ((elapsed * 0.055 * motion) % 1.6) - 0.3;
        const x1 = w * sweep;
        const isAmber = this.accentKey === 'amber';
        const sheenSprite = this._ensureGlassSheenSprite(isAmber ? 'amber' : 'cyan');

        ctx.save();
        ctx.globalAlpha = 0.78 + breath * 0.25;
        ctx.translate(x1, 0);
        ctx.transform(1, 0, -0.35, 1, 0, 0);
        ctx.drawImage(sheenSprite, -135, 0, 290, h);
        ctx.restore();

        // Subtle curved glass skylight highlight arcs & counter-reflection prism
        ctx.strokeStyle = `rgba(247, 233, 198, ${0.06 + breath * 0.04})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(w * 0.5 + px * 0.2, h * 0.48, w * 0.42, h * 0.39, 0, Math.PI * 1.14, Math.PI * 1.44);
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(w * 0.5 + px * 0.2, h * 0.48, w * 0.42, h * 0.39, 0, Math.PI * 1.62, Math.PI * 1.86);
        ctx.stroke();

        ctx.strokeStyle = isAmber ? `rgba(168, 139, 255, ${0.05 + breath * 0.03})` : `rgba(110, 242, 214, ${0.05 + breath * 0.03})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(w * 0.5 - px * 0.15, h * 0.5, w * 0.44, h * 0.41, 0, Math.PI * 1.24, Math.PI * 1.38);
        ctx.stroke();

        ctx.restore();
      }

      // 2. Foreground extreme-corner silhouetted fern tips for deep foreground parallax
      ctx.save();
      ctx.translate(px, py);
      this._drawForegroundLeafTip(ctx, -18, h + 16, -0.58, 1.35, elapsed, motion);
      this._drawForegroundLeafTip(ctx, w + 18, h + 16, Math.PI + 0.58, 1.35, elapsed + 1.4, motion);
      ctx.restore();

      // 3. Architectural antique-gold conservatory frame & corner filigree
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.16)';
      ctx.lineWidth = 1.25;
      ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

      const filigree = this.assetManager.get('filigree-corner');
      if (filigree) {
        const fSize = 70;
        const inset = pad - 4;
        const corners = [
          { x: inset, y: inset, sx: 1, sy: 1 },
          { x: w - inset, y: inset, sx: -1, sy: 1 },
          { x: inset, y: h - inset, sx: 1, sy: -1 },
          { x: w - inset, y: h - inset, sx: -1, sy: -1 },
        ];
        for (const corner of corners) {
          ctx.save();
          ctx.translate(corner.x, corner.y);
          ctx.scale(corner.sx, corner.sy);
          ctx.drawImage(filigree, 0, 0, fSize, fSize);
          ctx.restore();
        }
      }
      ctx.restore();
    });
  }

  /**
   * Ensure offscreen greenhouse and static flora buffers are baked for current DPR/tier.
   */
  _ensureBakedBuffers(metrics) {
    const scaleKey = `${metrics.dpr.toFixed(2)}@${this.performanceManager.currentTierKey}:${this.accentKey}`;
    if (this._greenhouseBuffer && this._floraStaticBuffer && this._cachedDprKey === scaleKey) {
      return;
    }
    this._cachedDprKey = scaleKey;
    this._bakeGreenhouse(metrics);
    this._bakeStaticFlora(metrics);
  }

  /**
   * Pre-bake the monumental 3-bay Gothic-Victorian glasshouse architecture.
   */
  _bakeGreenhouse(metrics) {
    const w = metrics.logicalWidth;
    const h = metrics.logicalHeight;
    const bufW = Math.round((w + BLEED * 2) * metrics.dpr);
    const bufH = Math.round((h + BLEED * 2) * metrics.dpr);

    if (!this._greenhouseBuffer) {
      this._greenhouseBuffer = document.createElement('canvas');
    }
    this._greenhouseBuffer.width = bufW;
    this._greenhouseBuffer.height = bufH;

    const ctx = this._greenhouseBuffer.getContext('2d');
    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, metrics.dpr * BLEED, metrics.dpr * BLEED);

    const { gold } = this.config.PALETTE;
    const isAmber = this.accentKey === 'amber';

    // 1. Translucent tinted glass dome fill inside the conservatory silhouette
    const glassGrad = ctx.createLinearGradient(0, 20, 0, h * 0.85);
    if (isAmber) {
      glassGrad.addColorStop(0, 'rgba(66, 38, 108, 0.28)');
      glassGrad.addColorStop(0.5, 'rgba(26, 14, 52, 0.16)');
      glassGrad.addColorStop(1, 'rgba(8, 5, 19, 0.34)');
    } else {
      glassGrad.addColorStop(0, 'rgba(24, 86, 65, 0.22)');
      glassGrad.addColorStop(0.5, 'rgba(13, 52, 38, 0.12)');
      glassGrad.addColorStop(1, 'rgba(4, 18, 13, 0.28)');
    }

    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.moveTo(40, h);
    ctx.lineTo(40, h * 0.34);
    ctx.quadraticCurveTo(w * 0.14, h * 0.1, w * 0.28, h * 0.16);
    ctx.quadraticCurveTo(w * 0.5, -26, w * 0.72, h * 0.16);
    ctx.quadraticCurveTo(w * 0.86, h * 0.1, w - 40, h * 0.34);
    ctx.lineTo(w - 40, h);
    ctx.closePath();
    ctx.fill();

    // 2. Central cathedral skylight ribs & radial transoms
    const hubX = w * 0.5;
    const hubY = h * 0.94;
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.18)';
    ctx.lineWidth = 2.0;

    for (const rScale of [0.29, 0.4, 0.51]) {
      ctx.beginPath();
      ctx.ellipse(hubX, hubY, w * rScale, h * (rScale + 0.36), 0, Math.PI * 1.03, Math.PI * 1.97);
      ctx.stroke();
    }

    // Main structural vertical glasshouse pillars (4 grand stanchions)
    const pillars = [w * 0.08, w * 0.27, w * 0.73, w * 0.92];
    for (const px of pillars) {
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.22)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(px, h * 0.16);
      ctx.lineTo(px, h + 12);
      ctx.stroke();

      // Fine inner brass highlight along pillar
      ctx.strokeStyle = 'rgba(247, 233, 198, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 2, h * 0.16);
      ctx.lineTo(px + 2, h + 12);
      ctx.stroke();
    }

    // Side lancet arches framing left and right greenhouse bays
    const sideBays = [
      { cx: w * 0.175, rx: w * 0.095, ry: 120, topY: 165 },
      { cx: w * 0.825, rx: w * 0.095, ry: 120, topY: 165 },
    ];
    for (const bay of sideBays) {
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.2)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(bay.cx, bay.topY + bay.ry, bay.rx, bay.ry, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Inner mullion spoke
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.1)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bay.cx, bay.topY);
      ctx.lineTo(bay.cx, h);
      ctx.stroke();
    }

    // Radial fan-light mullions in the central rose dome
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.12)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i <= 9; i += 1) {
      const a = Math.PI + (Math.PI * i) / 10;
      ctx.beginPath();
      ctx.moveTo(hubX + Math.cos(a) * (w * 0.24), hubY + Math.sin(a) * (h * 0.45));
      ctx.lineTo(hubX + Math.cos(a) * (w * 0.62), hubY + Math.sin(a) * (h * 0.96));
      ctx.stroke();
    }

    // Top central ornate brass conservatory rosette apex + Wing II Sanctuary symmetry medallion
    ctx.save();
    ctx.translate(w * 0.5, 48);
    ctx.strokeStyle = isAmber ? 'rgba(255, 190, 92, 0.34)' : 'rgba(235, 208, 139, 0.28)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (Math.PI * 2 * i) / 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 22);
      ctx.stroke();
    }
    ctx.fillStyle = isAmber ? '#a88bff' : gold.bright;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (isAmber) {
      // Wing II Resonance Sanctuary eastern twin tier mezzanines & center tuning filigree
      ctx.save();
      ctx.strokeStyle = 'rgba(168, 139, 255, 0.19)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(w * 0.34, h * 0.49);
      ctx.lineTo(w * 0.94, h * 0.49);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const py of [248, 458]) {
        ctx.strokeStyle = 'rgba(255, 190, 92, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(w * 0.925, py, 74, Math.PI * 0.65, Math.PI * 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Lower conservatory stone & antique-brass terrace ledge
    const ledgeGrad = ctx.createLinearGradient(0, h - 78, 0, h + 20);
    if (isAmber) {
      ledgeGrad.addColorStop(0, 'rgba(38, 22, 66, 0.48)');
      ledgeGrad.addColorStop(0.5, 'rgba(14, 9, 28, 0.90)');
      ledgeGrad.addColorStop(1, '#04020b');
    } else {
      ledgeGrad.addColorStop(0, 'rgba(13, 46, 34, 0.42)');
      ledgeGrad.addColorStop(0.5, 'rgba(6, 23, 17, 0.88)');
      ledgeGrad.addColorStop(1, '#020b08');
    }
    ctx.fillStyle = ledgeGrad;
    ctx.fillRect(-BLEED, h - 74, w + BLEED * 2, 120);

    ctx.strokeStyle = 'rgba(201, 164, 92, 0.24)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-BLEED, h - 74);
    ctx.lineTo(w + BLEED, h - 74);
    ctx.stroke();
  }

  /**
   * Pre-bake midground lush ferns, broad tropical fronds, and arched ivy silhouettes.
   */
  _bakeStaticFlora(metrics) {
    const w = metrics.logicalWidth;
    const h = metrics.logicalHeight;
    const bufW = Math.round((w + BLEED * 2) * metrics.dpr);
    const bufH = Math.round((h + BLEED * 2) * metrics.dpr);

    if (!this._floraStaticBuffer) {
      this._floraStaticBuffer = document.createElement('canvas');
    }
    this._floraStaticBuffer.width = bufW;
    this._floraStaticBuffer.height = bufH;

    const ctx = this._floraStaticBuffer.getContext('2d');
    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, metrics.dpr * BLEED, metrics.dpr * BLEED);

    const isAmber = this.accentKey === 'amber';
    // Botanical fern clusters framing lower-left, lower-right, and upper-side alcoves
    const fernClusters = isAmber
      ? [
          { x: 42, y: h - 35, angle: -0.95, scale: 1.35, color: 'rgba(24, 15, 46, 0.92)' },
          { x: 118, y: h - 24, angle: -0.52, scale: 1.15, color: 'rgba(34, 21, 60, 0.84)' },
          { x: 195, y: h - 18, angle: -1.18, scale: 0.95, color: 'rgba(28, 17, 52, 0.88)' },
          { x: w - 42, y: h - 35, angle: Math.PI + 0.95, scale: 1.35, color: 'rgba(24, 15, 46, 0.92)' },
          { x: w - 118, y: h - 24, angle: Math.PI + 0.52, scale: 1.15, color: 'rgba(34, 21, 60, 0.84)' },
          { x: w - 195, y: h - 18, angle: Math.PI + 1.18, scale: 0.95, color: 'rgba(28, 17, 52, 0.88)' },
          { x: 25, y: 155, angle: 0.42, scale: 1.1, color: 'rgba(18, 11, 36, 0.84)' },
          { x: w - 25, y: 155, angle: Math.PI - 0.42, scale: 1.1, color: 'rgba(18, 11, 36, 0.84)' },
        ]
      : [
          { x: 42, y: h - 35, angle: -0.95, scale: 1.35, color: 'rgba(8, 36, 26, 0.92)' },
          { x: 118, y: h - 24, angle: -0.52, scale: 1.15, color: 'rgba(13, 52, 38, 0.84)' },
          { x: 195, y: h - 18, angle: -1.18, scale: 0.95, color: 'rgba(10, 42, 30, 0.88)' },
          { x: w - 42, y: h - 35, angle: Math.PI + 0.95, scale: 1.35, color: 'rgba(8, 36, 26, 0.92)' },
          { x: w - 118, y: h - 24, angle: Math.PI + 0.52, scale: 1.15, color: 'rgba(13, 52, 38, 0.84)' },
          { x: w - 195, y: h - 18, angle: Math.PI + 1.18, scale: 0.95, color: 'rgba(10, 42, 30, 0.88)' },
          { x: 25, y: 155, angle: 0.42, scale: 1.1, color: 'rgba(7, 30, 22, 0.8)' },
          { x: w - 25, y: 155, angle: Math.PI - 0.42, scale: 1.1, color: 'rgba(7, 30, 22, 0.8)' },
        ];

    for (const f of fernClusters) {
      this._drawFernFrond(ctx, f.x, f.y, f.angle, f.scale, f.color);
    }

    // Broad sculpted emerald-velvet leaves with subtle gold leaf-vein highlights
    const broadLeaves = [
      { x: 64, y: h - 50, rot: -0.75, len: 138, wid: 48 },
      { x: 154, y: h - 58, rot: -0.32, len: 112, wid: 40 },
      { x: w - 64, y: h - 50, rot: 0.75, len: 138, wid: 48 },
      { x: w - 154, y: h - 58, rot: 0.32, len: 112, wid: 40 },
    ];

    for (const leaf of broadLeaves) {
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.rot);

      const grad = ctx.createLinearGradient(0, 0, 0, -leaf.len);
      if (isAmber) {
        grad.addColorStop(0, '#0f0a21');
        grad.addColorStop(0.65, '#251a48');
        grad.addColorStop(1, '#412b68');
      } else {
        grad.addColorStop(0, '#051a12');
        grad.addColorStop(0.65, '#0f3c2c');
        grad.addColorStop(1, '#1d6148');
      }

      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.24)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(leaf.wid, -leaf.len * 0.35, leaf.wid * 0.85, -leaf.len * 0.8, 0, -leaf.len);
      ctx.bezierCurveTo(-leaf.wid * 0.85, -leaf.len * 0.8, -leaf.wid, -leaf.len * 0.35, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Delicate central vein
      ctx.strokeStyle = 'rgba(235, 208, 139, 0.16)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, -leaf.len * 0.86);
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Draw an organic multi-leaflet botanical fern frond.
   */
  _drawFernFrond(ctx, x, y, angle, scale, fillColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    ctx.fillStyle = fillColor;
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.14)';
    ctx.lineWidth = 1.1;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(92, -20, 185, 6);
    ctx.stroke();

    for (let i = 0; i < 8; i += 1) {
      const t = (i + 1) / 9;
      const bx = t * 172;
      const by = -Math.sin(t * Math.PI) * 12;
      const len = 38 * (1 - t * 0.45);
      const wid = 10 * (1 - t * 0.36);

      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx + len * 0.45, by + side * wid * 1.45, bx + len, by + side * wid * 0.25);
        ctx.quadraticCurveTo(bx + len * 0.45, by + side * wid * 0.2, bx, by);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Render swaying hanging botanical vines draped from upper glass arches.
   */
  _drawHangingVines(ctx, w, _h, elapsed, motion) {
    const isAmber = this.accentKey === 'amber';
    const bloomGlow = isAmber ? 'amber' : 'cyan';

    const vines = [
      { x: w * 0.13, y: 18, drop: 155, sway: 9, phase: 0.4, nodes: 3 },
      { x: w * 0.23, y: 12, drop: 118, sway: 7, phase: 1.9, nodes: 2 },
      { x: w * 0.77, y: 12, drop: 124, sway: 8, phase: 2.8, nodes: 2 },
      { x: w * 0.87, y: 18, drop: 168, sway: 10, phase: 4.1, nodes: 3 },
    ];

    for (const vine of vines) {
      const tipSway = Math.sin(elapsed * 0.85 * motion + vine.phase) * vine.sway * motion;
      const tipX = vine.x + tipSway;
      const tipY = vine.y + vine.drop;

      ctx.save();
      ctx.strokeStyle = isAmber ? 'rgba(88, 62, 132, 0.82)' : 'rgba(29, 97, 72, 0.82)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(vine.x, vine.y);
      ctx.quadraticCurveTo(vine.x + tipSway * 0.35, vine.y + vine.drop * 0.55, tipX, tipY);
      ctx.stroke();

      // Small curved leaves & glowing pendant lantern-buds along vine
      for (let i = 1; i <= vine.nodes; i += 1) {
        const t = i / (vine.nodes + 0.3);
        const lx = vine.x + tipSway * t * t;
        const ly = vine.y + vine.drop * t;

        ctx.fillStyle = isAmber ? '#2f2054' : '#15503b';
        ctx.beginPath();
        ctx.ellipse(lx + (i % 2 === 0 ? 8 : -8), ly - 4, 8, 3.6, i % 2 === 0 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();

        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 1.6 * motion + vine.phase + i);
        this._drawGlowBloom(ctx, lx, ly + 4, 18 * pulse, bloomGlow, 0.75 * pulse);
      }
      ctx.restore();
    }
  }

  /**
   * Render glowing bioluminescent plant clusters rooted in left & right conservatory beds.
   */
  _drawGlowingFloraClusters(ctx, w, h, elapsed, motion) {
    const primaryGlow = this.accentKey === 'amber' ? 'amber' : 'cyan';
    const secondaryGlow = this.accentKey === 'amber' ? 'violet' : 'jade';

    const stems = [
      // Left Sanctuary Flora (Bell-Orchids)
      { bx: 88, by: h - 55, tx: 112, ty: h - 188, phase: 0.3, glow: primaryGlow, size: 32 },
      { bx: 122, by: h - 50, tx: 162, ty: h - 152, phase: 1.5, glow: secondaryGlow, size: 26 },
      { bx: 168, by: h - 46, tx: 196, ty: h - 118, phase: 2.6, glow: 'gold', size: 22 },
      // Right Sanctuary Flora (Sun-Chalices & Moonlit Blooms)
      { bx: w - 88, by: h - 55, tx: w - 116, ty: h - 196, phase: 0.9, glow: primaryGlow, size: 34 },
      { bx: w - 130, by: h - 50, tx: w - 168, ty: h - 158, phase: 2.1, glow: 'gold', size: 27 },
      { bx: w - 178, by: h - 46, tx: w - 208, ty: h - 122, phase: 3.4, glow: secondaryGlow, size: 24 },
    ];

    for (const s of stems) {
      const sway = Math.sin(elapsed * 1.05 * motion + s.phase) * 9 * motion;
      const headX = s.tx + sway;
      const headY = s.ty + Math.abs(sway) * 0.15;
      const pulse = 0.78 + 0.22 * Math.sin(elapsed * 1.8 * motion + s.phase);

      // Curved luminous-tipped stem
      ctx.save();
      ctx.strokeStyle = 'rgba(201, 164, 92, 0.45)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(s.bx, s.by);
      ctx.quadraticCurveTo((s.bx + headX) * 0.5 - 12, (s.by + headY) * 0.5, headX, headY);
      ctx.stroke();

      // Delicate glowing petals around bloom tip
      ctx.translate(headX, headY);
      for (let p = 0; p < 4; p += 1) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * p) / 4 + elapsed * 0.08 * motion);
        ctx.fillStyle = s.glow === 'amber' ? 'rgba(255, 190, 92, 0.38)' : 'rgba(110, 242, 214, 0.36)';
        ctx.strokeStyle = 'rgba(247, 233, 198, 0.48)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.ellipse(0, -7, 3.6, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      // Pre-baked soft radial bloom halo
      this._drawGlowBloom(ctx, headX, headY, s.size * pulse, s.glow, 0.85 * pulse);
    }
  }

  /**
   * Draw foreground corner leaf tip silhouette for rich foreground parallax.
   */
  _drawForegroundLeafTip(ctx, x, y, baseAngle, scale, elapsed, motion) {
    const sway = Math.sin(elapsed * 0.7 * motion) * 0.035;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(baseAngle + sway);
    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(2, 11, 8, 0.86)';
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(55, -24, 128, -4);
    ctx.quadraticCurveTo(58, 18, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Stamp a pre-baked radial glow sprite + bright stamen point at (x, y).
   */
  _drawGlowBloom(ctx, x, y, radius, colorKey, alpha) {
    const sprite = this._glowSprites[colorKey] || this._glowSprites.cyan;
    const size = radius * 2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.drawImage(sprite, x - radius, y - radius, size, size);

    ctx.fillStyle = '#fff9e8';
    ctx.globalAlpha = clamp(alpha * 1.1, 0, 0.95);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.8, radius * 0.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Pre-bake radial glow sprites for conservatory flower luminescence.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildFlowerGlowSprites() {
    const { gold, lumina } = this.config.PALETTE;
    const defs = {
      cyan: { core: '#e9fff9', mid: lumina.cyan, edge: 'rgba(110, 242, 214, 0)' },
      jade: { core: '#e4fff2', mid: lumina.jade, edge: 'rgba(63, 224, 156, 0)' },
      amber: { core: '#fff5e0', mid: lumina.amber, edge: 'rgba(255, 190, 92, 0)' },
      violet: { core: '#f2ecff', mid: lumina.violet, edge: 'rgba(168, 139, 255, 0)' },
      gold: { core: gold.pale, mid: gold.bright, edge: 'rgba(201, 164, 92, 0)' },
    };

    /** @type {Record<string, HTMLCanvasElement>} */
    const sprites = {};
    for (const [key, stops] of Object.entries(defs)) {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 1, half, half, half);
      grad.addColorStop(0, stops.core);
      grad.addColorStop(0.28, stops.mid);
      grad.addColorStop(1, stops.edge);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      sprites[key] = canvas;
    }

    return sprites;
  }

  /**
   * Cache horizontal diagonal sheen gradient strip once per accent palette.
   */
  _ensureGlassSheenSprite(key) {
    if (this._glassSheenSprites[key]) return this._glassSheenSprites[key];

    const alpha = this.config.CONSERVATORY.glassReflectionAlpha;
    const isAmber = key === 'amber';
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 16;
    const gCtx = canvas.getContext('2d');
    const sheenGrad = gCtx.createLinearGradient(0, 0, 128, 0);
    sheenGrad.addColorStop(0, 'rgba(247, 233, 198, 0)');
    sheenGrad.addColorStop(
      0.38,
      isAmber ? `rgba(168, 139, 255, ${alpha * 0.65})` : `rgba(110, 242, 214, ${alpha * 0.58})`
    );
    sheenGrad.addColorStop(
      0.56,
      isAmber ? `rgba(255, 206, 128, ${alpha * 1.08})` : `rgba(247, 233, 198, ${alpha})`
    );
    sheenGrad.addColorStop(1, 'rgba(247, 233, 198, 0)');
    gCtx.fillStyle = sheenGrad;
    gCtx.fillRect(0, 0, 128, 16);

    this._glassSheenSprites[key] = canvas;
    return canvas;
  }
}

