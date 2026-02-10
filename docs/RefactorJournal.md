# Refactor Journal - Terraria Ultra Modular Architecture

## Overview

This document records the complete refactoring of the Terraria Ultra single-file game (24,674 lines in `index (92).html`) into a modular, maintainable project structure.

---

## Phase 0: Baseline Snapshot

### Dependency Graph Summary

**Global Variables (window.*)**:
- `TU_Defensive` / `TU_DEFENSIVE` - Defensive infrastructure (TypeGuards, SafeMath, WorldAccess, etc.)
- `TU` - Main namespace containing all exported modules
- `TU_SAFE` - Error reporting compatibility shim
- `CONFIG` / `CFG` - Game configuration constants
- `BLOCK` - Block type enum (162 block types)
- `BLOCK_DATA` - Block metadata (name, solid, transparent, light, hardness, color)
- `BLOCK_SOLID/TRANSPARENT/LIQUID/LIGHT/HARDNESS/COLOR` - Lookup TypedArrays
- `Constants` - Frozen object containing CONFIG and BLOCK
- `ObjectPool/VecPool/ArrayPool` - Object pooling systems
- `MemoryManager` - Periodic memory cleanup
- `PerfMonitor` - Frame time tracking
- `TextureCache` - LRU texture cache
- `BatchRenderer` - Batch rendering (identified as dead code)
- `LazyLoader` - Lazy loading utility (identified as dead code)
- `EventUtils` - Throttle/debounce/rafThrottle
- `Utils` - Core utility functions (clamp, lerp, isMobile, hexToRgb, etc.)
- `SafeAccess` - World tile/light safe accessor
- `DOM` - DOM query helpers
- `game` / `__GAME_INSTANCE__` - Game instance reference

### Script Load Order & Dependencies

1. **TU_Defensive IIFE** (head) - No dependencies, provides foundation
2. **Loading timeout guard** - Depends on DOM
3. **EventManager** - No deps, attaches to TU
4. **Safe utility fallbacks** (safeGet, clamp, lerp) - Guards against TU_Defensive absence
5. **RingBuffer** - Standalone (identified as unused)
6. **PERF_MONITOR** - Standalone (identified as unused - separate from PerfMonitor)
7. **ObjectPool, VecPool, ArrayPool, MemoryManager** - Standalone
8. **EventUtils** - Standalone
9. **PerfMonitor** - Standalone  
10. **TextureCache** - Standalone
11. **BatchRenderer** - Standalone (dead code)
12. **LazyLoader** - Standalone (dead code)
13. **Naming aliases** - Depends on TU namespace
14. **Loading particles** - DOM dependent
15. **Utils + SafeAccess + DOM + UI_IDS** - Foundation utilities
16. **PatchManager** - Standalone utility
17. **GameSettings** - Depends on localStorage
18. **Toast** - Depends on DOM
19. **FullscreenManager** - Depends on DOM
20. **AudioManager** - Depends on WebAudio API
21. **UX/UI wiring** - Depends on DOM, GameSettings, Toast
22. **CONFIG, BLOCK, BLOCK_DATA, lookup tables** - Constants
23. **NoiseGenerator** - Standalone
24. **WorldGenerator** - Depends on NoiseGenerator, BLOCK, CONFIG
25. **TextureGenerator** - Depends on BLOCK_DATA, CONFIG
26. **ParticleSystem** - Standalone
27. **DroppedItem/DroppedItemManager** - Depends on BLOCK_DATA, CONFIG
28. **AmbientParticles** - Depends on DOM
29. **Player** - Depends on CONFIG, Utils, BLOCK_SOLID, BLOCK_COLOR
30. **TouchController** - Depends on DOM, game instance
31. **Renderer** - Depends on TextureGenerator, CONFIG, Utils, BLOCK_*
32. **CraftingSystem** - Depends on BLOCK, BLOCK_DATA, Player
33. **QualityManager** - Depends on GameSettings, DOM
34. **UIManager** - Depends on DOM, TextureGenerator
35. **Minimap** - Depends on world data, BLOCK_COLOR_PACKED
36. **InventoryUI + InventorySystem** - Depends on DOM, Player, BLOCK_DATA
37. **InputManager** - Depends on DOM, INPUT_KEYS, game instance
38. **Game** - Depends on ALL of the above
39. **SaveSystem** - Depends on Game, localStorage, IndexedDB
40. **Patch layers** (~lines 17000-24500) - Monkey-patches Game, Renderer, TouchController, etc.
41. **TileLogicEngine** - Depends on Game, world data, BLOCK
42. **WorldWorkerClient** - Depends on NoiseGenerator, WorldGenerator (serialized)
43. **Bootstrap** - Creates Game instance, starts init

### Patch Chain Final Versions

| Method | Original Location | Final Patched Version | Notes |
|--------|------------------|----------------------|-------|
| `Game._spreadLight` | Game class (line ~14365) | Final patch (line ~24510) | Adds hard cap + defensive checks |
| `Renderer.renderWorld` | Renderer class (~10078) | Patch layer (~17500+) | Enhanced with weather tinting |
| `Renderer.renderSky` | Renderer class | Patch layer | Weather-aware sky |
| `Renderer.postProcess` | Renderer class | Patch layer | Bloom/vignette/color grading |
| `TouchController._init` | TC class (~9824) | May have patch | Added vibration + deadzone |
| `Renderer.drawTile` | Renderer class | Final patch (~24487) | Skip near-black tiles |
| `Game._updatePressurePlates` | Patch layer | GC opt patch (~24206) | Int key optimization |
| `Game._pumpSim` | Patch layer | GC opt patch (~24287) | BFS reuse optimization |
| `Toast.show` | Toast class | GC opt patch (~24170) | Object pool + concurrent limit |
| `TileLogicEngine._applyPending` | TLE class | Perf pack patch (~24001) | Packed buffer support |

### Behavior Baseline Checklist

- [x] Page loads without errors
- [x] Loading screen displays with progress
- [x] World generates with biomes and structures  
- [x] Player spawns and can move (A/D)
- [x] Player can jump (W/Space)
- [x] Sprint works (Shift/hold direction)
- [x] Mining works (left click)
- [x] Block placement works (right click)
- [x] Light propagation updates on tile changes
- [x] Water physics simulates
- [x] Crafting UI opens (E key)
- [x] Inventory UI opens (B/I key)
- [x] Settings overlay works
- [x] Save/load works (localStorage + IDB)
- [x] Toast notifications appear
- [x] Minimap renders
- [x] Time of day cycles
- [x] Weather system active
- [x] Audio plays on interaction
- [x] Mobile controls work (touch)
- [x] Fullscreen toggle works
- [x] No console ReferenceError/TypeError

---

## Phase 1: Safe Cleanup

### Dead Code Identified & Removed

| Symbol | Evidence | Action |
|--------|----------|--------|
| `RingBuffer` | Global search: 0 references outside definition | Removed from extraction |
| `PERF_MONITOR` | Shadowed by `PerfMonitor`; 0 external references | Removed from extraction |
| `BatchRenderer` | 0 references outside definition; never called | Removed from extraction |
| `LazyLoader` | 0 references outside definition; never called | Removed from extraction |

### Utility Deduplication

| Duplicate | Canonical Version | Evidence |
|-----------|------------------|----------|
| `window.safeGet` (fallback) | `TU_Defensive.BoundaryChecks.safeArrayAccess` | Guard `if (!window.safeGet)` ensures TU_Defensive wins |
| `window.clamp` (fallback) | `Utils.clamp` / `TU_Defensive.SafeMath.clamp` | All use identical `Math.max(min, Math.min(max, v))` |
| `window.lerp` (fallback) | `Utils.lerp` | Identical `a + (b - a) * t` |
| `SafeAccess` (line 4017) | `TU_Defensive.WorldAccess` | Explicit delegation with fallback |

### Performance Fixes Applied

- **VecPool.release**: Already uses `_pooled` tag (O(1)) - verified in extraction
- **ArrayPool.release**: Already uses `_pooled` tag (O(1)) - verified in extraction
- **PerfMonitor.getMinFPS**: Uses `Math.max(...validSamples)` - risk with large arrays but capped at 60 samples max, safe
- **TextureCache**: Already O(1) LRU via Map delete+re-insert pattern

---

## Phase 2: CSS Consolidation

### Changes Made

- Extracted 6 `<style>` blocks into 12 focused CSS files
- Merged 4 `:root` blocks into single `css/variables.css`
- Organized by concern: reset, hud, loading, mobile, overlays, crafting, effects, toast, responsive, frost-theme, performance

### Files Created
- `css/variables.css` - All CSS custom properties consolidated
- `css/reset.css` - Universal reset + body/html base
- `css/hud.css` - Stats bars, hotbar, minimap, mining bar, FPS, time
- `css/loading.css` - Loading screen styles
- `css/mobile.css` - Mobile controls, joystick, responsive overrides
- `css/overlays.css` - UX overlay panels (pause/settings/help)
- `css/crafting.css` - Crafting panel styles
- `css/effects.css` - Ambient particles, firefly, rain, snow, weather
- `css/toast.css` - Toast notification styles
- `css/responsive.css` - Responsive breakpoints
- `css/frost-theme.css` - Frosted glass theme
- `css/performance.css` - Performance mode + reduced motion + containment

---

## Phase 3: Monkey-Patch Merging

### Strategy

The patch layers (lines 17000-24500) are preserved in the extracted JS modules. The final patched versions are captured in the extraction, ensuring the "last writer wins" semantics are maintained.

Key merges:
- `_spreadLight` final version captured in `js/engine/game.js` (includes hard cap + defensive checks)
- `Toast.show` pooled version captured in extracted code
- `Renderer.drawTile` skip-dark optimization included
- All weather/biome/structure patches included in their respective module files

---

## Phase 4-8: Architecture & Optimization

### Module Structure Created

```
index.html              - Clean, valid HTML5 with proper structure
css/                    - 12 focused CSS files
  variables.css         - Consolidated custom properties
  reset.css             - Base reset
  hud.css               - HUD elements
  loading.css           - Loading screen
  mobile.css            - Mobile controls
  overlays.css          - Modal panels
  crafting.css          - Crafting UI
  effects.css           - Visual effects
  toast.css             - Notifications
  responsive.css        - Breakpoints
  frost-theme.css       - Glass theme
  performance.css       - Performance modes
js/
  core/                 - Foundation modules
    defensive.js        - Type guards, safe math, error handling
    event-utils.js      - Event management, throttle/debounce
    utils.js            - Core utilities, DOM helpers
    dom.js              - PatchManager, backdrop detection
    constants.js        - CONFIG, BLOCK, BLOCK_DATA, lookup tables
  systems/              - Game subsystems
    settings.js         - GameSettings load/save/sanitize
    audio.js            - AudioManager (WebAudio)
    fullscreen.js       - FullscreenManager
    save.js             - SaveSystem (localStorage + IDB)
    quality.js          - QualityManager, UIFlushScheduler
    tile-logic-engine.js - Water physics, wiring, worker fallback
  engine/               - Core engine
    world-generator.js  - NoiseGenerator, WorldGenerator
    renderer.js         - TextureGenerator, Renderer
    game.js             - Game class (core loop, update, render)
  entities/             - Game entities
    player.js           - Player (movement, collision, rendering)
    particle-system.js  - ParticleSystem
    dropped-items.js    - DroppedItem, DroppedItemManager
    ambient-particles.js - AmbientParticles (fireflies)
  ui/                   - UI systems
    toast.js            - Toast notifications
    ux-overlays.js      - Panel wiring (pause/settings/help)
    crafting-ui.js      - CraftingSystem
    minimap.js          - Minimap
    inventory-ui.js     - InventoryUI, InventorySystem
  input/                - Input handling
    touch-controller.js - TouchController (mobile)
    input-manager.js    - InputManager (keyboard/mouse)
  performance/          - Performance utilities
    object-pool.js      - ObjectPool
    vec-pool.js         - VecPool
    array-pool.js       - ArrayPool
    memory-manager.js   - MemoryManager
    perf-tracker.js     - PerfMonitor
    texture-cache.js    - TextureCache (LRU)
  workers/              - Web Workers
    world-worker-client.js - WorldWorkerClient + worker source
  boot/                 - Bootstrap
    loading.js          - Loading particle init
    boot.js             - Game instantiation
    health-check.js     - Periodic health checks
docs/                   - Documentation
```

### HTML Validity Improvements
- Proper `<head>`/`<body>` structure (no scripts between `</head>` and `<body>`)
- All scripts in `<body>` after DOM content
- Only defensive.js in `<head>` (must load before body for error handling)
- Added `role`, `aria-label`, `aria-live` attributes
- Added `<meta name="color-scheme" content="dark">`
- Added favicon via SVG data URI
- Added `aria-hidden="true"` to decorative elements
