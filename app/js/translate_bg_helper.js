// =========================================================================
// Home Desk v7.0 Module 05 — Smart Alt+T Background Helper
// Loaded inside MV3 service worker (js/background.js) via:
//   importScripts('translate_bg_helper.js');
//
// Provides CORS-free background handlers for:
//   • HD_SMART_TRANSLATE        — RU ↔ EN live translation (Google GTX + MyMemory fallback, LRU cache)
//   • HD_SMART_SAVE_SNIPPET     — 1-click save selection + source URL into Home Desk snippets
//   • HD_SMART_SAVE_READ_LATER  — `save` command -> Read Later Inbox (storage + widget sync)
//   • HD_SMART_GET_READ_LATER   — read saved inbox items (for Read Later widget / Alt+T)
//   • HD_SMART_GET_SNIPPETS     — read saved smart snippets
// =========================================================================

((root) => {
  'use strict';

  const SMART_SNIPPETS_KEY = 'hd:v7:smart_snippets';
  const READ_LATER_KEY = 'hd:v7:readlater';

  const MAX_TRANSLATE_CHARS = 4500;
  const CHUNK_LIMIT = 1400;
  const TRANSLATE_TIMEOUT_MS = 4500;
  const CACHE_MAX_ENTRIES = 80;
  const CACHE_TTL_MS = 30 * 60 * 1000;
  const MAX_SNIPPETS = 200;
  const MAX_READ_LATER = 500;

  // Bounded LRU translation cache: key -> { ts, data }
  const translateCache = new Map();

  function cacheGet(key) {
    const entry = translateCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      translateCache.delete(key);
      return null;
    }
    // Refresh LRU order
    translateCache.delete(key);
    translateCache.set(key, entry);
    return entry.data;
  }

  function cacheSet(key, data) {
    if (translateCache.has(key)) translateCache.delete(key);
    else if (translateCache.size >= CACHE_MAX_ENTRIES) {
      const oldest = translateCache.keys().next().value;
      if (oldest !== undefined) translateCache.delete(oldest);
    }
    translateCache.set(key, { ts: Date.now(), data });
  }

  function detectDirection(text, sl, tl) {
    const cleanSl = typeof sl === 'string' ? sl.toLowerCase().trim() : 'auto';
    const cleanTl = typeof tl === 'string' ? tl.toLowerCase().trim() : '';

    if ((cleanSl === 'ru' || cleanSl === 'en') && (cleanTl === 'ru' || cleanTl === 'en') && cleanSl !== cleanTl) {
      return { sl: cleanSl, tl: cleanTl };
    }

    const cyr = (text.match(/[а-яёА-ЯЁ]/g) || []).length;
    const lat = (text.match(/[a-zA-Z]/g) || []).length;

    if (cleanSl === 'ru') return { sl: 'ru', tl: 'en' };
    if (cleanSl === 'en') return { sl: 'en', tl: 'ru' };

    if (cyr > lat) return { sl: 'ru', tl: 'en' };
    return { sl: 'en', tl: 'ru' };
  }

  function splitIntoChunks(text, maxLen = CHUNK_LIMIT) {
    if (text.length <= maxLen) return [text];
    const chunks = [];
    let rest = text;
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf('\n', maxLen);
      if (cut < maxLen * 0.4) cut = rest.lastIndexOf('. ', maxLen);
      if (cut < maxLen * 0.4) cut = rest.lastIndexOf(' ', maxLen);
      if (cut < maxLen * 0.25) cut = maxLen;
      else cut += 1;
      chunks.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks.filter(Boolean);
  }

  async function fetchWithTimeout(url, timeoutMs = TRANSLATE_TIMEOUT_MS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: ctrl.signal,
        credentials: 'omit',
      });
      return res;
    } finally {
      clearTimeout(timer);
    }
  }

  async function translateChunkGoogle(chunk, sl, tl) {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(chunk)}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) {
      throw new Error('Unexpected Google Translate payload');
    }
    const translated = data[0]
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('');
    const detected = typeof data[2] === 'string' && data[2] ? data[2] : sl;
    return { text: translated, detected };
  }

  async function translateChunkMyMemory(chunk, sl, tl) {
    const pair = `${sl === 'auto' ? 'en' : sl}|${tl}`;
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${encodeURIComponent(pair)}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const translated = data?.responseData?.translatedText;
    if (!translated || Number(data?.responseStatus) >= 400) {
      throw new Error(data?.responseDetails || 'MyMemory error');
    }
    return { text: String(translated), detected: sl };
  }

  async function translateText({ text, sl = 'auto', tl = '' }) {
    const raw = String(text || '').trim();
    if (!raw) {
      return { ok: false, error: 'Пустой текст для перевода' };
    }

    const truncated = raw.length > MAX_TRANSLATE_CHARS;
    const input = truncated ? raw.slice(0, MAX_TRANSLATE_CHARS) : raw;
    const dir = detectDirection(input, sl, tl);
    const cacheKey = `${dir.sl}|${dir.tl}|${input}`;

    const cached = cacheGet(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }

    const chunks = splitIntoChunks(input, CHUNK_LIMIT);
    let provider = 'google';
    let detected = dir.sl;
    let outParts = [];

    try {
      for (const ch of chunks) {
        const part = await translateChunkGoogle(ch, dir.sl, dir.tl);
        outParts.push(part.text);
        if (part.detected) detected = part.detected;
      }
    } catch (_) {
      // Fallback to MyMemory if Google GTX is unreachable or rate-limited
      provider = 'mymemory';
      outParts = [];
      try {
        for (const ch of chunks) {
          const part = await translateChunkMyMemory(ch, dir.sl, dir.tl);
          outParts.push(part.text);
        }
      } catch (err) {
        return {
          ok: false,
          sl: dir.sl,
          tl: dir.tl,
          error: 'Не удалось перевести. Проверь соединение с интернетом.',
          details: String(err?.message || err || ''),
        };
      }
    }

    const translated = outParts.join('\n').trim();
    if (!translated) {
      return { ok: false, sl: dir.sl, tl: dir.tl, error: 'Пустой ответ переводчика' };
    }

    const result = {
      ok: true,
      translated,
      sl: dir.sl,
      tl: dir.tl,
      detected,
      provider,
      truncated,
      cached: false,
    };
    cacheSet(cacheKey, result);
    return result;
  }

  function storageGet(keys) {
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) { resolve({}); return; }
      chrome.storage.local.get(keys, (res) => {
        if (chrome.runtime?.lastError) { resolve({}); return; }
        resolve(res || {});
      });
    });
  }

  function storageSet(obj) {
    return new Promise((resolve) => {
      if (!chrome?.storage?.local) { resolve(false); return; }
      chrome.storage.local.set(obj, () => {
        resolve(!chrome.runtime?.lastError);
      });
    });
  }

  function buildSnippetTitle(text, sourceTitle) {
    const firstLine = String(text || '').split(/\r?\n/)[0].trim();
    if (firstLine.length <= 54) return firstLine || sourceTitle || 'Сниппет';
    return `${firstLine.slice(0, 52).trim()}…`;
  }

  async function saveSnippet(msg, sender, deps = {}) {
    const text = String(msg.text || '').trim();
    if (!text) return { ok: false, error: 'Нечего сохранять' };

    const sourceUrl = String(msg.sourceUrl || sender?.tab?.url || '').trim();
    const sourceTitle = String(msg.sourceTitle || sender?.tab?.title || '').trim();
    const title = String(msg.title || buildSnippetTitle(text, sourceTitle)).trim();
    const now = Date.now();
    const id = `sn_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const entry = {
      id,
      title,
      text,
      sourceUrl,
      sourceTitle,
      createdAt: now,
      source: 'alt_t',
    };

    // 1. Always persist in dedicated smart snippets list
    const stored = await storageGet([SMART_SNIPPETS_KEY]);
    const list = Array.isArray(stored[SMART_SNIPPETS_KEY]) ? stored[SMART_SNIPPETS_KEY] : [];
    const nextList = [entry, ...list].slice(0, MAX_SNIPPETS);
    await storageSet({ [SMART_SNIPPETS_KEY]: nextList });

    // 2. Also inject directly into the first Home Desk `snippets` widget in nt:state if present
    let savedToWidget = false;
    if (typeof deps.loadHomeDeskState === 'function' && typeof deps.saveHomeDeskState === 'function') {
      try {
        const st = await deps.loadHomeDeskState();
        if (st && Array.isArray(st.pages)) {
          let targetWidget = null;
          for (const p of st.pages) {
            if (!Array.isArray(p?.items)) continue;
            targetWidget = p.items.find((it) => it && it.type === 'snippets');
            if (targetWidget) break;
          }
          if (targetWidget) {
            if (!Array.isArray(targetWidget.snippets)) targetWidget.snippets = [];
            const formattedText = sourceUrl
              ? `${text}\n\n— Источник: ${sourceTitle ? `${sourceTitle} (${sourceUrl})` : sourceUrl}`
              : text;
            targetWidget.snippets.unshift({
              id,
              title,
              text: formattedText,
              sourceUrl,
              sourceTitle,
              createdAt: now,
            });
            await deps.saveHomeDeskState(st);
            savedToWidget = true;
          }
        }
      } catch (_) {
        // Dedicated storage already succeeded
      }
    }

    return { ok: true, id, entry, savedToWidget, totalCount: nextList.length };
  }

  async function resolveTabForReadLater(msg, sender) {
    let url = String(msg.url || '').trim();
    let title = String(msg.title || '').trim();
    let favIconUrl = String(msg.favIconUrl || '').trim();

    const extBase = chrome?.runtime?.getURL ? chrome.runtime.getURL('') : '';
    const isInvalidOrExt = (u) => !u || (extBase && u.startsWith(extBase));

    if (isInvalidOrExt(url) && sender?.tab?.url && !isInvalidOrExt(sender.tab.url)) {
      url = sender.tab.url;
      title = title || sender.tab.title || url;
      favIconUrl = favIconUrl || sender.tab.favIconUrl || '';
    }

    if (isInvalidOrExt(url) && chrome?.tabs?.query) {
      try {
        const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const tab = (tabs || []).find((t) => t?.url && !isInvalidOrExt(t.url));
        if (tab) {
          url = tab.url;
          title = title || tab.title || url;
          favIconUrl = favIconUrl || tab.favIconUrl || '';
        }
      } catch (_) {}
    }

    return { url, title: title || url, favIconUrl };
  }

  async function saveReadLater(msg, sender, deps = {}) {
    const tabInfo = await resolveTabForReadLater(msg, sender);
    if (!tabInfo.url || !/^https?:\/\//i.test(tabInfo.url)) {
      return { ok: false, error: 'Нельзя сохранить системную страницу в Read Later' };
    }

    const note = String(msg.note || '').trim();
    const tag = String(msg.tag || '').trim();
    const now = Date.now();
    const normUrl = tabInfo.url.replace(/#.*$/, '');

    const stored = await storageGet([READ_LATER_KEY]);
    const list = Array.isArray(stored[READ_LATER_KEY]) ? stored[READ_LATER_KEY] : [];
    const existingIdx = list.findIndex((x) => x && String(x.url || '').replace(/#.*$/, '') === normUrl);
    const alreadyExisted = existingIdx !== -1;

    const item = {
      id: alreadyExisted ? (list[existingIdx].id || `rl_${now}`) : `rl_${now}_${Math.random().toString(36).slice(2, 7)}`,
      url: tabInfo.url,
      title: tabInfo.title,
      favIconUrl: tabInfo.favIconUrl,
      note: note || (alreadyExisted ? (list[existingIdx].note || '') : ''),
      tag: tag || (alreadyExisted ? (list[existingIdx].tag || '') : ''),
      savedAt: now,
      read: false,
      source: 'alt_t',
    };

    const filtered = list.filter((_, i) => i !== existingIdx);
    const nextList = [item, ...filtered].slice(0, MAX_READ_LATER);
    await storageSet({ [READ_LATER_KEY]: nextList });

    // Optional sync into Home Desk `read_later` widget in nt:state (v7.0 09_widgets_pack compatibility)
    let syncedToWidget = false;
    if (typeof deps.loadHomeDeskState === 'function' && typeof deps.saveHomeDeskState === 'function') {
      try {
        const st = await deps.loadHomeDeskState();
        if (st && Array.isArray(st.pages)) {
          let rlWidget = null;
          for (const p of st.pages) {
            if (!Array.isArray(p?.items)) continue;
            rlWidget = p.items.find((it) => it && (it.type === 'read_later' || it.type === 'readlater'));
            if (rlWidget) break;
          }
          if (rlWidget) {
            if (!Array.isArray(rlWidget.items)) rlWidget.items = [];
            rlWidget.items = [
              item,
              ...rlWidget.items.filter((x) => x && String(x.url || '').replace(/#.*$/, '') !== normUrl),
            ].slice(0, MAX_READ_LATER);
            await deps.saveHomeDeskState(st);
            syncedToWidget = true;
          }
        }
      } catch (_) {}
    }

    return { ok: true, item, alreadyExisted, syncedToWidget, totalCount: nextList.length };
  }

  /**
   * Single message router for js/background.js.
   * Returns `true` if handled asynchronously (keep sendResponse channel open), `false` otherwise.
   */
  function handleMessage(msg, sender, sendResponse, deps = {}) {
    if (!msg || typeof msg !== 'object') return false;

    if (msg.type === 'HD_SMART_TRANSLATE') {
      translateText({ text: msg.text, sl: msg.sl, tl: msg.tl })
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false, error: 'Ошибка перевода' }));
      return true;
    }

    if (msg.type === 'HD_SMART_SAVE_SNIPPET') {
      saveSnippet(msg, sender, deps)
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false, error: 'Не удалось сохранить сниппет' }));
      return true;
    }

    if (msg.type === 'HD_SMART_SAVE_READ_LATER') {
      saveReadLater(msg, sender, deps)
        .then(sendResponse)
        .catch(() => sendResponse({ ok: false, error: 'Не удалось сохранить страницу' }));
      return true;
    }

    if (msg.type === 'HD_SMART_GET_READ_LATER') {
      storageGet([READ_LATER_KEY])
        .then((res) => sendResponse({ ok: true, items: Array.isArray(res[READ_LATER_KEY]) ? res[READ_LATER_KEY] : [] }))
        .catch(() => sendResponse({ ok: false, items: [] }));
      return true;
    }

    if (msg.type === 'HD_SMART_GET_SNIPPETS') {
      storageGet([SMART_SNIPPETS_KEY])
        .then((res) => sendResponse({ ok: true, items: Array.isArray(res[SMART_SNIPPETS_KEY]) ? res[SMART_SNIPPETS_KEY] : [] }))
        .catch(() => sendResponse({ ok: false, items: [] }));
      return true;
    }

    return false;
  }

  const api = {
    SMART_SNIPPETS_KEY,
    READ_LATER_KEY,
    detectDirection,
    splitIntoChunks,
    translateText,
    saveSnippet,
    saveReadLater,
    handleMessage,
  };

  if (typeof root !== 'undefined' && root) {
    root.HDSmartBg = api;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof self !== 'undefined' ? self : globalThis);
