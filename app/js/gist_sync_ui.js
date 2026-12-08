// ============================================================================
// Home Desk v7 — GitHub Gist Sync Settings UI (Tab «Синхронизация»)
// Design discipline: Operate mode, OKLCH semantic token ladder only (zero raw
// hardcoded dark/light rgba), concentric border-radius, zero double-nested
// inputs, hairline-separated category rows, consistent 1.9px stroke SVG icons.
// ============================================================================

import {
  SYNC_CATEGORIES,
  AUTO_SYNC_DEBOUNCE_MS,
  loadSyncConfig,
  saveSyncConfig,
  disconnectSync,
  connectWithToken,
  pushSnapshot,
  pullSnapshot,
  getBackupInfo,
  rollbackFromBackup,
  maskToken,
  getAutoSyncPending,
  onSyncStateChange,
} from './gist_sync.js';

const STYLE_ID = 'hd-gist-sync-ui-styles';
const GITHUB_TOKEN_CREATE_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=Home+Desk+Sync';

const ICONS = Object.freeze({
  cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
  undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>',
  external: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg>',
});

function esc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 Б';
  if (n < 1024) return `${n} Б`;
  return `${(n / 1024).toFixed(1)} КБ`;
}

function formatRelativeTime(iso) {
  if (!iso) return 'не выполнялась';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'не выполнялась';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'только что';
  if (diffSec < 60) return `${diffSec} сек назад`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} мин назад`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ч назад`;
  const d = new Date(ts);
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function formatActionLabel(action) {
  if (action === 'push') return 'Отправка';
  if (action === 'pull') return 'Загрузка';
  if (action === 'rollback') return 'Откат';
  return 'Синхронизация';
}

function buildSwitchFallback({ checked = false, onChange }) {
  const label = document.createElement('label');
  label.className = 'ui-switch gs-switch';
  const inp = document.createElement('input');
  inp.type = 'checkbox';
  inp.checked = Boolean(checked);
  const track = document.createElement('span');
  track.className = 'ui-switch-track gs-switch-track';
  track.innerHTML = '<span class="ui-switch-thumb gs-switch-thumb"></span>';
  label.appendChild(inp);
  label.appendChild(track);
  inp.addEventListener('change', () => {
    if (onChange) onChange(inp.checked);
  });
  return label;
}

function injectStylesOnce() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    /* Home Desk — GitHub Gist Sync UI (Semantic OKLCH Token Ladder) */
    .gs-root {
      display: flex;
      flex-direction: column;
      gap: 16px;
      color: var(--modal-ink, var(--ink));
      font-family: var(--font);
    }

    .gs-panel {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 12px;
      border-radius: var(--radius-control, 12px);
      background: var(--modal-row, var(--surface));
      border: 1px solid var(--modal-border, var(--border));
    }

    .gs-status-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .gs-status-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }

    .gs-status-dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      flex-shrink: 0;
      background: var(--modal-muted, var(--ink-muted));
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--modal-muted, var(--ink-muted)) 18%, transparent);
    }
    .gs-status-dot.is-ok {
      background: var(--ok);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--ok) 20%, transparent);
    }
    .gs-status-dot.is-busy {
      background: var(--warn);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--warn) 22%, transparent);
    }
    .gs-status-dot.is-err {
      background: var(--danger);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--danger) 22%, transparent);
    }

    .gs-status-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .gs-status-title {
      font-size: 13.5px;
      font-weight: 600;
      color: var(--modal-ink, var(--ink));
      line-height: 1.3;
    }

    .gs-status-sub {
      font-size: 12px;
      color: var(--modal-muted, var(--ink-muted));
      font-variant-numeric: tabular-nums;
      line-height: 1.35;
    }

    .gs-head-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .gs-divider {
      height: 1px;
      background: var(--modal-border, var(--border-subtle, var(--border)));
      margin: 0;
    }

    /* Single-well input (zero double-nested borders) */
    .gs-token-form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .gs-token-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .gs-input-well {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 1;
      min-width: 0;
      height: 36px;
      padding: 0 8px 0 10px;
      border-radius: var(--radius-chip, 8px);
      background: var(--well);
      border: 1px solid var(--modal-border, var(--border));
      box-shadow: var(--well-shadow, none);
      transition: border-color var(--anim, 160ms ease), background-color var(--anim, 160ms ease), box-shadow var(--anim, 160ms ease);
    }
    .gs-input-well:focus-within {
      background: var(--well-focus, var(--well));
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    .gs-input-ico {
      width: 15px;
      height: 15px;
      flex-shrink: 0;
      color: var(--modal-muted, var(--ink-muted));
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .gs-input-ico svg { width: 15px; height: 15px; }

    .gs-input {
      flex: 1;
      min-width: 0;
      height: 100%;
      border: none;
      outline: none;
      background: transparent;
      color: var(--modal-ink, var(--ink));
      font-family: var(--mono);
      font-size: 12.5px;
      padding: 0;
    }
    .gs-input::placeholder {
      color: var(--modal-muted, var(--ink-muted));
      font-family: var(--font);
    }

    .gs-icon-btn {
      width: 26px;
      height: 26px;
      border-radius: 6px;
      border: none;
      background: transparent;
      color: var(--modal-muted, var(--ink-muted));
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: color var(--anim, 160ms ease), background-color var(--anim, 160ms ease);
    }
    .gs-icon-btn:hover {
      color: var(--modal-ink, var(--ink));
      background: color-mix(in srgb, var(--ink) 8%, transparent);
    }
    .gs-icon-btn:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 1px;
    }
    .gs-icon-btn svg { width: 15px; height: 15px; }

    .gs-token-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }

    .gs-mono-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 8px;
      border-radius: var(--radius-chip, 8px);
      background: var(--well);
      border: 1px solid var(--modal-border, var(--border));
      font-family: var(--mono);
      font-size: 11.5px;
      color: var(--ink-secondary, var(--modal-ink, var(--ink)));
      font-variant-numeric: tabular-nums;
    }
    .gs-mono-chip svg {
      width: 13px;
      height: 13px;
      color: var(--modal-muted, var(--ink-muted));
    }

    .gs-helper {
      font-size: 12px;
      color: var(--modal-muted, var(--ink-muted));
      line-height: 1.45;
      margin: 0;
    }
    .gs-helper a {
      color: var(--accent);
      text-decoration: none;
      font-weight: 500;
    }
    .gs-helper a:hover {
      text-decoration: underline;
    }

    .gs-error-banner {
      padding: 8px 10px;
      border-radius: var(--radius-chip, 8px);
      background: color-mix(in srgb, var(--danger) 12%, transparent);
      border: 1px solid color-mix(in srgb, var(--danger) 32%, transparent);
      color: var(--danger);
      font-size: 12px;
      line-height: 1.4;
    }

    /* Buttons (concentric 8px radius inside 12px panel) */
    .gs-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 36px;
      padding: 0 12px;
      border-radius: var(--radius-chip, 8px);
      border: 1px solid var(--modal-border, var(--border));
      background: var(--surface-elev, var(--surface));
      color: var(--modal-ink, var(--ink));
      font-family: var(--font);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color var(--anim, 160ms ease), border-color var(--anim, 160ms ease), transform 100ms ease, opacity var(--anim, 160ms ease);
    }
    .gs-btn svg { width: 14px; height: 14px; flex-shrink: 0; }
    .gs-btn:hover:not(:disabled) {
      background: var(--surface-hover, var(--surface-elev));
      border-color: var(--border-strong, var(--border));
    }
    .gs-btn:active:not(:disabled) {
      transform: translateY(1px);
    }
    .gs-btn:focus-visible {
      outline: none;
      box-shadow: 0 0 0 3px var(--focus-ring);
    }
    .gs-btn:disabled {
      opacity: 0.48;
      cursor: not-allowed;
    }

    .gs-btn-primary {
      background: var(--accent);
      border-color: var(--accent-lip, var(--accent));
      color: var(--accent-ink);
    }
    .gs-btn-primary:hover:not(:disabled) {
      background: var(--accent-hover, var(--accent));
      border-color: var(--accent);
    }

    .gs-btn-sm {
      height: 30px;
      padding: 0 10px;
      font-size: 12px;
    }

    .gs-btn-danger:hover:not(:disabled) {
      color: var(--danger);
      border-color: color-mix(in srgb, var(--danger) 42%, var(--border));
      background: color-mix(in srgb, var(--danger) 10%, var(--surface-elev));
    }

    .gs-actions-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }

    /* Hairline-separated setting rows */
    .gs-list {
      display: flex;
      flex-direction: column;
    }

    .gs-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 0;
    }
    .gs-row + .gs-row {
      border-top: 1px solid var(--modal-border, var(--border-subtle, var(--border)));
    }
    .gs-row:first-child { padding-top: 2px; }
    .gs-row:last-child { padding-bottom: 2px; }

    .gs-row-meta {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .gs-row-title {
      font-size: 13px;
      font-weight: 500;
      color: var(--modal-ink, var(--ink));
      line-height: 1.3;
    }
    .gs-row-hint {
      font-size: 11.5px;
      color: var(--modal-muted, var(--ink-muted));
      line-height: 1.35;
    }

    .gs-section-title {
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ink-secondary, var(--modal-ink, var(--ink)));
      margin: 0 0 2px;
    }

    .gs-backup-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .gs-backup-info {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
      flex: 1;
    }
    .gs-backup-ico {
      width: 28px;
      height: 28px;
      border-radius: var(--radius-chip, 8px);
      background: var(--well);
      border: 1px solid var(--modal-border, var(--border));
      color: var(--ink-secondary, var(--ink));
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .gs-backup-ico svg { width: 15px; height: 15px; }

    /* Fallback switch styling when ui_kit.js CSS is not present */
    .gs-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      border: none;
      background: transparent;
      padding: 0;
      cursor: pointer;
      flex-shrink: 0;
    }
    .gs-switch input {
      position: absolute;
      opacity: 0;
      width: 0;
      height: 0;
    }
    .gs-switch-track {
      width: 38px;
      height: 22px;
      border-radius: 999px;
      background: var(--well);
      border: 1px solid var(--border-strong, var(--border));
      position: relative;
      transition: background-color 160ms ease, border-color 160ms ease;
    }
    .gs-switch-thumb {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 999px;
      background: var(--modal-ink, var(--ink));
      transition: transform 160ms ease, background-color 160ms ease;
    }
    .gs-switch input:checked + .gs-switch-track {
      background: var(--accent);
      border-color: var(--accent-lip, var(--accent));
    }
    .gs-switch input:checked + .gs-switch-track .gs-switch-thumb {
      transform: translateX(16px);
      background: var(--accent-ink);
    }
    .gs-switch input:focus-visible + .gs-switch-track {
      box-shadow: 0 0 0 3px var(--focus-ring);
    }

    @media (max-width: 520px) {
      .gs-actions-grid { grid-template-columns: 1fr; }
      .gs-token-row { flex-direction: column; align-items: stretch; }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Mounts the GitHub Gist Sync settings panel into a host container
 * (e.g. `.host-gist-sync` inside `#pane-sync` of Home Desk settings).
 *
 * @param {HTMLElement} hostEl
 * @param {{
 *   createSwitch?: (opts: { checked: boolean, onChange: (v: boolean) => void }) => HTMLElement,
 *   onToast?: (msg: string) => void,
 *   onApplied?: () => void,
 * }} [options]
 * @returns {{ destroy: () => void, refresh: () => Promise<void> }}
 */
export function mountGistSyncUI(hostEl, options = {}) {
  if (!hostEl) return { destroy: () => {}, refresh: async () => {} };
  injectStylesOnce();

  const makeSwitch = typeof options.createSwitch === 'function'
    ? options.createSwitch
    : buildSwitchFallback;
  const notify = typeof options.onToast === 'function' ? options.onToast : () => {};

  let cfg = null;
  let backupInfo = null;
  let busyAction = ''; // '', 'connect', 'push', 'pull', 'rollback'
  let editingToken = false;
  let tokenVisible = false;
  let destroyed = false;

  const root = document.createElement('div');
  root.className = 'gs-root';
  hostEl.innerHTML = '';
  hostEl.appendChild(root);

  async function refresh() {
    if (destroyed) return;
    [cfg, backupInfo] = await Promise.all([loadSyncConfig(), getBackupInfo()]);
    render();
  }

  function render() {
    if (destroyed || !cfg) return;
    const isConnected = Boolean(cfg.token && cfg.gistId);
    const pendingAuto = getAutoSyncPending();

    let dotClass = '';
    let statusTitle = 'Синхронизация не подключена';
    let statusSub = 'Приватный секретный Gist на твоём аккаунте GitHub';

    if (busyAction) {
      dotClass = 'is-busy';
      statusTitle = busyAction === 'connect'
        ? 'Подключение к GitHub…'
        : busyAction === 'push'
          ? 'Отправка снапшота…'
          : busyAction === 'pull'
            ? 'Загрузка из облака…'
            : 'Восстановление бэкапа…';
      statusSub = 'Работаем с api.github.com';
    } else if (cfg.lastError) {
      dotClass = 'is-err';
      statusTitle = isConnected ? `Подключено · @${cfg.githubUser || 'GitHub'}` : 'Ошибка подключения';
      statusSub = `Последняя попытка завершилась ошибкой`;
    } else if (isConnected) {
      dotClass = 'is-ok';
      statusTitle = `Подключено · @${cfg.githubUser || 'GitHub'}`;
      if (pendingAuto) {
        const sec = Math.max(1, Math.ceil(pendingAuto.remainingMs / 1000));
        statusSub = `Автосинк через ${sec} сек · ${formatBytes(cfg.lastSnapshotBytes)}`;
      } else if (cfg.lastSyncAt) {
        statusSub = `${formatActionLabel(cfg.lastSyncAction)}: ${formatRelativeTime(cfg.lastSyncAt)} · ${formatBytes(cfg.lastSnapshotBytes)}`;
      } else {
        statusSub = `Gist готов · ${formatBytes(cfg.lastSnapshotBytes)}`;
      }
    }

    root.innerHTML = '';

    // --- 1. Connection & Token Panel ---
    const connPanel = document.createElement('section');
    connPanel.className = 'gs-panel';

    const statusHead = document.createElement('div');
    statusHead.className = 'gs-status-head';
    statusHead.innerHTML = `
      <div class="gs-status-left">
        <span class="gs-status-dot ${dotClass}" aria-hidden="true"></span>
        <div class="gs-status-text">
          <div class="gs-status-title">${esc(statusTitle)}</div>
          <div class="gs-status-sub">${esc(statusSub)}</div>
        </div>
      </div>
      <div class="gs-head-actions"></div>
    `;
    const headActions = statusHead.querySelector('.gs-head-actions');

    if (isConnected) {
      if (cfg.gistUrl) {
        const openLink = document.createElement('a');
        openLink.className = 'gs-btn gs-btn-sm';
        openLink.href = cfg.gistUrl;
        openLink.target = '_blank';
        openLink.rel = 'noopener noreferrer';
        openLink.innerHTML = `${ICONS.external}<span>Gist</span>`;
        headActions.appendChild(openLink);
      }
      const discBtn = document.createElement('button');
      discBtn.type = 'button';
      discBtn.className = 'gs-btn gs-btn-sm gs-btn-danger';
      discBtn.textContent = 'Отключить';
      discBtn.disabled = Boolean(busyAction);
      discBtn.addEventListener('click', async () => {
        await disconnectSync();
        editingToken = false;
        notify('Синхронизация отключена');
        await refresh();
      });
      headActions.appendChild(discBtn);
    }
    connPanel.appendChild(statusHead);

    if (cfg.lastError) {
      const errBox = document.createElement('div');
      errBox.className = 'gs-error-banner';
      errBox.textContent = cfg.lastError;
      connPanel.appendChild(errBox);
    }

    const div1 = document.createElement('div');
    div1.className = 'gs-divider';
    connPanel.appendChild(div1);

    if (!isConnected || editingToken) {
      const form = document.createElement('form');
      form.className = 'gs-token-form';
      form.innerHTML = `
        <div class="gs-token-row">
          <div class="gs-input-well">
            <span class="gs-input-ico" aria-hidden="true">${ICONS.key}</span>
            <input
              type="${tokenVisible ? 'text' : 'password'}"
              class="gs-input gs-token-input"
              placeholder="ghp_… или github_pat_…"
              autocomplete="off"
              spellcheck="false"
              aria-label="GitHub Personal Access Token"
            >
            <button type="button" class="gs-icon-btn gs-toggle-vis" title="${tokenVisible ? 'Скрыть токен' : 'Показать токен'}" aria-label="${tokenVisible ? 'Скрыть токен' : 'Показать токен'}">
              ${tokenVisible ? ICONS.eyeOff : ICONS.eye}
            </button>
          </div>
          <button type="submit" class="gs-btn gs-btn-primary gs-connect-btn" ${busyAction ? 'disabled' : ''}>
            ${ICONS.cloud}
            <span>${busyAction === 'connect' ? 'Проверка…' : 'Подключить'}</span>
          </button>
          ${editingToken ? '<button type="button" class="gs-btn gs-cancel-token">Отмена</button>' : ''}
        </div>
        <p class="gs-helper">
          Токен хранится только локально и не передаётся в облако.
          <a href="${GITHUB_TOKEN_CREATE_URL}" target="_blank" rel="noopener noreferrer">Создать токен на GitHub (только право gist)</a>
        </p>
      `;

      const inp = form.querySelector('.gs-token-input');
      const visBtn = form.querySelector('.gs-toggle-vis');
      visBtn.addEventListener('click', () => {
        tokenVisible = !tokenVisible;
        inp.type = tokenVisible ? 'text' : 'password';
        visBtn.innerHTML = tokenVisible ? ICONS.eyeOff : ICONS.eye;
        visBtn.title = tokenVisible ? 'Скрыть токен' : 'Показать токен';
      });

      form.querySelector('.gs-cancel-token')?.addEventListener('click', () => {
        editingToken = false;
        tokenVisible = false;
        render();
      });

      form.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const val = inp.value.trim();
        if (!val) {
          notify('Вставь GitHub токен');
          inp.focus();
          return;
        }
        busyAction = 'connect';
        render();
        try {
          const res = await connectWithToken(val);
          editingToken = false;
          tokenVisible = false;
          notify(res.created ? 'Создан секретный Gist и отправлен снапшот' : 'Подключён существующий Gist Home Desk');
        } catch (err) {
          notify(err.message || 'Ошибка подключения');
        } finally {
          busyAction = '';
          await refresh();
        }
      });

      connPanel.appendChild(form);
    } else {
      const metaRow = document.createElement('div');
      metaRow.className = 'gs-token-meta';
      metaRow.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="gs-mono-chip" title="Маскированный токен">${ICONS.key}<span>${esc(maskToken(cfg.token))}</span></span>
          <span class="gs-mono-chip" title="ID секретного Gist">ID: ${esc(cfg.gistId.slice(0, 10))}…</span>
        </div>
        <button type="button" class="gs-btn gs-btn-sm gs-change-token" ${busyAction ? 'disabled' : ''}>Сменить токен</button>
      `;
      metaRow.querySelector('.gs-change-token').addEventListener('click', () => {
        editingToken = true;
        render();
      });
      connPanel.appendChild(metaRow);
    }

    root.appendChild(connPanel);

    // --- 2. Manual Push / Pull & Auto-Sync Panel ---
    const actionsPanel = document.createElement('section');
    actionsPanel.className = 'gs-panel';

    const actGrid = document.createElement('div');
    actGrid.className = 'gs-actions-grid';

    const pushBtn = document.createElement('button');
    pushBtn.type = 'button';
    pushBtn.className = 'gs-btn gs-btn-primary';
    pushBtn.disabled = !isConnected || Boolean(busyAction);
    pushBtn.innerHTML = `${ICONS.upload}<span>${busyAction === 'push' ? 'Отправка…' : 'Отправить (Push)'}</span>`;
    pushBtn.addEventListener('click', async () => {
      busyAction = 'push';
      render();
      try {
        const res = await pushSnapshot({ reason: 'manual' });
        notify(`Отправлено в Gist (${formatBytes(res.bytes)})`);
      } catch (err) {
        notify(err.message || 'Ошибка отправки');
      } finally {
        busyAction = '';
        await refresh();
      }
    });

    const pullBtn = document.createElement('button');
    pullBtn.type = 'button';
    pullBtn.className = 'gs-btn';
    pullBtn.disabled = !isConnected || Boolean(busyAction);
    pullBtn.innerHTML = `${ICONS.download}<span>${busyAction === 'pull' ? 'Загрузка…' : 'Загрузить (Pull)'}</span>`;
    pullBtn.addEventListener('click', async () => {
      busyAction = 'pull';
      render();
      try {
        const res = await pullSnapshot();
        notify(`Загружено из Gist (${res.appliedCategories.length} катег.). Создан бэкап для отката.`);
        if (typeof options.onApplied === 'function') options.onApplied(res);
      } catch (err) {
        notify(err.message || 'Ошибка загрузки');
      } finally {
        busyAction = '';
        await refresh();
      }
    });

    actGrid.appendChild(pushBtn);
    actGrid.appendChild(pullBtn);
    actionsPanel.appendChild(actGrid);

    const div2 = document.createElement('div');
    div2.className = 'gs-divider';
    actionsPanel.appendChild(div2);

    const autoRow = document.createElement('div');
    autoRow.className = 'gs-row';
    autoRow.innerHTML = `
      <div class="gs-row-meta">
        <span class="gs-row-title">Автосинк при изменениях</span>
        <span class="gs-row-hint">Автоматическая отправка в Gist через ${Math.round(AUTO_SYNC_DEBOUNCE_MS / 1000)} сек после правок</span>
      </div>
    `;
    const autoSw = makeSwitch({
      checked: Boolean(cfg.autoSync),
      onChange: async (val) => {
        await saveSyncConfig({ autoSync: Boolean(val) });
        notify(val ? 'Автосинк включён (дебаунс 15 сек)' : 'Автосинк выключен');
        await refresh();
      },
    });
    autoRow.appendChild(autoSw);
    actionsPanel.appendChild(autoRow);

    root.appendChild(actionsPanel);

    // --- 3. Categories Panel ---
    const catPanel = document.createElement('section');
    catPanel.className = 'gs-panel';

    const catTitle = document.createElement('div');
    catTitle.className = 'gs-section-title';
    catTitle.textContent = 'Категории синхронизации';
    catPanel.appendChild(catTitle);

    const catList = document.createElement('div');
    catList.className = 'gs-list';

    for (const cat of SYNC_CATEGORIES) {
      const row = document.createElement('div');
      row.className = 'gs-row';
      row.innerHTML = `
        <div class="gs-row-meta">
          <span class="gs-row-title">${esc(cat.label)}</span>
          <span class="gs-row-hint">${esc(cat.hint)}</span>
        </div>
      `;
      const sw = makeSwitch({
        checked: Boolean(cfg.categories[cat.id]),
        onChange: async (val) => {
          await saveSyncConfig({ categories: { [cat.id]: Boolean(val) } });
          await refresh();
        },
      });
      row.appendChild(sw);
      catList.appendChild(row);
    }
    catPanel.appendChild(catList);

    const mediaNote = document.createElement('p');
    mediaNote.className = 'gs-helper';
    mediaNote.textContent = 'Тяжёлые локальные видео-обои и бинарные кэши IndexedDB автоматически исключаются для мгновенной синхронизации.';
    catPanel.appendChild(mediaNote);

    root.appendChild(catPanel);

    // --- 4. Local Safety Backup & 1-Click Rollback ---
    const backupPanel = document.createElement('section');
    backupPanel.className = 'gs-panel';

    const backupRow = document.createElement('div');
    backupRow.className = 'gs-backup-row';

    const bInfo = document.createElement('div');
    bInfo.className = 'gs-backup-info';
    bInfo.innerHTML = `
      <span class="gs-backup-ico" aria-hidden="true">${ICONS.shield}</span>
      <div class="gs-row-meta">
        <span class="gs-row-title">Локальный бэкап перед Pull</span>
        <span class="gs-row-hint">${
          backupInfo
            ? `Сохранён ${esc(formatRelativeTime(backupInfo.createdAt))} · ${esc(formatBytes(backupInfo.sizeBytes))}`
            : 'Создаётся автоматически перед каждой загрузкой из облака'
        }</span>
      </div>
    `;

    const rollbackBtn = document.createElement('button');
    rollbackBtn.type = 'button';
    rollbackBtn.className = 'gs-btn gs-btn-sm';
    rollbackBtn.disabled = !backupInfo || Boolean(busyAction);
    rollbackBtn.innerHTML = `${ICONS.undo}<span>${busyAction === 'rollback' ? 'Откат…' : 'Откатить (1 клик)'}</span>`;
    rollbackBtn.addEventListener('click', async () => {
      busyAction = 'rollback';
      render();
      try {
        await rollbackFromBackup();
        notify('Локальная копия до Pull восстановлена');
        if (typeof options.onApplied === 'function') options.onApplied({ rollback: true });
      } catch (err) {
        notify(err.message || 'Ошибка отката');
      } finally {
        busyAction = '';
        await refresh();
      }
    });

    backupRow.appendChild(bInfo);
    backupRow.appendChild(rollbackBtn);
    backupPanel.appendChild(backupRow);
    root.appendChild(backupPanel);
  }

  const unsub = onSyncStateChange((ev) => {
    if (destroyed) return;
    if (ev.type === 'busy') {
      busyAction = ev.action || 'push';
      render();
    } else if (ev.type === 'pushed' || ev.type === 'pulled' || ev.type === 'error' || ev.type === 'rollback') {
      busyAction = '';
      refresh();
    } else if (ev.type === 'autosync-scheduled' || ev.type === 'backup-updated') {
      refresh();
    }
  });

  refresh();

  return {
    refresh,
    destroy() {
      destroyed = true;
      unsub();
      root.remove();
    },
  };
}
