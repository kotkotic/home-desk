// =========================================================================
// Home Desk v6.5.0 — Unified Hotkey Manager & Key Matching Engine
// Single source of truth for action catalog, physical-key matching (RU/EN),
// conflict detection, typing-context guard, and human-readable formatting.
// =========================================================================

export const HOTKEY_ACTIONS = [
  { id: 'commandPalette', label: 'Командная палитра', defaultCombo: 'Mod+KeyK' },
  { id: 'focusMode',      label: 'Режим фокуса', defaultCombo: 'KeyF' },
  { id: 'autoTidy',       label: 'Авто-выравнивание сетки', defaultCombo: 'KeyT' },
  { id: 'addWidget',      label: 'Добавить виджет', defaultCombo: 'KeyN' },
  { id: 'editGrid',       label: 'Режим правки сетки', defaultCombo: 'KeyE' },
  { id: 'focusSearch',    label: 'Фокус на поиске', defaultCombo: 'Slash' },
  { id: 'prevPage',       label: 'Предыдущая страница', defaultCombo: 'BracketLeft' },
  { id: 'nextPage',       label: 'Следующая страница', defaultCombo: 'BracketRight' },
  { id: 'undo',           label: 'Отменить действие', defaultCombo: 'Mod+KeyZ' },
  { id: 'redo',           label: 'Повторить действие', defaultCombo: 'Mod+KeyY' },
  { id: 'shortcutsHelp',  label: 'Шпаргалка клавиш', defaultCombo: 'Shift+Slash' },
];

export const DEFAULT_HOTKEYS = Object.freeze(
  Object.fromEntries(HOTKEY_ACTIONS.map((a) => [a.id, a.defaultCombo])),
);

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

const MODIFIER_CODES = new Set([
  'ControlLeft', 'ControlRight',
  'MetaLeft', 'MetaRight',
  'AltLeft', 'AltRight',
  'ShiftLeft', 'ShiftRight',
  'OSLeft', 'OSRight',
]);

const CODE_LABELS = {
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Del',
  Insert: 'Ins',
  Home: 'Home',
  End: 'End',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

const VALID_MAIN_CODES = new Set([
  ...Object.keys(CODE_LABELS),
  ...Array.from({ length: 26 }, (_, i) => `Key${String.fromCharCode(65 + i)}`),
  ...Array.from({ length: 10 }, (_, i) => `Digit${i}`),
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
]);

/**
 * Checks whether the user is currently typing in any editable element,
 * including input, textarea, select, contenteditable (any truthy form),
 * ARIA textbox, or Shadow DOM active element.
 */
export function isTypingTarget(target) {
  const checkNode = (node) => {
    if (!node || node.nodeType !== 1) return false;
    const tag = node.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (node.isContentEditable) return true;
    if (node.closest && node.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')) {
      return true;
    }
    return false;
  };
  if (checkNode(target)) return true;
  if (typeof document !== 'undefined') {
    let active = document.activeElement;
    while (active) {
      if (checkNode(active)) return true;
      active = active.shadowRoot?.activeElement || null;
    }
  }
  return false;
}

/**
 * Normalizes a persisted hotkeys object against HOTKEY_ACTIONS.
 * Preserves explicit empty string "" (cleared binding).
 */
export function normalizeHotkeys(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const act of HOTKEY_ACTIONS) {
    if (Object.prototype.hasOwnProperty.call(src, act.id)) {
      const val = typeof src[act.id] === 'string' ? normalizeComboString(src[act.id]) : null;
      out[act.id] = val !== null ? val : act.defaultCombo;
    } else {
      out[act.id] = act.defaultCombo;
    }
  }
  return out;
}

/**
 * Normalizes a combo string like "Mod+Shift+KeyK" or "".
 * Returns "" for empty, canonical string for valid combo, or null for invalid.
 */
export function normalizeComboString(raw) {
  if (raw === '') return '';
  if (typeof raw !== 'string') return null;
  const parts = raw.split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return '';
  let mod = false;
  let alt = false;
  let shift = false;
  let main = '';
  for (const p of parts) {
    const low = p.toLowerCase();
    if (low === 'mod' || low === 'ctrl' || low === 'control' || low === 'cmd' || low === 'meta' || low === 'command') {
      mod = true;
    } else if (low === 'alt' || low === 'option') {
      alt = true;
    } else if (low === 'shift') {
      shift = true;
    } else {
      main = p;
    }
  }
  if (!main || !VALID_MAIN_CODES.has(main)) return null;
  const out = [];
  if (mod) out.push('Mod');
  if (alt) out.push('Alt');
  if (shift) out.push('Shift');
  out.push(main);
  return out.join('+');
}

/**
 * Converts a Chrome shortcut label (e.g. "Alt+T", "Ctrl+Shift+K") into canonical combo string
 * for cross-checking conflicts with the Chrome global command.
 */
export function chromeShortcutToCombo(label) {
  if (!label || typeof label !== 'string') return '';
  const parts = label.split('+').map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return '';
  const mapped = parts.map((p) => {
    const up = p.toUpperCase();
    if (up === 'CTRL' || up === 'COMMAND' || up === 'CMD' || up === 'MACCTRL') return 'Mod';
    if (up === 'ALT' || up === 'OPTION') return 'Alt';
    if (up === 'SHIFT') return 'Shift';
    if (/^[A-Z]$/.test(up)) return `Key${up}`;
    if (/^[0-9]$/.test(up)) return `Digit${up}`;
    if (/^F([1-9]|1[0-2])$/.test(up)) return up;
    if (up === 'SPACE') return 'Space';
    if (up === 'UP') return 'ArrowUp';
    if (up === 'DOWN') return 'ArrowDown';
    if (up === 'LEFT') return 'ArrowLeft';
    if (up === 'RIGHT') return 'ArrowRight';
    return p;
  });
  return normalizeComboString(mapped.join('+')) || '';
}

/**
 * Extracts a canonical combo string from a KeyboardEvent during press-to-record.
 * Returns:
 *   - null if only a modifier key was pressed (keep waiting)
 *   - 'CANCEL' if Escape was pressed without modifiers
 *   - canonical combo string (e.g. "Mod+KeyK") if valid
 *   - 'INVALID' if unsupported key
 */
export function comboFromKeyEvent(e) {
  if (!e) return 'INVALID';
  const code = e.code || '';
  if (MODIFIER_CODES.has(code)) return null;
  const mod = Boolean(e.ctrlKey || e.metaKey);
  const alt = Boolean(e.altKey);
  const shift = Boolean(e.shiftKey);
  if (code === 'Escape' && !mod && !alt && !shift) return 'CANCEL';
  if (!VALID_MAIN_CODES.has(code)) return 'INVALID';
  const parts = [];
  if (mod) parts.push('Mod');
  if (alt) parts.push('Alt');
  if (shift) parts.push('Shift');
  parts.push(code);
  return parts.join('+');
}

/**
 * Tests whether a KeyboardEvent matches a canonical combo string.
 * Works identically across English and Russian keyboard layouts via e.code.
 */
export function matchesCombo(e, combo) {
  if (!e || !combo) return false;
  const parts = combo.split('+');
  const main = parts[parts.length - 1];
  const wantMod = parts.includes('Mod');
  const wantAlt = parts.includes('Alt');
  const wantShift = parts.includes('Shift');

  const hasMod = Boolean(e.ctrlKey || e.metaKey);
  const hasAlt = Boolean(e.altKey);
  const hasShift = Boolean(e.shiftKey);

  // Special ergonomic case for default "?" (Shift+Slash):
  // On Russian Windows layout, "?" is Shift+Digit7, so match e.key === '?' too.
  if (combo === 'Shift+Slash' && !hasMod && !hasAlt && e.key === '?') {
    return true;
  }

  return hasMod === wantMod && hasAlt === wantAlt && hasShift === wantShift && e.code === main;
}

/**
 * Formats a canonical combo string into a clean UI badge label.
 */
export function formatCombo(combo) {
  if (!combo) return '';
  if (combo === 'Shift+Slash') return '?';
  const parts = combo.split('+');
  const out = parts.map((p) => {
    if (p === 'Mod') return IS_MAC ? '⌘' : 'Ctrl';
    if (p === 'Alt') return IS_MAC ? '⌥' : 'Alt';
    if (p === 'Shift') return IS_MAC ? '⇧' : 'Shift';
    if (p.startsWith('Key')) return p.slice(3);
    if (p.startsWith('Digit')) return p.slice(5);
    return CODE_LABELS[p] || p;
  });
  return IS_MAC ? out.join('') : out.join('+');
}

/**
 * Checks whether a combo conflicts with any other action or the Chrome global shortcut.
 * Returns null if free, or { type: 'action' | 'chrome', id, label }.
 */
export function findHotkeyConflict(combo, targetActionId, hotkeysMap, chromeShortcutLabel = '') {
  if (!combo) return null;
  for (const act of HOTKEY_ACTIONS) {
    if (act.id === targetActionId) continue;
    if (hotkeysMap[act.id] === combo) {
      return { type: 'action', id: act.id, label: act.label };
    }
  }
  const chromeCombo = chromeShortcutToCombo(chromeShortcutLabel);
  if (chromeCombo && chromeCombo === combo) {
    return { type: 'chrome', id: 'chrome-launcher', label: 'Быстрый поиск поверх сайтов' };
  }
  return null;
}

/**
 * Checks if any hotkey differs from DEFAULT_HOTKEYS.
 */
export function hasCustomHotkeys(hotkeysMap) {
  if (!hotkeysMap) return false;
  return HOTKEY_ACTIONS.some((act) => (hotkeysMap[act.id] ?? act.defaultCombo) !== act.defaultCombo);
}

// =========================================================================
// Global Overlays Hotkeys (Work on websites + New Tab)
// =========================================================================

export const GLOBAL_HOTKEY_ACTIONS = [
  { id: 'launcher',   label: 'Быстрый поиск и конвертер',  defaultCombo: 'Alt+KeyT', sub: 'Лаунчер поверх сайтов' },
  { id: 'clipboard',  label: 'История буфера обмена',      defaultCombo: 'Alt+KeyV', sub: 'Ссылки, фрагменты и фото' },
  { id: 'note',       label: 'Быстрая плавающая заметка',  defaultCombo: 'Alt+KeyN', sub: 'Заметка поверх сайтов' },
  { id: 'boosts',     label: 'Настройки сайта (Boosts)',   defaultCombo: 'Alt+KeyB', sub: 'Smart Dark, Zapper и шрифт' },
  { id: 'reader',     label: 'Режим чтения (Reader Mode)', defaultCombo: 'Alt+KeyR', sub: 'Очистка статьи без рекламы' },
  { id: 'screenshot', label: 'Pin Screenshot',             defaultCombo: 'Alt+KeyS', sub: 'Обрезка и пин поверх окон' },
  { id: 'pip',        label: 'Откреплённое видео (PiP)',   defaultCombo: 'Alt+KeyP', sub: 'Отдельное окно вне браузера' },
  { id: 'vinyl',      label: 'Виниловый плеер',           defaultCombo: 'Alt+KeyM', sub: 'Показать или скрыть пластинку' },
];

export const DEFAULT_GLOBAL_HOTKEYS = Object.freeze(
  Object.fromEntries(GLOBAL_HOTKEY_ACTIONS.map((a) => [a.id, a.defaultCombo])),
);

export function normalizeGlobalHotkeys(raw) {
  const out = { ...DEFAULT_GLOBAL_HOTKEYS };
  if (!raw || typeof raw !== 'object') return out;
  for (const act of GLOBAL_HOTKEY_ACTIONS) {
    if (Object.prototype.hasOwnProperty.call(raw, act.id)) {
      const norm = normalizeComboString(raw[act.id]);
      if (norm !== null) out[act.id] = norm;
    }
  }
  return out;
}

export function findGlobalHotkeyConflict(combo, targetActionId, globalHotkeysMap, boardHotkeysMap = null) {
  if (!combo) return null;
  for (const act of GLOBAL_HOTKEY_ACTIONS) {
    if (act.id === targetActionId) continue;
    if (globalHotkeysMap && globalHotkeysMap[act.id] === combo) {
      return { type: 'global', id: act.id, label: act.label };
    }
  }
  if (boardHotkeysMap && typeof boardHotkeysMap === 'object') {
    for (const act of HOTKEY_ACTIONS) {
      if (boardHotkeysMap[act.id] === combo) {
        return { type: 'action', id: act.id, label: `${act.label} (доска)` };
      }
    }
  }
  return null;
}

export function hasCustomGlobalHotkeys(globalHotkeysMap) {
  if (!globalHotkeysMap) return false;
  return GLOBAL_HOTKEY_ACTIONS.some((act) => (globalHotkeysMap[act.id] ?? act.defaultCombo) !== act.defaultCombo);
}
