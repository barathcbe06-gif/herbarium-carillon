/**
 * Renders animated harmonic resonance bridges between aligned blooms,
 * identical-charge crimson warning arcs & clash beacons, and charge spotlight rings.
 */
export class ChargeResonanceRenderer {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/ChargeResonanceSystem.js').ChargeResonanceSystem} deps.chargeSystem
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} deps.carillonManager
   */
  constructor({ config, chargeSystem, carillonManager }) {
    this.config = config;
    this.chargeSystem = chargeSystem;
    this.carillonManager = carillonManager;
    this.enabled = false;
  }

  /**
   * Return CanvasEngine layer configuration.
   * @returns {Object}
   */
  getLayer() {
    return {
      id: 'charge-resonance-effects',
      order: this.config.LAYERS.RESONANCE_FX,
      enabled: this.enabled,
      update: (dt) => this.chargeSystem.update(dt),
      render: (_ctx, _metrics, elapsed, engine) => this.render(elapsed, engine),
    };
  }

  /**
   * Render resonance waves, identical-charge warnings, and spotlight rings in logical space.
   * @param {number} elapsed
   * @param {import('../core/CanvasEngine.js').CanvasEngine} engine
   */
  render(elapsed, engine) {
    engine.withLogicalSpace((ctx) => {
      // 1. Charge Spotlight Ring when inspecting a charge polarity in the legend
      const highlightKey = this.chargeSystem.highlightedChargeKey;
      if (highlightKey) {
        this._drawChargeSpotlight(ctx, highlightKey, elapsed);
      }

      // 2. Shimmering harmonic standing-wave bridges between aligned sibling nodes
      for (const pair of this.chargeSystem.resonancePairs) {
        this._drawResonanceBridge(ctx, pair, elapsed);
      }

      // 3. Live or timed identical-charge warning arcs & node clash beacons
      const warnings = [...this.chargeSystem.activeWarnings];
      if (this.chargeSystem.flashWarning) {
        warnings.push(this.chargeSystem.flashWarning);
      }

      for (const warning of warnings) {
        this._drawConflictWarning(ctx, warning, elapsed);
      }
    });
  }

  /**
   * Draw an oscillating golden-jade harmonic standing wave connecting two harmonized blooms.
   */
  _drawResonanceBridge(ctx, { fromNode, toNode }, elapsed) {
    const dx = toNode.x - fromNode.x;
    const dy = toNode.y - fromNode.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return;

    const nx = -dy / dist;
    const ny = dx / dist;
    const amp = this.config.RESONANCE?.bridgeAmplitude ?? 7;
    const freq = this.config.RESONANCE?.bridgeWaveFreq ?? 4.5;
    const steps = 20;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const sign of [-1, 1]) {
      ctx.strokeStyle = sign > 0 ? 'rgba(92, 232, 181, 0.55)' : 'rgba(235, 208, 139, 0.45)';
      ctx.lineWidth = sign > 0 ? 1.9 : 1.4;
      ctx.beginPath();

      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const env = Math.sin(t * Math.PI);
        const wave = Math.sin(t * Math.PI * freq - elapsed * 5.2 * sign) * amp * env;
        const px = fromNode.x + dx * t + nx * wave;
        const py = fromNode.y + dy * t + ny * wave;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Glowing harmonic midpoint node
    const mx = (fromNode.x + toNode.x) * 0.5;
    const my = (fromNode.y + toNode.y) * 0.5;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.4);
    ctx.fillStyle = '#f7e9c6';
    ctx.globalAlpha = 0.55 + pulse * 0.35;
    ctx.beginPath();
    ctx.arc(mx, my, 3.5 + pulse * 1.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Draw unmistakable crimson dissonance lightning & conflict rings between identical charges.
   */
  _drawConflictWarning(ctx, warning, elapsed) {
    const { sourceNode, targetNodes, chargeKey } = warning;
    if (!sourceNode || !targetNodes || targetNodes.length === 0) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 12);
    const invalidColor = this.config.INTERACTION.invalidColor;
    const chargeMeta = this.config.FLOWERS.charges[chargeKey];
    const symbol = chargeMeta ? chargeMeta.symbol : '!';

    ctx.save();

    for (const target of targetNodes) {
      // Animated jagged warning arc between clashing nodes
      const midX = (sourceNode.x + target.x) * 0.5;
      const midY = (sourceNode.y + target.y) * 0.5 - 32;

      ctx.strokeStyle = invalidColor;
      ctx.globalAlpha = 0.72 + pulse * 0.28;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([9, 6]);
      ctx.lineDashOffset = -elapsed * 42;
      ctx.beginPath();
      ctx.moveTo(sourceNode.x, sourceNode.y);
      ctx.quadraticCurveTo(midX, midY, target.x, target.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warning beacon ring around conflicting sibling
      ctx.strokeStyle = invalidColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.radius * (1.42 + pulse * 0.12), 0, Math.PI * 2);
      ctx.stroke();

      // Clear label above the midpoint
      ctx.fillStyle = 'rgba(26, 6, 10, 0.88)';
      ctx.strokeStyle = invalidColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(midX, midY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd6db';
      ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`!${symbol}`, midX, midY + 0.5);
    }

    ctx.restore();
  }

  /**
   * Spotlight all nodes sharing a selected charge polarity from the HUD key.
   */
  _drawChargeSpotlight(ctx, chargeKey, elapsed) {
    const chargeMeta = this.config.FLOWERS.charges[chargeKey];
    if (!chargeMeta) return;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4);

    ctx.save();
    for (const node of this.carillonManager.nodes) {
      if (node.chargeKey !== chargeKey) continue;
      ctx.strokeStyle = chargeMeta.color;
      ctx.globalAlpha = 0.55 + pulse * 0.35;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(node.x, node.y, node.radius * (1.58 + pulse * 0.08), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}
