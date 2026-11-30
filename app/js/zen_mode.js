// =========================================================================
// Home Desk v6.0.0 — Zen / Focus Mode (Hotkey: F)
// Clean distraction-free full-screen canvas over any theme or live wallpaper:
//   • Large crisp tabular clock + localized date + time-of-day greeting
//   • Editable Daily Focus Goal (persisted per day in state.settings)
//   • Built-in quick 25m focus timer (start / pause / reset)
// =========================================================================

const DAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function greetingFor(h) {
  if (h >= 5 && h < 12) return 'Доброе утро · Фокус';
  if (h >= 12 && h < 17) return 'Добрый день · Фокус';
  if (h >= 17 && h < 22) return 'Добрый вечер · Фокус';
  return 'Ночной фокус';
}

export function createZenMode(api) {
  let active = false;
  let stageEl = null;
  let tickTimer = null;

  // Lightweight focus timer inside Zen Mode (25:00 default)
  let pomoSec = 25 * 60;
  let pomoRunning = false;
  let pomoInterval = null;

  function ensureStage() {
    if (stageEl) return stageEl;
    const el = document.createElement('section');
    el.className = 'zen-stage';
    el.setAttribute('aria-label', 'Режим фокуса');
    el.innerHTML = `
      <div class="zen-top-bar">
        <button type="button" class="zen-pill-btn zen-cmdk">Команды <kbd>Ctrl+K</kbd></button>
        <button type="button" class="zen-pill-btn zen-exit">Вернуться к доске <kbd>F</kbd></button>
      </div>
      <div class="zen-center">
        <div class="zen-greeting"></div>
        <div class="zen-clock-time">00:00</div>
        <div class="zen-date"></div>
        <div class="zen-goal-box">
          <div class="zen-goal-lbl">Главный фокус на сегодня</div>
          <div class="zen-goal-row">
            <button type="button" class="zen-goal-check" aria-label="Отметить цель выполненной"></button>
            <input type="text" class="zen-goal-input" placeholder="Напиши одну главную задачу на сегодня…" maxlength="120" autocomplete="off">
          </div>
        </div>
        <div class="zen-dock">
          <span class="zen-pomo-disp">25:00</span>
          <button type="button" class="zen-dock-btn primary zen-pomo-toggle">Старт</button>
          <button type="button" class="zen-dock-btn zen-pomo-reset">Сброс</button>
        </div>
      </div>`;
    document.body.appendChild(el);
    stageEl = el;

    el.querySelector('.zen-exit').addEventListener('click', () => setActive(false));
    el.querySelector('.zen-cmdk').addEventListener('click', () => api.openCommandPalette());

    const checkBtn = el.querySelector('.zen-goal-check');
    const goalInp = el.querySelector('.zen-goal-input');

    const saveGoal = () => {
      const s = api.getState().settings;
      s.zenGoal = {
        date: todayStamp(),
        text: goalInp.value,
        done: checkBtn.classList.contains('done'),
      };
      api.saveOnly();
    };

    checkBtn.addEventListener('click', () => {
      const next = !checkBtn.classList.contains('done');
      checkBtn.classList.toggle('done', next);
      checkBtn.innerHTML = next ? '✓' : '';
      goalInp.classList.toggle('done', next);
      saveGoal();
    });
    goalInp.addEventListener('input', saveGoal);
    goalInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') goalInp.blur();
    });

    const pomoDisp = el.querySelector('.zen-pomo-disp');
    const pomoToggle = el.querySelector('.zen-pomo-toggle');
    const pomoReset = el.querySelector('.zen-pomo-reset');

    const renderPomo = () => {
      const m = String(Math.floor(pomoSec / 60)).padStart(2, '0');
      const s = String(pomoSec % 60).padStart(2, '0');
      pomoDisp.textContent = `${m}:${s}`;
      pomoToggle.textContent = pomoRunning ? 'Пауза' : 'Старт';
    };

    pomoToggle.addEventListener('click', () => {
      pomoRunning = !pomoRunning;
      if (pomoRunning) {
        pomoInterval = setInterval(() => {
          if (pomoSec > 0) {
            pomoSec -= 1;
            renderPomo();
          } else {
            pomoRunning = false;
            clearInterval(pomoInterval);
            pomoInterval = null;
            renderPomo();
            api.toast('Фокус-сессия завершена');
          }
        }, 1000);
      } else if (pomoInterval) {
        clearInterval(pomoInterval);
        pomoInterval = null;
      }
      renderPomo();
    });

    pomoReset.addEventListener('click', () => {
      pomoRunning = false;
      if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
      pomoSec = 25 * 60;
      renderPomo();
    });

    return el;
  }

  function updateClock() {
    if (!stageEl) return;
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    stageEl.querySelector('.zen-clock-time').textContent = `${hh}:${mm}`;
    stageEl.querySelector('.zen-greeting').textContent = greetingFor(now.getHours());
    stageEl.querySelector('.zen-date').textContent = `${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  }

  function syncGoalFromState() {
    if (!stageEl) return;
    const g = api.getState().settings?.zenGoal;
    const isToday = g && g.date === todayStamp();
    const inp = stageEl.querySelector('.zen-goal-input');
    const chk = stageEl.querySelector('.zen-goal-check');
    inp.value = isToday ? (g.text || '') : '';
    const done = Boolean(isToday && g.done);
    chk.classList.toggle('done', done);
    chk.innerHTML = done ? '✓' : '';
    inp.classList.toggle('done', done);
  }

  function setActive(next) {
    const val = Boolean(next);
    if (val === active) return;
    active = val;
    if (active) {
      ensureStage();
      syncGoalFromState();
      updateClock();
      document.body.classList.add('is-zen');
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = setInterval(updateClock, 5000);
    } else {
      document.body.classList.remove('is-zen');
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    }
  }

  function toggle() {
    setActive(!active);
  }

  function isActive() {
    return active;
  }

  return { setActive, toggle, isActive };
}
