// =========================================================================
// Home Desk v6.1.0 — Unified Smart Context Menu (RMB) & Shortcuts Sheet (?)
// - Card RMB: type-specific actions, Expand, Edit, Rename, Duplicate,
//   Smart Size strip (S/M/L/Wide/Auto with active state & min/max clamp),
//   Move to page, Delete (with Undo).
// - Board RMB: Add Widget at clicked grid cell, Auto-Tidy (Bento / Wide / Compact),
//   Command Palette, Edit Mode, Zen Mode, Quick Page Switcher, Settings, Shortcuts.
// - Page Tab RMB: Edit, Duplicate, Auto-Tidy, Move Left/Right, Delete.
// - Origin-aware popover animation & full keyboard navigation (↑/↓/Enter/Esc).
// =========================================================================

import { WIDGET_DEFS, EXPANDABLE_TYPES, defOf, sizeOf, getWidgetSizePresets, getActiveSizePresetKey } from './model.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const SVG = {
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2.2" fill="currentColor"/></svg>',
  dup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  tidy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="6" rx="1.3"/><rect x="13" y="3" width="8" height="10" rx="1.3"/><rect x="3" y="11" width="8" height="10" rx="1.3"/><rect x="13" y="15" width="8" height="6" rx="1.3"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  zen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/></svg>',
  kbd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14L21 3"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  moveRight: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
  moveLeft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
  unpin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>',
};



export function createSmartContextMenu(api) {
  let menuEl = null;

  function close() {
    if (menuEl) {
      document.removeEventListener('keydown', onMenuKeyDown, true);
      menuEl.remove();
      menuEl = null;
    }
  }

  function focusableButtons() {
    if (!menuEl) return [];
    return Array.from(menuEl.querySelectorAll('button:not(:disabled)'));
  }

  function onMenuKeyDown(e) {
    if (!menuEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    const btns = focusableButtons();
    if (!btns.length) return;
    const idx = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      btns[(idx + 1 + btns.length) % btns.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(idx - 1 + btns.length) % btns.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      btns[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      btns[btns.length - 1].focus();
    }
  }

  function positionMenu(el, x, y) {
    document.body.appendChild(el);
    const r = el.getBoundingClientRect();
    const pad = 10;
    const flipX = x + r.width + pad > window.innerWidth;
    const flipY = y + r.height + pad > window.innerHeight;
    const left = Math.max(pad, Math.min(flipX ? x - r.width : x, window.innerWidth - r.width - pad));
    const top = Math.max(pad, Math.min(flipY ? y - r.height : y, window.innerHeight - r.height - pad));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.transformOrigin = `${flipY ? 'bottom' : 'top'} ${flipX ? 'right' : 'left'}`;
    requestAnimationFrame(() => el.classList.add('open'));
    document.addEventListener('keydown', onMenuKeyDown, true);
  }

  function itemRow(act, icon, label, kbd = '', extraClass = '', dataAttr = '') {
    const attr = dataAttr || `data-act="${esc(act)}"`;
    return `<button type="button" class="hd-ctx-item${extraClass ? ` ${extraClass}` : ''}" role="menuitem" ${attr}>
      <span class="ctx-left"><span class="ctx-ico">${icon}</span><span class="ctx-lbl">${esc(label)}</span></span>
      ${kbd ? `<span class="ctx-k">${esc(kbd)}</span>` : ''}
    </button>`;
  }

  function openForCard(item, x, y) {
    close();
    const def = defOf(item.type);
    const [curW, curH] = sizeOf(item);
    const { cols, rows } = api.getGridBounds ? api.getGridBounds() : { cols: 24, rows: 28 };
    const state = api.getState();
    const otherPages = (state.pages || []).filter((p) => p.id !== state.activePageId);

    const el = document.createElement('div');
    el.className = 'hd-ctx-menu';
    el.setAttribute('role', 'menu');

    const isPinned = item.gridPinned === true;
    let html = `
      <div class="hd-ctx-head">
        <span class="ctx-head-title">${esc(item.label || def.name)}</span>
        <span class="ctx-head-meta">${isPinned ? 'Закреплён · ' : ''}${curW}×${curH}</span>
      </div>`;

    // Type-specific smart actions
    if (item.type === 'shortcut') {
      if (item.url) {
        html += itemRow('open-url', SVG.ext, 'Открыть в новой вкладке');
        html += itemRow('copy-url', SVG.copy, 'Копировать ссылку');
      }
      html += itemRow('shortcut-catalog', SVG.catalog, 'Каталог сайтов…');
      html += `<div class="hd-ctx-sep"></div>`;
    } else if (item.type === 'minifolder') {
      html += itemRow('folder-catalog', SVG.catalog, 'Добавить из каталога…');
      html += itemRow('folder-add', SVG.plus, 'Добавить свою ссылку…');
      const curIcoSz = ['auto', 's', 'm', 'l', 'xl'].includes(item.iconSize) ? item.iconSize : 'auto';
      const icoOpts = [
        { k: 'auto', l: 'Авто' },
        { k: 's', l: 'S' },
        { k: 'm', l: 'M' },
        { k: 'l', l: 'L' },
        { k: 'xl', l: 'XL' },
      ];
      html += `<div class="hd-ctx-sep"></div>`;
      html += `<div class="hd-ctx-sublabel">Иконки папки</div>`;
      html += `<div class="hd-ctx-sizes" style="--sz-fixed:5" role="group" aria-label="Размер иконок">` +
        icoOpts.map((o) => `<button type="button" class="hd-ctx-sz${curIcoSz === o.k ? ' active' : ''}" data-mf-ico="${o.k}" aria-pressed="${curIcoSz === o.k ? 'true' : 'false'}">${o.l}</button>`).join('') +
        `</div>`;
      html += itemRow('folder-toggle-labels', SVG.edit, item.hideLabels ? 'Показать подписи' : 'Скрыть подписи');
      html += `<div class="hd-ctx-sep"></div>`;
    }

    if (EXPANDABLE_TYPES.has(item.type)) {
      html += itemRow('expand', SVG.expand, 'Развернуть на весь экран');
    }
    html += itemRow('toggle-pin', isPinned ? SVG.unpin : SVG.pin, isPinned ? 'Открепить виджет' : 'Закрепить виджет', '', isPinned ? 'is-pinned-act' : '');
    html += itemRow('edit-item', SVG.sliders, 'Настроить виджет');
    html += itemRow('rename-item', SVG.edit, 'Переименовать…');
    html += itemRow('dup', SVG.dup, 'Дублировать');

    // Smart Size Strip: unique per-widget presets + mutually exclusive Auto (strictly <=1 active)
    const sizeOpts = getWidgetSizePresets(item.type, cols, rows);
    const activeSzKey = getActiveSizePresetKey(item, sizeOpts);
    const fixedCount = Math.max(1, sizeOpts.length - 1);
    html += `<div class="hd-ctx-sep"></div>`;
    html += `<div class="hd-ctx-sublabel">Размер сетки</div>`;
    html += `<div class="hd-ctx-sizes" style="--sz-fixed:${fixedCount}" role="group" aria-label="Быстрый размер">`;
    for (const opt of sizeOpts) {
      const [cw, ch] = opt.span;
      const isCur = activeSzKey === opt.key;
      const titleText = isPinned
        ? 'Сначала открепите виджет'
        : (opt.key === 'auto' ? `По умолчанию: ${cw}×${ch}` : `${opt.label}: ${cw}×${ch}`);
      html += `<button type="button" class="hd-ctx-sz${opt.key === 'auto' ? ' is-auto' : ''}${isCur ? ' active' : ''}" data-sz="${opt.key}" aria-pressed="${isCur ? 'true' : 'false'}" title="${titleText}"${isPinned ? ' disabled' : ''}>${opt.label}</button>`;
    }
    html += `</div>`;

    if (otherPages.length) {
      html += `<div class="hd-ctx-sep"></div>`;
      html += `<div class="hd-ctx-sublabel">Перенести на страницу</div>`;
      html += `<div class="hd-ctx-pages-list">`;
      otherPages.slice(0, 5).forEach((p) => {
        html += `<button type="button" class="hd-ctx-item is-compact" role="menuitem" data-move="${esc(p.id)}">
          <span class="ctx-left"><span class="ctx-emoji">${esc(p.icon || '🏠')}</span><span class="ctx-lbl">${esc(p.name)}</span></span>
          <span class="ctx-k">→</span>
        </button>`;
      });
      html += `</div>`;
    }

    html += `<div class="hd-ctx-sep"></div>`;
    html += itemRow('delete', SVG.trash, 'Удалить виджет', 'Del', 'danger');

    el.innerHTML = html;
    menuEl = el;
    positionMenu(el, x, y);

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      const sz = btn.dataset.sz;
      const mfIco = btn.dataset.mfIco;
      const movePid = btn.dataset.move;
      close();
      if (act === 'open-url' && item.url) window.open(item.url, '_blank', 'noopener');
      else if (act === 'copy-url' && item.url) {
        navigator.clipboard?.writeText(item.url).then(() => api.toast('Ссылка скопирована'));
      }
      else if (act === 'shortcut-catalog') api.openShortcutCatalog?.(item);
      else if (act === 'folder-catalog') api.openFolderCatalog?.(item);
      else if (act === 'folder-add') api.addFolderBookmark?.(item);
      else if (act === 'folder-toggle-labels') api.setFolderLayout?.(item, { hideLabels: !item.hideLabels });
      else if (mfIco) api.setFolderLayout?.(item, { iconSize: mfIco });
      else if (act === 'expand') api.expandItem(item.id);
      else if (act === 'toggle-pin') api.togglePinItem?.(item);
      else if (act === 'edit-item') api.editItem(item);
      else if (act === 'rename-item') api.renameItem?.(item);
      else if (act === 'dup') api.duplicateItem(item);
      else if (act === 'delete') api.deleteItem(item);
      else if (sz) api.quickResizeItem(item, sz);
      else if (movePid) api.moveItemToPage(item, movePid);
    });
  }

  function openForBoard(x, y, cellPos = null) {
    close();
    const state = api.getState();
    const pages = state.pages || [];
    const curPage = pages.find((p) => p.id === state.activePageId);

    const el = document.createElement('div');
    el.className = 'hd-ctx-menu';
    el.setAttribute('role', 'menu');

    let html = `
      <div class="hd-ctx-head">
        <span class="ctx-head-title">${esc(curPage?.name || 'Рабочий стол')}</span>
        ${cellPos ? `<span class="ctx-head-meta">${cellPos[0] + 1}:${cellPos[1] + 1}</span>` : ''}
      </div>`;

    const hk = (id, fallback = '') => (api.getHotkeyLabel ? api.getHotkeyLabel(id) : fallback);
    html += itemRow('add-here', SVG.plus, cellPos ? 'Добавить виджет сюда' : 'Добавить виджет', hk('addWidget', 'N'));
    html += itemRow('cmdk', SVG.search, 'Командная палитра', hk('commandPalette', 'Ctrl+K'));
    html += `<div class="hd-ctx-sep"></div>`;
    html += `<div class="hd-ctx-sublabel">Авто-выравнивание сетки</div>`;
    const activeTidy = api.getTidyMode ? api.getTidyMode() : 'bento';
    const tidyOpts = [
      { id: 'bento', label: 'Bento', title: 'Идеальная Bento-сетка без пустых дырок (T)' },
      { id: 'wide', label: 'Во всю', title: 'Bento-полосы во всю ширину экрана' },
      { id: 'compact', label: 'Сжать', title: 'Убрать зазоры, сохранив текущие размеры' },
    ];
    html += `<div class="hd-ctx-modes" role="group" aria-label="Режимы Auto-Tidy">` +
      tidyOpts.map((m) => `<button type="button" class="hd-ctx-mode${activeTidy === m.id ? ' active' : ''}" aria-pressed="${activeTidy === m.id}" data-tidy="${m.id}" title="${m.title}">${m.label}</button>`).join('') +
      `</div>`;
    html += `<div class="hd-ctx-sep"></div>`;
    html += itemRow('edit', SVG.grid, api.isEditing() ? 'Завершить правку сетки' : 'Режим правки сетки', hk('editGrid', 'E'));
    html += itemRow('zen', SVG.zen, 'Режим фокуса', hk('focusMode', 'F'));

    if (pages.length > 1) {
      html += `<div class="hd-ctx-sep"></div>`;
      html += `<div class="hd-ctx-sublabel">Навигация по страницам</div>`;
      html += `<div class="hd-ctx-page-pills">`;
      pages.slice(0, 9).forEach((p, idx) => {
        const isAct = p.id === state.activePageId;
        html += `<button type="button" class="hd-ctx-page-pill${isAct ? ' active' : ''}" data-switch-page="${esc(p.id)}" title="${esc(p.name)} (${idx + 1})">
          <span>${esc(p.icon || '🏠')}</span><span class="pill-name">${esc(p.name)}</span>
        </button>`;
      });
      html += `</div>`;
    }

    html += `<div class="hd-ctx-sep"></div>`;
    html += itemRow('shortcuts', SVG.kbd, 'Горячие клавиши', hk('shortcutsHelp', '?'));
    html += itemRow('settings', SVG.sliders, 'Настройки');

    el.innerHTML = html;
    menuEl = el;
    positionMenu(el, x, y);

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      const tidyMode = btn.dataset.tidy;
      const switchPid = btn.dataset.switchPage;
      close();
      if (act === 'add-here') api.openWidgetPicker(cellPos);
      else if (act === 'cmdk') api.openCommandPalette();
      else if (tidyMode) api.autoTidy(tidyMode);
      else if (act === 'edit') api.toggleEdit();
      else if (act === 'zen') api.toggleZen();
      else if (switchPid) api.switchPage(switchPid);
      else if (act === 'shortcuts') api.openShortcutsHelp();
      else if (act === 'settings') api.openSettings();
    });
  }

  function openForPage(page, x, y) {
    close();
    const state = api.getState();
    const pages = state.pages || [];
    const idx = pages.findIndex((p) => p.id === page.id);
    const count = (page.items || []).length;

    const el = document.createElement('div');
    el.className = 'hd-ctx-menu';
    el.setAttribute('role', 'menu');

    let html = `
      <div class="hd-ctx-head">
        <span class="ctx-head-title">${esc(page.icon || '🏠')} ${esc(page.name)}</span>
        <span class="ctx-head-meta">${count} видж.</span>
      </div>`;

    html += itemRow('edit-page', SVG.edit, 'Настроить страницу…');
    html += itemRow('dup-page', SVG.dup, 'Дублировать страницу');
    if (count > 0) {
      html += itemRow('tidy-page', SVG.tidy, 'Выровнять виджеты (Bento)', api.getHotkeyLabel ? api.getHotkeyLabel('autoTidy') : 'T');
    }
    if (pages.length > 1) {
      html += `<div class="hd-ctx-sep"></div>`;
      if (idx > 0) html += itemRow('move-left', SVG.moveLeft, 'Сдвинуть влево');
      if (idx >= 0 && idx < pages.length - 1) html += itemRow('move-right', SVG.moveRight, 'Сдвинуть вправо');
    }
    html += `<div class="hd-ctx-sep"></div>`;
    html += itemRow('del-page', SVG.trash, 'Удалить страницу', '', 'danger');

    el.innerHTML = html;
    menuEl = el;
    positionMenu(el, x, y);

    el.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.act;
      close();
      if (act === 'edit-page') api.openPageModal?.(page);
      else if (act === 'dup-page') api.duplicatePage?.(page);
      else if (act === 'tidy-page') {
        if (state.activePageId !== page.id) api.switchPage(page.id);
        api.autoTidy('bento');
      }
      else if (act === 'move-left') api.reorderPage?.(page.id, -1);
      else if (act === 'move-right') api.reorderPage?.(page.id, 1);
      else if (act === 'del-page') api.deletePage?.(page);
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (menuEl && !menuEl.contains(e.target)) close();
  }, true);
  window.addEventListener('resize', close);
  window.addEventListener('scroll', close, true);

  return { openForCard, openForBoard, openForPage, close };
}

export function openShortcutsModal(opts = {}) {
  const existing = document.querySelector('.hd-shortcuts-back');
  if (existing) { existing.remove(); return; }

  const enabled = opts.hotkeysEnabled !== false;
  const lblOf = (id, fallback) => {
    if (typeof opts.getLabel === 'function') return opts.getLabel(id) || '—';
    return fallback;
  };
  const prevNext = [lblOf('prevPage', '['), lblOf('nextPage', ']')].filter((v) => v && v !== '—').join(' / ') || '—';
  const undoRedo = [lblOf('undo', 'Ctrl+Z'), lblOf('redo', 'Ctrl+Y')].filter((v) => v && v !== '—').join(' / ') || '—';

  const rows = [
    ['Быстрый поиск поверх сайтов', opts.chromeShortcut || 'Alt+T'],
    ['Командная палитра', lblOf('commandPalette', 'Ctrl+K')],
    ['Авто-выравнивание сетки', lblOf('autoTidy', 'T')],
    ['Режим фокуса', lblOf('focusMode', 'F')],
    ['Добавить виджет', lblOf('addWidget', 'N')],
    ['Режим правки сетки', lblOf('editGrid', 'E')],
    ['Фокус на поиске', lblOf('focusSearch', '/')],
    ['Страница по номеру', '1 – 9'],
    ['Пред. / След. страница', `${prevNext} · Alt+←/→`],
    ['Отменить / Повторить', undoRedo],
    ['Умное меню (доска/виджет/вкладка)', 'ПКМ'],
    ['Шпаргалка клавиш', lblOf('shortcutsHelp', '?')],
    ['Закрыть окно / режим', 'Esc'],
  ];

  const back = document.createElement('div');
  back.className = 'dialog-back hd-shortcuts-back';
  back.innerHTML = `
    <div class="dialog" style="width:min(560px,92vw)" role="dialog" aria-modal="true" aria-label="Горячие клавиши">
      <div class="dialog-head">
        <div class="dialog-head-left">
          <h3>Горячие клавиши Home Desk</h3>
          ${!enabled ? '<span class="hk-disabled-pill">Отключены</span>' : ''}
        </div>
        <button type="button" class="mp-close dialog-x" aria-label="Закрыть">✕</button>
      </div>
      <div class="dialog-body">
        <div class="kbd-modal-grid${!enabled ? ' is-disabled' : ''}">
          ${rows.map(([lbl, key]) => `<div class="kbd-modal-row"><span>${esc(lbl)}</span><kbd>${esc(key)}</kbd></div>`).join('')}
        </div>
        ${typeof opts.openSettings === 'function' ? `
          <div class="kbd-modal-foot">
            <button type="button" class="ghost kbd-modal-config">Настроить клавиши…</button>
          </div>` : ''}
      </div>
    </div>`;

  const closeModal = () => {
    document.removeEventListener('keydown', onEsc, true);
    back.remove();
  };
  const onEsc = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeModal(); }
  };
  document.addEventListener('keydown', onEsc, true);
  back.querySelector('.dialog-x').addEventListener('click', closeModal);
  back.querySelector('.kbd-modal-config')?.addEventListener('click', () => {
    closeModal();
    opts.openSettings();
  });
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeModal(); });
  document.body.appendChild(back);
}
