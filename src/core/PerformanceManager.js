/**
 * Lightweight rolling frame-time monitor and adaptive quality tier controller.
 * Keeps 60fps animation smooth across high-DPI desktops and mobile devices.
 */
export class PerformanceManager {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(config, eventBus) {
    this.config = config;
    this.eventBus = eventBus;

    const perf = config.PERFORMANCE;
    this.sampleWindow = perf.sampleWindow;
    this.samples = [];
    this.frameTimeMs = 16.67;
    this.avgFrameTimeMs = 16.67;
    this.fps = perf.tiers ? config.LOOP.targetFps : 60;
    this.droppedFrames = 0;

    this.tierOrder = ['eco', 'balanced', 'high'];
    this.currentTierKey = 'high';
    this._telemetryTimer = 0;
    this._tierCooldown = 0;
  }

  /**
   * Current active quality tier descriptor from configuration.
   * @returns {Object}
   */
  get tier() {
    return this.config.PERFORMANCE.tiers[this.currentTierKey];
  }

  /**
   * Record frame delta in seconds and evaluate adaptive quality thresholds.
   * @param {number} rawDeltaSec Unclamped real frame interval
   */
  recordFrame(rawDeltaSec) {
    const perf = this.config.PERFORMANCE;
    const ms = Math.max(0.5, rawDeltaSec * 1000);

    // Ignore extreme tab-background pauses so one tab switch doesn't force eco mode.
    if (ms < 250) {
      this.frameTimeMs = ms;
      this.samples.push(ms);
      if (this.samples.length > this.sampleWindow) {
        this.samples.shift();
      }

      const sum = this.samples.reduce((acc, v) => acc + v, 0);
      this.avgFrameTimeMs = sum / this.samples.length;
      this.fps = Math.round(Math.min(144, 1000 / Math.max(1, this.avgFrameTimeMs)));

      if (ms > perf.downgradeFrameMs) {
        this.droppedFrames += 1;
      }

      if (perf.adaptiveEnabled) {
        this._evaluateTier(rawDeltaSec);
      }
    }

    this._telemetryTimer += Math.min(rawDeltaSec, 0.1);
    if (this._telemetryTimer >= perf.telemetryIntervalSec) {
      this._telemetryTimer = 0;
      this.eventBus.emit('performance:metrics', this.getSnapshot());
    }
  }

  /**
   * Manually set a quality tier ('high' | 'balanced' | 'eco').
   * @param {'high' | 'balanced' | 'eco'} tierKey
   */
  setTier(tierKey) {
    if (!this.config.PERFORMANCE.tiers[tierKey] || tierKey === this.currentTierKey) {
      return;
    }
    const previous = this.currentTierKey;
    this.currentTierKey = tierKey;
    this._tierCooldown = this.config.PERFORMANCE.tierCooldownSec;
    this.eventBus.emit('performance:tier-change', {
      previous,
      current: tierKey,
      settings: this.tier,
    });
  }

  /**
   * Return an immutable snapshot of current performance telemetry.
   * @returns {Object}
   */
  getSnapshot() {
    return {
      fps: this.fps,
      frameTimeMs: Number(this.frameTimeMs.toFixed(1)),
      avgFrameTimeMs: Number(this.avgFrameTimeMs.toFixed(1)),
      droppedFrames: this.droppedFrames,
      tierKey: this.currentTierKey,
      tier: this.tier,
    };
  }

  /**
   * Adjust quality tier smoothly when rolling average crosses budget thresholds.
   * @param {number} dt
   */
  _evaluateTier(dt) {
    if (this._tierCooldown > 0) {
      this._tierCooldown = Math.max(0, this._tierCooldown - dt);
      return;
    }

    if (this.samples.length < this.sampleWindow) return;

    const perf = this.config.PERFORMANCE;
    const idx = this.tierOrder.indexOf(this.currentTierKey);

    if (this.avgFrameTimeMs > perf.downgradeFrameMs && idx > 0) {
      this.setTier(this.tierOrder[idx - 1]);
    } else if (this.avgFrameTimeMs < perf.upgradeFrameMs && idx < this.tierOrder.length - 1) {
      this.setTier(this.tierOrder[idx + 1]);
    }
  }
}

