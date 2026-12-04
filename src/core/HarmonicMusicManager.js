import { clamp } from '../utils/math.js';

/**
 * Orchestrates musical chord detection, progression sequences per Conservatory Wing,
 * Web Audio cue playback, animated sound waves, golden resonance rings, and
 * synchronized strike & chord particle bursts.
 */
export class HarmonicMusicManager {
  /**
   * @param {Object} deps
   * @param {import('../config/gameConfig.js').GAME_CONFIG} deps.config
   * @param {import('./EventBus.js').EventBus} deps.eventBus
   * @param {import('../audio/AudioEngine.js').AudioEngine} deps.audioEngine
   * @param {import('../render/ParticleSystem.js').ParticleSystem} deps.particleSystem
   * @param {import('./SporeStormManager.js').SporeStormManager} [deps.sporeManager]
   */
  constructor({ config, eventBus, audioEngine, particleSystem, sporeManager = null }) {
    this.config = config;
    this.eventBus = eventBus;
    this.audioEngine = audioEngine;
    this.particleSystem = particleSystem;
    this.sporeManager = sporeManager;

    this.activeWingId = config.LEVELS[0].id;
    this.steps = [];
    this.currentStepIndex = 0;
    this.completedCount = 0;
    this.suiteCompleted = false;
    this.progressNotes = []; // Active step progress: [{ node, note, frequencyHz }]
    this.recentStrikes = []; // Free-chord sliding window: [{ node, note, frequencyHz, age }]
    this.lastDetectedChord = null; // { name, notes, age, maxAge }
    this.calmMotion = false;

    // Animated visualizer primitives
    /** @type {Array<Object>} */
    this.soundWaves = [];
    /** @type {Array<Object>} */
    this.goldenRings = [];
    /** @type {Array<Object>} */
    this.chordArcs = [];
    /** @type {Array<Object>} */
    this.nodeEqualizers = [];
    this.waveformEnergy = 0;

    this.loadWing(this.activeWingId);
  }

  /**
   * Initialize progression state cleanly for a given conservatory wing.
   * @param {string} wingId
   */
  loadWing(wingId) {
    this.activeWingId = wingId;
    const wingCfg = this.config.MUSIC?.wings?.[wingId] || this.config.MUSIC?.wings?.['wing-1'];
    this.steps = (wingCfg?.steps || []).map((step) => ({
      ...step,
      notes: [...step.notes],
    }));

    this.currentStepIndex = 0;
    this.completedCount = 0;
    this.suiteCompleted = false;
    this.progressNotes = [];
    this.recentStrikes = [];
    this.lastDetectedChord = null;
    this.soundWaves = [];
    this.goldenRings = [];
    this.chordArcs = [];
    this.nodeEqualizers = [];
    this.waveformEnergy = 0;

    this._emitProgressionState('wing-loaded');
  }

  /**
   * Restart the current wing's chord progression cleanly for replayability.
   */
  resetProgression() {
    this.loadWing(this.activeWingId);
  }

  /**
   * Return the active target chord step, or null once all steps are mastered.
   * @returns {Object | null}
   */
  getCurrentTargetStep() {
    if (this.suiteCompleted || this.currentStepIndex >= this.steps.length) {
      return null;
    }
    return this.steps[this.currentStepIndex];
  }

  /**
   * Process a flower strike: play Web Audio note, emit synchronized waves/rings/particles,
   * and evaluate both progression advancement and free chord resonance.
   * @param {Object} flower
   * @returns {{ note: string, stepMatched: boolean, chordResolved: Object | null, suiteCompleted: boolean }}
   */
  recordStrike(flower) {
    if (!flower || !flower.species) {
      return { note: '', stepMatched: false, chordResolved: null, suiteCompleted: this.suiteCompleted, blockedBySpore: false };
    }

    if (flower.isContaminated) {
      this.audioEngine.playSporeMuffled(flower);
      const cleanseRes = this.sporeManager
        ? this.sporeManager.cleanseNode(flower)
        : { cleansed: flower.cleanseSpores(this.config.SPORES?.cleanseStrikeDelta ?? 0.34), recovered: !flower.isContaminated };

      const msg = cleanseRes.recovered
        ? `✦ ${flower.species.name} shaken free of Spores!`
        : `⚠ ${flower.species.name} Spore-Clogged · Shake again, drag clear, or Bloom All (B)`;

      this.eventBus.emit('music:strike-damped', {
        flower,
        sporeLevel: flower.sporeLevel,
        recovered: cleanseRes.recovered,
        message: msg,
      });

      return {
        note: flower.species.note,
        stepMatched: false,
        chordResolved: null,
        suiteCompleted: this.suiteCompleted,
        blockedBySpore: true,
        purifiedOnStrike: cleanseRes.recovered,
        message: msg,
      };
    }

    const note = flower.species.note;
    const frequencyHz = flower.species.frequencyHz || 523.25;
    const targetStep = this.getCurrentTargetStep();
    let stepMatched = false;
    let chordResolved = null;

    // 1. Track recent note window for free chord naming
    this.recentStrikes.push({ node: flower, note, frequencyHz, age: 0 });
    if (this.recentStrikes.length > 6) {
      this.recentStrikes.shift();
    }

    // 2. Evaluate Progression Step matching
    if (targetStep) {
      const nextIndex = this.progressNotes.length;
      const expectedNote = targetStep.notes[nextIndex];
      const prevEntry = nextIndex > 0 ? this.progressNotes[nextIndex - 1] : null;

      if (note === expectedNote) {
        this.progressNotes.push({ node: flower, note, frequencyHz });
        stepMatched = true;
      } else if (prevEntry && note === prevEntry.note) {
        // Re-plucking the same note keeps partial phrase steady without breaking flow
        stepMatched = true;
      } else if (note === targetStep.notes[0]) {
        // Clean restart from root note of current chord target
        this.progressNotes = [{ node: flower, note, frequencyHz }];
        stepMatched = true;
      } else {
        this.progressNotes = [];
      }
    }

    // 3. Synchronized Web Audio tone + animated sound waves + strike bursts
    this.audioEngine.playFlowerStrike(flower, { stepMatch: stepMatched });
    this._spawnStrikeVisuals(flower, stepMatched);
    this.waveformEnergy = clamp(this.waveformEnergy + (stepMatched ? 0.52 : 0.35), 0, 1.35);

    this.eventBus.emit('music:note-struck', {
      flower,
      note,
      frequencyHz,
      stepMatched,
    });

    // 4. Check Progression Step Completion
    if (targetStep && this.progressNotes.length === targetStep.notes.length) {
      const matchedItems = [...this.progressNotes];
      this.completedCount += 1;
      this.currentStepIndex += 1;
      this.progressNotes = [];
      this.suiteCompleted = this.currentStepIndex >= this.steps.length;

      chordResolved = {
        name: targetStep.name,
        notes: matchedItems.map((m) => m.note),
        nodes: matchedItems.map((m) => m.node),
        isProgressionStep: true,
        suiteCompleted: this.suiteCompleted,
      };

      this._celebrateChordResolution(chordResolved, matchedItems);
    } else {
      // Detect spontaneous named chords during free play when not actively mid-phrase
      const freeChord =
        this.suiteCompleted || this.progressNotes.length === 0 ? this._detectFreeChord() : null;
      if (freeChord) {
        chordResolved = freeChord;
        this._celebrateChordResolution(freeChord, freeChord.items);
      } else {
        this._emitProgressionState(stepMatched ? 'note-matched' : 'phrase-reset');
      }
    }

    return {
      note,
      stepMatched,
      chordResolved,
      suiteCompleted: this.suiteCompleted,
    };
  }

  /**
   * Trigger subtle acoustic feedback when a node snaps validly or collides.
   * @param {boolean} valid
   */
  recordMoveFeedback(valid) {
    this.audioEngine.playMoveSnap(valid);
  }

  /**
   * Advance all animated sound waves, golden resonance rings, chord constellation arcs,
   * note decay windows, and visualizer energy smoothly.
   * @param {number} dt
   */
  update(dt) {
    const stepDt = clamp(dt, 0, 0.1);
    const motion = this.calmMotion ? 0.45 : 1;

    this.waveformEnergy = Math.max(0, this.waveformEnergy - stepDt * 0.72);

    const maxWindow = this.config.MUSIC?.sequenceWindowSec ?? 5.5;
    for (let i = this.recentStrikes.length - 1; i >= 0; i -= 1) {
      this.recentStrikes[i].age += stepDt;
      if (this.recentStrikes[i].age >= maxWindow) {
        this.recentStrikes.splice(i, 1);
      }
    }

    if (this.lastDetectedChord) {
      this.lastDetectedChord.age += stepDt;
      if (this.lastDetectedChord.age >= this.lastDetectedChord.maxAge) {
        this.lastDetectedChord = null;
      }
    }

    this._tickVisualList(this.soundWaves, stepDt * motion);
    this._tickVisualList(this.goldenRings, stepDt * motion);
    this._tickVisualList(this.chordArcs, stepDt * motion);
    this._tickVisualList(this.nodeEqualizers, stepDt);
  }

  /**
   * Snapshot current chord progression status for HUD telemetry.
   * @returns {Object}
   */
  getProgressionState() {
    const activeStep = this.getCurrentTargetStep();
    return {
      wingId: this.activeWingId,
      steps: this.steps,
      currentStepIndex: this.currentStepIndex,
      totalSteps: this.steps.length,
      completedCount: this.completedCount,
      suiteCompleted: this.suiteCompleted,
      activeStep,
      matchedCount: this.progressNotes.length,
      lastDetectedChord: this.lastDetectedChord,
    };
  }

  _spawnStrikeVisuals(flower, isStepMatch) {
    const { palette } = flower.species;
    const pitchNormalized = clamp(((flower.species.frequencyHz || 523) - 500) / 400, 0, 1);

    // 1. Frequency-modulated expanding acoustic wave ring
    this.soundWaves.push({
      x: flower.x,
      y: flower.y,
      startRadius: flower.radius * 0.65,
      endRadius: flower.radius * (isStepMatch ? 4.1 : 3.3),
      lobes: Math.round(6 + pitchNormalized * 6),
      amp: isStepMatch ? 6.5 : 4.5,
      phase: Math.random() * Math.PI * 2,
      color: isStepMatch ? this.config.PALETTE.gold.bright : palette.core,
      age: 0,
      maxAge: isStepMatch ? 1.15 : 0.9,
    });

    // 2. Crisp note spectrum halo around struck node
    this.nodeEqualizers.push({
      node: flower,
      color: palette.core,
      goldTint: isStepMatch,
      age: 0,
      maxAge: 0.95,
    });

    // 3. Single golden inner ring if matching target progression note
    if (isStepMatch) {
      this.goldenRings.push({
        x: flower.x,
        y: flower.y,
        startRadius: flower.radius * 0.85,
        endRadius: flower.radius * 3.1,
        doubleFiligree: false,
        age: 0,
        maxAge: 1.05,
      });
    }

    // 4. Synchronized musical spark + golden pollen burst
    this.particleSystem.burst(flower.x, flower.y, isStepMatch ? 18 : 11, 'spark', {
      colors: isStepMatch ? ['gold', flower.species.glowKey] : [flower.species.glowKey],
      minSpeed: 40,
      maxSpeed: isStepMatch ? 145 : 105,
      sizeScale: isStepMatch ? 1.05 : 0.85,
    });
  }

  _celebrateChordResolution(chordInfo, items) {
    const sustainSec = this.config.MUSIC?.chordSustainSec ?? 2.2;
    if (chordInfo.isProgressionStep || chordInfo.notes.length >= 4) {
      this.recentStrikes = [];
    }
    this.lastDetectedChord = {
      name: chordInfo.name,
      notes: chordInfo.notes,
      age: 0,
      maxAge: sustainSec,
    };
    this.waveformEnergy = 1.4;

    if (chordInfo.suiteCompleted) {
      const level = this.config.LEVELS.find((l) => l.id === this.activeWingId);
      this.audioEngine.playProgressionComplete(level?.title || 'Conservatory');
    } else {
      this.audioEngine.playChordResolved(chordInfo, items);
    }

    // Synchronized Golden Resonance Rings & gold/cyan particle bursts across EVERY node in the chord
    const uniqueNodes = [];
    for (const entry of items) {
      const node = entry.node;
      if (!node || uniqueNodes.includes(node)) continue;
      uniqueNodes.push(node);

      node.setResonating(true);
      this.goldenRings.push({
        x: node.x,
        y: node.y,
        startRadius: node.radius * 0.9,
        endRadius: node.radius * 4.5,
        doubleFiligree: true,
        age: 0,
        maxAge: 1.55,
      });

      this.soundWaves.push({
        x: node.x,
        y: node.y,
        startRadius: node.radius * 0.7,
        endRadius: node.radius * 4.9,
        lobes: 12,
        amp: 7.5,
        phase: 0,
        color: this.config.PALETTE.gold.pale,
        age: 0,
        maxAge: 1.35,
      });

      this.particleSystem.burst(node.x, node.y, 24, 'spark', {
        colors: ['gold', node.species.glowKey, 'gold'],
        minSpeed: 55,
        maxSpeed: 165,
        sizeScale: 1.15,
      });
    }

    // Golden harmonic chord arcs linking every note in the resolved chord
    for (let i = 0; i < uniqueNodes.length; i += 1) {
      const a = uniqueNodes[i];
      const b = uniqueNodes[(i + 1) % uniqueNodes.length];
      if (a !== b) {
        this.chordArcs.push({
          fromNode: a,
          toNode: b,
          age: 0,
          maxAge: 1.65,
        });
      }
    }

    this.eventBus.emit('music:chord-resolved', chordInfo);
    this._emitProgressionState(chordInfo.suiteCompleted ? 'suite-complete' : 'chord-resolved');
  }

  _detectFreeChord() {
    const namedChords = this.config.MUSIC?.namedChords || {};
    if (this.recentStrikes.length < 3) return null;

    // Inspect trailing 4-note tetrad first, then 3-note triads inside active time window
    for (const size of [4, 3]) {
      if (this.recentStrikes.length < size) continue;
      const slice = this.recentStrikes.slice(-size);
      const uniqueNotes = new Set(slice.map((s) => s.note));
      if (uniqueNotes.size !== size) continue;

      const sortedKey = [...uniqueNotes]
        .sort((a, b) => this._pitchOrder(a) - this._pitchOrder(b))
        .join('-');

      if (namedChords[sortedKey]) {
        // Consume buffer on full 4-note tetrad; preserve 3-note window so adding the 4th note upgrades cleanly
        if (size === 4) {
          this.recentStrikes = [];
        }
        return {
          name: namedChords[sortedKey],
          notes: slice.map((s) => s.note),
          nodes: slice.map((s) => s.node),
          items: slice,
          isProgressionStep: false,
          suiteCompleted: this.suiteCompleted,
        };
      }
    }
    return null;
  }

  _pitchOrder(note) {
    const order = { C5: 1, E5: 2, G5: 3, A5: 4 };
    return order[note] || 99;
  }

  _emitProgressionState(reason) {
    this.eventBus.emit('music:progression-update', {
      reason,
      ...this.getProgressionState(),
    });
  }

  _tickVisualList(list, dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      list[i].age += dt;
      if (list[i].age >= list[i].maxAge) {
        list.splice(i, 1);
      }
    }
  }
}
