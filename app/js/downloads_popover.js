// =========================================================================
// Home Desk v7.1 — Topbar Downloads Button & Popover
// Clean replacement for the legacy grid `downloads` widget (Task 2.2)
// =========================================================================

const DL_SVG = {
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
  open: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/></svg>',
  image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/></svg>',
  audio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  archive: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16v4H4z"/><path d="M6 8v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>',
  code: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="m14 5-4 14"/></svg>',
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch (_) {
    return '';
  }
}

function fileExtOf(filename) {
  const base = String(filename || '').split(/[\\/]/).pop() || '';
  const m = base.match(/\.([a-z0-9]{1,8})$/i);
  return m ? m[1].toLowerCase() : '';
}

function fileCategoryOf(ext, mime = '') {
  const m = String(mime || '').toLowerCase();
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'avif', 'bmp', 'ico'].includes(ext)) return 'image';
  if (m.startsWith('video/') || ['mp4', 'webm', 'mkv', 'mov', 'avi'].includes(ext)) return 'video';
  if (m.startsWith('audio/') || ['mp3', 'wav', 'flac', 'ogg', 'm4a'].includes(ext)) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'].includes(ext)) return 'archive';
  if (['js', 'ts', 'jsx', 'tsx', 'py', 'json', 'html', 'css', 'md', 'sh', 'bat', 'ps1', 'yml', 'yaml', 'sql'].includes(ext)) return 'code';
  return 'file';
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '0 Б';
  const units = ['Б', 'КБ', 'МБ', 'ГБ'];
  let idx = 0;
  let val = n;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}

function formatRelTime(iso) {
  const ts = iso ? Date.parse(iso) : 0;
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diff = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diff < 60) return 'только что';
  if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
  return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export function initDownloadsPopover({ wrapEl, btnEl, popoverEl, toast }) {
  if (!wrapEl || !btnEl || !popoverEl) return null;

  const hasApi = typeof chrome !== 'undefined' && chrome.downloads && typeof chrome.downloads.search === 'function';
  let open = false;
  let items = [];
  let loading = false;
  let pollTimer = null;

  popoverEl.innerHTML = `
    <div class="dl-pop-head">
      <div class="dl-pop-title-group">
        <span class="dl-pop-title">Загрузки</span>
        <span class="dl-pop-count" hidden>0</span>
      </div>
      <div class="dl-pop-head-acts">
        <button type="button" class="dl-head-icon-btn" data-dl-act="refresh" title="Обновить список" aria-label="Обновить список">${DL_SVG.refresh}</button>
        <button type="button" class="dl-head-icon-btn" data-dl-act="open-chrome-dl" title="Все загрузки Chrome" aria-label="Открыть chrome://downloads">${DL_SVG.open}</button>
      </div>
    </div>
    <div class="dl-pop-list">
      <div class="dl-pop-empty">Загрузка списка…</div>
    </div>
  `;

  const listEl = popoverEl.querySelector('.dl-pop-list');
  const countEl = popoverEl.querySelector('.dl-pop-count');
  const refreshBtn = popoverEl.querySelector('[data-dl-act="refresh"]');

  function syncTopButtonIndicator() {
    const active = items.filter((d) => d && d.state === 'in_progress');
    const hasActive = active.length > 0;

    btnEl.classList.toggle('is-downloading', hasActive);

    if (hasActive && !pollTimer) {
      pollTimer = setInterval(() => {
        if (document.visibilityState !== 'hidden') refresh();
      }, 900);
    } else if (!hasActive && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function renderList() {
    if (!listEl) return;
    if (!hasApi) {
      if (countEl) countEl.hidden = true;
      listEl.innerHTML = '<div class="dl-pop-empty">Разрешение <code>downloads</code> недоступно вне расширения.</div>';
      return;
    }

    const visible = items.slice(0, 18);
    if (countEl) {
      const activeCount = items.filter((d) => d.state === 'in_progress').length;
      countEl.hidden = visible.length === 0;
      countEl.textContent = activeCount > 0 ? `${activeCount} актив.` : String(visible.length);
      countEl.classList.toggle('is-active', activeCount > 0);
    }

    if (!visible.length) {
      listEl.innerHTML = '<div class="dl-pop-empty">Недавних загрузок пока нет</div>';
      return;
    }

    listEl.innerHTML = visible.map((d) => {
      const fullPath = String(d.filename || '');
      const baseName = fullPath.split(/[\\/]/).pop() || safeHost(d.url) || 'Файл';
      const ext = fileExtOf(baseName);
      const cat = fileCategoryOf(ext, d.mime);
      const inProgress = d.state === 'in_progress';
      const interrupted = d.state === 'interrupted';
      const isMissing = d.exists === false;
      const pct = inProgress && d.totalBytes > 0
        ? Math.min(100, Math.round((d.bytesReceived / d.totalBytes) * 100))
        : 0;
      const sizeBytes = d.fileSize > 0 ? d.fileSize : (d.totalBytes > 0 ? d.totalBytes : d.bytesReceived);
      const sizeStr = formatBytes(sizeBytes);
      const timeStr = formatRelTime(d.endTime || d.startTime);

      return `
        <div class="dl-pop-row${isMissing ? ' is-missing' : ''}${inProgress ? ' is-progress' : ''}" data-dl-id="${d.id}">
          <div class="dl-pop-thumb" data-dl-thumb="${d.id}" data-cat="${cat}">
            ${DL_SVG[cat] || DL_SVG.file}
          </div>
          <div class="dl-pop-meta" data-dl-open="${d.id}">
            <div class="dl-pop-name" title="${escHtml(fullPath || baseName)}">${escHtml(baseName)}</div>
            <div class="dl-pop-sub">
              <span class="dl-pop-size">${escHtml(sizeStr)}</span>
              ${timeStr ? `<span class="dl-pop-dot-sep">·</span><span>${escHtml(timeStr)}</span>` : ''}
              ${inProgress ? `<span class="dl-pop-badge ok">${pct}%</span>` : ''}
              ${interrupted ? '<span class="dl-pop-badge warn">прервано</span>' : ''}
              ${isMissing ? '<span class="dl-pop-badge muted">удалён</span>' : ''}
            </div>
            ${inProgress ? `<div class="dl-pop-bar"><span style="width:${pct}%"></span></div>` : ''}
          </div>
          <div class="dl-pop-acts">
            <button type="button" class="dl-row-btn" data-dl-act="open-file" data-id="${d.id}" ${isMissing || interrupted ? 'disabled' : ''} title="Открыть файл" aria-label="Открыть файл">${DL_SVG.open}</button>
            <button type="button" class="dl-row-btn" data-dl-act="show-folder" data-id="${d.id}" ${isMissing ? 'disabled' : ''} title="Показать в папке" aria-label="Показать в папке">${DL_SVG.folder}</button>
          </div>
        </div>
      `;
    }).join('');

    if (typeof chrome.downloads.getFileIcon === 'function') {
      for (const d of visible) {
        const thumbEl = listEl.querySelector(`[data-dl-thumb="${d.id}"]`);
        if (!thumbEl) continue;
        try {
          chrome.downloads.getFileIcon(d.id, { size: 32 }, (iconUrl) => {
            if (chrome.runtime?.lastError || !iconUrl || !thumbEl.isConnected) return;
            const img = document.createElement('img');
            img.src = iconUrl;
            img.alt = '';
            img.className = 'dl-pop-thumb-img';
            img.addEventListener('load', () => {
              if (!thumbEl.isConnected) return;
              thumbEl.innerHTML = '';
              thumbEl.appendChild(img);
            }, { once: true });
          });
        } catch (_) {}
      }
    }
  }

  function refresh() {
    if (!hasApi) {
      renderList();
      return;
    }
    if (loading) return;
    loading = true;
    refreshBtn?.classList.add('is-spinning');
    try {
      chrome.downloads.search({ orderBy: ['-startTime'], limit: 24 }, (results) => {
        loading = false;
        refreshBtn?.classList.remove('is-spinning');
        if (chrome.runtime?.lastError) return;
        items = (results || []).filter((d) => d && (d.filename || d.url));
        syncTopButtonIndicator();
        if (open) renderList();
      });
    } catch (_) {
      loading = false;
      refreshBtn?.classList.remove('is-spinning');
    }
  }

  function setOpen(next) {
    open = Boolean(next);
    popoverEl.hidden = !open;
    btnEl.classList.toggle('on', open);
    btnEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderList();
      refresh();
    }
  }

  btnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!open);
  });

  popoverEl.addEventListener('pointerdown', (e) => e.stopPropagation());

  popoverEl.addEventListener('click', (e) => {
    const actBtn = e.target.closest('button[data-dl-act]');
    if (actBtn) {
      const act = actBtn.dataset.dlAct;
      const id = Number(actBtn.dataset.id);
      if (act === 'refresh') {
        refresh();
        return;
      }
      if (act === 'open-chrome-dl') {
        if (chrome.tabs?.create) chrome.tabs.create({ url: 'chrome://downloads' });
        setOpen(false);
        return;
      }
      if (act === 'open-file' && Number.isFinite(id)) {
        try { chrome.downloads.open(id); } catch (_) { toast?.('Не удалось открыть файл'); }
        return;
      }
      if (act === 'show-folder' && Number.isFinite(id)) {
        try { chrome.downloads.show(id); } catch (_) { toast?.('Файл недоступен'); }
        return;
      }
    }

    const rowMeta = e.target.closest('[data-dl-open]');
    if (rowMeta) {
      const row = rowMeta.closest('.dl-pop-row');
      if (row && !row.classList.contains('is-missing') && !row.classList.contains('is-progress')) {
        const id = Number(rowMeta.dataset.dlOpen);
        if (Number.isFinite(id)) {
          try { chrome.downloads.open(id); } catch (_) { toast?.('Не удалось открыть файл'); }
        }
      }
    }
  });

  const onDocPointerDown = (e) => {
    if (!open) return;
    if (wrapEl.contains(e.target)) return;
    setOpen(false);
  };
  const onDocKeyDown = (e) => {
    if (e.key === 'Escape' && open) setOpen(false);
  };
  document.addEventListener('pointerdown', onDocPointerDown, true);
  document.addEventListener('keydown', onDocKeyDown);

  const onChange = () => refresh();
  if (hasApi) {
    try {
      chrome.downloads.onCreated?.addListener(onChange);
      chrome.downloads.onChanged?.addListener(onChange);
      chrome.downloads.onErased?.addListener(onChange);
    } catch (_) {}
  }

  refresh();

  return {
    refresh,
    open: () => setOpen(true),
    toggle: () => setOpen(!open),
    close: () => setOpen(false),
    isOpen: () => open,
    destroy() {
      if (pollTimer) clearInterval(pollTimer);
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      document.removeEventListener('keydown', onDocKeyDown);
      if (hasApi) {
        try {
          chrome.downloads.onCreated?.removeListener(onChange);
          chrome.downloads.onChanged?.removeListener(onChange);
          chrome.downloads.onErased?.removeListener(onChange);
        } catch (_) {}
      }
    },
  };
}
