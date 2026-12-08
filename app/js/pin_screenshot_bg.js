// =========================================================================
// Home Desk v7 Module 08 — Pin Screenshot (Snipaste-style) Background Handler
// Runs inside the MV3 Service Worker (imported or merged into js/background.js).
// Responsibilities:
//   1. Global hotkey Alt+S (`pin-screenshot` command) -> lazy-injects
//      js/pin_screenshot_overlay.js into active tab and starts selection mode.
//   2. High-DPI 1:1 capture & crop via chrome.tabs.captureVisibleTab() +
//      OffscreenCanvas + createImageBitmap (Retina / 2K pixel-accurate).
//   3. Extension-origin IndexedDB (`hd_note_media_v1`) writer + active note
//      attachment in Home Desk chunked state (`nt:state`).
//   4. Quick Canvas (sketchpad) handoff via chrome.storage.local + runtime bus.
// =========================================================================

(() => {
  if (globalThis.__HD_PIN_SCREENSHOT_BG_INSTALLED) return;
  globalThis.__HD_PIN_SCREENSHOT_BG_INSTALLED = true;

  const PIN_COMMAND_NAME = 'pin-screenshot';
  const OVERLAY_SCRIPT_PATH = 'js/pin_screenshot_overlay.js';

  // Home Desk storage constants (identical to js/background.js & js/storage.js)
  const STATE_KEY = 'nt:state';
  const STATE_CHUNK_SIZE = 60000;
  const stateChunkKey = (i) => `nt:c${i}`;

  // Cross-module integration keys
  const NOTE_MEDIA_DB_NAME = 'hd_note_media_v1';
  const NOTE_MEDIA_DB_VERSION = 2;
  const NOTE_MEDIA_STORE = 'media';
  const NOTE_MEDIA_INBOX_KEY = 'hd:v7:note_media_inbox';
  const QUICK_CANVAS_IMPORT_KEY = 'hd:v7:quick_canvas_import';

  // =========================================================================
  // 1. Home Desk Chunked State Helpers (Self-Contained, Zero Side Effects)
  // =========================================================================

  function loadStateLocal() {
    if (typeof globalThis.loadHomeDeskState === 'function') {
      return globalThis.loadHomeDeskState();
    }
    return new Promise((resolve) => {
      chrome.storage.local.get([STATE_KEY], (head) => {
        if (chrome.runtime && chrome.runtime.lastError) { resolve({}); return; }
        const meta = head ? head[STATE_KEY] : null;
        if (!meta || typeof meta !== 'object') { resolve({}); return; }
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

  async function saveStateLocal(state) {
    if (typeof globalThis.saveHomeDeskState === 'function') {
      return globalThis.saveHomeDeskState(state);
    }
    const json = JSON.stringify(state);
    if (json.length < STATE_CHUNK_SIZE) {
      await chrome.storage.local.set({ [STATE_KEY]: { chunks: 0, inline: json } });
      await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => stateChunkKey(i)));
      return;
    }
    const chunks = Math.ceil(json.length / STATE_CHUNK_SIZE);
    const set = { [STATE_KEY]: { chunks } };
    for (let i = 0; i < chunks; i++) {
      set[stateChunkKey(i)] = json.slice(i * STATE_CHUNK_SIZE, (i + 1) * STATE_CHUNK_SIZE);
    }
    await chrome.storage.local.set(set);
    await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => stateChunkKey(chunks + i)));
  }

  function resolveThemeMeta(settings = {}) {
    if (typeof globalThis.resolveDeskThemeMeta === 'function') {
      return globalThis.resolveDeskThemeMeta(settings);
    }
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

  function isOwnExtensionTabUrl(url) {
    if (typeof url !== 'string') return false;
    const extBase = chrome.runtime.getURL('');
    return url.startsWith(extBase) || url.startsWith('chrome://newtab');
  }

  function isWebStoreUrl(url) {
    if (typeof url !== 'string') return false;
    return /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)(\/|$)/i.test(url);
  }

  function isInjectableTabUrl(url) {
    if (typeof url !== 'string' || isWebStoreUrl(url)) return false;
    if (/^(https?|file):\/\//i.test(url)) return true;
    return isOwnExtensionTabUrl(url);
  }

  // =========================================================================
  // 2. IndexedDB (`hd_note_media_v1`) in Extension Origin
  // =========================================================================

  function openNoteMediaDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(NOTE_MEDIA_DB_NAME, NOTE_MEDIA_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('items')) {
          const s = db.createObjectStore('items', { keyPath: 'id' });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(NOTE_MEDIA_STORE)) {
          const store = db.createObjectStore(NOTE_MEDIA_STORE, { keyPath: 'id' });
          store.createIndex('createdAt', 'createdAt', { unique: false });
          store.createIndex('noteId', 'noteId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function dataUrlToBlob(dataUrl) {
    const res = await fetch(dataUrl);
    return res.blob();
  }

  async function blobToDataUrl(blob) {
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const chunkSize = 0x8000;
    const chunks = [];
    for (let i = 0; i < bytes.length; i += chunkSize) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize)));
    }
    const mime = (blob && blob.type) || 'image/png';
    return `data:${mime};base64,${btoa(chunks.join(''))}`;
  }

  async function putMediaRecord(record) {
    const db = await openNoteMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([NOTE_MEDIA_STORE, 'items', 'blobs'], 'readwrite');
      tx.objectStore(NOTE_MEDIA_STORE).put(record);
      tx.objectStore('items').put({ id: record.id, name: record.sourceTitle || 'screenshot.png', mime: record.mimeType || 'image/png', size: record.size || 0, width: record.width || 0, height: record.height || 0, noteId: record.noteId || '', createdAt: record.createdAt || Date.now() });
      if (record.blob) tx.objectStore('blobs').put({ id: record.id, blob: record.blob });
      tx.oncomplete = () => {
        db.close();
        resolve(record.id);
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB put failed'));
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('IndexedDB transaction aborted'));
      };
    });
  }

  function createId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now().toString(36)}_${rand}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // =========================================================================
  // 3. Retina / 2K Pixel-Accurate Capture & Crop (OffscreenCanvas)
  // =========================================================================

  async function captureAndCropTab(tab, rect, dpr, viewport) {
    let targetTab = tab;
    if (!targetTab || targetTab.windowId == null) {
      const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      targetTab = active;
    }
    if (!targetTab || targetTab.windowId == null) {
      throw new Error('No active tab window');
    }
    if (targetTab.id != null) {
      const [winActive] = await chrome.tabs.query({ active: true, windowId: targetTab.windowId });
      if (winActive && winActive.id != null && winActive.id !== targetTab.id) {
        throw new Error('Active tab changed before capture');
      }
    }
    const fullDataUrl = await chrome.tabs.captureVisibleTab(targetTab.windowId, { format: 'png' });
    if (!fullDataUrl) {
      throw new Error('captureVisibleTab returned empty frame');
    }

    // Fallback to client-side cropping if OffscreenCanvas or createImageBitmap is absent
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap !== 'function') {
      return {
        ok: true,
        needsClientCrop: true,
        dataUrl: fullDataUrl,
        rect,
        dpr,
        viewport,
      };
    }

    const fullBlob = await dataUrlToBlob(fullDataUrl);
    const bitmap = await createImageBitmap(fullBlob);

    try {
      // Compute exact scale from actual captured pixel dimensions vs CSS viewport.
      // Automatically accounts for Retina 2x, Windows 125%/150% DPI, and browser zoom.
      const vw = Math.max(1, Number(viewport?.width) || 0);
      const vh = Math.max(1, Number(viewport?.height) || 0);
      const scaleX = vw > 0 ? bitmap.width / vw : (Number(dpr) || 1);
      const scaleY = vh > 0 ? bitmap.height / vh : (Number(dpr) || 1);

      const sx = Math.max(0, Math.min(bitmap.width - 1, Math.round(rect.x * scaleX)));
      const sy = Math.max(0, Math.min(bitmap.height - 1, Math.round(rect.y * scaleY)));
      const sw = Math.max(1, Math.min(bitmap.width - sx, Math.round(rect.width * scaleX)));
      const sh = Math.max(1, Math.min(bitmap.height - sy, Math.round(rect.height * scaleY)));

      const canvas = new OffscreenCanvas(sw, sh);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, sw, sh);

      const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });
      const croppedDataUrl = await blobToDataUrl(croppedBlob);

      return {
        ok: true,
        needsClientCrop: false,
        dataUrl: croppedDataUrl,
        pixelWidth: sw,
        pixelHeight: sh,
        cssWidth: Math.round(rect.width),
        cssHeight: Math.round(rect.height),
        effectiveDpr: Number(((scaleX + scaleY) / 2).toFixed(2)),
      };
    } finally {
      bitmap.close();
    }
  }

  // =========================================================================
  // 4. Attach Screenshot to Active Note (`hd_note_media_v1` + `nt:state`)
  // =========================================================================

  function findActiveNoteInState(state) {
    if (!state || !Array.isArray(state.pages)) return null;
    const preferredId = state.settings?.activeNoteId || state.activeNoteId || null;

    if (preferredId) {
      for (const page of state.pages) {
        const hit = (page.items || []).find((it) => it && it.type === 'note' && it.id === preferredId);
        if (hit) return { page, note: hit };
      }
    }

    const activePageId = state.activePageId || state.pages[0]?.id;
    const activePage = state.pages.find((p) => p.id === activePageId) || state.pages[0];
    if (activePage) {
      const noteOnActive = (activePage.items || []).find((it) => it && it.type === 'note');
      if (noteOnActive) return { page: activePage, note: noteOnActive };
    }

    for (const page of state.pages) {
      const anyNote = (page.items || []).find((it) => it && it.type === 'note');
      if (anyNote) return { page, note: anyNote };
    }

    return null;
  }

  async function saveScreenshotToActiveNote(payload) {
    const dataUrl = String(payload?.dataUrl || '');
    if (!dataUrl.startsWith('data:image/')) {
      throw new Error('Invalid image payload');
    }

    const blob = await dataUrlToBlob(dataUrl);
    const mediaId = createId('pinmedia');
    const createdAt = Number(payload.createdAt) || Date.now();
    const width = Math.max(1, Number(payload.pixelWidth || payload.width) || 1);
    const height = Math.max(1, Number(payload.pixelHeight || payload.height) || 1);
    const sourceUrl = String(payload.pageUrl || '');
    const sourceTitle = String(payload.pageTitle || '');

    const state = await loadStateLocal();
    const target = findActiveNoteInState(state);
    const noteId = target?.note?.id || 'default_note';

    // 1. Write binary PNG blob to extension-origin IndexedDB (`hd_note_media_v1`)
    await putMediaRecord({
      id: mediaId,
      noteId,
      blob,
      mimeType: 'image/png',
      width,
      height,
      size: blob.size,
      sourceUrl,
      sourceTitle,
      createdAt,
      kind: 'pin_screenshot',
    });

    // 2. Attach reference to active note in Home Desk chunked state (`nt:state`)
    let noteTitle = 'Заметка';
    if (target && target.note) {
      const note = target.note;
      noteTitle = note.title || 'Заметка';
      if (!Array.isArray(note.media)) note.media = [];
      note.media.push({
        id: mediaId,
        mimeType: 'image/png',
        width,
        height,
        sourceUrl,
        sourceTitle,
        createdAt,
      });

      const caption = sourceTitle
        ? escapeHtml(sourceTitle.slice(0, 80))
        : `${width}×${height}`;
      const snippetHtml = `<figure class="hd-note-img" contenteditable="false" draggable="true" data-media-id="${mediaId}" data-layout="full" data-width="240"><img alt="${caption}"></figure>`;
      const prevHtml = String(note.html || '').trim();
      note.html = prevHtml ? `${prevHtml}<br>${snippetHtml}` : snippetHtml;
      note.updatedAt = createdAt;

      await saveStateLocal(state);
    }

    // 2b. Mirror into Notes Vault v7.2 active/pinned note
    if (globalThis.__HD_NOTES_VAULT_BG?.appendToNote) {
      await globalThis.__HD_NOTES_VAULT_BG.appendToNote({
        kind: 'image',
        dataUrl,
        width,
        height,
        sourceUrl,
        sourceTitle,
      }).catch(() => {});
    }

    // 3. Emit inbox signal so open New Tab / Side Panel views hydrate immediately
    const inboxEvent = {
      mediaId,
      noteId,
      noteTitle,
      width,
      height,
      sourceUrl,
      sourceTitle,
      createdAt,
    };
    await chrome.storage.local.set({ [NOTE_MEDIA_INBOX_KEY]: inboxEvent }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'HD_NOTE_MEDIA_ATTACHED', ...inboxEvent }).catch(() => {});

    return {
      ok: true,
      mediaId,
      noteId,
      noteTitle,
      attachedToNote: Boolean(target && target.note),
    };
  }

  // =========================================================================
  // 5. Send Screenshot to Quick Canvas (Sketchpad)
  // =========================================================================

  async function sendScreenshotToSketchpad(payload) {
    const dataUrl = String(payload?.dataUrl || '');
    if (!dataUrl.startsWith('data:image/')) {
      throw new Error('Invalid image payload');
    }

    const blob = await dataUrlToBlob(dataUrl);
    const mediaId = createId('pinsketch');
    const createdAt = Date.now();
    const width = Math.max(1, Number(payload.pixelWidth || payload.width) || 1);
    const height = Math.max(1, Number(payload.pixelHeight || payload.height) || 1);
    const sourceUrl = String(payload.pageUrl || '');
    const sourceTitle = String(payload.pageTitle || '');

    // Store in IndexedDB as well for large images & unified media lookup
    await putMediaRecord({
      id: mediaId,
      noteId: '__quick_canvas__',
      blob,
      mimeType: 'image/png',
      width,
      height,
      size: blob.size,
      sourceUrl,
      sourceTitle,
      createdAt,
      kind: 'quick_canvas_import',
    }).catch(() => {});

    const importPayload = {
      id: mediaId,
      mediaId,
      dataUrl,
      width,
      height,
      sourceUrl,
      sourceTitle,
      ts: createdAt,
    };

    await chrome.storage.local.set({ [QUICK_CANVAS_IMPORT_KEY]: importPayload });

    // Notify any already-open Home Desk page (New Tab / Side Panel)
    let delivered = false;
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'HD_QUICK_CANVAS_IMPORT',
        payload: importPayload,
      });
      if (resp && resp.ok) delivered = true;
    } catch (_) {
      // No extension page currently listening
    }

    // If no Home Desk tab is listening, focus an existing Home Desk tab or open one
    if (!delivered) {
      try {
        const newtabUrl = chrome.runtime.getURL('newtab.html');
        const tabs = await chrome.tabs.query({});
        const existing = (tabs || []).find(
          (t) => t.url && (t.url.startsWith(newtabUrl) || t.url.startsWith('chrome://newtab'))
        );
        if (existing && existing.id != null) {
          await chrome.tabs.update(existing.id, { active: true });
          if (existing.windowId != null) {
            await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
          }
          chrome.tabs.sendMessage(existing.id, {
            type: 'HD_QUICK_CANVAS_IMPORT',
            payload: importPayload,
          }).catch(() => {});
        } else {
          await chrome.tabs.create({ url: `${newtabUrl}#quick-canvas`, active: true });
        }
      } catch (_) {
        // Non-fatal: payload remains ready in chrome.storage.local
      }
    }

    return { ok: true, mediaId };
  }

  // =========================================================================
  // 6. Hotkey Trigger (Alt+S) & Lazy Content Script Injection
  // =========================================================================

  async function getThemeContextForOverlay() {
    const st = await loadStateLocal();
    const settings = st.settings || {};
    const deskTheme = resolveThemeMeta(settings);
    const accent =
      typeof settings.customAccent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.customAccent)
        ? settings.customAccent
        : (typeof settings.accent === 'string' && /^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent : '');
    return {
      theme: deskTheme.theme,
      styleId: deskTheme.styleId,
      palette: deskTheme.palette,
      accent,
    };
  }

  let pinNoticeWinId = null;

  async function notifyPinScreenshotError(reason) {
    try {
      if (pinNoticeWinId != null) {
        await chrome.windows.remove(pinNoticeWinId).catch(() => {});
        pinNoticeWinId = null;
      }
      const w = 400;
      const h = 112;
      let left = 240;
      let top = 48;
      try {
        const refWin = await chrome.windows.getLastFocused();
        if (refWin && typeof refWin.left === 'number' && typeof refWin.width === 'number') {
          left = Math.max(0, Math.round(refWin.left + (refWin.width - w) / 2));
          top = Math.max(0, Math.round((refWin.top || 0) + 56));
        }
      } catch (_) {}
      const url = chrome.runtime.getURL(`pin_notice.html?reason=${encodeURIComponent(String(reason || 'restricted_page'))}`);
      const created = await chrome.windows.create({
        url,
        type: 'popup',
        width: w,
        height: h,
        left,
        top,
        focused: true,
      });
      pinNoticeWinId = created?.id ?? null;
    } catch (_) {}
  }

  async function triggerPinScreenshotOnActiveTab(explicitTab) {
    try {
      const tab = explicitTab || (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
      if (!tab || tab.id == null || !isInjectableTabUrl(tab.url)) {
        return { ok: false, reason: 'restricted_page' };
      }

      const themeCtx = await getThemeContextForOverlay();
      const startMsg = { type: 'HD_PIN_START_SELECT', themeCtx };

      try {
        const res = await chrome.tabs.sendMessage(tab.id, startMsg);
        if (res && res.handled) return { ok: true };
      } catch (_) {}
      if (!/^(https?|file):\/\//i.test(tab.url || '')) {
        return { ok: false, reason: 'inject_failed' };
      }
      // Lazy-inject overlay script on demand (zero load-time cost on unused tabs)
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['js/overlay_theme_kit.js', 'js/sfx_engine.js', OVERLAY_SCRIPT_PATH],
      });
      await chrome.tabs.sendMessage(tab.id, startMsg);
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err?.message || 'inject_failed' };
    }
  }

  // Expose helper for programmatic calls from background.js / menus / launcher
  globalThis.triggerPinScreenshotOnActiveTab = triggerPinScreenshotOnActiveTab;
  globalThis.notifyPinScreenshotError = notifyPinScreenshotError;

  // Listen to overlay runtime messages
  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'HD_PIN_TRIGGER') {
        triggerPinScreenshotOnActiveTab(sender?.tab)
          .then((result) => {
            if (!result?.ok && !msg.clientHandlesToast && sender?.tab?.id != null) {
              chrome.tabs.sendMessage(sender.tab.id, {
                type: 'HD_PIN_SHOW_ERROR',
                reason: result?.reason || 'trigger_failed',
              }).catch(() => {});
            }
            sendResponse(result);
          })
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'trigger_failed' }));
        return true;
      }

      if (msg.type === 'HD_PIN_CAPTURE_REGION') {
        captureAndCropTab(sender?.tab, msg.rect, msg.dpr, msg.viewport)
          .then(sendResponse)
          .catch((err) => {
            const raw = String(err?.message || '');
            const friendly = /activeTab/i.test(raw)
              ? 'На «Новой вкладке» Chrome требует активации через chrome://extensions/shortcuts (Alt+S). На обычных сайтах скриншот работает сразу.'
              : (raw || 'capture_failed');
            sendResponse({ ok: false, error: friendly });
          });
        return true;
      }

      if (msg.type === 'HD_PIN_SAVE_TO_NOTE') {
        saveScreenshotToActiveNote(msg)
          .then(sendResponse)
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'note_save_failed' }));
        return true;
      }

      if (msg.type === 'HD_PIN_SEND_TO_SKETCHPAD') {
        sendScreenshotToSketchpad(msg)
          .then(sendResponse)
          .catch((err) => sendResponse({ ok: false, error: err?.message || 'sketchpad_failed' }));
        return true;
      }

      return false;
    });
  }
})();
