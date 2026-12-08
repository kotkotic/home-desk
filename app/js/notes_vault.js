// =========================================================================
// Home Desk v7.2 — Unified Notes Vault ES Module (`hd_notes_vault_v1`)
// Shared IndexedDB engine for Board Note widget, Notes Studio, and ZIP export.
// =========================================================================

const DB_NAME = 'hd_notes_vault_v1';
const DB_VERSION = 1;
const LEGACY_MEDIA_DB = 'hd_note_media_v1';
export const NOTES_VAULT_REV_KEY = 'hd:v7:notes_vault_rev';
export const ACTIVE_VAULT_NOTE_KEY = 'hd:v7:active_vault_note_id';
export const DEFAULT_FOLDER_ID = 'inbox';

let dbPromise = null;
const objectUrlCache = new Map();

function hasChrome() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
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
    tx.onabort = () => rej(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

export function makeVaultId(prefix = 'nv') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeVaultHost(raw) {
  return String(raw || '').trim().toLowerCase().replace(/^www\./, '');
}

export function stripHtmlToText(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(div|p|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function openVaultDb() {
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
      reject(req.error || new Error('Не удалось открыть hd_notes_vault_v1'));
    };
  });
  return dbPromise;
}

async function bumpRev(noteId = '', kind = 'update') {
  if (!hasChrome()) return;
  try {
    await chrome.storage.local.set({ [NOTES_VAULT_REV_KEY]: { ts: Date.now(), noteId, kind } });
  } catch (_) {}
}

export async function getActiveVaultNoteId() {
  if (!hasChrome()) return '';
  try {
    const r = await chrome.storage.local.get(ACTIVE_VAULT_NOTE_KEY);
    return r?.[ACTIVE_VAULT_NOTE_KEY] || '';
  } catch (_) {
    return '';
  }
}

export async function setActiveVaultNoteId(id) {
  if (!id || !hasChrome()) return;
  try {
    await chrome.storage.local.set({ [ACTIVE_VAULT_NOTE_KEY]: id });
  } catch (_) {}
}

export async function ensureDefaultFolderAndSeed(boardNotes = []) {
  const db = await openVaultDb();
  const tx = db.transaction(['folders', 'notes'], 'readonly');
  const [folders, notes] = await Promise.all([
    reqP(tx.objectStore('folders').getAll()),
    reqP(tx.objectStore('notes').getAll()),
  ]);
  const now = Date.now();
  const needInbox = !folders.some((f) => f && f.id === DEFAULT_FOLDER_ID);
  const needSeed = notes.length === 0;
  if (!needInbox && !needSeed) return { seeded: false };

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
  if (needSeed) {
    if (Array.isArray(boardNotes) && boardNotes.length) {
      for (const it of boardNotes) {
        if (!it) continue;
        const id = it.vaultNoteId || makeVaultId('note');
        it.vaultNoteId = id;
        wtx.objectStore('notes').put({
          id,
          folderId: DEFAULT_FOLDER_ID,
          title: String(it.label || 'Заметка').trim() || 'Заметка',
          html: String(it.html || ''),
          markdown: String(it.text || stripHtmlToText(it.html)),
          pinnedHost: '',
          pinnedUrl: '',
          pinned: false,
          createdAt: now,
          updatedAt: Number(it.updatedAt) || now,
        });
      }
    } else {
      wtx.objectStore('notes').put({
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
  }
  await txP(wtx);
  return { seeded: true };
}

export async function listVault() {
  const db = await openVaultDb();
  await ensureDefaultFolderAndSeed();
  const tx = db.transaction(['folders', 'notes'], 'readonly');
  const [folders, notes, activeNoteId] = await Promise.all([
    reqP(tx.objectStore('folders').getAll()),
    reqP(tx.objectStore('notes').getAll()),
    getActiveVaultNoteId(),
  ]);
  folders.sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0));
  notes.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  return { folders, notes, activeNoteId };
}

export async function getVaultNote(id) {
  if (!id) return null;
  const db = await openVaultDb();
  const tx = db.transaction(['notes'], 'readonly');
  return (await reqP(tx.objectStore('notes').get(id))) || null;
}

export async function saveVaultNote(patch = {}) {
  const db = await openVaultDb();
  await ensureDefaultFolderAndSeed();
  const id = String(patch.id || makeVaultId('note'));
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
    pinnedHost: patch.pinnedHost !== undefined ? normalizeVaultHost(patch.pinnedHost) : (existing?.pinnedHost || ''),
    pinnedUrl: patch.pinnedUrl !== undefined ? String(patch.pinnedUrl || '') : (existing?.pinnedUrl || ''),
    pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : Boolean(existing?.pinned),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  store.put(next);
  await txP(tx);
  if (patch.setActive !== false) await setActiveVaultNoteId(next.id);
  if (!patch.silent) await bumpRev(next.id, 'note_save');
  return next;
}

export async function createVaultNote(opts = {}) {
  return saveVaultNote({
    id: makeVaultId('note'),
    folderId: opts.folderId || DEFAULT_FOLDER_ID,
    title: opts.title || 'Новая заметка',
    html: opts.html || '',
    markdown: opts.markdown || '',
    pinnedHost: opts.pinnedHost || '',
    pinnedUrl: opts.pinnedUrl || '',
    setActive: opts.setActive !== false,
  });
}

export async function deleteVaultNote(id) {
  if (!id) return;
  const db = await openVaultDb();
  const tx = db.transaction(['notes', 'assets'], 'readwrite');
  tx.objectStore('notes').delete(id);
  try {
    const keys = await reqP(tx.objectStore('assets').index('noteId').getAllKeys(id));
    for (const k of (keys || [])) tx.objectStore('assets').delete(k);
  } catch (_) {}
  await txP(tx);
  await bumpRev(id, 'note_delete');
}

export async function createVaultFolder(name, parentId = null) {
  const db = await openVaultDb();
  const now = Date.now();
  const folder = {
    id: makeVaultId('fld'),
    name: String(name || 'Новая папка').trim() || 'Новая папка',
    parentId,
    order: now,
    createdAt: now,
    updatedAt: now,
  };
  const tx = db.transaction(['folders'], 'readwrite');
  tx.objectStore('folders').put(folder);
  await txP(tx);
  await bumpRev('', 'folder_create');
  return folder;
}

export async function renameVaultFolder(id, name) {
  if (!id) return null;
  const db = await openVaultDb();
  const tx = db.transaction(['folders'], 'readwrite');
  const store = tx.objectStore('folders');
  const f = await reqP(store.get(id));
  if (!f) return null;
  f.name = String(name || f.name).trim() || f.name;
  f.updatedAt = Date.now();
  store.put(f);
  await txP(tx);
  await bumpRev('', 'folder_rename');
  return f;
}

export async function deleteVaultFolder(id) {
  if (!id || id === DEFAULT_FOLDER_ID) return;
  const db = await openVaultDb();
  const tx = db.transaction(['folders', 'notes'], 'readwrite');
  tx.objectStore('folders').delete(id);
  const notes = await reqP(tx.objectStore('notes').index('folderId').getAll(id));
  for (const n of (notes || [])) {
    n.folderId = DEFAULT_FOLDER_ID;
    n.updatedAt = Date.now();
    tx.objectStore('notes').put(n);
  }
  await txP(tx);
  await bumpRev('', 'folder_delete');
}

export async function putVaultAsset({ id, noteId = '', kind = 'image', blob = null, mime = 'image/png', name = 'image.png', width = 0, height = 0, sketchData = null }) {
  const db = await openVaultDb();
  const assetId = id || makeVaultId(kind === 'sketch' ? 'sketch' : 'nva');
  const rec = {
    id: assetId,
    noteId: String(noteId || ''),
    kind: kind === 'sketch' ? 'sketch' : 'image',
    mime: mime || blob?.type || 'image/png',
    name: String(name || 'image.png').slice(0, 140),
    width: Number(width) || 0,
    height: Number(height) || 0,
    size: blob ? blob.size : 0,
    blob: blob || null,
    sketchData: sketchData || null,
    createdAt: Date.now(),
  };
  const tx = db.transaction(['assets'], 'readwrite');
  tx.objectStore('assets').put(rec);
  await txP(tx);
  if (rec.blob) {
    const old = objectUrlCache.get(assetId);
    if (old) URL.revokeObjectURL(old);
    objectUrlCache.set(assetId, URL.createObjectURL(rec.blob));
  }
  await bumpRev(rec.noteId, 'asset_put');
  return rec;
}

async function getLegacyMediaBlob(id) {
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
          const blobRec = names.includes('blobs') ? await reqP(tx.objectStore('blobs').get(id)).catch(() => null) : null;
          const mediaRec = names.includes('media') ? await reqP(tx.objectStore('media').get(id)).catch(() => null) : null;
          const metaRec = names.includes('items') ? await reqP(tx.objectStore('items').get(id)).catch(() => null) : null;
          db.close();
          const blob = blobRec?.blob || mediaRec?.blob || null;
          if (!blob) { resolve(null); return; }
          resolve({ id, kind: 'image', mime: metaRec?.mime || mediaRec?.mimeType || blob.type || 'image/png', name: metaRec?.name || 'image.png', blob });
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

export async function getVaultAsset(id) {
  if (!id) return null;
  const db = await openVaultDb();
  const tx = db.transaction(['assets'], 'readonly');
  const rec = await reqP(tx.objectStore('assets').get(id));
  if (rec) return rec;
  return getLegacyMediaBlob(id);
}

export async function resolveVaultAssetUrl(id) {
  if (!id) return '';
  if (objectUrlCache.has(id)) return objectUrlCache.get(id);
  const rec = await getVaultAsset(id);
  if (!rec || !rec.blob) return '';
  const url = URL.createObjectURL(rec.blob);
  objectUrlCache.set(id, url);
  return url;
}

export async function deleteVaultAsset(id) {
  if (!id) return;
  const old = objectUrlCache.get(id);
  if (old) { URL.revokeObjectURL(old); objectUrlCache.delete(id); }
  const db = await openVaultDb();
  const tx = db.transaction(['assets'], 'readwrite');
  tx.objectStore('assets').delete(id);
  await txP(tx);
}

// =========================================================================
// HTML -> Obsidian Markdown + Pure-JS STORE ZIP Export (CRC-32)
// =========================================================================

export function htmlToObsidianMarkdown(html, assetNameMap = new Map()) {
  const root = document.createElement('div');
  root.innerHTML = String(html || '');

  const walk = (node) => {
    if (!node) return '';
    if (node.nodeType === 3) return node.nodeValue || '';
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();

    if (tag === 'figure' && (node.dataset.hdMediaId || node.querySelector('img[data-hd-media-id]'))) {
      const id = node.dataset.hdMediaId || node.querySelector('img[data-hd-media-id]')?.dataset?.hdMediaId || '';
      const fname = assetNameMap.get(id) || `${id || 'image'}.png`;
      return `\n![[${fname}]]\n`;
    }
    if (tag === 'img') {
      const id = node.dataset.hdMediaId || '';
      if (id) {
        const fname = assetNameMap.get(id) || `${id}.png`;
        return `![[${fname}]]`;
      }
      return `![${node.alt || ''}](${node.src || ''})`;
    }
    if (node.classList?.contains('note-inline-chk')) {
      const done = node.dataset.done === '1' || node.classList.contains('is-done');
      const txt = (node.querySelector('.note-ichk-txt')?.textContent || '').trim();
      return `\n- [${done ? 'x' : ' '}] ${txt}\n`;
    }
    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const level = tag === 'h1' ? '#' : (tag === 'h2' ? '##' : '###');
      return `\n${level} ${Array.from(node.childNodes).map(walk).join('').trim()}\n`;
    }
    if (tag === 'blockquote') {
      const inner = Array.from(node.childNodes).map(walk).join('').trim().split('\n').map((l) => `> ${l}`).join('\n');
      return `\n${inner}\n`;
    }
    if (tag === 'pre') {
      return `\n\`\`\`\n${node.textContent || ''}\n\`\`\`\n`;
    }
    if (tag === 'code') {
      return `\`${node.textContent || ''}\``;
    }
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr')).map((tr) => (
        '| ' + Array.from(tr.children).map((c) => (c.textContent || '').trim().replace(/\|/g, '\\|')).join(' | ') + ' |'
      ));
      if (rows.length >= 1) {
        const cols = Math.max(1, node.querySelector('tr')?.children?.length || 1);
        const sep = '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |';
        rows.splice(1, 0, sep);
      }
      return `\n${rows.join('\n')}\n`;
    }
    if (tag === 'br') return '\n';
    if (tag === 'b' || tag === 'strong') return `**${Array.from(node.childNodes).map(walk).join('')}**`;
    if (tag === 'i' || tag === 'em') return `*${Array.from(node.childNodes).map(walk).join('')}*`;
    if (tag === 'a') return `[${node.textContent || node.href}](${node.getAttribute('href') || ''})`;

    const content = Array.from(node.childNodes).map(walk).join('');
    if (tag === 'div' || tag === 'p' || tag === 'li') return `${content}\n`;
    return content;
  };

  return walk(root).replace(/\n{3,}/g, '\n\n').trim();
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

export function buildZipUint8Array(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(String(entry.name || 'file'));
    const data = entry.data instanceof Uint8Array
      ? entry.data
      : encoder.encode(String(entry.data || ''));
    const crc = crc32(data);
    const size = data.length;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);
    localParts.push(lfh, data);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);
    centralParts.push(cd);

    offset += lfh.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}

export async function exportVaultFolderZip(folderId) {
  const { folders, notes } = await listVault();
  const folder = folders.find((f) => f.id === folderId) || folders[0];
  const folderNotes = folderId === DEFAULT_FOLDER_ID || !folder
    ? notes
    : notes.filter((n) => n.folderId === folder.id);

  const entries = [];
  const usedNames = new Set();
  const safeSlug = (s, fallback = 'note') => {
    const clean = String(s || fallback).replace(/[\\/:*?"<>|]/g, '_').trim() || fallback;
    let candidate = clean;
    let i = 2;
    while (usedNames.has(candidate.toLowerCase())) candidate = `${clean}_${i++}`;
    usedNames.add(candidate.toLowerCase());
    return candidate;
  };

  for (const note of folderNotes) {
    const mediaIds = Array.from(String(note.html || '').matchAll(/data-hd-media-id="([^"]+)"/g)).map((m) => m[1]);
    const assetNameMap = new Map();
    for (const mid of mediaIds) {
      if (assetNameMap.has(mid)) continue;
      const asset = await getVaultAsset(mid);
      if (asset && asset.blob) {
        const ext = (asset.mime || '').includes('jpeg') ? 'jpg' : ((asset.mime || '').includes('webp') ? 'webp' : 'png');
        const fname = `${mid}.${ext}`;
        assetNameMap.set(mid, `assets/${fname}`);
        const buf = new Uint8Array(await asset.blob.arrayBuffer());
        entries.push({ name: `assets/${fname}`, data: buf });
      }
    }
    const mdBody = htmlToObsidianMarkdown(note.html || '', assetNameMap) || note.markdown || '';
    const frontmatter = note.pinnedHost ? `---\nhost: ${note.pinnedHost}\n---\n\n` : '';
    const fname = safeSlug(note.title, 'Заметка') + '.md';
    entries.push({ name: fname, data: `${frontmatter}# ${note.title || 'Заметка'}\n\n${mdBody}\n` });
  }

  const zipBytes = buildZipUint8Array(entries);
  const blob = new Blob([zipBytes], { type: 'application/zip' });
  const zipName = `${(folder?.name || 'HomeDesk-Notes').replace(/[\\/:*?"<>|]/g, '_')}.zip`;
  return { blob, filename: zipName, count: folderNotes.length };
}
