// =========================================================================
// Home Desk v7 — Rich Notes Media Patch (Images, 3 Layouts, DnD, Lightbox)
// =========================================================================
// Integrates seamlessly with Home Desk's `note` widget (compact & expanded)
// using `js/notes_media_db.js` (`hd_note_media_v1` IndexedDB).
//
// Features:
// - Insert images via Ctrl+V clipboard, Drag & Drop file(s), or "+ Фото" button
// - Lightweight ID references only in `item.html` (zero base64 in chrome.storage)
// - Click image -> origin-aware mini-toolbar:
//     * "По ширине" (full 100%)
//     * "Сбоку" (compact side thumbnail with smooth right-edge pointer resize)
//     * "Сетка 2–3" (auto-grouped 2–3 column responsive grid row)
//     * Lightbox preview + Delete
// - Drag & drop reordering of images between paragraphs
// - Double-click image -> Full-screen Lightbox (zoom, prev/next, copy, download)
// =========================================================================

import {
  putNoteImage,
  getNoteImageUrl,
  getNoteImageBlob,
  getNoteImageMeta,
  deleteNoteImage,
  extractMediaIdsFromHtml,
  gcUnusedNoteImages,
  formatBytes,
} from './notes_media_db.js';
import { resolveVaultAssetUrl, getVaultAsset, deleteVaultAsset } from './notes_vault.js';

async function resolveAnyNoteImageUrl(id, primaryResolve = getNoteImageUrl) {
  if (!id) return null;
  try {
    const url = await primaryResolve(id);
    if (url) return url;
  } catch (_) {}
  try {
    const vUrl = await resolveVaultAssetUrl(id);
    if (vUrl) return vUrl;
  } catch (_) {}
  return null;
}

async function resolveAnyNoteImageBlob(id, primaryResolve = getNoteImageBlob) {
  if (!id) return null;
  try {
    const blob = await primaryResolve(id);
    if (blob) return blob;
  } catch (_) {}
  try {
    const rec = await getVaultAsset(id);
    if (rec?.blob) return rec.blob;
  } catch (_) {}
  return null;
}

async function resolveAnyNoteImageMeta(id, primaryResolve = getNoteImageMeta) {
  if (!id) return null;
  try {
    const meta = await primaryResolve(id);
    if (meta) return meta;
  } catch (_) {}
  try {
    const rec = await getVaultAsset(id);
    if (rec) {
      return {
        id,
        name: rec.name || 'image.png',
        width: rec.width || 0,
        height: rec.height || 0,
        size: rec.blob?.size || rec.size || 0,
      };
    }
  } catch (_) {}
  return null;
}

const STYLE_ID = 'hd-v7-rich-notes-styles';
const LIGHTBOX_ID = 'hd-v7-note-lightbox';

const ICONS = {
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15.5-4.8-4.8a1.4 1.4 0 0 0-2 0L6 19"/></svg>',
  full: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3" width="12.4" height="10" rx="1.8"/></svg>',
  side: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3" width="6.2" height="10" rx="1.6"/><path d="M10.5 5h3.7M10.5 8h3.7M10.5 11h2.6"/></svg>',
  floatRight: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="3" width="6.2" height="10" rx="1.6"/><path d="M1.8 5h3.7M1.8 8h3.7M2.9 11h2.6"/></svg>',
  center: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="9" height="9" rx="1.6"/><path d="M1.8 1.8h12.4M1.8 14.2h12.4"/></svg>',
  inline: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.8 8h2.4M11.8 8h2.4M2.4 4h11.2M2.4 12h11.2"/><rect x="5.4" y="5.6" width="5.2" height="4.8" rx="1"/></svg>',
  crop: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 1.8v9.8a1 1 0 0 0 1 1h9.8"/><path d="M11.8 14.2V4.4a1 1 0 0 0-1-1H1.8"/></svg>',
  rotate: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9"/><path d="M13.8 2.2v3.2h-3.2"/></svg>',
  grid: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="2.2" width="5.2" height="5.2" rx="1.2"/><rect x="9" y="2.2" width="5.2" height="5.2" rx="1.2"/><rect x="1.8" y="8.6" width="5.2" height="5.2" rx="1.2"/><rect x="9" y="8.6" width="5.2" height="5.2" rx="1.2"/></svg>',
  expand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.8 2.2h4v4M13.8 2.2 9.2 6.8M6.2 13.8h-4v-4M2.2 13.8l4.6-4.6"/></svg>',
  trash: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 4.2h11M6 4.2V2.8a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.2 4.2l.6 8.8a1 1 0 0 0 1 .9h4.4a1 1 0 0 0 1-.9l.6-8.8"/></svg>',
  close: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  prev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3.2 5.2 8 10 12.8"/></svg>',
  next: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.2 10.8 8 6 12.8"/></svg>',
  zoomIn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.8"/><path d="m14 14-3.2-3.2M7.2 5v4.4M5 7.2h4.4"/></svg>',
  zoomOut: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7.2" cy="7.2" r="4.8"/><path d="m14 14-3.2-3.2M5 7.2h4.4"/></svg>',
  download: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.4v7.8M5 7.6 8 10.6l3-3M2.8 13.2h10.4"/></svg>',
  copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5.2" y="5.2" width="8.4" height="8.4" rx="1.6"/><path d="M10.8 5.2V3.6a1.4 1.4 0 0 0-1.4-1.4H3.6a1.4 1.4 0 0 0-1.4 1.4v5.8a1.4 1.4 0 0 0 1.4 1.4h1.6"/></svg>',
  grip: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="4" r="1.1"/><circle cx="10.5" cy="4" r="1.1"/><circle cx="5.5" cy="8" r="1.1"/><circle cx="10.5" cy="8" r="1.1"/><circle cx="5.5" cy="12" r="1.1"/><circle cx="10.5" cy="12" r="1.1"/></svg>',
};

// ---------- Styles (OKLCH-aware, token-bound, zero rgba leaks) ----------

export function getRichNoteCss() {
  return `
    /* Rich Notes Media Styles — Home Desk v7 */
    :root {
      --hd-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      --hd-ease-inout: cubic-bezier(0.77, 0, 0.175, 1);
    }

    .note-mini-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
      margin-left: 0;
    }

    .note-mini-add-img {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 24px;
      padding: 0 8px;
      border-radius: var(--radius-chip, 9px);
      border: 1px solid var(--butter-border, var(--border, oklch(0.5 0.02 65 / 0.22)));
      background: var(--surface-elev, oklch(0.96 0.012 75));
      color: var(--butter-ink, var(--ink, oklch(0.24 0.02 55)));
      font: 500 11.5px/1 var(--font, Inter, system-ui, sans-serif);
      cursor: pointer;
      transition: transform 140ms var(--hd-ease-out), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .note-mini-add-img svg { width: 13px; height: 13px; flex-shrink: 0; }
    .note-mini-add-img:active { transform: scale(0.97); }
    .note-mini-add-img:focus-visible { outline: 2px solid var(--focus-ring, oklch(0.54 0.14 285 / 0.4)); outline-offset: 1px; }
    @media (hover: hover) and (pointer: fine) {
      .note-mini-add-img:hover {
        background: var(--surface-hover, oklch(0.92 0.015 72));
        border-color: var(--border-strong, oklch(0.5 0.02 65 / 0.36));
        color: var(--ink, oklch(0.24 0.02 55));
      }
    }

    .note-tb-img {
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .note-tb-img svg { width: 14px; height: 14px; flex-shrink: 0; }

    /* Dropzone highlight when dragging image files onto editor */
    .hd-note-drop-active {
      outline: 2px dashed var(--accent, oklch(0.54 0.14 285));
      outline-offset: -4px;
      background-color: var(--accent-soft, oklch(0.54 0.14 285 / 0.12));
    }

    /* Figure wrapper inside contenteditable */
    .hd-note-img {
      position: relative;
      display: block;
      margin: 10px 0;
      padding: 4px;
      border-radius: var(--radius-control, 12px);
      background: var(--well, oklch(0.90 0.015 72 / 0.7));
      border: 1px solid var(--border-subtle, oklch(0.5 0.02 65 / 0.14));
      user-select: none;
      -webkit-user-select: none;
      transition: border-color 160ms ease, box-shadow 160ms ease, opacity 160ms ease;
      box-sizing: border-box;
      max-width: 100%;
      clear: none;
    }
    .hd-note-img img {
      display: block;
      width: 100%;
      height: var(--hd-img-h, auto);
      border-radius: calc(var(--radius-control, 12px) - 4px);
      object-fit: cover;
      pointer-events: none;
      background: var(--surface, oklch(0.95 0.012 75));
      min-height: 44px;
    }
    .hd-note-img.is-loading img {
      opacity: 0.45;
    }
    .hd-note-img.is-missing {
      padding: 14px 12px;
      text-align: center;
      color: var(--ink-muted, oklch(0.52 0.02 60));
      font: 500 12px/1.4 var(--font, Inter, system-ui, sans-serif);
    }
    .hd-note-img.is-selected {
      border-color: var(--accent, oklch(0.54 0.14 285));
      box-shadow: 0 0 0 2px var(--focus-ring, oklch(0.54 0.14 285 / 0.32));
    }
    .hd-note-img.is-dragging {
      opacity: 0.42;
    }

    /* Layout 1: Full width (100% by default, respects custom resize width if dragged) */
    .hd-note-img[data-layout="full"] {
      display: block;
      width: var(--hd-img-w, 100%);
      clear: both;
    }

    /* Layout 2: Inline within text */
    .hd-note-img[data-layout="inline"] {
      display: inline-block;
      vertical-align: middle;
      width: var(--hd-img-w, 160px);
      max-width: 100%;
      margin: 2px 6px;
      float: none;
    }

    /* Layout 3: Float Left (Word wrap left) + legacy side alias */
    .hd-note-img[data-layout="float-left"],
    .hd-note-img[data-layout="side"] {
      float: left;
      width: var(--hd-img-w, 200px);
      max-width: 72%;
      margin: 4px 14px 10px 0;
    }

    /* Layout 4: Block Center */
    .hd-note-img[data-layout="center"] {
      display: block;
      float: none;
      clear: both;
      width: var(--hd-img-w, 260px);
      max-width: 100%;
      margin: 10px auto;
    }

    /* Layout 5: Float Right (Word wrap right) */
    .hd-note-img[data-layout="float-right"] {
      float: right;
      width: var(--hd-img-w, 200px);
      max-width: 72%;
      margin: 4px 0 10px 14px;
    }

    /* 8-point selection resize handles (hidden until selected) */
    .hd-img-h {
      position: absolute;
      z-index: 6;
      opacity: 0;
      pointer-events: none;
      transition: opacity 120ms ease, transform 120ms ease;
    }
    .hd-note-img.is-selected .hd-img-h,
    .hd-note-img.is-resizing .hd-img-h {
      opacity: 1;
      pointer-events: auto;
    }
    .hd-img-h[data-dir="nw"],
    .hd-img-h[data-dir="ne"],
    .hd-img-h[data-dir="se"],
    .hd-img-h[data-dir="sw"] {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--surface-elev, #fff);
      border: 2px solid var(--accent, oklch(0.54 0.14 285));
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.28);
    }
    .hd-img-h[data-dir="nw"] { top: -5px; left: -5px; cursor: nwse-resize; }
    .hd-img-h[data-dir="ne"] { top: -5px; right: -5px; cursor: nesw-resize; }
    .hd-img-h[data-dir="se"] { bottom: -5px; right: -5px; cursor: nwse-resize; }
    .hd-img-h[data-dir="sw"] { bottom: -5px; left: -5px; cursor: nesw-resize; }

    .hd-img-h[data-dir="n"],
    .hd-img-h[data-dir="s"] {
      left: 50%;
      width: 24px;
      height: 6px;
      transform: translateX(-50%);
      border-radius: 99px;
      background: var(--surface-elev, #fff);
      border: 1.5px solid var(--accent, oklch(0.54 0.14 285));
      cursor: ns-resize;
    }
    .hd-img-h[data-dir="n"] { top: -4px; }
    .hd-img-h[data-dir="s"] { bottom: -4px; }

    .hd-img-h[data-dir="e"],
    .hd-img-h[data-dir="w"] {
      top: 50%;
      width: 6px;
      height: 24px;
      transform: translateY(-50%);
      border-radius: 99px;
      background: var(--surface-elev, #fff);
      border: 1.5px solid var(--accent, oklch(0.54 0.14 285));
      cursor: ew-resize;
    }
    .hd-img-h[data-dir="e"] { right: -4px; }
    .hd-img-h[data-dir="w"] { left: -4px; }

    .hd-img-dim {
      position: absolute;
      right: 6px;
      bottom: 6px;
      z-index: 7;
      padding: 2px 6px;
      border-radius: 6px;
      background: oklch(0.14 0.01 260 / 0.84);
      color: #fff;
      font-family: var(--mono, monospace);
      font-size: 10.5px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      pointer-events: none;
    }
    .hd-img-dim[hidden] { display: none !important; }

    /* Subtle drag grip shown only on hover/select */
    .hd-img-grip {
      position: absolute;
      top: 8px;
      left: 8px;
      width: 22px;
      height: 22px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--surface-elev, oklch(0.97 0.01 75 / 0.92));
      border: 1px solid var(--border, oklch(0.5 0.02 65 / 0.2));
      color: var(--ink-secondary, oklch(0.4 0.02 60));
      cursor: grab;
      opacity: 0;
      transition: opacity 140ms ease, transform 140ms var(--hd-ease-out);
      z-index: 3;
    }
    .hd-img-grip:active { cursor: grabbing; transform: scale(0.95); }
    .hd-img-grip svg { width: 12px; height: 12px; }
    @media (hover: hover) and (pointer: fine) {
      .hd-note-img:hover .hd-img-grip,
      .hd-note-img.is-selected .hd-img-grip {
        opacity: 1;
      }
    }

    /* Layout 3: Grid 2–3 in a row */
    .hd-note-img-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
      gap: 8px;
      margin: 10px 0;
      clear: both;
    }
    .hd-note-img-grid[data-cols="2"] {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .hd-note-img-grid[data-cols="3"] {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .hd-note-img-grid .hd-note-img {
      margin: 0;
      width: 100%;
      float: none;
    }
    .hd-note-img-grid .hd-note-img img {
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }
    /* Single grid-mode image before a second one joins */
    .hd-note-img[data-layout="grid"]:not(.hd-note-img-grid .hd-note-img) {
      display: inline-block;
      width: calc(50% - 4px);
      vertical-align: top;
      margin: 4px 4px 4px 0;
    }
    .hd-note-img[data-layout="grid"] img {
      aspect-ratio: 4 / 3;
      object-fit: cover;
    }

    /* Clearfix for editors containing side-floated images */
    .note-mini-editor::after,
    .note-rich::after,
    .hd-fn-editor::after {
      content: "";
      display: table;
      clear: both;
    }

    /* Paragraph drop-target indicator line */
    .hd-drop-before {
      box-shadow: 0 -2px 0 0 var(--accent, oklch(0.54 0.14 285));
    }
    .hd-drop-after {
      box-shadow: 0 2px 0 0 var(--accent, oklch(0.54 0.14 285));
    }

    /* Floating origin-aware mini-toolbar on image click */
    .hd-img-toolbar {
      position: fixed;
      z-index: 2147483640;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 4px;
      border-radius: var(--radius-control, 12px);
      background: var(--surface-elev, oklch(0.97 0.01 75));
      border: 1px solid var(--border-strong, oklch(0.5 0.02 65 / 0.28));
      box-shadow: var(--clay-shadow, 0 10px 28px oklch(0.15 0.02 60 / 0.22));
      color: var(--ink, oklch(0.24 0.02 55));
      font-family: var(--font, Inter, system-ui, sans-serif);
      transform-origin: bottom center;
      opacity: 0;
      transform: translate(-50%, -100%) scale(0.95);
      transition: opacity 150ms var(--hd-ease-out), transform 160ms var(--hd-ease-out);
      pointer-events: none;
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
      height: 28px;
      padding: 0 8px;
      border: none;
      border-radius: calc(var(--radius-control, 12px) - 4px);
      background: transparent;
      color: var(--ink-secondary, oklch(0.42 0.02 60));
      font: 500 12px/1 var(--font, Inter, system-ui, sans-serif);
      cursor: pointer;
      white-space: nowrap;
      transition: transform 130ms var(--hd-ease-out), background-color 130ms ease, color 130ms ease;
    }
    .hd-img-tb-btn svg { width: 14px; height: 14px; flex-shrink: 0; }
    .hd-img-tb-btn.icon-only { padding: 0 7px; }
    .hd-img-tb-btn:active { transform: scale(0.97); }
    .hd-img-tb-btn:focus-visible { outline: 2px solid var(--focus-ring, oklch(0.54 0.14 285 / 0.4)); outline-offset: 1px; }
    .hd-img-tb-btn.is-active {
      background: var(--accent, oklch(0.54 0.14 285));
      color: var(--accent-ink, #fff);
    }
    .hd-img-tb-btn.is-danger:hover {
      color: oklch(0.58 0.2 25);
      background: oklch(0.58 0.2 25 / 0.12);
    }
    @media (hover: hover) and (pointer: fine) {
      .hd-img-tb-btn:not(.is-active):not(.is-danger):hover {
        background: var(--surface-hover, oklch(0.91 0.014 72));
        color: var(--ink, oklch(0.24 0.02 55));
      }
    }
    .hd-img-tb-sep {
      width: 1px;
      height: 16px;
      margin: 0 3px;
      background: var(--border, oklch(0.5 0.02 65 / 0.2));
    }

    /* Full-screen Lightbox */
    .hd-lightbox {
      position: fixed;
      inset: 0;
      z-index: 2147483645;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: oklch(0.11 0.01 260 / 0.86);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      opacity: 0;
      transition: opacity 180ms var(--hd-ease-out);
      font-family: var(--font, Inter, system-ui, sans-serif);
      color: oklch(0.95 0.008 260);
    }
    .hd-lightbox.is-open { opacity: 1; }

    .hd-lb-bar {
      position: absolute;
      top: 16px;
      left: 16px;
      right: 16px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      pointer-events: none;
    }
    .hd-lb-meta {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 6px 12px;
      border-radius: 10px;
      background: oklch(0.18 0.01 260 / 0.78);
      border: 1px solid oklch(1 0 0 / 0.12);
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      color: oklch(0.90 0.008 260);
    }
    .hd-lb-actions {
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      border-radius: 12px;
      background: oklch(0.18 0.01 260 / 0.78);
      border: 1px solid oklch(1 0 0 / 0.12);
    }
    .hd-lb-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-width: 30px;
      height: 30px;
      padding: 0 8px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: oklch(0.92 0.008 260);
      font: 500 12px/1 var(--mono, monospace);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      transition: transform 130ms var(--hd-ease-out), background-color 130ms ease;
    }
    .hd-lb-btn svg { width: 15px; height: 15px; }
    .hd-lb-btn:active { transform: scale(0.95); }
    @media (hover: hover) and (pointer: fine) {
      .hd-lb-btn:hover { background: oklch(1 0 0 / 0.12); }
    }

    .hd-lb-stage {
      position: relative;
      max-width: calc(100vw - 96px);
      max-height: calc(100vh - 120px);
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .hd-lb-img {
      max-width: calc(100vw - 112px);
      max-height: calc(100vh - 128px);
      border-radius: 10px;
      box-shadow: 0 24px 64px oklch(0 0 0 / 0.55);
      transform: scale(0.96);
      transition: transform 200ms var(--hd-ease-out);
      user-select: none;
      -webkit-user-select: none;
    }
    .hd-lightbox.is-open .hd-lb-img {
      transform: scale(var(--lb-zoom, 1));
    }

    .hd-lb-nav {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      width: 40px;
      height: 40px;
      border-radius: 12px;
      border: 1px solid oklch(1 0 0 / 0.14);
      background: oklch(0.18 0.01 260 / 0.78);
      color: oklch(0.95 0.008 260);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: transform 140ms var(--hd-ease-out), background-color 140ms ease;
    }
    .hd-lb-nav svg { width: 18px; height: 18px; }
    .hd-lb-nav.prev { left: 18px; }
    .hd-lb-nav.next { right: 18px; }
    .hd-lb-nav:active { transform: translateY(-50%) scale(0.95); }
    @media (hover: hover) and (pointer: fine) {
      .hd-lb-nav:hover { background: oklch(1 0 0 / 0.16); }
    }

    @media (prefers-reduced-motion: reduce) {
      .hd-img-toolbar, .hd-lightbox, .hd-lb-img, .hd-note-img, .hd-crop-backdrop {
        transition-duration: 0.01ms !important;
      }
    }

    /* Interactive Image Crop Modal */
    .hd-crop-backdrop {
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      background: oklch(0.11 0.01 260 / 0.82);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: var(--font, Inter, system-ui, sans-serif);
      color: var(--ink, oklch(0.95 0.008 260));
    }
    .hd-crop-card {
      width: min(740px, 94vw);
      max-height: 92vh;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 14px 16px;
      border-radius: var(--radius-card, 20px);
      background: var(--surface-elev, oklch(0.2 0.01 260));
      border: 1px solid var(--border-strong, oklch(1 0 0 / 0.16));
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .hd-crop-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .hd-crop-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--ink, #fff);
    }
    .hd-crop-presets {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .hd-crop-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 28px;
      padding: 0 10px;
      border-radius: var(--radius-chip, 8px);
      border: 1px solid var(--border, oklch(0.5 0.02 65 / 0.24));
      background: var(--well, oklch(0.25 0.01 260));
      color: var(--ink-secondary, oklch(0.82 0.01 260));
      font: 500 12px/1 var(--font, Inter, system-ui, sans-serif);
      cursor: pointer;
    }
    .hd-crop-btn svg { width: 13px; height: 13px; }
    .hd-crop-btn:hover { background: var(--surface-hover, oklch(0.3 0.01 260)); color: var(--ink, #fff); }
    .hd-crop-btn.is-active {
      background: var(--accent, oklch(0.54 0.14 285));
      border-color: transparent;
      color: var(--accent-ink, #fff);
    }
    .hd-crop-btn.primary {
      background: var(--accent, oklch(0.54 0.14 285));
      border-color: transparent;
      color: var(--accent-ink, #fff);
      font-weight: 600;
    }
    .hd-crop-stage {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 220px;
      max-height: 62vh;
      background: oklch(0.1 0.01 260 / 0.9);
      border-radius: var(--radius-control, 12px);
      overflow: hidden;
      padding: 12px;
      user-select: none;
    }
    .hd-crop-frame-wrap {
      position: relative;
      display: inline-block;
      line-height: 0;
    }
    .hd-crop-canvas {
      display: block;
      max-width: 100%;
      max-height: 56vh;
      border-radius: 4px;
    }
    .hd-crop-box {
      position: absolute;
      border: 1.5px solid #fff;
      box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.54);
      cursor: move;
      touch-action: none;
    }
    .hd-crop-box::before,
    .hd-crop-box::after {
      content: "";
      position: absolute;
      inset: 0;
      pointer-events: none;
    }
    .hd-crop-box::before {
      border-left: 1px dashed rgba(255, 255, 255, 0.35);
      border-right: 1px dashed rgba(255, 255, 255, 0.35);
      left: 33.33%;
      right: 33.33%;
    }
    .hd-crop-box::after {
      border-top: 1px dashed rgba(255, 255, 255, 0.35);
      border-bottom: 1px dashed rgba(255, 255, 255, 0.35);
      top: 33.33%;
      bottom: 33.33%;
    }
    .hd-crop-handle {
      position: absolute;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #fff;
      border: 2px solid var(--accent, oklch(0.54 0.14 285));
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
    }
    .hd-crop-handle[data-ch="nw"] { top: -6px; left: -6px; cursor: nwse-resize; }
    .hd-crop-handle[data-ch="ne"] { top: -6px; right: -6px; cursor: nesw-resize; }
    .hd-crop-handle[data-ch="se"] { bottom: -6px; right: -6px; cursor: nwse-resize; }
    .hd-crop-handle[data-ch="sw"] { bottom: -6px; left: -6px; cursor: nesw-resize; }
    .hd-crop-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .hd-crop-dims {
      font-family: var(--mono, monospace);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
      color: var(--ink-muted, oklch(0.68 0.01 260));
    }
    .hd-crop-foot-acts {
      display: inline-flex;
      gap: 6px;
    }
  `;
}

export function injectRichNoteStyles(targetRoot = document.head) {
  if (!targetRoot) return;
  const host = targetRoot instanceof ShadowRoot ? targetRoot : document;
  if (host.getElementById && host.getElementById(STYLE_ID)) return;
  if (targetRoot instanceof ShadowRoot && targetRoot.querySelector(`#${STYLE_ID}`)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = getRichNoteCss();
  targetRoot.appendChild(style);
}

// ---------- Figure DOM builder & Serializer ----------
const RESIZE_DIRS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const VALID_LAYOUTS = new Set(['inline', 'float-left', 'center', 'float-right', 'full', 'side', 'grid']);

function ensureFigureControls(fig) {
  if (!fig.querySelector('.hd-img-grip')) {
    const grip = document.createElement('span');
    grip.className = 'hd-img-grip';
    grip.title = 'Перетащить в другое место';
    grip.innerHTML = ICONS.grip;
    fig.appendChild(grip);
  }
  fig.querySelectorAll('.hd-img-resize-e').forEach((el) => el.remove());
  for (const dir of RESIZE_DIRS) {
    if (!fig.querySelector(`.hd-img-h[data-dir="${dir}"]`)) {
      const h = document.createElement('span');
      h.className = 'hd-img-h';
      h.dataset.dir = dir;
      h.title = dir.length === 2 ? 'Пропорциональный размер' : 'Размер (Shift — пропорционально)';
      fig.appendChild(h);
    }
  }
  if (!fig.querySelector('.hd-img-dim')) {
    const dim = document.createElement('span');
    dim.className = 'hd-img-dim';
    dim.hidden = true;
    fig.appendChild(dim);
  }
}

export function createNoteImageFigure({ id, layout = 'full', width = 220, height = 0, alt = '' }) {
  const safeLayout = VALID_LAYOUTS.has(layout) ? layout : 'full';
  const safeWidth = Math.max(64, Math.min(760, Math.round(Number(width) || 220)));
  const safeHeight = Math.max(0, Math.min(900, Math.round(Number(height) || 0)));
  const fig = document.createElement('figure');
  fig.className = 'hd-note-img is-loading';
  fig.setAttribute('contenteditable', 'false');
  fig.setAttribute('draggable', 'true');
  fig.dataset.mediaId = String(id);
  fig.dataset.layout = safeLayout;
  if (safeLayout !== 'full') {
    fig.dataset.width = String(safeWidth);
    fig.style.setProperty('--hd-img-w', `${safeWidth}px`);
  }
  if (safeHeight > 0) {
    fig.dataset.height = String(safeHeight);
    fig.style.setProperty('--hd-img-h', `${safeHeight}px`);
  }

  const img = document.createElement('img');
  img.alt = String(alt || '');
  img.decoding = 'async';
  fig.appendChild(img);

  ensureFigureControls(fig);
  return fig;
}

/**
 * Normalize adjacent `data-layout="grid"` figures into `.hd-note-img-grid` containers
 * (2 or 3 columns), and unwrap any non-grid figures out of grid containers.
 */
export function normalizeImageGrids(editorEl) {
  if (!editorEl) return;

  // 1. Unwrap any figures inside a grid that are no longer in `grid` mode
  editorEl.querySelectorAll('.hd-note-img-grid').forEach((grid) => {
    const figs = Array.from(grid.querySelectorAll(':scope > .hd-note-img'));
    const nonGrid = figs.filter((f) => f.dataset.layout !== 'grid');
    nonGrid.forEach((f) => grid.after(f));
    const remaining = grid.querySelectorAll(':scope > .hd-note-img');
    if (remaining.length === 0) {
      grid.remove();
    } else if (remaining.length === 1) {
      grid.replaceWith(remaining[0]);
    } else {
      grid.dataset.cols = remaining.length >= 3 ? '3' : '2';
    }
  });

  // 2. Group consecutive direct-child grid figures (or adjacent grids)
  let node = editorEl.firstElementChild;
  while (node) {
    const isGridFig = node.classList?.contains('hd-note-img') && node.dataset.layout === 'grid';
    const isGridBox = node.classList?.contains('hd-note-img-grid');
    if (isGridFig || isGridBox) {
      const run = [node];
      let next = node.nextElementSibling;
      while (next) {
        const nextIsFig = next.classList?.contains('hd-note-img') && next.dataset.layout === 'grid';
        const nextIsBox = next.classList?.contains('hd-note-img-grid');
        const nextIsEmptyBr = (next.tagName === 'BR') || (next.tagName === 'DIV' && next.innerHTML.trim() === '<br>');
        if (nextIsFig || nextIsBox) {
          run.push(next);
          next = next.nextElementSibling;
        } else if (nextIsEmptyBr && next.nextElementSibling && (
          (next.nextElementSibling.classList?.contains('hd-note-img') && next.nextElementSibling.dataset.layout === 'grid') ||
          next.nextElementSibling.classList?.contains('hd-note-img-grid')
        )) {
          const skipBr = next;
          next = next.nextElementSibling;
          skipBr.remove();
        } else {
          break;
        }
      }

      const allFigs = [];
      run.forEach((el) => {
        if (el.classList.contains('hd-note-img-grid')) {
          allFigs.push(...el.querySelectorAll(':scope > .hd-note-img'));
        } else {
          allFigs.push(el);
        }
      });

      if (allFigs.length >= 2) {
        const grid = document.createElement('div');
        grid.className = 'hd-note-img-grid';
        grid.setAttribute('contenteditable', 'false');
        grid.dataset.cols = allFigs.length >= 3 ? '3' : '2';
        run[0].before(grid);
        allFigs.forEach((f) => grid.appendChild(f));
        run.forEach((el) => { if (el.parentNode) el.remove(); });
        node = grid.nextElementSibling;
        continue;
      }
    }
    node = node.nextElementSibling;
  }
}

/**
 * Cleanly serialize note HTML for `chrome.storage.local`:
 * strips transient `blob:` / `data:` `src` attributes and ephemeral UI state
 * while keeping lightweight `data-media-id`, `data-layout`, `data-width`.
 */
export function serializeRichNoteHtml(editorEl) {
  if (!editorEl) return '';
  const clone = editorEl.cloneNode(true);
  clone.querySelectorAll('.hd-note-img').forEach((fig) => {
    fig.classList.remove('is-selected', 'is-dragging', 'is-resizing', 'is-loading', 'is-missing');
    fig.removeAttribute('style');
    const dim = fig.querySelector('.hd-img-dim');
    if (dim) dim.hidden = true;
    const img = fig.querySelector('img');
    if (img) {
      img.removeAttribute('src');
    }
  });
  clone.querySelectorAll('.hd-drop-before, .hd-drop-after').forEach((el) => {
    el.classList.remove('hd-drop-before', 'hd-drop-after');
  });
  return clone.innerHTML;
}

/**
 * Hydrate all `.hd-note-img[data-media-id]` elements inside an editor
 * from IndexedDB (or custom async resolver `resolveUrl(mediaId)`).
 */
export async function hydrateRichNoteImages(editorEl, resolveUrl = getNoteImageUrl) {
  if (!editorEl) return;
  const figures = Array.from(editorEl.querySelectorAll('.hd-note-img[data-media-id], .hd-note-img[data-hd-media-id], figure[data-hd-media-id], figure[data-media-id]'));
  await Promise.all(figures.map(async (fig) => {
    const imgExisting = fig.querySelector('img');
    const id = fig.dataset.mediaId || fig.dataset.hdMediaId || imgExisting?.dataset?.hdMediaId || imgExisting?.dataset?.mediaId;
    if (!id) return;
    fig.dataset.mediaId = id;
    fig.dataset.hdMediaId = id;
    fig.setAttribute('contenteditable', 'false');
    fig.setAttribute('draggable', 'true');
    const lyt = fig.dataset.layout || 'full';
    if (fig.dataset.width && (lyt !== 'full' || fig.dataset.resized === '1')) {
      fig.style.setProperty('--hd-img-w', `${Number(fig.dataset.width) || 200}px`);
    }
    if (fig.dataset.height && Number(fig.dataset.height) > 0) {
      fig.style.setProperty('--hd-img-h', `${Number(fig.dataset.height)}px`);
    }
    ensureFigureControls(fig);
    let img = imgExisting;
    if (!img) {
      img = document.createElement('img');
      fig.prepend(img);
    }
    img.dataset.mediaId = id;
    img.dataset.hdMediaId = id;
    if (img.dataset.hydratedId === id && img.getAttribute('src')) {
      fig.classList.remove('is-loading');
      return;
    }
    fig.classList.add('is-loading');
    try {
      const url = await resolveAnyNoteImageUrl(id, resolveUrl);
      if (!url) {
        fig.classList.remove('is-loading');
        fig.classList.add('is-missing');
        img.removeAttribute('src');
        if (!fig.querySelector('.hd-missing-lbl')) {
          const lbl = document.createElement('div');
          lbl.className = 'hd-missing-lbl';
          lbl.textContent = 'Изображение не найдено в локальной базе';
          fig.appendChild(lbl);
        }
        return;
      }
      img.src = url;
      img.dataset.hydratedId = id;
      fig.classList.remove('is-loading', 'is-missing');
      fig.querySelector('.hd-missing-lbl')?.remove();
    } catch (_) {
      fig.classList.remove('is-loading');
    }
  }));
}

// ---------- Full-Screen Lightbox ----------

export function openNoteLightbox({ items, startIndex = 0, mountRoot = document.body, resolveBlob = (id) => resolveAnyNoteImageBlob(id), resolveMeta = (id) => resolveAnyNoteImageMeta(id), toast = null }) {
  if (!items || !items.length) return;
  const host = mountRoot instanceof ShadowRoot ? mountRoot : document.body;
  host.querySelector(`#${LIGHTBOX_ID}`)?.remove();

  let index = Math.max(0, Math.min(items.length - 1, startIndex));
  let zoom = 1;

  const lb = document.createElement('div');
  lb.id = LIGHTBOX_ID;
  lb.className = 'hd-lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', 'Просмотр изображения');
  lb.innerHTML = `
    <div class="hd-lb-bar">
      <div class="hd-lb-meta">
        <span class="hd-lb-counter"></span>
        <span class="hd-lb-info"></span>
      </div>
      <div class="hd-lb-actions">
        <button type="button" class="hd-lb-btn" data-lb="out" title="Уменьшить">${ICONS.zoomOut}</button>
        <button type="button" class="hd-lb-btn" data-lb="reset" title="100%">100%</button>
        <button type="button" class="hd-lb-btn" data-lb="in" title="Увеличить">${ICONS.zoomIn}</button>
        <button type="button" class="hd-lb-btn" data-lb="copy" title="Копировать картинку">${ICONS.copy}</button>
        <button type="button" class="hd-lb-btn" data-lb="download" title="Скачать">${ICONS.download}</button>
        <button type="button" class="hd-lb-btn" data-lb="close" title="Закрыть (Esc)">${ICONS.close}</button>
      </div>
    </div>
    <div class="hd-lb-stage">
      <img class="hd-lb-img" alt="">
    </div>
    ${items.length > 1 ? `
      <button type="button" class="hd-lb-nav prev" data-lb="prev" aria-label="Предыдущее">${ICONS.prev}</button>
      <button type="button" class="hd-lb-nav next" data-lb="next" aria-label="Следующее">${ICONS.next}</button>
    ` : ''}
  `;

  const imgEl = lb.querySelector('.hd-lb-img');
  const counterEl = lb.querySelector('.hd-lb-counter');
  const infoEl = lb.querySelector('.hd-lb-info');
  const resetBtn = lb.querySelector('[data-lb="reset"]');

  const setZoom = (next) => {
    zoom = Math.max(0.5, Math.min(3.5, Math.round(next * 100) / 100));
    imgEl.style.setProperty('--lb-zoom', String(zoom));
    if (resetBtn) resetBtn.textContent = `${Math.round(zoom * 100)}%`;
  };

  const renderSlide = async () => {
    const cur = items[index];
    if (!cur) return;
    setZoom(1);
    imgEl.src = cur.src || '';
    imgEl.alt = cur.alt || '';
    counterEl.textContent = items.length > 1 ? `${index + 1} / ${items.length}` : 'Изображение';
    infoEl.textContent = '';
    if (cur.mediaId && resolveMeta) {
      const meta = await resolveMeta(cur.mediaId);
      if (meta) {
        const parts = [];
        if (meta.width && meta.height) parts.push(`${meta.width}×${meta.height}`);
        if (meta.size) parts.push(formatBytes(meta.size));
        infoEl.textContent = parts.join(' · ');
      }
    }
  };

  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    lb.classList.remove('is-open');
    setTimeout(() => lb.remove(), 160);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'ArrowLeft' && items.length > 1) { e.preventDefault(); index = (index - 1 + items.length) % items.length; renderSlide(); }
    else if (e.key === 'ArrowRight' && items.length > 1) { e.preventDefault(); index = (index + 1) % items.length; renderSlide(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(zoom + 0.25); }
    else if (e.key === '-') { e.preventDefault(); setZoom(zoom - 0.25); }
    else if (e.key === '0') { e.preventDefault(); setZoom(1); }
  };

  lb.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-lb]');
    if (!btn) {
      if (e.target === lb || e.target.classList.contains('hd-lb-stage')) close();
      return;
    }
    const act = btn.dataset.lb;
    if (act === 'close') close();
    else if (act === 'in') setZoom(zoom + 0.25);
    else if (act === 'out') setZoom(zoom - 0.25);
    else if (act === 'reset') setZoom(1);
    else if (act === 'prev') { index = (index - 1 + items.length) % items.length; renderSlide(); }
    else if (act === 'next') { index = (index + 1) % items.length; renderSlide(); }
    else if (act === 'download') {
      const cur = items[index];
      const a = document.createElement('a');
      a.href = cur.src;
      a.download = `home_desk_note_${cur.mediaId || Date.now()}.png`;
      a.click();
    } else if (act === 'copy') {
      const cur = items[index];
      try {
        const blob = cur.mediaId && resolveBlob ? await resolveBlob(cur.mediaId) : await (await fetch(cur.src)).blob();
        if (blob && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
          await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
          if (typeof toast === 'function') toast('Картинка скопирована в буфер');
        }
      } catch (_) {
        if (typeof toast === 'function') toast('Не удалось скопировать изображение');
      }
    }
  });

  lb.addEventListener('wheel', (e) => {
    e.preventDefault();
    setZoom(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  }, { passive: false });

  host.appendChild(lb);
  window.addEventListener('keydown', onKey, true);
  renderSlide();
  requestAnimationFrame(() => lb.classList.add('is-open'));
}

// ---------- Interactive Crop Modal (Canvas -> Blob -> hd_note_media_v1) ----------

async function openNoteCropModal({ fig, editor, item, mountRoot, resolveBlob, resolveUrl, saveBlob, removeBlob, onDone, toast }) {
  const mediaId = fig?.dataset?.mediaId;
  const imgDom = fig?.querySelector('img');
  if (!mediaId || !imgDom) return;

  let srcUrl = imgDom.src || '';
  let revokeTempUrl = null;
  let origName = 'cropped.png';
  try {
    const blob = resolveBlob ? await resolveBlob(mediaId) : null;
    if (blob) {
      srcUrl = URL.createObjectURL(blob);
      revokeTempUrl = srcUrl;
      origName = blob.name || origName;
    }
  } catch (_) {}
  if (!srcUrl) return;

  const imgObj = new Image();
  imgObj.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    imgObj.onload = resolve;
    imgObj.onerror = reject;
    imgObj.src = srcUrl;
  }).catch(() => null);
  if (!imgObj.naturalWidth || !imgObj.naturalHeight) {
    if (revokeTempUrl) URL.revokeObjectURL(revokeTempUrl);
    toast?.('Не удалось загрузить изображение для кадрирования');
    return;
  }

  const host = mountRoot instanceof ShadowRoot ? mountRoot : document.body;
  const backdrop = document.createElement('div');
  backdrop.className = 'hd-crop-backdrop';
  backdrop.innerHTML = `
    <div class="hd-crop-card" role="dialog" aria-modal="true" aria-label="Кадрирование изображения">
      <div class="hd-crop-head">
        <span class="hd-crop-title">Кадрировать изображение</span>
        <div class="hd-crop-presets">
          <button type="button" class="hd-crop-btn is-active" data-aspect="free">Свободно</button>
          <button type="button" class="hd-crop-btn" data-aspect="1">1:1</button>
          <button type="button" class="hd-crop-btn" data-aspect="1.7777778">16:9</button>
          <button type="button" class="hd-crop-btn" data-aspect="1.3333333">4:3</button>
          <button type="button" class="hd-crop-btn" data-crop-act="rotate" title="Повернуть на 90°">${ICONS.rotate}<span>90°</span></button>
        </div>
      </div>
      <div class="hd-crop-stage">
        <div class="hd-crop-frame-wrap">
          <canvas class="hd-crop-canvas"></canvas>
          <div class="hd-crop-box">
            <span class="hd-crop-handle" data-ch="nw"></span>
            <span class="hd-crop-handle" data-ch="ne"></span>
            <span class="hd-crop-handle" data-ch="se"></span>
            <span class="hd-crop-handle" data-ch="sw"></span>
          </div>
        </div>
      </div>
      <div class="hd-crop-foot">
        <span class="hd-crop-dims">0 × 0 px</span>
        <div class="hd-crop-foot-acts">
          <button type="button" class="hd-crop-btn" data-crop-act="reset">Сбросить</button>
          <button type="button" class="hd-crop-btn" data-crop-act="cancel">Отмена</button>
          <button type="button" class="hd-crop-btn primary" data-crop-act="apply">Применить</button>
        </div>
      </div>
    </div>`;
  host.appendChild(backdrop);

  const canvas = backdrop.querySelector('.hd-crop-canvas');
  const ctx2d = canvas.getContext('2d');
  const cropBox = backdrop.querySelector('.hd-crop-box');
  const dimsEl = backdrop.querySelector('.hd-crop-dims');

  let rotation = 0; // 0, 90, 180, 270
  let aspect = null; // null or numeric w/h ratio
  let dispW = 0;
  let dispH = 0;
  let srcRotW = imgObj.naturalWidth;
  let srcRotH = imgObj.naturalHeight;
  let box = { x: 0, y: 0, w: 100, h: 100 };

  const syncBoxDom = () => {
    cropBox.style.left = `${Math.round(box.x)}px`;
    cropBox.style.top = `${Math.round(box.y)}px`;
    cropBox.style.width = `${Math.round(box.w)}px`;
    cropBox.style.height = `${Math.round(box.h)}px`;
    const scale = srcRotW / Math.max(1, dispW);
    const outW = Math.max(1, Math.round(box.w * scale));
    const outH = Math.max(1, Math.round(box.h * scale));
    dimsEl.textContent = `${outW} × ${outH} px`;
  };

  const resetBox = () => {
    if (!aspect) {
      box = { x: Math.round(dispW * 0.05), y: Math.round(dispH * 0.05), w: Math.round(dispW * 0.9), h: Math.round(dispH * 0.9) };
    } else {
      let w = dispW * 0.86;
      let h = w / aspect;
      if (h > dispH * 0.86) {
        h = dispH * 0.86;
        w = h * aspect;
      }
      box = { x: Math.round((dispW - w) / 2), y: Math.round((dispH - h) / 2), w: Math.round(w), h: Math.round(h) };
    }
    syncBoxDom();
  };

  const drawPreview = () => {
    const rot90 = rotation % 180 !== 0;
    srcRotW = rot90 ? imgObj.naturalHeight : imgObj.naturalWidth;
    srcRotH = rot90 ? imgObj.naturalWidth : imgObj.naturalHeight;

    const maxPreviewW = Math.min(680, Math.round(window.innerWidth * 0.82));
    const maxPreviewH = Math.min(440, Math.round(window.innerHeight * 0.54));
    const ratio = Math.min(maxPreviewW / srcRotW, maxPreviewH / srcRotH, 1);
    dispW = Math.max(80, Math.round(srcRotW * ratio));
    dispH = Math.max(80, Math.round(srcRotH * ratio));

    canvas.width = dispW;
    canvas.height = dispH;
    ctx2d.save();
    ctx2d.clearRect(0, 0, dispW, dispH);
    ctx2d.translate(dispW / 2, dispH / 2);
    ctx2d.rotate((rotation * Math.PI) / 180);
    const drawW = rot90 ? dispH : dispW;
    const drawH = rot90 ? dispW : dispH;
    ctx2d.drawImage(imgObj, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx2d.restore();
    resetBox();
  };

  drawPreview();

  const closeModal = () => {
    window.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    if (revokeTempUrl) URL.revokeObjectURL(revokeTempUrl);
  };

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeModal(); }
  };
  window.addEventListener('keydown', onKey, true);

  cropBox.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const handle = e.target.closest('.hd-crop-handle');
    const dir = handle ? handle.dataset.ch : 'move';
    const sx = e.clientX;
    const sy = e.clientY;
    const orig = { ...box };
    const minSize = 24;
    try { cropBox.setPointerCapture(e.pointerId); } catch (_) {}

    const onMove = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (dir === 'move') {
        box.x = Math.max(0, Math.min(dispW - orig.w, orig.x + dx));
        box.y = Math.max(0, Math.min(dispH - orig.h, orig.y + dy));
      } else {
        let nx = orig.x;
        let ny = orig.y;
        let nw = orig.w;
        let nh = orig.h;
        if (dir.includes('e')) nw = Math.max(minSize, Math.min(dispW - orig.x, orig.w + dx));
        if (dir.includes('s')) nh = Math.max(minSize, Math.min(dispH - orig.y, orig.h + dy));
        if (dir.includes('w')) {
          const maxShift = orig.w - minSize;
          const shift = Math.max(-orig.x, Math.min(maxShift, dx));
          nx = orig.x + shift;
          nw = orig.w - shift;
        }
        if (dir.includes('n')) {
          const maxShift = orig.h - minSize;
          const shift = Math.max(-orig.y, Math.min(maxShift, dy));
          ny = orig.y + shift;
          nh = orig.h - shift;
        }
        if (aspect) {
          nh = nw / aspect;
          if (dir.includes('n')) ny = orig.y + orig.h - nh;
          if (ny < 0) {
            nh = orig.y + orig.h;
            nw = nh * aspect;
            ny = 0;
            if (dir.includes('w')) nx = orig.x + orig.w - nw;
          }
          if (ny + nh > dispH) {
            nh = dispH - ny;
            nw = nh * aspect;
            if (dir.includes('w')) nx = orig.x + orig.w - nw;
          }
          if (nx < 0) {
            nx = 0;
            nw = orig.x + orig.w;
            nh = nw / aspect;
            if (dir.includes('n')) ny = orig.y + orig.h - nh;
          }
          if (nx + nw > dispW) {
            nw = dispW - nx;
            nh = nw / aspect;
            if (dir.includes('n')) ny = orig.y + orig.h - nh;
          }
        }
        box = { x: nx, y: ny, w: Math.max(minSize, nw), h: Math.max(minSize, nh) };
      }
      syncBoxDom();
    };

    const onUp = () => {
      cropBox.removeEventListener('pointermove', onMove);
      cropBox.removeEventListener('pointerup', onUp);
      cropBox.removeEventListener('pointercancel', onUp);
    };
    cropBox.addEventListener('pointermove', onMove);
    cropBox.addEventListener('pointerup', onUp);
    cropBox.addEventListener('pointercancel', onUp);
  });

  backdrop.addEventListener('click', async (e) => {
    if (e.target === backdrop) { closeModal(); return; }
    const aspBtn = e.target.closest('[data-aspect]');
    if (aspBtn) {
      backdrop.querySelectorAll('[data-aspect]').forEach((b) => b.classList.toggle('is-active', b === aspBtn));
      aspect = aspBtn.dataset.aspect === 'free' ? null : Number(aspBtn.dataset.aspect);
      resetBox();
      return;
    }
    const actBtn = e.target.closest('[data-crop-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.cropAct;
    if (act === 'cancel') { closeModal(); return; }
    if (act === 'reset') { rotation = 0; drawPreview(); return; }
    if (act === 'rotate') { rotation = (rotation + 90) % 360; drawPreview(); return; }
    if (act === 'apply') {
      actBtn.disabled = true;
      actBtn.textContent = 'Сохранение…';
      try {
        // Render full-resolution rotated source onto temporary canvas, then slice crop rect
        const rot90 = rotation % 180 !== 0;
        const maxSide = 2048;
        const fullScale = Math.min(1, maxSide / Math.max(srcRotW, srcRotH));
        const rW = Math.max(1, Math.round(srcRotW * fullScale));
        const rH = Math.max(1, Math.round(srcRotH * fullScale));

        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = rW;
        rotCanvas.height = rH;
        const rCtx = rotCanvas.getContext('2d');
        rCtx.translate(rW / 2, rH / 2);
        rCtx.rotate((rotation * Math.PI) / 180);
        const dw = rot90 ? rH : rW;
        const dh = rot90 ? rW : rH;
        rCtx.drawImage(imgObj, -dw / 2, -dh / 2, dw, dh);

        const sx = Math.max(0, Math.round((box.x / dispW) * rW));
        const sy = Math.max(0, Math.round((box.y / dispH) * rH));
        const sw = Math.max(16, Math.min(rW - sx, Math.round((box.w / dispW) * rW)));
        const sh = Math.max(16, Math.min(rH - sy, Math.round((box.h / dispH) * rH)));

        const outCanvas = document.createElement('canvas');
        outCanvas.width = sw;
        outCanvas.height = sh;
        outCanvas.getContext('2d').drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

        const croppedBlob = await new Promise((res) => outCanvas.toBlob(res, 'image/png'));
        if (!croppedBlob) throw new Error('Не удалось сформировать изображение');

        const meta = await saveBlob(croppedBlob, {
          name: `crop_${origName.replace(/\.[^.]+$/, '')}.png`,
          noteId: item?.id || '',
          width: sw,
          height: sh,
        });
        fig.dataset.mediaId = meta.id;
        delete fig.dataset.height;
        fig.style.removeProperty('--hd-img-h');
        const nextUrl = await resolveUrl(meta.id);
        if (nextUrl) {
          imgDom.src = nextUrl;
          imgDom.dataset.hydratedId = meta.id;
        }
        if (mediaId && mediaId !== meta.id && !editor.querySelector(`.hd-note-img[data-media-id="${CSS.escape(mediaId)}"]`)) {
          try { await removeBlob(mediaId); } catch (_) {}
        }
        onDone?.();
        toast?.('Кадр обновлён');
        closeModal();
      } catch (err) {
        toast?.(err?.message || 'Ошибка кадрирования');
        actBtn.disabled = false;
        actBtn.textContent = 'Применить';
      }
    }
  });
}

// ---------- Main Widget / Editor Attachment ----------

/**
 * Enhances any Home Desk `note` editor (compact widget, expanded studio, or Floating Note)
 * with Ctrl+V / Drag&Drop / "+ Фото" image insertion, 3 layout modes, edge resize,
 * paragraph Drag&Drop reordering, and full-screen Lightbox.
 */
export function attachRichNoteMedia({
  card,
  editor,
  item = null,
  expanded = false,
  onSync,
  toast = null,
  mountRoot = document.body,
  styleRoot = document.head,
  saveBlob = putNoteImage,
  resolveUrl = (id) => resolveAnyNoteImageUrl(id, getNoteImageUrl),
  resolveBlob = (id) => resolveAnyNoteImageBlob(id, getNoteImageBlob),
  resolveMeta = (id) => resolveAnyNoteImageMeta(id, getNoteImageMeta),
  removeBlob = async (id) => {
    await deleteNoteImage(id).catch(() => {});
    await deleteVaultAsset(id).catch(() => {});
  },
}) {
  if (!editor || editor.dataset.hdRichAttached === '1') return;
  editor.dataset.hdRichAttached = '1';

  injectRichNoteStyles(styleRoot);

  let selectedFig = null;
  let toolbarEl = null;
  let draggedFig = null;
  let dropTarget = null;
  let dropPos = 'after';

  const triggerSync = () => {
    normalizeImageGrids(editor);
    if (typeof onSync === 'function') {
      onSync(serializeRichNoteHtml(editor));
    }
  };

  // --- Hidden file input & "+ Фото" button injection ---
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/*';
  fileInput.multiple = true;
  fileInput.hidden = true;
  (card || editor.parentElement)?.appendChild(fileInput);

  const openFilePicker = () => {
    fileInput.value = '';
    fileInput.click();
  };

  if (card) {
    if (!expanded) {
      const head = card.querySelector('.wg-head');
      const chkBtn = head?.querySelector('.note-mini-add-chk');
      if (head && !head.querySelector('.note-mini-add-img')) {
        const imgBtn = document.createElement('button');
        imgBtn.type = 'button';
        imgBtn.className = 'note-mini-add-img';
        imgBtn.title = 'Вставить картинку (или Ctrl+V)';
        imgBtn.innerHTML = `${ICONS.photo}<span>Фото</span>`;
        imgBtn.addEventListener('mousedown', (e) => e.preventDefault());
        imgBtn.addEventListener('click', (e) => { e.stopPropagation(); openFilePicker(); });
        if (chkBtn) {
          const wrap = document.createElement('div');
          wrap.className = 'note-mini-actions';
          chkBtn.before(wrap);
          wrap.appendChild(imgBtn);
          wrap.appendChild(chkBtn);
        } else {
          head.appendChild(imgBtn);
        }
      }
    } else {
      const chkTbBtn = card.querySelector('.note-tb-chk');
      if (chkTbBtn && !card.querySelector('.note-tb-img')) {
        const imgBtn = document.createElement('button');
        imgBtn.type = 'button';
        imgBtn.className = 'note-tb-btn note-tb-img';
        imgBtn.title = 'Вставить картинку (Ctrl+V или перетащи файл)';
        imgBtn.innerHTML = `${ICONS.photo}<span>+ Фото</span>`;
        imgBtn.addEventListener('mousedown', (e) => e.preventDefault());
        imgBtn.addEventListener('click', (e) => { e.stopPropagation(); openFilePicker(); });
        chkTbBtn.after(imgBtn);
      }
    }
  }

  // --- Insert image files into IndexedDB & Editor ---
  const insertImageFiles = async (files) => {
    const list = Array.from(files || []).filter((f) => f && (f.type || '').startsWith('image/'));
    if (!list.length) return;

    const defaultLayout = list.length >= 2 ? 'grid' : 'full';
    const sel = (editor.getRootNode?.()?.getSelection ? editor.getRootNode().getSelection() : window.getSelection());
    const anchor = sel && sel.rangeCount ? sel.anchorNode : null;
    const inside = anchor && editor.contains(anchor);
    let anchorBlock = null;
    if (inside) {
      let cur = anchor.nodeType === Node.ELEMENT_NODE ? anchor : anchor.parentElement;
      while (cur && cur.parentElement !== editor) cur = cur.parentElement;
      if (cur && cur.parentElement === editor) anchorBlock = cur;
    }

    for (const file of list) {
      try {
        const meta = await saveBlob(file, {
          name: file.name || `paste_${Date.now()}.png`,
          noteId: item?.id || '',
        });
        const fig = createNoteImageFigure({
          id: meta.id,
          layout: defaultLayout,
          width: 220,
          alt: meta.name || '',
        });

        if (anchorBlock && anchorBlock.parentElement === editor) {
          anchorBlock.after(fig);
          anchorBlock = fig;
        } else {
          editor.appendChild(fig);
          anchorBlock = fig;
        }

        // Hydrate immediately
        const url = await resolveUrl(meta.id);
        const img = fig.querySelector('img');
        if (url && img) {
          img.src = url;
          img.dataset.hydratedId = meta.id;
          fig.classList.remove('is-loading');
        }
      } catch (err) {
        if (typeof toast === 'function') toast(err?.message || 'Не удалось вставить картинку');
      }
    }

    // Ensure a trailing editable line after images so user can keep typing easily
    const last = editor.lastElementChild;
    if (last && (last.classList.contains('hd-note-img') || last.classList.contains('hd-note-img-grid'))) {
      const p = document.createElement('div');
      p.innerHTML = '<br>';
      editor.appendChild(p);
    }

    triggerSync();
  };

  fileInput.addEventListener('change', () => {
    if (fileInput.files?.length) insertImageFiles(fileInput.files);
  });

  // --- Ctrl+V Paste image from clipboard ---
  editor.addEventListener('paste', (e) => {
    const dt = e.clipboardData;
    if (!dt) return;
    const imgFiles = [];
    if (dt.items) {
      for (const it of dt.items) {
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) imgFiles.push(f);
        }
      }
    }
    if (imgFiles.length) {
      e.preventDefault();
      insertImageFiles(imgFiles);
    }
  });

  // --- Origin-aware Floating Mini-Toolbar on Image Click ---
  const hideToolbar = () => {
    if (selectedFig) {
      selectedFig.classList.remove('is-selected');
      selectedFig = null;
    }
    if (toolbarEl) {
      toolbarEl.classList.remove('is-open');
    }
  };

  const ensureToolbar = () => {
    if (toolbarEl && toolbarEl.isConnected) return toolbarEl;
    toolbarEl = document.createElement('div');
    toolbarEl.className = 'hd-img-toolbar';
    toolbarEl.setAttribute('role', 'toolbar');
    toolbarEl.setAttribute('aria-label', 'Расположение изображения');
    toolbarEl.innerHTML = `
      <button type="button" class="hd-img-tb-btn icon-only" data-layout="inline" title="В тексте (Inline)">${ICONS.inline}</button>
      <button type="button" class="hd-img-tb-btn icon-only" data-layout="float-left" title="Слева с обтеканием">${ICONS.side}</button>
      <button type="button" class="hd-img-tb-btn icon-only" data-layout="center" title="По центру">${ICONS.center}</button>
      <button type="button" class="hd-img-tb-btn icon-only" data-layout="float-right" title="Справа с обтеканием">${ICONS.floatRight}</button>
      <button type="button" class="hd-img-tb-btn icon-only" data-layout="full" title="Во всю ширину">${ICONS.full}</button>
      <span class="hd-img-tb-sep"></span>
      <button type="button" class="hd-img-tb-btn" data-act="crop" title="Кадрировать и повернуть">${ICONS.crop}<span>Кадр</span></button>
      <button type="button" class="hd-img-tb-btn icon-only" data-act="lightbox" title="На весь экран (2× клик)">${ICONS.expand}</button>
      <button type="button" class="hd-img-tb-btn icon-only is-danger" data-act="delete" title="Удалить картинку">${ICONS.trash}</button>
    `;

    toolbarEl.addEventListener('mousedown', (e) => e.preventDefault());
    toolbarEl.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = e.target.closest('.hd-img-tb-btn');
      if (!btn || !selectedFig) return;

      const layout = btn.dataset.layout;
      const act = btn.dataset.act;

      if (layout) {
        selectedFig.dataset.layout = layout;
        if (layout === 'full') {
          delete selectedFig.dataset.width;
          delete selectedFig.dataset.resized;
          delete selectedFig.dataset.height;
          selectedFig.style.removeProperty('--hd-img-w');
          selectedFig.style.removeProperty('--hd-img-h');
        } else {
          const defW = layout === 'inline' ? 160 : (layout === 'center' ? 260 : 200);
          const w = Number(selectedFig.dataset.width) || defW;
          selectedFig.dataset.width = String(w);
          selectedFig.style.setProperty('--hd-img-w', `${w}px`);
        }
        triggerSync();
        positionToolbar(selectedFig);
        return;
      }

      if (act === 'crop') {
        const fig = selectedFig;
        hideToolbar();
        openNoteCropModal({
          fig,
          editor,
          item,
          mountRoot,
          resolveBlob,
          resolveUrl,
          saveBlob,
          removeBlob,
          onDone: triggerSync,
          toast,
        });
        return;
      }

      if (act === 'lightbox') {
        openLightboxForFigure(selectedFig);
        hideToolbar();
        return;
      }

      if (act === 'delete') {
        const fig = selectedFig;
        const id = fig.dataset.mediaId;
        hideToolbar();
        fig.remove();
        triggerSync();
        if (id && !editor.querySelector(`.hd-note-img[data-media-id="${CSS.escape(id)}"]`)) {
          try { await removeBlob(id); } catch (_) {}
        }
      }
    });

    const host = mountRoot instanceof ShadowRoot ? mountRoot : document.body;
    host.appendChild(toolbarEl);
    return toolbarEl;
  };

  const positionToolbar = (fig) => {
    if (!fig || !fig.isConnected) { hideToolbar(); return; }
    const tb = ensureToolbar();
    const rawLayout = fig.dataset.layout || 'full';
    const curLayout = rawLayout === 'side' ? 'float-left' : rawLayout;
    tb.querySelectorAll('[data-layout]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.layout === curLayout);
    });
    const rect = fig.getBoundingClientRect();
    const cx = Math.max(165, Math.min(window.innerWidth - 165, rect.left + rect.width / 2));
    const top = Math.max(46, rect.top - 8);
    tb.style.left = `${Math.round(cx)}px`;
    tb.style.top = `${Math.round(top)}px`;
    requestAnimationFrame(() => tb.classList.add('is-open'));
  };

  const openLightboxForFigure = (fig) => {
    const allFigs = Array.from(editor.querySelectorAll('.hd-note-img[data-media-id]'));
    const items = allFigs.map((f) => ({
      mediaId: f.dataset.mediaId,
      src: f.querySelector('img')?.src || '',
      alt: f.querySelector('img')?.alt || '',
    })).filter((x) => x.src);
    const startIndex = Math.max(0, allFigs.indexOf(fig));
    openNoteLightbox({
      items,
      startIndex,
      mountRoot,
      resolveBlob,
      resolveMeta,
      toast,
    });
  };

  // --- Click & Double-Click on images ---
  editor.addEventListener('click', (e) => {
    const fig = e.target.closest('.hd-note-img');
    if (!fig) {
      hideToolbar();
      return;
    }
    e.stopPropagation();
    if (selectedFig && selectedFig !== fig) selectedFig.classList.remove('is-selected');
    selectedFig = fig;
    selectedFig.classList.add('is-selected');
    positionToolbar(selectedFig);
  });

  editor.addEventListener('dblclick', (e) => {
    const fig = e.target.closest('.hd-note-img');
    if (!fig) return;
    e.preventDefault();
    e.stopPropagation();
    hideToolbar();
    openLightboxForFigure(fig);
  });

  // Dismiss toolbar on outside click / scroll / Escape
  const rootDoc = editor.getRootNode?.() || document;
  const onOutside = (e) => {
    if (!selectedFig) return;
    const path = e.composedPath ? e.composedPath() : [e.target];
    if (path.includes(selectedFig) || (toolbarEl && path.includes(toolbarEl))) return;
    hideToolbar();
  };
  rootDoc.addEventListener('mousedown', onOutside);
  editor.addEventListener('scroll', () => { if (selectedFig) positionToolbar(selectedFig); }, { passive: true });

  // --- 8-Handle Pointer Resize (Corners proportional, Sides free / Shift proportional) ---
  editor.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.hd-img-h');
    if (!handle) return;
    const fig = handle.closest('.hd-note-img');
    if (!fig) return;
    const dir = handle.dataset.dir || 'se';

    e.preventDefault();
    e.stopPropagation();
    const imgEl = fig.querySelector('img');
    const figRect = fig.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = Math.max(64, figRect.width);
    const startH = Math.max(44, figRect.height);
    const natRatio = (imgEl && imgEl.naturalWidth && imgEl.naturalHeight)
      ? (imgEl.naturalWidth / imgEl.naturalHeight)
      : (startW / startH);
    const lyt = fig.dataset.layout || 'full';
    const maxW = Math.max(140, Math.round(editor.clientWidth * ((lyt === 'float-left' || lyt === 'float-right' || lyt === 'side') ? 0.72 : 0.98)));
    const isCorner = dir.length === 2;
    const dimBadge = fig.querySelector('.hd-img-dim');

    fig.classList.add('is-resizing');
    if (dimBadge) {
      dimBadge.hidden = false;
      dimBadge.textContent = `${Math.round(startW)} × ${Math.round(startH)} px`;
    }
    try { handle.setPointerCapture(e.pointerId); } catch (_) {}

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const keepRatio = isCorner || ev.shiftKey;

      let nextW = startW;
      let nextH = startH;

      if (keepRatio) {
        if (dir === 'n' || dir === 's') {
          const signY = dir.includes('n') ? -1 : 1;
          nextH = Math.max(44, Math.min(720, Math.round(startH + dy * signY)));
          nextW = Math.max(64, Math.min(maxW, Math.round(nextH * natRatio)));
          nextH = Math.round(nextW / natRatio);
        } else {
          const signX = dir.includes('w') ? -1 : 1;
          nextW = Math.max(64, Math.min(maxW, Math.round(startW + dx * signX)));
          nextH = Math.round(nextW / natRatio);
        }
        fig.dataset.width = String(nextW);
        fig.dataset.resized = '1';
        delete fig.dataset.height;
        fig.style.setProperty('--hd-img-w', `${nextW}px`);
        fig.style.removeProperty('--hd-img-h');
      } else {
        if (dir.includes('e') || dir.includes('w')) {
          const signX = dir.includes('w') ? -1 : 1;
          nextW = Math.max(64, Math.min(maxW, Math.round(startW + dx * signX)));
          fig.dataset.width = String(nextW);
          fig.dataset.resized = '1';
          fig.style.setProperty('--hd-img-w', `${nextW}px`);
        }
        if (dir.includes('n') || dir.includes('s')) {
          const signY = dir.includes('n') ? -1 : 1;
          nextH = Math.max(44, Math.min(720, Math.round(startH + dy * signY)));
          fig.dataset.height = String(nextH);
          fig.style.setProperty('--hd-img-h', `${nextH}px`);
        }
      }

      if (dimBadge) {
        const curRect = fig.getBoundingClientRect();
        dimBadge.textContent = `${Math.round(curRect.width)} × ${Math.round(curRect.height)} px`;
      }
      if (selectedFig === fig) positionToolbar(fig);
    };

    const onUp = () => {
      fig.classList.remove('is-resizing');
      if (dimBadge) dimBadge.hidden = true;
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      triggerSync();
    };

    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  });

  // --- Drag & Drop: (A) Reorder images between paragraphs, (B) Drop external image files ---
  const clearDropCue = () => {
    if (dropTarget) {
      dropTarget.classList.remove('hd-drop-before', 'hd-drop-after');
      dropTarget = null;
    }
  };

  editor.addEventListener('dragstart', (e) => {
    const fig = e.target.closest('.hd-note-img');
    if (!fig) return;
    draggedFig = fig;
    hideToolbar();
    fig.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/x-hd-note-media', fig.dataset.mediaId || '1');
  });

  editor.addEventListener('dragend', () => {
    if (draggedFig) draggedFig.classList.remove('is-dragging');
    draggedFig = null;
    clearDropCue();
    editor.classList.remove('hd-note-drop-active');
  });

  editor.addEventListener('dragover', (e) => {
    const hasFiles = e.dataTransfer?.types?.includes('Files');
    if (draggedFig) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      clearDropCue();
      // Find top-level child block of editor under pointer
      let target = e.target;
      while (target && target !== editor && target.parentElement !== editor) {
        target = target.parentElement;
      }
      if (target && target !== editor && target !== draggedFig) {
        const rect = target.getBoundingClientRect();
        dropTarget = target;
        dropPos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        dropTarget.classList.add(dropPos === 'before' ? 'hd-drop-before' : 'hd-drop-after');
      }
      return;
    }
    if (hasFiles) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      editor.classList.add('hd-note-drop-active');
    }
  });

  editor.addEventListener('dragleave', (e) => {
    if (!editor.contains(e.relatedTarget)) {
      editor.classList.remove('hd-note-drop-active');
      clearDropCue();
    }
  });

  editor.addEventListener('drop', (e) => {
    editor.classList.remove('hd-note-drop-active');
    if (draggedFig) {
      e.preventDefault();
      if (dropTarget && dropTarget !== draggedFig && editor.contains(dropTarget)) {
        if (dropPos === 'before') dropTarget.before(draggedFig);
        else dropTarget.after(draggedFig);
        triggerSync();
      }
      clearDropCue();
      return;
    }
    const files = e.dataTransfer?.files;
    if (files && files.length) {
      const hasImg = Array.from(files).some((f) => (f.type || '').startsWith('image/'));
      if (hasImg) {
        e.preventDefault();
        insertImageFiles(files);
      }
    }
  });

  // Initial hydrate on mount
  hydrateRichNoteImages(editor, resolveUrl);

  return {
    openFilePicker,
    insertImageFiles,
    hydrate: () => hydrateRichNoteImages(editor, resolveUrl),
    serialize: () => serializeRichNoteHtml(editor),
    destroy: () => {
      hideToolbar();
      rootDoc.removeEventListener('mousedown', onOutside);
      toolbarEl?.remove();
      fileInput.remove();
      delete editor.dataset.hdRichAttached;
    },
  };
}

/**
 * Helper to sweep orphaned images across the entire Home Desk `state`
 * (call occasionally on newtab startup or after deleting a note widget).
 */
export async function gcNoteMediaForState(state) {
  const active = new Set();
  for (const page of (state?.pages || [])) {
    for (const it of (page?.items || [])) {
      if (it?.type === 'note' && it.html) {
        for (const id of extractMediaIdsFromHtml(it.html)) active.add(id);
      }
    }
  }
  return gcUnusedNoteImages(active);
}

// Expose global reference for non-module callers if needed
if (typeof globalThis !== 'undefined') {
  globalThis.HomeDeskRichNotes = {
    attachRichNoteMedia,
    hydrateRichNoteImages,
    serializeRichNoteHtml,
    normalizeImageGrids,
    createNoteImageFigure,
    openNoteLightbox,
    gcNoteMediaForState,
    injectRichNoteStyles,
    getRichNoteCss,
  };
}
