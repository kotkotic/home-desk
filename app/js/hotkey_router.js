// =========================================================================
// Home Desk v7.2 — Lightweight Hotkey Router & Lazy-Injection Trigger
// Runs at document_start in all frames (<all_urls>). ~3 KB, zero UI overhead.
// =========================================================================
(() => {
  'use strict';
  if (window.__HD_HOTKEY_ROUTER_INSTALLED) return;

  const isTop = window === window.top;
  if (!isTop) {
    const href = String(location.href || '');
    if (
      href === 'about:blank'
      || href === 'about:srcdoc'
      || href.startsWith('javascript:')
      || href.startsWith('data:')
      || window.innerWidth < 120
      || window.innerHeight < 80
    ) {
      return;
    }
  }

  window.__HD_HOTKEY_ROUTER_INSTALLED = true;
  window.__HD_HOTKEY_ROUTER_CAPTURES_COPY = true;

  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  const GLOBAL_ACTION_TO_MOD = {
    launcher: 'launcher',
    clipboard: 'clipboard',
    note: 'note',
    boosts: 'boosts',
    reader: 'reader',
    screenshot: 'screenshot',
    pip: 'peek',
    vinyl: 'vinyl',
  };
  const DEFAULT_GLOBAL_HOTKEYS = {
    launcher: 'Alt+KeyT',
    clipboard: 'Alt+KeyV',
    note: 'Alt+KeyN',
    boosts: 'Alt+KeyB',
    reader: 'Alt+KeyR',
    screenshot: 'Alt+KeyS',
    pip: 'Alt+KeyP',
    vinyl: 'Alt+KeyM',
  };

  let cfg = {
    hotkeysEnabled: true,
    modules: {
      launcher: true,
      clipboard: true,
      note: true,
      forceDark: true,
      boosts: true,
      reader: true,
      screenshot: true,
      peek: true,
      hoverZoom: true,
      vinyl: true,
      selectionSquare: true,
      liveSidebar: true,
    },
    globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS },
    excludedDomains: [],
  };

  const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
  const host = (location.hostname || '').toLowerCase().replace(/^www\./, '');

  function hasValidContext() {
    try {
      return typeof chrome !== 'undefined' && Boolean(chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  function isHostExcluded(hostname, list) {
    if (!isHttp || !hostname || !Array.isArray(list) || !list.length) return false;
    const h = hostname.toLowerCase().replace(/^www\./, '');
    for (let i = 0; i < list.length; i++) {
      let rule = String(list[i] || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      if (!rule) continue;
      if (h === rule || h.endsWith('.' + rule)) return true;
    }
    return false;
  }

  function mergeGlobalHotkeys(raw) {
    const out = { ...DEFAULT_GLOBAL_HOTKEYS };
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(DEFAULT_GLOBAL_HOTKEYS)) {
        if (typeof raw[k] === 'string') out[k] = raw[k];
      }
    }
    return out;
  }

  function syncCfg() {
    if (!hasValidContext() || !chrome.storage?.local) return;
    try {
      chrome.storage.local.get(MODULES_CFG_KEY, (res) => {
        if (chrome.runtime?.lastError) return;
        const val = res?.[MODULES_CFG_KEY];
        if (val && typeof val === 'object') {
          cfg = {
            hotkeysEnabled: val.hotkeysEnabled !== false,
            modules: { ...cfg.modules, ...(val.modules || {}) },
            globalHotkeys: mergeGlobalHotkeys(val.globalHotkeys),
            excludedDomains: Array.isArray(val.excludedDomains) ? val.excludedDomains : [],
          };
        }
      });
    } catch (_) {}
  }

  function send(payload) {
    if (!hasValidContext()) return;
    try {
      chrome.runtime.sendMessage(payload, () => {
        void chrome.runtime?.lastError;
      });
    } catch (_) {}
  }

  function modOn(mod) {
    return cfg.modules?.[mod] !== false;
  }

  function isBlockedSite() {
    return isHostExcluded(host, cfg.excludedDomains);
  }

  function isEditableTarget(e) {
    try {
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
      for (let i = 0; i < path.length; i++) {
        const el = path[i];
        if (!el || el.nodeType !== 1) continue;
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
        if (el.isContentEditable) return true;
      }
    } catch (_) {}
    return false;
  }

  function matchesGlobalCombo(e, combo) {
    if (!combo || typeof combo !== 'string') return false;
    const parts = combo.split('+');
    const main = parts[parts.length - 1];
    if (!main || e.code !== main) return false;
    const wantMod = parts.includes('Mod');
    const wantAlt = parts.includes('Alt');
    const wantShift = parts.includes('Shift');
    if (Boolean(e.ctrlKey || e.metaKey) !== wantMod) return false;
    if (Boolean(e.altKey) !== wantAlt) return false;
    if (Boolean(e.shiftKey) !== wantShift) return false;
    if (!wantMod && !wantAlt && !/^F([1-9]|1[0-2])$/.test(main) && isEditableTarget(e)) return false;
    return true;
  }

  // 1. Capture-phase Hotkeys (RU & EN layout-independent via e.code)
  function onKeyDown(e) {
    if (!hasValidContext()) { teardown(); return; }
    if (e.repeat || e.isComposing || window.__HD_IS_RECORDING_HOTKEY) return;
    if (cfg.hotkeysEnabled === false || isBlockedSite()) return;
    const gMap = cfg.globalHotkeys || DEFAULT_GLOBAL_HOTKEYS;
    for (const action of Object.keys(GLOBAL_ACTION_TO_MOD)) {
      const combo = gMap[action] || '';
      if (!combo || !matchesGlobalCombo(e, combo)) continue;
      const modKey = GLOBAL_ACTION_TO_MOD[action];
      if (modKey && !modOn(modKey)) continue;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      send({ type: 'HD_ROUTE_ACTION', action, source: 'hotkey' });
      return;
    }
  }

  // 2. Lightweight Copy/Cut Capture for Clipboard History (Alt+V)
  function onCopyOrCut(e) {
    if (!hasValidContext() || isBlockedSite() || !modOn('clipboard')) return;
    const path = e.composedPath?.() || [];
    if (path.some((n) => n?.id && String(n.id).startsWith('hd-'))) return;
    let text = '';
    try { text = window.getSelection()?.toString() || ''; } catch (_) {}
    if (!text) {
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'password') {
        const s = a.selectionStart, end = a.selectionEnd;
        if (typeof s === 'number' && typeof end === 'number' && end > s) text = a.value.slice(s, end);
      }
    }
    if (text && text.trim()) {
      send({
        type: 'HD_CLIPBOARD_CAPTURE',
        text,
        source: { title: (document.title || '').slice(0, 80), host, url: location.href },
      });
    }
  }

  // 3. Alt+Click Peek / Alt+Shift+Click PiP
  function onClickCapture(e) {
    if (!isHttp || !hasValidContext() || isBlockedSite() || !modOn('peek')) return;
    if (!e.altKey || e.ctrlKey || e.metaKey || e.button !== 0) return;
    const path = e.composedPath?.() || [];
    let anchor = null;
    for (let i = 0; i < path.length; i++) {
      const el = path[i];
      if (el && el.tagName === 'A' && el.href) { anchor = el; break; }
    }
    if (!anchor) return;
    let parsed;
    try { parsed = new URL(anchor.href); } catch (_) { return; }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    if (parsed.origin === location.origin && parsed.pathname === location.pathname && parsed.search === location.search && parsed.hash) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const title = (anchor.textContent || anchor.title || anchor.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    send({ type: 'HD_ROUTE_ACTION', action: e.shiftKey ? 'pip_url' : 'peek_url', url: parsed.href, title });
  }

  // 4. Selection Square Lazy Trigger (top frame only)
  let selTimer = 0;
  function scheduleSelWake() {
    if (!isTop || !isHttp || !hasValidContext() || window.__HD_SELECTION_SQUARE_INSTALLED) return;
    if (isBlockedSite() || !modOn('selectionSquare')) return;
    clearTimeout(selTimer);
    selTimer = setTimeout(() => {
      try {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        const txt = sel.toString().trim();
        if (txt.length < 2) return;
        const el = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
        if (el?.closest?.('input, textarea, [contenteditable="true"], [role="textbox"]')) return;
        send({ type: 'HD_ROUTE_ACTION', action: 'selection_square' });
      } catch (_) {}
    }, 150);
  }

  function onStorageChanged(changes, area) {
    if (!hasValidContext()) { teardown(); return; }
    if (area === 'local' && changes[MODULES_CFG_KEY]) {
      const val = changes[MODULES_CFG_KEY].newValue;
      if (val && typeof val === 'object') {
        cfg = {
          hotkeysEnabled: val.hotkeysEnabled !== false,
          modules: { ...cfg.modules, ...(val.modules || {}) },
          globalHotkeys: mergeGlobalHotkeys(val.globalHotkeys),
          excludedDomains: Array.isArray(val.excludedDomains) ? val.excludedDomains : [],
        };
      }
    }
  }

  function teardown() {
    window.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('copy', onCopyOrCut, true);
    document.removeEventListener('cut', onCopyOrCut, true);
    document.removeEventListener('click', onClickCapture, true);
    document.removeEventListener('mouseup', scheduleSelWake, true);
    document.removeEventListener('keyup', scheduleSelWake, true);
    try { chrome.storage?.onChanged?.removeListener(onStorageChanged); } catch (_) {}
  }

  window.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('copy', onCopyOrCut, true);
  document.addEventListener('cut', onCopyOrCut, true);
  if (isHttp) {
    document.addEventListener('click', onClickCapture, true);
    if (isTop) {
      document.addEventListener('mouseup', scheduleSelWake, true);
      document.addEventListener('keyup', scheduleSelWake, true);
    }
  }
  if (hasValidContext() && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChanged);
  }
  syncCfg();
})();
