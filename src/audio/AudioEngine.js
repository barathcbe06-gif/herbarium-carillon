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

/**
 * Original procedural Web Audio API botanical carillon synthesizer.
 * Renders crystalline bell strikes, celesta overtones, harmonic chord swells,
 * spatial panning, conservatory reverb tail, and real-time mute/volume control.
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
    this.reverbSend = null;
    this._ambientVoices = [];
    this._ambientActive = false;

    const defaults = config.SETTINGS_DEFAULTS;
    this.settings = {
      masterVolume: defaults.masterVolume ?? 80,
      musicVolume: defaults.musicVolume ?? 65,
      sfxVolume: defaults.sfxVolume ?? 85,
      muted: Boolean(defaults.muted),
    };

    // Telemetry log used for visualizers & headless deterministic tests
    this.lastPlayedCue = null;
    this.playedCueCount = 0;
  }

  /**
   * Initialize or resume Web Audio context cleanly on first user interaction.
   * Safe no-op in environments without Web Audio support.
   * @returns {boolean} True when AudioContext is ready for synthesis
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
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  /**
   * Apply updated master, music, SFX, and mute settings smoothly without zipper noise.
   * @param {Object} patch
   */
  applySettings(patch = {}) {
    this.settings = {
      masterVolume: clamp(Number(patch.masterVolume ?? this.settings.masterVolume), 0, 100),
      musicVolume: clamp(Number(patch.musicVolume ?? this.settings.musicVolume), 0, 100),
      sfxVolume: clamp(Number(patch.sfxVolume ?? this.settings.sfxVolume), 0, 100),
      muted: patch.muted !== undefined ? Boolean(patch.muted) : this.settings.muted,
    };

    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterGainVal = this.settings.muted ? 0 : this.settings.masterVolume / 100;
    const musicGainVal = this.settings.musicVolume / 100;
    const sfxGainVal = this.settings.sfxVolume / 100;

    this.masterGain.gain.setTargetAtTime(masterGainVal, now, 0.025);
    this.musicGain.gain.setTargetAtTime(musicGainVal, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(sfxGainVal, now, 0.025);
  }

  /**
   * Toggle mute cleanly and return new muted state.
   * @returns {boolean}
   */
  toggleMute() {
    this.applySettings({ muted: !this.settings.muted });
    return this.settings.muted;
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

    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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

    // Subtle sympathetic sub-octave shimmer inside music bus when note fits active chord
    if (options.stepMatch && this.settings.musicVolume > 0) {
      this._triggerVoice({
        frequency: freq * 0.5,
        wave: 'sine',
        overtoneRatio: 2.0,
        overtoneGain: 0.1,
        attackSec: 0.04,
        decaySec: 1.9,
        gain: 0.09,
        pan,
        bus: this.musicGain,
      });
    }
  }

  /**
   * Play a lush ascending arpeggiated sanctuary chord shimmer on chord detection.
   * @param {Object} chordInfo
   * @param {Array<{ x: number, frequencyHz: number }>} notes
   */
  playChordResolved(chordInfo, notes = []) {
    this._recordCue('chord-resolved', {
      name: chordInfo?.name || 'Harmonic Chord',
      frequencies: notes.map((n) => n.frequencyHz),
    });

    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
        bus: this.musicGain,
      });
    });

    // High crystalline fifth crown shimmer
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
      bus: this.musicGain,
    });
  }

  /**
   * Play a celebratory ascending conservatory cadence on full wing suite completion.
   * @param {string} [wingTitle='Conservatory']
   */
  playProgressionComplete(wingTitle = 'Conservatory') {
    const frequencies = [523.25, 659.25, 783.99, 880.0, 1046.5];
    this._recordCue('progression-complete', { wingTitle, frequencies });

    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
        bus: this.musicGain,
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
    this._recordCue('snap-valid', { frequencyHz: 698.46, harmonyHz: 1046.5 });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
    this._recordCue('dissonance', { frequencies: [185, 196] });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
   * @param {number} sealIndex 1-based lit seal number
   * @param {number} totalSeals
   */
  playSealLit(sealIndex = 1, totalSeals = 3) {
    const base = 523.25 * Math.pow(1.12246, sealIndex);
    this._recordCue('gate-seal', { sealIndex, totalSeals, frequencyHz: base });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
    this._recordCue('spore-warning', { frequencyHz: 311.13 });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
    const base = (flower?.species?.frequencyHz || 523.25) * 0.48;
    this._recordCue('spore-muffled', { note: flower?.species?.note || '', frequencyHz: base });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
    this._recordCue('spore-purified', { frequencyHz: 783.99 });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
    const fanfare = [196.0, 392.0, 523.25, 659.25, 783.99, 1046.5];
    this._recordCue('gate-unlock', { gateTitle, frequencies: fanfare });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
        bus: this.musicGain,
      });
    });
  }

  /**
   * Play radiant multi-octave botanical celesta fanfare when completing the Grand Sanctuary.
   */
  playGrandVictory() {
    const arpeggio = [261.63, 392.0, 523.25, 659.25, 783.99, 880.0, 1046.5, 1318.51];
    this._recordCue('grand-victory', { frequencies: arpeggio });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
        bus: this.musicGain,
      });
    });
  }

  /**
   * Play soft descending twilight lament when the Spore Storm overtakes the sanctuary.
   */
  playGameOver() {
    const cadence = [392.0, 311.13, 261.63, 196.0];
    this._recordCue('game-over', { frequencies: cadence });
    if (!this.unlock() || this.settings.muted || this.settings.masterVolume <= 0) return;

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
        bus: this.musicGain,
      });
    });
  }

  /**
   * Start or gently release the subtle glass conservatory ambient pad.
   * @param {boolean} active
   */
  setChamberAmbient(active) {
    const next = Boolean(active);
    if (next === this._ambientActive) return;
    this._ambientActive = next;

    if (!next) {
      this._stopAmbientVoices();
      return;
    }
    if (!this.unlock() || this.settings.muted) return;

    this._stopAmbientVoices();
    const now = this.ctx.currentTime;
    for (const freq of [261.63, 392.0]) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.028, now + 1.4);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      this._ambientVoices.push({ osc, gain });
    }
  }

  /**
   * Cleanly release all active Web Audio nodes.
   */
  destroy() {
    this._stopAmbientVoices();
    if (this.ctx && typeof this.ctx.close === 'function') {
      this.ctx.close().catch(() => {});
    }
    this.ctx = null;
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

    // Soft glass-dome stereo delay tail
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.24;
    const fb = ctx.createGain();
    fb.gain.value = 0.26;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 0.3;

    this.reverbSend.connect(delay);
    delay.connect(filter);
    filter.connect(fb);
    fb.connect(delay);
    filter.connect(this.masterGain);

    this.musicGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);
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
    if (!this.ctx || !bus) return;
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
    if (this.reverbSend) {
      outputNode.connect(this.reverbSend);
    }

    osc1.onended = () => {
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
        // Ignore already stopped oscillators cleanly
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

