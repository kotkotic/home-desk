// =========================================================================
// Home Desk v7.2 — Image Lightbox Viewer (Windows Photos / Photoshop Style)
// Triggered from Right-Click context menu ("Приблизить и просмотреть · Home Desk").
// Supports cursor-anchored zoom (10%–1000%), drag-to-pan, double-click zoom,
// 90deg rotate, horizontal/vertical flip, Fit / 1:1, copy, open, download.
// =========================================================================
(() => {
  'use strict';
  if (window !== window.top) return;
  if (window.__HD_HOVER_ZOOM_INSTALLED) return;
  window.__HD_HOVER_ZOOM_INSTALLED = true;

  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  const HOST_ID = 'hd-hover-zoom-host';
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 10;

  let allowed = true;
  let isOpen = false;
  let host = null;
  let shadow = null;
  let rootEl = null;
  let stageEl = null;
  let imgEl = null;
  let pctBtn = null;
  let dimsEl = null;
  let toastEl = null;
  let copyBtn = null;
  let toastTimer = 0;

  // Camera state
  let activeSrc = '';
  let activeAlt = '';
  let natW = 0;
  let natH = 0;
  let fitZoom = 1;
  let zoom = 1;
  let tx = 0;
  let ty = 0;
  let rotation = 0;
  let flipX = 1;
  let flipY = 1;

  // Drag / pan state
  let dragging = false;
  let dragMoved = false;
  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let origTx = 0;
  let origTy = 0;

  const SVG = {
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    rotL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>',
    rotR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>',
    flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2.5 2.5"/><polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  };

  function isHostExcluded(hostname, list) {
    if (!hostname || !Array.isArray(list) || !list.length) return false;
    const h = hostname.toLowerCase().replace(/^www\./, '');
    return list.some((r) => {
      const rule = String(r || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      return Boolean(rule) && (h === rule || h.endsWith('.' + rule));
    });
  }

  function syncAllowed(val) {
    if (!val || typeof val !== 'object') { allowed = true; return; }
    allowed = val.modules?.hoverZoom !== false && !isHostExcluded(location.hostname, val.excludedDomains);
    if (!allowed) hide();
  }

  try {
    chrome.storage?.local?.get(MODULES_CFG_KEY, (r) => {
      if (!chrome.runtime?.lastError) syncAllowed(r?.[MODULES_CFG_KEY]);
    });
    chrome.storage?.onChanged?.addListener((c, a) => {
      if (a === 'local' && c[MODULES_CFG_KEY]) syncAllowed(c[MODULES_CFG_KEY].newValue);
    });
  } catch (_) {}

  function clampZoom(z) {
    return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  }

  function effectiveBaseSize() {
    const w = natW || imgEl?.naturalWidth || imgEl?.clientWidth || 640;
    const h = natH || imgEl?.naturalHeight || imgEl?.clientHeight || 480;
    const swapped = Math.abs(rotation % 180) === 90;
    return swapped ? { w: h, h: w } : { w, h };
  }

  function computeFitZoom() {
    const { w, h } = effectiveBaseSize();
    const vw = Math.max(240, window.innerWidth - 72);
    const vh = Math.max(200, window.innerHeight - 136);
    const rawFit = Math.min(vw / Math.max(1, w), vh / Math.max(1, h));
    if (w < 260 && h < 260) {
      return clampZoom(Math.min(rawFit, 2.5));
    }
    return clampZoom(Math.min(rawFit, 1));
  }

  function applyTransform(animate = false) {
    if (!imgEl) return;
    if (natW > 0 && natH > 0) {
      imgEl.style.width = `${natW}px`;
      imgEl.style.height = `${natH}px`;
    } else {
      imgEl.style.width = '';
      imgEl.style.height = '';
    }
    imgEl.style.transition = animate ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
    imgEl.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${zoom}) rotate(${rotation}deg) scale(${flipX}, ${flipY})`;
    if (pctBtn) {
      pctBtn.textContent = `${Math.round(zoom * 100)}%`;
    }
    if (dimsEl) {
      const rw = natW || imgEl.naturalWidth || 0;
      const rh = natH || imgEl.naturalHeight || 0;
      dimsEl.textContent = rw && rh ? `${rw} × ${rh}` : 'Изображение';
    }
  }

  function zoomAt(nextZoom, clientX = window.innerWidth / 2, clientY = window.innerHeight / 2, animate = false) {
    const z0 = zoom;
    const z1 = clampZoom(nextZoom);
    if (Math.abs(z1 - z0) < 0.0005) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const ratio = z1 / z0;
    tx = dx - (dx - tx) * ratio;
    ty = dy - (dy - ty) * ratio;
    zoom = z1;
    applyTransform(animate);
  }

  function resetToFit(animate = true) {
    fitZoom = computeFitZoom();
    zoom = fitZoom;
    tx = 0;
    ty = 0;
    applyTransform(animate);
  }

  function zoomToActual(animate = true) {
    zoom = 1;
    tx = 0;
    ty = 0;
    applyTransform(animate);
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl?.classList.remove('is-show'), 1800);
  }

  async function copyImageOrUrl() {
    if (!activeSrc) return;
    const flashOk = (label) => {
      showToast(label);
      if (copyBtn) {
        const ico = copyBtn.querySelector('.iv-ico');
        if (ico) ico.innerHTML = SVG.check;
        copyBtn.classList.add('is-ok');
        setTimeout(() => {
          if (ico) ico.innerHTML = SVG.copy;
          copyBtn?.classList.remove('is-ok');
        }, 1400);
      }
    };
    try {
      if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = imgEl.naturalWidth;
        canvas.height = imgEl.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(imgEl, 0, 0);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          flashOk('Картинка скопирована');
          return;
        }
      }
    } catch (_) {
      // Cross-origin tainted canvas falls back to fetch / URL copy
    }
    try {
      const resp = await fetch(activeSrc, { mode: 'cors' });
      const blob = await resp.blob();
      if (blob.type.startsWith('image/') && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const pngBlob = blob.type === 'image/png' ? blob : await new Promise((resolve) => {
          const im = new Image();
          im.crossOrigin = 'anonymous';
          im.onload = () => {
            const c = document.createElement('canvas');
            c.width = im.naturalWidth || 1;
            c.height = im.naturalHeight || 1;
            c.getContext('2d').drawImage(im, 0, 0);
            c.toBlob(resolve, 'image/png');
          };
          im.onerror = () => resolve(null);
          im.src = URL.createObjectURL(blob);
        });
        if (pngBlob) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
          flashOk('Картинка скопирована');
          return;
        }
      }
    } catch (_) {}
    try {
      await navigator.clipboard.writeText(activeSrc);
      flashOk('Ссылка на фото скопирована');
    } catch (_) {
      showToast('Не удалось скопировать');
    }
  }

  async function downloadActiveImage() {
    if (!activeSrc) return;
    let filename = 'image.png';
    try {
      const u = new URL(activeSrc);
      const last = u.pathname.split('/').pop();
      if (last && /\.[a-z0-9]{2,5}$/i.test(last)) filename = last;
    } catch (_) {}
    try {
      const resp = await fetch(activeSrc);
      const blob = await resp.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
      showToast('Скачивание запущено');
    } catch (_) {
      const a = document.createElement('a');
      a.href = activeSrc;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener';
      a.click();
      showToast('Открыто для сохранения');
    }
  }

  function ensureMounted() {
    if (host && host.isConnected && shadow) return;
    document.querySelectorAll(`#${HOST_ID}`).forEach((n) => {
      try { n.remove(); } catch (_) {}
    });

    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;display:none;pointer-events:auto;';
    shadow = host.attachShadow({ mode: 'open' });

    const kit = window.HDOverlayThemeKit || null;
    const baseCss = kit ? kit.getBaseCss() : '';

    shadow.innerHTML = `
      <style>
        ${baseCss}
        :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; }
        [hidden] { display: none !important; }
        *, *::before, *::after { box-sizing: border-box; }
        .iv-root {
          position: fixed;
          inset: 0;
          background: rgba(10, 12, 16, 0.90);
          backdrop-filter: blur(20px) saturate(1.25);
          -webkit-backdrop-filter: blur(20px) saturate(1.25);
          font-family: var(--hd-font-sans, "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
          color: #FFFFFF;
          user-select: none;
          overflow: hidden;
        }
        .iv-stage {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          cursor: grab;
          touch-action: none;
        }
        .iv-stage.is-dragging {
          cursor: grabbing;
        }
        .iv-img {
          display: block;
          flex-shrink: 0;
          max-width: none;
          max-height: none;
          transform-origin: center center;
          border-radius: 6px;
          box-shadow: 0 24px 72px rgba(0, 0, 0, 0.56);
          will-change: transform;
          pointer-events: auto;
          background: repeating-conic-gradient(rgba(255,255,255,0.06) 0% 25%, transparent 0% 50%) 50% / 16px 16px;
        }
        .iv-close {
          position: fixed;
          top: 16px;
          right: 16px;
          width: 38px;
          height: 38px;
          display: grid;
          place-items: center;
          border: 1px solid rgba(255, 255, 255, 0.16);
          border-radius: 999px;
          background: rgba(22, 25, 34, 0.86);
          color: #FFFFFF;
          cursor: pointer;
          backdrop-filter: blur(16px);
          transition: background-color 140ms ease, transform 120ms ease;
          z-index: 4;
        }
        .iv-close:hover { background: rgba(42, 46, 60, 0.94); }
        .iv-close:active { transform: scale(0.95); }
        .iv-close svg { width: 17px; height: 17px; }

        .iv-toolbar {
          position: fixed;
          left: 50%;
          bottom: 18px;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 4px;
          max-width: calc(100vw - 24px);
          padding: 6px 8px;
          border-radius: 16px;
          background: rgba(20, 23, 32, 0.90);
          border: 1px solid rgba(255, 255, 255, 0.16);
          box-shadow: 0 18px 48px rgba(0, 0, 0, 0.54), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(22px) saturate(1.3);
          -webkit-backdrop-filter: blur(22px) saturate(1.3);
          overflow-x: auto;
          z-index: 4;
        }
        .iv-btn {
          height: 32px;
          min-width: 32px;
          padding: 0 9px;
          border: 1px solid transparent;
          border-radius: 10px;
          background: transparent;
          color: rgba(255, 255, 255, 0.92);
          font: 500 12px/1 var(--hd-font-sans, "Inter", system-ui, sans-serif);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          cursor: pointer;
          white-space: nowrap;
          transition: background-color 120ms ease, color 120ms ease;
        }
        .iv-btn:hover { background: rgba(255, 255, 255, 0.10); color: #FFFFFF; }
        .iv-btn:active { background: rgba(255, 255, 255, 0.16); }
        .iv-btn.is-ok { color: #7CE8C6; }
        .iv-ico { display: inline-flex; align-items: center; justify-content: center; }
        .iv-btn svg { width: 15px; height: 15px; flex-shrink: 0; }
        .iv-pct {
          min-width: 54px;
          font-variant-numeric: tabular-nums;
          font-weight: 600;
          color: #FFFFFF;
        }
        .iv-sep {
          width: 1px;
          height: 18px;
          margin: 0 3px;
          background: rgba(255, 255, 255, 0.14);
          flex-shrink: 0;
        }
        .iv-dims {
          padding: 0 8px;
          font: 500 11.5px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
          color: rgba(255, 255, 255, 0.68);
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .iv-toast {
          position: fixed;
          top: 20px;
          left: 50%;
          transform: translateX(-50%) translateY(-6px);
          padding: 8px 14px;
          border-radius: 999px;
          background: rgba(20, 23, 32, 0.94);
          border: 1px solid rgba(255, 255, 255, 0.18);
          color: #FFFFFF;
          font-size: 12px;
          font-weight: 500;
          opacity: 0;
          pointer-events: none;
          transition: opacity 150ms ease, transform 150ms ease;
          z-index: 5;
        }
        .iv-toast.is-show {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
      </style>
      <div class="hd-ov-root iv-root" data-theme="liquid" data-palette="liquid-noir">
        <div class="iv-stage" role="dialog" aria-modal="true" aria-label="Просмотр изображения">
          <img class="iv-img" alt="">
        </div>
        <button type="button" class="iv-close" data-act="close" title="Закрыть (Esc)" aria-label="Закрыть">${SVG.close}</button>
        <div class="iv-toast" aria-live="polite"></div>
        <div class="iv-toolbar" role="toolbar" aria-label="Инструменты изображения">
          <button type="button" class="iv-btn" data-act="zoom-out" title="Отдалить (-)">${SVG.minus}</button>
          <button type="button" class="iv-btn iv-pct" data-act="fit" title="Подогнать по экрану (0)">100%</button>
          <button type="button" class="iv-btn" data-act="zoom-in" title="Приблизить (+)">${SVG.plus}</button>
          <span class="iv-sep" aria-hidden="true"></span>
          <button type="button" class="iv-btn" data-act="fit" title="По размеру экрана (0)">${SVG.fit}<span>По экрану</span></button>
          <button type="button" class="iv-btn" data-act="actual" title="Оригинальный размер 1:1 (1)"><span>1:1</span></button>
          <span class="iv-sep" aria-hidden="true"></span>
          <button type="button" class="iv-btn" data-act="rot-ccw" title="Повернуть влево (Shift+R)">${SVG.rotL}</button>
          <button type="button" class="iv-btn" data-act="rot-cw" title="Повернуть вправо (R)">${SVG.rotR}</button>
          <button type="button" class="iv-btn" data-act="flip-x" title="Отразить по горизонтали (H)">${SVG.flip}</button>
          <span class="iv-sep" aria-hidden="true"></span>
          <button type="button" class="iv-btn" data-act="copy" title="Копировать изображение"><span class="iv-ico">${SVG.copy}</span><span>Копировать</span></button>
          <button type="button" class="iv-btn" data-act="open" title="Открыть в новой вкладке">${SVG.open}</button>
          <button type="button" class="iv-btn" data-act="download" title="Скачать изображение">${SVG.download}</button>
          <span class="iv-sep" aria-hidden="true"></span>
          <span class="iv-dims"></span>
        </div>
      </div>
    `;

    rootEl = shadow.querySelector('.iv-root');
    stageEl = shadow.querySelector('.iv-stage');
    imgEl = shadow.querySelector('.iv-img');
    pctBtn = shadow.querySelector('.iv-pct');
    dimsEl = shadow.querySelector('.iv-dims');
    toastEl = shadow.querySelector('.iv-toast');
    copyBtn = shadow.querySelector('[data-act="copy"]');

    if (kit && typeof kit.watchTheme === 'function') {
      try { kit.watchTheme(rootEl); } catch (_) {}
    }

    imgEl.addEventListener('load', () => {
      natW = imgEl.naturalWidth || natW || 0;
      natH = imgEl.naturalHeight || natH || 0;
      resetToFit(false);
    });

    imgEl.addEventListener('dragstart', (e) => e.preventDefault());

    stageEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const step = Math.abs(e.deltaY) < 40 ? (1 + Math.abs(e.deltaY) * 0.008) : 1.18;
      const factor = e.deltaY < 0 ? step : (1 / step);
      zoomAt(zoom * factor, e.clientX, e.clientY, false);
    }, { passive: false });

    stageEl.addEventListener('dblclick', (e) => {
      if (e.target !== imgEl) return;
      e.preventDefault();
      if (Math.abs(zoom - fitZoom) < 0.06) {
        const target = Math.min(MAX_ZOOM, Math.max(2, fitZoom * 2.5));
        zoomAt(target, e.clientX, e.clientY, true);
      } else {
        resetToFit(true);
      }
    });

    stageEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      dragMoved = false;
      activePointerId = e.pointerId;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      origTx = tx;
      origTy = ty;
      stageEl.classList.add('is-dragging');
      try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
    });

    stageEl.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      const dx = e.clientX - dragStartX;
      const dy = e.clientY - dragStartY;
      if (!dragMoved && (Math.abs(dx) > 3 || Math.abs(dy) > 3)) dragMoved = true;
      if (dragMoved) {
        tx = origTx + dx;
        ty = origTy + dy;
        applyTransform(false);
      }
    });

    const endDrag = (e) => {
      if (!dragging || (e.pointerId != null && e.pointerId !== activePointerId)) return;
      const wasClickBackdrop = !dragMoved && e.target === stageEl;
      dragging = false;
      activePointerId = null;
      stageEl.classList.remove('is-dragging');
      try { if (e.pointerId != null) stageEl.releasePointerCapture(e.pointerId); } catch (_) {}
      if (wasClickBackdrop) hide();
    };
    stageEl.addEventListener('pointerup', endDrag);
    stageEl.addEventListener('pointercancel', endDrag);

    rootEl.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'close') hide();
      else if (act === 'zoom-in') zoomAt(zoom * 1.25, window.innerWidth / 2, window.innerHeight / 2, true);
      else if (act === 'zoom-out') zoomAt(zoom / 1.25, window.innerWidth / 2, window.innerHeight / 2, true);
      else if (act === 'fit') resetToFit(true);
      else if (act === 'actual') zoomToActual(true);
      else if (act === 'rot-ccw') { rotation -= 90; applyTransform(true); }
      else if (act === 'rot-cw') { rotation += 90; applyTransform(true); }
      else if (act === 'flip-x') { flipX *= -1; applyTransform(true); }
      else if (act === 'copy') copyImageOrUrl();
      else if (act === 'open' && activeSrc) window.open(activeSrc, '_blank', 'noopener');
      else if (act === 'download') downloadActiveImage();
    });

    (document.documentElement || document.body).appendChild(host);
  }

  function onKeyDown(e) {
    if (!isOpen) return;
    if (e.code === 'Escape') {
      e.preventDefault(); e.stopPropagation(); hide(); return;
    }
    if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+') {
      e.preventDefault(); e.stopPropagation();
      zoomAt(zoom * 1.25, window.innerWidth / 2, window.innerHeight / 2, true);
      return;
    }
    if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-') {
      e.preventDefault(); e.stopPropagation();
      zoomAt(zoom / 1.25, window.innerWidth / 2, window.innerHeight / 2, true);
      return;
    }
    if (e.code === 'Digit0' || e.code === 'Numpad0') {
      e.preventDefault(); e.stopPropagation(); resetToFit(true); return;
    }
    if (e.code === 'Digit1' || e.code === 'Numpad1') {
      e.preventDefault(); e.stopPropagation(); zoomToActual(true); return;
    }
    if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      rotation += e.shiftKey ? -90 : 90;
      applyTransform(true);
      return;
    }
    if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      flipX *= -1;
      applyTransform(true);
      return;
    }
    if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      flipY *= -1;
      applyTransform(true);
      return;
    }
    if (e.code === 'ArrowLeft') { e.preventDefault(); tx += 80; applyTransform(true); }
    else if (e.code === 'ArrowRight') { e.preventDefault(); tx -= 80; applyTransform(true); }
    else if (e.code === 'ArrowUp') { e.preventDefault(); ty += 80; applyTransform(true); }
    else if (e.code === 'ArrowDown') { e.preventDefault(); ty -= 80; applyTransform(true); }
  }

  function show(src, w = 0, h = 0, alt = '') {
    if (!allowed || !src) return;
    ensureMounted();
    activeSrc = src;
    activeAlt = alt || '';
    natW = Number(w) || 0;
    natH = Number(h) || 0;
    rotation = 0;
    flipX = 1;
    flipY = 1;
    tx = 0;
    ty = 0;

    if (!natW || !natH) {
      const domMatch = Array.from(document.querySelectorAll('img')).find((im) => im.currentSrc === src || im.src === src);
      if (domMatch && domMatch.naturalWidth) {
        natW = domMatch.naturalWidth;
        natH = domMatch.naturalHeight;
      }
    }

    imgEl.alt = activeAlt;
    imgEl.src = src;
    if (natW > 0 && natH > 0) {
      resetToFit(false);
    } else {
      zoom = 1;
      applyTransform(false);
    }

    host.style.display = 'block';
    if (!isOpen) {
      isOpen = true;
      window.addEventListener('keydown', onKeyDown, true);
    }
  }

  function hide() {
    if (!host) return;
    host.style.display = 'none';
    if (isOpen) {
      isOpen = false;
      window.removeEventListener('keydown', onKeyDown, true);
    }
    dragging = false;
    activePointerId = null;
    activeSrc = '';
    if (imgEl) imgEl.removeAttribute('src');
  }

  window.addEventListener('resize', () => {
    if (isOpen) {
      fitZoom = computeFitZoom();
      applyTransform(false);
    }
  });

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if ((msg?.type === 'HD_HOVER_ZOOM_SHOW' || msg?.type === 'HD_IMAGE_VIEWER_OPEN') && msg.src) {
        show(msg.src, msg.naturalWidth || 0, msg.naturalHeight || 0, msg.alt || '');
        sendResponse?.({ ok: true, handled: true });
        return false;
      }
      if (msg?.type === 'HD_HOVER_ZOOM_HIDE') {
        hide();
        sendResponse?.({ ok: true, handled: true });
        return false;
      }
      return false;
    });
  }
})();
