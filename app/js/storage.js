// Storage: chrome.storage.local with chunked writes + debounced save + localStorage fallback.
const CHUNK = 60000;
const KEY_STATE = 'nt:state';
const KEY_CHUNK = (i) => `nt:c${i}`;
const SAVE_DEBOUNCE_MS = 320;

const hasChromeStorage = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

let lastKnownChunks = -1;
let debounceTimer = 0;
let pendingState = null;
let pendingResolvers = [];

export async function loadState() {
  if (!hasChromeStorage()) {
    try {
      const raw = localStorage.getItem(KEY_STATE);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }
  const head = await chrome.storage.local.get(KEY_STATE);
  const meta = head[KEY_STATE];
  if (!meta || typeof meta !== 'object') return null;
  const count = Math.max(0, Number(meta.chunks) || 0);
  lastKnownChunks = count;
  const keys = Array.from({ length: count }, (_, i) => KEY_CHUNK(i));
  const parts = keys.length ? await chrome.storage.local.get(keys) : {};
  const json = count > 0
    ? Array.from({ length: count }, (_, i) => parts[KEY_CHUNK(i)] || '').join('')
    : String(meta.inline || '');
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch (_) {
    return null;
  }
}

async function writeStateImmediate(state) {
  const json = JSON.stringify(state);
  if (!hasChromeStorage()) {
    try { localStorage.setItem(KEY_STATE, json); } catch (_) { /* ignore */ }
    return;
  }
  const removeStaleChunks = async (nextChunks) => {
    const prev = lastKnownChunks;
    lastKnownChunks = nextChunks;
    const staleCount = prev < 0 ? 16 : Math.max(0, prev - nextChunks);
    if (staleCount > 0) {
      await chrome.storage.local.remove(Array.from({ length: staleCount }, (_, i) => KEY_CHUNK(nextChunks + i)));
    }
  };
  if (json.length < CHUNK) {
    await chrome.storage.local.set({ [KEY_STATE]: { chunks: 0, inline: json } });
    await removeStaleChunks(0);
    return;
  }
  const chunks = Math.ceil(json.length / CHUNK);
  const set = { [KEY_STATE]: { chunks } };
  for (let i = 0; i < chunks; i++) set[KEY_CHUNK(i)] = json.slice(i * CHUNK, (i + 1) * CHUNK);
  await chrome.storage.local.set(set);
  await removeStaleChunks(chunks);
}

export async function flushSaveState() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = 0;
  }
  if (!pendingState) return;
  const snap = pendingState;
  const resolvers = pendingResolvers;
  pendingState = null;
  pendingResolvers = [];
  try {
    await writeStateImmediate(snap);
  } finally {
    for (const resolve of resolvers) resolve();
  }
}

export function saveState(state, opts = {}) {
  if (opts && opts.immediate === true) {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
      debounceTimer = 0;
    }
    pendingState = null;
    const resolvers = pendingResolvers;
    pendingResolvers = [];
    return writeStateImmediate(state).finally(() => {
      for (const resolve of resolvers) resolve();
    });
  }
  pendingState = state;
  if (debounceTimer) clearTimeout(debounceTimer);
  return new Promise((resolve) => {
    pendingResolvers.push(resolve);
    debounceTimer = setTimeout(() => {
      void flushSaveState();
    }, SAVE_DEBOUNCE_MS);
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('pagehide', () => { void flushSaveState(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushSaveState();
  });
}
