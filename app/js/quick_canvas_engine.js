// =========================================================================
// Home Desk v7.2 — Quick Canvas Engine (Vector + Image + Eraser Board)
// Used by Quick Canvas widget (widget_sketchpad.js) & Notes Studio (/sketch).
// Tools: select, hand, pen, eraser, arrow, line, rect, ellipse, text (+ images)
// =========================================================================

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 3.0;
const MAX_HISTORY = 60;

const S = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const QC_ICONS = {
  select: S('<path d="M5 3l14 8-6.5 1.8L10 19.5 5 3z"/>'),
  hand: S('<path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10V6a2 2 0 0 0-4 0v8a6 6 0 0 0 12 0v-3a2 2 0 0 0-4 0"/>'),
  pen: S('<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'),
  eraser: S('<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/>'),
  arrow: S('<path d="M5 19L19 5"/><path d="M11 5h8v8"/>'),
  line: S('<path d="M5 19L19 5"/>'),
  rect: S('<rect x="4" y="5" width="16" height="14" rx="2"/>'),
  ellipse: S('<ellipse cx="12" cy="12" rx="8.5" ry="7"/>'),
  text: S('<path d="M4 7V5h16v2M12 5v14M9 19h6"/>'),
  fill: S('<path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/>'),
  palette: S('<circle cx="13.5" cy="6.5" r=".8" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".8" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".8" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.6 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16c3.3 0 6-2.7 6-6 0-4.9-4.5-8.6-10-8.6Z"/>'),
  image: S('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a2 2 0 0 0-2.8 0L6 18"/>'),
  undo: S('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  redo: S('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
  fit: S('<path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/>'),
  copy: S('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  download: S('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>'),
  trash: S('<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>'),
  clear: S('<path d="M18 6 6 18M6 6l12 12"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  minus: S('<path d="M5 12h14"/>'),
};

export const QC_TOOLS = [
  { id: 'select', label: 'Выбор (V / 1)', icon: QC_ICONS.select, compact: true },
  { id: 'hand', label: 'Рука (H / Space)', icon: QC_ICONS.hand, compact: false },
  { id: 'pen', label: 'Карандаш (P / 2)', icon: QC_ICONS.pen, compact: true },
  { id: 'eraser', label: 'Стёрка (E / 3)', icon: QC_ICONS.eraser, compact: true },
  { id: 'arrow', label: 'Стрелка (A / 4)', icon: QC_ICONS.arrow, compact: true },
  { id: 'line', label: 'Линия (L)', icon: QC_ICONS.line, compact: false },
  { id: 'rect', label: 'Прямоугольник (R / 5)', icon: QC_ICONS.rect, compact: true },
  { id: 'ellipse', label: 'Круг / Эллипс (O / 6)', icon: QC_ICONS.ellipse, compact: false },
  { id: 'text', label: 'Текст (T / 7)', icon: QC_ICONS.text, compact: false },
];

const ALL_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const HANDLE_CURSORS = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

const uid = () => `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function readThemePalette() {
  const cs = getComputedStyle(document.documentElement);
  const dark = document.documentElement.dataset.palette?.includes('night')
    || document.documentElement.dataset.palette?.includes('noir')
    || document.documentElement.dataset.theme === 'nothing'
    || document.documentElement.dataset.palette === 'espresso';
  const ink = cs.getPropertyValue('--ink').trim() || (dark ? '#F2F3F5' : '#1E1D1B');
  const accent = cs.getPropertyValue('--accent').trim() || '#E02424';
  const desk = cs.getPropertyValue('--desk').trim() || (dark ? '#111216' : '#F4F1EC');
  const surface = cs.getPropertyValue('--surface').trim() || (dark ? '#181A20' : '#FFFFFF');
  const swatches = Array.from(new Set([
    ink,
    accent,
    '#EF4444',
    '#F97316',
    '#EAB308',
    '#22C55E',
    '#14B8A6',
    '#3B82F6',
    '#8B5CF6',
    '#EC4899',
  ]));
  return {
    ink,
    accent,
    desk,
    surface,
    dot: dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.13)',
    swatches,
  };
}

function distPtSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function getBounds(el) {
  if (!el) return { x: 0, y: 0, w: 0, h: 0 };
  if (el.type === 'pen') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of (el.points || [])) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    if (!Number.isFinite(minX)) return { x: 0, y: 0, w: 0, h: 0 };
    return { x: minX, y: minY, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) };
  }
  if (el.type === 'arrow' || el.type === 'line') {
    const minX = Math.min(el.x, el.x2);
    const minY = Math.min(el.y, el.y2);
    return { x: minX, y: minY, w: Math.max(8, Math.abs(el.x2 - el.x)), h: Math.max(8, Math.abs(el.y2 - el.y)) };
  }
  const w = Math.abs(el.w || 0);
  const h = Math.abs(el.h || 0);
  const x = (el.w || 0) < 0 ? el.x + el.w : el.x;
  const y = (el.h || 0) < 0 ? el.y + el.h : el.y;
  return { x, y, w: Math.max(8, w), h: Math.max(8, h) };
}

function hitTest(el, wx, wy, pad = 8) {
  if (el.type === 'pen') {
    const pts = el.points || [];
    for (let i = 1; i < pts.length; i++) {
      if (distPtSeg(wx, wy, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y) <= pad + (el.width || 3) * 0.6) return true;
    }
    return pts.length === 1 && Math.hypot(wx - pts[0].x, wy - pts[0].y) <= pad + 4;
  }
  if (el.type === 'arrow' || el.type === 'line') {
    return distPtSeg(wx, wy, el.x, el.y, el.x2, el.y2) <= pad + (el.width || 3) * 0.6;
  }
  const b = getBounds(el);
  if (el.type === 'ellipse') {
    const rx = Math.max(4, b.w / 2 + pad);
    const ry = Math.max(4, b.h / 2 + pad);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const norm = ((wx - cx) ** 2) / (rx ** 2) + ((wy - cy) ** 2) / (ry ** 2);
    return norm <= 1;
  }
  return wx >= b.x - pad && wx <= b.x + b.w + pad && wy >= b.y - pad && wy <= b.y + b.h + pad;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function createQuickCanvas(containerEl, opts = {}) {
  if (!containerEl) throw new Error('QuickCanvas requires containerEl');
  const compact = Boolean(opts.compact);
  let theme = readThemePalette();
  let tool = opts.initialTool || 'pen';
  let strokeColor = theme.ink;
  let strokeWidth = 3;
  let fillShapes = false;
  let elements = [];
  let selectedId = null;
  let viewport = { x: 0, y: 0, zoom: 1 };
  let spaceDown = false;
  let interaction = null;
  let eraserCursor = null;
  let hoverHandleCursor = '';
  let popOpen = false;
  let activeTextarea = null;
  let rafId = 0;
  let needsRender = false;
  let destroyed = false;

  const history = [];
  let histIdx = -1;
  const imgCache = new Map();
  const blobStore = new Map();

  const visibleTools = compact ? QC_TOOLS.filter((t) => t.compact) : QC_TOOLS;

  containerEl.innerHTML = `
    <div class="qce-root${compact ? ' is-compact' : ''}">
      <input type="file" class="qce-file-inp" accept="image/*" hidden>
      <div class="qce-stage">
        <canvas class="qce-canvas"></canvas>
        <div class="qce-toolbar" role="toolbar" aria-label="Инструменты холста">
          <div class="qce-tools">
            ${visibleTools.map((t) => `
              <button type="button" class="qce-btn${t.id === tool ? ' is-active' : ''}" data-tool="${t.id}" title="${t.label}">${t.icon}</button>
            `).join('')}
          </div>
          <span class="qce-sep"></span>
          ${compact ? `
            <div class="qce-style-pop-anchor">
              <button type="button" class="qce-btn qce-style-btn" data-act="toggle-style-pop" title="Цвет и толщина (${strokeWidth}px)">
                <span class="qce-cur-dot" style="background:${strokeColor}"></span>
              </button>
              <div class="qce-pop" hidden>
                <div class="qce-pop-row">
                  <div class="qce-swatches"></div>
                  <label class="qce-color-pick" title="Свой цвет">
                    <input type="color" class="qce-color-native" value="#3b82f6">
                    ${QC_ICONS.palette}
                  </label>
                </div>
                <div class="qce-pop-row qce-size-row">
                  <span>Толщина</span>
                  <input type="range" class="qce-w-range" min="1" max="28" step="1" value="${strokeWidth}">
                  <span class="qce-w-val">${strokeWidth}px</span>
                </div>
              </div>
            </div>
            <span class="qce-sep"></span>
            <button type="button" class="qce-btn" data-act="undo" title="Отменить (Ctrl+Z)">${QC_ICONS.undo}</button>
            <button type="button" class="qce-btn" data-act="clear" title="Очистить холст">${QC_ICONS.clear}</button>
            <button type="button" class="qce-btn is-danger" data-act="delete" title="Удалить выбранное (Del)" hidden>${QC_ICONS.trash}</button>
          ` : `
            <button type="button" class="qce-btn" data-act="image" title="Вставить картинку / Ctrl+V">${QC_ICONS.image}</button>
            <button type="button" class="qce-btn" data-act="undo" title="Отменить (Ctrl+Z)">${QC_ICONS.undo}</button>
            <button type="button" class="qce-btn" data-act="redo" title="Повторить (Ctrl+Y)">${QC_ICONS.redo}</button>
            <button type="button" class="qce-btn" data-act="fit" title="Вписать в экран">${QC_ICONS.fit}</button>
            <button type="button" class="qce-btn is-danger" data-act="delete" title="Удалить выбранное (Del)" hidden>${QC_ICONS.trash}</button>
            ${opts.showClear !== false ? `<button type="button" class="qce-btn" data-act="clear" title="Очистить всё">${QC_ICONS.clear}</button>` : ''}
          `}
        </div>
        ${!compact ? `
          <div class="qce-style-dock" role="group" aria-label="Стиль и толщина">
            <div class="qce-dock-block">
              <div class="qce-swatches"></div>
            </div>
            <div class="qce-dock-row">
              <label class="qce-btn qce-color-pick" title="Свой цвет">
                <input type="color" class="qce-color-native" value="#3b82f6">
                ${QC_ICONS.palette}
              </label>
              <button type="button" class="qce-btn qce-fill-btn" data-act="toggle-fill" title="Заливка фигур">${QC_ICONS.fill}</button>
            </div>
            <div class="qce-dock-sep-h"></div>
            <div class="qce-widths">
              <button type="button" class="qce-wbtn" data-w="2" title="Тонкий 2px"><i style="height:2px"></i></button>
              <button type="button" class="qce-wbtn is-active" data-w="5" title="Средний 5px"><i style="height:4px"></i></button>
              <button type="button" class="qce-wbtn" data-w="10" title="Жирный 10px"><i style="height:6px"></i></button>
            </div>
            <div class="qce-dock-row qce-range-row">
              <input type="range" class="qce-w-range" min="1" max="28" step="1" value="${strokeWidth}" aria-label="Толщина">
              <span class="qce-w-val">${strokeWidth}px</span>
            </div>
          </div>
          <div class="qce-zoom-pill">
            <button type="button" data-zoom="-0.2" title="Уменьшить">${QC_ICONS.minus}</button>
            <span class="qce-zoom-val">100%</span>
            <button type="button" data-zoom="0.2" title="Увеличить">${QC_ICONS.plus}</button>
          </div>
        ` : ''}
      </div>
    </div>`;

  const root = containerEl.querySelector('.qce-root');
  const stage = containerEl.querySelector('.qce-stage');
  const canvas = containerEl.querySelector('.qce-canvas');
  const ctx2d = canvas.getContext('2d');
  const swatchesEl = containerEl.querySelector('.qce-swatches');
  const colorNative = containerEl.querySelector('.qce-color-native');
  const curDotEl = containerEl.querySelector('.qce-cur-dot');
  const stylePop = containerEl.querySelector('.qce-pop');
  const fillBtn = containerEl.querySelector('.qce-fill-btn');
  const wRange = containerEl.querySelector('.qce-w-range');
  const wVal = containerEl.querySelector('.qce-w-val');
  const fileInp = containerEl.querySelector('.qce-file-inp');
  const zoomValEl = containerEl.querySelector('.qce-zoom-val');
  const delBtn = containerEl.querySelector('[data-act="delete"]');

  function requestRender() {
    needsRender = true;
    if (!rafId && !destroyed) {
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (needsRender && !destroyed) {
          needsRender = false;
          render();
        }
      });
    }
  }

  function pushHistory() {
    const snap = JSON.stringify(elements);
    if (histIdx >= 0 && history[histIdx] === snap) return;
    history.splice(histIdx + 1);
    history.push(snap);
    if (history.length > MAX_HISTORY) history.shift();
    histIdx = history.length - 1;
  }

  function notifyChange() {
    if (typeof opts.onChange === 'function') {
      opts.onChange(getData());
    }
  }

  function undo() {
    if (histIdx <= 0) return;
    histIdx--;
    elements = JSON.parse(history[histIdx]);
    selectedId = null;
    syncUi();
    requestRender();
    notifyChange();
  }

  function redo() {
    if (histIdx >= history.length - 1) return;
    histIdx++;
    elements = JSON.parse(history[histIdx]);
    selectedId = null;
    syncUi();
    requestRender();
    notifyChange();
  }

  function renderSwatches() {
    if (swatchesEl) {
      swatchesEl.innerHTML = theme.swatches.map((c) => (
        `<button type="button" class="qce-sw${c.toLowerCase() === strokeColor.toLowerCase() ? ' is-active' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`
      )).join('');
    }
    if (curDotEl) curDotEl.style.background = strokeColor;
  }

  function applyColor(nextColor) {
    strokeColor = nextColor;
    renderSwatches();
    if (selectedId) {
      const sel = elements.find((x) => x.id === selectedId);
      if (sel && sel.type !== 'image') {
        sel.color = nextColor;
        pushHistory();
        requestRender();
        notifyChange();
      }
    }
  }

  function applyWidth(nextW) {
    strokeWidth = clamp(Math.round(Number(nextW) || 3), 1, 28);
    if (selectedId) {
      const sel = elements.find((x) => x.id === selectedId);
      if (sel) {
        if (sel.type === 'text') sel.fontSize = clamp(strokeWidth * 3 + 10, 12, 72);
        else if (sel.type !== 'image') sel.width = strokeWidth;
        if (sel.type === 'pen' && Array.isArray(sel.points)) {
          sel.points = sel.points.map((p) => ({ ...p, w: strokeWidth }));
        }
        pushHistory();
        requestRender();
        notifyChange();
      }
    }
    syncUi();
  }

  function syncUi() {
    root.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('is-active', b.dataset.tool === tool));
    root.querySelectorAll('[data-w]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.w) === strokeWidth));
    if (fillBtn) fillBtn.classList.toggle('is-active', fillShapes);
    if (wRange && wRange.value !== String(strokeWidth)) wRange.value = String(strokeWidth);
    if (wVal) wVal.textContent = `${strokeWidth}px`;
    if (curDotEl) curDotEl.style.background = strokeColor;
    if (delBtn) delBtn.hidden = !selectedId;
    if (zoomValEl) zoomValEl.textContent = `${Math.round(viewport.zoom * 100)}%`;

    if (spaceDown || tool === 'hand') canvas.style.cursor = 'grab';
    else if (tool === 'select') canvas.style.cursor = hoverHandleCursor || 'default';
    else if (tool === 'text') canvas.style.cursor = 'text';
    else if (tool === 'eraser') canvas.style.cursor = 'none';
    else canvas.style.cursor = 'crosshair';
  }

  function setTool(nextTool) {
    tool = nextTool;
    eraserCursor = null;
    hoverHandleCursor = '';
    if (tool !== 'select') selectedId = null;
    syncUi();
    requestRender();
  }

  function screenToWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (cx - r.left - r.width / 2) / viewport.zoom + viewport.x,
      y: (cy - r.top - r.height / 2) / viewport.zoom + viewport.y,
    };
  }

  function worldToScreen(wx, wy) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (wx - viewport.x) * viewport.zoom + r.width / 2,
      y: (wy - viewport.y) * viewport.zoom + r.height / 2,
    };
  }

  function resolveImage(el) {
    if (!el.imageKey && !el.dataUrl) return null;
    const key = el.imageKey || el.id;
    let entry = imgCache.get(key);
    if (!entry) {
      entry = { img: new Image(), status: 'loading' };
      imgCache.set(key, entry);
      entry.img.onload = () => { entry.status = 'ready'; requestRender(); };
      entry.img.onerror = () => { entry.status = 'error'; };
      if (el.dataUrl) {
        entry.img.src = el.dataUrl;
      } else if (blobStore.has(key)) {
        entry.url = URL.createObjectURL(blobStore.get(key));
        entry.img.src = entry.url;
      } else if (typeof opts.resolveImageUrl === 'function') {
        Promise.resolve(opts.resolveImageUrl(key)).then((url) => {
          if (url && !destroyed) entry.img.src = url;
        });
      }
    }
    return entry.status === 'ready' ? entry.img : null;
  }

  function drawPenStroke(c, el) {
    const pts = el.points || [];
    if (!pts.length) return;
    c.save();
    c.strokeStyle = el.color || theme.ink;
    c.fillStyle = el.color || theme.ink;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const baseW = el.width || 3;

    if (pts.length === 1) {
      c.beginPath();
      c.arc(pts[0].x, pts[0].y, baseW * 0.55, 0, Math.PI * 2);
      c.fill();
      c.restore();
      return;
    }

    if (pts.length === 2) {
      c.lineWidth = baseW;
      c.beginPath();
      c.moveTo(pts[0].x, pts[0].y);
      c.lineTo(pts[1].x, pts[1].y);
      c.stroke();
      c.restore();
      return;
    }

    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const mx1 = (p0.x + p1.x) * 0.5;
      const my1 = (p0.y + p1.y) * 0.5;
      const mx2 = (p1.x + p2.x) * 0.5;
      const my2 = (p1.y + p2.y) * 0.5;
      c.lineWidth = typeof p1.w === 'number' ? p1.w : baseW;
      c.beginPath();
      if (i === 1) {
        c.moveTo(p0.x, p0.y);
        c.lineTo(mx1, my1);
      } else {
        c.moveTo(mx1, my1);
      }
      c.quadraticCurveTo(p1.x, p1.y, mx2, my2);
      c.stroke();
    }
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    c.lineWidth = typeof last.w === 'number' ? last.w : baseW;
    c.beginPath();
    c.moveTo((prev.x + last.x) * 0.5, (prev.y + last.y) * 0.5);
    c.lineTo(last.x, last.y);
    c.stroke();
    c.restore();
  }

  function drawElement(c, el) {
    c.save();
    const color = el.color || theme.ink;
    const lw = el.width || 3;

    if (el.type === 'pen') {
      drawPenStroke(c, el);
    } else if (el.type === 'rect') {
      const b = getBounds(el);
      c.strokeStyle = color;
      c.lineWidth = lw;
      drawRoundedRect(c, b.x, b.y, b.w, b.h, Math.min(10, Math.min(b.w, b.h) * 0.16));
      if (el.fill) {
        c.globalAlpha = 0.18;
        c.fillStyle = color;
        c.fill();
        c.globalAlpha = 1;
      }
      c.stroke();
    } else if (el.type === 'ellipse') {
      const b = getBounds(el);
      c.strokeStyle = color;
      c.lineWidth = lw;
      c.beginPath();
      c.ellipse(b.x + b.w / 2, b.y + b.h / 2, Math.max(2, b.w / 2), Math.max(2, b.h / 2), 0, 0, Math.PI * 2);
      if (el.fill) {
        c.globalAlpha = 0.18;
        c.fillStyle = color;
        c.fill();
        c.globalAlpha = 1;
      }
      c.stroke();
    } else if (el.type === 'arrow' || el.type === 'line') {
      c.strokeStyle = color;
      c.fillStyle = color;
      c.lineWidth = lw;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(el.x, el.y);
      c.lineTo(el.x2, el.y2);
      c.stroke();
      if (el.type === 'arrow' && el.head !== false) {
        const angle = Math.atan2(el.y2 - el.y, el.x2 - el.x);
        const headLen = Math.max(10, lw * 3.2);
        c.beginPath();
        c.moveTo(el.x2, el.y2);
        c.lineTo(el.x2 - headLen * Math.cos(angle - Math.PI / 7), el.y2 - headLen * Math.sin(angle - Math.PI / 7));
        c.lineTo(el.x2 - headLen * Math.cos(angle + Math.PI / 7), el.y2 - headLen * Math.sin(angle + Math.PI / 7));
        c.closePath();
        c.fill();
      }
    } else if (el.type === 'text') {
      const fontSize = el.fontSize || 16;
      c.font = `500 ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      c.fillStyle = color;
      c.textBaseline = 'top';
      const lines = String(el.text || '').split('\n');
      const lh = fontSize * 1.35;
      lines.forEach((line, i) => c.fillText(line, el.x, el.y + i * lh));
    } else if (el.type === 'image') {
      const b = getBounds(el);
      const img = resolveImage(el);
      if (img) {
        c.drawImage(img, b.x, b.y, b.w, b.h);
      } else {
        c.fillStyle = 'rgba(128,128,128,0.14)';
        c.strokeStyle = 'rgba(128,128,128,0.3)';
        c.fillRect(b.x, b.y, b.w, b.h);
        c.strokeRect(b.x, b.y, b.w, b.h);
      }
    }
    c.restore();
  }

  function getHandleCoords(b, pad) {
    const x1 = b.x - pad;
    const y1 = b.y - pad;
    const x2 = b.x + b.w + pad;
    const y2 = b.y + b.h + pad;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    return [
      ['nw', x1, y1],
      ['n', mx, y1],
      ['ne', x2, y1],
      ['e', x2, my],
      ['se', x2, y2],
      ['s', mx, y2],
      ['sw', x1, y2],
      ['w', x1, my],
    ];
  }

  function drawSelectionBox(c, el) {
    const b = getBounds(el);
    const pad = 6 / viewport.zoom;
    c.save();
    c.strokeStyle = theme.accent;
    c.lineWidth = 1.5 / viewport.zoom;
    c.setLineDash([4 / viewport.zoom, 3 / viewport.zoom]);
    c.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2);
    c.setLineDash([]);
    const hs = 7.5 / viewport.zoom;
    c.fillStyle = '#FFFFFF';
    c.strokeStyle = theme.accent;
    for (const [, hx, hy] of getHandleCoords(b, pad)) {
      c.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
      c.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
    }
    c.restore();
  }

  function render() {
    const rect = stage.getBoundingClientRect();
    const w = Math.max(100, Math.floor(rect.width));
    const h = Math.max(80, Math.floor(rect.height));
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    }

    ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx2d.clearRect(0, 0, w, h);

    // Subtle dot grid
    const step = 24 * viewport.zoom;
    if (step >= 8) {
      const ox = ((w / 2 - viewport.x * viewport.zoom) % step + step) % step;
      const oy = ((h / 2 - viewport.y * viewport.zoom) % step + step) % step;
      ctx2d.fillStyle = theme.dot;
      for (let gx = ox; gx < w; gx += step) {
        for (let gy = oy; gy < h; gy += step) {
          ctx2d.fillRect(gx - 0.75, gy - 0.75, 1.5, 1.5);
        }
      }
    }

    ctx2d.save();
    ctx2d.translate(w / 2, h / 2);
    ctx2d.scale(viewport.zoom, viewport.zoom);
    ctx2d.translate(-viewport.x, -viewport.y);

    for (const el of elements) {
      drawElement(ctx2d, el);
    }
    if (selectedId) {
      const sel = elements.find((x) => x.id === selectedId);
      if (sel) drawSelectionBox(ctx2d, sel);
    }
    if (tool === 'eraser' && eraserCursor) {
      const rad = Math.max(8, strokeWidth * 2.2) / viewport.zoom;
      ctx2d.save();
      ctx2d.strokeStyle = '#EF4444';
      ctx2d.fillStyle = 'rgba(239, 68, 68, 0.12)';
      ctx2d.lineWidth = 1.5 / viewport.zoom;
      ctx2d.beginPath();
      ctx2d.arc(eraserCursor.x, eraserCursor.y, rad, 0, Math.PI * 2);
      ctx2d.fill();
      ctx2d.stroke();
      ctx2d.restore();
    }
    ctx2d.restore();
  }

  function commitInlineText(ta, el, isNew) {
    if (!ta) return;
    const text = ta.value.trim();
    ta.remove();
    activeTextarea = null;
    if (!text) {
      if (!isNew) {
        elements = elements.filter((x) => x.id !== el.id);
        pushHistory();
        notifyChange();
      }
      requestRender();
      return;
    }
    const lines = text.split('\n');
    const fs = el.fontSize || 16;
    el.text = text;
    el.w = Math.max(40, ...lines.map((l) => l.length * fs * 0.58));
    el.h = lines.length * fs * 1.35;
    if (isNew) elements.push(el);
    pushHistory();
    notifyChange();
    requestRender();
  }

  function openInlineText(wx, wy, existingEl = null) {
    if (activeTextarea) activeTextarea.blur();
    const fs = clamp(strokeWidth * 3 + 10, 14, 48);
    const el = existingEl || { id: uid(), type: 'text', x: wx, y: wy, w: 120, h: 24, text: '', fontSize: fs, color: strokeColor };
    const sp = worldToScreen(el.x, el.y);
    const ta = document.createElement('textarea');
    ta.className = 'qce-inline-text';
    ta.value = el.text || '';
    ta.placeholder = 'Текст…';
    ta.style.left = `${Math.max(8, sp.x)}px`;
    ta.style.top = `${Math.max(8, sp.y)}px`;
    ta.style.color = el.color;
    ta.style.fontSize = `${Math.round((el.fontSize || 16) * viewport.zoom)}px`;
    stage.appendChild(ta);
    activeTextarea = ta;
    ta.focus();
    ta.select();

    const finish = () => commitInlineText(ta, el, !existingEl);
    ta.addEventListener('blur', finish, { once: true });
    ta.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        ta.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        ta.value = existingEl ? existingEl.text : '';
        ta.blur();
      }
    });
  }

  async function insertImageBlob(blob) {
    if (!blob) return null;
    const dataUrl = await new Promise((resolve) => {
      const fr = new FileReader();
      fr.onloadend = () => resolve(String(fr.result || ''));
      fr.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const img = await new Promise((resolve) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => resolve(null);
      i.src = dataUrl;
    });
    if (!img) return null;
    const maxDim = 420;
    const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.round((img.naturalWidth || 240) * ratio);
    const h = Math.round((img.naturalHeight || 180) * ratio);
    const key = uid();
    blobStore.set(key, blob);
    const el = {
      id: uid(),
      type: 'image',
      imageKey: key,
      dataUrl,
      x: viewport.x - w / 2,
      y: viewport.y - h / 2,
      w,
      h,
    };
    elements.push(el);
    selectedId = el.id;
    pushHistory();
    syncUi();
    requestRender();
    notifyChange();
    return el;
  }

  function fitToContent(pad = 40) {
    if (!elements.length) {
      viewport = { x: 0, y: 0, zoom: 1 };
      syncUi();
      requestRender();
      return;
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of elements) {
      const b = getBounds(el);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    const r = stage.getBoundingClientRect();
    const cw = Math.max(1, maxX - minX);
    const ch = Math.max(1, maxY - minY);
    const zoom = clamp(Math.min((r.width - pad * 2) / cw, (r.height - pad * 2) / ch, 1.5), MIN_ZOOM, MAX_ZOOM);
    viewport = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom };
    syncUi();
    requestRender();
  }

  async function exportPngBlob() {
    if (!elements.length) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of elements) {
      const b = getBounds(el);
      minX = Math.min(minX, b.x - 16);
      minY = Math.min(minY, b.y - 16);
      maxX = Math.max(maxX, b.x + b.w + 16);
      maxY = Math.max(maxY, b.y + b.h + 16);
    }
    const w = Math.max(120, Math.ceil(maxX - minX));
    const h = Math.max(80, Math.ceil(maxY - minY));
    const off = document.createElement('canvas');
    off.width = w * 2;
    off.height = h * 2;
    const oc = off.getContext('2d');
    oc.scale(2, 2);
    oc.fillStyle = theme.surface;
    oc.fillRect(0, 0, w, h);
    oc.translate(-minX, -minY);
    for (const el of elements) drawElement(oc, el);
    return new Promise((resolve) => off.toBlob((b) => resolve(b), 'image/png'));
  }

  function findResizeHandle(el, wx, wy) {
    if (!el) return null;
    const b = getBounds(el);
    const pad = 6 / viewport.zoom;
    const thr = 10 / viewport.zoom;
    for (const [name, cx, cy] of getHandleCoords(b, pad)) {
      if (Math.hypot(wx - cx, wy - cy) <= thr) return name;
    }
    return null;
  }

  function eraseAt(wx, wy) {
    const rad = Math.max(8, strokeWidth * 2.2) / viewport.zoom;
    const before = elements.length;
    elements = elements.filter((el) => !hitTest(el, wx, wy, rad));
    if (elements.length !== before) {
      if (selectedId && !elements.some((x) => x.id === selectedId)) selectedId = null;
      requestRender();
      return true;
    }
    return false;
  }

  const onPointerDown = (e) => {
    if (popOpen && stylePop) {
      popOpen = false;
      stylePop.hidden = true;
    }
    if (e.button === 1 || spaceDown || tool === 'hand') {
      e.preventDefault();
      interaction = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: viewport.x, vy: viewport.y };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (e.button !== 0) return;
    if (popOpen && stylePop) {
      popOpen = false;
      stylePop.hidden = true;
    }
    const w = screenToWorld(e.clientX, e.clientY);

    if (tool === 'eraser') {
      e.preventDefault();
      eraserCursor = w;
      const changed = eraseAt(w.x, w.y);
      interaction = { kind: 'erase', changed };
      canvas.setPointerCapture(e.pointerId);
      requestRender();
      return;
    }

    if (tool === 'text') {
      e.preventDefault();
      const hitText = [...elements].reverse().find((el) => el.type === 'text' && hitTest(el, w.x, w.y));
      openInlineText(w.x, w.y, hitText || null);
      return;
    }

    if (tool === 'select') {
      const selEl = selectedId ? elements.find((x) => x.id === selectedId) : null;
      const handle = findResizeHandle(selEl, w.x, w.y);
      if (selEl && handle) {
        const origB = getBounds(selEl);
        interaction = {
          kind: 'resize',
          el: selEl,
          handle,
          origB,
          snap: JSON.parse(JSON.stringify(selEl)),
        };
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      const hit = [...elements].reverse().find((el) => hitTest(el, w.x, w.y));
      selectedId = hit ? hit.id : null;
      syncUi();
      requestRender();
      if (hit) {
        interaction = { kind: 'move', el: hit, snap: JSON.parse(JSON.stringify(hit)), sx: w.x, sy: w.y };
        canvas.setPointerCapture(e.pointerId);
      }
      return;
    }

    if (tool === 'pen') {
      const el = {
        id: uid(),
        type: 'pen',
        color: strokeColor,
        width: strokeWidth,
        points: [{ x: w.x, y: w.y, t: performance.now(), w: strokeWidth }],
      };
      elements.push(el);
      interaction = { kind: 'draw-pen', el };
      canvas.setPointerCapture(e.pointerId);
      requestRender();
      return;
    }

    if (tool === 'rect' || tool === 'ellipse') {
      const el = {
        id: uid(),
        type: tool,
        x: w.x,
        y: w.y,
        w: 1,
        h: 1,
        color: strokeColor,
        width: strokeWidth,
        fill: fillShapes,
      };
      elements.push(el);
      interaction = { kind: 'draw-box', el, ox: w.x, oy: w.y };
      canvas.setPointerCapture(e.pointerId);
      requestRender();
      return;
    }

    if (tool === 'arrow' || tool === 'line') {
      const el = {
        id: uid(),
        type: tool,
        head: tool === 'arrow',
        x: w.x,
        y: w.y,
        x2: w.x,
        y2: w.y,
        color: strokeColor,
        width: strokeWidth,
      };
      elements.push(el);
      interaction = { kind: 'draw-arrow', el };
      canvas.setPointerCapture(e.pointerId);
      requestRender();
    }
  };

  const onPointerMove = (e) => {
    const w = screenToWorld(e.clientX, e.clientY);

    if (!interaction) {
      if (tool === 'eraser') {
        eraserCursor = w;
        requestRender();
      } else if (tool === 'select' && selectedId) {
        const selEl = elements.find((x) => x.id === selectedId);
        const h = findResizeHandle(selEl, w.x, w.y);
        const nextCur = h ? (HANDLE_CURSORS[h] || '') : '';
        if (nextCur !== hoverHandleCursor) {
          hoverHandleCursor = nextCur;
          syncUi();
        }
      }
      return;
    }

    if (interaction.kind === 'pan') {
      viewport.x = interaction.vx - (e.clientX - interaction.sx) / viewport.zoom;
      viewport.y = interaction.vy - (e.clientY - interaction.sy) / viewport.zoom;
      requestRender();
      return;
    }

    if (interaction.kind === 'erase') {
      eraserCursor = w;
      if (eraseAt(w.x, w.y)) interaction.changed = true;
      requestRender();
      return;
    }

    if (interaction.kind === 'draw-pen') {
      const pts = interaction.el.points;
      const prev = pts[pts.length - 1];
      const dist = Math.hypot(w.x - prev.x, w.y - prev.y);
      if (dist < 1.4) return;
      const now = performance.now();
      const dt = Math.max(1, now - prev.t);
      const velocity = dist / dt;
      const base = interaction.el.width;
      const targetW = clamp(base * (1.18 - Math.min(0.42, velocity * 0.16)), base * 0.65, base * 1.2);
      const smoothW = prev.w * 0.65 + targetW * 0.35;
      pts.push({ x: w.x, y: w.y, t: now, w: smoothW });
      requestRender();
      return;
    }

    if (interaction.kind === 'draw-box') {
      let dx = w.x - interaction.ox;
      let dy = w.y - interaction.oy;
      if (e.shiftKey) {
        const s = Math.max(Math.abs(dx), Math.abs(dy));
        dx = dx < 0 ? -s : s;
        dy = dy < 0 ? -s : s;
      }
      interaction.el.w = dx;
      interaction.el.h = dy;
      requestRender();
      return;
    }

    if (interaction.kind === 'draw-arrow') {
      let x2 = w.x, y2 = w.y;
      if (e.shiftKey) {
        const dx = w.x - interaction.el.x;
        const dy = w.y - interaction.el.y;
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(dx, dy);
        x2 = interaction.el.x + Math.cos(ang) * len;
        y2 = interaction.el.y + Math.sin(ang) * len;
      }
      interaction.el.x2 = x2;
      interaction.el.y2 = y2;
      requestRender();
      return;
    }

    if (interaction.kind === 'move') {
      const dx = w.x - interaction.sx;
      const dy = w.y - interaction.sy;
      const el = interaction.el;
      const snap = interaction.snap;
      if (el.type === 'pen') {
        el.points = snap.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
      } else if (el.type === 'arrow' || el.type === 'line') {
        el.x = snap.x + dx; el.y = snap.y + dy;
        el.x2 = snap.x2 + dx; el.y2 = snap.y2 + dy;
      } else {
        el.x = snap.x + dx; el.y = snap.y + dy;
      }
      requestRender();
      return;
    }

    if (interaction.kind === 'resize') {
      const { el, handle, origB, snap } = interaction;
      let left = origB.x, top = origB.y, right = origB.x + origB.w, bottom = origB.y + origB.h;
      const minSize = 14;
      if (handle.includes('w')) left = Math.min(right - minSize, w.x);
      if (handle.includes('e')) right = Math.max(left + minSize, w.x);
      if (handle.includes('n')) top = Math.min(bottom - minSize, w.y);
      if (handle.includes('s')) bottom = Math.max(top + minSize, w.y);

      if (el.type === 'image' || (e.shiftKey && handle.length === 2)) {
        const ratio = origB.w / Math.max(1, origB.h);
        if (right - left > (bottom - top) * ratio) {
          const nw = right - left;
          const nh = nw / ratio;
          if (handle.includes('n')) top = bottom - nh;
          else bottom = top + nh;
        } else {
          const nh = bottom - top;
          const nw = nh * ratio;
          if (handle.includes('w')) left = right - nw;
          else right = left + nw;
        }
      }

      const nw = Math.max(minSize, right - left);
      const nh = Math.max(minSize, bottom - top);
      const sx = nw / Math.max(1, origB.w);
      const sy = nh / Math.max(1, origB.h);

      if (el.type === 'pen') {
        el.points = (snap.points || []).map((p) => ({
          ...p,
          x: left + (p.x - origB.x) * sx,
          y: top + (p.y - origB.y) * sy,
        }));
      } else if (el.type === 'arrow' || el.type === 'line') {
        el.x = left + (snap.x - origB.x) * sx;
        el.y = top + (snap.y - origB.y) * sy;
        el.x2 = left + (snap.x2 - origB.x) * sx;
        el.y2 = top + (snap.y2 - origB.y) * sy;
      } else if (el.type === 'text') {
        const nextFs = clamp(Math.round((snap.fontSize || 16) * ((sx + sy) * 0.5)), 10, 96);
        el.fontSize = nextFs;
        const lines = String(el.text || '').split('\n');
        el.x = left;
        el.y = top;
        el.w = Math.max(40, ...lines.map((l) => l.length * nextFs * 0.58));
        el.h = lines.length * nextFs * 1.35;
      } else {
        el.x = left;
        el.y = top;
        el.w = nw;
        el.h = nh;
      }
      requestRender();
    }
  };

  const onPointerUp = (e) => {
    if (!interaction) return;
    const kind = interaction.kind;
    const el = interaction.el;
    const changedErase = interaction.changed;
    interaction = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    syncUi();
    if (kind === 'pan') return;
    if (kind === 'erase') {
      if (changedErase) {
        pushHistory();
        notifyChange();
      }
      syncUi();
      requestRender();
      return;
    }
    if (kind === 'draw-box' && el) {
      const b = getBounds(el);
      if (b.w < 4 && b.h < 4) elements = elements.filter((x) => x.id !== el.id);
      else Object.assign(el, { x: b.x, y: b.y, w: b.w, h: b.h });
    }
    if (kind === 'draw-arrow' && el) {
      if (Math.hypot(el.x2 - el.x, el.y2 - el.y) < 4) elements = elements.filter((x) => x.id !== el.id);
    }
    pushHistory();
    requestRender();
    notifyChange();
  };

  const onPointerLeave = () => {
    if (eraserCursor) {
      eraserCursor = null;
      requestRender();
    }
  };

  const onDblClick = (e) => {
    const w = screenToWorld(e.clientX, e.clientY);
    const hit = [...elements].reverse().find((el) => el.type === 'text' && hitTest(el, w.x, w.y));
    if (hit) openInlineText(hit.x, hit.y, hit);
  };

  const onWheel = (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      viewport.zoom = clamp(viewport.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const after = screenToWorld(e.clientX, e.clientY);
      viewport.x += before.x - after.x;
      viewport.y += before.y - after.y;
      syncUi();
    } else {
      viewport.x += e.deltaX / viewport.zoom;
      viewport.y += e.deltaY / viewport.zoom;
    }
    requestRender();
  };

  const onKeyDown = (e) => {
    if (!root.isConnected || activeTextarea) return;
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    if (e.code === 'Space') { spaceDown = true; syncUi(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.code === 'KeyY') { e.preventDefault(); redo(); return; }
    if (mod && e.code === 'KeyD' && selectedId) {
      e.preventDefault();
      const src = elements.find((x) => x.id === selectedId);
      if (src) {
        const clone = JSON.parse(JSON.stringify(src));
        clone.id = uid();
        if (clone.type === 'pen') clone.points = clone.points.map((p) => ({ ...p, x: p.x + 18, y: p.y + 18 }));
        else { clone.x += 18; clone.y += 18; if (clone.x2 != null) { clone.x2 += 18; clone.y2 += 18; } }
        elements.push(clone);
        selectedId = clone.id;
        pushHistory(); syncUi(); requestRender(); notifyChange();
      }
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
      e.preventDefault();
      elements = elements.filter((x) => x.id !== selectedId);
      selectedId = null;
      pushHistory(); syncUi(); requestRender(); notifyChange();
      return;
    }
    if (!mod && !e.altKey) {
      const map = {
        KeyV: 'select', Digit1: 'select',
        KeyH: 'hand',
        KeyP: 'pen', Digit2: 'pen',
        KeyE: 'eraser', Digit3: 'eraser',
        KeyA: 'arrow', Digit4: 'arrow',
        KeyL: 'line',
        KeyR: 'rect', Digit5: 'rect',
        KeyO: 'ellipse', Digit6: 'ellipse',
        KeyT: 'text', Digit7: 'text',
      };
      const next = map[e.code];
      if (next && (!compact || ['select', 'pen', 'eraser', 'arrow', 'rect'].includes(next))) {
        setTool(next);
      }
    }
  };

  const onKeyUp = (e) => {
    if (e.code === 'Space') { spaceDown = false; syncUi(); }
  };

  const onPaste = (e) => {
    if (!root.isConnected) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const it of items) {
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) { e.preventDefault(); insertImageBlob(f); break; }
      }
    }
  };

  root.addEventListener('click', (e) => {
    const tBtn = e.target.closest('[data-tool]');
    if (tBtn) { setTool(tBtn.dataset.tool); return; }
    const wBtn = e.target.closest('[data-w]');
    if (wBtn) { applyWidth(Number(wBtn.dataset.w)); return; }
    const cBtn = e.target.closest('[data-color]');
    if (cBtn) { applyColor(cBtn.dataset.color); return; }
    const zBtn = e.target.closest('[data-zoom]');
    if (zBtn) { viewport.zoom = clamp(viewport.zoom + Number(zBtn.dataset.zoom), MIN_ZOOM, MAX_ZOOM); syncUi(); requestRender(); return; }
    const act = e.target.closest('[data-act]')?.dataset?.act;
    if (act === 'toggle-style-pop' && stylePop) {
      popOpen = !popOpen;
      stylePop.hidden = !popOpen;
    } else if (act === 'toggle-fill') {
      fillShapes = !fillShapes;
      if (selectedId) {
        const sel = elements.find((x) => x.id === selectedId);
        if (sel && (sel.type === 'rect' || sel.type === 'ellipse')) {
          sel.fill = fillShapes;
          pushHistory(); requestRender(); notifyChange();
        }
      }
      syncUi();
    } else if (act === 'image') {
      fileInp.value = '';
      fileInp.click();
    } else if (act === 'undo') undo();
    else if (act === 'redo') redo();
    else if (act === 'fit') fitToContent();
    else if (act === 'delete' && selectedId) {
      elements = elements.filter((x) => x.id !== selectedId);
      selectedId = null; pushHistory(); syncUi(); requestRender(); notifyChange();
    } else if (act === 'clear') {
      if (!elements.length) return;
      elements = []; selectedId = null; pushHistory(); syncUi(); requestRender(); notifyChange();
    }
  });

  wRange?.addEventListener('input', () => applyWidth(Number(wRange.value)));
  colorNative?.addEventListener('input', () => applyColor(colorNative.value));

  fileInp.addEventListener('change', () => {
    const f = fileInp.files?.[0];
    if (f) insertImageBlob(f);
  });

  stage.addEventListener('dragover', (e) => e.preventDefault());
  stage.addEventListener('drop', (e) => {
    const f = Array.from(e.dataTransfer?.files || []).find((x) => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); insertImageBlob(f); }
  });

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('dblclick', onDblClick);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  if (opts.listenPaste !== false) window.addEventListener('paste', onPaste);

  const ro = new ResizeObserver(() => requestRender());
  ro.observe(stage);

  function loadData(data) {
    elements = Array.isArray(data?.elements) ? JSON.parse(JSON.stringify(data.elements)) : [];
    if (data?.viewport && typeof data.viewport.zoom === 'number') viewport = { ...data.viewport };
    selectedId = null;
    history.length = 0;
    histIdx = -1;
    pushHistory();
    syncUi();
    requestRender();
  }

  function getData() {
    return { elements: JSON.parse(JSON.stringify(elements)), viewport: { ...viewport } };
  }

  renderSwatches();
  if (opts.initialData) loadData(opts.initialData);
  else pushHistory();
  syncUi();
  requestRender();

  return {
    getData,
    loadData,
    exportPngBlob,
    insertImageBlob,
    fitToContent,
    setTool,
    undo,
    redo,
    destroy: () => {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (opts.listenPaste !== false) window.removeEventListener('paste', onPaste);
      for (const entry of imgCache.values()) {
        if (entry.url) URL.revokeObjectURL(entry.url);
      }
      imgCache.clear();
    },
  };
}
