import { clamp } from '../utils/math.js';

/**
 * Manages score accumulation, dynamic harmonic combo multipliers, decay timers,
 * wing high-score persistence, and crisp telemetry updates for the Conservatory HUD.
 */
export class ScoreManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   */
  constructor({ config, eventBus }) {
    this.config = config;
    this.eventBus = eventBus;

    this.activeWingId = config.LEVELS[0].id;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.multiplier = 1;
    this.comboLabel = 'Steady';
    this.comboRemainingSec = 0;
    this.lastDelta = 0;
    this.lastReason = 'Ready';
    this.isActive = false;

    this._lastAlignedSignature = '';
    this._bestScores = this._loadHighScores();
    this._cleanups = this._bindEvents();
  }

  /**
   * Reset active session score and combo streak for a wing start or replay.
   * @param {string} [wingId=this.activeWingId]
   */
  resetForWing(wingId = this.activeWingId) {
    this.activeWingId = wingId || this.config.LEVELS[0].id;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.multiplier = 1;
    this.comboLabel = 'Steady';
    this.comboRemainingSec = 0;
    this.lastDelta = 0;
    this.lastReason = 'Conservatory Tuned';
    this._lastAlignedSignature = '';
    this._emitUpdate('reset');
  }

  /**
   * Enable or disable live combo timer decay based on gameplay activity.
   * @param {boolean} active
   */
  setActive(active) {
    this.isActive = Boolean(active);
  }

  /**
   * Advance combo decay window during active gameplay.
   * @param {number} dt
   */
  update(dt) {
    if (!this.isActive || this.combo <= 0) return;
    const stepDt = clamp(dt, 0, 0.1);
    const windowSec = this.config.SCORE?.comboWindowSec ?? 9.5;
    this.comboRemainingSec = Math.max(0, this.comboRemainingSec - stepDt);

    if (this.comboRemainingSec <= 0) {
      this.combo = 0;
      this.multiplier = 1;
      this.comboLabel = 'Steady';
      this.lastDelta = 0;
      this.lastReason = 'Streak Settled';
      this._emitUpdate('combo-expired');
    } else if (windowSec > 0) {
      this._emitUpdate('tick');
    }
  }

  /**
   * Return serialized scoring snapshot for HUD rendering and completion screen stats.
   * @returns {Object}
   */
  getSnapshot() {
    const windowSec = this.config.SCORE?.comboWindowSec ?? 9.5;
    return {
      wingId: this.activeWingId,
      score: this.score,
      formattedScore: this.formatScore(this.score),
      highScore: this.getHighScore(this.activeWingId),
      formattedHighScore: this.formatScore(this.getHighScore(this.activeWingId)),
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier: this.multiplier,
      comboLabel: this.comboLabel,
      comboTimerRatio: this.combo > 0 && windowSec > 0 ? clamp(this.comboRemainingSec / windowSec, 0, 1) : 0,
      lastDelta: this.lastDelta,
      lastReason: this.lastReason,
    };
  }

  /**
   * Get persisted high score for a conservatory wing.
   * @param {string} [wingId=this.activeWingId]
   * @returns {number}
   */
  getHighScore(wingId = this.activeWingId) {
    return Math.max(this.score, Number(this._bestScores[wingId] || 0));
  }

  /**
   * Format integer score with locale grouping and zero-padded readability.
   * @param {number} value
   * @returns {string}
   */
  formatScore(value = this.score) {
    const safe = Math.max(0, Math.round(value));
    return safe.toLocaleString('en-US');
  }

  /**
   * Detach EventBus subscriptions cleanly.
   */
  destroy() {
    for (const off of this._cleanups) {
      if (typeof off === 'function') off();
    }
    this._cleanups = [];
  }

  _bindEvents() {
    const sc = this.config.SCORE;
    return [
      this.eventBus.on('level:started', ({ wingId }) => {
        this.activeWingId = wingId || this.activeWingId;
        this.setActive(true);
        this._emitUpdate('started');
      }),

      this.eventBus.on('level:overrun', () => {
        this.setActive(false);
        this.combo = 0;
        this.multiplier = 1;
        this.comboLabel = 'Steady';
        this.comboRemainingSec = 0;
        this._emitUpdate('overrun');
      }),

      this.eventBus.on('level:completed', ({ wingId, stats }) => {
        this.setActive(false);
        const remaining = Number(stats?.pressureRemainingSec || 0);
        const bonus = remaining > 0 ? Math.round(remaining * (sc?.timeBonusPerSec ?? 25)) : 0;
        if (bonus > 0) {
          this._award(bonus, 'Time Bonus', false);
        }
        this._saveHighScore(wingId || this.activeWingId, this.score);
        this._emitUpdate('completed');
      }),

      this.eventBus.on('music:note-struck', ({ note, stepMatched }) => {
        if (!this.isActive) return;
        if (stepMatched) {
          this._incrementCombo();
          this._award((sc?.matchedNotePoints ?? 50) * this.multiplier, `Matched ${note}`, true);
        } else {
          this._award(sc?.freeNotePoints ?? 15, `Chime ${note}`, false);
        }
      }),

      this.eventBus.on('music:chord-resolved', (chord) => {
        if (!this.isActive || !chord) return;
        this._incrementCombo();
        const base = chord.isProgressionStep
          ? (sc?.chordResolvedPoints ?? 250)
          : (sc?.freeChordPoints ?? 120);
        this._award(base * this.multiplier, chord.name || 'Harmonic Chord', true);
      }),

      this.eventBus.on('music:progression-update', (state) => {
        if (!this.isActive) return;
        if (state?.reason === 'phrase-reset' && !state?.suiteCompleted && this.combo > 0) {
          this._breakCombo('Phrase Off-Key');
        }
      }),

      this.eventBus.on('gate:seal-lit', (snap) => {
        if (!this.isActive) return;
        this._award((sc?.sealLitPoints ?? 400) * this.multiplier, `Seal ${snap.unlockedSeals}/${snap.requiredSeals}`, true);
      }),

      this.eventBus.on('gate:opened', () => {
        if (!this.isActive) return;
        this._incrementCombo();
        this._award((sc?.gateOpenedPoints ?? 1200) * this.multiplier, 'Portal Unsealed', true);
        this._saveHighScore(this.activeWingId, this.score);
      }),

      this.eventBus.on('spore:node-purified', ({ node }) => {
        if (!this.isActive) return;
        this._incrementCombo();
        this._award((sc?.purifyBloomPoints ?? 180) * this.multiplier, `Purified ${node?.species?.name || 'Bloom'}`, true);
      }),

      this.eventBus.on('music:strike-damped', ({ recovered }) => {
        if (!this.isActive) return;
        if (!recovered && this.combo > 0) {
          this._breakCombo('Spore Dampened');
        }
      }),

      this.eventBus.on('collision:detected', (evt) => {
        if (!this.isActive) return;
        if (!evt?.live && this.combo > 0) {
          this._breakCombo('Polarity Clash');
        }
      }),

      this.eventBus.on('resonance:update', (metrics) => {
        if (!this.isActive || !metrics || metrics.hasBoardConflict) return;
        const sig = `${metrics.wingId}:${metrics.alignedCount}`;
        if (metrics.alignedCount >= 2 && sig !== this._lastAlignedSignature) {
          this._lastAlignedSignature = sig;
          this._award(sc?.railAlignedPoints ?? 120, 'Rail Harmonized', true);
        }
      }),
    ];
  }

  _incrementCombo() {
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.comboRemainingSec = this.config.SCORE?.comboWindowSec ?? 9.5;
    this._syncComboTier();
  }

  _breakCombo(reason) {
    this.combo = 0;
    this.multiplier = 1;
    this.comboLabel = 'Steady';
    this.comboRemainingSec = 0;
    this.lastDelta = 0;
    this.lastReason = reason;
    this._emitUpdate('combo-broken');
  }

  _syncComboTier() {
    const tiers = this.config.SCORE?.tiers || [];
    for (const tier of tiers) {
      if (this.combo >= tier.minCombo) {
        this.multiplier = tier.multiplier;
        this.comboLabel = tier.label;
        return;
      }
    }
    this.multiplier = 1;
    this.comboLabel = 'Steady';
  }

  _award(rawPoints, reason, refreshWindow) {
    const delta = Math.max(0, Math.round(rawPoints));
    this.score += delta;
    this.lastDelta = delta;
    this.lastReason = reason;
    if (refreshWindow && this.combo > 0) {
      this.comboRemainingSec = this.config.SCORE?.comboWindowSec ?? 9.5;
    }
    this._saveHighScore(this.activeWingId, this.score);
    this._emitUpdate('scored');
  }

  _emitUpdate(eventType) {
    this.eventBus.emit('score:update', {
      ...this.getSnapshot(),
      eventType,
    });
  }

  _loadHighScores() {
    try {
      const key = this.config.STORAGE_KEYS?.highScores;
      if (!key || typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _saveHighScore(wingId, val) {
    const current = Number(this._bestScores[wingId] || 0);
    if (val <= current) return;
    this._bestScores[wingId] = val;
    try {
      const key = this.config.STORAGE_KEYS?.highScores;
      if (key && typeof localStorage !== 'undefined') {
        localStorage.setItem(key, JSON.stringify(this._bestScores));
      }
    } catch {
      // Ignore storage quota / sandbox restrictions cleanly
    }
  }
}
