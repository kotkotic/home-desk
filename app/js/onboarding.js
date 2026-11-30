// =========================================================================
// Home Desk — Welcome Onboarding Mini-Guide (v5.13.0)
// - Auto-opens once on first launch (tracked in chrome.storage.local)
// - Can be reopened anytime from Settings
// - Live theme & accent switching directly wired to real Home Desk state
// =========================================================================

const ONBOARDING_KEY = 'nt:onboarding_v1';

const hasChromeStorage = () => (
  typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
);

export async function isOnboardingDone() {
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(ONBOARDING_KEY);
      return Boolean(res?.[ONBOARDING_KEY]?.completed);
    } catch (_) {
      return false;
    }
  }
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    return Boolean(raw && JSON.parse(raw)?.completed);
  } catch (_) {
    return false;
  }
}

export async function markOnboardingDone() {
  const payload = { completed: true, completedAt: Date.now(), version: '5.13.0' };
  if (hasChromeStorage()) {
    try {
      await chrome.storage.local.set({ [ONBOARDING_KEY]: payload });
    } catch (_) {
      // ignore
    }
    return;
  }
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(payload));
  } catch (_) {
    // ignore
  }
}

const THEME_PRESETS = [
  {
    key: 'clay-sand',
    themeId: 'clay',
    styleId: 'sand',
    title: 'Clay Studio · Песок',
    sub: 'Светлая матовая керамика',
    bg: '#DFD3C5',
    dot1: '#F6EFE6',
    dot2: '#E5D9CA',
    cta: '#6E5CB4',
    card1: '#F6EFE6',
    card1Border: 'rgba(96,78,62,0.18)',
    card2: '#F1D996',
    card2Border: 'rgba(154,120,38,0.28)',
    sharp: false,
  },
  {
    key: 'clay-espresso',
    themeId: 'clay',
    styleId: 'espresso',
    title: 'Clay Studio · Эспрессо',
    sub: 'Тёмная керамика для вечера',
    bg: '#1C1917',
    dot1: '#2F2A26',
    dot2: '#3D3631',
    cta: '#ABA0EA',
    card1: '#2F2A26',
    card1Border: 'rgba(242,235,227,0.14)',
    card2: '#3D3422',
    card2Border: 'rgba(235,200,110,0.24)',
    sharp: false,
  },
  {
    key: 'gta6-auto',
    themeId: 'gta6',
    styleId: 'auto',
    title: 'GTA VI · Vice HUD',
    sub: 'День, вечер и ночь по часам',
    bg: 'linear-gradient(135deg,#1d2236 0%,#0d1018 100%)',
    dot1: '#F4F3F0',
    dot2: 'rgba(255,255,255,0.24)',
    cta: '#FF3B82',
    card1: 'rgba(28,34,49,0.88)',
    card1Border: 'rgba(255,255,255,0.22)',
    card2: 'rgba(56,217,192,0.22)',
    card2Border: '#38D9C0',
    sharp: true,
  },
  {
    key: 'liquid-noir',
    themeId: 'liquid',
    styleId: 'noir',
    title: 'Liquid Glass · Noir',
    sub: 'Графит и матовое стекло',
    bg: 'linear-gradient(145deg,#2a2d34 0%,#14161a 100%)',
    dot1: 'rgba(255,255,255,0.28)',
    dot2: 'rgba(255,255,255,0.14)',
    cta: '#E8ECF4',
    card1: 'rgba(255,255,255,0.10)',
    card1Border: 'rgba(255,255,255,0.18)',
    card2: 'rgba(255,255,255,0.14)',
    card2Border: 'rgba(255,255,255,0.24)',
    sharp: false,
  },
];

let activeBackdrop = null;
let activeKeyHandler = null;

export function closeWelcomeGuide() {
  if (activeKeyHandler) {
    document.removeEventListener('keydown', activeKeyHandler, true);
    activeKeyHandler = null;
  }
  if (!activeBackdrop) return;
  const node = activeBackdrop;
  activeBackdrop = null;
  node.classList.remove('show');
  setTimeout(() => node.remove(), 220);
}

/**
 * Opens the 4-step Home Desk Welcome Mini-Guide modal.
 * @param {object} opts
 * @param {() => { themeId: string, styleId: string, accent: string }} opts.getCurrentAppearance
 * @param {(themeId: string, styleId: string) => void} opts.onPickTheme
 * @param {(accent: string) => void} opts.onPickAccent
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

  const resolveActiveKey = (themeId, styleId) => {
    if (themeId === 'gta6') return 'gta6-auto';
    if (themeId === 'liquid') return 'liquid-noir';
    if (styleId === 'espresso') return 'clay-espresso';
    return 'clay-sand';
  };

  let currentStep = 0;
  let activeKey = resolveActiveKey(cur.themeId, cur.styleId);
  let demoHasExtraTile = false;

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
    return `
      <button type="button" class="hd-tcard${isAct ? ' active' : ''}" data-pick-key="${t.key}" role="radio" aria-checked="${isAct ? 'true' : 'false'}">
        <div class="hd-tprev" style="background:${t.bg};">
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
          <div>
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

  modal.innerHTML = `
    <div class="hd-wm-head">
      <div class="hd-wm-brand">
        <div class="hd-wm-logo" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M9 22V12h6v10"/></svg>
        </div>
        <div class="hd-wm-brand-text">
          <span class="hd-wm-brand-name" id="hdWelcomeTitle">Home Desk</span>
          <span class="hd-wm-brand-sub">Быстрый гид · 4 коротких шага</span>
        </div>
      </div>
      <button type="button" class="hd-wm-skip">Пропустить</button>
    </div>

    <nav class="hd-wm-steps" aria-label="Шаги знакомства">
      <button type="button" class="hd-wm-step active" data-step="0"><span class="hd-wm-num">1</span><span>Стиль</span></button>
      <button type="button" class="hd-wm-step" data-step="1"><span class="hd-wm-num">2</span><span>Виджеты</span></button>
      <button type="button" class="hd-wm-step" data-step="2"><span class="hd-wm-num">3</span><span>Фишки</span></button>
      <button type="button" class="hd-wm-step" data-step="3"><span class="hd-wm-num">4</span><span>Бэкап</span></button>
    </nav>

    <div class="hd-wm-body">
      <!-- STEP 1 -->
      <section class="hd-wm-pane active" data-pane="0">
        <div class="hd-wm-intro">
          <h2>Добро пожаловать в Home Desk</h2>
          <p>Твой личный рабочий стол на каждой новой вкладке. Выбери тему прямо сейчас — фон и карточки за окном переключатся вживую.</p>
        </div>
        <div class="hd-tgrid" role="radiogroup" aria-label="Выбор темы оформления">${themeCardsHtml}</div>
      </section>

      <!-- STEP 2 -->
      <section class="hd-wm-pane" data-pane="1">
        <div class="hd-wm-intro">
          <h2>Сетка и виджеты под тебя</h2>
          <p>Собирай несколько страниц («Главная», «Работа», «Фокус») и расставляй карточки как удобно. Попробуй переключить режим сетки или добавить виджет ниже.</p>
        </div>

        <div class="hd-demo-stage">
          <div class="hd-demo-bar">
            <span class="hd-demo-label">Интерактивное демо сетки</span>
            <div class="hd-demo-btns">
              <button type="button" class="hd-mini-btn hd-demo-edit">Режим сетки (E)</button>
              <button type="button" class="hd-mini-btn hd-demo-add">+ Виджет (N)</button>
            </div>
          </div>
          <div class="hd-demo-board">
            <div class="hd-demo-tile">
              <div class="hd-demo-thead"><span>Часы</span><span class="hd-demo-sz">4×2</span></div>
              <div class="hd-demo-tval">18:46</div>
              <span class="hd-demo-handle" aria-hidden="true"></span>
            </div>
            <div class="hd-demo-tile">
              <div class="hd-demo-thead"><span>Погода</span><span class="hd-demo-sz">4×2</span></div>
              <div class="hd-demo-tval">+14°</div>
              <span class="hd-demo-handle" aria-hidden="true"></span>
            </div>
            <div class="hd-demo-tile">
              <div class="hd-demo-thead"><span>Задачи</span><span class="hd-demo-sz">4×2</span></div>
              <div class="hd-demo-tval">3 / 5</div>
              <span class="hd-demo-handle" aria-hidden="true"></span>
            </div>
            <div class="hd-demo-tile hd-demo-extra" hidden>
              <div class="hd-demo-thead"><span>Заметка</span><span class="hd-demo-sz">4×2</span></div>
              <div class="hd-demo-tval-sm">Идеи на день</div>
              <span class="hd-demo-handle" aria-hidden="true"></span>
            </div>
          </div>
        </div>

        <div class="hd-glist">
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div>
            <div class="hd-gcopy">
              <strong>Галерея виджетов (+ Виджет)</strong>
              <span>25+ виджетов с живым превью: часы, погода, AI-поиск, заметки, канбан, курсы валют, микшер звуков и сессии вкладок.</span>
            </div>
            <span class="hd-kbd">N</span>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg></div>
            <div class="hd-gcopy">
              <strong>Режим сетки и отмена действий</strong>
              <span>Перетаскивай карточки, тяни за любой край для ресайза и отменяй шаг через Ctrl+Z.</span>
            </div>
            <span class="hd-kbd">E</span>
          </div>
        </div>
      </section>

      <!-- STEP 3 -->
      <section class="hd-wm-pane" data-pane="2">
        <div class="hd-wm-intro">
          <h2>Свои обои и главные фишки</h2>
          <p>Home Desk умеет подстраиваться под твои обои и работать не только на новой вкладке, но и поверх обычных сайтов.</p>
        </div>

        <div class="hd-glist">
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5L7 20"/></svg></div>
            <div class="hd-gcopy">
              <strong>Студия обоев + авто-палитра OKLCH</strong>
              <span>Загружай фото, GIF или MP4/WebM в «Настройки → Фон и материалы». Расширение само подберёт контрастный акцент под картинку.</span>
            </div>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="15" y1="3" x2="15" y2="21"/></svg></div>
            <div class="hd-gcopy">
              <strong>Боковая панель (Side Panel)</strong>
              <span>Кликни по иконке Home Desk в панели Chrome — твои заметки, задачи и виджеты откроются сбоку поверх любого сайта.</span>
            </div>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9.5 2.5h5M12 2.5V5"/></svg></div>
            <div class="hd-gcopy">
              <strong>Плавающий Pomodoro-оверлей</strong>
              <span>Запусти таймер фокуса — компактная полупрозрачная капсула будет видна на всех вкладках, чтобы не терять ритм.</span>
            </div>
          </div>
        </div>

        <div class="hd-swatch-demo">
          <span class="hd-swatch-label">Попробуй примерить акцентный цвет:</span>
          <div class="hd-swatch-row" role="group" aria-label="Пример акцентного цвета">
            <button type="button" class="hd-swatch${!cur.accent ? ' active' : ''}" data-accent="" title="Стандартный акцент темы"></button>
            <button type="button" class="hd-swatch${cur.accent === '#D46A4C' ? ' active' : ''}" data-accent="#D46A4C" title="Терракота" style="background:#D46A4C;"></button>
            <button type="button" class="hd-swatch${cur.accent === '#2F8F6B' ? ' active' : ''}" data-accent="#2F8F6B" title="Изумруд" style="background:#2F8F6B;"></button>
            <button type="button" class="hd-swatch${cur.accent === '#3B7DDD' ? ' active' : ''}" data-accent="#3B7DDD" title="Кобальт" style="background:#3B7DDD;"></button>
          </div>
        </div>
      </section>

      <!-- STEP 4 -->
      <section class="hd-wm-pane" data-pane="3">
        <div class="hd-wm-intro">
          <h2>Данные у тебя, обновления в пару кликов</h2>
          <p>Home Desk не требует аккаунта и не отправляет твои заметки на чужие серверы. Всё хранится локально в Chrome.</p>
        </div>

        <div class="hd-glist">
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></div>
            <div class="hd-gcopy">
              <strong>Резервная копия JSON</strong>
              <span>В разделе «Настройки → Бэкап и клавиши» можно выгрузить весь рабочий стол в один файл и перенести на другой ПК.</span>
            </div>
          </div>
          <div class="hd-grow">
            <div class="hd-gico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg></div>
            <div class="hd-gcopy">
              <strong>Проверка обновлений с GitHub</strong>
              <span>Раз в 12 часов (или по кнопке в «Настройки → Обновления») расширение проверяет свежие релизы и показывает список изменений.</span>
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
      <span class="hd-wm-hint">Шаг 1 из 4 · можно открыть снова в Настройках</span>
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
  const demoBoard = modal.querySelector('.hd-demo-board');
  const demoEditBtn = modal.querySelector('.hd-demo-edit');
  const demoAddBtn = modal.querySelector('.hd-demo-add');
  const demoExtraTile = modal.querySelector('.hd-demo-extra');

  const renderStep = (idx) => {
    currentStep = Math.max(0, Math.min(panes.length - 1, idx));
    panes.forEach((p, i) => p.classList.toggle('active', i === currentStep));
    stepBtns.forEach((b, i) => {
      b.classList.toggle('active', i === currentStep);
      b.classList.toggle('done', i < currentStep);
    });
    if (prevBtn) prevBtn.hidden = currentStep === 0;
    if (nextBtn) nextBtn.textContent = currentStep === panes.length - 1 ? 'Открыть Home Desk' : 'Дальше';
    if (hintEl) hintEl.textContent = `Шаг ${currentStep + 1} из ${panes.length} · можно открыть снова в Настройках`;
  };

  const finishGuide = async (showGreeting) => {
    await markOnboardingDone();
    closeWelcomeGuide();
    if (showGreeting && typeof toast === 'function') {
      toast('Добро пожаловать в Home Desk!');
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
      // Reset swatch indicator to default theme accent
      modal.querySelectorAll('.hd-swatch').forEach((s, i) => s.classList.toggle('active', i === 0));
    });
  });

  demoEditBtn?.addEventListener('click', () => {
    const on = demoBoard?.classList.toggle('editing');
    demoEditBtn.classList.toggle('active', Boolean(on));
  });

  demoAddBtn?.addEventListener('click', () => {
    demoHasExtraTile = !demoHasExtraTile;
    if (demoExtraTile) demoExtraTile.hidden = !demoHasExtraTile;
    demoAddBtn.classList.toggle('active', demoHasExtraTile);
    demoAddBtn.textContent = demoHasExtraTile ? 'Убрать заметку' : '+ Виджет (N)';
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
