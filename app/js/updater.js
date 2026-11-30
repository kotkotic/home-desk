// =========================================================================
// GitHub Releases Update Checker (v5.12.0)
// - Checks public GitHub Releases API (/repos/{owner}/{repo}/releases/latest)
// - Compares SemVer against chrome.runtime.getManifest().version
// - Caches result in chrome.storage.local (12h TTL) to stay well within rate limits
// - Zero remote code execution (MV3 compliant): downloads .zip + safe reload guide
// =========================================================================

// Впиши сюда свой репозиторий в формате "username/repo", когда создашь его на GitHub.
// Пользователь также может указать или сменить его прямо в Настройках → Обновления.
export const DEFAULT_GITHUB_REPO = 'kotkotic/home-desk';

const STORAGE_KEY = 'nt:updater_v1';
const AUTO_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000; // 12 hours
const FETCH_TIMEOUT_MS = 10000;

const hasChromeStorage = () => (
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
);

export function getCurrentVersion() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
      const v = chrome.runtime.getManifest()?.version;
      if (v) return String(v).trim();
    }
  } catch (_) {
    // ignore in local preview
  }
  return '5.17.0';
}

export function getManifestRepo() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
      const m = chrome.runtime.getManifest();
      const parsed = parseRepoSlug(m?.homepage_url || '');
      if (parsed) return parsed;
    }
  } catch (_) {
    // ignore
  }
  return '';
}

export function parseRepoSlug(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const cleaned = s
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/').filter(Boolean);
  if (parts.length < 2) return '';
  const owner = parts[0];
  const repo = parts[1];
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(repo)) return '';
  return `${owner}/${repo}`;
}

export function normalizeVersion(raw) {
  return String(raw || '').trim().replace(/^v/i, '');
}

/**
 * Compares two SemVer strings (e.g. "5.12.0" vs "5.11.0", supports prerelease suffix).
 * Returns 1 if a > b, -1 if a < b, 0 if equal.
 */
export function compareSemver(a, b) {
  const cleanA = normalizeVersion(a);
  const cleanB = normalizeVersion(b);
  if (!cleanA && !cleanB) return 0;
  if (!cleanA) return -1;
  if (!cleanB) return 1;

  const [coreA, preA = ''] = cleanA.split('-', 2);
  const [coreB, preB = ''] = cleanB.split('-', 2);
  const numsA = coreA.split('.').map((n) => parseInt(n, 10) || 0);
  const numsB = coreB.split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(numsA.length, numsB.length, 3);

  for (let i = 0; i < len; i += 1) {
    const x = numsA[i] || 0;
    const y = numsB[i] || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }

  // Stable release > prerelease of same core version
  if (!preA && preB) return 1;
  if (preA && !preB) return -1;
  if (preA !== preB) return preA > preB ? 1 : -1;
  return 0;
}

export function formatReleaseSize(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '';
  if (n < 1024) return `${n} Б`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} КБ`;
  return `${(n / (1024 * 1024)).toFixed(2)} МБ`;
}

export function formatRelativeCheckTime(ts) {
  if (!ts) return 'ещё не проверялось';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return 'только что';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} мин. назад`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} ч. назад`;
  const d = new Date(ts);
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function formatReleaseDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (_) {
    return '';
  }
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/**
 * Safely renders a concise subset of GitHub Release Markdown (headings, lists, bold, inline code).
 */
export function renderReleaseNotesHtml(markdown) {
  const text = String(markdown || '').trim();
  if (!text) return '<p class="upd-notes-empty">Описание изменений не указано.</p>';

  const lines = text.replace(/\r\n/g, '\n').split('\n').slice(0, 40);
  const out = [];
  let inList = false;

  const formatInline = (raw) => escapeHtml(raw)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    const hMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (hMatch) {
      closeList();
      out.push(`<div class="upd-notes-h">${formatInline(hMatch[1])}</div>`);
      continue;
    }
    const liMatch = line.match(/^[-*•]\s+(.+)$/);
    if (liMatch) {
      if (!inList) {
        out.push('<ul class="upd-notes-list">');
        inList = true;
      }
      out.push(`<li>${formatInline(liMatch[1])}</li>`);
      continue;
    }
    closeList();
    out.push(`<p class="upd-notes-p">${formatInline(line)}</p>`);
  }
  closeList();
  return out.join('');
}

const DEFAULT_DATA = {
  repo: '',
  autoCheck: true,
  lastCheckedAt: 0,
  lastResult: null,
};

export async function loadUpdaterData() {
  let raw = null;
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      raw = res?.[STORAGE_KEY] || null;
    } catch (_) {
      raw = null;
    }
  } else {
    try {
      const str = localStorage.getItem(STORAGE_KEY);
      raw = str ? JSON.parse(str) : null;
    } catch (_) {
      raw = null;
    }
  }

  const merged = {
    ...DEFAULT_DATA,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
  merged.repo = parseRepoSlug(merged.repo) || parseRepoSlug(DEFAULT_GITHUB_REPO) || getManifestRepo() || '';
  merged.autoCheck = merged.autoCheck !== false;
  merged.lastCheckedAt = Number(merged.lastCheckedAt) || 0;

  // Re-evaluate hasUpdate against the currently installed version (important right after reload!)
  if (merged.lastResult && merged.lastResult.latestVersion) {
    const current = getCurrentVersion();
    merged.lastResult = {
      ...merged.lastResult,
      currentVersion: current,
      hasUpdate: compareSemver(merged.lastResult.latestVersion, current) > 0,
    };
  }
  return merged;
}

export async function saveUpdaterData(patch) {
  const cur = await loadUpdaterData();
  const next = {
    ...cur,
    ...patch,
  };
  if (patch && Object.prototype.hasOwnProperty.call(patch, 'repo')) {
    next.repo = parseRepoSlug(patch.repo);
  }
  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [STORAGE_KEY]: next });
    } catch (_) {
      // ignore
    }
  } else {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {
      // ignore
    }
  }
  return next;
}

async function fetchJsonWithTimeout(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      cache: 'no-store',
      signal: ctrl.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function pickZipAsset(assets) {
  if (!Array.isArray(assets) || !assets.length) return null;
  const preferred = assets.find((a) => (
    a && typeof a.name === 'string' && /\.zip$/i.test(a.name) && a.browser_download_url
  ));
  return preferred || null;
}

function pickBatAsset(assets) {
  if (!Array.isArray(assets) || !assets.length) return null;
  return assets.find((a) => (
    a && typeof a.name === 'string' && /\.(bat|cmd|ps1)$/i.test(a.name) && a.browser_download_url
  )) || null;
}

/**
 * Checks GitHub Releases for a newer version.
 * @param {object} [opts]
 * @param {boolean} [opts.force=false] Ignore 12h cache TTL
 * @param {string} [opts.repoOverride] Optional repo slug override
 */
export async function checkForUpdates({ force = false, repoOverride = '' } = {}) {
  const data = await loadUpdaterData();
  const repo = parseRepoSlug(repoOverride) || data.repo;
  const currentVersion = getCurrentVersion();

  if (!repo) {
    return {
      status: 'unconfigured',
      currentVersion,
      hasUpdate: false,
      message: 'Укажи GitHub-репозиторий (например, user/home-desk), чтобы включить проверку обновлений.',
      data,
    };
  }

  if (!force && data.lastResult && data.lastResult.repo === repo && (Date.now() - data.lastCheckedAt) < AUTO_CHECK_INTERVAL_MS) {
    return {
      status: data.lastResult.hasUpdate ? 'update-available' : 'up-to-date',
      cached: true,
      ...data.lastResult,
      data,
    };
  }

  try {
    let res = await fetchJsonWithTimeout(`https://api.github.com/repos/${repo}/releases/latest`);

    // If no "latest" release exists (e.g., only prerelease or no releases yet), inspect /releases list
    if (res.status === 404) {
      const listRes = await fetchJsonWithTimeout(`https://api.github.com/repos/${repo}/releases?per_page=1`);
      if (listRes.status === 404) {
        return {
          status: 'error',
          currentVersion,
          hasUpdate: false,
          repo,
          message: `Репозиторий «${repo}» не найден или он приватный (404).`,
          data,
        };
      }
      if (listRes.ok) {
        const list = await listRes.json();
        if (!Array.isArray(list) || list.length === 0) {
          return {
            status: 'no-releases',
            currentVersion,
            hasUpdate: false,
            repo,
            htmlUrl: `https://github.com/${repo}/releases`,
            message: 'В репозитории пока нет опубликованных релизов.',
            data,
          };
        }
        // Use first available release (even prerelease)
        res = { ok: true, status: 200, json: async () => list[0] };
      } else {
        res = listRes;
      }
    }

    if (res.status === 403) {
      const remaining = res.headers?.get?.('x-ratelimit-remaining');
      const msg = remaining === '0'
        ? 'Превышен лимит запросов GitHub API (60/час). Попробуй чуть позже.'
        : 'GitHub API временно отклонил запрос (403).';
      return { status: 'error', currentVersion, hasUpdate: false, repo, message: msg, data };
    }

    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        hasUpdate: false,
        repo,
        message: `Ошибка GitHub API (HTTP ${res.status}).`,
        data,
      };
    }

    const rel = await res.json();
    const tagName = String(rel?.tag_name || '').trim();
    const latestVersion = normalizeVersion(tagName || rel?.name || '');
    if (!latestVersion) {
      return {
        status: 'error',
        currentVersion,
        hasUpdate: false,
        repo,
        message: 'Не удалось определить номер версии из последнего релиза.',
        data,
      };
    }

    const zipAsset = pickZipAsset(rel?.assets);
    const batAsset = pickBatAsset(rel?.assets);
    const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

    const result = {
      repo,
      currentVersion,
      latestVersion,
      tagName: tagName || `v${latestVersion}`,
      releaseName: String(rel?.name || tagName || `v${latestVersion}`).trim(),
      publishedAt: rel?.published_at || '',
      body: String(rel?.body || '').trim(),
      htmlUrl: rel?.html_url || `https://github.com/${repo}/releases/latest`,
      downloadUrl: zipAsset?.browser_download_url || rel?.zipball_url || `https://github.com/${repo}/releases/latest`,
      assetName: zipAsset?.name || `${repo.split('/')[1]}-${tagName || latestVersion}.zip`,
      assetSize: Number(zipAsset?.size) || 0,
      isDirectAsset: Boolean(zipAsset),
      batUrl: batAsset?.browser_download_url || '',
      prerelease: Boolean(rel?.prerelease),
      hasUpdate,
      checkedAt: Date.now(),
    };

    const saved = await saveUpdaterData({
      repo,
      lastCheckedAt: result.checkedAt,
      lastResult: result,
    });

    return {
      status: hasUpdate ? 'update-available' : 'up-to-date',
      cached: false,
      ...result,
      data: saved,
    };
  } catch (err) {
    const isAbort = err && err.name === 'AbortError';
    return {
      status: 'error',
      currentVersion,
      hasUpdate: false,
      repo,
      message: isAbort
        ? 'Таймаут подключения к GitHub. Проверь интернет или VPN.'
        : 'Не удалось связаться с GitHub. Проверь подключение к сети.',
      data,
    };
  }
}

export function openExtensionsPage() {
  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.create === 'function') {
    chrome.tabs.create({ url: 'chrome://extensions' });
    return true;
  }
  return false;
}

export function triggerArchiveDownload(url, filename) {
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  if (filename) a.download = filename;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 200);
}

export const NATIVE_HOST_NAME = 'com.homedesk.updater';

function sendNativeMessageWithTimeout(payload, timeoutMs = 10000) {
  return new Promise((resolve) => {
    if (
      typeof chrome === 'undefined'
      || !chrome.runtime
      || typeof chrome.runtime.sendNativeMessage !== 'function'
    ) {
      resolve({ ok: false, unavailable: true, error: 'Native Messaging недоступен в этой среде.' });
      return;
    }

    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };

    const timer = setTimeout(() => {
      finish({ ok: false, timeout: true, error: 'Превышено время ожидания ответа от скрипта обновления.' });
    }, timeoutMs);

    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload, (response) => {
        const lastErr = chrome.runtime?.lastError?.message;
        if (lastErr) {
          finish({ ok: false, notInstalled: true, error: lastErr });
          return;
        }
        if (!response || typeof response !== 'object') {
          finish({ ok: false, error: 'Скрипт обновления вернул пустой ответ.' });
          return;
        }
        finish(response);
      });
    } catch (err) {
      finish({ ok: false, error: err?.message || 'Ошибка вызова Native Messaging.' });
    }
  });
}

export async function pingNativeUpdater() {
  const res = await sendNativeMessageWithTimeout({ action: 'ping' }, 4000);
  if (res && res.ok) {
    return {
      connected: true,
      hostVersion: res.hostVersion || '1.0.0',
      installDir: res.installDir || '',
    };
  }
  return {
    connected: false,
    error: res?.error || '',
  };
}

export async function runNativeUpdate({ repo = '', downloadUrl = '', tagName = '' } = {}) {
  const res = await sendNativeMessageWithTimeout({
    action: 'update',
    repo,
    downloadUrl,
    tagName,
  }, 90000);
  if (res && res.ok) {
    return {
      ok: true,
      version: res.version || '',
      tagName: res.tagName || tagName || '',
      installDir: res.installDir || '',
    };
  }
  return {
    ok: false,
    error: res?.error || 'Не удалось выполнить автообновление.',
  };
}

export function reloadExtension() {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.reload === 'function') {
      chrome.runtime.reload();
      return true;
    }
  } catch (_) {
    // ignore
  }
  return false;
}
