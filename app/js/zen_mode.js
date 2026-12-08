// =========================================================================
// Home Desk v6.7.0 — Zen / Focus Mode (Hotkey: F)
// Clean distraction-free full-screen canvas over any theme or live wallpaper:
//   • Large crisp tabular clock + localized date + time-of-day greeting
//   • Minimalist session task list (Enter to add, check, delete, single
//     "В фокусе" active task, X/Y progress counter, capped scroll height)
//   • Customizable Focus / Break timer: click digits to edit minutes,
//     quick presets (15 / 25 / 45 / 60 min), soft completion chime
// =========================================================================

import { playSoftChime } from './widgets_gridpeek.js';
import { createFocusBlockerUI } from './focus_blocker_ui.js';

const DAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

const FOCUS_PRESETS = [15, 25, 45, 60];
const BREAK_PRESETS = [5, 10, 15, 20];

const CHECK_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 8.4 6.4 11.6 12.8 4.8"/></svg>';
const TARGET_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 5.5V4A1.5 1.5 0 0 1 4 2.5h1.5"/><path d="M10.5 2.5H12A1.5 1.5 0 0 1 13.5 4v1.5"/><path d="M13.5 10.5V12a1.5 1.5 0 0 1-1.5 1.5h-1.5"/><path d="M5.5 13.5H4A1.5 1.5 0 0 1 2.5 12v-1.5"/><circle cx="8" cy="8" r="2.2"/><circle cx="8" cy="8" r=".7" fill="currentColor" stroke="none"/></svg>';
const DEL_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
const PLUS_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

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

function makeTaskId() {
  return `zt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createZenMode(api) {
  let active = false;
  let stageEl = null;
  let tickTimer = null;

  // Customizable Focus / Break timer state
  let timerMode = 'focus'; // 'focus' | 'break'
  let focusMin = 25;
  let breakMin = 5;
  let pomoSec = 25 * 60;
  let pomoRunning = false;
  let pomoInterval = null;
  let pomoEndAt = 0;
  let editingTimer = false;

  // Session tasks state
  let tasks = [];

  // Focus Site Blocker UI instance
  const siteBlocker = createFocusBlockerUI(api);
  function notifyBlockerTimer() {
    siteBlocker.onTimerStateChange({
      running: pomoRunning,
      mode: timerMode,
      remainingSec: pomoSec,
      totalSec: getActiveDurationMin() * 60,
    });
  }

  function getActiveDurationMin() {
    return timerMode === 'break' ? breakMin : focusMin;
  }

  function loadTimerPrefs() {
    const saved = api.getState()?.settings?.zenTimer;
    if (saved && typeof saved === 'object') {
      const fm = Math.floor(Number(saved.focusMin));
      const bm = Math.floor(Number(saved.breakMin));
      if (Number.isFinite(fm) && fm >= 1 && fm <= 180) focusMin = fm;
      if (Number.isFinite(bm) && bm >= 1 && bm <= 180) breakMin = bm;
      if (saved.mode === 'focus' || saved.mode === 'break') timerMode = saved.mode;
    }
    if (!pomoRunning) {
      pomoSec = getActiveDurationMin() * 60;
    }
  }

  function saveTimerPrefs() {
    const s = api.getState()?.settings;
    if (!s) return;
    s.zenTimer = { mode: timerMode, focusMin, breakMin };
    api.saveOnly();
  }

  function loadTasksFromState() {
    const s = api.getState()?.settings;
    if (!s) { tasks = []; return; }

    if (Array.isArray(s.zenTasks)) {
      tasks = s.zenTasks
        .filter((t) => t && typeof t === 'object' && typeof t.text === 'string' && t.text.trim())
        .map((t) => ({
          id: t.id || makeTaskId(),
          text: t.text.trim().slice(0, 140),
          done: Boolean(t.done),
          focused: Boolean(t.focused),
        }));
      // Ensure at most one task is marked focused
      let seenFocus = false;
      tasks.forEach((t) => {
        if (t.focused) {
          if (seenFocus) t.focused = false;
          else seenFocus = true;
        }
      });
      return;
    }

    // One-time seamless migration from legacy single zenGoal
    const g = s.zenGoal;
    if (g && g.date === todayStamp() && typeof g.text === 'string' && g.text.trim()) {
      tasks = [{
        id: makeTaskId(),
        text: g.text.trim().slice(0, 140),
        done: Boolean(g.done),
        focused: !g.done,
      }];
      s.zenTasks = tasks;
      api.saveOnly();
    } else {
      tasks = [];
    }
  }

  function saveTasksToState() {
    const s = api.getState()?.settings;
    if (!s) return;
    s.zenTasks = tasks.map((t) => ({
      id: t.id,
      text: t.text,
      done: Boolean(t.done),
      focused: Boolean(t.focused),
    }));
    api.saveOnly();
  }

  function pulseTimerDisplay() {
    const disp = stageEl?.querySelector('.zen-pomo-disp');
    if (!disp) return;
    disp.classList.remove('is-ticking');
    // Force reflow to restart lightweight compositor animation
    void disp.offsetWidth;
    disp.classList.add('is-ticking');
  }

  function stopPomoInterval() {
    pomoRunning = false;
    pomoEndAt = 0;
    if (pomoInterval) {
      clearInterval(pomoInterval);
      pomoInterval = null;
    }
  }

  function startPomoInterval() {
    if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
    if (document.hidden || !pomoRunning) return;
    pomoInterval = setInterval(() => {
      if (document.hidden) return;
      pomoSec = pomoEndAt > 0
        ? Math.max(0, Math.ceil((pomoEndAt - Date.now()) / 1000))
        : Math.max(0, pomoSec - 1);
      if (pomoSec > 0) {
        renderTimer();
      } else {
        stopPomoInterval();
        renderTimer();
        notifyBlockerTimer();
        playSoftChime();
        api.toast(timerMode === 'break' ? 'Перерыв завершён' : 'Фокус-сессия завершена');
      }
    }, 1000);
  }

  function renderTimer() {
    if (!stageEl) return;
    const dispBtn = stageEl.querySelector('.zen-pomo-disp');
    const toggleBtn = stageEl.querySelector('.zen-pomo-toggle');
    const presetsEl = stageEl.querySelector('.zen-presets');

    const m = String(Math.floor(pomoSec / 60)).padStart(2, '0');
    const s = String(pomoSec % 60).padStart(2, '0');
    if (dispBtn && !editingTimer) {
      dispBtn.textContent = `${m}:${s}`;
    }
    if (toggleBtn) {
      toggleBtn.textContent = pomoRunning ? 'Пауза' : 'Старт';
      toggleBtn.classList.toggle('is-running', pomoRunning);
    }

    stageEl.querySelectorAll('.zen-mode-btn').forEach((btn) => {
      const isAct = btn.dataset.mode === timerMode;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });

    if (presetsEl) {
      const list = timerMode === 'break' ? BREAK_PRESETS : FOCUS_PRESETS;
      const activeMin = getActiveDurationMin();
      presetsEl.innerHTML = list.map((mins) => {
        const isAct = activeMin === mins;
        return `<button type="button" class="zen-preset-btn${isAct ? ' active' : ''}" data-min="${mins}" aria-pressed="${isAct ? 'true' : 'false'}">${mins}м</button>`;
      }).join('');
      presetsEl.querySelectorAll('.zen-preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mins = Number(btn.dataset.min);
          if (!Number.isFinite(mins)) return;
          stopPomoInterval();
          if (timerMode === 'break') breakMin = mins;
          else focusMin = mins;
          pomoSec = mins * 60;
          saveTimerPrefs();
          renderTimer();
          pulseTimerDisplay();
        });
      });
    }
  }

  function startInlineTimerEdit() {
    if (!stageEl || editingTimer) return;
    const slot = stageEl.querySelector('.zen-pomo-slot');
    if (!slot) return;
    editingTimer = true;
    const currentMins = Math.max(1, Math.min(180, Math.round(pomoSec / 60) || getActiveDurationMin()));

    const inp = document.createElement('input');
    inp.type = 'number';
    inp.className = 'zen-pomo-edit';
    inp.min = '1';
    inp.max = '180';
    inp.inputMode = 'numeric';
    inp.value = String(currentMins);
    inp.setAttribute('aria-label', 'Минуты таймера');

    const dispBtn = slot.querySelector('.zen-pomo-disp');
    dispBtn.hidden = true;
    slot.appendChild(inp);
    inp.focus();
    inp.select();

    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      editingTimer = false;
      const raw = Math.floor(Number(inp.value));
      inp.remove();
      dispBtn.hidden = false;
      if (commit && Number.isFinite(raw) && raw >= 1 && raw <= 180) {
        stopPomoInterval();
        if (timerMode === 'break') breakMin = raw;
        else focusMin = raw;
        pomoSec = raw * 60;
        saveTimerPrefs();
        renderTimer();
        notifyBlockerTimer();
        pulseTimerDisplay();
      } else {
        renderTimer();
      }
    };

    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
  }

  function renderTasks(animateTaskId = null) {
    if (!stageEl) return;
    const listEl = stageEl.querySelector('.zen-task-list');
    const progEl = stageEl.querySelector('.zen-task-prog');
    const clearBtn = stageEl.querySelector('.zen-task-clear');
    if (!listEl) return;

    const total = tasks.length;
    const doneCount = tasks.filter((t) => t.done).length;
    if (progEl) {
      progEl.textContent = total ? `${doneCount}/${total}` : '';
      progEl.hidden = !total;
    }
    if (clearBtn) {
      clearBtn.hidden = doneCount === 0;
    }

    if (!total) {
      listEl.innerHTML = '<div class="zen-task-empty">Добавь 1–3 задачи на эту сессию</div>';
      return;
    }

    listEl.innerHTML = tasks.map((t) => {
      const entering = animateTaskId && t.id === animateTaskId ? ' is-entering' : '';
      return `<div class="zen-task-item${t.done ? ' done' : ''}${t.focused ? ' is-focused' : ''}${entering}" data-tid="${esc(t.id)}">
        <button type="button" class="zen-task-check${t.done ? ' done' : ''}" aria-label="${t.done ? 'Вернуть задачу' : 'Отметить выполненной'}">${t.done ? CHECK_SVG : ''}</button>
        <button type="button" class="zen-task-body" title="${t.focused ? 'Снять фокус' : 'Пометить как текущую «В фокусе»'}">
          <span class="zen-task-text">${esc(t.text)}</span>
          ${t.focused && !t.done ? '<span class="zen-focus-tag">В фокусе</span>' : ''}
        </button>
        <div class="zen-task-actions">
          <button type="button" class="zen-task-act zen-task-focus-btn${t.focused ? ' active' : ''}" title="${t.focused ? 'Снять фокус' : 'В фокусе'}" aria-label="В фокусе">${TARGET_SVG}</button>
          <button type="button" class="zen-task-act zen-task-del" title="Удалить задачу" aria-label="Удалить задачу">${DEL_SVG}</button>
        </div>
      </div>`;
    }).join('');

    listEl.querySelectorAll('.zen-task-item').forEach((row) => {
      const tid = row.dataset.tid;
      const toggleDone = () => {
        const task = tasks.find((x) => x.id === tid);
        if (!task) return;
        task.done = !task.done;
        if (task.done && task.focused) task.focused = false;
        saveTasksToState();
        renderTasks();
      };
      const toggleFocus = () => {
        const task = tasks.find((x) => x.id === tid);
        if (!task) return;
        const nextFocused = !task.focused;
        tasks.forEach((x) => { x.focused = false; });
        if (nextFocused) {
          task.focused = true;
          if (task.done) task.done = false;
        }
        saveTasksToState();
        renderTasks();
      };
      const removeTask = () => {
        row.classList.add('is-leaving');
        setTimeout(() => {
          tasks = tasks.filter((x) => x.id !== tid);
          saveTasksToState();
          renderTasks();
        }, 130);
      };

      row.querySelector('.zen-task-check')?.addEventListener('click', toggleDone);
      row.querySelector('.zen-task-body')?.addEventListener('click', toggleFocus);
      row.querySelector('.zen-task-focus-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleFocus(); });
      row.querySelector('.zen-task-del')?.addEventListener('click', (e) => { e.stopPropagation(); removeTask(); });
    });

    if (animateTaskId) {
      const newRow = listEl.querySelector(`.zen-task-item[data-tid="${animateTaskId}"]`);
      newRow?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  function ensureStage() {
    if (stageEl) return stageEl;
    const el = document.createElement('section');
    el.className = 'zen-stage';
    el.setAttribute('aria-label', 'Режим фокуса');
    const cmdkLbl = api.getHotkeyLabel ? (api.getHotkeyLabel('commandPalette') || '') : 'Ctrl+K';
    const focusLbl = api.getHotkeyLabel ? (api.getHotkeyLabel('focusMode') || '') : 'F';
    el.innerHTML = `
      <div class="zen-top-bar">
        <button type="button" class="zen-pill-btn zen-cmdk">Команды${cmdkLbl ? ` <kbd>${cmdkLbl}</kbd>` : ''}</button>
        <button type="button" class="zen-pill-btn zen-exit">Вернуться к доске${focusLbl ? ` <kbd>${focusLbl}</kbd>` : ''}</button>
      </div>
      <div class="zen-center">
        <div class="zen-greeting"></div>
        <div class="zen-clock-time">00:00</div>
        <div class="zen-date"></div>

        <div class="zen-goal-box">
          <div class="zen-goal-head">
            <span class="zen-goal-lbl">Задачи сессии</span>
            <div class="zen-goal-meta">
              <span class="zen-task-prog" hidden></span>
              <button type="button" class="zen-task-clear" hidden>Очистить выполненные</button>
            </div>
          </div>
          <div class="zen-task-list" role="list"></div>
          <div class="zen-task-add-row">
            <span class="zen-task-add-ico">${PLUS_SVG}</span>
            <input type="text" class="zen-task-input" placeholder="Добавить задачу и нажать Enter…" maxlength="140" autocomplete="off">
          </div>
        </div>

        <div class="zen-dock-wrap">
          <div class="zen-dock-top">
            <div class="zen-mode-seg" role="group" aria-label="Режим таймера">
              <button type="button" class="zen-mode-btn active" data-mode="focus" aria-pressed="true">Фокус</button>
              <button type="button" class="zen-mode-btn" data-mode="break" aria-pressed="false">Перерыв</button>
            </div>
            <div class="zen-presets" role="group" aria-label="Быстрые пресеты"></div>
          </div>
          <div class="zen-dock">
            <div class="zen-pomo-slot">
              <button type="button" class="zen-pomo-disp" title="Нажми, чтобы задать минуты">25:00</button>
            </div>
            <button type="button" class="zen-dock-btn primary zen-pomo-toggle">Старт</button>
            <button type="button" class="zen-dock-btn zen-pomo-reset">Сброс</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(el);
    stageEl = el;
    siteBlocker.mount(el.querySelector('.zen-center'));

    el.querySelector('.zen-exit').addEventListener('click', () => setActive(false));
    el.querySelector('.zen-cmdk').addEventListener('click', () => api.openCommandPalette());

    // Add task on Enter
    const taskInp = el.querySelector('.zen-task-input');
    const addTaskFromInput = () => {
      const text = taskInp.value.trim();
      if (!text) return;
      const hasFocused = tasks.some((t) => t.focused && !t.done);
      const item = {
        id: makeTaskId(),
        text: text.slice(0, 140),
        done: false,
        focused: !hasFocused,
      };
      tasks.push(item);
      taskInp.value = '';
      saveTasksToState();
      renderTasks(item.id);
    };
    taskInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addTaskFromInput();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        taskInp.blur();
      }
    });

    el.querySelector('.zen-task-clear').addEventListener('click', () => {
      tasks = tasks.filter((t) => !t.done);
      saveTasksToState();
      renderTasks();
    });

    // Timer mode switch (Focus / Break)
    el.querySelectorAll('.zen-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.mode;
        if (nextMode === timerMode) return;
        stopPomoInterval();
        timerMode = nextMode;
        pomoSec = getActiveDurationMin() * 60;
        saveTimerPrefs();
        renderTimer();
        pulseTimerDisplay();
      });
    });

    // Click timer digits to edit minutes inline
    el.querySelector('.zen-pomo-disp').addEventListener('click', () => {
      startInlineTimerEdit();
    });

    // Start / Pause
    el.querySelector('.zen-pomo-toggle').addEventListener('click', () => {
      if (pomoRunning) {
        if (pomoEndAt > 0) pomoSec = Math.max(0, Math.ceil((pomoEndAt - Date.now()) / 1000));
        stopPomoInterval();
      } else {
        if (pomoSec <= 0) pomoSec = getActiveDurationMin() * 60;
        pomoRunning = true;
        pomoEndAt = Date.now() + pomoSec * 1000;
        startPomoInterval();
      }
      renderTimer();
      notifyBlockerTimer();
    });

    // Reset
    el.querySelector('.zen-pomo-reset').addEventListener('click', () => {
      stopPomoInterval();
      pomoSec = getActiveDurationMin() * 60;
      renderTimer();
      notifyBlockerTimer();
      pulseTimerDisplay();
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

  const onZenVisChange = () => {
    if (!active) return;
    if (document.hidden) {
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
      if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
    } else {
      updateClock();
      if (tickTimer) clearInterval(tickTimer);
      tickTimer = setInterval(updateClock, 5000);
      if (pomoRunning) {
        pomoSec = pomoEndAt > 0 ? Math.max(0, Math.ceil((pomoEndAt - Date.now()) / 1000)) : pomoSec;
        if (pomoSec <= 0) {
          stopPomoInterval();
          renderTimer();
          notifyBlockerTimer();
          playSoftChime();
          api.toast(timerMode === 'break' ? 'Перерыв завершён' : 'Фокус-сессия завершена');
        } else {
          renderTimer();
          startPomoInterval();
        }
      }
    }
  };

  function setActive(next) {
    const val = Boolean(next);
    if (val === active) return;
    active = val;
    if (active) {
      ensureStage();
      loadTimerPrefs();
      loadTasksFromState();
      renderTimer();
      renderTasks();
      updateClock();
      siteBlocker.sync();
      document.body.classList.add('is-zen');
      document.addEventListener('visibilitychange', onZenVisChange);
      if (tickTimer) clearInterval(tickTimer);
      if (!document.hidden) tickTimer = setInterval(updateClock, 5000);
    } else {
      document.body.classList.remove('is-zen');
      document.removeEventListener('visibilitychange', onZenVisChange);
      if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
      if (pomoInterval) { clearInterval(pomoInterval); pomoInterval = null; }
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
