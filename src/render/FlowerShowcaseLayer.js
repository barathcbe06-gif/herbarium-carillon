import { FlowerNode, FLOWER_STATES } from '../entities/FlowerNode.js';
import { FlowerRenderer } from './FlowerRenderer.js';

/**
 * Interactive botanical specimen gallery rendered inside the Conservatory Chamber
 * view, showcasing all 4 signature flower species, pedestals, and selection states.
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
      flower.deselect();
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
      this.flowers.forEach((flower, index) => {
        this._drawSpecimenPedestal(ctx, flower, index + 1);
      });

      this.renderer.renderCollection(ctx, this.flowers, elapsed);
    });
  }

  /**
   * Draw an arched stem pedestal, keybind slot badge, & gold plaque beneath a showcased flower.
   */
  _drawSpecimenPedestal(ctx, flower, slotNumber) {
    const { x, y, radius, species, charge } = flower;
    const baseY = y + radius * 1.48;
    const highlight = Math.max(flower.hoverLevel * 0.5, flower.selectionLevel);

    ctx.save();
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

    // Soft glass pedestal ellipse (brightens on hover/selection)
    ctx.fillStyle = highlight > 0.2 ? 'rgba(13, 46, 34, 0.78)' : 'rgba(7, 29, 21, 0.56)';
    ctx.strokeStyle =
      highlight > 0.2 ? species.palette.rim : 'rgba(201, 164, 92, 0.3)';
    ctx.lineWidth = 1 + highlight * 0.6;
    ctx.beginPath();
    ctx.ellipse(x, baseY + 30, 56 + highlight * 4, 12 + highlight * 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Keyboard shortcut slot badge [1..4] on pedestal rim
    const keyX = x;
    const keyY = baseY + 30;
    ctx.fillStyle = flower.selected ? 'rgba(235, 208, 139, 0.24)' : 'rgba(4, 17, 12, 0.86)';
    ctx.strokeStyle = flower.selected ? '#f7e9c6' : 'rgba(201, 164, 92, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(keyX, keyY, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = flower.selected ? '#f7e9c6' : '#c9a45c';
    ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(String(slotNumber), keyX, keyY + 0.5);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = flower.selected ? '#f7e9c6' : '#f4efe3';
    ctx.font = '600 14px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(species.name, x, baseY + 56);

    ctx.fillStyle = charge.color;
    ctx.font = '500 11px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${species.note} · ${charge.label}`, x, baseY + 73);
    ctx.restore();
  }

  _clearBloomTimers() {
    for (const id of this._bloomQueueTimers) {
      clearTimeout(id);
    }
    this._bloomQueueTimers = [];
  }
}
