// =========================================================================
// Home Desk — User Customization Override Token Layer (v6.8.0)
// Pure OKLCH perceptual accent derivation + WCAG 2.1 contrast verification
// + Surface alpha & global icon scale CSS custom properties on :root.
// Zero inline opacity on components — 100% driven by CSS custom properties.
// =========================================================================

export const ALPHA_BOUNDS = {
  widget: { min: 28, max: 100, step: 1, label: 'Виджеты' },
  modal:  { min: 58, max: 100, step: 1, label: 'Модальные окна' },
  menu:   { min: 62, max: 100, step: 1, label: 'Контекстные меню' },
  panel:  { min: 24, max: 100, step: 1, label: 'Вкладки и панели' },
};

export const ICON_SCALE_BOUNDS = {
  min: 0.75,
  max: 1.40,
  step: 0.05,
  default: 1,
};

// Curated perceptual studio swatches (non-slop, balanced chroma across the hue wheel)
export const CURATED_ACCENT_SWATCHES = [
  { id: 'lavender',   label: 'Лаванда',   hex: '#6E5CB4' },
  { id: 'indigo',     label: 'Индиго',    hex: '#4F6BED' },
  { id: 'teal',       label: 'Бирюза',    hex: '#199E8E' },
  { id: 'sage',       label: 'Шалфей',    hex: '#3F8A5A' },
  { id: 'amber',      label: 'Янтарь',    hex: '#C47B24' },
  { id: 'terracotta', label: 'Терракота', hex: '#B95432' },
  { id: 'rose',       label: 'Роза',      hex: '#C83269' },
  { id: 'crimson',    label: 'Рубин',     hex: '#DC2F3B' },
  { id: 'slate',      label: 'Графит',    hex: '#6C7A91' },
];

export const DEFAULT_CUSTOM = Object.freeze({
  widgetAlpha: null, // null = theme native default; otherwise 28..100
  modalAlpha: null,  // null = theme native default; otherwise 58..100
  menuAlpha: null,   // null = theme native default; otherwise 62..100
  panelAlpha: null,  // null = theme native default; otherwise 24..100
  accent: '',        // '' = theme native default; otherwise #RRGGBB
  iconScale: 1,      // 0.75..1.40 (1 = theme native default)
});

// Native default alpha percentages for each theme/palette (used for slider thumb positioning when unset)
export function getThemeDefaultAlphas(themeId = 'clay', palette = 'sand') {
  if (themeId === 'liquid') {
    return { widget: 44, modal: 72, menu: 78, panel: 50 };
  }
  if (themeId === 'gta6') {
    if (palette === 'gta6-night') return { widget: 64, modal: 84, menu: 78, panel: 58 };
    if (palette === 'gta6-dusk')  return { widget: 60, modal: 84, menu: 76, panel: 58 };
    return { widget: 58, modal: 84, menu: 74, panel: 58 };
  }
  if (themeId === 'nothing') {
    return { widget: 100, modal: 92, menu: 100, panel: 92 };
  }
  // Clay Studio (sand / almond / espresso)
  return { widget: 85, modal: 86, menu: 90, panel: 84 };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeAlphaValue(val, key) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const b = ALPHA_BOUNDS[key];
  return clamp(Math.round(n), b.min, b.max);
}

export function normalizeCustomSettings(raw, legacyAccent = '') {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawAcc = typeof src.accent === 'string' && /^#[0-9a-f]{6}$/i.test(src.accent.trim())
    ? src.accent.trim().toUpperCase()
    : (typeof legacyAccent === 'string' && /^#[0-9a-f]{6}$/i.test(legacyAccent.trim())
        ? legacyAccent.trim().toUpperCase()
        : '');

  let iconScale = Number(src.iconScale);
  if (!Number.isFinite(iconScale)) iconScale = 1;
  iconScale = clamp(Math.round(iconScale * 20) / 20, ICON_SCALE_BOUNDS.min, ICON_SCALE_BOUNDS.max);

  return {
    widgetAlpha: normalizeAlphaValue(src.widgetAlpha, 'widget'),
    modalAlpha:  normalizeAlphaValue(src.modalAlpha, 'modal'),
    menuAlpha:   normalizeAlphaValue(src.menuAlpha, 'menu'),
    panelAlpha:  normalizeAlphaValue(src.panelAlpha, 'panel'),
    accent: rawAcc,
    iconScale,
  };
}

export function countCustomOverrides(custom) {
  if (!custom || typeof custom !== 'object') return 0;
  let n = 0;
  if (custom.widgetAlpha !== null && custom.widgetAlpha !== undefined) n++;
  if (custom.modalAlpha !== null && custom.modalAlpha !== undefined) n++;
  if (custom.menuAlpha !== null && custom.menuAlpha !== undefined) n++;
  if (custom.panelAlpha !== null && custom.panelAlpha !== undefined) n++;
  if (custom.accent && /^#[0-9a-f]{6}$/i.test(custom.accent)) n++;
  if (Number.isFinite(Number(custom.iconScale)) && Math.abs(Number(custom.iconScale) - 1) >= 0.01) n++;
  return n;
}

export function hasCustomOverrides(custom) {
  return countCustomOverrides(custom) > 0;
}

// =========================================================================
// OKLCH Perceptual Color Math (Björn Ottosson) & WCAG 2.1 Contrast
// =========================================================================

export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '').trim();
  if (!/^[0-9a-f]{6}$/i.test(h)) return [110, 92, 180];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHex(r, g, b) {
  const toH = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`.toUpperCase();
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

export function rgbToOklch(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bk = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

  const C = Math.sqrt(a * a + bk * bk);
  let H = (Math.atan2(bk, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

function oklchToLinearRgbRaw(L, C, H) {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const bk = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * bk;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * bk;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * bk;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function inSrgbGamut(rgb) {
  return rgb[0] >= -0.0005 && rgb[0] <= 1.0005
      && rgb[1] >= -0.0005 && rgb[1] <= 1.0005
      && rgb[2] >= -0.0005 && rgb[2] <= 1.0005;
}

// Perceptual gamut-mapped OKLCH -> sRGB (preserves L and H via binary chroma reduction)
export function oklchToRgb(L, C, H) {
  const cL = clamp(L, 0, 1);
  let cC = Math.max(0, C);
  let lin = oklchToLinearRgbRaw(cL, cC, H);
  if (!inSrgbGamut(lin) && cC > 0) {
    let lo = 0;
    let hi = cC;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) * 0.5;
      const test = oklchToLinearRgbRaw(cL, mid, H);
      if (inSrgbGamut(test)) {
        lo = mid;
        lin = test;
      } else {
        hi = mid;
      }
    }
  }
  return [
    clamp(Math.round(linearToSrgb(clamp(lin[0], 0, 1)) * 255), 0, 255),
    clamp(Math.round(linearToSrgb(clamp(lin[1], 0, 1)) * 255), 0, 255),
    clamp(Math.round(linearToSrgb(clamp(lin[2], 0, 1)) * 255), 0, 255),
  ];
}

export function relativeLuminance([r, g, b]) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(rgb1, rgb2) {
  const y1 = relativeLuminance(rgb1);
  const y2 = relativeLuminance(rgb2);
  const lighter = Math.max(y1, y2);
  const darker = Math.min(y1, y2);
  return (lighter + 0.05) / (darker + 0.05);
}

function fmtOklch(L, C, H, alpha = null) {
  const lStr = clamp(L, 0, 1).toFixed(4);
  const cStr = Math.max(0, C).toFixed(4);
  const hStr = ((H % 360) + 360) % 360;
  const hFmt = hStr.toFixed(1);
  if (alpha === null || alpha === undefined) {
    return `oklch(${lStr} ${cStr} ${hFmt})`;
  }
  return `oklch(${lStr} ${cStr} ${hFmt} / ${clamp(alpha, 0, 1).toFixed(3)})`;
}

/**
 * Derives a complete, perceptually balanced accent token ramp in OKLCH from any user hex color,
 * guaranteeing WCAG AA (>= 4.5:1) contrast for text on accent buttons (--accent-ink).
 */
export function deriveAccentTokens(hex, isDarkTheme = false) {
  const rgb = hexToRgb(hex);
  const ok = rgbToOklch(rgb[0], rgb[1], rgb[2]);
  const cleanHex = rgbToHex(rgb[0], rgb[1], rgb[2]);

  // 1. Hover state: lift lightness in dark themes, deepen slightly in light themes
  const hoverL = isDarkTheme
    ? (ok.L > 0.84 ? Math.max(0.70, ok.L - 0.06) : Math.min(0.92, ok.L + 0.06))
    : (ok.L < 0.28 ? Math.min(0.42, ok.L + 0.07) : Math.max(0.24, ok.L - 0.055));
  const hoverRgb = oklchToRgb(hoverL, ok.C * 1.03, ok.H);
  const accentHover = rgbToHex(hoverRgb[0], hoverRgb[1], hoverRgb[2]);

  // 2. Tactile lip (3D bottom edge for Clay / tactile buttons)
  const lipL = Math.max(0.16, ok.L - 0.14);
  const lipRgb = oklchToRgb(lipL, ok.C * 0.90, ok.H);
  const accentLip = rgbToHex(lipRgb[0], lipRgb[1], lipRgb[2]);

  // 3. Subtle background tint & border hairline in perceptual OKLCH
  const softAlpha = isDarkTheme ? 0.21 : 0.15;
  const borderL = isDarkTheme ? clamp(ok.L + 0.06, 0.56, 0.84) : clamp(ok.L - 0.04, 0.36, 0.62);
  const borderAlpha = isDarkTheme ? 0.46 : 0.38;
  const focusAlpha = isDarkTheme ? 0.44 : 0.36;

  const accentSoft = fmtOklch(ok.L, ok.C, ok.H, softAlpha);
  const accentBorder = fmtOklch(borderL, ok.C * 0.95, ok.H, borderAlpha);
  const focusRing = fmtOklch(ok.L, ok.C, ok.H, focusAlpha);

  // 4. WCAG AA guaranteed ink on accent button (#FFFFFF vs deep tinted dark ink)
  const whiteRgb = [255, 255, 255];
  const deepInkRgb = [17, 19, 24];   // #111318
  const obsidianRgb = [9, 10, 13];   // #090A0D
  const blackRgb = [0, 0, 0];        // #000000

  const crWhite = contrastRatio(rgb, whiteRgb);
  const crDeep = contrastRatio(rgb, deepInkRgb);
  const crObs = contrastRatio(rgb, obsidianRgb);
  const crBlack = contrastRatio(rgb, blackRgb);

  let accentInk = '#FFFFFF';
  let inkContrast = crWhite;
  if (crWhite >= 4.5 && crWhite >= crDeep) {
    accentInk = '#FFFFFF';
    inkContrast = crWhite;
  } else if (crDeep >= 4.5 && crDeep >= crWhite) {
    accentInk = '#111318';
    inkContrast = crDeep;
  } else if (crObs >= 4.5 && crObs >= crWhite) {
    accentInk = '#090A0D';
    inkContrast = crObs;
  } else if (crBlack >= crWhite) {
    accentInk = '#000000';
    inkContrast = crBlack;
  }

  // 5. Readable accent ink on surface (for accent text/links on dark or light cards)
  const textL = isDarkTheme ? clamp(ok.L, 0.68, 0.88) : clamp(ok.L, 0.34, 0.54);
  const textRgb = oklchToRgb(textL, ok.C, ok.H);
  const accentText = rgbToHex(textRgb[0], textRgb[1], textRgb[2]);

  const wcagLevel = inkContrast >= 7.0 ? 'AAA' : (inkContrast >= 4.5 ? 'AA' : 'AA+');

  return {
    accent: cleanHex,
    accentHover,
    accentLip,
    accentSoft,
    accentBorder,
    accentInk,
    accentText,
    focusRing,
    modalAccent: cleanHex,
    oklch: ok,
    inkContrast: Number(inkContrast.toFixed(2)),
    wcagLevel,
  };
}

const ACCENT_OVERRIDE_VARS = [
  '--accent',
  '--accent-hover',
  '--accent-lip',
  '--accent-soft',
  '--accent-border',
  '--accent-ink',
  '--accent-text',
  '--focus-ring',
  '--modal-accent',
];

const SURFACE_OVERRIDE_VARS = [
  '--user-widget-alpha',
  '--user-widget-elev-alpha',
  '--user-widget-hover-alpha',
  '--user-modal-alpha',
  '--user-modal-head-alpha',
  '--user-menu-alpha',
  '--user-panel-alpha',
  '--user-panel-elev-alpha',
];

/**
 * Applies the user customization override layer purely via CSS custom properties
 * and data-user-* attributes on :root (document.documentElement).
 * Never mutates individual component inline styles.
 */
export function applyCustomTokens(rootEl, rawCustom, { isDarkTheme = false } = {}) {
  if (!rootEl) return null;
  const c = normalizeCustomSettings(rawCustom);

  // 1. Surface background alpha overrides (0..1 float CSS vars + activation data-attributes)
  if (c.widgetAlpha !== null) {
    const a = c.widgetAlpha / 100;
    rootEl.setAttribute('data-user-widget-alpha', '1');
    rootEl.style.setProperty('--user-widget-alpha', a.toFixed(3));
    rootEl.style.setProperty('--user-widget-elev-alpha', Math.min(1, a + 0.08).toFixed(3));
    rootEl.style.setProperty('--user-widget-hover-alpha', Math.min(1, a + 0.11).toFixed(3));
  } else {
    rootEl.removeAttribute('data-user-widget-alpha');
    rootEl.style.removeProperty('--user-widget-alpha');
    rootEl.style.removeProperty('--user-widget-elev-alpha');
    rootEl.style.removeProperty('--user-widget-hover-alpha');
  }

  if (c.modalAlpha !== null) {
    const a = c.modalAlpha / 100;
    rootEl.setAttribute('data-user-modal-alpha', '1');
    rootEl.style.setProperty('--user-modal-alpha', a.toFixed(3));
    rootEl.style.setProperty('--user-modal-head-alpha', Math.min(1, a + 0.06).toFixed(3));
  } else {
    rootEl.removeAttribute('data-user-modal-alpha');
    rootEl.style.removeProperty('--user-modal-alpha');
    rootEl.style.removeProperty('--user-modal-head-alpha');
  }

  if (c.menuAlpha !== null) {
    const a = c.menuAlpha / 100;
    rootEl.setAttribute('data-user-menu-alpha', '1');
    rootEl.style.setProperty('--user-menu-alpha', a.toFixed(3));
  } else {
    rootEl.removeAttribute('data-user-menu-alpha');
    rootEl.style.removeProperty('--user-menu-alpha');
  }

  if (c.panelAlpha !== null) {
    const a = c.panelAlpha / 100;
    rootEl.setAttribute('data-user-panel-alpha', '1');
    rootEl.style.setProperty('--user-panel-alpha', a.toFixed(3));
    rootEl.style.setProperty('--user-panel-elev-alpha', Math.min(1, a + 0.10).toFixed(3));
  } else {
    rootEl.removeAttribute('data-user-panel-alpha');
    rootEl.style.removeProperty('--user-panel-alpha');
    rootEl.style.removeProperty('--user-panel-elev-alpha');
  }

  // 2. Global widget icon/content scale multiplier
  rootEl.style.setProperty('--user-icon-scale', String(c.iconScale));
  if (Math.abs(c.iconScale - 1) >= 0.01) {
    rootEl.setAttribute('data-user-icon-scale', '1');
  } else {
    rootEl.removeAttribute('data-user-icon-scale');
  }

  // 3. OKLCH Accent color override (only applied when user explicitly chose an accent)
  let accentTokens = null;
  if (c.accent) {
    accentTokens = deriveAccentTokens(c.accent, isDarkTheme);
    rootEl.setAttribute('data-user-accent', '1');
    rootEl.style.setProperty('--accent', accentTokens.accent);
    rootEl.style.setProperty('--accent-hover', accentTokens.accentHover);
    rootEl.style.setProperty('--accent-lip', accentTokens.accentLip);
    rootEl.style.setProperty('--accent-soft', accentTokens.accentSoft);
    rootEl.style.setProperty('--accent-border', accentTokens.accentBorder);
    rootEl.style.setProperty('--accent-ink', accentTokens.accentInk);
    rootEl.style.setProperty('--accent-text', accentTokens.accentText);
    rootEl.style.setProperty('--focus-ring', accentTokens.focusRing);
    rootEl.style.setProperty('--modal-accent', accentTokens.modalAccent);
  } else {
    rootEl.removeAttribute('data-user-accent');
    for (const v of ACCENT_OVERRIDE_VARS) {
      rootEl.style.removeProperty(v);
    }
  }

  return { custom: c, accentTokens };
}

export function clearCustomTokens(rootEl) {
  if (!rootEl) return;
  for (const attr of [
    'data-user-widget-alpha',
    'data-user-modal-alpha',
    'data-user-menu-alpha',
    'data-user-panel-alpha',
    'data-user-icon-scale',
    'data-user-accent',
  ]) {
    rootEl.removeAttribute(attr);
  }
  for (const v of [...ACCENT_OVERRIDE_VARS, ...SURFACE_OVERRIDE_VARS]) {
    rootEl.style.removeProperty(v);
  }
  rootEl.style.setProperty('--user-icon-scale', '1');
}
