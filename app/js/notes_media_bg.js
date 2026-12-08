// Home Desk v7 — Classic Service Worker bridge for Rich Notes IndexedDB (`hd_note_media_v1`)
(() => {
  if (globalThis.__HD_NOTE_MEDIA_BG_INSTALLED) return;
  globalThis.__HD_NOTE_MEDIA_BG_INSTALLED = true;

  const DB_NAME = 'hd_note_media_v1';
  const DB_VERSION = 2;
  const STORE_ITEMS = 'items';
  const STORE_BLOBS = 'blobs';
  const STORE_MEDIA = 'media';

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(STORE_ITEMS)) {
          const s = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
          s.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          const s = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
          s.createIndex('createdAt', 'createdAt', { unique: false });
          s.createIndex('noteId', 'noteId', { unique: false });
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
        reject(req.error || new Error('IndexedDB open failed'));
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
      tx.onabort = () => rej(tx.error || new Error('Aborted'));
    });
  }

  function dataUrlToBlob(dataUrl, fallbackMime = 'image/png') {
    const str = String(dataUrl || '');
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/i.exec(str);
    if (!m) throw new Error('Invalid data URL');
    const mime = m[1] || fallbackMime;
    const isB64 = Boolean(m[2]);
    const raw = isB64 ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return new Blob([bytes], { type: mime });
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

  function makeId() {
    const rnd = Math.random().toString(36).slice(2, 8);
    return `nm_${Date.now().toString(36)}_${rnd}`;
  }

  async function putNoteImage(blob, opts = {}) {
    const db = await openDb();
    const id = opts.id || makeId();
    const meta = {
      id,
      name: String(opts.name || 'image.png').slice(0, 120),
      mime: opts.mime || blob.type || 'image/png',
      size: blob.size || 0,
      width: Number(opts.width) || 0,
      height: Number(opts.height) || 0,
      noteId: opts.noteId || '',
      createdAt: Date.now(),
    };
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_ITEMS).put(meta);
    tx.objectStore(STORE_BLOBS).put({ id, blob });
    await txP(tx);
    return meta;
  }

  async function getNoteImageRecord(id) {
    if (!id) return null;
    const db = await openDb();
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS, STORE_MEDIA], 'readonly');
    const [meta, blobRec, mediaRec] = await Promise.all([
      reqP(tx.objectStore(STORE_ITEMS).get(id)),
      reqP(tx.objectStore(STORE_BLOBS).get(id)),
      reqP(tx.objectStore(STORE_MEDIA).get(id)),
    ]);
    if (blobRec && blobRec.blob) {
      return { meta: meta || { id, mime: blobRec.blob.type || 'image/png' }, blob: blobRec.blob };
    }
    if (mediaRec && mediaRec.blob) {
      return {
        meta: {
          id: mediaRec.id,
          name: mediaRec.sourceTitle || 'screenshot.png',
          mime: mediaRec.mimeType || 'image/png',
          size: mediaRec.size || mediaRec.blob.size || 0,
          width: mediaRec.width || 0,
          height: mediaRec.height || 0,
          noteId: mediaRec.noteId || '',
          createdAt: mediaRec.createdAt || Date.now(),
        },
        blob: mediaRec.blob,
      };
    }
    return null;
  }

  async function deleteNoteImage(id) {
    if (!id) return;
    const db = await openDb();
    const tx = db.transaction([STORE_ITEMS, STORE_BLOBS, STORE_MEDIA], 'readwrite');
    tx.objectStore(STORE_ITEMS).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.objectStore(STORE_MEDIA).delete(id);
    await txP(tx);
  }

  async function getStats() {
    const db = await openDb();
    const tx = db.transaction([STORE_ITEMS], 'readonly');
    const items = (await reqP(tx.objectStore(STORE_ITEMS).getAll())) || [];
    const totalBytes = items.reduce((acc, it) => acc + (Number(it.size) || 0), 0);
    return { count: items.length, totalBytes };
  }

  globalThis.__HD_PUT_NOTE_MEDIA_DATAURL = async function (dataUrl, opts = {}) {
    const blob = dataUrlToBlob(dataUrl, opts.mime || 'image/png');
    return putNoteImage(blob, { ...opts, mime: opts.mime || blob.type });
  };

  globalThis.handleNoteMediaMessage = function handleNoteMediaMessage(msg, sendResponse) {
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
      deleteNoteImage(msg.id)
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Ошибка удаления' }));
      return true;
    }
    if (msg.type === 'HD_NOTE_MEDIA_STATS') {
      getStats()
        .then((stats) => sendResponse({ ok: true, stats }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  };
})();
