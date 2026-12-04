import { clamp } from '../utils/math.js';

export const LEVEL_PHASES = Object.freeze({
  IDLE: 'idle',
  INTRO: 'intro',
  PLAYING: 'playing',
  COMPLETING: 'completing',
  COMPLETED: 'completed',
  OVERRUN: 'overrun',
});

/**
 * Orchestrates playable chapter flow, atmospheric story introduction,
 * gradual mechanic unlocks (strike -> alignment -> polarity -> chords -> spores -> gate),
 * and celebratory level completion statistics & animations.
 */
export class LevelDirector {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('./CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   * @param {import('./ChargeResonanceSystem.js').ChargeResonanceSystem} deps.chargeSystem
   * @param {import('./HarmonicMusicManager.js').HarmonicMusicManager} deps.musicManager
   * @param {import('./AcousticGateManager.js').AcousticGateManager} deps.gateManager
   * @param {import('./SporeStormManager.js').SporeStormManager} [deps.sporeManager]
   * @param {import('../render/ParticleSystem.js').ParticleSystem} [deps.particleSystem]
   */
  constructor({
    config,
    eventBus,
    carillonManager,
    chargeSystem,
    musicManager,
    gateManager,
    sporeManager = null,
    particleSystem = null,
    scoreManager = null,
    audioEngine = null,
  }) {
    this.config = config;
    this.eventBus = eventBus;
    this.carillonManager = carillonManager;
    this.chargeSystem = chargeSystem;
    this.musicManager = musicManager;
    this.gateManager = gateManager;
    this.sporeManager = sporeManager;
    this.particleSystem = particleSystem;
    this.scoreManager = scoreManager;
    this.audioEngine = audioEngine;

    this.activeWingId = config.LEVELS[0].id;
    this.phase = LEVEL_PHASES.IDLE;
    this.steps = [];
    this.currentStepIndex = 0;
    this.guideVisible = true;
    this.calmMotion = false;

    this.elapsedSec = 0;
    this._clockTickLast = -1;
    this.pressureLimitSec = 0;
    this.pressureRemainingSec = 0;
    this._pressureTickLast = -1;
    this._completionTimer = 0;
    this._completionDelaySec = 1.15;
    this._victoryBurstAccum = 0;
    this._petalAccum = 0;
    this.celebrationProgress = 0;

    this.stats = {
      wingId: this.activeWingId,
      wingTitle: config.LEVELS[0].title,
      chordsCompleted: 0,
      totalChords: 3,
      railsAligned: 0,
      totalRails: 3,
      collisionsBlocked: 0,
      sporesPurified: 0,
      elapsedSec: 0,
    };

    this._cleanups = this._bindEvents();
  }

  /**
   * Start or restart a playable level campaign cleanly.
   * @param {string} wingId
   * @param {{ skipIntro?: boolean }} [options]
   */
  startLevel(wingId, { skipIntro = false } = {}) {
    this.activeWingId = wingId;
    const levelMeta = this.config.LEVELS.find((l) => l.id === wingId) || this.config.LEVELS[0];
    const campaign = this.config.LEVEL_CAMPAIGN?.[wingId] || null;

    this.steps = (campaign?.steps || []).map((s) => ({ ...s }));
    this.currentStepIndex = 0;
    this.guideVisible = this.steps.length > 0;
    this.elapsedSec = 0;
    this.pressureLimitSec = campaign?.pressureLimitSec ?? 0;
    this.pressureRemainingSec = this.pressureLimitSec;
    this._pressureTickLast = -1;
    this._completionTimer = 0;
    this._completionDelaySec = wingId === 'wing-2' ? 1.35 : 1.15;
    this._victoryBurstAccum = 0;
    this.celebrationProgress = 0;

    this.stats = {
      wingId,
      wingTitle: levelMeta.title,
      chordsCompleted: 0,
      totalChords: this.musicManager.steps.length || 3,
      railsAligned: this.chargeSystem?.metrics?.alignedCount ?? 0,
      totalRails: this.chargeSystem?.metrics?.totalRails ?? 3,
      collisionsBlocked: 0,
      sporesPurified: 0,
      elapsedSec: 0,
    };

    // Hold Spore Storm during opening story/intro & early tutorial beats in Level 1 ONLY
    if (this.sporeManager) {
      const deferSpores = wingId === 'wing-1' && this.steps.length >= 4;
      this.sporeManager.setEnabled(!skipIntro ? false : !deferSpores);
    }

    this.phase = skipIntro ? LEVEL_PHASES.PLAYING : LEVEL_PHASES.INTRO;
    this._clockTickLast = -1;
    this._emitPressureUpdate(true);
    this._emitClockUpdate(true);

    if (skipIntro) {
      this.phase = LEVEL_PHASES.IDLE;
      this.dismissIntro();
    } else {
      this.eventBus.emit('level:intro', {
        wingId,
        eyebrow: campaign?.introEyebrow || `Conservatory ${levelMeta.roman} · ${levelMeta.subtitle}`,
        title: campaign?.introTitle || levelMeta.title,
        story: campaign?.introStory || levelMeta.prologue || levelMeta.description,
      });
    }
  }

  /**
   * Dismiss chapter story intro and begin active guided puzzle gameplay.
   */
  dismissIntro() {
    if (this.phase === LEVEL_PHASES.PLAYING) return;
    this.phase = LEVEL_PHASES.PLAYING;

    // Enable Spore Storm immediately on start in Wing II (or non-deferred chapters)
    const deferSpores = this.activeWingId === 'wing-1' && this.steps.length >= 4;
    if (this.sporeManager && !deferSpores) {
      this.sporeManager.loadWing(this.activeWingId);
      this.sporeManager.setEnabled(true);
    }

    this.eventBus.emit('level:started', {
      wingId: this.activeWingId,
      step: this.getCurrentStep(),
    });
    this._emitPressureUpdate(true);
    this._emitClockUpdate(true);
    this._emitGuideUpdate();
  }

  /**
   * Show or hide non-intrusive tutorial overlay hints cleanly.
   * @param {boolean} visible
   */
  setGuideVisible(visible) {
    this.guideVisible = Boolean(visible);
    this._emitGuideUpdate();
  }

  /**
   * Leave Chamber cleanly back to Main Menu without dangling timers.
   */
  stopLevel() {
    this.phase = LEVEL_PHASES.IDLE;
    this.celebrationProgress = 0;
    this.elapsedSec = 0;
    this._clockTickLast = -1;
    this.pressureLimitSec = 0;
    this.pressureRemainingSec = 0;
    this.scoreManager?.setActive(false);
    this._emitPressureUpdate(true);
    this._emitClockUpdate(true);
    if (this.sporeManager) {
      this.sporeManager.setEnabled(false);
    }
  }

  /**
   * Return the active Level 1 tutorial step, or null if complete/not guided.
   * @returns {Object | null}
   */
  getCurrentStep() {
    if (this.currentStepIndex >= this.steps.length) return null;
    return {
      ...this.steps[this.currentStepIndex],
      stepNumber: this.currentStepIndex + 1,
      totalSteps: this.steps.length,
    };
  }

  /**
   * Advance gameplay elapsed time, celebratory completion transition, and particle fountains.
   * @param {number} dt
   */
  update(dt) {
    const stepDt = clamp(dt, 0, 0.1);
    if (this.phase === LEVEL_PHASES.PLAYING) {
      this.elapsedSec += stepDt;
      this.stats.elapsedSec = this.elapsedSec;
      this.scoreManager?.update(stepDt);

      if (this.pressureLimitSec > 0 && this.gateManager?.state === 'locked') {
        this.pressureRemainingSec = Math.max(0, this.pressureRemainingSec - stepDt);
        this._emitPressureUpdate(false);
        if (this.pressureRemainingSec <= 0) {
          this._triggerSporeOverrun();
        }
      }
      this._emitClockUpdate(false);
    } else if (this.phase === LEVEL_PHASES.COMPLETING) {
      this._completionTimer += stepDt;
      this.celebrationProgress = clamp(this._completionTimer / this._completionDelaySec, 0, 1);

      this._victoryBurstAccum += stepDt;
      this._petalAccum += stepDt;
      if (this.particleSystem && this._victoryBurstAccum >= 0.2) {
        this._victoryBurstAccum = 0;
        const portals = this.gateManager?.portals;
        if (portals && portals.length >= 2) {
          for (const portal of portals) {
            const palette = portal.lane === 'lower-split' ? ['gold', 'violet', 'amber'] : ['gold', 'amber', 'cyan'];
            this.particleSystem.burst(portal.x - 18, portal.y, 9, 'pollen', {
              colors: palette,
              minSpeed: 38,
              maxSpeed: 132,
            });
          }
        } else {
          const gate = this.gateManager.gate;
          if (gate) {
            this.particleSystem.burst(gate.x - 24, gate.y, 10, 'pollen', {
              colors: ['gold', 'cyan', 'jade'],
              minSpeed: 35,
              maxSpeed: 120,
            });
          }
        }
      }

      if (this.particleSystem && this._petalAccum >= 0.16) {
        this._petalAccum = 0;
        this.particleSystem.burst(240 + Math.random() * 880, 560, 4, 'petal', {
          colors: ['gold', 'amber', 'cyan', 'rose'],
          minSpeed: 28,
          maxSpeed: 76,
        });
      }

      if (this._completionTimer >= this._completionDelaySec) {
        this._finalizeCompletion();
      }
    } else if (this.phase === LEVEL_PHASES.COMPLETED) {
      this.celebrationProgress = 1;
      this._petalAccum += stepDt;
      if (this.particleSystem && this._petalAccum >= 0.42) {
        this._petalAccum = 0;
        this.particleSystem.spawn('petal', {
          x: 160 + Math.random() * 980,
          y: 620,
          colors: ['gold', 'amber', 'cyan'],
        });
      }
    }
  }

  /**
   * Allow player to dismiss completion overlay and explore freely.
   */
  dismissCompletionModal() {
    if (this.phase === LEVEL_PHASES.COMPLETED) {
      this.eventBus.emit('level:freeplay-resumed', { wingId: this.activeWingId });
    }
  }

  /**
   * Format seconds cleanly as M:SS for stats HUD.
   * @param {number} sec
   * @returns {string}
   */
  formatElapsedTime(sec = this.stats.elapsedSec) {
    const total = Math.max(0, Math.round(sec));
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
  }

  /**
   * Remove EventBus listeners cleanly on destroy.
   */
  destroy() {
    for (const off of this._cleanups) {
      if (typeof off === 'function') off();
    }
    this._cleanups = [];
  }

  _bindEvents() {
    return [
      this.eventBus.on('music:note-struck', () => {
        if (this.phase !== LEVEL_PHASES.PLAYING) return;
        const step = this.getCurrentStep();
        if (step?.id === 'strike-bloom') {
          this._advanceStep();
        }
      }),

      this.eventBus.on('carillon:node-moved', () => {
        if (this.phase !== LEVEL_PHASES.PLAYING) return;
        this._evaluateWingStepOnBoardChange();
      }),

      this.eventBus.on('resonance:update', (metrics) => {
        this.stats.railsAligned = Math.max(this.stats.railsAligned, metrics?.alignedCount ?? 0);
        this.stats.totalRails = metrics?.totalRails ?? this.stats.totalRails;
        if (this.phase === LEVEL_PHASES.PLAYING) {
          this._evaluateWingStepOnBoardChange(metrics);
        }
      }),

      this.eventBus.on('gate:seal-lit', (snap) => {
        this.stats.chordsCompleted = Math.max(this.stats.chordsCompleted, snap.unlockedSeals);
        if (this.phase !== LEVEL_PHASES.PLAYING) return;
        const step = this.getCurrentStep();
        if (step?.id === 'first-chord' && snap.unlockedSeals >= 1) {
          this._advanceStep();
        } else if (step?.id === 'triad-and-spores' && snap.unlockedSeals >= 2) {
          this._advanceStep();
        } else if (step?.id === 'sanctuary-seal-1' && snap.unlockedSeals >= 2) {
          this._advanceStep();
        } else if (step?.id === 'sanctuary-seal-3' && snap.unlockedSeals >= 3) {
          this._advanceStep();
        }
      }),

      this.eventBus.on('gate:opened', () => {
        if (this.phase === LEVEL_PHASES.PLAYING) {
          this.currentStepIndex = this.steps.length;
          this.stats.chordsCompleted = this.musicManager.completedCount || this.stats.totalChords;
          this._beginCompletionSequence();
        }
      }),

      this.eventBus.on('collision:detected', (evt) => {
        if (!evt.live) {
          this.stats.collisionsBlocked += 1;
        }
      }),

      this.eventBus.on('spore:node-purified', () => {
        this.stats.sporesPurified += 1;
      }),
    ];
  }

  _evaluateWingStepOnBoardChange(metrics = null) {
    const step = this.getCurrentStep();
    if (!step) return;

    const aligned = metrics?.alignedCount ?? this.chargeSystem?.metrics?.alignedCount ?? 0;
    if (step.id === 'align-carillon' && aligned >= 2) {
      this._advanceStep();
      return;
    }

    if (step.id === 'sync-upper-network' || step.id === 'sync-lower-network') {
      const sync = this.gateManager?.getNetworkSyncState?.();
      if (!sync) return;
      if (step.id === 'sync-upper-network' && (sync.upperAligned || sync.synchronized)) {
        this._advanceStep();
        const nextAfter = this.getCurrentStep();
        if (nextAfter?.id === 'sync-lower-network' && sync.synchronized) {
          this._advanceStep();
        }
      } else if (step.id === 'sync-lower-network' && sync.synchronized) {
        this._advanceStep();
      }
    }
  }

  _advanceStep() {
    if (this.currentStepIndex < this.steps.length) {
      this.currentStepIndex += 1;
    }

    // Gradual mechanic reveal: wake dynamic Spore Drift when entering Triad stage (Beat 4) in Wing I
    const next = this.getCurrentStep();
    if (next?.id === 'triad-and-spores' && this.sporeManager && !this.sporeManager.enabled) {
      this.sporeManager.loadWing(this.activeWingId);
      this.sporeManager.setEnabled(true);
      this.eventBus.emit('level:mechanic-unlocked', {
        mechanic: 'spore-drift',
        message: 'Ambient Spore Drift awakened — watch for golden cloud warnings!',
      });
    }

    // Skip align-carillon automatically if board is already >= 2 aligned rails
    if (next?.id === 'align-carillon' && (this.chargeSystem?.metrics?.alignedCount ?? 0) >= 2) {
      this.currentStepIndex += 1;
    }

    // Skip sync steps if both networks are already synchronized
    const afterNext = this.getCurrentStep();
    if (afterNext?.id === 'sync-upper-network' || afterNext?.id === 'sync-lower-network') {
      const sync = this.gateManager?.getNetworkSyncState?.();
      if (sync?.synchronized) {
        while (
          this.currentStepIndex < this.steps.length &&
          (this.steps[this.currentStepIndex].id === 'sync-upper-network' ||
            this.steps[this.currentStepIndex].id === 'sync-lower-network')
        ) {
          this.currentStepIndex += 1;
        }
      }
    }

    this._emitGuideUpdate();
  }

  _triggerSporeOverrun() {
    if (this.phase === LEVEL_PHASES.OVERRUN) return;
    this.phase = LEVEL_PHASES.OVERRUN;

    if (this.sporeManager) {
      this.sporeManager.setEnabled(false);
    }

    for (const node of this.carillonManager.nodes) {
      node.setContamination(1);
      this.particleSystem?.burst(node.x, node.y, 12, 'spore', {
        colors: ['violet', 'amber'],
        minSpeed: 28,
        maxSpeed: 96,
      });
    }

    this.audioEngine?.playGameOver();

    const campaign = this.config.LEVEL_CAMPAIGN?.[this.activeWingId] || null;
    this.eventBus.emit('level:overrun', {
      wingId: this.activeWingId,
      title: campaign?.overrunTitle || 'Sanctuary Overrun by Spores',
      subtitle:
        campaign?.overrunSubtitle ||
        'The amethyst storm overtook both musical networks before the Twin Gates synchronized.',
      stats: {
        ...this.stats,
        scoreText: this.scoreManager ? this.scoreManager.formatScore(this.scoreManager.score) : '0',
        chordsText: `${this.stats.chordsCompleted} / ${this.stats.totalChords}`,
        timeText: this.formatElapsedTime(this.stats.elapsedSec),
      },
    });
    this._emitPressureUpdate(true);
    this._emitClockUpdate(true);
    this._emitGuideUpdate();
  }

  _emitPressureUpdate(force = false) {
    const active = this.pressureLimitSec > 0 && this.phase !== LEVEL_PHASES.IDLE;
    const rounded = Math.ceil(this.pressureRemainingSec);
    if (!force && rounded === this._pressureTickLast) return;
    this._pressureTickLast = rounded;

    const urgency =
      !active
        ? 'none'
        : rounded <= 15
        ? 'critical'
        : rounded <= 30
        ? 'warning'
        : 'steady';

    this.eventBus.emit('level:pressure-update', {
      wingId: this.activeWingId,
      active,
      remainingSec: rounded,
      limitSec: this.pressureLimitSec,
      formatted: this.formatElapsedTime(rounded),
      urgency,
    });
  }

  _emitClockUpdate(force = false) {
    const elapsedRounded = Math.floor(this.elapsedSec);
    const pressureActive = this.pressureLimitSec > 0 && this.phase !== LEVEL_PHASES.IDLE;
    const remainingRounded = Math.ceil(this.pressureRemainingSec);
    const key = pressureActive ? `cd:${remainingRounded}` : `el:${elapsedRounded}`;
    if (!force && key === this._clockTickLast) return;
    this._clockTickLast = key;

    const urgency =
      !pressureActive
        ? 'steady'
        : remainingRounded <= 15
        ? 'critical'
        : remainingRounded <= 30
        ? 'warning'
        : 'steady';

    this.eventBus.emit('level:clock-update', {
      wingId: this.activeWingId,
      clockMode: pressureActive ? 'countdown' : 'elapsed',
      displayTime: this.formatElapsedTime(pressureActive ? remainingRounded : elapsedRounded),
      elapsedSec: elapsedRounded,
      remainingSec: pressureActive ? remainingRounded : 0,
      urgency,
    });
  }

  _beginCompletionSequence() {
    this.phase = LEVEL_PHASES.COMPLETING;
    this._completionTimer = 0;
    this.celebrationProgress = 0;

    // Awaken all carillon flowers in unison resonance
    for (const node of this.carillonManager.nodes) {
      node.setResonating(true);
      this.particleSystem?.burst(node.x, node.y, 16, 'pollen', {
        colors: ['gold', node.species.glowKey],
        minSpeed: 30,
        maxSpeed: 105,
      });
    }

    this.eventBus.emit('level:completing', {
      wingId: this.activeWingId,
      stats: { ...this.stats },
    });
    this._emitGuideUpdate();
  }

  _finalizeCompletion() {
    this.phase = LEVEL_PHASES.COMPLETED;
    this.celebrationProgress = 1;
    const campaign = this.config.LEVEL_CAMPAIGN?.[this.activeWingId] || null;
    const levelMeta = this.config.LEVELS.find((l) => l.id === this.activeWingId) || this.config.LEVELS[0];
    const isFinalVictory = Boolean(campaign?.isFinalWing);

    // Floral blossom petal shower celebrating conservatory awakening
    if (this.particleSystem) {
      for (const node of this.carillonManager.nodes) {
        this.particleSystem.burst(node.x, node.y, 12, 'petal', {
          colors: ['gold', node.species.glowKey, 'rose'],
          minSpeed: 34,
          maxSpeed: 112,
        });
      }
      if (isFinalVictory) {
        for (const [bx, by] of [
          [260, 360],
          [640, 260],
          [940, 420],
          [1160, 353],
        ]) {
          this.particleSystem.burst(bx, by, 14, 'petal', {
            colors: ['gold', 'amber', 'cyan', 'violet'],
            minSpeed: 42,
            maxSpeed: 145,
          });
        }
      }
    }

    const baseStats = {
      ...this.stats,
      pressureRemainingSec: Math.max(0, Math.round(this.pressureRemainingSec)),
      chordsText: `${this.stats.chordsCompleted} / ${this.stats.totalChords}`,
      railsText: `${this.stats.railsAligned} / ${this.stats.totalRails}`,
      timeText: this.formatElapsedTime(this.stats.elapsedSec),
    };

    const payload = {
      wingId: this.activeWingId,
      isFinalVictory,
      title: campaign?.completionTitle || `${levelMeta.title} Harmonized`,
      subtitle:
        campaign?.completionSubtitle ||
        'All harmonic chords and sanctuary seals stand resplendent in golden light.',
      stats: baseStats,
    };

    this.eventBus.emit('level:completed', payload);

    if (isFinalVictory) {
      this.audioEngine?.playGrandVictory();
      this.eventBus.emit('level:victory', {
        wingId: this.activeWingId,
        eyebrow: campaign?.victoryEyebrow || 'Grand Finale · Conservatory Restored',
        title: campaign?.victoryTitle || 'Symphony of Forgotten Blooms',
        subtitle:
          campaign?.victorySubtitle ||
          'Every glasshouse sanctuary now rings together in radiant golden light.',
        stats: baseStats,
      });
    } else {
      this.audioEngine?.playLevelComplete?.(payload.title);
    }
  }

  _emitGuideUpdate() {
    this.eventBus.emit('level:guide-update', {
      wingId: this.activeWingId,
      phase: this.phase,
      visible: this.guideVisible && this.phase === LEVEL_PHASES.PLAYING && this.steps.length > 0,
      step: this.getCurrentStep(),
    });
  }
}
