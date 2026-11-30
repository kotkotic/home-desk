// Curated presets: shortcut templates, quotes, breathing patterns, market defaults.

export const SHORTCUT_CATEGORIES = [
  { id: 'all', label: 'Все' },
  { id: 'media', label: 'Видео и стримы' },
  { id: 'social', label: 'Соцсети' },
  { id: 'dev', label: 'Код и ИИ' },
  { id: 'design', label: 'Дизайн' },
  { id: 'work', label: 'Сервисы' },
];

export const SHORTCUT_PRESETS = [
  // Media & Streams
  { id: 'youtube', cat: 'media', label: 'YouTube', url: 'https://www.youtube.com', icon: '▶', color: '#ff2b4a', domain: 'youtube.com' },
  { id: 'twitch', cat: 'media', label: 'Twitch', url: 'https://www.twitch.tv', icon: '◈', color: '#9146ff', domain: 'twitch.tv' },
  { id: 'tiktok', cat: 'media', label: 'TikTok', url: 'https://www.tiktok.com', icon: '♪', color: '#fe2c55', domain: 'tiktok.com' },
  { id: 'spotify', cat: 'media', label: 'Spotify', url: 'https://open.spotify.com', icon: '◎', color: '#1ed760', domain: 'spotify.com' },
  { id: 'ytmusic', cat: 'media', label: 'YT Music', url: 'https://music.youtube.com', icon: '♫', color: '#ff3b30', domain: 'music.youtube.com' },
  { id: 'kinopoisk', cat: 'media', label: 'Кинопоиск', url: 'https://www.kinopoisk.ru', icon: 'K', color: '#ff6600', domain: 'kinopoisk.ru' },
  { id: 'netflix', cat: 'media', label: 'Netflix', url: 'https://www.netflix.com', icon: 'N', color: '#e50914', domain: 'netflix.com' },
  { id: 'kick', cat: 'media', label: 'Kick', url: 'https://kick.com', icon: 'K', color: '#53fc18', domain: 'kick.com' },

  // Social & Messaging
  { id: 'telegram', cat: 'social', label: 'Telegram', url: 'https://web.telegram.org', icon: '✈', color: '#29b6f6', domain: 'telegram.org' },
  { id: 'discord', cat: 'social', label: 'Discord', url: 'https://discord.com/app', icon: '◉', color: '#5865f2', domain: 'discord.com' },
  { id: 'reddit', cat: 'social', label: 'Reddit', url: 'https://www.reddit.com', icon: 'r/', color: '#ff4500', domain: 'reddit.com' },
  { id: 'x', cat: 'social', label: 'X', url: 'https://x.com', icon: '𝕏', color: '#e2e8f0', domain: 'x.com' },
  { id: 'instagram', cat: 'social', label: 'Instagram', url: 'https://www.instagram.com', icon: '◎', color: '#e1306c', domain: 'instagram.com' },
  { id: 'vk', cat: 'social', label: 'VK', url: 'https://vk.com', icon: 'VK', color: '#0077ff', domain: 'vk.com' },
  { id: 'threads', cat: 'social', label: 'Threads', url: 'https://www.threads.net', icon: '@', color: '#cbd5e1', domain: 'threads.net' },

  // Dev & AI
  { id: 'github', cat: 'dev', label: 'GitHub', url: 'https://github.com', icon: '⌘', color: '#c9d1d9', domain: 'github.com' },
  { id: 'chatgpt', cat: 'dev', label: 'ChatGPT', url: 'https://chatgpt.com', icon: '✳', color: '#10a37f', domain: 'chatgpt.com' },
  { id: 'claude', cat: 'dev', label: 'Claude', url: 'https://claude.ai', icon: '✦', color: '#d97757', domain: 'claude.ai' },
  { id: 'gemini', cat: 'dev', label: 'Gemini', url: 'https://gemini.google.com', icon: '✧', color: '#60a5fa', domain: 'gemini.google.com' },
  { id: 'stackoverflow', cat: 'dev', label: 'Stack Overflow', url: 'https://stackoverflow.com', icon: '≡', color: '#f48024', domain: 'stackoverflow.com' },
  { id: 'mdn', cat: 'dev', label: 'MDN Docs', url: 'https://developer.mozilla.org', icon: 'M', color: '#83d0f2', domain: 'developer.mozilla.org' },
  { id: 'vercel', cat: 'dev', label: 'Vercel', url: 'https://vercel.com', icon: '▲', color: '#e2e8f0', domain: 'vercel.com' },
  { id: 'habr', cat: 'dev', label: 'Хабр', url: 'https://habr.com', icon: 'H', color: '#65a3be', domain: 'habr.com' },

  // Design & Visual
  { id: 'pinterest', cat: 'design', label: 'Pinterest', url: 'https://www.pinterest.com', icon: 'P', color: '#e60023', domain: 'pinterest.com' },
  { id: 'figma', cat: 'design', label: 'Figma', url: 'https://www.figma.com', icon: '❖', color: '#a259ff', domain: 'figma.com' },
  { id: 'uiverse', cat: 'design', label: 'Uiverse', url: 'https://uiverse.io', icon: '◈', color: '#818cf8', domain: 'uiverse.io' },
  { id: 'dribbble', cat: 'design', label: 'Dribbble', url: 'https://dribbble.com', icon: '◉', color: '#ea4c89', domain: 'dribbble.com' },
  { id: 'behance', cat: 'design', label: 'Behance', url: 'https://www.behance.net', icon: 'Bē', color: '#1769ff', domain: 'behance.net' },

  // Work & Utilities
  { id: 'gmail', cat: 'work', label: 'Gmail', url: 'https://mail.google.com', icon: 'M', color: '#ea4335', domain: 'mail.google.com' },
  { id: 'gdrive', cat: 'work', label: 'Google Drive', url: 'https://drive.google.com', icon: '△', color: '#34a853', domain: 'drive.google.com' },
  { id: 'notion', cat: 'work', label: 'Notion', url: 'https://www.notion.so', icon: 'N', color: '#e5e7eb', domain: 'notion.so' },
  { id: 'translate', cat: 'work', label: 'Переводчик', url: 'https://translate.google.com', icon: 'A文', color: '#4285f4', domain: 'translate.google.com' },
  { id: 'wikipedia', cat: 'work', label: 'Wikipedia', url: 'https://ru.wikipedia.org', icon: 'W', color: '#cbd5e1', domain: 'wikipedia.org' },
  { id: 'maps', cat: 'work', label: 'Карты', url: 'https://maps.google.com', icon: '⌖', color: '#34d399', domain: 'maps.google.com' },
  { id: 'ozon', cat: 'work', label: 'Ozon', url: 'https://www.ozon.ru', icon: 'O', color: '#005bff', domain: 'ozon.ru' },
  { id: 'steam', cat: 'work', label: 'Steam', url: 'https://store.steampowered.com', icon: '◎', color: '#66c0f4', domain: 'steampowered.com' },
];

export const BREATHING_TECHNIQUES = {
  box: {
    id: 'box',
    name: 'Квадрат 4-4-4-4',
    short: 'Фокус и баланс',
    desc: 'Снимает напряжение и выравнивает пульс',
    phases: [
      { label: 'Вдох', sec: 4, scale: 1.0 },
      { label: 'Задержка', sec: 4, scale: 1.0 },
      { label: 'Выдох', sec: 4, scale: 0.42 },
      { label: 'Пауза', sec: 4, scale: 0.42 },
    ],
  },
  relax478: {
    id: 'relax478',
    name: '4-7-8 Антистресс',
    short: 'Глубокий покой',
    desc: 'Быстро успокаивает нервную систему',
    phases: [
      { label: 'Вдох', sec: 4, scale: 1.0 },
      { label: 'Задержка', sec: 7, scale: 1.0 },
      { label: 'Выдох', sec: 8, scale: 0.40 },
    ],
  },
  sigh: {
    id: 'sigh',
    name: 'Двойной вдох',
    short: 'Сброс паники',
    desc: 'Физиологический вздох — самый быстрый сброс кортизола',
    phases: [
      { label: 'Вдох', sec: 2.5, scale: 0.82 },
      { label: 'Довдох', sec: 1.5, scale: 1.0 },
      { label: 'Длинный выдох', sec: 6, scale: 0.38 },
    ],
  },
  coherent: {
    id: 'coherent',
    name: 'Резонанс 5-5',
    short: 'Ровный ритм',
    desc: 'Мягкая перезагрузка во время работы',
    phases: [
      { label: 'Вдох', sec: 5, scale: 1.0 },
      { label: 'Выдох', sec: 5, scale: 0.42 },
    ],
  },
};

export const DEFAULT_MARKET_PINNED = ['USDRUB', 'EURUSD', 'USDTRUB', 'BTC', 'ETH', 'GBPUSD'];

export const MARKET_CATALOG = [
  // Global FX & Cross Rates
  { id: 'EURUSD', symbol: 'EUR/USD', name: 'Euro / US Dollar', group: 'fx', unit: '$', decimals: 4, yahoo: 'EURUSD=X', erPair: ['EUR', 'USD'], fallback: 1.0842, change: 0.24, volume: null, spark: [1.0805, 1.0812, 1.0808, 1.0821, 1.0819, 1.0834, 1.0829, 1.0842] },
  { id: 'GBPUSD', symbol: 'GBP/USD', name: 'British Pound / USD', group: 'fx', unit: '$', decimals: 4, yahoo: 'GBPUSD=X', erPair: ['GBP', 'USD'], fallback: 1.2695, change: 0.19, volume: null, spark: [1.2660, 1.2668, 1.2672, 1.2665, 1.2681, 1.2688, 1.2684, 1.2695] },
  { id: 'USDJPY', symbol: 'USD/JPY', name: 'US Dollar / Yen', group: 'fx', unit: '¥', decimals: 2, yahoo: 'USDJPY=X', erPair: ['USD', 'JPY'], fallback: 153.40, change: -0.31, volume: null, spark: [154.10, 153.95, 154.05, 153.80, 153.72, 153.55, 153.60, 153.40] },
  { id: 'USDCHF', symbol: 'USD/CHF', name: 'US Dollar / Franc', group: 'fx', unit: 'Fr', decimals: 4, yahoo: 'USDCHF=X', erPair: ['USD', 'CHF'], fallback: 0.8815, change: -0.14, volume: null, spark: [0.8832, 0.8829, 0.8831, 0.8824, 0.8821, 0.8818, 0.8820, 0.8815] },
  { id: 'USDCNY', symbol: 'USD/CNY', name: 'US Dollar / Yuan', group: 'fx', unit: '¥', decimals: 4, yahoo: 'USDCNY=X', erPair: ['USD', 'CNY'], fallback: 7.2410, change: 0.08, volume: null, spark: [7.2340, 7.2355, 7.2360, 7.2375, 7.2380, 7.2392, 7.2400, 7.2410] },
  { id: 'EURGBP', symbol: 'EUR/GBP', name: 'Euro / British Pound', group: 'fx', unit: '£', decimals: 4, yahoo: 'EURGBP=X', erPair: ['EUR', 'GBP'], fallback: 0.8540, change: 0.05, volume: null, spark: [0.8532, 0.8534, 0.8531, 0.8536, 0.8538, 0.8537, 0.8539, 0.8540] },
  { id: 'EURJPY', symbol: 'EUR/JPY', name: 'Euro / Japanese Yen', group: 'fx', unit: '¥', decimals: 2, yahoo: 'EURJPY=X', erPair: ['EUR', 'JPY'], fallback: 166.32, change: -0.07, volume: null, spark: [166.55, 166.48, 166.52, 166.40, 166.44, 166.35, 166.38, 166.32] },

  // RUB Pairs
  { id: 'USDRUB', symbol: 'USD/RUB', name: 'Доллар США / Рубль', group: 'rub', unit: '₽', decimals: 2, yahoo: 'USDRUB=X', cbr: 'USD', erPair: ['USD', 'RUB'], fallback: 98.40, change: 0.42, volume: null, spark: [97.6, 97.9, 98.1, 97.8, 98.2, 98.5, 98.3, 98.4] },
  { id: 'EURRUB', symbol: 'EUR/RUB', name: 'Евро / Рубль', group: 'rub', unit: '₽', decimals: 2, yahoo: 'EURRUB=X', cbr: 'EUR', erPair: ['EUR', 'RUB'], fallback: 106.68, change: -0.18, volume: null, spark: [107.2, 107.0, 107.1, 106.8, 106.9, 106.5, 106.7, 106.68] },
  { id: 'USDTRUB', symbol: 'USDT/RUB', name: 'Tether / Рубль', group: 'rub', unit: '₽', decimals: 2, derivedUsdtRub: true, fallback: 99.15, change: 0.38, volume: null, spark: [98.4, 98.7, 98.85, 98.65, 98.95, 99.2, 99.05, 99.15] },
  { id: 'CNYRUB', symbol: 'CNY/RUB', name: 'Юань / Рубль', group: 'rub', unit: '₽', decimals: 2, yahoo: 'CNYRUB=X', cbr: 'CNY', erPair: ['CNY', 'RUB'], fallback: 13.58, change: 0.15, volume: null, spark: [13.45, 13.48, 13.50, 13.49, 13.52, 13.54, 13.56, 13.58] },

  // Crypto
  { id: 'BTC', symbol: 'BTC/USD', name: 'Bitcoin', group: 'crypto', unit: '$', decimals: 0, binance: 'BTCUSDT', yahoo: 'BTC-USD', fallback: 96420, change: 1.84, volume: 38400000000, spark: [93800, 94200, 94900, 94600, 95400, 96100, 95900, 96420] },
  { id: 'ETH', symbol: 'ETH/USD', name: 'Ethereum', group: 'crypto', unit: '$', decimals: 0, binance: 'ETHUSDT', yahoo: 'ETH-USD', fallback: 3340, change: -0.92, volume: 19200000000, spark: [3410, 3390, 3405, 3370, 3360, 3350, 3355, 3340] },
  { id: 'USDT', symbol: 'USDT/USD', name: 'Tether USD', group: 'crypto', unit: '$', decimals: 4, binance: 'USDCUSDT', invertBinance: true, fallback: 1.0002, change: 0.01, volume: 64100000000, spark: [1.0000, 1.0001, 0.9999, 1.0001, 1.0002, 1.0000, 1.0001, 1.0002] },
  { id: 'SOL', symbol: 'SOL/USD', name: 'Solana', group: 'crypto', unit: '$', decimals: 2, binance: 'SOLUSDT', yahoo: 'SOL-USD', fallback: 234.50, change: 3.12, volume: 4820000000, spark: [224, 226, 228, 227, 230, 232, 233, 234.5] },
  { id: 'TON', symbol: 'TON/USD', name: 'Toncoin', group: 'crypto', unit: '$', decimals: 2, binance: 'TONUSDT', yahoo: 'TON11419-USD', fallback: 5.62, change: 2.35, volume: 390000000, spark: [5.42, 5.45, 5.49, 5.47, 5.54, 5.58, 5.60, 5.62] },

  // Stocks & Indices
  { id: 'SPX', symbol: 'S&P 500', name: 'US 500 Index', group: 'stocks', unit: '$', decimals: 0, yahoo: '^GSPC', fallback: 6012, change: 0.56, volume: 3120000000, spark: [5960, 5975, 5980, 5970, 5990, 6002, 6005, 6012] },
  { id: 'NVDA', symbol: 'NVDA', name: 'NVIDIA Corp.', group: 'stocks', unit: '$', decimals: 2, yahoo: 'NVDA', fallback: 141.80, change: 2.14, volume: 245000000, spark: [137.2, 138.0, 138.5, 139.1, 140.0, 140.9, 141.2, 141.8] },
  { id: 'AAPL', symbol: 'AAPL', name: 'Apple Inc.', group: 'stocks', unit: '$', decimals: 2, yahoo: 'AAPL', fallback: 229.40, change: 0.34, volume: 52100000, spark: [227.9, 228.2, 228.5, 228.1, 228.8, 229.0, 229.2, 229.4] },
];

export const QUOTES = [
  ['Простота — высшая степень изощрённости.', 'Леонардо да Винчи'],
  ['Препятствие на пути и есть сам путь.', 'Марк Аврелий'],
  ['Секрет движения вперёд — в том, чтобы просто начать.', 'Марк Твен'],
  ['Качество — это делать правильно, даже когда никто не смотрит.', 'Генри Форд'],
  ['Мы — то, что делаем постоянно. Совершенство — не действие, а привычка.', 'Аристотель'],
  ['Медленно — значит плавно. Плавно — значит быстро.', 'Принцип точности'],
  ['Маленькие сделанные дела лучше великих запланированных.', 'Питер Маршалл'],
  ['Будущее зависит от того, что ты делаешь сегодня.', 'Махатма Ганди'],
  ['Всё, что ты можешь вообразить, реально.', 'Пабло Пикассо'],
  ['Лучше сделать и доработать, чем бесконечно готовиться к идеалу.', 'Шерил Сэндберг'],
  ['Упади семь раз — поднимись восемь.', 'Японская пословица'],
  ['Путь в тысячу миль начинается с одного шага.', 'Лао-цзы'],
  ['Ты промахиваешься в 100% бросков, которые не сделал.', 'Уэйн Гретцки'],
  ['Начинай оттуда, где ты сейчас. Используй то, что у тебя есть.', 'Теодор Рузвельт'],
  ['Не жди вдохновения — оно приходит к тем, кто уже в работе.', 'Джек Лондон'],
  ['Порядок в инструменте рождает ясность в голове.', 'Инженерный принцип'],
  ['Спокойный ум видит решения, которые суета пропускает.', 'Сенека'],
  ['Тишина — не отсутствие звука, а пространство для мысли.', 'Джон Кейдж'],
  ['Вкус — это умение вовремя убрать лишнее.', 'Дитер Рамс'],
  ['Хороший дизайн — это как можно меньше дизайна.', 'Дитер Рамс'],
  ['Детали — не просто детали. Они и создают продукт.', 'Чарльз Имз'],
  ['Дисциплина — это выбор между тем, что хочется сейчас, и тем, что нужно больше всего.', 'Авраам Линкольн'],
  ['Не бойся идти медленно, бойся стоять на месте.', 'Китайская пословица'],
  ['Энергия течёт туда, куда направлено внимание.', 'Джеймс Редфилд'],
  ['Сложнее всего — сделать сложное простым.', 'Стив Джобс'],
  ['Каждый день — это маленький шанс пересобрать себя заново.', 'Стоическая заметка'],
  ['То, что измеряется, тем проще управлять.', 'Питер Друкер'],
  ['Не сравнивай своё начало с чьей-то серединой.', 'Джон Акуфф'],
  ['Сила не в скорости реакции, а в паузе перед ней.', 'Виктор Франкл'],
  ['Кто владеет своим вниманием, владеет своим временем.', 'Эпиктет'],
  ['Сначала ты формируешь привычки, потом привычки формируют тебя.', 'Джон Драйден'],
  ['Лучшее время посадить дерево было 20 лет назад. Второе лучшее — сегодня.', 'Китайская пословица'],
  ['Усталость проходит, а результат остаётся.', 'Правило дистанции'],
  ['Один час глубокого фокуса стоит целого дня суеты.', 'Кэл Ньюпорт'],
  ['Не обязательно видеть всю лестницу — достаточно сделать первый шаг.', 'Мартин Лютер Кинг'],
  ['Ошибки — это не провал, а стоимость обучения.', 'Рэй Далио'],
  ['Смелость — это не отсутствие страха, а действие вопреки ему.', 'Нельсон Мандела'],
  ['Чем тише фон, тем яснее слышно главное.', 'Принцип минимализма'],
  ['Сомнения убивают больше мечтаний, чем неудачи.', 'Сьюзи Кассем'],
  ['Если задача пугает — разбей её до шага на пять минут.', 'Практика фокуса'],
  ['Сделай каждый день своим маленьким шедевром.', 'Джон Вуден'],
  ['Всегда кажется невозможным, пока не сделано.', 'Нельсон Мандела'],
  ['Настоящая роскошь — не спешить и не суетиться.', 'Заметка о ритме'],
  ['Большие перемены складываются из незаметных ежедневных решений.', 'Джеймс Клир'],
  ['Фокус — это умение говорить «нет» сотне хороших идей.', 'Стив Джобс'],
  ['Свобода начинается там, где заканчивается тревога о чужом мнении.', 'Сенека'],
  ['Не откладывай на завтра ясность, которую можно вернуть за пять минут.', 'Правило чистого стола'],
  ['Твоя среда формирует тебя быстрее, чем сила воли.', 'Джеймс Клир'],
  ['Вдохновение для любителей. Профессионалы просто садятся за работу.', 'Чак Клоуз'],
  ['Чтобы дойти до цели, надо прежде всего идти.', 'Оноре де Бальзак'],
  ['Красота в том, что работает без усилий.', 'Японская эстетика'],
  ['Не количество часов, а глубина погружения меняет игру.', 'Кэл Ньюпорт'],
  ['Когда всё вокруг ускоряется, выигрывает тот, кто держит свой темп.', 'Заметка о балансе'],
  ['Любая сложная система начинается с простой работающей версии.', 'Закон Галла'],
  ['Береги внимание — это единственная валюта, которую нельзя допечатать.', 'Цифровой минимализм'],
  ['Чем меньше лишнего на экране, тем меньше шума в голове.', 'Принцип интерфейса'],
  ['Уверенность приходит не до действия, а после него.', 'Психология действия'],
  ['Сделай один процент лучше сегодня — через год это другой уровень.', 'Джеймс Клир'],
  ['Побеждает не самый быстрый, а тот, кто не бросил в скучный вторник.', 'Правило регулярности'],
  ['Искусство отдыхать — часть искусства работать.', 'Джон Стейнбек'],
];

// AI Search Engines for Search widget AI Mode
export const AI_ENGINES = {
  google_ai: { id: 'google_ai', label: 'Google AI', url: 'https://www.google.com/search?udm=50&q=', supportsQuery: true },
  chatgpt: { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/?q=', supportsQuery: true },
  claude: { id: 'claude', label: 'Claude', url: 'https://claude.ai/new?q=', supportsQuery: true },
  grok: { id: 'grok', label: 'Grok', url: 'https://grok.com/?q=', supportsQuery: true },
  qwen: { id: 'qwen', label: 'Qwen', url: 'https://chat.qwen.ai/', supportsQuery: false },
  kimi: { id: 'kimi', label: 'Kimi', url: 'https://www.kimi.com/', supportsQuery: false },
  deepseek: { id: 'deepseek', label: 'DeepSeek', url: 'https://chat.deepseek.com/', supportsQuery: false },
};
