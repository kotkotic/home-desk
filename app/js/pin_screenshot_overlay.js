// =========================================================================
// Home Desk v7 Module 08 — Pin Screenshot (Snipaste-style) Overlay
// Isolated Shadow DOM UI for region selection & floating pinned screenshots.
// Design principles:
//   • Operate surface mode: crisp hairline chrome, minimalist 1.75px stroke SVGs,
//     concentric radii (10px outer -> 6px inner controls), zero AI-slop clutter.
//   • Emil Kowalski craft: zero open/close animation on Alt+S hotkey selection,
//     GPU-only transform/opacity, pointer-capture dragging, custom ease-out,
//     faster exit than enter, scale(0.95) entry/exit, prefers-reduced-motion.
//   • Performance: rAF-batched pointer updates, lazy-injectable, full listener
//     and ObjectURL cleanup when last pin closes.
// =========================================================================

(() => {
  if (window.__HD_PIN_SCREENSHOT_OVERLAY_INSTALLED) return;
  window.__HD_PIN_SCREENSHOT_OVERLAY_INSTALLED = true;

  const HOST_ID = 'hd-pin-screenshot-host';
  const MIN_SELECTION_PX = 12;
  const MIN_SCALE = 0.5;
  const MAX_SCALE = 2.0;
  const SCALE_STEP = 0.1;
  const MIN_OPACITY = 0.3;
  const MAX_OPACITY = 1.0;

  // Minimalist 1.75px stroke vector icon set (no emojis)
  const ICONS = {
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>',
    sketch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    opacity: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 8l5-3"/><path d="M12 13l7-4"/><path d="M12 18l5-3"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/></svg>',
    annotate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>',
  };

  let hostEl = null;
  let shadow = null;
  let layerEl = null;
  let selectRootEl = null;

  let isSelecting = false;
  let pinCounter = 0;
  let topZ = 10;
  let focusedPinId = null;
  const pins = new Map(); // id -> pin controller
  let keydownBound = false;
  let activeThemeCtx = null;
  let unwatchPinTheme = null;

  // =========================================================================
  // 1. Shadow DOM Host & Isolated Stylesheet
  // =========================================================================

  function getThemeTokensUrl() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('css/theme_tokens.css');
      }
    } catch (_) {}
    return '';
  }

  function buildStyles() {
    const kitCss = window.HDOverlayThemeKit ? window.HDOverlayThemeKit.getBaseCss() : '';
    return kitCss + `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        pointer-events: none;
        font-family: var(--hd-font-sans, var(--font, "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif));
        --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      }

      *, *::before, *::after {
        box-sizing: border-box;
      }

      .hd-pin-root {
        position: fixed;
        inset: 0;
        pointer-events: none;
        --pin-accent: var(--hd-accent, var(--accent, #D71921));
        --pin-chrome-bg: var(--hd-bg, rgba(18, 20, 25, 0.90));
        --pin-chrome-bg-hover: var(--hd-hover, rgba(255, 255, 255, 0.11));
        --pin-chrome-border: var(--hd-border-strong, rgba(255, 255, 255, 0.18));
        --pin-chrome-ink: var(--hd-text-1, #F3F4F6);
        --pin-chrome-muted: var(--hd-text-muted, #9CA3AF);
        --pin-danger: #EF4444;
        --pin-ok: #22C55E;
        --pin-radius: var(--hd-radius-outer, 10px);
        --pin-ctrl-radius: var(--hd-radius-chip, 6px);
      }

      /* ---------------- Region Selection Overlay (Instant, No Open Anim) ---------------- */
      .hd-sel-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        pointer-events: auto;
        cursor: crosshair;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
      }

      .hd-sel-scrim {
        position: fixed;
        inset: 0;
        background: rgba(10, 12, 16, 0.44);
        pointer-events: none;
      }

      .hd-sel-guide-x,
      .hd-sel-guide-y {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        background: rgba(255, 255, 255, 0.34);
        will-change: transform;
      }

      .hd-sel-guide-x {
        width: 100vw;
        height: 1px;
        transform: translate3d(0, -10px, 0);
      }

      .hd-sel-guide-y {
        width: 1px;
        height: 100vh;
        transform: translate3d(-10px, 0, 0);
      }

      .hd-sel-box {
        position: fixed;
        top: 0;
        left: 0;
        display: none;
        pointer-events: none;
        border: 1.5px solid #FFFFFF;
        box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.55), inset 0 0 0 1px rgba(0, 0, 0, 0.30);
        will-change: transform, width, height;
      }

      .hd-sel-box.active {
        display: block;
      }

      .hd-sel-hud {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 5px 9px;
        border-radius: 7px;
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        color: var(--pin-chrome-ink);
        font-family: var(--mono, ui-monospace, "SF Mono", "JetBrains Mono", Consolas, monospace);
        font-size: 11px;
        line-height: 1;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.01em;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
        white-space: nowrap;
        will-change: transform;
      }

      .hd-sel-hud-muted {
        color: var(--pin-chrome-muted);
      }

      .hd-sel-hint {
        position: fixed;
        top: 16px;
        left: 50%;
        transform: translate3d(-50%, 0, 0);
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        gap: 10px;
        padding: 7px 12px;
        border-radius: 8px;
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        color: var(--pin-chrome-ink);
        font-size: 12px;
        font-weight: 500;
        line-height: 1.2;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
      }

      .hd-kbd {
        display: inline-flex;
        align-items: center;
        padding: 2px 5px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.10);
        border: 1px solid rgba(255, 255, 255, 0.16);
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        color: var(--pin-chrome-ink);
      }

      /* ---------------- Floating Pinned Screenshot Window ---------------- */
      .hd-pin-card {
        position: fixed;
        top: 0;
        left: 0;
        pointer-events: auto;
        border-radius: var(--pin-radius);
        outline: none;
        user-select: none;
        -webkit-user-select: none;
        will-change: transform, opacity;
        opacity: 0;
        transform-origin: top left;
        transition: opacity 160ms var(--ease-out);
      }

      .hd-pin-card.is-mounted {
        opacity: 1;
      }

      .hd-pin-card.is-closing {
        opacity: 0;
        pointer-events: none;
        transition: opacity 120ms var(--ease-out);
      }

      .hd-pin-frame {
        position: relative;
        border-radius: var(--pin-radius);
        overflow: hidden;
        background: #111318;
        box-shadow:
          0 0 0 1px rgba(15, 17, 22, 0.68),
          0 0 0 2px rgba(255, 255, 255, 0.16),
          0 16px 40px rgba(0, 0, 0, 0.34),
          0 4px 12px rgba(0, 0, 0, 0.22);
        cursor: grab;
        touch-action: none;
        transform-origin: center center;
        transform: scale(0.96);
        transition:
          transform 180ms var(--ease-out),
          box-shadow 150ms ease;
      }

      .hd-pin-card.is-mounted .hd-pin-frame {
        transform: scale(1);
      }

      .hd-pin-card.is-closing .hd-pin-frame {
        transform: scale(0.95);
        transition: transform 120ms var(--ease-out);
      }

      .hd-pin-card.is-dragging .hd-pin-frame {
        cursor: grabbing;
        box-shadow:
          0 0 0 1px rgba(15, 17, 22, 0.72),
          0 0 0 2px var(--pin-accent),
          0 24px 56px rgba(0, 0, 0, 0.44),
          0 8px 18px rgba(0, 0, 0, 0.26);
      }

      .hd-pin-card.is-focused .hd-pin-frame {
        box-shadow:
          0 0 0 1px rgba(15, 17, 22, 0.72),
          0 0 0 2px var(--pin-accent),
          0 18px 44px rgba(0, 0, 0, 0.38),
          0 4px 12px rgba(0, 0, 0, 0.22);
      }

      .hd-pin-img {
        display: block;
        width: 100%;
        height: 100%;
        pointer-events: none;
        user-select: none;
        -webkit-user-drag: none;
        image-rendering: auto;
      }

      .hd-pin-annot-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 2;
        touch-action: none;
      }

      .hd-pin-card.is-annotating .hd-pin-frame {
        cursor: crosshair;
      }

      .hd-pin-card.is-annotating .hd-pin-annot-canvas {
        pointer-events: auto;
        cursor: crosshair;
      }

      .hd-pin-annot-bar {
        position: absolute;
        left: 50%;
        bottom: calc(100% + 48px);
        transform: translate3d(-50%, 4px, 0) scale(0.96);
        transform-origin: bottom center;
        display: none;
        align-items: center;
        gap: 3px;
        padding: 4px 6px;
        border-radius: var(--pin-radius);
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.40), 0 2px 6px rgba(0, 0, 0, 0.24);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        pointer-events: auto;
        white-space: nowrap;
        z-index: 4;
      }

      .hd-pin-card.is-annotating:not(.is-collapsed) .hd-pin-annot-bar {
        display: inline-flex;
        transform: translate3d(-50%, 0, 0) scale(1);
      }

      .hd-pin-card.is-toolbar-bottom .hd-pin-annot-bar {
        bottom: auto;
        top: calc(100% + 48px);
        transform-origin: top center;
      }

      .hd-tb-btn.is-active {
        background: var(--pin-accent);
        color: #FFFFFF;
      }

      .hd-annot-color {
        width: 16px;
        height: 16px;
        padding: 0;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.25);
        cursor: pointer;
        margin: 0 2px;
        transition: transform 120ms ease, border-color 120ms ease;
      }

      .hd-annot-color.is-active {
        border-color: #FFFFFF;
        transform: scale(1.16);
      }

      /* Collapsed Pill Mode (Double-Click Toggle) */
      .hd-pin-pill {
        display: none;
        align-items: center;
        gap: 8px;
        height: 36px;
        padding: 4px 10px 4px 4px;
        border-radius: var(--pin-radius);
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        color: var(--pin-chrome-ink);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        cursor: grab;
        touch-action: none;
      }

      .hd-pin-card.is-dragging .hd-pin-pill {
        cursor: grabbing;
      }

      .hd-pin-card.is-collapsed .hd-pin-frame {
        display: none;
      }

      .hd-pin-card.is-collapsed .hd-pin-pill {
        display: inline-flex;
      }

      .hd-pin-pill-thumb {
        width: 28px;
        height: 28px;
        border-radius: var(--pin-ctrl-radius);
        object-fit: cover;
        background: #0B0D11;
        border: 1px solid rgba(255, 255, 255, 0.14);
        pointer-events: none;
      }

      .hd-pin-pill-meta {
        display: flex;
        flex-direction: column;
        gap: 1px;
        padding-right: 2px;
      }

      .hd-pin-pill-title {
        font-size: 11px;
        font-weight: 600;
        line-height: 1.1;
        color: var(--pin-chrome-ink);
      }

      .hd-pin-pill-size {
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
        color: var(--pin-chrome-muted);
      }

      .hd-pin-pill-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        padding: 0;
        border: none;
        border-radius: var(--pin-ctrl-radius);
        background: transparent;
        color: var(--pin-chrome-muted);
        cursor: pointer;
        transition: background-color 120ms ease, color 120ms ease, transform 120ms var(--ease-out);
      }

      .hd-pin-pill-btn svg {
        width: 14px;
        height: 14px;
      }

      .hd-pin-pill-btn:active {
        transform: scale(0.95);
      }

      .hd-pin-pill-btn:focus-visible {
        outline: 2px solid var(--pin-accent);
        outline-offset: 1px;
      }

      /* ---------------- Hover Mini-Toolbar ---------------- */
      .hd-pin-toolbar {
        position: absolute;
        left: 50%;
        bottom: calc(100% + 8px);
        transform: translate3d(-50%, 4px, 0) scale(0.96);
        transform-origin: bottom center;
        display: inline-flex;
        align-items: center;
        gap: 2px;
        padding: 4px;
        border-radius: var(--pin-radius);
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.40), 0 2px 6px rgba(0, 0, 0, 0.24);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        opacity: 0;
        pointer-events: none;
        white-space: nowrap;
        transition:
          opacity 120ms var(--ease-out),
          transform 120ms var(--ease-out);
      }

      /* Flip toolbar below pin if pin is too close to top viewport edge */
      .hd-pin-card.is-toolbar-bottom .hd-pin-toolbar {
        bottom: auto;
        top: calc(100% + 8px);
        transform-origin: top center;
        transform: translate3d(-50%, -4px, 0) scale(0.96);
      }

      /* Invisible hover bridge so moving pointer from image to toolbar never flickers */
      .hd-pin-toolbar::before {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        height: 10px;
        top: 100%;
      }

      .hd-pin-card.is-toolbar-bottom .hd-pin-toolbar::before {
        top: auto;
        bottom: 100%;
      }

      .hd-pin-card:focus-within .hd-pin-toolbar,
      .hd-pin-card.is-controls-open .hd-pin-toolbar {
        opacity: 1;
        pointer-events: auto;
        transform: translate3d(-50%, 0, 0) scale(1);
        transition:
          opacity 160ms var(--ease-out),
          transform 160ms var(--ease-out);
      }

      .hd-pin-card.is-collapsed .hd-pin-toolbar,
      .hd-pin-card.is-dragging .hd-pin-toolbar {
        opacity: 0 !important;
        pointer-events: none !important;
      }

      .hd-tb-btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 5px;
        height: 28px;
        min-width: 28px;
        padding: 0 7px;
        border: none;
        border-radius: var(--pin-ctrl-radius);
        background: transparent;
        color: var(--pin-chrome-ink);
        font-family: inherit;
        font-size: 11px;
        font-weight: 500;
        cursor: pointer;
        transition:
          background-color 120ms ease,
          color 120ms ease,
          transform 120ms var(--ease-out);
      }

      .hd-tb-btn svg {
        width: 14px;
        height: 14px;
        flex-shrink: 0;
      }

      .hd-tb-btn:active {
        transform: scale(0.96);
      }

      .hd-tb-btn:focus-visible {
        outline: 2px solid var(--pin-accent);
        outline-offset: -1px;
      }

      .hd-tb-btn:disabled {
        opacity: 0.45;
        cursor: default;
      }

      .hd-tb-btn.is-success {
        color: var(--pin-ok);
      }

      .hd-tb-btn.is-danger {
        color: #FCA5A5;
      }

      .hd-tb-sep {
        width: 1px;
        height: 16px;
        margin: 0 3px;
        background: rgba(255, 255, 255, 0.14);
        flex-shrink: 0;
      }

      /* Opacity Slider Group */
      .hd-tb-opacity {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 28px;
        padding: 0 6px;
        color: var(--pin-chrome-muted);
      }

      .hd-tb-opacity svg {
        width: 13px;
        height: 13px;
        flex-shrink: 0;
      }

      .hd-opacity-range {
        -webkit-appearance: none;
        appearance: none;
        width: 58px;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.22);
        outline: none;
        cursor: pointer;
      }

      .hd-opacity-range::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #FFFFFF;
        box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45);
        cursor: pointer;
        transition: transform 120ms var(--ease-out);
      }

      .hd-opacity-range::-webkit-slider-thumb:active {
        transform: scale(1.12);
      }

      .hd-opacity-range:focus-visible {
        outline: 2px solid var(--pin-accent);
        outline-offset: 2px;
      }

      .hd-opacity-val {
        min-width: 28px;
        text-align: right;
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 10px;
        font-variant-numeric: tabular-nums;
        color: var(--pin-chrome-ink);
      }

      /* ---------------- Transient Status / Zoom Badge ---------------- */
      .hd-pin-badge {
        position: absolute;
        left: 8px;
        bottom: 8px;
        padding: 4px 8px;
        border-radius: 6px;
        background: var(--pin-chrome-bg);
        border: 1px solid var(--pin-chrome-border);
        color: var(--pin-chrome-ink);
        font-family: var(--mono, ui-monospace, monospace);
        font-size: 11px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        line-height: 1.1;
        pointer-events: none;
        opacity: 0;
        transform: translate3d(0, 4px, 0) scale(0.96);
        transition:
          opacity 140ms var(--ease-out),
          transform 140ms var(--ease-out);
      }

      .hd-pin-badge.is-visible {
        opacity: 1;
        transform: translate3d(0, 0, 0) scale(1);
      }

      .hd-pin-badge.is-ok {
        border-color: rgba(34, 197, 94, 0.45);
      }

      .hd-pin-badge.is-err {
        border-color: rgba(239, 68, 68, 0.50);
      }

      /* Gate hover effects behind fine pointer capability (no sticky hover on touch) */
      @media (hover: hover) and (pointer: fine) {
        .hd-pin-card:hover .hd-pin-toolbar {
          opacity: 1;
          pointer-events: auto;
          transform: translate3d(-50%, 0, 0) scale(1);
          transition:
            opacity 160ms var(--ease-out),
            transform 160ms var(--ease-out);
        }

        .hd-tb-btn:hover:not(:disabled) {
          background: var(--pin-chrome-bg-hover);
        }

        .hd-tb-btn.is-danger:hover:not(:disabled) {
          background: rgba(239, 68, 68, 0.22);
          color: #FFFFFF;
        }

        .hd-pin-pill-btn:hover {
          background: var(--pin-chrome-bg-hover);
          color: var(--pin-chrome-ink);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .hd-pin-card,
        .hd-pin-frame,
        .hd-pin-toolbar,
        .hd-pin-badge,
        .hd-tb-btn,
        .hd-pin-pill-btn {
          transition-duration: 0.01ms !important;
        }
      }
    `;
  }

  function ensureHost(themeCtx) {
    if (themeCtx) activeThemeCtx = themeCtx;

    if (!hostEl || !document.documentElement.contains(hostEl)) {
      hostEl = document.createElement('div');
      hostEl.id = HOST_ID;
      shadow = hostEl.attachShadow({ mode: 'open' });

      const tokensUrl = getThemeTokensUrl();
      if (tokensUrl) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = tokensUrl;
        shadow.appendChild(link);
      }

      const style = document.createElement('style');
      style.textContent = buildStyles();
      shadow.appendChild(style);

      layerEl = document.createElement('div');
      layerEl.className = 'hd-ov-root hd-pin-root';
      shadow.appendChild(layerEl);

      (document.body || document.documentElement).appendChild(hostEl);
      const kit = window.HDOverlayThemeKit || null;
      if (kit) {
        if (typeof unwatchPinTheme === 'function') {
          try { unwatchPinTheme(); } catch (_) {}
        }
        unwatchPinTheme = kit.watchTheme(layerEl, (ctx) => { activeThemeCtx = ctx; });
      }
    }

    const kit = window.HDOverlayThemeKit || null;
    if (kit && layerEl) {
      const ctx = activeThemeCtx || kit.resolveFallbackTheme();
      kit.applyToRoot(layerEl, ctx);
      if (!activeThemeCtx) {
        kit.fetchThemeCtx().then((fetched) => {
          activeThemeCtx = fetched;
          if (layerEl && layerEl.isConnected) kit.applyToRoot(layerEl, fetched);
        });
      }
    } else if (activeThemeCtx && layerEl) {
      if (activeThemeCtx.theme) layerEl.setAttribute('data-theme', activeThemeCtx.theme);
      if (activeThemeCtx.palette) layerEl.setAttribute('data-palette', activeThemeCtx.palette);
      if (activeThemeCtx.accent) {
        hostEl.style.setProperty('--pin-accent', activeThemeCtx.accent);
      }
    }

    bindGlobalKeydown();
  }

  function cleanupHostIfIdle() {
    if (isSelecting || pins.size > 0) return;
    unbindGlobalKeydown();
    if (typeof unwatchPinTheme === 'function') {
      try { unwatchPinTheme(); } catch (_) {}
      unwatchPinTheme = null;
    }
    if (hostEl && hostEl.parentNode) {
      hostEl.parentNode.removeChild(hostEl);
    }
    hostEl = null;
    shadow = null;
    layerEl = null;
    focusedPinId = null;
  }

  // =========================================================================
  // 2. Global Keyboard Dispatcher (Esc, Ctrl/Cmd+C, +/-/0)
  // =========================================================================

  function onGlobalKeydown(e) {
    if (e.key === 'Escape') {
      if (isSelecting) {
        e.preventDefault();
        e.stopPropagation();
        cancelSelection();
        return;
      }
      if (pins.size > 0) {
        const targetPin = getActiveOrTopPin();
        if (targetPin) {
          e.preventDefault();
          e.stopPropagation();
          targetPin.close();
        }
      }
      return;
    }

    // Shortcuts below apply only when a pin is actively focused inside Shadow DOM
    if (isSelecting || !focusedPinId) return;
    const pin = pins.get(focusedPinId);
    if (!pin) return;

    const isFocusedInShadow = document.activeElement === hostEl;
    if (!isFocusedInShadow) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      e.stopPropagation();
      pin.copyToClipboard();
    } else if (e.key === '=' || e.key === '+') {
      e.preventDefault();
      pin.adjustScale(SCALE_STEP);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      pin.adjustScale(-SCALE_STEP);
    } else if (e.key === '0') {
      e.preventDefault();
      pin.setScale(1);
    }
  }

  function bindGlobalKeydown() {
    if (keydownBound) return;
    keydownBound = true;
    window.addEventListener('keydown', onGlobalKeydown, true);
  }

  function unbindGlobalKeydown() {
    if (!keydownBound) return;
    keydownBound = false;
    window.removeEventListener('keydown', onGlobalKeydown, true);
  }

  function getActiveOrTopPin() {
    if (focusedPinId && pins.has(focusedPinId)) return pins.get(focusedPinId);
    let topPin = null;
    let bestZ = -1;
    for (const p of pins.values()) {
      if (p.zIndex > bestZ) {
        bestZ = p.zIndex;
        topPin = p;
      }
    }
    return topPin;
  }

  // =========================================================================
  // 3. Region Selection Mode (Instant Crosshair + Clip-Path Cutout)
  // =========================================================================

  function startSelection(themeCtx) {
    if (isSelecting) {
      cancelSelection();
      return;
    }
    ensureHost(themeCtx);
    isSelecting = true;

    const dpr = window.devicePixelRatio || 1;
    selectRootEl = document.createElement('div');
    selectRootEl.className = 'hd-sel-overlay';
    selectRootEl.innerHTML = `
      <div class="hd-sel-scrim"></div>
      <div class="hd-sel-guide-x"></div>
      <div class="hd-sel-guide-y"></div>
      <div class="hd-sel-box"></div>
      <div class="hd-sel-hud">0, 0</div>
      <div class="hd-sel-hint">
        <span>Выделите область для закрепления</span>
        <span class="hd-kbd">Esc</span>
      </div>
    `;

    const scrimEl = selectRootEl.querySelector('.hd-sel-scrim');
    const guideX = selectRootEl.querySelector('.hd-sel-guide-x');
    const guideY = selectRootEl.querySelector('.hd-sel-guide-y');
    const boxEl = selectRootEl.querySelector('.hd-sel-box');
    const hudEl = selectRootEl.querySelector('.hd-sel-hud');
    const hintEl = selectRootEl.querySelector('.hd-sel-hint');

    let dragging = false;
    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let curX = 0;
    let curY = 0;
    let rafId = 0;

    const renderFrame = () => {
      rafId = 0;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      guideX.style.transform = `translate3d(0, ${Math.round(curY)}px, 0)`;
      guideY.style.transform = `translate3d(${Math.round(curX)}px, 0, 0)`;

      let hudText = `${Math.round(curX)}, ${Math.round(curY)}`;
      let hudAnchorX = curX + 14;
      let hudAnchorY = curY + 14;

      if (dragging) {
        const rx = Math.max(0, Math.min(startX, curX));
        const ry = Math.max(0, Math.min(startY, curY));
        const rw = Math.min(vw - rx, Math.abs(curX - startX));
        const rh = Math.min(vh - ry, Math.abs(curY - startY));

        boxEl.style.transform = `translate3d(${Math.round(rx)}px, ${Math.round(ry)}px, 0)`;
        boxEl.style.width = `${Math.round(rw)}px`;
        boxEl.style.height = `${Math.round(rh)}px`;

        const x1 = Math.round(rx);
        const y1 = Math.round(ry);
        const x2 = Math.round(rx + rw);
        const y2 = Math.round(ry + rh);

        // Single-element evenodd polygon cutout: zero extra DOM nodes, crystal-clear interior
        scrimEl.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x1}px ${y1}px, ${x2}px ${y1}px, ${x2}px ${y2}px, ${x1}px ${y2}px, ${x1}px ${y1}px)`;

        const physW = Math.round(rw * dpr);
        const physH = Math.round(rh * dpr);
        hudText = dpr > 1.05
          ? `${Math.round(rw)} × ${Math.round(rh)} px <span class="hd-sel-hud-muted">(${physW}×${physH})</span>`
          : `${Math.round(rw)} × ${Math.round(rh)} px`;

        hudAnchorX = rx;
        hudAnchorY = ry > 34 ? ry - 30 : Math.min(vh - 34, y2 + 10);
      }

      hudEl.innerHTML = hudText;
      const hudW = hudEl.offsetWidth || 120;
      const hudH = hudEl.offsetHeight || 24;
      const clampedX = Math.max(8, Math.min(vw - hudW - 8, hudAnchorX));
      const clampedY = Math.max(8, Math.min(vh - hudH - 8, hudAnchorY));
      hudEl.style.transform = `translate3d(${Math.round(clampedX)}px, ${Math.round(clampedY)}px, 0)`;
    };

    const scheduleRender = () => {
      if (!rafId) rafId = requestAnimationFrame(renderFrame);
    };

    const onPointerDown = (e) => {
      if (e.button === 2) {
        e.preventDefault();
        cancelSelection();
        return;
      }
      if (e.button !== 0 || dragging) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      activePointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      curX = e.clientX;
      curY = e.clientY;
      boxEl.classList.add('active');
      hintEl.style.display = 'none';
      try { selectRootEl.setPointerCapture(e.pointerId); } catch (_) {}
      scheduleRender();
    };

    const onPointerMove = (e) => {
      if (dragging && e.pointerId !== activePointerId) return;
      curX = e.clientX;
      curY = e.clientY;
      scheduleRender();
    };

    const onPointerUp = (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      e.stopPropagation();
      dragging = false;
      try { selectRootEl.releasePointerCapture(e.pointerId); } catch (_) {}

      const rx = Math.max(0, Math.min(startX, e.clientX));
      const ry = Math.max(0, Math.min(startY, e.clientY));
      const rw = Math.min(window.innerWidth - rx, Math.abs(e.clientX - startX));
      const rh = Math.min(window.innerHeight - ry, Math.abs(e.clientY - startY));

      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }

      if (rw < MIN_SELECTION_PX || rh < MIN_SELECTION_PX) {
        cancelSelection();
        return;
      }

      const rect = { x: rx, y: ry, width: rw, height: rh };
      teardownSelectionOverlay();
      captureRegionAndSpawnPin(rect);
    };

    const onContextMenu = (e) => {
      e.preventDefault();
      cancelSelection();
    };

    selectRootEl.addEventListener('pointerdown', onPointerDown);
    selectRootEl.addEventListener('pointermove', onPointerMove);
    selectRootEl.addEventListener('pointerup', onPointerUp);
    selectRootEl.addEventListener('pointercancel', cancelSelection);
    selectRootEl.addEventListener('contextmenu', onContextMenu);

    selectRootEl._cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      selectRootEl.removeEventListener('pointerdown', onPointerDown);
      selectRootEl.removeEventListener('pointermove', onPointerMove);
      selectRootEl.removeEventListener('pointerup', onPointerUp);
      selectRootEl.removeEventListener('pointercancel', cancelSelection);
      selectRootEl.removeEventListener('contextmenu', onContextMenu);
    };

    layerEl.appendChild(selectRootEl);
  }

  function teardownSelectionOverlay() {
    isSelecting = false;
    if (selectRootEl) {
      if (typeof selectRootEl._cleanup === 'function') selectRootEl._cleanup();
      if (selectRootEl.parentNode) selectRootEl.parentNode.removeChild(selectRootEl);
      selectRootEl = null;
    }
  }

  function cancelSelection() {
    teardownSelectionOverlay();
    cleanupHostIfIdle();
  }

  // =========================================================================
  // 4. Clean Frame Capture (2-rAF Wait) + Fallback Client Crop
  // =========================================================================

  function waitTwoFrames() {
    return new Promise((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    });
  }

  function cropDataUrlInCanvas(fullDataUrl, rect, dpr, viewport) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const vw = Math.max(1, Number(viewport?.width) || window.innerWidth);
        const vh = Math.max(1, Number(viewport?.height) || window.innerHeight);
        const scaleX = img.naturalWidth / vw;
        const scaleY = img.naturalHeight / vh;

        const sx = Math.max(0, Math.min(img.naturalWidth - 1, Math.round(rect.x * scaleX)));
        const sy = Math.max(0, Math.min(img.naturalHeight - 1, Math.round(rect.y * scaleY)));
        const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(rect.width * scaleX)));
        const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(rect.height * scaleY)));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d', { alpha: false });
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          pixelWidth: sw,
          pixelHeight: sh,
          cssWidth: Math.round(rect.width),
          cssHeight: Math.round(rect.height),
        });
      };
      img.onerror = () => reject(new Error('Image decode failed'));
      img.src = fullDataUrl;
    });
  }

  function showPinToast(message) {
    ensureHost();
    if (!layerEl) return;
    let toast = layerEl.querySelector('.hd-pin-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'hd-pin-toast';
      toast.setAttribute('role', 'status');
      toast.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:18px;transform:translateX(-50%);max-width:min(520px,calc(100vw - 32px));padding:11px 16px;border:1px solid rgba(255,255,255,.18);border-radius:10px;background:#202124;color:#fff;font:500 13px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.28)';
      layerEl.appendChild(toast);
    }
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toast._hdTimer);
    toast._hdTimer = setTimeout(() => { toast.hidden = true; cleanupHostIfIdle(); }, 3200);
  }

  async function captureRegionAndSpawnPin(rect) {
    // Wait 2 frames so the browser composites the page with selection overlay fully gone
    await waitTwoFrames();

    const dpr = window.devicePixelRatio || 1;
    const viewport = { width: window.innerWidth, height: window.innerHeight };

    try {
      const res = await chrome.runtime.sendMessage({
        type: 'HD_PIN_CAPTURE_REGION',
        rect,
        dpr,
        viewport,
      });

      if (!res || !res.ok || !res.dataUrl) {
        showPinToast(res?.error || 'Не удалось сделать скриншот. Попробуйте ещё раз.');
        return;
      }

      let finalShot = res;
      if (res.needsClientCrop) {
        finalShot = await cropDataUrlInCanvas(res.dataUrl, rect, dpr, viewport);
      }

      window.HDSfxEngine?.play('shutter');
      createPinnedWindow({
        dataUrl: finalShot.dataUrl,
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        cssWidth: finalShot.cssWidth || Math.round(rect.width),
        cssHeight: finalShot.cssHeight || Math.round(rect.height),
        pixelWidth: finalShot.pixelWidth || Math.round(rect.width * dpr),
        pixelHeight: finalShot.pixelHeight || Math.round(rect.height * dpr),
      });
    } catch (err) {
      showPinToast(err?.message || 'Не удалось сделать скриншот. Проверьте доступ расширения к странице.');
    }
  }

  // =========================================================================
  // 5. Floating Pinned Screenshot Window (Multi-Instance Controller)
  // =========================================================================

  function dataUrlToBlobSync(dataUrl) {
    const parts = String(dataUrl).split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bstr = atob(parts[1] || '');
    let n = bstr.length;
    const u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new Blob([u8], { type: mime });
  }

  function formatTimestampForFilename() {
    const d = new Date();
    const pad = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  }

  function createPinnedWindow(shot) {
    ensureHost();

    const id = ++pinCounter;
    let x = shot.x;
    let y = shot.y;
    let scale = 1;
    let opacity = 1;
    let collapsed = false;
    let zIndex = ++topZ;
    let badgeTimer = 0;

    // Create ObjectURL for memory-efficient <img> display (revoked on close)
    const pngBlob = dataUrlToBlobSync(shot.dataUrl);
    const objectUrl = URL.createObjectURL(pngBlob);

    const card = document.createElement('div');
    card.className = 'hd-pin-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', `Закреплённый скриншот ${shot.cssWidth} на ${shot.cssHeight}`);
    card.style.zIndex = String(zIndex);

    card.innerHTML = `
      <div class="hd-pin-toolbar" role="toolbar" aria-label="Действия со скриншотом">
        <button type="button" class="hd-tb-btn" data-action="copy" title="Копировать PNG (Ctrl+C)">
          ${ICONS.copy}<span>Копировать</span>
        </button>
        <button type="button" class="hd-tb-btn" data-action="note" title="Сохранить в активную заметку (hd_note_media_v1)">
          ${ICONS.note}<span>В заметку</span>
        </button>
        <button type="button" class="hd-tb-btn" data-action="annotate" title="Аннотация: стрелка, обводка, рамка">
          ${ICONS.annotate}<span>Аннотация</span>
        </button>
        <button type="button" class="hd-tb-btn" data-action="sketch" title="Отправить на скетчпад (Quick Canvas)">
          ${ICONS.sketch}<span>Скетчпад</span>
        </button>
        <button type="button" class="hd-tb-btn" data-action="save" title="Скачать PNG-файл">
          ${ICONS.download}
        </button>
        <span class="hd-tb-sep" aria-hidden="true"></span>
        <label class="hd-tb-opacity" title="Прозрачность (30%–100%)">
          ${ICONS.opacity}
          <input class="hd-opacity-range" type="range" min="30" max="100" step="1" value="100" aria-label="Прозрачность скриншота" />
          <span class="hd-opacity-val">100%</span>
        </label>
        <span class="hd-tb-sep" aria-hidden="true"></span>
        <button type="button" class="hd-tb-btn is-danger" data-action="close" title="Закрыть (Esc)">
          ${ICONS.close}
        </button>
      </div>

      <div class="hd-pin-annot-bar" role="toolbar" aria-label="Инструменты аннотации">
        <button type="button" class="hd-tb-btn is-active" data-annot-tool="arrow">Стрелка</button>
        <button type="button" class="hd-tb-btn" data-annot-tool="pen">Обводка</button>
        <button type="button" class="hd-tb-btn" data-annot-tool="rect">Рамка</button>
        <span class="hd-tb-sep" aria-hidden="true"></span>
        <button type="button" class="hd-annot-color is-active" data-annot-color="#ef4444" style="background:#ef4444" aria-label="Красный"></button>
        <button type="button" class="hd-annot-color" data-annot-color="#facc15" style="background:#facc15" aria-label="Жёлтый"></button>
        <button type="button" class="hd-annot-color" data-annot-color="#38bdf8" style="background:#38bdf8" aria-label="Голубой"></button>
        <span class="hd-tb-sep" aria-hidden="true"></span>
        <button type="button" class="hd-tb-btn" data-annot-cmd="undo">Отмена</button>
        <button type="button" class="hd-tb-btn" data-annot-cmd="clear">Очистить</button>
        <button type="button" class="hd-tb-btn" data-annot-cmd="done">Готово</button>
      </div>

      <div class="hd-pin-frame" title="Перетаскивание · Колесо: масштаб · Двойной клик: свернуть">
        <img class="hd-pin-img" alt="Закреплённый скриншот" decoding="async" />
        <canvas class="hd-pin-annot-canvas"></canvas>
        <div class="hd-pin-badge" aria-live="polite"></div>
      </div>

      <div class="hd-pin-pill" title="Двойной клик — развернуть">
        <img class="hd-pin-pill-thumb" alt="" decoding="async" />
        <div class="hd-pin-pill-meta">
          <span class="hd-pin-pill-title">Скриншот</span>
          <span class="hd-pin-pill-size">${shot.pixelWidth}×${shot.pixelHeight}</span>
        </div>
        <button type="button" class="hd-pin-pill-btn" data-action="expand" title="Развернуть">
          ${ICONS.expand}
        </button>
        <button type="button" class="hd-pin-pill-btn" data-action="close" title="Закрыть (Esc)">
          ${ICONS.close}
        </button>
      </div>
    `;

    const frameEl = card.querySelector('.hd-pin-frame');
    const imgEl = card.querySelector('.hd-pin-img');
    const annotCanvas = card.querySelector('.hd-pin-annot-canvas');
    const annotBtn = card.querySelector('[data-action="annotate"]');
    const pillEl = card.querySelector('.hd-pin-pill');
    const thumbEl = card.querySelector('.hd-pin-pill-thumb');
    const badgeEl = card.querySelector('.hd-pin-badge');
    const opacityInput = card.querySelector('.hd-opacity-range');
    const opacityValEl = card.querySelector('.hd-opacity-val');

    imgEl.src = objectUrl;
    thumbEl.src = objectUrl;

    // ---- Annotation State & Helpers ----
    let annotating = false;
    let annotTool = 'arrow';
    let annotColor = '#ef4444';
    const annotShapes = [];
    let activeShape = null;
    let annotPointerId = null;

    if (annotCanvas) {
      annotCanvas.width = Math.max(1, shot.pixelWidth);
      annotCanvas.height = Math.max(1, shot.pixelHeight);
    }

    const setAnnotating = (next) => {
      annotating = Boolean(next) && !collapsed;
      card.classList.toggle('is-annotating', annotating);
      card.classList.toggle('is-controls-open', annotating);
      if (annotBtn) annotBtn.classList.toggle('is-active', annotating);
    };

    const drawShape = (ctx, shape, w, h) => {
      if (!shape) return;
      const lw = Math.max(3, Math.round(Math.min(w, h) * 0.009));
      ctx.save();
      ctx.strokeStyle = shape.color || '#ef4444';
      ctx.fillStyle = shape.color || '#ef4444';
      ctx.lineWidth = lw;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (shape.tool === 'pen' && Array.isArray(shape.points) && shape.points.length) {
        ctx.beginPath();
        const pts = shape.points.map((p) => ({ x: p.x * w, y: p.y * h }));
        ctx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 1) {
          ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
        } else {
          for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) * 0.5;
            const my = (pts[i].y + pts[i + 1].y) * 0.5;
            ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
          }
          ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        }
        ctx.stroke();
      } else if (shape.tool === 'rect') {
        const x1 = shape.x1 * w;
        const y1 = shape.y1 * h;
        const x2 = shape.x2 * w;
        const y2 = shape.y2 * h;
        const rx = Math.min(x1, x2);
        const ry = Math.min(y1, y2);
        const rw = Math.abs(x2 - x1);
        const rh = Math.abs(y2 - y1);
        const rad = Math.min(10, rw * 0.2, rh * 0.2);
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(rx, ry, rw, rh, rad);
        } else {
          ctx.rect(rx, ry, rw, rh);
        }
        ctx.stroke();
      } else if (shape.tool === 'arrow') {
        const x1 = shape.x1 * w;
        const y1 = shape.y1 * h;
        const x2 = shape.x2 * w;
        const y2 = shape.y2 * h;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        const headLen = Math.max(lw * 3.4, Math.min(w, h) * 0.045);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };

    const redrawAnnotations = (targetCtx, w, h) => {
      targetCtx.clearRect(0, 0, w, h);
      for (const s of annotShapes) drawShape(targetCtx, s, w, h);
      if (activeShape) drawShape(targetCtx, activeShape, w, h);
    };

    const refreshAnnotCanvas = () => {
      if (!annotCanvas) return;
      const ctx = annotCanvas.getContext('2d');
      if (ctx) redrawAnnotations(ctx, annotCanvas.width, annotCanvas.height);
    };

    const getCompositedPng = () => {
      if (!annotShapes.length) {
        return { blob: pngBlob, dataUrl: shot.dataUrl, isAnnotated: false };
      }
      const w = Math.max(1, shot.pixelWidth);
      const h = Math.max(1, shot.pixelHeight);
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d');
      ctx.drawImage(imgEl, 0, 0, w, h);
      for (const s of annotShapes) drawShape(ctx, s, w, h);
      const dataUrl = out.toDataURL('image/png');
      return { blob: dataUrlToBlobSync(dataUrl), dataUrl, isAnnotated: true };
    };

    const makeThumbDataUrl = (sourceCanvasOrImg) => {
      try {
        const sw = sourceCanvasOrImg.naturalWidth || sourceCanvasOrImg.width || shot.pixelWidth;
        const sh = sourceCanvasOrImg.naturalHeight || sourceCanvasOrImg.height || shot.pixelHeight;
        if (!sw || !sh) return '';
        const maxW = 240;
        const maxH = 160;
        const ratio = Math.min(1, maxW / sw, maxH / sh);
        const tw = Math.max(1, Math.round(sw * ratio));
        const th = Math.max(1, Math.round(sh * ratio));
        const tc = document.createElement('canvas');
        tc.width = tw;
        tc.height = th;
        const tctx = tc.getContext('2d');
        tctx.drawImage(sourceCanvasOrImg, 0, 0, tw, th);
        if (annotShapes.length) {
          for (const s of annotShapes) drawShape(tctx, s, tw, th);
        }
        return tc.toDataURL('image/jpeg', 0.82);
      } catch (_) {
        return '';
      }
    };

    if (annotCanvas) {
      const toNormPoint = (ev) => {
        const r = annotCanvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(1, (ev.clientX - r.left) / Math.max(1, r.width))),
          y: Math.max(0, Math.min(1, (ev.clientY - r.top) / Math.max(1, r.height))),
        };
      };

      annotCanvas.addEventListener('pointerdown', (e) => {
        if (!annotating || e.button !== 0 || annotPointerId !== null) return;
        e.preventDefault();
        e.stopPropagation();
        focusPin();
        annotPointerId = e.pointerId;
        const pt = toNormPoint(e);
        if (annotTool === 'pen') {
          activeShape = { tool: 'pen', color: annotColor, points: [pt] };
        } else {
          activeShape = { tool: annotTool, color: annotColor, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
        }
        try { annotCanvas.setPointerCapture(e.pointerId); } catch (_) {}
        refreshAnnotCanvas();
      });

      annotCanvas.addEventListener('pointermove', (e) => {
        if (!activeShape || e.pointerId !== annotPointerId) return;
        e.preventDefault();
        e.stopPropagation();
        const pt = toNormPoint(e);
        if (activeShape.tool === 'pen') {
          const last = activeShape.points[activeShape.points.length - 1];
          if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) > 0.004) {
            activeShape.points.push(pt);
          }
        } else {
          activeShape.x2 = pt.x;
          activeShape.y2 = pt.y;
        }
        refreshAnnotCanvas();
      });

      const finishAnnotStroke = (e) => {
        if (!activeShape || e.pointerId !== annotPointerId) return;
        e.stopPropagation();
        annotPointerId = null;
        try { annotCanvas.releasePointerCapture(e.pointerId); } catch (_) {}
        const s = activeShape;
        activeShape = null;
        const valid = s.tool === 'pen'
          ? s.points.length >= 2
          : Math.hypot((s.x2 - s.x1) * shot.cssWidth, (s.y2 - s.y1) * shot.cssHeight) >= 4;
        if (valid) annotShapes.push(s);
        refreshAnnotCanvas();
      };

      annotCanvas.addEventListener('pointerup', finishAnnotStroke);
      annotCanvas.addEventListener('pointercancel', finishAnnotStroke);
    }

    const getDisplayWidth = () => (collapsed ? 184 : Math.round(shot.cssWidth * scale));
    const getDisplayHeight = () => (collapsed ? 36 : Math.round(shot.cssHeight * scale));

    const clampPosition = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = getDisplayWidth();
      const h = getDisplayHeight();
      const keepVisible = 48;
      x = Math.max(keepVisible - w, Math.min(vw - keepVisible, x));
      y = Math.max(8, Math.min(vh - keepVisible, y));
    };

    const syncGeometry = () => {
      clampPosition();
      const w = Math.round(shot.cssWidth * scale);
      const h = Math.round(shot.cssHeight * scale);
      frameEl.style.width = `${w}px`;
      frameEl.style.height = `${h}px`;
      card.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      card.classList.toggle('is-toolbar-bottom', y < 52);
    };

    const showBadge = (text, tone = '') => {
      if (badgeTimer) clearTimeout(badgeTimer);
      badgeEl.textContent = text;
      badgeEl.classList.remove('is-ok', 'is-err');
      if (tone === 'ok') badgeEl.classList.add('is-ok');
      if (tone === 'err') badgeEl.classList.add('is-err');
      badgeEl.classList.add('is-visible');
      badgeTimer = window.setTimeout(() => {
        badgeEl.classList.remove('is-visible');
        badgeTimer = 0;
      }, 1100);
    };

    const focusPin = () => {
      zIndex = ++topZ;
      card.style.zIndex = String(zIndex);
      for (const p of pins.values()) {
        p.el.classList.toggle('is-focused', p.id === id);
      }
      focusedPinId = id;
    };

    const setScale = (nextScale, anchorClientX, anchorClientY) => {
      const clamped = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(nextScale * 100) / 100));
      if (clamped === scale) {
        showBadge(`${Math.round(scale * 100)}%`);
        return;
      }

      // Anchor zoom around pointer when zooming via mouse wheel
      if (typeof anchorClientX === 'number' && typeof anchorClientY === 'number') {
        const ratio = clamped / scale;
        x = anchorClientX - (anchorClientX - x) * ratio;
        y = anchorClientY - (anchorClientY - y) * ratio;
      }

      scale = clamped;
      syncGeometry();
      showBadge(`${Math.round(scale * 100)}%`);
    };

    const adjustScale = (delta, anchorClientX, anchorClientY) => {
      setScale(scale + delta, anchorClientX, anchorClientY);
    };

    const setOpacity = (val) => {
      opacity = Math.max(MIN_OPACITY, Math.min(MAX_OPACITY, val));
      frameEl.style.opacity = String(opacity);
      opacityValEl.textContent = `${Math.round(opacity * 100)}%`;
    };

    const toggleCollapse = () => {
      collapsed = !collapsed;
      if (collapsed) setAnnotating(false);
      card.classList.toggle('is-collapsed', collapsed);
      syncGeometry();
    };

    // ---- Actions ----
    const flashButtonSuccess = (btn, label) => {
      if (!btn) return;
      btn.classList.add('is-success');
      showBadge(label, 'ok');
      window.setTimeout(() => btn.classList.remove('is-success'), 1000);
    };

    const copyToClipboard = async () => {
      const btn = card.querySelector('[data-action="copy"]');
      try {
        const comp = getCompositedPng();
        if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem !== 'undefined') {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': comp.blob })]);
          try {
            chrome.runtime.sendMessage({
              type: 'HD_CLIPBOARD_CAPTURE_IMAGE',
              dataUrl: comp.dataUrl,
              thumbDataUrl: makeThumbDataUrl(imgEl),
              width: shot.pixelWidth,
              height: shot.pixelHeight,
              name: 'Скриншот',
              source: location.hostname || 'screen',
            }).catch(() => {});
          } catch (_) {}
          flashButtonSuccess(btn, 'PNG скопирован');
          return;
        }
        throw new Error('ClipboardItem unsupported');
      } catch (_) {
        showBadge('Нет доступа к буферу', 'err');
      }
    };

    const saveToActiveNote = async () => {
      const btn = card.querySelector('[data-action="note"]');
      if (btn) btn.disabled = true;
      try {
        const comp = getCompositedPng();
        const res = await chrome.runtime.sendMessage({
          type: 'HD_PIN_SAVE_TO_NOTE',
          dataUrl: comp.dataUrl,
          pixelWidth: shot.pixelWidth,
          pixelHeight: shot.pixelHeight,
          width: shot.cssWidth,
          height: shot.cssHeight,
          pageUrl: location.href,
          pageTitle: document.title || location.hostname,
          createdAt: Date.now(),
        });
        if (res && res.ok) {
          const msg = res.attachedToNote
            ? `В заметке «${String(res.noteTitle || 'Заметка').slice(0, 18)}»`
            : 'Сохранено в медиа-базу';
          flashButtonSuccess(btn, msg);
        } else {
          showBadge('Ошибка сохранения', 'err');
        }
      } catch (_) {
        showBadge('Ошибка связи с Home Desk', 'err');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    const sendToSketchpad = async () => {
      const btn = card.querySelector('[data-action="sketch"]');
      if (btn) btn.disabled = true;
      try {
        const comp = getCompositedPng();
        const res = await chrome.runtime.sendMessage({
          type: 'HD_PIN_SEND_TO_SKETCHPAD',
          dataUrl: comp.dataUrl,
          pixelWidth: shot.pixelWidth,
          pixelHeight: shot.pixelHeight,
          width: shot.cssWidth,
          height: shot.cssHeight,
          pageUrl: location.href,
          pageTitle: document.title || location.hostname,
        });
        if (res && res.ok) {
          flashButtonSuccess(btn, 'Открыто на скетчпаде');
        } else {
          showBadge('Не удалось открыть скетчпад', 'err');
        }
      } catch (_) {
        showBadge('Ошибка скетчпада', 'err');
      } finally {
        if (btn) btn.disabled = false;
      }
    };

    const downloadPngFile = () => {
      const btn = card.querySelector('[data-action="save"]');
      try {
        const comp = getCompositedPng();
        const dlUrl = comp.isAnnotated ? URL.createObjectURL(comp.blob) : objectUrl;
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = `homedesk-pin-${formatTimestampForFilename()}.png`;
        a.style.display = 'none';
        shadow.appendChild(a);
        a.click();
        a.remove();
        if (comp.isAnnotated) {
          window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
        }
        flashButtonSuccess(btn, 'PNG сохранён');
      } catch (_) {
        showBadge('Не удалось скачать', 'err');
      }
    };

    const close = () => {
      if (card.classList.contains('is-closing')) return;
      card.classList.add('is-closing');
      if (badgeTimer) clearTimeout(badgeTimer);
      pins.delete(id);
      if (focusedPinId === id) focusedPinId = null;

      window.setTimeout(() => {
        if (card.parentNode) card.parentNode.removeChild(card);
        URL.revokeObjectURL(objectUrl);
        cleanupHostIfIdle();
      }, 130);
    };

    // ---- Dragging (Pointer Capture + rAF GPU translate3d + Multi-Touch Guard) ----
    let isDragging = false;
    let dragPointerId = null;
    let dragStartClientX = 0;
    let dragStartClientY = 0;
    let dragOriginX = 0;
    let dragOriginY = 0;
    let dragRaf = 0;
    let pendingX = x;
    let pendingY = y;

    const onDragStart = (e) => {
      if (annotating || e.button !== 0 || isDragging) return;
      if (e.target.closest('button, input, label, .hd-pin-toolbar, .hd-pin-annot-bar')) return;

      focusPin();
      card.focus({ preventScroll: true });

      isDragging = true;
      dragPointerId = e.pointerId;
      dragStartClientX = e.clientX;
      dragStartClientY = e.clientY;
      dragOriginX = x;
      dragOriginY = y;
      card.classList.add('is-dragging');
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
    };

    const onDragMove = (e) => {
      if (!isDragging || e.pointerId !== dragPointerId) return;
      pendingX = dragOriginX + (e.clientX - dragStartClientX);
      pendingY = dragOriginY + (e.clientY - dragStartClientY);
      if (!dragRaf) {
        dragRaf = requestAnimationFrame(() => {
          dragRaf = 0;
          x = pendingX;
          y = pendingY;
          syncGeometry();
        });
      }
    };

    const onDragEnd = (e) => {
      if (!isDragging || e.pointerId !== dragPointerId) return;
      isDragging = false;
      dragPointerId = null;
      if (dragRaf) {
        cancelAnimationFrame(dragRaf);
        dragRaf = 0;
      }
      card.classList.remove('is-dragging');
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (_) {}
      syncGeometry();
    };

    frameEl.addEventListener('pointerdown', onDragStart);
    frameEl.addEventListener('pointermove', onDragMove);
    frameEl.addEventListener('pointerup', onDragEnd);
    frameEl.addEventListener('pointercancel', onDragEnd);

    pillEl.addEventListener('pointerdown', onDragStart);
    pillEl.addEventListener('pointermove', onDragMove);
    pillEl.addEventListener('pointerup', onDragEnd);
    pillEl.addEventListener('pointercancel', onDragEnd);

    // Double-click collapses/expands the pinned screenshot
    frameEl.addEventListener('dblclick', (e) => {
      if (annotating) return;
      e.preventDefault();
      e.stopPropagation();
      toggleCollapse();
    });

    pillEl.addEventListener('dblclick', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      e.stopPropagation();
      toggleCollapse();
    });

    // Mouse wheel zooms 50%–200% anchored around cursor
    frameEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      focusPin();
      const dir = e.deltaY < 0 ? 1 : -1;
      adjustScale(dir * SCALE_STEP, e.clientX, e.clientY);
    }, { passive: false });

    // Opacity slider (30%–100%)
    opacityInput.addEventListener('input', () => {
      setOpacity(Number(opacityInput.value) / 100);
    });

    // Toolbar & pill button clicks
    card.addEventListener('click', (e) => {
      const annotToolBtn = e.target.closest('[data-annot-tool]');
      if (annotToolBtn) {
        e.preventDefault();
        e.stopPropagation();
        annotTool = annotToolBtn.getAttribute('data-annot-tool') || 'arrow';
        card.querySelectorAll('[data-annot-tool]').forEach((b) => b.classList.toggle('is-active', b === annotToolBtn));
        return;
      }
      const annotColorBtn = e.target.closest('[data-annot-color]');
      if (annotColorBtn) {
        e.preventDefault();
        e.stopPropagation();
        annotColor = annotColorBtn.getAttribute('data-annot-color') || '#ef4444';
        card.querySelectorAll('[data-annot-color]').forEach((b) => b.classList.toggle('is-active', b === annotColorBtn));
        return;
      }
      const annotCmdBtn = e.target.closest('[data-annot-cmd]');
      if (annotCmdBtn) {
        e.preventDefault();
        e.stopPropagation();
        const cmd = annotCmdBtn.getAttribute('data-annot-cmd');
        if (cmd === 'undo') {
          annotShapes.pop();
          refreshAnnotCanvas();
        } else if (cmd === 'clear') {
          annotShapes.length = 0;
          refreshAnnotCanvas();
        } else if (cmd === 'done') {
          setAnnotating(false);
        }
        return;
      }

      const btn = e.target.closest('[data-action]');
      if (!btn) {
        focusPin();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      focusPin();

      const action = btn.getAttribute('data-action');
      if (action === 'copy') copyToClipboard();
      else if (action === 'note') saveToActiveNote();
      else if (action === 'annotate') setAnnotating(!annotating);
      else if (action === 'sketch') sendToSketchpad();
      else if (action === 'save') downloadPngFile();
      else if (action === 'expand') toggleCollapse();
      else if (action === 'close') close();
    });

    card.addEventListener('pointerdown', () => focusPin());

    syncGeometry();
    layerEl.appendChild(card);

    // Register controller
    const controller = {
      id,
      el: card,
      get zIndex() { return zIndex; },
      copyToClipboard,
      setScale,
      adjustScale,
      toggleCollapse,
      close,
    };
    pins.set(id, controller);
    focusPin();

    // Trigger subtle scale(0.96)->scale(1) mount transition
    requestAnimationFrame(() => {
      card.classList.add('is-mounted');
    });
  }

  // =========================================================================
  // 6. Runtime Message Listener (from js/pin_screenshot_bg.js)
  // =========================================================================

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'HD_PIN_START_SELECT') {
        startSelection(msg.themeCtx || null);
        sendResponse({ ok: true, handled: true });
        return false;
      }

      if (msg.type === 'HD_PIN_SHOW_ERROR') {
        const text = msg.reason === 'restricted_page'
          ? 'Pin Screenshot недоступен на служебных страницах Chrome и в Chrome Web Store.'
          : 'Не удалось запустить Pin Screenshot. Проверьте доступ расширения к сайту.';
        showPinToast(text);
        sendResponse({ ok: true, handled: true });
        return false;
      }

      if (msg.type === 'HD_PIN_CLOSE_ALL') {
        for (const pin of Array.from(pins.values())) pin.close();
        if (isSelecting) cancelSelection();
        sendResponse({ ok: true, handled: true });
        return false;
      }

      return false;
    });
  }
})();
