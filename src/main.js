import { GAME_CONFIG } from './config/gameConfig.js';
import { EventBus } from './core/EventBus.js';
import { ViewportManager } from './core/ViewportManager.js';
import { AssetManager } from './core/AssetManager.js';
import { CanvasEngine } from './core/CanvasEngine.js';
import { requireElement, setText } from './utils/dom.js';

/**
 * Render the Phase 1 architectural conservatory backdrop onto the HTML5 Canvas.
 * Establishes emerald atmospheric depth, glass pane framing, and antique gold
 * corner filigree without introducing gameplay mechanics yet.
 */
function createFoundationBackdropLayer(config, assetManager) {
  return {
    id: 'foundation-conservatory-backdrop',
    order: 0,
    render(ctx, metrics, elapsed, engine) {
      const { emerald, gold, lumina } = config.PALETTE;

      // Full-bleed atmospheric emerald conservatory gradient across entire viewport
      const cx = metrics.cssWidth * 0.5;
      const cy = metrics.cssHeight * 0.44;
      const outerRadius = Math.hypot(metrics.cssWidth, metrics.cssHeight) * 0.65;

      const bgGrad = ctx.createRadialGradient(cx, cy, 24, cx, cy, outerRadius);
      bgGrad.addColorStop(0, emerald.rich);
      bgGrad.addColorStop(0.42, emerald.mid);
      bgGrad.addColorStop(0.76, emerald.deep);
      bgGrad.addColorStop(1, emerald.abyss);

      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

      // Gentle ambient golden-cyan breathing caustic glow
      const breath = 0.5 + 0.5 * Math.sin(elapsed * 0.85);
      const auraGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, outerRadius * 0.48);
      auraGrad.addColorStop(0, `rgba(110, 242, 214, ${0.06 + breath * 0.04})`);
      auraGrad.addColorStop(0.5, `rgba(201, 164, 92, ${0.04 + breath * 0.03})`);
      auraGrad.addColorStop(1, 'rgba(7, 29, 21, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, metrics.cssWidth, metrics.cssHeight);

      // Cached procedural vignette overlay
      const vignette = assetManager.get('conservatory-vignette');
      if (vignette) {
        ctx.save();
        ctx.globalAlpha = 0.68;
        ctx.drawImage(vignette, 0, 0, metrics.cssWidth, metrics.cssHeight);
        ctx.restore();
      }

      // Logical 1280x720 architectural glass conservatory framing & filigree
      engine.withLogicalSpace((lCtx, lMetrics) => {
        const { logicalWidth: w, logicalHeight: h } = lMetrics;
        const pad = config.VIEWPORT.safePadding;

        // Subtle arched glasshouse ribs
        lCtx.save();
        lCtx.strokeStyle = 'rgba(201, 164, 92, 0.14)';
        lCtx.lineWidth = 1.25;
        lCtx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

        // Soft top conservatory skylight arc
        lCtx.beginPath();
        lCtx.ellipse(w * 0.5, h * 0.5, w * 0.44, h * 0.41, 0, Math.PI * 1.08, Math.PI * 1.92);
        lCtx.strokeStyle = `rgba(235, 208, 139, ${0.12 + breath * 0.06})`;
        lCtx.lineWidth = 1.4;
        lCtx.stroke();

        // Corner filigree sprites rendered symmetrically across the four corners
        const filigree = assetManager.get('filigree-corner');
        if (filigree) {
          const fSize = 72;
          const inset = pad - 4;
          const corners = [
            { x: inset, y: inset, sx: 1, sy: 1 },
            { x: w - inset, y: inset, sx: -1, sy: 1 },
            { x: inset, y: h - inset, sx: 1, sy: -1 },
            { x: w - inset, y: h - inset, sx: -1, sy: -1 },
          ];

          for (const corner of corners) {
            lCtx.save();
            lCtx.translate(corner.x, corner.y);
            lCtx.scale(corner.sx, corner.sy);
            lCtx.drawImage(filigree, 0, 0, fSize, fSize);
            lCtx.restore();
          }
        }

        // Subtle harmonic center meridian hairline
        const lineGrad = lCtx.createLinearGradient(w * 0.15, 0, w * 0.85, 0);
        lineGrad.addColorStop(0, 'rgba(201, 164, 92, 0)');
        lineGrad.addColorStop(0.5, 'rgba(110, 242, 214, 0.18)');
        lineGrad.addColorStop(1, 'rgba(201, 164, 92, 0)');
        lCtx.strokeStyle = lineGrad;
        lCtx.lineWidth = 1;
        lCtx.beginPath();
        lCtx.moveTo(w * 0.15, h * 0.5);
        lCtx.lineTo(w * 0.85, h * 0.5);
        lCtx.stroke();

        // Subtle gold dust motes anchored softly in logical frame
        lCtx.fillStyle = lumina.cyan;
        lCtx.globalAlpha = 0.25 + breath * 0.15;
        lCtx.beginPath();
        lCtx.arc(w * 0.5, h * 0.14, 2.2, 0, Math.PI * 2);
        lCtx.fill();

        lCtx.fillStyle = gold.bright;
        lCtx.globalAlpha = 0.28;
        lCtx.beginPath();
        lCtx.arc(w * 0.5, h * 0.86, 2.0, 0, Math.PI * 2);
        lCtx.fill();
        lCtx.restore();
      });
    },
  };
}

/**
 * Bootstrap the Herbarium Carillon application foundation.
 */
async function bootstrap() {
  const stageElement = requireElement('#stage-root');
  const canvasElement = requireElement('#herbarium-canvas');

  const eventBus = new EventBus();
  const viewportManager = new ViewportManager(stageElement, GAME_CONFIG, eventBus);
  const assetManager = new AssetManager(GAME_CONFIG, eventBus);
  const canvasEngine = new CanvasEngine(canvasElement, viewportManager, GAME_CONFIG, eventBus);

  const updateViewportTelemetry = (metrics) => {
    setText(
      '#telemetry-viewport',
      `Viewport: ${metrics.cssWidth}×${metrics.cssHeight} @${metrics.dpr}x (${metrics.orientation})`
    );
  };

  eventBus.on('viewport:resize', updateViewportTelemetry);
  eventBus.on('assets:progress', ({ loaded, total }) => {
    setText('#telemetry-assets', `Assets: ${loaded} / ${total}`);
  });

  viewportManager.init();
  canvasEngine.init();
  updateViewportTelemetry(viewportManager.metrics);

  const summary = await assetManager.loadManifest(GAME_CONFIG.ASSETS.manifest);

  canvasEngine.registerLayer(createFoundationBackdropLayer(GAME_CONFIG, assetManager));
  canvasEngine.start();

  if (summary.failed.length > 0) {
    setText('#foundation-status-text', `Foundation Loaded (${summary.failed.length} asset warning)`);
  } else {
    setText('#foundation-status-text', 'Foundation Ready · Canvas & Asset Pipeline Online');
  }

  if (GAME_CONFIG.DEBUG.exposeAppGlobal) {
    window.HERBARIUM_CARILLON = {
      config: GAME_CONFIG,
      eventBus,
      viewportManager,
      assetManager,
      canvasEngine,
    };
  }
}

bootstrap().catch((error) => {
  console.error('[Herbarium Carillon] Foundation bootstrap failed:', error);
  setText('#foundation-status-text', 'Engine initialization error — inspect console');
});

