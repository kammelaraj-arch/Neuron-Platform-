// Build-time feature switches. Flip these to toggle in-progress features without ripping out code.

// Information-access levels (L0–L3) + step-up gating of the Information Library.
// OFF during active build/testing so every category is visible without raising the LEVEL —
// flip back to `true` (and the gating returns exactly as designed) once the app is ready.
export const ACCESS_LEVELS_ENABLED = false;
