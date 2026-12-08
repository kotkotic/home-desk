// =========================================================================
// Home Desk v7 — Clipboard History (Alt+V) + Floating Note (Alt+N) Overlay
// =========================================================================
// Self-contained Shadow DOM content script for Chrome MV3.
// - Clipboard History (Alt+V): captures last 30 copied items locally under
//   `hd:v7:clipboard`, smart type detection (HEX/OKLCH colors with swatch,
//   links, code, fragments, text), search, pin, 1-click paste (Enter),
//   copy back, and send-to-note.
// - Floating Note (Alt+N): compact draggable & resizable window in Shadow DOM,
//   capture page selection, inline checkboxes (compatible with Home Desk
//   `.note-inline-chk`), Rich Images (Ctrl+V / Drag&Drop / + Фото) via
//   `hd_note_media_v1` bridge, 3 layout modes (По ширине / Сбоку / Сетка),
//   paragraph DnD, Lightbox on double-click, and live auto-sync with Home Desk's
//   main `note` widget in `nt:state`.
// - Shares Home Desk unified design tokens (`css/theme_tokens.css`) across
//   Clay Studio, Liquid Glass, Studio Matte · Nothing, and GTA VI.
// =========================================================================

(() => {
  'use strict';

  if (window !== window.top) return;
  if (window.__hdV7ClipNoteMounted) return;
  window.__hdV7ClipNoteMounted = true;

  const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  const hasRuntime = typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function';

  // Storage keys
  const CLIP_KEY = 'hd:v7:clipboard';
  const NOTE_PREFS_KEY = 'hd:v7:floating_note_prefs';
  const VAULT_REV_KEY = 'hd:v7:notes_vault_rev';
  const STATE_KEY = 'nt:state';
  const STATE_CHUNK_KEY = (i) => `nt:c${i}`;
  const STATE_CHUNK_SIZE = 60000;
  const MAX_CLIP_ITEMS = 50;
  const VIEWPORT_MARGIN = 12;

  const DEFAULT_NOTE_PREFS = {
    x: null,
    y: null,
    w: 300,
    h: 300,
    targetNoteId: '',
  };

  // ---------- Minimalist Monochrome SVG Icons (Anti-Slop, 0 Emojis) ----------
  const SVG = {
    search: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.8"/><path d="m16.5 16.5-3.4-3.4"/></svg>',
    pin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.8 2.4 13.6 6.2l-2.4 1.6-.6 3-1.8-1.8-3.4 3.4-.6-.6 3.4-3.4-1.8-1.8 3-.6 1.4-3.6Z"/></svg>',
    pinFilled: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.8 2.1a.7.7 0 0 1 1 .1l3 3a.7.7 0 0 1-.1 1.07l-2.1 1.4-.52 2.6a.7.7 0 0 1-1.18.36L8.3 9.03l-3.2 3.2a.6.6 0 1 1-.85-.85l3.2-3.2-1.6-1.6a.7.7 0 0 1 .36-1.18l2.6-.52 1.4-2.1a.7.7 0 0 1-.41-.68Z"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.2" y="5.2" width="8.4" height="8.4" rx="1.6"/><path d="M10.8 5.2V3.6a1.4 1.4 0 0 0-1.4-1.4H3.6a1.4 1.4 0 0 0-1.4 1.4v5.8a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>',
    paste: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.6v7.6M5 7.4 8 10.4l3-3"/><path d="M3 13.2h10"/></svg>',
    note: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.6" y="2.2" width="10.8" height="11.6" rx="2"/><path d="M5.4 6h5.2M5.4 8.8h5.2M5.4 11.4h3.2"/></svg>',
    clip: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.2" y="3.2" width="9.6" height="11" rx="1.8"/><path d="M6 2h4a1 1 0 0 1 1 1v1.2H5V3a1 1 0 0 1 1-1Z"/></svg>',
    trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 4.2h10.8M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.2 4.2l.6 8.8a1 1 0 0 0 1 .9h4.4a1 1 0 0 0 1-.9l.6-8.8"/></svg>',
    close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    link: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 3.2h3.6v3.6M12.8 3.2 7.6 8.4M6.8 4.4H4a1.6 1.6 0 0 0-1.6 1.6v6A1.6 1.6 0 0 0 4 13.6h6a1.6 1.6 0 0 0 1.6-1.6V9.2"/></svg>',
    check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4"/><path d="m5.5 8.2 1.8 1.8 3.4-3.6"/></svg>',
    tick: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 6.2 4.8 8.8 9.8 3.4"/></svg>',
    photo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.8" width="12" height="10.4" rx="2"/><circle cx="5.8" cy="6.4" r="1.1"/><path d="m14 10.6-3.2-3.2a1 1 0 0 0-1.4 0L4.2 12.6"/></svg>',
    capture: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.4 5.2V3.4a1 1 0 0 1 1-1h1.8M10.8 2.4h1.8a1 1 0 0 1 1 1v1.8M13.6 10.8v1.8a1 1 0 0 1-1 1h-1.8M5.2 13.6H3.4a1 1 0 0 1-1-1v-1.8"/><path d="M5.6 8h4.8M8 5.6v4.8"/></svg>',
    full: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="1.8" y="3" width="12.4" height="10" rx="1.8"/></svg>',
    side: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="1.8" y="3" width="6.2" height="10" rx="1.6"/><path d="M10.5 5h3.7M10.5 8h3.7M10.5 11h2.6"/></svg>',
    grid: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="1.8" y="2.2" width="5.2" height="5.2" rx="1.2"/><rect x="9" y="2.2" width="5.2" height="5.2" rx="1.2"/><rect x="1.8" y="8.6" width="5.2" height="5.2" rx="1.2"/><rect x="9" y="8.6" width="5.2" height="5.2" rx="1.2"/></svg>',
    expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M9.8 2.2h4v4M13.8 2.2 9.2 6.8M6.2 13.8h-4v-4M2.2 13.8l4.6-4.6"/></svg>',
    collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.8 2.2v4h-4M6 6 2 2M10.2 13.8v-4h4M10 10l4 4"/></svg>',
    bold: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 3h4.2a2.4 2.4 0 0 1 0 4.8H4.5zM4.5 7.8h4.8a2.6 2.6 0 0 1 0 5.2H4.5z"/></svg>',
    italic: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" aria-hidden="true"><path d="M10 3H6.5M9.5 13H6M9 3 7 13"/></svg>',
    strike: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2.5 8h11M10.8 4.6c-.4-1-1.4-1.6-2.8-1.6-1.6 0-2.7.9-2.7 2.1 0 1.1.8 1.7 2.3 2.1M5.2 11.4c.5 1.1 1.6 1.6 3 1.6 1.7 0 2.8-.9 2.8-2.2 0-.6-.2-1.1-.6-1.5"/></svg>',
    code: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M8.8 3.2l-1.6 9.6"/></svg>',
    quote: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 4v8M6.5 5.5h6.3M6.5 8.5h5M6.5 11.5h3.5"/></svg>',
    list: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 4.2h7.5M6 8h7.5M6 11.8h7.5M2.8 4.2h.1M2.8 8h.1M2.8 11.8h.1"/></svg>',
    wide: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 3v10M13.5 3v10M5.5 8h5M7 6.5 5.5 8 7 9.5M9 6.5 10.5 8 9 9.5"/></svg>',
    grip: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="5.5" cy="8" r="1.1"/><circle cx="10.5" cy="8" r="1.1"/><circle cx="5.5" cy="12" r="1.1"/><circle cx="10.5" cy="12" r="1.1"/></svg>',
    prev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.2 5.2 8 10 12.8"/></svg>',
    next: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.2 10.8 8 6 12.8"/></svg>',
  };

  // ---------- Utilities ----------
  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function genId(prefix = 'id') {
    const r = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 10);
    return `${prefix}_${r}`;
  }

  function formatRelTime(ts) {
    const diff = Math.max(0, Math.floor((Date.now() - Number(ts || 0)) / 1000));
    if (diff < 10) return 'только что';
    if (diff < 60) return `${diff} сек`;
    const m = Math.floor(diff / 60);
    if (m < 60) return `${m} мин`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h} ч`;
    const d = Math.floor(h / 24);
    return `${d} дн`;
  }

  function sendMsg(payload) {
    if (!hasRuntime) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime.lastError) { resolve(null); return; }
          resolve(res || null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  // ---------- Chunked `nt:state` Reader / Writer (matches js/storage.js) ----------
  async function loadHomeDeskState() {
    if (!hasChrome) return null;
    try {
      const head = await chrome.storage.local.get(STATE_KEY);
      const meta = head?.[STATE_KEY];
      if (!meta || typeof meta !== 'object') return null;
      const count = Math.max(0, Number(meta.chunks) || 0);
      let json = '';
      if (count > 0) {
        const keys = Array.from({ length: count }, (_, i) => STATE_CHUNK_KEY(i));
        const parts = await chrome.storage.local.get(keys);
        json = keys.map((k) => parts[k] || '').join('');
      } else {
        json = String(meta.inline || '');
      }
      return json ? JSON.parse(json) : null;
    } catch (_) {
      return null;
    }
  }

  async function saveHomeDeskState(state) {
    if (!hasChrome || !state) return false;
    try {
      const json = JSON.stringify(state);
      if (json.length < STATE_CHUNK_SIZE) {
        await chrome.storage.local.set({ [STATE_KEY]: { chunks: 0, inline: json } });
        await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => STATE_CHUNK_KEY(i)));
        return true;
      }
      const chunks = Math.ceil(json.length / STATE_CHUNK_SIZE);
      const set = { [STATE_KEY]: { chunks } };
      for (let i = 0; i < chunks; i++) {
        set[STATE_CHUNK_KEY(i)] = json.slice(i * STATE_CHUNK_SIZE, (i + 1) * STATE_CHUNK_SIZE);
      }
      await chrome.storage.local.set(set);
      await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => STATE_CHUNK_KEY(chunks + i)));
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---------- Clipboard Classification & Storage (`hd:v7:clipboard`) ----------
  const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
  const FUNC_COLOR_RE = /^(?:rgba?|hsla?|oklch|oklab)\(\s*[^()]{3,48}\)$/i;
  const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

  function detectClipType(text, source) {
    const t = String(text || '').trim();
    if (HEX_COLOR_RE.test(t) || FUNC_COLOR_RE.test(t)) {
      return { kind: 'color', color: t };
    }
    if (URL_RE.test(t) && !t.includes('\n')) {
      let host = '';
      try { host = new URL(t).hostname.replace(/^www\./, ''); } catch (_) {}
      return { kind: 'link', host };
    }
    const lines = t.split(/\r?\n/);
    const looksCode = (
      (lines.length >= 2 && /[{};()=>]|^\s*(const|let|var|function|class|import|export|def |SELECT |curl |git |npm |<\/?[a-z])/m.test(t)) ||
      /^(const|let|var|function|import|export|git |npm |npx |docker |python3? |curl |SELECT |CREATE )/i.test(t) ||
      (/[{};]/.test(t) && /=>|===|!==|\(\)|<\/[a-z]+>/i.test(t))
    );
    if (looksCode) {
      return { kind: 'code', lines: lines.length };
    }
    if (source && source.host && t.length >= 24) {
      return { kind: 'fragment' };
    }
    return { kind: 'text' };
  }

  async function loadClipboardItems() {
    if (!hasChrome) return [];
    try {
      const res = await chrome.storage.local.get(CLIP_KEY);
      const list = Array.isArray(res?.[CLIP_KEY]) ? res[CLIP_KEY] : [];
      return list;
    } catch (_) {
      return [];
    }
  }

  async function saveClipboardItems(items) {
    if (!hasChrome) return;
    try {
      await chrome.storage.local.set({ [CLIP_KEY]: items });
    } catch (_) {}
  }

  function sortAndTrimClipboard(items) {
    const pinned = items.filter((x) => x.pinned).sort((a, b) => (b.pinnedAt || b.ts || 0) - (a.pinnedAt || a.ts || 0));
    const unpinned = items.filter((x) => !x.pinned).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const maxUnpinned = Math.max(0, MAX_CLIP_ITEMS - pinned.length);
    return [...pinned, ...unpinned.slice(0, maxUnpinned)];
  }

  async function pushClipboardItem(rawText, source = null) {
    const text = String(rawText ?? '');
    const trimmed = text.trim();
    if (!trimmed) return null;
    // Cap absurdly huge clipboard entries (> 40KB) to keep storage snappy
    const safeText = text.length > 40000 ? text.slice(0, 40000) : text;
    const meta = detectClipType(trimmed, source);
    const items = await loadClipboardItems();
    const existingIdx = items.findIndex((it) => it.text === safeText);
    const now = Date.now();
    let entry;

    if (existingIdx >= 0) {
      const prev = items[existingIdx];
      entry = {
        ...prev,
        ...meta,
        ts: now,
        source: source || prev.source || null,
      };
      items.splice(existingIdx, 1);
    } else {
      entry = {
        id: genId('cl'),
        text: safeText,
        ...meta,
        pinned: false,
        ts: now,
        source: source || null,
      };
    }

    items.unshift(entry);
    const next = sortAndTrimClipboard(items);
    await saveClipboardItems(next);
    return entry;
  }

  // ---------- IndexedDB Bridge for Images inside Shadow DOM ----------
  // Talks to background.js (`HD_NOTE_MEDIA_*`) so images live in the extension's
  // `hd_note_media_v1` IndexedDB, with a transparent local fallback.
  const mediaDataCache = new Map(); // mediaId -> dataUrl

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error);
      fr.readAsDataURL(blob);
    });
  }

  async function downscaleIfLargeImage(file) {
    if (!file || (file.size || 0) <= 1400000) return { dataUrl: await blobToDataUrl(file), mime: file.type || 'image/png' };
    try {
      const srcUrl = await blobToDataUrl(file);
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = srcUrl;
      });
      const maxSide = 1600;
      const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 800) * ratio));
      const h = Math.max(1, Math.round((img.naturalHeight || 600) * ratio));
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      cv.getContext('2d').drawImage(img, 0, 0, w, h);
      const outUrl = cv.toDataURL('image/webp', 0.86);
      return { dataUrl: outUrl, mime: 'image/webp' };
    } catch (_) {
      return { dataUrl: await blobToDataUrl(file), mime: file.type || 'image/png' };
    }
  }

  async function saveImageViaBridge(file, noteId = '') {
    const { dataUrl, mime } = await downscaleIfLargeImage(file);
    const vRes = await sendMsg({
      type: 'HD_VAULT_PUT_ASSET',
      dataUrl,
      mime,
      name: file.name || `note_${Date.now()}.png`,
      noteId,
    });
    if (vRes && vRes.ok && vRes.meta?.id) {
      mediaDataCache.set(vRes.meta.id, dataUrl);
      return vRes.meta;
    }
    const res = await sendMsg({
      type: 'HD_NOTE_MEDIA_PUT',
      dataUrl,
      mime,
      name: file.name || `note_${Date.now()}.png`,
      noteId,
    });
    if (res && res.ok && res.meta?.id) {
      mediaDataCache.set(res.meta.id, dataUrl);
      return res.meta;
    }
    throw new Error(vRes?.error || res?.error || 'bridge_put_failed');
  }

  async function resolveImageUrlViaBridge(mediaId) {
    if (!mediaId) return null;
    if (mediaDataCache.has(mediaId)) return mediaDataCache.get(mediaId);
    const vRes = await sendMsg({ type: 'HD_VAULT_GET_ASSET', id: mediaId });
    if (vRes && vRes.ok && vRes.dataUrl) {
      mediaDataCache.set(mediaId, vRes.dataUrl);
      return vRes.dataUrl;
    }
    const res = await sendMsg({ type: 'HD_NOTE_MEDIA_GET', id: mediaId });
    if (res && res.ok && res.dataUrl) {
      mediaDataCache.set(mediaId, res.dataUrl);
      return res.dataUrl;
    }
    return null;
  }

  async function deleteImageViaBridge(mediaId) {
    if (!mediaId) return;
    mediaDataCache.delete(mediaId);
    await sendMsg({ type: 'HD_VAULT_DELETE_ASSET', id: mediaId });
    await sendMsg({ type: 'HD_NOTE_MEDIA_DELETE', id: mediaId });
  }

  async function createThumbDataUrl(blob, maxW = 140) {
    try {
      const url = URL.createObjectURL(blob);
      const img = await new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      const ratio = Math.min(1, maxW / Math.max(1, img.naturalWidth));
      const w = Math.max(16, Math.round(img.naturalWidth * ratio));
      const h = Math.max(16, Math.round(img.naturalHeight * ratio));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      return { thumbDataUrl: c.toDataURL('image/jpeg', 0.72), width: img.naturalWidth, height: img.naturalHeight };
    } catch (_) {
      return { thumbDataUrl: '', width: 0, height: 0 };
    }
  }

  async function pushClipboardImageBlob(blob, name = 'image.png') {
    if (!blob) return null;
    const dataUrl = await blobToDataUrl(blob);
    const { thumbDataUrl, width, height } = await createThumbDataUrl(blob, 140);
    const res = await sendMsg({
      type: 'HD_CLIPBOARD_CAPTURE_IMAGE',
      dataUrl,
      thumbDataUrl,
      width,
      height,
      name,
      source: { title: (document.title || '').slice(0, 80), host: location.hostname.replace(/^www\./, ''), url: location.href },
    });
    return res?.entry || null;
  }

  // ---------- Theme Resolution (Synced with Home Desk `css/theme_tokens.css`) ----------
  function getGtaAutoPalette() {
    const h = new Date().getHours();
    if (h >= 6 && h < 17) return 'gta6-day';
    if (h >= 17 && h < 21) return 'gta6-dusk';
    return 'gta6-night';
  }

  function resolveThemeFromState(ctx) {
    const rawTheme = ctx?.theme || 'clay';
    const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(rawTheme) ? rawTheme : 'clay';
    let palette = ctx?.palette || (
      theme === 'clay' ? 'sand'
      : theme === 'gta6' ? getGtaAutoPalette()
      : theme === 'liquid' ? 'liquid-noir'
      : 'nothing-obsidian'
    );
    if (theme === 'gta6' && palette === 'auto') palette = getGtaAutoPalette();
    const accent = /^#[0-9a-f]{6}$/i.test(ctx?.accent || '') ? ctx.accent : '';
    return { theme, palette, accent };
  }

  async function fetchActiveTheme() {
    const res = await sendMsg({ type: 'HD_LAUNCHER_GET_THEME_CTX' });
    if (res && res.ok) return resolveThemeFromState(res);
    const st = await loadHomeDeskState();
    const s = st?.settings || {};
    return resolveThemeFromState({
      theme: s.theme || 'clay',
      palette: s.palette || 'sand',
      accent: s.customAccent || s.accent || '',
    });
  }

  function getTokensCssUrl() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('css/theme_tokens.css');
      }
    } catch (_) {}
    return '';
  }

  // ---------- Inline Checkbox & Markdown Helpers (100% compatible with newtab.js) ----------
  function buildInlineCheckHtml(text = '', done = false) {
    return `<div class="note-inline-chk${done ? ' is-done' : ''}" data-done="${done ? '1' : '0'}"><button type="button" class="note-ichk-box" contenteditable="false" aria-label="Отметить">${done ? SVG.tick : ''}</button><span class="note-ichk-txt" data-placeholder="Пункт…">${esc(text)}</span><button type="button" class="note-ichk-del" contenteditable="false" title="Удалить пункт">✕</button></div>`;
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
      if (node.classList.contains('hd-note-img')) {
        const id = node.dataset.mediaId || '';
        lines.push(`![image](hd-media://${id})`);
        return;
      }
      if (node.classList.contains('hd-note-img-grid')) {
        node.querySelectorAll('.hd-note-img').forEach(walk);
        return;
      }
      if (node.classList.contains('note-inline-chk')) {
        const done = node.dataset.done === '1' || node.classList.contains('is-done');
        const txt = (node.querySelector('.note-ichk-txt')?.textContent || '').trim();
        lines.push(`- [${done ? 'x' : ' '}] ${txt}`);
        return;
      }
      if (node.tagName === 'BR') { lines.push(''); return; }
      if (node.querySelector('.note-inline-chk, .hd-note-img')) {
        node.childNodes.forEach(walk);
      } else {
        const t = (node.innerText || node.textContent || '').trimEnd();
        lines.push(t);
      }
    };
    editorEl.childNodes.forEach(walk);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  function serializeEditorHtml(editorEl) {
    const clone = editorEl.cloneNode(true);
    clone.querySelectorAll('.hd-note-img').forEach((fig) => {
      fig.classList.remove('is-selected', 'is-dragging', 'is-resizing', 'is-loading', 'is-missing');
      fig.removeAttribute('style');
      const img = fig.querySelector('img');
      if (img) img.removeAttribute('src');
    });
    clone.querySelectorAll('.hd-drop-before, .hd-drop-after').forEach((el) => {
      el.classList.remove('hd-drop-before', 'hd-drop-after');
    });
    return clone.innerHTML;
  }

  function normalizeGrids(editorEl) {
    editorEl.querySelectorAll('.hd-note-img-grid').forEach((grid) => {
      const figs = Array.from(grid.querySelectorAll(':scope > .hd-note-img'));
      figs.filter((f) => f.dataset.layout !== 'grid').forEach((f) => grid.after(f));
      const rem = grid.querySelectorAll(':scope > .hd-note-img');
      if (rem.length === 0) grid.remove();
      else if (rem.length === 1) grid.replaceWith(rem[0]);
      else grid.dataset.cols = rem.length >= 3 ? '3' : '2';
    });

    let node = editorEl.firstElementChild;
    while (node) {
      const isFig = node.classList?.contains('hd-note-img') && node.dataset.layout === 'grid';
      const isBox = node.classList?.contains('hd-note-img-grid');
      if (isFig || isBox) {
        const run = [node];
        let next = node.nextElementSibling;
        while (next) {
          const nFig = next.classList?.contains('hd-note-img') && next.dataset.layout === 'grid';
          const nBox = next.classList?.contains('hd-note-img-grid');
          if (nFig || nBox) { run.push(next); next = next.nextElementSibling; }
          else break;
        }
        const figs = [];
        run.forEach((el) => {
          if (el.classList.contains('hd-note-img-grid')) figs.push(...el.querySelectorAll(':scope > .hd-note-img'));
          else figs.push(el);
        });
        if (figs.length >= 2) {
          const grid = document.createElement('div');
          grid.className = 'hd-note-img-grid';
          grid.setAttribute('contenteditable', 'false');
          grid.dataset.cols = figs.length >= 3 ? '3' : '2';
          run[0].before(grid);
          figs.forEach((f) => grid.appendChild(f));
          run.forEach((el) => { if (el.parentNode) el.remove(); });
          node = grid.nextElementSibling;
          continue;
        }
      }
      node = node.nextElementSibling;
    }
  }

  function buildFigureEl({ id, layout = 'full', width = 180, alt = '' }) {
    const alignMap = { full: 'full', side: 'left', 'float-left': 'left', left: 'left', 'float-right': 'right', right: 'right', center: 'center', grid: 'full' };
    const safeAlign = alignMap[layout] || 'full';
    const safeLayout = ['full', 'side', 'float-left', 'float-right', 'center', 'grid'].includes(layout) ? layout : 'full';
    const safeWidth = Math.max(72, Math.min(480, Math.round(Number(width) || 180)));
    const fig = document.createElement('figure');
    fig.className = 'hd-note-img is-loading';
    fig.setAttribute('contenteditable', 'false');
    fig.setAttribute('draggable', 'true');
    fig.dataset.mediaId = String(id);
    fig.dataset.hdMediaId = String(id);
    fig.dataset.align = safeAlign;
    fig.dataset.layout = safeLayout;
    if (safeAlign !== 'full') {
      fig.dataset.width = String(safeWidth);
      fig.style.setProperty('--hd-img-w', `${safeWidth}px`);
    }

    const img = document.createElement('img');
    img.alt = alt;
    img.dataset.mediaId = String(id);
    img.dataset.hdMediaId = String(id);
    fig.appendChild(img);

    const grip = document.createElement('span');
    grip.className = 'hd-img-grip';
    grip.title = 'Перетащить между абзацами';
    grip.innerHTML = SVG.grip;
    fig.appendChild(grip);

    const rzE = document.createElement('span');
    rzE.className = 'hd-img-resize-e';
    rzE.title = 'Изменить размер';
    fig.appendChild(rzE);

    const rzSe = document.createElement('span');
    rzSe.className = 'hd-img-resize-se';
    rzSe.title = 'Потянуть угол для изменения размера';
    fig.appendChild(rzSe);

    return fig;
  }

  // ---------- Shadow DOM Styles (HDOverlayThemeKit Tokens, Concentric Radii, Zero Slop) ----------
  function buildOverlayCss() {
    const kitCss = window.HDOverlayThemeKit ? window.HDOverlayThemeKit.getBaseCss() : '';
    return kitCss + `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483635;
        pointer-events: none;
        font-family: var(--hd-font-sans, var(--font, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif));
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      .hd-cn-root {
        --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
        --ease-inout: cubic-bezier(0.77, 0, 0.175, 1);
        --r-shell: var(--hd-radius-outer, 12px);
        --r-ctrl: var(--hd-radius-inner, 8px);
        --r-chip: var(--hd-radius-chip, 6px);
        --board: var(--hd-bg, #0A0A0B);
        --surface: var(--hd-surface-1, #111113);
        --surface-elev: var(--hd-surface-2, #18181C);
        --surface-hover: var(--hd-hover, rgba(255, 255, 255, 0.06));
        --well: var(--hd-bg, #0A0A0B);
        --ink: var(--hd-text-1, #F3F4F6);
        --ink-secondary: var(--hd-text-2, #B6BAC4);
        --ink-muted: var(--hd-text-muted, #7C818E);
        --border: var(--hd-hairline, rgba(255, 255, 255, 0.09));
        --border-subtle: var(--hd-hairline, rgba(255, 255, 255, 0.09));
        --border-strong: var(--hd-border-strong, rgba(255, 255, 255, 0.19));
        --accent: var(--hd-accent, #D71921);
        --accent-soft: var(--hd-accent-soft, rgba(215, 25, 33, 0.16));
        --accent-ink: var(--hd-accent-ink, #FFFFFF);
        --focus-ring: color-mix(in srgb, var(--hd-accent, #D71921) 36%, transparent);
        --clay-shadow: var(--hd-shadow, 0 24px 64px rgba(0, 0, 0, 0.56));
        --overlay-bg: var(--hd-backdrop, rgba(6, 7, 10, 0.62));
        font-family: var(--hd-font-sans, var(--font, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif));
        color: var(--ink);
        line-height: 1.45;
        -webkit-font-smoothing: antialiased;
      }

      /* ===== 1. CLIPBOARD HISTORY MODAL (Alt+V) — Zero Open/Close Animation ===== */
      .hd-clip-backdrop {
        position: fixed;
        inset: 0;
        display: none;
        align-items: flex-start;
        justify-content: center;
        padding: min(11vh, 96px) 16px 24px;
        background: var(--overlay-bg, oklch(0.14 0.01 60 / 0.42));
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        pointer-events: auto;
      }
      .hd-clip-backdrop.is-open {
        display: flex;
      }

      .hd-clip-panel {
        width: min(560px, 100%);
        max-height: min(640px, calc(100vh - 140px));
        display: flex;
        flex-direction: column;
        padding: 8px;
        border-radius: var(--r-shell);
        background: var(--board);
        border: 1px solid var(--border-strong);
        box-shadow: var(--clay-shadow, 0 22px 54px oklch(0.12 0.02 60 / 0.28));
        backdrop-filter: blur(22px) saturate(1.2);
        -webkit-backdrop-filter: blur(22px) saturate(1.2);
        overflow: hidden;
      }

      /* Single-well search bar (NO double-nested inputs) */
      .hd-clip-search-well {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 44px;
        padding: 0 12px;
        border-radius: var(--r-ctrl);
        background: var(--well);
        border: 1px solid var(--border);
        transition: border-color 140ms ease, background-color 140ms ease;
      }
      .hd-clip-search-well:focus-within {
        border-color: var(--accent);
        background: var(--well-focus, var(--surface-elev));
        box-shadow: 0 0 0 2px var(--focus-ring);
      }
      .hd-clip-search-ico {
        display: inline-flex;
        color: var(--ink-muted);
        flex-shrink: 0;
      }
      .hd-clip-search-ico svg { width: 17px; height: 17px; }
      .hd-clip-search-input {
        flex: 1;
        min-width: 0;
        height: 100%;
        border: none;
        outline: none;
        background: transparent;
        color: var(--ink);
        font: 400 14px/1 var(--font, Inter, system-ui, sans-serif);
      }
      .hd-clip-search-input::placeholder { color: var(--ink-muted); }

      .hd-kbd {
        display: inline-flex;
        align-items: center;
        height: 22px;
        padding: 0 6px;
        border-radius: 6px;
        border: 1px solid var(--border);
        background: var(--surface-elev);
        color: var(--ink-muted);
        font: 500 11px/1 var(--mono, monospace);
        font-variant-numeric: tabular-nums;
        flex-shrink: 0;
      }

      /* Filter bar */
      .hd-clip-filters {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 8px 2px 6px;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .hd-clip-filters::-webkit-scrollbar { display: none; }

      .hd-chip-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 26px;
        padding: 0 10px;
        border-radius: var(--r-chip);
        border: 1px solid transparent;
        background: transparent;
        color: var(--ink-secondary);
        font: 500 12px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        white-space: nowrap;
        transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease, border-color 130ms ease;
      }
      .hd-chip-btn:active { transform: scale(0.97); }
      .hd-chip-btn:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 1px; }
      .hd-chip-btn.is-active {
        background: var(--surface-elev);
        border-color: var(--border);
        color: var(--ink);
      }
      @media (hover: hover) and (pointer: fine) {
        .hd-chip-btn:not(.is-active):hover {
          background: var(--surface-hover);
          color: var(--ink);
        }
      }

      /* Clipboard list */
      .hd-clip-list {
        flex: 1;
        min-height: 160px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 2px;
      }
      .hd-clip-list::-webkit-scrollbar { width: 6px; }
      .hd-clip-list::-webkit-scrollbar-thumb {
        background: var(--border-strong);
        border-radius: 999px;
      }

      .hd-clip-item {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 10px 12px;
        border-radius: var(--r-ctrl);
        border: 1px solid transparent;
        background: var(--surface);
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease;
      }
      .hd-clip-item.is-active {
        background: var(--surface-elev);
        border-color: var(--accent);
        box-shadow: inset 2px 0 0 var(--accent);
      }
      @media (hover: hover) and (pointer: fine) {
        .hd-clip-item:not(.is-active):hover {
          background: var(--surface-hover);
          border-color: var(--border);
        }
      }

      .hd-clip-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .hd-clip-preview-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .hd-color-swatch {
        width: 18px;
        height: 18px;
        border-radius: 999px;
        border: 1.5px solid var(--border-strong);
        flex-shrink: 0;
        box-shadow: inset 0 0 0 1px oklch(1 0 0 / 0.25);
      }

      .hd-clip-text {
        font-size: 13.5px;
        color: var(--ink);
        word-break: break-word;
        display: -webkit-box;
        -webkit-line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
        white-space: pre-wrap;
      }
      .hd-clip-text.is-code {
        font-family: var(--mono, monospace);
        font-size: 12px;
        line-height: 1.45;
        padding: 6px 8px;
        border-radius: var(--r-chip);
        background: var(--well);
        border: 1px solid var(--border-subtle);
      }
      .hd-clip-text.is-color {
        font-family: var(--mono, monospace);
        font-weight: 600;
        font-size: 13px;
      }
      .hd-clip-text.is-link {
        color: var(--accent);
        text-decoration: none;
      }

      .hd-clip-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 11.5px;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .hd-clip-badge {
        display: inline-flex;
        align-items: center;
        height: 18px;
        padding: 0 6px;
        border-radius: 5px;
        background: var(--well);
        color: var(--ink-secondary);
        font-size: 10.5px;
        font-weight: 500;
      }
      .hd-clip-badge.is-pin {
        background: var(--accent-soft);
        color: var(--accent);
      }

      .hd-clip-actions {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
        opacity: 0.72;
        transition: opacity 120ms ease;
      }
      .hd-clip-item.is-active .hd-clip-actions,
      .hd-clip-item:hover .hd-clip-actions {
        opacity: 1;
      }

      .hd-icon-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: none;
        border-radius: var(--r-chip);
        background: transparent;
        color: var(--ink-secondary);
        cursor: pointer;
        transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
      }
      .hd-icon-btn svg { width: 14px; height: 14px; }
      .hd-icon-btn:active { transform: scale(0.95); }
      .hd-icon-btn:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 1px; }
      .hd-icon-btn.is-pinned { color: var(--accent); }
      @media (hover: hover) and (pointer: fine) {
        .hd-icon-btn:hover {
          background: var(--well);
          color: var(--ink);
        }
        .hd-icon-btn.is-danger:hover {
          color: oklch(0.58 0.2 25);
          background: oklch(0.58 0.2 25 / 0.12);
        }
      }

      .hd-clip-empty {
        padding: 36px 20px;
        text-align: center;
        color: var(--ink-muted);
        font-size: 13px;
      }

      .hd-clip-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 6px 2px;
        border-top: 1px solid var(--border-subtle);
        margin-top: 6px;
        font-size: 11.5px;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .hd-clip-foot-hints {
        display: inline-flex;
        align-items: center;
        gap: 10px;
      }
      .hd-text-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 24px;
        padding: 0 8px;
        border: none;
        border-radius: 6px;
        background: transparent;
        color: var(--ink-secondary);
        font: 500 11.5px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
      }
      .hd-text-btn:active { transform: scale(0.97); }
      @media (hover: hover) and (pointer: fine) {
        .hd-text-btn:hover { background: var(--well); color: var(--ink); }
      }

      /* ===== 2. FLOATING NOTE WINDOW (Alt+N) — Draggable, Resizable & Fullscreen ===== */
      .hd-fn-backdrop {
        position: fixed;
        inset: 0;
        display: none;
        background: var(--overlay-bg, oklch(0.14 0.01 60 / 0.44));
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        pointer-events: auto;
        opacity: 0;
        transition: opacity 180ms var(--ease-out);
      }
      .hd-fn-backdrop.is-open {
        display: block;
        opacity: 1;
      }

      .hd-fn-win {
        position: fixed;
        display: none;
        flex-direction: column;
        padding: 8px;
        border-radius: var(--r-shell);
        background: var(--board);
        border: 1px solid var(--border-strong);
        box-shadow: var(--clay-shadow, 0 18px 46px oklch(0.12 0.02 60 / 0.26));
        backdrop-filter: blur(22px) saturate(1.2);
        -webkit-backdrop-filter: blur(22px) saturate(1.2);
        pointer-events: auto;
        min-width: 300px;
        min-height: 240px;
        max-width: calc(100vw - 24px);
        max-height: calc(100vh - 24px);
        container-type: inline-size;
        container-name: hd-note;
      }
      .hd-ov-root.hd-cn-root[data-theme="liquid"] .hd-fn-win {
        background: var(--hd-bg, rgba(16, 18, 25, 0.90));
        backdrop-filter: blur(32px) saturate(1.35);
        -webkit-backdrop-filter: blur(32px) saturate(1.35);
      }
      .hd-ov-root.hd-cn-root[data-theme="liquid"] .hd-clip-panel {
        background: var(--hd-bg, rgba(16, 18, 25, 0.90));
        backdrop-filter: blur(32px) saturate(1.35);
        -webkit-backdrop-filter: blur(32px) saturate(1.35);
      }
      .hd-clip-thumb {
        width: 54px;
        height: 38px;
        border-radius: 6px;
        object-fit: cover;
        border: 1px solid var(--border);
        flex-shrink: 0;
        background: var(--well);
      }
      .hd-icon-btn.is-pinned,
      .hd-fn-pill-btn.is-pinned {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--ink);
      }
      .hd-nv-table-wrap { overflow-x: auto; margin: 6px 0; border: 1px solid var(--border); border-radius: 8px; }
      .hd-nv-table-wrap table { width: 100%; border-collapse: collapse; font-size: 12px; }
      .hd-nv-table-wrap th, .hd-nv-table-wrap td { border: 1px solid var(--border); padding: 4px 6px; min-width: 56px; }
      .hd-fn-win.is-open {
        display: flex;
      }
      .hd-fn-win.is-fullscreen {
        left: 14px !important;
        top: 14px !important;
        right: 14px !important;
        bottom: 14px !important;
        width: auto !important;
        height: auto !important;
        max-width: none;
        max-height: none;
        padding: 12px;
        z-index: 2;
        box-shadow: var(--clay-shadow, 0 28px 72px oklch(0.10 0.02 60 / 0.42));
      }
      .hd-fn-win.is-fullscreen .hd-fn-head {
        cursor: default;
        padding: 2px 4px 10px 8px;
      }
      .hd-fn-win.is-fullscreen .hd-fn-select {
        max-width: min(360px, 42vw);
        font-size: 14px;
      }
      .hd-fn-win.is-fullscreen .rh {
        display: none;
      }

      /* Fullscreen workspace formatting toolbar */
      .hd-fn-toolbar {
        display: none;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 5px 8px;
        margin-bottom: 8px;
        border-radius: var(--r-ctrl);
        background: var(--well);
        border: 1px solid var(--border-subtle);
      }
      .hd-fn-win.is-fullscreen .hd-fn-toolbar {
        display: flex;
      }
      .hd-fn-tb-group {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-wrap: wrap;
        min-width: 0;
      }
      .hd-fn-tb-sep {
        width: 1px;
        height: 15px;
        margin: 0 4px;
        background: var(--border);
        flex-shrink: 0;
      }
      .hd-fn-tb-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 26px;
        min-width: 26px;
        padding: 0 7px;
        border: 1px solid transparent;
        border-radius: var(--r-chip);
        background: transparent;
        color: var(--ink-secondary);
        font: 500 11.5px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        transition: transform 120ms var(--ease-out), background-color 120ms ease, color 120ms ease, border-color 120ms ease;
      }
      .hd-fn-tb-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
      .hd-fn-tb-btn:active { transform: scale(0.96); }
      .hd-fn-tb-btn:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 1px; }
      .hd-fn-tb-btn.is-active {
        background: var(--surface-elev);
        border-color: var(--border);
        color: var(--ink);
      }
      @media (hover: hover) and (pointer: fine) {
        .hd-fn-tb-btn:not(.is-active):hover {
          background: var(--surface-hover);
          color: var(--ink);
        }
      }

      /* Inline header slots (zero overlapping absolute buttons) */
      .hd-fn-head {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 4px 4px 8px 6px;
        cursor: grab;
        user-select: none;
        -webkit-user-select: none;
      }
      .hd-fn-head:active { cursor: grabbing; }
      .hd-fn-title-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        flex: 1;
        min-width: 0;
      }
      .hd-fn-title-ico {
        display: inline-flex;
        color: var(--accent);
        flex-shrink: 0;
      }
      .hd-fn-title-ico svg { width: 15px; height: 15px; }
      .hd-fn-select {
        min-width: 0;
        max-width: 170px;
        height: 26px;
        padding: 0 6px;
        border: 1px solid transparent;
        border-radius: var(--r-chip);
        background: transparent;
        color: var(--ink);
        font: 600 13px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        text-overflow: ellipsis;
      }
      .hd-fn-select:hover, .hd-fn-select:focus-visible {
        background: var(--surface-hover);
        border-color: var(--border);
        outline: none;
      }
      .hd-fn-head-actions {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        flex-shrink: 0;
      }

      .hd-fn-pill-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 26px;
        padding: 0 8px;
        border-radius: var(--r-chip);
        border: 1px solid var(--border);
        background: var(--surface-elev);
        color: var(--ink-secondary);
        font: 500 11.5px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        transition: transform 130ms var(--ease-out), background-color 130ms ease, color 130ms ease;
      }
      .hd-fn-pill-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
      .hd-fn-pill-btn:active { transform: scale(0.97); }
      .hd-fn-pill-btn:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 1px; }
      @media (hover: hover) and (pointer: fine) {
        .hd-fn-pill-btn:hover {
          background: var(--surface-hover);
          color: var(--ink);
        }
      }

      /* Floating Note editor well */
      .hd-fn-editor {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 12px 14px;
        border-radius: var(--r-ctrl);
        background: var(--surface);
        border: 1px solid var(--border-subtle);
        color: var(--ink);
        font: 400 13.5px/1.58 var(--font, Inter, system-ui, sans-serif);
        outline: none;
        word-break: break-word;
      }
      .hd-ov-root.hd-cn-root[data-theme="liquid"] .hd-fn-editor {
        background: var(--hd-surface-1, rgba(25, 29, 39, 0.86));
        color: var(--hd-text-1, #FFFFFF);
        border-color: var(--hd-hairline, rgba(255, 255, 255, 0.14));
      }
      .hd-fn-editor:focus {
        border-color: var(--border-strong);
      }
      .hd-fn-win.is-fullscreen .hd-fn-editor {
        padding: 26px max(28px, calc((100% - 760px) / 2));
        font-size: 15px;
        line-height: 1.68;
      }
      .hd-fn-win.is-fullscreen.is-wide .hd-fn-editor {
        padding: 24px 30px;
      }
      .hd-fn-editor code {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 0.9em;
        padding: 1px 5px;
        border-radius: 5px;
        background: var(--well);
        border: 1px solid var(--border-subtle);
      }
      .hd-fn-editor:empty::before {
        content: attr(data-placeholder);
        color: var(--ink-muted);
        pointer-events: none;
      }
      .hd-fn-editor::after { content: ""; display: table; clear: both; }
      .hd-fn-editor::-webkit-scrollbar { width: 6px; }
      .hd-fn-editor::-webkit-scrollbar-thumb {
        background: var(--border-strong);
        border-radius: 999px;
      }
      .hd-fn-editor.hd-note-drop-active {
        outline: 2px dashed var(--accent);
        outline-offset: -4px;
        background: var(--accent-soft);
      }

      /* Captured quote snippet styling inside Floating Note */
      .hd-fn-editor blockquote {
        margin: 8px 0;
        padding: 6px 10px;
        border-left: 2.5px solid var(--accent);
        border-radius: 0 6px 6px 0;
        background: var(--well);
        color: var(--ink-secondary);
        font-size: 13px;
      }

      /* Inline checklists (matches Home Desk newtab.js .note-inline-chk) */
      .note-inline-chk {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin: 5px 0;
      }
      .note-ichk-box {
        width: 17px;
        height: 17px;
        margin-top: 2px;
        padding: 0;
        border-radius: 5px;
        border: 1.5px solid var(--border-strong);
        background: var(--surface-elev);
        color: var(--accent-ink);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 120ms var(--ease-out), background-color 120ms ease, border-color 120ms ease;
      }
      .note-ichk-box svg { width: 11px; height: 11px; }
      .note-ichk-box:active { transform: scale(0.92); }
      .note-inline-chk.is-done .note-ichk-box {
        background: var(--accent);
        border-color: var(--accent);
      }
      .note-ichk-txt {
        flex: 1;
        min-width: 0;
        outline: none;
      }
      .note-ichk-txt:empty::before {
        content: attr(data-placeholder);
        color: var(--ink-muted);
      }
      .note-inline-chk.is-done .note-ichk-txt {
        text-decoration: line-through;
        color: var(--ink-muted);
      }
      .note-ichk-del {
        border: none;
        background: transparent;
        color: var(--ink-muted);
        font-size: 11px;
        cursor: pointer;
        opacity: 0;
        padding: 2px 4px;
        border-radius: 4px;
        transition: opacity 120ms ease;
      }
      .note-inline-chk:hover .note-ichk-del { opacity: 0.75; }
      .note-ichk-del:hover { opacity: 1 !important; color: var(--ink); }

      /* Rich Note Images inside Floating Note */
      .hd-note-img,
      .hd-fn-editor figure[data-media-id],
      .hd-fn-editor figure[data-hd-media-id] {
        position: relative;
        display: block;
        margin: 8px 0;
        padding: 4px;
        border-radius: var(--r-ctrl);
        background: var(--well);
        border: 1px solid var(--border-subtle);
        user-select: none;
        max-width: 100%;
        cursor: pointer;
        transition: border-color 140ms ease, box-shadow 140ms ease, opacity 140ms ease;
      }
      .hd-note-img img,
      .hd-fn-editor figure[data-media-id] img,
      .hd-fn-editor figure[data-hd-media-id] img {
        display: block;
        width: 100%;
        height: auto;
        border-radius: calc(var(--r-ctrl) - 4px);
        object-fit: contain;
        pointer-events: none;
        min-height: 36px;
      }
      .hd-note-img.is-selected,
      .hd-fn-editor figure[data-hd-media-id].is-selected {
        border-color: var(--accent);
        box-shadow: 0 0 0 2px var(--focus-ring);
      }
      .hd-note-img.is-dragging { opacity: 0.42; }
      .hd-note-img[data-layout="full"],
      .hd-fn-editor figure[data-align="full"] {
        display: block;
        float: none;
        clear: both;
        width: var(--hd-img-w, 100%);
        max-width: 100%;
        margin: 8px 0;
      }
      .hd-note-img[data-layout="inline"] {
        display: inline-block;
        vertical-align: middle;
        width: var(--hd-img-w, 150px);
        max-width: 100%;
        margin: 2px 6px;
      }
      .hd-note-img[data-layout="center"],
      .hd-fn-editor figure[data-align="center"] {
        display: block;
        float: none;
        clear: both;
        width: var(--hd-img-w, 72%);
        max-width: 100%;
        margin: 8px auto;
      }
      .hd-note-img[data-layout="float-right"],
      .hd-fn-editor figure[data-align="right"] {
        float: right;
        clear: none;
        width: var(--hd-img-w, 46%);
        max-width: 78%;
        margin: 4px 0 8px 12px;
      }
      .hd-note-img[data-layout="float-left"],
      .hd-note-img[data-layout="side"],
      .hd-fn-editor figure[data-align="left"] {
        float: left;
        clear: none;
        width: var(--hd-img-w, 46%);
        max-width: 78%;
        margin: 4px 12px 8px 0;
      }
      .hd-img-resize-e {
        display: flex;
        position: absolute;
        top: 8px;
        right: -5px;
        bottom: 18px;
        width: 10px;
        cursor: ew-resize;
        align-items: center;
        justify-content: center;
        z-index: 4;
      }
      .hd-img-resize-e::after {
        content: "";
        width: 3px;
        height: 22px;
        border-radius: 999px;
        background: var(--border-strong);
        opacity: 0;
        transition: opacity 130ms ease, background-color 130ms ease;
      }
      .hd-note-img:hover .hd-img-resize-e::after,
      .hd-note-img.is-selected .hd-img-resize-e::after { opacity: 1; }
      .hd-img-resize-e:hover::after { background: var(--accent); }
      .hd-img-resize-se {
        position: absolute;
        right: -4px;
        bottom: -4px;
        width: 14px;
        height: 14px;
        cursor: nwse-resize;
        z-index: 5;
        display: grid;
        place-items: center;
      }
      .hd-img-resize-se::after {
        content: "";
        width: 8px;
        height: 8px;
        border-radius: 2px;
        background: var(--surface-elev);
        border: 1.5px solid var(--accent);
        opacity: 0;
        transition: opacity 130ms ease, transform 130ms ease;
      }
      .hd-note-img:hover .hd-img-resize-se::after,
      .hd-note-img.is-selected .hd-img-resize-se::after { opacity: 1; }
      .hd-img-resize-se:hover::after { transform: scale(1.18); }

      .hd-img-grip {
        position: absolute;
        top: 8px;
        left: 8px;
        width: 20px;
        height: 20px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--surface-elev);
        border: 1px solid var(--border);
        color: var(--ink-secondary);
        cursor: grab;
        opacity: 0;
        transition: opacity 130ms ease;
      }
      .hd-img-grip svg { width: 11px; height: 11px; }
      .hd-note-img:hover .hd-img-grip, .hd-note-img.is-selected .hd-img-grip { opacity: 1; }

      .hd-note-img-grid {
        display: grid;
        gap: 6px;
        margin: 8px 0;
        clear: both;
      }
      .hd-note-img-grid[data-cols="2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .hd-note-img-grid[data-cols="3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .hd-note-img-grid .hd-note-img { margin: 0; width: 100%; float: none; }
      .hd-note-img-grid .hd-note-img img,
      .hd-note-img[data-layout="grid"] img { aspect-ratio: 4 / 3; object-fit: cover; }
      .hd-note-img[data-layout="grid"]:not(.hd-note-img-grid .hd-note-img) {
        display: inline-block;
        width: calc(50% - 3px);
        vertical-align: top;
        margin: 4px 3px 4px 0;
      }

      .hd-drop-before { box-shadow: 0 -2px 0 0 var(--accent); }
      .hd-drop-after { box-shadow: 0 2px 0 0 var(--accent); }

      /* Image Mini-Toolbar inside Shadow DOM */
      .hd-img-toolbar {
        position: fixed;
        z-index: 2147483642;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 4px;
        border-radius: var(--r-ctrl);
        background: var(--surface-elev);
        border: 1px solid var(--border-strong);
        box-shadow: var(--clay-shadow, 0 10px 26px oklch(0.12 0.02 60 / 0.24));
        pointer-events: none;
        opacity: 0;
        transform-origin: bottom center;
        transform: translate(-50%, -100%) scale(0.95);
        transition: opacity 150ms var(--ease-out), transform 160ms var(--ease-out);
      }
      .hd-img-toolbar.is-open {
        opacity: 1;
        transform: translate(-50%, -100%) scale(1);
        pointer-events: auto;
      }
      .hd-img-tb-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 26px;
        padding: 0 7px;
        border: none;
        border-radius: var(--r-chip);
        background: transparent;
        color: var(--ink-secondary);
        font: 500 11.5px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        transition: transform 130ms var(--ease-out), background-color 120ms ease, color 120ms ease;
      }
      .hd-img-tb-btn svg { width: 13px; height: 13px; }
      .hd-img-tb-btn:active { transform: scale(0.96); }
      .hd-img-tb-btn.is-active { background: var(--accent); color: var(--accent-ink); }
      .hd-img-tb-btn:not(.is-active):hover { background: var(--surface-hover); color: var(--ink); }
      .hd-img-tb-btn.is-danger:hover { color: oklch(0.58 0.2 25); background: oklch(0.58 0.2 25 / 0.12); }
      .hd-img-tb-sep { width: 1px; height: 14px; margin: 0 2px; background: var(--border); }

      /* Floating Note footer */
      .hd-fn-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 6px 6px 2px;
        font-size: 11.5px;
        color: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .hd-fn-status {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .hd-sync-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: oklch(0.65 0.16 150);
      }
      .hd-sync-dot.is-saving { background: var(--accent); }

      /* Hover-only 8-way resize handles (4 edges + 4 corners) */
      .rh { position: absolute; z-index: 12; touch-action: none; user-select: none; }
      .rh-e { top: 16px; bottom: 16px; right: -5px; width: 10px; cursor: ew-resize; }
      .rh-w { top: 16px; bottom: 16px; left: -5px; width: 10px; cursor: ew-resize; }
      .rh-s { left: 16px; right: 16px; bottom: -5px; height: 10px; cursor: ns-resize; }
      .rh-n { left: 16px; right: 16px; top: -5px; height: 10px; cursor: ns-resize; }
      .rh-e::after, .rh-w::after {
        content: ""; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
        width: 3px; height: 30px; border-radius: 999px; background: transparent;
        transition: background-color 140ms ease;
      }
      .rh-s::after, .rh-n::after {
        content: ""; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
        height: 3px; width: 30px; border-radius: 999px; background: transparent;
        transition: background-color 140ms ease;
      }
      @media (hover: hover) and (pointer: fine) {
        .rh-e:hover::after, .rh-w:hover::after, .rh-s:hover::after, .rh-n:hover::after {
          background: var(--accent);
        }
      }
      .rh-nw { top: -5px; left: -5px; width: 18px; height: 18px; z-index: 14; cursor: nwse-resize; border-radius: 12px 0 0 0; }
      .rh-ne { top: -5px; right: -5px; width: 18px; height: 18px; z-index: 14; cursor: nesw-resize; border-radius: 0 12px 0 0; }
      .rh-sw { bottom: -5px; left: -5px; width: 18px; height: 18px; z-index: 14; cursor: nesw-resize; border-radius: 0 0 0 12px; }
      .rh-se {
        right: -5px; bottom: -5px; width: 18px; height: 18px; z-index: 14; cursor: nwse-resize;
        border-radius: 0 0 12px 0;
      }
      .rh-se::after {
        content: ""; position: absolute; right: 7px; bottom: 7px; width: 10px; height: 10px;
        border-right: 2px solid transparent; border-bottom: 2px solid transparent;
        border-radius: 0 0 6px 0; transition: border-color 140ms ease;
      }
      @media (hover: hover) and (pointer: fine) {
        .hd-fn-win:hover .rh-se::after { border-color: var(--border-strong); }
        .rh-se:hover::after { border-color: var(--accent) !important; }
      }

      /* Shadow DOM Lightbox */
      .hd-lb {
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        display: flex;
        align-items: center;
        justify-content: center;
        background: oklch(0.10 0.01 260 / 0.86);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        pointer-events: auto;
        opacity: 0;
        transition: opacity 180ms var(--ease-out);
      }
      .hd-lb.is-open { opacity: 1; }
      .hd-lb img {
        max-width: calc(100vw - 96px);
        max-height: calc(100vh - 96px);
        border-radius: 10px;
        transform: scale(0.96);
        transition: transform 180ms var(--ease-out);
      }
      .hd-lb.is-open img { transform: scale(1); }
      .hd-lb-close {
        position: absolute;
        top: 16px;
        right: 16px;
        width: 36px;
        height: 36px;
        border-radius: 10px;
        border: 1px solid oklch(1 0 0 / 0.16);
        background: oklch(0.18 0.01 260 / 0.8);
        color: #fff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .hd-lb-close svg { width: 16px; height: 16px; }

      /* Subtle Toast */
      .hd-cn-toast {
        position: fixed;
        bottom: 20px;
        left: 50%;
        transform: translate(-50%, 8px);
        padding: 7px 14px;
        border-radius: var(--r-ctrl);
        background: var(--surface-elev);
        border: 1px solid var(--border-strong);
        box-shadow: var(--clay-shadow, 0 8px 24px oklch(0.12 0.02 60 / 0.22));
        color: var(--ink);
        font: 500 12.5px/1.2 var(--font, Inter, system-ui, sans-serif);
        opacity: 0;
        pointer-events: none;
        transition: opacity 160ms var(--ease-out), transform 160ms var(--ease-out);
        z-index: 2147483647;
      }
      .hd-cn-toast.is-show {
        opacity: 1;
        transform: translate(-50%, 0);
      }

      .hd-fn-file {
        position: fixed;
        left: -9999px;
        top: -9999px;
        width: 1px;
        height: 1px;
        opacity: 0;
        pointer-events: none;
      }

      .hd-fn-foot-photo {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        height: 22px;
        padding: 0 7px;
        border-radius: var(--r-chip);
        border: 1px solid var(--border);
        background: var(--surface-elev);
        color: var(--ink-secondary);
        font: 500 11px/1 var(--font, Inter, system-ui, sans-serif);
        cursor: pointer;
        flex-shrink: 0;
        transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
      }
      .hd-fn-foot-photo svg { width: 12px; height: 12px; flex-shrink: 0; }
      @media (hover: hover) and (pointer: fine) {
        .hd-fn-foot-photo:hover {
          background: var(--surface-hover);
          color: var(--ink);
          border-color: var(--border-strong);
        }
      }

      @container hd-note (max-width: 390px) {
        .hd-fn-head { gap: 4px; }
        .hd-fn-pill-btn { padding: 0 6px; }
        .hd-fn-pill-btn span { display: none; }
        .hd-fn-select { max-width: 96px; }
      }

      @media (prefers-reduced-motion: reduce) {
        .hd-img-toolbar, .hd-lb, .hd-lb img, .hd-cn-toast, .hd-fn-backdrop, .hd-fn-tb-btn {
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }

  // ---------- Controller State ----------
  let hostEl = null;
  let shadow = null;
  let rootEl = null;

  // Clipboard UI state
  let clipOpen = false;
  let clipBackdrop = null;
  let clipSearchInput = null;
  let clipListEl = null;
  let clipCountEl = null;
  let clipFilter = 'all';
  let clipQuery = '';
  let clipItems = [];
  let clipActiveIdx = 0;
  let lastFocusedEl = null;
  let lastSelectionRange = null;

  // Floating Note UI state
  let noteOpen = false;
  let noteFullscreen = false;
  let noteWide = false;
  let noteBackdrop = null;
  let noteWin = null;
  let noteSelectEl = null;
  let noteEditorEl = null;
  let noteFullscreenBtn = null;
  let noteWideBtn = null;
  let noteSyncDot = null;
  let noteSyncLbl = null;
  let noteCountsEl = null;
  let noteFileInput = null;
  let notePrefs = { ...DEFAULT_NOTE_PREFS };
  let noteWidgets = []; // [{ pageId, pageName, itemId, label, html, text }]
  let activeNoteRef = null;
  let noteSaveTimer = 0;
  let noteIsSaving = false;
  let noteUploadingCount = 0;
  let selectedImgFig = null;
  let imgToolbarEl = null;
  let draggedImgFig = null;
  let imgDropTarget = null;
  let imgDropPos = 'after';

  let toastEl = null;
  let toastTimer = 0;
  let lastToggleStamp = { clip: 0, note: 0 };
  let clipOpenSeq = 0;
  let noteOpenSeq = 0;

  function hasValidExtensionContext() {
    try {
      return typeof chrome === 'undefined' || !chrome.runtime || Boolean(chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  function showToast(msg) {
    ensureMounted();
    if (!toastEl) return;
    toastEl.textContent = String(msg || '');
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-show'), 1800);
  }

  // ---------- Mount Shadow DOM ----------
  function ensureMounted() {
    if (hostEl && hostEl.isConnected && shadow) return;

    hostEl = document.createElement('div');
    hostEl.id = 'hd-v7-clip-note-host';
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>${buildOverlayCss()}</style>
      <div class="hd-ov-root hd-cn-root" data-theme="nothing" data-palette="nothing-obsidian">
        <!-- Clipboard History (Alt+V) -->
        <div class="hd-clip-backdrop" role="dialog" aria-modal="true" aria-label="История буфера обмена Home Desk">
          <div class="hd-clip-panel">
            <div class="hd-clip-search-well">
              <span class="hd-clip-search-ico">${SVG.search}</span>
              <input type="text" class="hd-clip-search-input" placeholder="Поиск по буферу обмена…" autocomplete="off" spellcheck="false">
              <span class="hd-kbd">Alt+V</span>
            </div>
            <div class="hd-clip-filters" role="tablist">
              <button type="button" class="hd-chip-btn is-active" data-filter="all">Все</button>
              <button type="button" class="hd-chip-btn" data-filter="pinned">Закреплённые</button>
              <button type="button" class="hd-chip-btn" data-filter="image">Фото</button>
              <button type="button" class="hd-chip-btn" data-filter="link">Ссылки</button>
              <button type="button" class="hd-chip-btn" data-filter="code">Код</button>
              <button type="button" class="hd-chip-btn" data-filter="color">Цвета</button>
              <button type="button" class="hd-chip-btn" data-clip-act="paste-img" title="Добавить картинку из системного буфера">+ Из буфера</button>
            </div>
            <div class="hd-clip-list" role="listbox"></div>
            <div class="hd-clip-foot">
              <span class="hd-clip-count">0 / 30</span>
              <div class="hd-clip-foot-hints">
                <span><span class="hd-kbd">Enter</span> вставить</span>
                <span><span class="hd-kbd">Esc</span> закрыть</span>
                <button type="button" class="hd-text-btn" data-clip-act="clear">Очистить</button>
              </div>
            </div>
          </div>
        </div>

        <!-- Floating Note (Alt+N) -->
        <div class="hd-fn-backdrop" aria-hidden="true"></div>
        <section class="hd-fn-win" role="dialog" aria-label="Плавающая заметка Home Desk">
          <header class="hd-fn-head">
            <div class="hd-fn-title-wrap">
              <span class="hd-fn-title-ico">${SVG.note}</span>
              <select class="hd-fn-select" title="Выбрать виджет заметок Home Desk"></select>
            </div>
            <div class="hd-fn-head-actions">
              <button type="button" class="hd-icon-btn" data-fn="pin-host" title="Привязать заметку к текущему сайту">${SVG.pin}</button>
              <button type="button" class="hd-fn-pill-btn" data-fn="capture" title="Захватить выделенный текст со страницы">${SVG.capture}<span>Захват</span></button>
              <button type="button" class="hd-icon-btn" data-fn="check" title="Вставить чекбокс">${SVG.check}</button>
              <button type="button" class="hd-icon-btn" data-fn="photo" title="Вставить картинку (+ Фото)">${SVG.photo}</button>
              <button type="button" class="hd-icon-btn" data-fn="expand-studio" title="Открыть в Notes Studio">${SVG.note}</button>
              <button type="button" class="hd-icon-btn" data-fn="fullscreen" title="На весь экран (двойной клик по шапке)" aria-label="На весь экран" aria-pressed="false">${SVG.expand}</button>
              <button type="button" class="hd-icon-btn" data-fn="close" title="Закрыть (Esc)">${SVG.close}</button>
            </div>
          </header>
          <div class="hd-fn-toolbar" role="toolbar" aria-label="Форматирование заметки">
            <div class="hd-fn-tb-group">
              <button type="button" class="hd-fn-tb-btn" data-fmt="bold" title="Жирный (Ctrl+B)">${SVG.bold}</button>
              <button type="button" class="hd-fn-tb-btn" data-fmt="italic" title="Курсив (Ctrl+I)">${SVG.italic}</button>
              <button type="button" class="hd-fn-tb-btn" data-fmt="strikeThrough" title="Зачёркнутый">${SVG.strike}</button>
              <button type="button" class="hd-fn-tb-btn" data-fmt="code" title="Код">${SVG.code}</button>
              <span class="hd-fn-tb-sep"></span>
              <button type="button" class="hd-fn-tb-btn" data-fmt="quote" title="Цитата">${SVG.quote}</button>
              <button type="button" class="hd-fn-tb-btn" data-fmt="insertUnorderedList" title="Список">${SVG.list}</button>
              <button type="button" class="hd-fn-tb-btn" data-fn="check" title="Чекбокс">${SVG.check}<span>Чекбокс</span></button>
              <button type="button" class="hd-fn-tb-btn" data-fn="photo" title="Добавить фото">${SVG.photo}<span>Фото</span></button>
            </div>
            <div class="hd-fn-tb-group">
              <button type="button" class="hd-fn-tb-btn" data-fn="wide" title="Переключить ширину текста (колонка / во всю ширину)" aria-pressed="false">${SVG.wide}<span>Шире</span></button>
            </div>
          </div>
          <div class="hd-fn-editor" contenteditable="true" spellcheck="true" data-placeholder="Запиши мысль, вставь картинку (Ctrl+V) или нажми «Захват»…"></div>
          <input type="file" class="hd-fn-file" accept="image/*" multiple>
          <footer class="hd-fn-foot">
            <span class="hd-fn-status"><span class="hd-sync-dot"></span><span class="hd-sync-lbl">Синхронизировано</span></span>
            <button type="button" class="hd-fn-foot-photo" data-fn="photo" title="Добавить фото в заметку">${SVG.photo}<span>+ Фото</span></button>
            <span class="hd-fn-counts">Слов: 0</span>
          </footer>
          <div class="rh rh-n" data-rh="n"></div>
          <div class="rh rh-s" data-rh="s"></div>
          <div class="rh rh-e" data-rh="e"></div>
          <div class="rh rh-w" data-rh="w"></div>
          <div class="rh rh-nw" data-rh="nw"></div>
          <div class="rh rh-ne" data-rh="ne"></div>
          <div class="rh rh-sw" data-rh="sw"></div>
          <div class="rh rh-se" data-rh="se"></div>
        </section>

        <!-- Image Mini-Toolbar -->
        <div class="hd-img-toolbar" role="toolbar" aria-label="Расположение картинки">
          <button type="button" class="hd-img-tb-btn" data-align="full" title="По ширине">${SVG.full}<span>Ширина</span></button>
          <button type="button" class="hd-img-tb-btn" data-align="left" title="Слева с обтеканием">${SVG.side}<span>Слева</span></button>
          <button type="button" class="hd-img-tb-btn" data-align="center" title="По центру">${SVG.grid}<span>Центр</span></button>
          <button type="button" class="hd-img-tb-btn" data-align="right" title="Справа с обтеканием">${SVG.side}<span>Справа</span></button>
          <span class="hd-img-tb-sep"></span>
          <button type="button" class="hd-img-tb-btn" data-act="lightbox" title="На весь экран">${SVG.expand}</button>
          <button type="button" class="hd-img-tb-btn is-danger" data-act="delete" title="Удалить">${SVG.trash}</button>
        </div>

        <div class="hd-cn-toast" role="status" aria-live="polite"></div>
      </div>
    `;

    rootEl = shadow.querySelector('.hd-cn-root');
    clipBackdrop = shadow.querySelector('.hd-clip-backdrop');
    clipSearchInput = shadow.querySelector('.hd-clip-search-input');
    clipListEl = shadow.querySelector('.hd-clip-list');
    clipCountEl = shadow.querySelector('.hd-clip-count');

    noteBackdrop = shadow.querySelector('.hd-fn-backdrop');
    noteWin = shadow.querySelector('.hd-fn-win');
    noteSelectEl = shadow.querySelector('.hd-fn-select');
    noteEditorEl = shadow.querySelector('.hd-fn-editor');
    noteFullscreenBtn = shadow.querySelector('[data-fn="fullscreen"]');
    noteWideBtn = shadow.querySelector('[data-fn="wide"]');
    noteFileInput = shadow.querySelector('.hd-fn-file');
    noteSyncDot = shadow.querySelector('.hd-sync-dot');
    noteSyncLbl = shadow.querySelector('.hd-sync-lbl');
    noteCountsEl = shadow.querySelector('.hd-fn-counts');
    imgToolbarEl = shadow.querySelector('.hd-img-toolbar');
    toastEl = shadow.querySelector('.hd-cn-toast');

    (document.documentElement || document.body).appendChild(hostEl);

    bindClipboardEvents();
    bindFloatingNoteEvents();
    const kit = window.HDOverlayThemeKit || null;
    if (kit) {
      kit.applyToRoot(rootEl, kit.resolveFallbackTheme());
      kit.watchTheme(rootEl);
    }
    syncTheme();
  }

  async function syncTheme() {
    if (!rootEl) return;
    const kit = window.HDOverlayThemeKit || null;
    if (kit) {
      const ctx = await kit.fetchThemeCtx();
      kit.applyToRoot(rootEl, ctx);
      return;
    }
    const t = await fetchActiveTheme();
    rootEl.setAttribute('data-theme', t.theme);
    rootEl.setAttribute('data-palette', t.palette);
    if (t.accent) {
      rootEl.style.setProperty('--hd-accent', t.accent);
      rootEl.style.setProperty('--hd-accent-soft', `color-mix(in oklch, ${t.accent} 16%, transparent)`);
    } else {
      rootEl.style.removeProperty('--hd-accent');
      rootEl.style.removeProperty('--hd-accent-soft');
    }
  }

  // ---------- Remember & Paste Into Previously Focused Field ----------
  function captureActiveFocus() {
    const active = document.activeElement;
    if (active && active !== hostEl && !hostEl?.contains(active)) {
      lastFocusedEl = active;
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && active.isContentEditable) {
        lastSelectionRange = sel.getRangeAt(0).cloneRange();
      } else {
        lastSelectionRange = null;
      }
    }
  }

  async function copyToSystemClipboard(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none;';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        return true;
      } catch (__) {
        return false;
      }
    }
  }

  async function pasteItemToPage(item) {
    if (!item) return;
    const text = item.text || '';
    closeClipboard();
    await copyToSystemClipboard(text);

    const el = lastFocusedEl;
    if (!el || !el.isConnected) {
      showToast('Скопировано в буфер');
      return;
    }

    const tag = (el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      const readOnly = el.readOnly || el.disabled;
      if (!readOnly) {
        el.focus();
        const start = typeof el.selectionStart === 'number' ? el.selectionStart : el.value.length;
        const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : el.value.length;
        if (typeof el.setRangeText === 'function') {
          el.setRangeText(text, start, end, 'end');
        } else {
          el.value = el.value.slice(0, start) + text + el.value.slice(end);
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        showToast('Вставлено');
        return;
      }
    } else if (el.isContentEditable) {
      el.focus();
      if (lastSelectionRange) {
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(lastSelectionRange);
      }
      if (document.execCommand('insertText', false, text)) {
        showToast('Вставлено');
        return;
      }
    }

    showToast('Скопировано в буфер');
  }

  // ---------- Clipboard History Rendering & Events ----------
  function getFilteredClipItems() {
    const q = clipQuery.trim().toLowerCase();
    return clipItems.filter((it) => {
      if (clipFilter === 'pinned' && !it.pinned) return false;
      if (clipFilter === 'image' && it.kind !== 'image') return false;
      if (clipFilter === 'link' && it.kind !== 'link') return false;
      if (clipFilter === 'code' && it.kind !== 'code') return false;
      if (clipFilter === 'color' && it.kind !== 'color') return false;
      if (!q) return true;
      return (
        (it.text || '').toLowerCase().includes(q) ||
        (it.source?.host || '').toLowerCase().includes(q) ||
        (it.source?.title || '').toLowerCase().includes(q)
      );
    });
  }

  function renderClipboardList() {
    if (!clipListEl) return;
    const filtered = getFilteredClipItems();
    if (clipActiveIdx >= filtered.length) clipActiveIdx = Math.max(0, filtered.length - 1);
    if (clipCountEl) clipCountEl.textContent = `${clipItems.length} / ${MAX_CLIP_ITEMS}`;

    if (!filtered.length) {
      clipListEl.innerHTML = `<div class="hd-clip-empty">${
        clipQuery ? 'Ничего не найдено по запросу' : 'История буфера пуста. Скопируйте текст, ссылку, код или картинку на любой странице.'
      }</div>`;
      return;
    }

    clipListEl.innerHTML = filtered.map((it, idx) => {
      const activeCls = idx === clipActiveIdx ? ' is-active' : '';
      const kindLabel = it.kind === 'image' ? `Фото · ${it.width || '?'}×${it.height || '?'}` : it.kind === 'color' ? 'Цвет' : it.kind === 'link' ? 'Ссылка' : it.kind === 'code' ? `Код · ${it.lines || 1} стр.` : it.kind === 'fragment' ? 'Фрагмент' : 'Текст';
      const swatch = it.kind === 'image'
        ? (it.thumbDataUrl ? `<img class="hd-clip-thumb" src="${esc(it.thumbDataUrl)}" alt="">` : `<span class="hd-clip-thumb" style="display:grid;place-items:center">${SVG.photo}</span>`)
        : (it.kind === 'color' ? `<span class="hd-color-swatch" style="background:${esc(it.color || it.text)}"></span>` : '');
      const textCls = it.kind === 'code' ? ' is-code' : it.kind === 'color' ? ' is-color' : it.kind === 'link' ? ' is-link' : '';
      const sourceMeta = it.source?.host ? `<span>${esc(it.source.host)}</span>` : '';
      const openLinkBtn = it.kind === 'link'
        ? `<button type="button" class="hd-icon-btn" data-act="open" title="Открыть ссылку">${SVG.link}</button>`
        : '';

      return `
        <div class="hd-clip-item${activeCls}" role="option" aria-selected="${idx === clipActiveIdx}" data-id="${esc(it.id)}" data-idx="${idx}">
          <div class="hd-clip-main">
            <div class="hd-clip-preview-row">
              ${swatch}
              <div class="hd-clip-text${textCls}">${esc(it.text)}</div>
            </div>
            <div class="hd-clip-meta">
              ${it.pinned ? '<span class="hd-clip-badge is-pin">Закреплено</span>' : ''}
              <span class="hd-clip-badge">${esc(kindLabel)}</span>
              ${sourceMeta}
              <span>${esc(formatRelTime(it.ts))}</span>
            </div>
          </div>
          <div class="hd-clip-actions">
            ${openLinkBtn}
            <button type="button" class="hd-icon-btn${it.pinned ? ' is-pinned' : ''}" data-act="pin" title="${it.pinned ? 'Открепить' : 'Закрепить'}">${it.pinned ? SVG.pinFilled : SVG.pin}</button>
            <button type="button" class="hd-icon-btn" data-act="copy" title="Скопировать">${SVG.copy}</button>
            <button type="button" class="hd-fn-pill-btn" data-act="tonote" title="Отправить в активную заметку (Notes Vault)">${SVG.note}<span>В заметку</span></button>
            <button type="button" class="hd-icon-btn is-danger" data-act="delete" title="Удалить">${SVG.trash}</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function bindClipboardEvents() {
    clipBackdrop.addEventListener('mousedown', (e) => {
      if (e.target === clipBackdrop) closeClipboard();
    });

    clipSearchInput.addEventListener('input', () => {
      clipQuery = clipSearchInput.value;
      clipActiveIdx = 0;
      renderClipboardList();
    });

    clipSearchInput.addEventListener('keydown', (e) => {
      const filtered = getFilteredClipItems();
      if (e.key === 'Escape') {
        e.preventDefault();
        closeClipboard();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length) {
          clipActiveIdx = (clipActiveIdx + 1) % filtered.length;
          renderClipboardList();
          clipListEl.querySelector('.hd-clip-item.is-active')?.scrollIntoView({ block: 'nearest' });
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length) {
          clipActiveIdx = (clipActiveIdx - 1 + filtered.length) % filtered.length;
          renderClipboardList();
          clipListEl.querySelector('.hd-clip-item.is-active')?.scrollIntoView({ block: 'nearest' });
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const cur = filtered[clipActiveIdx];
        if (cur) pasteItemToPage(cur);
      }
    });

    shadow.querySelectorAll('.hd-chip-btn[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        clipFilter = btn.dataset.filter || 'all';
        clipActiveIdx = 0;
        shadow.querySelectorAll('.hd-chip-btn[data-filter]').forEach((b) => {
          b.classList.toggle('is-active', b === btn);
        });
        renderClipboardList();
      });
    });

    shadow.querySelector('[data-clip-act="paste-img"]')?.addEventListener('click', async () => {
      try {
        if (!navigator.clipboard?.read) { showToast('Вставьте картинку через Ctrl+V'); return; }
        const items = await navigator.clipboard.read();
        let added = 0;
        for (const ci of items) {
          const imgType = ci.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await ci.getType(imgType);
            await pushClipboardImageBlob(blob, 'clipboard.png');
            added++;
          }
        }
        if (added) {
          clipItems = await loadClipboardItems();
          renderClipboardList();
          showToast('Картинка добавлена в историю');
        } else {
          showToast('В буфере нет изображения');
        }
      } catch (_) {
        showToast('Нажмите Ctrl+V с открытым буфером');
      }
    });

    clipBackdrop.addEventListener('paste', async (e) => {
      if (!clipOpen) return;
      const files = Array.from(e.clipboardData?.items || []).filter((it) => it.kind === 'file' && it.type.startsWith('image/')).map((it) => it.getAsFile()).filter(Boolean);
      if (!files.length) return;
      e.preventDefault();
      for (const f of files) await pushClipboardImageBlob(f, f.name || 'pasted.png');
      clipItems = await loadClipboardItems();
      renderClipboardList();
      showToast('Картинка сохранена в историю');
    });

    shadow.querySelector('[data-clip-act="clear"]')?.addEventListener('click', async () => {
      clipItems = clipItems.filter((x) => x.pinned);
      await saveClipboardItems(clipItems);
      renderClipboardList();
      showToast('Незакреплённые записи очищены');
    });

    clipListEl.addEventListener('click', async (e) => {
      const row = e.target.closest('.hd-clip-item');
      if (!row) return;
      const id = row.dataset.id;
      const item = clipItems.find((x) => x.id === id);
      if (!item) return;

      const copyClipImage = async () => {
        if (!item.mediaId) return false;
        const url = await resolveImageUrlViaBridge(item.mediaId);
        if (!url) return false;
        try {
          const blob = await (await fetch(url)).blob();
          await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
          return true;
        } catch (_) {
          return false;
        }
      };

      const actBtn = e.target.closest('[data-act]');
      if (!actBtn) {
        if (item.kind === 'image') {
          const ok = await copyClipImage();
          closeClipboard();
          showToast(ok ? 'Картинка скопирована в буфер' : 'Не удалось скопировать картинку');
        } else {
          pasteItemToPage(item);
        }
        return;
      }

      e.stopPropagation();
      const act = actBtn.dataset.act;
      if (act === 'pin') {
        item.pinned = !item.pinned;
        item.pinnedAt = item.pinned ? Date.now() : 0;
        clipItems = sortAndTrimClipboard(clipItems);
        await saveClipboardItems(clipItems);
        renderClipboardList();
      } else if (act === 'copy') {
        if (item.kind === 'image') {
          const ok = await copyClipImage();
          showToast(ok ? 'Картинка скопирована' : 'Не удалось скопировать');
        } else {
          await copyToSystemClipboard(item.text);
          showToast('Скопировано');
        }
      } else if (act === 'open' && item.kind === 'link') {
        window.open(item.text, '_blank', 'noopener');
      } else if (act === 'delete') {
        if (item.mediaId) await deleteImageViaBridge(item.mediaId);
        clipItems = clipItems.filter((x) => x.id !== id);
        await saveClipboardItems(clipItems);
        renderClipboardList();
      } else if (act === 'tonote') {
        const res = await sendMsg({
          type: 'HD_VAULT_APPEND_TO_NOTE',
          host: location.hostname,
          kind: item.kind === 'image' ? 'image' : 'text',
          text: item.text,
          mediaId: item.mediaId || '',
          width: item.width || 0,
          height: item.height || 0,
          sourceUrl: item.source?.url || '',
          sourceTitle: item.source?.title || item.source?.host || '',
        });
        showToast(res?.ok ? `Добавлено в «${res.noteTitle || 'Заметку'}»` : 'Не удалось добавить в заметку');
      }
    });
  }

  async function openClipboard() {
    const seq = ++clipOpenSeq;
    ensureMounted();
    captureActiveFocus();
    if (noteOpen) hideImgToolbar();

    clipQuery = '';
    clipActiveIdx = 0;
    clipSearchInput.value = '';
    clipOpen = true;
    clipBackdrop.classList.add('is-open');
    renderClipboardList();
    syncTheme();
    requestAnimationFrame(() => {
      if (clipOpen) clipSearchInput.focus();
    });

    // Gently sync system clipboard text if available & non-empty
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const sysText = await navigator.clipboard.readText();
        if (seq !== clipOpenSeq || !clipOpen) return;
        if (sysText && sysText.trim()) {
          await pushClipboardItem(sysText, null);
        }
      }
    } catch (_) {}

    if (seq !== clipOpenSeq || !clipOpen) return;
    clipItems = await loadClipboardItems();
    if (seq !== clipOpenSeq || !clipOpen) return;
    renderClipboardList();
  }

  function closeClipboard() {
    clipOpenSeq += 1;
    if (!clipOpen) return;
    clipOpen = false;
    clipBackdrop?.classList.remove('is-open');
  }

  function toggleClipboard() {
    const now = Date.now();
    if (now - lastToggleStamp.clip < 150) return;
    lastToggleStamp.clip = now;
    if (clipOpen) closeClipboard();
    else openClipboard();
  }

  // ---------- Floating Note Sync & Rich Editing (Alt+N) ----------
  async function loadNotePrefs() {
    if (!hasChrome) return { ...DEFAULT_NOTE_PREFS };
    try {
      const res = await chrome.storage.local.get(NOTE_PREFS_KEY);
      return { ...DEFAULT_NOTE_PREFS, ...(res?.[NOTE_PREFS_KEY] || {}) };
    } catch (_) {
      return { ...DEFAULT_NOTE_PREFS };
    }
  }

  function saveNotePrefs(patch) {
    notePrefs = { ...notePrefs, ...patch };
    if (hasChrome) {
      try { chrome.storage.local.set({ [NOTE_PREFS_KEY]: notePrefs }); } catch (_) {}
    }
  }

  function clampNoteGeometry(x, y, w, h) {
    const cw = Math.max(300, Math.min(window.innerWidth - VIEWPORT_MARGIN * 2, Math.round(w || DEFAULT_NOTE_PREFS.w)));
    const ch = Math.max(240, Math.min(window.innerHeight - VIEWPORT_MARGIN * 2, Math.round(h || DEFAULT_NOTE_PREFS.h)));
    const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - cw - VIEWPORT_MARGIN);
    const maxY = Math.max(VIEWPORT_MARGIN, window.innerHeight - ch - VIEWPORT_MARGIN);
    const defX = window.innerWidth - cw - 24;
    const defY = 72;
    const cx = Math.round(Math.min(Math.max(VIEWPORT_MARGIN, Number.isFinite(x) ? x : defX), maxX));
    const cy = Math.round(Math.min(Math.max(VIEWPORT_MARGIN, Number.isFinite(y) ? y : defY), maxY));
    return { x: cx, y: cy, w: cw, h: ch };
  }

  function applyNoteGeometry(g) {
    if (!noteWin) return;
    noteWin.style.left = `${g.x}px`;
    noteWin.style.top = `${g.y}px`;
    noteWin.style.width = `${g.w}px`;
    noteWin.style.height = `${g.h}px`;
  }

  function collectNoteWidgets(state) {
    const out = [];
    for (const p of (state?.pages || [])) {
      for (const it of (p?.items || [])) {
        if (it?.type === 'note') {
          out.push({
            pageId: p.id,
            pageName: p.name || 'Главная',
            itemId: it.id,
            label: it.label || 'Заметки',
            html: String(it.html || (it.text ? esc(it.text).replace(/\r?\n/g, '<br>') : '')),
            text: String(it.text || ''),
          });
        }
      }
    }
    return out;
  }

  async function hydrateFloatingImages() {
    if (!noteEditorEl) return;
    const figs = Array.from(noteEditorEl.querySelectorAll('.hd-note-img[data-media-id], .hd-note-img[data-hd-media-id], figure[data-hd-media-id], figure[data-media-id]'));
    await Promise.all(figs.map(async (fig) => {
      const id = fig.dataset.hdMediaId || fig.dataset.mediaId || fig.querySelector('img')?.dataset?.hdMediaId || fig.querySelector('img')?.dataset?.mediaId;
      if (!id) return;
      fig.classList.add('hd-note-img');
      fig.dataset.mediaId = id;
      fig.dataset.hdMediaId = id;
      fig.setAttribute('contenteditable', 'false');
      fig.setAttribute('draggable', 'true');
      if (fig.dataset.width && ((fig.dataset.align || fig.dataset.layout) !== 'full' || fig.dataset.resized === '1')) {
        fig.style.setProperty('--hd-img-w', `${Number(fig.dataset.width) || 180}px`);
      }
      if (!fig.querySelector('.hd-img-grip')) {
        const g = document.createElement('span');
        g.className = 'hd-img-grip';
        g.innerHTML = SVG.grip;
        fig.appendChild(g);
      }
      if (!fig.querySelector('.hd-img-resize-e')) {
        const r = document.createElement('span');
        r.className = 'hd-img-resize-e';
        fig.appendChild(r);
      }
      if (!fig.querySelector('.hd-img-resize-se')) {
        const rse = document.createElement('span');
        rse.className = 'hd-img-resize-se';
        fig.appendChild(rse);
      }
      let img = fig.querySelector('img');
      if (!img) { img = document.createElement('img'); fig.prepend(img); }
      img.dataset.mediaId = id;
      img.dataset.hdMediaId = id;
      if (img.dataset.hydratedId === id && img.getAttribute('src')) return;
      const url = await resolveImageUrlViaBridge(id);
      if (url) {
        img.src = url;
        img.dataset.hydratedId = id;
        fig.classList.remove('is-loading');
      }
    }));
  }

  function updateNoteCounts() {
    if (!noteCountsEl || !noteEditorEl) return;
    const allChks = noteEditorEl.querySelectorAll('.note-inline-chk').length;
    const doneChks = noteEditorEl.querySelectorAll('.note-inline-chk.is-done').length;
    const imgs = noteEditorEl.querySelectorAll('.hd-note-img, figure[data-hd-media-id]').length;
    const plain = (noteEditorEl.innerText || '').replace(/✕/g, ' ').trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const parts = [`Слов: ${words}`];
    if (allChks) parts.push(`Пунктов: ${doneChks}/${allChks}`);
    if (imgs) parts.push(`Фото: ${imgs}`);
    noteCountsEl.textContent = parts.join(' · ');
  }

  function updatePinHostBtn() {
    const pinBtn = noteWin?.querySelector('[data-fn="pin-host"]');
    if (!pinBtn) return;
    const curHost = location.hostname.replace(/^www\./, '').toLowerCase();
    const isPinnedHere = Boolean(curHost && activeNoteRef?.pinnedHost && activeNoteRef.pinnedHost.toLowerCase() === curHost);
    pinBtn.classList.toggle('is-pinned', isPinnedHere);
    pinBtn.title = isPinnedHere ? `Привязано к ${curHost} (нажмите чтобы отвязать)` : `Привязать к ${curHost || 'текущему сайту'}`;
  }

  async function loadFloatingNoteContent(explicitId = '', onlyIfUnfocused = false) {
    const curHost = location.protocol.startsWith('http') ? location.hostname : '';
    const res = await sendMsg({
      type: 'HD_VAULT_GET_NOTE',
      id: explicitId || notePrefs.targetNoteId || '',
      host: explicitId ? '' : curHost,
      preferHost: !explicitId,
    });
    if (!res?.ok || !res.note) return;

    const notes = Array.isArray(res.notes) ? res.notes : [res.note];
    activeNoteRef = res.note;
    notePrefs.targetNoteId = res.note.id;

    noteSelectEl.innerHTML = notes.map((n) => {
      const pinMark = n.pinnedHost ? '📌 ' : '';
      return `<option value="${esc(n.id)}"${n.id === res.note.id ? ' selected' : ''}>${esc(pinMark + (n.title || 'Заметка'))}</option>`;
    }).join('') + '<option value="__new__">+ Новая заметка…</option>';

    updatePinHostBtn();

    // Never touch DOM while user is actively typing inside the editor (zero jumping caret)
    const isFocused = document.activeElement === noteEditorEl || shadow?.activeElement === noteEditorEl || noteEditorEl.contains(shadow?.activeElement);
    if (!onlyIfUnfocused || !isFocused) {
      noteEditorEl.innerHTML = res.note.html || '';
      updateNoteCounts();
      await hydrateFloatingImages();
    }
  }

  function scheduleNoteSave() {
    if (noteSyncDot) noteSyncDot.classList.add('is-saving');
    if (noteSyncLbl) noteSyncLbl.textContent = 'Сохранение…';
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(flushNoteSave, 260);
  }

  async function flushNoteSave() {
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = 0;
    }
    if (!noteEditorEl || !activeNoteRef) return;
    noteIsSaving = true;
    try {
      normalizeGrids(noteEditorEl);
      if (!noteEditorEl.querySelector('.note-inline-chk, .hd-note-img, figure[data-hd-media-id]') && (noteEditorEl.innerText || '').trim() === '') {
        noteEditorEl.innerHTML = '';
      }
      const html = serializeEditorHtml(noteEditorEl);
      const text = noteToMarkdown(noteEditorEl);
      updateNoteCounts();

      const saved = await sendMsg({
        type: 'HD_VAULT_SAVE_NOTE',
        id: activeNoteRef.id,
        html,
        markdown: text,
      });
      if (saved?.ok && saved.note) activeNoteRef = saved.note;
      if (noteSyncDot) noteSyncDot.classList.remove('is-saving');
      if (noteSyncLbl) noteSyncLbl.textContent = 'Синхронизировано';
    } finally {
      setTimeout(() => { noteIsSaving = false; }, 120);
    }
  }

  function appendCapturedFragment(text, source = null) {
    const clean = String(text || '').trim();
    if (!clean || !noteEditorEl) return;
    const bq = document.createElement('blockquote');
    const host = source?.host || location.hostname.replace(/^www\./, '');
    bq.innerHTML = `${esc(clean).replace(/\r?\n/g, '<br>')}${host ? `<div style="font-size:11px;opacity:.72;margin-top:4px;">— ${esc(host)}</div>` : ''}`;
    noteEditorEl.appendChild(bq);
    const tail = document.createElement('div');
    tail.innerHTML = '<br>';
    noteEditorEl.appendChild(tail);
    noteEditorEl.scrollTop = noteEditorEl.scrollHeight;
    scheduleNoteSave();
    showToast('Фрагмент добавлен в заметку');
  }

  function insertFloatingCheck(text = '') {
    const wrap = document.createElement('div');
    wrap.innerHTML = buildInlineCheckHtml(text, false);
    const row = wrap.firstElementChild;
    noteEditorEl.appendChild(row);
    scheduleNoteSave();
    const txt = row.querySelector('.note-ichk-txt');
    if (txt) {
      noteEditorEl.focus();
      const range = document.createRange();
      range.selectNodeContents(txt);
      range.collapse(false);
      const sel = shadow.getSelection ? shadow.getSelection() : window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
  }

  async function insertFloatingImages(files) {
    const list = Array.from(files || []).filter((f) => f && ((f.type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || '')));
    if (!list.length) return;
    if (!hasValidExtensionContext()) {
      showToast('Обновите страницу (F5) после перезагрузки расширения');
      return;
    }
    if (noteSaveTimer) {
      clearTimeout(noteSaveTimer);
      noteSaveTimer = 0;
    }
    noteUploadingCount++;
    noteIsSaving = true;
    try {
      if (!activeNoteRef) await loadFloatingNoteContent('', false);
      let added = 0;
      for (const file of list) {
        try {
          const meta = await saveImageViaBridge(file, activeNoteRef?.id || activeNoteRef?.itemId || '');
          const fig = buildFigureEl({ id: meta.id, layout: 'full', width: 220, alt: meta.name || '' });
          noteEditorEl.appendChild(fig);
          const url = await resolveImageUrlViaBridge(meta.id);
          const img = fig.querySelector('img');
          if (url && img) {
            img.src = url;
            img.dataset.hydratedId = meta.id;
            fig.classList.remove('is-loading');
          }
          added++;
        } catch (_) {
          showToast('Не удалось сохранить картинку (обновите вкладку, если расширение перезагружалось)');
        }
      }
      if (added) {
        const tail = document.createElement('div');
        tail.innerHTML = '<br>';
        noteEditorEl.appendChild(tail);
        noteEditorEl.scrollTop = noteEditorEl.scrollHeight;
        updateNoteCounts();
        await flushNoteSave();
        showToast(added > 1 ? `Добавлено фото: ${added}` : 'Фото добавлено');
      }
    } finally {
      noteUploadingCount = Math.max(0, noteUploadingCount - 1);
      noteIsSaving = false;
    }
  }

  // --- Image Toolbar & Lightbox inside Shadow DOM ---
  function hideImgToolbar() {
    if (selectedImgFig) {
      selectedImgFig.classList.remove('is-selected');
      selectedImgFig = null;
    }
    imgToolbarEl?.classList.remove('is-open');
  }

  function showImgToolbar(fig) {
    if (!fig || !imgToolbarEl) return;
    if (selectedImgFig && selectedImgFig !== fig) selectedImgFig.classList.remove('is-selected');
    selectedImgFig = fig;
    fig.classList.add('is-selected');
    const lytToAlign = { 'float-left': 'left', side: 'left', 'float-right': 'right', center: 'center', full: 'full' };
    const cur = fig.dataset.align || lytToAlign[fig.dataset.layout] || 'full';
    imgToolbarEl.querySelectorAll('[data-align]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.align === cur);
    });
    const rect = fig.getBoundingClientRect();
    const cx = Math.max(150, Math.min(window.innerWidth - 150, rect.left + rect.width / 2));
    const top = Math.max(44, rect.top - 8);
    imgToolbarEl.style.left = `${Math.round(cx)}px`;
    imgToolbarEl.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => imgToolbarEl.classList.add('is-open'));
  }

  function openShadowLightbox(src) {
    if (!src) return;
    rootEl.querySelector('.hd-lb')?.remove();
    const lb = document.createElement('div');
    lb.className = 'hd-lb';
    lb.innerHTML = `<button type="button" class="hd-lb-close" aria-label="Закрыть">${SVG.close}</button><img src="${esc(src)}" alt="">`;
    const close = () => {
      window.removeEventListener('keydown', onEsc, true);
      lb.classList.remove('is-open');
      setTimeout(() => lb.remove(), 150);
    };
    const onEsc = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.closest('.hd-lb-close')) close(); });
    rootEl.appendChild(lb);
    window.addEventListener('keydown', onEsc, true);
    requestAnimationFrame(() => lb.classList.add('is-open'));
  }

  function setNoteFullscreen(next) {
    noteFullscreen = Boolean(next);
    if (!noteWin) return;
    hideImgToolbar();
    noteWin.classList.toggle('is-fullscreen', noteFullscreen);
    noteBackdrop?.classList.toggle('is-open', noteFullscreen && noteOpen);
    if (noteFullscreenBtn) {
      noteFullscreenBtn.innerHTML = noteFullscreen ? SVG.collapse : SVG.expand;
      noteFullscreenBtn.title = noteFullscreen ? 'Свернуть окно (Esc)' : 'На весь экран (двойной клик по шапке)';
      noteFullscreenBtn.setAttribute('aria-label', noteFullscreen ? 'Свернуть окно' : 'На весь экран');
      noteFullscreenBtn.setAttribute('aria-pressed', noteFullscreen ? 'true' : 'false');
    }
    if (!noteFullscreen) {
      applyNoteGeometry(clampNoteGeometry(notePrefs.x, notePrefs.y, notePrefs.w, notePrefs.h));
    }
    requestAnimationFrame(() => {
      if (noteOpen) noteEditorEl?.focus();
    });
  }

  function toggleNoteWidth() {
    noteWide = !noteWide;
    noteWin?.classList.toggle('is-wide', noteWide);
    if (noteWideBtn) {
      noteWideBtn.classList.toggle('is-active', noteWide);
      noteWideBtn.setAttribute('aria-pressed', noteWide ? 'true' : 'false');
    }
    noteEditorEl?.focus();
  }

  function applyNoteFormat(cmd) {
    if (!noteEditorEl) return;
    noteEditorEl.focus();
    if (cmd === 'code') {
      const sel = shadow?.getSelection ? shadow.getSelection() : window.getSelection();
      const text = sel && !sel.isCollapsed ? sel.toString() : '';
      if (text) {
        const codeEl = document.createElement('code');
        codeEl.textContent = text;
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(codeEl);
        range.setStartAfter(codeEl);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        document.execCommand('insertHTML', false, '<code>код</code>');
      }
    } else if (cmd === 'quote') {
      document.execCommand('formatBlock', false, 'blockquote');
    } else {
      document.execCommand(cmd, false, null);
    }
    updateNoteCounts();
    scheduleNoteSave();
  }

  function bindFloatingNoteEvents() {
    // Note selector (+ Create new note)
    noteSelectEl.addEventListener('change', async () => {
      if (noteSelectEl.value === '__new__') {
        const res = await sendMsg({ type: 'HD_VAULT_CREATE_NOTE', title: 'Новая заметка' });
        if (res?.ok && res.note) {
          saveNotePrefs({ targetNoteId: res.note.id });
          noteEditorEl.blur();
          await loadFloatingNoteContent(res.note.id, false);
        }
        return;
      }
      await flushNoteSave();
      saveNotePrefs({ targetNoteId: noteSelectEl.value });
      noteEditorEl.blur();
      await loadFloatingNoteContent(noteSelectEl.value, false);
    });

    noteBackdrop?.addEventListener('click', () => {
      if (noteFullscreen) setNoteFullscreen(false);
    });

    const handleNoteAction = async (act) => {
      if (act === 'close') closeFloatingNote();
      else if (act === 'fullscreen') setNoteFullscreen(!noteFullscreen);
      else if (act === 'wide') toggleNoteWidth();
      else if (act === 'check') insertFloatingCheck('');
      else if (act === 'photo') { noteFileInput.value = ''; noteFileInput.click(); }
      else if (act === 'capture') {
        const selText = (window.getSelection()?.toString() || '').trim();
        if (selText) appendCapturedFragment(selText, { host: location.hostname.replace(/^www\./, '') });
        else showToast('Выделите текст на странице, затем нажмите «Захват»');
      } else if (act === 'pin-host') {
        const curHost = location.hostname.replace(/^www\./, '').toLowerCase();
        if (!curHost || !activeNoteRef) { showToast('Доступно на обычных сайтах'); return; }
        const unpin = activeNoteRef.pinnedHost && activeNoteRef.pinnedHost.toLowerCase() === curHost;
        const r = await sendMsg({ type: 'HD_VAULT_PIN_HOST', id: activeNoteRef.id, host: curHost, url: location.href, pin: !unpin });
        if (r?.ok && r.note) {
          activeNoteRef = r.note;
          updatePinHostBtn();
          showToast(unpin ? 'Отвязано от сайта' : `Привязано к ${curHost}`);
        }
      } else if (act === 'expand-studio') {
        await flushNoteSave();
        const nid = activeNoteRef?.id || '';
        closeFloatingNote();
        if (location.protocol === 'chrome-extension:' && location.pathname.endsWith('/newtab.html')) {
          window.postMessage({ type: 'HD_OPEN_NOTES_STUDIO_IN_PAGE', noteId: nid }, '*');
        } else {
          sendMsg({ type: 'HD_VAULT_OPEN_STUDIO', noteId: nid });
        }
      }
    };

    const triggerSyncPhotoPick = () => {
      if (!hasValidExtensionContext()) {
        showToast('Обновите страницу (F5) после перезагрузки расширения');
        return;
      }
      noteFileInput.value = '';
      noteFileInput.click();
    };

    // Header actions
    noteWin.querySelector('.hd-fn-head-actions').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fn]');
      if (!btn) return;
      e.stopPropagation();
      if (btn.dataset.fn === 'photo') {
        triggerSyncPhotoPick();
        return;
      }
      handleNoteAction(btn.dataset.fn);
    });

    // Footer + Фото button
    noteWin.querySelector('.hd-fn-foot')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fn="photo"]');
      if (!btn) return;
      e.stopPropagation();
      triggerSyncPhotoPick();
    });

    // Fullscreen formatting toolbar
    const toolbar = noteWin.querySelector('.hd-fn-toolbar');
    toolbar?.addEventListener('mousedown', (e) => e.preventDefault());
    toolbar?.addEventListener('click', (e) => {
      const fmtBtn = e.target.closest('[data-fmt]');
      if (fmtBtn) {
        e.stopPropagation();
        applyNoteFormat(fmtBtn.dataset.fmt);
        return;
      }
      const fnBtn = e.target.closest('[data-fn]');
      if (fnBtn) {
        e.stopPropagation();
        if (fnBtn.dataset.fn === 'photo') {
          triggerSyncPhotoPick();
          return;
        }
        handleNoteAction(fnBtn.dataset.fn);
      }
    });

    noteFileInput.addEventListener('change', async () => {
      const picked = Array.from(noteFileInput.files || []);
      noteFileInput.value = '';
      if (picked.length) await insertFloatingImages(picked);
    });

    // Editor input, checkboxes, paste image, drag&drop
    noteEditorEl.addEventListener('input', () => {
      updateNoteCounts();
      scheduleNoteSave();
    });

    noteEditorEl.addEventListener('click', (e) => {
      const box = e.target.closest('.note-ichk-box');
      if (box) {
        e.preventDefault();
        const row = box.closest('.note-inline-chk');
        if (!row) return;
        const done = !(row.dataset.done === '1' || row.classList.contains('is-done'));
        row.dataset.done = done ? '1' : '0';
        row.classList.toggle('is-done', done);
        box.innerHTML = done ? SVG.tick : '';
        scheduleNoteSave();
        return;
      }
      const del = e.target.closest('.note-ichk-del');
      if (del) {
        e.preventDefault();
        del.closest('.note-inline-chk')?.remove();
        scheduleNoteSave();
        return;
      }
      const fig = e.target.closest('.hd-note-img, figure[data-hd-media-id], figure[data-media-id]');
      if (fig) {
        e.stopPropagation();
        showImgToolbar(fig);
        return;
      }
      hideImgToolbar();
    });

    noteEditorEl.addEventListener('dblclick', (e) => {
      const fig = e.target.closest('.hd-note-img, figure[data-hd-media-id], figure[data-media-id]');
      if (!fig) return;
      e.preventDefault();
      hideImgToolbar();
      openShadowLightbox(fig.querySelector('img')?.src || '');
    });

    noteEditorEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        hideImgToolbar();
        closeFloatingNote();
        return;
      }
      const sel = shadow.getSelection ? shadow.getSelection() : window.getSelection();
      const anchor = sel && sel.rangeCount ? sel.anchorNode : null;
      const curEl = anchor ? (anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement) : null;
      const curRow = curEl?.closest('.note-inline-chk');
      if (!curRow) return;
      const txtEl = curRow.querySelector('.note-ichk-txt');
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!(txtEl?.textContent || '').trim()) {
          const p = document.createElement('div');
          p.innerHTML = '<br>';
          curRow.replaceWith(p);
          scheduleNoteSave();
        } else {
          const wrap = document.createElement('div');
          wrap.innerHTML = buildInlineCheckHtml('', false);
          const next = wrap.firstElementChild;
          curRow.after(next);
          scheduleNoteSave();
          const nt = next.querySelector('.note-ichk-txt');
          if (nt) {
            const r = document.createRange();
            r.selectNodeContents(nt);
            r.collapse(false);
            sel?.removeAllRanges();
            sel?.addRange(r);
          }
        }
      } else if (e.key === 'Backspace' && !(txtEl?.textContent || '').trim()) {
        e.preventDefault();
        curRow.remove();
        scheduleNoteSave();
      }
    });

    noteEditorEl.addEventListener('paste', (e) => {
      const dt = e.clipboardData;
      const itemFiles = Array.from(dt?.items || [])
        .filter((it) => it.kind === 'file' && (it.type || '').startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      const directFiles = Array.from(dt?.files || []).filter((f) => (f.type || '').startsWith('image/'));
      const files = itemFiles.length ? itemFiles : directFiles;
      if (files.length) {
        e.__hdHandled = true;
        e.preventDefault();
        e.stopPropagation();
        insertFloatingImages(files);
      }
    });

    noteWin.addEventListener('paste', (e) => {
      if (e.__hdHandled) return;
      const dt = e.clipboardData;
      const itemFiles = Array.from(dt?.items || [])
        .filter((it) => it.kind === 'file' && (it.type || '').startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter(Boolean);
      const directFiles = Array.from(dt?.files || []).filter((f) => (f.type || '').startsWith('image/'));
      const files = itemFiles.length ? itemFiles : directFiles;
      if (files.length) {
        e.__hdHandled = true;
        e.preventDefault();
        insertFloatingImages(files);
      }
    });

    noteWin.addEventListener('dragover', (e) => {
      if (!draggedImgFig && e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        noteEditorEl.classList.add('hd-note-drop-active');
      }
    });
    noteWin.addEventListener('drop', (e) => {
      if (e.target === noteEditorEl || noteEditorEl.contains(e.target)) return;
      noteEditorEl.classList.remove('hd-note-drop-active');
      if (e.dataTransfer?.files?.length) {
        const imgs = Array.from(e.dataTransfer.files).filter((f) => (f.type || '').startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name || ''));
        if (imgs.length) {
          e.preventDefault();
          insertFloatingImages(imgs);
        }
      }
    });

    // Image resize (right-edge & bottom-right corner on ANY alignment, window-tracked)
    noteEditorEl.addEventListener('pointerdown', (e) => {
      const handle = e.target.closest('.hd-img-resize-e, .hd-img-resize-se');
      if (!handle) return;
      const fig = handle.closest('.hd-note-img, figure[data-hd-media-id], figure[data-media-id]');
      if (!fig) return;
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startW = fig.getBoundingClientRect().width;
      const maxW = Math.max(120, Math.round(noteEditorEl.clientWidth - 16));
      try { handle.setPointerCapture(e.pointerId); } catch (_) {}

      const onMove = (ev) => {
        const nw = Math.max(72, Math.min(maxW, Math.round(startW + (ev.clientX - startX))));
        fig.dataset.width = String(nw);
        fig.dataset.resized = '1';
        fig.style.setProperty('--hd-img-w', `${nw}px`);
        if (selectedImgFig === fig) showImgToolbar(fig);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        scheduleNoteSave();
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });

    // Image DnD reorder + external image drop
    const clearDrop = () => {
      if (imgDropTarget) {
        imgDropTarget.classList.remove('hd-drop-before', 'hd-drop-after');
        imgDropTarget = null;
      }
    };
    noteEditorEl.addEventListener('dragstart', (e) => {
      const fig = e.target.closest('.hd-note-img');
      if (!fig) return;
      draggedImgFig = fig;
      hideImgToolbar();
      fig.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/x-hd-note-media', fig.dataset.mediaId || '1');
    });
    noteEditorEl.addEventListener('dragend', () => {
      draggedImgFig?.classList.remove('is-dragging');
      draggedImgFig = null;
      clearDrop();
      noteEditorEl.classList.remove('hd-note-drop-active');
    });
    noteEditorEl.addEventListener('dragover', (e) => {
      if (draggedImgFig) {
        e.preventDefault();
        clearDrop();
        let t = e.target;
        while (t && t !== noteEditorEl && t.parentElement !== noteEditorEl) t = t.parentElement;
        if (t && t !== noteEditorEl && t !== draggedImgFig) {
          const r = t.getBoundingClientRect();
          imgDropTarget = t;
          imgDropPos = e.clientY < r.top + r.height / 2 ? 'before' : 'after';
          t.classList.add(imgDropPos === 'before' ? 'hd-drop-before' : 'hd-drop-after');
        }
        return;
      }
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        noteEditorEl.classList.add('hd-note-drop-active');
      }
    });
    noteEditorEl.addEventListener('dragleave', (e) => {
      if (!noteEditorEl.contains(e.relatedTarget)) {
        noteEditorEl.classList.remove('hd-note-drop-active');
        clearDrop();
      }
    });
    noteEditorEl.addEventListener('drop', (e) => {
      noteEditorEl.classList.remove('hd-note-drop-active');
      if (draggedImgFig) {
        e.preventDefault();
        if (imgDropTarget && imgDropTarget !== draggedImgFig && noteEditorEl.contains(imgDropTarget)) {
          if (imgDropPos === 'before') imgDropTarget.before(draggedImgFig);
          else imgDropTarget.after(draggedImgFig);
          scheduleNoteSave();
        }
        clearDrop();
        return;
      }
      if (e.dataTransfer?.files?.length) {
        const imgs = Array.from(e.dataTransfer.files).filter((f) => (f.type || '').startsWith('image/'));
        if (imgs.length) { e.preventDefault(); insertFloatingImages(imgs); }
      }
    });

    // Image Mini-Toolbar clicks
    imgToolbarEl.addEventListener('mousedown', (e) => e.preventDefault());
    imgToolbarEl.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.target.closest('.hd-img-tb-btn');
      if (!btn || !selectedImgFig) return;
      const align = btn.dataset.align;
      const act = btn.dataset.act;
      if (align) {
        const alignToLyt = { full: 'full', left: 'float-left', center: 'center', right: 'float-right' };
        selectedImgFig.dataset.align = align;
        selectedImgFig.dataset.layout = alignToLyt[align] || 'full';
        if (align === 'full') {
          delete selectedImgFig.dataset.width;
          delete selectedImgFig.dataset.resized;
          selectedImgFig.style.removeProperty('--hd-img-w');
        } else {
          const defW = align === 'center' ? 220 : Math.min(180, Math.round((noteEditorEl.clientWidth || 280) * 0.48));
          const w = Number(selectedImgFig.dataset.width) || defW;
          selectedImgFig.dataset.width = String(w);
          selectedImgFig.style.setProperty('--hd-img-w', `${w}px`);
        }
        scheduleNoteSave();
        showImgToolbar(selectedImgFig);
      } else if (act === 'lightbox') {
        const src = selectedImgFig.querySelector('img')?.src || '';
        hideImgToolbar();
        openShadowLightbox(src);
      } else if (act === 'delete') {
        const id = selectedImgFig.dataset.mediaId;
        selectedImgFig.remove();
        hideImgToolbar();
        scheduleNoteSave();
        if (id) await deleteImageViaBridge(id);
      }
    });

    // Window Dragging (with pointer capture) + Double-click header to toggle Fullscreen
    const head = noteWin.querySelector('.hd-fn-head');
    head.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, select')) return;
      e.preventDefault();
      setNoteFullscreen(!noteFullscreen);
    });
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || noteFullscreen) return;
      if (e.target.closest('button, select, input')) return;
      e.preventDefault();
      hideImgToolbar();
      const rect = noteWin.getBoundingClientRect();
      const startX = e.clientX;
      const startY = e.clientY;
      const origX = rect.left;
      const origY = rect.top;
      try { head.setPointerCapture(e.pointerId); } catch (_) {}

      const onMove = (ev) => {
        const g = clampNoteGeometry(origX + (ev.clientX - startX), origY + (ev.clientY - startY), rect.width, rect.height);
        applyNoteGeometry(g);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        const r = noteWin.getBoundingClientRect();
        saveNotePrefs({ x: Math.round(r.left), y: Math.round(r.top) });
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });

    // Window Resizing (4 edges + 4 corners, window-tracked for zero slip)
    noteWin.querySelectorAll('.rh').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || noteFullscreen) return;
        e.preventDefault();
        e.stopPropagation();
        hideImgToolbar();
        const dir = handle.dataset.rh || '';
        const rect = noteWin.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        const pid = e.pointerId;
        try { handle.setPointerCapture(pid); } catch (_) {}

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          let x = rect.left;
          let y = rect.top;
          let w = rect.width;
          let h = rect.height;
          if (dir.includes('e')) {
            const maxW = Math.max(300, window.innerWidth - VIEWPORT_MARGIN - rect.left);
            w = Math.max(300, Math.min(maxW, rect.width + dx));
          }
          if (dir.includes('s')) {
            const maxH = Math.max(240, window.innerHeight - VIEWPORT_MARGIN - rect.top);
            h = Math.max(240, Math.min(maxH, rect.height + dy));
          }
          if (dir.includes('w')) {
            const maxW = Math.max(300, rect.right - VIEWPORT_MARGIN);
            w = Math.max(300, Math.min(maxW, rect.width - dx));
            x = rect.right - w;
          }
          if (dir.includes('n')) {
            const maxH = Math.max(240, rect.bottom - VIEWPORT_MARGIN);
            h = Math.max(240, Math.min(maxH, rect.height - dy));
            y = rect.bottom - h;
          }
          applyNoteGeometry({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove, true);
          window.removeEventListener('pointerup', onUp, true);
          window.removeEventListener('pointercancel', onUp, true);
          try { handle.releasePointerCapture(pid); } catch (_) {}
          const r = noteWin.getBoundingClientRect();
          saveNotePrefs({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });
        };
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
        window.addEventListener('pointercancel', onUp, true);
      });
    });
  }

  async function openFloatingNote(captureText = '', source = null) {
    const seq = ++noteOpenSeq;
    ensureMounted();
    const pageSel = captureText || (window.getSelection()?.toString() || '').trim();
    noteOpen = true;
    noteWin.classList.add('is-open');
    if (noteFullscreen) {
      noteBackdrop?.classList.add('is-open');
    } else {
      applyNoteGeometry(clampNoteGeometry(notePrefs.x, notePrefs.y, notePrefs.w, notePrefs.h));
    }
    requestAnimationFrame(() => {
      if (noteOpen) noteEditorEl.focus();
    });

    notePrefs = await loadNotePrefs();
    if (seq !== noteOpenSeq || !noteOpen) return;
    if (!noteFullscreen) {
      applyNoteGeometry(clampNoteGeometry(notePrefs.x, notePrefs.y, notePrefs.w, notePrefs.h));
    }
    await syncTheme();
    if (seq !== noteOpenSeq || !noteOpen) return;
    await loadFloatingNoteContent('', false);
    if (seq !== noteOpenSeq || !noteOpen) return;
    if (pageSel) {
      appendCapturedFragment(pageSel, source || { host: location.hostname.replace(/^www\./, '') });
    }
    requestAnimationFrame(() => {
      if (noteOpen) noteEditorEl.focus();
    });
  }

  function closeFloatingNote() {
    noteOpenSeq += 1;
    if (!noteOpen) return;
    hideImgToolbar();
    flushNoteSave();
    noteOpen = false;
    noteWin?.classList.remove('is-open');
    noteBackdrop?.classList.remove('is-open');
  }

  function toggleFloatingNote() {
    const now = Date.now();
    if (now - lastToggleStamp.note < 150) return;
    lastToggleStamp.note = now;
    if (noteOpen) closeFloatingNote();
    else openFloatingNote();
  }

  // ---------- Global Page Listeners (Copy Capture + Hotkeys + Storage Sync) ----------
  function captureCopyEvent(e) {
    // Ignore copies originating inside our own Shadow DOM clipboard list
    if (hostEl && e.composedPath?.().includes(hostEl)) return;
    let text = '';
    try {
      const sel = window.getSelection()?.toString();
      if (sel && sel.trim()) text = sel;
    } catch (_) {}
    if (!text) {
      const active = document.activeElement;
      if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
        const s = active.selectionStart;
        const end = active.selectionEnd;
        if (typeof s === 'number' && typeof end === 'number' && end > s) {
          text = active.value.slice(s, end);
        }
      }
    }
    if (text && text.trim()) {
      pushClipboardItem(text, {
        title: (document.title || '').slice(0, 80),
        host: location.hostname.replace(/^www\./, ''),
        url: location.href,
      });
    }
  }

  if (!window.__HD_HOTKEY_ROUTER_CAPTURES_COPY) {
    document.addEventListener('copy', captureCopyEvent, true);
    document.addEventListener('cut', captureCopyEvent, true);
  }

  // Escape closes clipboard overlay / fullscreen note (Alt+V & Alt+N are routed via hotkey_router.js)
  const onClipNoteKeydown = (e) => {
    if (!hasValidExtensionContext()) {
      window.removeEventListener('keydown', onClipNoteKeydown, true);
      document.removeEventListener('copy', captureCopyEvent, true);
      document.removeEventListener('cut', captureCopyEvent, true);
      return;
    }
    if (e.repeat || e.isComposing) return;
    if (e.key === 'Escape' && clipOpen) {
      e.preventDefault();
      closeClipboard();
    } else if (e.key === 'Escape' && noteOpen && noteFullscreen) {
      e.preventDefault();
      e.stopPropagation();
      setNoteFullscreen(false);
    }
  };
  window.addEventListener('keydown', onClipNoteKeydown, true);

  // Chrome Runtime Messages (from background.js `chrome.commands`)
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string') return false;
      if (msg.type === 'HD_V7_TOGGLE_CLIPBOARD') {
        toggleClipboard();
        sendResponse?.({ ok: true, handled: true, open: clipOpen });
        return false;
      }
      if (msg.type === 'HD_V7_TOGGLE_FLOATING_NOTE') {
        toggleFloatingNote();
        sendResponse?.({ ok: true, handled: true, open: noteOpen });
        return false;
      }
      if (msg.type === 'HD_V7_OPEN_FLOATING_NOTE_WITH_TEXT') {
        openFloatingNote(msg.text || '', msg.source || null);
        sendResponse?.({ ok: true, handled: true });
        return false;
      }
      return false;
    });
  }

  // Live storage sync across tabs & Home Desk New Tab
  if (hasChrome && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes[CLIP_KEY] && clipOpen) {
        clipItems = Array.isArray(changes[CLIP_KEY].newValue) ? changes[CLIP_KEY].newValue : [];
        renderClipboardList();
      }
      if (changes[VAULT_REV_KEY]) {
        const rev = changes[VAULT_REV_KEY].newValue;
        const busy = noteUploadingCount > 0 || noteIsSaving || Boolean(noteSaveTimer);
        const focused = shadow?.activeElement === noteEditorEl || document.activeElement === noteEditorEl;
        if (noteOpen && rev?.reason !== 'asset_put' && !busy && !focused) {
          loadFloatingNoteContent(activeNoteRef?.id || '', true);
        }
      }
      if (changes[STATE_KEY] && rootEl) {
        syncTheme();
      }
    });
  }

  // Keep Floating Note clamped inside viewport on window resize
  window.addEventListener('resize', () => {
    if (noteOpen && noteWin && !noteFullscreen) {
      const r = noteWin.getBoundingClientRect();
      applyNoteGeometry(clampNoteGeometry(r.left, r.top, r.width, r.height));
    }
  });

  // Expose lightweight debug / integration hook
  window.__hdV7ClipNote = {
    toggleClipboard,
    toggleFloatingNote,
    openClipboard,
    openFloatingNote,
    pushClipboardItem,
  };
})();
