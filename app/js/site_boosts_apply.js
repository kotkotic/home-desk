// ============================================================================
// Home Desk v7 — Site Boosts Early Applier (run_at: document_start)
// Storage key: chrome.storage.local['hd:v7:boosts']
// Zero-FOUC strategy: synchronous per-origin localStorage mirror + async
// chrome.storage.local reconciliation & live chrome.storage.onChanged updates.
// ============================================================================
(() => {
  'use strict';

  // Only run on http/https documents; guard against double injection
  const proto = window.location && window.location.protocol;
  if (proto !== 'http:' && proto !== 'https:') return;
  if (window.__HD_V7_BOOSTS_APPLY_LOADED__) return;
  window.__HD_V7_BOOSTS_APPLY_LOADED__ = true;

  const STORAGE_KEY = 'hd:v7:boosts';
  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  const CACHE_KEY = '__hd_v7_boost_cache__';
  const STYLE_ID = 'hd-v7-boosts-style';
  const HOSTNAME = (window.location.hostname || '').toLowerCase();
  const IS_TOP_FRAME = window === window.top;
  let boostsAllowed = true;
  let forceDarkAllowed = true;
  let cachedStorageAll = {};

  function isHostInExclusions(list) {
    if (!Array.isArray(list) || !list.length) return false;
    const h = HOSTNAME.replace(/^www\./, '');
    return list.some((raw) => {
      const rule = String(raw || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      return Boolean(rule) && (h === rule || h.endsWith('.' + rule));
    });
  }

  function evalBoostsAllowed(cfg) {
    if (!cfg || typeof cfg !== 'object') {
      boostsAllowed = true;
      forceDarkAllowed = true;
      return;
    }
    const domainBlocked = isHostInExclusions(cfg.excludedDomains);
    boostsAllowed = (!cfg.modules || cfg.modules.boosts !== false) && !domainBlocked;
    forceDarkAllowed = (!cfg.modules || cfg.modules.forceDark !== false) && !domainBlocked;
  }

  if (!HOSTNAME) return;

  const FONT_STACKS = {
    system: '',
    inter: '"Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif',
    jetbrains: '"JetBrains Mono", "SF Mono", "Cascadia Code", Consolas, ui-monospace, monospace',
    georgia: 'Georgia, "Cambria", "Times New Roman", Times, serif',
  };

  let styleEl = null;
  let lastAppliedCss = '';
  let lastDarkActive = false;

  function clamp(num, min, max, fallback) {
    const n = Number(num);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function normalizeDomainRule(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const enabled = raw.enabled !== false;

    const rawZapped = Array.isArray(raw.zapped) ? raw.zapped : [];
    const zapped = [];
    for (let i = 0; i < rawZapped.length; i++) {
      const item = rawZapped[i];
      const sel = typeof item === 'string'
        ? item.trim()
        : (item && typeof item.selector === 'string' ? item.selector.trim() : '');
      if (sel && sel.length <= 512) zapped.push(sel);
    }

    const darkRaw = raw.dark && typeof raw.dark === 'object' ? raw.dark : {};
    const dark = {
      enabled: Boolean(darkRaw.enabled),
      contrast: clamp(darkRaw.contrast, 80, 130, 100),
      brightness: clamp(darkRaw.brightness, 70, 120, 95),
    };

    const typoRaw = raw.typography && typeof raw.typography === 'object' ? raw.typography : {};
    const font = Object.prototype.hasOwnProperty.call(FONT_STACKS, typoRaw.font) ? typoRaw.font : 'system';
    const scale = clamp(typoRaw.scale, 90, 130, 100);

    const hasActiveEffect = enabled && (
      zapped.length > 0 ||
      dark.enabled ||
      font !== 'system' ||
      scale !== 100
    );

    return { enabled, zapped, dark, typography: { font, scale }, hasActiveEffect };
  }

  function parseRgbColor(str) {
    const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?/i);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    if (a < 0.15) return null;
    return [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
  }

  function relativeLuminance(rgb) {
    if (!rgb) return 1;
    const ch = rgb.map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  function isPageAlreadyDark() {
    try {
      const root = document.documentElement;
      if (!root) return false;
      const cm = (root.getAttribute('data-color-mode') || '').toLowerCase();
      const th = (root.getAttribute('data-theme') || root.getAttribute('data-bs-theme') || '').toLowerCase();
      if (cm === 'dark' || th.includes('dark') || root.classList.contains('dark')) return true;
      if (cm === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches && root.getAttribute('data-dark-theme')) {
        return true;
      }
      const hadAttr = root.hasAttribute('data-hd-dark');
      if (hadAttr) root.removeAttribute('data-hd-dark');
      const candidates = [document.body, root, document.querySelector('main, #app, #root')].filter(Boolean);
      let darkDetected = false;
      for (const el of candidates) {
        const bg = window.getComputedStyle(el).backgroundColor;
        const rgb = parseRgbColor(bg);
        if (rgb) {
          if (relativeLuminance(rgb) < 0.34) darkDetected = true;
          break;
        }
      }
      if (!darkDetected && document.body) {
        const textRgb = parseRgbColor(window.getComputedStyle(document.body).color);
        if (textRgb && relativeLuminance(textRgb) > 0.68) darkDetected = true;
      }
      if (hadAttr) root.setAttribute('data-hd-dark', '1');
      return darkDetected;
    } catch (_) {
      return false;
    }
  }

  function buildCss(rule, skipDark = false) {
    if (!rule || !rule.hasActiveEffect) return '';
    const parts = [];

    // 1. Element Zapper rules
    if (rule.zapped.length > 0) {
      // Emit each selector individually so one invalid selector never breaks others
      for (let i = 0; i < rule.zapped.length; i++) {
        parts.push(`${rule.zapped[i]} { display: none !important; visibility: hidden !important; }`);
      }
    }

    // 2. Smart Dark CSS (non-inverting charcoal theme; preserves media & position:fixed)
    if (IS_TOP_FRAME && rule.dark.enabled && !skipDark) {
      const bNorm = (rule.dark.brightness - 70) / 50; // 0..1
      const cNorm = (rule.dark.contrast - 80) / 50;   // 0..1
      const bgL = Math.round(9 + bNorm * 7);          // 9%..16%
      const surfL = bgL + 5;                          // 14%..21%
      const elevL = bgL + 9;                          // 18%..25%
      const inkL = Math.round(85 + cNorm * 10);       // 85%..95%
      const mediaOpacity = rule.dark.brightness <= 85 ? '0.92' : '1';
      parts.push(
        `html[data-hd-dark="1"] {` +
        ` --hd-dk-bg: hsl(224 14% ${bgL}%);` +
        ` --hd-dk-surf: hsl(224 13% ${surfL}%);` +
        ` --hd-dk-elev: hsl(224 12% ${elevL}%);` +
        ` --hd-dk-ink: hsl(222 22% ${inkL}%);` +
        ` --hd-dk-border: rgba(255, 255, 255, 0.12);` +
        ` --hd-dk-border-strong: rgba(255, 255, 255, 0.22);` +
        ` color-scheme: dark !important;` +
        ` scrollbar-color: rgba(255, 255, 255, 0.24) transparent;` +
        `}` +
        `html[data-hd-dark="1"], html[data-hd-dark="1"] > body {` +
        ` background-color: var(--hd-dk-bg) !important;` +
        ` color: var(--hd-dk-ink) !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(main, article, section, aside, header, footer, nav, div, ul, ol, li, dl, dd, dt, table, thead, tbody, tr, th, td, form, fieldset, dialog, pre, blockquote):not([id^="hd-"]):not([class*="hd-"]) {` +
        ` background-color: var(--hd-dk-bg) !important;` +
        ` color: var(--hd-dk-ink) !important;` +
        ` border-color: var(--hd-dk-border) !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(header, nav, aside, table, th, pre, code, kbd, blockquote, dialog, [role="dialog"], [role="menu"], [role="listbox"], [class*="card"], [class*="panel"], [class*="modal"]):not([id^="hd-"]):not([class*="hd-"]) {` +
        ` background-color: var(--hd-dk-surf) !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(body, main, header, nav, section, article, aside, div):not([id^="hd-"]):not([style*="url("]) {` +
        ` background-image: none !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(h1, h2, h3, h4, h5, h6, p, span, label, small, strong, em, td, th, li, dt, dd, figcaption):not([id^="hd-"]):not([class*="hd-"]) {` +
        ` color: inherit !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(a):not([id^="hd-"]):not([class*="hd-"]) { color: #7cb3ff !important; }` +
        `html[data-hd-dark="1"] :where(a:visited):not([id^="hd-"]):not([class*="hd-"]) { color: #b197ff !important; }` +
        `html[data-hd-dark="1"] :where(input, textarea, select, button):not([id^="hd-"]):not([class*="hd-"]) {` +
        ` background-color: var(--hd-dk-elev) !important;` +
        ` color: var(--hd-dk-ink) !important;` +
        ` border-color: var(--hd-dk-border-strong) !important;` +
        `}` +
        `html[data-hd-dark="1"] :where(img, video, picture, canvas, svg, iframe, embed, object):not([id^="hd-"]) {` +
        ` filter: none !important;` +
        ` opacity: ${mediaOpacity} !important;` +
        `}`
      );
    }

    // 3. Custom Font (excludes icon font elements & Home Desk overlays)
    const stack = FONT_STACKS[rule.typography.font];
    if (stack) {
      const codeExclude = rule.typography.font === 'jetbrains' ? '' : ', pre, code, kbd, samp';
      parts.push(
        `html, body, p, li, a, span, div, h1, h2, h3, h4, h5, h6, input, textarea, button, select, article, section, main, td, th, blockquote, label {` +
        ` font-family: ${stack} !important;` +
        `}` +
        ` :where(i, [class*="icon"], [class*="fa-"], [class*="bi-"], .material-icons, .material-symbols-outlined, .material-symbols-rounded, svg, #hd-boosts-host, #hd-boosts-zapper-layer, #hd-zen-launcher-host, #hd-pomo-host${codeExclude}) {` +
        ` font-family: revert !important;` +
        `}`
      );
    }

    // 4. Text Scale (90% - 130%) without double-scaling body or breaking fixed coordinates
    if (rule.typography.scale !== 100) {
      parts.push(
        `html { font-size: ${rule.typography.scale}% !important; }` +
        ` body { font-size: 1rem !important; }`
      );
    }

    return parts.join('\n');
  }

  function ensureStyleElement() {
    if (styleEl && styleEl.isConnected) return styleEl;
    const existing = document.getElementById(STYLE_ID);
    if (existing && existing.tagName === 'STYLE') {
      styleEl = existing;
      return styleEl;
    }
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.setAttribute('data-hd-boosts', '1');
    const mountTarget = document.head || document.documentElement;
    if (mountTarget) {
      mountTarget.appendChild(el);
      styleEl = el;
    }
    return styleEl;
  }

  let lastAppliedRule = null;

  function applyRule(rawRule) {
    lastAppliedRule = rawRule;
    const rawNorm = normalizeDomainRule(rawRule);
    const rule = (boostsAllowed || forceDarkAllowed) && rawNorm ? {
      ...rawNorm,
      dark: { ...rawNorm.dark, enabled: Boolean(forceDarkAllowed && rawNorm.dark.enabled) },
      zapped: boostsAllowed ? rawNorm.zapped : [],
      typography: boostsAllowed ? rawNorm.typography : { font: 'system', scale: 100 },
    } : null;
    if (rule) {
      rule.hasActiveEffect = Boolean(rule.dark.enabled || rule.zapped.length > 0 || rule.typography.font !== 'system' || rule.typography.scale !== 100);
    }
    const alreadyDark = Boolean(IS_TOP_FRAME && rule && rule.hasActiveEffect && rule.dark.enabled && isPageAlreadyDark());
    const darkActive = Boolean(IS_TOP_FRAME && rule && rule.hasActiveEffect && rule.dark.enabled && !alreadyDark);
    const css = buildCss(rule, alreadyDark);

    const root = document.documentElement;
    if (root) {
      if (alreadyDark) root.setAttribute('data-hd-dark-skipped', 'already-dark');
      else root.removeAttribute('data-hd-dark-skipped');

      if (darkActive !== lastDarkActive) {
        lastDarkActive = darkActive;
        if (darkActive) root.setAttribute('data-hd-dark', '1');
        else root.removeAttribute('data-hd-dark');
      }
    }

    if (!css) {
      if (styleEl && styleEl.isConnected) styleEl.remove();
      styleEl = null;
      lastAppliedCss = '';
      return;
    }

    if (css !== lastAppliedCss || !styleEl || !styleEl.isConnected) {
      const el = ensureStyleElement();
      if (el) {
        el.textContent = css;
        lastAppliedCss = css;
      }
    }
  }

  function readLocalCache() {
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.host !== HOSTNAME) return null;
      return parsed.rule || null;
    } catch (_) {
      return null;
    }
  }

  function writeLocalCache(rawRule) {
    try {
      const norm = normalizeDomainRule(rawRule);
      if (!norm || !norm.hasActiveEffect) {
        window.localStorage.removeItem(CACHE_KEY);
        return;
      }
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ host: HOSTNAME, rule: rawRule }));
    } catch (_) {
      // Ignore storage quota or sandboxed iframe restrictions
    }
  }

  // Step 1: Synchronous zero-FOUC paint from per-origin cache
  const cachedRule = readLocalCache();
  if (cachedRule) {
    applyRule(cachedRule);
  }

  // Step 2: Reconcile asynchronously against authoritative chrome.storage.local
  function syncFromExtensionStorage() {
    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    try {
      chrome.storage.local.get([STORAGE_KEY, MODULES_CFG_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (res && res[MODULES_CFG_KEY]) evalBoostsAllowed(res[MODULES_CFG_KEY]);
        const all = res && res[STORAGE_KEY] && typeof res[STORAGE_KEY] === 'object' ? res[STORAGE_KEY] : {};
        cachedStorageAll = all;
        const domainRule = all[HOSTNAME] || null;
        writeLocalCache((boostsAllowed || forceDarkAllowed) ? domainRule : null);
        applyRule(domainRule);
      });
    } catch (_) {}
  }

  syncFromExtensionStorage();

  // Step 3: Live updates across tabs & from overlay panel
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local') return;
      if (changes[MODULES_CFG_KEY]) {
        evalBoostsAllowed(changes[MODULES_CFG_KEY].newValue);
        const domainRule = cachedStorageAll[HOSTNAME] || null;
        writeLocalCache((boostsAllowed || forceDarkAllowed) ? domainRule : null);
        applyRule(domainRule);
      }
      if (changes[STORAGE_KEY]) {
        const nextAll = changes[STORAGE_KEY].newValue;
        cachedStorageAll = (nextAll && typeof nextAll === 'object') ? nextAll : {};
        const domainRule = cachedStorageAll[HOSTNAME] || null;
        writeLocalCache((boostsAllowed || forceDarkAllowed) ? domainRule : null);
        applyRule(domainRule);
      }
    });
  }

  // Step 4: Guard against SPA frameworks wiping <head> or hydrating dark classes later
  document.addEventListener('DOMContentLoaded', () => {
    if (lastAppliedRule) applyRule(lastAppliedRule);
    setTimeout(() => {
      if (lastAppliedRule) applyRule(lastAppliedRule);
    }, 250);
  }, { once: true, passive: true });
})();
