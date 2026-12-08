// =========================================================================
// Home Desk v7.2 — Reader Mode Overlay (Lazy-Injected Shadow DOM)
// Cleans page clutter (ads, sidebars, popups, nav) and renders readable text
// with font family, font size, column width, and color mode controls.
// =========================================================================
(() => {
  'use strict';
  if (window !== window.top) return;
  if (window.__HD_READER_MODE_INSTALLED) return;
  window.__HD_READER_MODE_INSTALLED = true;

  const PREFS_KEY = 'hd:v7:reader_prefs';
  const HOST_ID = 'hd-reader-mode-host';

  let isOpen = false;
  let host = null;
  let shadow = null;
  let unwatchTheme = null;
  let prefs = { font: 'serif', size: 18, width: 720, theme: 'auto' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function loadPrefs() {
    return new Promise((resolve) => {
      try {
        chrome.storage?.local?.get(PREFS_KEY, (r) => {
          if (!chrome.runtime?.lastError && r?.[PREFS_KEY]) {
            prefs = { ...prefs, ...r[PREFS_KEY] };
          }
          resolve(prefs);
        });
      } catch (_) { resolve(prefs); }
    });
  }

  function savePrefs() {
    try { chrome.storage?.local?.set({ [PREFS_KEY]: prefs }); } catch (_) {}
  }

  function scoreBlock(el) {
    if (!el || el.nodeType !== 1) return -1;
    const tag = el.tagName.toLowerCase();
    if (['nav', 'aside', 'footer', 'header', 'form', 'script', 'style', 'noscript'].includes(tag)) return -1;
    const cls = `${el.className || ''} ${el.id || ''}`.toLowerCase();
    if (/(sidebar|menu|nav|footer|header|comment|promo|banner|cookie|popup|modal|social|share)/.test(cls)) return -1;
    const text = (el.innerText || '').trim();
    if (text.length < 220) return 0;
    const pCount = el.querySelectorAll('p').length;
    const linkLen = Array.from(el.querySelectorAll('a')).reduce((s, a) => s + (a.innerText || '').length, 0);
    const density = 1 - Math.min(0.9, linkLen / Math.max(1, text.length));
    return (text.length * density) + pCount * 80 + (tag === 'article' ? 800 : (tag === 'main' ? 400 : 0));
  }

  function extractArticle() {
    const candidates = Array.from(document.querySelectorAll('article, main, [role="main"], .post-content, .article-body, .entry-content, section, div'));
    let bestEl = null;
    let bestScore = 0;
    for (const el of candidates) {
      const s = scoreBlock(el);
      if (s > bestScore) { bestScore = s; bestEl = el; }
    }
    if (!bestEl) bestEl = document.body;

    const clone = bestEl.cloneNode(true);
    clone.querySelectorAll('script, style, noscript, iframe, nav, aside, footer, form, button, input, select, svg[width="0"], [aria-hidden="true"], [class*="ad-"], [class*="ads"], [class*="banner"], [class*="promo"], [class*="sidebar"], [class*="popup"], [class*="modal"], [class*="cookie"], [class*="share"], [class*="comment"]').forEach((n) => n.remove());

    // Strip inline styles/events and resolve relative URLs
    clone.querySelectorAll('*').forEach((n) => {
      n.removeAttribute('style');
      n.removeAttribute('class');
      for (const attr of Array.from(n.attributes)) {
        if (attr.name.startsWith('on')) n.removeAttribute(attr.name);
      }
      if (n.tagName === 'IMG') {
        const src = n.getAttribute('src') || n.getAttribute('data-src') || '';
        if (src) {
          try { n.src = new URL(src, location.href).href; } catch (_) {}
        } else {
          n.remove();
        }
      }
      if (n.tagName === 'A' && n.getAttribute('href')) {
        try {
          n.href = new URL(n.getAttribute('href'), location.href).href;
          n.target = '_blank';
          n.rel = 'noopener noreferrer';
        } catch (_) {}
      }
    });

    const title = (document.querySelector('h1')?.innerText || document.title || '').trim();
    const plain = (clone.innerText || '').trim();
    const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
    const mins = Math.max(1, Math.round(words / 210));
    return {
      title,
      host: location.hostname.replace(/^www\./, ''),
      meta: `${words} слов · ~${mins} мин чтения`,
      html: clone.innerHTML,
    };
  }

  function closeReader() {
    if (!isOpen) return;
    isOpen = false;
    window.removeEventListener('keydown', onKeyDown, true);
    if (typeof unwatchTheme === 'function') {
      try { unwatchTheme(); } catch (_) {}
      unwatchTheme = null;
    }
    if (host) {
      host.remove();
      host = null;
      shadow = null;
    }
    document.documentElement.style.overflow = '';
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeReader();
    }
  }

  function applyReaderPrefs() {
    if (!shadow) return;
    const root = shadow.querySelector('.rm-root');
    if (!root) return;
    root.dataset.rmTheme = prefs.theme || 'auto';
    root.dataset.font = prefs.font;
    root.style.setProperty('--rm-size', `${prefs.size}px`);
    root.style.setProperty('--rm-width', `${prefs.width}px`);
    const szLbl = shadow.querySelector('.rm-size-lbl');
    if (szLbl) szLbl.textContent = `${prefs.size}px`;
    shadow.querySelectorAll('[data-font]').forEach((b) => b.classList.toggle('is-active', b.dataset.font === prefs.font));
    shadow.querySelectorAll('[data-rm-theme]').forEach((b) => b.classList.toggle('is-active', b.dataset.rmTheme === (prefs.theme || 'auto')));
    shadow.querySelectorAll('[data-rm-width]').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.rmWidth) === prefs.width));
  }

  async function openReader() {
    if (isOpen) return;
    await loadPrefs();
    const art = extractArticle();
    isOpen = true;

    const kit = window.HDOverlayThemeKit || null;
    const kitCss = kit ? kit.getBaseCss() : '';

    host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483646;';
    shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        ${kitCss}
        .rm-root {
          --rm-bg: var(--hd-bg, #0A0A0B);
          --rm-ink: var(--hd-text-1, #F3F4F6);
          --rm-ink-2: var(--hd-text-2, #B6BAC4);
          --rm-muted: var(--hd-text-muted, #7C818E);
          --rm-bdr: var(--hd-hairline, rgba(255,255,255,0.12));
          --rm-bar: color-mix(in srgb, var(--hd-surface-1, #111113) 90%, transparent);
          --rm-pill-bg: var(--hd-surface-2, rgba(255,255,255,0.06));
          --rm-link: var(--hd-accent, #3B82F6);
          --rm-font: Georgia, "Times New Roman", serif;
          --rm-size: 18px; --rm-width: 720px;
          position: fixed; inset: 0; overflow-y: auto; background: var(--rm-bg); color: var(--rm-ink);
          font-family: var(--rm-font);
          font-variant-numeric: tabular-nums;
          -webkit-font-smoothing: antialiased;
        }
        .rm-root[data-rm-theme="light"] {
          --rm-bg: #FFFFFF; --rm-ink: #171717; --rm-ink-2: #3A3A3A; --rm-muted: #666666;
          --rm-bdr: rgba(0,0,0,0.11); --rm-bar: rgba(255,255,255,0.92);
          --rm-pill-bg: rgba(0,0,0,0.045); --rm-link: #2563EB;
          color-scheme: light;
        }
        .rm-root[data-rm-theme="paper"] {
          --rm-bg: #F6EFE2; --rm-ink: #27211A; --rm-ink-2: #4A4035; --rm-muted: #726554;
          --rm-bdr: rgba(39,33,26,0.13); --rm-bar: rgba(246,239,226,0.94);
          --rm-pill-bg: rgba(39,33,26,0.055); --rm-link: #C64123;
          color-scheme: light;
        }
        .rm-root[data-rm-theme="dark"] {
          --rm-bg: #111216; --rm-ink: #EBEDF2; --rm-ink-2: #B9BFC9; --rm-muted: #868C9B;
          --rm-bdr: rgba(255,255,255,0.12); --rm-bar: rgba(20,22,28,0.92);
          --rm-pill-bg: rgba(255,255,255,0.06); --rm-link: #60A5FA;
          color-scheme: dark;
        }
        .rm-root[data-font="sans"] { --rm-font: var(--hd-font-sans, Inter, system-ui, -apple-system, sans-serif); }
        .rm-root[data-font="serif"] { --rm-font: Georgia, Cambria, "Times New Roman", serif; }
        .rm-root[data-font="mono"] { --rm-font: var(--hd-font-mono, "JetBrains Mono", ui-monospace, monospace); }
        .rm-progress {
          position: fixed; top: 0; left: 0; right: 0; height: 2px; z-index: 20;
          background: transparent; pointer-events: none;
        }
        .rm-progress-fill {
          width: 100%; height: 100%; background: var(--hd-accent, var(--rm-link));
          transform-origin: left center; transform: scaleX(0);
          transition: transform 80ms linear;
        }
        .rm-bar {
          position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between;
          gap: 10px; flex-wrap: wrap; padding: 10px 22px;
          background: var(--rm-bar);
          backdrop-filter: blur(18px) saturate(1.25);
          -webkit-backdrop-filter: blur(18px) saturate(1.25);
          border-bottom: 1px solid var(--rm-bdr);
          font-family: var(--hd-font-sans, Inter, system-ui, sans-serif);
        }
        .rm-ctrl-group {
          display: inline-flex; align-items: center; gap: 3px; padding: 2px;
          border-radius: calc(var(--hd-radius-chip, 6px) + 3px);
          border: 1px solid var(--rm-bdr);
          background: var(--rm-pill-bg);
        }
        .rm-btn {
          height: 28px; padding: 0 10px; border-radius: var(--hd-radius-chip, 6px);
          border: 1px solid transparent;
          background: transparent; color: var(--rm-ink); font-size: 12px; font-weight: 600; cursor: pointer;
          font-family: var(--hd-font-sans, Inter, system-ui, sans-serif);
          font-variant-numeric: tabular-nums;
          transition: transform 140ms var(--hd-ease-out, ease), background-color 140ms ease, border-color 140ms ease, color 140ms ease;
        }
        .rm-btn:hover { background: color-mix(in srgb, var(--rm-ink) 8%, transparent); }
        .rm-btn:active { transform: var(--hd-press-transform, scale(0.97)); }
        .rm-btn:focus-visible { outline: 2px solid var(--hd-accent, var(--rm-link)); outline-offset: 1px; }
        .rm-btn.is-active {
          background: var(--hd-accent, var(--rm-ink));
          color: var(--hd-accent-ink, var(--rm-bg));
          border-color: var(--hd-accent, var(--rm-ink));
        }
        .rm-root[data-rm-theme="light"] .rm-btn.is-active,
        .rm-root[data-rm-theme="paper"] .rm-btn.is-active,
        .rm-root[data-rm-theme="dark"] .rm-btn.is-active {
          background: var(--rm-ink); color: var(--rm-bg); border-color: var(--rm-ink);
        }
        .rm-close {
          border-color: var(--rm-bdr);
          background: var(--rm-pill-bg);
        }
        .rm-article {
          max-width: min(var(--rm-width), calc(100vw - 32px));
          margin: 40px auto 88px; padding: 0 24px;
          font-size: var(--rm-size); line-height: 1.72;
        }
        .rm-host {
          font-family: var(--hd-font-sans, Inter, system-ui, sans-serif);
          font-size: 12.5px; color: var(--rm-muted); margin-bottom: 10px;
          font-variant-numeric: tabular-nums;
        }
        .rm-title {
          font-size: clamp(26px, 3.6vw, 38px); line-height: 1.2; font-weight: 750;
          letter-spacing: -0.02em; margin: 0 0 26px; color: var(--rm-ink);
        }
        .rm-body { color: var(--rm-ink); }
        .rm-body img { max-width: 100%; height: auto; border-radius: var(--hd-radius-inner, 8px); margin: 16px 0; display: block; }
        .rm-body p { margin: 0 0 18px; max-width: 68ch; }
        .rm-body h1, .rm-body h2, .rm-body h3 { line-height: 1.3; margin: 28px 0 12px; color: var(--rm-ink); }
        .rm-body pre, .rm-body code {
          font-family: var(--hd-font-mono, ui-monospace, monospace);
          background: color-mix(in srgb, var(--rm-ink) 8%, transparent);
          border-radius: var(--hd-radius-chip, 6px); padding: 2px 5px;
        }
        .rm-body pre { padding: 14px 16px; overflow-x: auto; border: 1px solid var(--rm-bdr); }
        .rm-body blockquote {
          margin: 18px 0; padding: 8px 16px; border-left: 3px solid var(--hd-accent, var(--rm-muted));
          color: var(--rm-ink-2);
        }
        .rm-body a { color: var(--rm-link); text-underline-offset: 3px; }
      </style>
      <div class="hd-ov-root rm-root">
        <div class="rm-progress" aria-hidden="true"><div class="rm-progress-fill"></div></div>
        <header class="rm-bar hd-ov-head">
          <div class="rm-ctrl-group">
            <button type="button" class="rm-btn" data-font="sans">Sans</button>
            <button type="button" class="rm-btn" data-font="serif">Serif</button>
            <button type="button" class="rm-btn" data-font="mono">Mono</button>
          </div>
          <div class="rm-ctrl-group">
            <button type="button" class="rm-btn" data-sz="-2">A-</button>
            <span class="rm-size-lbl" style="font-size:12px;padding:0 6px;font-variant-numeric:tabular-nums">18px</span>
            <button type="button" class="rm-btn" data-sz="2">A+</button>
          </div>
          <div class="rm-ctrl-group">
            <button type="button" class="rm-btn" data-rm-width="620">Узко</button>
            <button type="button" class="rm-btn" data-rm-width="720">Средне</button>
            <button type="button" class="rm-btn" data-rm-width="880">Широко</button>
          </div>
          <div class="rm-ctrl-group">
            <button type="button" class="rm-btn" data-rm-theme="auto">Тема</button>
            <button type="button" class="rm-btn" data-rm-theme="light">Светлая</button>
            <button type="button" class="rm-btn" data-rm-theme="paper">Сепия</button>
            <button type="button" class="rm-btn" data-rm-theme="dark">Тёмная</button>
          </div>
          <button type="button" class="rm-btn rm-close">Закрыть (Esc)</button>
        </header>
        <article class="rm-article">
          <div class="rm-host">${esc(art.host)} · ${esc(art.meta)}</div>
          <h1 class="rm-title">${esc(art.title)}</h1>
          <div class="rm-body">${art.html}</div>
        </article>
      </div>
    `;

    const rmRoot = shadow.querySelector('.rm-root');
    const progFill = shadow.querySelector('.rm-progress-fill');
    rmRoot.addEventListener('scroll', () => {
      const maxScroll = Math.max(1, rmRoot.scrollHeight - rmRoot.clientHeight);
      const ratio = Math.max(0, Math.min(1, rmRoot.scrollTop / maxScroll));
      if (progFill) progFill.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }, { passive: true });

    if (kit) {
      kit.applyToRoot(rmRoot, kit.resolveFallbackTheme());
      kit.fetchThemeCtx().then((ctx) => {
        if (isOpen && rmRoot.isConnected) kit.applyToRoot(rmRoot, ctx);
      });
      unwatchTheme = kit.watchTheme(rmRoot);
    }

    shadow.querySelector('.rm-bar').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('rm-close')) { closeReader(); return; }
      if (b.dataset.font) prefs.font = b.dataset.font;
      if (b.dataset.sz) prefs.size = Math.max(13, Math.min(28, prefs.size + Number(b.dataset.sz)));
      if (b.dataset.rmWidth) prefs.width = Number(b.dataset.rmWidth);
      if (b.dataset.rmTheme) prefs.theme = b.dataset.rmTheme;
      savePrefs();
      applyReaderPrefs();
    });

    applyReaderPrefs();
    document.documentElement.style.overflow = 'hidden';
    (document.documentElement || document.body).appendChild(host);
    window.addEventListener('keydown', onKeyDown, true);
  }

  function toggleReader() {
    if (isOpen) closeReader();
    else openReader();
  }

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'HD_READER_TOGGLE') {
        toggleReader();
        sendResponse?.({ ok: true, handled: true, open: isOpen });
        return false;
      }
      return false;
    });
  }
})();
