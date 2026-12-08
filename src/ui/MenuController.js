import { requireElement } from '../utils/dom.js';

/**
 * Orchestrates the Luxury Main Menu, Conservatory Chamber preview, Pause overlay,
 * Level Selection, Controls/Field Guide, Settings, and InputManager routing.
 */
export class MenuController {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/EventBus.js').EventBus} deps.eventBus
   * @param {import('../core/SettingsStore.js').SettingsStore} deps.settingsStore
   * @param {import('../core/PerformanceManager.js').PerformanceManager} deps.performanceManager
   * @param {import('../core/ViewportManager.js').ViewportManager} deps.viewportManager
   * @param {import('../render/TransitionManager.js').TransitionManager} deps.transitionManager
   * @param {import('../render/ParticleSystem.js').ParticleSystem} deps.particleSystem
   * @param {import('../render/MenuArtworkRenderer.js').MenuArtworkRenderer} deps.menuArtwork
   * @param {import('../render/BackgroundRenderer.js').BackgroundRenderer} [deps.backgroundRenderer]
   * @param {import('../render/ConservatoryRenderer.js').ConservatoryRenderer} [deps.conservatoryRenderer]
   * @param {import('../render/FlowerShowcaseLayer.js').FlowerShowcaseLayer} [deps.flowerShowcase]
   * @param {import('../core/CanvasEngine.js').CanvasEngine} [deps.canvasEngine]
   * @param {import('../core/InteractionManager.js').InteractionManager} [deps.interactionManager]
   * @param {import('../core/InputManager.js').InputManager} [deps.inputManager]
   * @param {import('../core/CarillonNodeManager.js').CarillonNodeManager} [deps.carillonManager]
   * @param {import('../core/RailNetworkManager.js').RailNetworkManager} [deps.railManager]
   * @param {import('../core/ChargeResonanceSystem.js').ChargeResonanceSystem} [deps.chargeSystem]
   * @param {import('../core/CollisionSystem.js').CollisionSystem} [deps.collisionSystem]
   * @param {import('../audio/AudioEngine.js').AudioEngine} [deps.audioEngine]
   * @param {import('../core/HarmonicMusicManager.js').HarmonicMusicManager} [deps.musicManager]
   * @param {import('../core/AcousticGateManager.js').AcousticGateManager} [deps.gateManager]
   * @param {import('../core/SporeStormManager.js').SporeStormManager} [deps.sporeManager]
   * @param {import('../core/LevelDirector.js').LevelDirector} [deps.levelDirector]
   */
  constructor({
    config,
    eventBus,
    settingsStore,
    performanceManager,
    viewportManager,
    transitionManager,
    particleSystem,
    menuArtwork,
    backgroundRenderer = null,
    conservatoryRenderer = null,
    flowerShowcase = null,
    canvasEngine = null,
    interactionManager = null,
    inputManager = null,
    carillonManager = null,
    railManager = null,
    chargeSystem = null,
    collisionSystem = null,
    audioEngine = null,
    musicManager = null,
    gateManager = null,
    sporeManager = null,
    scoreManager = null,
    gameStateManager = null,
    levelDirector = null,
  }) {
    this.config = config;
    this.eventBus = eventBus;
    this.settingsStore = settingsStore;
    this.performanceManager = performanceManager;
    this.viewportManager = viewportManager;
    this.transitionManager = transitionManager;
    this.particleSystem = particleSystem;
    this.menuArtwork = menuArtwork;
    this.backgroundRenderer = backgroundRenderer;
    this.conservatoryRenderer = conservatoryRenderer;
    this.flowerShowcase = flowerShowcase;
    this.canvasEngine = canvasEngine;
    this.interactionManager = interactionManager;
    this.inputManager = inputManager;
    this.carillonManager = carillonManager;
    this.railManager = railManager;
    this.chargeSystem = chargeSystem;
    this.collisionSystem = collisionSystem;
    this.audioEngine = audioEngine;
    this.musicManager = musicManager;
    this.gateManager = gateManager;
    this.sporeManager = sporeManager;
    this.scoreManager = scoreManager;
    this.gameStateManager = gameStateManager;
    this.levelDirector = levelDirector;

    this.currentView = 'menu'; // 'menu' | 'chamber'
    this.isPaused = false;
    this.hudExpanded = false;
    this.focusMode = false;
    this.activeModalId = null;
    this.selectedLevelId = config.LEVELS[0].id;

    this._lastFocusBeforeModal = null;
    this._savedTimer = null;
    this._inputFlashTimer = null;
    this._scoreDeltaTimer = null;
    this._cleanups = [];
  }

  /**
   * Bind DOM controls, populate level & control guides, and wire InputManager.
   */
  init() {
    this.stageEl = requireElement('#stage-root');
    this.menuScreen = requireElement('#main-menu-screen');
    this.chamberScreen = requireElement('#chamber-screen');
    this.pauseOverlay = document.querySelector('#pause-overlay');

    this.activeWingLabel = requireElement('#active-wing-label');
    this.chamberEyebrow = requireElement('#chamber-wing-eyebrow');
    this.chamberTitle = requireElement('#chamber-wing-title');
    this.chamberDesc = requireElement('#chamber-wing-desc');
    this.pauseWingLabel = document.querySelector('#pause-wing-label');
    this.specimenStatus = document.querySelector('#chamber-specimen-status');
    this.inputFeedbackPill = document.querySelector('#input-feedback-pill');
    this.resonanceStatusBadge = document.querySelector('#resonance-status-badge');
    this.chargeWarningBadge = document.querySelector('#charge-warning-badge');
    this.chargeLegendGroup = document.querySelector('#charge-legend-group');
    this.chordStepLabel = document.querySelector('#chord-step-label');
    this.chordNotesTrack = document.querySelector('#chord-notes-track');
    this.gateStatusBadge = document.querySelector('#gate-status-badge');
    this.sporeStatusBadge = document.querySelector('#spore-status-badge');
    this.stormTimerBadge = document.querySelector('#storm-timer-badge');
    this.hudScoreValue = document.querySelector('#hud-score-value');
    this.hudScoreDelta = document.querySelector('#hud-score-delta');
    this.hudComboBadge = document.querySelector('#hud-combo-badge');
    this.hudComboMult = document.querySelector('#hud-combo-mult');
    this.hudComboText = document.querySelector('#hud-combo-text');
    this.hudComboBar = document.querySelector('#hud-combo-bar');
    this.hudTimerPill = document.querySelector('#hud-timer-pill');
    this.hudTimerLabel = document.querySelector('#hud-timer-label');
    this.hudTimerValue = document.querySelector('#hud-timer-value');
    this.hudContaminationCard = document.querySelector('#hud-contamination-card');
    this.hudSporePct = document.querySelector('#hud-spore-pct');
    this.hudSporeMeterFill = document.querySelector('#hud-spore-meter-fill');
    this.hudChordProgressFill = document.querySelector('#hud-chord-progress-fill');
    this.soundPopover = document.querySelector('#hud-sound-popover');
    this.soundPopoverBtn = document.querySelector('#btn-hud-sound-settings');
    this.chamberMuteBtn = document.querySelector('#btn-mute-chamber');
    this.menuSoundBtn = document.querySelector('#btn-menu-sound');
    this.menuMusicBtn = document.querySelector('#btn-menu-music');
    this.pauseMuteBtn = document.querySelector('#btn-pause-mute');
    this.pauseMusicBtn = document.querySelector('#btn-pause-music-toggle');
    this.hudMusicToggleBtn = document.querySelector('#btn-hud-music-toggle');
    this.hudSfxToggleBtn = document.querySelector('#btn-hud-sfx-toggle');
    this._lastAlignedRailCount = 0;
    this.tutorialGuideBar = document.querySelector('#tutorial-guide-bar');
    this.tutorialStepBadge = document.querySelector('#tutorial-step-badge');
    this.tutorialStepText = document.querySelector('#tutorial-step-text');
    this.showInstructionsBtn = document.querySelector('#btn-show-instructions');
    this.hudSecondaryDrawer = document.querySelector('#hud-secondary-drawer');
    this.hudToggleBtn = document.querySelector('#btn-toggle-hud');
    this.focusModeBtn = document.querySelector('#btn-focus-mode');
    this.rotateOverlay = document.querySelector('#rotate-device-overlay');
    this.menuFullscreenBtn = document.querySelector('#btn-menu-fullscreen');
    this.chamberFullscreenBtn = document.querySelector('#btn-chamber-fullscreen');
    this.introOverlay = document.querySelector('#level-intro-overlay');
    this.completeOverlay = document.querySelector('#level-complete-overlay');
    this.victoryOverlay = document.querySelector('#victory-screen-overlay');
    this.overrunOverlay = document.querySelector('#level-overrun-overlay');
    this.levelCardsContainer = requireElement('#level-cards-container');

    this._renderLevelCards();
    this._refreshLevelCardsProgress?.();
    this._renderControlLegend();
    this._syncLevelUI();
    this._setHudExpanded(false);
    this._setFocusMode(false);
    this._bindButtons();
    this._bindModals();
    this._bindSettingsControls();
    this._bindInputSystem();
    this._bindChargeLegend();
    this._syncFullscreenButtons();

    if (typeof this.audioEngine?.installAutoplayUnlocker === 'function') {
      const cleanupUnlocker = this.audioEngine.installAutoplayUnlocker(document, () => {
        this._syncBackgroundMusic();
      });
      if (typeof cleanupUnlocker === 'function') {
        this._cleanups.push(cleanupUnlocker);
      }
    }

    this._cleanups.push(
      this.eventBus.on('settings:change', (settings) => this._applySettings(settings)),
      this.eventBus.on('transition:start', (evt) => {
        if (evt?.blocking !== false) {
          this._syncInputContext({ transitionActive: true });
        }
        if (evt?.mode !== 'revealIn' || this.audioEngine?.isUnlocked) {
          this.audioEngine?.playTransitionCue?.(evt?.style, evt?.mode);
        }
      }),
      this.eventBus.on('transition:midpoint', () => this._syncInputContext({ transitionActive: false })),
      this.eventBus.on('transition:complete', () => this._syncInputContext({ transitionActive: false })),
      this.eventBus.on('input:action', (evt) => this._flashInputFeedback(evt, false)),
      this.eventBus.on('input:blocked', (evt) => this._flashInputFeedback(evt, true)),
      this.eventBus.on('interaction:select', ({ flower } = {}) => {
        if (flower) {
          this.audioEngine?.playFlowerSelect?.(flower);
        }
      }),
      this.eventBus.on('resonance:update', (metrics) => {
        const nextAligned = metrics?.alignedCount ?? 0;
        if (
          nextAligned > this._lastAlignedRailCount &&
          nextAligned > 0 &&
          this.currentView === 'chamber' &&
          !this.isPaused
        ) {
          this.audioEngine?.playResonanceSuccess?.(nextAligned, metrics?.totalRails ?? 1);
        }
        this._lastAlignedRailCount = nextAligned;
        this._updateResonanceHUD(metrics);
        if (this.gateManager) {
          this._updateGateHUD(this.gateManager.getStatusSnapshot());
        }
      }),
      this.eventBus.on('charge:warning', (w) => this._updateWarningHUD(w)),
      this.eventBus.on('collision:detected', (evt) => this._handleCollisionDetected(evt)),
      this.eventBus.on('music:progression-update', (state) => {
        this._updateChordProgressionHUD(state);
        if (state.reason === 'wing-loaded' && this.gateManager && state.completedCount === 0) {
          this.gateManager.loadWing(state.wingId);
        }
      }),
      this.eventBus.on('music:chord-resolved', (chord) => {
        if (this.gateManager) {
          const gateRes = this.gateManager.validateChord(chord);
          if (gateRes?.reason === 'sync-required') return;
        }
        if (chord?.name && (!this.gateManager || this.gateManager.state === 'locked')) {
          this._setSpecimenFeedback(
            `✦ Harmonic Chord Resonated: ${chord.name} (${chord.notes.join('–')})`,
            'valid'
          );
        }
      }),
      this.eventBus.on('gate:reset', (snap) => this._updateGateHUD(snap)),
      this.eventBus.on('gate:sync-required', (snap) => {
        this._updateGateHUD(snap);
        const u = snap.sync?.upperCount ?? 0;
        const l = snap.sync?.lowerCount ?? 0;
        this._setSpecimenFeedback(
          `⚠ Twin Sanctuary Out of Phase: synchronize Upper (${u}/2) & Lower (${l}/2) rails first!`,
          'invalid'
        );
      }),
      this.eventBus.on('gate:seal-lit', (snap) => {
        this._updateGateHUD(snap);
        this._setSpecimenFeedback(
          `✦ Seal ${snap.unlockedSeals}/${snap.requiredSeals} Ignited on ${snap.title}`,
          'valid'
        );
      }),
      this.eventBus.on('gate:unlocking', (snap) => {
        this._updateGateHUD(snap);
        this._setSpecimenFeedback(`✦ ${snap.title} Tumblers Aligned · Unlocking Portal…`, 'valid');
      }),
      this.eventBus.on('gate:opened', (snap) => {
        this._updateGateHUD(snap);
        if (this.sporeManager) {
          this.sporeManager.pacifyOnGateOpen();
        }
        this._setSpecimenFeedback(
          `✦ ${snap.title} Unsealed! Golden Conservatory Resonance Awoken`,
          'valid'
        );
      }),
      this.eventBus.on('spore:update', (metrics) => this._updateSporeHUD(metrics)),
      this.eventBus.on('spore:node-contaminated', ({ node }) => {
        this._setSpecimenFeedback(
          `☣ ${node.species.name} Spore-Clogged · Move to clean air or press B / strike twice`,
          'invalid'
        );
      }),
      this.eventBus.on('spore:node-purified', ({ node }) => {
        this._setSpecimenFeedback(`✦ ${node.species.name} Purified & Singing Clearly!`, 'valid');
      }),
      this.eventBus.on('level:intro', (info) => this._showIntroOverlay(info)),
      this.eventBus.on('level:started', ({ wingId } = {}) => {
        this.gameStateManager?.startPlaying({ wingId: wingId || this.getSelectedLevel().id });
        if (this.interactionManager && this.currentView === 'chamber') {
          this.interactionManager.setEnabled(true);
        }
      }),
      this.eventBus.on('level:guide-update', (payload) => this._updateTutorialGuideHUD(payload)),
      this.eventBus.on('level:mechanic-unlocked', (evt) => {
        if (evt?.message) this._setSpecimenFeedback(evt.message, null);
      }),
      this.eventBus.on('level:pressure-update', (payload) => this._updateStormPressureHUD(payload)),
      this.eventBus.on('level:clock-update', (payload) => this._updateTimerHUD(payload)),
      this.eventBus.on('score:update', (snap) => this._updateScoreAndComboHUD(snap)),
      this.eventBus.on('progress:update', () => this._refreshLevelCardsProgress?.()),
      this.eventBus.on('level:overrun', (payload) => this._showOverrunOverlay(payload)),
      this.eventBus.on('level:completed', (payload) => this._showCompletionOverlay(payload)),
      this.eventBus.on('level:victory', (payload) => this._showVictoryOverlay(payload)),
      this.eventBus.on('carillon:wing-loaded', ({ nodes }) => {
        this._lastAlignedRailCount = this.chargeSystem?.metrics?.alignedCount || 0;
        if (this.interactionManager && this.currentView === 'chamber') {
          this.interactionManager._cancelActiveDrag();
          this.interactionManager.setTargets(nodes);
        }
      }),
      this.eventBus.on('input:reset', () => {
        if (this.interactionManager) this.interactionManager._cancelActiveDrag();
      })
    );

    this._applySettings(this.settingsStore.get());
    this._syncInputContext();
  }

  /**
   * Retrieve the currently selected conservatory level metadata.
   * @returns {Object}
   */
  getSelectedLevel() {
    return (
      this.config.LEVELS.find((lvl) => lvl.id === this.selectedLevelId) || this.config.LEVELS[0]
    );
  }

  /**
   * Select a conservatory wing by id and update UI + artwork glow.
   * @param {string} levelId
   */
  selectLevel(levelId) {
    const exists = this.config.LEVELS.some((lvl) => lvl.id === levelId);
    if (!exists) return;
    this.selectedLevelId = levelId;
    this._syncLevelUI();
    this.menuArtwork.triggerPulse(0.75);
    this.audioEngine?.playButtonClick?.('wing-select');
    this.eventBus.emit('level:select', this.getSelectedLevel());
  }

  /**
   * Open an accessible conservatory modal by DOM id.
   * @param {string} modalId
   */
  openModal(modalId) {
    this._setSoundPopoverOpen(false);
    const target = document.getElementById(modalId);
    if (!target) return;

    if (this.activeModalId && this.activeModalId !== modalId) {
      this.closeModal(false);
    }

    this._lastFocusBeforeModal = document.activeElement;
    this.activeModalId = modalId;
    target.classList.add('is-open');
    target.setAttribute('aria-hidden', 'false');
    this._syncInputContext({ modalOpen: true });
    this.audioEngine?.playButtonClick?.('modal-open');

    const closeBtn = target.querySelector('[data-close-modal]');
    if (closeBtn && typeof closeBtn.focus === 'function') {
      closeBtn.focus();
    }
    this.menuArtwork.triggerPulse(0.5);
  }

  /**
   * Close the currently open modal and restore previous focus cleanly.
   * @param {boolean} [restoreFocus=true]
   */
  closeModal(restoreFocus = true) {
    if (!this.activeModalId) return;
    const modal = document.getElementById(this.activeModalId);
    if (modal) {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    }
    this.activeModalId = null;
    this._syncInputContext({ modalOpen: false });
    if (restoreFocus) {
      this.audioEngine?.playButtonClick?.('modal-close');
    }

    if (
      restoreFocus &&
      this._lastFocusBeforeModal &&
      typeof this._lastFocusBeforeModal.focus === 'function'
    ) {
      this._lastFocusBeforeModal.focus();
      this._lastFocusBeforeModal = null;
    }
  }

  /**
   * Pause active Chamber simulation and display the frosted Pause Sanctuary overlay.
   */
  pauseConservatory() {
    const blocking = this.transitionManager.isBlocking ?? this.transitionManager.isActive;
    if (this.currentView !== 'chamber' || this.isPaused || blocking) return;
    if (this.gameStateManager && !this.gameStateManager.isPlayable()) return;
    this._setSoundPopoverOpen(false);
    this._setHudExpanded(false);
    this.isPaused = true;
    this.gameStateManager?.pause({ wingId: this.getSelectedLevel().id });
    this._syncInstructionsButton();
    if (this.interactionManager) {
      this.interactionManager._cancelActiveDrag();
    }
    if (this.canvasEngine) {
      this.canvasEngine.pause();
    }
    if (this.pauseOverlay) {
      this.pauseOverlay.hidden = false;
      this.pauseOverlay.setAttribute('aria-hidden', 'false');
    }
    if (this.stageEl.style) {
      this.stageEl.style.cursor = '';
    }
    this._syncInputContext({ paused: true });
    if (this.audioEngine) {
      this.audioEngine.playButtonClick?.('pause');
      this.audioEngine.setChamberAmbient(false);
    }
    this._setSpecimenFeedback('Conservatory paused · Press P or Escape to resume', null);
    this.eventBus.emit('chamber:pause', this.getSelectedLevel());
  }

  /**
   * Resume active Chamber simulation cleanly from Pause overlay.
   */
  resumeConservatory() {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.gameStateManager?.resume({ wingId: this.getSelectedLevel().id });
    if (this.pauseOverlay) {
      this.pauseOverlay.hidden = true;
      this.pauseOverlay.setAttribute('aria-hidden', 'true');
    }
    if (this.canvasEngine) {
      this.canvasEngine.resume();
    }
    this._syncInputContext({ paused: false });
    this._syncInstructionsButton();
    if (this.audioEngine && this.currentView === 'chamber') {
      this.audioEngine.playButtonClick?.('resume');
      this.audioEngine.setChamberAmbient(true, this.getSelectedLevel().id);
    }
    this._setSpecimenFeedback('Resumed Conservatory · Controls active', 'valid');
    this.eventBus.emit('chamber:resume', this.getSelectedLevel());
  }

  /**
   * Toggle Pause / Resume inside the Conservatory Chamber.
   * @returns {boolean} Current paused state
   */
  togglePause() {
    if (this.currentView !== 'chamber') return false;
    if (this.isPaused) {
      this.resumeConservatory();
    } else {
      if (this.gameStateManager && !this.gameStateManager.isPlayable()) return false;
      this.pauseConservatory();
    }
    return this.isPaused;
  }

  /**
   * Smoothly transition from Main Menu (or Modal) into the selected Conservatory Chamber.
   * @returns {Promise<void>}
   */
  async enterConservatory() {
    const blocking = this.transitionManager.isBlocking ?? this.transitionManager.isActive;
    if (blocking) return;
    this.closeModal(false);
    this._hideLevelOverlays({ immediate: true });
    if (this.isPaused) this.resumeConservatory();

    const level = this.getSelectedLevel();
    const accent = level.accent === 'amber' ? 'amber' : 'emerald';
    if (this.transitionManager?.setAccent) {
      this.transitionManager.setAccent(accent);
    }
    // Unlock Web Audio synchronously within user click gesture before async screen transition
    if (this.audioEngine) {
      this.audioEngine.unlock();
      this.audioEngine.playButtonClick?.('play');
      this.audioEngine.setChamberAmbient(true, level.id);
    }

    // Attempt mobile landscape orientation lock gracefully inside user click gesture
    if (
      typeof document !== 'undefined' &&
      typeof screen !== 'undefined' &&
      typeof screen.orientation?.lock === 'function' &&
      (document.fullscreenElement ||
        document.webkitFullscreenElement ||
        window.matchMedia?.('(pointer: coarse)')?.matches ||
        window.innerHeight > window.innerWidth)
    ) {
      screen.orientation.lock('landscape').catch(() => {});
    }

    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    this.particleSystem.burst(w * 0.68, h * 0.5, 24, 'spark');
    this.menuArtwork.triggerPulse(1);

    await this.transitionManager.play({
      style: 'iris-bloom',
      accent,
      durationOut: 0.42,
      durationIn: 0.62,
      onMidpoint: () => {
        this._switchScreen('chamber');
        this.menuArtwork.setFocalPoint(0.5, 0.48);
        if (this.carillonManager) {
          this.carillonManager.loadWing(level.id);
        }
        if (this.gateManager) {
          this.gateManager.loadWing(level.id);
        }
        if (this.musicManager) {
          this.musicManager.loadWing(level.id);
        }
        if (this.sporeManager) {
          this.sporeManager.loadWing(level.id);
          this.sporeManager.setEnabled(true);
        }
        if (this.audioEngine) {
          this.audioEngine.unlock();
          this.audioEngine.setChamberAmbient(true, level.id);
        }
        if (this.canvasEngine && this.flowerShowcase) {
          this.canvasEngine.setLayerEnabled('menu-floral-sanctuary', false);
          this.canvasEngine.setLayerEnabled('spore-contamination-clouds', true);
          this.canvasEngine.setLayerEnabled('living-musical-rail-network', true);
          this.canvasEngine.setLayerEnabled('acoustic-sanctuary-gate', true);
          this.canvasEngine.setLayerEnabled('charge-resonance-effects', true);
          this.canvasEngine.setLayerEnabled('harmonic-resonance-visualizer', true);
          this.canvasEngine.setLayerEnabled('flower-specimen-showcase', true);
          this.canvasEngine.setLayerEnabled('intelligent-collision-effects', true);
          this.canvasEngine.setLayerEnabled('spore-warning-overlay', true);
          this.canvasEngine.setLayerEnabled('level-guide-overlay', true);
          this.flowerShowcase.activateWithBloom();
          this.flowerShowcase.setCalmMotion(this.settingsStore.get().calmMotion);
          if (this.interactionManager) {
            this.interactionManager.setTargets(this.flowerShowcase.flowers);
            this.interactionManager.setEnabled(!this.levelDirector);
          }
          if (this.chargeSystem) {
            this._updateResonanceHUD(this.chargeSystem.metrics);
          }
          if (this.musicManager) {
            this._updateChordProgressionHUD(this.musicManager.getProgressionState());
          }
          if (this.gateManager) {
            this._updateGateHUD(this.gateManager.getStatusSnapshot());
          }
          if (this.sporeManager) {
            this._updateSporeHUD(this.sporeManager.metrics);
          }
          if (this.scoreManager) {
            this.scoreManager.resetForWing(level.id);
          }
          if (this.levelDirector) {
            this._hideLevelOverlays({ immediate: true });
            this.levelDirector.startLevel(level.id, { skipIntro: false });
          }
        }
        this.eventBus.emit('chamber:enter', level);
      },
    });
  }

  /**
   * Return smoothly from the Conservatory Chamber back to the Luxury Main Menu.
   * @returns {Promise<void>}
   */
  async returnToMainMenu() {
    const blocking = this.transitionManager.isBlocking ?? this.transitionManager.isActive;
    if (blocking || this.currentView === 'menu') return;
    this.closeModal(false);
    if (this.isPaused) this.resumeConservatory();
    const accent = this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald';
    if (this.transitionManager?.setAccent) {
      this.transitionManager.setAccent(accent);
    }

    await this.transitionManager.play({
      style: 'emerald-curtain',
      accent,
      durationOut: 0.38,
      durationIn: 0.56,
      onMidpoint: () => {
        this._switchScreen('menu');
        this._setHudExpanded(false);
        this._setFocusMode(false);
        this.menuArtwork.setFocalPoint(0.69, 0.5);
        if (this.interactionManager) {
          this.interactionManager.clearEffects();
          this.interactionManager.setEnabled(false);
        }
        if (this.chargeSystem) {
          this.chargeSystem.setHighlightedCharge(null);
        }
        if (this.collisionSystem) {
          this.collisionSystem.reset();
        }
        if (this.sporeManager) {
          this.sporeManager.setEnabled(false);
        }
        if (this.levelDirector) {
          this.levelDirector.stopLevel();
        }
        this.gameStateManager?.enterMainMenu();
        this._hideLevelOverlays({ immediate: true });
        if (this.audioEngine) {
          this.audioEngine.setChamberAmbient(true, 'menu');
        }
        if (this.canvasEngine && this.flowerShowcase) {
          this.flowerShowcase.deactivate();
          this.canvasEngine.setLayerEnabled('spore-contamination-clouds', false);
          this.canvasEngine.setLayerEnabled('living-musical-rail-network', false);
          this.canvasEngine.setLayerEnabled('acoustic-sanctuary-gate', false);
          this.canvasEngine.setLayerEnabled('charge-resonance-effects', false);
          this.canvasEngine.setLayerEnabled('harmonic-resonance-visualizer', false);
          this.canvasEngine.setLayerEnabled('flower-specimen-showcase', false);
          this.canvasEngine.setLayerEnabled('intelligent-collision-effects', false);
          this.canvasEngine.setLayerEnabled('spore-warning-overlay', false);
          this.canvasEngine.setLayerEnabled('level-guide-overlay', false);
          this.canvasEngine.setLayerEnabled('menu-floral-sanctuary', true);
        }
        if (this.stageEl.style) {
          this.stageEl.style.cursor = '';
        }
        this.eventBus.emit('menu:enter');
      },
    });
  }

  /**
   * Toggle DOM screen visibility cleanly without abruptly cutting canvas animation.
   * @param {'menu' | 'chamber'} nextView
   */
  _switchScreen(nextView) {
    this.currentView = nextView;
    const showMenu = nextView === 'menu';

    this.menuScreen.hidden = !showMenu;
    this.menuScreen.classList.toggle('is-hidden', !showMenu);

    this.chamberScreen.hidden = showMenu;
    this.chamberScreen.classList.toggle('is-hidden', showMenu);

    this._syncInputContext({ screen: nextView, paused: false });
    this._syncInstructionsButton();
  }

  /**
   * Populate the Level Selection modal cards from GAME_CONFIG.LEVELS.
   */
  _renderLevelCards() {
    this.levelCardsContainer.replaceChildren();

    for (const level of this.config.LEVELS) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      card.dataset.levelId = level.id;
      card.dataset.accent = level.accent;

      const top = document.createElement('div');
      top.className = 'level-card__top';

      const roman = document.createElement('span');
      roman.className = 'level-card__roman';
      roman.textContent = level.roman;

      const badge = document.createElement('span');
      badge.className = 'level-card__badge font-mono';
      badge.textContent = level.difficulty;

      top.append(roman, badge);

      const title = document.createElement('h3');
      title.className = 'level-card__title';
      title.textContent = level.title;

      const sub = document.createElement('span');
      sub.className = 'level-card__sub font-mono';
      sub.textContent = level.subtitle;

      const desc = document.createElement('p');
      desc.className = 'level-card__desc';
      desc.textContent = level.description;

      const meta = document.createElement('div');
      meta.className = 'level-card__meta font-mono';

      const chords = document.createElement('span');
      chords.textContent = level.chords;

      const status = document.createElement('span');
      status.dataset.role = 'selection-status';
      status.textContent = 'Select Wing';

      meta.append(chords, status);
      card.append(top, title, sub, desc, meta);

      this._on(card, 'click', () => {
        this.selectLevel(level.id);
      });

      this.levelCardsContainer.appendChild(card);
    }
  }

  /**
   * Populate both the Chamber footer control strip and Controls modal grid from config.
   */
  _renderControlLegend() {
    const legend = this.config.INPUT?.legend || [];
    const strip = document.querySelector('#chamber-control-legend');
    const modalGrid = document.querySelector('#guide-controls-grid');

    if (strip) {
      strip.replaceChildren();
      for (const item of legend) {
        const span = document.createElement('span');
        span.className = 'control-legend-item';

        const keycap = document.createElement('kbd');
        keycap.className = 'control-keycap';
        keycap.textContent = item.keys;

        const desc = document.createElement('span');
        desc.textContent = item.action;

        span.append(keycap, desc);
        strip.appendChild(span);
      }
    }

    if (modalGrid) {
      modalGrid.replaceChildren();
      for (const item of legend) {
        const row = document.createElement('div');
        row.className = 'guide-control-row';

        const action = document.createElement('span');
        action.className = 'guide-control-row__action';
        action.textContent = item.action;

        const keycap = document.createElement('kbd');
        keycap.className = 'control-keycap';
        keycap.textContent = item.keys;

        row.append(action, keycap);
        modalGrid.appendChild(row);
      }
    }
  }

  _refreshLevelCardsProgress() {
    if (!this.levelCardsContainer || !this.scoreManager) return;
    for (const card of this.levelCardsContainer.querySelectorAll('.level-card')) {
      const levelId = card.dataset.levelId;
      const rec = this.scoreManager.getWingRecord(levelId);
      let meta = card._progressEl || card.querySelector?.('.level-card__progress');
      if (!meta) {
        meta = document.createElement('div');
        meta.className = 'level-card__progress font-mono';
        card._progressEl = meta;
        card.appendChild(meta);
      }
      const bestScore = this.scoreManager.formatScore(rec.highScore || 0);
      const bestTime = (rec.bestTimeSec === null || rec.bestTimeSec === undefined)
        ? '\u2014'
        : (typeof this.scoreManager.formatTime === 'function' ? this.scoreManager.formatTime(rec.bestTimeSec) : `${rec.bestTimeSec}s`);
      const clears = Number(rec.completions || 0);
      const done = rec.completed ? `\u2726 ${clears} Clear${clears === 1 ? '' : 's'}` : 'Uncleared';
      meta.textContent = `Best ${bestScore} \u00B7 ${bestTime} \u00B7 ${done}`;
      card.classList.toggle('is-completed', Boolean(rec.completed));
    }
  }

  /**
   * Synchronize selected wing indicators across Menu chip, Level cards, Chamber, and Pause.
   */
  _syncLevelUI() {
    const level = this.getSelectedLevel();
    this.activeWingLabel.textContent = `Wing ${level.roman} · ${level.title}`;
    this.chamberEyebrow.textContent = `Conservatory ${level.roman} · ${level.difficulty}`;
    this.chamberTitle.textContent = level.title;
    this.chamberDesc.textContent = level.description;
    if (this.pauseWingLabel) {
      this.pauseWingLabel.textContent = `Conservatory ${level.roman} · Paused`;
    }
    this.menuArtwork.setAccent(level.accent);
    if (this.transitionManager?.setAccent) {
      this.transitionManager.setAccent(level.accent);
    }
    if (this.backgroundRenderer) {
      this.backgroundRenderer.setAccent(level.accent);
    }
    if (this.conservatoryRenderer) {
      this.conservatoryRenderer.setAccent(level.accent);
    }
    if (this.particleSystem?.setAccent) {
      this.particleSystem.setAccent(level.accent);
    }

    const isWing2 = level.id === 'wing-2';
    this.chamberScreen?.classList.toggle('is-wing-2', isWing2);
    this.introOverlay?.classList.toggle('is-wing-2', isWing2);
    this.completeOverlay?.classList.toggle('is-wing-2', isWing2);
    this.tutorialGuideBar?.classList.toggle('is-wing-2', isWing2);

    const cards = this.levelCardsContainer.querySelectorAll('.level-card');
    for (const card of cards) {
      const isSelected = card.dataset.levelId === level.id;
      card.classList.toggle('is-selected', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
      const status = card.querySelector('[data-role="selection-status"]');
      if (status) {
        status.textContent = isSelected ? '✦ Selected' : 'Click to Select';
      }
    }
  }

  /**
   * Wire primary Main Menu, Chamber, and Pause UI buttons.
   */
  _bindButtons() {
    const playBtn = requireElement('#btn-play');
    const levelsBtn = requireElement('#btn-levels');
    const activeWingChip = requireElement('#btn-active-wing');
    const howBtn = requireElement('#btn-how-to-play');
    const settingsBtn = requireElement('#btn-settings');
    const launchLevelBtn = requireElement('#btn-launch-selected-level');
    const chamberLevelsBtn = requireElement('#btn-chamber-levels');
    const backMenuBtn = requireElement('#btn-back-menu');

    this._on(playBtn, 'click', () => this.enterConservatory());
    this._on(playBtn, 'pointerenter', () => this.menuArtwork.triggerPulse(0.55));
    this._on(levelsBtn, 'click', () => this.openModal('modal-levels'));
    this._on(activeWingChip, 'click', () => this.openModal('modal-levels'));
    this._on(howBtn, 'click', () => this.openModal('modal-how-to-play'));
    this._on(settingsBtn, 'click', () => this.openModal('modal-settings'));
    this._on(launchLevelBtn, 'click', () => this.enterConservatory());
    this._on(chamberLevelsBtn, 'click', () => this.openModal('modal-levels'));
    this._on(backMenuBtn, 'click', () => this.returnToMainMenu());

    const bindOptionalClick = (selector, handler) => {
      const el = document.querySelector(selector);
      if (el) this._on(el, 'click', handler);
    };

    bindOptionalClick('#btn-interaction-mode', () => this._toggleInteractionMode());
    bindOptionalClick('#btn-bloom-all', () => this._triggerBloomAll());
    bindOptionalClick('#btn-resonate-all', () => this._toggleResonanceAll());
    bindOptionalClick('#btn-menu-sound', () => this._toggleMuteAudio());
    bindOptionalClick('#btn-menu-music', () => this._toggleMusicEnabled());
    bindOptionalClick('#btn-pause-mute', () => this._toggleMuteAudio());
    bindOptionalClick('#btn-pause-music-toggle', () => this._toggleMusicEnabled());
    bindOptionalClick('#btn-mute-chamber', () => this._toggleMuteAudio());
    bindOptionalClick('#btn-hud-music-toggle', () => this._toggleMusicEnabled());
    bindOptionalClick('#btn-hud-sfx-toggle', () => this._toggleSfxEnabled());
    bindOptionalClick('#btn-controls-chamber', () => this.openModal('modal-how-to-play'));
    bindOptionalClick('#btn-pause-chamber', () => this.togglePause());
    bindOptionalClick('#btn-resume-pause', () => this.resumeConservatory());
    bindOptionalClick('#btn-restart-pause', () => this.restartActiveLevel());
    bindOptionalClick('#btn-controls-pause', () => this.openModal('modal-how-to-play'));
    bindOptionalClick('#btn-settings-pause', () => this.openModal('modal-settings'));
    bindOptionalClick('#btn-menu-pause', () => this.returnToMainMenu());
    bindOptionalClick('#btn-start-chapter', () => this._startChapterFromIntro());
    bindOptionalClick('#btn-intro-menu', () => this.returnToMainMenu());
    bindOptionalClick('#btn-toggle-guide', () => {
      if (this.levelDirector) {
        this.levelDirector.setGuideVisible(!this.levelDirector.guideVisible);
      } else {
        this._syncInstructionsButton();
      }
    });
    bindOptionalClick('#btn-show-instructions', () => this._openOrShowInstructions());
    bindOptionalClick('#btn-guide-full', () => this.openModal('modal-how-to-play'));
    bindOptionalClick('#btn-toggle-hud', () => this._setHudExpanded(!this.hudExpanded));
    bindOptionalClick('#btn-chamber-settings', () => {
      this._setHudExpanded(false);
      this.openModal('modal-settings');
    });
    bindOptionalClick('#btn-focus-mode', () => this._setFocusMode(!this.focusMode));
    bindOptionalClick('#btn-menu-fullscreen', () => this._toggleFullscreenLandscape());
    bindOptionalClick('#btn-chamber-fullscreen', () => this._toggleFullscreenLandscape());
    bindOptionalClick('#btn-enter-landscape', () => this._enterLandscapeExperience());
    bindOptionalClick('#btn-dismiss-rotate', () => this._dismissRotateOverlay());
    bindOptionalClick('#btn-next-wing', () => this._advanceToNextWing());
    bindOptionalClick('#btn-stay-freeplay', () => this._stayInFreeplay());
    bindOptionalClick('#btn-replay-level', () => this._replayActiveLevel());
    bindOptionalClick('#btn-victory-new-campaign', () => this.restartCampaignFromBeginning());
    bindOptionalClick('#btn-victory-replay', () => this._replayActiveLevel());
    bindOptionalClick('#btn-victory-freeplay', () => this._stayInFreeplay());
    bindOptionalClick('#btn-victory-menu', () => this.returnToMainMenu());
    bindOptionalClick('#btn-retry-overrun', () => this.restartActiveLevel());
    bindOptionalClick('#btn-gameover-wings', () => this.openModal('modal-levels'));
    bindOptionalClick('#btn-menu-overrun', () => {
      this._hideLevelOverlays({ immediate: true });
      this.returnToMainMenu();
    });
    bindOptionalClick('#btn-hud-sound-settings', () => this._toggleSoundPopover());
    bindOptionalClick('#btn-open-full-settings', () => {
      this._setSoundPopoverOpen(false);
      this.openModal('modal-settings');
    });

    this._on(document, 'click', (event) => {
      const btn = event?.target?.closest?.('button, .level-card');
      const dedicatedIds = new Set([
        'btn-play',
        'btn-launch-selected-level',
        'btn-levels',
        'btn-active-wing',
        'btn-how-to-play',
        'btn-settings',
        'btn-chamber-levels',
        'btn-chamber-settings',
        'btn-controls-chamber',
        'btn-pause-chamber',
        'btn-resume-pause',
        'btn-controls-pause',
        'btn-settings-pause',
        'btn-gameover-wings',
        'btn-open-full-settings',
      ]);
      if (
        btn &&
        !btn.disabled &&
        !dedicatedIds.has(btn.id) &&
        !btn.classList?.contains?.('level-card') &&
        !btn.hasAttribute?.('data-close-modal')
      ) {
        const isToggle =
          btn.classList?.contains?.('toggle-switch') ||
          btn.classList?.contains?.('hud-audio-toggle') ||
          btn.id === 'btn-menu-sound' ||
          btn.id === 'btn-menu-music' ||
          btn.id === 'btn-pause-mute' ||
          btn.id === 'btn-pause-music-toggle' ||
          btn.id === 'btn-mute-chamber';
        this.audioEngine?.playButtonClick?.(isToggle ? 'toggle' : 'ui');
      }

      if (!this.soundPopover || this.soundPopover.hidden) return;
      if (
        event.target?.closest?.('#hud-sound-popover') ||
        event.target?.closest?.('#btn-hud-sound-settings')
      ) {
        return;
      }
      this._setSoundPopoverOpen(false);
    });

    if (typeof document.addEventListener === 'function') {
      this._on(document, 'fullscreenchange', () => this._syncFullscreenButtons());
      this._on(document, 'webkitfullscreenchange', () => this._syncFullscreenButtons());
    }
  }

  _setHudExpanded(expanded) {
    this.hudExpanded = Boolean(expanded);
    if (this.hudExpanded) {
      this._setSoundPopoverOpen(false);
    }
    if (this.hudSecondaryDrawer) {
      this.hudSecondaryDrawer.hidden = !this.hudExpanded;
      this.hudSecondaryDrawer.setAttribute('aria-hidden', String(!this.hudExpanded));
      this.hudSecondaryDrawer.classList?.toggle?.('is-open', this.hudExpanded);
    }
    if (this.hudToggleBtn) {
      this.hudToggleBtn.setAttribute('aria-expanded', String(this.hudExpanded));
      this.hudToggleBtn.classList?.toggle?.('is-active', this.hudExpanded);
      this.hudToggleBtn.textContent = this.hudExpanded ? 'Menu ▴' : 'Menu ▾';
    }
  }

  _setFocusMode(active) {
    this.focusMode = Boolean(active);
    if (this.focusMode && this.hudExpanded) {
      this._setHudExpanded(false);
    }
    this.chamberScreen?.classList?.toggle?.('is-focus-mode', this.focusMode);
    if (this.focusModeBtn) {
      this.focusModeBtn.setAttribute('aria-pressed', String(this.focusMode));
      this.focusModeBtn.classList?.toggle?.('is-active', this.focusMode);
      this.focusModeBtn.textContent = this.focusMode ? 'Exit Focus' : 'Focus';
    }
    this._syncInstructionsButton();
  }

  _openOrShowInstructions() {
    if (this.levelDirector && Array.isArray(this.levelDirector.steps) && this.levelDirector.steps.length > 0) {
      this.levelDirector.setGuideVisible(true);
    } else {
      this.openModal('modal-how-to-play');
    }
  }

  _syncInstructionsButton() {
    if (!this.showInstructionsBtn) return;
    const guideShowing = Boolean(this.tutorialGuideBar && !this.tutorialGuideBar.hidden);
    const inActivePlay =
      this.currentView === 'chamber' &&
      !this.focusMode &&
      !this.isPaused &&
      this.introOverlay?.hidden !== false &&
      this.completeOverlay?.hidden !== false &&
      this.victoryOverlay?.hidden !== false &&
      this.overrunOverlay?.hidden !== false;
    this.showInstructionsBtn.hidden = !inActivePlay || guideShowing;
  }

  _dismissRotateOverlay() {
    if (!this.rotateOverlay) return;
    this.rotateOverlay.classList?.add?.('is-dismissed');
    this.rotateOverlay.hidden = true;
    this.rotateOverlay.setAttribute('aria-hidden', 'true');
  }

  async _enterLandscapeExperience() {
    this._dismissRotateOverlay();
    await this._toggleFullscreenLandscape({ forceEnter: true });
  }

  async _toggleFullscreenLandscape({ forceEnter = false } = {}) {
    if (typeof document === 'undefined') return false;
    const fsActive = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    try {
      if (fsActive && !forceEnter) {
        if (typeof document.exitFullscreen === 'function') await document.exitFullscreen();
        else if (typeof document.webkitExitFullscreen === 'function') document.webkitExitFullscreen();
      } else {
        const target = this.stageEl || document.documentElement;
        if (typeof target?.requestFullscreen === 'function') await target.requestFullscreen();
        else if (typeof target?.webkitRequestFullscreen === 'function') target.webkitRequestFullscreen();
        if (typeof screen !== 'undefined' && typeof screen.orientation?.lock === 'function') {
          await screen.orientation.lock('landscape').catch(() => {});
        }
      }
    } catch {
      // Orientation lock or fullscreen may be restricted by browser policy; fail cleanly.
    }
    this._syncFullscreenButtons();
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  _syncFullscreenButtons() {
    const active = Boolean(typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement));
    for (const btn of [this.menuFullscreenBtn, this.chamberFullscreenBtn]) {
      if (!btn) continue;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList?.toggle?.('is-active', active);
      btn.textContent = active ? 'Exit Full' : 'Fullscreen';
    }
  }

  /**
   * Bind modal dismiss triggers (close buttons & backdrop click).
   */
  _bindModals() {
    const modals = document.querySelectorAll('.modal-backdrop');
    for (const modal of modals) {
      this._on(modal, 'click', (event) => {
        if (event.target === modal || event.target.closest('[data-close-modal]')) {
          this.closeModal();
        }
      });
    }
  }

  /**
   * Bind unified InputManager actions or fallback DOM handlers if InputManager is absent.
   */
  _bindInputSystem() {
    if (!this.inputManager) {
      this._on(document, 'keydown', (event) => {
        if (event.key !== 'Escape') return;
        if (this.activeModalId) {
          this.closeModal();
        } else if (this.currentView === 'chamber') {
          this.returnToMainMenu();
        }
      });
      return;
    }

    this.inputManager.onAction('close-modal', () => this.closeModal());
    this.inputManager.onAction('open-controls', () => this.openModal('modal-how-to-play'));
    this.inputManager.onAction('toggle-pause', () => this.togglePause());
    this.inputManager.onAction('toggle-mode', () => this._toggleInteractionMode());
    this.inputManager.onAction('bloom-all', () => this._triggerBloomAll());
    this.inputManager.onAction('toggle-resonance', () => this._toggleResonanceAll());
    this.inputManager.onAction('toggle-mute', () => this._toggleMuteAudio());

    this.inputManager.onAction('slot-select', ({ slotIndex }) => {
      if (!this.interactionManager) return null;
      const res = this.interactionManager.selectSlot(slotIndex);
      this._applyInteractionOutcome(res);
      return res;
    });

    this.inputManager.onAction('cycle-select', ({ dir }) => {
      if (!this.interactionManager) return null;
      const res = this.interactionManager.cycleSelection(dir);
      this._applyInteractionOutcome(res);
      return res;
    });

    this.inputManager.onAction('strike-selected', () => {
      if (!this.interactionManager) return null;
      const res = this.interactionManager.strikeSelected();
      this._applyInteractionOutcome(res);
      return res;
    });

    this.inputManager.onAction('clear-selection', () => {
      if (!this.interactionManager) return null;
      this.interactionManager.clearSelection();
      this._setSpecimenFeedback('Selection cleared', null);
      return { action: 'deselect', valid: true };
    });

    this.inputManager.onAction('move-step', ({ dir }) => {
      if (!this.interactionManager) return null;
      const res = this.interactionManager.moveSelectedByStep(dir);
      this._applyInteractionOutcome(res);
      return res;
    });

    this.inputManager.onAction('pointer-move', ({ nx, ny, x, y, blocked }) => {
      this.menuArtwork.setPointerParallax(nx, ny);
      if (this.conservatoryRenderer) {
        this.conservatoryRenderer.setPointerParallax(nx, ny);
      }
      if (this.currentView === 'chamber' && this.interactionManager && !blocked) {
        const hovered = this.interactionManager.handlePointerMove(x, y);
        if (this.stageEl.style) {
          const dragging = Boolean(this.interactionManager._dragState?.active);
          this.stageEl.style.cursor = dragging ? 'grabbing' : hovered ? 'grab' : '';
        }
      }
    });

    this.inputManager.onAction('pointer-up', ({ x, y }) => {
      if (this.currentView === 'chamber' && this.interactionManager) {
        const res = this.interactionManager.handlePointerUp(x, y);
        if (res && res.message) {
          this._applyInteractionOutcome(res);
        }
        if (this.stageEl.style) {
          const hovered = this.interactionManager.hoveredFlower;
          this.stageEl.style.cursor = hovered ? 'grab' : '';
        }
        return res;
      }
      return null;
    });

    this.inputManager.onAction('pointer-leave', () => {
      if (this.interactionManager) {
        this.interactionManager.clearHover();
      }
      if (this.stageEl.style) {
        this.stageEl.style.cursor = '';
      }
    });

    this.inputManager.onAction('pointer-cancel', () => {
      if (this.interactionManager) {
        this.interactionManager._cancelActiveDrag();
      }
      if (this.stageEl.style) {
        this.stageEl.style.cursor = '';
      }
    });

    this.inputManager.onAction('pointer-down', ({ x, y, pointerType }) => {
      if (this.currentView === 'chamber' && this.interactionManager) {
        const outcome = this.interactionManager.handlePointerDown(x, y, pointerType);
        this._applyInteractionOutcome(outcome);
        return outcome;
      }
      this.particleSystem.burst(x, y, 14, 'spark');
      this.menuArtwork.triggerPulse(0.6);
      return null;
    });
  }

  /**
   * Wire Settings modal sliders, quality tier selector, calm-motion toggle, and reset.
   */
  _bindSettingsControls() {
    this.masterSlider = requireElement('#setting-master-vol');
    this.musicSlider = requireElement('#setting-music-vol');
    this.sfxSlider = requireElement('#setting-sfx-vol');
    this.masterValue = requireElement('#val-master-vol');
    this.musicValue = requireElement('#val-music-vol');
    this.sfxValue = requireElement('#val-sfx-vol');
    this.qualityGroup = requireElement('#setting-quality-group');
    this.muteToggleBtn = document.querySelector('#setting-mute');
    this.musicToggleBtn = document.querySelector('#setting-music-enabled');
    this.sfxToggleBtn = document.querySelector('#setting-sfx-enabled');
    this.lowPowerToggle = document.querySelector('#setting-low-power');
    this.calmToggle = requireElement('#setting-calm-motion');
    this.resetBtn = requireElement('#btn-reset-settings');
    this.savedNote = requireElement('#settings-saved-note');

    const bindSlider = (slider, key) => {
      this._on(slider, 'input', () => {
        this.audioEngine?.unlock?.();
        this.settingsStore.update({ [key]: Number(slider.value) });
        this._flashSavedNote();
      });
    };

    bindSlider(this.masterSlider, 'masterVolume');
    bindSlider(this.musicSlider, 'musicVolume');
    bindSlider(this.sfxSlider, 'sfxVolume');

    this.hudMasterSlider = document.querySelector('#hud-master-vol');
    this.hudMusicSlider = document.querySelector('#hud-music-vol');
    this.hudSfxSlider = document.querySelector('#hud-sfx-vol');
    this.hudMasterValue = document.querySelector('#hud-val-master-vol');
    this.hudMusicValue = document.querySelector('#hud-val-music-vol');
    this.hudSfxValue = document.querySelector('#hud-val-sfx-vol');

    if (this.hudMasterSlider) bindSlider(this.hudMasterSlider, 'masterVolume');
    if (this.hudMusicSlider) bindSlider(this.hudMusicSlider, 'musicVolume');
    if (this.hudSfxSlider) bindSlider(this.hudSfxSlider, 'sfxVolume');

    this.pauseMasterSlider = document.querySelector('#pause-master-vol');
    this.pauseMasterValue = document.querySelector('#pause-val-master-vol');
    if (this.pauseMasterSlider) bindSlider(this.pauseMasterSlider, 'masterVolume');

    this.pauseMusicSlider = document.querySelector('#pause-music-vol');
    this.pauseMusicValue = document.querySelector('#pause-val-music-vol');
    if (this.pauseMusicSlider) bindSlider(this.pauseMusicSlider, 'musicVolume');

    this._on(this.qualityGroup, 'click', (event) => {
      const btn = event.target.closest('[data-tier]');
      if (!btn) return;
      this.settingsStore.update({ qualityTier: btn.dataset.tier });
      this._flashSavedNote();
    });

    if (this.muteToggleBtn) {
      this._on(this.muteToggleBtn, 'click', () => {
        const current = Boolean(this.settingsStore.get().muted);
        this.audioEngine?.unlock?.();
        this.settingsStore.update({ muted: !current });
        this._flashSavedNote();
      });
    }

    if (this.musicToggleBtn) {
      this._on(this.musicToggleBtn, 'click', () => {
        this._toggleMusicEnabled();
        this._flashSavedNote();
      });
    }

    if (this.sfxToggleBtn) {
      this._on(this.sfxToggleBtn, 'click', () => {
        this._toggleSfxEnabled();
        this._flashSavedNote();
      });
    }

    if (this.lowPowerToggle) {
      this._on(this.lowPowerToggle, 'click', () => {
        const current = Boolean(this.settingsStore.get().lowPowerMode);
        this.settingsStore.update({ lowPowerMode: !current });
        this._flashSavedNote();
      });
    }

    this._on(this.calmToggle, 'click', () => {
      const current = this.settingsStore.get().calmMotion;
      this.settingsStore.update({ calmMotion: !current });
      this._flashSavedNote();
    });

    this._on(this.resetBtn, 'click', () => {
      this.settingsStore.reset();
      this._flashSavedNote();
    });
  }

  _toggleInteractionMode() {
    if (!this.interactionManager) return;
    if (this.gameStateManager && !this.gameStateManager.isPlayable()) return;
    const nextMode = this.interactionManager.mode === 'free' ? 'polarity-pair' : 'free';
    this.interactionManager.setMode(nextMode);
    const modeBtn = document.querySelector('#btn-interaction-mode');
    if (modeBtn) {
      modeBtn.textContent = nextMode === 'free' ? 'Mode: Free Strike' : 'Mode: Polarity Pair';
    }
    this._setSpecimenFeedback(
      nextMode === 'free'
        ? 'Free Strike Mode · Click or press 1–4 to strike'
        : 'Polarity Pair Mode · Pair opposing charges (+/−) or spot conflicts (+/+)',
      null
    );
  }

  _triggerBloomAll() {
    if (!this.flowerShowcase) return;
    if (this.gameStateManager && !this.gameStateManager.isPlayable()) return;
    this.flowerShowcase.activateWithBloom();
    if (this.sporeManager) {
      this.sporeManager.disperseActiveClouds();
    }
    this._setSpecimenFeedback('Blooming purification breeze dispersed drifting spores', null);
  }

  _toggleResonanceAll() {
    if (!this.flowerShowcase) return;
    if (this.gameStateManager && !this.gameStateManager.isPlayable()) return;
    const active = this.flowerShowcase.toggleResonance();
    const resonateBtn = document.querySelector('#btn-resonate-all');
    if (resonateBtn) {
      resonateBtn.textContent = active ? 'Stop Resonance' : 'Resonate (R)';
    }
    this._setSpecimenFeedback(
      active
        ? 'Harmonic resonance aura active across all 4 flowers'
        : 'Flowers settled into gentle idle breathing',
      null
    );
  }

  _applyInteractionOutcome(outcome) {
    if (!outcome || !outcome.message) return;
    const tone = outcome.action === 'background-tap' ? null : outcome.valid ? 'valid' : 'invalid';
    this._setSpecimenFeedback(outcome.message, tone);
  }

  _syncInputContext(patch = {}) {
    if (!this.inputManager) return;
    this.inputManager.setContext({
      screen: this.currentView,
      paused: this.isPaused,
      modalOpen: Boolean(this.activeModalId),
      transitionActive: this.transitionManager.isBlocking ?? this.transitionManager.isActive,
      ...patch,
    });
  }

  _flashInputFeedback(evt, blocked) {
    if (!this.inputFeedbackPill || !evt) return;
    if (blocked && evt.reason !== 'repeat-ignored' && evt.reason !== 'debounced') return;

    const icon = evt.source === 'mouse' ? 'CLICK' : `KEY [${evt.keyLabel || '?'}]`;
    this.inputFeedbackPill.textContent = blocked
      ? `${icon} · Input Debounced`
      : `${icon} · ${evt.action.replace('-', ' ')}`;

    this.inputFeedbackPill.classList.toggle('is-blocked', Boolean(blocked));
    this.inputFeedbackPill.classList.toggle('is-flash', !blocked);

    if (this._inputFlashTimer) clearTimeout(this._inputFlashTimer);
    this._inputFlashTimer = setTimeout(() => {
      if (!this.inputFeedbackPill) return;
      this.inputFeedbackPill.classList.remove('is-flash', 'is-blocked');
    }, 550);
  }

  /**
   * Synchronize DOM controls, PerformanceManager tier, and artwork motion to settings.
   * @param {Object} settings
   */
  _applySettings(settings) {
    this.masterSlider.value = String(settings.masterVolume);
    this.musicSlider.value = String(settings.musicVolume);
    this.sfxSlider.value = String(settings.sfxVolume);

    this.masterValue.textContent = `${settings.masterVolume}%`;
    this.musicValue.textContent = `${settings.musicVolume}%`;
    this.sfxValue.textContent = `${settings.sfxVolume}%`;

    if (this.hudMasterSlider) this.hudMasterSlider.value = String(settings.masterVolume);
    if (this.hudMusicSlider) this.hudMusicSlider.value = String(settings.musicVolume);
    if (this.hudSfxSlider) this.hudSfxSlider.value = String(settings.sfxVolume);
    if (this.hudMasterValue) this.hudMasterValue.textContent = `${settings.masterVolume}%`;
    if (this.hudMusicValue) this.hudMusicValue.textContent = `${settings.musicVolume}%`;
    if (this.hudSfxValue) this.hudSfxValue.textContent = `${settings.sfxVolume}%`;
    if (this.pauseMasterSlider) this.pauseMasterSlider.value = String(settings.masterVolume);
    if (this.pauseMasterValue) this.pauseMasterValue.textContent = `${settings.masterVolume}%`;
    if (this.pauseMusicSlider) this.pauseMusicSlider.value = String(settings.musicVolume);
    if (this.pauseMusicValue) this.pauseMusicValue.textContent = `${settings.musicVolume}%`;

    const tierButtons = this.qualityGroup.querySelectorAll('[data-tier]');
    for (const btn of tierButtons) {
      const active = btn.dataset.tier === settings.qualityTier;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    this.calmToggle.setAttribute('aria-checked', String(settings.calmMotion));
    const lowPower = Boolean(settings.lowPowerMode);
    if (this.lowPowerToggle) {
      this.lowPowerToggle.setAttribute('aria-checked', String(lowPower));
    }
    document.documentElement.dataset.lowPower = String(lowPower);
    const targetFps = lowPower
      ? (this.config.LOOP?.lowPowerFps || 30)
      : (this.config.LOOP?.targetFps || 60);
    this.canvasEngine?.setTargetFps?.(targetFps);
    this.performanceManager?.setTargetFps?.(targetFps);
    this.viewportManager?.setLowPowerMode?.(lowPower);
    this.backgroundRenderer?.setLowPowerMode?.(lowPower);
    this.particleSystem?.setLowPowerMode?.(lowPower);
    const musicEnabled = settings.musicEnabled !== false;
    const sfxEnabled = settings.sfxEnabled !== false;

    if (this.muteToggleBtn) {
      this.muteToggleBtn.setAttribute('aria-checked', String(Boolean(settings.muted)));
    }
    if (this.musicToggleBtn) {
      this.musicToggleBtn.setAttribute('aria-checked', String(musicEnabled));
    }
    if (this.sfxToggleBtn) {
      this.sfxToggleBtn.setAttribute('aria-checked', String(sfxEnabled));
    }
    for (const btn of [this.menuSoundBtn, this.pauseMuteBtn]) {
      if (!btn) continue;
      btn.textContent = settings.muted ? 'Sound: OFF' : 'Sound: ON';
      btn.classList.toggle('is-muted', Boolean(settings.muted));
      btn.setAttribute('aria-pressed', String(Boolean(settings.muted)));
    }
    for (const btn of [this.menuMusicBtn, this.pauseMusicBtn]) {
      if (!btn) continue;
      btn.textContent = musicEnabled ? 'Music: ON' : 'Music: OFF';
      btn.classList.toggle('is-muted', !musicEnabled);
      btn.setAttribute('aria-pressed', String(musicEnabled));
    }
    if (this.hudMusicToggleBtn) {
      this.hudMusicToggleBtn.textContent = musicEnabled ? 'Music: ON' : 'Music: OFF';
      this.hudMusicToggleBtn.classList.toggle('is-active', musicEnabled);
      this.hudMusicToggleBtn.classList.toggle('is-off', !musicEnabled);
      this.hudMusicToggleBtn.setAttribute('aria-pressed', String(musicEnabled));
    }
    if (this.hudSfxToggleBtn) {
      this.hudSfxToggleBtn.textContent = sfxEnabled ? 'SFX: ON' : 'SFX: OFF';
      this.hudSfxToggleBtn.classList.toggle('is-active', sfxEnabled);
      this.hudSfxToggleBtn.classList.toggle('is-off', !sfxEnabled);
      this.hudSfxToggleBtn.setAttribute('aria-pressed', String(sfxEnabled));
    }
    if (this.chamberMuteBtn) {
      this.chamberMuteBtn.textContent = settings.muted ? 'Muted (M)' : 'Sound: On (M)';
      this.chamberMuteBtn.classList.toggle('is-muted', Boolean(settings.muted));
      this.chamberMuteBtn.setAttribute('aria-pressed', String(Boolean(settings.muted)));
    }
    if (this.audioEngine) {
      this.audioEngine.applySettings(settings);
      this._syncBackgroundMusic();
    }
    if (this.musicManager) {
      this.musicManager.calmMotion = Boolean(settings.calmMotion);
    }
    if (this.gateManager) {
      this.gateManager.calmMotion = Boolean(settings.calmMotion);
    }
    if (this.sporeManager) {
      this.sporeManager.calmMotion = Boolean(settings.calmMotion);
    }
    if (this.levelDirector) {
      this.levelDirector.calmMotion = Boolean(settings.calmMotion);
    }
    document.documentElement.dataset.calmMotion = String(settings.calmMotion);

    this.performanceManager.setTier(settings.qualityTier);
    this.menuArtwork.setCalmMotion(settings.calmMotion);
    if (this.backgroundRenderer) {
      this.backgroundRenderer.setCalmMotion(settings.calmMotion);
    }
    if (this.conservatoryRenderer) {
      this.conservatoryRenderer.setCalmMotion(settings.calmMotion);
    }
    if (this.particleSystem?.setCalmMotion) {
      this.particleSystem.setCalmMotion(settings.calmMotion);
    }
    if (this.flowerShowcase) {
      this.flowerShowcase.setCalmMotion(settings.calmMotion);
    }
    if (this.railManager) {
      this.railManager.calmMotion = settings.calmMotion;
    }
  }

  _bindChargeLegend() {
    if (!this.chargeLegendGroup || !this.chargeSystem) return;
    const chips = this.chargeLegendGroup.querySelectorAll('[data-charge]');
    for (const chip of chips) {
      const chargeKey = chip.dataset.charge;
      const chargeMeta = this.config.FLOWERS.charges[chargeKey];

      this._on(chip, 'pointerenter', () => {
        this.chargeSystem.setHighlightedCharge(chargeKey);
        if (chargeMeta?.ruleHint) {
          this._setSpecimenFeedback(`${chargeMeta.label}: ${chargeMeta.ruleHint}`, null);
        }
      });

      this._on(chip, 'pointerleave', () => {
        this.chargeSystem.setHighlightedCharge(null);
      });

      this._on(chip, 'click', () => {
        const next = this.chargeSystem.highlightedChargeKey === chargeKey ? null : chargeKey;
        this.chargeSystem.setHighlightedCharge(next);
        for (const c of chips) {
          c.classList.toggle('is-highlighted', c.dataset.charge === next);
        }
        if (chargeMeta?.ruleHint) {
          this._setSpecimenFeedback(`${chargeMeta.label}: ${chargeMeta.ruleHint}`, null);
        }
      });
    }
  }

  _updateResonanceHUD(metrics) {
    if (!metrics) return;
    if (this.resonanceStatusBadge) {
      this.resonanceStatusBadge.textContent = `Resonance: ${metrics.alignedCount} / ${metrics.totalRails} Rails`;
    }
    if (this.chargeWarningBadge) {
      const conflict = Boolean(metrics.hasConflict && metrics.warningText);
      this.chargeWarningBadge.classList.toggle('is-conflict', conflict);
      this.chargeWarningBadge.textContent = conflict
        ? `⚠ ${metrics.warningText}`
        : '✓ Polarities Clear';
    }
  }

  _updateWarningHUD(warning) {
    if (!this.chargeWarningBadge || !warning) return;
    this.chargeWarningBadge.classList.add('is-conflict');
    this.chargeWarningBadge.textContent = `⚠ ${warning.message}`;
  }

  _handleCollisionDetected(evt) {
    const primary = evt?.primary;
    if (!primary) return;
    if (this.chargeWarningBadge) {
      this.chargeWarningBadge.classList.add('is-conflict');
      this.chargeWarningBadge.textContent = `⚠ ${primary.message}`;
    }
    if (!evt.live && primary.message) {
      this._setSpecimenFeedback(primary.message, 'invalid');
    }
  }

  _syncBackgroundMusic() {
    if (!this.audioEngine) return;
    if (this.currentView === 'chamber') {
      if (this.isPaused) {
        this.audioEngine.setChamberAmbient(false);
      } else {
        this.audioEngine.setChamberAmbient(true, this.getSelectedLevel().id);
      }
    } else {
      this.audioEngine.setChamberAmbient(true, 'menu');
    }
  }

  _toggleMuteAudio() {
    this.audioEngine?.unlock?.();
    const current = Boolean(this.settingsStore.get().muted);
    const nextMuted = !current;
    this.settingsStore.update({ muted: nextMuted });
    this._flashSavedNote();
    this._setSpecimenFeedback(
      nextMuted ? 'Audio Muted · Press M to restore Conservatory sound' : 'Conservatory Audio Active',
      nextMuted ? null : 'valid'
    );
    return nextMuted;
  }

  _toggleMusicEnabled() {
    this.audioEngine?.unlock?.();
    const current = this.settingsStore.get().musicEnabled !== false;
    const next = !current;
    this.settingsStore.update({ musicEnabled: next });
    this._setSpecimenFeedback(
      next ? 'Background Music Enabled' : 'Background Music Off (Effects Active)',
      next ? 'valid' : null
    );
    return next;
  }

  _toggleSfxEnabled() {
    this.audioEngine?.unlock?.();
    const current = this.settingsStore.get().sfxEnabled !== false;
    const next = !current;
    this.settingsStore.update({ sfxEnabled: next });
    this._setSpecimenFeedback(
      next ? 'Sound Effects Enabled' : 'Sound Effects Off (Music Active)',
      next ? 'valid' : null
    );
    return next;
  }

  _updateChordProgressionHUD(state) {
    if (!state || !this.chordStepLabel || !this.chordNotesTrack) return;

    const total = Math.max(1, state.totalSteps || 1);
    const activeNotesLen = Math.max(1, state.activeStep?.notes?.length || 1);
    const partial = state.suiteCompleted ? 0 : (state.matchedCount || 0) / activeNotesLen;
    const ratio = state.suiteCompleted ? 1 : Math.min(1, (state.completedCount + partial) / total);
    if (this.hudChordProgressFill) {
      this.hudChordProgressFill.style.width = `${Math.round(ratio * 100)}%`;
    }

    if (state.suiteCompleted) {
      this.chordStepLabel.textContent = `✦ All ${state.totalSteps} Chords Mastered`;
      this.chordNotesTrack.replaceChildren();
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'btn-replay-progression';
      btn.className = 'chord-replay-btn font-mono';
      btn.textContent = 'Replay Chords';
      this._on(btn, 'click', () => this.musicManager?.resetProgression());
      this.chordNotesTrack.appendChild(btn);
      return;
    }

    const step = state.activeStep;
    if (!step) return;
    this.chordStepLabel.textContent = `Chord ${state.currentStepIndex + 1}/${state.totalSteps} · ${step.name}`;
    this.chordNotesTrack.replaceChildren();

    step.notes.forEach((note, idx) => {
      const pip = document.createElement('span');
      pip.className = 'chord-note-pip';
      if (idx < state.matchedCount) {
        pip.classList.add('is-struck');
        pip.textContent = `✓ ${note}`;
      } else {
        if (idx === state.matchedCount) pip.classList.add('is-next');
        pip.textContent = note;
      }
      this.chordNotesTrack.appendChild(pip);
    });
  }

  _updateGateHUD(snap) {
    if (!this.gateStatusBadge || !snap) return;
    this.gateStatusBadge.classList.toggle('is-unlocking', snap.state === 'unlocking');
    this.gateStatusBadge.classList.toggle('is-open', snap.state === 'open');

    if (snap.state === 'open') {
      this.gateStatusBadge.textContent =
        snap.mode === 'dual' ? '✦ Twin Sanctuary Open' : `✦ ${snap.title} Open`;
    } else if (snap.state === 'unlocking') {
      this.gateStatusBadge.textContent = `✦ Unlocking ${snap.title}…`;
    } else if (snap.sync?.syncRequired && !snap.sync?.synchronized) {
      this.gateStatusBadge.textContent = `Sync Rails: U ${snap.sync.upperCount}/2 · L ${snap.sync.lowerCount}/2`;
    } else if (snap.mode === 'dual') {
      this.gateStatusBadge.textContent = `Twin Gates: ${snap.unlockedSeals}/${snap.requiredSeals} Synced`;
    } else {
      this.gateStatusBadge.textContent = `Gate: Sealed (${snap.unlockedSeals}/${snap.requiredSeals})`;
    }
  }

  _updateStormPressureHUD(payload) {
    if (!this.stormTimerBadge || !payload) return;
    if (!payload.active) {
      this.stormTimerBadge.hidden = true;
      this.stormTimerBadge.classList.remove('is-warning', 'is-critical');
      return;
    }
    this.stormTimerBadge.hidden = false;
    this.stormTimerBadge.textContent = `Storm: ${payload.formatted}`;
    this.stormTimerBadge.classList.toggle('is-warning', payload.urgency === 'warning');
    this.stormTimerBadge.classList.toggle('is-critical', payload.urgency === 'critical');
  }

  _showOverrunOverlay(payload) {
    if (!this.overrunOverlay || !payload) return;
    const title = document.querySelector('#overrun-title');
    const subtitle = document.querySelector('#overrun-subtitle');
    const scoreEl = document.querySelector('#gameover-score');
    const chordsEl = document.querySelector('#gameover-chords');
    if (title) title.textContent = payload.title;
    if (subtitle) subtitle.textContent = payload.subtitle;
    if (scoreEl) {
      scoreEl.textContent =
        payload.stats?.scoreText || (this.scoreManager ? this.scoreManager.formatScore(this.scoreManager.score) : '0');
    }
    if (chordsEl) {
      chordsEl.textContent = payload.stats?.chordsText || '0 / 4';
    }

    if (this.tutorialGuideBar) {
      this.tutorialGuideBar.hidden = true;
    }
    this._syncInstructionsButton();
    this.gameStateManager?.triggerGameOver({ wingId: payload.wingId });
    this.transitionManager?.setAccent?.('amber');
    this._cinematicPulse('starlight-veil', 'amber');
    this._setOverlayVisible(this.overrunOverlay, true);
    if (this.interactionManager) {
      this.interactionManager.setEnabled(false);
    }
    this.audioEngine?.setChamberAmbient?.(false);
    this._setSpecimenFeedback('\u2623 Game Over: Sanctuary overrun by spores \u00B7 Click Restart Chapter!', 'invalid');
  }

  _updateSporeHUD(metrics) {
    if (!metrics) return;
    const pct = Math.max(0, Math.min(100, Number(metrics.contaminationPct || 0)));

    if (this.hudContaminationCard) {
      this.hudContaminationCard.classList.toggle('is-telegraph', metrics.status === 'telegraph');
      this.hudContaminationCard.classList.toggle('is-active', metrics.status === 'active');
      this.hudContaminationCard.classList.toggle('is-infected', metrics.status === 'infected');
    }
    if (this.hudSporePct) {
      this.hudSporePct.textContent = `${pct}%`;
    }
    if (this.hudSporeMeterFill) {
      this.hudSporeMeterFill.style.width = `${pct}%`;
    }

    if (!this.sporeStatusBadge) return;
    this.sporeStatusBadge.classList.toggle('is-telegraph', metrics.status === 'telegraph');
    this.sporeStatusBadge.classList.toggle('is-active', metrics.status === 'active');
    this.sporeStatusBadge.classList.toggle('is-infected', metrics.status === 'infected');

    if (metrics.status === 'infected') {
      this.sporeStatusBadge.textContent = `☣ ${metrics.contaminatedNames.join(', ')}`;
    } else if (metrics.status === 'active') {
      this.sporeStatusBadge.textContent = `Drift (${metrics.cloudCount})`;
    } else if (metrics.status === 'telegraph') {
      this.sporeStatusBadge.textContent = '⚠ Forming';
    } else {
      this.sporeStatusBadge.textContent = 'Air: Clear';
    }
  }

  _updateScoreAndComboHUD(snap) {
    if (!snap) return;
    if (this.hudScoreValue) {
      this.hudScoreValue.textContent = snap.formattedScore;
    }
    if (this.hudScoreDelta && snap.eventType === 'scored' && snap.lastDelta > 0) {
      this.hudScoreDelta.textContent = `+${snap.lastDelta}`;
      this.hudScoreDelta.classList.add('is-visible');
      if (this._scoreDeltaTimer) clearTimeout(this._scoreDeltaTimer);
      this._scoreDeltaTimer = setTimeout(() => {
        this.hudScoreDelta?.classList.remove('is-visible');
      }, 950);
    }

    if (this.hudComboBadge) {
      const hasStreak = snap.combo > 0;
      this.hudComboBadge.classList.toggle('is-active', hasStreak);
      if (this.hudComboMult) {
        this.hudComboMult.textContent = `×${snap.multiplier}`;
      }
      if (this.hudComboText) {
        this.hudComboText.textContent = hasStreak
          ? `${snap.combo} · ${snap.comboLabel}`
          : snap.lastReason && snap.lastDelta === 0 && snap.eventType === 'combo-broken'
          ? snap.lastReason
          : 'Steady';
      }
      if (this.hudComboBar) {
        const w = Math.round((snap.comboTimerRatio || 0) * 100);
        this.hudComboBar.style.width = `${w}%`;
      }
    }
  }

  _updateTimerHUD(payload) {
    if (!payload) return;
    if (this.hudTimerLabel) {
      this.hudTimerLabel.textContent = payload.clockMode === 'countdown' ? 'Storm' : 'Time';
    }
    if (this.hudTimerValue) {
      this.hudTimerValue.textContent = payload.displayTime || '0:00';
    }
    if (this.hudTimerPill) {
      this.hudTimerPill.classList.toggle('is-warning', payload.urgency === 'warning');
      this.hudTimerPill.classList.toggle('is-critical', payload.urgency === 'critical');
    }
  }

  _setSoundPopoverOpen(open) {
    if (!this.soundPopover) return;
    const shouldOpen = Boolean(open);
    if (shouldOpen && this.hudExpanded) {
      this._setHudExpanded(false);
    }
    this.soundPopover.hidden = !shouldOpen;
    if (this.soundPopoverBtn) {
      this.soundPopoverBtn.setAttribute('aria-expanded', String(shouldOpen));
    }
  }

  _toggleSoundPopover() {
    if (!this.soundPopover) return;
    this._setSoundPopoverOpen(this.soundPopover.hidden);
  }

  _setOverlayVisible(overlay, visible) {
    if (!overlay) return;
    if (!this._overlayTimers) this._overlayTimers = new WeakMap();
    const prevTimer = this._overlayTimers.get(overlay);
    if (prevTimer) {
      clearTimeout(prevTimer);
      this._overlayTimers.delete(overlay);
    }

    if (visible) {
      overlay.hidden = false;
      overlay.setAttribute('aria-hidden', 'false');
      overlay.classList.remove('is-leaving');
      overlay.classList.add('is-entering');
      void overlay.offsetWidth;
      const activate = () => {
        overlay.classList.add('is-visible');
        overlay.classList.remove('is-entering');
      };
      if (typeof globalThis.requestAnimationFrame === 'function') {
        globalThis.requestAnimationFrame(activate);
      } else {
        activate();
      }
      return;
    }

    if (overlay.hidden) return;
    const prefersReduced =
      typeof globalThis.requestAnimationFrame !== 'function' ||
      (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    const finish = () => {
      overlay.hidden = true;
      overlay.setAttribute('aria-hidden', 'true');
      overlay.classList.remove('is-leaving', 'is-visible', 'is-entering');
    };
    if (prefersReduced) {
      finish();
      return;
    }
    overlay.classList.add('is-leaving');
    overlay.classList.remove('is-visible', 'is-entering');
    const timer = setTimeout(() => {
      this._overlayTimers.delete(overlay);
      finish();
    }, 280);
    this._overlayTimers.set(overlay, timer);
  }

  _cinematicPulse(style = 'gold-veil', accent) {
    try {
      if (!this.transitionManager || this.transitionManager.isActive || typeof this.transitionManager.pulse !== 'function') {
        return;
      }
      const a = accent || (this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald');
      void this.transitionManager.pulse({ style, accent: a, durationOut: 0.18, durationIn: 0.36 });
    } catch (_) {
      // Transition polish never interrupts gameplay flow
    }
  }

  _showIntroOverlay(info) {
    if (!this.introOverlay || !info) {
      this.levelDirector?.dismissIntro();
      return;
    }
    const eyebrow = document.querySelector('#intro-eyebrow');
    const title = document.querySelector('#intro-title');
    const story = document.querySelector('#intro-story');
    if (eyebrow) eyebrow.textContent = info.eyebrow;
    if (title) title.textContent = info.title;
    if (story) story.textContent = info.story;

    this.gameStateManager?.beginLevelIntro({ wingId: info.wingId });
    this.transitionManager?.setAccent?.(this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald');
    this._setHudExpanded(false);
    this._setOverlayVisible(this.introOverlay, true);
    this._syncInstructionsButton();
    if (this.interactionManager) {
      this.interactionManager.setEnabled(false);
    }
    const startBtn = document.querySelector('#btn-start-chapter');
    if (startBtn && typeof startBtn.focus === 'function') {
      startBtn.focus();
    }
  }

  _startChapterFromIntro() {
    if (this._introStarting) return;
    this._introStarting = true;
    try {
      if (this.audioEngine) {
        this.audioEngine.unlock();
      }
      const accent = this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald';
      this._cinematicPulse('gold-veil', accent);
      this._setOverlayVisible(this.introOverlay, false);
      this.levelDirector?.dismissIntro();
      this._syncInstructionsButton();
    } finally {
      this._introStarting = false;
    }
  }

  _updateTutorialGuideHUD(payload) {
    if (!this.tutorialGuideBar) return;
    if (!payload || !payload.visible || !payload.step) {
      this.tutorialGuideBar.hidden = true;
      this._syncInstructionsButton();
      return;
    }
    this.tutorialGuideBar.hidden = false;
    if (this.tutorialStepBadge) {
      this.tutorialStepBadge.textContent = `Guide ${payload.step.stepNumber}/${payload.step.totalSteps}`;
    }
    if (this.tutorialStepText) {
      this.tutorialStepText.textContent = payload.step.instruction;
    }
    this._syncInstructionsButton();
  }

  _showCompletionOverlay(payload) {
    if (!this.completeOverlay || !payload) return;
    const title = document.querySelector('#complete-title');
    const subtitle = document.querySelector('#complete-subtitle');
    const scoreEl = document.querySelector('#stat-final-score');
    const chordsEl = document.querySelector('#stat-chords-mastered');
    const railsEl = document.querySelector('#stat-rails-aligned');
    const timeEl = document.querySelector('#stat-clear-time');

    if (title) title.textContent = payload.title;
    if (subtitle) subtitle.textContent = payload.subtitle;

    const currentScore = this.scoreManager?.score ?? 0;
    const elapsedSec = payload?.stats?.elapsedSec ?? null;
    // Final wing completion emits both level:completed and level:victory; record final wing once in _showVictoryOverlay.
    const record = !payload.isFinalVictory
      ? this.scoreManager?.recordLevelCompletion?.({
          wingId: payload.wingId,
          score: currentScore,
          timeSec: elapsedSec,
          maxCombo: this.scoreManager?.maxCombo ?? 0,
        })?.record
      : this.scoreManager?.getWingRecord?.(payload.wingId);

    if (scoreEl) {
      const scoreText = this.scoreManager ? this.scoreManager.formatScore(currentScore) : '0';
      const bestText = this.scoreManager ? this.scoreManager.formatScore(record?.highScore ?? currentScore) : scoreText;
      scoreEl.textContent = scoreText;
      scoreEl.title = `Best: ${bestText}`;
    }
    if (chordsEl) chordsEl.textContent = payload.stats.chordsText;
    if (railsEl) railsEl.textContent = payload.stats.railsText;
    if (timeEl) {
      const clear = payload.stats.timeText || '0:00';
      const best = this.scoreManager?.formatTime?.(record?.bestTimeSec);
      timeEl.textContent = best && best !== '\u2014' ? `${clear} (Best ${best})` : clear;
    }

    const nextBtn = document.querySelector('#btn-next-wing');
    if (nextBtn) {
      nextBtn.hidden = payload.wingId === 'wing-2';
    }

    if (this.tutorialGuideBar) {
      this.tutorialGuideBar.hidden = true;
    }
    this._syncInstructionsButton();
    if (!payload.isFinalVictory) {
      this.gameStateManager?.completeLevel({ wingId: payload.wingId });
      this.transitionManager?.setAccent?.(this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald');
      this._cinematicPulse('gold-veil');
      this._setOverlayVisible(this.completeOverlay, true);
      this._refreshLevelCardsProgress?.();
    }
  }

  _showVictoryOverlay(payload) {
    if (!payload) return;
    this._setOverlayVisible(this.completeOverlay, false);
    if (!this.victoryOverlay) return;

    const eyebrow = document.querySelector('#victory-eyebrow');
    const title = document.querySelector('#victory-title');
    const subtitle = document.querySelector('#victory-subtitle');
    const scoreEl = document.querySelector('#victory-score');
    const bestEl = document.querySelector('#victory-best-score');
    const comboEl = document.querySelector('#victory-max-combo');
    const timeEl = document.querySelector('#victory-time');

    if (eyebrow) eyebrow.textContent = payload.eyebrow;
    if (title) title.textContent = payload.title;
    if (subtitle) subtitle.textContent = payload.subtitle;

    const currentScore = this.scoreManager?.score ?? 0;
    const elapsedSec = payload?.stats?.elapsedSec ?? null;
    const record = this.scoreManager?.recordLevelCompletion?.({
      wingId: payload.wingId,
      score: currentScore,
      timeSec: elapsedSec,
      maxCombo: this.scoreManager?.maxCombo ?? 0,
    })?.record || this.scoreManager?.getWingRecord?.(payload.wingId);

    if (scoreEl) scoreEl.textContent = this.scoreManager ? this.scoreManager.formatScore(currentScore) : '0';
    if (bestEl) {
      const best = record?.highScore ?? (this.scoreManager ? this.scoreManager.getHighScore(payload.wingId) : 0);
      bestEl.textContent = this.scoreManager ? this.scoreManager.formatScore(best) : String(best || 0);
    }
    if (comboEl) {
      comboEl.textContent = `${Math.max(this.scoreManager?.maxCombo || 0, record?.bestCombo || 0)} Streak`;
    }
    if (timeEl) {
      const clear = payload.stats?.timeText || '0:00';
      const bestT = this.scoreManager?.formatTime?.(record?.bestTimeSec);
      timeEl.textContent = bestT && bestT !== '\u2014' ? `${clear} (Best ${bestT})` : clear;
    }

    if (this.tutorialGuideBar) this.tutorialGuideBar.hidden = true;
    this.gameStateManager?.achieveVictory({ wingId: payload.wingId });
    this.transitionManager?.setAccent?.(this.getSelectedLevel()?.accent === 'amber' ? 'amber' : 'emerald');
    this._cinematicPulse('starlight-veil');
    this._setOverlayVisible(this.victoryOverlay, true);
    if (this.interactionManager) this.interactionManager.setEnabled(false);
    this._refreshLevelCardsProgress?.();
    this._setSpecimenFeedback('\u2726 Grand Symphony Restored \u00B7 Every Conservatory Wing Awakened!', 'valid');
  }

  _hideLevelOverlays() {
    this._setSoundPopoverOpen(false);
    for (const overlay of [this.introOverlay, this.completeOverlay, this.victoryOverlay, this.overrunOverlay]) {
      if (!overlay) continue;
      if (this._overlayTimers?.has(overlay)) {
        clearTimeout(this._overlayTimers.get(overlay));
        this._overlayTimers.delete(overlay);
      }
      overlay.hidden = true;
      overlay.setAttribute('aria-hidden', 'true');
      overlay.classList.remove('is-leaving', 'is-visible', 'is-entering');
    }
    if (this.tutorialGuideBar) {
      this.tutorialGuideBar.hidden = true;
    }
    this._syncInstructionsButton();
  }

  _stayInFreeplay() {
    this._hideLevelOverlays();
    this.levelDirector?.dismissCompletionModal();
    this.gameStateManager?.enterFreeplay({ wingId: this.getSelectedLevel().id });
    this.interactionManager?.setEnabled(true);
    this._setSpecimenFeedback('Sanctuary restored · Explore and harmonize freely!', 'valid');
  }

  /**
   * Immediately restart the active wing (usable from Pause, Game Over, or HUD).
   * @param {{ showIntro?: boolean }} [options]
   */
  restartActiveLevel({ showIntro = false } = {}) {
    if (this.isPaused) {
      this.isPaused = false;
      if (this.pauseOverlay) {
        this.pauseOverlay.hidden = true;
        this.pauseOverlay.setAttribute('aria-hidden', 'true');
      }
      this.canvasEngine?.resume();
      this._syncInputContext({ paused: false });
      if (this.audioEngine && this.currentView === 'chamber') {
        this.audioEngine.setChamberAmbient(true, this.getSelectedLevel().id);
      }
    }
    this._replayActiveLevel({ showIntro });
  }

  /**
   * Restart the full conservatory campaign from Chapter I introduction.
   */
  async restartCampaignFromBeginning() {
    this._hideLevelOverlays({ immediate: true });
    this.selectLevel('wing-1');
    await this.enterConservatory();
  }

  _replayActiveLevel({ showIntro = false } = {}) {
    this._hideLevelOverlays({ immediate: true });
    const wingId = this.getSelectedLevel().id;
    this.audioEngine?.unlock?.();
    this.collisionSystem?.reset?.();
    this.chargeSystem?.setHighlightedCharge?.(null);
    this.carillonManager?.loadWing(wingId);
    this.gateManager?.loadWing(wingId);
    this.musicManager?.loadWing(wingId);
    this.sporeManager?.loadWing(wingId);
    this.flowerShowcase?.activateWithBloom();
    this.interactionManager?.clearEffects?.();
    this.interactionManager?.setTargets(this.flowerShowcase?.flowers || this.carillonManager?.nodes || []);
    this.interactionManager?.setEnabled(!showIntro);
    const resonateBtn = document.querySelector('#btn-resonate-all');
    if (resonateBtn) resonateBtn.textContent = 'Resonate (R)';
    this.scoreManager?.resetForWing(wingId);
    this.levelDirector?.startLevel(wingId, { skipIntro: !showIntro });
    this._lastAlignedRailCount = this.chargeSystem?.metrics?.alignedCount || 0;
    this._syncBackgroundMusic();
    if (this.chargeSystem) this._updateResonanceHUD(this.chargeSystem.metrics);
    if (this.musicManager) this._updateChordProgressionHUD(this.musicManager.getProgressionState());
    if (this.gateManager) this._updateGateHUD(this.gateManager.getStatusSnapshot());
    if (this.sporeManager) this._updateSporeHUD(this.sporeManager.metrics);
  }

  async _advanceToNextWing() {
    this._hideLevelOverlays({ immediate: true });
    this.selectLevel('wing-2');
    await this.enterConservatory();
  }

  /**
   * Update Chamber footer feedback message with valid/invalid visual tone.
   * @param {string} text
   * @param {'valid' | 'invalid' | null} tone
   */
  _setSpecimenFeedback(text, tone) {
    if (!this.specimenStatus) return;
    this.specimenStatus.textContent = text;
    this.specimenStatus.classList.toggle('is-valid', tone === 'valid');
    this.specimenStatus.classList.toggle('is-invalid', tone === 'invalid');
  }

  /**
   * Briefly flash a confirmation label when user adjusts settings.
   */
  _flashSavedNote() {
    if (!this.savedNote) return;
    this.savedNote.classList.add('is-visible');
    if (this._savedTimer) clearTimeout(this._savedTimer);
    this._savedTimer = setTimeout(() => {
      this.savedNote.classList.remove('is-visible');
    }, 1600);
  }

  /**
   * Attach an event listener and record cleanup callback.
   */
  _on(target, eventName, handler) {
    target.addEventListener(eventName, handler);
    this._cleanups.push(() => target.removeEventListener(eventName, handler));
  }

  /**
   * Detach all listeners and timers cleanly.
   */
  destroy() {
    if (this._savedTimer) {
      clearTimeout(this._savedTimer);
      this._savedTimer = null;
    }
    if (this._inputFlashTimer) {
      clearTimeout(this._inputFlashTimer);
      this._inputFlashTimer = null;
    }
    if (this._scoreDeltaTimer) {
      clearTimeout(this._scoreDeltaTimer);
      this._scoreDeltaTimer = null;
    }
    for (const cleanup of this._cleanups) {
      cleanup();
    }
    this._cleanups = [];
  }
}
