// ============================================================================
// Home Desk v7.1 — Module 03: Floating Turntable Vinyl Player (Braun / Nothing / Apple)
// Isolated Shadow DOM Content Overlay (`js/media_vinyl_overlay.js`)
//
// Features:
// - State A: Compact Turntable Disc (S=58 / M=76 / L=94 px) with stationary
//            anisotropic vinyl glare over rotating grooves + cover hub,
//            pivoting metallic Tonearm (rests at edge when paused, glides onto
//            grooves when playing), SVG progress ring, free drag anywhere
//            (including center Play/Pause), and smooth edge magnetic snap.
// - State B: Expanded Pocket Turntable Deck (254×276 px, r=32 px) with ambient
//            cover-color glow, live rotating disc + tonearm (click to toggle),
//            live 5-bar audio visualizer, -10s / Play / +10s transport, cursor
//            hover timestamp preview scrubber, inline volume + mute bar, and
//            multi-tab audio badge switcher.
// - State C: Tactile Radial/Center Volume HUD (1.2s) on wheel scroll.
// - State D: Compact Glass Context Menu (RMB on disc/deck or ⋮ button) with
//            multi-tab selector, volume + mute/mute-others, 5-point screen snap
//            pad, size S/M/L, Dark/Light studio themes, copy track/URL & hide.
// ============================================================================

(() => {
  'use strict';

  if (location.protocol === 'chrome-extension:' || location.protocol === 'moz-extension:') return;
  if (window !== window.top) return;
  if (window.__hdMediaVinylMounted) {
    if (typeof window.__hdMediaVinylResync === 'function') {
      try { window.__hdMediaVinylResync(); } catch (_) {}
    }
    return;
  }
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local) return;
  window.__hdMediaVinylMounted = true;

  const STATE_KEY = 'hd:v7:media_state';
  const PREFS_KEY = 'hd:v7:media_prefs';
  const MODULES_CFG_KEY = 'hd:v7:modules_cfg';
  const MARGIN = 14;
  const SNAP_MAGNET_PX = 24;
  const DECK_W = 256;
  const DECK_H = 336;
  const DISC_SIZES = { s: 58, m: 76, l: 94 };
  const HOSTNAME = (location.hostname || '').toLowerCase();

  const DEFAULT_PREFS = {
    size: 'm',         // 's' | 'm' | 'l'
    pos: null,         // { x, y }
    theme: 'dark',     // 'dark' | 'light'
    enabled: true,
    hiddenHosts: [],
  };

  // Monochrome vector icons (Braun / Nothing minimalism, zero emojis)
  const SVG = {
    prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="4" y="5" width="2.4" height="14" rx="1.2"/><path d="M19.2 5.7a1 1 0 0 0-1.54-.84l-9.2 6.3a1 1 0 0 0 0 1.68l9.2 6.3a1 1 0 0 0 1.54-.84V5.7Z"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="17.6" y="5" width="2.4" height="14" rx="1.2"/><path d="M4.8 5.7a1 1 0 0 1 1.54-.84l9.2 6.3a1 1 0 0 1 0 1.68l-9.2 6.3a1 1 0 0 1-1.54-.84V5.7Z"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.4 4.8a1.2 1.2 0 0 1 1.84-1.02l10.4 7.2a1.2 1.2 0 0 1 0 1.98l-10.4 7.2A1.2 1.2 0 0 1 7.4 19.14V4.8Z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="2.1"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="2.1"/></svg>',
    rew10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><text x="12" y="15.2" text-anchor="middle" fill="currentColor" stroke="none" font-size="7.4" font-weight="700" font-family="system-ui,sans-serif">10</text></svg>',
    fwd10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/><text x="12" y="15.2" text-anchor="middle" fill="currentColor" stroke="none" font-size="7.4" font-weight="700" font-family="system-ui,sans-serif">10</text></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    jump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>',
    min: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5.5" r="1.65"/><circle cx="12" cy="12" r="1.65"/><circle cx="12" cy="18.5" r="1.65"/></svg>',
    volHigh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.2h3.4l4.6-3.8v13.2l-4.6-3.8H4.5a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1Z"/><path d="M16.2 8.4a5 5 0 0 1 0 7.2"/><path d="M19 5.8a8.6 8.6 0 0 1 0 12.4"/></svg>',
    volLow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.2h3.4l4.6-3.8v13.2l-4.6-3.8H4.5a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1Z"/><path d="M16.2 8.8a4.4 4.4 0 0 1 0 6.4"/></svg>',
    volMute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.2h3.4l4.6-3.8v13.2l-4.6-3.8H4.5a1 1 0 0 1-1-1v-3.6a1 1 0 0 1 1-1Z"/><path d="m16.5 9.5 5 5m0-5-5 5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    muteOthers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.2h2.8l4-3.2v12l-4-3.2H4a.8.8 0 0 1-.8-.8v-4a.8.8 0 0 1 .8-.8Z"/><path d="m15 9 4.5 4.5m0-4.5L15 13.5"/></svg>',
    posTL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 16 7 7"/><path d="M7 14V7h7"/></svg>',
    posTR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 16 17 7"/><path d="M10 7h7v7"/></svg>',
    posCenter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/></svg>',
    posBL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 8 7 17"/><path d="M7 10v7h7"/></svg>',
    posBR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8 17 17"/><path d="M17 10v7h-7"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    mixer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="18" r="2" fill="currentColor"/></svg>',
  };

  let prefs = { ...DEFAULT_PREFS };
  let modulesCfg = null;
  let mediaState = { activeTabId: null, tabs: [] };
  let hiddenOnTab = false;
  let expanded = false;
  let mixerOpen = false;
  let mixerScrubbing = false;
  const mixVolTimers = new Map();
  let menuOpen = false;
  let hudTimer = 0;
  let volSendTimer = 0;
  let muteFeedbackTimer = 0;
  let snapAnimTimer = 0;
  const copyFeedbackTimers = new Map();
  let progressTickTimer = 0;
  let lastTrackSignature = '';
  let lastStateUpdatedAt = Date.now();
  let scrubbing = false;

  // DOM refs
  let hostEl = null;
  let shadow = null;
  let rootEl = null;
  let discEl = null;
  let discRingProg = null;
  let discArtImg = null;
  let discFallbackIco = null;
  let discCenterPlayBtn = null;
  let discCountBadge = null;
  let discHudIco = null;
  let discHudPct = null;

  let squircleEl = null;
  let sqAuraImg = null;
  let sqVinylBtn = null;
  let sqDeckArtImg = null;
  let sqDeckFallbackIco = null;
  let sqDeckPlayOverlay = null;
  let sqCornerImg = null;
  let sqCornerNote = null;
  let sqSourceLbl = null;
  let sqTabCount = null;
  let sqPlayBtn = null;
  let sqMuteBtn = null;
  let sqVolRange = null;
  let sqVolVal = null;
  let sqSpeedBtns = [];
  let sqMetaWrap = null;
  let sqTitleWrap = null;
  let sqTitleText = null;
  let sqArtistEl = null;
  let sqScrubber = null;
  let sqScrubFill = null;
  let sqScrubThumb = null;
  let sqScrubTip = null;
  let sqTimeLeft = null;
  let sqTimeRight = null;
  let sqHudIco = null;
  let sqHudPct = null;
  let sqMixerBtn = null;
  let sqMixerView = null;
  let sqMixerList = null;
  let sqMixerHeadLbl = null;

  let menuEl = null;

  // Drag state
  let dragging = false;
  let dragMoved = false;
  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let origX = 0;
  let origY = 0;
  let currentPos = { x: 0, y: 0 };

  function discPx() {
    return DISC_SIZES[prefs.size] || DISC_SIZES.m;
  }

  function normalizePrefs(raw) {
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS };
    const size = ['s', 'm', 'l'].includes(raw.size) ? raw.size : 'm';
    const theme = raw.theme === 'light' ? 'light' : 'dark';
    const pos = raw.pos && Number.isFinite(Number(raw.pos.x)) && Number.isFinite(Number(raw.pos.y))
      ? { x: Number(raw.pos.x), y: Number(raw.pos.y) }
      : null;
    const hiddenHosts = Array.isArray(raw.hiddenHosts)
      ? raw.hiddenHosts.map((h) => String(h || '').toLowerCase()).filter(Boolean).slice(0, 60)
      : [];
    return {
      size,
      pos,
      theme,
      enabled: raw.enabled !== false,
      hiddenHosts,
    };
  }

  function savePrefs(patch) {
    prefs = normalizePrefs({ ...prefs, ...patch });
    try { chrome.storage.local.set({ [PREFS_KEY]: prefs }); } catch (_) {}
    applyPrefsToDom();
  }

  function isHiddenOnThisHost() {
    return Boolean(HOSTNAME && Array.isArray(prefs.hiddenHosts) && prefs.hiddenHosts.includes(HOSTNAME));
  }

  function isBlockedByModulesCfg() {
    if (!modulesCfg || typeof modulesCfg !== 'object') return false;
    if (modulesCfg.modules && modulesCfg.modules.vinyl === false) return true;
    const host = HOSTNAME.replace(/^www\./, '');
    if (!host || !Array.isArray(modulesCfg.excludedDomains)) return false;
    return modulesCfg.excludedDomains.some((dom) => {
      const clean = String(dom || '').trim().toLowerCase().replace(/^www\./, '');
      return clean && (host === clean || host.endsWith('.' + clean));
    });
  }

  function sendBgMessage(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            resolve({ ok: false });
            return;
          }
          resolve(res || { ok: false });
        });
      } catch (_) {
        resolve({ ok: false });
      }
    });
  }

  function getActiveTab() {
    if (!mediaState || !Array.isArray(mediaState.tabs) || !mediaState.tabs.length) return null;
    return mediaState.tabs.find((t) => t.tabId === mediaState.activeTabId) || mediaState.tabs[0];
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function clampDiscPos(x, y) {
    const sz = discPx();
    const maxX = Math.max(MARGIN, window.innerWidth - sz - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - sz - MARGIN);
    return {
      x: Math.round(Math.min(Math.max(MARGIN, x), maxX)),
      y: Math.round(Math.min(Math.max(MARGIN, y), maxY)),
    };
  }

  function snapToEdgeMagnet(x, y) {
    const sz = discPx();
    const maxX = Math.max(MARGIN, window.innerWidth - sz - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - sz - MARGIN);
    let nx = x;
    let ny = y;
    if (nx - MARGIN <= SNAP_MAGNET_PX) nx = MARGIN;
    else if (maxX - nx <= SNAP_MAGNET_PX) nx = maxX;
    if (ny - MARGIN <= SNAP_MAGNET_PX) ny = MARGIN;
    else if (maxY - ny <= SNAP_MAGNET_PX) ny = maxY;
    return clampDiscPos(nx, ny);
  }

  function defaultDiscPos() {
    const sz = discPx();
    return {
      x: Math.max(MARGIN, window.innerWidth - sz - 20),
      y: Math.max(MARGIN, window.innerHeight - sz - 24),
    };
  }

  function applyRootTransform(x, y, animate = false) {
    if (!rootEl) return;
    currentPos = clampDiscPos(x, y);
    if (animate) {
      rootEl.classList.add('is-snapping');
      clearTimeout(snapAnimTimer);
      snapAnimTimer = setTimeout(() => rootEl?.classList.remove('is-snapping'), 260);
    }
    rootEl.style.transform = `translate3d(${currentPos.x}px, ${currentPos.y}px, 0)`;
    updateSquirclePlacement();
  }

  function updateSquirclePlacement() {
    if (!squircleEl) return;
    const sz = discPx();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cx = currentPos.x + sz / 2;
    const cy = currentPos.y + sz / 2;

    let leftOff = Math.round((sz - DECK_W) / 2);
    let topOff = Math.round((sz - DECK_H) / 2);

    const absLeft = currentPos.x + leftOff;
    if (absLeft < MARGIN) leftOff += (MARGIN - absLeft);
    else if (absLeft + DECK_W > vw - MARGIN) leftOff -= (absLeft + DECK_W - (vw - MARGIN));

    const absTop = currentPos.y + topOff;
    if (absTop < MARGIN) topOff += (MARGIN - absTop);
    else if (absTop + DECK_H > vh - MARGIN) topOff -= (absTop + DECK_H - (vh - MARGIN));

    const ox = cx < vw * 0.34 ? 'left' : (cx > vw * 0.66 ? 'right' : 'center');
    const oy = cy < vh * 0.34 ? 'top' : (cy > vh * 0.66 ? 'bottom' : 'center');
    squircleEl.style.transformOrigin = `${oy} ${ox}`;
    squircleEl.style.left = `${leftOff}px`;
    squircleEl.style.top = `${topOff}px`;
  }

  function applyPrefsToDom() {
    if (!rootEl) return;
    const sz = discPx();
    rootEl.dataset.theme = prefs.theme;
    rootEl.dataset.size = prefs.size;
    rootEl.style.setProperty('--disc-sz', `${sz}px`);
    if (menuEl) menuEl.dataset.theme = prefs.theme;
    const target = prefs.pos ? clampDiscPos(prefs.pos.x, prefs.pos.y) : defaultDiscPos();
    applyRootTransform(target.x, target.y, false);
    updateDiscRingGeometry();
    syncMenuState();
  }

  function setExpanded(next) {
    if (expanded === next) return;
    expanded = next;
    if (!expanded) {
      mixerOpen = false;
      mixerScrubbing = false;
      syncMixerVisibility();
    }
    if (expanded) closeMenu();
    if (rootEl) {
      updateSquirclePlacement();
      rootEl.classList.toggle('is-expanded', expanded);
    }
    if (expanded) {
      sendBgMessage({ type: 'HD_MEDIA_GET_STATE' }).then((res) => {
        if (res && res.ok && res.state) {
          mediaState = res.state;
          lastStateUpdatedAt = Date.now();
          renderMedia();
        }
      });
    }
  }

  function syncMixerVisibility() {
    if (!squircleEl) return;
    squircleEl.classList.toggle('is-mixer', mixerOpen);
    if (sqMixerView) sqMixerView.hidden = !mixerOpen;
    if (sqMixerBtn) sqMixerBtn.classList.toggle('is-active', mixerOpen);
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderMixerList() {
    if (!sqMixerList) return;
    const tabs = Array.isArray(mediaState.tabs) ? mediaState.tabs : [];
    const active = getActiveTab();
    if (sqMixerHeadLbl) {
      sqMixerHeadLbl.textContent = tabs.length > 1 ? `Потоки (${tabs.length})` : 'Активный поток';
    }
    if (sqMixerBtn) {
      const lbl = sqMixerBtn.querySelector('.sq-mixer-lbl');
      if (lbl) lbl.textContent = mixerOpen ? 'Плеер' : (tabs.length > 1 ? `Микшер · ${tabs.length}` : 'Микшер');
    }
    syncMixerVisibility();
    if (!mixerOpen || mixerScrubbing) return;

    sqMixerList.innerHTML = tabs.map((t) => {
      const isAct = active && t.tabId === active.tabId;
      const playing = Boolean(t.isPlaying && !t.muted);
      const effVol = t.muted ? 0 : Math.max(0, Math.min(250, Math.round(Number(t.volume ?? 100))));
      const pctBar = Math.min(100, Math.round((effVol / 250) * 100));
      const thumb = t.artwork || t.favIconUrl || '';
      const label = t.title || t.sourceName || t.host || 'Вкладка';
      return `
        <div class="sq-mix-card${isAct ? ' is-active' : ''}" data-tab-id="${t.tabId}">
          <div class="sq-mix-top">
            <button type="button" class="sq-mix-pick" data-mix-act="select" data-tab-id="${t.tabId}" title="${escHtml(label)}">
              <span class="sq-mix-thumb">${thumb ? `<img src="${escHtml(thumb)}" alt="">` : SVG.note}</span>
              <span class="sq-mix-title">${escHtml(label)}</span>
            </button>
            <button type="button" class="sq-mix-act" data-mix-act="play" data-tab-id="${t.tabId}" title="${playing ? 'Пауза' : 'Воспроизвести'}">${playing ? SVG.pause : SVG.play}</button>
            <button type="button" class="sq-mix-act${(t.muted || effVol === 0) ? ' is-muted' : ''}" data-mix-act="mute" data-tab-id="${t.tabId}" title="${t.muted ? 'Включить звук' : 'Заглушить'}">${(t.muted || effVol === 0) ? SVG.volMute : SVG.volHigh}</button>
          </div>
          <div class="sq-mix-vol-row">
            <input type="range" class="sq-mix-range" min="0" max="250" step="1" value="${effVol}" style="--vol-pct:${pctBar}%" data-tab-id="${t.tabId}" aria-label="Громкость ${escHtml(label)}">
            <span class="sq-mix-val${effVol > 100 ? ' is-boost' : ''}">${effVol}%</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function triggerVolumeHud(volPercent, muted) {
    if (!rootEl) return;
    const eff = muted ? 0 : Math.max(0, Math.min(250, Math.round(volPercent)));
    const iconSvg = eff === 0 ? SVG.volMute : (eff < 50 ? SVG.volLow : SVG.volHigh);
    if (discHudIco) discHudIco.innerHTML = iconSvg;
    if (discHudPct) discHudPct.textContent = `${eff}%`;
    if (sqHudIco) sqHudIco.innerHTML = iconSvg;
    if (sqHudPct) sqHudPct.textContent = `${eff}%`;

    rootEl.classList.add('is-volume-hud');
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => {
      rootEl?.classList.remove('is-volume-hud');
    }, 1150);
  }

  function closeMenu() {
    if (!menuOpen) return;
    menuOpen = false;
    if (menuEl) {
      menuEl.classList.remove('is-open');
      menuEl.hidden = true;
    }
  }

  function detectActiveSnap() {
    const sz = discPx();
    const maxX = Math.max(MARGIN, window.innerWidth - sz - MARGIN);
    const maxY = Math.max(MARGIN, window.innerHeight - sz - MARGIN);
    const tol = 18;
    const atL = Math.abs(currentPos.x - MARGIN) <= tol;
    const atR = Math.abs(currentPos.x - maxX) <= tol;
    const atT = Math.abs(currentPos.y - MARGIN) <= tol;
    const atB = Math.abs(currentPos.y - maxY) <= tol;
    if (atT && atL) return 'tl';
    if (atT && atR) return 'tr';
    if (atB && atL) return 'bl';
    if (atB && atR) return 'br';
    const midX = Math.round((window.innerWidth - sz) / 2);
    const midY = Math.round((window.innerHeight - sz) / 2);
    if (Math.abs(currentPos.x - midX) <= tol && Math.abs(currentPos.y - midY) <= tol) return 'center';
    return '';
  }

  function setImgThumbSafe(containerEl, srcUrl) {
    if (!containerEl) return;
    if (!srcUrl) {
      containerEl.innerHTML = SVG.note;
      return;
    }
    const img = document.createElement('img');
    img.alt = '';
    img.src = srcUrl;
    img.addEventListener('error', () => {
      if (containerEl) containerEl.innerHTML = SVG.note;
    }, { once: true });
    containerEl.replaceChildren(img);
  }

  function syncMenuState() {
    if (!menuEl) return;
    menuEl.dataset.theme = prefs.theme;
    menuEl.querySelectorAll('[data-size]').forEach((b) => {
      b.classList.toggle('active', b.dataset.size === prefs.size);
    });
    menuEl.querySelectorAll('[data-theme]').forEach((b) => {
      b.classList.toggle('active', b.dataset.theme === prefs.theme);
    });
    const activeSnap = detectActiveSnap();
    menuEl.querySelectorAll('[data-snap]').forEach((b) => {
      b.classList.toggle('active', Boolean(activeSnap && b.dataset.snap === activeSnap));
    });

    // Multi-tab selector strip inside RMB menu
    const tabsWrap = menuEl.querySelector('.m-tabs-section');
    const tabsList = menuEl.querySelector('.m-tabs-list');
    const tabs = Array.isArray(mediaState?.tabs) ? mediaState.tabs : [];
    const active = getActiveTab();
    if (tabsWrap && tabsList) {
      if (tabs.length > 1) {
        tabsWrap.hidden = false;
        tabsList.replaceChildren();
        tabs.slice(0, 5).forEach((t) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `m-tab-chip${active && t.tabId === active.tabId ? ' active' : ''}`;
          btn.dataset.selectTab = String(t.tabId);
          btn.title = `${t.sourceName || 'Вкладка'}: ${t.title || ''}`;
          const dot = document.createElement('span');
          dot.className = `m-tab-dot${t.isPlaying && !t.muted ? ' is-live' : ''}`;
          const lbl = document.createElement('span');
          lbl.className = 'm-tab-name';
          lbl.textContent = t.sourceName || t.host || 'Вкладка';
          btn.append(dot, lbl);
          tabsList.appendChild(btn);
        });
      } else {
        tabsWrap.hidden = true;
      }
    }

    if (active) {
      const mThumb = menuEl.querySelector('.m-thumb');
      const mTitle = menuEl.querySelector('.m-info-title');
      const mSub = menuEl.querySelector('.m-info-sub');
      const mMeta = menuEl.querySelector('.m-info-meta');
      const mRange = menuEl.querySelector('.m-vol-range');
      const mVolVal = menuEl.querySelector('.m-vol-val');
      const mVolIco = menuEl.querySelector('.m-vol-ico');
      const mMuteTab = menuEl.querySelector('[data-act="toggle-mute"]');
      const mCollapse = menuEl.querySelector('[data-act="collapse-or-close"]');

      setImgThumbSafe(mThumb, active.artwork || active.favIconUrl || '');

      const titleTxt = active.title || active.sourceName || 'Медиа';
      if (mTitle) {
        mTitle.textContent = titleTxt;
        mTitle.title = titleTxt;
      }
      const subParts = [active.artist, active.host || active.sourceName].filter(Boolean);
      if (mSub) {
        mSub.textContent = subParts.join(' · ') || 'Активная вкладка';
        mSub.title = active.tabTitle || mSub.textContent;
      }
      const effVol = active.muted ? 0 : Math.max(0, Math.min(250, Math.round(Number(active.volume ?? 100))));
      const pctBar = Math.min(100, Math.round((effVol / 250) * 100));
      const timeStr = active.duration > 0 ? `${formatTime(getLiveCurrentTime(active))} / ${formatTime(active.duration)}` : 'Поток';
      if (mMeta) mMeta.textContent = `${timeStr} · ${effVol}%`;
      if (mRange) {
        mRange.value = String(effVol);
        mRange.style.setProperty('--vol-pct', `${pctBar}%`);
      }
      if (mVolVal) {
        mVolVal.textContent = `${effVol}%`;
        mVolVal.classList.toggle('is-boost', effVol > 100);
      }
      if (mVolIco) mVolIco.innerHTML = effVol === 0 ? SVG.volMute : (effVol < 50 ? SVG.volLow : SVG.volHigh);
      if (mMuteTab) {
        mMuteTab.classList.toggle('is-muted', Boolean(active.muted || effVol === 0));
        mMuteTab.title = active.muted ? 'Включить звук вкладки' : 'Заглушить вкладку';
      }
      if (mCollapse) mCollapse.textContent = expanded ? 'Свернуть в диск' : 'Скрыть плеер';
    }
  }

  function openMenuAt(clientX, clientY) {
    if (!menuEl) return;
    syncMenuState();
    menuEl.hidden = false;
    menuEl.classList.remove('is-open');
    menuOpen = true;

    const mw = menuEl.offsetWidth || 268;
    const mh = menuEl.offsetHeight || 340;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let x = clientX + 6;
    if (x + mw > vw - MARGIN) x = clientX - mw - 6;
    x = Math.min(Math.max(MARGIN, x), Math.max(MARGIN, vw - mw - MARGIN));

    let y = clientY + 8;
    let originY = 'top';
    if (y + mh > vh - MARGIN) {
      y = Math.max(MARGIN, clientY - mh - 8);
      originY = 'bottom';
    }
    y = Math.min(Math.max(MARGIN, y), Math.max(MARGIN, vh - mh - MARGIN));

    const originX = clientX > x + mw * 0.5 ? 'right' : 'left';
    menuEl.style.transformOrigin = `${originY} ${originX}`;
    menuEl.style.left = `${Math.round(x)}px`;
    menuEl.style.top = `${Math.round(y)}px`;

    requestAnimationFrame(() => {
      if (menuOpen && menuEl) menuEl.classList.add('is-open');
    });
  }

  function getLiveCurrentTime(tab) {
    if (!tab || !tab.duration) return 0;
    const base = Number(tab.currentTime) || 0;
    if (!tab.isPlaying || tab.muted || scrubbing) return Math.min(tab.duration, base);
    const elapsed = Math.max(0, (Date.now() - lastStateUpdatedAt) / 1000);
    return Math.min(tab.duration, base + elapsed);
  }

  function updateDiscRingGeometry() {
    if (!discRingProg) return;
    const sz = discPx();
    const r = (sz / 2) - 2.2;
    const c = 2 * Math.PI * r;
    discRingProg.setAttribute('r', String(r));
    discRingProg.setAttribute('cx', String(sz / 2));
    discRingProg.setAttribute('cy', String(sz / 2));
    discRingProg.style.strokeDasharray = `${c} ${c}`;
    const track = discEl?.querySelector('.disc-ring-track');
    if (track) {
      track.setAttribute('r', String(r));
      track.setAttribute('cx', String(sz / 2));
      track.setAttribute('cy', String(sz / 2));
    }
    updateProgressVisuals();
  }

  function updateProgressVisuals() {
    const tab = getActiveTab();
    if (!tab) return;
    const dur = Number(tab.duration) || 0;
    const cur = getLiveCurrentTime(tab);
    const pct = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;

    if (discRingProg) {
      const r = Number(discRingProg.getAttribute('r')) || 35;
      const c = 2 * Math.PI * r;
      discRingProg.style.strokeDasharray = `${c} ${c}`;
      discRingProg.style.strokeDashoffset = `${c * (1 - pct)}`;
    }

    if (!scrubbing) {
      if (sqScrubFill) sqScrubFill.style.width = `${(pct * 100).toFixed(2)}%`;
      if (sqScrubThumb) sqScrubThumb.style.left = `${(pct * 100).toFixed(2)}%`;
    }
    if (dur > 0) {
      const rem = Math.max(0, dur - cur);
      if (sqTimeLeft) sqTimeLeft.textContent = formatTime(cur);
      if (sqTimeRight) sqTimeRight.textContent = `-${formatTime(rem)}`;
    } else {
      if (sqTimeLeft) sqTimeLeft.textContent = 'LIVE';
      if (sqTimeRight) sqTimeRight.textContent = tab.sourceName || '';
    }
  }

  function copyWithButtonFeedback(btn, text, origLabel) {
    if (!text || !btn) return;
    const okFn = () => {
      const prev = copyFeedbackTimers.get(btn);
      if (prev) clearTimeout(prev);
      btn.classList.add('is-ok');
      btn.innerHTML = `${SVG.check}<span>Готово</span>`;
      copyFeedbackTimers.set(btn, setTimeout(() => {
        btn.classList.remove('is-ok');
        btn.innerHTML = `${SVG.copy}<span>${origLabel}</span>`;
      }, 1400));
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(okFn).catch(() => {});
    }
  }

  function ensureHost() {
    if (hostEl && hostEl.isConnected) return;
    document.querySelectorAll('#hd-media-vinyl-host').forEach((node) => {
      try { node.remove(); } catch (_) {}
    });

    hostEl = document.createElement('div');
    hostEl.id = 'hd-media-vinyl-host';
    hostEl.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483646;pointer-events:none;';
    shadow = hostEl.attachShadow({ mode: 'open' });

    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }

        .root {
          --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
          --ease-spring: cubic-bezier(0.22, 1.08, 0.36, 1);
          --ease-arm: cubic-bezier(0.32, 0.72, 0, 1);
          --disc-sz: 76px;

          /* Obsidian Studio Dark */
          --casing: #0A0A0D;
          --casing-elev: rgba(255, 255, 255, 0.08);
          --casing-elev-hover: rgba(255, 255, 255, 0.14);
          --border: rgba(255, 255, 255, 0.11);
          --border-strong: rgba(255, 255, 255, 0.22);
          --ink: #FAFAFC;
          --ink-muted: rgba(255, 255, 255, 0.56);
          --track: rgba(255, 255, 255, 0.14);
          --arc: #FFFFFF;
          --needle-dot: #EF4444;
          --arm-metal: linear-gradient(135deg, #F3F4F6 0%, #9CA3AF 100%);
          --shadow: 0 24px 58px rgba(0, 0, 0, 0.62), 0 4px 16px rgba(0, 0, 0, 0.38);

          position: fixed;
          top: 0;
          left: 0;
          width: var(--disc-sz);
          height: var(--disc-sz);
          pointer-events: none;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", Roboto, sans-serif;
          -webkit-font-smoothing: antialiased;
          will-change: transform;
        }
        .root.is-snapping {
          transition: transform 250ms var(--ease-arm);
        }

        .root[data-theme="light"] {
          --casing: #F6F6F9;
          --casing-elev: rgba(17, 17, 20, 0.06);
          --casing-elev-hover: rgba(17, 17, 20, 0.12);
          --border: rgba(17, 17, 20, 0.11);
          --border-strong: rgba(17, 17, 20, 0.22);
          --ink: #111115;
          --ink-muted: rgba(17, 17, 20, 0.55);
          --track: rgba(17, 17, 20, 0.12);
          --arc: #111115;
          --needle-dot: #E02424;
          --arm-metal: linear-gradient(135deg, #52525B 0%, #18181B 100%);
          --shadow: 0 20px 48px rgba(17, 17, 20, 0.18), 0 4px 12px rgba(17, 17, 20, 0.09);
        }

        /* ==================== STATE A: COMPACT TURNTABLE DISC ==================== */
        .disc {
          position: relative;
          width: var(--disc-sz);
          height: var(--disc-sz);
          border-radius: 50%;
          pointer-events: auto;
          cursor: grab;
          display: grid;
          place-items: center;
          user-select: none;
          -webkit-user-select: none;
          touch-action: none;
          background: var(--casing);
          box-shadow: var(--shadow), 0 0 0 1px var(--border);
          transition: transform 180ms var(--ease-out), opacity 160ms var(--ease-out);
        }
        .root.is-dragging .disc { cursor: grabbing; transform: scale(1.06); }
        .root.is-expanded .disc {
          opacity: 0;
          transform: scale(0.90);
          pointer-events: none;
        }

        .disc-ring {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          transform: rotate(-90deg);
          pointer-events: none;
        }
        .disc-ring-track {
          fill: none;
          stroke: var(--track);
          stroke-width: 2.5;
        }
        .disc-ring-prog {
          fill: none;
          stroke: var(--arc);
          stroke-width: 2.5;
          stroke-linecap: round;
          transition: stroke-dashoffset 220ms linear;
        }

        .vinyl-platter {
          position: relative;
          width: calc(100% - 8px);
          height: calc(100% - 8px);
          border-radius: 50%;
          background:
            radial-gradient(circle at center, transparent 32%, rgba(255,255,255,0.06) 33%, transparent 34%),
            radial-gradient(circle at center, transparent 48%, rgba(255,255,255,0.05) 49%, transparent 50%),
            radial-gradient(circle at center, transparent 64%, rgba(255,255,255,0.045) 65%, transparent 66%),
            radial-gradient(circle at center, transparent 80%, rgba(255,255,255,0.04) 81%, transparent 82%),
            #09090C;
          display: grid;
          place-items: center;
          animation: hdVinylSpin 11s linear infinite;
          animation-play-state: paused;
          will-change: transform;
          pointer-events: none;
        }
        .root[data-theme="light"] .vinyl-platter {
          background:
            radial-gradient(circle at center, transparent 32%, rgba(0,0,0,0.08) 33%, transparent 34%),
            radial-gradient(circle at center, transparent 48%, rgba(0,0,0,0.065) 49%, transparent 50%),
            radial-gradient(circle at center, transparent 64%, rgba(0,0,0,0.055) 65%, transparent 66%),
            radial-gradient(circle at center, transparent 80%, rgba(0,0,0,0.045) 81%, transparent 82%),
            #E5E5EA;
        }
        .root.is-playing .vinyl-platter { animation-play-state: running; }
        @keyframes hdVinylSpin {
          from { transform: rotate(0deg); }
          to   { transform: rotate(360deg); }
        }

        /* Stationary anisotropic vinyl sheen (real light stays fixed as record spins!) */
        .vinyl-sheen {
          position: absolute;
          inset: 4px;
          border-radius: 50%;
          background: conic-gradient(
            from 35deg,
            transparent 0deg,
            rgba(255, 255, 255, 0.14) 24deg,
            transparent 58deg,
            transparent 180deg,
            rgba(255, 255, 255, 0.10) 204deg,
            transparent 238deg,
            transparent 360deg
          );
          pointer-events: none;
          mix-blend-mode: screen;
        }
        .root[data-theme="light"] .vinyl-sheen {
          mix-blend-mode: soft-light;
          opacity: 0.75;
        }

        .vinyl-hub {
          position: relative;
          width: 44%;
          height: 44%;
          border-radius: 50%;
          overflow: hidden;
          background: #151519;
          border: 1px solid rgba(255, 255, 255, 0.18);
          display: grid;
          place-items: center;
          color: #FFFFFF;
          box-shadow: inset 0 0 0 2px rgba(0, 0, 0, 0.25);
        }
        .root[data-theme="light"] .vinyl-hub {
          background: #FFFFFF;
          border-color: rgba(17, 17, 20, 0.16);
          color: #111115;
          box-shadow: none;
        }
        .vinyl-hub::after {
          content: "";
          position: absolute;
          width: 20%;
          height: 20%;
          border-radius: 50%;
          background: var(--casing);
          border: 1px solid var(--border-strong);
          pointer-events: none;
        }
        .vinyl-art { width: 100%; height: 100%; object-fit: cover; display: block; }
        .vinyl-art[hidden] { display: none; }
        .vinyl-note { width: 52%; height: 52%; display: grid; place-items: center; }
        .vinyl-note[hidden] { display: none; }
        .vinyl-note svg { width: 100%; height: 100%; }

        /* Pivoting Miniature Tonearm on Compact Disc */
        .disc-tonearm {
          position: absolute;
          top: 5px;
          right: 6px;
          width: 24px;
          height: 28px;
          transform-origin: 82% 16%;
          transform: rotate(-30deg);
          transition: transform 340ms var(--ease-arm), opacity 160ms ease;
          pointer-events: none;
          filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
          z-index: 2;
        }
        .root.is-playing .disc-tonearm {
          transform: rotate(0deg);
        }
        .root.is-volume-hud .disc-tonearm {
          opacity: 0.18;
        }
        .tonearm-pivot {
          position: absolute;
          top: 1px;
          right: 1px;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--arm-metal);
          border: 1px solid rgba(0, 0, 0, 0.45);
        }
        .tonearm-rod {
          position: absolute;
          top: 6px;
          right: 4px;
          width: 2px;
          height: 17px;
          border-radius: 99px;
          background: var(--arm-metal);
          transform: rotate(22deg);
          transform-origin: top center;
        }
        .tonearm-head {
          position: absolute;
          bottom: 2px;
          left: 4px;
          width: 6px;
          height: 7px;
          border-radius: 2px;
          background: #1C1C22;
          border: 1px solid rgba(255, 255, 255, 0.35);
          transform: rotate(22deg);
        }
        .tonearm-head::after {
          content: "";
          position: absolute;
          bottom: 1.5px;
          left: 1.5px;
          width: 2px;
          height: 2px;
          border-radius: 50%;
          background: var(--needle-dot);
        }

        /* Center hover Play/Pause button on compact disc */
        .disc-center-btn {
          all: unset;
          box-sizing: border-box;
          position: absolute;
          width: 46%;
          height: 46%;
          border-radius: 50%;
          display: grid;
          place-items: center;
          background: rgba(8, 8, 11, 0.78);
          color: #FFFFFF;
          cursor: pointer;
          opacity: 0;
          transform: scale(0.88);
          transition: opacity 140ms var(--ease-out), transform 140ms var(--ease-out);
          backdrop-filter: blur(6px);
          z-index: 3;
        }
        .root[data-theme="light"] .disc-center-btn {
          background: rgba(250, 250, 252, 0.90);
          color: #111115;
          border: 1px solid rgba(17, 17, 20, 0.14);
        }
        .disc-center-btn svg { width: 48%; height: 48%; }
        .disc-center-btn:active { transform: scale(0.84); }
        @media (hover: hover) and (pointer: fine) {
          .root:not(.is-dragging):not(.is-volume-hud) .disc:hover .disc-center-btn,
          .disc-center-btn:focus-visible {
            opacity: 1;
            transform: scale(1);
          }
        }

        /* Compact Disc Volume HUD overlay */
        .disc-hud {
          position: absolute;
          inset: 4px;
          border-radius: 50%;
          background: var(--casing);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1px;
          color: var(--ink);
          opacity: 0;
          transform: scale(0.94);
          pointer-events: none;
          z-index: 4;
          transition: opacity 140ms var(--ease-out), transform 140ms var(--ease-out);
        }
        .root.is-volume-hud .disc-hud {
          opacity: 1;
          transform: scale(1);
        }
        .disc-hud-ico { width: 16px; height: 16px; display: grid; place-items: center; }
        .disc-hud-ico svg { width: 100%; height: 100%; }
        .disc-hud-pct {
          font-size: 12px;
          font-weight: 700;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }

        .disc-count {
          position: absolute;
          top: -3px;
          left: -3px;
          min-width: 18px;
          height: 18px;
          padding: 0 5px;
          border-radius: 99px;
          background: var(--casing);
          color: var(--ink);
          border: 1px solid var(--border-strong);
          font-size: 10px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
          z-index: 5;
        }
        .disc-count[hidden] { display: none; }

        /* ==================== STATE B: POCKET TURNTABLE DECK ==================== */
        .squircle {
          position: absolute;
          width: ${DECK_W}px;
          height: ${DECK_H}px;
          border-radius: 30px;
          background: var(--casing);
          color: var(--ink);
          border: 1px solid var(--border);
          box-shadow: var(--shadow);
          overflow: hidden;
          user-select: none;
          -webkit-user-select: none;
          cursor: grab;
          touch-action: none;
          display: flex;
          flex-direction: column;
          padding: 11px 13px 12px;
          gap: 7px;

          opacity: 0;
          transform: scale(0.94);
          pointer-events: none;
          transition:
            transform 170ms var(--ease-out),
            opacity 150ms var(--ease-out);
        }
        .root.is-dragging .squircle { cursor: grabbing; }
        .root.is-expanded .squircle {
          opacity: 1;
          transform: scale(1);
          pointer-events: auto;
          transition:
            transform 220ms var(--ease-spring),
            opacity 180ms var(--ease-out);
        }

        /* Ambient blurred album artwork wash */
        .sq-aura {
          position: absolute;
          inset: -24px;
          pointer-events: none;
          overflow: hidden;
          opacity: 0.28;
          filter: blur(28px) saturate(1.5);
          transform: translateZ(0);
        }
        .root[data-theme="light"] .sq-aura { opacity: 0.18; }
        .sq-aura-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .sq-aura-img[hidden] { display: none; }

        /* Top bar */
        .sq-topbar {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          min-height: 24px;
        }
        .sq-corner-tl {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          flex: 1 1 auto;
          background: none;
          border: 0;
          padding: 2px 4px 2px 2px;
          border-radius: 8px;
          color: var(--ink-muted);
          cursor: pointer;
          transition: background-color 120ms ease;
        }
        .sq-corner-tl:hover { background: var(--casing-elev); }
        .sq-corner-tl:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
        .sq-mini-art {
          width: 19px;
          height: 19px;
          border-radius: 5px;
          background: var(--casing-elev);
          border: 1px solid var(--border);
          overflow: hidden;
          flex-shrink: 0;
          display: grid;
          place-items: center;
          color: var(--ink);
        }
        .sq-mini-art img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .sq-mini-art img[hidden], .sq-mini-note[hidden] { display: none; }
        .sq-mini-note { width: 11px; height: 11px; display: grid; place-items: center; }
        .sq-mini-note svg { width: 100%; height: 100%; }
        .sq-source {
          font-size: 11px;
          font-weight: 600;
          color: var(--ink-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .sq-tab-pill {
          font-size: 9.5px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          padding: 1px 5px;
          border-radius: 5px;
          background: var(--casing-elev);
          color: var(--ink);
          flex-shrink: 0;
        }
        .sq-tab-pill[hidden] { display: none; }

        .sq-top-acts {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          flex-shrink: 0;
        }
        .sq-ico-btn {
          all: unset;
          box-sizing: border-box;
          width: 24px;
          height: 24px;
          border-radius: 7px;
          display: inline-grid;
          place-items: center;
          color: var(--ink-muted);
          cursor: pointer;
          transition: color 120ms ease, background-color 120ms ease, transform 120ms var(--ease-out);
        }
        .sq-ico-btn svg { width: 14px; height: 14px; }
        .sq-ico-btn:active { transform: scale(0.9); }
        .sq-ico-btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 1px; }
        @media (hover: hover) and (pointer: fine) {
          .sq-ico-btn:hover { color: var(--ink); background: var(--casing-elev); }
        }

        /* Turntable Stage inside Deck */
        .sq-stage {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out);
        }
        .root.is-volume-hud .sq-stage {
          opacity: 0.14;
          transform: scale(0.96);
          pointer-events: none;
        }

        .sq-deck-well {
          position: relative;
          width: 84px;
          height: 84px;
          border-radius: 50%;
          padding: 5px;
          background: var(--casing-elev);
          border: 1px solid var(--border);
          display: grid;
          place-items: center;
        }
        .sq-vinyl-btn {
          all: unset;
          position: relative;
          width: 100%;
          height: 100%;
          border-radius: 50%;
          cursor: pointer;
          display: grid;
          place-items: center;
          overflow: hidden;
          background:
            radial-gradient(circle at center, transparent 36%, rgba(255,255,255,0.06) 37%, transparent 38%),
            radial-gradient(circle at center, transparent 54%, rgba(255,255,255,0.05) 55%, transparent 56%),
            radial-gradient(circle at center, transparent 72%, rgba(255,255,255,0.045) 73%, transparent 74%),
            #09090C;
          box-shadow: 0 6px 18px rgba(0, 0, 0, 0.36);
        }
        .root[data-theme="light"] .sq-vinyl-btn {
          background:
            radial-gradient(circle at center, transparent 36%, rgba(0,0,0,0.07) 37%, transparent 38%),
            radial-gradient(circle at center, transparent 54%, rgba(0,0,0,0.06) 55%, transparent 56%),
            radial-gradient(circle at center, transparent 72%, rgba(0,0,0,0.05) 73%, transparent 74%),
            #E5E5EA;
        }
        .sq-vinyl-spin {
          width: 100%;
          height: 100%;
          display: grid;
          place-items: center;
          animation: hdVinylSpin 11s linear infinite;
          animation-play-state: paused;
          will-change: transform;
        }
        .root.is-playing .sq-vinyl-spin { animation-play-state: running; }
        .sq-deck-hub {
          width: 48%;
          height: 48%;
          border-radius: 50%;
          overflow: hidden;
          background: #17171C;
          border: 1px solid rgba(255, 255, 255, 0.22);
          display: grid;
          place-items: center;
          color: #FFFFFF;
        }
        .root[data-theme="light"] .sq-deck-hub {
          background: #FFFFFF;
          border-color: rgba(17, 17, 20, 0.16);
          color: #111115;
        }
        .sq-deck-art { width: 100%; height: 100%; object-fit: cover; display: block; }
        .sq-deck-art[hidden], .sq-deck-note[hidden] { display: none; }
        .sq-deck-note { width: 54%; height: 54%; display: grid; place-items: center; }
        .sq-deck-note svg { width: 100%; height: 100%; }

        .sq-deck-hover-play {
          position: absolute;
          inset: 0;
          border-radius: 50%;
          background: rgba(10, 10, 13, 0.56);
          color: #FFFFFF;
          display: grid;
          place-items: center;
          opacity: 0;
          transition: opacity 140ms ease;
        }
        .sq-deck-hover-play svg { width: 24px; height: 24px; }
        .sq-vinyl-btn:hover .sq-deck-hover-play,
        .sq-vinyl-btn:focus-visible .sq-deck-hover-play { opacity: 1; }

        .sq-tonearm {
          position: absolute;
          top: -3px;
          right: -6px;
          width: 28px;
          height: 40px;
          transform-origin: 78% 15%;
          transform: rotate(-30deg);
          transition: transform 340ms var(--ease-arm);
          pointer-events: none;
          filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.45));
          z-index: 3;
        }
        .root.is-playing .sq-tonearm { transform: rotate(2deg); }
        .sq-tonearm-pivot {
          position: absolute;
          top: 2px;
          right: 2px;
          width: 11px;
          height: 11px;
          border-radius: 50%;
          background: var(--arm-metal);
          border: 1px solid rgba(0, 0, 0, 0.45);
        }
        .sq-tonearm-rod {
          position: absolute;
          top: 8px;
          right: 6px;
          width: 2.5px;
          height: 25px;
          border-radius: 99px;
          background: var(--arm-metal);
          transform: rotate(20deg);
          transform-origin: top center;
        }
        .sq-tonearm-head {
          position: absolute;
          bottom: 2px;
          left: 4px;
          width: 7px;
          height: 9px;
          border-radius: 2px;
          background: #1C1C22;
          border: 1px solid rgba(255, 255, 255, 0.35);
          transform: rotate(20deg);
        }
        .sq-tonearm-head::after {
          content: "";
          position: absolute;
          bottom: 2px;
          left: 2px;
          width: 2.5px;
          height: 2.5px;
          border-radius: 50%;
          background: var(--needle-dot);
        }

        /* Live 5-bar micro EQ flanking the deck */
        .sq-eq {
          position: absolute;
          bottom: 4px;
          left: -26px;
          display: inline-flex;
          align-items: flex-end;
          gap: 2px;
          height: 14px;
          pointer-events: none;
        }
        .sq-eq i {
          display: block;
          width: 2.5px;
          height: 4px;
          border-radius: 99px;
          background: var(--ink-muted);
          opacity: 0.45;
          transform-origin: bottom center;
        }
        .root.is-playing .sq-eq i {
          background: var(--ink);
          opacity: 0.85;
          animation: hdEqBounce 900ms ease-in-out infinite alternate;
        }
        .root.is-playing .sq-eq i:nth-child(1) { height: 9px; animation-delay: 0ms; }
        .root.is-playing .sq-eq i:nth-child(2) { height: 14px; animation-delay: 160ms; }
        .root.is-playing .sq-eq i:nth-child(3) { height: 7px; animation-delay: 320ms; }
        .root.is-playing .sq-eq i:nth-child(4) { height: 12px; animation-delay: 90ms; }
        @keyframes hdEqBounce {
          from { transform: scaleY(0.32); }
          to   { transform: scaleY(1); }
        }

        /* Track Metadata */
        .sq-meta {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
          text-align: center;
          padding: 0 4px;
        }
        .sq-meta.is-sliding { animation: hdTrackSlide 180ms var(--ease-out); }
        @keyframes hdTrackSlide {
          from { opacity: 0; transform: translateX(10px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .sq-title-wrap {
          width: 100%;
          overflow: hidden;
          white-space: nowrap;
        }
        .sq-title-wrap.is-marquee {
          -webkit-mask-image: linear-gradient(90deg, transparent, #000 10px, #000 calc(100% - 10px), transparent);
          mask-image: linear-gradient(90deg, transparent, #000 10px, #000 calc(100% - 10px), transparent);
        }
        .sq-title {
          display: inline-block;
          font-size: 13px;
          font-weight: 650;
          line-height: 1.25;
          color: var(--ink);
        }
        .sq-title-wrap.is-marquee .sq-title {
          padding-left: 14px;
          animation: hdMarquee 10s linear infinite;
        }
        @keyframes hdMarquee {
          0%, 15%   { transform: translateX(0); }
          85%, 100% { transform: translateX(calc(-100% + 206px)); }
        }
        .sq-artist {
          width: 100%;
          font-size: 11px;
          font-weight: 500;
          line-height: 1.2;
          color: var(--ink-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        /* Transport Row (-10s · Prev · Play · Next · +10s) */
        .sq-transport {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
        }
        .sq-t-btn {
          all: unset;
          box-sizing: border-box;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: inline-grid;
          place-items: center;
          color: var(--ink-muted);
          cursor: pointer;
          transition: transform 120ms var(--ease-out), color 120ms ease, background-color 120ms ease;
        }
        .sq-t-btn svg { width: 16px; height: 16px; display: block; }
        .sq-t-btn.is-step svg { width: 17px; height: 17px; }
        .sq-t-btn.is-play {
          width: 38px;
          height: 38px;
          background: var(--ink);
          color: var(--casing);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
        }
        .sq-t-btn.is-play svg { width: 18px; height: 18px; }
        .sq-t-btn:active { transform: scale(0.90); }
        .sq-t-btn:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
        @media (hover: hover) and (pointer: fine) {
          .sq-t-btn:not(.is-play):hover { color: var(--ink); background: var(--casing-elev); }
          .sq-t-btn.is-play:hover { transform: scale(1.05); }
        }

        /* Precision Scrubber + Hover Timestamp Tip */
        .sq-scrubber-bar {
          position: relative;
          z-index: 2;
          width: 100%;
          display: flex;
          align-items: center;
          gap: 7px;
        }
        .sq-time {
          font-size: 9.5px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--ink-muted);
          flex-shrink: 0;
        }
        .sq-scrub-track {
          position: relative;
          flex: 1;
          height: 14px;
          display: flex;
          align-items: center;
          cursor: pointer;
          touch-action: none;
        }
        .sq-scrub-rail {
          width: 100%;
          height: 3px;
          border-radius: 99px;
          background: var(--track);
          position: relative;
          transition: height 120ms ease;
        }
        .sq-scrub-track:hover .sq-scrub-rail { height: 4px; }
        .sq-scrub-fill {
          position: absolute;
          left: 0;
          top: 0;
          bottom: 0;
          width: 0%;
          border-radius: 99px;
          background: var(--arc);
        }
        .sq-scrub-thumb {
          position: absolute;
          top: 50%;
          left: 0%;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: var(--arc);
          transform: translate(-50%, -50%);
          transition: transform 120ms var(--ease-out);
        }
        .sq-scrub-track:hover .sq-scrub-thumb { transform: translate(-50%, -50%) scale(1.3); }
        .sq-scrub-tip {
          position: absolute;
          bottom: 16px;
          left: 0;
          transform: translateX(-50%);
          padding: 2px 5px;
          border-radius: 5px;
          background: var(--ink);
          color: var(--casing);
          font-size: 9px;
          font-weight: 700;
          font-variant-numeric: tabular-nums;
          pointer-events: none;
          opacity: 0;
          transition: opacity 100ms ease;
        }
        .sq-scrub-tip.is-show { opacity: 1; }

        /* Inline Deck Volume Strip */
        .sq-vol-bar {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 4px 8px;
          border-radius: 10px;
          background: var(--casing-elev);
          border: 1px solid var(--border);
          margin-top: auto;
        }
        .sq-mute-btn {
          all: unset;
          width: 20px;
          height: 20px;
          border-radius: 6px;
          display: grid;
          place-items: center;
          color: var(--ink-muted);
          cursor: pointer;
          flex-shrink: 0;
        }
        .sq-mute-btn:hover { color: var(--ink); }
        .sq-mute-btn.is-muted { color: #EF4444; }
        .sq-mute-btn svg { width: 13px; height: 13px; }
        .sq-vol-range {
          -webkit-appearance: none;
          appearance: none;
          flex: 1;
          min-width: 0;
          height: 3.5px;
          border-radius: 99px;
          background: linear-gradient(
            to right,
            var(--ink) 0%,
            var(--ink) var(--vol-pct, 100%),
            var(--track) var(--vol-pct, 100%),
            var(--track) 100%
          );
          cursor: pointer;
        }
        .sq-vol-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: var(--ink);
          cursor: pointer;
        }
        .sq-vol-val {
          min-width: 34px;
          text-align: right;
          font-size: 10px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--ink-muted);
        }
        .sq-vol-val.is-boost {
          color: var(--arc);
          font-weight: 700;
        }
        .sq-speed-row {
          position: relative;
          z-index: 2;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          margin-top: -2px;
        }
        .sq-spd-btn {
          all: unset;
          box-sizing: border-box;
          height: 19px;
          padding: 0 7px;
          border-radius: 99px;
          display: inline-grid;
          place-items: center;
          font-size: 10px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--ink-muted);
          background: var(--casing-elev);
          border: 1px solid var(--border);
          cursor: pointer;
          transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 120ms var(--ease-out);
        }
        .sq-spd-btn:hover { color: var(--ink); }
        .sq-spd-btn:active { transform: scale(0.94); }
        .sq-spd-btn.is-active {
          background: var(--ink);
          color: var(--casing);
          border-color: var(--ink);
        }

        /* Variant A: Multi-Audio Mixer View inside Expanded Deck */
        .sq-player-view {
          display: flex;
          flex-direction: column;
          gap: 7px;
          flex: 1;
          min-height: 0;
        }
        .squircle.is-mixer .sq-player-view { display: none; }
        .sq-mixer-btn {
          all: unset;
          box-sizing: border-box;
          height: 22px;
          padding: 0 7px;
          border-radius: 99px;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 10px;
          font-weight: 600;
          color: var(--ink-muted);
          background: var(--casing-elev);
          border: 1px solid var(--border);
          cursor: pointer;
          transition: color 120ms ease, background-color 120ms ease, border-color 120ms ease;
        }
        .sq-mixer-btn svg { width: 11px; height: 11px; flex-shrink: 0; }
        .sq-mixer-btn:hover { color: var(--ink); }
        .sq-mixer-btn.is-active {
          background: var(--ink);
          color: var(--casing);
          border-color: var(--ink);
        }
        .sq-mixer-view {
          position: relative;
          z-index: 2;
          display: flex;
          flex-direction: column;
          gap: 7px;
          flex: 1;
          min-height: 0;
        }
        .sq-mixer-view[hidden] { display: none; }
        .sq-mixer-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 10px;
          font-weight: 650;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          color: var(--ink-muted);
          padding: 0 2px;
        }
        .sq-mixer-list {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 6px;
          padding-right: 2px;
        }
        .sq-mixer-list::-webkit-scrollbar { width: 4px; }
        .sq-mixer-list::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 99px; }
        .sq-mix-card {
          display: flex;
          flex-direction: column;
          gap: 5px;
          padding: 6px 8px;
          border-radius: 11px;
          background: var(--casing-elev);
          border: 1px solid var(--border);
          transition: border-color 120ms ease;
        }
        .sq-mix-card.is-active { border-color: var(--arc); }
        .sq-mix-top {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
        }
        .sq-mix-pick {
          all: unset;
          display: flex;
          align-items: center;
          gap: 6px;
          flex: 1;
          min-width: 0;
          cursor: pointer;
        }
        .sq-mix-thumb {
          width: 18px;
          height: 18px;
          border-radius: 5px;
          overflow: hidden;
          flex-shrink: 0;
          background: var(--casing);
          display: grid;
          place-items: center;
          color: var(--ink-muted);
        }
        .sq-mix-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .sq-mix-thumb svg { width: 10px; height: 10px; }
        .sq-mix-title {
          font-size: 11px;
          font-weight: 600;
          color: var(--ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          flex: 1;
          min-width: 0;
        }
        .sq-mix-act {
          all: unset;
          width: 22px;
          height: 22px;
          border-radius: 6px;
          display: grid;
          place-items: center;
          color: var(--ink-muted);
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 100ms ease, color 100ms ease;
        }
        .sq-mix-act:hover { color: var(--ink); background: var(--track); }
        .sq-mix-act.is-muted { color: #EF4444; }
        .sq-mix-act svg { width: 12px; height: 12px; }
        .sq-mix-vol-row {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sq-mix-range {
          -webkit-appearance: none;
          appearance: none;
          flex: 1;
          min-width: 0;
          height: 3.5px;
          border-radius: 99px;
          background: linear-gradient(
            to right,
            var(--ink) 0%,
            var(--ink) var(--vol-pct, 40%),
            var(--track) var(--vol-pct, 40%),
            var(--track) 100%
          );
          cursor: pointer;
        }
        .sq-mix-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: var(--ink);
          cursor: pointer;
        }
        .sq-mix-val {
          min-width: 32px;
          text-align: right;
          font-size: 10px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--ink-muted);
        }
        .sq-mix-val.is-boost { color: var(--arc); font-weight: 700; }
        .sq-mixer-foot {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
        }
        .sq-mix-foot-btn {
          all: unset;
          box-sizing: border-box;
          height: 26px;
          padding: 0 8px;
          border-radius: 8px;
          background: var(--casing-elev);
          border: 1px solid var(--border);
          color: var(--ink-muted);
          font-size: 10.5px;
          font-weight: 600;
          text-align: center;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: color 120ms ease, background-color 120ms ease;
        }
        .sq-mix-foot-btn:hover { color: var(--ink); }

        /* State C: Deck Volume HUD */
        .sq-hud {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 6px;
          color: var(--ink);
          opacity: 0;
          transform: scale(0.94);
          pointer-events: none;
          z-index: 4;
          transition: opacity 150ms var(--ease-out), transform 150ms var(--ease-out);
        }
        .root.is-volume-hud .sq-hud {
          opacity: 1;
          transform: scale(1);
        }
        .sq-hud-ico { width: 32px; height: 32px; display: grid; place-items: center; }
        .sq-hud-ico svg { width: 100%; height: 100%; }
        .sq-hud-pct {
          font-size: 26px;
          font-weight: 700;
          line-height: 1;
          letter-spacing: -0.02em;
          font-variant-numeric: tabular-nums;
        }

        /* ==================== STATE D: APPLE/NOTHING COMPACT POPOVER MENU ==================== */
        .ctx-menu, .ctx-menu * { box-sizing: border-box; }
        .ctx-menu {
          --m-bg: rgba(14, 14, 17, 0.95);
          --m-well: rgba(255, 255, 255, 0.06);
          --m-elev: rgba(255, 255, 255, 0.09);
          --m-elev-hover: rgba(255, 255, 255, 0.16);
          --m-ink: #FAFAFC;
          --m-muted: rgba(255, 255, 255, 0.56);
          --m-border: rgba(255, 255, 255, 0.13);

          position: fixed;
          pointer-events: auto;
          width: 268px;
          max-height: calc(100vh - 28px);
          overflow-x: hidden;
          overflow-y: auto;
          padding: 10px;
          border-radius: 18px;
          background: var(--m-bg);
          backdrop-filter: blur(22px) saturate(1.25);
          -webkit-backdrop-filter: blur(22px) saturate(1.25);
          color: var(--m-ink);
          border: 1px solid var(--m-border);
          box-shadow: 0 22px 54px rgba(0, 0, 0, 0.54);
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif;
          font-size: 12px;
          display: flex;
          flex-direction: column;
          gap: 9px;
          user-select: none;
          scrollbar-width: none;
          opacity: 0;
          transform: scale(0.95);
          transition: opacity 140ms cubic-bezier(0.23, 1, 0.32, 1), transform 140ms cubic-bezier(0.23, 1, 0.32, 1);
          z-index: 10;
        }
        .ctx-menu.is-open {
          opacity: 1;
          transform: scale(1);
        }
        .ctx-menu::-webkit-scrollbar { display: none; }
        .ctx-menu[hidden] { display: none !important; }
        .ctx-menu[data-theme="light"] {
          --m-bg: rgba(250, 250, 252, 0.96);
          --m-well: rgba(17, 17, 20, 0.05);
          --m-elev: rgba(17, 17, 20, 0.07);
          --m-elev-hover: rgba(17, 17, 20, 0.13);
          --m-ink: #111115;
          --m-muted: rgba(17, 17, 20, 0.56);
          --m-border: rgba(17, 17, 20, 0.12);
          box-shadow: 0 18px 44px rgba(17, 17, 20, 0.18);
        }

        .m-track-card {
          display: flex;
          align-items: center;
          gap: 9px;
          padding: 8px;
          border-radius: 12px;
          background: var(--m-well);
          border: 1px solid var(--m-border);
          min-width: 0;
        }
        .m-thumb {
          width: 38px;
          height: 38px;
          border-radius: 9px;
          background: var(--m-elev);
          color: var(--m-muted);
          display: grid;
          place-items: center;
          flex-shrink: 0;
          overflow: hidden;
        }
        .m-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .m-thumb svg { width: 17px; height: 17px; }
        .m-info-col {
          flex: 1 1 auto;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 1px;
        }
        .m-info-title {
          font-size: 12px;
          font-weight: 600;
          line-height: 1.25;
          color: var(--m-ink);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .m-info-sub {
          font-size: 10.5px;
          line-height: 1.25;
          color: var(--m-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .m-info-meta {
          font-size: 10px;
          font-weight: 600;
          color: var(--m-muted);
          font-variant-numeric: tabular-nums;
          margin-top: 1px;
        }

        .m-tabs-section[hidden] { display: none; }
        .m-tabs-list {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
        }
        .m-tab-chip {
          all: unset;
          box-sizing: border-box;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          max-width: 118px;
          height: 24px;
          padding: 0 8px;
          border-radius: 7px;
          background: var(--m-well);
          border: 1px solid transparent;
          color: var(--m-muted);
          font-size: 10.5px;
          font-weight: 500;
          cursor: pointer;
          transition: background-color 120ms ease, color 120ms ease;
        }
        .m-tab-chip.active {
          background: var(--m-ink);
          color: var(--m-bg);
          font-weight: 600;
        }
        .m-tab-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: currentColor;
          opacity: 0.4;
          flex-shrink: 0;
        }
        .m-tab-dot.is-live { background: #34D399; opacity: 1; }
        .m-tab-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

        .m-vol-row {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 5px 8px;
          border-radius: 11px;
          background: var(--m-well);
        }
        .m-vol-mute-btn,
        .m-mute-ico-btn {
          all: unset;
          box-sizing: border-box;
          width: 24px;
          height: 24px;
          border-radius: 7px;
          background: var(--m-elev);
          color: var(--m-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          flex-shrink: 0;
          transition: background-color 120ms ease, color 120ms ease;
        }
        .m-vol-mute-btn { background: transparent; width: 20px; height: 20px; }
        .m-vol-mute-btn svg, .m-mute-ico-btn svg { width: 13px; height: 13px; }
        .m-vol-mute-btn.is-muted { color: #EF4444; }
        .m-mute-ico-btn.is-ok { color: #34D399; }
        .m-vol-range {
          -webkit-appearance: none;
          appearance: none;
          flex: 1;
          min-width: 0;
          height: 4px;
          border-radius: 99px;
          background: linear-gradient(
            to right,
            var(--m-ink) 0%,
            var(--m-ink) var(--vol-pct, 100%),
            var(--m-elev-hover) var(--vol-pct, 100%),
            var(--m-elev-hover) 100%
          );
          cursor: pointer;
        }
        .m-vol-range::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: var(--m-ink);
          cursor: pointer;
        }
        .m-vol-val {
          min-width: 34px;
          text-align: right;
          font-size: 10.5px;
          font-weight: 600;
          font-variant-numeric: tabular-nums;
          color: var(--m-muted);
        }
        .m-vol-val.is-boost {
          color: #0A84FF;
          font-weight: 700;
        }

        .m-group {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .m-lbl {
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          color: var(--m-muted);
          padding: 0 2px;
        }
        .m-snap-grid {
          display: grid;
          grid-template-columns: repeat(5, 1fr);
          gap: 4px;
        }
        .m-ctrl-pair {
          display: grid;
          grid-template-columns: 1.3fr 1fr;
          gap: 6px;
          align-items: end;
        }
        .m-seg {
          display: grid;
          grid-auto-flow: column;
          grid-auto-columns: 1fr;
          gap: 3px;
          padding: 3px;
          border-radius: 10px;
          background: var(--m-well);
        }
        .m-btn {
          all: unset;
          box-sizing: border-box;
          height: 26px;
          padding: 0 6px;
          border-radius: 7px;
          background: transparent;
          border: 1px solid transparent;
          color: var(--m-muted);
          font-size: 11px;
          font-weight: 600;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 120ms var(--ease-out);
        }
        .m-btn svg { width: 13px; height: 13px; }
        .m-snap-btn {
          all: unset;
          box-sizing: border-box;
          height: 28px;
          border-radius: 8px;
          background: var(--m-well);
          border: 1px solid transparent;
          color: var(--m-ink);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 120ms ease, border-color 120ms ease, transform 120ms var(--ease-out);
        }
        .m-snap-btn.active {
          background: var(--m-ink);
          color: var(--m-bg);
        }
        .m-snap-btn svg { width: 14px; height: 14px; }
        .m-btn:active, .m-snap-btn:active, .m-util-btn:active { transform: scale(0.95); }
        .m-btn.active {
          background: var(--m-ink);
          color: var(--m-bg);
        }

        .m-utils-row {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 4px;
        }
        .m-util-btn {
          all: unset;
          box-sizing: border-box;
          height: 28px;
          padding: 0 6px;
          border-radius: 8px;
          background: var(--m-well);
          color: var(--m-ink);
          font-size: 11px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          cursor: pointer;
          min-width: 0;
          transition: background-color 120ms ease, transform 120ms var(--ease-out);
        }
        .m-util-btn svg { width: 12px; height: 12px; color: var(--m-muted); flex-shrink: 0; }
        .m-util-btn span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .m-util-btn.is-ok svg { color: #34D399; }

        .m-foot-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          padding-top: 6px;
          border-top: 1px solid var(--m-border);
        }
        .m-foot-btn {
          all: unset;
          box-sizing: border-box;
          height: 26px;
          padding: 0 6px;
          border-radius: 8px;
          color: var(--m-muted);
          font-size: 10.5px;
          font-weight: 500;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          transition: background-color 120ms ease, color 120ms ease;
        }
        @media (hover: hover) and (pointer: fine) {
          .m-btn:not(.active):hover,
          .m-snap-btn:not(.active):hover,
          .m-util-btn:hover,
          .m-tab-chip:not(.active):hover,
          .m-mute-ico-btn:hover { background: var(--m-elev-hover); color: var(--m-ink); }
          .m-foot-btn:hover { background: var(--m-well); color: var(--m-ink); }
        }

        @media (prefers-reduced-motion: reduce) {
          .disc, .vinyl-platter, .disc-tonearm, .sq-vinyl-spin, .sq-tonearm,
          .sq-eq i, .squircle, .sq-stage, .sq-hud, .disc-hud, .ctx-menu,
          .sq-title-wrap.is-marquee .sq-title {
            animation: none !important;
            transition-duration: 1ms !important;
          }
        }
      </style>

      <div class="root" data-theme="dark" data-size="m">
        <!-- State A: Compact Floating Turntable Disc -->
        <div class="disc" role="button" tabindex="0" aria-label="Виниловый плеер Home Desk" title="Центр: пауза · Край / 2×клик: плеер · Колесо: громкость · ПКМ: меню">
          <svg class="disc-ring" aria-hidden="true">
            <circle class="disc-ring-track" cx="38" cy="38" r="35.8"></circle>
            <circle class="disc-ring-prog" cx="38" cy="38" r="35.8"></circle>
          </svg>
          <div class="vinyl-platter" aria-hidden="true">
            <div class="vinyl-hub">
              <img class="vinyl-art" alt="" hidden>
              <span class="vinyl-note">${SVG.note}</span>
            </div>
          </div>
          <div class="vinyl-sheen" aria-hidden="true"></div>
          <div class="disc-tonearm" aria-hidden="true">
            <div class="tonearm-pivot"></div>
            <div class="tonearm-rod"></div>
            <div class="tonearm-head"></div>
          </div>
          <button type="button" class="disc-center-btn" aria-label="Пауза или воспроизведение">${SVG.pause}</button>
          <div class="disc-hud" aria-hidden="true">
            <span class="disc-hud-ico">${SVG.volHigh}</span>
            <span class="disc-hud-pct">100%</span>
          </div>
          <span class="disc-count" hidden>2</span>
        </div>

        <!-- State B: Expanded Pocket Turntable Deck -->
        <section class="squircle" role="region" tabindex="0" aria-label="Виниловый плеер Home Desk">
          <div class="sq-aura" aria-hidden="true">
            <img class="sq-aura-img" alt="" hidden>
          </div>

          <div class="sq-topbar">
            <button type="button" class="sq-corner-tl" title="Источник звука (клик переключает вкладку при 2+ источниках)">
              <span class="sq-mini-art">
                <img class="sq-corner-img" alt="" hidden>
                <span class="sq-mini-note">${SVG.note}</span>
              </span>
              <span class="sq-source">Вкладка</span>
              <span class="sq-tab-pill" hidden>1/2</span>
            </button>

            <div class="sq-top-acts">
              <button type="button" class="sq-mixer-btn" title="Микшер звуков и видео" aria-label="Микшер потоков">${SVG.mixer}<span class="sq-mixer-lbl">Микшер</span></button>
              <button type="button" class="sq-ico-btn btn-jump" title="Перейти на вкладку" aria-label="Перейти на вкладку">${SVG.jump}</button>
              <button type="button" class="sq-ico-btn btn-min" title="Свернуть в диск" aria-label="Свернуть в диск">${SVG.min}</button>
              <button type="button" class="sq-ico-btn btn-more" title="Меню и настройки" aria-label="Меню и настройки">${SVG.dots}</button>
            </div>
          </div>

          <div class="sq-player-view">
            <div class="sq-stage">
              <div class="sq-deck-well">
                <div class="sq-eq" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
                <button type="button" class="sq-vinyl-btn" title="Пауза / Плей" aria-label="Пауза или воспроизведение">
                  <div class="sq-vinyl-spin">
                    <div class="sq-deck-hub">
                      <img class="sq-deck-art" alt="" hidden>
                      <span class="sq-deck-note">${SVG.note}</span>
                    </div>
                  </div>
                  <span class="sq-deck-hover-play" aria-hidden="true">${SVG.pause}</span>
                </button>
                <div class="sq-tonearm" aria-hidden="true">
                  <div class="sq-tonearm-pivot"></div>
                  <div class="sq-tonearm-rod"></div>
                  <div class="sq-tonearm-head"></div>
                </div>
              </div>

              <div class="sq-meta">
                <div class="sq-title-wrap"><span class="sq-title">Нет активного медиа</span></div>
                <div class="sq-artist">Вкладка</div>
              </div>

              <div class="sq-transport">
                <button type="button" class="sq-t-btn is-step btn-rew10" title="Назад на 10 сек" aria-label="Назад на 10 секунд">${SVG.rew10}</button>
                <button type="button" class="sq-t-btn btn-prev" title="Предыдущий трек" aria-label="Предыдущий трек">${SVG.prev}</button>
                <button type="button" class="sq-t-btn is-play btn-play" title="Пауза / Плей" aria-label="Пауза или воспроизведение">${SVG.pause}</button>
                <button type="button" class="sq-t-btn btn-next" title="Следующий трек" aria-label="Следующий трек">${SVG.next}</button>
                <button type="button" class="sq-t-btn is-step btn-fwd10" title="Вперёд на 10 сек" aria-label="Вперёд на 10 секунд">${SVG.fwd10}</button>
              </div>
            </div>

            <div class="sq-scrubber-bar">
              <span class="sq-time sq-time-left">0:00</span>
              <div class="sq-scrub-track" role="slider" aria-label="Прогресс трека">
                <div class="sq-scrub-tip" aria-hidden="true">0:00</div>
                <div class="sq-scrub-rail">
                  <div class="sq-scrub-fill"></div>
                  <div class="sq-scrub-thumb"></div>
                </div>
              </div>
              <span class="sq-time sq-time-right">-0:00</span>
            </div>

            <div class="sq-vol-bar">
              <button type="button" class="sq-mute-btn" title="Выключить / включить звук" aria-label="Выключить или включить звук">${SVG.volHigh}</button>
              <input type="range" class="sq-vol-range" min="0" max="250" step="1" value="100" aria-label="Громкость (до 250%)">
              <span class="sq-vol-val">100%</span>
            </div>

            <div class="sq-speed-row" role="group" aria-label="Скорость воспроизведения">
              <button type="button" class="sq-spd-btn is-active" data-rate="1">1x</button>
              <button type="button" class="sq-spd-btn" data-rate="1.25">1.25x</button>
              <button type="button" class="sq-spd-btn" data-rate="1.5">1.5x</button>
              <button type="button" class="sq-spd-btn" data-rate="2">2x</button>
            </div>
          </div>

          <div class="sq-mixer-view" hidden>
            <div class="sq-mixer-head">
              <span class="sq-mixer-head-lbl">Все потоки</span>
              <span>до 250%</span>
            </div>
            <div class="sq-mixer-list"></div>
            <div class="sq-mixer-foot">
              <button type="button" class="sq-mix-foot-btn" data-mix-foot="mute-others">Заглушить остальные</button>
              <button type="button" class="sq-mix-foot-btn" data-mix-foot="unmute-all">Включить все</button>
            </div>
          </div>

          <div class="sq-hud" aria-hidden="true">
            <span class="sq-hud-ico">${SVG.volHigh}</span>
            <span class="sq-hud-pct">100%</span>
          </div>
        </section>
      </div>

      <!-- State D: Compact Apple/Nothing Context Menu -->
      <div class="ctx-menu" role="menu" aria-label="Меню винилового плеера" hidden>
        <div class="m-track-card">
          <span class="m-thumb">${SVG.note}</span>
          <div class="m-info-col">
            <div class="m-info-title">Нет активного медиа</div>
            <div class="m-info-sub">Вкладка</div>
            <div class="m-info-meta">0:00 / 0:00 · 100%</div>
          </div>
        </div>

        <div class="m-group m-tabs-section" hidden>
          <span class="m-lbl">Вкладки со звуком</span>
          <div class="m-tabs-list"></div>
        </div>

        <div class="m-vol-row">
          <button type="button" class="m-vol-mute-btn" data-act="toggle-mute" title="Заглушить вкладку" aria-label="Заглушить вкладку"><span class="m-vol-ico">${SVG.volHigh}</span></button>
          <input type="range" class="m-vol-range" min="0" max="250" step="1" value="100" aria-label="Громкость (до 250%)">
          <span class="m-vol-val">100%</span>
          <button type="button" class="m-mute-ico-btn" data-act="mute-others" title="Заглушить остальные вкладки" aria-label="Заглушить остальные вкладки">${SVG.muteOthers}</button>
        </div>

        <div class="m-group">
          <span class="m-lbl">Быстрая позиция</span>
          <div class="m-snap-grid">
            <button type="button" class="m-snap-btn" data-snap="tl" title="Верхний левый угол" aria-label="В верхний левый угол">${SVG.posTL}</button>
            <button type="button" class="m-snap-btn" data-snap="tr" title="Верхний правый угол" aria-label="В верхний правый угол">${SVG.posTR}</button>
            <button type="button" class="m-snap-btn" data-snap="center" title="По центру экрана" aria-label="По центру экрана">${SVG.posCenter}</button>
            <button type="button" class="m-snap-btn" data-snap="bl" title="Нижний левый угол" aria-label="В нижний левый угол">${SVG.posBL}</button>
            <button type="button" class="m-snap-btn" data-snap="br" title="Нижний правый угол" aria-label="В нижний правый угол">${SVG.posBR}</button>
          </div>
        </div>

        <div class="m-ctrl-pair">
          <div class="m-group">
            <span class="m-lbl">Размер</span>
            <div class="m-seg">
              <button type="button" class="m-btn" data-size="s">S</button>
              <button type="button" class="m-btn" data-size="m">M</button>
              <button type="button" class="m-btn" data-size="l">L</button>
            </div>
          </div>
          <div class="m-group">
            <span class="m-lbl">Тема</span>
            <div class="m-seg">
              <button type="button" class="m-btn" data-theme="dark" title="Тёмная тема" aria-label="Тёмная тема">${SVG.moon}</button>
              <button type="button" class="m-btn" data-theme="light" title="Светлая тема" aria-label="Светлая тема">${SVG.sun}</button>
            </div>
          </div>
        </div>

        <div class="m-utils-row">
          <button type="button" class="m-util-btn" data-act="jump-tab" title="Перейти на вкладку с музыкой">${SVG.jump}<span>Вкладка</span></button>
          <button type="button" class="m-util-btn" data-act="copy-title" title="Копировать название трека">${SVG.copy}<span>Трек</span></button>
          <button type="button" class="m-util-btn" data-act="copy-url" title="Копировать ссылку на вкладку">${SVG.copy}<span>URL</span></button>
        </div>

        <div class="m-foot-row">
          <button type="button" class="m-foot-btn" data-act="hide-site">Скрыть на сайте</button>
          <button type="button" class="m-foot-btn" data-act="collapse-or-close">Скрыть плеер</button>
        </div>
      </div>
    `;

    rootEl = shadow.querySelector('.root');
    discEl = shadow.querySelector('.disc');
    discRingProg = shadow.querySelector('.disc-ring-prog');
    discArtImg = shadow.querySelector('.vinyl-art');
    discFallbackIco = shadow.querySelector('.vinyl-note');
    discCenterPlayBtn = shadow.querySelector('.disc-center-btn');
    discCountBadge = shadow.querySelector('.disc-count');
    discHudIco = shadow.querySelector('.disc-hud-ico');
    discHudPct = shadow.querySelector('.disc-hud-pct');

    squircleEl = shadow.querySelector('.squircle');
    sqAuraImg = shadow.querySelector('.sq-aura-img');
    sqVinylBtn = shadow.querySelector('.sq-vinyl-btn');
    sqDeckArtImg = shadow.querySelector('.sq-deck-art');
    sqDeckFallbackIco = shadow.querySelector('.sq-deck-note');
    sqDeckPlayOverlay = shadow.querySelector('.sq-deck-hover-play');
    sqCornerImg = shadow.querySelector('.sq-corner-img');
    sqCornerNote = shadow.querySelector('.sq-mini-note');
    sqSourceLbl = shadow.querySelector('.sq-source');
    sqTabCount = shadow.querySelector('.sq-tab-pill');
    sqPlayBtn = shadow.querySelector('.btn-play');
    sqMuteBtn = shadow.querySelector('.sq-mute-btn');
    sqVolRange = shadow.querySelector('.sq-vol-range');
    sqVolVal = shadow.querySelector('.sq-vol-val');
    sqSpeedBtns = Array.from(shadow.querySelectorAll('.sq-spd-btn'));
    sqMetaWrap = shadow.querySelector('.sq-meta');
    sqTitleWrap = shadow.querySelector('.sq-title-wrap');
    sqTitleText = shadow.querySelector('.sq-title');
    sqArtistEl = shadow.querySelector('.sq-artist');
    sqScrubber = shadow.querySelector('.sq-scrub-track');
    sqScrubFill = shadow.querySelector('.sq-scrub-fill');
    sqScrubThumb = shadow.querySelector('.sq-scrub-thumb');
    sqScrubTip = shadow.querySelector('.sq-scrub-tip');
    sqTimeLeft = shadow.querySelector('.sq-time-left');
    sqTimeRight = shadow.querySelector('.sq-time-right');
    sqHudIco = shadow.querySelector('.sq-hud-ico');
    sqHudPct = shadow.querySelector('.sq-hud-pct');
    sqMixerBtn = shadow.querySelector('.sq-mixer-btn');
    sqMixerView = shadow.querySelector('.sq-mixer-view');
    sqMixerList = shadow.querySelector('.sq-mixer-list');
    sqMixerHeadLbl = shadow.querySelector('.sq-mixer-head-lbl');

    menuEl = shadow.querySelector('.ctx-menu');

    discArtImg.addEventListener('error', () => {
      discArtImg.hidden = true;
      discFallbackIco.hidden = false;
    });
    sqDeckArtImg.addEventListener('error', () => {
      sqDeckArtImg.hidden = true;
      sqDeckFallbackIco.hidden = false;
    });
    sqAuraImg.addEventListener('error', () => {
      sqAuraImg.hidden = true;
    });
    sqCornerImg.addEventListener('error', () => {
      sqCornerImg.hidden = true;
      sqCornerNote.hidden = false;
    });

    // Dragging (window-tracked for instant response across fast drags & zero stuck state)
    const bindDrag = (target, allowCenterBtn = false) => {
      let captured = false;

      const onMove = (e) => {
        if (!dragging || e.pointerId !== activePointerId) return;
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (!dragMoved && Math.hypot(dx, dy) > 7) {
          dragMoved = true;
          rootEl?.classList.remove('is-snapping');
          rootEl?.classList.add('is-dragging');
        }
        if (dragMoved) {
          applyRootTransform(origX + dx, origY + dy, false);
        }
      };

      const endDrag = (e) => {
        if (!dragging || (e && e.pointerId !== activePointerId)) return;
        dragging = false;
        activePointerId = null;
        window.removeEventListener('pointermove', onMove, true);
        window.removeEventListener('pointerup', endDrag, true);
        window.removeEventListener('pointercancel', endDrag, true);
        rootEl?.classList.remove('is-dragging');
        if (captured) {
          captured = false;
          try { if (e) target.releasePointerCapture(e.pointerId); } catch (_) {}
        }
        if (dragMoved) {
          const snapped = snapToEdgeMagnet(currentPos.x, currentPos.y);
          const didMagnet = snapped.x !== currentPos.x || snapped.y !== currentPos.y;
          applyRootTransform(snapped.x, snapped.y, didMagnet);
          savePrefs({ pos: { x: snapped.x, y: snapped.y } });
        }
        setTimeout(() => { dragMoved = false; }, 35);
      };

      target.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || activePointerId !== null) return;
        const skipSel = allowCenterBtn
          ? 'input, .sq-scrub-track'
          : 'button, input, .sq-scrub-track, .sq-mixer-list';
        if (e.target.closest(skipSel)) return;
        closeMenu();
        activePointerId = e.pointerId;
        dragging = true;
        dragMoved = false;
        captured = true;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        origX = currentPos.x;
        origY = currentPos.y;
        try { target.setPointerCapture(e.pointerId); } catch (_) {}
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', endDrag, true);
        window.addEventListener('pointercancel', endDrag, true);
      });
    };

    bindDrag(discEl, true);
    bindDrag(squircleEl, false);

    const togglePlay = () => {
      const tab = getActiveTab();
      if (!tab) return;
      tab.isPlaying = !tab.isPlaying;
      renderMedia();
      sendBgMessage({ type: 'HD_MEDIA_CONTROL', tabId: tab.tabId, action: 'toggle' });
    };

    const seekRelative = (deltaSec) => {
      const tab = getActiveTab();
      if (!tab || !tab.duration) return;
      const cur = getLiveCurrentTime(tab);
      const nextTime = Math.max(0, Math.min(tab.duration, cur + deltaSec));
      tab.currentTime = nextTime;
      lastStateUpdatedAt = Date.now();
      updateProgressVisuals();
      sendBgMessage({ type: 'HD_MEDIA_SEEK', tabId: tab.tabId, time: nextTime });
    };

    const setTabVolume = (nextVal, showHud = true) => {
      const tab = getActiveTab();
      if (!tab) return;
      const next = Math.max(0, Math.min(250, Math.round(Number(nextVal) || 0)));
      tab.volume = next;
      tab.muted = next === 0;
      if (showHud) triggerVolumeHud(next, tab.muted);
      syncDeckVolumeControls(tab);
      syncMenuState();
      clearTimeout(volSendTimer);
      volSendTimer = setTimeout(() => {
        sendBgMessage({ type: 'HD_MEDIA_SET_VOLUME', tabId: tab.tabId, volume: next });
      }, 40);
    };

    const toggleTabMute = () => {
      const tab = getActiveTab();
      if (!tab) return;
      tab.muted = !tab.muted;
      renderMedia();
      if (menuOpen) syncMenuState();
      sendBgMessage({ type: 'HD_MEDIA_TOGGLE_MUTE', tabId: tab.tabId });
    };

    discCenterPlayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (dragMoved) return;
      togglePlay();
    });

    discEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (dragMoved) return;
      if (e.target.closest('.disc-center-btn')) return;
      setExpanded(true);
    });
    discEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      setExpanded(true);
    });

    const handleKeyControl = (e) => {
      if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Enter' && !expanded) {
        e.preventDefault();
        setExpanded(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekRelative(5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekRelative(-5);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const tab = getActiveTab();
        if (tab) setTabVolume((tab.muted ? 0 : (tab.volume ?? 100)) + 5, true);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        const tab = getActiveTab();
        if (tab) setTabVolume((tab.muted ? 0 : (tab.volume ?? 100)) - 5, true);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleTabMute();
      }
    };
    discEl.addEventListener('keydown', handleKeyControl);
    squircleEl.addEventListener('keydown', handleKeyControl);

    // Wheel Volume HUD on both State A and State B
    const onWheelVolume = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const tab = getActiveTab();
      if (!tab) return;
      const cur = tab.muted ? 0 : Math.max(0, Math.min(250, Math.round(Number(tab.volume ?? 100))));
      const step = e.deltaY < 0 ? 5 : -5;
      setTabVolume(cur + step, true);
    };
    discEl.addEventListener('wheel', onWheelVolume, { passive: false });
    squircleEl.addEventListener('wheel', onWheelVolume, { passive: false });

    // Ironclad Right-Click Context Menu handler across disc, center button, and deck
    const onContextMenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenuAt(e.clientX, e.clientY);
    };
    discEl.addEventListener('contextmenu', onContextMenu);
    discCenterPlayBtn.addEventListener('contextmenu', onContextMenu);
    squircleEl.addEventListener('contextmenu', onContextMenu);

    // Deck topbar & direct vinyl manipulation
    sqVinylBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlay();
    });
    sqMixerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      mixerOpen = !mixerOpen;
      renderMixerList();
    });

    sqMixerList.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.sq-mix-range')) {
        e.stopPropagation();
        mixerScrubbing = true;
      }
    });
    const stopMixScrub = () => {
      if (mixerScrubbing) {
        mixerScrubbing = false;
        renderMixerList();
      }
    };
    window.addEventListener('pointerup', stopMixScrub, true);
    window.addEventListener('pointercancel', stopMixScrub, true);

    sqMixerList.addEventListener('input', (e) => {
      const rng = e.target.closest('.sq-mix-range');
      if (!rng) return;
      e.stopPropagation();
      const tabId = Number(rng.dataset.tabId);
      const next = Math.max(0, Math.min(250, Math.round(Number(rng.value) || 0)));
      const pctBar = Math.min(100, Math.round((next / 250) * 100));
      rng.style.setProperty('--vol-pct', `${pctBar}%`);
      const card = rng.closest('.sq-mix-card');
      const valEl = card?.querySelector('.sq-mix-val');
      if (valEl) {
        valEl.textContent = `${next}%`;
        valEl.classList.toggle('is-boost', next > 100);
      }
      const tab = (mediaState.tabs || []).find((t) => t.tabId === tabId);
      if (tab) {
        tab.volume = next;
        tab.muted = next === 0;
        const muteBtn = card?.querySelector('[data-mix-act="mute"]');
        if (muteBtn) {
          muteBtn.classList.toggle('is-muted', next === 0);
          muteBtn.innerHTML = next === 0 ? SVG.volMute : SVG.volHigh;
        }
        if (tabId === mediaState.activeTabId) syncDeckVolumeControls(tab);
      }
      clearTimeout(mixVolTimers.get(tabId));
      mixVolTimers.set(tabId, setTimeout(() => {
        sendBgMessage({ type: 'HD_MEDIA_SET_VOLUME', tabId, volume: next });
      }, 40));
    });

    sqMixerList.addEventListener('click', (e) => {
      e.stopPropagation();
      const actEl = e.target.closest('[data-mix-act]');
      if (!actEl) return;
      const act = actEl.dataset.mixAct;
      const tabId = Number(actEl.dataset.tabId);
      const tab = (mediaState.tabs || []).find((t) => t.tabId === tabId);
      if (!tab) return;
      if (act === 'select') {
        mediaState.activeTabId = tabId;
        mixerOpen = false;
        renderMedia();
        sendBgMessage({ type: 'HD_MEDIA_SELECT_TAB', tabId });
      } else if (act === 'play') {
        tab.isPlaying = !tab.isPlaying;
        renderMedia();
        sendBgMessage({ type: 'HD_MEDIA_CONTROL', tabId, action: 'toggle' });
      } else if (act === 'mute') {
        tab.muted = !tab.muted;
        renderMedia();
        sendBgMessage({ type: 'HD_MEDIA_TOGGLE_MUTE', tabId });
      }
    });

    sqMixerView.querySelector('.sq-mixer-foot')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-mix-foot]');
      if (!btn) return;
      const footAct = btn.dataset.mixFoot;
      const active = getActiveTab();
      if (footAct === 'mute-others' && active) {
        sendBgMessage({ type: 'HD_MEDIA_MUTE_OTHERS', tabId: active.tabId });
        for (const t of (mediaState.tabs || [])) {
          if (t.tabId !== active.tabId) t.muted = true;
        }
        renderMedia();
      } else if (footAct === 'unmute-all') {
        for (const t of (mediaState.tabs || [])) {
          if (t.muted) {
            t.muted = false;
            sendBgMessage({ type: 'HD_MEDIA_TOGGLE_MUTE', tabId: t.tabId });
          }
        }
        renderMedia();
      }
    });

    shadow.querySelector('.btn-min').addEventListener('click', (e) => {
      e.stopPropagation();
      setExpanded(false);
    });
    shadow.querySelector('.btn-jump').addEventListener('click', (e) => {
      e.stopPropagation();
      const tab = getActiveTab();
      if (!tab) return;
      sendBgMessage({ type: 'HD_MEDIA_JUMP_TAB', tabId: tab.tabId });
      setExpanded(false);
    });
    shadow.querySelector('.btn-more').addEventListener('click', (e) => {
      e.stopPropagation();
      if (menuOpen) { closeMenu(); return; }
      const r = e.currentTarget.getBoundingClientRect();
      openMenuAt(r.right, r.bottom);
    });
    shadow.querySelector('.sq-corner-tl').addEventListener('click', (e) => {
      e.stopPropagation();
      const tabs = mediaState?.tabs || [];
      if (tabs.length < 2) return;
      const idx = tabs.findIndex((t) => t.tabId === mediaState.activeTabId);
      const nextTab = tabs[(idx + 1) % tabs.length];
      if (!nextTab) return;
      mediaState.activeTabId = nextTab.tabId;
      renderMedia();
      sendBgMessage({ type: 'HD_MEDIA_SELECT_TAB', tabId: nextTab.tabId });
    });

    shadow.querySelector('.btn-rew10').addEventListener('click', (e) => {
      e.stopPropagation();
      seekRelative(-10);
    });
    shadow.querySelector('.btn-prev').addEventListener('click', (e) => {
      e.stopPropagation();
      const tab = getActiveTab();
      if (!tab) return;
      sendBgMessage({ type: 'HD_MEDIA_CONTROL', tabId: tab.tabId, action: 'prev' });
    });
    sqPlayBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePlay();
    });
    shadow.querySelector('.btn-next').addEventListener('click', (e) => {
      e.stopPropagation();
      const tab = getActiveTab();
      if (!tab) return;
      sendBgMessage({ type: 'HD_MEDIA_CONTROL', tabId: tab.tabId, action: 'next' });
    });
    shadow.querySelector('.btn-fwd10').addEventListener('click', (e) => {
      e.stopPropagation();
      seekRelative(10);
    });

    sqMuteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleTabMute();
    });
    sqVolRange.addEventListener('input', (e) => {
      e.stopPropagation();
      setTabVolume(e.target.value, false);
    });
    for (const spBtn of sqSpeedBtns) {
      spBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const tab = getActiveTab();
        const rate = Number(spBtn.dataset.rate) || 1;
        if (tab) {
          tab.playbackRate = rate;
          sendBgMessage({ type: 'HD_MEDIA_SET_RATE', tabId: tab.tabId, rate });
        }
        for (const b of sqSpeedBtns) {
          b.classList.toggle('is-active', Math.abs(Number(b.dataset.rate) - rate) < 0.05);
        }
      });
    }

    // Scrubber drag, hover timestamp tip, and click seek
    const showScrubPreview = (clientX) => {
      const tab = getActiveTab();
      if (!tab || !tab.duration || !sqScrubber || !sqScrubTip) return;
      const rect = sqScrubber.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const previewTime = pct * tab.duration;
      sqScrubTip.textContent = formatTime(previewTime);
      const tipX = Math.max(14, Math.min(rect.width - 14, pct * rect.width));
      sqScrubTip.style.left = `${Math.round(tipX)}px`;
      sqScrubTip.classList.add('is-show');
    };
    const seekFromPointer = (clientX, commit) => {
      const tab = getActiveTab();
      if (!tab || !tab.duration || !sqScrubber) return;
      const rect = sqScrubber.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      if (sqScrubFill) sqScrubFill.style.width = `${(pct * 100).toFixed(2)}%`;
      if (sqScrubThumb) sqScrubThumb.style.left = `${(pct * 100).toFixed(2)}%`;
      const targetTime = pct * tab.duration;
      tab.currentTime = targetTime;
      lastStateUpdatedAt = Date.now();
      updateProgressVisuals();
      showScrubPreview(clientX);
      if (commit) {
        sendBgMessage({ type: 'HD_MEDIA_SEEK', tabId: tab.tabId, time: targetTime });
      }
    };
    sqScrubber.addEventListener('pointerenter', (e) => showScrubPreview(e.clientX));
    sqScrubber.addEventListener('pointerleave', () => {
      if (!scrubbing && sqScrubTip) sqScrubTip.classList.remove('is-show');
    });
    sqScrubber.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      scrubbing = true;
      try { sqScrubber.setPointerCapture(e.pointerId); } catch (_) {}
      seekFromPointer(e.clientX, false);
    });
    sqScrubber.addEventListener('pointermove', (e) => {
      if (scrubbing) seekFromPointer(e.clientX, false);
      else showScrubPreview(e.clientX);
    });
    const endScrub = (e) => {
      if (!scrubbing) return;
      scrubbing = false;
      try { sqScrubber.releasePointerCapture(e.pointerId); } catch (_) {}
      seekFromPointer(e.clientX, true);
      if (sqScrubTip) sqScrubTip.classList.remove('is-show');
    };
    sqScrubber.addEventListener('pointerup', endScrub);
    sqScrubber.addEventListener('pointercancel', endScrub);

    // Context menu interactions
    const mVolRange = menuEl.querySelector('.m-vol-range');
    mVolRange.addEventListener('input', (e) => {
      e.stopPropagation();
      setTabVolume(mVolRange.value, false);
    });

    menuEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('button');
      if (!btn) return;
      const tab = getActiveTab();

      if (btn.dataset.selectTab) {
        const nextId = Number(btn.dataset.selectTab);
        if (Number.isFinite(nextId)) {
          mediaState.activeTabId = nextId;
          renderMedia();
          syncMenuState();
          sendBgMessage({ type: 'HD_MEDIA_SELECT_TAB', tabId: nextId });
        }
        return;
      }

      if (btn.dataset.snap) {
        const sz = discPx();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let nextX = currentPos.x;
        let nextY = currentPos.y;
        if (btn.dataset.snap === 'tl') { nextX = MARGIN; nextY = MARGIN; }
        else if (btn.dataset.snap === 'tr') { nextX = vw - sz - MARGIN; nextY = MARGIN; }
        else if (btn.dataset.snap === 'center') { nextX = Math.round((vw - sz) / 2); nextY = Math.round((vh - sz) / 2); }
        else if (btn.dataset.snap === 'bl') { nextX = MARGIN; nextY = vh - sz - MARGIN; }
        else if (btn.dataset.snap === 'br') { nextX = vw - sz - MARGIN; nextY = vh - sz - MARGIN; }
        applyRootTransform(nextX, nextY, true);
        savePrefs({ pos: { x: currentPos.x, y: currentPos.y } });
        closeMenu();
        return;
      }
      if (btn.dataset.size) {
        savePrefs({ size: btn.dataset.size });
        return;
      }
      if (btn.dataset.theme) {
        savePrefs({ theme: btn.dataset.theme });
        return;
      }

      const act = btn.dataset.act;
      if (act === 'toggle-mute') {
        toggleTabMute();
      } else if (act === 'mute-others' && tab) {
        sendBgMessage({ type: 'HD_MEDIA_MUTE_OTHERS', tabId: tab.tabId }).then(() => {
          clearTimeout(muteFeedbackTimer);
          btn.classList.add('is-ok');
          btn.innerHTML = SVG.check;
          muteFeedbackTimer = setTimeout(() => {
            btn.classList.remove('is-ok');
            btn.innerHTML = SVG.muteOthers;
          }, 1500);
        });
      } else if (act === 'jump-tab' && tab) {
        sendBgMessage({ type: 'HD_MEDIA_JUMP_TAB', tabId: tab.tabId });
        closeMenu();
        setExpanded(false);
      } else if (act === 'copy-title' && tab) {
        const text = tab.artist ? `${tab.artist} — ${tab.title}` : (tab.title || tab.sourceName);
        copyWithButtonFeedback(btn, text, 'Трек');
      } else if (act === 'copy-url' && tab) {
        copyWithButtonFeedback(btn, tab.url, 'URL');
      } else if (act === 'hide-site') {
        if (HOSTNAME) {
          const nextHidden = Array.from(new Set([...(prefs.hiddenHosts || []), HOSTNAME]));
          savePrefs({ hiddenHosts: nextHidden });
        }
        closeMenu();
        unmountHost();
      } else if (act === 'collapse-or-close') {
        closeMenu();
        if (expanded) setExpanded(false);
        else {
          hiddenOnTab = true;
          unmountHost();
        }
      }
    });

    (document.documentElement || document.body).appendChild(hostEl);
    applyPrefsToDom();
  }

  function syncDeckVolumeControls(active) {
    if (!active) return;
    const effVol = active.muted ? 0 : Math.max(0, Math.min(250, Math.round(Number(active.volume ?? 100))));
    const pctBar = Math.min(100, Math.round((effVol / 250) * 100));
    if (sqMuteBtn) {
      sqMuteBtn.innerHTML = effVol === 0 ? SVG.volMute : (effVol < 50 ? SVG.volLow : SVG.volHigh);
      sqMuteBtn.classList.toggle('is-muted', Boolean(active.muted || effVol === 0));
    }
    if (sqVolRange) {
      sqVolRange.value = String(effVol);
      sqVolRange.style.setProperty('--vol-pct', `${pctBar}%`);
    }
    if (sqVolVal) {
      sqVolVal.textContent = `${effVol}%`;
      sqVolVal.classList.toggle('is-boost', effVol > 100);
    }
  }

  function startProgressTicker() {
    if (progressTickTimer) return;
    progressTickTimer = setInterval(() => {
      const tab = getActiveTab();
      if (!tab || !rootEl) {
        stopProgressTicker();
        return;
      }
      if (tab.isPlaying && !tab.muted && tab.duration > 0) {
        updateProgressVisuals();
      }
    }, 500);
  }

  function stopProgressTicker() {
    if (progressTickTimer) {
      clearInterval(progressTickTimer);
      progressTickTimer = 0;
    }
  }

  function unmountHost() {
    stopProgressTicker();
    clearTimeout(hudTimer);
    clearTimeout(volSendTimer);
    clearTimeout(muteFeedbackTimer);
    clearTimeout(snapAnimTimer);
    for (const t of copyFeedbackTimers.values()) clearTimeout(t);
    copyFeedbackTimers.clear();
    for (const t of mixVolTimers.values()) clearTimeout(t);
    mixVolTimers.clear();
    expanded = false;
    mixerOpen = false;
    mixerScrubbing = false;
    menuOpen = false;
    dragging = false;
    scrubbing = false;
    activePointerId = null;
    if (hostEl && hostEl.isConnected) hostEl.remove();
    document.querySelectorAll('#hd-media-vinyl-host').forEach((node) => {
      try { node.remove(); } catch (_) {}
    });
    hostEl = null;
    shadow = null;
    rootEl = null;
  }

  function renderMedia() {
    if (hiddenOnTab || !prefs.enabled || isHiddenOnThisHost() || isBlockedByModulesCfg()) {
      unmountHost();
      return;
    }

    const tabs = Array.isArray(mediaState.tabs) ? mediaState.tabs : [];
    if (!tabs.length) {
      unmountHost();
      return;
    }

    ensureHost();

    const active = getActiveTab();
    if (!active) {
      unmountHost();
      return;
    }

    const isPlaying = Boolean(active.isPlaying && !active.muted);
    rootEl.classList.toggle('is-playing', isPlaying);

    // Track change slide animation
    const sig = `${active.tabId}|${active.title || ''}|${active.artist || ''}`;
    if (lastTrackSignature && lastTrackSignature !== sig && sqMetaWrap) {
      sqMetaWrap.classList.remove('is-sliding');
      void sqMetaWrap.offsetWidth;
      sqMetaWrap.classList.add('is-sliding');
    }
    lastTrackSignature = sig;

    // Disc + Deck + Aura Artwork sync
    if (active.artwork) {
      if (discArtImg.src !== active.artwork) discArtImg.src = active.artwork;
      discArtImg.hidden = false;
      discFallbackIco.hidden = true;

      if (sqDeckArtImg.src !== active.artwork) sqDeckArtImg.src = active.artwork;
      sqDeckArtImg.hidden = false;
      sqDeckFallbackIco.hidden = true;

      if (sqAuraImg.src !== active.artwork) sqAuraImg.src = active.artwork;
      sqAuraImg.hidden = false;
    } else {
      discArtImg.hidden = true;
      discFallbackIco.hidden = false;
      sqDeckArtImg.hidden = true;
      sqDeckFallbackIco.hidden = false;
      sqAuraImg.hidden = true;
    }

    const playOrPauseSvg = isPlaying ? SVG.pause : SVG.play;
    discCenterPlayBtn.innerHTML = playOrPauseSvg;
    discCenterPlayBtn.setAttribute('aria-label', isPlaying ? 'Пауза' : 'Воспроизвести');
    if (sqDeckPlayOverlay) sqDeckPlayOverlay.innerHTML = playOrPauseSvg;

    if (tabs.length > 1) {
      discCountBadge.textContent = String(tabs.length);
      discCountBadge.hidden = false;
    } else {
      discCountBadge.hidden = true;
    }

    const miniSrc = active.artwork || active.favIconUrl || '';
    if (miniSrc) {
      if (sqCornerImg.src !== miniSrc) sqCornerImg.src = miniSrc;
      sqCornerImg.hidden = false;
      sqCornerNote.hidden = true;
    } else {
      sqCornerImg.hidden = true;
      sqCornerNote.hidden = false;
    }
    sqSourceLbl.textContent = active.sourceName || active.host || 'Вкладка';
    if (tabs.length >= 2) {
      const idx = Math.max(0, tabs.findIndex((t) => t.tabId === active.tabId)) + 1;
      sqTabCount.textContent = `${idx}/${tabs.length}`;
      sqTabCount.hidden = false;
    } else {
      sqTabCount.hidden = true;
    }

    sqPlayBtn.innerHTML = playOrPauseSvg;
    sqPlayBtn.title = isPlaying ? 'Пауза' : 'Воспроизвести';
    sqPlayBtn.setAttribute('aria-label', isPlaying ? 'Пауза' : 'Воспроизвести');

    sqTitleText.textContent = active.title || active.sourceName || 'Медиа';
    sqTitleWrap.classList.remove('is-marquee');
    requestAnimationFrame(() => {
      if (sqTitleWrap && sqTitleText && sqTitleText.scrollWidth > sqTitleWrap.clientWidth + 4) {
        sqTitleWrap.classList.add('is-marquee');
      }
    });
    sqArtistEl.textContent = active.artist || active.sourceName || 'Активная вкладка';

    syncDeckVolumeControls(active);
    const curRate = Number(active.playbackRate || 1);
    for (const b of sqSpeedBtns) {
      b.classList.toggle('is-active', Math.abs(Number(b.dataset.rate) - curRate) < 0.05);
    }
    renderMixerList();
    updateProgressVisuals();
    if (isPlaying && active.duration > 0) startProgressTicker();
    else stopProgressTicker();

    if (menuOpen) syncMenuState();
  }

  function loadAllFromStorage() {
    try {
      chrome.storage.local.get([STATE_KEY, PREFS_KEY, MODULES_CFG_KEY], (res) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (res && res[PREFS_KEY]) {
          prefs = normalizePrefs(res[PREFS_KEY]);
        }
        if (res && res[MODULES_CFG_KEY]) {
          modulesCfg = res[MODULES_CFG_KEY];
        }
        const st = res ? res[STATE_KEY] : null;
        if (st && typeof st === 'object' && Array.isArray(st.tabs)) {
          mediaState = st;
          lastStateUpdatedAt = Number(st.updatedAt) || Date.now();
          renderMedia();
        } else {
          sendBgMessage({ type: 'HD_MEDIA_GET_STATE' }).then((resp) => {
            if (resp && resp.ok && resp.state) {
              mediaState = resp.state;
              lastStateUpdatedAt = Number(resp.state.updatedAt) || Date.now();
              renderMedia();
            }
          });
        }
      });
    } catch (_) {}
  }

  window.__hdMediaVinylResync = loadAllFromStorage;

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;

    if (changes[PREFS_KEY] && changes[PREFS_KEY].newValue) {
      prefs = normalizePrefs(changes[PREFS_KEY].newValue);
      applyPrefsToDom();
      if (!prefs.enabled || isHiddenOnThisHost() || isBlockedByModulesCfg()) unmountHost();
      else renderMedia();
    }

    if (changes[MODULES_CFG_KEY]) {
      modulesCfg = changes[MODULES_CFG_KEY].newValue || null;
      if (isBlockedByModulesCfg()) unmountHost();
      else {
        hiddenOnTab = false;
        renderMedia();
      }
    }

    if (changes[STATE_KEY]) {
      const next = changes[STATE_KEY].newValue;
      const hadTabs = mediaState && Array.isArray(mediaState.tabs) && mediaState.tabs.length > 0;
      const hasNewPlaying = Boolean(next && Array.isArray(next.tabs) && next.tabs.some((t) => t.isPlaying));
      if (!hadTabs && hasNewPlaying) hiddenOnTab = false;
      mediaState = (next && typeof next === 'object' && Array.isArray(next.tabs))
        ? next
        : { activeTabId: null, tabs: [] };
      lastStateUpdatedAt = Number(mediaState.updatedAt) || Date.now();
      renderMedia();
    }
  });

  document.addEventListener('pointerdown', (e) => {
    if (!hostEl) return;
    const path = e.composedPath ? e.composedPath() : [];
    const onPlayer = path.includes(discEl) || path.includes(squircleEl);
    if (menuOpen && !path.includes(menuEl)) {
      // Do not close prematurely on right-click over player — contextmenu will reposition it
      if (!(e.button === 2 && onPlayer)) closeMenu();
    }
    if (expanded && !onPlayer && !path.includes(menuEl)) {
      setExpanded(false);
    }
  }, true);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (menuOpen) closeMenu();
      else if (expanded) setExpanded(false);
    }
  }, true);

  window.addEventListener('resize', () => {
    if (!rootEl) return;
    if (menuOpen) closeMenu();
    const target = prefs.pos ? clampDiscPos(prefs.pos.x, prefs.pos.y) : defaultDiscPos();
    applyRootTransform(target.x, target.y, false);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') loadAllFromStorage();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) loadAllFromStorage();
  });

  let toastHostEl = null;
  let toastHideTimer = 0;

  function showVinylToast(message) {
    try {
      clearTimeout(toastHideTimer);
      if (toastHostEl && toastHostEl.isConnected) toastHostEl.remove();
      toastHostEl = document.createElement('div');
      toastHostEl.id = 'hd-vinyl-toast-host';
      toastHostEl.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483647;pointer-events:none;';
      const sh = toastHostEl.attachShadow({ mode: 'open' });
      sh.innerHTML = `<style>:host{all:initial}.t{font:500 12.5px/1.35 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#fff;background:rgba(17,19,25,.92);border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:9px 13px;box-shadow:0 12px 32px rgba(0,0,0,.42);backdrop-filter:blur(16px);}</style><div class="t"></div>`;
      sh.querySelector('.t').textContent = message;
      (document.documentElement || document.body).appendChild(toastHostEl);
      toastHideTimer = setTimeout(() => {
        if (toastHostEl && toastHostEl.isConnected) toastHostEl.remove();
        toastHostEl = null;
      }, 2200);
    } catch (_) {}
  }

  function formatShortcutHint(combo) {
    if (!combo || typeof combo !== 'string') return 'Alt+M';
    return combo
      .split('+')
      .map((p) => {
        if (p === 'Mod') return 'Ctrl';
        if (p.startsWith('Key')) return p.slice(3);
        if (p.startsWith('Digit')) return p.slice(5);
        return p;
      })
      .join('+');
  }

  try {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string') return false;
      if (msg.type !== 'HD_MEDIA_TOGGLE_VINYL') return false;
      try {
        chrome.storage.local.get([PREFS_KEY, MODULES_CFG_KEY], (res) => {
          if (chrome.runtime && chrome.runtime.lastError) {
            sendResponse({ ok: false, handled: true });
            return;
          }
          if (res && res[PREFS_KEY]) prefs = normalizePrefs(res[PREFS_KEY]);
          if (res && res[MODULES_CFG_KEY]) modulesCfg = res[MODULES_CFG_KEY];

          if (isBlockedByModulesCfg()) {
            unmountHost();
            showVinylToast('Виниловый плеер отключён в настройках Home Desk');
            sendResponse({ ok: false, handled: true, reason: 'module_disabled' });
            return;
          }

          const existingDomHost = document.getElementById('hd-media-vinyl-host');
          const currentlyVisible = Boolean((hostEl && hostEl.isConnected) || existingDomHost);

          if (!msg.forceShow && currentlyVisible) {
            hiddenOnTab = true;
            unmountHost();
            const comboLbl = formatShortcutHint(modulesCfg?.globalHotkeys?.vinyl);
            showVinylToast(`Виниловый плеер скрыт (${comboLbl} — вернуть)`);
            sendResponse({ ok: true, handled: true, visible: false });
            return;
          }

          hiddenOnTab = false;
          if (!prefs.enabled || isHiddenOnThisHost()) {
            savePrefs({
              enabled: true,
              hiddenHosts: (prefs.hiddenHosts || []).filter((h) => h !== HOSTNAME),
            });
          }

          sendBgMessage({ type: 'HD_MEDIA_GET_STATE', includeActiveTab: true }).then((resp) => {
            if (resp && resp.ok && resp.state) {
              mediaState = resp.state;
              lastStateUpdatedAt = Number(resp.state.updatedAt) || Date.now();
            }
            renderMedia();
            const visible = Boolean((hostEl && hostEl.isConnected) || document.getElementById('hd-media-vinyl-host'));
            if (!visible) showVinylToast('Нет активного аудио или видео на вкладках');
            sendResponse({ ok: true, handled: true, visible });
          });
        });
        return true;
      } catch (_) {
        sendResponse({ ok: false, handled: true });
        return false;
      }
    });
  } catch (_) {}

  loadAllFromStorage();
})();
