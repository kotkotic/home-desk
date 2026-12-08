// Home Desk — Welcome Onboarding Mini-Guide (v7.2.0)

import { getWidgetPreviewMarkup } from './widgetPreviews.js';
import { WIDGETS } from './model.js';

function pluralWidgets(n) {
  const m100 = n % 100;
  const m10 = n % 10;
  if (m100 >= 11 && m100 <= 19) return 'виджетов';
  if (m10 === 1) return 'виджет';
  if (m10 >= 2 && m10 <= 4) return 'виджета';
  return 'виджетов';
}

const ONBOARDING_KEY = 'nt:onboarding_v1';
const GUIDE_VERSION = '7.2.0';

let activeBackdrop = null;
let activeKeyHandler = null;

export async function isOnboardingDone() {
  try {
    if (chrome?.storage?.local) {
      const res = await chrome.storage.local.get(ONBOARDING_KEY);
      return Boolean(res?.[ONBOARDING_KEY]?.completed);
    }
  } catch (_) {}
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    return Boolean(raw && JSON.parse(raw)?.completed);
  } catch (_) {
    return false;
  }
}

export async function markOnboardingDone() {
  const payload = { completed: true, version: GUIDE_VERSION, at: Date.now() };
  try {
    if (chrome?.storage?.local) {
      await chrome.storage.local.set({ [ONBOARDING_KEY]: payload });
    }
  } catch (_) {}
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(payload));
  } catch (_) {}
}

export function closeWelcomeGuide() {
  if (activeKeyHandler) {
    document.removeEventListener('keydown', activeKeyHandler, true);
    activeKeyHandler = null;
  }
  if (!activeBackdrop) return;
  const el = activeBackdrop;
  activeBackdrop = null;
  el.classList.remove('show');
  setTimeout(() => {
    try { el.remove(); } catch (_) {}
  }, 220);
}

const THEME_PRESETS = [
  {
    key: 'clay-sand',
    themeId: 'clay',
    styleId: 'sand',
    title: 'Clay · Warm Paper',
    sub: 'Архивная бумага и киноварь',
    bg: '#EAE5DA',
    card1: '#FAF7F1',
    card1Border: 'rgba(31, 27, 23, 0.14)',
    card2: '#F3E9CB',
    card2Border: 'rgba(138, 108, 38, 0.22)',
    dot1: '#1F1B17',
    dot2: '#C64123',
    cta: '#C64123',
  },
  {
    key: 'clay-espresso',
    themeId: 'clay',
    styleId: 'espresso',
    title: 'Clay · Nocturne',
    sub: 'Тёмный редакционный ноктюрн',
    bg: '#131210',
    card1: '#1B1917',
    card1Border: 'rgba(239, 236, 230, 0.12)',
    card2: '#2E2719',
    card2Border: 'rgba(239, 236, 230, 0.10)',
    dot1: '#EFECE6',
    dot2: '#DF5D3F',
    cta: '#DF5D3F',
  },
  {
    key: 'gta6-auto',
    themeId: 'gta6',
    styleId: 'auto',
    title: 'Vice HUD · Night Drive',
    sub: 'Индиго-HUD и контур на ховере',
    bg: 'linear-gradient(135deg, #2e4a62 0%, #532f48 54%, #0a0d16 100%)',
    card1: 'rgba(16, 21, 34, 0.88)',
    card1Border: 'rgba(255, 255, 255, 0.16)',
    card2: 'rgba(56, 217, 192, 0.18)',
    card2Border: 'rgba(56, 217, 192, 0.38)',
    dot1: '#FFFFFF',
    dot2: '#38D9C0',
    cta: '#FF3B82',
    sharp: true,
  },
  {
    key: 'liquid-noir',
    themeId: 'liquid',
    styleId: 'noir',
    title: 'Liquid Glass · macOS',
    sub: 'Глубокое стекло и верхний блик',
    bg: 'linear-gradient(150deg, #2A2D34 0%, #1F2228 50%, #14161A 100%)',
    card1: 'rgba(38, 41, 52, 0.68)',
    card1Border: 'rgba(255, 255, 255, 0.20)',
    card2: 'rgba(58, 62, 71, 0.64)',
    card2Border: 'rgba(255, 255, 255, 0.14)',
    dot1: '#FFFFFF',
    dot2: '#A0A8B8',
    cta: '#E8ECF4',
  },
  {
    key: 'nothing-obsidian',
    themeId: 'nothing',
    styleId: 'obsidian',
    title: 'Nothing · Obsidian',
    sub: 'Матовый графит + Red #D71921',
    bg: '#0A0A0B',
    card1: '#111113',
    card1Border: 'rgba(255, 255, 255, 0.11)',
    card2: '#17171A',
    card2Border: 'rgba(215, 25, 33, 0.36)',
    dot1: '#F3F4F6',
    dot2: '#D71921',
    cta: '#D71921',
    dotted: true,
  },
  {
    key: 'nothing-graphite',
    themeId: 'nothing',
    styleId: 'graphite',
    title: 'Nothing · Graphite',
    sub: 'Серебряный монохром',
    bg: '#101114',
    card1: '#16181D',
    card1Border: 'rgba(255, 255, 255, 0.12)',
    card2: '#1D1F26',
    card2Border: 'rgba(232, 234, 239, 0.24)',
    dot1: '#F3F4F6',
    dot2: '#9DA3B0',
    cta: '#E8EAEF',
    dotted: true,
  },
];

const FEATURED_WIDGETS = [
  {
    id: 'sketchpad',
    name: 'Quick Canvas',
    span: '5×5',
    desc: 'Бесконечная доска, ластик, фигуры, Ctrl+V и PNG.',
    tip: 'В полноэкранном режиме Quick Canvas поддерживает несколько досок, ластик (E), фигуры, панорамирование и вставку скриншотов из Alt+S.',
  },
  {
    id: 'note',
    name: 'Умные заметки',
    span: '5×4',
    desc: 'Заметки, чек-листы и фото внутри текста с кропом.',
    tip: 'Внутри заметок и по Alt+N можно вставлять картинки, менять их размер, кадрировать и разворачивать редактор на весь экран.',
  },
  {
    id: 'ghpulse',
    name: 'GitHub Pulse',
    span: '4×4',
    desc: 'Heatmap контрибуций, активные репо и события.',
    tip: 'В развёрнутом окне показывает карту активности по дням, список свежих репозиториев и статус лимита GitHub API.',
  },
  {
    id: 'bmfolder',
    name: 'Папка закладок',
    span: '4×4',
    desc: 'Живое содержимое выбранной папки браузера.',
    tip: 'Синхронизируется с chrome.bookmarks в реальном времени: можно искать ссылки, открывать всё списком или управлять элементами по ПКМ.',
  },
  {
    id: 'readlater',
    name: 'Прочитать позже',
    span: '4×3',
    desc: 'Очередь отложенных статей с фильтром и архивом.',
    tip: 'Добавляй страницы прямо через плавающий квадратик выделения или ПКМ → Home Desk и синхронизируй через Gist Sync.',
  },
  {
    id: 'photo',
    name: 'Фото · Кадрирование',
    span: '4×4',
    desc: 'Точный кроп и фокус снимка в карточке и заметках.',
    tip: 'Картинки внутри заметок тоже можно перемещать, масштабировать и кадрировать, а саму заметку — раскрыть на весь экран.',
  },
];

const CHROME_FEATURES = [
  {
    id: 'selection',
    title: 'Умное выделение',
    kbd: '28×28 · ПКМ',
    desc: 'Квадратик держится за текст при скролле: перевод, Ask AI, смена регистра и ПКМ.',
    tip: 'Выдели текст на любой странице — перевод появляется прямо в компактном окне с кнопкой копирования.',
    preview: `
      <div class="wp-card hd-fp-card">
        <div class="hd-fp-sel-doc">
          <div class="hd-fp-line short"></div>
          <div class="hd-fp-sel-row">
            <span class="hd-fp-highlight wp-anim">Selected</span>
            <span class="hd-fp-sq wp-anim">
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="3" y="3" width="4" height="4" rx="1"/><rect x="9" y="3" width="4" height="4" rx="1"/><rect x="3" y="9" width="4" height="4" rx="1"/><path d="M11 9v4M9 11h4"/></svg>
            </span>
          </div>
          <div class="hd-fp-sel-pop wp-anim">
            <span>Перевод</span>
            <span>AI</span>
            <span>Аа</span>
          </div>
        </div>
      </div>
    `,
  },
  {
    id: 'vinyl',
    title: 'Виниловый плеер',
    kbd: 'Audio',
    desc: 'Тащи за любую часть диска, меняй размер S/M/L и крепи к углам экрана.',
    kbdTitle: 'Появляется на вкладках со звуком',
    tip: 'Правый клик по диску открывает компактное меню с быстрым перемещением по углам и центру, размером S/M/L и темой.',
    preview: `
      <div class="wp-card hd-fp-card hd-fp-vinyl-wrap">
        <div class="hd-fp-disc-col">
          <div class="hd-fp-disc wp-anim">
            <div class="hd-fp-disc-ring"></div>
            <div class="hd-fp-disc-core"></div>
          </div>
          <div class="hd-fp-snap-dots" aria-hidden="true">
            <span></span><span></span><span></span><span></span>
          </div>
        </div>
      </div>
    `,
  },
  {
    id: 'clip-note',
    title: 'Буфер и Заметка',
    kbd: 'Alt+V · N',
    desc: 'История копирований и блокнот поверх сайтов с полноэкранным режимом.',
    tip: 'Alt+V открывает историю буфера, Alt+N — плавающую заметку с переключением в полноэкранный редактор.',
    preview: `
      <div class="wp-card hd-fp-card">
        <div class="hd-fp-win">
          <div class="hd-fp-win-top">
            <span class="hd-fp-tag">Заметка</span>
            <span class="hd-fp-fs wp-anim" aria-hidden="true"></span>
          </div>
          <div class="hd-fp-clip-item is-accent"></div>
          <div class="hd-fp-clip-item"></div>
          <div class="hd-fp-clip-item short"></div>
        </div>
      </div>
    `,
  },
  {
    id: 'pin-peek',
    title: 'Скриншот и Peek',
    kbd: 'Alt+S · P',
    desc: 'Закрепляй область экрана как стикер или открой вкладку в окне PiP.',
    tip: 'Alt+S вырезает область экрана поверх страницы (можно сразу вставить в Quick Canvas через Ctrl+V). Alt+P или Alt+Клик — мини-окно.',
    preview: `
      <div class="wp-card hd-fp-card">
        <div class="hd-fp-crop-stage">
          <div class="hd-fp-crop-box wp-anim">
            <i class="tl"></i><i class="tr"></i><i class="bl"></i><i class="br"></i>
            <span class="hd-fp-pin-tag">PIN</span>
          </div>
          <div class="hd-fp-pip-badge">PiP</div>
        </div>
      </div>
    `,
  },
  {
    id: 'search-boost',
    title: 'Поиск и Boosts',
    kbd: 'Alt+T · B',
    desc: 'Живой поиск по вкладкам и окнам (Alt+T) + личные стили сайта (Alt+B).',
    tip: 'Site Boosts (Alt+B) позволяет менять фон, шрифт, масштаб и скрывать лишние блоки с привязкой к домену.',
    preview: `
      <div class="wp-card hd-fp-card">
        <div class="hd-fp-spot">
          <div class="hd-fp-spot-bar wp-anim">
            <span class="hd-fp-lens"></span>
            <span class="hd-fp-query"></span>
          </div>
          <div class="hd-fp-boost-row">
            <span class="hd-fp-line med"></span>
            <span class="hd-fp-pill-sw wp-anim"><i></i></span>
          </div>
        </div>
      </div>
    `,
  },
  {
    id: 'topbar-vpn',
    title: 'Загрузки и Сеть/VPN',
    kbd: 'Шапка',
    desc: 'Поповер загрузок в шапке без лишнего шума и индикатор сети/VPN в углу.',
    tip: 'Все активные загрузки и история собраны в одной кнопке шапки, а пинг и статус VPN — в виджете сети в углу экрана.',
    preview: `
      <div class="wp-card hd-fp-card">
        <div class="hd-fp-topbar-demo">
          <div class="hd-fp-dl-btn">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v7"/><path d="m5 7 3 3 3-3"/><path d="M3 13h10"/></svg>
          </div>
          <div class="hd-fp-dl-pop">
            <span class="hd-fp-line short"></span>
            <span class="hd-fp-prog"><i class="wp-anim"></i></span>
          </div>
        </div>
        <div class="hd-fp-vpn-pill">
          <span class="hd-fp-vpn-dot wp-anim"></span>
          <span>VPN · 18ms</span>
        </div>
      </div>
    `,
  },
];

/**
 * Opens the interactive multi-step onboarding tutorial modal.
 * @param {object} opts
 * @param {() => { themeId: string, styleId: string, accent: string }} opts.getCurrentAppearance
 * @param {(themeId: string, styleId: string) => void} opts.onPickTheme
 * @param {(color: string) => void} opts.onPickAccent
 * @param {(msg: string) => void} opts.toast
 */
export function openWelcomeGuide({
  getCurrentAppearance,
  onPickTheme,
  onPickAccent,
  toast,
} = {}) {
  closeWelcomeGuide();

  const cur = (typeof getCurrentAppearance === 'function' ? getCurrentAppearance() : null) || {
    themeId: 'clay',
    styleId: 'sand',
    accent: '',
  };

  const exactPreset = THEME_PRESETS.find((t) => t.key === `${cur.themeId}-${cur.styleId}`);
  const familyPreset = THEME_PRESETS.find((t) => t.themeId === cur.themeId);
  let activeKey = exactPreset?.key || familyPreset?.key || 'clay-sand';

  let currentStep = 0;
  let activeWidgetId = FEATURED_WIDGETS[0].id;
  let activeFeatureId = CHROME_FEATURES[0].id;
  let gridEditDemo = false;

  const back = document.createElement('div');
  back.className = 'dialog-back welcome-backdrop';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-modal', 'true');
  back.setAttribute('aria-labelledby', 'hdWelcomeTitle');

  const modal = document.createElement('div');
  modal.className = `welcome-modal${cur.themeId === 'gta6' ? ' modal-pause-editorial' : ''}`;

  const themeCardsHtml = THEME_PRESETS.map((t) => {
    const isAct = t.key === activeKey;
    const rad = t.sharp ? '2px' : '6px';
    const dotRad = t.sharp ? '1px' : '99px';
    const prevCls = `hd-tprev${t.dotted ? ' is-dotted' : ''}`;
    return `
      <button type="button" class="hd-tcard${isAct ? ' active' : ''}" data-pick-key="${t.key}" role="radio" aria-checked="${isAct ? 'true' : 'false'}">
        <div class="${prevCls}" style="background:${t.bg};">
          <div class="hd-tmini-bar">
            <div class="hd-tmini-dots">
              <span style="background:${t.dot1}; border-radius:${dotRad};"></span>
              <span style="background:${t.dot2}; border-radius:${dotRad};"></span>
            </div>
            <div class="hd-tmini-cta" style="background:${t.cta}; border-radius:${dotRad};"></div>
          </div>
          <div class="hd-tmini-cards">
            <span style="background:${t.card1}; border:1px solid ${t.card1Border}; border-radius:${rad};"></span>
            <span style="background:${t.card2}; border:1px solid ${t.card2Border}; border-radius:${rad};"></span>
            <span style="background:${t.card1}; border:1px solid ${t.card1Border}; border-radius:${rad};"></span>
          </div>
        </div>
        <div class="hd-tmeta">
          <div class="hd-tmeta-copy">
            <div class="hd-tmeta-title">${t.title}</div>
            <div class="hd-tmeta-sub">${t.sub}</div>
          </div>
          <span class="hd-tcheck" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </span>
        </div>
      </button>
    `;
  }).join('');

  const widgetCardsHtml = FEATURED_WIDGETS.map((w, idx) => `
    <button type="button" class="hd-wm-wcard${idx === 0 ? ' is-active' : ''}" data-widget-card="${w.id}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
      <div class="wg-gal-preview hd-wm-wprev">
        <div class="widget-preview-stage" data-widget-id="${w.id}">
          ${getWidgetPreviewMarkup(w.id)}
        </div>
      </div>
      <div class="hd-wm-wmeta">
        <div class="hd-wm-wrow">
          <span class="hd-wm-wtitle">${w.name}</span>
          <span class="hd-wm-wspan">${w.span}</span>
        </div>
        <p class="hd-wm-wdesc">${w.desc}</p>
      </div>
      <span class="hd-demo-handle" aria-hidden="true"></span>
    </button>
  `).join('');

  const featureCardsHtml = CHROME_FEATURES.map((f, idx) => `
    <button type="button" class="hd-wm-fcard${idx === 0 ? ' is-active' : ''}" data-feature-card="${f.id}" aria-pressed="${idx === 0 ? 'true' : 'false'}">
      <div class="wg-gal-preview hd-wm-wprev hd-wm-fprev">
        <div class="widget-preview-stage">
          ${f.preview}
        </div>
      </div>
      <div class="hd-wm-wmeta">
        <div class="hd-wm-wrow">
          <span class="hd-wm-wtitle">${f.title}</span>
          <span class="hd-wm-fkbd"${f.kbdTitle ? ` title="${f.kbdTitle}"` : ''}>${f.kbd}</span>
        </div>
        <p class="hd-wm-wdesc">${f.desc}</p>
      </div>
    </button>
  `).join('');

  const curAccent = String(cur.accent || '').toUpperCase();

  modal.innerHTML = `
    <div class="hd-wm-head">
      <div class="hd-wm-brand">
        <div class="hd-wm-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/></svg>
        </div>
        <div class="hd-wm-brand-text">
          <span class="hd-wm-brand-name" id="hdWelcomeTitle">Home Desk</span>
          <span class="hd-wm-brand-sub">v7.2 · Быстрый гид · 4 шага</span>
        </div>
      </div>
      <button type="button" class="hd-wm-skip">Пропустить</button>
    </div>

    <nav class="hd-wm-steps" aria-label="Шаги знакомства">
      <button type="button" class="hd-wm-step active" data-step="0"><span class="hd-wm-num">1</span><span>Темы</span></button>
      <button type="button" class="hd-wm-step" data-step="1"><span class="hd-wm-num">2</span><span>Виджеты</span></button>
      <button type="button" class="hd-wm-step" data-step="2"><span class="hd-wm-num">3</span><span>Фишки</span></button>
      <button type="button" class="hd-wm-step" data-step="3"><span class="hd-wm-num">4</span><span>Данные</span></button>
    </nav>

    <div class="hd-wm-body">
      <!-- STEP 1: 4 Theme Systems + Live Accent -->
      <section class="hd-wm-pane active" data-pane="0">
        <div class="hd-wm-intro">
          <h2>Добро пожаловать в Home Desk v7.2</h2>
          <p>Личный рабочий стол в новой вкладке и поверх сайтов. Выбери любую из 4 дизайн-систем — фон, стекло и карточки за окном переключатся вживую.</p>
        </div>

        <div class="hd-tgrid" role="radiogroup" aria-label="Выбор темы оформления">${themeCardsHtml}</div>

        <div class="hd-swatch-demo">
          <span class="hd-swatch-label">Попробуй акцентный цвет или загрузи фото/видео в «Настройки → Фон»:</span>
          <div class="hd-swatch-row" role="group" aria-label="Пример акцентного цвета">
            <button type="button" class="hd-swatch${!curAccent ? ' active' : ''}" data-accent="" title="Стандартный акцент темы"></button>
            <button type="button" class="hd-swatch${curAccent === '#E02424' ? ' active' : ''}" data-accent="#E02424" title="Nothing Red" style="background:#E02424;"></button>
            <button type="button" class="hd-swatch${curAccent === '#FF3B82' ? ' active' : ''}" data-accent="#FF3B82" title="Vice Pink" style="background:#FF3B82;"></button>
            <button type="button" class="hd-swatch${curAccent === '#2F8F6B' ? ' active' : ''}" data-accent="#2F8F6B" title="Изумруд" style="background:#2F8F6B;"></button>
            <button type="button" class="hd-swatch${curAccent === '#3B7DDD' ? ' active' : ''}" data-accent="#3B7DDD" title="Кобальт" style="background:#3B7DDD;"></button>
          </div>
        </div>
      </section>

      <!-- STEP 2: Real Live Widget Mini-Previews -->
      <section class="hd-wm-pane" data-pane="1">
        <div class="hd-wm-intro">
          <h2>${WIDGETS.length} ${pluralWidgets(WIDGETS.length)} с живым предпросмотром</h2>
          <p>Новые инструменты v7.2 прямо на сетке. Наведи курсор или нажми на карточку, чтобы увидеть анимацию превью, как в галерее «+ Виджет».</p>
        </div>

        <div class="hd-wm-showcase-bar">
          <span class="hd-demo-label">Главные виджеты и новинки</span>
          <div class="hd-demo-btns">
            <button type="button" class="hd-mini-btn hd-demo-edit">Показать режим сетки (E)</button>
            <span class="hd-kbd" title="Открыть галерею виджетов">+ N</span>
            <span class="hd-kbd" title="Отменить действие">Ctrl+Z</span>
          </div>
        </div>

        <div class="hd-wm-wgrid">${widgetCardsHtml}</div>

        <div class="hd-wm-tip-bar" data-wm-widget-tip>
          <span class="hd-wm-tip-dot" aria-hidden="true"></span>
          <span>${FEATURED_WIDGETS[0].tip}</span>
        </div>
      </section>

      <!-- STEP 3: Chrome Overlays & Hotkey Mini-Previews -->
      <section class="hd-wm-pane" data-pane="2">
        <div class="hd-wm-intro">
          <h2>Фишки поверх любых сайтов</h2>
          <p>Оверлеи, умное выделение, музыка и быстрые команды Chrome — в единой визуальной системе Home Desk.</p>
        </div>

        <div class="hd-wm-fgrid">${featureCardsHtml}</div>

        <div class="hd-wm-tip-bar" data-wm-feature-tip>
          <span class="hd-wm-tip-dot" aria-hidden="true"></span>
          <span>${CHROME_FEATURES[0].tip}</span>
        </div>

        <div class="hd-wm-subhint">
          Глобальные клавиши (<code>Alt+T</code>, <code>Alt+V</code>, <code>Alt+N</code>, <code>Alt+S</code>, <code>Alt+B</code>, <code>Alt+P</code>) можно переназначить в <code>chrome://extensions/shortcuts</code>.
        </div>
      </section>

      <!-- STEP 4: Sync, Backup & Safe Updates -->
      <section class="hd-wm-pane" data-pane="3">
        <div class="hd-wm-intro">
          <h2>Синхронизация, локальность и обновления</h2>
          <p>Никаких обязательных аккаунтов. Данные хранятся в твоём Chrome, а при желании синхронизируются через личный GitHub Gist.</p>
        </div>

        <div class="hd-glist">
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m8 11 4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></div>
            <div class="hd-gcopy">
              <strong>GitHub Gist Sync между устройствами</strong>
              <span>Подключи токен в «Настройки → Синхронизация», чтобы переносить страницы, заметки и очередь «Прочитать позже» в приватный Gist.</span>
            </div>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></div>
            <div class="hd-gcopy">
              <strong>Резервная копия JSON + Side Panel</strong>
              <span>Экспорт всего стола в один файл в «Настройки → Система». Клик по иконке расширения открывает боковую панель поверх любой вкладки.</span>
            </div>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg></div>
            <div class="hd-gcopy">
              <strong>Релизы GitHub и повторный запуск гида</strong>
              <span>Новые версии отображаются в «Настройки → Обновления», а этот гид всегда доступен по кнопке «Настройки → Открыть гид».</span>
            </div>
          </div>
        </div>

        <div class="hd-safe-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/></svg>
          <div>
            <strong>Рабочий стол не слетит при обновлении:</strong> просто замени файлы в той же папке (или запусти <code>update.bat</code>) и нажми <strong>↻</strong> в <code>chrome://extensions</code>, не удаляя расширение.
          </div>
        </div>
      </section>
    </div>

    <footer class="hd-wm-foot">
      <span class="hd-wm-hint">Шаг 1 из 4 · Настройки → Открыть гид</span>
      <div class="hd-wm-actions">
        <button type="button" class="ghost hd-wm-prev" hidden>Назад</button>
        <button type="button" class="primary hd-wm-next">Дальше</button>
      </div>
    </footer>
  `;

  const stepBtns = Array.from(modal.querySelectorAll('.hd-wm-step'));
  const panes = Array.from(modal.querySelectorAll('.hd-wm-pane'));
  const prevBtn = modal.querySelector('.hd-wm-prev');
  const nextBtn = modal.querySelector('.hd-wm-next');
  const hintEl = modal.querySelector('.hd-wm-hint');
  const skipBtn = modal.querySelector('.hd-wm-skip');
  const demoEditBtn = modal.querySelector('.hd-demo-edit');
  const widgetGridEl = modal.querySelector('.hd-wm-wgrid');
  const widgetTipEl = modal.querySelector('[data-wm-widget-tip] span:last-child');
  const featureTipEl = modal.querySelector('[data-wm-feature-tip] span:last-child');

  const renderStep = (idx) => {
    currentStep = Math.max(0, Math.min(panes.length - 1, idx));
    panes.forEach((p, i) => p.classList.toggle('active', i === currentStep));
    stepBtns.forEach((b, i) => {
      b.classList.toggle('active', i === currentStep);
      b.classList.toggle('done', i < currentStep);
    });
    if (prevBtn) prevBtn.hidden = currentStep === 0;
    if (nextBtn) nextBtn.textContent = currentStep === panes.length - 1 ? 'Открыть Home Desk' : 'Дальше';
    if (hintEl) hintEl.textContent = `Шаг ${currentStep + 1} из ${panes.length} · Настройки → Открыть гид`;
  };

  const finishGuide = async (showGreeting) => {
    await markOnboardingDone();
    closeWelcomeGuide();
    if (showGreeting && typeof toast === 'function') {
      toast('Добро пожаловать в Home Desk v7.2!');
    }
  };

  stepBtns.forEach((btn) => {
    btn.addEventListener('click', () => renderStep(Number(btn.dataset.step)));
  });

  modal.querySelectorAll('.hd-tcard').forEach((card) => {
    card.addEventListener('click', () => {
      const preset = THEME_PRESETS.find((t) => t.key === card.dataset.pickKey);
      if (!preset) return;
      activeKey = preset.key;
      modal.querySelectorAll('.hd-tcard').forEach((c) => {
        const isAct = c.dataset.pickKey === activeKey;
        c.classList.toggle('active', isAct);
        c.setAttribute('aria-checked', String(isAct));
      });
      modal.classList.toggle('modal-pause-editorial', preset.themeId === 'gta6');
      if (typeof onPickTheme === 'function') {
        onPickTheme(preset.themeId, preset.styleId);
      }
      modal.querySelectorAll('.hd-swatch').forEach((s, i) => s.classList.toggle('active', i === 0));
    });
  });

  modal.querySelectorAll('.hd-wm-wcard').forEach((card) => {
    card.addEventListener('click', () => {
      const w = FEATURED_WIDGETS.find((x) => x.id === card.dataset.widgetCard);
      if (!w) return;
      activeWidgetId = w.id;
      modal.querySelectorAll('.hd-wm-wcard').forEach((c) => {
        const isAct = c.dataset.widgetCard === activeWidgetId;
        c.classList.toggle('is-active', isAct);
        c.setAttribute('aria-pressed', String(isAct));
      });
      if (widgetTipEl) widgetTipEl.textContent = w.tip;
    });
  });

  modal.querySelectorAll('.hd-wm-fcard').forEach((card) => {
    card.addEventListener('click', () => {
      const f = CHROME_FEATURES.find((x) => x.id === card.dataset.featureCard);
      if (!f) return;
      activeFeatureId = f.id;
      modal.querySelectorAll('.hd-wm-fcard').forEach((c) => {
        const isAct = c.dataset.featureCard === activeFeatureId;
        c.classList.toggle('is-active', isAct);
        c.setAttribute('aria-pressed', String(isAct));
      });
      if (featureTipEl) featureTipEl.textContent = f.tip;
    });
  });

  demoEditBtn?.addEventListener('click', () => {
    gridEditDemo = !gridEditDemo;
    widgetGridEl?.classList.toggle('is-editing', gridEditDemo);
    demoEditBtn.classList.toggle('active', gridEditDemo);
    demoEditBtn.textContent = gridEditDemo ? 'Скрыть режим сетки (E)' : 'Показать режим сетки (E)';
  });

  modal.querySelectorAll('.hd-swatch').forEach((sw) => {
    sw.addEventListener('click', () => {
      modal.querySelectorAll('.hd-swatch').forEach((x) => x.classList.toggle('active', x === sw));
      if (typeof onPickAccent === 'function') {
        onPickAccent(sw.dataset.accent || '');
      }
    });
  });

  prevBtn?.addEventListener('click', () => renderStep(currentStep - 1));
  nextBtn?.addEventListener('click', () => {
    if (currentStep < panes.length - 1) renderStep(currentStep + 1);
    else finishGuide(true);
  });
  skipBtn?.addEventListener('click', () => finishGuide(false));

  back.addEventListener('pointerdown', (e) => {
    if (e.target === back) finishGuide(false);
  });

  activeKeyHandler = (e) => {
    if (!activeBackdrop) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      finishGuide(false);
    } else if (e.key === 'ArrowRight') {
      if (currentStep < panes.length - 1) renderStep(currentStep + 1);
    } else if (e.key === 'ArrowLeft') {
      if (currentStep > 0) renderStep(currentStep - 1);
    }
  };
  document.addEventListener('keydown', activeKeyHandler, true);

  back.appendChild(modal);
  document.body.appendChild(back);
  void back.offsetWidth;
  back.classList.add('show');
  activeBackdrop = back;
}
