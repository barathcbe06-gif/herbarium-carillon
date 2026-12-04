import { clamp, lerp } from '../utils/math.js';

/**
 * Procedural 2D Canvas renderer for HERBARIUM CARILLON signature flower species.
 * Renders 4 visually distinct botanical geometries, glowing flower centres,
 * charge polarity indicators, and magical reaction effects.
 */
export class FlowerRenderer {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   */
  constructor(config) {
    this.config = config;
    this._glowSprites = this._buildGlowSprites();

    this._speciesDrawers = {
      'lumina-lotus': this._drawLuminaLotus.bind(this),
      'amber-sunbell': this._drawAmberSunbell.bind(this),
      'velvet-iris': this._drawVelvetIris.bind(this),
      'crimson-camellia': this._drawCrimsonCamellia.bind(this),
    };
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

    // 1. Magical Reaction Waves & Strike Sparks (world-radius around center)
    this._drawReactionEffects(ctx, flower);

    // 2. Soft pre-baked bioluminescent backdrop halo
    this._drawAuraHalo(ctx, flower);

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
    this._drawCalyxLeaves(ctx, radius, flower.bloomProgress, species.palette.rim);

    const drawer = this._speciesDrawers[flower.speciesId] || this._drawLuminaLotus;
    drawer(ctx, flower, radius);

    this._drawGlowingCenter(ctx, flower, radius);
    ctx.restore();

    ctx.restore();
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
      const r = mote.size * (1 - t * 0.55);
      ctx.globalAlpha = (1 - t) * 0.45;
      ctx.drawImage(sprite, mote.x - r, mote.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  /**
   * Draw antique-brass Carillon collar and gently swinging luminous crystal chime beneath calyx.
   */
  _drawCarillonCradle(ctx, flower, radius, elapsed) {
    const { palette } = flower.species;
    const velocityTilt = clamp(-(flower.velocityX || 0) * 0.00075, -0.35, 0.35);
    const pendulumAngle =
      velocityTilt + Math.sin(elapsed * 2.4 + flower.phaseOffset) * (0.06 + flower.strikeIntensity * 0.14);

    ctx.save();
    ctx.strokeStyle = palette.rim;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, radius * 0.18, radius * 0.52, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();

    ctx.translate(0, radius * 0.68);
    ctx.rotate(pendulumAngle);

    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, radius * 0.36);
    ctx.stroke();

    const tipY = radius * 0.44;
    ctx.fillStyle = palette.core;
    ctx.strokeStyle = '#f7e9c6';
    ctx.lineWidth = 1;
    ctx.globalAlpha = clamp(0.7 + flower.glowIntensity * 0.25, 0, 1);
    ctx.beginPath();
    ctx.moveTo(0, tipY - 6);
    ctx.quadraticCurveTo(5, tipY, 0, tipY + 6);
    ctx.quadraticCurveTo(-5, tipY, 0, tipY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Render expanding harmonic ripples, resonance aura, and strike sparks.
   */
  _drawReactionEffects(ctx, flower) {
    const { palette } = flower.species;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const wave of flower.reactionWaves) {
      const t = clamp(wave.age / wave.maxAge, 0, 1);
      const r = lerp(wave.startRadius, wave.endRadius, 1 - Math.pow(1 - t, 3));
      const alpha = (1 - t) * 0.65;

      ctx.strokeStyle = wave.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.0 * (1 - t * 0.6);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const sp of flower.reactionSparks) {
      const t = clamp(sp.age / sp.maxAge, 0, 1);
      const sx = Math.cos(sp.angle) * sp.dist;
      const sy = Math.sin(sp.angle) * sp.dist;
      ctx.fillStyle = t < 0.4 ? '#fff8e1' : palette.core;
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.beginPath();
      ctx.arc(sx, sy, sp.size * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }

    if (flower.resonanceLevel > 0.04) {
      ctx.strokeStyle = palette.rim;
      ctx.globalAlpha = flower.resonanceLevel * 0.42;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, flower.radius * 1.45, flower.ringAngle * -0.8, flower.ringAngle * -0.8 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  /**
   * Stamp pre-baked radial bloom glow sprite behind the flower head.
   */
  _drawAuraHalo(ctx, flower) {
    const sprite = this._glowSprites[flower.species.glowKey] || this._glowSprites.cyan;
    const haloRadius = flower.radius * (1.45 + flower.bloomProgress * 0.55 + flower.strikeIntensity * 0.45);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(0.32 * flower.glowIntensity, 0, 0.92);
    ctx.drawImage(sprite, -haloRadius, -haloRadius, haloRadius * 2, haloRadius * 2);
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
   * Subtle protective emerald calyx sepals cradling the underside of the bloom.
   */
  _drawCalyxLeaves(ctx, radius, bloomProgress, rimColor) {
    const spread = lerp(0.55, 1.0, bloomProgress);
    ctx.save();
    for (let i = 0; i < 4; i += 1) {
      ctx.save();
      ctx.rotate((Math.PI * 2 * i) / 4 + Math.PI * 0.25);
      ctx.fillStyle = '#0c3325';
      ctx.strokeStyle = rimColor;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(radius * 0.28 * spread, -radius * 0.45, 0, -radius * 0.72 * spread);
      ctx.quadraticCurveTo(-radius * 0.28 * spread, -radius * 0.45, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Species 1: Lumina Lotus — 8-fold layered sacred water-lotus (Cyan / Jade).
   */
  _drawLuminaLotus(ctx, flower, radius) {
    const { palette } = flower.species;
    const bloom = flower.bloomProgress;
    const outerLen = radius * lerp(0.58, 1.04, bloom);
    const innerLen = radius * lerp(0.42, 0.82, bloom);

    // 4 broad outer petals
    for (let i = 0; i < 4; i += 1) {
      const angle = (Math.PI * 2 * i) / 4 + flower.petalFlutter * 0.6;
      this._drawPointedPetal(ctx, {
        angle,
        length: outerLen,
        width: radius * 0.42 * lerp(0.45, 1, bloom),
        palette,
        alpha: 0.92,
      });
    }

    // 4 luminous inner petals offset 45°
    for (let i = 0; i < 4; i += 1) {
      const angle = (Math.PI * 2 * i) / 4 + Math.PI * 0.25 - flower.petalFlutter;
      this._drawPointedPetal(ctx, {
        angle,
        length: innerLen,
        width: radius * 0.32 * lerp(0.4, 1, bloom),
        palette,
        alpha: 0.96,
      });
    }
  }

  /**
   * Species 2: Amber Sunbell — 5-pointed flared star trumpet with sweeping golden anthers.
   */
  _drawAmberSunbell(ctx, flower, radius) {
    const { palette } = flower.species;
    const bloom = flower.bloomProgress;
    const len = radius * lerp(0.54, 1.08, bloom);
    const wid = radius * 0.44 * lerp(0.38, 1, bloom);

    for (let i = 0; i < 5; i += 1) {
      const angle = (Math.PI * 2 * i) / 5 - Math.PI * 0.5 + flower.petalFlutter * 0.7;
      ctx.save();
      ctx.rotate(angle);

      const grad = ctx.createLinearGradient(0, -4, 0, -len);
      grad.addColorStop(0, palette.petalBase);
      grad.addColorStop(0.52, palette.petalMid);
      grad.addColorStop(1, palette.petalTip);

      ctx.fillStyle = grad;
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

      // Central sunlit rib
      ctx.strokeStyle = palette.vein;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, -len * 0.84);
      ctx.stroke();
      ctx.restore();
    }

    // 5 slender golden anther filaments arcing between petals
    if (bloom > 0.4) {
      ctx.save();
      const antherLen = radius * 0.62 * bloom;
      for (let i = 0; i < 5; i += 1) {
        const a = (Math.PI * 2 * i) / 5 - Math.PI * 0.3;
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = palette.rim;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.quadraticCurveTo(6, -antherLen * 0.6, 2, -antherLen);
        ctx.stroke();
        ctx.fillStyle = '#fff5d6';
        ctx.beginPath();
        ctx.arc(2, -antherLen, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /**
   * Species 3: Velvet Iris — 3 drooping scalloped falls + 3 upright royal standards (Violet).
   */
  _drawVelvetIris(ctx, flower, radius) {
    const { palette } = flower.species;
    const bloom = flower.bloomProgress;

    // 3 broad outer drooping falls
    const fallLen = radius * lerp(0.55, 1.12, bloom);
    for (let i = 0; i < 3; i += 1) {
      const angle = (Math.PI * 2 * i) / 3 + Math.PI * 0.5 + flower.petalFlutter * 0.5;
      ctx.save();
      ctx.rotate(angle);

      const grad = ctx.createLinearGradient(0, -4, 0, -fallLen);
      grad.addColorStop(0, palette.petalBase);
      grad.addColorStop(0.58, palette.petalMid);
      grad.addColorStop(1, palette.petalTip);

      const fw = radius * 0.48 * lerp(0.42, 1, bloom);
      ctx.fillStyle = grad;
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
      ctx.globalAlpha = 0.62;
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
    const stdLen = radius * lerp(0.38, 0.78, bloom);
    for (let i = 0; i < 3; i += 1) {
      const angle = (Math.PI * 2 * i) / 3 - Math.PI * 0.5 - flower.petalFlutter * 0.8;
      this._drawPointedPetal(ctx, {
        angle,
        length: stdLen,
        width: radius * 0.24 * lerp(0.45, 1, bloom),
        palette,
        alpha: 0.94,
      });
    }
  }

  /**
   * Species 4: Rosette Camellia — 10 overlapping rounded spiral rose petals (Rose / Coral).
   */
  _drawCrimsonCamellia(ctx, flower, radius) {
    const { palette } = flower.species;
    const bloom = flower.bloomProgress;

    const tiers = [
      { count: 5, offset: 0, len: radius * lerp(0.5, 0.96, bloom), wid: radius * 0.44 * lerp(0.45, 1, bloom) },
      { count: 5, offset: Math.PI / 5, len: radius * lerp(0.36, 0.74, bloom), wid: radius * 0.35 * lerp(0.42, 1, bloom) },
    ];

    for (const tier of tiers) {
      for (let i = 0; i < tier.count; i += 1) {
        const angle = (Math.PI * 2 * i) / tier.count + tier.offset + flower.petalFlutter * 0.55;
        ctx.save();
        ctx.rotate(angle);

        const grad = ctx.createLinearGradient(0, -3, 0, -tier.len);
        grad.addColorStop(0, palette.petalBase);
        grad.addColorStop(0.55, palette.petalMid);
        grad.addColorStop(1, palette.petalTip);

        ctx.fillStyle = grad;
        ctx.strokeStyle = palette.rim;
        ctx.lineWidth = 1.1;

        // Rounded camellia cup petal
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.bezierCurveTo(tier.wid * 0.9, -tier.len * 0.18, tier.wid, -tier.len * 0.92, 0, -tier.len);
        ctx.bezierCurveTo(-tier.wid, -tier.len * 0.92, -tier.wid * 0.9, -tier.len * 0.18, 0, -4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Pearlescent edge highlight
        ctx.strokeStyle = palette.vein;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.arc(0, -tier.len * 0.56, tier.wid * 0.45, -Math.PI * 0.8, -Math.PI * 0.2);
        ctx.stroke();

        ctx.restore();
      }
    }
  }

  /**
   * Shared pointed botanical petal helper with central glowing vein.
   */
  _drawPointedPetal(ctx, { angle, length, width, palette, alpha }) {
    ctx.save();
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    const grad = ctx.createLinearGradient(0, -4, 0, -length);
    grad.addColorStop(0, palette.petalBase);
    grad.addColorStop(0.58, palette.petalMid);
    grad.addColorStop(1, palette.petalTip);

    ctx.fillStyle = grad;
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.15;

    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.bezierCurveTo(width, -length * 0.34, width * 0.72, -length * 0.78, 0, -length);
    ctx.bezierCurveTo(-width * 0.72, -length * 0.78, -width, -length * 0.34, 0, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = palette.vein;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(0, -length * 0.84);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Render the luminous central stamen heart & antique gold core ring.
   */
  _drawGlowingCenter(ctx, flower, radius) {
    const { palette } = flower.species;
    const coreR = radius * (0.24 + flower.strikeIntensity * 0.08);
    const glowGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, coreR * 2.1);
    glowGrad.addColorStop(0, '#ffffff');
    glowGrad.addColorStop(0.32, '#fff5d6');
    glowGrad.addColorStop(0.66, palette.core);
    glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.save();
    ctx.globalAlpha = clamp(0.75 * flower.glowIntensity, 0.3, 1);
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Fine gold stamen dots encircling heart
    const dotCount = 6;
    const orbitR = coreR * 0.82 * (0.5 + 0.5 * flower.bloomProgress);
    ctx.fillStyle = '#fff9e6';
    for (let i = 0; i < dotCount; i += 1) {
      const a = (Math.PI * 2 * i) / dotCount + flower.ringAngle * 0.4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * orbitR, Math.sin(a) * orbitR, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Precision antique-gold heart seal & luminous dew-spark catchlight
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(0, 0, coreR * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    if (flower.strikeIntensity > 0.04 || flower.hoverLevel > 0.15) {
      ctx.strokeStyle = '#fff9e6';
      ctx.globalAlpha = clamp(flower.strikeIntensity * 0.75 + flower.hoverLevel * 0.25, 0, 0.85);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 1.18, -Math.PI * 0.8, -Math.PI * 0.15);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Pre-bake radial glow sprites per flower color identity.
   * @returns {Record<string, HTMLCanvasElement>}
   */
  _buildGlowSprites() {
    const { lumina } = this.config.PALETTE;
    const defs = {
      cyan: { core: '#ebfffb', mid: lumina.cyan, edge: 'rgba(110, 242, 214, 0)' },
      amber: { core: '#fff6e0', mid: lumina.amber, edge: 'rgba(255, 190, 92, 0)' },
      violet: { core: '#f3edff', mid: lumina.violet, edge: 'rgba(168, 139, 255, 0)' },
      rose: { core: '#ffedf5', mid: lumina.rose, edge: 'rgba(240, 127, 178, 0)' },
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

