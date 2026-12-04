import { GAME_CONFIG } from './config/gameConfig.js';
import { EventBus } from './core/EventBus.js';
import { ViewportManager } from './core/ViewportManager.js';
import { PerformanceManager } from './core/PerformanceManager.js';
import { SettingsStore } from './core/SettingsStore.js';
import { AssetManager } from './core/AssetManager.js';
import { CanvasEngine } from './core/CanvasEngine.js';
import { RailNetworkManager } from './core/RailNetworkManager.js';
import { ChargeResonanceSystem } from './core/ChargeResonanceSystem.js';
import { CollisionSystem } from './core/CollisionSystem.js';
import { AudioEngine } from './audio/AudioEngine.js';
import { HarmonicMusicManager } from './core/HarmonicMusicManager.js';
import { AcousticGateManager } from './core/AcousticGateManager.js';
import { SporeStormManager } from './core/SporeStormManager.js';
import { ScoreManager } from './core/ScoreManager.js';
import { GameStateManager } from './core/GameStateManager.js';
import { LevelDirector } from './core/LevelDirector.js';
import { CarillonNodeManager } from './core/CarillonNodeManager.js';
import { InteractionManager } from './core/InteractionManager.js';
import { InputManager } from './core/InputManager.js';
import { BackgroundRenderer } from './render/BackgroundRenderer.js';
import { ConservatoryRenderer } from './render/ConservatoryRenderer.js';
import { MenuArtworkRenderer } from './render/MenuArtworkRenderer.js';
import { RailNetworkRenderer } from './render/RailNetworkRenderer.js';
import { AcousticGateRenderer } from './render/AcousticGateRenderer.js';
import { ChargeResonanceRenderer } from './render/ChargeResonanceRenderer.js';
import { ResonanceVisualizerRenderer } from './render/ResonanceVisualizerRenderer.js';
import { CollisionRenderer } from './render/CollisionRenderer.js';
import { SporeStormRenderer } from './render/SporeStormRenderer.js';
import { TutorialOverlayRenderer } from './render/TutorialOverlayRenderer.js';
import { FlowerShowcaseLayer } from './render/FlowerShowcaseLayer.js';
import { ParticleSystem } from './render/ParticleSystem.js';
import { TransitionManager } from './render/TransitionManager.js';
import { MenuController } from './ui/MenuController.js';
import { requireElement, setText } from './utils/dom.js';

/**
 * Bootstrap Herbarium Carillon Phase 15: Level 1 - The Forgotten Greenhouse.
 */
async function bootstrap() {
  const stageElement = requireElement('#stage-root');
  const canvasElement = requireElement('#herbarium-canvas');

  const eventBus = new EventBus();
  const viewportManager = new ViewportManager(stageElement, GAME_CONFIG, eventBus);
  const performanceManager = new PerformanceManager(GAME_CONFIG, eventBus);
  const settingsStore = new SettingsStore(GAME_CONFIG, eventBus);
  const assetManager = new AssetManager(GAME_CONFIG, eventBus);
  const canvasEngine = new CanvasEngine(
    canvasElement,
    viewportManager,
    GAME_CONFIG,
    eventBus,
    performanceManager
  );

  const backgroundRenderer = new BackgroundRenderer(GAME_CONFIG, assetManager, performanceManager);
  const conservatoryRenderer = new ConservatoryRenderer(GAME_CONFIG, assetManager, performanceManager);
  const menuArtwork = new MenuArtworkRenderer(GAME_CONFIG, performanceManager);
  const particleSystem = new ParticleSystem(GAME_CONFIG, performanceManager);

  const audioEngine = new AudioEngine({ config: GAME_CONFIG, eventBus });
  const railManager = new RailNetworkManager({ config: GAME_CONFIG, eventBus });
  const collisionSystem = new CollisionSystem({
    config: GAME_CONFIG,
    eventBus,
    railManager,
  });
  const chargeSystem = new ChargeResonanceSystem({
    config: GAME_CONFIG,
    eventBus,
    railManager,
    collisionSystem,
  });
  const gateManager = new AcousticGateManager({
    config: GAME_CONFIG,
    eventBus,
    audioEngine,
    particleSystem,
    chargeSystem,
  });
  const carillonManager = new CarillonNodeManager({
    config: GAME_CONFIG,
    eventBus,
    particleSystem,
    railManager,
    chargeSystem,
    collisionSystem,
  });
  const sporeManager = new SporeStormManager({
    config: GAME_CONFIG,
    eventBus,
    carillonManager,
    particleSystem,
    audioEngine,
  });
  const musicManager = new HarmonicMusicManager({
    config: GAME_CONFIG,
    eventBus,
    audioEngine,
    particleSystem,
    sporeManager,
  });
  const scoreManager = new ScoreManager({
    config: GAME_CONFIG,
    eventBus,
  });
  const gameStateManager = new GameStateManager({
    eventBus,
  });
  const levelDirector = new LevelDirector({
    config: GAME_CONFIG,
    eventBus,
    carillonManager,
    chargeSystem,
    musicManager,
    gateManager,
    sporeManager,
    particleSystem,
    scoreManager,
    audioEngine,
  });
  const railRenderer = new RailNetworkRenderer({
    config: GAME_CONFIG,
    railManager,
    carillonManager,
  });
  const gateRenderer = new AcousticGateRenderer({
    config: GAME_CONFIG,
    gateManager,
  });
  const chargeRenderer = new ChargeResonanceRenderer({
    config: GAME_CONFIG,
    chargeSystem,
    carillonManager,
  });
  const visualizerRenderer = new ResonanceVisualizerRenderer({
    config: GAME_CONFIG,
    musicManager,
  });
  const collisionRenderer = new CollisionRenderer({
    config: GAME_CONFIG,
    collisionSystem,
    railManager,
  });
  const sporeRenderer = new SporeStormRenderer({
    config: GAME_CONFIG,
    sporeManager,
    carillonManager,
  });
  const tutorialRenderer = new TutorialOverlayRenderer({
    config: GAME_CONFIG,
    levelDirector,
    carillonManager,
    gateManager,
  });
  const flowerShowcase = new FlowerShowcaseLayer({
    config: GAME_CONFIG,
    carillonManager,
    particleSystem,
  });
  const interactionManager = new InteractionManager({
    config: GAME_CONFIG,
    eventBus,
    particleSystem,
    carillonManager,
    musicManager,
  });
  const inputManager = new InputManager({
    config: GAME_CONFIG,
    eventBus,
    viewportManager,
    stageElement,
  });
  const transitionManager = new TransitionManager(GAME_CONFIG, eventBus);

  const menuController = new MenuController({
    config: GAME_CONFIG,
    eventBus,
    settingsStore,
    performanceManager,
    viewportManager,
    transitionManager,
    particleSystem,
    menuArtwork,
    backgroundRenderer,
    conservatoryRenderer,
    flowerShowcase,
    canvasEngine,
    interactionManager,
    inputManager,
    carillonManager,
    railManager,
    chargeSystem,
    collisionSystem,
    audioEngine,
    musicManager,
    gateManager,
    sporeManager,
    scoreManager,
    gameStateManager,
    levelDirector,
  });

  eventBus.on('performance:metrics', (snap) => {
    setText('#telemetry-engine', `${snap.fps} FPS · ${snap.tier.label}`);
  });

  viewportManager.init();
  canvasEngine.init();
  settingsStore.load();

  await assetManager.loadManifest(GAME_CONFIG.ASSETS.manifest);

  for (const layer of backgroundRenderer.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  for (const layer of conservatoryRenderer.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  canvasEngine.registerLayer(menuArtwork.getLayer());
  for (const layer of sporeRenderer.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  canvasEngine.registerLayer(railRenderer.getLayer());
  canvasEngine.registerLayer(gateRenderer.getLayer());
  canvasEngine.registerLayer(chargeRenderer.getLayer());
  canvasEngine.registerLayer(visualizerRenderer.getLayer());
  canvasEngine.registerLayer(flowerShowcase.getLayer());
  canvasEngine.registerLayer(collisionRenderer.getLayer());
  canvasEngine.registerLayer(tutorialRenderer.getLayer());
  for (const layer of particleSystem.getLayers()) {
    canvasEngine.registerLayer(layer);
  }
  canvasEngine.registerLayer(interactionManager.getLayer());
  canvasEngine.registerLayer(transitionManager.getLayer());

  inputManager.init();
  menuController.init();
  particleSystem.seedAmbient();
  canvasEngine.start();

  // Gentle opening iris reveal into the luxury conservatory menu
  transitionManager.revealIn({ style: 'iris-bloom', duration: 0.75 });

  if (GAME_CONFIG.DEBUG.exposeAppGlobal) {
    window.HERBARIUM_CARILLON = {
      config: GAME_CONFIG,
      eventBus,
      viewportManager,
      performanceManager,
      settingsStore,
      assetManager,
      canvasEngine,
      backgroundRenderer,
      conservatoryRenderer,
      menuArtwork,
      railManager,
      chargeSystem,
      collisionSystem,
      audioEngine,
      musicManager,
      gateManager,
      sporeManager,
      scoreManager,
      gameStateManager,
      levelDirector,
      chargeRenderer,
      gateRenderer,
      sporeRenderer,
      tutorialRenderer,
      visualizerRenderer,
      collisionRenderer,
      railRenderer,
      carillonManager,
      flowerShowcase,
      interactionManager,
      inputManager,
      particleSystem,
      transitionManager,
      menuController,
    };
  }
}

bootstrap().catch((error) => {
  console.error('[Herbarium Carillon] Application bootstrap failed:', error);
});
