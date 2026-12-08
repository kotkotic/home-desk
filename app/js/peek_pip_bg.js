// =========================================================================
// Home Desk v7.0 — Module 06: Peek Preview + Floating PiP (Background)
// Loaded via `importScripts('peek_pip_bg.js')` in `js/background.js`.
//
// Responsibilities:
// • Scoped declarativeNetRequest session rules (IDs 60001–60999) to allow
//   iframe preview for sites sending X-Frame-Options / CSP frame-ancestors
//   strictly for the active tab's sub_frame requests, auto-cleaned on close.
// • Automatic & manual Chrome popup window fallback (`type: 'popup'`) with
//   remembered geometry, toggle behavior, and 1-click return to normal tab.
// • Global `Alt+P` (`toggle-floating-pip`) command handler with on-demand
//   content-script injection and restricted-page popup fallback.
// =========================================================================

(() => {
  'use strict';

  if (globalThis.__HD_PEEK_PIP_BG_INSTALLED) return;
  globalThis.__HD_PEEK_PIP_BG_INSTALLED = true;

  const DNR_RULE_BASE = 60001;
  const DNR_RULE_MAX = 60999;
  const PREFS_KEY = 'hd:v7:peek_pip_prefs';

  // tabId -> { ruleId: number, url: string, host: string, createdAt: number }
  const activeFrameRules = new Map();

  // popupWinId -> { url: string, sourceTabId: number | null, sourceWindowId: number | null }
  const activePipPopups = new Map();

  function isHttpUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url);
  }

  function safeParseUrl(raw) {
    try {
      const u = new URL(String(raw || ''));
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u;
    } catch (_) {
      return null;
    }
  }

  async function findSessionRuleIdsForTab(tabId) {
    if (!hasDnrSessionApi() || typeof chrome.declarativeNetRequest.getSessionRules !== 'function') {
      return [];
    }
    try {
      const rules = await chrome.declarativeNetRequest.getSessionRules();
      return (rules || [])
        .filter((r) => r.id >= DNR_RULE_BASE && r.id <= DNR_RULE_MAX && Array.isArray(r.condition?.tabIds) && r.condition.tabIds.includes(tabId))
        .map((r) => r.id);
    } catch (_) {
      return [];
    }
  }

  async function allocateRuleId(tabId) {
    if (activeFrameRules.has(tabId)) {
      return activeFrameRules.get(tabId).ruleId;
    }
    const used = new Set();
    for (const entry of activeFrameRules.values()) used.add(entry.ruleId);
    if (hasDnrSessionApi() && typeof chrome.declarativeNetRequest.getSessionRules === 'function') {
      try {
        const rules = await chrome.declarativeNetRequest.getSessionRules();
        for (const r of rules || []) {
          if (r.id >= DNR_RULE_BASE && r.id <= DNR_RULE_MAX) {
            if (Array.isArray(r.condition?.tabIds) && r.condition.tabIds.includes(tabId)) {
              return r.id;
            }
            used.add(r.id);
          }
        }
      } catch (_) {}
    }
    for (let id = DNR_RULE_BASE; id <= DNR_RULE_MAX; id++) {
      if (!used.has(id)) return id;
    }
    return DNR_RULE_BASE;
  }

  function hasDnrSessionApi() {
    return Boolean(
      typeof chrome !== 'undefined' &&
      chrome.declarativeNetRequest &&
      typeof chrome.declarativeNetRequest.updateSessionRules === 'function'
    );
  }

  // Strip frame-blocking headers strictly for sub_frame requests inside `tabId`
  async function allowFrameForTab(tabId, rawUrl) {
    const parsed = safeParseUrl(rawUrl);
    if (!parsed) {
      return { ok: false, dnrActive: false, reason: 'invalid_url' };
    }
    if (!Number.isInteger(tabId) || tabId < 0) {
      return { ok: true, dnrActive: false, reason: 'no_tab' };
    }
    if (!hasDnrSessionApi()) {
      return { ok: true, dnrActive: false, reason: 'dnr_unavailable' };
    }

    const ruleId = await allocateRuleId(tabId);
    const existingTabRuleIds = await findSessionRuleIdsForTab(tabId);
    const removeIds = Array.from(new Set([ruleId, ...existingTabRuleIds]));
    const rule = {
      id: ruleId,
      priority: 1,
      action: {
        type: 'modifyHeaders',
        responseHeaders: [
          { header: 'x-frame-options', operation: 'remove' },
          { header: 'frame-options', operation: 'remove' },
          { header: 'content-security-policy', operation: 'remove' },
          { header: 'content-security-policy-report-only', operation: 'remove' },
        ],
      },
      condition: {
        tabIds: [tabId],
        resourceTypes: ['sub_frame'],
      },
    };

    try {
      await chrome.declarativeNetRequest.updateSessionRules({
        removeRuleIds: removeIds,
        addRules: [rule],
      });
      activeFrameRules.set(tabId, {
        ruleId,
        url: parsed.href,
        host: parsed.hostname,
        createdAt: Date.now(),
      });
      return { ok: true, dnrActive: true, ruleId };
    } catch (err) {
      return {
        ok: true,
        dnrActive: false,
        reason: err && err.message ? err.message : 'dnr_error',
      };
    }
  }

  async function revokeFrameForTab(tabId) {
    if (!Number.isInteger(tabId)) {
      return { ok: true, removed: false };
    }
    const entry = activeFrameRules.get(tabId);
    activeFrameRules.delete(tabId);
    if (!hasDnrSessionApi()) return { ok: true, removed: false };
    try {
      const existingIds = await findSessionRuleIdsForTab(tabId);
      const removeRuleIds = Array.from(new Set([
        ...(entry ? [entry.ruleId] : []),
        ...existingIds,
      ]));
      if (!removeRuleIds.length) return { ok: true, removed: false };
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds });
      return { ok: true, removed: true };
    } catch (_) {
      return { ok: false, removed: false };
    }
  }

  async function clearAllModuleSessionRules() {
    activeFrameRules.clear();
    if (!hasDnrSessionApi() || typeof chrome.declarativeNetRequest.getSessionRules !== 'function') {
      return;
    }
    try {
      const rules = await chrome.declarativeNetRequest.getSessionRules();
      const ids = (rules || [])
        .map((r) => r.id)
        .filter((id) => id >= DNR_RULE_BASE && id <= DNR_RULE_MAX);
      if (ids.length) {
        await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: ids });
      }
    } catch (_) {}
  }

  // ---------- Popup Fallback & Floating Mini-Window Management ----------

  async function loadPopupPrefs() {
    if (!chrome.storage || !chrome.storage.local) return {};
    return new Promise((resolve) => {
      chrome.storage.local.get([PREFS_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve({});
          return;
        }
        resolve((res && res[PREFS_KEY]) || {});
      });
    });
  }

  async function savePopupGeometry(win) {
    if (!win || !chrome.storage || !chrome.storage.local) return;
    const prev = await loadPopupPrefs();
    const next = {
      ...prev,
      popupBounds: {
        width: Math.max(360, Math.min(1200, Math.round(win.width || 480))),
        height: Math.max(320, Math.min(960, Math.round(win.height || 640))),
        left: typeof win.left === 'number' ? Math.round(win.left) : undefined,
        top: typeof win.top === 'number' ? Math.round(win.top) : undefined,
      },
    };
    try {
      chrome.storage.local.set({ [PREFS_KEY]: next });
    } catch (_) {}
  }

  async function openPopupWindow({ url, mode = 'pip', width, height, sourceTabId = null, sourceWindowId = null }) {
    const parsed = safeParseUrl(url);
    if (!parsed) return { ok: false, error: 'invalid_url' };

    const prefs = await loadPopupPrefs();
    const saved = prefs.popupBounds || {};

    const defaultW = mode === 'peek' ? 920 : 480;
    const defaultH = mode === 'peek' ? 680 : 640;
    const w = Math.max(360, Math.min(1280, Math.round(width || (mode === 'pip' && saved.width ? saved.width : defaultW))));
    const h = Math.max(320, Math.min(960, Math.round(height || (mode === 'pip' && saved.height ? saved.height : defaultH))));

    let left = typeof saved.left === 'number' && mode === 'pip' ? saved.left : undefined;
    let top = typeof saved.top === 'number' && mode === 'pip' ? saved.top : undefined;

    try {
      const refWin = sourceWindowId != null
        ? await chrome.windows.get(sourceWindowId).catch(() => null)
        : await chrome.windows.getLastFocused().catch(() => null);

      if (refWin && typeof refWin.left === 'number' && typeof refWin.width === 'number') {
        if (mode === 'peek') {
          left = Math.max(0, Math.round(refWin.left + (refWin.width - w) / 2));
          top = Math.max(0, Math.round((refWin.top || 0) + (refWin.height - h) / 2));
        } else if (left === undefined || top === undefined) {
          left = Math.max(0, Math.round(refWin.left + refWin.width - w - 28));
          top = Math.max(0, Math.round((refWin.top || 0) + 72));
        }
      }
    } catch (_) {}

    const createOpts = {
      url: parsed.href,
      type: 'popup',
      width: w,
      height: h,
      focused: true,
    };
    if (typeof left === 'number') createOpts.left = left;
    if (typeof top === 'number') createOpts.top = top;

    try {
      const created = await chrome.windows.create(createOpts);
      if (created && created.id != null) {
        activePipPopups.set(created.id, {
          url: parsed.href,
          mode,
          sourceTabId,
          sourceWindowId,
        });
      }
      return { ok: true, windowId: created?.id ?? null };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'popup_failed' };
    }
  }

  async function returnToNormalTab({ url, closeWindowId = null, sourceTabId = null }) {
    const parsed = safeParseUrl(url);
    try {
      if (sourceTabId != null) {
        try {
          const existing = await chrome.tabs.get(sourceTabId);
          if (existing && existing.id != null) {
            await chrome.tabs.update(existing.id, { active: true });
            if (existing.windowId != null) {
              await chrome.windows.update(existing.windowId, { focused: true });
            }
            if (closeWindowId != null) {
              chrome.windows.remove(closeWindowId).catch(() => {});
            }
            return { ok: true, tabId: existing.id, reused: true };
          }
        } catch (_) {
          // Source tab was closed — fall through to creating a new tab
        }
      }

      if (!parsed) return { ok: false, error: 'invalid_url' };
      const normalWins = await chrome.windows.getAll({ windowTypes: ['normal'] }).catch(() => []);
      const targetWin = (normalWins || []).find((w) => w.focused) || (normalWins || [])[0];
      const tab = await chrome.tabs.create({
        url: parsed.href,
        active: true,
        ...(targetWin && targetWin.id != null ? { windowId: targetWin.id } : {}),
      });
      if (targetWin && targetWin.id != null) {
        chrome.windows.update(targetWin.id, { focused: true }).catch(() => {});
      }
      if (closeWindowId != null) {
        chrome.windows.remove(closeWindowId).catch(() => {});
      }
      return { ok: true, tabId: tab?.id ?? null, reused: false };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'open_tab_failed' };
    }
  }

  // ---------- Global Hotkey (Alt+P -> `toggle-floating-pip`) ----------

  async function triggerFloatingPipOnActiveTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (!tab || tab.id == null) return;

      // If active window is already one of our PiP popups, return it to a normal tab
      if (tab.windowId != null && activePipPopups.has(tab.windowId)) {
        const meta = activePipPopups.get(tab.windowId);
        await returnToNormalTab({
          url: tab.url || meta.url,
          closeWindowId: tab.windowId,
          sourceTabId: meta.sourceTabId,
        });
        return;
      }

      if (isHttpUrl(tab.url)) {
        // Always open Alt+P as a real OS popup window so it can float freely outside Chrome's window
        await openPopupWindow({
          url: tab.url,
          mode: 'pip',
          sourceTabId: tab.id,
          sourceWindowId: tab.windowId,
        });
      }
    } catch (_) {}
  }

  // Single arbiter lives in js/background.js (dispatchRoutedAction); expose trigger hook
  globalThis.triggerFloatingPipOnActiveTab = triggerFloatingPipOnActiveTab;

  // ---------- Lifecycle Cleanup Listeners ----------

  if (chrome.tabs && chrome.tabs.onRemoved) {
    chrome.tabs.onRemoved.addListener((tabId) => {
      revokeFrameForTab(tabId);
    });
  }

  if (chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
      if (changeInfo && typeof changeInfo.url === 'string') {
        revokeFrameForTab(tabId);
      }
    });
  }

  if (chrome.windows && chrome.windows.onBoundsChanged) {
    chrome.windows.onBoundsChanged.addListener((win) => {
      if (win && activePipPopups.has(win.id)) {
        const meta = activePipPopups.get(win.id);
        if (meta && meta.mode === 'pip') savePopupGeometry(win);
      }
    });
  }

  if (chrome.windows && chrome.windows.onRemoved) {
    chrome.windows.onRemoved.addListener((winId) => {
      activePipPopups.delete(winId);
    });
  }

  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(() => {
      clearAllModuleSessionRules();
    });
  }

  if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(() => {
      clearAllModuleSessionRules();
    });
  }

  // ---------- Message Bus ----------

  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'HD_PEEK_ALLOW_FRAME') {
        const tabId = sender?.tab?.id;
        allowFrameForTab(tabId, msg.url)
          .then(sendResponse)
          .catch(() => sendResponse({ ok: true, dnrActive: false }));
        return true;
      }

      if (msg.type === 'HD_PEEK_REVOKE_FRAME') {
        const tabId = sender?.tab?.id;
        revokeFrameForTab(tabId)
          .then(sendResponse)
          .catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_PEEK_OPEN_TAB') {
        const parsed = safeParseUrl(msg.url);
        if (!parsed) {
          sendResponse({ ok: false, error: 'invalid_url' });
          return false;
        }
        const active = msg.active !== false;
        chrome.tabs.create({
          url: parsed.href,
          active,
          ...(sender?.tab?.windowId != null ? { windowId: sender.tab.windowId } : {}),
          ...(typeof sender?.tab?.index === 'number' ? { index: sender.tab.index + 1 } : {}),
        })
          .then((tab) => sendResponse({ ok: true, tabId: tab?.id ?? null }))
          .catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_PEEK_OPEN_POPUP') {
        openPopupWindow({
          url: msg.url,
          mode: msg.mode === 'peek' ? 'peek' : 'pip',
          width: msg.width,
          height: msg.height,
          sourceTabId: sender?.tab?.id ?? null,
          sourceWindowId: sender?.tab?.windowId ?? null,
        })
          .then(sendResponse)
          .catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_PEEK_RETURN_TAB') {
        returnToNormalTab({
          url: msg.url,
          closeWindowId: null,
          sourceTabId: msg.reuseSourceTab ? (sender?.tab?.id ?? null) : null,
        })
          .then(sendResponse)
          .catch(() => sendResponse({ ok: false }));
        return true;
      }

      return false;
    });
  }
})();
