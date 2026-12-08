// ============================================================================
// Home Desk v7 — Focus Site Blocker (Background Service Worker Module)
// Powered by chrome.declarativeNetRequest (dynamic rules) + chrome.alarms.
// Storage key: `hd:v7:blocker` in chrome.storage.local.
// Loaded via `importScripts('site_blocker_bg.js')` from js/background.js.
// ============================================================================

(() => {
  'use strict';

  const BLOCKER_KEY = 'hd:v7:blocker';
  const POMO_KEY = 'nt:pomo_live';
  const RULE_ID_BASE = 70000;
  const RULE_ID_MAX = 79999;
  const ALARM_ALLOW_PREFIX = 'hd_blocker_allow:';
  const ALARM_TIMER_END = 'hd_blocker_timer_end';

  const DEFAULT_CATEGORIES = [
    {
      id: 'video',
      label: 'Видео и стримы',
      domains: ['youtube.com', 'twitch.tv', 'tiktok.com', 'kick.com'],
    },
    {
      id: 'social',
      label: 'Соцсети',
      domains: ['vk.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com', 'threads.net'],
    },
    {
      id: 'messengers',
      label: 'Мессенджеры и развлечения',
      domains: ['web.telegram.org', 'discord.com', 'pikabu.ru', 'dtf.ru'],
    },
  ];

  const ALL_PRESET_DOMAINS = DEFAULT_CATEGORIES.flatMap((c) => c.domains);

  function todayStamp() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /**
   * Normalizes user-entered URL or hostname into a clean lowercase domain.
   * Strips protocol, credentials, path, port, and leading "www.".
   * Returns empty string if invalid.
   */
  function normalizeDomain(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim().toLowerCase();
    if (!s) return '';
    s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
    s = s.split(/[/?#]/)[0];
    s = s.replace(/^[^@]*@/, '');
    s = s.replace(/:\d+$/, '');
    s = s.replace(/^www\./, '');
    s = s.replace(/^\.+|\.+$/g, '');
    if (!s || s.length > 253) return '';
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return '';
    return s;
  }

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function defaultConfig() {
    return {
      enabled: false,
      bindToTimer: true,
      enabledDomains: [...ALL_PRESET_DOMAINS],
      customDomains: [],
      tempAllow: {},
      stats: { date: todayStamp(), blockedToday: 0 },
    };
  }

  function normalizeConfig(raw) {
    const base = defaultConfig();
    if (!raw || typeof raw !== 'object') return base;

    const customSet = new Set();
    if (Array.isArray(raw.customDomains)) {
      for (const item of raw.customDomains) {
        const d = normalizeDomain(item);
        if (d && !ALL_PRESET_DOMAINS.includes(d)) customSet.add(d);
      }
    }
    const customDomains = Array.from(customSet);
    const validPool = new Set([...ALL_PRESET_DOMAINS, ...customDomains]);

    let enabledDomains;
    if (Array.isArray(raw.enabledDomains)) {
      enabledDomains = Array.from(
        new Set(raw.enabledDomains.map(normalizeDomain).filter((d) => d && validPool.has(d)))
      );
    } else {
      enabledDomains = [...ALL_PRESET_DOMAINS];
    }

    const now = Date.now();
    const tempAllow = {};
    if (raw.tempAllow && typeof raw.tempAllow === 'object') {
      for (const [k, v] of Object.entries(raw.tempAllow)) {
        const d = normalizeDomain(k);
        const exp = Number(v);
        if (d && Number.isFinite(exp) && exp > now) {
          tempAllow[d] = exp;
        }
      }
    }

    const today = todayStamp();
    const stats =
      raw.stats && raw.stats.date === today
        ? { date: today, blockedToday: Math.max(0, Math.floor(Number(raw.stats.blockedToday) || 0)) }
        : { date: today, blockedToday: 0 };

    return {
      enabled: Boolean(raw.enabled),
      bindToTimer: raw.bindToTimer !== false,
      enabledDomains,
      customDomains,
      tempAllow,
      stats,
    };
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (!chrome.storage || !chrome.storage.local) {
        resolve({});
        return;
      }
      chrome.storage.local.get(keys, (res) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve({});
          return;
        }
        resolve(res || {});
      });
    });
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      if (!chrome.storage || !chrome.storage.local) {
        resolve();
        return;
      }
      chrome.storage.local.set(obj, () => resolve());
    });
  }

  async function loadConfig() {
    const res = await storageGet([BLOCKER_KEY]);
    return normalizeConfig(res[BLOCKER_KEY]);
  }

  async function saveConfig(cfg) {
    const normalized = normalizeConfig(cfg);
    await storageSet({ [BLOCKER_KEY]: normalized });
    return normalized;
  }

  async function loadPomoLive() {
    const res = await storageGet([POMO_KEY]);
    const val = res[POMO_KEY];
    return val && typeof val === 'object' ? val : null;
  }

  function isFocusTimerRunning(pomo) {
    if (!pomo || !pomo.active || pomo.paused) return false;
    const mode = String(pomo.mode || 'work');
    if (mode === 'short' || mode === 'long' || mode === 'break') return false;
    if (pomo.endAt) {
      return Number(pomo.endAt) > Date.now();
    }
    return (Number(pomo.remainingSec) || 0) > 0;
  }

  function computeEffectiveActive(cfg, pomo) {
    if (cfg.enabled) return true;
    if (cfg.bindToTimer && isFocusTimerRunning(pomo)) return true;
    return false;
  }

  function getActiveBlockedDomains(cfg, pomo) {
    if (!computeEffectiveActive(cfg, pomo)) return [];
    const now = Date.now();
    return cfg.enabledDomains.filter((domain) => {
      const allowUntil = Number(cfg.tempAllow[domain]) || 0;
      return allowUntil <= now;
    });
  }

  function domainMatchesUrl(domain, urlStr) {
    try {
      const u = new URL(urlStr);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      return host === domain || host.endsWith(`.${domain}`);
    } catch (_) {
      return false;
    }
  }

  // Serialized queue to avoid race conditions on updateDynamicRules
  let syncChain = Promise.resolve();

  function scheduleSync(opts = {}) {
    syncChain = syncChain
      .then(() => applyDynamicRules(opts))
      .catch(() => {});
    return syncChain;
  }

  async function syncAlarms(cfg, pomo) {
    if (!chrome.alarms) return;
    const now = Date.now();
    const desiredAllowAlarms = new Map();

    for (const [domain, exp] of Object.entries(cfg.tempAllow || {})) {
      if (exp > now) {
        desiredAllowAlarms.set(`${ALARM_ALLOW_PREFIX}${domain}`, exp);
      }
    }

    try {
      const existing = await chrome.alarms.getAll();
      for (const al of existing || []) {
        if (al.name.startsWith(ALARM_ALLOW_PREFIX) && !desiredAllowAlarms.has(al.name)) {
          await chrome.alarms.clear(al.name);
        }
      }
      for (const [name, when] of desiredAllowAlarms.entries()) {
        chrome.alarms.create(name, { when: Math.max(now + 1000, when) });
      }

      // Schedule rule drop when Focus timer expires
      if (cfg.bindToTimer && !cfg.enabled && isFocusTimerRunning(pomo) && Number(pomo.endAt) > now) {
        chrome.alarms.create(ALARM_TIMER_END, { when: Number(pomo.endAt) + 600 });
      } else {
        await chrome.alarms.clear(ALARM_TIMER_END);
      }
    } catch (_) {
      // Ignore alarms errors in restricted contexts
    }
  }

  async function applyDynamicRules({ redirectOpenDomain = null } = {}) {
    if (!chrome.declarativeNetRequest || typeof chrome.declarativeNetRequest.updateDynamicRules !== 'function') {
      return;
    }

    const [cfg, pomo] = await Promise.all([loadConfig(), loadPomoLive()]);
    const domains = getActiveBlockedDomains(cfg, pomo);

    const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
    const removeRuleIds = existingRules
      .map((r) => r.id)
      .filter((id) => id >= RULE_ID_BASE && id <= RULE_ID_MAX);

    const blockedPageUrl = chrome.runtime.getURL('blocked.html');
    const addRules = domains.slice(0, RULE_ID_MAX - RULE_ID_BASE).map((domain, index) => {
      const escaped = escapeRegex(domain);
      return {
        id: RULE_ID_BASE + index,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: {
            regexSubstitution: `${blockedPageUrl}?domain=${encodeURIComponent(domain)}&url=\\0`,
          },
        },
        condition: {
          regexFilter: `^https?://([^/]+\\.)?${escaped}(/.*)?$`,
          isUrlFilterCaseSensitive: false,
          resourceTypes: ['main_frame'],
        },
      };
    });

    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds,
      addRules,
    });

    await syncAlarms(cfg, pomo);

    // If a 5-minute pass just expired and blocking is still active, pull open tabs back to blocked.html
    if (redirectOpenDomain && domains.includes(redirectOpenDomain) && chrome.tabs) {
      try {
        const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
        for (const tab of tabs) {
          if (tab && tab.id != null && tab.url && domainMatchesUrl(redirectOpenDomain, tab.url)) {
            const target = `${blockedPageUrl}?domain=${encodeURIComponent(redirectOpenDomain)}&url=${encodeURIComponent(tab.url)}`;
            chrome.tabs.update(tab.id, { url: target }).catch(() => {});
          }
        }
      } catch (_) {}
    }
  }

  async function readFocusTaskFromHomeDesk() {
    try {
      // Reuse loadHomeDeskState from background.js if available
      const st = typeof loadHomeDeskState === 'function' ? await loadHomeDeskState() : null;
      const tasks = st?.settings?.zenTasks;
      if (Array.isArray(tasks) && tasks.length > 0) {
        const focused = tasks.find((t) => t && t.focused && !t.done && t.text);
        if (focused) return { text: String(focused.text), isFocused: true };
        const firstUndone = tasks.find((t) => t && !t.done && t.text);
        if (firstUndone) return { text: String(firstUndone.text), isFocused: false };
      }
      // Fallback to first undone board todo if no zenTasks
      for (const p of (st?.pages || [])) {
        for (const it of (p.items || [])) {
          if (it.type === 'todo' && Array.isArray(it.todos)) {
            const td = it.todos.find((x) => x && !x.done && x.text);
            if (td) return { text: String(td.text), isFocused: false };
          }
        }
      }
    } catch (_) {}
    return null;
  }

  async function getThemeContextSafe() {
    try {
      if (typeof getHomeDeskContext === 'function') {
        const ctx = await getHomeDeskContext();
        return {
          theme: ctx.theme,
          styleId: ctx.styleId,
          palette: ctx.palette,
          accent: ctx.accent,
        };
      }
    } catch (_) {}
    return { theme: 'clay', styleId: 'sand', palette: 'sand', accent: '' };
  }

  async function buildStatusPayload() {
    const [cfg, pomo, focusTask, themeCtx] = await Promise.all([
      loadConfig(),
      loadPomoLive(),
      readFocusTaskFromHomeDesk(),
      getThemeContextSafe(),
    ]);
    const timerActive = isFocusTimerRunning(pomo);
    const active = computeEffectiveActive(cfg, pomo);
    const activeDomains = getActiveBlockedDomains(cfg, pomo);
    return {
      ok: true,
      config: cfg,
      categories: DEFAULT_CATEGORIES,
      active,
      timerActive,
      activeDomainsCount: activeDomains.length,
      pomoLive: pomo,
      focusTask,
      themeCtx,
    };
  }

  // ---- Alarms Listener ----
  if (chrome.alarms && chrome.alarms.onAlarm) {
    chrome.alarms.onAlarm.addListener((alarm) => {
      if (!alarm || !alarm.name) return;
      if (alarm.name === ALARM_TIMER_END) {
        scheduleSync();
        return;
      }
      if (alarm.name.startsWith(ALARM_ALLOW_PREFIX)) {
        const domain = alarm.name.slice(ALARM_ALLOW_PREFIX.length);
        (async () => {
          const cfg = await loadConfig();
          if (cfg.tempAllow && Object.prototype.hasOwnProperty.call(cfg.tempAllow, domain)) {
            delete cfg.tempAllow[domain];
            await saveConfig(cfg);
          }
          await scheduleSync({ redirectOpenDomain: domain });
        })();
      }
    });
  }

  // ---- Storage Sync Listener ----
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[BLOCKER_KEY] || changes[POMO_KEY]) {
        scheduleSync();
      }
    });
  }

  globalThis.__HD_START_FOCUS_MODE = async function (minutes = 25) {
    const prev = await loadConfig();
    const next = await saveConfig({ ...prev, enabled: true });
    const now = Date.now();
    const durSec = Math.max(60, Math.round((Number(minutes) || 25) * 60));
    await storageSet({
      [POMO_KEY]: {
        active: true,
        paused: false,
        mode: 'work',
        timerMode: 'pomodoro',
        showOverlay: true,
        totalSec: durSec,
        remainingSec: durSec,
        endAt: now + durSec * 1000,
        startedAt: now,
        goal: 'Режим фокуса',
      },
    });
    await scheduleSync();
    return { ok: true, enabled: next.enabled };
  };

  // ---- Message API ----
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return false;
      if (!msg.type.startsWith('HD_BLOCKER_')) return false;

      if (msg.type === 'HD_BLOCKER_GET_STATE') {
        buildStatusPayload().then(sendResponse).catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_SET_CONFIG') {
        (async () => {
          const prev = await loadConfig();
          const next = await saveConfig({ ...prev, ...(msg.patch || {}) });
          await scheduleSync();
          const payload = await buildStatusPayload();
          sendResponse({ ...payload, config: next });
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_TOGGLE') {
        (async () => {
          const prev = await loadConfig();
          const nextEnabled = typeof msg.enabled === 'boolean' ? msg.enabled : !prev.enabled;
          await saveConfig({ ...prev, enabled: nextEnabled });
          await scheduleSync();
          sendResponse(await buildStatusPayload());
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_TEMP_ALLOW') {
        (async () => {
          const domain = normalizeDomain(msg.domain);
          const minutes = Math.max(1, Math.min(60, Math.floor(Number(msg.minutes) || 5)));
          if (!domain) {
            sendResponse({ ok: false, error: 'invalid_domain' });
            return;
          }
          const cfg = await loadConfig();
          const expiresAt = Date.now() + minutes * 60 * 1000;
          cfg.tempAllow[domain] = expiresAt;
          await saveConfig(cfg);
          await scheduleSync();
          sendResponse({ ok: true, domain, expiresAt });
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_REVOKE_ALLOW') {
        (async () => {
          const domain = normalizeDomain(msg.domain);
          if (!domain) {
            sendResponse({ ok: false });
            return;
          }
          const cfg = await loadConfig();
          delete cfg.tempAllow[domain];
          await saveConfig(cfg);
          await scheduleSync({ redirectOpenDomain: domain });
          sendResponse(await buildStatusPayload());
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_SYNC_TIMER') {
        (async () => {
          if (msg.pomoLive && typeof msg.pomoLive === 'object') {
            await storageSet({ [POMO_KEY]: msg.pomoLive });
          }
          await scheduleSync();
          sendResponse({ ok: true });
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_RECORD_HIT') {
        (async () => {
          const cfg = await loadConfig();
          const today = todayStamp();
          if (cfg.stats.date !== today) {
            cfg.stats = { date: today, blockedToday: 1 };
          } else {
            cfg.stats.blockedToday += 1;
          }
          await saveConfig(cfg);
          sendResponse({ ok: true, blockedToday: cfg.stats.blockedToday });
        })().catch(() => sendResponse({ ok: false }));
        return true;
      }

      if (msg.type === 'HD_BLOCKER_RETURN_TO_WORK') {
        (async () => {
          const tabId = sender?.tab?.id;
          const newtabUrl = chrome.runtime.getURL('newtab.html');
          try {
            const tabs = await chrome.tabs.query({ currentWindow: true });
            const homeTab = tabs.find(
              (t) =>
                t.id !== tabId &&
                t.url &&
                (t.url.startsWith(newtabUrl) || t.url.startsWith('chrome://newtab'))
            );
            if (homeTab && homeTab.id != null) {
              await chrome.tabs.update(homeTab.id, { active: true });
              if (tabId != null) await chrome.tabs.remove(tabId);
            } else if (tabId != null) {
              await chrome.tabs.update(tabId, { url: newtabUrl });
            }
            sendResponse({ ok: true });
          } catch (_) {
            sendResponse({ ok: false });
          }
        })();
        return true;
      }

      return false;
    });
  }

  // ---- Lifecycle Bootstrap ----
  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(() => {
      scheduleSync();
    });
  }
  if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(() => {
      scheduleSync();
    });
  }

  // Initial sync when service worker wakes up
  scheduleSync();
})();
