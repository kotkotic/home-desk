// =========================================================================
// Home Desk v7.0 — Module 06: Peek Preview + Floating PiP Overlay
// Runs inside an isolated Shadow DOM on top of any website (`window === window.top`).
//
// Features:
// • Alt+Click on any link -> Centered Peek Modal over dimmed backdrop
//   with title, domain, favicon, Open in Tab, Pop out to PiP, Popup fallback, Esc
// • Alt+Shift+Click on any link -> Direct Floating PiP Window
// • Alt+P -> Toggle Floating PiP for current page
// • Floating PiP Engine:
//   1. Native Document Picture-in-Picture API (`window.documentPictureInPicture`)
//      when supported & invoked from a user gesture (always-on-top OS window)
//   2. Dockable In-Page Floating Frame (smooth translate3d drag + 8-edge resize)
//      with resting translucency, collapse-to-header, 1-click return to tab,
//      and 1-click promote to native Document PiP / Chrome popup
//   3. Chrome `popup` window fallback for restricted sites or manual pop-out
// • Auto-harmonizes with active Home Desk theme (Clay, GTA VI, Liquid, Nothing)
// =========================================================================

(() => {
  'use strict';

  // Never run inside subframes (prevents nested Peek inside Peek/PiP)
  if (window !== window.top) return;
  if (window.__HD_PEEK_PIP_INSTALLED) return;
  window.__HD_PEEK_PIP_INSTALLED = true;

  const PREFS_KEY = 'hd:v7:peek_pip_prefs';
  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  const MARGIN = 14;
  let peekModuleAllowed = true;

  function updatePeekAllowed(cfg) {
    if (!cfg || typeof cfg !== 'object') { peekModuleAllowed = true; return; }
    const modOn = !cfg.modules || cfg.modules.peek !== false;
    const host = (location.hostname || '').toLowerCase().replace(/^www\./, '');
    const excluded = Array.isArray(cfg.excludedDomains) && cfg.excludedDomains.some((raw) => {
      const rule = String(raw || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      return Boolean(rule) && (host === rule || host.endsWith('.' + rule));
    });
    peekModuleAllowed = modOn && !excluded;
  }

  try {
    chrome.storage?.local?.get(MODULES_CFG_KEY, (r) => {
      if (!chrome.runtime?.lastError && r?.[MODULES_CFG_KEY]) updatePeekAllowed(r[MODULES_CFG_KEY]);
    });
    chrome.storage?.onChanged?.addListener((changes, area) => {
      if (area === 'local' && changes[MODULES_CFG_KEY]) updatePeekAllowed(changes[MODULES_CFG_KEY].newValue);
    });
  } catch (_) {}
  const MIN_PIP_W = 320;
  const MIN_PIP_H = 220;
  const DEFAULT_PIP_W = 460;
  const DEFAULT_PIP_H = 600;

  // ---------- Crisp Monochrome 1.8px Stroke SVG Icons ----------
  const ICON = {
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/></svg>',
    tab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><rect x="11.5" y="11" width="7" height="5.5" rx="1.2" fill="currentColor" fill-opacity="0.18"/></svg>',
    popup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.2"/><path d="M4 9.5h16"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    ghost: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke-dasharray="3 2.5"/><circle cx="12" cy="12" r="3"/></svg>',
    collapse: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
    reload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><polyline points="20 5 20 11 14 11"/></svg>',
    backTab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  };

  // ---------- Unified Overlay Theme Context ----------
  let lastThemeCtx = { theme: 'nothing', palette: 'nothing-obsidian', accent: '' };
  let prefs = {
    restingDim: true,
    pipFrameBounds: null, // { x, y, w, h }
  };

  let hostEl = null;
  let shadow = null;
  let ovRoot = null;
  let unwatchTheme = null;
  let peekState = null; // { url, title, domain, overlayEl, dialogEl, iframeEl, progressEl, fallbackEl, loadTimer }
  let pipFrameState = null; // { url, title, domain, el, iframeEl, progressEl, x, y, w, h, collapsed, restingDim }
  let docPipWindow = null;

  // ---------- Utilities ----------

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  function safeParseHttpUrl(raw) {
    try {
      const u = new URL(String(raw || ''), location.href);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u;
    } catch (_) {
      return null;
    }
  }

  function domainOf(url) {
    const u = safeParseHttpUrl(url);
    return u ? u.hostname.replace(/^www\./i, '') : '';
  }

  function faviconUrlFor(domain) {
    if (!domain) return '';
    return `https://www.google.com/s2/favicons?sz=32&domain=${encodeURIComponent(domain)}`;
  }

  function isTypingTarget(target) {
    const check = (node) => {
      if (!node || node.nodeType !== 1) return false;
      const tag = node.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (node.isContentEditable) return true;
      if (node.closest && node.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) {
        return true;
      }
      return false;
    };
    if (check(target)) return true;
    let active = document.activeElement;
    while (active) {
      if (check(active)) return true;
      active = active.shadowRoot?.activeElement || null;
    }
    return false;
  }

  function sendBgMessage(payload) {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
        resolve({ ok: false });
        return;
      }
      try {
        chrome.runtime.sendMessage(payload, (resp) => {
          if (chrome.runtime.lastError) {
            resolve({ ok: false });
            return;
          }
          resolve(resp || { ok: false });
        });
      } catch (_) {
        resolve({ ok: false });
      }
    });
  }

  function loadPrefs() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get([PREFS_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        const saved = res && res[PREFS_KEY];
        if (saved && typeof saved === 'object') {
          if (typeof saved.restingDim === 'boolean') prefs.restingDim = saved.restingDim;
          if (saved.pipFrameBounds && typeof saved.pipFrameBounds === 'object') {
            prefs.pipFrameBounds = saved.pipFrameBounds;
          }
        }
      });
    } catch (_) {}
  }

  function savePrefs(patch) {
    prefs = { ...prefs, ...patch };
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get([PREFS_KEY], (res) => {
        const prev = (res && res[PREFS_KEY]) || {};
        chrome.storage.local.set({ [PREFS_KEY]: { ...prev, ...prefs } });
      });
    } catch (_) {}
  }

  async function syncThemeFromHomeDesk() {
    const kit = window.HDOverlayThemeKit || null;
    if (kit) {
      const ctx = await kit.fetchThemeCtx();
      lastThemeCtx = ctx;
      if (ovRoot) kit.applyToRoot(ovRoot, ctx);
      return;
    }
    const resp = await sendBgMessage({ type: 'HD_LAUNCHER_GET_THEME_CTX' });
    if (resp && resp.ok) {
      lastThemeCtx = { theme: resp.theme, palette: resp.palette, accent: resp.accent || '' };
      if (ovRoot) {
        if (resp.theme) ovRoot.setAttribute('data-theme', resp.theme);
        if (resp.palette) ovRoot.setAttribute('data-palette', resp.palette);
      }
    }
  }

  function getDocPipTokens() {
    ensureShadowHost();
    const cs = ovRoot ? getComputedStyle(ovRoot) : null;
    const pick = (v, fb) => (cs && cs.getPropertyValue(v).trim()) || fb;
    return {
      shell: pick('--hd-bg', '#111113'),
      bar: pick('--hd-surface-1', '#18181C'),
      well: pick('--hd-bg', '#0A0A0B'),
      ink: pick('--hd-text-1', '#F3F4F6'),
      muted: pick('--hd-text-muted', '#7C818E'),
      border: pick('--hd-hairline', 'rgba(255,255,255,0.12)'),
      btnHover: pick('--hd-hover', 'rgba(255,255,255,0.08)'),
      accent: pick('--hd-accent', '#D71921'),
      accentSoft: pick('--hd-accent-soft', 'rgba(215,25,33,0.16)'),
      radiusInner: pick('--hd-radius-inner', '8px'),
      radiusBtn: pick('--hd-radius-chip', '6px'),
    };
  }

  // ---------- Shadow DOM Styles (HDOverlayThemeKit + Emil Design-Eng) ----------

  function buildStyles() {
    const kitCss = window.HDOverlayThemeKit ? window.HDOverlayThemeKit.getBaseCss() : '';
    return `
      ${kitCss}
      :host {
        all: initial;
        --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
        --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        color: var(--hd-text-1, #F3F4F6);
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }

      .hd-ov-root {
        --hd-shell: var(--hd-bg);
        --hd-bar: var(--hd-surface-1);
        --hd-well: var(--hd-surface-2);
        --hd-ink: var(--hd-text-1);
        --hd-muted: var(--hd-text-muted);
        --hd-border: var(--hd-hairline);
        --hd-btn-hover: var(--hd-hover);
        --hd-r-outer: var(--hd-radius-outer);
        --hd-r-inner: var(--hd-radius-inner);
        --hd-r-btn: var(--hd-radius-chip);
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      button {
        font-family: inherit;
        color: inherit;
      }

      /* ===== Peek Modal Overlay ===== */
      .peek-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2147483645;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: var(--hd-backdrop);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        opacity: 0;
        transition: opacity 180ms var(--ease-out);
      }

      .peek-backdrop[data-open="true"] {
        opacity: 1;
      }

      .peek-backdrop[data-closing="true"] {
        opacity: 0;
        transition: opacity 140ms var(--ease-out);
      }

      .peek-modal {
        width: min(1040px, calc(100vw - 48px));
        height: min(760px, calc(100vh - 56px));
        display: flex;
        flex-direction: column;
        padding: 6px;
        gap: 6px;
        border-radius: var(--hd-r-outer);
        background: var(--hd-shell);
        border: 1px solid var(--hd-border-strong);
        box-shadow: var(--hd-shadow);
        transform: scale(0.96) translateY(8px);
        opacity: 0;
        transition:
          transform 210ms var(--ease-out),
          opacity 180ms var(--ease-out);
        overflow: hidden;
      }

      .peek-backdrop[data-open="true"] .peek-modal {
        transform: scale(1) translateY(0);
        opacity: 1;
      }

      .peek-backdrop[data-closing="true"] .peek-modal {
        transform: scale(0.97) translateY(4px);
        opacity: 0;
        transition:
          transform 140ms var(--ease-out),
          opacity 140ms var(--ease-out);
      }

      /* ===== Shared Mini-Bar (Inline Flex Slots, Zero Collision) ===== */
      .chrome-bar {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 40px;
        padding: 4px 8px;
        border-radius: var(--hd-r-inner);
        background: var(--hd-bar);
        border: 1px solid var(--hd-border);
        user-select: none;
        flex-shrink: 0;
      }

      .chrome-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }

      .favicon-wrap {
        width: 20px;
        height: 20px;
        border-radius: 5px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--hd-well);
        border: 1px solid var(--hd-border);
        flex-shrink: 0;
        overflow: hidden;
      }

      .favicon-wrap img {
        width: 14px;
        height: 14px;
        display: block;
      }

      .favicon-wrap svg {
        width: 13px;
        height: 13px;
        color: var(--hd-muted);
      }

      .meta-text {
        display: flex;
        align-items: baseline;
        gap: 8px;
        min-width: 0;
        flex: 1;
      }

      .meta-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--hd-ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 58%;
      }

      .meta-domain {
        font-size: 12px;
        font-weight: 500;
        color: var(--hd-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        padding: 2px 7px;
        border-radius: 6px;
        background: var(--hd-well);
        border: 1px solid var(--hd-border);
      }

      .chrome-actions {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }

      .act-btn {
        appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 30px;
        padding: 0 10px;
        border-radius: var(--hd-r-btn);
        border: 1px solid transparent;
        background: transparent;
        color: var(--hd-ink);
        font-size: 12px;
        font-weight: 500;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;
        transition:
          transform 140ms var(--ease-out),
          background-color 140ms ease,
          border-color 140ms ease,
          color 140ms ease;
      }

      .act-btn.icon-only {
        width: 30px;
        padding: 0;
      }

      .act-btn svg {
        width: 15px;
        height: 15px;
        flex-shrink: 0;
      }

      .act-btn .kbd {
        font-size: 10.5px;
        font-weight: 600;
        color: var(--hd-muted);
        padding: 2px 5px;
        border-radius: 5px;
        background: var(--hd-well);
        border: 1px solid var(--hd-border);
      }

      .act-btn.is-active {
        background: var(--hd-accent-soft);
        border-color: var(--hd-accent);
        color: var(--hd-accent);
      }

      .act-btn.primary {
        background: var(--hd-accent-soft);
        border-color: transparent;
        color: var(--hd-accent);
      }

      @media (hover: hover) and (pointer: fine) {
        .act-btn:hover {
          background: var(--hd-btn-hover);
          border-color: var(--hd-border);
        }
        .act-btn.primary:hover {
          border-color: var(--hd-accent);
        }
      }

      .act-btn:active {
        transform: scale(0.96);
      }

      .act-btn:focus-visible {
        outline: 2px solid var(--hd-accent);
        outline-offset: 1px;
      }

      /* Thin Linear Progress Indicator */
      .load-progress {
        position: absolute;
        left: 8px;
        right: 8px;
        bottom: 0;
        height: 2px;
        border-radius: 2px;
        overflow: hidden;
        opacity: 0;
        pointer-events: none;
        transition: opacity 180ms ease;
      }

      .load-progress[data-loading="true"] {
        opacity: 1;
      }

      .load-progress::after {
        content: '';
        position: absolute;
        inset: 0;
        width: 38%;
        background: var(--hd-accent);
        border-radius: 2px;
        animation: hd-indeterminate 1.15s linear infinite;
      }

      @keyframes hd-indeterminate {
        0% { transform: translateX(-110%); }
        100% { transform: translateX(300%); }
      }

      /* ===== Frame Viewport Well ===== */
      .frame-well {
        position: relative;
        flex: 1;
        min-height: 0;
        border-radius: var(--hd-r-inner);
        background: var(--hd-well);
        border: 1px solid var(--hd-border);
        overflow: hidden;
      }

      .preview-iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background: #FFFFFF;
      }

      /* Fallback Notice Bar (non-blocking, appears only if frame fails/blocked) */
      .fallback-banner {
        position: absolute;
        left: 12px;
        right: 12px;
        bottom: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border-radius: var(--hd-r-inner);
        background: var(--hd-bar);
        border: 1px solid var(--hd-border-strong);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.28);
        font-size: 12.5px;
        color: var(--hd-ink);
        opacity: 0;
        transform: translateY(8px);
        pointer-events: none;
        transition: transform 200ms var(--ease-out), opacity 180ms ease;
      }

      .fallback-banner[data-visible="true"] {
        opacity: 1;
        transform: translateY(0);
        pointer-events: auto;
      }

      .fallback-banner-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }

      /* ===== Floating In-Page PiP Window ===== */
      .pip-frame {
        position: fixed;
        top: 0;
        left: 0;
        z-index: 2147483644;
        display: flex;
        flex-direction: column;
        padding: 5px;
        gap: 5px;
        border-radius: var(--hd-r-outer);
        background: var(--hd-shell);
        border: 1px solid var(--hd-border-strong);
        box-shadow: var(--hd-shadow);
        will-change: transform;
        opacity: 1;
        transition: opacity 180ms ease;
      }

      .pip-frame[data-dim="true"] {
        opacity: 0.72;
      }

      @media (hover: hover) and (pointer: fine) {
        .pip-frame[data-dim="true"]:hover,
        .pip-frame[data-dim="true"]:focus-within,
        .pip-frame[data-interacting="true"] {
          opacity: 1;
        }
      }

      .pip-frame[data-collapsed="true"] .frame-well,
      .pip-frame[data-collapsed="true"] .rh {
        display: none;
      }

      .pip-frame .chrome-bar {
        min-height: 36px;
        padding: 3px 6px;
        cursor: grab;
        touch-action: none;
      }

      .pip-frame[data-dragging="true"] .chrome-bar {
        cursor: grabbing;
      }

      .pip-frame[data-interacting="true"] .preview-iframe {
        pointer-events: none;
      }

      .pip-frame .meta-title {
        max-width: 100%;
        font-size: 12.5px;
      }

      /* ===== Hover-Only Resize Handles (Anti-Slop Geometry) ===== */
      .rh {
        position: absolute;
        z-index: 5;
        touch-action: none;
      }

      .rh-n { top: -3px; left: 12px; right: 12px; height: 7px; cursor: ns-resize; }
      .rh-s { bottom: -3px; left: 12px; right: 12px; height: 7px; cursor: ns-resize; }
      .rh-e { right: -3px; top: 12px; bottom: 12px; width: 7px; cursor: ew-resize; }
      .rh-w { left: -3px; top: 12px; bottom: 12px; width: 7px; cursor: ew-resize; }

      .rh-n::after, .rh-s::after, .rh-e::after, .rh-w::after {
        content: '';
        position: absolute;
        border-radius: 2px;
        background: transparent;
        transition: background-color 140ms ease;
      }

      .rh-n::after, .rh-s::after { left: 25%; right: 25%; top: 2px; height: 3px; }
      .rh-e::after, .rh-w::after { top: 25%; bottom: 25%; left: 2px; width: 3px; }

      @media (hover: hover) and (pointer: fine) {
        .rh-n:hover::after, .rh-s:hover::after,
        .rh-e:hover::after, .rh-w:hover::after {
          background: var(--hd-accent);
        }
      }

      .rh-nw, .rh-ne, .rh-sw, .rh-se {
        width: 12px;
        height: 12px;
      }

      .rh-nw { top: -2px; left: -2px; cursor: nwse-resize; border-top: 2px solid transparent; border-left: 2px solid transparent; border-top-left-radius: var(--hd-r-outer); }
      .rh-ne { top: -2px; right: -2px; cursor: nesw-resize; border-top: 2px solid transparent; border-right: 2px solid transparent; border-top-right-radius: var(--hd-r-outer); }
      .rh-sw { bottom: -2px; left: -2px; cursor: nesw-resize; border-bottom: 2px solid transparent; border-left: 2px solid transparent; border-bottom-left-radius: var(--hd-r-outer); }
      .rh-se { bottom: -2px; right: -2px; cursor: nwse-resize; border-bottom: 2px solid transparent; border-right: 2px solid transparent; border-bottom-right-radius: var(--hd-r-outer); }

      @media (hover: hover) and (pointer: fine) {
        .rh-nw:hover, .rh-ne:hover, .rh-sw:hover, .rh-se:hover {
          border-color: var(--hd-accent);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .peek-backdrop,
        .peek-modal,
        .act-btn,
        .fallback-banner,
        .pip-frame {
          transition-duration: 0.01ms !important;
        }
        .load-progress::after {
          animation: none;
          width: 100%;
          opacity: 0.45;
        }
      }
    `;
  }

  function ensureShadowHost() {
    if (hostEl && shadow && ovRoot && document.documentElement.contains(hostEl)) {
      return ovRoot;
    }
    hostEl = document.createElement('div');
    hostEl.id = 'hd-peek-pip-host';
    hostEl.setAttribute('data-home-desk-module', '06_peek_pip');
    shadow = hostEl.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = buildStyles();
    ovRoot = document.createElement('div');
    ovRoot.className = 'hd-ov-root';
    const kit = window.HDOverlayThemeKit || null;
    if (kit) {
      kit.applyToRoot(ovRoot, lastThemeCtx.theme ? lastThemeCtx : kit.resolveFallbackTheme());
      if (typeof unwatchTheme === 'function') {
        try { unwatchTheme(); } catch (_) {}
      }
      unwatchTheme = kit.watchTheme(ovRoot, (ctx) => { lastThemeCtx = ctx; });
    } else {
      ovRoot.setAttribute('data-theme', lastThemeCtx.theme || 'nothing');
      ovRoot.setAttribute('data-palette', lastThemeCtx.palette || 'nothing-obsidian');
    }
    shadow.appendChild(styleEl);
    shadow.appendChild(ovRoot);
    (document.documentElement || document.body).appendChild(hostEl);
    return ovRoot;
  }

  function revokeFrameIfUnused() {
    if (!peekState && !pipFrameState && !docPipWindow) {
      sendBgMessage({ type: 'HD_PEEK_REVOKE_FRAME' });
    }
  }

  // ---------- 1. PEEK MODAL (Alt + Click) ----------

  let peekRequestGen = 0;

  function closePeek(immediate = false) {
    peekRequestGen += 1;
    if (!peekState) return;
    const state = peekState;
    peekState = null;

    if (state.loadTimer) clearTimeout(state.loadTimer);

    const finalize = () => {
      try { state.overlayEl.remove(); } catch (_) {}
      revokeFrameIfUnused();
    };

    if (immediate) {
      finalize();
      return;
    }

    state.overlayEl.setAttribute('data-closing', 'true');
    state.overlayEl.removeAttribute('data-open');
    setTimeout(finalize, 150);
  }

  async function openPeek(rawUrl, rawTitle = '') {
    const parsed = safeParseHttpUrl(rawUrl);
    if (!parsed) return;

    const url = parsed.href;
    const domain = domainOf(url);
    const title = String(rawTitle || '').trim() || domain || url;

    closePeek(true);
    const reqGen = ++peekRequestGen;
    syncThemeFromHomeDesk();

    // Ask background to strip X-Frame-Options / CSP for this tab's sub_frame
    const dnrResp = await sendBgMessage({ type: 'HD_PEEK_ALLOW_FRAME', url });
    if (reqGen !== peekRequestGen) return;

    // Automatic fallback to Chrome popup if DNR is unavailable
    if (dnrResp && dnrResp.dnrActive === false) {
      await sendBgMessage({ type: 'HD_PEEK_OPEN_POPUP', url, mode: 'peek' });
      return;
    }

    const root = ensureShadowHost();
    const overlay = document.createElement('div');
    overlay.className = 'peek-backdrop';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `Предпросмотр: ${title}`);

    const fav = faviconUrlFor(domain);
    overlay.innerHTML = `
      <div class="peek-modal">
        <header class="chrome-bar">
          <div class="chrome-meta">
            <span class="favicon-wrap">
              ${fav ? `<img src="${esc(fav)}" alt="" referrerpolicy="no-referrer">` : ICON.globe}
            </span>
            <div class="meta-text">
              <span class="meta-title" title="${esc(title)}">${esc(title)}</span>
              <span class="meta-domain" title="${esc(url)}">${esc(domain)}</span>
            </div>
          </div>
          <div class="chrome-actions">
            <button type="button" class="act-btn icon-only" data-act="reload" title="Обновить превью" aria-label="Обновить превью">${ICON.reload}</button>
            <button type="button" class="act-btn" data-act="tab" title="Открыть в новой вкладке">
              ${ICON.tab}<span>Во вкладке</span>
            </button>
            <button type="button" class="act-btn primary" data-act="pip" title="Перевести в летающее PiP-окно">
              ${ICON.pip}<span>В PiP-окно</span>
            </button>
            <button type="button" class="act-btn icon-only" data-act="popup" title="Открыть как отдельное мини-окно Chrome" aria-label="Открыть как мини-окно Chrome">${ICON.popup}</button>
            <button type="button" class="act-btn" data-act="close" title="Закрыть (Esc)">
              ${ICON.close}<span class="kbd">Esc</span>
            </button>
          </div>
          <div class="load-progress" data-loading="true"></div>
        </header>
        <div class="frame-well">
          <iframe class="preview-iframe" referrerpolicy="no-referrer-when-downgrade" allow="autoplay; fullscreen; picture-in-picture; clipboard-write"></iframe>
          <div class="fallback-banner" data-visible="false">
            <span>Сайт может ограничивать встроенный предпросмотр.</span>
            <div class="fallback-banner-actions">
              <button type="button" class="act-btn primary" data-act="popup">${ICON.popup}<span>Открыть мини-окном</span></button>
              <button type="button" class="act-btn" data-act="tab">${ICON.tab}<span>Открыть в новой вкладке</span></button>
            </div>
          </div>
        </div>
      </div>
    `;

    const img = overlay.querySelector('.favicon-wrap img');
    if (img) {
      img.addEventListener('error', () => {
        const wrap = img.parentElement;
        if (wrap) wrap.innerHTML = ICON.globe;
      }, { once: true });
    }

    const iframe = overlay.querySelector('.preview-iframe');
    const progressEl = overlay.querySelector('.load-progress');
    const fallbackEl = overlay.querySelector('.fallback-banner');

    let loadTimer = 0;
    const scheduleLoadTimeout = () => {
      clearTimeout(loadTimer);
      loadTimer = setTimeout(() => {
        if (fallbackEl) fallbackEl.setAttribute('data-visible', 'true');
      }, 4500);
    };
    scheduleLoadTimeout();

    iframe.addEventListener('load', () => {
      clearTimeout(loadTimer);
      progressEl.setAttribute('data-loading', 'false');
      // Try reading same-origin / error / about:blank document (JS frame-busting detection)
      try {
        const doc = iframe.contentDocument;
        if (doc) {
          const href = doc.URL || doc.location?.href || '';
          const isBlankOrError =
            href === 'about:blank' ||
            href.startsWith('chrome-error:') ||
            (!doc.body?.children?.length && !doc.body?.textContent?.trim());
          if (isBlankOrError && fallbackEl) {
            fallbackEl.setAttribute('data-visible', 'true');
            return;
          }
          const docTitle = doc.title;
          if (docTitle) {
            const titleNode = overlay.querySelector('.meta-title');
            if (titleNode) {
              titleNode.textContent = docTitle;
              titleNode.title = docTitle;
            }
          }
        }
      } catch (_) {
        // Cross-origin frame loaded normally
      }
    });

    iframe.addEventListener('error', () => {
      progressEl.setAttribute('data-loading', 'false');
      fallbackEl.setAttribute('data-visible', 'true');
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        closePeek();
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'close') {
        closePeek();
      } else if (act === 'reload') {
        progressEl.setAttribute('data-loading', 'true');
        fallbackEl.setAttribute('data-visible', 'false');
        scheduleLoadTimeout();
        if (peekState) peekState.loadTimer = loadTimer;
        iframe.src = url;
      } else if (act === 'tab') {
        sendBgMessage({ type: 'HD_PEEK_OPEN_TAB', url, active: !e.shiftKey });
        closePeek();
      } else if (act === 'popup') {
        sendBgMessage({ type: 'HD_PEEK_OPEN_POPUP', url, mode: 'peek' });
        closePeek();
      } else if (act === 'pip') {
        const curTitle = overlay.querySelector('.meta-title')?.textContent || title;
        closePeek(true);
        openFloatingPip(url, curTitle, { preferDocPip: true });
      }
    });

    root.appendChild(overlay);
    iframe.src = url;

    peekState = {
      url,
      title,
      domain,
      overlayEl: overlay,
      iframeEl: iframe,
      progressEl,
      fallbackEl,
      loadTimer,
    };

    requestAnimationFrame(() => {
      if (peekState && peekState.overlayEl === overlay) {
        overlay.setAttribute('data-open', 'true');
      }
    });
  }

  // ---------- 2. FLOATING PiP ENGINE A: Document Picture-in-Picture API ----------

  function closeDocPip() {
    if (!docPipWindow) return;
    const win = docPipWindow;
    docPipWindow = null;
    try {
      if (!win.closed) win.close();
    } catch (_) {}
    revokeFrameIfUnused();
  }

  async function tryOpenDocumentPip(url, title) {
    if (!('documentPictureInPicture' in window) || !window.documentPictureInPicture?.requestWindow) {
      return false;
    }

    closeDocPip();

    // Call requestWindow() immediately while transient user activation is guaranteed fresh
    let pipWin = null;
    try {
      pipWin = await window.documentPictureInPicture.requestWindow({
        width: prefs.pipFrameBounds?.w || DEFAULT_PIP_W,
        height: prefs.pipFrameBounds?.h || DEFAULT_PIP_H,
        disallowReturnToOpener: false,
      });
    } catch (_) {
      // Missing user gesture or blocked by browser policy
      return false;
    }

    const dnrResp = await sendBgMessage({ type: 'HD_PEEK_ALLOW_FRAME', url });
    if (dnrResp && dnrResp.dnrActive === false) {
      try { if (!pipWin.closed) pipWin.close(); } catch (_) {}
      await sendBgMessage({ type: 'HD_PEEK_OPEN_POPUP', url, mode: 'pip' });
      return true;
    }

    docPipWindow = pipWin;
    const domain = domainOf(url);
    const t = getDocPipTokens();
    let collapsed = false;
    let expandedHeight = pipWin.outerHeight || DEFAULT_PIP_H;
    let restingDim = prefs.restingDim;

    pipWin.document.title = `${title} · Home Desk PiP`;
    const style = pipWin.document.createElement('style');
    style.textContent = `
      :root {
        --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
        --shell: ${t.shell};
        --bar: ${t.bar};
        --well: ${t.well};
        --ink: ${t.ink};
        --muted: ${t.muted};
        --border: ${t.border};
        --btn-hover: ${t.btnHover};
        --accent: ${t.accent};
        --accent-soft: ${t.accentSoft};
        --r-inner: ${t.radiusInner};
        --r-btn: ${t.radiusBtn};
      }
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: var(--shell);
        color: var(--ink);
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      .pip-shell {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
        padding: 4px;
        gap: 4px;
        transition: opacity 180ms ease;
      }
      .pip-shell[data-dim="true"][data-hovered="false"] {
        opacity: 0.68;
      }
      .bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        height: 36px;
        padding: 3px 6px;
        border-radius: var(--r-inner);
        background: var(--bar);
        border: 1px solid var(--border);
        flex-shrink: 0;
        user-select: none;
      }
      .meta {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        flex: 1;
      }
      .title {
        font-size: 12.5px;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .domain {
        font-size: 11px;
        color: var(--muted);
        white-space: nowrap;
        flex-shrink: 0;
      }
      .actions {
        display: flex;
        align-items: center;
        gap: 3px;
        flex-shrink: 0;
      }
      button {
        appearance: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 4px;
        height: 28px;
        min-width: 28px;
        padding: 0 6px;
        border-radius: var(--r-btn);
        border: 1px solid transparent;
        background: transparent;
        color: var(--ink);
        font-family: inherit;
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        transition: transform 140ms var(--ease-out), background-color 140ms ease, color 140ms ease, border-color 140ms ease;
      }
      button svg { width: 14px; height: 14px; }
      button.active {
        background: var(--accent-soft);
        border-color: var(--accent);
        color: var(--accent);
      }
      button:hover { background: var(--btn-hover); border-color: var(--border); }
      button:active { transform: scale(0.96); }
      button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
      .well {
        flex: 1;
        min-height: 0;
        border-radius: var(--r-inner);
        overflow: hidden;
        background: var(--well);
        border: 1px solid var(--border);
      }
      .pip-shell[data-collapsed="true"] .well { display: none; }
      iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background: #FFFFFF;
      }
    `;
    pipWin.document.head.appendChild(style);

    const shell = pipWin.document.createElement('div');
    shell.className = 'pip-shell';
    shell.setAttribute('data-dim', String(restingDim));
    shell.setAttribute('data-hovered', 'true');
    shell.setAttribute('data-collapsed', 'false');
    shell.innerHTML = `
      <header class="bar">
        <div class="meta">
          <span class="title" title="${esc(title)}">${esc(title)}</span>
          <span class="domain">${esc(domain)}</span>
        </div>
        <div class="actions">
          <button type="button" data-act="dim" class="${restingDim ? 'active' : ''}" title="Полупрозрачность в покое" aria-label="Полупрозрачность в покое">${ICON.ghost}</button>
          <button type="button" data-act="collapse" title="Свернуть в заголовок" aria-label="Свернуть в заголовок">${ICON.collapse}</button>
          <button type="button" data-act="return" title="Вернуть во вкладку в 1 клик" aria-label="Вернуть во вкладку">${ICON.backTab}<span>Во вкладку</span></button>
          <button type="button" data-act="close" title="Закрыть PiP" aria-label="Закрыть">${ICON.close}</button>
        </div>
      </header>
      <div class="well">
        <iframe referrerpolicy="no-referrer-when-downgrade" allow="autoplay; fullscreen; picture-in-picture; clipboard-write"></iframe>
      </div>
    `;
    pipWin.document.body.appendChild(shell);

    const iframe = shell.querySelector('iframe');
    iframe.src = url;

    const setHovered = (v) => shell.setAttribute('data-hovered', v ? 'true' : 'false');
    pipWin.addEventListener('mouseenter', () => setHovered(true));
    pipWin.addEventListener('mouseleave', () => setHovered(false));
    pipWin.addEventListener('focus', () => setHovered(true));
    pipWin.addEventListener('blur', () => setHovered(false));

    const toggleCollapse = () => {
      collapsed = !collapsed;
      shell.setAttribute('data-collapsed', String(collapsed));
      const cBtn = shell.querySelector('[data-act="collapse"]');
      if (cBtn) {
        cBtn.innerHTML = collapsed ? ICON.expand : ICON.collapse;
        cBtn.title = collapsed ? 'Развернуть окно' : 'Свернуть в заголовок';
      }
      try {
        if (collapsed) {
          expandedHeight = Math.max(240, pipWin.outerHeight || DEFAULT_PIP_H);
          pipWin.resizeTo(pipWin.outerWidth || DEFAULT_PIP_W, 84);
        } else {
          pipWin.resizeTo(pipWin.outerWidth || DEFAULT_PIP_W, expandedHeight);
        }
      } catch (_) {}
    };

    shell.querySelector('.bar').addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      toggleCollapse();
    });

    shell.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'dim') {
        restingDim = !restingDim;
        shell.setAttribute('data-dim', String(restingDim));
        btn.classList.toggle('active', restingDim);
        savePrefs({ restingDim });
      } else if (act === 'collapse') {
        toggleCollapse();
      } else if (act === 'return') {
        const isCurrentPage = url === location.href;
        sendBgMessage({ type: 'HD_PEEK_RETURN_TAB', url, reuseSourceTab: isCurrentPage });
        closeDocPip();
      } else if (act === 'close') {
        closeDocPip();
      }
    });

    pipWin.addEventListener('pagehide', () => {
      if (docPipWindow === pipWin) {
        docPipWindow = null;
        revokeFrameIfUnused();
      }
    });

    return true;
  }

  // ---------- 3. FLOATING PiP ENGINE B: In-Page Dockable Frame (Drag + Resize) ----------

  function closePipFrame() {
    if (!pipFrameState) return;
    const st = pipFrameState;
    pipFrameState = null;
    try { st.el.remove(); } catch (_) {}
    revokeFrameIfUnused();
  }

  function clampFrameGeometry(x, y, w, h, collapsed) {
    const maxW = Math.max(MIN_PIP_W, window.innerWidth - MARGIN * 2);
    const maxH = Math.max(MIN_PIP_H, window.innerHeight - MARGIN * 2);
    const cw = Math.round(Math.min(Math.max(MIN_PIP_W, w), maxW));
    const ch = collapsed ? 48 : Math.round(Math.min(Math.max(MIN_PIP_H, h), maxH));
    const cx = Math.round(Math.min(Math.max(MARGIN, x), Math.max(MARGIN, window.innerWidth - cw - MARGIN)));
    const cy = Math.round(Math.min(Math.max(MARGIN, y), Math.max(MARGIN, window.innerHeight - ch - MARGIN)));
    return { x: cx, y: cy, w: cw, h: collapsed ? h : ch };
  }

  function applyPipFrameRect(st) {
    const g = clampFrameGeometry(st.x, st.y, st.w, st.h, st.collapsed);
    st.x = g.x;
    st.y = g.y;
    st.w = g.w;
    if (!st.collapsed) st.h = g.h;
    st.el.style.width = `${st.w}px`;
    st.el.style.height = st.collapsed ? 'auto' : `${st.h}px`;
    st.el.style.transform = `translate3d(${st.x}px, ${st.y}px, 0)`;
  }

  async function openInPagePipFrame(url, title) {
    closePipFrame();
    syncThemeFromHomeDesk();

    const dnrResp = await sendBgMessage({ type: 'HD_PEEK_ALLOW_FRAME', url });
    if (dnrResp && dnrResp.dnrActive === false) {
      await sendBgMessage({ type: 'HD_PEEK_OPEN_POPUP', url, mode: 'pip' });
      return;
    }

    const root = ensureShadowHost();
    const domain = domainOf(url);
    const fav = faviconUrlFor(domain);

    const saved = prefs.pipFrameBounds;
    const initW = saved?.w || DEFAULT_PIP_W;
    const initH = saved?.h || DEFAULT_PIP_H;
    const initX = typeof saved?.x === 'number' ? saved.x : window.innerWidth - initW - 22;
    const initY = typeof saved?.y === 'number' ? saved.y : 68;

    const frame = document.createElement('section');
    frame.className = 'pip-frame';
    frame.setAttribute('role', 'dialog');
    frame.setAttribute('aria-label', `Летающее окно: ${title}`);
    frame.setAttribute('data-dim', String(prefs.restingDim));
    frame.setAttribute('data-collapsed', 'false');

    frame.innerHTML = `
      <header class="chrome-bar">
        <div class="chrome-meta">
          <span class="favicon-wrap">
            ${fav ? `<img src="${esc(fav)}" alt="" referrerpolicy="no-referrer">` : ICON.globe}
          </span>
          <div class="meta-text">
            <span class="meta-title" title="${esc(title)}">${esc(title)}</span>
          </div>
        </div>
        <div class="chrome-actions">
          <button type="button" class="act-btn icon-only ${prefs.restingDim ? 'is-active' : ''}" data-act="dim" title="Полупрозрачность в покое" aria-label="Полупрозрачность в покое">${ICON.ghost}</button>
          <button type="button" class="act-btn icon-only" data-act="collapse" title="Свернуть в заголовок" aria-label="Свернуть в заголовок">${ICON.collapse}</button>
          <button type="button" class="act-btn icon-only" data-act="popout" title="Вынести поверх всех окон (Document PiP / Popup)" aria-label="Вынести поверх всех окон">${ICON.pip}</button>
          <button type="button" class="act-btn" data-act="return" title="Вернуть в обычную вкладку">${ICON.backTab}<span>Во вкладку</span></button>
          <button type="button" class="act-btn icon-only" data-act="close" title="Закрыть" aria-label="Закрыть">${ICON.close}</button>
        </div>
        <div class="load-progress" data-loading="true"></div>
      </header>
      <div class="frame-well">
        <iframe class="preview-iframe" referrerpolicy="no-referrer-when-downgrade" allow="autoplay; fullscreen; picture-in-picture; clipboard-write"></iframe>
      </div>
      <div class="rh rh-n" data-dir="n"></div>
      <div class="rh rh-s" data-dir="s"></div>
      <div class="rh rh-e" data-dir="e"></div>
      <div class="rh rh-w" data-dir="w"></div>
      <div class="rh rh-nw" data-dir="nw"></div>
      <div class="rh rh-ne" data-dir="ne"></div>
      <div class="rh rh-sw" data-dir="sw"></div>
      <div class="rh rh-se" data-dir="se"></div>
    `;

    const img = frame.querySelector('.favicon-wrap img');
    if (img) {
      img.addEventListener('error', () => {
        const wrap = img.parentElement;
        if (wrap) wrap.innerHTML = ICON.globe;
      }, { once: true });
    }

    const iframe = frame.querySelector('.preview-iframe');
    const progressEl = frame.querySelector('.load-progress');
    iframe.addEventListener('load', () => {
      progressEl.setAttribute('data-loading', 'false');
    });

    const st = {
      url,
      title,
      domain,
      el: frame,
      iframeEl: iframe,
      progressEl,
      x: initX,
      y: initY,
      w: initW,
      h: initH,
      collapsed: false,
      restingDim: prefs.restingDim,
    };

    pipFrameState = st;
    root.appendChild(frame);
    applyPipFrameRect(st);
    iframe.src = url;

    // Header drag with pointer capture + multi-touch guard
    const bar = frame.querySelector('.chrome-bar');
    let activePointerId = null;
    let startClientX = 0;
    let startClientY = 0;
    let origX = 0;
    let origY = 0;

    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      if (activePointerId !== null) return;
      activePointerId = e.pointerId;
      startClientX = e.clientX;
      startClientY = e.clientY;
      origX = st.x;
      origY = st.y;
      frame.setAttribute('data-dragging', 'true');
      frame.setAttribute('data-interacting', 'true');
      try { bar.setPointerCapture(e.pointerId); } catch (_) {}
    });

    bar.addEventListener('pointermove', (e) => {
      if (activePointerId !== e.pointerId) return;
      st.x = origX + (e.clientX - startClientX);
      st.y = origY + (e.clientY - startClientY);
      applyPipFrameRect(st);
    });

    const endDrag = (e) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      frame.removeAttribute('data-dragging');
      frame.removeAttribute('data-interacting');
      try { bar.releasePointerCapture(e.pointerId); } catch (_) {}
      savePrefs({ pipFrameBounds: { x: st.x, y: st.y, w: st.w, h: st.h } });
    };
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);

    // 8-direction resize handles with pointer capture
    frame.querySelectorAll('.rh').forEach((handle) => {
      let rPid = null;
      let rStartX = 0;
      let rStartY = 0;
      let rOrig = null;
      const dir = handle.getAttribute('data-dir');

      handle.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || rPid !== null) return;
        e.stopPropagation();
        rPid = e.pointerId;
        rStartX = e.clientX;
        rStartY = e.clientY;
        rOrig = { x: st.x, y: st.y, w: st.w, h: st.h };
        frame.setAttribute('data-interacting', 'true');
        try { handle.setPointerCapture(e.pointerId); } catch (_) {}
      });

      handle.addEventListener('pointermove', (e) => {
        if (rPid !== e.pointerId || !rOrig) return;
        const dx = e.clientX - rStartX;
        const dy = e.clientY - rStartY;
        let nx = rOrig.x;
        let ny = rOrig.y;
        let nw = rOrig.w;
        let nh = rOrig.h;

        if (dir.includes('e')) nw = Math.max(MIN_PIP_W, rOrig.w + dx);
        if (dir.includes('s')) nh = Math.max(MIN_PIP_H, rOrig.h + dy);
        if (dir.includes('w')) {
          const nextW = Math.max(MIN_PIP_W, rOrig.w - dx);
          nx = rOrig.x + (rOrig.w - nextW);
          nw = nextW;
        }
        if (dir.includes('n')) {
          const nextH = Math.max(MIN_PIP_H, rOrig.h - dy);
          ny = rOrig.y + (rOrig.h - nextH);
          nh = nextH;
        }

        st.x = nx;
        st.y = ny;
        st.w = nw;
        st.h = nh;
        applyPipFrameRect(st);
      });

      const endResize = (e) => {
        if (rPid !== e.pointerId) return;
        rPid = null;
        rOrig = null;
        frame.removeAttribute('data-interacting');
        try { handle.releasePointerCapture(e.pointerId); } catch (_) {}
        savePrefs({ pipFrameBounds: { x: st.x, y: st.y, w: st.w, h: st.h } });
      };
      handle.addEventListener('pointerup', endResize);
      handle.addEventListener('pointercancel', endResize);
    });

    const toggleCollapse = () => {
      st.collapsed = !st.collapsed;
      frame.setAttribute('data-collapsed', String(st.collapsed));
      const cBtn = frame.querySelector('[data-act="collapse"]');
      if (cBtn) {
        cBtn.innerHTML = st.collapsed ? ICON.expand : ICON.collapse;
        cBtn.title = st.collapsed ? 'Развернуть окно' : 'Свернуть в заголовок';
      }
      applyPipFrameRect(st);
    };

    bar.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      toggleCollapse();
    });

    frame.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'dim') {
        st.restingDim = !st.restingDim;
        frame.setAttribute('data-dim', String(st.restingDim));
        btn.classList.toggle('is-active', st.restingDim);
        savePrefs({ restingDim: st.restingDim });
      } else if (act === 'collapse') {
        toggleCollapse();
      } else if (act === 'popout') {
        // Button click provides fresh user gesture for native Document PiP!
        const openedDocPip = await tryOpenDocumentPip(url, title);
        if (openedDocPip) {
          closePipFrame();
        } else {
          await sendBgMessage({ type: 'HD_PEEK_OPEN_POPUP', url, mode: 'pip', width: st.w, height: st.h });
          closePipFrame();
        }
      } else if (act === 'return') {
        const isCurrentPage = url === location.href;
        sendBgMessage({ type: 'HD_PEEK_RETURN_TAB', url, reuseSourceTab: isCurrentPage });
        closePipFrame();
      } else if (act === 'close') {
        closePipFrame();
      }
    });
  }

  // ---------- Unified Floating PiP Orchestrator ----------

  async function openFloatingPip(rawUrl, rawTitle = '', { preferDocPip = true } = {}) {
    const parsed = safeParseHttpUrl(rawUrl);
    if (!parsed) return;
    const url = parsed.href;
    const title = String(rawTitle || '').trim() || domainOf(url) || url;

    syncThemeFromHomeDesk();

    if (preferDocPip) {
      const ok = await tryOpenDocumentPip(url, title);
      if (ok) {
        closePipFrame();
        return;
      }
    }

    // Fallback to dockable in-page floating frame (which itself falls back to Chrome popup if DNR unavailable)
    await openInPagePipFrame(url, title);
  }

  function toggleCurrentPagePip(preferDocPip = true) {
    if (docPipWindow && !docPipWindow.closed) {
      closeDocPip();
      return;
    }
    if (pipFrameState) {
      closePipFrame();
      return;
    }
    if (peekState) {
      const { url, title } = peekState;
      closePeek(true);
      openFloatingPip(url, title, { preferDocPip });
      return;
    }
    openFloatingPip(location.href, document.title || domainOf(location.href), { preferDocPip });
  }

  // ---------- Link Extraction & Global Input Listeners ----------

  function findLinkFromEvent(e) {
    if (typeof e.composedPath === 'function') {
      const path = e.composedPath();
      for (const node of path) {
        if (node === hostEl) return null; // Ignore clicks inside our own overlay
        if (node && node.tagName === 'A' && node.href) return node;
      }
    }
    if (e.target && e.target.closest) {
      if (hostEl && hostEl.contains(e.target)) return null;
      return e.target.closest('a[href]');
    }
    return null;
  }

  function isPreviewableAnchor(anchor) {
    if (!anchor) return false;
    const rawAttr = (anchor.getAttribute('href') || '').trim();
    if (!rawAttr || rawAttr.startsWith('#') || /^(javascript|mailto|tel|blob|data):/i.test(rawAttr)) {
      return false;
    }
    const parsed = safeParseHttpUrl(anchor.href);
    if (!parsed) return false;
    // Ignore pure same-page hash jumps
    if (parsed.origin === location.origin && parsed.pathname === location.pathname && parsed.search === location.search && parsed.hash) {
      return false;
    }
    return true;
  }

  // Capture Alt+Click before page handlers can navigate or start a download.
  function hasValidExtensionContext() {
    try {
      return typeof chrome === 'undefined' || !chrome.runtime || Boolean(chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  const interceptAltLink = (e, launch) => {
    if (!hasValidExtensionContext()) {
      window.removeEventListener('mousedown', onAltMouseDownCapture, true);
      window.removeEventListener('click', onAltClickCapture, true);
      return;
    }
    if (!peekModuleAllowed) return;
    if (!e.altKey || e.ctrlKey || e.metaKey || e.button !== 0) return;
    const anchor = findLinkFromEvent(e);
    if (!isPreviewableAnchor(anchor)) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (!launch) return;

    const url = anchor.href;
    const label = (anchor.textContent || anchor.getAttribute('title') || anchor.getAttribute('aria-label') || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);

    if (e.shiftKey) {
      openFloatingPip(url, label, { preferDocPip: true });
    } else {
      openPeek(url, label);
    }
  };
  const onAltMouseDownCapture = (e) => interceptAltLink(e, false);
  const onAltClickCapture = (e) => interceptAltLink(e, true);
  window.addEventListener('mousedown', onAltMouseDownCapture, true);
  window.addEventListener('click', onAltClickCapture, true);

  // Keyboard shortcuts: Esc closes Peek (Alt+P routed centrally via hotkey_router.js + background.js)
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && peekState) {
      e.preventDefault();
      e.stopPropagation();
      closePeek();
      return;
    }
  }, true);

  window.addEventListener('resize', () => {
    if (pipFrameState) applyPipFrameRect(pipFrameState);
  });

  function openDetachedPipPopup(targetUrl) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(
          { type: 'HD_PEEK_OPEN_POPUP', url: targetUrl || location.href, mode: 'pip' },
          () => { void chrome.runtime?.lastError; }
        );
        return true;
      }
    } catch (_) {}
    return false;
  }

  // Listen for background commands
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;
      if (msg.type === 'HD_PEEK_TOGGLE_PIP') {
        if (docPipWindow && !docPipWindow.closed) {
          closeDocPip();
        } else if (pipFrameState) {
          closePipFrame();
        } else {
          const targetUrl = (peekState && peekState.url) ? peekState.url : (msg.url || location.href);
          if (peekState) closePeek(true);
          if (!openDetachedPipPopup(targetUrl)) {
            openFloatingPip(targetUrl, msg.title || document.title || '', { preferDocPip: true });
          }
        }
        sendResponse({ ok: true, handled: true });
        return false;
      }
      if (msg.type === 'HD_PEEK_OPEN_URL') {
        openPeek(msg.url, msg.title || '');
        sendResponse({ ok: true, handled: true });
        return false;
      }
      if (msg.type === 'HD_PEEK_OPEN_PIP_URL') {
        if (!openDetachedPipPopup(msg.url)) {
          openFloatingPip(msg.url, msg.title || '', { preferDocPip: true });
        }
        sendResponse({ ok: true, handled: true });
        return false;
      }
      return false;
    });
  }

  // Expose global Peek bridge for Module 10 (Live Sidebar)
  window.__HD_OPEN_PEEK = (url, opts = {}) => openPeek(url, opts?.title || '');

  // Initialize saved prefs & sync Home Desk theme silently
  loadPrefs();
  syncThemeFromHomeDesk();
})();
