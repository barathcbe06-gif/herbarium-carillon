import { clamp } from '../utils/math.js';

/**
 * Renders intelligent collision barrier shields along threatened rail corridors,
 * animated magnetic repulsion arcs at the contact point, and bright conflict
 * highlights around both incoming and affected sibling Carillon nodes.
 */
export class CollisionRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/CollisionSystem.js').CollisionSystem} deps.collisionSystem
   * @param {import('../core/RailNetworkManager.js').RailNetworkManager} deps.railManager
   */
  constructor({ config, collisionSystem, railManager }) {
    this.config = config;
    this.collisionSystem = collisionSystem;
    this.railManager = railManager;
    this.enabled = false;
  }

  /**
   * Return CanvasEngine overlay layer above WORLD_MAIN flowers.
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'intelligent-collision-effects',
      order: this.config.LAYERS.COLLISION_FX ?? 45,
      enabled: this.enabled,
      update: (dt) => this.collisionSystem.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Draw active and timed collision barrier shields, affected node halos, and callouts.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    const records = [
      ...this.collisionSystem.activeCollisions,
      ...this.collisionSystem.flashCollisions,
    ];
    if (records.length === 0) return;

    const highlightedNodes = new Map();

    engine.withLogicalSpace((ctx) => {
      for (const rec of records) {
        if (rec.rail) {
          this._drawRailBarrier(ctx, rec, elapsed);
        }
        this._drawRepulsionShield(ctx, rec, elapsed);

        if (rec.sourceNode) {
          highlightedNodes.set(rec.sourceNode.id, { node: rec.sourceNode, role: 'source', chargeKey: rec.chargeKey });
        }
        for (const sib of rec.affectedNodes || []) {
          highlightedNodes.set(sib.id, { node: sib, role: 'sibling', chargeKey: sib.chargeKey });
        }
      }

      for (const entry of highlightedNodes.values()) {
        this._drawAffectedNodeHighlight(ctx, entry.node, entry.role, entry.chargeKey, elapsed);
      }

      if (records[0]?.message) {
        this._drawCollisionCallout(ctx, records[0], elapsed);
      }
    });
  }

  /**
   * Highlight the blocked segment along the rail spline where identical charges collide.
   */
  _drawRailBarrier(ctx, rec, elapsed) {
    const span = this.config.COLLISION?.barrierArcSpan ?? 0.2;
    const t0 = clamp((rec.barrierT ?? 0.5) - span, 0, 1);
    const t1 = clamp((rec.barrierT ?? 0.5) + span, 0, 1);
    const steps = 14;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 10);
    const invalidColor = this.config.INTERACTION.invalidColor;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const offsetSign of [-1, 1]) {
      ctx.strokeStyle = offsetSign > 0 ? invalidColor : '#ffbe5c';
      ctx.globalAlpha = 0.45 + pulse * 0.35;
      ctx.lineWidth = offsetSign > 0 ? 3.2 : 1.8;
      ctx.beginPath();

      for (let i = 0; i <= steps; i += 1) {
        const u = t0 + ((t1 - t0) * i) / steps;
        const pt = this.railManager.sampleRailPoint(rec.rail, u);
        const ripple = Math.sin(u * 26 - elapsed * 14 * offsetSign) * 3.5;
        const px = pt.x + (rec.normalX || 0) * (10 * offsetSign + ripple);
        const py = pt.y + (rec.normalY || -1) * (10 * offsetSign + ripple);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Render magnetic crystalline repulsion arc facing the blocked incoming node.
   */
  _drawRepulsionShield(ctx, rec, elapsed) {
    const cx = rec.contactX;
    const cy = rec.contactY;
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;

    const nx = rec.normalX ?? 0;
    const ny = rec.normalY ?? -1;
    const baseAngle = Math.atan2(ny, nx);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
    const invalidColor = this.config.INTERACTION.invalidColor;

    ctx.save();
    ctx.translate(cx, cy);

    // Contact glow burst
    const rad = 28 + pulse * 8;
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, rad);
    grad.addColorStop(0, 'rgba(232, 107, 122, 0.72)');
    grad.addColorStop(0.55, 'rgba(255, 190, 92, 0.32)');
    grad.addColorStop(1, 'rgba(232, 107, 122, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.fill();

    // Twin magnetic barrier arcs facing away from rail
    ctx.strokeStyle = '#ffd6db';
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.75 + pulse * 0.22;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + pulse * 3, baseAngle - 0.85, baseAngle + 0.85);
    ctx.stroke();

    ctx.strokeStyle = invalidColor;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 32 + pulse * 4, baseAngle - 0.65, baseAngle + 0.65);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draw unmistakable crimson-amber hazard reticles on BOTH incoming and conflicting sibling nodes.
   */
  _drawAffectedNodeHighlight(ctx, node, role, chargeKey, elapsed) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 11);
    const invalidColor = this.config.INTERACTION.invalidColor;
    const chargeMeta = this.config.FLOWERS.charges[chargeKey];
    const radius = node.radius * (role === 'source' ? 1.48 : 1.56) + pulse * 4;

    ctx.save();
    ctx.translate(node.x + (node.shakeOffsetX || 0), node.y - (node.moveLift || 0) * 6);

    // Outer dashed spinning hazard reticle
    ctx.save();
    ctx.rotate(elapsed * (role === 'source' ? 1.8 : -1.5));
    ctx.strokeStyle = invalidColor;
    ctx.globalAlpha = 0.78 + pulse * 0.22;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 warning cardinal ticks
    ctx.fillStyle = '#ffbe5c';
    for (let i = 0; i < 4; i += 1) {
      const a = (Math.PI * 2 * i) / 4;
      const tx = Math.cos(a) * (radius + 6);
      const ty = Math.sin(a) * (radius + 6);
      ctx.beginPath();
      ctx.arc(tx, ty, 2.8 + pulse * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Small crisp conflict pill tag above node
    const badgeY = -radius - 10;
    const tagText = role === 'source' ? `BLOCKED ${chargeMeta?.symbol || '!'}` : `CONFLICT ${chargeMeta?.symbol || '!'}`;
    ctx.fillStyle = 'rgba(28, 7, 13, 0.9)';
    ctx.strokeStyle = invalidColor;
    ctx.lineWidth = 1.2;
    this._traceRoundedRect(ctx, -40, badgeY - 10, 80, 20, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd6db';
    ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, 0, badgeY + 0.5);

    ctx.restore();
  }

  /**
   * Render a crisp contextual banner above the collision contact zone.
   */
  _drawCollisionCallout(ctx, rec, elapsed) {
    const cx = clamp(rec.contactX ?? 640, 220, 1060);
    const cy = clamp((rec.contactY ?? 300) - 52, 132, 620);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 9);
    const text = rec.message;

    ctx.save();
    ctx.font = '600 11.5px "JetBrains Mono", Consolas, monospace';
    const textWidth = typeof ctx.measureText === 'function' ? ctx.measureText(text).width : text.length * 6.8;
    const boxW = clamp(textWidth + 28, 220, 560);
    const boxH = 28;

    ctx.fillStyle = 'rgba(22, 6, 11, 0.9)';
    ctx.strokeStyle = this.config.INTERACTION.invalidColor;
    ctx.globalAlpha = 0.88 + pulse * 0.12;
    ctx.lineWidth = 1.4;
    this._traceRoundedRect(ctx, cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd6db';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⚠ ${text}`, cx, cy + 0.5);
    ctx.restore();
  }

  _traceRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
