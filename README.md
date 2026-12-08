<div align="center">
  <img src="assets/logo.png" alt="Home Desk" width="88" height="88" />
  <h1>Home Desk</h1>
  <p>
    <strong>Личный рабочий стол в новой вкладке Chrome и инструменты поверх любых сайтов</strong><br />
    4 темы с авто-режимом День/Ночь, 28 виджетов, Notes Studio, Quick Canvas, Bento-сетка и OKLCH-палитра.
  </p>

  <p>
    <a href="https://github.com/kotkotic/home-desk/releases/latest"><img src="https://img.shields.io/github/v/release/kotkotic/home-desk?style=flat-square&color=D71921&label=Release" alt="Release" /></a>
    <img src="https://img.shields.io/github/downloads/kotkotic/home-desk/total?style=flat-square&color=6E5CB4&label=Downloads" alt="Downloads" />
    <img src="https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white" alt="Chrome MV3" />
    <img src="https://img.shields.io/badge/Zero%20Dependencies-Vanilla%20JS-F7DF1E?style=flat-square&logo=javascript&logoColor=black" alt="Vanilla JS" />
    <img src="https://img.shields.io/badge/Privacy-100%25%20Local-34A853?style=flat-square" alt="100% Local" />
  </p>

  <p>
    <a href="https://github.com/kotkotic/home-desk/releases/latest"><img src="https://img.shields.io/badge/Скачать_Home_Desk_v7.2.0-Releases-D71921?style=for-the-badge&logo=github&logoColor=white" alt="Скачать Home Desk v7.2.0" /></a>
  </p>

  <p>
    <a href="#что-нового-в-v720">Что нового</a> ·
    <a href="#инструменты-поверх-любых-сайтов">Поверх сайтов</a> ·
    <a href="#обновлённые-темы-оформления">Темы</a> ·
    <a href="#notes-studio-и-quick-canvas">Notes Studio & Canvas</a> ·
    <a href="#28-виджетов-и-стартовые-наборы-bento">Виджеты</a> ·
    <a href="#установка-за-30-секунд">Установка</a> ·
    <a href="#горячие-клавиши">Клавиши</a>
  </p>

  <br />

  <img src="assets/media/hero/hero-showcase.png" alt="Home Desk v7.2.0 - доска Studio Matte" width="100%" />
</div>

<br />

## Что нового в v7.2.0

Home Desk вырос из новой вкладки в целую рабочую среду для браузера. Все оверлеи работают в изолированном Shadow DOM поверх любых сайтов, делятся единой темой и не конфликтуют со стилями страниц.

<div align="center">

| 5 новых виджетов и живой дашборд | Центр управления по клику на иконку |
| :---: | :---: |
| <img src="assets/media/features/feature-v7-widgets.png" alt="Новые виджеты v7.2: Quick Canvas, Дедлайны, Прочитать позже, GitHub Pulse" width="100%" /> | <img src="assets/media/features/feature-action-popup.png" alt="Панель управления Home Desk" width="290" /> |

</div>

* **Инструменты поверх любых страниц:** быстрый поиск `Alt+T`, история буфера обмена `Alt+V`, плавающая заметка `Alt+N`, настройка сайта `Alt+B`, режим чтения `Alt+R`, закрепление скриншотов `Alt+S`, откреплённые окна `Alt+P` / `Alt+Click`, виниловый плеер `Alt+M`, панель выделения текста и просмотрщик картинок по ПКМ.
* **Notes Studio и Quick Canvas:** полноценный редактор заметок с папками, фото и экспортом в `.zip`, а также векторный скетчпад со схемами, стрелками, фигурами и вставкой изображений.
* **5 новых виджетов (28 активных):** `Quick Canvas`, `GitHub Pulse`, `Папка закладок`, `Прочитать позже` и `Дедлайны`.
* **4 переработанные темы:** обновлённые палитры, новая светлая тема `Chalk Matte`, авто-режим `День / Ночь` во всех 4 темах и быстрая ленивая загрузка стилей.
* **Рабочие пространства и фокус:** персональные темы на каждой странице, синхронизация с Chrome Tab Groups, блокировщик сайтов в режиме фокуса, Live Sidebar (YouTube RSS + Twitch) и приватная синхронизация через GitHub Gist.

<br />

## Инструменты поверх любых сайтов

Каждый модуль можно запускать горячей клавишей, из панели управления по клику на иконку расширения или отключить для конкретного домена.

<div align="center">
  <img src="assets/media/features/demo-overlays.gif" alt="Инструменты Home Desk поверх сайтов" width="100%" />
</div>

<br />

<div align="center">

| Быстрый поиск и решатель (`Alt+T`) | История буфера обмена (`Alt+V`) |
| :---: | :---: |
| <img src="assets/media/features/feature-launcher-v7.png" alt="Быстрый поиск Alt+T с решением уравнений" width="100%" /> | <img src="assets/media/features/feature-clipboard.png" alt="История буфера обмена Alt+V с цветами, кодом и ссылками" width="100%" /> |
| **Site Boosts (`Alt+B`)** | **Режим чтения (`Alt+R`)** |
| <img src="assets/media/features/feature-boosts.png" alt="Панель Site Boosts Alt+B" width="100%" /> | <img src="assets/media/features/feature-reader-mode.png" alt="Режим чтения Alt+R" width="100%" /> |

</div>

* **Быстрый поиск (`Alt+T`):** вкладки, история, закладки, ярлыки, сниппеты и задачи Home Desk, подсказки Google и Яндекса, умные алиасы и решатель уравнений (`x^2 - 5x + 6 = 0`) с конвертером валют (`100 usd to rub`).
* **Плавающая заметка (`Alt+N`):** компактное окно поверх любой страницы с автосинхронизацией в заметку на доске, чеклистами и вставкой фото через `Ctrl+V` или перетаскивание.
* **Буфер обмена (`Alt+V`):** локальная история скопированных текстов, ссылок, фрагментов кода, цветов (`HEX`/`OKLCH` с превью) и изображений с пином и вставкой в один клик.
* **Site Boosts и Режим чтения (`Alt+B` / `Alt+R`):** скрытие мешающих блоков на странице (Element Zapper), умная тёмная тема для светлых сайтов, выбор шрифта, масштаба текста, пипетка и чистая колонка для чтения статей.
* **Pin Screenshot (`Alt+S`):** выделение области на странице и закрепление скриншота поверх окна со стрелками, выделением и сохранением в заметку или Quick Canvas.
* **Peek & Отдельные PiP-окна (`Alt+Click` / `Alt+P`):** быстрый предпросмотр ссылки без открытия новой вкладки или вынос страницы/видео в отдельное плавающее окно.
* **Виниловый плеер и аудио-микшер (`Alt+M`):** компактный проигрыватель с управлением медиа-вкладками, усилением громкости до 250% и настройкой скорости.
* **Панель выделения и Просмотрщик картинок:** мгновенный перевод и сохранение в `Прочитать позже` при выделении текста, плюс зум 10-1000%, панорама и поворот любой картинки по ПКМ.

<details>
<summary><strong>Плавающая заметка <code>Alt+N</code> поверх статьи</strong></summary>
<br />
<div align="center">
  <img src="assets/media/features/feature-floating-note.png" alt="Плавающая заметка Alt+N поверх сайта" width="85%" />
</div>
</details>

<br />

## Обновлённые темы оформления

Четыре независимые визуальные системы с мгновенным переключением, настройкой акцента в OKLCH, четырьмя слоями прозрачности и авто-режимом `День / Ночь`.

<div align="center">
  <img src="assets/media/themes/demo-themes.gif" alt="Переключение всех тем и подстилей Home Desk v7.2" width="100%" />
</div>

<br />

<div align="center">

| Studio Matte · Obsidian Dot | Clay Studio · Warm Paper |
| :---: | :---: |
| <img src="assets/media/themes/theme-nothing-obsidian.png" alt="Studio Matte Obsidian Dot" width="100%" /> | <img src="assets/media/themes/theme-clay-warm-paper.png" alt="Clay Studio Warm Paper" width="100%" /> |
| **Vice HUD · Ночь** | **Liquid Glass · Noir** |
| <img src="assets/media/themes/theme-gta6-night.png" alt="Vice HUD Night" width="100%" /> | <img src="assets/media/themes/theme-liquid-noir.png" alt="Liquid Glass Noir" width="100%" /> |

</div>

* **Studio Matte · Nothing** (`Obsidian Dot`, `Graphite Mono`, новая светлая `Chalk Matte`, `Авто`): матовый графит, 1px рамки, точечная сетка и хирургический красный акцент.
* **Clay Studio · Warm Paper** (`Warm Paper`, `Almond`, `Nocturne`, `Авто`): тактильная архивная бумага, тёплый ноктюрн, настройка рельефа, скругления и микрозерна.
* **Vice HUD · Night Drive** (`Авто по часам`, `День`, `Вечер`, `Ночь`): тонированный индиго-HUD с неоновым контуром на ховере и боковым доком смены времени суток.
* **Liquid Glass · macOS** (`Noir`, `Midsummer`, `Авто`): глубокое оптическое стекло с верхним бликом и мягкими сквирклами.

<details>
<summary><strong>Светлые и вечерние подстили тем</strong></summary>
<br />
<div align="center">
<table>
<tr>
<td width="50%"><img src="assets/media/themes/theme-nothing-chalk.png" alt="Studio Matte Chalk Matte" width="100%" /><p align="center"><sub>Studio Matte · Chalk Matte (новая светлая)</sub></p></td>
<td width="50%"><img src="assets/media/themes/theme-clay-nocturne.png" alt="Clay Studio Nocturne" width="100%" /><p align="center"><sub>Clay Studio · Nocturne (тёмная)</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="assets/media/themes/theme-gta6-dusk.png" alt="Vice HUD Dusk" width="100%" /><p align="center"><sub>Vice HUD · Вечер</sub></p></td>
<td width="50%"><img src="assets/media/themes/theme-liquid-midsummer.png" alt="Liquid Glass Midsummer" width="100%" /><p align="center"><sub>Liquid Glass · Midsummer (тёплая)</sub></p></td>
</tr>
</table>
</div>
</details>

<br />

## Notes Studio и Quick Canvas

Полноценное пространство для заметок и быстрых схем без сторонних сервисов. Все тексты, фото и векторные доски хранятся локально в `IndexedDB`.

<div align="center">

| Notes Studio (папки, фото, экспорт `.zip`) | Quick Canvas (векторные схемы и наброски) |
| :---: | :---: |
| <img src="assets/media/features/feature-notes-studio.png" alt="Notes Studio с папками и форматированием" width="100%" /> | <img src="assets/media/features/feature-quick-canvas.png" alt="Quick Canvas в полноэкранном режиме" width="100%" /> |

</div>

* **Notes Studio:** дерево папок, мгновенный поиск, чеклисты, таблицы, вставка и 8-ручечный ресайз картинок, инструмент обрезки фото, команда `/sketch` для рисования схемы прямо в заметку и выгрузка всей папки в `.zip`.
* **Quick Canvas:** карандаш, ластик, стрелки, линии, прямоугольники, эллипсы, текст, палитра цветов, вставка изображений (включая импорт из Pin Screenshot), масштабирование и экспорт в PNG.

<br />

## 28 виджетов и стартовые наборы Bento

При создании страницы можно в один клик развернуть готовую композицию. Сетка адаптируется под ширину экрана и запоминает исходное число колонок для каждой вкладки.

<div align="center">
  <img src="assets/media/features/demo-presets.gif" alt="Переключение 6 стартовых наборов Bento" width="100%" />
</div>

<br />

| Набор | Для чего подходит | Что внутри |
| :--- | :--- | :--- |
| 🏠 **Повседневный стол** | Ежедневный дашборд | Часы, Погода, Цитата дня, Поиск, Панель ссылок, Задачи, Заметка |
| 💻 **Код и Инженерия** | Разработка и спринты | Мировое время, Deep Work, Канбан, AI-поиск, GitHub Pulse, Сниппеты |
| 🎨 **Дизайн-студия** | Визуал и референсы | Палитра OKLCH, Quick Canvas, Фото-мудборд, Ссылки, Задачи |
| 📊 **Финансы и Бриф** | Рынки и новости | Живые рынки с графиками, Конвертер валют, Мировое время, RSS-лента |
| 📚 **Backlog** | Учёба и проекты | Календарь, Помодоро, AI-поиск, Дедлайны, Прочитать позже, Конспект |
| 🎯 **Хабр** | Глубокий фокус | Помодоро 25/5, Фоновые звуки, Задачи, База знаний, Дедлайны, Заметка |

### Каталог из 28 активных виджетов

| Категория | Виджеты |
| :--- | :--- |
| **Время и фокус** | Часы (с мировым временем), Таймер (ММ:СС и Помодоро), Календарь и события, Прогресс и события, Дедлайны |
| **Продуктивность** | Канбан-доска, Задачи, Заметка (с фото и синхронизацией в Studio), Quick Canvas, Трекер привычек, GitHub Pulse, Прочитать позже |
| **Утилиты и навигация** | Поиск + AI Mode, Панель ссылок, Ярлык-ссылка, Папка закладок Chrome, Сессии вкладок (недавние и устройства), Сниппеты текста, Калькулятор, Color Picker |
| **Финансы и инфо** | Рынки и валюты с графиками, Конвертер валют, Погода (Open-Meteo), RSS Новости, Цитата дня |
| **Антистресс и медиа** | Фоновые звуки (Web Audio API), Дыхание, Фото (слайдшоу в IndexedDB) |

<br />

### Фокус, Студия обоев, Live Sidebar и Gist Sync

<div align="center">
  <img src="assets/media/features/feature-focus-blocker.png" alt="Режим фокуса с таймером и блокировщиком сайтов" width="90%" />
</div>

* **Режим фокуса и Блокировщик сайтов (`F`):** крупный таймер, список задач сессии и встроенный блокировщик отвлекающих сайтов (YouTube, соцсети, новости, свои домены) с привязкой к таймеру Помодоро.
* **Студия обоев и OKLCH:** загрузка JPG, PNG, WebP, AVIF, GIF, MP4 и WebM в `IndexedDB`, авто-подбор палитры под обои, настройка размытия, затемнения, вечернего димминга и скорости видео.
* **Персональные темы страниц и Tab Groups:** отдельная тема и обои для каждой вкладки стола, плюс синхронизация с группами вкладок Chrome.
* **Live Sidebar и Side Panel:** выдвижная панель слева для YouTube-подписок (RSS) и статусов Twitch без API-ключей, а также поддержка боковой панели Chrome.
* **GitHub Gist Sync:** опциональная приватная синхронизация настроек, досок, Boosts и закладок в секретный Gist с авто-бэкапом и откатом в один клик.

<br />

## Установка за 30 секунд

1. Скачай свежий архив `home_desk_v7_2_0.zip` из раздела [Releases](https://github.com/kotkotic/home-desk/releases/latest) и распакуй.
2. **Windows:** запусти `install.bat` из распакованной папки. Скрипт скопирует расширение в `%LOCALAPPDATA%\HomeDesk` и положит путь в буфер обмена.
3. Открой `chrome://extensions`, включи **Режим разработчика** в правом верхнем углу.
4. Нажми **Загрузить распакованное** и вставь путь (`Ctrl+V`).
5. Открой новую вкладку. Готово, скачанный архив можно удалить.

> [!TIP]
> **Обновление без потери данных:** при выходе новой версии можно нажать **Обновить** прямо в Настройках Home Desk (или запустить `install.bat` из нового архива и нажать кнопку обновления на карточке расширения в `chrome://extensions`). Все виджеты, темы, заметки и обои хранятся в профиле браузера и сохраняются. На macOS и Linux просто укажи папку `extension` в «Загрузить распакованное».

<details>
<summary><strong>Что внутри папки со скриптами и как полностью удалить Home Desk</strong></summary>

> [!NOTE]
> Все скрипты имеют открытый код и легко читаются в любом текстовом редакторе. Ничего не работает в фоне и не требует прав администратора.

| Файл | Назначение |
| :--- | :--- |
| `install.bat` | Копирует файлы из `extension/` в `%LOCALAPPDATA%\HomeDesk` и регистрирует Native Messaging Host в ветке `HKCU` для автообновления из настроек. |
| `update.bat` | Ручное обновление папки `%LOCALAPPDATA%\HomeDesk` из последнего релиза на GitHub. |
| `updater_host.bat`, `updater_host.ps1` | Запускаются браузером только при нажатии кнопки «Обновить» в настройках. Качают релиз только с официальных доменов GitHub. |
| `uninstall.bat` | Удаляет записи автообновления из `HKCU` и очищает `%LOCALAPPDATA%\HomeDesk`. |

</details>

<br />

## Горячие клавиши

### Глобальные клавиши (работают поверх любых сайтов)

| Клавиша | Действие |
| :---: | :--- |
| `Alt+T` | Быстрый поиск и конвертер |
| `Alt+V` | История буфера обмена |
| `Alt+N` | Плавающая заметка (синхронизируется с доской) |
| `Alt+B` | Панель Site Boosts (Smart Dark, Zapper, шрифты) |
| `Alt+R` | Режим чтения статьи (Reader Mode) |
| `Alt+S` | Pin Screenshot (обрезка и закрепление области) |
| `Alt+P` / `Alt+Click` | Откреплённое окно (PiP) / предпросмотр ссылки (Peek) |
| `Alt+M` | Виниловый плеер и аудио-микшер |

### Клавиши на доске (переназначаются в Настройках)

| Клавиша | Действие |
| :---: | :--- |
| `Ctrl+K` | Командная палитра |
| `F` | Режим фокуса (таймер, задачи и блокировщик сайтов) |
| `T` | Автоукладка виджетов (Bento) |
| `N` / `E` | Каталог виджетов / режим правки сетки |
| `/` | Фокус на поиске |
| `Alt+1..9` | Быстрый запуск первых 9 ссылок на доске |
| Набор текста | Живой фильтр карточек и пунктов на доске (`Esc` сбрасывает) |
| `Ctrl+Z` / `Ctrl+Y` | Отменить / повторить изменение раскладки |
| `?` (`Shift+/`) | Шпаргалка клавиш |

<details>
<summary><strong>Клавиши внутри быстрого поиска <code>Alt+T</code></strong></summary>

| Клавиша | Действие |
| :---: | :--- |
| `↑` / `↓` или `Ctrl+J` / `Ctrl+K` | Перемещение по списку |
| `PageUp` / `PageDown` | Прыжок на 5 строк |
| `Enter` / `Shift+Enter` | Открыть выбранный пункт в новой или текущей вкладке |
| `Ctrl+Enter` | Открыть ссылку в фоновой вкладке, не закрывая поиск |
| `Ctrl+1` .. `Ctrl+6` | Запустить плитку дока или строку 1-6 |
| `Alt+1` .. `Alt+4` | Фильтр: `Всё`, `Вкладки`, `История`, `Ярлыки` |
| `Alt+X` / `Shift+Delete` | Закрыть выделенную открытую вкладку |
| `Alt+C` / `Ctrl+Shift+C` | Скопировать ссылку или ответ калькулятора |
| `Esc` | Закрыть окно с сохранением черновика |

</details>

<br />

## Приватность

* Никакой телеметрии, аналитики и облачных аккаунтов.
* Все заметки, векторные доски, история буфера обмена, задачи, привычки и обои хранятся локально на устройстве (`chrome.storage.local` + `IndexedDB`).
* Опциональный **GitHub Gist Sync** включается только вручную и работает напрямую с твоим приватным Gist по персональному токену.
* Сетевые запросы идут напрямую к публичным API выбранных виджетов (Open-Meteo, курсы валют и крипты, GitHub API, YouTube RSS, Twitch, проверка релизов).

---

<div align="center">
  <sub>MIT License · <a href="https://github.com/kotkotic/home-desk/releases">Releases</a> · <a href="https://github.com/kotkotic/home-desk/issues">Issues</a></sub>
</div>
