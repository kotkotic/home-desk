// =========================================================================
// Home Desk v7.2 — Unified Notes Vault Service Worker Engine (`hd_notes_vault_v1`)
// Loaded in background.js via importScripts('notes_vault_bg.js').
// Single source of truth for Board Note widget, Alt+N overlay, Notes Studio,
// Clipboard "В заметку", and Pin Screenshot "В заметку".
// =========================================================================
(() => {
  'use strict';
  if (globalThis.__HD_NOTES_VAULT_BG_INSTALLED) return;
  globalThis.__HD_NOTES_VAULT_BG_INSTALLED = true;

  const DB_NAME = 'hd_notes_vault_v1';
  const DB_VERSION = 1;
  const LEGACY_MEDIA_DB = 'hd_note_media_v1';
  const REV_KEY = 'hd:v7:notes_vault_rev';
  const ACTIVE_NOTE_KEY = 'hd:v7:active_vault_note_id';
  const DEFAULT_FOLDER_ID = 'inbox';

  let dbPromise = null;
  let bootstrapPromise = null;

  function openVaultDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains('folders')) {
          const f = db.createObjectStore('folders', { keyPath: 'id' });
          f.createIndex('order', 'order', { unique: false });
        }
        if (!db.objectStoreNames.contains('notes')) {
          const n = db.createObjectStore('notes', { keyPath: 'id' });
          n.createIndex('folderId', 'folderId', { unique: false });
          n.createIndex('pinnedHost', 'pinnedHost', { unique: false });
          n.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains('assets')) {
          const a = db.createObjectStore('assets', { keyPath: 'id' });
          a.createIndex('noteId', 'noteId', { unique: false });
          a.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => { try { db.close(); } catch (_) {} dbPromise = null; };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error || new Error('Failed to open hd_notes_vault_v1'));
      };
    });
    return dbPromise;
  }

  function reqP(req) {
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }

  function txP(tx) {
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error || new Error('Transaction aborted'));
    });
  }

  function makeId(prefix = 'nv') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function normHost(raw) {
    return String(raw || '').trim().toLowerCase().replace(/^www\./, '');
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function stripHtmlToText(html) {
    return String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(div|p|li|h[1-6]|blockquote|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function dataUrlToBlob(dataUrl, fallbackMime = 'image/png') {
    const str = String(dataUrl || '');
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(str);
    if (!m) throw new Error('Invalid data URL');
    const mime = m[1] || fallbackMime;
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onloadend = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error || new Error('FileReader failed'));
      fr.readAsDataURL(blob);
    });
  }

  async function bumpRev(noteId = '', kind = 'update') {
    try {
      await chrome.storage.local.set({ [REV_KEY]: { ts: Date.now(), noteId, kind } });
    } catch (_) {}
  }

  async function getActiveNoteId() {
    try {
      const r = await chrome.storage.local.get(ACTIVE_NOTE_KEY);
      return r?.[ACTIVE_NOTE_KEY] || '';
    } catch (_) {
      return '';
    }
  }

  async function setActiveNoteId(id) {
    if (!id) return;
    try {
      await chrome.storage.local.set({ [ACTIVE_NOTE_KEY]: id });
    } catch (_) {}
  }

  async function ensureVaultBootstrapped() {
    if (bootstrapPromise) return bootstrapPromise;
    bootstrapPromise = (async () => {
      const db = await openVaultDb();
      const tx = db.transaction(['folders', 'notes'], 'readonly');
      const [folders, notes] = await Promise.all([
        reqP(tx.objectStore('folders').getAll()),
        reqP(tx.objectStore('notes').getAll()),
      ]);
      const now = Date.now();
      const needInbox = !folders.some((f) => f && f.id === DEFAULT_FOLDER_ID);
      const needMigrate = notes.length === 0;

      if (!needInbox && !needMigrate) return;

      const migratedNotes = [];
      let state = null;
      let stateDirty = false;
      if (needMigrate && typeof globalThis.__HD_LOAD_HOME_DESK_STATE === 'function') {
        try {
          state = await globalThis.__HD_LOAD_HOME_DESK_STATE();
          for (const page of (state?.pages || [])) {
            for (const it of (page?.items || [])) {
              if (!it || it.type !== 'note') continue;
              const nid = it.vaultNoteId || makeId('note');
              it.vaultNoteId = nid;
              stateDirty = true;
              const html = String(it.html || '');
              const md = String(it.text || stripHtmlToText(html));
              migratedNotes.push({
                id: nid,
                folderId: DEFAULT_FOLDER_ID,
                title: String(it.label || 'Заметка').trim() || 'Заметка',
                html: html || (md ? escHtml(md).replace(/\n/g, '<br>') : ''),
                markdown: md,
                pinnedHost: '',
                pinnedUrl: '',
                pinned: false,
                createdAt: now,
                updatedAt: Number(it.updatedAt) || now,
              });
            }
          }
        } catch (_) {}
      }

      if (needMigrate && migratedNotes.length === 0) {
        migratedNotes.push({
          id: 'note_default',
          folderId: DEFAULT_FOLDER_ID,
          title: 'Быстрая заметка',
          html: '',
          markdown: '',
          pinnedHost: '',
          pinnedUrl: '',
          pinned: false,
          createdAt: now,
          updatedAt: now,
        });
      }

      const wtx = db.transaction(['folders', 'notes'], 'readwrite');
      if (needInbox) {
        wtx.objectStore('folders').put({
          id: DEFAULT_FOLDER_ID,
          name: 'Все заметки',
          parentId: null,
          order: 0,
          createdAt: now,
          updatedAt: now,
        });
      }
      for (const n of migratedNotes) {
        wtx.objectStore('notes').put(n);
      }
      await txP(wtx);

      if (stateDirty && state && typeof globalThis.__HD_SAVE_HOME_DESK_STATE === 'function') {
        await globalThis.__HD_SAVE_HOME_DESK_STATE(state).catch(() => {});
      }
      if (migratedNotes.length) {
        const curActive = await getActiveNoteId();
        if (!curActive) await setActiveNoteId(migratedNotes[0].id);
      }
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
    return bootstrapPromise;
  }

  async function listVault() {
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const tx = db.transaction(['folders', 'notes'], 'readonly');
    const [folders, notes, activeNoteId] = await Promise.all([
      reqP(tx.objectStore('folders').getAll()),
      reqP(tx.objectStore('notes').getAll()),
      getActiveNoteId(),
    ]);
    folders.sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0));
    notes.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
    return { ok: true, folders, notes, activeNoteId };
  }

  async function resolveNote({ id = '', host = '', preferHost = false } = {}) {
    const { folders, notes, activeNoteId } = await listVault();
    const nh = normHost(host);
    let note = null;
    let matchedByHost = false;

    if (preferHost && nh) {
      note = notes.find((n) => normHost(n.pinnedHost) === nh) || null;
      if (note) matchedByHost = true;
    }
    if (!note && id) {
      note = notes.find((n) => n.id === id) || null;
    }
    if (!note && nh) {
      note = notes.find((n) => normHost(n.pinnedHost) === nh) || null;
      if (note) matchedByHost = true;
    }
    if (!note && activeNoteId) {
      note = notes.find((n) => n.id === activeNoteId) || null;
    }
    if (!note) {
      note = notes[0] || null;
    }
    return { ok: true, note, notes, folders, matchedByHost, activeNoteId: note?.id || activeNoteId };
  }

  async function syncNoteToHomeDeskState(note) {
    if (!note || typeof globalThis.__HD_LOAD_HOME_DESK_STATE !== 'function' || typeof globalThis.__HD_SAVE_HOME_DESK_STATE !== 'function') return;
    try {
      const state = await globalThis.__HD_LOAD_HOME_DESK_STATE();
      if (!state || !Array.isArray(state.pages)) return;
      let changed = false;
      for (const page of state.pages) {
        for (const it of (page?.items || [])) {
          if (it && it.type === 'note' && it.vaultNoteId === note.id) {
            it.label = note.title || it.label || 'Заметка';
            it.html = note.html || '';
            it.text = note.markdown || stripHtmlToText(note.html);
            it.updatedAt = note.updatedAt;
            changed = true;
          }
        }
      }
      if (changed) await globalThis.__HD_SAVE_HOME_DESK_STATE(state);
    } catch (_) {}
  }

  async function saveNote(patch = {}) {
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const id = String(patch.id || makeId('note'));
    const tx = db.transaction(['notes'], 'readwrite');
    const store = tx.objectStore('notes');
    const existing = await reqP(store.get(id));
    const now = Date.now();
    const html = patch.html !== undefined ? String(patch.html) : (existing?.html || '');
    const markdown = patch.markdown !== undefined ? String(patch.markdown) : (existing?.markdown || stripHtmlToText(html));
    const next = {
      id,
      folderId: patch.folderId || existing?.folderId || DEFAULT_FOLDER_ID,
      title: patch.title !== undefined ? (String(patch.title).trim() || 'Без названия') : (existing?.title || 'Заметка'),
      html,
      markdown,
      pinnedHost: patch.pinnedHost !== undefined ? normHost(patch.pinnedHost) : (existing?.pinnedHost || ''),
      pinnedUrl: patch.pinnedUrl !== undefined ? String(patch.pinnedUrl || '') : (existing?.pinnedUrl || ''),
      pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : Boolean(existing?.pinned),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    store.put(next);
    await txP(tx);
    if (patch.setActive !== false) await setActiveNoteId(next.id);
    await syncNoteToHomeDeskState(next);
    await bumpRev(next.id, 'note_save');
    return { ok: true, note: next };
  }

  async function createNote(opts = {}) {
    const id = makeId('note');
    return saveNote({
      id,
      folderId: opts.folderId || DEFAULT_FOLDER_ID,
      title: opts.title || 'Новая заметка',
      html: opts.html || '',
      markdown: opts.markdown || '',
      pinnedHost: opts.pinnedHost || '',
      pinnedUrl: opts.pinnedUrl || '',
      setActive: opts.setActive !== false,
    });
  }

  async function deleteNote(id) {
    if (!id) return { ok: false };
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const tx = db.transaction(['notes', 'assets'], 'readwrite');
    tx.objectStore('notes').delete(id);
    try {
      const idx = tx.objectStore('assets').index('noteId');
      const assets = await reqP(idx.getAllKeys(id));
      for (const k of (assets || [])) tx.objectStore('assets').delete(k);
    } catch (_) {}
    await txP(tx);
    await bumpRev(id, 'note_delete');
    return { ok: true };
  }

  async function pinHostToNote(noteId, host, url = '', pin = true) {
    await ensureVaultBootstrapped();
    const nh = normHost(host);
    if (!noteId || (!nh && pin)) return { ok: false };
    const db = await openVaultDb();
    const tx = db.transaction(['notes'], 'readwrite');
    const store = tx.objectStore('notes');
    const all = await reqP(store.getAll());
    let target = null;
    for (const n of all) {
      if (pin && n.id !== noteId && normHost(n.pinnedHost) === nh) {
        n.pinnedHost = '';
        n.pinnedUrl = '';
        store.put(n);
      }
      if (n.id === noteId) {
        n.pinnedHost = pin ? nh : '';
        n.pinnedUrl = pin ? String(url || '') : '';
        n.updatedAt = Date.now();
        store.put(n);
        target = n;
      }
    }
    await txP(tx);
    await bumpRev(noteId, 'pin_host');
    return { ok: Boolean(target), note: target };
  }

  async function getLegacyAsset(id) {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(LEGACY_MEDIA_DB, 2);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' });
        };
        req.onsuccess = async () => {
          const db = req.result;
          try {
            const names = Array.from(db.objectStoreNames);
            const tx = db.transaction(names.filter((n) => ['items', 'blobs', 'media'].includes(n)), 'readonly');
            const meta = names.includes('items') ? await reqP(tx.objectStore('items').get(id)).catch(() => null) : null;
            const blobRec = names.includes('blobs') ? await reqP(tx.objectStore('blobs').get(id)).catch(() => null) : null;
            const mediaRec = names.includes('media') ? await reqP(tx.objectStore('media').get(id)).catch(() => null) : null;
            const blob = blobRec?.blob || mediaRec?.blob || null;
            db.close();
            if (!blob) { resolve(null); return; }
            const dataUrl = await blobToDataUrl(blob);
            resolve({
              id,
              kind: 'image',
              mime: meta?.mime || mediaRec?.mimeType || blob.type || 'image/png',
              name: meta?.name || mediaRec?.sourceTitle || 'image.png',
              width: meta?.width || mediaRec?.width || 0,
              height: meta?.height || mediaRec?.height || 0,
              dataUrl,
            });
          } catch (_) {
            try { db.close(); } catch (__) {}
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function putAsset(msg) {
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const id = msg.id || makeId(msg.kind === 'sketch' ? 'sketch' : 'nva');
    const blob = msg.dataUrl ? dataUrlToBlob(msg.dataUrl, msg.mime || 'image/png') : null;
    const rec = {
      id,
      noteId: String(msg.noteId || ''),
      kind: msg.kind === 'sketch' ? 'sketch' : 'image',
      mime: msg.mime || blob?.type || 'image/png',
      name: String(msg.name || (msg.kind === 'sketch' ? 'sketch.png' : 'image.png')).slice(0, 140),
      width: Number(msg.width) || 0,
      height: Number(msg.height) || 0,
      size: blob ? blob.size : 0,
      blob,
      sketchData: msg.sketchData || null,
      createdAt: Date.now(),
    };
    const tx = db.transaction(['assets'], 'readwrite');
    tx.objectStore('assets').put(rec);
    await txP(tx);
    await bumpRev(rec.noteId, 'asset_put');
    const { blob: _b, ...meta } = rec;
    return { ok: true, meta };
  }

  async function getAsset(id) {
    if (!id) return { ok: false };
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const tx = db.transaction(['assets'], 'readonly');
    const rec = await reqP(tx.objectStore('assets').get(id));
    if (rec) {
      const dataUrl = rec.blob ? await blobToDataUrl(rec.blob) : '';
      const { blob: _b, ...meta } = rec;
      return { ok: true, dataUrl, meta, sketchData: rec.sketchData || null };
    }
    const legacy = await getLegacyAsset(id);
    if (legacy) {
      return { ok: true, dataUrl: legacy.dataUrl, meta: legacy, sketchData: null };
    }
    return { ok: false };
  }

  async function deleteAsset(id) {
    if (!id) return { ok: false };
    await ensureVaultBootstrapped();
    const db = await openVaultDb();
    const tx = db.transaction(['assets'], 'readwrite');
    tx.objectStore('assets').delete(id);
    await txP(tx);
    return { ok: true };
  }

  async function appendToNote(msg = {}) {
    const resolved = await resolveNote({ id: msg.noteId || '', host: msg.host || '' });
    let note = resolved.note;
    if (!note) {
      const created = await createNote({ title: 'Быстрая заметка' });
      note = created.note;
    }

    let snippetHtml = '';
    let snippetMd = '';
    let assetId = '';

    if (msg.kind === 'image' && (msg.dataUrl || msg.mediaId)) {
      if (msg.dataUrl) {
        const saved = await putAsset({
          noteId: note.id,
          kind: 'image',
          name: msg.sourceTitle ? `${msg.sourceTitle.slice(0, 50)}.png` : 'screenshot.png',
          mime: msg.mime || 'image/png',
          width: msg.width || 0,
          height: msg.height || 0,
          dataUrl: msg.dataUrl,
        });
        assetId = saved.meta.id;
      } else if (msg.mediaId) {
        const existing = await getAsset(msg.mediaId);
        if (existing.ok && existing.dataUrl) {
          const saved = await putAsset({
            noteId: note.id,
            kind: 'image',
            name: existing.meta?.name || 'image.png',
            mime: existing.meta?.mime || 'image/png',
            width: existing.meta?.width || msg.width || 0,
            height: existing.meta?.height || msg.height || 0,
            dataUrl: existing.dataUrl,
          });
          assetId = saved.meta.id;
        } else {
          assetId = msg.mediaId;
        }
      }
      const cap = escHtml(msg.sourceTitle ? msg.sourceTitle.slice(0, 80) : '');
      snippetHtml = `<figure class="hd-note-img" data-hd-media-id="${escHtml(assetId)}" data-align="full" contenteditable="false"><img data-hd-media-id="${escHtml(assetId)}" alt="${cap}" />${cap ? `<figcaption>${cap}</figcaption>` : ''}</figure>`;
      snippetMd = `![${msg.sourceTitle || 'image'}](hd-media://${assetId})`;
    } else {
      const txt = String(msg.text || '').trim();
      if (!txt) return { ok: false, error: 'empty' };
      const src = msg.sourceUrl ? `\n— ${msg.sourceTitle ? `${msg.sourceTitle} (${msg.sourceUrl})` : msg.sourceUrl}` : '';
      snippetHtml = `<div>${escHtml(txt).replace(/\n/g, '<br>')}${src ? `<div style="font-size:11px;opacity:.68">${escHtml(src.trim())}</div>` : ''}</div>`;
      snippetMd = `${txt}${src}`;
    }

    const prevHtml = String(note.html || '').trim();
    const prevMd = String(note.markdown || '').trim();
    const updated = await saveNote({
      id: note.id,
      html: prevHtml ? `${prevHtml}<br>${snippetHtml}` : snippetHtml,
      markdown: prevMd ? `${prevMd}\n\n${snippetMd}` : snippetMd,
      setActive: true,
    });
    return { ok: true, noteId: updated.note.id, noteTitle: updated.note.title, assetId };
  }

  async function openNotesStudioTab(noteId = '') {
    const base = chrome.runtime.getURL('newtab.html');
    const hash = noteId ? `#notes-studio=${encodeURIComponent(noteId)}` : '#notes-studio';
    try {
      const tabs = await chrome.tabs.query({});
      const existing = (tabs || []).find((t) => t.url && (t.url.startsWith(base) || t.url.startsWith('chrome://newtab')));
      if (existing && existing.id != null) {
        await chrome.tabs.update(existing.id, { active: true });
        if (existing.windowId != null) await chrome.windows.update(existing.windowId, { focused: true }).catch(() => {});
        await chrome.tabs.sendMessage(existing.id, { type: 'HD_VAULT_OPEN_STUDIO_LOCAL', noteId }).catch(() => {});
        return { ok: true, reused: true };
      }
      await chrome.tabs.create({ url: `${base}${hash}`, active: true });
      return { ok: true, reused: false };
    } catch (err) {
      return { ok: false, error: err?.message || 'open_failed' };
    }
  }

  globalThis.__HD_NOTES_VAULT_BG = {
    appendToNote,
    saveNote,
    resolveNote,
    putAsset,
    getAsset,
  };

  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('HD_VAULT_')) return false;
      (async () => {
        if (msg.type === 'HD_VAULT_LIST') return listVault();
        if (msg.type === 'HD_VAULT_GET_NOTE') return resolveNote({ id: msg.id, host: msg.host, preferHost: Boolean(msg.preferHost) });
        if (msg.type === 'HD_VAULT_CREATE_NOTE') return createNote(msg);
        if (msg.type === 'HD_VAULT_SAVE_NOTE') return saveNote(msg);
        if (msg.type === 'HD_VAULT_DELETE_NOTE') return deleteNote(msg.id);
        if (msg.type === 'HD_VAULT_PIN_HOST') return pinHostToNote(msg.id, msg.host, msg.url, msg.pin !== false);
        if (msg.type === 'HD_VAULT_PUT_ASSET') return putAsset(msg);
        if (msg.type === 'HD_VAULT_GET_ASSET') return getAsset(msg.id);
        if (msg.type === 'HD_VAULT_DELETE_ASSET') return deleteAsset(msg.id);
        if (msg.type === 'HD_VAULT_APPEND_TO_NOTE') return appendToNote(msg);
        if (msg.type === 'HD_VAULT_OPEN_STUDIO') return openNotesStudioTab(msg.noteId || '');
        if (msg.type === 'HD_VAULT_CREATE_FOLDER') {
          await ensureVaultBootstrapped();
          const db = await openVaultDb();
          const now = Date.now();
          const folder = { id: makeId('fld'), name: String(msg.name || 'Новая папка').trim() || 'Новая папка', parentId: msg.parentId || null, order: now, createdAt: now, updatedAt: now };
          const tx = db.transaction(['folders'], 'readwrite');
          tx.objectStore('folders').put(folder);
          await txP(tx);
          await bumpRev('', 'folder_create');
          return { ok: true, folder };
        }
        return { ok: false, error: 'unknown_vault_action' };
      })()
        .then(sendResponse)
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'vault_error' }));
      return true;
    });
  }
})();
