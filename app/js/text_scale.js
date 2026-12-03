// ============================================================================
// Home Desk — Global Widget Text & Control Scale Engine
// Stores settings.textScale as number (0.75..1.40, step 0.05) | null.
// When textScale is null or 1.0, --user-text-scale is removed from inline style
// so the :root default (1) takes over seamlessly.
// Also provides --user-control-scale support (defaults to 1).
// ============================================================================

export const TEXT_SCALE_MIN = 0.75;
export const TEXT_SCALE_MAX = 1.40;
export const TEXT_SCALE_STEP = 0.05;
export const TEXT_SCALE_DEFAULT = 1;
export const CONTROL_SCALE_DEFAULT = 1;

/**
 * Normalizes a raw textScale value to a stepped float in [0.75, 1.40], or null
 * when unset, invalid, or equal to the default (1.0).
 * @param {unknown} value
 * @returns {number | null}
 */
export function normalizeTextScale(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  const raw = Number(value);
  if (!Number.isFinite(raw)) return null;
  const clamped = Math.max(TEXT_SCALE_MIN, Math.min(TEXT_SCALE_MAX, raw));
  const snapped = Math.round(clamped / TEXT_SCALE_STEP) * TEXT_SCALE_STEP;
  const fixed = Math.round(snapped * 100) / 100;
  if (Math.abs(fixed - TEXT_SCALE_DEFAULT) < 0.001) return null;
  return fixed;
}

/**
 * Returns the effective numeric text scale multiplier (0.75..1.40, defaulting to 1).
 * @param {unknown} textScale
 * @returns {number}
 */
export function getEffectiveTextScale(textScale) {
  const norm = normalizeTextScale(textScale);
  return norm === null ? TEXT_SCALE_DEFAULT : norm;
}

/**
 * Formats a textScale value for UI badges (e.g. "100% · По теме" or "120%").
 * @param {number | null} textScale
 * @returns {string}
 */
export function formatTextScaleBadge(textScale) {
  const norm = normalizeTextScale(textScale);
  if (norm === null) return '100% · По теме';
  return `${Math.round(norm * 100)}%`;
}

/**
 * Applies or clears --user-text-scale on the theme root element (<html>).
 * When normalized value is null (including 1.0), removes inline override so :root default (1) applies.
 * @param {HTMLElement} targetEl
 * @param {unknown} textScale
 * @returns {number | null}
 */
export function applyTextScale(targetEl, textScale) {
  if (!targetEl || !targetEl.style) return null;
  const norm = normalizeTextScale(textScale);

  if (norm === null) {
    targetEl.style.removeProperty('--user-text-scale');
    targetEl.removeAttribute('data-text-scale');
  } else {
    targetEl.style.setProperty('--user-text-scale', String(norm));
    targetEl.setAttribute('data-text-scale', '1');
  }

  return norm;
}
