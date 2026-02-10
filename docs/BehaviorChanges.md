# Behavior Changes

This document records any intentional changes to player-perceivable behavior introduced during the refactoring.

## Changes

### 1. HTML Structure Fix
- **Old behavior**: Scripts placed between `</head>` and `<body>` tags (invalid HTML)
- **New behavior**: All scripts properly placed within `<body>` element
- **Impact**: None visible to users. Fixes HTML validation errors.
- **Verification**: Game loads and runs identically

### 2. Dead Code Removal
- **Removed**: `RingBuffer`, `PERF_MONITOR` (not `PerfMonitor`), `BatchRenderer`, `LazyLoader`
- **Evidence**: Global search confirmed 0 references to these symbols outside their definitions
- **Impact**: None - these were never called

### 3. CSS Organization
- **Old behavior**: 6+ inline `<style>` blocks with overlapping rules
- **New behavior**: 12 external CSS files loaded via `<link>` tags
- **Impact**: Identical visual output. Slight change in CSS specificity resolution order due to file loading order, mitigated by maintaining the same relative ordering of rules.

### 4. Accessibility Enhancements
- **Added**: `role="progressbar"` on loading screen, `aria-live="polite"` on toast container and load status, `aria-hidden="true"` on decorative elements, `role="application"` on game canvas
- **Impact**: Screen readers can better understand the page structure. No visual change.

### 5. Favicon Added
- **Old behavior**: No favicon (browser shows default)
- **New behavior**: SVG pickaxe emoji favicon
- **Impact**: Tab shows pickaxe icon instead of blank

## Verification

All changes have been validated against the behavior baseline checklist in RefactorJournal.md.
