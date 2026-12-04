import { clamp, randomRange } from '../utils/math.js';

const PRESET_DEFINITIONS = Object.freeze({
  mist: {
    plane: 'back',
    colors: ['mist', 'jade'],
    minSize: 20,
    maxSize: 46,
    minLife: 7.5,
    maxLife: 13.5,
    vxRange: [-8, 8],
    vyRange: [-10, -4],
    swayAmp: 12,
    swayFreq: 0.45,
    alpha: 0.16,
    additive: false,
  },
  dust: {
    plane: 'back',
    colors: ['dust', 'gold'],
    minSize: 2.5,
    maxSize: 6.5,
    minLife: 6.5,
    maxLife: 12.0,
    vxRange: [-14, 14],
    vyRange: [-7, 4],
    swayAmp: 9,
    swayFreq: 0.65,
    alpha: 0.45,
    additive: true,
  },
  pollen: {
    plane: 'front',
    colors: ['gold', 'cyan', 'jade', 'amber'],
    minSize: 4.5,
    maxSize: 12.5,
    minLife: 5.5,
    maxLife: 10.5,
    vxRange: [-10, 10],
    vyRange: [-22, -9],
    swayAmp: 18,
    swayFreq: 1.15,
    alpha: 0.74,
    additive: true,
  },
  spark: {
    plane: 'front',
    colors: ['gold', 'cyan', 'rose'],
    minSize: 5,
    maxSize: 14,
    minLife: 0.55,
    maxLife: 1.15,
    vxRange: [-95, 95],
    vyRange: [-110, 45],
    swayAmp: 4,
    swayFreq: 4.0,
    alpha: 0.92,
    additive: true,
  },
  spore: {
    plane: 'front',
    colors: ['amethyst', 'violet', 'rose'],
    minSize: 4,
    maxSize: 10.5,
    minLife: 2.4,
    maxLife: 4.8,
    vxRange: [-18, 22],
    vyRange: [-16, 12],
    swayAmp: 14,
    swayFreq: 1.45,
    alpha: 0.62,
    additive: true,
  },
  petal: {
    plane: 'front',
    colors: ['gold', 'amber', 'cyan', 'rose', 'violet'],
    minSize: 11,
    maxSize: 20,
    minLife: 2.2,
    maxLife: 4.6,
    vxRange: [-32, 32],
    vyRange: [-74, -20],
    swayAmp: 28,
    swayFreq: 2.1,
    alpha: 0.9,
    additive: true,
  },
});

/**
 * Object-pooled particle engine using pre-baked radial glow sprites for
 * lightweight 60fps bioluminescent pollen, sunlit dust motes, mist, and bursts.
 */
export class ParticleSystem {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('../core/PerformanceManager.js').PerformanceManager} performanceManager
   */
  constructor(config, performanceManager) {
    this.config = config;
    this.performanceManager = performanceManager;
    this.poolSize = config.PARTICLES.poolSize;

    /** @type {Array<Object>} */
    this.pool = Array.from({ length: this.poolSize }, () => ({
      active: false,
      preset: 'pollen',
      plane: 'front',
      colorKey: 'gold',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      life: 0,
      maxLife: 1,
      alpha: 1,
      swayAmp: 0,
      swayFreq: 1,
      phase: 0,
      additive: true,
    }));

    this.activeCount = 0;
    this._sprites = this._buildGlowSprites();
    this._petalSprites = this._buildPetalSprites();
    this._seeded = false;
  }

  /**
   * Return depth-separated back (mist + sunlit dust) and front (pollen + sparks) layers.
   * @returns {Array<Object>}
   */
  getLayers() {
    const { LAYERS } = this.config;
    return [
      {
        id: 'particles-back-mist',
        order: LAYERS.PARTICLES_BACK,
        update: (dt, elapsed) => {
          this.update(dt, elapsed);
        },
        render: (_ctx, _metrics, _elapsed, engine) => {
          this._renderPlane('back', engine);
        },
      },
      {
        id: 'particles-front-pollen',
        order: LAYERS.PARTICLES_FRONT,
        render: (_ctx, _metrics, _elapsed, engine) => {
          this._renderPlane('front', engine);
        },
      },
    ];
  }

  /**
   * Pre-populate conservatory air with natural mid-life mist, dust motes, and pollen.
   */
  seedAmbient() {
    if (this._seeded) return;
    this._seeded = true;

    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    const scale = this.performanceManager.tier.particleScale;
    const goals = [
      { preset: 'mist', count: Math.round(this.config.PARTICLES.ambientMistTarget * scale) },
      { preset: 'dust', count: Math.round((this.config.PARTICLES.ambientDustTarget || 24) * scale) },
      { preset: 'pollen', count: Math.round(this.config.PARTICLES.ambientPollenTarget * scale) },
    ];

    for (const { preset, count } of goals) {
      for (let i = 0; i < count; i += 1) {
        const p = this.spawn(preset, {
          x: randomRange(32, w - 32),
          y: randomRange(32, h - 32),
        });
        if (p) p.life = randomRange(0.2, p.maxLife * 0.85);
      }
    }
  }

  /**
   * Spawn a single pooled particle using a named preset.
   * @param {'mist' | 'dust' | 'pollen' | 'spark'} presetKey
   * @param {Object} [overrides]
   * @returns {Object | null}
   */
  spawn(presetKey, overrides = {}) {
    const def = PRESET_DEFINITIONS[presetKey] || PRESET_DEFINITIONS.pollen;
    let slot = this.pool.find((item) => !item.active);
    let reused = false;

    if (!slot && (presetKey === 'petal' || presetKey === 'spark')) {
      let bestProgress = -1;
      for (const item of this.pool) {
        if (item.preset === 'petal') continue;
        const progress = item.maxLife > 0 ? item.life / item.maxLife : 0;
        if (progress > bestProgress) {
          bestProgress = progress;
          slot = item;
        }
      }
      reused = Boolean(slot);
    }

    if (!slot) return null;

    const colorPool = def.colors;
    const chosenColor = overrides.colorKey || colorPool[Math.floor(Math.random() * colorPool.length)];
    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;

    slot.active = true;
    slot.preset = presetKey;
    slot.plane = overrides.plane || def.plane;
    slot.colorKey = chosenColor;
    slot.x = overrides.x ?? randomRange(32, w - 32);
    slot.y = overrides.y ?? h + 18;
    slot.vx = overrides.vx ?? randomRange(def.vxRange[0], def.vxRange[1]);
    slot.vy = overrides.vy ?? randomRange(def.vyRange[0], def.vyRange[1]);
    slot.size = overrides.size ?? randomRange(def.minSize, def.maxSize);
    slot.maxLife = overrides.maxLife ?? randomRange(def.minLife, def.maxLife);
    slot.life = 0;
    slot.alpha = overrides.alpha ?? def.alpha;
    slot.swayAmp = overrides.swayAmp ?? def.swayAmp;
    slot.swayFreq = overrides.swayFreq ?? def.swayFreq;
    slot.phase = randomRange(0, Math.PI * 2);
    slot.additive = overrides.additive ?? def.additive;

    if (!reused) {
      this.activeCount += 1;
    }
    return slot;
  }

  /**
   * Emit a radial burst of particles around (x, y) in logical coordinates.
   * @param {number} x
   * @param {number} y
   * @param {number} [count=16]
   * @param {'spark' | 'pollen' | 'dust' | 'mist'} [presetKey='spark']
   * @param {{ colors?: Array<string>, minSpeed?: number, maxSpeed?: number, sizeScale?: number }} [options]
   */
  burst(x, y, count = 16, presetKey = 'spark', options = {}) {
    const scaledCount = Math.max(1, Math.round(count * this.performanceManager.tier.particleScale));
    const palette = Array.isArray(options.colors) && options.colors.length > 0 ? options.colors : null;
    const minSpeed = options.minSpeed ?? 45;
    const maxSpeed = options.maxSpeed ?? 135;
    const sizeScale = options.sizeScale ?? 1;

    for (let i = 0; i < scaledCount; i += 1) {
      const angle = (Math.PI * 2 * i) / scaledCount + randomRange(-0.2, 0.2);
      const speed = randomRange(minSpeed, maxSpeed);
      const colorKey = palette ? palette[i % palette.length] : undefined;
      const spawned = this.spawn(presetKey, {
        x,
        y,
        colorKey,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
      });
      if (spawned && sizeScale !== 1) {
        spawned.size *= sizeScale;
      }
    }
  }

  /**
   * Advance all active pooled particles and maintain ambient populations.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    if (!this._seeded) {
      this.seedAmbient();
    }

    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    let active = 0;
    let mistCount = 0;
    let dustCount = 0;
    let pollenCount = 0;

    for (const p of this.pool) {
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife || p.y < -60 || p.y > h + 70 || p.x < -80 || p.x > w + 80) {
        p.active = false;
        continue;
      }

      const swayVx = Math.cos(elapsed * p.swayFreq + p.phase) * p.swayAmp;
      p.x += (p.vx + swayVx) * dt;
      p.y += p.vy * dt;

      if (p.preset === 'spark') {
        p.vx *= Math.pow(0.28, dt);
        p.vy += 32 * dt;
      }

      active += 1;
      if (p.preset === 'mist') mistCount += 1;
      else if (p.preset === 'dust') dustCount += 1;
      else if (p.preset === 'pollen') pollenCount += 1;
    }

    this.activeCount = active;

    // Replenish ambient conservatory atmosphere smoothly according to quality tier
    const tierScale = this.performanceManager.tier.particleScale;
    const targetMist = Math.round(this.config.PARTICLES.ambientMistTarget * tierScale);
    const targetDust = Math.round((this.config.PARTICLES.ambientDustTarget || 24) * tierScale);
    const targetPollen = Math.round(this.config.PARTICLES.ambientPollenTarget * tierScale);

    if (mistCount < targetMist && Math.random() < dt * 3.5) {
      this.spawn('mist', { x: randomRange(32, w - 32), y: h + 24 });
    }
    if (dustCount < targetDust && Math.random() < dt * 5.0) {
      this.spawn('dust', { x: randomRange(32, w - 32), y: randomRange(40, h - 60) });
    }
    if (pollenCount < targetPollen && Math.random() < dt * 9) {
      this.spawn('pollen', { x: randomRange(32, w - 32), y: h + 16 });
    }
  }

  /**
   * Deactivate all particles cleanly.
   */
  clear() {
    for (const p of this.pool) {
      p.active = false;
    }
    this.activeCount = 0;
  }

  /**
   * Render all active particles belonging to either 'back' or 'front' plane.
   * @param {'back' | 'front'} plane
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderPlane(plane, engine) {
    engine.withLogicalSpace((lCtx) => {
      lCtx.save();
      for (const p of this.pool) {
        if (!p.active || p.plane !== plane) continue;

        const progress = clamp(p.life / p.maxLife, 0, 1);
        const fadeIn = clamp(progress / 0.16, 0, 1);
        const fadeOut = clamp((1 - progress) / 0.24, 0, 1);
        const alpha = p.alpha * fadeIn * fadeOut;
        if (alpha <= 0.01) continue;

        const isPetal = p.preset === 'petal';
        const sprite = isPetal
          ? this._petalSprites[p.colorKey] || this._petalSprites.gold
          : this._sprites[p.colorKey] || this._sprites.gold;
        const size = p.size * (p.preset === 'spark' ? 1 - progress * 0.35 : 1);

        lCtx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
        lCtx.globalAlpha = alpha;
        if (isPetal) {
          lCtx.save();
          lCtx.translate(p.x, p.y);
          lCtx.rotate(p.phase + p.life * 2.1);
          lCtx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
          lCtx.restore();
        } else {
          lCtx.drawImage(sprite, p.x - size * 0.5, p.y - size * 0.5, size, size);
        }
      }
      lCtx.restore();
    });
  }

  /**
   * Pre-bake radial glow sprites into tiny offscreen canvases for fast rendering.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildGlowSprites() {
    const { gold, lumina } = this.config.PALETTE;
    const colorMap = {
      gold: { core: gold.pale, mid: gold.bright, edge: 'rgba(201, 164, 92, 0)' },
      dust: { core: 'rgba(247, 233, 198, 0.9)', mid: 'rgba(235, 208, 139, 0.28)', edge: 'rgba(235, 208, 139, 0)' },
      cyan: { core: '#e9fff9', mid: lumina.cyan, edge: 'rgba(110, 242, 214, 0)' },
      jade: { core: '#e4fff2', mid: lumina.jade, edge: 'rgba(63, 224, 156, 0)' },
      amber: { core: '#fff4de', mid: lumina.amber, edge: 'rgba(255, 190, 92, 0)' },
      rose: { core: '#ffeaf4', mid: lumina.rose, edge: 'rgba(240, 127, 178, 0)' },
      violet: { core: '#f3edff', mid: lumina.violet, edge: 'rgba(168, 139, 255, 0)' },
      crimson: { core: '#ffe5e8', mid: '#e86b7a', edge: 'rgba(232, 107, 122, 0)' },
      amethyst: { core: '#f6e8ff', mid: '#b565ff', edge: 'rgba(181, 101, 255, 0)' },
      mist: { core: 'rgba(110, 242, 214, 0.45)', mid: 'rgba(63, 224, 156, 0.16)', edge: 'rgba(7, 29, 21, 0)' },
    };

    /** @type {Record<string, HTMLCanvasElement>} */
    const sprites = {};
    for (const [key, stops] of Object.entries(colorMap)) {
      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 0.5, half, half, half);
      grad.addColorStop(0, stops.core);
      grad.addColorStop(0.32, stops.mid);
      grad.addColorStop(1, stops.edge);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      sprites[key] = canvas;
    }

    return sprites;
  }

  /**
   * Pre-bake luminous teardrop botanical petals for victory celebrations.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildPetalSprites() {
    const fills = {
      gold: '#f7e9c6',
      amber: '#ffbe5c',
      cyan: '#6ef2d6',
      rose: '#f07fb2',
      violet: '#a88bff',
    };
    const sprites = {};
    for (const [key, hex] of Object.entries(fills)) {
      const size = 32;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;

      ctx.save();
      ctx.translate(half, half);
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.bezierCurveTo(8, -4, 7, 6, 0, 11);
      ctx.bezierCurveTo(-7, 6, -8, -4, 0, -11);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.ellipse(0, -2, 2.2, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      sprites[key] = canvas;
    }
    return sprites;
  }
}
