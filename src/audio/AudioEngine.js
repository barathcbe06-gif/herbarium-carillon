import { clamp } from '../utils/math.js';

const SPECIES_TIMBRES = Object.freeze({
  'lumina-lotus': {
    wave: 'sine',
    overtoneRatio: 2.0,
    overtoneGain: 0.24,
    decaySec: 1.55,
    attackSec: 0.008,
  },
  'amber-sunbell': {
    wave: 'triangle',
    overtoneRatio: 2.756,
    overtoneGain: 0.28,
    decaySec: 1.75,
    attackSec: 0.006,
  },
  'velvet-iris': {
    wave: 'triangle',
    overtoneRatio: 1.5,
    overtoneGain: 0.22,
    decaySec: 1.45,
    attackSec: 0.01,
  },
  'crimson-camellia': {
    wave: 'sine',
    overtoneRatio: 2.004,
    overtoneGain: 0.3,
    decaySec: 1.65,
    attackSec: 0.007,
  },
});

const BOTANICAL_MUSIC_THEMES = Object.freeze({
  menu: {
    stepMs: 920,
    padFrequencies: [196.0, 293.66],
    padGain: 0.018,
    // Ethereal C Lydian botanical celesta lullaby
    arpeggio: [
      { freq: 523.25, wave: 'sine', gain: 0.032, decaySec: 2.1, pan: -0.25 },
      { freq: 659.25, wave: 'sine', gain: 0.026, decaySec: 1.8, pan: 0.18 },
      { freq: 783.99, wave: 'sine', gain: 0.028, decaySec: 2.0, pan: -0.1 },
      { freq: 987.77, wave: 'sine', gain: 0.022, decaySec: 2.2, pan: 0.28 },
      { freq: 587.33, wave: 'sine', gain: 0.026, decaySec: 1.9, pan: -0.22 },
      { freq: 783.99, wave: 'sine', gain: 0.028, decaySec: 2.0, pan: 0.14 },
      { freq: 659.25, wave: 'sine', gain: 0.024, decaySec: 1.8, pan: -0.15 },
      { freq: 523.25, wave: 'triangle', gain: 0.02, decaySec: 2.2, pan: 0.08 },
    ],
  },
  'wing-1': {
    stepMs: 760,
    padFrequencies: [261.63, 392.0],
    padGain: 0.02,
    // Forgotten Greenhouse warm crystal waltz
    arpeggio: [
      { freq: 523.25, wave: 'sine', gain: 0.034, decaySec: 1.8, pan: -0.28 },
      { freq: 659.25, wave: 'sine', gain: 0.03, decaySec: 1.7, pan: 0.22 },
      { freq: 783.99, wave: 'sine', gain: 0.032, decaySec: 1.9, pan: -0.08 },
      { freq: 1046.5, wave: 'sine', gain: 0.022, decaySec: 2.1, pan: 0.32 },
      { freq: 880.0, wave: 'sine', gain: 0.028, decaySec: 1.8, pan: -0.18 },
      { freq: 659.25, wave: 'sine', gain: 0.028, decaySec: 1.7, pan: 0.15 },
      { freq: 587.33, wave: 'triangle', gain: 0.024, decaySec: 1.9, pan: -0.2 },
      { freq: 783.99, wave: 'sine', gain: 0.03, decaySec: 2.0, pan: 0.2 },
    ],
  },
  'wing-2': {
    stepMs: 680,
    padFrequencies: [220.0, 329.63],
    padGain: 0.021,
    // Resonance Sanctuary twilight nocturnal polyphony
    arpeggio: [
      { freq: 440.0, wave: 'sine', gain: 0.032, decaySec: 1.75, pan: -0.3 },
      { freq: 587.33, wave: 'sine', gain: 0.028, decaySec: 1.7, pan: 0.26 },
      { freq: 739.99, wave: 'sine', gain: 0.03, decaySec: 1.9, pan: -0.12 },
      { freq: 987.77, wave: 'sine', gain: 0.024, decaySec: 2.0, pan: 0.34 },
      { freq: 659.25, wave: 'triangle', gain: 0.024, decaySec: 1.65, pan: -0.22 },
      { freq: 880.0, wave: 'sine', gain: 0.028, decaySec: 1.85, pan: 0.18 },
      { freq: 739.99, wave: 'sine', gain: 0.026, decaySec: 1.8, pan: -0.1 },
      { freq: 523.25, wave: 'sine', gain: 0.026, decaySec: 1.95, pan: 0.14 },
    ],
  },
});

/**
 * Procedural Web Audio API botanical carillon synthesizer.
 * Drives separated Music & SFX buses, glass-dome stereo delay,
 * browser autoplay unlocking, deduplicated cues, and strict node cleanup.
 */
export class AudioEngine {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('../core/EventBus.js').EventBus} deps.eventBus
   */
  constructor({ config, eventBus }) {
    this.config = config;
    this.eventBus = eventBus;

    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.preMasterMix = null;
    this.reverbSend = null;
    this._graphNodes = [];

    this._ambientVoices = [];
    this._ambientActive = false;
    this._musicMood = 'menu';
    this._activePlayingMood = null;
    this._musicTimerId = null;
    this._musicStepIndex = 0;

    this._activeVoices = new Set();
    this._maxPolyphony = 28;
    this._cueCooldowns = new Map();
    this._resumePromise = null;
    this._unlockerCleanup = null;
    this._firstUnlockNotified = false;

    const defaults = config.SETTINGS_DEFAULTS;
    this.settings = {
      masterVolume: defaults.masterVolume ?? 80,
      musicVolume: defaults.musicVolume ?? 65,
      sfxVolume: defaults.sfxVolume ?? 85,
      muted: Boolean(defaults.muted),
      musicEnabled: defaults.musicEnabled !== undefined ? Boolean(defaults.musicEnabled) : true,
      sfxEnabled: defaults.sfxEnabled !== undefined ? Boolean(defaults.sfxEnabled) : true,
    };

    // Telemetry log used for visualizers & automated tests
    this.lastPlayedCue = null;
    this.playedCueCount = 0;
  }

  /**
   * Whether the Web Audio context is created and currently active/running.
   * @returns {boolean}
   */
  get isUnlocked() {
    return Boolean(this.ctx && this.ctx.state !== 'suspended' && this.ctx.state !== 'closed');
  }

  /**
   * Initialize or resume Web Audio context cleanly on user interaction.
   * Safe no-op in headless environments lacking Web Audio support.
   * @returns {boolean} True when AudioContext was created or already exists
   */
  unlock() {
    const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this._buildSignalGraph();
        this.applySettings(this.settings);
      } catch {
        this.ctx = null;
        return false;
      }
    }

    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      if (!this._resumePromise) {
        this._resumePromise = Promise.resolve(this.ctx.resume())
          .then(() => {
            this._resumePromise = null;
            this._syncMusicPlayback();
          })
          .catch(() => {
            this._resumePromise = null;
          });
      }
    } else {
      this._syncMusicPlayback();
    }
    return true;
  }

  /**
   * Install one-time passive listeners across user gesture events to satisfy
   * browser autoplay policies cleanly without duplicate registrations.
   * @param {Document | EventTarget | null} [targetDoc=globalThis.document]
   * @param {Function | null} [onFirstUnlock=null]
   * @returns {Function} Cleanup callback
   */
  installAutoplayUnlocker(targetDoc = globalThis.document, onFirstUnlock = null) {
    if (this._unlockerCleanup) {
      return this._unlockerCleanup;
    }
    if (!targetDoc || typeof targetDoc.addEventListener !== 'function') {
      return () => {};
    }

    const events = ['pointerdown', 'keydown', 'touchstart', 'click'];
    const detach = () => {
      for (const evt of events) {
        targetDoc.removeEventListener(evt, handleGesture, true);
      }
      this._unlockerCleanup = null;
    };

    const handleGesture = () => {
      const ready = this.unlock();
      if (ready && !this._firstUnlockNotified) {
        this._firstUnlockNotified = true;
        if (typeof onFirstUnlock === 'function') {
          onFirstUnlock();
        }
      }
      if (this.ctx && this.ctx.state !== 'suspended') {
        detach();
      } else if (this._resumePromise) {
        this._resumePromise.then(() => {
          if (this.ctx && this.ctx.state !== 'suspended') {
            detach();
          }
        });
      }
    };

    for (const evt of events) {
      targetDoc.addEventListener(evt, handleGesture, { capture: true, passive: true });
    }
    this._unlockerCleanup = detach;
    return detach;
  }

  /**
   * Apply updated master, music, SFX, mute, and independent toggle settings smoothly.
   * @param {Object} patch
   */
  applySettings(patch = {}) {
    this.settings = {
      masterVolume: clamp(Number(patch.masterVolume ?? this.settings.masterVolume), 0, 100),
      musicVolume: clamp(Number(patch.musicVolume ?? this.settings.musicVolume), 0, 100),
      sfxVolume: clamp(Number(patch.sfxVolume ?? this.settings.sfxVolume), 0, 100),
      muted: patch.muted !== undefined ? Boolean(patch.muted) : this.settings.muted,
      musicEnabled:
        patch.musicEnabled !== undefined ? Boolean(patch.musicEnabled) : this.settings.musicEnabled,
      sfxEnabled:
        patch.sfxEnabled !== undefined ? Boolean(patch.sfxEnabled) : this.settings.sfxEnabled,
    };

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      const masterGainVal = this.settings.muted ? 0 : this.settings.masterVolume / 100;
      const musicGainVal = this.settings.musicEnabled ? this.settings.musicVolume / 100 : 0;
      const sfxGainVal = this.settings.sfxEnabled ? this.settings.sfxVolume / 100 : 0;

      this.masterGain.gain.setTargetAtTime(masterGainVal, now, 0.025);
      this.musicGain.gain.setTargetAtTime(musicGainVal, now, 0.03);
      this.sfxGain.gain.setTargetAtTime(sfxGainVal, now, 0.025);
    }

    this._syncMusicPlayback();
  }

  /**
   * Toggle master mute cleanly and return new muted state.
   * @returns {boolean}
   */
  toggleMute() {
    this.applySettings({ muted: !this.settings.muted });
    return this.settings.muted;
  }

  /**
   * Toggle independent background music ON/OFF and return new musicEnabled state.
   * @returns {boolean}
   */
  toggleMusic() {
    this.applySettings({ musicEnabled: !this.settings.musicEnabled });
    return this.settings.musicEnabled;
  }

  /**
   * Toggle independent sound effects ON/OFF and return new sfxEnabled state.
   * @returns {boolean}
   */
  toggleSfx() {
    this.applySettings({ sfxEnabled: !this.settings.sfxEnabled });
    return this.settings.sfxEnabled;
  }

  /**
   * Start, switch mood, or pause looping magical botanical background music.
   * Safe to call before unlock or while muted: queues intent until unmuted/unlocked.
   * @param {boolean} active
   * @param {'menu' | 'wing-1' | 'wing-2'} [mood]
   */
  setBackgroundMusic(active, mood) {
    this._ambientActive = Boolean(active);
    if (mood && BOTANICAL_MUSIC_THEMES[mood]) {
      this._musicMood = mood;
    }
    if (!this._ambientActive) {
      this._stopMusicSequencer();
      return;
    }
    this._syncMusicPlayback();
  }

  /**
   * Backwards-compatible alias for starting/stopping conservatory ambient music.
   * @param {boolean} active
   * @param {'menu' | 'wing-1' | 'wing-2'} [mood]
   */
  setChamberAmbient(active, mood) {
    this.setBackgroundMusic(active, mood);
  }

  /**
   * Play soft crystalline botanical click on UI button interactions.
   * Deduplicated with a short cooldown to prevent double-triggers.
   * @param {'ui' | 'play' | 'toggle'} [kind='ui']
   */
  playButtonClick(kind = 'ui') {
    if (this._shouldSkipCooldown(`btn-click:${kind}`, 50)) return;
    const freq = kind === 'play' ? 783.99 : kind === 'toggle' ? 659.25 : 587.33;
    this._recordCue('button-click', { kind, frequencyHz: freq });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: freq,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.14,
      attackSec: 0.004,
      decaySec: 0.095,
      gain: kind === 'play' ? 0.11 : 0.075,
      pan: 0,
      bus: this.sfxGain,
    });
    if (kind === 'play') {
      this._triggerVoice({
        frequency: 1174.66,
        wave: 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.1,
        attackSec: 0.006,
        decaySec: 0.19,
        gain: 0.08,
        pan: 0.12,
        delaySec: 0.04,
        bus: this.sfxGain,
      });
    }
  }

  /**
   * Play delicate focus pluck when selecting/highlighting a botanical flower node.
   * @param {Object} flower
   */
  playFlowerSelect(flower) {
    if (!flower || !flower.species) return;
    if (this._shouldSkipCooldown('flower-select', 75)) return;

    const baseFreq = (flower.species.frequencyHz || 523.25) * 2;
    const pan = clamp(((flower.x ?? 640) - 640) / 540, -0.75, 0.75);
    this._recordCue('flower-select', {
      speciesId: flower.speciesId,
      note: flower.species.note,
      frequencyHz: baseFreq,
    });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: baseFreq,
      wave: 'sine',
      overtoneRatio: 1.5,
      overtoneGain: 0.12,
      attackSec: 0.004,
      decaySec: 0.22,
      gain: 0.07,
      pan,
      bus: this.sfxGain,
    });
  }

  /**
   * Play an expressive species-unique crystalline note when a flower node is struck.
   * @param {Object} flower
   * @param {{ stepMatch?: boolean }} [options]
   */
  playFlowerStrike(flower, options = {}) {
    if (!flower || !flower.species) return;
    const freq = flower.species.frequencyHz || 523.25;
    const timbre = SPECIES_TIMBRES[flower.speciesId] || SPECIES_TIMBRES['lumina-lotus'];
    const pan = clamp(((flower.x ?? 640) - 640) / 520, -0.78, 0.78);

    this._recordCue('strike', {
      speciesId: flower.speciesId,
      note: flower.species.note,
      frequencyHz: freq,
      stepMatch: Boolean(options.stepMatch),
    });

    if (!this.unlock() || !this._canPlaySfx()) return;

    const gainMul = options.stepMatch ? 0.34 : 0.27;
    this._triggerVoice({
      frequency: freq,
      wave: timbre.wave,
      overtoneRatio: timbre.overtoneRatio,
      overtoneGain: timbre.overtoneGain,
      attackSec: timbre.attackSec,
      decaySec: timbre.decaySec,
      gain: gainMul,
      pan,
      bus: this.sfxGain,
    });

    // Subtle sympathetic sub-octave shimmer when struck note matches the active chord
    if (options.stepMatch) {
      this._triggerVoice({
        frequency: freq * 0.5,
        wave: 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.1,
        attackSec: 0.04,
        decaySec: 1.9,
        gain: 0.09,
        pan,
        bus: this.sfxGain,
      });
    }
  }

  /**
   * Play sparkling dual-harmonic confirmation chime when carillon polarity/rails resonate.
   * @param {number} [alignedCount=1]
   * @param {number} [totalRails=1]
   */
  playResonanceSuccess(alignedCount = 1, totalRails = 1) {
    if (this._shouldSkipCooldown('resonance-success', 260)) return;
    this._recordCue('resonance-success', {
      alignedCount,
      totalRails,
      frequencies: [587.33, 880.0, 1174.66],
    });
    if (!this.unlock() || !this._canPlaySfx()) return;

    [587.33, 880.0, 1174.66].forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.18,
        attackSec: 0.012,
        decaySec: 0.75,
        gain: 0.11,
        pan: (i - 1) * 0.22,
        delaySec: i * 0.048,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Play a lush ascending arpeggiated sanctuary chord shimmer on chord detection.
   * @param {Object} chordInfo
   * @param {Array<{ x: number, frequencyHz: number }>} notes
   */
  playChordResolved(chordInfo, notes = []) {
    if (this._shouldSkipCooldown(`chord:${chordInfo?.name || 'harmonic'}`, 140)) return;
    this._recordCue('chord-resolved', {
      name: chordInfo?.name || 'Harmonic Chord',
      frequencies: notes.map((n) => n.frequencyHz),
    });

    if (!this.unlock() || !this._canPlaySfx()) return;

    const list = notes.length > 0 ? notes : [{ x: 640, frequencyHz: 523.25 }];
    list.forEach((item, idx) => {
      const pan = clamp(((item.x ?? 640) - 640) / 520, -0.7, 0.7);
      const delayOffset = idx * 0.075;
      this._triggerVoice({
        frequency: item.frequencyHz,
        wave: 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.25,
        attackSec: 0.025,
        decaySec: 2.35,
        gain: 0.19,
        pan,
        delaySec: delayOffset,
        bus: this.sfxGain,
      });
    });

    const topFreq = list[list.length - 1]?.frequencyHz || 783.99;
    this._triggerVoice({
      frequency: topFreq * 1.5,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.12,
      attackSec: 0.08,
      decaySec: 2.6,
      gain: 0.1,
      pan: 0,
      delaySec: list.length * 0.075,
      bus: this.sfxGain,
    });
  }

  /**
   * Play a celebratory ascending conservatory cadence on full wing suite completion.
   * @param {string} [wingTitle='Conservatory']
   */
  playProgressionComplete(wingTitle = 'Conservatory') {
    if (this._shouldSkipCooldown('progression-complete', 300)) return;
    const frequencies = [523.25, 659.25, 783.99, 880.0, 1046.5];
    this._recordCue('progression-complete', { wingTitle, frequencies });

    if (!this.unlock() || !this._canPlaySfx()) return;

    frequencies.forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: i % 2 === 0 ? 'sine' : 'triangle',
        overtoneRatio: 2.0,
        overtoneGain: 0.2,
        attackSec: 0.02,
        decaySec: 2.5,
        gain: 0.17,
        pan: (i - 2) * 0.25,
        delaySec: i * 0.085,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Play crisp confirmation chime when snapping a Carillon node onto a valid rail mount.
   */
  playMoveSnap(valid = true) {
    if (!valid) {
      this.playDissonance();
      return;
    }
    if (this._shouldSkipCooldown('snap-valid', 60)) return;
    this._recordCue('snap-valid', { frequencyHz: 698.46, harmonyHz: 1046.5 });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: 698.46,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.16,
      attackSec: 0.005,
      decaySec: 0.36,
      gain: 0.11,
      pan: 0,
      bus: this.sfxGain,
    });
    this._triggerVoice({
      frequency: 1046.5,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.1,
      attackSec: 0.006,
      decaySec: 0.28,
      gain: 0.065,
      pan: 0.12,
      delaySec: 0.032,
      bus: this.sfxGain,
    });
  }

  /**
   * Play soft low dissonant pulse on collision or invalid placement.
   */
  playDissonance() {
    if (this._shouldSkipCooldown('dissonance', 160)) return;
    this._recordCue('dissonance', { frequencies: [185, 196] });
    if (!this.unlock() || !this._canPlaySfx()) return;

    for (const freq of [185, 196]) {
      this._triggerVoice({
        frequency: freq,
        wave: 'triangle',
        overtoneRatio: 1.414,
        overtoneGain: 0.12,
        attackSec: 0.01,
        decaySec: 0.34,
        gain: 0.11,
        pan: 0,
        bus: this.sfxGain,
      });
    }
  }

  /**
   * Play rising rune bell chime as an acoustic gate seal ignites.
   * @param {number} [sealIndex=1]
   * @param {number} [totalSeals=3]
   */
  playSealLit(sealIndex = 1, totalSeals = 3) {
    if (this._shouldSkipCooldown(`gate-seal:${sealIndex}`, 120)) return;
    const base = 523.25 * Math.pow(1.12246, sealIndex);
    this._recordCue('gate-seal', { sealIndex, totalSeals, frequencyHz: base });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: base,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.24,
      attackSec: 0.015,
      decaySec: 1.35,
      gain: 0.18,
      pan: 0.65,
      bus: this.sfxGain,
    });
  }

  /**
   * Play soft shimmering warning breeze when a spore cloud starts telegraphing.
   */
  playSporeWarning() {
    if (this._shouldSkipCooldown('spore-warning', 240)) return;
    this._recordCue('spore-warning', { frequencyHz: 311.13 });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: 311.13,
      wave: 'sine',
      overtoneRatio: 1.5,
      overtoneGain: 0.14,
      attackSec: 0.08,
      decaySec: 0.85,
      gain: 0.08,
      pan: 0,
      bus: this.sfxGain,
    });
  }

  /**
   * Play dampened thud when striking a spore-clogged bloom.
   * @param {Object} flower
   */
  playSporeMuffled(flower) {
    if (this._shouldSkipCooldown('spore-muffled', 90)) return;
    const base = (flower?.species?.frequencyHz || 523.25) * 0.48;
    this._recordCue('spore-muffled', { note: flower?.species?.note || '', frequencyHz: base });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: base,
      wave: 'triangle',
      overtoneRatio: 1.414,
      overtoneGain: 0.08,
      attackSec: 0.015,
      decaySec: 0.28,
      gain: 0.1,
      pan: clamp(((flower?.x ?? 640) - 640) / 520, -0.7, 0.7),
      bus: this.sfxGain,
    });
  }

  /**
   * Play crisp jade chime when a flower purifies out of spore contamination.
   */
  playPurify() {
    if (this._shouldSkipCooldown('spore-purified', 140)) return;
    this._recordCue('spore-purified', { frequencyHz: 783.99 });
    if (!this.unlock() || !this._canPlaySfx()) return;

    this._triggerVoice({
      frequency: 783.99,
      wave: 'sine',
      overtoneRatio: 2.0,
      overtoneGain: 0.22,
      attackSec: 0.01,
      decaySec: 0.72,
      gain: 0.13,
      pan: 0,
      bus: this.sfxGain,
    });
  }

  /**
   * Play triumphant deep sanctuary brass-harp swell when the Acoustic Gate unseals.
   * @param {string} [gateTitle='Sanctuary Gate']
   */
  playGateUnlock(gateTitle = 'Sanctuary Gate') {
    if (this._shouldSkipCooldown('gate-unlock', 400)) return;
    const fanfare = [196.0, 392.0, 523.25, 659.25, 783.99, 1046.5];
    this._recordCue('gate-unlock', { gateTitle, frequencies: fanfare });
    if (!this.unlock() || !this._canPlaySfx()) return;

    fanfare.forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: i < 2 ? 'triangle' : 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.22,
        attackSec: i < 2 ? 0.06 : 0.02,
        decaySec: 2.8,
        gain: i < 2 ? 0.16 : 0.19,
        pan: 0.45 + (i % 2 === 0 ? 0.12 : -0.12),
        delaySec: i * 0.09,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Play uplifting botanical fanfare on intermediate level/wing completion.
   * @param {string} [wingTitle='Conservatory Wing']
   */
  playLevelComplete(wingTitle = 'Conservatory Wing') {
    if (this._shouldSkipCooldown('level-complete', 450)) return;
    const cadence = [392.0, 523.25, 659.25, 783.99, 1046.5, 1318.51];
    this._recordCue('level-complete', { wingTitle, frequencies: cadence });
    if (!this.unlock() || !this._canPlaySfx()) return;

    cadence.forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: i === 0 ? 'triangle' : 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.24,
        attackSec: 0.018,
        decaySec: 2.4,
        gain: i === cadence.length - 1 ? 0.19 : 0.15,
        pan: clamp((i - 2.5) * 0.22, -0.6, 0.6),
        delaySec: i * 0.08,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Play radiant multi-octave botanical celesta fanfare when completing the Grand Sanctuary.
   */
  playGrandVictory() {
    if (this._shouldSkipCooldown('grand-victory', 500)) return;
    const arpeggio = [261.63, 392.0, 523.25, 659.25, 783.99, 880.0, 1046.5, 1318.51];
    this._recordCue('grand-victory', { frequencies: arpeggio });
    if (!this.unlock() || !this._canPlaySfx()) return;

    arpeggio.forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: i < 2 ? 'triangle' : 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.26,
        attackSec: 0.025,
        decaySec: 3.2,
        gain: i === arpeggio.length - 1 ? 0.21 : 0.16,
        pan: clamp((i - 3.5) * 0.18, -0.65, 0.65),
        delaySec: i * 0.085,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Play soft descending twilight lament when the Spore Storm overtakes the sanctuary.
   */
  playGameOver() {
    if (this._shouldSkipCooldown('game-over', 500)) return;
    const cadence = [392.0, 311.13, 261.63, 196.0];
    this._recordCue('game-over', { frequencies: cadence });
    if (!this.unlock() || !this._canPlaySfx()) return;

    cadence.forEach((freq, i) => {
      this._triggerVoice({
        frequency: freq,
        wave: 'triangle',
        overtoneRatio: 1.5,
        overtoneGain: 0.12,
        attackSec: 0.04,
        decaySec: 1.6,
        gain: 0.14,
        pan: 0,
        delaySec: i * 0.16,
        bus: this.sfxGain,
      });
    });
  }

  /**
   * Cleanly release all active Web Audio nodes, music timers, and DOM unlock listeners.
   */
  destroy() {
    this._ambientActive = false;
    this._stopMusicSequencer();
    this._activeVoices.clear();
    this._cueCooldowns.clear();

    if (this._unlockerCleanup) {
      this._unlockerCleanup();
      this._unlockerCleanup = null;
    }

    for (const node of this._graphNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore already disconnected graph nodes
      }
    }
    this._graphNodes = [];

    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.preMasterMix = null;
    this.reverbSend = null;
  }

  _canPlayMusic() {
    return Boolean(
      !this.settings.muted &&
      this.settings.musicEnabled &&
      this.settings.masterVolume > 0 &&
      this.settings.musicVolume > 0
    );
  }

  _canPlaySfx() {
    return Boolean(
      !this.settings.muted &&
      this.settings.sfxEnabled &&
      this.settings.masterVolume > 0 &&
      this.settings.sfxVolume > 0
    );
  }

  _shouldSkipCooldown(key, windowMs) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this._cueCooldowns.get(key) ?? -Infinity;
    if (now - prev < windowMs) return true;
    this._cueCooldowns.set(key, now);
    return false;
  }

  _buildSignalGraph() {
    const ctx = this.ctx;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;

    this.masterGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.preMasterMix = ctx.createGain();

    // Soft glass-dome stereo delay tail shared after bus gating so muted buses produce zero reverb bleed
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.24;
    const fb = ctx.createGain();
    fb.gain.value = 0.24;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.28;

    this.musicGain.connect(this.preMasterMix);
    this.sfxGain.connect(this.preMasterMix);

    this.preMasterMix.connect(this.masterGain);
    this.preMasterMix.connect(this.reverbSend);
    this.reverbSend.connect(delay);
    delay.connect(filter);
    filter.connect(fb);
    fb.connect(delay);
    filter.connect(this.masterGain);

    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    this._graphNodes = [
      this.musicGain,
      this.sfxGain,
      this.preMasterMix,
      this.reverbSend,
      delay,
      filter,
      fb,
      this.masterGain,
      compressor,
    ];
  }

  _syncMusicPlayback() {
    const shouldPlay = Boolean(
      this._ambientActive && this._canPlayMusic() && this.ctx && this.ctx.state !== 'closed'
    );

    if (!shouldPlay) {
      this._stopMusicSequencer();
      return;
    }

    if (this._musicTimerId !== null && this._activePlayingMood === this._musicMood) {
      return;
    }

    this._startMusicSequencer(this._musicMood);
  }

  _startMusicSequencer(mood) {
    this._stopMusicSequencer();
    if (!this.ctx || !this.musicGain || this.ctx.state === 'closed') return;

    const theme = BOTANICAL_MUSIC_THEMES[mood] || BOTANICAL_MUSIC_THEMES.menu;
    this._activePlayingMood = mood;
    this._musicStepIndex = 0;

    // Gentle conservatory drone harmonic bed
    const now = this.ctx.currentTime;
    for (const freq of theme.padFrequencies) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(theme.padGain, now + 1.4);
      osc.connect(gain);
      gain.connect(this.musicGain);

      const voice = { osc, gain, disconnected: false };
      osc.onended = () => {
        if (voice.disconnected) return;
        voice.disconnected = true;
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
          // Ignore already disconnected ambient nodes
        }
      };

      osc.start(now);
      this._ambientVoices.push(voice);
    }

    // Play opening celesta bloom immediately, then tick cleanly on single interval
    this._scheduleMusicStep(theme);
    this._musicTimerId = setInterval(() => {
      if (!this._ambientActive || !this._canPlayMusic() || !this.ctx || this.ctx.state === 'closed') {
        this._stopMusicSequencer();
        return;
      }
      if (this.ctx.state === 'suspended') return;
      this._scheduleMusicStep(theme);
    }, theme.stepMs);

    if (typeof this._musicTimerId?.unref === 'function') {
      this._musicTimerId.unref();
    }
  }

  _scheduleMusicStep(theme) {
    if (!this.ctx || !this.musicGain || this.ctx.state === 'closed') return;
    const notes = theme.arpeggio;
    const note = notes[this._musicStepIndex % notes.length];
    this._musicStepIndex = (this._musicStepIndex + 1) % notes.length;

    this._triggerVoice({
      frequency: note.freq,
      wave: note.wave,
      overtoneRatio: 2.0,
      overtoneGain: 0.14,
      attackSec: 0.06,
      decaySec: note.decaySec,
      gain: note.gain,
      pan: note.pan,
      bus: this.musicGain,
    });
  }

  _stopMusicSequencer() {
    if (this._musicTimerId !== null) {
      clearInterval(this._musicTimerId);
      this._musicTimerId = null;
    }
    this._activePlayingMood = null;
    this._stopAmbientVoices();
  }

  _triggerVoice({
    frequency,
    wave = 'sine',
    overtoneRatio = 2,
    overtoneGain = 0.2,
    attackSec = 0.01,
    decaySec = 1.2,
    gain = 0.2,
    pan = 0,
    delaySec = 0,
    bus = this.sfxGain,
  }) {
    if (!this.ctx || !bus || this.ctx.state === 'closed') return;
    if (this._activeVoices.size >= this._maxPolyphony) {
      const oldest = this._activeVoices.values().next().value;
      if (oldest) {
        try {
          oldest.osc1.stop(this.ctx.currentTime + 0.02);
          oldest.osc2.stop(this.ctx.currentTime + 0.02);
        } catch {
          // Ignore already finished oscillators
        }
        this._activeVoices.delete(oldest);
      }
    }

    const ctx = this.ctx;
    const start = ctx.currentTime + delaySec;
    const end = start + attackSec + decaySec;

    const env = ctx.createGain();
    const peakGain = Math.max(0.0005, gain);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + attackSec);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    const osc1 = ctx.createOscillator();
    osc1.type = wave;
    osc1.frequency.setValueAtTime(frequency, start);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(frequency * overtoneRatio, start);
    const overEnv = ctx.createGain();
    overEnv.gain.setValueAtTime(Math.max(0.0005, overtoneGain), start);
    overEnv.gain.exponentialRampToValueAtTime(0.0001, start + decaySec * 0.6);

    osc1.connect(env);
    osc2.connect(overEnv);
    overEnv.connect(env);

    let outputNode = env;
    let panner = null;
    if (typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(pan, -1, 1), start);
      env.connect(panner);
      outputNode = panner;
    }

    outputNode.connect(bus);

    const token = { osc1, osc2 };
    this._activeVoices.add(token);

    osc1.onended = () => {
      this._activeVoices.delete(token);
      try {
        osc1.disconnect();
        osc2.disconnect();
        overEnv.disconnect();
        env.disconnect();
        if (panner) panner.disconnect();
      } catch {
        // Ignore already disconnected audio graph nodes
      }
    };

    osc1.start(start);
    osc2.start(start);
    osc1.stop(end + 0.05);
    osc2.stop(end + 0.05);
  }

  _stopAmbientVoices() {
    if (!this.ctx || this._ambientVoices.length === 0) {
      this._ambientVoices = [];
      return;
    }
    const now = this.ctx.currentTime;
    for (const v of this._ambientVoices) {
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0.0001, now, 0.08);
        v.osc.stop(now + 0.35);
      } catch {
        if (!v.disconnected) {
          v.disconnected = true;
          try {
            v.osc.disconnect();
            v.gain.disconnect();
          } catch {
            // Ignore cleanup failure on mock nodes
          }
        }
      }
    }
    this._ambientVoices = [];
  }

  _recordCue(type, detail) {
    this.playedCueCount += 1;
    this.lastPlayedCue = { type, ...detail };
    this.eventBus.emit('audio:cue', this.lastPlayedCue);
  }
}
