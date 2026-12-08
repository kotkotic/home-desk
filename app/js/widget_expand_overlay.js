// =========================================================================
// Home Desk v7.2 — Full-Window Widget Expand Overlay (from Side Panel)
// Mounts an isolated Shadow DOM full-viewport iframe loading newtab.html?hd_expand=1
// so widgets expanded from the narrow Chrome Side Panel open centered on the full tab.
// =========================================================================
(() => {
  'use strict';
  if (window !== window.top) return;
  if (window.__HD_WIDGET_EXPAND_OVERLAY__) return;
  window.__HD_WIDGET_EXPAND_OVERLAY__ = true;

  const HOST_ID = 'hd-widget-expand-host';
  let hostEl = null;
  let shadow = null;
  let extOrigin = '';
  try {
    extOrigin = new URL(chrome.runtime.getURL('')).origin;
  } catch (_) {}

  function closeOverlay() {
    document.querySelectorAll(`#${HOST_ID}`).forEach((node) => {
      try { node.remove(); } catch (_) {}
    });
    hostEl = null;
    shadow = null;
  }

  function onHostKeyDown(e) {
    if (!hostEl || !hostEl.isConnected) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeOverlay();
    }
  }

  function openOverlay(pageId = '', itemId = '') {
    if (!itemId) return;
    closeOverlay();

    const params = new URLSearchParams({
      hd_expand: '1',
      pageId: String(pageId || ''),
      itemId: String(itemId || ''),
    });
    const frameUrl = chrome.runtime.getURL(`newtab.html?${params.toString()}`);

    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    hostEl.style.cssText = 'all:initial;position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:auto;';
    shadow = hostEl.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host { all: initial; position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2147483647; }
        iframe {
          display: block;
          width: 100vw;
          height: 100vh;
          border: none;
          background: transparent;
          color-scheme: normal;
        }
      </style>
      <iframe allow="clipboard-read; clipboard-write" title="Home Desk · Виджет"></iframe>
    `;
    const iframe = shadow.querySelector('iframe');
    iframe.src = frameUrl;
    (document.documentElement || document.body).appendChild(hostEl);
  }

  window.addEventListener('keydown', onHostKeyDown, true);

  window.addEventListener('message', (e) => {
    if (!hostEl || !hostEl.isConnected) return;
    if (extOrigin && e.origin !== extOrigin) return;
    if (e.data && e.data.type === 'HD_WIDGET_EXPAND_CLOSE') {
      closeOverlay();
    }
  });

  if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg.type !== 'string') return false;
      if (msg.type === 'HD_WIDGET_EXPAND_OPEN') {
        openOverlay(msg.pageId || '', msg.itemId || '');
        sendResponse?.({ ok: true, handled: true });
        return false;
      }
      if (msg.type === 'HD_WIDGET_EXPAND_CLOSE') {
        closeOverlay();
        sendResponse?.({ ok: true, handled: true });
        return false;
      }
      return false;
    });
  }
})();
