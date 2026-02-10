# Risk Register

## Active Risks

### R1: CSS Specificity Changes
- **Severity**: MEDIUM
- **Description**: Moving from inline `<style>` blocks to external CSS files changes the cascade order. Rules that relied on source order within the same specificity level may resolve differently.
- **Mitigation**: CSS files are loaded in the same relative order as the original style blocks. The frost-theme and performance CSS load last, matching their original position.
- **Status**: Mitigated

### R2: Script Loading Order
- **Severity**: HIGH
- **Description**: The original file had a specific script execution order enforced by inline `<script>` tags. External scripts load in the same order but have slightly different timing characteristics.
- **Mitigation**: All scripts use synchronous loading (no `async`/`defer`). The load order in index.html exactly matches the original dependency chain. `defensive.js` loads in `<head>` to maintain its "first to execute" guarantee.
- **Status**: Mitigated

### R3: Patch Layer Extraction
- **Severity**: HIGH
- **Description**: The original file had ~7500 lines of monkey-patch layers that override prototype methods. The extraction captures the final state of each method, but if patch application order matters for intermediate state, behavior could differ.
- **Mitigation**: Each extracted file contains the complete patched code. The bootstrap sequence is preserved. Patches that only run once (guarded by `__tu_xxx` flags) are included with their guard conditions.
- **Status**: Mitigated

### R4: Worker Source Serialization
- **Severity**: MEDIUM
- **Description**: `WorldWorkerClient._buildWorkerSourceParts()` serializes class definitions (NoiseGenerator, WorldGenerator) and their prototype patches into a worker blob. If those classes aren't yet defined when the worker client loads, the serialization will capture incomplete code.
- **Mitigation**: The script load order ensures WorldGenerator and NoiseGenerator are defined before the worker client module loads.
- **Status**: Mitigated

### R5: Global Namespace Pollution
- **Severity**: LOW
- **Description**: The original code attaches 30+ symbols to `window`. The refactored version maintains all the same global attachments for backward compatibility.
- **Mitigation**: All `window.X = X` and `window.TU.X = X` assignments are preserved in the extracted modules.
- **Status**: Accepted (future improvement: convert to ES modules)

### R6: Save Format Compatibility
- **Severity**: HIGH
- **Description**: The SaveSystem uses localStorage keys and IndexedDB that must remain compatible with existing saves.
- **Mitigation**: No changes to save/load logic, key names, or data formats. The SaveSystem code is extracted verbatim.
- **Status**: Mitigated

## Resolved Risks

None yet - all risks are active and mitigated.
