// ============================================================================
// Home Desk v7.0 — Module 03: Dynamic Media Pill / Vinyl Disc Player
// Background Service Worker Handler (MV3, classic importScripts-compatible)
//
// Responsibilities:
// - Tracks audible tabs across all Chrome windows (`chrome.tabs.query({ audible: true })`)
// - Retains recently paused media tabs briefly so the vinyl disc pauses smoothly
//   instead of vanishing immediately when the user clicks Pause
// - Extracts live metadata (MediaSession artwork/title/artist, DOM/OG fallbacks,
//   real <video>/<audio> volume & playback state) via `chrome.scripting` (MAIN world)
// - Controls playback (prev / toggle / next), per-tab volume (0..100%),
//   Jump to Tab, and Mute All Others (`muted: true` on all other audible tabs)
// - Syncs compact state to `chrome.storage.local` under `hd:v7:media_state`
//   and ensures `js/media_vinyl_overlay.js` is injected into open HTTP/HTTPS tabs
// ============================================================================

(() => {
  'use strict';

  if (self.__HD_MEDIA_BG_INSTALLED) return;
  self.__HD_MEDIA_BG_INSTALLED = true;

  const MEDIA_STATE_KEY = 'hd:v7:media_state';
  const PAUSED_GRACE_MS = 5 * 60 * 1000; // Keep paused vinyl available for 5 min
  const META_REFRESH_THROTTLE_MS = 1800;

  /** @type {Map<number, object>} */
  const trackedTabs = new Map();
  let preferredTabId = null;
  let syncTimer = 0;
  let pollTimer = 0;
  let lastSerialized = '';

  function isInjectableUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url);
  }

  function extractHostLabel(url) {
    try {
      const u = new URL(url);
      return u.hostname.replace(/^www\./i, '');
    } catch (_) {
      return '';
    }
  }

  function cleanTabTitle(title, host) {
    let t = String(title || '').trim();
    if (!t) return host || 'Медиа';
    // Strip common trailing service suffixes for cleaner display
    t = t
      .replace(/\s*[-–—|·]\s*YouTube(\s+Music)?$/i, '')
      .replace(/\s*[-–—|·]\s*Twitch$/i, '')
      .replace(/\s*[-–—|·]\s*SoundCloud$/i, '')
      .replace(/\s*[-–—|·]\s*Spotify$/i, '')
      .replace(/^\(\d+\)\s*/, '')
      .trim();
    return t || String(title || host || 'Медиа');
  }

  function friendlySourceName(url) {
    const host = extractHostLabel(url).toLowerCase();
    if (!host) return 'Вкладка';
    if (host === 'music.youtube.com') return 'YouTube Music';
    if (host.endsWith('youtube.com') || host === 'youtu.be') return 'YouTube';
    if (host.endsWith('spotify.com')) return 'Spotify';
    if (host.endsWith('soundcloud.com')) return 'SoundCloud';
    if (host.endsWith('twitch.tv')) return 'Twitch';
    if (host.endsWith('music.yandex.ru') || host.endsWith('music.yandex.com')) return 'Яндекс Музыка';
    if (host.endsWith('vk.com') || host.endsWith('vkvideo.ru')) return 'VK';
    if (host.endsWith('music.apple.com')) return 'Apple Music';
    if (host.endsWith('deezer.com')) return 'Deezer';
    if (host.endsWith('kick.com')) return 'Kick';
    if (host.endsWith('netflix.com')) return 'Netflix';
    if (host.endsWith('kinopoisk.ru')) return 'Кинопоиск';
    return host;
  }

  // ---------- MAIN-world injected functions (must be self-contained) ----------

  function pageProbeMedia() {
    const pickBestArtwork = (list) => {
      if (!Array.isArray(list) || !list.length) return '';
      let best = '';
      let bestScore = -1;
      for (const item of list) {
        if (!item || typeof item.src !== 'string' || !item.src) continue;
        let size = 128;
        if (typeof item.sizes === 'string') {
          const m = item.sizes.match(/(\d+)/);
          if (m) size = Number(m[1]) || 128;
        }
        // Prefer ~160-320px covers (sharp without huge memory cost)
        const score = size >= 96 && size <= 512 ? 1000 - Math.abs(220 - size) : Math.min(size, 400);
        if (score > bestScore) {
          bestScore = score;
          best = item.src;
        }
      }
      return best;
    };

    let title = '';
    let artist = '';
    let artwork = '';
    let playbackState = 'none';

    try {
      const ms = navigator.mediaSession;
      if (ms) {
        playbackState = ms.playbackState || 'none';
        if (ms.metadata) {
          title = String(ms.metadata.title || '').trim();
          artist = String(ms.metadata.artist || ms.metadata.album || '').trim();
          artwork = pickBestArtwork(ms.metadata.artwork);
        }
      }
    } catch (_) {}

    // Inspect real <video> / <audio> elements
    const mediaEls = Array.from(document.querySelectorAll('video, audio'));
    let primaryEl = null;
    for (const el of mediaEls) {
      if (!el.paused && !el.ended && el.readyState > 0) {
        primaryEl = el;
        break;
      }
    }
    if (!primaryEl && mediaEls.length) {
      primaryEl = mediaEls.find((el) => el.currentSrc || el.src) || mediaEls[0];
    }

    const hasMediaEl = Boolean(primaryEl);
    const elPlaying = Boolean(primaryEl && !primaryEl.paused && !primaryEl.ended);
    const elVol = primaryEl
      ? Math.round(Math.max(0, Math.min(1, Number(primaryEl.volume))) * 100)
      : 100;
    const volume = (typeof window.__hdVinylVolume === 'number' && window.__hdVinylVolume > 100 && (!primaryEl || primaryEl.volume >= 0.99))
      ? Math.min(250, Math.round(window.__hdVinylVolume))
      : elVol;
    const elMuted = Boolean(primaryEl && primaryEl.muted);
    const currentTime = (primaryEl && Number.isFinite(primaryEl.currentTime)) ? primaryEl.currentTime : 0;
    const duration = (primaryEl && Number.isFinite(primaryEl.duration) && primaryEl.duration > 0) ? primaryEl.duration : 0;
    const playbackRate = primaryEl && Number.isFinite(primaryEl.playbackRate)
      ? Number(primaryEl.playbackRate.toFixed(2))
      : (typeof window.__hdVinylRate === 'number' ? window.__hdVinylRate : 1);

    // Fallback artwork extraction (YouTube thumbnail, og:image, Spotify/SoundCloud cover)
    if (!artwork) {
      try {
        const host = location.hostname.toLowerCase();
        if (host.includes('youtube.com')) {
          const vid = new URLSearchParams(location.search).get('v');
          if (vid && /^[a-zA-Z0-9_-]{6,}$/.test(vid)) {
            artwork = `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`;
          }
        }
        if (!artwork) {
          const og = document.querySelector('meta[property="og:image"], meta[name="twitter:image"]');
          const content = og && og.getAttribute('content');
          if (content && /^https?:\/\//i.test(content)) artwork = content;
        }
        if (!artwork && host.includes('soundcloud.com')) {
          const scImg = document.querySelector('.playbackSoundBadge__avatar .image__full, .sc-artwork');
          const bg = scImg ? getComputedStyle(scImg).backgroundImage : '';
          const m = bg && bg.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/i);
          if (m) artwork = m[1];
        }
      } catch (_) {}
    }

    // Check if site has skip controls
    const host = location.hostname.toLowerCase();
    const canSkip = Boolean(
      host.includes('youtube.com')
      || host.includes('spotify.com')
      || host.includes('soundcloud.com')
      || host.includes('music.yandex')
      || host.includes('music.apple.com')
      || host.includes('vk.com')
      || host.includes('deezer.com')
      || hasMediaEl
    );

    return {
      title,
      artist,
      artwork,
      playbackState,
      hasMediaEl,
      elPlaying,
      elMuted,
      volume,
      currentTime,
      duration,
      playbackRate,
      canSkip,
    };
  }

  function pageControlMedia(action) {
    const clickFirst = (selectors) => {
      for (const sel of selectors) {
        try {
          const el = document.querySelector(sel);
          if (el && typeof el.click === 'function' && !el.disabled) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
              el.click();
              return true;
            }
          }
        } catch (_) {}
      }
      return false;
    };

    const getPrimaryMedia = () => {
      const list = Array.from(document.querySelectorAll('video, audio'));
      return (
        list.find((el) => !el.paused && !el.ended)
        || list.find((el) => el.currentSrc || el.src)
        || list[0]
        || null
      );
    };

    const host = location.hostname.toLowerCase();

    if (action === 'toggle') {
      // Site-specific primary buttons keep player state & UI in sync
      const siteBtns = [];
      if (host.includes('music.youtube.com')) {
        siteBtns.push('#play-pause-button', 'tp-yt-paper-icon-button.play-pause-button');
      } else if (host.includes('youtube.com')) {
        siteBtns.push('.ytp-play-button');
      } else if (host.includes('spotify.com')) {
        siteBtns.push('[data-testid="control-button-playpause"]');
      } else if (host.includes('soundcloud.com')) {
        siteBtns.push('.playControl');
      } else if (host.includes('twitch.tv')) {
        siteBtns.push('[data-a-target="player-play-pause-button"]');
      } else if (host.includes('music.yandex')) {
        siteBtns.push('[data-test-id="PLAY_BUTTON"]', '[data-test-id="PAUSE_BUTTON"]', '.player-controls__btn_play');
      } else if (host.includes('vk.com')) {
        siteBtns.push('.top_audio_player_play', '.audio_page_player_play');
      }

      if (clickFirst(siteBtns)) {
        const el = getPrimaryMedia();
        return { ok: true, isPlaying: el ? !el.paused : null };
      }

      const el = getPrimaryMedia();
      if (el) {
        if (el.paused) {
          const p = el.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return { ok: true, isPlaying: true };
        }
        el.pause();
        return { ok: true, isPlaying: false };
      }
      return { ok: false };
    }

    if (action === 'next') {
      const nextBtns = [
        // YouTube / YT Music
        '.next-button',
        '.ytp-next-button',
        // Spotify
        '[data-testid="control-button-skip-forward"]',
        // SoundCloud
        '.skipControl__next',
        // Yandex Music
        '[data-test-id="NEXT_TRACK_BUTTON"]',
        '.player-controls__btn_next',
        // VK
        '.top_audio_player_next',
        '.audio_page_player_next',
        // Apple Music / generic
        'button[aria-label*="Next" i]',
        'button[aria-label*="Следующ" i]',
      ];
      if (clickFirst(nextBtns)) return { ok: true };

      const el = getPrimaryMedia();
      if (el && Number.isFinite(el.duration) && el.duration > 0) {
        el.currentTime = Math.min(el.duration, el.currentTime + 10);
        return { ok: true };
      }
      return { ok: false };
    }

    if (action === 'prev') {
      const prevBtns = [
        // YouTube Music / YouTube
        '.previous-button',
        '.ytp-prev-button',
        // Spotify
        '[data-testid="control-button-skip-back"]',
        // SoundCloud
        '.skipControl__previous',
        // Yandex Music
        '[data-test-id="PREVIOUS_TRACK_BUTTON"]',
        '.player-controls__btn_prev',
        // VK
        '.top_audio_player_prev',
        '.audio_page_player_prev',
        // Generic
        'button[aria-label*="Previous" i]',
        'button[aria-label*="Предыдущ" i]',
      ];
      if (clickFirst(prevBtns)) return { ok: true };

      const el = getPrimaryMedia();
      if (el) {
        if (el.currentTime > 3) {
          el.currentTime = 0;
        } else {
          el.currentTime = Math.max(0, el.currentTime - 10);
        }
        return { ok: true };
      }
      return { ok: false };
    }

    return { ok: false };
  }

  function pageSetVolume(volPercent) {
    const clamped = Math.max(0, Math.min(250, Math.round(Number(volPercent) || 0)));
    window.__hdVinylVolume = clamped;

    let applied = 0;
    const mediaEls = document.querySelectorAll('video, audio');
    mediaEls.forEach((el) => {
      try {
        if (clamped === 0) {
          el.volume = 0;
          el.muted = true;
          if (window.__hdVinylAudioMap && window.__hdVinylAudioMap.has(el)) {
            window.__hdVinylAudioMap.get(el).gain.gain.value = 1;
          }
        } else {
          if (el.muted) el.muted = false;
          if (clamped <= 100) {
            el.volume = clamped / 100;
            if (window.__hdVinylAudioMap && window.__hdVinylAudioMap.has(el)) {
              window.__hdVinylAudioMap.get(el).gain.gain.value = 1;
            }
          } else {
            el.volume = 1;
            try {
              window.__hdVinylAudioMap = window.__hdVinylAudioMap || new WeakMap();
              let entry = window.__hdVinylAudioMap.get(el);
              if (!entry) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (AC) {
                  const ctx = new AC();
                  const src = ctx.createMediaElementSource(el);
                  const gain = ctx.createGain();
                  src.connect(gain);
                  gain.connect(ctx.destination);
                  entry = { ctx, src, gain };
                  window.__hdVinylAudioMap.set(el, entry);
                }
              }
              if (entry) {
                if (entry.ctx.state === 'suspended') entry.ctx.resume().catch(() => {});
                entry.gain.gain.value = clamped / 100;
              }
            } catch (_) {}
          }
        }
        applied += 1;
      } catch (_) {}
    });

    // Keep YouTube's internal player API in sync if available
    try {
      const ytPlayer = document.getElementById('movie_player');
      if (ytPlayer && typeof ytPlayer.setVolume === 'function') {
        ytPlayer.setVolume(Math.min(100, clamped));
        if (clamped > 0 && typeof ytPlayer.isMuted === 'function' && ytPlayer.isMuted() && typeof ytPlayer.unMute === 'function') {
          ytPlayer.unMute();
        }
      }
    } catch (_) {}

    return { ok: true, volume: clamped, applied };
  }

  function pageSetPlaybackRate(rate) {
    const clamped = Math.max(0.5, Math.min(2.5, Number(rate) || 1));
    window.__hdVinylRate = clamped;
    let applied = 0;
    document.querySelectorAll('video, audio').forEach((el) => {
      try {
        el.playbackRate = clamped;
        applied += 1;
      } catch (_) {}
    });
    try {
      const ytPlayer = document.getElementById('movie_player');
      if (ytPlayer && typeof ytPlayer.setPlaybackRate === 'function') {
        ytPlayer.setPlaybackRate(clamped);
      }
    } catch (_) {}
    return { ok: true, playbackRate: clamped, applied };
  }

  function pageSeekMedia(targetTimeSec) {
    const list = Array.from(document.querySelectorAll('video, audio'));
    const el = list.find((item) => !item.paused && !item.ended)
      || list.find((item) => item.currentSrc || item.src)
      || list[0]
      || null;
    if (!el || !Number.isFinite(el.duration) || el.duration <= 0) {
      return { ok: false };
    }
    const nextTime = Math.max(0, Math.min(el.duration, Number(targetTimeSec) || 0));
    el.currentTime = nextTime;
    return { ok: true, currentTime: nextTime, duration: el.duration };
  }

  // ---------- Core Background Logic ----------

  async function probeTabMetadata(tab) {
    if (!tab || !Number.isInteger(tab.id) || !isInjectableUrl(tab.url)) return null;
    if (!chrome.scripting || typeof chrome.scripting.executeScript !== 'function') return null;
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: 'MAIN',
        func: pageProbeMedia,
      });
      return results && results[0] ? results[0].result : null;
    } catch (_) {
      return null;
    }
  }

  async function injectVinylOverlayIntoTab(tabId, url) {
    if (!chrome.scripting || typeof chrome.scripting.executeScript !== 'function') return;
    if (!Number.isInteger(tabId) || tabId < 0) return;
    if (url !== undefined && !isInjectableUrl(url)) return;
    if (typeof globalThis.__HD_IS_MODULE_ALLOWED === 'function') {
      const allowed = await globalThis.__HD_IS_MODULE_ALLOWED('vinyl', url);
      if (!allowed) return;
    }
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['js/media_vinyl_overlay.js'],
      });
    } catch (_) {
      // Restricted page (chrome://, Web Store, etc.)
    }
  }

  async function injectVinylIntoActiveTab() {
    if (!chrome.tabs) return;
    try {
      const [activeTab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (activeTab && activeTab.id != null && isInjectableUrl(activeTab.url)) {
        injectVinylOverlayIntoTab(activeTab.id, activeTab.url);
      }
    } catch (_) {}
  }

  function buildPublicState() {
    const now = Date.now();
    // Prune stale paused tabs
    for (const [id, entry] of trackedTabs.entries()) {
      if (!entry.isPlaying && (now - entry.lastAudibleAt) > PAUSED_GRACE_MS) {
        trackedTabs.delete(id);
      }
    }

    const list = Array.from(trackedTabs.values()).sort((a, b) => {
      if (a.isPlaying !== b.isPlaying) return a.isPlaying ? -1 : 1;
      return (b.lastAudibleAt || 0) - (a.lastAudibleAt || 0);
    });

    let activeTabId = preferredTabId;
    if (!list.some((t) => t.tabId === activeTabId)) {
      const firstPlaying = list.find((t) => t.isPlaying);
      activeTabId = firstPlaying ? firstPlaying.tabId : (list[0] ? list[0].tabId : null);
      preferredTabId = activeTabId;
    }

    return {
      activeTabId,
      tabs: list.map((t) => ({
        tabId: t.tabId,
        windowId: t.windowId,
        title: t.title,
        tabTitle: t.tabTitle || '',
        artist: t.artist,
        sourceName: t.sourceName,
        host: extractHostLabel(t.url),
        favIconUrl: t.favIconUrl,
        artwork: t.artwork,
        url: t.url,
        isPlaying: t.isPlaying,
        muted: t.muted,
        volume: t.volume,
        currentTime: Number(t.currentTime) || 0,
        duration: Number(t.duration) || 0,
        playbackRate: t.playbackRate || 1,
        canSkip: t.canSkip,
      })),
      updatedAt: now,
    };
  }

  function persistState(force = false) {
    if (!chrome.storage || !chrome.storage.local) return;
    const state = buildPublicState();
    const compareCopy = { activeTabId: state.activeTabId, tabs: state.tabs };
    const serialized = JSON.stringify(compareCopy);
    if (!force && serialized === lastSerialized) return;
    lastSerialized = serialized;
    try {
      chrome.storage.local.set({ [MEDIA_STATE_KEY]: state });
    } catch (_) {}

    if (state.tabs.length > 0 && hasActivePlayingTab()) {
      injectVinylIntoActiveTab();
      ensurePolling();
    } else {
      if (state.tabs.length > 0) injectVinylIntoActiveTab();
      stopPolling();
    }
  }

  async function refreshAudibleTabs(forceProbe = false) {
    if (!chrome.tabs) return;
    try {
      const [audibleTabs, allTabs] = await Promise.all([
        chrome.tabs.query({ audible: true }).catch(() => []),
        trackedTabs.size ? chrome.tabs.query({}).catch(() => []) : Promise.resolve([]),
      ]);

      const now = Date.now();
      const audibleIds = new Set();
      const allById = new Map();
      for (const t of allTabs) {
        if (t && Number.isInteger(t.id)) allById.set(t.id, t);
      }
      for (const t of audibleTabs) {
        if (t && Number.isInteger(t.id)) {
          audibleIds.add(t.id);
          allById.set(t.id, t);
        }
      }

      // Remove tracked tabs that no longer exist
      for (const id of Array.from(trackedTabs.keys())) {
        if (allTabs.length && !allById.has(id)) {
          trackedTabs.delete(id);
        }
      }

      const probePromises = [];

      // Update audible tabs
      for (const tab of audibleTabs) {
        if (!tab || !Number.isInteger(tab.id)) continue;
        const prev = trackedTabs.get(tab.id);
        const host = extractHostLabel(tab.url);
        const entry = prev || {
          tabId: tab.id,
          windowId: tab.windowId,
          title: cleanTabTitle(tab.title, host),
          tabTitle: String(tab.title || '').trim(),
          artist: '',
          sourceName: friendlySourceName(tab.url),
          favIconUrl: tab.favIconUrl || '',
          artwork: '',
          url: tab.url || '',
          isPlaying: true,
          muted: Boolean(tab.mutedInfo && tab.mutedInfo.muted),
          volume: 100,
          currentTime: 0,
          duration: 0,
          canSkip: true,
          lastAudibleAt: now,
          lastProbedAt: 0,
        };

        entry.windowId = tab.windowId;
        entry.url = tab.url || entry.url;
        entry.tabTitle = String(tab.title || entry.tabTitle || '').trim();
        entry.sourceName = friendlySourceName(entry.url);
        entry.favIconUrl = tab.favIconUrl || entry.favIconUrl;
        entry.muted = Boolean(tab.mutedInfo && tab.mutedInfo.muted);
        entry.isPlaying = !entry.muted;
        entry.lastAudibleAt = now;
        if (!entry.artist) {
          entry.title = cleanTabTitle(tab.title, host);
        }
        trackedTabs.set(tab.id, entry);

        const needProbe = forceProbe || (now - entry.lastProbedAt > META_REFRESH_THROTTLE_MS) || !entry.artwork;
        if (needProbe && isInjectableUrl(tab.url)) {
          entry.lastProbedAt = now;
          probePromises.push(
            probeTabMetadata(tab).then((meta) => {
              if (!meta) return;
              const cur = trackedTabs.get(tab.id);
              if (!cur) return;
              if (meta.title) cur.title = meta.title;
              else cur.title = cleanTabTitle(tab.title, host);
              cur.artist = meta.artist || '';
              if (meta.artwork) cur.artwork = meta.artwork;
              if (typeof meta.volume === 'number' && Number.isFinite(meta.volume)) {
                cur.volume = meta.volume;
              }
              if (typeof meta.currentTime === 'number' && Number.isFinite(meta.currentTime)) {
                cur.currentTime = meta.currentTime;
              }
              if (typeof meta.duration === 'number' && Number.isFinite(meta.duration)) {
                cur.duration = meta.duration;
              }
              if (typeof meta.playbackRate === 'number' && Number.isFinite(meta.playbackRate)) {
                cur.playbackRate = meta.playbackRate;
              }
              cur.canSkip = Boolean(meta.canSkip);
              if (meta.hasMediaEl && !cur.muted) {
                cur.isPlaying = Boolean(meta.elPlaying || tab.audible);
              }
            })
          );
        }
      }

      // Mark previously tracked tabs that stopped being audible as paused
      for (const [id, entry] of trackedTabs.entries()) {
        if (!audibleIds.has(id)) {
          const tab = allById.get(id);
          if (tab) {
            entry.windowId = tab.windowId;
            entry.muted = Boolean(tab.mutedInfo && tab.mutedInfo.muted);
            if (tab.url && tab.url !== entry.url) {
              // Navigated to a different page and not audible -> drop it
              trackedTabs.delete(id);
              continue;
            }
          }
          entry.isPlaying = false;
        }
      }

      if (probePromises.length) {
        await Promise.allSettled(probePromises);
      }

      persistState();
    } catch (_) {}
  }

  function scheduleSync(delayMs = 120, forceProbe = false) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      refreshAudibleTabs(forceProbe);
    }, delayMs);
  }

  function hasActivePlayingTab() {
    for (const t of trackedTabs.values()) {
      if (t && t.isPlaying && !t.muted) return true;
    }
    return false;
  }

  function ensurePolling() {
    if (pollTimer || !hasActivePlayingTab()) return;
    pollTimer = setInterval(() => {
      if (trackedTabs.size === 0 || !hasActivePlayingTab()) {
        stopPolling();
        return;
      }
      refreshAudibleTabs(false);
    }, 2000);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
  }

  // ---------- Action Handlers for Overlay Messages ----------

  async function handleMediaAction(msg) {
    const tabId = Number(msg.tabId ?? preferredTabId);
    if (!Number.isInteger(tabId)) return { ok: false, error: 'no_tab' };

    if (msg.type === 'HD_MEDIA_SELECT_TAB') {
      if (trackedTabs.has(tabId)) {
        preferredTabId = tabId;
        persistState(true);
        return { ok: true, activeTabId: tabId };
      }
      return { ok: false };
    }

    if (msg.type === 'HD_MEDIA_JUMP_TAB') {
      try {
        const tab = await chrome.tabs.get(tabId);
        await chrome.tabs.update(tabId, { active: true });
        if (tab && tab.windowId != null) {
          await chrome.windows.update(tab.windowId, { focused: true });
        }
        return { ok: true };
      } catch (_) {
        trackedTabs.delete(tabId);
        persistState(true);
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_MUTE_OTHERS') {
      try {
        const audibleTabs = await chrome.tabs.query({ audible: true }).catch(() => []);
        const targetIds = new Set();
        for (const t of audibleTabs) {
          if (t && Number.isInteger(t.id) && t.id !== tabId) targetIds.add(t.id);
        }
        for (const id of trackedTabs.keys()) {
          if (id !== tabId) targetIds.add(id);
        }

        let mutedCount = 0;
        await Promise.allSettled(
          Array.from(targetIds).map(async (id) => {
            try {
              await chrome.tabs.update(id, { muted: true });
              const entry = trackedTabs.get(id);
              if (entry) {
                entry.muted = true;
                entry.isPlaying = false;
              }
              mutedCount += 1;
            } catch (_) {}
          })
        );

        // Ensure the selected tab itself is unmuted
        try {
          const curTab = await chrome.tabs.get(tabId);
          if (curTab && curTab.mutedInfo && curTab.mutedInfo.muted) {
            await chrome.tabs.update(tabId, { muted: false });
          }
        } catch (_) {}

        persistState(true);
        scheduleSync(250, false);
        return { ok: true, mutedCount };
      } catch (_) {
        return { ok: false, mutedCount: 0 };
      }
    }

    if (msg.type === 'HD_MEDIA_TOGGLE_MUTE') {
      try {
        const tab = await chrome.tabs.get(tabId);
        const nextMuted = !(tab && tab.mutedInfo && tab.mutedInfo.muted);
        await chrome.tabs.update(tabId, { muted: nextMuted });
        const entry = trackedTabs.get(tabId);
        if (entry) {
          entry.muted = nextMuted;
          if (nextMuted) entry.isPlaying = false;
        }
        persistState(true);
        scheduleSync(200, false);
        return { ok: true, muted: nextMuted };
      } catch (_) {
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_SET_VOLUME') {
      const vol = Math.max(0, Math.min(250, Math.round(Number(msg.volume) || 0)));
      const entry = trackedTabs.get(tabId);
      if (entry) {
        entry.volume = vol;
        if (vol > 0 && entry.muted) entry.muted = false;
      }
      try {
        if (vol > 0) {
          const tab = await chrome.tabs.get(tabId).catch(() => null);
          if (tab && tab.mutedInfo && tab.mutedInfo.muted) {
            await chrome.tabs.update(tabId, { muted: false }).catch(() => {});
          }
        }
        await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          world: 'MAIN',
          func: pageSetVolume,
          args: [vol],
        });
        persistState(true);
        return { ok: true, volume: vol };
      } catch (_) {
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_SET_RATE') {
      const rate = Math.max(0.5, Math.min(2.5, Number(msg.rate) || 1));
      const entry = trackedTabs.get(tabId);
      if (entry) entry.playbackRate = rate;
      try {
        await chrome.scripting.executeScript({
          target: { tabId, allFrames: true },
          world: 'MAIN',
          func: pageSetPlaybackRate,
          args: [rate],
        });
        persistState(true);
        return { ok: true, playbackRate: rate };
      } catch (_) {
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_SEEK') {
      const targetTime = Math.max(0, Number(msg.time) || 0);
      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId },
          world: 'MAIN',
          func: pageSeekMedia,
          args: [targetTime],
        });
        const out = res && res[0] ? res[0].result : null;
        const entry = trackedTabs.get(tabId);
        if (entry && out && out.ok) {
          entry.currentTime = out.currentTime;
          entry.duration = out.duration;
          persistState(true);
        }
        return { ok: Boolean(out && out.ok), currentTime: out?.currentTime ?? targetTime };
      } catch (_) {
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_CONTROL') {
      const action = msg.action; // 'toggle' | 'next' | 'prev'
      if (!['toggle', 'next', 'prev'].includes(action)) return { ok: false };
      try {
        const res = await chrome.scripting.executeScript({
          target: { tabId },
          world: 'MAIN',
          func: pageControlMedia,
          args: [action],
        });
        const out = res && res[0] ? res[0].result : { ok: false };
        const entry = trackedTabs.get(tabId);
        if (entry && action === 'toggle' && typeof out.isPlaying === 'boolean') {
          entry.isPlaying = out.isPlaying;
          entry.lastAudibleAt = Date.now();
        }
        persistState(true);
        // Re-probe metadata shortly after next/prev/toggle so track title & cover update
        scheduleSync(action === 'toggle' ? 320 : 650, true);
        return { ok: Boolean(out && out.ok), isPlaying: out ? out.isPlaying : null };
      } catch (_) {
        return { ok: false };
      }
    }

    if (msg.type === 'HD_MEDIA_DISMISS_PAUSED') {
      for (const [id, entry] of trackedTabs.entries()) {
        if (!entry.isPlaying) trackedTabs.delete(id);
      }
      persistState(true);
      return { ok: true };
    }

    return { ok: false };
  }

  async function probeExplicitTab(tab) {
    if (!tab || !Number.isInteger(tab.id) || !isInjectableUrl(tab.url)) return null;
    const meta = await probeTabMetadata(tab);
    if (!meta || !meta.hasMediaEl) return null;
    const now = Date.now();
    const host = extractHostLabel(tab.url);
    const prev = trackedTabs.get(tab.id);
    const entry = prev || {
      tabId: tab.id,
      windowId: tab.windowId,
      title: meta.title || cleanTabTitle(tab.title, host),
      tabTitle: String(tab.title || '').trim(),
      artist: meta.artist || '',
      sourceName: friendlySourceName(tab.url),
      favIconUrl: tab.favIconUrl || '',
      artwork: meta.artwork || '',
      url: tab.url || '',
      isPlaying: Boolean(meta.elPlaying && !meta.elMuted && !(tab.mutedInfo && tab.mutedInfo.muted)),
      muted: Boolean((tab.mutedInfo && tab.mutedInfo.muted) || meta.elMuted),
      volume: Number.isFinite(Number(meta.volume)) ? meta.volume : 100,
      currentTime: Number(meta.currentTime) || 0,
      duration: Number(meta.duration) || 0,
      playbackRate: Number(meta.playbackRate) || 1,
      canSkip: meta.canSkip !== false,
      lastAudibleAt: now,
      lastProbedAt: now,
    };
    entry.windowId = tab.windowId;
    entry.url = tab.url || entry.url;
    entry.tabTitle = String(tab.title || entry.tabTitle || '').trim();
    entry.sourceName = friendlySourceName(entry.url);
    entry.favIconUrl = tab.favIconUrl || entry.favIconUrl;
    if (meta.title) entry.title = meta.title;
    if (meta.artist) entry.artist = meta.artist;
    if (meta.artwork) entry.artwork = meta.artwork;
    entry.muted = Boolean((tab.mutedInfo && tab.mutedInfo.muted) || meta.elMuted);
    entry.isPlaying = Boolean(meta.elPlaying && !entry.muted);
    entry.currentTime = Number(meta.currentTime) || 0;
    entry.duration = Number(meta.duration) || 0;
    entry.playbackRate = Number(meta.playbackRate) || 1;
    entry.lastProbedAt = now;
    trackedTabs.set(tab.id, entry);
    preferredTabId = tab.id;
    persistState(true);
    return entry;
  }

  // ---------- Chrome Listeners ----------

  if (chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return false;

      if (msg.type === 'HD_MEDIA_GET_STATE') {
        (async () => {
          await refreshAudibleTabs(false);
          if (msg.includeActiveTab && trackedTabs.size === 0 && chrome.tabs) {
            let targetTab = sender?.tab && Number.isInteger(sender.tab.id) ? sender.tab : null;
            if (!targetTab || !isInjectableUrl(targetTab.url)) {
              const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }).catch(() => []);
              if (active && isInjectableUrl(active.url)) targetTab = active;
            }
            if (targetTab && isInjectableUrl(targetTab.url)) {
              await probeExplicitTab(targetTab);
            }
          }
          return { ok: true, state: buildPublicState() };
        })()
          .then(sendResponse)
          .catch(() => sendResponse({ ok: true, state: buildPublicState() }));
        return true;
      }

      if (
        msg.type === 'HD_MEDIA_CONTROL'
        || msg.type === 'HD_MEDIA_SET_VOLUME'
        || msg.type === 'HD_MEDIA_SET_RATE'
        || msg.type === 'HD_MEDIA_SEEK'
        || msg.type === 'HD_MEDIA_TOGGLE_MUTE'
        || msg.type === 'HD_MEDIA_JUMP_TAB'
        || msg.type === 'HD_MEDIA_MUTE_OTHERS'
        || msg.type === 'HD_MEDIA_SELECT_TAB'
        || msg.type === 'HD_MEDIA_DISMISS_PAUSED'
      ) {
        handleMediaAction(msg)
          .then(sendResponse)
          .catch(() => sendResponse({ ok: false }));
        return true;
      }

      return false;
    });
  }

  if (chrome.tabs && chrome.tabs.onUpdated) {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.audible !== undefined || changeInfo.mutedInfo !== undefined) {
        scheduleSync(80, changeInfo.audible === true);
        return;
      }
      if (trackedTabs.has(tabId) && (changeInfo.title || changeInfo.favIconUrl || changeInfo.status === 'complete')) {
        scheduleSync(250, true);
        return;
      }
      if (changeInfo.status === 'complete' && trackedTabs.size > 0 && tab && isInjectableUrl(tab.url)) {
        injectVinylOverlayIntoTab(tabId, tab.url);
      }
    });
  }

  if (chrome.tabs && chrome.tabs.onRemoved) {
    chrome.tabs.onRemoved.addListener((tabId) => {
      if (trackedTabs.has(tabId)) {
        trackedTabs.delete(tabId);
        if (preferredTabId === tabId) preferredTabId = null;
        persistState(true);
      }
    });
  }

  if (chrome.tabs && chrome.tabs.onActivated) {
    chrome.tabs.onActivated.addListener((activeInfo) => {
      if (trackedTabs.size > 0 && activeInfo && Number.isInteger(activeInfo.tabId)) {
        chrome.tabs.get(activeInfo.tabId, (tab) => {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (tab && isInjectableUrl(tab.url)) {
            injectVinylOverlayIntoTab(tab.id, tab.url);
          }
        });
      }
    });
  }

  if (chrome.runtime && chrome.runtime.onInstalled) {
    chrome.runtime.onInstalled.addListener(() => scheduleSync(200, true));
  }
  if (chrome.runtime && chrome.runtime.onStartup) {
    chrome.runtime.onStartup.addListener(() => scheduleSync(200, true));
  }

  // Initial scan on service worker wake-up
  scheduleSync(150, true);
})();
