// Custom Tactile Clay UI Controls (select portal, toggle switch, slider, color swatch pill).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

let openPopover = null;
let openTrigger = null;

export function closeUiPopovers() {
  if (openPopover) {
    openPopover.remove();
    openPopover = null;
  }
  if (openTrigger) {
    openTrigger.classList.remove('open');
    openTrigger.setAttribute('aria-expanded', 'false');
    openTrigger = null;
  }
}

document.addEventListener('pointerdown', (e) => {
  if (!openPopover) return;
  if (openPopover.contains(e.target) || (openTrigger && openTrigger.contains(e.target))) return;
  closeUiPopovers();
}, true);

window.addEventListener('resize', closeUiPopovers);
window.addEventListener('scroll', (e) => {
  if (openPopover && e.target instanceof Node && openPopover.contains(e.target)) return;
  closeUiPopovers();
}, true);

/**
 * Custom Select Dropdown rendered in a floating portal on document.body with keyboard support.
 * options: [{ value, label, sub?, cat? }]
 */
export function createGlassSelect({
  options,
  value,
  onChange,
  compact = false,
  title = '',
  searchable = false,
  searchPlaceholder = 'Поиск…',
  categories = null,
  initialCategory = 'all',
  maxHeight = 260,
  menuClass = '',
}) {
  let cur = options.find((o) => o.value === value) || options[0] || { value: '', label: '' };
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ui-select${compact ? ' compact' : ''}`;
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  if (title) btn.title = title;

  const renderBtn = () => {
    btn.innerHTML = `<span class="ui-sel-val">${esc(cur.label)}</span>
      <svg class="ui-sel-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;
  };
  renderBtn();

  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (openTrigger === btn) { closeUiPopovers(); return; }
    closeUiPopovers();

    const hasCats = Array.isArray(categories) && categories.length > 0;
    const isEnhanced = Boolean(searchable || hasCats);
    let activeCat = hasCats && categories.some((c) => c.id === initialCategory)
      ? initialCategory
      : (hasCats ? categories[0].id : 'all');
    let query = '';

    const menu = document.createElement('div');
    menu.className = `ui-select-menu${isEnhanced ? ' ui-select-enhanced' : ''}${menuClass ? ` ${menuClass}` : ''}`;
    if (isEnhanced) {
      menu.style.maxHeight = `${maxHeight}px`;
    } else {
      menu.setAttribute('role', 'listbox');
    }

    const renderOptionsHtml = (list) => {
      if (!list.length) {
        return '<div class="ui-sel-empty">Ничего не найдено</div>';
      }
      return list.map((o) => `
        <button type="button" role="option" aria-selected="${o.value === cur.value ? 'true' : 'false'}" class="ui-sel-opt${o.value === cur.value ? ' active' : ''}" data-val="${esc(o.value)}">
          <span class="ui-sel-opt-main"><b>${esc(o.label)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>
          <span class="ui-sel-check">${o.value === cur.value ? '✓' : ''}</span>
        </button>`).join('');
    };

    const getFiltered = () => {
      const q = query.trim().toLowerCase();
      return options.filter((o) => {
        if (hasCats && activeCat !== 'all' && o.cat !== activeCat) return false;
        if (!q) return true;
        const hay = `${o.label || ''} ${o.sub || ''} ${o.value || ''}`.toLowerCase();
        return hay.includes(q);
      });
    };

    let listEl = menu;
    let searchInp = null;

    if (isEnhanced) {
      const headerHtml = `
        <div class="ui-sel-top">
          ${searchable ? `
            <div class="ui-sel-search-wrap">
              <svg class="ui-sel-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input type="text" class="ui-sel-search" placeholder="${esc(searchPlaceholder)}" aria-label="${esc(searchPlaceholder)}" autocomplete="off" spellcheck="false">
            </div>` : ''}
          ${hasCats ? `
            <div class="ui-sel-cats" role="tablist">
              ${categories.map((c) => `<button type="button" role="tab" aria-selected="${c.id === activeCat ? 'true' : 'false'}" class="ui-sel-cat${c.id === activeCat ? ' active' : ''}" data-cat="${esc(c.id)}">${esc(c.label)}</button>`).join('')}
            </div>` : ''}
        </div>
        <div class="ui-sel-list" role="listbox"></div>`;
      menu.innerHTML = headerHtml;
      listEl = menu.querySelector('.ui-sel-list');
      searchInp = menu.querySelector('.ui-sel-search');
      listEl.innerHTML = renderOptionsHtml(getFiltered());
    } else {
      menu.innerHTML = renderOptionsHtml(options);
    }

    document.body.appendChild(menu);
    const rect = btn.getBoundingClientRect();
    const mw = Math.max(rect.width, isEnhanced ? 236 : 164);
    const mh = isEnhanced ? Math.min(menu.offsetHeight || maxHeight, maxHeight) : (menu.offsetHeight || 180);
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - mw - 10));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const top = spaceBelow >= mh || spaceBelow > rect.top
      ? Math.min(rect.bottom + 6, window.innerHeight - mh - 10)
      : Math.max(10, rect.top - mh - 6);

    menu.style.minWidth = `${mw}px`;
    if (isEnhanced) menu.style.width = `${mw}px`;
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    requestAnimationFrame(() => menu.classList.add('show'));

    const pickOpt = (optEl) => {
      const next = options.find((o) => o.value === optEl.dataset.val);
      if (next && next.value !== cur.value) {
        cur = next;
        renderBtn();
        if (onChange) onChange(cur.value);
      }
      closeUiPopovers();
      btn.focus();
    };

    if (isEnhanced) {
      const refreshList = () => {
        listEl.innerHTML = renderOptionsHtml(getFiltered());
        listEl.scrollTop = 0;
      };

      searchInp?.addEventListener('input', () => {
        query = searchInp.value;
        refreshList();
      });

      searchInp?.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          const first = listEl.querySelector('.ui-sel-opt');
          if (first) {
            ev.preventDefault();
            pickOpt(first);
          }
        } else if (ev.key === 'ArrowDown') {
          const first = listEl.querySelector('.ui-sel-opt');
          if (first) {
            ev.preventDefault();
            first.focus();
          }
        } else if (ev.key === 'Escape') {
          ev.preventDefault();
          closeUiPopovers();
          btn.focus();
        }
      });

      menu.querySelectorAll('.ui-sel-cat').forEach((catBtn) => {
        catBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          activeCat = catBtn.dataset.cat;
          menu.querySelectorAll('.ui-sel-cat').forEach((b) => {
            const on = b === catBtn;
            b.classList.toggle('active', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          refreshList();
        });
      });
    }

    menu.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    menu.addEventListener('click', (ev) => {
      const optEl = ev.target.closest('.ui-sel-opt');
      if (!optEl) return;
      ev.stopPropagation();
      pickOpt(optEl);
    });

    menu.addEventListener('keydown', (ev) => {
      if (searchInp && document.activeElement === searchInp) return;
      const opts = Array.from(listEl.querySelectorAll('.ui-sel-opt'));
      const idx = opts.indexOf(document.activeElement);
      if (ev.key === 'ArrowDown' && opts.length) {
        ev.preventDefault();
        opts[(idx + 1) % opts.length]?.focus();
      } else if (ev.key === 'ArrowUp' && opts.length) {
        ev.preventDefault();
        if (idx <= 0 && searchInp) searchInp.focus();
        else opts[(idx - 1 + opts.length) % opts.length]?.focus();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeUiPopovers();
        btn.focus();
      }
    });

    openPopover = menu;
    openTrigger = btn;
    btn.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    if (searchInp) {
      searchInp.focus({ preventScroll: true });
    } else {
      listEl.querySelector('.ui-sel-opt.active')?.focus();
    }
  });

  btn.setValue = (v) => {
    const next = options.find((o) => o.value === v);
    if (next) { cur = next; renderBtn(); }
  };
  btn.getValue = () => cur.value;
  return btn;
}

/**
 * Custom Toggle Switch
 */
export function createGlassSwitch({ checked = false, onChange, silent = false }) {
  const label = document.createElement('label');
  label.className = 'ui-switch';
  const inp = document.createElement('input');
  inp.type = 'checkbox';
  inp.checked = !!checked;
  const track = document.createElement('span');
  track.className = 'ui-switch-track';
  track.innerHTML = '<span class="ui-switch-thumb"></span>';
  label.appendChild(inp);
  label.appendChild(track);
  inp.addEventListener('change', () => {
    if (!silent) window.HDSfxEngine?.play('tick');
    if (onChange) onChange(inp.checked);
  });
  label.getValue = () => inp.checked;
  return label;
}

/**
 * Custom Range Slider with dynamic progress fill
 */
export function createGlassSlider({ min = 0, max = 100, value = 50, onInput }) {
  const wrap = document.createElement('div');
  wrap.className = 'ui-slider';
  const inp = document.createElement('input');
  inp.type = 'range';
  inp.min = String(min);
  inp.max = String(max);
  inp.value = String(value);

  const sync = () => {
    const pct = ((Number(inp.value) - Number(min)) / Math.max(1, Number(max) - Number(min))) * 100;
    wrap.style.setProperty('--pct', `${pct.toFixed(1)}%`);
  };
  sync();
  inp.addEventListener('input', () => {
    sync();
    if (onInput) onInput(Number(inp.value));
  });

  wrap.appendChild(inp);
  wrap.getValue = () => Number(inp.value);
  return wrap;
}

/**
 * Custom Color Swatch Pill
 */
const QUICK_COLORS = ['#6E5CB4', '#9E4E28', '#5E8A42', '#3B82F6', '#D97706', '#DC2626', '#EC4899', '#14B8A6', '#64748B'];
export function createGlassColor({ value = '#6E5CB4', onChange, onReset = null }) {
  let cur = /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#6E5CB4';
  const wrap = document.createElement('div');
  wrap.className = 'ui-color-wrap';

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'ui-color-pill';

  const nativeInp = document.createElement('input');
  nativeInp.type = 'color';
  nativeInp.value = cur;
  nativeInp.className = 'ui-color-native';

  const renderPill = () => {
    pill.innerHTML = `<span class="ui-color-orb" style="--c:${esc(cur)}"></span><span class="ui-color-hex">${esc(cur.toUpperCase())}</span>`;
  };
  renderPill();

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    if (openTrigger === pill) { closeUiPopovers(); return; }
    closeUiPopovers();

    const pop = document.createElement('div');
    pop.className = 'ui-color-pop';
    pop.innerHTML = `
      <div class="ui-cp-dots">${QUICK_COLORS.map((c) => `<button type="button" class="ui-cp-dot${c.toLowerCase() === cur.toLowerCase() ? ' active' : ''}" data-c="${c}" style="--c:${c}"></button>`).join('')}</div>
      <div class="ui-cp-foot">
        <button type="button" class="ui-cp-custom">Свой цвет…</button>
        ${onReset ? '<button type="button" class="ui-cp-reset">Сброс</button>' : ''}
      </div>`;

    document.body.appendChild(pop);
    const rect = pill.getBoundingClientRect();
    const pw = 212;
    const left = Math.max(10, Math.min(rect.right - pw, window.innerWidth - pw - 10));
    const top = Math.min(rect.bottom + 6, window.innerHeight - 130);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    requestAnimationFrame(() => pop.classList.add('show'));

    pop.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    pop.querySelectorAll('.ui-cp-dot').forEach((d) => d.addEventListener('click', () => {
      cur = d.dataset.c;
      nativeInp.value = cur;
      renderPill();
      if (onChange) onChange(cur);
      closeUiPopovers();
    }));
    pop.querySelector('.ui-cp-custom')?.addEventListener('click', () => {
      closeUiPopovers();
      nativeInp.click();
    });
    pop.querySelector('.ui-cp-reset')?.addEventListener('click', () => {
      closeUiPopovers();
      if (onReset) onReset();
    });

    openPopover = pop;
    openTrigger = pill;
    pill.classList.add('open');
  });

  nativeInp.addEventListener('input', () => {
    cur = nativeInp.value;
    renderPill();
    if (onChange) onChange(cur);
  });

  wrap.appendChild(pill);
  wrap.appendChild(nativeInp);
  wrap.getValue = () => cur;
  wrap.setValue = (v) => { cur = v; nativeInp.value = v; renderPill(); };
  return wrap;
}
