// =========================================================================
// Home Desk v7.2 — Quick Canvas Widget Adapter (powered by quick_canvas_engine.js)
// Preserves hd_sketchpad_v1 IndexedDB boards + Pin Screenshot import.
// =========================================================================

import { createQuickCanvas, QC_ICONS } from './quick_canvas_engine.js';

const DB_NAME = 'hd_sketchpad_v1';
const DB_VERSION = 1;
const STORE_BOARDS = 'boards';
const STORE_IMAGES = 'images';
const PIN_IMPORT_KEY = 'hd:v7:quick_canvas_import';
const SYNC_EVENT = 'hd:sketchpad-sync';

let dbPromise = null;

function openSketchDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_BOARDS)) {
        const s = db.createObjectStore(STORE_BOARDS, { keyPath: 'id' });
        s.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function reqP(req) {
  return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
}

async function dbGetAllBoards() {
  try {
    const db = await openSketchDB();
    const list = await reqP(db.transaction(STORE_BOARDS, 'readonly').objectStore(STORE_BOARDS).getAll());
    return (list || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch (_) {
    return [];
  }
}

async function dbSaveBoard(board) {
  try {
    const db = await openSketchDB();
    const tx = db.transaction(STORE_BOARDS, 'readwrite');
    tx.objectStore(STORE_BOARDS).put(board);
    await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  } catch (_) {}
}

async function dbGetImageUrl(imageKey) {
  try {
    const db = await openSketchDB();
    const rec = await reqP(db.transaction(STORE_IMAGES, 'readonly').objectStore(STORE_IMAGES).get(imageKey));
    return rec?.blob ? URL.createObjectURL(rec.blob) : '';
  } catch (_) {
    return '';
  }
}

function createEmptyBoard(name = 'Доска 1') {
  const now = Date.now();
  return {
    id: `skb_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    elements: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    createdAt: now,
    updatedAt: now,
  };
}

async function consumePendingPinImport(insertBlobFn) {
  try {
    if (typeof chrome === 'undefined' || !chrome.storage?.local) return false;
    const res = await chrome.storage.local.get(PIN_IMPORT_KEY);
    const imp = res?.[PIN_IMPORT_KEY];
    if (!imp || !imp.dataUrl) return false;
    await chrome.storage.local.remove(PIN_IMPORT_KEY);
    const r = await fetch(imp.dataUrl);
    const blob = await r.blob();
    await insertBlobFn(blob);
    return true;
  } catch (_) {
    return false;
  }
}

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderSketchpad(item, expanded = false) {
  return `
    <div class="qc-host-wrap has-board-island${expanded ? ' is-expanded' : ''}">
      <div class="qc-engine-host"></div>
      <div class="qc-board-island">
        <select class="qc-board-select" aria-label="Выбор доски">
          <option value="">Загрузка…</option>
        </select>
        <button type="button" class="qc-mini-btn qc-new-board" title="Новая доска">${QC_ICONS.plus}</button>
      </div>
      ${expanded ? `
        <div class="qc-export-island">
          <button type="button" class="qc-mini-btn qc-copy-png" title="Копировать PNG">${QC_ICONS.copy}</button>
          <button type="button" class="qc-mini-btn qc-dl-png" title="Скачать PNG">${QC_ICONS.download}</button>
        </div>
      ` : ''}
    </div>`;
}

export function attachSketchpad(card, item, ctx, expanded = false) {
  const wrap = card.querySelector('.qc-host-wrap');
  const host = card.querySelector('.qc-engine-host');
  const selEl = card.querySelector('.qc-board-select');
  if (!wrap || !host) return;

  let boards = [];
  let activeBoard = null;
  let saveTimer = 0;
  let destroyed = false;

  const scheduleSave = (data) => {
    if (!activeBoard || destroyed) return;
    activeBoard.elements = data.elements;
    activeBoard.viewport = data.viewport;
    activeBoard.updatedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await dbSaveBoard(activeBoard);
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: { boardId: activeBoard.id, source: card } }));
    }, 280);
  };

  const engine = createQuickCanvas(host, {
    compact: !expanded,
    initialTool: 'pen',
    resolveImageUrl: dbGetImageUrl,
    onChange: scheduleSave,
  });

  const renderSelect = () => {
    if (!selEl) return;
    selEl.innerHTML = boards.map((b) => `<option value="${esc(b.id)}"${b.id === activeBoard?.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
  };

  const selectBoard = (b) => {
    activeBoard = b;
    item.activeBoardId = b.id;
    ctx?.saveOnly?.();
    renderSelect();
    engine.loadData({ elements: b.elements || [], viewport: b.viewport || { x: 0, y: 0, zoom: 1 } });
    if (!expanded && (b.elements || []).length) engine.fitToContent(24);
  };

  selEl?.addEventListener('change', () => {
    const found = boards.find((b) => b.id === selEl.value);
    if (found) selectBoard(found);
  });

  wrap.querySelector('.qc-new-board')?.addEventListener('click', async () => {
    const next = createEmptyBoard(`Доска ${boards.length + 1}`);
    boards.unshift(next);
    await dbSaveBoard(next);
    selectBoard(next);
    ctx?.toast?.(`Создана ${next.name}`);
  });

  wrap.querySelector('.qc-copy-png')?.addEventListener('click', async () => {
    const blob = await engine.exportPngBlob();
    if (!blob) { ctx?.toast?.('Холст пуст'); return; }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      ctx?.toast?.('PNG скопирован');
    } catch (_) {
      ctx?.toast?.('Не удалось скопировать');
    }
  });

  wrap.querySelector('.qc-dl-png')?.addEventListener('click', async () => {
    const blob = await engine.exportPngBlob();
    if (!blob) { ctx?.toast?.('Холст пуст'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeBoard?.name || 'quick-canvas').replace(/\s+/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const onSync = async (e) => {
    if (destroyed || e.detail?.source === card) return;
    boards = await dbGetAllBoards();
    const match = boards.find((b) => b.id === activeBoard?.id);
    if (match) {
      activeBoard = match;
      engine.loadData({ elements: match.elements || [], viewport: match.viewport });
    }
  };

  const onPinArrived = () => consumePendingPinImport((b) => engine.insertImageBlob(b));

  window.addEventListener(SYNC_EVENT, onSync);
  window.addEventListener('hd:quick-canvas-pin-arrived', onPinArrived);

  (async () => {
    boards = await dbGetAllBoards();
    if (!boards.length) {
      const first = createEmptyBoard('Доска 1');
      boards = [first];
      await dbSaveBoard(first);
    }
    if (destroyed) return;
    const desired = boards.find((b) => b.id === item?.activeBoardId) || boards[0];
    selectBoard(desired);
    if (expanded || !document.querySelector('.qc-studio')) {
      await consumePendingPinImport((b) => engine.insertImageBlob(b));
    }
  })();

  const prevCleanup = card._cleanup;
  card._cleanup = () => {
    destroyed = true;
    clearTimeout(saveTimer);
    window.removeEventListener(SYNC_EVENT, onSync);
    window.removeEventListener('hd:quick-canvas-pin-arrived', onPinArrived);
    engine.destroy();
    if (typeof prevCleanup === 'function') {
      try { prevCleanup(); } catch (_) {}
    }
  };
}
