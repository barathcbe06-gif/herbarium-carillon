/**
 * HTML5 Canvas 2D engine managing high-DPI sizing, logical coordinate transforms,
 * requestAnimationFrame timing, visibility pausing, and ordered render layers.
 */
export class CanvasEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('./ViewportManager.js').ViewportManager} viewportManager
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(canvas, viewportManager, config, eventBus) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    if (!this.ctx) {
      throw new Error('Unable to acquire 2D rendering context from canvas.');
    }

    this.viewportManager = viewportManager;
    this.config = config;
    this.eventBus = eventBus;

    /** @type {Array<{ id: string, order: number, update?: Function, render?: Function }>} */
    this.layers = [];
    this.running = false;
    this.paused = false;
    this.elapsed = 0;
    this._rafId = null;
    this._lastTimestamp = 0;

    this._onTick = this._tick.bind(this);
    this._onViewportResize = this._syncCanvasSize.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
  }

  /**
   * Bind viewport resize and tab visibility listeners.
   */
  init() {
    this._syncCanvasSize(this.viewportManager.metrics);
    this._unsubscribeResize = this.eventBus.on('viewport:resize', this._onViewportResize);
    document.addEventListener('visibilitychange', this._onVisibilityChange);
  }

  /**
   * Register an update/render layer sorted ascending by order.
   * @param {{ id: string, order?: number, update?: Function, render?: Function }} layer
   * @returns {() => void} Unregister callback
   */
  registerLayer(layer) {
    if (!layer || !layer.id) {
      throw new Error('CanvasEngine layer must specify a unique id.');
    }
    this.unregisterLayer(layer.id);
    this.layers.push({ order: 0, ...layer });
    this.layers.sort((a, b) => a.order - b.order);
    return () => this.unregisterLayer(layer.id);
  }

  /**
   * Remove a layer by id.
   * @param {string} id
   */
  unregisterLayer(id) {
    this.layers = this.layers.filter((layer) => layer.id !== id);
  }

  /**
   * Start the requestAnimationFrame render loop.
   */
  start() {
    if (this.running) return;
    this.running = true;
    this._lastTimestamp = performance.now();
    this._rafId = requestAnimationFrame(this._onTick);
    this.eventBus.emit('engine:start');
  }

  /**
   * Pause animation delta progression.
   */
  pause() {
    this.paused = true;
    this.eventBus.emit('engine:pause');
  }

  /**
   * Resume animation progression cleanly without a time spike.
   */
  resume() {
    this.paused = false;
    this._lastTimestamp = performance.now();
    this.eventBus.emit('engine:resume');
  }

  /**
   * Stop the requestAnimationFrame loop.
   */
  stop() {
    this.running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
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
   * Resize backing store to match DPR while keeping CSS layout size exact.
   * @param {Object} metrics
   */
  _syncCanvasSize(metrics) {
    if (
      this.canvas.width !== metrics.pixelWidth ||
      this.canvas.height !== metrics.pixelHeight
    ) {
      this.canvas.width = metrics.pixelWidth;
      this.canvas.height = metrics.pixelHeight;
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

  /**
   * Main RAF frame step.
   * @param {number} timestamp
   */
  _tick(timestamp) {
    if (!this.running) return;

    const rawDelta = Math.max(0, (timestamp - this._lastTimestamp) * 0.001);
    this._lastTimestamp = timestamp;
    const dt = this.paused ? 0 : Math.min(rawDelta, this.config.LOOP.maxDeltaSec);

    if (!this.paused) {
      this.elapsed += dt;
      for (const layer of this.layers) {
        if (typeof layer.update === 'function') {
          layer.update(dt, this.elapsed);
        }
      }
    }

    this._renderFrame();
    this._rafId = requestAnimationFrame(this._onTick);
  }

  /**
   * Clear canvas in DPR pixel space and render registered layers in order.
   */
  _renderFrame() {
    const metrics = this.viewportManager.metrics;
    const { ctx } = this;

    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);
    ctx.fillStyle = this.config.PALETTE.emerald.abyss;
    ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

    for (const layer of this.layers) {
      if (typeof layer.render === 'function') {
        layer.render(ctx, metrics, this.elapsed, this);
      }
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
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }
}

