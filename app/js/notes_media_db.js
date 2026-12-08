// =========================================================================
// Home Desk v7 — Rich Notes IndexedDB Media Engine (`hd_note_media_v1`)
// =========================================================================
// - Binary Blob storage for note images (zero base64 bloat in chrome.storage.local)
// - Two object stores: `items` (lightweight metadata) + `blobs` (binary Blob)
// - Automatic image normalization, dimension extraction, and ObjectURL lifecycle
// - Works in ES Module pages (newtab.html / sidepanel.html), classic scripts,
//   and MV3 Service Worker (background.js) via the message bridge helper.
// =========================================================================

const DB_NAME = 'hd_note_media_v1';
const DB_VERSION = 2;
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';

export const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
];

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB per image guardrail

let dbPromise = null;
const objectUrlCache = new Map(); // mediaId -> { url, refs }

// ---------- Low-level IndexedDB helpers ----------

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB недоступен в текущей среде'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = ev.target.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const itemsStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        itemsStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('media')) {
        const ms = db.createObjectStore('media', { keyPath: 'id' });
        ms.createIndex('createdAt', 'createdAt', { unique: false });
        ms.createIndex('noteId', 'noteId', { unique: false });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch (_) {}
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error('Не удалось открыть базу hd_note_media_v1'));
    };
  });
  return dbPromise;
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Ошибка запроса IndexedDB'));
  });
}

function txPromise(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Ошибка транзакции IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Транзакция IndexedDB прервана'));
  });
}

export function generateMediaId() {
  const rand = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return `nm_${rand}`;
}

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(1)} МБ`;
}

// ---------- Image probing & conversion ----------

async function probeImageDimensions(blob) {
  // Works in both Window and Service Worker (createImageBitmap)
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      const dims = { width: bmp.width || 0, height: bmp.height || 0 };
      if (typeof bmp.close === 'function') bmp.close();
      return dims;
    } catch (_) {}
  }
  if (typeof document !== 'undefined' && typeof URL !== 'undefined') {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        const dims = { width: img.naturalWidth || 0, height: img.naturalHeight || 0 };
        URL.revokeObjectURL(url);
        resolve(dims);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ width: 0, height: 0 });
      };
      img.src = url;
    });
  }
  return { width: 0, height: 0 };
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error || new Error('Не удалось прочитать Blob'));
      fr.readAsDataURL(blob);
      return;
    }
    // Service Worker fallback without FileReader
    blob.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      let bin = '';
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      resolve(`data:${blob.type || 'image/png'};base64,${btoa(bin)}`);
    }).catch(reject);
  });
}

export function dataUrlToBlob(dataUrl, fallbackMime = 'image/png') {
  const str = String(dataUrl || '');
  const comma = str.indexOf(',');
  if (comma === -1) throw new Error('Некорректный data URL');
  const header = str.slice(0, comma);
  const body = str.slice(comma + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const bin = atob(body);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

// ---------- Core CRUD API ----------

/**
 * Save a Blob or File into IndexedDB (`hd_note_media_v1`).
 * Returns lightweight metadata `{ id, name, mime, size, width, height, createdAt }`.
 */
export async function putNoteImage(blobOrFile, extraMeta = {}) {
  if (!(blobOrFile instanceof Blob)) {
    throw new Error('Ожидается Blob или File изображения');
  }
  const mime = blobOrFile.type || extraMeta.mime || 'image/png';
  if (!mime.startsWith('image/')) {
    throw new Error(`Неподдерживаемый формат: ${mime}`);
  }
  if (blobOrFile.size > MAX_IMAGE_BYTES) {
    throw new Error(`Файл слишком большой (${formatBytes(blobOrFile.size)}). Максимум: ${formatBytes(MAX_IMAGE_BYTES)}.`);
  }

  const id = extraMeta.id || generateMediaId();
  const dims = (extraMeta.width && extraMeta.height)
    ? { width: Number(extraMeta.width), height: Number(extraMeta.height) }
    : await probeImageDimensions(blobOrFile);

  const meta = {
    id,
    name: String(extraMeta.name || blobOrFile.name || `image_${Date.now()}.${mime.split('/')[1] || 'png'}`),
    mime,
    size: blobOrFile.size,
    width: dims.width || 0,
    height: dims.height || 0,
    noteId: extraMeta.noteId ? String(extraMeta.noteId) : '',
    createdAt: Number(extraMeta.createdAt) || Date.now(),
  };

  const db = await openDb();
  const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_ITEMS).put(meta);
  tx.objectStore(STORE_BLOBS).put({ id, blob: blobOrFile });
  await txPromise(tx);

  return meta;
}

export async function getNoteImageMeta(id) {
  if (!id) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ITEMS, 'readonly');
    return (await reqPromise(tx.objectStore(STORE_ITEMS).get(id))) || null;
  } catch (_) {
    return null;
  }
}

export async function getNoteImageBlob(id) {
  if (!id) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_BLOBS, 'readonly');
    const rec = await reqPromise(tx.objectStore(STORE_BLOBS).get(id));
    return rec ? rec.blob : null;
  } catch (_) {
    return null;
  }
}

export async function getNoteImageRecord(id) {
  if (!id) return null;
  try {
    const db = await openDb();
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readonly');
    const [meta, blobRec] = await Promise.all([
      reqPromise(tx.objectStore(STORE_ITEMS).get(id)),
      reqPromise(tx.objectStore(STORE_BLOBS).get(id)),
    ]);
    if (!blobRec || !blobRec.blob) return null;
    return {
      meta: meta || { id, mime: blobRec.blob.type || 'image/png', size: blobRec.blob.size },
      blob: blobRec.blob,
    };
  } catch (_) {
    return null;
  }
}

/**
 * Returns a cached ObjectURL for a mediaId (in window contexts).
 * Call `releaseNoteImageUrl(id)` or `revokeAllNoteImageUrls()` on cleanup.
 */
export async function getNoteImageUrl(id) {
  if (!id || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return null;
  const cached = objectUrlCache.get(id);
  if (cached) {
    cached.refs += 1;
    return cached.url;
  }
  const blob = await getNoteImageBlob(id);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(id, { url, refs: 1 });
  return url;
}

export function releaseNoteImageUrl(id) {
  const cached = objectUrlCache.get(id);
  if (!cached) return;
  cached.refs -= 1;
  if (cached.refs <= 0) {
    try { URL.revokeObjectURL(cached.url); } catch (_) {}
    objectUrlCache.delete(id);
  }
}

export function revokeAllNoteImageUrls() {
  for (const [, entry] of objectUrlCache) {
    try { URL.revokeObjectURL(entry.url); } catch (_) {}
  }
  objectUrlCache.clear();
}

export async function deleteNoteImage(id) {
  if (!id) return;
  const cached = objectUrlCache.get(id);
  if (cached) {
    try { URL.revokeObjectURL(cached.url); } catch (_) {}
    objectUrlCache.delete(id);
  }
  const db = await openDb();
  const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
  tx.objectStore(STORE_ITEMS).delete(id);
  tx.objectStore(STORE_BLOBS).delete(id);
  await txPromise(tx);
}

export async function listNoteImages() {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE_ITEMS, 'readonly');
    const items = await reqPromise(tx.objectStore(STORE_ITEMS).getAll());
    return (items || []).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  } catch (_) {
    return [];
  }
}

export async function getNoteMediaStats() {
  const items = await listNoteImages();
  const totalBytes = items.reduce((sum, it) => sum + (Number(it.size) || 0), 0);
  return {
    count: items.length,
    totalBytes,
    formatted: formatBytes(totalBytes),
  };
}

/**
 * Garbage-collect images that are no longer referenced in any note HTML.
 * Pass an iterable/Set of all active `data-media-id` values across all notes.
 * Skips very recent uploads (< graceMs) to avoid racing unsaved editors.
 */
export async function gcUnusedNoteImages(activeIds, graceMs = 60_000) {
  const keep = new Set(activeIds || []);
  const now = Date.now();
  const items = await listNoteImages();
  const toDelete = items.filter((it) => !keep.has(it.id) && (now - (it.createdAt || 0)) > graceMs);
  if (!toDelete.length) return 0;
  const db = await openDb();
  const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
  const sItems = tx.objectStore(STORE_ITEMS);
  const sBlobs = tx.objectStore(STORE_BLOBS);
  for (const it of toDelete) {
    sItems.delete(it.id);
    sBlobs.delete(it.id);
    const cached = objectUrlCache.get(it.id);
    if (cached) {
      try { URL.revokeObjectURL(cached.url); } catch (_) {}
      objectUrlCache.delete(it.id);
    }
  }
  await txPromise(tx);
  return toDelete.length;
}

/**
 * Extract all `data-media-id` strings referenced in an HTML string.
 */
export function extractMediaIdsFromHtml(html) {
  const ids = new Set();
  const str = String(html || '');
  const re = /data-media-id\s*=\s*["']([^"']+)["']/gi;
  let m;
  while ((m = re.exec(str)) !== null) {
    if (m[1]) ids.add(m[1]);
  }
  return ids;
}

// ---------- Service Worker / Background Message Bridge ----------
// Register in `js/background.js` so content scripts (Floating Note on any site)
// can read/write images directly into the extension's `hd_note_media_v1` DB.

export function handleNoteMediaMessage(msg, sendResponse) {
  if (!msg || typeof msg.type !== 'string' || !msg.type.startsWith('HD_NOTE_MEDIA_')) {
    return false;
  }

  if (msg.type === 'HD_NOTE_MEDIA_PUT') {
    (async () => {
      try {
        const blob = dataUrlToBlob(msg.dataUrl, msg.mime || 'image/png');
        const meta = await putNoteImage(blob, {
          name: msg.name,
          mime: msg.mime || blob.type,
          width: msg.width,
          height: msg.height,
          noteId: msg.noteId,
        });
        sendResponse({ ok: true, meta });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Ошибка сохранения изображения' });
      }
    })();
    return true;
  }

  if (msg.type === 'HD_NOTE_MEDIA_GET') {
    (async () => {
      try {
        const rec = await getNoteImageRecord(msg.id);
        if (!rec) {
          sendResponse({ ok: false, error: 'Изображение не найдено' });
          return;
        }
        const dataUrl = await blobToDataUrl(rec.blob);
        sendResponse({ ok: true, meta: rec.meta, dataUrl });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Ошибка чтения изображения' });
      }
    })();
    return true;
  }

  if (msg.type === 'HD_NOTE_MEDIA_DELETE') {
    (async () => {
      try {
        await deleteNoteImage(msg.id);
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Ошибка удаления изображения' });
      }
    })();
    return true;
  }

  if (msg.type === 'HD_NOTE_MEDIA_STATS') {
    getNoteMediaStats()
      .then((stats) => sendResponse({ ok: true, stats }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  return false;
}

// Expose global reference for non-module callers if needed
if (typeof globalThis !== 'undefined') {
  globalThis.HomeDeskNoteMediaDB = {
    DB_NAME,
    ACCEPTED_IMAGE_TYPES,
    MAX_IMAGE_BYTES,
    generateMediaId,
    formatBytes,
    putNoteImage,
    getNoteImageMeta,
    getNoteImageBlob,
    getNoteImageRecord,
    getNoteImageUrl,
    releaseNoteImageUrl,
    revokeAllNoteImageUrls,
    deleteNoteImage,
    listNoteImages,
    getNoteMediaStats,
    gcUnusedNoteImages,
    extractMediaIdsFromHtml,
    blobToDataUrl,
    dataUrlToBlob,
    handleNoteMediaMessage,
  };
}
