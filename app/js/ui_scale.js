// ============================================================================
// Home Desk — Adaptive Grid, Viewport & Interface Scale Engine
// Manages:
//   - --user-grid-scale & --ui-scale (grid cell & card sizing, Auto + 60%..140%)
//   - --user-interface-scale & --topbar-scale (shell, tabs, modals, menus, 80%..130%)
//   - --content-scale (fixed at 1 so widget interiors scale via @container + --user-text-scale)
// Stores device-local preferences in chrome.storage.local (key 'nt:ui_scale_v1',
// with localStorage fallback) so monitor-specific scaling never breaks another setup.
// ============================================================================

export const BASE_CELL = 36;
export const BASE_GAP = 8;
const BASE_PITCH = BASE_CELL + BASE_GAP; // 44px

export const UI_SCALE_MIN = 0.55;
export const UI_SCALE_MAX = 1.75;

export const MANUAL_SCALE_MIN = 0.60;
export const MANUAL_SCALE_MAX = 1.40;
export const MANUAL_SCALE_STEP = 0.05;
export const MANUAL_SCALE_DEFAULT = 1;

// Physical comfortable cell size bounds for Auto mode:
//   - Min 0.78 (~28px cell) keeps compact laptops/windows usable without scroll
//   - Max 1.18 (~42px cell, 51px pitch) hard-clamps cell growth on 2K/4K monitors
//     so larger displays gain MORE columns & rows instead of inflating widgets.
export const AUTO_SCALE_MIN = 0.78;
export const AUTO_SCALE_MAX = 1.14;

export const CONTENT_SCALE_MIN = 0.94;
export const CONTENT_SCALE_MAX = 1.48;

export const AUTO_INTERFACE_SCALE_MIN = 0.94;
export const AUTO_INTERFACE_SCALE_MAX = 1.32;

export const INTERFACE_SCALE_MIN = 0.80;
export const INTERFACE_SCALE_MAX = 1.30;
export const INTERFACE_SCALE_STEP = 0.05;
export const INTERFACE_SCALE_DEFAULT = 1;

export const TOPBAR_SCALE_MIN = INTERFACE_SCALE_MIN;
export const TOPBAR_SCALE_MAX = INTERFACE_SCALE_MAX;

export const UI_SCALE_STORAGE_KEY = 'nt:ui_scale_v1';

// Reference workspace footprint for the canonical 24x12 starter layout (leaving ~25-35% breathing room)
const COMPACT_FIT_W = 24 * BASE_PITCH * 1.38; // 1457px
const COMPACT_FIT_H = 12 * BASE_PITCH * 1.38; // 728px

const clampNum = (v, min, max) => Math.min(Math.max(v, min), max);

const hasChromeLocalStorage = () => (
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
);

/**
 * Normalizes a manual grid scale multiplier to a stepped float in [0.60, 1.40] (step 0.05).
 * Defaults to 1 when unset or invalid.
 * @param {unknown} value
 * @returns {number}
 */
export function normalizeManualScale(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return MANUAL_SCALE_DEFAULT;
  }
  const raw = Number(value);
  if (!Number.isFinite(raw)) return MANUAL_SCALE_DEFAULT;
  const clamped = clampNum(raw, MANUAL_SCALE_MIN, MANUAL_SCALE_MAX);
  const snapped = Math.round(clamped / MANUAL_SCALE_STEP) * MANUAL_SCALE_STEP;
  return Math.round(snapped * 100) / 100;
}

/**
 * Normalizes a manual interface scale value to a stepped float in [0.80, 1.30] (step 0.05).
 * Defaults to 1 when unset or invalid.
 * @param {unknown} value
 * @returns {number}
 */
export function normalizeInterfaceScale(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return INTERFACE_SCALE_DEFAULT;
  }
  const raw = Number(value);
  if (!Number.isFinite(raw)) return INTERFACE_SCALE_DEFAULT;
  const clamped = clampNum(raw, INTERFACE_SCALE_MIN, INTERFACE_SCALE_MAX);
  const snapped = Math.round(clamped / INTERFACE_SCALE_STEP) * INTERFACE_SCALE_STEP;
  return Math.round(snapped * 100) / 100;
}

/**
 * Normalizes device-local UI & interface scale preferences.
 * @param {unknown} raw
 * @returns {{ auto: boolean, manualScale: number, interfaceScale: number }}
 */
export function normalizeUiScalePrefs(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      auto: true,
      manualScale: MANUAL_SCALE_DEFAULT,
      interfaceScale: INTERFACE_SCALE_DEFAULT,
    };
  }
  return {
    auto: raw.auto !== false,
    manualScale: normalizeManualScale(raw.manualScale),
    interfaceScale: normalizeInterfaceScale(raw.interfaceScale),
  };
}

/**
 * Computes autoScale from physical workspace dimensions with a hard upper clamp:
 * - 1366x768 (laptop): ~0.95-0.96 -> 24x12 occupies ~75-85% with zero vertical scroll.
 * - 1920x1080 (Full HD): ~1.05 -> 24x12 occupies ~55-65% with ample space around.
 * - 2560x1440 (27" 2K): ~1.16 -> 24x12 occupies ~45-50% width & ~46-50% height,
 *   unlocking ~49x25 grid capacity for many more widgets.
 * - 4K+: hard-clamped at AUTO_SCALE_MAX (1.18, ~42px cell) so extra screen space
 *   adds more columns and rows rather than inflating widget cards.
 * @param {number} boardWidth
 * @param {number} boardHeight
 * @returns {number}
 */
export function computeAutoScale(boardWidth, boardHeight) {
  const w = Math.max(320, Number(boardWidth) || 1280);
  const h = Math.max(240, Number(boardHeight) || 720);

  // 1) Compact screen fit cap: ensures default 24x12 fits without vertical scroll on laptops
  const fitByW = w / COMPACT_FIT_W;
  const fitByH = h / COMPACT_FIT_H;
  const fitScale = Math.min(fitByW, fitByH);

  // 2) Gentle physical comfort growth on larger monitors, strictly clamped at AUTO_SCALE_MAX (1.14)
  const extraW = Math.max(0, (w - COMPACT_FIT_W) / 1400);
  const extraH = Math.max(0, (h - COMPACT_FIT_H) / 760);
  const comfortScale = 0.94 + Math.min(extraW, extraH) * 0.16;

  const rawScale = fitScale < 1 ? Math.min(fitScale, comfortScale) : comfortScale;
  const rounded = Math.round(rawScale * 100) / 100;
  return clampNum(rounded, AUTO_SCALE_MIN, AUTO_SCALE_MAX);
}

/**
 * Computes final effective grid scale = clamp(UI_SCALE_MIN, (isAuto ? autoScale : 1) * manualScale, UI_SCALE_MAX).
 * @param {{ autoScale: number, isAuto: boolean, manualScale: number }} params
 * @returns {number}
 */
export function computeEffectiveUiScale({ autoScale = 1, isAuto = true, manualScale = 1 } = {}) {
  const safeAuto = isAuto ? clampNum(Number(autoScale) || 1, AUTO_SCALE_MIN, AUTO_SCALE_MAX) : 1;
  const safeManual = normalizeManualScale(manualScale);
  const raw = safeAuto * safeManual;
  return clampNum(Math.round(raw * 1000) / 1000, UI_SCALE_MIN, UI_SCALE_MAX);
}

/**
 * Computes topbar scale directly from user interface scale (decoupled from grid scale).
 * @param {number} interfaceScale
 * @returns {number}
 */
export function computeTopbarScale(interfaceScale) {
  return normalizeInterfaceScale(interfaceScale);
}

/**
 * Computes viewport-adaptive content/typography scale so widget text stays
 * crisp and readable on 2K/ultrawide/4K monitors while staying compact on laptops.
 * @param {number} uiScale
 * @param {number} boardWidth
 * @param {number} boardHeight
 * @returns {number}
 */
export function computeContentScale(uiScale = 1, boardWidth = 0, boardHeight = 0) {
  const w = Number(boardWidth) || 0;
  const h = Number(boardHeight) || 0;
  if (w > 0 && h > 0) {
    const rx = w / 1520;
    const ry = h / 840;
    const baseRatio = Math.min(rx, ry) * 0.8 + Math.sqrt(rx * ry) * 0.2;
    const raw = baseRatio >= 1
      ? 1 + (baseRatio - 1) * 0.46
      : 1 - (1 - baseRatio) * 0.22;
    return clampNum(Math.round(raw * 100) / 100, CONTENT_SCALE_MIN, CONTENT_SCALE_MAX);
  }
  const s = clampNum(Number(uiScale) || 1, UI_SCALE_MIN, UI_SCALE_MAX);
  const raw = s >= 1 ? 1 + (s - 1) * 0.85 : 1 - (1 - s) * 0.25;
  return clampNum(Math.round(raw * 100) / 100, CONTENT_SCALE_MIN, CONTENT_SCALE_MAX);
}

/**
 * Computes viewport-adaptive interface/topbar scale for Auto mode.
 * @param {number} boardWidth
 * @param {number} boardHeight
 * @returns {number}
 */
export function computeAutoInterfaceScale(boardWidth = 0, boardHeight = 0) {
  const w = Number(boardWidth) || 0;
  const h = Number(boardHeight) || 0;
  if (w <= 0 || h <= 0) return 1;
  const rx = w / 1520;
  const ry = h / 840;
  const baseRatio = Math.min(rx, ry) * 0.8 + Math.sqrt(rx * ry) * 0.2;
  const raw = baseRatio >= 1
    ? 1 + (baseRatio - 1) * 0.34
    : 1 - (1 - baseRatio) * 0.18;
  return clampNum(Math.round(raw * 100) / 100, AUTO_INTERFACE_SCALE_MIN, AUTO_INTERFACE_SCALE_MAX);
}

/**
 * Computes crisp integer cellSize, rowHeight, gap, and vertical pitch for a given grid scale.
 * @param {number} uiScale
 * @returns {{ cell: number, rowHeight: number, gap: number, pitchY: number, scale: number, contentScale: number }}
 */
export function getScaledGridMetrics(uiScale = 1, contentScale = 1) {
  const s = clampNum(Number(uiScale) || 1, UI_SCALE_MIN, UI_SCALE_MAX);
  const cell = Math.max(20, Math.round(BASE_CELL * s));
  const gap = Math.max(4, Math.round(BASE_GAP * s));
  const cs = clampNum(Number(contentScale) || 1, 0.85, 1.65);
  return {
    cell,
    rowHeight: cell,
    gap,
    pitchY: cell + gap,
    scale: s,
    contentScale: cs,
  };
}

/**
 * Computes exact visible grid columns and rows strictly from real viewport /
 * container inner dimensions (never from board.scrollHeight or offsetHeight).
 * @param {number} usableWidth
 * @param {number} usableHeight
 * @param {{ cell: number, gap: number }} metrics
 * @returns {{ cols: number, rows: number }}
 */
export function computeVisibleGridBounds(usableWidth, usableHeight, metrics) {
  const cell = Math.max(20, Number(metrics?.cell) || BASE_CELL);
  const gap = Math.max(4, Number(metrics?.gap) || BASE_GAP);
  const w = Math.max(0, Number(usableWidth) || 0);
  const h = Math.max(0, Number(usableHeight) || 0);
  const cols = w > 0 ? Math.max(4, Math.floor((w + gap) / (cell + gap))) : 12;
  const rows = h > 0 ? Math.max(6, Math.floor((h + gap) / (cell + gap))) : 12;
  return { cols, rows };
}

/**
 * Applies grid scale variables (--ui-scale, --user-grid-scale, --content-scale, --cell, --gap)
 * on the root element. Does NOT touch --user-interface-scale or --topbar-scale.
 * @param {HTMLElement} targetEl
 * @param {number} uiScale
 * @returns {{ cell: number, rowHeight: number, gap: number, pitchY: number, scale: number, contentScale: number }}
 */
export function applyUiScale(targetEl, uiScale = 1, opts = {}) {
  const contentScale = opts && Number.isFinite(Number(opts.contentScale))
    ? clampNum(Number(opts.contentScale), 0.85, 1.65)
    : computeContentScale(uiScale);
  const metrics = getScaledGridMetrics(uiScale, contentScale);
  if (!targetEl || !targetEl.style) return metrics;
  targetEl.style.setProperty('--ui-scale', String(metrics.scale));
  targetEl.style.setProperty('--user-grid-scale', String(metrics.scale));
  targetEl.style.setProperty('--content-scale', String(metrics.contentScale));
  targetEl.style.setProperty('--cell', `${metrics.cell}px`);
  targetEl.style.setProperty('--gap', `${metrics.gap}px`);
  return metrics;
}

/**
 * Applies --user-interface-scale and --topbar-scale on the root element.
 * Combines manual interfaceScale with viewport-adaptive autoInterfaceScale.
 * @param {HTMLElement} targetEl
 * @param {unknown} interfaceScale
 * @param {number} autoInterfaceScale
 * @returns {number}
 */
export function applyInterfaceScale(targetEl, interfaceScale = INTERFACE_SCALE_DEFAULT, autoInterfaceScale = 1) {
  const norm = normalizeInterfaceScale(interfaceScale);
  const autoMult = clampNum(Number(autoInterfaceScale) || 1, AUTO_INTERFACE_SCALE_MIN, AUTO_INTERFACE_SCALE_MAX);
  const effective = clampNum(Math.round(norm * autoMult * 100) / 100, 0.76, 1.50);
  if (!targetEl || !targetEl.style) return effective;
  targetEl.style.setProperty('--user-interface-scale', String(effective));
  targetEl.style.setProperty('--topbar-scale', String(effective));
  return effective;
}

/**
 * Formats the grid scale badge for Settings UI.
 * @param {number} manualScale
 * @param {boolean} isAuto
 * @param {number} effectiveScale
 * @returns {string}
 */
export function formatGridScaleBadge(manualScale, isAuto, effectiveScale) {
  const manPct = Math.round(normalizeManualScale(manualScale) * 100);
  const effPct = Math.round(clampNum(Number(effectiveScale) || 1, UI_SCALE_MIN, UI_SCALE_MAX) * 100);
  if (isAuto && manPct === 100) return `100% · Авто (${effPct}%)`;
  if (isAuto) return `${manPct}% · Итого ${effPct}%`;
  return `${manPct}% · Вручную`;
}

/**
 * Formats the interface scale badge for Settings UI.
 * @param {number} interfaceScale
 * @returns {string}
 */
export function formatInterfaceScaleBadge(interfaceScale) {
  const norm = normalizeInterfaceScale(interfaceScale);
  if (norm === INTERFACE_SCALE_DEFAULT) return '100% · Стандарт';
  return `${Math.round(norm * 100)}%`;
}

/**
 * Loads device-local UI & interface scale preferences from chrome.storage.local (or localStorage).
 * @returns {Promise<{ auto: boolean, manualScale: number, interfaceScale: number }>}
 */
export async function loadUiScalePrefs() {
  if (hasChromeLocalStorage()) {
    try {
      const res = await chrome.storage.local.get(UI_SCALE_STORAGE_KEY);
      return normalizeUiScalePrefs(res?.[UI_SCALE_STORAGE_KEY]);
    } catch (_) {
      return normalizeUiScalePrefs(null);
    }
  }
  try {
    const raw = localStorage.getItem(UI_SCALE_STORAGE_KEY);
    return normalizeUiScalePrefs(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return normalizeUiScalePrefs(null);
  }
}

/**
 * Saves device-local UI & interface scale preferences to chrome.storage.local (or localStorage).
 * @param {{ auto: boolean, manualScale: number, interfaceScale?: number }} prefs
 * @returns {Promise<{ auto: boolean, manualScale: number, interfaceScale: number }>}
 */
export async function saveUiScalePrefs(prefs) {
  const norm = normalizeUiScalePrefs(prefs);
  if (hasChromeLocalStorage()) {
    try {
      await chrome.storage.local.set({ [UI_SCALE_STORAGE_KEY]: norm });
    } catch (_) {
      // ignore
    }
    return norm;
  }
  try {
    localStorage.setItem(UI_SCALE_STORAGE_KEY, JSON.stringify(norm));
  } catch (_) {
    // ignore
  }
  return norm;
}
