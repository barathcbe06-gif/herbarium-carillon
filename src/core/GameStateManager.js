export const GAME_STATES = Object.freeze({
  MAIN_MENU: 'main-menu',
  LEVEL_INTRO: 'level-intro',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_COMPLETED: 'level-completed',
  GAME_OVER: 'game-over',
  VICTORY: 'victory',
  FREEPLAY: 'freeplay',
});

/**
 * Canonical game-state machine orchestrating Main Menu, Story Intro,
 * Active Play, Pause/Resume, Restart/Replay, Level Completion, Game Over,
 * Grand Campaign Victory, and Freeplay exploration.
 */
export class GameStateManager {
  /**
   * @param {Object} deps
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   */
  constructor({ eventBus }) {
    this.eventBus = eventBus;
    this.state = GAME_STATES.MAIN_MENU;
    this.previousState = null;
    this._stateBeforePause = GAME_STATES.PLAYING;
    this.meta = {};

    this._syncDocumentAttribute();
  }

  /**
   * Transition cleanly to a canonical state and emit `game:state-change`.
   * @param {string} nextState
   * @param {Object} [meta={}]
   * @param {{ force?: boolean }} [options]
   * @returns {boolean} True if state changed or forced
   */
  transitionTo(nextState, meta = {}, { force = false } = {}) {
    if (!Object.values(GAME_STATES).includes(nextState)) {
      throw new Error(`Invalid game state: ${nextState}`);
    }
    if (this.state === nextState && !force) {
      return false;
    }

    const prevState = this.state;
    if (nextState === GAME_STATES.PAUSED && prevState !== GAME_STATES.PAUSED) {
      this._stateBeforePause =
        prevState === GAME_STATES.FREEPLAY ? GAME_STATES.FREEPLAY : GAME_STATES.PLAYING;
    }

    this.previousState = prevState;
    this.state = nextState;
    this.meta = { ...meta };
    this._syncDocumentAttribute();

    this.eventBus.emit('game:state-change', {
      state: this.state,
      prevState,
      meta: this.meta,
    });
    return true;
  }

  enterMainMenu(meta = {}) {
    return this.transitionTo(GAME_STATES.MAIN_MENU, meta, { force: true });
  }

  beginLevelIntro(meta = {}) {
    return this.transitionTo(GAME_STATES.LEVEL_INTRO, meta, { force: true });
  }

  startPlaying(meta = {}) {
    return this.transitionTo(GAME_STATES.PLAYING, meta, { force: true });
  }

  pause(meta = {}) {
    if (this.state !== GAME_STATES.PLAYING && this.state !== GAME_STATES.FREEPLAY) {
      return false;
    }
    return this.transitionTo(GAME_STATES.PAUSED, meta);
  }

  resume(meta = {}) {
    if (this.state !== GAME_STATES.PAUSED) {
      return false;
    }
    const target = this._stateBeforePause || GAME_STATES.PLAYING;
    return this.transitionTo(target, meta);
  }

  completeLevel(meta = {}) {
    return this.transitionTo(GAME_STATES.LEVEL_COMPLETED, meta, { force: true });
  }

  achieveVictory(meta = {}) {
    return this.transitionTo(GAME_STATES.VICTORY, meta, { force: true });
  }

  triggerGameOver(meta = {}) {
    return this.transitionTo(GAME_STATES.GAME_OVER, meta, { force: true });
  }

  enterFreeplay(meta = {}) {
    return this.transitionTo(GAME_STATES.FREEPLAY, meta, { force: true });
  }

  isPlayable() {
    return this.state === GAME_STATES.PLAYING || this.state === GAME_STATES.FREEPLAY;
  }

  _syncDocumentAttribute() {
    if (typeof document !== 'undefined' && document.documentElement?.dataset) {
      document.documentElement.dataset.gameState = this.state;
    }
  }
}
