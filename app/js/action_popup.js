// =========================================================================
// Home Desk v7.2 — Extension Action Control Center Popup (popup.html)
// Left-click toolbar popup: quick launch + instant per-feature ON/OFF toggles.
// =========================================================================
(() => {
  'use strict';

  const ICONS = {
    launcher: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.65" y1="16.65" x2="21" y2="21"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>',
    boosts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    reader: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    screenshot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="8" height="7" rx="1.5"/></svg>',
    vinyl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.6"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    selection: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
    live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>',
  };

  const LAUNCH_ITEMS = [
    { action: 'launcher', modKey: 'launcher', title: 'Быстрый поиск', ico: 'launcher', defaultKey: 'Alt+T' },
    { action: 'note', modKey: 'note', title: 'Быстрая заметка', ico: 'note', defaultKey: 'Alt+N' },
    { action: 'clipboard', modKey: 'clipboard', title: 'Буфер обмена', ico: 'clipboard', defaultKey: 'Alt+V' },
    { action: 'boosts', modKey: 'boosts', title: 'Site Boosts', ico: 'boosts', defaultKey: 'Alt+B' },
    { action: 'reader', modKey: 'reader', title: 'Режим чтения', ico: 'reader', defaultKey: 'Alt+R' },
    { action: 'screenshot', modKey: 'screenshot', title: 'Pin Screenshot', ico: 'screenshot', defaultKey: 'Alt+S' },
    { action: 'pip', modKey: 'peek', title: 'Откреплённое видео PiP', ico: 'pip', defaultKey: 'Alt+P' },
    { action: 'vinyl', modKey: 'vinyl', title: 'Виниловый плеер', ico: 'vinyl', defaultKey: 'Alt+M' },
  ];

  const EXTRA_ITEMS = [
    { modKey: 'forceDark', title: 'Force Dark', sub: 'Автотёмная тема светлых сайтов', ico: 'dark', hasSiteDarkBtn: true },
    { modKey: 'hoverZoom', title: 'Просмотрщик картинок', sub: 'ПКМ по фото → зум и панорама', ico: 'photo' },
    { modKey: 'selectionSquare', title: 'Панель выделения', sub: 'Перевод и Read Later по тексту', ico: 'selection' },
    { modKey: 'liveSidebar', title: 'Live Sidebar', sub: 'Стримы YouTube / Twitch на доске', ico: 'live' },
  ];

  const rootEl = document.getElementById('popupRoot');
  const kitStyleEl = document.getElementById('hd-kit-style');
  const hostLbl = document.getElementById('popHost');
  const siteBtn = document.getElementById('popSiteBtn');
  const siteLbl = document.getElementById('popSiteLbl');
  const hotkeysBtn = document.getElementById('popHotkeysBtn');
  const hotkeysLbl = document.getElementById('popHotkeysLbl');
  const launchList = document.getElementById('popLaunchList');
  const extraList = document.getElementById('popExtraList');
  const statusEl = document.getElementById('popStatus');

  let state = {
    cfg: { hotkeysEnabled: true, modules: {}, globalHotkeys: {}, excludedDomains: [] },
    tab: { id: null, windowId: null, url: '', host: '', cleanHost: '', injectable: false, excluded: false, siteDarkEnabled: false },
  };
  let statusTimer = 0;

  function setStatus(text) {
    if (!statusEl) return;
    statusEl.textContent = text;
    clearTimeout(statusTimer);
    if (text) statusTimer = setTimeout(() => { if (statusEl) statusEl.textContent = ''; }, 1800);
  }

  function sendMsg(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime?.lastError) resolve({ ok: false, error: chrome.runtime.lastError.message });
          else resolve(res || { ok: false });
        });
      } catch (_) {
        resolve({ ok: false });
      }
    });
  }

  function formatCombo(combo, fallback = '') {
    if (!combo) return '';
    return String(combo)
      .split('+')
      .map((p) => {
        if (p === 'Mod') return 'Ctrl';
        if (p.startsWith('Key')) return p.slice(3);
        if (p.startsWith('Digit')) return p.slice(5);
        return p;
      })
      .join('+') || fallback;
  }

  function applyTheme(ctx) {
    const kit = window.HDOverlayThemeKit || null;
    if (kit && kitStyleEl && !kitStyleEl.textContent) {
      kitStyleEl.textContent = kit.getBaseCss();
    }
    if (kit && rootEl) {
      kit.applyToRoot(rootEl, ctx || kit.resolveFallbackTheme());
    }
  }

  function render() {
    const { cfg, tab } = state;
    const mods = cfg.modules || {};
    const gHotkeys = cfg.globalHotkeys || {};

    if (hostLbl) {
      hostLbl.textContent = tab.injectable && tab.cleanHost ? tab.cleanHost : 'Системная вкладка';
    }
    if (siteBtn && siteLbl) {
      siteBtn.hidden = !(tab.injectable && tab.cleanHost);
      siteBtn.classList.toggle('is-paused', Boolean(tab.excluded));
      siteLbl.textContent = tab.excluded ? 'На паузе' : 'Активен';
      siteBtn.title = tab.excluded
        ? `Включить Home Desk на ${tab.cleanHost}`
        : `Приостановить Home Desk на ${tab.cleanHost}`;
    }

    const hkOn = cfg.hotkeysEnabled !== false;
    if (hotkeysBtn && hotkeysLbl) {
      hotkeysBtn.classList.toggle('is-off', !hkOn);
      hotkeysLbl.textContent = hkOn ? 'Хоткеи вкл' : 'Хоткеи выкл';
    }

    if (launchList) {
      launchList.replaceChildren();
      for (const item of LAUNCH_ITEMS) {
        const enabled = mods[item.modKey] !== false;
        const comboRaw = Object.prototype.hasOwnProperty.call(gHotkeys, item.action)
          ? gHotkeys[item.action]
          : item.defaultKey;
        const kbdText = comboRaw ? formatCombo(comboRaw, item.defaultKey) : '';

        const row = document.createElement('div');
        row.className = `pop-row${enabled ? '' : ' is-disabled'}`;

        const launchBtn = document.createElement('button');
        launchBtn.type = 'button';
        launchBtn.className = 'pop-launch';
        launchBtn.dataset.action = item.action;
        launchBtn.title = enabled ? `Открыть: ${item.title}` : `Открыть (${item.title} сейчас выкл)`;

        const icoSpan = document.createElement('span');
        icoSpan.className = 'pop-launch-ico';
        icoSpan.innerHTML = ICONS[item.ico] || '';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'pop-launch-title';
        titleSpan.textContent = item.title;

        launchBtn.append(icoSpan, titleSpan);
        if (kbdText) {
          const kbd = document.createElement('span');
          kbd.className = 'pop-kbd';
          kbd.textContent = kbdText;
          launchBtn.appendChild(kbd);
        }

        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `pop-sw${enabled ? ' is-on' : ''}`;
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', String(enabled));
        sw.setAttribute('aria-label', `${enabled ? 'Отключить' : 'Включить'} ${item.title}`);
        sw.dataset.modToggle = item.modKey;

        row.append(launchBtn, sw);
        launchList.appendChild(row);
      }
    }

    if (extraList) {
      extraList.replaceChildren();
      for (const item of EXTRA_ITEMS) {
        const enabled = mods[item.modKey] !== false;
        const row = document.createElement('div');
        row.className = `pop-row${enabled ? '' : ' is-disabled'}`;

        const info = document.createElement('div');
        info.className = 'pop-static-info';

        const icoSpan = document.createElement('span');
        icoSpan.className = 'pop-launch-ico';
        icoSpan.innerHTML = ICONS[item.ico] || '';

        const copy = document.createElement('div');
        copy.className = 'pop-static-copy';
        const t = document.createElement('span');
        t.className = 'pop-static-title';
        t.textContent = item.title;
        const sub = document.createElement('span');
        sub.className = 'pop-static-sub';
        sub.textContent = item.sub;
        copy.append(t, sub);
        info.append(icoSpan, copy);

        row.appendChild(info);

        if (item.hasSiteDarkBtn && tab.injectable && tab.host) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = `pop-mini-chip${tab.siteDarkEnabled ? ' is-on' : ''}`;
          chip.dataset.siteDark = '1';
          chip.textContent = tab.siteDarkEnabled ? 'На сайте: Вкл' : 'На сайте';
          row.appendChild(chip);
        }

        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `pop-sw${enabled ? ' is-on' : ''}`;
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', String(enabled));
        sw.setAttribute('aria-label', `${enabled ? 'Отключить' : 'Включить'} ${item.title}`);
        sw.dataset.modToggle = item.modKey;

        row.appendChild(sw);
        extraList.appendChild(row);
      }
    }
  }

  document.getElementById('popSidePanelBtn')?.addEventListener('click', () => {
    try {
      if (chrome.sidePanel?.open && Number.isInteger(state.tab.windowId)) {
        chrome.sidePanel.open({ windowId: state.tab.windowId }).catch(() => {});
      }
    } catch (_) {}
    window.close();
  });

  document.getElementById('popNewTabBtn')?.addEventListener('click', () => {
    try {
      chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html'), active: true });
    } catch (_) {}
    window.close();
  });

  hotkeysBtn?.addEventListener('click', async () => {
    const next = state.cfg.hotkeysEnabled === false;
    const res = await sendMsg({ type: 'HD_POPUP_UPDATE_CONFIG', hotkeysEnabled: next });
    if (res?.ok && res.cfg) {
      state.cfg = res.cfg;
      render();
      setStatus(next ? 'Горячие клавиши включены' : 'Горячие клавиши отключены');
    }
  });

  siteBtn?.addEventListener('click', async () => {
    if (!state.tab.cleanHost) return;
    const res = await sendMsg({ type: 'HD_POPUP_UPDATE_CONFIG', toggleHost: state.tab.cleanHost });
    if (res?.ok && res.cfg) {
      state.cfg = res.cfg;
      state.tab.excluded = !state.tab.excluded;
      render();
      setStatus(state.tab.excluded ? `Пауза на ${state.tab.cleanHost}` : `Включено на ${state.tab.cleanHost}`);
    }
  });

  rootEl?.addEventListener('click', async (e) => {
    const launchBtn = e.target?.closest?.('[data-action]');
    if (launchBtn) {
      const action = launchBtn.dataset.action;
      if (state.cfg.modules?.[LAUNCH_ITEMS.find((x) => x.action === action)?.modKey] === false) {
        await sendMsg({
          type: 'HD_POPUP_UPDATE_CONFIG',
          modulePatch: { [LAUNCH_ITEMS.find((x) => x.action === action).modKey]: true },
        });
      }
      const res = await sendMsg({ type: 'HD_ROUTE_ACTION', action, source: 'popup' });
      if (res && res.ok === false && res.reason === 'restricted_page') {
        setStatus('Эта функция работает на обычных сайтах');
        return;
      }
      window.close();
      return;
    }

    const sw = e.target?.closest?.('[data-mod-toggle]');
    if (sw) {
      const key = sw.dataset.modToggle;
      const next = state.cfg.modules?.[key] === false;
      const res = await sendMsg({ type: 'HD_POPUP_UPDATE_CONFIG', modulePatch: { [key]: next } });
      if (res?.ok && res.cfg) {
        state.cfg = res.cfg;
        render();
      }
      return;
    }

    const darkBtn = e.target?.closest?.('[data-site-dark]');
    if (darkBtn && state.tab.host) {
      const res = await sendMsg({ type: 'HD_POPUP_TOGGLE_SITE_DARK', host: state.tab.host });
      if (res?.ok) {
        state.tab.siteDarkEnabled = Boolean(res.siteDarkEnabled);
        if (state.tab.siteDarkEnabled) state.cfg.modules.forceDark = true;
        render();
        setStatus(state.tab.siteDarkEnabled ? `Тёмная тема включена для ${state.tab.cleanHost}` : 'Тёмная тема сайта выключена');
      }
    }
  });

  async function init() {
    applyTheme(null);
    const res = await sendMsg({ type: 'HD_POPUP_GET_STATUS' });
    if (res && res.ok) {
      if (res.cfg) state.cfg = res.cfg;
      if (res.tab) state.tab = res.tab;
      if (res.ctx) applyTheme(res.ctx);
    }
    render();
  }

  init();
})();
