// ============================================================================
// Home Desk — Perceptual OKLCH Custom Accent Engine
// Computes gamut-safe OKLCH derived tokens (--accent, --accent-hover,
// --accent-lip, --accent-soft, --accent-border, --accent-ink, --focus-ring,
// --modal-accent) with guaranteed WCAG AA (>= 4.5:1) ink contrast, and cleanly
// strips all overrides via removeProperty() when customAccent === null.
// ============================================================================

export const ACCENT_CSS_VARS = Object.freeze([
  '--accent',
  '--accent-hover',
  '--accent-lip',
  '--accent-soft',
  '--accent-border',
  '--accent-ink',
  '--focus-ring',
  '--modal-accent',
]);

export const ACCENT_SWATCHES = Object.freeze([
  { id: 'lavender',   name: 'Лаванда',   hex: '#6E5CB4' },
  { id: 'cobalt',     name: 'Кобальт',   hex: '#3B7DDD' },
  { id: 'teal',       name: 'Бирюза',    hex: '#14B8A6' },
  { id: 'emerald',    name: 'Изумруд',   hex: '#1F9D6B' },
  { id: 'amber',      name: 'Янтарь',    hex: '#E5941A' },
  { id: 'terracotta', name: 'Терракота', hex: '#D95D39' },
  { id: 'rose',       name: 'Роза',      hex: '#E13D7E' },
  { id: 'crimson',    name: 'Алый',      hex: '#E02424' },
]);

/**
 * Normalizes a custom accent color to uppercase #RRGGBB or returns null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeCustomAccent(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

// ---------- sRGB <-> Linear sRGB <-> Oklab <-> OKLCH ----------

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function srgbToLinear(c8) {
  const s = c8 / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgb(lin) {
  const c = clamp01(lin);
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp01(s) * 255);
}

export function hexToRgb(hex) {
  const norm = normalizeCustomAccent(hex);
  if (!norm) return [110, 92, 180];
  return [
    parseInt(norm.slice(1, 3), 16),
    parseInt(norm.slice(3, 5), 16),
    parseInt(norm.slice(5, 7), 16),
  ];
}

export function rgbToHex(r, g, b) {
  const f = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${f(r)}${f(g)}${f(b)}`.toUpperCase();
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
  const bVal = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

  const C = Math.sqrt(a * a + bVal * bVal);
  let H = Math.atan2(bVal, a) * (180 / Math.PI);
  if (H < 0) H += 360;
  return { L, C, H };
}

function oklchToLinearRgb(L, C, H) {
  const hRad = H * (Math.PI / 180);
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
}

function isInSrgbGamut(lr, lg, lb) {
  const eps = 0.0005;
  return (
    lr >= -eps && lr <= 1 + eps &&
    lg >= -eps && lg <= 1 + eps &&
    lb >= -eps && lb <= 1 + eps
  );
}

/**
 * Converts OKLCH to sRGB while preserving perceptual hue H and lightness L
 * via binary-search chroma clamping inside the sRGB gamut.
 */
export function oklchToRgb(L, C, H) {
  const clampedL = clamp01(L);
  const clampedC = Math.max(0, C);
  const raw = oklchToLinearRgb(clampedL, clampedC, H);
  if (isInSrgbGamut(raw[0], raw[1], raw[2])) {
    return [linearToSrgb(raw[0]), linearToSrgb(raw[1]), linearToSrgb(raw[2])];
  }
  let lo = 0;
  let hi = clampedC;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    const test = oklchToLinearRgb(clampedL, mid, H);
    if (isInSrgbGamut(test[0], test[1], test[2])) lo = mid;
    else hi = mid;
  }
  const safe = oklchToLinearRgb(clampedL, lo, H);
  return [linearToSrgb(safe[0]), linearToSrgb(safe[1]), linearToSrgb(safe[2])];
}

// ---------- WCAG 2.1 Contrast ----------

export function relativeLuminance(rgb) {
  const [r, g, b] = rgb;
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(rgbA, rgbB) {
  const l1 = relativeLuminance(rgbA);
  const l2 = relativeLuminance(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Chooses a WCAG AA (>= 4.5:1) ink color on top of an accent fill.
 * Prefers tinted dark ink (#12141A) over pure black when both pass AA.
 */
export function pickWcagAccentInk(accentRgb) {
  const white = [255, 255, 255];
  const darkTinted = [18, 20, 26]; // #12141A
  const pureBlack = [0, 0, 0];

  const crWhite = contrastRatio(accentRgb, white);
  const crDark = contrastRatio(accentRgb, darkTinted);

  if (crWhite >= 4.5 && crWhite >= crDark) {
    return { ink: '#FFFFFF', contrast: crWhite };
  }
  if (crDark >= 4.5 && crDark > crWhite) {
    return { ink: '#12141A', contrast: crDark };
  }
  const crBlack = contrastRatio(accentRgb, pureBlack);
  return crBlack >= crWhite
    ? { ink: '#000000', contrast: crBlack }
    : { ink: '#FFFFFF', contrast: crWhite };
}

function rgbaStr(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Number(alpha.toFixed(3))})`;
}

// ---------- Token Derivation ----------

/**
 * Derives the complete accent token set from a user-selected hex color in OKLCH.
 * @param {string} hex
 * @param {{ isDark?: boolean }} [opts]
 */
export function deriveAccentTokens(hex, { isDark = false } = {}) {
  const norm = normalizeCustomAccent(hex);
  if (!norm) return null;

  const baseRgb = hexToRgb(norm);
  const { L, C, H } = rgbToOklch(baseRgb[0], baseRgb[1], baseRgb[2]);

  // Hover state: lighter in dark themes (unless already near-white), darker in light themes (unless near-black)
  let hoverL;
  if (isDark) {
    hoverL = L > 0.84 ? Math.max(0.72, L - 0.075) : Math.min(0.95, L + 0.065);
  } else {
    hoverL = L < 0.24 ? Math.min(0.36, L + 0.08) : Math.max(0.14, L - 0.065);
  }
  const hoverRgb = oklchToRgb(hoverL, C * 1.03, H);

  // Tactile 3D lip / active switch border: perceptually deeper
  const lipL = Math.max(0.12, L - 0.14);
  const lipRgb = oklchToRgb(lipL, C * 0.96, H);

  // Subtle background tint (badges, active pills, calendar today, selected rows)
  const softL = isDark ? Math.max(L, 0.62) : Math.min(L, 0.56);
  const softRgb = oklchToRgb(softL, C, H);

  // Accent border (active tabs, focused inputs, selected cards)
  const borderL = isDark ? Math.max(L, 0.58) : Math.min(L, 0.52);
  const borderRgb = oklchToRgb(borderL, C, H);

  const { ink, contrast } = pickWcagAccentInk(baseRgb);

  return {
    accent: norm,
    hover: rgbToHex(hoverRgb[0], hoverRgb[1], hoverRgb[2]),
    lip: rgbToHex(lipRgb[0], lipRgb[1], lipRgb[2]),
    soft: rgbaStr(softRgb, isDark ? 0.20 : 0.15),
    border: rgbaStr(borderRgb, isDark ? 0.54 : 0.44),
    ink,
    focusRing: rgbaStr(baseRgb, isDark ? 0.42 : 0.36),
    modalAccent: norm,
    contrast: Number(contrast.toFixed(2)),
    oklch: { L: Number(L.toFixed(3)), C: Number(C.toFixed(3)), H: Number(H.toFixed(1)) },
  };
}

/**
 * Applies or completely clears the custom accent override on the theme root element
 * (the element carrying [data-theme="..."]).
 *
 * CRITICAL: When customAccent is null/empty, every inline CSS property is removed
 * via removeProperty() and data-custom-accent is removed so the native theme renders
 * 100% identically to the original.
 *
 * @param {HTMLElement} targetEl
 * @param {string | null | undefined} customAccent
 * @param {{ isDark?: boolean }} [opts]
 */
export function applyCustomAccent(targetEl, customAccent, { isDark = false } = {}) {
  if (!targetEl || !targetEl.style) return null;
  const hex = normalizeCustomAccent(customAccent);

  if (!hex) {
    for (const prop of ACCENT_CSS_VARS) {
      targetEl.style.removeProperty(prop);
    }
    targetEl.removeAttribute('data-custom-accent');
    return null;
  }

  const tokens = deriveAccentTokens(hex, { isDark });
  if (!tokens) return null;

  targetEl.style.setProperty('--accent', tokens.accent);
  targetEl.style.setProperty('--accent-hover', tokens.hover);
  targetEl.style.setProperty('--accent-lip', tokens.lip);
  targetEl.style.setProperty('--accent-soft', tokens.soft);
  targetEl.style.setProperty('--accent-border', tokens.border);
  targetEl.style.setProperty('--accent-ink', tokens.ink);
  targetEl.style.setProperty('--focus-ring', tokens.focusRing);
  targetEl.style.setProperty('--modal-accent', tokens.modalAccent);
  targetEl.setAttribute('data-custom-accent', '1');

  return tokens;
}
