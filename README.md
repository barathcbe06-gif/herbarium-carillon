# G15550 – HERBARIUM CARILLON

> *The Symphony of Forgotten Blooms*  
> **Final Showcase Release (`v1.0.0`)** · Built with **HTML5 Canvas**, **CSS3**, **Vanilla JavaScript (ES Modules)**, and the **Web Audio API**.

---

## Showcase Overview

**HERBARIUM CARILLON** is a luminous botanical action-puzzle experience set inside enchanted Victorian glass conservatories. Each conservatory houses suspended musical **Carillon Flowers** linked across branching brass-and-vine resonance circuits. Players rearrange charged blooms onto conflict-free rails, repel encroaching amethyst spore clouds, weave harmonic chords with synthesized botanical bells, and unseal cinematic **Acoustic Gates** to awaken the conservatory.

Zero external runtime frameworks or build toolchains are required—every flower, glass reflection, particle burst, acoustic gate, and musical bell tone is generated procedurally in-browser.

### Creative Direction & Identity

- **Title:** HERBARIUM CARILLON
- **Subtitle:** The Symphony of Forgotten Blooms
- **Genre:** Musical Action-Puzzle
- **Visual Theme:** Deep emerald & twilight-amethyst glasshouses, antique burnished brass filigree, frosted glassmorphic HUD panels, and bioluminescent flora
- **Typography:** `Cormorant Garamond` (Display), `Plus Jakarta Sans` (UI), `JetBrains Mono` (`tabular-nums` telemetry)

---

## Conservatory Chapters (Both Levels Fully Playable)

### Chapter I · **The Forgotten Greenhouse** (`wing-1`)
- **Theme:** Abandoned Nocturnal Emerald Conservatory
- **Experience:** Atmospheric story intro & 5-step guided onboarding (`Strike -> Split-Lane Alignment -> First Chord -> Spore Drift Awareness -> Atrium Gate Unlock`)
- **Puzzles:** Balance `+ Solar` and `− Lunar` blooms with the `✦ Harmonic` wildcard across the split rail network while avoiding the sealed crown socket, then play **3 escalating chords** (`C5 → E5`, `C5 → E5 → G5`, `C5 → E5 → A5`) to unseal the **Atrium Chord-Gate**.

### Chapter II · **The Resonance Sanctuary** (`wing-2`)
- **Theme:** Twilight Indigo-Amethyst Tiered Sanctuary
- **Experience:** Twin synchronized portals (**Upper Spire Gate** & **Lower Crypt Gate**), faster dynamic amethyst **Spore Storm** with a **105-second** countdown timer, sealed **Spore Lock** obstacle in Upper Lane, and animated Victory Finale.
- **Puzzles:** Energize and synchronize **both** the Upper Spire and Lower Crypt circuits simultaneously (`2/2` conflict-free blooms on each split lane) before performing **4 advanced harmonic combinations**, culminating in the 4-note **Twin Sanctuary Tetrad** (`C5 → E5 → G5 → A5`) for the **Grand Symphony Victory**.

---

## Gameplay Instructions

1. **Strike Musical Blooms (`C5`, `E5`, `G5`, `A5`):**
   - **Lumina Lotus (`C5`):** Solar Positive (`+`)
   - **Amber Sunbell (`E5`):** Lunar Negative (`−`)
   - **Velvet Iris (`G5`):** Solar Positive (`+`)
   - **Crimson Camellia (`A5`):** Harmonic Neutral (`✦` Wildcard)
2. **Mind the Polarity Collision Rules:**
   - **Identically charged non-harmonic blooms (`+` with `+`, or `−` with `−`) cannot occupy the same rail.**
   - **`Harmonic (✦)` stabilizes either `+` or `−` safely.**
   - Magnetic barriers physically deflect conflicting placements and highlight affected blooms.
3. **Weave the Target Chord Sequence:**
   - Follow the live **Chord Progress Strip** at the top of the Conservatory HUD. Matching notes in sequence lights crystal runes around the Acoustic Gate and increments your **Combo Multiplier** (`×1` up to `×4 Virtuoso`).
4. **Repel Dynamic Spore Drift:**
   - Drifting amethyst spore clouds telegraph with a golden shimmer before forming.
   - Contamination dampens flower chimes and raises the **Contamination Meter**. Counter by dragging blooms into clean air, striking muffled flowers twice to shake spores clear, or pressing **`B` (`Bloom All`)** to emit a purifying conservatory breeze.
5. **Prevent Spore Overrun (Wing II):**
   - Synchronize both split circuits and unlock all 4 twin gate seals before the `1:45` Storm Countdown reaches zero, or the Spore Eclipse triggers **Game Over** with instant restart recovery.

---

## Complete Controls Reference

| Action | Mouse / Pointer | Keyboard |
| :--- | :--- | :--- |
| **Select & Strike Bloom** | Click any bloom | `1`, `2`, `3`, `4` (or Numpad `1–4`) |
| **Cycle Flower Selection** | Hover / Click background to clear | `←` / `→` or `A` / `D` |
| **Strike Selected Bloom** | Click selected flower | `Space` / `Enter` |
| **Move / Swap Along Rails** | Drag & drop onto valid mount socket (or Click-to-Move when selected) | `Q` / `E` or `[` / `]` |
| **Clear Selection** | Click background conservatory floor | `Backspace` |
| **Purifying Breeze (`Bloom All`)** | HUD **`Bloom (B)`** button | `B` |
| **Toggle Resonance Aura** | HUD **`Resonate (R)`** button | `R` |
| **Switch Strike / Polarity Mode** | HUD **`Mode`** button | `C` / `Tab` |
| **Audio Mute & Volume Mixer** | Main Menu **`Sound` / `Music`**, HUD **`Sound`** & **`Audio ▾`** drawer | `M` (Mute toggle) |
| **Pause / Resume Sanctuary** | HUD **`Pause`** button | `P` / `Escape` |
| **Controls & Field Guide** | HUD **`?`** button / Pause Guide | `H` |

### Audio, Saved Progress & Accessibility
- **Procedural Ambient Music & SFX:** Original layered Web Audio botanical soundtrack with distinct Menu, Wing I (`emerald`), and Wing II (`violet` sanctuary) moods plus dynamic bell chords, gate mechanisms, UI cues, and storm warnings. Independent **Music** and **SFX** toggles plus **Master / Music / SFX** sliders live in Settings, the Pause drawer, the Main Menu quick pills, and the Chamber `Audio ▾` popover.
- **Persistent Progress & High Scores:** Highest score, fastest clear time, best combo streak, and completion count per wing persist safely in `localStorage` and appear directly on each Select Level card (`Best <Score> · <Time> · ✦ <N> Clears`), with automatic recovery if stored data is missing or malformed.
- **Calm Aura & Responsive Support:** Optional Calm Aura motion reduction (also honors OS `prefers-reduced-motion`) and tuned responsive layouts across desktop, tablet, mobile portrait, and short-height landscape viewports.

---

## Architecture & Project Structure

```text
HERBARIUM CARILLON/
├── .gitignore                          # Repository ignore rules
├── .nojekyll                           # Static hosting bypass for Jekyll processors
├── index.html                          # Semantic HTML5 stage, accessible HUD & modal overlays
├── README.md                           # Showcase documentation, gameplay & controls guide
├── assets/
│   ├── images/crest.svg                # Original botanical crest SVG favicon & menu emblem
│   ├── audio/                          # Optional static audio slot
│   └── fonts/                          # Optional local font slot
├── styles/
│   ├── tokens.css                      # Theme palette, frosted glass, spacing & fluid type tokens
│   ├── reset.css                       # Accessible CSS reset & reduced-motion support
│   ├── base.css                        # Glassmorphic panel & gold-gradient typography primitives
│   ├── layout.css                      # Responsive stage layout & mobile safe-area padding
│   └── menu.css                        # Main Menu, HUD, Quick Mixer, Modals, Victory & Game Over UI
└── src/
    ├── main.js                         # Production showcase bootstrap & layer registration
    ├── audio/
    │   └── AudioEngine.js              # Procedural Web Audio synthesizer, spatial reverb & volume mixer
    ├── config/
    │   └── gameConfig.js               # Deep-frozen v1.0.0 game configuration, levels, chords & rules
    ├── core/
    │   ├── AcousticGateManager.js      # Single & twin-portal chord validation, sync rules & unlock state
    │   ├── AssetManager.js             # Deduplicated SVG, image, audio & procedural texture loader
    │   ├── CanvasEngine.js             # HiDPI DPR-capped render loop & ordered 2D canvas layers
    │   ├── CarillonNodeManager.js      # Slot Constellation mounts, snapping, swapping & drag validation
    │   ├── ChargeResonanceSystem.js    # Split-lane polarity evaluation, harmonic links & warnings
    │   ├── CollisionSystem.js          # Spatial Quadratic Bezier collision deflection & integrity audit
    │   ├── EventBus.js                 # Decoupled pub/sub event bus
    │   ├── GameStateManager.js         # Canonical state machine (menu, intro, play, pause, win/lose/victory)
    │   ├── HarmonicMusicManager.js     # Chord progression detector, frequency visual triggers & free chords
    │   ├── InputManager.js             # Unified passive-pointer & keyboard controller with repeat guard
    │   ├── InteractionManager.js       # Pointer drag-and-drop, tap ripples & state-gated interaction logic
    │   ├── LevelDirector.js            # Chapter choreography, tutorial hints, timers & completion sequences
    │   ├── PerformanceManager.js       # O(1) circular-buffer FPS monitor & High/Balanced/Eco scaling
    │   ├── RailNetworkManager.js       # Botanical rail curves, split lanes & live alignment states
    │   ├── ScoreManager.js             # Score engine, ×1–×4 combo decay multiplier & persisted wing records
    │   ├── SettingsStore.js            # LocalStorage persisted volume, mute, quality & calm-motion store
    │   ├── SporeStormManager.js        # Dynamic drifting spore clouds, timers & purification counterplay
    │   └── ViewportManager.js          # Cached stage rect transforms, DPR sizing & 1280×720 logical mapping
    ├── entities/
    │   └── FlowerNode.js               # Botanical carillon entity, spring recoil, shimmer & spore state
    ├── render/
    │   ├── AcousticGateRenderer.js     # Arched stained-glass gates, brass mandalas, keystones & light beams
    │   ├── BackgroundRenderer.js       # Cached Wing I emerald & Wing II twilight backdrops + volumetric rays
    │   ├── ChargeResonanceRenderer.js  # Harmonic standing-wave arcs & conflict indicators
    │   ├── CollisionRenderer.js        # Magnetic repulsion shields & hazard highlights
    │   ├── ConservatoryRenderer.js     # Layered Victorian glasshouse, vines, ferns & glass dome reflections
    │   ├── FlowerRenderer.js           # Procedural renderer for 4 botanical species + dew catchlights
    │   ├── FlowerShowcaseLayer.js      # Bloom chamber mount conduits & sorted Carillon rendering
    │   ├── MenuArtworkRenderer.js      # Animated luxury Main Menu centerpiece crest
    │   ├── ParticleSystem.js           # 200-slot pooled mist, dust, pollen, spark, spore & shaped petal FX
    │   ├── RailNetworkRenderer.js      # Glowing Bezier circuit rails & splitter prism renderer
    │   ├── ResonanceVisualizerRenderer.js # Synchronized frequency-modulated acoustic sound waves
    │   ├── SporeStormRenderer.js       # Layered storm clouds & telegraph danger indicators
    │   ├── TransitionManager.js        # Wing-adaptive iris blooms, twilight/emerald curtains & gold veils
    │   └── TutorialOverlayRenderer.js  # Guided slot spotlights, aurora coronas & Spore Eclipse vignette
    ├── ui/
    │   └── MenuController.js           # Screen routing, HUD bindings, audio drawer & modal accessibility
    └── utils/
        ├── dom.js                      # Safe DOM helpers
        └── math.js                     # Easing helpers, clamping & deepFreeze
```

---

## Performance & Engineering Highlights

- **Offscreen Canvas, Sprite & Gradient Caching:** Static cathedral glasshouse architecture (`ConservatoryRenderer`), wing backdrops (`BackgroundRenderer`), radial glow/cloud/halo/flash sprites (`FlowerRenderer`, `SporeStormRenderer`, `AcousticGateRenderer`, `RailNetworkRenderer`), and quantized context-cached gradients eliminate steady-state per-frame CanvasGradient allocations.
- **Zero-Reflow Input & O(1) Telemetry:** `ViewportManager` caches `#stage-root` bounds across `pointermove` events to avoid synchronous layout thrashing, `PerformanceManager` tracks rolling frame times in an $O(1)$ `Float64Array` ring buffer, and `AssetManager` deduplicates concurrent asset/audio decode requests.
- **Object-Pooled Particles:** `ParticleSystem` manages a fixed 200-particle circular pool across back/front render depth layers with smart recycling priority for celebratory `petal`, `pollen`, `dust`, `light`, `mist`, and `sparkle` bursts.
- **Zero Memory Leak Web Audio Synthesis:** `AudioEngine` shapes crystalline celesta tones and looping ambient botanical music via stereo panning, dynamic compression, a low-pass conservatory echo send, and automatic `onended` oscillator/gain graph disconnection after first user gesture unlock.
- **Responsive Layout & Adaptive Quality Tiers:** `PerformanceManager` steps smoothly between `High`, `Balanced`, and `Eco` budgets, while CSS breakpoints cover desktop, tablet, mobile portrait, and short-height landscape screens with bounded scrollable overlays and `touch-action: manipulation`.

---

## Running Locally & Static Deployment

Because the project uses native ES Modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` directly via `file://`:

### Local Preview
```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js
npx serve .
```
Open `http://localhost:8080` in Chrome, Edge, Firefox, or Safari.

### Static Deployment (GitHub Pages / Netlify / Vercel)
All script, stylesheet, and image references use root-relative dot paths (`./assets/...`, `./src/...`, `./styles/...`), accompanied by `.nojekyll`, making the repository directly deployable as a zero-build static web app.

---

## Complete 20-Phase Development Roadmap

- [x] **Phase 01 – Premium Project Foundation**
- [x] **Phase 02 – Cinematic Canvas Engine**
- [x] **Phase 03 – Luxury Animated Main Menu**
- [x] **Phase 04 – Magical Glass Conservatory**
- [x] **Phase 05 – Signature Flower Art & Animations**
- [x] **Phase 06 – Premium Interaction System**
- [x] **Phase 07 – Advanced Input Controls**
- [x] **Phase 08 – Magical Carillon Node System**
- [x] **Phase 09 – Living Musical Rail Network**
- [x] **Phase 10 – Charge and Resonance Detection**
- [x] **Phase 11 – Intelligent Collision System**
- [x] **Phase 12 – Harmonic Music & Resonance Visualizer**
- [x] **Phase 13 – Cinematic Acoustic Gates**
- [x] **Phase 14 – Dynamic Spore Storm System**
- [x] **Phase 15 – Level 1: The Forgotten Greenhouse**
- [x] **Phase 16 – Level 2: The Resonance Sanctuary**
- [x] **Phase 17 – Premium Game HUD & Scoring System**
- [x] **Phase 18 – Game States & Cinematic Victory Experience**
- [x] **Phase 19 – Cinematic Polish & Bug Fixing**
- [x] **Phase 20 – Final Showcase Release (`v1.0.0`)**
