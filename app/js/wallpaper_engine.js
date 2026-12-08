// =========================================================================
// Wallpaper Studio & Adaptive OKLCH Palette Engine (v5.11.0)
// - IndexedDB binary storage for Images, GIFs, and Videos (zero base64 bloat)
// - Lightweight JPEG thumbnails & video poster frames for instant paint
// - Perceptual OKLCH color extraction & WCAG-safe adaptive UI token synthesis
// - Smart memory & GPU lifecycle (URL.revokeObjectURL + visibility auto-pause)
// =========================================================================

const DB_NAME = 'nt_wallpapers_v1';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';

export const ACCEPTED_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
  'video/mp4',
  'video/webm',
  'video/ogg',
];

export const MAX_RECOMMENDED_BYTES = 150 * 1024 * 1024; // 150 MB soft guardrail

// ---------- IndexedDB wrapper ----------
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB недоступен в этой среде'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Ошибка открытия IndexedDB'));
  });
  return dbPromise;
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Ошибка транзакции IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Транзакция прервана'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Ошибка запроса IndexedDB'));
  });
}

export async function listWallpapers() {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ITEMS, 'readonly');
    const items = await reqPromise(tx.objectStore(STORE_ITEMS).getAll());
    return (items || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch (_) {
    return [];
  }
}

export async function getWallpaperItem(id) {
  if (!id) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ITEMS, 'readonly');
    return (await reqPromise(tx.objectStore(STORE_ITEMS).get(id))) || null;
  } catch (_) {
    return null;
  }
}

export async function getWallpaperBlob(id) {
  if (!id) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const rec = await reqPromise(tx.objectStore(STORE_BLOBS).get(id));
    return rec ? rec.blob : null;
  } catch (_) {
    return null;
  }
}

export async function deleteWallpaper(id) {
  if (!id) return;
  const db = await openDb();
  const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_ITEMS).delete(id);
  tx.objectStore(STORE_BLOBS).delete(id);
  await txPromise(tx);
}

export async function getWallpapersTotalBytes() {
  const items = await listWallpapers();
  return items.reduce((sum, it) => sum + (Number(it.size) || 0), 0);
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
}

// ---------- OKLab / OKLCH Color Science (Bjorn Ottosson exact matrices) ----------
function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function linearToSrgb(v) {
  const clamped = Math.max(0, Math.min(1, v));
  const s = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, s * 255)));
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
  const bv = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;

  const C = Math.sqrt(a * a + bv * bv);
  let H = (Math.atan2(bv, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H };
}

export function oklchToRgb(L, C, H) {
  const rad = (H * Math.PI) / 180;
  const a = C * Math.cos(rad);
  const b = C * Math.sin(rad);

  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return [linearToSrgb(lr), linearToSrgb(lg), linearToSrgb(lb)];
}

export function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}`;
}

export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return [110, 92, 180];
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function relativeLuminance(r, g, b) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(rgb1, rgb2) {
  const l1 = relativeLuminance(rgb1[0], rgb1[1], rgb1[2]);
  const l2 = relativeLuminance(rgb2[0], rgb2[1], rgb2[2]);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------- Perceptual Palette Extraction from Canvas/Image/Video ----------
export function extractPaletteFromCanvas(canvas) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;

  // 18 hue bins (20 deg each) + neutral bucket
  const hueBins = Array.from({ length: 18 }, () => ({
    weight: 0,
    r: 0,
    g: 0,
    b: 0,
    L: 0,
    C: 0,
    count: 0,
  }));

  let totalL = 0;
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  let validPixels = 0;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 180) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const { L, C, H } = rgbToOklch(r, g, b);

    totalL += L;
    totalR += r;
    totalG += g;
    totalB += b;
    validPixels++;

    // Ignore near-black and blown-out white pixels for chromatic binning
    if (L < 0.14 || L > 0.94) continue;
    if (C < 0.025) continue;

    const binIdx = Math.min(17, Math.floor(H / 20));
    const bin = hueBins[binIdx];
    // Weight by perceptual chroma and mid-range lightness so accents feel natural
    const midLBonus = 1 - Math.abs(L - 0.58) * 1.1;
    const w = (0.35 + C * 4.5) * Math.max(0.25, midLBonus);
    bin.weight += w;
    bin.r += r * w;
    bin.g += g * w;
    bin.b += b * w;
    bin.L += L * w;
    bin.C += C * w;
    bin.count++;
  }

  const avgL = validPixels ? totalL / validPixels : 0.35;
  const avgRgb = validPixels
    ? [Math.round(totalR / validPixels), Math.round(totalG / validPixels), Math.round(totalB / validPixels)]
    : [38, 42, 52];
  const avgOklch = rgbToOklch(avgRgb[0], avgRgb[1], avgRgb[2]);

  // Sort chromatic bins by weight
  const ranked = hueBins
    .filter((b) => b.count > 0 && b.weight > 0)
    .map((b) => {
      const r = Math.round(b.r / b.weight);
      const g = Math.round(b.g / b.weight);
      const bv = Math.round(b.b / b.weight);
      const ok = rgbToOklch(r, g, bv);
      return {
        hex: rgbToHex(r, g, bv),
        rgb: [r, g, bv],
        L: ok.L,
        C: ok.C,
        H: ok.H,
        weight: b.weight,
        count: b.count,
      };
    })
    .sort((a, b) => b.weight - a.weight);

  // Pick up to 5 well-separated swatches (at least 26 deg hue distance)
  const swatches = [];
  for (const cand of ranked) {
    const tooClose = swatches.some((s) => {
      const diff = Math.abs(s.H - cand.H);
      return Math.min(diff, 360 - diff) < 26;
    });
    if (!tooClose) {
      swatches.push(cand);
      if (swatches.length >= 5) break;
    }
  }

  // Fallback for monochrome / grayscale wallpapers
  if (!swatches.length) {
    const baseHue = avgOklch.C > 0.01 ? avgOklch.H : 240;
    const [r, g, b] = oklchToRgb(0.58, 0.08, baseHue);
    swatches.push({
      hex: rgbToHex(r, g, b),
      rgb: [r, g, b],
      L: 0.58,
      C: 0.08,
      H: baseHue,
      weight: 1,
      count: 1,
    });
  }

  // Dominant tint hue = highest pixel-count chromatic bin or overall average
  const byCount = [...ranked].sort((a, b) => b.count - a.count);
  const dominant = byCount[0] || {
    hex: rgbToHex(avgRgb[0], avgRgb[1], avgRgb[2]),
    rgb: avgRgb,
    L: avgOklch.L,
    C: avgOklch.C,
    H: avgOklch.H,
  };

  // Recommended dim based on wallpaper brightness (bright wallpapers need a gentle scrim)
  const recommendedDim = avgL > 0.72 ? 32 : avgL > 0.56 ? 22 : avgL > 0.38 ? 14 : 8;

  return {
    dominantHex: dominant.hex,
    dominantHue: Math.round(dominant.H),
    accentHex: swatches[0].hex,
    accentHue: Math.round(swatches[0].H),
    swatches: swatches.map((s) => s.hex),
    avgL: Number(avgL.toFixed(3)),
    isDarkMedia: avgL < 0.48,
    recommendedDim,
  };
}

// ---------- Media Ingestion: Thumbnail, Video Poster, and Palette ----------
function detectMediaKind(file) {
  const mime = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  if (mime.startsWith('video/') || /\.(mp4|webm|ogg|mov)$/i.test(name)) return 'video';
  if (mime === 'image/gif' || /\.gif$/i.test(name)) return 'gif';
  return 'image';
}

function drawCoverThumb(source, srcW, srcH, targetW = 320, targetH = 180, quality = 0.78) {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  const scale = Math.max(targetW / srcW, targetH / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  const dx = (targetW - dw) / 2;
  const dy = (targetH - dh) / 2;
  ctx.drawImage(source, dx, dy, dw, dh);
  return canvas.toDataURL('image/jpeg', quality);
}

function sampleSourcePalette(source) {
  const sample = document.createElement('canvas');
  sample.width = 64;
  sample.height = 64;
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, 64, 64);
  return extractPaletteFromCanvas(sample);
}

function analyzeImageBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || 1280;
        const h = img.naturalHeight || 720;
        const thumbDataUrl = drawCoverThumb(img, w, h, 320, 180, 0.78);
        const palette = sampleSourcePalette(img);
        URL.revokeObjectURL(url);
        resolve({ width: w, height: h, duration: 0, thumbDataUrl, posterDataUrl: '', palette });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Не удалось декодировать изображение'));
    };
    img.src = url;
  });
}

function analyzeVideoBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    let settled = false;
    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      if (err) reject(err);
      else resolve(data);
    };

    const timer = setTimeout(() => {
      finish(new Error('Таймаут обработки видео — возможно, неподдерживаемый кодек'));
    }, 12000);

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      // Seek slightly past frame 0 to skip black fade-in frames
      const seekTo = dur > 1.2 ? Math.min(dur * 0.15, 2.0) : 0.05;
      try {
        video.currentTime = seekTo;
      } catch (_) {
        video.currentTime = 0;
      }
    };

    video.onseeked = () => {
      try {
        const w = video.videoWidth || 1280;
        const h = video.videoHeight || 720;
        const dur = Number.isFinite(video.duration) ? Math.round(video.duration) : 0;
        const thumbDataUrl = drawCoverThumb(video, w, h, 320, 180, 0.76);
        const posterDataUrl = drawCoverThumb(video, w, h, 960, 540, 0.72);
        const palette = sampleSourcePalette(video);
        finish(null, { width: w, height: h, duration: dur, thumbDataUrl, posterDataUrl, palette });
      } catch (err) {
        finish(err);
      }
    };

    video.onerror = () => {
      finish(new Error('Браузер не смог воспроизвести этот видеофайл (нужен MP4 H.264 или WebM)'));
    };

    video.src = url;
  });
}

export async function addWallpaperFile(file) {
  if (!file) throw new Error('Файл не выбран');
  const kind = detectMediaKind(file);
  const mime = file.type || (kind === 'video' ? 'video/mp4' : kind === 'gif' ? 'image/gif' : 'image/jpeg');

  const meta = kind === 'video'
    ? await analyzeVideoBlob(file)
    : await analyzeImageBlob(file);

  const id = `wp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const cleanName = String(file.name || 'Обои').replace(/\.[^.]+$/, '').slice(0, 48);

  const item = {
    id,
    name: cleanName || 'Обои',
    kind,
    mime,
    size: file.size || 0,
    width: meta.width,
    height: meta.height,
    duration: meta.duration,
    thumbDataUrl: meta.thumbDataUrl,
    posterDataUrl: meta.posterDataUrl || '',
    palette: meta.palette,
    createdAt: Date.now(),
  };

  const db = await openDb();
  const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_ITEMS).put(item);
  tx.objectStore(STORE_BLOBS).put({ id, blob: file });
  await txPromise(tx);

  return item;
}

export function extractPaletteFromUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        resolve(sampleSourcePalette(img));
      } catch (_) {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

// ---------- Adaptive Theme Token Synthesis (WCAG-Verified) ----------
const ADAPTIVE_VARS = [
  '--accent',
  '--accent-hover',
  '--accent-lip',
  '--accent-soft',
  '--accent-ink',
  '--focus-ring',
  '--board',
  '--surface',
  '--surface-elev',
  '--surface-hover',
  '--well',
  '--well-focus',
  '--border',
  '--border-subtle',
  '--border-strong',
  '--glass-tint',
  '--glass-tint-strong',
  '--glass-edge',
];

export function clearAdaptivePalette(rootEl) {
  if (!rootEl) return;
  for (const v of ADAPTIVE_VARS) rootEl.style.removeProperty(v);
  rootEl.removeAttribute('data-adaptive-bg');
}

function rgbaStr(rgb, a) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;
}

/**
 * Applies perceptual OKLCH adaptive tokens over Clay Studio, GTA VI, or Liquid Glass
 * while preserving each theme's material physics and WCAG AA contrast floors.
 */
export function applyAdaptivePalette(rootEl, palette, opts = {}) {
  if (!rootEl) return;
  const {
    enabled = true,
    intensity = 'balanced', // 'subtle' | 'balanced' | 'vivid'
    tintSurfaces = true,
    swatchOverride = '',
    themeId = 'clay',
    isDarkTheme = false,
  } = opts;

  if (!enabled || !palette) {
    clearAdaptivePalette(rootEl);
    return;
  }

  rootEl.setAttribute('data-adaptive-bg', '1');

  // 1. Accent color synthesis (respects user swatch click or auto extracted accent)
  const srcAccentHex = /^#[0-9a-f]{6}$/i.test(swatchOverride)
    ? swatchOverride
    : (palette.accentHex || palette.dominantHex || '#6E5CB4');
  const [ar, ag, ab] = hexToRgb(srcAccentHex);
  const accOk = rgbToOklch(ar, ag, ab);

  const chromaMul = intensity === 'vivid' ? 1.15 : intensity === 'subtle' ? 0.78 : 1.0;
  const targetAccentC = Math.max(0.08, Math.min(0.20, Math.max(accOk.C, 0.11) * chromaMul));

  // Clamp lightness for guaranteed contrast against theme polarity
  const targetAccentL = isDarkTheme
    ? Math.max(0.68, Math.min(0.79, accOk.L < 0.62 ? 0.73 : accOk.L))
    : Math.max(0.44, Math.min(0.55, accOk.L > 0.58 ? 0.49 : accOk.L));

  const accentRgb = oklchToRgb(targetAccentL, targetAccentC, accOk.H);
  const hoverRgb = oklchToRgb(
    isDarkTheme ? Math.min(0.85, targetAccentL + 0.05) : Math.max(0.36, targetAccentL - 0.05),
    targetAccentC,
    accOk.H
  );
  const lipRgb = oklchToRgb(
    isDarkTheme ? Math.max(0.42, targetAccentL - 0.18) : Math.max(0.30, targetAccentL - 0.12),
    targetAccentC * 0.9,
    accOk.H
  );

  // Pick high-contrast ink on accent buttons (white vs deep obsidian)
  const whiteContrast = contrastRatio(accentRgb, [255, 255, 255]);
  const darkInk = [18, 20, 26];
  const darkContrast = contrastRatio(accentRgb, darkInk);
  const accentInk = whiteContrast >= darkContrast ? '#FFFFFF' : '#12141A';

  rootEl.style.setProperty('--accent', rgbToHex(accentRgb[0], accentRgb[1], accentRgb[2]));
  rootEl.style.setProperty('--accent-hover', rgbToHex(hoverRgb[0], hoverRgb[1], hoverRgb[2]));
  rootEl.style.setProperty('--accent-lip', rgbToHex(lipRgb[0], lipRgb[1], lipRgb[2]));
  rootEl.style.setProperty('--accent-soft', rgbaStr(accentRgb, isDarkTheme ? 0.22 : 0.16));
  rootEl.style.setProperty('--accent-ink', accentInk);
  rootEl.style.setProperty('--focus-ring', rgbaStr(accentRgb, isDarkTheme ? 0.42 : 0.35));

  // 2. Tinted Neutral Surface Ladder (90% neutral discipline — never muddy or unreadable)
  if (!tintSurfaces) {
    for (const v of [
      '--board', '--surface', '--surface-elev', '--surface-hover',
      '--well', '--well-focus', '--border', '--border-subtle', '--border-strong',
      '--glass-tint', '--glass-tint-strong', '--glass-edge',
    ]) {
      rootEl.style.removeProperty(v);
    }
    return;
  }

  const domHex = palette.dominantHex || srcAccentHex;
  const [dr, dg, db] = hexToRgb(domHex);
  const domOk = rgbToOklch(dr, dg, db);
  const surfHue = domOk.C > 0.015 ? domOk.H : accOk.H;

  // Strictly bounded OKLCH chroma keeps neutrals clean and legible
  const surfC = intensity === 'vivid' ? 0.034 : intensity === 'subtle' ? 0.011 : 0.021;

  if (themeId === 'liquid') {
    // Liquid Glass: translucent frosted glass tinted subtly toward wallpaper hue
    const tint = oklchToRgb(0.24, surfC * 1.15, surfHue);
    const tintStrong = oklchToRgb(0.21, surfC * 1.1, surfHue);
    const surf = oklchToRgb(0.25, surfC * 1.05, surfHue);
    const surfElev = oklchToRgb(0.30, surfC * 1.05, surfHue);
    const surfHov = oklchToRgb(0.34, surfC * 1.1, surfHue);
    const well = oklchToRgb(0.18, surfC * 0.9, surfHue);
    const edge = oklchToRgb(0.92, surfC * 0.7, surfHue);

    rootEl.style.setProperty('--glass-tint', rgbaStr(tint, 0.46));
    rootEl.style.setProperty('--glass-tint-strong', rgbaStr(tintStrong, 0.62));
    rootEl.style.setProperty('--glass-edge', rgbaStr(edge, 0.18));
    rootEl.style.setProperty('--board', rgbaStr(tintStrong, 0.56));
    rootEl.style.setProperty('--surface', rgbaStr(surf, 0.50));
    rootEl.style.setProperty('--surface-elev', rgbaStr(surfElev, 0.66));
    rootEl.style.setProperty('--surface-hover', rgbaStr(surfHov, 0.70));
    rootEl.style.setProperty('--well', rgbaStr(well, 0.58));
    rootEl.style.setProperty('--well-focus', rgbaStr(surf, 0.68));
    rootEl.style.setProperty('--border', rgbaStr(edge, 0.16));
    rootEl.style.setProperty('--border-subtle', rgbaStr(edge, 0.09));
    rootEl.style.setProperty('--border-strong', rgbaStr(edge, 0.28));
  } else if (themeId === 'gta6') {
    // GTA VI Vice HUD: dark frosted HUD slabs with subtle atmospheric tint
    const board = oklchToRgb(0.17, surfC * 1.1, surfHue);
    const surf = oklchToRgb(0.20, surfC * 1.15, surfHue);
    const elev = oklchToRgb(0.25, surfC * 1.1, surfHue);
    const hov = oklchToRgb(0.28, surfC * 1.15, surfHue);
    const well = oklchToRgb(0.14, surfC * 0.9, surfHue);
    const edge = oklchToRgb(0.90, surfC * 0.8, surfHue);

    rootEl.style.setProperty('--board', rgbaStr(board, 0.72));
    rootEl.style.setProperty('--surface', rgbaStr(surf, 0.68));
    rootEl.style.setProperty('--surface-elev', rgbaStr(elev, 0.80));
    rootEl.style.setProperty('--surface-hover', rgbaStr(hov, 0.84));
    rootEl.style.setProperty('--well', rgbaStr(well, 0.72));
    rootEl.style.setProperty('--well-focus', rgbaStr(surf, 0.84));
    rootEl.style.setProperty('--border', rgbaStr(edge, 0.16));
    rootEl.style.setProperty('--border-subtle', rgbaStr(edge, 0.09));
    rootEl.style.setProperty('--border-strong', rgbaStr(edge, 0.30));
  } else if (isDarkTheme) {
    // Clay Studio Espresso (Dark matte ceramic with translucent glass lift over wallpaper)
    const board = oklchToRgb(0.21, surfC, surfHue);
    const surf = oklchToRgb(0.25, surfC, surfHue);
    const elev = oklchToRgb(0.29, surfC, surfHue);
    const hov = oklchToRgb(0.32, surfC * 1.05, surfHue);
    const well = oklchToRgb(0.18, surfC * 0.9, surfHue);
    const edge = oklchToRgb(0.92, surfC * 0.65, surfHue);

    rootEl.style.setProperty('--board', rgbaStr(board, 0.76));
    rootEl.style.setProperty('--surface', rgbaStr(surf, 0.78));
    rootEl.style.setProperty('--surface-elev', rgbaStr(elev, 0.86));
    rootEl.style.setProperty('--surface-hover', rgbaStr(hov, 0.88));
    rootEl.style.setProperty('--well', rgbaStr(well, 0.78));
    rootEl.style.setProperty('--well-focus', rgbaStr(surf, 0.88));
    rootEl.style.setProperty('--border', rgbaStr(edge, 0.15));
    rootEl.style.setProperty('--border-subtle', rgbaStr(edge, 0.09));
    rootEl.style.setProperty('--border-strong', rgbaStr(edge, 0.26));
  } else {
    // Clay Studio Light (Sand / Almond): tinted matte ceramic with crisp contrast
    const board = oklchToRgb(0.92, surfC * 0.95, surfHue);
    const surf = oklchToRgb(0.95, surfC * 0.85, surfHue);
    const elev = oklchToRgb(0.97, surfC * 0.75, surfHue);
    const hov = oklchToRgb(0.91, surfC * 1.0, surfHue);
    const well = oklchToRgb(0.88, surfC * 1.05, surfHue);
    const wellF = oklchToRgb(0.92, surfC * 0.9, surfHue);
    const edge = oklchToRgb(0.36, surfC * 1.2, surfHue);

    rootEl.style.setProperty('--board', rgbaStr(board, 0.80));
    rootEl.style.setProperty('--surface', rgbaStr(surf, 0.82));
    rootEl.style.setProperty('--surface-elev', rgbaStr(elev, 0.89));
    rootEl.style.setProperty('--surface-hover', rgbaStr(hov, 0.88));
    rootEl.style.setProperty('--well', rgbaStr(well, 0.80));
    rootEl.style.setProperty('--well-focus', rgbaStr(wellF, 0.90));
    rootEl.style.setProperty('--border', rgbaStr(edge, 0.20));
    rootEl.style.setProperty('--border-subtle', rgbaStr(edge, 0.12));
    rootEl.style.setProperty('--border-strong', rgbaStr(edge, 0.34));
  }
}

export function isInEveningWindow(startHour = 21, endHour = 7, now = new Date()) {
  const start = Math.max(0, Math.min(23, Math.floor(Number(startHour ?? 21))));
  const end = Math.max(0, Math.min(23, Math.floor(Number(endHour ?? 7))));
  const h = now.getHours();
  if (start === end) return true;
  if (start > end) return h >= start || h < end;
  return h >= start && h < end;
}

// ---------- Live Wallpaper DOM Controller ----------
export function createWallpaperController({ layerEl, imgEl, videoEl, scrimEl, isSidePanel = false }) {
  let currentObjectUrl = '';
  let currentMediaKey = '';
  let isVideoPausedByUser = false;
  let visibilityBound = false;

  const revokeCurrent = () => {
    if (currentObjectUrl) {
      try { URL.revokeObjectURL(currentObjectUrl); } catch (_) { /* ignore */ }
      currentObjectUrl = '';
    }
  };

  const syncVideoPlayback = () => {
    if (!videoEl || videoEl.hidden || !videoEl.src) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (document.hidden || isVideoPausedByUser || reduced) {
      videoEl.pause();
    } else {
      videoEl.play().catch(() => { /* autoplay guard */ });
    }
  };

  if (!visibilityBound && typeof document !== 'undefined') {
    visibilityBound = true;
    document.addEventListener('visibilitychange', syncVideoPlayback);
  }

  const clear = () => {
    currentMediaKey = '';
    revokeCurrent();
    if (layerEl) layerEl.hidden = true;
    if (imgEl) {
      imgEl.hidden = true;
      imgEl.removeAttribute('src');
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.hidden = true;
      videoEl.removeAttribute('src');
      videoEl.removeAttribute('poster');
      videoEl.load();
    }
  };

  const applyVisualFilters = (bgCfg = {}) => {
    if (!layerEl) return;
    const baseDim = Math.max(0, Math.min(75, Number(bgCfg.dim ?? 18)));
    const eveningActive = Boolean(bgCfg.eveningDimEnabled) && isInEveningWindow(bgCfg.eveningDimStart, bgCfg.eveningDimEnd);
    const extraDim = eveningActive ? Math.max(5, Math.min(55, Number(bgCfg.eveningDimExtra ?? 28))) : 0;
    const dim = Math.min(82, baseDim + extraDim);
    const blur = Math.max(0, Math.min(24, Number(bgCfg.blur ?? 0)));
    const fit = bgCfg.fit === 'contain' ? 'contain' : 'cover';
    const scale = blur > 0 ? (1 + blur * 0.0045).toFixed(3) : '1';
    const playbackRate = Number(bgCfg.playbackRate) || 1;
    isVideoPausedByUser = bgCfg.videoPaused === true;

    layerEl.dataset.eveningDim = eveningActive ? '1' : '0';
    layerEl.style.setProperty('--wp-blur', `${blur}px`);
    layerEl.style.setProperty('--wp-scale', scale);
    layerEl.style.setProperty('--wp-fit', fit);
    if (scrimEl) {
      scrimEl.style.setProperty('--wp-dim', (dim / 100).toFixed(2));
    }
    if (videoEl && !videoEl.hidden) {
      videoEl.playbackRate = Math.max(0.5, Math.min(1.5, playbackRate));
      syncVideoPlayback();
    }
  };

  const mountFromIdb = async (mediaId, bgCfg = {}) => {
    const key = `idb:${mediaId}`;
    applyVisualFilters(bgCfg);
    if (currentMediaKey === key && (currentObjectUrl || (imgEl && imgEl.src))) {
      if (layerEl) layerEl.hidden = false;
      return getWallpaperItem(mediaId);
    }

    const item = await getWallpaperItem(mediaId);
    if (!item) {
      clear();
      return null;
    }

    // Side panel battery optimization: render static poster/thumb for videos
    if (isSidePanel && item.kind === 'video') {
      revokeCurrent();
      currentMediaKey = key;
      if (videoEl) { videoEl.pause(); videoEl.hidden = true; }
      if (imgEl) {
        imgEl.src = item.posterDataUrl || item.thumbDataUrl || '';
        imgEl.hidden = false;
      }
      if (layerEl) layerEl.hidden = false;
      return item;
    }

    const blob = await getWallpaperBlob(mediaId);
    if (!blob) {
      clear();
      return null;
    }

    revokeCurrent();
    const objectUrl = URL.createObjectURL(blob);
    currentObjectUrl = objectUrl;
    currentMediaKey = key;

    if (item.kind === 'video' && videoEl) {
      if (imgEl) {
        if (item.posterDataUrl) {
          imgEl.src = item.posterDataUrl;
          imgEl.hidden = false;
        } else {
          imgEl.hidden = true;
        }
      }
      videoEl.poster = item.posterDataUrl || '';
      videoEl.src = objectUrl;
      videoEl.muted = true;
      videoEl.loop = true;
      videoEl.playsInline = true;
      videoEl.playbackRate = Math.max(0.5, Math.min(1.5, Number(bgCfg.playbackRate) || 1));
      videoEl.hidden = false;
      videoEl.onloadeddata = () => {
        if (imgEl) imgEl.hidden = true;
      };
      if (layerEl) layerEl.hidden = false;
      syncVideoPlayback();
    } else if (imgEl) {
      if (videoEl) {
        videoEl.pause();
        videoEl.hidden = true;
        videoEl.removeAttribute('src');
      }
      imgEl.src = objectUrl;
      imgEl.hidden = false;
      if (layerEl) layerEl.hidden = false;
    }

    return item;
  };

  const mountFromUrl = (url, bgCfg = {}) => {
    const clean = String(url || '').trim().replace(/["'\\]/g, '');
    if (!clean) {
      clear();
      return;
    }
    applyVisualFilters(bgCfg);
    const key = `url:${clean}`;
    if (currentMediaKey === key) {
      if (layerEl) layerEl.hidden = false;
      return;
    }
    revokeCurrent();
    currentMediaKey = key;

    const isVideoUrl = /\.(mp4|webm|ogg)(\?.*)?$/i.test(clean);
    if (isVideoUrl && videoEl && !isSidePanel) {
      if (imgEl) imgEl.hidden = true;
      videoEl.src = clean;
      videoEl.muted = true;
      videoEl.loop = true;
      videoEl.playsInline = true;
      videoEl.hidden = false;
      if (layerEl) layerEl.hidden = false;
      syncVideoPlayback();
    } else if (imgEl) {
      if (videoEl) {
        videoEl.pause();
        videoEl.hidden = true;
        videoEl.removeAttribute('src');
      }
      imgEl.src = clean;
      imgEl.hidden = false;
      if (layerEl) layerEl.hidden = false;
    }
  };

  return {
    mountFromIdb,
    mountFromUrl,
    applyVisualFilters,
    clear,
    syncVideoPlayback,
  };
}
