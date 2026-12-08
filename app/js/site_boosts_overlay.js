// ============================================================================
// Home Desk v7 — Site Boosts Floating Control Panel & Element Zapper
// Architecture:
//   - Lazy-mounted Shadow DOM (#hd-boosts-host) — zero DOM/CSS cost until opened
//   - Dedicated Shadow DOM Zapper highlight layer (#hd-boosts-zapper-layer)
//   - Syncs with Home Desk theme tokens (css/theme_tokens.css) + OKLCH fallback
//   - Storage key: chrome.storage.local['hd:v7:boosts']
//   - Trigger: Alt+B (local keydown fallback + chrome.commands), Side Panel, Alt+T
// ============================================================================
(() => {
  'use strict';

  const proto = window.location && window.location.protocol;
  if (proto !== 'http:' && proto !== 'https:') {
    if (window.location?.protocol === 'chrome-extension:' && typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (msg?.type !== 'HD_TOGGLE_BOOSTS' && msg?.type !== 'HD_OPEN_BOOSTS') return false;
        sendResponse?.({ ok: false, handled: true, reason: 'restricted_page' });
        return false;
      });
    }
    return;
  }
  if (window !== window.top) return; // Control panel & zapper live on top frame only
  if (window.__HD_V7_BOOSTS_OVERLAY_LOADED__) return;
  window.__HD_V7_BOOSTS_OVERLAY_LOADED__ = true;

  const STORAGE_KEY = 'hd:v7:boosts';
  const HOST_ID = 'hd-boosts-host';
  const ZAPPER_LAYER_ID = 'hd-boosts-zapper-layer';
  const HOSTNAME = (window.location.hostname || '').toLowerCase();
  if (!HOSTNAME) return;

  const FONT_OPTIONS = [
    { id: 'system', label: 'Системный', sample: 'Aa' },
    { id: 'inter', label: 'Inter', sample: 'Aa' },
    { id: 'jetbrains', label: 'JetBrains Mono', sample: '01' },
    { id: 'georgia', label: 'Georgia', sample: 'Aa' },
  ];

  const DEFAULT_RULE = () => ({
    enabled: true,
    zapped: [],
    dark: { enabled: false, contrast: 100, brightness: 95 },
    typography: { font: 'system', scale: 100 },
    updatedAt: Date.now(),
  });

  // ==========================================================================
  // State
  // ==========================================================================
  let hostEl = null;
  let shadowRoot = null;
  let themeRoot = null;
  let panelEl = null;
  let isOpen = false;
  let isMounted = false;

  let zapperLayerHost = null;
  let zapperShadow = null;
  let zapperBox = null;
  let zapperBadge = null;
  let zapperActive = false;
  let hoveredEl = null;
  let hoverRafId = 0;
  let lastPointer = { x: 0, y: 0 };

  let currentRule = DEFAULT_RULE();
  const undoStack = []; // LIFO of { selector, label, addedAt }

  let dragOffset = { x: 0, y: 0 };
  let isDragging = false;
  let dragStart = { pointerX: 0, pointerY: 0, baseX: 0, baseY: 0, pointerId: -1 };
  let toastTimer = 0;
  let openSeq = 0;
  let lastToggleAt = 0;

  function hasValidExtensionContext() {
    try {
      return typeof chrome === 'undefined' || !chrome.runtime || Boolean(chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  // ==========================================================================
  // Minimalist Vector Stroke Icons (1.75px stroke, zero emojis)
  // ==========================================================================
  const ICONS = {
    boost: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    zapper: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    type: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><polyline points="3 3 3 8 8 8"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    grip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="7" r="0.8"/><circle cx="15" cy="7" r="0.8"/><circle cx="9" cy="12" r="0.8"/><circle cx="15" cy="12" r="0.8"/><circle cx="9" cy="17" r="0.8"/><circle cx="15" cy="17" r="0.8"/></svg>',
  };

  // ==========================================================================
  // Storage Helpers (hd:v7:boosts)
  // ==========================================================================
  function clamp(num, min, max, fallback) {
    const n = Number(num);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function normalizeRule(raw) {
    const base = DEFAULT_RULE();
    if (!raw || typeof raw !== 'object') return base;

    base.enabled = raw.enabled !== false;

    const rawZapped = Array.isArray(raw.zapped) ? raw.zapped : [];
    const seen = new Set();
    base.zapped = [];
    for (const item of rawZapped) {
      const selector = typeof item === 'string'
        ? item.trim()
        : (item && typeof item.selector === 'string' ? item.selector.trim() : '');
      if (!selector || seen.has(selector)) continue;
      seen.add(selector);
      base.zapped.push({
        selector,
        label: (item && typeof item.label === 'string' && item.label.trim()) ? item.label.trim() : selector,
        addedAt: (item && Number(item.addedAt)) || Date.now(),
      });
    }

    if (raw.dark && typeof raw.dark === 'object') {
      base.dark.enabled = Boolean(raw.dark.enabled);
      base.dark.contrast = clamp(raw.dark.contrast, 80, 130, 100);
      base.dark.brightness = clamp(raw.dark.brightness, 70, 120, 95);
    }

    if (raw.typography && typeof raw.typography === 'object') {
      const f = String(raw.typography.font || 'system');
      base.typography.font = FONT_OPTIONS.some((o) => o.id === f) ? f : 'system';
      base.typography.scale = clamp(raw.typography.scale, 90, 130, 100);
    }

    base.updatedAt = Number(raw.updatedAt) || Date.now();
    return base;
  }

  function isRuleEmpty(rule) {
    return (
      rule.zapped.length === 0 &&
      !rule.dark.enabled &&
      rule.typography.font === 'system' &&
      rule.typography.scale === 100
    );
  }

  function loadDomainRule() {
    return new Promise((resolve) => {
      if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) {
        resolve(DEFAULT_RULE());
        return;
      }
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) {
          resolve(DEFAULT_RULE());
          return;
        }
        const all = (res && res[STORAGE_KEY] && typeof res[STORAGE_KEY] === 'object') ? res[STORAGE_KEY] : {};
        resolve(normalizeRule(all[HOSTNAME]));
      });
    });
  }

  function saveDomainRule(nextRule) {
    currentRule = normalizeRule(nextRule);
    currentRule.updatedAt = Date.now();

    if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
    chrome.storage.local.get([STORAGE_KEY], (res) => {
      if (chrome.runtime && chrome.runtime.lastError) return;
      const all = (res && res[STORAGE_KEY] && typeof res[STORAGE_KEY] === 'object')
        ? { ...res[STORAGE_KEY] }
        : {};
      if (isRuleEmpty(currentRule)) {
        delete all[HOSTNAME];
      } else {
        all[HOSTNAME] = currentRule;
      }
      chrome.storage.local.set({ [STORAGE_KEY]: all });
    });
  }

  // ==========================================================================
  // Resilient CSS Selector Generator for Element Zapper
  // ==========================================================================
  const UNSTABLE_ID_RE = /(^:r[0-9a-z]+:?$|^(ember|react|radix|headlessui|mui|chakra|el-id|yui|ext-gen)[-_]?\d+|[0-9a-f]{8,}|\d{4,})/i;
  const UNSTABLE_CLASS_RE = /(^(css|sc|emotion|styled|jsx|svelte|chakra|tw|MuiBox-root)-[a-z0-9_-]+$|^_[a-z0-9]{5,}$|^[a-z]{1,3}[A-Z0-9][a-zA-Z0-9]{5,}$|^(is-|has-|hover|focus|active|open|visible|selected|animate-|transition-)|[\[\]:\/!@])/i;

  function cssEscape(str) {
    if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
      return CSS.escape(str);
    }
    return String(str).replace(/([^\w-])/g, '\\$1');
  }

  function isUniqueSelector(sel) {
    try {
      return document.querySelectorAll(sel).length === 1;
    } catch (_) {
      return false;
    }
  }

  function getStableClasses(el) {
    if (!el || !el.classList || el.classList.length === 0) return [];
    const out = [];
    for (const cls of el.classList) {
      if (!cls || cls.length < 2 || cls.length > 48) continue;
      if (UNSTABLE_CLASS_RE.test(cls)) continue;
      out.push(cls);
      if (out.length >= 2) break;
    }
    return out;
  }

  function getStableAttrSelector(el) {
    const attrs = ['data-testid', 'data-test-id', 'data-qa', 'data-cy', 'data-component', 'data-section', 'aria-label'];
    for (const name of attrs) {
      const val = el.getAttribute && el.getAttribute(name);
      if (!val) continue;
      const trimmed = val.trim();
      if (!trimmed || trimmed.length > 64 || /[\r\n"\\]/.test(trimmed)) continue;
      const tag = el.tagName.toLowerCase();
      const cand = `${tag}[${name}="${trimmed.replace(/"/g, '\\"')}"]`;
      if (isUniqueSelector(cand)) return cand;
    }
    return '';
  }

  function buildElementSegment(el) {
    const tag = el.tagName.toLowerCase();
    if (el.id && !UNSTABLE_ID_RE.test(el.id) && el.id.length <= 64) {
      const byId = `#${cssEscape(el.id)}`;
      if (isUniqueSelector(byId)) return { seg: byId, terminal: true };
    }

    const byAttr = getStableAttrSelector(el);
    if (byAttr) return { seg: byAttr, terminal: true };

    const classes = getStableClasses(el);
    let seg = tag;
    if (classes.length > 0) {
      seg += classes.map((c) => `.${cssEscape(c)}`).join('');
    }

    // Add :nth-of-type only if sibling of same tag exists and segment isn't unique among siblings
    const parent = el.parentElement;
    if (parent) {
      const sameTagSiblings = Array.from(parent.children).filter((c) => c.tagName === el.tagName);
      if (sameTagSiblings.length > 1) {
        const sameSegSiblings = classes.length > 0
          ? sameTagSiblings.filter((c) => classes.every((cls) => c.classList.contains(cls)))
          : sameTagSiblings;
        if (sameSegSiblings.length > 1) {
          const idx = sameTagSiblings.indexOf(el) + 1;
          seg += `:nth-of-type(${idx})`;
        }
      }
    }

    return { seg, terminal: false };
  }

  function buildStableSelector(el) {
    if (!el || el.nodeType !== 1) return '';
    const segments = [];
    let cur = el;
    let depth = 0;

    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement && depth < 5) {
      const { seg, terminal } = buildElementSegment(cur);
      segments.unshift(seg);
      const candidate = segments.join(' > ');
      if (terminal || isUniqueSelector(candidate)) {
        return candidate;
      }
      cur = cur.parentElement;
      depth++;
    }

    return segments.join(' > ') || el.tagName.toLowerCase();
  }

  function buildReadableLabel(el, selector) {
    const tag = el.tagName.toLowerCase();
    if (el.id && !UNSTABLE_ID_RE.test(el.id)) return `${tag}#${el.id}`;
    const classes = getStableClasses(el);
    if (classes.length > 0) return `${tag}.${classes.join('.')}`;
    return selector.length > 44 ? `…${selector.slice(-43)}` : selector;
  }

  // ==========================================================================
  // Element Zapper Layer (Dedicated Shadow DOM)
  // ==========================================================================
  function ensureZapperLayer() {
    if (zapperLayerHost && zapperLayerHost.isConnected) return;
    zapperLayerHost = document.createElement('div');
    zapperLayerHost.id = ZAPPER_LAYER_ID;
    zapperLayerHost.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    zapperShadow = zapperLayerHost.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      .hd-zap-box {
        position: fixed;
        top: 0;
        left: 0;
        box-sizing: border-box;
        border: 2px dashed oklch(0.62 0.21 25);
        background: oklch(0.62 0.21 25 / 0.10);
        border-radius: 4px;
        pointer-events: none;
        will-change: transform, width, height;
        opacity: 0;
        transition: opacity 110ms cubic-bezier(0.23, 1, 0.32, 1);
      }
      .hd-zap-box.is-visible { opacity: 1; }
      .hd-zap-badge {
        position: absolute;
        left: 0;
        top: -28px;
        max-width: min(420px, 86vw);
        padding: 4px 8px;
        border-radius: 6px;
        background: oklch(0.18 0.014 255 / 0.94);
        border: 1px solid oklch(0.62 0.21 25 / 0.55);
        color: oklch(0.96 0.006 255);
        font-family: "JetBrains Mono", "SF Mono", Consolas, ui-monospace, monospace;
        font-size: 11px;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 6px 18px oklch(0 0 0 / 0.34);
      }
      .hd-zap-badge.is-below {
        top: calc(100% + 6px);
      }
      .hd-zap-dims {
        color: oklch(0.75 0.012 255);
        margin-left: 6px;
      }
      @media (prefers-reduced-motion: reduce) {
        .hd-zap-box { transition: none; }
      }
    `;

    zapperBox = document.createElement('div');
    zapperBox.className = 'hd-zap-box';
    zapperBadge = document.createElement('div');
    zapperBadge.className = 'hd-zap-badge';
    zapperBox.appendChild(zapperBadge);

    zapperShadow.append(style, zapperBox);
    (document.documentElement || document.body).appendChild(zapperLayerHost);
  }

  function isOwnElement(el) {
    if (!el) return true;
    if (el === hostEl || el === zapperLayerHost) return true;
    if (el.id === HOST_ID || el.id === ZAPPER_LAYER_ID) return true;
    if (el.id === 'hd-zen-launcher-host' || el.id === 'hd-pomo-host') return true;
    return Boolean(el.closest && el.closest(`#${HOST_ID}, #${ZAPPER_LAYER_ID}`));
  }

  function isZappableTarget(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el === document.documentElement || el === document.body) return false;
    if (isOwnElement(el)) return false;
    return true;
  }

  function updateZapperHighlight(target) {
    if (!zapperBox || !zapperBadge) return;
    if (!isZappableTarget(target)) {
      zapperBox.classList.remove('is-visible');
      return;
    }
    const rect = target.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) {
      zapperBox.classList.remove('is-visible');
      return;
    }

    zapperBox.style.transform = `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`;
    zapperBox.style.width = `${Math.round(rect.width)}px`;
    zapperBox.style.height = `${Math.round(rect.height)}px`;
    zapperBox.classList.add('is-visible');

    const sel = buildStableSelector(target);
    const shortSel = sel.length > 52 ? `…${sel.slice(-51)}` : sel;
    zapperBadge.textContent = shortSel;
    const dims = document.createElement('span');
    dims.className = 'hd-zap-dims';
    dims.textContent = `${Math.round(rect.width)}×${Math.round(rect.height)}`;
    zapperBadge.appendChild(dims);

    // Flip badge below element if near top viewport edge
    if (rect.top < 36) {
      zapperBadge.classList.add('is-below');
    } else {
      zapperBadge.classList.remove('is-below');
    }
  }

  function onZapperPointerMove(e) {
    if (!zapperActive) return;
    lastPointer.x = e.clientX;
    lastPointer.y = e.clientY;
    if (hoverRafId) return;
    hoverRafId = requestAnimationFrame(() => {
      hoverRafId = 0;
      if (!zapperActive) return;
      const el = document.elementFromPoint(lastPointer.x, lastPointer.y);
      if (!isZappableTarget(el)) {
        hoveredEl = null;
        if (zapperBox) zapperBox.classList.remove('is-visible');
        return;
      }
      hoveredEl = el;
      updateZapperHighlight(el);
    });
  }

  function onZapperScrollOrResize() {
    if (!zapperActive || !hoveredEl) return;
    if (hoverRafId) return;
    hoverRafId = requestAnimationFrame(() => {
      hoverRafId = 0;
      if (zapperActive && hoveredEl && hoveredEl.isConnected) {
        updateZapperHighlight(hoveredEl);
      }
    });
  }

  function onZapperPointerDown(e) {
    if (!zapperActive) return;
    if (e.button !== 0) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (isOwnElement(target)) return; // Allow interacting with Home Desk Boosts panel
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
  }

  function onZapperClick(e) {
    if (!zapperActive) return;
    if (e.button !== 0) return;
    const pointEl = document.elementFromPoint(e.clientX, e.clientY);
    if (isOwnElement(pointEl)) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const target = isZappableTarget(hoveredEl) ? hoveredEl : pointEl;
    if (!isZappableTarget(target)) return;

    const selector = buildStableSelector(target);
    if (!selector) return;

    const entry = {
      selector,
      label: buildReadableLabel(target, selector),
      addedAt: Date.now(),
    };

    const exists = currentRule.zapped.some((item) => item.selector === selector);
    if (!exists) {
      const nextZapped = [...currentRule.zapped, entry];
      undoStack.push(entry);
      saveDomainRule({ ...currentRule, enabled: true, zapped: nextZapped });
      renderState();
      showToast(`Скрыт блок: ${entry.label}`);
    }

    hoveredEl = null;
    if (zapperBox) zapperBox.classList.remove('is-visible');
  }

  function setZapperActive(active) {
    const next = Boolean(active);
    if (zapperActive === next) return;
    zapperActive = next;

    if (zapperActive) {
      ensureZapperLayer();
      document.documentElement.style.cursor = 'crosshair';
      window.addEventListener('pointermove', onZapperPointerMove, { capture: true, passive: true });
      window.addEventListener('pointerdown', onZapperPointerDown, { capture: true });
      window.addEventListener('click', onZapperClick, { capture: true });
      window.addEventListener('scroll', onZapperScrollOrResize, { capture: true, passive: true });
      window.addEventListener('resize', onZapperScrollOrResize, { passive: true });
    } else {
      document.documentElement.style.cursor = '';
      window.removeEventListener('pointermove', onZapperPointerMove, { capture: true });
      window.removeEventListener('pointerdown', onZapperPointerDown, { capture: true });
      window.removeEventListener('click', onZapperClick, { capture: true });
      window.removeEventListener('scroll', onZapperScrollOrResize, { capture: true });
      window.removeEventListener('resize', onZapperScrollOrResize);
      if (hoverRafId) {
        cancelAnimationFrame(hoverRafId);
        hoverRafId = 0;
      }
      hoveredEl = null;
      if (zapperBox) zapperBox.classList.remove('is-visible');
    }

    renderState();
  }

  function undoLastZap() {
    if (undoStack.length === 0) return false;
    const last = undoStack.pop();
    const nextZapped = currentRule.zapped.filter((item) => item.selector !== last.selector);
    saveDomainRule({ ...currentRule, zapped: nextZapped });
    renderState();
    showToast(`Возвращён: ${last.label}`);
    return true;
  }

  function removeZappedRule(selector) {
    const idx = undoStack.findIndex((item) => item.selector === selector);
    if (idx !== -1) undoStack.splice(idx, 1);
    const nextZapped = currentRule.zapped.filter((item) => item.selector !== selector);
    saveDomainRule({ ...currentRule, zapped: nextZapped });
    renderState();
  }

  function clearAllZapped() {
    if (currentRule.zapped.length === 0) return;
    undoStack.length = 0;
    saveDomainRule({ ...currentRule, zapped: [] });
    renderState();
    showToast('Все скрытые элементы возвращены');
  }

  function resetAllBoosts() {
    undoStack.length = 0;
    setZapperActive(false);
    saveDomainRule(DEFAULT_RULE());
    renderState();
    showToast(`Настройки для ${HOSTNAME} сброшены`);
  }

  // ==========================================================================
  // Shadow DOM UI Styles (OKLCH Surface Ladder + Anti-Slop + Emil Motion)
  // ==========================================================================
  const PANEL_CSS = `
    :host {
      all: initial;
      /* Perceptual OKLCH fallback ladder (90% neutral / 8% semantic / 2% accent) */
      --desk: oklch(0.145 0.008 260);
      --board: oklch(0.175 0.009 260);
      --surface: oklch(0.205 0.010 260);
      --surface-elev: oklch(0.245 0.011 260);
      --well: oklch(0.155 0.008 260);
      --ink: oklch(0.955 0.005 260);
      --ink-secondary: oklch(0.76 0.009 260);
      --ink-muted: oklch(0.62 0.010 260);
      --border: oklch(0.95 0.005 260 / 0.11);
      --border-strong: oklch(0.95 0.005 260 / 0.22);
      --accent: oklch(0.67 0.16 268);
      --accent-soft: oklch(0.67 0.16 268 / 0.18);
      --accent-ink: oklch(0.98 0.004 260);
      --danger: oklch(0.65 0.19 25);
      --danger-soft: oklch(0.65 0.19 25 / 0.15);
      --ok: oklch(0.74 0.14 155);

      --font: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, sans-serif;
      --mono: "JetBrains Mono", "SF Mono", "Cascadia Code", Consolas, ui-monospace, monospace;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .hd-theme-root {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 2147483647;
      font-family: var(--hd-font-sans, var(--font));
      color: var(--hd-panel-ink, var(--ink));
      --accent: var(--hd-accent);
      --accent-soft: var(--hd-accent-soft);
      --accent-ink: var(--hd-accent-ink);
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
      pointer-events: none;
    }

    .hd-boost-panel {
      width: 336px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 32px);
      display: flex;
      flex-direction: column;
      background: var(--hd-panel-bg, var(--surface));
      backdrop-filter: blur(var(--hd-panel-blur, 24px)) saturate(var(--hd-panel-sat, 1.35));
      -webkit-backdrop-filter: blur(var(--hd-panel-blur, 24px)) saturate(var(--hd-panel-sat, 1.35));
      border: 1px solid var(--hd-panel-border-strong, var(--hd-panel-border, var(--border)));
      border-radius: var(--hd-radius-outer, var(--hd-panel-radius, 18px));
      box-shadow: var(--hd-panel-shadow, 0 24px 60px oklch(0 0 0 / 0.42), 0 6px 18px oklch(0 0 0 / 0.24));
      overflow: hidden;
      pointer-events: auto;
      transform-origin: top right;
      will-change: transform, opacity;
      opacity: 1;
    }

    /* Animated entry only when opened via click/Side Panel (never on Alt+B hotkey) */
    .hd-boost-panel.is-anim-enter {
      transition: transform 160ms var(--ease-out), opacity 140ms var(--ease-out);
    }
    .hd-boost-panel.is-hidden {
      display: none;
    }
    .hd-boost-panel.is-entering {
      opacity: 0;
      transform: scale(0.96) translateY(-4px);
    }

    /* Header — inline flex row, zero floating absolute buttons */
    .hd-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 12px 10px 14px;
      border-bottom: 1px solid var(--hd-panel-border, var(--border));
      cursor: grab;
      user-select: none;
      touch-action: none;
    }
    .hd-header:active {
      cursor: grabbing;
    }
    .hd-brand {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex: 1;
    }
    .hd-grip {
      width: 14px;
      height: 14px;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .hd-brand-meta {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }
    .hd-title {
      font-size: 13px;
      font-weight: 600;
      line-height: 1.2;
      color: var(--hd-panel-ink, var(--ink));
      letter-spacing: -0.01em;
    }
    .hd-host {
      font-family: var(--mono);
      font-size: 11px;
      line-height: 1.25;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hd-header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .hd-icon-btn {
      width: 28px;
      height: 28px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      color: var(--hd-panel-ink-2, var(--ink-secondary));
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: transform 140ms var(--ease-out), background-color 140ms ease, color 140ms ease, border-color 140ms ease;
    }
    .hd-icon-btn svg {
      width: 15px;
      height: 15px;
    }
    .hd-icon-btn:active {
      transform: scale(0.95);
    }
    .hd-icon-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }

    /* Scrollable body */
    .hd-body {
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      overflow-y: auto;
      overscroll-behavior: contain;
    }

    /* Section */
    .hd-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .hd-section + .hd-section {
      padding-top: 12px;
      border-top: 1px solid var(--hd-panel-border, var(--border));
    }
    .hd-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .hd-row-label {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .hd-row-icon {
      width: 16px;
      height: 16px;
      color: var(--hd-panel-ink-2, var(--ink-secondary));
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .hd-row-icon svg {
      width: 15px;
      height: 15px;
    }
    .hd-label-text {
      font-size: 13px;
      font-weight: 600;
      color: var(--hd-panel-ink, var(--ink));
      line-height: 1.2;
    }
    .hd-count-badge {
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      padding: 2px 6px;
      border-radius: 6px;
      background: var(--hd-panel-well, var(--well));
      color: var(--hd-panel-ink-2, var(--ink-secondary));
      border: 1px solid var(--hd-panel-border, var(--border));
    }

    /* Clean tactile toggle switch (transparent outer label, pill track + thumb) */
    .hd-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
      flex-shrink: 0;
    }
    .hd-switch input {
      position: absolute;
      opacity: 0;
      width: 1px;
      height: 1px;
      pointer-events: none;
    }
    .hd-switch-track {
      width: 36px;
      height: 20px;
      border-radius: 999px;
      background: var(--hd-panel-well, var(--well));
      border: 1px solid var(--hd-panel-border-strong, var(--border-strong));
      padding: 2px;
      display: flex;
      align-items: center;
      transition: background-color 160ms var(--ease-out), border-color 160ms var(--ease-out);
    }
    .hd-switch-thumb {
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: var(--hd-panel-ink-2, var(--ink-secondary));
      transform: translateX(0);
      transition: transform 160ms var(--ease-out), background-color 160ms var(--ease-out);
    }
    .hd-switch input:checked + .hd-switch-track {
      background: var(--accent);
      border-color: var(--accent);
    }
    .hd-switch input:checked + .hd-switch-track .hd-switch-thumb {
      transform: translateX(16px);
      background: var(--accent-ink, #ffffff);
    }
    .hd-switch input:focus-visible + .hd-switch-track {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Action buttons (concentric 10px radius inside 18px panel with 12px padding) */
    .hd-btn {
      height: 34px;
      padding: 0 12px;
      border-radius: 10px;
      border: 1px solid var(--hd-panel-border, var(--border));
      background: var(--hd-panel-elev, var(--surface-elev));
      color: var(--hd-panel-ink, var(--ink));
      font-family: var(--font);
      font-size: 12.5px;
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      cursor: pointer;
      transition: transform 150ms var(--ease-out), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .hd-btn svg {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
    }
    .hd-btn:active:not(:disabled) {
      transform: scale(0.97);
    }
    .hd-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .hd-btn:disabled {
      opacity: 0.42;
      cursor: not-allowed;
    }
    .hd-btn-primary {
      width: 100%;
    }
    .hd-btn-zapper-on {
      background: var(--danger-soft, oklch(0.65 0.19 25 / 0.16));
      border-color: var(--danger);
      color: var(--danger);
    }
    .hd-btn-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
    }
    .hd-btn-sm {
      height: 30px;
      padding: 0 9px;
      border-radius: 8px;
      font-size: 12px;
    }

    /* Zapped rules list */
    .hd-zap-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 132px;
      overflow-y: auto;
      padding: 4px;
      border-radius: 10px;
      background: var(--hd-panel-well, var(--well));
      border: 1px solid var(--hd-panel-border, var(--border));
    }
    .hd-zap-list:empty {
      display: none;
    }
    .hd-zap-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 6px 5px 8px;
      border-radius: 7px;
      background: var(--hd-panel-surface, var(--surface));
      border: 1px solid transparent;
    }
    .hd-zap-sel {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--hd-panel-ink-2, var(--ink-secondary));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
      flex: 1;
    }
    .hd-zap-del {
      width: 22px;
      height: 22px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: transform 140ms var(--ease-out), background-color 140ms ease, color 140ms ease;
    }
    .hd-zap-del svg {
      width: 12px;
      height: 12px;
    }
    .hd-zap-del:active {
      transform: scale(0.92);
    }
    .hd-zap-del:focus-visible {
      outline: 2px solid var(--accent);
    }
    .hd-empty-hint {
      font-size: 12px;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
      line-height: 1.4;
      margin: 0;
    }

    /* Sliders */
    .hd-sliders {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      background: var(--hd-panel-well, var(--well));
      border: 1px solid var(--hd-panel-border, var(--border));
    }
    .hd-sliders[hidden] {
      display: none;
    }
    .hd-slider-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .hd-slider-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: var(--hd-panel-ink-2, var(--ink-secondary));
    }
    .hd-slider-val {
      font-family: var(--mono);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
      color: var(--hd-panel-ink, var(--ink));
    }
    .hd-range {
      -webkit-appearance: none;
      appearance: none;
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: var(--hd-panel-border-strong, var(--border-strong));
      outline: none;
      cursor: pointer;
    }
    .hd-range::-webkit-slider-thumb {
      -webkit-appearance: none;
      appearance: none;
      width: 14px;
      height: 14px;
      border-radius: 999px;
      background: var(--accent);
      border: 2px solid var(--hd-panel-bg, var(--surface));
      box-shadow: 0 1px 4px oklch(0 0 0 / 0.35);
      cursor: pointer;
      transition: transform 140ms var(--ease-out);
    }
    .hd-range:active::-webkit-slider-thumb {
      transform: scale(1.12);
    }
    .hd-range:focus-visible::-webkit-slider-thumb {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    /* Font selector grid (2x2 clean segmented tiles) */
    .hd-font-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px;
    }
    .hd-font-btn {
      padding: 7px 9px;
      border-radius: 9px;
      border: 1px solid var(--hd-panel-border, var(--border));
      background: var(--hd-panel-well, var(--well));
      color: var(--hd-panel-ink-2, var(--ink-secondary));
      text-align: left;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      cursor: pointer;
      transition: transform 140ms var(--ease-out), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
    }
    .hd-font-btn:active {
      transform: scale(0.97);
    }
    .hd-font-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .hd-font-btn.is-active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--hd-panel-ink, var(--ink));
    }
    .hd-font-name {
      font-size: 12px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hd-font-sample {
      font-size: 12px;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
      flex-shrink: 0;
    }
    .hd-font-btn[data-font="inter"] .hd-font-sample { font-family: "Inter", sans-serif; }
    .hd-font-btn[data-font="jetbrains"] .hd-font-sample { font-family: "JetBrains Mono", monospace; font-size: 11px; }
    .hd-font-btn[data-font="georgia"] .hd-font-sample { font-family: Georgia, serif; }

    /* Footer hint & live toast */
    .hd-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border-top: 1px solid var(--hd-panel-border, var(--border));
      background: var(--hd-panel-well, var(--well));
      font-size: 11px;
      color: var(--hd-panel-ink-muted, var(--ink-muted));
    }
    .hd-kbd {
      font-family: var(--mono);
      font-size: 10.5px;
      padding: 1px 5px;
      border-radius: 5px;
      background: var(--hd-panel-elev, var(--surface-elev));
      border: 1px solid var(--hd-panel-border, var(--border));
      color: var(--hd-panel-ink-2, var(--ink-secondary));
    }
    .hd-toast {
      font-size: 11.5px;
      color: var(--hd-panel-ink, var(--ink));
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* Hover states gated behind fine pointer devices */
    @media (hover: hover) and (pointer: fine) {
      .hd-icon-btn:hover {
        background: var(--hd-panel-hover, oklch(0.95 0 0 / 0.08));
        color: var(--hd-panel-ink, var(--ink));
      }
      .hd-btn:hover:not(:disabled) {
        background: var(--hd-panel-hover, oklch(0.95 0 0 / 0.08));
        border-color: var(--hd-panel-border-strong, var(--border-strong));
      }
      .hd-btn-zapper-on:hover:not(:disabled) {
        background: oklch(0.65 0.19 25 / 0.22);
        border-color: var(--danger);
      }
      .hd-font-btn:hover:not(.is-active) {
        background: var(--hd-panel-elev, var(--surface-elev));
        border-color: var(--hd-panel-border-strong, var(--border-strong));
      }
      .hd-zap-del:hover {
        background: var(--danger-soft, oklch(0.65 0.19 25 / 0.16));
        color: var(--danger);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
      }
    }
  `;

  // ==========================================================================
  // Mount & Theme Sync (Lazy on first open via HDOverlayThemeKit)
  // ==========================================================================
  let unwatchBoostTheme = null;

  function syncHomeDeskTheme() {
    if (!themeRoot) return;
    const kit = window.HDOverlayThemeKit || null;
    if (kit) {
      kit.fetchThemeCtx().then((ctx) => {
        if (themeRoot && themeRoot.isConnected) kit.applyToRoot(themeRoot, ctx);
      });
      return;
    }
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    try {
      chrome.runtime.sendMessage({ type: 'HD_LAUNCHER_GET_THEME_CTX' }, (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (!res || !res.ok || !themeRoot) return;
        if (res.theme) themeRoot.setAttribute('data-theme', res.theme);
        if (res.palette) themeRoot.setAttribute('data-palette', res.palette);
        if (res.accent && /^#[0-9a-f]{6}$/i.test(res.accent)) {
          themeRoot.style.setProperty('--accent', res.accent);
        } else {
          themeRoot.style.removeProperty('--accent');
        }
      });
    } catch (_) {}
  }

  function mountPanel() {
    if (isMounted && hostEl && hostEl.isConnected) return;

    const kit = window.HDOverlayThemeKit || null;
    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = (kit ? kit.getBaseCss() : '') + PANEL_CSS;
    shadowRoot.appendChild(style);

    themeRoot = document.createElement('div');
    themeRoot.className = 'hd-ov-root hd-theme-root';
    if (kit) {
      kit.applyToRoot(themeRoot, kit.resolveFallbackTheme());
      if (typeof unwatchBoostTheme === 'function') {
        try { unwatchBoostTheme(); } catch (_) {}
      }
      unwatchBoostTheme = kit.watchTheme(themeRoot);
    } else {
      themeRoot.setAttribute('data-theme', 'nothing');
      themeRoot.setAttribute('data-palette', 'nothing-obsidian');
    }

    panelEl = document.createElement('section');
    panelEl.className = 'hd-boost-panel hd-ov-panel is-hidden';
    panelEl.setAttribute('role', 'dialog');
    panelEl.setAttribute('aria-label', 'Home Desk Boost');

    panelEl.innerHTML = `
      <header class="hd-header hd-ov-head" data-drag-handle="1">
        <div class="hd-brand">
          <span class="hd-grip" aria-hidden="true">${ICONS.grip}</span>
          <div class="hd-brand-meta">
            <span class="hd-title">Home Desk · Boost</span>
            <span class="hd-host" id="hdHostLabel"></span>
          </div>
        </div>
        <div class="hd-header-actions">
          <button type="button" class="hd-icon-btn" id="hdResetAllBtn" title="Сбросить все настройки для сайта" aria-label="Сбросить все настройки для сайта">${ICONS.reset}</button>
          <button type="button" class="hd-icon-btn" id="hdCloseBtn" title="Закрыть (Esc)" aria-label="Закрыть">${ICONS.close}</button>
        </div>
      </header>

      <div class="hd-body">
        <!-- 1. Element Zapper -->
        <div class="hd-section">
          <div class="hd-row">
            <div class="hd-row-label">
              <span class="hd-row-icon" aria-hidden="true">${ICONS.zapper}</span>
              <span class="hd-label-text">Element Zapper</span>
            </div>
            <span class="hd-count-badge" id="hdZapCount">0</span>
          </div>

          <button type="button" class="hd-btn hd-btn-primary" id="hdZapperToggleBtn" aria-pressed="false">
            ${ICONS.zapper}
            <span id="hdZapperToggleLabel">Скрыть элемент на странице</span>
          </button>

          <div class="hd-btn-row">
            <button type="button" class="hd-btn hd-btn-sm" id="hdUndoBtn" disabled title="Отменить последнее скрытие (Ctrl+Z)">
              ${ICONS.undo}
              <span>Отменить</span>
            </button>
            <button type="button" class="hd-btn hd-btn-sm" id="hdRestoreAllBtn" disabled>
              ${ICONS.eye}
              <span>Показать все</span>
            </button>
          </div>

          <div class="hd-zap-list" id="hdZapList" role="list" aria-label="Скрытые элементы"></div>
          <p class="hd-empty-hint" id="hdZapEmptyHint">Наведите на блок и кликните, чтобы скрыть его навсегда на этом домене.</p>
        </div>

        <!-- 2. Force Dark -->
        <div class="hd-section">
          <div class="hd-row">
            <div class="hd-row-label">
              <span class="hd-row-icon" aria-hidden="true">${ICONS.moon}</span>
              <span class="hd-label-text">Force Dark</span>
            </div>
            <label class="hd-switch" aria-label="Включить тёмную тему на сайте">
              <input type="checkbox" id="hdDarkToggle">
              <span class="hd-switch-track"><span class="hd-switch-thumb"></span></span>
            </label>
          </div>
          <p class="hd-empty-hint" id="hdDarkSkippedHint" hidden>Сайт уже в тёмной теме — затемнение пропущено.</p>

          <div class="hd-sliders" id="hdDarkControls" hidden>
            <div class="hd-slider-row">
              <div class="hd-slider-head">
                <span>Контраст</span>
                <span class="hd-slider-val" id="hdContrastVal">100%</span>
              </div>
              <input type="range" class="hd-range" id="hdContrastRange" min="80" max="130" step="5" value="100">
            </div>
            <div class="hd-slider-row">
              <div class="hd-slider-head">
                <span>Яркость</span>
                <span class="hd-slider-val" id="hdBrightnessVal">95%</span>
              </div>
              <input type="range" class="hd-range" id="hdBrightnessRange" min="70" max="120" step="5" value="95">
            </div>
          </div>
        </div>

        <!-- 3. Custom Font & Text Scale -->
        <div class="hd-section">
          <div class="hd-row">
            <div class="hd-row-label">
              <span class="hd-row-icon" aria-hidden="true">${ICONS.type}</span>
              <span class="hd-label-text">Шрифт и масштаб</span>
            </div>
            <span class="hd-count-badge" id="hdScaleBadge">100%</span>
          </div>

          <div class="hd-font-grid" id="hdFontGrid" role="radiogroup" aria-label="Шрифт сайта">
            ${FONT_OPTIONS.map((f) => `
              <button type="button" class="hd-font-btn" data-font="${f.id}" role="radio" aria-checked="false">
                <span class="hd-font-name">${f.label}</span>
                <span class="hd-font-sample" aria-hidden="true">${f.sample}</span>
              </button>
            `).join('')}
          </div>

          <div class="hd-sliders">
            <div class="hd-slider-row">
              <div class="hd-slider-head">
                <span>Масштаб текста</span>
                <span class="hd-slider-val" id="hdScaleVal">100%</span>
              </div>
              <input type="range" class="hd-range" id="hdScaleRange" min="90" max="130" step="5" value="100">
            </div>
          </div>
        </div>

        <!-- 4. Reader Mode & Color Eyedropper -->
        <div class="hd-section">
          <div class="hd-btn-row">
            <button type="button" class="hd-btn hd-btn-sm" id="hdReaderModeBtn" title="Очистить страницу для комфортного чтения">Режим чтения</button>
            <button type="button" class="hd-btn hd-btn-sm" id="hdEyeDropperBtn" title="Взять цвет с экрана (HEX, RGB, OKLCH)">Пипетка</button>
          </div>
          <div id="hdPickedColorBox" hidden style="flex-wrap:wrap;gap:4px;align-items:center;margin-top:6px;"></div>
        </div>
      </div>

      <footer class="hd-footer">
        <span class="hd-toast" id="hdFooterStatus">Хоткей <span class="hd-kbd">Alt+B</span> · Отмена <span class="hd-kbd">Ctrl+Z</span></span>
      </footer>
    `;

    themeRoot.appendChild(panelEl);
    shadowRoot.appendChild(themeRoot);
    (document.documentElement || document.body).appendChild(hostEl);

    bindPanelEvents();
    syncHomeDeskTheme();
    isMounted = true;
  }

  function showToast(message) {
    if (!shadowRoot) return;
    const el = shadowRoot.getElementById('hdFooterStatus');
    if (!el) return;
    el.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (el) {
        el.innerHTML = 'Хоткей <span class="hd-kbd">Alt+B</span> · Отмена <span class="hd-kbd">Ctrl+Z</span>';
      }
    }, 2400);
  }

  function renderState() {
    if (!isMounted || !shadowRoot) return;

    const hostLabel = shadowRoot.getElementById('hdHostLabel');
    if (hostLabel) hostLabel.textContent = HOSTNAME;

    // Zapper section
    const zapCount = shadowRoot.getElementById('hdZapCount');
    if (zapCount) zapCount.textContent = String(currentRule.zapped.length);

    const zapBtn = shadowRoot.getElementById('hdZapperToggleBtn');
    const zapBtnLabel = shadowRoot.getElementById('hdZapperToggleLabel');
    if (zapBtn && zapBtnLabel) {
      zapBtn.setAttribute('aria-pressed', zapperActive ? 'true' : 'false');
      zapBtn.classList.toggle('hd-btn-zapper-on', zapperActive);
      zapBtnLabel.textContent = zapperActive ? 'Режим выбора активен (Esc — выход)' : 'Скрыть элемент на странице';
    }

    const undoBtn = shadowRoot.getElementById('hdUndoBtn');
    if (undoBtn) undoBtn.disabled = undoStack.length === 0;

    const restoreBtn = shadowRoot.getElementById('hdRestoreAllBtn');
    if (restoreBtn) restoreBtn.disabled = currentRule.zapped.length === 0;

    const zapList = shadowRoot.getElementById('hdZapList');
    const zapEmpty = shadowRoot.getElementById('hdZapEmptyHint');
    if (zapList && zapEmpty) {
      zapList.textContent = '';
      zapEmpty.hidden = currentRule.zapped.length > 0;
      for (const item of currentRule.zapped) {
        const row = document.createElement('div');
        row.className = 'hd-zap-item';
        row.setAttribute('role', 'listitem');

        const selSpan = document.createElement('span');
        selSpan.className = 'hd-zap-sel';
        selSpan.textContent = item.label || item.selector;
        selSpan.title = item.selector;

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hd-zap-del';
        delBtn.title = 'Вернуть элемент';
        delBtn.setAttribute('aria-label', `Вернуть ${item.label || item.selector}`);
        delBtn.innerHTML = ICONS.trash;
        delBtn.addEventListener('click', () => removeZappedRule(item.selector));

        row.append(selSpan, delBtn);
        zapList.appendChild(row);
      }
    }

    // Force Dark section
    const darkToggle = shadowRoot.getElementById('hdDarkToggle');
    const darkControls = shadowRoot.getElementById('hdDarkControls');
    const contrastRange = shadowRoot.getElementById('hdContrastRange');
    const contrastVal = shadowRoot.getElementById('hdContrastVal');
    const brightnessRange = shadowRoot.getElementById('hdBrightnessRange');
    const brightnessVal = shadowRoot.getElementById('hdBrightnessVal');

    if (darkToggle) darkToggle.checked = Boolean(currentRule.dark.enabled);
    if (darkControls) darkControls.hidden = !currentRule.dark.enabled;
    const darkSkippedHint = shadowRoot.getElementById('hdDarkSkippedHint');
    if (darkSkippedHint) {
      const skipped = document.documentElement?.getAttribute('data-hd-dark-skipped') === 'already-dark';
      darkSkippedHint.hidden = !(currentRule.dark.enabled && skipped);
    }
    if (contrastRange) contrastRange.value = String(currentRule.dark.contrast);
    if (contrastVal) contrastVal.textContent = `${currentRule.dark.contrast}%`;
    if (brightnessRange) brightnessRange.value = String(currentRule.dark.brightness);
    if (brightnessVal) brightnessVal.textContent = `${currentRule.dark.brightness}%`;

    // Typography section
    const fontBtns = shadowRoot.querySelectorAll('.hd-font-btn');
    fontBtns.forEach((btn) => {
      const active = btn.getAttribute('data-font') === currentRule.typography.font;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
    });

    const scaleRange = shadowRoot.getElementById('hdScaleRange');
    const scaleVal = shadowRoot.getElementById('hdScaleVal');
    const scaleBadge = shadowRoot.getElementById('hdScaleBadge');
    if (scaleRange) scaleRange.value = String(currentRule.typography.scale);
    if (scaleVal) scaleVal.textContent = `${currentRule.typography.scale}%`;
    if (scaleBadge) scaleBadge.textContent = `${currentRule.typography.scale}%`;
  }

  function applyPanelTransform() {
    if (!panelEl) return;
    const minX = -(window.innerWidth - 344);
    const maxX = 8;
    const minY = -8;
    const maxY = Math.max(0, window.innerHeight - 120);
    dragOffset.x = Math.min(maxX, Math.max(minX, dragOffset.x));
    dragOffset.y = Math.min(maxY, Math.max(minY, dragOffset.y));
    panelEl.style.transform = `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`;
  }

  function bindPanelEvents() {
    const closeBtn = shadowRoot.getElementById('hdCloseBtn');
    const resetBtn = shadowRoot.getElementById('hdResetAllBtn');
    const zapToggleBtn = shadowRoot.getElementById('hdZapperToggleBtn');
    const undoBtn = shadowRoot.getElementById('hdUndoBtn');
    const restoreBtn = shadowRoot.getElementById('hdRestoreAllBtn');
    const darkToggle = shadowRoot.getElementById('hdDarkToggle');
    const contrastRange = shadowRoot.getElementById('hdContrastRange');
    const brightnessRange = shadowRoot.getElementById('hdBrightnessRange');
    const fontGrid = shadowRoot.getElementById('hdFontGrid');
    const scaleRange = shadowRoot.getElementById('hdScaleRange');
    const header = shadowRoot.querySelector('[data-drag-handle="1"]');

    closeBtn.addEventListener('click', () => closePanel());
    resetBtn.addEventListener('click', () => resetAllBoosts());

    const readerBtn = shadowRoot.getElementById('hdReaderModeBtn');
    const pickerBtn = shadowRoot.getElementById('hdEyeDropperBtn');
    const pickedBox = shadowRoot.getElementById('hdPickedColorBox');

    readerBtn?.addEventListener('click', () => {
      closePanel();
      try { chrome.runtime?.sendMessage({ type: 'HD_ROUTE_ACTION', action: 'reader' }); } catch (_) {}
    });

    pickerBtn?.addEventListener('click', () => {
      if (typeof window.EyeDropper !== 'function') {
        showToast('Пипетка доступна в Chrome/Edge');
        return;
      }
      new window.EyeDropper().open().then((res) => {
        if (!res?.sRGBHex || !pickedBox) return;
        const hex = res.sRGBHex.toUpperCase();
        const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
        const rgb = `rgb(${r}, ${g}, ${b})`;
        const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const rl = lin(r), gl = lin(g), bl = lin(b);
        const l = Math.cbrt(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl);
        const m = Math.cbrt(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl);
        const s = Math.cbrt(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl);
        const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
        const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
        const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
        const C = Math.hypot(A, B);
        let H = (Math.atan2(B, A) * 180) / Math.PI;
        if (H < 0) H += 360;
        const oklch = `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(3)} ${Math.round(H)})`;
        navigator.clipboard?.writeText(hex).catch(() => {});
        showToast(`Скопирован ${hex}`);
        pickedBox.hidden = false;
        pickedBox.style.display = 'flex';
        pickedBox.innerHTML = `<span style="width:16px;height:16px;border-radius:4px;background:${hex};border:1px solid rgba(255,255,255,0.2)"></span>`
          + [hex, rgb, oklch].map((val) => `<button type="button" class="hd-btn hd-btn-sm" data-copy-col="${val}" style="height:22px;padding:0 6px;font-size:10.5px;font-family:var(--mono)">${val}</button>`).join('');
        pickedBox.querySelectorAll('[data-copy-col]').forEach((b) => {
          b.addEventListener('click', () => {
            navigator.clipboard?.writeText(b.dataset.copyCol).catch(() => {});
            showToast(`Скопировано: ${b.dataset.copyCol}`);
          });
        });
      }).catch(() => {});
    });

    zapToggleBtn.addEventListener('click', () => setZapperActive(!zapperActive));
    undoBtn.addEventListener('click', () => undoLastZap());
    restoreBtn.addEventListener('click', () => clearAllZapped());

    darkToggle.addEventListener('change', () => {
      saveDomainRule({
        ...currentRule,
        enabled: true,
        dark: { ...currentRule.dark, enabled: darkToggle.checked },
      });
      renderState();
    });

    contrastRange.addEventListener('input', () => {
      const val = clamp(contrastRange.value, 80, 130, 100);
      saveDomainRule({
        ...currentRule,
        enabled: true,
        dark: { ...currentRule.dark, enabled: true, contrast: val },
      });
      renderState();
    });

    brightnessRange.addEventListener('input', () => {
      const val = clamp(brightnessRange.value, 70, 120, 95);
      saveDomainRule({
        ...currentRule,
        enabled: true,
        dark: { ...currentRule.dark, enabled: true, brightness: val },
      });
      renderState();
    });

    fontGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.hd-font-btn');
      if (!btn) return;
      const font = btn.getAttribute('data-font') || 'system';
      saveDomainRule({
        ...currentRule,
        enabled: true,
        typography: { ...currentRule.typography, font },
      });
      renderState();
    });

    scaleRange.addEventListener('input', () => {
      const val = clamp(scaleRange.value, 90, 130, 100);
      saveDomainRule({
        ...currentRule,
        enabled: true,
        typography: { ...currentRule.typography, scale: val },
      });
      renderState();
    });

    // Smooth GPU-composited header drag with pointer capture & multi-touch guard
    header.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('button')) return;
      if (isDragging) return;
      isDragging = true;
      dragStart = {
        pointerX: e.clientX,
        pointerY: e.clientY,
        baseX: dragOffset.x,
        baseY: dragOffset.y,
        pointerId: e.pointerId,
      };
      header.setPointerCapture(e.pointerId);
    });

    header.addEventListener('pointermove', (e) => {
      if (!isDragging || e.pointerId !== dragStart.pointerId) return;
      const dx = e.clientX - dragStart.pointerX;
      const dy = e.clientY - dragStart.pointerY;
      const rect = panelEl.getBoundingClientRect();
      const minX = -(window.innerWidth - rect.width - 24);
      const maxX = 8;
      const minY = -8;
      const maxY = Math.max(0, window.innerHeight - rect.height - 24);
      dragOffset.x = Math.min(maxX, Math.max(minX, dragStart.baseX + dx));
      dragOffset.y = Math.min(maxY, Math.max(minY, dragStart.baseY + dy));
      applyPanelTransform();
    });

    const endDrag = (e) => {
      if (!isDragging || e.pointerId !== dragStart.pointerId) return;
      isDragging = false;
      try { header.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    header.addEventListener('pointerup', endDrag);
    header.addEventListener('pointercancel', endDrag);
  }

  // ==========================================================================
  // Open / Close / Toggle
  // ==========================================================================
  async function openPanel({ viaKeyboard = false } = {}) {
    const seq = ++openSeq;
    mountPanel();
    isOpen = true;
    panelEl.classList.remove('is-hidden');

    if (viaKeyboard) {
      // Emil Design Eng: never animate keyboard-initiated toggles
      panelEl.classList.remove('is-anim-enter', 'is-entering');
      applyPanelTransform();
    } else {
      panelEl.classList.add('is-anim-enter', 'is-entering');
      requestAnimationFrame(() => {
        if (!panelEl || !isOpen) return;
        panelEl.classList.remove('is-entering');
        applyPanelTransform();
      });
    }

    currentRule = await loadDomainRule();
    if (seq !== openSeq || !isOpen) return;
    syncHomeDeskTheme();
    renderState();
  }

  function closePanel() {
    openSeq += 1;
    if (!isOpen) return;
    setZapperActive(false);
    isOpen = false;
    if (panelEl) {
      panelEl.classList.remove('is-anim-enter', 'is-entering');
      panelEl.classList.add('is-hidden');
    }
  }

  function togglePanel(opts = {}) {
    const now = Date.now();
    if (now - lastToggleAt < 150) return;
    lastToggleAt = now;
    if (isOpen) closePanel();
    else openPanel(opts);
  }

  // ==========================================================================
  // Global Keyboard Shortcuts & Message Bus
  // ==========================================================================
  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return Boolean(el.isContentEditable);
  }

  const onBoostsKeydown = (e) => {
    if (!hasValidExtensionContext()) {
      window.removeEventListener('keydown', onBoostsKeydown, { capture: true });
      return;
    }

    if (!isOpen && !zapperActive) return;

    // Escape: exit Zapper first, then close panel
    if (e.key === 'Escape') {
      if (zapperActive) {
        e.preventDefault();
        e.stopPropagation();
        setZapperActive(false);
        return;
      }
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        closePanel();
        return;
      }
    }

    // ArrowUp / ArrowDown in Zapper mode: step selection up to parent element
    if (zapperActive && hoveredEl && e.key === 'ArrowUp') {
      const parent = hoveredEl.parentElement;
      if (isZappableTarget(parent)) {
        e.preventDefault();
        hoveredEl = parent;
        updateZapperHighlight(hoveredEl);
      }
      return;
    }

    // Ctrl+Z / Cmd+Z: Undo last zapped element
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.code === 'KeyZ') {
      if (isEditableTarget(e.target)) return;
      if (undoStack.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        undoLastZap();
      }
    }
  };
  window.addEventListener('keydown', onBoostsKeydown, { capture: true });

  const onOutsidePointerDown = (e) => {
    if (!hasValidExtensionContext()) {
      document.removeEventListener('pointerdown', onOutsidePointerDown, true);
      return;
    }
    if (!isOpen || zapperActive) return;
    const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
    if (hostEl && (path.includes(hostEl) || hostEl.contains(e.target))) return;
    closePanel();
  };
  document.addEventListener('pointerdown', onOutsidePointerDown, true);

  window.__hdV7Boosts = { togglePanel, openPanel, closePanel };

  // Listen for runtime messages from background.js / Side Panel / Alt+T launcher
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'HD_TOGGLE_BOOSTS') {
        togglePanel({ viaKeyboard: Boolean(msg.viaKeyboard) });
        sendResponse({ ok: true, handled: true, open: isOpen, host: HOSTNAME });
        return false;
      }

      if (msg.type === 'HD_OPEN_BOOSTS') {
        openPanel({ viaKeyboard: Boolean(msg.viaKeyboard) }).then(() => {
          if (msg.startZapper && isOpen) setZapperActive(true);
          sendResponse({ ok: true, handled: true, open: isOpen, host: HOSTNAME });
        });
        return true;
      }

      if (msg.type === 'HD_CLOSE_BOOSTS') {
        closePanel();
        sendResponse({ ok: true, handled: true, open: false });
        return false;
      }

      return false;
    });
  }

  // Sync panel state if another tab on the same domain modifies hd:v7:boosts
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes[STORAGE_KEY]) return;
      if (!isOpen) return;
      const nextAll = changes[STORAGE_KEY].newValue;
      currentRule = normalizeRule(nextAll && nextAll[HOSTNAME]);
      renderState();
    });
  }
})();
