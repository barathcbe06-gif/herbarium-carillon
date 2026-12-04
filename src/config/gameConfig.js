import { deepFreeze } from '../utils/math.js';

/**
 * Centralized, immutable configuration for HERBARIUM CARILLON.
 * Synchronizes viewport geometry, rendering layers, particle budgets,
 * performance thresholds, palette tokens, typography, audio, and assets.
 */
export const GAME_CONFIG = deepFreeze({
  META: {
    id: 'G15550',
    title: 'HERBARIUM CARILLON',
    subtitle: 'The Symphony of Forgotten Blooms',
    genre: 'Action-Puzzle',
    version: '0.15.0',
    phase: 15,
  },

  VIEWPORT: {
    logicalWidth: 1280,
    logicalHeight: 720,
    minWidth: 320,
    minHeight: 420,
    maxDpr: 2,
    safePadding: 36,
    breakpoints: {
      compactWidth: 640,
      tabletWidth: 1024,
    },
  },

  LOOP: {
    targetFps: 60,
    maxDeltaSec: 0.05,
    pauseOnHidden: true,
  },

  LAYERS: {
    DEEP_BACKGROUND: 0,
    CONSERVATORY_DEPTH: 10,
    CONSERVATORY_SCENERY: 15,
    ATMOSPHERE_RAYS: 20,
    PARTICLES_BACK: 30,
    SPORE_CLOUDS: 33,
    RAIL_NETWORK: 36,
    ACOUSTIC_GATE: 37,
    RESONANCE_FX: 38,
    MUSIC_VISUALIZER: 39,
    WORLD_MAIN: 40,
    COLLISION_FX: 45,
    SPORE_OVERLAY: 46,
    LEVEL_GUIDE: 47,
    PARTICLES_FRONT: 50,
    INTERACTION_FX: 55,
    GLASS_OVERLAY: 60,
    TRANSITION: 90,
  },

  INTERACTION: {
    strikeCooldownSec: 0.24,
    feedbackDurationSec: 0.65,
    tapRippleDurationSec: 0.55,
    floatingLabelDurationSec: 0.95,
    validColor: '#5ce8b5',
    invalidColor: '#e86b7a',
  },

  INPUT: {
    ignoreKeyRepeat: true,
    pointerDebounceMs: 80,
    keyboardActionDebounceMs: 110,
    pauseDebounceMs: 220,
    bindings: {
      slotCodes: [
        ['Digit1', 'Numpad1'],
        ['Digit2', 'Numpad2'],
        ['Digit3', 'Numpad3'],
        ['Digit4', 'Numpad4'],
      ],
      prevCodes: ['ArrowLeft', 'KeyA'],
      nextCodes: ['ArrowRight', 'KeyD'],
      movePrevCodes: ['KeyQ', 'BracketLeft'],
      moveNextCodes: ['KeyE', 'BracketRight'],
      strikeCodes: ['Space', 'Enter'],
      clearCodes: ['Backspace'],
      modeCodes: ['KeyC', 'Tab'],
      bloomCodes: ['KeyB'],
      resonateCodes: ['KeyR'],
      muteCodes: ['KeyM'],
      pauseCodes: ['KeyP', 'Escape'],
      controlsCodes: ['KeyH'],
    },
    legend: [
      { keys: 'Click / 1–4', action: 'Select & Strike Node' },
      { keys: 'Drag / Q & E', action: 'Move / Swap Carillon Node' },
      { keys: '← / → or A / D', action: 'Cycle Selection' },
      { keys: 'Space / Enter', action: 'Strike Selected Node' },
      { keys: 'C / Tab', action: 'Switch Interaction Mode' },
      { keys: 'B / R / M', action: 'Bloom / Resonate / Mute Audio' },
      { keys: 'P / Esc', action: 'Pause / Resume Conservatory' },
      { keys: 'H', action: 'Controls & Field Guide' },
    ],
  },

  CARILLON: {
    dragThresholdPx: 8,
    snapRadius: 74,
    moveSmoothSpeed: 13,
    bounds: {
      minX: 110,
      maxX: 1170,
      minY: 165,
      maxY: 545,
    },
    wings: {
      'wing-1': {
        junction: { x: 435, y: 355, label: 'Harmonic Splitter' },
        rails: [
          {
            id: 'rail-root',
            name: 'West Root',
            lane: 'trunk',
            color: '#6ef2d6',
            start: { x: 140, y: 355 },
            control: { x: 285, y: 355 },
            end: { x: 435, y: 355 },
            indicator: { x: 118, y: 355 },
          },
          {
            id: 'rail-upper',
            name: 'Upper Lane',
            lane: 'upper-split',
            color: '#ebd08b',
            start: { x: 435, y: 355 },
            control: { x: 495, y: 250 },
            end: { x: 1055, y: 250 },
            indicator: { x: 1098, y: 250 },
          },
          {
            id: 'rail-lower',
            name: 'Lower Lane',
            lane: 'lower-split',
            color: '#3fe09c',
            start: { x: 435, y: 355 },
            control: { x: 495, y: 455 },
            end: { x: 1055, y: 455 },
            indicator: { x: 1098, y: 455 },
          },
        ],
        slots: [
          { id: 'w1-r1', index: 0, railId: 'rail-root', label: 'Root I', x: 215, y: 355, sealed: false, initialSpecies: 'lumina-lotus', initialCharge: 'positive' },
          { id: 'w1-r2', index: 1, railId: 'rail-root', label: 'Root II', x: 345, y: 355, sealed: false, initialSpecies: null, initialCharge: null },
          { id: 'w1-u1', index: 2, railId: 'rail-upper', label: 'Upper I', x: 595, y: 250, sealed: false, initialSpecies: 'amber-sunbell', initialCharge: 'negative' },
          { id: 'w1-u2', index: 3, railId: 'rail-upper', label: 'Upper II', x: 780, y: 250, sealed: false, initialSpecies: null, initialCharge: null },
          { id: 'w1-u3', index: 4, railId: 'rail-upper', label: 'Upper III', x: 965, y: 250, sealed: false, initialSpecies: 'velvet-iris', initialCharge: 'positive' },
          { id: 'w1-l1', index: 5, railId: 'rail-lower', label: 'Lower I', x: 595, y: 455, sealed: false, initialSpecies: null, initialCharge: null },
          { id: 'w1-l2', index: 6, railId: 'rail-lower', label: 'Lower II', x: 780, y: 455, sealed: false, initialSpecies: 'crimson-camellia', initialCharge: 'harmonic' },
          { id: 'w1-l3', index: 7, railId: 'rail-lower', label: 'Sealed Crown', x: 965, y: 455, sealed: true, initialSpecies: null, initialCharge: null },
        ],
      },
      'wing-2': {
        junction: { x: 435, y: 355, label: 'Nocturne Splitter' },
        rails: [
          {
            id: 'rail-root',
            name: 'West Root',
            lane: 'trunk',
            color: '#ffbe5c',
            start: { x: 140, y: 355 },
            control: { x: 285, y: 355 },
            end: { x: 435, y: 355 },
            indicator: { x: 118, y: 355 },
          },
          {
            id: 'rail-upper',
            name: 'Upper Lane',
            lane: 'upper-split',
            color: '#ebd08b',
            start: { x: 435, y: 355 },
            control: { x: 495, y: 250 },
            end: { x: 1055, y: 250 },
            indicator: { x: 1098, y: 250 },
          },
          {
            id: 'rail-lower',
            name: 'Lower Lane',
            lane: 'lower-split',
            color: '#a88bff',
            start: { x: 435, y: 355 },
            control: { x: 495, y: 455 },
            end: { x: 1055, y: 455 },
            indicator: { x: 1098, y: 455 },
          },
        ],
        slots: [
          { id: 'w2-r1', index: 0, railId: 'rail-root', label: 'Root I', x: 215, y: 355, sealed: false, initialSpecies: 'amber-sunbell', initialCharge: 'negative' },
          { id: 'w2-r2', index: 1, railId: 'rail-root', label: 'Root II', x: 345, y: 355, sealed: false, initialSpecies: 'crimson-camellia', initialCharge: 'harmonic' },
          { id: 'w2-u1', index: 2, railId: 'rail-upper', label: 'Upper I', x: 595, y: 250, sealed: false, initialSpecies: 'lumina-lotus', initialCharge: 'positive' },
          { id: 'w2-u2', index: 3, railId: 'rail-upper', label: 'Spore Lock', x: 780, y: 250, sealed: true, initialSpecies: null, initialCharge: null },
          { id: 'w2-u3', index: 4, railId: 'rail-upper', label: 'Upper III', x: 965, y: 250, sealed: false, initialSpecies: null, initialCharge: null },
          { id: 'w2-l1', index: 5, railId: 'rail-lower', label: 'Lower I', x: 595, y: 455, sealed: false, initialSpecies: null, initialCharge: null },
          { id: 'w2-l2', index: 6, railId: 'rail-lower', label: 'Lower II', x: 780, y: 455, sealed: false, initialSpecies: 'velvet-iris', initialCharge: 'positive' },
          { id: 'w2-l3', index: 7, railId: 'rail-lower', label: 'Lower III', x: 965, y: 455, sealed: false, initialSpecies: null, initialCharge: null },
        ],
      },
    },
    slots: [
      { id: 'w1-r1', index: 0, railId: 'rail-root', label: 'Root I', x: 215, y: 355, sealed: false, initialSpecies: 'lumina-lotus', initialCharge: 'positive' },
      { id: 'w1-r2', index: 1, railId: 'rail-root', label: 'Root II', x: 345, y: 355, sealed: false, initialSpecies: null, initialCharge: null },
      { id: 'w1-u1', index: 2, railId: 'rail-upper', label: 'Upper I', x: 595, y: 250, sealed: false, initialSpecies: 'amber-sunbell', initialCharge: 'negative' },
      { id: 'w1-u2', index: 3, railId: 'rail-upper', label: 'Upper II', x: 780, y: 250, sealed: false, initialSpecies: null, initialCharge: null },
      { id: 'w1-u3', index: 4, railId: 'rail-upper', label: 'Upper III', x: 965, y: 250, sealed: false, initialSpecies: 'velvet-iris', initialCharge: 'positive' },
      { id: 'w1-l1', index: 5, railId: 'rail-lower', label: 'Lower I', x: 595, y: 455, sealed: false, initialSpecies: null, initialCharge: null },
      { id: 'w1-l2', index: 6, railId: 'rail-lower', label: 'Lower II', x: 780, y: 455, sealed: false, initialSpecies: 'crimson-camellia', initialCharge: 'harmonic' },
      { id: 'w1-l3', index: 7, railId: 'rail-lower', label: 'Sealed Crown', x: 965, y: 455, sealed: true, initialSpecies: null, initialCharge: null },
    ],
  },

  PARTICLES: {
    poolSize: 200,
    ambientPollenTarget: 50,
    ambientMistTarget: 16,
    ambientDustTarget: 26,
  },

  CONSERVATORY: {
    parallaxBack: 6,
    parallaxMid: 13,
    parallaxFore: 22,
    glassReflectionAlpha: 0.09,
  },

  TRANSITIONS: {
    defaultStyle: 'iris-bloom',
    durationOutSec: 0.45,
    durationInSec: 0.55,
  },

  PERFORMANCE: {
    adaptiveEnabled: true,
    sampleWindow: 45,
    telemetryIntervalSec: 0.5,
    downgradeFrameMs: 24,
    upgradeFrameMs: 17.5,
    tierCooldownSec: 3.0,
    tiers: {
      high: {
        label: 'High',
        maxDpr: 2,
        particleScale: 1.0,
        volumetricRays: true,
        glassReflections: true,
      },
      balanced: {
        label: 'Balanced',
        maxDpr: 1.5,
        particleScale: 0.7,
        volumetricRays: true,
        glassReflections: true,
      },
      eco: {
        label: 'Eco',
        maxDpr: 1,
        particleScale: 0.45,
        volumetricRays: false,
        glassReflections: false,
      },
    },
  },

  PALETTE: {
    emerald: {
      abyss: '#030d09',
      deep: '#071d15',
      mid: '#0c2e22',
      rich: '#134232',
      moss: '#1b5440',
    },
    gold: {
      pale: '#f7e9c6',
      bright: '#ebd08b',
      antique: '#c9a45c',
      burnished: '#9a7432',
      shadow: '#5e4419',
    },
    lumina: {
      cyan: '#6ef2d6',
      jade: '#3fe09c',
      amber: '#ffbe5c',
      rose: '#f07fb2',
      violet: '#a88bff',
    },
    text: {
      primary: '#f4efe3',
      secondary: '#c5d4cb',
      muted: '#7f9c8d',
    },
  },

  TYPOGRAPHY: {
    display: "'Cormorant Garamond', 'Cinzel', 'Palatino Linotype', Georgia, serif",
    sans: "'Plus Jakarta Sans', 'Inter', 'Segoe UI', system-ui, sans-serif",
    mono: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
  },

  AUDIO: {
    masterVolume: 0.8,
    musicVolume: 0.65,
    sfxVolume: 0.85,
    referenceA4Hz: 440,
  },

  STORAGE_KEYS: {
    settings: 'herbarium_carillon_settings_v1',
  },

  SETTINGS_DEFAULTS: {
    masterVolume: 80,
    musicVolume: 65,
    sfxVolume: 85,
    muted: false,
    qualityTier: 'high',
    calmMotion: false,
  },

  LEVELS: [
    {
      id: 'wing-1',
      roman: 'I',
      title: 'The Forgotten Greenhouse',
      subtitle: 'Abandoned Glass Conservatory',
      difficulty: 'Chapter I · Prelude',
      chords: '3 Harmonic Chords',
      accent: 'cyan',
      prologue:
        'Stepping beneath fractured glass arches, you find four ancient musical blooms slumbering in silver mist. Though silenced for decades, their petals still hold the conservatory’s forgotten chords.',
      description:
        'Awaken the Forgotten Greenhouse: strike luminous blooms, align split-lane rail polarities without collision, weather the spore breeze, and unseal the first acoustic gate.',
    },
    {
      id: 'wing-2',
      roman: 'II',
      title: 'The Sunken Bell-Dome',
      subtitle: 'Spore-Drift Conservatory',
      difficulty: 'Nocturne',
      chords: '4 Resonance Gates',
      accent: 'amber',
      prologue:
        'Deeper inside the glass labyrinth, drifting amethyst spores swirl around dual resonance circuits. Balance every charge with precision to awaken the Bell-Dome Gate.',
      description:
        'Navigate drifting amethyst spore currents across twin brass carillon rails while weaving complex botanical chords under pressure.',
    },
  ],

  LEVEL_CAMPAIGN: {
    'wing-1': {
      introEyebrow: 'Chapter I · Awakening Story',
      introTitle: 'The Forgotten Greenhouse',
      introStory:
        'You push open the ivy-bound doors of an abandoned botanical conservatory. Beneath moonlit glass domes, forgotten carillon flowers still remember ancient melodies waiting to be struck.',
      completionTitle: 'The Forgotten Greenhouse Restored',
      completionSubtitle:
        'Sunlight and golden music pour through the unsealed archway as the conservatory awakens once more.',
      steps: [
        {
          id: 'strike-bloom',
          title: 'Awaken a Slumbering Bloom',
          instruction: 'Click Lumina Lotus (or press 1) to strike its C5 crystal chime.',
          hint: 'Every flower carries an original note (C5, E5, G5, A5) and a magnetic charge.',
          targetSpeciesId: 'lumina-lotus',
          targetSlotIndex: null,
        },
        {
          id: 'align-carillon',
          title: 'Harmonize the Split-Lane Rails',
          instruction: 'Drag Lumina Lotus (+) or press E to place it on Lower Lane (Lower I) beside Harmonic Camellia (✦).',
          hint: 'Polarity Rule: Identical (+) blooms cannot share Upper Lane — Harmonic (✦) stabilizes either charge!',
          targetSpeciesId: 'lumina-lotus',
          targetSlotIndex: 5,
        },
        {
          id: 'first-chord',
          title: 'Weave the First Chord Seal (1/3)',
          instruction: 'Strike Lumina Lotus (C5), then Amber Sunbell (E5) to weave the Sunlit Dyad.',
          hint: 'Matching the active progression lights Seal 1/3 on the East Acoustic Gate.',
          targetSpeciesId: null,
          targetSlotIndex: null,
        },
        {
          id: 'triad-and-spores',
          title: 'Complete the Emerald Triad & Clear Spores (2/3)',
          instruction: 'Strike C5 → E5 → G5 (Lotus → Sunbell → Iris). If violet Spore Drift gathers, press B or drag clear!',
          hint: 'Tip: Spore clouds telegraph in gold before forming so you always have time to react.',
          targetSpeciesId: null,
          targetSlotIndex: null,
        },
        {
          id: 'unseal-gate',
          title: 'Unseal the First Acoustic Gate (3/3)',
          instruction: 'Perform the final Cathedral Bloom (C5 → E5 → A5) to unlock the Atrium Chord-Gate!',
          hint: 'Watch the brass tumblers lock and golden sunlight flood the conservatory.',
          targetSpeciesId: null,
          targetSlotIndex: null,
        },
      ],
    },
  },

  FLOWERS: {
    defaultRadius: 46,
    bloomDurationSec: 0.68,
    strikeDurationSec: 0.72,
    charges: {
      positive: {
        key: 'positive',
        symbol: '+',
        label: 'Solar Positive',
        shortLabel: 'Solar (+)',
        ruleHint: 'Never place two Solar (+) blooms on the same rail.',
        color: '#6ef2d6',
        ringColor: 'rgba(110, 242, 214, 0.78)',
      },
      negative: {
        key: 'negative',
        symbol: '−',
        label: 'Lunar Negative',
        shortLabel: 'Lunar (−)',
        ruleHint: 'Never place two Lunar (−) blooms on the same rail.',
        color: '#ffbe5c',
        ringColor: 'rgba(255, 190, 92, 0.82)',
      },
      harmonic: {
        key: 'harmonic',
        symbol: '✦',
        label: 'Harmonic Neutral',
        shortLabel: 'Harmonic (✦)',
        ruleHint: 'Wildcard bloom: harmonizes safely with (+) or (−) on any rail.',
        color: '#f07fb2',
        ringColor: 'rgba(240, 127, 178, 0.82)',
      },
    },
    species: {
      'lumina-lotus': {
        id: 'lumina-lotus',
        name: 'Lumina Lotus',
        note: 'C5',
        frequencyHz: 523.25,
        defaultCharge: 'positive',
        glowKey: 'cyan',
        palette: {
          petalBase: '#0e4c3d',
          petalMid: '#2dc69b',
          petalTip: '#aefcf0',
          vein: '#d8fff8',
          core: '#6ef2d6',
          rim: '#ebd08b',
        },
      },
      'amber-sunbell': {
        id: 'amber-sunbell',
        name: 'Amber Sunbell',
        note: 'E5',
        frequencyHz: 659.25,
        defaultCharge: 'negative',
        glowKey: 'amber',
        palette: {
          petalBase: '#5e3812',
          petalMid: '#d98c2b',
          petalTip: '#ffe6a6',
          vein: '#fff4d4',
          core: '#ffbe5c',
          rim: '#f7e9c6',
        },
      },
      'velvet-iris': {
        id: 'velvet-iris',
        name: 'Velvet Iris',
        note: 'G5',
        frequencyHz: 783.99,
        defaultCharge: 'positive',
        glowKey: 'violet',
        palette: {
          petalBase: '#271e57',
          petalMid: '#795ce0',
          petalTip: '#e1d4ff',
          vein: '#f4eeff',
          core: '#a88bff',
          rim: '#ebd08b',
        },
      },
      'crimson-camellia': {
        id: 'crimson-camellia',
        name: 'Rosette Camellia',
        note: 'A5',
        frequencyHz: 880.0,
        defaultCharge: 'harmonic',
        glowKey: 'rose',
        palette: {
          petalBase: '#5c1c3b',
          petalMid: '#cc4e88',
          petalTip: '#ffd2e7',
          vein: '#fff0f7',
          core: '#f07fb2',
          rim: '#f7e9c6',
        },
      },
    },
  },

  RESONANCE: {
    warningHoldSec: 1.5,
    bridgeAmplitude: 7,
    bridgeWaveFreq: 4.5,
  },

  COLLISION: {
    railContactRadius: 56,
    railRepulsionRadius: 62,
    nodeSeparationRadius: 72,
    barrierArcSpan: 0.2,
    warningHoldSec: 1.5,
  },

  MUSIC: {
    sequenceWindowSec: 5.5,
    chordSustainSec: 2.2,
    namedChords: {
      'C5-E5': 'Sunlit Dyad',
      'E5-G5': 'Nocturne Third',
      'C5-G5': 'Crystal Fifth',
      'C5-E5-G5': 'Emerald C-Major Triad',
      'C5-E5-A5': 'Cathedral Am6/C Triad',
      'C5-G5-A5': 'Suspended Sky Triad',
      'E5-G5-A5': 'Botanical E-Minor Add4',
      'C5-E5-G5-A5': 'Grand Carillon Tetrad',
    },
    wings: {
      'wing-1': {
        steps: [
          { id: 'w1-step-1', name: 'Sunlit Dyad', notes: ['C5', 'E5'] },
          { id: 'w1-step-2', name: 'Emerald Triad', notes: ['C5', 'E5', 'G5'] },
          { id: 'w1-step-3', name: 'Cathedral Bloom', notes: ['C5', 'E5', 'A5'] },
        ],
      },
      'wing-2': {
        steps: [
          { id: 'w2-step-1', name: 'Nocturne Third', notes: ['E5', 'G5'] },
          { id: 'w2-step-2', name: 'Suspended Chime', notes: ['C5', 'G5', 'A5'] },
          { id: 'w2-step-3', name: 'Dusk Cadence', notes: ['E5', 'G5', 'A5'] },
          { id: 'w2-step-4', name: 'Grand Carillon', notes: ['C5', 'E5', 'G5', 'A5'] },
        ],
      },
    },
  },

  GATES: {
    unlockDurationSec: 1.3,
    openDurationSec: 1.15,
    waveLifetimeSec: 1.4,
    wings: {
      'wing-1': {
        id: 'gate-emerald-arch',
        title: 'Atrium Chord-Gate',
        x: 1202,
        y: 352,
        width: 102,
        height: 266,
        requiredSeals: 3,
        accent: '#5ce8b5',
      },
      'wing-2': {
        id: 'gate-nocturne-sanctum',
        title: 'Bell-Dome Sanctum Gate',
        x: 1202,
        y: 352,
        width: 102,
        height: 266,
        requiredSeals: 4,
        accent: '#ffbe5c',
      },
    },
  },

  SPORES: {
    infectionThreshold: 0.72,
    warningThreshold: 0.22,
    recoveryThreshold: 0.48,
    cleanseStrikeDelta: 0.34,
    bloomDisperseRatio: 0.35,
    maxEscalationMultiplier: 1.35,
    escalationSpanSec: 90,
    cloudRadiusRange: [108, 134],
    wings: {
      'wing-1': {
        graceSec: 6.0,
        cadenceSec: 12.5,
        maxActiveClouds: 1,
        telegraphSec: 2.8,
        cloudDurationSec: 10.5,
        driftSpeed: 28,
        contaminationRate: 0.22,
        purifyRate: 0.34,
      },
      'wing-2': {
        graceSec: 4.5,
        cadenceSec: 9.2,
        maxActiveClouds: 2,
        telegraphSec: 2.2,
        cloudDurationSec: 12.0,
        driftSpeed: 40,
        contaminationRate: 0.28,
        purifyRate: 0.3,
      },
    },
  },

  ASSETS: {
    manifest: [
      {
        key: 'botanical-crest',
        type: 'image',
        src: './assets/images/crest.svg',
      },
      {
        key: 'conservatory-vignette',
        type: 'procedural',
        width: 512,
        height: 512,
      },
      {
        key: 'filigree-corner',
        type: 'procedural',
        width: 128,
        height: 128,
      },
    ],
  },

  DEBUG: {
    exposeAppGlobal: true,
    logLifecycle: false,
  },
});
