import { clamp, easeOutQuart } from '../utils/math.js';
import { LEVEL_PHASES } from '../core/LevelDirector.js';

/**
 * Renders subtle Canvas tutorial spotlights & trajectory cues during Level 1 beats,
 * and paints a radiant golden aurora sweep across the conservatory during victory completion.
 */
export class TutorialOverlayRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/LevelDirector.js').LevelDirector} deps.levelDirector
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   * @param {import('../core/AcousticGateManager.js').AcousticGateManager} deps.gateManager
   */
  constructor({ config, levelDirector, carillonManager, gateManager }) {
    this.config = config;
    this.levelDirector = levelDirector;
    this.carillonManager = carillonManager;
    this.gateManager = gateManager;
    this.enabled = false;
  }

  /**
   * Return CanvasEngine layer configuration (order 47 above WORLD_MAIN).
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'level-guide-overlay',
      order: this.config.LAYERS.LEVEL_GUIDE ?? 47,
      enabled: this.enabled,
      update: (dt) => this.levelDirector.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Render guided step highlights or Level Completion victory light sweep.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    const phase = this.levelDirector.phase;

    engine.withLogicalSpace((ctx) => {
      if (phase === LEVEL_PHASES.COMPLETING || phase === LEVEL_PHASES.COMPLETED) {
        this._drawVictoryAurora(ctx, elapsed);
      } else if (phase === LEVEL_PHASES.OVERRUN) {
        this._drawGameOverEclipse(ctx, elapsed);
      }

      if (phase === LEVEL_PHASES.PLAYING && this.levelDirector.guideVisible) {
        const step = this.levelDirector.getCurrentStep();
        if (step) {
          this._drawStepCue(ctx, step, elapsed);
        }
      }
    });
  }

  _drawStepCue(ctx, step, elapsed) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
    const { gold, lumina } = this.config.PALETTE;

    const targetFlower = step.targetSpeciesId
      ? this.carillonManager.nodes.find((n) => n.speciesId === step.targetSpeciesId) || null
      : null;
    const targetSlot =
      Number.isInteger(step.targetSlotIndex)
        ? this.carillonManager.slots.find((s) => s.index === step.targetSlotIndex) || null
        : null;

    if (targetFlower) {
      ctx.save();
      ctx.strokeStyle = gold.pale;
      ctx.globalAlpha = 0.52 + pulse * 0.38;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -elapsed * 18;
      ctx.beginPath();
      ctx.arc(targetFlower.x, targetFlower.y, targetFlower.radius * (1.64 + pulse * 0.08), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    if (targetFlower && targetSlot && !targetSlot.sealed) {
      const midX = (targetFlower.x + targetSlot.x) * 0.5;
      const midY = (targetFlower.y + targetSlot.y) * 0.5 + 48;

      ctx.save();
      // Guided dotted path trajectory to open target socket
      ctx.strokeStyle = lumina.cyan;
      ctx.globalAlpha = 0.55 + pulse * 0.3;
      ctx.lineWidth = 2.0;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -elapsed * 26;
      ctx.beginPath();
      ctx.moveTo(targetFlower.x, targetFlower.y);
      ctx.quadraticCurveTo(midX, midY, targetSlot.x, targetSlot.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target socket beacon ring
      ctx.strokeStyle = lumina.jade;
      ctx.globalAlpha = 0.72 + pulse * 0.25;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(targetSlot.x, targetSlot.y, 48 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawVictoryAurora(ctx, elapsed) {
    const progress = clamp(this.levelDirector.celebrationProgress, 0, 1);
    const eased = easeOutQuart(progress);
    const portals = this.gateManager.portals;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);

    if (portals && portals.length >= 2) {
      const upper = portals[0];
      const lower = portals[1];
      const sweepRadius = 220 + eased * 780;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Upper golden Sanctuary beacon + Lower violet-amber beacon intersecting at twin sanctuary zenith
      for (const [idx, portal] of portals.entries()) {
        const g = ctx.createRadialGradient(
          portal.x,
          portal.y,
          16,
          portal.x - 180,
          portal.y,
          sweepRadius
        );
        if (idx === 0) {
          g.addColorStop(0, `rgba(255, 224, 152, ${0.24 * eased})`);
          g.addColorStop(0.45, `rgba(255, 190, 92, ${0.14 * eased + pulse * 0.04})`);
          g.addColorStop(1, 'rgba(255, 190, 92, 0)');
        } else {
          g.addColorStop(0, `rgba(232, 206, 255, ${0.24 * eased})`);
          g.addColorStop(0.45, `rgba(168, 139, 255, ${0.14 * eased + pulse * 0.04})`);
          g.addColorStop(1, 'rgba(168, 139, 255, 0)');
        }
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1280, 720);
      }

      // Synchronized twilight-gold harmonic convergence ribbon across both lanes
      ctx.strokeStyle = `rgba(255, 232, 178, ${0.22 * eased + pulse * 0.1})`;
      ctx.lineWidth = 3 + pulse * 2;
      ctx.beginPath();
      ctx.moveTo(435, 355);
      ctx.quadraticCurveTo(840, 250, upper.x, upper.y);
      ctx.moveTo(435, 355);
      ctx.quadraticCurveTo(840, 455, lower.x, lower.y);
      ctx.stroke();

      // Radiating golden bloom coronas across twin Sanctuary flowers
      for (const node of this.carillonManager.nodes) {
        const nGrad = ctx.createRadialGradient(node.x, node.y, 4, node.x, node.y, 82 + pulse * 14);
        nGrad.addColorStop(0, `rgba(255, 232, 178, ${0.24 * eased})`);
        nGrad.addColorStop(1, 'rgba(168, 139, 255, 0)');
        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, 92, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return;
    }

    const gate = this.gateManager.gate;
    if (!gate) return;

    const sweepRadius = 260 + eased * 820;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createRadialGradient(gate.x, gate.y, 18, gate.x - 160, gate.y, sweepRadius);
    grad.addColorStop(0, `rgba(247, 233, 198, ${0.26 * eased})`);
    grad.addColorStop(0.45, `rgba(235, 208, 139, ${0.14 * eased + pulse * 0.04})`);
    grad.addColorStop(1, 'rgba(110, 242, 214, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);

    // Radiating golden bloom coronas around every awakened flower node
    for (const node of this.carillonManager.nodes) {
      const nGrad = ctx.createRadialGradient(node.x, node.y, 4, node.x, node.y, 82 + pulse * 14);
      nGrad.addColorStop(0, `rgba(247, 233, 198, ${0.22 * eased})`);
      nGrad.addColorStop(1, 'rgba(235, 208, 139, 0)');
      ctx.fillStyle = nGrad;
      ctx.beginPath();
      ctx.arc(node.x, node.y, 92, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawGameOverEclipse(ctx, elapsed) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
    ctx.save();
    const eclipse = ctx.createRadialGradient(640, 360, 140, 640, 360, 760);
    eclipse.addColorStop(0, 'rgba(20, 10, 34, 0.14)');
    eclipse.addColorStop(0.55, `rgba(54, 18, 72, ${0.34 + pulse * 0.08})`);
    eclipse.addColorStop(1, 'rgba(7, 3, 16, 0.72)');
    ctx.fillStyle = eclipse;
    ctx.fillRect(0, 0, 1280, 720);
    ctx.restore();
  }
}
