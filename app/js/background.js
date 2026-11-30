// Background service worker (MV3) — enables Side Panel on icon click and guarantees
// the floating Pomodoro/Timer overlay is injected even into already-open tabs.

const POMO_LIVE_KEY = 'nt:pomo_live';

function enableSidePanelOnActionClick() {
  if (!chrome.sidePanel || typeof chrome.sidePanel.setPanelBehavior !== 'function') return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

function isInjectableUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url);
}

async function injectOverlayIntoTab(tabId, url) {
  if (!chrome.scripting || typeof chrome.scripting.executeScript !== 'function') return;
  if (!Number.isInteger(tabId) || tabId < 0) return;
  if (url !== undefined && !isInjectableUrl(url)) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['js/pomodoro_overlay.js'],
    });
  } catch (_) {
    // Ignore restricted pages (chrome://, chrome-extension://, Web Store, PDF viewer)
  }
}

async function injectOverlayIntoAllOpenTabs() {
  if (!chrome.tabs || !chrome.scripting) return;
  try {
    const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
    for (const tab of tabs) {
      if (tab && tab.id != null && isInjectableUrl(tab.url)) {
        injectOverlayIntoTab(tab.id, tab.url);
      }
    }
  } catch (_) {}
}

function shouldShowLive(val) {
  if (!val || typeof val !== 'object') return false;
  if (!val.active || !val.showOverlay) return false;
  if (val.paused) return (Number(val.remainingSec) || 0) > 0;
  return Number(val.endAt) > Date.now();
}

function syncActiveOverlayIfNeeded(tabId) {
  if (!chrome.storage || !chrome.storage.local) return;
  chrome.storage.local.get(POMO_LIVE_KEY, (res) => {
    if (chrome.runtime && chrome.runtime.lastError) return;
    const val = res ? res[POMO_LIVE_KEY] : null;
    if (!shouldShowLive(val)) return;
    if (Number.isInteger(tabId)) {
      chrome.tabs.get(tabId, (tab) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        if (tab && isInjectableUrl(tab.url)) injectOverlayIntoTab(tab.id, tab.url);
      });
    } else {
      injectOverlayIntoAllOpenTabs();
    }
  });
}

if (chrome.storage && chrome.storage.onChanged) {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes[POMO_LIVE_KEY]) return;
    const next = changes[POMO_LIVE_KEY].newValue;
    if (shouldShowLive(next)) {
      injectOverlayIntoAllOpenTabs();
    }
  });
}

if (chrome.tabs && chrome.tabs.onActivated) {
  chrome.tabs.onActivated.addListener((activeInfo) => {
    if (activeInfo && Number.isInteger(activeInfo.tabId)) {
      syncActiveOverlayIfNeeded(activeInfo.tabId);
    }
  });
}

if (chrome.tabs && chrome.tabs.onUpdated) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' && tab && isInjectableUrl(tab.url)) {
      syncActiveOverlayIfNeeded(tabId);
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  enableSidePanelOnActionClick();
  syncActiveOverlayIfNeeded();
});

chrome.runtime.onStartup.addListener(() => {
  enableSidePanelOnActionClick();
  syncActiveOverlayIfNeeded();
});

enableSidePanelOnActionClick();
