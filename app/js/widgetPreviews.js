/**
 * Sprint 2: Live Widget Previews Module (widgetPreviews.js)
 * Pure DOM/SVG + CSS GPU-composited previews for all 18 catalog widgets.
 *
 * Design invariants:
 * - Zero canvas loops, zero GIF/WebM, zero inline hardcoded colors.
 * - All colors bind to theme CSS custom properties:
 *   --surface, --well, --ink, --ink-muted, --border, --accent
 * - Animations stay paused at rest and run only on .widget-card:hover / :focus-within.
 * - Safe fallback for any unknown or newly added widgetId.
 */

const WIDGET_ALIASES = Object.freeze({
  tracker: 'mood',
  'mood-tracker': 'mood',
  todo: 'tasks',
  todos: 'tasks',
  links: 'links-bar',
  minifolder: 'links-bar',
  moodtracker: 'mood',
  bookmarks: 'links-bar',
  color: 'color-picker',
  colorpicker: 'color-picker',
  pong: 'ping-pong',
  pingpong: 'ping-pong',
  notes: 'note',
  quotes: 'quote',
  calc: 'calculator',
  market: 'markets',
  breath: 'breathing',
});

export const SUPPORTED_WIDGET_IDS = Object.freeze([
  'clock',
  'weather',
  'calculator',
  'calendar',
  'habits',
  'breathing',
  'markets',
  'color-picker',
  'ping-pong',
  'shortcut',
  'links-bar',
  'search',
  'tasks',
  'kanban',
  'note',
  'quote',
  'progress',
  'mood',
  'coinflip',
  'pomodoro',
  'snippets',
  'ambient',
  'sessions',
  'converter',
  'photo',
  'rss',
  'ghpulse',
  'bmfolder',
  'readlater',
  'sketchpad',
  'deadlines',
]);

const PREVIEW_BUILDERS = Object.freeze({
  /** 1. Clock — large tabular time + date; blinking colon & gliding second tick on hover */
  clock() {
    return `
      <div class="wp-card wp-clock">
        <div class="wp-clock-time" aria-hidden="true">
          <span>14</span><span class="wp-clock-colon wp-anim">:</span><span>28</span>
        </div>
        <div class="wp-clock-date">ПТ, 27 НОЯ</div>
        <div class="wp-clock-track" aria-hidden="true">
          <span class="wp-clock-pip wp-anim"></span>
        </div>
      </div>
    `;
  },

  /** 2. Weather — +18° & vector sun/cloud; reveals 3 hourly slots on hover */
  weather() {
    return `
      <div class="wp-card wp-weather">
        <div class="wp-weather-main wp-anim">
          <div class="wp-weather-temp">+18°</div>
          <svg class="wp-weather-icon" viewBox="0 0 28 24" fill="none" aria-hidden="true">
            <circle class="wp-weather-sun wp-anim" cx="18.5" cy="7.5" r="4.2" stroke="currentColor" stroke-width="1.6"/>
            <path d="M18.5 1.2v1.6M24.8 7.5h-1.6M23 3l-1.1 1.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            <path d="M8.2 20h10.3a4 4 0 0 0 .5-7.96A5.4 5.4 0 0 0 8.5 11a4.2 4.2 0 0 0-.3 9Z" fill="var(--surface)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>
          </svg>
        </div>
        <div class="wp-weather-hours wp-anim" aria-hidden="true">
          <div class="wp-weather-slot">
            <span class="wp-weather-hr">15:00</span>
            <span class="wp-weather-val">+19°</span>
          </div>
          <div class="wp-weather-slot">
            <span class="wp-weather-hr">18:00</span>
            <span class="wp-weather-val">+16°</span>
          </div>
          <div class="wp-weather-slot">
            <span class="wp-weather-hr">21:00</span>
            <span class="wp-weather-val">+13°</span>
          </div>
        </div>
      </div>
    `;
  },

  /** 3. Calculator — mini display (128 × 4 -> 512) + compact keypad; '=' presses on hover */
  calculator() {
    return `
      <div class="wp-card wp-calc">
        <div class="wp-calc-display">
          <span class="wp-calc-expr">128 × 4</span>
          <span class="wp-calc-res wp-anim">512</span>
        </div>
        <div class="wp-calc-grid" aria-hidden="true">
          <span class="wp-calc-key">7</span>
          <span class="wp-calc-key">8</span>
          <span class="wp-calc-key">9</span>
          <span class="wp-calc-key wp-calc-op">÷</span>
          <span class="wp-calc-key">4</span>
          <span class="wp-calc-key">5</span>
          <span class="wp-calc-key">6</span>
          <span class="wp-calc-key wp-calc-op">×</span>
          <span class="wp-calc-key">1</span>
          <span class="wp-calc-key">2</span>
          <span class="wp-calc-key">3</span>
          <span class="wp-calc-key wp-calc-eq wp-anim">=</span>
        </div>
      </div>
    `;
  },

  /** 4. Calendar — 5×7 month grid + event row; focus hops to marked day & badge highlights */
  calendar() {
    const totalCells = 35;
    const markedDay = 17; // row 3, col 4 (0-indexed: row 2, col 3)
    const todayDay = 14;  // row 2, col 7 -> starts near center-left
    const cells = [];
    for (let i = 1; i <= totalCells; i += 1) {
      const cls = ['wp-cal-dot'];
      if (i <= 2 || i >= 33) cls.push('is-dim');
      if (i === todayDay) cls.push('is-today');
      if (i === markedDay) cls.push('is-event');
      cells.push(`<span class="${cls.join(' ')}"></span>`);
    }
    return `
      <div class="wp-card wp-cal">
        <div class="wp-cal-grid-wrap" aria-hidden="true">
          <div class="wp-cal-grid">${cells.join('')}</div>
          <span class="wp-cal-focus wp-anim"></span>
        </div>
        <div class="wp-cal-footer">
          <span class="wp-cal-title">Релиз v5.2</span>
          <span class="wp-cal-badge">
            <span class="wp-cal-badge-glow wp-anim"></span>
            <span class="wp-cal-badge-text">Через 3 дн.</span>
          </span>
        </div>
      </div>
    `;
  },

  /** 5. Habits — 7 day squares + progress bar + streak counter; 3 cells fill sequentially */
  habits() {
    const days = [
      { done: true, seq: 0 },
      { done: true, seq: 0 },
      { done: true, seq: 0 },
      { done: false, seq: 1 },
      { done: false, seq: 2 },
      { done: false, seq: 3 },
      { done: false, seq: 0 },
    ];
    const squares = days
      .map((d) => {
        if (d.done) {
          return '<span class="wp-habit-cell is-done"></span>';
        }
        if (d.seq > 0) {
          return `<span class="wp-habit-cell"><span class="wp-habit-fill wp-habit-seq-${d.seq} wp-anim"></span></span>`;
        }
        return '<span class="wp-habit-cell"></span>';
      })
      .join('');
    return `
      <div class="wp-card wp-habits">
        <div class="wp-habits-head">
          <span class="wp-habits-label">Фокус</span>
          <span class="wp-habits-streak wp-anim">6 дн.</span>
        </div>
        <div class="wp-habits-row" aria-hidden="true">${squares}</div>
        <div class="wp-bar-track" aria-hidden="true">
          <span class="wp-bar-fill wp-habits-bar wp-anim"></span>
        </div>
      </div>
    `;
  },

  /** 6. Breathing — concentric rings + phase label; smooth expand/contract cycle */
  breathing() {
    return `
      <div class="wp-card wp-breath">
        <div class="wp-breath-stage" aria-hidden="true">
          <span class="wp-breath-ring wp-breath-ring-outer wp-anim"></span>
          <span class="wp-breath-ring wp-breath-ring-mid wp-anim"></span>
          <span class="wp-breath-core wp-anim"></span>
        </div>
        <div class="wp-breath-label">
          <span class="wp-breath-in wp-anim">Вдох · 4с</span>
          <span class="wp-breath-out wp-anim">Выдох · 4с</span>
        </div>
      </div>
    `;
  },

  /** 7. Markets — 2 ticker rows (USD/RUB, BTC) + SVG sparkline draw + green delta */
  markets() {
    return `
      <div class="wp-card wp-markets">
        <div class="wp-mkt-row">
          <div class="wp-mkt-meta">
            <span class="wp-mkt-sym">USD/RUB</span>
            <span class="wp-mkt-price">96.40</span>
          </div>
          <svg class="wp-mkt-spark" viewBox="0 0 64 20" fill="none" aria-hidden="true">
            <path class="wp-mkt-path-bg" d="M2 15 L12 13 L22 14 L34 9 L46 11 L62 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path class="wp-mkt-path wp-anim" d="M2 15 L12 13 L22 14 L34 9 L46 11 L62 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span class="wp-mkt-delta wp-anim">+1.4%</span>
        </div>
        <div class="wp-mkt-divider"></div>
        <div class="wp-mkt-row">
          <div class="wp-mkt-meta">
            <span class="wp-mkt-sym">BTC</span>
            <span class="wp-mkt-price">94 280</span>
          </div>
          <svg class="wp-mkt-spark" viewBox="0 0 64 20" fill="none" aria-hidden="true">
            <path class="wp-mkt-path-bg" d="M2 14 L14 16 L26 11 L38 12 L50 6 L62 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path class="wp-mkt-path wp-mkt-path-2 wp-anim" d="M2 14 L14 16 L26 11 L38 12 L50 6 L62 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span class="wp-mkt-delta wp-mkt-delta-2 wp-anim">+2.8%</span>
        </div>
      </div>
    `;
  },

  /** 8. Color Picker — S/V gradient square with gliding cursor dot + shifting HEX swatch */
  'color-picker'() {
    return `
      <div class="wp-card wp-cp">
        <div class="wp-cp-canvas" aria-hidden="true">
          <span class="wp-cp-cursor wp-anim"></span>
        </div>
        <div class="wp-cp-bar">
          <span class="wp-cp-swatch" aria-hidden="true">
            <span class="wp-cp-swatch-alt wp-anim"></span>
          </span>
          <span class="wp-cp-hex">#D96B43</span>
        </div>
      </div>
    `;
  },

  /** 9. Ping-Pong — Nothing OS dashed center line, paddles & square ball rallying */
  'ping-pong'() {
    return `
      <div class="wp-card wp-pong">
        <div class="wp-pong-score" aria-hidden="true">
          <span>03</span>
          <span>02</span>
        </div>
        <div class="wp-pong-arena" aria-hidden="true">
          <span class="wp-pong-net"></span>
          <span class="wp-pong-paddle wp-pong-paddle-l wp-anim"></span>
          <span class="wp-pong-ball wp-anim"></span>
          <span class="wp-pong-paddle wp-pong-paddle-r wp-anim"></span>
        </div>
      </div>
    `;
  },

  /** 10. Shortcut — centered monochrome icon tile + label; lifts & highlights border on hover */
  shortcut() {
    return `
      <div class="wp-card wp-shortcut-wrap">
        <div class="wp-shortcut-tile wp-anim">
          <span class="wp-shortcut-ring wp-anim" aria-hidden="true"></span>
          <svg class="wp-shortcut-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L10.8 5.1" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
            <path d="M14 11a5 5 0 0 0-7.07 0l-2.12 2.12a5 5 0 0 0 7.07 7.07l1.3-1.3" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>
          </svg>
          <span class="wp-shortcut-name">GitHub</span>
        </div>
      </div>
    `;
  },

  /** 11. Links Bar — horizontal row of 4 compact bookmark tiles with wave highlight */
  'links-bar'() {
    const icons = [
      '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-5v-5h-4v5H5a1 1 0 0 1-1-1v-7.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      '<rect x="4" y="6" width="16" height="12" rx="2.2" stroke="currentColor" stroke-width="1.7"/><path d="m5 7 7 5 7-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>',
      '<circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.7"/><path d="M4.8 12h14.4M12 4.5a11 11 0 0 1 0 15M12 4.5a11 11 0 0 0 0 15" stroke="currentColor" stroke-width="1.4"/>',
      '<path d="M6 5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V20l-6-3.6L6 20V5.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
    ];
    const tiles = icons
      .map(
        (svg, idx) => `
          <div class="wp-lb-tile wp-lb-seq-${idx + 1} wp-anim">
            <span class="wp-lb-glow wp-lb-seq-${idx + 1} wp-anim"></span>
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${svg}</svg>
          </div>
        `,
      )
      .join('');
    return `
      <div class="wp-card wp-links-bar" aria-hidden="true">
        <div class="wp-lb-row">${tiles}</div>
      </div>
    `;
  },

  /** 12. Search — single-well search bar with magnifier, engine dots, blinking caret & query reveal */
  search() {
    return `
      <div class="wp-card wp-search">
        <div class="wp-search-bar">
          <svg class="wp-search-ico" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" stroke-width="1.7"/>
            <path d="m13.2 13.2 3.3 3.3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
          </svg>
          <div class="wp-search-input">
            <span class="wp-search-text wp-anim">clay studio</span>
            <span class="wp-search-caret wp-anim"></span>
          </div>
        </div>
        <div class="wp-search-engines" aria-hidden="true">
          <span class="wp-eng-dot is-active"></span>
          <span class="wp-eng-dot"></span>
          <span class="wp-eng-dot"></span>
        </div>
      </div>
    `;
  },

  /** 13. Tasks — top progress bar + 3 rows; first task checks off & bar grows */
  tasks() {
    return `
      <div class="wp-card wp-tasks">
        <div class="wp-bar-track" aria-hidden="true">
          <span class="wp-bar-fill wp-tasks-bar wp-anim"></span>
        </div>
        <div class="wp-task-list">
          <div class="wp-task-row wp-task-first wp-anim">
            <span class="wp-task-box" aria-hidden="true">
              <span class="wp-task-box-fill wp-anim"></span>
              <svg class="wp-task-check wp-anim" viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6.3 5 8.7 9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="wp-task-line">
              <span class="wp-task-text">Собрать превью</span>
              <span class="wp-task-strike wp-anim"></span>
            </span>
          </div>
          <div class="wp-task-row">
            <span class="wp-task-box is-checked" aria-hidden="true">
              <svg viewBox="0 0 12 12" fill="none">
                <path d="M2.5 6.3 5 8.7 9.5 3.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </span>
            <span class="wp-task-text is-done">Проверить темы</span>
          </div>
          <div class="wp-task-row">
            <span class="wp-task-box" aria-hidden="true"></span>
            <span class="wp-task-text">Обновить каталог</span>
          </div>
        </div>
      </div>
    `;
  },

  /** 14. Kanban — 3 YouGile-style columns with priority stripes; card moves from col 2 to col 3 */
  kanban() {
    return `
      <div class="wp-card wp-kanban" aria-hidden="true">
        <div class="wp-kb-col">
          <span class="wp-kb-head"></span>
          <div class="wp-kb-card is-p2"><span></span></div>
          <div class="wp-kb-card is-p3"><span></span></div>
        </div>
        <div class="wp-kb-col">
          <span class="wp-kb-head"></span>
          <div class="wp-kb-card is-p1 wp-kb-mover wp-anim"><span></span></div>
          <div class="wp-kb-card is-p2"><span></span></div>
        </div>
        <div class="wp-kb-col">
          <span class="wp-kb-head is-done"></span>
          <div class="wp-kb-card is-done-card"><span></span></div>
        </div>
      </div>
    `;
  },

  /** 15. Note — mini sticky note with title + 3 lines; cursor blinks & appends fragment */
  note() {
    return `
      <div class="wp-card wp-note">
        <div class="wp-note-title">Идеи v5.2</div>
        <div class="wp-note-lines">
          <div class="wp-note-line">Сетка 16:10 без дёрганья</div>
          <div class="wp-note-line">Токены текущей темы</div>
          <div class="wp-note-line wp-note-typing">
            <span>Старт</span><span class="wp-note-append wp-anim">&nbsp;на ховере</span><span class="wp-note-caret wp-anim"></span>
          </div>
        </div>
      </div>
    `;
  },

  /** 16. Quote — clean typographic quote mark + 2 lines; gentle cross-fade on hover */
  quote() {
    return `
      <div class="wp-card wp-quote">
        <span class="wp-quote-mark" aria-hidden="true">“</span>
        <div class="wp-quote-body">
          <div class="wp-quote-slide wp-quote-s1 wp-anim">
            <p class="wp-quote-text">Простота — высшая форма точности.</p>
            <span class="wp-quote-author">Дитер Рамс</span>
          </div>
          <div class="wp-quote-slide wp-quote-s2 wp-anim">
            <p class="wp-quote-text">Меньше шума, больше смысла.</p>
            <span class="wp-quote-author">Фокус дня</span>
          </div>
        </div>
      </div>
    `;
  },

  /** 17. Progress — goal header ('Год', '68%') + clean scaleX progress fill */
  progress() {
    return `
      <div class="wp-card wp-progress">
        <div class="wp-prog-head">
          <span class="wp-prog-title">Год</span>
          <span class="wp-prog-pct">68%</span>
        </div>
        <div class="wp-prog-track" aria-hidden="true">
          <span class="wp-prog-fill wp-anim"></span>
        </div>
        <div class="wp-prog-sub">248 из 365 дней</div>
      </div>
    `;
  },

  /** 18. Mood / Tracker — 5 state dots + mini bar chart; active ring hops & highlights bar */
  mood() {
    return `
      <div class="wp-card wp-mood" aria-hidden="true">
        <div class="wp-mood-dots">
          <span class="wp-mood-dot"></span>
          <span class="wp-mood-dot"></span>
          <span class="wp-mood-dot"></span>
          <span class="wp-mood-dot"></span>
          <span class="wp-mood-dot"></span>
          <span class="wp-mood-ring wp-anim"></span>
        </div>
        <div class="wp-mood-bars">
          <span class="wp-mood-bar" style="--h: 0.42"></span>
          <span class="wp-mood-bar" style="--h: 0.62"></span>
          <span class="wp-mood-bar wp-mood-bar-3">
            <span class="wp-mood-bar-hi wp-mood-hi-3 wp-anim"></span>
          </span>
          <span class="wp-mood-bar wp-mood-bar-4">
            <span class="wp-mood-bar-hi wp-mood-hi-4 wp-anim"></span>
          </span>
          <span class="wp-mood-bar" style="--h: 0.54"></span>
        </div>
      </div>
    `;
  },

  /** 19. Coin Flip — tactile matte coin that flips on Y-axis on hover */
  coinflip() {
    return `
      <div class="wp-card wp-coin" aria-hidden="true">
        <div class="wp-coin-stage">
          <div class="wp-coin-disc wp-anim">
            <span class="wp-coin-ring"></span>
            <span class="wp-coin-glyph">YES</span>
          </div>
        </div>
        <div class="wp-coin-label">YES · NO</div>
      </div>
    `;
  },

  /** 20. Pomodoro — circular SVG focus timer ring draining smoothly */
  pomodoro() {
    return `
      <div class="wp-card wp-pomo">
        <div class="wp-pomo-ring-wrap" aria-hidden="true">
          <svg class="wp-pomo-svg" viewBox="0 0 56 56" fill="none">
            <circle class="wp-pomo-track" cx="28" cy="28" r="22" stroke-width="3.5"/>
            <circle class="wp-pomo-arc wp-anim" cx="28" cy="28" r="22" stroke-width="3.5" stroke-linecap="round"/>
          </svg>
          <span class="wp-pomo-time">05:00</span>
        </div>
        <span class="wp-pomo-tag">Таймер</span>
      </div>
    `;
  },

  /** 21. Snippets — 2 quick-copy chips; top chip flashes copied check on hover */
  snippets() {
    return `
      <div class="wp-card wp-snip">
        <div class="wp-snip-item wp-snip-active wp-anim">
          <span class="wp-snip-code">npm run build</span>
          <span class="wp-snip-ico" aria-hidden="true">
            <svg class="wp-snip-copy wp-anim" viewBox="0 0 16 16" fill="none">
              <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.4"/>
              <path d="M3.5 10.5H3A1.5 1.5 0 0 1 1.5 9V3A1.5 1.5 0 0 1 3 1.5h6A1.5 1.5 0 0 1 10.5 3v.5" stroke="currentColor" stroke-width="1.4"/>
            </svg>
            <svg class="wp-snip-check wp-anim" viewBox="0 0 16 16" fill="none">
              <path d="M3.5 8.3 6.6 11.4 12.5 4.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </span>
        </div>
        <div class="wp-snip-item">
          <span class="wp-snip-code">git status -sb</span>
          <span class="wp-snip-dot" aria-hidden="true"></span>
        </div>
      </div>
    `;
  },

  /** 22. Ambient — 3 sound wave bars + mini sliders */
  ambient() {
    return `
      <div class="wp-card wp-amb">
        <div class="wp-amb-bars" aria-hidden="true">
          <span style="height:46%"></span>
          <span style="height:82%"></span>
          <span style="height:64%"></span>
          <span style="height:92%"></span>
          <span style="height:52%"></span>
        </div>
        <div class="wp-amb-tracks" aria-hidden="true">
          <div class="wp-amb-track"><i style="width:65%"></i></div>
          <div class="wp-amb-track"><i style="width:40%"></i></div>
        </div>
      </div>
    `;
  },

  /** 23. Sessions — stacked tab session cards */
  sessions() {
    return `
      <div class="wp-card wp-sess">
        <div class="wp-sess-row">
          <span class="wp-sess-dot"></span>
          <span class="wp-sess-line"></span>
          <span class="wp-sess-pill">6</span>
        </div>
        <div class="wp-sess-row">
          <span class="wp-sess-dot"></span>
          <span class="wp-sess-line short"></span>
          <span class="wp-sess-pill">4</span>
        </div>
      </div>
    `;
  },

  /** 24. Converter — two currency rows + swap pill */
  converter() {
    return `
      <div class="wp-card wp-conv">
        <div class="wp-conv-row">
          <span class="wp-conv-code">USD</span>
          <span class="wp-conv-val">100</span>
        </div>
        <div class="wp-conv-swap" aria-hidden="true">⇅</div>
        <div class="wp-conv-row">
          <span class="wp-conv-code">RUB</span>
          <span class="wp-conv-val accent">9 240</span>
        </div>
      </div>
    `;
  },

  /** 25. Photo — framed landscape thumbnail */
  photo() {
    return `
      <div class="wp-card wp-photo" aria-hidden="true">
        <div class="wp-photo-sun"></div>
        <div class="wp-photo-hill a"></div>
        <div class="wp-photo-hill b"></div>
      </div>
    `;
  },
  /** 26. RSS News — clean editorial headline rows */
  rss() {
    return `
      <div class="wp-card wp-rss" aria-hidden="true">
        <div class="wp-rss-head">
          <span class="wp-rss-title">Новости</span>
          <span class="wp-rss-pill">RSS</span>
        </div>
        <div class="wp-rss-rows">
          <div class="wp-rss-row">
            <span class="wp-rss-dot a"></span>
            <div class="wp-rss-lines">
              <span class="wp-rss-l1"></span>
              <span class="wp-rss-l2"></span>
            </div>
          </div>
          <div class="wp-rss-row">
            <span class="wp-rss-dot b"></span>
            <div class="wp-rss-lines">
              <span class="wp-rss-l1 short"></span>
              <span class="wp-rss-l2"></span>
            </div>
          </div>
          <div class="wp-rss-row">
            <span class="wp-rss-dot c"></span>
            <div class="wp-rss-lines">
              <span class="wp-rss-l1"></span>
              <span class="wp-rss-l2 short"></span>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  /** 27. GitHub Pulse — contribution grid & commit stream */
  ghpulse() {
    const levels = [0, 1, 2, 0, 3, 2, 1, 1, 3, 4, 2, 0, 2, 3, 0, 1, 2, 4, 3, 1, 2, 1, 0, 3, 4, 2, 1, 0];
    const cells = levels.map((l) => `<span class="wp-gh-c l${l}${l >= 3 ? ' wp-anim' : ''}"></span>`).join('');
    return `
      <div class="wp-card wp-ghpulse" aria-hidden="true">
        <div class="wp-gh-head">
          <span class="wp-gh-av"></span>
          <span class="wp-gh-user">@dev · 90д</span>
        </div>
        <div class="wp-gh-grid">${cells}</div>
        <div class="wp-gh-row">
          <span class="wp-gh-dot"></span>
          <span class="wp-gh-line"></span>
        </div>
      </div>
    `;
  },

  /** 29. Bookmark Folder — select header & 2x3 quick tiles */
  bmfolder() {
    return `
      <div class="wp-card wp-bmf" aria-hidden="true">
        <div class="wp-bmf-head">
          <span class="wp-bmf-sel">Закладки ▾</span>
          <span class="wp-bmf-plus">+</span>
        </div>
        <div class="wp-bmf-grid">
          <span class="wp-bmf-tile a"><i></i><u></u></span>
          <span class="wp-bmf-tile b"><i></i><u></u></span>
          <span class="wp-bmf-tile c"><i></i><u></u></span>
          <span class="wp-bmf-tile d"><i></i><u></u></span>
          <span class="wp-bmf-tile e wp-anim"><i></i><u></u></span>
          <span class="wp-bmf-tile f"><i></i><u></u></span>
        </div>
      </div>
    `;
  },

  /** 30. Read Later — compact queue with unread markers */
  readlater() {
    return `
      <div class="wp-card wp-rl" aria-hidden="true">
        <div class="wp-rl-tabs">
          <span class="wp-rl-tab is-on">Очередь</span>
          <span class="wp-rl-tab">Архив</span>
        </div>
        <div class="wp-rl-list">
          <div class="wp-rl-row"><span class="wp-rl-ico a"></span><span class="wp-rl-txt"></span><span class="wp-rl-chk wp-anim"></span></div>
          <div class="wp-rl-row"><span class="wp-rl-ico b"></span><span class="wp-rl-txt short"></span><span class="wp-rl-chk"></span></div>
          <div class="wp-rl-row"><span class="wp-rl-ico c"></span><span class="wp-rl-txt"></span><span class="wp-rl-chk"></span></div>
        </div>
      </div>
    `;
  },

  /** 31. Quick Canvas — dot grid, pen stroke, sticky note & tool dock */
  sketchpad() {
    return `
      <div class="wp-card wp-qc" aria-hidden="true">
        <div class="wp-qc-dock">
          <span class="is-on"></span><span></span><span></span><span></span>
        </div>
        <svg class="wp-qc-svg" viewBox="0 0 150 68" fill="none">
          <path class="wp-qc-stroke wp-anim" d="M16 44 C 30 18, 52 52, 74 28" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M74 28 L 96 36" stroke="var(--ink-muted)" stroke-width="1.5" stroke-dasharray="3 2" stroke-linecap="round"/>
        </svg>
        <div class="wp-qc-sticky wp-anim"><span></span><span></span></div>
      </div>
    `;
  },

  /** Deadlines — 2 upcoming date countdown rows with progress bars */
  deadlines() {
    return `
      <div class="wp-card wp-progress">
        <div class="wp-prog-head">
          <span class="wp-prog-title">Релиз v7.2</span>
          <span class="wp-prog-pct">3 д</span>
        </div>
        <div class="wp-prog-track" aria-hidden="true">
          <span class="wp-prog-fill wp-anim"></span>
        </div>
        <div class="wp-prog-head" style="margin-top:6px">
          <span class="wp-prog-title">Демо</span>
          <span class="wp-prog-pct">14 д</span>
        </div>
        <div class="wp-prog-track" aria-hidden="true">
          <span class="wp-prog-fill" style="transform:scaleX(0.45)"></span>
        </div>
      </div>
    `;
  },
});

function buildFallbackMarkup() {
  return `
    <div class="wp-card wp-fallback" aria-hidden="true">
      <div class="wp-fb-grid">
        <span></span><span></span><span></span><span></span>
      </div>
      <svg class="wp-fb-ico" viewBox="0 0 24 24" fill="none">
        <rect x="4" y="4" width="7" height="7" rx="1.8" stroke="currentColor" stroke-width="1.6"/>
        <rect x="13" y="4" width="7" height="7" rx="1.8" stroke="currentColor" stroke-width="1.6"/>
        <rect x="4" y="13" width="7" height="7" rx="1.8" stroke="currentColor" stroke-width="1.6"/>
        <rect x="13" y="13" width="7" height="7" rx="1.8" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2"/>
      </svg>
    </div>
  `;
}

/**
 * Normalizes widget IDs (handles aliases like 'tracker' -> 'mood').
 * @param {string} widgetId
 * @returns {string}
 */
export function resolveWidgetPreviewId(widgetId) {
  if (typeof widgetId !== 'string') return '';
  const key = widgetId.trim().toLowerCase();
  return WIDGET_ALIASES[key] || key;
}

/**
 * Returns the HTML string for a widget preview.
 * @param {string} widgetId
 * @returns {string}
 */
export function getWidgetPreviewMarkup(widgetId) {
  const canonicalId = resolveWidgetPreviewId(widgetId);
  const builder = PREVIEW_BUILDERS[canonicalId];
  const inner = typeof builder === 'function' ? builder() : buildFallbackMarkup();
  const safeId = canonicalId || 'fallback';
  return `<div class="wp-root" data-wp-id="${safeId}" aria-hidden="true">${inner}</div>`;
}

/**
 * Renders a live preview DOM element for the catalog's .widget-preview-stage slot.
 * Never throws on unknown widgetId — renders a clean wireframe fallback instead.
 * @param {string} widgetId
 * @returns {HTMLElement}
 */
export function renderWidgetPreview(widgetId) {
  const tpl = document.createElement('template');
  tpl.innerHTML = getWidgetPreviewMarkup(widgetId).trim();
  return /** @type {HTMLElement} */ (tpl.content.firstElementChild);
}

export default renderWidgetPreview;