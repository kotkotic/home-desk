// Data model v3: state -> pages -> items. Preserves full backward compatibility with v1/v2 saves,
// supports multi-theme + per-theme style variants (Clay Studio & GTA VI Vice HUD),
// and safely migrates removed legacy widgets (such as teleprompter -> note archive).
import { QUOTES } from './presets.js';
import {
  DEFAULT_HOTKEYS,
  normalizeHotkeys,
  DEFAULT_GLOBAL_HOTKEYS,
  normalizeGlobalHotkeys,
} from './hotkeys.js';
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

// Unified Multi-Theme Registry: each theme defines its own style variants (including Auto Day/Night)
export const THEME_DEFAULT_RADIUS = Object.freeze({
  clay: 6,
  gta6: 2,
  liquid: 22,
  nothing: 12,
});

export const THEMES = {
  clay: {
    id: 'clay',
    name: 'Clay Studio · Warm Paper',
    tagline: 'Архивная бумага, тонкие линии и ноктюрн',
    supportsRelief: true,
    supportsRadius: true,
    supportsGrain: true,
    supportsAutoTime: true,
    defaultStyle: 'sand',
    styles: [
      {
        id: 'auto',
        palette: 'auto',
        label: 'Авто',
        shortLabel: 'Авто',
        toneLabel: 'День / Ночь',
        tone: 'auto',
        desc: '07–20 Warm Paper · 20–07 Nocturne',
        accent: '#C64123',
        lip: '#8D2811',
        swatches: ['#FAF7F1', '#C64123', '#1B1917'],
        preview: { desk: 'linear-gradient(135deg,#EAE5DA 0%,#DFD7C8 50%,#1B1917 100%)', panel: '#FAF7F1', card: '#FAF7F1', accent: '#C64123', note: '#F3E9CB', ink: '#1F1B17' },
      },
      {
        id: 'sand',
        palette: 'sand',
        label: 'Warm Paper',
        shortLabel: 'Бумага',
        toneLabel: 'Светлая',
        tone: 'light',
        desc: 'Тёплая архивная бумага и киноварный акцент',
        accent: '#C64123',
        lip: '#8D2811',
        swatches: ['#EAE5DA', '#FAF7F1', '#C64123'],
        preview: { desk: '#EAE5DA', panel: '#E2DCD0', card: '#FAF7F1', accent: '#C64123', note: '#F3E9CB', ink: '#1F1B17' },
      },
      {
        id: 'almond',
        palette: 'almond',
        label: 'Almond',
        shortLabel: 'Миндаль',
        toneLabel: 'Тёплая',
        tone: 'light',
        desc: 'Плотный миндаль и благородный бордовый акцент',
        accent: '#8F1D3A',
        lip: '#5B0F23',
        swatches: ['#E2D9CA', '#F5EFE4', '#8F1D3A'],
        preview: { desk: '#E2D9CA', panel: '#D9CEBC', card: '#F5EFE4', accent: '#8F1D3A', note: '#DCE4CE', ink: '#1F1A16' },
      },
      {
        id: 'espresso',
        palette: 'espresso',
        label: 'Nocturne',
        shortLabel: 'Ноктюрн',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Графитный ноктюрн и тёплая терракота для вечера',
        accent: '#DF5D3F',
        lip: '#A83E25',
        swatches: ['#131210', '#1B1917', '#DF5D3F'],
        preview: { desk: '#131210', panel: '#1B1917', card: '#23201D', accent: '#DF5D3F', note: '#2E2719', ink: '#EFECE6' },
      },
    ],
  },
  gta6: {
    id: 'gta6',
    name: 'Vice HUD · Night Drive',
    tagline: 'Тонированный индиго-HUD и неоновый контур на ховере',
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
        preview: { desk: 'linear-gradient(135deg,#2e4a62 0%,#532f48 52%,#0a0d16 100%)', panel: '#121521', card: 'rgba(20,25,38,0.88)', accent: '#FF3B82', note: '#38D9C0', ink: '#FFFFFF' },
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
        bgImage: 'assets/gta6/bg_day.webp',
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
        bgImage: 'assets/gta6/bg_dusk.webp',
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
        desc: 'Глубокий индиго-графит и бирюза на ховере',
        accent: '#38D9C0',
        lip: '#1D8B7A',
        bgImage: 'assets/gta6/bg_night.webp',
        swatches: ['#0A0D16', '#161C2E', '#38D9C0'],
        preview: { desk: '#0A0D16', panel: '#101522', card: '#161D30', accent: '#38D9C0', note: '#6EA8FF', ink: '#F3F6FC' },
      },
    ],
  },
  liquid: {
    id: 'liquid',
    name: 'Liquid Glass · macOS',
    tagline: 'Глубокое стекло, тонкий верхний блик и мягкие сквирклы',
    supportsRelief: false,
    supportsRadius: true,
    supportsGrain: false,
    supportsAutoTime: true,
    defaultStyle: 'noir',
    styles: [
      {
        id: 'auto',
        palette: 'auto',
        label: 'Авто',
        shortLabel: 'Авто',
        toneLabel: 'День / Ночь',
        tone: 'auto',
        desc: '07–20 Midsummer · 20–07 Noir',
        accent: '#F0C98A',
        lip: '#C79A5B',
        swatches: ['#2E2A24', '#14161A', '#E8ECF4'],
        preview: { desk: 'linear-gradient(150deg,#2E2A24 0%,#1F2228 52%,#14161A 100%)', panel: 'rgba(30,32,38,0.55)', card: 'rgba(44,47,55,0.62)', accent: '#F0C98A', note: '#3A3E47', ink: '#FFFFFF' },
      },
      {
        id: 'noir',
        palette: 'liquid-noir',
        label: 'Noir',
        shortLabel: 'Noir',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Чистый графитовый свет сквозь оптическое стекло',
        accent: '#E8ECF4',
        lip: '#B9C0CD',
        swatches: ['#14161A', '#242731', '#E8ECF4'],
        preview: { desk: 'linear-gradient(150deg,#2A2D34 0%,#1F2228 46%,#14161A 100%)', panel: 'rgba(26,28,36,0.58)', card: 'rgba(38,41,52,0.64)', accent: '#E8ECF4', note: '#3A3E47', ink: '#FFFFFF' },
      },
      {
        id: 'midsummer',
        palette: 'liquid-midsummer',
        label: 'Midsummer',
        shortLabel: 'Midsummer',
        toneLabel: 'Тёплая',
        tone: 'light',
        desc: 'Тёплый медовый свет и янтарное стекло для дня',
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
    tagline: 'Матовый графит #0A0A0B, точечная фактура и красный акцент',
    supportsRelief: false,
    supportsRadius: true,
    supportsGrain: false,
    supportsAutoTime: true,
    defaultStyle: 'obsidian',
    styles: [
      {
        id: 'auto',
        palette: 'auto',
        label: 'Авто',
        shortLabel: 'Авто',
        toneLabel: 'День / Ночь',
        tone: 'auto',
        desc: '07–20 Chalk Matte · 20–07 Obsidian Dot',
        accent: '#D71921',
        lip: '#9A1117',
        swatches: ['#EFEFED', '#0A0A0B', '#D71921'],
        preview: { desk: 'linear-gradient(135deg,#E8E8E5 0%,#44444A 50%,#0A0A0B 100%)', panel: '#111113', card: '#17171A', accent: '#D71921', note: '#232018', ink: '#F3F4F6' },
      },
      {
        id: 'obsidian',
        palette: 'nothing-obsidian',
        label: 'Obsidian Dot',
        shortLabel: 'Obsidian',
        toneLabel: 'Тёмная',
        tone: 'dark',
        desc: 'Глубокий графит #0A0A0B, строгие 1px рамки и красный #D71921',
        accent: '#D71921',
        lip: '#9A1117',
        swatches: ['#0A0A0B', '#111113', '#D71921'],
        preview: { desk: '#0A0A0B', panel: '#111113', card: '#17171A', accent: '#D71921', note: '#232018', ink: '#F3F4F6' },
      },
      {
        id: 'graphite',
        palette: 'nothing-graphite',
        label: 'Graphite Mono',
        shortLabel: 'Graphite',
        toneLabel: 'Монохром',
        tone: 'dark',
        desc: 'Чистый студийный графит и серебряный монохром',
        accent: '#E8EAEF',
        lip: '#9DA3B0',
        swatches: ['#101114', '#16181D', '#E8EAEF'],
        preview: { desk: '#101114', panel: '#16181D', card: '#1D1F26', accent: '#E8EAEF', note: '#24252B', ink: '#F3F4F6' },
      },
      {
        id: 'day',
        palette: 'nothing-day',
        label: 'Chalk Matte',
        shortLabel: 'Chalk',
        toneLabel: 'Светлая',
        tone: 'light',
        desc: 'Матовый светлый мел и хирургический красный акцент',
        accent: '#D71921',
        lip: '#8E0E14',
        swatches: ['#E8E8E5', '#F5F5F3', '#D71921'],
        preview: { desk: '#E8E8E5', panel: '#EEEEEB', card: '#F5F5F3', accent: '#D71921', note: '#F3EBD1', ink: '#111113' },
      },
    ],
  },
};

// Backward-compatible flat palette map for Clay Studio
export const CLAY_PALETTES = Object.fromEntries(
  THEMES.clay.styles.filter((st) => st.id !== 'auto').map((st) => [st.id, st]),
);

export function getGtaAutoTimeKey(now = new Date()) {
  const h = now.getHours();
  if (h >= 6 && h < 17) return 'day';
  if (h >= 17 && h < 21) return 'dusk';
  return 'night';
}

export function getAutoStyleForTheme(themeId, now = new Date()) {
  const h = now.getHours();
  if (themeId === 'gta6') return getGtaAutoTimeKey(now);
  const isDay = h >= 7 && h < 20;
  if (themeId === 'clay') return isDay ? 'sand' : 'espresso';
  if (themeId === 'liquid') return isDay ? 'midsummer' : 'noir';
  if (themeId === 'nothing') return isDay ? 'day' : 'obsidian';
  return 'sand';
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
  if (selectedStyle.id === 'auto') {
    const autoKey = getAutoStyleForTheme(themeId, now);
    effectiveStyle = theme.styles.find((x) => x.id === autoKey) || theme.styles[1] || selectedStyle;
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
  'ghpulse', 'bmfolder', 'readlater', 'sketchpad', 'deadlines',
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
    hidden: true,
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
    desc: 'Поиск в Google, Яндекс, Brave и Perplexity',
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
    hidden: true,
    desc: 'Ежедневные отметки настроения и тренд',
    glow: '#f472b6',
    span: [6, 5], min: [2, 2], presetMax: [10, 9], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  coinflip: {
    name: 'Монетка',
    cat: 'relax',
    hidden: true,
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
    desc: 'Микшер белого шума и звуков природы',
    glow: '#38bdf8',
    span: [6, 5], min: [2, 2], presetMax: [10, 8], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  sessions: {
    name: 'Сессии вкладок',
    cat: 'tools',
    desc: 'Сохранение и восстановление открытых вкладок',
    glow: '#60a5fa',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  converter: {
    name: 'Конвертер валют',
    cat: 'info',
    desc: 'Быстрый пересчёт фиатных и крипто-валют',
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
    desc: 'Лента новостей из ваших RSS и Atom лент',
    glow: '#fb923c',
    span: [5, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  ghpulse: {
    name: 'GitHub Pulse',
    cat: 'productivity',
    desc: 'График коммитов, свежие PR и Issues по репам',
    glow: '#60a5fa',
    span: [7, 5], min: [3, 2], presetMax: [14, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  bmfolder: {
    name: 'Папка закладок',
    cat: 'tools',
    desc: 'Живой доступ к выбранной папке закладок Chrome',
    glow: '#fbbf24',
    span: [7, 4], min: [2, 2], presetMax: [14, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  readlater: {
    name: 'Прочитать позже',
    cat: 'productivity',
    desc: 'Очередь отложенных статей и видео с архивом',
    glow: '#f472b6',
    span: [6, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  sketchpad: {
    name: 'Quick Canvas',
    cat: 'productivity',
    desc: 'Векторный скетчпад со схемами и картинками',
    glow: '#8b5cf6',
    span: [5, 5], min: [2, 2], presetMax: [12, 10], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
  deadlines: {
    name: 'Дедлайны',
    cat: 'time',
    desc: 'Обратный отсчёт до ближайших важных дат',
    glow: '#f59e0b',
    span: [6, 4], min: [2, 2], presetMax: [12, 8], max: [FREE_MAX_COLS, FREE_MAX_ROWS],
  },
};

export const WIDGETS = Object.entries(WIDGET_DEFS)
  .filter(([, d]) => !d.hidden)
  .map(([type, d]) => ({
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

export const DEFAULT_MODULES = Object.freeze({
  launcher: true,
  clipboard: true,
  note: true,
  forceDark: true,
  boosts: true,
  reader: true,
  screenshot: true,
  peek: true,
  hoverZoom: true,
  vinyl: true,
  selectionSquare: true,
  liveSidebar: true,
});

export function normalizeExcludedDomain(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  s = s.replace(/^[a-z]+:\/\//, '').split('/')[0].split('?')[0].split('#')[0].split(':')[0];
  s = s.replace(/^\*\./, '').replace(/^www\./, '').replace(/\.+$/, '');
  if (!s || !/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(s)) return '';
  return s;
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
    perfMode: 'auto',    // auto | lite | full
    density: DEFAULT_DENSITY,
    cols: 12,
    customAccent: null,
    surfaceAlpha: defaultSurfaceAlpha(),
    iconScale: null,
    textScale: null,
    radius: null,
    showNetBadge: true,
    netBadgeMetric: 'ping', // ping | speed
    netHomeCountry: 'RU',
    hotkeysEnabled: true,
    hotkeys: { ...DEFAULT_HOTKEYS },
    globalHotkeys: { ...DEFAULT_GLOBAL_HOTKEYS },
    modules: { ...DEFAULT_MODULES },
    excludedDomains: [],
    launcherTheme: 'sync', // sync | dark | <themeId>:<styleId>
    background: { type: 'theme', value: '', mediaId: '', dim: 18, blur: 0, fit: 'cover', videoPaused: false, playbackRate: 1, adaptive: true, adaptiveIntensity: 'balanced', adaptiveSurfaces: true, adaptiveSwatch: '', cachedPalette: null, eveningDimEnabled: false, eveningDimStart: 21, eveningDimEnd: 7, eveningDimExtra: 28 }, // theme | color | media | image
  };
}

function _futureDateIso(daysAhead = 7) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead);
  const pad = (n) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

function _bm(label, url, color, extra = {}) {
  return { label, url, icon: '', iconMode: 'auto', color, ...extra };
}

function _scaleBentoLayout(items, baseCols, baseRows, targetCols) {
  const cols = Math.max(12, Math.round(Number(targetCols) || baseCols));

  // Narrow compact screens (<16 cols): clean 2-column vertical Bento stack
  if (cols < 16) {
    const half = Math.floor(cols / 2);
    let leftY = 0;
    let rightY = 0;
    const sorted = items.slice().sort((a, b) => (a.pos[1] - b.pos[1]) || (a.pos[0] - b.pos[0]));
    return sorted.map((it) => {
      const copy = { ...it };
      const isFull = ['search', 'minifolder', 'market', 'kanban', 'sketchpad'].includes(it.type) || it.span[0] >= baseCols * 0.55;
      const h = Math.max(defOf(it.type).min[1] || 2, Math.min(6, it.span[1]));
      if (isFull) {
        const y = Math.max(leftY, rightY);
        copy.pos = [0, y];
        copy.span = [cols, Math.min(h, it.type === 'search' ? 2 : 5)];
        leftY = y + copy.span[1];
        rightY = leftY;
      } else if (leftY <= rightY) {
        copy.pos = [0, leftY];
        copy.span = [half, h];
        leftY += h;
      } else {
        copy.pos = [half, rightY];
        copy.span = [cols - half, h];
        rightY += h;
      }
      return copy;
    });
  }

  // Canonical fit (small margin around baseCols)
  if (cols >= baseCols && cols <= baseCols + 3) {
    return items;
  }

  // Monotonic boundary mapping preserves 100% solid rectangles with 0 overlaps and 0 gaps
  const sx = cols < baseCols ? (cols / baseCols) : Math.min(1.45, cols / baseCols);
  const sy = cols > baseCols + 3 && sx > 1.2 ? 1.1 : 1;

  const xs = new Set([0, baseCols]);
  const ys = new Set([0, baseRows]);
  for (const it of items) {
    xs.add(it.pos[0]);
    xs.add(it.pos[0] + it.span[0]);
    ys.add(it.pos[1]);
    ys.add(it.pos[1] + it.span[1]);
  }
  const sortedX = Array.from(xs).sort((a, b) => a - b);
  const sortedY = Array.from(ys).sort((a, b) => a - b);

  const mapX = new Map();
  let prevX = -1;
  sortedX.forEach((x, idx) => {
    if (idx === 0) {
      mapX.set(x, 0);
      prevX = 0;
      return;
    }
    let nx = Math.round(x * sx);
    if (idx === sortedX.length - 1 && cols < baseCols) nx = cols;
    const minStep = cols < baseCols ? 2 : 2;
    if (nx <= prevX) nx = prevX + minStep;
    mapX.set(x, nx);
    prevX = nx;
  });

  // If compression pushed total width slightly past cols, clamp proportionally
  const finalW = mapX.get(baseCols) || cols;
  if (cols < baseCols && finalW > cols) {
    const ratio = cols / finalW;
    let last = 0;
    sortedX.forEach((x, idx) => {
      if (idx === 0) { mapX.set(x, 0); return; }
      if (idx === sortedX.length - 1) { mapX.set(x, cols); return; }
      let nx = Math.max(last + 2, Math.round(mapX.get(x) * ratio));
      nx = Math.min(cols - (sortedX.length - 1 - idx) * 2, nx);
      mapX.set(x, nx);
      last = nx;
    });
  }

  const mapY = new Map();
  let prevY = -1;
  sortedY.forEach((y, idx) => {
    if (idx === 0) {
      mapY.set(y, 0);
      prevY = 0;
      return;
    }
    let ny = Math.round(y * sy);
    if (ny <= prevY) ny = prevY + 1;
    mapY.set(y, ny);
    prevY = ny;
  });

  return items.map((it) => {
    const x1 = mapX.get(it.pos[0]) ?? it.pos[0];
    const x2 = mapX.get(it.pos[0] + it.span[0]) ?? (x1 + it.span[0]);
    const y1 = mapY.get(it.pos[1]) ?? it.pos[1];
    const y2 = mapY.get(it.pos[1] + it.span[1]) ?? (y1 + it.span[1]);
    return {
      ...it,
      pos: [x1, y1],
      span: [Math.max(1, x2 - x1), Math.max(1, y2 - y1)],
    };
  });
}

export const STARTER_TEMPLATES = [
  {
    id: 'daily',
    name: 'Повседневный стол',
    short: 'Главная',
    icon: '🏠',
    tag: 'Баланс',
    desc: 'Часы, погода, цитата, поиск, панель ссылок, задачи и быстрая заметка',
    previewCols: 22,
    previewRows: 11,
    build(cols = 24) {
      const items = [
        { ...createItem('clock'), pos: [0, 0], span: [6, 4], label: 'Часы', showDate: true, showSeconds: false, format24: true, worldClocks: [] },
        { ...createItem('weather'), pos: [0, 4], span: [6, 4], label: 'Погода', city: 'Москва', lat: 55.7558, lon: 37.6173 },
        { ...createItem('quote'), pos: [0, 8], span: [6, 3], label: 'Цитата дня', offset: 0 },
        { ...createItem('search'), pos: [6, 0], span: [10, 2], label: 'Поиск', engine: 'google', aiMode: false, aiEngine: 'google_ai' },
        {
          ...createItem('minifolder'),
          pos: [6, 2],
          span: [10, 4],
          label: 'Ежедневные',
          iconSize: 'auto',
          gridCols: 6,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('YouTube', 'https://www.youtube.com', '#ff2b4a'),
            _bm('Telegram', 'https://web.telegram.org', '#29b6f6', { faviconDomain: 'telegram.org' }),
            _bm('Gmail', 'https://mail.google.com', '#ea4335'),
            _bm('ChatGPT', 'https://chatgpt.com', '#10a37f', { darkIcon: true }),
            _bm('Google Drive', 'https://drive.google.com', '#34a853'),
            _bm('Карты', 'https://maps.google.com', '#34d399'),
          ],
        },
        {
          ...createItem('todo'),
          pos: [6, 6],
          span: [10, 5],
          label: 'Задачи на сегодня',
          todos: [
            { id: uid(), text: 'Настроить свои ссылки в папке «Ежедневные»', done: false },
            { id: uid(), text: 'Попробовать темы Clay, Nothing, Liquid и Vice HUD', done: false },
            { id: uid(), text: 'Нажать E для режима сетки или N для нового виджета', done: false },
          ],
        },
        {
          ...createItem('note'),
          pos: [16, 0],
          span: [6, 11],
          label: 'Быстрая заметка',
          text: 'Добро пожаловать в Home Desk\n\n• N — добавить виджет\n• E — редактировать сетку\n• Alt+T — поиск по вкладкам\n• Alt+N — плавающая заметка поверх сайтов\n\nЗаписывай сюда мысли, ссылки и короткие планы дня.',
          html: '',
          checks: [],
        },
      ];
      return _scaleBentoLayout(items, 22, 11, cols);
    },
  },
  {
    id: 'dev',
    name: 'Код и Инженерия',
    short: 'Работа / Dev',
    icon: '⌘',
    tag: 'Dev & AI',
    desc: 'Мировое время, Deep Work, канбан спринта, AI-поиск, GitHub Pulse и сниппеты',
    previewCols: 22,
    previewRows: 11,
    build(cols = 24) {
      const items = [
        {
          ...createItem('clock'),
          pos: [0, 0],
          span: [5, 3],
          label: 'Часы · UTC',
          showDate: true,
          showSeconds: true,
          format24: true,
          worldClocks: [
            { id: 'wc_utc', label: 'UTC', timeZone: 'UTC' },
            { id: 'wc_sf', label: 'SF', timeZone: 'America/Los_Angeles' },
          ],
        },
        {
          ...createItem('pomodoro'),
          pos: [0, 3],
          span: [5, 4],
          label: 'Deep Work',
          timerMode: 'pomodoro',
          timerMin: 25,
          timerSec: 0,
          mode: 'work',
          workMin: 25,
          shortMin: 5,
          longMin: 15,
          sessions: 0,
          goal: 'Спринт без отвлечений',
          showOverlay: true,
        },
        { ...createItem('sessions'), pos: [0, 7], span: [5, 4], label: 'Сессии вкладок', sessions: [] },
        { ...createItem('search'), pos: [5, 0], span: [11, 2], label: 'AI / Dev Поиск', engine: 'google', aiMode: true, aiEngine: 'claude' },
        {
          ...createItem('kanban'),
          pos: [5, 2],
          span: [11, 6],
          label: 'Спринт',
          columns: [
            { id: 'backlog', name: 'Backlog', color: '#6E88B8' },
            { id: 'progress', name: 'В работе', color: '#D71921' },
            { id: 'review', name: 'Ревью', color: '#8B6CC4' },
            { id: 'done', name: 'Готово', color: '#5A9E4B' },
          ],
          tasks: [
            { id: uid(), col: 'progress', title: 'Рефакторинг сетки 24 cols', tag: 'UI' },
            { id: uid(), col: 'review', title: 'PR #42: Auto-Tidy правила', tag: 'Core' },
            { id: uid(), col: 'backlog', title: 'Написать тесты responsive_grid', tag: 'QA' },
          ],
        },
        {
          ...createItem('minifolder'),
          pos: [5, 8],
          span: [11, 3],
          label: 'Dev & AI',
          iconSize: 'auto',
          gridCols: 6,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('GitHub', 'https://github.com', '#c9d1d9', { darkIcon: true }),
            _bm('Claude', 'https://claude.ai', '#d97757'),
            _bm('ChatGPT', 'https://chatgpt.com', '#10a37f', { darkIcon: true }),
            _bm('MDN Docs', 'https://developer.mozilla.org', '#83d0f2'),
            _bm('Stack Overflow', 'https://stackoverflow.com', '#f48024'),
            _bm('Vercel', 'https://vercel.com', '#e2e8f0', { darkIcon: true }),
          ],
        },
        { ...createItem('ghpulse'), pos: [16, 0], span: [6, 5], label: 'GitHub Pulse', username: '', repos: '', mode: 'commits' },
        {
          ...createItem('snippets'),
          pos: [16, 5],
          span: [6, 6],
          label: 'Сниппеты',
          snippets: [
            { id: uid(), title: 'Git clean squash', text: 'git rebase -i HEAD~3 && git push --force-with-lease' },
            { id: uid(), title: 'Local HTTP server', text: 'python3 -m http.server 8080' },
            { id: uid(), title: 'PR Checklist', text: '- [ ] Lint & types\n- [ ] Responsive 1440×900\n- [ ] Zero console errors' },
          ],
        },
      ];
      return _scaleBentoLayout(items, 22, 11, cols);
    },
  },
  {
    id: 'study',
    name: 'Учёба и Конспекты',
    short: 'Учёба',
    icon: '📚',
    tag: 'Обучение',
    desc: 'Календарь, Помодоро, AI-тьютор, конспект лекции, дедлайны и статьи',
    previewCols: 22,
    previewRows: 11,
    build(cols = 24) {
      const items = [
        { ...createItem('calendar'), pos: [0, 0], span: [6, 6], label: 'Календарь', events: [] },
        {
          ...createItem('pomodoro'),
          pos: [0, 6],
          span: [6, 5],
          label: 'Помодоро 25/5',
          timerMode: 'pomodoro',
          timerMin: 25,
          timerSec: 0,
          mode: 'work',
          workMin: 25,
          shortMin: 5,
          longMin: 15,
          sessions: 0,
          goal: 'Сессия подготовки',
          showOverlay: true,
        },
        { ...createItem('search'), pos: [6, 0], span: [10, 2], label: 'Поиск и AI-тьютор', engine: 'google', aiMode: true, aiEngine: 'google_ai' },
        {
          ...createItem('note'),
          pos: [6, 2],
          span: [10, 6],
          label: 'Конспект лекции',
          text: 'Тема недели: Когнитивная эргономика\n\n1. Ключевой тезис:\n• Закон Фиттса определяет скорость клика по площади и дистанции.\n\n2. Вопросы к семинару:\n• Как снизить индекс Хика на стартовом экране?\n\n(Нажми иконку разворота, чтобы открыть полноэкранный редактор)',
          html: '',
          checks: [],
        },
        {
          ...createItem('minifolder'),
          pos: [6, 8],
          span: [10, 3],
          label: 'Учёба и База',
          iconSize: 'auto',
          gridCols: 6,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('Notion', 'https://www.notion.so', '#e5e7eb', { darkIcon: true }),
            _bm('Wikipedia', 'https://ru.wikipedia.org', '#cbd5e1', { faviconDomain: 'wikipedia.org', darkIcon: true }),
            _bm('Переводчик', 'https://translate.google.com', '#4285f4'),
            _bm('Google Drive', 'https://drive.google.com', '#34a853'),
            _bm('ChatGPT', 'https://chatgpt.com', '#10a37f', { darkIcon: true }),
            _bm('Gemini', 'https://gemini.google.com', '#60a5fa'),
          ],
        },
        {
          ...createItem('deadlines'),
          pos: [16, 0],
          span: [6, 5],
          label: 'Дедлайны',
          deadlines: [
            { id: uid(), title: 'Сдать лабораторную №4', date: _futureDateIso(6), createdAt: Date.now() },
            { id: uid(), title: 'Защита курсового проекта', date: _futureDateIso(16), createdAt: Date.now() },
          ],
        },
        { ...createItem('readlater'), pos: [16, 5], span: [6, 6], label: 'Прочитать позже', filter: 'unread' },
      ];
      return _scaleBentoLayout(items, 22, 11, cols);
    },
  },
  {
    id: 'creative',
    name: 'Дизайн-студия',
    short: 'Дизайн',
    icon: '❖',
    tag: 'Арт-дирекшн',
    desc: 'Палитра OKLCH, Quick Canvas, мудборд, референсы и ревью макетов',
    previewCols: 20,
    previewRows: 11,
    build(cols = 24) {
      const items = [
        { ...createItem('clock'), pos: [0, 0], span: [5, 3], label: 'Студия', showDate: true, showSeconds: false, format24: true, worldClocks: [] },
        {
          ...createItem('colorpicker'),
          pos: [0, 3],
          span: [5, 8],
          label: 'Палитра OKLCH',
          hex: '#C64123',
          alpha: 1,
          activeFormat: 'OKLCH',
          showAllFormats: true,
          saved: ['#C64123', '#EAE5DA', '#1F1B17', '#38D9C0', '#FF3B82', '#D71921', '#8F1D3A', '#60A5FA'],
        },
        { ...createItem('search'), pos: [5, 0], span: [10, 2], label: 'Поиск референсов', engine: 'google', aiMode: false, aiEngine: 'google_ai' },
        { ...createItem('sketchpad'), pos: [5, 2], span: [10, 6], label: 'Quick Canvas', activeBoardId: '' },
        {
          ...createItem('minifolder'),
          pos: [5, 8],
          span: [10, 3],
          label: 'Дизайн и Референсы',
          iconSize: 'auto',
          gridCols: 6,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('Figma', 'https://www.figma.com', '#a259ff'),
            _bm('Dribbble', 'https://dribbble.com', '#ea4c89'),
            _bm('Behance', 'https://www.behance.net', '#1769ff'),
            _bm('Pinterest', 'https://www.pinterest.com', '#e60023'),
            _bm('Uiverse', 'https://uiverse.io', '#818cf8'),
            _bm('ChatGPT', 'https://chatgpt.com', '#10a37f', { darkIcon: true }),
          ],
        },
        { ...createItem('photo'), pos: [15, 0], span: [5, 6], label: 'Мудборд', images: [], activeIndex: 0, fit: 'cover', intervalSec: 0 },
        {
          ...createItem('todo'),
          pos: [15, 6],
          span: [5, 5],
          label: 'Ревью макета',
          todos: [
            { id: uid(), text: 'Проверить концентричность радиусов R_out = R_in + pad', done: true },
            { id: uid(), text: 'Сверить контраст WCAG AA на светлой и тёмной теме', done: false },
            { id: uid(), text: 'Экспортировать превью 1440×900', done: false },
          ],
        },
      ];
      return _scaleBentoLayout(items, 20, 11, cols);
    },
  },
  {
    id: 'market',
    name: 'Финансы и Бриф',
    short: 'Финансы',
    icon: '📈',
    tag: 'Рынки & RSS',
    desc: 'Курсы валют и крипты, конвертер, мировое время бирж, ссылки и RSS-лента',
    previewCols: 22,
    previewRows: 10,
    build(cols = 24) {
      const items = [
        {
          ...createItem('clock'),
          pos: [0, 0],
          span: [5, 2],
          label: 'Часы · Биржи',
          showDate: true,
          showSeconds: false,
          format24: true,
          worldClocks: [{ id: 'wc1', label: 'NYC', timeZone: 'America/New_York' }],
        },
        { ...createItem('search'), pos: [5, 0], span: [9, 2], label: 'Поиск рынков', engine: 'google', aiMode: true, aiEngine: 'google_ai' },
        {
          ...createItem('market'),
          pos: [0, 2],
          span: [14, 5],
          label: 'Рынки и валюты',
          activeId: 'USDRUB',
          pinned: ['USDRUB', 'EURUSD', 'USDTRUB', 'BTC', 'ETH', 'SPX'],
          timeframe: '1D',
          filter: 'all',
        },
        { ...createItem('converter'), pos: [0, 7], span: [6, 3], label: 'Конвертер валют', from: 'USD', to: 'RUB', amount: '100' },
        {
          ...createItem('minifolder'),
          pos: [6, 7],
          span: [8, 3],
          label: 'Бизнес и Инфо',
          iconSize: 'auto',
          gridCols: 3,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('Gmail', 'https://mail.google.com', '#ea4335'),
            _bm('Google Drive', 'https://drive.google.com', '#34a853'),
            _bm('Notion', 'https://www.notion.so', '#e5e7eb', { darkIcon: true }),
            _bm('X', 'https://x.com', '#e2e8f0', { darkIcon: true }),
            _bm('Reddit', 'https://www.reddit.com', '#ff4500'),
            _bm('Хабр', 'https://habr.com', '#65a3be'),
          ],
        },
        {
          ...createItem('rss'),
          pos: [14, 0],
          span: [8, 10],
          label: 'RSS Бриф дня',
          feeds: [
            { id: 'habr', name: 'Хабр', url: 'https://habr.com/ru/rss/best/daily/?fl=ru', color: '#5E8CA8', enabled: true },
            { id: '3dnews', name: '3DNews', url: 'https://3dnews.ru/news/rss/', color: '#C86D4E', enabled: true },
          ],
          activeFeed: 'all',
          showImages: true,
          readIds: [],
        },
      ];
      return _scaleBentoLayout(items, 22, 10, cols);
    },
  },
  {
    id: 'focus',
    name: 'Глубокий фокус',
    short: 'Фокус',
    icon: '🎯',
    tag: 'Deep Work',
    desc: 'Помодоро 25/5, фоновые звуки, план сессии, база знаний, дедлайны и конспект',
    previewCols: 20,
    previewRows: 10,
    build(cols = 24) {
      const items = [
        {
          ...createItem('pomodoro'),
          pos: [0, 0],
          span: [6, 5],
          label: 'Помодоро 25/5',
          timerMode: 'pomodoro',
          timerMin: 25,
          timerSec: 0,
          mode: 'work',
          workMin: 25,
          shortMin: 5,
          longMin: 15,
          sessions: 0,
          goal: 'Сессия глубокого фокуса',
          showOverlay: true,
        },
        {
          ...createItem('ambient'),
          pos: [0, 5],
          span: [6, 5],
          label: 'Фон для фокуса',
          master: 0.65,
          channels: { rain: 0.55, brown: 0.4, fire: 0, wind: 0, pink: 0, white: 0 },
          activePreset: 'focus',
        },
        { ...createItem('search'), pos: [6, 0], span: [8, 2], label: 'Поиск и ИИ', engine: 'google', aiMode: true, aiEngine: 'chatgpt' },
        {
          ...createItem('todo'),
          pos: [6, 2],
          span: [8, 4],
          label: 'План сессии',
          todos: [
            { id: uid(), text: 'Прочитать главу и выписать 3 тезиса', done: false },
            { id: uid(), text: 'Решить практический блок (2 помодоро)', done: false },
            { id: uid(), text: 'Повторить карточки за вчера', done: true },
          ],
        },
        {
          ...createItem('minifolder'),
          pos: [6, 6],
          span: [8, 4],
          label: 'База знаний',
          iconSize: 'auto',
          gridCols: 3,
          align: 'center',
          hideLabels: false,
          bookmarks: [
            _bm('Notion', 'https://www.notion.so', '#e5e7eb', { darkIcon: true }),
            _bm('Google Drive', 'https://drive.google.com', '#34a853'),
            _bm('Wikipedia', 'https://ru.wikipedia.org', '#cbd5e1', { faviconDomain: 'wikipedia.org', darkIcon: true }),
            _bm('Переводчик', 'https://translate.google.com', '#4285f4'),
            _bm('ChatGPT', 'https://chatgpt.com', '#10a37f', { darkIcon: true }),
            _bm('Claude', 'https://claude.ai', '#d97757'),
          ],
        },
        {
          ...createItem('deadlines'),
          pos: [14, 0],
          span: [6, 4],
          label: 'Дедлайны',
          deadlines: [
            { id: uid(), title: 'Сдача курсового модуля', date: _futureDateIso(10), createdAt: Date.now() },
            { id: uid(), title: 'Финальное ревью проекта', date: _futureDateIso(18), createdAt: Date.now() },
          ],
        },
        {
          ...createItem('note'),
          pos: [14, 4],
          span: [6, 6],
          label: 'Конспект',
          text: 'Тезисы сессии:\n• Главная гипотеза:\n• Вопросы к разбору:\n• Следующий шаг после перерыва:',
          html: '',
          checks: [],
        },
      ];
      return _scaleBentoLayout(items, 20, 10, cols);
    },
  },
];

const TEMPLATE_ALIASES = {
  minimal: 'daily',
  home: 'daily',
  daily_clay: 'daily',
  work: 'dev',
  dev_nothing: 'dev',
  study_vault: 'study',
  calm: 'creative',
  media: 'creative',
  creative_studio: 'creative',
  finance: 'market',
  preset_market: 'market',
  preset_focus: 'focus',
};

export function createTemplateItems(templateId = 'daily', cols = 24) {
  const canonicalId = TEMPLATE_ALIASES[templateId] || templateId;
  const tpl = STARTER_TEMPLATES.find((t) => t.id === canonicalId) || STARTER_TEMPLATES[0];
  const targetCols = Math.max(12, Math.min(34, Math.floor((Number(cols) || 24) * 0.72)));
  return tpl.build(targetCols);
}

export function createStarterItems(cols = 24) {
  return createTemplateItems('daily', cols);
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
  return { id: uid(), name, icon, background: null, themeOverride: null, tabGroup: null, sourceCols: null, items: [] };
}

export function createItem(type, extra = {}) {
  const def = defOf(type);
  const base = { id: uid(), type, span: def.span.slice() };
  if (type === 'shortcut') return { ...base, label: 'YouTube', url: 'https://www.youtube.com', icon: '', iconMode: 'auto', color: '#ff2b4a', ...extra };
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
      { label: 'YouTube', url: 'https://www.youtube.com', icon: '', iconMode: 'auto', color: '#ff2b4a' },
      { label: 'GitHub', url: 'https://github.com', icon: '', iconMode: 'auto', darkIcon: true, color: '#c9d1d9' },
      { label: 'Telegram', url: 'https://web.telegram.org', icon: '', iconMode: 'auto', faviconDomain: 'telegram.org', color: '#29b6f6' },
      { label: 'Pinterest', url: 'https://www.pinterest.com', icon: '', iconMode: 'auto', color: '#e60023' },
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
  if (type === 'ghpulse') return { ...base, label: 'GitHub Pulse', username: '', repos: '', mode: 'commits', cache: null, updatedAt: 0, ...extra };
  if (type === 'bmfolder') return { ...base, label: 'Закладки', folderId: '1', hideLabels: false, align: 'center', ...extra };
  if (type === 'readlater') return { ...base, label: 'Прочитать позже', filter: 'unread', ...extra };
  if (type === 'sketchpad') return { ...base, label: 'Quick Canvas', activeBoardId: '', ...extra };
  if (type === 'deadlines') return { ...base, label: 'Дедлайны', deadlines: [], ...extra };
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
        .map((img) => {
          const px = Number(img.posX);
          const py = Number(img.posY);
          const zm = Number(img.zoom);
          return {
            id: img.id || uid(),
            src: String(img.src).trim(),
            caption: String(img.caption || '').trim(),
            posX: Number.isFinite(px) ? Math.max(0, Math.min(100, Math.round(px * 10) / 10)) : 50,
            posY: Number.isFinite(py) ? Math.max(0, Math.min(100, Math.round(py * 10) / 10)) : 50,
            zoom: Number.isFinite(zm) ? Math.max(100, Math.min(300, Math.round(zm))) : 100,
          };
        });
    }
    const maxIdx = Math.max(0, item.images.length - 1);
    const idx = Math.floor(Number(item.activeIndex) || 0);
    item.activeIndex = Math.max(0, Math.min(idx, maxIdx));
    if (!['cover', 'contain'].includes(item.fit)) item.fit = 'cover';
    const sec = Math.floor(Number(item.intervalSec) || 0);
    item.intervalSec = sec >= 0 ? Math.min(sec, 3600) : 0;
  }
  if (item.type === 'deadlines') {
    item.deadlines = Array.isArray(item.deadlines)
      ? item.deadlines
          .filter((d) => d && typeof d === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '').trim()))
          .slice(0, 4)
          .map((d) => ({
            id: d.id || uid(),
            title: String(d.title || 'Дедлайн').trim().slice(0, 80) || 'Дедлайн',
            date: String(d.date).trim(),
            createdAt: Number(d.createdAt) || Date.now(),
          }))
      : [];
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
  const rawHomeCc = String(rawSet.netHomeCountry || 'RU').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
  state.settings.netHomeCountry = rawHomeCc.length === 2 ? rawHomeCc : 'RU';
  if (typeof state.settings.hotkeysEnabled !== 'boolean') state.settings.hotkeysEnabled = true;
  state.settings.hotkeys = normalizeHotkeys(rawSet.hotkeys);
  state.settings.globalHotkeys = normalizeGlobalHotkeys(rawSet.globalHotkeys);
  const rawMods = rawSet.modules && typeof rawSet.modules === 'object' ? rawSet.modules : {};
  const modules = { ...DEFAULT_MODULES };
  for (const k of Object.keys(DEFAULT_MODULES)) {
    if (typeof rawMods[k] === 'boolean') modules[k] = rawMods[k];
  }
  state.settings.modules = modules;
  const rawExcl = Array.isArray(rawSet.excludedDomains) ? rawSet.excludedDomains : [];
  state.settings.excludedDomains = [...new Set(rawExcl.map(normalizeExcludedDomain).filter(Boolean))];
  state.settings.radius = (rawSet.radius === null || rawSet.radius === undefined || !Number.isFinite(Number(rawSet.radius)))
    ? null
    : clampNum(Math.round(Number(rawSet.radius)), 2, 28);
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
    eveningDimEnabled: rawBg.eveningDimEnabled === true,
    eveningDimStart: clampNum(Math.round(Number(rawBg.eveningDimStart ?? 21)), 0, 23),
    eveningDimEnd: clampNum(Math.round(Number(rawBg.eveningDimEnd ?? 7)), 0, 23),
    eveningDimExtra: clampNum(Math.round(Number(rawBg.eveningDimExtra ?? 28)), 5, 55),
  };

  const pages = Array.isArray(raw.pages) ? raw.pages : [];
  state.pages = pages
    .filter((p) => p && typeof p === 'object')
    .map((p) => ({
      id: p.id || uid(),
      name: String(p.name || 'Страница'),
      icon: (!p.icon || p.icon === '◈') ? '🏠' : p.icon,
      background: p.background ?? null,
      themeOverride: (p.themeOverride && typeof p.themeOverride === 'object') ? { ...p.themeOverride } : null,
      tabGroup: (p.tabGroup && typeof p.tabGroup === 'object') ? { enabled: Boolean(p.tabGroup.enabled), title: String(p.tabGroup.title || ''), color: String(p.tabGroup.color || 'blue') } : null,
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
