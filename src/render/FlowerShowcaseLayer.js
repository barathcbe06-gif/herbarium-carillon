import { FlowerNode, FLOWER_STATES } from '../entities/FlowerNode.js';
import { FlowerRenderer } from './FlowerRenderer.js';

/**
 * Interactive botanical specimen gallery rendered inside the Conservatory Chamber
 * view, showcasing all 4 signature flower species and their animation states.
 */
export class FlowerShowcaseLayer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./ParticleSystem.js').ParticleSystem} deps.particleSystem
   */
  constructor({ config, particleSystem }) {
    this.config = config;
    this.particleSystem = particleSystem;
    this.renderer = new FlowerRenderer(config);
    this.enabled = false;
    this.calmMotion = false;
    this.resonatingAll = false;

    const specs = [
      { id: 'specimen-lotus', speciesId: 'lumina-lotus', x: 300, y: 385, charge: 'positive' },
      { id: 'specimen-sunbell', speciesId: 'amber-sunbell', x: 525, y: 315, charge: 'negative' },
      { id: 'specimen-iris', speciesId: 'velvet-iris', x: 755, y: 315, charge: 'positive' },
      { id: 'specimen-camellia', speciesId: 'crimson-camellia', x: 980, y: 385, charge: 'harmonic' },
    ];

    this.flowers = specs.map(
      (spec) =>
        new FlowerNode({
          ...spec,
          radius: 54,
          initialState: FLOWER_STATES.BUD,
          config,
        })
    );

    this._bloomQueueTimers = [];
  }

  /**
   * Return CanvasEngine layer configuration (starts disabled until Chamber opens).
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'flower-specimen-showcase',
      order: this.config.LAYERS.WORLD_MAIN,
      enabled: this.enabled,
      update: (dt, elapsed) => this.update(dt, elapsed),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Activate showcase and play a staggered bud -> bloom sequence across all 4 flowers.
   */
  activateWithBloom() {
    this.enabled = true;
    this.resonatingAll = false;
    this._clearBloomTimers();

    this.flowers.forEach((flower, index) => {
      flower.foldToBud();
      const timer = setTimeout(() => {
        if (this.enabled) {
          flower.bloom();
        }
      }, 120 + index * 140);
      this._bloomQueueTimers.push(timer);
    });
  }

  /**
   * Deactivate showcase when returning to Main Menu.
   */
  deactivate() {
    this.enabled = false;
    this.resonatingAll = false;
    this._clearBloomTimers();
    for (const flower of this.flowers) {
      flower.hovered = false;
      flower.setResonating(false);
    }
  }

  /**
   * Toggle sustained resonance aura across all 4 specimens.
   * @returns {boolean} New resonance state
   */
  toggleResonance() {
    this.resonatingAll = !this.resonatingAll;
    for (const flower of this.flowers) {
      flower.setResonating(this.resonatingAll);
    }
    return this.resonatingAll;
  }

  /**
   * Apply calm-motion setting across all flower nodes.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
    for (const flower of this.flowers) {
      flower.calmMotion = this.calmMotion;
    }
  }

  /**
   * Update hover states for a logical pointer position; returns hovered FlowerNode or null.
   * @param {number} lx
   * @param {number} ly
   * @returns {FlowerNode | null}
   */
  handlePointerMove(lx, ly) {
    if (!this.enabled) return null;
    let hovered = null;
    for (const flower of this.flowers) {
      const hit = flower.containsPoint(lx, ly);
      flower.hovered = hit && hovered === null;
      if (flower.hovered) hovered = flower;
    }
    return hovered;
  }

  /**
   * Strike a flower at logical coordinates if hit; returns struck FlowerNode or null.
   * @param {number} lx
   * @param {number} ly
   * @returns {FlowerNode | null}
   */
  handlePointerDown(lx, ly) {
    if (!this.enabled) return null;
    const hit = this.flowers.find((f) => f.containsPoint(lx, ly));
    if (!hit) return null;

    hit.strike(1.1);
    this.particleSystem.burst(hit.x, hit.y, 18, 'spark');
    return hit;
  }

  /**
   * Advance all specimen flower animations.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    for (const flower of this.flowers) {
      flower.update(dt, elapsed);
    }
  }

  /**
   * Render pedestals, labels, and all 4 signature flowers in logical 1280×720 space.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    engine.withLogicalSpace((ctx) => {
      // Subtle botanical brass pedestals & specimen plaques beneath each bloom
      for (const flower of this.flowers) {
        this._drawSpecimenPedestal(ctx, flower);
      }

      this.renderer.renderCollection(ctx, this.flowers, elapsed);
    });
  }

  /**
   * Draw an arched stem pedestal & gold plaque beneath a showcased flower.
   */
  _drawSpecimenPedestal(ctx, flower) {
    const { x, y, radius, species, charge } = flower;
    const baseY = y + radius * 1.48;

    ctx.save();
    // Delicate stem connecting flower calyx to conservatory pedestal
    const stemGrad = ctx.createLinearGradient(x, y + 18, x, baseY + 34);
    stemGrad.addColorStop(0, species.palette.rim);
    stemGrad.addColorStop(0.5, '#1d5e46');
    stemGrad.addColorStop(1, 'rgba(7, 29, 21, 0.2)');
    ctx.strokeStyle = stemGrad;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y + 16);
    ctx.quadraticCurveTo(x - 8, (y + baseY) * 0.52, x, baseY + 28);
    ctx.stroke();

    // Soft glass pedestal ellipse
    ctx.fillStyle = 'rgba(7, 29, 21, 0.56)';
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, baseY + 30, 56, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Species & charge caption
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4efe3';
    ctx.font = '600 14px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(species.name, x, baseY + 56);

    ctx.fillStyle = charge.color;
    ctx.font = '500 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${species.note} · ${charge.label}`, x, baseY + 73);
    ctx.restore();
  }

  /**
   * Clear pending staggered bloom timers.
   */
  _clearBloomTimers() {
    for (const id of this._bloomQueueTimers) {
      clearTimeout(id);
    }
    this._bloomQueueTimers = [];
  }
}
