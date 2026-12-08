// Home Desk selection actions bridge.
// Loaded in the MV3 service worker via importScripts; selection_square.js uses runtime messaging.
(() => {
  'use strict';

  const ACTIONS = new Set(['readLater', 'note', 'snippet', 'translate', 'google', 'copy', 'askAi']);
  const MAX_TEXT = 12000;
  const MAX_TITLE = 500;
  const MENU_PREFIX = 'hd-selection-';
  const AI_PROVIDERS = {
    chatgpt: (p) => `https://chatgpt.com/?q=${encodeURIComponent(p)}`,
    claude: (p) => `https://claude.ai/new?q=${encodeURIComponent(p)}`,
    perplexity: (p) => `https://www.perplexity.ai/search?q=${encodeURIComponent(p)}`,
  };
  const AI_PREFIXES = {
    explain: 'Объясни понятно и по делу:',
    summarize: 'Сделай краткую выжимку главного:',
    improve: 'Проверь и улучши формулировку:',
    analyze: 'Разбери подробно и укажи нюансы:',
  };

  function cleanText(value) {
    return String(value == null ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u0000\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
      .trim()
      .slice(0, MAX_TEXT);
  }

  function cleanTitle(value) {
    return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_TITLE);
  }

  function safePageUrl(value) {
    const raw = String(value == null ? '' : value).trim();
    if (!/^https?:\/\//i.test(raw)) return '';
    try {
      const url = new URL(raw);
      return /^https?:$/.test(url.protocol) ? url.href.slice(0, 4096) : '';
    } catch (_) {
      return '';
    }
  }

  function htmlEscape(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function actionError(error) {
    return { ok: false, error: String(error || 'Не удалось выполнить действие').slice(0, 240) };
  }

  function getAuthoritativeUrl(msg, sender) {
    const senderUrl = safePageUrl(sender?.url) || safePageUrl(sender?.tab?.url);
    return senderUrl || safePageUrl(msg?.url);
  }

  async function saveNote(msg, sender, deps) {
    const text = cleanText(msg.text);
    if (!text) return actionError('Пустой текст заметки');
    if (!deps || typeof deps.loadHomeDeskState !== 'function' || typeof deps.saveHomeDeskState !== 'function') {
      return actionError('Хранилище Home Desk недоступно');
    }

    const state = await deps.loadHomeDeskState();
    if (!state || !Array.isArray(state.pages)) return actionError('Разметка Home Desk не найдена');
    const sourceUrl = getAuthoritativeUrl(msg, sender);
    const sourceTitle = cleanTitle(msg.title || sender?.tab?.title);
    const source = sourceUrl
      ? `\n\n— Источник: ${sourceTitle ? `${sourceTitle} (${sourceUrl})` : sourceUrl}`
      : '';
    const noteText = `${text}${source}`;
    const noteHtml = `<blockquote>${htmlEscape(text).replace(/\n/g, '<br>')}${source ? `<div style="font-size:11px;opacity:.72;margin-top:4px;">— Источник: ${htmlEscape(sourceTitle || sourceUrl)}${sourceTitle ? ` (${htmlEscape(sourceUrl)})` : ''}</div>` : ''}</blockquote>`;

    const page = state.pages.find((item) => item && Array.isArray(item.items));
    if (!page) return actionError('Нет страницы для новой заметки');
    const target = {
      id: makeId('note'),
      type: 'note',
      span: [6, 5],
      label: sourceTitle ? `Заметка · ${sourceTitle.slice(0, 42)}` : 'Заметка',
      text: noteText,
      html: noteHtml,
      checks: [],
    };
    page.items.push(target);

    await deps.saveHomeDeskState(state);
    return { ok: true, id: target.id, created: true, action: 'note' };
  }

  async function translate(msg) {
    const helper = globalThis.HDSmartBg;
    if (!helper || typeof helper.translateText !== 'function') return actionError('Переводчик недоступен');
    const result = await helper.translateText({ text: cleanText(msg.text), sl: msg.sl, tl: msg.tl });
    if (!result || !result.ok) return result || actionError('Не удалось перевести');
    return { ...result, text: result.translated };
  }

  async function openAskAi(msg) {
    if (!chrome?.tabs?.create) return actionError('Вкладки недоступны');
    const provider = Object.prototype.hasOwnProperty.call(AI_PROVIDERS, msg.provider) ? msg.provider : 'chatgpt';
    const customPrompt = cleanText(msg.prompt);
    const prefix = customPrompt || AI_PREFIXES[msg.prefix] || AI_PREFIXES.explain;
    const fullPrompt = `${prefix}\n\n«${msg.text}»`;
    const truncated = fullPrompt.length > 1800;
    const urlPrompt = truncated ? `${fullPrompt.slice(0, 1780)}…` : fullPrompt;
    await chrome.tabs.create({ url: AI_PROVIDERS[provider](urlPrompt), active: true });
    return { ok: true, action: 'askAi', provider, truncated };
  }

  async function handleAction(msg, sender, deps = {}) {
    if (!msg || typeof msg !== 'object' || !ACTIONS.has(msg.action)) return actionError('Неизвестное действие');
    const text = cleanText(msg.text);
    if (!text) return actionError('Пустое выделение');
    const url = getAuthoritativeUrl(msg, sender);
    const title = cleanTitle(msg.title || sender?.tab?.title);

    if (msg.action === 'copy') {
      return actionError('Копирование выполняется в странице');
    }
    if (msg.action === 'translate') return translate({ ...msg, text });
    if (msg.action === 'askAi') return openAskAi({ ...msg, text });
    if (msg.action === 'snippet') {
      if (!globalThis.HDSmartBg || typeof globalThis.HDSmartBg.saveSnippet !== 'function') return actionError('Хранилище сниппетов недоступно');
      return globalThis.HDSmartBg.saveSnippet({ text, sourceUrl: url, sourceTitle: title }, sender, deps);
    }
    if (msg.action === 'readLater') {
      if (!globalThis.HDSmartBg || typeof globalThis.HDSmartBg.saveReadLater !== 'function') return actionError('Хранилище Read Later недоступно');
      return globalThis.HDSmartBg.saveReadLater({ url, title, note: text }, sender, deps);
    }
    if (msg.action === 'note') return saveNote({ ...msg, text, url, title }, sender, deps);
    if (msg.action === 'google') {
      if (!url && !text) return actionError('Нет данных для поиска');
      if (!chrome?.tabs?.create) return actionError('Вкладки недоступны');
      await chrome.tabs.create({ url: `https://www.google.com/search?q=${encodeURIComponent(text)}`, active: true });
      return { ok: true, action: 'google' };
    }
    return actionError('Неизвестное действие');
  }

  function isTrustedSender(sender) {
    return Boolean(sender && sender.id && chrome?.runtime?.id && sender.id === chrome.runtime.id);
  }

  function sendActionResult(tabId, frameId, action, response) {
    if (!Number.isInteger(tabId)) return;
    const payload = { type: 'HD_SELECTION_ACTION_RESULT', action, source: 'contextMenu', ...(response || actionError('Пустой ответ background')) };
    const options = Number.isInteger(frameId) && frameId >= 0 ? { frameId } : undefined;
    try {
      chrome.tabs.sendMessage(tabId, payload, options, () => { void chrome.runtime.lastError; });
    } catch (_) {}
  }

  function installBackgroundBridge() {
    if (!chrome?.runtime?.onMessage || globalThis.__HD_SELECTION_ACTION_BG) return;
    globalThis.__HD_SELECTION_ACTION_BG = true;
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (!msg || (msg.type !== 'HD_SELECTION_ACTION' && msg.type !== 'HD_SELECTION_COPY')) return false;
      if (!isTrustedSender(sender) || !sender?.tab?.id) {
        sendResponse(actionError('Недоверенный источник запроса'));
        return false;
      }
      if (msg.type === 'HD_SELECTION_COPY') {
        sendResponse(actionError('Копирование выполняется в странице'));
        return false;
      }
      handleAction(msg, sender, { loadHomeDeskState: globalThis.__HD_LOAD_HOME_DESK_STATE, saveHomeDeskState: globalThis.__HD_SAVE_HOME_DESK_STATE })
        .then((response) => {
          sendResponse(response);
        })
        .catch((error) => {
          sendResponse(actionError(error?.message));
        });
      return true;
    });
    globalThis.HDSelectionActions = { ACTIONS, handleAction };
  }

  function menuAction(action) {
    return `${MENU_PREFIX}${action}`;
  }

  const SELECTION_CONTEXT_ITEMS = [
    { id: `${MENU_PREFIX}root`, title: 'Home Desk', contexts: ['selection'] },
    { id: menuAction('readLater'), parentId: `${MENU_PREFIX}root`, title: 'Сохранить в Read Later', contexts: ['selection'] },
    { id: menuAction('note'), parentId: `${MENU_PREFIX}root`, title: 'Создать заметку', contexts: ['selection'] },
    { id: menuAction('snippet'), parentId: `${MENU_PREFIX}root`, title: 'Сохранить сниппет', contexts: ['selection'] },
    { id: menuAction('translate'), parentId: `${MENU_PREFIX}root`, title: 'Перевести', contexts: ['selection'] },
    { id: menuAction('askAi'), parentId: `${MENU_PREFIX}root`, title: 'Спросить у AI', contexts: ['selection'] },
    { id: menuAction('askAi:chatgpt'), parentId: menuAction('askAi'), title: 'ChatGPT', contexts: ['selection'] },
    { id: menuAction('askAi:claude'), parentId: menuAction('askAi'), title: 'Claude', contexts: ['selection'] },
    { id: menuAction('askAi:perplexity'), parentId: menuAction('askAi'), title: 'Perplexity', contexts: ['selection'] },
    { id: menuAction('google'), parentId: `${MENU_PREFIX}root`, title: 'Найти в Google', contexts: ['selection'] },
    { id: menuAction('copy'), parentId: `${MENU_PREFIX}root`, title: 'Копировать чистый текст', contexts: ['selection'] },
  ];
  globalThis.HD_SELECTION_CONTEXT_ITEMS = SELECTION_CONTEXT_ITEMS;

  function installContextMenuListener() {
    if (!chrome?.contextMenus?.onClicked || globalThis.__HD_SELECTION_MENU_LISTENER) return;
    globalThis.__HD_SELECTION_MENU_LISTENER = true;
    chrome.contextMenus.onClicked.addListener((info, tab) => {
      const rawId = String(info?.menuItemId || '');
      if (!rawId.startsWith(MENU_PREFIX) || !tab?.id) return;
      const [action, subArg] = rawId.slice(MENU_PREFIX.length).split(':');
      if (!ACTIONS.has(action)) return;
      const text = cleanText(info.selectionText);
      if (!text) return;
      const url = safePageUrl(info.pageUrl) || safePageUrl(tab.url);
      const title = cleanTitle(tab.title || url);
      const frameId = Number.isInteger(info.frameId) && info.frameId >= 0 ? info.frameId : 0;
      if (action === 'copy') {
        chrome.tabs.sendMessage(tab.id, { type: 'HD_SELECTION_COPY', text }, { frameId }, (response) => {
          const result = chrome.runtime.lastError ? actionError(chrome.runtime.lastError.message) : (response || actionError('Пустой ответ страницы'));
          sendActionResult(tab.id, frameId, action, result);
        });
        return;
      }
      handleAction({ type: 'HD_SELECTION_ACTION', action, provider: subArg, text, url, title }, { id: chrome.runtime.id, tab, url: url || tab.url }, {
        loadHomeDeskState: globalThis.__HD_LOAD_HOME_DESK_STATE,
        saveHomeDeskState: globalThis.__HD_SAVE_HOME_DESK_STATE,
      }).then((result) => sendActionResult(tab.id, frameId, action, result)).catch((error) => sendActionResult(tab.id, frameId, action, actionError(error?.message)));
    });
  }

  installBackgroundBridge();
  installContextMenuListener();
})();
