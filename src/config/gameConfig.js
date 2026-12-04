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
    version: '0.4.0',
    phase: 4,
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
    GLASS_OVERLAY: 60,
    TRANSITION: 90,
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
