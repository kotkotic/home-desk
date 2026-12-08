// ============================================================================
// Home Desk v7 — Module 04: Board Quick Keys (Alt+1..9) & Live Type-to-Filter
// 1. Hold Alt on New Tab -> crisp instant 1..9 badges on the first 9 Quick Links
//    / Shortcuts tiles; press Alt+1..9 to launch the site immediately.
// 2. Start typing anywhere on the board (when focus is not in an input) ->
//    compact floating filter pill appears, matching cards & sub-items highlight,
//    non-matching cards softly dim, Esc resets instantly.
// ============================================================================

import { isTypingTarget, matchesCombo } from './hotkeys.js';
import { defOf } from './model.js';

const SVG = {
  search:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
};

const QUICK_LINK_SELECTOR = '.card.shortcut a.shortcut[href], .card.minifolder a.minifolder-mark[href]';

function isValidLaunchHref(href) {
  if (!href || typeof href !== 'string') return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed === '#' || trimmed.startsWith('javascript:')) return false;
  return true;
}

/**
 * Collects up to 9 visible Quick Links / Shortcuts tiles in visual reading order
 * (top-to-bottom, left-to-right by bounding rect) so Alt+1..9 matches what the user sees.
 */
export function collectQuickLinkTiles(boardEl, limit = 9) {
  if (!boardEl) return [];
  const raw = Array.from(boardEl.querySelectorAll(QUICK_LINK_SELECTOR)).filter((el) => {
    const href = el.getAttribute('href');
    if (!isValidLaunchHref(href)) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  });

  raw.sort((a, b) => {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    if (Math.abs(ra.top - rb.top) > 18) return ra.top - rb.top;
    return ra.left - rb.left;
  });

  return raw.slice(0, limit);
}

/**
 * Builds a normalized lowercase searchable text blob for a widget item
 * combining model data (links, notes, tasks, kanban, snippets, habits, etc.)
 * and visible DOM text fallback.
 */
function buildCardSearchIndex(item, cardEl) {
  const parts = [];
  if (item) {
    const def = defOf(item.type);
    if (def?.name) parts.push(def.name);
    if (item.label) parts.push(item.label);
    if (item.url) parts.push(item.url);
    if (item.text) parts.push(item.text);
    if (item.city) parts.push(item.city);
    if (item.goal) parts.push(item.goal);

    if (Array.isArray(item.bookmarks)) {
      for (const b of item.bookmarks) {
        if (b?.label) parts.push(b.label);
        if (b?.url) parts.push(b.url);
      }
    }
    if (Array.isArray(item.todos)) {
      for (const t of item.todos) {
        if (t?.text) parts.push(t.text);
      }
    }
    if (Array.isArray(item.tasks)) {
      for (const tk of item.tasks) {
        if (tk?.title) parts.push(tk.title);
        if (tk?.desc) parts.push(tk.desc);
        if (tk?.tag) parts.push(tk.tag);
      }
    }
    if (Array.isArray(item.columns)) {
      for (const col of item.columns) {
        if (col?.name) parts.push(col.name);
      }
    }
    if (Array.isArray(item.snippets)) {
      for (const sn of item.snippets) {
        if (sn?.title) parts.push(sn.title);
        if (sn?.text) parts.push(sn.text);
      }
    }
    if (Array.isArray(item.habits)) {
      for (const h of item.habits) {
        if (h?.name) parts.push(h.name);
      }
    }
    if (Array.isArray(item.events)) {
      for (const ev of item.events) {
        if (ev?.title) parts.push(ev.title);
      }
    }
    if (Array.isArray(item.feeds)) {
      for (const fd of item.feeds) {
        if (fd?.name) parts.push(fd.name);
      }
    }
  }

  if (cardEl && cardEl.textContent) {
    parts.push(cardEl.textContent);
  }

  return parts.join(' ').toLowerCase();
}

/**
 * Checks if a KeyboardEvent would trigger an active single-key Home Desk hotkey
 * when the board filter is NOT yet active.
 */
function matchesActiveBoardHotkey(e, hotkeysMap) {
  if (!hotkeysMap || typeof hotkeysMap !== 'object') return false;
  if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^Digit[1-9]$/.test(e.code)) {
    return true; // 1..9 direct page switcher
  }
  for (const combo of Object.values(hotkeysMap)) {
    if (combo && matchesCombo(e, combo)) return true;
  }
  return false;
}

/**
 * Creates the unified Board Quick Keys (Alt+1..9) and Live Board Filter controller.
 *
 * @param {object} opts
 * @param {HTMLElement} opts.boardEl
 * @param {() => object} opts.getState
 * @param {() => object} [opts.getHotkeysMap]
 * @param {() => boolean} [opts.isBlocked] - true when Zen Mode, Edit Mode, Command Palette, Settings, Dialog, or Hotkey Recorder is open
 * @param {(url: string, opts?: { background?: boolean }) => void} [opts.openUrl]
 * @param {(msg: string) => void} [opts.toast]
 */
export function createBoardQuickKeys(opts = {}) {
  const boardEl = opts.boardEl || document.getElementById('board');
  const getState = typeof opts.getState === 'function' ? opts.getState : () => null;
  const getHotkeysMap = typeof opts.getHotkeysMap === 'function' ? opts.getHotkeysMap : () => ({});
  const isBlocked = typeof opts.isBlocked === 'function' ? opts.isBlocked : () => false;

  let altActive = false;
  let indexedTiles = [];
  let filterQuery = '';
  let filterPillEl = null;
  let filterInputEl = null;
  let filterCountEl = null;

  // -------------------------------------------------------------------------
  // A. Alt+1..9 Quick Links Overlay
  // -------------------------------------------------------------------------

  function clearAltBadges() {
    if (!altActive && !indexedTiles.length) return;
    altActive = false;
    document.body.classList.remove('v7-alt-mode');
    for (const tile of indexedTiles) {
      tile.removeAttribute('data-v7-qk');
      tile.querySelector(':scope > .v7-qk-badge')?.remove();
    }
    indexedTiles = [];
  }

  function showAltBadges() {
    if (!boardEl) return;
    const state = getState();
    if (state?.settings?.hotkeysEnabled === false || isBlocked()) return;

    const tiles = collectQuickLinkTiles(boardEl, 9);
    if (!tiles.length) return;

    // Clean any stale badges first
    for (const old of indexedTiles) {
      if (!tiles.includes(old)) {
        old.removeAttribute('data-v7-qk');
        old.querySelector(':scope > .v7-qk-badge')?.remove();
      }
    }

    indexedTiles = tiles;
    altActive = true;
    document.body.classList.add('v7-alt-mode');

    tiles.forEach((tile, idx) => {
      const num = String(idx + 1);
      tile.setAttribute('data-v7-qk', num);
      let badge = tile.querySelector(':scope > .v7-qk-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'v7-qk-badge';
        badge.setAttribute('aria-hidden', 'true');
        tile.appendChild(badge);
      }
      if (badge.textContent !== num) badge.textContent = num;
    });
  }

  function launchQuickLink(indexZeroBased, { background = false } = {}) {
    const tiles = indexedTiles.length ? indexedTiles : collectQuickLinkTiles(boardEl, 9);
    const tile = tiles[indexZeroBased];
    if (!tile) return false;

    const href = tile.getAttribute('href');
    if (!isValidLaunchHref(href)) return false;

    // Brief tactile press feedback on the tile
    tile.classList.add('v7-qk-firing');
    setTimeout(() => tile.classList.remove('v7-qk-firing'), 160);

    if (typeof opts.openUrl === 'function') {
      opts.openUrl(href, { background });
    } else if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
      chrome.tabs.create({ url: href, active: !background });
    } else {
      window.open(href, '_blank', 'noopener');
    }

    clearAltBadges();
    return true;
  }

  // -------------------------------------------------------------------------
  // B. Live Board Filter (Type-to-Filter)
  // -------------------------------------------------------------------------

  function ensureFilterPill() {
    if (filterPillEl && filterPillEl.isConnected) return filterPillEl;

    const pill = document.createElement('div');
    pill.id = 'v7BoardFilterPill';
    pill.className = 'v7-filter-pill';
    pill.setAttribute('role', 'search');
    pill.setAttribute('aria-label', 'Фильтр доски');
    pill.hidden = true;

    pill.innerHTML = `
      <span class="v7-filter-ico" aria-hidden="true">${SVG.search}</span>
      <input type="text" class="v7-filter-input" placeholder="Фильтр доски…" autocomplete="off" spellcheck="false" aria-label="Поиск по виджетам доски" />
      <span class="v7-filter-count" aria-live="polite"></span>
      <button type="button" class="v7-filter-clear" title="Сбросить фильтр (Esc)" aria-label="Сбросить фильтр">
        <kbd>Esc</kbd>
        <span aria-hidden="true">${SVG.close}</span>
      </button>
    `;

    filterInputEl = pill.querySelector('.v7-filter-input');
    filterCountEl = pill.querySelector('.v7-filter-count');

    filterInputEl.addEventListener('input', () => {
      setFilterQuery(filterInputEl.value, { focusInput: false });
    });

    filterInputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        clearFilter();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        activateFirstMatch();
      }
    });

    pill.querySelector('.v7-filter-clear').addEventListener('click', () => {
      clearFilter();
    });

    document.body.appendChild(pill);
    filterPillEl = pill;
    return pill;
  }

  function applyBoardFilterDOM() {
    if (!boardEl) return;
    const cards = Array.from(boardEl.querySelectorAll('.card'));
    const q = filterQuery.trim().toLowerCase();

    if (!q) {
      boardEl.classList.remove('v7-board-filtering');
      for (const card of cards) {
        card.classList.remove('v7-filter-match', 'v7-filter-dim');
        card.querySelectorAll('.v7-sub-match, .v7-sub-dim').forEach((n) => {
          n.classList.remove('v7-sub-match', 'v7-sub-dim');
        });
      }
      if (filterPillEl) filterPillEl.hidden = true;
      return;
    }

    const state = getState();
    const activePage = state?.pages?.find((p) => p.id === state.activePageId);
    const itemsById = new Map((activePage?.items || []).map((it) => [it.id, it]));
    const terms = q.split(/\s+/).filter(Boolean);

    let matchedCount = 0;
    boardEl.classList.add('v7-board-filtering');

    for (const card of cards) {
      const item = itemsById.get(card.dataset.id) || null;
      const haystack = buildCardSearchIndex(item, card);
      const isMatch = terms.every((t) => haystack.includes(t));

      card.classList.toggle('v7-filter-match', isMatch);
      card.classList.toggle('v7-filter-dim', !isMatch);
      if (isMatch) matchedCount++;

      // Granular sub-item highlight for Quick Links (minifolder) and Tasks (todo)
      if (card.classList.contains('minifolder')) {
        card.querySelectorAll('.minifolder-mark').forEach((mark) => {
          const text = `${mark.textContent || ''} ${mark.getAttribute('href') || ''}`.toLowerCase();
          const subHit = isMatch && terms.every((t) => text.includes(t));
          mark.classList.toggle('v7-sub-match', subHit);
          mark.classList.toggle('v7-sub-dim', isMatch && !subHit);
        });
      } else if (card.classList.contains('todo')) {
        card.querySelectorAll('.todo-row').forEach((row) => {
          const text = (row.textContent || '').toLowerCase();
          const subHit = isMatch && terms.every((t) => text.includes(t));
          row.classList.toggle('v7-sub-match', subHit);
          row.classList.toggle('v7-sub-dim', isMatch && !subHit);
        });
      }
    }

    const pill = ensureFilterPill();
    pill.hidden = false;
    pill.classList.toggle('is-empty', matchedCount === 0);
    if (filterInputEl && filterInputEl.value !== filterQuery) {
      filterInputEl.value = filterQuery;
    }
    if (filterCountEl) {
      filterCountEl.textContent = `${matchedCount} / ${cards.length}`;
    }
  }

  function setFilterQuery(nextQuery, { focusInput = false } = {}) {
    filterQuery = String(nextQuery || '');
    applyBoardFilterDOM();
    if (focusInput && filterInputEl && filterQuery) {
      filterInputEl.focus({ preventScroll: true });
      const len = filterInputEl.value.length;
      filterInputEl.setSelectionRange(len, len);
    }
  }

  function clearFilter() {
    if (!filterQuery && (!filterPillEl || filterPillEl.hidden)) return false;
    filterQuery = '';
    if (filterInputEl) {
      filterInputEl.value = '';
      if (document.activeElement === filterInputEl) filterInputEl.blur();
    }
    applyBoardFilterDOM();
    return true;
  }

  function activateFirstMatch() {
    if (!boardEl || !filterQuery.trim()) return;
    const subLink = boardEl.querySelector('.card.v7-filter-match a.v7-sub-match[href]');
    const cardLink = boardEl.querySelector('.card.v7-filter-match a.shortcut[href], .card.v7-filter-match a.minifolder-mark[href]');
    const targetLink = subLink || cardLink;
    if (targetLink && isValidLaunchHref(targetLink.getAttribute('href'))) {
      window.open(targetLink.getAttribute('href'), '_blank', 'noopener');
      clearFilter();
      return;
    }
    const firstCard = boardEl.querySelector('.card.v7-filter-match');
    if (firstCard) {
      firstCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // -------------------------------------------------------------------------
  // C. Global Keyboard & Lifecycle Listeners (Capture Phase for Zero Lag)
  // -------------------------------------------------------------------------

  function onKeyDown(e) {
    const state = getState();
    const blocked = isBlocked();

    // 1. Escape always clears active board filter first
    if (e.key === 'Escape' && filterQuery) {
      e.preventDefault();
      e.stopPropagation();
      clearFilter();
      return;
    }

    // 2. Alt-mode activation & Alt+1..9 launch
    if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && !blocked && !isTypingTarget(e.target)) {
      if (state?.settings?.hotkeysEnabled !== false) {
        showAltBadges();
      }
      return;
    }

    if (
      e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      /^Digit[1-9]$/.test(e.code) &&
      !blocked &&
      !isTypingTarget(e.target) &&
      state?.settings?.hotkeysEnabled !== false
    ) {
      const idx = Number(e.code.slice(5)) - 1;
      if (launchQuickLink(idx, { background: e.shiftKey })) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }

    // 3. Live Type-to-Filter on board
    if (blocked) return;
    if (e.target === filterInputEl) return; // handled by input itself
    if (isTypingTarget(e.target)) return;

    // Backspace when filter is active (even if input isn't focused)
    if (filterQuery && e.key === 'Backspace') {
      e.preventDefault();
      e.stopPropagation();
      if (e.ctrlKey || e.metaKey) {
        clearFilter();
      } else {
        setFilterQuery(filterQuery.slice(0, -1));
      }
      return;
    }

    if (filterQuery && e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      activateFirstMatch();
      return;
    }

    // Printable character check (Latin, Cyrillic, digits, punctuation — single glyph, no modifiers)
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (typeof e.key !== 'string' || e.key.length !== 1) return;
    if (e.key === ' ' && !filterQuery) return; // don't start filter on Space

    // If filter is NOT active yet, respect existing single-key Home Desk hotkeys
    if (!filterQuery && state?.settings?.hotkeysEnabled !== false) {
      if (matchesActiveBoardHotkey(e, getHotkeysMap())) return;
    }

    e.preventDefault();
    e.stopPropagation();
    setFilterQuery(filterQuery + e.key, { focusInput: true });
  }

  function onKeyUp(e) {
    if (e.key === 'Alt') {
      clearAltBadges();
    }
  }

  function onBlurOrHide() {
    clearAltBadges();
  }

  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('keyup', onKeyUp, true);
  window.addEventListener('blur', onBlurOrHide);
  document.addEventListener('visibilitychange', onBlurOrHide);

  return {
    /** Call after renderBoard() to keep active filter or Alt badges in sync */
    refresh() {
      if (altActive) showAltBadges();
      if (filterQuery) applyBoardFilterDOM();
    },
    isFiltering: () => Boolean(filterQuery),
    getFilterQuery: () => filterQuery,
    setFilterQuery,
    clearFilter,
    clearAltBadges,
    destroy() {
      clearAltBadges();
      clearFilter();
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onBlurOrHide);
      document.removeEventListener('visibilitychange', onBlurOrHide);
      filterPillEl?.remove();
      filterPillEl = null;
    },
  };
}
