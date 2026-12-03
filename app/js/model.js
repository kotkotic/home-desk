// Data model v3: state -> pages -> items. Preserves full backward compatibility with v1/v2 saves,
// supports multi-theme + per-theme style variants (Clay Studio & GTA VI Vice HUD),
// and safely migrates removed legacy widgets (such as teleprompter -> note archive).
import { QUOTES } from './presets.js';
import { DEFAULT_HOTKEYS, normalizeHotkeys } from './hotkeys.js';
import { defaultSurfaceAlpha, normalizeSurfaceAlpha } from './surface_alpha.js';
import { normalizeIconScale } from './icon_scale.js';
import { normalizeTextScale } from './text_scale.js';

export const VERSION = 3;

export const SPAN = {
  s: [2, 2], m: [4, 2], l: [4, 4],
  wide: [8, 4], big: [12, 6], xl: [8, 8], full: [12, 8],
};

// Fine-grained grid: 36px cell + 8px gap = 44px step.
export const DENSITIES = {
  standard: { label: 'Standard', cell: 36, gap: 8 },
};
export const DEFAULT_DENSITY = 'standard';

// Unified Multi-Theme Registry: each theme defines its own style variants (light/dark/time-of-day/etc.)
export const THEMES = {
  clay: {
    id: 'clay',
    name: 'Clay Studio',
    tagline: 'Тактильная матовая керамика и тёплый контраст',
    supportsRelief: true,
    supportsRadius: true,
    supportsGrain: true,
    supportsAutoTime: false,
    defaultStyle: 'sand',
    styles: [
      {
        id: 'sand',
        palette: 'sand',
        label: 'Sand Clay',
        shortLabel: 'Песок',
        toneLabel: 'Светлая',
        tone: 'light',
        desc: 'Тёплая матовая керамика и лавандовый акцент',
        accent: '#6E5CB4',
        lip: '#4E3E8E',
        swatches: ['#EFE6DB', '#6E5CB4', '#F1D996'],
        preview: { desk: '#DFD3C5', panel: '#EFE6DB', card: '#F6EFE6', accent: '#6E5CB4', note: '#F1D996', ink: '#2B2520' },
      },
      {
        id: 'almond',
        palette: 'almond',
        label: 'Warm Almond',
        shortLabel: 'Миндаль',
        toneLabel: 'Тёплая',
        tone: 'light',
        desc: 'Плотный миндальный фон и терракотовый акцент',
        accent: '#9E4E28',
        lip: '#763618',
        swatches: ['#E8D9C8', '#9E4E28', '#C5D0A2'],
        preview: { desk: '#D4C1AD', panel: '#E8D9C8', card: '#F0E3D4', accent: '#9E4E28', note: '#C5D0A2', ink: '#29211B' },
      },
      {
        id: 'espresso',
        palette: 'espresso',
        label: 'Espresso Clay',
        shortLabel: 'Эспрессо',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Тёмная матовая керамика для вечера',
        accent: '#ABA0EA',
        lip: '#6A58B2',
        swatches: ['#25211E', '#ABA0EA', '#3D3422'],
        preview: { desk: '#1C1917', panel: '#25211E', card: '#2F2A26', accent: '#ABA0EA', note: '#3D3422', ink: '#F2EBE3' },
      },
    ],
  },
  gta6: {
    id: 'gta6',
    name: 'GTA VI · Vice HUD',
    tagline: 'Острый HUD-интерфейс Leonida и Pause Editorial',
    supportsRelief: false,
    supportsRadius: false,
    supportsGrain: false,
    supportsAutoTime: true,
    defaultStyle: 'auto',
    styles: [
      {
        id: 'auto',
        palette: 'auto',
        label: 'Авто',
        shortLabel: 'Авто',
        toneLabel: 'По часам',
        tone: 'auto',
        desc: '06–17 День · 17–21 Вечер · 21–06 Ночь',
        accent: '#FF3B82',
        lip: '#B8215A',
        swatches: ['#3A586E', '#F08A5D', '#38D9C0'],
        preview: { desk: 'linear-gradient(135deg,#2e4a62 0%,#532f48 52%,#0f1526 100%)', panel: '#181a24', card: 'rgba(34,36,43,0.85)', accent: '#FF3B82', note: '#38D9C0', ink: '#FFFFFF' },
      },
      {
        id: 'day',
        palette: 'gta6-day',
        label: 'День',
        shortLabel: 'День',
        toneLabel: 'Ocean Beach',
        tone: 'day',
        desc: 'Пляж Майами, светлое стекло и Vice Hot Pink',
        accent: '#FF3B82',
        lip: '#B8215A',
        bgImage: 'assets/gta6/bg_day.jpg',
        swatches: ['#3A586E', '#F2F1EE', '#FF3B82'],
        preview: { desk: '#2E4A62', panel: '#22242B', card: 'rgba(242,241,238,0.92)', accent: '#FF3B82', note: '#38D9C0', ink: '#17191E' },
      },
      {
        id: 'dusk',
        palette: 'gta6-dusk',
        label: 'Вечер',
        shortLabel: 'Вечер',
        toneLabel: 'Vice Sunset',
        tone: 'dusk',
        desc: 'Приглушённый закат, сливовое стекло и янтарь',
        accent: '#F08A5D',
        lip: '#B35D37',
        bgImage: 'assets/gta6/bg_dusk.jpg',
        swatches: ['#3B2538', '#302734', '#F08A5D'],
        preview: { desk: '#3B2538', panel: '#201B24', card: '#302734', accent: '#F08A5D', note: '#E8B878', ink: '#FFF7F0' },
      },
      {
        id: 'night',
        palette: 'gta6-night',
        label: 'Ночь',
        shortLabel: 'Ночь',
        toneLabel: 'Leonida Bay',
        tone: 'dark',
        desc: 'Глубокий графит-индиго и океанская бирюза',
        accent: '#38D9C0',
        lip: '#1D8B7A',
        bgImage: 'assets/gta6/bg_night.jpg',
        swatches: ['#0D1018', '#1C2231', '#38D9C0'],
        preview: { desk: '#0D1018', panel: '#131722', card: '#1C2231', accent: '#38D9C0', note: '#6EA8FF', ink: '#F3F6FC' },
      },
    ],
  },
  liquid: {
    id: 'liquid',
    name: 'Liquid Glass',
    tagline: 'Тихий графит, свет сквозь окно и стекло с бликом',
    supportsRelief: false,
    supportsRadius: true,
    supportsGrain: false,
    supportsAutoTime: false,
    defaultStyle: 'noir',
    styles: [
      {
        id: 'noir',
        palette: 'liquid-noir',
        label: 'Noir',
        shortLabel: 'Noir',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Закатное окно в студию: графитовый свет и матовое стекло',
        accent: '#E8ECF4',
        lip: '#B9C0CD',
        swatches: ['#14161A', '#2A2D34', '#E8ECF4'],
        preview: { desk: 'linear-gradient(150deg,#2A2D34 0%,#1F2228 46%,#14161A 100%)', panel: 'rgba(30,32,38,0.55)', card: 'rgba(44,47,55,0.62)', accent: '#E8ECF4', note: '#3A3E47', ink: '#FFFFFF' },
      },
      {
        id: 'midsummer',
        palette: 'liquid-midsummer',
        label: 'Midsummer',
        shortLabel: 'Midsummer',
        toneLabel: 'Тёплая',
        tone: 'light',
        desc: 'Тёплый медовый свет на закате и янтарное стекло',
        accent: '#F0C98A',
        lip: '#C79A5B',
        swatches: ['#1C1A17', '#2E2A24', '#F0C98A'],
        preview: { desk: 'linear-gradient(150deg,#2E2A24 0%,#232019 46%,#1C1A17 100%)', panel: 'rgba(41,37,30,0.55)', card: 'rgba(56,50,40,0.62)', accent: '#F0C98A', note: '#4A4234', ink: '#FFF8EE' },
      },
    ],
  },
  nothing: {
    id: 'nothing',
    name: 'Studio Matte · Nothing',
    tagline: 'Тёмный матовый графит Apple/macOS и акценты Nothing OS',
    supportsRelief: false,
    supportsRadius: true,
    supportsGrain: false,
    supportsAutoTime: false,
    defaultStyle: 'obsidian',
    styles: [
      {
        id: 'obsidian',
        palette: 'nothing-obsidian',
        label: 'Obsidian Dot',
        shortLabel: 'Obsidian',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Глубокий матовый обсидиан, точечная сетка и фирменный красный акцент',
        accent: '#E02424',
        lip: '#9E1414',
        swatches: ['#0E0F12', '#16171B', '#E02424'],
        preview: { desk: '#0E0F12', panel: '#16171B', card: '#1C1E24', accent: '#E02424', note: '#232018', ink: '#F2F3F5' },
      },
      {
        id: 'graphite',
        palette: 'nothing-graphite',
        label: 'Graphite Mono',
        shortLabel: 'Graphite',
        toneLabel: 'Монохром',
        tone: 'dark',
        desc: 'Чистый студийный графит и монохромный серебряный акцент',
        accent: '#E6E8EE',
        lip: '#9DA3B0',
        swatches: ['#121316', '#1A1B20', '#E6E8EE'],
        preview: { desk: '#121316', panel: '#1A1B20', card: '#21232A', accent: '#E6E8EE', note: '#24252B', ink: '#F2F3F5' },
      },
    ],
  },
};

// Backward-compatible flat palette map for Clay Studio
export const CLAY_PALETTES = Object.fromEntries(
  THEMES.clay.styles.map((st) => [st.id, st]),
);

export function getGtaAutoTimeKey(now = new Date()) {
  const h = now.getHours();
  if (h >= 6 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

export function resolveThemeConfig(settings = {}, now = new Date()) {
  const themeId = THEMES[settings.theme] ? settings.theme : 'clay';
  const theme = THEMES[themeId];
  const savedMap = settings.themeStyles && typeof settings.themeStyles === 'object' ? settings.themeStyles : {};
  let styleId = savedMap[themeId];
  if (!styleId && themeId === 'clay' && CLAY_PALETTES[settings.palette]) {
    styleId = settings.palette;
  }
  if (!theme.styles.some((x) => x.id === styleId)) {
    styleId = theme.defaultStyle;
  }
  const selectedStyle = theme.styles.find((x) => x.id === styleId) || theme.styles[0];
  let effectiveStyle = selectedStyle;
  if (themeId === 'gta6' && selectedStyle.id === 'auto') {
    const autoKey = getGtaAutoTimeKey(now);
    effectiveStyle = theme.styles.find((x) => x.id === autoKey) || theme.styles[1];
  }
  return {
    themeId,
    theme,
    styleId: selectedStyle.id,
    selectedStyle,
    effectiveStyle,
    palette: effectiveStyle.palette,
  };
}

export const WIDGET_CATEGORIES = [
  { id: 'all', label: 'Все' },
  { id: 'time', label: 'Время и фокус' },
  { id: 'productivity', label: 'Продуктивность' },
  { id: 'info', label: 'Финансы и инфо' },
  { id: 'tools', label: 'Утилиты' },
  { id: 'relax', label: 'Антистресс и игры' },
];

// Widgets that support Full-Screen / Expanded Focus Mode
export const EXPANDABLE_TYPES = new Set([
  'kanban', 'note', 'calendar', 'habits', 'market', 'todo', 'breathing',
  'pomodoro', 'snippets', 'ambient', 'sessions', 'progress', 'moodtracker', 'rss',
]);

// Unconstrained board resize bounds; quick menu presets & Auto-Tidy use `presetMax`.
export const FREE_MAX_COLS = 64;
export const FREE_MAX_ROWS = 28;

// Single source of truth for widget defaults and micro minimums.
export const WIDGET_DEFS = {
  clock: {
    name: 'Часы',
    cat: 'time',
    desc: 'Время, дата и день недели',
    glow: '#38bdf8',
    span: [4, 3], min: [2, 1], presetMax: [12, 6], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  weather: {
    name: 'Погода',
    cat: 'info',
    desc: 'Живая погода Open-Meteo с прогнозом',
    glow: '#f59e0b',
    span: [4, 3], min: [2, 1], presetMax: [9, 6], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  calc: {
    name: 'Калькулятор',
    cat: 'tools',
    desc: 'Калькулятор с историей вычислений',
    glow: '#fb7185',
    span: [5, 7], min: [2, 2], presetMax: [8, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  calendar: {
    name: 'Календарь и события',
    cat: 'time',
    desc: 'Сетка месяца, события и отсчёт дней',
    glow: '#818cf8',
    span: [6, 7], min: [2, 2], presetMax: [12, 11], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  habits: {
    name: 'Трекер привычек',
    cat: 'productivity',
    desc: 'Привычки на 7 дней и матрица на месяц',
    glow: '#34d399',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  breathing: {
    name: 'Дыхание',
    cat: 'relax',
    desc: 'Дыхательные практики 4-7-8 и квадрат',
    glow: '#2dd4bf',
    span: [4, 5], min: [2, 2], presetMax: [9, 9], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  market: {
    name: 'Рынки и валюты',
    cat: 'info',
    desc: 'Курсы валют, крипта и мини-графики',
    glow: '#22c55e',
    span: [6, 5], min: [2, 2], presetMax: [14, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  colorpicker: {
    name: 'Color Picker',
    cat: 'tools',
    desc: 'Палитра HSV/Alpha, HEX, RGB и OKLCH',
    glow: '#c084fc',
    span: [5, 6], min: [2, 2], presetMax: [9, 9], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  pingpong: {
    name: 'Ping-Pong',
    cat: 'relax',
    desc: 'Мини-игра пинг-понг в стиле Nothing',
    glow: '#6E5CB4',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  shortcut: {
    name: 'Ярлык-ссылка',
    cat: 'tools',
    desc: 'Быстрый ярлык с каталогом сервисов',
    glow: '#60a5fa',
    span: [2, 2], min: [1, 1], presetMax: [6, 4], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  minifolder: {
    name: 'Панель ссылок',
    cat: 'tools',
    desc: 'Панель быстрых ссылок и пресетов',
    glow: '#38bdf8',
    span: [7, 4], min: [2, 1], presetMax: [14, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  search: {
    name: 'Поиск',
    cat: 'tools',
    desc: 'Поиск в Google, Яндекс, Brave, Perplexity, Wikipedia и др.',
    glow: '#94a3b8',
    span: [8, 2], min: [2, 1], presetMax: [16, 2], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  todo: {
    name: 'Задачи',
    cat: 'productivity',
    desc: 'Список дел с прогрессом и фильтрами',
    glow: '#4ade80',
    span: [6, 5], min: [2, 2], presetMax: [12, 12], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  kanban: {
    name: 'Канбан-доска',
    cat: 'productivity',
    desc: 'Доска с колонками, тегами и дедлайнами',
    glow: '#a78bfa',
    span: [12, 7], min: [3, 2], presetMax: [20, 14], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  note: {
    name: 'Заметка',
    cat: 'productivity',
    desc: 'Заметка с автосохранением и редактором',
    glow: '#fbbf24',
    span: [6, 5], min: [2, 1], presetMax: [14, 12], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  quote: {
    name: 'Цитата дня',
    cat: 'info',
    desc: 'Коллекция из 60 цитат с чистой типографикой',
    glow: '#e879f9',
    span: [6, 3], min: [2, 1], presetMax: [14, 6], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  progress: {
    name: 'Прогресс и события',
    cat: 'time',
    desc: 'Прогресс дня, недели, месяца и событий',
    glow: '#22d3ee',
    span: [5, 4], min: [2, 1], presetMax: [10, 8], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  moodtracker: {
    name: 'Трекер настроения',
    cat: 'relax',
    desc: 'Ежедневные отметки настроения и тренд',
    glow: '#f472b6',
    span: [6, 5], min: [2, 2], presetMax: [10, 9], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  coinflip: {
    name: 'Монетка',
    cat: 'relax',
    desc: '3D-монетка с 4 скинами и плавной физикой',
    glow: '#d99e34',
    span: [3, 3], min: [1, 1], presetMax: [6, 6], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  pomodoro: {
    name: 'Таймер',
    cat: 'time',
    desc: 'Гибкий таймер (ММ:СС) и режим Помодоро',
    glow: '#c7744b',
    span: [5, 6], min: [2, 2], presetMax: [9, 9], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  snippets: {
    name: 'Сниппеты текста',
    cat: 'tools',
    desc: 'Шаблоны текста и копирование в один клик',
    glow: '#6d8f42',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  ambient: {
    name: 'Фоновые звуки',
    cat: 'relax',
    desc: 'Автономный микшер шума и звуков природы на Web Audio API',
    glow: '#38bdf8',
    span: [6, 5], min: [2, 2], presetMax: [10, 8], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  sessions: {
    name: 'Сессии вкладок',
    cat: 'tools',
    desc: 'Сохранение и восстановление открытых вкладок окна',
    glow: '#60a5fa',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  converter: {
    name: 'Конвертер валют',
    cat: 'info',
    desc: 'Двусторонний пересчёт фиатных валют и криптовалют',
    glow: '#22c55e',
    span: [5, 4], min: [2, 2], presetMax: [9, 7], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  photo: {
    name: 'Фото',
    cat: 'relax',
    desc: 'Личные фотографии, слайдшоу и подписи',
    glow: '#f472b6',
    span: [4, 4], min: [1, 1], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  rss: {
    name: 'RSS Новости',
    cat: 'info',
    desc: 'Чистая лента новостей из ваших RSS и Atom источников',
    glow: '#fb923c',
    span: [5, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
};

export const WIDGETS = Object.entries(WIDGET_DEFS).map(([type, d]) => ({
  type, ...d, span: d.span.slice(), min: d.min.slice(), presetMax: (d.presetMax || d.max).slice(), max: d.max.slice(),
}));

export function defOf(type) {
  return WIDGET_DEFS[type] || {
    name: String(type || 'Виджет'),
    cat: 'tools',
    desc: '',
    glow: '#60a5fa',
    span: [4, 4],
    min: [2, 2],
    presetMax: [12, 12],
    max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  };
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function getLauncherThemeOptions() {
  const opts = [
    { value: 'sync', label: 'Как на домашней странице' },
    { value: 'dark', label: 'Тёмная (Obsidian)' },
  ];
  for (const th of Object.values(THEMES)) {
    for (const st of th.styles) {
      opts.push({
        value: `${th.id}:${st.id}`,
        label: `${th.name} · ${st.label}`,
      });
    }
  }
  return opts;
}

export function isValidLauncherTheme(val) {
  if (val === 'sync' || val === 'dark') return true;
  if (typeof val !== 'string' || !val.includes(':')) return false;
  const [tid, sid] = val.split(':');
  return Boolean(THEMES[tid] && THEMES[tid].styles.some((s) => s.id === sid));
}

export function defaultSettings() {
  return {
    theme: 'clay',       // clay | gta6 | liquid
    themeStyles: {
      clay: 'sand',      // sand | almond | espresso
      gta6: 'auto',      // auto | day | dusk | night
      liquid: 'noir',    // default Liquid Glass style (falls back to THEMES.liquid.defaultStyle if renamed)
      nothing: 'obsidian',
    },
    palette: 'sand',     // synced active palette for backward compat
    gtaDock: true,       // show side time-of-day dock in GTA VI theme
    gtaBlur: 7,          // backdrop blur px in GTA VI theme (0..18)
    relief: 'tactile',   // tactile | flat (Clay)
    press: true,
    grain: true,
    density: DEFAULT_DENSITY,
    cols: 12,
    customAccent: null,
    surfaceAlpha: defaultSurfaceAlpha(),
    iconScale: null,
    textScale: null,
    radius: 20,
    showNetBadge: true,
    netBadgeMetric: 'ping', // ping | speed
    hotkeysEnabled: true,
    hotkeys: { ...DEFAULT_HOTKEYS },
    launcherTheme: 'sync', // sync | dark | <themeId>:<styleId>
    background: { type: 'theme', value: '', mediaId: '', dim: 18, blur: 0, fit: 'cover', videoPaused: false, playbackRate: 1, adaptive: true, adaptiveIntensity: 'balanced', adaptiveSurfaces: true, adaptiveSwatch: '', cachedPalette: null }, // theme | color | media | image
  };
}

// Curated Bento Starter Templates (24-col desktop, 16-col medium, 12-col compact).
// Every layout is a 100% solid rectangle with zero holes, zero overlaps, and balanced widget proportions.
function _homeLinks() {
  return [
    { label: 'YouTube', url: 'https://www.youtube.com', icon: '▶', iconId: 'youtube', color: '#ff2b4a' },
    { label: 'Telegram', url: 'https://web.telegram.org', icon: '✈', iconId: 'telegram', color: '#29b6f6' },
    { label: 'GitHub', url: 'https://github.com', icon: '⌘', iconId: 'github', color: '#c9d1d9' },
    { label: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', iconId: 'chatgpt', color: '#10a37f' },
    { label: 'Gmail', url: 'https://mail.google.com', icon: 'M', iconId: 'gmail', color: '#ea4335' },
    { label: 'Google Drive', url: 'https://drive.google.com', icon: '△', iconId: 'gdrive', color: '#34a853' },
  ];
}

function _studyLinks() {
  return [
    { label: 'Google Drive', url: 'https://drive.google.com', icon: '△', iconId: 'gdrive', color: '#34a853' },
    { label: 'Notion', url: 'https://www.notion.so', icon: 'N', iconId: 'notion', color: '#e5e7eb' },
    { label: 'Wikipedia', url: 'https://ru.wikipedia.org', icon: 'W', iconId: 'wikipedia', color: '#cbd5e1' },
    { label: 'Переводчик', url: 'https://translate.google.com', icon: 'A文', iconId: 'translate', color: '#4285f4' },
    { label: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', iconId: 'chatgpt', color: '#10a37f' },
    { label: 'GitHub', url: 'https://github.com', icon: '⌘', iconId: 'github', color: '#c9d1d9' },
  ];
}

function _homeNoteText() {
  return 'Home Desk — твой рабочий стол\n\n• N — добавить виджет, E — настроить сетку\n• Темы Clay Studio, GTA VI · Vice HUD и Liquid Glass\n• AI-поиск, живые обои и полноэкранный режим на виджетах';
}

function _homeTodos() {
  return [
    { id: uid(), text: 'Выбрать тему и живые обои в настройках', done: false },
    { id: uid(), text: 'Настроить быстрые ссылки под свои сервисы', done: false },
    { id: uid(), text: 'Попробовать полноэкранный режим у заметок или задач', done: false },
  ];
}

export const STARTER_TEMPLATES = [
  {
    id: 'home',
    name: 'Главный стол',
    short: 'Главный',
    icon: '🏠',
    desc: 'Часы, погода, поиск, быстрые ссылки, задачи, привычки и заметка',
    previewCols: 24,
    previewRows: 12,
    build(cols = 24) {
      if (cols >= 24) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [6, 4] },
          { ...createItem('weather'), pos: [0, 4], span: [6, 4], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('quote'), pos: [0, 8], span: [6, 4] },
          { ...createItem('search'), pos: [6, 0], span: [10, 2] },
          { ...createItem('minifolder'), pos: [6, 2], span: [10, 4], label: 'Быстрые ссылки', bookmarks: _homeLinks() },
          { ...createItem('habits'), pos: [6, 6], span: [10, 6] },
          { ...createItem('todo'), pos: [16, 0], span: [8, 6], todos: _homeTodos() },
          { ...createItem('note'), pos: [16, 6], span: [8, 6], text: _homeNoteText() },
        ];
      }
      if (cols >= 16) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
          { ...createItem('weather'), pos: [6, 0], span: [5, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('quote'), pos: [11, 0], span: [5, 3] },
          { ...createItem('search'), pos: [0, 3], span: [16, 2] },
          { ...createItem('minifolder'), pos: [0, 5], span: [8, 5], label: 'Быстрые ссылки', bookmarks: _homeLinks() },
          { ...createItem('todo'), pos: [8, 5], span: [8, 5], todos: _homeTodos() },
          { ...createItem('habits'), pos: [0, 10], span: [8, 6] },
          { ...createItem('note'), pos: [8, 10], span: [8, 6], text: _homeNoteText() },
        ];
      }
      return [
        { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
        { ...createItem('weather'), pos: [6, 0], span: [6, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
        { ...createItem('search'), pos: [0, 3], span: [12, 2] },
        { ...createItem('minifolder'), pos: [0, 5], span: [12, 3], label: 'Быстрые ссылки', bookmarks: _homeLinks() },
        { ...createItem('todo'), pos: [0, 8], span: [6, 5], todos: _homeTodos() },
        { ...createItem('note'), pos: [6, 8], span: [6, 5], text: _homeNoteText() },
      ];
    },
  },
  {
    id: 'work',
    name: 'Работа и фокус',
    short: 'Работа',
    icon: '💻',
    desc: 'Канбан, таймер Помодоро, поиск, сессии вкладок, задачи и заметки',
    previewCols: 24,
    previewRows: 13,
    build(cols = 24) {
      if (cols >= 24) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
          { ...createItem('progress'), pos: [0, 3], span: [6, 3] },
          { ...createItem('pomodoro'), pos: [6, 0], span: [6, 6] },
          { ...createItem('search'), pos: [12, 0], span: [12, 2] },
          { ...createItem('note'), pos: [12, 2], span: [6, 4], text: 'Фокус на сегодня:\n• Главная задача дня\n• Что закрыть до вечера' },
          { ...createItem('sessions'), pos: [18, 2], span: [6, 4] },
          { ...createItem('kanban'), pos: [0, 6], span: [18, 7] },
          { ...createItem('todo'), pos: [18, 6], span: [6, 7] },
        ];
      }
      if (cols >= 16) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [5, 3] },
          { ...createItem('progress'), pos: [0, 3], span: [5, 3] },
          { ...createItem('pomodoro'), pos: [5, 0], span: [5, 6] },
          { ...createItem('search'), pos: [10, 0], span: [6, 2] },
          { ...createItem('note'), pos: [10, 2], span: [6, 4], text: 'Фокус на сегодня:\n• ' },
          { ...createItem('kanban'), pos: [0, 6], span: [16, 7] },
        ];
      }
      return [
        { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
        { ...createItem('progress'), pos: [0, 3], span: [6, 3] },
        { ...createItem('pomodoro'), pos: [6, 0], span: [6, 6] },
        { ...createItem('kanban'), pos: [0, 6], span: [12, 6] },
      ];
    },
  },
  {
    id: 'study',
    name: 'Учёба и проекты',
    short: 'Учёба',
    icon: '📚',
    desc: 'Календарь, таймер, задачи, заметки, сниппеты и быстрые ссылки',
    previewCols: 24,
    previewRows: 13,
    build(cols = 24) {
      if (cols >= 24) {
        return [
          { ...createItem('calendar'), pos: [0, 0], span: [9, 7] },
          { ...createItem('pomodoro'), pos: [0, 7], span: [9, 6] },
          { ...createItem('search'), pos: [9, 0], span: [8, 2] },
          { ...createItem('todo'), pos: [9, 2], span: [8, 6] },
          { ...createItem('snippets'), pos: [9, 8], span: [8, 5] },
          { ...createItem('minifolder'), pos: [17, 0], span: [7, 4], label: 'Ресурсы', bookmarks: _studyLinks() },
          { ...createItem('note'), pos: [17, 4], span: [7, 9], text: 'Конспект и идеи:\n• ' },
        ];
      }
      if (cols >= 16) {
        return [
          { ...createItem('calendar'), pos: [0, 0], span: [8, 7] },
          { ...createItem('search'), pos: [8, 0], span: [8, 2] },
          { ...createItem('todo'), pos: [8, 2], span: [8, 5] },
          { ...createItem('note'), pos: [0, 7], span: [8, 5], text: 'Конспект и идеи:\n• ' },
          { ...createItem('snippets'), pos: [8, 7], span: [8, 5] },
        ];
      }
      return [
        { ...createItem('calendar'), pos: [0, 0], span: [6, 6] },
        { ...createItem('todo'), pos: [6, 0], span: [6, 6] },
        { ...createItem('note'), pos: [0, 6], span: [6, 5], text: 'Конспект и идеи:\n• ' },
        { ...createItem('snippets'), pos: [6, 6], span: [6, 5] },
      ];
    },
  },
  {
    id: 'calm',
    name: 'Спокойствие',
    short: 'Спокойствие',
    icon: '🧘',
    desc: 'Часы, погода, цитата, дыхание, фоновые звуки, привычки и настроение',
    previewCols: 24,
    previewRows: 12,
    build(cols = 24) {
      if (cols >= 24) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [6, 4] },
          { ...createItem('weather'), pos: [6, 0], span: [6, 4], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('quote'), pos: [12, 0], span: [12, 4] },
          { ...createItem('breathing'), pos: [0, 4], span: [8, 8] },
          { ...createItem('ambient'), pos: [8, 4], span: [8, 8] },
          { ...createItem('habits'), pos: [16, 4], span: [8, 4] },
          { ...createItem('moodtracker'), pos: [16, 8], span: [8, 4] },
        ];
      }
      if (cols >= 16) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [5, 3] },
          { ...createItem('weather'), pos: [5, 0], span: [5, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('quote'), pos: [10, 0], span: [6, 3] },
          { ...createItem('breathing'), pos: [0, 3], span: [8, 6] },
          { ...createItem('ambient'), pos: [8, 3], span: [8, 6] },
          { ...createItem('habits'), pos: [0, 9], span: [9, 4] },
          { ...createItem('moodtracker'), pos: [9, 9], span: [7, 4] },
        ];
      }
      return [
        { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
        { ...createItem('weather'), pos: [6, 0], span: [6, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
        { ...createItem('breathing'), pos: [0, 3], span: [6, 6] },
        { ...createItem('ambient'), pos: [6, 3], span: [6, 6] },
        { ...createItem('habits'), pos: [0, 9], span: [12, 4] },
      ];
    },
  },
  {
    id: 'finance',
    name: 'Финансы и рынки',
    short: 'Финансы',
    icon: '📊',
    desc: 'Живые курсы и крипта, конвертер валют, калькулятор, часы и заметки',
    previewCols: 24,
    previewRows: 12,
    build(cols = 24) {
      if (cols >= 24) {
        return [
          { ...createItem('search'), pos: [0, 0], span: [12, 2] },
          { ...createItem('market'), pos: [0, 2], span: [12, 10] },
          { ...createItem('converter'), pos: [12, 0], span: [6, 5] },
          { ...createItem('calc'), pos: [12, 5], span: [6, 7] },
          { ...createItem('clock'), pos: [18, 0], span: [6, 3] },
          { ...createItem('weather'), pos: [18, 3], span: [6, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('note'), pos: [18, 6], span: [6, 6], label: 'Вотчлист', text: 'Финансовые заметки:\n• ' },
        ];
      }
      if (cols >= 16) {
        return [
          { ...createItem('search'), pos: [0, 0], span: [10, 2] },
          { ...createItem('clock'), pos: [10, 0], span: [6, 2] },
          { ...createItem('market'), pos: [0, 2], span: [10, 10] },
          { ...createItem('converter'), pos: [10, 2], span: [6, 4] },
          { ...createItem('calc'), pos: [10, 6], span: [6, 6] },
        ];
      }
      return [
        { ...createItem('market'), pos: [0, 0], span: [12, 6] },
        { ...createItem('converter'), pos: [0, 6], span: [6, 6] },
        { ...createItem('calc'), pos: [6, 6], span: [6, 6] },
      ];
    },
  },
  {
    id: 'minimal',
    name: 'Минимализм',
    short: 'Минимализм',
    icon: '🌙',
    desc: 'Воздушный стол для обоев: часы, погода, поиск, ссылки и цитата',
    previewCols: 18,
    previewRows: 9,
    build(cols = 24) {
      if (cols >= 18) {
        return [
          { ...createItem('clock'), pos: [0, 0], span: [6, 4] },
          { ...createItem('weather'), pos: [0, 4], span: [6, 5], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
          { ...createItem('search'), pos: [6, 0], span: [12, 2] },
          { ...createItem('minifolder'), pos: [6, 2], span: [12, 4], label: 'Быстрые ссылки', bookmarks: _homeLinks() },
          { ...createItem('quote'), pos: [6, 6], span: [12, 3] },
        ];
      }
      return [
        { ...createItem('clock'), pos: [0, 0], span: [6, 3] },
        { ...createItem('weather'), pos: [6, 0], span: [6, 3], city: 'Ростов-на-Дону', lat: 47.2357, lon: 39.7015 },
        { ...createItem('search'), pos: [0, 3], span: [12, 2] },
        { ...createItem('minifolder'), pos: [0, 5], span: [12, 3], label: 'Быстрые ссылки', bookmarks: _homeLinks() },
        { ...createItem('quote'), pos: [0, 8], span: [12, 3] },
      ];
    },
  },
];

export function createTemplateItems(templateId = 'home', cols = 24) {
  const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId) || STARTER_TEMPLATES[0];
  return tpl.build(cols);
}

export function createStarterItems(cols = 24) {
  return createTemplateItems('home', cols);
}

export function createBuiltinAuthorEvent(daysAhead = 3) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
  // Start timestamp 24h ago so the progress bar immediately shows live progress (~25%)
  const createdTs = Date.now() - 24 * 60 * 60 * 1000;
  return {
    id: 'builtin-praise-author',
    date: dateStr,
    title: 'Похвалить автора — создателя',
    createdTs,
    builtin: true,
  };
}

export function defaultState() {
  const home = createPage('Главная', '🏠');
  home.items = createStarterItems();
  return {
    v: VERSION,
    settings: defaultSettings(),
    pages: [home],
    activePageId: home.id,
    calendarEvents: [createBuiltinAuthorEvent(3)],
    seededAuthorEvent: true,
  };
}

export function createPage(name, icon = '🏠') {
  return { id: uid(), name, icon, background: null, sourceCols: null, items: [] };
}

export function createItem(type, extra = {}) {
  const def = defOf(type);
  const base = { id: uid(), type, span: def.span.slice() };
  if (type === 'shortcut') return { ...base, label: 'YouTube', url: 'https://www.youtube.com', icon: '▶', color: '#ff2b4a', ...extra };
  if (type === 'note') return { ...base, label: 'Заметка', text: '', html: '', checks: [], ...extra };
  if (type === 'clock') return { ...base, label: 'Часы', showDate: true, showSeconds: false, format24: true, worldClocks: [], ...extra };
  if (type === 'todo') return { ...base, label: 'Задачи', todos: [], ...extra };
  if (type === 'calc') return { ...base, label: 'Калькулятор', expr: '', history: '', ...extra };
  if (type === 'quote') return { ...base, label: 'Цитата дня', offset: 0, ...extra };
  if (type === 'progress') return { ...base, label: 'Прогресс', showEvents: true, showTimeProgress: false, bars: ['day', 'week', 'month', 'year'], ...extra };
  if (type === 'weather') return { ...base, label: 'Погода', city: '', lat: null, lon: null, cache: null, updatedAt: 0, ...extra };
  if (type === 'search') return { ...base, label: 'Поиск', engine: 'google', aiMode: false, aiEngine: 'google_ai', ...extra };
  if (type === 'kanban') return {
    ...base,
    label: 'Канбан',
    columns: [
      { id: 'backlog', name: 'Backlog', color: '#6E88B8' },
      { id: 'progress', name: 'В работе', color: '#5A9E4B' },
      { id: 'review', name: 'Ревью', color: '#8B6CC4' },
      { id: 'done', name: 'Завершено', color: '#7D8590' },
    ],
    tasks: [],
    ...extra,
  };
  if (type === 'minifolder') return {
    ...base,
    label: 'Быстрые ссылки',
    iconSize: 'auto',
    gridCols: 'auto',
    align: 'center',
    hideLabels: false,
    bookmarks: [
      { label: 'YouTube', url: 'https://www.youtube.com', icon: '▶', color: '#ff2b4a' },
      { label: 'GitHub', url: 'https://github.com', icon: '⌘', color: '#c9d1d9' },
      { label: 'Telegram', url: 'https://web.telegram.org', icon: '✈', color: '#29b6f6' },
      { label: 'Pinterest', url: 'https://www.pinterest.com', icon: 'P', color: '#e60023' },
    ],
    ...extra,
  };
  if (type === 'moodtracker') return { ...base, label: 'Настроение', moods: {}, ...extra };
  if (type === 'coinflip') return { ...base, label: 'Монетка', skin: 'yesno', lastFlip: null, ...extra };
  if (type === 'colorpicker') return {
    ...base,
    label: 'Color Picker',
    hex: '#5eead4',
    alpha: 1,
    activeFormat: 'HEX',
    showAllFormats: false,
    saved: ['#5eead4', '#60a5fa', '#f472b6', '#fb923c', '#a78bfa', '#d71921', '#34d399', '#facc15'],
    ...extra,
  };
  if (type === 'calendar') return {
    ...base,
    label: 'Календарь',
    events: [createBuiltinAuthorEvent(3)],
    ...extra,
  };
  if (type === 'habits') return {
    ...base,
    label: 'Привычки',
    habits: [
      { id: uid(), name: 'Вода 2л', color: '#38bdf8', days: {} },
      { id: uid(), name: 'Фокус 60 мин', color: '#34d399', days: {} },
      { id: uid(), name: 'Спорт / разминка', color: '#fb923c', days: {} },
    ],
    ...extra,
  };
  if (type === 'breathing') return {
    ...base,
    label: 'Дыхание',
    technique: 'box',
    visualStyle: 'plasma',
    targetCycles: 0,
    ...extra,
  };
  if (type === 'market') return {
    ...base,
    label: 'Рынки',
    activeId: 'USDRUB',
    pinned: ['USDRUB', 'EURUSD', 'USDTRUB', 'BTC', 'ETH', 'GBPUSD'],
    timeframe: '1D',
    filter: 'all',
    tickers: [],
    sortBy: 'default',
    cache: null,
    historyCache: null,
    updatedAt: 0,
    ...extra,
  };
  if (type === 'pingpong') return {
    ...base,
    label: 'Ping-Pong',
    orientation: 'horizontal', // horizontal | vertical
    bestScore: 0,
    ...extra,
  };
  if (type === 'pomodoro') return {
    ...base,
    label: 'Таймер',
    timerMode: 'timer', // timer | pomodoro
    timerMin: 5,
    timerSec: 0,
    mode: 'work',
    workMin: 25,
    shortMin: 5,
    longMin: 15,
    sessions: 0,
    goal: '',
    showOverlay: true,
    ...extra,
  };
  if (type === 'ambient') return {
    ...base,
    label: 'Фоновые звуки',
    master: 0.7,
    channels: { rain: 0.6, brown: 0.35, fire: 0, wind: 0, pink: 0, white: 0 },
    activePreset: 'focus',
    ...extra,
  };
  if (type === 'sessions') return {
    ...base,
    label: 'Сессии вкладок',
    sessions: [],
    ...extra,
  };
  if (type === 'converter') return {
    ...base,
    label: 'Конвертер валют',
    from: 'USD',
    to: 'RUB',
    amount: '100',
    cache: null,
    updatedAt: 0,
    ...extra,
  };
  if (type === 'rss') return {
    ...base,
    label: 'Новости',
    feeds: [
      { id: 'habr', name: 'Хабр', url: 'https://habr.com/ru/rss/best/daily/?fl=ru', color: '#5E8CA8', enabled: true },
      { id: '3dnews', name: '3DNews', url: 'https://3dnews.ru/news/rss/', color: '#C86D4E', enabled: true },
    ],
    activeFeed: 'all',
    showImages: true,
    readIds: [],
    ...extra,
  };
  if (type === 'photo') return {
    ...base,
    label: 'Фото',
    images: [],
    activeIndex: 0,
    fit: 'cover',
    intervalSec: 0,
    ...extra,
  };
  if (type === 'snippets') return {
    ...base,
    label: 'Сниппеты',
    snippets: [
      { id: uid(), title: 'Приветствие', text: 'Привет! На связи, скоро посмотрю и отвечу.' },
      { id: uid(), title: 'Ссылка на портфолио', text: 'https://github.com/' },
    ],
    ...extra,
  };
  return { ...base, ...extra };
}

export function spanOf(item) {
  return SPAN[item && item.size] || SPAN.s;
}

export function sizeOf(item) {
  const s = item && item.span;
  if (Array.isArray(s) && s.length === 2 && Number.isFinite(Number(s[0])) && Number.isFinite(Number(s[1]))) {
    return [Number(s[0]), Number(s[1])];
  }
  return spanOf(item).slice();
}

const clampNum = (v, min, max) => Math.min(Math.max(v, min), max);

export function fixItemSpan(item, cols, rows) {
  const c = Math.max(1, Math.floor(Number(cols) || 1));
  const r = Math.max(1, Math.floor(Number(rows) || 1));
  const def = defOf(item.type);
  const cur = sizeOf(item);
  const minW = Math.min(def.min[0], c);
  const minH = Math.min(def.min[1], r);
  const maxW = Math.max(minW, Math.min(def.max[0], c));
  const maxH = Math.max(minH, Math.min(def.max[1], r));
  const w = Math.round(clampNum(cur[0] || def.span[0], minW, maxW));
  const h = Math.round(clampNum(cur[1] || def.span[1], minH, maxH));
  const changed = !Array.isArray(item.span) || item.span[0] !== w || item.span[1] !== h;
  item.span = [w, h];
  if ('size' in item) delete item.size;
  return changed;
}

export function clampSpanForDef(def, w, h, cols = 24, rows = 28) {
  const c = Math.max(1, Math.floor(Number(cols) || 24));
  const r = Math.max(1, Math.floor(Number(rows) || 28));
  const minW = Math.min(def.min[0], c);
  const minH = Math.min(def.min[1], r);
  const maxW = Math.max(minW, Math.min(def.max[0], c));
  const maxH = Math.max(minH, Math.min(def.max[1], r));
  return [
    Math.round(clampNum(Number(w) || def.span[0], minW, maxW)),
    Math.round(clampNum(Number(h) || def.span[1], minH, maxH)),
  ];
}

// Per-widget unique size presets (S / M / L / W) + mutually exclusive Auto.
// Guarantees every rendered fixed preset maps to a distinct (w x h) within [min..max] and grid bounds.
export function getWidgetSizePresets(type, cols = 24, rows = 28) {
  const def = defOf(type);
  const c = Math.max(1, Math.floor(Number(cols) || 24));
  const r = Math.max(1, Math.floor(Number(rows) || 28));
  const pMax = def.presetMax || def.max;
  const minW = Math.min(def.min[0], c);
  const minH = Math.min(def.min[1], r);
  const maxW = Math.max(minW, Math.min(pMax[0], c));
  const maxH = Math.max(minH, Math.min(pMax[1], r));
  const [defW, defH] = [
    Math.round(clampNum(def.span[0], minW, maxW)),
    Math.round(clampNum(def.span[1], minH, maxH)),
  ];

  const clamp = (w, h) => [
    Math.round(clampNum(w, minW, maxW)),
    Math.round(clampNum(h, minH, maxH)),
  ];

  // S = compact minimum
  const sSpan = [minW, minH];

  // M = medium step (use def.span if it is strictly larger than S and leaves room for L/W; otherwise step up from S)
  let mSpan;
  const defLargerThanS = (defW > minW || defH > minH);
  const defSmallerThanMax = (defW < maxW || defH < maxH);
  if (defLargerThanS && defSmallerThanMax && (maxW - defW >= 2 || maxH - defH >= 2 || (maxW - minW <= 3 && maxH - minH <= 2))) {
    mSpan = [defW, defH];
  } else {
    const stepW = maxW > minW ? Math.min(maxW, minW + Math.max(1, Math.round((maxW - minW) * 0.35))) : minW;
    const stepH = (stepW === minW && maxH > minH)
      ? Math.min(maxH, minH + Math.max(1, Math.round((maxH - minH) * 0.35)))
      : (maxH > minH && defH > minH ? Math.min(maxH, defH) : minH);
    mSpan = clamp(stepW, stepH);
  }

  // L = large balanced step (taller and/or wider than M)
  const lW = maxW > mSpan[0]
    ? Math.min(maxW, mSpan[0] + Math.max(1, Math.round((maxW - mSpan[0]) * 0.5)))
    : maxW;
  const lH = maxH > mSpan[1]
    ? Math.min(maxH, mSpan[1] + Math.max(1, Math.round((maxH - mSpan[1]) * 0.6)))
    : maxH;
  let lSpan = clamp(lW, lH);
  if (lSpan[0] === mSpan[0] && lSpan[1] === mSpan[1]) {
    if (maxH > mSpan[1]) lSpan = clamp(mSpan[0], mSpan[1] + 1);
    else if (maxW > mSpan[0]) lSpan = clamp(mSpan[0] + 1, mSpan[1]);
  }

  // W = wide horizontal format (wider than L when possible, or maxW with shorter height than L)
  let wW = Math.max(lSpan[0] + 1, Math.round(minW + (maxW - minW) * 0.85));
  let wH = maxH > minH ? Math.min(lSpan[1], Math.max(minH, defH)) : minH;
  let wSpan = clamp(wW, wH);
  if (wSpan[0] === lSpan[0] && wSpan[1] === lSpan[1]) {
    if (wSpan[1] > minH) wSpan = clamp(maxW, Math.max(minH, lSpan[1] - 1));
    else if (maxW > lSpan[0]) wSpan = clamp(maxW, lSpan[1]);
  }

  const rawFixed = [
    { key: 's', label: 'S', span: sSpan },
    { key: 'm', label: 'M', span: mSpan },
    { key: 'l', label: 'L', span: lSpan },
    { key: 'wide', label: 'W', span: wSpan },
  ];

  // Deduplicate fixed presets: if S collides with M (e.g. min === M on narrow grid), drop S;
  // otherwise keep the earlier preset and omit any colliding later preset.
  const fixed = [];
  const seen = new Set();
  for (let i = 0; i < rawFixed.length; i++) {
    const opt = rawFixed[i];
    const sig = `${opt.span[0]}x${opt.span[1]}`;
    if (opt.key === 's' && `${mSpan[0]}x${mSpan[1]}` === sig) {
      continue; // S physically impossible (equals M) -> omit S button
    }
    if (seen.has(sig)) continue;
    seen.add(sig);
    fixed.push(opt);
  }

  fixed.push({ key: 'auto', label: 'Авто', span: [defW, defH] });
  return fixed;
}

// Returns strictly at most ONE active preset key ('s' | 'm' | 'l' | 'wide' | 'auto' | null).
// Keeps 'auto' and fixed presets mutually exclusive.
export function getActiveSizePresetKey(item, presets) {
  if (!item || !Array.isArray(presets) || !presets.length) return null;
  const [curW, curH] = sizeOf(item);
  const autoOpt = presets.find((p) => p.key === 'auto');
  const fixed = presets.filter((p) => p.key !== 'auto');
  const matches = (opt) => Boolean(opt && opt.span[0] === curW && opt.span[1] === curH);
  const mode = item.sizeMode;

  if (mode === 'auto' && matches(autoOpt)) return 'auto';
  if (mode && mode !== 'auto' && mode !== 'custom') {
    const explicit = fixed.find((p) => p.key === mode);
    if (matches(explicit)) return explicit.key;
  }
  // Default (unset sizeMode) at default span -> strictly 'auto' (never also S/M)
  if (mode !== 'custom' && matches(autoOpt)) return 'auto';
  // Otherwise highlight at most one matching fixed preset
  const matchedFixed = fixed.find(matches);
  return matchedFixed ? matchedFixed.key : null;
}


function migrateLegacyItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.type === 'teleprompter') {
    const rawText = String(raw.text || '').trim();
    const isDefaultPlaceholder = !rawText
      || rawText.startsWith('Вставь сюда текст сценария')
      || rawText.startsWith('Вставь сюда текст');
    if (isDefaultPlaceholder) return null;
    const migrated = { ...raw };
    delete migrated.wpm;
    delete migrated.fontSize;
    delete migrated.mirror;
    migrated.type = 'note';
    migrated.label = (raw.label && raw.label !== 'Телесуфлёр') ? raw.label : 'Сценарий (архив)';
    migrated.text = rawText;
    migrated.html = '';
    return migrated;
  }
  return raw;
}

export function normalizeItem(raw, fromV1 = false) {
  const item = { ...raw, id: raw.id || uid() };
  if (fromV1) {
    const s = sizeOf(item);
    item.span = [s[0] * 2, s[1] * 2];
    if (Array.isArray(item.pos) && item.pos.length === 2) {
      const px = Number(item.pos[0]);
      const py = Number(item.pos[1]);
      if (Number.isFinite(px) && Number.isFinite(py)) item.pos = [px * 2, py * 2];
    }
  }
  const def = defOf(item.type);
  fixItemSpan(item, def.max[0], def.max[1]);
  if (item.sizeMode && !['auto', 's', 'm', 'l', 'wide', 'custom'].includes(item.sizeMode)) {
    delete item.sizeMode;
  }
  if (item.gridPinned === true) item.gridPinned = true;
  else delete item.gridPinned;
  if (Array.isArray(item.pos) && item.pos.length === 2) {
    const c = Math.round(Number(item.pos[0]));
    const r = Math.round(Number(item.pos[1]));
    if (Number.isFinite(c) && Number.isFinite(r)) {
      const safeW = Array.isArray(item.span) ? item.span[0] : def.span[0];
      const safeH = Array.isArray(item.span) ? item.span[1] : def.span[1];
      const clampedC = Math.max(0, Math.min(c, Math.max(0, FREE_MAX_COLS * 2 - safeW)));
      const clampedR = Math.max(0, Math.min(r, Math.max(0, FREE_MAX_ROWS - safeH)));
      item.pos = [clampedC, clampedR];
    } else {
      delete item.pos;
    }
  } else {
    delete item.pos;
  }
  if (item.type === 'progress' && typeof item.showTimeProgress !== 'boolean') {
    item.showTimeProgress = false;
  }
  if (item.type === 'breathing' && !['plasma', 'particles'].includes(item.visualStyle)) {
    item.visualStyle = 'plasma';
  }
  if (item.type === 'search') {
    if (!item.engine || typeof item.engine !== 'string') item.engine = 'google';
    if (typeof item.aiMode !== 'boolean') item.aiMode = false;
    if (!item.aiEngine || typeof item.aiEngine !== 'string') item.aiEngine = 'google_ai';
  }
  if (item.type === 'minifolder') {
    if (!['auto', 's', 'm', 'l', 'xl'].includes(item.iconSize)) item.iconSize = 'auto';
    if (item.gridCols !== 'auto') {
      const nCols = Math.floor(Number(item.gridCols));
      item.gridCols = (Number.isFinite(nCols) && nCols >= 2 && nCols <= 8) ? nCols : 'auto';
    }
    if (!['center', 'start', 'stretch'].includes(item.align)) item.align = 'center';
    if (typeof item.hideLabels !== 'boolean') item.hideLabels = false;
  }
  if (item.type === 'clock') {
    if (!Array.isArray(item.worldClocks)) {
      item.worldClocks = [];
    } else {
      item.worldClocks = item.worldClocks
        .filter((c) => c && typeof c === 'object' && typeof c.timeZone === 'string' && c.timeZone.trim())
        .slice(0, 6)
        .map((c) => ({
          id: c.id || uid(),
          label: String(c.label || c.timeZone.split('/').pop() || '').trim(),
          timeZone: String(c.timeZone).trim(),
        }));
    }
  }
  if (item.type === 'converter') {
    if (!item.from || typeof item.from !== 'string') item.from = 'USD';
    if (!item.to || typeof item.to !== 'string') item.to = 'RUB';
    if (item.amount == null) item.amount = '100';
    else item.amount = String(item.amount);
    if (!Number.isFinite(Number(item.updatedAt))) item.updatedAt = 0;
  }
  if (item.type === 'photo') {
    if (!Array.isArray(item.images)) {
      item.images = [];
    } else {
      item.images = item.images
        .filter((img) => img && typeof img === 'object' && typeof img.src === 'string' && img.src.trim())
        .map((img) => ({
          id: img.id || uid(),
          src: String(img.src).trim(),
          caption: String(img.caption || '').trim(),
        }));
    }
    const maxIdx = Math.max(0, item.images.length - 1);
    const idx = Math.floor(Number(item.activeIndex) || 0);
    item.activeIndex = Math.max(0, Math.min(idx, maxIdx));
    if (!['cover', 'contain'].includes(item.fit)) item.fit = 'cover';
    const sec = Math.floor(Number(item.intervalSec) || 0);
    item.intervalSec = sec >= 0 ? Math.min(sec, 3600) : 0;
  }
  return item;
}

export function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const fromV1 = (Number(raw.v) || 1) < 2;
  const state = { ...base, ...raw, v: VERSION };
  const rawSet = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  state.settings = { ...defaultSettings(), ...rawSet };

  // Normalize theme & per-theme styles cleanly
  if (!THEMES[state.settings.theme]) state.settings.theme = 'clay';
  const defaultStyles = defaultSettings().themeStyles;
  const mergedStyles = {
    ...defaultStyles,
    ...(rawSet.themeStyles && typeof rawSet.themeStyles === 'object' ? rawSet.themeStyles : {}),
  };
  if (!THEMES.clay.styles.some((x) => x.id === mergedStyles.clay)) {
    mergedStyles.clay = CLAY_PALETTES[rawSet.palette] ? rawSet.palette : 'sand';
  }
  // Validate every registered theme (liquid included); preserve user-saved values, repair stale ones.
  for (const th of Object.values(THEMES)) {
    if (th.id === 'clay') continue; // clay handled above (legacy palette mapping)
    if (!th.styles.some((x) => x.id === mergedStyles[th.id])) {
      mergedStyles[th.id] = th.defaultStyle;
    }
  }
  state.settings.themeStyles = mergedStyles;
  state.settings.palette = resolveThemeConfig(state.settings).palette;

  if (typeof state.settings.gtaDock !== 'boolean') state.settings.gtaDock = true;
  if (!Number.isFinite(Number(state.settings.gtaBlur))) state.settings.gtaBlur = 7;
  state.settings.gtaBlur = clampNum(Math.round(Number(state.settings.gtaBlur)), 0, 18);

  if (!['tactile', 'flat'].includes(state.settings.relief)) state.settings.relief = 'tactile';
  if (typeof state.settings.press !== 'boolean') state.settings.press = true;
  if (typeof state.settings.grain !== 'boolean') state.settings.grain = true;
  if (typeof state.settings.showNetBadge !== 'boolean') state.settings.showNetBadge = true;
  if (!['ping', 'speed'].includes(state.settings.netBadgeMetric)) state.settings.netBadgeMetric = 'ping';
  if (typeof state.settings.hotkeysEnabled !== 'boolean') state.settings.hotkeysEnabled = true;
  state.settings.hotkeys = normalizeHotkeys(rawSet.hotkeys);
  state.settings.launcherTheme = isValidLauncherTheme(rawSet.launcherTheme) ? rawSet.launcherTheme : 'sync';
  delete state.settings.surface;
  delete state.settings.glassOpacity;

  // Normalize customAccent: string | null (migrates legacy settings.accent once)
  const rawCustomAccent = rawSet.customAccent !== undefined ? rawSet.customAccent : rawSet.accent;
  if (typeof rawCustomAccent === 'string' && /^#[0-9a-f]{6}$/i.test(rawCustomAccent.trim())) {
    state.settings.customAccent = rawCustomAccent.trim().toUpperCase();
  } else {
    state.settings.customAccent = null;
  }

  // Normalize per-layer surface transparency: { widgets, modals, menus, panels } each number (0.15..1) | null
  state.settings.surfaceAlpha = normalizeSurfaceAlpha(rawSet.surfaceAlpha);

  // Normalize global widget icon & text scale: number | null (1.0 = null)
  state.settings.iconScale = normalizeIconScale(rawSet.iconScale);
  state.settings.textScale = normalizeTextScale(rawSet.textScale);
  delete state.settings.accent;

  // Normalize & migrate background config (supports theme, color, image URL, and IndexedDB media)
  const rawBg = state.settings.background && typeof state.settings.background === 'object'
    ? state.settings.background
    : {};
  let bt = rawBg.type === 'clay' ? 'theme' : rawBg.type;
  if (bt === 'image') bt = 'media'; // unify legacy URL image into media mode
  if (!['theme', 'color', 'media'].includes(bt)) bt = 'theme';
  const rawPal = rawBg.cachedPalette && typeof rawBg.cachedPalette === 'object'
    ? {
        dominantHex: String(rawBg.cachedPalette.dominantHex || ''),
        dominantHue: Number(rawBg.cachedPalette.dominantHue) || 0,
        accentHex: String(rawBg.cachedPalette.accentHex || ''),
        accentHue: Number(rawBg.cachedPalette.accentHue) || 0,
        swatches: Array.isArray(rawBg.cachedPalette.swatches) ? rawBg.cachedPalette.swatches.slice(0, 6).map(String) : [],
        avgL: Number(rawBg.cachedPalette.avgL) || 0.4,
        isDarkMedia: Boolean(rawBg.cachedPalette.isDarkMedia),
        recommendedDim: clampNum(Number(rawBg.cachedPalette.recommendedDim) || 18, 0, 75),
      }
    : null;
  state.settings.background = {
    type: bt,
    value: String(rawBg.value || ''),
    mediaId: String(rawBg.mediaId || ''),
    dim: clampNum(Math.round(Number(rawBg.dim ?? 18)), 0, 75),
    blur: clampNum(Math.round(Number(rawBg.blur ?? 0)), 0, 24),
    fit: rawBg.fit === 'contain' ? 'contain' : 'cover',
    videoPaused: rawBg.videoPaused === true,
    playbackRate: clampNum(Number(rawBg.playbackRate) || 1, 0.5, 1.5),
    adaptive: rawBg.adaptive !== false,
    adaptiveIntensity: ['subtle', 'balanced', 'vivid'].includes(rawBg.adaptiveIntensity) ? rawBg.adaptiveIntensity : 'balanced',
    adaptiveSurfaces: rawBg.adaptiveSurfaces !== false,
    adaptiveSwatch: /^#[0-9a-f]{6}$/i.test(String(rawBg.adaptiveSwatch || '')) ? String(rawBg.adaptiveSwatch) : '',
    cachedPalette: rawPal,
  };

  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  state.pages = pages
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      id: p.id || uid(),
      name: String(p.name || 'Страница'),
      icon: (!p.icon || p.icon === '◈') ? '🏠' : p.icon,
      background: p.background ?? null,
      sourceCols: (Number.isFinite(Number(p.sourceCols)) && Number(p.sourceCols) >= 4) ? Math.round(Number(p.sourceCols)) : null,
      items: (Array.isArray(p.items) ? p.items : [])
        .map(migrateLegacyItem)
        .filter((it) => it && typeof it === 'object' && WIDGET_DEFS[it.type])
        .map((it) => normalizeItem(it, fromV1)),
    }));
  if (!state.pages.length) state.pages = [createPage('Главная', '🏠')];
  if (!state.pages.some((p) => p.id === state.activePageId)) state.activePageId = state.pages[0].id;

  // Seed built-in author praise event once on first launch (existing or fresh profile)
  if (!raw.seededAuthorEvent) {
    const builtin = createBuiltinAuthorEvent(3);
    let injectedIntoCal = false;
    for (const p of state.pages) {
      for (const it of p.items) {
        if (it.type === 'calendar') {
          if (!Array.isArray(it.events)) it.events = [];
          if (!it.events.some((e) => e && e.id === builtin.id)) {
            it.events.push({ ...builtin });
          }
          injectedIntoCal = true;
        }
      }
    }
    if (!injectedIntoCal) {
      const existing = Array.isArray(state.calendarEvents) ? state.calendarEvents : [];
      if (!existing.some((e) => e && e.id === builtin.id)) existing.push(builtin);
      state.calendarEvents = existing;
    }
    state.seededAuthorEvent = true;
  } else if (!Array.isArray(state.calendarEvents)) {
    state.calendarEvents = [];
  }
  return state;
}

export function quoteOfDay(offset = 0, now = new Date()) {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) + (Number(offset) || 0);
  return QUOTES[((day % QUOTES.length) + QUOTES.length) % QUOTES.length];
}
