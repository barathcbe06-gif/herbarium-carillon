import { deepFreeze } from '../utils/math.js';

/**
 * Centralized, immutable configuration for HERBARIUM CARILLON.
 * Synchronizes viewport geometry, rendering limits, palette tokens,
 * typography stacks, audio defaults, and core asset manifests.
 */
export const GAME_CONFIG = deepFreeze({
  META: {
    id: 'G15550',
    title: 'HERBARIUM CARILLON',
    subtitle: 'The Symphony of Forgotten Blooms',
    genre: 'Action-Puzzle',
    version: '0.1.0',
    phase: 1,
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

