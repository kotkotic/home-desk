// =========================================================================
// Home Desk v6.8.4 — Quick Search & Command Overlay (Alt+T)
// Runs inside an isolated Shadow DOM on top of ANY website (and in standalone
// launcher.html popup fallback on restricted chrome:// pages).
// Keyboard-First Architecture:
//   • Single centralized capture-phase key dispatcher (zero swallowed keys!)
//   • ↑ / ↓ (or Ctrl+J/K, Ctrl+N/P) + PageUp/PageDown: O(1) list navigation
//   • Enter: execute | Shift+Enter: invert target | Ctrl+Enter: open in background
//   • ← / → (when empty) & Alt+1..4: switch scope filters (All/Tabs/History/Shortcuts)
//   • Ctrl+1..6 (hold Ctrl to peek numbers!): instant launch dock tile or top 6 rows
//   • Tab: autocomplete query (or cycle filters when empty)
//   • Alt+X / Shift+Delete: close highlighted open tab directly
//   • Alt+C / Ctrl+Shift+C: copy URL or calc result without opening
//   • Backspace (empty): pop engine chip -> reset filter | Ctrl+L: full clear
//   • RU↔EN smart site aliases (ютуб -> youtube, гитхаб -> github, etc.)
//   • Anti-cursor-hijack protection during keyboard scrolling
// =========================================================================

(() => {
  if (window.__HD_ZEN_LAUNCHER_INSTALLED) return;
  window.__HD_ZEN_LAUNCHER_INSTALLED = true;

  const IS_STANDALONE = Boolean(window.__HD_STANDALONE_LAUNCHER);

  const ENGINES = {
    google: { id: 'google', prefix: 'g', label: 'Google', color: '#4F8EF7', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    yandex: { id: 'yandex', prefix: 'ya', label: 'Яндекс', color: '#FC4C2A', url: (q) => `https://ya.ru/search/?text=${encodeURIComponent(q)}` },
    duckduckgo: { id: 'duckduckgo', prefix: 'ddg', label: 'DuckDuckGo', color: '#E0623B', url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
    perplexity: { id: 'perplexity', prefix: 'ai', label: 'Perplexity', color: '#22C3D6', url: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}` },
    youtube: { id: 'youtube', prefix: 'yt', label: 'YouTube', color: '#FF3B5C', url: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` },
    github: { id: 'github', prefix: 'gh', label: 'GitHub', color: '#9BA4B5', url: (q) => `https://github.com/search?q=${encodeURIComponent(q)}` },
    wiki: { id: 'wiki', prefix: 'wiki', label: 'Wikipedia', color: '#B4C0D3', url: (q) => `https://ru.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` },
    chatgpt: { id: 'chatgpt', prefix: 'gpt', label: 'ChatGPT', color: '#18B890', url: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}` },
    reddit: { id: 'reddit', prefix: 'rd', label: 'Reddit', color: '#FF5722', url: (q) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}` },
  };

  const PREFIX_MAP = {};
  Object.values(ENGINES).forEach((eng) => { PREFIX_MAP[eng.prefix] = eng; });
  // Russian keyboard & convenience aliases (including wrong-layout typos!)
  PREFIX_MAP['ю'] = ENGINES.youtube;
  PREFIX_MAP['не'] = ENGINES.youtube; // "yt" typed on RU layout
  PREFIX_MAP['я'] = ENGINES.yandex;
  PREFIX_MAP['нф'] = ENGINES.yandex; // "ya" typed on RU layout
  PREFIX_MAP['г'] = ENGINES.google;
  PREFIX_MAP['п'] = ENGINES.google;
  PREFIX_MAP['пр'] = ENGINES.github; // "gh" typed on RU layout
  PREFIX_MAP['вики'] = ENGINES.wiki;
  PREFIX_MAP['ии'] = ENGINES.perplexity;
  PREFIX_MAP['фш'] = ENGINES.perplexity; // "ai" typed on RU layout
  PREFIX_MAP['пзе'] = ENGINES.chatgpt; // "gpt" typed on RU layout

  // Smart RU↔EN query aliases so typing "ютуб" matches YouTube tabs/history/shortcuts AND offers direct jump
  const SMART_ALIASES = [
    { keys: ['ютуб', 'ютюб', 'youtube', 'yt'], match: ['youtube.com', 'youtu.be'], title: 'YouTube', url: 'https://www.youtube.com' },
    { keys: ['гитхаб', 'гит', 'github'], match: ['github.com'], title: 'GitHub', url: 'https://github.com' },
    { keys: ['чатгпт', 'гпт', 'chatgpt'], match: ['chatgpt.com', 'openai.com'], title: 'ChatGPT', url: 'https://chatgpt.com' },
    { keys: ['перплексити', 'perplexity'], match: ['perplexity.ai'], title: 'Perplexity', url: 'https://www.perplexity.ai' },
    { keys: ['яндекс', 'yandex'], match: ['ya.ru', 'yandex.ru'], title: 'Яндекс', url: 'https://ya.ru' },
    { keys: ['гугл', 'google'], match: ['google.com'], title: 'Google', url: 'https://www.google.com' },
    { keys: ['вк', 'вконтакте', 'vk'], match: ['vk.com'], title: 'ВКонтакте', url: 'https://vk.com' },
    { keys: ['тг', 'телега', 'телеграм', 'telegram'], match: ['web.telegram.org', 't.me'], title: 'Telegram Web', url: 'https://web.telegram.org' },
    { keys: ['твич', 'twitch'], match: ['twitch.tv'], title: 'Twitch', url: 'https://www.twitch.tv' },
    { keys: ['стим', 'steam'], match: ['steampowered.com', 'steamcommunity.com'], title: 'Steam', url: 'https://store.steampowered.com' },
    { keys: ['дискорд', 'discord'], match: ['discord.com'], title: 'Discord', url: 'https://discord.com/app' },
    { keys: ['реддит', 'reddit'], match: ['reddit.com'], title: 'Reddit', url: 'https://www.reddit.com' },
    { keys: ['вики', 'википедия', 'wiki'], match: ['wikipedia.org'], title: 'Википедия', url: 'https://ru.wikipedia.org' },
    { keys: ['диск', 'гугл диск', 'drive'], match: ['drive.google.com'], title: 'Google Диск', url: 'https://drive.google.com' },
    { keys: ['почта', 'гмейл', 'gmail'], match: ['mail.google.com'], title: 'Gmail', url: 'https://mail.google.com' },
    { keys: ['переводчик', 'translate'], match: ['translate.google.com', 'translate.yandex.ru'], title: 'Google Переводчик', url: 'https://translate.google.com' },
    { keys: ['фигма', 'figma'], match: ['figma.com'], title: 'Figma', url: 'https://www.figma.com' },
    { keys: ['плати', 'plati'], match: ['plati.market', 'plati.ru'], title: 'Plati.Market', url: 'https://plati.market' },
    { keys: ['фанпей', 'funpay'], match: ['funpay.com'], title: 'FunPay', url: 'https://funpay.com' },
  ];

  const SCOPES = ['all', 'tabs', 'history', 'shortcuts'];

  const ICONS = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.8 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>',
    tab: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 10h18"/></svg>',
    calc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="4" y="2" width="16" height="20" rx="2.5"/><line x1="8" y1="6.5" x2="16" y2="6.5"/><line x1="8" y1="12" x2="10" y2="12"/><line x1="14" y1="12" x2="16" y2="12"/><line x1="8" y1="16.5" x2="10" y2="16.5"/><line x1="14" y1="16.5" x2="16" y2="16.5"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    enter: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 10 4 15 9 20"/><path d="M20 4v7a4 4 0 0 1-4 4H4"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><circle cx="9" cy="7" r="2.2" fill="currentColor"/><line x1="4" y1="17" x2="20" y2="17"/><circle cx="15" cy="17" r="2.2" fill="currentColor"/></svg>',
  };

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function hostOf(url) {
    try {
      const u = new URL(url);
      if (u.protocol === 'chrome:' || u.protocol === 'edge:' || u.protocol === 'chrome-extension:') {
        return u.hostname || url;
      }
      return u.hostname.replace(/^www\./, '');
    } catch (_) {
      return url || '';
    }
  }

  function monogramOf(title, url) {
    const h = hostOf(url);
    const src = (title || h || '?').replace(/^[^a-zA-Zа-яА-Я0-9]+/, '');
    return (src[0] || '?').toUpperCase();
  }

  function faviconUrl(url) {
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
    } catch (_) {
      return '';
    }
  }

  function expandQueryTerms(ql) {
    const terms = [ql];
    for (const alias of SMART_ALIASES) {
      if (alias.keys.some((k) => k.startsWith(ql) || ql.startsWith(k))) {
        for (const m of alias.match) terms.push(m);
      }
    }
    return terms;
  }

  function findExactSmartSite(ql) {
    if (!ql || ql.length < 2) return null;
    for (const alias of SMART_ALIASES) {
      if (alias.keys.some((k) => k === ql || (ql.length >= 3 && k.startsWith(ql)))) {
        return alias;
      }
    }
    return null;
  }

  function matchesTerms(text, url, terms) {
    const tl = (text || '').toLowerCase();
    const ul = (url || '').toLowerCase();
    for (const term of terms) {
      if (tl.includes(term) || ul.includes(term)) return true;
    }
    return false;
  }

  function highlightMatch(text, query) {
    const raw = String(text || '');
    const q = String(query || '').trim();
    if (!q || q.length < 2) return esc(raw);
    const idx = raw.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return esc(raw);
    return `${esc(raw.slice(0, idx))}<mark>${esc(raw.slice(idx, idx + q.length))}</mark>${esc(raw.slice(idx + q.length))}`;
  }

  function formatNum(n) {
    if (!Number.isFinite(n)) return '';
    const rounded = Math.round(n * 1e6) / 1e6;
    if (Math.abs(rounded) >= 1e9) return rounded.toExponential(4);
    return String(rounded);
  }

  // =========================================================================
  // Pure-JS Math, Linear/Quadratic Equation Solver & Unit/Currency Converter
  // =========================================================================

  function evalMathExpr(exprStr, xVal = null) {
    let s = String(exprStr || '').trim()
      .replace(/,/g, '.')
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/\bpi\b|π/gi, `(${Math.PI})`)
      .replace(/\be\b/g, `(${Math.E})`);

    s = s.replace(/(\d)\s*([a-zA-Z(])/g, '$1*$2');
    s = s.replace(/(\))\s*(\d|[a-zA-Z(])/g, '$1*$2');
    if (xVal !== null) {
      s = s.replace(/\bx\b/gi, `(${xVal})`);
    }

    const tokens = s.match(/\d+(?:\.\d+)?|[a-zA-Z]+|[+\-*/^%()]/g);
    if (!tokens || !tokens.length) return NaN;
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    const FUNCS = {
      sqrt: (v) => Math.sqrt(v),
      abs: (v) => Math.abs(v),
      sin: (v) => Math.sin(v),
      cos: (v) => Math.cos(v),
      tan: (v) => Math.tan(v),
      log: (v) => Math.log10(v),
      ln: (v) => Math.log(v),
      round: (v) => Math.round(v),
      floor: (v) => Math.floor(v),
      ceil: (v) => Math.ceil(v),
    };

    function parseExpr() {
      let left = parseTerm();
      while (peek() === '+' || peek() === '-') {
        const op = next();
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }
    function parseTerm() {
      let left = parsePow();
      while (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = next();
        const right = parsePow();
        if (op === '*') left *= right;
        else if (op === '/') left = right === 0 ? NaN : left / right;
        else left = right === 0 ? NaN : left % right;
      }
      return left;
    }
    function parsePow() {
      let base = parseUnary();
      if (peek() === '^') {
        next();
        const exp = parsePow();
        base = Math.pow(base, exp);
      }
      return base;
    }
    function parseUnary() {
      if (peek() === '+') { next(); return parseUnary(); }
      if (peek() === '-') { next(); return -parseUnary(); }
      if (peek() === '(') {
        next();
        const v = parseExpr();
        if (peek() !== ')') return NaN;
        next();
        return v;
      }
      const tok = next();
      if (tok == null) return NaN;
      if (/^\d/.test(tok)) return parseFloat(tok);
      const fn = FUNCS[tok.toLowerCase()];
      if (fn && peek() === '(') {
        next();
        const arg = parseExpr();
        if (peek() !== ')') return NaN;
        next();
        return fn(arg);
      }
      return NaN;
    }

    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return NaN;
    return res;
  }

  function trySolveEquation(raw) {
    const s = raw.trim().replace(/х/gi, 'x');
    if (!s.includes('=') || !/x/i.test(s)) return null;
    const parts = s.split('=');
    if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) return null;

    const f = (x) => evalMathExpr(parts[0], x) - evalMathExpr(parts[1], x);
    const f0 = f(0);
    const f1 = f(1);
    const fm1 = f(-1);
    const f2 = f(2);
    if (![f0, f1, fm1, f2].every(Number.isFinite)) return null;

    const c = f0;
    const a = (f1 + fm1 - 2 * c) / 2;
    const b = (f1 - fm1) / 2;
    const pred2 = 4 * a + 2 * b + c;
    if (Math.abs(pred2 - f2) > 1e-5) return null;

    if (Math.abs(a) < 1e-8) {
      if (Math.abs(b) < 1e-8) {
        return Math.abs(c) < 1e-8
          ? { title: 'x ∈ ℝ', badge: 'Тождество', expr: raw, copy: 'x ∈ R' }
          : { title: 'Нет решений', badge: 'Противоречие', expr: raw, copy: 'Нет решений' };
      }
      const x = -c / b;
      const fx = formatNum(x);
      return { title: `x = ${fx}`, badge: 'Линейное уравнение', expr: raw, copy: fx };
    }

    const D = b * b - 4 * a * c;
    if (D < -1e-8) {
      return { title: 'Нет вещественных корней', badge: `D = ${formatNum(D)} < 0`, expr: raw, copy: `D = ${formatNum(D)}` };
    }
    if (Math.abs(D) <= 1e-8) {
      const x = -b / (2 * a);
      const fx = formatNum(x);
      return { title: `x = ${fx}`, badge: 'Квадратное · D = 0', expr: raw, copy: fx };
    }
    const sqrtD = Math.sqrt(D);
    const x1 = (-b + sqrtD) / (2 * a);
    const x2 = (-b - sqrtD) / (2 * a);
    const fx1 = formatNum(x1);
    const fx2 = formatNum(x2);
    return {
      title: `x₁ = ${fx1},  x₂ = ${fx2}`,
      badge: `Квадратное · D = ${formatNum(D)}`,
      expr: raw,
      copy: `${fx1}, ${fx2}`,
    };
  }

  function tryConvertUnitsOrCurrency(raw, rates = {}) {
    const m = raw.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*([a-zA-Zа-яА-Я°$€₽]+)\s+(?:to|in|в|->)\s+([a-zA-Zа-яА-Я°$€₽]+)$/i);
    if (!m) return null;
    const val = parseFloat(m[1].replace(',', '.'));
    if (!Number.isFinite(val)) return null;
    const u1 = m[2].toLowerCase().replace(/^°/, '');
    const u2 = m[3].toLowerCase().replace(/^°/, '');

    const tempAlias = { c: 'C', 'с': 'C', celsius: 'C', f: 'F', fahrenheit: 'F', k: 'K', kelvin: 'K' };
    if (tempAlias[u1] && tempAlias[u2]) {
      const t1 = tempAlias[u1], t2 = tempAlias[u2];
      const cVal = t1 === 'C' ? val : (t1 === 'F' ? (val - 32) * 5 / 9 : val - 273.15);
      const out = t2 === 'C' ? cVal : (t2 === 'F' ? cVal * 9 / 5 + 32 : cVal + 273.15);
      const resStr = `${formatNum(out)} °${t2}`;
      return { title: resStr, badge: 'Температура', expr: `${val} °${t1} → °${t2}`, copy: formatNum(out) };
    }

    const GROUPS = [
      { mm: 0.001, 'мм': 0.001, cm: 0.01, 'см': 0.01, m: 1, 'м': 1, km: 1000, 'км': 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 },
      { mg: 0.001, 'мг': 0.001, g: 1, 'г': 1, kg: 1000, 'кг': 1000, lb: 453.59237, oz: 28.34952 },
      { b: 1, kb: 1024, 'кб': 1024, mb: 1024 ** 2, 'мб': 1024 ** 2, gb: 1024 ** 3, 'гб': 1024 ** 3, tb: 1024 ** 4, 'тб': 1024 ** 4 },
      { s: 1, sec: 1, 'с': 1, 'сек': 1, min: 60, 'мин': 60, h: 3600, hr: 3600, 'ч': 3600, d: 86400, day: 86400, 'д': 86400 },
    ];
    for (const grp of GROUPS) {
      if (grp[u1] && grp[u2]) {
        const out = (val * grp[u1]) / grp[u2];
        const fOut = formatNum(out);
        return { title: `${fOut} ${m[3]}`, badge: 'Конвертер', expr: `${val} ${m[2]} → ${m[3]}`, copy: fOut };
      }
    }

    const curAlias = {
      usd: 'USD', '$': 'USD', 'доллар': 'USD', 'долларов': 'USD',
      eur: 'EUR', '€': 'EUR', 'евро': 'EUR',
      rub: 'RUB', '₽': 'RUB', 'руб': 'RUB', 'р': 'RUB',
      gbp: 'GBP', kzt: 'KZT', uah: 'UAH', cny: 'CNY', try: 'TRY',
    };
    const c1 = curAlias[u1] || u1.toUpperCase();
    const c2 = curAlias[u2] || u2.toUpperCase();
    if (rates && rates[c1] && rates[c2]) {
      const out = (val / rates[c1]) * rates[c2];
      const fOut = out.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
      const rawOut = String(Math.round(out * 100) / 100);
      return { title: `${fOut} ${c2}`, badge: 'Валюта · курс рынка', expr: `${val} ${c1} → ${c2}`, copy: rawOut };
    }

    return null;
  }

  function trySmartCalc(raw, rates) {
    const q = String(raw || '').trim();
    if (!q) return null;

    const eq = trySolveEquation(q);
    if (eq) return eq;

    const conv = tryConvertUnitsOrCurrency(q, rates);
    if (conv) return conv;

    const pct = q.replace(/,/g, '.').match(/^(-?\d+(?:\.\d+)?)\s*%\s*(?:of|от)\s*(-?\d+(?:\.\d+)?)$/i);
    if (pct) {
      const v = (parseFloat(pct[1]) / 100) * parseFloat(pct[2]);
      if (Number.isFinite(v)) {
        const fv = formatNum(v);
        return { title: fv, badge: 'Процент', expr: q, copy: fv };
      }
    }

    if (/[+\-*/^%]|\b(sqrt|sin|cos|tan|log|ln|abs|pi)\b/i.test(q) && !/[a-wyzа-я]/i.test(q.replace(/\b(sqrt|sin|cos|tan|log|ln|abs|round|floor|ceil|pi)\b/gi, ''))) {
      const v = evalMathExpr(q);
      if (Number.isFinite(v)) {
        const fv = formatNum(v);
        if (fv !== q) {
          return { title: fv, badge: 'Калькулятор', expr: q, copy: fv };
        }
      }
    }
    return null;
  }

  function looksLikeUrl(q) {
    const s = q.trim();
    if (!s || /\s/.test(s)) return false;
    return /^https?:\/\//i.test(s) || /^localhost(:\d+)?(\/.*)?$/i.test(s) || /^[a-z0-9-]+(\.[a-z]{2,})(:\d+)?(\/.*)?$/i.test(s);
  }

  function normalizeUrl(q) {
    const s = q.trim();
    if (/^https?:\/\//i.test(s)) return s;
    if (/^localhost/i.test(s)) return `http://${s}`;
    return `https://${s}`;
  }

  // =========================================================================
  // Shared Token Theme Registry (consumes css/theme_tokens.css in Shadow DOM)
  // =========================================================================

  const THEME_CHOICES = [
    { id: 'sync', label: 'Как на домашней странице', shortLabel: 'Как стол', group: 'mode' },
    { id: 'dark', label: 'Тёмная', shortLabel: 'Тёмная', theme: 'nothing', palette: 'nothing-obsidian', swBg: '#0E0F12', swAc: '#E02424', group: 'mode' },
    { id: 'clay:sand', label: 'Clay · Sand Clay', shortLabel: 'Sand', theme: 'clay', palette: 'sand', swBg: '#EFE6DB', swAc: '#6E5CB4', group: 'themes' },
    { id: 'clay:almond', label: 'Clay · Warm Almond', shortLabel: 'Almond', theme: 'clay', palette: 'almond', swBg: '#E8D9C8', swAc: '#9E4E28', group: 'themes' },
    { id: 'clay:espresso', label: 'Clay · Espresso Clay', shortLabel: 'Espresso', theme: 'clay', palette: 'espresso', swBg: '#25211E', swAc: '#ABA0EA', group: 'themes' },
    { id: 'gta6:auto', label: 'GTA VI · Авто (по часам)', shortLabel: 'GTA Авто', theme: 'gta6', palette: 'auto', swBg: '#1C1E24', swAc: '#FF3B82', group: 'themes' },
    { id: 'gta6:day', label: 'GTA VI · День', shortLabel: 'GTA День', theme: 'gta6', palette: 'gta6-day', swBg: '#262A34', swAc: '#FF3B82', group: 'themes' },
    { id: 'gta6:dusk', label: 'GTA VI · Вечер', shortLabel: 'GTA Вечер', theme: 'gta6', palette: 'gta6-dusk', swBg: '#2A2030', swAc: '#F08A5D', group: 'themes' },
    { id: 'gta6:night', label: 'GTA VI · Ночь', shortLabel: 'GTA Ночь', theme: 'gta6', palette: 'gta6-night', swBg: '#131722', swAc: '#38D9C0', group: 'themes' },
    { id: 'liquid:noir', label: 'Liquid Glass · Noir', shortLabel: 'Noir', theme: 'liquid', palette: 'liquid-noir', swBg: '#1C1E24', swAc: '#E8ECF4', group: 'themes' },
    { id: 'liquid:midsummer', label: 'Liquid Glass · Midsummer', shortLabel: 'Midsummer', theme: 'liquid', palette: 'liquid-midsummer', swBg: '#232019', swAc: '#F0C98A', group: 'themes' },
    { id: 'nothing:obsidian', label: 'Nothing · Obsidian Dot', shortLabel: 'Obsidian', theme: 'nothing', palette: 'nothing-obsidian', swBg: '#16171B', swAc: '#E02424', group: 'themes' },
    { id: 'nothing:graphite', label: 'Nothing · Graphite Mono', shortLabel: 'Graphite', theme: 'nothing', palette: 'nothing-graphite', swBg: '#1A1B20', swAc: '#E6E8EE', group: 'themes' },
  ];

  function getGtaAutoPalette() {
    const h = new Date().getHours();
    if (h >= 6 && h < 17) return 'gta6-day';
    if (h >= 17 && h < 21) return 'gta6-dusk';
    return 'gta6-night';
  }

  function hexLuminance(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  function describeDeskTheme(ctx) {
    const t = ctx?.theme || 'clay';
    const pal = ctx?.palette || 'sand';
    const match = THEME_CHOICES.find((c) => c.group === 'themes' && c.theme === t && c.palette === pal);
    if (match) return match.label;
    return t === 'clay' ? 'Clay · Sand Clay' : `${t} · ${pal}`;
  }

  function resolveLauncherTheme(ctx, overrideChoice) {
    const rawChoice = overrideChoice || ctx?.launcherTheme || 'sync';
    const choiceObj = THEME_CHOICES.find((c) => c.id === rawChoice) || THEME_CHOICES[0];

    if (choiceObj.id === 'sync') {
      const theme = ['clay', 'gta6', 'liquid', 'nothing'].includes(ctx?.theme) ? ctx.theme : 'clay';
      let palette = ctx?.palette || (theme === 'clay' ? 'sand' : theme === 'gta6' ? getGtaAutoPalette() : theme === 'liquid' ? 'liquid-noir' : 'nothing-obsidian');
      if (theme === 'gta6' && palette === 'auto') palette = getGtaAutoPalette();
      const accent = /^#[0-9a-f]{6}$/i.test(ctx?.accent || '') ? ctx.accent : '';
      return {
        choice: 'sync',
        theme,
        palette,
        accent,
        shortLabel: 'Как стол',
        deskLabel: describeDeskTheme({ theme, palette }),
      };
    }

    let palette = choiceObj.palette;
    if (choiceObj.theme === 'gta6' && palette === 'auto') {
      palette = getGtaAutoPalette();
    }
    return {
      choice: choiceObj.id,
      theme: choiceObj.theme,
      palette,
      accent: '',
      shortLabel: choiceObj.shortLabel,
      deskLabel: describeDeskTheme(ctx),
    };
  }

  function getTokensCssUrl() {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL('css/theme_tokens.css');
      }
    } catch (_) {}
    return 'css/theme_tokens.css';
  }

  // =========================================================================
  // Shadow DOM Overlay Controller
  // =========================================================================

  let hostEl = null;
  let shadow = null;
  let isOpen = false;
  let initData = null;
  let themePopOpen = false;
  let storageChangeHandler = null;
  let activeEngine = null;
  let activeScope = 'all';
  let remoteData = { history: [], bookmarks: [], suggestions: [] };
  let searchTimer = null;
  let searchSeq = 0;
  let currentRows = [];
  let selectedIdx = 0;
  let lastKbNavTs = 0;
  let lastPointerX = -1;
  let lastPointerY = -1;

  const searchCache = new Map();
  const CACHE_TTL_MS = 60000;

  function sendMsg(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (res) => {
          if (chrome.runtime.lastError) resolve(null);
          else resolve(res);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function buildStyles() {
    return `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
        font-family: var(--font, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif);
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      [hidden] { display: none !important; }

      .backdrop {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: ${IS_STANDALONE ? 'stretch' : 'flex-start'};
        justify-content: center;
        padding: ${IS_STANDALONE ? '0' : 'min(11vh, 96px) 16px 24px'};
        background: ${IS_STANDALONE ? 'var(--hd-panel-bg)' : 'var(--hd-panel-backdrop)'};
        ${IS_STANDALONE ? '' : 'backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);'}
        font-family: var(--font, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif);
        color: var(--hd-panel-ink);
        --bg: var(--hd-panel-bg);
        --surface-ov: var(--hd-panel-surface);
        --surface-elev-ov: var(--hd-panel-elev);
        --well-ov: var(--hd-panel-well);
        --hover: var(--hd-panel-hover);
        --bdr: var(--hd-panel-border);
        --bdr-strong: var(--hd-panel-border-strong);
        --specular: var(--hd-panel-specular);
        --txt: var(--hd-panel-ink);
        --txt-2: var(--hd-panel-ink-2);
        --txt-muted: var(--hd-panel-ink-muted);
        --online: var(--ok, #34D399);
        --radius: var(--hd-panel-radius, 20px);
        --r-inner: var(--hd-panel-inner-radius, 12px);
      }

      .panel {
        position: relative;
        width: ${IS_STANDALONE ? '100%' : 'min(696px, 100%)'};
        max-height: ${IS_STANDALONE ? '100vh' : 'min(568px, 80vh)'};
        height: ${IS_STANDALONE ? '100vh' : 'auto'};
        display: flex;
        flex-direction: column;
        border-radius: ${IS_STANDALONE ? '0' : 'var(--radius)'};
        background: var(--bg);
        border: ${IS_STANDALONE ? 'none' : '1px solid var(--bdr-strong)'};
        box-shadow: ${IS_STANDALONE ? 'none' : 'var(--hd-panel-shadow)'};
        backdrop-filter: blur(var(--hd-panel-blur, 28px)) saturate(var(--hd-panel-sat, 1.35));
        -webkit-backdrop-filter: blur(var(--hd-panel-blur, 28px)) saturate(var(--hd-panel-sat, 1.35));
        overflow: hidden;
        transition: background-color 140ms ease, border-color 140ms ease, border-radius 140ms ease;
      }

      /* ── Command Input Header ─────────────────────────────────────── */
      .head {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 16px 18px;
        border-bottom: 1px solid var(--bdr);
      }
      .head-beam {
        position: absolute;
        left: 18px;
        right: 18px;
        bottom: -1px;
        height: 1.5px;
        background: linear-gradient(90deg, transparent, var(--beam-c, var(--accent)), transparent);
        opacity: 0;
        transform: scaleX(0.35);
        transition: opacity 180ms var(--ease-out), transform 220ms var(--ease-out);
        pointer-events: none;
      }
      .head.is-active .head-beam {
        opacity: 0.85;
        transform: scaleX(1);
      }
      .ico-main {
        width: 20px;
        height: 20px;
        color: var(--txt-muted);
        flex-shrink: 0;
        display: grid;
        place-items: center;
        transition: color 140ms ease;
      }
      .head.is-active .ico-main { color: var(--txt); }
      .ico-main svg { width: 19px; height: 19px; }

      .eng-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        height: 28px;
        padding: 0 10px 0 9px;
        border-radius: 8px;
        background: var(--surface-elev-ov);
        border: 1px solid color-mix(in srgb, var(--eng-c, var(--accent)) 45%, var(--bdr-strong));
        color: var(--txt);
        font-size: 12.5px;
        font-weight: 600;
        flex-shrink: 0;
        cursor: pointer;
        transition: transform 140ms var(--ease-out), border-color 140ms ease;
      }
      .eng-chip:active { transform: scale(0.96); }
      .eng-dot {
        width: 7px;
        height: 7px;
        border-radius: 99px;
        background: var(--eng-c, var(--accent));
        flex-shrink: 0;
      }
      .eng-x {
        display: grid;
        place-items: center;
        width: 14px;
        height: 14px;
        opacity: 0.6;
        margin-left: 1px;
      }
      .eng-x svg { width: 11px; height: 11px; }
      .eng-chip:hover .eng-x { opacity: 1; }

      .inp {
        flex: 1;
        min-width: 0;
        border: none;
        outline: none;
        background: transparent;
        color: var(--txt);
        font-family: inherit;
        font-size: 16.5px;
        font-weight: 500;
        letter-spacing: -0.01em;
        line-height: 1.35;
      }
      .inp::placeholder { color: var(--txt-muted); font-weight: 400; }

      .head-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .clear-btn {
        width: 24px;
        height: 24px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--txt-muted);
        display: grid;
        place-items: center;
        cursor: pointer;
        transition: background 120ms ease, color 120ms ease, transform 130ms var(--ease-out);
      }
      .clear-btn svg { width: 13px; height: 13px; }
      .clear-btn:active { transform: scale(0.93); }
      .kbd-pill {
        font-family: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 600;
        padding: 4px 8px;
        border-radius: 7px;
        background: var(--well-ov);
        border: 1px solid var(--bdr);
        color: var(--txt-2);
        cursor: pointer;
        user-select: none;
        transition: color 120ms ease, border-color 120ms ease, transform 130ms var(--ease-out);
      }
      .kbd-pill:active { transform: scale(0.95); }

      /* ── Unified Scope & Engine Rail ──────────────────────────────── */
      .rail {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 8px 14px;
        border-bottom: 1px solid var(--bdr);
        background: color-mix(in srgb, var(--well-ov) 45%, transparent);
      }
      .scopes {
        display: flex;
        align-items: center;
        gap: 3px;
        min-width: 0;
      }
      .scope-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 26px;
        padding: 0 9px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--txt-muted);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
        transition: background 120ms ease, color 120ms ease, transform 130ms var(--ease-out);
      }
      .scope-btn:active { transform: scale(0.96); }
      .scope-btn.active {
        background: var(--surface-elev-ov);
        border-color: var(--bdr);
        color: var(--txt);
        font-weight: 600;
        box-shadow: inset 0 1px 0 var(--specular);
      }
      .scope-cnt {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10px;
        font-variant-numeric: tabular-nums;
        color: var(--txt-muted);
        opacity: 0.8;
      }
      .scope-btn.active .scope-cnt { color: var(--txt-2); opacity: 1; }

      .engines {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-shrink: 0;
      }
      .eng-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 24px;
        padding: 0 7px;
        border-radius: 6px;
        border: 1px solid var(--bdr);
        background: var(--well-ov);
        color: var(--txt-2);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 600;
        cursor: pointer;
        flex-shrink: 0;
        transition: background 120ms ease, color 120ms ease, border-color 120ms ease, transform 130ms var(--ease-out);
      }
      .eng-btn:active { transform: scale(0.95); }
      .eng-btn.active {
        background: var(--surface-elev-ov);
        border-color: color-mix(in srgb, var(--c, var(--accent)) 55%, var(--bdr-strong));
        color: var(--txt);
      }
      .eng-btn i {
        width: 5px;
        height: 5px;
        border-radius: 99px;
        background: var(--c, var(--txt-muted));
        display: block;
      }

      /* ── 6-Column Quick-Launch Dock ───────────────────────────────── */
      .dock-wrap {
        padding: 12px 14px 4px;
      }
      .dock {
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 8px;
      }
      .dock-tile {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 7px;
        padding: 10px 6px 9px;
        border-radius: var(--r-inner);
        border: 1px solid var(--bdr);
        background: var(--surface-ov);
        color: var(--txt);
        font-family: inherit;
        cursor: pointer;
        min-width: 0;
        transition: background 120ms ease, border-color 120ms ease, transform 140ms var(--ease-out);
      }
      .dock-tile:active { transform: scale(0.96); }
      .dock-ico {
        width: 30px;
        height: 30px;
        border-radius: 8px;
        background: var(--well-ov);
        border: 1px solid var(--bdr);
        display: grid;
        place-items: center;
        overflow: hidden;
        flex-shrink: 0;
        position: relative;
      }
      .dock-ico img {
        width: 18px;
        height: 18px;
        border-radius: 4px;
        object-fit: contain;
        position: relative;
        z-index: 1;
      }
      .dock-mono {
        position: absolute;
        inset: 0;
        display: none;
        place-items: center;
        font-size: 12px;
        font-weight: 700;
        color: var(--txt-muted);
      }
      .dock-lbl {
        width: 100%;
        text-align: center;
        font-size: 11px;
        font-weight: 500;
        color: var(--txt-2);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* ── Ctrl-Peek Quick-Number Badges (appear while holding Ctrl) ─ */
      .qk-badge {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 700;
        line-height: 1;
        padding: 3px 5px;
        border-radius: 5px;
        background: var(--accent);
        color: var(--accent-ink);
        opacity: 0;
        transform: scale(0.86);
        pointer-events: none;
        transition: opacity 110ms ease, transform 130ms var(--ease-out);
      }
      .dock-tile .qk-badge {
        position: absolute;
        top: 5px;
        right: 5px;
      }
      .row .qk-badge {
        display: none;
      }
      .panel.ctrl-held .dock-wrap:not([hidden]) .dock-tile .qk-badge {
        opacity: 1;
        transform: scale(1);
      }
      .panel.ctrl-held.dock-hidden .row .qk-badge {
        display: inline-flex;
        opacity: 1;
        transform: scale(1);
      }

      /* ── Results List ─────────────────────────────────────────────── */
      .list {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        padding: 8px 10px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
        contain: layout style paint;
      }
      .list::-webkit-scrollbar { width: 5px; }
      .list::-webkit-scrollbar-track { background: transparent; }
      .list::-webkit-scrollbar-thumb { background: var(--bdr-strong); border-radius: 99px; }

      .grp-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 10px 5px;
      }
      .grp-head:first-child { padding-top: 4px; }
      .grp-title {
        font-size: 11.5px;
        font-weight: 600;
        color: var(--txt-muted);
      }
      .grp-cnt {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-variant-numeric: tabular-nums;
        color: var(--txt-muted);
        opacity: 0.72;
      }

      /* ── Hero Instant Calc Card ───────────────────────────────────── */
      .row.is-calc {
        padding: 14px 16px;
        margin-bottom: 4px;
        border-radius: var(--r-inner);
        background: var(--surface-ov);
        border: 1px solid var(--bdr-strong);
        box-shadow: inset 0 1px 0 var(--specular);
        gap: 14px;
      }
      .row.is-calc.selected {
        background: var(--surface-elev-ov);
        border-color: color-mix(in srgb, var(--accent) 42%, var(--bdr-strong));
      }
      .row.is-calc .row-ico {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        background: var(--accent);
        color: var(--accent-ink);
        border-color: transparent;
      }
      .row.is-calc .row-ico svg { width: 18px; height: 18px; }
      .calc-expr {
        font-size: 11.5px;
        color: var(--txt-muted);
        display: flex;
        align-items: center;
        gap: 7px;
      }
      .calc-badge {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10px;
        padding: 1px 6px;
        border-radius: 5px;
        background: var(--well-ov);
        border: 1px solid var(--bdr);
        color: var(--txt-2);
      }
      .row.is-calc .row-title {
        font-family: ui-monospace, SFMono-Regular, "JetBrains Mono", Menlo, Consolas, monospace;
        font-size: 21px;
        font-weight: 700;
        letter-spacing: -0.02em;
        font-variant-numeric: tabular-nums;
        margin-top: 2px;
      }
      .calc-cta {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 6px 11px;
        border-radius: 8px;
        background: var(--well-ov);
        border: 1px solid var(--bdr-strong);
        color: var(--txt);
        font-size: 11.5px;
        font-weight: 600;
        flex-shrink: 0;
      }
      .calc-cta svg { width: 13px; height: 13px; }

      /* ── Standard Result Row ──────────────────────────────────────── */
      .row {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        width: 100%;
        padding: 8px 10px 8px 13px;
        border-radius: var(--r-inner);
        border: 1px solid transparent;
        background: transparent;
        color: var(--txt);
        text-align: left;
        cursor: pointer;
        font-family: inherit;
        contain: layout style;
        transition: background 90ms ease, border-color 90ms ease, transform 120ms var(--ease-out);
      }
      .row::before {
        content: "";
        position: absolute;
        left: 3px;
        top: 50%;
        width: 3px;
        height: 18px;
        border-radius: 99px;
        background: var(--accent);
        opacity: 0;
        transform: translateY(-50%) scaleY(0.4);
        transition: opacity 120ms ease, transform 150ms var(--ease-out);
      }
      .row.selected {
        background: var(--surface-elev-ov);
        border-color: var(--bdr-strong);
        box-shadow: inset 0 1px 0 var(--specular);
      }
      .row.selected::before {
        opacity: 1;
        transform: translateY(-50%) scaleY(1);
      }
      .row:active { transform: scale(0.992); }

      .row-ico {
        position: relative;
        width: 30px;
        height: 30px;
        border-radius: 8px;
        background: var(--surface-ov);
        border: 1px solid var(--bdr);
        color: var(--txt-muted);
        display: grid;
        place-items: center;
        flex-shrink: 0;
        overflow: hidden;
      }
      .row.selected .row-ico {
        background: var(--well-ov);
        color: var(--txt);
        border-color: var(--bdr-strong);
      }
      .row-ico svg { width: 15px; height: 15px; }
      .row-ico img {
        width: 16px;
        height: 16px;
        border-radius: 3px;
        object-fit: contain;
        position: relative;
        z-index: 1;
      }
      .ico-fallback {
        position: absolute;
        inset: 0;
        display: none;
        place-items: center;
        font-size: 11px;
        font-weight: 700;
        color: var(--txt-muted);
      }

      .row-main {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .row-title {
        font-size: 13.5px;
        font-weight: 600;
        color: var(--txt);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.3;
      }
      .row-title mark, .row-sub mark {
        background: color-mix(in srgb, var(--accent) 20%, transparent);
        color: var(--txt);
        border-radius: 3px;
        padding: 0 2px;
      }
      .row-sub {
        font-size: 11.5px;
        color: var(--txt-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.25;
      }

      .row-right {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      .row-meta {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 600;
        padding: 3px 7px;
        border-radius: 6px;
        background: var(--well-ov);
        border: 1px solid var(--bdr);
        color: var(--txt-2);
        white-space: nowrap;
      }
      .live-dot {
        width: 6px;
        height: 6px;
        border-radius: 99px;
        background: var(--online);
        flex-shrink: 0;
      }
      .row-close {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--txt-muted);
        display: grid;
        place-items: center;
        cursor: pointer;
        opacity: 0;
        transition: opacity 110ms ease, background 110ms ease, color 110ms ease, transform 120ms var(--ease-out);
      }
      .row-close svg { width: 12px; height: 12px; }
      .row.selected .row-close { opacity: 0.72; }
      .row-close:active { transform: scale(0.9); }

      .row-enter {
        width: 22px;
        height: 22px;
        border-radius: 6px;
        background: var(--well-ov);
        border: 1px solid var(--bdr-strong);
        color: var(--txt-2);
        display: none;
        place-items: center;
      }
      .row-enter svg { width: 11px; height: 11px; }
      .row.selected .row-enter { display: grid; }

      .empty-state {
        padding: 34px 16px;
        text-align: center;
        font-size: 13px;
        color: var(--txt-muted);
      }

      /* ── Minimalist Footer Bar ────────────────────────────────────── */
      .foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 14px;
        border-top: 1px solid var(--bdr);
        background: var(--well-ov);
        font-size: 11px;
        color: var(--txt-muted);
      }
      .hints {
        display: flex;
        align-items: center;
        gap: 11px;
        flex-wrap: wrap;
      }
      .hints span { display: inline-flex; align-items: center; gap: 4px; }
      .hints kbd {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10px;
        font-weight: 600;
        padding: 2px 5px;
        border-radius: 5px;
        background: var(--surface-ov);
        border: 1px solid var(--bdr);
        color: var(--txt-2);
      }
      .foot-right {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }
      .brand-mark {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11px;
        font-weight: 600;
        color: var(--txt-muted);
        user-select: none;
      }
      .brand-dots {
        display: inline-flex;
        gap: 2px;
      }
      .brand-dots i {
        width: 3px;
        height: 3px;
        border-radius: 99px;
        background: var(--txt-muted);
        opacity: 0.65;
        display: block;
      }
      .brand-dots i:first-child { background: var(--accent); opacity: 1; }

      .foot-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        border: 1px solid var(--bdr);
        background: var(--surface-ov);
        color: var(--txt-2);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 10.5px;
        font-weight: 600;
        cursor: pointer;
        padding: 3px 8px;
        border-radius: 6px;
        transition: background 120ms ease, color 120ms ease, border-color 120ms ease, transform 130ms var(--ease-out);
      }
      .foot-btn svg { width: 11px; height: 11px; opacity: 0.8; }
      .foot-btn:active { transform: scale(0.95); }

      .toast-bar {
        position: fixed;
        bottom: 18px;
        left: 50%;
        transform: translateX(-50%);
        padding: 8px 15px;
        border-radius: 99px;
        background: var(--surface-elev-ov);
        border: 1px solid var(--bdr-strong);
        color: var(--txt);
        font-size: 12px;
        font-weight: 600;
        box-shadow: 0 12px 30px rgba(0, 0, 0, 0.42);
        z-index: 99;
      }


      /* ── Compact Theme Switcher & Popover (Anti-Slop) ─────────────── */
      .theme-btn {
        font-family: inherit;
        font-size: 11px;
        font-weight: 500;
        padding: 3px 8px 3px 7px;
      }
      .theme-dot {
        width: 8px;
        height: 8px;
        border-radius: 99px;
        background: var(--accent);
        box-shadow: 0 0 0 1.5px var(--bdr-strong);
        flex-shrink: 0;
      }
      .theme-btn[aria-expanded="true"] {
        background: var(--surface-elev-ov);
        border-color: var(--bdr-strong);
        color: var(--txt);
      }

      .theme-pop {
        position: absolute;
        right: 14px;
        bottom: 44px;
        width: 248px;
        max-height: min(332px, 58vh);
        overflow-y: auto;
        padding: 5px;
        border-radius: var(--r-inner);
        background: var(--hd-panel-pop-bg);
        border: 1px solid var(--bdr-strong);
        box-shadow: 0 18px 46px rgba(0, 0, 0, 0.32), inset 0 1px 0 var(--specular);
        backdrop-filter: blur(28px) saturate(1.4);
        -webkit-backdrop-filter: blur(28px) saturate(1.4);
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .theme-pop::-webkit-scrollbar { width: 4px; }
      .theme-pop::-webkit-scrollbar-track { background: transparent; }
      .theme-pop::-webkit-scrollbar-thumb { background: var(--bdr-strong); border-radius: 99px; }

      .theme-pop-sep {
        height: 1px;
        background: var(--bdr);
        margin: 4px 6px;
        flex-shrink: 0;
      }
      .theme-opt {
        display: flex;
        align-items: center;
        gap: 9px;
        width: 100%;
        padding: 6px 8px;
        border-radius: max(4px, calc(var(--r-inner) - 4px));
        border: 1px solid transparent;
        background: transparent;
        color: var(--txt);
        font-family: inherit;
        font-size: 12px;
        font-weight: 500;
        text-align: left;
        cursor: pointer;
        transition: background 100ms ease, border-color 100ms ease;
      }
      .theme-opt.active {
        background: var(--hover);
        border-color: var(--bdr);
        font-weight: 600;
      }
      .theme-sw {
        width: 13px;
        height: 13px;
        border-radius: 99px;
        border: 1px solid var(--bdr-strong);
        background: linear-gradient(135deg, var(--sw-bg, var(--well-ov)) 54%, var(--sw-ac, var(--accent)) 54%);
        flex-shrink: 0;
      }
      .theme-sw.is-sync {
        background: conic-gradient(from 45deg, var(--accent) 0 180deg, var(--txt-muted) 180deg 360deg);
      }
      .theme-opt-copy {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .theme-opt-lbl {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.25;
      }
      .theme-opt-sub {
        font-size: 10.5px;
        font-weight: 400;
        color: var(--txt-muted);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .theme-opt-chk {
        width: 13px;
        height: 13px;
        color: var(--accent);
        opacity: 0;
        flex-shrink: 0;
        display: grid;
        place-items: center;
      }
      .theme-opt-chk svg { width: 13px; height: 13px; }
      .theme-opt.active .theme-opt-chk { opacity: 1; }

      .scope-btn:focus-visible,
      .eng-btn:focus-visible,
      .dock-tile:focus-visible,
      .foot-btn:focus-visible,
      .kbd-pill:focus-visible,
      .clear-btn:focus-visible,
      .theme-opt:focus-visible {
        outline: none;
        box-shadow: 0 0 0 2.5px var(--focus-ring, color-mix(in srgb, var(--accent) 38%, transparent));
      }

      @media (hover: hover) and (pointer: fine) {
        .theme-opt:hover { background: var(--hover); }
        .clear-btn:hover { background: var(--hover); color: var(--txt); }
        .kbd-pill:hover { color: var(--txt); border-color: var(--bdr-strong); }
        .scope-btn:hover:not(.active) { background: var(--hover); color: var(--txt); }
        .eng-btn:hover { background: var(--surface-elev-ov); color: var(--txt); border-color: var(--bdr-strong); }
        .dock-tile:hover { background: var(--surface-elev-ov); border-color: var(--bdr-strong); }
        .dock-tile:hover .dock-lbl { color: var(--txt); }
        .row:hover:not(.selected) { background: var(--hover); }
        .row:hover .row-close { opacity: 0.72; }
        .row-close:hover { opacity: 1 !important; background: var(--well-ov); border-color: var(--bdr-strong); color: var(--txt); }
        .foot-btn:hover { background: var(--surface-elev-ov); color: var(--txt); border-color: var(--bdr-strong); }
      }

      @media (max-width: 580px) {
        .dock { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .engines { display: none; }
        .brand-mark { display: none; }
      }

      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { transition-duration: 0.01ms !important; }
      }
    `;
  }

  function showMiniToast(text) {
    if (!shadow) return;
    shadow.querySelectorAll('.toast-bar').forEach((n) => n.remove());
    const t = document.createElement('div');
    t.className = 'toast-bar';
    t.textContent = text;
    shadow.appendChild(t);
    setTimeout(() => t.remove(), 1400);
  }

  function setThemePopOpen(openState) {
    themePopOpen = Boolean(openState);
    if (!shadow) return;
    const pop = shadow.querySelector('.theme-pop');
    const btn = shadow.querySelector('.theme-btn');
    if (pop) pop.hidden = !themePopOpen;
    if (btn) btn.setAttribute('aria-expanded', themePopOpen ? 'true' : 'false');
  }

  function applyOverlayTheme(resolved) {
    if (!shadow || !resolved) return;
    const rootEl = shadow.querySelector('.hd-theme-root');
    if (!rootEl) return;

    rootEl.setAttribute('data-theme', resolved.theme);
    rootEl.setAttribute('data-palette', resolved.palette);

    if (resolved.accent && /^#[0-9a-f]{6}$/i.test(resolved.accent)) {
      const hex = resolved.accent.toUpperCase();
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      const lum = hexLuminance(hex);
      const crWhite = (1.05) / (lum + 0.05);
      const crDark = (lum + 0.05) / (0.0061 + 0.05); // #12141A
      const ink = crWhite >= crDark ? '#FFFFFF' : (crDark >= 4.5 ? '#12141A' : '#000000');
      rootEl.style.setProperty('--accent', hex);
      rootEl.style.setProperty('--accent-ink', ink);
      rootEl.style.setProperty('--accent-soft', `rgba(${r},${g},${b},0.19)`);
      rootEl.style.setProperty('--accent-border', `rgba(${r},${g},${b},0.50)`);
      rootEl.style.setProperty('--focus-ring', `rgba(${r},${g},${b},0.40)`);
      rootEl.setAttribute('data-custom-accent', '1');
    } else {
      rootEl.style.removeProperty('--accent');
      rootEl.style.removeProperty('--accent-ink');
      rootEl.style.removeProperty('--accent-soft');
      rootEl.style.removeProperty('--accent-border');
      rootEl.style.removeProperty('--focus-ring');
      rootEl.removeAttribute('data-custom-accent');
    }

    const lbl = shadow.querySelector('.theme-btn-lbl');
    if (lbl) lbl.textContent = resolved.shortLabel;

    const syncSub = shadow.querySelector('.theme-opt[data-choice="sync"] .theme-opt-sub');
    if (syncSub && resolved.deskLabel) syncSub.textContent = resolved.deskLabel;

    shadow.querySelectorAll('.theme-opt').forEach((opt) => {
      const isAct = opt.dataset.choice === resolved.choice;
      opt.classList.toggle('active', isAct);
      opt.setAttribute('aria-checked', isAct ? 'true' : 'false');
    });

    if (IS_STANDALONE) {
      requestAnimationFrame(() => {
        try {
          const desk = getComputedStyle(rootEl).getPropertyValue('--desk').trim();
          if (desk) document.documentElement.style.background = desk;
        } catch (_) {}
      });
    }
  }

  function buildThemePopHtml(activeChoice, deskLabel) {
    const modes = THEME_CHOICES.filter((c) => c.group === 'mode');
    const themes = THEME_CHOICES.filter((c) => c.group === 'themes');
    const renderOpt = (c) => {
      const active = c.id === activeChoice;
      const swHtml = c.id === 'sync'
        ? '<span class="theme-sw is-sync" aria-hidden="true"></span>'
        : `<span class="theme-sw" style="--sw-bg:${c.swBg};--sw-ac:${c.swAc}" aria-hidden="true"></span>`;
      const subHtml = c.id === 'sync' ? `<span class="theme-opt-sub">${esc(deskLabel || '')}</span>` : '';
      return `
        <button type="button" class="theme-opt${active ? ' active' : ''}" data-choice="${esc(c.id)}" role="menuitemradio" aria-checked="${active ? 'true' : 'false'}">
          ${swHtml}
          <span class="theme-opt-copy">
            <span class="theme-opt-lbl">${esc(c.label)}</span>
            ${subHtml}
          </span>
          <span class="theme-opt-chk" aria-hidden="true">${ICONS.check}</span>
        </button>`;
    };
    return modes.map(renderOpt).join('') + '<div class="theme-pop-sep" role="separator"></div>' + themes.map(renderOpt).join('');
  }

  function close(saveDraft = true) {
    if (!isOpen) return;
    if (saveDraft && shadow) {
      const inp = shadow.querySelector('.inp');
      const val = inp ? inp.value : '';
      sendMsg({ type: 'HD_LAUNCHER_SAVE_DRAFT', draft: val });
    }
    clearTimeout(searchTimer);
    window.removeEventListener('keydown', onWindowKeyDownCapture, true);
    window.removeEventListener('keyup', onWindowKeyUpCapture, true);
    window.removeEventListener('blur', onWindowBlurResetMod);
    if (storageChangeHandler && typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(storageChangeHandler);
      storageChangeHandler = null;
    }
    themePopOpen = false;
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
      shadow = null;
    }
    isOpen = false;
    activeEngine = null;
    activeScope = 'all';
    if (IS_STANDALONE) {
      window.close();
    }
  }

  function openUrlAction(url, opts = {}) {
    const invertTarget = Boolean(opts.invert);
    const background = Boolean(opts.background);
    const defaultNewTab = (initData?.launcherOpenIn || 'newtab') === 'newtab';
    const newTab = background ? true : (invertTarget ? !defaultNewTab : defaultNewTab);
    sendMsg({ type: 'HD_LAUNCHER_OPEN_URL', url, newTab, active: !background }).then(() => {
      if (background) {
        showMiniToast(`Открыто в фоне: ${hostOf(url)}`);
      } else {
        close(false);
      }
    });
  }

  function closeTabById(tabId) {
    if (!Number.isFinite(tabId)) return;
    sendMsg({ type: 'HD_LAUNCHER_CLOSE_TAB', tabId }).then((r) => {
      if (r?.ok && Array.isArray(initData?.tabs)) {
        initData.tabs = initData.tabs.filter((t) => t.id !== tabId);
        const cntEl = shadow?.querySelector('.scope-btn[data-scope="tabs"] .scope-cnt');
        if (cntEl) cntEl.textContent = String(initData.tabs.length);
        showMiniToast('Вкладка закрыта');
        renderList();
      }
    });
  }

  function renderFaviconHtml(favUrl, fallbackSvg, title, url) {
    if (!favUrl) return fallbackSvg;
    const mono = esc(monogramOf(title, url));
    return `<span class="ico-fallback">${mono}</span><img src="${esc(favUrl)}" alt="" loading="lazy" decoding="async" onerror="if(this.previousElementSibling)this.previousElementSibling.style.display='grid';this.remove()">`;
  }

  function buildRows(query) {
    const q = String(query || '').trim();
    const ql = q.toLowerCase();
    const terms = ql ? expandQueryTerms(ql) : [];
    const rows = [];
    const seenUrls = new Set();
    const defEng = ENGINES[initData?.launcherEngine] || ENGINES.google;
    const eng = activeEngine || defEng;

    // 1. Hero Instant Answer (Math, Equations, Unit & Currency Converter)
    if (q && !activeEngine && activeScope === 'all') {
      const calc = trySmartCalc(q, initData?.rates);
      if (calc) {
        rows.push({
          id: 'calc',
          group: 'Мгновенный ответ',
          icon: ICONS.calc,
          title: calc.title,
          expr: calc.expr,
          badge: calc.badge,
          copyText: calc.copy,
          isCalc: true,
          run: () => {
            navigator.clipboard?.writeText(calc.copy).catch(() => {});
            showMiniToast(`Скопировано: ${calc.copy}`);
            setTimeout(() => close(false), 320);
          },
        });
      }
    }

    // 2. Smart Direct Site Match (e.g. typing "ютуб" -> instant jump to YouTube!) or Direct URL
    if (q && activeScope === 'all' && !activeEngine) {
      if (looksLikeUrl(q)) {
        const url = normalizeUrl(q);
        seenUrls.add(url);
        rows.push({
          id: 'direct-url',
          group: 'Перейти',
          icon: renderFaviconHtml(faviconUrl(url), ICONS.globe, q, url),
          title: q,
          sub: url,
          meta: 'URL',
          copyText: url,
          completeText: q,
          run: (opts) => openUrlAction(url, opts),
        });
      } else {
        const smartSite = findExactSmartSite(ql);
        if (smartSite) {
          seenUrls.add(smartSite.url);
          rows.push({
            id: `smart-${smartSite.url}`,
            group: 'Быстрый переход',
            icon: renderFaviconHtml(faviconUrl(smartSite.url), ICONS.globe, smartSite.title, smartSite.url),
            title: smartSite.title,
            sub: hostOf(smartSite.url),
            meta: 'Сайт',
            copyText: smartSite.url,
            completeText: hostOf(smartSite.url),
            run: (opts) => openUrlAction(smartSite.url, opts),
          });
        }
      }
    }

    // 3. Primary Web Search action when typing
    if (q && activeScope === 'all' && (!looksLikeUrl(q) || activeEngine)) {
      const searchUrl = eng.url(q);
      rows.push({
        id: 'web-search',
        group: 'Поиск',
        icon: ICONS.search,
        title: `Искать «${q}» в ${eng.label}`,
        sub: `${eng.label} · Enter открыть · Ctrl+Enter в фоне`,
        meta: eng.label,
        copyText: searchUrl,
        completeText: q,
        run: (opts) => openUrlAction(searchUrl, opts),
      });
    }

    // 4. Open Tabs (with smart RU↔EN alias matching)
    if (activeScope === 'all' || activeScope === 'tabs') {
      const tabs = initData?.tabs || [];
      const limit = activeScope === 'tabs' ? 20 : 4;
      const matchedTabs = ql
        ? tabs.filter((t) => matchesTerms(t.title, t.url, terms)).slice(0, limit)
        : tabs.slice(0, limit);
      for (const t of matchedTabs) {
        const fav = t.favIconUrl || faviconUrl(t.url);
        rows.push({
          id: `tab-${t.id}`,
          tabId: t.id,
          group: 'Открытые вкладки',
          icon: renderFaviconHtml(fav, ICONS.tab, t.title, t.url),
          title: t.title || hostOf(t.url),
          sub: hostOf(t.url),
          meta: t.active ? 'Текущая' : 'Вкладка',
          isActiveTab: Boolean(t.active),
          closableTabId: t.id,
          copyText: t.url,
          completeText: t.url,
          run: () => {
            sendMsg({ type: 'HD_LAUNCHER_SWITCH_TAB', tabId: t.id, windowId: t.windowId }).then(() => close(false));
          },
        });
      }
    }

    // 5. Home Desk Shortcuts
    if (activeScope === 'all' || activeScope === 'shortcuts') {
      const shortcuts = initData?.shortcuts || [];
      const limit = activeScope === 'shortcuts' ? 24 : 6;
      let addedSc = 0;
      if (ql || activeScope === 'shortcuts') {
        for (const sc of shortcuts) {
          if (ql && !matchesTerms(sc.label, sc.url, terms)) continue;
          if (seenUrls.has(sc.url)) continue;
          seenUrls.add(sc.url);
          const fav = faviconUrl(sc.url);
          rows.push({
            id: `sc-${sc.url}`,
            group: 'Ярлыки Home Desk',
            icon: renderFaviconHtml(fav, ICONS.globe, sc.label, sc.url),
            title: sc.label,
            sub: `${sc.page} · ${hostOf(sc.url)}`,
            meta: 'Ярлык',
            copyText: sc.url,
            completeText: sc.url,
            run: (opts) => openUrlAction(sc.url, opts),
          });
          if (++addedSc >= limit) break;
        }
      }
    }

    // 6. History & Bookmarks
    if (activeScope === 'all' || activeScope === 'history') {
      const histLimit = activeScope === 'history' ? 16 : 6;
      let histList = ql ? (remoteData.history || []) : (initData?.history || []).slice(0, histLimit);
      // Also match local recent history with RU↔EN aliases so "ютуб" surfaces youtube.com immediately
      if (ql && !histList.length) {
        histList = (initData?.history || []).filter((h) => matchesTerms(h.title, h.url, terms)).slice(0, 6);
      }
      for (const h of histList) {
        if (!h.url || seenUrls.has(h.url)) continue;
        seenUrls.add(h.url);
        const fav = faviconUrl(h.url);
        rows.push({
          id: `hist-${h.url}`,
          group: ql ? 'История браузера' : 'Недавняя история',
          icon: renderFaviconHtml(fav, ICONS.clock, h.title, h.url),
          title: h.title || hostOf(h.url),
          sub: hostOf(h.url),
          meta: 'История',
          copyText: h.url,
          completeText: h.url,
          run: (opts) => openUrlAction(h.url, opts),
        });
      }

      if (ql) {
        for (const bm of (remoteData.bookmarks || [])) {
          if (!bm.url || seenUrls.has(bm.url)) continue;
          seenUrls.add(bm.url);
          const fav = faviconUrl(bm.url);
          rows.push({
            id: `bm-${bm.url}`,
            group: 'Закладки Chrome',
            icon: renderFaviconHtml(fav, ICONS.star, bm.title, bm.url),
            title: bm.title || hostOf(bm.url),
            sub: hostOf(bm.url),
            meta: 'Закладка',
            copyText: bm.url,
            completeText: bm.url,
            run: (opts) => openUrlAction(bm.url, opts),
          });
        }
      }
    }

    // 7. Live Search Suggestions, Snippets & Todos (when typing in All scope)
    if (ql && activeScope === 'all') {
      for (const sg of (remoteData.suggestions || [])) {
        if (sg.toLowerCase() === ql) continue;
        const sgUrl = eng.url(sg);
        rows.push({
          id: `sugg-${sg}`,
          group: `Подсказки ${eng.label}`,
          icon: ICONS.search,
          title: sg,
          sub: `Найти в ${eng.label}`,
          meta: 'Поиск',
          copyText: sg,
          completeText: sg,
          run: (opts) => openUrlAction(sgUrl, opts),
        });
      }

      for (const sn of (initData?.snippets || [])) {
        if ((sn.title || '').toLowerCase().includes(ql) || (sn.text || '').toLowerCase().includes(ql)) {
          rows.push({
            id: `sn-${sn.title}-${sn.text.slice(0, 12)}`,
            group: 'Сниппеты Home Desk',
            icon: ICONS.copy,
            title: sn.title || sn.text.slice(0, 48),
            sub: sn.text.slice(0, 80),
            meta: 'Копировать',
            copyText: sn.text || '',
            run: () => {
              navigator.clipboard?.writeText(sn.text || '').catch(() => {});
              showMiniToast(`Скопировано: ${sn.title || 'сниппет'}`);
              setTimeout(() => close(false), 320);
            },
          });
        }
      }

      for (const td of (initData?.todos || [])) {
        if ((td.text || '').toLowerCase().includes(ql)) {
          rows.push({
            id: `td-${td.itemId}-${td.todoId || td.text}`,
            group: 'Задачи Home Desk',
            icon: ICONS.check,
            title: `${td.done ? '✓ ' : ''}${td.text}`,
            sub: `${td.page} · нажми чтобы переключить`,
            meta: td.done ? 'Готово' : 'Задача',
            copyText: td.text || '',
            run: () => {
              sendMsg({ type: 'HD_LAUNCHER_TOGGLE_TODO', ...td }).then((r) => {
                td.done = r?.done ?? !td.done;
                showMiniToast(td.done ? 'Задача выполнена' : 'Задача возвращена');
                renderList();
              });
            },
          });
        }
      }
    }

    return rows;
  }

  // O(1) selection update — zero DOM rebuild on ArrowUp / ArrowDown / mousemove
  function updateSelection(newIdx, scrollIntoView = false) {
    if (!shadow || !currentRows.length) return;
    const bounded = Math.max(0, Math.min(newIdx, currentRows.length - 1));
    if (bounded === selectedIdx) return;
    const listEl = shadow.querySelector('.list');
    if (!listEl) return;
    const prevEl = listEl.querySelector(`.row[data-idx="${selectedIdx}"]`);
    const nextEl = listEl.querySelector(`.row[data-idx="${bounded}"]`);
    if (prevEl) {
      prevEl.classList.remove('selected');
      prevEl.setAttribute('aria-selected', 'false');
    }
    selectedIdx = bounded;
    if (nextEl) {
      nextEl.classList.add('selected');
      nextEl.setAttribute('aria-selected', 'true');
      if (scrollIntoView) nextEl.scrollIntoView({ block: 'nearest' });
    }
  }

  function syncHeadState() {
    if (!shadow) return;
    const head = shadow.querySelector('.head');
    const inp = shadow.querySelector('.inp');
    const clearBtn = shadow.querySelector('.clear-btn');
    const hasText = Boolean(inp && inp.value.length > 0);
    if (clearBtn) clearBtn.hidden = !hasText;
    if (head) {
      head.classList.toggle('is-active', hasText || Boolean(activeEngine));
      if (activeEngine) head.style.setProperty('--beam-c', activeEngine.color);
      else head.style.removeProperty('--beam-c');
    }
  }

  function renderList() {
    if (!shadow) return;
    const inp = shadow.querySelector('.inp');
    const panel = shadow.querySelector('.panel');
    const listEl = shadow.querySelector('.list');
    const dockWrap = shadow.querySelector('.dock-wrap');
    if (!inp || !listEl) return;

    const q = inp.value;
    const hasQuery = Boolean(q.trim());
    const hideDock = hasQuery || activeScope !== 'all' || Boolean(activeEngine) || !dockWrap;
    if (dockWrap) dockWrap.hidden = hideDock;
    if (panel) panel.classList.toggle('dock-hidden', hideDock);

    currentRows = buildRows(q);
    if (selectedIdx >= currentRows.length) selectedIdx = Math.max(0, currentRows.length - 1);

    const grpCounts = new Map();
    for (const r of currentRows) {
      grpCounts.set(r.group, (grpCounts.get(r.group) || 0) + 1);
    }

    let html = '';
    let lastGrp = '';
    currentRows.forEach((r, idx) => {
      if (r.group !== lastGrp) {
        const cnt = grpCounts.get(r.group) || 0;
        html += `<div class="grp-head"><span class="grp-title">${esc(r.group)}</span>${cnt > 1 ? `<span class="grp-cnt">${cnt}</span>` : ''}</div>`;
        lastGrp = r.group;
      }

      const qkBadge = idx < 6 ? `<span class="qk-badge">${idx + 1}</span>` : '';

      if (r.isCalc) {
        html += `
          <button type="button" class="row is-calc${idx === selectedIdx ? ' selected' : ''}" data-idx="${idx}" role="option" aria-selected="${idx === selectedIdx}">
            <span class="row-ico">${r.icon}</span>
            <span class="row-main">
              <span class="calc-expr"><span>${esc(r.expr)}</span><span class="calc-badge">${esc(r.badge)}</span></span>
              <span class="row-title">${esc(r.title)}</span>
            </span>
            ${qkBadge}
            <span class="calc-cta">${ICONS.copy}<span>Копировать</span></span>
          </button>`;
        return;
      }

      html += `
        <button type="button" class="row${idx === selectedIdx ? ' selected' : ''}" data-idx="${idx}" role="option" aria-selected="${idx === selectedIdx}">
          <span class="row-ico">${r.icon}</span>
          <span class="row-main">
            <span class="row-title">${highlightMatch(r.title, q)}</span>
            <span class="row-sub">${highlightMatch(r.sub, q)}</span>
          </span>
          <span class="row-right">
            ${qkBadge}
            ${r.closableTabId != null ? `<span class="row-close" data-close-tab="${r.closableTabId}" title="Закрыть вкладку (Alt+X)" role="button" aria-label="Закрыть вкладку">${ICONS.close}</span>` : ''}
            ${r.meta ? `<span class="row-meta">${r.isActiveTab ? '<span class="live-dot"></span>' : ''}${esc(r.meta)}</span>` : ''}
            <span class="row-enter" aria-hidden="true">${ICONS.enter}</span>
          </span>
        </button>`;
    });

    listEl.innerHTML = html || `<div class="empty-state">Ничего не найдено. Введи URL, запрос, пример или уравнение.</div>`;
    syncHeadState();
  }

  function renderEngineChip() {
    if (!shadow) return;
    const slot = shadow.querySelector('.eng-slot');
    if (slot) {
      if (!activeEngine) {
        slot.innerHTML = '';
      } else {
        slot.innerHTML = `<button type="button" class="eng-chip" style="--eng-c:${activeEngine.color}" title="Убрать префикс (Backspace)"><span class="eng-dot"></span><span>${esc(activeEngine.label)}</span><span class="eng-x">${ICONS.close}</span></button>`;
      }
    }
    shadow.querySelectorAll('.eng-btn').forEach((b) => {
      b.classList.toggle('active', Boolean(activeEngine && b.dataset.pref === activeEngine.prefix));
    });
    syncHeadState();
  }

  function setScope(scope) {
    if (activeScope === scope) return;
    activeScope = scope;
    selectedIdx = 0;
    if (shadow) {
      shadow.querySelectorAll('.scope-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.scope === scope);
      });
    }
    renderList();
  }

  function cycleScope(dir) {
    const idx = SCOPES.indexOf(activeScope);
    const next = SCOPES[(idx + dir + SCOPES.length) % SCOPES.length];
    setScope(next);
  }

  function clearAll() {
    if (!shadow) return;
    const inp = shadow.querySelector('.inp');
    if (inp) inp.value = '';
    activeEngine = null;
    activeScope = 'all';
    selectedIdx = 0;
    remoteData = { history: [], bookmarks: [], suggestions: [] };
    shadow.querySelectorAll('.scope-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.scope === 'all');
    });
    renderEngineChip();
    renderList();
    inp?.focus();
  }

  function triggerRemoteSearch(q) {
    clearTimeout(searchTimer);
    const trimmed = q.trim();
    if (!trimmed) {
      remoteData = { history: [], bookmarks: [], suggestions: [] };
      renderList();
      return;
    }

    const defEng = initData?.launcherEngine || 'google';
    const engineForSuggest = (activeEngine?.id === 'yandex' || defEng === 'yandex') ? 'yandex' : 'google';
    const cacheKey = `${engineForSuggest}|${trimmed.toLowerCase()}`;
    const cached = searchCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      remoteData = cached.data;
      renderList();
      return;
    }

    const seq = ++searchSeq;
    searchTimer = setTimeout(async () => {
      const res = await sendMsg({
        type: 'HD_LAUNCHER_SEARCH',
        query: trimmed,
        engine: engineForSuggest,
        includeHistory: initData?.launcherHistory !== false,
        includeSuggestions: initData?.launcherSuggestions !== false,
      });
      if (seq !== searchSeq || !isOpen) return;
      const safe = res || { history: [], bookmarks: [], suggestions: [] };
      if (searchCache.size >= 40) {
        const oldestKey = searchCache.keys().next().value;
        searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, { ts: Date.now(), data: safe });
      remoteData = safe;
      renderList();
    }, 95);
  }

  function setCtrlPeek(on) {
    if (!shadow) return;
    shadow.querySelector('.panel')?.classList.toggle('ctrl-held', Boolean(on));
  }

  function onWindowBlurResetMod() {
    setCtrlPeek(false);
  }

  function onWindowKeyUpCapture(e) {
    if (!isOpen || !shadow) return;
    if (e.key === 'Control' || e.key === 'Meta') {
      setCtrlPeek(false);
    }
  }

  // =========================================================================
  // Centralized Keyboard-First Dispatcher (Capture Phase on Window)
  // Prevents underlying websites from stealing shortcuts while handling EVERY
  // launcher key reliably (fixing the bug where capture swallowed input keys).
  // =========================================================================

  function onWindowKeyDownCapture(e) {
    if (!isOpen || !shadow) return;
    // Block underlying site listeners (YouTube, GitHub, Figma, etc.)
    e.stopImmediatePropagation();

    const inp = shadow.querySelector('.inp');
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Control' || e.key === 'Meta') {
      setCtrlPeek(true);
      return;
    }

    // 1. Escape -> close theme popover first, otherwise close launcher & preserve draft
    if (e.key === 'Escape') {
      e.preventDefault();
      if (themePopOpen) {
        setThemePopOpen(false);
        inp?.focus();
      } else {
        close(true);
      }
      return;
    }

    // 2. Vertical navigation: ArrowDown/Up, Ctrl+J/K, Ctrl+N/P, PageDown/PageUp
    const isDown = e.key === 'ArrowDown' || (mod && !e.shiftKey && !e.altKey && (e.code === 'KeyJ' || e.code === 'KeyN'));
    const isUp = e.key === 'ArrowUp' || (mod && !e.shiftKey && !e.altKey && (e.code === 'KeyK' || e.code === 'KeyP'));
    if (isDown) {
      e.preventDefault();
      lastKbNavTs = Date.now();
      if (currentRows.length) {
        updateSelection((selectedIdx + 1) % currentRows.length, true);
      }
      return;
    }
    if (isUp) {
      e.preventDefault();
      lastKbNavTs = Date.now();
      if (currentRows.length) {
        updateSelection((selectedIdx - 1 + currentRows.length) % currentRows.length, true);
      }
      return;
    }
    if (e.key === 'PageDown') {
      e.preventDefault();
      lastKbNavTs = Date.now();
      if (currentRows.length) updateSelection(Math.min(currentRows.length - 1, selectedIdx + 5), true);
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      lastKbNavTs = Date.now();
      if (currentRows.length) updateSelection(Math.max(0, selectedIdx - 5), true);
      return;
    }

    // 3. Execute selected row: Enter | Shift+Enter (invert) | Ctrl+Enter (background tab)
    if (e.key === 'Enter') {
      e.preventDefault();
      const row = currentRows[selectedIdx];
      if (row && typeof row.run === 'function') {
        row.run({ invert: e.shiftKey, background: mod });
      }
      return;
    }

    // 4. Scope filters: Alt+1..4 (works on any keyboard layout via e.code)
    if (e.altKey && !mod && ['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
      e.preventDefault();
      const map = { Digit1: 'all', Digit2: 'tabs', Digit3: 'history', Digit4: 'shortcuts' };
      setScope(map[e.code]);
      inp?.focus();
      return;
    }

    // 5. Left/Right arrows switch scopes cleanly ONLY when input is empty
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !mod && !e.altKey && inp && !inp.value) {
      e.preventDefault();
      cycleScope(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }

    // 6. Ctrl+1..6: Instant launch 1..6 dock tile (when dock visible) or 1..6 result row
    if (mod && !e.altKey && !e.shiftKey && ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) {
      e.preventDefault();
      const slotIdx = Number(e.code.slice(5)) - 1;
      const dockWrap = shadow.querySelector('.dock-wrap');
      const dockVisible = Boolean(dockWrap && !dockWrap.hidden);
      if (dockVisible) {
        const tile = shadow.querySelectorAll('.dock-tile')[slotIdx];
        if (tile && tile.dataset.url) {
          openUrlAction(tile.dataset.url, { invert: false, background: false });
          return;
        }
      }
      const targetRow = currentRows[slotIdx];
      if (targetRow && typeof targetRow.run === 'function') {
        targetRow.run({ invert: false, background: false });
      }
      return;
    }

    // 7. Tab / Shift+Tab: autocomplete when typing, or cycle scopes when empty
    if (e.key === 'Tab') {
      e.preventDefault();
      if (inp && inp.value.trim()) {
        const row = currentRows[selectedIdx];
        if (row && row.completeText) {
          inp.value = row.completeText;
          inp.focus();
          renderList();
          triggerRemoteSearch(inp.value);
        }
      } else {
        cycleScope(e.shiftKey ? -1 : 1);
      }
      return;
    }

    // 8. Close highlighted open tab directly: Alt+X or Shift+Delete
    if ((e.altKey && e.code === 'KeyX') || (e.shiftKey && e.key === 'Delete')) {
      const row = currentRows[selectedIdx];
      if (row && row.closableTabId != null) {
        e.preventDefault();
        closeTabById(row.closableTabId);
      }
      return;
    }

    // 9. Copy URL/result of highlighted row: Alt+C or Ctrl+Shift+C
    if ((e.altKey && e.code === 'KeyC') || (mod && e.shiftKey && e.code === 'KeyC')) {
      const row = currentRows[selectedIdx];
      const textToCopy = row?.copyText || row?.completeText || row?.title;
      if (textToCopy) {
        e.preventDefault();
        navigator.clipboard?.writeText(textToCopy).catch(() => {});
        showMiniToast('Скопировано в буфер');
      }
      return;
    }

    // 10. Full clear: Ctrl+L
    if (mod && !e.shiftKey && !e.altKey && e.code === 'KeyL') {
      e.preventDefault();
      clearAll();
      return;
    }

    // 11. Smart Backspace in empty input: pop engine chip -> reset filter to All
    if (e.key === 'Backspace' && inp && !inp.value) {
      if (activeEngine) {
        e.preventDefault();
        activeEngine = null;
        renderEngineChip();
        renderList();
        return;
      }
      if (activeScope !== 'all') {
        e.preventDefault();
        setScope('all');
        return;
      }
    }

    // 12. If user starts typing a printable character while focus drifted off input, snap focus back
    if (inp && shadow.activeElement !== inp && e.key.length === 1 && !mod && !e.altKey) {
      inp.focus();
    }
  }

  async function open() {
    if (isOpen) {
      close(true);
      return;
    }
    isOpen = true;
    selectedIdx = 0;
    activeEngine = null;
    activeScope = 'all';
    remoteData = { history: [], bookmarks: [], suggestions: [] };

    initData = (await sendMsg({ type: 'HD_LAUNCHER_INIT' })) || {};
    if (!isOpen) return;

    const resolvedTheme = resolveLauncherTheme(initData);
    hostEl = document.createElement('div');
    hostEl.id = 'hd-quick-launcher-host';
    shadow = hostEl.attachShadow({ mode: 'open' });

    const openInNew = (initData.launcherOpenIn || 'newtab') === 'newtab';
    const quickEngines = ['yt', 'gh', 'ya', 'ai', 'gpt', 'wiki'].map((k) => ENGINES[PREFIX_MAP[k].id]);
    const topSites = (initData.topSites || []).slice(0, 6);
    const tabsCount = (initData.tabs || []).length;
    const scCount = (initData.shortcuts || []).length;

    shadow.innerHTML = `
      <link rel="stylesheet" href="${esc(getTokensCssUrl())}">
      <style>${buildStyles()}</style>
      <div class="backdrop hd-theme-root" data-theme="${esc(resolvedTheme.theme)}" data-palette="${esc(resolvedTheme.palette)}">
        <div class="panel" role="dialog" aria-modal="true" aria-label="Home Desk — Быстрый поиск">
          <div class="head">
            <span class="ico-main">${ICONS.search}</span>
            <span class="eng-slot"></span>
            <input type="text" class="inp" placeholder="Поиск, URL, ютуб, 2x + 5 = 15, 100 usd to rub…" autocomplete="off" spellcheck="false">
            <div class="head-actions">
              <button type="button" class="clear-btn" title="Очистить (Ctrl+L)" aria-label="Очистить" hidden>${ICONS.close}</button>
              <button type="button" class="kbd-pill esc-btn" title="Закрыть (Esc)">Esc</button>
            </div>
            <div class="head-beam"></div>
          </div>

          <div class="rail">
            <div class="scopes" role="tablist" aria-label="Фильтр результатов">
              <button type="button" class="scope-btn active" data-scope="all" role="tab" title="Alt+1">Всё</button>
              <button type="button" class="scope-btn" data-scope="tabs" role="tab" title="Alt+2">Вкладки${tabsCount ? `<span class="scope-cnt">${tabsCount}</span>` : ''}</button>
              <button type="button" class="scope-btn" data-scope="history" role="tab" title="Alt+3">История</button>
              <button type="button" class="scope-btn" data-scope="shortcuts" role="tab" title="Alt+4">Ярлыки${scCount ? `<span class="scope-cnt">${scCount}</span>` : ''}</button>
            </div>
            <div class="engines" aria-label="Быстрые поисковики">
              ${quickEngines.map((p) => `<button type="button" class="eng-btn" data-pref="${p.prefix}" style="--c:${p.color}" title="${esc(p.label)} (${p.prefix} + Пробел)"><i></i><span>${p.prefix}</span></button>`).join('')}
            </div>
          </div>

          ${topSites.length ? `
            <div class="dock-wrap">
              <div class="dock">
                ${topSites.map((s, idx) => {
                  const fav = faviconUrl(s.url);
                  const cleanTitle = (s.title || hostOf(s.url)).split(/\s[—–|-]\s/)[0];
                  const mono = esc(monogramOf(cleanTitle, s.url));
                  return `
                    <button type="button" class="dock-tile" data-url="${esc(s.url)}" title="${esc(s.title || s.url)} (Ctrl+${idx + 1})">
                      <span class="qk-badge">${idx + 1}</span>
                      <span class="dock-ico">
                        <span class="dock-mono"${fav ? '' : ' style="display:grid"'}>${mono}</span>
                        ${fav ? `<img src="${esc(fav)}" alt="" loading="lazy" decoding="async" onerror="if(this.previousElementSibling)this.previousElementSibling.style.display='grid';this.remove()">` : ''}
                      </span>
                      <span class="dock-lbl">${esc(cleanTitle)}</span>
                    </button>`;
                }).join('')}
              </div>
            </div>` : ''}

          <div class="list" role="listbox"></div>

          <div class="foot">
            <div class="hints">
              <span><kbd>↑↓</kbd> выбор</span>
              <span><kbd>↵</kbd> ${openInNew ? 'новая' : 'текущая'}</span>
              <span><kbd>Ctrl+↵</kbd> в фоне</span>
              <span><kbd>Ctrl+1–6</kbd> быстро</span>
              <span><kbd>Alt+X</kbd> закрыть вкладку</span>
            </div>
            <div class="foot-right">
              <span class="brand-mark"><span class="brand-dots"><i></i><i></i><i></i></span>Home Desk</span>
              <button type="button" class="foot-btn theme-btn" title="Тема окна поиска" aria-haspopup="menu" aria-expanded="false">
                <span class="theme-dot" aria-hidden="true"></span>
                <span class="theme-btn-lbl">${esc(resolvedTheme.shortLabel)}</span>
              </button>
              <button type="button" class="foot-btn shortcut-btn" title="Настроить горячую клавишу в Chrome">
                ${ICONS.sliders}
                <span>${esc(initData.shortcut || 'Alt+T')}</span>
              </button>
            </div>
          </div>
          <div class="theme-pop" role="menu" aria-label="Тема окна поиска" hidden>
            ${buildThemePopHtml(resolvedTheme.choice, resolvedTheme.deskLabel)}
          </div>
        </div>
      </div>
    `;

    (document.documentElement || document.body).appendChild(hostEl);
    applyOverlayTheme(resolvedTheme);
    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      storageChangeHandler = (changes, areaName) => {
        if (areaName !== 'local' || !changes['nt:state'] || !isOpen) return;
        sendMsg({ type: 'HD_LAUNCHER_GET_THEME_CTX' }).then((res) => {
          if (!isOpen || !res?.ok) return;
          initData.theme = res.theme;
          initData.styleId = res.styleId;
          initData.palette = res.palette;
          initData.accent = res.accent;
          initData.launcherTheme = res.launcherTheme;
          applyOverlayTheme(resolveLauncherTheme(initData));
        });
      };
      chrome.storage.onChanged.addListener(storageChangeHandler);
    }
    window.addEventListener('keydown', onWindowKeyDownCapture, true);
    window.addEventListener('keyup', onWindowKeyUpCapture, true);
    window.addEventListener('blur', onWindowBlurResetMod);

    const backdrop = shadow.querySelector('.backdrop');
    const panel = shadow.querySelector('.panel');
    const inp = shadow.querySelector('.inp');
    const listEl = shadow.querySelector('.list');

    if (initData.draft) {
      inp.value = initData.draft;
      triggerRemoteSearch(inp.value);
    }

    renderList();
    inp.focus();
    if (inp.value) inp.select();

    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop) close(true);
    });

    panel.addEventListener('click', (e) => {
      if (e.target.closest('.esc-btn')) {
        close(true);
        return;
      }
      if (e.target.closest('.clear-btn')) {
        clearAll();
        return;
      }
      if (e.target.closest('.eng-chip')) {
        activeEngine = null;
        renderEngineChip();
        renderList();
        inp.focus();
        return;
      }
      if (e.target.closest('.theme-btn')) {
        setThemePopOpen(!themePopOpen);
        return;
      }
      const themeOpt = e.target.closest('.theme-opt');
      if (themeOpt) {
        const nextChoice = themeOpt.dataset.choice || 'sync';
        initData.launcherTheme = nextChoice;
        applyOverlayTheme(resolveLauncherTheme(initData, nextChoice));
        setThemePopOpen(false);
        sendMsg({ type: 'HD_LAUNCHER_SET_THEME', launcherTheme: nextChoice });
        window.dispatchEvent(new CustomEvent('hd:launcher-theme-changed', { detail: { launcherTheme: nextChoice } }));
        inp.focus();
        return;
      }
      if (themePopOpen && !e.target.closest('.theme-pop')) {
        setThemePopOpen(false);
      }
      if (e.target.closest('.shortcut-btn')) {
        sendMsg({ type: 'HD_LAUNCHER_OPEN_SHORTCUTS_PAGE' }).then(() => close(false));
        return;
      }
      const scopeBtn = e.target.closest('.scope-btn');
      if (scopeBtn) {
        setScope(scopeBtn.dataset.scope);
        inp.focus();
        return;
      }
      const engBtn = e.target.closest('.eng-btn');
      if (engBtn) {
        const picked = PREFIX_MAP[engBtn.dataset.pref] || null;
        activeEngine = (activeEngine && picked && activeEngine.id === picked.id) ? null : picked;
        if (activeEngine && activeScope !== 'all') setScope('all');
        renderEngineChip();
        renderList();
        inp.focus();
        return;
      }
      const dockTile = e.target.closest('.dock-tile');
      if (dockTile && dockTile.dataset.url) {
        openUrlAction(dockTile.dataset.url, { invert: e.shiftKey, background: e.ctrlKey || e.metaKey });
        return;
      }
      const closeTabBtn = e.target.closest('.row-close');
      if (closeTabBtn) {
        e.stopPropagation();
        closeTabById(Number(closeTabBtn.dataset.closeTab));
        inp.focus();
        return;
      }
      const rowBtn = e.target.closest('.row');
      if (rowBtn) {
        const row = currentRows[Number(rowBtn.dataset.idx)];
        if (row && typeof row.run === 'function') {
          row.run({ invert: e.shiftKey, background: e.ctrlKey || e.metaKey });
        }
      }
    });

    // Anti-cursor-hijack O(1) hover selection
    listEl.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      if (Date.now() - lastKbNavTs < 180) return;
      const dx = Math.abs(e.clientX - lastPointerX);
      const dy = Math.abs(e.clientY - lastPointerY);
      if (dx < 3 && dy < 3) return;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      const btn = e.target.closest('.row');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (Number.isFinite(idx)) updateSelection(idx, false);
    });

    inp.addEventListener('input', () => {
      const val = inp.value;
      if (!activeEngine && /^\S+\s$/.test(val)) {
        const key = val.trim().toLowerCase();
        if (PREFIX_MAP[key]) {
          activeEngine = PREFIX_MAP[key];
          inp.value = '';
          if (activeScope !== 'all') setScope('all');
          renderEngineChip();
          renderList();
          return;
        }
      }
      selectedIdx = 0;
      renderList();
      triggerRemoteSearch(inp.value);
    });
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'HD_TOGGLE_LAUNCHER') {
      open();
    }
  });

  window.__HD_OPEN_ZEN_LAUNCHER = open;
  if (IS_STANDALONE) {
    open();
  }
})();
