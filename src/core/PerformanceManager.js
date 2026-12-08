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
    this.sampleWindow = Math.max(1, perf.sampleWindow);
    this._sampleRing = new Float64Array(this.sampleWindow);
    this._ringIndex = 0;
    this._sampleCount = 0;
    this._sampleSum = 0;
    this.frameTimeMs = 16.67;
    this.avgFrameTimeMs = 16.67;
    this.fps = perf.tiers ? config.LOOP.targetFps : 60;
    this.targetFps = config.LOOP?.targetFps || 60;
    this.lowPowerMode = false;
    this.droppedFrames = 0;

    this.tierOrder = ['eco', 'balanced', 'high'];
    this.currentTierKey = 'high';
    this._telemetryTimer = 0;
    this._tierCooldown = 0;
  }

  /**
   * Chronological rolling frame-time samples (lazy view for diagnostics).
   * @returns {Array<number>}
   */
  get samples() {
    if (this._sampleCount === 0) return [];
    if (this._sampleCount < this.sampleWindow) {
      return Array.from(this._sampleRing.subarray(0, this._sampleCount));
    }
    const tail = Array.from(this._sampleRing.subarray(this._ringIndex));
    const head = Array.from(this._sampleRing.subarray(0, this._ringIndex));
    return tail.concat(head);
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
      if (this._sampleCount === this.sampleWindow) {
        this._sampleSum -= this._sampleRing[this._ringIndex];
      } else {
        this._sampleCount += 1;
      }
      this._sampleRing[this._ringIndex] = ms;
      this._sampleSum += ms;
      this._ringIndex = (this._ringIndex + 1) % this.sampleWindow;

      if (this._ringIndex === 0 && this._sampleCount === this.sampleWindow) {
        let exact = 0;
        for (let i = 0; i < this.sampleWindow; i += 1) {
          exact += this._sampleRing[i];
        }
        this._sampleSum = exact;
      }

      const baseTarget = this.config.LOOP?.targetFps || 60;
      const scale = Math.max(1, baseTarget / Math.max(15, this.targetFps));
      const effectiveDowngradeMs = perf.downgradeFrameMs * scale;

      this.avgFrameTimeMs = this._sampleSum / this._sampleCount;
      this.fps = Math.round(Math.min(144, 1000 / Math.max(1, this.avgFrameTimeMs)));

      if (ms > effectiveDowngradeMs) {
        this.droppedFrames += 1;
      }

      if (perf.adaptiveEnabled) {
        this._evaluateTier(rawDeltaSec, scale);
      }
    }

    this._telemetryTimer += Math.min(rawDeltaSec, 0.1);
    if (this._telemetryTimer >= perf.telemetryIntervalSec) {
      this._telemetryTimer = 0;
      this.eventBus.emit('performance:metrics', this.getSnapshot());
    }
  }

  /**
   * Update active target frame rate (e.g. 60 FPS standard or 30 FPS Low Power Mode).
   * Resets rolling samples cleanly so telemetry reflects the new cap immediately.
   * @param {number} targetFps
   */
  setTargetFps(targetFps) {
    const numeric = Number(targetFps);
    const baseTarget = this.config.LOOP?.targetFps || 60;
    const next = Number.isFinite(numeric)
      ? Math.max(15, Math.min(144, Math.round(numeric)))
      : baseTarget;
    if (next === this.targetFps) return;
    this.targetFps = next;
    this.lowPowerMode = next <= (this.config.LOOP?.lowPowerFps || 30);
    this._sampleRing.fill(0);
    this._ringIndex = 0;
    this._sampleCount = 0;
    this._sampleSum = 0;
    this.droppedFrames = 0;
    this.frameTimeMs = 1000 / next;
    this.avgFrameTimeMs = 1000 / next;
    this.fps = next;
    this._telemetryTimer = 0;
    this.eventBus.emit('performance:metrics', this.getSnapshot());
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
      targetFps: this.targetFps,
      lowPowerMode: this.lowPowerMode,
      tierKey: this.currentTierKey,
      tier: this.tier,
    };
  }

  /**
   * Adjust quality tier smoothly when rolling average crosses budget thresholds.
   * @param {number} dt
   * @param {number} [thresholdScale=1]
   */
  _evaluateTier(dt, thresholdScale = 1) {
    if (this._tierCooldown > 0) {
      this._tierCooldown = Math.max(0, this._tierCooldown - dt);
      return;
    }

    if (this._sampleCount < this.sampleWindow) return;

    const perf = this.config.PERFORMANCE;
    const idx = this.tierOrder.indexOf(this.currentTierKey);

    if (this.avgFrameTimeMs > perf.downgradeFrameMs * thresholdScale && idx > 0) {
      this.setTier(this.tierOrder[idx - 1]);
    } else if (this.avgFrameTimeMs < perf.upgradeFrameMs * thresholdScale && idx < this.tierOrder.length - 1) {
      this.setTier(this.tierOrder[idx + 1]);
    }
  }
}

