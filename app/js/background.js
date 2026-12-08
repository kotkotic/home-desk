// Background service worker (MV3) — enables Side Panel on icon click,
// guarantees floating Pomodoro/Timer overlay injection, and powers the
// global Home Desk Quick Search (Alt+T) across all web pages + chrome:// popup fallback.

// Home Desk v7.2 — Modular Service Worker handlers
importScripts(
  'notes_media_bg.js',
  'notes_vault_bg.js',
  'media_bg_handler.js',
  'translate_bg_helper.js',
  'selection_actions_bg.js',
  'peek_pip_bg.js',
  'pin_screenshot_bg.js'
);

const POMO_LIVE_KEY = 'nt:pomo_live';
const STATE_KEY = 'nt:state';
const LAUNCHER_DRAFT_KEY = 'hd:launcher_draft';
const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
const CLIPBOARD_KEY = 'hd:v7:clipboard';
const DEFAULT_MODULES_CFG = {
  launcher: true,
  clipboard: true,
  note: true,
  forceDark: true,
  boosts: true,
  reader: true,
  screenshot: true,
  peek: true,
  hoverZoom: true,
  vinyl: true,
  selectionSquare: true,
  liveSidebar: true,
};

const DEFAULT_GLOBAL_HOTKEYS_CFG = {
  launcher: 'Alt+KeyT',
  clipboard: 'Alt+KeyV',
  note: 'Alt+KeyN',
  boosts: 'Alt+KeyB',
  reader: 'Alt+KeyR',
  screenshot: 'Alt+KeyS',
  pip: 'Alt+KeyP',
  vinyl: 'Alt+KeyM',
};

const STATE_CHUNK_SIZE = 60000;
const stateChunkKey = (i) => `nt:c${i}`;

async function loadHomeDeskState() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STATE_KEY], (head) => {
      if (chrome.runtime && chrome.runtime.lastError) { resolve({}); return; }
      const meta = head ? head[STATE_KEY] : null;
      if (!meta || typeof meta !== 'object') { resolve({}); return; }
      // Legacy plain object fallback
      if (meta.settings || meta.pages) { resolve(meta); return; }
      const count = Math.max(0, Number(meta.chunks) || 0);
      if (count === 0) {
        try {
          resolve(meta.inline ? JSON.parse(String(meta.inline)) : {});
        } catch (_) {
          resolve({});
        }
        return;
      }
      const keys = Array.from({ length: count }, (_, i) => stateChunkKey(i));
      chrome.storage.local.get(keys, (parts) => {
        if (chrome.runtime && chrome.runtime.lastError) { resolve({}); return; }
        const json = keys.map((k) => (parts && parts[k]) || '').join('');
        try {
          resolve(json ? JSON.parse(json) : {});
        } catch (_) {
          resolve({});
        }
      });
    });
  });
}

async function saveHomeDeskState(state) {
  const json = JSON.stringify(state);
  if (json.length < STATE_CHUNK_SIZE) {
    await chrome.storage.local.set({ [STATE_KEY]: { chunks: 0, inline: json } });
    await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => stateChunkKey(i)));
    return;
  }
  const chunks = Math.ceil(json.length / STATE_CHUNK_SIZE);
  const set = { [STATE_KEY]: { chunks } };
  for (let i = 0; i < chunks; i++) set[stateChunkKey(i)] = json.slice(i * STATE_CHUNK_SIZE, (i + 1) * STATE_CHUNK_SIZE);
  await chrome.storage.local.set(set);
  await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => stateChunkKey(chunks + i)));
}

// The selection bridge is loaded before these declarations by importScripts;
// expose the closures after definition so menu/message callbacks use real state storage.
globalThis.__HD_LOAD_HOME_DESK_STATE = loadHomeDeskState;
globalThis.__HD_SAVE_HOME_DESK_STATE = saveHomeDeskState;

function normalizeModulesCfg(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawGlobal = src.globalHotkeys && typeof src.globalHotkeys === 'object' ? src.globalHotkeys : {};
  const globalHotkeys = { ...DEFAULT_GLOBAL_HOTKEYS_CFG };
  for (const k of Object.keys(DEFAULT_GLOBAL_HOTKEYS_CFG)) {
    if (typeof rawGlobal[k] === 'string') globalHotkeys[k] = rawGlobal[k];
  }
  return {
    hotkeysEnabled: src.hotkeysEnabled !== false,
    modules: { ...DEFAULT_MODULES_CFG, ...(src.modules && typeof src.modules === 'object' ? src.modules : {}) },
    globalHotkeys,
    excludedDomains: Array.isArray(src.excludedDomains)
      ? src.excludedDomains.map((d) => String(d || '').trim().toLowerCase().replace(/^www\./, '')).filter(Boolean)
      : [],
  };
}

async function getModulesConfig() {
  try {
    const res = await chrome.storage.local.get(MODULES_CFG_KEY);
    if (res && res[MODULES_CFG_KEY] && typeof res[MODULES_CFG_KEY] === 'object') {
      return normalizeModulesCfg(res[MODULES_CFG_KEY]);
    }
  } catch (_) {}
  const st = await loadHomeDeskState();
  const cfg = normalizeModulesCfg({
    hotkeysEnabled: st?.settings?.hotkeysEnabled,
    modules: st?.settings?.modules,
    globalHotkeys: st?.settings?.globalHotkeys,
    excludedDomains: st?.settings?.excludedDomains,
  });
  chrome.storage.local.set({ [MODULES_CFG_KEY]: cfg }).catch(() => {});
  return cfg;
}

function isHostExcluded(url, excludedDomains) {
  if (!url || !Array.isArray(excludedDomains) || !excludedDomains.length) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return excludedDomains.some((raw) => {
      const rule = String(raw || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      return Boolean(rule) && (host === rule || host.endsWith('.' + rule));
    });
  } catch (_) {
    return false;
  }
}

const ACTION_TO_MODULE = {
  launcher: 'launcher',
  clipboard: 'clipboard',
  note: 'note',
  boosts: 'boosts',
  screenshot: 'screenshot',
  pip: 'peek',
  peek_url: 'peek',
  pip_url: 'peek',
  hover_zoom: 'hoverZoom',
  selection_square: 'selectionSquare',
  reader: 'reader',
  vinyl: 'vinyl',
};

globalThis.__HD_IS_MODULE_ALLOWED = async (moduleKey, url) => {
  const cfg = await getModulesConfig();
  if (moduleKey && cfg.modules[moduleKey] === false) return false;
  if (url && isHostExcluded(url, cfg.excludedDomains)) return false;
  return true;
};

function resolveDeskThemeMeta(settings = {}) {
  const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(settings.theme) ? settings.theme : 'clay';
  const styles = settings.themeStyles && typeof settings.themeStyles === 'object' ? settings.themeStyles : {};
  let styleId = styles[theme];
  const h = new Date().getHours();
  const isDay = h >= 7 && h < 20;

  if (theme === 'clay') {
    if (!['auto', 'sand', 'almond', 'espresso'].includes(styleId)) {
      styleId = ['sand', 'almond', 'espresso'].includes(settings.palette) ? settings.palette : 'sand';
    }
    const eff = styleId === 'auto' ? (isDay ? 'sand' : 'espresso') : styleId;
    return { theme, styleId, palette: eff };
  }
  if (theme === 'gta6') {
    if (!['auto', 'day', 'dusk', 'night'].includes(styleId)) styleId = 'auto';
    let eff = styleId;
    if (eff === 'auto') {
      eff = h >= 6 && h < 17 ? 'day' : (h >= 17 && h < 21 ? 'dusk' : 'night');
    }
    return { theme, styleId, palette: `gta6-${eff}` };
  }
  if (theme === 'liquid') {
    if (!['auto', 'noir', 'midsummer'].includes(styleId)) styleId = 'noir';
    const eff = styleId === 'auto' ? (isDay ? 'midsummer' : 'noir') : styleId;
    return { theme, styleId, palette: `liquid-${eff}` };
  }
  if (!['auto', 'obsidian', 'graphite', 'day'].includes(styleId)) styleId = 'obsidian';
  const eff = styleId === 'auto' ? (isDay ? 'day' : 'obsidian') : styleId;
  return { theme: 'nothing', styleId, palette: `nothing-${eff}` };
}


let launcherPopupWinId = null;
let cachedRates = { ts: 0, rates: { USD: 1, RUB: 96, EUR: 0.92, GBP: 0.79, KZT: 495, UAH: 41.5, CNY: 7.25, TRY: 34.5 } };

function enableSidePanelOnActionClick() {
  if (!chrome.sidePanel || typeof chrome.sidePanel.setPanelBehavior !== 'function') return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
}

function isInjectableUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

function isOwnExtensionUrl(url) {
  if (typeof url !== 'string') return false;
  const base = chrome.runtime.getURL('');
  return url.startsWith(base) || url.startsWith('chrome://newtab');
}

async function injectOverlayIntoTab(tabId, url) {
  if (!chrome.scripting || typeof chrome.scripting.executeScript !== 'function') return;
  if (!Number.isInteger(tabId) || tabId < 0) return;
  if (url !== undefined && !isInjectableUrl(url)) return;
  if (typeof globalThis.__HD_IS_MODULE_ALLOWED === 'function') {
    const allowed = await globalThis.__HD_IS_MODULE_ALLOWED(null, url);
    if (!allowed) return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['js/overlay_theme_kit.js', 'js/sfx_engine.js', 'js/pomodoro_overlay.js'],
    });
  } catch (_) {
    // Ignore restricted pages
  }
}

async function injectOverlayIntoAllOpenTabs() {
  if (!chrome.tabs || !chrome.scripting) return;
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    for (const tab of tabs) {
      if (tab && tab.id != null && isInjectableUrl(tab.url)) {
        injectOverlayIntoTab(tab.id, tab.url);
      }
    }
  } catch (_) {}
}

async function injectFeatureScriptsIntoOpenTabs() {
  if (!chrome.tabs || !chrome.scripting) return;
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  } catch (_) {
    return;
  }
  for (const tab of tabs) {
    if (!tab || !Number.isInteger(tab.id) || !isInjectableUrl(tab.url)) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['js/site_boosts_apply.js', 'js/hotkey_router.js'],
      });
    } catch (_) {
      // Ignore restricted tabs.
    }
  }
}

function shouldShowLive(val) {
  if (!val || typeof val !== 'object') return false;
  if (!val.active || !val.showOverlay) return false;
  if (val.paused) return (Number(val.remainingSec) || 0) > 0;
  return Number(val.endAt) > Date.now();
}

function syncActiveOverlayIfNeeded(tabId) {
  if (!chrome.storage || !chrome.storage.local) return;
  chrome.storage.local.get(POMO_LIVE_KEY, (res) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    const val = res ? res[POMO_LIVE_KEY] : null;
    if (!shouldShowLive(val)) return;
    if (Number.isInteger(tabId)) {
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (tab && isInjectableUrl(tab.url)) injectOverlayIntoTab(tab.id, tab.url);
      });
    } else {
      injectOverlayIntoAllOpenTabs();
    }
  });
}

// =========================================================================
// Home Desk Quick Search (Alt+T) — Global Command & URL Bar Backend
// =========================================================================

async function openLauncherPopupFallback(sourceWin) {
  // If popup is already open, close it (toggle behavior)
  if (launcherPopupWinId != null) {
    try {
      await chrome.windows.get(launcherPopupWinId);
      await chrome.windows.remove(launcherPopupWinId);
      launcherPopupWinId = null;
      return;
    } catch (_) {
      launcherPopupWinId = null;
    }
  }

  const width = 720;
  const height = 560;
  let left = 240;
  let top = 120;
  try {
    const w = sourceWin || await chrome.windows.getLastFocused();
    if (w && typeof w.left === 'number' && typeof w.width === 'number') {
      left = Math.max(0, Math.round(w.left + (w.width - width) / 2));
      top = Math.max(0, Math.round((w.top || 0) + Math.min(120, (w.height || 800) * 0.14)));
    }
  } catch (_) {}

  try {
    const win = await chrome.windows.create({
      url: chrome.runtime.getURL('launcher.html'),
      type: 'popup',
      width,
      height,
      left,
      top,
      focused: true,
    });
    launcherPopupWinId = win?.id ?? null;
  } catch (_) {}
}

if (chrome.windows && chrome.windows.onRemoved) {
  chrome.windows.onRemoved.addListener((winId) => {
    if (winId === launcherPopupWinId) launcherPopupWinId = null;
  });
}

async function triggerZenLauncherOnActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || tab.id == null) {
      await openLauncherPopupFallback();
      return;
    }

    // If active tab is our own launcher popup, close it
    if (tab.url && tab.url.startsWith(chrome.runtime.getURL('launcher.html'))) {
      if (tab.windowId != null) chrome.windows.remove(tab.windowId).catch(() => {});
      launcherPopupWinId = null;
      return;
    }

    // If active tab is Home Desk New Tab, send toggle directly
    if (isOwnExtensionUrl(tab.url)) {
      try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
        if (res && res.handled) return;
      } catch (_) {
        // Fallback to popup if newtab didn't answer
      }
    }

    // Standard web pages: send toggle, injecting script on demand if tab lacks launcher
    if (isInjectableUrl(tab.url)) {
      try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
        if (res && res.handled) return;
      } catch (_) {}
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ['js/overlay_theme_kit.js', 'js/sfx_engine.js', 'js/zen_launcher_overlay.js'],
        });
        await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
        return;
      } catch (_) {
        // Injection blocked on this URL -> fallback popup
      }
    }

    // Restricted pages (chrome://, chrome web store, edge://, PDF, etc.) -> sleek popup fallback
    const win = tab.windowId != null ? await chrome.windows.get(tab.windowId).catch(() => null) : null;
    await openLauncherPopupFallback(win);
  } catch (_) {
    await openLauncherPopupFallback();
  }
}

async function toggleClipNoteOverlay(messageType) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || tab.id == null || !tab.url) return;
    const ownPage = isOwnExtensionUrl(tab.url);
    if (!isInjectableUrl(tab.url) && !ownPage) return;
    try {
      const res = await chrome.tabs.sendMessage(tab.id, { type: messageType });
      if (res && res.handled) return;
    } catch (_) {}
    if (ownPage || !isInjectableUrl(tab.url)) return;
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['js/overlay_theme_kit.js', 'js/clipboard_note_overlay.js'],
    });
    await chrome.tabs.sendMessage(tab.id, { type: messageType });
  } catch (_) {}
}

const ACTION_DEBOUNCE_MS = 250;
const actionDebounceMap = new Map();

async function ensureInjectedAndSend(tabId, files, payload, opts = {}) {
  const sendOpts = opts.allFrames ? undefined : { frameId: 0 };
  try {
    const res = await chrome.tabs.sendMessage(tabId, payload, sendOpts);
    if (res && res.handled) return res;
  } catch (_) {}
  await chrome.scripting.executeScript({
    target: opts.allFrames ? { tabId, allFrames: true } : { tabId },
    files,
  });
  const res2 = await chrome.tabs.sendMessage(tabId, payload, sendOpts);
  return res2 && res2.handled ? res2 : { ok: true };
}
globalThis.__HD_ENSURE_INJECT_AND_SEND = ensureInjectedAndSend;

async function dispatchRoutedAction(explicitTab, action, extra = {}) {
  try {
    const tab = explicitTab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    const tabId = tab?.id ?? 'none';

    if (action !== 'hover_zoom' && action !== 'selection_square') {
      const key = `${tabId}:${action}`;
      const now = Date.now();
      const prev = actionDebounceMap.get(key) || 0;
      if (now - prev < ACTION_DEBOUNCE_MS) {
        return { ok: true, debounced: true };
      }
      actionDebounceMap.set(key, now);
    }

    const cfg = await getModulesConfig();
    if ((extra.source === 'hotkey' || extra.source === 'command') && cfg.hotkeysEnabled === false) {
      return { ok: false, reason: 'hotkeys_disabled' };
    }
    const modKey = ACTION_TO_MODULE[action];
    if (modKey && cfg.modules[modKey] === false) {
      return { ok: false, reason: 'module_disabled' };
    }
    if (tab?.url && isHostExcluded(tab.url, cfg.excludedDomains)) {
      return { ok: false, reason: 'domain_excluded' };
    }

    if (action === 'launcher') {
      await triggerZenLauncherOnActiveTab();
      return { ok: true };
    }
    if (action === 'clipboard') {
      await toggleClipNoteOverlay('HD_V7_TOGGLE_CLIPBOARD');
      return { ok: true };
    }
    if (action === 'note') {
      await toggleClipNoteOverlay('HD_V7_TOGGLE_FLOATING_NOTE');
      return { ok: true };
    }
    if (action === 'boosts') {
      return await triggerSiteBoostsOnActiveTab({ viaKeyboard: extra.source === 'hotkey' || extra.source === 'command' });
    }
    if (action === 'screenshot') {
      if (typeof globalThis.triggerPinScreenshotOnActiveTab === 'function') {
        const res = await globalThis.triggerPinScreenshotOnActiveTab(tab);
        if (res && !res.ok && typeof globalThis.notifyPinScreenshotError === 'function') {
          globalThis.notifyPinScreenshotError(res.reason);
        }
        return res;
      }
      return { ok: false, reason: 'unavailable' };
    }
    if (action === 'pip') {
      if (typeof globalThis.triggerFloatingPipOnActiveTab === 'function') {
        await globalThis.triggerFloatingPipOnActiveTab();
        return { ok: true };
      }
      return { ok: false, reason: 'unavailable' };
    }

    if (!tab || tab.id == null || !isInjectableUrl(tab.url)) {
      return { ok: false, reason: 'restricted_page' };
    }

    if (action === 'peek_url') {
      return await ensureInjectedAndSend(tab.id, ['js/overlay_theme_kit.js', 'js/peek_pip_overlay.js'], {
        type: 'HD_PEEK_OPEN_URL',
        url: extra.url,
        title: extra.title || '',
      });
    }
    if (action === 'pip_url') {
      return await ensureInjectedAndSend(tab.id, ['js/overlay_theme_kit.js', 'js/peek_pip_overlay.js'], {
        type: 'HD_PEEK_OPEN_PIP_URL',
        url: extra.url,
        title: extra.title || '',
      });
    }
    if (action === 'selection_square') {
      return await ensureInjectedAndSend(tab.id, ['js/overlay_theme_kit.js', 'js/selection_square.js'], {
        type: 'HD_SELECTION_SQUARE_WAKE',
      });
    }
    if (action === 'hover_zoom') {
      return await ensureInjectedAndSend(tab.id, ['js/overlay_theme_kit.js', 'js/hover_zoom_overlay.js'], {
        type: 'HD_HOVER_ZOOM_SHOW',
        src: extra.src,
        naturalWidth: extra.naturalWidth || 0,
        naturalHeight: extra.naturalHeight || 0,
        alt: extra.alt || '',
        rect: extra.rect || null,
      });
    }
    if (action === 'reader') {
      return await ensureInjectedAndSend(tab.id, ['js/overlay_theme_kit.js', 'js/reader_mode_overlay.js'], {
        type: 'HD_READER_TOGGLE',
      });
    }
    if (action === 'vinyl') {
      try {
        const res = await chrome.tabs.sendMessage(tab.id, { type: 'HD_MEDIA_TOGGLE_VINYL' }, { frameId: 0 });
        if (res && res.handled) return res;
      } catch (_) {}
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['js/media_vinyl_overlay.js'],
      });
      const res2 = await chrome.tabs.sendMessage(tab.id, { type: 'HD_MEDIA_TOGGLE_VINYL', forceShow: true }, { frameId: 0 });
      return res2 && res2.handled ? res2 : { ok: true };
    }
    return { ok: false, reason: 'unknown_action' };
  } catch (err) {
    return { ok: false, reason: err?.message || 'dispatch_failed' };
  }
}

const COMMAND_TO_ACTION = {
  'open-zen-launcher': 'launcher',
  'toggle-clipboard-history': 'clipboard',
  'toggle-floating-note': 'note',
  'open-site-boosts': 'boosts',
  'pin-screenshot': 'screenshot',
  'toggle-floating-pip': 'pip',
  'toggle-vinyl-player': 'vinyl',
};

async function triggerSiteBoostsOnActiveTab({ viaKeyboard = false, startZapper = false } = {}) {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || tab.id == null || !isInjectableUrl(tab.url)) {
      return { ok: false, reason: 'restricted_page' };
    }
    const payload = startZapper
      ? { type: 'HD_OPEN_BOOSTS', viaKeyboard, startZapper: true }
      : { type: 'HD_TOGGLE_BOOSTS', viaKeyboard };
    return await ensureInjectedAndSend(
      tab.id,
      ['js/overlay_theme_kit.js', 'js/site_boosts_apply.js', 'js/site_boosts_overlay.js'],
      payload
    );
  } catch (_) {
    return { ok: false, reason: 'inject_failed' };
  }
}

async function isHotkeysEnabled() {
  const cfg = await getModulesConfig();
  return cfg.hotkeysEnabled !== false;
}

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    const action = COMMAND_TO_ACTION[command];
    if (action) {
      dispatchRoutedAction(null, action, { source: 'command' });
    }
  });
}

async function getLauncherShortcutLabel() {
  try {
    const cmds = await chrome.commands.getAll();
    const c = (cmds || []).find((x) => x.name === 'open-zen-launcher');
    return c?.shortcut || 'Alt+T';
  } catch (_) {
    return 'Alt+T';
  }
}

function refreshExchangeRatesInBackground() {
  const now = Date.now();
  if (now - cachedRates.ts < 30 * 60 * 1000) return;
  cachedRates.ts = now - 25 * 60 * 1000; // throttle retries
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2200);
  fetch('https://open.er-api.com/v6/latest/USD', { signal: ctrl.signal })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.rates && data.rates.RUB) {
        cachedRates = { ts: Date.now(), rates: data.rates };
      }
    })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

function getExchangeRatesFast() {
  refreshExchangeRatesInBackground();
  return cachedRates.rates;
}

async function fetchLiveSuggestions(query, engine = 'google') {
  const q = String(query || '').trim();
  if (!q || q.length < 2) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1200);
  try {
    if (engine === 'yandex') {
      const url = `https://suggest.yandex.ru/suggest-ya.cgi?v=4&part=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].map((item) => (Array.isArray(item) ? item[0] : String(item || ''))).filter(Boolean).slice(0, 6);
      }
      return [];
    } else {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      if (Array.isArray(data) && Array.isArray(data[1])) {
        return data[1].map((s) => String(s || '')).filter(Boolean).slice(0, 6);
      }
      return [];
    }
  } catch (_) {
    clearTimeout(timer);
    return [];
  }
}

async function getHomeDeskContext() {
  const [st, draftRes] = await Promise.all([
    loadHomeDeskState(),
    new Promise((resolve) => chrome.storage.local.get([LAUNCHER_DRAFT_KEY], (r) => resolve(r || {}))),
  ]);
  const settings = st.settings || {};
  const deskTheme = resolveDeskThemeMeta(settings);
  const shortcuts = [];
  const snippets = [];
  const todos = [];
  for (const p of (st.pages || [])) {
    for (const it of (p.items || [])) {
      if (it.type === 'shortcut' && it.url) {
        shortcuts.push({ label: it.label || it.url, url: it.url, page: p.name });
      } else if (it.type === 'minifolder' && Array.isArray(it.bookmarks)) {
        for (const bm of it.bookmarks) {
          if (bm.url) shortcuts.push({ label: bm.label || bm.url, url: bm.url, page: p.name });
        }
      } else if (it.type === 'snippets' && Array.isArray(it.snippets)) {
        for (const sn of it.snippets) {
          snippets.push({ title: sn.title || '', text: sn.text || sn.body || '' });
        }
      } else if (it.type === 'todo' && Array.isArray(it.todos)) {
        for (const td of it.todos) {
          todos.push({ pageId: p.id, itemId: it.id, todoId: td.id, text: td.text || '', done: Boolean(td.done), page: p.name });
        }
      }
    }
  }
  return {
    theme: deskTheme.theme,
    styleId: deskTheme.styleId,
    palette: deskTheme.palette,
    accent: (typeof settings.customAccent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.customAccent))
      ? settings.customAccent
      : (typeof settings.accent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent : ''),
    launcherTheme: typeof settings.launcherTheme === 'string' && settings.launcherTheme ? settings.launcherTheme : 'sync',
    launcherOpenIn: settings.launcherOpenIn === 'current' ? 'current' : 'newtab',
    launcherEngine: settings.launcherEngine || 'google',
    launcherSuggestions: settings.launcherSuggestions !== false,
    launcherHistory: settings.launcherHistory !== false,
    draft: String(draftRes?.[LAUNCHER_DRAFT_KEY] || ''),
    shortcuts,
    snippets,
    todos,
  };
}

async function handleLauncherInit() {
  const [ctx, shortcut, tabs, topSites, historyItems, rates] = await Promise.all([
    getHomeDeskContext(),
    getLauncherShortcutLabel(),
    chrome.tabs.query({}).catch(() => []),
    (chrome.topSites?.get ? chrome.topSites.get().catch(() => []) : Promise.resolve([])),
    (chrome.history?.search ? chrome.history.search({ text: '', maxResults: 16, startTime: Date.now() - 14 * 86400000 }).catch(() => []) : Promise.resolve([])),
    Promise.resolve(getExchangeRatesFast()),
  ]);

  const cleanTabs = (tabs || [])
    .filter((t) => t.url && !t.url.startsWith(chrome.runtime.getURL('launcher.html')))
    .map((t) => ({ id: t.id, windowId: t.windowId, title: t.title || t.url, url: t.url, favIconUrl: t.favIconUrl || '', active: Boolean(t.active) }));

  const cleanTop = (topSites || []).slice(0, 8).map((s) => ({ title: s.title || s.url, url: s.url }));
  const cleanHistory = ctx.launcherHistory
    ? (historyItems || []).filter((h) => h.url && /^https?:\/\//i.test(h.url)).slice(0, 14).map((h) => ({ title: h.title || h.url, url: h.url, visitCount: h.visitCount || 1, lastVisitTime: h.lastVisitTime || 0 }))
    : [];

  return {
    ...ctx,
    shortcut,
    tabs: cleanTabs,
    topSites: cleanTop,
    history: cleanHistory,
    rates,
  };
}

async function handleLauncherSearch({ query, engine, includeHistory, includeSuggestions }) {
  const q = String(query || '').trim();
  if (!q) return { history: [], bookmarks: [], suggestions: [] };

  const tasks = [
    includeHistory && chrome.history?.search
      ? chrome.history.search({ text: q, maxResults: 10, startTime: Date.now() - 90 * 86400000 }).catch(() => [])
      : Promise.resolve([]),
    includeHistory && chrome.bookmarks?.search
      ? chrome.bookmarks.search(q).catch(() => [])
      : Promise.resolve([]),
    includeSuggestions
      ? fetchLiveSuggestions(q, engine)
      : Promise.resolve([]),
  ];

  const [hist, bms, sugg] = await Promise.all(tasks);
  return {
    history: (hist || []).filter((h) => h.url && /^https?:\/\//i.test(h.url)).slice(0, 8).map((h) => ({
      title: h.title || h.url,
      url: h.url,
      visitCount: h.visitCount || 1,
    })),
    bookmarks: (bms || []).filter((b) => b.url && /^https?:\/\//i.test(b.url)).slice(0, 6).map((b) => ({
      title: b.title || b.url,
      url: b.url,
    })),
    suggestions: sugg || [],
  };
}

async function pushTextToClipboardStore(rawText, source = null) {
  const text = String(rawText ?? '');
  const trimmed = text.trim();
  if (!trimmed) return null;
  const safeText = text.length > 40000 ? text.slice(0, 40000) : text;
  const detect = (t) => {
    if (/^(?:#[0-9a-f]{3,8})$/i.test(t) || /^(?:rgba?|hsla?|oklch|oklab)\(\s*[^()]{3,48}\)$/i.test(t)) return { kind: 'color', color: t };
    if (/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(t) && !t.includes('\n')) {
      let host = '';
      try { host = new URL(t).hostname.replace(/^www\./, ''); } catch (_) {}
      return { kind: 'link', host };
    }
    const lines = t.split(/\r?\n/);
    if ((lines.length >= 2 && /[{};()=>]|^\s*(const|let|var|function|class|import|export|def |SELECT |curl |git |npm |<\/?[a-z])/m.test(t))
      || /^(const|let|var|function|import|export|git |npm |npx |docker |python3? |curl |SELECT |CREATE )/i.test(t)) {
      return { kind: 'code', lines: lines.length };
    }
    if (source && source.host && t.length >= 24) return { kind: 'fragment' };
    return { kind: 'text' };
  };
  const meta = detect(trimmed);
  const res = await chrome.storage.local.get(CLIPBOARD_KEY).catch(() => ({}));
  const items = Array.isArray(res?.[CLIPBOARD_KEY]) ? res[CLIPBOARD_KEY] : [];
  const idx = items.findIndex((it) => it && it.kind !== 'image' && it.text === safeText);
  const now = Date.now();
  const entry = idx >= 0
    ? { ...items.splice(idx, 1)[0], ...meta, ts: now, source: source || null }
    : { id: `cl_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`, text: safeText, ...meta, pinned: false, ts: now, source: source || null };
  items.unshift(entry);
  const pinned = items.filter((x) => x.pinned).sort((a, b) => (b.pinnedAt || b.ts || 0) - (a.pinnedAt || a.ts || 0));
  const unpinned = items.filter((x) => !x.pinned).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  await chrome.storage.local.set({ [CLIPBOARD_KEY]: [...pinned, ...unpinned.slice(0, Math.max(0, 50 - pinned.length))] });
  return entry;
}

async function pushImageToClipboardStore({ dataUrl, thumbDataUrl, width = 0, height = 0, name = 'screenshot.png', source = null }) {
  if (!dataUrl || typeof globalThis.__HD_PUT_NOTE_MEDIA_DATAURL !== 'function') return null;
  const mediaMeta = await globalThis.__HD_PUT_NOTE_MEDIA_DATAURL(dataUrl, {
    name,
    mime: 'image/png',
    width,
    height,
    noteId: '__clipboard__',
  });
  const res = await chrome.storage.local.get(CLIPBOARD_KEY).catch(() => ({}));
  const items = Array.isArray(res?.[CLIPBOARD_KEY]) ? res[CLIPBOARD_KEY] : [];
  const now = Date.now();
  const entry = {
    id: `cl_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'image',
    mediaId: mediaMeta.id,
    thumbDataUrl: thumbDataUrl || (dataUrl.length < 35000 ? dataUrl : ''),
    width: Number(width) || 0,
    height: Number(height) || 0,
    text: `${name} (${width}×${height})`,
    pinned: false,
    ts: now,
    source: source || null,
  };
  items.unshift(entry);
  const pinned = items.filter((x) => x.pinned).sort((a, b) => (b.pinnedAt || b.ts || 0) - (a.pinnedAt || a.ts || 0));
  const unpinned = items.filter((x) => !x.pinned).sort((a, b) => (b.ts || 0) - (a.ts || 0));
  await chrome.storage.local.set({ [CLIPBOARD_KEY]: [...pinned, ...unpinned.slice(0, Math.max(0, 50 - pinned.length))] });
  return entry;
}

async function handleLauncherSlashCommand(cmd, arg, senderTab) {
  const winId = senderTab?.windowId;
  const queryOpts = winId != null ? { windowId: winId } : { currentWindow: true };
  if (cmd === 'mute') {
    const tabs = await chrome.tabs.query({});
    const activeId = senderTab?.id;
    let count = 0;
    for (const t of tabs) {
      if (t.id != null && t.id !== activeId && (!t.mutedInfo || !t.mutedInfo.muted)) {
        await chrome.tabs.update(t.id, { muted: true }).catch(() => {});
        count++;
      }
    }
    return { ok: true, count, message: `Замьючено вкладок: ${count}` };
  }
  if (cmd === 'dups') {
    const tabs = await chrome.tabs.query({});
    const seen = new Map();
    const toClose = [];
    const ordered = [...tabs].sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
    for (const t of ordered) {
      if (!t.url || t.id == null) continue;
      const norm = t.url.replace(/#.*$/, '');
      if (seen.has(norm)) toClose.push(t.id);
      else seen.set(norm, t.id);
    }
    if (toClose.length) await chrome.tabs.remove(toClose).catch(() => {});
    return { ok: true, count: toClose.length, message: toClose.length ? `Закрыто дубликатов: ${toClose.length}` : 'Дубликатов вкладок нет' };
  }
  if (cmd === 'sleep') {
    const tabs = await chrome.tabs.query({});
    let count = 0;
    for (const t of tabs) {
      if (t.id == null || t.active || t.pinned || t.audible || t.discarded) continue;
      if (!isInjectableUrl(t.url)) continue;
      try {
        await chrome.tabs.discard(t.id);
        count++;
      } catch (_) {}
    }
    return { ok: true, count, message: `Усыплено вкладок: ${count}` };
  }
  if (cmd === 'focus') {
    const mins = Math.max(5, Math.min(180, parseInt(arg, 10) || 25));
    if (typeof globalThis.__HD_START_FOCUS_MODE === 'function') {
      await globalThis.__HD_START_FOCUS_MODE(mins);
    }
    return { ok: true, message: `Режим фокуса + Site Blocker запущены на ${mins} мин` };
  }
  if (cmd === 'copy-tabs') {
    const tabs = await chrome.tabs.query(queryOpts);
    const list = tabs.filter((t) => t.url && !t.url.startsWith(chrome.runtime.getURL('launcher.html')));
    const asText = /^(text|txt|url|urls|plain)$/i.test(String(arg || '').trim());
    const output = list.map((t) => (asText ? t.url : `- [${(t.title || t.url).replace(/[\[\]]/g, '')}](${t.url})`)).join('\n');
    return { ok: true, count: list.length, text: output, message: `Скопировано вкладок: ${list.length}` };
  }
  if (cmd === 'read') {
    return await dispatchRoutedAction(senderTab, 'reader', { source: 'command' });
  }
  return { ok: false, message: 'Неизвестная команда' };
}

if (chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;

    if (msg.type === 'HD_ROUTE_ACTION') {
      dispatchRoutedAction(sender?.tab, msg.action, msg)
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_CLIPBOARD_CAPTURE') {
      pushTextToClipboardStore(msg.text, msg.source || null)
        .then((entry) => sendResponse({ ok: Boolean(entry), entry }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_CLIPBOARD_CAPTURE_IMAGE') {
      pushImageToClipboardStore(msg)
        .then((entry) => sendResponse({ ok: Boolean(entry), entry }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_SLASH_CMD') {
      handleLauncherSlashCommand(msg.cmd, msg.arg, sender?.tab)
        .then(sendResponse)
        .catch((err) => sendResponse({ ok: false, message: err?.message || 'Ошибка команды' }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_INIT') {
      handleLauncherInit().then(sendResponse).catch(() => sendResponse({ error: true }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_SEARCH') {
      handleLauncherSearch(msg).then(sendResponse).catch(() => sendResponse({ history: [], bookmarks: [], suggestions: [] }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_GET_SHORTCUT') {
      getLauncherShortcutLabel().then((shortcut) => sendResponse({ shortcut })).catch(() => sendResponse({ shortcut: 'Alt+T' }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_OPEN_URL') {
      const url = String(msg.url || '');
      const openInNewTab = msg.newTab !== false;
      const activateTab = msg.active !== false;
      if (!url) { sendResponse({ ok: false }); return false; }
      (async () => {
        try {
          if (openInNewTab || !sender?.tab?.id || (sender.tab.url && sender.tab.url.startsWith(chrome.runtime.getURL('launcher.html')))) {
            await chrome.tabs.create({ url, active: activateTab });
          } else {
            await chrome.tabs.update(sender.tab.id, { url });
          }
          if (activateTab) chrome.storage.local.set({ [LAUNCHER_DRAFT_KEY]: '' });
          sendResponse({ ok: true });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_SWITCH_TAB') {
      (async () => {
        try {
          if (msg.tabId != null) await chrome.tabs.update(msg.tabId, { active: true });
          if (msg.windowId != null) await chrome.windows.update(msg.windowId, { focused: true });
          sendResponse({ ok: true });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_CLOSE_TAB') {
      (async () => {
        try {
          if (msg.tabId != null) await chrome.tabs.remove(msg.tabId);
          sendResponse({ ok: true });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_SAVE_DRAFT') {
      chrome.storage.local.set({ [LAUNCHER_DRAFT_KEY]: String(msg.draft || '') }, () => sendResponse({ ok: true }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_OPEN_SHORTCUTS_PAGE') {
      chrome.tabs.create({ url: 'chrome://extensions/shortcuts', active: true }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_TOGGLE_TODO') {
      (async () => {
        try {
          const st = await loadHomeDeskState();
          if (!st || !Array.isArray(st.pages)) { sendResponse({ ok: false }); return; }
          const p = st.pages.find((x) => x.id === msg.pageId);
          const it = p?.items?.find((x) => x.id === msg.itemId);
          const td = it?.todos?.find((x) => (msg.todoId ? x.id === msg.todoId : x.text === msg.text));
          if (!td) { sendResponse({ ok: false }); return; }
          td.done = !td.done;
          await saveHomeDeskState(st);
          sendResponse({ ok: true, done: td.done });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_SET_THEME') {
      (async () => {
        try {
          const nextVal = String(msg.launcherTheme || 'sync');
          const st = await loadHomeDeskState();
          if (!st.settings || typeof st.settings !== 'object') st.settings = {};
          st.settings.launcherTheme = nextVal;
          await saveHomeDeskState(st);
          sendResponse({ ok: true, launcherTheme: nextVal });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_LAUNCHER_GET_THEME_CTX') {
      getHomeDeskContext().then((ctx) => sendResponse({
        ok: true,
        theme: ctx.theme,
        styleId: ctx.styleId,
        palette: ctx.palette,
        accent: ctx.accent,
        launcherTheme: ctx.launcherTheme,
      })).catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (typeof globalThis.handleNoteMediaMessage === 'function' && globalThis.handleNoteMediaMessage(msg, sendResponse)) {
      return true;
    }

    if (msg.type === 'HD_HOTKEY_FIRED_LOCALLY') {
      sendResponse({ ok: true });
      return false;
    }

    if (msg.type === 'HD_LAUNCHER_TRIGGER') {
      dispatchRoutedAction(sender?.tab, 'launcher', { source: 'hotkey' }).then(() => sendResponse({ ok: true })).catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_V7_ROUTE_HOTKEY') {
      dispatchRoutedAction(sender?.tab, msg.action, { source: 'hotkey' })
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_BOOSTS_OPEN_ACTIVE_TAB') {
      triggerSiteBoostsOnActiveTab({
        viaKeyboard: Boolean(msg.viaKeyboard),
        startZapper: Boolean(msg.startZapper),
      }).then(sendResponse);
      return true;
    }

    if (msg.type === 'HD_BOOSTS_GET_ACTIVE_STATUS') {
      (async () => {
        try {
          const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
          if (!tab || !isInjectableUrl(tab.url)) {
            sendResponse({ ok: true, supported: false, activeCount: 0 });
            return;
          }
          const host = new URL(tab.url).hostname.toLowerCase();
          chrome.storage.local.get(['hd:v7:boosts'], (res) => {
            const rule = res && res['hd:v7:boosts'] ? res['hd:v7:boosts'][host] : null;
            const activeCount = rule && rule.enabled !== false
              ? (Array.isArray(rule.zapped) ? rule.zapped.length : 0)
                + (rule.dark?.enabled ? 1 : 0)
                + (rule.typography?.font && rule.typography.font !== 'system' ? 1 : 0)
                + (rule.typography?.scale && rule.typography.scale !== 100 ? 1 : 0)
              : 0;
            sendResponse({ ok: true, supported: true, host, activeCount });
          });
        } catch (_) {
          sendResponse({ ok: false, supported: false, activeCount: 0 });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_POPUP_GET_STATUS') {
      (async () => {
        try {
          const [cfg, ctx, activeTabs] = await Promise.all([
            getModulesConfig(),
            getHomeDeskContext(),
            chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []),
          ]);
          const tab = activeTabs?.[0] || null;
          const url = tab?.url || '';
          const injectable = isInjectableUrl(url);
          let host = '';
          if (injectable) {
            try { host = new URL(url).hostname.toLowerCase(); } catch (_) {}
          }
          const cleanHost = host.replace(/^www\./, '');
          let siteDarkEnabled = false;
          if (host) {
            const boostsRes = await chrome.storage.local.get('hd:v7:boosts').catch(() => ({}));
            const rule = boostsRes?.['hd:v7:boosts']?.[host];
            siteDarkEnabled = Boolean(rule && rule.enabled !== false && rule.dark?.enabled);
          }
          sendResponse({
            ok: true,
            cfg,
            ctx,
            tab: {
              id: tab?.id ?? null,
              windowId: tab?.windowId ?? null,
              url,
              host,
              cleanHost,
              injectable,
              excluded: isHostExcluded(url, cfg.excludedDomains),
              siteDarkEnabled,
            },
          });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_POPUP_UPDATE_CONFIG') {
      updateModulesConfigFromUi({
        modulePatch: msg.modulePatch || null,
        hotkeysEnabled: msg.hotkeysEnabled,
        toggleHost: msg.toggleHost || '',
      })
        .then((cfg) => sendResponse({ ok: true, cfg }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (msg.type === 'HD_POPUP_TOGGLE_SITE_DARK') {
      (async () => {
        try {
          const host = String(msg.host || '').trim().toLowerCase();
          if (!host) { sendResponse({ ok: false }); return; }
          const res = await chrome.storage.local.get('hd:v7:boosts');
          const all = (res && res['hd:v7:boosts'] && typeof res['hd:v7:boosts'] === 'object') ? { ...res['hd:v7:boosts'] } : {};
          const cur = (all[host] && typeof all[host] === 'object') ? { ...all[host] } : {
            enabled: true,
            zapped: [],
            dark: { enabled: false, mode: 'charcoal', brightness: 100, contrast: 100 },
            typography: { font: 'system', scale: 100 },
          };
          const nextDark = !(cur.dark && cur.dark.enabled);
          cur.enabled = true;
          cur.dark = { mode: 'charcoal', brightness: 100, contrast: 100, ...(cur.dark || {}), enabled: nextDark };
          cur.updatedAt = Date.now();
          all[host] = cur;
          await chrome.storage.local.set({ 'hd:v7:boosts': all });
          if (nextDark) {
            const cfg = await getModulesConfig();
            if (cfg.modules.forceDark === false) {
              await updateModulesConfigFromUi({ modulePatch: { forceDark: true } });
            }
          }
          sendResponse({ ok: true, siteDarkEnabled: nextDark });
        } catch (_) {
          sendResponse({ ok: false });
        }
      })();
      return true;
    }

    if (msg.type === 'HD_SIDEPANEL_EXPAND_WIDGET') {
      (async () => {
        try {
          const pageId = String(msg.pageId || '');
          const itemId = String(msg.itemId || '');
          if (!itemId) { sendResponse({ ok: false, reason: 'missing_item' }); return; }

          const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
          if (tab && tab.id != null && isOwnExtensionUrl(tab.url)) {
            try {
              const res = await chrome.tabs.sendMessage(tab.id, {
                type: 'HD_EXPAND_WIDGET_LOCAL',
                pageId,
                itemId,
              });
              if (res && res.handled) {
                sendResponse({ ok: true, mode: 'newtab' });
                return;
              }
            } catch (_) {}
          }

          if (tab && tab.id != null && isInjectableUrl(tab.url)) {
            await ensureInjectedAndSend(
              tab.id,
              ['js/widget_expand_overlay.js'],
              { type: 'HD_WIDGET_EXPAND_OPEN', pageId, itemId },
              { frameId: 0 }
            );
            sendResponse({ ok: true, mode: 'overlay' });
            return;
          }

          const width = 1080;
          const height = 760;
          let left = 180;
          let top = 80;
          try {
            const win = tab?.windowId != null
              ? await chrome.windows.get(tab.windowId)
              : await chrome.windows.getLastFocused();
            if (win && typeof win.left === 'number' && typeof win.width === 'number') {
              left = Math.max(0, Math.round(win.left + (win.width - width) / 2));
              top = Math.max(0, Math.round((win.top || 0) + ((win.height || 860) - height) / 2));
            }
          } catch (_) {}

          const params = new URLSearchParams({
            hd_expand: '1',
            standalone: '1',
            pageId,
            itemId,
          });
          await chrome.windows.create({
            url: chrome.runtime.getURL(`newtab.html?${params.toString()}`),
            type: 'popup',
            width,
            height,
            left,
            top,
            focused: true,
          });
          sendResponse({ ok: true, mode: 'popup' });
        } catch (err) {
          sendResponse({ ok: false, reason: err?.message || 'expand_failed' });
        }
      })();
      return true;
    }

    if (self.HDSmartBg && self.HDSmartBg.handleMessage(msg, sender, sendResponse, {
      loadHomeDeskState,
      saveHomeDeskState,
    })) {
      return true;
    }

    return false;
  });
}

// =========================================================================
// Unified Chrome Context Menus (Selection + Image Viewer + Action Icon)
// =========================================================================

const MODULE_MENU_DEFS = [
  ['launcher', 'Быстрый поиск и команды'],
  ['clipboard', 'История буфера обмена'],
  ['note', 'Быстрая плавающая заметка'],
  ['forceDark', 'Force Dark (автотёмная тема)'],
  ['boosts', 'Site Boosts (Zapper и шрифты)'],
  ['reader', 'Режим чтения (Reader Mode)'],
  ['screenshot', 'Pin Screenshot'],
  ['peek', 'Peek и видео PiP'],
  ['hoverZoom', 'Просмотрщик картинок (ПКМ)'],
  ['vinyl', 'Виниловый плеер и микшер'],
  ['selectionSquare', 'Панель выделения текста'],
  ['liveSidebar', 'Live Sidebar (YouTube / Twitch)'],
];

const LAUNCH_MENU_DEFS = [
  ['launcher', 'Быстрый поиск'],
  ['note', 'Быстрая заметка'],
  ['clipboard', 'Буфер обмена'],
  ['boosts', 'Site Boosts'],
  ['reader', 'Режим чтения'],
  ['screenshot', 'Pin Screenshot'],
  ['pip', 'Откреплённое видео (PiP)'],
  ['vinyl', 'Виниловый плеер'],
];

function formatComboShort(combo) {
  if (!combo || typeof combo !== 'string') return '';
  return combo
    .split('+')
    .map((p) => {
      if (p === 'Mod') return 'Ctrl';
      if (p.startsWith('Key')) return p.slice(3);
      if (p.startsWith('Digit')) return p.slice(5);
      return p;
    })
    .join('+');
}

async function updateModulesConfigFromUi({ modulePatch = null, hotkeysEnabled = undefined, toggleHost = '' } = {}) {
  const curCfg = await getModulesConfig();
  const nextModules = { ...curCfg.modules };
  if (modulePatch && typeof modulePatch === 'object') {
    for (const [k, v] of Object.entries(modulePatch)) {
      if (Object.prototype.hasOwnProperty.call(DEFAULT_MODULES_CFG, k)) {
        nextModules[k] = Boolean(v);
      }
    }
  }
  const nextHotkeysEnabled = typeof hotkeysEnabled === 'boolean' ? hotkeysEnabled : curCfg.hotkeysEnabled;
  let nextExcluded = Array.isArray(curCfg.excludedDomains) ? [...curCfg.excludedDomains] : [];
  if (toggleHost) {
    const clean = String(toggleHost).trim().toLowerCase().replace(/^www\./, '');
    if (clean) {
      if (nextExcluded.includes(clean)) nextExcluded = nextExcluded.filter((d) => d !== clean);
      else nextExcluded.push(clean);
    }
  }

  const nextCfg = normalizeModulesCfg({
    hotkeysEnabled: nextHotkeysEnabled,
    modules: nextModules,
    globalHotkeys: curCfg.globalHotkeys,
    excludedDomains: nextExcluded,
  });

  await chrome.storage.local.set({ [MODULES_CFG_KEY]: nextCfg });

  if (modulePatch && modulePatch.vinyl === true) {
    try {
      const mp = await chrome.storage.local.get('hd:v7:media_prefs');
      const curPrefs = mp && mp['hd:v7:media_prefs'] && typeof mp['hd:v7:media_prefs'] === 'object'
        ? mp['hd:v7:media_prefs']
        : {};
      if (curPrefs.enabled === false) {
        await chrome.storage.local.set({ 'hd:v7:media_prefs': { ...curPrefs, enabled: true } });
      }
    } catch (_) {}
  }

  try {
    const st = await loadHomeDeskState();
    if (st && typeof st === 'object') {
      if (!st.settings || typeof st.settings !== 'object') st.settings = {};
      st.settings.hotkeysEnabled = nextCfg.hotkeysEnabled;
      st.settings.modules = { ...nextCfg.modules };
      st.settings.excludedDomains = [...nextCfg.excludedDomains];
      await saveHomeDeskState(st);
    }
  } catch (_) {}

  scheduleRebuildAllContextMenus(40);
  return nextCfg;
}

let contextMenuQueue = Promise.resolve();
let contextMenuTimer = 0;

function scheduleRebuildAllContextMenus(delay = 100) {
  clearTimeout(contextMenuTimer);
  contextMenuTimer = setTimeout(() => {
    rebuildAllContextMenus();
  }, delay);
}

function rebuildAllContextMenus() {
  if (!chrome?.contextMenus?.removeAll || !chrome?.contextMenus?.create) return contextMenuQueue;
  contextMenuQueue = contextMenuQueue.then(async () => {
    const cfg = await getModulesConfig();
    await new Promise((resolve) => chrome.contextMenus.removeAll(() => resolve()));

    const items = [];
    if (Array.isArray(globalThis.HD_SELECTION_CONTEXT_ITEMS)) {
      items.push(...globalThis.HD_SELECTION_CONTEXT_ITEMS);
    }

    if (cfg.modules.hoverZoom !== false) {
      items.push({
        id: 'hd_img_zoom',
        title: 'Приблизить и просмотреть · Home Desk',
        contexts: ['image'],
      });
    }

    items.push({ id: 'hd_act_launch', title: 'Открыть функцию', contexts: ['action'] });
    for (const [act, title] of LAUNCH_MENU_DEFS) {
      const lbl = formatComboShort(cfg.globalHotkeys?.[act]);
      items.push({
        id: `hd_act_launch:${act}`,
        parentId: 'hd_act_launch',
        title: lbl ? `${title} (${lbl})` : title,
        contexts: ['action'],
      });
    }

    items.push({ id: 'hd_act_modules', title: 'Модули (вкл / выкл)', contexts: ['action'] });
    for (const [key, title] of MODULE_MENU_DEFS) {
      items.push({
        id: `hd_act_mod:${key}`,
        parentId: 'hd_act_modules',
        type: 'checkbox',
        title,
        checked: cfg.modules[key] !== false,
        contexts: ['action'],
      });
    }

    items.push({
      id: 'hd_act_hotkeys',
      type: 'checkbox',
      title: 'Горячие клавиши поверх сайтов',
      checked: cfg.hotkeysEnabled !== false,
      contexts: ['action'],
    });
    items.push({
      id: 'hd_act_open_newtab',
      title: 'Открыть Home Desk',
      contexts: ['action'],
    });

    for (const item of items) {
      await new Promise((done) => {
        chrome.contextMenus.create(item, () => {
          void chrome.runtime?.lastError;
          done();
        });
      });
    }
  }).catch(() => {});
  return contextMenuQueue;
}

if (chrome?.contextMenus?.onClicked && !globalThis.__HD_BG_MENU_LISTENER) {
  globalThis.__HD_BG_MENU_LISTENER = true;
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    const id = String(info?.menuItemId || '');
    if (id === 'hd_img_zoom') {
      if (!tab?.id || !isInjectableUrl(tab.url) || !info?.srcUrl) return;
      (async () => {
        const cfg = await getModulesConfig();
        if (cfg.modules.hoverZoom === false || isHostExcluded(tab.url, cfg.excludedDomains)) return;
        await ensureInjectedAndSend(
          tab.id,
          ['js/overlay_theme_kit.js', 'js/hover_zoom_overlay.js'],
          { type: 'HD_HOVER_ZOOM_SHOW', src: info.srcUrl },
          { frameId: 0 }
        );
      })();
      return;
    }
    if (id.startsWith('hd_act_launch:')) {
      const action = id.slice('hd_act_launch:'.length);
      dispatchRoutedAction(tab, action, { source: 'popup' });
      return;
    }
    if (id.startsWith('hd_act_mod:')) {
      const key = id.slice('hd_act_mod:'.length);
      updateModulesConfigFromUi({ modulePatch: { [key]: Boolean(info.checked) } });
      return;
    }
    if (id === 'hd_act_hotkeys') {
      updateModulesConfigFromUi({ hotkeysEnabled: Boolean(info.checked) });
      return;
    }
    if (id === 'hd_act_open_newtab') {
      chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html'), active: true }).catch(() => {});
    }
  });
}

// =========================================================================
// Pomodoro Overlay Sync Listeners
// =========================================================================

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes[STATE_KEY]) {
      loadHomeDeskState().then((st) => {
        const cfg = normalizeModulesCfg({
          hotkeysEnabled: st?.settings?.hotkeysEnabled,
          modules: st?.settings?.modules,
          globalHotkeys: st?.settings?.globalHotkeys,
          excludedDomains: st?.settings?.excludedDomains,
        });
        chrome.storage.local.set({ [MODULES_CFG_KEY]: cfg }).catch(() => {});
      }).catch(() => {});
    }
    if (changes[MODULES_CFG_KEY]) {
      scheduleRebuildAllContextMenus(120);
    }
    if (changes[POMO_LIVE_KEY]) {
      const next = changes[POMO_LIVE_KEY].newValue;
      if (shouldShowLive(next)) {
        injectOverlayIntoAllOpenTabs();
      }
    }
  });
}

if (chrome.tabs && chrome.tabs.onActivated) {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    if (activeInfo && Number.isInteger(activeInfo.tabId)) {
      syncActiveOverlayIfNeeded(activeInfo.tabId);
    }
  });
}

if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab && isInjectableUrl(tab.url)) {
      syncActiveOverlayIfNeeded(tabId);
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  enableSidePanelOnActionClick();
  syncActiveOverlayIfNeeded();
  injectFeatureScriptsIntoOpenTabs();
  rebuildAllContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  enableSidePanelOnActionClick();
  syncActiveOverlayIfNeeded();
  injectFeatureScriptsIntoOpenTabs();
  rebuildAllContextMenus();
});

enableSidePanelOnActionClick();
rebuildAllContextMenus();

// Home Desk v7 — Focus Site Blocker (declarativeNetRequest + 5-min alarms)
importScripts('site_blocker_bg.js');
