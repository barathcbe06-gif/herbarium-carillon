/**
 * Unified keyboard & mouse input manager providing canonical shortcut routing,
 * key-repeat rejection, per-action debounce, state gating (modal/pause/transition),
 * blur cleanup, and visual input event emission across all conservatory levels.
 */
export class InputManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('./ViewportManager.js').ViewportManager} deps.viewportManager
   * @param {HTMLElement} deps.stageElement
   */
  constructor({ config, eventBus, viewportManager, stageElement }) {
    this.config = config;
    this.eventBus = eventBus;
    this.viewportManager = viewportManager;
    this.stageElement = stageElement;

    /** @type {Set<string>} */
    this.heldKeys = new Set();
    /** @type {Map<string, number>} */
    this._actionTimestamps = new Map();
    /** @type {Map<string, Function>} */
    this._handlers = new Map();

    this.context = {
      screen: 'menu', // 'menu' | 'chamber'
      paused: false,
      modalOpen: false,
      transitionActive: false,
    };

    this._cleanups = [];
    this._codeActionMap = this._buildCodeMap();
  }

  /**
   * Attach DOM keyboard, pointer, blur, and visibility listeners cleanly.
   */
  init() {
    this._on(document, 'keydown', (event) => this.handleKeyDown(event));
    this._on(document, 'keyup', (event) => this.handleKeyUp(event));
    this._on(this.stageElement, 'pointermove', (event) => this.handlePointerMove(event), { passive: true });
    this._on(this.stageElement, 'pointerdown', (event) => this.handlePointerDown(event), { passive: true });
    this._on(document, 'pointerup', (event) => this.handlePointerUp(event), { passive: true });
    this._on(document, 'pointercancel', () => this.handlePointerCancel(), { passive: true });
    this._on(this.stageElement, 'pointerleave', () => this.handlePointerLeave(), { passive: true });
    this._on(window, 'blur', () => this.resetHeldState('window-blur'));
    this._on(document, 'visibilitychange', () => {
      if (document.hidden) this.resetHeldState('tab-hidden');
    });
  }

  /**
   * Synchronize input gating state (screen, pause, modal, transition lock).
   * @param {Partial<typeof this.context>} patch
   */
  setContext(patch) {
    Object.assign(this.context, patch);
  }

  /**
   * Register a handler callback for a canonical input action name.
   * @param {string} actionName
   * @param {(payload: Object) => any} handler
   */
  onAction(actionName, handler) {
    this._handlers.set(actionName, handler);
  }

  /**
   * Clear held keys and emit reset notification when focus leaves the stage.
   * @param {string} [reason='manual']
   */
  resetHeldState(reason = 'manual') {
    this.heldKeys.clear();
    this.eventBus.emit('input:reset', { reason });
  }

  /**
   * Validate and dispatch keyboard events with repeat blocking & debounce.
   * @param {KeyboardEvent} event
   * @returns {{ accepted: boolean, reason?: string, action?: string }}
   */
  handleKeyDown(event) {
    const code = event.code || this._fallbackCodeFromKey(event.key);
    const inputCfg = this.config.INPUT;

    // Ignore shortcut combinations (Ctrl+R, Alt+Tab, Cmd+C, etc.)
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return { accepted: false, reason: 'modifier-held' };
    }

    // Ignore inputs while user is typing inside form controls other than Escape
    if (this._isEditableTarget(event.target) && code !== 'Escape') {
      return { accepted: false, reason: 'editable-target' };
    }

    // 1. Prevent unwanted auto-repeat spam while a key is held down
    if (inputCfg.ignoreKeyRepeat && (event.repeat || this.heldKeys.has(code))) {
      if (typeof event.preventDefault === 'function' && this._codeActionMap.has(code)) {
        event.preventDefault();
      }
      this.eventBus.emit('input:blocked', {
        source: 'keyboard',
        code,
        keyLabel: this._formatKeyLabel(code),
        reason: 'repeat-ignored',
      });
      return { accepted: false, reason: 'repeat-ignored' };
    }

    this.heldKeys.add(code);

    // 2. Ignore input during active screen transitions
    if (this.context.transitionActive) {
      this.eventBus.emit('input:blocked', {
        source: 'keyboard',
        code,
        keyLabel: this._formatKeyLabel(code),
        reason: 'transition-active',
      });
      return { accepted: false, reason: 'transition-active' };
    }

    const mapping = this._codeActionMap.get(code);
    if (!mapping) {
      return { accepted: false, reason: 'unmapped' };
    }

    // Prevent browser Tab focus jumps / Space page scrolls when mapped in chamber
    if (this.context.screen === 'chamber' && !this.context.modalOpen && typeof event.preventDefault === 'function') {
      if (code === 'Space' || code === 'Tab' || code.startsWith('Arrow')) {
        event.preventDefault();
      }
    }

    // 3. Modal gating: only Escape closes an open modal cleanly
    if (this.context.modalOpen) {
      if (code === 'Escape') {
        return this._dispatch('close-modal', { source: 'keyboard', code, keyLabel: 'ESC' }, inputCfg.pauseDebounceMs);
      }
      return { accepted: false, reason: 'modal-open' };
    }

    // 4. Main Menu gating: allow Controls shortcut ('KeyH') and Mute ('KeyM') cleanly
    if (this.context.screen !== 'chamber') {
      if (mapping.action === 'open-controls' || mapping.action === 'toggle-mute') {
        return this._dispatch(
          mapping.action,
          { source: 'keyboard', code, keyLabel: this._formatKeyLabel(code) },
          inputCfg.keyboardActionDebounceMs
        );
      }
      return { accepted: false, reason: 'not-in-chamber' };
    }

    // 5. Pause gating: allow pause toggle, controls, or mute toggle
    if (this.context.paused) {
      if (
        mapping.action === 'toggle-pause' ||
        mapping.action === 'open-controls' ||
        mapping.action === 'toggle-mute'
      ) {
        const debounce = mapping.action === 'toggle-pause' ? inputCfg.pauseDebounceMs : inputCfg.keyboardActionDebounceMs;
        return this._dispatch(
          mapping.action,
          { source: 'keyboard', code, keyLabel: this._formatKeyLabel(code), ...mapping.meta },
          debounce
        );
      }
      this.eventBus.emit('input:blocked', {
        source: 'keyboard',
        code,
        keyLabel: this._formatKeyLabel(code),
        reason: 'paused',
      });
      return { accepted: false, reason: 'paused' };
    }

    // 6. Dispatch valid Chamber keyboard command with action-appropriate debounce
    const debounce =
      mapping.action === 'toggle-pause' ? inputCfg.pauseDebounceMs : inputCfg.keyboardActionDebounceMs;

    return this._dispatch(
      mapping.action,
      {
        source: 'keyboard',
        code,
        keyLabel: this._formatKeyLabel(code),
        ...mapping.meta,
      },
      debounce
    );
  }

  /**
   * Release held key tracking on keyup.
   * @param {KeyboardEvent} event
   */
  handleKeyUp(event) {
    const code = event.code || this._fallbackCodeFromKey(event.key);
    this.heldKeys.delete(code);
  }

  /**
   * Route pointer movement with logical coordinate conversion.
   * @param {PointerEvent} event
   */
  handlePointerMove(event) {
    const handler = this._handlers.get('pointer-move');
    if (!handler) return;

    let nx;
    let ny;
    let x;
    let y;

    if (typeof this.viewportManager?.pointerToStage === 'function') {
      const stagePt = this.viewportManager.pointerToStage(event.clientX, event.clientY);
      if (!stagePt.valid) return;
      nx = stagePt.nx;
      ny = stagePt.ny;
      x = stagePt.x;
      y = stagePt.y;
    } else {
      const rect = this.stageElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      const logical = this.viewportManager.toLogical(event.clientX, event.clientY);
      x = logical.x;
      y = logical.y;
    }

    handler({
      source: event.pointerType === 'touch' ? 'touch' : 'mouse',
      pointerType: event.pointerType || 'mouse',
      nx,
      ny,
      x,
      y,
      blocked: this.context.modalOpen || this.context.paused || this.context.transitionActive,
    });
  }

  /**
   * Route pointer down clicks with UI exclusion, state validation, and debounce.
   * @param {PointerEvent} event
   * @returns {{ accepted: boolean, reason?: string }}
   */
  handlePointerDown(event) {
    if (typeof event.button === 'number' && event.button !== 0) {
      return { accepted: false, reason: 'non-primary-button' };
    }
    if (this.context.transitionActive || this.context.modalOpen || this.context.paused) {
      return { accepted: false, reason: 'ui-locked' };
    }
    if (event.target && typeof event.target.closest === 'function') {
      if (event.target.closest('button, input, select, .glass-panel, .menu-sanctuary, .rotate-device-overlay')) {
        return { accepted: false, reason: 'dom-ui-target' };
      }
    }

    const pointerType = event.pointerType || 'mouse';
    if (pointerType === 'touch' && typeof event.pointerId === 'number') {
      try {
        this.stageElement.setPointerCapture?.(event.pointerId);
      } catch {}
    }

    const logical = this.viewportManager.toLogical(event.clientX, event.clientY);
    return this._dispatch(
      'pointer-down',
      {
        source: pointerType === 'touch' ? 'touch' : 'mouse',
        pointerType,
        keyLabel: pointerType === 'touch' ? 'TAP' : 'CLICK',
        x: logical.x,
        y: logical.y,
      },
      this.config.INPUT.pointerDebounceMs
    );
  }

  /**
   * Release active pointer drag cleanly anywhere in the window.
   * @param {PointerEvent} event
   */
  handlePointerUp(event) {
    const pointerType = event.pointerType || 'mouse';
    if (pointerType === 'touch' && typeof event.pointerId === 'number') {
      try {
        if (this.stageElement.hasPointerCapture?.(event.pointerId)) {
          this.stageElement.releasePointerCapture?.(event.pointerId);
        }
      } catch {}
    }
    const logical = this.viewportManager.toLogical(event.clientX ?? 0, event.clientY ?? 0);
    const handler = this._handlers.get('pointer-up');
    if (handler) {
      handler({
        source: pointerType === 'touch' ? 'touch' : 'mouse',
        pointerType,
        x: logical.x,
        y: logical.y,
      });
    }
  }

  /**
   * Clear pointer hover state when cursor leaves the conservatory stage.
   */
  handlePointerLeave() {
    const handler = this._handlers.get('pointer-leave');
    if (handler) handler();
  }

  /**
   * Cancel active drags cleanly on browser pointercancel interruption.
   */
  handlePointerCancel() {
    const handler = this._handlers.get('pointer-cancel');
    if (handler) handler();
  }

  /**
   * Check per-action debounce window and invoke registered handler cleanly.
   */
  _dispatch(action, payload, debounceMs) {
    const now = performance.now();
    const last = this._actionTimestamps.get(action) ?? -Infinity;
    if (now - last < debounceMs) {
      this.eventBus.emit('input:blocked', {
        ...payload,
        action,
        reason: 'debounced',
      });
      return { accepted: false, reason: 'debounced', action };
    }

    this._actionTimestamps.set(action, now);
    const handler = this._handlers.get(action);
    const result = handler ? handler(payload) : undefined;

    this.eventBus.emit('input:action', {
      ...payload,
      action,
      accepted: true,
      result,
    });

    return { accepted: true, action, result };
  }

  /**
   * Build fast lookup map from KeyboardEvent.code to canonical action + metadata.
   * @returns {Map<string, { action: string, meta?: Object }>}
   */
  _buildCodeMap() {
    const map = new Map();
    const b = this.config.INPUT.bindings;

    b.slotCodes.forEach((codes, index) => {
      for (const code of codes) {
        map.set(code, { action: 'slot-select', meta: { slotIndex: index } });
      }
    });
    for (const code of b.prevCodes) map.set(code, { action: 'cycle-select', meta: { dir: -1 } });
    for (const code of b.nextCodes) map.set(code, { action: 'cycle-select', meta: { dir: 1 } });
    for (const code of b.movePrevCodes || []) map.set(code, { action: 'move-step', meta: { dir: -1 } });
    for (const code of b.moveNextCodes || []) map.set(code, { action: 'move-step', meta: { dir: 1 } });
    for (const code of b.strikeCodes) map.set(code, { action: 'strike-selected' });
    for (const code of b.clearCodes) map.set(code, { action: 'clear-selection' });
    for (const code of b.modeCodes) map.set(code, { action: 'toggle-mode' });
    for (const code of b.bloomCodes) map.set(code, { action: 'bloom-all' });
    for (const code of b.resonateCodes) map.set(code, { action: 'toggle-resonance' });
    for (const code of b.muteCodes || []) map.set(code, { action: 'toggle-mute' });
    for (const code of b.pauseCodes) map.set(code, { action: 'toggle-pause' });
    for (const code of b.controlsCodes) map.set(code, { action: 'open-controls' });

    return map;
  }

  _fallbackCodeFromKey(key) {
    if (!key) return '';
    if (/^[1-4]$/.test(key)) return `Digit${key}`;
    if (key === ' ') return 'Space';
    if (key.length === 1 && /[a-zA-Z]/.test(key)) return `Key${key.toUpperCase()}`;
    return key;
  }

  _formatKeyLabel(code) {
    if (code.startsWith('Digit') || code.startsWith('Numpad')) return code.slice(-1);
    if (code.startsWith('Key')) return code.slice(3);
    if (code === 'ArrowLeft') return '←';
    if (code === 'ArrowRight') return '→';
    if (code === 'Space') return 'SPACE';
    if (code === 'Escape') return 'ESC';
    if (code === 'Enter') return 'ENTER';
    if (code === 'Backspace') return 'BACK';
    if (code === 'Tab') return 'TAB';
    return code.toUpperCase();
  }

  _isEditableTarget(target) {
    if (!target || !target.tagName) return false;
    const tag = target.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  _on(target, eventName, handler, options) {
    target.addEventListener(eventName, handler, options);
    this._cleanups.push(() => target.removeEventListener(eventName, handler, options));
  }

  /**
   * Detach all listeners and clear held keys/handlers cleanly.
   */
  destroy() {
    this.resetHeldState('destroy');
    this._handlers.clear();
    for (const cleanup of this._cleanups) {
      cleanup();
    }
    this._cleanups = [];
  }
}

