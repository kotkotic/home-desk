// =========================================================================
// Home Desk v7.2 — Notes Studio (Windowed + Fullscreen Vault Editor)
// Resizable/draggable window matching Home Desk design tokens, formatting
// toolbar, working +Photo (file picker / Ctrl+V / drag&drop), 8-handle image
// resize, Word-style wrap, crop tool, /sketch (Quick Canvas), & ZIP export.
// =========================================================================

import {
  DEFAULT_FOLDER_ID,
  listVault,
  getVaultNote,
  saveVaultNote,
  createVaultNote,
  deleteVaultNote,
  createVaultFolder,
  deleteVaultFolder,
  putVaultAsset,
  getVaultAsset,
  resolveVaultAssetUrl,
  exportVaultFolderZip,
  stripHtmlToText,
  NOTES_VAULT_REV_KEY,
} from './notes_vault.js';
import { createQuickCanvas } from './quick_canvas_engine.js';

const STUDIO_ID = 'hd-notes-studio-backdrop';
const GEOM_KEY = 'hd:v7:notes_studio_geom';
const MARGIN = 14;
const MIN_W = 560;
const MIN_H = 400;

const SVG = {
  folder: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 4.2a1.4 1.4 0 0 1 1.4-1.4h3l1.3 1.5h5.3a1.4 1.4 0 0 1 1.4 1.4v6.1a1.4 1.4 0 0 1-1.4 1.4H3.2a1.4 1.4 0 0 1-1.4-1.4V4.2Z"/></svg>',
  pin: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.8 2.4 13.6 6.2l-2.4 1.6-.6 3-1.8-1.8-3.4 3.4-.6-.6 3.4-3.4-1.8-1.8 3-.6 1.4-3.6Z"/></svg>',
  plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>',
  photo: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2.8" width="12" height="10.4" rx="2"/><circle cx="5.8" cy="6.4" r="1.1"/><path d="m14 10.6-3.2-3.2a1 1 0 0 0-1.4 0L4.2 12.6"/></svg>',
  check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="2.4"/><path d="m5.5 8.2 1.8 1.8 3.4-3.6"/></svg>',
  tick: '<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 6.2 4.8 8.8 9.8 3.4"/></svg>',
  bold: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 3.2h4a2.3 2.3 0 0 1 0 4.6h-4V3.2Zm0 4.6h4.5a2.5 2.5 0 0 1 0 5H4.5v-5Z"/></svg>',
  italic: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M9.6 3.2H6.4M9.6 12.8H6.4M8.8 3.2l-1.6 9.6"/></svg>',
  strike: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3 8h10M10.8 5.2c0-1.1-1.2-2-2.8-2s-2.6.8-2.6 1.8c0 2.2 5.6 1.7 5.6 4.4 0 1.2-1.3 2.2-3 2.2-1.6 0-2.8-.8-3-2"/></svg>',
  code: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.6 4.4 2.2 8l3.4 3.6M10.4 4.4 13.8 8l-3.4 3.6"/></svg>',
  quote: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M3.2 4v8M6.6 5.4h6.2M6.6 8.4h4.8M6.6 11.4h5.6"/></svg>',
  list: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="3.2" cy="4.4" r="1" fill="currentColor" stroke="none"/><circle cx="3.2" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="3.2" cy="11.6" r="1" fill="currentColor" stroke="none"/><path d="M6.2 4.4h7.4M6.2 8h7.4M6.2 11.6h7.4"/></svg>',
  table: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true"><rect x="2" y="2.6" width="12" height="10.8" rx="1.8"/><path d="M2 6.2h12M2 9.8h12M6.2 2.6v10.8M10 2.6v10.8"/></svg>',
  sketch: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.6 2.4a1.6 1.6 0 0 1 2 2L5.8 12.2 2.6 13.4l1.2-3.2 7.8-7.8Z"/></svg>',
  expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M9.8 2.2h4v4M13.8 2.2 9.2 6.8M6.2 13.8h-4v-4M2.2 13.8l4.6-4.6"/></svg>',
  collapse: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M13.6 6.4H9.8V2.6M9.8 6.4l4-4M2.4 9.6h3.8v3.8M6.2 9.6l-4 4"/></svg>',
  trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.6 4.2h10.8M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.2 4.2l.6 8.8a1 1 0 0 0 1 .9h4.4a1 1 0 0 0 1-.9l.6-8.8"/></svg>',
  close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  zip: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.4v7.4M5.2 7.2 8 10l2.8-2.8"/><path d="M2.8 11.2v1.6a1 1 0 0 0 1 1h8.4a1 1 0 0 0 1-1v-1.6"/></svg>',
};

const SLASH_CMDS = [
  { id: 'todo', cmd: '/todo', label: 'Чеклист', desc: 'Интерактивная задача [ ]' },
  { id: 'h2', cmd: '/h2', label: 'Заголовок H2', desc: 'Крупный подзаголовок раздела' },
  { id: 'quote', cmd: '/quote', label: 'Цитата', desc: 'Выделенный блок цитаты' },
  { id: 'code', cmd: '/code', label: 'Код', desc: 'Моноширинный блок кода' },
  { id: 'table', cmd: '/table', label: 'Таблица 3×3', desc: 'Прокручиваемая таблица' },
  { id: 'img', cmd: '/img', label: 'Изображение', desc: 'Вставить фото в базу Vault' },
  { id: 'sketch', cmd: '/sketch', label: 'Схема / Скетч', desc: 'Вставить рисунок Quick Canvas' },
];

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function loadStudioGeom() {
  const vw = Math.max(640, window.innerWidth);
  const vh = Math.max(460, window.innerHeight);
  const defW = Math.min(1080, vw - 48);
  const defH = Math.min(740, vh - 48);
  const def = {
    x: Math.round((vw - defW) / 2),
    y: Math.round((vh - defH) / 2),
    w: defW,
    h: defH,
    maximized: false,
  };
  try {
    const raw = JSON.parse(localStorage.getItem(GEOM_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        x: Number.isFinite(raw.x) ? raw.x : def.x,
        y: Number.isFinite(raw.y) ? raw.y : def.y,
        w: Number.isFinite(raw.w) ? raw.w : def.w,
        h: Number.isFinite(raw.h) ? raw.h : def.h,
        maximized: Boolean(raw.maximized),
      };
    }
  } catch (_) {}
  return def;
}

function clampStudioGeom(g) {
  const maxW = Math.max(MIN_W, window.innerWidth - MARGIN * 2);
  const maxH = Math.max(MIN_H, window.innerHeight - MARGIN * 2);
  const w = Math.max(MIN_W, Math.min(maxW, Math.round(g.w)));
  const h = Math.max(MIN_H, Math.min(maxH, Math.round(g.h)));
  const x = Math.max(MARGIN, Math.min(window.innerWidth - w - MARGIN, Math.round(g.x)));
  const y = Math.max(MARGIN, Math.min(window.innerHeight - h - MARGIN, Math.round(g.y)));
  return { x, y, w, h, maximized: Boolean(g.maximized) };
}

function saveStudioGeom(g) {
  try { localStorage.setItem(GEOM_KEY, JSON.stringify(g)); } catch (_) {}
}

function injectStudioStyles() {
  const existing = document.getElementById('hd-notes-studio-css');
  if (existing) existing.remove();
  const st = document.createElement('style');
  st.id = 'hd-notes-studio-css';
  st.textContent = `
    #${STUDIO_ID} [hidden] { display: none !important; }
    #${STUDIO_ID} {
      position: fixed;
      inset: 0;
      z-index: 12000;
      background: var(--overlay-bg, oklch(0.10 0.01 260 / 0.56));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      font-family: var(--font, Inter, system-ui, -apple-system, sans-serif);
      font-variant-numeric: tabular-nums;
    }
    #${STUDIO_ID} .ns-shell {
      position: fixed;
      display: grid;
      grid-template-columns: 248px 1fr;
      border-radius: var(--radius-card, 18px);
      overflow: hidden;
      background: var(--board, var(--surface, #16171B));
      color: var(--ink, #F2F3F5);
      border: 1px solid var(--border-strong, rgba(255,255,255,0.14));
      box-shadow: var(--clay-shadow, 0 28px 72px rgba(0,0,0,0.46));
      box-sizing: border-box;
    }
    #${STUDIO_ID} .ns-shell.is-maximized {
      left: 14px !important;
      top: 14px !important;
      width: calc(100vw - 28px) !important;
      height: calc(100vh - 28px) !important;
      border-radius: var(--radius-card, 16px);
    }
    #${STUDIO_ID} .ns-shell.is-maximized .ns-rh { display: none !important; }

    /* 8-way resize handles */
    #${STUDIO_ID} .ns-rh { position: absolute; z-index: 30; touch-action: none; user-select: none; }
    #${STUDIO_ID} .ns-rh-n { top: -5px; left: 16px; right: 16px; height: 10px; cursor: ns-resize; }
    #${STUDIO_ID} .ns-rh-s { bottom: -5px; left: 16px; right: 16px; height: 10px; cursor: ns-resize; }
    #${STUDIO_ID} .ns-rh-e { right: -5px; top: 16px; bottom: 16px; width: 10px; cursor: ew-resize; }
    #${STUDIO_ID} .ns-rh-w { left: -5px; top: 16px; bottom: 16px; width: 10px; cursor: ew-resize; }
    #${STUDIO_ID} .ns-rh-nw { top: -5px; left: -5px; width: 18px; height: 18px; z-index: 32; cursor: nwse-resize; }
    #${STUDIO_ID} .ns-rh-ne { top: -5px; right: -5px; width: 18px; height: 18px; z-index: 32; cursor: nesw-resize; }
    #${STUDIO_ID} .ns-rh-sw { bottom: -5px; left: -5px; width: 18px; height: 18px; z-index: 32; cursor: nesw-resize; }
    #${STUDIO_ID} .ns-rh-se { bottom: -5px; right: -5px; width: 18px; height: 18px; z-index: 32; cursor: nwse-resize; }
    #${STUDIO_ID} .ns-rh-se::after {
      content: ""; position: absolute; right: 8px; bottom: 8px; width: 10px; height: 10px;
      border-right: 2px solid var(--border-strong); border-bottom: 2px solid var(--border-strong);
      border-radius: 0 0 6px 0; opacity: 0.6; transition: opacity 120ms ease, border-color 120ms ease;
    }
    #${STUDIO_ID} .ns-rh-se:hover::after { opacity: 1; border-color: var(--accent); }

    /* Left Vault Sidebar */
    #${STUDIO_ID} .ns-side {
      display: flex;
      flex-direction: column;
      background: var(--well, color-mix(in srgb, var(--surface) 88%, #000));
      border-right: 1px solid var(--border-subtle, var(--border));
      min-height: 0;
    }
    #${STUDIO_ID} .ns-side-head {
      padding: 14px 12px 10px;
      display: flex;
      flex-direction: column;
      gap: 9px;
      border-bottom: 1px solid var(--border-subtle);
    }
    #${STUDIO_ID} .ns-brand {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: 700;
      font-size: 13px;
      letter-spacing: -0.01em;
    }
    #${STUDIO_ID} .ns-brand-tag {
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--surface-elev);
      border: 1px solid var(--border);
      color: var(--ink-muted);
    }
    #${STUDIO_ID} .ns-search {
      width: 100%;
      height: 31px;
      padding: 0 10px;
      border-radius: var(--radius-control, 9px);
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      font-size: 12px;
      font-family: inherit;
      box-sizing: border-box;
      outline: none;
    }
    #${STUDIO_ID} .ns-search:focus { border-color: var(--accent); }
    #${STUDIO_ID} .ns-side-actions {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    #${STUDIO_ID} .ns-btn {
      height: 29px;
      padding: 0 10px;
      border-radius: var(--radius-control, 9px);
      border: 1px solid var(--border);
      background: var(--surface-elev);
      color: var(--ink-secondary);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      font-family: inherit;
      transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 100ms ease;
    }
    #${STUDIO_ID} .ns-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
    #${STUDIO_ID} .ns-btn:hover { background: var(--surface-hover); border-color: var(--border-strong); color: var(--ink); }
    #${STUDIO_ID} .ns-btn:active { transform: scale(0.97); }
    [data-theme="clay"] #${STUDIO_ID} .ns-btn:active { transform: translateY(1px); }
    #${STUDIO_ID} .ns-btn.primary {
      background: var(--accent);
      color: var(--accent-ink, #fff);
      border-color: var(--accent);
    }
    #${STUDIO_ID} .ns-btn.primary:hover { filter: brightness(1.06); color: var(--accent-ink, #fff); }
    #${STUDIO_ID} .ns-btn.is-danger:hover { color: var(--danger, #ef4444); border-color: color-mix(in srgb, var(--danger, #ef4444) 45%, transparent); }
    #${STUDIO_ID} .ns-icon-btn {
      width: 29px;
      height: 29px;
      padding: 0;
    }
    #${STUDIO_ID} .ns-tree {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    #${STUDIO_ID} .ns-fld { display: flex; flex-direction: column; gap: 2px; }
    #${STUDIO_ID} .ns-fld-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 5px 7px;
      border-radius: 8px;
      font-size: 11.5px;
      font-weight: 650;
      color: var(--ink-secondary);
      cursor: pointer;
    }
    #${STUDIO_ID} .ns-fld-lbl { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
    #${STUDIO_ID} .ns-fld-lbl svg { width: 13px; height: 13px; opacity: 0.8; flex-shrink: 0; }
    #${STUDIO_ID} .ns-fld-head:hover, #${STUDIO_ID} .ns-fld.is-active > .ns-fld-head {
      background: var(--surface-hover);
      color: var(--ink);
    }
    #${STUDIO_ID} .ns-fld-del {
      opacity: 0; border: 0; background: transparent; color: var(--ink-muted);
      cursor: pointer; font-size: 11px; padding: 1px 4px; border-radius: 4px;
    }
    #${STUDIO_ID} .ns-fld-head:hover .ns-fld-del { opacity: 1; }
    #${STUDIO_ID} .ns-fld-del:hover { color: #ef4444; }
    #${STUDIO_ID} .ns-note-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px 6px 14px;
      border-radius: 8px;
      font-size: 12.5px;
      color: var(--ink-secondary);
      cursor: pointer;
      border: 1px solid transparent;
      text-align: left;
      background: transparent;
      width: 100%;
      font-family: inherit;
    }
    #${STUDIO_ID} .ns-note-item:hover { background: var(--surface-hover); color: var(--ink); }
    #${STUDIO_ID} .ns-note-item.is-active {
      background: var(--accent-soft);
      border-color: var(--accent-border, var(--accent));
      color: var(--ink);
      font-weight: 600;
    }
    #${STUDIO_ID} .ns-note-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
    #${STUDIO_ID} .ns-host-pill {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 10.5px; padding: 2px 7px; border-radius: 999px;
      background: var(--accent-soft); border: 1px solid var(--accent-border, var(--border));
      color: var(--ink); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    }
    #${STUDIO_ID} .ns-host-pill svg { width: 11px; height: 11px; flex-shrink: 0; }
    #${STUDIO_ID} .ns-side-foot {
      padding: 10px 12px;
      border-top: 1px solid var(--border-subtle);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    /* Main Editor Column */
    #${STUDIO_ID} .ns-main {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      position: relative;
      background: var(--surface);
    }
    #${STUDIO_ID} .ns-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 9px 14px;
      border-bottom: 1px solid var(--border-subtle);
      background: var(--surface-elev);
      cursor: grab;
      user-select: none;
    }
    #${STUDIO_ID} .ns-topbar:active { cursor: grabbing; }
    #${STUDIO_ID} .ns-shell.is-maximized .ns-topbar { cursor: default; }
    #${STUDIO_ID} .ns-meta-row {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      flex-wrap: wrap;
    }
    #${STUDIO_ID} .ns-folder-sel {
      height: 29px;
      padding: 0 8px;
      border-radius: var(--radius-ctrl, 9px);
      border: 1px solid var(--border);
      background: var(--well);
      color: var(--ink);
      font-size: 12px;
      font-family: inherit;
    }
    #${STUDIO_ID} .ns-status {
      font-size: 11.5px;
      color: var(--ink-muted);
      font-variant-numeric: tabular-nums;
      padding: 0 4px;
    }

    /* Clean Formatting + Block Toolbar */
    #${STUDIO_ID} .ns-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      padding: 6px 14px;
      border-bottom: 1px solid var(--border-subtle);
      background: color-mix(in srgb, var(--well) 70%, var(--surface));
    }
    #${STUDIO_ID} .ns-tb-group {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 3px;
    }
    #${STUDIO_ID} .ns-tb-sep {
      width: 1px;
      height: 16px;
      margin: 0 4px;
      background: var(--border);
    }
    #${STUDIO_ID} .ns-tb-btn {
      height: 27px;
      min-width: 27px;
      padding: 0 8px;
      border-radius: 7px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--ink-secondary);
      font-size: 12px;
      font-weight: 600;
      font-family: inherit;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      transition: background-color 110ms ease, color 110ms ease, border-color 110ms ease;
    }
    #${STUDIO_ID} .ns-tb-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
    #${STUDIO_ID} .ns-tb-btn:hover { background: var(--surface-hover); border-color: var(--border); color: var(--ink); }
    #${STUDIO_ID} .ns-tb-btn.is-accent {
      background: var(--accent-soft);
      border-color: var(--accent-border, var(--accent));
      color: var(--ink);
    }

    /* Document Canvas */
    #${STUDIO_ID} .ns-scroll {
      flex: 1 1 auto;
      overflow-y: auto;
      padding: 24px 28px 64px;
      display: flex;
      justify-content: center;
      min-height: 0;
    }
    #${STUDIO_ID} .ns-doc {
      width: 100%;
      max-width: 760px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      position: relative;
    }
    #${STUDIO_ID} .ns-title-inp {
      width: 100%;
      border: 0 !important;
      border-bottom: 1px solid var(--border-subtle) !important;
      border-radius: 0 !important;
      background: transparent !important;
      box-shadow: none !important;
      color: var(--ink);
      font-size: 26px;
      font-weight: 750;
      letter-spacing: -0.02em;
      outline: none !important;
      font-family: inherit;
      padding: 2px 0 10px;
    }
    #${STUDIO_ID} .ns-editor {
      min-height: 360px;
      border: 0 !important;
      outline: none !important;
      box-shadow: none !important;
      background: transparent !important;
      padding: 4px 0 32px !important;
      font-size: 15px;
      line-height: 1.68;
      color: var(--ink);
      word-break: break-word;
    }
    #${STUDIO_ID} .ns-editor.is-drop-active {
      outline: 2px dashed var(--accent) !important;
      outline-offset: 8px;
      border-radius: 12px;
      background: var(--accent-soft) !important;
    }
    #${STUDIO_ID} .ns-editor:empty::before {
      content: attr(data-placeholder);
      color: var(--ink-muted);
      pointer-events: none;
    }
    #${STUDIO_ID} .ns-editor::after { content: ""; display: table; clear: both; }
    #${STUDIO_ID} .ns-editor h2 { font-size: 20px; font-weight: 700; margin: 14px 0 6px; }
    #${STUDIO_ID} .ns-editor code {
      font-family: var(--mono, ui-monospace, monospace);
      font-size: 0.9em;
      padding: 1px 5px;
      border-radius: 5px;
      background: var(--well);
      border: 1px solid var(--border-subtle);
    }
    #${STUDIO_ID} .ns-editor blockquote {
      margin: 10px 0; padding: 8px 14px; border-left: 3px solid var(--accent);
      background: var(--well); border-radius: 0 8px 8px 0; color: var(--ink-secondary);
    }
    #${STUDIO_ID} .ns-editor pre {
      margin: 10px 0; padding: 12px 14px; border-radius: 10px; background: var(--well);
      border: 1px solid var(--border); font-family: var(--mono, ui-monospace, monospace);
      font-size: 13px; overflow-x: auto;
    }
    #${STUDIO_ID} .ns-editor pre code { border: 0; background: transparent; padding: 0; }
    #${STUDIO_ID} .ns-editor .hd-nv-table-wrap { overflow-x: auto; margin: 10px 0; border: 1px solid var(--border); border-radius: 10px; }
    #${STUDIO_ID} .ns-editor table { width: 100%; border-collapse: collapse; font-size: 13.5px; }
    #${STUDIO_ID} .ns-editor th, #${STUDIO_ID} .ns-editor td { border: 1px solid var(--border); padding: 7px 10px; min-width: 80px; text-align: left; }
    #${STUDIO_ID} .ns-editor th { background: var(--well); font-weight: 600; }
    #${STUDIO_ID} .ns-editor .note-inline-chk { display: flex; align-items: flex-start; gap: 8px; margin: 5px 0; }
    #${STUDIO_ID} .ns-editor .note-ichk-box {
      width: 17px; height: 17px; margin-top: 4px; flex: 0 0 17px; border-radius: 5px;
      border: 1.5px solid var(--border-strong); background: var(--surface-elev);
      display: grid; place-items: center; cursor: pointer; color: var(--accent-ink, #fff);
    }
    #${STUDIO_ID} .ns-editor .note-ichk-box svg { width: 11px; height: 11px; }
    #${STUDIO_ID} .ns-editor .note-inline-chk.is-done .note-ichk-box { background: var(--accent); border-color: var(--accent); }
    #${STUDIO_ID} .ns-editor .note-inline-chk.is-done .note-ichk-txt { text-decoration: line-through; opacity: 0.6; }
    #${STUDIO_ID} .ns-editor .note-ichk-txt { flex: 1; min-width: 0; outline: none; }
    #${STUDIO_ID} .ns-editor .note-ichk-del {
      border: 0; background: transparent; color: var(--ink-muted); font-size: 11px;
      cursor: pointer; opacity: 0; padding: 2px 5px; border-radius: 4px;
    }
    #${STUDIO_ID} .ns-editor .note-inline-chk:hover .note-ichk-del { opacity: 0.8; }

    /* Hide Alt+N mini-grips inside Studio */
    #${STUDIO_ID} .ns-editor .hd-img-grip,
    #${STUDIO_ID} .ns-editor .hd-img-resize-e { display: none !important; }

    #${STUDIO_ID} .ns-editor figure.hd-note-img,
    #${STUDIO_ID} .ns-editor figure[data-media-id],
    #${STUDIO_ID} .ns-editor figure[data-hd-media-id] {
      position: relative; display: block; margin: 10px 0; max-width: 100%;
      border-radius: 10px; border: 1px solid var(--border); padding: 4px;
      background: var(--well); user-select: none; clear: both;
    }
    #${STUDIO_ID} .ns-editor figure[data-align="left"],
    #${STUDIO_ID} .ns-editor figure[data-layout="side"] { float: left; clear: none; margin: 4px 16px 10px 0; max-width: 55%; }
    #${STUDIO_ID} .ns-editor figure[data-align="right"] { float: right; clear: none; margin: 4px 0 10px 16px; max-width: 55%; }
    #${STUDIO_ID} .ns-editor figure[data-align="center"] { margin: 12px auto; text-align: center; }
    #${STUDIO_ID} .ns-editor figure.hd-note-img img,
    #${STUDIO_ID} .ns-editor figure[data-media-id] img,
    #${STUDIO_ID} .ns-editor figure[data-hd-media-id] img {
      display: block; width: 100%; height: auto; border-radius: 7px; object-fit: contain;
    }
    #${STUDIO_ID} .ns-editor figure.is-selected { outline: 2px solid var(--accent); outline-offset: 2px; }

    #${STUDIO_ID} .ns-img-handles { position: absolute; inset: -5px; pointer-events: none; z-index: 4; }
    #${STUDIO_ID} .ns-img-h {
      position: absolute; width: 10px; height: 10px; border-radius: 3px;
      background: #fff; border: 2px solid var(--accent); pointer-events: auto; box-sizing: border-box;
    }
    #${STUDIO_ID} .ns-img-h[data-h="nw"] { top: 0; left: 0; cursor: nwse-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="n"]  { top: 0; left: 50%; transform: translateX(-50%); cursor: ns-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="ne"] { top: 0; right: 0; cursor: nesw-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="e"]  { top: 50%; right: 0; transform: translateY(-50%); cursor: ew-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="se"] { bottom: 0; right: 0; cursor: nwse-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="s"]  { bottom: 0; left: 50%; transform: translateX(-50%); cursor: ns-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="sw"] { bottom: 0; left: 0; cursor: nesw-resize; }
    #${STUDIO_ID} .ns-img-h[data-h="w"]  { top: 50%; left: 0; transform: translateY(-50%); cursor: ew-resize; }

    #${STUDIO_ID} .ns-img-bar {
      position: fixed; z-index: 12020; display: flex; align-items: center; gap: 4px;
      padding: 4px 6px; border-radius: 10px; background: var(--surface-elev);
      border: 1px solid var(--border-strong); box-shadow: 0 10px 28px rgba(0,0,0,0.34);
    }
    #${STUDIO_ID} .ns-img-bar button {
      height: 25px; padding: 0 8px; border-radius: 6px; border: 1px solid transparent;
      background: transparent; color: var(--ink-secondary); font-size: 11.5px;
      font-weight: 600; cursor: pointer; font-family: inherit;
    }
    #${STUDIO_ID} .ns-img-bar button.is-active,
    #${STUDIO_ID} .ns-img-bar button:hover { background: var(--surface-hover); color: var(--ink); }
    #${STUDIO_ID} .ns-img-bar button.is-danger:hover { color: #ef4444; }

    #${STUDIO_ID} .ns-slash-pop {
      position: fixed; z-index: 12030; width: 252px; padding: 5px; border-radius: 12px;
      background: var(--surface-elev); border: 1px solid var(--border-strong);
      box-shadow: 0 16px 38px rgba(0,0,0,0.4); display: flex; flex-direction: column; gap: 2px;
    }
    #${STUDIO_ID} .ns-slash-item {
      display: flex; flex-direction: column; gap: 1px; padding: 6px 9px; border-radius: 8px;
      border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit;
    }
    #${STUDIO_ID} .ns-slash-item.is-active,
    #${STUDIO_ID} .ns-slash-item:hover { background: var(--accent-soft); }
    #${STUDIO_ID} .ns-slash-item strong { font-size: 12.5px; }
    #${STUDIO_ID} .ns-slash-item span { font-size: 11px; color: var(--ink-muted); }

    #${STUDIO_ID} .ns-submodal {
      position: fixed; inset: 0; z-index: 12050; background: rgba(8,10,14,0.72);
      display: grid; place-items: center; padding: 24px;
    }
    #${STUDIO_ID} .ns-subcard {
      width: min(860px, 94vw); height: min(620px, 88vh); border-radius: 16px;
      background: var(--surface); border: 1px solid var(--border-strong);
      display: flex; flex-direction: column; overflow: hidden;
    }
    #${STUDIO_ID} .ns-subhead {
      display: flex; align-items: center; justify-content: space-between;
      padding: 10px 14px; border-bottom: 1px solid var(--border-subtle);
      font-weight: 600; font-size: 13px;
    }
    #${STUDIO_ID} .ns-crop-stage {
      flex: 1; position: relative; display: grid; place-items: center;
      overflow: hidden; background: #0b0c10; padding: 16px;
    }
    #${STUDIO_ID} .ns-crop-wrap { position: relative; display: inline-block; user-select: none; }
    #${STUDIO_ID} .ns-crop-wrap img { max-width: 100%; max-height: 66vh; display: block; }
    #${STUDIO_ID} .ns-crop-box {
      position: absolute; border: 2px solid var(--accent);
      box-shadow: 0 0 0 9999px rgba(0,0,0,0.48); cursor: move;
    }
    @media (max-width: 740px) {
      #${STUDIO_ID} .ns-shell { grid-template-columns: 1fr; }
      #${STUDIO_ID} .ns-side { display: none; }
    }
  `;
  document.head.appendChild(st);
}

export async function openNotesStudio({ noteId = '', toast = () => {}, onSaved = null } = {}) {
  injectStudioStyles();
  document.getElementById(STUDIO_ID)?.remove();
  window.HDSfxEngine?.play('whoosh');

  let vault = await listVault();
  let activeNote = (noteId && vault.notes.find((n) => n.id === noteId))
    || (vault.activeNoteId && vault.notes.find((n) => n.id === vault.activeNoteId))
    || vault.notes[0];
  if (!activeNote) {
    activeNote = await createVaultNote({ title: 'Быстрая заметка' });
    vault = await listVault();
  }
  let activeFolderFilter = activeNote.folderId || DEFAULT_FOLDER_ID;
  let searchQuery = '';
  let saveTimer = 0;
  let selectedFig = null;
  let slashOpen = false;
  let slashIdx = 0;
  let slashFiltered = SLASH_CMDS;
  let geom = clampStudioGeom(loadStudioGeom());

  const back = document.createElement('div');
  back.id = STUDIO_ID;
  back.innerHTML = `
    <div class="ns-shell${geom.maximized ? ' is-maximized' : ''}" role="dialog" aria-modal="true" aria-label="Home Desk Notes Studio">
      <aside class="ns-side">
        <div class="ns-side-head">
          <div class="ns-brand"><span>Notes Studio</span><span class="ns-brand-tag">Vault</span></div>
          <input type="search" class="ns-search" placeholder="Поиск заметок…">
          <div class="ns-side-actions">
            <button type="button" class="ns-btn primary ns-add-note">${SVG.plus}<span>Заметка</span></button>
            <button type="button" class="ns-btn ns-add-folder">${SVG.folder}<span>Папка</span></button>
          </div>
        </div>
        <div class="ns-tree"></div>
        <div class="ns-side-foot">
          <button type="button" class="ns-btn ns-export-zip">${SVG.zip}<span>Экспорт папки (.zip)</span></button>
        </div>
      </aside>
      <section class="ns-main">
        <header class="ns-topbar">
          <div class="ns-meta-row">
            <select class="ns-folder-sel" title="Папка заметки"></select>
            <span class="ns-host-pill ns-host-badge" hidden></span>
            <span class="ns-status"></span>
          </div>
          <div class="ns-meta-row">
            <button type="button" class="ns-btn ns-icon-btn ns-max-btn" title="${geom.maximized ? 'Обычный размер' : 'На весь экран'}">${geom.maximized ? SVG.collapse : SVG.expand}</button>
            <button type="button" class="ns-btn is-danger ns-del-note" title="Удалить заметку">${SVG.trash}<span>Удалить</span></button>
            <button type="button" class="ns-btn ns-icon-btn ns-close-btn" title="Закрыть (Esc)">${SVG.close}</button>
          </div>
        </header>
        <div class="ns-toolbar" role="toolbar" aria-label="Форматирование заметки">
          <div class="ns-tb-group">
            <button type="button" class="ns-tb-btn" data-fmt="h2" title="Заголовок H2">H2</button>
            <button type="button" class="ns-tb-btn" data-fmt="bold" title="Жирный (Ctrl+B)">${SVG.bold}</button>
            <button type="button" class="ns-tb-btn" data-fmt="italic" title="Курсив (Ctrl+I)">${SVG.italic}</button>
            <button type="button" class="ns-tb-btn" data-fmt="strikeThrough" title="Зачёркнутый">${SVG.strike}</button>
            <button type="button" class="ns-tb-btn" data-fmt="code" title="Код">${SVG.code}</button>
            <button type="button" class="ns-tb-btn" data-fmt="quote" title="Цитата">${SVG.quote}</button>
            <button type="button" class="ns-tb-btn" data-fmt="insertUnorderedList" title="Список">${SVG.list}</button>
          </div>
          <div class="ns-tb-group">
            <button type="button" class="ns-tb-btn" data-ins="todo" title="Чеклист">${SVG.check}<span>Чеклист</span></button>
            <button type="button" class="ns-tb-btn is-accent" data-ins="img" title="Вставить фото (Ctrl+V или файл)">${SVG.photo}<span>+ Фото</span></button>
            <button type="button" class="ns-tb-btn" data-ins="table" title="Таблица 3×3">${SVG.table}<span>Таблица</span></button>
            <button type="button" class="ns-tb-btn" data-ins="sketch" title="Рисунок Quick Canvas">${SVG.sketch}<span>Скетч</span></button>
          </div>
        </div>
        <div class="ns-scroll">
          <div class="ns-doc">
            <input type="text" class="ns-title-inp" placeholder="Заголовок заметки…">
            <div class="ns-editor" contenteditable="true" data-placeholder="Начните писать, перетащите сюда картинку или введите / для команд (/todo, /h2, /code, /table, /img, /sketch)…"></div>
          </div>
        </div>
        <input type="file" class="ns-img-input" accept="image/*" multiple hidden>
      </section>
      <div class="ns-rh ns-rh-n" data-rh="n"></div>
      <div class="ns-rh ns-rh-s" data-rh="s"></div>
      <div class="ns-rh ns-rh-e" data-rh="e"></div>
      <div class="ns-rh ns-rh-w" data-rh="w"></div>
      <div class="ns-rh ns-rh-nw" data-rh="nw"></div>
      <div class="ns-rh ns-rh-ne" data-rh="ne"></div>
      <div class="ns-rh ns-rh-sw" data-rh="sw"></div>
      <div class="ns-rh ns-rh-se" data-rh="se"></div>
    </div>
    <div class="ns-slash-pop" hidden></div>
    <div class="ns-img-bar" hidden>
      <button type="button" data-wrap="full">По ширине</button>
      <button type="button" data-wrap="left">Слева</button>
      <button type="button" data-wrap="right">Справа</button>
      <button type="button" data-wrap="center">Центр</button>
      <button type="button" data-img-act="crop">Кроп</button>
      <button type="button" class="is-danger" data-img-act="del">Удалить</button>
    </div>`;

  document.body.appendChild(back);

  const shellEl = back.querySelector('.ns-shell');
  const topbarEl = back.querySelector('.ns-topbar');
  const maxBtn = back.querySelector('.ns-max-btn');
  const treeEl = back.querySelector('.ns-tree');
  const searchInp = back.querySelector('.ns-search');
  const folderSel = back.querySelector('.ns-folder-sel');
  const hostBadge = back.querySelector('.ns-host-badge');
  const statusEl = back.querySelector('.ns-status');
  const titleInp = back.querySelector('.ns-title-inp');
  const scrollEl = back.querySelector('.ns-scroll');
  const editorEl = back.querySelector('.ns-editor');
  const toolbarEl = back.querySelector('.ns-toolbar');
  const imgInp = back.querySelector('.ns-img-input');
  const slashPop = back.querySelector('.ns-slash-pop');
  const imgBar = back.querySelector('.ns-img-bar');

  function applyShellGeom(g) {
    shellEl.style.left = `${g.x}px`;
    shellEl.style.top = `${g.y}px`;
    shellEl.style.width = `${g.w}px`;
    shellEl.style.height = `${g.h}px`;
  }
  applyShellGeom(geom);

  function setMaximized(next) {
    geom.maximized = Boolean(next);
    shellEl.classList.toggle('is-maximized', geom.maximized);
    maxBtn.innerHTML = geom.maximized ? SVG.collapse : SVG.expand;
    maxBtn.title = geom.maximized ? 'Обычный размер' : 'На весь экран';
    if (!geom.maximized) {
      geom = clampStudioGeom(geom);
      applyShellGeom(geom);
    }
    saveStudioGeom(geom);
    positionImgBar();
  }

  const updateCounts = () => {
    const plain = (editorEl.innerText || '').trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const imgs = editorEl.querySelectorAll('figure.hd-note-img, figure[data-media-id], figure[data-hd-media-id]').length;
    statusEl.textContent = imgs
      ? `${words} сл. · ${plain.length} симв. · ${imgs} фото`
      : `${words} сл. · ${plain.length} симв.`;
  };

  async function hydrateAssets() {
    const nodes = Array.from(editorEl.querySelectorAll('figure.hd-note-img, figure[data-media-id], figure[data-hd-media-id], img[data-hd-media-id], img[data-media-id]'));
    for (const el of nodes) {
      const fig = el.tagName === 'FIGURE' ? el : el.closest('figure');
      let img = el.tagName === 'IMG' ? el : el.querySelector('img');
      const id = img?.dataset?.hdMediaId || img?.dataset?.mediaId || fig?.dataset?.hdMediaId || fig?.dataset?.mediaId;
      if (!id) continue;
      if (!img && fig) {
        img = document.createElement('img');
        fig.prepend(img);
      }
      if (fig) {
        fig.setAttribute('contenteditable', 'false');
        fig.dataset.hdMediaId = id;
        fig.dataset.mediaId = id;
        if (fig.dataset.width && fig.dataset.align !== 'full') {
          fig.style.width = `${Number(fig.dataset.width) || 260}px`;
        }
      }
      const curSrc = img.getAttribute('src') || '';
      if (img.dataset.hydrated === id && (curSrc.startsWith('blob:') || curSrc.startsWith('data:'))) continue;
      const url = await resolveVaultAssetUrl(id);
      if (url && back.isConnected) {
        img.src = url;
        img.dataset.hydrated = id;
        img.dataset.hdMediaId = id;
        img.dataset.mediaId = id;
        fig?.classList.remove('is-loading');
      }
    }
  }

  function positionImgBar() {
    if (!selectedFig || !selectedFig.isConnected) {
      imgBar.hidden = true;
      return;
    }
    const r = selectedFig.getBoundingClientRect();
    const top = r.top >= 64 ? r.top - 38 : Math.min(window.innerHeight - 44, r.bottom + 6);
    imgBar.style.left = `${Math.max(12, Math.min(window.innerWidth - 380, Math.round(r.left)))}px`;
    imgBar.style.top = `${Math.max(12, Math.round(top))}px`;
    imgBar.hidden = false;
  }

  function clearImgSelection() {
    if (selectedFig) {
      selectedFig.classList.remove('is-selected');
      selectedFig.querySelector('.ns-img-handles')?.remove();
      selectedFig = null;
    }
    imgBar.hidden = true;
  }

  function selectFigure(fig) {
    if (selectedFig === fig) { positionImgBar(); return; }
    clearImgSelection();
    selectedFig = fig;
    fig.classList.add('is-selected');
    const handles = document.createElement('div');
    handles.className = 'ns-img-handles';
    handles.contentEditable = 'false';
    for (const h of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      const dot = document.createElement('span');
      dot.className = 'ns-img-h';
      dot.dataset.h = h;
      handles.appendChild(dot);
    }
    fig.appendChild(handles);
    const align = fig.dataset.align || 'full';
    imgBar.querySelectorAll('[data-wrap]').forEach((b) => b.classList.toggle('is-active', b.dataset.wrap === align));
    positionImgBar();
  }

  function serializeCleanHtml() {
    const clone = editorEl.cloneNode(true);
    clone.querySelectorAll('.ns-img-handles, .hd-img-grip, .hd-img-resize-e').forEach((n) => n.remove());
    clone.querySelectorAll('.is-selected').forEach((n) => n.classList.remove('is-selected'));
    clone.querySelectorAll('img[data-hd-media-id], img[data-media-id]').forEach((im) => {
      const src = im.getAttribute('src') || '';
      if (src.startsWith('blob:') || src.startsWith('data:')) im.removeAttribute('src');
      im.removeAttribute('data-hydrated');
      im.removeAttribute('data-hydrated-id');
    });
    return clone.innerHTML;
  }

  async function flushSave() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    if (!activeNote) return;
    const html = serializeCleanHtml();
    activeNote = await saveVaultNote({
      id: activeNote.id,
      folderId: folderSel.value || activeNote.folderId || DEFAULT_FOLDER_ID,
      title: titleInp.value.trim() || 'Без названия',
      html,
      markdown: stripHtmlToText(html),
    });
    updateCounts();
    if (typeof onSaved === 'function') onSaved(activeNote);
  }

  function scheduleSave() {
    updateCounts();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { flushSave(); }, 280);
  }

  function renderTree() {
    const q = searchQuery.trim().toLowerCase();
    const notesFiltered = q
      ? vault.notes.filter((n) => (n.title || '').toLowerCase().includes(q) || (n.markdown || '').toLowerCase().includes(q))
      : vault.notes;

    folderSel.innerHTML = vault.folders.map((f) => `<option value="${esc(f.id)}"${f.id === (activeNote?.folderId || DEFAULT_FOLDER_ID) ? ' selected' : ''}>${esc(f.name)}</option>`).join('');

    treeEl.innerHTML = vault.folders.map((f) => {
      const fn = notesFiltered.filter((n) => (n.folderId || DEFAULT_FOLDER_ID) === f.id);
      if (q && !fn.length) return '';
      return `
        <div class="ns-fld${f.id === activeFolderFilter ? ' is-active' : ''}" data-fid="${esc(f.id)}">
          <div class="ns-fld-head">
            <span class="ns-fld-lbl">${SVG.folder}<span>${esc(f.name)} (${fn.length})</span></span>
            ${f.id !== DEFAULT_FOLDER_ID ? `<button type="button" class="ns-fld-del" data-del-fld="${esc(f.id)}" title="Удалить папку">✕</button>` : ''}
          </div>
          ${fn.map((n) => `
            <button type="button" class="ns-note-item${n.id === activeNote?.id ? ' is-active' : ''}" data-nid="${esc(n.id)}">
              <span class="ns-note-title">${esc(n.title || 'Без названия')}</span>
              ${n.pinnedHost ? `<span class="ns-host-pill">${SVG.pin}<span>${esc(n.pinnedHost)}</span></span>` : ''}
            </button>`).join('')}
        </div>`;
    }).join('');
  }

  async function loadNoteIntoEditor(note) {
    clearImgSelection();
    activeNote = note;
    activeFolderFilter = note.folderId || DEFAULT_FOLDER_ID;
    titleInp.value = note.title || '';
    editorEl.innerHTML = note.html || '';
    if (note.pinnedHost) {
      hostBadge.innerHTML = `${SVG.pin}<span>${esc(note.pinnedHost)}</span>`;
      hostBadge.hidden = false;
    } else {
      hostBadge.hidden = true;
    }
    updateCounts();
    renderTree();
    await hydrateAssets();
  }

  function insertNodeAtSelection(node, addTrailingLine = true) {
    editorEl.focus();
    const sel = window.getSelection();
    if (sel?.rangeCount && editorEl.contains(sel.anchorNode)) {
      const r = sel.getRangeAt(0);
      r.deleteContents();
      r.insertNode(node);
      if (addTrailingLine) {
        const tail = document.createElement('div');
        tail.innerHTML = '<br>';
        node.after(tail);
        r.setStart(tail, 0);
      } else {
        r.setStartAfter(node);
      }
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    } else {
      editorEl.appendChild(node);
      if (addTrailingLine) {
        const tail = document.createElement('div');
        tail.innerHTML = '<br>';
        editorEl.appendChild(tail);
      }
    }
  }

  // ---- Slash Menu ----
  function closeSlash() {
    slashOpen = false;
    slashPop.hidden = true;
  }

  function renderSlash(filter = '') {
    const f = filter.toLowerCase();
    slashFiltered = SLASH_CMDS.filter((c) => c.cmd.includes(f) || c.label.toLowerCase().includes(f));
    if (!slashFiltered.length) { closeSlash(); return; }
    if (slashIdx >= slashFiltered.length) slashIdx = 0;
    slashPop.innerHTML = slashFiltered.map((c, i) => `
      <button type="button" class="ns-slash-item${i === slashIdx ? ' is-active' : ''}" data-slash="${c.id}">
        <strong>${esc(c.cmd)} · ${esc(c.label)}</strong>
        <span>${esc(c.desc)}</span>
      </button>`).join('');
    const sel = window.getSelection();
    const r = sel?.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : editorEl.getBoundingClientRect();
    slashPop.style.left = `${Math.max(16, Math.min(window.innerWidth - 270, r.left || 300))}px`;
    slashPop.style.top = `${Math.max(16, Math.min(window.innerHeight - 260, (r.bottom || 200) + 6))}px`;
    slashPop.hidden = false;
    slashOpen = true;
  }

  function removeSlashText() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (range.startContainer.nodeType === 3) {
      const txt = range.startContainer.nodeValue || '';
      const before = txt.slice(0, range.startOffset);
      const m = before.match(/(?:^|\s)(\/[a-z0-9]*)$/i);
      if (m) {
        const start = before.length - m[1].length;
        range.startContainer.nodeValue = txt.slice(0, start) + txt.slice(range.startOffset);
        range.setStart(range.startContainer, start);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
  }

  async function openSketchEditorModal(existingAssetId = '') {
    let initialData = null;
    if (existingAssetId) {
      const rec = await getVaultAsset(existingAssetId);
      if (rec?.sketchData) initialData = rec.sketchData;
    }
    const modal = document.createElement('div');
    modal.className = 'ns-submodal';
    modal.innerHTML = `
      <div class="ns-subcard">
        <div class="ns-subhead">
          <span>Скетч-блок · Quick Canvas</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="ns-btn primary ns-sk-save">Сохранить в заметку</button>
            <button type="button" class="ns-btn ns-sk-cancel">Отмена</button>
          </div>
        </div>
        <div class="ns-sk-host" style="flex:1;min-height:0"></div>
      </div>`;
    back.appendChild(modal);
    const engine = createQuickCanvas(modal.querySelector('.ns-sk-host'), { initialData, listenPaste: true });
    const closeSub = () => { engine.destroy(); modal.remove(); };
    modal.querySelector('.ns-sk-cancel').addEventListener('click', closeSub);
    modal.querySelector('.ns-sk-save').addEventListener('click', async () => {
      const blob = await engine.exportPngBlob();
      const sketchData = engine.getData();
      if (!blob) { toast('Нарисуйте что-нибудь на холсте'); return; }
      const rec = await putVaultAsset({
        id: existingAssetId || undefined,
        noteId: activeNote.id,
        kind: 'sketch',
        blob,
        mime: 'image/png',
        name: 'sketch.png',
        sketchData,
      });
      if (existingAssetId) {
        const existingImg = editorEl.querySelector(`img[data-hd-media-id="${existingAssetId}"], img[data-media-id="${existingAssetId}"]`);
        if (existingImg) {
          existingImg.removeAttribute('data-hydrated');
          await hydrateAssets();
        }
      } else {
        const url = await resolveVaultAssetUrl(rec.id);
        const fig = document.createElement('figure');
        fig.className = 'hd-note-img hd-note-sketch';
        fig.dataset.hdMediaId = rec.id;
        fig.dataset.mediaId = rec.id;
        fig.dataset.hdSketch = '1';
        fig.dataset.align = 'full';
        fig.contentEditable = 'false';
        fig.innerHTML = `<img data-hd-media-id="${esc(rec.id)}" data-media-id="${esc(rec.id)}" src="${esc(url)}" alt="Схема" />`;
        insertNodeAtSelection(fig, true);
      }
      scheduleSave();
      closeSub();
    });
  }

  async function openCropModal(fig) {
    const img = fig.querySelector('img');
    const mediaId = fig.dataset.hdMediaId || fig.dataset.mediaId || img?.dataset?.hdMediaId || img?.dataset?.mediaId;
    if (!img || !img.src || !mediaId) return;
    const modal = document.createElement('div');
    modal.className = 'ns-submodal';
    modal.innerHTML = `
      <div class="ns-subcard">
        <div class="ns-subhead">
          <span>Обрезка изображения</span>
          <div style="display:flex;gap:8px">
            <button type="button" class="ns-btn primary ns-crop-apply">Применить кроп</button>
            <button type="button" class="ns-btn ns-crop-cancel">Отмена</button>
          </div>
        </div>
        <div class="ns-crop-stage">
          <div class="ns-crop-wrap">
            <img src="${esc(img.src)}" alt="">
            <div class="ns-crop-box"></div>
          </div>
        </div>
      </div>`;
    back.appendChild(modal);
    const wrap = modal.querySelector('.ns-crop-wrap');
    const cImg = wrap.querySelector('img');
    const box = modal.querySelector('.ns-crop-box');
    let rect = { x: 20, y: 20, w: 120, h: 90 };
    const syncBox = () => {
      box.style.left = `${rect.x}px`;
      box.style.top = `${rect.y}px`;
      box.style.width = `${rect.w}px`;
      box.style.height = `${rect.h}px`;
    };
    cImg.onload = () => {
      const r = cImg.getBoundingClientRect();
      rect = { x: Math.round(r.width * 0.1), y: Math.round(r.height * 0.1), w: Math.round(r.width * 0.8), h: Math.round(r.height * 0.8) };
      syncBox();
    };
    if (cImg.complete) cImg.onload();

    let drag = null;
    wrap.addEventListener('pointerdown', (e) => {
      const r = cImg.getBoundingClientRect();
      if (e.target === box) {
        drag = { mode: 'move', sx: e.clientX, sy: e.clientY, ox: rect.x, oy: rect.y, mw: r.width, mh: r.height };
      } else {
        const x0 = Math.max(0, Math.min(r.width, e.clientX - r.left));
        const y0 = Math.max(0, Math.min(r.height, e.clientY - r.top));
        drag = { mode: 'draw', x0, y0, mw: r.width, mh: r.height };
      }
      try { wrap.setPointerCapture(e.pointerId); } catch (_) {}
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const r = cImg.getBoundingClientRect();
      if (drag.mode === 'move') {
        rect.x = Math.max(0, Math.min(drag.mw - rect.w, drag.ox + (e.clientX - drag.sx)));
        rect.y = Math.max(0, Math.min(drag.mh - rect.h, drag.oy + (e.clientY - drag.sy)));
      } else {
        const x1 = Math.max(0, Math.min(drag.mw, e.clientX - r.left));
        const y1 = Math.max(0, Math.min(drag.mh, e.clientY - r.top));
        rect.x = Math.min(drag.x0, x1);
        rect.y = Math.min(drag.y0, y1);
        rect.w = Math.max(20, Math.abs(x1 - drag.x0));
        rect.h = Math.max(20, Math.abs(y1 - drag.y0));
      }
      syncBox();
    });
    wrap.addEventListener('pointerup', () => { drag = null; });

    modal.querySelector('.ns-crop-cancel').addEventListener('click', () => modal.remove());
    modal.querySelector('.ns-crop-apply').addEventListener('click', async () => {
      const disp = cImg.getBoundingClientRect();
      const sx = Math.round(rect.x * (cImg.naturalWidth / Math.max(1, disp.width)));
      const sy = Math.round(rect.y * (cImg.naturalHeight / Math.max(1, disp.height)));
      const sw = Math.max(8, Math.round(rect.w * (cImg.naturalWidth / Math.max(1, disp.width))));
      const sh = Math.max(8, Math.round(rect.h * (cImg.naturalHeight / Math.max(1, disp.height))));
      const cv = document.createElement('canvas');
      cv.width = sw; cv.height = sh;
      cv.getContext('2d').drawImage(cImg, sx, sy, sw, sh, 0, 0, sw, sh);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
      if (blob) {
        const rec = await putVaultAsset({ noteId: activeNote.id, kind: 'image', blob, mime: 'image/png', width: sw, height: sh });
        fig.dataset.hdMediaId = rec.id;
        fig.dataset.mediaId = rec.id;
        img.dataset.hdMediaId = rec.id;
        img.dataset.mediaId = rec.id;
        img.removeAttribute('data-hydrated');
        await hydrateAssets();
        scheduleSave();
      }
      modal.remove();
    });
  }

  function insertBlock(id) {
    if (id === 'img') { imgInp.value = ''; imgInp.click(); return; }
    if (id === 'sketch') { openSketchEditorModal(); return; }

    let node;
    if (id === 'todo') {
      node = document.createElement('div');
      node.className = 'note-inline-chk';
      node.dataset.done = '0';
      node.innerHTML = `<span class="note-ichk-box" contenteditable="false"></span><span class="note-ichk-txt" contenteditable="true">Задача</span>`;
    } else if (id === 'h2') {
      node = document.createElement('h2');
      node.textContent = 'Заголовок';
    } else if (id === 'quote') {
      node = document.createElement('blockquote');
      node.textContent = 'Цитата';
    } else if (id === 'code') {
      node = document.createElement('pre');
      node.innerHTML = '<code>// code</code>';
    } else if (id === 'table') {
      node = document.createElement('div');
      node.className = 'hd-nv-table-wrap';
      node.innerHTML = `<table><thead><tr><th>Колонка 1</th><th>Колонка 2</th><th>Колонка 3</th></tr></thead><tbody><tr><td></td><td></td><td></td></tr><tr><td></td><td></td><td></td></tr></tbody></table>`;
    }
    if (!node) return;
    insertNodeAtSelection(node, id !== 'todo');
    if (id === 'todo') {
      const txt = node.querySelector('.note-ichk-txt');
      if (txt) {
        const range = document.createRange();
        range.selectNodeContents(txt);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
    }
    scheduleSave();
  }

  function runSlashCommand(id) {
    closeSlash();
    removeSlashText();
    insertBlock(id);
  }

  function applyFormat(fmt) {
    editorEl.focus();
    if (fmt === 'h2') {
      const sel = window.getSelection();
      const curBlock = sel?.anchorNode
        ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement)?.closest('h2')
        : null;
      document.execCommand('formatBlock', false, curBlock ? 'p' : 'h2');
    } else if (fmt === 'quote') {
      document.execCommand('formatBlock', false, 'blockquote');
    } else if (fmt === 'code') {
      const sel = window.getSelection();
      const text = sel && !sel.isCollapsed ? sel.toString() : '';
      if (text) {
        const codeEl = document.createElement('code');
        codeEl.textContent = text;
        const r = sel.getRangeAt(0);
        r.deleteContents();
        r.insertNode(codeEl);
        r.setStartAfter(codeEl);
        r.collapse(true);
        sel.removeAllRanges();
        sel.addRange(r);
      } else {
        document.execCommand('insertHTML', false, '<code>код</code>');
      }
    } else {
      document.execCommand(fmt, false, null);
    }
    scheduleSave();
  }

  async function insertFiles(fileList) {
    const imgs = Array.from(fileList || []).filter((f) => f && (f.type || '').startsWith('image/'));
    if (!imgs.length) return;
    let added = 0;
    for (const file of imgs) {
      try {
        const rec = await putVaultAsset({ noteId: activeNote.id, kind: 'image', blob: file, mime: file.type || 'image/png', name: file.name || 'image.png' });
        const url = await resolveVaultAssetUrl(rec.id);
        const fig = document.createElement('figure');
        fig.className = 'hd-note-img';
        fig.dataset.hdMediaId = rec.id;
        fig.dataset.mediaId = rec.id;
        fig.dataset.align = 'full';
        fig.contentEditable = 'false';
        fig.innerHTML = `<img data-hd-media-id="${esc(rec.id)}" data-media-id="${esc(rec.id)}" src="${esc(url)}" alt="${esc(file.name || 'Фото')}" />`;
        insertNodeAtSelection(fig, true);
        added++;
      } catch (_) {
        toast('Не удалось добавить фото');
      }
    }
    if (added) {
      scheduleSave();
      toast(added > 1 ? `Добавлено фото: ${added}` : 'Фото добавлено');
    }
  }

  // ---- Window Dragging & 8-way Resizing ----
  topbarEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('button, select, input')) return;
    setMaximized(!geom.maximized);
  });

  topbarEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || geom.maximized) return;
    if (e.target.closest('button, select, input')) return;
    e.preventDefault();
    clearImgSelection();
    const r = shellEl.getBoundingClientRect();
    const sx = e.clientX;
    const sy = e.clientY;
    const ox = r.left;
    const oy = r.top;

    const onMove = (ev) => {
      geom = clampStudioGeom({ ...geom, x: ox + (ev.clientX - sx), y: oy + (ev.clientY - sy), w: r.width, h: r.height });
      applyShellGeom(geom);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
      saveStudioGeom(geom);
    };
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
  });

  shellEl.querySelectorAll('.ns-rh').forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || geom.maximized) return;
      e.preventDefault();
      e.stopPropagation();
      clearImgSelection();
      const dir = handle.dataset.rh || '';
      const rect = shellEl.getBoundingClientRect();
      const sx = e.clientX;
      const sy = e.clientY;
      const pid = e.pointerId;
      try { handle.setPointerCapture(pid); } catch (_) {}

      const onMove = (ev) => {
        const dx = ev.clientX - sx;
        const dy = ev.clientY - sy;
        let x = rect.left;
        let y = rect.top;
        let w = rect.width;
        let h = rect.height;
        if (dir.includes('e')) {
          const maxW = Math.max(MIN_W, window.innerWidth - MARGIN - rect.left);
          w = Math.max(MIN_W, Math.min(maxW, rect.width + dx));
        }
        if (dir.includes('s')) {
          const maxH = Math.max(MIN_H, window.innerHeight - MARGIN - rect.top);
          h = Math.max(MIN_H, Math.min(maxH, rect.height + dy));
        }
        if (dir.includes('w')) {
          const maxW = Math.max(MIN_W, rect.right - MARGIN);
          w = Math.max(MIN_W, Math.min(maxW, rect.width - dx));
          x = rect.right - w;
        }
        if (dir.includes('n')) {
          const maxH = Math.max(MIN_H, rect.bottom - MARGIN);
          h = Math.max(MIN_H, Math.min(maxH, rect.height - dy));
          y = rect.bottom - h;
        }
        geom = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), maximized: false };
        applyShellGeom(geom);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', onUp, true);
        window.removeEventListener('pointercancel', onUp, true);
        try { handle.releasePointerCapture(pid); } catch (_) {}
        saveStudioGeom(geom);
      };
      window.addEventListener('pointermove', onMove, true);
      window.addEventListener('pointerup', onUp, true);
      window.addEventListener('pointercancel', onUp, true);
    });
  });

  maxBtn.addEventListener('click', () => setMaximized(!geom.maximized));

  // ---- Toolbar Events ----
  toolbarEl.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) e.preventDefault();
  });
  toolbarEl.addEventListener('click', (e) => {
    const fmtBtn = e.target.closest('[data-fmt]');
    if (fmtBtn) { applyFormat(fmtBtn.dataset.fmt); return; }
    const insBtn = e.target.closest('[data-ins]');
    if (insBtn) insertBlock(insBtn.dataset.ins);
  });

  // ---- Editor & Sidebar Events ----
  titleInp.addEventListener('input', scheduleSave);
  folderSel.addEventListener('change', () => { flushSave().then(async () => { vault = await listVault(); renderTree(); }); });
  searchInp.addEventListener('input', () => { searchQuery = searchInp.value; renderTree(); });

  editorEl.addEventListener('input', () => {
    scheduleSave();
    const sel = window.getSelection();
    if (sel?.rangeCount && sel.getRangeAt(0).startContainer.nodeType === 3) {
      const before = (sel.getRangeAt(0).startContainer.nodeValue || '').slice(0, sel.getRangeAt(0).startOffset);
      const m = before.match(/(?:^|\s)(\/[a-z0-9]*)$/i);
      if (m) { renderSlash(m[1]); return; }
    }
    closeSlash();
  });

  editorEl.addEventListener('keydown', (e) => {
    if (slashOpen) {
      if (e.key === 'ArrowDown') { e.preventDefault(); slashIdx = (slashIdx + 1) % slashFiltered.length; renderSlash(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); slashIdx = (slashIdx - 1 + slashFiltered.length) % slashFiltered.length; renderSlash(); return; }
      if (e.key === 'Enter') { e.preventDefault(); const cmd = slashFiltered[slashIdx]; if (cmd) runSlashCommand(cmd.id); return; }
      if (e.key === 'Escape') { e.preventDefault(); closeSlash(); return; }
    }
  });

  editorEl.addEventListener('click', (e) => {
    const chkBox = e.target.closest('.note-ichk-box');
    if (chkBox) {
      const row = chkBox.closest('.note-inline-chk');
      const next = !(row.dataset.done === '1' || row.classList.contains('is-done'));
      row.dataset.done = next ? '1' : '0';
      row.classList.toggle('is-done', next);
      chkBox.innerHTML = next ? SVG.tick : '';
      scheduleSave();
      return;
    }
    const fig = e.target.closest('figure.hd-note-img, figure[data-media-id], figure[data-hd-media-id]');
    if (fig) {
      selectFigure(fig);
    } else {
      clearImgSelection();
    }
  });

  scrollEl.addEventListener('scroll', () => {
    if (selectedFig) positionImgBar();
  }, { passive: true });

  editorEl.addEventListener('dblclick', (e) => {
    const fig = e.target.closest('figure.hd-note-img.hd-note-sketch');
    const id = fig?.dataset?.hdMediaId || fig?.dataset?.mediaId;
    if (id) {
      e.preventDefault();
      openSketchEditorModal(id);
    }
  });

  // Image Drag & Drop onto Editor
  editorEl.addEventListener('dragover', (e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      editorEl.classList.add('is-drop-active');
    }
  });
  editorEl.addEventListener('dragleave', (e) => {
    if (!editorEl.contains(e.relatedTarget)) {
      editorEl.classList.remove('is-drop-active');
    }
  });
  editorEl.addEventListener('drop', (e) => {
    editorEl.classList.remove('is-drop-active');
    const imgs = Array.from(e.dataTransfer?.files || []).filter((f) => (f.type || '').startsWith('image/'));
    if (imgs.length) {
      e.preventDefault();
      insertFiles(imgs);
    }
  });

  // 8-handle image resize drag (cleaned up on closeStudio)
  let resizeDrag = null;
  editorEl.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.ns-img-h');
    if (!h || !selectedFig) return;
    e.preventDefault();
    e.stopPropagation();
    const r = selectedFig.getBoundingClientRect();
    resizeDrag = { fig: selectedFig, h: h.dataset.h, sx: e.clientX, sy: e.clientY, sw: r.width, sh: r.height };
    try { h.setPointerCapture(e.pointerId); } catch (_) {}
  });
  const onImgResizeMove = (e) => {
    if (!resizeDrag) return;
    const dx = e.clientX - resizeDrag.sx;
    const dy = e.clientY - resizeDrag.sy;
    const dir = resizeDrag.h;
    let nw = resizeDrag.sw;
    if (dir.includes('e')) nw += dx;
    else if (dir.includes('w')) nw -= dx;
    else if (dir === 's' || dir === 'n') {
      const ratio = resizeDrag.sw / Math.max(1, resizeDrag.sh);
      nw += (dir === 's' ? dy : -dy) * ratio;
    }
    nw = Math.max(96, Math.min(740, Math.round(nw)));
    resizeDrag.fig.style.width = `${nw}px`;
    resizeDrag.fig.dataset.width = String(nw);
    positionImgBar();
  };
  const onImgResizeUp = () => {
    if (resizeDrag) { resizeDrag = null; scheduleSave(); }
  };
  window.addEventListener('pointermove', onImgResizeMove);
  window.addEventListener('pointerup', onImgResizeUp);

  imgBar.addEventListener('click', (e) => {
    if (!selectedFig) return;
    const wrapBtn = e.target.closest('[data-wrap]');
    if (wrapBtn) {
      selectedFig.dataset.align = wrapBtn.dataset.wrap;
      imgBar.querySelectorAll('[data-wrap]').forEach((b) => b.classList.toggle('is-active', b === wrapBtn));
      positionImgBar();
      scheduleSave();
      return;
    }
    const act = e.target.closest('[data-img-act]')?.dataset?.imgAct;
    if (act === 'crop') openCropModal(selectedFig);
    else if (act === 'del') { selectedFig.remove(); clearImgSelection(); scheduleSave(); }
  });

  slashPop.addEventListener('click', (e) => {
    const b = e.target.closest('[data-slash]');
    if (b) runSlashCommand(b.dataset.slash);
  });

  imgInp.addEventListener('change', () => {
    if (imgInp.files?.length) insertFiles(imgInp.files);
    imgInp.value = '';
  });
  editorEl.addEventListener('paste', (e) => {
    const itemFiles = Array.from(e.clipboardData?.items || [])
      .filter((it) => it.kind === 'file' && (it.type || '').startsWith('image/'))
      .map((it) => it.getAsFile())
      .filter(Boolean);
    const directFiles = Array.from(e.clipboardData?.files || []).filter((f) => (f.type || '').startsWith('image/'));
    const files = itemFiles.length ? itemFiles : directFiles;
    if (files.length) {
      e.preventDefault();
      insertFiles(files);
    }
  });

  treeEl.addEventListener('click', async (e) => {
    const delFld = e.target.closest('[data-del-fld]');
    if (delFld) {
      e.stopPropagation();
      await deleteVaultFolder(delFld.dataset.delFld);
      vault = await listVault();
      renderTree();
      return;
    }
    const noteBtn = e.target.closest('[data-nid]');
    if (noteBtn) {
      await flushSave();
      const target = vault.notes.find((n) => n.id === noteBtn.dataset.nid);
      if (target) await loadNoteIntoEditor(target);
      return;
    }
    const fld = e.target.closest('.ns-fld');
    if (fld) {
      activeFolderFilter = fld.dataset.fid;
      renderTree();
    }
  });

  back.querySelector('.ns-add-note').addEventListener('click', async () => {
    await flushSave();
    const created = await createVaultNote({ folderId: activeFolderFilter, title: 'Новая заметка' });
    vault = await listVault();
    await loadNoteIntoEditor(created);
    titleInp.focus();
    titleInp.select();
  });

  back.querySelector('.ns-add-folder').addEventListener('click', async () => {
    const name = window.prompt('Название папки:', 'Проекты');
    if (!name || !name.trim()) return;
    const fld = await createVaultFolder(name.trim());
    vault = await listVault();
    activeFolderFilter = fld.id;
    renderTree();
  });

  back.querySelector('.ns-del-note').addEventListener('click', async () => {
    if (vault.notes.length <= 1) { toast('Должна остаться хотя бы одна заметка'); return; }
    await deleteVaultNote(activeNote.id);
    vault = await listVault();
    await loadNoteIntoEditor(vault.notes[0]);
    toast('Заметка удалена');
  });

  back.querySelector('.ns-export-zip').addEventListener('click', async () => {
    await flushSave();
    const { blob, filename, count } = await exportVaultFolderZip(activeFolderFilter);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    toast(`Экспортировано заметок: ${count}`);
  });

  const onWindowResize = () => {
    if (!geom.maximized) {
      geom = clampStudioGeom(geom);
      applyShellGeom(geom);
    }
    if (selectedFig) positionImgBar();
  };

  const closeStudio = async () => {
    window.HDSfxEngine?.play('whoosh', { reverse: true });
    await flushSave();
    document.removeEventListener('keydown', onEsc, true);
    window.removeEventListener('pointermove', onImgResizeMove);
    window.removeEventListener('pointerup', onImgResizeUp);
    window.removeEventListener('resize', onWindowResize);
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(onRev);
    }
    back.remove();
  };

  const onEsc = (e) => {
    if (e.key === 'Escape' && !slashOpen && !back.querySelector('.ns-submodal')) {
      e.preventDefault();
      e.stopPropagation();
      closeStudio();
    }
  };
  const onRev = async (changes, area) => {
    if (area !== 'local' || !changes[NOTES_VAULT_REV_KEY]) return;
    vault = await listVault();
    renderTree();
    if (activeNote && document.activeElement !== editorEl && document.activeElement !== titleInp) {
      const fresh = await getVaultNote(activeNote.id);
      if (fresh && fresh.updatedAt > activeNote.updatedAt) await loadNoteIntoEditor(fresh);
    }
  };

  document.addEventListener('keydown', onEsc, true);
  window.addEventListener('resize', onWindowResize);
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(onRev);
  }
  back.querySelector('.ns-close-btn').addEventListener('click', closeStudio);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeStudio(); });

  await loadNoteIntoEditor(activeNote);
}
