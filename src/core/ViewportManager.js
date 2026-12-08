import { clamp } from '../utils/math.js';

/**
 * Computes responsive viewport metrics, DPR scaling, and CSS-to-logical transforms.
 */
export class ViewportManager {
  /**
   * @param {HTMLElement} stageElement
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(stageElement, config, eventBus) {
    this.stageElement = stageElement;
    this.config = config;
    this.eventBus = eventBus;
    this._maxDprOverride = config.VIEWPORT.maxDpr;
    this.lowPowerMode = false;

    this.metrics = {
      cssWidth: config.VIEWPORT.logicalWidth,
      cssHeight: config.VIEWPORT.logicalHeight,
      pixelWidth: config.VIEWPORT.logicalWidth,
      pixelHeight: config.VIEWPORT.logicalHeight,
      logicalWidth: config.VIEWPORT.logicalWidth,
      logicalHeight: config.VIEWPORT.logicalHeight,
      dpr: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      orientation: 'landscape',
      breakpoint: 'desktop',
    };

    this._onResize = this.measure.bind(this);
    this._onInvalidateRect = () => {
      this._rectDirty = true;
    };
    this._resizeObserver = null;
    this._stageRect = null;
    this._rectDirty = true;
    this._destroyed = false;
  }

  /**
   * Perform initial measurement and attach resize observers.
   */
  init() {
    this.measure();

    if (typeof ResizeObserver === 'function') {
      this._resizeObserver = new ResizeObserver(this._onResize);
      this._resizeObserver.observe(this.stageElement);
    }
    window.addEventListener('resize', this._onResize, { passive: true });
    window.addEventListener('orientationchange', this._onResize, { passive: true });
    window.addEventListener('scroll', this._onInvalidateRect, { passive: true, capture: true });
  }

  /**
   * Dynamically adjust the maximum DPR cap (used by PerformanceManager quality tiers).
   * @param {number} maxDpr
   */
  setMaxDpr(maxDpr) {
    const clamped = clamp(maxDpr, 1, this.config.VIEWPORT.maxDpr);
    if (clamped === this._maxDprOverride) return;
    this._maxDprOverride = clamped;
    this.measure();
  }

  /**
   * Toggle Low Power Mode DPR relief (reduces canvas fragment fill-rate cleanly).
   * @param {boolean} enabled
   */
  setLowPowerMode(enabled) {
    const next = Boolean(enabled);
    if (next === this.lowPowerMode) return;
    this.lowPowerMode = next;
    this.measure();
  }

  /**
   * Recalculate viewport dimensions, DPR backing resolution, and logical playfield fit.
   * @returns {typeof this.metrics}
   */
  measure() {
    if (this._destroyed) return this.metrics;

    const rect = this.stageElement.getBoundingClientRect();
    this._stageRect = {
      left: rect.left || 0,
      top: rect.top || 0,
      width: rect.width || 0,
      height: rect.height || 0,
    };
    this._rectDirty = false;
    const {
      logicalWidth,
      logicalHeight,
      minWidth,
      minHeight,
      breakpoints,
    } = this.config.VIEWPORT;

    const cssWidth = Math.max(minWidth, Math.round(rect.width || window.innerWidth));
    const cssHeight = Math.max(minHeight, Math.round(rect.height || window.innerHeight));
    const isCoarseTouchOnly =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse) and (hover: none)').matches;
    const isMobileSized = cssWidth <= 960 || cssHeight <= 540;
    const mobileMaxDpr = this.config.VIEWPORT.mobileMaxDpr ?? 1.5;
    let effectiveMaxDpr =
      isCoarseTouchOnly || isMobileSized
        ? Math.min(this._maxDprOverride, mobileMaxDpr)
        : this._maxDprOverride;
    if (this.lowPowerMode) {
      effectiveMaxDpr = Math.min(effectiveMaxDpr, 1.25);
    }
    const dpr = clamp(window.devicePixelRatio || 1, 1, effectiveMaxDpr);

    const scale = Math.min(cssWidth / logicalWidth, cssHeight / logicalHeight);
    const offsetX = (cssWidth - logicalWidth * scale) * 0.5;
    const offsetY = (cssHeight - logicalHeight * scale) * 0.5;
    const orientation = cssWidth >= cssHeight ? 'landscape' : 'portrait';

    let breakpoint = 'desktop';
    if (cssWidth <= breakpoints.compactWidth) {
      breakpoint = 'compact';
    } else if (cssWidth <= breakpoints.tabletWidth) {
      breakpoint = 'tablet';
    }

    this.metrics = {
      cssWidth,
      cssHeight,
      pixelWidth: Math.round(cssWidth * dpr),
      pixelHeight: Math.round(cssHeight * dpr),
      logicalWidth,
      logicalHeight,
      dpr,
      scale,
      offsetX,
      offsetY,
      orientation,
      breakpoint,
    };

    if (this.stageElement.dataset) {
      if (this.stageElement.dataset.orientation !== orientation) {
        this.stageElement.dataset.orientation = orientation;
      }
      if (this.stageElement.dataset.viewport !== breakpoint) {
        this.stageElement.dataset.viewport = breakpoint;
      }
    }

    this.eventBus.emit('viewport:resize', this.metrics);
    return this.metrics;
  }

  /**
   * Return the cached stage bounding box without forcing synchronous layout on hot pointer events.
   * @returns {{ left: number, top: number, width: number, height: number }}
   */
  getStageRect() {
    if (!this._rectDirty && this._stageRect && this._stageRect.width > 0 && this._stageRect.height > 0) {
      return this._stageRect;
    }
    const rect = this.stageElement.getBoundingClientRect();
    this._stageRect = {
      left: rect.left || 0,
      top: rect.top || 0,
      width: rect.width || 0,
      height: rect.height || 0,
    };
    this._rectDirty = false;
    return this._stageRect;
  }

  /**
   * Compute normalized [-1, 1] parallax coords and logical playfield coords in one cached lookup.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ valid: boolean, nx: number, ny: number, x: number, y: number }}
   */
  pointerToStage(clientX, clientY) {
    const rect = this.getStageRect();
    if (!rect.width || !rect.height) {
      return { valid: false, nx: 0, ny: 0, x: 0, y: 0 };
    }
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      valid: true,
      nx: (localX / rect.width) * 2 - 1,
      ny: (localY / rect.height) * 2 - 1,
      x: (localX - this.metrics.offsetX) / this.metrics.scale,
      y: (localY - this.metrics.offsetY) / this.metrics.scale,
    };
  }

  /**
   * Convert screen client coordinates into logical conservatory coordinates.
   * @param {number} clientX
   * @param {number} clientY
   * @returns {{ x: number, y: number }}
   */
  toLogical(clientX, clientY) {
    const rect = this.getStageRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    return {
      x: (localX - this.metrics.offsetX) / this.metrics.scale,
      y: (localY - this.metrics.offsetY) / this.metrics.scale,
    };
  }

  /**
   * Convert logical coordinates back to stage CSS coordinates.
   * @param {number} logicalX
   * @param {number} logicalY
   * @returns {{ x: number, y: number }}
   */
  toScreen(logicalX, logicalY) {
    return {
      x: this.metrics.offsetX + logicalX * this.metrics.scale,
      y: this.metrics.offsetY + logicalY * this.metrics.scale,
    };
  }

  /**
   * Clean up resize observers and event listeners.
   */
  destroy() {
    this._destroyed = true;
    this._stageRect = null;
    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    window.removeEventListener('scroll', this._onInvalidateRect, { capture: true });
  }
}
