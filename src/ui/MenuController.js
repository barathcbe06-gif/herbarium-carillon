import { requireElement } from '../utils/dom.js';

/**
 * Orchestrates the Luxury Main Menu, Chamber preview transition, Level Selection,
 * How-to-Play guide, and live Settings synchronization.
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

    this.currentView = 'menu'; // 'menu' | 'chamber'
    this.activeModalId = null;
    this.selectedLevelId = config.LEVELS[0].id;

    this._lastFocusBeforeModal = null;
    this._savedTimer = null;
    this._cleanups = [];
  }

  /**
   * Bind DOM controls, populate level cards, and apply saved settings.
   */
  init() {
    this.stageEl = requireElement('#stage-root');
    this.menuScreen = requireElement('#main-menu-screen');
    this.chamberScreen = requireElement('#chamber-screen');

    this.activeWingLabel = requireElement('#active-wing-label');
    this.chamberEyebrow = requireElement('#chamber-wing-eyebrow');
    this.chamberTitle = requireElement('#chamber-wing-title');
    this.chamberDesc = requireElement('#chamber-wing-desc');
    this.specimenStatus = document.querySelector('#chamber-specimen-status');
    this.levelCardsContainer = requireElement('#level-cards-container');

    this._renderLevelCards();
    this._syncLevelUI();
    this._bindButtons();
    this._bindModals();
    this._bindSettingsControls();
    this._bindPointerInteractions();

    const unsubscribeSettings = this.eventBus.on('settings:change', (settings) => {
      this._applySettings(settings);
    });
    this._cleanups.push(unsubscribeSettings);

    this._applySettings(this.settingsStore.get());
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
    this.eventBus.emit('level:select', this.getSelectedLevel());
  }

  /**
   * Open an accessible conservatory modal by DOM id.
   * @param {string} modalId
   */
  openModal(modalId) {
    const target = document.getElementById(modalId);
    if (!target) return;

    if (this.activeModalId && this.activeModalId !== modalId) {
      this.closeModal(false);
    }

    this._lastFocusBeforeModal = document.activeElement;
    this.activeModalId = modalId;
    target.classList.add('is-open');
    target.setAttribute('aria-hidden', 'false');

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
   * Smoothly transition from Main Menu (or Modal) into the selected Conservatory Chamber.
   * @returns {Promise<void>}
   */
  async enterConservatory() {
    if (this.transitionManager.isActive) return;
    this.closeModal(false);

    const level = this.getSelectedLevel();
    const { logicalWidth: w, logicalHeight: h } = this.config.VIEWPORT;
    this.particleSystem.burst(w * 0.68, h * 0.5, 24, 'spark');
    this.menuArtwork.triggerPulse(1);

    await this.transitionManager.play({
      style: 'iris-bloom',
      onMidpoint: () => {
        this._switchScreen('chamber');
        this.menuArtwork.setFocalPoint(0.5, 0.48);
        if (this.canvasEngine && this.flowerShowcase) {
          this.canvasEngine.setLayerEnabled('menu-floral-sanctuary', false);
          this.canvasEngine.setLayerEnabled('flower-specimen-showcase', true);
          this.flowerShowcase.activateWithBloom();
          if (this.interactionManager) {
            this.interactionManager.setTargets(this.flowerShowcase.flowers);
            this.interactionManager.setEnabled(true);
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
    if (this.transitionManager.isActive || this.currentView === 'menu') return;
    this.closeModal(false);

    await this.transitionManager.play({
      style: 'emerald-curtain',
      onMidpoint: () => {
        this._switchScreen('menu');
        this.menuArtwork.setFocalPoint(0.69, 0.5);
        if (this.interactionManager) {
          this.interactionManager.setEnabled(false);
        }
        if (this.canvasEngine && this.flowerShowcase) {
          this.flowerShowcase.deactivate();
          this.canvasEngine.setLayerEnabled('flower-specimen-showcase', false);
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
   * Synchronize selected wing indicators across Menu chip, Level cards, and Chamber header.
   */
  _syncLevelUI() {
    const level = this.getSelectedLevel();
    this.activeWingLabel.textContent = `Wing ${level.roman} · ${level.title}`;
    this.chamberEyebrow.textContent = `Conservatory ${level.roman} · ${level.difficulty}`;
    this.chamberTitle.textContent = level.title;
    this.chamberDesc.textContent = level.description;
    this.menuArtwork.setAccent(level.accent);
    if (this.conservatoryRenderer) {
      this.conservatoryRenderer.setAccent(level.accent);
    }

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
   * Wire primary Main Menu and Chamber button click & hover behaviors.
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
    const bloomAllBtn = document.querySelector('#btn-bloom-all');
    const resonateBtn = document.querySelector('#btn-resonate-all');
    const modeBtn = document.querySelector('#btn-interaction-mode');

    this._on(playBtn, 'click', () => this.enterConservatory());
    this._on(playBtn, 'pointerenter', () => this.menuArtwork.triggerPulse(0.55));
    this._on(levelsBtn, 'click', () => this.openModal('modal-levels'));
    this._on(activeWingChip, 'click', () => this.openModal('modal-levels'));
    this._on(howBtn, 'click', () => this.openModal('modal-how-to-play'));
    this._on(settingsBtn, 'click', () => this.openModal('modal-settings'));
    this._on(launchLevelBtn, 'click', () => this.enterConservatory());
    this._on(chamberLevelsBtn, 'click', () => this.openModal('modal-levels'));
    this._on(backMenuBtn, 'click', () => this.returnToMainMenu());

    if (modeBtn && this.interactionManager) {
      this._on(modeBtn, 'click', () => {
        const nextMode = this.interactionManager.mode === 'free' ? 'polarity-pair' : 'free';
        this.interactionManager.setMode(nextMode);
        modeBtn.textContent = nextMode === 'free' ? 'Mode: Free Strike' : 'Mode: Polarity Pair';
        this._setSpecimenFeedback(
          nextMode === 'free'
            ? 'Free Strike Mode · Click any flower to select & chime'
            : 'Polarity Pair Mode · Pair opposing charges (+/−) or spot conflicts (+/+)',
          null
        );
      });
    }

    if (bloomAllBtn) {
      this._on(bloomAllBtn, 'click', () => {
        if (!this.flowerShowcase) return;
        this.flowerShowcase.activateWithBloom();
        this._setSpecimenFeedback('Blooming sequence triggered across all 4 botanical species', null);
      });
    }

    if (resonateBtn) {
      this._on(resonateBtn, 'click', () => {
        if (!this.flowerShowcase) return;
        const active = this.flowerShowcase.toggleResonance();
        resonateBtn.textContent = active ? 'Stop Resonance' : 'Resonate';
        this._setSpecimenFeedback(
          active
            ? 'Harmonic resonance aura active across all 4 flowers'
            : 'Flowers settled into gentle idle breathing',
          null
        );
      });
    }
  }

  /**
   * Bind modal dismiss triggers (close buttons, backdrop click, Escape shortcut).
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

    this._on(document, 'keydown', (event) => {
      if (event.key === 'Escape') {
        if (this.activeModalId) {
          this.closeModal();
        } else if (this.currentView === 'chamber') {
          this.returnToMainMenu();
        }
        return;
      }

      if (this.currentView === 'chamber' && !this.activeModalId && this.interactionManager) {
        const keyOutcome = this.interactionManager.handleKeyDown(event.key);
        if (keyOutcome.handled && keyOutcome.result) {
          const { valid, message } = keyOutcome.result;
          this._setSpecimenFeedback(message, valid ? 'valid' : 'invalid');
        }
      }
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
    this.calmToggle = requireElement('#setting-calm-motion');
    this.resetBtn = requireElement('#btn-reset-settings');
    this.savedNote = requireElement('#settings-saved-note');

    const bindSlider = (slider, key) => {
      this._on(slider, 'input', () => {
        this.settingsStore.update({ [key]: Number(slider.value) });
        this._flashSavedNote();
      });
    };

    bindSlider(this.masterSlider, 'masterVolume');
    bindSlider(this.musicSlider, 'musicVolume');
    bindSlider(this.sfxSlider, 'sfxVolume');

    this._on(this.qualityGroup, 'click', (event) => {
      const btn = event.target.closest('[data-tier]');
      if (!btn) return;
      this.settingsStore.update({ qualityTier: btn.dataset.tier });
      this._flashSavedNote();
    });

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

  /**
   * Add gentle cursor parallax and conservatory backdrop pollen bursts.
   */
  _bindPointerInteractions() {
    this._on(this.stageEl, 'pointermove', (event) => {
      const rect = this.stageEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      this.menuArtwork.setPointerParallax(nx, ny);
      if (this.conservatoryRenderer) {
        this.conservatoryRenderer.setPointerParallax(nx, ny);
      }
      if (this.currentView === 'chamber' && this.interactionManager && !this.activeModalId) {
        const pt = this.viewportManager.toLogical(event.clientX, event.clientY);
        const hovered = this.interactionManager.handlePointerMove(pt.x, pt.y);
        if (this.stageEl.style) {
          this.stageEl.style.cursor = hovered ? 'pointer' : '';
        }
      }
    });

    this._on(this.stageEl, 'pointerdown', (event) => {
      if (this.activeModalId) return;
      if (event.target.closest('button, input, .glass-panel, .menu-sanctuary')) return;
      const pt = this.viewportManager.toLogical(event.clientX, event.clientY);
      if (this.currentView === 'chamber' && this.interactionManager) {
        const outcome = this.interactionManager.handlePointerDown(pt.x, pt.y);
        if (outcome.message) {
          const tone = outcome.action === 'background-tap' ? null : outcome.valid ? 'valid' : 'invalid';
          this._setSpecimenFeedback(outcome.message, tone);
        }
        return;
      }
      this.particleSystem.burst(pt.x, pt.y, 14, 'spark');
      this.menuArtwork.triggerPulse(0.6);
    });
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

    const tierButtons = this.qualityGroup.querySelectorAll('[data-tier]');
    for (const btn of tierButtons) {
      const active = btn.dataset.tier === settings.qualityTier;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }

    this.calmToggle.setAttribute('aria-checked', String(settings.calmMotion));
    document.documentElement.dataset.calmMotion = String(settings.calmMotion);

    this.performanceManager.setTier(settings.qualityTier);
    this.menuArtwork.setCalmMotion(settings.calmMotion);
    if (this.backgroundRenderer) {
      this.backgroundRenderer.setCalmMotion(settings.calmMotion);
    }
    if (this.conservatoryRenderer) {
      this.conservatoryRenderer.setCalmMotion(settings.calmMotion);
    }
    if (this.flowerShowcase) {
      this.flowerShowcase.setCalmMotion(settings.calmMotion);
    }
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
    for (const cleanup of this._cleanups) {
      cleanup();
    }
    this._cleanups = [];
  }
}

