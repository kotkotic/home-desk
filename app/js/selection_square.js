// Home Desk selection square. Isolated Shadow DOM UI for selected text.
(() => {
  'use strict';
  if (window.__HD_SELECTION_SQUARE_INSTALLED) return;
  window.__HD_SELECTION_SQUARE_INSTALLED = true;

  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  let selectionAllowed = true;

  function evalSelectionAllowed(cfg) {
    if (!cfg || typeof cfg !== 'object') { selectionAllowed = true; return; }
    const modOn = !cfg.modules || cfg.modules.selectionSquare !== false;
    const host = (location.hostname || '').toLowerCase().replace(/^www\./, '');
    const excluded = Array.isArray(cfg.excludedDomains) && cfg.excludedDomains.some((raw) => {
      const rule = String(raw || '').trim().toLowerCase().replace(/^\*\./, '').replace(/^www\./, '');
      return Boolean(rule) && (host === rule || host.endsWith('.' + rule));
    });
    selectionAllowed = modOn && !excluded;
  }

  try {
    chrome.storage?.local?.get(MODULES_CFG_KEY, (res) => {
      if (!chrome.runtime?.lastError && res?.[MODULES_CFG_KEY]) {
        evalSelectionAllowed(res[MODULES_CFG_KEY]);
        if (!selectionAllowed && typeof hide === 'function') hide();
      }
    });
    chrome.storage?.onChanged?.addListener((changes, area) => {
      if (area === 'local' && changes[MODULES_CFG_KEY]) {
        evalSelectionAllowed(changes[MODULES_CFG_KEY].newValue);
        if (!selectionAllowed && typeof hide === 'function') hide();
      }
    });
  } catch (_) {}

  const ACTIONS = [
    ['readLater', 'Сохранить в Read Later', 'bookmark'],
    ['note', 'Создать заметку', 'note'],
    ['snippet', 'Сохранить сниппет', 'snippet'],
    ['translate', 'Перевести', 'translate'],
    ['askAi', 'Спросить у AI', 'ai'],
    ['google', 'Найти в Google', 'search'],
    ['copy', 'Копировать чистый текст', 'copy'],
    ['stats', 'Статистика текста', 'stats'],
    ['case', 'Сменить регистр', 'case'],
  ];

  const CASE_MODES = [
    { id: 'upper', label: 'UPPER' },
    { id: 'lower', label: 'lower' },
    { id: 'title', label: 'Title' },
    { id: 'camel', label: 'camelCase' },
    { id: 'snake', label: 'snake_case' },
  ];

  const AI_PROVIDERS = [
    { id: 'chatgpt', label: 'ChatGPT' },
    { id: 'claude', label: 'Claude' },
    { id: 'perplexity', label: 'Perplexity' },
  ];

  const AI_PREFIXES = [
    { id: 'explain', label: 'Объясни', prompt: 'Объясни понятно и по делу:' },
    { id: 'summarize', label: 'Перескажи', prompt: 'Сделай краткую выжимку главного:' },
    { id: 'improve', label: 'Улучши', prompt: 'Проверь и улучши формулировку:' },
    { id: 'analyze', label: 'Разбери', prompt: 'Разбери подробно и укажи нюансы:' },
  ];

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICON_PATHS = {
    home: ['M4 11.2 12 4l8 7.2M6.5 10v9h11v-9M9.5 19v-5h5v5'],
    bookmark: ['M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z'],
    note: ['M15 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z', 'M14 3v5h5', 'M8 13h8', 'M8 17h5'],
    snippet: ['M10 11H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.8-1.6 4.4-4 5', 'M19 11h-4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v6c0 2.8-1.6 4.4-4 5'],
    translate: ['m5 8 6 6', 'm4 14 6-6 2-3', 'M2 5h12', 'M7 2h1', 'm22 22-5-10-5 10', 'M14 18h6'],
    ai: ['M12 3 9.7 9.7 3 12l6.7 2.3L12 21l2.3-6.7L21 12l-6.7-2.3Z'],
    search: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z', 'm21 21-4.35-4.35'],
    copy: ['M9 9h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    stats: ['M4 7h16', 'M4 12h11', 'M4 17h7', 'M18 14v6', 'M15 17h6'],
    case: ['M4 18 8.5 6 13 18', 'M5.5 14h6', 'M16 12.5c0-1.4 1.1-2.5 2.5-2.5s2.5 1.1 2.5 2.5V18', 'M21 15.2c0 1.5-1.1 2.8-2.6 2.8s-2.4-1-2.4-2.3c0-1.4 1.1-2.2 2.6-2.2H21'],
    swap: ['M7 16V4m0 0L3 8m4-4 4 4', 'M17 8v12m0 0 4-4m-4 4-4-4'],
    check: ['M20 6 9 17l-5-5'],
    close: ['M18 6 6 18', 'M6 6l12 12'],
  };

  const makeSvg = (name, size = 15) => {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'check' ? '2.1' : '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.style.width = `${size}px`;
    svg.style.height = `${size}px`;
    for (const d of (ICON_PATHS[name] || ICON_PATHS.home)) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
    }
    return svg;
  };

  const sensitive = (node) => {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    if (!el) return false;
    const field = el.closest?.('input, textarea, [contenteditable="true"], [role="textbox"]');
    if (!field) return false;
    return field.tagName === 'TEXTAREA' || field.isContentEditable ||
      (field.tagName === 'INPUT' && /^(password|hidden)$/i.test(field.type || '')) ||
      (field.tagName === 'INPUT' && /^(text|search|url|email|tel)$/i.test(field.type || ''));
  };

  const collapseSpaces = (text) => String(text || '').replace(/\s+/g, ' ').trim();
  const cleanPlainText = (text) => String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();

  function pluralRu(n, one, few, many) {
    const abs = Math.abs(n) % 100;
    const mod10 = abs % 10;
    if (abs > 10 && abs < 20) return many;
    if (mod10 > 1 && mod10 < 5) return few;
    if (mod10 === 1) return one;
    return many;
  }

  function computeTextStats(raw) {
    const text = String(raw || '');
    const trimmed = text.trim();
    const wordsArr = trimmed ? trimmed.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) : null;
    const words = wordsArr ? wordsArr.length : 0;
    const chars = text.length;
    const charsNoSpaces = text.replace(/\s+/g, '').length;
    const lines = trimmed ? trimmed.split(/\r?\n/).length : 0;
    const minutesFloat = words / 200;
    let readTimeLabel = '< 1 мин';
    if (words === 0) readTimeLabel = '0 мин';
    else if (minutesFloat >= 1) readTimeLabel = `~${Math.max(1, Math.round(minutesFloat))} мин`;
    const wordsLabel = `${words} ${pluralRu(words, 'слово', 'слова', 'слов')}`;
    const copySummary = `${wordsLabel}, ${chars} ${pluralRu(chars, 'символ', 'символа', 'символов')} (${charsNoSpaces} без пробелов), ${lines} ${pluralRu(lines, 'строка', 'строки', 'строк')}, ${readTimeLabel} чтения`;
    return { words, chars, charsNoSpaces, lines, readTimeLabel, wordsLabel, copySummary };
  }

  function splitWordsForIdentifier(text) {
    return String(text || '')
      .replace(/([\p{Ll}\d])([\p{Lu}])/gu, '$1 $2')
      .replace(/([\p{Lu}]+)([\p{Lu}][\p{Ll}])/gu, '$1 $2')
      .match(/[\p{L}\p{N}]+/gu) || [];
  }

  function transformCase(text, mode) {
    const raw = String(text || '');
    if (!raw) return '';
    if (mode === 'upper') return raw.toUpperCase();
    if (mode === 'lower') return raw.toLowerCase();
    if (mode === 'title') {
      return raw.toLowerCase().replace(/(^|[\s\-_/([{"'«])([\p{L}])/gu, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
    }
    const words = splitWordsForIdentifier(raw);
    if (!words.length) return raw;
    if (mode === 'camel') {
      return words
        .map((w, i) => {
          const low = w.toLowerCase();
          return i === 0 ? low : low.charAt(0).toUpperCase() + low.slice(1);
        })
        .join('');
    }
    if (mode === 'snake') {
      return words.map((w) => w.toLowerCase()).join('_');
    }
    return raw;
  }

  function detectDefaultDirection(text) {
    const cyr = (String(text || '').match(/[а-яёА-ЯЁ]/g) || []).length;
    const lat = (String(text || '').match(/[a-zA-Z]/g) || []).length;
    return cyr > lat ? { sl: 'ru', tl: 'en' } : { sl: 'en', tl: 'ru' };
  }

  const fallbackCopy = (text) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.readOnly = true;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  };

  const copyText = async (text) => {
    const value = String(text || '');
    if (!value) return false;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        ok = await navigator.clipboard.writeText(value).then(() => true).catch(() => false);
      }
    } catch (_) {}
    if (!ok) ok = fallbackCopy(value);
    return ok;
  };

  // Shadow DOM Setup + Theme Tokens
  const host = document.createElement('div');
  host.id = 'hd-selection-square-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const kit = window.HDOverlayThemeKit || null;
  const style = document.createElement('style');
  style.textContent = (kit ? kit.getBaseCss() : '') + `
    :host{all:initial;position:fixed;z-index:2147483647;display:none;pointer-events:none}
    .wrap{
      --ease-out:cubic-bezier(0.23,1,0.32,1);
      --hd-font:var(--hd-font-sans,var(--font,"Inter",system-ui,-apple-system,"Segoe UI",sans-serif));
      --hd-mono:var(--hd-font-mono,var(--mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace));
      --hd-surface:var(--hd-bg,#111113);
      --hd-elev:var(--hd-surface-2,#18181C);
      --hd-hover:var(--hd-hover,rgba(255,255,255,0.06));
      --hd-well:var(--hd-surface-1,#111113);
      --hd-ink:var(--hd-text-1,#F3F4F6);
      --hd-ink-2:var(--hd-text-2,#B6BAC4);
      --hd-muted:var(--hd-text-muted,#7C818E);
      --hd-border:var(--hd-hairline,rgba(255,255,255,0.09));
      --hd-border-strong:var(--hd-border-strong,rgba(255,255,255,0.19));
      --hd-ring:color-mix(in srgb,var(--hd-accent,#D71921) 42%,transparent);
      --hd-ok:var(--ok,#34D399);
      --hd-danger:var(--danger,#F05252);
      position:fixed;display:flex;align-items:flex-start;gap:6px;pointer-events:auto;
      font-family:var(--hd-font);color:var(--hd-ink);
    }
    .wrap.flip-x{flex-direction:row-reverse}
    .wrap.stack-y{flex-direction:column}
    *,*::before,*::after{box-sizing:border-box}
    button{
      font:inherit;color:inherit;margin:0;padding:0;border:0;background:none;cursor:pointer;
      -webkit-tap-highlight-color:transparent;
    }
    button:focus-visible{outline:none;box-shadow:0 0 0 2px var(--hd-ring)}
    .trigger{
      width:28px;height:28px;flex:0 0 28px;border-radius:var(--hd-radius-chip,8px);display:grid;place-items:center;
      background:var(--hd-surface);color:var(--hd-ink);
      border:1px solid var(--hd-border-strong);
      box-shadow:0 6px 18px rgba(0,0,0,0.28),0 1px 3px rgba(0,0,0,0.22);
      backdrop-filter:blur(var(--hd-blur,16px)) saturate(var(--hd-sat,1.2));
      transition:transform 150ms var(--ease-out),background-color 140ms ease,border-color 140ms ease;
    }
    .trigger:active{transform:scale(0.94)}
    .wrap.open .trigger{
      background:var(--hd-elev);
      border-color:color-mix(in srgb,var(--hd-accent) 55%,var(--hd-border-strong));
      color:var(--hd-ink);
    }
    .menu{
      width:252px;padding:5px;border-radius:var(--hd-radius-outer,12px);
      background:var(--hd-surface);color:var(--hd-ink);
      border:1px solid var(--hd-border-strong);
      box-shadow:var(--hd-shadow,0 14px 34px rgba(0,0,0,0.34),0 2px 8px rgba(0,0,0,0.20));
      backdrop-filter:blur(var(--hd-blur,18px)) saturate(var(--hd-sat,1.25));
      display:flex;flex-direction:column;gap:4px;overflow-y:auto;overflow-x:hidden;
      opacity:0;transform:scale(0.95);
      transition:opacity 150ms var(--ease-out),transform 180ms var(--ease-out);
      pointer-events:none;
    }
    .menu[hidden]{display:none}
    .wrap.open .menu{opacity:1;transform:scale(1);pointer-events:auto}
    .menu[data-busy="true"] .items{pointer-events:none;opacity:0.65}
    .items{display:flex;flex-direction:column;gap:1px}
    .item{
      width:100%;padding:6px 8px;border-radius:var(--hd-radius-inner,7px);min-width:0;
      display:flex;align-items:center;gap:8px;text-align:left;
      font-size:12px;font-weight:500;line-height:1.25;color:var(--hd-ink);
      transition:background-color 120ms ease,transform 140ms var(--ease-out);
    }
    .item:active{transform:scale(0.985)}
    .item.is-active{background:var(--hd-accent-soft);color:var(--hd-ink)}
    .item-ico{width:15px;height:15px;flex:0 0 15px;display:grid;place-items:center;color:var(--hd-ink-2)}
    .item.is-active .item-ico{color:var(--hd-accent)}
    .item-lbl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

    .panel{
      border-radius:7px;padding:7px;background:var(--hd-well);
      border:1px solid var(--hd-border);
      display:flex;flex-direction:column;gap:6px;min-width:0;
    }
    .panel[hidden]{display:none}
    .panel-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0}
    .panel-actions{display:flex;align-items:center;gap:4px;flex-shrink:0}
    .panel-title{font-size:11px;font-weight:600;color:var(--hd-ink-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .chip{
      height:22px;padding:0 7px;border-radius:5px;
      display:inline-flex;align-items:center;gap:4px;
      background:var(--hd-elev);border:1px solid var(--hd-border);
      color:var(--hd-ink-2);font-size:11px;font-weight:600;line-height:1;
      transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease,transform 140ms var(--ease-out);
    }
    .chip:active{transform:scale(0.96)}
    .chip.is-active{
      background:var(--hd-accent-soft);
      border-color:color-mix(in srgb,var(--hd-accent) 55%,var(--hd-border-strong));
      color:var(--hd-ink);
    }
    .chip.is-ok{color:var(--hd-ok);border-color:color-mix(in srgb,var(--hd-ok) 45%,var(--hd-border))}
    .chip-icon{width:22px;padding:0;justify-content:center}
    .pills{display:flex;flex-wrap:wrap;gap:4px}
    .mono{font-family:var(--hd-mono)}
    .box-text{
      font-size:12px;line-height:1.42;color:var(--hd-ink);
      max-height:112px;overflow-y:auto;white-space:pre-wrap;word-break:break-word;
      user-select:text;padding:2px 2px 2px 0;
    }
    .box-text.mono{font-size:11.5px;max-height:78px}
    .box-text::-webkit-scrollbar,.menu::-webkit-scrollbar{width:4px}
    .box-text::-webkit-scrollbar-thumb,.menu::-webkit-scrollbar-thumb{background:var(--hd-border-strong);border-radius:99px}
    .stats-grid{
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 8px;
      font-size:11px;font-variant-numeric:tabular-nums;color:var(--hd-ink-2);
    }
    .stats-val{color:var(--hd-ink);font-weight:600}
    .panel-msg{font-size:11.5px;line-height:1.35;color:var(--hd-ink-2)}
    .panel-msg.is-err{color:var(--hd-danger)}

    .status{
      padding:2px 6px 3px;font-size:10.5px;line-height:1.3;font-variant-numeric:tabular-nums;
      color:var(--hd-muted);word-break:break-word;
    }
    .status[hidden]{display:none}
    .status.is-ok{color:var(--hd-ok)}
    .status.is-err{color:var(--hd-danger)}

    .toast{
      padding:6px 10px;border-radius:8px;max-width:260px;
      background:var(--hd-surface);color:var(--hd-ink);
      border:1px solid var(--hd-border-strong);
      box-shadow:0 10px 26px rgba(0,0,0,0.32);
      backdrop-filter:blur(16px) saturate(1.2);
      font-size:11.5px;font-weight:500;line-height:1.3;
      display:flex;align-items:center;gap:6px;
    }
    .toast[hidden]{display:none}
    .toast.is-err{color:var(--hd-danger)}
    .toast.is-ok .toast-ico{color:var(--hd-ok)}
    .toast-ico{width:14px;height:14px;flex:0 0 14px;display:grid;place-items:center}

    @media (hover:hover) and (pointer:fine){
      .trigger:hover{background:var(--hd-hover);border-color:var(--hd-border-strong)}
      .item:hover{background:var(--hd-hover)}
      .chip:hover{background:var(--hd-hover);border-color:var(--hd-border-strong);color:var(--hd-ink)}
    }
    @media (prefers-reduced-motion:reduce){
      .menu,.trigger,.item,.chip{transition:none}
    }
    @media (max-width:420px){.wrap{gap:4px}}
  `;
  shadow.appendChild(style);

  const wrap = document.createElement('div');
  wrap.className = 'hd-ov-root wrap';
  if (kit) {
    kit.applyToRoot(wrap, kit.resolveFallbackTheme());
    kit.watchTheme(wrap);
  } else {
    wrap.setAttribute('data-theme', 'nothing');
    wrap.setAttribute('data-palette', 'nothing-obsidian');
  }

  const trigger = document.createElement('button');
  trigger.className = 'trigger';
  trigger.type = 'button';
  trigger.title = 'Home Desk';
  trigger.setAttribute('aria-label', 'Home Desk — действия с выделением');
  trigger.appendChild(makeSvg('home', 16));

  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Действия с выделением');
  menu.hidden = true;

  const itemsBox = document.createElement('div');
  itemsBox.className = 'items';
  const itemButtons = new Map();
  for (const [action, label, iconName] of ACTIONS) {
    const btn = document.createElement('button');
    btn.className = 'item';
    btn.type = 'button';
    btn.dataset.action = action;
    btn.setAttribute('role', 'menuitem');
    const ico = document.createElement('span');
    ico.className = 'item-ico';
    ico.appendChild(makeSvg(iconName, 14));
    const lbl = document.createElement('span');
    lbl.className = 'item-lbl';
    lbl.textContent = label;
    btn.append(ico, lbl);
    itemsBox.appendChild(btn);
    itemButtons.set(action, btn);
  }

  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.hidden = true;

  const status = document.createElement('div');
  status.className = 'status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;

  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.hidden = true;

  menu.append(itemsBox, panel, status);
  wrap.append(trigger, menu, toast);
  shadow.appendChild(wrap);
  document.documentElement.appendChild(host);

  // Runtime state
  let snapshot = null;
  let lastRect = null;
  let anchorPos = null;
  let hideTimer = 0;
  let scrollRaf = 0;
  let statusTimer = 0;
  let toastTimer = 0;
  let actionSeq = 0;
  let lastThemeSyncAt = 0;

  let activePanel = null; // null | 'translate' | 'askAi' | 'case' | 'stats'
  let activeCaseMode = 'upper';
  let activeAiPrefix = 'explain';
  let translateState = null; // { sl, tl, status: 'loading'|'ready'|'error', text, error, copied }

  const sendRuntime = (payload) => new Promise((resolve) => {
    if (!window.chrome?.runtime?.sendMessage) {
      resolve({ ok: false, error: 'runtime_unavailable' });
      return;
    }
    try {
      chrome.runtime.sendMessage(payload, (response) => {
        resolve(response || { ok: false, error: chrome.runtime.lastError?.message || 'no_response' });
      });
    } catch (error) {
      resolve({ ok: false, error: error?.message || 'runtime_error' });
    }
  });

  const syncTheme = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastThemeSyncAt < 4000) return;
    lastThemeSyncAt = now;
    if (kit) {
      const ctx = await kit.fetchThemeCtx();
      kit.applyToRoot(wrap, ctx);
      return;
    }
    const ctx = await sendRuntime({ type: 'HD_LAUNCHER_GET_THEME_CTX' });
    if (!ctx || !ctx.ok) return;
    const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(ctx.theme) ? ctx.theme : 'nothing';
    const palette = ctx.palette || (theme === 'clay' ? 'sand' : theme === 'liquid' ? 'liquid-noir' : 'nothing-obsidian');
    wrap.setAttribute('data-theme', theme);
    wrap.setAttribute('data-palette', palette);
    if (/^#[0-9a-f]{6}$/i.test(ctx.accent || '')) {
      wrap.style.setProperty('--hd-accent', ctx.accent);
      wrap.style.setProperty('--hd-accent-soft', `color-mix(in srgb, ${ctx.accent} 16%, transparent)`);
      wrap.style.setProperty('--hd-ring', `color-mix(in srgb, ${ctx.accent} 38%, transparent)`);
    } else {
      wrap.style.removeProperty('--hd-accent');
      wrap.style.removeProperty('--hd-accent-soft');
      wrap.style.removeProperty('--hd-ring');
    }
  };

  const getSelectionRect = () => {
    try {
      const sel = window.getSelection?.();
      if (!sel || sel.rangeCount === 0) return null;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (!rect.width && !rect.height)) return null;
      return rect;
    } catch (_) {
      return null;
    }
  };

  const fallbackViewportRect = () => ({
    left: Math.max(16, innerWidth - 44),
    right: Math.max(16, innerWidth - 16),
    top: 44,
    bottom: 44,
    width: 0,
    height: 0,
  });

  const setStatus = (text, tone = '') => {
    clearTimeout(statusTimer);
    if (!text) {
      status.textContent = '';
      status.className = 'status';
      status.hidden = true;
      reposition();
      return;
    }
    status.textContent = text;
    status.className = `status${tone ? ` is-${tone}` : ''}`;
    status.hidden = false;
    reposition();
    statusTimer = setTimeout(() => {
      status.textContent = '';
      status.className = 'status';
      status.hidden = true;
      reposition();
    }, 2600);
  };

  const updateActiveItemHighlight = () => {
    for (const [act, btn] of itemButtons.entries()) {
      const active = activePanel === act;
      btn.classList.toggle('is-active', active);
      if (act === 'translate' || act === 'askAi' || act === 'case' || act === 'stats') {
        btn.setAttribute('aria-expanded', active ? 'true' : 'false');
      }
    }
  };

  const hide = ({ preserveRect = false } = {}) => {
    actionSeq++;
    clearTimeout(statusTimer);
    clearTimeout(toastTimer);
    if (scrollRaf) {
      cancelAnimationFrame(scrollRaf);
      scrollRaf = 0;
    }
    wrap.classList.remove('open', 'flip-x', 'stack-y');
    menu.hidden = true;
    menu.dataset.busy = 'false';
    toast.hidden = true;
    toast.textContent = '';
    panel.hidden = true;
    panel.replaceChildren();
    status.hidden = true;
    status.textContent = '';
    activePanel = null;
    translateState = null;
    updateActiveItemHighlight();
    host.style.display = 'none';
    trigger.hidden = false;
    snapshot = null;
    anchorPos = null;
    if (!preserveRect) lastRect = null;
  };

  const isValidSelection = () => {
    const sel = window.getSelection?.();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
    if (sensitive(sel.anchorNode) || sensitive(sel.focusNode)) return false;
    return collapseSpaces(sel.toString()).length > 0;
  };

  const position = (rectInput) => {
    const rect = rectInput || getSelectionRect() || lastRect || fallbackViewportRect();
    const gap = 8;
    const size = 28;
    const flexGap = innerWidth <= 420 ? 4 : 6;
    const maxAvailW = Math.max(120, innerWidth - gap * 2);
    const maxAvailH = Math.max(120, innerHeight - gap * 2);

    host.style.display = 'block';

    if (!toast.hidden && !wrap.classList.contains('open')) {
      wrap.classList.remove('flip-x', 'stack-y');
      toast.style.maxWidth = `${Math.min(260, maxAvailW)}px`;
      const tw = wrap.offsetWidth || 180;
      const th = wrap.offsetHeight || 32;
      const left = Math.min(Math.max(gap, rect.right - tw), Math.max(gap, innerWidth - tw - gap));
      let top = rect.top - th - gap;
      if (top < gap) top = Math.min(Math.max(gap, rect.bottom + gap), Math.max(gap, innerHeight - th - gap));
      wrap.style.left = `${Math.round(left)}px`;
      wrap.style.top = `${Math.round(top)}px`;
      return;
    }

    if (!wrap.classList.contains('open')) {
      wrap.classList.remove('flip-x', 'stack-y');
      menu.style.width = '';
      menu.style.maxWidth = '';
      menu.style.maxHeight = '';
      const left = Math.min(Math.max(gap, rect.right + gap), Math.max(gap, innerWidth - size - gap));
      let top = rect.top - size - gap;
      if (top < gap) top = Math.min(Math.max(gap, rect.bottom + gap), Math.max(gap, innerHeight - size - gap));
      anchorPos = { left, top };
      wrap.style.left = `${Math.round(left)}px`;
      wrap.style.top = `${Math.round(top)}px`;
      return;
    }

    const baseLeft = anchorPos ? anchorPos.left : Math.min(Math.max(gap, rect.right + gap), Math.max(gap, innerWidth - size - gap));
    const stackVertical = innerWidth < 300;
    wrap.classList.toggle('stack-y', stackVertical);

    if (stackVertical) {
      wrap.classList.remove('flip-x');
      menu.style.width = `${maxAvailW}px`;
      menu.style.maxWidth = `${maxAvailW}px`;
      menu.style.maxHeight = `${Math.max(120, maxAvailH - size - flexGap)}px`;
    } else {
      const availMenuW = Math.max(140, maxAvailW - size - flexGap);
      const targetMenuW = Math.min(252, availMenuW);
      menu.style.width = `${targetMenuW}px`;
      menu.style.maxWidth = `${availMenuW}px`;
      menu.style.maxHeight = `${maxAvailH}px`;
    }

    const menuW = menu.offsetWidth || 252;
    let flipX = false;
    let left = baseLeft;
    if (!stackVertical) {
      const neededRight = baseLeft + size + flexGap + menuW;
      if (neededRight > innerWidth - gap) {
        flipX = true;
        left = baseLeft + size - (size + flexGap + menuW);
      }
    }
    wrap.classList.toggle('flip-x', flipX);

    const totalW = wrap.offsetWidth || (size + flexGap + menuW);
    const totalH = wrap.offsetHeight || 260;

    left = Math.min(Math.max(gap, left), Math.max(gap, innerWidth - totalW - gap));

    let placedAbove = true;
    let top = rect.top - totalH - gap;
    if (top < gap) {
      const belowTop = rect.bottom + gap;
      if (belowTop + totalH <= innerHeight - gap || innerHeight - rect.bottom >= rect.top) {
        top = belowTop;
        placedAbove = false;
      }
    }
    top = Math.min(Math.max(gap, top), Math.max(gap, innerHeight - totalH - gap));

    const originX = stackVertical ? 'left' : (flipX ? 'right' : 'left');
    const originY = placedAbove ? 'bottom' : 'top';
    menu.style.transformOrigin = `${originY} ${originX}`;

    wrap.style.left = `${Math.round(left)}px`;
    wrap.style.top = `${Math.round(top)}px`;
  };

  const reposition = () => {
    if (host.style.display === 'none') return;
    position(getSelectionRect() || lastRect || fallbackViewportRect());
  };

  const showToast = (text, tone = 'ok') => {
    clearTimeout(toastTimer);
    hide({ preserveRect: true });
    toast.replaceChildren();
    const ico = document.createElement('span');
    ico.className = 'toast-ico';
    ico.appendChild(makeSvg(tone === 'err' ? 'close' : 'check', 13));
    const msg = document.createElement('span');
    msg.textContent = text;
    toast.append(ico, msg);
    toast.className = `toast is-${tone}`;
    toast.hidden = false;
    trigger.hidden = true;
    position(getSelectionRect() || lastRect || fallbackViewportRect());
    syncTheme(false);
    toastTimer = setTimeout(() => {
      trigger.hidden = false;
      hide({ preserveRect: true });
    }, 2400);
  };

  const renderPanel = () => {
    panel.replaceChildren();
    updateActiveItemHighlight();
    if (!activePanel || !snapshot?.text) {
      panel.hidden = true;
      reposition();
      return;
    }
    panel.hidden = false;
    const text = snapshot.text;

    if (activePanel === 'translate') {
      const st = translateState || { sl: 'auto', tl: 'ru', status: 'loading', text: '', error: '', copied: false };
      const head = document.createElement('div');
      head.className = 'panel-head';

      const dirBtn = document.createElement('button');
      dirBtn.type = 'button';
      dirBtn.className = 'chip';
      dirBtn.title = 'Поменять направление (RU ↔ EN)';
      const dirLabel = `${String(st.sl || 'auto').toUpperCase()} → ${String(st.tl || 'ru').toUpperCase()}`;
      dirBtn.append(makeSvg('swap', 11), document.createTextNode(dirLabel));
      dirBtn.addEventListener('click', () => runTranslate(true));

      const actions = document.createElement('div');
      actions.className = 'panel-actions';
      if (st.status === 'ready' && st.text) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = `chip${st.copied ? ' is-ok' : ''}`;
        copyBtn.append(makeSvg(st.copied ? 'check' : 'copy', 11), document.createTextNode(st.copied ? 'Скопировано' : 'Копировать'));
        copyBtn.addEventListener('click', async () => {
          const ok = await copyText(st.text);
          if (ok) {
            st.copied = true;
            renderPanel();
          } else {
            setStatus('Не удалось скопировать', 'err');
          }
        });
        actions.appendChild(copyBtn);
      } else if (st.status === 'error') {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'chip';
        retryBtn.textContent = 'Повторить';
        retryBtn.addEventListener('click', () => runTranslate(false));
        actions.appendChild(retryBtn);
      }

      const closePanelBtn = document.createElement('button');
      closePanelBtn.type = 'button';
      closePanelBtn.className = 'chip chip-icon';
      closePanelBtn.title = 'Свернуть';
      closePanelBtn.setAttribute('aria-label', 'Свернуть перевод');
      closePanelBtn.appendChild(makeSvg('close', 11));
      closePanelBtn.addEventListener('click', () => { activePanel = null; renderPanel(); });
      actions.appendChild(closePanelBtn);

      head.append(dirBtn, actions);
      panel.appendChild(head);

      const body = document.createElement('div');
      if (st.status === 'loading') {
        body.className = 'panel-msg';
        body.textContent = `Переводим (${dirLabel})…`;
      } else if (st.status === 'error') {
        body.className = 'panel-msg is-err';
        body.textContent = st.error || 'Не удалось выполнить перевод';
      } else {
        body.className = 'box-text';
        body.textContent = st.text;
      }
      panel.appendChild(body);
      reposition();
      return;
    }

    if (activePanel === 'askAi') {
      const head = document.createElement('div');
      head.className = 'panel-head';
      const title = document.createElement('span');
      title.className = 'panel-title';
      title.textContent = 'Промпт и AI-провайдер';
      const closePanelBtn = document.createElement('button');
      closePanelBtn.type = 'button';
      closePanelBtn.className = 'chip chip-icon';
      closePanelBtn.title = 'Свернуть';
      closePanelBtn.setAttribute('aria-label', 'Свернуть Ask AI');
      closePanelBtn.appendChild(makeSvg('close', 11));
      closePanelBtn.addEventListener('click', () => { activePanel = null; renderPanel(); });
      head.append(title, closePanelBtn);

      const prefixPills = document.createElement('div');
      prefixPills.className = 'pills';
      for (const p of AI_PREFIXES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chip${activeAiPrefix === p.id ? ' is-active' : ''}`;
        b.textContent = p.label;
        b.title = p.prompt;
        b.addEventListener('click', () => {
          activeAiPrefix = p.id;
          renderPanel();
        });
        prefixPills.appendChild(b);
      }

      const provPills = document.createElement('div');
      provPills.className = 'pills';
      for (const prov of AI_PROVIDERS) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.append(makeSvg('ai', 11), document.createTextNode(prov.label));
        b.addEventListener('click', () => runAskAi(prov));
        provPills.appendChild(b);
      }

      panel.append(head, prefixPills, provPills);
      reposition();
      return;
    }

    if (activePanel === 'case') {
      const head = document.createElement('div');
      head.className = 'panel-head';
      const title = document.createElement('span');
      title.className = 'panel-title';
      title.textContent = 'Смена регистра (клик копирует)';
      const actions = document.createElement('div');
      actions.className = 'panel-actions';
      const converted = transformCase(text, activeCaseMode);

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'chip';
      copyBtn.append(makeSvg('copy', 11), document.createTextNode('Копировать'));
      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(converted);
        setStatus(ok ? `Скопировано (${CASE_MODES.find((m) => m.id === activeCaseMode)?.label || activeCaseMode})` : 'Не удалось скопировать', ok ? 'ok' : 'err');
      });

      const closePanelBtn = document.createElement('button');
      closePanelBtn.type = 'button';
      closePanelBtn.className = 'chip chip-icon';
      closePanelBtn.title = 'Свернуть';
      closePanelBtn.setAttribute('aria-label', 'Свернуть смену регистра');
      closePanelBtn.appendChild(makeSvg('close', 11));
      closePanelBtn.addEventListener('click', () => { activePanel = null; renderPanel(); });
      actions.append(copyBtn, closePanelBtn);
      head.append(title, actions);

      const pills = document.createElement('div');
      pills.className = 'pills';
      for (const m of CASE_MODES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `chip mono${activeCaseMode === m.id ? ' is-active' : ''}`;
        b.textContent = m.label;
        b.addEventListener('click', async () => {
          activeCaseMode = m.id;
          const out = transformCase(text, m.id);
          renderPanel();
          const ok = await copyText(out);
          setStatus(ok ? `Скопировано (${m.label})` : 'Не удалось скопировать', ok ? 'ok' : 'err');
        });
        pills.appendChild(b);
      }

      const preview = document.createElement('div');
      preview.className = 'box-text mono';
      preview.textContent = converted;

      panel.append(head, pills, preview);
      reposition();
      return;
    }

    if (activePanel === 'stats') {
      const st = computeTextStats(text);
      const head = document.createElement('div');
      head.className = 'panel-head';
      const title = document.createElement('span');
      title.className = 'panel-title';
      title.textContent = 'Статистика текста';
      const actions = document.createElement('div');
      actions.className = 'panel-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'chip';
      copyBtn.append(makeSvg('copy', 11), document.createTextNode('Копировать'));
      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(st.copySummary);
        setStatus(ok ? 'Статистика скопирована' : 'Не удалось скопировать', ok ? 'ok' : 'err');
      });
      const closePanelBtn = document.createElement('button');
      closePanelBtn.type = 'button';
      closePanelBtn.className = 'chip chip-icon';
      closePanelBtn.title = 'Свернуть';
      closePanelBtn.setAttribute('aria-label', 'Свернуть статистику');
      closePanelBtn.appendChild(makeSvg('close', 11));
      closePanelBtn.addEventListener('click', () => { activePanel = null; renderPanel(); });
      actions.append(copyBtn, closePanelBtn);
      head.append(title, actions);

      const grid = document.createElement('div');
      grid.className = 'stats-grid';
      const rows = [
        ['Слова:', st.words],
        ['Символы:', st.chars],
        ['Без пробелов:', st.charsNoSpaces],
        ['Строки:', st.lines],
        ['Чтение:', st.readTimeLabel],
      ];
      for (const [k, v] of rows) {
        const cell = document.createElement('div');
        cell.textContent = `${k} `;
        const val = document.createElement('span');
        val.className = 'stats-val';
        val.textContent = String(v);
        cell.appendChild(val);
        grid.appendChild(cell);
      }

      panel.append(head, grid);
      reposition();
    }
  };

  const runTranslate = async (swap = false) => {
    if (!snapshot?.text) return;
    const current = snapshot;
    const dir = translateState && swap
      ? { sl: translateState.tl || 'en', tl: translateState.sl || 'ru' }
      : (translateState && !swap ? { sl: translateState.sl, tl: translateState.tl } : detectDefaultDirection(current.text));

    activePanel = 'translate';
    translateState = { sl: dir.sl, tl: dir.tl, status: 'loading', text: '', error: '', copied: false };
    setStatus('');
    renderPanel();

    const seq = ++actionSeq;
    menu.dataset.busy = 'true';
    const res = await sendRuntime({
      type: 'HD_SELECTION_ACTION',
      action: 'translate',
      text: current.text,
      sl: dir.sl,
      tl: dir.tl,
      url: current.url,
      title: current.title,
    });
    if (seq !== actionSeq || !snapshot) return;
    menu.dataset.busy = 'false';

    const translated = res?.text || res?.translated || '';
    if (res?.ok && translated) {
      translateState = {
        sl: res.sl || dir.sl,
        tl: res.tl || dir.tl,
        status: 'ready',
        text: translated,
        error: '',
        copied: false,
      };
    } else {
      translateState = {
        sl: res?.sl || dir.sl,
        tl: res?.tl || dir.tl,
        status: 'error',
        text: '',
        error: res?.error || 'Не удалось перевести',
        copied: false,
      };
    }
    renderPanel();
  };

  const runAskAi = async (prov) => {
    if (!snapshot?.text) return;
    const current = snapshot;
    const prefixObj = AI_PREFIXES.find((p) => p.id === activeAiPrefix) || AI_PREFIXES[0];
    const fullPrompt = `${prefixObj.prompt}\n\n«${current.text}»`;
    let copiedFull = false;
    if (fullPrompt.length > 1800) {
      copiedFull = await copyText(fullPrompt);
    }

    const seq = ++actionSeq;
    menu.dataset.busy = 'true';
    setStatus(`Открываю ${prov.label}…`);
    const res = await sendRuntime({
      type: 'HD_SELECTION_ACTION',
      action: 'askAi',
      provider: prov.id,
      prefix: prefixObj.id,
      text: current.text,
      url: current.url,
      title: current.title,
    });
    if (seq !== actionSeq || !snapshot) return;
    menu.dataset.busy = 'false';
    if (res?.ok) {
      setStatus(copiedFull ? `Открыт ${prov.label} · промпт скопирован` : `Открыт ${prov.label}`, 'ok');
    } else {
      setStatus(res?.error || 'Не удалось открыть AI', 'err');
    }
  };

  const sendAction = async (action) => {
    if (!snapshot?.text) { hide(); return; }
    const current = snapshot;

    if (action === 'translate') {
      await runTranslate(false);
      return;
    }
    if (action === 'askAi') {
      activePanel = activePanel === 'askAi' ? null : 'askAi';
      renderPanel();
      return;
    }
    if (action === 'case') {
      activePanel = activePanel === 'case' ? null : 'case';
      renderPanel();
      return;
    }
    if (action === 'stats') {
      activePanel = activePanel === 'stats' ? null : 'stats';
      renderPanel();
      return;
    }
    if (action === 'copy') {
      const ok = await copyText(cleanPlainText(current.text));
      setStatus(ok ? 'Скопировано' : 'Не удалось скопировать', ok ? 'ok' : 'err');
      return;
    }

    const seq = ++actionSeq;
    setStatus('Выполняю…');
    menu.dataset.busy = 'true';
    const result = await sendRuntime({
      type: 'HD_SELECTION_ACTION',
      action,
      text: current.text,
      url: current.url,
      title: current.title,
    });
    if (seq !== actionSeq || !snapshot) return;
    menu.dataset.busy = 'false';

    if (result?.ok) {
      const okLabels = {
        readLater: 'Сохранено в Read Later',
        note: 'Заметка создана',
        snippet: 'Сниппет сохранён',
        google: 'Открыт поиск Google',
      };
      setStatus(okLabels[action] || 'Готово', 'ok');
    } else {
      setStatus(result?.error || 'Не удалось выполнить', 'err');
    }
  };

  const show = (e) => {
    if (e && e.composedPath?.().includes(host)) return;
    if (!isValidSelection()) {
      if (!wrap.classList.contains('open') && toast.hidden) hide();
      return;
    }
    const sel = window.getSelection();
    const rawText = cleanPlainText(sel.toString());
    if (!rawText) { hide(); return; }
    const rect = getSelectionRect();
    if (!rect) { hide(); return; }

    // Do not reset an already open menu if selection text has not changed
    if (wrap.classList.contains('open') && snapshot && snapshot.text === rawText) {
      lastRect = rect;
      return;
    }

    clearTimeout(toastTimer);
    toast.hidden = true;
    trigger.hidden = false;
    wrap.classList.remove('open');
    menu.hidden = true;
    activePanel = null;
    translateState = null;
    updateActiveItemHighlight();

    snapshot = { text: rawText, url: location.href, title: document.title };
    lastRect = rect;
    host.style.display = 'block';
    position(rect);
    clearTimeout(hideTimer);
    syncTheme(false);
  };

  const openMenuWithSnapshot = () => {
    trigger.hidden = false;
    toast.hidden = true;
    wrap.classList.add('open');
    menu.hidden = false;
    syncTheme(false);
    position(getSelectionRect() || lastRect || fallbackViewportRect());
  };

  trigger.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
  trigger.addEventListener('click', () => {
    if (!snapshot) return;
    const willOpen = !wrap.classList.contains('open');
    wrap.classList.toggle('open', willOpen);
    menu.hidden = !willOpen;
    if (willOpen) {
      syncTheme(false);
      position(getSelectionRect() || lastRect || fallbackViewportRect());
    } else {
      activePanel = null;
      renderPanel();
      position(getSelectionRect() || lastRect || fallbackViewportRect());
    }
  });

  menu.addEventListener('mousedown', (e) => {
    // Allow text selection inside translated/case preview boxes without losing focus
    if (!e.target.closest?.('.box-text')) e.preventDefault();
    e.stopPropagation();
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-action]');
    if (b) sendAction(b.dataset.action);
  });

  if (window.chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((d, sender, sendResponse) => {
      if (d?.type === 'HD_SELECTION_SQUARE_WAKE') {
        if (selectionAllowed) show();
        sendResponse?.({ ok: true, handled: true });
        return false;
      }

      if (d?.type === 'HD_SELECTION_COPY' && typeof d.text === 'string') {
        const text = cleanPlainText(d.text);
        const ok = fallbackCopy(text);
        sendResponse?.({ ok, ...(ok ? {} : { error: 'clipboard_unavailable' }) });
        return false;
      }

      if (d?.type === 'HD_SELECTION_ACTION_RESULT') {
        // Ignore non-context-menu broadcasts if any, to prevent duplicate status handling
        if (d.source && d.source !== 'contextMenu') {
          sendResponse?.({ ok: true });
          return false;
        }
        menu.dataset.busy = 'false';

        if (d.action === 'translate') {
          const selText = cleanPlainText(window.getSelection?.()?.toString() || '');
          if (selText) {
            snapshot = { text: selText, url: location.href, title: document.title };
          } else if (!snapshot) {
            snapshot = { text: cleanPlainText(d.text || d.translated || ''), url: location.href, title: document.title };
          }
          const translated = d.text || d.translated || '';
          const dir = detectDefaultDirection(selText);
          translateState = d.ok && translated
            ? { sl: d.sl || dir.sl, tl: d.tl || dir.tl, status: 'ready', text: translated, error: '', copied: false }
            : { sl: d.sl || dir.sl, tl: d.tl || dir.tl, status: 'error', text: '', error: d.error || 'Не удалось перевести', copied: false };
          activePanel = 'translate';
          openMenuWithSnapshot();
          renderPanel();
          sendResponse?.({ ok: true });
          return false;
        }

        const okLabels = {
          readLater: 'Сохранено в Read Later',
          note: 'Заметка создана',
          snippet: 'Сниппет сохранён',
          google: 'Открыт поиск Google',
          copy: 'Скопировано',
          askAi: 'Открыт AI-ассистент',
        };
        const msg = d.ok ? (okLabels[d.action] || 'Готово') : (d.error || 'Не удалось выполнить');
        if (wrap.classList.contains('open')) {
          setStatus(msg, d.ok ? 'ok' : 'err');
        } else {
          showToast(msg, d.ok ? 'ok' : 'err');
        }
        sendResponse?.({ ok: true });
        return false;
      }
      return false;
    });
  }

  const isRectInViewport = (rect) => Boolean(
    rect &&
    rect.bottom >= 0 &&
    rect.top <= innerHeight &&
    rect.right >= 0 &&
    rect.left <= innerWidth
  );

  const updateOnScrollOrResize = () => {
    scrollRaf = 0;
    if (!snapshot) return;
    const isOpen = wrap.classList.contains('open');
    if (!isValidSelection()) {
      if (!isOpen && toast.hidden) hide();
      return;
    }
    const rect = getSelectionRect();
    if (!rect) {
      if (!isOpen && toast.hidden) host.style.display = 'none';
      return;
    }
    if (!isOpen && toast.hidden && !isRectInViewport(rect)) {
      host.style.display = 'none';
      return;
    }
    lastRect = rect;
    anchorPos = null;
    position(rect);
  };

  const scheduleReposition = () => {
    if (!snapshot || scrollRaf) return;
    scrollRaf = requestAnimationFrame(updateOnScrollOrResize);
  };

  document.addEventListener('mousedown', (e) => {
    if (e.composedPath?.().includes(host)) return;
    hide({ preserveRect: e.button === 2 });
  }, true);
  document.addEventListener('selectionchange', () => {
    clearTimeout(hideTimer);
    if (!selectionAllowed) { hide(); return; }
    hideTimer = setTimeout(() => show(), 0);
  }, true);
  document.addEventListener('mouseup', () => { if (selectionAllowed) show(); else hide(); }, true);
  document.addEventListener('keyup', () => { if (selectionAllowed) show(); else hide(); }, true);
  addEventListener('scroll', scheduleReposition, { capture: true, passive: true });
  addEventListener('resize', scheduleReposition, { passive: true });
  addEventListener('blur', () => hide({ preserveRect: true }));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });

  hide();
})();
