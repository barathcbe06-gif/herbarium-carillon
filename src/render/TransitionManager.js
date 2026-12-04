import { clamp, easeInOutCubic, easeOutQuart } from '../utils/math.js';

/**
 * Coordinates cinematic Canvas screen transitions (curtains, iris blooms, gold veils)
 * with Promise & EventBus hooks for seamless scene changes.
 * Extra 26: adds cinematic pulses, accent-aware styling, and sparkle motes.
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
    this._fxTime = 0;
    this._motes = this._createMotes();
    this._blocking = false;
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
   * Whether a scene-switching curtain is currently closing before midpoint (pre-midpoint lock).
   * @returns {boolean}
   */
  get isBlocking() {
    return this.phase === 'out' && this._blocking;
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
   * @param {{ style?: string, duration?: number, accent?: string }} [options]
   * @returns {Promise<void>}
   */
  revealIn(options = {}) {
    this._finishPending();
    this.style = options.style || this.config.TRANSITIONS.defaultStyle;
    this.accentKey = options.accent || this.accentKey;
    this._durationIn = options.duration ?? this.config.TRANSITIONS.durationInSec;
    this._blocking = Boolean(options.blocking);
    this.phase = 'in';
    this.progress = 1;
    this._timer = 0;
    this._onMidpoint = null;

    this.eventBus.emit('transition:start', {
      style: this.style,
      mode: 'revealIn',
      accent: this.accentKey,
      blocking: this._blocking,
    });
    return new Promise((resolve) => {
      this._resolvePromise = resolve;
    });
  }

  /**
   * Run a full two-stage transition (out -> midpoint callback -> in).
   * @param {{ style?: 'iris-bloom' | 'emerald-curtain' | 'gold-veil' | 'starlight-veil', durationOut?: number, durationIn?: number, onMidpoint?: Function, accent?: string, blocking?: boolean }} [options]
   * @returns {Promise<void>}
   */
  play(options = {}) {
    this._finishPending();
    this.style = options.style || this.config.TRANSITIONS.defaultStyle;
    this.accentKey = options.accent || this.accentKey;
    this._durationOut = options.durationOut ?? this.config.TRANSITIONS.durationOutSec;
    this._durationIn = options.durationIn ?? this.config.TRANSITIONS.durationInSec;
    this._blocking = options.blocking !== false;
    this._onMidpoint = typeof options.onMidpoint === 'function' ? options.onMidpoint : null;

    this.phase = 'out';
    this.progress = 0;
    this._timer = 0;

    this.eventBus.emit('transition:start', {
      style: this.style,
      mode: 'full',
      accent: this.accentKey,
      blocking: this._blocking,
    });
    return new Promise((resolve) => {
      this._resolvePromise = resolve;
    });
  }

  /**
   * Quick cinematic pulse (no midpoint, non-blocking). Useful for intro/overlay reveals.
   * @param {{ style?: string, durationOut?: number, durationIn?: number, accent?: string }} [options]
   * @returns {Promise<void>}
   */
  pulse(options = {}) {
    return this.play({
      style: options.style || 'gold-veil',
      durationOut: options.durationOut ?? 0.22,
      durationIn: options.durationIn ?? 0.42,
      accent: options.accent || this.accentKey,
      blocking: false,
      onMidpoint: typeof options.onMidpoint === 'function' ? options.onMidpoint : null,
    });
  }

  /**
   * Advance transition timing state machine.
   * @param {number} dt
   */
  update(dt) {
    this._fxTime += dt;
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
        this.phase = 'in';
        this._timer = 0;
        this.eventBus.emit('transition:midpoint', { style: this.style, accent: this.accentKey });
      }
      return;
    }

    if (this.phase === 'in') {
      const t = clamp(this._timer / Math.max(0.05, this._durationIn), 0, 1);
      this.progress = 1 - easeOutQuart(t);

      if (t >= 1) {
        this.progress = 0;
        this.phase = 'idle';
        this._blocking = false;
        this.eventBus.emit('transition:complete', { style: this.style, accent: this.accentKey });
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
      case 'starlight-veil':
        this._renderStarlightVeil(ctx, metrics);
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

    this._renderMotes(ctx, metrics, this.progress * 0.75);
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

    // soft inner glow at seam
    const seamGlow = ctx.createLinearGradient(halfPanel - 40, 0, halfPanel + 40, 0);
    seamGlow.addColorStop(0, 'rgba(235,208,139,0)');
    seamGlow.addColorStop(0.5, `rgba(235,208,139,${0.12 * this.progress})`);
    seamGlow.addColorStop(1, 'rgba(235,208,139,0)');
    ctx.fillStyle = seamGlow;
    ctx.fillRect(Math.max(0, halfPanel - 40), 0, 80, h);
    const seamGlow2 = ctx.createLinearGradient(w - halfPanel - 40, 0, w - halfPanel + 40, 0);
    seamGlow2.addColorStop(0, 'rgba(235,208,139,0)');
    seamGlow2.addColorStop(0.5, `rgba(235,208,139,${0.12 * this.progress})`);
    seamGlow2.addColorStop(1, 'rgba(235,208,139,0)');
    ctx.fillStyle = seamGlow2;
    ctx.fillRect(Math.max(0, w - halfPanel - 40), 0, 80, h);

    ctx.strokeStyle = gold.bright;
    ctx.globalAlpha = clamp(this.progress * 1.4, 0, 0.78);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(halfPanel, 0);
    ctx.lineTo(halfPanel, h);
    ctx.moveTo(w - halfPanel, 0);
    ctx.lineTo(w - halfPanel, h);
    ctx.stroke();

    this._renderMotes(ctx, metrics, this.progress * 0.55);
  }

  /**
   * Luminous golden-emerald atmospheric dissolve veil.
   */
  _renderGoldVeil(ctx, metrics) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const { emerald, gold, lumina } = this.config.PALETTE;
    const isAmber = this.accentKey === 'amber';

    ctx.fillStyle = isAmber ? '#090612' : emerald.abyss;
    ctx.globalAlpha = this.progress * 0.9;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.55);
    glow.addColorStop(0, `rgba(247, 233, 198, ${0.16 * this.progress})`);
    glow.addColorStop(0.35, isAmber ? `rgba(168, 139, 255, ${0.1 * this.progress})` : `rgba(110, 242, 214, ${0.08 * this.progress})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = gold.pale;
    ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 42 + this.progress * 140, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isAmber ? lumina.violet : lumina.cyan;
    ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.18;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 72 + this.progress * 190, 0, Math.PI * 2);
    ctx.stroke();

    this._renderMotes(ctx, metrics, this.progress * 0.9);
  }

  /**
   * Star-mist veil for victory/defeat transitions.
   */
  _renderStarlightVeil(ctx, metrics) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const { gold } = this.config.PALETTE;
    const isAmber = this.accentKey === 'amber';
    ctx.fillStyle = isAmber ? '#0a0616' : '#04110d';
    ctx.globalAlpha = this.progress * 0.88;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.46;
    const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.5);
    rg.addColorStop(0, `rgba(247, 233, 198, ${0.2 * this.progress})`);
    rg.addColorStop(0.3, isAmber ? `rgba(212, 139, 255, ${0.14 * this.progress})` : `rgba(110, 242, 214, ${0.12 * this.progress})`);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // sparkle rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this._fxTime * 0.12);
    ctx.globalAlpha = Math.sin(this.progress * Math.PI) * 0.22;
    ctx.strokeStyle = gold.pale;
    ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r1 = 30 + this.progress * 40;
      const r2 = 140 + this.progress * 220;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }
    ctx.restore();

    this._renderMotes(ctx, metrics, this.progress * 1.1, true);
  }

  _createMotes() {
    const motes = [];
    for (let i = 0; i < 28; i++) {
      motes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.8 + Math.random() * 2.2,
        s: 0.15 + Math.random() * 0.45,
        p: Math.random() * Math.PI * 2,
        gold: Math.random() > 0.35,
      });
    }
    return motes;
  }

  _renderMotes(ctx, metrics, alphaScale, starry = false) {
    const { cssWidth: w, cssHeight: h } = metrics;
    const isAmber = this.accentKey === 'amber';
    const aBase = clamp(alphaScale, 0, 1);
    if (aBase <= 0.01) return;
    for (const m of this._motes) {
      const tw = 0.55 + 0.45 * Math.sin(this._fxTime * (1.2 + m.s) + m.p);
      const x = m.x * w + Math.sin(this._fxTime * m.s + m.p) * 18;
      const y = m.y * h + Math.cos(this._fxTime * m.s * 0.8 + m.p) * 12;
      const alpha = aBase * (0.18 + tw * 0.28);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = m.gold ? '#f7e9c6' : (isAmber ? '#d8c3ff' : '#9ff5df');
      ctx.beginPath();
      ctx.arc(x, y, m.r * (starry ? 1.2 : 1), 0, Math.PI * 2);
      ctx.fill();
      if (starry && tw > 0.82) {
        ctx.globalAlpha = alpha * 0.75;
        ctx.strokeStyle = m.gold ? '#f7e9c6' : (isAmber ? '#d8c3ff' : '#9ff5df');
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(x - m.r * 3, y);
        ctx.lineTo(x + m.r * 3, y);
        ctx.moveTo(x, y - m.r * 3);
        ctx.lineTo(x, y + m.r * 3);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Resolve any active Promise cleanly.
   */
  _finishPending() {
    this._blocking = false;
    if (this._resolvePromise) {
      const resolve = this._resolvePromise;
      this._resolvePromise = null;
      resolve();
    }
  }
}
