// =========================================================================
// Home Desk v7.0 — Module 10: Left Live Sidebar (YouTube RSS + Twitch Live)
// - Isolated ES module mounted into a fixed left-edge overlay host (zero
//   impact on 100% full-width #board / sourceCols / relX grid projection).
// - YouTube: zero-API-key native RSS (youtube.com/feeds/videos.xml) + smart
//   @handle / channel URL / video URL / UC... resolver + 1-click open & Peek.
// - Twitch: zero-API-key live status checker (public GQL + HTML JSON-LD
//   fallback) with 5-minute auto-refresh & local cache.
// - Storage: chrome.storage.local key 'hd:v7:live_sidebar' (+ localStorage
//   fallback for standalone preview).
// =========================================================================

const STORAGE_KEY = 'hd:v7:live_sidebar';
const REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const NEW_VIDEO_WINDOW_MS = 48 * 60 * 60 * 1000; // 48 hours
const MAX_SEEN_IDS = 350;
const MAX_VIDEOS_PER_CHANNEL = 6;
const MAX_TOTAL_VIDEOS = 45;
const HOVER_OPEN_DELAY_MS = 170;
const HOVER_CLOSE_DELAY_MS = 320;
const FETCH_TIMEOUT_MS = 10000;

// Public web Client-ID used by twitch.tv frontend (requires no OAuth/API key)
const TWITCH_PUBLIC_GQL_CLIENT_ID = 'kimne78kx3ncx6brgo4mv6wki5h1ko';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Crisp minimalist vector stroke icons (zero emoji chrome)
const ICONS = {
  signal: '<svg class="ls-handle-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/></svg>',
  youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="4"/><polygon points="10 9.2 15.5 12 10 14.8" fill="currentColor" stroke="none"/></svg>',
  twitch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 3h17v11.5L16.5 19H12l-3 3v-3H4V3z"/><path d="M15 8v4M11 8v4"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6a1 1 0 0 1 1-1h.5a1 1 0 0 0 0-2h-9a1 1 0 0 0 0 2H8a1 1 0 0 1 1 1v4.76Z"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  peek: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.7"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
};

// ---------- Storage Helpers ----------
const hasChromeStorage = () => (
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
);

function createDefaultStore() {
  return {
    version: 1,
    pinned: false,
    activeTab: 'youtube',
    youtubeChannels: [],
    twitchStreamers: [],
    seenVideoIds: [],
    cache: {
      youtube: { updatedAt: 0, videos: [] },
      twitch: { updatedAt: 0, streams: {} },
    },
  };
}

function normalizeStore(raw) {
  const def = createDefaultStore();
  if (!raw || typeof raw !== 'object') return def;
  return {
    version: 1,
    pinned: Boolean(raw.pinned),
    activeTab: raw.activeTab === 'twitch' ? 'twitch' : 'youtube',
    youtubeChannels: Array.isArray(raw.youtubeChannels)
      ? raw.youtubeChannels.filter((c) => c && typeof c.id === 'string' && /^UC[\w-]{20,}$/.test(c.id))
      : [],
    twitchStreamers: Array.isArray(raw.twitchStreamers)
      ? raw.twitchStreamers
          .filter((s) => s && typeof s.login === 'string' && s.login.trim())
          .map((s) => ({
            login: s.login.trim().toLowerCase(),
            displayName: String(s.displayName || s.login).trim(),
            addedAt: Number(s.addedAt) || Date.now(),
          }))
      : [],
    seenVideoIds: Array.isArray(raw.seenVideoIds)
      ? raw.seenVideoIds.filter((id) => typeof id === 'string').slice(-MAX_SEEN_IDS)
      : [],
    cache: {
      youtube: {
        updatedAt: Number(raw.cache?.youtube?.updatedAt) || 0,
        videos: Array.isArray(raw.cache?.youtube?.videos) ? raw.cache.youtube.videos : [],
      },
      twitch: {
        updatedAt: Number(raw.cache?.twitch?.updatedAt) || 0,
        streams: raw.cache?.twitch?.streams && typeof raw.cache.twitch.streams === 'object'
          ? raw.cache.twitch.streams
          : {},
      },
    },
  };
}

async function loadStore() {
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      return normalizeStore(res?.[STORAGE_KEY]);
    } catch (_) {
      return createDefaultStore();
    }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return normalizeStore(raw ? JSON.parse(raw) : null);
  } catch (_) {
    return createDefaultStore();
  }
}

async function saveStore(data) {
  const clean = normalizeStore(data);
  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: clean });
      return;
    } catch (_) {
      // fall through
    }
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch (_) {
    // ignore quota errors
  }
}

// ---------- Network Helper with Timeout ----------
async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Formatting Helpers ----------
function formatRelativeTime(isoOrMs) {
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'только что';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} мин`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ч`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} д`;
  const months = Math.floor(days / 30);
  return `${months} мес`;
}

function formatViewers(num) {
  const n = Math.max(0, Number(num) || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 10000) return `${Math.round(n / 1000)}K`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
}

function formatUpdatedClock(ts) {
  if (!ts) return 'не обновлялось';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `обновлено в ${hh}:${mm}`;
}

// =========================================================================
// YOUTUBE: Channel Resolver + Free RSS Parser (Zero API Keys)
// =========================================================================

export function parseYoutubeInput(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  // Direct UC channel ID
  if (/^UC[A-Za-z0-9_-]{20,}$/.test(raw)) {
    return { kind: 'id', channelId: raw, handle: '' };
  }

  // Bare @handle
  if (/^@[A-Za-z0-9._-]{2,60}$/.test(raw)) {
    return { kind: 'url', targetUrl: `https://www.youtube.com/${raw}`, handle: raw };
  }

  // URL normalization
  let urlStr = raw;
  if (!/^https?:\/\//i.test(urlStr)) {
    if (/(?:youtube\.com|youtu\.be)/i.test(urlStr)) {
      urlStr = `https://${urlStr}`;
    } else if (/^[A-Za-z0-9._-]{2,60}$/.test(urlStr)) {
      // Treat plain handle without @ as @handle
      return { kind: 'url', targetUrl: `https://www.youtube.com/@${urlStr}`, handle: `@${urlStr}` };
    } else {
      return null;
    }
  }

  let u;
  try {
    u = new URL(urlStr);
  } catch (_) {
    return null;
  }

  const host = u.hostname.replace(/^www\./i, '').toLowerCase();
  if (host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'youtu.be') {
    return null;
  }

  // Direct /channel/UC...
  const chMatch = u.pathname.match(/^\/channel\/(UC[A-Za-z0-9_-]{20,})/i);
  if (chMatch) {
    return { kind: 'id', channelId: chMatch[1], handle: '' };
  }

  // RSS feed URL pasted directly
  if (u.pathname.includes('/feeds/videos.xml') && u.searchParams.get('channel_id')) {
    const cid = u.searchParams.get('channel_id');
    if (/^UC[A-Za-z0-9_-]{20,}$/.test(cid)) {
      return { kind: 'id', channelId: cid, handle: '' };
    }
  }

  // Handle /@name, /c/name, /user/name, or video link
  const handleMatch = u.pathname.match(/^\/(@[A-Za-z0-9._-]+)/);
  const handle = handleMatch ? handleMatch[1] : '';
  return { kind: 'url', targetUrl: u.toString(), handle };
}

export async function resolveYoutubeChannel(rawInput) {
  const parsed = parseYoutubeInput(rawInput);
  if (!parsed) {
    throw new Error('Вставь ссылку на канал YouTube, @handle или UC-идентификатор');
  }

  let channelId = '';
  let handle = parsed.handle || '';
  let fallbackTitle = handle || '';

  if (parsed.kind === 'id') {
    channelId = parsed.channelId;
  } else {
    const res = await fetchWithTimeout(parsed.targetUrl, {
      credentials: 'omit',
      headers: { Accept: 'text/html' },
    });
    if (!res.ok) {
      throw new Error(`YouTube вернул ошибку ${res.status}`);
    }
    const html = await res.text();

    // Multiple resilient extraction patterns for YouTube channel HTML
    const idPatterns = [
      /<meta\s+itemprop="identifier"\s+content="(UC[A-Za-z0-9_-]{20,})"/i,
      /<link\s+rel="canonical"\s+href="https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{20,})"/i,
      /"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{20,})"/,
      /"channelId"\s*:\s*"(UC[A-Za-z0-9_-]{20,})"/,
      /youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[A-Za-z0-9_-]{20,})/i,
    ];
    for (const rx of idPatterns) {
      const m = html.match(rx);
      if (m && m[1]) {
        channelId = m[1];
        break;
      }
    }

    if (!channelId) {
      throw new Error('Не удалось найти channel_id — проверь ссылку или @handle');
    }

    if (!handle) {
      const hMatch = html.match(/"canonicalBaseUrl"\s*:\s*"\/(@[A-Za-z0-9._-]+)"/);
      if (hMatch) handle = hMatch[1];
    }

    const titleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i);
    if (titleMatch && titleMatch[1]) {
      fallbackTitle = titleMatch[1].trim();
    }
  }

  // Verify via RSS feed and get authoritative channel name + initial videos
  const feed = await fetchYoutubeRss(channelId);
  return {
    channel: {
      id: channelId,
      handle: handle || '',
      title: feed.channelTitle || fallbackTitle || channelId,
      url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${channelId}`,
      addedAt: Date.now(),
    },
    videos: feed.videos,
  };
}

export async function fetchYoutubeRss(channelId) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetchWithTimeout(url, { credentials: 'omit' });
  if (!res.ok) {
    throw new Error(`RSS недоступен (HTTP ${res.status})`);
  }
  const xmlText = await res.text();
  return parseYoutubeRssXml(xmlText, channelId);
}

export function parseYoutubeRssXml(xmlText, fallbackChannelId = '') {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Некорректный XML в YouTube RSS');
  }

  const feedTitleEl = doc.querySelector('feed > title');
  const channelTitle = feedTitleEl ? feedTitleEl.textContent.trim() : '';

  const entries = Array.from(doc.querySelectorAll('feed > entry'));
  const videos = [];

  for (const entry of entries.slice(0, MAX_VIDEOS_PER_CHANNEL)) {
    const getTag = (localName) => {
      const el = entry.getElementsByTagNameNS('*', localName)[0] || entry.querySelector(localName);
      return el ? el.textContent.trim() : '';
    };

    const videoId = getTag('videoId');
    const title = getTag('title');
    const published = getTag('published') || getTag('updated');
    const authorName = entry.querySelector('author > name')?.textContent?.trim() || channelTitle;
    const linkEl = entry.querySelector('link[rel="alternate"]') || entry.querySelector('link');
    const href = linkEl?.getAttribute('href') || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');

    if (!videoId || !title) continue;

    const publishedMs = Date.parse(published) || 0;
    videos.push({
      videoId,
      channelId: getTag('channelId') || fallbackChannelId,
      channelTitle: authorName || channelTitle,
      title,
      url: href,
      thumbnail: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`,
      published,
      publishedMs,
    });
  }

  return { channelTitle, videos };
}

// =========================================================================
// TWITCH: Zero-API-Key Live Tracker (Public GQL + HTML JSON-LD Fallback)
// =========================================================================

export function parseTwitchInput(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;

  // Bare username or @username
  const cleaned = raw.replace(/^@/, '');
  if (/^[a-zA-Z0-9_]{2,25}$/.test(cleaned)) {
    return cleaned.toLowerCase();
  }

  // URL form: twitch.tv/username
  let urlStr = raw;
  if (!/^https?:\/\//i.test(urlStr) && /twitch\.tv\//i.test(urlStr)) {
    urlStr = `https://${urlStr}`;
  }
  try {
    const u = new URL(urlStr);
    const host = u.hostname.replace(/^(www|m)\./i, '').toLowerCase();
    if (host !== 'twitch.tv') return null;
    const seg = u.pathname.split('/').filter(Boolean)[0] || '';
    if (/^[a-zA-Z0-9_]{2,25}$/.test(seg)) {
      return seg.toLowerCase();
    }
  } catch (_) {
    // invalid URL
  }
  return null;
}

async function fetchTwitchBatchGql(logins) {
  if (!logins.length) return {};

  const query = `query LiveSidebarUser($login: String!) {
    user(login: $login) {
      login
      displayName
      profileImageURL(width: 70)
      stream {
        id
        title
        viewersCount
        createdAt
        game { name }
        previewImageURL(width: 320, height: 180)
      }
    }
  }`;

  const payload = logins.map((login) => ({
    operationName: 'LiveSidebarUser',
    variables: { login },
    query,
  }));

  const res = await fetchWithTimeout('https://gql.twitch.tv/gql', {
    method: 'POST',
    credentials: 'omit',
    headers: {
      'Client-Id': TWITCH_PUBLIC_GQL_CLIENT_ID,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Twitch GQL HTTP ${res.status}`);
  }

  const arr = await res.json();
  if (!Array.isArray(arr)) {
    throw new Error('Unexpected Twitch GQL response');
  }

  const out = {};
  arr.forEach((item, idx) => {
    const reqLogin = logins[idx];
    const user = item?.data?.user;
    if (!user) {
      out[reqLogin] = {
        login: reqLogin,
        displayName: reqLogin,
        avatar: '',
        isLive: false,
        title: '',
        game: '',
        viewers: 0,
        startedAt: '',
        preview: '',
        notFound: true,
      };
      return;
    }

    const st = user.stream;
    const isLive = Boolean(st && st.id);
    out[reqLogin] = {
      login: user.login || reqLogin,
      displayName: user.displayName || user.login || reqLogin,
      avatar: user.profileImageURL || '',
      isLive,
      title: isLive ? String(st.title || '') : '',
      game: isLive ? String(st.game?.name || '') : '',
      viewers: isLive ? Math.max(0, Number(st.viewersCount) || 0) : 0,
      startedAt: isLive ? String(st.createdAt || '') : '',
      preview: isLive
        ? (st.previewImageURL || `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(reqLogin)}-320x180.jpg`)
        : '',
    };
  });

  return out;
}

async function fetchTwitchHtmlFallback(login) {
  const res = await fetchWithTimeout(`https://www.twitch.tv/${encodeURIComponent(login)}`, {
    credentials: 'omit',
    headers: { Accept: 'text/html' },
  });
  if (!res.ok) {
    return { login, displayName: login, avatar: '', isLive: false, title: '', game: '', viewers: 0, startedAt: '', preview: '' };
  }
  const html = await res.text();
  const isLive = /"isLiveBroadcast"\s*:\s*true/i.test(html);
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  const ogImg = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i);
  return {
    login,
    displayName: login,
    avatar: ogImg ? ogImg[1] : '',
    isLive,
    title: isLive && descMatch ? descMatch[1].trim() : '',
    game: '',
    viewers: 0,
    startedAt: '',
    preview: isLive ? `https://static-cdn.jtvnw.net/previews-ttv/live_user_${encodeURIComponent(login)}-320x180.jpg` : '',
  };
}

export async function fetchTwitchStatuses(logins) {
  const clean = Array.from(new Set(logins.map((l) => String(l || '').trim().toLowerCase()).filter(Boolean)));
  if (!clean.length) return {};

  try {
    return await fetchTwitchBatchGql(clean);
  } catch (_) {
    // Graceful per-channel HTML fallback if GQL is temporarily unreachable
    const settled = await Promise.allSettled(clean.map((login) => fetchTwitchHtmlFallback(login)));
    const out = {};
    settled.forEach((r, idx) => {
      const login = clean[idx];
      out[login] = r.status === 'fulfilled'
        ? r.value
        : { login, displayName: login, avatar: '', isLive: false, title: '', game: '', viewers: 0, startedAt: '', preview: '' };
    });
    return out;
  }
}

// =========================================================================
// MAIN CONTROLLER: initLiveSidebar(api)
// =========================================================================

export function initLiveSidebar(api = {}) {
  if (document.body.classList.contains('is-sidepanel')) {
    return { open() {}, close() {}, toggle() {}, refresh() {}, isOpen: () => false, destroy() {} };
  }

  // Prevent duplicate mounts
  const existing = document.getElementById('liveSidebarHost');
  if (existing) existing.remove();

  const notify = (msg) => {
    if (typeof api.toast === 'function') api.toast(msg);
  };

  let store = createDefaultStore();
  let isOpen = false;
  let isRefreshing = false;
  let addFormOpen = false;
  let subsOpen = false;
  let hoverOpenTimer = 0;
  let hoverCloseTimer = 0;
  let autoRefreshTimer = 0;
  let activePeekEl = null;

  // ---------- Build Root DOM ----------
  const root = document.createElement('div');
  root.id = 'liveSidebarHost';
  root.className = 'ls-root';
  root.innerHTML = `
    <button type="button" class="ls-handle" aria-label="Открыть Live Sidebar" aria-expanded="false" title="YouTube и Twitch (Live Sidebar)">
      ${ICONS.signal}
      <span class="ls-handle-dot" hidden></span>
      <span class="ls-handle-count" hidden>0</span>
    </button>
    <aside class="ls-panel" role="complementary" aria-label="YouTube и Twitch трекер">
      <div class="ls-head">
        <div class="ls-title-wrap">
          <span class="ls-title-dot" aria-hidden="true"></span>
          <span class="ls-title">Live Sidebar</span>
        </div>
        <div class="ls-head-actions">
          <button type="button" class="ls-icon-btn" data-act="refresh" title="Обновить ленту" aria-label="Обновить ленту">${ICONS.refresh}</button>
          <button type="button" class="ls-icon-btn" data-act="toggle-add" title="Добавить канал или стримера" aria-label="Добавить канал">${ICONS.plus}</button>
          <button type="button" class="ls-icon-btn" data-act="pin" title="Закрепить панель" aria-label="Закрепить панель" aria-pressed="false">${ICONS.pin}</button>
          <button type="button" class="ls-icon-btn" data-act="close" title="Скрыть панель (Esc)" aria-label="Скрыть панель">${ICONS.close}</button>
        </div>
      </div>

      <div class="ls-tabs-bar">
        <div class="ls-tabs" role="tablist" aria-label="Источники">
          <button type="button" class="ls-tab is-active" role="tab" data-tab="youtube" aria-selected="true">
            ${ICONS.youtube}
            <span>YouTube</span>
            <span class="ls-tab-badge" data-badge="youtube" hidden>0</span>
          </button>
          <button type="button" class="ls-tab" role="tab" data-tab="twitch" aria-selected="false">
            ${ICONS.twitch}
            <span>Twitch</span>
            <span class="ls-tab-badge is-live" data-badge="twitch" hidden>0</span>
          </button>
        </div>
      </div>

      <div class="ls-add-wrap" hidden>
        <form class="ls-add-well" data-form="add">
          <input type="text" class="ls-add-input" autocomplete="off" spellcheck="false" placeholder="@handle или ссылка YouTube">
          <button type="submit" class="ls-add-submit">Добавить</button>
        </form>
        <div class="ls-add-hint"></div>
      </div>

      <div class="ls-subbar">
        <button type="button" class="ls-sub-btn" data-act="toggle-subs">
          ${ICONS.list}
          <span data-subs-label>Подписки (0)</span>
        </button>
        <button type="button" class="ls-sub-btn" data-act="mark-seen" hidden>
          ${ICONS.check}
          <span>Прочитано</span>
        </button>
      </div>

      <div class="ls-subs-list" hidden></div>
      <div class="ls-body" role="tabpanel"></div>

      <div class="ls-foot">
        <span class="ls-foot-ts">Загрузка…</span>
        <span>Авто · 5 мин</span>
      </div>
    </aside>
  `;
  document.body.appendChild(root);

  const handleBtn = root.querySelector('.ls-handle');
  const handleDot = root.querySelector('.ls-handle-dot');
  const handleCount = root.querySelector('.ls-handle-count');
  const panelEl = root.querySelector('.ls-panel');
  const titleDot = root.querySelector('.ls-title-dot');
  const refreshBtn = root.querySelector('[data-act="refresh"]');
  const toggleAddBtn = root.querySelector('[data-act="toggle-add"]');
  const pinBtn = root.querySelector('[data-act="pin"]');
  const closeBtn = root.querySelector('[data-act="close"]');
  const tabBtns = Array.from(root.querySelectorAll('.ls-tab'));
  const ytBadge = root.querySelector('[data-badge="youtube"]');
  const twBadge = root.querySelector('[data-badge="twitch"]');
  const addWrap = root.querySelector('.ls-add-wrap');
  const addForm = root.querySelector('[data-form="add"]');
  const addInput = root.querySelector('.ls-add-input');
  const addSubmit = root.querySelector('.ls-add-submit');
  const addHint = root.querySelector('.ls-add-hint');
  const toggleSubsBtn = root.querySelector('[data-act="toggle-subs"]');
  const subsLabel = root.querySelector('[data-subs-label]');
  const markSeenBtn = root.querySelector('[data-act="mark-seen"]');
  const subsListEl = root.querySelector('.ls-subs-list');
  const bodyEl = root.querySelector('.ls-body');
  const footTsEl = root.querySelector('.ls-foot-ts');

  // ---------- Computed Counters ----------
  function getUnseenVideos() {
    const seen = new Set(store.seenVideoIds);
    const cutoff = Date.now() - NEW_VIDEO_WINDOW_MS;
    return (store.cache.youtube.videos || []).filter((v) => (
      v && v.videoId && !seen.has(v.videoId) && (v.publishedMs || 0) >= cutoff
    ));
  }

  function getLiveTwitchCount() {
    const streams = store.cache.twitch.streams || {};
    return store.twitchStreamers.reduce((acc, s) => acc + (streams[s.login]?.isLive ? 1 : 0), 0);
  }

  // ---------- Open / Close / Pin State ----------
  function setOpen(next) {
    isOpen = Boolean(next);
    root.classList.toggle('is-open', isOpen);
    handleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }

  function clearHoverTimers() {
    clearTimeout(hoverOpenTimer);
    clearTimeout(hoverCloseTimer);
  }

  function setPinned(next) {
    store.pinned = Boolean(next);
    pinBtn.classList.toggle('is-active', store.pinned);
    pinBtn.setAttribute('aria-pressed', store.pinned ? 'true' : 'false');
    pinBtn.title = store.pinned ? 'Открепить панель' : 'Закрепить панель';
    if (store.pinned) setOpen(true);
    saveStore(store);
  }

  function setAddFormVisible(show, focusInput = false) {
    addFormOpen = Boolean(show);
    addWrap.hidden = !addFormOpen;
    toggleAddBtn.classList.toggle('is-active', addFormOpen);
    addHint.textContent = '';
    addHint.classList.remove('is-error');
    addInput.placeholder = store.activeTab === 'youtube'
      ? '@handle или ссылка на канал YouTube'
      : 'Ник стримера или twitch.tv/...';
    if (addFormOpen && focusInput) {
      requestAnimationFrame(() => addInput.focus());
    }
  }

  // ---------- Peek Modal (Supports 06_peek_pip + Built-in Embed Fallback) ----------
  function closePeekModal() {
    if (!activePeekEl) return;
    const node = activePeekEl;
    activePeekEl = null;
    node.classList.remove('is-visible');
    setTimeout(() => node.remove(), 190);
  }

  function openTwitchPip(url, title = '') {
    const twUrl = url || 'https://www.twitch.tv/';
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({
        type: 'HD_PEEK_OPEN_POPUP',
        url: twUrl,
        title,
        mode: 'pip',
        width: 520,
        height: 340,
      }, (res) => {
        if (chrome.runtime.lastError || !res?.ok) {
          window.open(twUrl, '_blank', 'popup,width=520,height=340');
        }
      });
    } else {
      window.open(twUrl, '_blank', 'popup,width=520,height=340');
    }
  }

  function openPeekPreview({ kind, id, title, url }) {
    if (kind === 'twitch') {
      const twUrl = url || (id ? `https://www.twitch.tv/${encodeURIComponent(id)}` : 'https://www.twitch.tv/');
      openTwitchPip(twUrl, title || id || 'Twitch');
      return;
    }
    // Allow 06_peek_pip module to intercept if registered globally
    if (typeof window.__HD_OPEN_PEEK === 'function') {
      try {
        window.__HD_OPEN_PEEK(url, { title });
        return;
      } catch (_) {
        // fallback to built-in embed modal
      }
    }

    closePeekModal();

    let embedSrc = '';
    if (kind === 'youtube' && id) {
      embedSrc = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0`;
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    const back = document.createElement('div');
    back.className = 'ls-peek-backdrop';
    back.setAttribute('role', 'dialog');
    back.setAttribute('aria-modal', 'true');
    back.setAttribute('aria-label', title || 'Предпросмотр');
    back.innerHTML = `
      <div class="ls-peek-dialog">
        <div class="ls-peek-head">
          <div class="ls-peek-title">${esc(title || url)}</div>
          <div class="ls-peek-actions">
            <a class="ls-peek-open-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
              <span>Открыть</span>
              ${ICONS.ext}
            </a>
            <button type="button" class="ls-icon-btn" data-peek-close aria-label="Закрыть предпросмотр">${ICONS.close}</button>
          </div>
        </div>
        <div class="ls-peek-frame-wrap">
          <iframe class="ls-peek-frame" src="${esc(embedSrc)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
        </div>
      </div>
    `;

    back.addEventListener('click', (e) => {
      if (e.target === back || e.target.closest('[data-peek-close]')) {
        closePeekModal();
      }
    });

    document.body.appendChild(back);
    activePeekEl = back;
    requestAnimationFrame(() => back.classList.add('is-visible'));
  }

  // ---------- Render UI ----------
  function renderBadges() {
    const unseenCount = getUnseenVideos().length;
    const liveCount = getLiveTwitchCount();
    const total = unseenCount + liveCount;

    handleDot.hidden = total === 0;
    handleCount.hidden = total === 0;
    handleCount.textContent = total > 99 ? '99+' : String(total);
    titleDot.classList.toggle('is-active', total > 0);

    ytBadge.hidden = unseenCount === 0;
    ytBadge.textContent = unseenCount > 99 ? '99+' : String(unseenCount);

    twBadge.hidden = liveCount === 0;
    twBadge.textContent = String(liveCount);
  }

  function renderSubscriptionsList() {
    const isYt = store.activeTab === 'youtube';
    const items = isYt ? store.youtubeChannels : store.twitchStreamers;
    subsLabel.textContent = `Подписки (${items.length})`;
    toggleSubsBtn.classList.toggle('is-active', subsOpen);
    subsListEl.hidden = !subsOpen;

    if (!subsOpen) return;

    if (!items.length) {
      subsListEl.innerHTML = `<div class="ls-add-hint" style="padding:4px 2px;">${isYt ? 'Нет добавленных каналов YouTube' : 'Нет добавленных стримеров Twitch'}</div>`;
      return;
    }

    subsListEl.innerHTML = items.map((item) => {
      if (isYt) {
        return `
          <div class="ls-sub-row">
            <div class="ls-sub-meta">
              <span class="ls-sub-name">${esc(item.title || item.id)}</span>
              <span class="ls-sub-handle">${esc(item.handle || item.id)}</span>
            </div>
            <button type="button" class="ls-sub-del" data-del-yt="${esc(item.id)}" title="Удалить канал" aria-label="Удалить ${esc(item.title || item.id)}">${ICONS.trash}</button>
          </div>
        `;
      }
      return `
        <div class="ls-sub-row">
          <div class="ls-sub-meta">
            <span class="ls-sub-name">${esc(item.displayName || item.login)}</span>
            <span class="ls-sub-handle">twitch.tv/${esc(item.login)}</span>
          </div>
          <button type="button" class="ls-sub-del" data-del-tw="${esc(item.login)}" title="Удалить стримера" aria-label="Удалить ${esc(item.displayName || item.login)}">${ICONS.trash}</button>
        </div>
      `;
    }).join('');
  }

  function renderYoutubeFeed() {
    const unseen = getUnseenVideos();
    const unseenIds = new Set(unseen.map((v) => v.videoId));
    markSeenBtn.hidden = unseen.length === 0;

    if (!store.youtubeChannels.length) {
      bodyEl.innerHTML = `
        <div class="ls-empty">
          <div class="ls-empty-icon">${ICONS.youtube}</div>
          <h3>Свежие ролики YouTube</h3>
          <p>Добавь любимые каналы по @handle или ссылке — лента работает через встроенный RSS без API-ключей.</p>
          <button type="button" class="ls-empty-cta" data-empty-add>Добавить канал</button>
        </div>
      `;
      return;
    }

    const videos = store.cache.youtube.videos || [];
    if (!videos.length) {
      bodyEl.innerHTML = `
        <div class="ls-empty">
          <div class="ls-empty-icon">${ICONS.youtube}</div>
          <h3>${isRefreshing ? 'Загружаем ленту…' : 'Пока нет роликов'}</h3>
          <p>${isRefreshing ? 'Проверяем RSS-ленты добавленных каналов.' : 'Нажми обновить, чтобы подтянуть последние видео.'}</p>
        </div>
      `;
      return;
    }

    bodyEl.innerHTML = videos.map((v) => {
      const isNew = unseenIds.has(v.videoId);
      return `
        <article class="ls-yt-card" data-vid="${esc(v.videoId)}">
          <a class="ls-yt-link" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" data-yt-open="${esc(v.videoId)}">
            <div class="ls-yt-thumb-wrap">
              <img class="ls-yt-thumb" src="${esc(v.thumbnail)}" alt="" loading="lazy">
              ${isNew ? '<span class="ls-new-pill">Новое</span>' : ''}
            </div>
            <div class="ls-yt-info">
              <div class="ls-yt-title">${esc(v.title)}</div>
              <div class="ls-yt-meta">
                <span class="ls-yt-channel">${esc(v.channelTitle)}</span>
                <span class="ls-yt-time">${esc(formatRelativeTime(v.publishedMs || v.published))}</span>
              </div>
            </div>
          </a>
          <div class="ls-card-footer">
            <button type="button" class="ls-peek-btn" data-peek-yt="${esc(v.videoId)}" data-peek-title="${esc(v.title)}" data-peek-url="${esc(v.url)}" title="Быстрый просмотр (или Alt+Click)">
              ${ICONS.peek}
              <span>Peek</span>
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  function renderTwitchFeed() {
    markSeenBtn.hidden = true;

    if (!store.twitchStreamers.length) {
      bodyEl.innerHTML = `
        <div class="ls-empty">
          <div class="ls-empty-icon">${ICONS.twitch}</div>
          <h3>Кто в эфире на Twitch</h3>
          <p>Добавь ники стримеров или ссылки twitch.tv — статус, игра и зрители обновляются каждые 5 минут.</p>
          <button type="button" class="ls-empty-cta" data-empty-add>Добавить стримера</button>
        </div>
      `;
      return;
    }

    const streams = store.cache.twitch.streams || {};
    const enriched = store.twitchStreamers.map((s) => {
      const st = streams[s.login] || {};
      return {
        login: s.login,
        displayName: st.displayName || s.displayName || s.login,
        avatar: st.avatar || '',
        isLive: Boolean(st.isLive),
        title: st.title || '',
        game: st.game || '',
        viewers: Number(st.viewers) || 0,
        startedAt: st.startedAt || '',
        preview: st.preview || '',
      };
    });

    const liveList = enriched.filter((s) => s.isLive).sort((a, b) => b.viewers - a.viewers);
    const offlineList = enriched.filter((s) => !s.isLive);

    const parts = [];

    if (liveList.length) {
      parts.push(`<div class="ls-section-label"><span>В эфире</span><span>${liveList.length}</span></div>`);
      for (const s of liveList) {
        const url = `https://www.twitch.tv/${encodeURIComponent(s.login)}`;
        const initials = (s.displayName || s.login).slice(0, 2).toUpperCase();
        parts.push(`
          <article class="ls-tw-card is-live">
            <a class="ls-tw-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
              ${s.preview ? `
                <div class="ls-tw-preview-wrap">
                  <img class="ls-tw-preview" src="${esc(s.preview)}" alt="" loading="lazy">
                  <span class="ls-tw-live-chip">LIVE</span>
                  ${s.viewers > 0 ? `<span class="ls-tw-viewers-chip">${esc(formatViewers(s.viewers))}</span>` : ''}
                </div>
              ` : ''}
              <div class="ls-tw-row">
                ${s.avatar
                  ? `<img class="ls-tw-avatar" src="${esc(s.avatar)}" alt="" loading="lazy">`
                  : `<span class="ls-tw-avatar">${esc(initials)}</span>`}
                <div class="ls-tw-info">
                  <div class="ls-tw-top">
                    <span class="ls-tw-name">${esc(s.displayName)}</span>
                  </div>
                  ${s.game ? `<div class="ls-tw-game">${esc(s.game)}</div>` : ''}
                  ${s.title ? `<div class="ls-tw-stream-title">${esc(s.title)}</div>` : ''}
                </div>
              </div>
            </a>
            <div class="ls-card-footer">
              <button type="button" class="ls-peek-btn" data-peek-tw="${esc(s.login)}" data-peek-title="${esc(s.displayName + (s.game ? ' · ' + s.game : ''))}" data-peek-url="${esc(url)}" title="Быстрый просмотр (или Alt+Click)">
                ${ICONS.peek}
                <span>Peek</span>
              </button>
            </div>
          </article>
        `);
      }
    } else {
      parts.push(`
        <div class="ls-empty" style="padding:18px 12px;">
          <div class="ls-empty-icon">${ICONS.twitch}</div>
          <h3>Сейчас никто не стримит</h3>
          <p>Как только кто-то выйдет в эфир, на язычке слева появится зелёная точка.</p>
        </div>
      `);
    }

    if (offlineList.length) {
      parts.push(`<div class="ls-section-label"><span>Оффлайн</span><span>${offlineList.length}</span></div>`);
      for (const s of offlineList) {
        const url = `https://www.twitch.tv/${encodeURIComponent(s.login)}`;
        parts.push(`
          <a class="ls-tw-offline" href="${esc(url)}" target="_blank" rel="noopener noreferrer">
            <span class="ls-tw-off-left">
              <span class="ls-tw-off-dot" aria-hidden="true"></span>
              <span class="ls-tw-name">${esc(s.displayName)}</span>
            </span>
            <span class="ls-tw-off-status">оффлайн</span>
          </a>
        `);
      }
    }

    bodyEl.innerHTML = parts.join('');
  }

  function renderAll() {
    tabBtns.forEach((btn) => {
      const act = btn.dataset.tab === store.activeTab;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-selected', act ? 'true' : 'false');
    });

    pinBtn.classList.toggle('is-active', store.pinned);
    pinBtn.setAttribute('aria-pressed', store.pinned ? 'true' : 'false');

    if (addFormOpen) {
      addInput.placeholder = store.activeTab === 'youtube'
        ? '@handle или ссылка на канал YouTube'
        : 'Ник стримера или twitch.tv/...';
    }

    renderBadges();
    renderSubscriptionsList();

    if (store.activeTab === 'youtube') {
      renderYoutubeFeed();
      footTsEl.textContent = formatUpdatedClock(store.cache.youtube.updatedAt);
    } else {
      renderTwitchFeed();
      footTsEl.textContent = formatUpdatedClock(store.cache.twitch.updatedAt);
    }
  }

  // ---------- Refresh Pipelines ----------
  async function refreshYoutube() {
    if (!store.youtubeChannels.length) {
      store.cache.youtube = { updatedAt: Date.now(), videos: [] };
      return;
    }

    const settled = await Promise.allSettled(
      store.youtubeChannels.map((ch) => fetchYoutubeRss(ch.id))
    );

    const merged = [];
    settled.forEach((res, idx) => {
      const ch = store.youtubeChannels[idx];
      if (res.status === 'fulfilled' && res.value) {
        if (res.value.channelTitle && res.value.channelTitle !== ch.title) {
          ch.title = res.value.channelTitle;
        }
        merged.push(...res.value.videos);
      }
    });

    // Keep cached videos for channels that failed transiently
    if (!merged.length && store.cache.youtube.videos.length) {
      return;
    }

    merged.sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
    store.cache.youtube = {
      updatedAt: Date.now(),
      videos: merged.slice(0, MAX_TOTAL_VIDEOS),
    };
  }

  async function refreshTwitch() {
    if (!store.twitchStreamers.length) {
      store.cache.twitch = { updatedAt: Date.now(), streams: {} };
      return;
    }
    const logins = store.twitchStreamers.map((s) => s.login);
    const streams = await fetchTwitchStatuses(logins);
    // Sync display names when returned by GQL
    store.twitchStreamers.forEach((s) => {
      if (streams[s.login]?.displayName) {
        s.displayName = streams[s.login].displayName;
      }
    });
    store.cache.twitch = {
      updatedAt: Date.now(),
      streams,
    };
  }

  async function refreshAll({ force = false, silent = false } = {}) {
    if (isRefreshing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!silent) notify('Нет подключения к сети');
      return;
    }

    const now = Date.now();
    const ytStale = force || (now - (store.cache.youtube.updatedAt || 0)) >= REFRESH_INTERVAL_MS;
    const twStale = force || (now - (store.cache.twitch.updatedAt || 0)) >= REFRESH_INTERVAL_MS;
    if (!ytStale && !twStale) return;

    isRefreshing = true;
    refreshBtn.classList.add('is-spinning');

    try {
      const tasks = [];
      if (ytStale) tasks.push(refreshYoutube());
      if (twStale) tasks.push(refreshTwitch());
      await Promise.allSettled(tasks);
      await saveStore(store);
      renderAll();
    } finally {
      isRefreshing = false;
      refreshBtn.classList.remove('is-spinning');
    }
  }

  // ---------- Add / Remove Handlers ----------
  async function handleAddSubmit(e) {
    e.preventDefault();
    const raw = addInput.value.trim();
    if (!raw) return;

    addHint.textContent = '';
    addHint.classList.remove('is-error');
    addSubmit.disabled = true;

    try {
      if (store.activeTab === 'youtube') {
        const { channel, videos } = await resolveYoutubeChannel(raw);
        if (store.youtubeChannels.some((c) => c.id === channel.id)) {
          addHint.textContent = `Канал «${channel.title}» уже в списке`;
          return;
        }
        store.youtubeChannels.unshift(channel);
        const existingVideos = store.cache.youtube.videos.filter((v) => v.channelId !== channel.id);
        const combined = [...videos, ...existingVideos].sort((a, b) => (b.publishedMs || 0) - (a.publishedMs || 0));
        store.cache.youtube = {
          updatedAt: Date.now(),
          videos: combined.slice(0, MAX_TOTAL_VIDEOS),
        };
        await saveStore(store);
        addInput.value = '';
        setAddFormVisible(false);
        renderAll();
        notify(`Добавлен канал «${channel.title}»`);
      } else {
        const login = parseTwitchInput(raw);
        if (!login) {
          throw new Error('Введи ник стримера (например, bratishkinoff) или ссылку twitch.tv/...');
        }
        if (store.twitchStreamers.some((s) => s.login === login)) {
          addHint.textContent = `Стример «${login}» уже в списке`;
          return;
        }
        const statusMap = await fetchTwitchStatuses([login]);
        const st = statusMap[login];
        if (st?.notFound) {
          throw new Error(`Канал twitch.tv/${login} не найден`);
        }
        const displayName = st?.displayName || login;
        store.twitchStreamers.push({ login, displayName, addedAt: Date.now() });
        store.cache.twitch.streams[login] = st || { login, displayName, isLive: false };
        store.cache.twitch.updatedAt = Date.now();
        await saveStore(store);
        addInput.value = '';
        setAddFormVisible(false);
        renderAll();
        notify(`Добавлен стример ${displayName}`);
      }
    } catch (err) {
      addHint.textContent = err?.message || 'Не удалось добавить';
      addHint.classList.add('is-error');
    } finally {
      addSubmit.disabled = false;
    }
  }

  function markVideoSeen(videoId) {
    if (!videoId) return;
    if (!store.seenVideoIds.includes(videoId)) {
      store.seenVideoIds.push(videoId);
      if (store.seenVideoIds.length > MAX_SEEN_IDS) {
        store.seenVideoIds = store.seenVideoIds.slice(-MAX_SEEN_IDS);
      }
      saveStore(store);
      renderAll();
    }
  }

  function markAllVideosSeen() {
    const seen = new Set(store.seenVideoIds);
    (store.cache.youtube.videos || []).forEach((v) => {
      if (v && v.videoId) seen.add(v.videoId);
    });
    store.seenVideoIds = Array.from(seen).slice(-MAX_SEEN_IDS);
    saveStore(store);
    renderAll();
    notify('Все ролики отмечены прочитанными');
  }

  // ---------- Event Listeners ----------
  handleBtn.addEventListener('click', () => {
    clearHoverTimers();
    setOpen(true);
  });

  // Hover-intent open on pointer devices
  handleBtn.addEventListener('pointerenter', (e) => {
    if (e.pointerType !== 'mouse') return;
    clearHoverTimers();
    hoverOpenTimer = setTimeout(() => setOpen(true), HOVER_OPEN_DELAY_MS);
  });

  handleBtn.addEventListener('pointerleave', () => {
    clearTimeout(hoverOpenTimer);
  });

  panelEl.addEventListener('pointerenter', () => {
    clearHoverTimers();
  });

  panelEl.addEventListener('pointerleave', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (store.pinned || activePeekEl) return;
    if (panelEl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    clearHoverTimers();
    hoverCloseTimer = setTimeout(() => setOpen(false), HOVER_CLOSE_DELAY_MS);
  });

  refreshBtn.addEventListener('click', () => refreshAll({ force: true }));
  toggleAddBtn.addEventListener('click', () => setAddFormVisible(!addFormOpen, true));
  pinBtn.addEventListener('click', () => setPinned(!store.pinned));
  closeBtn.addEventListener('click', () => {
    if (store.pinned) setPinned(false);
    setOpen(false);
  });

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextTab = btn.dataset.tab === 'twitch' ? 'twitch' : 'youtube';
      if (store.activeTab === nextTab) return;
      store.activeTab = nextTab;
      subsOpen = false;
      saveStore(store);
      renderAll();
    });
  });

  addForm.addEventListener('submit', handleAddSubmit);

  toggleSubsBtn.addEventListener('click', () => {
    subsOpen = !subsOpen;
    renderSubscriptionsList();
  });

  markSeenBtn.addEventListener('click', markAllVideosSeen);

  subsListEl.addEventListener('click', async (e) => {
    const delYt = e.target.closest('[data-del-yt]');
    if (delYt) {
      const cid = delYt.dataset.delYt;
      store.youtubeChannels = store.youtubeChannels.filter((c) => c.id !== cid);
      store.cache.youtube.videos = store.cache.youtube.videos.filter((v) => v.channelId !== cid);
      await saveStore(store);
      renderAll();
      notify('Канал удалён');
      return;
    }
    const delTw = e.target.closest('[data-del-tw]');
    if (delTw) {
      const login = delTw.dataset.delTw;
      store.twitchStreamers = store.twitchStreamers.filter((s) => s.login !== login);
      delete store.cache.twitch.streams[login];
      await saveStore(store);
      renderAll();
      notify('Стример удалён');
    }
  });

  bodyEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-empty-add]')) {
      setAddFormVisible(true, true);
      return;
    }

    const peekYt = e.target.closest('[data-peek-yt]');
    if (peekYt) {
      e.preventDefault();
      e.stopPropagation();
      const vid = peekYt.dataset.peekYt;
      markVideoSeen(vid);
      openPeekPreview({
        kind: 'youtube',
        id: vid,
        title: peekYt.dataset.peekTitle || 'YouTube',
        url: peekYt.dataset.peekUrl || `https://www.youtube.com/watch?v=${vid}`,
      });
      return;
    }

    const peekTw = e.target.closest('[data-peek-tw]');
    if (peekTw) {
      e.preventDefault();
      e.stopPropagation();
      const login = peekTw.dataset.peekTw;
      openPeekPreview({
        kind: 'twitch',
        id: login,
        title: peekTw.dataset.peekTitle || login,
        url: peekTw.dataset.peekUrl || `https://www.twitch.tv/${login}`,
      });
      return;
    }

    const ytOpen = e.target.closest('[data-yt-open]');
    if (ytOpen) {
      markVideoSeen(ytOpen.dataset.ytOpen);
    }
  });

  // Escape closes Peek first, then unpinned sidebar
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (activePeekEl) {
      e.stopPropagation();
      closePeekModal();
      return;
    }
    if (isOpen && !store.pinned) {
      setOpen(false);
    }
  };
  document.addEventListener('keydown', onKeyDown, true);

  // Close when clicking outside unpinned panel
  const onDocPointerDown = (e) => {
    if (!isOpen || store.pinned || activePeekEl) return;
    if (root.contains(e.target)) return;
    setOpen(false);
  };
  document.addEventListener('pointerdown', onDocPointerDown);

  // Sync changes across multiple open New Tab pages
  const onStorageChange = (changes, area) => {
    if (area !== 'local' || !changes[STORAGE_KEY]) return;
    store = normalizeStore(changes[STORAGE_KEY].newValue);
    if (store.pinned) setOpen(true);
    renderAll();
  };
  if (hasChromeStorage() && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener(onStorageChange);
  }

  // Auto-refresh every 5 minutes when tab is visible
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      refreshAll({ force: false, silent: true });
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  // ---------- Boot ----------
  (async () => {
    store = await loadStore();
    if (store.pinned) setOpen(true);
    renderAll();
    await refreshAll({ force: false, silent: true });
    autoRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAll({ force: false, silent: true });
      }
    }, REFRESH_INTERVAL_MS);
  })();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!isOpen),
    refresh: () => refreshAll({ force: true }),
    isOpen: () => isOpen,
    destroy: () => {
      clearHoverTimers();
      clearInterval(autoRefreshTimer);
      closePeekModal();
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('pointerdown', onDocPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
      if (hasChromeStorage() && chrome.storage.onChanged) {
        chrome.storage.onChanged.removeListener(onStorageChange);
      }
      root.remove();
    },
  };
}
