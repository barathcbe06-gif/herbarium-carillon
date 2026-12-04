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
    this._progress = this._loadProgress();
    this._bestScores = this._projectLegacyBestScores(this._progress); // legacy-compatible map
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
    const record = this.getWingRecord(this.activeWingId);
    return {
      wingId: this.activeWingId,
      score: this.score,
      formattedScore: this.formatScore(this.score),
      highScore: this.getHighScore(this.activeWingId),
      formattedHighScore: this.formatScore(this.getHighScore(this.activeWingId)),
      bestTimeSec: record.bestTimeSec,
      bestTimeText: this.formatTime(record.bestTimeSec),
      completions: record.completions,
      completed: record.completed,
      combo: this.combo,
      maxCombo: this.maxCombo,
      multiplier: this.multiplier,
      comboLabel: this.comboLabel,
      comboTimerRatio: this.combo > 0 && windowSec > 0 ? clamp(this.comboRemainingSec / windowSec, 0, 1) : 0,
      lastDelta: this.lastDelta,
      lastReason: this.lastReason,
    };
  }

  getHighScore(wingId = this.activeWingId) {
    return Math.max(this.score, Number(this.getWingRecord(wingId).highScore || 0));
  }

  getWingRecord(wingId = this.activeWingId) {
    const rec = this._progress?.wings?.[wingId];
    if (rec && typeof rec === 'object') return { ...rec };
    return this._defaultWingRecord();
  }

  getProgressSnapshot() {
    const wings = {};
    for (const lvl of this.config.LEVELS || []) wings[lvl.id] = this.getWingRecord(lvl.id);
    return { version: 1, updatedAt: this._progress?.updatedAt || 0, wings };
  }

  formatTime(sec) {
    if (sec === null || sec === undefined || sec === '') return '\u2014';
    const n = Number(sec);
    if (!Number.isFinite(n) || n < 0) return '\u2014';
    const total = Math.max(0, Math.round(n));
    const mins = Math.floor(total / 60);
    const rem = total % 60;
    return `${mins}:${String(rem).padStart(2, '0')}`;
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

  recordLevelCompletion({ wingId = this.activeWingId, score = this.score, timeSec = null, maxCombo = this.maxCombo } = {}) {
    const id = this._normalizeWingId(wingId);
    const rec = this._ensureWingRecord(id);
    const safeScore = this._safeInt(score, 0);
    const safeCombo = this._safeInt(maxCombo, 0);
    const safeTime = this._safeTime(timeSec);

    rec.completions = this._safeInt(rec.completions, 0) + 1;
    rec.completed = true;
    rec.lastCompletedAt = Date.now();
    rec.lastScore = safeScore;
    rec.lastTimeSec = safeTime;
    if (safeScore > rec.highScore) rec.highScore = safeScore;
    if (safeCombo > rec.bestCombo) rec.bestCombo = safeCombo;
    if (safeTime !== null && (rec.bestTimeSec === null || safeTime < rec.bestTimeSec)) rec.bestTimeSec = safeTime;

    this._progress.updatedAt = Date.now();
    this._bestScores[id] = rec.highScore;
    this._saveProgress();

    const detail = { wingId: id, record: { ...rec }, progress: this.getProgressSnapshot() };
    this.eventBus.emit('progress:update', detail);
    this._emitUpdate('progress');
    return detail;
  }

  /**
   * Clear all persisted level completion records, best times, and high scores safely.
   * @returns {Object} Clean empty progress snapshot
   */
  resetProgress() {
    this._progress = this._defaultProgress();
    this._bestScores = this._projectLegacyBestScores(this._progress);
    this._saveProgress();
    const snapshot = this.getProgressSnapshot();
    this.eventBus.emit('progress:update', { wingId: this.activeWingId, record: this.getWingRecord(this.activeWingId), progress: snapshot });
    this._emitUpdate('progress-reset');
    return snapshot;
  }

  _normalizeWingId(wingId) {
    const fallback = this.config.LEVELS?.[0]?.id || 'wing-1';
    const id = typeof wingId === 'string' ? wingId : fallback;
    return (this.config.LEVELS || []).some((l) => l.id === id) ? id : fallback;
  }
  _defaultWingRecord() {
    return { highScore: 0, bestTimeSec: null, bestCombo: 0, completions: 0, completed: false, lastScore: 0, lastTimeSec: null, lastCompletedAt: 0 };
  }
  _defaultProgress() {
    const wings = {};
    for (const lvl of this.config.LEVELS || []) wings[lvl.id] = this._defaultWingRecord();
    return { version: 1, updatedAt: 0, wings };
  }
  _ensureWingRecord(wingId) {
    const id = this._normalizeWingId(wingId);
    if (!this._progress || typeof this._progress !== 'object') this._progress = this._defaultProgress();
    if (!this._progress.wings || typeof this._progress.wings !== 'object') this._progress.wings = {};
    this._progress.wings[id] = this._sanitizeWingRecord(this._progress.wings[id], this._defaultWingRecord());
    return this._progress.wings[id];
  }
  _safeInt(value, fallback = 0) { const n = Number(value); return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback; }
  _safeTime(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return null;
    return Math.min(99 * 3600, Math.round(n * 10) / 10);
  }
  _sanitizeWingRecord(raw, base = this._defaultWingRecord()) {
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const completions = this._safeInt(src.completions, base.completions || 0);
    const highScore = this._safeInt(src.highScore, base.highScore || 0);
    return {
      highScore,
      bestTimeSec: this._safeTime(src.bestTimeSec),
      bestCombo: this._safeInt(src.bestCombo, base.bestCombo || 0),
      completions,
      completed: src.completed === true || completions > 0,
      lastScore: this._safeInt(src.lastScore, base.lastScore || 0),
      lastTimeSec: this._safeTime(src.lastTimeSec),
      lastCompletedAt: this._safeInt(src.lastCompletedAt, base.lastCompletedAt || 0),
    };
  }
  _sanitizeProgress(raw) {
    const base = this._defaultProgress();
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
    const wingsSrc = (src.wings && typeof src.wings === 'object' && !Array.isArray(src.wings)) ? src.wings : {};
    const wings = {};
    for (const lvl of this.config.LEVELS || []) wings[lvl.id] = this._sanitizeWingRecord(wingsSrc[lvl.id], base.wings[lvl.id]);
    for (const [k, v] of Object.entries(wingsSrc)) {
      if (!wings[k] && v && typeof v === 'object' && !Array.isArray(v)) wings[k] = this._sanitizeWingRecord(v, this._defaultWingRecord());
    }
    return { version: 1, updatedAt: this._safeInt(src.updatedAt, 0), wings };
  }
  _migrateLegacyHighScores() {
    const out = this._defaultProgress();
    try {
      const key = this.config.STORAGE_KEYS?.highScores;
      if (!key || typeof localStorage === 'undefined') return out;
      const raw = localStorage.getItem(key);
      if (!raw) return out;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
      for (const [wingId, val] of Object.entries(parsed)) {
        if (typeof wingId !== 'string') continue;
        const highScore = this._safeInt(val, 0);
        if (highScore <= 0) continue;
        if (!out.wings[wingId]) out.wings[wingId] = this._defaultWingRecord();
        out.wings[wingId].highScore = Math.max(out.wings[wingId].highScore, highScore);
      }
    } catch {}
    return out;
  }
  _projectLegacyBestScores(progress) {
    const map = {};
    const wings = progress?.wings && typeof progress.wings === 'object' ? progress.wings : {};
    for (const [id, rec] of Object.entries(wings)) map[id] = this._safeInt(rec?.highScore, 0);
    return map;
  }
  _loadProgress() {
    try {
      const key = this.config.STORAGE_KEYS?.progress;
      if (!key || typeof localStorage === 'undefined') return this._sanitizeProgress(this._migrateLegacyHighScores());
      const raw = localStorage.getItem(key);
      if (!raw) {
        const migrated = this._sanitizeProgress(this._migrateLegacyHighScores());
        // Persist migrated baseline so future loads are clean (safe no-op if storage unavailable).
        try { localStorage.setItem(key, JSON.stringify(migrated)); } catch {}
        return migrated;
      }
      let parsed = null;
      let invalid = false;
      try {
        parsed = JSON.parse(raw);
      } catch {
        invalid = true;
        parsed = {};
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.wings || typeof parsed.wings !== 'object') {
        invalid = true;
      }
      const sanitized = this._sanitizeProgress(parsed);
      const legacy = this._migrateLegacyHighScores();
      for (const [id, rec] of Object.entries(legacy.wings || {})) {
        if (!sanitized.wings[id]) sanitized.wings[id] = this._sanitizeWingRecord(rec);
        else if ((rec?.highScore || 0) > (sanitized.wings[id].highScore || 0)) sanitized.wings[id].highScore = rec.highScore;
      }
      if (invalid) {
        try { localStorage.setItem(key, JSON.stringify(sanitized)); } catch {}
      }
      return sanitized;
    } catch {
      return this._sanitizeProgress(this._migrateLegacyHighScores());
    }
  }
  _saveProgress() {
    try {
      const key = this.config.STORAGE_KEYS?.progress;
      if (key && typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(this._sanitizeProgress(this._progress)));
    } catch {}
    this._saveLegacyHighScores();
  }
  _saveLegacyHighScores() {
    try {
      const key = this.config.STORAGE_KEYS?.highScores;
      if (key && typeof localStorage !== 'undefined') localStorage.setItem(key, JSON.stringify(this._projectLegacyBestScores(this._progress)));
    } catch {}
  }
  _loadHighScores() { return this._projectLegacyBestScores(this._loadProgress()); }
  _saveHighScore(wingId, val) {
    const id = this._normalizeWingId(wingId);
    const rec = this._ensureWingRecord(id);
    const score = this._safeInt(val, 0);
    if (score <= rec.highScore) return;
    rec.highScore = score;
    this._bestScores[id] = score;
    this._progress.updatedAt = Date.now();
    this._saveProgress();
  }
}
