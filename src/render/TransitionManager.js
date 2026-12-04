import { clamp, easeInOutCubic, easeOutQuart } from '../utils/math.js';

/**
 * Coordinates cinematic Canvas screen transitions (curtains, iris blooms, gold veils)
 * with Promise & EventBus hooks for seamless scene changes in future phases.
 */
export class TransitionManager {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('../core/EventBus.js').EventBus} eventBus
   */
  constructor(config, eventBus) {
    this.config = config;
    this.eventBus = eventBus;

    this.phase = 'idle'; // 'idle' | 'out' | 'in'
    this.style = config.TRANSITIONS.defaultStyle;
    this.accentKey = 'emerald';
    this.progress = 0; // 0 = completely open/clear, 1 = completely veiled
    this._timer = 0;
    this._durationOut = config.TRANSITIONS.durationOutSec;
    this._durationIn = config.TRANSITIONS.durationInSec;
    this._onMidpoint = null;
    this._resolvePromise = null;
  }

  /**
   * Return the topmost transition layer definition for CanvasEngine.
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'screen-transition-veil',
      order: this.config.LAYERS.TRANSITION,
      update: (dt) => this.update(dt),
      render: (ctx, metrics) => this.render(ctx, metrics),
    };
  }

  /**
   * Whether a transition animation is currently active.
   * @returns {boolean}
   */
  get isActive() {
    return this.phase !== 'idle';
  }

  /**
   * Align screen transition curtain palette with active conservatory wing ('emerald' | 'amber').
   * @param {string} accentKey
   */
  setAccent(accentKey = 'emerald') {
    this.accentKey = accentKey === 'amber' ? 'amber' : 'emerald';
  }

  /**
   * Play a gentle entry reveal from veiled emerald to open stage.
   * @param {{ style?: string, duration?: number }} [options]
   * @returns {Promise<void>}
   */
  revealIn(options = {}) {
    this._finishPending();
    this.style = options.style || this.config.TRANSITIONS.defaultStyle;
    this._durationIn = options.duration ?? this.config.TRANSITIONS.durationInSec;
    this.phase = 'in';
    this.progress = 1;
    this._timer = 0;
    this._onMidpoint = null;

    this.eventBus.emit('transition:start', { style: this.style, mode: 'revealIn' });
    return new Promise((resolve) => {
      this._resolvePromise = resolve;
    });
  }

  /**
   * Run a full two-stage transition (out -> midpoint callback -> in).
   * @param {{ style?: 'iris-bloom' | 'emerald-curtain' | 'gold-veil', durationOut?: number, durationIn?: number, onMidpoint?: Function }} [options]
   * @returns {Promise<void>}
   */
  play(options = {}) {
    this._finishPending();
    this.style = options.style || this.config.TRANSITIONS.defaultStyle;
    this._durationOut = options.durationOut ?? this.config.TRANSITIONS.durationOutSec;
    this._durationIn = options.durationIn ?? this.config.TRANSITIONS.durationInSec;
    this._onMidpoint = typeof options.onMidpoint === 'function' ? options.onMidpoint : null;

    this.phase = 'out';
    this.progress = 0;
    this._timer = 0;

    this.eventBus.emit('transition:start', { style: this.style, mode: 'full' });
    return new Promise((resolve) => {
      this._resolvePromise = resolve;
    });
  }

  /**
   * Advance transition timing state machine.
   * @param {number} dt
   */
  update(dt) {
    if (this.phase === 'idle') return;

    this._timer += dt;

    if (this.phase === 'out') {
      const t = clamp(this._timer / Math.max(0.05, this._durationOut), 0, 1);
      this.progress = easeInOutCubic(t);

      if (t >= 1) {
        if (this._onMidpoint) {
          this._onMidpoint();
          this._onMidpoint = null;
        }
        this.eventBus.emit('transition:midpoint', { style: this.style });
        this.phase = 'in';
        this._timer = 0;
      }
      return;
    }

    if (this.phase === 'in') {
      const t = clamp(this._timer / Math.max(0.05, this._durationIn), 0, 1);
      this.progress = 1 - easeOutQuart(t);

      if (t >= 1) {
        this.progress = 0;
        this.phase = 'idle';
        this.eventBus.emit('transition:complete', { style: this.style });
        this._finishPending();
      }
    }
  }

  /**
   * Render the active transition veil in DPR-scaled screen coordinates.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} metrics
   */
  render(ctx, metrics) {
    if (this.phase === 'idle' || this.progress <= 0.002) return;

    ctx.save();
    ctx.setTransform(metrics.dpr, 0, 0, metrics.dpr, 0, 0);

    switch (this.style) {
      case 'emerald-curtain':
        this._renderEmeraldCurtain(ctx, metrics);
        break;
      case 'gold-veil':
        this._renderGoldVeil(ctx, metrics);
        break;
      case 'iris-bloom':
      default:
        this._renderIrisBloom(ctx, metrics);
        break;
    }

    ctx.restore();
  }

  /**
   * Radial botanical iris closing/opening with burnished gold halo ring.
   */
  _renderIrisBloom(ctx, metrics) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const { emerald, gold } = this.config.PALETTE;
    const isAmber = this.accentKey === 'amber';
    const outerStop = isAmber ? 'rgba(19, 12, 41, ' : 'rgba(7, 29, 21, ';
    const abyssColor = isAmber ? '#060312' : emerald.abyss;
    const clearStop = isAmber ? 'rgba(6, 3, 18, 0)' : 'rgba(3, 13, 9, 0)';
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxRadius = Math.hypot(w, h) * 0.62;
    const openRadius = Math.max(0, maxRadius * (1 - this.progress));

    // Radial sanctuary iris veil tuned to active wing twilight/emerald atmosphere
    const irisGrad = ctx.createRadialGradient(cx, cy, openRadius * 0.72, cx, cy, Math.max(2, openRadius + 95));
    irisGrad.addColorStop(0, clearStop);
    irisGrad.addColorStop(0.65, `${outerStop}${0.88 * this.progress})`);
    irisGrad.addColorStop(1, abyssColor);

    ctx.fillStyle = irisGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle global darken at full peak
    if (this.progress > 0.75) {
      ctx.fillStyle = isAmber
        ? `rgba(6, 3, 18, ${(this.progress - 0.75) * 4 * 0.85})`
        : `rgba(3, 13, 9, ${(this.progress - 0.75) * 4 * 0.85})`;
      ctx.fillRect(0, 0, w, h);
    }

    // Double filigree antique-gold aperture ring
    if (openRadius > 4 && openRadius < maxRadius * 0.96) {
      ctx.strokeStyle = gold.bright;
      ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.68;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, openRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = isAmber ? 'rgba(168, 139, 255, 0.55)' : gold.pale;
      ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.36;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(cx, cy, openRadius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /**
   * Symmetric twin conservatory curtain wipe with antique-gold seam shimmer.
   */
  _renderEmeraldCurtain(ctx, metrics) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const { emerald, gold } = this.config.PALETTE;
    const isAmber = this.accentKey === 'amber';
    const halfPanel = (w * 0.52) * this.progress;

    const leftGrad = ctx.createLinearGradient(0, 0, halfPanel, 0);
    leftGrad.addColorStop(0, isAmber ? '#060312' : emerald.abyss);
    leftGrad.addColorStop(1, isAmber ? '#1a0f33' : emerald.deep);
    ctx.fillStyle = leftGrad;
    ctx.fillRect(0, 0, halfPanel, h);

    const rightGrad = ctx.createLinearGradient(w, 0, w - halfPanel, 0);
    rightGrad.addColorStop(0, isAmber ? '#060312' : emerald.abyss);
    rightGrad.addColorStop(1, isAmber ? '#1a0f33' : emerald.deep);
    ctx.fillStyle = rightGrad;
    ctx.fillRect(w - halfPanel, 0, halfPanel, h);

    ctx.strokeStyle = gold.bright;
    ctx.globalAlpha = clamp(this.progress * 1.4, 0, 0.78);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(halfPanel, 0);
    ctx.lineTo(halfPanel, h);
    ctx.moveTo(w - halfPanel, 0);
    ctx.lineTo(w - halfPanel, h);
    ctx.stroke();
  }

  /**
   * Luminous golden-emerald atmospheric dissolve veil.
   */
  _renderGoldVeil(ctx, metrics) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const { emerald, gold } = this.config.PALETTE;

    ctx.fillStyle = emerald.abyss;
    ctx.globalAlpha = this.progress * 0.94;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = gold.pale;
    ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 42 + this.progress * 140, 0, Math.PI * 2);
    ctx.stroke();
  }

  /**
   * Resolve any active Promise cleanly.
   */
  _finishPending() {
    if (this._resolvePromise) {
      const resolve = this._resolvePromise;
      this._resolvePromise = null;
      resolve();
    }
  }
}

