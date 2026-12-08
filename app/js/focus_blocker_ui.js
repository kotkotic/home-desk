// ============================================================================
// Home Desk v7 — Focus Site Blocker UI (Embedded in Focus Mode / zen_mode.js)
// Storage key: `hd:v7:blocker` via chrome.storage.local + background DNR sync.
// Strictly follows Home Desk semantic theme tokens, concentric radii, and
// calm tactile interactions (zero hardcoded dark-mode rgba leaks).
// ============================================================================

const BLOCKER_KEY = 'hd:v7:blocker';
const POMO_KEY = 'nt:pomo_live';
const STYLE_ID = 'hd-focus-blocker-styles';

export const BLOCKER_CATEGORIES = Object.freeze([
  {
    id: 'video',
    label: 'Видео и стримы',
    domains: ['youtube.com', 'twitch.tv', 'tiktok.com', 'kick.com'],
  },
  {
    id: 'social',
    label: 'Соцсети',
    domains: ['vk.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com', 'threads.net'],
  },
  {
    id: 'messengers',
    label: 'Мессенджеры и развлечения',
    domains: ['web.telegram.org', 'discord.com', 'pikabu.ru', 'dtf.ru'],
  },
]);

const ALL_PRESETS = BLOCKER_CATEGORIES.flatMap((c) => c.domains);

const SHIELD_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 1.8 13.2 3.8v4c0 3.2-2.2 5.4-5.2 6.4-3-1-5.2-3.2-5.2-6.4v-4L8 1.8Z"/><path d="M5.7 8.1 7.3 9.7 10.6 6.4"/></svg>';
const CHEVRON_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 6.2 3.5 3.6 3.5-3.6"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4 6.4 11.6 12.8 4.8"/></svg>';
const PLUS_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>';
const CLOSE_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
const CLOCK_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5.6"/><path d="M8 5.2V8l2 1.2"/></svg>';

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

export function normalizeDomain(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  s = s.split(/[/?#]/)[0];
  s = s.replace(/^[^@]*@/, '');
  s = s.replace(/:\d+$/, '');
  s = s.replace(/^www\./, '');
  s = s.replace(/^\.+|\.+$/g, '');
  if (!s || s.length > 253) return '';
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s)) return '';
  return s;
}

function defaultConfig() {
  return {
    enabled: false,
    bindToTimer: true,
    enabledDomains: [...ALL_PRESETS],
    customDomains: [],
    tempAllow: {},
    stats: { date: '', blockedToday: 0 },
  };
}

function normalizeConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;
  const customSet = new Set(
    (Array.isArray(raw.customDomains) ? raw.customDomains : [])
      .map(normalizeDomain)
      .filter((d) => d && !ALL_PRESETS.includes(d))
  );
  const customDomains = Array.from(customSet);
  const pool = new Set([...ALL_PRESETS, ...customDomains]);
  const enabledDomains = Array.isArray(raw.enabledDomains)
    ? Array.from(new Set(raw.enabledDomains.map(normalizeDomain).filter((d) => d && pool.has(d))))
    : [...ALL_PRESETS];
  const now = Date.now();
  const tempAllow = {};
  if (raw.tempAllow && typeof raw.tempAllow === 'object') {
    for (const [k, v] of Object.entries(raw.tempAllow)) {
      const d = normalizeDomain(k);
      const exp = Number(v);
      if (d && Number.isFinite(exp) && exp > now) tempAllow[d] = exp;
    }
  }
  return {
    enabled: Boolean(raw.enabled),
    bindToTimer: raw.bindToTimer !== false,
    enabledDomains,
    customDomains,
    tempAllow,
    stats: raw.stats && typeof raw.stats === 'object' ? raw.stats : base.stats,
  };
}

function injectStylesOnce() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .hd-fb-card {
      --fb-ease: cubic-bezier(0.23, 1, 0.32, 1);
      width: min(520px, 100%);
      margin-top: 4px;
      border-radius: var(--radius-card, 20px);
      background: var(--card);
      border: 1px solid var(--card-border);
      box-shadow: var(--card-shadow);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      text-align: left;
      overflow: hidden;
      transition: border-color 160ms ease;
    }
    .hd-fb-card.is-blocking {
      border-color: color-mix(in srgb, var(--accent) 42%, var(--card-border));
    }

    .hd-fb-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 11px 14px;
    }
    .hd-fb-title-btn {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 9px;
      background: transparent;
      border: none;
      padding: 2px 4px;
      margin: -2px -4px;
      border-radius: 10px;
      color: var(--ink);
      cursor: pointer;
      text-align: left;
      transition: background-color 140ms ease;
    }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-title-btn:hover { background: var(--surface-hover); }
    }
    .hd-fb-title-btn:focus-visible {
      outline: 2px solid var(--focus-ring, var(--accent));
      outline-offset: 2px;
    }

    .hd-fb-ico {
      width: 28px;
      height: 28px;
      border-radius: 9px;
      display: grid;
      place-items: center;
      flex-shrink: 0;
      background: var(--well);
      border: 1px solid var(--border-subtle);
      color: var(--ink-secondary);
      transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease;
    }
    .hd-fb-ico svg { width: 15px; height: 15px; }
    .hd-fb-card.is-blocking .hd-fb-ico {
      background: var(--accent-soft, color-mix(in srgb, var(--accent) 16%, transparent));
      border-color: color-mix(in srgb, var(--accent) 38%, transparent);
      color: var(--accent);
    }

    .hd-fb-titles {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 1px;
    }
    .hd-fb-name-row {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }
    .hd-fb-name {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hd-fb-count {
      font-family: var(--mono);
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--ink-secondary);
      padding: 1px 6px;
      border-radius: 7px;
      background: var(--well);
      border: 1px solid var(--border-subtle);
      flex-shrink: 0;
    }
    .hd-fb-sub {
      font-size: 11.5px;
      color: var(--ink-muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hd-fb-card.is-blocking .hd-fb-sub {
      color: var(--ink-secondary);
    }

    .hd-fb-head-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    /* Clean switch: transparent label, pill track + thumb */
    .hd-fb-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      cursor: pointer;
      border: none;
      background: transparent;
      padding: 0;
    }
    .hd-fb-switch input {
      position: absolute;
      opacity: 0;
      width: 1px;
      height: 1px;
      pointer-events: none;
    }
    .hd-fb-track {
      width: 38px;
      height: 22px;
      border-radius: 999px;
      background: var(--well);
      border: 1px solid var(--border-strong);
      box-shadow: var(--well-shadow);
      display: flex;
      align-items: center;
      padding: 2px;
      transition: background-color 160ms ease, border-color 160ms ease;
    }
    .hd-fb-thumb {
      width: 16px;
      height: 16px;
      border-radius: 999px;
      background: var(--surface-elev, var(--card));
      border: 1px solid var(--border);
      box-shadow: var(--clay-shadow-sm);
      transform: translateX(0);
      transition: transform 180ms var(--fb-ease), background-color 160ms ease;
    }
    .hd-fb-switch input:checked + .hd-fb-track {
      background: var(--accent);
      border-color: var(--accent);
      box-shadow: none;
    }
    .hd-fb-switch input:checked + .hd-fb-track .hd-fb-thumb {
      transform: translateX(16px);
      background: var(--accent-ink, #fff);
      border-color: transparent;
    }
    .hd-fb-switch input:focus-visible + .hd-fb-track {
      outline: 2px solid var(--focus-ring, var(--accent));
      outline-offset: 2px;
    }

    .hd-fb-expand-btn {
      width: 28px;
      height: 28px;
      border-radius: 9px;
      border: 1px solid var(--border-subtle);
      background: var(--well);
      color: var(--ink-secondary);
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
      transition: background-color 140ms ease, color 140ms ease, transform 160ms var(--fb-ease);
    }
    .hd-fb-expand-btn svg {
      width: 14px;
      height: 14px;
      transition: transform 180ms var(--fb-ease);
    }
    .hd-fb-card.is-open .hd-fb-expand-btn svg {
      transform: rotate(180deg);
    }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-expand-btn:hover { background: var(--surface-hover); color: var(--ink); }
    }
    .hd-fb-expand-btn:active { transform: scale(0.95); }
    .hd-fb-expand-btn:focus-visible {
      outline: 2px solid var(--focus-ring, var(--accent));
      outline-offset: 2px;
    }

    .hd-fb-body {
      border-top: 1px solid var(--border-subtle);
      padding: 12px 14px 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      max-height: 310px;
      overflow-y: auto;
      scrollbar-width: thin;
    }
    .hd-fb-body[hidden] { display: none; }

    .hd-fb-bind-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 10px;
      border-radius: var(--radius-control, 12px);
      background: var(--well);
      border: 1px solid var(--border-subtle);
    }
    .hd-fb-bind-text {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }
    .hd-fb-bind-title {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink);
    }
    .hd-fb-bind-desc {
      font-size: 11px;
      color: var(--ink-muted);
    }

    /* Active 5-minute passes strip */
    .hd-fb-passes {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .hd-fb-passes[hidden] { display: none; }
    .hd-fb-pass-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--warn, #8E5E12) 14%, var(--well));
      border: 1px solid color-mix(in srgb, var(--warn, #8E5E12) 32%, transparent);
      color: var(--ink);
      font-size: 11.5px;
      font-variant-numeric: tabular-nums;
    }
    .hd-fb-pass-chip svg { width: 12px; height: 12px; color: var(--warn, #8E5E12); flex-shrink: 0; }
    .hd-fb-pass-time {
      font-family: var(--mono);
      font-size: 11px;
      color: var(--ink-secondary);
    }
    .hd-fb-pass-revoke {
      background: transparent;
      border: none;
      color: var(--ink-muted);
      cursor: pointer;
      padding: 2px;
      border-radius: 5px;
      display: grid;
      place-items: center;
      transition: color 130ms ease, background-color 130ms ease;
    }
    .hd-fb-pass-revoke svg { width: 11px; height: 11px; color: currentColor; }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-pass-revoke:hover { color: var(--danger); background: var(--surface-hover); }
    }

    /* Categories */
    .hd-fb-cats {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .hd-fb-cat-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .hd-fb-cat-lbl {
      font-size: 11px;
      font-weight: 700;
      color: var(--ink-muted);
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .hd-fb-cat-all {
      font-size: 11px;
      font-weight: 600;
      color: var(--ink-secondary);
      background: transparent;
      border: none;
      padding: 2px 5px;
      border-radius: 6px;
      cursor: pointer;
      transition: color 130ms ease, background-color 130ms ease;
    }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-cat-all:hover { color: var(--ink); background: var(--surface-hover); }
    }

    .hd-fb-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .hd-fb-dom {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 9px 0 6px;
      border-radius: var(--radius-chip, 9px);
      border: 1px solid var(--border);
      background: var(--well);
      color: var(--ink-secondary);
      font-family: var(--mono);
      font-size: 11.5px;
      cursor: pointer;
      transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 140ms var(--fb-ease);
    }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-dom:hover { border-color: var(--border-strong); color: var(--ink); }
    }
    .hd-fb-dom:active { transform: scale(0.97); }
    .hd-fb-dom:focus-visible {
      outline: 2px solid var(--focus-ring, var(--accent));
      outline-offset: 2px;
    }
    .hd-fb-dom.is-on {
      background: var(--accent-soft, color-mix(in srgb, var(--accent) 16%, transparent));
      border-color: color-mix(in srgb, var(--accent) 44%, transparent);
      color: var(--ink);
    }
    .hd-fb-chk {
      width: 15px;
      height: 15px;
      border-radius: 5px;
      border: 1.5px solid var(--border-strong);
      background: var(--card);
      color: var(--accent-ink, #fff);
      display: grid;
      place-items: center;
      flex-shrink: 0;
      transition: background-color 140ms ease, border-color 140ms ease;
    }
    .hd-fb-chk svg { width: 10px; height: 10px; }
    .hd-fb-dom.is-on .hd-fb-chk {
      background: var(--accent);
      border-color: var(--accent);
    }

    .hd-fb-dom-del {
      margin-left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 5px;
      border: none;
      background: transparent;
      color: var(--ink-muted);
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
      transition: color 130ms ease, background-color 130ms ease;
    }
    .hd-fb-dom-del svg { width: 10px; height: 10px; }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-dom-del:hover { color: var(--danger); background: var(--surface-hover); }
    }

    /* Single-well custom domain input (no double-nested borders) */
    .hd-fb-add-well {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 4px 4px 4px 10px;
      border-radius: var(--radius-control, 12px);
      background: var(--well);
      border: 1px solid var(--border);
      box-shadow: var(--well-shadow);
      transition: border-color 140ms ease, background-color 140ms ease;
    }
    .hd-fb-add-well:focus-within {
      border-color: var(--accent);
      background: var(--well-focus, var(--well));
    }
    .hd-fb-add-input {
      flex: 1;
      min-width: 0;
      border: none;
      background: transparent;
      color: var(--ink);
      font-family: var(--mono);
      font-size: 12px;
      outline: none;
      height: 26px;
    }
    .hd-fb-add-input::placeholder {
      font-family: var(--font);
      color: var(--ink-muted);
    }
    .hd-fb-add-btn {
      height: 26px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-elev, var(--card));
      color: var(--ink);
      font-size: 11.5px;
      font-weight: 600;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
      flex-shrink: 0;
      transition: background-color 140ms ease, border-color 140ms ease, transform 140ms var(--fb-ease);
    }
    .hd-fb-add-btn svg { width: 12px; height: 12px; }
    @media (hover: hover) and (pointer: fine) {
      .hd-fb-add-btn:hover { background: var(--surface-hover); border-color: var(--border-strong); }
    }
    .hd-fb-add-btn:active { transform: scale(0.96); }
    .hd-fb-add-err {
      font-size: 11px;
      color: var(--danger);
      margin-top: -6px;
      padding-left: 4px;
    }
    .hd-fb-add-err[hidden] { display: none; }

    @media (prefers-reduced-motion: reduce) {
      .hd-fb-card, .hd-fb-thumb, .hd-fb-expand-btn svg, .hd-fb-dom, .hd-fb-add-btn {
        transition: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function sendBgMessage(msg) {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(res || null);
      });
    } catch (_) {
      resolve(null);
    }
  });
}

function formatPassRemaining(expiresAt) {
  const sec = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createFocusBlockerUI(api = {}) {
  let rootEl = null;
  let config = defaultConfig();
  let timerActive = false;
  let expanded = false;
  let passTicker = null;
  let storageListener = null;

  async function loadFromStorage() {
    const res = await sendBgMessage({ type: 'HD_BLOCKER_GET_STATE' });
    if (res && res.ok) {
      config = normalizeConfig(res.config);
      timerActive = Boolean(res.timerActive);
      return;
    }
    // Local fallback when opened outside extension runtime
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const data = await chrome.storage.local.get([BLOCKER_KEY, POMO_KEY]);
      config = normalizeConfig(data[BLOCKER_KEY]);
      const p = data[POMO_KEY];
      timerActive = Boolean(p && p.active && !p.paused && p.mode !== 'short' && p.mode !== 'long' && p.mode !== 'break');
    }
  }

  async function commitPatch(patch) {
    config = normalizeConfig({ ...config, ...patch });
    render();
    const res = await sendBgMessage({ type: 'HD_BLOCKER_SET_CONFIG', patch });
    if (res && res.ok) {
      config = normalizeConfig(res.config);
      timerActive = Boolean(res.timerActive);
      render();
    } else if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      await chrome.storage.local.set({ [BLOCKER_KEY]: config });
    }
  }

  function isEffectivelyBlocking() {
    return config.enabled || (config.bindToTimer && timerActive);
  }

  function activeDomainCount() {
    const now = Date.now();
    return config.enabledDomains.filter((d) => (Number(config.tempAllow[d]) || 0) <= now).length;
  }

  function statusSubtitle() {
    const activeCount = activeDomainCount();
    if (config.enabled) {
      return `Активен вручную · под замком ${activeCount}`;
    }
    if (config.bindToTimer && timerActive) {
      return `Активен с таймером фокуса · под замком ${activeCount}`;
    }
    if (config.bindToTimer) {
      return 'Включится сам при старте таймера фокуса';
    }
    return 'Выключен · нажми переключатель для запуска';
  }

  function renderPasses() {
    if (!rootEl) return;
    const passesEl = rootEl.querySelector('.hd-fb-passes');
    if (!passesEl) return;
    const now = Date.now();
    const entries = Object.entries(config.tempAllow || {}).filter(([, exp]) => exp > now);
    if (!entries.length) {
      passesEl.hidden = true;
      passesEl.innerHTML = '';
      return;
    }
    passesEl.hidden = false;
    passesEl.innerHTML = entries
      .map(
        ([domain, exp]) => `
        <span class="hd-fb-pass-chip" data-pass-domain="${esc(domain)}">
          ${CLOCK_SVG}
          <span>${esc(domain)}</span>
          <span class="hd-fb-pass-time">${formatPassRemaining(exp)}</span>
          <button type="button" class="hd-fb-pass-revoke" title="Вернуть блокировку сейчас" aria-label="Вернуть блокировку ${esc(domain)}">${CLOSE_SVG}</button>
        </span>`
      )
      .join('');

    passesEl.querySelectorAll('.hd-fb-pass-revoke').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const domain = btn.closest('.hd-fb-pass-chip')?.dataset.passDomain;
        if (!domain) return;
        const res = await sendBgMessage({ type: 'HD_BLOCKER_REVOKE_ALLOW', domain });
        if (res && res.ok) {
          config = normalizeConfig(res.config);
          render();
          api.toast?.(`Блокировка ${domain} восстановлена`);
        }
      });
    });
  }

  function renderCategories() {
    if (!rootEl) return;
    const catsEl = rootEl.querySelector('.hd-fb-cats');
    if (!catsEl) return;
    const enabledSet = new Set(config.enabledDomains);

    const blocks = BLOCKER_CATEGORIES.map((cat) => {
      const allOn = cat.domains.every((d) => enabledSet.has(d));
      const chips = cat.domains
        .map((d) => {
          const on = enabledSet.has(d);
          return `<button type="button" class="hd-fb-dom${on ? ' is-on' : ''}" data-domain="${esc(d)}" aria-pressed="${on ? 'true' : 'false'}">
            <span class="hd-fb-chk">${on ? CHECK_SVG : ''}</span>
            <span>${esc(d)}</span>
          </button>`;
        })
        .join('');
      return `<div class="hd-fb-cat" data-cat="${esc(cat.id)}">
        <div class="hd-fb-cat-head">
          <span class="hd-fb-cat-lbl">${esc(cat.label)}</span>
          <button type="button" class="hd-fb-cat-all" data-cat-toggle="${esc(cat.id)}">${allOn ? 'Снять все' : 'Выбрать все'}</button>
        </div>
        <div class="hd-fb-grid">${chips}</div>
      </div>`;
    });

    if (config.customDomains.length > 0) {
      const customChips = config.customDomains
        .map((d) => {
          const on = enabledSet.has(d);
          return `<span class="hd-fb-dom${on ? ' is-on' : ''}" data-custom-wrap="${esc(d)}">
            <button type="button" class="hd-fb-chk" data-domain="${esc(d)}" aria-pressed="${on ? 'true' : 'false'}" aria-label="Переключить ${esc(d)}">${on ? CHECK_SVG : ''}</button>
            <span data-domain="${esc(d)}" style="cursor:pointer">${esc(d)}</span>
            <button type="button" class="hd-fb-dom-del" data-remove-custom="${esc(d)}" title="Удалить домен" aria-label="Удалить ${esc(d)}">${CLOSE_SVG}</button>
          </span>`;
        })
        .join('');
      blocks.push(`<div class="hd-fb-cat" data-cat="custom">
        <div class="hd-fb-cat-head">
          <span class="hd-fb-cat-lbl">Свои сайты</span>
        </div>
        <div class="hd-fb-grid">${customChips}</div>
      </div>`);
    }

    catsEl.innerHTML = blocks.join('');

    // Domain toggles
    catsEl.querySelectorAll('[data-domain]').forEach((el) => {
      el.addEventListener('click', () => {
        const domain = el.dataset.domain;
        if (!domain) return;
        const set = new Set(config.enabledDomains);
        if (set.has(domain)) set.delete(domain);
        else set.add(domain);
        commitPatch({ enabledDomains: Array.from(set) });
      });
    });

    // Category select-all / clear
    catsEl.querySelectorAll('[data-cat-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = BLOCKER_CATEGORIES.find((c) => c.id === btn.dataset.catToggle);
        if (!cat) return;
        const set = new Set(config.enabledDomains);
        const allOn = cat.domains.every((d) => set.has(d));
        for (const d of cat.domains) {
          if (allOn) set.delete(d);
          else set.add(d);
        }
        commitPatch({ enabledDomains: Array.from(set) });
      });
    });

    // Remove custom domain
    catsEl.querySelectorAll('[data-remove-custom]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const domain = btn.dataset.removeCustom;
        if (!domain) return;
        commitPatch({
          customDomains: config.customDomains.filter((d) => d !== domain),
          enabledDomains: config.enabledDomains.filter((d) => d !== domain),
        });
      });
    });
  }

  function render() {
    if (!rootEl) return;
    const blocking = isEffectivelyBlocking();
    rootEl.classList.toggle('is-blocking', blocking);
    rootEl.classList.toggle('is-open', expanded);

    const countEl = rootEl.querySelector('.hd-fb-count');
    const subEl = rootEl.querySelector('.hd-fb-sub');
    const masterChk = rootEl.querySelector('.hd-fb-master-chk');
    const bindChk = rootEl.querySelector('.hd-fb-bind-chk');
    const bodyEl = rootEl.querySelector('.hd-fb-body');
    const expandBtn = rootEl.querySelector('.hd-fb-expand-btn');

    if (countEl) countEl.textContent = `${activeDomainCount()}/${ALL_PRESETS.length + config.customDomains.length}`;
    if (subEl) subEl.textContent = statusSubtitle();
    if (masterChk) masterChk.checked = config.enabled;
    if (bindChk) bindChk.checked = config.bindToTimer;
    if (bodyEl) bodyEl.hidden = !expanded;
    if (expandBtn) expandBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');

    if (expanded) {
      renderPasses();
      renderCategories();
    }
  }

  function handleAddCustom() {
    if (!rootEl) return;
    const inp = rootEl.querySelector('.hd-fb-add-input');
    const errEl = rootEl.querySelector('.hd-fb-add-err');
    if (!inp) return;

    const raw = inp.value.trim();
    if (!raw) return;

    // Allow comma or space separated domains in 1 line
    const parts = raw.split(/[\s,;]+/).filter(Boolean);
    const added = [];
    const invalid = [];

    const customSet = new Set(config.customDomains);
    const enabledSet = new Set(config.enabledDomains);

    for (const part of parts) {
      const dom = normalizeDomain(part);
      if (!dom) {
        invalid.push(part);
        continue;
      }
      if (!ALL_PRESETS.includes(dom)) customSet.add(dom);
      enabledSet.add(dom);
      added.push(dom);
    }

    if (invalid.length && !added.length) {
      if (errEl) {
        errEl.textContent = `Некорректный домен: ${invalid[0]} (пример: twitch.tv)`;
        errEl.hidden = false;
      }
      return;
    }

    if (errEl) errEl.hidden = true;
    inp.value = '';
    commitPatch({
      customDomains: Array.from(customSet),
      enabledDomains: Array.from(enabledSet),
    });
    if (added.length) {
      api.toast?.(`Добавлено в блокировщик: ${added.join(', ')}`);
    }
  }

  function mount(containerEl) {
    if (!containerEl) return null;
    injectStylesOnce();

    if (rootEl && rootEl.parentElement === containerEl) {
      sync();
      return rootEl;
    }

    const card = document.createElement('section');
    card.className = 'hd-fb-card';
    card.setAttribute('aria-label', 'Блокировщик сайтов');
    card.innerHTML = `
      <div class="hd-fb-head">
        <button type="button" class="hd-fb-title-btn" aria-label="Настроить список блокируемых сайтов">
          <span class="hd-fb-ico">${SHIELD_SVG}</span>
          <span class="hd-fb-titles">
            <span class="hd-fb-name-row">
              <span class="hd-fb-name">Блокировщик сайтов</span>
              <span class="hd-fb-count">0/14</span>
            </span>
            <span class="hd-fb-sub">Включится сам при старте таймера фокуса</span>
          </span>
        </button>
        <div class="hd-fb-head-right">
          <label class="hd-fb-switch" title="Включить блокировщик прямо сейчас">
            <input type="checkbox" class="hd-fb-master-chk" aria-label="Включить блокировщик сайтов">
            <span class="hd-fb-track"><span class="hd-fb-thumb"></span></span>
          </label>
          <button type="button" class="hd-fb-expand-btn" aria-expanded="false" aria-label="Показать список сайтов" title="Список сайтов">
            ${CHEVRON_SVG}
          </button>
        </div>
      </div>

      <div class="hd-fb-body" hidden>
        <div class="hd-fb-bind-row">
          <div class="hd-fb-bind-text">
            <span class="hd-fb-bind-title">Привязать к таймеру фокуса</span>
            <span class="hd-fb-bind-desc">Включать автоматически во время Фокуса / Pomodoro</span>
          </div>
          <label class="hd-fb-switch">
            <input type="checkbox" class="hd-fb-bind-chk" aria-label="Привязать к таймеру фокуса">
            <span class="hd-fb-track"><span class="hd-fb-thumb"></span></span>
          </label>
        </div>

        <div class="hd-fb-passes" hidden></div>

        <div class="hd-fb-add-well">
          <input type="text" class="hd-fb-add-input" placeholder="Добавить свой домен (например, dzen.ru)…" autocomplete="off" spellcheck="false">
          <button type="button" class="hd-fb-add-btn">${PLUS_SVG}<span>Добавить</span></button>
        </div>
        <div class="hd-fb-add-err" hidden></div>

        <div class="hd-fb-cats"></div>
      </div>
    `;

    containerEl.appendChild(card);
    rootEl = card;

    const toggleExpand = () => {
      expanded = !expanded;
      render();
    };

    card.querySelector('.hd-fb-title-btn').addEventListener('click', toggleExpand);
    card.querySelector('.hd-fb-expand-btn').addEventListener('click', toggleExpand);

    card.querySelector('.hd-fb-master-chk').addEventListener('change', (e) => {
      commitPatch({ enabled: Boolean(e.target.checked) });
    });

    card.querySelector('.hd-fb-bind-chk').addEventListener('change', (e) => {
      commitPatch({ bindToTimer: Boolean(e.target.checked) });
    });

    const addInp = card.querySelector('.hd-fb-add-input');
    const addBtn = card.querySelector('.hd-fb-add-btn');
    addBtn.addEventListener('click', handleAddCustom);
    addInp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        handleAddCustom();
      } else if (e.key === 'Escape') {
        addInp.blur();
      }
    });
    addInp.addEventListener('input', () => {
      const errEl = card.querySelector('.hd-fb-add-err');
      if (errEl) errEl.hidden = true;
    });

    // Live sync with storage changes (e.g., 5-min pass granted from blocked.html)
    if (!storageListener && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      storageListener = (changes, areaName) => {
        if (areaName !== 'local') return;
        if (changes[BLOCKER_KEY] || changes[POMO_KEY]) {
          sync();
        }
      };
      chrome.storage.onChanged.addListener(storageListener);
    }

    if (!passTicker) {
      passTicker = setInterval(() => {
        if (expanded && Object.keys(config.tempAllow || {}).length > 0) {
          renderPasses();
        }
      }, 1000);
    }

    sync();
    return card;
  }

  async function sync() {
    await loadFromStorage();
    render();
  }

  /**
   * Called by zen_mode.js whenever the Focus/Break timer starts, pauses, or resets.
   * Synchronizes `nt:pomo_live` so background DNR rules and blocked.html stay live.
   */
  async function onTimerStateChange({ running, mode, remainingSec, totalSec }) {
    const isFocus = mode !== 'break' && mode !== 'short' && mode !== 'long';
    timerActive = Boolean(running && isFocus && remainingSec > 0);
    const pomoPayload = {
      active: Boolean(running && remainingSec > 0),
      paused: !running && remainingSec > 0 && remainingSec < totalSec,
      mode: isFocus ? 'work' : 'short',
      totalSec: Math.max(60, Number(totalSec) || 1500),
      remainingSec: Math.max(0, Math.floor(Number(remainingSec) || 0)),
      endAt: running ? Date.now() + Math.max(0, Number(remainingSec) || 0) * 1000 : 0,
      showOverlay: false,
      source: 'zen',
      updatedAt: Date.now(),
    };
    render();
    await sendBgMessage({ type: 'HD_BLOCKER_SYNC_TIMER', pomoLive: pomoPayload });
  }

  function destroy() {
    if (passTicker) {
      clearInterval(passTicker);
      passTicker = null;
    }
    if (storageListener && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(storageListener);
      storageListener = null;
    }
    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
  }

  return { mount, sync, onTimerStateChange, destroy };
}
