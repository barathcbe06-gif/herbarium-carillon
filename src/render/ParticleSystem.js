import { clamp, randomRange } from '../utils/math.js';

const PRESET_DEFINITIONS = Object.freeze({
  mist: {
    plane: 'back',
    colors: ['mist', 'jade'],
    minSize: 22,
    maxSize: 50,
    minLife: 7.5,
    maxLife: 13.5,
    vxRange: [-8, 8],
    vyRange: [-10, -4],
    swayAmp: 12,
    swayFreq: 0.45,
    twinkleAmp: 0.08,
    twinkleFreq: 0.9,
    spinSpeed: 0,
    alpha: 0.16,
    additive: false,
  },
  light: {
    plane: 'back',
    colors: ['gold', 'cyan', 'jade', 'amber'],
    minSize: 26,
    maxSize: 58,
    minLife: 8.0,
    maxLife: 14.5,
    vxRange: [-9, 9],
    vyRange: [-12, -3],
    swayAmp: 14,
    swayFreq: 0.35,
    twinkleAmp: 0.24,
    twinkleFreq: 1.2,
    spinSpeed: 0,
    alpha: 0.21,
    additive: true,
  },
  dust: {
    plane: 'back',
    colors: ['dust', 'gold'],
    minSize: 3,
    maxSize: 7.5,
    minLife: 6.5,
    maxLife: 12.0,
    vxRange: [-14, 14],
    vyRange: [-7, 4],
    swayAmp: 10,
    swayFreq: 0.7,
    twinkleAmp: 0.32,
    twinkleFreq: 2.2,
    spinSpeed: 0,
    alpha: 0.48,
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
    twinkleAmp: 0.22,
    twinkleFreq: 2.8,
    spinSpeed: 0,
    alpha: 0.76,
    additive: true,
  },
  sparkle: {
    plane: 'front',
    colors: ['gold', 'cyan', 'amber'],
    minSize: 8,
    maxSize: 16,
    minLife: 2.8,
    maxLife: 5.4,
    vxRange: [-8, 8],
    vyRange: [-16, -5],
    swayAmp: 12,
    swayFreq: 1.4,
    twinkleAmp: 0.52,
    twinkleFreq: 4.6,
    spinSpeed: 0.9,
    alpha: 0.88,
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
    twinkleAmp: 0.35,
    twinkleFreq: 8.5,
    spinSpeed: 2.4,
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
    twinkleAmp: 0.2,
    twinkleFreq: 3.1,
    spinSpeed: 0,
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
    twinkleAmp: 0,
    twinkleFreq: 0,
    spinSpeed: 2.1,
    alpha: 0.9,
    additive: true,
  },
});

const ACCENT_PALETTES = Object.freeze({
  emerald: {
    light: ['gold', 'cyan', 'jade'],
    sparkle: ['gold', 'cyan', 'jade'],
    pollen: ['gold', 'cyan', 'jade', 'amber'],
  },
  amber: {
    light: ['gold', 'violet', 'amber'],
    sparkle: ['gold', 'amber', 'violet', 'rose'],
    pollen: ['gold', 'amber', 'violet', 'rose'],
  },
});

/**
 * Object-pooled particle engine using pre-baked radial glow, soft light orb,
 * golden sparkle starlet, and petal sprites with O(1) free-list recycling and
 * blend-mode batched Canvas rendering for 60fps atmospheric conservatory magic.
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

    this.accentKey = 'emerald';
    this.calmMotion = false;

    /** @type {Array<Object>} */
    this.pool = Array.from({ length: this.poolSize }, (_, index) => ({
      index,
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
      twinkleAmp: 0,
      twinkleFreq: 1,
      spinSpeed: 0,
      phase: 0,
      additive: true,
    }));

    // O(1) free slot stack (highest index popped first cleanly)
    this._freeIndices = [];
    for (let i = this.poolSize - 1; i >= 0; i -= 1) {
      this._freeIndices.push(i);
    }

    // Reused zero-allocation batched render buckets per plane & blend mode
    this._renderBuckets = {
      backSource: [],
      backAdditive: [],
      frontSource: [],
      frontAdditive: [],
    };
    this._bucketsDirty = false;
    this._lastElapsed = 0;

    this.activeCount = 0;
    this.calmMotion = false;
    this.lowPowerMode = false;
    this._sprites = this._buildGlowSprites();
    this._petalSprites = this._buildPetalSprites();
    this._sparkleSprites = this._buildSparkleSprites();
    this._lightSprites = this._buildLightSprites();
    this._seeded = false;
  }

  /**
   * Align ambient sparkles, pollen, and soft light orbs to the active Wing accent.
   * @param {'emerald' | 'amber'} accentKey
   */
  setAccent(accentKey = 'emerald') {
    this.accentKey = accentKey === 'amber' ? 'amber' : 'emerald';
  }

  /**
   * Scale ambient sway, drift speed, and sparkle shimmer for accessibility comfort.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
  }

  /**
   * Reduce particle spawn density cleanly in Low Power Mode to cut GPU fill overhead.
   * @param {boolean} enabled
   */
  setLowPowerMode(enabled) {
    this.lowPowerMode = Boolean(enabled);
  }

  /**
   * Return depth-separated back (mist + soft lights + dust) and front (pollen + sparkles + petals) layers.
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
   * Pre-populate conservatory air with mid-life mist, soft light bokeh, dust, pollen, and sparkles.
   */
  seedAmbient() {
    if (this._seeded) return;
    this._seeded = true;

    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    const scale = this.performanceManager.tier.particleScale;
    const motionCalm = this.calmMotion ? 0.65 : 1;
    const goals = [
      { preset: 'mist', count: Math.round(this.config.PARTICLES.ambientMistTarget * scale) },
      { preset: 'light', count: Math.round((this.config.PARTICLES.ambientLightTarget ?? 14) * scale * motionCalm) },
      { preset: 'dust', count: Math.round((this.config.PARTICLES.ambientDustTarget ?? 26) * scale) },
      { preset: 'pollen', count: Math.round(this.config.PARTICLES.ambientPollenTarget * scale) },
      { preset: 'sparkle', count: Math.round((this.config.PARTICLES.ambientSparkleTarget ?? 18) * scale * motionCalm) },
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
    this._bucketsDirty = true;
  }

  /**
   * Spawn a single pooled particle using a named preset with O(1) slot lookup.
   * @param {'mist' | 'light' | 'dust' | 'pollen' | 'sparkle' | 'spark' | 'spore' | 'petal'} presetKey
   * @param {Object} [overrides]
   * @returns {Object | null}
   */
  spawn(presetKey, overrides = {}) {
    const def = PRESET_DEFINITIONS[presetKey] || PRESET_DEFINITIONS.pollen;
    let slot = null;
    let reused = false;

    while (this._freeIndices.length > 0) {
      const idx = this._freeIndices.pop();
      const candidate = this.pool[idx];
      if (candidate && !candidate.active) {
        slot = candidate;
        break;
      }
    }

    if (!slot && (presetKey === 'petal' || presetKey === 'spark' || presetKey === 'sparkle')) {
      let bestProgress = -1;
      for (const item of this.pool) {
        if (!item.active || item.preset === 'petal') continue;
        const progress = item.maxLife > 0 ? item.life / item.maxLife : 0;
        if (progress > bestProgress) {
          bestProgress = progress;
          slot = item;
        }
      }
      reused = Boolean(slot);
    }

    if (!slot) return null;

    const accentPools = ACCENT_PALETTES[this.accentKey] || ACCENT_PALETTES.emerald;
    const colorPool = accentPools[presetKey] || def.colors;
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
    slot.twinkleAmp = overrides.twinkleAmp ?? (def.twinkleAmp || 0);
    slot.twinkleFreq = overrides.twinkleFreq ?? (def.twinkleFreq || 0);
    slot.spinSpeed = overrides.spinSpeed ?? (def.spinSpeed || 0);
    slot.phase = randomRange(0, Math.PI * 2);
    slot.additive = overrides.additive ?? def.additive;

    if (!reused) {
      this.activeCount += 1;
    }
    this._bucketsDirty = true;
    return slot;
  }

  /**
   * Emit a radial burst of particles around (x, y) in logical coordinates.
   * @param {number} x
   * @param {number} y
   * @param {number} [count=16]
   * @param {'spark' | 'sparkle' | 'pollen' | 'dust' | 'mist' | 'light' | 'petal'} [presetKey='spark']
   * @param {{ colors?: Array<string>, minSpeed?: number, maxSpeed?: number, sizeScale?: number }} [options]
   */
  burst(x, y, count = 16, presetKey = 'spark', options = {}) {
    const powerScale = this.lowPowerMode ? 0.45 : 1;
    const scaledCount = Math.max(1, Math.round(count * this.performanceManager.tier.particleScale * powerScale));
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
   * Advance all active pooled particles, maintain ambient populations, and batch render buckets.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    if (!this._seeded) {
      this.seedAmbient();
    }
    this._lastElapsed = elapsed;

    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    const motion = this.calmMotion ? 0.35 : 1;
    const buckets = this._renderBuckets;
    buckets.backSource.length = 0;
    buckets.backAdditive.length = 0;
    buckets.frontSource.length = 0;
    buckets.frontAdditive.length = 0;

    let active = 0;
    let mistCount = 0;
    let lightCount = 0;
    let dustCount = 0;
    let pollenCount = 0;
    let sparkleCount = 0;

    for (let i = 0; i < this.pool.length; i += 1) {
      const p = this.pool[i];
      if (!p.active) continue;

      p.life += dt;
      if (p.life >= p.maxLife || p.y < -60 || p.y > h + 70 || p.x < -80 || p.x > w + 80) {
        p.active = false;
        this._freeIndices.push(p.index);
        continue;
      }

      const swayVx = Math.cos(elapsed * p.swayFreq * motion + p.phase) * p.swayAmp * motion;
      const verticalBob =
        p.preset === 'pollen' || p.preset === 'sparkle' || p.preset === 'light'
          ? Math.sin(elapsed * (p.swayFreq * 0.72) * motion + p.phase * 1.4) * 5.5 * motion
          : 0;
      p.x += (p.vx * (p.preset === 'spark' ? 1 : motion) + swayVx) * dt;
      p.y += (p.vy * (p.preset === 'spark' ? 1 : motion) + verticalBob) * dt;

      if (p.preset === 'spark') {
        p.vx *= Math.pow(0.28, dt);
        p.vy += 32 * dt;
      } else if (p.preset === 'sparkle') {
        p.vx *= Math.pow(0.88, dt);
      }

      active += 1;
      if (p.preset === 'mist') mistCount += 1;
      else if (p.preset === 'light') lightCount += 1;
      else if (p.preset === 'dust') dustCount += 1;
      else if (p.preset === 'pollen') pollenCount += 1;
      else if (p.preset === 'sparkle') sparkleCount += 1;

      this._pushToRenderBucket(p);
    }

    this.activeCount = active;
    this._bucketsDirty = false;

    // Replenish ambient conservatory atmosphere smoothly according to quality tier
    const powerScale = this.lowPowerMode ? 0.45 : 1;
    const tierScale = this.performanceManager.tier.particleScale * powerScale;
    const calmScale = this.calmMotion ? 0.65 : 1;
    const targetMist = Math.round(this.config.PARTICLES.ambientMistTarget * tierScale);
    const targetLight = Math.round((this.config.PARTICLES.ambientLightTarget ?? 14) * tierScale * calmScale);
    const targetDust = Math.round((this.config.PARTICLES.ambientDustTarget || 26) * tierScale);
    const targetPollen = Math.round(this.config.PARTICLES.ambientPollenTarget * tierScale);
    const targetSparkle = Math.round((this.config.PARTICLES.ambientSparkleTarget ?? 18) * tierScale * calmScale);

    if (mistCount < targetMist && Math.random() < dt * 3.5) {
      this._pushToNewBucket(this.spawn('mist', { x: randomRange(32, w - 32), y: h + 24 }));
    }
    if (lightCount < targetLight && Math.random() < dt * 2.8) {
      this._pushToNewBucket(this.spawn('light', { x: randomRange(48, w - 48), y: h + 28 }));
    }
    if (dustCount < targetDust && Math.random() < dt * 5.0) {
      this._pushToNewBucket(this.spawn('dust', { x: randomRange(32, w - 32), y: randomRange(40, h - 60) }));
    }
    if (pollenCount < targetPollen && Math.random() < dt * 9) {
      this._pushToNewBucket(this.spawn('pollen', { x: randomRange(32, w - 32), y: h + 16 }));
    }
    if (sparkleCount < targetSparkle && Math.random() < dt * 4.5) {
      this._pushToNewBucket(this.spawn('sparkle', { x: randomRange(52, w - 52), y: randomRange(56, h - 64) }));
    }
    this._bucketsDirty = false;
  }

  /**
   * Deactivate all particles cleanly and restore free stack.
   */
  clear() {
    this._freeIndices.length = 0;
    for (let i = this.pool.length - 1; i >= 0; i -= 1) {
      this.pool[i].active = false;
      this._freeIndices.push(this.pool[i].index);
    }
    this._renderBuckets.backSource.length = 0;
    this._renderBuckets.backAdditive.length = 0;
    this._renderBuckets.frontSource.length = 0;
    this._renderBuckets.frontAdditive.length = 0;
    this.activeCount = 0;
    this._bucketsDirty = false;
  }

  _pushToNewBucket(p) {
    if (!p) return;
    this._pushToRenderBucket(p);
  }

  _pushToRenderBucket(p) {
    const b = this._renderBuckets;
    if (p.plane === 'back') {
      if (p.additive) b.backAdditive.push(p);
      else b.backSource.push(p);
    } else if (p.additive) {
      b.frontAdditive.push(p);
    } else {
      b.frontSource.push(p);
    }
  }

  _rebuildBucketsIfDirty() {
    if (!this._bucketsDirty) return;
    const b = this._renderBuckets;
    b.backSource.length = 0;
    b.backAdditive.length = 0;
    b.frontSource.length = 0;
    b.frontAdditive.length = 0;
    for (const p of this.pool) {
      if (p.active) this._pushToRenderBucket(p);
    }
    this._bucketsDirty = false;
  }

  /**
   * Render all active particles belonging to either 'back' or 'front' plane
   * with blend modes grouped to minimize Canvas pipeline flushes.
   * @param {'back' | 'front'} plane
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  _renderPlane(plane, engine) {
    this._rebuildBucketsIfDirty();
    const b = this._renderBuckets;
    const sourceList = plane === 'back' ? b.backSource : b.frontSource;
    const additiveList = plane === 'back' ? b.backAdditive : b.frontAdditive;

    if (sourceList.length === 0 && additiveList.length === 0) return;

    engine.withLogicalSpace((lCtx) => {
      lCtx.save();
      if (sourceList.length > 0) {
        lCtx.globalCompositeOperation = 'source-over';
        this._drawParticleBatch(lCtx, sourceList);
      }
      if (additiveList.length > 0) {
        lCtx.globalCompositeOperation = 'lighter';
        this._drawParticleBatch(lCtx, additiveList);
      }
      lCtx.restore();
    });
  }

  _drawParticleBatch(lCtx, list) {
    const elapsed = this._lastElapsed;
    const calmTwinkle = this.calmMotion ? 0.3 : 1;

    for (let i = 0; i < list.length; i += 1) {
      const p = list[i];
      if (!p.active) continue;

      const progress = clamp(p.life / p.maxLife, 0, 1);
      const fadeIn = clamp(progress / 0.16, 0, 1);
      const fadeOut = clamp((1 - progress) / 0.24, 0, 1);
      const twinkle =
        p.twinkleAmp > 0
          ? 1 - p.twinkleAmp * calmTwinkle * (0.5 + 0.5 * Math.sin(elapsed * p.twinkleFreq + p.phase))
          : 1;
      const alpha = p.alpha * fadeIn * fadeOut * twinkle;
      if (alpha <= 0.01) continue;

      let sprite;
      if (p.preset === 'petal') {
        sprite = this._petalSprites[p.colorKey] || this._petalSprites.gold;
      } else if (p.preset === 'sparkle') {
        sprite = this._sparkleSprites[p.colorKey] || this._sparkleSprites.gold;
      } else if (p.preset === 'light') {
        sprite = this._lightSprites[p.colorKey] || this._lightSprites.gold;
      } else {
        sprite = this._sprites[p.colorKey] || this._sprites.gold;
      }

      const size =
        p.size *
        (p.preset === 'spark'
          ? 1 - progress * 0.35
          : p.preset === 'sparkle'
          ? 0.8 + 0.3 * twinkle
          : 1);

      lCtx.globalAlpha = alpha;
      if (p.spinSpeed > 0) {
        lCtx.save();
        lCtx.translate(p.x, p.y);
        lCtx.rotate(p.phase + p.life * p.spinSpeed);
        lCtx.drawImage(sprite, -size * 0.5, -size * 0.5, size, size);
        lCtx.restore();
      } else {
        lCtx.drawImage(sprite, p.x - size * 0.5, p.y - size * 0.5, size, size);
      }
    }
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
   * Pre-bake soft blurred light-orb bokeh sprites for ambient atmospheric depth.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildLightSprites() {
    const { gold, lumina } = this.config.PALETTE;
    const defs = {
      gold: { inner: 'rgba(255, 248, 225, 0.58)', mid: 'rgba(235, 208, 139, 0.24)', edge: 'rgba(201, 164, 92, 0)' },
      cyan: { inner: 'rgba(235, 255, 250, 0.52)', mid: 'rgba(110, 242, 214, 0.2)', edge: 'rgba(110, 242, 214, 0)' },
      jade: { inner: 'rgba(225, 255, 240, 0.5)', mid: 'rgba(63, 224, 156, 0.18)', edge: 'rgba(63, 224, 156, 0)' },
      amber: { inner: 'rgba(255, 244, 218, 0.55)', mid: 'rgba(255, 190, 92, 0.22)', edge: 'rgba(255, 190, 92, 0)' },
      violet: { inner: 'rgba(243, 237, 255, 0.52)', mid: 'rgba(168, 139, 255, 0.22)', edge: 'rgba(168, 139, 255, 0)' },
      rose: { inner: 'rgba(255, 237, 245, 0.52)', mid: 'rgba(240, 127, 178, 0.2)', edge: 'rgba(240, 127, 178, 0)' },
    };

    const sprites = {};
    for (const [key, s] of Object.entries(defs)) {
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
      grad.addColorStop(0, s.inner || gold.pale);
      grad.addColorStop(0.5, s.mid || lumina.cyan);
      grad.addColorStop(1, s.edge);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      sprites[key] = canvas;
    }
    return sprites;
  }

  /**
   * Pre-bake sharp 4-point golden & luminous starlet sparkle sprites.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildSparkleSprites() {
    const tints = {
      gold: '#ebd08b',
      cyan: '#6ef2d6',
      jade: '#3fe09c',
      amber: '#ffbe5c',
      violet: '#a88bff',
      rose: '#f07fb2',
    };

    const sprites = {};
    for (const [key, tint] of Object.entries(tints)) {
      const size = 48;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;

      const halo = ctx.createRadialGradient(half, half, 1, half, half, half * 0.72);
      halo.addColorStop(0, '#ffffff');
      halo.addColorStop(0.35, tint);
      halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, size, size);

      ctx.save();
      ctx.translate(half, half);
      ctx.fillStyle = '#fffdf5';
      const arm = half * 0.85;
      const coreW = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -arm);
      ctx.quadraticCurveTo(coreW, -coreW, arm, 0);
      ctx.quadraticCurveTo(coreW, coreW, 0, arm);
      ctx.quadraticCurveTo(-coreW, coreW, -arm, 0);
      ctx.quadraticCurveTo(-coreW, -coreW, 0, -arm);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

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
