// Home Desk v7.1 — Widgets Pack (Module 09)
// Widgets matching Home Desk's renderXxx / attachXxx API, @container card geometry,
// minimalist 1.8px stroke SVG icons, and 4 themes (Clay, GTA VI, Liquid Glass, Nothing):
//   1. ghpulse    — GitHub Dev Pulse (api.github.com heatmap + commits/PRs/issues)
//   2. bmfolder   — Живая папка закладок Chrome (chrome.bookmarks grid/list + full actions)
//   3. readlater  — Read / Watch Later Inbox (chrome.storage.local key: 'hd:v7:readlater')

import { uid, FREE_MAX_COLS, FREE_MAX_ROWS } from './model.js';
import { renderSiteFaviconHtml, wireFaviconImages } from './favicon_loader.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const S = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(s)) return `https://${s}`;
  return '';
}

function safeHost(raw) {
  try {
    return new URL(raw).hostname.replace(/^www\./, '');
  } catch (_) {
    return '';
  }
}

function formatRelTime(ts) {
  const t = typeof ts === 'number' ? ts : Date.parse(ts);
  if (!Number.isFinite(t)) return '';
  const diff = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (diff < 60) return 'только что';
  if (diff < 3600) return `${Math.floor(diff / 60)} мин`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} д`;
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function chainCleanup(card, fn) {
  const prev = card._cleanup;
  card._cleanup = () => {
    try { fn(); } catch (_) {}
    if (typeof prev === 'function') {
      try { prev(); } catch (_) {}
    }
  };
}

// =========================================================================
// CATALOG METADATA, DEFAULTS & SVG ICONS (matches model.js & icons.js)
// =========================================================================
export const V7_WIDGET_ICONS = {
  ghpulse: S('<path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4"/><path d="M9 18c-4.51 2-5-2-7-2"/>'),
  bmfolder: S('<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/><path d="m12 10 1.1 2.2 2.4.35-1.75 1.7.42 2.4L12 15.5l-2.17 1.15.42-2.4-1.75-1.7 2.4-.35Z"/>'),
  readlater: S('<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/><path d="M9.5 9.5h5M9.5 12.5h3.5"/>'),
  deadlines: S('<path d="M6 2h12"/><path d="M6 22h12"/><path d="M8 2v4c0 2.5 4 4 4 6s-4 3.5-4 6v4"/><path d="M16 2v4c0 2.5-4 4-4 6s4 3.5 4 6v4"/>'),
};

export const V7_WIDGET_DEFS = {
  ghpulse: {
    name: 'GitHub Pulse',
    cat: 'productivity',
    desc: 'Тепловая карта коммитов, свежие коммиты, PR и Issues по репам',
    glow: '#60a5fa',
    span: [7, 5],
    min: [3, 2],
    presetMax: [14, 10],
    max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  bmfolder: {
    name: 'Папка закладок',
    cat: 'tools',
    desc: 'Живое содержимое любой папки закладок Chrome в стиле панели ссылок',
    glow: '#fbbf24',
    span: [7, 4],
    min: [2, 2],
    presetMax: [14, 10],
    max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  readlater: {
    name: 'Прочитать позже',
    cat: 'productivity',
    desc: 'Очередь отложенных статей и видео с фильтрами и архивом',
    glow: '#f472b6',
    span: [6, 5],
    min: [2, 2],
    presetMax: [12, 10],
    max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  deadlines: {
    name: 'Дедлайны',
    cat: 'time',
    desc: 'Обратный отсчёт до 1–4 ближайших дат с прогрессом',
    glow: '#f59e0b',
    span: [6, 4],
    min: [2, 2],
    presetMax: [12, 8],
    max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
};

export const V7_EXPANDABLE_TYPES = ['ghpulse', 'bmfolder', 'readlater', 'deadlines'];

export function createV7WidgetItem(type, extra = {}) {
  const def = V7_WIDGET_DEFS[type];
  if (!def) return null;
  const base = { id: uid(), type, span: def.span.slice() };
  if (type === 'ghpulse') return { ...base, label: 'GitHub Pulse', username: '', repos: '', mode: 'commits', cache: null, updatedAt: 0, ...extra };
  if (type === 'bmfolder') return { ...base, label: 'Закладки', folderId: '1', hideLabels: false, align: 'center', viewMode: 'grid', ...extra };
  if (type === 'readlater') return { ...base, label: 'Прочитать позже', filter: 'unread', ...extra };
  if (type === 'deadlines') return { ...base, label: 'Дедлайны', deadlines: [], ...extra };
  return { ...base, ...extra };
}

const UI_SVG = {
  refresh: S('<path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/>'),
  open: S('<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>'),
  folder: S('<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>'),
  file: S('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>'),
  image: S('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-5-5L5 21"/>'),
  video: S('<rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/>'),
  audio: S('<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>'),
  archive: S('<path d="M4 4h16v4H4z"/><path d="M6 8v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>'),
  code: S('<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m14 5-4 14"/>'),
  speed: S('<path d="M12 14l4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>'),
  shield: S('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>'),
  copy: S('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  settings: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.42 1.09H21a2 2 0 1 1 0 4h-.09c-.65.07-1.16.49-1.51 1.09Z"/>'),
  check: S('<path d="M20 6 9 17l-5-5"/>'),
  archiveBox: S('<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>'),
  trash: S('<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>'),
  plus: S('<path d="M12 5v14M5 12h14"/>'),
  back: S('<path d="m15 18-6-6 6-6"/>'),
  globe: S('<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>'),
  article: S('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  commit: S('<circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/>'),
  pr: S('<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5V21M18 15.5V9a3 3 0 0 0-3-3h-2.5"/><path d="m15 3.5-2.5 2.5L15 8.5"/>'),
  issue: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>'),
  grid: S('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  list: S('<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/>'),
  more: S('<circle cx="12" cy="5" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="12" cy="19" r="1.3" fill="currentColor" stroke="none"/>'),
  edit: S('<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>'),
  openAll: S('<rect x="3" y="7" width="13" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>'),
};

// =========================================================================
// 4. GITHUB DEV PULSE (`ghpulse` — api.github.com)
// =========================================================================
const GH_PAT_STORAGE_KEY = 'hd:v7:ghpulse:pat';
const GH_CACHE_PREFIX = 'hd:v7:ghpulse:cache:';
const GH_CACHE_TTL_MS = 15 * 60 * 1000;

async function loadGhPat() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(GH_PAT_STORAGE_KEY);
      return String(res?.[GH_PAT_STORAGE_KEY] || '');
    }
  } catch (_) {}
  try { return localStorage.getItem(GH_PAT_STORAGE_KEY) || ''; } catch (_) { return ''; }
}

async function saveGhPat(token) {
  const val = String(token || '').trim();
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      if (val) await chrome.storage.local.set({ [GH_PAT_STORAGE_KEY]: val });
      else await chrome.storage.local.remove(GH_PAT_STORAGE_KEY);
      return;
    }
  } catch (_) {}
  try {
    if (val) localStorage.setItem(GH_PAT_STORAGE_KEY, val);
    else localStorage.removeItem(GH_PAT_STORAGE_KEY);
  } catch (_) {}
}

async function loadGhLocalCache(widgetId) {
  const key = `${GH_CACHE_PREFIX}${widgetId}`;
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(key);
      return res?.[key] || null;
    }
  } catch (_) {}
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

async function saveGhLocalCache(widgetId, payload) {
  const key = `${GH_CACHE_PREFIX}${widgetId}`;
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [key]: payload });
      return;
    }
  } catch (_) {}
  try {
    localStorage.setItem(key, JSON.stringify(payload));
  } catch (_) {}
}

function ghHeaders(pat) {
  const h = { Accept: 'application/vnd.github+json' };
  if (pat) h.Authorization = `Bearer ${pat}`;
  return h;
}

function parseRepoList(raw) {
  return String(raw || '')
    .split(/[\n,;]+/)
    .map((s) => s.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/+$/, ''))
    .filter((s) => /^[^/\s]+\/[^/\s]+$/.test(s))
    .slice(0, 4);
}

function normalizeGhUsername(raw) {
  return String(raw || '').trim().replace(/^@+/, '');
}

function buildHeatmapGrid(countsByDate, weeks = 12) {
  const days = weeks * 7;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const cells = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const n = countsByDate[key] || 0;
    const lvl = n === 0 ? 0 : (n === 1 ? 1 : (n <= 3 ? 2 : (n <= 6 ? 3 : 4)));
    cells.push(`<span class="gh-cell l${lvl}" title="${key}: ${n} соб."></span>`);
  }
  return cells.join('');
}

function ghRateLimitMessage(res) {
  const resetSec = Number(res.headers?.get('X-RateLimit-Reset') || 0);
  if (resetSec > 0) {
    const waitMin = Math.max(1, Math.ceil((resetSec * 1000 - Date.now()) / 60000));
    return `Лимит GitHub API исчерпан (сброс через ${waitMin} мин). Добавь PAT-токен в настройках.`;
  }
  return 'Лимит GitHub API (403). Добавь Personal Access Token в настройках.';
}

export function renderGhPulse(item, expanded = false) {
  const mode = ['commits', 'prs', 'issues'].includes(item.mode) ? item.mode : 'commits';
  const periodDays = [7, 30, 90].includes(Number(item.periodDays)) ? Number(item.periodDays) : 90;
  const user = normalizeGhUsername(item.username);
  const repos = parseRepoList(item.repos);
  const hasConfig = Boolean(user || repos.length);
  const weeks = periodDays === 7 ? 2 : (periodDays === 30 ? 5 : (expanded ? 22 : 13));

  const cfgDrawerHtml = `
    <form class="gh-cfg-drawer no-drag" ${hasConfig ? 'hidden' : ''}>
      <div class="gh-cfg-row">
        <div class="v7w-input-well"><input type="text" name="username" value="${esc(user)}" placeholder="GitHub username (без @)" autocomplete="off"></div>
        <div class="v7w-input-well"><input type="text" name="repos" value="${esc(item.repos || '')}" placeholder="Репо: owner/repo (опционально)" autocomplete="off"></div>
      </div>
      <div class="gh-cfg-row">
        <div class="v7w-input-well"><input type="password" name="pat" value="" placeholder="PAT-токен (для приватных репо / без лимита)" autocomplete="off"></div>
      </div>
      <div class="gh-cfg-foot">
        <div class="v7w-seg gh-period-seg" role="group" aria-label="Период активности">
          <button type="button" class="v7w-seg-btn${periodDays === 7 ? ' is-active' : ''}" data-gh-period="7">7д</button>
          <button type="button" class="v7w-seg-btn${periodDays === 30 ? ' is-active' : ''}" data-gh-period="30">30д</button>
          <button type="button" class="v7w-seg-btn${periodDays === 90 ? ' is-active' : ''}" data-gh-period="90">90д</button>
        </div>
        <div class="gh-cfg-btns">
          <button type="button" class="v7w-chip-btn ghost gh-pat-clear" hidden>Сбросить PAT</button>
          <button type="submit" class="v7w-chip-btn primary">Сохранить</button>
        </div>
      </div>
    </form>`;

  if (expanded) {
    return `
      <div class="v7w-wrap gh-wrap v7w-expanded">
        <div class="wg-head v7w-head gh-head gh-exp-head">
          <div class="gh-user-badge">
            <span class="gh-avatar-box is-lg" aria-hidden="true">${V7_WIDGET_ICONS.ghpulse}</span>
            <div class="gh-user-meta">
              <div class="title gh-title">${user ? `@${esc(user)}` : esc(item.label || 'GitHub Pulse')}</div>
              <div class="gh-user-sub" data-gh-user-sub>${hasConfig ? 'Синхронизация с GitHub…' : 'Подключи профиль или репозитории'}</div>
            </div>
          </div>
          <div class="v7w-head-actions no-drag">
            <div class="v7w-seg gh-mode-seg" role="tablist">
              <button type="button" class="v7w-seg-btn${mode === 'commits' ? ' is-active' : ''}" data-gh-mode="commits">Коммиты</button>
              <button type="button" class="v7w-seg-btn${mode === 'prs' ? ' is-active' : ''}" data-gh-mode="prs">PR</button>
              <button type="button" class="v7w-seg-btn${mode === 'issues' ? ' is-active' : ''}" data-gh-mode="issues">Issues</button>
            </div>
            <span class="gh-period-pill v7w-mono">${periodDays}д</span>
            <button type="button" class="v7w-icon-btn no-drag" data-act="gh-refresh" title="Обновить данные" aria-label="Обновить данные">${UI_SVG.refresh}</button>
            <button type="button" class="v7w-icon-btn no-drag${!hasConfig ? ' is-active' : ''}" data-act="gh-toggle-cfg" title="Настройки GitHub" aria-label="Настройки GitHub" aria-expanded="${!hasConfig ? 'true' : 'false'}">${UI_SVG.settings}</button>
          </div>
        </div>

        ${cfgDrawerHtml}

        <div class="gh-exp-heatmap-card">
          <div class="gh-hm-head">
            <span class="gh-hm-title">Активность <strong class="gh-hm-total v7w-mono">0</strong> событий за ${periodDays} дн.</span>
            <div class="gh-hm-legend" aria-hidden="true">
              <span>Меньше</span>
              <span class="gh-cell l0"></span><span class="gh-cell l1"></span><span class="gh-cell l2"></span><span class="gh-cell l3"></span><span class="gh-cell l4"></span>
              <span>Больше</span>
            </div>
          </div>
          <div class="gh-heatmap-wrap is-exp">
            <div class="gh-hm-days" aria-hidden="true"><span>Пн</span><span>Ср</span><span>Пт</span></div>
            <div class="gh-heatmap is-exp" style="--gh-weeks:${weeks}">
              ${buildHeatmapGrid(item.cache?.heatmap || {}, weeks)}
            </div>
          </div>
        </div>

        <div class="gh-exp-workspace">
          <div class="gh-exp-feed-col">
            <div class="gh-col-label">Лента активности</div>
            <div class="gh-list v7w-scroll">
              <div class="v7w-empty">${hasConfig ? 'Загрузка активности GitHub…' : 'Укажи GitHub username, чтобы видеть пульс'}</div>
            </div>
          </div>
          <aside class="gh-exp-side">
            <div class="gh-col-label">Репозитории и статус</div>
            <div class="gh-side-repos" data-gh-repos>
              <div class="v7w-empty">Нет выбранных репозиториев</div>
            </div>
            <div class="gh-side-status" data-gh-status></div>
          </aside>
        </div>
      </div>`;
  }

  return `
    <div class="v7w-wrap gh-wrap">
      <div class="wg-head v7w-head gh-head">
        <div class="gh-user-badge">
          <span class="gh-avatar-box" aria-hidden="true">${V7_WIDGET_ICONS.ghpulse}</span>
          <div class="title gh-title">${user ? `@${esc(user)}` : esc(item.label || 'GitHub Pulse')}</div>
        </div>
        <div class="v7w-head-actions no-drag">
          <button type="button" class="v7w-icon-btn no-drag" data-act="gh-refresh" title="Обновить данные" aria-label="Обновить данные">${UI_SVG.refresh}</button>
          <button type="button" class="v7w-icon-btn no-drag${!hasConfig ? ' is-active' : ''}" data-act="gh-toggle-cfg" title="Настройки GitHub" aria-label="Настройки GitHub" aria-expanded="${!hasConfig ? 'true' : 'false'}">${UI_SVG.settings}</button>
        </div>
      </div>

      ${cfgDrawerHtml}

      <div class="gh-subbar no-drag">
        <div class="v7w-seg gh-mode-seg" role="tablist">
          <button type="button" class="v7w-seg-btn${mode === 'commits' ? ' is-active' : ''}" data-gh-mode="commits">Коммиты</button>
          <button type="button" class="v7w-seg-btn${mode === 'prs' ? ' is-active' : ''}" data-gh-mode="prs">PR</button>
          <button type="button" class="v7w-seg-btn${mode === 'issues' ? ' is-active' : ''}" data-gh-mode="issues">Issues</button>
        </div>
        <span class="gh-period-pill v7w-mono">${periodDays}д</span>
      </div>

      <div class="gh-heatmap-wrap">
        <div class="gh-heatmap" style="--gh-weeks:${weeks}">
          ${buildHeatmapGrid(item.cache?.heatmap || {}, weeks)}
        </div>
      </div>

      <div class="gh-list v7w-scroll">
        <div class="v7w-empty">${hasConfig ? 'Загрузка активности GitHub…' : 'Укажи GitHub username, чтобы видеть пульс'}</div>
      </div>
    </div>`;
}

export function attachGhPulse(card, item, ctx, expanded = false) {
  const drawer = card.querySelector('.gh-cfg-drawer');
  const listEl = card.querySelector('.gh-list');
  const heatmapEl = card.querySelector('.gh-heatmap');
  const avatarBox = card.querySelector('.gh-avatar-box');
  const titleEl = card.querySelector('.gh-title');
  const userSubEl = card.querySelector('[data-gh-user-sub]');
  const hmTotalEl = card.querySelector('.gh-hm-total');
  const sideReposEl = card.querySelector('[data-gh-repos]');
  const sideStatusEl = card.querySelector('[data-gh-status]');
  const cfgBtn = card.querySelector('[data-act="gh-toggle-cfg"]');
  const refreshBtn = card.querySelector('[data-act="gh-refresh"]');
  const patClearBtn = card.querySelector('.gh-pat-clear');
  const periodPill = card.querySelector('.gh-period-pill');
  const maxFeed = expanded ? 14 : 5;

  let draftPeriod = [7, 30, 90].includes(Number(item.periodDays)) ? Number(item.periodDays) : 90;

  const stopCardDrag = (e) => {
    if (e.target.closest('.no-drag, button, input, select, a, form')) {
      e.stopPropagation();
    }
  };
  card.querySelectorAll('.no-drag, .v7w-head-actions, .gh-cfg-drawer, .gh-subbar').forEach((el) => {
    el.addEventListener('pointerdown', stopCardDrag);
  });

  const syncAvatarAndTitle = (profile) => {
    const user = normalizeGhUsername(item.username);
    if (titleEl) {
      if (expanded && profile?.name && profile.name !== profile.login) {
        titleEl.textContent = `${profile.name} (@${profile.login})`;
      } else {
        titleEl.textContent = user ? `@${user}` : (item.label || 'GitHub Pulse');
      }
    }
    if (userSubEl) {
      if (profile && (profile.publicRepos != null || profile.followers != null)) {
        const parts = [];
        if (profile.publicRepos != null) parts.push(`${profile.publicRepos} репо`);
        if (profile.followers != null) parts.push(`${profile.followers} подписчиков`);
        userSubEl.textContent = parts.join(' · ') || 'GitHub профиль подключён';
      } else {
        userSubEl.textContent = user ? `@${user}` : 'Подключи профиль или репозитории';
      }
    }
    if (avatarBox) {
      if (profile?.avatarUrl) {
        avatarBox.innerHTML = `<img class="gh-avatar-img" src="${esc(profile.avatarUrl)}" alt="">`;
      } else {
        avatarBox.innerHTML = V7_WIDGET_ICONS.ghpulse;
      }
    }
  };

  const syncPatControls = async () => {
    const pat = await loadGhPat();
    if (patClearBtn) patClearBtn.hidden = !pat;
    const patInp = drawer?.querySelector('input[name="pat"]');
    if (patInp) patInp.placeholder = pat ? 'Токен сохранён (введи новый для замены)' : 'PAT-токен (для приватных репо / без лимита)';
    if (sideStatusEl) {
      sideStatusEl.innerHTML = `
        <span class="gh-status-dot ${pat ? 'ok' : ''}"></span>
        <span>${pat ? 'PAT активен · 5000 req/h' : 'Публичный режим · 60 req/h'}</span>`;
    }
  };

  const setDrawerOpen = (open) => {
    if (!drawer) return;
    drawer.hidden = !open;
    if (cfgBtn) {
      cfgBtn.classList.toggle('is-active', open);
      cfgBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) syncPatControls();
  };

  const showSkeleton = () => {
    if (!listEl) return;
    listEl.innerHTML = Array.from({ length: expanded ? 5 : 3 }, () => `
      <div class="gh-skel-row" aria-hidden="true">
        <span class="gh-skel-dot"></span>
        <div class="gh-skel-lines">
          <span class="gh-skel-line w75"></span>
          <span class="gh-skel-line w45"></span>
        </div>
      </div>`).join('');
  };

  const paintFeed = (entries, heatmap, profile, repoCards) => {
    if (!card.isConnected) return;
    syncAvatarAndTitle(profile);
    const periodDays = [7, 30, 90].includes(Number(item.periodDays)) ? Number(item.periodDays) : 90;
    const weeks = periodDays === 7 ? 2 : (periodDays === 30 ? 5 : (expanded ? 22 : 13));
    if (periodPill) periodPill.textContent = `${periodDays}д`;
    if (heatmapEl) {
      heatmapEl.style.setProperty('--gh-weeks', String(weeks));
      heatmapEl.innerHTML = buildHeatmapGrid(heatmap || {}, weeks);
    }
    if (hmTotalEl) {
      const totalEv = Object.values(heatmap || {}).reduce((acc, n) => acc + (Number(n) || 0), 0);
      hmTotalEl.textContent = String(totalEv);
    }
    if (sideReposEl) {
      const list = Array.isArray(repoCards) ? repoCards : [];
      if (list.length) {
        sideReposEl.innerHTML = list.slice(0, 6).map((rp) => `
          <a class="gh-side-repo" href="${esc(rp.url)}" target="_blank" rel="noopener">
            <div class="gh-side-repo-top">
              <span class="gh-side-repo-name">${esc(rp.name)}</span>
              ${Number.isFinite(rp.stars) ? `<span class="gh-side-stars v7w-mono">★ ${rp.stars}</span>` : ''}
            </div>
            ${rp.lang || rp.updated ? `<div class="gh-side-repo-sub">${rp.lang ? `<span>${esc(rp.lang)}</span>` : ''}${rp.updated ? `<span>${esc(formatRelTime(rp.updated))}</span>` : ''}</div>` : ''}
          </a>`).join('');
      } else {
        const manual = parseRepoList(item.repos);
        sideReposEl.innerHTML = manual.length
          ? manual.map((r) => `<a class="gh-side-repo" href="https://github.com/${esc(r)}" target="_blank" rel="noopener"><span class="gh-side-repo-name">${esc(r)}</span></a>`).join('')
          : '<div class="v7w-empty">Репозитории появятся после загрузки профиля</div>';
      }
    }
    if (!listEl) return;
    if (!entries || !entries.length) {
      listEl.innerHTML = `<div class="v7w-empty">За последние ${periodDays} дн. записей не найдено</div>`;
      return;
    }
    listEl.innerHTML = entries.slice(0, maxFeed).map((e) => `
      <a class="gh-row" href="${esc(e.url || 'https://github.com')}" target="_blank" rel="noopener">
        <span class="gh-row-ico">${e.kind === 'pr' ? UI_SVG.pr : (e.kind === 'issue' ? UI_SVG.issue : UI_SVG.commit)}</span>
        <div class="gh-row-main">
          <div class="gh-row-title">${esc(e.title)}</div>
          <div class="gh-row-sub">
            <span class="gh-repo-tag">${esc(e.repo)}</span>
            ${e.ref ? `<span class="v7w-mono">${esc(e.ref)}</span>` : ''}
            <span>${esc(formatRelTime(e.date))}</span>
          </div>
        </div>
      </a>`).join('');
  };

  const loadData = async (force = false) => {
    const user = normalizeGhUsername(item.username);
    const repos = parseRepoList(item.repos);
    const mode = ['commits', 'prs', 'issues'].includes(item.mode) ? item.mode : 'commits';
    const periodDays = [7, 30, 90].includes(Number(item.periodDays)) ? Number(item.periodDays) : 90;
    const cutoffMs = Date.now() - periodDays * 86400000;

    if (!user && !repos.length) {
      syncAvatarAndTitle(null);
      if (listEl) {
        listEl.innerHTML = `
          <div class="gh-empty-cta">
            <div>Укажи GitHub username, чтобы видеть пульс</div>
            <button type="button" class="v7w-chip-btn primary no-drag" data-act="gh-open-cfg">Настроить</button>
          </div>`;
      }
      return;
    }

    const cacheKey = `${user}|${repos.join(',')}|${mode}|${periodDays}`;
    if (!force) {
      const localCached = await loadGhLocalCache(item.id);
      if (localCached && localCached.cacheKey === cacheKey && (Date.now() - (localCached.updatedAt || 0)) < GH_CACHE_TTL_MS) {
        paintFeed(localCached.entries, localCached.heatmap, localCached.profile, localCached.repoCards);
        return;
      }
    }

    showSkeleton();
    refreshBtn?.classList.add('is-spinning');
    const pat = await loadGhPat();
    const headers = ghHeaders(pat);
    const heatmap = {};
    const entries = [];
    let profile = item.cache?.profile || null;
    let repoCards = item.cache?.repoCards || [];

    try {
      if (user) {
        const reqs = [
          fetch(`https://api.github.com/users/${encodeURIComponent(user)}`, { headers }),
          fetch(
            pat
              ? `https://api.github.com/users/${encodeURIComponent(user)}/events?per_page=100`
              : `https://api.github.com/users/${encodeURIComponent(user)}/events/public?per_page=100`,
            { headers },
          ),
        ];
        if (!repos.length && expanded) {
          reqs.push(fetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?sort=pushed&per_page=5`, { headers }));
        }
        const [profRes, evRes, reposRes] = await Promise.all(reqs);

        if (profRes.status === 403 || evRes.status === 403) {
          throw new Error(ghRateLimitMessage(profRes.status === 403 ? profRes : evRes));
        }
        if (profRes.status === 404) {
          throw new Error(`Пользователь @${user} не найден на GitHub`);
        }
        if (profRes.ok) {
          const pJson = await profRes.json();
          profile = {
            login: pJson.login || user,
            avatarUrl: pJson.avatar_url || '',
            name: pJson.name || pJson.login || user,
            publicRepos: pJson.public_repos,
            followers: pJson.followers,
          };
        }
        if (reposRes && reposRes.ok) {
          const rJson = await reposRes.json();
          repoCards = (rJson || []).map((rp) => ({
            name: rp.name || rp.full_name,
            url: rp.html_url,
            stars: rp.stargazers_count,
            lang: rp.language || '',
            updated: rp.pushed_at || rp.updated_at || '',
          }));
        }
        if (evRes.ok) {
          const evs = await evRes.json();
          for (const ev of (evs || [])) {
            const evTime = Date.parse(ev.created_at || 0);
            const day = String(ev.created_at || '').slice(0, 10);
            const weight = ev.type === 'PushEvent' ? Math.max(1, ev.payload?.commits?.length || 1) : 1;
            if (day) heatmap[day] = (heatmap[day] || 0) + weight;

            if (!repos.length && mode === 'commits' && ev.type === 'PushEvent' && (!evTime || evTime >= cutoffMs)) {
              const repoName = ev.repo?.name || '';
              for (const c of (ev.payload?.commits || []).slice(0, 2)) {
                entries.push({
                  kind: 'commit',
                  repo: repoName.split('/').pop() || repoName,
                  title: String(c.message || '').split('\n')[0],
                  ref: String(c.sha || '').slice(0, 7),
                  date: ev.created_at,
                  url: `https://github.com/${repoName}/commit/${c.sha}`,
                });
              }
            }
          }
        }
      }

      if (repos.length) {
        const perRepo = await Promise.allSettled(repos.map(async (repo) => {
          const endpoint = mode === 'commits'
            ? `https://api.github.com/repos/${repo}/commits?per_page=8`
            : (mode === 'prs'
              ? `https://api.github.com/repos/${repo}/pulls?state=open&per_page=6`
              : `https://api.github.com/repos/${repo}/issues?state=open&per_page=6`);
          const r = await fetch(endpoint, { headers });
          if (r.status === 403) throw new Error(ghRateLimitMessage(r));
          if (!r.ok) return [];
          const data = await r.json();
          const shortRepo = repo.split('/').pop() || repo;
          if (mode === 'commits') {
            return (data || []).map((c) => {
              const d = c.commit?.author?.date || '';
              const day = d.slice(0, 10);
              if (day && !user) heatmap[day] = (heatmap[day] || 0) + 1;
              return {
                kind: 'commit',
                repo: shortRepo,
                title: String(c.commit?.message || '').split('\n')[0],
                ref: String(c.sha || '').slice(0, 7),
                date: d,
                url: c.html_url,
              };
            }).filter((e) => !e.date || Date.parse(e.date) >= cutoffMs);
          }
          if (mode === 'prs') {
            return (data || []).map((p) => ({
              kind: 'pr',
              repo: shortRepo,
              title: p.title,
              ref: `#${p.number}`,
              date: p.updated_at || p.created_at,
              url: p.html_url,
            }));
          }
          return (data || []).filter((iss) => !iss.pull_request).map((iss) => ({
            kind: 'issue',
            repo: shortRepo,
            title: iss.title,
            ref: `#${iss.number}`,
            date: iss.updated_at || iss.created_at,
            url: iss.html_url,
          }));
        }));
        for (const r of perRepo) {
          if (r.status === 'fulfilled') entries.push(...r.value);
          else if (r.reason?.message?.includes('Лимит GitHub API')) throw r.reason;
        }
        entries.sort((a, b) => Date.parse(b.date || 0) - Date.parse(a.date || 0));
      } else if (user && (mode === 'prs' || mode === 'issues')) {
        const qType = mode === 'prs' ? 'type:pr' : 'type:issue';
        const r = await fetch(`https://api.github.com/search/issues?q=author:${encodeURIComponent(user)}+${qType}+state:open&per_page=8`, { headers });
        if (r.status === 403) throw new Error(ghRateLimitMessage(r));
        if (r.ok) {
          const data = await r.json();
          for (const it of (data.items || [])) {
            const repoName = String(it.repository_url || '').split('/').pop() || 'repo';
            entries.push({
              kind: mode === 'prs' ? 'pr' : 'issue',
              repo: repoName,
              title: it.title,
              ref: `#${it.number}`,
              date: it.updated_at || it.created_at,
              url: it.html_url,
            });
          }
        }
      }

      const cachedPayload = {
        cacheKey,
        mode,
        periodDays,
        profile,
        repoCards,
        entries: entries.slice(0, 15),
        heatmap,
        updatedAt: Date.now(),
      };
      item.cache = { profile, repoCards, heatmap };
      item.updatedAt = cachedPayload.updatedAt;
      ctx.saveOnly();
      await saveGhLocalCache(item.id, cachedPayload);
      paintFeed(cachedPayload.entries, heatmap, profile, repoCards);
    } catch (err) {
      if (card.isConnected && listEl) {
        const msg = err?.message || 'Не удалось загрузить GitHub API';
        listEl.innerHTML = `
          <div class="v7w-notice gh-error-notice">
            <div>${esc(msg)}</div>
            <button type="button" class="v7w-chip-btn no-drag" data-act="gh-open-cfg">Настройки</button>
          </div>`;
      }
    } finally {
      refreshBtn?.classList.remove('is-spinning');
    }
  };

  if (drawer) {
    drawer.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(drawer);
      item.username = normalizeGhUsername(fd.get('username'));
      item.repos = String(fd.get('repos') || '').trim();
      item.periodDays = draftPeriod;
      const patVal = String(fd.get('pat') || '').trim();
      if (patVal) {
        await saveGhPat(patVal);
        drawer.querySelector('input[name="pat"]').value = '';
      }
      item.updatedAt = 0;
      ctx.saveOnly();
      setDrawerOpen(false);
      loadData(true);
      ctx.toast('Настройки GitHub сохранены');
    });
  }

  card.addEventListener('click', async (e) => {
    const periodBtn = e.target.closest('[data-gh-period]');
    if (periodBtn) {
      draftPeriod = Number(periodBtn.dataset.ghPeriod) || 90;
      card.querySelectorAll('[data-gh-period]').forEach((b) => b.classList.toggle('is-active', b === periodBtn));
      return;
    }
    if (e.target.closest('.gh-pat-clear')) {
      await saveGhPat('');
      await syncPatControls();
      ctx.toast('PAT-токен удалён');
      return;
    }
    const modeBtn = e.target.closest('[data-gh-mode]');
    if (modeBtn) {
      item.mode = modeBtn.dataset.ghMode;
      card.querySelectorAll('[data-gh-mode]').forEach((b) => b.classList.toggle('is-active', b === modeBtn));
      ctx.saveOnly();
      loadData(false);
      return;
    }
    const actBtn = e.target.closest('button[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === 'gh-toggle-cfg') {
      setDrawerOpen(Boolean(drawer?.hidden));
    } else if (act === 'gh-open-cfg') {
      setDrawerOpen(true);
      drawer?.querySelector('input[name="username"]')?.focus();
    } else if (act === 'gh-refresh') {
      loadData(true);
      ctx.toast('Обновляю GitHub Pulse…');
    }
  });

  syncAvatarAndTitle(item.cache?.profile || null);
  syncPatControls();
  loadData(false);
}

// =========================================================================
// 5. LIVE CHROME BOOKMARKS FOLDER (`bmfolder` — chrome.bookmarks)
// =========================================================================
function flattenBookmarkFolders(nodes, prefix = '', out = []) {
  for (const n of (nodes || [])) {
    if (n.url) continue;
    const title = n.title || (n.id === '1' ? 'Панель закладок' : (n.id === '2' ? 'Другие закладки' : ''));
    if (title) {
      const label = prefix ? `${prefix} / ${title}` : title;
      out.push({ id: n.id, title: label });
      flattenBookmarkFolders(n.children, label, out);
    } else {
      flattenBookmarkFolders(n.children, prefix, out);
    }
  }
  return out;
}

export function renderBmFolder(item, expanded = false) {
  const mode = item.viewMode === 'list' ? 'list' : 'grid';
  return `
    <div class="v7w-wrap bmf-wrap${expanded ? ' v7w-expanded' : ''}" data-bmf-mode="${mode}">
      <div class="wg-head v7w-head bmf-head">
        <div class="bmf-head-main">
          <button type="button" class="v7w-icon-btn bmf-back-btn" data-act="bmf-back" hidden title="Назад в родительскую папку" aria-label="Назад">${UI_SVG.back}</button>
          <select class="bmf-folder-select" aria-label="Выбрать папку закладок"></select>
          <span class="bmf-sub-crumb" hidden></span>
        </div>
        <div class="v7w-head-actions bmf-head-actions">
          <button type="button" class="v7w-icon-btn bmf-view-btn" data-act="bmf-toggle-view" title="${mode === 'list' ? 'Переключить на сетку' : 'Переключить на список'}" aria-label="Переключить вид">${mode === 'list' ? UI_SVG.grid : UI_SVG.list}</button>
          <button type="button" class="v7w-icon-btn" data-act="bmf-toggle-add" title="Добавить закладку" aria-label="Добавить закладку">${UI_SVG.plus}</button>
          <button type="button" class="v7w-icon-btn" data-act="bmf-open-all" title="Открыть все закладки из папки" aria-label="Открыть все закладки">${UI_SVG.openAll}</button>
        </div>
      </div>

      <form class="bmf-add-drawer" hidden>
        <div class="v7w-input-well bmf-add-url-well">
          <input type="url" name="url" placeholder="https://example.com" autocomplete="off" required>
        </div>
        <div class="bmf-add-row">
          <div class="v7w-input-well">
            <input type="text" name="title" placeholder="Название (необязательно)" autocomplete="off">
          </div>
          <button type="submit" class="v7w-chip-btn primary">Добавить</button>
          <button type="button" class="v7w-chip-btn ghost" data-act="bmf-cancel-add">Отмена</button>
        </div>
      </form>

      <div class="bmf-body v7w-scroll">
        <div class="v7w-empty">Загрузка закладок…</div>
      </div>

      <div class="bmf-ctx-menu" role="menu" hidden></div>
    </div>`;
}

export function attachBmFolder(card, item, ctx, expanded = false) {
  const wrapEl = card.querySelector('.bmf-wrap');
  const bodyEl = card.querySelector('.bmf-body');
  const selectEl = card.querySelector('.bmf-folder-select');
  const crumbEl = card.querySelector('.bmf-sub-crumb');
  const backBtn = card.querySelector('.bmf-back-btn');
  const viewBtn = card.querySelector('.bmf-view-btn');
  const addDrawer = card.querySelector('.bmf-add-drawer');
  const ctxMenuEl = card.querySelector('.bmf-ctx-menu');
  const hasApi = typeof chrome !== 'undefined' && chrome.bookmarks?.getTree;

  if (!hasApi) {
    if (bodyEl) bodyEl.innerHTML = `<div class="v7w-notice">Доступно внутри установленного Chrome-расширения (разрешение <code>bookmarks</code>).</div>`;
    return;
  }

  let navStack = [];
  let currentFolderId = String(item.folderId || '1');
  let viewMode = item.viewMode === 'list' ? 'list' : 'grid';
  let currentSubFolders = [];
  let currentLinks = [];
  let openAllConfirmUntil = 0;

  const syncHeaderNav = () => {
    const inSub = navStack.length > 0;
    if (backBtn) backBtn.hidden = !inSub;
    if (selectEl) selectEl.hidden = inSub;
    if (crumbEl) {
      crumbEl.hidden = !inSub;
      if (inSub) {
        const curName = navStack[navStack.length - 1]?.currentName || 'Папка';
        crumbEl.textContent = curName;
        crumbEl.title = curName;
      }
    }
  };

  const syncViewModeUi = () => {
    if (wrapEl) wrapEl.dataset.bmfMode = viewMode;
    if (viewBtn) {
      viewBtn.innerHTML = viewMode === 'list' ? UI_SVG.grid : UI_SVG.list;
      viewBtn.title = viewMode === 'list' ? 'Переключить на сетку' : 'Переключить на список';
    }
  };

  const closeCtxMenu = () => {
    if (!ctxMenuEl) return;
    ctxMenuEl.hidden = true;
    ctxMenuEl.innerHTML = '';
  };

  const paintChildren = () => {
    if (!card.isConnected || !bodyEl) return;
    if (!currentSubFolders.length && !currentLinks.length) {
      bodyEl.innerHTML = `<div class="v7w-empty">Папка пуста</div>`;
      return;
    }

    const subHtml = currentSubFolders.length ? `
      <div class="bmf-subfolders">
        ${currentSubFolders.map((f) => `
          <button type="button" class="bmf-sub-chip" data-open-folder="${esc(f.id)}" data-folder-name="${esc(f.title || 'Папка')}" title="${esc(f.title || 'Папка')}">
            <span class="bmf-sub-ico">${UI_SVG.folder}</span>
            <span class="bmf-sub-lbl">${esc(f.title || 'Папка')}</span>
          </button>`).join('')}
      </div>` : '';

    let linksHtml = '';
    if (currentLinks.length) {
      if (viewMode === 'list') {
        linksHtml = `
          <div class="bmf-list">
            ${currentLinks.map((b) => {
              const host = safeHost(b.url);
              const label = b.title || host || b.url;
              return `
                <div class="bmf-row" data-bm-id="${esc(b.id)}">
                  <a class="bmf-row-link" href="${esc(b.url)}" target="_blank" rel="noopener" title="${esc(label)}">
                    <span class="bmf-ico bmf-ico-sm">
                      ${renderSiteFaviconHtml({ url: b.url, label }, { eager: true, imgClass: 'bmf-fav-img' })}
                    </span>
                    <span class="bmf-row-meta">
                      <span class="bmf-row-title">${esc(label)}</span>
                      ${host ? `<span class="bmf-row-host">${esc(host)}</span>` : ''}
                    </span>
                  </a>
                  <button type="button" class="bmf-item-more" data-act="bmf-item-menu" data-bm-id="${esc(b.id)}" title="Действия с закладкой" aria-label="Действия с закладкой">${UI_SVG.more}</button>
                </div>`;
            }).join('')}
          </div>`;
      } else {
        linksHtml = `
          <div class="bmf-grid${item.hideLabels ? ' mf-no-labels' : ''}">
            ${currentLinks.map((b) => {
              const host = safeHost(b.url);
              const label = b.title || host || 'Ссылка';
              return `
                <div class="bmf-tile" data-bm-id="${esc(b.id)}">
                  <a class="bmf-mark" href="${esc(b.url)}" target="_blank" rel="noopener" title="${esc(b.title || host || b.url)}">
                    <span class="bmf-ico">
                      ${renderSiteFaviconHtml({ url: b.url, label }, { eager: true, imgClass: 'bmf-fav-img' })}
                    </span>
                    <span class="bmf-lbl">${esc(label)}</span>
                  </a>
                  <button type="button" class="bmf-item-more" data-act="bmf-item-menu" data-bm-id="${esc(b.id)}" title="Действия с закладкой" aria-label="Действия с закладкой">${UI_SVG.more}</button>
                </div>`;
            }).join('')}
          </div>`;
      }
    }

    bodyEl.innerHTML = `${subHtml}${linksHtml}`;
    wireFaviconImages(bodyEl);
  };

  const renderFolder = (folderId) => {
    closeCtxMenu();
    currentFolderId = String(folderId || '1');
    syncHeaderNav();

    chrome.bookmarks.getChildren(currentFolderId, (children) => {
      if (chrome.runtime?.lastError || !card.isConnected || !bodyEl) {
        currentSubFolders = [];
        currentLinks = [];
        if (bodyEl) bodyEl.innerHTML = `<div class="v7w-empty">Папка не найдена — выбери другую сверху</div>`;
        return;
      }
      currentSubFolders = (children || []).filter((c) => !c.url);
      currentLinks = (children || []).filter((c) => Boolean(c.url));
      paintChildren();
    });
  };

  const openBookmarkMenu = (bmId, clientX, clientY) => {
    if (!ctxMenuEl || !wrapEl) return;
    const bm = currentLinks.find((b) => b.id === bmId);
    if (!bm) return;

    ctxMenuEl.innerHTML = `
      <div class="bmf-ctx-title" title="${esc(bm.title || bm.url)}">${esc(bm.title || safeHost(bm.url) || 'Закладка')}</div>
      <button type="button" class="bmf-ctx-btn" data-menu-act="open" data-bm-id="${esc(bm.id)}">${UI_SVG.open}<span>Открыть в новой вкладке</span></button>
      <button type="button" class="bmf-ctx-btn" data-menu-act="copy" data-bm-id="${esc(bm.id)}">${UI_SVG.copy}<span>Копировать URL</span></button>
      <button type="button" class="bmf-ctx-btn" data-menu-act="rename-mode" data-bm-id="${esc(bm.id)}">${UI_SVG.edit}<span>Переименовать</span></button>
      <button type="button" class="bmf-ctx-btn danger" data-menu-act="delete" data-bm-id="${esc(bm.id)}">${UI_SVG.trash}<span>Удалить</span></button>
    `;
    ctxMenuEl.hidden = false;

    const wrapRect = wrapEl.getBoundingClientRect();
    const menuW = Math.min(204, Math.max(156, wrapRect.width - 12));
    ctxMenuEl.style.width = `${menuW}px`;
    const menuH = ctxMenuEl.offsetHeight || 160;
    let x = clientX - wrapRect.left;
    let y = clientY - wrapRect.top;
    if (x + menuW > wrapRect.width - 6) x = Math.max(6, wrapRect.width - menuW - 6);
    if (y + menuH > wrapRect.height - 6) y = Math.max(6, wrapRect.height - menuH - 6);
    x = Math.max(6, x);
    y = Math.max(6, y);
    ctxMenuEl.style.left = `${Math.round(x)}px`;
    ctxMenuEl.style.top = `${Math.round(y)}px`;
  };

  const loadTree = () => {
    chrome.bookmarks.getTree((tree) => {
      if (chrome.runtime?.lastError || !card.isConnected) return;
      const folders = flattenBookmarkFolders(tree);
      if (!folders.some((f) => f.id === currentFolderId) && folders[0]) {
        currentFolderId = folders[0].id;
        item.folderId = currentFolderId;
      }
      if (selectEl) {
        selectEl.innerHTML = folders.map((f) => (
          `<option value="${esc(f.id)}"${f.id === String(item.folderId || '1') ? ' selected' : ''}>${esc(f.title)}</option>`
        )).join('');
      }
      renderFolder(currentFolderId);
    });
  };

  if (selectEl) {
    selectEl.addEventListener('change', () => {
      navStack = [];
      item.folderId = selectEl.value;
      ctx.saveOnly();
      renderFolder(item.folderId);
    });
  }

  if (addDrawer) {
    addDrawer.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(addDrawer);
      const url = safeUrl(fd.get('url'));
      if (!url) {
        ctx.toast('Введи корректный URL');
        return;
      }
      const title = String(fd.get('title') || '').trim() || safeHost(url) || url;
      chrome.bookmarks.create({ parentId: currentFolderId, title, url }, () => {
        if (chrome.runtime?.lastError) {
          ctx.toast('Не удалось добавить закладку');
          return;
        }
        addDrawer.reset();
        addDrawer.hidden = true;
        ctx.toast('Закладка добавлена');
        renderFolder(currentFolderId);
      });
    });
  }

  card.addEventListener('click', (e) => {
    if (ctxMenuEl && !ctxMenuEl.hidden) {
      const menuBtn = e.target.closest('button[data-menu-act]');
      if (menuBtn) {
        e.preventDefault();
        e.stopPropagation();
        const act = menuBtn.dataset.menuAct;
        const bmId = menuBtn.dataset.bmId;
        const bm = currentLinks.find((b) => b.id === bmId);
        if (!bm) { closeCtxMenu(); return; }

        if (act === 'open') {
          closeCtxMenu();
          if (chrome.tabs?.create) chrome.tabs.create({ url: bm.url, active: true });
          else window.open(bm.url, '_blank', 'noopener');
          return;
        }
        if (act === 'copy') {
          closeCtxMenu();
          navigator.clipboard?.writeText(bm.url).then(() => ctx.toast('URL скопирован')).catch(() => {});
          return;
        }
        if (act === 'delete') {
          closeCtxMenu();
          chrome.bookmarks.remove(bm.id, () => {
            if (chrome.runtime?.lastError) { ctx.toast('Не удалось удалить закладку'); return; }
            ctx.toast('Закладка удалена');
            renderFolder(currentFolderId);
          });
          return;
        }
        if (act === 'rename-mode') {
          ctxMenuEl.innerHTML = `
            <form class="bmf-rename-form" data-bm-id="${esc(bm.id)}">
              <div class="v7w-input-well">
                <input type="text" name="title" value="${esc(bm.title || '')}" placeholder="Новое название" required>
              </div>
              <div class="bmf-rename-acts">
                <button type="submit" class="v7w-chip-btn primary">Сохранить</button>
                <button type="button" class="v7w-chip-btn ghost" data-menu-act="cancel-rename">Отмена</button>
              </div>
            </form>
          `;
          const inp = ctxMenuEl.querySelector('input[name="title"]');
          inp?.focus();
          inp?.select();
          return;
        }
        if (act === 'cancel-rename') {
          closeCtxMenu();
          return;
        }
      } else if (!e.target.closest('.bmf-ctx-menu') && !e.target.closest('[data-act="bmf-item-menu"]')) {
        closeCtxMenu();
      }
    }

    const moreBtn = e.target.closest('[data-act="bmf-item-menu"]');
    if (moreBtn) {
      e.preventDefault();
      e.stopPropagation();
      const r = moreBtn.getBoundingClientRect();
      openBookmarkMenu(moreBtn.dataset.bmId, r.right, r.bottom + 4);
      return;
    }

    const subBtn = e.target.closest('[data-open-folder]');
    if (subBtn) {
      navStack.push({ id: currentFolderId, currentName: subBtn.dataset.folderName || 'Папка' });
      renderFolder(subBtn.dataset.openFolder);
      return;
    }

    const actBtn = e.target.closest('button[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    if (act === 'bmf-back' && navStack.length) {
      const prev = navStack.pop();
      renderFolder(prev.id);
    } else if (act === 'bmf-toggle-view') {
      viewMode = viewMode === 'list' ? 'grid' : 'list';
      item.viewMode = viewMode;
      syncViewModeUi();
      paintChildren();
      ctx.saveOnly();
    } else if (act === 'bmf-toggle-add' && addDrawer) {
      addDrawer.hidden = !addDrawer.hidden;
      if (!addDrawer.hidden) addDrawer.querySelector('input[name="url"]')?.focus();
    } else if (act === 'bmf-cancel-add' && addDrawer) {
      addDrawer.hidden = true;
    } else if (act === 'bmf-open-all') {
      if (!currentLinks.length) {
        ctx.toast('В папке нет ссылок');
        return;
      }
      if (currentLinks.length > 10 && Date.now() > openAllConfirmUntil) {
        openAllConfirmUntil = Date.now() + 4500;
        ctx.toast(`В папке ${currentLinks.length} ссылок — нажми ещё раз, чтобы открыть все`);
        return;
      }
      openAllConfirmUntil = 0;
      currentLinks.forEach((b) => {
        if (chrome.tabs?.create) chrome.tabs.create({ url: b.url, active: false });
        else window.open(b.url, '_blank', 'noopener');
      });
      ctx.toast(`Открыто вкладок: ${currentLinks.length}`);
    }
  });

  if (ctxMenuEl) {
    ctxMenuEl.addEventListener('submit', (e) => {
      const form = e.target.closest('.bmf-rename-form');
      if (!form) return;
      e.preventDefault();
      const bmId = form.dataset.bmId;
      const nextTitle = String(form.querySelector('input[name="title"]')?.value || '').trim();
      if (!bmId || !nextTitle) return;
      chrome.bookmarks.update(bmId, { title: nextTitle }, () => {
        if (chrome.runtime?.lastError) {
          ctx.toast('Не удалось переименовать');
          return;
        }
        closeCtxMenu();
        ctx.toast('Закладка переименована');
        renderFolder(currentFolderId);
      });
    });
  }

  card.addEventListener('contextmenu', (e) => {
    const bmHost = e.target.closest('[data-bm-id]');
    if (!bmHost || !bodyEl?.contains(bmHost)) return;
    e.preventDefault();
    e.stopPropagation();
    openBookmarkMenu(bmHost.dataset.bmId, e.clientX, e.clientY);
  });

  const onOutsideDown = (e) => {
    if (ctxMenuEl && !ctxMenuEl.hidden && !card.contains(e.target)) closeCtxMenu();
  };
  document.addEventListener('pointerdown', onOutsideDown, true);

  const onBmChange = () => renderFolder(currentFolderId);
  try {
    chrome.bookmarks.onCreated?.addListener(onBmChange);
    chrome.bookmarks.onRemoved?.addListener(onBmChange);
    chrome.bookmarks.onChanged?.addListener(onBmChange);
    chrome.bookmarks.onMoved?.addListener(onBmChange);
  } catch (_) {}

  chainCleanup(card, () => {
    document.removeEventListener('pointerdown', onOutsideDown, true);
    try {
      chrome.bookmarks.onCreated?.removeListener(onBmChange);
      chrome.bookmarks.onRemoved?.removeListener(onBmChange);
      chrome.bookmarks.onChanged?.removeListener(onBmChange);
      chrome.bookmarks.onMoved?.removeListener(onBmChange);
    } catch (_) {}
  });

  syncViewModeUi();
  loadTree();
}

// =========================================================================
// 6. READ / WATCH LATER INBOX (`readlater` — key: hd:v7:readlater)
// =========================================================================
export const READLATER_STORAGE_KEY = 'hd:v7:readlater';

function detectMediaKind(url) {
  const h = safeHost(url).toLowerCase();
  if (/(youtube\.com|youtu\.be|twitch\.tv|vimeo\.com|rutube\.ru|vkvideo\.ru|tiktok\.com)/i.test(h)) return 'video';
  return 'article';
}

async function readLaterLoad() {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const res = await chrome.storage.local.get(READLATER_STORAGE_KEY);
      return Array.isArray(res?.[READLATER_STORAGE_KEY]) ? res[READLATER_STORAGE_KEY] : [];
    }
  } catch (_) {}
  try {
    const raw = localStorage.getItem(READLATER_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

async function readLaterSave(list) {
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [READLATER_STORAGE_KEY]: list });
      return;
    }
  } catch (_) {}
  try {
    localStorage.setItem(READLATER_STORAGE_KEY, JSON.stringify(list));
  } catch (_) {}
}

export function renderReadLater(item, expanded = false) {
  const filter = ['unread', 'video', 'article', 'archived'].includes(item.filter) ? item.filter : 'unread';
  return `
    <div class="v7w-wrap rl-wrap${expanded ? ' v7w-expanded' : ''}">
      <div class="wg-head v7w-head">
        <div class="title">${esc(item.label || 'Прочитать позже')}</div>
        <div class="v7w-head-actions">
          <span class="wg-badge rl-count-badge">0</span>
          ${expanded ? `<button type="button" class="v7w-chip-btn ghost" data-act="rl-clear-arch" title="Очистить архив">Очистить архив</button>` : ''}
        </div>
      </div>

      <form class="rl-add-form">
        <div class="v7w-input-well">
          <input type="text" class="rl-url-inp" placeholder="Вставь ссылку или видео…">
          <button type="submit" class="v7w-well-btn" title="Добавить в очередь" aria-label="Добавить">${UI_SVG.plus}</button>
        </div>
      </form>

      <div class="v7w-seg rl-filters" role="tablist">
        <button type="button" class="v7w-seg-btn${filter === 'unread' ? ' is-active' : ''}" data-rl-filter="unread">Очередь</button>
        <button type="button" class="v7w-seg-btn${filter === 'video' ? ' is-active' : ''}" data-rl-filter="video">Видео</button>
        <button type="button" class="v7w-seg-btn${filter === 'article' ? ' is-active' : ''}" data-rl-filter="article">Статьи</button>
        <button type="button" class="v7w-seg-btn${filter === 'archived' ? ' is-active' : ''}" data-rl-filter="archived">Архив</button>
      </div>

      <div class="rl-list v7w-scroll">
        <div class="v7w-empty">Загрузка очереди…</div>
      </div>
    </div>`;
}

export function attachReadLater(card, item, ctx, expanded = false) {
  const listEl = card.querySelector('.rl-list');
  const badgeEl = card.querySelector('.rl-count-badge');
  const form = card.querySelector('.rl-add-form');
  const urlInp = card.querySelector('.rl-url-inp');
  let queue = [];

  const paint = () => {
    if (!card.isConnected || !listEl) return;
    const filter = ['unread', 'video', 'article', 'archived'].includes(item.filter) ? item.filter : 'unread';
    const unreadCount = queue.filter((x) => !x.archived).length;
    if (badgeEl) badgeEl.textContent = String(unreadCount);

    const visible = queue.filter((x) => {
      if (filter === 'archived') return Boolean(x.archived);
      if (x.archived) return false;
      if (filter === 'video') return x.kind === 'video';
      if (filter === 'article') return x.kind !== 'video';
      return true;
    });

    if (!visible.length) {
      const msg = filter === 'archived'
        ? 'В архиве пока пусто'
        : 'Очередь пуста — вставь ссылку сверху или сохрани через Alt+T';
      listEl.innerHTML = `<div class="v7w-empty">${msg}</div>`;
      return;
    }

    listEl.innerHTML = visible.map((x) => {
      const host = safeHost(x.url);
      return `
        <div class="rl-row${x.archived ? ' is-archived' : ''}" data-rl-id="${esc(x.id)}">
          <a class="rl-link" href="${esc(x.url)}" target="_blank" rel="noopener">
            <span class="rl-fav">
              ${renderSiteFaviconHtml({ url: x.url, label: x.title || host }, { eager: true, imgClass: 'rl-fav-img' })}
            </span>
            <div class="rl-meta">
              <div class="rl-title">${esc(x.title || host || x.url)}</div>
              <div class="rl-sub">
                <span>${esc(host)}</span>
                <span class="v7w-sep"></span>
                <span>${x.kind === 'video' ? 'Видео' : 'Статья'}</span>
                ${x.addedAt ? `<span class="v7w-sep"></span><span>${esc(formatRelTime(x.addedAt))}</span>` : ''}
              </div>
            </div>
          </a>
          <div class="rl-acts">
            <button type="button" class="v7w-icon-btn sm" data-act="rl-toggle" data-id="${esc(x.id)}" title="${x.archived ? 'Вернуть в очередь' : 'Отметить прочитанным / в архив'}">
              ${x.archived ? UI_SVG.archiveBox : UI_SVG.check}
            </button>
            <button type="button" class="v7w-icon-btn sm danger" data-act="rl-del" data-id="${esc(x.id)}" title="Удалить">
              ${UI_SVG.trash}
            </button>
          </div>
        </div>`;
    }).join('');

    wireFaviconImages(listEl);
  };

  const syncFromStorage = async () => {
    queue = await readLaterLoad();
    paint();
  };

  if (form && urlInp) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = urlInp.value.trim();
      const url = safeUrl(raw);
      if (!url) {
        ctx.toast('Вставь корректную ссылку (https://…)');
        return;
      }
      const host = safeHost(url);
      const entry = {
        id: uid(),
        url,
        title: host || url,
        kind: detectMediaKind(url),
        archived: false,
        addedAt: Date.now(),
      };
      queue = [entry, ...queue.filter((x) => x.url !== url)];
      await readLaterSave(queue);
      urlInp.value = '';
      paint();
      ctx.toast('Добавлено в «Прочитать позже»');
    });
  }

  card.addEventListener('click', async (e) => {
    const fBtn = e.target.closest('[data-rl-filter]');
    if (fBtn) {
      item.filter = fBtn.dataset.rlFilter;
      card.querySelectorAll('[data-rl-filter]').forEach((b) => b.classList.toggle('is-active', b === fBtn));
      ctx.saveOnly();
      paint();
      return;
    }
    const actBtn = e.target.closest('button[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    const id = actBtn.dataset.id;

    if (act === 'rl-toggle' && id) {
      queue = queue.map((x) => (x.id === id ? { ...x, archived: !x.archived } : x));
      await readLaterSave(queue);
      paint();
    } else if (act === 'rl-del' && id) {
      queue = queue.filter((x) => x.id !== id);
      await readLaterSave(queue);
      paint();
    } else if (act === 'rl-clear-arch') {
      const before = queue.length;
      queue = queue.filter((x) => !x.archived);
      if (queue.length !== before) {
        await readLaterSave(queue);
        paint();
        ctx.toast('Архив очищен');
      }
    }
  });

  const onStorageChanged = (changes, area) => {
    if (area === 'local' && changes[READLATER_STORAGE_KEY]) {
      queue = Array.isArray(changes[READLATER_STORAGE_KEY].newValue) ? changes[READLATER_STORAGE_KEY].newValue : [];
      paint();
    }
  };
  try { chrome.storage?.onChanged?.addListener(onStorageChanged); } catch (_) {}
  chainCleanup(card, () => {
    try { chrome.storage?.onChanged?.removeListener(onStorageChanged); } catch (_) {}
  });

  syncFromStorage();
}

// =========================================================================
// 4. DEADLINES (Обратный отсчёт до 1–4 ближайших дат с прогрессом)
// =========================================================================
function formatDeadlineDateShort(isoDate) {
  const parts = String(isoDate || '').split('-');
  if (parts.length !== 3) return isoDate;
  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  return `${d} ${months[m] || parts[1]}`;
}

function computeDeadlineMeta(dl, nowMs = Date.now()) {
  const [y, m, d] = String(dl.date || '').split('-').map(Number);
  const targetEnd = new Date(y, (m || 1) - 1, d || 1, 23, 59, 59, 999).getTime();
  const targetStart = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
  const startMs = Math.min(Number(dl.createdAt) || nowMs, targetStart);
  const diffMs = targetEnd - nowMs;
  const totalSpan = Math.max(86400000, targetEnd - startMs);
  const elapsed = Math.max(0, Math.min(totalSpan, nowMs - startMs));
  const pct = diffMs <= 0 ? 100 : Math.max(4, Math.min(100, Math.round((elapsed / totalSpan) * 100)));

  let badge = '';
  let urgent = false;
  let overdue = false;
  if (!Number.isFinite(targetEnd)) {
    badge = '—';
  } else if (nowMs >= targetStart && nowMs <= targetEnd) {
    badge = 'Сегодня';
    urgent = true;
  } else if (diffMs < 0) {
    const daysOver = Math.max(1, Math.ceil((nowMs - targetEnd) / 86400000));
    badge = `−${daysOver} д`;
    overdue = true;
  } else {
    const hoursLeft = Math.floor(diffMs / 3600000);
    const daysLeft = Math.floor(diffMs / 86400000);
    if (daysLeft >= 1) {
      const remH = hoursLeft % 24;
      badge = daysLeft < 7 && remH > 0 ? `${daysLeft} д ${remH} ч` : `${daysLeft} д`;
      urgent = daysLeft <= 3;
    } else {
      badge = `${Math.max(1, hoursLeft)} ч`;
      urgent = true;
    }
  }
  return { targetEnd, pct, badge, urgent, overdue };
}

export function renderDeadlines(item, _expanded = false) {
  const count = Array.isArray(item.deadlines) ? item.deadlines.length : 0;
  return `
    <div class="v7w-wrap v7-dl-wrap">
      <div class="v7w-head">
        <div class="title">${esc(item.label || 'Дедлайны')}</div>
        <div class="v7w-head-actions">
          <button type="button" class="v7w-chip-btn" data-act="dl-toggle-form" ${count >= 4 ? 'hidden' : ''} title="Добавить дедлайн (до 4 дат)">+ Дата</button>
        </div>
      </div>
      <div class="v7-dl-form" data-dl-form hidden>
        <div class="v7w-input-well v7-dl-title-well">
          <input type="text" data-dl-title placeholder="Название события..." maxlength="60" aria-label="Название дедлайна" />
        </div>
        <input type="date" class="v7-dl-date" data-dl-date aria-label="Дата дедлайна" />
        <button type="button" class="v7w-chip-btn is-accent" data-act="dl-add">Ок</button>
      </div>
      <div class="v7w-scroll v7-dl-list" data-dl-list></div>
    </div>
  `;
}

export function attachDeadlines(card, item, ctx, _expanded = false) {
  if (!Array.isArray(item.deadlines)) item.deadlines = [];
  const listEl = card.querySelector('[data-dl-list]');
  const formEl = card.querySelector('[data-dl-form]');
  const toggleBtn = card.querySelector('[data-act="dl-toggle-form"]');
  const titleIn = card.querySelector('[data-dl-title]');
  const dateIn = card.querySelector('[data-dl-date]');

  const defaultFutureDate = () => {
    const d = new Date(Date.now() + 7 * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  if (dateIn && !dateIn.value) dateIn.value = defaultFutureDate();

  const paint = () => {
    if (!listEl) return;
    if (toggleBtn) toggleBtn.hidden = item.deadlines.length >= 4;
    if (formEl && item.deadlines.length >= 4) formEl.hidden = true;
    const sorted = item.deadlines
      .slice(0, 4)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));

    if (!sorted.length) {
      listEl.innerHTML = `<div class="v7w-empty v7-dl-empty">Добавьте до 4 важных дат (релиз, экзамен, отпуск), чтобы видеть обратный отсчёт.</div>`;
      return;
    }

    const nowMs = Date.now();
    listEl.innerHTML = sorted.map((dl) => {
      const m = computeDeadlineMeta(dl, nowMs);
      const cls = m.overdue ? ' is-overdue' : (m.urgent ? ' is-urgent' : '');
      return `
        <div class="v7-dl-row${cls}">
          <div class="v7-dl-top">
            <span class="v7-dl-name" title="${esc(dl.title)}">${esc(dl.title)}</span>
            <span class="v7-dl-right">
              <span class="v7-dl-date-txt">${esc(formatDeadlineDateShort(dl.date))}</span>
              <span class="v7-dl-badge v7w-mono">${esc(m.badge)}</span>
              <button type="button" class="v7-dl-del" data-act="dl-del" data-id="${esc(dl.id)}" title="Удалить">✕</button>
            </span>
          </div>
          <div class="v7-dl-bar" aria-hidden="true">
            <span class="v7-dl-fill" style="width:${m.pct}%"></span>
          </div>
        </div>`;
    }).join('');
  };

  const commitNew = () => {
    if (item.deadlines.length >= 4) return;
    const title = String(titleIn?.value || '').trim();
    const date = String(dateIn?.value || '').trim();
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      titleIn?.focus();
      return;
    }
    item.deadlines.push({
      id: uid(),
      title: title.slice(0, 80),
      date,
      createdAt: Date.now(),
    });
    if (titleIn) titleIn.value = '';
    if (formEl) formEl.hidden = true;
    ctx.saveOnly();
    paint();
  };

  card.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'dl-toggle-form' && formEl) {
      formEl.hidden = !formEl.hidden;
      if (!formEl.hidden) {
        if (dateIn && !dateIn.value) dateIn.value = defaultFutureDate();
        titleIn?.focus();
      }
    } else if (act === 'dl-add') {
      commitNew();
    } else if (act === 'dl-del') {
      const id = btn.dataset.id;
      item.deadlines = item.deadlines.filter((d) => d.id !== id);
      ctx.saveOnly();
      paint();
    }
  });

  titleIn?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitNew();
    }
  });

  let iv = 0;
  const startDeadlineTimer = () => {
    if (iv) clearInterval(iv);
    if (document.hidden || !card.isConnected) { iv = 0; return; }
    iv = setInterval(() => {
      if (!card.isConnected) { clearInterval(iv); iv = 0; return; }
      if (document.hidden) return;
      paint();
    }, 60000);
  };
  const onDlVisChange = () => {
    if (document.hidden) {
      if (iv) { clearInterval(iv); iv = 0; }
    } else if (card.isConnected) {
      paint();
      startDeadlineTimer();
    }
  };
  document.addEventListener('visibilitychange', onDlVisChange);
  startDeadlineTimer();
  chainCleanup(card, () => {
    if (iv) { clearInterval(iv); iv = 0; }
    document.removeEventListener('visibilitychange', onDlVisChange);
  });
  paint();
}

// =========================================================================
// UNIFIED DISPATCH HELPERS (for clean 2-line hook in newtab.js)
// =========================================================================
export const V7_WIDGET_RENDERERS = {
  ghpulse: renderGhPulse,
  bmfolder: renderBmFolder,
  readlater: renderReadLater,
  deadlines: renderDeadlines,
};

export const V7_WIDGET_ATTACHERS = {
  ghpulse: attachGhPulse,
  bmfolder: attachBmFolder,
  readlater: attachReadLater,
  deadlines: attachDeadlines,
};

export function renderV7Widget(item, expanded = false) {
  const fn = V7_WIDGET_RENDERERS[item?.type];
  return fn ? fn(item, expanded) : null;
}

export function attachV7Widget(card, item, ctx, expanded = false) {
  const fn = V7_WIDGET_ATTACHERS[item?.type];
  if (!fn) return false;
  fn(card, item, ctx, expanded);
  return true;
}
