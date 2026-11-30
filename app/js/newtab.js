import { loadState, saveState } from './storage.js';
import { createCommandPalette } from './command_palette.js';
import { createZenMode } from './zen_mode.js';
import { createSmartContextMenu, openShortcutsModal } from './context_menu.js';
import { computeAutoTidyLayout } from './auto_tidy.js';
import {
  SPAN, DENSITIES, DEFAULT_DENSITY, THEMES, CLAY_PALETTES, resolveThemeConfig,
  EXPANDABLE_TYPES, WIDGETS, WIDGET_CATEGORIES,
  createItem, createPage, createStarterItems, createTemplateItems, STARTER_TEMPLATES, normalizeState, quoteOfDay, sizeOf, fixItemSpan, defOf, uid,
} from './model.js';
import { SHORTCUT_CATEGORIES, SHORTCUT_PRESETS, AI_ENGINES } from './presets.js';
import { widgetIcon, EXPAND_ICON, serviceIconSvg, resolveBrandId } from './icons.js';
import { renderPomodoro, attachPomodoro, renderSnippets, attachSnippets } from './widgets_gridpeek.js';
import {
  createGlassSelect, createGlassSwitch, createGlassSlider, createGlassColor, closeUiPopovers,
} from './ui_kit.js';
import {
  renderWeather, attachWeather, openCityPickerModal,
  renderColorPicker, attachColorPicker,
  renderCalendar, attachCalendar,
  renderHabits, attachHabits,
  renderBreathing, attachBreathing,
  renderMarket, attachMarket,
  renderPingPong, attachPingPong,
  renderAmbient, attachAmbient,
  renderSessions, attachSessions,
  renderConverter, attachConverter,
  renderPhoto, attachPhoto,
} from './widgets_extra.js';
import { initNetBadge } from './net_widget.js';
import { renderRss, attachRss } from './rss_widget.js';
import { getWidgetPreviewMarkup } from './widgetPreviews.js';
import {
  ACCEPTED_MEDIA_TYPES,
  MAX_RECOMMENDED_BYTES,
  listWallpapers,
  addWallpaperFile,
  deleteWallpaper,
  getWallpapersTotalBytes,
  formatBytes,
  extractPaletteFromUrl,
  applyAdaptivePalette,
  clearAdaptivePalette,
  createWallpaperController,
} from './wallpaper_engine.js';
import {
  getCurrentVersion,
  parseRepoSlug,
  formatReleaseSize,
  formatRelativeCheckTime,
  formatReleaseDate,
  renderReleaseNotesHtml,
  loadUpdaterData,
  saveUpdaterData,
  checkForUpdates,
  openExtensionsPage,
  triggerArchiveDownload,
  pingNativeUpdater,
  runNativeUpdate,
  reloadExtension,
} from './updater.js';
import { isOnboardingDone, openWelcomeGuide } from './onboarding.js';

const app = document.documentElement;
const body = document.body;
const pageTabs = document.getElementById('pageTabs');
const board = document.getElementById('board');
const boardWrap = document.getElementById('boardWrap');
const gridOverlay = document.getElementById('gridOverlay');
const addWidgetBtn = document.getElementById('addWidgetBtn');
const editBtn = document.getElementById('editBtn');
const editTools = document.getElementById('editTools');
const undoBtn = document.getElementById('undoBtn');
const redoBtn = document.getElementById('redoBtn');
const settingsBtn = document.getElementById('settingsBtn');
const addPageBtn = document.getElementById('addPage');
const gtaTimeDock = document.getElementById('gtaTimeDock');
const netBadgeHost = document.getElementById('netBadgeHost');
const openFullTabBtn = document.getElementById('openFullTabBtn');
const toastHost = document.getElementById('toastHost');
let netBadgeCtrl = null;
const isSidePanel = body.classList.contains('is-sidepanel');
const wallpaperCtrl = createWallpaperController({
  layerEl: document.getElementById('customBgLayer'),
  imgEl: document.getElementById('customBgImg'),
  videoEl: document.getElementById('customBgVideo'),
  scrimEl: document.getElementById('customBgScrim'),
  isSidePanel,
});
let gtaAutoTimer = null;

let state = null;
let activePage = null;
let editing = false;
let gridCols = 12;
let maxRows = 12;
let settingsEl = null;
let expandEl = null;
let expandedItemId = null;
let dialogEl = null;
let menuEl = null;
let latestUpdateInfo = null;

function syncUpdateBadge(info) {
  latestUpdateInfo = info || null;
  const hasUpd = Boolean(info && info.hasUpdate && info.latestVersion);
  if (settingsBtn) {
    settingsBtn.classList.toggle('has-update', hasUpd);
    settingsBtn.title = hasUpd ? `Настройки · Доступно обновление v${info.latestVersion}` : 'Настройки';
  }
  const navDot = settingsEl?.querySelector('.set-nav-dot');
  if (navDot) navDot.hidden = !hasUpd;
}

function launchWelcomeGuide() {
  if (isSidePanel) return;
  openWelcomeGuide({
    getCurrentAppearance: () => {
      const cfg = resolveThemeConfig(state?.settings || {});
      return {
        themeId: cfg.themeId,
        styleId: cfg.styleId,
        accent: state?.settings?.accent || '',
      };
    },
    onPickTheme: (themeId, styleId) => {
      if (!state?.settings) return;
      state.settings.theme = themeId;
      if (!state.settings.themeStyles || typeof state.settings.themeStyles !== 'object') {
        state.settings.themeStyles = {};
      }
      state.settings.themeStyles[themeId] = styleId;
      state.settings.accent = '';
      if (themeId === 'clay') state.settings.palette = styleId;
      applyTheme();
      render();
      saveOnly();
    },
    onPickAccent: (color) => {
      if (!state?.settings) return;
      state.settings.accent = color || '';
      applyTheme();
      saveOnly();
    },
    toast,
  });
}

const undoStack = [];
const redoStack = [];

const D = () => DENSITIES[DEFAULT_DENSITY] || { cell: 36, gap: 8 };
const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const esc = escapeHtml;
const safeUrl = (raw) => {
  const url = String(raw == null ? '' : raw).trim();
  if (!url) return '';
  if (/^(https?:|mailto:|chrome:|edge:|about:)/i.test(url)) return url;
  if (/^[\w.-]+(:\d+)?(\/|$)/.test(url) && !/^[a-z]+:/i.test(url)) return `https://${url}`;
  return '';
};
const safeColor = (v, fallback) => (/^#[0-9a-f]{3,8}$/i.test(String(v || '')) ? v : fallback);
const cellKey = (c, r) => c * 1000 + r;
const isTyping = (el) => !!(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]'));

// Minimal SVG icons for context menus and dialogs
const CTX_ICONS = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  rename: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
  catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  page: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6M9 15h6"/></svg>',
};

const SYMBOL_PRESETS = ['◈', '⌘', '✦', '◎', '⚡', '⌂', '❖', '△', '◉', '✧'];

function toast(msg) {
  if (!toastHost) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastHost.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 220);
  }, 2000);
}

function snapshot() { return JSON.parse(JSON.stringify(state)); }
function pushUndo() {
  if (!state) return;
  undoStack.push(snapshot());
  if (undoStack.length > 60) undoStack.shift();
  redoStack.length = 0;
  syncUndoUi();
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot());
  state = undoStack.pop();
  syncUndoUi();
  commit();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot());
  state = redoStack.pop();
  syncUndoUi();
  commit();
}
function syncUndoUi() {
  if (undoBtn) undoBtn.disabled = !undoStack.length;
  if (redoBtn) redoBtn.disabled = !redoStack.length;
}

function stateForSave() {
  const copy = JSON.parse(JSON.stringify(state));
  for (const page of copy.pages || []) {
    for (const item of page.items || []) {
      delete item.spanWant;
      delete item._viewY;
      delete item._viewM;
      delete item._selDate;
    }
  }
  return copy;
}

let saveTimer = 0;
let lastSavedJson = '';
function persistStateNow() {
  if (!state) return Promise.resolve();
  const payload = stateForSave();
  lastSavedJson = JSON.stringify(payload);
  return saveState(payload);
}
function flushSave() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
  if (state) persistStateNow();
}
function saveOnly() {
  if (!state) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saveTimer = 0; if (state) persistStateNow(); }, 300);
}
function commit() { if (!state) return; render(); saveOnly(); }
function rerenderCard(item) {
  if (!item) return;
  const boardCard = board.querySelector(`.card[data-id="${item.id}"]`);
  if (boardCard) {
    const body = boardCard.querySelector('.card-body');
    if (body) {
      body.innerHTML = renderCardContent(item, false);
      attachWidgets(boardCard, item, false);
      if (EXPANDABLE_TYPES.has(item.type)) injectExpandBtn(boardCard, item);
    }
  }
  if (expandEl && expandedItemId === item.id) {
    const expCard = expandEl.querySelector('.expanded-card');
    const expBody = expCard?.querySelector('.card-body');
    if (expCard && expBody) {
      const savedToolbar = expBody.querySelector('.exp-tool-bar');
      expBody.innerHTML = renderCardContent(item, true);
      attachWidgets(expCard, item, true);
      if (savedToolbar) {
        expBody.prepend(savedToolbar);
        if (typeof expCard._reapplyExpFilter === 'function') expCard._reapplyExpFilter();
      }
    }
  }
}
function refreshProgressWidgets() {
  if (!state) return;
  const page = state.pages.find((p) => p.id === state.activePageId);
  if (!page) return;
  for (const it of page.items) {
    if (it.type === 'progress') rerenderCard(it);
  }
}
const widgetCtx = { pushUndo, commit, saveOnly, rerenderCard, refreshProgressWidgets, toast };

// Per-theme default style map, derived from THEMES (clay/gta6/liquid/…) — no hardcoded theme list.
const defaultThemeStyles = () => Object.fromEntries(Object.values(THEMES).map((t) => [t.id, t.defaultStyle]));
const THEME_TITLES = {
  clay: 'Home Desk · Clay Studio',
  gta6: 'Home Desk · GTA VI HUD',
  liquid: 'Home Desk · Liquid Glass',
  nothing: 'Home Desk · Studio Matte',
};
const THEME_BG_LABELS = {
  clay: 'Стандартный (Clay)',
  gta6: 'Стандартный (GTA VI)',
  liquid: 'Стандартный (Liquid Glass)',
  nothing: 'Стандартный (Studio Matte)',
};

// ---------- Clay Studio theme & background ----------
function darkenHex(hex, amount = 0.22) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '';
  const r = Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function applyAccent(hex) {
  if (hex && /^#[0-9a-f]{6}$/i.test(hex)) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    app.style.setProperty('--accent', hex);
    app.style.setProperty('--accent-hover', darkenHex(hex, 0.10));
    app.style.setProperty('--accent-lip', darkenHex(hex, 0.26));
    app.style.setProperty('--accent-soft', `rgba(${r},${g},${b},0.17)`);
    app.style.setProperty('--focus-ring', `rgba(${r},${g},${b},0.34)`);
  } else {
    app.style.removeProperty('--accent');
    app.style.removeProperty('--accent-hover');
    app.style.removeProperty('--accent-lip');
    app.style.removeProperty('--accent-soft');
    app.style.removeProperty('--focus-ring');
  }
}

const GTA_TONE_ICONS = {
  auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  day: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
  dusk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v3M5.6 8.6l2.1 2.1M18.4 8.6l-2.1 2.1M4 16h16M7 16a5 5 0 0 1 10 0M6 20h12"/></svg>',
  night: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.2 8.2 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5Z"/></svg>',
  light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2"/></svg>',
  dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.2 8.2 0 1 1 9.5 4a6.6 6.6 0 0 0 10.5 10.5Z"/></svg>',
};

function renderGtaTimeDock() {
  if (!gtaTimeDock || !state) return;
  if (isSidePanel) { gtaTimeDock.hidden = true; return; }
  const s = state.settings || {};
  const cfg = resolveThemeConfig(s);
  const show = cfg.themeId === 'gta6' && s.gtaDock !== false;
  gtaTimeDock.hidden = !show;
  if (!show) return;

  const modes = [
    { id: 'auto', title: `Авто (${cfg.effectiveStyle.label})` },
    { id: 'day', title: 'День · Ocean Beach' },
    { id: 'dusk', title: 'Вечер · Vice Sunset' },
    { id: 'night', title: 'Ночь · Leonida Bay' },
  ];
  gtaTimeDock.innerHTML = modes.map((m, idx) => `
    ${idx === 1 ? '<div class="gta-dock-sep" aria-hidden="true"></div>' : ''}
    <button type="button" class="gta-dock-btn${cfg.styleId === m.id ? ' active' : ''}" data-gta-mode="${m.id}" title="${esc(m.title)}" aria-label="${esc(m.title)}" aria-pressed="${cfg.styleId === m.id ? 'true' : 'false'}">
      ${GTA_TONE_ICONS[m.id]}
    </button>`).join('');

  gtaTimeDock.querySelectorAll('.gta-dock-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!s.themeStyles || typeof s.themeStyles !== 'object') s.themeStyles = defaultThemeStyles();
      if (s.themeStyles.gta6 === btn.dataset.gtaMode) return;
      withInstantThemeSwitch(() => {
        s.themeStyles.gta6 = btn.dataset.gtaMode;
        applyTheme();
        if (settingsEl && typeof settingsEl._syncThemeUI === 'function') {
          settingsEl._syncThemeUI();
        }
      });
      saveOnly();
    });
  });
}

let themeSwitchRaf = 0;
function withInstantThemeSwitch(fn) {
  app.classList.add('theme-switching');
  try {
    fn();
  } finally {
    if (themeSwitchRaf) cancelAnimationFrame(themeSwitchRaf);
    themeSwitchRaf = requestAnimationFrame(() => {
      themeSwitchRaf = requestAnimationFrame(() => {
        themeSwitchRaf = 0;
        app.classList.remove('theme-switching');
      });
    });
  }
}

function applyTheme() {
  const s = state.settings || {};
  const cfg = resolveThemeConfig(s);
  s.palette = cfg.palette;
  app.setAttribute('data-theme', cfg.themeId);
  app.setAttribute('data-palette', cfg.palette);
  app.setAttribute('data-relief', s.relief === 'flat' ? 'flat' : 'tactile');
  app.setAttribute('data-press', s.press === false ? '0' : '1');
  body.setAttribute('data-grain', cfg.themeId === 'clay' && s.grain !== false ? '1' : '0');
  body.removeAttribute('data-board-width');
  document.title = THEME_TITLES[cfg.themeId] || THEME_TITLES.clay;

  const d = D();
  app.style.setProperty('--cell', `${d.cell}px`);
  app.style.setProperty('--gap', `${d.gap}px`);

  if (cfg.themeId === 'gta6') {
    app.style.removeProperty('--radius-card');
    const blurPx = Number.isFinite(Number(s.gtaBlur)) ? Math.max(0, Math.min(18, Number(s.gtaBlur))) : 7;
    app.style.setProperty('--gta-blur', `${blurPx}px`);
  } else {
    app.style.setProperty('--radius-card', `${Math.max(10, Math.min(28, Number(s.radius) || 20))}px`);
    app.style.removeProperty('--gta-blur');
  }

  applyAccent(s.accent);
  syncAdaptivePaletteForBackground();
  renderGtaTimeDock();

  if (gtaAutoTimer) { clearInterval(gtaAutoTimer); gtaAutoTimer = null; }
  if (cfg.themeId === 'gta6' && cfg.styleId === 'auto') {
    gtaAutoTimer = setInterval(() => {
      const nextCfg = resolveThemeConfig(state?.settings || {});
      if (app.getAttribute('data-palette') !== nextCfg.palette) {
        applyTheme();
      }
    }, 60000);
  }
}

function isCurrentThemeDark(cfg) {
  if (!cfg) return false;
  if (cfg.themeId === 'gta6' || cfg.themeId === 'liquid' || cfg.themeId === 'nothing') return true;
  return cfg.palette === 'espresso' || cfg.effectiveStyle?.tone === 'dark';
}

function syncAdaptivePaletteForBackground() {
  const s = state?.settings || {};
  const b = s.background && typeof s.background === 'object' ? s.background : { type: 'theme' };
  const cfg = resolveThemeConfig(s);
  const hasMedia = b.type === 'media' && Boolean(b.mediaId || String(b.value || '').trim());

  if (hasMedia && b.adaptive !== false && b.cachedPalette) {
    applyAdaptivePalette(app, b.cachedPalette, {
      enabled: true,
      intensity: b.adaptiveIntensity || 'balanced',
      tintSurfaces: b.adaptiveSurfaces !== false,
      swatchOverride: b.adaptiveSwatch || '',
      themeId: cfg.themeId,
      isDarkTheme: isCurrentThemeDark(cfg),
    });
  } else {
    clearAdaptivePalette(app);
    applyAccent(s.accent);
  }
}

let bgApplySeq = 0;

function applyBackground() {
  const s = state.settings || {};
  const b = s.background && typeof s.background === 'object' ? s.background : { type: 'theme', value: '' };
  const seq = ++bgApplySeq;

  body.removeAttribute('data-bg');
  app.style.removeProperty('--bg-image');
  app.style.removeProperty('--bg-color');

  if (b.type === 'color') {
    wallpaperCtrl.clear();
    body.dataset.bg = 'color';
    app.style.setProperty('--bg-color', /^#[0-9a-f]{6}$/i.test(b.value) ? b.value : '#DFD3C5');
    syncAdaptivePaletteForBackground();
    return;
  }

  if (b.type === 'media' || b.type === 'image') {
    const hasId = Boolean(b.mediaId);
    const url = String(b.value || '').trim().replace(/["'\\]/g, '');
    if (hasId) {
      body.dataset.bg = 'media';
      // Paint adaptive palette immediately from cache while IDB blob resolves
      syncAdaptivePaletteForBackground();
      wallpaperCtrl.mountFromIdb(b.mediaId, b).then((item) => {
        if (seq !== bgApplySeq) return;
        if (!item) {
          // Media was removed from IDB; fall back gracefully
          body.removeAttribute('data-bg');
          syncAdaptivePaletteForBackground();
          return;
        }
        if (item.palette && (!b.cachedPalette || b.cachedPalette.accentHex !== item.palette.accentHex)) {
          b.cachedPalette = item.palette;
          syncAdaptivePaletteForBackground();
        }
      });
      return;
    }
    if (url) {
      body.dataset.bg = 'media';
      wallpaperCtrl.mountFromUrl(url, b);
      syncAdaptivePaletteForBackground();
      return;
    }
  }

  wallpaperCtrl.clear();
  syncAdaptivePaletteForBackground();
}

// ---------- grid geometry ----------
function measure() {
  const d = D();
  const w = board.clientWidth || 0;
  const h = boardWrap ? boardWrap.clientHeight : 0;
  gridCols = Math.max(4, Math.floor((w + d.gap) / (d.cell + d.gap)));
  maxRows = Math.max(Math.max(6, Math.floor((h + d.gap) / (d.cell + d.gap))), 28);
  app.style.setProperty('--cols', gridCols);
  const colW = gridCols ? (w - d.gap * (gridCols - 1)) / gridCols : w;
  app.style.setProperty('--pitch-x', `${colW + d.gap}px`);
  app.style.setProperty('--pitch-y', `${d.cell + d.gap}px`);
}
function pitchX() { const g = D().gap; const w = board.clientWidth || 0; return gridCols ? (w + g) / gridCols : D().cell + g; }
function pitchY() { return D().cell + D().gap; }

// ---------- layout normalisation ----------
function occupiedCells(skipItem) {
  const taken = new Set();
  if (!activePage) return taken;
  for (const it of activePage.items) {
    if (it === skipItem || !it.pos) continue;
    const [w, h] = sizeOf(it);
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) taken.add(cellKey(it.pos[0] + dx, it.pos[1] + dy));
  }
  return taken;
}
function fitsAt(c, r, item) {
  const [w, h] = sizeOf(item);
  if (w < 1 || h < 1 || w > gridCols || h > maxRows) return false;
  if (c < 0 || r < 0 || c + w > gridCols || r + h > maxRows) return false;
  const taken = occupiedCells(item);
  for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) if (taken.has(cellKey(c + dx, r + dy))) return false;
  return true;
}
function findFreeIn(taken, w, h) {
  for (let r = 0; r + h <= maxRows; r++) {
    for (let c = 0; c + w <= gridCols; c++) {
      let ok = true;
      for (let dx = 0; dx < w && ok; dx++) for (let dy = 0; dy < h; dy++) if (taken.has(cellKey(c + dx, r + dy))) { ok = false; break; }
      if (ok) return [c, r];
    }
  }
  return null;
}
function ensurePositions(page) {
  if (!page) return false;
  const taken = new Set();
  let changed = false;
  for (const item of page.items) {
    const [w, h] = sizeOf(item);
    const fits = (c, r) => {
      if (c < 0 || r < 0 || c + w > gridCols || r + h > maxRows) return false;
      for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) if (taken.has(cellKey(c + dx, r + dy))) return false;
      return true;
    };
    const p = item.pos;
    let pos = (Array.isArray(p) && p.length === 2 && fits(Number(p[0]), Number(p[1]))) ? [Number(p[0]), Number(p[1])] : (findFreeIn(taken, w, h) || [0, 0]);
    if (!Array.isArray(item.pos) || item.pos[0] !== pos[0] || item.pos[1] !== pos[1]) changed = true;
    item.pos = pos;
    for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < h; dy++) taken.add(cellKey(pos[0] + dx, pos[1] + dy));
  }
  return changed;
}
function normalizeLayout(page) {
  if (!page) return;
  for (const item of page.items) {
    const want = Array.isArray(item.spanWant) ? item.spanWant.slice() : sizeOf(item);
    const probe = { type: item.type, span: want.slice() };
    fixItemSpan(probe, gridCols, maxRows);
    if (want[0] !== probe.span[0] || want[1] !== probe.span[1]) item.spanWant = want;
    else if ('spanWant' in item) delete item.spanWant;
    item.span = probe.span;
  }
  ensurePositions(page);
}

function visibleGridRows() {
  const d = D();
  const h = boardWrap ? boardWrap.clientHeight : 0;
  return h ? Math.floor((h + d.gap) / (d.cell + d.gap)) : 0;
}

function centerItemsOnGrid(items, cols, visRows = visibleGridRows()) {
  if (!Array.isArray(items) || !items.length || !cols) return items;
  let minX = Infinity, maxX = 0, minY = Infinity, maxY = 0;
  for (const it of items) {
    if (!Array.isArray(it.pos) || it.pos.length < 2) continue;
    const [w, h] = sizeOf(it);
    const px = Number(it.pos[0]) || 0;
    const py = Number(it.pos[1]) || 0;
    minX = Math.min(minX, px);
    maxX = Math.max(maxX, px + w);
    minY = Math.min(minY, py);
    maxY = Math.max(maxY, py + h);
  }
  const totalW = maxX - minX;
  const totalH = maxY - minY;
  const shiftX = (Number.isFinite(minX) && totalW > 0 && cols > totalW)
    ? Math.floor((cols - totalW) / 2) - minX
    : 0;
  // Optical vertical breathing room on tall desktop displays (keeps r=0 on compact laptops)
  let shiftY = 0;
  if (Number.isFinite(minY) && totalH > 0 && visRows >= totalH + 4) {
    const targetY = Math.min(2, Math.floor((visRows - totalH) / 3));
    shiftY = Math.max(0, targetY - minY);
  }
  if (shiftX !== 0 || shiftY !== 0) {
    for (const it of items) {
      if (Array.isArray(it.pos) && it.pos.length >= 2) {
        it.pos = [Math.max(0, Number(it.pos[0]) + shiftX), Math.max(0, Number(it.pos[1]) + shiftY)];
      }
    }
  }
  return items;
}
function resolveDrop(want, item) {
  const [w, h] = sizeOf(item);
  const cw = Math.max(0, Math.min(Math.round(Number(want[0]) || 0), gridCols - w));
  const ch = Math.max(0, Math.min(Math.round(Number(want[1]) || 0), maxRows - h));
  if (fitsAt(cw, ch, item)) return [cw, ch];
  for (let rad = 1; rad <= Math.max(gridCols, maxRows); rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        if (fitsAt(cw + dc, ch + dr, item)) return [cw + dc, ch + dr];
      }
    }
  }
  if (Array.isArray(item.pos) && fitsAt(item.pos[0], item.pos[1], item)) return item.pos.slice();
  return findFreeIn(occupiedCells(item), w, h) || [0, 0];
}

// ---------- render ----------
function render() {
  if (!state) return;
  activePage = state.pages.find((p) => p.id === state.activePageId) || state.pages[0];
  if (!activePage) return;
  state.activePageId = activePage.id;
  closeUiPopovers();
  resetDrag();
  applyTheme();
  applyBackground();
  if (isSidePanel) {
    editing = false;
  } else {
    measure();
    normalizeLayout(activePage);
  }
  renderPages();
  renderBoard();
  body.classList.toggle('editing', editing);
  app.setAttribute('data-editing', editing ? '1' : '0');
  editBtn?.classList.toggle('on', editing);
  const lbl = editBtn?.querySelector('.edit-label');
  if (lbl) lbl.textContent = editing ? 'Готово' : 'Сетка';
  if (editTools) editTools.hidden = !editing;
  if (gridOverlay) gridOverlay.hidden = !editing;
  syncUndoUi();
}

let dragPageId = null;
if (pageTabs && !pageTabs._wheelBound) {
  pageTabs._wheelBound = true;
  pageTabs.addEventListener('wheel', (e) => {
    if (pageTabs.scrollWidth > pageTabs.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      pageTabs.scrollLeft += e.deltaY;
    }
  }, { passive: false });
}

function renderPages() {
  pageTabs.innerHTML = '';
  state.pages.forEach((page, idx) => {
    const isAct = page.id === state.activePageId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `page-tab${isAct ? ' active' : ''}`;
    btn.draggable = state.pages.length > 1;
    btn.title = idx < 9 ? `${page.name} (${idx + 1})` : page.name;
    btn.innerHTML = `<span class="page-icon">${esc(page.icon || '🏠')}</span><span class="page-name">${esc(page.name)}</span>${idx < 9 ? `<span class="page-idx">${idx + 1}</span>` : ''}`;
    btn.addEventListener('click', () => {
      if (page.id !== state.activePageId) {
        state.activePageId = page.id;
        commit();
      } else {
        boardWrap?.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    btn.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      openPageModal(page);
    });
    btn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      smartCtx.openForPage(page, e.clientX, e.clientY);
    });
    btn.addEventListener('dragstart', (e) => {
      dragPageId = page.id;
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', page.id); } catch (_) {}
    });
    btn.addEventListener('dragover', (e) => {
      if (!dragPageId || dragPageId === page.id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      btn.classList.add('drag-over');
    });
    btn.addEventListener('dragleave', () => btn.classList.remove('drag-over'));
    btn.addEventListener('drop', (e) => {
      e.preventDefault();
      btn.classList.remove('drag-over');
      if (!dragPageId || dragPageId === page.id) return;
      const fromIdx = state.pages.findIndex((p) => p.id === dragPageId);
      const toIdx = state.pages.findIndex((p) => p.id === page.id);
      dragPageId = null;
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
      pushUndo();
      const [moved] = state.pages.splice(fromIdx, 1);
      state.pages.splice(toIdx, 0, moved);
      commit();
    });
    btn.addEventListener('dragend', () => {
      dragPageId = null;
      pageTabs.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
    });
    pageTabs.appendChild(btn);
  });
  const activeBtn = pageTabs.querySelector('.page-tab.active');
  if (activeBtn && pageTabs.scrollWidth > pageTabs.clientWidth) {
    activeBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }
}

function renderBoard() {
  for (const el of Array.from(board.children)) {
    if (el === gridOverlay) continue;
    if (typeof el._cleanup === 'function') {
      try { el._cleanup(); } catch (_) {}
      el._cleanup = null;
    }
    el.remove();
  }
  if (!activePage) return;

  if (!activePage.items.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-board';
    const quickPills = STARTER_TEMPLATES.filter((t) => t.id !== 'home').map((t) =>
      `<button type="button" class="empty-preset-pill" data-tpl="${t.id}" title="${esc(t.desc)}">${esc(t.short)}</button>`
    ).join('');
    empty.innerHTML = `
      <div class="empty-card">
        <div class="empty-glyph">${esc(activePage.icon || '🏠')}</div>
        <h2>Пустая страница</h2>
        <p>Добавь виджеты вручную или разверни готовый стартовый набор</p>
        <div class="empty-actions">
          <button type="button" class="primary" data-act="add">+ Добавить виджет</button>
          <button type="button" class="ghost" data-act="starter">Главный стол</button>
        </div>
        <div class="empty-presets">
          <span class="empty-presets-lbl">Или выбери набор:</span>
          <div class="empty-presets-row">${quickPills}</div>
        </div>
      </div>`;
    empty.querySelector('[data-act="add"]').onclick = () => openWidgetPicker();
    empty.querySelector('[data-act="starter"]').onclick = () => {
      pushUndo();
      activePage.items = centerItemsOnGrid(createTemplateItems('home', gridCols), gridCols);
      commit();
    };
    empty.querySelectorAll('.empty-preset-pill').forEach((btn) => {
      btn.onclick = () => {
        const tpl = STARTER_TEMPLATES.find((t) => t.id === btn.dataset.tpl);
        if (!tpl) return;
        pushUndo();
        activePage.items = centerItemsOnGrid(createTemplateItems(tpl.id, gridCols), gridCols);
        commit();
        toast(`Применён набор «${tpl.name}»`);
      };
    });
    board.appendChild(empty);
    return;
  }

  const itemsToRender = isSidePanel
    ? activePage.items.slice().sort((a, b) => {
        const pa = Array.isArray(a.pos) ? a.pos : [0, 0];
        const pb = Array.isArray(b.pos) ? b.pos : [0, 0];
        return (pa[1] - pb[1]) || (pa[0] - pb[0]);
      })
    : activePage.items;

  for (const item of itemsToRender) {
    const [w, h] = sizeOf(item);
    const pos = item.pos || [0, 0];
    const def = defOf(item.type);
    const card = document.createElement('div');
    card.className = `card ${item.type}`;
    card.dataset.id = item.id;
    if (!isSidePanel) {
      card.style.setProperty('--c', pos[0]);
      card.style.setProperty('--r', pos[1]);
      card.style.setProperty('--w', w);
      card.style.setProperty('--h', h);
    }
    card.style.setProperty('--wg-glow', item.type === 'shortcut' ? safeColor(item.color, def.glow) : def.glow);

    const content = document.createElement('div');
    content.className = 'card-body';
    content.innerHTML = renderCardContent(item);
    card.appendChild(content);

    attachWidgets(card, item, false);
    if (EXPANDABLE_TYPES.has(item.type)) injectExpandBtn(card, item);
    card.addEventListener('contextmenu', (e) => {
      if (isTyping(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      smartCtx.openForCard(item, e.clientX, e.clientY);
    });
    card.addEventListener('dblclick', (e) => {
      if (editing || isTyping(e.target) || e.target.closest('a, button, input, select, canvas')) return;
      if (['calc', 'pingpong', 'breathing', 'colorpicker', 'calendar', 'habits', 'market', 'ambient', 'sessions', 'converter', 'photo'].includes(item.type)) return;
      openItemEditor(item);
    });
    if (!isSidePanel) {
      if (editing) attachResize(card, item);
      attachDrag(card, item);
    }
    board.appendChild(card);
  }
}

function injectExpandBtn(card, item) {
  card.querySelectorAll('.card-expand-btn').forEach((b) => b.remove());
  const expBtn = document.createElement('button');
  expBtn.type = 'button';
  expBtn.className = 'card-expand-btn';
  expBtn.title = 'Развернуть на весь экран';
  expBtn.setAttribute('aria-label', 'Развернуть на весь экран');
  expBtn.innerHTML = EXPAND_ICON;
  expBtn.addEventListener('click', (e) => { e.stopPropagation(); openExpandModal(item); });

  const hdr = card.querySelector('.rss-head-actions, .yp-head-actions, .mood-nav-right, .mk-head, .hb-title-row, .br-head, .cal-head, .wg-head, .kb-head');
  if (hdr) {
    hdr.appendChild(expBtn);
  } else {
    const titleEl = card.querySelector('.title');
    if (titleEl) {
      const row = document.createElement('div');
      row.className = 'wg-head';
      titleEl.parentNode.insertBefore(row, titleEl);
      row.appendChild(titleEl);
      row.appendChild(expBtn);
    } else {
      expBtn.classList.add('floating-fallback');
      card.appendChild(expBtn);
    }
  }
}

function titleOf(item) { return item.label ? `<div class="title">${esc(item.label)}</div>` : ''; }

function renderCardContent(item, expanded = false) {
  if (item.type === 'note') {
    ensureNoteInlineHtml(item);
    if (!expanded) {
      return `<div class="wg-head">${titleOf(item)}<button type="button" class="note-mini-add-chk" title="Вставить пункт чеклиста">+ Пункт</button></div>
        <div class="note-mini-editor" contenteditable="true" spellcheck="true" data-placeholder="Запиши мысль…"></div>`;
    }
    const chkIco = '<svg class="note-tb-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m9 12 2 2 4-4"/></svg>';
    return `<div class="note-studio">
      <div class="note-toolbar">
        <div class="note-tb-group">
          <button type="button" class="note-tb-btn" data-cmd="bold" title="Жирный (Ctrl+B)"><b>B</b></button>
          <button type="button" class="note-tb-btn" data-cmd="italic" title="Курсив (Ctrl+I)"><i>I</i></button>
          <button type="button" class="note-tb-btn" data-cmd="underline" title="Подчёркнутый"><u>U</u></button>
          <button type="button" class="note-tb-btn" data-cmd="strikeThrough" title="Зачёркнутый"><s>S</s></button>
        </div>
        <span class="note-tb-sep"></span>
        <div class="note-tb-group">
          <button type="button" class="note-tb-btn" data-block="H2" title="Заголовок">H2</button>
          <button type="button" class="note-tb-btn" data-block="BLOCKQUOTE" title="Цитата">“”</button>
          <button type="button" class="note-tb-btn" data-cmd="insertUnorderedList" title="Список">• Список</button>
          <button type="button" class="note-tb-btn note-tb-chk" data-insert="check" title="Вставить чекбокс прямо в текст">${chkIco}<span>Пункт</span></button>
        </div>
        <div class="note-tb-group note-tb-right">
          <button type="button" class="note-tb-btn" data-act="copy" title="Скопировать заметку">Копировать</button>
          <button type="button" class="note-tb-btn" data-act="export" title="Скачать .md">.md</button>
        </div>
      </div>
      <div class="note-rich" contenteditable="true" spellcheck="true" data-placeholder="Пиши здесь свободно… Нажми «Пункт», чтобы вставить чекбокс прямо в текст"></div>
      <div class="note-status-bar">
        <span class="note-counts">Слов: 0 · Пунктов: 0</span>
        <span class="note-saved-lbl">Сохранено</span>
      </div>
    </div>`;
  }
  if (item.type === 'shortcut') {
    const color = safeColor(item.color, '#60a5fa');
    const href = safeUrl(item.url);
    return `<a class="shortcut" href="${esc(href || '#')}" target="_blank" rel="noopener" style="--sc:${esc(color)}">
      <span class="fav">${serviceIconSvg(item)}</span><span class="lbl">${esc(item.label || 'Ярлык')}</span></a>`;
  }
  if (item.type === 'clock') {
    const now = new Date();
    const t = clockParts(item, now);
    const wcs = Array.isArray(item.worldClocks) ? item.worldClocks : [];
    const wcHtml = wcs.length ? `<div class="clock-world-grid">${wcs.map((wc) => {
      const info = worldClockParts(wc, item, now);
      return `<div class="clock-wc-item" data-wc-id="${esc(wc.id)}">
        <span class="clock-wc-city">${esc(wc.label)}</span>
        <span class="clock-wc-time">${esc(info.time)}</span>
        <span class="clock-wc-diff">${esc(info.diff)}</span>
      </div>`;
    }).join('')}</div>` : '';
    return `<div class="clock${wcs.length ? ' has-world' : ''}"><div class="clock-main"><div class="clock-time">${t.time}</div>${item.showDate !== false ? `<div class="clock-date">${t.date}</div>` : ''}</div>${wcHtml}</div>`;
  }
  if (item.type === 'todo') {
    const todos = Array.isArray(item.todos) ? item.todos : [];
    const done = todos.filter((x) => x.done).length;
    const rows = todos.map((t, i) => `<li class="todo-row${t.done ? ' done' : ''}" data-i="${i}">
      <button type="button" class="todo-check-btn${t.done ? ' on' : ''}" aria-label="Отметить">${t.done ? '✓' : ''}</button>
      <span>${esc(t.text)}</span>
      <button type="button" class="todo-del" title="Удалить">✕</button>
    </li>`).join('');
    return `<div class="wg-head">${titleOf(item)}<span class="wg-badge">${done}/${todos.length}</span></div><ul class="todo-list">${rows || '<li class="empty">Список пуст</li>'}</ul><input class="todo-add" type="text" placeholder="Добавить задачу…">`;
  }
  if (item.type === 'calc') return calcContent(item);
  if (item.type === 'quote') {
    const [text, who] = quoteOfDay(item.offset || 0);
    return `<div class="quote-wrap"><div class="quote-mark">“</div><blockquote class="quote-text">${esc(text)}</blockquote><div class="quote-foot"><span class="quote-by">— ${esc(who)}</span><button type="button" class="quote-next" title="Следующая цитата">↻</button></div></div>`;
  }
  if (item.type === 'progress') return progressContent(item, expanded);
  if (item.type === 'weather') return renderWeather(item);
  if (item.type === 'search') return searchContent(item);
  if (item.type === 'kanban') return kanbanContent(item, expanded);
  if (item.type === 'minifolder') return minifolderContent(item);
  if (item.type === 'moodtracker') return moodTrackerContent(item, expanded);
  if (item.type === 'coinflip') return coinFlipContent(item);
  if (item.type === 'colorpicker') return renderColorPicker(item);
  if (item.type === 'calendar') return renderCalendar(item, expanded);
  if (item.type === 'habits') return renderHabits(item, expanded);
  if (item.type === 'breathing') return renderBreathing(item, expanded);
  if (item.type === 'market') return renderMarket(item, expanded);
  if (item.type === 'pingpong') return renderPingPong(item);
  if (item.type === 'pomodoro') return renderPomodoro(item, expanded);
  if (item.type === 'snippets') return renderSnippets(item, expanded);
  if (item.type === 'ambient') return renderAmbient(item, expanded);
  if (item.type === 'sessions') return renderSessions(item, expanded);
  if (item.type === 'converter') return renderConverter(item);
  if (item.type === 'photo') return renderPhoto(item);
  if (item.type === 'rss') return renderRss(item, expanded);
  return titleOf(item);
}

// ---------- Clock & World Clocks ----------
const DOW_SHORT = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
const MON_GEN = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

const WORLD_CLOCK_PRESETS = [
  { label: 'Москва', timeZone: 'Europe/Moscow', sub: 'Россия · Europe/Moscow' },
  { label: 'Санкт-Петербург', timeZone: 'Europe/Moscow', sub: 'Россия · Europe/Moscow' },
  { label: 'Калининград', timeZone: 'Europe/Kaliningrad', sub: 'Россия · Europe/Kaliningrad' },
  { label: 'Екатеринбург', timeZone: 'Asia/Yekaterinburg', sub: 'Россия · Asia/Yekaterinburg' },
  { label: 'Новосибирск', timeZone: 'Asia/Novosibirsk', sub: 'Россия · Asia/Novosibirsk' },
  { label: 'Владивосток', timeZone: 'Asia/Vladivostok', sub: 'Россия · Asia/Vladivostok' },
  { label: 'Лондон', timeZone: 'Europe/London', sub: 'Великобритания · Europe/London' },
  { label: 'Берлин', timeZone: 'Europe/Berlin', sub: 'Германия · Europe/Berlin' },
  { label: 'Париж', timeZone: 'Europe/Paris', sub: 'Франция · Europe/Paris' },
  { label: 'Варшава', timeZone: 'Europe/Warsaw', sub: 'Польша · Europe/Warsaw' },
  { label: 'Стамбул', timeZone: 'Europe/Istanbul', sub: 'Турция · Europe/Istanbul' },
  { label: 'Тбилиси', timeZone: 'Asia/Tbilisi', sub: 'Грузия · Asia/Tbilisi' },
  { label: 'Ереван', timeZone: 'Asia/Yerevan', sub: 'Армения · Asia/Yerevan' },
  { label: 'Дубай', timeZone: 'Asia/Dubai', sub: 'ОАЭ · Asia/Dubai' },
  { label: 'Алматы', timeZone: 'Asia/Almaty', sub: 'Казахстан · Asia/Almaty' },
  { label: 'Ташкент', timeZone: 'Asia/Tashkent', sub: 'Узбекистан · Asia/Tashkent' },
  { label: 'Нью-Йорк', timeZone: 'America/New_York', sub: 'США · America/New_York' },
  { label: 'Чикаго', timeZone: 'America/Chicago', sub: 'США · America/Chicago' },
  { label: 'Лос-Анджелес', timeZone: 'America/Los_Angeles', sub: 'США · America/Los_Angeles' },
  { label: 'Торонто', timeZone: 'America/Toronto', sub: 'Канада · America/Toronto' },
  { label: 'Сан-Паулу', timeZone: 'America/Sao_Paulo', sub: 'Бразилия · America/Sao_Paulo' },
  { label: 'Токио', timeZone: 'Asia/Tokyo', sub: 'Япония · Asia/Tokyo' },
  { label: 'Сеул', timeZone: 'Asia/Seoul', sub: 'Южная Корея · Asia/Seoul' },
  { label: 'Сингапур', timeZone: 'Asia/Singapore', sub: 'Сингапур · Asia/Singapore' },
  { label: 'Гонконг', timeZone: 'Asia/Hong_Kong', sub: 'Гонконг · Asia/Hong_Kong' },
  { label: 'Бангкок', timeZone: 'Asia/Bangkok', sub: 'Таиланд · Asia/Bangkok' },
  { label: 'Бали', timeZone: 'Asia/Makassar', sub: 'Индонезия · Asia/Makassar' },
  { label: 'Сидней', timeZone: 'Australia/Sydney', sub: 'Австралия · Australia/Sydney' },
];

function getTzNumericParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  return map;
}

function worldClockParts(wc, item, now = new Date()) {
  try {
    const time = new Intl.DateTimeFormat('ru-RU', {
      timeZone: wc.timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: item.format24 === false,
    }).format(now);

    const target = getTzNumericParts(now, wc.timeZone);
    const localUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes());
    const targetUtc = Date.UTC(target.year, target.month - 1, target.day, target.hour, target.minute);
    const diffMin = Math.round((targetUtc - localUtc) / 60000);
    const diffHrs = diffMin / 60;
    const sign = diffHrs > 0 ? '+' : (diffHrs < 0 ? '−' : '');
    const absH = Math.abs(diffHrs);
    const hrsStr = Number.isInteger(absH) ? `${absH}ч` : `${absH.toFixed(1)}ч`;
    let diff = diffMin === 0 ? '0ч' : `${sign}${hrsStr}`;

    const localDay = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const targetDay = Date.UTC(target.year, target.month - 1, target.day);
    const dayDelta = Math.round((targetDay - localDay) / 86400000);
    if (dayDelta > 0) diff += ' · завтра';
    else if (dayDelta < 0) diff += ' · вчера';

    return { time, diff };
  } catch (_) {
    return { time: '--:--', diff: '' };
  }
}

function clockParts(item, d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  let h = d.getHours(), suffix = '';
  if (item.format24 === false) { suffix = h >= 12 ? ' PM' : ' AM'; h = h % 12 || 12; }
  return {
    time: `${pad(h)}:${pad(d.getMinutes())}${item.showSeconds ? `:${pad(d.getSeconds())}` : ''}${suffix}`,
    date: `${DOW_SHORT[d.getDay()]}, ${d.getDate()} ${MON_GEN[d.getMonth()]}`,
  };
}

// ---------- Progress ----------
const BAR_NAMES = { day: 'День', week: 'Неделя', month: 'Месяц', year: 'Год' };
const utcDay = (y, m, d) => Date.UTC(y, m, d) / 86400000;
function periodProgress(now = new Date()) {
  const dayFrac = (now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds()) / 86400;
  const y = now.getFullYear(), m = now.getMonth();
  const daysInYear = utcDay(y + 1, 0, 1) - utcDay(y, 0, 1);
  const intoYear = utcDay(y, m, now.getDate()) - utcDay(y, 0, 1);
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const dow = (now.getDay() + 6) % 7;
  const span = (into, total) => ({ pct: (into + dayFrac) / total, label: `ост. ${total - into - 1} д.` });
  return {
    day: { pct: dayFrac, label: `ост. ${Math.ceil(24 - dayFrac * 24)} ч.` },
    week: span(dow, 7),
    month: span(now.getDate() - 1, daysInMonth),
    year: span(intoYear, daysInYear),
  };
}
function collectCalendarEvents() {
  if (!state) return [];
  const out = [];
  const seen = new Set();
  let hasCalendarWidget = false;
  for (const p of (state.pages || [])) {
    for (const it of (p.items || [])) {
      if (it.type === 'calendar') {
        hasCalendarWidget = true;
        for (const ev of (Array.isArray(it.events) ? it.events : [])) {
          if (!ev || !ev.date || !ev.title) continue;
          const k = ev.id || `${ev.date}:${ev.title}`;
          if (seen.has(k)) continue;
          seen.add(k);
          out.push(ev);
        }
      }
    }
  }
  if (!hasCalendarWidget && Array.isArray(state.calendarEvents)) {
    for (const ev of state.calendarEvents) {
      if (!ev || !ev.date || !ev.title) continue;
      const k = ev.id || `${ev.date}:${ev.title}`;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(ev);
    }
  }
  return out;
}

function calendarEventProgress(ev, now = new Date()) {
  const [y, m, d] = String(ev.date || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  let hh = 23, mm = 59;
  if (ev.time && /^\d{1,2}:\d{2}$/.test(ev.time)) {
    const parts = ev.time.split(':').map(Number);
    hh = parts[0]; mm = parts[1];
  }
  const targetTs = new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
  const nowTs = now.getTime();
  const remMs = targetTs - nowTs;
  const dayStartNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const dayStartTarget = new Date(y, m - 1, d).getTime();
  const diffDays = Math.round((dayStartTarget - dayStartNow) / 86400000);
  if (diffDays < 0) return null;

  const fallbackStart = targetTs - 7 * 86400000;
  const startTs = Number.isFinite(ev.createdTs) && ev.createdTs < targetTs ? ev.createdTs : fallbackStart;
  const spanMs = Math.max(3600000, targetTs - startTs);
  const rawPct = remMs <= 0 ? 1 : (nowTs - startTs) / spanMs;
  const pct = Math.max(0.04, Math.min(1, rawPct));

  let label = '';
  if (remMs <= 0) label = 'Наступило';
  else if (diffDays === 0) {
    const hrs = Math.max(1, Math.ceil(remMs / 3600000));
    label = `ост. ${hrs} ч.`;
  } else if (diffDays === 1) {
    label = 'Завтра';
  } else {
    label = `ост. ${diffDays} д.`;
  }

  return {
    id: ev.id || `${ev.date}:${ev.title}`,
    title: ev.title,
    date: ev.date,
    time: ev.time || '',
    pct,
    label,
    targetTs,
  };
}

const MONTH_SHORT_RU = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const MONTH_FULL_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const MONTH_GEN_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTH_INITIAL_RU = ['Я', 'Ф', 'М', 'А', 'М', 'И', 'И', 'А', 'С', 'О', 'Н', 'Д'];
const WEEKDAYS_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function isoWeekNumber(d) {
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
}

function collectProgressEvents(item, now) {
  const showEvents = item.showEvents !== false;
  const raw = [];
  if (showEvents) {
    for (const ev of collectCalendarEvents()) {
      raw.push({ ...ev, _custom: false });
    }
  }
  if (Array.isArray(item.customGoals)) {
    for (const g of item.customGoals) {
      if (g && g.date && g.title) raw.push({ ...g, _custom: true });
    }
  }
  const seen = new Set();
  const list = [];
  for (const ev of raw) {
    const p = calendarEventProgress(ev, now);
    if (!p) continue;
    const key = ev._custom ? `cg:${ev.id}` : p.id;
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ ...p, custom: !!ev._custom, goalId: ev.id || '' });
  }
  list.sort((a, b) => a.targetTs - b.targetTs);
  return list;
}

function buildYearPulseHtml(now) {
  const y = now.getFullYear();
  const curM = now.getMonth();
  const curD = now.getDate();
  const daysInYear = utcDay(y + 1, 0, 1) - utcDay(y, 0, 1);
  const dayOfYear = (utcDay(y, curM, curD) - utcDay(y, 0, 1)) + 1;
  const leftDays = Math.max(0, daysInYear - dayOfYear);

  const cols = MONTH_INITIAL_RU.map((ltr, idx) => {
    const dim = new Date(y, idx + 1, 0).getDate();
    let pct = 0;
    let stateCls = 'future';
    if (idx < curM) {
      pct = 100;
      stateCls = 'past';
    } else if (idx === curM) {
      pct = Math.min(100, Math.max(4, Math.round(((curD - 1 + (now.getHours() / 24)) / dim) * 100)));
      stateCls = 'current';
    }
    const tip = idx < curM
      ? `${MONTH_FULL_RU[idx]} — завершён (${dim} дн.)`
      : idx === curM
        ? `${MONTH_FULL_RU[idx]} — ${pct}% (${curD} из ${dim} дн.)`
        : `${MONTH_FULL_RU[idx]} — впереди (${dim} дн.)`;
    return `<div class="yp-mcol ${stateCls}" title="${esc(tip)}">
      <div class="yp-mbar-well"><span class="yp-mbar-fill" style="height:${pct}%"></span></div>
      <span class="yp-mlbl">${ltr}</span>
    </div>`;
  }).join('');

  return `<div class="yp-pulse" aria-label="Ритм года по месяцам">
    <div class="yp-pulse-head">
      <span class="yp-pulse-title">Ритм ${y}</span>
      <span class="yp-pulse-meta">День <b>${dayOfYear}</b>/${daysInYear} · ост. ${leftDays} д.</span>
    </div>
    <div class="yp-pulse-grid">${cols}</div>
  </div>`;
}

function renderExpandedProgress(item, now, evList, prog, bars) {
  const y = now.getFullYear();
  const curM = now.getMonth();
  const curD = now.getDate();
  const quarter = Math.floor(curM / 3) + 1;
  const wk = isoWeekNumber(now);
  const daysInYear = utcDay(y + 1, 0, 1) - utcDay(y, 0, 1);
  const dayOfYear = (utcDay(y, curM, curD) - utcDay(y, 0, 1)) + 1;
  const leftDays = Math.max(0, daysInYear - dayOfYear);

  // Quarter progress
  const qStartM = (quarter - 1) * 3;
  const qDays = utcDay(y, qStartM + 3, 1) - utcDay(y, qStartM, 1);
  const qInto = utcDay(y, curM, curD) - utcDay(y, qStartM, 1);
  const qPct = Math.min(100, Math.max(1, Math.round(((qInto + (now.getHours() / 24)) / qDays) * 100)));

  const ringR = 25;
  const ringC = +(2 * Math.PI * ringR).toFixed(2);
  const allBars = bars.length ? bars : ['day', 'week', 'month', 'year'];
  const subDetail = {
    day: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} · ${curD} ${MONTH_GEN_RU[curM]}`,
    week: `Неделя ${wk} из 52 · Пн–Вс`,
    month: `${MONTH_FULL_RU[curM]} · ${curD} из ${new Date(y, curM + 1, 0).getDate()} дн.`,
    year: `${y} · день ${dayOfYear} из ${daysInYear}`,
  };

  const horizonCards = allBars.map((k) => {
    const p = prog[k];
    const pctNum = Math.floor(p.pct * 100);
    const dashOff = +(ringC * (1 - p.pct)).toFixed(2);
    return `<div class="yp-exp-card yp-row" data-k="${k}">
      <div class="yp-exp-ring">
        <svg viewBox="0 0 60 60">
          <circle class="yp-ring-bg" cx="30" cy="30" r="${ringR}"/>
          <circle class="yp-ring-fg" cx="30" cy="30" r="${ringR}" stroke-dasharray="${ringC}" stroke-dashoffset="${dashOff}"/>
        </svg>
        <b class="yp-pct">${pctNum}%</b>
      </div>
      <div class="yp-exp-info">
        <div class="yp-exp-info-top">
          <span class="yp-exp-name">${BAR_NAMES[k]}</span>
          <span class="yp-exp-rem yp-left">${p.label}</span>
        </div>
        <div class="yp-exp-sub">${esc(subDetail[k] || '')}</div>
        <div class="yp-track" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100">
          <div class="yp-fill" style="width:${(p.pct * 100).toFixed(1)}%"></div>
          <span class="yp-tick" style="left:25%"></span>
          <span class="yp-tick" style="left:50%"></span>
          <span class="yp-tick" style="left:75%"></span>
        </div>
      </div>
    </div>`;
  }).join('');

  // 12-month telemetry bars
  const monthCols = MONTH_SHORT_RU.map((lbl, idx) => {
    const dim = new Date(y, idx + 1, 0).getDate();
    let pct = 0, cls = 'future';
    if (idx < curM) { pct = 100; cls = 'past'; }
    else if (idx === curM) { pct = Math.min(100, Math.max(4, Math.round(((curD - 1 + now.getHours() / 24) / dim) * 100))); cls = 'current'; }
    return `<div class="yp-exp-mcol ${cls}" title="${esc(MONTH_FULL_RU[idx])}: ${pct}% (${dim} дн.)">
      <span class="yp-exp-mpct">${cls === 'current' ? `${pct}%` : ''}</span>
      <div class="yp-exp-mwell"><span class="yp-exp-mfill" style="height:${pct}%"></span></div>
      <span class="yp-exp-mlbl">${lbl}</span>
    </div>`;
  }).join('');

  // Right column: All goals & events + inline composer
  const defDate = todayStr(new Date(y, curM, curD + 7));
  const goalsHtml = evList.length ? evList.map((ev, idx) => {
    const dtFmt = ev.date.split('-').reverse().join('.') + (ev.time ? ` ${ev.time}` : '');
    const pctNum = Math.round(ev.pct * 100);
    const smallR = 17, smallC = +(2 * Math.PI * smallR).toFixed(2);
    const smallOff = +(smallC * (1 - ev.pct)).toFixed(2);
    const delBtn = ev.custom
      ? `<button type="button" class="yp-goal-del" data-goal-del="${esc(ev.goalId)}" title="Удалить цель" aria-label="Удалить цель">✕</button>`
      : `<span class="yp-src-tag">Календарь</span>`;
    return `<div class="yp-exp-goal yp-row yp-ev-row${idx === 0 ? ' is-hero' : ''}" data-ev="${esc(ev.id)}">
      <div class="yp-exp-goal-main">
        <div class="yp-exp-goal-top">
          <span class="yp-exp-goal-title">${esc(ev.title)}</span>
          ${delBtn}
        </div>
        <div class="yp-exp-goal-meta">
          <span>${esc(dtFmt)}</span>
          <span class="yp-left">${esc(ev.label)}</span>
        </div>
        <div class="yp-track" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100">
          <div class="yp-fill yp-ev-fill" style="width:${(ev.pct * 100).toFixed(1)}%"></div>
        </div>
      </div>
      <div class="yp-ring-box" aria-hidden="true">
        <svg class="yp-ring-svg" viewBox="0 0 42 42">
          <circle class="yp-ring-bg" cx="21" cy="21" r="${smallR}"/>
          <circle class="yp-ring-fg" cx="21" cy="21" r="${smallR}" stroke-dasharray="${smallC}" stroke-dashoffset="${smallOff}"/>
        </svg>
        <b class="yp-ring-pct yp-pct">${pctNum}%</b>
      </div>
    </div>`;
  }).join('') : `<div class="yp-exp-empty">Пока нет целей и ближайших событий.<br>Добавь личный дедлайн выше — он синхронизируется с мини-виджетом.</div>`;

  return `<div class="yp-exp-studio">
    <div class="yp-exp-left">
      <div class="yp-exp-kpi-bar">
        <div class="yp-exp-kpi"><span>Прошло в ${y}</span><b>${dayOfYear} дн.</b></div>
        <div class="yp-exp-kpi"><span>Осталось</span><b>${leftDays} дн.</b></div>
        <div class="yp-exp-kpi"><span>Квартал Q${quarter}</span><b>${qPct}%</b></div>
        <div class="yp-exp-kpi"><span>Неделя</span><b>${wk} / 52</b></div>
      </div>
      <div class="yp-exp-grid">${horizonCards}</div>
      <div class="yp-exp-pulse">
        <div class="yp-exp-pulse-head">
          <span>Ритм ${y} по месяцам</span>
          <span class="yp-exp-qmarks">Q1 · Q2 · Q3 · Q4</span>
        </div>
        <div class="yp-exp-mgrid">${monthCols}</div>
      </div>
    </div>
    <aside class="yp-exp-right">
      <div class="yp-exp-rhead">
        <span>Цели и события</span>
        <span class="yp-badge">${evList.length}</span>
      </div>
      <form class="yp-add-form yp-exp-add" novalidate>
        <input type="text" class="yp-add-title" placeholder="Новая цель или дедлайн…" maxlength="60" aria-label="Название цели" required>
        <input type="date" class="yp-add-date" value="${defDate}" min="${todayStr(now)}" aria-label="Дата дедлайна" required>
        <button type="submit" class="yp-add-ok" title="Добавить цель" aria-label="Добавить цель">+</button>
      </form>
      <div class="yp-exp-goals-list">${goalsHtml}</div>
    </aside>
  </div>`;
}

function progressContent(item, expanded = false) {
  const now = new Date();
  const evList = collectProgressEvents(item, now);
  const showTime = item.showTimeProgress === true;
  const bars = (Array.isArray(item.bars) && item.bars.length ? item.bars : ['day', 'week', 'month', 'year']).filter((k) => BAR_NAMES[k]);
  const prog = periodProgress(now);

  if (expanded) {
    return renderExpandedProgress(item, now, evList, prog, bars);
  }

  const quarter = Math.floor(now.getMonth() / 3) + 1;
  const wk = isoWeekNumber(now);
  const adding = !!item._addingGoal;

  const periodSub = {
    day: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    week: `Нед. ${wk}`,
    month: MONTH_SHORT_RU[now.getMonth()],
    year: String(now.getFullYear()),
  };

  // Hero primary goal + secondary goals
  const heroEv = evList[0] || null;
  const restEvs = evList.slice(1, 3);
  const ringR = 17;
  const ringC = +(2 * Math.PI * ringR).toFixed(2);

  let heroHtml = '';
  if (heroEv) {
    const dtFmt = heroEv.date.split('-').reverse().join('.') + (heroEv.time ? ` ${heroEv.time}` : '');
    const pctNum = Math.round(heroEv.pct * 100);
    const dashOffset = +(ringC * (1 - heroEv.pct)).toFixed(2);
    const delBtn = heroEv.custom
      ? `<button type="button" class="yp-goal-del" data-goal-del="${esc(heroEv.goalId)}" title="Удалить цель" aria-label="Удалить цель">✕</button>`
      : '';
    heroHtml = `<div class="yp-hero yp-row yp-ev-row" data-ev="${esc(heroEv.id)}" title="${esc(heroEv.title)} · ${esc(dtFmt)}">
      <div class="yp-hero-main">
        <div class="yp-hero-top">
          <span class="yp-hero-title yp-name yp-ev-name">${esc(heroEv.title)}</span>
          ${delBtn}
        </div>
        <div class="yp-hero-sub">
          <span class="yp-hero-date">${esc(dtFmt)}</span>
          <span class="yp-hero-left yp-left">${esc(heroEv.label)}</span>
        </div>
        <div class="yp-track yp-hero-track" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100">
          <div class="yp-fill yp-ev-fill" style="width:${(heroEv.pct * 100).toFixed(1)}%"></div>
          <span class="yp-tick" style="left:25%"></span>
          <span class="yp-tick" style="left:50%"></span>
          <span class="yp-tick" style="left:75%"></span>
        </div>
      </div>
      <div class="yp-ring-box" aria-hidden="true">
        <svg class="yp-ring-svg" viewBox="0 0 42 42">
          <circle class="yp-ring-bg" cx="21" cy="21" r="${ringR}"/>
          <circle class="yp-ring-fg" cx="21" cy="21" r="${ringR}" stroke-dasharray="${ringC}" stroke-dashoffset="${dashOffset}"/>
        </svg>
        <b class="yp-ring-pct yp-pct">${pctNum}%</b>
      </div>
    </div>`;
  }

  const secondaryEvHtml = restEvs.map((ev) => {
    const dtFmt = ev.date.split('-').reverse().join('.') + (ev.time ? ` ${ev.time}` : '');
    const pctNum = Math.round(ev.pct * 100);
    const delBtn = ev.custom
      ? `<button type="button" class="yp-goal-del" data-goal-del="${esc(ev.goalId)}" title="Удалить цель" aria-label="Удалить цель">✕</button>`
      : '';
    return `<div class="yp-row yp-ev-row yp-ev-sub" data-ev="${esc(ev.id)}" title="${esc(ev.title)} · ${esc(dtFmt)}">
      <div class="yp-row-head">
        <span class="yp-name yp-ev-name">${esc(ev.title)}</span>
        <span class="yp-meta">
          <span class="yp-left">${esc(ev.label)}</span>
          <b class="yp-pct">${pctNum}%</b>
          ${delBtn}
        </span>
      </div>
      <div class="yp-track" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100">
        <div class="yp-fill yp-ev-fill" style="width:${(ev.pct * 100).toFixed(1)}%"></div>
      </div>
    </div>`;
  }).join('');

  // Quick-add custom goal form
  const defDate = todayStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
  const addFormHtml = adding ? `<form class="yp-add-form" novalidate>
    <input type="text" class="yp-add-title" placeholder="Название цели…" maxlength="60" aria-label="Название цели" required>
    <input type="date" class="yp-add-date" value="${defDate}" min="${todayStr(now)}" aria-label="Дата дедлайна" required>
    <button type="submit" class="yp-add-ok" title="Сохранить цель" aria-label="Сохранить">✓</button>
  </form>` : '';

  // Time gauges (2x2 tactile Bento grid on tall/medium cards, compact 1-line rows on small cards)
  const timeCardsHtml = showTime ? `<div class="yp-gauges" data-count="${bars.length}">${bars.map((k) => {
    const p = prog[k];
    const pctNum = Math.floor(p.pct * 100);
    return `<div class="yp-row yp-time-row yp-gauge" data-k="${k}">
      <div class="yp-row-head yp-gauge-head">
        <span class="yp-name">${BAR_NAMES[k]}</span>
        <span class="yp-meta">
          <span class="yp-left">${p.label}</span>
          <b class="yp-pct">${pctNum}%</b>
        </span>
      </div>
      <div class="yp-track" role="progressbar" aria-valuenow="${pctNum}" aria-valuemin="0" aria-valuemax="100">
        <div class="yp-fill" style="width:${(p.pct * 100).toFixed(1)}%"></div>
        <span class="yp-tick" style="left:50%"></span>
      </div>
      <div class="yp-gauge-foot">
        <span class="yp-gauge-sub">${esc(periodSub[k] || '')}</span>
        <span class="yp-gauge-rem">${p.label}</span>
      </div>
    </div>`;
  }).join('')}</div>` : '';

  const pulseHtml = showTime ? buildYearPulseHtml(now) : '';
  const hasEvents = Boolean(heroHtml);
  const modeClass = hasEvents && showTime ? 'yp-mode-mixed' : (showTime ? 'yp-mode-time' : 'yp-mode-events');
  const totalRows = evList.length + (showTime ? bars.length : 0);
  const emptyHtml = !hasEvents && !showTime && !adding
    ? `<div class="yp-empty"><span>Нет активных целей</span><button type="button" class="yp-empty-btn">+ Добавить цель</button></div>`
    : '';

  const lbl = item.label || 'Прогресс';
  return `<div class="yp-wrap yp-v2 ${modeClass}" data-rows="${totalRows}">
    <div class="yp-head">
      <div class="yp-head-left">
        <span class="title">${esc(lbl)}</span>
        <span class="yp-badge">Q${quarter} · W${wk}</span>
      </div>
      <div class="yp-head-actions">
        <button type="button" class="yp-add-btn${adding ? ' active' : ''}" title="${adding ? 'Закрыть форму' : 'Добавить свою цель'}" aria-label="${adding ? 'Закрыть форму' : 'Добавить цель'}">${adding ? '✕' : '+'}</button>
      </div>
    </div>
    ${addFormHtml}
    <div class="yp-body">
      ${heroHtml}
      ${secondaryEvHtml}
      ${timeCardsHtml}
      ${pulseHtml}
      ${emptyHtml}
    </div>
  </div>`;
}

// ---------- Calculator ----------
function evaluate(expr) {
  const src = String(expr || '').replace(/%/g, '/100').replace(/[,\s]+/g, '');
  if (!src || !/^[\d.()+\-*/]+$/.test(src)) return '';
  let i = 0;
  const peek = () => src[i];
  const num = () => { const s = i; while (i < src.length && /[\d.]/.test(src[i])) i++; const n = parseFloat(src.slice(s, i)); if (!Number.isFinite(n)) throw new Error('n'); return n; };
  const primary = () => { if (peek() === '(') { i++; const v = exprLevel(); if (peek() !== ')') throw new Error('p'); i++; return v; } return num(); };
  const unary = () => { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return primary(); };
  const term = () => { let v = unary(); while (peek() === '*' || peek() === '/') { const op = src[i++]; const r = unary(); v = op === '*' ? v * r : v / r; } return v; };
  const exprLevel = () => { let v = term(); while (peek() === '+' || peek() === '-') { const op = src[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = exprLevel(); if (i !== src.length || !Number.isFinite(v)) return ''; return String(+v.toFixed(10)); } catch (_) { return ''; }
}
const CALC_KEYS = [
  ['AC', 'fn'], ['%', 'fn'], ['⌫', 'fn'], ['÷', 'op'],
  ['7', ''], ['8', ''], ['9', ''], ['×', 'op'],
  ['4', ''], ['5', ''], ['6', ''], ['−', 'op'],
  ['1', ''], ['2', ''], ['3', ''], ['+', 'op'],
  ['±', 'fn'], ['0', ''], ['.', ''], ['=', 'eq'],
];
function exprToMath(s) { return String(s || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-'); }
function calcContent(item) {
  const expr = item.expr || '';
  const live = evaluate(exprToMath(expr));
  const processText = item.history || (expr ? expr : '—');
  const mainText = expr ? (live !== '' ? live : expr) : '0';
  const keys = CALC_KEYS.map(([k, cls]) => `<button type="button" class="calc-key${cls ? ` ${cls}` : ''}" data-k="${esc(k)}">${esc(k)}</button>`).join('');
  return `<div class="calc-wrap"><div class="calc-display"><div class="calc-proc" title="${esc(processText)}">${esc(processText)}</div><div class="calc-val">${esc(mainText)}</div></div><div class="calc-pad">${keys}</div></div>`;
}
function calcKey(expr, history, k, evaluated) {
  const OP = '+×÷−', last = expr.slice(-1), isOp = (ch) => OP.includes(ch);
  if (k === 'AC') return { expr: '', history: '', evaluated: false };
  if (k === '⌫') return { expr: expr.slice(0, -1), history: '', evaluated: false };
  if (k === '%') return (!expr || isOp(last)) ? { expr, history, evaluated } : { expr: expr + '%', history: '', evaluated: false };
  if (k === '=') { const v = evaluate(exprToMath(expr)); return v === '' ? { expr, history, evaluated } : { expr: v, history: `${expr} =`, evaluated: true }; }
  if (k === '±') {
    const m = expr.match(/(-?)(\d*\.?\d+)$/);
    if (!m) return { expr, history, evaluated };
    return { expr: expr.slice(0, expr.length - m[0].length) + (m[1] ? m[2] : '-' + m[2]), history: '', evaluated: false };
  }
  if (evaluated && !isOp(k)) { expr = ''; history = ''; evaluated = false; }
  if (evaluated && isOp(k)) { history = ''; evaluated = false; }
  if (isOp(k)) {
    if (!expr) return { expr: k === '−' ? '−' : '0' + k, history: '', evaluated: false };
    if (isOp(last)) return (k === '−' && '×÷'.includes(last)) ? { expr: expr + k, history: '', evaluated: false } : { expr: expr.slice(0, -1) + k, history: '', evaluated: false };
    return { expr: expr + k, history: '', evaluated: false };
  }
  if (k === '.') { const tail = expr.split(/[+×÷−%]/).pop(); return tail.includes('.') ? { expr, history, evaluated } : { expr: tail ? expr + '.' : expr + '0.', history: '', evaluated: false }; }
  return { expr: expr + k, history: '', evaluated: false };
}

// ---------- Search (with custom Glass Select!) ----------
const getWikiSearchUrl = (q) => {
  const lang = String(document.documentElement.lang || navigator.language || 'ru').toLowerCase();
  const base = lang.startsWith('ru')
    ? 'https://ru.wikipedia.org/w/index.php?search='
    : 'https://en.wikipedia.org/w/index.php?search=';
  return `${base}${encodeURIComponent(q)}`;
};
const ENGINES = {
  google: { label: 'Google', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  yandex: { label: 'Яндекс', url: (q) => `https://yandex.ru/search/?text=${encodeURIComponent(q)}` },
  duckduckgo: { label: 'DuckDuckGo', url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
  bing: { label: 'Bing', url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  brave: { label: 'Brave', url: (q) => `https://search.brave.com/search?q=${encodeURIComponent(q)}` },
  perplexity: { label: 'Perplexity', url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
  wikipedia: { label: 'Wikipedia', url: (q) => getWikiSearchUrl(q) },
};
function searchPlaceholderFor(item) {
  if (item && item.aiMode) {
    const aiEng = AI_ENGINES[item.aiEngine] || AI_ENGINES.google_ai;
    return `Спросить у ${aiEng.label}...`;
  }
  return 'Поиск или адрес сайта…';
}
function searchContent(item) {
  const aiOn = Boolean(item && item.aiMode);
  const ph = searchPlaceholderFor(item);
  return `<div class="search-box${aiOn ? ' is-ai-mode' : ''}"><div class="search-engine-host"></div><div class="search-field"><span class="search-ico">⌕</span><input type="text" class="search-input" placeholder="${esc(ph)}"><button type="button" class="search-ai-btn${aiOn ? ' active' : ''}" title="Режим ИИ" aria-pressed="${aiOn ? 'true' : 'false'}">AI</button></div></div>`;
}

// ---------- Note Unified Inline Checklist Helpers ----------
const NOTE_CHK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';

function buildInlineCheckHtml(text = '', done = false) {
  return `<div class="note-inline-chk${done ? ' is-done' : ''}" data-done="${done ? '1' : '0'}"><button type="button" class="note-ichk-box" contenteditable="false" aria-label="Отметить">${done ? NOTE_CHK_SVG : ''}</button><span class="note-ichk-txt" data-placeholder="Пункт…">${esc(text)}</span><button type="button" class="note-ichk-del" contenteditable="false" title="Удалить пункт">✕</button></div>`;
}

function ensureNoteInlineHtml(item) {
  let html = String(item.html || '').trim();
  if (!html && item.text) {
    html = esc(item.text).replace(/\r?\n/g, '<br>');
  }
  // Migrate legacy .note-chk-row markup into clean .note-inline-chk
  if (html && html.includes('note-chk-row')) {
    const tmp = document.createElement('div');
    tmp.innerHTML = html;
    tmp.querySelectorAll('.note-chk-row').forEach((row) => {
      const cb = row.querySelector('input[type="checkbox"]');
      const txt = (row.querySelector('.note-chk-txt')?.textContent || row.textContent || '').trim();
      const done = !!(cb && cb.checked) || row.classList.contains('done');
      row.outerHTML = buildInlineCheckHtml(txt, done);
    });
    html = tmp.innerHTML.trim();
  }
  // Migrate legacy side-panel item.checks array into inline checklist rows
  if (Array.isArray(item.checks) && item.checks.length) {
    const rowsHtml = item.checks.map((c) => buildInlineCheckHtml(c.text || '', !!c.done)).join('');
    html = html ? `${html}${rowsHtml}` : rowsHtml;
    item.checks = [];
  }
  item.html = html;
  return html;
}

function noteToMarkdown(editorEl) {
  const lines = [];
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent || '';
      if (t) lines.push(t);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.classList.contains('note-inline-chk')) {
      const done = node.dataset.done === '1' || node.classList.contains('is-done');
      const txt = (node.querySelector('.note-ichk-txt')?.textContent || '').trim();
      lines.push(`- [${done ? 'x' : ' '}] ${txt}`);
      return;
    }
    const tag = node.tagName;
    if (tag === 'BR') { lines.push(''); return; }
    if (tag === 'H2') { lines.push(`## ${(node.textContent || '').trim()}`); return; }
    if (tag === 'BLOCKQUOTE') { lines.push(`> ${(node.textContent || '').trim()}`); return; }
    if (tag === 'UL') {
      node.querySelectorAll(':scope > li').forEach((li) => lines.push(`- ${(li.textContent || '').trim()}`));
      return;
    }
    const hasInlineChk = node.querySelector('.note-inline-chk');
    if (hasInlineChk) {
      node.childNodes.forEach(walk);
    } else {
      const t = (node.innerText || node.textContent || '').trimEnd();
      lines.push(t);
    }
  };
  editorEl.childNodes.forEach(walk);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ---------- Kanban (YouGile-style Studio Board) ----------
const KB_DEFAULT_COLS = [
  { id: 'backlog', name: 'Backlog', color: '#6E88B8' },
  { id: 'progress', name: 'В работе', color: '#5A9E4B' },
  { id: 'review', name: 'Ревью', color: '#8B6CC4' },
  { id: 'done', name: 'Завершено', color: '#7D8590' },
];
const KB_COL_COLORS = ['#6E88B8', '#5A9E4B', '#8B6CC4', '#D97B4B', '#D95F8C', '#38A3A5', '#7D8590'];
const KB_PRIO_META = {
  critical: { label: 'critical', color: '#D94B4B', next: 'major' },
  major: { label: 'major', color: '#D95F8C', next: 'normal' },
  normal: { label: 'normal', color: '#5A9E4B', next: 'low' },
  low: { label: 'low', color: '#8A94A6', next: 'critical' },
};
const KB_TAG_PRESETS = [
  { name: 'Backend', color: '#5B8DEF' },
  { name: 'Frontend', color: '#5A9E4B' },
  { name: 'Design', color: '#D95F8C' },
  { name: 'Research', color: '#38A3A5' },
  { name: 'Bug', color: '#D94B4B' },
  { name: 'Other', color: '#8E96A4' },
];
function kbTagColor(name) {
  const preset = KB_TAG_PRESETS.find((x) => x.name.toLowerCase() === String(name || '').toLowerCase());
  if (preset) return preset.color;
  let hash = 0;
  for (const ch of String(name || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return KB_COL_COLORS[hash % KB_COL_COLORS.length];
}
function ensureKanbanSchema(item) {
  if (!Array.isArray(item.columns) || !item.columns.length) {
    item.columns = KB_DEFAULT_COLS.map((c) => ({ ...c }));
  }
  if (!Array.isArray(item.tasks)) item.tasks = [];
  const legacyColMap = { 0: item.columns[0].id, 1: (item.columns[1] || item.columns[0]).id, 2: item.columns[item.columns.length - 1].id };
  const legacyPrioMap = { high: 'critical', med: 'major', none: 'normal', low: 'low' };
  const validColIds = new Set(item.columns.map((c) => c.id));
  for (const t of item.tasks) {
    if (typeof t.col === 'number') t.col = legacyColMap[t.col] || item.columns[0].id;
    if (!validColIds.has(t.col)) t.col = item.columns[0].id;
    if (legacyPrioMap[t.prio]) t.prio = legacyPrioMap[t.prio];
    if (!KB_PRIO_META[t.prio]) t.prio = 'normal';
    if (!Array.isArray(t.tags)) t.tags = [];
    if (!Array.isArray(t.subtasks)) t.subtasks = [];
    if (typeof t.done !== 'boolean') t.done = t.col === item.columns[item.columns.length - 1].id;
  }
}
function fmtKbDate(dateStr) {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return null;
  const y = Number(parts[0]), m = Number(parts[1]) - 1, d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(y, m, d);
  const now = new Date();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return {
    text: `${d} ${MON_GEN[m] || ''}`.trim(),
    overdue: dt.getTime() < today0,
    today: dt.getTime() === today0,
  };
}
function kanbanContent(item, expanded = false) {
  ensureKanbanSchema(item);
  const tasks = item.tasks;
  const cols = item.columns;
  const lastColId = cols[cols.length - 1]?.id;
  if (!item._activeColId || !cols.some((c) => c.id === item._activeColId)) {
    item._activeColId = cols[0].id;
  }
  const activeColId = item._activeColId;

  const tabsHtml = !expanded ? `<div class="kb-tabs" role="tablist">${cols.map((col) => {
    const cnt = tasks.filter((t) => t.col === col.id).length;
    const isAct = col.id === activeColId;
    return `<button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" class="kb-tab${isAct ? ' active' : ''}" data-col="${esc(col.id)}" style="--col-accent:${esc(col.color || '#6E88B8')}"><span class="kb-tab-dot"></span><span class="kb-tab-lbl">${esc(col.name)}</span><b class="kb-tab-cnt">${cnt}</b></button>`;
  }).join('')}</div>` : '';

  const colHtml = cols.map((col) => {
    const colTasks = tasks.filter((t) => t.col === col.id);
    const isAct = col.id === activeColId;
    const rows = colTasks.map((t) => {
      const pm = KB_PRIO_META[t.prio] || KB_PRIO_META.normal;
      const due = fmtKbDate(t.due);
      const isDone = !!t.done || col.id === lastColId;
      const subTotal = t.subtasks.length;
      const subDone = t.subtasks.filter((s) => s.done).length;
      const subPct = subTotal ? Math.round((subDone / subTotal) * 100) : 0;
      const tagsHtml = t.tags.map((tg) => `<span class="kb-pill kb-tag" style="--pill-c:${kbTagColor(tg)}">${esc(tg)}</span>`).join('');
      const dueHtml = due ? `<span class="kb-pill kb-due${due.overdue && !isDone ? ' overdue' : due.today && !isDone ? ' today' : ''}">◷ ${esc(due.text)}</span>` : '';
      const subHtml = subTotal ? `<div class="kb-subbar"><div class="kb-subbar-track"><div class="kb-subbar-fill" style="width:${subPct}%"></div></div><span>${subDone}/${subTotal}</span></div>` : '';
      return `<div class="kanban-task${isDone ? ' is-done' : ''}" draggable="true" data-tid="${esc(t.id)}" data-prio="${esc(t.prio)}" data-tags="${esc(t.tags.join('|'))}">
        <div class="kb-card-top">
          <button type="button" class="kb-done-chk${isDone ? ' on' : ''}" title="Отметить выполненной">${isDone ? '✓' : ''}</button>
          <span class="kb-title">${esc(t.title)}</span>
          <div class="kb-acts">
            <button type="button" class="kanban-edit" title="Открыть карточку">✎</button>
            <button type="button" class="kanban-del" title="Удалить">✕</button>
          </div>
        </div>
        <div class="kb-badges">
          ${dueHtml}
          <button type="button" class="kb-pill kb-prio-pill" style="--pill-c:${pm.color}" title="Сменить приоритет">${pm.label}</button>
          ${tagsHtml}
        </div>
        ${subHtml}
      </div>`;
    }).join('');
    return `<div class="kanban-col${isAct ? ' is-tab-active' : ''}" data-col="${esc(col.id)}" style="--col-accent:${esc(col.color || '#6E88B8')}">
      <div class="kanban-col-bar"></div>
      <div class="kanban-col-title">
        <span class="kb-col-name">${esc(col.name)}</span>
        <div class="kb-col-right">
          <b>${colTasks.length}</b>
          <button type="button" class="kb-col-menu-btn" data-col="${esc(col.id)}" title="Действия с колонкой" aria-label="Действия с колонкой">•••</button>
        </div>
      </div>
      <input type="text" class="kanban-add" placeholder="+ Добавить задачу" data-col="${esc(col.id)}">
      <div class="kanban-tasks">${rows || '<div class="kb-col-empty">Пусто</div>'}</div>
    </div>`;
  }).join('');

  const addColBtn = expanded ? `<button type="button" class="kb-add-col-btn">+ Создать колонку</button>` : '';
  const head = expanded ? '' : `<div class="wg-head">${titleOf(item)}<span class="wg-badge">${tasks.length}</span></div>`;
  return `${head}${tabsHtml}<div class="kanban-board${expanded ? ' is-expanded' : ''}">${colHtml}${addColBtn}</div>`;
}

function openKanbanTaskModal(item, task) {
  ensureKanbanSchema(item);
  closeDialog();
  const back = document.createElement('div');
  back.className = 'dialog-back';
  const box = document.createElement('div');
  box.className = 'dialog kb-task-modal';

  const draft = {
    title: task.title || '',
    col: task.col,
    prio: task.prio || 'normal',
    due: task.due || '',
    notes: task.notes || '',
    tags: Array.isArray(task.tags) ? task.tags.slice() : [],
    subtasks: Array.isArray(task.subtasks) ? task.subtasks.map((s) => ({ ...s })) : [],
  };

  const renderModal = () => {
    const colOpts = item.columns.map((c) => `<option value="${esc(c.id)}"${c.id === draft.col ? ' selected' : ''}>${esc(c.name)}</option>`).join('');
    const prioBtns = Object.entries(KB_PRIO_META).map(([k, m]) =>
      `<button type="button" class="kb-m-prio${draft.prio === k ? ' active' : ''}" data-p="${k}" style="--pill-c:${m.color}">${m.label}</button>`
    ).join('');
    const allTagNames = Array.from(new Set([...KB_TAG_PRESETS.map((x) => x.name), ...draft.tags]));
    const tagBtns = allTagNames.map((tn) =>
      `<button type="button" class="kb-m-tag${draft.tags.includes(tn) ? ' active' : ''}" data-tg="${esc(tn)}" style="--pill-c:${kbTagColor(tn)}">${esc(tn)}</button>`
    ).join('');
    const subRows = draft.subtasks.map((s, i) => `
      <div class="kb-m-sub-row${s.done ? ' done' : ''}" data-si="${i}">
        <button type="button" class="note-chk-box${s.done ? ' on' : ''}">${s.done ? '✓' : ''}</button>
        <input type="text" class="kb-m-sub-inp" value="${esc(s.text)}">
        <button type="button" class="kb-m-sub-del" title="Удалить">✕</button>
      </div>`).join('');

    box.innerHTML = `
      <div class="dialog-head">
        <div class="dialog-head-left">
          <span class="dialog-ico">${widgetIcon('kanban')}</span>
          <div><strong>Карточка задачи</strong><div class="settings-sub">Приоритет, теги, дедлайн и подзадачи</div></div>
        </div>
        <button type="button" class="mp-close kb-m-close" title="Закрыть">✕</button>
      </div>
      <div class="dialog-body kb-m-body">
        <div class="dialog-row">
          <span class="dialog-lbl">Название задачи</span>
          <input type="text" class="kb-m-title" value="${esc(draft.title)}" placeholder="Что нужно сделать?">
        </div>
        <div class="kb-m-two">
          <div class="dialog-row">
            <span class="dialog-lbl">Колонка</span>
            <select class="kb-m-col">${colOpts}</select>
          </div>
          <div class="dialog-row">
            <span class="dialog-lbl">Дедлайн</span>
            <input type="date" class="kb-m-due" value="${esc(draft.due)}">
          </div>
        </div>
        <div class="dialog-row">
          <span class="dialog-lbl">Приоритет</span>
          <div class="kb-m-pills">${prioBtns}</div>
        </div>
        <div class="dialog-row">
          <span class="dialog-lbl">Теги</span>
          <div class="kb-m-pills">${tagBtns}</div>
          <input type="text" class="kb-m-custom-tag" placeholder="+ Свой тег и Enter…">
        </div>
        <div class="dialog-row">
          <span class="dialog-lbl">Подзадачи (${draft.subtasks.filter((s) => s.done).length}/${draft.subtasks.length})</span>
          <div class="kb-m-subs">${subRows}</div>
          <input type="text" class="kb-m-new-sub" placeholder="+ Добавить подзадачу и Enter…">
        </div>
        <div class="dialog-row">
          <span class="dialog-lbl">Описание</span>
          <textarea class="kb-m-notes" rows="3" placeholder="Детали, ссылки, заметки…">${esc(draft.notes)}</textarea>
        </div>
      </div>
      <div class="dialog-actions">
        <button type="button" class="ghost danger kb-m-del-task">Удалить</button>
        <div style="margin-left:auto;display:flex;gap:8px">
          <button type="button" class="ghost kb-m-cancel">Отмена</button>
          <button type="button" class="primary kb-m-save">Сохранить</button>
        </div>
      </div>`;

    box.querySelector('.kb-m-title').addEventListener('input', (e) => { draft.title = e.target.value; });
    box.querySelector('.kb-m-col').addEventListener('change', (e) => { draft.col = e.target.value; });
    box.querySelector('.kb-m-due').addEventListener('change', (e) => { draft.due = e.target.value; });
    box.querySelector('.kb-m-notes').addEventListener('input', (e) => { draft.notes = e.target.value; });

    box.querySelectorAll('.kb-m-prio').forEach((b) => b.addEventListener('click', () => {
      draft.prio = b.dataset.p;
      renderModal();
    }));
    box.querySelectorAll('.kb-m-tag').forEach((b) => b.addEventListener('click', () => {
      const tg = b.dataset.tg;
      if (draft.tags.includes(tg)) draft.tags = draft.tags.filter((x) => x !== tg);
      else draft.tags.push(tg);
      renderModal();
    }));
    const customTagInp = box.querySelector('.kb-m-custom-tag');
    customTagInp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const v = customTagInp.value.trim();
      if (v && !draft.tags.includes(v)) { draft.tags.push(v); renderModal(); }
    });

    box.querySelectorAll('.kb-m-sub-row').forEach((row) => {
      const idx = +row.dataset.si;
      row.querySelector('.note-chk-box').addEventListener('click', () => {
        draft.subtasks[idx].done = !draft.subtasks[idx].done;
        renderModal();
      });
      row.querySelector('.kb-m-sub-inp').addEventListener('input', (e) => {
        draft.subtasks[idx].text = e.target.value;
      });
      row.querySelector('.kb-m-sub-del').addEventListener('click', () => {
        draft.subtasks.splice(idx, 1);
        renderModal();
      });
    });
    const newSubInp = box.querySelector('.kb-m-new-sub');
    newSubInp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const v = newSubInp.value.trim();
      if (v) {
        draft.subtasks.push({ id: uid(), text: v, done: false });
        renderModal();
        box.querySelector('.kb-m-new-sub')?.focus();
      }
    });

    box.querySelector('.kb-m-save').onclick = () => {
      const cleanTitle = draft.title.trim();
      if (!cleanTitle) { toast('Введи название задачи'); return; }
      pushUndo();
      task.title = cleanTitle;
      task.col = draft.col;
      task.prio = draft.prio;
      task.due = draft.due;
      task.notes = draft.notes;
      task.tags = draft.tags;
      task.subtasks = draft.subtasks.filter((s) => s.text.trim());
      const lastColId = item.columns[item.columns.length - 1]?.id;
      task.done = task.col === lastColId;
      saveOnly();
      closeDialog();
      rerenderCard(item);
    };
    box.querySelector('.kb-m-del-task').onclick = () => {
      pushUndo();
      item.tasks = item.tasks.filter((t) => t.id !== task.id);
      saveOnly();
      closeDialog();
      rerenderCard(item);
      toast('Задача удалена');
    };
    box.querySelector('.kb-m-close').onclick = closeDialog;
    box.querySelector('.kb-m-cancel').onclick = closeDialog;
  };

  renderModal();
  back.appendChild(box);
  document.body.appendChild(back);
  dialogEl = back;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  box.querySelector('.kb-m-title')?.focus();
}

// ---------- Minifolder (Dense Adaptive Quick Links + Emoji/Favicon Icons) ----------
const BOOKMARK_EMOJI_PRESETS = [
  '🌐', '⭐', '🔥', '💼', '📚', '🎵', '🎬', '🎮',
  '💬', '🤖', '🛠️', '🎨', '📰', '🛒', '📌', '⚡',
];

function sliceGraphemes(raw, max = 2) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const seg = new Intl.Segmenter('ru', { granularity: 'grapheme' });
    return Array.from(seg.segment(s), (x) => x.segment).slice(0, max).join('');
  }
  return Array.from(s).slice(0, max).join('');
}

function extractDomain(rawUrl) {
  const cleaned = safeUrl(rawUrl);
  if (!cleaned) return '';
  try {
    const u = new URL(cleaned);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.replace(/^www\./i, '');
  } catch (_) {
    return '';
  }
}

function faviconUrlFor(rawUrl) {
  const host = extractDomain(rawUrl);
  if (!host) return '';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}

const BOOKMARK_GLOBE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';

function bookmarkFallbackHtml(b) {
  if (b?.iconId || resolveBrandId(b)) return serviceIconSvg(b);
  const raw = String(b?.label || extractDomain(b?.url) || '').trim();
  const match = raw.match(/[\p{L}\p{N}]/u);
  if (match) {
    return `<span class="mf-fallback-letter" aria-hidden="true">${esc(match[0].toUpperCase())}</span>`;
  }
  return BOOKMARK_GLOBE_SVG;
}

function renderBookmarkIcon(b) {
  const customGlyph = sliceGraphemes(b?.icon, 2);
  if (b?.iconMode === 'custom' && customGlyph) {
    return `<span class="mf-glyph" aria-hidden="true">${esc(customGlyph)}</span>`;
  }
  if (b?.iconMode === 'auto') {
    const fav = faviconUrlFor(b.url);
    if (fav) {
      return `<img class="mf-fav-img" src="${esc(fav)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="mf-fav-fallback" hidden>${bookmarkFallbackHtml(b)}</span>`;
    }
    return `<span class="mf-fav-fallback">${bookmarkFallbackHtml(b)}</span>`;
  }
  // Catalog presets with built-in monochrome SVG brand icons
  if (b?.iconId || resolveBrandId(b)) return serviceIconSvg(b);
  // Legacy custom glyph
  if (customGlyph) {
    return `<span class="mf-glyph" aria-hidden="true">${esc(customGlyph)}</span>`;
  }
  // Any other site without explicit iconMode: auto-load favicon with clean theme fallback
  const fav = faviconUrlFor(b?.url);
  if (fav) {
    return `<img class="mf-fav-img" src="${esc(fav)}" alt="" loading="lazy" referrerpolicy="no-referrer"><span class="mf-fav-fallback" hidden>${bookmarkFallbackHtml(b)}</span>`;
  }
  return `<span class="mf-fav-fallback">${bookmarkFallbackHtml(b)}</span>`;
}

function wireFaviconFallbacks(root) {
  root.querySelectorAll('.mf-fav-img').forEach((img) => {
    const showFallback = () => {
      img.hidden = true;
      const fb = img.nextElementSibling;
      if (fb && fb.classList.contains('mf-fav-fallback')) fb.hidden = false;
    };
    img.addEventListener('error', showFallback, { once: true });
    img.addEventListener('load', () => {
      if (img.naturalWidth <= 1 || img.naturalHeight <= 1) showFallback();
    }, { once: true });
    if (img.complete && (img.naturalWidth <= 1 || img.naturalHeight <= 1)) showFallback();
  });
}

function minifolderContent(item) {
  const bookmarks = Array.isArray(item.bookmarks) ? item.bookmarks : [];
  if (!bookmarks.length) {
    return `<div class="minifolder-empty">
      <button type="button" class="minifolder-empty-btn" title="Добавить ссылки из каталога">+ Добавить ссылки</button>
      <span class="minifolder-empty-hint">или ПКМ для управления</span>
    </div>`;
  }
  const marks = bookmarks.map((b, i) => `<a class="minifolder-mark" href="${esc(safeUrl(b.url) || '#')}" target="_blank" rel="noopener" data-i="${i}" title="${esc(b.label || 'Ссылка')}" style="--sc:${esc(safeColor(b.color, '#60a5fa'))}">
    <span class="mf-ico">${renderBookmarkIcon(b)}</span><span class="mf-lbl">${esc(b.label || 'Ссылка')}</span></a>`).join('');
  return `<div class="minifolder-marks">${marks}</div>`;
}

// ---------- Mood Tracker (Zero-clipping grid + sleek level pills) ----------
const todayStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MOODS = [
  { level: 1, emoji: '😣', label: 'Тяжело', color: '#e05252' },
  { level: 2, emoji: '😕', label: 'Устал', color: '#e68a3e' },
  { level: 3, emoji: '😐', label: 'Норм', color: '#d9b236' },
  { level: 4, emoji: '🙂', label: 'Хорошо', color: '#48b06a' },
  { level: 5, emoji: '😄', label: 'Отлично', color: '#2bb0a6' },
];
function moodStats(moods, viewYear, viewMonth) {
  const now = new Date();
  const y = Number.isInteger(viewYear) ? viewYear : now.getFullYear();
  const m = Number.isInteger(viewMonth) ? viewMonth : now.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const counts = [0, 0, 0, 0, 0];
  let sum = 0, logged = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const v = moods[key] || 0;
    if (v >= 1 && v <= 5) {
      sum += v;
      logged++;
      counts[v - 1]++;
    }
  }
  const avg = logged ? sum / logged : 0;

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    if (!moods[todayStr(d)]) break;
    streak++;
  }
  return { avg, logged, daysInMonth, streak, counts };
}

function buildMoodTrendSvg(moods, viewY, viewM) {
  const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
  const pts = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${viewY}-${String(viewM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const v = moods[key] || 0;
    if (v >= 1 && v <= 5) pts.push({ d, v });
  }
  if (pts.length < 2) {
    return `<div class="mood-trend-empty">Отметь минимум 2 дня в этом месяце, чтобы увидеть кривую настроения</div>`;
  }
  const w = 280, h = 74, pl = 8, pr = 8, pt = 10, pb = 14;
  const cw = w - pl - pr, ch = h - pt - pb;
  const coords = pts.map((p) => ({
    x: pl + ((p.d - 1) / Math.max(1, daysInMonth - 1)) * cw,
    y: pt + (1 - (p.v - 1) / 4) * ch,
    v: p.v,
    d: p.d,
  }));
  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const dots = coords.map((c) => {
    const mo = MOODS[c.v - 1];
    return `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.2" fill="${mo.color}" stroke="var(--surface)" stroke-width="1.2"><title>${c.d} число — ${mo.label}</title></circle>`;
  }).join('');
  return `<svg class="mood-trend-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <line x1="${pl}" y1="${pt}" x2="${pl + cw}" y2="${pt}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3" opacity="0.5"/>
    <line x1="${pl}" y1="${pt + ch / 2}" x2="${pl + cw}" y2="${pt + ch / 2}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3" opacity="0.5"/>
    <line x1="${pl}" y1="${pt + ch}" x2="${pl + cw}" y2="${pt + ch}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2 3" opacity="0.5"/>
    <polyline points="${poly}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
    ${dots}
  </svg>`;
}

function renderExpandedMood(item, now, today, viewY, viewM) {
  if (!item.moodNotes || typeof item.moodNotes !== 'object') item.moodNotes = {};
  const curY = now.getFullYear(), curM = now.getMonth();
  const isCurrentMonth = viewY === curY && viewM === curM;
  const viewMode = item._expView === 'year' ? 'year' : 'month';
  const activeDate = item._selDate || today;
  const activeMood = item.moods[activeDate] || 0;
  const activeNote = item.moodNotes[activeDate] || '';
  const moodOf = (lvl) => MOODS.find((x) => x.level === lvl) || null;

  const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
  const offset = (new Date(viewY, viewM, 1).getDay() + 6) % 7;
  const stats = moodStats(item.moods, viewY, viewM);

  // Format selected date nicely
  const [sy, sm, sd] = activeDate.split('-').map(Number);
  const selObj = new Date(sy || curY, (sm || curM + 1) - 1, sd || now.getDate());
  const dowFull = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'][selObj.getDay()];
  const selTitle = `${dowFull}, ${selObj.getDate()} ${MONTH_GEN_RU[selObj.getMonth()]} ${selObj.getFullYear()}`;

  let mainCanvas = '';
  if (viewMode === 'month') {
    const wkHead = WEEKDAYS_RU.map((w, i) =>
      `<span class="mood-exp-wk${i >= 5 ? ' is-wknd' : ''}">${w}</span>`
    ).join('');
    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<div class="mood-exp-cell empty"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewY}-${String(viewM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const mo = moodOf(item.moods[key] || 0);
      const hasNote = Boolean((item.moodNotes[key] || '').trim());
      const isToday = key === today;
      const isSel = key === activeDate;
      const isFuture = key > today;
      const cls = ['mood-exp-cell', isToday ? 'today' : '', isSel ? 'selected' : '', mo ? 'has-mood' : '', isFuture ? 'is-future' : ''].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-date="${key}"${mo ? ` style="--mc:${mo.color}"` : ''}>
        <span class="mood-exp-dnum">${d}</span>
        <span class="mood-exp-demoji">${mo ? mo.emoji : ''}</span>
        ${hasNote ? '<span class="mood-exp-ndot" title="Есть заметка"></span>' : ''}
      </button>`;
    }
    mainCanvas = `<div class="mood-exp-wk-row">${wkHead}</div>
      <div class="mood-exp-grid">${cells}</div>`;
  } else {
    // Year-in-Pixels 12-month heatmap
    const rows = MONTH_SHORT_RU.map((mLbl, mi) => {
      const dim = new Date(viewY, mi + 1, 0).getDate();
      let dots = '';
      for (let d = 1; d <= 31; d++) {
        if (d > dim) {
          dots += '<span class="mood-yp-px empty"></span>';
          continue;
        }
        const key = `${viewY}-${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const mo = moodOf(item.moods[key] || 0);
        const isToday = key === today;
        const tip = `${String(d).padStart(2, '0')}.${String(mi + 1).padStart(2, '0')}.${viewY}${mo ? ` — ${mo.emoji} ${mo.label}` : ''}`;
        dots += `<button type="button" class="mood-yp-px${mo ? ' has-mood' : ''}${isToday ? ' today' : ''}" data-date="${key}" data-jump-month="${mi}" title="${esc(tip)}"${mo ? ` style="--mc:${mo.color}"` : ''}></button>`;
      }
      return `<div class="mood-yp-row">
        <button type="button" class="mood-yp-mlbl${mi === viewM ? ' active' : ''}" data-jump-month="${mi}">${mLbl}</button>
        <div class="mood-yp-pixels">${dots}</div>
      </div>`;
    }).join('');
    mainCanvas = `<div class="mood-yp-wrap">${rows}</div>`;
  }

  const pickerBtns = MOODS.map((mo) =>
    `<button type="button" class="mood-exp-pick${activeMood === mo.level ? ' active' : ''}" data-mood="${mo.level}" style="--mood-color:${mo.color}">
      <span class="mood-exp-pick-em">${mo.emoji}</span>
      <span class="mood-exp-pick-lbl">${mo.label}</span>
    </button>`
  ).join('');

  const breakdownRows = [...MOODS].reverse().map((mo) => {
    const cnt = stats.counts[mo.level - 1] || 0;
    const pct = stats.logged ? Math.round((cnt / stats.logged) * 100) : 0;
    return `<div class="mood-bd-row">
      <span class="mood-bd-em">${mo.emoji}</span>
      <span class="mood-bd-lbl">${mo.label}</span>
      <div class="mood-bd-track"><span class="mood-bd-fill" style="width:${pct}%;background:${mo.color}"></span></div>
      <span class="mood-bd-val">${cnt}</span>
    </div>`;
  }).join('');

  const headerTitle = viewMode === 'year' ? `${viewY} год` : `${MONTH_FULL_RU[viewM]} ${viewY}`;

  return `<div class="mood-exp-studio">
    <div class="mood-exp-left">
      <div class="mood-exp-bar">
        <div class="mood-exp-nav">
          <button type="button" class="mood-nav-btn" data-mnav="${viewMode === 'year' ? '-12' : '-1'}" title="Назад">‹</button>
          <span class="mood-exp-title">${esc(headerTitle)}</span>
          <button type="button" class="mood-nav-btn" data-mnav="${viewMode === 'year' ? '12' : '1'}" title="Вперёд">›</button>
          ${!isCurrentMonth ? '<button type="button" class="mood-exp-today" data-mnav="0">Сегодня</button>' : ''}
        </div>
        <div class="mood-exp-seg" role="tablist">
          <button type="button" class="mood-exp-tab${viewMode === 'month' ? ' active' : ''}" data-mview="month">Месяц</button>
          <button type="button" class="mood-exp-tab${viewMode === 'year' ? ' active' : ''}" data-mview="year">Год</button>
        </div>
      </div>
      ${mainCanvas}
    </div>
    <aside class="mood-exp-right">
      <div class="mood-exp-panel">
        <div class="mood-exp-phead">
          <span class="mood-exp-date">${esc(selTitle)}</span>
          ${activeMood ? '<button type="button" class="mood-clear-btn" title="Сбросить отметку">✕</button>' : ''}
        </div>
        <div class="mood-exp-picks">${pickerBtns}</div>
        <textarea class="mood-exp-note" rows="2" maxlength="240" placeholder="Короткая заметка о дне…">${esc(activeNote)}</textarea>
      </div>

      <div class="mood-exp-kpis">
        <div class="mood-exp-kpi"><span>Среднее</span><b>${stats.avg.toFixed(1)}</b></div>
        <div class="mood-exp-kpi"><span>Отмечено</span><b>${stats.logged}/${stats.daysInMonth}</b></div>
        <div class="mood-exp-kpi"><span>Серия</span><b>${stats.streak} д.</b></div>
      </div>

      <div class="mood-exp-panel">
        <div class="mood-exp-phead"><span>Динамика за ${esc(MONTH_FULL_RU[viewM].toLowerCase())}</span></div>
        ${buildMoodTrendSvg(item.moods, viewY, viewM)}
        <div class="mood-bd-list">${breakdownRows}</div>
      </div>
    </aside>
  </div>`;
}

function moodTrackerContent(item, expanded = false) {
  if (!item.moods || typeof item.moods !== 'object') item.moods = {};
  const now = new Date();
  const today = todayStr(now);
  const curY = now.getFullYear();
  const curM = now.getMonth();

  const viewY = Number.isInteger(item._viewYear) ? item._viewYear : curY;
  const viewM = Number.isInteger(item._viewMonth) ? item._viewMonth : curM;

  if (expanded) {
    return renderExpandedMood(item, now, today, viewY, viewM);
  }

  const isCurrentMonth = viewY === curY && viewM === curM;
  const activeDate = item._selDate || today;
  const activeMood = item.moods[activeDate] || 0;

  const btns = MOODS.map((mo) =>
    `<button type="button" class="mood-btn${activeMood === mo.level ? ' active' : ''}" data-mood="${mo.level}" style="--mood-color:${mo.color}" title="${mo.label}${activeMood === mo.level ? ' (нажми ещё раз, чтобы сбросить)' : ''}" aria-label="${mo.label}"><span class="mood-emoji" aria-hidden="true">${mo.emoji}</span></button>`
  ).join('');

  const clearBtn = activeMood
    ? `<button type="button" class="mood-clear-btn" title="Сбросить отметку за ${activeDate === today ? 'сегодня' : activeDate.slice(5).split('-').reverse().join('.')}" aria-label="Сбросить отметку">✕</button>`
    : '';

  const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
  const offset = (new Date(viewY, viewM, 1).getDay() + 6) % 7;
  const moodOf = (lvl) => MOODS.find((x) => x.level === lvl) || null;

  const wkHead = WEEKDAYS_RU.map((w, i) =>
    `<span class="mood-wk${i >= 5 ? ' is-wknd' : ''}">${w}</span>`
  ).join('');

  let cal = '';
  for (let i = 0; i < offset; i++) cal += '<div class="mood-day empty"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${viewY}-${String(viewM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const mo = moodOf(item.moods[key] || 0);
    const isToday = key === today;
    const isSel = key === activeDate;
    const isFuture = key > today;
    const cls = ['mood-day', isToday ? 'today' : '', isSel ? 'selected' : '', mo ? 'has-mood' : '', isFuture ? 'is-future' : ''].filter(Boolean).join(' ');
    const dtLabel = `${String(d).padStart(2, '0')}.${String(viewM + 1).padStart(2, '0')}.${viewY}`;
    const tip = mo
      ? `${dtLabel} — ${mo.emoji} ${mo.label}${isSel ? ' (клик ещё раз — сбросить)' : ' (клик — выбрать)'}`
      : `${dtLabel} — выбрать день`;
    cal += `<button type="button" class="${cls}" data-date="${key}" title="${esc(tip)}"${mo ? ` style="--mc:${mo.color}"` : ''}><span>${d}</span></button>`;
  }

  const moodRows = Math.max(5, Math.ceil((offset + daysInMonth) / 7));
  const stats = moodStats(item.moods, viewY, viewM);
  const monthLabel = `${MONTH_SHORT_RU[viewM]} ${viewY}`;
  const monthFullLabel = `${MONTH_FULL_RU[viewM]} ${viewY}`;
  const selShort = activeDate === today ? 'Сегодня' : activeDate.slice(5).split('-').reverse().join('.');

  const distSegs = stats.logged > 0
    ? `<div class="mood-dist" title="Распределение настроения за ${esc(MONTH_FULL_RU[viewM])}">${MOODS.map((mo, i) => {
        const c = stats.counts[i];
        if (!c) return '';
        const w = (c / stats.logged) * 100;
        return `<span class="mood-dist-seg" style="width:${w.toFixed(1)}%;background:${mo.color}" title="${mo.label}: ${c} дн."></span>`;
      }).join('')}</div>`
    : '';

  return `<div class="mood-wrap mood-v2 mood-v3">
    <div class="mood-nav">
      <div class="mood-nav-ctrl">
        <button type="button" class="mood-nav-btn" data-mnav="-1" title="Предыдущий месяц" aria-label="Предыдущий месяц">‹</button>
        <button type="button" class="mood-month-btn${isCurrentMonth ? ' is-cur' : ''}" data-mnav="0" title="${isCurrentMonth ? monthFullLabel : 'Вернуться к текущему месяцу'}"><span class="mood-mlbl-full">${esc(monthFullLabel)}</span><span class="mood-mlbl-short">${esc(monthLabel)}</span></button>
        <button type="button" class="mood-nav-btn" data-mnav="1" title="Следующий месяц" aria-label="Следующий месяц">›</button>
      </div>
      <div class="mood-nav-right">
        <span class="mood-sel-pill" title="Выбранная дата">${esc(selShort)}</span>
      </div>
    </div>
    <div class="mood-picker-row">
      <div class="mood-buttons">${btns}</div>
      ${clearBtn}
    </div>
    <div class="mood-wk-row" aria-hidden="true">${wkHead}</div>
    <div class="mood-calendar" style="--mood-rows:${moodRows}">${cal}</div>
    ${distSegs}
    <div class="mood-stats">
      <span>Ср. <b>${stats.avg.toFixed(1)}</b> <em class="mood-logged">(${stats.logged}/${stats.daysInMonth})</em></span>
      <span>Серия <b>${stats.streak} д.</b></span>
    </div>
  </div>`;
}

// ---------- Coin Flip (4 Detailed SVG Skins + Theme Accent Rim + i18n) ----------
const COIN_SKINS = {
  yesno: {
    id: 'yesno',
    name: 'YES / NO (Титан)',
    ru: { heads: 'YES', tails: 'NO' },
    en: { heads: 'YES', tails: 'NO' },
  },
  owl: {
    id: 'owl',
    name: 'Афинская сова (Серебро)',
    ru: { heads: 'Сова', tails: 'Ветвь' },
    en: { heads: 'Owl', tails: 'Branch' },
  },
  memento: {
    id: 'memento',
    name: 'Memento Mori (Оружейный металл)',
    ru: { heads: 'Череп', tails: 'Часы' },
    en: { heads: 'Skull', tails: 'Hourglass' },
  },
  compass: {
    id: 'compass',
    name: 'Компас / Полярная звезда (Титан)',
    ru: { heads: 'Звезда', tails: 'Луна' },
    en: { heads: 'Polaris', tails: 'Crescent' },
  },
};

function getCoinUiLocale() {
  const lang = String(document.documentElement.lang || navigator.language || 'ru').toLowerCase();
  return lang.startsWith('ru') ? 'ru' : 'en';
}

function getCoinLabels(skinId) {
  const skin = COIN_SKINS[skinId] || COIN_SKINS.yesno;
  const loc = getCoinUiLocale();
  return {
    heads: skin[loc].heads,
    tails: skin[loc].tails,
    idle: loc === 'ru' ? 'Бросить' : 'Flip',
    flipping: loc === 'ru' ? 'Бросок…' : 'Flipping…',
    aria: loc === 'ru' ? 'Бросить монету' : 'Flip coin',
  };
}

function renderCoinFaceSvg(skinId, face, uidSuffix) {
  const id = `${skinId}-${face}-${uidSuffix}`;
  if (skinId === 'owl') {
    // Matte antique silver — Athenian Owl (front) / Olive Branch (back)
    const motif = face === 'heads'
      ? `<g fill="none" stroke="#39414c" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M36 42c0-9 6-15 14-15s14 6 14 15v13c0 8-5 15-14 17-9-2-14-9-14-17V42Z" fill="url(#${id}-emb)" stroke="#434c58"/>
          <path d="M38 33l6 4M62 33l-6 4"/>
          <circle cx="44.5" cy="43" r="4.5" fill="#dfe4ea"/>
          <circle cx="55.5" cy="43" r="4.5" fill="#dfe4ea"/>
          <circle cx="44.5" cy="43" r="1.7" fill="#2c333d" stroke="none"/>
          <circle cx="55.5" cy="43" r="1.7" fill="#2c333d" stroke="none"/>
          <path d="M50 46.5l-2.2 4.2h4.4Z" fill="#4b5563" stroke="none"/>
          <path d="M41 56c3 2.5 15 2.5 18 0M43 62c2.5 2 11.5 2 14 0" stroke-opacity="0.7"/>
          <path d="M45 72l-2 4M55 72l2 4"/>
        </g>`
      : `<g fill="none" stroke="#39414c" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M32 68C41 57 52 44 67 31"/>
          <path d="M42 56c-5-2-8-6-7-11 5-1 9 2 10 7" fill="url(#${id}-emb)"/>
          <path d="M51 46c-5-2-8-6-7-11 5-1 9 2 10 7" fill="url(#${id}-emb)"/>
          <path d="M49 52c5 1 9 5 9 10-5 1-9-2-10-7" fill="url(#${id}-emb)"/>
          <path d="M58 42c5 1 9 5 9 10-5 1-9-2-10-7" fill="url(#${id}-emb)"/>
          <circle cx="38" cy="36" r="3" fill="#4b5563" stroke="none"/>
          <path d="M62 63a7 7 0 1 1-6-10 5.4 5.4 0 0 0 6 10Z" fill="#4b5563" stroke="none" opacity="0.75"/>
        </g>`;
    return `<svg class="coin-svg" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-bg" x1="16%" y1="12%" x2="86%" y2="88%">
          <stop offset="0%" stop-color="#f1f4f8"/>
          <stop offset="48%" stop-color="#c3cbd5"/>
          <stop offset="100%" stop-color="#848e9b"/>
        </linearGradient>
        <linearGradient id="${id}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>
          <stop offset="50%" stop-color="#98a2b0"/>
          <stop offset="100%" stop-color="#5a6370"/>
        </linearGradient>
        <linearGradient id="${id}-emb" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#eef2f6"/>
          <stop offset="100%" stop-color="#a8b2be"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#${id}-bg)" stroke="url(#${id}-rim)" stroke-width="3.2"/>
      <circle cx="50" cy="50" r="41" fill="none" stroke="#4d5663" stroke-width="1" stroke-dasharray="2.4 2.4" stroke-opacity="0.65"/>
      <circle cx="50" cy="50" r="38" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-opacity="0.6"/>
      ${motif}
    </svg>`;
  }

  if (skinId === 'memento') {
    // Dark gunmetal — Stylized Skull (front) / Hourglass (back)
    const motif = face === 'heads'
      ? `<g fill="none" stroke="#c8ced8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M33 46c0-10.5 7.6-18 17-18s17 7.5 17 18c0 6.2-2.8 10.6-6.5 13.2V65a3 3 0 0 1-3 3h-15a3 3 0 0 1-3-3v-5.8C35.8 56.6 33 52.2 33 46Z" fill="url(#${id}-emb)"/>
          <circle cx="43.5" cy="46.5" r="4.1" fill="#111317" stroke="#9aa2ae" stroke-width="1.4"/>
          <circle cx="56.5" cy="46.5" r="4.1" fill="#111317" stroke="#9aa2ae" stroke-width="1.4"/>
          <path d="M50 52.5l-2.1 4.2h4.2Z" fill="#111317" stroke="none"/>
          <path d="M45 61.5v6M50 61.5v6M55 61.5v6" stroke-width="1.6" stroke-opacity="0.8"/>
        </g>`
      : `<g fill="none" stroke="#c8ced8" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
          <path d="M36 28h28M36 72h28" stroke-width="2.6"/>
          <path d="M39 28v7c0 6.5 5 11.5 11 15-6 3.5-11 8.5-11 15v7M61 28v7c0 6.5-5 11.5-11 15 6 3.5 11 8.5 11 15v7"/>
          <path d="M43 35h14c-1.2 4.2-4 7-7 9-3-2-5.8-4.8-7-9Z" fill="#9ea6b4" stroke="none" opacity="0.72"/>
          <path d="M42.5 69h15c-1.4-4-4.2-6.5-7.5-8.5-3.3 2-6.1 4.5-7.5 8.5Z" fill="#d0d6e0" stroke="none" opacity="0.85"/>
          <line x1="50" y1="51.5" x2="50" y2="59" stroke="#d0d6e0" stroke-width="1.4" stroke-dasharray="1.5 2"/>
        </g>`;
    return `<svg class="coin-svg" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id="${id}-bg" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#3a3e47"/>
          <stop offset="55%" stop-color="#1f2228"/>
          <stop offset="100%" stop-color="#101216"/>
        </radialGradient>
        <linearGradient id="${id}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#767d8a"/>
          <stop offset="50%" stop-color="#2c3038"/>
          <stop offset="100%" stop-color="#5c6370"/>
        </linearGradient>
        <linearGradient id="${id}-emb" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#353942"/>
          <stop offset="100%" stop-color="#1c1f25"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#${id}-bg)" stroke="url(#${id}-rim)" stroke-width="3.2"/>
      <circle cx="50" cy="50" r="41" fill="none" stroke="#8a92a0" stroke-width="0.9" stroke-dasharray="1.6 3.4" stroke-opacity="0.55"/>
      <circle cx="50" cy="50" r="37.5" fill="none" stroke="#ffffff" stroke-width="0.7" stroke-opacity="0.16"/>
      ${motif}
    </svg>`;
  }

  if (skinId === 'compass') {
    // Brushed titanium — Polaris Compass Rose (front) / Crescent Moon & Stars (back)
    const motif = face === 'heads'
      ? `<g>
          <polygon points="50,21 55.5,44.5 79,50 55.5,55.5 50,79 44.5,55.5 21,50 44.5,44.5" fill="url(#${id}-star)" stroke="#2c3440" stroke-width="1.3" stroke-linejoin="round"/>
          <polygon points="50,32 53.2,46.8 68,50 53.2,53.2 50,68 46.8,53.2 32,50 46.8,46.8" fill="#e9eef4" opacity="0.55" transform="rotate(45 50 50)"/>
          <circle cx="50" cy="50" r="4.2" fill="#2c3440" stroke="#e5ebf2" stroke-width="1.4"/>
          <text x="50" y="17.5" text-anchor="middle" font-family="var(--mono)" font-size="7" font-weight="800" fill="#29313d" letter-spacing="0.06em">N</text>
        </g>`
      : `<g>
          <path d="M57 29a21 21 0 1 0 14 36.5A16.5 16.5 0 1 1 57 29Z" fill="url(#${id}-star)" stroke="#2c3440" stroke-width="1.5" stroke-linejoin="round"/>
          <polygon points="64,34 65.8,38.2 70,40 65.8,41.8 64,46 62.2,41.8 58,40 62.2,38.2" fill="#f2f6fa" stroke="#2c3440" stroke-width="0.9"/>
          <circle cx="57" cy="52" r="1.8" fill="#2c3440" opacity="0.75"/>
          <circle cx="67" cy="50" r="1.3" fill="#2c3440" opacity="0.6"/>
        </g>`;
    return `<svg class="coin-svg" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-bg" x1="10%" y1="14%" x2="90%" y2="86%">
          <stop offset="0%" stop-color="#dde3ea"/>
          <stop offset="45%" stop-color="#9aa4b2"/>
          <stop offset="72%" stop-color="#b8c1cd"/>
          <stop offset="100%" stop-color="#606a78"/>
        </linearGradient>
        <linearGradient id="${id}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f7f9fc"/>
          <stop offset="50%" stop-color="#76808f"/>
          <stop offset="100%" stop-color="#3c4450"/>
        </linearGradient>
        <linearGradient id="${id}-star" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#f8fafc"/>
          <stop offset="100%" stop-color="#788392"/>
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#${id}-bg)" stroke="url(#${id}-rim)" stroke-width="3.2"/>
      <circle cx="50" cy="50" r="40.5" fill="none" stroke="#2c3440" stroke-width="1.1" stroke-dasharray="1 3.8" stroke-opacity="0.55"/>
      <circle cx="50" cy="50" r="36.5" fill="none" stroke="#ffffff" stroke-width="0.8" stroke-opacity="0.5"/>
      ${motif}
    </svg>`;
  }

  // Default skin: yesno — Matte Dark Titanium + Engraved YES/NO + Theme-Adaptive Glowing Accent Ring
  const word = face === 'heads' ? 'YES' : 'NO';
  return `<svg class="coin-svg coin-svg-yesno" viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <radialGradient id="${id}-bg" cx="34%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#3c424d"/>
        <stop offset="52%" stop-color="#22262e"/>
        <stop offset="100%" stop-color="#13161b"/>
      </radialGradient>
      <linearGradient id="${id}-rim" x1="12%" y1="10%" x2="88%" y2="90%">
        <stop offset="0%" stop-color="#6e7786"/>
        <stop offset="48%" stop-color="#292e38"/>
        <stop offset="100%" stop-color="#545c6a"/>
      </linearGradient>
      <linearGradient id="${id}-txt" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#f6f8fb"/>
        <stop offset="100%" stop-color="#aeb7c4"/>
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="47" fill="url(#${id}-bg)" stroke="url(#${id}-rim)" stroke-width="3.2"/>
    <circle class="coin-accent-glow" cx="50" cy="50" r="42.5" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-opacity="0.34"/>
    <circle class="coin-accent-ring" cx="50" cy="50" r="42.5" fill="none" stroke="var(--accent)" stroke-width="1.5"/>
    <circle cx="50" cy="50" r="37" fill="none" stroke="#ffffff" stroke-width="0.7" stroke-opacity="0.14"/>
    <text x="50" y="51.5" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="${word === 'YES' ? '23' : '25'}" font-weight="800" letter-spacing="0.1em" fill="url(#${id}-txt)">${word}</text>
  </svg>`;
}

function coinFlipContent(item) {
  const skinId = COIN_SKINS[item.skin] ? item.skin : 'yesno';
  const labels = getCoinLabels(skinId);
  const r = item.lastFlip;
  const resultText = r === 'heads' ? labels.heads : (r === 'tails' ? labels.tails : labels.idle);
  const restState = r === 'tails' ? 'tails' : (r === 'heads' ? 'heads' : 'idle');
  const uidSfx = String(item.id || 'c').replace(/[^a-z0-9]/gi, '').slice(-6);
  return `<div class="coin-wrap" data-skin="${esc(skinId)}">
    <div class="coin-stage">
      <button class="coin-flip-btn" type="button" aria-label="${esc(labels.aria)}">
        <span class="coin-3d" data-face="${restState}">
          <span class="coin-face coin-front">${renderCoinFaceSvg(skinId, 'heads', uidSfx)}</span>
          <span class="coin-face coin-back">${renderCoinFaceSvg(skinId, 'tails', uidSfx)}</span>
        </span>
      </button>
      <div class="coin-shadow" aria-hidden="true"></div>
    </div>
    <div class="coin-result">${esc(resultText)}</div>
  </div>`;
}

// ---------- attach widget behaviors ----------
function attachWidgets(card, item, expanded = false) {
  if (item.type === 'weather') { attachWeather(card, item, widgetCtx); return; }
  if (item.type === 'colorpicker') { attachColorPicker(card, item, widgetCtx); return; }
  if (item.type === 'calendar') { attachCalendar(card, item, widgetCtx, expanded); return; }
  if (item.type === 'habits') { attachHabits(card, item, widgetCtx, expanded); return; }
  if (item.type === 'breathing') { attachBreathing(card, item, widgetCtx, expanded); return; }
  if (item.type === 'market') { attachMarket(card, item, widgetCtx, expanded); return; }
  if (item.type === 'pingpong') { attachPingPong(card, item, widgetCtx); return; }
  if (item.type === 'pomodoro') { attachPomodoro(card, item, widgetCtx, expanded); return; }
  if (item.type === 'snippets') { attachSnippets(card, item, widgetCtx, expanded); return; }
  if (item.type === 'ambient') { attachAmbient(card, item, widgetCtx, expanded); return; }
  if (item.type === 'sessions') { attachSessions(card, item, widgetCtx, expanded); return; }
  if (item.type === 'converter') { attachConverter(card, item, widgetCtx); return; }
  if (item.type === 'photo') { attachPhoto(card, item, widgetCtx); return; }
  if (item.type === 'rss') { attachRss(card, item, widgetCtx, expanded); return; }

  if (item.type === 'note') {
    ensureNoteInlineHtml(item);
    const editor = card.querySelector(expanded ? '.note-rich' : '.note-mini-editor');
    const counts = card.querySelector('.note-counts');
    const savedLbl = card.querySelector('.note-saved-lbl');
    if (!editor) return;

    editor.innerHTML = item.html || '';

    const placeCaretEnd = (el) => {
      if (!el) return;
      editor.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    };

    const createInlineCheckRow = (text = '', done = false) => {
      const wrap = document.createElement('div');
      wrap.innerHTML = buildInlineCheckHtml(text, done);
      return wrap.firstElementChild;
    };

    const updateCounts = () => {
      if (!counts) return;
      const allChks = editor.querySelectorAll('.note-inline-chk');
      const doneChks = editor.querySelectorAll('.note-inline-chk.is-done');
      const plain = (editor.innerText || '').replace(/✕/g, ' ').trim();
      const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
      counts.textContent = allChks.length
        ? `Слов: ${words} · Пунктов: ${doneChks.length}/${allChks.length}`
        : `Слов: ${words} · Символов: ${plain.length}`;
    };

    const syncNote = () => {
      // Normalize empty editor so CSS :empty placeholder displays cleanly
      if (!editor.querySelector('.note-inline-chk') && (editor.innerText || '').trim() === '') {
        editor.innerHTML = '';
      }
      item.html = editor.innerHTML;
      item.text = noteToMarkdown(editor);
      updateCounts();
      if (savedLbl) savedLbl.textContent = 'Сохранено';
      saveOnly();
    };

    const insertCheckAtCaret = () => {
      const row = createInlineCheckRow('', false);
      const sel = window.getSelection();
      const anchor = sel && sel.rangeCount ? sel.anchorNode : null;
      const insideEditor = anchor && editor.contains(anchor);
      if (insideEditor) {
        const curEl = anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement;
        const curChk = curEl?.closest('.note-inline-chk');
        if (curChk) {
          curChk.after(row);
        } else {
          let topBlock = curEl;
          while (topBlock && topBlock.parentElement !== editor) topBlock = topBlock.parentElement;
          if (topBlock && topBlock.parentElement === editor) topBlock.after(row);
          else editor.appendChild(row);
        }
      } else {
        editor.appendChild(row);
      }
      syncNote();
      placeCaretEnd(row.querySelector('.note-ichk-txt'));
    };

    updateCounts();

    editor.addEventListener('input', () => {
      if (savedLbl) savedLbl.textContent = 'Печать…';
      syncNote();
    });

    editor.addEventListener('click', (e) => {
      const box = e.target.closest('.note-ichk-box');
      if (box) {
        e.preventDefault();
        e.stopPropagation();
        const row = box.closest('.note-inline-chk');
        if (!row) return;
        const nextDone = !(row.dataset.done === '1' || row.classList.contains('is-done'));
        row.dataset.done = nextDone ? '1' : '0';
        row.classList.toggle('is-done', nextDone);
        box.innerHTML = nextDone ? NOTE_CHK_SVG : '';
        syncNote();
        return;
      }
      const del = e.target.closest('.note-ichk-del');
      if (del) {
        e.preventDefault();
        e.stopPropagation();
        del.closest('.note-inline-chk')?.remove();
        syncNote();
      }
    });

    editor.addEventListener('keydown', (e) => {
      const sel = window.getSelection();
      const anchor = sel && sel.rangeCount ? sel.anchorNode : null;
      const curEl = anchor ? (anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement) : null;
      const curRow = curEl?.closest('.note-inline-chk');
      if (!curRow) return;
      const txtEl = curRow.querySelector('.note-ichk-txt');
      if (e.key === 'Enter') {
        e.preventDefault();
        const val = (txtEl?.textContent || '').trim();
        if (!val) {
          const p = document.createElement('div');
          p.innerHTML = '<br>';
          curRow.replaceWith(p);
          syncNote();
          placeCaretEnd(p);
        } else {
          const nextRow = createInlineCheckRow('', false);
          curRow.after(nextRow);
          syncNote();
          placeCaretEnd(nextRow.querySelector('.note-ichk-txt'));
        }
      } else if (e.key === 'Backspace') {
        const val = (txtEl?.textContent || '').trim();
        if (!val) {
          e.preventDefault();
          const prev = curRow.previousElementSibling;
          curRow.remove();
          syncNote();
          if (prev?.classList.contains('note-inline-chk')) placeCaretEnd(prev.querySelector('.note-ichk-txt'));
          else if (prev) placeCaretEnd(prev);
        }
      }
    });

    if (!expanded) {
      const addBtn = card.querySelector('.note-mini-add-chk');
      addBtn?.addEventListener('mousedown', (e) => e.preventDefault());
      addBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        insertCheckAtCaret();
      });
      return;
    }

    card.querySelectorAll('.note-tb-btn').forEach((btn) => {
      btn.addEventListener('mousedown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        const { cmd, block, insert, act } = btn.dataset;
        if (insert === 'check') {
          insertCheckAtCaret();
          return;
        }
        if (act === 'copy') {
          navigator.clipboard?.writeText(noteToMarkdown(editor)).catch(() => {});
          toast('Заметка скопирована');
          return;
        }
        if (act === 'export') {
          const blob = new Blob([noteToMarkdown(editor)], { type: 'text/markdown;charset=utf-8' });
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = `${(item.label || 'note').replace(/[^\wа-яА-ЯёЁ-]+/g, '_')}.md`;
          a.click();
          URL.revokeObjectURL(a.href);
          toast('Заметка сохранена в .md');
          return;
        }
        editor.focus();
        if (cmd) document.execCommand(cmd, false, null);
        else if (block) document.execCommand('formatBlock', false, block);
        syncNote();
      });
    });
    return;
  }

  if (item.type === 'shortcut') {
    const link = card.querySelector('.shortcut');
    if (link) link.addEventListener('click', (e) => {
      if (editing) { e.preventDefault(); return; }
      if (!safeUrl(item.url)) {
        e.preventDefault();
        openShortcutPresets((preset) => {
          pushUndo();
          Object.assign(item, { label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color });
          commit();
        });
      }
    });
  }

  if (item.type === 'quote') {
    card.querySelector('.quote-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      item.offset = (Number(item.offset) || 0) + 1;
      saveOnly();
      const [text, who] = quoteOfDay(item.offset);
      const q = card.querySelector('.quote-text');
      const by = card.querySelector('.quote-by');
      if (q) q.textContent = text;
      if (by) by.textContent = `— ${who}`;
    });
  }

  if (item.type === 'todo') {
    if (!Array.isArray(item.todos)) item.todos = [];
    const add = card.querySelector('.todo-add');
    add?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const text = add.value.trim();
      if (!text) return;
      pushUndo();
      item.todos.push({ text, done: false });
      saveOnly();
      rerenderCard(item);
      card.querySelector('.todo-add')?.focus();
    });
    card.querySelectorAll('.todo-check-btn').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = btn.closest('.todo-row');
      if (!row) return;
      pushUndo();
      item.todos[+row.dataset.i].done = !item.todos[+row.dataset.i].done;
      saveOnly();
      rerenderCard(item);
    }));
    card.querySelectorAll('.todo-row > span').forEach((sp) => sp.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const row = sp.closest('.todo-row');
      const idx = row ? +row.dataset.i : -1;
      if (idx < 0 || !item.todos[idx]) return;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'todo-edit-inp';
      inp.value = item.todos[idx].text;
      sp.replaceWith(inp);
      inp.focus();
      inp.select();
      let done = false;
      const finish = (apply) => {
        if (done) return;
        done = true;
        if (apply && inp.value.trim()) {
          pushUndo();
          item.todos[idx].text = inp.value.trim();
          saveOnly();
        }
        rerenderCard(item);
      };
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); finish(true); }
        else if (ev.key === 'Escape') { ev.preventDefault(); finish(false); }
      });
      inp.addEventListener('blur', () => finish(true));
    }));
    card.querySelectorAll('.todo-del').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const row = b.closest('.todo-row');
      if (!row) return;
      pushUndo();
      item.todos.splice(+row.dataset.i, 1);
      saveOnly();
      rerenderCard(item);
    }));
  }

  if (item.type === 'calc') {
    const procEl = card.querySelector('.calc-proc');
    const valEl = card.querySelector('.calc-val');
    if (!procEl || !valEl) return;
    let evaluated = false;
    const apply = (res) => {
      item.expr = res.expr;
      item.history = res.history;
      evaluated = !!res.evaluated;
      const live = evaluate(exprToMath(res.expr));
      procEl.textContent = res.history || (res.expr ? res.expr : '—');
      valEl.textContent = res.expr ? (live !== '' ? live : res.expr) : '0';
      saveOnly();
    };
    card.querySelectorAll('.calc-key').forEach((b) => {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        if (b.dataset.k === '=') pushUndo();
        apply(calcKey(item.expr || '', item.history || '', b.dataset.k, evaluated));
        card.focus();
      });
    });
    card.tabIndex = 0;
    card.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      let k = null;
      if (/^[0-9.%]$/.test(e.key)) k = e.key;
      else if (e.key === '+') k = '+';
      else if (e.key === '-') k = '−';
      else if (e.key === '*') k = '×';
      else if (e.key === '/') k = '÷';
      else if (e.key === 'Enter' || e.key === '=') k = '=';
      else if (e.key === 'Backspace') k = '⌫';
      else if (e.key === 'Escape' || e.key === 'Delete') k = 'AC';
      if (!k) return;
      e.preventDefault();
      if (k === '=') pushUndo();
      apply(calcKey(item.expr || '', item.history || '', k, evaluated));
    });
    card.addEventListener('pointerdown', () => card.focus());
  }

  if (item.type === 'search') {
    const box = card.querySelector('.search-box');
    const input = card.querySelector('.search-input');
    const host = card.querySelector('.search-engine-host');
    const aiBtn = card.querySelector('.search-ai-btn');
    if (typeof item.aiMode !== 'boolean') item.aiMode = false;
    if (!item.aiEngine || !AI_ENGINES[item.aiEngine]) item.aiEngine = 'google_ai';
    if (!item.engine || !ENGINES[item.engine]) item.engine = 'google';

    const mountEngineSelect = () => {
      if (!host) return;
      host.innerHTML = '';
      if (item.aiMode) {
        const sel = createGlassSelect({
          title: 'Нейросеть',
          value: AI_ENGINES[item.aiEngine] ? item.aiEngine : 'google_ai',
          options: Object.entries(AI_ENGINES).map(([k, v]) => ({ value: k, label: v.label })),
          onChange: (val) => {
            item.aiEngine = val;
            if (input) input.placeholder = searchPlaceholderFor(item);
            saveOnly();
          },
        });
        host.appendChild(sel);
      } else {
        const sel = createGlassSelect({
          title: 'Поисковик',
          value: ENGINES[item.engine] ? item.engine : 'google',
          options: Object.entries(ENGINES).map(([k, v]) => ({ value: k, label: v.label })),
          onChange: (val) => { item.engine = val; saveOnly(); },
        });
        host.appendChild(sel);
      }
    };

    const syncAiUi = () => {
      box?.classList.toggle('is-ai-mode', Boolean(item.aiMode));
      if (aiBtn) {
        aiBtn.classList.toggle('active', Boolean(item.aiMode));
        aiBtn.setAttribute('aria-pressed', item.aiMode ? 'true' : 'false');
      }
      if (input) input.placeholder = searchPlaceholderFor(item);
      mountEngineSelect();
    };

    syncAiUi();

    aiBtn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    aiBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeUiPopovers();
      item.aiMode = !item.aiMode;
      syncAiUi();
      saveOnly();
      input?.focus();
    });

    const copyPromptToClipboard = async (text) => {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (_) {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (_) {
        return false;
      }
    };

    input?.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      const q = input.value.trim();
      if (!q) return;
      if (item.aiMode) {
        const aiEng = AI_ENGINES[item.aiEngine] || AI_ENGINES.google_ai;
        if (aiEng.supportsQuery) {
          window.open(`${aiEng.url}${encodeURIComponent(q)}`, '_blank', 'noopener');
        } else {
          await copyPromptToClipboard(q);
          window.open(aiEng.url, '_blank', 'noopener');
          toast('Промпт скопирован, вставь через Ctrl+V');
        }
        input.value = '';
        return;
      }
      const engine = ENGINES[item.engine] || ENGINES.google;
      const looksLikeUrl = /^(https?:\/\/)/i.test(q) || (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(q) && !/\s/.test(q));
      const url = looksLikeUrl ? (/^https?:\/\//i.test(q) ? q : `https://${q}`) : engine.url(q);
      window.open(url, '_blank', 'noopener');
      input.value = '';
    });
  }

  if (item.type === 'kanban') {
    ensureKanbanSchema(item);
    const lastColId = item.columns[item.columns.length - 1]?.id;
    let draggedTid = null;

    card.querySelectorAll('.kanban-task').forEach((el) => {
      el.addEventListener('dragstart', (e) => {
        draggedTid = el.dataset.tid;
        el.classList.add('kb-dragging');
        e.dataTransfer.effectAllowed = 'move';
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('kb-dragging');
        draggedTid = null;
      });
      el.addEventListener('click', (e) => {
        if (editing || e.target.closest('button, input')) return;
        const t = item.tasks.find((x) => x.id === el.dataset.tid);
        if (t) openKanbanTaskModal(item, t);
      });
    });

    card.querySelectorAll('.kanban-col').forEach((colEl) => {
      colEl.addEventListener('dragover', (e) => { e.preventDefault(); colEl.classList.add('kb-over'); });
      colEl.addEventListener('dragleave', () => colEl.classList.remove('kb-over'));
      colEl.addEventListener('drop', (e) => {
        e.preventDefault(); colEl.classList.remove('kb-over');
        if (!draggedTid) return;
        const t = item.tasks.find((x) => x.id === draggedTid);
        const targetCol = colEl.dataset.col;
        if (!t || t.col === targetCol) return;
        pushUndo();
        t.col = targetCol;
        t.done = targetCol === lastColId;
        saveOnly();
        rerenderCard(item);
      });
    });

    card.querySelectorAll('.kanban-add').forEach((inp) => inp.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const text = inp.value.trim();
      if (!text) return;
      const colId = inp.dataset.col;
      pushUndo();
      item.tasks.unshift({
        id: uid(),
        title: text,
        col: colId,
        prio: 'normal',
        tags: [],
        due: '',
        notes: '',
        subtasks: [],
        done: colId === lastColId,
      });
      saveOnly();
      rerenderCard(item);
      const root = expanded ? expandEl?.querySelector('.expanded-card') : board.querySelector(`.card[data-id="${item.id}"]`);
      root?.querySelector(`.kanban-add[data-col="${colId}"]`)?.focus();
    }));

    card.querySelectorAll('.kb-done-chk').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = item.tasks.find((x) => x.id === btn.closest('.kanban-task')?.dataset.tid);
      if (!t) return;
      pushUndo();
      t.done = !t.done;
      if (t.done && lastColId) t.col = lastColId;
      else if (!t.done && t.col === lastColId) t.col = item.columns[0].id;
      saveOnly();
      rerenderCard(item);
    }));

    card.querySelectorAll('.kb-prio-pill').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = item.tasks.find((x) => x.id === btn.closest('.kanban-task')?.dataset.tid);
      if (!t) return;
      pushUndo();
      t.prio = (KB_PRIO_META[t.prio] || KB_PRIO_META.normal).next;
      saveOnly();
      rerenderCard(item);
    }));

    card.querySelectorAll('.kanban-edit').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = item.tasks.find((x) => x.id === btn.closest('.kanban-task')?.dataset.tid);
      if (t) openKanbanTaskModal(item, t);
    }));

    card.querySelectorAll('.kanban-del').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      pushUndo();
      item.tasks = item.tasks.filter((t) => t.id !== btn.closest('.kanban-task')?.dataset.tid);
      saveOnly();
      rerenderCard(item);
    }));

    card.querySelector('.kb-add-col-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openRename('Новая колонка', '', (name) => {
        pushUndo();
        const color = KB_COL_COLORS[item.columns.length % KB_COL_COLORS.length];
        item.columns.push({ id: uid(), name, color });
        saveOnly();
        rerenderCard(item);
      });
    });

    // Adaptive tabs mode via ResizeObserver (compact/medium widget => tabs, wide/fullscreen => side-by-side)
    if (card._kbRo) { card._kbRo.disconnect(); card._kbRo = null; }
    if (!expanded) {
      let wasConnected = card.isConnected;
      const syncKbLayout = () => {
        if (card.isConnected) {
          wasConnected = true;
        } else if (wasConnected) {
          if (card._kbRo) { card._kbRo.disconnect(); card._kbRo = null; }
          return;
        } else {
          return;
        }
        const w = card.clientWidth;
        if (!w) return;
        const minWide = item.columns.length * 195 + Math.max(0, item.columns.length - 1) * 10 + 32;
        card.classList.toggle('kb-tabbed', w < minWide);
      };
      const kbRo = new ResizeObserver(syncKbLayout);
      kbRo.observe(card);
      card._kbRo = kbRo;
      requestAnimationFrame(syncKbLayout);

      const kbTabsEl = card.querySelector('.kb-tabs');
      if (kbTabsEl) {
        kbTabsEl.addEventListener('wheel', (e) => {
          if (kbTabsEl.scrollWidth <= kbTabsEl.clientWidth) return;
          if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) && e.deltaY !== 0) {
            e.preventDefault();
            e.stopPropagation();
            kbTabsEl.scrollLeft += e.deltaY;
          }
        }, { passive: false });
      }

      card.querySelectorAll('.kb-tab').forEach((tabBtn) => {
        tabBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const colId = tabBtn.dataset.col;
          if (!colId) return;
          item._activeColId = colId;
          card.querySelectorAll('.kb-tab').forEach((b) => {
            const on = b.dataset.col === colId;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          card.querySelectorAll('.kanban-col').forEach((c) => {
            c.classList.toggle('is-tab-active', c.dataset.col === colId);
          });
          tabBtn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        });
        tabBtn.addEventListener('dragover', (e) => { e.preventDefault(); tabBtn.classList.add('kb-over'); });
        tabBtn.addEventListener('dragleave', () => tabBtn.classList.remove('kb-over'));
        tabBtn.addEventListener('drop', (e) => {
          e.preventDefault();
          tabBtn.classList.remove('kb-over');
          if (!draggedTid) return;
          const t = item.tasks.find((x) => x.id === draggedTid);
          const targetCol = tabBtn.dataset.col;
          if (!t || !targetCol || t.col === targetCol) return;
          pushUndo();
          t.col = targetCol;
          t.done = targetCol === lastColId;
          item._activeColId = targetCol;
          saveOnly();
          rerenderCard(item);
        });
      });
    } else {
      card.classList.remove('kb-tabbed');
    }

    card.querySelectorAll('.kb-col-menu-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const col = item.columns.find((c) => c.id === btn.dataset.col);
        if (!col) return;
        const colTasksCount = item.tasks.filter((t) => t.col === col.id).length;
        const r = btn.getBoundingClientRect();
        showMenu(r.left, r.bottom + 4, [
          {
            label: 'Переименовать',
            icon: CTX_ICONS.rename,
            action: () => openRename('Переименовать колонку', col.name, (n) => {
              pushUndo();
              col.name = n;
              saveOnly();
              rerenderCard(item);
            }),
          },
          {
            label: 'Сменить цвет',
            icon: CTX_ICONS.edit,
            action: () => openDialog(
              `Цвет колонки «${col.name}»`,
              [{ key: 'color', label: 'Цвет акцента', type: 'color' }],
              { color: col.color || '#6E88B8' },
              (out) => {
                pushUndo();
                col.color = safeColor(out.color, col.color || '#6E88B8');
                saveOnly();
                rerenderCard(item);
              },
              widgetIcon('kanban'),
            ),
          },
          {
            label: 'Очистить задачи',
            icon: CTX_ICONS.trash,
            action: () => {
              if (!colTasksCount) {
                toast('В колонке нет задач');
                return;
              }
              pushUndo();
              item.tasks = item.tasks.filter((t) => t.col !== col.id);
              saveOnly();
              rerenderCard(item);
              toast(`Задачи колонки «${col.name}» очищены`);
            },
          },
          ...(item.columns.length > 1 ? [
            { sep: true },
            {
              label: 'Удалить колонку',
              icon: CTX_ICONS.trash,
              danger: true,
              action: () => {
                const doDelete = () => {
                  pushUndo();
                  item.tasks = item.tasks.filter((t) => t.col !== col.id);
                  item.columns = item.columns.filter((c) => c.id !== col.id);
                  if (item._activeColId === col.id) {
                    item._activeColId = item.columns[0]?.id || '';
                  }
                  saveOnly();
                  rerenderCard(item);
                  toast(`Колонка «${col.name}» удалена`);
                };
                if (colTasksCount > 0) {
                  openConfirm(
                    'Удалить колонку?',
                    `В колонке «${col.name}» есть задач: ${colTasksCount}. Удалить колонку вместе с её задачами?`,
                    'Удалить',
                    doDelete,
                  );
                } else {
                  doDelete();
                }
              },
            },
          ] : []),
        ]);
      });
    });
  }

  if (item.type === 'minifolder') {
    if (!Array.isArray(item.bookmarks)) item.bookmarks = [];
    wireFaviconFallbacks(card);

    const marksEl = card.querySelector('.minifolder-marks');
    if (marksEl) {
      const syncMfGrid = () => {
        if (!marksEl.isConnected) {
          if (card._mfRo) { card._mfRo.disconnect(); card._mfRo = null; }
          return;
        }
        const w = marksEl.clientWidth;
        const h = marksEl.clientHeight;
        const n = item.bookmarks.length;
        if (!w || !h || !n) return;

        const pad = (w < 220 || h < 110) ? 4 : 8;
        const iw = Math.max(40, w - pad * 2);
        const ih = Math.max(40, h - pad * 2);

        let best = null;
        const maxColsTry = Math.min(n, 10);
        for (let c = 1; c <= maxColsTry; c++) {
          const r = Math.ceil(n / c);
          const gap = Math.max(4, Math.min(10, Math.round(Math.min(iw / c, ih / r) * 0.08)));
          const cellW = (iw - gap * (c - 1)) / c;
          const cellH = (ih - gap * (r - 1)) / r;
          if (cellW < 46 || cellH < 48) continue;

          const ico = Math.max(26, Math.min(52, Math.floor(Math.min(cellH - 24, cellW * 0.66))));
          const aspect = cellW / cellH;
          const aspectPenalty = Math.abs(Math.log(aspect / 1.15)) * 10;
          const emptyPenalty = ((c * r - n) / c) * 9;
          const labelBonus = cellW >= 72 ? 6 : (cellW >= 60 ? 2 : -4);
          const score = ico * 1.4 + labelBonus - aspectPenalty - emptyPenalty;

          if (!best || score > best.score) {
            best = { cols: c, ico, gap, scroll: false, score };
          }
        }

        if (!best) {
          const gap = w < 220 ? 3 : 6;
          const minCell = w < 220 ? 48 : 64;
          const cols = Math.max(2, Math.min(n, Math.floor((iw + gap) / (minCell + gap))));
          const cellW = (iw - gap * (cols - 1)) / cols;
          const ico = Math.max(26, Math.min(38, Math.floor(cellW * 0.52)));
          best = { cols, ico, gap, scroll: true };
        }

        const ico = best.ico;
        const svg = Math.max(14, Math.round(ico * 0.52));
        const fav = Math.max(15, Math.round(ico * 0.58));
        const glyph = Math.max(14, Math.round(ico * 0.50));
        const rad = Math.max(7, Math.min(15, Math.round(ico * 0.28)));
        const lbl = ico >= 44 ? 12 : (ico >= 34 ? 11 : 10);
        const tier = ico >= 42 ? 'large' : (ico <= 30 ? 'compact' : 'medium');

        marksEl.dataset.mfSize = tier;
        marksEl.style.setProperty('--mf-cols', String(best.cols));
        marksEl.style.setProperty('--mf-gap', `${best.gap}px`);
        marksEl.style.setProperty('--mf-pad', `${pad}px`);
        marksEl.style.setProperty('--mf-ico', `${ico}px`);
        marksEl.style.setProperty('--mf-svg', `${svg}px`);
        marksEl.style.setProperty('--mf-fav', `${fav}px`);
        marksEl.style.setProperty('--mf-glyph', `${glyph}px`);
        marksEl.style.setProperty('--mf-rad', `${rad}px`);
        marksEl.style.setProperty('--mf-lbl', `${lbl}px`);

        const needsScroll = best.scroll || (marksEl.scrollHeight > marksEl.clientHeight + 2);
        marksEl.classList.toggle('mf-scrollable', needsScroll);
        marksEl.classList.toggle('mf-fit', !needsScroll);
        marksEl.classList.toggle('mf-single-row', !needsScroll && n <= best.cols);
      };

      syncMfGrid();
      requestAnimationFrame(syncMfGrid);
      if (window.ResizeObserver) {
        if (card._mfRo) card._mfRo.disconnect();
        const ro = new ResizeObserver(() => requestAnimationFrame(syncMfGrid));
        ro.observe(marksEl);
        card._mfRo = ro;
      }
    }

    const openMfCatalog = () => openShortcutPresets((preset) => {
      pushUndo();
      item.bookmarks.push({ label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color });
      commit();
    });
    card.querySelector('.minifolder-empty-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openMfCatalog();
    });
    card.querySelectorAll('.minifolder-mark').forEach((mark) => mark.addEventListener('contextmenu', (e) => {
      e.preventDefault(); e.stopPropagation();
      const i = +mark.dataset.i;
      showMenu(e.clientX, e.clientY, [
        { label: 'Редактировать ссылку…', icon: CTX_ICONS.rename, action: () => editBookmark(item, i) },
        { label: 'Добавить из каталога…', icon: CTX_ICONS.catalog, action: openMfCatalog },
        { label: 'Добавить свою ссылку…', icon: CTX_ICONS.page, action: () => addBookmark(item) },
        { sep: true },
        { label: 'Удалить ссылку', icon: CTX_ICONS.trash, danger: true, action: () => { pushUndo(); item.bookmarks.splice(i, 1); commit(); } },
      ]);
    }));
  }

  if (item.type === 'progress') {
    card.querySelector('.yp-add-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      item._addingGoal = !item._addingGoal;
      rerenderCard(item);
      if (item._addingGoal) {
        requestAnimationFrame(() => {
          const inp = board.querySelector(`.card[data-id="${item.id}"] .yp-add-title`);
          inp?.focus();
        });
      }
    });

    card.querySelector('.yp-empty-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      item._addingGoal = true;
      rerenderCard(item);
      requestAnimationFrame(() => {
        const inp = board.querySelector(`.card[data-id="${item.id}"] .yp-add-title`);
        inp?.focus();
      });
    });

    const addForm = card.querySelector('.yp-add-form');
    if (addForm) {
      addForm.querySelectorAll('input').forEach((inp) => {
        inp.addEventListener('pointerdown', (e) => e.stopPropagation());
      });
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const titleInp = addForm.querySelector('.yp-add-title');
        const dateInp = addForm.querySelector('.yp-add-date');
        const title = (titleInp?.value || '').trim();
        const date = (dateInp?.value || '').trim();
        if (!title || !date) { titleInp?.focus(); return; }
        pushUndo();
        if (!Array.isArray(item.customGoals)) item.customGoals = [];
        item.customGoals.push({
          id: 'g_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          title,
          date,
          createdTs: Date.now(),
        });
        item._addingGoal = false;
        saveOnly();
        rerenderCard(item);
      });
    }

    card.querySelectorAll('.yp-goal-del').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const gid = btn.dataset.goalDel;
      if (!gid || !Array.isArray(item.customGoals)) return;
      pushUndo();
      item.customGoals = item.customGoals.filter((g) => g.id !== gid);
      saveOnly();
      rerenderCard(item);
    }));
  }

  if (item.type === 'moodtracker') {
    const targetKey = () => item._selDate || todayStr();

    card.querySelectorAll('[data-mnav]').forEach((navBtn) => navBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const delta = +navBtn.dataset.mnav;
      const now = new Date();
      if (delta === 0) {
        item._viewYear = now.getFullYear();
        item._viewMonth = now.getMonth();
        item._selDate = todayStr(now);
      } else {
        const curY = Number.isInteger(item._viewYear) ? item._viewYear : now.getFullYear();
        const curM = Number.isInteger(item._viewMonth) ? item._viewMonth : now.getMonth();
        const next = new Date(curY, curM + delta, 1);
        item._viewYear = next.getFullYear();
        item._viewMonth = next.getMonth();
        const today = todayStr(now);
        const ymPrefix = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-`;
        item._selDate = today.startsWith(ymPrefix) ? today : `${ymPrefix}01`;
      }
      rerenderCard(item);
    }));

    card.querySelectorAll('.mood-btn').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      pushUndo();
      if (!item.moods) item.moods = {};
      const key = targetKey();
      const lvl = +b.dataset.mood;
      if (item.moods[key] === lvl) {
        delete item.moods[key];
      } else {
        item.moods[key] = lvl;
      }
      saveOnly();
      rerenderCard(item);
    }));

    card.querySelector('.mood-clear-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!item.moods) return;
      const key = targetKey();
      if (!item.moods[key]) return;
      pushUndo();
      delete item.moods[key];
      saveOnly();
      rerenderCard(item);
    });

    card.querySelectorAll('.mood-btn, .mood-exp-pick').forEach((b) => {
      if (b.classList.contains('mood-btn')) return; // already bound above
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        pushUndo();
        if (!item.moods) item.moods = {};
        const key = targetKey();
        const lvl = +b.dataset.mood;
        if (item.moods[key] === lvl) delete item.moods[key];
        else item.moods[key] = lvl;
        saveOnly();
        rerenderCard(item);
      });
    });

    card.querySelectorAll('[data-mview]').forEach((tb) => tb.addEventListener('click', (e) => {
      e.stopPropagation();
      item._expView = tb.dataset.mview;
      rerenderCard(item);
    }));

    card.querySelectorAll('[data-jump-month]').forEach((el) => el.addEventListener('click', (e) => {
      e.stopPropagation();
      const mi = +el.dataset.jumpMonth;
      if (Number.isInteger(mi)) item._viewMonth = mi;
      if (el.dataset.date) item._selDate = el.dataset.date;
      item._expView = 'month';
      rerenderCard(item);
    }));

    const noteArea = card.querySelector('.mood-exp-note');
    if (noteArea) {
      noteArea.addEventListener('pointerdown', (e) => e.stopPropagation());
      noteArea.addEventListener('input', () => {
        if (!item.moodNotes || typeof item.moodNotes !== 'object') item.moodNotes = {};
        const key = targetKey();
        const val = noteArea.value.trim();
        if (val) item.moodNotes[key] = noteArea.value;
        else delete item.moodNotes[key];
        saveOnly();
      });
    }

    card.querySelectorAll('.mood-day[data-date], .mood-exp-cell[data-date]').forEach((dayBtn) => dayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!item.moods) item.moods = {};
      const key = dayBtn.dataset.date;
      const isCompact = dayBtn.classList.contains('mood-day');
      const wasSelected = (item._selDate || todayStr()) === key;
      if (isCompact && wasSelected && item.moods[key]) {
        pushUndo();
        delete item.moods[key];
        saveOnly();
        rerenderCard(item);
      } else {
        item._selDate = key;
        rerenderCard(item);
      }
    }));
  }

  if (item.type === 'coinflip') {
    const btn = card.querySelector('.coin-flip-btn');
    const coin3d = card.querySelector('.coin-3d');
    const shadow = card.querySelector('.coin-shadow');
    const out = card.querySelector('.coin-result');
    let flipping = false;
    let activeAnim = null;
    let activeShadowAnim = null;
    let fallbackTimer = 0;

    btn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!coin3d || flipping) return;
      flipping = true;
      btn.disabled = true;
      btn.classList.add('is-flipping');

      const skinId = COIN_SKINS[item.skin] ? item.skin : 'yesno';
      const labels = getCoinLabels(skinId);
      const prevFace = coin3d.dataset.face === 'tails' ? 'tails' : 'heads';
      const outcome = Math.random() < 0.5 ? 'heads' : 'tails';
      const startDeg = prevFace === 'tails' ? 180 : 0;
      const extraHalf = prevFace === outcome ? 0 : 180;
      const endDeg = startDeg + 1440 + extraHalf;

      if (out) out.textContent = labels.flipping;

      const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const finish = () => {
        if (!flipping) return;
        clearTimeout(fallbackTimer);
        if (activeAnim) { try { activeAnim.cancel(); } catch {} activeAnim = null; }
        if (activeShadowAnim) { try { activeShadowAnim.cancel(); } catch {} activeShadowAnim = null; }
        item.lastFlip = outcome;
        coin3d.dataset.face = outcome;
        coin3d.style.transform = outcome === 'tails' ? 'rotateY(180deg)' : 'rotateY(0deg)';
        if (out) out.textContent = outcome === 'heads' ? labels.heads : labels.tails;
        btn.classList.remove('is-flipping');
        btn.disabled = false;
        flipping = false;
        saveOnly();
      };

      if (reduced || typeof coin3d.animate !== 'function') {
        fallbackTimer = setTimeout(finish, 140);
        return;
      }

      const dur = 1020;
      const lift = Math.min(34, Math.max(16, Math.round((btn.clientHeight || 72) * 0.34)));
      const spanDeg = endDeg - startDeg;

      activeAnim = coin3d.animate([
        { transform: `translateY(0px) rotateX(0deg) rotateY(${startDeg}deg) scale(1)`, offset: 0 },
        { transform: `translateY(${-Math.round(lift * 0.72)}px) rotateX(18deg) rotateY(${startDeg + spanDeg * 0.24}deg) scale(1.07)`, offset: 0.22 },
        { transform: `translateY(${-lift}px) rotateX(14deg) rotateY(${startDeg + spanDeg * 0.50}deg) scale(1.11)`, offset: 0.46 },
        { transform: `translateY(${-Math.round(lift * 0.94)}px) rotateX(10deg) rotateY(${startDeg + spanDeg * 0.64}deg) scale(1.10)`, offset: 0.58 },
        { transform: `translateY(${-Math.round(lift * 0.36)}px) rotateX(5deg) rotateY(${startDeg + spanDeg * 0.86}deg) scale(1.03)`, offset: 0.80 },
        { transform: `translateY(2px) rotateX(0deg) rotateY(${endDeg}deg) scale(0.97)`, offset: 0.93 },
        { transform: `translateY(0px) rotateX(0deg) rotateY(${endDeg}deg) scale(1)`, offset: 1 }
      ], { duration: dur, easing: 'cubic-bezier(0.25, 0.85, 0.35, 1)', fill: 'forwards' });

      if (shadow && typeof shadow.animate === 'function') {
        activeShadowAnim = shadow.animate([
          { transform: 'scaleX(1) scaleY(1)', opacity: 0.36, offset: 0 },
          { transform: 'scaleX(0.56) scaleY(0.64)', opacity: 0.16, offset: 0.24 },
          { transform: 'scaleX(0.42) scaleY(0.50)', opacity: 0.10, offset: 0.48 },
          { transform: 'scaleX(0.48) scaleY(0.56)', opacity: 0.13, offset: 0.60 },
          { transform: 'scaleX(1.05) scaleY(1.04)', opacity: 0.42, offset: 0.93 },
          { transform: 'scaleX(1) scaleY(1)', opacity: 0.36, offset: 1 }
        ], { duration: dur, easing: 'cubic-bezier(0.25, 0.85, 0.35, 1)', fill: 'forwards' });
      }

      activeAnim.onfinish = finish;
      activeAnim.oncancel = () => {
        if (flipping) finish();
      };
      fallbackTimer = setTimeout(finish, dur + 140);
    });
  }
}

function refreshLive() {
  if (!activePage) return;
  for (const item of activePage.items) {
    const card = board.querySelector(`.card[data-id="${item.id}"]`);
    if (!card) continue;
    if (item.type === 'clock') {
      const now = new Date();
      const t = clockParts(item, now);
      const timeEl = card.querySelector('.clock-time');
      const dateEl = card.querySelector('.clock-date');
      if (timeEl) timeEl.textContent = t.time;
      if (dateEl) dateEl.textContent = t.date;
      if (Array.isArray(item.worldClocks) && item.worldClocks.length) {
        for (const wc of item.worldClocks) {
          const row = card.querySelector(`.clock-wc-item[data-wc-id="${wc.id}"]`);
          if (!row) continue;
          const info = worldClockParts(wc, item, now);
          const wt = row.querySelector('.clock-wc-time');
          const wd = row.querySelector('.clock-wc-diff');
          if (wt && wt.textContent !== info.time) wt.textContent = info.time;
          if (wd && wd.textContent !== info.diff) wd.textContent = info.diff;
        }
      }
    }
    if (item.type === 'progress') {
      const now = new Date();
      const prog = periodProgress(now);
      const evMap = new Map(collectProgressEvents(item, now).map((p) => [p.id, p]));
      const ringC = 2 * Math.PI * 17;
      card.querySelectorAll('.yp-row').forEach((row) => {
        const p = row.dataset.ev ? evMap.get(row.dataset.ev) : prog[row.dataset.k];
        if (!p) return;
        const pct = row.querySelector('.yp-pct');
        const fill = row.querySelector('.yp-fill');
        const left = row.querySelector('.yp-left');
        const rem = row.querySelector('.yp-gauge-rem');
        const ringFg = row.querySelector('.yp-ring-fg');
        const pctVal = row.dataset.ev ? Math.round(p.pct * 100) : Math.floor(p.pct * 100);
        const track = row.querySelector('.yp-track');
        if (pct) pct.textContent = `${pctVal}%`;
        if (fill) fill.style.width = `${(p.pct * 100).toFixed(1)}%`;
        if (track) track.setAttribute('aria-valuenow', String(pctVal));
        if (left) left.textContent = p.label;
        if (rem) rem.textContent = p.label;
        if (ringFg) ringFg.setAttribute('stroke-dashoffset', (ringC * (1 - p.pct)).toFixed(2));
      });
    }
  }
}

// ---------- Drag & Drop ----------
let drag = null, ghostPos = null, dropGhost = null, dropHint = null;
function resetDrag() { drag = null; clearGhost(); }
function clearGhost() {
  ghostPos = null;
  if (dropGhost) { dropGhost.remove(); dropGhost = null; }
  if (dropHint) { dropHint.remove(); dropHint = null; }
}
function placeGhost(item, pos, valid) {
  const [w, h] = sizeOf(item);
  const c = Math.max(0, Math.min(pos[0], gridCols - w));
  const r = Math.max(0, Math.min(pos[1], maxRows - h));
  ghostPos = [c, r];
  if (!dropHint) { dropHint = document.createElement('div'); dropHint.className = 'drop-hint'; board.appendChild(dropHint); }
  dropHint.style.setProperty('--c', c); dropHint.style.setProperty('--r', r);
  dropHint.style.setProperty('--w', w); dropHint.style.setProperty('--h', h);
  dropHint.classList.toggle('invalid', !valid);
  if (dropGhost) dropGhost.remove();
  const ghost = document.createElement('div');
  ghost.className = `drop-ghost ${item.type}`;
  ghost.style.setProperty('--c', c); ghost.style.setProperty('--r', r);
  ghost.style.setProperty('--w', w); ghost.style.setProperty('--h', h);
  board.appendChild(ghost);
  dropGhost = ghost;
}
function attachDrag(card, item) {
  card.addEventListener('pointerdown', (e) => {
    if (!editing || e.button !== 0 || e.target.closest('.resize-handle')) return;
    e.preventDefault();
    drag = { card, item, sx: e.clientX, sy: e.clientY, startPos: item.pos ? item.pos.slice() : [0, 0], moved: false, pointerId: e.pointerId };
    try { card.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  });
  card.addEventListener('pointermove', (e) => {
    if (!drag || drag.card !== card) return;
    if (!drag.moved && Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) {
      drag.moved = true; window.getSelection()?.removeAllRanges();
      card.classList.add('dragging'); placeGhost(item, item.pos || [0, 0], true);
    }
    if (!drag.moved) return;
    const want = [drag.startPos[0] + Math.round((e.clientX - drag.sx) / pitchX()), drag.startPos[1] + Math.round((e.clientY - drag.sy) / pitchY())];
    const free = fitsAt(want[0], want[1], item);
    placeGhost(item, free ? want : resolveDrop(want, item), free);
  });
  const finish = (apply) => {
    const d = drag;
    if (!d || d.card !== card) return;
    const target = ghostPos ? ghostPos.slice() : null;
    drag = null; clearGhost(); card.classList.remove('dragging');
    try { card.releasePointerCapture(d.pointerId); } catch (_) { /* ignore */ }
    if (!apply || !d.moved || !activePage || !target) return;
    if (target[0] === d.startPos[0] && target[1] === d.startPos[1]) return;
    pushUndo(); d.item.pos = target; commit();
  };
  card.addEventListener('pointerup', () => finish(true));
  card.addEventListener('pointercancel', () => finish(false));
  card.addEventListener('lostpointercapture', () => finish(false));
}

// ---------- Resize Handles ----------
const HANDLE_DIRS = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
function attachResize(card, item) {
  const badge = document.createElement('div');
  badge.className = 'size-badge';
  const [w0, h0] = sizeOf(item);
  badge.textContent = `${w0}×${h0}`;
  card.appendChild(badge);
  for (const dir of HANDLE_DIRS) {
    const handle = document.createElement('div');
    handle.className = `resize-handle rh-${dir}`;
    handle.dataset.dir = dir;
    card.appendChild(handle);
    handle.addEventListener('pointerdown', (e) => startResize(e, card, handle, badge, item, dir));
  }
}
function startResize(e, card, handle, badge, item, dir) {
  if (!editing || e.button !== 0) return;
  e.preventDefault(); e.stopPropagation(); window.getSelection()?.removeAllRanges();
  const def = defOf(item.type), start = sizeOf(item), startPos = item.pos ? item.pos.slice() : [0, 0];
  const sx = e.clientX, sy = e.clientY;
  let cur = { c: startPos[0], r: startPos[1], w: start[0], h: start[1] }, moved = false, finished = false;
  body.classList.add('resizing'); card.classList.add('is-resizing');
  body.style.cursor = getComputedStyle(handle).cursor || 'nwse-resize';
  try { handle.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }

  const move = (ev) => {
    const dx = Math.round((ev.clientX - sx) / pitchX()), dy = Math.round((ev.clientY - sy) / pitchY());
    if (dx || dy) moved = true;
    const minW = Math.min(def.min[0], gridCols), minH = Math.min(def.min[1], maxRows);
    const maxW = Math.max(minW, Math.min(def.max[0], gridCols)), maxH = Math.max(minH, Math.min(def.max[1], maxRows));
    let { c, r, w, h } = { c: startPos[0], r: startPos[1], w: start[0], h: start[1] };
    if (dir.includes('e')) w = Math.max(minW, Math.min(start[0] + dx, maxW, gridCols - startPos[0]));
    if (dir.includes('s')) h = Math.max(minH, Math.min(start[1] + dy, maxH, maxRows - startPos[1]));
    if (dir.includes('w')) { const right = startPos[0] + start[0]; w = Math.max(minW, Math.min(start[0] - dx, maxW, right)); c = right - w; }
    if (dir.includes('n')) { const bottom = startPos[1] + start[1]; h = Math.max(minH, Math.min(start[1] - dy, maxH, bottom)); r = bottom - h; }
    cur = { c, r, w, h };
    card.style.setProperty('--c', c); card.style.setProperty('--r', r); card.style.setProperty('--w', w); card.style.setProperty('--h', h);
    if (badge) badge.textContent = `${w}×${h}`;
    const taken = occupiedCells(item);
    let conflict = false;
    for (let ix = 0; ix < w && !conflict; ix++) for (let iy = 0; iy < h; iy++) if (taken.has(cellKey(c + ix, r + iy))) { conflict = true; break; }
    card.classList.toggle('resize-conflict', conflict);
  };
  const cleanup = () => {
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', applyEnd);
    handle.removeEventListener('pointercancel', cancelEnd); handle.removeEventListener('lostpointercapture', cancelEnd);
    window.removeEventListener('blur', cancelEnd); window.removeEventListener('keydown', onKey);
    body.classList.remove('resizing'); card.classList.remove('is-resizing', 'resize-conflict'); body.style.cursor = '';
    try { handle.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  };
  const restore = () => {
    card.style.setProperty('--c', startPos[0]); card.style.setProperty('--r', startPos[1]);
    card.style.setProperty('--w', start[0]); card.style.setProperty('--h', start[1]);
    if (badge) badge.textContent = `${start[0]}×${start[1]}`;
  };
  const cancelEnd = () => { if (!finished) { finished = true; cleanup(); restore(); } };
  const onKey = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cancelEnd(); } };
  const applyEnd = () => {
    if (finished) return;
    finished = true; cleanup();
    if (!moved || (cur.w === start[0] && cur.h === start[1] && cur.c === startPos[0] && cur.r === startPos[1])) { restore(); return; }
    pushUndo(); item.span = [cur.w, cur.h]; delete item.size; delete item.spanWant; item.pos = [cur.c, cur.r];
    if (!fitsAt(cur.c, cur.r, item)) item.pos = resolveDrop([cur.c, cur.r], item);
    commit();
  };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', applyEnd);
  handle.addEventListener('pointercancel', cancelEnd); handle.addEventListener('lostpointercapture', cancelEnd);
  window.addEventListener('blur', cancelEnd); window.addEventListener('keydown', onKey);
}

// ---------- Premium Glass Context Menu (with SVG icons & dividers) ----------
function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } }
function closeDialog(immediate = false) {
  closeUiPopovers();
  const cityModal = document.querySelector('.wx-city-modal-back');
  if (cityModal) { cityModal.remove(); return true; }
  if (!dialogEl) return false;
  const el = dialogEl;
  dialogEl = null;
  if (typeof el._cleanup === 'function') {
    try { el._cleanup(); } catch (_) {}
    el._cleanup = null;
  }
  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!immediate && !reduceMotion && el.classList.contains('wg-gallery-back')) {
    el.classList.remove('open');
    el.classList.add('closing');
    setTimeout(() => el.remove(), 170);
    return true;
  }
  el.remove();
  return true;
}

function showMenu(x, y, entries) {
  closeMenu();
  closeUiPopovers();
  const m = document.createElement('div');
  m.className = 'ctx-menu';
  for (const b of entries) {
    if (b.sep) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      m.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    if (b.danger) btn.classList.add('danger');
    btn.innerHTML = `<span class="ctx-ico">${b.icon || ''}</span><span class="ctx-lbl">${esc(b.label)}</span>`;
    btn.addEventListener('click', () => { closeMenu(); b.action(); });
    m.appendChild(btn);
  }
  document.body.appendChild(m);
  const mw = m.offsetWidth || 204;
  const mh = m.offsetHeight || 140;
  m.style.left = `${Math.max(10, Math.min(x, window.innerWidth - mw - 10))}px`;
  m.style.top = `${Math.max(10, Math.min(y, window.innerHeight - mh - 10))}px`;
  requestAnimationFrame(() => m.classList.add('show'));
  menuEl = m;
}

function showPageMenu(e, page) {
  e.preventDefault();
  showMenu(e.clientX, e.clientY, [
    { label: 'Настроить страницу…', icon: CTX_ICONS.rename, action: () => openPageModal(page) },
    { sep: true },
    { label: 'Удалить страницу', icon: CTX_ICONS.trash, danger: true, action: () => {
      pushUndo();
      state.pages = state.pages.filter((x) => x.id !== page.id);
      if (!state.pages.length) state.pages = [createPage('Главная', '🏠')];
      if (!state.pages.some((p) => p.id === state.activePageId)) state.activePageId = state.pages[0].id;
      commit();
    } },
  ]);
}

function showItemMenu(e, item) {
  if (isTyping(e.target)) return;
  e.preventDefault(); e.stopPropagation();
  const items = [
    ...(EXPANDABLE_TYPES.has(item.type) ? [{ label: 'Развернуть на весь экран', icon: EXPAND_ICON, action: () => openExpandModal(item) }] : []),];
  if (item.type === 'shortcut') {
    items.push({
      label: 'Каталог сайтов…', icon: CTX_ICONS.catalog,
      action: () => openShortcutPresets((preset) => {
        pushUndo(); Object.assign(item, { label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color }); commit();
      }),
    });
  }
  if (item.type === 'minifolder') {
    items.push(
      {
        label: 'Добавить из каталога…', icon: CTX_ICONS.catalog,
        action: () => openShortcutPresets((preset) => {
          if (!Array.isArray(item.bookmarks)) item.bookmarks = [];
          pushUndo();
          item.bookmarks.push({ label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color });
          commit();
        }),
      },
      {
        label: 'Добавить свою ссылку…', icon: CTX_ICONS.page,
        action: () => addBookmark(item),
      },
      { sep: true },
    );
  }
  const otherPages = (state.pages || []).filter((p) => p.id !== activePage?.id);
  items.push(
    { label: 'Настроить…', icon: CTX_ICONS.edit, action: () => openItemEditor(item) },
    { label: 'Переименовать…', icon: CTX_ICONS.rename, action: () => openRename('Название виджета', item.label || defOf(item.type).name, (name) => { pushUndo(); item.label = name; commit(); }) },
    { label: 'Дублировать виджет', icon: CTX_ICONS.page, action: () => duplicateItem(item) },
    ...(otherPages.slice(0, 3).map((p) => ({ label: `Перенести → ${p.name}`, icon: CTX_ICONS.page, action: () => moveItemToPage(item, p.id) }))),
    { sep: true },
    { label: 'Удалить виджет', icon: CTX_ICONS.trash, danger: true, action: () => {
      pushUndo(); activePage.items = activePage.items.filter((x) => x.id !== item.id); commit(); toast('Виджет удалён (Ctrl+Z — вернуть)');
    } },
  );
  showMenu(e.clientX, e.clientY, items);
}

// ---------- Shortcut Presets Modal ----------
function openShortcutPresets(onPick) {
  closeDialog(); closeMenu();
  const back = document.createElement('div');
  back.className = 'dialog-back';
  const box = document.createElement('div');
  box.className = 'modal-picker preset-picker';
  box.innerHTML = `
    <div class="mp-head">
      <div class="mp-head-left">
        <div class="mp-head-ico">${CTX_ICONS.catalog}</div>
        <div><h3>Каталог быстрых ссылок</h3><p>Кликни по сервису — название, ссылка и цвет подставятся сразу</p></div>
      </div>
      <button type="button" class="mp-close">✕</button>
    </div>
    <div class="mp-controls">
      <div class="mp-search-wrap">
        <svg class="mp-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="mp-search" placeholder="Поиск: YouTube, GitHub, Reddit, Pinterest…">
      </div>
      <div class="mp-cats">${SHORTCUT_CATEGORIES.map((c, i) => `<button type="button" class="mp-cat${i === 0 ? ' active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('')}</div>
    </div>
    <div class="preset-grid"></div>`;
  back.appendChild(box);
  document.body.appendChild(back);
  dialogEl = back;

  let curCat = 'all';
  const grid = box.querySelector('.preset-grid');
  const search = box.querySelector('.mp-search');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const list = SHORTCUT_PRESETS.filter((p) => (curCat === 'all' || p.cat === curCat) && (!q || p.label.toLowerCase().includes(q) || p.domain.toLowerCase().includes(q)));
    grid.innerHTML = list.map((p) => `<button type="button" class="preset-tile" data-pid="${p.id}" style="--sc:${p.color}">
      <span class="preset-ico">${serviceIconSvg(p)}</span>
      <span class="preset-info"><b>${esc(p.label)}</b><small>${esc(p.domain)}</small></span>
    </button>`).join('') || '<div class="mp-empty">Ничего не найдено</div>';
  };
  draw();
  grid.addEventListener('click', (e) => {
    const tile = e.target.closest('.preset-tile');
    if (!tile) return;
    const p = SHORTCUT_PRESETS.find((x) => x.id === tile.dataset.pid);
    if (p) { closeDialog(); onPick(p); }
  });
  box.querySelectorAll('.mp-cat').forEach((b) => b.addEventListener('click', () => {
    box.querySelectorAll('.mp-cat').forEach((x) => x.classList.remove('active'));
    b.classList.add('active'); curCat = b.dataset.cat; draw();
  }));
  search.addEventListener('input', draw);
  box.querySelector('.mp-close').onclick = closeDialog;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  search.focus();
}

// ---------- Fullscreen Widget Gallery Overlay (Sprint 1 — Anti-Slop) ----------
let pendingAddPos = null;
function openWidgetPicker(targetCell = null) {
  pendingAddPos = Array.isArray(targetCell) && targetCell.length === 2 ? targetCell.slice() : null;
  closeDialog(true); closeMenu(); closeSettings();
  const back = document.createElement('div');
  back.className = 'dialog-back wg-gallery-back';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-modal', 'true');
  back.setAttribute('aria-label', 'Галерея виджетов');

  const panel = document.createElement('div');
  panel.className = 'wg-gallery';
  panel.setAttribute('tabindex', '-1');

  const countOnPage = (type) => (activePage?.items || []).filter((it) => it.type === type).length;

  panel.innerHTML = `
    <aside class="wg-gal-sidebar" aria-label="Фильтры галереи">
      <div class="wg-gal-brand">
        <div class="wg-gal-brand-text">
          <h2>Галерея виджетов</h2>
          <p>Клик по карточке добавит виджет на сетку</p>
        </div>
        <button type="button" class="wg-gal-close-mob" aria-label="Закрыть галерею" title="Закрыть (Esc)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="wg-gal-search-box">
        <svg class="wg-gal-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="wg-gal-search" placeholder="Поиск виджета…" autocomplete="off" spellcheck="false" aria-label="Поиск виджета">
        <button type="button" class="wg-gal-search-clear" hidden aria-label="Очистить поиск" title="Очистить">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
        <kbd class="wg-gal-kbd" aria-hidden="true">/</kbd>
      </div>

      <nav class="wg-gal-cats" aria-label="Категории виджетов">
        ${WIDGET_CATEGORIES.map((c, i) => `
          <button type="button" class="wg-gal-cat${i === 0 ? ' active' : ''}" data-cat="${c.id}" aria-pressed="${i === 0 ? 'true' : 'false'}">
            <span class="wg-gal-cat-lbl">${esc(c.label)}</span>
            <span class="wg-gal-cat-cnt" data-cnt="${c.id}">0</span>
          </button>
        `).join('')}
      </nav>

      <div class="wg-gal-foot">
        <label class="wg-gal-fs-toggle">
          <input type="checkbox" class="wg-gal-fs-cb">
          <span class="wg-gal-switch-track" aria-hidden="true"><span class="wg-gal-switch-thumb"></span></span>
          <span class="wg-gal-fs-lbl">Только с полным экраном</span>
        </label>
        <button type="button" class="wg-gal-close-btn">
          <span>Закрыть</span>
          <kbd>Esc</kbd>
        </button>
      </div>
    </aside>

    <section class="wg-gal-main" aria-label="Список виджетов">
      <div class="wg-gal-topbar">
        <div class="wg-gal-status">
          <span class="wg-gal-active-cat">Все</span>
          <span class="wg-gal-total" aria-live="polite"></span>
        </div>
        <button type="button" class="wg-gal-close-x" aria-label="Закрыть галерею" title="Закрыть (Esc)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>
      <div class="wg-gal-scroll">
        <div class="wg-gal-grid"></div>
      </div>
    </section>`;

  back.appendChild(panel);
  document.body.appendChild(back);
  dialogEl = back;

  let curCat = 'all';
  let onlyFullscreen = false;

  const grid = panel.querySelector('.wg-gal-grid');
  const search = panel.querySelector('.wg-gal-search');
  const clearBtn = panel.querySelector('.wg-gal-search-clear');
  const kbdHint = panel.querySelector('.wg-gal-kbd');
  const fsCb = panel.querySelector('.wg-gal-fs-cb');
  const activeCatLbl = panel.querySelector('.wg-gal-active-cat');
  const totalLbl = panel.querySelector('.wg-gal-total');
  const catBtns = Array.from(panel.querySelectorAll('.wg-gal-cat'));

  const syncSearchChrome = () => {
    const hasVal = search.value.length > 0;
    const focused = document.activeElement === search;
    clearBtn.hidden = !hasVal;
    kbdHint.hidden = focused || hasVal;
  };

  const updateCounts = () => {
    const q = search.value.trim().toLowerCase();
    const base = WIDGETS.filter((w) => {
      if (onlyFullscreen && !EXPANDABLE_TYPES.has(w.type)) return false;
      if (q && !(w.name.toLowerCase().includes(q) || w.desc.toLowerCase().includes(q) || w.type.includes(q))) return false;
      return true;
    });
    for (const c of WIDGET_CATEGORIES) {
      const n = c.id === 'all' ? base.length : base.filter((w) => w.cat === c.id).length;
      const el = panel.querySelector(`.wg-gal-cat-cnt[data-cnt="${c.id}"]`);
      if (el) el.textContent = String(n);
    }
    return base;
  };

  const draw = () => {
    syncSearchChrome();
    const base = updateCounts();
    const list = curCat === 'all' ? base : base.filter((w) => w.cat === curCat);

    const catObj = WIDGET_CATEGORIES.find((c) => c.id === curCat);
    if (activeCatLbl) activeCatLbl.textContent = catObj ? catObj.label : 'Все';
    if (totalLbl) {
      const n = list.length;
      const word = n % 10 === 1 && n % 100 !== 11 ? 'виджет' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'виджета' : 'виджетов');
      totalLbl.textContent = `${n} ${word}`;
    }

    if (!list.length) {
      grid.innerHTML = `
        <div class="wg-gal-empty">
          <div class="wg-gal-empty-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8.5 11h5"/></svg>
          </div>
          <p class="wg-gal-empty-title">По запросу ничего не найдено</p>
          <button type="button" class="wg-gal-reset-btn">Сбросить фильтры</button>
        </div>`;
      return;
    }

    grid.innerHTML = list.map((w) => {
      const onScreen = countOnPage(w.type);
      const isExp = EXPANDABLE_TYPES.has(w.type);
      return `
        <button type="button" class="wg-gal-card" data-type="${esc(w.type)}">
          <div class="wg-gal-preview">
            <div class="widget-preview-stage" data-widget-id="${esc(w.type)}">
              ${getWidgetPreviewMarkup(w.type)}
            </div>
          </div>
          <div class="wg-gal-meta">
            <div class="wg-gal-row1">
              <span class="wg-gal-name">${esc(w.name)}</span>
              <span class="wg-gal-specs">
                ${isExp ? `<span class="wg-gal-exp-ico" title="Есть полноэкранный режим" aria-label="Есть полноэкранный режим">${EXPAND_ICON}</span>` : ''}
                <span class="wg-gal-size">${w.span[0]}×${w.span[1]}</span>
              </span>
            </div>
            <p class="wg-gal-desc" title="${esc(w.desc)}">${esc(w.desc)}</p>
            <div class="wg-gal-row3">
              <span class="wg-gal-count">${onScreen > 0 ? `На экране: ${onScreen}` : ''}</span>
              <span class="wg-gal-add-hint" aria-hidden="true">+ Добавить</span>
            </div>
          </div>
        </button>`;
    }).join('');
  };

  draw();

  const resetFilters = () => {
    search.value = '';
    curCat = 'all';
    onlyFullscreen = false;
    fsCb.checked = false;
    catBtns.forEach((b) => {
      const active = b.dataset.cat === 'all';
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    draw();
  };

  grid.addEventListener('click', (e) => {
    if (e.target.closest('.wg-gal-reset-btn')) {
      resetFilters();
      return;
    }
    const c = e.target.closest('.wg-gal-card');
    if (!c) return;
    const type = c.dataset.type;
    closeDialog(true);
    if (type === 'shortcut') {
      openShortcutPresets((preset) => addWidget('shortcut', { label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color }));
      return;
    }
    addWidget(type);
  });

  catBtns.forEach((b) => b.addEventListener('click', () => {
    curCat = b.dataset.cat;
    catBtns.forEach((x) => {
      const active = x === b;
      x.classList.toggle('active', active);
      x.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    draw();
  }));

  fsCb.addEventListener('change', () => {
    onlyFullscreen = fsCb.checked;
    draw();
  });

  search.addEventListener('input', draw);
  search.addEventListener('focus', syncSearchChrome);
  search.addEventListener('blur', syncSearchChrome);
  clearBtn.addEventListener('click', () => {
    search.value = '';
    draw();
    search.focus();
  });

  const onClose = () => closeDialog();
  panel.querySelector('.wg-gal-close-x').addEventListener('click', onClose);
  panel.querySelector('.wg-gal-close-btn').addEventListener('click', onClose);
  panel.querySelector('.wg-gal-close-mob').addEventListener('click', onClose);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDialog();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(e.target)) {
      e.preventDefault();
      e.stopPropagation();
      search.focus();
      search.select();
    }
  };
  document.addEventListener('keydown', onKeyDown, true);
  back._cleanup = () => {
    document.removeEventListener('keydown', onKeyDown, true);
  };

  requestAnimationFrame(() => {
    back.classList.add('open');
    panel.focus({ preventScroll: true });
  });
}

function addWidget(type, extra = {}) {
  if (!activePage) return;
  const item = createItem(type, extra);
  fixItemSpan(item, gridCols, maxRows);
  if (pendingAddPos) {
    item.pos = resolveDrop(pendingAddPos, item);
    pendingAddPos = null;
  } else {
    item.pos = findFreeIn(occupiedCells(null), item.span[0], item.span[1]) || [0, 0];
  }
  pushUndo();
  activePage.items.push(item);
  commit();
  toast(`Добавлен виджет «${defOf(type).name}»`);
}

// ---------- Premium Glass Dialog (Zero native controls) ----------
function openDialog(title, fields, values, onSubmit, iconSvg = CTX_ICONS.edit) {
  closeDialog(); closeMenu();
  const back = document.createElement('div');
  back.className = 'dialog-back';
  const form = document.createElement('form');
  form.className = 'dialog';
  form.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-head-left">
        <span class="dialog-ico">${iconSvg}</span>
        <h3>${esc(title)}</h3>
      </div>
      <button type="button" class="mp-close dialog-x" aria-label="Закрыть">✕</button>
    </div>
    <div class="dialog-body"></div>`;
  const bodyBox = form.querySelector('.dialog-body');
  const inputs = {};

  for (const f of fields) {
    const row = document.createElement('div');
    row.className = 'dialog-row';
    const caption = document.createElement('span');
    caption.className = 'dialog-lbl';
    caption.textContent = f.label;
    row.appendChild(caption);

    if (f.type === 'checkbox') {
      row.classList.add('inline');
      const sw = createGlassSwitch({ checked: !!values[f.key] });
      inputs[f.key] = () => sw.getValue();
      row.appendChild(sw);
    } else if (f.type === 'checks') {
      const wrap = document.createElement('div');
      wrap.className = 'dialog-pills';
      const activeSet = new Set(Array.isArray(values[f.key]) ? values[f.key] : []);
      for (const [val, label] of f.options) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `dialog-pill${activeSet.has(val) ? ' active' : ''}`;
        pill.textContent = label;
        pill.onclick = () => {
          if (activeSet.has(val)) activeSet.delete(val); else activeSet.add(val);
          pill.classList.toggle('active', activeSet.has(val));
        };
        wrap.appendChild(pill);
      }
      inputs[f.key] = () => Array.from(activeSet);
      row.appendChild(wrap);
    } else if (f.type === 'select') {
      const sel = createGlassSelect({
        value: values[f.key] || f.options[0][0],
        options: f.options.map(([val, label]) => ({ value: val, label })),
      });
      inputs[f.key] = () => sel.getValue();
      row.appendChild(sel);
    } else if (f.type === 'color') {
      row.classList.add('inline');
      const col = createGlassColor({ value: values[f.key] || '#7dd3fc' });
      inputs[f.key] = () => col.getValue();
      row.appendChild(col);
    } else if (f.type === 'symbol') {
      let cur = String(values[f.key] || '◈');
      const wrap = document.createElement('div');
      wrap.className = 'sym-picker';
      for (const sym of SYMBOL_PRESETS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `sym-btn${sym === cur ? ' active' : ''}`;
        b.textContent = sym;
        b.onclick = () => {
          cur = sym;
          wrap.querySelectorAll('.sym-btn').forEach((x) => x.classList.toggle('active', x === b));
          customInp.value = sym;
        };
        wrap.appendChild(b);
      }
      const customInp = document.createElement('input');
      customInp.type = 'text';
      customInp.className = 'sym-custom';
      customInp.value = cur;
      customInp.maxLength = 4;
      customInp.placeholder = '…';
      customInp.addEventListener('input', () => {
        cur = customInp.value.trim() || '◈';
        wrap.querySelectorAll('.sym-btn').forEach((x) => x.classList.toggle('active', x.textContent === cur));
      });
      wrap.appendChild(customInp);
      inputs[f.key] = () => cur;
      row.appendChild(wrap);
    } else {
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.value = values[f.key] == null ? '' : String(values[f.key]);
      if (f.placeholder) inp.placeholder = f.placeholder;
      inputs[f.key] = () => inp.value.trim();
      row.appendChild(inp);
    }
    bodyBox.appendChild(row);
  }

  const actions = document.createElement('div');
  actions.className = 'dialog-actions';
  actions.innerHTML = '<button type="button" class="ghost">Отмена</button><button type="submit" class="primary">Сохранить</button>';
  form.appendChild(actions);
  back.appendChild(form);

  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  form.querySelector('.dialog-x').addEventListener('click', closeDialog);
  actions.querySelector('.ghost').addEventListener('click', closeDialog);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) out[f.key] = inputs[f.key]();
    closeDialog();
    onSubmit(out);
  });

  document.body.appendChild(back);
  dialogEl = back;
  form.querySelector('input[type="text"]')?.focus();
}

function openRename(title, value, onSubmit) {
  openDialog(title, [{ key: 'value', label: 'Название', type: 'text' }], { value }, (out) => {
    if (out.value) onSubmit(out.value);
  }, CTX_ICONS.rename);
}

function openConfirm(title, message, confirmLabel, onConfirm) {
  closeDialog(); closeMenu();
  const back = document.createElement('div');
  back.className = 'dialog-back';
  const box = document.createElement('div');
  box.className = 'dialog';
  box.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-head-left">
        <span class="dialog-ico">${CTX_ICONS.trash}</span>
        <h3>${esc(title)}</h3>
      </div>
      <button type="button" class="mp-close dialog-x" aria-label="Закрыть">✕</button>
    </div>
    <div class="dialog-body">
      <p class="confirm-msg">${esc(message)}</p>
    </div>
    <div class="dialog-actions">
      <button type="button" class="ghost confirm-cancel">Отмена</button>
      <button type="button" class="primary danger-confirm">${esc(confirmLabel || 'Удалить')}</button>
    </div>`;
  back.appendChild(box);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  box.querySelector('.dialog-x').addEventListener('click', closeDialog);
  box.querySelector('.confirm-cancel').addEventListener('click', closeDialog);
  box.querySelector('.danger-confirm').addEventListener('click', () => {
    closeDialog();
    onConfirm();
  });
  document.body.appendChild(back);
  dialogEl = back;
}

function openBookmarkModal(item, editIndex = -1) {
  const isEdit = editIndex >= 0 && item.bookmarks?.[editIndex];
  const existing = isEdit ? item.bookmarks[editIndex] : null;
  closeDialog(); closeMenu();

  let label = existing?.label || '';
  let url = existing?.url || '';
  let color = safeColor(existing?.color, '#60a5fa');
  const existingGlyph = sliceGraphemes(existing?.icon, 2);
  const initialIsCustom = existing
    ? (existing.iconMode === 'custom' || (existing.iconMode !== 'auto' && !existing.iconId && !resolveBrandId(existing) && Boolean(existingGlyph)))
    : false;
  let iconMode = initialIsCustom ? 'custom' : 'auto';
  let customGlyph = initialIsCustom ? existingGlyph : '';

  const back = document.createElement('div');
  back.className = 'dialog-back';
  const form = document.createElement('form');
  form.className = 'dialog bm-modal';
  form.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-head-left">
        <span class="dialog-ico">${isEdit ? CTX_ICONS.rename : CTX_ICONS.page}</span>
        <div>
          <h3>${isEdit ? 'Редактировать ссылку' : 'Новая ссылка'}</h3>
          <p class="bm-sub">Свой эмодзи, символ или авто-иконка по адресу сайта</p>
        </div>
      </div>
      <button type="button" class="mp-close dialog-x" aria-label="Закрыть">✕</button>
    </div>
    <div class="dialog-body bm-body">
      <div class="bm-preview-row">
        <div class="bm-preview-tile" style="--sc:${esc(color)}">
          <span class="mf-ico bm-prev-ico"></span>
          <span class="mf-lbl bm-prev-lbl"></span>
        </div>
        <div class="bm-preview-info">
          <span class="bm-mode-badge"></span>
          <span class="bm-domain-hint"></span>
        </div>
      </div>

      <div class="bm-fields-grid">
        <label class="dialog-row">
          <span class="dialog-lbl">Название</span>
          <input type="text" class="bm-inp-label" value="${esc(label)}" placeholder="Например, GitHub" autocomplete="off">
        </label>
        <label class="dialog-row">
          <span class="dialog-lbl">Адрес (URL)</span>
          <input type="text" class="bm-inp-url" value="${esc(url)}" placeholder="https://example.com" autocomplete="off" spellcheck="false">
        </label>
      </div>

      <div class="bm-icon-section">
        <div class="bm-icon-head">
          <span class="dialog-lbl">Иконка</span>
          <button type="button" class="bm-auto-btn${iconMode === 'auto' ? ' active' : ''}" aria-pressed="${iconMode === 'auto' ? 'true' : 'false'}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>
            <span>Авто-иконка сайта</span>
          </button>
        </div>

        <div class="bm-custom-row">
          <div class="bm-custom-preview" aria-hidden="true"></div>
          <input type="text" class="bm-custom-inp" value="${esc(customGlyph)}" placeholder="Вставьте эмодзи или 1–2 символа (🔥, AI…)" autocomplete="off">
          <button type="button" class="bm-custom-clear" title="Очистить и вернуть авто-иконку"${customGlyph ? '' : ' hidden'}>✕</button>
        </div>

        <div class="bm-emoji-grid" role="group" aria-label="Популярные эмодзи">
          ${BOOKMARK_EMOJI_PRESETS.map((em) => `<button type="button" class="bm-emoji-btn${iconMode === 'custom' && customGlyph === em ? ' active' : ''}" data-em="${esc(em)}" title="${esc(em)}">${esc(em)}</button>`).join('')}
        </div>
      </div>

      <div class="dialog-row inline bm-color-row">
        <span class="dialog-lbl">Цвет акцента</span>
        <div class="bm-color-host"></div>
      </div>
    </div>
    <div class="dialog-actions">
      <button type="button" class="ghost bm-cancel">Отмена</button>
      <button type="submit" class="primary">${isEdit ? 'Сохранить' : 'Добавить'}</button>
    </div>`;

  const prevTile = form.querySelector('.bm-preview-tile');
  const prevIco = form.querySelector('.bm-prev-ico');
  const prevLbl = form.querySelector('.bm-prev-lbl');
  const modeBadge = form.querySelector('.bm-mode-badge');
  const domainHint = form.querySelector('.bm-domain-hint');
  const labelInp = form.querySelector('.bm-inp-label');
  const urlInp = form.querySelector('.bm-inp-url');
  const autoBtn = form.querySelector('.bm-auto-btn');
  const customPreview = form.querySelector('.bm-custom-preview');
  const customInp = form.querySelector('.bm-custom-inp');
  const clearBtn = form.querySelector('.bm-custom-clear');
  const emojiBtns = form.querySelectorAll('.bm-emoji-btn');

  const colorCtrl = createGlassColor({
    value: color,
    onChange: (val) => {
      color = safeColor(val, '#60a5fa');
      prevTile.style.setProperty('--sc', color);
    },
  });
  form.querySelector('.bm-color-host').appendChild(colorCtrl);

  const syncPreview = () => {
    const cleanUrl = safeUrl(url);
    const host = extractDomain(cleanUrl);
    const displayLabel = label.trim() || host || 'Новая ссылка';
    const previewDraft = {
      label: displayLabel,
      url: cleanUrl,
      icon: iconMode === 'custom' ? customGlyph : '',
      iconMode,
      color,
    };

    prevTile.style.setProperty('--sc', color);
    prevLbl.textContent = displayLabel;
    prevIco.innerHTML = renderBookmarkIcon(previewDraft);
    wireFaviconFallbacks(prevIco);

    if (iconMode === 'custom' && customGlyph) {
      modeBadge.textContent = 'Своя иконка';
      customPreview.textContent = customGlyph;
      customPreview.classList.add('has-glyph');
    } else {
      modeBadge.textContent = 'Авто-иконка сайта';
      customPreview.textContent = '✨';
      customPreview.classList.remove('has-glyph');
    }
    domainHint.textContent = host ? host : 'Введите URL для авто-фавиконки';

    autoBtn.classList.toggle('active', iconMode === 'auto');
    autoBtn.setAttribute('aria-pressed', iconMode === 'auto' ? 'true' : 'false');
    clearBtn.hidden = !customInp.value.trim();
    emojiBtns.forEach((btn) => {
      btn.classList.toggle('active', iconMode === 'custom' && btn.dataset.em === customGlyph);
    });
  };

  labelInp.addEventListener('input', () => {
    label = labelInp.value;
    syncPreview();
  });

  urlInp.addEventListener('input', () => {
    url = urlInp.value;
    syncPreview();
  });

  customInp.addEventListener('input', () => {
    const sliced = sliceGraphemes(customInp.value, 2);
    if (customInp.value.trim() && customInp.value.trim() !== sliced) {
      customInp.value = sliced;
    }
    customGlyph = sliced;
    iconMode = customGlyph ? 'custom' : 'auto';
    syncPreview();
  });

  clearBtn.addEventListener('click', () => {
    customInp.value = '';
    customGlyph = '';
    iconMode = 'auto';
    syncPreview();
    customInp.focus();
  });

  autoBtn.addEventListener('click', () => {
    iconMode = 'auto';
    syncPreview();
  });

  emojiBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      customGlyph = btn.dataset.em || '';
      customInp.value = customGlyph;
      iconMode = 'custom';
      syncPreview();
    });
  });

  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  form.querySelector('.dialog-x').addEventListener('click', closeDialog);
  form.querySelector('.bm-cancel').addEventListener('click', closeDialog);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const finalUrl = safeUrl(urlInp.value);
    const host = extractDomain(finalUrl);
    const finalLabel = labelInp.value.trim() || host || 'Ссылка';
    const finalGlyph = iconMode === 'custom' ? sliceGraphemes(customInp.value, 2) : '';
    const finalMode = finalGlyph ? 'custom' : 'auto';
    const finalColor = safeColor(colorCtrl.getValue(), '#60a5fa');

    const payload = {
      label: finalLabel,
      url: finalUrl,
      icon: finalGlyph,
      iconMode: finalMode,
      color: finalColor,
    };

    pushUndo();
    if (!Array.isArray(item.bookmarks)) item.bookmarks = [];
    if (isEdit) {
      item.bookmarks[editIndex] = payload;
    } else {
      item.bookmarks.push(payload);
    }
    closeDialog();
    commit();
  });

  syncPreview();
  back.appendChild(form);
  document.body.appendChild(back);
  dialogEl = back;
  (isEdit ? labelInp : urlInp).focus();
}

function editBookmark(item, index) {
  openBookmarkModal(item, index);
}

function addBookmark(item) {
  openBookmarkModal(item, -1);
}

function itemFields(item) {
  if (item.type === 'shortcut') {
    return [
      { key: 'label', label: 'Название', type: 'text' },
      { key: 'url', label: 'URL', type: 'text', placeholder: 'https://example.com' },
      { key: 'icon', label: 'Символ', type: 'symbol' },
      { key: 'color', label: 'Цвет', type: 'color' },
    ];
  }
  if (item.type === 'clock') {
    return [
      { key: 'showDate', label: 'Показывать дату', type: 'checkbox' },
      { key: 'showSeconds', label: 'Показывать секунды', type: 'checkbox' },
      { key: 'format24', label: '24-часовой формат', type: 'checkbox' },
    ];
  }
  if (item.type === 'progress') {
    return [
      { key: 'label', label: 'Заголовок', type: 'text' },
      { key: 'showEvents', label: 'Показывать события календаря', type: 'checkbox' },
      { key: 'showTimeProgress', label: 'Показывать прогресс времени (День / Неделя / Месяц / Год)', type: 'checkbox' },
      { key: 'bars', label: 'Шкалы времени', type: 'checks', options: [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['year', 'Год']] },
    ];
  }
  if (item.type === 'breathing') {
    return [
      { key: 'label', label: 'Заголовок', type: 'text' },
      { key: 'visualStyle', label: 'Стиль сферы', type: 'select', options: [['plasma', 'Плазма'], ['particles', 'Сфера из частиц']] },
    ];
  }
  if (item.type === 'search') {
    return [
      { key: 'engine', label: 'Поисковик', type: 'select', options: Object.entries(ENGINES).map(([k, v]) => [k, v.label]) },
      { key: 'aiEngine', label: 'Нейросеть (AI Mode)', type: 'select', options: Object.entries(AI_ENGINES).map(([k, v]) => [k, v.label]) },
    ];
  }
  if (item.type === 'coinflip') {
    return [
      { key: 'label', label: 'Заголовок', type: 'text' },
      {
        key: 'skin',
        label: 'Скин монеты',
        type: 'select',
        options: Object.values(COIN_SKINS).map((s) => [s.id, s.name]),
      },
    ];
  }
  if (item.type === 'pomodoro') {
    return [
      { key: 'label', label: 'Заголовок', type: 'text' },
      { key: 'timerMin', label: 'Таймер — минуты (0–180)', type: 'text', placeholder: '5' },
      { key: 'timerSec', label: 'Таймер — секунды (0–59)', type: 'text', placeholder: '0' },
      { key: 'workMin', label: 'Помодоро: фокус (минут)', type: 'text', placeholder: '25' },
      { key: 'shortMin', label: 'Помодоро: перерыв (минут)', type: 'text', placeholder: '5' },
      { key: 'longMin', label: 'Помодоро: отдых (минут)', type: 'text', placeholder: '15' },
    ];
  }
  if (item.type === 'photo') {
    return [
      { key: 'label', label: 'Заголовок', type: 'text' },
      { key: 'fit', label: 'Заполнение кадра', type: 'select', options: [['cover', 'Заполнить (cover)'], ['contain', 'Вместить целиком (contain)']] },
      { key: 'intervalSec', label: 'Автосмена слайдов', type: 'select', options: [['0', 'Выключена'], ['10', 'Каждые 10 сек'], ['30', 'Каждые 30 сек'], ['60', 'Каждую минуту']] },
    ];
  }
  return [{ key: 'label', label: 'Заголовок', type: 'text' }];
}

function closeExpandModal() {
  if (!expandEl) return;
  expandEl.querySelectorAll('.card').forEach((c) => {
    if (typeof c._cleanup === 'function') {
      try { c._cleanup(); } catch (_) {}
      c._cleanup = null;
    }
  });
  expandEl.remove();
  expandEl = null;
  expandedItemId = null;
  render();
  saveOnly();
}

function openExpandModal(item) {
  if (!item || !EXPANDABLE_TYPES.has(item.type)) return;
  closeExpandModal();
  closeMenu();
  closeSettings();

  const def = defOf(item.type);
  const back = document.createElement('div');
  back.className = 'expand-backdrop';

  const modal = document.createElement('div');
  modal.className = 'expand-modal';
  modal.dataset.widgetType = item.type;

  const head = document.createElement('div');
  head.className = 'expand-head';
  head.innerHTML = `
    <div class="expand-head-left">
      <span class="dialog-ico">${widgetIcon(item.type)}</span>
      <div>
        <strong>${esc(item.label || def.name)}</strong>
        <span class="expand-sub">${esc(def.name)} · Полноэкранный режим</span>
      </div>
    </div>
    <div class="expand-head-right">
      <button type="button" class="ghost expand-edit-btn">Настроить</button>
      <button type="button" class="mp-close expand-close-btn" title="Свернуть (Esc)">✕</button>
    </div>`;

  const stage = document.createElement('div');
  stage.className = 'expand-stage';

  const card = document.createElement('div');
  card.className = `card ${item.type} expanded-card`;
  card.dataset.id = item.id;
  const content = document.createElement('div');
  content.className = 'card-body';
  content.innerHTML = renderCardContent(item, true);
  card.appendChild(content);
  stage.appendChild(card);

  modal.appendChild(head);
  modal.appendChild(stage);
  back.appendChild(modal);
  document.body.appendChild(back);

  attachWidgets(card, item, true);

  // Studio full-screen toolbars for Kanban, Todo, and Market (live-synced via _reapplyExpFilter)
  if (item.type === 'kanban') {
    ensureKanbanSchema(item);
    const bar = document.createElement('div');
    bar.className = 'exp-tool-bar';
    bar.innerHTML = `
      <input type="text" class="exp-filter-inp" placeholder="Поиск по задачам, тегам…">
      <div class="exp-filter-pills">
        <button type="button" class="exp-pill active" data-pr="all">Все</button>
        <button type="button" class="exp-pill" data-pr="critical">Critical</button>
        <button type="button" class="exp-pill" data-pr="major">Major</button>
        <button type="button" class="exp-pill" data-pr="normal">Normal</button>
        <button type="button" class="exp-pill" data-pr="low">Low</button>
      </div>
      <button type="button" class="ghost exp-clear-kb-done">Очистить «Завершено»</button>`;
    content.prepend(bar);
    let pr = 'all';
    const applyKbFilter = () => {
      const q = bar.querySelector('.exp-filter-inp').value.trim().toLowerCase();
      card.querySelectorAll('.kanban-task').forEach((c) => {
        const matchText = !q || c.textContent.toLowerCase().includes(q);
        const matchPr = pr === 'all' || c.dataset.prio === pr;
        c.style.display = (matchText && matchPr) ? '' : 'none';
      });
    };
    card._reapplyExpFilter = applyKbFilter;
    bar.querySelector('.exp-filter-inp').addEventListener('input', applyKbFilter);
    bar.querySelectorAll('.exp-pill').forEach((p) => p.addEventListener('click', () => {
      pr = p.dataset.pr;
      bar.querySelectorAll('.exp-pill').forEach((x) => x.classList.toggle('active', x === p));
      applyKbFilter();
    }));
    bar.querySelector('.exp-clear-kb-done').addEventListener('click', () => {
      if (!Array.isArray(item.tasks) || !item.columns?.length) return;
      const lastColId = item.columns[item.columns.length - 1].id;
      const before = item.tasks.length;
      pushUndo();
      item.tasks = item.tasks.filter((t) => t.col !== lastColId);
      if (item.tasks.length < before) {
        saveOnly();
        rerenderCard(item);
        toast('Колонка «Завершено» очищена');
      }
    });
  } else if (item.type === 'todo') {
    const bar = document.createElement('div');
    bar.className = 'exp-tool-bar';
    bar.innerHTML = `
      <div class="exp-filter-pills">
        <button type="button" class="exp-pill active" data-tf="all">Все</button>
        <button type="button" class="exp-pill" data-tf="active">Активные</button>
        <button type="button" class="exp-pill" data-tf="done">Выполненные</button>
      </div>
      <button type="button" class="ghost exp-clear-done">Очистить выполненные</button>`;
    content.prepend(bar);
    let tf = 'all';
    const applyTf = () => {
      card.querySelectorAll('.todo-row').forEach((r) => {
        const isDone = r.classList.contains('done');
        r.style.display = (tf === 'all' || (tf === 'done' && isDone) || (tf === 'active' && !isDone)) ? '' : 'none';
      });
    };
    card._reapplyExpFilter = applyTf;
    bar.querySelectorAll('.exp-pill').forEach((p) => p.addEventListener('click', () => {
      tf = p.dataset.tf;
      bar.querySelectorAll('.exp-pill').forEach((x) => x.classList.toggle('active', x === p));
      applyTf();
    }));
    bar.querySelector('.exp-clear-done').addEventListener('click', () => {
      if (!Array.isArray(item.todos)) return;
      pushUndo();
      item.todos = item.todos.filter((t) => !t.done);
      saveOnly();
      rerenderCard(item);
      toast('Выполненные задачи очищены');
    });
  }

  head.querySelector('.expand-close-btn').onclick = closeExpandModal;
  head.querySelector('.expand-edit-btn').onclick = () => {
    closeExpandModal();
    openItemEditor(item);
  };
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeExpandModal(); });

  expandEl = back;
  expandedItemId = item.id;
  modal.tabIndex = -1;
  requestAnimationFrame(() => { back.classList.add('show'); modal.focus({ preventScroll: true }); });
}

function openItemEditor(item) {
  if (item.type === 'weather') { openCityPickerModal(item, widgetCtx); return; }
  const def = defOf(item.type);
  const fields = itemFields(item);
  const values = {};
  for (const f of fields) values[f.key] = item[f.key];

  // GridPeek-inspired size presets clamped to widget's min/max
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rawPresets = [
    { id: 'compact', label: 'Компакт', span: [def.min[0], def.min[1]] },
    { id: 'std', label: 'Стандарт', span: [def.span[0], def.span[1]] },
    { id: 'wide', label: 'Широкий', span: [clamp(def.span[0] + 3, def.min[0], def.max[0]), def.span[1]] },
    { id: 'large', label: 'Большой', span: [clamp(def.span[0] + 3, def.min[0], def.max[0]), clamp(def.span[1] + 2, def.min[1], def.max[1])] },
  ];
  const seen = new Set();
  const presets = rawPresets.filter((p) => {
    const k = p.span.join('x');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  let pickedSpan = sizeOf(item).slice();
  let draftWorldClocks = item.type === 'clock'
    ? (Array.isArray(item.worldClocks) ? item.worldClocks.map((c) => ({ ...c })) : [])
    : null;
  if (item.type === 'photo') {
    values.intervalSec = String(Number(item.intervalSec) || 0);
  }

  openDialog(`Настройка: ${def.name}`, fields, values, (out) => {
    pushUndo();
    Object.assign(item, out);
    if (item.type === 'clock' && Array.isArray(draftWorldClocks)) {
      item.worldClocks = draftWorldClocks.slice(0, 6);
    }
    if (item.type === 'photo') {
      item.intervalSec = Math.max(0, Math.floor(Number(out.intervalSec) || 0));
      item.fit = out.fit === 'contain' ? 'contain' : 'cover';
    }
    if (item.type === 'pomodoro') {
      const tMin = Math.max(0, Math.min(180, Math.floor(Number(out.timerMin) || 0)));
      let tSec = Math.max(0, Math.min(59, Math.floor(Number(out.timerSec) || 0)));
      if (tMin === 0 && tSec === 0) tSec = 30;
      item.timerMin = tMin;
      item.timerSec = tSec;
      item.workMin = Math.max(1, Math.min(180, Number(out.workMin) || 25));
      item.shortMin = Math.max(1, Math.min(60, Number(out.shortMin) || 5));
      item.longMin = Math.max(1, Math.min(90, Number(out.longMin) || 15));
    }
    if (item.type === 'coinflip') {
      item.skin = COIN_SKINS[out.skin] ? out.skin : 'yesno';
    }
    if (item.type === 'progress' && (!out.bars || !out.bars.length)) item.bars = ['day', 'week', 'month', 'year'];
    item.span = pickedSpan.slice();
    fixItemSpan(item, gridCols, maxRows);
    commit();
  }, widgetIcon(item.type));

  // Inject GridPeek-style Size Preset strip + World Clocks editor + Expand/Delete controls into the open dialog
  const form = dialogEl?.querySelector('.dialog');
  const bodyBox = form?.querySelector('.dialog-body');
  const actionsBar = form?.querySelector('.dialog-actions');

  if (bodyBox && item.type === 'clock' && Array.isArray(draftWorldClocks)) {
    const wcBox = document.createElement('div');
    wcBox.className = 'dialog-row wc-editor-row';
    wcBox.innerHTML = `
      <div class="wc-ed-head">
        <span class="dialog-lbl">Мировые часы</span>
        <span class="wc-ed-count">0 / 6</span>
      </div>
      <div class="wc-ed-add">
        <div class="wc-ed-sel-host"></div>
        <button type="button" class="ghost wc-ed-add-btn">Добавить</button>
      </div>
      <div class="wc-ed-list"></div>`;

    const selHost = wcBox.querySelector('.wc-ed-sel-host');
    const addBtn = wcBox.querySelector('.wc-ed-add-btn');
    const listEl = wcBox.querySelector('.wc-ed-list');
    const countEl = wcBox.querySelector('.wc-ed-count');

    const presetOptions = WORLD_CLOCK_PRESETS.map((p, idx) => ({
      value: `${idx}:${p.timeZone}`,
      label: p.label,
      sub: p.sub,
      preset: p,
    }));

    const citySelect = createGlassSelect({
      options: presetOptions,
      value: presetOptions[0].value,
      compact: true,
      searchable: true,
      searchPlaceholder: 'Найти город или пояс…',
    });
    selHost.appendChild(citySelect);

    const renderWcList = () => {
      countEl.textContent = `${draftWorldClocks.length} / 6`;
      addBtn.disabled = draftWorldClocks.length >= 6;
      if (!draftWorldClocks.length) {
        listEl.innerHTML = '<div class="wc-ed-empty">Города не добавлены — часы остаются минималистичными</div>';
        return;
      }
      const now = new Date();
      listEl.innerHTML = draftWorldClocks.map((wc) => {
        const info = worldClockParts(wc, item, now);
        return `<div class="wc-ed-item" data-id="${esc(wc.id)}">
          <div class="wc-ed-item-main">
            <strong>${esc(wc.label)}</strong>
            <small>${esc(wc.timeZone)} · ${esc(info.time)} (${esc(info.diff)})</small>
          </div>
          <button type="button" class="wc-ed-del" data-del="${esc(wc.id)}" title="Удалить">✕</button>
        </div>`;
      }).join('');
      listEl.querySelectorAll('.wc-ed-del').forEach((btn) => {
        btn.onclick = () => {
          draftWorldClocks = draftWorldClocks.filter((c) => c.id !== btn.dataset.del);
          renderWcList();
        };
      });
    };

    addBtn.onclick = () => {
      if (draftWorldClocks.length >= 6) return;
      const val = citySelect.getValue();
      const opt = presetOptions.find((o) => o.value === val);
      if (!opt) return;
      const p = opt.preset;
      if (draftWorldClocks.some((c) => c.label === p.label && c.timeZone === p.timeZone)) {
        toast(`Город «${p.label}» уже добавлен`);
        return;
      }
      draftWorldClocks.push({ id: uid(), label: p.label, timeZone: p.timeZone });
      renderWcList();
    };

    renderWcList();
    bodyBox.appendChild(wcBox);
  }
  if (bodyBox && presets.length > 1) {
    const sizeRow = document.createElement('div');
    sizeRow.className = 'dialog-row';
    sizeRow.innerHTML = `<span class="dialog-lbl">Размер на сетке</span><div class="size-presets"></div>`;
    const strip = sizeRow.querySelector('.size-presets');
    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `size-preset-btn${pickedSpan[0] === p.span[0] && pickedSpan[1] === p.span[1] ? ' active' : ''}`;
      b.innerHTML = `<span>${p.label}</span><small>${p.span[0]}×${p.span[1]}</small>`;
      b.onclick = () => {
        pickedSpan = p.span.slice();
        strip.querySelectorAll('.size-preset-btn').forEach((x) => x.classList.toggle('active', x === b));
      };
      strip.appendChild(b);
    }
    bodyBox.appendChild(sizeRow);
  }
  if (actionsBar) {
    const leftBtns = document.createElement('div');
    leftBtns.className = 'dialog-actions-left';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ghost danger-btn';
    delBtn.textContent = 'Удалить';
    delBtn.onclick = () => {
      closeDialog();
      pushUndo();
      activePage.items = activePage.items.filter((x) => x.id !== item.id);
      commit();
      toast('Виджет удалён');
    };
    leftBtns.appendChild(delBtn);
    if (EXPANDABLE_TYPES.has(item.type)) {
      const expQuick = document.createElement('button');
      expQuick.type = 'button';
      expQuick.className = 'ghost';
      expQuick.textContent = 'На весь экран';
      expQuick.onclick = () => { closeDialog(); openExpandModal(item); };
      leftBtns.appendChild(expQuick);
    }
    actionsBar.prepend(leftBtns);
  }
}

// ---------- Premium Glass Settings Drawer (100% custom controls) ----------
function closeSettings() {
  closeUiPopovers();
  if (!settingsEl) return;
  settingsEl.remove();
  settingsEl = null;
  settingsBtn?.classList.remove('on');
}

function openSettings(initialPane = 'pane-palette') {
  closeSettings(); closeMenu(); closeExpandModal();
  const s = state.settings;
  if (!s.themeStyles || typeof s.themeStyles !== 'object') s.themeStyles = defaultThemeStyles();
  if (!s.background || typeof s.background !== 'object') {
    s.background = { type: 'theme', value: '' };
  }
  if (s.background.type === 'clay') s.background.type = 'theme';
  if (s.background.type === 'image') s.background.type = 'media';
  if (!['theme', 'color', 'media'].includes(s.background.type)) s.background.type = 'theme';
  if (typeof s.background.dim !== 'number') s.background.dim = 18;
  if (typeof s.background.blur !== 'number') s.background.blur = 0;
  if (typeof s.background.adaptive !== 'boolean') s.background.adaptive = true;
  if (!['subtle', 'balanced', 'vivid'].includes(s.background.adaptiveIntensity)) s.background.adaptiveIntensity = 'balanced';
  if (typeof s.background.adaptiveSurfaces !== 'boolean') s.background.adaptiveSurfaces = true;
  const bg = s.background;
  const cfg = resolveThemeConfig(s);
  const isGta = cfg.themeId === 'gta6';

  const getDefaultBgColor = (curCfg) => {
    const styleDesk = curCfg.effectiveStyle?.preview?.desk;
    if (curCfg.themeId === 'gta6') return '#15161A';
    if (curCfg.themeId === 'liquid') return /^#[0-9a-f]{6}$/i.test(String(styleDesk || '')) ? styleDesk : '#101218';
    if (curCfg.themeId === 'nothing') return '#0E0F12';
    return '#DFD3C5';
  };

  const checkSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const slidersSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2.2" fill="currentColor"/></svg>';

  const getPreviewStyles = () => ({
    clayStyle: THEMES.clay.styles.find((x) => x.id === s.themeStyles.clay) || THEMES.clay.styles[0],
    gtaEffStyle: resolveThemeConfig({ ...s, theme: 'gta6' }).effectiveStyle,
    liquidEffStyle: resolveThemeConfig({ ...s, theme: 'liquid' }).effectiveStyle,
    nothingEffStyle: resolveThemeConfig({ ...s, theme: 'nothing' }).effectiveStyle,
  });

  const renderThemeCardsHtml = () => {
    const curTheme = resolveThemeConfig(s).themeId;
    const { clayStyle, gtaEffStyle, liquidEffStyle, nothingEffStyle } = getPreviewStyles();
    return `
      <button type="button" class="theme-card${curTheme === 'clay' ? ' active' : ''}" data-theme-id="clay">
        <div class="tc-stage stage-clay" style="--tc-desk:${clayStyle.preview.desk};--tc-panel:${clayStyle.preview.panel};--tc-card:${clayStyle.preview.card};--tc-accent:${clayStyle.preview.accent};--tc-note:${clayStyle.preview.note}">
          <div class="tc-mini-bar">
            <div class="tc-mini-tabs"><span class="tc-mini-tab on"></span><span class="tc-mini-tab"></span></div>
            <span class="tc-mini-cta"></span>
          </div>
          <div class="tc-mini-grid">
            <span class="tc-mini-card"></span>
            <span class="tc-mini-card note"></span>
            <span class="tc-mini-card"></span>
          </div>
        </div>
        <div class="tc-foot">
          <span class="tc-meta">
            <span class="tc-name">${esc(THEMES.clay.name)}</span>
            <span class="tc-desc">${esc(THEMES.clay.tagline)}</span>
          </span>
          <span class="tc-check">${checkSvg}</span>
        </div>
      </button>
      <button type="button" class="theme-card${curTheme === 'gta6' ? ' active' : ''}" data-theme-id="gta6">
        <div class="tc-stage stage-gta6" style="--tc-accent:${gtaEffStyle.accent}">
          <div class="tc-stage-bg" style="background-image:url('${esc(gtaEffStyle.bgImage || 'assets/gta6/bg_day.jpg')}')"></div>
          <div class="tc-stage-scrim"></div>
          <div class="tc-mini-bar">
            <div class="tc-mini-tabs"><span class="tc-mini-tab on"></span><span class="tc-mini-tab"></span></div>
            <span class="tc-mini-cta"></span>
          </div>
          <div class="tc-mini-grid">
            <span class="tc-mini-card"></span>
            <span class="tc-mini-card hi"></span>
            <span class="tc-mini-card"></span>
          </div>
        </div>
        <div class="tc-foot">
          <span class="tc-meta">
            <span class="tc-name">${esc(THEMES.gta6.name)}</span>
            <span class="tc-desc">${esc(THEMES.gta6.tagline)}</span>
          </span>
          <span class="tc-check">${checkSvg}</span>
        </div>
      </button>
      <button type="button" class="theme-card${curTheme === 'liquid' ? ' active' : ''}" data-theme-id="liquid">
        <div class="tc-stage stage-liquid" style="--tc-desk:${liquidEffStyle.preview.desk};--tc-accent:${liquidEffStyle.accent}">
          <div class="tc-mini-bar">
            <div class="tc-mini-tabs"><span class="tc-mini-tab on"></span><span class="tc-mini-tab"></span></div>
            <span class="tc-mini-cta"></span>
          </div>
          <div class="tc-mini-grid">
            <span class="tc-mini-card"></span>
            <span class="tc-mini-card hi"></span>
            <span class="tc-mini-card"></span>
          </div>
        </div>
        <div class="tc-foot">
          <span class="tc-meta">
            <span class="tc-name">${esc(THEMES.liquid.name)}</span>
            <span class="tc-desc">${esc(THEMES.liquid.tagline)}</span>
          </span>
          <span class="tc-check">${checkSvg}</span>
        </div>
      </button>
      <button type="button" class="theme-card${curTheme === 'nothing' ? ' active' : ''}" data-theme-id="nothing">
        <div class="tc-stage stage-nothing" style="--tc-accent:${nothingEffStyle.accent}">
          <div class="tc-mini-bar">
            <div class="tc-mini-tabs"><span class="tc-mini-tab on"></span><span class="tc-mini-tab"></span></div>
            <span class="tc-mini-cta"></span>
          </div>
          <div class="tc-mini-grid">
            <span class="tc-mini-card dot"></span>
            <span class="tc-mini-card"></span>
            <span class="tc-mini-card"></span>
          </div>
        </div>
        <div class="tc-foot">
          <span class="tc-meta">
            <span class="tc-name">${esc(THEMES.nothing.name)}</span>
            <span class="tc-desc">${esc(THEMES.nothing.tagline)}</span>
          </span>
          <span class="tc-check">${checkSvg}</span>
        </div>
      </button>`;
  };

  const renderStyleStudioHtml = () => {
    const cur = resolveThemeConfig(s);
    const styles = cur.theme.styles;
    if (!styles || styles.length <= 1) return '';
    const cols = styles.length === 4 ? 4 : 3;
    const liveBadge = cur.themeId === 'gta6' && cur.styleId === 'auto'
      ? `<span class="style-studio-live">Сейчас: ${esc(cur.effectiveStyle.label)}</span>`
      : `<span class="style-studio-live">${esc(cur.selectedStyle.toneLabel || cur.selectedStyle.label)}</span>`;

    return `
      <div class="style-studio">
        <div class="style-studio-head">
          <span class="style-studio-title">Стиль темы · ${esc(cur.theme.name)}</span>
          ${liveBadge}
        </div>
        <div class="style-grid" style="--style-cols:${cols}">
          ${styles.map((st) => {
            const active = cur.styleId === st.id;
            const toneKey = st.tone === 'dark' && cur.themeId === 'gta6' ? 'night' : (GTA_TONE_ICONS[st.tone] ? st.tone : 'light');
            const hasPhoto = Boolean(st.bgImage);
            const visStyle = hasPhoto
              ? `background-image:url('${esc(st.bgImage)}');--st-accent:${st.accent}`
              : `--st-desk:${st.preview.desk};--st-accent:${st.accent}`;
            return `
              <button type="button" class="style-tile${active ? ' active' : ''}" data-style-id="${esc(st.id)}">
                <span class="st-visual${hasPhoto ? ' has-photo' : ''}" style="${visStyle}">
                  <span class="st-chip-stack">
                    ${hasPhoto ? '' : `<span class="st-chip" style="background:${st.preview.card}"></span><span class="st-chip" style="background:${st.preview.note}"></span>`}
                  </span>
                  <span class="st-tone-ico">${GTA_TONE_ICONS[toneKey]}</span>
                  <span class="st-accent-bar"></span>
                </span>
                <span class="st-meta">
                  <span class="st-label">${esc(st.label)}</span>
                  <span class="st-tone">${esc(st.toneLabel || '')}</span>
                </span>
              </button>`;
          }).join('')}
        </div>
        <div class="style-studio-desc">${esc(cur.selectedStyle.desc)}</div>
      </div>`;
  };

  const back = document.createElement('div');
  back.className = 'dialog-back settings-backdrop';

  const el = document.createElement('div');
  el.className = `settings-modal${isGta ? ' modal-pause-editorial' : ''}`;
  el.innerHTML = `
    <div class="settings-head">
      <div class="settings-head-left">
        <span class="dialog-ico">${slidersSvg}</span>
        <div>
          <strong class="settings-title-text">Настройки · ${esc(cfg.theme.name)}</strong>
          <div class="settings-sub">Изменения применяются мгновенно</div>
        </div>
      </div>
      <button type="button" class="mp-close settings-close" title="Закрыть (Esc)">✕</button>
    </div>
    <div class="settings-split">
      <nav class="settings-rail" aria-label="Разделы настроек">
        <button type="button" class="set-nav-btn${initialPane === 'pane-palette' ? ' active' : ''}" data-pane="pane-palette">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>
          <span>Тема и стиль</span>
        </button>
        <button type="button" class="set-nav-btn${initialPane === 'pane-surface' ? ' active' : ''}" data-pane="pane-surface">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/></svg>
          <span>Фон и материалы</span>
        </button>
        <button type="button" class="set-nav-btn${initialPane === 'pane-backup' ? ' active' : ''}" data-pane="pane-backup">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          <span>Бэкап и клавиши</span>
        </button>
        <button type="button" class="set-nav-btn${initialPane === 'pane-updates' ? ' active' : ''}" data-pane="pane-updates">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
          <span>Обновления</span>
          <span class="set-nav-dot" aria-hidden="true"${latestUpdateInfo?.hasUpdate ? '' : ' hidden'}></span>
        </button>
      </nav>

      <div class="settings-panes">
        <div class="set-pane${initialPane === 'pane-palette' ? ' active' : ''}" id="pane-palette">
          <div class="set-section">Тема оформления</div>
          <div class="theme-gallery">${renderThemeCardsHtml()}</div>
          <div class="host-style-studio">${renderStyleStudioHtml()}</div>
          <div class="settings-row"><span>Акцентный цвет</span><div class="host-accent"></div></div>
          <div class="host-theme-palette-opts"></div>
        </div>

        <div class="set-pane${initialPane === 'pane-surface' ? ' active' : ''}" id="pane-surface">
          <div class="set-section">Обои и поверхность рабочего стола</div>
          <div class="host-wallpaper-studio"></div>
          <div class="host-theme-surface-opts"></div>
          <div class="set-section">Плавающий поиск Home Desk</div>
          <div class="settings-row">
            <span>Горячая клавиша поверх сайтов</span>
            <div class="host-launcher-key" style="display:flex;align-items:center;gap:8px">
              <kbd class="launcher-cur-kbd" style="font-family:var(--mono);font-size:11.5px;padding:3px 8px;border-radius:7px;background:var(--well);border:1px solid var(--border);color:var(--ink)">Alt+T</kbd>
              <button type="button" class="ghost set-change-launcher-key">Изменить…</button>
            </div>
          </div>
          <div class="settings-row"><span>Открывать по Enter</span><div class="host-launcher-open"></div></div>
          <div class="settings-row"><span>Поисковик по умолчанию</span><div class="host-launcher-engine"></div></div>
          <div class="settings-row"><span>Живые подсказки поиска</span><div class="host-launcher-sugg"></div></div>
          <div class="settings-row"><span>История и закладки Chrome</span><div class="host-launcher-hist"></div></div>
          <div class="set-section">Индикатор сети</div>
          <div class="settings-row"><span>Капсула в углу экрана</span><div class="host-net-badge"></div></div>
          <div class="settings-row"><span>Метрика в капсуле</span><div class="host-net-metric"></div></div>
        </div>

        <div class="set-pane${initialPane === 'pane-backup' ? ' active' : ''}" id="pane-backup">
          <div class="set-section">Резервная копия</div>
          <p class="set-note">Все страницы, виджеты, заметки и сниппеты хранятся локально в браузере. Можно сохранить резервную копию в JSON.</p>
          <div class="set-backup">
            <button type="button" class="ghost set-export">Экспорт JSON</button>
            <button type="button" class="ghost set-import">Импорт JSON</button>
            <input type="file" class="set-import-file" accept=".json,application/json" hidden>
          </div>
          <div class="set-section">Горячие клавиши</div>
          <div class="kbd-list">
            <div class="kbd-row"><span>Плавающий Zen-поиск (везде)</span><kbd>Alt+T</kbd></div>
            <div class="kbd-row"><span>Командная палитра (доска)</span><kbd>Ctrl+K</kbd></div>
            <div class="kbd-row"><span>Авто-выравнивание (Bento)</span><kbd>T</kbd></div>
            <div class="kbd-row"><span>Zen-режим фокуса</span><kbd>F</kbd></div>
            <div class="kbd-row"><span>Добавить виджет</span><kbd>N</kbd></div>
            <div class="kbd-row"><span>Режим сетки</span><kbd>E</kbd></div>
            <div class="kbd-row"><span>Фокус на поиске</span><kbd>/</kbd></div>
            <div class="kbd-row"><span>Страница по номеру</span><kbd>1 – 9</kbd></div>
            <div class="kbd-row"><span>Пред. / След. страница</span><kbd>[ / ]</kbd></div>
            <div class="kbd-row"><span>Отменить / Повторить</span><kbd>Ctrl+Z / Y</kbd></div>
            <div class="kbd-row"><span>Шпаргалка клавиш</span><kbd>?</kbd></div>
          </div>
          <div class="set-section">Знакомство с Home Desk</div>
          <div class="settings-row">
            <span>Приветственный мини-гид</span>
            <button type="button" class="ghost set-open-guide">Открыть гид</button>
          </div>
        </div>

        <div class="set-pane${initialPane === 'pane-updates' ? ' active' : ''}" id="pane-updates">
          <div class="set-section">Обновления через GitHub</div>
          <div class="host-updates-panel"></div>
        </div>
      </div>
    </div>`;

  // Tab switching
  el.querySelectorAll('.set-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      el.querySelectorAll('.set-nav-btn').forEach((x) => x.classList.toggle('active', x === btn));
      el.querySelectorAll('.set-pane').forEach((p) => p.classList.toggle('active', p.id === btn.dataset.pane));
    });
  });

  const wpHost = el.querySelector('.host-wallpaper-studio');
  let wpUrlBarOpen = Boolean(bg.type === 'media' && !bg.mediaId && bg.value);
  let wpItemsCache = [];
  let wpTotalBytes = 0;

  const WP_ICONS = {
    theme: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z"/><path d="m3 12 9 4.5 9-4.5"/></svg>',
    media: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/></svg>',
    color: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V20.5"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  };

  const handleUploadFiles = async (fileList, dropEl) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    if (dropEl) dropEl.classList.add('is-busy');
    let lastAdded = null;
    try {
      for (const file of files) {
        if (file.size > MAX_RECOMMENDED_BYTES) {
          toast(`Файл «${file.name}» больше 150 МБ — сожми его для плавной работы`);
          continue;
        }
        try {
          const item = await addWallpaperFile(file);
          lastAdded = item;
        } catch (err) {
          toast(err?.message || `Не удалось загрузить ${file.name}`);
        }
      }
      if (lastAdded) {
        bg.type = 'media';
        bg.mediaId = lastAdded.id;
        bg.value = '';
        bg.adaptiveSwatch = '';
        bg.cachedPalette = lastAdded.palette || null;
        if (lastAdded.palette && typeof lastAdded.palette.recommendedDim === 'number') {
          bg.dim = lastAdded.palette.recommendedDim;
        }
        applyBackground();
        saveOnly();
        toast(lastAdded.kind === 'video' ? 'Видео-обои добавлены' : lastAdded.kind === 'gif' ? 'GIF-обои добавлены' : 'Обои добавлены');
      }
      await refreshWpGalleryData();
      renderWallpaperStudio();
    } finally {
      if (dropEl) dropEl.classList.remove('is-busy');
    }
  };

  const refreshWpGalleryData = async () => {
    wpItemsCache = await listWallpapers();
    wpTotalBytes = await getWallpapersTotalBytes();
  };

  const renderWallpaperStudio = () => {
    if (!wpHost) return;
    const curCfg = resolveThemeConfig(s);
    const themeBgName = THEME_BG_LABELS[curCfg.themeId] || THEME_BG_LABELS.clay;
    const activeItem = wpItemsCache.find((x) => x.id === bg.mediaId) || null;
    const isVideoActive = activeItem?.kind === 'video' || (bg.type === 'media' && !bg.mediaId && /\.(mp4|webm|ogg)(\?.*)?$/i.test(String(bg.value || '')));

    wpHost.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'wp-studio';

    // 1. Segmented Source Switcher
    const seg = document.createElement('div');
    seg.className = 'wp-seg';
    const modes = [
      { id: 'theme', label: 'Фон темы', title: themeBgName, icon: WP_ICONS.theme },
      { id: 'media', label: 'Свои обои', icon: WP_ICONS.media },
      { id: 'color', label: 'Цвет', icon: WP_ICONS.color },
    ];
    for (const m of modes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wp-seg-btn${bg.type === m.id ? ' active' : ''}`;
      if (m.title) btn.title = m.title;
      btn.innerHTML = `${m.icon}<span>${esc(m.label)}</span>`;
      btn.addEventListener('click', () => {
        if (bg.type === m.id) return;
        bg.type = m.id;
        if (bg.type === 'color' && !/^#[0-9a-f]{6}$/i.test(bg.value)) {
          bg.value = getDefaultBgColor(resolveThemeConfig(s));
        }
        if (bg.type === 'media' && !bg.mediaId && !bg.value && wpItemsCache.length) {
          bg.mediaId = wpItemsCache[0].id;
          bg.cachedPalette = wpItemsCache[0].palette || null;
        }
        applyBackground();
        saveOnly();
        renderWallpaperStudio();
      });
      seg.appendChild(btn);
    }
    wrap.appendChild(seg);

    // 2. Solid Color Panel
    if (bg.type === 'color') {
      const row = document.createElement('div');
      row.className = 'settings-row';
      const lbl = document.createElement('span');
      lbl.textContent = 'Цвет фона';
      const c = createGlassColor({
        value: /^#[0-9a-f]{6}$/i.test(bg.value) ? bg.value : getDefaultBgColor(curCfg),
        onChange: (hex) => { bg.value = hex; applyBackground(); saveOnly(); },
      });
      row.appendChild(lbl);
      row.appendChild(c);
      wrap.appendChild(row);
      wpHost.appendChild(wrap);
      return;
    }

    // 3. Theme Native Background (nothing extra)
    if (bg.type === 'theme') {
      wpHost.appendChild(wrap);
      return;
    }

    // 4. Media Wallpaper Studio (Images, GIFs, Videos + Adaptive OKLCH Palette)
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.multiple = true;
    fileInput.accept = ACCEPTED_MEDIA_TYPES.join(',');
    fileInput.hidden = true;
    wrap.appendChild(fileInput);

    const drop = document.createElement('div');
    drop.className = 'wp-dropzone';
    const usageText = wpItemsCache.length
      ? `${wpItemsCache.length} шт. · ${formatBytes(wpTotalBytes)} локально`
      : 'JPG, PNG, WebP, GIF, MP4, WebM · хранятся локально';
    drop.innerHTML = `
      <div class="wp-drop-left">
        <span class="wp-drop-ico">${WP_ICONS.upload}</span>
        <div class="wp-drop-copy">
          <span class="wp-drop-title">Загрузить фото, GIF или видео</span>
          <span class="wp-drop-sub">${esc(usageText)}</span>
        </div>
      </div>
      <div class="wp-drop-actions">
        <button type="button" class="wp-mini-btn wp-url-toggle${wpUrlBarOpen ? ' active' : ''}" title="Вставить прямую ссылку">URL</button>
        <button type="button" class="wp-mini-btn primary wp-pick-btn">Выбрать</button>
      </div>`;

    drop.addEventListener('click', (e) => {
      if (e.target.closest('.wp-url-toggle')) return;
      fileInput.click();
    });
    drop.querySelector('.wp-url-toggle').addEventListener('click', (e) => {
      e.stopPropagation();
      wpUrlBarOpen = !wpUrlBarOpen;
      renderWallpaperStudio();
    });
    drop.addEventListener('dragover', (e) => {
      e.preventDefault();
      drop.classList.add('is-dragover');
    });
    drop.addEventListener('dragleave', () => drop.classList.remove('is-dragover'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('is-dragover');
      handleUploadFiles(e.dataTransfer?.files, drop);
    });
    fileInput.addEventListener('change', () => {
      handleUploadFiles(fileInput.files, drop);
      fileInput.value = '';
    });
    wrap.appendChild(drop);

    // Optional Direct URL input
    const urlBar = document.createElement('div');
    urlBar.className = 'wp-url-bar';
    urlBar.hidden = !wpUrlBarOpen;
    const urlInp = document.createElement('input');
    urlInp.type = 'url';
    urlInp.placeholder = 'https://…/wallpaper.jpg, .gif или .mp4';
    urlInp.value = !bg.mediaId ? (bg.value || '') : '';
    const urlApply = document.createElement('button');
    urlApply.type = 'button';
    urlApply.className = 'wp-mini-btn';
    urlApply.textContent = 'Применить';
    const applyUrlWallpaper = async () => {
      const v = urlInp.value.trim();
      if (!v) return;
      bg.type = 'media';
      bg.mediaId = '';
      bg.value = v;
      bg.adaptiveSwatch = '';
      applyBackground();
      saveOnly();
      const pal = await extractPaletteFromUrl(v);
      if (pal && !bg.mediaId && bg.value === v) {
        bg.cachedPalette = pal;
        syncAdaptivePaletteForBackground();
        saveOnly();
        renderWallpaperStudio();
      }
    };
    urlApply.addEventListener('click', applyUrlWallpaper);
    urlInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') applyUrlWallpaper(); });
    urlBar.appendChild(urlInp);
    urlBar.appendChild(urlApply);
    wrap.appendChild(urlBar);

    // Gallery Grid
    if (wpItemsCache.length) {
      const grid = document.createElement('div');
      grid.className = 'wp-gallery';
      for (const item of wpItemsCache) {
        const isActive = bg.mediaId === item.id;
        const card = document.createElement('div');
        card.className = `wp-thumb${isActive ? ' active' : ''}`;
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.title = `${item.name} (${formatBytes(item.size)})`;
        const kindLabel = item.kind === 'video' ? 'MP4' : item.kind === 'gif' ? 'GIF' : 'IMG';
        card.innerHTML = `
          <img src="${item.thumbDataUrl}" alt="${esc(item.name)}" loading="lazy">
          <div class="wp-thumb-scrim"></div>
          ${isActive ? `<span class="wp-thumb-check" aria-hidden="true">${WP_ICONS.check}</span>` : ''}
          <button type="button" class="wp-thumb-del" title="Удалить обои" aria-label="Удалить обои">${WP_ICONS.trash}</button>
          <div class="wp-thumb-meta">
            <span class="wp-thumb-kind">${kindLabel}</span>
            <span class="wp-thumb-name">${esc(item.name)}</span>
          </div>`;

        const selectThis = () => {
          bg.type = 'media';
          bg.mediaId = item.id;
          bg.value = '';
          bg.adaptiveSwatch = '';
          bg.cachedPalette = item.palette || null;
          applyBackground();
          saveOnly();
          renderWallpaperStudio();
        };
        card.addEventListener('click', (e) => {
          if (e.target.closest('.wp-thumb-del')) return;
          selectThis();
        });
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectThis(); }
        });
        card.querySelector('.wp-thumb-del').addEventListener('click', async (e) => {
          e.stopPropagation();
          await deleteWallpaper(item.id);
          await refreshWpGalleryData();
          if (bg.mediaId === item.id) {
            if (wpItemsCache.length) {
              bg.mediaId = wpItemsCache[0].id;
              bg.cachedPalette = wpItemsCache[0].palette || null;
            } else {
              bg.mediaId = '';
              bg.cachedPalette = null;
              bg.type = 'theme';
            }
            applyBackground();
            saveOnly();
          }
          renderWallpaperStudio();
        });
        grid.appendChild(card);
      }
      wrap.appendChild(grid);
    }

    // Adaptive OKLCH Palette Controls
    const adaptPanel = document.createElement('div');
    adaptPanel.className = 'wp-adaptive-panel';
    const adaptHead = document.createElement('div');
    adaptHead.className = 'wp-adaptive-head';
    adaptHead.innerHTML = `
      <div class="wp-adaptive-title">
        <strong>Адаптивная палитра под фон</strong>
        <span>Подстраивает акценты и поверхности в OKLCH с сохранением читаемости</span>
      </div>`;
    adaptHead.appendChild(createGlassSwitch({
      checked: bg.adaptive !== false,
      onChange: (v) => {
        bg.adaptive = v;
        syncAdaptivePaletteForBackground();
        saveOnly();
        renderWallpaperStudio();
      },
    }));
    adaptPanel.appendChild(adaptHead);

    const adaptBody = document.createElement('div');
    adaptBody.className = 'wp-adaptive-body';
    adaptBody.hidden = bg.adaptive === false;

    const swatches = bg.cachedPalette?.swatches || [];
    if (swatches.length) {
      const swRow = document.createElement('div');
      swRow.className = 'wp-swatch-row';
      const swLabel = document.createElement('span');
      swLabel.textContent = 'Акцент из фона';
      const swGroup = document.createElement('div');
      swGroup.className = 'wp-swatches';

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = `wp-swatch-auto${!bg.adaptiveSwatch ? ' active' : ''}`;
      autoBtn.textContent = 'Авто';
      autoBtn.addEventListener('click', () => {
        bg.adaptiveSwatch = '';
        syncAdaptivePaletteForBackground();
        saveOnly();
        renderWallpaperStudio();
      });
      swGroup.appendChild(autoBtn);

      for (const hex of swatches) {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `wp-swatch${bg.adaptiveSwatch.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
        sw.style.background = hex;
        sw.title = hex;
        sw.addEventListener('click', () => {
          bg.adaptiveSwatch = hex;
          syncAdaptivePaletteForBackground();
          saveOnly();
          renderWallpaperStudio();
        });
        swGroup.appendChild(sw);
      }
      swRow.appendChild(swLabel);
      swRow.appendChild(swGroup);
      adaptBody.appendChild(swRow);
    }

    // Intensity selector
    const intRow = document.createElement('div');
    intRow.className = 'wp-swatch-row';
    const intLbl = document.createElement('span');
    intLbl.textContent = 'Интенсивность';
    const intSeg = document.createElement('div');
    intSeg.className = 'wp-intensity-seg';
    for (const opt of [
      { id: 'subtle', label: 'Мягко' },
      { id: 'balanced', label: 'Баланс' },
      { id: 'vivid', label: 'Ярко' },
    ]) {
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = `wp-intensity-btn${(bg.adaptiveIntensity || 'balanced') === opt.id ? ' active' : ''}`;
      bBtn.textContent = opt.label;
      bBtn.addEventListener('click', () => {
        bg.adaptiveIntensity = opt.id;
        syncAdaptivePaletteForBackground();
        saveOnly();
        renderWallpaperStudio();
      });
      intSeg.appendChild(bBtn);
    }
    intRow.appendChild(intLbl);
    intRow.appendChild(intSeg);
    adaptBody.appendChild(intRow);

    // Surface tinting switch
    const tintRow = document.createElement('div');
    tintRow.className = 'wp-swatch-row';
    const tintLbl = document.createElement('span');
    tintLbl.textContent = 'Оттенок карточек и панелей';
    tintRow.appendChild(tintLbl);
    tintRow.appendChild(createGlassSwitch({
      checked: bg.adaptiveSurfaces !== false,
      onChange: (v) => {
        bg.adaptiveSurfaces = v;
        syncAdaptivePaletteForBackground();
        saveOnly();
      },
    }));
    adaptBody.appendChild(tintRow);

    adaptPanel.appendChild(adaptBody);
    wrap.appendChild(adaptPanel);

    // Readability Sliders (Dim + Blur)
    const slidersGrid = document.createElement('div');
    slidersGrid.className = 'wp-controls-grid';

    const dimCard = document.createElement('div');
    dimCard.className = 'wp-slider-card';
    dimCard.innerHTML = `<div class="wp-slider-head"><span>Затемнение</span><b class="val-wp-dim">${Math.round(bg.dim ?? 18)}%</b></div>`;
    const dimVal = dimCard.querySelector('.val-wp-dim');
    dimCard.appendChild(createGlassSlider({
      min: 0,
      max: 75,
      value: Math.round(bg.dim ?? 18),
      onInput: (v) => {
        bg.dim = v;
        if (dimVal) dimVal.textContent = `${v}%`;
        wallpaperCtrl.applyVisualFilters(bg);
        saveOnly();
      },
    }));
    slidersGrid.appendChild(dimCard);

    const blurCard = document.createElement('div');
    blurCard.className = 'wp-slider-card';
    blurCard.innerHTML = `<div class="wp-slider-head"><span>Размытие</span><b class="val-wp-blur">${Math.round(bg.blur ?? 0)}px</b></div>`;
    const blurVal = blurCard.querySelector('.val-wp-blur');
    blurCard.appendChild(createGlassSlider({
      min: 0,
      max: 24,
      value: Math.round(bg.blur ?? 0),
      onInput: (v) => {
        bg.blur = v;
        if (blurVal) blurVal.textContent = `${v}px`;
        wallpaperCtrl.applyVisualFilters(bg);
        saveOnly();
      },
    }));
    slidersGrid.appendChild(blurCard);
    wrap.appendChild(slidersGrid);

    // Footer bar: Fit mode + Video Pause/Speed (when video active)
    const foot = document.createElement('div');
    foot.className = 'wp-footer-bar';
    const fitGroup = document.createElement('div');
    fitGroup.className = 'wp-footer-group';
    fitGroup.innerHTML = '<span class="wp-footer-label">Масштаб</span>';
    const fitBtn = document.createElement('button');
    fitBtn.type = 'button';
    fitBtn.className = 'wp-mini-btn';
    fitBtn.textContent = bg.fit === 'contain' ? 'Вместить' : 'Заполнить';
    fitBtn.addEventListener('click', () => {
      bg.fit = bg.fit === 'contain' ? 'cover' : 'contain';
      wallpaperCtrl.applyVisualFilters(bg);
      saveOnly();
      renderWallpaperStudio();
    });
    fitGroup.appendChild(fitBtn);
    foot.appendChild(fitGroup);

    if (isVideoActive) {
      const vidGroup = document.createElement('div');
      vidGroup.className = 'wp-footer-group';

      const pauseBtn = document.createElement('button');
      pauseBtn.type = 'button';
      pauseBtn.className = `wp-mini-btn${bg.videoPaused ? ' active' : ''}`;
      pauseBtn.textContent = bg.videoPaused ? 'Продолжить видео' : 'Пауза видео';
      pauseBtn.addEventListener('click', () => {
        bg.videoPaused = !bg.videoPaused;
        wallpaperCtrl.applyVisualFilters(bg);
        saveOnly();
        renderWallpaperStudio();
      });
      vidGroup.appendChild(pauseBtn);

      const speedSteps = [0.5, 0.75, 1, 1.25];
      const speedBtn = document.createElement('button');
      speedBtn.type = 'button';
      speedBtn.className = 'wp-mini-btn';
      speedBtn.textContent = `${Number(bg.playbackRate || 1)}×`;
      speedBtn.title = 'Скорость воспроизведения видео';
      speedBtn.addEventListener('click', () => {
        const curIdx = speedSteps.indexOf(Number(bg.playbackRate || 1));
        bg.playbackRate = speedSteps[(curIdx + 1) % speedSteps.length];
        wallpaperCtrl.applyVisualFilters(bg);
        saveOnly();
        renderWallpaperStudio();
      });
      vidGroup.appendChild(speedBtn);
      foot.appendChild(vidGroup);
    }

    wrap.appendChild(foot);
    wpHost.appendChild(wrap);
  };

  refreshWpGalleryData().then(renderWallpaperStudio);

  const curAccent = /^#[0-9a-f]{6}$/i.test(s.accent)
    ? s.accent
    : (cfg.effectiveStyle?.accent || '#6E5CB4');
  const accentCtrl = createGlassColor({
    value: curAccent,
    onChange: (hex) => { s.accent = hex; applyTheme(); saveOnly(); },
    onReset: () => {
      s.accent = '';
      accentCtrl.setValue(resolveThemeConfig(s).effectiveStyle?.accent || '#6E5CB4');
      applyTheme();
      saveOnly();
    },
  });
  el.querySelector('.host-accent').appendChild(accentCtrl);

  // Home Desk Quick Search settings controls
  const curKbdEl = el.querySelector('.launcher-cur-kbd');
  if (curKbdEl && typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    chrome.runtime.sendMessage({ type: 'HD_LAUNCHER_GET_SHORTCUT' }, (r) => {
      if (!chrome.runtime.lastError && r?.shortcut) curKbdEl.textContent = r.shortcut;
    });
  }
  el.querySelector('.set-change-launcher-key')?.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'HD_LAUNCHER_OPEN_SHORTCUTS_PAGE' });
    }
  });
  el.querySelector('.host-launcher-open')?.appendChild(createGlassSelect({
    value: s.launcherOpenIn === 'current' ? 'current' : 'newtab',
    options: [
      { value: 'newtab', label: 'В новой вкладке (как в Zen)' },
      { value: 'current', label: 'В текущей вкладке' },
    ],
    onChange: (val) => {
      s.launcherOpenIn = val === 'current' ? 'current' : 'newtab';
      saveOnly();
    },
  }));
  el.querySelector('.host-launcher-engine')?.appendChild(createGlassSelect({
    value: ['google', 'yandex', 'duckduckgo', 'perplexity'].includes(s.launcherEngine) ? s.launcherEngine : 'google',
    options: [
      { value: 'google', label: 'Google' },
      { value: 'yandex', label: 'Яндекс' },
      { value: 'duckduckgo', label: 'DuckDuckGo' },
      { value: 'perplexity', label: 'Perplexity AI' },
    ],
    onChange: (val) => {
      s.launcherEngine = val;
      saveOnly();
    },
  }));
  el.querySelector('.host-launcher-sugg')?.appendChild(createGlassSwitch({
    checked: s.launcherSuggestions !== false,
    onChange: (v) => { s.launcherSuggestions = v; saveOnly(); },
  }));
  el.querySelector('.host-launcher-hist')?.appendChild(createGlassSwitch({
    checked: s.launcherHistory !== false,
    onChange: (v) => { s.launcherHistory = v; saveOnly(); },
  }));

  el.querySelector('.host-net-badge')?.appendChild(createGlassSwitch({
    checked: s.showNetBadge !== false,
    onChange: (v) => {
      s.showNetBadge = v;
      netBadgeCtrl?.sync();
      saveOnly();
    },
  }));
  el.querySelector('.host-net-metric')?.appendChild(createGlassSelect({
    value: s.netBadgeMetric === 'speed' ? 'speed' : 'ping',
    options: [
      { value: 'ping', label: 'Пинг (ms)' },
      { value: 'speed', label: 'Скорость (Mbps)' },
    ],
    onChange: (val) => {
      s.netBadgeMetric = val === 'speed' ? 'speed' : 'ping';
      netBadgeCtrl?.sync();
      saveOnly();
    },
  }));

  let renderedThemeId = null;
  const mountThemeSpecificControls = (curCfg) => {
    if (renderedThemeId === curCfg.themeId) return;
    renderedThemeId = curCfg.themeId;

    const palHost = el.querySelector('.host-theme-palette-opts');
    const surfHost = el.querySelector('.host-theme-surface-opts');
    const curIsGta = curCfg.themeId === 'gta6';
    const curIsLiquid = curCfg.themeId === 'liquid';

    if (curIsGta) {
      palHost.innerHTML = `
        <div class="settings-row slider-row">
          <div class="slider-head"><span>Размытие фона</span><b class="val-gta-blur">${Number.isFinite(Number(s.gtaBlur)) ? s.gtaBlur : 7}px</b></div>
          <div class="host-gta-blur"></div>
        </div>
        <div class="settings-row"><span>Боковой док времени суток</span><div class="host-gta-dock"></div></div>`;
      surfHost.innerHTML = `
        <div class="set-section">Параметры GTA VI HUD</div>
        <div class="settings-row"><span>Боковой переключатель времени</span><div class="host-gta-dock-surf"></div></div>
        <p class="set-note">В режиме «Авто» обои и палитра переключаются по часам: 06:00–16:59 День, 17:00–20:59 Вечер, 21:00–05:59 Ночь.</p>`;

      const blurVal = palHost.querySelector('.val-gta-blur');
      palHost.querySelector('.host-gta-blur')?.appendChild(createGlassSlider({
        min: 0, max: 18, value: Number.isFinite(Number(s.gtaBlur)) ? Number(s.gtaBlur) : 7,
        onInput: (v) => { s.gtaBlur = v; if (blurVal) blurVal.textContent = `${v}px`; applyTheme(); saveOnly(); },
      }));

      const dockSwitches = [];
      const syncDockSwitches = (checked) => {
        dockSwitches.forEach((sw) => {
          const inp = sw.querySelector('input[type="checkbox"]');
          if (inp && inp.checked !== checked) inp.checked = checked;
        });
      };
      const bindDockSwitch = (root, sel) => {
        const sw = createGlassSwitch({
          checked: s.gtaDock !== false,
          onChange: (v) => { s.gtaDock = v; syncDockSwitches(v); renderGtaTimeDock(); saveOnly(); },
        });
        dockSwitches.push(sw);
        root.querySelector(sel)?.appendChild(sw);
      };
      bindDockSwitch(palHost, '.host-gta-dock');
      bindDockSwitch(surfHost, '.host-gta-dock-surf');
    } else {
      palHost.innerHTML = `
        <div class="settings-row slider-row">
          <div class="slider-head"><span>Скругление карточек</span><b class="val-radius">${Number(s.radius) || 20}px</b></div>
          <div class="host-radius"></div>
        </div>`;
      const radiusVal = palHost.querySelector('.val-radius');
      palHost.querySelector('.host-radius')?.appendChild(createGlassSlider({
        min: 10, max: 28, value: Number(s.radius) || 20,
        onInput: (v) => { s.radius = v; if (radiusVal) radiusVal.textContent = `${v}px`; applyTheme(); saveOnly(); },
      }));

      if (curIsLiquid) {
        surfHost.innerHTML = `<p class="set-note">Liquid Glass управляет глубиной автоматически</p>`;
      } else {
        surfHost.innerHTML = `
          <div class="set-section">Тактильность и текстура</div>
          <div class="settings-row"><span>Объёмный рельеф</span><div class="host-relief"></div></div>
          <div class="settings-row"><span>Текстура матовой бумаги</span><div class="host-grain"></div></div>
          <div class="settings-row"><span>Тактильное нажатие</span><div class="host-press"></div></div>`;
        surfHost.querySelector('.host-relief')?.appendChild(createGlassSwitch({
          checked: s.relief !== 'flat',
          onChange: (v) => { s.relief = v ? 'tactile' : 'flat'; applyTheme(); saveOnly(); },
        }));
        surfHost.querySelector('.host-grain')?.appendChild(createGlassSwitch({
          checked: s.grain !== false,
          onChange: (v) => { s.grain = v; applyTheme(); saveOnly(); },
        }));
        surfHost.querySelector('.host-press')?.appendChild(createGlassSwitch({
          checked: s.press !== false,
          onChange: (v) => { s.press = v; applyTheme(); saveOnly(); },
        }));
      }
    }
  };
  mountThemeSpecificControls(cfg);

  const styleStudioHost = el.querySelector('.host-style-studio');
  const titleTextEl = el.querySelector('.settings-title-text');

  // Update open settings modal in-place without tearing down DOM or replaying open animation
  const syncThemeUI = () => {
    const curCfg = resolveThemeConfig(s);
    const { clayStyle, gtaEffStyle, liquidEffStyle } = getPreviewStyles();

    el.classList.toggle('modal-pause-editorial', curCfg.themeId === 'gta6');
    if (titleTextEl) titleTextEl.textContent = `Настройки · ${curCfg.theme.name}`;

    el.querySelectorAll('.theme-card').forEach((cardBtn) => {
      cardBtn.classList.toggle('active', cardBtn.dataset.themeId === curCfg.themeId);
    });

    const clayStage = el.querySelector('.stage-clay');
    if (clayStage) {
      clayStage.style.setProperty('--tc-desk', clayStyle.preview.desk);
      clayStage.style.setProperty('--tc-panel', clayStyle.preview.panel);
      clayStage.style.setProperty('--tc-card', clayStyle.preview.card);
      clayStage.style.setProperty('--tc-accent', clayStyle.preview.accent);
      clayStage.style.setProperty('--tc-note', clayStyle.preview.note);
    }
    const gtaStage = el.querySelector('.stage-gta6');
    if (gtaStage) {
      gtaStage.style.setProperty('--tc-accent', gtaEffStyle.accent);
      const gtaBg = gtaStage.querySelector('.tc-stage-bg');
      const nextImg = `url("${gtaEffStyle.bgImage || 'assets/gta6/bg_day.jpg'}")`;
      if (gtaBg && gtaBg.style.backgroundImage !== nextImg) {
        gtaBg.style.backgroundImage = nextImg;
      }
    }
    const liquidStage = el.querySelector('.stage-liquid');
    if (liquidStage) {
      liquidStage.style.setProperty('--tc-desk', liquidEffStyle.preview.desk);
      liquidStage.style.setProperty('--tc-accent', liquidEffStyle.accent);
    }

    if (styleStudioHost) {
      styleStudioHost.innerHTML = renderStyleStudioHtml();
    }

    const nextAccent = /^#[0-9a-f]{6}$/i.test(s.accent)
      ? s.accent
      : (curCfg.effectiveStyle?.accent || '#6E5CB4');
    accentCtrl.setValue(nextAccent);

    renderWallpaperStudio();

    mountThemeSpecificControls(curCfg);
  };
  back._syncThemeUI = syncThemeUI;

  // Theme cards click — in-place theme swap, zero modal rebuild
  el.querySelectorAll('.theme-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTheme = btn.dataset.themeId;
      if (!THEMES[nextTheme] || resolveThemeConfig(s).themeId === nextTheme) return;
      withInstantThemeSwitch(() => {
        s.theme = nextTheme;
        s.accent = ''; // reset custom accent override so new theme's native accent shines
        applyTheme();
        applyBackground();
        syncThemeUI();
      });
      saveOnly();
    });
  });

  // Style variant tiles click (delegated) — in-place style swap, zero modal rebuild
  styleStudioHost?.addEventListener('click', (e) => {
    const btn = e.target.closest('.style-tile');
    if (!btn) return;
    const curCfg = resolveThemeConfig(s);
    const nextStyle = btn.dataset.styleId;
    if (!nextStyle || s.themeStyles[curCfg.themeId] === nextStyle) return;
    withInstantThemeSwitch(() => {
      s.themeStyles[curCfg.themeId] = nextStyle;
      applyTheme();
      applyBackground();
      syncThemeUI();
    });
    saveOnly();
  });

  renderWallpaperStudio();

  el.querySelector('.settings-close').onclick = closeSettings;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeSettings(); });

  el.querySelector('.set-export').onclick = () => {
    const cleanState = stateForSave();
    const payload = {
      app: 'my-custom-new-tab',
      exportedAt: new Date().toISOString(),
      version: cleanState.v,
      state: cleanState,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `home-desk-backup-${todayStr()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Бэкап сохранён');
  };
  el.querySelector('.set-open-guide')?.addEventListener('click', () => {
    closeSettings();
    launchWelcomeGuide();
  });
  const fileInp = el.querySelector('.set-import-file');
  el.querySelector('.set-import').onclick = () => {
    fileInp.value = '';
    fileInp.click();
  };
  fileInp.onchange = async () => {
    const f = fileInp.files?.[0];
    fileInp.value = '';
    if (!f) return;
    let parsed;
    try {
      parsed = JSON.parse(await f.text());
    } catch (_) {
      toast('Ошибка импорта: некорректный JSON');
      return;
    }
    const candidate = (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.state && typeof parsed.state === 'object' && !Array.isArray(parsed.state))
      ? parsed.state
      : parsed;
    const isValidState = Boolean(
      candidate
      && typeof candidate === 'object'
      && !Array.isArray(candidate)
      && (Array.isArray(candidate.pages) || (candidate.settings && typeof candidate.settings === 'object'))
    );
    if (!isValidState) {
      toast('Ошибка импорта: в файле нет валидного конфига');
      return;
    }
    openConfirm(
      'Восстановление конфига',
      'Заменить текущие страницы и настройки?',
      'Заменить',
      async () => {
        try {
          pushUndo();
          state = normalizeState(candidate);
          await persistStateNow();
          closeSettings();
          render();
          toast('Конфиг восстановлен');
        } catch (_) {
          toast('Ошибка при сохранении конфига');
        }
      },
    );
  };

  // ---------- GitHub Updates Pane ----------
  const updHost = el.querySelector('.host-updates-panel');
  const exportBtnRef = el.querySelector('.set-export');
  let updBusy = false;
  let updInstalling = false;
  let updInstallError = '';
  let updViewState = null;
  let nativeState = { checked: false, connected: false, installDir: '' };

  const renderUpdatesPane = (data, checkRes = null) => {
    if (!updHost) return;
    const curVer = getCurrentVersion();
    const repo = data?.repo || '';
    const lastRes = checkRes || (data?.lastResult ? {
      status: data.lastResult.hasUpdate ? 'update-available' : 'up-to-date',
      ...data.lastResult,
    } : null);

    let pillClass = 'is-idle';
    let statusTitle = 'Проверка не выполнялась';
    let statusSub = repo ? `Репозиторий: ${repo}` : 'Подключи GitHub-репозиторий ниже';

    if (updInstalling) {
      pillClass = 'is-checking';
      statusTitle = 'Устанавливаем обновление…';
      statusSub = 'Скачиваем и распаковываем файлы, затем перезагрузим Home Desk';
    } else if (updBusy) {
      pillClass = 'is-checking';
      statusTitle = 'Проверяем GitHub Releases…';
      statusSub = repo || 'Запрос к API';
    } else if (!repo) {
      pillClass = 'is-idle';
      statusTitle = 'Репозиторий не подключён';
      statusSub = 'Укажи username/repo ниже, чтобы проверять новые версии';
    } else if (lastRes?.status === 'update-available' && lastRes.hasUpdate) {
      pillClass = 'is-update';
      statusTitle = `Доступна версия v${lastRes.latestVersion}`;
      statusSub = `Установлена v${curVer} · проверено ${formatRelativeCheckTime(data?.lastCheckedAt || lastRes.checkedAt)}`;
    } else if (lastRes?.status === 'up-to-date') {
      pillClass = 'is-ok';
      statusTitle = 'Установлена актуальная версия';
      statusSub = `Последняя на GitHub: v${lastRes.latestVersion} · проверено ${formatRelativeCheckTime(data?.lastCheckedAt || lastRes.checkedAt)}`;
    } else if (lastRes?.status === 'no-releases') {
      pillClass = 'is-idle';
      statusTitle = 'Релизов пока нет';
      statusSub = lastRes.message || 'Опубликуй первый релиз в GitHub Releases';
    } else if (lastRes?.status === 'error') {
      pillClass = 'is-err';
      statusTitle = 'Не удалось проверить';
      statusSub = lastRes.message || 'Ошибка сети или GitHub API';
    } else {
      statusSub = `${repo} · проверено ${formatRelativeCheckTime(data?.lastCheckedAt)}`;
    }

    const showReleaseCard = Boolean(!updBusy && lastRes && lastRes.status === 'update-available' && lastRes.hasUpdate);
    const sizeStr = showReleaseCard && lastRes.assetSize ? formatReleaseSize(lastRes.assetSize) : '';
    const dateStr = showReleaseCard && lastRes.publishedAt ? formatReleaseDate(lastRes.publishedAt) : '';
    const metaParts = [dateStr, sizeStr].filter(Boolean).join(' · ');

    const nativeDotClass = !nativeState.checked
      ? 'is-checking'
      : (nativeState.connected ? 'is-ok' : 'is-idle');
    const nativeLabel = !nativeState.checked
      ? 'Проверяем модуль автообновления…'
      : (nativeState.connected
        ? 'Автообновление в 1 клик активно'
        : 'Автообновление в 1 клик не подключено');
    const nativeSub = nativeState.connected
      ? (nativeState.installDir || '%LOCALAPPDATA%\\HomeDesk')
      : 'Запусти install.bat один раз, чтобы обновляться прямо из настроек';

    updHost.innerHTML = `
      <div class="upd-hero">
        <div class="upd-hero-top">
          <div class="upd-hero-info">
            <div class="upd-ver-row">
              <span class="upd-ver-pill">v${esc(curVer)}</span>
              <span class="upd-status-dot ${pillClass}" aria-hidden="true"></span>
              <strong class="upd-status-title">${esc(statusTitle)}</strong>
            </div>
            <div class="upd-status-sub">${esc(statusSub)}</div>
          </div>
          <button type="button" class="primary upd-check-btn"${(updBusy || updInstalling) ? ' disabled' : ''}>
            <svg class="upd-spin-ico${updBusy ? ' spinning' : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
            <span>${updBusy ? 'Проверка…' : 'Проверить'}</span>
          </button>
        </div>
      </div>

      <div class="upd-native-strip${nativeState.connected ? ' is-connected' : ''}">
        <span class="upd-status-dot ${nativeDotClass}" aria-hidden="true"></span>
        <div class="upd-native-info">
          <div class="upd-native-title">${esc(nativeLabel)}</div>
          <div class="upd-native-sub">${esc(nativeSub)}</div>
        </div>
      </div>

      ${showReleaseCard ? `
        <div class="upd-release-card">
          <div class="upd-rel-head">
            <div>
              <div class="upd-rel-title">${esc(lastRes.releaseName || `v${lastRes.latestVersion}`)}</div>
              ${metaParts ? `<div class="upd-rel-meta">${esc(metaParts)}</div>` : ''}
            </div>
            <span class="upd-rel-badge">Новое</span>
          </div>
          <div class="upd-notes">${renderReleaseNotesHtml(lastRes.body)}</div>
          ${updInstallError ? `<div class="upd-install-err">${esc(updInstallError)}</div>` : ''}
          <div class="upd-rel-actions">
            ${nativeState.connected ? `
              <button type="button" class="primary upd-auto-install-btn"${updInstalling ? ' disabled' : ''}>
                ${updInstalling ? 'Обновляем и перезагружаем…' : `Обновить до v${esc(lastRes.latestVersion)}`}
              </button>
              <button type="button" class="ghost upd-dl-btn"${updInstalling ? ' disabled' : ''}>Скачать .zip</button>
            ` : `
              <button type="button" class="primary upd-dl-btn">Скачать v${esc(lastRes.latestVersion)} (.zip)</button>
            `}
            <button type="button" class="ghost upd-open-rel-btn">Релиз</button>
            <button type="button" class="ghost upd-quick-backup-btn" title="Сохранить резервную копию перед обновлением">Бэкап JSON</button>
          </div>
        </div>
      ` : ''}

      <div class="upd-guide">
        <div class="upd-guide-head">
          <span>Как работает обновление</span>
          <button type="button" class="ghost upd-ext-btn">chrome://extensions</button>
        </div>
        <ol class="upd-steps">
          ${nativeState.connected ? `
            <li>Нажми <strong>«Обновить»</strong> — скрипт сам скачает свежий релиз и обновит файлы в папке <code>HomeDesk</code>.</li>
            <li>После распаковки Home Desk <strong>автоматически перезагрузится</strong> уже на новой версии.</li>
            <li>Все виджеты, темы, заметки и обои хранятся в профиле браузера и сохраняются на 100%.</li>
          ` : `
            <li>Запусти <code>install.bat</code> <strong>один раз</strong> — он установит Home Desk в <code>%LOCALAPPDATA%\\HomeDesk</code> и включит кнопку автообновления в 1 клик.</li>
            <li>Или обнови вручную: распакуй свежий <code>.zip</code> поверх текущей папки и нажми <strong>↻</strong> в <code>chrome://extensions</code>.</li>
            <li><strong>Не удаляй</strong> расширение — тогда ID, виджеты, темы и загруженные обои сохранятся на 100%.</li>
          `}
        </ol>
      </div>

      <div class="settings-row">
        <span>Проверять автоматически (раз в 12 ч)</span>
        <div class="host-upd-auto"></div>
      </div>

      <div class="upd-repo-box">
        <label class="upd-repo-label" for="updRepoInput">Репозиторий GitHub</label>
        <div class="upd-repo-row">
          <input id="updRepoInput" type="text" class="upd-repo-input" placeholder="username/home-desk" value="${esc(repo)}" autocomplete="off" spellcheck="false">
          <button type="button" class="ghost upd-repo-save">Сохранить</button>
        </div>
        <div class="upd-repo-hint">Поддерживается формат <code>owner/repo</code> или полная ссылка на GitHub.</div>
      </div>
    `;

    // Auto-check switch
    updHost.querySelector('.host-upd-auto')?.appendChild(createGlassSwitch({
      checked: data?.autoCheck !== false,
      label: 'Проверять обновления автоматически',
      onChange: async (v) => {
        const next = await saveUpdaterData({ autoCheck: Boolean(v) });
        updViewState = next;
        toast(v ? 'Автопроверка обновлений включена' : 'Автопроверка обновлений выключена');
      },
    }));

    // Check now button
    updHost.querySelector('.upd-check-btn')?.addEventListener('click', async () => {
      if (updBusy || updInstalling) return;
      const inputVal = updHost.querySelector('#updRepoInput')?.value?.trim() || '';
      const parsedInput = parseRepoSlug(inputVal);
      if (inputVal && !parsedInput) {
        toast('Укажи репозиторий в формате owner/repo');
        return;
      }
      if (parsedInput && parsedInput !== (updViewState?.repo || '')) {
        updViewState = await saveUpdaterData({ repo: parsedInput });
      }
      updInstallError = '';
      updBusy = true;
      renderUpdatesPane(updViewState, null);
      const [res, ping] = await Promise.all([
        checkForUpdates({ force: true, repoOverride: parsedInput || updViewState?.repo || '' }),
        pingNativeUpdater(),
      ]);
      nativeState = { checked: true, ...ping };
      updBusy = false;
      updViewState = res.data || await loadUpdaterData();
      if (res.status === 'update-available' || res.status === 'up-to-date') {
        syncUpdateBadge(res);
      }
      renderUpdatesPane(updViewState, res);
      if (res.status === 'update-available') toast(`Найдено обновление v${res.latestVersion}`);
      else if (res.status === 'up-to-date') toast('У тебя уже последняя версия');
      else if (res.status === 'error') toast(res.message || 'Ошибка проверки обновлений');
    });

    // 1-Click Auto-Update button (Native Messaging)
    updHost.querySelector('.upd-auto-install-btn')?.addEventListener('click', async () => {
      if (updInstalling || !lastRes) return;
      updInstalling = true;
      updInstallError = '';
      renderUpdatesPane(updViewState, lastRes);

      const res = await runNativeUpdate({
        repo: lastRes.repo || updViewState?.repo || '',
        downloadUrl: lastRes.downloadUrl || '',
        tagName: lastRes.tagName || `v${lastRes.latestVersion || ''}`,
      });

      if (res.ok) {
        const installedVer = res.version || lastRes.latestVersion || '';
        await saveUpdaterData({
          lastResult: {
            ...lastRes,
            currentVersion: installedVer || lastRes.latestVersion,
            hasUpdate: false,
          },
        });
        syncUpdateBadge({ hasUpdate: false });
        toast(`Обновлено до v${installedVer}! Перезагружаем Home Desk…`);
        setTimeout(() => {
          if (!reloadExtension()) {
            updInstalling = false;
            renderUpdatesPane(updViewState, null);
            toast('Файлы обновлены — нажми ↻ в chrome://extensions');
          }
        }, 700);
        return;
      }

      updInstalling = false;
      updInstallError = res.error || 'Не удалось обновить автоматически. Попробуй скачать .zip вручную.';
      renderUpdatesPane(updViewState, lastRes);
      toast('Ошибка автообновления');
    });

    // Download & Release links
    updHost.querySelector('.upd-dl-btn')?.addEventListener('click', () => {
      if (!lastRes?.downloadUrl) return;
      triggerArchiveDownload(lastRes.downloadUrl, lastRes.assetName);
      toast(`Скачивание ${lastRes.assetName || 'обновления'}…`);
    });
    updHost.querySelector('.upd-open-rel-btn')?.addEventListener('click', () => {
      if (!lastRes?.htmlUrl) return;
      window.open(lastRes.htmlUrl, '_blank', 'noopener,noreferrer');
    });
    updHost.querySelector('.upd-quick-backup-btn')?.addEventListener('click', () => {
      exportBtnRef?.click();
    });
    updHost.querySelector('.upd-ext-btn')?.addEventListener('click', () => {
      if (!openExtensionsPage()) {
        navigator.clipboard?.writeText('chrome://extensions').catch(() => {});
        toast('Скопировано: chrome://extensions — вставь в адресную строку');
      }
    });

    // Repo save
    const saveRepoAction = async () => {
      const raw = updHost.querySelector('#updRepoInput')?.value?.trim() || '';
      if (!raw) {
        updViewState = await saveUpdaterData({ repo: '', lastResult: null, lastCheckedAt: 0 });
        syncUpdateBadge(null);
        renderUpdatesPane(updViewState, null);
        toast('Репозиторий очищен');
        return;
      }
      const slug = parseRepoSlug(raw);
      if (!slug) {
        toast('Некорректный формат. Пример: username/home-desk');
        return;
      }
      updViewState = await saveUpdaterData({ repo: slug, lastResult: null, lastCheckedAt: 0 });
      syncUpdateBadge(null);
      toast(`Репозиторий сохранён: ${slug}`);
      // Immediately run a check for the newly saved repo
      updBusy = true;
      renderUpdatesPane(updViewState, null);
      const res = await checkForUpdates({ force: true, repoOverride: slug });
      updBusy = false;
      updViewState = res.data || await loadUpdaterData();
      if (res.status === 'update-available' || res.status === 'up-to-date') {
        syncUpdateBadge(res);
      }
      renderUpdatesPane(updViewState, res);
    };
    updHost.querySelector('.upd-repo-save')?.addEventListener('click', saveRepoAction);
    updHost.querySelector('#updRepoInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveRepoAction();
      }
    });
  };

  Promise.all([loadUpdaterData(), pingNativeUpdater()]).then(([d, ping]) => {
    updViewState = d;
    nativeState = { checked: true, ...ping };
    if (d.lastResult) syncUpdateBadge(d.lastResult);
    renderUpdatesPane(d, null);
  });

  back.appendChild(el);
  document.body.appendChild(back);
  // Commit initial opacity:0 state synchronously so the open transition starts on the very first frame without flicker
  void back.offsetWidth;
  back.classList.add('show');
  settingsEl = back;
  settingsBtn?.classList.add('on');
}

// ---------- Global Events ----------
document.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
  if (mod && !e.altKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if (!isSidePanel && !mod && !e.altKey && (e.key === 'n' || e.key === 'N' || e.key === 'т' || e.key === 'Т')) { e.preventDefault(); openWidgetPicker(); return; }
  if (!isSidePanel && !mod && !e.altKey && (e.key === 'e' || e.key === 'E' || e.key === 'у' || e.key === 'У')) {
    e.preventDefault(); editing = !editing; if (editing) ensurePositions(activePage); render(); saveOnly(); return;
  }
  if (e.key === 'Escape') {
    closeUiPopovers();
    if (closeDialog()) return;
    if (expandEl) { closeExpandModal(); return; }
    closeMenu();
    closeSettings();
  }
});

document.addEventListener('pointerdown', (e) => {
  if (menuEl && !menuEl.contains(e.target)) closeMenu();
  if (settingsEl && !settingsEl.contains(e.target) && !e.target.closest('.ui-select-menu, .ui-color-pop, .gta-time-dock, .dialog-back') && e.target !== settingsBtn && !settingsBtn?.contains(e.target)) closeSettings();
}, true);

addWidgetBtn?.addEventListener('click', (e) => { e.stopPropagation(); openWidgetPicker(); });
undoBtn?.addEventListener('click', undo);
redoBtn?.addEventListener('click', redo);
editBtn?.addEventListener('click', () => { editing = !editing; if (editing) ensurePositions(activePage); render(); saveOnly(); });
settingsBtn?.addEventListener('click', (e) => { e.stopPropagation(); if (settingsEl) closeSettings(); else openSettings(); });
openFullTabBtn?.addEventListener('click', () => {
  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
    chrome.tabs.create({ url: 'chrome://newtab' });
  } else {
    window.open('newtab.html', '_blank', 'noopener');
  }
});
function openPageModal(editPage = null) {
  closeDialog(); closeMenu(); closeSettings();
  const isEdit = Boolean(editPage);
  const EMOJIS = [
    '🏠', '💻', '🎮', '🎨', '📚', '🚀', '⚡', '🎵',
    '🔥', '🌙', '💎', '🧠', '📊', '✍️', '🧘', '📁',
    '☕', '🎯', '🌿', '🎧', '💼', '🛠️', '🌍', '✨',
  ];
  const renderTplMini = (tpl) => {
    if (tpl.id === 'keep') {
      return '<div class="np-tpl-mini is-keep"><span>✓</span></div>';
    }
    if (!tpl.build) {
      return '<div class="np-tpl-mini is-empty"><span></span></div>';
    }
    const sample = tpl.build(24);
    const cols = tpl.previewCols || 24;
    const rows = tpl.previewRows || 12;
    const cells = sample.map((it) => {
      const [c, r] = it.pos || [0, 0];
      const [w, h] = it.span || [4, 4];
      const hi = ['search', 'kanban', 'market', 'breathing', 'calendar'].includes(it.type) ? ' hi' : '';
      return `<i class="np-tpl-cell${hi}" style="grid-column:${c + 1}/span ${w};grid-row:${r + 1}/span ${h}"></i>`;
    }).join('');
    return `<div class="np-tpl-mini" style="--mc:${cols};--mr:${rows}">${cells}</div>`;
  };

  const TEMPLATES = isEdit
    ? [
        { id: 'keep', name: 'Текущая раскладка', desc: 'Оставить виджеты как есть', items: null },
        ...STARTER_TEMPLATES.map((t) => ({
          ...t,
          items: (cols) => createTemplateItems(t.id, cols),
        })),
      ]
    : [
        { id: 'empty', name: 'Пустая страница', desc: 'Чистая сетка для своих виджетов', items: () => [] },
        ...STARTER_TEMPLATES.map((t) => ({
          ...t,
          items: (cols) => createTemplateItems(t.id, cols),
        })),
      ];

  let pickedIcon = isEdit
    ? ((!editPage.icon || editPage.icon === '◈') ? '🏠' : editPage.icon)
    : '🚀';
  let userPickedIcon = isEdit;
  let pickedTpl = isEdit ? 'keep' : 'empty';
  const initialName = isEdit ? String(editPage.name || '') : '';

  const emojiList = EMOJIS.includes(pickedIcon) ? EMOJIS : [pickedIcon, ...EMOJIS];

  const back = document.createElement('div');
  back.className = 'dialog-back';
  const box = document.createElement('div');
  box.className = 'dialog newpage-modal';
  box.innerHTML = `
    <div class="dialog-head">
      <div class="dialog-head-left">
        <span class="dialog-ico">${isEdit ? CTX_ICONS.rename : CTX_ICONS.page}</span>
        <div>
          <strong>${isEdit ? 'Настройка страницы' : 'Новая страница'}</strong>
          <div class="settings-sub">${isEdit ? 'Измени название, иконку вкладки или примени стартовый набор' : 'Выбери название, иконку и готовый набор виджетов'}</div>
        </div>
      </div>
      <button type="button" class="mp-close np-close" title="Закрыть">✕</button>
    </div>
    <div class="dialog-body np-body">
      <div class="np-preview-row">
        <span class="dialog-lbl">Превью вкладки</span>
        <div class="np-tab-preview">
          <span class="np-prev-ico">${esc(pickedIcon)}</span>
          <span class="np-prev-name">${esc(initialName || 'Новая страница')}</span>
        </div>
      </div>

      <div class="dialog-row">
        <span class="dialog-lbl">Название</span>
        <input type="text" class="np-name-inp" value="${esc(initialName)}" placeholder="Например: Работа, Учёба или Проекты" autocomplete="off">
      </div>

      <div class="dialog-row">
        <span class="dialog-lbl">Иконка вкладки</span>
        <div class="np-ico-grid"></div>
      </div>

      <div class="dialog-row">
        <span class="dialog-lbl">${isEdit ? 'Стартовый набор (заменит текущие виджеты)' : 'Стартовый шаблон'}</span>
        <div class="np-tpl-grid">
          ${TEMPLATES.map((t) => `
            <button type="button" class="np-tpl-card${t.id === pickedTpl ? ' active' : ''}" data-tpl="${t.id}">
              ${renderTplMini(t)}
              <span class="np-tpl-meta">
                <b>${esc(t.name)}</b>
                <small>${esc(t.desc)}</small>
              </span>
            </button>`).join('')}
        </div>
      </div>
    </div>
    <div class="dialog-actions">
      <button type="button" class="ghost np-cancel">Отмена</button>
      <button type="button" class="primary np-create">${isEdit ? 'Сохранить' : 'Создать страницу'}</button>
    </div>`;

  back.appendChild(box);
  document.body.appendChild(back);
  dialogEl = back;

  const nameInp = box.querySelector('.np-name-inp');
  const prevIco = box.querySelector('.np-prev-ico');
  const prevName = box.querySelector('.np-prev-name');
  const icoGrid = box.querySelector('.np-ico-grid');

  const drawIcons = () => {
    icoGrid.innerHTML = emojiList.map((ic) => `<button type="button" class="np-ico-btn${ic === pickedIcon ? ' active' : ''}" data-ic="${esc(ic)}">${esc(ic)}</button>`).join('');
    icoGrid.querySelectorAll('.np-ico-btn').forEach((b) => b.addEventListener('click', () => {
      pickedIcon = b.dataset.ic;
      userPickedIcon = true;
      prevIco.textContent = pickedIcon;
      drawIcons();
    }));
  };
  drawIcons();

  nameInp.addEventListener('input', () => {
    prevName.textContent = nameInp.value.trim() || (isEdit ? editPage.name : 'Новая страница');
  });

  box.querySelectorAll('.np-tpl-card').forEach((c) => c.addEventListener('click', () => {
    pickedTpl = c.dataset.tpl;
    box.querySelectorAll('.np-tpl-card').forEach((x) => x.classList.toggle('active', x === c));
    const tpl = TEMPLATES.find((x) => x.id === pickedTpl);
    if (!isEdit && tpl) {
      if (!nameInp.value.trim() && pickedTpl !== 'empty') {
        prevName.textContent = tpl.name;
      }
      if (!userPickedIcon && tpl.icon) {
        pickedIcon = tpl.icon;
        prevIco.textContent = pickedIcon;
        drawIcons();
      }
    }
  }));

  const submitPage = () => {
    const tpl = TEMPLATES.find((x) => x.id === pickedTpl) || TEMPLATES[0];
    if (isEdit) {
      const name = nameInp.value.trim() || editPage.name || 'Страница';
      pushUndo();
      editPage.name = name;
      editPage.icon = pickedIcon || '🏠';
      if (tpl && tpl.id !== 'keep' && typeof tpl.items === 'function') {
        editPage.items = centerItemsOnGrid(tpl.items(gridCols), gridCols);
      }
      closeDialog();
      commit();
      toast(tpl && tpl.id !== 'keep' ? `Обновлена страница «${name}» (${tpl.name})` : `Сохранена страница «${name}»`);
      return;
    }
    const name = nameInp.value.trim() || (pickedTpl !== 'empty' ? tpl.name : 'Страница');
    pushUndo();
    const page = createPage(name, pickedIcon || '🏠');
    page.items = centerItemsOnGrid(tpl.items(gridCols), gridCols);
    state.pages.push(page);
    state.activePageId = page.id;
    editing = false;
    closeDialog();
    commit();
    toast(`Создана страница «${name}»`);
  };

  box.querySelector('.np-create').onclick = submitPage;
  nameInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPage(); });
  box.querySelector('.np-close').onclick = closeDialog;
  box.querySelector('.np-cancel').onclick = closeDialog;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeDialog(); });
  nameInp.focus();
  if (isEdit) nameInp.select();
}

addPageBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  openPageModal(null);
});

// Live cross-context sync (New Tab <-> Side Panel) via chrome.storage.onChanged
let remoteSyncBusy = false;
let remoteSyncQueued = false;
async function syncFromExternalStorage() {
  if (remoteSyncBusy) {
    remoteSyncQueued = true;
    return;
  }
  remoteSyncBusy = true;
  try {
    const loaded = await loadState();
    if (!loaded) return;
    const normalized = normalizeState(loaded);
    const nextJson = JSON.stringify(normalized);
    if (nextJson === lastSavedJson) return;
    state = normalized;
    lastSavedJson = nextJson;
    render();
    netBadgeCtrl?.sync();
    if (settingsEl && typeof settingsEl._syncThemeUI === 'function') {
      settingsEl._syncThemeUI();
    }
  } catch (_) {
    // ignore transient storage read errors
  } finally {
    remoteSyncBusy = false;
    if (remoteSyncQueued) {
      remoteSyncQueued = false;
      syncFromExternalStorage();
    }
  }
}

if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (!changes['nt:state']) return;
    syncFromExternalStorage();
  });
}
window.addEventListener('storage', (e) => {
  if (e.key === 'nt:state') syncFromExternalStorage();
});

let resizeTimer = 0;
function onViewportChange() {
  if (isSidePanel) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (!state) return; render(); saveOnly(); }, 140);
}
window.addEventListener('resize', onViewportChange);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); else refreshLive(); });
window.addEventListener('beforeunload', flushSave);

// ---------- Boot ----------
(async () => {
  let loaded = null;
  try { loaded = await loadState(); } catch (_) { loaded = null; }
  state = normalizeState(loaded);
  if (!loaded && !isSidePanel && state.pages[0]) {
    measure();
    state.pages[0].items = centerItemsOnGrid(createStarterItems(gridCols), gridCols);
  }
  lastSavedJson = JSON.stringify(stateForSave());
  netBadgeCtrl = initNetBadge({
    host: netBadgeHost,
    getSettings: () => state?.settings,
    onMetricChange: (metric) => {
      if (!state?.settings) return;
      state.settings.netBadgeMetric = metric;
      saveOnly();
    },
    toast,
  });
  render();
  setInterval(refreshLive, 1000);
  if (!isSidePanel && window.ResizeObserver && boardWrap) {
    new ResizeObserver(() => onViewportChange()).observe(boardWrap);
  }
  if (!isSidePanel || !loaded) saveOnly();
  if (!isSidePanel) {
    isOnboardingDone().then((done) => {
      if (!done) setTimeout(() => launchWelcomeGuide(), 320);
    }).catch(() => {});
    loadUpdaterData().then((d) => {
      if (d.lastResult) syncUpdateBadge(d.lastResult);
      if (d.autoCheck && d.repo) {
        setTimeout(() => {
          checkForUpdates({ force: false }).then((res) => {
            if (res && (res.status === 'update-available' || res.status === 'up-to-date')) {
              syncUpdateBadge(res);
            }
          }).catch(() => {});
        }, 1600);
      }
    }).catch(() => {});
  }
})();

// =========================================================================
// Home Desk v6.0.0 — Power-User Engine
// =========================================================================
function duplicateItem(item) {
  if (!activePage || !item) return;
  const clone = JSON.parse(JSON.stringify(item));
  clone.id = uid();
  fixItemSpan(clone, gridCols, maxRows);
  clone.pos = findFreeIn(occupiedCells(null), clone.span[0], clone.span[1]) || [0, 0];
  pushUndo();
  activePage.items.push(clone);
  commit();
  toast(`Дублирован виджет «${clone.label || defOf(clone.type).name}»`);
}

function moveItemToPage(item, targetPageId) {
  if (!activePage || !item) return;
  const target = (state.pages || []).find((p) => p.id === targetPageId);
  if (!target || target.id === activePage.id) return;
  pushUndo();
  activePage.items = activePage.items.filter((x) => x.id !== item.id);
  const moved = { ...item, pos: null };
  target.items.push(moved);
  commit();
  toast(`Перенесено на «${target.name}»`);
}

function quickResizeItem(item, szKey) {
  if (!activePage || !item) return;
  const def = defOf(item.type);
  const preset = szKey === 'auto' ? def.span : SPAN[szKey];
  if (!preset) return;
  pushUndo();
  item.span = [preset[0], preset[1]];
  fixItemSpan(item, gridCols, maxRows);
  if (Array.isArray(item.pos)) {
    item.pos = resolveDrop(item.pos, item);
  }
  ensurePositions(activePage);
  commit();
}

function gridCellFromClientPoint(clientX, clientY) {
  if (!board) return null;
  const rect = board.getBoundingClientRect();
  const px = pitchX();
  const py = pitchY();
  if (!px || !py) return null;
  const c = Math.max(0, Math.min(gridCols - 1, Math.floor((clientX - rect.left) / px)));
  const r = Math.max(0, Math.min(maxRows - 1, Math.floor((clientY - rect.top) / py)));
  return [c, r];
}

function autoTidyBoard(mode) {
  if (!activePage || !activePage.items.length) return;
  const resolvedMode = ['bento', 'wide', 'compact'].includes(mode)
    ? mode
    : (state?.settings?.tidyMode || 'bento');
  if (state?.settings) state.settings.tidyMode = resolvedMode;

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Capture FLIP starting rects before layout changes
  const beforeRects = new Map();
  if (!reduceMotion && board) {
    board.querySelectorAll('.card[data-id]').forEach((el) => {
      beforeRects.set(el.dataset.id, el.getBoundingClientRect());
    });
  }

  pushUndo();
  const visRows = visibleGridRows();
  const nextLayout = computeAutoTidyLayout(activePage.items, gridCols, maxRows, visRows, resolvedMode);
  for (const it of activePage.items) {
    const entry = nextLayout.get(it.id);
    if (entry) {
      it.pos = entry.pos;
      if (Array.isArray(entry.span)) {
        it.span = entry.span;
        delete it.spanWant;
      }
    }
  }
  const tidyBtnEl = document.getElementById('tidyBtn');
  if (tidyBtnEl) {
    const lbl = resolvedMode === 'wide' ? 'Во всю' : (resolvedMode === 'compact' ? 'Сжать' : 'Bento');
    tidyBtnEl.title = `Выровнять сетку · ${lbl} (T)`;
  }
  commit();

  // Animate cards smoothly into their new Bento positions via FLIP
  if (!reduceMotion && beforeRects.size && board) {
    const cards = Array.from(board.querySelectorAll('.card[data-id]'));
    const animated = [];
    cards.forEach((el) => {
      const prev = beforeRects.get(el.dataset.id);
      if (!prev) return;
      const cur = el.getBoundingClientRect();
      const dx = prev.left - cur.left;
      const dy = prev.top - cur.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      animated.push(el);
    });
    if (animated.length) {
      void board.offsetWidth;
      animated.forEach((el, idx) => {
        const delay = Math.min(idx * 10, 80);
        el.style.transition = `transform 280ms cubic-bezier(0.23, 1, 0.32, 1) ${delay}ms`;
        el.style.transform = 'translate3d(0, 0, 0)';
        const clean = () => {
          el.style.transition = '';
          el.style.transform = '';
          el.removeEventListener('transitionend', clean);
        };
        el.addEventListener('transitionend', clean);
        setTimeout(clean, 380 + delay);
      });
    }
  }

  const msg = resolvedMode === 'wide'
    ? 'Сетка выровнена во всю ширину (без дырок)'
    : (resolvedMode === 'compact' ? 'Сетка сжата с сохранением размеров' : 'Сетка выровнена в Bento (без дырок)');
  toast(msg);
}

function duplicatePage(page) {
  if (!page || !Array.isArray(state.pages)) return;
  pushUndo();
  const copy = JSON.parse(JSON.stringify(page));
  copy.id = uid();
  copy.name = `${page.name} (копия)`;
  copy.items = (copy.items || []).map((it) => ({ ...it, id: uid() }));
  const idx = state.pages.findIndex((p) => p.id === page.id);
  state.pages.splice(idx >= 0 ? idx + 1 : state.pages.length, 0, copy);
  state.activePageId = copy.id;
  commit();
  toast(`Страница «${page.name}» продублирована`);
}

function reorderPage(pageId, delta) {
  if (!Array.isArray(state.pages) || state.pages.length < 2) return;
  const idx = state.pages.findIndex((p) => p.id === pageId);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= state.pages.length) return;
  pushUndo();
  const [moved] = state.pages.splice(idx, 1);
  state.pages.splice(nextIdx, 0, moved);
  commit();
}

function deletePage(page) {
  if (!page || !Array.isArray(state.pages)) return;
  pushUndo();
  state.pages = state.pages.filter((x) => x.id !== page.id);
  if (!state.pages.length) state.pages = [createPage('Главная', '🏠')];
  if (!state.pages.some((p) => p.id === state.activePageId)) state.activePageId = state.pages[0].id;
  commit();
  toast(`Страница «${page.name}» удалена (Ctrl+Z — вернуть)`);
}

function switchPageByDelta(delta) {
  if (!Array.isArray(state?.pages) || state.pages.length < 2) return;
  const idx = state.pages.findIndex((p) => p.id === state.activePageId);
  const nextIdx = (idx + delta + state.pages.length) % state.pages.length;
  const target = state.pages[nextIdx];
  if (!target || target.id === state.activePageId) return;
  state.activePageId = target.id;
  render();
  saveOnly();
}

function focusSearchWidgetOrCmdk() {
  const inp = board?.querySelector('.card.search input[type="search"], .card.search input[type="text"], .card.search input');
  if (inp) {
    inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
    inp.focus();
    inp.select?.();
    return;
  }
  cmdkCtrl.open();
}

const v6Api = {
  getState: () => state,
  getGridBounds: () => ({ cols: gridCols, rows: maxRows }),
  isZen: () => zenCtrl.isActive(),
  isEditing: () => editing,
  toggleZen: () => zenCtrl.toggle(),
  getTidyMode: () => state?.settings?.tidyMode || 'bento',
  autoTidy: (mode) => autoTidyBoard(mode),
  toggleEdit: () => {
    editing = !editing;
    if (editing) ensurePositions(activePage);
    render();
    saveOnly();
  },
  openWidgetPicker: (cellPos = null) => openWidgetPicker(cellPos),
  openSettings: () => openSettings(),
  openNewPage: () => openPageModal(null),
  openPageModal: (page) => openPageModal(page),
  duplicatePage: (page) => duplicatePage(page),
  reorderPage: (pageId, delta) => reorderPage(pageId, delta),
  deletePage: (page) => deletePage(page),
  openShortcutsHelp: () => openShortcutsModal(),
  openCommandPalette: () => cmdkCtrl.open(),
  switchPage: (pid) => {
    if (!state.pages.some((p) => p.id === pid)) return;
    state.activePageId = pid;
    render();
    saveOnly();
  },
  addWidget: (type) => addWidget(type),
  setThemeStyle: (themeId, styleId) => {
    if (!THEMES[themeId]) return;
    if (!state.settings.themeStyles || typeof state.settings.themeStyles !== 'object') {
      state.settings.themeStyles = defaultThemeStyles();
    }
    state.settings.theme = themeId;
    state.settings.themeStyles[themeId] = styleId;
    withInstantThemeSwitch(() => {
      applyTheme();
      saveOnly();
    });
    const st = THEMES[themeId].styles.find((x) => x.id === styleId);
    toast(`Тема: ${THEMES[themeId].name}${st ? ` · ${st.label}` : ''}`);
  },
  toggleTodoTask: (pageId, itemId, todoObj) => {
    const p = (state.pages || []).find((x) => x.id === pageId);
    const it = p?.items?.find((x) => x.id === itemId);
    if (!it || !Array.isArray(it.todos)) return;
    pushUndo();
    todoObj.done = !todoObj.done;
    commit();
    toast(todoObj.done ? `Выполнено: ${todoObj.text}` : `Возвращено: ${todoObj.text}`);
  },
  expandItem: (itemId) => {
    const it = activePage?.items?.find((x) => x.id === itemId);
    if (it && EXPANDABLE_TYPES.has(it.type)) openExpandModal(it);
  },
  editItem: (item) => openItemEditor(item),
  renameItem: (item) => openRename('Название виджета', item.label || defOf(item.type).name, (name) => {
    pushUndo();
    item.label = name;
    commit();
  }),
  openShortcutCatalog: (item) => openShortcutPresets((preset) => {
    pushUndo();
    Object.assign(item, { label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color });
    commit();
  }),
  openFolderCatalog: (item) => openShortcutPresets((preset) => {
    if (!Array.isArray(item.bookmarks)) item.bookmarks = [];
    pushUndo();
    item.bookmarks.push({ label: preset.label, url: preset.url, icon: preset.icon, iconId: preset.id, color: preset.color });
    commit();
  }),
  addFolderBookmark: (item) => addBookmark(item),
  duplicateItem: (item) => duplicateItem(item),
  moveItemToPage: (item, pid) => moveItemToPage(item, pid),
  quickResizeItem: (item, sz) => quickResizeItem(item, sz),
  deleteItem: (item) => {
    pushUndo();
    activePage.items = activePage.items.filter((x) => x.id !== item.id);
    commit();
    toast('Виджет удалён (Ctrl+Z — вернуть)');
  },
  saveOnly: () => saveOnly(),
  toast: (msg) => toast(msg),
};

const zenCtrl = createZenMode(v6Api);
const cmdkCtrl = createCommandPalette(v6Api);
const smartCtx = createSmartContextMenu(v6Api);

document.getElementById('cmdkBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  cmdkCtrl.open();
});
document.getElementById('zenBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  zenCtrl.toggle();
});
document.getElementById('tidyBtn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  autoTidyBoard();
});

board?.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.card') || isTyping(e.target)) return;
  e.preventDefault();
  closeMenu();
  const cellPos = gridCellFromClientPoint(e.clientX, e.clientY);
  smartCtx.openForBoard(e.clientX, e.clientY, cellPos);
});

// Show subtle 1-9 page index hints on tabs while holding Alt
document.addEventListener('keydown', (e) => {
  if (e.key === 'Alt' && !isTyping(e.target) && !zenCtrl.isActive()) {
    body.classList.add('show-nav-hints');
  }
});
document.addEventListener('keyup', (e) => {
  if (e.key === 'Alt') body.classList.remove('show-nav-hints');
});
window.addEventListener('blur', () => body.classList.remove('show-nav-hints'));

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !e.altKey && (e.key.toLowerCase() === 'k' || e.key.toLowerCase() === 'л')) {
    e.preventDefault();
    cmdkCtrl.open();
    return;
  }
  if (e.key === 'Escape') {
    if (cmdkCtrl.isOpen()) { cmdkCtrl.close(); return; }
    if (zenCtrl.isActive()) { zenCtrl.setActive(false); return; }
    smartCtx.close();
    return;
  }
  if (isTyping(e.target) || cmdkCtrl.isOpen()) return;

  // Alt + Left / Right for quick page navigation
  if (e.altKey && !mod && !zenCtrl.isActive()) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); switchPageByDelta(-1); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); switchPageByDelta(1); return; }
  }

  if (!isSidePanel && !mod && !e.altKey && (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А')) {
    e.preventDefault();
    zenCtrl.toggle();
    return;
  }
  if (!isSidePanel && !mod && !e.altKey && !zenCtrl.isActive() && (e.key === 't' || e.key === 'T' || e.key === 'е' || e.key === 'Е')) {
    e.preventDefault();
    autoTidyBoard();
    return;
  }
  if (!mod && !e.altKey && !zenCtrl.isActive() && e.key === '/') {
    e.preventDefault();
    focusSearchWidgetOrCmdk();
    return;
  }
  if (!mod && !e.altKey && !zenCtrl.isActive() && (e.key === '[' || e.key === 'х' || e.key === 'Х')) {
    e.preventDefault();
    switchPageByDelta(-1);
    return;
  }
  if (!mod && !e.altKey && !zenCtrl.isActive() && (e.key === ']' || e.key === 'ъ' || e.key === 'Ъ')) {
    e.preventDefault();
    switchPageByDelta(1);
    return;
  }
  if (!mod && !e.altKey && (e.key === '?' || (e.shiftKey && e.key === '/'))) {
    e.preventDefault();
    openShortcutsModal();
    return;
  }
  if (!mod && !e.altKey && /^[1-9]$/.test(e.key) && !zenCtrl.isActive()) {
    const idx = Number(e.key) - 1;
    const targetPage = state?.pages?.[idx];
    if (targetPage && targetPage.id !== state.activePageId) {
      e.preventDefault();
      state.activePageId = targetPage.id;
      render();
      saveOnly();
    }
  }
});
