import { clamp, easeOutQuart, lerp } from '../utils/math.js';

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
    this._trailAccumulator = 0;
    /** @type {Array<{ x: number, y: number, age: number, maxAge: number, size: number }>} */
    this.motionTrail = [];

    this.state = initialState;
    this.hovered = false;
    this.selected = false;
    this.calmMotion = false;

    // Continuous smooth animation channels
    const isBud = initialState === FLOWER_STATES.BUD;
    this.bloomProgress = isBud ? 0.16 : 1;
    this._bloomTarget = isBud ? 0.16 : 1;
    this._bloomTimer = 0;
    this._bloomStart = this.bloomProgress;

    this.hoverLevel = 0;
    this.selectionLevel = 0;
    this.selectionAngle = 0;
    this.resonanceLevel = initialState === FLOWER_STATES.RESONATING ? 1 : 0;
    this.glowIntensity = isBud ? 0.35 : 0.85;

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

    /** @type {Array<{ age: number, maxAge: number, startRadius: number, endRadius: number, color: string }>} */
    this.reactionWaves = [];
    /** @type {Array<{ angle: number, dist: number, speed: number, age: number, maxAge: number, size: number }>} */
    this.reactionSparks = [];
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
    this.spawnReactionWave(this.radius * 0.45, this.radius * 2.1, 0.75);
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
      0.62,
      this.config.INTERACTION?.validColor || '#5ce8b5'
    );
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

    this.spawnReactionWave(this.radius * 0.38, this.radius * 2.8, 0.72);
    this.spawnReactionWave(this.radius * 0.25, this.radius * 1.95, 0.52);
    this._spawnStrikeSparks(10);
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
      this.spawnReactionWave(this.radius * 0.5, this.radius * 2.35, 0.8);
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
      this.spawnReactionWave(this.radius * 0.55, this.radius * 2.25, 0.6, '#5ce8b5');
    }
    return wasContaminated && !this.isContaminated;
  }

  /**
   * Emit an expanding magical reaction ripple around the flower.
   */
  spawnReactionWave(startRadius, endRadius, maxAge = 0.7, color = this.species.palette.core) {
    this.reactionWaves.push({
      age: 0,
      maxAge,
      startRadius,
      endRadius,
      color,
    });
  }

  /**
   * Check whether a logical coordinate lies within this flower's interactive radius.
   * @param {number} lx
   * @param {number} ly
   * @returns {boolean}
   */
  containsPoint(lx, ly) {
    const hitRadius = this.radius * 1.25;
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

    // 2. Bloom progress interpolation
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

    // 4. Idle breathing, strike shimmer & charge orbital rotation
    const breathWave = Math.sin(elapsed * 2.1 * motion + this.phaseOffset);
    this.breathScale = 1 + breathWave * (0.032 + this.resonanceLevel * 0.02);
    const strikeVibrato = Math.sin(elapsed * 18.5 * motion + this.phaseOffset) * this.strikeIntensity * 0.065;
    this.petalFlutter = Math.sin(elapsed * 1.45 * motion + this.phaseOffset * 1.3) * 0.045 + strikeVibrato;
    this.ringAngle += dt * (0.35 + this.hoverLevel * 0.45 + this.resonanceLevel * 0.65 + this.strikeIntensity * 0.75) * motion;

    // 5. Periodic gentle aura ripple while resonating
    if (this.state === FLOWER_STATES.RESONATING && Math.random() < dt * 1.5) {
      this.spawnReactionWave(this.radius * 0.55, this.radius * 2.1, 0.85);
    }

    // 6. Center glow intensity envelope
    const baseGlow = (this.state === FLOWER_STATES.BUD ? 0.35 : 0.78 + breathWave * 0.1) * (1 - this.sporeLevel * 0.35);
    this.glowIntensity = clamp(
      baseGlow +
        this.hoverLevel * 0.2 +
        this.moveLift * 0.25 +
        this.resonanceLevel * 0.35 +
        this.strikeIntensity * 0.55,
      0.2,
      1.6
    );

    // 7. Advance magical reaction waves & orbiting sparks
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
      sp.dist += sp.speed * dt;
      sp.angle += dt * 1.3;
      if (sp.age >= sp.maxAge) {
        this.reactionSparks.splice(i, 1);
      }
    }
  }

  /**
   * Spawn radial petal reaction sparks around flower center on strike.
   * @param {number} count
   */
  _spawnStrikeSparks(count) {
    for (let i = 0; i < count; i += 1) {
      this.reactionSparks.push({
        angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25,
        dist: this.radius * 0.25,
        speed: 45 + Math.random() * 55,
        age: 0,
        maxAge: 0.45 + Math.random() * 0.35,
        size: 2.2 + Math.random() * 2.4,
      });
    }
  }
}

