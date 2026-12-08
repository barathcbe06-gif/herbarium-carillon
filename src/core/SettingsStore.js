import { clamp } from '../utils/math.js';

/**
 * Manages persisted user settings (audio levels, quality tier, calm motion)
 * with safe localStorage fallback and EventBus notifications.
 */
export class SettingsStore {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(config, eventBus) {
    this.config = config;
    this.eventBus = eventBus;
    this.storageKey = config.STORAGE_KEYS.settings;
    this.state = { ...config.SETTINGS_DEFAULTS };
  }

  /**
   * Load saved settings from localStorage if available, clamping values safely.
   * @returns {typeof this.state}
   */
  load() {
    try {
      const storage = typeof localStorage !== 'undefined' ? localStorage : null;
      const raw = storage ? storage.getItem(this.storageKey) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        this.state = this._sanitize({ ...this.config.SETTINGS_DEFAULTS, ...parsed });
      }
    } catch {
      this.state = { ...this.config.SETTINGS_DEFAULTS };
    }
    this.eventBus.emit('settings:change', this.get());
    return this.get();
  }

  /**
   * Return a shallow copy of current settings.
   * @returns {typeof this.state}
   */
  get() {
    return { ...this.state };
  }

  /**
   * Merge partial setting updates, persist, and emit change event.
   * @param {Partial<typeof this.state>} patch
   * @returns {typeof this.state}
   */
  update(patch) {
    this.state = this._sanitize({ ...this.state, ...patch });
    this._persist();
    this.eventBus.emit('settings:change', this.get());
    return this.get();
  }

  /**
   * Restore all settings to factory defaults.
   * @returns {typeof this.state}
   */
  reset() {
    this.state = { ...this.config.SETTINGS_DEFAULTS };
    this._persist();
    this.eventBus.emit('settings:change', this.get());
    return this.get();
  }

  /**
   * Persist current settings safely to localStorage.
   */
  _persist() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(this.storageKey, JSON.stringify(this.state));
      }
    } catch {
      // Ignore storage quota or private-browsing exceptions gracefully.
    }
  }

  /**
   * Validate and clamp settings fields against known ranges.
   * @param {Object} raw
   * @returns {typeof this.state}
   */
  _sanitize(raw) {
    const validTiers = Object.keys(this.config.PERFORMANCE.tiers);
    const defaults = this.config.SETTINGS_DEFAULTS;
    return {
      masterVolume: Math.round(clamp(Number(raw.masterVolume ?? defaults.masterVolume ?? 80), 0, 100)),
      musicVolume: Math.round(clamp(Number(raw.musicVolume ?? defaults.musicVolume ?? 65), 0, 100)),
      sfxVolume: Math.round(clamp(Number(raw.sfxVolume ?? defaults.sfxVolume ?? 85), 0, 100)),
      muted: raw.muted !== undefined ? Boolean(raw.muted) : Boolean(defaults.muted),
      musicEnabled: raw.musicEnabled !== undefined
        ? Boolean(raw.musicEnabled)
        : (defaults.musicEnabled !== undefined ? Boolean(defaults.musicEnabled) : true),
      sfxEnabled: raw.sfxEnabled !== undefined
        ? Boolean(raw.sfxEnabled)
        : (defaults.sfxEnabled !== undefined ? Boolean(defaults.sfxEnabled) : true),
      qualityTier: validTiers.includes(raw.qualityTier)
        ? raw.qualityTier
        : defaults.qualityTier,
      calmMotion: Boolean(raw.calmMotion),
      lowPowerMode: raw.lowPowerMode !== undefined
        ? Boolean(raw.lowPowerMode)
        : Boolean(defaults.lowPowerMode),
    };
  }
}

