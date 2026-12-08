/**
 * HTML5 Canvas 2D engine managing high-DPI sizing, logical coordinate transforms,
 * requestAnimationFrame timing, visibility pausing, performance management,
 * and depth-ordered render layers.
 */
export class CanvasEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('./ViewportManager.js').ViewportManager} viewportManager
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   * @param {import('./PerformanceManager.js').PerformanceManager} [performanceManager]
   */
  constructor(canvas, viewportManager, config, eventBus, performanceManager = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) {
      throw new Error('Unable to acquire 2D rendering context from canvas.');
    }

    this.viewportManager = viewportManager;
    this.config = config;
    this.eventBus = eventBus;
    this.performanceManager = performanceManager;

    /** @type {Array<{ id: string, order: number, enabled: boolean, opacity: number, update?: Function, render?: Function }>} */
    this.layers = [];
    this.running = false;
    this.paused = false;
    this.elapsed = 0;
    this._rafId = null;
    this._lastTimestamp = 0;
    this._lastUpdateTimestamp = 0;
    this.targetFps = config.LOOP?.targetFps || 60;
    this._frameIntervalMs = 1000 / this.targetFps;
    this._nextFrameTime = 0;

    this._onTick = this._tick.bind(this);
    this._onViewportResize = this._syncCanvasSize.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    this._onTierChange = this._handleTierChange.bind(this);
  }

  /**
   * Bind viewport resize, performance tier, and tab visibility listeners.
   */
  init() {
    this._syncCanvasSize(this.viewportManager.metrics);
    this._unsubscribeResize = this.eventBus.on('viewport:resize', this._onViewportResize);
    this._unsubscribeTier = this.eventBus.on('performance:tier-change', this._onTierChange);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  /**
   * Register an update/render layer sorted ascending by order.
   * @param {{ id: string, order?: number, enabled?: boolean, opacity?: number, update?: Function, render?: Function }} layer
   * @returns {() => void} Unregister callback
   */
  registerLayer(layer) {
    if (!layer || !layer.id) {
      throw new Error('CanvasEngine layer must specify a unique id.');
    }
    this.unregisterLayer(layer.id);
    this.layers.push({
      order: 0,
      enabled: true,
      opacity: 1,
      ...layer,
    });
    this.layers.sort((a, b) => a.order - b.order);
    return () => this.unregisterLayer(layer.id);
  }

  /**
   * Toggle whether a layer updates and renders without removing it.
   * @param {string} id
   * @param {boolean} enabled
   */
  setLayerEnabled(id, enabled) {
    const target = this.layers.find((layer) => layer.id === id);
    if (target) {
      target.enabled = Boolean(enabled);
    }
  }

  /**
   * Remove a layer by id.
   * @param {string} id
   */
  unregisterLayer(id) {
    this.layers = this.layers.filter((layer) => layer.id !== id);
  }

  /**
   * Set maximum rendering frame rate (e.g. 60 FPS standard or 30 FPS Low Power Mode).
   * Movement remains strictly delta-time driven and independent of render cadence.
   * @param {number} fps
   */
  setTargetFps(fps) {
    const numeric = Number(fps);
    const defaultFps = this.config.LOOP?.targetFps || 60;
    const next = Number.isFinite(numeric)
      ? Math.max(15, Math.min(144, Math.round(numeric)))
      : defaultFps;
    if (next === this.targetFps) return;
    this.targetFps = next;
    this._frameIntervalMs = 1000 / next;
    this._nextFrameTime = performance.now();
    this.performanceManager?.setTargetFps?.(next);
  }

  /**
   * Request a single static redraw when paused and visible.
   */
  requestRender() {
    if (!this.running) return;
    if (typeof document !== 'undefined' && this.config.LOOP?.pauseOnHidden && document.hidden) {
      return;
    }
    this._renderFrame();
  }

  /**
   * Start the single phase-locked requestAnimationFrame render loop.
   */
  start() {
    if (this.running) return;
    this.running = true;
    const now = performance.now();
    this._lastTimestamp = now;
    this._lastUpdateTimestamp = now;
    this._nextFrameTime = now;
    this._cancelTick();
    if (this.paused || (typeof document !== 'undefined' && this.config.LOOP?.pauseOnHidden && document.hidden)) {
      if (typeof document === 'undefined' || !document.hidden) {
        this._renderFrame();
      }
    } else {
      this._scheduleTick();
    }
    this.eventBus.emit('engine:start');
  }

  /**
   * Pause animation delta progression and halt active RAF redraws to save GPU power.
   */
  pause() {
    if (this.paused) return;
    this.paused = true;
    this._cancelTick();
    if (this.running && (typeof document === 'undefined' || !document.hidden)) {
      this._renderFrame();
    }
    this.eventBus.emit('engine:pause');
  }

  /**
   * Resume animation progression cleanly without a time spike.
   */
  resume() {
    this.paused = false;
    const now = performance.now();
    this._lastTimestamp = now;
    this._lastUpdateTimestamp = now;
    this._nextFrameTime = now;
    if (this.running) {
      this._scheduleTick();
    }
    this.eventBus.emit('engine:resume');
  }

  /**
   * Stop the requestAnimationFrame loop.
   */
  stop() {
    this.running = false;
    this._cancelTick();
    this.eventBus.emit('engine:stop');
  }

  /**
   * Execute a drawing callback within the 16:9 logical conservatory space.
   * @param {(ctx: CanvasRenderingContext2D, metrics: Object) => void} drawFn
   */
  withLogicalSpace(drawFn) {
    const metrics = this.viewportManager.metrics;
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(
      metrics.dpr * metrics.scale,
      0,
      0,
      metrics.dpr * metrics.scale,
      metrics.dpr * metrics.offsetX,
      metrics.dpr * metrics.offsetY
    );
    drawFn(ctx, metrics);
    ctx.restore();
  }

  /**
   * Execute a drawing callback directly in DPR-scaled CSS screen coordinates.
   * @param {(ctx: CanvasRenderingContext2D, metrics: Object) => void} drawFn
   */
  withScreenSpace(drawFn) {
    const metrics = this.viewportManager.metrics;
    const { ctx } = this;
    ctx.save();
    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
    drawFn(ctx, metrics);
    ctx.restore();
  }

  /**
   * Resize backing store to match DPR while keeping CSS layout size exact.
   * @param {Object} metrics
   */
  _syncCanvasSize(metrics) {
    let resized = false;
    if (
      this.canvas.width !== metrics.pixelWidth ||
      this.canvas.height !== metrics.pixelHeight
    ) {
      this.canvas.width = metrics.pixelWidth;
      this.canvas.height = metrics.pixelHeight;
      resized = true;
    }
    if (resized && this.running && this.paused) {
      this.requestRender();
    }
  }

  /**
   * Apply DPR cap adjustments emitted by PerformanceManager.
   * @param {{ settings: { maxDpr: number } }} payload
   */
  _handleTierChange({ settings }) {
    if (settings && typeof settings.maxDpr === 'number') {
      this.viewportManager.setMaxDpr(settings.maxDpr);
    }
  }

  /**
   * Automatically pause/resume loop progression when browser tab visibility changes.
   */
  _handleVisibilityChange() {
    if (!this.config.LOOP.pauseOnHidden) return;
    if (document.hidden) {
      this.pause();
    } else if (this.running) {
      this.resume();
    }
  }

  _scheduleTick() {
    if (!this.running || this.paused) return;
    if (typeof document !== 'undefined' && this.config.LOOP?.pauseOnHidden && document.hidden) {
      return;
    }
    if (this._rafId !== null) return;
    this._rafId = requestAnimationFrame(this._onTick);
  }

  _cancelTick() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  /**
   * Main phase-locked RAF frame step with delta-time independence.
   * @param {number} timestamp
   */
  _tick(timestamp) {
    this._rafId = null;
    if (!this.running || this.paused) return;
    if (typeof document !== 'undefined' && this.config.LOOP?.pauseOnHidden && document.hidden) {
      return;
    }

    const interval = this._frameIntervalMs;
    const jitterToleranceMs = Math.min(3.2, interval * 0.16);
    if (this._nextFrameTime > 0 && timestamp + jitterToleranceMs < this._nextFrameTime) {
      this._scheduleTick();
      return;
    }

    if (this._nextFrameTime <= 0 || timestamp - this._nextFrameTime > interval * 2) {
      this._nextFrameTime = timestamp + interval;
    } else {
      this._nextFrameTime += interval;
    }

    const lastUpdate = this._lastUpdateTimestamp || this._lastTimestamp || timestamp;
    const rawDelta = Math.max(0, (timestamp - lastUpdate) * 0.001);
    this._lastTimestamp = timestamp;
    this._lastUpdateTimestamp = timestamp;
    const dt = Math.min(rawDelta, this.config.LOOP.maxDeltaSec);

    if (this.performanceManager && rawDelta > 0) {
      this.performanceManager.recordFrame(rawDelta);
    }
    this.elapsed += dt;
    for (const layer of this.layers) {
      if (layer.enabled && typeof layer.update === 'function') {
        layer.update(dt, this.elapsed);
      }
    }

    this._renderFrame();
    this._scheduleTick();
  }

  /**
   * Clear canvas in DPR pixel space and render enabled layers in order.
   */
  _renderFrame() {
    const metrics = this.viewportManager.metrics;
    const { ctx } = this;

    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);

    // Avoid redundant full-viewport pixel fill when an opaque full-bleed bottom layer is active
    let hasOpaqueCover = false;
    for (let i = 0; i < this.layers.length; i += 1) {
      const layer = this.layers[i];
      if (layer.enabled && layer.opacity > 0) {
        hasOpaqueCover = Boolean(layer.opaque && layer.opacity >= 1);
        break;
      }
    }
    if (!hasOpaqueCover) {
      ctx.fillStyle = this.config.PALETTE.emerald.abyss;
      ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);
    }

    for (let i = 0; i < this.layers.length; i += 1) {
      const layer = this.layers[i];
      if (!layer.enabled || layer.opacity <= 0 || typeof layer.render !== 'function') {
        continue;
      }
      ctx.save();
      if (layer.opacity < 1) {
        ctx.globalAlpha = layer.opacity;
      }
      layer.render(ctx, metrics, this.elapsed, this);
      ctx.restore();
    }
  }

  /**
   * Tear down engine loop and listeners.
   */
  destroy() {
    this.stop();
    if (this._unsubscribeResize) {
      this._unsubscribeResize();
      this._unsubscribeResize = null;
    }
    if (this._unsubscribeTier) {
      this._unsubscribeTier();
      this._unsubscribeTier = null;
    }
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }
}
