// =========================================================================
// Home Desk v6.0.0 — Command Palette (Ctrl+K / ⌘K)
// Instant Spotlight/Raycast launcher:
//   • Live math evaluator (245*18, (1200+340)/4, 15% of 4800) -> Enter to copy
//   • Open browser tabs switcher (chrome.tabs.query)
//   • Pages, Shortcuts, Todo/Kanban tasks (toggleable!), Snippets (1-click copy)
//   • Add any widget, Instant Theme & Style switcher, Zen Mode, Auto-Tidy
//   • Direct URL jump or web search fallback
// =========================================================================

import { THEMES, WIDGETS, WIDGET_DEFS, EXPANDABLE_TYPES } from './model.js';

function pluralWidgets(n) {
  const m100 = n % 100;
  const m10 = n % 10;
  if (m100 >= 11 && m100 <= 19) return 'виджетов';
  if (m10 === 1) return 'виджет';
  if (m10 >= 2 && m10 <= 4) return 'виджета';
  return 'виджетов';
}

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const ICONS = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
  tab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  widget: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="16" y2="12"/><line x1="8" y1="16" x2="10" y2="16"/><line x1="14" y1="16" x2="16" y2="16"/></svg>',
  page: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
};

const CATS = [
  { id: 'all', label: 'Всё' },
  { id: 'actions', label: 'Действия' },
  { id: 'tabs', label: 'Вкладки' },
  { id: 'links', label: 'Ссылки' },
  { id: 'tasks', label: 'Задачи' },
  { id: 'widgets', label: 'Виджеты' },
  { id: 'themes', label: 'Темы' },
];

// Safe pure-JS recursive-descent math parser (zero eval/Function, MV3 CSP safe)
function tryEvalMath(raw) {
  let s = raw.trim().replace(/,/g, '.').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-');
  // Support "15% of 4800" or "15% от 4800"
  const pctMatch = s.match(/^(-?\d+(?:\.\d+)?)\s*%\s*(?:of|от)\s*(-?\d+(?:\.\d+)?)$/i);
  if (pctMatch) {
    const val = (parseFloat(pctMatch[1]) / 100) * parseFloat(pctMatch[2]);
    return Number.isFinite(val) ? formatNum(val) : null;
  }
  if (!/[+\-*/^%]/.test(s) || !/^[\d.+\-*/^%()\s]+$/.test(s)) return null;
  const tokens = s.match(/\d+(?:\.\d+)?|[+\-*/^%()]/g);
  if (!tokens || tokens.length < 3) return null;
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = next();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseTerm() {
    let left = parsePow();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = next();
      const right = parsePow();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = right === 0 ? NaN : left % right;
    }
    return left;
  }
  function parsePow() {
    let base = parseUnary();
    if (peek() === '^') {
      next();
      const exp = parsePow();
      base = Math.pow(base, exp);
    }
    return base;
  }
  function parseUnary() {
    if (peek() === '+') { next(); return parseUnary(); }
    if (peek() === '-') { next(); return -parseUnary(); }
    if (peek() === '(') {
      next();
      const v = parseExpr();
      if (peek() !== ')') return NaN;
      next();
      return v;
    }
    const tok = next();
    if (tok == null || !/^\d/.test(tok)) return NaN;
    return parseFloat(tok);
  }
  try {
    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return formatNum(res);
  } catch (_) {
    return null;
  }
}

function formatNum(n) {
  const rounded = Math.round(n * 1e8) / 1e8;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function looksLikeUrl(q) {
  const s = q.trim();
  if (!s || /\s/.test(s)) return false;
  return /^https?:\/\//i.test(s) || /^[a-z0-9-]+(\.[a-z]{2,})(\/.*)?$/i.test(s);
}

export function createCommandPalette(api) {
  let backdrop = null;
  let openTabsCache = [];

  function close() {
    if (!backdrop) return;
    const el = backdrop;
    backdrop = null;
    el.classList.remove('open');
    setTimeout(() => el.remove(), 150);
  }

  function isOpen() {
    return Boolean(backdrop);
  }

  async function fetchOpenTabs() {
    if (typeof chrome === 'undefined' || !chrome.tabs || typeof chrome.tabs.query !== 'function') {
      return [];
    }
    try {
      const tabs = await chrome.tabs.query({});
      return (tabs || []).filter((t) => t.url && !t.url.startsWith('chrome://newtab'));
    } catch (_) {
      return [];
    }
  }

  function buildCatalog() {
    const state = api.getState();
    const items = [];

    const hk = (id, fallback = '') => (api.getHotkeyLabel ? api.getHotkeyLabel(id) : fallback);

    // 1. Core Actions
    items.push(
      {
        id: 'act-zen', cat: 'actions', group: 'Действия', icon: ICONS.bolt,
        title: api.isZen() ? 'Выйти из режима фокуса' : 'Включить режим фокуса',
        sub: 'Чистый экран с часами, целью дня и таймером', meta: hk('focusMode', 'F'),
        run: () => api.toggleZen(),
      },
      {
        id: 'act-tidy', cat: 'actions', group: 'Действия', icon: ICONS.widget,
        title: 'Выровнять сетку красиво (Bento)',
        sub: 'Сбалансированная Bento-раскладка с выравниванием высот', meta: hk('autoTidy', 'T'),
        run: () => api.autoTidy('bento'),
      },
      {
        id: 'act-tidy-wide', cat: 'actions', group: 'Действия', icon: ICONS.widget,
        title: 'Выровнять сетку во всю ширину',
        sub: 'Распределить виджеты от края до края экрана', meta: 'Wide',
        run: () => api.autoTidy('wide'),
      },
      {
        id: 'act-tidy-compact', cat: 'actions', group: 'Действия', icon: ICONS.widget,
        title: 'Сжать сетку без перестановки',
        sub: 'Убрать пустые зазоры, сохранив порядок виджетов', meta: 'Compact',
        run: () => api.autoTidy('compact'),
      },
      {
        id: 'act-edit', cat: 'actions', group: 'Действия', icon: ICONS.widget,
        title: api.isEditing() ? 'Выйти из режима редактирования сетки' : 'Режим редактирования сетки',
        sub: 'Перетаскивание и изменение размеров виджетов', meta: hk('editGrid', 'E'),
        run: () => api.toggleEdit(),
      },
      {
        id: 'act-picker', cat: 'actions', group: 'Действия', icon: ICONS.widget,
        title: 'Открыть каталог виджетов',
        sub: `${WIDGETS.length} ${pluralWidgets(WIDGETS.length)} с живым превью`, meta: hk('addWidget', 'N'),
        run: () => api.openWidgetPicker(),
      },
      {
        id: 'act-settings', cat: 'actions', group: 'Действия', icon: ICONS.palette,
        title: 'Открыть настройки Home Desk',
        sub: 'Внешний вид, поиск и сеть, клавиши, система', meta: '⚙',
        run: () => api.openSettings(),
      },
      {
        id: 'act-newpage', cat: 'actions', group: 'Действия', icon: ICONS.page,
        title: 'Создать новую страницу',
        sub: 'Выбрать шаблон или пустую доску', meta: '+',
        run: () => api.openNewPage(),
      },
      {
        id: 'act-shortcuts', cat: 'actions', group: 'Действия', icon: ICONS.bolt,
        title: 'Шпаргалка по горячим клавишам',
        sub: 'Все сочетания клавиш Home Desk', meta: hk('shortcutsHelp', '?'),
        run: () => api.openShortcutsHelp(),
      },
      {
        id: 'act-pin-screenshot', cat: 'actions', group: 'Действия', icon: ICONS.copy,
        title: 'Закрепить скриншот (Pin Screenshot)',
        sub: 'Выделить область экрана и закрепить поверх страницы', meta: 'Alt+S',
        run: () => {
          if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
            setTimeout(() => {
              chrome.runtime.sendMessage({ type: 'HD_PIN_TRIGGER' }).catch(() => {});
            }, 180);
          }
        },
      },
    );

    // 2. Pages
    (state.pages || []).forEach((p, idx) => {
      items.push({
        id: `page-${p.id}`, cat: 'actions', group: 'Страницы', icon: esc(p.icon || '🏠'),
        title: p.name || `Страница ${idx + 1}`,
        sub: `${(p.items || []).length} видж.${p.id === state.activePageId ? ' · текущая' : ''}`,
        meta: idx < 9 ? `${idx + 1}` : 'Page',
        run: () => api.switchPage(p.id),
      });
    });

    // 3. Open Browser Tabs
    openTabsCache.forEach((t) => {
      let host = '';
      try { host = new URL(t.url).hostname.replace(/^www\./, ''); } catch (_) {}
      const ico = t.favIconUrl
        ? `<img src="${esc(t.favIconUrl)}" alt="" onerror="this.remove()">`
        : ICONS.tab;
      items.push({
        id: `tab-${t.id}`, cat: 'tabs', group: 'Открытые вкладки', icon: ico,
        title: t.title || host || t.url,
        sub: host || t.url,
        meta: t.active ? 'Активна' : 'Tab',
        run: () => {
          if (chrome.tabs?.update) chrome.tabs.update(t.id, { active: true });
          if (chrome.windows?.update && t.windowId != null) chrome.windows.update(t.windowId, { focused: true });
        },
      });
    });

    // 4. Shortcuts, Links, Tasks, Snippets, Notes across all pages
    (state.pages || []).forEach((p) => {
      (p.items || []).forEach((it) => {
        if (it.type === 'shortcut' && it.url) {
          items.push({
            id: `sc-${it.id}`, cat: 'links', group: 'Ссылки и ярлыки', icon: ICONS.link,
            title: it.label || it.url,
            sub: `${p.name} · ${it.url.replace(/^https?:\/\//, '')}`,
            meta: 'Открыть',
            run: () => window.open(it.url, '_self'),
          });
        }
        if (it.type === 'minifolder' && Array.isArray(it.bookmarks)) {
          it.bookmarks.forEach((bm, bi) => {
            if (!bm.url) return;
            items.push({
              id: `bm-${it.id}-${bi}`, cat: 'links', group: 'Ссылки и ярлыки', icon: ICONS.link,
              title: bm.label || bm.url,
              sub: `${it.label || 'Быстрые ссылки'} · ${bm.url.replace(/^https?:\/\//, '')}`,
              meta: 'Открыть',
              run: () => window.open(bm.url, '_self'),
            });
          });
        }
        if (it.type === 'todo' && Array.isArray(it.todos)) {
          it.todos.forEach((td) => {
            items.push({
              id: `td-${it.id}-${td.id || td.text}`, cat: 'tasks', group: 'Задачи', icon: ICONS.check,
              title: `${td.done ? '✓ ' : ''}${td.text || ''}`,
              sub: `${p.name} · ${td.done ? 'Выполнено (нажми чтобы вернуть)' : 'Нажми чтобы отметить выполненной'}`,
              meta: td.done ? 'Готово' : 'Todo',
              run: () => api.toggleTodoTask(p.id, it.id, td),
            });
          });
        }
        if (it.type === 'snippets' && Array.isArray(it.snippets)) {
          it.snippets.forEach((sn, si) => {
            items.push({
              id: `sn-${it.id}-${si}`, cat: 'actions', group: 'Сниппеты', icon: ICONS.copy,
              title: sn.title || (sn.body || '').slice(0, 48),
              sub: (sn.body || '').slice(0, 80),
              meta: 'Копировать',
              run: () => {
                navigator.clipboard?.writeText(sn.body || '').catch(() => {});
                api.toast(`Скопировано: ${sn.title || 'сниппет'}`);
              },
            });
          });
        }
        if (it.type === 'note' && it.text) {
          const firstLine = it.text.split('\n')[0].trim() || 'Заметка';
          items.push({
            id: `note-${it.id}`, cat: 'tasks', group: 'Заметки', icon: ICONS.page,
            title: firstLine.slice(0, 64),
            sub: `${p.name} · открыть на весь экран`,
            meta: 'Note',
            run: () => {
              api.switchPage(p.id);
              if (EXPANDABLE_TYPES.has('note')) api.expandItem(it.id);
            },
          });
        }
      });
    });

    // 5. All 26 Widgets (quick add)
    Object.entries(WIDGET_DEFS).forEach(([type, def]) => {
      items.push({
        id: `add-${type}`, cat: 'widgets', group: 'Добавить виджет', icon: ICONS.widget,
        title: `+ ${def.name}`,
        sub: def.desc || '',
        meta: 'Виджет',
        run: () => api.addWidget(type),
      });
    });

    // 6. All Themes & Styles
    Object.values(THEMES).forEach((theme) => {
      (theme.styles || []).forEach((st) => {
        items.push({
          id: `theme-${theme.id}-${st.id}`, cat: 'themes', group: 'Темы оформления', icon: ICONS.palette,
          title: `${theme.name} · ${st.label}`,
          sub: st.desc || theme.tagline || '',
          meta: st.toneLabel || 'Тема',
          run: () => api.setThemeStyle(theme.id, st.id),
        });
      });
    });

    return items;
  }

  async function open(initialQuery = '') {
    if (backdrop) {
      close();
      return;
    }
    openTabsCache = await fetchOpenTabs();
    const allItems = buildCatalog();

    const back = document.createElement('div');
    back.className = 'cmdk-backdrop';
    back.innerHTML = `
      <div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="Командная палитра">
        <div class="cmdk-head">
          <span class="cmdk-search-ico">${ICONS.search}</span>
          <input type="text" class="cmdk-input" placeholder="Поиск команд, вкладок, ссылок, задач или 245*18…" autocomplete="off" spellcheck="false">
          <button type="button" class="cmdk-esc">Esc</button>
        </div>
        <div class="cmdk-cats" role="tablist">
          ${CATS.map((c, i) => `<button type="button" class="cmdk-cat${i === 0 ? ' active' : ''}" data-cat="${c.id}">${c.label}</button>`).join('')}
        </div>
        <div class="cmdk-list" role="listbox"></div>
        <div class="cmdk-foot">
          <div class="cmdk-hints">
            <span><kbd>↑</kbd><kbd>↓</kbd> выбор</span>
            <span><kbd>Enter</kbd> выполнить</span>
            <span><kbd>Tab</kbd> фильтр</span>
          </div>
          <span class="cmdk-count"></span>
        </div>
      </div>`;

    document.body.appendChild(back);
    backdrop = back;

    const inp = back.querySelector('.cmdk-input');
    const listEl = back.querySelector('.cmdk-list');
    const countEl = back.querySelector('.cmdk-count');
    const catBtns = [...back.querySelectorAll('.cmdk-cat')];

    let activeCat = 'all';
    let filtered = [];
    let selectedIdx = 0;

    function computeFiltered() {
      const q = inp.value.trim();
      const ql = q.toLowerCase();
      const out = [];

      // Live math evaluator row
      if (q) {
        const calcRes = tryEvalMath(q);
        if (calcRes !== null) {
          out.push({
            id: 'live-calc',
            cat: 'all',
            group: 'Калькулятор',
            icon: ICONS.calc,
            title: `= ${calcRes}`,
            sub: `${q} · нажми Enter чтобы скопировать результат`,
            meta: 'Копировать',
            isCalc: true,
            run: () => {
              navigator.clipboard?.writeText(calcRes).catch(() => {});
              api.toast(`Скопировано: ${calcRes}`);
            },
          });
        }
      }

      const pool = activeCat === 'all' ? allItems : allItems.filter((it) => it.cat === activeCat);
      if (!ql) {
        // Curated top items when query is empty
        if (activeCat === 'all') {
          out.push(...pool.filter((it) => it.cat === 'actions').slice(0, 8));
          out.push(...pool.filter((it) => it.cat === 'tabs').slice(0, 5));
          out.push(...pool.filter((it) => it.cat === 'themes').slice(0, 4));
        } else {
          out.push(...pool.slice(0, 30));
        }
      } else {
        const scored = [];
        for (const it of pool) {
          const t = (it.title || '').toLowerCase();
          const s = (it.sub || '').toLowerCase();
          const g = (it.group || '').toLowerCase();
          let score = 0;
          if (t === ql) score = 100;
          else if (t.startsWith(ql)) score = 70;
          else if (t.includes(ql)) score = 45;
          else if (s.includes(ql)) score = 25;
          else if (g.includes(ql)) score = 15;
          if (score > 0) scored.push({ it, score });
        }
        scored.sort((a, b) => b.score - a.score);
        out.push(...scored.slice(0, 28).map((x) => x.it));
      }

      // Direct URL or Web Search fallback at bottom when typing
      if (q) {
        if (looksLikeUrl(q)) {
          const target = /^https?:\/\//i.test(q) ? q : `https://${q}`;
          out.push({
            id: 'direct-url',
            cat: 'all',
            group: 'Интернет',
            icon: ICONS.link,
            title: `Открыть ${q}`,
            sub: target,
            meta: 'URL',
            run: () => window.open(target, '_self'),
          });
        } else {
          out.push({
            id: 'web-search',
            cat: 'all',
            group: 'Интернет',
            icon: ICONS.search,
            title: `Искать «${q}» в Google`,
            sub: 'Открыть результаты поиска в текущей вкладке',
            meta: 'Web',
            run: () => window.open(`https://www.google.com/search?q=${encodeURIComponent(q)}`, '_self'),
          });
        }
      }

      return out;
    }

    function renderList() {
      filtered = computeFiltered();
      if (selectedIdx >= filtered.length) selectedIdx = Math.max(0, filtered.length - 1);
      countEl.textContent = `${filtered.length} поз.`;

      if (!filtered.length) {
        listEl.innerHTML = '<div class="cmdk-empty">Ничего не найдено</div>';
        return;
      }

      let html = '';
      let lastGroup = '';
      filtered.forEach((it, idx) => {
        if (it.group !== lastGroup) {
          lastGroup = it.group;
          html += `<div class="cmdk-group-lbl">${esc(it.group)}</div>`;
        }
        html += `
          <button type="button" role="option" class="cmdk-item${idx === selectedIdx ? ' selected' : ''}${it.isCalc ? ' is-calc' : ''}" data-idx="${idx}" aria-selected="${idx === selectedIdx}">
            <span class="cmdk-item-ico">${it.icon}</span>
            <span class="cmdk-item-main">
              <span class="cmdk-item-title">${esc(it.title)}</span>
              ${it.sub ? `<span class="cmdk-item-sub">${esc(it.sub)}</span>` : ''}
            </span>
            ${it.meta ? `<span class="cmdk-item-meta">${esc(it.meta)}</span>` : ''}
          </button>`;
      });
      listEl.innerHTML = html;

      listEl.querySelectorAll('.cmdk-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.idx);
          exec(i);
        });
      });
      scrollSelectedIntoView();
    }

    function scrollSelectedIntoView() {
      const sel = listEl.querySelector('.cmdk-item.selected');
      if (sel) sel.scrollIntoView({ block: 'nearest' });
    }

    function exec(idx) {
      const item = filtered[idx];
      if (!item) return;
      close();
      try { item.run(); } catch (_) {}
    }

    catBtns.forEach((b) => {
      b.addEventListener('click', () => {
        activeCat = b.dataset.cat;
        catBtns.forEach((x) => x.classList.toggle('active', x === b));
        selectedIdx = 0;
        renderList();
        inp.focus();
      });
    });

    inp.addEventListener('input', () => {
      selectedIdx = 0;
      renderList();
    });

    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (filtered.length) {
          selectedIdx = (selectedIdx + 1) % filtered.length;
          renderList();
        }
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (filtered.length) {
          selectedIdx = (selectedIdx - 1 + filtered.length) % filtered.length;
          renderList();
        }
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        exec(selectedIdx);
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        const curIdx = CATS.findIndex((c) => c.id === activeCat);
        const nextIdx = (curIdx + (e.shiftKey ? -1 : 1) + CATS.length) % CATS.length;
        activeCat = CATS[nextIdx].id;
        catBtns.forEach((x) => x.classList.toggle('active', x.dataset.cat === activeCat));
        selectedIdx = 0;
        renderList();
      }
    });

    back.querySelector('.cmdk-esc').addEventListener('click', close);
    back.addEventListener('pointerdown', (e) => {
      if (e.target === back) close();
    });

    if (initialQuery) inp.value = initialQuery;
    renderList();
    requestAnimationFrame(() => {
      back.classList.add('open');
      inp.focus();
    });
  }

  return { open, close, isOpen };
}
