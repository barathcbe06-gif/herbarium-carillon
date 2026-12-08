import { clamp, easeOutBack, easeOutQuart, lerp } from '../utils/math.js';

export const FLOWER_STATES = Object.freeze({
  BUD: 'bud',
  BLOOMING: 'blooming',
  IDLE: 'idle',
  STRUCK: 'struck',
  RESONATING: 'resonating',
});

/**
 * Represents an interactive botanical carillon flower node with smooth
 * state transitions (bud -> blooming -> idle -> struck -> resonating),
 * damped spring recoil, idle breathing, charge polarity, and reaction waves.
 */
export class FlowerNode {
  /**
   * @param {Object} options
   * @param {string} options.id
   * @param {'lumina-lotus' | 'amber-sunbell' | 'velvet-iris' | 'crimson-camellia'} options.speciesId
   * @param {number} options.x Logical X coordinate
   * @param {number} options.y Logical Y coordinate
   * @param {number} [options.radius]
   * @param {number} [options.slotIndex=0]
   * @param {'positive' | 'negative' | 'harmonic'} [options.charge]
   * @param {string} [options.initialState='idle']
   * @param {import('../config/gameConfig.js').GAME_CONFIG} options.config
   */
  constructor({
    id,
    speciesId,
    x,
    y,
    radius,
    slotIndex = 0,
    charge,
    initialState = FLOWER_STATES.IDLE,
    config,
  }) {
    const species = config.FLOWERS.species[speciesId];
    if (!species) {
      throw new Error(`Unknown flower species "${speciesId}".`);
    }

    this.id = id;
    this.config = config;
    this.speciesId = speciesId;
    this.species = species;
    this.x = x;
    this.y = y;
    this.anchorX = x;
    this.anchorY = y;
    this.targetX = x;
    this.targetY = y;
    this.slotIndex = slotIndex;
    this.radius = radius ?? config.FLOWERS.defaultRadius;
    this.chargeKey = charge || species.defaultCharge;

    this.isDragging = false;
    this.isMoving = false;
    this.moveLift = 0;
    this.velocityX = 0;
    this.velocityY = 0;
    this.petalTilt = 0;
    this._trailAccumulator = 0;
    /** @type {Array<{ x: number, y: number, age: number, maxAge: number, size: number }>} */
    this.motionTrail = [];

    this.state = initialState;
    this.hovered = false;
    this.selected = false;
    this.calmMotion = false;

    // Continuous smooth animation channels (including staggered botanical bloom stages)
    const isBud = initialState === FLOWER_STATES.BUD;
    this.bloomProgress = isBud ? 0.16 : 1;
    this.outerBloom = isBud ? 0.14 : 1;
    this.innerBloom = isBud ? 0.08 : 1;
    this.stamenReveal = isBud ? 0.05 : 1;
    this.bloomTwist = isBud ? -0.34 : 0;
    this._bloomTarget = isBud ? 0.16 : 1;
    this._bloomTimer = 0;
    this._bloomStart = this.bloomProgress;

    this.hoverLevel = 0;
    this.selectionLevel = 0;
    this.selectionAngle = 0;
    this.resonanceLevel = initialState === FLOWER_STATES.RESONATING ? 1 : 0;
    this.glowIntensity = isBud ? 0.35 : 0.85;
    this.innerGlowPulse = 0.5;
    this.veinFlowPhase = Math.random() * Math.PI * 2;

    // Action validation feedback channels
    this.cooldownRemaining = 0;
    this.feedbackType = null; // 'valid' | 'invalid' | null
    this._feedbackTimer = 0;
    this._feedbackDuration = config.INTERACTION?.feedbackDurationSec ?? 0.65;
    this.validFlashLevel = 0;
    this.invalidFlashLevel = 0;
    this.shakeOffsetX = 0;

    // Botanical Spore-Drift contamination channels
    this.sporeLevel = 0;
    this.isContaminated = false;

    // Breathing & orbital kinematics
    this.phaseOffset = Math.random() * Math.PI * 2;
    this.breathScale = 1;
    this.petalFlutter = 0;
    this.ringAngle = Math.random() * Math.PI * 2;

    // Strike impulse & damped spring recoil
    this.strikeIntensity = 0;
    this._strikeTimer = 0;
    this.recoilScale = 1;
    this._recoilVelocity = 0;

    /** @type {Array<{ age: number, maxAge: number, startRadius: number, endRadius: number, color: string, variant: string }>} */
    this.reactionWaves = [];
    /** @type {Array<{ angle: number, dist: number, speed: number, spin: number, age: number, maxAge: number, size: number, kind: string }>} */
    this.reactionSparks = [];
    /** @type {Array<{ angle: number, orbitRadius: number, angularSpeed: number, bobPhase: number, age: number, maxAge: number, size: number }>} */
    this.ambientMotes = [];
  }

  /**
   * Current charge metadata object from GAME_CONFIG.
   * @returns {Object}
   */
  get charge() {
    return this.config.FLOWERS.charges[this.chargeKey] || this.config.FLOWERS.charges.positive;
  }

  /**
   * Assign a new charge polarity cleanly.
   * @param {'positive' | 'negative' | 'harmonic'} chargeKey
   */
  setCharge(chargeKey) {
    if (this.config.FLOWERS.charges[chargeKey]) {
      this.chargeKey = chargeKey;
    }
  }

  /**
   * Smoothly glide this carillon node to a new anchor socket position.
   * @param {number} x
   * @param {number} y
   * @param {number} [slotIndex=this.slotIndex]
   */
  moveTo(x, y, slotIndex = this.slotIndex) {
    this.slotIndex = slotIndex;
    this.anchorX = x;
    this.anchorY = y;
    this.targetX = x;
    this.targetY = y;
    this.isDragging = false;
    this.isMoving = true;
  }

  /**
   * Follow a live pointer drag smoothly within clamped conservatory bounds.
   * @param {number} x
   * @param {number} y
   */
  setDragPosition(x, y) {
    this.isDragging = true;
    this.isMoving = true;
    this.targetX = x;
    this.targetY = y;
  }

  /**
   * Spring back cleanly to the last valid anchor socket if a placement was invalid.
   */
  snapBackToAnchor() {
    this.isDragging = false;
    this.isMoving = true;
    this.targetX = this.anchorX;
    this.targetY = this.anchorY;
  }

  /**
   * Transition cleanly into a closed bud state.
   */
  foldToBud() {
    this.state = FLOWER_STATES.BUD;
    this._bloomStart = this.bloomProgress;
    this._bloomTarget = 0.16;
    this._bloomTimer = 0;
  }

  /**
   * Trigger an organic blooming opening sequence from bud -> blooming -> idle.
   */
  bloom() {
    this.state = FLOWER_STATES.BLOOMING;
    this._bloomStart = Math.min(this.bloomProgress, 0.25);
    this.bloomProgress = this._bloomStart;
    this._bloomTarget = 1;
    this._bloomTimer = 0;
    this.spawnReactionWave(this.radius * 0.42, this.radius * 2.15, 0.82, this.species.palette.core, 'petal-burst');
    this.spawnReactionWave(this.radius * 0.3, this.radius * 1.65, 0.62, '#f7e9c6', 'harmonic');
    this._spawnReactionSparks(7, 'dew');
  }

  /**
   * Select this flower with smooth selection ring interpolation.
   */
  select() {
    this.selected = true;
  }

  /**
   * Deselect this flower smoothly.
   */
  deselect() {
    this.selected = false;
  }

  /**
   * Trigger radiant jade-gold valid action feedback pulse.
   */
  triggerValidFeedback() {
    this.feedbackType = 'valid';
    this._feedbackTimer = 0;
    this.validFlashLevel = 1;
    this.invalidFlashLevel = 0;
    this.shakeOffsetX = 0;
    this.spawnReactionWave(
      this.radius * 0.65,
      this.radius * 2.55,
      0.66,
      this.config.INTERACTION?.validColor || '#5ce8b5',
      'valid'
    );
    this.spawnReactionWave(
      this.radius * 0.48,
      this.radius * 1.95,
      0.48,
      '#f7e9c6',
      'harmonic'
    );
    this._spawnReactionSparks(5, 'star');
  }

  /**
   * Trigger dissonant crimson shake and warning pulse on an invalid action.
   */
  triggerInvalidFeedback() {
    this.feedbackType = 'invalid';
    this._feedbackTimer = 0;
    this.invalidFlashLevel = 1;
    this.validFlashLevel = 0;
    this.recoilScale = 0.9;
    this._recoilVelocity = 1.6;
    this.spawnReactionWave(
      this.radius * 0.85,
      this.radius * 1.95,
      0.48,
      this.config.INTERACTION?.invalidColor || '#e86b7a'
    );
  }

  /**
   * Trigger a musical strike animation with recoil spring, flash core, and reaction waves.
   * @param {number} [strength=1]
   */
  strike(strength = 1) {
    if (this.state === FLOWER_STATES.BUD) {
      this.bloom();
    }
    this.state = FLOWER_STATES.STRUCK;
    this.strikeIntensity = clamp(strength, 0.4, 1.4);
    this._strikeTimer = 0;
    const baseCd = this.config.INTERACTION?.strikeCooldownSec ?? 0.24;
    this.cooldownRemaining = baseCd * (1 + this.sporeLevel * 0.85);

    // Immediate inward pluck followed by lively spring expansion
    this.recoilScale = 0.86;
    this._recoilVelocity = 3.2 * this.strikeIntensity;

    this.spawnReactionWave(this.radius * 0.38, this.radius * 2.85, 0.78, this.species.palette.core, 'petal-burst');
    this.spawnReactionWave(this.radius * 0.25, this.radius * 2.05, 0.56, '#fff5d6', 'harmonic');
    this._spawnReactionSparks(14, 'star');
  }

  /**
   * Toggle sustained harmonic resonating state.
   * @param {boolean} active
   */
  setResonating(active) {
    if (active) {
      if (this.state === FLOWER_STATES.BUD) {
        this.bloom();
      }
      this.state = FLOWER_STATES.RESONATING;
      this.spawnReactionWave(this.radius * 0.5, this.radius * 2.35, 0.84, this.species.palette.core, 'harmonic');
      this._spawnReactionSparks(6, 'orb');
    } else if (this.state === FLOWER_STATES.RESONATING) {
      this.state = FLOWER_STATES.IDLE;
    }
  }

  /**
   * Set normalized spore contamination level and update contaminated status flag.
   * @param {number} level
   */
  setContamination(level) {
    this.sporeLevel = clamp(level, 0, 1);
    const threshold = this.config.SPORES?.contaminationThreshold ?? 0.65;
    this.isContaminated = this.sporeLevel >= threshold;
  }

  /**
   * Remove spore contamination by a given amount and fire purification ripple.
   * @param {number} amount
   * @returns {boolean} True if flower crossed from contaminated back to clean
   */
  cleanseSpores(amount) {
    const wasContaminated = this.isContaminated;
    const prev = this.sporeLevel;
    this.sporeLevel = clamp(this.sporeLevel - amount, 0, 1);
    const recoverAt = this.config.SPORES?.recoveryThreshold ?? 0.48;
    if (this.isContaminated && this.sporeLevel < recoverAt) {
      this.isContaminated = false;
    }
    if (prev > 0.05 && amount >= 0.2) {
      this.spawnReactionWave(this.radius * 0.55, this.radius * 2.28, 0.64, '#5ce8b5', 'purify');
      this._spawnReactionSparks(6, 'dew');
    }
    return wasContaminated && !this.isContaminated;
  }

  /**
   * Emit an expanding magical reaction ripple around the flower.
   */
  spawnReactionWave(
    startRadius,
    endRadius,
    maxAge = 0.7,
    color = this.species.palette.core,
    variant = 'halo'
  ) {
    if (this.reactionWaves.length >= 10) {
      this.reactionWaves.shift();
    }
    this.reactionWaves.push({
      age: 0,
      maxAge,
      startRadius,
      endRadius,
      color,
      variant,
    });
  }

  /**
   * Check whether a logical coordinate lies within this flower's interactive radius.
   * @param {number} lx
   * @param {number} ly
   * @returns {boolean}
   */
  containsPoint(lx, ly, extraRadius = 0) {
    const hitRadius = this.radius * 1.25 + extraRadius;
    const dx = lx - this.x;
    const dy = ly - this.y;
    return dx * dx + dy * dy <= hitRadius * hitRadius;
  }

  /**
   * Advance all continuous state interpolations, spring physics, and reaction particles.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    const motion = this.calmMotion ? 0.35 : 1;
    const smoothFast = 1 - Math.exp(-dt * 9);
    const smoothSlow = 1 - Math.exp(-dt * 4.5);

    // 0. Smooth node position interpolation, lift & luminous motion trail
    const moveSpeed = this.config.CARILLON?.moveSmoothSpeed ?? 13;
    const moveFactor = 1 - Math.exp(-dt * (this.isDragging ? moveSpeed * 1.9 : moveSpeed));
    const prevX = this.x;
    const prevY = this.y;

    this.x = lerp(this.x, this.targetX, moveFactor);
    this.y = lerp(this.y, this.targetY, moveFactor);

    const dx = this.x - prevX;
    const dy = this.y - prevY;
    const stepDist = Math.hypot(dx, dy);
    this.velocityX = dt > 0 ? clamp(dx / dt, -900, 900) : 0;
    this.velocityY = dt > 0 ? clamp(dy / dt, -900, 900) : 0;
    this.petalTilt = lerp(this.petalTilt, clamp(-this.velocityX * 0.00018, -0.1, 0.1), smoothFast);

    const remainingDist = Math.hypot(this.targetX - this.x, this.targetY - this.y);
    if (!this.isDragging && remainingDist < 0.65) {
      this.x = this.targetX;
      this.y = this.targetY;
      this.isMoving = false;
    } else if (remainingDist >= 0.65 || this.isDragging) {
      this.isMoving = true;
    }

    this.moveLift = lerp(this.moveLift, this.isDragging || this.isMoving ? 1 : 0, smoothFast);

    if (stepDist > 1.2 || this.isDragging) {
      this._trailAccumulator += stepDist;
      if (this._trailAccumulator >= 8 || (this.isDragging && Math.random() < dt * 16)) {
        this._trailAccumulator = 0;
        if (this.motionTrail.length >= 18) {
          this.motionTrail.shift();
        }
        this.motionTrail.push({
          x: this.x,
          y: this.y,
          age: 0,
          maxAge: 0.38,
          size: this.radius * 0.36,
        });
      }
    }

    for (let i = this.motionTrail.length - 1; i >= 0; i -= 1) {
      const m = this.motionTrail[i];
      m.age += dt;
      if (m.age >= m.maxAge) {
        this.motionTrail.splice(i, 1);
      }
    }

    // 1. Hover, Selection, Resonance & Cooldown smooth blending
    this.cooldownRemaining = Math.max(0, this.cooldownRemaining - dt);
    this.hoverLevel = lerp(this.hoverLevel, this.hovered ? 1 : 0, smoothFast);
    this.selectionLevel = lerp(this.selectionLevel, this.selected ? 1 : 0, smoothFast);
    this.selectionAngle += dt * (0.55 + this.selectionLevel * 0.5) * motion;
    const targetResonance = this.state === FLOWER_STATES.RESONATING ? 1 : 0;
    this.resonanceLevel = lerp(this.resonanceLevel, targetResonance, smoothSlow);

    if (this.feedbackType) {
      this._feedbackTimer += dt;
      const ft = clamp(this._feedbackTimer / this._feedbackDuration, 0, 1);
      const decay = 1 - easeOutQuart(ft);
      if (this.feedbackType === 'valid') {
        this.validFlashLevel = decay;
        this.invalidFlashLevel = 0;
        this.shakeOffsetX = 0;
      } else {
        this.invalidFlashLevel = decay;
        this.validFlashLevel = 0;
        this.shakeOffsetX = Math.sin(ft * Math.PI * 6) * (1 - ft) * 8 * motion;
      }
      if (ft >= 1) {
        this.feedbackType = null;
        this.validFlashLevel = 0;
        this.invalidFlashLevel = 0;
        this.shakeOffsetX = 0;
      }
    }

    // 2. Bloom progress interpolation + organic multi-stage botanical unfurl
    if (this.state === FLOWER_STATES.BLOOMING) {
      this._bloomTimer += dt;
      const t = clamp(this._bloomTimer / this.config.FLOWERS.bloomDurationSec, 0, 1);
      this.bloomProgress = lerp(this._bloomStart, 1, easeOutQuart(t));
      if (t >= 1) {
        this.bloomProgress = 1;
        this.state = FLOWER_STATES.IDLE;
      }
    } else {
      this.bloomProgress = lerp(this.bloomProgress, this._bloomTarget, smoothSlow);
    }

    const bloomNorm = clamp((this.bloomProgress - 0.16) / 0.84, 0, 1);
    const outerProgress = easeOutQuart(clamp(bloomNorm / 0.72, 0, 1));
    const innerProgress = easeOutBack(clamp((bloomNorm - 0.16) / 0.84, 0, 1), 1.08);
    const stamenProgress = easeOutQuart(clamp((bloomNorm - 0.42) / 0.58, 0, 1));
    this.outerBloom = lerp(0.14, 1, outerProgress);
    this.innerBloom = lerp(0.08, 1, clamp(innerProgress, 0, 1.05));
    this.stamenReveal = lerp(0.05, 1, stamenProgress);
    this.bloomTwist = (1 - easeOutQuart(bloomNorm)) * -0.34 * motion;

    // 3. Strike progress & harmonic spring recoil
    if (this.state === FLOWER_STATES.STRUCK) {
      this._strikeTimer += dt;
      const t = clamp(this._strikeTimer / this.config.FLOWERS.strikeDurationSec, 0, 1);
      this.strikeIntensity = Math.max(0, 1 - easeOutQuart(t));
      if (t >= 1) {
        this.strikeIntensity = 0;
        this.state = FLOWER_STATES.IDLE;
      }
    } else {
      this.strikeIntensity = lerp(this.strikeIntensity, 0, smoothFast);
    }

    // Damped spring returning recoilScale -> 1.0 smoothly
    const springK = 140;
    const damping = 12;
    const accel = (1 - this.recoilScale) * springK - this._recoilVelocity * damping;
    this._recoilVelocity += accel * dt;
    this.recoilScale = clamp(this.recoilScale + this._recoilVelocity * dt, 0.72, 1.32);

    // 4. Idle breathing, dual-frequency shimmer, strike vibrato & charge orbital rotation
    const breathWave = Math.sin(elapsed * 2.1 * motion + this.phaseOffset);
    this.innerGlowPulse = 0.5 + 0.5 * Math.sin(elapsed * 1.15 * motion + this.phaseOffset * 1.7);
    this.breathScale = 1 + breathWave * (0.032 + this.resonanceLevel * 0.022 + this.hoverLevel * 0.01);
    const strikeVibrato = Math.sin(elapsed * 18.5 * motion + this.phaseOffset) * this.strikeIntensity * 0.065;
    this.petalFlutter =
      Math.sin(elapsed * 1.45 * motion + this.phaseOffset * 1.3) * 0.048 +
      strikeVibrato +
      this.petalTilt;
    this.ringAngle +=
      dt * (0.35 + this.hoverLevel * 0.45 + this.resonanceLevel * 0.65 + this.strikeIntensity * 0.85) * motion;
    this.veinFlowPhase =
      (this.veinFlowPhase +
        dt * (0.75 + this.hoverLevel * 0.6 + this.resonanceLevel * 1.1 + this.strikeIntensity * 2.4) * motion) %
      (Math.PI * 20);

    // 5. Periodic gentle aura ripple & orbiting pollen fireflies while hovered or resonating
    if (this.state === FLOWER_STATES.RESONATING && Math.random() < dt * 1.55) {
      this.spawnReactionWave(
        this.radius * 0.55,
        this.radius * 2.15,
        0.88,
        this.species.palette.core,
        'harmonic'
      );
    }

    const exciteMotes =
      !this.calmMotion &&
      !this.isContaminated &&
      (this.resonanceLevel > 0.25 || this.hoverLevel > 0.35 || this.strikeIntensity > 0.25);
    if (exciteMotes && this.ambientMotes.length < 6 && Math.random() < dt * 3.8) {
      this.ambientMotes.push({
        angle: Math.random() * Math.PI * 2,
        orbitRadius: this.radius * (0.85 + Math.random() * 0.55),
        angularSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.65 + Math.random() * 0.75),
        bobPhase: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 1.3 + Math.random() * 0.9,
        size: 1.5 + Math.random() * 1.4,
      });
    }

    // 6. Center glow intensity envelope
    const baseGlow =
      (this.state === FLOWER_STATES.BUD ? 0.35 : 0.78 + breathWave * 0.1 + (this.innerGlowPulse - 0.5) * 0.08) *
      (1 - this.sporeLevel * 0.35);
    this.glowIntensity = clamp(
      baseGlow +
        this.hoverLevel * 0.24 +
        this.selectionLevel * 0.12 +
        this.moveLift * 0.25 +
        this.resonanceLevel * 0.38 +
        this.strikeIntensity * 0.58,
      0.2,
      1.65
    );

    // 7. Advance magical reaction waves, swirling sparks & orbiting pollen motes
    for (let i = this.reactionWaves.length - 1; i >= 0; i -= 1) {
      const w = this.reactionWaves[i];
      w.age += dt;
      if (w.age >= w.maxAge) {
        this.reactionWaves.splice(i, 1);
      }
    }

    for (let i = this.reactionSparks.length - 1; i >= 0; i -= 1) {
      const sp = this.reactionSparks[i];
      sp.age += dt;
      sp.speed *= Math.exp(-dt * 2.2);
      sp.dist += sp.speed * dt;
      sp.angle += dt * sp.spin * motion;
      if (sp.age >= sp.maxAge) {
        this.reactionSparks.splice(i, 1);
      }
    }

    for (let i = this.ambientMotes.length - 1; i >= 0; i -= 1) {
      const m = this.ambientMotes[i];
      m.age += dt;
      m.angle += m.angularSpeed * dt * motion;
      if (m.age >= m.maxAge) {
        this.ambientMotes.splice(i, 1);
      }
    }
  }

  /**
   * Spawn radial petal reaction sparks around flower center on strike, bloom, or purify.
   * @param {number} count
   * @param {'star' | 'dew' | 'orb'} [kind='star']
   */
  _spawnReactionSparks(count, kind = 'star') {
    const dirBias = kind === 'dew' ? 1 : -1;
    for (let i = 0; i < count; i += 1) {
      if (this.reactionSparks.length >= 32) {
        this.reactionSparks.shift();
      }
      this.reactionSparks.push({
        angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3,
        dist: this.radius * (kind === 'dew' ? 0.35 : 0.24),
        speed: (kind === 'dew' ? 38 : 54) + Math.random() * 58,
        spin: dirBias * (1.1 + Math.random() * 1.1),
        age: 0,
        maxAge: 0.48 + Math.random() * 0.42,
        size: (kind === 'orb' ? 2.0 : 2.3) + Math.random() * 2.3,
        kind,
      });
    }
  }

  _spawnStrikeSparks(count) {
    this._spawnReactionSparks(count, 'star');
  }
}

