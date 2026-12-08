// Home Desk v7.0 — Sessions Widget Upgrade Addon (Module 09)
// Adds two live tabs inside the existing `sessions` widget without modifying its saved-sessions logic:
//   - «Недавние»   (chrome.sessions.getRecentlyClosed -> 1-click chrome.sessions.restore)
//   - «Устройства» (chrome.sessions.getDevices -> synced tabs/windows from other devices)

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const S = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

const ADDON_SVG = {
  restore: S('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  device: S('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M2 20h20"/>'),
  window: S('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'),
  globe: S('<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>'),
  refresh: S('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'),
  open: S('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>'),
};

function safeHost(raw) {
  try { return new URL(raw).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
}

function faviconUrlFor(url) {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
      return `chrome-extension://${chrome.runtime.id}/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`;
    }
  } catch (_) {}
  const host = safeHost(url);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32` : '';
}

function formatLastMod(sec) {
  if (!Number.isFinite(sec)) return '';
  const ms = sec > 1e12 ? sec : sec * 1000;
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diff < 60) return 'только что';
  if (diff < 3600) return `${Math.floor(diff / 60)} мин`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч`;
  return `${Math.floor(diff / 86400)} д`;
}

function pluralTabs(n) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} вкладка`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} вкладки`;
  return `${n} вкладок`;
}

/**
 * Enhances an already-rendered `sessions` widget card with «Недавние» and «Устройства» tabs.
 * Call right after `attachSessions(card, item, widgetCtx, expanded)` in newtab.js.
 */
export function attachSessionsDevicesAddon(card, item, ctx, expanded = false) {
  const wrap = card?.querySelector('.sess-wrap');
  const head = wrap?.querySelector('.sess-head');
  if (!wrap || !head || wrap.dataset.v7SessionsAddon === '1') return;
  wrap.dataset.v7SessionsAddon = '1';

  const savedToolbar = wrap.querySelector('.sess-toolbar, .sess-fallback-banner');
  const savedSearch = wrap.querySelector('.sess-search-row');
  const savedList = wrap.querySelector('.sess-list');
  const hasSessionsApi = typeof chrome !== 'undefined' && chrome.sessions && typeof chrome.sessions.getRecentlyClosed === 'function';

  // Insert segmented tab bar right below .sess-head
  const tabsBar = document.createElement('div');
  tabsBar.className = 'v7w-seg sess-v7-tabs';
  tabsBar.setAttribute('role', 'tablist');
  tabsBar.innerHTML = `
    <button type="button" class="v7w-seg-btn is-active" data-sess-tab="saved" role="tab" aria-selected="true">Сохранённые</button>
    <button type="button" class="v7w-seg-btn" data-sess-tab="recent" role="tab" aria-selected="false">Недавние</button>
    <button type="button" class="v7w-seg-btn" data-sess-tab="devices" role="tab" aria-selected="false">Устройства</button>
  `;
  head.insertAdjacentElement('afterend', tabsBar);

  // Create live panes for Recently Closed & Synced Devices
  const recentPane = document.createElement('div');
  recentPane.className = 'sess-v7-pane v7w-scroll';
  recentPane.dataset.pane = 'recent';
  recentPane.hidden = true;

  const devicesPane = document.createElement('div');
  devicesPane.className = 'sess-v7-pane v7w-scroll';
  devicesPane.dataset.pane = 'devices';
  devicesPane.hidden = true;

  wrap.appendChild(recentPane);
  wrap.appendChild(devicesPane);

  let activeTab = 'saved';
  let recentCache = [];
  let devicesCache = [];

  const bindFavFallbacks = (root) => {
    root.querySelectorAll('.sess-v7-fav img').forEach((img) => {
      img.addEventListener('error', () => {
        if (img.parentElement) img.parentElement.innerHTML = ADDON_SVG.globe;
      }, { once: true });
    });
  };

  const renderRecent = () => {
    if (!card.isConnected) return;
    if (!hasSessionsApi) {
      recentPane.innerHTML = `<div class="v7w-notice">Добавь разрешение <code>sessions</code> в <code>manifest.json</code> для доступа к недавно закрытым вкладкам.</div>`;
      return;
    }
    if (!recentCache.length) {
      recentPane.innerHTML = `<div class="v7w-empty">Недавно закрытых вкладок нет</div>`;
      return;
    }
    recentPane.innerHTML = recentCache.map((s) => {
      const isWin = Boolean(s.window);
      const sessionId = isWin ? s.window.sessionId : s.tab?.sessionId;
      const title = isWin
        ? `Окно (${pluralTabs((s.window.tabs || []).length)})`
        : (s.tab?.title || safeHost(s.tab?.url) || 'Вкладка');
      const sub = isWin
        ? (s.window.tabs || []).slice(0, 2).map((t) => safeHost(t.url)).filter(Boolean).join(', ')
        : safeHost(s.tab?.url);
      const fav = !isWin && s.tab?.url ? (s.tab.favIconUrl || faviconUrlFor(s.tab.url)) : '';

      return `
        <div class="sess-v7-row" data-restore-id="${esc(sessionId || '')}">
          <span class="sess-v7-fav">
            ${isWin ? ADDON_SVG.window : (fav ? `<img src="${esc(fav)}" alt="" loading="lazy">` : ADDON_SVG.globe)}
          </span>
          <div class="sess-v7-meta">
            <div class="sess-v7-title">${esc(title)}</div>
            <div class="sess-v7-sub">
              <span>${esc(sub || (isWin ? 'Закрытое окно' : ''))}</span>
              ${s.lastModified ? `<span class="v7w-sep"></span><span>${esc(formatLastMod(s.lastModified))}</span>` : ''}
            </div>
          </div>
          <button type="button" class="v7w-chip-btn ghost" data-act="restore-session" data-sid="${esc(sessionId || '')}" title="Восстановить">
            ${ADDON_SVG.restore}<span class="sess-v7-act-lbl">Вернуть</span>
          </button>
        </div>`;
    }).join('');
    bindFavFallbacks(recentPane);
  };

  const renderDevices = () => {
    if (!card.isConnected) return;
    if (!hasSessionsApi || typeof chrome.sessions.getDevices !== 'function') {
      devicesPane.innerHTML = `<div class="v7w-notice">Добавь разрешение <code>sessions</code> в <code>manifest.json</code> для синхронизации вкладок с других устройств.</div>`;
      return;
    }
    if (!devicesCache.length) {
      devicesPane.innerHTML = `<div class="v7w-empty">Синхронизированных устройств не найдено.<br>Проверь вход в аккаунт Chrome и синхронизацию вкладок.</div>`;
      return;
    }

    devicesPane.innerHTML = devicesCache.map((dev, dIdx) => {
      const tabs = [];
      for (const sess of (dev.sessions || [])) {
        if (sess.window?.tabs) {
          for (const t of sess.window.tabs) {
            if (t?.url) tabs.push({ title: t.title || safeHost(t.url), url: t.url, fav: t.favIconUrl || faviconUrlFor(t.url) });
          }
        } else if (sess.tab?.url) {
          tabs.push({ title: sess.tab.title || safeHost(sess.tab.url), url: sess.tab.url, fav: sess.tab.favIconUrl || faviconUrlFor(sess.tab.url) });
        }
      }
      const maxTabs = expanded ? 20 : 6;
      return `
        <details class="sess-v7-dev"${dIdx === 0 ? ' open' : ''}>
          <summary class="sess-v7-dev-head">
            <span class="sess-v7-dev-ico">${ADDON_SVG.device}</span>
            <span class="sess-v7-dev-name">${esc(dev.deviceName || 'Устройство')}</span>
            <span class="wg-badge">${tabs.length}</span>
          </summary>
          <div class="sess-v7-dev-tabs">
            ${tabs.length ? tabs.slice(0, maxTabs).map((t) => `
              <a class="sess-v7-row is-link" href="${esc(t.url)}" target="_blank" rel="noopener">
                <span class="sess-v7-fav">${t.fav ? `<img src="${esc(t.fav)}" alt="" loading="lazy">` : ADDON_SVG.globe}</span>
                <div class="sess-v7-meta">
                  <div class="sess-v7-title">${esc(t.title)}</div>
                  <div class="sess-v7-sub">${esc(safeHost(t.url))}</div>
                </div>
                <span class="sess-v7-open-ico">${ADDON_SVG.open}</span>
              </a>`).join('') : `<div class="v7w-empty">Нет открытых вкладок</div>`}
          </div>
        </details>`;
    }).join('');
    bindFavFallbacks(devicesPane);
  };

  const loadRecent = () => {
    if (!hasSessionsApi) { renderRecent(); return; }
    recentPane.innerHTML = `<div class="v7w-empty">Загрузка…</div>`;
    chrome.sessions.getRecentlyClosed({ maxResults: expanded ? 25 : 12 }, (items) => {
      if (chrome.runtime?.lastError || !card.isConnected) return;
      recentCache = items || [];
      renderRecent();
    });
  };

  const loadDevices = () => {
    if (!hasSessionsApi || typeof chrome.sessions.getDevices !== 'function') { renderDevices(); return; }
    devicesPane.innerHTML = `<div class="v7w-empty">Поиск устройств…</div>`;
    chrome.sessions.getDevices({ maxResults: 10 }, (devices) => {
      if (chrome.runtime?.lastError || !card.isConnected) return;
      devicesCache = devices || [];
      renderDevices();
    });
  };

  const switchTab = (tab) => {
    activeTab = tab;
    tabsBar.querySelectorAll('[data-sess-tab]').forEach((btn) => {
      const isAct = btn.dataset.sessTab === tab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });

    const showSaved = tab === 'saved';
    if (savedToolbar) savedToolbar.hidden = !showSaved;
    if (savedSearch) savedSearch.hidden = !showSaved;
    if (savedList) savedList.hidden = !showSaved;
    recentPane.hidden = tab !== 'recent';
    devicesPane.hidden = tab !== 'devices';

    if (tab === 'recent') loadRecent();
    if (tab === 'devices') loadDevices();
  };

  tabsBar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sess-tab]');
    if (!btn) return;
    switchTab(btn.dataset.sessTab);
  });

  recentPane.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act="restore-session"]');
    if (!btn || !hasSessionsApi) return;
    const sid = btn.dataset.sid;
    if (!sid) return;
    chrome.sessions.restore(sid, () => {
      if (chrome.runtime?.lastError) {
        ctx?.toast?.('Не удалось восстановить вкладку');
        return;
      }
      ctx?.toast?.('Сессия восстановлена');
      loadRecent();
    });
  });

  const onSessionsChanged = () => {
    if (!card.isConnected) return;
    if (activeTab === 'recent') loadRecent();
    if (activeTab === 'devices') loadDevices();
  };

  try { chrome.sessions?.onChanged?.addListener(onSessionsChanged); } catch (_) {}
  const prevCleanup = card._cleanup;
  card._cleanup = () => {
    try { chrome.sessions?.onChanged?.removeListener(onSessionsChanged); } catch (_) {}
    if (typeof prevCleanup === 'function') {
      try { prevCleanup(); } catch (_) {}
    }
  };
}
