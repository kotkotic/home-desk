// =========================================================================
// Home Desk — RSS News Widget (Operate + Editorial Read Mode)
// Zero-dependency RSS 2.0 / Atom / RDF parser with encoding detection,
// smart local caching, inline feed manager, and 2-column full-screen reader.
// =========================================================================

const CACHE_STORAGE_KEY = 'hd_rss_cache_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 min
const MAX_ITEMS_PER_FEED = 24;
const MAX_READ_IDS = 180;

export const RSS_PRESETS = [
  { id: 'habr', name: 'Хабр', url: 'https://habr.com/ru/rss/best/daily/?fl=ru', color: '#5E8CA8' },
  { id: '3dnews', name: '3DNews', url: 'https://3dnews.ru/news/rss/', color: '#C86D4E' },
  { id: 'dtf', name: 'DTF', url: 'https://dtf.ru/rss/all', color: '#4E9A7A' },
  { id: 'vc', name: 'VC.ru', url: 'https://vc.ru/rss/all', color: '#B57B45' },
  { id: 'opennet', name: 'OpenNET', url: 'https://www.opennet.ru/opennews/opennews_all_utf.rss', color: '#7D6EB8' },
  { id: 'hn', name: 'Hacker News', url: 'https://hnrss.org/frontpage', color: '#D4763B' },
  { id: 'verge', name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', color: '#A8558F' },
  { id: 'techcrunch', name: 'TechCrunch', url: 'https://techcrunch.com/feed/', color: '#4A935F' },
];

export const DEFAULT_RSS_FEEDS = [
  { id: 'habr', name: 'Хабр', url: 'https://habr.com/ru/rss/best/daily/?fl=ru', color: '#5E8CA8', enabled: true },
  { id: '3dnews', name: '3DNews', url: 'https://3dnews.ru/news/rss/', color: '#C86D4E', enabled: true },
];

const FEED_COLORS = ['#5E8CA8', '#C86D4E', '#4E9A7A', '#7D6EB8', '#B57B45', '#A8558F', '#4A935F', '#B85C5C'];

// In-memory runtime state per widget instance (UI state, not persisted in layout)
const runtimeByWidget = new Map();

function getRuntime(itemId) {
  let rt = runtimeByWidget.get(itemId);
  if (!rt) {
    rt = {
      loading: false,
      managing: false,
      errors: {}, // feedId -> error message
      items: [],  // normalized articles
      fetchedAt: 0,
      selectedId: null,
      searchQuery: '',
      onlyUnread: false,
      addingUrl: false,
    };
    runtimeByWidget.set(itemId, rt);
  }
  return rt;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function sanitizeHttpUrl(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch (_) {}
  return '';
}

function normalizeInputUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  return sanitizeHttpUrl(withProto);
}

function domainLabel(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    const part = host.split('.')[0] || host;
    return part.charAt(0).toUpperCase() + part.slice(1);
  } catch (_) {
    return 'RSS';
  }
}

function pickFeedColor(existingFeeds) {
  const used = new Set((existingFeeds || []).map((f) => f.color));
  for (const c of FEED_COLORS) {
    if (!used.has(c)) return c;
  }
  return FEED_COLORS[(existingFeeds?.length || 0) % FEED_COLORS.length];
}

function ensureRssSchema(item) {
  if (!Array.isArray(item.feeds)) {
    item.feeds = DEFAULT_RSS_FEEDS.map((f) => ({ ...f }));
  }
  if (typeof item.activeFeed !== 'string') item.activeFeed = 'all';
  if (typeof item.showImages !== 'boolean') item.showImages = true;
  if (!Array.isArray(item.readIds)) item.readIds = [];
  if (item.activeFeed !== 'all' && !item.feeds.some((f) => f.id === item.activeFeed && f.enabled !== false)) {
    item.activeFeed = 'all';
  }
}

function formatRelTime(ts) {
  if (!ts || !Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'сейчас';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} мин`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs} ч`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} д`;
  const d = new Date(ts);
  const mon = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'][d.getMonth()];
  return `${d.getDate()} ${mon}`;
}

function formatFullTime(ts) {
  if (!ts || !Number.isFinite(ts)) return '';
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch (_) {
    return formatRelTime(ts);
  }
}

function stripHtmlToText(html) {
  if (!html) return '';
  try {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    doc.querySelectorAll('script, style, iframe, noscript').forEach((el) => el.remove());
    const text = (doc.body?.textContent || '').replace(/\s+/g, ' ').trim();
    return text;
  } catch (_) {
    return String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function extractImageFromHtml(html) {
  if (!html) return '';
  const m = String(html).match(/<img[^>]+src=["']([^"']+)["']/i);
  if (!m) return '';
  const url = sanitizeHttpUrl(m[1]);
  if (!url || /1x1|pixel|tracker|mc\.yandex|doubleclick/i.test(url)) return '';
  return url;
}

function extractEntryImage(entry, rawDesc) {
  // 1. media:content / media:thumbnail
  const mediaNodes = entry.getElementsByTagName('*');
  for (let i = 0; i < mediaNodes.length; i++) {
    const n = mediaNodes[i];
    const lname = (n.localName || n.nodeName || '').toLowerCase();
    if (lname === 'thumbnail' || lname === 'content') {
      const url = sanitizeHttpUrl(n.getAttribute('url') || '');
      const medium = (n.getAttribute('medium') || '').toLowerCase();
      const type = (n.getAttribute('type') || '').toLowerCase();
      if (url && (!medium || medium === 'image') && (!type || type.startsWith('image/'))) {
        return url;
      }
    }
    if (lname === 'enclosure') {
      const url = sanitizeHttpUrl(n.getAttribute('url') || '');
      const type = (n.getAttribute('type') || '').toLowerCase();
      if (url && (type.startsWith('image/') || /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url))) {
        return url;
      }
    }
  }
  // 2. Fallback to first image inside description/content
  return extractImageFromHtml(rawDesc);
}

function firstTagText(parent, names) {
  for (const name of names) {
    const el = parent.getElementsByTagName(name)[0];
    if (el && el.textContent && el.textContent.trim()) {
      return el.textContent.trim();
    }
  }
  // Namespace-insensitive fallback
  const all = parent.getElementsByTagName('*');
  for (const name of names) {
    const target = name.toLowerCase();
    for (let i = 0; i < all.length; i++) {
      const ln = (all[i].localName || '').toLowerCase();
      if (ln === target && all[i].textContent && all[i].textContent.trim()) {
        return all[i].textContent.trim();
      }
    }
  }
  return '';
}

function extractEntryLink(entry) {
  // Atom <link href="..." rel="alternate">
  const links = entry.getElementsByTagName('link');
  for (let i = 0; i < links.length; i++) {
    const href = links[i].getAttribute('href');
    const rel = (links[i].getAttribute('rel') || 'alternate').toLowerCase();
    if (href && (rel === 'alternate' || rel === '')) {
      const clean = sanitizeHttpUrl(href);
      if (clean) return clean;
    }
  }
  for (let i = 0; i < links.length; i++) {
    const txt = (links[i].textContent || '').trim();
    const clean = sanitizeHttpUrl(txt);
    if (clean) return clean;
    const href = links[i].getAttribute('href');
    if (href) {
      const cleanHref = sanitizeHttpUrl(href);
      if (cleanHref) return cleanHref;
    }
  }
  const guid = firstTagText(entry, ['guid', 'id']);
  return sanitizeHttpUrl(guid);
}

function decodeXmlBuffer(buffer, contentType = '') {
  // Check Content-Type charset first
  let charset = '';
  const ctMatch = String(contentType).match(/charset=([^\s;]+)/i);
  if (ctMatch) charset = ctMatch[1].replace(/['"]/g, '').trim().toLowerCase();

  // Peek first 256 bytes as latin1 to inspect <?xml encoding="..."?>
  if (!charset) {
    const head = new TextDecoder('latin1').decode(buffer.slice(0, 256));
    const xmlMatch = head.match(/encoding=["']([^"']+)["']/i);
    if (xmlMatch) charset = xmlMatch[1].trim().toLowerCase();
  }

  try {
    return new TextDecoder(charset || 'utf-8').decode(buffer);
  } catch (_) {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

export function parseRssXml(xmlText, feed) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'text/xml');
  const parseErr = doc.querySelector('parsererror');
  if (parseErr) {
    throw new Error('Некорректный формат RSS/Atom');
  }

  // Feed title discovery (useful when adding a custom URL)
  let feedTitle = '';
  const channel = doc.querySelector('channel');
  if (channel) {
    for (const ch of channel.children) {
      if ((ch.localName || ch.nodeName).toLowerCase() === 'title' && ch.textContent.trim()) {
        feedTitle = stripHtmlToText(ch.textContent.trim());
        break;
      }
    }
  } else {
    const rootTitle = doc.querySelector('feed > title');
    if (rootTitle && rootTitle.textContent.trim()) {
      feedTitle = stripHtmlToText(rootTitle.textContent.trim());
    }
  }

  let nodes = Array.from(doc.getElementsByTagName('item'));
  if (!nodes.length) nodes = Array.from(doc.getElementsByTagName('entry'));

  const items = [];
  for (let i = 0; i < Math.min(nodes.length, MAX_ITEMS_PER_FEED); i++) {
    const node = nodes[i];
    const rawTitle = firstTagText(node, ['title']);
    const title = stripHtmlToText(rawTitle);
    const link = extractEntryLink(node);
    if (!title || !link) continue;

    const rawDate = firstTagText(node, ['pubDate', 'published', 'updated', 'date']);
    const parsedTs = rawDate ? Date.parse(rawDate) : NaN;
    const ts = Number.isFinite(parsedTs) ? parsedTs : Date.now() - i * 60000;

    const rawDesc = firstTagText(node, ['content:encoded', 'encoded', 'description', 'summary', 'content']);
    const summaryFull = stripHtmlToText(rawDesc);
    const summary = summaryFull.length > 420 ? `${summaryFull.slice(0, 417).trimEnd()}…` : summaryFull;
    const image = extractEntryImage(node, rawDesc);

    const guid = firstTagText(node, ['guid', 'id']) || link;
    const id = `${feed.id}::${guid.slice(0, 140)}`;

    items.push({
      id,
      feedId: feed.id,
      feedName: feed.name || feedTitle || domainLabel(feed.url),
      feedColor: feed.color || '#5E8CA8',
      title,
      link,
      ts,
      summary,
      image,
    });
  }

  return { feedTitle, items };
}

async function fetchSingleFeed(feed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 11000);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const xml = decodeXmlBuffer(buf, res.headers.get('content-type') || '');
    return parseRssXml(xml, feed);
  } finally {
    clearTimeout(timer);
  }
}

async function loadCacheMap() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(CACHE_STORAGE_KEY);
      return (res && res[CACHE_STORAGE_KEY]) || {};
    }
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (_) {
    return {};
  }
}

async function saveCacheEntry(url, items) {
  try {
    const map = await loadCacheMap();
    map[url] = { fetchedAt: Date.now(), items };
    // Prune cache if > 30 feeds stored
    const keys = Object.keys(map);
    if (keys.length > 30) {
      keys.sort((a, b) => (map[a].fetchedAt || 0) - (map[b].fetchedAt || 0));
      for (let i = 0; i < keys.length - 30; i++) delete map[keys[i]];
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [CACHE_STORAGE_KEY]: map });
    } else {
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(map));
    }
  } catch (_) {}
}

// =========================================================================
// SVG Icons (Minimalist 1.8px stroke, zero emoji chrome)
// =========================================================================
const ICO_REFRESH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`;
const ICO_FEEDS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1.4" fill="currentColor" stroke="none"/></svg>`;
const ICO_EXT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg>`;
const ICO_CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
const ICO_TRASH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 4v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>`;
const ICO_PLUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
const ICO_SEARCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>`;

// =========================================================================
// Render Helpers
// =========================================================================
function getFilteredArticles(item, rt, expanded) {
  const activeFeeds = new Set(item.feeds.filter((f) => f.enabled !== false).map((f) => f.id));
  const readSet = new Set(item.readIds || []);
  const q = expanded ? (rt.searchQuery || '').trim().toLowerCase() : '';

  return rt.items.filter((a) => {
    if (!activeFeeds.has(a.feedId)) return false;
    if (item.activeFeed !== 'all' && a.feedId !== item.activeFeed) return false;
    if (expanded && rt.onlyUnread && readSet.has(a.id)) return false;
    if (q) {
      const hay = `${a.title} ${a.summary} ${a.feedName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderFeedTabsHtml(item) {
  const enabledFeeds = item.feeds.filter((f) => f.enabled !== false);
  if (enabledFeeds.length <= 1) return '';
  return `
    <div class="rss-tabs" role="tablist" aria-label="Фильтр источников">
      <button type="button" class="rss-tab ${item.activeFeed === 'all' ? 'is-active' : ''}" data-feed="all" role="tab" aria-selected="${item.activeFeed === 'all'}">Все</button>
      ${enabledFeeds.map((f) => `
        <button type="button" class="rss-tab ${item.activeFeed === f.id ? 'is-active' : ''}" data-feed="${esc(f.id)}" role="tab" aria-selected="${item.activeFeed === f.id}">
          <span class="rss-dot" style="--feed-dot:${esc(f.color || '#5E8CA8')}"></span>
          <span>${esc(f.name)}</span>
        </button>
      `).join('')}
    </div>`;
}

function renderManagerHtml(item, rt) {
  const existingUrls = new Set(item.feeds.map((f) => f.url.toLowerCase()));
  return `
    <div class="rss-manager">
      <form class="rss-add-form" autocomplete="off">
        <div class="rss-add-well">
          <input type="url" class="rss-url-inp" placeholder="https://example.com/rss.xml" aria-label="URL RSS-ленты" ${rt.addingUrl ? 'disabled' : ''}>
          <button type="submit" class="rss-add-btn" ${rt.addingUrl ? 'disabled' : ''}>${rt.addingUrl ? 'Проверка…' : 'Добавить'}</button>
        </div>
      </form>

      <div class="rss-mgr-section">
        <div class="rss-mgr-label">Активные источники (${item.feeds.length})</div>
        ${item.feeds.length ? `
          <div class="rss-feed-rows">
            ${item.feeds.map((f) => `
              <div class="rss-feed-row" data-feed-id="${esc(f.id)}">
                <button type="button" class="rss-feed-toggle ${f.enabled !== false ? 'is-on' : ''}" data-act="toggle-feed" title="${f.enabled !== false ? 'Скрыть из ленты' : 'Показать в ленте'}" aria-label="${f.enabled !== false ? 'Скрыть' : 'Показать'} ${esc(f.name)}">
                  <span class="rss-dot" style="--feed-dot:${esc(f.color || '#5E8CA8')}"></span>
                </button>
                <div class="rss-feed-meta">
                  <div class="rss-feed-name">${esc(f.name)}</div>
                  <div class="rss-feed-url">${esc(f.url.replace(/^https?:\/\//i, ''))}</div>
                </div>
                <button type="button" class="rss-icon-btn rss-del-btn" data-act="del-feed" title="Удалить источник" aria-label="Удалить ${esc(f.name)}">${ICO_TRASH}</button>
              </div>
            `).join('')}
          </div>
        ` : `<div class="rss-mgr-empty">Нет подключённых источников. Добавьте ссылку выше или выберите из каталога ниже.</div>`}
      </div>

      <div class="rss-mgr-section">
        <div class="rss-mgr-label">Популярные ленты</div>
        <div class="rss-presets">
          ${RSS_PRESETS.map((p) => {
            const added = existingUrls.has(p.url.toLowerCase());
            return `
              <button type="button" class="rss-preset-chip ${added ? 'is-added' : ''}" data-preset-id="${esc(p.id)}" ${added ? 'disabled' : ''}>
                <span class="rss-dot" style="--feed-dot:${esc(p.color)}"></span>
                <span>${esc(p.name)}</span>
                <span class="rss-preset-ico">${added ? ICO_CHECK : ICO_PLUS}</span>
              </button>`;
          }).join('')}
        </div>
      </div>

      <div class="rss-mgr-foot">
        <button type="button" class="rss-pref-btn ${item.showImages ? 'is-on' : ''}" data-act="toggle-images">
          <span class="rss-pref-box">${item.showImages ? ICO_CHECK : ''}</span>
          <span>Показывать обложки</span>
        </button>
        <button type="button" class="rss-done-btn" data-act="close-mgr">Готово</button>
      </div>
    </div>`;
}

function renderSkeletonHtml(count = 4) {
  return `
    <div class="rss-skeleton" aria-busy="true" aria-label="Загрузка новостей">
      ${Array.from({ length: count }).map(() => `
        <div class="rss-skel-row">
          <div class="rss-skel-line w-85"></div>
          <div class="rss-skel-line w-45"></div>
        </div>
      `).join('')}
    </div>`;
}

function renderArticleListHtml(articles, item, rt, expanded) {
  if (rt.loading && !articles.length) {
    return renderSkeletonHtml(expanded ? 6 : 4);
  }
  if (!item.feeds.filter((f) => f.enabled !== false).length) {
    return `
      <div class="rss-empty">
        <p>Нет активных источников</p>
        <button type="button" class="rss-empty-cta" data-act="open-mgr">Добавить ленту</button>
      </div>`;
  }
  if (!articles.length) {
    const errList = Object.values(rt.errors);
    return `
      <div class="rss-empty">
        <p>${errList.length ? 'Не удалось загрузить ленту' : (expanded && rt.searchQuery ? 'Ничего не найдено по запросу' : 'Свежих новостей пока нет')}</p>
        <button type="button" class="rss-empty-cta" data-act="refresh">Обновить</button>
      </div>`;
  }

  const readSet = new Set(item.readIds || []);
  const showThumbs = item.showImages !== false;

  return `
    <div class="rss-list" role="list">
      ${articles.map((a) => {
        const isRead = readSet.has(a.id);
        const isSel = expanded && rt.selectedId === a.id;
        return `
          <a class="rss-row ${isRead ? 'is-read' : ''} ${isSel ? 'is-selected' : ''}"
             href="${esc(a.link)}"
             target="_blank"
             rel="noopener noreferrer"
             data-article-id="${esc(a.id)}"
             role="listitem">
            <div class="rss-row-main">
              <div class="rss-row-title">${esc(a.title)}</div>
              <div class="rss-row-meta">
                <span class="rss-row-src">
                  <span class="rss-dot" style="--feed-dot:${esc(a.feedColor)}"></span>
                  <span>${esc(a.feedName)}</span>
                </span>
                <span class="rss-row-time">${esc(formatRelTime(a.ts))}</span>
              </div>
            </div>
            ${showThumbs && a.image ? `
              <div class="rss-thumb">
                <img src="${esc(a.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
              </div>` : ''}
          </a>`;
      }).join('')}
    </div>`;
}

function renderReaderPaneHtml(article, isRead) {
  if (!article) {
    return `
      <div class="rss-reader-empty">
        <div class="rss-reader-empty-ico">${ICO_FEEDS}</div>
        <p>Выберите новость слева, чтобы прочитать анонс или открыть оригинал</p>
      </div>`;
  }
  return `
    <article class="rss-reader-article">
      <div class="rss-reader-meta">
        <span class="rss-reader-src">
          <span class="rss-dot" style="--feed-dot:${esc(article.feedColor)}"></span>
          <span>${esc(article.feedName)}</span>
        </span>
        <time class="rss-reader-date">${esc(formatFullTime(article.ts))}</time>
      </div>
      <h2 class="rss-reader-title">${esc(article.title)}</h2>
      ${article.image ? `
        <div class="rss-reader-hero">
          <img src="${esc(article.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        </div>` : ''}
      <p class="rss-reader-summary">${article.summary ? esc(article.summary) : 'Краткое описание не указано в RSS-ленте. Откройте полную статью по кнопке ниже.'}</p>
      <div class="rss-reader-actions">
        <a class="rss-primary-btn" href="${esc(article.link)}" target="_blank" rel="noopener noreferrer" data-act="open-original" data-article-id="${esc(article.id)}">
          <span>Открыть оригинал</span>
          ${ICO_EXT}
        </a>
        <button type="button" class="rss-secondary-btn" data-act="toggle-read" data-article-id="${esc(article.id)}">
          ${ICO_CHECK}
          <span>${isRead ? 'Отметить непрочитанным' : 'Прочитано'}</span>
        </button>
      </div>
    </article>`;
}

// =========================================================================
// Public Widget Renderer
// =========================================================================
export function renderRss(item, expanded = false) {
  ensureRssSchema(item);
  const rt = getRuntime(item.id);
  const articles = getFilteredArticles(item, rt, expanded);
  const readSet = new Set(item.readIds || []);
  const unreadCount = articles.reduce((acc, a) => acc + (readSet.has(a.id) ? 0 : 1), 0);
  const errCount = Object.keys(rt.errors).length;

  if (expanded) {
    if (articles.length && !articles.some((a) => a.id === rt.selectedId)) {
      rt.selectedId = articles[0].id;
    }
    const selected = articles.find((a) => a.id === rt.selectedId) || null;
    const isSelRead = selected ? readSet.has(selected.id) : false;

    return `
      <div class="rss-studio ${rt.managing ? 'is-managing' : ''}">
        <div class="rss-studio-bar">
          <div class="rss-search-well">
            ${ICO_SEARCH}
            <input type="text" class="rss-search-inp" placeholder="Поиск по заголовкам и источникам…" value="${esc(rt.searchQuery)}" aria-label="Поиск новостей">
          </div>
          <div class="rss-studio-controls">
            <button type="button" class="rss-chip-btn ${rt.onlyUnread ? 'is-active' : ''}" data-act="toggle-unread">
              Непрочитанные${unreadCount ? ` (${unreadCount})` : ''}
            </button>
            <button type="button" class="rss-chip-btn ${rt.managing ? 'is-active' : ''}" data-act="toggle-mgr">
              ${ICO_FEEDS}
              <span>Источники</span>
            </button>
            <button type="button" class="rss-icon-btn ${rt.loading ? 'is-spinning' : ''}" data-act="refresh" title="Обновить ленты" aria-label="Обновить ленты">
              ${ICO_REFRESH}
            </button>
          </div>
        </div>

        ${rt.managing ? renderManagerHtml(item, rt) : `
          ${renderFeedTabsHtml(item)}
          ${errCount && articles.length ? `<div class="rss-warn-strip">Некоторые источники временно недоступны (${errCount})</div>` : ''}
          <div class="rss-split">
            <div class="rss-split-list">
              ${renderArticleListHtml(articles, item, rt, true)}
            </div>
            <div class="rss-split-reader">
              ${renderReaderPaneHtml(selected, isSelRead)}
            </div>
          </div>
        `}
      </div>`;
  }

  return `
    <div class="rss-wrap">
      <div class="wg-head rss-head">
        <div class="rss-title-group">
          <div class="title">${esc(item.label || 'Новости')}</div>
          ${unreadCount > 0 && !rt.managing ? `<span class="rss-count" title="Непрочитанных новостей">${unreadCount}</span>` : ''}
        </div>
        <div class="rss-head-actions">
          <button type="button" class="rss-icon-btn ${rt.managing ? 'is-active' : ''}" data-act="toggle-mgr" title="Источники RSS" aria-label="Настроить источники">
            ${ICO_FEEDS}
          </button>
          <button type="button" class="rss-icon-btn ${rt.loading ? 'is-spinning' : ''}" data-act="refresh" title="Обновить новости" aria-label="Обновить новости">
            ${ICO_REFRESH}
          </button>
        </div>
      </div>

      ${rt.managing ? renderManagerHtml(item, rt) : `
        ${renderFeedTabsHtml(item)}
        ${errCount && articles.length ? `<div class="rss-warn-strip">Часть лент не ответила (${errCount})</div>` : ''}
        ${renderArticleListHtml(articles, item, rt, false)}
      `}
    </div>`;
}

// =========================================================================
// Data Loader & Event Attachment
// =========================================================================
async function refreshWidgetFeeds(item, rt, { force = false, onUpdate } = {}) {
  ensureRssSchema(item);
  const enabledFeeds = item.feeds.filter((f) => f.enabled !== false);
  if (!enabledFeeds.length) {
    rt.items = [];
    rt.errors = {};
    rt.loading = false;
    onUpdate?.();
    return;
  }

  const cacheMap = await loadCacheMap();
  const now = Date.now();
  const cachedItems = [];
  const staleFeeds = [];

  for (const feed of enabledFeeds) {
    const entry = cacheMap[feed.url];
    if (entry && Array.isArray(entry.items)) {
      // Re-attach latest feed metadata (name/color/id)
      for (const a of entry.items) {
        cachedItems.push({ ...a, feedId: feed.id, feedName: feed.name, feedColor: feed.color || '#5E8CA8' });
      }
      if (force || now - (entry.fetchedAt || 0) > CACHE_TTL_MS) {
        staleFeeds.push(feed);
      }
    } else {
      staleFeeds.push(feed);
    }
  }

  if (cachedItems.length) {
    cachedItems.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    rt.items = cachedItems;
    if (!staleFeeds.length) {
      rt.loading = false;
      onUpdate?.();
      return;
    }
    onUpdate?.();
  }

  if (rt.loading && !force) return;
  rt.loading = true;
  onUpdate?.();

  const nextErrors = {};
  const results = await Promise.allSettled(staleFeeds.map(async (feed) => {
    const parsed = await fetchSingleFeed(feed);
    await saveCacheEntry(feed.url, parsed.items);
    return { feed, items: parsed.items };
  }));

  const freshByUrl = new Map();
  results.forEach((res, idx) => {
    const feed = staleFeeds[idx];
    if (res.status === 'fulfilled') {
      freshByUrl.set(feed.url, res.value.items);
    } else {
      nextErrors[feed.id] = res.reason?.message || 'Ошибка загрузки';
    }
  });

  const merged = [];
  for (const feed of enabledFeeds) {
    const fresh = freshByUrl.get(feed.url);
    if (fresh) {
      merged.push(...fresh);
    } else if (cacheMap[feed.url]?.items) {
      for (const a of cacheMap[feed.url].items) {
        merged.push({ ...a, feedId: feed.id, feedName: feed.name, feedColor: feed.color || '#5E8CA8' });
      }
    }
  }

  merged.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  rt.items = merged;
  rt.errors = nextErrors;
  rt.fetchedAt = Date.now();
  rt.loading = false;
  onUpdate?.();
}

function markArticleRead(item, articleId, ctx, read = true) {
  if (!articleId) return;
  if (!Array.isArray(item.readIds)) item.readIds = [];
  const idx = item.readIds.indexOf(articleId);
  if (read && idx === -1) {
    item.readIds.unshift(articleId);
    if (item.readIds.length > MAX_READ_IDS) item.readIds.length = MAX_READ_IDS;
    ctx.saveOnly?.();
  } else if (!read && idx !== -1) {
    item.readIds.splice(idx, 1);
    ctx.saveOnly?.();
  }
}

export function attachRss(card, item, ctx, expanded = false) {
  ensureRssSchema(item);
  const rt = getRuntime(item.id);

  const rerenderSelf = () => {
    if (!card.isConnected) return;
    if (expanded) {
      const body = card.querySelector('.card-body');
      if (body) {
        const prevScroll = body.querySelector('.rss-split-list')?.scrollTop || 0;
        const hadSearchFocus = document.activeElement?.classList?.contains('rss-search-inp');
        const selStart = hadSearchFocus ? document.activeElement.selectionStart : null;
        body.innerHTML = renderRss(item, true);
        attachRss(card, item, ctx, true);
        const listEl = body.querySelector('.rss-split-list');
        if (listEl) listEl.scrollTop = prevScroll;
        if (hadSearchFocus) {
          const inp = body.querySelector('.rss-search-inp');
          if (inp) {
            inp.focus();
            if (selStart != null) inp.setSelectionRange(selStart, selStart);
          }
        }
      }
    } else {
      ctx.rerenderCard(item);
    }
  };

  // Graceful thumbnail fallback: hide broken images cleanly
  card.querySelectorAll('.rss-thumb img, .rss-reader-hero img').forEach((img) => {
    img.addEventListener('error', () => {
      const box = img.closest('.rss-thumb, .rss-reader-hero');
      if (box) box.remove();
    }, { once: true });
  });

  // Trigger initial cache/network load if not yet fetched
  if (!rt.fetchedAt && !rt.loading && item.feeds.some((f) => f.enabled !== false)) {
    refreshWidgetFeeds(item, rt, { force: false, onUpdate: rerenderSelf });
  }

  // Header & toolbar actions
  card.querySelectorAll('[data-act="refresh"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      refreshWidgetFeeds(item, rt, { force: true, onUpdate: rerenderSelf });
    });
  });

  card.querySelectorAll('[data-act="toggle-mgr"], [data-act="open-mgr"], [data-act="close-mgr"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = btn.dataset.act;
      rt.managing = act === 'open-mgr' ? true : act === 'close-mgr' ? false : !rt.managing;
      rerenderSelf();
    });
  });

  // Source filter tabs
  card.querySelectorAll('.rss-tab[data-feed]').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = tab.dataset.feed || 'all';
      if (item.activeFeed === next) return;
      item.activeFeed = next;
      ctx.saveOnly?.();
      rerenderSelf();
    });
  });

  // Expanded search & unread filter
  const searchInp = card.querySelector('.rss-search-inp');
  if (searchInp) {
    searchInp.addEventListener('input', () => {
      rt.searchQuery = searchInp.value;
      rerenderSelf();
    });
  }

  const unreadBtn = card.querySelector('[data-act="toggle-unread"]');
  if (unreadBtn) {
    unreadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      rt.onlyUnread = !rt.onlyUnread;
      rerenderSelf();
    });
  }

  // Article row clicks
  card.querySelectorAll('.rss-row[data-article-id]').forEach((row) => {
    row.addEventListener('click', (e) => {
      const aid = row.dataset.articleId;
      if (expanded && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        rt.selectedId = aid;
        markArticleRead(item, aid, ctx, true);
        rerenderSelf();
      } else {
        markArticleRead(item, aid, ctx, true);
        row.classList.add('is-read');
      }
    });
  });

  // Reader pane actions
  const toggleReadBtn = card.querySelector('[data-act="toggle-read"]');
  if (toggleReadBtn) {
    toggleReadBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const aid = toggleReadBtn.dataset.articleId;
      const isRead = (item.readIds || []).includes(aid);
      markArticleRead(item, aid, ctx, !isRead);
      rerenderSelf();
    });
  }

  const openOrigBtn = card.querySelector('[data-act="open-original"]');
  if (openOrigBtn) {
    openOrigBtn.addEventListener('click', () => {
      markArticleRead(item, openOrigBtn.dataset.articleId, ctx, true);
    });
  }

  // Feed manager: add custom RSS URL
  const addForm = card.querySelector('.rss-add-form');
  if (addForm) {
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = addForm.querySelector('.rss-url-inp');
      const url = normalizeInputUrl(inp?.value || '');
      if (!url) {
        ctx.toast?.('Введите корректную ссылку на RSS/Atom');
        return;
      }
      if (item.feeds.some((f) => f.url.toLowerCase() === url.toLowerCase())) {
        ctx.toast?.('Этот источник уже добавлен');
        return;
      }

      rt.addingUrl = true;
      rerenderSelf();

      const newFeed = {
        id: `rss_${Date.now().toString(36)}`,
        name: domainLabel(url),
        url,
        color: pickFeedColor(item.feeds),
        enabled: true,
      };

      try {
        const parsed = await fetchSingleFeed(newFeed);
        if (parsed.feedTitle) {
          newFeed.name = parsed.feedTitle.length > 22 ? `${parsed.feedTitle.slice(0, 20).trimEnd()}…` : parsed.feedTitle;
        }
        await saveCacheEntry(newFeed.url, parsed.items);
        ctx.pushUndo?.();
        item.feeds.push(newFeed);
        ctx.commit?.(false);
        rt.addingUrl = false;
        ctx.toast?.(`Добавлено: ${newFeed.name}`);
        refreshWidgetFeeds(item, rt, { force: false, onUpdate: rerenderSelf });
      } catch (err) {
        rt.addingUrl = false;
        ctx.toast?.(`Не удалось прочитать RSS: ${err?.message || 'ошибка сети'}`);
        rerenderSelf();
      }
    });
  }

  // Feed manager: preset chips
  card.querySelectorAll('.rss-preset-chip[data-preset-id]').forEach((chip) => {
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      const preset = RSS_PRESETS.find((p) => p.id === chip.dataset.presetId);
      if (!preset) return;
      if (item.feeds.some((f) => f.url.toLowerCase() === preset.url.toLowerCase())) return;
      ctx.pushUndo?.();
      item.feeds.push({ ...preset, enabled: true });
      ctx.commit?.(false);
      ctx.toast?.(`Добавлено: ${preset.name}`);
      refreshWidgetFeeds(item, rt, { force: false, onUpdate: rerenderSelf });
    });
  });

  // Feed manager: toggle / delete active feeds
  card.querySelectorAll('.rss-feed-row[data-feed-id]').forEach((row) => {
    const fid = row.dataset.feedId;
    row.querySelector('[data-act="toggle-feed"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const f = item.feeds.find((x) => x.id === fid);
      if (!f) return;
      ctx.pushUndo?.();
      f.enabled = f.enabled === false;
      if (!f.enabled && item.activeFeed === f.id) item.activeFeed = 'all';
      ctx.commit?.(false);
      refreshWidgetFeeds(item, rt, { force: false, onUpdate: rerenderSelf });
    });
    row.querySelector('[data-act="del-feed"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      ctx.pushUndo?.();
      item.feeds = item.feeds.filter((x) => x.id !== fid);
      if (item.activeFeed === fid) item.activeFeed = 'all';
      ctx.commit?.(false);
      refreshWidgetFeeds(item, rt, { force: false, onUpdate: rerenderSelf });
    });
  });

  // Feed manager: toggle thumbnails
  card.querySelector('[data-act="toggle-images"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    item.showImages = !item.showImages;
    ctx.saveOnly?.();
    rerenderSelf();
  });
}
