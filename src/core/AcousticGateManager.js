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
    this.portals = [];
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
    const isDual = def?.mode === 'dual' && Array.isArray(def?.portals) && def.portals.length >= 2;
    const requiredSeals = def?.requiredSeals ?? 3;

    this.gate = {
      id: def?.id || 'gate-emerald-arch',
      title: def?.title || 'Atrium Chord-Gate',
      mode: isDual ? 'dual' : 'single',
      syncRequired: Boolean(def?.syncRequired),
      minAlignedSplits: def?.minAlignedSplits ?? 2,
      minNodesPerSplit: def?.minNodesPerSplit ?? 2,
      x: def?.x ?? 1202,
      y: def?.y ?? 352,
      width: def?.width ?? 102,
      height: def?.height ?? 266,
      requiredSeals,
      accent: def?.accent || '#5ce8b5',
      secondaryAccent: def?.secondaryAccent || null,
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

    if (isDual) {
      this.portals = def.portals.map((portalDef) => ({
        ...portalDef,
        requiredSeals,
        seals: Array.from({ length: requiredSeals }, (_, index) => ({
          index,
          lit: false,
          glow: 0,
          pos: this._calcSealPoint(portalDef, index, requiredSeals),
        })),
      }));
      this.seals = Array.from({ length: requiredSeals }, (_, index) => ({
        index,
        lit: false,
        glow: 0,
        pos: this._calcSealPoint(this.portals[0], index, requiredSeals),
      }));
    } else {
      this.portals = [];
      this.seals = Array.from({ length: requiredSeals }, (_, index) => ({
        index,
        lit: false,
        glow: 0,
        pos: this._calcSealPoint(this.gate, index, requiredSeals),
      }));
    }

    this.eventBus.emit('gate:reset', this.getStatusSnapshot());
  }

  /**
   * Evaluate whether split conservatory networks satisfy dual-target synchronization.
   * @returns {Object}
   */
  getNetworkSyncState() {
    const syncRequired = Boolean(this.gate?.syncRequired);
    const hasConflict = Boolean(
      this.chargeSystem?.metrics?.hasBoardConflict || this.chargeSystem?.metrics?.hasConflict
    );
    if (!syncRequired) {
      return {
        syncRequired: false,
        synchronized: !hasConflict,
        upperCount: 0,
        lowerCount: 0,
        upperAligned: true,
        lowerAligned: true,
        hasConflict,
      };
    }

    const rails = this.chargeSystem?.railManager?.rails || [];
    const minNodes = this.gate?.minNodesPerSplit ?? 2;
    const upperRail = rails.find((r) => r.id === 'rail-upper') || null;
    const lowerRail = rails.find((r) => r.id === 'rail-lower') || null;
    const upperCount = upperRail?.occupants?.length ?? 0;
    const lowerCount = lowerRail?.occupants?.length ?? 0;
    const upperAligned = upperRail?.status === 'aligned' && upperCount >= minNodes;
    const lowerAligned = lowerRail?.status === 'aligned' && lowerCount >= minNodes;

    return {
      syncRequired: true,
      synchronized: !hasConflict && upperAligned && lowerAligned,
      upperCount,
      lowerCount,
      upperAligned,
      lowerAligned,
      minNodesPerSplit: minNodes,
      hasConflict,
    };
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

    const targets = this._getActivePortalTargets();
    const syncState = this.getNetworkSyncState();

    // Once open or unlocking, sympathetic chords gently bathe portals in golden waves
    if (this.state !== GATE_STATES.LOCKED) {
      for (const target of targets) {
        this._spawnWave(target.x, target.y, 38, 145, this.config.PALETTE.gold.pale, 1.0);
      }
      this.goldenFlash = Math.max(this.goldenFlash, 0.5);
      return { accepted: true, unlocked: this.state === GATE_STATES.OPEN, reason: 'already-unsealed' };
    }

    if (syncState.syncRequired && !syncState.synchronized) {
      for (const target of targets) {
        this._spawnWave(target.x, target.y, 28, 108, target.accent || '#a88bff', 0.85);
      }
      this.audioEngine?.playGateSyncWarning?.();
      this.eventBus.emit('gate:sync-required', {
        ...this.getStatusSnapshot(),
        sync: syncState,
        chord: chordInfo,
      });
      return { accepted: false, unlocked: false, reason: 'sync-required', sync: syncState };
    }

    if (!chordInfo.isProgressionStep) {
      // Free-play chord vibrates the locked gate cleanly without bypassing seals
      for (const target of targets) {
        this._spawnWave(target.x, target.y, 28, 104, this.config.PALETTE.gold.bright, 0.8);
      }
      return { accepted: false, unlocked: false, reason: 'progression-required' };
    }

    if (this.unlockedSeals < this.gate.requiredSeals) {
      const idx = this.unlockedSeals;
      const seal = this.seals[idx];
      if (seal) {
        seal.lit = true;
        seal.glow = 1;
      }

      if (this.portals.length > 0) {
        for (const portal of this.portals) {
          const pSeal = portal.seals[idx];
          if (!pSeal) continue;
          pSeal.lit = true;
          pSeal.glow = 1;
          this._spawnWave(pSeal.pos.x, pSeal.pos.y, 10, 68, portal.accent || this.config.PALETTE.gold.bright, 0.95);
          this.particleSystem?.burst(pSeal.pos.x, pSeal.pos.y, 10, 'spark', {
            colors: ['gold', portal.lane === 'lower-split' ? 'violet' : 'amber'],
            minSpeed: 32,
            maxSpeed: 98,
          });
        }
      } else if (seal) {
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
    for (const portal of this.portals) {
      for (const pSeal of portal.seals) {
        pSeal.lit = true;
        pSeal.glow = 1;
      }
    }

    this.audioEngine?.playGateUnlock(this.gate.title);
    for (const target of this._getActivePortalTargets()) {
      this._spawnWave(target.x, target.y, 24, 168, this.config.PALETTE.gold.bright, 1.2);
      this._spawnWave(target.x, target.y, 16, 122, target.accent || this.gate.accent, 1.0);
      this.particleSystem?.burst(target.x, target.y, this.portals.length > 0 ? 16 : 22, 'spark', {
        colors: ['gold', 'amber', this.portals.length > 0 ? 'violet' : 'cyan'],
        minSpeed: 50,
        maxSpeed: 160,
        sizeScale: 1.15,
      });
    }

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
    for (const portal of this.portals) {
      for (const pSeal of portal.seals) {
        pSeal.glow = lerp(pSeal.glow, pSeal.lit ? 1 : 0, smooth);
      }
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
        for (const target of this._getActivePortalTargets()) {
          this._spawnWave(target.x, target.y, 22, 155, this.config.PALETTE.gold.pale, 1.15);
          this.particleSystem?.burst(target.x, target.y, this.portals.length > 0 ? 14 : 18, 'spark', {
            colors: ['gold', 'gold', this.portals.length > 0 ? 'violet' : 'cyan'],
            minSpeed: 55,
            maxSpeed: 150,
          });
        }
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
    return this._calcSealPoint(this.gate, index, total);
  }

  _calcSealPoint(gateDef, index, total = 3) {
    const gx = gateDef?.x ?? 1202;
    const gy = gateDef?.y ?? 352;
    const w = gateDef?.width ?? 102;
    const h = gateDef?.height ?? 266;
    const archTopY = gy - h * 0.5 + Math.min(38, h * 0.24);
    const span = total <= 1 ? 0 : index / (total - 1);
    const angle = Math.PI + span * Math.PI;
    const rx = w * 0.46;
    const ry = Math.min(36, h * 0.2);
    return {
      x: gx + Math.cos(angle) * rx,
      y: archTopY + Math.sin(angle) * ry,
    };
  }

  _getActivePortalTargets() {
    return this.portals.length > 0 ? this.portals : this.gate ? [this.gate] : [];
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
      mode: this.gate.mode,
      state: this.state,
      unlockedSeals: this.unlockedSeals,
      requiredSeals: this.gate.requiredSeals,
      unlockProgress: this.unlockProgress,
      openProgress: this.openProgress,
      sync: this.getNetworkSyncState(),
      portals: this.portals.map((p) => ({
        id: p.id,
        title: p.title,
        lane: p.lane,
        accent: p.accent,
        unlockedSeals: this.unlockedSeals,
        requiredSeals: this.gate.requiredSeals,
      })),
    };
  }

  _completeUnlock() {
    this.state = GATE_STATES.OPEN;
    this._openTimer = 0;
    this.openProgress = 0;
    this.goldenFlash = 1.35;

    // Monumental multi-wave resonance burst + golden/violet portal awakening
    const { gold } = this.config.PALETTE;
    for (const target of this._getActivePortalTargets()) {
      this._spawnWave(target.x, target.y, 28, 210, gold.pale, 1.45);
      this._spawnWave(target.x, target.y, 16, 165, target.accent || this.gate.accent, 1.15);

      const paletteColor = target.lane === 'lower-split' ? 'violet' : 'cyan';
      this.particleSystem?.burst(target.x, target.y - 26, 16, 'spark', {
        colors: ['gold', 'amber'],
        minSpeed: 65,
        maxSpeed: 195,
        sizeScale: 1.2,
      });
      this.particleSystem?.burst(target.x, target.y + 26, 16, 'spark', {
        colors: ['gold', paletteColor],
        minSpeed: 65,
        maxSpeed: 195,
        sizeScale: 1.2,
      });
    }

    this.audioEngine?.playGateOpened?.(this.gate.title);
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
