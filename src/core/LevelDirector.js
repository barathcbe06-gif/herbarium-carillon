import { clamp } from '../utils/math.js';

export const LEVEL_PHASES = Object.freeze({
  IDLE: 'idle',
  INTRO: 'intro',
  PLAYING: 'playing',
  COMPLETING: 'completing',
  COMPLETED: 'completed',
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
  }) {
    this.config = config;
    this.eventBus = eventBus;
    this.carillonManager = carillonManager;
    this.chargeSystem = chargeSystem;
    this.musicManager = musicManager;
    this.gateManager = gateManager;
    this.sporeManager = sporeManager;
    this.particleSystem = particleSystem;

    this.activeWingId = config.LEVELS[0].id;
    this.phase = LEVEL_PHASES.IDLE;
    this.steps = [];
    this.currentStepIndex = 0;
    this.guideVisible = true;
    this.calmMotion = false;

    this.elapsedSec = 0;
    this._completionTimer = 0;
    this._completionDelaySec = 1.15;
    this._victoryBurstAccum = 0;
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
    this._completionTimer = 0;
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

    // Hold Spore Storm during opening story/intro & early tutorial beats in Level 1
    if (this.sporeManager) {
      const deferSpores = this.steps.length >= 4;
      this.sporeManager.setEnabled(!skipIntro ? false : !deferSpores);
    }

    if (skipIntro) {
      this.dismissIntro();
    } else {
      this.phase = LEVEL_PHASES.INTRO;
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

    // In non-guided wings (e.g. Wing II), enable Spore Storm immediately on start
    if (this.sporeManager && this.steps.length < 4) {
      this.sporeManager.setEnabled(true);
    }

    this.eventBus.emit('level:started', {
      wingId: this.activeWingId,
      step: this.getCurrentStep(),
    });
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
    } else if (this.phase === LEVEL_PHASES.COMPLETING) {
      this._completionTimer += stepDt;
      this.celebrationProgress = clamp(this._completionTimer / this._completionDelaySec, 0, 1);

      this._victoryBurstAccum += stepDt;
      if (this.particleSystem && this._victoryBurstAccum >= 0.22) {
        this._victoryBurstAccum = 0;
        const gate = this.gateManager.gate;
        if (gate) {
          this.particleSystem.burst(gate.x - 24, gate.y, 10, 'pollen', {
            colors: ['gold', 'cyan', 'jade'],
            minSpeed: 35,
            maxSpeed: 120,
          });
        }
      }

      if (this._completionTimer >= this._completionDelaySec) {
        this._finalizeCompletion();
      }
    } else if (this.phase === LEVEL_PHASES.COMPLETED) {
      this.celebrationProgress = 1;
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
        const step = this.getCurrentStep();
        if (step?.id === 'align-carillon') {
          const aligned = this.chargeSystem?.metrics?.alignedCount ?? 0;
          if (aligned >= 2) {
            this._advanceStep();
          }
        }
      }),

      this.eventBus.on('resonance:update', (metrics) => {
        this.stats.railsAligned = Math.max(this.stats.railsAligned, metrics?.alignedCount ?? 0);
        this.stats.totalRails = metrics?.totalRails ?? this.stats.totalRails;
        if (this.phase === LEVEL_PHASES.PLAYING && this.getCurrentStep()?.id === 'align-carillon') {
          if ((metrics?.alignedCount ?? 0) >= 2) {
            this._advanceStep();
          }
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

  _advanceStep() {
    if (this.currentStepIndex < this.steps.length) {
      this.currentStepIndex += 1;
    }

    // Gradual mechanic reveal: wake dynamic Spore Drift when entering Triad stage (Beat 4)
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

    this._emitGuideUpdate();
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

    this.eventBus.emit('level:completed', {
      wingId: this.activeWingId,
      title: campaign?.completionTitle || `${levelMeta.title} Harmonized`,
      subtitle:
        campaign?.completionSubtitle ||
        'All harmonic chords and sanctuary seals stand resplendent in golden light.',
      stats: {
        ...this.stats,
        chordsText: `${this.stats.chordsCompleted} / ${this.stats.totalChords}`,
        railsText: `${this.stats.railsAligned} / ${this.stats.totalRails}`,
        timeText: this.formatElapsedTime(this.stats.elapsedSec),
      },
    });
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
