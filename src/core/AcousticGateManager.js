import { clamp, easeOutQuart, lerp } from '../utils/math.js';

export const GATE_STATES = Object.freeze({
  LOCKED: 'locked',
  UNLOCKING: 'unlocking',
  OPEN: 'open',
});

/**
 * Manages the Wing Sanctuary Acoustic Gate: multi-seal chord validation,
 * unlocking tumbler choreography, smooth portal door opening, golden light
 * bursts, expanding resonance waves, and clear HUD state synchronization.
 */
export class AcousticGateManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../audio/AudioEngine.js').AudioEngine} [deps.audioEngine]
   * @param {import('../render/ParticleSystem.js').ParticleSystem} [deps.particleSystem]
   * @param {import('./ChargeResonanceSystem.js').ChargeResonanceSystem} [deps.chargeSystem]
   */
  constructor({ config, eventBus, audioEngine = null, particleSystem = null, chargeSystem = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.audioEngine = audioEngine;
    this.particleSystem = particleSystem;
    this.chargeSystem = chargeSystem;

    this.activeWingId = config.LEVELS[0].id;
    this.gate = null;
    this.state = GATE_STATES.LOCKED;
    this.seals = [];
    this.unlockedSeals = 0;

    this.unlockProgress = 0;
    this.openProgress = 0;
    this.tumblerAngle = 0;
    this.goldenFlash = 0;
    this.lightIntensity = 0.28;
    this.calmMotion = false;

    this._unlockTimer = 0;
    this._openTimer = 0;
    this._midSparkFired = false;
    /** @type {Array<{ x: number, y: number, startR: number, endR: number, age: number, maxAge: number, color: string }>} */
    this.waves = [];

    this.loadWing(this.activeWingId);
  }

  /**
   * Initialize sealed gate geometry and chord locks for the selected conservatory wing.
   * @param {string} wingId
   */
  loadWing(wingId) {
    this.activeWingId = wingId;
    const def = this.config.GATES?.wings?.[wingId] || this.config.GATES?.wings?.['wing-1'];
    this.gate = {
      id: def?.id || 'gate-emerald-arch',
      title: def?.title || 'Atrium Chord-Gate',
      x: def?.x ?? 1202,
      y: def?.y ?? 352,
      width: def?.width ?? 102,
      height: def?.height ?? 266,
      requiredSeals: def?.requiredSeals ?? 3,
      accent: def?.accent || '#5ce8b5',
    };

    this.state = GATE_STATES.LOCKED;
    this.unlockedSeals = 0;
    this.unlockProgress = 0;
    this.openProgress = 0;
    this.tumblerAngle = 0;
    this.goldenFlash = 0;
    this.lightIntensity = 0.28;
    this._unlockTimer = 0;
    this._openTimer = 0;
    this._midSparkFired = false;
    this.waves = [];

    this.seals = Array.from({ length: this.gate.requiredSeals }, (_, index) => ({
      index,
      lit: false,
      glow: 0,
      pos: this.getSealPoint(index, this.gate.requiredSeals),
    }));

    this.eventBus.emit('gate:reset', this.getStatusSnapshot());
  }

  /**
   * Re-lock gate cleanly when resetting chord progression.
   */
  reset() {
    this.loadWing(this.activeWingId);
  }

  /**
   * Validate a resolved chord event against conservatory gate lock requirements.
   * Rejects unlocks if an unresolved polarity conflict currently exists.
   * @param {Object} chordInfo
   * @returns {{ accepted: boolean, unlocked: boolean, reason: string }}
   */
  validateChord(chordInfo) {
    if (!chordInfo) {
      return { accepted: false, unlocked: false, reason: 'missing-chord' };
    }

    if (this.chargeSystem?.metrics?.hasConflict) {
      return { accepted: false, unlocked: false, reason: 'polarity-conflict' };
    }

    // Once open or unlocking, sympathetic chords gently bathe the portal in golden waves
    if (this.state !== GATE_STATES.LOCKED) {
      this._spawnWave(this.gate.x, this.gate.y, 44, 155, this.config.PALETTE.gold.pale, 1.0);
      this.goldenFlash = Math.max(this.goldenFlash, 0.5);
      return { accepted: true, unlocked: this.state === GATE_STATES.OPEN, reason: 'already-unsealed' };
    }

    if (!chordInfo.isProgressionStep) {
      // Free-play chord vibrates the locked gate sympathetically without bypassing seals
      this._spawnWave(this.gate.x, this.gate.y, 32, 110, this.config.PALETTE.gold.bright, 0.8);
      return { accepted: false, unlocked: false, reason: 'progression-required' };
    }

    if (this.unlockedSeals < this.gate.requiredSeals) {
      const idx = this.unlockedSeals;
      const seal = this.seals[idx];
      if (seal) {
        seal.lit = true;
        seal.glow = 1;
        this._spawnWave(seal.pos.x, seal.pos.y, 10, 74, this.config.PALETTE.gold.bright, 0.95);
        this.particleSystem?.burst(seal.pos.x, seal.pos.y, 14, 'spark', {
          colors: ['gold', 'cyan'],
          minSpeed: 35,
          maxSpeed: 105,
        });
      }
      this.unlockedSeals += 1;
      this.audioEngine?.playSealLit(this.unlockedSeals, this.gate.requiredSeals);
      this.eventBus.emit('gate:seal-lit', {
        ...this.getStatusSnapshot(),
        chord: chordInfo,
      });
    }

    if (this.unlockedSeals >= this.gate.requiredSeals || chordInfo.suiteCompleted) {
      this.startUnlockSequence(chordInfo);
      return { accepted: true, unlocked: true, reason: 'unlock-triggered' };
    }

    return { accepted: true, unlocked: false, reason: 'seal-ignited' };
  }

  /**
   * Launch animated brass-tumbler unlocking and radiant portal reveal choreography.
   * @param {Object | null} [chordInfo=null]
   */
  startUnlockSequence(chordInfo = null) {
    if (this.state === GATE_STATES.UNLOCKING || this.state === GATE_STATES.OPEN) return;

    this.state = GATE_STATES.UNLOCKING;
    this._unlockTimer = 0;
    this.unlockProgress = 0;
    this.openProgress = 0;
    this._midSparkFired = false;
    this.goldenFlash = 1.15;

    for (const seal of this.seals) {
      seal.lit = true;
      seal.glow = 1;
    }

    this.audioEngine?.playGateUnlock(this.gate.title);
    this._spawnWave(this.gate.x, this.gate.y, 26, 175, this.config.PALETTE.gold.bright, 1.2);
    this._spawnWave(this.gate.x, this.gate.y, 18, 125, this.gate.accent, 1.0);
    this.particleSystem?.burst(this.gate.x, this.gate.y, 22, 'spark', {
      colors: ['gold', 'amber', 'cyan'],
      minSpeed: 50,
      maxSpeed: 160,
      sizeScale: 1.15,
    });

    this.eventBus.emit('gate:unlocking', {
      ...this.getStatusSnapshot(),
      chord: chordInfo,
    });
  }

  /**
   * Advance lock tumblers, gate door swing animation, golden flare, and wave fronts.
   * @param {number} dt
   */
  update(dt) {
    const stepDt = clamp(dt, 0, 0.1);
    const motion = this.calmMotion ? 0.45 : 1;
    const smooth = 1 - Math.exp(-stepDt * 8);

    for (const seal of this.seals) {
      seal.glow = lerp(seal.glow, seal.lit ? 1 : 0, smooth);
    }

    if (this.goldenFlash > 0) {
      const decayRate = this.state === GATE_STATES.UNLOCKING ? 0.4 : 0.85;
      this.goldenFlash = Math.max(0, this.goldenFlash - stepDt * decayRate);
    }

    if (this.state === GATE_STATES.LOCKED) {
      const ratio = this.gate.requiredSeals > 0 ? this.unlockedSeals / this.gate.requiredSeals : 0;
      this.tumblerAngle += stepDt * (0.25 + ratio * 0.55) * motion;
      this.lightIntensity = lerp(this.lightIntensity, 0.28 + ratio * 0.36, smooth);
    } else if (this.state === GATE_STATES.UNLOCKING) {
      const unlockDur = this.config.GATES?.unlockDurationSec ?? 1.3;
      this._unlockTimer += stepDt;
      this.unlockProgress = clamp(this._unlockTimer / unlockDur, 0, 1);
      this.tumblerAngle += stepDt * (2.2 + easeOutQuart(this.unlockProgress) * 6.5) * motion;
      this.lightIntensity = lerp(this.lightIntensity, 1.45, smooth);

      if (!this._midSparkFired && this.unlockProgress >= 0.48) {
        this._midSparkFired = true;
        this._spawnWave(this.gate.x, this.gate.y, 24, 165, this.config.PALETTE.gold.pale, 1.15);
        this.particleSystem?.burst(this.gate.x, this.gate.y, 18, 'spark', {
          colors: ['gold', 'gold', 'cyan'],
          minSpeed: 55,
          maxSpeed: 150,
        });
      }

      if (this.unlockProgress >= 1) {
        this._completeUnlock();
      }
    } else if (this.state === GATE_STATES.OPEN) {
      const openDur = this.config.GATES?.openDurationSec ?? 1.15;
      this._openTimer += stepDt;
      this.openProgress = clamp(this._openTimer / openDur, 0, 1);
      this.tumblerAngle += stepDt * 0.45 * motion;
      this.lightIntensity = lerp(this.lightIntensity, 1.05, smooth);
    }

    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      this.waves[i].age += stepDt * motion;
      if (this.waves[i].age >= this.waves[i].maxAge) {
        this.waves.splice(i, 1);
      }
    }
  }

  /**
   * Return logical arch position for Chord Seal #index (shared by renderer & VFX bursts).
   * @param {number} index
   * @param {number} total
   * @returns {{ x: number, y: number }}
   */
  getSealPoint(index, total = 3) {
    const gx = this.gate?.x ?? 1202;
    const gy = this.gate?.y ?? 352;
    const w = this.gate?.width ?? 102;
    const archTopY = gy - (this.gate?.height ?? 266) * 0.5 + 38;
    const span = total <= 1 ? 0 : index / (total - 1);
    const angle = Math.PI + span * Math.PI; // -180deg (left rim) -> -90deg (crown) -> 0deg (right rim)
    const rx = w * 0.46;
    const ry = 36;
    return {
      x: gx + Math.cos(angle) * rx,
      y: archTopY + Math.sin(angle) * ry,
    };
  }

  /**
   * Snapshot gate status for HUD display and event payloads.
   * @returns {Object}
   */
  getStatusSnapshot() {
    return {
      wingId: this.activeWingId,
      id: this.gate.id,
      title: this.gate.title,
      state: this.state,
      unlockedSeals: this.unlockedSeals,
      requiredSeals: this.gate.requiredSeals,
      unlockProgress: this.unlockProgress,
      openProgress: this.openProgress,
    };
  }

  _completeUnlock() {
    this.state = GATE_STATES.OPEN;
    this._openTimer = 0;
    this.openProgress = 0;
    this.goldenFlash = 1.35;

    // Monumental multi-wave resonance burst + golden light explosion
    const { gold } = this.config.PALETTE;
    this._spawnWave(this.gate.x, this.gate.y, 32, 230, gold.pale, 1.45);
    this._spawnWave(this.gate.x, this.gate.y, 18, 175, this.gate.accent, 1.15);

    this.particleSystem?.burst(this.gate.x, this.gate.y - 36, 20, 'spark', {
      colors: ['gold', 'amber'],
      minSpeed: 65,
      maxSpeed: 195,
      sizeScale: 1.25,
    });
    this.particleSystem?.burst(this.gate.x, this.gate.y + 36, 20, 'spark', {
      colors: ['gold', 'cyan'],
      minSpeed: 65,
      maxSpeed: 195,
      sizeScale: 1.25,
    });

    this.eventBus.emit('gate:opened', this.getStatusSnapshot());
  }

  _spawnWave(x, y, startR, endR, color, maxAge = 1.2) {
    this.waves.push({
      x,
      y,
      startR,
      endR,
      color,
      age: 0,
      maxAge: this.config.GATES?.waveLifetimeSec ? Math.max(maxAge, 0.8) : maxAge,
    });
  }
}
