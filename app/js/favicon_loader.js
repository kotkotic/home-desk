// Official website favicon loader with multi-tier fallback, session cache,
// dark-icon plate detection, and strict MV3 CSP compliance (zero inline handlers).

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const GLOBE_FALLBACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';

const CANONICAL_FAVICON_HOSTS = new Map([
  ['web.telegram.org', 'telegram.org'],
  ['t.me', 'telegram.org'],
  ['open.spotify.com', 'spotify.com'],
  ['store.steampowered.com', 'steampowered.com'],
  ['web.whatsapp.com', 'whatsapp.com'],
  ['ru.wikipedia.org', 'wikipedia.org'],
  ['en.wikipedia.org', 'wikipedia.org'],
  ['app.miro.com', 'miro.com'],
  ['chat.deepseek.com', 'deepseek.com'],
  ['chat.qwen.ai', 'qwen.ai'],
]);

export const DARK_ICON_HOSTS = new Set([
  'github.com',
  'x.com',
  'twitter.com',
  'vercel.com',
  'notion.so',
  'threads.net',
  'chatgpt.com',
  'openai.com',
  'tiktok.com',
  'wikipedia.org',
  'apple.com',
  'music.apple.com',
  'medium.com',
  'linear.app',
  'codepen.io',
  'grok.com',
  'excalidraw.com',
  'obsidian.md',
  'cursor.com',
  'epicgames.com',
  'store.epicgames.com',
  'steampowered.com',
  'steamdb.info',
  'unsplash.com',
  'framer.com',
  'lucide.dev',
  'dev.to',
  'npmjs.com',
]);

// host -> { status: 'ok', url: string } | { status: 'failed' }
const resolvedCache = new Map();

export function extractHost(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch (_) {
    return '';
  }
}

export function resolveFaviconHost(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const explicit = String(obj.faviconDomain || '').trim().toLowerCase().replace(/^www\./, '');
  if (explicit) {
    return CANONICAL_FAVICON_HOSTS.get(explicit) || explicit;
  }
  const rawUrl = String(obj.url || '').trim() || (obj.domain ? `https://${String(obj.domain).trim()}` : '');
  const host = extractHost(rawUrl);
  if (!host) return '';
  return CANONICAL_FAVICON_HOSTS.get(host) || host;
}

export function needsLightPlate(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (obj.darkIcon === true) return true;
  const host = resolveFaviconHost(obj);
  return Boolean(host && DARK_ICON_HOSTS.has(host));
}

export function faviconUrlFor(rawUrl) {
  const host = extractHost(rawUrl);
  if (!host) return '';
  const canonical = CANONICAL_FAVICON_HOSTS.get(host) || host;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(canonical)}&sz=64`;
}

export function getFaviconCandidates(host, rawUrl = '') {
  const cleanHost = String(host || '').trim().toLowerCase().replace(/^www\./, '');
  if (!cleanHost) return [];
  const pageUrl = String(rawUrl || '').trim() || `https://${cleanHost}/`;
  const list = [
    `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanHost)}&sz=64`,
    `https://icons.duckduckgo.com/ip3/${encodeURIComponent(cleanHost)}.ico`,
  ];
  if (
    typeof location !== 'undefined' &&
    location.protocol === 'chrome-extension:' &&
    typeof chrome !== 'undefined' &&
    chrome.runtime &&
    typeof chrome.runtime.getURL === 'function'
  ) {
    list.push(`${chrome.runtime.getURL('/_favicon/')}?pageUrl=${encodeURIComponent(pageUrl)}&size=64`);
  }
  return list;
}

export function monogramFallbackHtml(obj) {
  const host = resolveFaviconHost(obj);
  const raw = String(obj?.label || obj?.title || host || '').trim();
  const match = raw.match(/[\p{L}\p{N}]/u);
  if (match) {
    return `<span class="mf-fallback-letter" aria-hidden="true">${esc(match[0].toUpperCase())}</span>`;
  }
  return GLOBE_FALLBACK_SVG;
}

export function renderSiteFaviconHtml(obj, { eager = false, imgClass = 'mf-fav-img' } = {}) {
  const host = resolveFaviconHost(obj);
  if (!host) {
    return `<span class="mf-fav-fallback">${monogramFallbackHtml(obj)}</span>`;
  }

  const cached = resolvedCache.get(host);
  if (cached && cached.status === 'failed') {
    return `<span class="mf-fav-fallback">${monogramFallbackHtml(obj)}</span>`;
  }

  const rawPageUrl = String(obj?.url || '').trim() || `https://${host}/`;
  const plateCls = needsLightPlate(obj) ? ' fav-plate' : '';
  const loadingAttr = eager ? 'eager' : 'lazy';

  if (cached && cached.status === 'ok' && cached.url) {
    return `<img class="${esc(imgClass)}${plateCls} is-loaded" src="${esc(cached.url)}" alt="" loading="${loadingAttr}" decoding="async" referrerpolicy="no-referrer" data-fav-host="${esc(host)}" data-fav-url="${esc(rawPageUrl)}" data-fav-idx="cached"><span class="mf-fav-fallback" hidden>${monogramFallbackHtml(obj)}</span>`;
  }

  const candidates = getFaviconCandidates(host, rawPageUrl);
  if (!candidates.length) {
    return `<span class="mf-fav-fallback">${monogramFallbackHtml(obj)}</span>`;
  }

  return `<img class="${esc(imgClass)}${plateCls}" src="${esc(candidates[0])}" alt="" loading="${loadingAttr}" decoding="async" referrerpolicy="no-referrer" data-fav-host="${esc(host)}" data-fav-url="${esc(rawPageUrl)}" data-fav-idx="0"><span class="mf-fav-fallback" hidden>${monogramFallbackHtml(obj)}</span>`;
}

export function wireFaviconImages(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const imgs = root.querySelectorAll('img[data-fav-host]:not([data-fav-wired])');
  imgs.forEach((img) => {
    img.dataset.favWired = '1';
    const host = String(img.dataset.favHost || '').trim();
    const rawUrl = String(img.dataset.favUrl || '').trim();
    const candidates = getFaviconCandidates(host, rawUrl);

    const showFallback = () => {
      if (host) resolvedCache.set(host, { status: 'failed' });
      img.hidden = true;
      const fb = img.nextElementSibling;
      if (fb && fb.classList.contains('mf-fav-fallback')) fb.hidden = false;
    };

    const advanceOrFail = () => {
      const curIdxRaw = img.dataset.favIdx || '0';
      let nextIdx;
      if (curIdxRaw === 'cached') {
        if (host) resolvedCache.delete(host);
        nextIdx = 1;
      } else {
        const parsed = Number.parseInt(curIdxRaw, 10);
        nextIdx = Number.isFinite(parsed) ? parsed + 1 : 1;
      }
      if (nextIdx < candidates.length) {
        img.dataset.favIdx = String(nextIdx);
        img.src = candidates[nextIdx];
      } else {
        showFallback();
      }
    };

    const handleLoad = () => {
      if (img.naturalWidth > 1 && img.naturalHeight > 1) {
        if (host) resolvedCache.set(host, { status: 'ok', url: img.currentSrc || img.src });
        img.classList.add('is-loaded');
      } else {
        advanceOrFail();
      }
    };

    img.addEventListener('error', advanceOrFail);
    img.addEventListener('load', handleLoad);

    if (img.complete) {
      if (img.naturalWidth > 1 && img.naturalHeight > 1) {
        handleLoad();
      } else {
        advanceOrFail();
      }
    }
  });
}
