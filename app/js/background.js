// Background service worker (MV3) — enables Side Panel on icon click,
// guarantees floating Pomodoro/Timer overlay injection, and powers the
// global Home Desk Quick Search (Alt+T) across all web pages + chrome:// popup fallback.

const POMO_LIVE_KEY = 'nt:pomo_live';
const STATE_KEY = 'nt:state';
const LAUNCHER_DRAFT_KEY = 'hd:launcher_draft';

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

function resolveDeskThemeMeta(settings = {}) {
  const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(settings.theme) ? settings.theme : 'clay';
  const styles = settings.themeStyles && typeof settings.themeStyles === 'object' ? settings.themeStyles : {};
  let styleId = styles[theme];
  if (theme === 'clay') {
    if (!['sand', 'almond', 'espresso'].includes(styleId)) {
      styleId = ['sand', 'almond', 'espresso'].includes(settings.palette) ? settings.palette : 'sand';
    }
    return { theme, styleId, palette: styleId };
  }
  if (theme === 'gta6') {
    if (!['auto', 'day', 'dusk', 'night'].includes(styleId)) styleId = 'auto';
    let eff = styleId;
    if (eff === 'auto') {
      const h = new Date().getHours();
      eff = h >= 6 && h < 17 ? 'day' : (h >= 17 && h < 21 ? 'dusk' : 'night');
    }
    return { theme, styleId, palette: `gta6-${eff}` };
  }
  if (theme === 'liquid') {
    if (!['noir', 'midsummer'].includes(styleId)) styleId = 'noir';
    return { theme, styleId, palette: `liquid-${styleId}` };
  }
  if (!['obsidian', 'graphite'].includes(styleId)) styleId = 'obsidian';
  return { theme: 'nothing', styleId, palette: `nothing-${styleId}` };
}


let launcherPopupWinId = null;
let cachedRates = { ts: 0, rates: { USD: 1, RUB: 96, EUR: 0.92, GBP: 0.79, KZT: 495, UAH: 41.5, CNY: 7.25, TRY: 34.5 } };

function enableSidePanelOnActionClick() {
  if (!chrome.sidePanel || typeof chrome.sidePanel.setPanelBehavior !== 'function') return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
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
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['js/pomodoro_overlay.js'],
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
        await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
        return;
      } catch (_) {
        // Fallback to popup if newtab didn't answer
      }
    }

    // Standard web pages: send toggle, injecting script on demand if tab predates install
    if (isInjectableUrl(tab.url)) {
      try {
        await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
        return;
      } catch (_) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['js/zen_launcher_overlay.js'],
          });
          await chrome.tabs.sendMessage(tab.id, { type: 'HD_TOGGLE_LAUNCHER' });
          return;
        } catch (_) {
          // Injection blocked on this URL -> fallback popup
        }
      }
    }

    // Restricted pages (chrome://, chrome web store, edge://, PDF, etc.) -> sleek popup fallback
    const win = tab.windowId != null ? await chrome.windows.get(tab.windowId).catch(() => null) : null;
    await openLauncherPopupFallback(win);
  } catch (_) {
    await openLauncherPopupFallback();
  }
}

async function isHotkeysEnabled() {
  const st = await loadHomeDeskState();
  return st?.settings?.hotkeysEnabled !== false;
}

if (chrome.commands && chrome.commands.onCommand) {
  chrome.commands.onCommand.addListener((command) => {
    if (command === 'open-zen-launcher') {
      isHotkeysEnabled().then((enabled) => {
        if (enabled) triggerZenLauncherOnActiveTab();
      });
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

if (chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return false;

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

    return false;
  });
}

// =========================================================================
// Pomodoro Overlay Sync Listeners
// =========================================================================

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[POMO_LIVE_KEY]) return;
    const next = changes[POMO_LIVE_KEY].newValue;
    if (shouldShowLive(next)) {
      injectOverlayIntoAllOpenTabs();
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
});

chrome.runtime.onStartup.addListener(() => {
  enableSidePanelOnActionClick();
  syncActiveOverlayIfNeeded();
});

enableSidePanelOnActionClick();
