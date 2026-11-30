// Storage: chrome.storage.local with chunked writes + localStorage fallback for local preview.
const CHUNK = 60000;
const KEY_STATE = 'nt:state';
const KEY_CHUNK = (i) => `nt:c${i}`;

const hasChromeStorage = () => typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;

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

export async function saveState(state) {
  const json = JSON.stringify(state);
  if (!hasChromeStorage()) {
    try { localStorage.setItem(KEY_STATE, json); } catch (_) { /* ignore */ }
    return;
  }
  if (json.length < CHUNK) {
    await chrome.storage.local.set({ [KEY_STATE]: { chunks: 0, inline: json } });
    await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => KEY_CHUNK(i)));
    return;
  }
  const chunks = Math.ceil(json.length / CHUNK);
  const set = { [KEY_STATE]: { chunks } };
  for (let i = 0; i < chunks; i++) set[KEY_CHUNK(i)] = json.slice(i * CHUNK, (i + 1) * CHUNK);
  await chrome.storage.local.set(set);
  await chrome.storage.local.remove(Array.from({ length: 64 }, (_, i) => KEY_CHUNK(chunks + i)));
}
