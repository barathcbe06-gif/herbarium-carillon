# G15550 – HERBARIUM CARILLON

> *The Symphony of Forgotten Blooms*

A botanical musical action-puzzle adventure built with **HTML5 Canvas**, **CSS3**, **Vanilla JavaScript (ES Modules)**, and the **Web Audio API**.

---

## Creative Direction & Identity

- **Title:** HERBARIUM CARILLON
- **Subtitle:** The Symphony of Forgotten Blooms
- **Genre:** Action-Puzzle
- **Core Mechanic:** Pressed-Flora Carillon — musical flower nodes suspended within enchanted glass conservatories
- **Visual Theme:** Deep emerald conservatory depths, burnished antique gold filigree, frosted glass panels, and bioluminescent botanical highlights

---

## Architecture & Folder Structure

```text
HERBARIUM CARILLON/
├── index.html                  # Semantic HTML5 entry stage & responsive viewport shell
├── README.md                   # Project documentation
├── .gitignore                  # Repository ignore rules
├── assets/
│   ├── images/
│   │   └── crest.svg           # Original botanical crest SVG icon & emblem asset
│   ├── audio/                  # Audio asset slot for Web Audio pipeline
│   └── fonts/                  # Optional local font asset slot
├── styles/
│   ├── tokens.css              # Design tokens (palette, typography, spacing, z-index, motion)
│   ├── reset.css               # Accessible reset & reduced-motion rules
│   ├── base.css                # Typography helpers & conservatory glass UI primitives
│   ├── layout.css              # Responsive full-bleed stage & screen view stack
│   └── menu.css                # Luxury main menu, chamber preview & modal system
└── src/
    ├── main.js                 # Application bootstrap & layer orchestration
    ├── audio/
    │   └── AudioEngine.js      # Procedural Web Audio synthesizer, chords & volume/mute mixer
    ├── config/
    │   └── gameConfig.js       # Deep-frozen config, flowers, levels & settings defaults
    ├── core/
    │   ├── EventBus.js         # Decoupled publish/subscribe lifecycle bus
    │   ├── ViewportManager.js  # DPR-aware responsive sizing & 16:9 logical coordinates
    │   ├── PerformanceManager.js # Frame-time telemetry & adaptive quality tiers
    │   ├── SettingsStore.js    # LocalStorage persisted audio & visual preferences
    │   ├── CanvasEngine.js     # HTML5 Canvas 2D loop, delta clamping & ordered layers
    │   ├── CarillonNodeManager.js # Movable musical nodes, mounts & position validation
    │   ├── RailNetworkManager.js  # Split-lane botanical rails & polarity alignment validator
    │   ├── ChargeResonanceSystem.js # Dynamic charge conflict, resonance & warning engine
    │   ├── CollisionSystem.js  # Spatial rail barrier detection, repulsion & anti-exploit engine
    │   ├── HarmonicMusicManager.js # Chord detection, progressions & wave/ring triggers
    │   ├── AcousticGateManager.js  # Sanctuary acoustic gate validation & unlock choreography
    │   ├── SporeStormManager.js    # Dynamic drifting spore clouds, timers & purification logic
    │   ├── ScoreManager.js         # Score accumulation, combo multiplier tiers & high scores
    │   ├── GameStateManager.js     # Canonical game state machine (menu, play, win/lose/victory)
    │   ├── LevelDirector.js        # Chapter intros, tutorial beats, clock & completion flow
    │   ├── InteractionManager.js  # Pointer/keyboard selection, drag, strikes & valid/invalid FX
    │   ├── InputManager.js     # Unified keyboard/mouse routing, debounce & repeat guard
    │   └── AssetManager.js     # Manifest loader for images, raw audio & procedural textures
    ├── entities/
    │   └── FlowerNode.js       # Botanical carillon flower state & spring animation entity
    ├── render/
    │   ├── BackgroundRenderer.js   # Nocturnal emerald sky, horizon & volumetric rays
    │   ├── ConservatoryRenderer.js # Multi-layer glasshouse, vines, glowing flora & reflections
    │   ├── RailNetworkRenderer.js  # Botanical circuit rails, splitter prism & alignment badges
    │   ├── AcousticGateRenderer.js # Arched sanctuary glass doors, rune seals & golden light rays
    │   ├── ChargeResonanceRenderer.js # Harmonic standing-wave bridges & conflict warning arcs
    │   ├── CollisionRenderer.js    # Rail repulsion barriers, shields & affected node highlights
    │   ├── SporeStormRenderer.js   # Translucent background spore clouds & readable warning overlays
    │   ├── TutorialOverlayRenderer.js # Level 1 guided cues & golden completion light sweep
    │   ├── ResonanceVisualizerRenderer.js # Animated sound waves & golden resonance rings
    │   ├── FlowerRenderer.js       # Procedural renderer for 4 distinct botanical species
    │   ├── FlowerShowcaseLayer.js  # Chamber specimen showcase with interactive strike/bloom
    │   ├── MenuArtworkRenderer.js  # Bioluminescent Carillon blossom & rotating brass rings
    │   ├── ParticleSystem.js       # Object-pooled pollen, sunlit dust, mist & sparks
    │   └── TransitionManager.js    # Cinematic screen transitions (iris, curtain, gold veil)
    ├── ui/
    │   └── MenuController.js   # Main menu navigation, level selection, guide & settings UI
    └── utils/
        ├── math.js             # Deterministic math, easing helpers & deepFreeze
        └── dom.js              # Safe DOM lookup & text helpers
```

---

## Design System Tokens

| Role | Token | Hex / Value |
| :--- | :--- | :--- |
| Abyssal Backdrop | `--color-bg-abyss` | `#030d09` |
| Deep Emerald | `--color-bg-emerald-deep` | `#071d15` |
| Mid Conservatory | `--color-bg-emerald-mid` | `#0c2e22` |
| Rich Jade | `--color-bg-emerald-rich` | `#134232` |
| Antique Gold | `--color-gold-antique` | `#c9a45c` |
| Bright Gold | `--color-gold-bright` | `#ebd08b` |
| Pale Highlight Gold | `--color-gold-pale` | `#f7e9c6` |
| Bioluminescent Cyan | `--color-lumina-cyan` | `#6ef2d6` |
| Bioluminescent Jade | `--color-lumina-jade` | `#3fe09c` |

- **Display Typography:** `Cormorant Garamond` / `Cinzel` / classical serif stack
- **UI Typography:** `Plus Jakarta Sans` / `Inter` / system sans stack
- **Telemetry / Numeric Typography:** `JetBrains Mono` with `tabular-nums`

---

## Running Locally

Because the codebase uses native **ES Modules** (`<script type="module">`), open the project through a local HTTP server rather than `file://`:

```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in a modern desktop or mobile browser.

---

## Development Roadmap Status

- [x] **Phase 01 – Premium Project Foundation:** Folder architecture, modular ES engine core, responsive HiDPI Canvas foundation, CSS design system, centralized config, asset pipeline, and README foundation.
- [x] **Phase 02 – Cinematic Canvas Engine:** Delta-timed `requestAnimationFrame` loop, adaptive performance manager, offscreen-cached botanical background & volumetric rays, object-pooled particle engine, and cinematic screen transition architecture.
- [x] **Phase 03 – Luxury Animated Main Menu:** Glowing animated Carillon blossom Canvas centerpiece, emerald & antique-gold editorial title composition, functional Play/Chamber transition, How to Play field guide, Conservatory Level Selection, and persisted Settings calibration.
- [x] **Phase 04 – Magical Glass Conservatory:** Multi-layer offscreen-cached Victorian glasshouse architecture, 3-plane parallax scenery, swaying hanging vines, glowing bioluminescent flora clusters, animated glass dome reflections, and floating sunlit dust & pollen.
- [x] **Phase 05 – Signature Flower Art & Animations:** Four visually distinct botanical carillon species (*Lumina Lotus*, *Amber Sunbell*, *Velvet Iris*, *Rosette Camellia*), glowing centers, charge polarity rings, and smooth `bud -> blooming -> idle -> struck -> resonating` state transitions.
- [x] **Phase 06 – Premium Interaction System:** Pointer & keyboard flower selection, animated antique-gold selection rings, strike actions with species-tinted particle bursts, valid/invalid action feedback (jade halo vs crimson dissonance shake), tap ripples, and polarity pairing feedback.
- [x] **Phase 07 – Advanced Input Controls:** Canonical `InputManager` for keyboard shortcuts (`1–4`, arrows/`A`/`D`, `Space`/`Enter`, `C`/`Tab`, `B`/`R`, `P`/`Esc`, `H`) and mouse controls, key-repeat blocking, per-action debounce, Sanctuary Pause overlay, `[1–4]` slot badges, live input feedback pill, and consistent control legend across both conservatory levels.
- [x] **Phase 08 – Magical Carillon Node System:** Movable musical Carillon nodes with brass acoustic cradles & swinging crystal chimes, 6+1 conservatory mount constellation, smooth drag-and-drop / click-to-move / `Q`&`E` slot movement, luminous motion trails, node swapping, and position validation (open mounts vs sealed crown vs out-of-bounds snap-back).
- [x] **Phase 09 – Living Musical Rail Network:** Multi-rail split-lane botanical circuits (`West Root`, `Upper Lane`, `Lower Lane`) divided by a Harmonic Splitter prism, node snapping, animated musical energy pulses, live rail alignment indicators, same-rail identical-charge conflict detection, and smooth valid/invalid highlight transitions across both wings.
- [x] **Phase 10 – Charge and Resonance Detection:** Distinct animated charge rings (`Solar +`, `Lunar −`, `Harmonic ✦`), `ChargeResonanceSystem` dynamic compatibility & identical-charge detection, shimmering harmonic standing-wave bridges, live crimson warning lightning & clash beacons, interactive polarity legend strip, and live Resonance HUD counter.
- [x] **Phase 11 – Intelligent Collision System:** Spatial point-to-rail Quadratic Bezier collision detection (`CollisionSystem`), magnetic barrier deflection keeping identically charged nodes off shared rails, affected-node hazard reticles & repulsion shields (`CollisionRenderer`), board invariant audit, and anti-exploit drag/keyboard concurrency locks.
- [x] **Phase 12 – Harmonic Music & Resonance Visualizer:** Original Web Audio API crystalline bell & celesta synthesis (`AudioEngine`), wing chord progression matching (`HarmonicMusicManager`), animated frequency-modulated sound waves & golden resonance rings (`ResonanceVisualizerRenderer`), synchronized strike/chord particle bursts, chord progression HUD strip, and persisted volume + mute controls.
- [x] **Phase 13 – Cinematic Acoustic Gates:** Ornate Art-Nouveau stained-glass sanctuary portals (`AcousticGateRenderer`), multi-seal chord progression validation (`AcousticGateManager`), counter-rotating brass locking mandalas, golden volumetric light shafts, shockwave rings, sunburst particle fountains, celebratory Web Audio brass-harp swells, and live Gate status HUD pill.
- [x] **Phase 14 – Dynamic Spore Storm System:** Fair wing-balanced grace/telegraph timers (`SporeStormManager`), drifting amethyst spore clouds layered cleanly behind rails/flowers (`SporeStormRenderer`), floating spore motes (`ParticleSystem`), strike dampening & cooldown consequences, clean-air/strike/`Bloom All` purification counterplay, and live Spore HUD indicator.
- [x] **Phase 15 – Level 1: The Forgotten Greenhouse:** Atmospheric chapter prologue overlay, 5-beat gradual tutorial progression (`LevelDirector` & `TutorialOverlayRenderer`: strike -> split-lane alignment -> charge polarity -> chords -> spore drift -> gate unlock), glowing guide hints, synchronized completion lantern aurora, and post-victory progression card (`Enter Wing II` / `Stay & Harmonize` / `Replay`).
- [x] **Phase 16 – Level 2: The Resonance Sanctuary:** Twilight indigo-amethyst Sanctuary backdrop & mezzanine conservatory theme (`BackgroundRenderer` & `ConservatoryRenderer`), dual-network split synchronization rule around sealed `Spore Lock` (`AcousticGateManager`), symmetrical twin portals (`AcousticGateRenderer`: `Upper Spire Gate` & `Lower Crypt Gate`), 4 advanced chord combinations ending in the 4-note tetrad, accelerated spore storm + timed overrun pressure mechanic & retry flow (`LevelDirector`), and unique twin-portal twilight victory aurora.
- [x] **Phase 17 – Premium Game HUD & Scoring System:** Unobtrusive frosted-glass Conservatory HUD featuring `ScoreManager` combo multipliers & high scores, adaptive Sanctuary elapsed/countdown clock, responsive Wing title banner, chord progression underline tracker, live percentage Spore Contamination meter, animated combo streak counter, one-click Pause, inline Quick Audio Mixer popover (`Master`/`Chimes`/`Effects` sliders synced to `SettingsStore`), clear puzzle status dock, and mobile/short-viewport responsive breakpoints.
- [x] **Phase 18 – Game States & Cinematic Victory Experience:** Canonical `GameStateManager` state machine linking Main Menu, Story Intro, Active Play, Pause/Resume, Restart, Level Completed, Animated Game Over (`Spore Eclipse` + `AudioEngine.playGameOver()`), and Grand Campaign Victory Screen (`Symphony of Forgotten Blooms`, shaped floral `petal` particles, golden aurora light coronas, `AudioEngine.playGrandVictory()`, and campaign replay/freeplay actions).
- [x] **Phase 19 – Cinematic Polish & Bug Fixing:** Fixed overlay hotkey leakage (`toggleResonance`, `bloomAll`, `toggleMode`, slot selection when non-playable) and replay stale ripple/button cleanup, synchronized Wing I/Wing II iris/curtain `TransitionManager` accents, enhanced flower strike petal vibrato & specular dew catchlights (`FlowerNode`/`FlowerRenderer`), layered counter-sweep glass reflections (`ConservatoryRenderer`), crystal dual-tone snap chimes (`AudioEngine`), zenith gate keystone illumination (`AcousticGateRenderer`), and comprehensive end-to-end verification across controls, both levels, collision rules, chord detection, contamination, win/lose states, and restart.
- [ ] **Phase 20:** Final release packaging & production audit.

