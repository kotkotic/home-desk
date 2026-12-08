// ============================================================================
// Home Desk v7 — GitHub Gist Sync (Private Serverless Sync)
// Isolated module: GitHub Gist API client, snapshot builder/sanitizer,
// selective category merge, automatic pre-Pull local backup + 1-click rollback,
// and 15-second debounced auto-sync.
// ============================================================================

import { loadState, saveState } from './storage.js';

export const GIST_FILENAME = 'homedesk-sync.json';
export const GIST_DESCRIPTION = 'Home Desk Sync — приватная синхронизация настроек';
export const SNAPSHOT_SCHEMA_VERSION = 1;
export const AUTO_SYNC_DEBOUNCE_MS = 15000;

export const SYNC_CFG_KEY = 'hd:v7:gist_sync_cfg';
export const SYNC_BACKUP_KEY = 'hd:v7:gist_sync_backup';

export const STORAGE_KEYS = Object.freeze({
  state: 'nt:state',
  uiScale: 'nt:ui_scale',
  boosts: 'hd:v7:boosts',
  blocker: 'hd:v7:blocker',
  liveSidebar: 'hd:v7:live_sidebar',
  readLater: 'hd:v7:readlater',
});

export const SYNC_CATEGORIES = Object.freeze([
  {
    id: 'pagesAndGrid',
    label: 'Страницы и сетка виджетов',
    hint: 'Вкладки, раскладка карточек, быстрые ссылки и текстовые виджеты (nt:state)',
    defaultEnabled: true,
  },
  {
    id: 'appearance',
    label: 'Темы, акценты и прозрачность',
    hint: 'Тема, палитра, OKLCH-акцент, прозрачность слоёв и масштабы интерфейса',
    defaultEnabled: true,
  },
  {
    id: 'boosts',
    label: 'Правила Boosts',
    hint: 'Element Zapper, Force Dark и шрифты по доменам (hd:v7:boosts)',
    defaultEnabled: true,
  },
  {
    id: 'blocker',
    label: 'Списки Site Blocker',
    hint: 'Заблокированные домены и настройки Режима фокуса (hd:v7:blocker)',
    defaultEnabled: true,
  },
  {
    id: 'liveSidebar',
    label: 'Подписки Live Sidebar',
    hint: 'Каналы YouTube и Twitch для боковой панели (hd:v7:live_sidebar)',
    defaultEnabled: true,
  },
  {
    id: 'readLater',
    label: 'Read Later',
    hint: 'Сохранённые ссылки и список отложенного чтения (hd:v7:readlater)',
    defaultEnabled: true,
  },
]);

// Appearance fields inside nt:state.settings (separated from layout/general prefs)
const APPEARANCE_SETTINGS_KEYS = Object.freeze([
  'theme',
  'palette',
  'themeStyles',
  'relief',
  'press',
  'grain',
  'customAccent',
  'surfaceAlpha',
  'background',
  'gtaTimeMode',
  'gtaBlur',
  'textScale',
  'iconScale',
  'uiScale',
  'gridScale',
  'interfaceScale',
]);

const MAX_INLINE_DATA_URI_LEN = 4096;
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_API_VERSION = '2022-11-28';

// ---------- Storage Helpers (chrome.storage.local + localStorage fallback) ----------

function hasChromeStorage() {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage && chrome.storage.local);
}

async function rawGet(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  if (hasChromeStorage()) {
    return chrome.storage.local.get(keyList);
  }
  const out = {};
  for (const k of keyList) {
    try {
      const raw = localStorage.getItem(k);
      if (raw !== null) out[k] = JSON.parse(raw);
    } catch (_) {
      // ignore malformed localStorage entry
    }
  }
  return out;
}

async function rawSet(obj) {
  if (hasChromeStorage()) {
    await chrome.storage.local.set(obj);
    return;
  }
  for (const [k, v] of Object.entries(obj)) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {
      // ignore quota errors in local preview
    }
  }
}

async function rawRemove(keys) {
  const keyList = Array.isArray(keys) ? keys : [keys];
  if (hasChromeStorage()) {
    await chrome.storage.local.remove(keyList);
    return;
  }
  for (const k of keyList) {
    try { localStorage.removeItem(k); } catch (_) { /* ignore */ }
  }
}

// ---------- Default Config & Normalization ----------

function makeDeviceId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `hd-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `hd-${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultCategories() {
  const out = {};
  for (const cat of SYNC_CATEGORIES) out[cat.id] = cat.defaultEnabled;
  return out;
}

export function defaultSyncConfig() {
  return {
    token: '',
    gistId: '',
    gistUrl: '',
    githubUser: '',
    autoSync: false,
    categories: defaultCategories(),
    lastSyncAt: null,
    lastSyncAction: null,
    lastSnapshotBytes: 0,
    lastError: null,
    deviceId: makeDeviceId(),
  };
}

export function normalizeSyncConfig(raw) {
  const base = defaultSyncConfig();
  if (!raw || typeof raw !== 'object') return base;
  const cats = defaultCategories();
  if (raw.categories && typeof raw.categories === 'object') {
    for (const cat of SYNC_CATEGORIES) {
      if (typeof raw.categories[cat.id] === 'boolean') {
        cats[cat.id] = raw.categories[cat.id];
      }
    }
  }
  return {
    token: typeof raw.token === 'string' ? raw.token.trim() : '',
    gistId: typeof raw.gistId === 'string' ? raw.gistId.trim() : '',
    gistUrl: typeof raw.gistUrl === 'string' ? raw.gistUrl.trim() : '',
    githubUser: typeof raw.githubUser === 'string' ? raw.githubUser.trim() : '',
    autoSync: Boolean(raw.autoSync),
    categories: cats,
    lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : null,
    lastSyncAction: ['push', 'pull', 'rollback'].includes(raw.lastSyncAction) ? raw.lastSyncAction : null,
    lastSnapshotBytes: Number.isFinite(Number(raw.lastSnapshotBytes)) ? Math.max(0, Number(raw.lastSnapshotBytes)) : 0,
    lastError: typeof raw.lastError === 'string' && raw.lastError ? raw.lastError : null,
    deviceId: typeof raw.deviceId === 'string' && raw.deviceId ? raw.deviceId : base.deviceId,
  };
}

export async function loadSyncConfig() {
  const data = await rawGet(SYNC_CFG_KEY);
  const cfg = normalizeSyncConfig(data[SYNC_CFG_KEY]);
  if (!data[SYNC_CFG_KEY]) {
    await rawSet({ [SYNC_CFG_KEY]: cfg });
  }
  return cfg;
}

export async function saveSyncConfig(patchOrFull) {
  const cur = await loadSyncConfig();
  const next = normalizeSyncConfig({
    ...cur,
    ...(patchOrFull || {}),
    categories: {
      ...cur.categories,
      ...((patchOrFull && patchOrFull.categories) || {}),
    },
  });
  await rawSet({ [SYNC_CFG_KEY]: next });
  emitSyncEvent({ type: 'config', config: next });
  return next;
}

export async function disconnectSync({ keepCategories = true } = {}) {
  clearAutoSyncTimer();
  const cur = await loadSyncConfig();
  const next = normalizeSyncConfig({
    ...defaultSyncConfig(),
    deviceId: cur.deviceId,
    categories: keepCategories ? cur.categories : defaultCategories(),
  });
  await rawSet({ [SYNC_CFG_KEY]: next });
  emitSyncEvent({ type: 'disconnected', config: next });
  return next;
}

export function maskToken(token) {
  const t = String(token || '').trim();
  if (!t) return '';
  if (t.length <= 10) return '••••••';
  const prefix = t.startsWith('github_pat_')
    ? 'github_pat_'
    : t.startsWith('ghp_')
      ? 'ghp_'
      : t.slice(0, 4);
  const suffix = t.slice(-4);
  return `${prefix}••••••${suffix}`;
}

// ---------- Event Bus for UI Reactivity ----------

const listeners = new Set();

export function onSyncStateChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emitSyncEvent(detail) {
  for (const fn of listeners) {
    try { fn(detail); } catch (_) { /* ignore listener errors */ }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('homedesk:gist-sync', { detail }));
    } catch (_) {
      // ignore in non-DOM contexts
    }
  }
}

// ---------- Snapshot Sanitization (Excludes Heavy Media & Binary Caches) ----------

function isHeavyBinaryString(val) {
  if (typeof val !== 'string') return false;
  if (val.startsWith('blob:')) return true;
  if (val.startsWith('data:video/') || val.startsWith('data:audio/') || val.startsWith('data:application/octet-stream')) {
    return true;
  }
  if (val.startsWith('data:') && val.length > MAX_INLINE_DATA_URI_LEN) {
    return true;
  }
  return false;
}

function stripHeavyValuesDeep(node, stats) {
  if (node === null || node === undefined) return node;
  if (typeof node === 'string') {
    if (isHeavyBinaryString(node)) {
      stats.strippedBlobs += 1;
      return '';
    }
    return node;
  }
  if (Array.isArray(node)) {
    return node.map((item) => stripHeavyValuesDeep(item, stats));
  }
  if (typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      // Skip known binary/IndexedDB cache keys
      if (k === 'thumbDataUrl' || k === 'blobUrl' || k === 'videoBlob' || k === 'imageBlob' || k === 'idbKey') {
        stats.strippedBlobs += 1;
        continue;
      }
      out[k] = stripHeavyValuesDeep(v, stats);
    }
    return out;
  }
  return node;
}

export function sanitizeStateForSync(rawState) {
  const stats = { strippedBlobs: 0, localWallpaperExcluded: false };
  if (!rawState || typeof rawState !== 'object') {
    return { state: null, stats };
  }
  const copy = JSON.parse(JSON.stringify(rawState));

  // Strip transient widget runtime properties (matching newtab.js stateForSave)
  if (Array.isArray(copy.pages)) {
    for (const page of copy.pages) {
      if (!Array.isArray(page.items)) continue;
      for (const item of page.items) {
        delete item.spanWant;
        delete item._viewY;
        delete item._viewM;
        delete item._selDate;
      }
    }
  }

  // Exclude local IndexedDB video/image wallpapers while preserving remote URLs and visual prefs
  if (copy.settings && typeof copy.settings === 'object' && copy.settings.background && typeof copy.settings.background === 'object') {
    const bg = copy.settings.background;
    const hasLocalMediaId = typeof bg.mediaId === 'string' && bg.mediaId.trim().length > 0;
    const hasHeavyValue = isHeavyBinaryString(bg.value);
    if (bg.type === 'media' && (hasLocalMediaId || hasHeavyValue)) {
      stats.localWallpaperExcluded = true;
      bg.type = 'theme';
      bg.mediaId = '';
      bg.value = '';
      bg.cachedPalette = null;
    } else if (hasLocalMediaId) {
      stats.localWallpaperExcluded = true;
      bg.mediaId = '';
    }
  }

  const sanitized = stripHeavyValuesDeep(copy, stats);
  return { state: sanitized, stats };
}

function extractAppearanceSettings(settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') return {};
  const out = {};
  for (const key of APPEARANCE_SETTINGS_KEYS) {
    if (Object.prototype.hasOwnProperty.call(settingsObj, key)) {
      out[key] = settingsObj[key];
    }
  }
  return out;
}

function stripAppearanceSettings(settingsObj) {
  if (!settingsObj || typeof settingsObj !== 'object') return {};
  const out = { ...settingsObj };
  for (const key of APPEARANCE_SETTINGS_KEYS) {
    delete out[key];
  }
  return out;
}

// ---------- Snapshot Build & Apply ----------

export async function buildSnapshot(categoriesInput = null) {
  const cfg = await loadSyncConfig();
  const categories = categoriesInput
    ? { ...defaultCategories(), ...categoriesInput }
    : cfg.categories;

  const payload = {};
  const totalStats = { strippedBlobs: 0, localWallpaperExcluded: false };

  if (categories.pagesAndGrid || categories.appearance) {
    const curState = await loadState();
    const { state: cleanState, stats } = sanitizeStateForSync(curState);
    totalStats.strippedBlobs += stats.strippedBlobs;
    totalStats.localWallpaperExcluded = totalStats.localWallpaperExcluded || stats.localWallpaperExcluded;

    if (cleanState) {
      if (categories.pagesAndGrid) {
        payload.pagesAndGrid = {
          v: cleanState.v,
          activePageId: cleanState.activePageId,
          pages: Array.isArray(cleanState.pages) ? cleanState.pages : [],
          generalSettings: stripAppearanceSettings(cleanState.settings),
        };
      }
      if (categories.appearance) {
        const scaleData = await rawGet(STORAGE_KEYS.uiScale);
        payload.appearance = {
          settings: extractAppearanceSettings(cleanState.settings),
          uiScalePrefs: scaleData[STORAGE_KEYS.uiScale] ?? null,
        };
      }
    }
  }

  const v7Map = [
    ['boosts', STORAGE_KEYS.boosts],
    ['blocker', STORAGE_KEYS.blocker],
    ['liveSidebar', STORAGE_KEYS.liveSidebar],
    ['readLater', STORAGE_KEYS.readLater],
  ];

  const keysToRead = v7Map
    .filter(([catId]) => Boolean(categories[catId]))
    .map(([, storageKey]) => storageKey);

  if (keysToRead.length) {
    const rawV7 = await rawGet(keysToRead);
    for (const [catId, storageKey] of v7Map) {
      if (!categories[catId]) continue;
      if (rawV7[storageKey] !== undefined) {
        payload[catId] = stripHeavyValuesDeep(rawV7[storageKey], totalStats);
      }
    }
  }

  const snapshot = {
    app: 'home-desk',
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    deviceId: cfg.deviceId,
    categoriesIncluded: Object.keys(payload),
    excludedLocalMedia: totalStats.localWallpaperExcluded,
    payload,
  };

  const json = JSON.stringify(snapshot, null, 2);
  return {
    snapshot,
    json,
    bytes: new TextEncoder().encode(json).length,
    stats: totalStats,
  };
}

export function validateRemoteSnapshot(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Файл синхронизации повреждён или не является JSON-объектом.');
  }
  if (parsed.app !== 'home-desk' || !parsed.payload || typeof parsed.payload !== 'object') {
    throw new Error('В выбранном Gist не найден валидный снапшот Home Desk.');
  }
  return parsed;
}

// ---------- Local Pre-Pull Backup & 1-Click Rollback ----------

export async function saveLocalBackup(reason = 'pre-pull') {
  const curState = await loadState();
  const extra = await rawGet([
    STORAGE_KEYS.uiScale,
    STORAGE_KEYS.boosts,
    STORAGE_KEYS.blocker,
    STORAGE_KEYS.liveSidebar,
    STORAGE_KEYS.readLater,
  ]);

  const backup = {
    createdAt: new Date().toISOString(),
    reason,
    state: curState || null,
    uiScale: extra[STORAGE_KEYS.uiScale] ?? null,
    v7: {
      boosts: extra[STORAGE_KEYS.boosts] ?? null,
      blocker: extra[STORAGE_KEYS.blocker] ?? null,
      liveSidebar: extra[STORAGE_KEYS.liveSidebar] ?? null,
      readLater: extra[STORAGE_KEYS.readLater] ?? null,
    },
  };

  const approxBytes = new TextEncoder().encode(JSON.stringify(backup)).length;
  backup.sizeBytes = approxBytes;
  await rawSet({ [SYNC_BACKUP_KEY]: backup });
  emitSyncEvent({ type: 'backup-updated', backupInfo: summarizeBackup(backup) });
  return summarizeBackup(backup);
}

function summarizeBackup(backup) {
  if (!backup || typeof backup !== 'object' || !backup.createdAt) return null;
  return {
    createdAt: backup.createdAt,
    reason: backup.reason || 'pre-pull',
    sizeBytes: Number(backup.sizeBytes) || 0,
    hasState: Boolean(backup.state),
  };
}

export async function getBackupInfo() {
  const data = await rawGet(SYNC_BACKUP_KEY);
  return summarizeBackup(data[SYNC_BACKUP_KEY]);
}

let isApplyingRemote = false;

export async function applySnapshot(snapshot, categoriesInput = null) {
  validateRemoteSnapshot(snapshot);
  const cfg = await loadSyncConfig();
  const categories = categoriesInput
    ? { ...defaultCategories(), ...categoriesInput }
    : cfg.categories;

  const { payload } = snapshot;
  const appliedCategories = [];

  isApplyingRemote = true;
  clearAutoSyncTimer();
  try {
    // 1. Merge nt:state (preserving untouched section + local IndexedDB media wallpaper)
    const shouldTouchPages = Boolean(categories.pagesAndGrid && payload.pagesAndGrid);
    const shouldTouchAppearance = Boolean(categories.appearance && payload.appearance);

    if (shouldTouchPages || shouldTouchAppearance) {
      const localState = (await loadState()) || { v: 6, activePageId: '', pages: [], settings: {} };
      const nextState = JSON.parse(JSON.stringify(localState));
      if (!nextState.settings || typeof nextState.settings !== 'object') nextState.settings = {};

      if (shouldTouchPages) {
        const pg = payload.pagesAndGrid;
        if (pg.v !== undefined) nextState.v = pg.v;
        if (Array.isArray(pg.pages)) nextState.pages = pg.pages;
        if (typeof pg.activePageId === 'string') nextState.activePageId = pg.activePageId;
        if (pg.generalSettings && typeof pg.generalSettings === 'object') {
          const preservedAppearance = extractAppearanceSettings(nextState.settings);
          nextState.settings = {
            ...pg.generalSettings,
            ...preservedAppearance,
          };
        }
        appliedCategories.push('pagesAndGrid');
      }

      if (shouldTouchAppearance) {
        const appData = payload.appearance;
        const localBg = nextState.settings.background && typeof nextState.settings.background === 'object'
          ? { ...nextState.settings.background }
          : null;

        if (appData.settings && typeof appData.settings === 'object') {
          for (const key of APPEARANCE_SETTINGS_KEYS) {
            if (Object.prototype.hasOwnProperty.call(appData.settings, key)) {
              nextState.settings[key] = appData.settings[key];
            }
          }
          // Preserve local IndexedDB media wallpaper if remote fell back to 'theme' due to exclusion
          if (
            snapshot.excludedLocalMedia
            && localBg
            && localBg.type === 'media'
            && localBg.mediaId
            && nextState.settings.background
            && nextState.settings.background.type === 'theme'
          ) {
            nextState.settings.background = {
              ...nextState.settings.background,
              type: 'media',
              mediaId: localBg.mediaId,
              cachedPalette: localBg.cachedPalette || null,
            };
          }
        }

        if (appData.uiScalePrefs !== undefined && appData.uiScalePrefs !== null) {
          await rawSet({ [STORAGE_KEYS.uiScale]: appData.uiScalePrefs });
        }
        appliedCategories.push('appearance');
      }

      await saveState(nextState, { immediate: true });
    }

    // 2. Apply v7 module keys
    const v7Set = {};
    const v7Pairs = [
      ['boosts', STORAGE_KEYS.boosts],
      ['blocker', STORAGE_KEYS.blocker],
      ['liveSidebar', STORAGE_KEYS.liveSidebar],
      ['readLater', STORAGE_KEYS.readLater],
    ];
    for (const [catId, storageKey] of v7Pairs) {
      if (categories[catId] && Object.prototype.hasOwnProperty.call(payload, catId) && payload[catId] !== undefined) {
        v7Set[storageKey] = payload[catId];
        appliedCategories.push(catId);
      }
    }
    if (Object.keys(v7Set).length) {
      await rawSet(v7Set);
    }
  } finally {
    // Keep guard slightly past microtask so chrome.storage.onChanged echo is ignored
    setTimeout(() => { isApplyingRemote = false; }, 1200);
  }

  emitSyncEvent({ type: 'applied', appliedCategories, updatedAt: snapshot.updatedAt });
  return { appliedCategories };
}

export async function rollbackFromBackup() {
  const data = await rawGet(SYNC_BACKUP_KEY);
  const backup = data[SYNC_BACKUP_KEY];
  if (!backup || typeof backup !== 'object' || !backup.createdAt) {
    throw new Error('Локальный бэкап для отката не найден.');
  }

  isApplyingRemote = true;
  clearAutoSyncTimer();
  try {
    if (backup.state) {
      await saveState(backup.state, { immediate: true });
    }
    const toSet = {};
    const toRemove = [];
    if (backup.uiScale !== null && backup.uiScale !== undefined) {
      toSet[STORAGE_KEYS.uiScale] = backup.uiScale;
    }
    const v7 = backup.v7 || {};
    const pairs = [
      ['boosts', STORAGE_KEYS.boosts],
      ['blocker', STORAGE_KEYS.blocker],
      ['liveSidebar', STORAGE_KEYS.liveSidebar],
      ['readLater', STORAGE_KEYS.readLater],
    ];
    for (const [field, storageKey] of pairs) {
      if (v7[field] !== null && v7[field] !== undefined) {
        toSet[storageKey] = v7[field];
      } else {
        toRemove.push(storageKey);
      }
    }
    if (Object.keys(toSet).length) await rawSet(toSet);
    if (toRemove.length) await rawRemove(toRemove);
  } finally {
    setTimeout(() => { isApplyingRemote = false; }, 1200);
  }

  const cfg = await saveSyncConfig({
    lastSyncAt: new Date().toISOString(),
    lastSyncAction: 'rollback',
    lastError: null,
  });
  emitSyncEvent({ type: 'rollback', config: cfg, restoredFrom: backup.createdAt });
  return { restoredFrom: backup.createdAt };
}

// ---------- GitHub Gist REST API Client ----------

async function githubFetch(pathOrUrl, token, { method = 'GET', body = null } = {}) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    throw new Error('Не указан GitHub Personal Access Token.');
  }
  const url = pathOrUrl.startsWith('http') ? pathOrUrl : `${GITHUB_API_BASE}${pathOrUrl}`;
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${cleanToken}`,
    'X-GitHub-Api-Version': GITHUB_API_VERSION,
  };
  const opts = { method, headers, cache: 'no-store' };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  let res;
  try {
    res = await fetch(url, opts);
  } catch (err) {
    throw new Error('Нет соединения с api.github.com. Проверь интернет или VPN.');
  }

  if (res.status === 401) {
    throw new Error('Токен отклонён GitHub (401). Проверь, не истёк ли срок действия токена.');
  }
  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new Error('Превышен лимит запросов GitHub API (403). Попробуй через пару минут.');
    }
    throw new Error('Недостаточно прав у токена (403). Нужен токен с правом «gist».');
  }
  if (res.status === 404) {
    const err = new Error('Секретный Gist не найден (404). Возможно, он был удалён на GitHub.');
    err.status = 404;
    throw err;
  }
  if (!res.ok) {
    let msg = `Ошибка GitHub API (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson && errJson.message) msg = `${msg}: ${errJson.message}`;
    } catch (_) { /* ignore */ }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  const scopesHeader = res.headers.get('x-oauth-scopes') || '';
  const data = await res.json();
  return { data, scopesHeader };
}

export async function findExistingSyncGist(token) {
  let detectedUser = '';
  for (let page = 1; page <= 3; page++) {
    const { data: gists, scopesHeader } = await githubFetch(`/gists?per_page=100&page=${page}`, token);
    if (scopesHeader && !scopesHeader.split(',').map((s) => s.trim()).includes('gist')) {
      throw new Error('У токена отсутствует право «gist». Создай токен с галочкой gist.');
    }
    if (!Array.isArray(gists) || !gists.length) break;
    if (!detectedUser && gists[0]?.owner?.login) {
      detectedUser = gists[0].owner.login;
    }
    const found = gists.find((g) => (
      (g.files && Object.prototype.hasOwnProperty.call(g.files, GIST_FILENAME))
      || (typeof g.description === 'string' && g.description.includes('Home Desk Sync'))
    ));
    if (found) {
      return {
        gist: found,
        githubUser: found.owner?.login || detectedUser,
      };
    }
    if (gists.length < 100) break;
  }
  return { gist: null, githubUser: detectedUser };
}

async function createSecretSyncGist(token, jsonContent) {
  const { data } = await githubFetch('/gists', token, {
    method: 'POST',
    body: {
      description: GIST_DESCRIPTION,
      public: false,
      files: {
        [GIST_FILENAME]: {
          content: jsonContent,
        },
      },
    },
  });
  return data;
}

async function updateSyncGist(token, gistId, jsonContent) {
  const { data } = await githubFetch(`/gists/${encodeURIComponent(gistId)}`, token, {
    method: 'PATCH',
    body: {
      description: GIST_DESCRIPTION,
      files: {
        [GIST_FILENAME]: {
          content: jsonContent,
        },
      },
    },
  });
  return data;
}

async function fetchSyncGistContent(token, gistId) {
  const { data: gist } = await githubFetch(`/gists/${encodeURIComponent(gistId)}`, token);
  const fileObj = gist.files && gist.files[GIST_FILENAME];
  if (!fileObj) {
    throw new Error(`В Gist отсутствует файл ${GIST_FILENAME}.`);
  }
  let rawText = fileObj.content;
  if (fileObj.truncated && fileObj.raw_url) {
    const rawRes = await fetch(fileObj.raw_url, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!rawRes.ok) throw new Error(`Не удалось загрузить полный файл Gist (${rawRes.status}).`);
    rawText = await rawRes.text();
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (_) {
    throw new Error(`Файл ${GIST_FILENAME} содержит некорректный JSON.`);
  }
  return {
    gist,
    snapshot: validateRemoteSnapshot(parsed),
    bytes: new TextEncoder().encode(rawText).length,
  };
}

// ---------- High-Level Sync Operations ----------

export async function connectWithToken(rawToken, { preferredGistId = '' } = {}) {
  const token = String(rawToken || '').trim();
  if (!token) {
    throw new Error('Вставь GitHub Personal Access Token.');
  }

  emitSyncEvent({ type: 'busy', action: 'connect' });
  try {
    let targetGist = null;
    let githubUser = '';
    let created = false;

    const cleanPrefId = String(preferredGistId || '').trim();
    if (cleanPrefId) {
      const { data } = await githubFetch(`/gists/${encodeURIComponent(cleanPrefId)}`, token);
      targetGist = data;
      githubUser = data.owner?.login || '';
    } else {
      const search = await findExistingSyncGist(token);
      targetGist = search.gist;
      githubUser = search.githubUser;
    }

    let snapshotBytes = 0;
    if (!targetGist) {
      const built = await buildSnapshot();
      targetGist = await createSecretSyncGist(token, built.json);
      githubUser = targetGist.owner?.login || githubUser;
      snapshotBytes = built.bytes;
      created = true;
    } else {
      const fileMeta = targetGist.files && targetGist.files[GIST_FILENAME];
      snapshotBytes = Number(fileMeta?.size) || 0;
    }

    const nextCfg = await saveSyncConfig({
      token,
      gistId: targetGist.id,
      gistUrl: targetGist.html_url || `https://gist.github.com/${targetGist.id}`,
      githubUser: githubUser || 'GitHub',
      lastSyncAt: created ? new Date().toISOString() : (await loadSyncConfig()).lastSyncAt,
      lastSyncAction: created ? 'push' : (await loadSyncConfig()).lastSyncAction,
      lastSnapshotBytes: snapshotBytes,
      lastError: null,
    });

    emitSyncEvent({ type: 'connected', created, config: nextCfg });
    return {
      connected: true,
      created,
      gistId: nextCfg.gistId,
      gistUrl: nextCfg.gistUrl,
      githubUser: nextCfg.githubUser,
      config: nextCfg,
    };
  } catch (err) {
    await saveSyncConfig({ lastError: err.message || String(err) });
    emitSyncEvent({ type: 'error', action: 'connect', error: err.message || String(err) });
    throw err;
  }
}

export async function pushSnapshot({ reason = 'manual', categoriesOverride = null } = {}) {
  const cfg = await loadSyncConfig();
  if (!cfg.token) {
    throw new Error('Сначала подключи GitHub токен.');
  }

  clearAutoSyncTimer();
  emitSyncEvent({ type: 'busy', action: 'push', reason });

  try {
    const built = await buildSnapshot(categoriesOverride || cfg.categories);
    let gist;
    if (cfg.gistId) {
      try {
        gist = await updateSyncGist(cfg.token, cfg.gistId, built.json);
      } catch (err) {
        if (err.status === 404) {
          gist = await createSecretSyncGist(cfg.token, built.json);
        } else {
          throw err;
        }
      }
    } else {
      const search = await findExistingSyncGist(cfg.token);
      if (search.gist) {
        gist = await updateSyncGist(cfg.token, search.gist.id, built.json);
      } else {
        gist = await createSecretSyncGist(cfg.token, built.json);
      }
    }

    const nextCfg = await saveSyncConfig({
      gistId: gist.id,
      gistUrl: gist.html_url || cfg.gistUrl,
      githubUser: gist.owner?.login || cfg.githubUser,
      lastSyncAt: new Date().toISOString(),
      lastSyncAction: 'push',
      lastSnapshotBytes: built.bytes,
      lastError: null,
    });

    emitSyncEvent({ type: 'pushed', reason, bytes: built.bytes, stats: built.stats, config: nextCfg });
    return {
      ok: true,
      bytes: built.bytes,
      gistId: nextCfg.gistId,
      stats: built.stats,
      config: nextCfg,
    };
  } catch (err) {
    await saveSyncConfig({ lastError: err.message || String(err) });
    emitSyncEvent({ type: 'error', action: 'push', error: err.message || String(err) });
    throw err;
  }
}

export async function pullSnapshot({ categoriesOverride = null } = {}) {
  const cfg = await loadSyncConfig();
  if (!cfg.token || !cfg.gistId) {
    throw new Error('Сначала подключи GitHub токен и Gist.');
  }

  clearAutoSyncTimer();
  emitSyncEvent({ type: 'busy', action: 'pull' });

  try {
    const { gist, snapshot, bytes } = await fetchSyncGistContent(cfg.token, cfg.gistId);

    // Mandatory safety net: save local rollback snapshot BEFORE overwriting anything
    const backupInfo = await saveLocalBackup('pre-pull');

    const { appliedCategories } = await applySnapshot(snapshot, categoriesOverride || cfg.categories);

    const nextCfg = await saveSyncConfig({
      gistUrl: gist.html_url || cfg.gistUrl,
      githubUser: gist.owner?.login || cfg.githubUser,
      lastSyncAt: new Date().toISOString(),
      lastSyncAction: 'pull',
      lastSnapshotBytes: bytes,
      lastError: null,
    });

    emitSyncEvent({
      type: 'pulled',
      bytes,
      appliedCategories,
      backupInfo,
      config: nextCfg,
    });

    return {
      ok: true,
      bytes,
      appliedCategories,
      backupInfo,
      remoteUpdatedAt: snapshot.updatedAt,
      config: nextCfg,
    };
  } catch (err) {
    await saveSyncConfig({ lastError: err.message || String(err) });
    emitSyncEvent({ type: 'error', action: 'pull', error: err.message || String(err) });
    throw err;
  }
}

// ---------- Auto-Sync with 15-Second Debounce ----------

const WATCHED_STORAGE_KEYS = new Set([
  STORAGE_KEYS.state,
  STORAGE_KEYS.uiScale,
  STORAGE_KEYS.boosts,
  STORAGE_KEYS.blocker,
  STORAGE_KEYS.liveSidebar,
  STORAGE_KEYS.readLater,
]);

let autoSyncTimer = 0;
let autoSyncScheduledAt = 0;
let autoSyncInitialized = false;

export function clearAutoSyncTimer() {
  if (autoSyncTimer) {
    clearTimeout(autoSyncTimer);
    autoSyncTimer = 0;
    autoSyncScheduledAt = 0;
  }
}

export function getAutoSyncPending() {
  if (!autoSyncTimer || !autoSyncScheduledAt) return null;
  const remainingMs = Math.max(0, autoSyncScheduledAt - Date.now());
  return { scheduledAt: autoSyncScheduledAt, remainingMs };
}

async function scheduleAutoPush() {
  if (isApplyingRemote) return;
  const cfg = await loadSyncConfig();
  if (!cfg.autoSync || !cfg.token || !cfg.gistId) return;

  clearAutoSyncTimer();
  autoSyncScheduledAt = Date.now() + AUTO_SYNC_DEBOUNCE_MS;
  emitSyncEvent({ type: 'autosync-scheduled', scheduledAt: autoSyncScheduledAt });

  autoSyncTimer = setTimeout(async () => {
    autoSyncTimer = 0;
    autoSyncScheduledAt = 0;
    try {
      const latestCfg = await loadSyncConfig();
      if (!latestCfg.autoSync || !latestCfg.token || !latestCfg.gistId || isApplyingRemote) return;
      await pushSnapshot({ reason: 'auto' });
    } catch (_) {
      // Error already persisted in config.lastError and emitted via event bus
    }
  }, AUTO_SYNC_DEBOUNCE_MS);
}

export function initAutoSync() {
  if (autoSyncInitialized) return;
  autoSyncInitialized = true;

  if (hasChromeStorage() && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || isApplyingRemote) return;
      const touched = Object.keys(changes).some((k) => WATCHED_STORAGE_KEYS.has(k));
      if (touched) scheduleAutoPush();
    });
  } else if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (isApplyingRemote) return;
      if (e.key && WATCHED_STORAGE_KEYS.has(e.key)) scheduleAutoPush();
    });
  }
}
