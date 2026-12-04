import { FlowerRenderer } from './FlowerRenderer.js';

/**
 * Renders the interactive Conservatory Chamber Carillon constellation:
 * botanical vine-and-brass conduits, open & sealed anchor sockets, live drag/drop
 * validation rings, keybind slot badges, and z-sorted movable Carillon nodes.
 */
export class FlowerShowcaseLayer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   * @param {import('./ParticleSystem.js').ParticleSystem} deps.particleSystem
   */
  constructor({ config, carillonManager, particleSystem }) {
    this.config = config;
    this.carillonManager = carillonManager;
    this.particleSystem = particleSystem;
    this.renderer = new FlowerRenderer(config);
    this.enabled = false;
    this.calmMotion = false;
    this.resonatingAll = false;

    this._bloomQueueTimers = [];
  }

  /**
   * Direct access to the movable Carillon FlowerNode list.
   * @returns {Array<import('../entities/FlowerNode.js').FlowerNode>}
   */
  get flowers() {
    return this.carillonManager.nodes;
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
   * Activate showcase and play a staggered bud -> bloom sequence across all Carillon nodes.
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
    this.carillonManager.clearPreview();
  }

  /**
   * Toggle sustained resonance aura across all Carillon nodes.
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
   * Apply calm-motion setting across all Carillon nodes.
   * @param {boolean} enabled
   */
  setCalmMotion(enabled) {
    this.calmMotion = Boolean(enabled);
    for (const flower of this.flowers) {
      flower.calmMotion = this.calmMotion;
    }
  }

  /**
   * Advance anchor flash timers and all Carillon node animations.
   * @param {number} dt
   * @param {number} elapsed
   */
  update(dt, elapsed) {
    this.carillonManager.update(dt, elapsed);
  }

  /**
   * Render conservatory conduit vines, mount sockets, node pedestals, and sorted nodes.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    engine.withLogicalSpace((ctx) => {
      this._drawConstellationConduits(ctx);

      for (const slot of this.carillonManager.slots) {
        this._drawAnchorSocket(ctx, slot, elapsed);
      }

      // Draw species labels & [1..4] keybind tags beneath resting/moving nodes
      this.flowers.forEach((flower, index) => {
        this._drawNodeLabel(ctx, flower, index + 1);
      });

      // Render nodes sorted so active dragging/moving nodes float above resting ones
      const ordered = [...this.flowers].sort(
        (a, b) => (a.isDragging || a.isMoving ? 1 : 0) - (b.isDragging || b.isMoving ? 1 : 0)
      );
      this.renderer.renderCollection(ctx, ordered, elapsed);
    });
  }

  /**
   * Draw graceful botanical brass & vine arcs connecting the constellation sockets.
   */
  _drawConstellationConduits(ctx) {
    const unlocked = this.carillonManager.slots.filter((s) => !s.sealed);
    if (unlocked.length < 2) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(201, 164, 92, 0.22)';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(unlocked[0].x, unlocked[0].y);
    for (let i = 1; i < unlocked.length; i += 1) {
      const prev = unlocked[i - 1];
      const cur = unlocked[i];
      const midX = (prev.x + cur.x) * 0.5;
      const midY = (prev.y + cur.y) * 0.5 + 18;
      ctx.quadraticCurveTo(midX, midY, cur.x, cur.y);
    }
    ctx.stroke();

    // Subtle vine arch connecting canopy mounts to the sealed crown apex
    const sealed = this.carillonManager.slots.find((s) => s.sealed);
    if (sealed && unlocked.length >= 5) {
      ctx.strokeStyle = 'rgba(168, 139, 255, 0.16)';
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(unlocked[1].x, unlocked[1].y);
      ctx.quadraticCurveTo(510, 240, sealed.x, sealed.y);
      ctx.moveTo(unlocked[4].x, unlocked[4].y);
      ctx.quadraticCurveTo(770, 240, sealed.x, sealed.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  /**
   * Draw an individual conservatory mount socket (open, occupied, sealed, or highlighted).
   */
  _drawAnchorSocket(ctx, slot, elapsed) {
    const preview = this.carillonManager.previewStatus;
    const isCandidate = preview && preview.slot === slot;
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 1.8 + slot.index);

    ctx.save();
    ctx.translate(slot.x, slot.y);

    // Candidate valid/invalid placement ring during drag or click-to-move hover
    if (isCandidate || slot.flashLevel > 0.02) {
      const valid = isCandidate ? preview.valid : slot.flashTone === 'valid';
      const toneColor = valid
        ? this.config.INTERACTION.validColor
        : this.config.INTERACTION.invalidColor;
      const alpha = isCandidate ? 0.78 + breath * 0.18 : slot.flashLevel * 0.85;

      ctx.strokeStyle = toneColor;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 56 + (isCandidate ? breath * 4 : 0), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Socket crystal base disc
    ctx.globalAlpha = 1;
    ctx.fillStyle = slot.sealed ? 'rgba(34, 14, 22, 0.76)' : 'rgba(7, 29, 21, 0.68)';
    ctx.strokeStyle = slot.sealed
      ? 'rgba(232, 107, 122, 0.45)'
      : slot.occupantId
      ? 'rgba(201, 164, 92, 0.34)'
      : `rgba(110, 242, 214, ${0.28 + breath * 0.2})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner filigree or Sealed Crown mark
    if (slot.sealed) {
      ctx.strokeStyle = 'rgba(232, 107, 122, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, -10);
      ctx.lineTo(10, 10);
      ctx.moveTo(10, -10);
      ctx.lineTo(-10, 10);
      ctx.stroke();

      ctx.fillStyle = '#e86b7a';
      ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SEALED', 0, 54);
    } else if (!slot.occupantId) {
      ctx.strokeStyle = 'rgba(235, 208, 139, 0.35)';
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 22, elapsed * 0.4, elapsed * 0.4 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(110, 242, 214, 0.55)';
      ctx.beginPath();
      ctx.arc(0, 0, 4 + breath * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(197, 212, 203, 0.72)';
      ctx.font = '500 10px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(slot.label, 0, 56);
    }

    ctx.restore();
  }

  /**
   * Draw keybind slot badge [1–4], species name, and musical charge below each Carillon node.
   */
  _drawNodeLabel(ctx, flower, keyNumber) {
    const { x, y, radius, species, charge } = flower;
    const labelY = y + radius * 1.72 - flower.moveLift * 6;

    ctx.save();
    // Keycap badge [1..4]
    ctx.fillStyle = flower.selected ? 'rgba(235, 208, 139, 0.24)' : 'rgba(4, 17, 12, 0.86)';
    ctx.strokeStyle = flower.selected ? '#f7e9c6' : 'rgba(201, 164, 92, 0.45)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x - 52, labelY - 4, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = flower.selected ? '#f7e9c6' : '#c9a45c';
    ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(String(keyNumber), x - 52, labelY - 3.5);

    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = flower.selected ? '#f7e9c6' : '#f4efe3';
    ctx.font = '600 13.5px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(species.name, x + 8, labelY);

    ctx.fillStyle = charge.color;
    ctx.font = '500 10.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillText(`${species.note} · ${charge.symbol}`, x, labelY + 15);
    ctx.restore();
  }

  _clearBloomTimers() {
    for (const id of this._bloomQueueTimers) {
      clearTimeout(id);
    }
    this._bloomQueueTimers = [];
  }
}
