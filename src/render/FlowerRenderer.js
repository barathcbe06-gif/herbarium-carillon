import { clamp, lerp } from '../utils/math.js';

/**
 * Procedural 2D Canvas renderer for HERBARIUM CARILLON signature flower species.
 * Renders 4 visually distinct botanical geometries with staged petal blooming,
 * multi-layer bioluminescent aura glows, per-petal harmonic wave sway,
 * traveling nectar veins, sparkling reaction effects, and sharp charge indicators.
 */
export class FlowerRenderer {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   */
  constructor(config) {
    this.config = config;
    this._glowSprites = this._buildGlowSprites();
    this._coreGlowSprites = new Map();
    this._petalGradCache = new WeakMap();

    this._speciesDrawers = {
      'lumina-lotus': this._drawLuminaLotus.bind(this),
      'amber-sunbell': this._drawAmberSunbell.bind(this),
      'velvet-iris': this._drawVelvetIris.bind(this),
      'crimson-camellia': this._drawCrimsonCamellia.bind(this),
    };
  }

  /**
   * Retrieve (or lazily cache per CanvasRenderingContext2D) a quantized petal linear gradient.
   * Eliminates 30+ per-frame CanvasGradient allocations during 60fps steady-state rendering.
   */
  _getPetalGradient(ctx, speciesId, palette, startY, len, midStop) {
    const qLen = Math.max(8, Math.round(len * 0.25) * 4);
    const cacheKey = `${speciesId || 'custom'}:${palette.petalBase}:${startY}:${qLen}:${midStop}`;

    let ctxCache = this._petalGradCache.get(ctx);
    if (!ctxCache) {
      ctxCache = new Map();
      this._petalGradCache.set(ctx, ctxCache);
    }

    let grad = ctxCache.get(cacheKey);
    if (!grad) {
      grad = ctx.createLinearGradient(0, startY, 0, -qLen);
      grad.addColorStop(0, palette.petalBase);
      grad.addColorStop(midStop, palette.petalMid);
      grad.addColorStop(1, palette.petalTip);
      if (ctxCache.size >= 256) {
        const oldestKey = ctxCache.keys().next().value;
        if (oldestKey !== undefined) ctxCache.delete(oldestKey);
      }
      ctxCache.set(cacheKey, grad);
    }
    return grad;
  }

  /**
   * Retrieve or bake a 64x64 radial core stamen glow sprite keyed by core color.
   * @param {string} coreColor
   * @returns {HTMLCanvasElement | null}
   */
  _getCoreGlowSprite(coreColor) {
    let sprite = this._coreGlowSprites.get(coreColor);
    if (sprite !== undefined) return sprite;

    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      this._coreGlowSprites.set(coreColor, null);
      return null;
    }

    const size = 64;
    const half = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const gCtx = canvas.getContext('2d');
    if (!gCtx) {
      this._coreGlowSprites.set(coreColor, null);
      return null;
    }

    const grad = gCtx.createRadialGradient(half, half, 1, half, half, half);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.32, '#fff5d6');
    grad.addColorStop(0.66, coreColor);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    gCtx.fillStyle = grad;
    gCtx.fillRect(0, 0, size, size);

    this._coreGlowSprites.set(coreColor, canvas);
    return canvas;
  }

  /**
   * Render a collection of FlowerNode instances in logical 1280×720 space.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array<import('../entities/FlowerNode.js').FlowerNode>} flowers
   * @param {number} elapsed
   */
  renderCollection(ctx, flowers, elapsed) {
    for (const flower of flowers) {
      this.renderFlower(ctx, flower, elapsed);
    }
  }

  /**
   * Render a single FlowerNode with all atmospheric reactions, petals, core glow, and charge badge.
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../entities/FlowerNode.js').FlowerNode} flower
   * @param {number} elapsed
   */
  renderFlower(ctx, flower, elapsed) {
    const { x, y, radius, species, charge } = flower;
    const scale =
      flower.breathScale *
      flower.recoilScale *
      (1 + flower.hoverLevel * 0.08 + flower.selectionLevel * 0.04 + flower.moveLift * 0.06);

    // 0. Luminous motion trail in world coordinates behind moving/dragging nodes
    if (flower.motionTrail && flower.motionTrail.length > 0) {
      this._drawMotionTrail(ctx, flower);
    }

    ctx.save();
    ctx.translate(x + flower.shakeOffsetX, y - flower.moveLift * 6);

    // 1. Magical Reaction Waves, Orbiting Motes & Strike Sparks (world-radius around center)
    this._drawReactionEffects(ctx, flower, elapsed);

    // 2. Multi-layered bioluminescent backdrop halo
    this._drawAuraHalo(ctx, flower, elapsed);

    // 3. Animated Selection Ring & Valid/Invalid Feedback Rings
    if (flower.selectionLevel > 0.02) {
      this._drawSelectionRing(ctx, flower, elapsed);
    }
    if (flower.validFlashLevel > 0.02 || flower.invalidFlashLevel > 0.02) {
      this._drawFeedbackRing(ctx, flower);
    }

    // 3b. Spore contamination perimeter halo & meter (under charge indicator so symbols stay sharp)
    if (flower.sporeLevel > 0.04) {
      this._drawSporePerimeter(ctx, flower, elapsed);
    }

    // 4. Orbital Charge Indicator Ring & Polarity Glyph
    this._drawChargeIndicator(ctx, flower, charge, elapsed);

    // 5. Scaled & breathing flower + musical carillon cradle + glowing center
    ctx.save();
    ctx.scale(scale, scale);

    this._drawCarillonCradle(ctx, flower, radius, elapsed);
    this._drawCalyxLeaves(
      ctx,
      flower,
      radius,
      flower.outerBloom ?? flower.bloomProgress,
      species.palette.rim,
      elapsed
    );

    const drawer = this._speciesDrawers[flower.speciesId] || this._drawLuminaLotus;
    drawer(ctx, flower, radius, elapsed);

    this._drawGlowingCenter(ctx, flower, radius, elapsed);
    ctx.restore();

    ctx.restore();
  }

  /**
   * Compute individual petal harmonic wave, radial breath, and luminous vein timing.
   * Keeps all 4 species organic without rigid uniform pinwheel rotation.
   */
  _getPetalKinematics(flower, index, total, tier = 0, elapsed = 0) {
    const motion = flower.calmMotion ? 0.32 : 1;
    const stepPhase = (Math.PI * 2 * index) / Math.max(1, total) + tier * 0.95;
    const phase = (flower.phaseOffset || 0) + stepPhase;

    const breeze = Math.sin(elapsed * 1.7 * motion + phase) * (0.042 + flower.hoverLevel * 0.018);
    const strikeWave =
      Math.sin(elapsed * 16.5 * motion + stepPhase * 1.5) * flower.strikeIntensity * 0.075;
    const resonanceRipple = Math.sin(elapsed * 3.1 * motion + phase) * flower.resonanceLevel * 0.026;

    const lengthMul =
      1 +
      Math.sin(elapsed * 2.2 * motion + phase * 0.85) * 0.026 +
      flower.strikeIntensity * 0.065 * Math.cos(stepPhase + elapsed * 10 * motion) +
      flower.hoverLevel * 0.032;

    const widthMul =
      1 +
      Math.cos(elapsed * 1.9 * motion + phase) * 0.022 +
      flower.hoverLevel * 0.045 +
      flower.strikeIntensity * 0.04;

    const twist = (flower.bloomTwist || 0) * (tier === 0 ? 0.65 : 1.15);
    const veinAlpha = clamp(
      0.42 + flower.hoverLevel * 0.2 + flower.resonanceLevel * 0.25 + flower.strikeIntensity * 0.48,
      0.28,
      1
    );
    const veinPulseT = ((flower.veinFlowPhase || 0) * 0.28 + index / Math.max(1, total) + tier * 0.35) % 1;

    return {
      angleOffset: (breeze + strikeWave + resonanceRipple) * (tier === 0 ? 0.85 : 1.15) + twist + (flower.petalTilt || 0),
      lengthMul,
      widthMul,
      veinAlpha,
      veinPulseT,
    };
  }

  /**
   * Render glowing pollen comet ribbon along the node's movement path.
   */
  _drawMotionTrail(ctx, flower) {
    const sprite = this._glowSprites[flower.species.glowKey] || this._glowSprites.cyan;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const mote of flower.motionTrail) {
      const t = clamp(mote.age / mote.maxAge, 0, 1);
      const r = mote.size * (1 - t * 0.52);
      ctx.globalAlpha = (1 - t) * 0.48;
      ctx.drawImage(sprite, mote.x - r, mote.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /**
   * Draw antique-brass Carillon collar and gently swinging luminous crystal chime beneath calyx.
   */
  _drawCarillonCradle(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const motion = flower.calmMotion ? 0.35 : 1;
    const velocityTilt = clamp(-(flower.velocityX || 0) * 0.00078, -0.36, 0.36);
    const pendulumAngle =
      velocityTilt +
      Math.sin(elapsed * 2.4 * motion + flower.phaseOffset) *
        (0.065 + flower.strikeIntensity * 0.16 + flower.resonanceLevel * 0.05);

    ctx.save();
    ctx.strokeStyle = palette.rim;
    ctx.globalAlpha = 0.76;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.arc(0, radius * 0.18, radius * 0.52, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();

    ctx.translate(0, radius * 0.68);

    // Subtle harmonic swing arc behind crystal drop on strike or resonance
    if (flower.strikeIntensity > 0.08 || flower.resonanceLevel > 0.15) {
      ctx.save();
      ctx.strokeStyle = '#f7e9c6';
      ctx.globalAlpha = clamp(flower.strikeIntensity * 0.45 + flower.resonanceLevel * 0.22, 0, 0.55);
      ctx.lineWidth = 1.2;
      const tipArc = radius * 0.44;
      const arcHalf = 0.18 + flower.strikeIntensity * 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, tipArc, Math.PI * 0.5 - arcHalf, Math.PI * 0.5 + arcHalf);
      ctx.stroke();
      ctx.restore();
    }

    ctx.rotate(pendulumAngle);

    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, radius * 0.36);
    ctx.stroke();

    const tipY = radius * 0.44;
    ctx.fillStyle = palette.core;
    ctx.strokeStyle = '#f7e9c6';
    ctx.lineWidth = 1.05;
    ctx.globalAlpha = clamp(0.72 + flower.glowIntensity * 0.25, 0, 1);
    ctx.beginPath();
    ctx.moveTo(0, tipY - 6.5);
    ctx.quadraticCurveTo(5.4, tipY, 0, tipY + 6.5);
    ctx.quadraticCurveTo(-5.4, tipY, 0, tipY - 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Render expanding harmonic ripples, faceted chime bursts, resonance crowns,
   * twinkling star sparks, and gently orbiting pollen motes.
   */
  _drawReactionEffects(ctx, flower, elapsed) {
    const { palette } = flower.species;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const wave of flower.reactionWaves) {
      const t = clamp(wave.age / wave.maxAge, 0, 1);
      const easeT = 1 - Math.pow(1 - t, 3);
      const r = lerp(wave.startRadius, wave.endRadius, easeT);
      const alpha = (1 - t) * (wave.variant === 'harmonic' ? 0.52 : 0.68);

      ctx.strokeStyle = wave.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = (wave.variant === 'harmonic' ? 1.5 : 2.15) * (1 - t * 0.55);
      if (wave.variant === 'harmonic' || wave.variant === 'purify') {
        ctx.setLineDash([8, 7]);
      }
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crystalline harmonic perimeter pips along petal-burst & harmonic ripples
      if ((wave.variant === 'petal-burst' || wave.variant === 'harmonic') && t < 0.85) {
        const pipCount = wave.variant === 'petal-burst' ? 6 : 4;
        const spinOffset = (wave.variant === 'harmonic' ? -1 : 1) * t * 0.7;
        ctx.fillStyle = '#fff7df';
        ctx.globalAlpha = (1 - t) * 0.75;
        for (let i = 0; i < pipCount; i += 1) {
          const a = (Math.PI * 2 * i) / pipCount + spinOffset;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          ctx.beginPath();
          ctx.arc(px, py, 2.0 * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    for (const sp of flower.reactionSparks) {
      const t = clamp(sp.age / sp.maxAge, 0, 1);
      const sx = Math.cos(sp.angle) * sp.dist;
      const sy = Math.sin(sp.angle) * sp.dist;
      const twinkle = 0.75 + 0.25 * Math.sin(sp.age * 24 + sp.angle);
      const sz = sp.size * (1 - t * 0.45) * twinkle;

      ctx.fillStyle = t < 0.35 ? '#fff9e6' : sp.kind === 'dew' ? '#9cfce2' : palette.core;
      ctx.globalAlpha = (1 - t) * 0.92;

      if (sp.kind === 'star') {
        // 4-point crystalline sparkle starlet
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sp.angle + sp.age * 2.2);
        const outer = sz * 1.45;
        const inner = sz * 0.38;
        ctx.beginPath();
        ctx.moveTo(0, -outer);
        ctx.lineTo(inner, -inner);
        ctx.lineTo(outer, 0);
        ctx.lineTo(inner, inner);
        ctx.lineTo(0, outer);
        ctx.lineTo(-inner, inner);
        ctx.lineTo(-outer, 0);
        ctx.lineTo(-inner, -inner);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(sx, sy, sz, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gentle ambient orbiting firefly pollen motes
    if (flower.ambientMotes && flower.ambientMotes.length > 0) {
      for (const m of flower.ambientMotes) {
        const t = clamp(m.age / m.maxAge, 0, 1);
        const envelope = Math.sin(t * Math.PI);
        const r = m.orbitRadius + Math.sin(elapsed * 2.4 + m.bobPhase) * 4;
        const mx = Math.cos(m.angle) * r;
        const my = Math.sin(m.angle) * r;
        ctx.fillStyle = t < 0.5 ? '#fff6db' : palette.core;
        ctx.globalAlpha = envelope * 0.72;
        ctx.beginPath();
        ctx.arc(mx, my, m.size * (0.7 + envelope * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (flower.resonanceLevel > 0.04) {
      ctx.strokeStyle = palette.rim;
      ctx.globalAlpha = flower.resonanceLevel * 0.45;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, flower.radius * 1.46, flower.ringAngle * -0.8, flower.ringAngle * -0.8 + Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#f7e9c6';
      ctx.globalAlpha = flower.resonanceLevel * 0.28;
      ctx.lineWidth = 1.0;
      ctx.setLineDash([3, 11]);
      ctx.beginPath();
      ctx.arc(0, 0, flower.radius * 1.62, flower.ringAngle * 0.65, flower.ringAngle * 0.65 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  /**
   * Stamp layered radial bioluminescent sprites behind the flower head.
   */
  _drawAuraHalo(ctx, flower, elapsed) {
    const sprite = this._glowSprites[flower.species.glowKey] || this._glowSprites.cyan;
    const goldSprite = this._glowSprites.gold || sprite;
    const pulse = (flower.innerGlowPulse ?? 0.5) - 0.5;
    const bloomVal = flower.outerBloom ?? flower.bloomProgress;
    const haloRadius =
      flower.radius *
      (1.48 + bloomVal * 0.58 + flower.hoverLevel * 0.22 + flower.strikeIntensity * 0.52 + pulse * 0.1);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.32 * flower.glowIntensity, 0, 0.9);
    ctx.drawImage(sprite, -haloRadius, -haloRadius, haloRadius * 2, haloRadius * 2);

    // Secondary warm solar heart sheen on hover, strike, or active resonance
    const crownBoost = clamp(
      flower.hoverLevel * 0.25 + flower.resonanceLevel * 0.34 + flower.strikeIntensity * 0.45,
      0,
      0.85
    );
    if (crownBoost > 0.03) {
      const innerR = haloRadius * (0.62 + Math.sin(elapsed * 2.8 + flower.phaseOffset) * 0.04);
      ctx.globalAlpha = crownBoost * 0.48;
      ctx.drawImage(goldSprite, -innerR, -innerR, innerR * 2, innerR * 2);
    }
    ctx.restore();
  }

  /**
   * Draw rotating antique-gold botanical selection ring with 4 ornamental diamond pips.
   */
  _drawSelectionRing(ctx, flower, elapsed) {
    const level = flower.selectionLevel;
    const pulse = Math.sin(elapsed * 3.2 + flower.phaseOffset) * 2.5;
    const ringR = flower.radius * lerp(1.7, 1.48, level) + pulse;
    const { gold } = this.config.PALETTE;

    ctx.save();
    ctx.globalAlpha = clamp(level * 0.92, 0, 1);

    // Outer luminous golden halo
    ctx.strokeStyle = gold.bright;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, 0, Math.PI * 2);
    ctx.stroke();

    // Counter-rotating dashed ornamental ring & 4 corner diamond pips
    ctx.save();
    ctx.rotate(flower.selectionAngle);
    ctx.strokeStyle = gold.pale;
    ctx.globalAlpha = level * 0.65;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = gold.pale;
    ctx.globalAlpha = level * 0.95;
    for (let i = 0; i < 4; i += 1) {
      const a = (Math.PI * 2 * i) / 4;
      const dx = Math.cos(a) * ringR;
      const dy = Math.sin(a) * ringR;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(4.5, 0);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-4.5, 0);
      ctx.lineTo(0, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.restore();
  }

  /**
   * Draw crisp valid (jade-gold) or invalid (crimson dissonance) reaction ring.
   */
  _drawFeedbackRing(ctx, flower) {
    const isValid = flower.validFlashLevel >= flower.invalidFlashLevel;
    const intensity = isValid ? flower.validFlashLevel : flower.invalidFlashLevel;
    const color = isValid
      ? this.config.INTERACTION?.validColor || '#5ce8b5'
      : this.config.INTERACTION?.invalidColor || '#e86b7a';
    const r = flower.radius * (1.32 + (1 - intensity) * 0.55);

    ctx.save();
    ctx.globalAlpha = clamp(intensity * 0.88, 0, 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6 * intensity + 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    if (!isValid) {
      // Subtle opposing dissonance arcs for invalid action clarity
      ctx.lineWidth = 1.8;
      for (const offset of [Math.PI * 0.25, Math.PI * 1.25]) {
        ctx.beginPath();
        ctx.arc(0, 0, r + 6, offset - 0.35, offset + 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Draw distinct animated charge polarity effects and legible polarity seal (+, −, ✦).
   */
  _drawChargeIndicator(ctx, flower, charge, elapsed) {
    const ringR = flower.radius * (1.28 + flower.hoverLevel * 0.06);
    const baseAlpha = 0.5 + flower.hoverLevel * 0.28 + flower.resonanceLevel * 0.22;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.0 + flower.phaseOffset);

    ctx.save();
    ctx.strokeStyle = charge.ringColor;
    ctx.globalAlpha = clamp(baseAlpha, 0.35, 0.96);
    ctx.lineWidth = 1.4 + flower.hoverLevel * 0.5;

    ctx.save();
    ctx.rotate(flower.ringAngle);
    if (charge.key === 'positive') {
      // Solar Positive: dashed orbital ring + outward radiating solar flare ticks
      ctx.setLineDash([14, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const rayLen = 4.5 + pulse * 3.5;
      ctx.lineWidth = 1.3;
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (ringR + 2), Math.sin(a) * (ringR + 2));
        ctx.lineTo(Math.cos(a) * (ringR + 2 + rayLen), Math.sin(a) * (ringR + 2 + rayLen));
        ctx.stroke();
      }
    } else if (charge.key === 'negative') {
      // Lunar Negative: twin opposing crescent brackets + orbiting lunar pips
      for (const offset of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(0, 0, ringR, offset - 0.72, offset + 0.72);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, ringR + 5, offset - 0.32, offset + 0.32);
        ctx.stroke();

        ctx.fillStyle = charge.color;
        ctx.beginPath();
        ctx.arc(Math.cos(offset) * (ringR + 2), Math.sin(offset) * (ringR + 2), 2.5 + pulse * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Harmonic Neutral: continuous filigree ring + 3 orbiting harmonic star motes
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i += 1) {
        const a = (Math.PI * 2 * i) / 3 + elapsed * 0.4;
        ctx.fillStyle = charge.color;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * ringR, Math.sin(a) * ringR, 3.0 + pulse * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Polarity glyph badge anchored at top-right orbit (42°)
    const badgeAngle = -Math.PI * 0.25 + Math.sin(elapsed * 0.9 + flower.phaseOffset) * 0.04;
    const bx = Math.cos(badgeAngle) * ringR;
    const by = Math.sin(badgeAngle) * ringR;

    ctx.fillStyle = '#071d15';
    ctx.strokeStyle = charge.color;
    ctx.lineWidth = 1.3;
    ctx.globalAlpha = clamp(0.85 + flower.hoverLevel * 0.15, 0, 1);
    ctx.beginPath();
    ctx.arc(bx, by, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = charge.color;
    ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(charge.symbol, bx, by + 0.5);

    ctx.restore();
  }

  _drawSporePerimeter(ctx, flower, elapsed) {
    const level = flower.sporeLevel;
    const ringR = flower.radius * 1.18;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6 + flower.phaseOffset);
    const rimColor = flower.isContaminated ? '#f07fb2' : '#b565ff';

    ctx.save();
    ctx.strokeStyle = rimColor;
    ctx.globalAlpha = clamp(0.28 + level * 0.6, 0, 0.9);
    ctx.lineWidth = flower.isContaminated ? 2.4 : 1.6;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -elapsed * 0.7, -elapsed * 0.7 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Orbiting tiny spore motes around perimeter (never covering petals or charge symbol)
    const count = flower.isContaminated ? 5 : 3;
    ctx.fillStyle = '#e5b8ff';
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + elapsed * 1.4;
      const r = ringR + 4 + pulse * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.1 + level * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Readable bottom progress arc indicating buildup or remaining cleanse bar
    if (level >= 0.15) {
      const span = Math.PI * 0.65;
      const startA = Math.PI * 0.5 - span * 0.5;
      ctx.strokeStyle = 'rgba(22, 10, 32, 0.7)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 8, startA, startA + span);
      ctx.stroke();

      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, ringR + 8, startA, startA + span * clamp(level, 0, 1));
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Subtle protective emerald calyx sepals cradling and unfolding around the base of the bloom.
   */
  _drawCalyxLeaves(ctx, flower, radius, bloomProgress, rimColor, elapsed) {
    const motion = flower.calmMotion ? 0.35 : 1;
    const spread = lerp(0.58, 1.04, clamp(bloomProgress * 1.18, 0, 1));
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      const sway = Math.sin(elapsed * 1.25 * motion + i * 1.4 + flower.phaseOffset) * 0.04;
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / 4 + Math.PI * 0.25 + sway);
      ctx.fillStyle = '#0c3325';
      ctx.strokeStyle = rimColor;
      ctx.globalAlpha = 0.68;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(radius * 0.28 * spread, -radius * 0.45, 0, -radius * 0.73 * spread);
      ctx.quadraticCurveTo(-radius * 0.28 * spread, -radius * 0.45, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draw central luminous nectar vein with a smooth traveling bioluminescent pulse bead.
   */
  _drawBotanicalVein(ctx, flower, startY, endY, veinColor, alpha, pulseT) {
    ctx.strokeStyle = veinColor;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(0, startY);
    ctx.lineTo(0, endY);
    ctx.stroke();

    if (flower.resonanceLevel > 0.1 || flower.strikeIntensity > 0.1 || flower.hoverLevel > 0.25) {
      const py = lerp(startY, endY, pulseT);
      const pulseAlpha = Math.sin(pulseT * Math.PI) * clamp(
        flower.resonanceLevel * 0.7 + flower.strikeIntensity * 0.9 + flower.hoverLevel * 0.45,
        0,
        1
      );
      if (pulseAlpha > 0.04) {
        ctx.fillStyle = '#fff9e6';
        ctx.globalAlpha = pulseAlpha;
        ctx.beginPath();
        ctx.arc(0, py, 1.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * Species 1: Lumina Lotus — 8-fold layered sacred water-lotus (Cyan / Jade).
   */
  _drawLuminaLotus(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const outerB = flower.outerBloom ?? flower.bloomProgress;
    const innerB = flower.innerBloom ?? flower.bloomProgress;
    const baseOuterLen = radius * lerp(0.56, 1.05, outerB);
    const baseInnerLen = radius * lerp(0.38, 0.83, innerB);

    // 4 broad outer petals
    for (let i = 0; i < 4; i += 1) {
      const k = this._getPetalKinematics(flower, i, 4, 0, elapsed);
      const angle = (Math.PI * 2 * i) / 4 + k.angleOffset;
      this._drawPointedPetal(ctx, flower, {
        angle,
        length: baseOuterLen * k.lengthMul,
        width: radius * 0.42 * lerp(0.45, 1, outerB) * k.widthMul,
        palette,
        alpha: 0.92,
        veinAlpha: k.veinAlpha,
        veinPulseT: k.veinPulseT,
      });
    }

    // 4 luminous inner petals offset 45°
    for (let i = 0; i < 4; i += 1) {
      const k = this._getPetalKinematics(flower, i, 4, 1, elapsed);
      const angle = (Math.PI * 2 * i) / 4 + Math.PI * 0.25 + k.angleOffset;
      this._drawPointedPetal(ctx, flower, {
        angle,
        length: baseInnerLen * k.lengthMul,
        width: radius * 0.32 * lerp(0.4, 1, innerB) * k.widthMul,
        palette,
        alpha: 0.96,
        veinAlpha: k.veinAlpha * 1.05,
        veinPulseT: k.veinPulseT,
      });
    }
  }

  /**
   * Species 2: Amber Sunbell — 5-pointed flared star trumpet with sweeping golden anthers.
   */
  _drawAmberSunbell(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const outerB = flower.outerBloom ?? flower.bloomProgress;
    const innerB = flower.innerBloom ?? flower.bloomProgress;
    const motion = flower.calmMotion ? 0.35 : 1;

    for (let i = 0; i < 5; i += 1) {
      const k = this._getPetalKinematics(flower, i, 5, 0, elapsed);
      const len = radius * lerp(0.52, 1.09, outerB) * k.lengthMul;
      const wid = radius * 0.44 * lerp(0.38, 1, outerB) * k.widthMul;
      const angle = (Math.PI * 2 * i) / 5 - Math.PI * 0.5 + k.angleOffset;

      ctx.save();
      ctx.rotate(angle);

      ctx.fillStyle = this._getPetalGradient(ctx, flower.speciesId, palette, -4, len, 0.52);
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.2;

      // Flared bell-star silhouette with cupped side lobes
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.bezierCurveTo(wid * 0.45, -len * 0.28, wid * 1.15, -len * 0.58, wid * 0.62, -len * 0.88);
      ctx.quadraticCurveTo(wid * 0.18, -len * 0.96, 0, -len);
      ctx.quadraticCurveTo(-wid * 0.18, -len * 0.96, -wid * 0.62, -len * 0.88);
      ctx.bezierCurveTo(-wid * 1.15, -len * 0.58, -wid * 0.45, -len * 0.28, 0, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Central sunlit rib + traveling glow pearl
      this._drawBotanicalVein(ctx, -8, -len * 0.84, palette.vein, k.veinAlpha, k.veinPulseT);
      ctx.restore();
    }

    // 5 slender golden anther filaments swaying between petals
    if (innerB > 0.35) {
      ctx.save();
      const baseAntherLen = radius * 0.63 * innerB;
      for (let i = 0; i < 5; i += 1) {
        const sway = Math.sin(elapsed * 2.1 * motion + i * 1.3 + flower.phaseOffset) * (0.06 + flower.strikeIntensity * 0.09);
        const antherLen = baseAntherLen * (1 + Math.cos(elapsed * 1.7 * motion + i) * 0.04);
        const a = (Math.PI * 2 * i) / 5 - Math.PI * 0.3 + sway + (flower.bloomTwist || 0);
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = palette.rim;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.quadraticCurveTo(6.5, -antherLen * 0.6, 2.5, -antherLen);
        ctx.stroke();
        ctx.fillStyle = flower.strikeIntensity > 0.25 ? '#ffffff' : '#fff5d6';
        ctx.beginPath();
        ctx.arc(2.5, -antherLen, 2.2 + flower.strikeIntensity * 0.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /**
   * Species 3: Velvet Iris — 3 drooping scalloped falls + 3 upright royal standards (Violet).
   */
  _drawVelvetIris(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const outerB = flower.outerBloom ?? flower.bloomProgress;
    const innerB = flower.innerBloom ?? flower.bloomProgress;

    // 3 broad outer drooping falls
    const baseFallLen = radius * lerp(0.54, 1.13, outerB);
    for (let i = 0; i < 3; i += 1) {
      const k = this._getPetalKinematics(flower, i, 3, 0, elapsed);
      const fallLen = baseFallLen * k.lengthMul;
      const fw = radius * 0.48 * lerp(0.42, 1, outerB) * k.widthMul;
      const angle = (Math.PI * 2 * i) / 3 + Math.PI * 0.5 + k.angleOffset;

      ctx.save();
      ctx.rotate(angle);

      ctx.fillStyle = this._getPetalGradient(ctx, flower.speciesId, palette, -4, fallLen, 0.58);
      ctx.strokeStyle = palette.rim;
      ctx.lineWidth = 1.2;

      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(fw * 0.65, -fallLen * 0.25, fw * 1.1, -fallLen * 0.72, 0, -fallLen);
      ctx.bezierCurveTo(-fw * 1.1, -fallLen * 0.72, -fw * 0.65, -fallLen * 0.25, 0, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Feathered bioluminescent crest lines
      ctx.strokeStyle = palette.vein;
      ctx.globalAlpha = clamp(k.veinAlpha + 0.08, 0.35, 0.95);
      ctx.lineWidth = 1;
      for (const tilt of [-0.14, 0, 0.14]) {
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.quadraticCurveTo(tilt * radius * 0.6, -fallLen * 0.48, tilt * radius * 0.9, -fallLen * 0.76);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3 upright slender inner standards
    const baseStdLen = radius * lerp(0.36, 0.8, innerB);
    for (let i = 0; i < 3; i += 1) {
      const k = this._getPetalKinematics(flower, i, 3, 1, elapsed);
      const angle = (Math.PI * 2 * i) / 3 - Math.PI * 0.5 + k.angleOffset;
      this._drawPointedPetal(ctx, flower, {
        angle,
        length: baseStdLen * k.lengthMul,
        width: radius * 0.24 * lerp(0.45, 1, innerB) * k.widthMul,
        palette,
        alpha: 0.94,
        veinAlpha: k.veinAlpha,
        veinPulseT: k.veinPulseT,
      });
    }
  }

  /**
   * Species 4: Rosette Camellia — 10 overlapping rounded spiral rose petals (Rose / Coral).
   */
  _drawCrimsonCamellia(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const outerB = flower.outerBloom ?? flower.bloomProgress;
    const innerB = flower.innerBloom ?? flower.bloomProgress;

    const tiers = [
      {
        tierIdx: 0,
        count: 5,
        offset: 0,
        len: radius * lerp(0.5, 0.97, outerB),
        wid: radius * 0.44 * lerp(0.45, 1, outerB),
      },
      {
        tierIdx: 1,
        count: 5,
        offset: Math.PI / 5,
        len: radius * lerp(0.35, 0.75, innerB),
        wid: radius * 0.35 * lerp(0.42, 1, innerB),
      },
    ];

    for (const tier of tiers) {
      for (let i = 0; i < tier.count; i += 1) {
        const k = this._getPetalKinematics(flower, i, tier.count, tier.tierIdx, elapsed);
        const pLen = tier.len * k.lengthMul;
        const pWid = tier.wid * k.widthMul;
        const angle = (Math.PI * 2 * i) / tier.count + tier.offset + k.angleOffset;

        ctx.save();
        ctx.rotate(angle);

        ctx.fillStyle = this._getPetalGradient(ctx, flower.speciesId, palette, -3, pLen, 0.55);
        ctx.strokeStyle = palette.rim;
        ctx.lineWidth = 1.1;

        // Rounded camellia cup petal
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.bezierCurveTo(pWid * 0.9, -pLen * 0.18, pWid, -pLen * 0.92, 0, -pLen);
        ctx.bezierCurveTo(-pWid, -pLen * 0.92, -pWid * 0.9, -pLen * 0.18, 0, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pearlescent edge highlight scaling cleanly with glow/hover
        ctx.strokeStyle = palette.vein;
        ctx.globalAlpha = clamp(k.veinAlpha * 0.72, 0.25, 0.85);
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(0, -pLen * 0.56, pWid * 0.45, -Math.PI * 0.8, -Math.PI * 0.2);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  /**
   * Shared pointed botanical petal helper with central glowing vein & nectar pulse.
   */
  _drawPointedPetal(ctx, flower, { angle, length, width, palette, alpha, veinAlpha = 0.55, veinPulseT = 0 }) {
    ctx.save();
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    ctx.fillStyle = this._getPetalGradient(ctx, flower.speciesId, palette, -4, length, 0.58);
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;

    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.bezierCurveTo(width, -length * 0.34, width * 0.72, -length * 0.78, 0, -length);
    ctx.bezierCurveTo(-width * 0.72, -length * 0.78, -width, -length * 0.34, 0, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    this._drawBotanicalVein(ctx, -8, -length * 0.84, palette.vein, veinAlpha, veinPulseT);

    ctx.restore();
  }

  /**
   * Render the luminous central stamen heart, counter-rotating pollen rings & gold core seal.
   */
  _drawGlowingCenter(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const reveal = flower.stamenReveal ?? flower.bloomProgress;
    const motion = flower.calmMotion ? 0.35 : 1;
    const coreR = radius * (0.24 + flower.strikeIntensity * 0.085 + flower.hoverLevel * 0.025) * (0.55 + 0.45 * reveal);
    const glowR = coreR * 2.25;
    const coreSprite = this._getCoreGlowSprite(palette.core);

    ctx.save();
    ctx.globalAlpha = clamp(0.78 * flower.glowIntensity, 0.32, 1);
    if (coreSprite) {
      ctx.drawImage(coreSprite, -glowR, -glowR, glowR * 2, glowR * 2);
    } else {
      const glowGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, glowR);
      glowGrad.addColorStop(0, '#ffffff');
      glowGrad.addColorStop(0.32, '#fff5d6');
      glowGrad.addColorStop(0.66, palette.core);
      glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Inner counter-rotating stamen pollen crown
    const dotCount = 6;
    const orbitR = coreR * 0.84 * (0.45 + 0.55 * reveal);
    ctx.fillStyle = '#fff9e6';
    for (let i = 0; i < dotCount; i += 1) {
      const a = (Math.PI * 2 * i) / dotCount + flower.ringAngle * 0.45;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 1.85 + flower.strikeIntensity * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }

    // Secondary outer golden pollen ring visible during resonance, hover, or strike
    const outerCoronaAlpha = clamp(
      (flower.hoverLevel * 0.45 + flower.resonanceLevel * 0.72 + flower.strikeIntensity * 0.85) * reveal,
      0,
      0.95
    );
    if (outerCoronaAlpha > 0.05) {
      const outerOrbitR = coreR * 1.24;
      ctx.fillStyle = palette.rim;
      ctx.globalAlpha = outerCoronaAlpha;
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6 - flower.ringAngle * 0.35 + Math.PI / 6;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * outerOrbitR, Math.sin(a) * outerOrbitR, 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = clamp(0.78 * flower.glowIntensity, 0.32, 1);
    }

    // Precision antique-gold heart seal & luminous dew-spark catchlight
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    if (flower.strikeIntensity > 0.04 || flower.hoverLevel > 0.15 || flower.resonanceLevel > 0.15) {
      const sweep = elapsed * 0.75 * motion + flower.phaseOffset;
      ctx.strokeStyle = '#fff9e6';
      ctx.globalAlpha = clamp(
        flower.strikeIntensity * 0.78 + flower.hoverLevel * 0.28 + flower.resonanceLevel * 0.25,
        0,
        0.9
      );
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 1.18, -Math.PI * 0.8 + sweep * 0.25, -Math.PI * 0.15 + sweep * 0.25);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Pre-bake radial glow sprites per flower color identity.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildGlowSprites() {
    const { lumina, gold } = this.config.PALETTE;
    const defs = {
      cyan: { core: '#ebfffb', mid: lumina.cyan, edge: 'rgba(110, 242, 214, 0)' },
      amber: { core: '#fff6e0', mid: lumina.amber, edge: 'rgba(255, 190, 92, 0)' },
      violet: { core: '#f3edff', mid: lumina.violet, edge: 'rgba(168, 139, 255, 0)' },
      rose: { core: '#ffedf5', mid: lumina.rose, edge: 'rgba(240, 127, 178, 0)' },
      gold: { core: '#ffffff', mid: gold.bright || '#ebd08b', edge: 'rgba(235, 208, 139, 0)' },
    };

    /** @type {Record<string, HTMLCanvasElement>} */
    const sprites = {};
    for (const [key, stops] of Object.entries(defs)) {
      const size = 96;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const half = size * 0.5;
      const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
      grad.addColorStop(0, stops.core);
      grad.addColorStop(0.32, stops.mid);
      grad.addColorStop(1, stops.edge);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
      sprites[key] = canvas;
    }

    return sprites;
  }
}
