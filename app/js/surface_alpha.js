// ============================================================================
// Home Desk — Surface Transparency Engine (Widgets, Modals, Menus, Panels)
// Stores per-layer alpha as number (0.15..1.00) | null (native theme default).
// CRITICAL: When a layer is null, its CSS custom property is completely removed
// via removeProperty() and its data-alpha-* gate attribute is removed so the
// active [data-theme="..."] renders 100% identically to native.
// Never uses container CSS opacity (text stays 100% crisp at any alpha).
// ============================================================================

export const SURFACE_ALPHA_MIN = 0.15;
export const SURFACE_ALPHA_MAX = 1.0;
export const SURFACE_ALPHA_MIN_PCT = 15;
export const SURFACE_ALPHA_MAX_PCT = 100;

export const SURFACE_ALPHA_LAYERS = Object.freeze([
  {
    key: 'widgets',
    label: 'Карточки виджетов',
    cssVar: '--user-widget-alpha',
    attr: 'data-alpha-widgets',
  },
  {
    key: 'modals',
    label: 'Модальные окна',
    cssVar: '--user-modal-alpha',
    attr: 'data-alpha-modals',
  },
  {
    key: 'menus',
    label: 'Контекстные меню и списки',
    cssVar: '--user-menu-alpha',
    attr: 'data-alpha-menus',
  },
  {
    key: 'panels',
    label: 'Панели и вкладки',
    cssVar: '--user-panel-alpha',
    attr: 'data-alpha-panels',
  },
]);

export function defaultSurfaceAlpha() {
  return {
    widgets: null,
    modals: null,
    menus: null,
    panels: null,
  };
}

/**
 * Normalizes a single alpha value to a clamped float in [0.15, 1.00] or null.
 * Accepts either 0.15..1.00 or percentage 15..100; returns null for empty/invalid.
 * @param {unknown} value
 * @returns {number | null}
 */
export function normalizeAlphaValue(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'boolean') return null;
  const raw = Number(value);
  if (!Number.isFinite(raw)) return null;
  const asUnit = raw > 1 ? raw / 100 : raw;
  const clamped = Math.max(SURFACE_ALPHA_MIN, Math.min(SURFACE_ALPHA_MAX, asUnit));
  return Math.round(clamped * 100) / 100;
}

/**
 * Normalizes the full surfaceAlpha storage object (each layer is number | null).
 * @param {unknown} raw
 * @returns {{ widgets: number | null, modals: number | null, menus: number | null, panels: number | null }}
 */
export function normalizeSurfaceAlpha(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    widgets: normalizeAlphaValue(src.widgets),
    modals: normalizeAlphaValue(src.modals),
    menus: normalizeAlphaValue(src.menus),
    panels: normalizeAlphaValue(src.panels),
  };
}

/**
 * Returns true if at least one layer has a non-null user override.
 * @param {unknown} surfaceAlpha
 * @returns {boolean}
 */
export function hasAnySurfaceAlphaOverride(surfaceAlpha) {
  const norm = normalizeSurfaceAlpha(surfaceAlpha);
  return SURFACE_ALPHA_LAYERS.some((l) => norm[l.key] !== null);
}

/**
 * Returns the native theme opacity percentage (15..100) for a given layer,
 * used strictly to position the UI slider naturally when the layer is in
 * "Авто / По теме" (null) state.
 * @param {string} themeId
 * @param {string} palette
 * @param {'widgets' | 'modals' | 'menus' | 'panels'} layerKey
 * @returns {number}
 */
export function getNativeLayerAlphaPct(themeId, palette, layerKey) {
  if (themeId === 'liquid') {
    const map = { widgets: 44, modals: 72, menus: 72, panels: 42 };
    return map[layerKey] ?? 50;
  }
  if (themeId === 'gta6') {
    const widgets = palette === 'gta6-night' ? 64 : palette === 'gta6-dusk' ? 60 : 58;
    const map = { widgets, modals: 84, menus: 84, panels: 60 };
    return map[layerKey] ?? 64;
  }
  if (themeId === 'nothing') {
    const map = { widgets: 100, modals: 92, menus: 100, panels: 100 };
    return map[layerKey] ?? 100;
  }
  // Clay Studio (sand / almond / espresso)
  const isEspresso = palette === 'espresso';
  const map = {
    widgets: isEspresso ? 84 : 85,
    modals: 86,
    menus: isEspresso ? 89 : 90,
    panels: 84,
  };
  return map[layerKey] ?? 85;
}

/**
 * Applies or completely clears per-layer surface alpha overrides on the theme
 * root element (<html data-theme="...">).
 *
 * When a layer value is null:
 * - removes its inline CSS variable via removeProperty()
 * - removes its data-alpha-* attribute so no override selector matches
 *
 * @param {HTMLElement} targetEl
 * @param {unknown} surfaceAlpha
 */
export function applySurfaceAlpha(targetEl, surfaceAlpha) {
  if (!targetEl || !targetEl.style) return defaultSurfaceAlpha();
  const norm = normalizeSurfaceAlpha(surfaceAlpha);

  for (const layer of SURFACE_ALPHA_LAYERS) {
    const val = norm[layer.key];
    if (val === null) {
      targetEl.style.removeProperty(layer.cssVar);
      targetEl.removeAttribute(layer.attr);
    } else {
      targetEl.style.setProperty(layer.cssVar, String(val));
      targetEl.setAttribute(layer.attr, '1');
    }
  }

  return norm;
}
