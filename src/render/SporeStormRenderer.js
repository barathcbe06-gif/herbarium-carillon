import { clamp } from '../utils/math.js';

/**
 * Depth-separated Canvas renderer for the Spore Storm System.
 * Renders soft translucent contamination clouds BELOW rails/flowers so puzzle
 * clarity is never obstructed, and draws crisp telegraph/warning rings on top.
 */
export class SporeStormRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/SporeStormManager.js').SporeStormManager} deps.sporeManager
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   */
  constructor({ config, sporeManager, carillonManager }) {
    this.config = config;
    this.sporeManager = sporeManager;
    this.carillonManager = carillonManager;
    this.enabled = false;
    this._cloudSprite = this._buildCloudSprite();
  }

  /**
   * Pre-bake radial amethyst mist lobe sprite once so cloud rendering allocates zero gradients per frame.
   * @returns {HTMLCanvasElement | null}
   */
  _buildCloudSprite() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    const size = 128;
    const half = size * 0.5;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, 'rgba(184, 114, 255, 0.85)');
    grad.addColorStop(0.55, 'rgba(128, 66, 205, 0.48)');
    grad.addColorStop(1, 'rgba(92, 42, 160, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }

  /**
   * Return depth-separated cloud background layer (order 33) and warning overlay (order 46).
   * @returns {Array<Object>}
   */
  getLayers() {
    return [
      {
        id: 'spore-contamination-clouds',
        order: this.config.LAYERS.SPORE_CLOUDS ?? 33,
        enabled: this.enabled,
        update: (dt) => this.sporeManager.update(dt),
        render: (_ctx, _metrics, elapsed, engine) => this._renderClouds(elapsed, engine),
      },
      {
        id: 'spore-warning-overlay',
        order: this.config.LAYERS.SPORE_OVERLAY ?? 46,
        enabled: this.enabled,
        render: (_ctx, _metrics, elapsed, engine) => this._renderWarnings(elapsed, engine),
      },
    ];
  }

  /**
   * Render soft multi-lobe amethyst spore mists behind the rail circuits and flowers.
   */
  _renderClouds(elapsed, engine) {
    if (this.sporeManager.clouds.length === 0) return;

    engine.withLogicalSpace((ctx) => {
      for (const cloud of this.sporeManager.clouds) {
        if (cloud.phase === 'telegraph') continue;

        const baseAlpha = clamp(cloud.alpha * 0.42, 0, 0.44);
        if (baseAlpha <= 0.01) continue;

        ctx.save();
        // Three softly drifting layered haze lobes keep transparency airy & readable
        for (let lobe = 0; lobe < 3; lobe += 1) {
          const angle = elapsed * 0.42 * (lobe % 2 === 0 ? 1 : -1) + (Math.PI * 2 * lobe) / 3 + cloud.phaseOffset;
          const ox = Math.cos(angle) * cloud.radius * 0.22;
          const oy = Math.sin(angle) * cloud.radius * 0.16;
          const r = cloud.radius * (0.86 + lobe * 0.08);
          const cx = cloud.x + ox;
          const cy = cloud.y + oy;

          if (this._cloudSprite) {
            ctx.globalAlpha = baseAlpha;
            ctx.drawImage(this._cloudSprite, cx - r, cy - r, r * 2, r * 2);
          } else {
            const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, r);
            grad.addColorStop(0, `rgba(184, 114, 255, ${baseAlpha * 0.85})`);
            grad.addColorStop(0.55, `rgba(128, 66, 205, ${baseAlpha * 0.48})`);
            grad.addColorStop(1, 'rgba(92, 42, 160, 0)');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    });
  }

  /**
   * Render readable dashed storm perimeter warnings, telegraph countdown rings,
   * and clean status badges above contaminated Carillon flowers.
   */
  _renderWarnings(elapsed, engine) {
    const hasClouds = this.sporeManager.clouds.length > 0;
    const infectedNodes = this.carillonManager.nodes.filter((n) => n.isContaminated);
    if (!hasClouds && infectedNodes.length === 0) return;

    engine.withLogicalSpace((ctx) => {
      for (const cloud of this.sporeManager.clouds) {
        if (cloud.phase === 'telegraph') {
          this._drawTelegraphZone(ctx, cloud, elapsed);
        } else if (cloud.phase === 'active') {
          this._drawActivePerimeter(ctx, cloud, elapsed);
        }
      }

      for (const node of infectedNodes) {
        this._drawContaminatedNodeTag(ctx, node, elapsed);
      }
    });
  }

  _drawTelegraphZone(ctx, cloud, elapsed) {
    const remainSec = Math.max(0, cloud.telegraphSec - cloud.age).toFixed(1);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 7);

    ctx.save();
    ctx.strokeStyle = '#ffbe5c';
    ctx.globalAlpha = clamp(cloud.alpha * (0.65 + pulse * 0.35), 0.2, 0.92);
    ctx.lineWidth = 2.0;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -elapsed * 24;
    ctx.beginPath();
    ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Compact warning label positioned at top edge of ring (leaves middle completely clear)
    const labelY = clamp(cloud.y - cloud.radius - 14, 126, 560);
    ctx.fillStyle = 'rgba(22, 12, 34, 0.88)';
    ctx.strokeStyle = '#c88bff';
    ctx.lineWidth = 1.1;
    this._traceRoundedRect(ctx, cloud.x - 68, labelY - 10, 136, 20, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe5b8';
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`SPORE DRIFT ${remainSec}s`, cloud.x, labelY + 0.5);
    ctx.restore();
  }

  _drawActivePerimeter(ctx, cloud, elapsed) {
    ctx.save();
    ctx.strokeStyle = 'rgba(202, 138, 255, 0.5)';
    ctx.globalAlpha = clamp(cloud.alpha, 0.12, 0.85);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 10]);
    ctx.lineDashOffset = elapsed * 14;
    ctx.beginPath();
    ctx.arc(cloud.x, cloud.y, cloud.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  _drawContaminatedNodeTag(ctx, node, elapsed) {
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 8);
    const ty = node.y - node.radius * 1.48 - (node.moveLift || 0) * 6;

    ctx.save();
    ctx.fillStyle = 'rgba(28, 10, 38, 0.9)';
    ctx.strokeStyle = '#f07fb2';
    ctx.globalAlpha = 0.86 + pulse * 0.14;
    ctx.lineWidth = 1.2;
    this._traceRoundedRect(ctx, node.x - 54, ty - 10, 108, 20, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd0ea';
    ctx.font = '600 9.5px "JetBrains Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SPORE CLOGGED', node.x, ty + 0.5);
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

