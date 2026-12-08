// =========================================================================
// Home Desk v7.2 — Unified Overlay UI Kit (js/overlay_theme_kit.js)
// Single source of truth for Shadow DOM overlays:
//   Alt+T Launcher, Alt+V Clipboard, Alt+N Floating Note, Alt+B Boosts,
//   Peek/PiP, Selection Square, Reader Mode, Pin Screenshot, Help Mode.
// Exposes window.HDOverlayThemeKit (idempotent across repeated injections).
// =========================================================================
(() => {
  'use strict';

  if (window.HDOverlayThemeKit && window.HDOverlayThemeKit.version === '7.2.0') {
    return;
  }

  function hexToRgb(hex) {
    const clean = String(hex || '').replace('#', '').trim();
    if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }

  function relLum([r, g, b]) {
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function pickAccentInk(hex) {
    const rgb = hexToRgb(hex);
    if (!rgb) return '#FFFFFF';
    const l = relLum(rgb);
    const whiteRatio = 1.05 / (l + 0.05);
    const darkRatio = (l + 0.05) / 0.065;
    return whiteRatio >= darkRatio ? '#FFFFFF' : '#111113';
  }

  function getBaseCss() {
    const mem = Number(navigator.deviceMemory || 0);
    const cores = Number(navigator.hardwareConcurrency || 0);
    const isLiteHw = (mem > 0 && mem <= 4) || (cores > 0 && cores <= 4);
    return `
      :host {
        --hd-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
        --hd-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
        --hd-dur-fast: 140ms;
        --hd-dur-med: 185ms;
      }

      .hd-ov-root [hidden] {
        display: none !important;
      }
      ${isLiteHw ? '.hd-ov-root, .hd-ov-root * { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }' : ''}

      /* ── Semantic Design Tokens (Default: Studio Matte · Nothing Obsidian) ── */
      .hd-ov-root {
        --hd-font-sans: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
        --hd-font-mono: "JetBrains Mono", "SF Mono", "Cascadia Code", Consolas, ui-monospace, monospace;
        --hd-font-display: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif;

        --hd-bg: #0A0A0B;
        --hd-surface-1: #111113;
        --hd-surface-2: #18181C;
        --hd-hairline: rgba(255, 255, 255, 0.09);
        --hd-border-strong: rgba(255, 255, 255, 0.19);
        --hd-text-1: #F3F4F6;
        --hd-text-2: #B6BAC4;
        --hd-text-muted: #7C818E;

        --hd-accent: #D71921;
        --hd-accent-soft: rgba(215, 25, 33, 0.16);
        --hd-accent-ink: #FFFFFF;
        --hd-danger: #EF4444;
        --hd-ok: #34D399;
        --hd-warn: #F59E0B;

        --hd-radius-outer: 12px;
        --hd-radius-inner: 8px;
        --hd-radius-chip: 6px;
        --hd-shadow: 0 24px 64px rgba(0, 0, 0, 0.56), 0 4px 16px rgba(0, 0, 0, 0.34);
        --hd-backdrop: rgba(6, 7, 10, 0.62);
        --hd-blur: 24px;
        --hd-sat: 1.25;
        --hd-specular: rgba(255, 255, 255, 0.08);
        --hd-hover: rgba(255, 255, 255, 0.06);
        --hd-press-transform: scale(0.975);

        /* Legacy compatibility aliases */
        --hd-panel-bg: var(--hd-bg);
        --hd-panel-surface: var(--hd-surface-1);
        --hd-panel-elev: var(--hd-surface-2);
        --hd-panel-well: var(--hd-bg);
        --hd-panel-hover: var(--hd-hover);
        --hd-panel-border: var(--hd-hairline);
        --hd-panel-border-strong: var(--hd-border-strong);
        --hd-panel-specular: var(--hd-specular);
        --hd-panel-ink: var(--hd-text-1);
        --hd-panel-ink-2: var(--hd-text-2);
        --hd-panel-ink-muted: var(--hd-text-muted);
        --hd-panel-backdrop: var(--hd-backdrop);
        --hd-panel-blur: var(--hd-blur);
        --hd-panel-sat: var(--hd-sat);
        --hd-panel-radius: var(--hd-radius-outer);
        --hd-panel-inner-radius: var(--hd-radius-inner);
        --hd-panel-shadow: var(--hd-shadow);
        --hd-panel-pop-bg: var(--hd-surface-2);

        font-family: var(--hd-font-sans);
        color: var(--hd-text-1);
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
        font-variant-numeric: tabular-nums;
        color-scheme: dark;
      }

      /* ── 1. Studio Matte · Nothing (Obsidian / Graphite / Chalk Day) ── */
      .hd-ov-root[data-theme="nothing"] {
        --hd-radius-outer: 12px;
        --hd-radius-inner: 8px;
        --hd-radius-chip: 6px;
        --hd-blur: 20px;
        --hd-sat: 1.15;
      }
      .hd-ov-root[data-theme="nothing"][data-palette="nothing-graphite"] {
        --hd-bg: #101114;
        --hd-surface-1: #16181D;
        --hd-surface-2: #1F2128;
        --hd-accent: #E8EAEF;
        --hd-accent-soft: rgba(232, 234, 239, 0.14);
        --hd-accent-ink: #101114;
      }
      .hd-ov-root[data-theme="nothing"][data-palette="nothing-day"] {
        --hd-bg: #EFEFED;
        --hd-surface-1: #F8F8F6;
        --hd-surface-2: #E6E6E2;
        --hd-hairline: rgba(17, 17, 19, 0.11);
        --hd-border-strong: rgba(17, 17, 19, 0.24);
        --hd-text-1: #111113;
        --hd-text-2: #44444A;
        --hd-text-muted: #6C6C74;
        --hd-accent: #D71921;
        --hd-accent-soft: rgba(215, 25, 33, 0.12);
        --hd-accent-ink: #FFFFFF;
        --hd-shadow: 0 22px 54px rgba(17, 17, 19, 0.18), 0 4px 12px rgba(17, 17, 19, 0.08);
        --hd-backdrop: rgba(17, 17, 19, 0.36);
        --hd-specular: rgba(255, 255, 255, 0.72);
        --hd-hover: rgba(17, 17, 19, 0.055);
        color-scheme: light;
      }

      /* ── 2. Liquid Glass · macOS (Noir / Midsummer) ── */
      .hd-ov-root[data-theme="liquid"] {
        --hd-bg: rgba(16, 18, 25, 0.90);
        --hd-surface-1: rgba(25, 29, 39, 0.86);
        --hd-surface-2: rgba(38, 43, 56, 0.90);
        --hd-hairline: rgba(255, 255, 255, 0.14);
        --hd-border-strong: rgba(255, 255, 255, 0.26);
        --hd-text-1: #FFFFFF;
        --hd-text-2: rgba(255, 255, 255, 0.84);
        --hd-text-muted: rgba(235, 240, 250, 0.62);
        --hd-accent: #E8ECF4;
        --hd-accent-soft: rgba(232, 236, 244, 0.18);
        --hd-accent-ink: #12141A;
        --hd-radius-outer: 22px;
        --hd-radius-inner: 14px;
        --hd-radius-chip: 10px;
        --hd-blur: 32px;
        --hd-sat: 1.45;
        --hd-shadow: 0 28px 72px rgba(4, 5, 9, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.22);
        --hd-backdrop: rgba(8, 10, 14, 0.54);
        --hd-specular: rgba(255, 255, 255, 0.24);
        --hd-hover: rgba(255, 255, 255, 0.09);
        color-scheme: dark;
      }
      .hd-ov-root[data-theme="liquid"][data-palette="liquid-midsummer"] {
        --hd-bg: rgba(26, 22, 17, 0.90);
        --hd-surface-1: rgba(38, 33, 25, 0.86);
        --hd-surface-2: rgba(54, 46, 35, 0.90);
        --hd-accent: #F0C98A;
        --hd-accent-soft: rgba(240, 201, 138, 0.20);
        --hd-accent-ink: #1C1812;
        --hd-specular: rgba(255, 238, 206, 0.24);
      }

      /* ── 3. Clay Studio · Warm Paper / Nocturne (Sand / Almond / Espresso) ── */
      .hd-ov-root[data-theme="clay"] {
        --hd-bg: #EAE5DA;
        --hd-surface-1: #FAF7F1;
        --hd-surface-2: #F0EBE0;
        --hd-hairline: rgba(31, 27, 23, 0.13);
        --hd-border-strong: rgba(31, 27, 23, 0.28);
        --hd-text-1: #1F1B17;
        --hd-text-2: #4E463E;
        --hd-text-muted: #70665B;
        --hd-accent: #C64123;
        --hd-accent-soft: rgba(198, 65, 35, 0.13);
        --hd-accent-ink: #FFFFFF;
        --hd-danger: #B33A32;
        --hd-ok: #3B6926;
        --hd-warn: #8E5E12;
        --hd-radius-outer: 6px;
        --hd-radius-inner: 4px;
        --hd-radius-chip: 4px;
        --hd-blur: 14px;
        --hd-sat: 1.1;
        --hd-shadow: 0 20px 48px rgba(31, 27, 23, 0.20), 0 2px 6px rgba(31, 27, 23, 0.10);
        --hd-backdrop: rgba(28, 24, 19, 0.40);
        --hd-specular: rgba(255, 255, 255, 0.85);
        --hd-hover: rgba(31, 27, 23, 0.055);
        --hd-press-transform: translateY(1px);
        color-scheme: light;
      }
      .hd-ov-root[data-theme="clay"][data-palette="almond"] {
        --hd-bg: #E2D9CA;
        --hd-surface-1: #F5EFE4;
        --hd-surface-2: #EAE1D2;
        --hd-accent: #8F1D3A;
        --hd-accent-soft: rgba(143, 29, 58, 0.13);
        --hd-accent-ink: #FFFFFF;
      }
      .hd-ov-root[data-theme="clay"][data-palette="espresso"] {
        --hd-bg: #131210;
        --hd-surface-1: #1B1917;
        --hd-surface-2: #24211E;
        --hd-hairline: rgba(239, 236, 230, 0.12);
        --hd-border-strong: rgba(239, 236, 230, 0.25);
        --hd-text-1: #EFECE6;
        --hd-text-2: #BEB6AA;
        --hd-text-muted: #8E867B;
        --hd-accent: #DF5D3F;
        --hd-accent-soft: rgba(223, 93, 63, 0.18);
        --hd-accent-ink: #131210;
        --hd-danger: #EA857D;
        --hd-ok: #8EC06C;
        --hd-warn: #E8BA62;
        --hd-shadow: 0 24px 60px rgba(0, 0, 0, 0.56), 0 4px 12px rgba(0, 0, 0, 0.34);
        --hd-backdrop: rgba(10, 9, 8, 0.62);
        --hd-specular: rgba(255, 248, 240, 0.07);
        --hd-hover: rgba(239, 236, 230, 0.065);
        color-scheme: dark;
      }

      /* ── 4. Vice HUD · Night Drive (GTA VI: Day / Dusk / Night) ── */
      .hd-ov-root[data-theme="gta6"] {
        --hd-font-display: "Barlow Condensed", "Oswald", "Roboto Condensed", "Inter", sans-serif;
        --hd-bg: rgba(11, 14, 24, 0.92);
        --hd-surface-1: rgba(17, 22, 36, 0.88);
        --hd-surface-2: rgba(25, 32, 52, 0.92);
        --hd-hairline: rgba(255, 255, 255, 0.13);
        --hd-border-strong: rgba(255, 255, 255, 0.28);
        --hd-text-1: #F3F6FC;
        --hd-text-2: rgba(218, 228, 246, 0.82);
        --hd-text-muted: rgba(164, 180, 208, 0.68);
        --hd-accent: #38D9C0;
        --hd-accent-soft: rgba(56, 217, 192, 0.18);
        --hd-accent-ink: #0A0E16;
        --hd-radius-outer: 4px;
        --hd-radius-inner: 2px;
        --hd-radius-chip: 2px;
        --hd-blur: 24px;
        --hd-sat: 1.35;
        --hd-shadow: 0 28px 72px rgba(0, 0, 0, 0.60), 0 4px 14px rgba(0, 0, 0, 0.36);
        --hd-backdrop: rgba(8, 10, 18, 0.66);
        --hd-specular: rgba(255, 255, 255, 0.10);
        --hd-hover: rgba(255, 255, 255, 0.075);
        color-scheme: dark;
      }
      .hd-ov-root[data-theme="gta6"][data-palette="gta6-day"] {
        --hd-bg: rgba(20, 22, 29, 0.90);
        --hd-surface-1: rgba(28, 31, 40, 0.88);
        --hd-surface-2: rgba(38, 42, 54, 0.92);
        --hd-accent: #FF3B82;
        --hd-accent-soft: rgba(255, 59, 130, 0.18);
        --hd-accent-ink: #FFFFFF;
      }
      .hd-ov-root[data-theme="gta6"][data-palette="gta6-dusk"] {
        --hd-bg: rgba(23, 18, 28, 0.92);
        --hd-surface-1: rgba(33, 26, 39, 0.88);
        --hd-surface-2: rgba(45, 36, 52, 0.92);
        --hd-accent: #F08A5D;
        --hd-accent-soft: rgba(240, 138, 93, 0.18);
        --hd-accent-ink: #1B141A;
      }

      /* ── Shared Surface, Button & Motion Primitives ── */
      .hd-ov-panel {
        position: relative;
        background: var(--hd-bg);
        color: var(--hd-text-1);
        border: 1px solid var(--hd-border-strong);
        border-radius: var(--hd-radius-outer);
        box-shadow: var(--hd-shadow);
        backdrop-filter: blur(var(--hd-blur)) saturate(var(--hd-sat));
        -webkit-backdrop-filter: blur(var(--hd-blur)) saturate(var(--hd-sat));
      }

      .hd-ov-enter {
        animation: hdOvIn var(--hd-dur-med) var(--hd-ease-out) both;
      }
      @keyframes hdOvIn {
        from { opacity: 0; transform: translateY(4px) scale(0.978); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      .hd-ov-btn,
      .hd-ov-chip {
        font-family: inherit;
        border-radius: var(--hd-radius-chip);
        border: 1px solid var(--hd-hairline);
        background: var(--hd-surface-1);
        color: var(--hd-text-1);
        cursor: pointer;
        transition:
          transform var(--hd-dur-fast) var(--hd-ease-out),
          background-color var(--hd-dur-fast) var(--hd-ease-out),
          border-color var(--hd-dur-fast) var(--hd-ease-out),
          color var(--hd-dur-fast) var(--hd-ease-out),
          box-shadow var(--hd-dur-fast) var(--hd-ease-out);
      }

      .hd-ov-btn:not(:disabled):active,
      .hd-ov-chip:not(:disabled):active {
        transform: var(--hd-press-transform);
      }

      .hd-ov-btn:focus-visible,
      .hd-ov-chip:focus-visible {
        outline: 2px solid var(--hd-accent);
        outline-offset: 1px;
      }

      /* Theme Character: Studio Matte · Nothing */
      .hd-ov-root[data-theme="nothing"] .hd-ov-head {
        background-image: radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--hd-text-1) 8%, transparent) 1px, transparent 0);
        background-size: 10px 10px;
      }

      /* Theme Character: Liquid Glass · macOS */
      .hd-ov-root[data-theme="liquid"] .hd-ov-panel {
        box-shadow: var(--hd-shadow), inset 0 1px 0 rgba(255, 255, 255, 0.22);
      }
      .hd-ov-root[data-theme="liquid"] .hd-ov-btn,
      .hd-ov-root[data-theme="liquid"] .hd-ov-chip {
        border-radius: 999px;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
      }

      /* Theme Character: Clay Studio · Warm Paper / Nocturne */
      .hd-ov-root[data-theme="clay"] .hd-ov-btn,
      .hd-ov-root[data-theme="clay"] .hd-ov-chip {
        box-shadow: 0 1px 0 var(--hd-border-strong);
      }
      .hd-ov-root[data-theme="clay"] .hd-ov-btn:not(:disabled):active,
      .hd-ov-root[data-theme="clay"] .hd-ov-chip:not(:disabled):active {
        transform: translateY(1px);
        box-shadow: none;
      }

      /* Theme Character: Vice HUD · Calm at rest, neon contour strictly on hover/active */
      .hd-ov-root[data-theme="gta6"] .hd-ov-panel::after {
        content: "";
        position: absolute;
        inset: 4px;
        pointer-events: none;
        border-radius: 1px;
        background:
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) top left / 7px 1px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) top left / 1px 7px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) top right / 7px 1px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) top right / 1px 7px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) bottom left / 7px 1px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) bottom left / 1px 7px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) bottom right / 7px 1px no-repeat,
          linear-gradient(var(--hd-border-strong), var(--hd-border-strong)) bottom right / 1px 7px no-repeat;
        opacity: 0.45;
      }
      .hd-ov-root[data-theme="gta6"] .hd-ov-btn.is-active,
      .hd-ov-root[data-theme="gta6"] .hd-ov-chip.is-active {
        border-color: var(--hd-accent);
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--hd-accent) 40%, transparent);
      }

      @media (hover: hover) and (pointer: fine) {
        .hd-ov-btn:hover:not(:disabled),
        .hd-ov-chip:hover:not(:disabled) {
          background: var(--hd-surface-2);
          border-color: var(--hd-border-strong);
        }
        .hd-ov-root[data-theme="gta6"] .hd-ov-btn:hover:not(:disabled),
        .hd-ov-root[data-theme="gta6"] .hd-ov-chip:hover:not(:disabled) {
          border-color: var(--hd-accent);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--hd-accent) 45%, transparent);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .hd-ov-enter,
        .hd-ov-btn,
        .hd-ov-chip,
        .hd-ov-panel {
          animation: none !important;
          transition-duration: 1ms !important;
        }
      }
    `;
  }

  function resolveFallbackTheme() {
    try {
      const ds = document.documentElement?.dataset || {};
      const appDs = document.getElementById('app')?.dataset || {};
      const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(appDs.theme || ds.theme)
        ? (appDs.theme || ds.theme)
        : 'nothing';
      const palette = appDs.palette || ds.palette || (
        theme === 'clay' ? 'sand'
          : theme === 'liquid' ? 'liquid-noir'
            : theme === 'gta6' ? 'gta6-night'
              : 'nothing-obsidian'
      );
      return { theme, palette, accent: '' };
    } catch (_) {
      return { theme: 'nothing', palette: 'nothing-obsidian', accent: '' };
    }
  }

  function fetchThemeCtx() {
    return new Promise((resolve) => {
      try {
        if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
          chrome.runtime.sendMessage({ type: 'HD_LAUNCHER_GET_THEME_CTX' }, (res) => {
            if (!chrome.runtime.lastError && res && res.ok && res.theme) {
              resolve({
                theme: res.theme,
                palette: res.palette || '',
                accent: res.accent || '',
              });
              return;
            }
            resolve(resolveFallbackTheme());
          });
          return;
        }
      } catch (_) {}
      resolve(resolveFallbackTheme());
    });
  }

  function applyToRoot(rootEl, ctx = {}) {
    if (!rootEl) return;
    const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(ctx.theme) ? ctx.theme : 'nothing';
    const palette = ctx.palette || (
      theme === 'clay' ? 'sand'
        : theme === 'liquid' ? 'liquid-noir'
          : theme === 'gta6' ? 'gta6-night'
            : 'nothing-obsidian'
    );
    rootEl.setAttribute('data-theme', theme);
    rootEl.setAttribute('data-palette', palette);

    const accent = typeof ctx.accent === 'string' && /^#[0-9a-f]{6}$/i.test(ctx.accent.trim())
      ? ctx.accent.trim().toUpperCase()
      : '';
    if (accent) {
      const rgb = hexToRgb(accent);
      rootEl.style.setProperty('--hd-accent', accent);
      rootEl.style.setProperty('--hd-accent-ink', pickAccentInk(accent));
      if (rgb) {
        rootEl.style.setProperty('--hd-accent-soft', `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0.16)`);
      }
    } else {
      rootEl.style.removeProperty('--hd-accent');
      rootEl.style.removeProperty('--hd-accent-ink');
      rootEl.style.removeProperty('--hd-accent-soft');
    }
  }

  function watchTheme(rootEl, onUpdate) {
    let disposed = false;
    const refresh = async () => {
      if (disposed) return;
      const ctx = await fetchThemeCtx();
      if (disposed) return;
      applyToRoot(rootEl, ctx);
      if (typeof onUpdate === 'function') onUpdate(ctx);
    };

    let storageListener = null;
    try {
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        storageListener = (changes, area) => {
          if (area === 'local' && changes['nt:state']) {
            refresh();
          }
        };
        chrome.storage.onChanged.addListener(storageListener);
      }
    } catch (_) {}

    let observer = null;
    try {
      const target = document.getElementById('app') || document.documentElement;
      if (target && typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => {
          const fb = resolveFallbackTheme();
          applyToRoot(rootEl, fb);
          if (typeof onUpdate === 'function') onUpdate(fb);
        });
        observer.observe(target, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
      }
    } catch (_) {}

    return () => {
      disposed = true;
      if (storageListener && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        try { chrome.storage.onChanged.removeListener(storageListener); } catch (_) {}
      }
      if (observer) observer.disconnect();
    };
  }

  window.HDOverlayThemeKit = {
    version: '7.2.0',
    getBaseCss,
    resolveFallbackTheme,
    fetchThemeCtx,
    applyToRoot,
    watchTheme,
    pickAccentInk,
  };
})();
