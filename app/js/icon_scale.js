// ============================================================================
// Home Desk — Global Widget Icon & Content Scale Engine
// Stores settings.iconScale as number (0.75..1.40, step 0.05) | null.
// CRITICAL: When iconScale is null or 1.0, --user-icon-scale is completely
// removed via removeProperty() and data-icon-scale is removed so every widget
// renders 1-to-1 identically to its native theme defaults.
// ============================================================================

export const ICON_SCALE_MIN = 0.75;
export const ICON_SCALE_MAX = 1.4;
export const ICON_SCALE_STEP = 0.05;
export const ICON_SCALE_DEFAULT = 1;

/**
 * Normalizes a raw iconScale value to a stepped float in [0.75, 1.40], or null
 * when unset, invalid, or equal to the native default (1.0).
 * @param {unknown} value
 * @returns {number | null}
 */
export function normalizeIconScale(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return null;
  const raw = Number(value);
  if (!Number.isFinite(raw)) return null;
  const clamped = Math.max(ICON_SCALE_MIN, Math.min(ICON_SCALE_MAX, raw));
  const snapped = Math.round(clamped / ICON_SCALE_STEP) * ICON_SCALE_STEP;
  const fixed = Math.round(snapped * 100) / 100;
  if (Math.abs(fixed - ICON_SCALE_DEFAULT) < 0.001) return null;
  return fixed;
}

/**
 * Returns the effective numeric multiplier (0.75..1.40, defaulting to 1).
 * @param {unknown} iconScale
 * @returns {number}
 */
export function getEffectiveIconScale(iconScale) {
  const norm = normalizeIconScale(iconScale);
  return norm === null ? ICON_SCALE_DEFAULT : norm;
}

/**
 * Formats an iconScale value for UI badges (e.g. "100% · По теме" or "125%").
 * @param {number | null} iconScale
 * @returns {string}
 */
export function formatIconScaleBadge(iconScale) {
  const norm = normalizeIconScale(iconScale);
  if (norm === null) return '100% · По теме';
  return `${Math.round(norm * 100)}%`;
}

/**
 * Applies or completely clears the global widget icon scale override on the
 * theme root element (<html data-theme="...">).
 *
 * When normalized value is null (including 1.0):
 * - removes --user-icon-scale via removeProperty()
 * - removes data-icon-scale attribute so no override selector matches
 *
 * @param {HTMLElement} targetEl
 * @param {unknown} iconScale
 * @returns {number | null}
 */
export function applyIconScale(targetEl, iconScale) {
  if (!targetEl || !targetEl.style) return null;
  const norm = normalizeIconScale(iconScale);

  if (norm === null) {
    targetEl.style.removeProperty('--user-icon-scale');
    targetEl.removeAttribute('data-icon-scale');
  } else {
    targetEl.style.setProperty('--user-icon-scale', String(norm));
    targetEl.setAttribute('data-icon-scale', '1');
  }

  return norm;
}
