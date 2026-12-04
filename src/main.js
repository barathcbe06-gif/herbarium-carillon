import { GAME_CONFIG } from './config/gameConfig.js';
import { EventBus } from './core/EventBus.js';
import { ViewportManager } from './core/ViewportManager.js';
import { PerformanceManager } from './core/PerformanceManager.js';
import { AssetManager } from './core/AssetManager.js';
import { CanvasEngine } from './core/CanvasEngine.js';
import { BackgroundRenderer } from './render/BackgroundRenderer.js';
import { ParticleSystem } from './render/ParticleSystem.js';
import { TransitionManager } from './render/TransitionManager.js';
import { requireElement, setText } from './utils/dom.js';

const TRANSITION_STYLES = ['iris-bloom', 'emerald-curtain', 'gold-veil'];

/**
 * Bootstrap the Herbarium Carillon Phase 2 Cinematic Canvas Engine.
 */
async function bootstrap() {
  const stageElement = requireElement('#stage-root');
  const canvasElement = requireElement('#herbarium-canvas');
  const previewBtn = document.querySelector('#btn-preview-transition');

  const eventBus = new EventBus();
  const viewportManager = new ViewportManager(stageElement, GAME_CONFIG, eventBus);
  const performanceManager = new PerformanceManager(GAME_CONFIG, eventBus);
  const assetManager = new AssetManager(GAME_CONFIG, eventBus);
  const canvasEngine = new CanvasEngine(
    canvasElement,
    viewportManager,
    GAME_CONFIG,
    eventBus,
    performanceManager
  );

  const backgroundRenderer = new BackgroundRenderer(GAME_CONFIG, assetManager, performanceManager);
  const particleSystem = new ParticleSystem(GAME_CONFIG, performanceManager);
  const transitionManager = new TransitionManager(GAME_CONFIG, eventBus);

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
  eventBus.on('performance:metrics', (snap) => {
    setText(
      '#telemetry-engine',
      `Engine: ${snap.fps} FPS · Tier: ${snap.tier.label} · Particles: ${particleSystem.activeCount}`
    );
  });

  viewportManager.init();
  canvasEngine.init();
  updateViewportTelemetry(viewportManager.metrics);

  const summary = await assetManager.loadManifest(GAME_CONFIG.ASSETS.manifest);

  for (const layer of backgroundRenderer.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  for (const layer of particleSystem.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  canvasEngine.registerLayer(transitionManager.getLayer());

  particleSystem.seedAmbient();
  canvasEngine.start();

  // Gentle opening iris-bloom reveal when the conservatory stage starts
  transitionManager.revealIn({ style: 'iris-bloom', duration: 0.7 });

  let styleIndex = 0;
  const triggerPreviewTransition = () => {
    if (transitionManager.isActive) return;
    const style = TRANSITION_STYLES[styleIndex % TRANSITION_STYLES.length];
    styleIndex += 1;
    const { logicalWidth: w, logicalHeight: h } = GAME_CONFIG.VIEWPORT;
    particleSystem.burst(w * 0.5, h * 0.5, 22, 'spark');
    transitionManager.play({ style });
  };

  if (previewBtn) {
    previewBtn.addEventListener('click', triggerPreviewTransition);
  }

  // Subtle ambient spark burst when tapping the conservatory backdrop directly
  stageElement.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    const pt = viewportManager.toLogical(event.clientX, event.clientY);
    particleSystem.burst(pt.x, pt.y, 12, 'spark');
  });

  if (summary.failed.length > 0) {
    setText('#foundation-status-text', `Cinematic Engine Ready (${summary.failed.length} asset warning)`);
  } else {
    setText('#foundation-status-text', 'Cinematic Canvas Engine Online · 60fps Loop Active');
  }

  if (GAME_CONFIG.DEBUG.exposeAppGlobal) {
    window.HERBARIUM_CARILLON = {
      config: GAME_CONFIG,
      eventBus,
      viewportManager,
      performanceManager,
      assetManager,
      canvasEngine,
      backgroundRenderer,
      particleSystem,
      transitionManager,
    };
  }
}

bootstrap().catch((error) => {
  console.error('[Herbarium Carillon] Engine bootstrap failed:', error);
  setText('#foundation-status-text', 'Engine initialization error — inspect console');
});
