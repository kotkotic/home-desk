// ============================================================================
// Home Desk v7 — Module 04: Per-Page Themes & Workspaces + Chrome Tab Groups
// Isolated ES module for per-page themeOverride ({ theme, styleId,
// customAccent, wallpaperId, surfaceAlpha } | null) and live chrome.tabGroups
// synchronization (expand active workspace group, collapse inactive ones).
// ============================================================================

import { THEMES, resolveThemeConfig } from './model.js';
import {
  ACCENT_SWATCHES,
  applyCustomAccent,
  deriveAccentTokens,
  normalizeCustomAccent,
} from './accent_oklch.js';
import {
  SURFACE_ALPHA_LAYERS,
  SURFACE_ALPHA_MIN_PCT,
  SURFACE_ALPHA_MAX_PCT,
  applySurfaceAlpha,
  getNativeLayerAlphaPct,
  hasAnySurfaceAlphaOverride,
  normalizeAlphaValue,
  normalizeSurfaceAlpha,
} from './surface_alpha.js';
import { listWallpapers } from './wallpaper_engine.js';

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));

// Chrome chrome.tabGroups.ColorEnum — perceptual swatches aligned with Chrome UI
export const CHROME_GROUP_COLORS = Object.freeze([
  { id: 'grey', label: 'Серый', hex: '#8A93A2' },
  { id: 'blue', label: 'Синий', hex: '#4C8BF5' },
  { id: 'red', label: 'Красный', hex: '#E5534B' },
  { id: 'yellow', label: 'Жёлтый', hex: '#E3B341' },
  { id: 'green', label: 'Зелёный', hex: '#3FB950' },
  { id: 'pink', label: 'Розовый', hex: '#DB61A2' },
  { id: 'purple', label: 'Фиолетовый', hex: '#A371F7' },
  { id: 'cyan', label: 'Бирюзовый', hex: '#39C5CF' },
  { id: 'orange', label: 'Оранжевый', hex: '#F0883E' },
]);

const VALID_GROUP_COLOR_IDS = new Set(CHROME_GROUP_COLORS.map((c) => c.id));

const SVG = {
  palette:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".8" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".8" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".8" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9Z"/></svg>',
  layers:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/></svg>',
  reset:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  check:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  link:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
};

// ---------------------------------------------------------------------------
// 1. Model Normalization (safe for model.js normalizeState & createPage)
// ---------------------------------------------------------------------------

/**
 * Normalizes page.themeOverride into:
 * { theme, styleId, customAccent, wallpaperId, surfaceAlpha } | null
 * Returns null if raw is null/undefined/invalid or represents pure inheritance.
 */
export function normalizePageThemeOverride(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const theme = typeof raw.theme === 'string' && THEMES[raw.theme] ? raw.theme : null;
  let styleId = null;
  if (theme) {
    const th = THEMES[theme];
    const candidate = typeof raw.styleId === 'string' ? raw.styleId : null;
    styleId = candidate && th.styles.some((s) => s.id === candidate)
      ? candidate
      : th.defaultStyle;
  }

  const customAccent = normalizeCustomAccent(raw.customAccent);
  const wallpaperId =
    typeof raw.wallpaperId === 'string' && raw.wallpaperId.trim()
      ? raw.wallpaperId.trim()
      : null;

  const normAlpha =
    raw.surfaceAlpha && typeof raw.surfaceAlpha === 'object'
      ? normalizeSurfaceAlpha(raw.surfaceAlpha)
      : null;
  const surfaceAlpha = normAlpha && hasAnySurfaceAlphaOverride(normAlpha) ? normAlpha : null;

  if (!theme && !customAccent && !wallpaperId && !surfaceAlpha) {
    return null;
  }

  return {
    theme,
    styleId,
    customAccent,
    wallpaperId,
    surfaceAlpha,
  };
}

/**
 * Normalizes page.tabGroup into:
 * { enabled: boolean, title: string, color: ChromeGroupColor | null } | null
 */
export function normalizePageTabGroup(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 48) : '';
  const color =
    typeof raw.color === 'string' && VALID_GROUP_COLOR_IDS.has(raw.color)
      ? raw.color
      : null;
  const enabled = raw.enabled !== false && Boolean(title || color);

  if (!title && !color) return null;
  return { enabled, title, color };
}

/**
 * Checks whether a resolved theme config renders as a dark surface palette.
 */
export function isThemeConfigDark(cfg) {
  if (!cfg) return false;
  if (cfg.themeId === 'gta6' || cfg.themeId === 'liquid' || cfg.themeId === 'nothing') {
    return true;
  }
  return cfg.palette === 'espresso' || cfg.effectiveStyle?.tone === 'dark';
}

/**
 * Merges global state.settings with an active page's themeOverride (if any)
 * without mutating globalSettings.
 */
export function resolveEffectivePageSettings(globalSettings = {}, page = null, now = new Date()) {
  const override = normalizePageThemeOverride(page?.themeOverride);
  if (!override) {
    const cfg = resolveThemeConfig(globalSettings, now);
    return {
      settings: globalSettings,
      override: null,
      hasOverride: false,
      cfg,
      isDark: isThemeConfigDark(cfg),
      wallpaperId: globalSettings?.background?.mediaId || null,
    };
  }

  const baseThemeStyles =
    globalSettings.themeStyles && typeof globalSettings.themeStyles === 'object'
      ? { ...globalSettings.themeStyles }
      : {};

  const effTheme = override.theme || globalSettings.theme || 'clay';
  if (override.theme && override.styleId) {
    baseThemeStyles[override.theme] = override.styleId;
  }

  const effBackground =
    globalSettings.background && typeof globalSettings.background === 'object'
      ? { ...globalSettings.background }
      : { type: 'theme', value: '', mediaId: '' };

  if (override.wallpaperId) {
    effBackground.type = 'media';
    effBackground.mediaId = override.wallpaperId;
  }

  const merged = {
    ...globalSettings,
    theme: effTheme,
    themeStyles: baseThemeStyles,
    customAccent:
      override.customAccent !== null
        ? override.customAccent
        : (override.theme ? null : globalSettings.customAccent ?? null),
    surfaceAlpha: override.surfaceAlpha || globalSettings.surfaceAlpha || null,
    background: effBackground,
  };

  const cfg = resolveThemeConfig(merged, now);
  merged.palette = cfg.palette;

  return {
    settings: merged,
    override,
    hasOverride: true,
    cfg,
    isDark: isThemeConfigDark(cfg),
    wallpaperId: override.wallpaperId || effBackground.mediaId || null,
  };
}

/**
 * Returns visual workspace badge metadata for #pageTabs rendering.
 */
export function getPageWorkspaceIndicator(page, globalSettings = {}) {
  const override = normalizePageThemeOverride(page?.themeOverride);
  const tabGroup = normalizePageTabGroup(page?.tabGroup);
  const hasTheme = Boolean(override);
  const hasGroup = Boolean(tabGroup && tabGroup.enabled);

  let dotColor = null;
  let tooltipParts = [];

  if (override) {
    const eff = resolveEffectivePageSettings(globalSettings, page);
    dotColor = override.customAccent || eff.cfg.effectiveStyle?.accent || null;
    const themeLabel = eff.cfg.theme?.name || eff.cfg.themeId;
    const styleLabel = eff.cfg.selectedStyle?.label || eff.cfg.styleId;
    tooltipParts.push(`Тема: ${themeLabel} · ${styleLabel}`);
  }

  if (hasGroup) {
    const grpSwatch = CHROME_GROUP_COLORS.find((c) => c.id === tabGroup.color);
    if (!dotColor && grpSwatch) dotColor = grpSwatch.hex;
    const grpDesc = [tabGroup.title, grpSwatch?.label].filter(Boolean).join(' · ');
    tooltipParts.push(`Группа вкладок: ${grpDesc}`);
  }

  return {
    hasTheme,
    hasGroup,
    dotColor,
    tooltip: tooltipParts.join(' | '),
  };
}

/**
 * Decorates a rendered .page-tab button inside #pageTabs with a subtle inline
 * workspace color dot and optional Chrome Tab Group link icon (zero overlap).
 */
export function decoratePageTab(btn, page, globalSettings = {}) {
  if (!btn || !page) return;
  const info = getPageWorkspaceIndicator(page, globalSettings);

  btn.classList.toggle('has-ws-theme', info.hasTheme);
  btn.classList.toggle('has-ws-group', info.hasGroup);

  btn.querySelectorAll('.ws-tab-dot, .ws-tab-group-ico').forEach((n) => n.remove());

  if (info.dotColor) {
    const dot = document.createElement('span');
    dot.className = 'ws-tab-dot';
    dot.style.setProperty('--ws-dot', info.dotColor);
    dot.setAttribute('aria-hidden', 'true');
    const nameEl = btn.querySelector('.page-name');
    if (nameEl) {
      btn.insertBefore(dot, nameEl);
    } else {
      btn.appendChild(dot);
    }
  }

  if (info.hasGroup) {
    const ico = document.createElement('span');
    ico.className = 'ws-tab-group-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = SVG.layers;
    const idxEl = btn.querySelector('.page-idx');
    if (idxEl) {
      btn.insertBefore(ico, idxEl);
    } else {
      btn.appendChild(ico);
    }
  }

  if (info.tooltip) {
    const baseTitle = btn.dataset.baseTitle || btn.title || page.name || '';
    btn.dataset.baseTitle = baseTitle;
    btn.title = `${baseTitle} — ${info.tooltip}`;
  }
}

// ---------------------------------------------------------------------------
// 2. Smooth Per-Page Theme Application
// ---------------------------------------------------------------------------

let wsTransitionTimer = 0;

/**
 * Applies a short, hardware-friendly color transition class on <html>
 * strictly for page-switch palette morphing (no transition: all).
 */
export function triggerWorkspaceThemeTransition(rootEl = document.documentElement) {
  if (!rootEl) return;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return;
  }
  rootEl.setAttribute('data-ws-morph', '1');
  if (wsTransitionTimer) clearTimeout(wsTransitionTimer);
  wsTransitionTimer = setTimeout(() => {
    wsTransitionTimer = 0;
    rootEl.removeAttribute('data-ws-morph');
  }, 210);
}

/**
 * Standalone helper to apply effective theme + OKLCH accent + surface alpha
 * directly for a given page (useful when previewing inside the modal or
 * when invoked from newtab.js applyTheme()).
 */
export function applyPageThemeDirect(rootEl, bodyEl, globalSettings, page) {
  if (!rootEl) return null;
  const eff = resolveEffectivePageSettings(globalSettings, page);
  const { settings, cfg, isDark, hasOverride } = eff;

  rootEl.setAttribute('data-theme', cfg.themeId);
  rootEl.setAttribute('data-palette', cfg.palette);
  rootEl.setAttribute('data-relief', settings.relief === 'flat' ? 'flat' : 'tactile');
  rootEl.setAttribute('data-press', settings.press === false ? '0' : '1');
  if (hasOverride) {
    rootEl.setAttribute('data-page-theme-override', '1');
  } else {
    rootEl.removeAttribute('data-page-theme-override');
  }

  if (bodyEl) {
    const isLite = rootEl.getAttribute('data-perf') === 'lite';
    bodyEl.setAttribute('data-grain', !isLite && cfg.themeId === 'clay' && settings.grain !== false ? '1' : '0');
  }

  if (cfg.themeId === 'gta6') {
    rootEl.style.removeProperty('--radius-card');
    const blurPx = Number.isFinite(Number(settings.gtaBlur))
      ? Math.max(0, Math.min(18, Number(settings.gtaBlur)))
      : 7;
    rootEl.style.setProperty('--gta-blur', `${blurPx}px`);
  } else {
    rootEl.style.setProperty(
      '--radius-card',
      `${Math.max(10, Math.min(28, Number(settings.radius) || 20))}px`,
    );
    rootEl.style.removeProperty('--gta-blur');
  }

  applyCustomAccent(rootEl, settings.customAccent, { isDark });
  applySurfaceAlpha(rootEl, settings.surfaceAlpha);
  return eff;
}

// ---------------------------------------------------------------------------
// 3. Live Chrome Tab Groups Synchronization (chrome.tabGroups)
// ---------------------------------------------------------------------------

export function isTabGroupsSupported() {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.tabGroups && typeof chrome.tabGroups.query === 'function')
  );
}

/**
 * Lists Chrome tab groups in the current browser window.
 * Returns [] safely when permission is absent or outside Chrome extension context.
 */
export async function listCurrentWindowTabGroups() {
  if (!isTabGroupsSupported()) return [];
  try {
    let windowId;
    if (chrome.windows && typeof chrome.windows.getCurrent === 'function') {
      const win = await chrome.windows.getCurrent();
      if (win && typeof win.id === 'number') windowId = win.id;
    }
    const queryInfo = typeof windowId === 'number' ? { windowId } : {};
    const groups = await chrome.tabGroups.query(queryInfo);
    return (Array.isArray(groups) ? groups : []).map((g) => ({
      id: g.id,
      title: String(g.title || ''),
      color: g.color || 'grey',
      collapsed: Boolean(g.collapsed),
    }));
  } catch (_) {
    return [];
  }
}

function groupMatchesLink(group, link) {
  if (!group || !link || !link.enabled) return false;
  const wantTitle = (link.title || '').trim().toLowerCase();
  const groupTitle = String(group.title || '').trim().toLowerCase();
  const wantColor = link.color || null;

  if (wantTitle && wantColor) {
    return groupTitle === wantTitle && group.color === wantColor;
  }
  if (wantTitle) {
    return groupTitle === wantTitle;
  }
  if (wantColor) {
    return group.color === wantColor;
  }
  return false;
}

/**
 * Synchronizes Chrome tab groups when switching Home Desk pages:
 * - Expands (collapsed: false) any tab group linked to the active page.
 * - Collapses (collapsed: true) tab groups linked to inactive pages.
 * Never throws if Chrome refuses edits (e.g. user actively dragging a tab).
 */
export async function syncTabGroupsForPage(pages = [], activePageId = null) {
  if (!isTabGroupsSupported() || !Array.isArray(pages) || !pages.length) {
    return { synced: false, expanded: 0, collapsed: 0 };
  }

  const linkedPages = pages
    .map((p) => ({ id: p.id, link: normalizePageTabGroup(p.tabGroup) }))
    .filter((x) => x.link && x.link.enabled);

  if (!linkedPages.length) {
    return { synced: false, expanded: 0, collapsed: 0 };
  }

  const groups = await listCurrentWindowTabGroups();
  if (!groups.length) {
    return { synced: true, expanded: 0, collapsed: 0 };
  }

  const activeEntry = linkedPages.find((x) => x.id === activePageId) || null;
  const expandIds = new Set();
  const collapseIds = new Set();

  if (activeEntry) {
    for (const g of groups) {
      if (groupMatchesLink(g, activeEntry.link)) {
        expandIds.add(g.id);
      }
    }
  }

  for (const entry of linkedPages) {
    if (entry.id === activePageId) continue;
    for (const g of groups) {
      if (!expandIds.has(g.id) && groupMatchesLink(g, entry.link)) {
        collapseIds.add(g.id);
      }
    }
  }

  let expanded = 0;
  let collapsed = 0;

  await Promise.all([
    ...Array.from(expandIds).map(async (gid) => {
      const grp = groups.find((g) => g.id === gid);
      if (grp && !grp.collapsed) return;
      try {
        await chrome.tabGroups.update(gid, { collapsed: false });
        expanded++;
      } catch (_) {}
    }),
    ...Array.from(collapseIds).map(async (gid) => {
      const grp = groups.find((g) => g.id === gid);
      if (grp && grp.collapsed) return;
      try {
        await chrome.tabGroups.update(gid, { collapsed: true });
        collapsed++;
      } catch (_) {}
    }),
  ]);

  return { synced: true, expanded, collapsed };
}

// ---------------------------------------------------------------------------
// 4. Per-Page Theme & Workspace Modal ("Тема этой страницы…")
// ---------------------------------------------------------------------------

/**
 * Opens a clean, token-pure modal to configure page.themeOverride and
 * page.tabGroup for a specific Home Desk page.
 *
 * @param {object} page - Target page object from state.pages
 * @param {object} api  - Host hooks: { getState, applyTheme, applyBackground, renderPages, saveOnly, toast, syncTabGroups }
 */
export async function openPageThemeModal(page, api) {
  if (!page || !api) return;
  document.querySelector('.v7-ws-modal-back')?.remove();

  const state = api.getState();
  const globalSettings = state?.settings || {};
  const isEditingActivePage = state?.activePageId === page.id;

  // Draft copies for live preview & safe Esc cancel
  const initialOverride = normalizePageThemeOverride(page.themeOverride);
  const initialGroup = normalizePageTabGroup(page.tabGroup);

  let modeCustom = Boolean(initialOverride);
  let draftTheme = initialOverride?.theme || globalSettings.theme || 'clay';
  let draftStyleId =
    initialOverride?.styleId ||
    resolveThemeConfig({ ...globalSettings, theme: draftTheme }).styleId;
  let draftAccent = initialOverride?.customAccent || null;
  let draftWallpaperId = initialOverride?.wallpaperId || null;
  let draftWidgetAlpha = initialOverride?.surfaceAlpha?.widgets ?? null;

  let draftGroupEnabled = Boolean(initialGroup?.enabled);
  let draftGroupTitle = initialGroup?.title || '';
  let draftGroupColor = initialGroup?.color || null;

  const [wallpapers, openGroups] = await Promise.all([
    listWallpapers().catch(() => []),
    listCurrentWindowTabGroups(),
  ]);

  const buildDraftOverride = () => {
    if (!modeCustom) return null;
    const surfaceAlpha =
      draftWidgetAlpha !== null
        ? { widgets: draftWidgetAlpha, modals: null, menus: null, panels: null }
        : null;
    return normalizePageThemeOverride({
      theme: draftTheme,
      styleId: draftStyleId,
      customAccent: draftAccent,
      wallpaperId: draftWallpaperId,
      surfaceAlpha,
    });
  };

  const buildDraftGroup = () => {
    if (!draftGroupEnabled) return null;
    return normalizePageTabGroup({
      enabled: true,
      title: draftGroupTitle,
      color: draftGroupColor,
    });
  };

  const back = document.createElement('div');
  back.className = 'dialog-back v7-ws-modal-back';

  const box = document.createElement('div');
  box.className = 'dialog v7-ws-modal';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', `Тема страницы «${page.name}»`);

  const tabGroupsAvailable = isTabGroupsSupported();

  box.innerHTML = `
    <div class="dialog-head v7-ws-head">
      <div class="v7-ws-head-title">
        <span class="v7-ws-head-ico" aria-hidden="true">${SVG.palette}</span>
        <div>
          <h3>Тема страницы · ${esc(page.icon || '🏠')} ${esc(page.name)}</h3>
          <p class="v7-ws-subtitle">Индивидуальная палитра, OKLCH-акцент и связка с группой вкладок Chrome</p>
        </div>
      </div>
      <button type="button" class="v7-ws-close" aria-label="Закрыть">${SVG.close}</button>
    </div>

    <div class="v7-ws-body">
      <aside class="v7-ws-rail">
        <div class="v7-ws-preview" id="v7WsPreview"></div>

        <div class="v7-ws-mode-switch" role="radiogroup" aria-label="Режим темы страницы">
          <button type="button" class="v7-ws-mode-btn${!modeCustom ? ' active' : ''}" data-mode="global" role="radio" aria-checked="${!modeCustom}">
            Как глобальная
          </button>
          <button type="button" class="v7-ws-mode-btn${modeCustom ? ' active' : ''}" data-mode="custom" role="radio" aria-checked="${modeCustom}">
            Своя тема
          </button>
        </div>

        <div class="v7-ws-meta-box" id="v7WsContrastInfo"></div>
      </aside>

      <div class="v7-ws-pane">
        <section class="v7-ws-section" id="v7WsThemeSection">
          <div class="v7-ws-sec-label">Тема и стиль</div>
          <div class="v7-ws-theme-grid" id="v7WsThemeGrid"></div>
          <div class="v7-ws-style-row" id="v7WsStyleRow"></div>

          <div class="v7-ws-sec-label">OKLCH-акцент страницы</div>
          <div class="v7-ws-accent-row" id="v7WsAccentRow"></div>

          <div class="v7-ws-split-controls">
            <div class="v7-ws-field">
              <div class="v7-ws-field-head">
                <label for="v7WsAlphaRange">Прозрачность виджетов</label>
                <span class="v7-ws-mono-val" id="v7WsAlphaVal">По теме</span>
              </div>
              <div class="v7-ws-slider-wrap">
                <input id="v7WsAlphaRange" type="range" min="${SURFACE_ALPHA_MIN_PCT}" max="${SURFACE_ALPHA_MAX_PCT}" step="1" />
                <button type="button" class="v7-ws-mini-btn" id="v7WsAlphaReset" title="Сбросить прозрачность">Авто</button>
              </div>
            </div>

            <div class="v7-ws-field">
              <div class="v7-ws-field-head">
                <label for="v7WsWallSelect">Обои страницы</label>
              </div>
              <div class="v7-ws-select-well">
                <select id="v7WsWallSelect"></select>
              </div>
            </div>
          </div>
        </section>

        <section class="v7-ws-section v7-ws-group-section">
          <div class="v7-ws-sec-head">
            <div class="v7-ws-sec-label-inline">
              <span class="v7-ws-sec-ico" aria-hidden="true">${SVG.link}</span>
              <span>Синхронизация с группой вкладок Chrome</span>
            </div>
            <label class="v7-ws-switch">
              <input type="checkbox" id="v7WsGroupToggle" ${draftGroupEnabled ? 'checked' : ''} ${!tabGroupsAvailable ? 'disabled' : ''} />
              <span class="v7-ws-switch-track"><span class="v7-ws-switch-thumb"></span></span>
            </label>
          </div>

          ${!tabGroupsAvailable
            ? '<p class="v7-ws-hint">Добавьте разрешение <code>"tabGroups"</code> в <code>manifest.json</code> для автоматического разворачивания и сворачивания групп вкладок.</p>'
            : `<div class="v7-ws-group-fields" id="v7WsGroupFields">
                ${openGroups.length
                  ? `<div class="v7-ws-detected">
                      <span class="v7-ws-detected-lbl">Открытые группы:</span>
                      <div class="v7-ws-detected-pills" id="v7WsDetectedPills"></div>
                    </div>`
                  : ''}
                <div class="v7-ws-group-inputs">
                  <div class="v7-ws-input-well">
                    <input type="text" id="v7WsGroupTitle" maxlength="48" placeholder="Имя группы вкладок (например, Code или Study)" value="${esc(draftGroupTitle)}" />
                  </div>
                </div>
                <div class="v7-ws-group-colors" id="v7WsGroupColors" role="radiogroup" aria-label="Цвет группы вкладок Chrome"></div>
                <p class="v7-ws-hint">При переходе на эту страницу привязанная группа вкладок развернётся, а остальные привязанные группы свернутся.</p>
              </div>`}
        </section>
      </div>
    </div>

    <div class="v7-ws-foot">
      <button type="button" class="v7-ws-btn-ghost" id="v7WsResetAll">
        <span aria-hidden="true">${SVG.reset}</span>
        <span>Сбросить страницу</span>
      </button>
      <div class="v7-ws-foot-right">
        <button type="button" class="v7-ws-btn-ghost" id="v7WsCancel">Отмена</button>
        <button type="button" class="v7-ws-btn-primary" id="v7WsSave">
          <span aria-hidden="true">${SVG.check}</span>
          <span>Сохранить</span>
        </button>
      </div>
    </div>
  `;

  back.appendChild(box);
  document.body.appendChild(back);
  requestAnimationFrame(() => back.classList.add('open'));

  const previewEl = box.querySelector('#v7WsPreview');
  const contrastEl = box.querySelector('#v7WsContrastInfo');
  const themeSection = box.querySelector('#v7WsThemeSection');
  const themeGrid = box.querySelector('#v7WsThemeGrid');
  const styleRow = box.querySelector('#v7WsStyleRow');
  const accentRow = box.querySelector('#v7WsAccentRow');
  const alphaRange = box.querySelector('#v7WsAlphaRange');
  const alphaVal = box.querySelector('#v7WsAlphaVal');
  const alphaReset = box.querySelector('#v7WsAlphaReset');
  const wallSelect = box.querySelector('#v7WsWallSelect');
  const groupToggle = box.querySelector('#v7WsGroupToggle');
  const groupFields = box.querySelector('#v7WsGroupFields');
  const groupTitleInp = box.querySelector('#v7WsGroupTitle');
  const groupColorsEl = box.querySelector('#v7WsGroupColors');
  const detectedPillsEl = box.querySelector('#v7WsDetectedPills');

  // Populate wallpaper select
  const wallOpts = [
    '<option value="">Как в глобальных настройках</option>',
    ...wallpapers.map(
      (w) =>
        `<option value="${esc(w.id)}"${draftWallpaperId === w.id ? ' selected' : ''}>${esc(w.name || w.id)}</option>`,
    ),
  ];
  wallSelect.innerHTML = wallOpts.join('');
  wallSelect.value = draftWallpaperId || '';

  function syncPreviewAndLiveTheme() {
    const draftOverride = buildDraftOverride();
    const fakePage = { ...page, themeOverride: draftOverride };
    const eff = resolveEffectivePageSettings(globalSettings, fakePage);
    const st = eff.cfg.effectiveStyle;
    const prev = st.preview || {
      desk: '#1C1917',
      panel: '#25211E',
      card: '#2F2A26',
      accent: '#6E5CB4',
      ink: '#F2EBE3',
    };
    const accentHex = eff.settings.customAccent || prev.accent;
    const tokens = deriveAccentTokens(accentHex, { isDark: eff.isDark });
    const accentInk = tokens?.ink || '#FFFFFF';

    previewEl.style.background = prev.desk;
    previewEl.innerHTML = `
      <div class="v7-ws-prev-bar" style="background:${prev.panel};color:${prev.ink}">
        <span class="v7-ws-prev-tab" style="background:${accentHex};color:${accentInk}">
          ${esc(page.icon || '🏠')} ${esc(page.name)}
        </span>
        <span class="v7-ws-prev-pill" style="background:${prev.card};opacity:.7"></span>
      </div>
      <div class="v7-ws-prev-grid">
        <div class="v7-ws-prev-card" style="background:${prev.card};color:${prev.ink}">
          <span class="v7-ws-prev-line" style="background:${prev.ink};opacity:.72;width:54%"></span>
          <span class="v7-ws-prev-line" style="background:${prev.ink};opacity:.28;width:80%"></span>
          <span class="v7-ws-prev-chip" style="background:${accentHex};color:${accentInk}">OKLCH</span>
        </div>
        <div class="v7-ws-prev-card" style="background:${prev.card};color:${prev.ink}">
          <span class="v7-ws-prev-dot" style="background:${accentHex}"></span>
          <span class="v7-ws-prev-line" style="background:${prev.ink};opacity:.42;width:68%"></span>
        </div>
      </div>
    `;

    const contrastTxt = tokens
      ? `Контраст текста акцента: <strong>${tokens.contrast}:1</strong> (WCAG AA)`
      : 'Используется нативный акцент темы';
    contrastEl.innerHTML = `
      <div class="v7-ws-meta-row"><span>Тема</span><strong>${esc(eff.cfg.theme.name)} · ${esc(eff.cfg.selectedStyle.label)}</strong></div>
      <div class="v7-ws-meta-row"><span>Режим</span><strong>${modeCustom ? 'Своя для страницы' : 'Глобальная'}</strong></div>
      <div class="v7-ws-meta-note">${contrastTxt}</div>
    `;

    themeSection.classList.toggle('is-disabled', !modeCustom);

    // Sync slider position
    const nativePct = getNativeLayerAlphaPct(eff.cfg.themeId, eff.cfg.palette, 'widgets');
    const pct = draftWidgetAlpha !== null ? Math.round(draftWidgetAlpha * 100) : nativePct;
    alphaRange.value = String(pct);
    alphaVal.textContent = draftWidgetAlpha !== null ? `${pct}%` : `Авто (${nativePct}%)`;
    alphaReset.disabled = draftWidgetAlpha === null;

    // Live preview on the actual active board
    if (isEditingActivePage) {
      triggerWorkspaceThemeTransition(document.documentElement);
      applyPageThemeDirect(document.documentElement, document.body, globalSettings, fakePage);
    }
  }

  function renderThemeChoices() {
    themeGrid.innerHTML = Object.values(THEMES)
      .map((th) => {
        const active = draftTheme === th.id;
        const swatches = (th.styles[0]?.swatches || [])
          .map((c) => `<i style="background:${esc(c)}"></i>`)
          .join('');
        return `
          <button type="button" class="v7-ws-theme-card${active ? ' active' : ''}" data-theme-id="${esc(th.id)}" aria-pressed="${active}">
            <span class="v7-ws-theme-swatches">${swatches}</span>
            <span class="v7-ws-theme-name">${esc(th.name)}</span>
          </button>`;
      })
      .join('');

    const th = THEMES[draftTheme] || THEMES.clay;
    if (!th.styles.some((s) => s.id === draftStyleId)) {
      draftStyleId = th.defaultStyle;
    }
    styleRow.innerHTML = th.styles
      .map((st) => {
        const active = draftStyleId === st.id;
        return `
          <button type="button" class="v7-ws-style-pill${active ? ' active' : ''}" data-style-id="${esc(st.id)}" aria-pressed="${active}">
            <span class="v7-ws-style-dot" style="background:${esc(st.accent)}"></span>
            <span>${esc(st.label)}</span>
          </button>`;
      })
      .join('');
  }

  function renderAccentChoices() {
    const isNative = !draftAccent;
    const swHtml = ACCENT_SWATCHES.map((sw) => {
      const active = draftAccent === sw.hex;
      return `
        <button type="button" class="v7-ws-swatch${active ? ' active' : ''}" data-hex="${esc(sw.hex)}" title="${esc(sw.name)} (${esc(sw.hex)})" aria-label="${esc(sw.name)}" aria-pressed="${active}">
          <span style="background:${esc(sw.hex)}"></span>
        </button>`;
    }).join('');

    accentRow.innerHTML = `
      <button type="button" class="v7-ws-accent-auto${isNative ? ' active' : ''}" data-hex="" aria-pressed="${isNative}">По теме</button>
      ${swHtml}
      <label class="v7-ws-color-pick" title="Свой HEX-цвет">
        <input type="color" id="v7WsCustomColor" value="${esc(draftAccent || '#6E5CB4')}" aria-label="Выбрать произвольный акцент" />
        <span>HEX</span>
      </label>
    `;
  }

  function renderGroupControls() {
    if (!tabGroupsAvailable || !groupFields) return;
    groupFields.classList.toggle('is-disabled', !draftGroupEnabled);

    if (detectedPillsEl) {
      detectedPillsEl.innerHTML = openGroups
        .map((g) => {
          const sw = CHROME_GROUP_COLORS.find((c) => c.id === g.color);
          const lbl = g.title || sw?.label || g.color;
          const active =
            draftGroupTitle.toLowerCase() === g.title.toLowerCase() &&
            draftGroupColor === g.color;
          return `
            <button type="button" class="v7-ws-detected-pill${active ? ' active' : ''}" data-g-title="${esc(g.title)}" data-g-color="${esc(g.color)}">
              <i style="background:${esc(sw?.hex || '#8A93A2')}"></i>
              <span>${esc(lbl)}</span>
            </button>`;
        })
        .join('');
    }

    if (groupColorsEl) {
      groupColorsEl.innerHTML = `
        <button type="button" class="v7-ws-gcolor-any${!draftGroupColor ? ' active' : ''}" data-gcolor="" aria-checked="${!draftGroupColor}" role="radio">Любой</button>
        ${CHROME_GROUP_COLORS.map((c) => {
          const active = draftGroupColor === c.id;
          return `
            <button type="button" class="v7-ws-gcolor-dot${active ? ' active' : ''}" data-gcolor="${c.id}" title="${esc(c.label)}" aria-label="${esc(c.label)}" aria-checked="${active}" role="radio">
              <span style="background:${c.hex}"></span>
            </button>`;
        }).join('')}
      `;
    }
  }

  renderThemeChoices();
  renderAccentChoices();
  renderGroupControls();
  syncPreviewAndLiveTheme();

  // Event bindings
  box.querySelectorAll('.v7-ws-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      modeCustom = btn.dataset.mode === 'custom';
      box.querySelectorAll('.v7-ws-mode-btn').forEach((b) => {
        const isAct = (b.dataset.mode === 'custom') === modeCustom;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-checked', String(isAct));
      });
      syncPreviewAndLiveTheme();
    });
  });

  themeGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-id]');
    if (!btn) return;
    modeCustom = true;
    box.querySelector('[data-mode="custom"]')?.classList.add('active');
    box.querySelector('[data-mode="global"]')?.classList.remove('active');
    draftTheme = btn.dataset.themeId;
    draftStyleId = THEMES[draftTheme]?.defaultStyle || 'sand';
    renderThemeChoices();
    syncPreviewAndLiveTheme();
  });

  styleRow.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-style-id]');
    if (!btn) return;
    modeCustom = true;
    draftStyleId = btn.dataset.styleId;
    renderThemeChoices();
    syncPreviewAndLiveTheme();
  });

  accentRow.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hex]');
    if (!btn) return;
    modeCustom = true;
    draftAccent = btn.dataset.hex ? normalizeCustomAccent(btn.dataset.hex) : null;
    renderAccentChoices();
    syncPreviewAndLiveTheme();
  });

  accentRow.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'v7WsCustomColor') {
      modeCustom = true;
      draftAccent = normalizeCustomAccent(e.target.value);
      accentRow.querySelectorAll('.v7-ws-swatch, .v7-ws-accent-auto').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });
      syncPreviewAndLiveTheme();
    }
  });

  alphaRange.addEventListener('input', () => {
    modeCustom = true;
    draftWidgetAlpha = normalizeAlphaValue(Number(alphaRange.value));
    syncPreviewAndLiveTheme();
  });

  alphaReset.addEventListener('click', () => {
    draftWidgetAlpha = null;
    syncPreviewAndLiveTheme();
  });

  wallSelect.addEventListener('change', () => {
    modeCustom = true;
    draftWallpaperId = wallSelect.value || null;
    syncPreviewAndLiveTheme();
  });

  groupToggle?.addEventListener('change', () => {
    draftGroupEnabled = Boolean(groupToggle.checked);
    renderGroupControls();
  });

  groupTitleInp?.addEventListener('input', () => {
    draftGroupTitle = groupTitleInp.value;
    if (draftGroupTitle.trim() && !draftGroupEnabled && groupToggle && !groupToggle.disabled) {
      draftGroupEnabled = true;
      groupToggle.checked = true;
      renderGroupControls();
    }
  });

  groupColorsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-gcolor]');
    if (!btn) return;
    draftGroupColor = btn.dataset.gcolor || null;
    if (draftGroupColor && !draftGroupEnabled && groupToggle && !groupToggle.disabled) {
      draftGroupEnabled = true;
      groupToggle.checked = true;
    }
    renderGroupControls();
  });

  detectedPillsEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-g-color]');
    if (!btn) return;
    draftGroupEnabled = true;
    if (groupToggle) groupToggle.checked = true;
    draftGroupTitle = btn.dataset.gTitle || '';
    draftGroupColor = btn.dataset.gColor || null;
    if (groupTitleInp) groupTitleInp.value = draftGroupTitle;
    renderGroupControls();
  });

  function closeModal(restorePreview) {
    document.removeEventListener('keydown', onKeyDown, true);
    if (restorePreview && isEditingActivePage) {
      api.applyTheme?.();
    }
    back.classList.remove('open');
    setTimeout(() => back.remove(), 160);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeModal(true);
    }
  }
  document.addEventListener('keydown', onKeyDown, true);

  box.querySelector('.v7-ws-close')?.addEventListener('click', () => closeModal(true));
  box.querySelector('#v7WsCancel')?.addEventListener('click', () => closeModal(true));
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back) closeModal(true);
  });

  box.querySelector('#v7WsResetAll')?.addEventListener('click', () => {
    modeCustom = false;
    draftAccent = null;
    draftWallpaperId = null;
    draftWidgetAlpha = null;
    draftGroupEnabled = false;
    draftGroupTitle = '';
    draftGroupColor = null;
    if (groupToggle) groupToggle.checked = false;
    if (groupTitleInp) groupTitleInp.value = '';
    wallSelect.value = '';
    box.querySelector('[data-mode="global"]')?.click();
    renderAccentChoices();
    renderGroupControls();
    syncPreviewAndLiveTheme();
  });

  box.querySelector('#v7WsSave')?.addEventListener('click', () => {
    page.themeOverride = buildDraftOverride();
    page.tabGroup = buildDraftGroup();
    closeModal(false);
    triggerWorkspaceThemeTransition(document.documentElement);
    api.applyTheme?.();
    api.applyBackground?.();
    api.renderPages?.();
    api.saveOnly?.();
    if (isEditingActivePage) {
      syncTabGroupsForPage(state.pages, state.activePageId);
    }
    api.toast?.(
      page.themeOverride
        ? `Тема пространства «${page.name}» сохранена`
        : `Страница «${page.name}» использует глобальную тему`,
    );
  });
}

// ---------------------------------------------------------------------------
// 5. Controller Factory for newtab.js
// ---------------------------------------------------------------------------

/**
 * Creates a self-contained Workspace controller to wire into newtab.js.
 */
export function createPageWorkspacesController(api) {
  let lastSyncedPageId = null;

  function onPageActivated(pageId, { animate = true } = {}) {
    const state = api.getState?.();
    if (!state) return;
    if (animate && lastSyncedPageId && lastSyncedPageId !== pageId) {
      triggerWorkspaceThemeTransition(document.documentElement);
    }
    lastSyncedPageId = pageId;
    syncTabGroupsForPage(state.pages || [], pageId);
  }

  return {
    normalizePageThemeOverride,
    normalizePageTabGroup,
    resolveEffectivePageSettings: (page) =>
      resolveEffectivePageSettings(api.getState?.()?.settings || {}, page),
    decoratePageTab: (btn, page) =>
      decoratePageTab(btn, page, api.getState?.()?.settings || {}),
    openPageThemeModal: (page) => openPageThemeModal(page, api),
    onPageActivated,
    syncTabGroups: () => {
      const s = api.getState?.();
      if (!s) return Promise.resolve({ synced: false, expanded: 0, collapsed: 0 });
      return syncTabGroupsForPage(s.pages || [], s.activePageId);
    },
  };
}
