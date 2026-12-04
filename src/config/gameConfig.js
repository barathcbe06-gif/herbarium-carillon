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
    version: '0.8.0',
    phase: 8,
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
    WORLD_MAIN: 40,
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
      pauseCodes: ['KeyP', 'Escape'],
      controlsCodes: ['KeyH'],
    },
    legend: [
      { keys: 'Click / 1–4', action: 'Select & Strike Node' },
      { keys: 'Drag / Q & E', action: 'Move / Swap Carillon Node' },
      { keys: '← / → or A / D', action: 'Cycle Selection' },
      { keys: 'Space / Enter', action: 'Strike Selected Node' },
      { keys: 'C / Tab', action: 'Switch Interaction Mode' },
      { keys: 'B / R', action: 'Bloom All / Toggle Resonance' },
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
    slots: [
      { id: 'slot-1', index: 0, label: 'West Atrium', x: 245, y: 405, sealed: false, initialSpecies: 'lumina-lotus', initialCharge: 'positive' },
      { id: 'slot-2', index: 1, label: 'West Canopy', x: 410, y: 310, sealed: false, initialSpecies: 'amber-sunbell', initialCharge: 'negative' },
      { id: 'slot-3', index: 2, label: 'West Terrace', x: 555, y: 420, sealed: false, initialSpecies: null, initialCharge: null },
      { id: 'slot-4', index: 3, label: 'East Terrace', x: 725, y: 420, sealed: false, initialSpecies: null, initialCharge: null },
      { id: 'slot-5', index: 4, label: 'East Canopy', x: 870, y: 310, sealed: false, initialSpecies: 'velvet-iris', initialCharge: 'positive' },
      { id: 'slot-6', index: 5, label: 'East Atrium', x: 1035, y: 405, sealed: false, initialSpecies: 'crimson-camellia', initialCharge: 'harmonic' },
      { id: 'slot-sealed', index: 6, label: 'Sealed Crown', x: 640, y: 235, sealed: true, initialSpecies: null, initialCharge: null },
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
    qualityTier: 'high',
    calmMotion: false,
  },

  LEVELS: [
    {
      id: 'wing-1',
      roman: 'I',
      title: 'The Emerald Atrium',
      subtitle: 'Moonlit Glass Sanctuary',
      difficulty: 'Prelude',
      chords: '3 Harmonic Triads',
      accent: 'cyan',
      description:
        'Awaken forgotten bioluminescent lotus nodes beneath the cathedral skylight. Balance rail polarities to unseal the first acoustic gate.',
    },
    {
      id: 'wing-2',
      roman: 'II',
      title: 'The Sunken Bell-Dome',
      subtitle: 'Spore-Drift Conservatory',
      difficulty: 'Nocturne',
      chords: '4 Resonance Gates',
      accent: 'amber',
      description:
        'Navigate drifting amethyst spore currents across twin brass carillon rails while weaving complex botanical chords under pressure.',
    },
  ],

  FLOWERS: {
    defaultRadius: 46,
    bloomDurationSec: 0.68,
    strikeDurationSec: 0.72,
    charges: {
      positive: {
        key: 'positive',
        symbol: '+',
        label: 'Solar Positive',
        color: '#6ef2d6',
        ringColor: 'rgba(110, 242, 214, 0.78)',
      },
      negative: {
        key: 'negative',
        symbol: '−',
        label: 'Lunar Negative',
        color: '#ffbe5c',
        ringColor: 'rgba(255, 190, 92, 0.82)',
      },
      harmonic: {
        key: 'harmonic',
        symbol: '✦',
        label: 'Harmonic Neutral',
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
