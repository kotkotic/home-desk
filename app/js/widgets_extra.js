// Rich interactive widgets: Weather (Open-Meteo + Glass City Modal + hover expand), Color Picker,
// Calendar + Countdown, Habit Tracker, Breathing Techniques (custom glass select), Market Ticker, Nothing Ping-Pong.
import { BREATHING_TECHNIQUES, MARKET_CATALOG, DEFAULT_MARKET_PINNED } from './presets.js';
import { uid } from './model.js';
import { createGlassSelect } from './ui_kit.js';
import { playSoftChime } from './widgets_gridpeek.js';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// =========================================================================
// 1. WEATHER (Open-Meteo live API + Premium Glass City Modal + hover-expand)
// =========================================================================
export const POPULAR_CITIES = [
  { name: 'Москва', admin1: 'Москва', country: 'Россия', latitude: 55.7558, longitude: 37.6173, timezone: 'Europe/Moscow' },
  { name: 'Санкт-Петербург', admin1: 'Санкт-Петербург', country: 'Россия', latitude: 59.9343, longitude: 30.3351, timezone: 'Europe/Moscow' },
  { name: 'New York', admin1: 'New York', country: 'USA', latitude: 40.7128, longitude: -74.0060, timezone: 'America/New_York' },
  { name: 'London', admin1: 'England', country: 'United Kingdom', latitude: 51.5072, longitude: -0.1276, timezone: 'Europe/London' },
  { name: 'Tokyo', admin1: 'Tokyo', country: 'Japan', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
  { name: 'Paris', admin1: 'Île-de-France', country: 'France', latitude: 48.8566, longitude: 2.3522, timezone: 'Europe/Paris' },
  { name: 'Berlin', admin1: 'Berlin', country: 'Germany', latitude: 52.5200, longitude: 13.4050, timezone: 'Europe/Berlin' },
  { name: 'Dubai', admin1: 'Dubai', country: 'UAE', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai' },
];

const GEO_CACHE = new Map();
const GEO_CACHE_TTL_MS = 10 * 60 * 1000;

/**
 * Shared Open-Meteo city geocoding helper (reused by Weather & World Clocks).
 * Returns normalized array of { name, admin1, country, latitude, longitude, timezone }.
 */
export async function searchCitiesGeo(query, { count = 8, language = 'ru', signal } = {}) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];
  const cacheKey = `${language}:${count}:${q.toLowerCase()}`;
  const cached = GEO_CACHE.get(cacheKey);
  if (cached && (Date.now() - cached.ts) < GEO_CACHE_TTL_MS) {
    return cached.results;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('offline');
  }
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${encodeURIComponent(count)}&language=${encodeURIComponent(language)}&format=json`;
  const res = await fetch(url, signal ? { signal } : undefined);
  if (!res.ok) throw new Error(`geo_http_${res.status}`);
  const data = await res.json();
  const raw = Array.isArray(data.results) ? data.results : [];
  const list = raw
    .filter((r) => r && r.name)
    .map((r) => ({
      name: String(r.name),
      admin1: r.admin1 ? String(r.admin1) : '',
      country: r.country ? String(r.country) : '',
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone ? String(r.timezone) : '',
    }));
  GEO_CACHE.set(cacheKey, { ts: Date.now(), results: list });
  if (GEO_CACHE.size > 60) {
    const firstKey = GEO_CACHE.keys().next().value;
    if (firstKey) GEO_CACHE.delete(firstKey);
  }
  return list;
}

const MAP_PIN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

function wmoMeta(code) {
  const c = Number(code);
  if (c === 0) return { text: 'Ясно', kind: 'sun' };
  if ([1, 2].includes(c)) return { text: 'Переменная облачность', kind: 'partly' };
  if (c === 3) return { text: 'Пасмурно', kind: 'cloud' };
  if ([45, 48].includes(c)) return { text: 'Туман', kind: 'fog' };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(c)) return { text: 'Дождь', kind: 'rain' };
  if ([71, 73, 75, 77, 85, 86].includes(c)) return { text: 'Снег', kind: 'snow' };
  if ([95, 96, 99].includes(c)) return { text: 'Гроза', kind: 'storm' };
  return { text: 'Облачно', kind: 'partly' };
}

function weatherSvg(kind) {
  if (kind === 'sun') {
    return `<svg class="w-svg w-sun" viewBox="0 0 64 64"><defs><radialGradient id="wsun" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fde047"/><stop offset="100%" stop-color="#f97316"/></radialGradient></defs><circle cx="32" cy="32" r="14" fill="url(#wsun)"/><g stroke="#fbbf24" stroke-width="3" stroke-linecap="round"><path d="M32 6v6M32 52v6M6 32h6M52 32h6M13.6 13.6l4.2 4.2M46.2 46.2l4.2 4.2M50.4 13.6l-4.2 4.2M17.8 46.2l-4.2 4.2"/></g></svg>`;
  }
  if (kind === 'rain') {
    return `<svg class="w-svg" viewBox="0 0 64 64"><path d="M46 36H20a10 10 0 1 1 2.2-19.8A13 13 0 0 1 47 21a8 8 0 0 1-1 15Z" fill="rgba(226,232,240,0.88)"/><g stroke="#38bdf8" stroke-width="3" stroke-linecap="round"><path d="M23 42l-3 10M33 42l-3 10M43 42l-3 10"/></g></svg>`;
  }
  if (kind === 'snow') {
    return `<svg class="w-svg" viewBox="0 0 64 64"><path d="M46 35H20a10 10 0 1 1 2.2-19.8A13 13 0 0 1 47 20a8 8 0 0 1-1 15Z" fill="rgba(226,232,240,0.9)"/><g fill="#bae6fd"><circle cx="22" cy="45" r="2.6"/><circle cx="33" cy="49" r="2.6"/><circle cx="43" cy="44" r="2.6"/></g></svg>`;
  }
  if (kind === 'storm') {
    return `<svg class="w-svg" viewBox="0 0 64 64"><path d="M46 34H20a10 10 0 1 1 2.2-19.8A13 13 0 0 1 47 19a8 8 0 0 1-1 15Z" fill="rgba(148,163,184,0.9)"/><path d="M35 34l-8 13h7l-3 11 12-15h-7l4-9Z" fill="#facc15"/></svg>`;
  }
  if (kind === 'cloud' || kind === 'fog') {
    return `<svg class="w-svg" viewBox="0 0 64 64"><path d="M48 42H18a11 11 0 1 1 2.4-21.7A14 14 0 0 1 47.2 25 9 9 0 0 1 48 42Z" fill="rgba(203,213,225,0.88)"/></svg>`;
  }
  return `<svg class="w-svg" viewBox="0 0 64 64"><circle cx="41" cy="22" r="10" fill="#fbbf24"/><path d="M44 44H18a10 10 0 1 1 2.2-19.8A13 13 0 0 1 45 29a7.5 7.5 0 0 1-1 15Z" fill="rgba(241,245,249,0.92)"/></svg>`;
}

export function renderWeather(item) {
  const c = item.cache || null;
  const city = item.city || 'Выбрать город';
  const temp = c ? `${Math.round(c.temp)}°` : (item.temp || '--°');
  const meta = c ? wmoMeta(c.code) : { text: item.city ? 'Обновление…' : 'Нажми на город', kind: 'partly' };
  const feels = c ? `${Math.round(c.feels)}°` : '--';
  const hum = c ? `${Math.round(c.humidity)}%` : '--';
  const wind = c ? `${Math.round(c.wind)} км/ч` : '--';
  const hiLo = c && c.max != null ? `${Math.round(c.max)}° / ${Math.round(c.min)}°` : '--';

  return `<div class="wx-shell" data-kind="${meta.kind}">
    <div class="wx-top">
      <button type="button" class="wx-city-btn" title="Сменить или добавить город">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
        <span>${esc(city)}</span>
      </button>
      <button type="button" class="wx-refresh" title="Обновить погоду" aria-label="Обновить погоду">↻</button>
    </div>
    <div class="wx-body-stage">
      <div class="wx-hero">
        <div class="wx-left">
          <div class="wx-temp">${esc(temp)}</div>
          <div class="wx-desc">${esc(meta.text)}</div>
        </div>
        <div class="wx-icon">${weatherSvg(meta.kind)}</div>
      </div>
      <div class="wx-drawer" aria-label="Подробности погоды">
        <div class="wx-stat"><span>Ощущается</span><b>${esc(feels)}</b></div>
        <div class="wx-stat"><span>Влажность</span><b>${esc(hum)}</b></div>
        <div class="wx-stat"><span>Ветер</span><b>${esc(wind)}</b></div>
        <div class="wx-stat"><span>Макс / Мин</span><b>${esc(hiLo)}</b></div>
      </div>
    </div>
  </div>`;
}

export function openCityPickerModal(item, ctx) {
  document.querySelector('.wx-city-modal-back')?.remove();
  const back = document.createElement('div');
  back.className = 'dialog-back wx-city-modal-back';
  const modal = document.createElement('div');
  modal.className = 'modal-picker city-picker';
  modal.innerHTML = `
    <div class="mp-head">
      <div class="mp-head-left">
        <div class="mp-head-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg></div>
        <div><h3>Выбор города</h3><p>Введи название или выбери популярный город</p></div>
      </div>
      <button type="button" class="mp-close">✕</button>
    </div>
    <div class="mp-search-wrap">
      <svg class="mp-search-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
      <input type="text" class="mp-search" placeholder="Например: New York, London, Tokyo..." value="${esc(item.city || '')}">
    </div>
    <div class="city-results"></div>`;
  back.appendChild(modal);
  document.body.appendChild(back);

  const input = modal.querySelector('.mp-search');
  const results = modal.querySelector('.city-results');
  const close = () => back.remove();

  const pickCity = (g) => {
    ctx.pushUndo();
    item.city = g.name;
    item.lat = g.latitude;
    item.lon = g.longitude;
    item.cache = null;
    item.updatedAt = 0;
    close();
    ctx.commit();
    ctx.toast(`Город: ${g.name}`);
  };

  const renderList = (list, label) => {
    results.innerHTML = `
      <div class="city-sec">${esc(label)}</div>
      <div class="city-grid">${list.map((g, i) => `
        <button type="button" class="city-card${g.name === item.city ? ' active' : ''}" data-i="${i}">
          <span class="city-pin">${MAP_PIN_SVG}</span>
          <span class="city-info"><b>${esc(g.name)}</b><small>${esc([g.admin1, g.country].filter(Boolean).join(', '))}</small></span>
        </button>`).join('')}</div>`;
    results.querySelectorAll('.city-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const g = list[+btn.dataset.i];
        if (g) pickCity(g);
      });
    });
  };

  renderList(POPULAR_CITIES, 'Популярные города');

  let timer = 0;
  let activeCtrl = null;
  const doSearch = async () => {
    const q = input.value.trim();
    if (activeCtrl) { activeCtrl.abort(); activeCtrl = null; }
    if (q.length < 2) { renderList(POPULAR_CITIES, 'Популярные города'); return; }
    results.innerHTML = '<div class="city-loading">Поиск городов…</div>';
    const ctrl = new AbortController();
    activeCtrl = ctrl;
    try {
      const list = await searchCitiesGeo(q, { count: 6, language: 'ru', signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      if (!list.length) {
        results.innerHTML = '<div class="city-loading">Ничего не найдено — попробуй другое написание</div>';
        return;
      }
      renderList(list, 'Результаты поиска');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      const filtered = POPULAR_CITIES.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()));
      if (filtered.length) renderList(filtered, 'Совпадения из списка');
      else {
        results.innerHTML = `<div class="city-grid"><button type="button" class="city-card" data-manual="1"><span class="city-pin">${MAP_PIN_SVG}</span><span class="city-info"><b>Сохранить «${esc(q)}»</b><small>Офлайн-режим</small></span></button></div>`;
        results.querySelector('[data-manual]')?.addEventListener('click', () => {
          ctx.pushUndo();
          item.city = q;
          close();
          ctx.commit();
        });
      }
    }
  };

  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(doSearch, 260); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); doSearch(); }
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  modal.querySelector('.mp-close').onclick = close;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
  input.focus();
  input.select();
}

async function fetchOpenMeteo(lat, lon) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('wx');
  const data = await res.json();
  const cur = data.current || {};
  const daily = data.daily || {};
  return {
    temp: cur.temperature_2m ?? 0,
    feels: cur.apparent_temperature ?? cur.temperature_2m ?? 0,
    humidity: cur.relative_humidity_2m ?? 0,
    wind: cur.wind_speed_10m ?? 0,
    code: cur.weather_code ?? 1,
    max: Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : null,
    min: Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[0] : null,
  };
}

export function attachWeather(card, item, ctx) {
  const shell = card.querySelector('.wx-shell');
  if (!shell) return;
  const cityBtn = shell.querySelector('.wx-city-btn');
  const refreshBtn = shell.querySelector('.wx-refresh');

  const loadWeather = async (force = false) => {
    if (item.lat == null || item.lon == null) return;
    const stale = !item.updatedAt || (Date.now() - item.updatedAt) > 20 * 60 * 1000;
    if (!force && !stale && item.cache) return;
    refreshBtn?.classList.add('spin');
    try {
      const c = await fetchOpenMeteo(item.lat, item.lon);
      item.cache = c;
      item.updatedAt = Date.now();
      ctx.saveOnly();
      const body = card.querySelector('.card-body');
      if (body) {
        body.innerHTML = renderWeather(item);
        attachWeather(card, item, ctx);
      }
    } catch (_) { /* offline graceful */ } finally {
      refreshBtn?.classList.remove('spin');
    }
  };

  cityBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    openCityPickerModal(item, ctx);
  });
  refreshBtn?.addEventListener('click', (e) => { e.stopPropagation(); loadWeather(true); });

  if (item.lat != null && item.lon != null) loadWeather(false);
}

// =========================================================================
// 2. COLOR PICKER (HSV + Alpha + Full Format Converter + Square Saved Grid)
// =========================================================================
const CP_FORMATS = ['HEX', 'RGB', 'RGBA', 'HSL', 'HSLA', 'HSV', 'OKLCH', 'CMYK'];

const CP_SVG = {
  eyedrop: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9M3 21v-3l9-9M15 6l3 3M14.5 3.5a2.12 2.12 0 0 1 3 3L15 9l-3-3 2.5-2.5Z"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></svg>',
};

function clamp01(v) { return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0)); }

function hexToHsv(hex) {
  const h = String(hex || '#5eead4').replace('#', '').trim();
  const norm = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(norm, 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let hue = 0;
  if (d) {
    if (max === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) hue = ((b - r) / d + 2) * 60;
    else hue = ((r - g) / d + 4) * 60;
  }
  const sat = max ? d / max : 0;
  return { h: ((hue % 360) + 360) % 360, s: sat, v: max };
}

function hsvToRgb(h, s, v) {
  const hh = ((h % 360) + 360) % 360;
  const c = v * s;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHex(r, g, b, alpha = 1) {
  const base = '#' + [r, g, b].map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  if (alpha < 0.999) {
    const aHex = Math.round(clamp01(alpha) * 255).toString(16).padStart(2, '0');
    return (base + aHex).toUpperCase();
  }
  return base.toUpperCase();
}

function rgbToHslParts(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
  }
  return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
}

function rgbToHsl(r, g, b) {
  const [h, s, l] = rgbToHslParts(r, g, b);
  return `hsl(${h}, ${s}%, ${l}%)`;
}

function rgbToHsla(r, g, b, aStr = '1') {
  const [h, s, l] = rgbToHslParts(r, g, b);
  return `hsla(${h}, ${s}%, ${l}%, ${aStr})`;
}

function rgbToOklch(r, g, b, alpha = 1) {
  const toLin = (u) => {
    const c = u / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const lr = toLin(r), lg = toLin(g), lb = toLin(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  const C = Math.sqrt(A * A + B * B);
  let H = Math.atan2(B, A) * (180 / Math.PI);
  if (H < 0) H += 360;
  const lStr = Math.max(0, Math.min(1, L)).toFixed(3);
  const cStr = C.toFixed(3);
  const hStr = C < 0.0005 ? '0' : H.toFixed(1);
  if (alpha < 0.999) return `oklch(${lStr} ${cStr} ${hStr} / ${Number(alpha.toFixed(2))})`;
  return `oklch(${lStr} ${cStr} ${hStr})`;
}

function rgbToCmyk(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 0.9999) return 'cmyk(0%, 0%, 0%, 100%)';
  const c = Math.round(((1 - rn - k) / (1 - k)) * 100);
  const m = Math.round(((1 - gn - k) / (1 - k)) * 100);
  const y = Math.round(((1 - bn - k) / (1 - k)) * 100);
  return `cmyk(${c}%, ${m}%, ${y}%, ${Math.round(k * 100)}%)`;
}

function formatAllColorStrings(hsv, alpha = 1) {
  const a = clamp01(alpha);
  const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const aStr = a >= 0.999 ? '1' : Number(a.toFixed(2)).toString();
  return {
    HEX: rgbToHex(r, g, b, a),
    RGB: `rgb(${r}, ${g}, ${b})`,
    RGBA: `rgba(${r}, ${g}, ${b}, ${aStr})`,
    HSL: rgbToHsl(r, g, b),
    HSLA: rgbToHsla(r, g, b, aStr),
    HSV: `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%)`,
    OKLCH: rgbToOklch(r, g, b, a),
    CMYK: rgbToCmyk(r, g, b),
  };
}

function parseColorInput(raw) {
  const s = String(raw || '').trim();
  const hexMatch = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hexMatch) {
    let h = hexMatch[1];
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const base = '#' + h.slice(0, 6);
    const alpha = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    return { hsv: hexToHsv(base), alpha };
  }
  const rgbMatch = s.match(/^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/i);
  if (rgbMatch) {
    const r = Math.min(255, +rgbMatch[1]);
    const g = Math.min(255, +rgbMatch[2]);
    const b = Math.min(255, +rgbMatch[3]);
    let alpha = 1;
    if (rgbMatch[4] != null) {
      alpha = rgbMatch[4].endsWith('%') ? parseFloat(rgbMatch[4]) / 100 : parseFloat(rgbMatch[4]);
    }
    return { hsv: hexToHsv(rgbToHex(r, g, b)), alpha: clamp01(alpha) };
  }
  return null;
}

export function renderColorPicker(item) {
  const hex = /^#[0-9a-f]{6}$/i.test(item.hex || '') ? item.hex : '#5eead4';
  const alpha = item.alpha != null ? clamp01(Number(item.alpha)) : 1;
  const hsv = hexToHsv(hex);
  const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const formats = formatAllColorStrings(hsv, alpha);
  const activeFmt = CP_FORMATS.includes(item.activeFormat) ? item.activeFormat : 'HEX';
  const saved = Array.isArray(item.saved) ? item.saved : [];
  const rgbaCss = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
  const editingIdx = Number.isInteger(item._editingSavedIdx) && item._editingSavedIdx >= 0 && item._editingSavedIdx < saved.length
    ? item._editingSavedIdx
    : -1;

  const fmtTabs = CP_FORMATS.map((f) => (
    `<button type="button" role="tab" aria-selected="${activeFmt === f ? 'true' : 'false'}" class="cp-fmt-tab${activeFmt === f ? ' active' : ''}" data-fmt="${f}">${f}</button>`
  )).join('');

  const savedGrid = saved.length
    ? saved.map((c, i) => `
      <button type="button" class="cp-sq-tile${c.toLowerCase() === hex.toLowerCase() ? ' active' : ''}" data-c="${esc(c)}" data-i="${i}" style="--sw:${esc(c)}" title="${esc(c.toUpperCase())} — ЛКМ выбрать, ПКМ меню" aria-label="Цвет ${esc(c.toUpperCase())}"></button>
    `).join('')
    : '<div class="cp-saved-empty">Пока нет сохранённых цветов — нажми «+», чтобы добавить текущий</div>';

  return `<div class="cp-wrap" style="--cp-cur:${esc(hex)};--cp-rgba:${rgbaCss}">
    <div class="cp-head">
      <div class="cp-preview-pill">
        <span class="cp-dot-wrap"><span class="cp-dot"></span></span>
        <input type="text" class="cp-hex-input" value="${esc(formats.HEX)}" spellcheck="false" aria-label="Цвет в HEX или RGB" title="Введи HEX или RGB и нажми Enter">
      </div>
      <div class="cp-head-actions">
        <button type="button" class="cp-icon-btn cp-eyedrop" title="Пипетка с экрана" aria-label="Пипетка с экрана">${CP_SVG.eyedrop}</button>
        <button type="button" class="cp-icon-btn cp-saved-toggle" title="Сохранённые цвета (${saved.length})" aria-label="Сохранённые цвета (${saved.length})" aria-expanded="false">
          ${CP_SVG.bookmark}
          <span class="cp-saved-count">${saved.length}</span>
        </button>
        <button type="button" class="cp-icon-btn cp-save${editingIdx >= 0 ? ' cp-save-editing' : ''}" title="${editingIdx >= 0 ? 'Сохранить изменения выбранного цвета' : 'Сохранить цвет в сетку'}" aria-label="${editingIdx >= 0 ? 'Обновить цвет' : 'Сохранить цвет'}">${editingIdx >= 0 ? CP_SVG.check : CP_SVG.plus}</button>
      </div>
    </div>

    <div class="cp-sv-area" style="--cp-hue:${hsv.h.toFixed(1)}">
      <div class="cp-sv-white"></div>
      <div class="cp-sv-black"></div>
      <div class="cp-sv-thumb" style="left:${(hsv.s * 100).toFixed(1)}%;top:${((1 - hsv.v) * 100).toFixed(1)}%"></div>
    </div>

    <div class="cp-sliders">
      <div class="cp-slider-row">
        <span class="cp-slider-lbl">H</span>
        <input type="range" class="cp-hue" min="0" max="359" value="${Math.round(hsv.h)}" aria-label="Оттенок">
      </div>
      <div class="cp-slider-row">
        <span class="cp-slider-lbl">A</span>
        <div class="cp-alpha-track">
          <input type="range" class="cp-alpha" min="0" max="100" value="${Math.round(alpha * 100)}" aria-label="Прозрачность">
        </div>
        <span class="cp-alpha-val">${Math.round(alpha * 100)}%</span>
      </div>
    </div>

    <div class="cp-converter">
      <div class="cp-fmt-tabs" role="tablist" aria-label="Формат цвета">${fmtTabs}</div>
      <button type="button" class="cp-fmt-single" data-copy-fmt="${activeFmt}" data-copy="${esc(formats[activeFmt])}" title="Нажми, чтобы скопировать ${activeFmt}">
        <code class="cp-fmt-single-val">${esc(formats[activeFmt])}</code>
        <span class="cp-copy-badge" aria-live="polite">
          <span class="cp-copy-ico">${CP_SVG.copy}</span>
          <span class="cp-copy-done">${CP_SVG.check}<span>Скопировано</span></span>
        </span>
      </button>
    </div>

    <div class="cp-saved-popover" hidden>
      <div class="cp-saved-pop-head">
        <span class="cp-saved-pop-title">Сохранённые <b>${saved.length}</b></span>
        <div class="cp-saved-pop-acts">
          <button type="button" class="cp-pop-btn cp-pop-add" title="Сохранить текущий цвет">${CP_SVG.plus}</button>
          <button type="button" class="cp-pop-btn cp-pop-close" title="Закрыть">${CP_SVG.close}</button>
        </div>
      </div>
      <div class="cp-saved-grid">${savedGrid}</div>
      <div class="cp-saved-pop-foot">
        <span class="cp-saved-hover-hex">${esc(hex.toUpperCase())}</span>
        <span class="cp-saved-hint">ЛКМ — выбрать · ПКМ — меню</span>
      </div>
    </div>

    <div class="cp-swatch-ctx" hidden role="menu" aria-label="Действия с цветом"></div>
  </div>`;
}

export function attachColorPicker(card, item, ctx) {
  const wrap = card.querySelector('.cp-wrap');
  if (!wrap) return;
  let hsv = hexToHsv(item.hex || '#5eead4');
  let alpha = item.alpha != null ? clamp01(Number(item.alpha)) : 1;
  let activeFmt = CP_FORMATS.includes(item.activeFormat) ? item.activeFormat : 'HEX';
  let copyTimer = null;

  const svArea = wrap.querySelector('.cp-sv-area');
  const thumb = wrap.querySelector('.cp-sv-thumb');
  const hueInp = wrap.querySelector('.cp-hue');
  const alphaInp = wrap.querySelector('.cp-alpha');
  const alphaVal = wrap.querySelector('.cp-alpha-val');
  const hexInp = wrap.querySelector('.cp-hex-input');
  const savedPop = wrap.querySelector('.cp-saved-popover');
  const savedToggle = wrap.querySelector('.cp-saved-toggle');
  const hoverHexEl = wrap.querySelector('.cp-saved-hover-hex');
  const singleBtn = wrap.querySelector('.cp-fmt-single');
  const singleVal = wrap.querySelector('.cp-fmt-single-val');
  const swatchCtx = wrap.querySelector('.cp-swatch-ctx');

  const rerender = () => {
    if (ctx.rerenderCard) { ctx.rerenderCard(item); return; }
    const body = card.querySelector('.card-body');
    if (body) {
      body.innerHTML = renderColorPicker(item);
      attachColorPicker(card, item, ctx);
    }
  };

  const triggerSavedPulse = () => {
    requestAnimationFrame(() => {
      const btn = card.querySelector('.cp-saved-toggle');
      if (!btn) return;
      btn.classList.remove('cp-pulse');
      void btn.offsetWidth;
      btn.classList.add('cp-pulse');
      const clear = () => btn.classList.remove('cp-pulse');
      btn.addEventListener('animationend', clear, { once: true });
      setTimeout(clear, 700);
    });
  };

  const copyCurrentFormat = () => {
    const formats = formatAllColorStrings(hsv, alpha);
    const text = formats[activeFmt] || formats.HEX;
    navigator.clipboard?.writeText(text).then(() => {
      if (singleBtn) {
        singleBtn.classList.add('copied');
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          singleBtn.classList.remove('copied');
        }, 1250);
      }
    }).catch(() => {});
  };

  const syncUi = (save = false) => {
    const [r, g, b] = hsvToRgb(hsv.h, hsv.s, hsv.v);
    const hex6 = rgbToHex(r, g, b, 1);
    const formats = formatAllColorStrings(hsv, alpha);
    item.hex = hex6.toLowerCase();
    item.alpha = Number(alpha.toFixed(2));

    card.style.setProperty('--wg-glow', hex6);
    wrap.style.setProperty('--cp-cur', hex6);
    wrap.style.setProperty('--cp-rgba', `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`);
    svArea?.style.setProperty('--cp-hue', hsv.h.toFixed(1));
    if (thumb) {
      thumb.style.left = `${(hsv.s * 100).toFixed(1)}%`;
      thumb.style.top = `${((1 - hsv.v) * 100).toFixed(1)}%`;
    }
    if (hexInp && document.activeElement !== hexInp) hexInp.value = formats.HEX;
    if (alphaVal) alphaVal.textContent = `${Math.round(alpha * 100)}%`;

    if (singleVal) {
      singleVal.textContent = formats[activeFmt];
    }
    if (singleBtn) {
      singleBtn.dataset.copy = formats[activeFmt];
      singleBtn.dataset.copyFmt = activeFmt;
      singleBtn.title = `Нажми, чтобы скопировать ${activeFmt}`;
    }

    if (save) ctx.saveOnly();
  };

  card.style.setProperty('--wg-glow', item.hex || '#5eead4');

  // Swatch custom context menu helpers (stays strictly inside .cp-wrap)
  let onDocPointerDown = null;
  let onDocKeyDown = null;

  const closeSwatchCtx = () => {
    if (swatchCtx) {
      swatchCtx.hidden = true;
      swatchCtx.innerHTML = '';
    }
    if (onDocPointerDown) {
      document.removeEventListener('pointerdown', onDocPointerDown, true);
      onDocPointerDown = null;
    }
    if (onDocKeyDown) {
      document.removeEventListener('keydown', onDocKeyDown, true);
      onDocKeyDown = null;
    }
  };

  const openSwatchCtx = (e, col, idx) => {
    if (!swatchCtx) return;
    closeSwatchCtx();
    const swHsv = hexToHsv(col);
    const swFmts = formatAllColorStrings(swHsv, 1);

    swatchCtx.innerHTML = `
      <div class="cp-ctx-actions">
        <button type="button" class="cp-ctx-item" role="menuitem" data-ctx-act="edit">${CP_SVG.edit}<span>Изменить</span></button>
        <button type="button" class="cp-ctx-item cp-ctx-danger" role="menuitem" data-ctx-act="delete">${CP_SVG.trash}<span>Удалить</span></button>
      </div>
      <div class="cp-ctx-copies" aria-label="Быстрое копирование">
        <button type="button" class="cp-ctx-copy" data-copy-val="${esc(swFmts.HEX)}" title="Копировать ${esc(swFmts.HEX)}">HEX</button>
        <button type="button" class="cp-ctx-copy" data-copy-val="${esc(swFmts.RGB)}" title="Копировать ${esc(swFmts.RGB)}">RGB</button>
        <button type="button" class="cp-ctx-copy" data-copy-val="${esc(swFmts.HSL)}" title="Копировать ${esc(swFmts.HSL)}">HSL</button>
      </div>
    `;
    swatchCtx.hidden = false;

    const wrapRect = wrap.getBoundingClientRect();
    const menuW = swatchCtx.offsetWidth || 148;
    const menuH = swatchCtx.offsetHeight || 96;
    const rawX = e.clientX - wrapRect.left;
    const rawY = e.clientY - wrapRect.top;
    const left = Math.max(6, Math.min(rawX, Math.max(6, wrapRect.width - menuW - 6)));
    const top = Math.max(6, Math.min(rawY, Math.max(6, wrapRect.height - menuH - 6)));
    swatchCtx.style.left = `${left}px`;
    swatchCtx.style.top = `${top}px`;

    swatchCtx.querySelector('[data-ctx-act="edit"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeSwatchCtx();
      item._editingSavedIdx = idx;
      hsv = hexToHsv(col);
      alpha = 1;
      item.hex = col.toLowerCase();
      item.alpha = 1;
      ctx.saveOnly();
      rerender();
      ctx.toast('Настрой цвет и нажми ✓ для сохранения');
    });

    swatchCtx.querySelector('[data-ctx-act="delete"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeSwatchCtx();
      ctx.pushUndo();
      item.saved.splice(idx, 1);
      if (item._editingSavedIdx === idx) delete item._editingSavedIdx;
      ctx.saveOnly();
      rerender();
      card.querySelector('.cp-saved-popover')?.removeAttribute('hidden');
      card.querySelector('.cp-saved-toggle')?.classList.add('active');
      card.querySelector('.cp-saved-toggle')?.setAttribute('aria-expanded', 'true');
    });

    swatchCtx.querySelectorAll('.cp-ctx-copy').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const val = btn.dataset.copyVal || '';
        navigator.clipboard?.writeText(val).then(() => {
          ctx.toast(`Скопировано: ${val}`);
        }).catch(() => {});
        closeSwatchCtx();
      });
    });

    onDocPointerDown = (ev) => {
      if (!swatchCtx.contains(ev.target)) closeSwatchCtx();
    };
    onDocKeyDown = (ev) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        closeSwatchCtx();
      }
    };
    document.addEventListener('pointerdown', onDocPointerDown, true);
    document.addEventListener('keydown', onDocKeyDown, true);
  };

  swatchCtx?.addEventListener('pointerdown', (e) => e.stopPropagation());

  const pickSv = (e) => {
    const rect = svArea.getBoundingClientRect();
    hsv.s = clamp01((e.clientX - rect.left) / rect.width);
    hsv.v = clamp01(1 - (e.clientY - rect.top) / rect.height);
    syncUi(false);
  };

  svArea?.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    svArea.setPointerCapture(e.pointerId);
    pickSv(e);
    const onMove = (ev) => pickSv(ev);
    const onUp = () => {
      svArea.removeEventListener('pointermove', onMove);
      svArea.removeEventListener('pointerup', onUp);
      syncUi(true);
    };
    svArea.addEventListener('pointermove', onMove);
    svArea.addEventListener('pointerup', onUp);
  });

  hueInp?.addEventListener('pointerdown', (e) => e.stopPropagation());
  hueInp?.addEventListener('input', () => { hsv.h = +hueInp.value; syncUi(false); });
  hueInp?.addEventListener('change', () => syncUi(true));

  alphaInp?.addEventListener('pointerdown', (e) => e.stopPropagation());
  alphaInp?.addEventListener('input', () => { alpha = (+alphaInp.value) / 100; syncUi(false); });
  alphaInp?.addEventListener('change', () => syncUi(true));

  hexInp?.addEventListener('pointerdown', (e) => e.stopPropagation());
  const applyManualInput = () => {
    const parsed = parseColorInput(hexInp.value);
    if (!parsed) {
      syncUi(false);
      return;
    }
    hsv = parsed.hsv;
    alpha = parsed.alpha;
    if (hueInp) hueInp.value = Math.round(hsv.h);
    if (alphaInp) alphaInp.value = Math.round(alpha * 100);
    syncUi(true);
  };
  hexInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); applyManualInput(); hexInp.blur(); }
  });
  hexInp?.addEventListener('blur', applyManualInput);

  // Format tabs (click switches; clicking already-active tab copies value; wheel scrolls horizontally)
  const fmtTabsEl = wrap.querySelector('.cp-fmt-tabs');
  if (fmtTabsEl) {
    fmtTabsEl.addEventListener('wheel', (e) => {
      if (fmtTabsEl.scrollWidth <= fmtTabsEl.clientWidth) return;
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX) && e.deltaY !== 0) {
        e.preventDefault();
        e.stopPropagation();
        fmtTabsEl.scrollLeft += e.deltaY;
      }
    }, { passive: false });
  }
  wrap.querySelectorAll('.cp-fmt-tab').forEach((tab) => {
    tab.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextFmt = tab.dataset.fmt;
      if (nextFmt === activeFmt) {
        copyCurrentFormat();
        return;
      }
      activeFmt = nextFmt;
      item.activeFormat = activeFmt;
      wrap.querySelectorAll('.cp-fmt-tab').forEach((t) => {
        const on = t === tab;
        t.classList.toggle('active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      singleBtn?.classList.remove('copied');
      clearTimeout(copyTimer);
      syncUi(true);
    });
  });

  // Clickable current value row copies to clipboard & shows "Скопировано"
  singleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    copyCurrentFormat();
  });

  // Save current color (or update edited swatch) with pulse feedback on saved counter
  const saveCurrentColor = (keepOpen = false) => {
    if (!Array.isArray(item.saved)) item.saved = [];
    const cur = (item.hex || '#5eead4').toLowerCase();

    if (!keepOpen && Number.isInteger(item._editingSavedIdx) && item._editingSavedIdx >= 0 && item._editingSavedIdx < item.saved.length) {
      ctx.pushUndo();
      item.saved[item._editingSavedIdx] = cur;
      delete item._editingSavedIdx;
      ctx.saveOnly();
      ctx.toast(`Обновлён ${cur.toUpperCase()}`);
      rerender();
      triggerSavedPulse();
      return;
    }

    if (!item.saved.some((x) => x.toLowerCase() === cur)) {
      ctx.pushUndo();
      item.saved.unshift(cur);
      if (item.saved.length > 16) item.saved.pop();
      ctx.saveOnly();
      ctx.toast(`Сохранён ${cur.toUpperCase()}`);
      rerender();
      if (keepOpen) {
        card.querySelector('.cp-saved-popover')?.removeAttribute('hidden');
        card.querySelector('.cp-saved-toggle')?.classList.add('active');
        card.querySelector('.cp-saved-toggle')?.setAttribute('aria-expanded', 'true');
      }
      triggerSavedPulse();
    } else {
      ctx.toast('Этот цвет уже в сохранённых');
      triggerSavedPulse();
    }
  };

  wrap.querySelector('.cp-save')?.addEventListener('click', (e) => { e.stopPropagation(); saveCurrentColor(false); });
  wrap.querySelector('.cp-pop-add')?.addEventListener('click', (e) => { e.stopPropagation(); saveCurrentColor(true); });

  // Square Saved Colors Popover toggle
  const setPopOpen = (open) => {
    if (!open) closeSwatchCtx();
    if (!savedPop) return;
    savedPop.hidden = !open;
    savedToggle?.classList.toggle('active', open);
    savedToggle?.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  savedToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    setPopOpen(savedPop?.hidden !== false);
  });
  wrap.querySelector('.cp-pop-close')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setPopOpen(false);
  });
  savedPop?.addEventListener('pointerdown', (e) => e.stopPropagation());

  // Clean Saved Swatches: LMB applies immediately, RMB opens compact custom context menu
  wrap.querySelectorAll('.cp-sq-tile').forEach((tile) => {
    const col = tile.dataset.c;
    const idx = +tile.dataset.i;
    tile.addEventListener('mouseenter', () => {
      if (hoverHexEl) hoverHexEl.textContent = (col || '').toUpperCase();
    });
    tile.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSwatchCtx();
      delete item._editingSavedIdx;
      hsv = hexToHsv(col);
      if (hueInp) hueInp.value = Math.round(hsv.h);
      syncUi(true);
      setPopOpen(false);
    });
    tile.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSwatchCtx(e, col, idx);
    });
  });

  // EyeDropper
  wrap.querySelector('.cp-eyedrop')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (!window.EyeDropper) { ctx.toast('Пипетка доступна в Chrome/Edge'); return; }
    try {
      const res = await new window.EyeDropper().open();
      if (res && res.sRGBHex) {
        hsv = hexToHsv(res.sRGBHex);
        alpha = 1;
        if (hueInp) hueInp.value = Math.round(hsv.h);
        if (alphaInp) alphaInp.value = 100;
        syncUi(true);
        const fmts = formatAllColorStrings(hsv, 1);
        navigator.clipboard?.writeText(fmts.HEX).catch(() => {});
        ctx.toast(`Скопирован ${fmts.HEX} · ${fmts.RGB} · ${fmts.OKLCH}`);
      }
    } catch (_) { /* cancelled */ }
  });
}

// =========================================================================
// 3. CALENDAR + EVENTS + DAYS COUNTDOWN
// =========================================================================
const MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const DOW_RU = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

function daysDiff(dateStr) {
  const [y, m, d] = String(dateStr || '').split('-').map(Number);
  if (!y || !m || !d) return 9999;
  const now = new Date();
  const a = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const b = Date.UTC(y, m - 1, d);
  return Math.round((b - a) / 86400000);
}

function countdownBadge(diff) {
  if (diff === 0) return 'Сегодня';
  if (diff === 1) return 'Завтра';
  if (diff > 1) return `через ${diff} дн.`;
  return `${Math.abs(diff)} дн. назад`;
}

const CAL_EVENT_PALETTE = [
  'var(--accent)',
  '#f472b6',
  '#a78bfa',
  '#38bdf8',
  '#34d399',
  '#fb923c',
];

function calEventColor(ev, idx = 0) {
  if (ev && ev.color) return ev.color;
  const seed = String((ev && (ev.id || ev.title)) || idx);
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  return CAL_EVENT_PALETTE[Math.abs(h) % CAL_EVENT_PALETTE.length];
}

function parse24hTime(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let hh = -1;
  let mm = -1;
  const colon = s.match(/^(\d{1,2}):(\d{1,2})$/);
  if (colon) {
    hh = Number(colon[1]);
    mm = Number(colon[2]);
  } else if (/^\d{4}$/.test(s)) {
    hh = Number(s.slice(0, 2));
    mm = Number(s.slice(2, 4));
  } else if (/^\d{1,2}$/.test(s)) {
    hh = Number(s);
    mm = 0;
  } else {
    return null;
  }
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function renderCalendar(item, expanded = false) {
  const now = new Date();
  const viewY = Number.isFinite(item._viewY) ? item._viewY : now.getFullYear();
  const viewM = Number.isFinite(item._viewM) ? item._viewM : now.getMonth();
  const events = Array.isArray(item.events) ? item.events : [];
  const selected = item._selDate || todayKey(now);
  const today = todayKey(now);
  const todayNum = now.getDate();

  const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
  const offset = (new Date(viewY, viewM, 1).getDay() + 6) % 7;
  const evByDate = new Map();
  for (const ev of events) {
    if (!evByDate.has(ev.date)) evByDate.set(ev.date, []);
    evByDate.get(ev.date).push(ev);
  }
  for (const list of evByDate.values()) {
    list.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
  }

  let cells = DOW_RU.map((d, idx) => `<div class="cal-dow${idx >= 5 ? ' is-weekend' : ''}">${d}</div>`).join('');

  if (expanded) {
    const prevMonthDate = new Date(viewY, viewM, 0);
    const prevY = prevMonthDate.getFullYear();
    const prevM = prevMonthDate.getMonth();
    const prevDays = prevMonthDate.getDate();

    const nextMonthDate = new Date(viewY, viewM + 1, 1);
    const nextY = nextMonthDate.getFullYear();
    const nextM = nextMonthDate.getMonth();

    const totalBase = offset + daysInMonth;
    const trailing = (7 - (totalBase % 7)) % 7;
    const totalCells = totalBase + trailing;
    const rowsCount = Math.max(5, Math.ceil(totalCells / 7));

    const buildExpCell = (cy, cm, cd, isOutside, colIdx) => {
      const key = `${cy}-${String(cm + 1).padStart(2, '0')}-${String(cd).padStart(2, '0')}`;
      const dayList = evByDate.get(key) || [];
      const isWeekend = colIdx >= 5;
      const cls = [
        'cal-cell',
        isOutside ? 'is-outside' : '',
        isWeekend ? 'is-weekend' : '',
        key === today ? 'today' : '',
        key === selected ? 'selected' : '',
        dayList.length ? 'has-ev' : '',
      ].filter(Boolean).join(' ');

      const maxChips = 2;
      const chipsHtml = dayList.length
        ? `<div class="cal-cell-events">${dayList.slice(0, maxChips).map((ev, idx) => {
            const c = calEventColor(ev, idx);
            const tip = ev.time ? `${ev.time} · ${ev.title}` : ev.title;
            return `<span class="cal-ev-chip" style="--ev-c:${esc(c)}" title="${esc(tip)}">${ev.time ? `<span class="cal-chip-time">${esc(ev.time)}</span>` : ''}<span class="cal-chip-title">${esc(ev.title)}</span></span>`;
          }).join('')}${dayList.length > maxChips ? `<span class="cal-ev-more">+${dayList.length - maxChips}</span>` : ''}</div>`
        : '';

      return `<button type="button" class="${cls}" data-date="${key}"${isOutside ? ' data-outside="1"' : ''}>
        <span class="cal-day-num">${cd}</span>
        ${chipsHtml}
      </button>`;
    };

    for (let i = 0; i < offset; i++) {
      cells += buildExpCell(prevY, prevM, prevDays - offset + 1 + i, true, i);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells += buildExpCell(viewY, viewM, d, false, (offset + d - 1) % 7);
    }
    for (let i = 1; i <= trailing; i++) {
      cells += buildExpCell(nextY, nextM, i, true, (offset + daysInMonth + i - 1) % 7);
    }
    cells = `<div class="cal-grid cal-grid-exp" style="--cal-rows:${rowsCount}">${cells}</div>`;
  } else {
    for (let i = 0; i < offset; i++) cells += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${viewY}-${String(viewM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasEv = evByDate.has(key);
      const isWeekend = ((offset + d - 1) % 7) >= 5;
      const cls = ['cal-cell', isWeekend ? 'is-weekend' : '', key === today ? 'today' : '', key === selected ? 'selected' : '', hasEv ? 'has-ev' : ''].filter(Boolean).join(' ');
      cells += `<button type="button" class="${cls}" data-date="${key}"><span>${d}</span>${hasEv ? '<i></i>' : ''}</button>`;
    }
  }

  const upcoming = events
    .map((ev) => ({ ...ev, diff: daysDiff(ev.date) }))
    .filter((ev) => ev.diff >= 0)
    .sort((a, b) => a.diff - b.diff || String(a.time || '').localeCompare(String(b.time || '')))
    .slice(0, expanded ? 12 : 4);

  const renderCompactRow = (ev) => (
    `<div class="cal-up-row" data-eid="${esc(ev.id)}">
      <span class="cal-up-dot"></span>
      ${ev.time ? `<span class="cal-ev-time">${esc(ev.time)}</span>` : ''}
      <span class="cal-up-title">${esc(ev.title)}</span>
      <span class="cal-up-cd${ev.diff === 0 ? ' now' : ''}">${esc(countdownBadge(ev.diff))}</span>
      <button type="button" class="cal-up-del" title="Удалить">✕</button>
    </div>`
  );

  const renderExpRow = (ev, idx) => {
    const color = calEventColor(ev, idx);
    const dateShort = ev.date ? ev.date.slice(5).split('-').reverse().join('.') : '';
    return `<div class="cal-up-row cal-ev-card" data-eid="${esc(ev.id)}" style="--ev-c:${esc(color)}">
      <div class="cal-ev-card-main">
        <div class="cal-ev-card-top">
          <span class="cal-ev-time${ev.time ? '' : ' is-allday'}">${esc(ev.time || 'Весь день')}</span>
          ${dateShort && ev.date !== selected ? `<span class="cal-ev-date-pill">${esc(dateShort)}</span>` : ''}
          <span class="cal-up-cd${ev.diff === 0 ? ' now' : ''}">${esc(countdownBadge(ev.diff))}</span>
        </div>
        <div class="cal-up-title" title="${esc(ev.title)}">${esc(ev.title)}</div>
      </div>
      <button type="button" class="cal-up-del" title="Удалить" aria-label="Удалить событие">✕</button>
    </div>`;
  };

  const upHtml = upcoming.length
    ? upcoming.map(expanded ? renderExpRow : renderCompactRow).join('')
    : '<div class="cal-empty">Нажми на дату и добавь событие</div>';

  const isCurrentMonthAndDay = viewY === now.getFullYear() && viewM === now.getMonth() && selected === today;
  const isOtherMonth = viewY !== now.getFullYear() || viewM !== now.getMonth();
  const todayBtnCls = [
    'cal-btn',
    'cal-today-btn',
    isCurrentMonthAndDay ? 'is-current' : 'is-away',
    isOtherMonth ? 'is-other-month' : '',
  ].filter(Boolean).join(' ');

  const headHtml = `<div class="cal-head">
      <div class="cal-month">${MONTHS_RU[viewM]} <span>${viewY}</span></div>
      <div class="cal-nav">
        <button type="button" class="cal-btn" data-nav="-1" aria-label="Предыдущий месяц">‹</button>
        <button type="button" class="${todayBtnCls}" data-nav="0" title="Перейти к сегодняшнему дню" aria-label="Перейти к сегодняшнему дню">${todayNum}</button>
        <button type="button" class="cal-btn" data-nav="1" aria-label="Следующий месяц">›</button>
      </div>
    </div>`;

  if (expanded) {
    const dayEvs = (evByDate.get(selected) || [])
      .map((ev) => ({ ...ev, diff: daysDiff(ev.date) }))
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));
    const dayHtml = dayEvs.length
      ? dayEvs.map(renderExpRow).join('')
      : '<div class="cal-empty">На этот день событий нет</div>';
    const selFmt = selected.split('-').reverse().join('.');
    return `<div class="cal-wrap">
      ${headHtml}
      <div class="cal-split">
        <div class="cal-main-col">${cells}</div>
        <div class="cal-side-col">
          <div class="cal-side-title"><span>События · ${esc(selFmt)}</span><span class="cal-side-count">${dayEvs.length}</span></div>
          <div class="cal-add-row cal-add-row-exp">
            <div class="cal-time-field">
              <input type="text" class="cal-time-inp" placeholder="ЧЧ:ММ" maxlength="5" inputmode="numeric" autocomplete="off" spellcheck="false" title="Время в 24-часовом формате (00:00–23:59)" aria-label="Время в 24-часовом формате">
              <button type="button" class="cal-time-btn" title="Выбрать время" aria-label="Выбрать время">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              </button>
            </div>
            <input type="text" class="cal-input" placeholder="Новое событие…">
            <button type="button" class="cal-add-btn" title="Добавить">+</button>
          </div>
          <div class="cal-upcoming cal-side-list">${dayHtml}</div>
          <div class="cal-side-sub">Ближайшие дедлайны</div>
          <div class="cal-upcoming cal-side-list">${upHtml}</div>
        </div>
      </div>
    </div>`;
  }

  return `<div class="cal-wrap">
    ${headHtml}
    <div class="cal-grid">${cells}</div>
    <div class="cal-footer">
      <div class="cal-add-row">
        <span class="cal-sel-tag">${esc(selected.slice(5).split('-').reverse().join('.'))}</span>
        <input type="text" class="cal-input" placeholder="Новое событие…">
        <button type="button" class="cal-add-btn" title="Добавить">+</button>
      </div>
      <div class="cal-upcoming">${upHtml}</div>
    </div>
  </div>`;
}

export function attachCalendar(card, item, ctx, expanded = false) {
  const wrap = card.querySelector('.cal-wrap');
  if (!wrap) return;
  if (!Array.isArray(item.events)) item.events = [];
  const now = new Date();

  const closeTimePop = () => {
    document.querySelectorAll('.cal-time-pop').forEach((el) => el.remove());
  };

  const rerender = () => {
    closeTimePop();
    if (ctx.rerenderCard) { ctx.rerenderCard(item); return; }
    const body = card.querySelector('.card-body');
    if (body) {
      body.innerHTML = renderCalendar(item, expanded);
      attachCalendar(card, item, ctx, expanded);
    }
  };

  wrap.querySelectorAll('.cal-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const dir = +b.dataset.nav;
    const y = Number.isFinite(item._viewY) ? item._viewY : now.getFullYear();
    const m = Number.isFinite(item._viewM) ? item._viewM : now.getMonth();
    if (dir === 0) {
      item._viewY = now.getFullYear();
      item._viewM = now.getMonth();
      item._selDate = todayKey(now);
    } else {
      const d = new Date(y, m + dir, 1);
      item._viewY = d.getFullYear();
      item._viewM = d.getMonth();
    }
    rerender();
  }));

  wrap.querySelectorAll('.cal-cell[data-date]').forEach((cell) => cell.addEventListener('click', (e) => {
    e.stopPropagation();
    const dt = cell.dataset.date;
    item._selDate = dt;
    if (cell.dataset.outside === '1' && /^\d{4}-\d{2}-\d{2}$/.test(dt)) {
      const [yy, mm] = dt.split('-').map(Number);
      item._viewY = yy;
      item._viewM = mm - 1;
    }
    rerender();
    card.querySelector('.cal-input')?.focus();
  }));

  const input = wrap.querySelector('.cal-input');
  const timeInp = wrap.querySelector('.cal-time-inp');
  const timeBtn = wrap.querySelector('.cal-time-btn');
  const timeField = wrap.querySelector('.cal-time-field');

  if (timeInp) {
    timeInp.addEventListener('input', () => {
      timeInp.classList.remove('is-invalid');
      const raw = timeInp.value.replace(/[^\d:]/g, '');
      const digits = raw.replace(/:/g, '').slice(0, 4);
      if (digits.length >= 3) {
        timeInp.value = `${digits.slice(0, 2)}:${digits.slice(2)}`;
      } else if (raw.endsWith(':') && digits.length <= 2) {
        timeInp.value = `${digits}:`;
      } else {
        timeInp.value = digits;
      }
    });

    timeInp.addEventListener('blur', () => {
      const val = timeInp.value.trim();
      if (!val) { timeInp.classList.remove('is-invalid'); return; }
      const parsed = parse24hTime(val);
      if (parsed === null) {
        timeInp.classList.add('is-invalid');
      } else {
        timeInp.value = parsed;
        timeInp.classList.remove('is-invalid');
      }
    });

    timeInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); closeTimePop(); input?.focus(); }
      if (e.key === 'Escape') { e.stopPropagation(); closeTimePop(); }
    });
  }

  if (timeBtn && timeInp && timeField) {
    const openTimePopover = () => {
      const existing = document.querySelector('.cal-time-pop');
      if (existing) { existing.remove(); return; }

      const parsedCur = parse24hTime(timeInp.value) || '';
      let selH = parsedCur ? parsedCur.slice(0, 2) : '';
      let selM = parsedCur ? parsedCur.slice(3, 5) : '';

      const pop = document.createElement('div');
      pop.className = 'cal-time-pop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Выбор времени (24 часа)');

      const hoursHtml = Array.from({ length: 24 }, (_, h) => {
        const hh = String(h).padStart(2, '0');
        return `<button type="button" class="cal-tp-opt${selH === hh ? ' active' : ''}" data-h="${hh}">${hh}</button>`;
      }).join('');

      const minsHtml = ['00', '15', '30', '45'].map((mm) => (
        `<button type="button" class="cal-tp-opt cal-tp-min${selM === mm ? ' active' : ''}" data-m="${mm}">${mm}</button>`
      )).join('');

      pop.innerHTML = `
        <div class="cal-tp-head">
          <span>Время · 24ч</span>
          <button type="button" class="cal-tp-clear" title="Очистить время">Сбросить</button>
        </div>
        <div class="cal-tp-label">Часы</div>
        <div class="cal-tp-hours">${hoursHtml}</div>
        <div class="cal-tp-label">Минуты</div>
        <div class="cal-tp-mins">${minsHtml}</div>
      `;

      document.body.appendChild(pop);

      const rect = timeField.getBoundingClientRect();
      const popW = pop.offsetWidth || 236;
      const popH = pop.offsetHeight || 220;
      let left = rect.left;
      let top = rect.bottom + 6;
      if (left + popW > window.innerWidth - 12) left = Math.max(12, window.innerWidth - popW - 12);
      if (top + popH > window.innerHeight - 12) top = Math.max(12, rect.top - popH - 6);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      const syncInput = () => {
        const hh = selH || String(now.getHours()).padStart(2, '0');
        const mm = selM || '00';
        selH = hh;
        selM = mm;
        timeInp.value = `${hh}:${mm}`;
        timeInp.classList.remove('is-invalid');
        pop.querySelectorAll('[data-h]').forEach((b) => b.classList.toggle('active', b.dataset.h === selH));
        pop.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('active', b.dataset.m === selM));
      };

      pop.querySelectorAll('[data-h]').forEach((btn) => btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selH = btn.dataset.h;
        syncInput();
      }));

      pop.querySelectorAll('[data-m]').forEach((btn) => btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selM = btn.dataset.m;
        syncInput();
        cleanup();
        input?.focus();
      }));

      pop.querySelector('.cal-tp-clear')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selH = '';
        selM = '';
        timeInp.value = '';
        timeInp.classList.remove('is-invalid');
        cleanup();
      });

      const onOutside = (ev) => {
        if (!pop.contains(ev.target) && !timeField.contains(ev.target)) cleanup();
      };
      const onKey = (ev) => {
        if (ev.key === 'Escape') { ev.stopPropagation(); cleanup(); }
      };
      const cleanup = () => {
        pop.remove();
        document.removeEventListener('pointerdown', onOutside, true);
        document.removeEventListener('keydown', onKey, true);
      };
      document.addEventListener('pointerdown', onOutside, true);
      document.addEventListener('keydown', onKey, true);
    };

    timeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openTimePopover();
    });
  }

  const addEv = () => {
    const title = (input?.value || '').trim();
    if (!title) return;
    let parsedTime = '';
    if (timeInp && timeInp.value.trim()) {
      const p = parse24hTime(timeInp.value);
      if (p === null) {
        timeInp.classList.add('is-invalid');
        timeInp.focus();
        return;
      }
      parsedTime = p;
    }
    ctx.pushUndo();
    const ev = { id: uid(), date: item._selDate || todayKey(now), title, createdTs: Date.now() };
    if (parsedTime) ev.time = parsedTime;
    item.events.push(ev);
    ctx.saveOnly();
    rerender();
    if (ctx.refreshProgressWidgets) ctx.refreshProgressWidgets();
  };
  input?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addEv(); } });
  wrap.querySelector('.cal-add-btn')?.addEventListener('click', (e) => { e.stopPropagation(); addEv(); });

  wrap.querySelectorAll('.cal-up-del').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = btn.closest('.cal-up-row');
    if (!row) return;
    ctx.pushUndo();
    item.events = item.events.filter((x) => x.id !== row.dataset.eid);
    ctx.saveOnly();
    rerender();
    if (ctx.refreshProgressWidgets) ctx.refreshProgressWidgets();
  }));
}

// =========================================================================
// 4. COMPACT STYLISH HABIT TRACKER (7-day matrix + streak)
// =========================================================================
const HABIT_COLORS = ['#34d399', '#38bdf8', '#fb923c', '#c084fc', '#f472b6', '#facc15'];

function lastNDays(n = 7) {
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    out.push({
      key: todayKey(d),
      lbl: n > 7 ? String(d.getDate()) : DOW_RU[(d.getDay() + 6) % 7],
      fullLbl: `${d.getDate()}.${String(d.getMonth() + 1).padStart(2, '0')} (${DOW_RU[(d.getDay() + 6) % 7]})`,
      isToday: i === 0,
    });
  }
  return out;
}

function habitStreak(daysObj) {
  let s = 0;
  const now = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    if (daysObj && daysObj[todayKey(d)]) s++;
    else if (i > 0) break;
  }
  return s;
}

export function renderHabits(item, expanded = false) {
  const list = Array.isArray(item.habits) ? item.habits : [];
  const spanDays = expanded ? (Number(item._range) || 14) : 7;
  const days = lastNDays(spanDays);
  const today = days[days.length - 1].key;
  const doneToday = list.filter((h) => h.days && h.days[today]).length;
  const pct = list.length ? Math.round((doneToday / list.length) * 100) : 0;

  const headDays = days.map((d) => `<span class="hb-d${d.isToday ? ' today' : ''}" title="${d.fullLbl}">${d.lbl}</span>`).join('');
  const rows = list.map((h) => {
    const st = habitStreak(h.days);
    const doneInRange = days.filter((d) => h.days && h.days[d.key]).length;
    const rate = Math.round((doneInRange / days.length) * 100);
    const dots = days.map((d) => {
      const on = !!(h.days && h.days[d.key]);
      return `<button type="button" class="hb-dot${on ? ' on' : ''}${d.isToday ? ' today' : ''}" data-hid="${esc(h.id)}" data-day="${d.key}" style="--hc:${esc(h.color || '#34d399')}" title="${d.fullLbl}"></button>`;
    }).join('');
    return `<div class="hb-row${expanded ? ' is-exp' : ''}" data-hid="${esc(h.id)}">
      <div class="hb-name-wrap">
        <span class="hb-name">${esc(h.name)}</span>
        <span class="hb-streak">${st > 0 ? `${st}д` : '·'}</span>
      </div>
      <div class="hb-dots">${dots}</div>
      ${expanded ? (() => {
        const r = 13;
        const c = +(2 * Math.PI * r).toFixed(2);
        const off = +(c * (1 - rate / 100)).toFixed(2);
        return `<div class="hb-ring-wrap${rate === 100 ? ' is-full' : ''}" title="Выполнено ${doneInRange} из ${days.length} дн. (${rate}%)">
          <svg class="hb-ring-svg" viewBox="0 0 34 34" aria-hidden="true">
            <circle class="hb-ring-bg" cx="17" cy="17" r="${r}" />
            <circle class="hb-ring-fg" cx="17" cy="17" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="--hc:${esc(h.color || 'var(--accent)')}" />
          </svg>
          <span class="hb-ring-val">${rate}%</span>
        </div>`;
      })() : ''}
      <button type="button" class="hb-del" title="Удалить">✕</button>
    </div>`;
  }).join('');

  const rangeSwitch = expanded ? `<div class="hb-range-tabs">
    ${[7, 14, 30].map((n) => `<button type="button" class="hb-range-btn${spanDays === n ? ' active' : ''}" data-rng="${n}">${n} дн</button>`).join('')}
  </div>` : '';

  const matrixInner = `<div class="hb-days-head${expanded ? ' is-exp' : ''}"><span></span><div class="hb-dots">${headDays}</div>${expanded ? '<span class="hb-col-ring-lbl">%</span>' : ''}<span></span></div>
    <div class="hb-list">${rows || '<div class="hb-empty">Добавь первую привычку</div>'}</div>`;

  return `<div class="hb-wrap">
    <div class="hb-top">
      <div class="hb-title-row">
        <span class="hb-title">${esc(item.label || 'Привычки')}</span>
        ${rangeSwitch}
        <span class="hb-pct">${doneToday}/${list.length} · ${pct}%</span>
      </div>
      <div class="hb-bar"><div class="hb-bar-fill" style="width:${pct}%"></div></div>
    </div>
    ${expanded ? `<div class="hb-matrix-scroll">${matrixInner}</div>` : matrixInner}
    <div class="hb-add-row">
      <input type="text" class="hb-input" placeholder="Новая привычка…">
      <button type="button" class="hb-add-btn">+</button>
    </div>
  </div>`;
}

export function attachHabits(card, item, ctx, expanded = false) {
  if (!Array.isArray(item.habits)) item.habits = [];
  const rerender = () => {
    if (ctx.rerenderCard) ctx.rerenderCard(item);
    else ctx.commit();
  };

  card.querySelectorAll('.hb-range-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    item._range = Number(b.dataset.rng) || 14;
    rerender();
  }));

  card.querySelectorAll('.hb-dot').forEach((dot) => dot.addEventListener('click', (e) => {
    e.stopPropagation();
    const h = item.habits.find((x) => x.id === dot.dataset.hid);
    if (!h) return;
    if (!h.days) h.days = {};
    ctx.pushUndo();
    const k = dot.dataset.day;
    const prevStreak = habitStreak(h.days);
    if (h.days[k]) {
      delete h.days[k];
      window.HDSfxEngine?.play('tick');
    } else {
      h.days[k] = 1;
      window.HDSfxEngine?.play('pop');
      const nextStreak = habitStreak(h.days);
      if (nextStreak > prevStreak && (nextStreak === 7 || nextStreak === 14 || nextStreak === 30)) {
        if (document.documentElement?.getAttribute('data-perf') !== 'lite') {
          import('./delight_confetti.js').then((m) => m.launchConfetti({ originEl: card })).catch(() => {});
        }
        ctx.toast?.(`Серия ${nextStreak} дн. — «${h.name}»!`);
      }
    }
    ctx.saveOnly();
    rerender();
  }));

  card.querySelectorAll('.hb-del').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = btn.closest('.hb-row');
    if (!row) return;
    ctx.pushUndo();
    item.habits = item.habits.filter((x) => x.id !== row.dataset.hid);
    ctx.saveOnly();
    rerender();
  }));

  const inp = card.querySelector('.hb-input');
  const add = () => {
    const name = (inp?.value || '').trim();
    if (!name) return;
    ctx.pushUndo();
    item.habits.push({ id: uid(), name, color: HABIT_COLORS[item.habits.length % HABIT_COLORS.length], days: {} });
    ctx.saveOnly();
    rerender();
  };
  inp?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  card.querySelector('.hb-add-btn')?.addEventListener('click', (e) => { e.stopPropagation(); add(); });
}

// =========================================================================
// 5. BREATHING TECHNIQUES (60fps HiDPI Canvas Abstract Lotus & Soft Dust)
// =========================================================================
function parseCssColorToRgb(raw, fallback = [110, 92, 180]) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) return [r, g, b];
    }
  }
  const m = s.match(/rgba?\(\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)\s*[,\s]\s*(\d+(?:\.\d+)?)/i);
  if (m) return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))];
  return fallback;
}

function mixRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgbaStr(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

function easeInOutSine(x) {
  const t = Math.max(0, Math.min(1, x));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

// Deterministic ambient dust field (48 soft particles around the lotus)
function createDustParticles(count = 48) {
  const list = [];
  const golden = 2.399963229728653; // golden angle for balanced organic spread
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count;
    const h1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const r1 = h1 - Math.floor(h1);
    const h2 = Math.sin(i * 78.233 + 4.56) * 24634.6345;
    const r2 = h2 - Math.floor(h2);
    const h3 = Math.sin(i * 39.425 + 7.89) * 19384.2134;
    const r3 = h3 - Math.floor(h3);

    list.push({
      angle: i * golden + (r1 - 0.5) * 0.45,
      angVel: (r2 > 0.5 ? 1 : -1) * (0.028 + r3 * 0.055),
      orbitNorm: 0.52 + Math.pow(f, 0.72) * 0.50 + (r1 - 0.5) * 0.08,
      driftPhase: r2 * Math.PI * 2,
      driftSpeed: 0.35 + r3 * 0.55,
      driftAmp: 0.025 + r1 * 0.035,
      size: 0.95 + Math.pow(r2, 1.6) * 1.9,
      twinklePhase: r3 * Math.PI * 2,
      twinkleSpeed: 0.75 + r1 * 1.15,
      baseAlpha: 0.24 + r2 * 0.52,
      warmTint: r3 > 0.62,
    });
  }
  return list;
}

export function renderBreathing(item, expanded = false) {
  const tech = BREATHING_TECHNIQUES[item.technique] || BREATHING_TECHNIQUES.box;
  const target = Number(item.targetCycles) || 0;
  return `<div class="br-wrap" data-br-style="lotus">
    <div class="br-head">
      <div class="br-select-host"></div>
      <span class="br-cycles" title="Завершённые циклы">0${target ? `/${target}` : ''} ц.</span>
    </div>
    <div class="br-stage" role="button" tabindex="0" title="Нажми для старта или паузы" aria-label="Старт или пауза дыхания">
      <canvas class="br-canvas" aria-hidden="true"></canvas>
      <div class="br-center-hud">
        <div class="br-phase">Готов</div>
        <div class="br-sec">${tech.phases[0].sec}s</div>
      </div>
    </div>
    ${expanded ? `
      <div class="br-goal-pills">
        ${[[0, 'Свободно'], [4, '4 цикла'], [8, '8 циклов'], [12, '12 циклов']].map(([v, lbl]) =>
          `<button type="button" class="br-goal-btn${target === v ? ' active' : ''}" data-goal="${v}">${lbl}</button>`
        ).join('')}
      </div>
      <div class="br-kbd-hint">Нажми на лотос или Пробел для старта и паузы</div>` : ''}
  </div>`;
}

export function attachBreathing(card, item, ctx, expanded = false) {
  const wrap = card.querySelector('.br-wrap');
  if (!wrap) return;
  const selHost = wrap.querySelector('.br-select-host');
  const stage = wrap.querySelector('.br-stage');
  const canvas = wrap.querySelector('.br-canvas');
  const phaseEl = wrap.querySelector('.br-phase');
  const secEl = wrap.querySelector('.br-sec');
  const cyclesEl = wrap.querySelector('.br-cycles');
  if (!stage || !canvas) return;

  // Clean up any previous animation loop or observers on re-attach
  if (card._brCleanup) {
    try { card._brCleanup(); } catch (_) {}
    card._brCleanup = null;
  }

  const g = canvas.getContext('2d');
  if (!g) return;

  const particles = createDustParticles(48);
  const reducedMotionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  let running = false;
  let raf = 0;
  let destroyed = false;
  let phaseIdx = 0;
  let phaseStart = 0;
  let cycles = 0;
  let cw = 180;
  let ch = 180;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let lastTs = 0;
  let colorTick = 0;

  // Continuous physics state (guarantees zero jumps across all phase switches)
  const IDLE_BASE_BLOOM = 0.24;
  let curBloom = IDLE_BASE_BLOOM;
  let phaseStartBloom = IDLE_BASE_BLOOM;
  let particleSpread = IDLE_BASE_BLOOM;
  let lotusRot = 0;
  let idleClock = 0;
  let swayClock = 0;

  // Theme-reactive palette resolved from live CSS custom properties
  let palette = {
    accent: [110, 92, 180],
    accentLight: [185, 170, 238],
    accentSoft: [152, 138, 208],
    accentDeep: [70, 54, 134],
    dustCore: [110, 92, 180],
    dustHighlight: [255, 255, 255],
    ink: [43, 37, 32],
    surface: [246, 239, 230],
    isDark: false,
  };

  const refreshPalette = () => {
    const cs = getComputedStyle(card);
    const rootCs = getComputedStyle(document.documentElement);
    const readVar = (name, fb) => {
      const v = cs.getPropertyValue(name).trim() || rootCs.getPropertyValue(name).trim();
      return parseCssColorToRgb(v, fb);
    };

    const accent = readVar('--accent', [110, 92, 180]);
    const ink = readVar('--ink', readVar('--text', [43, 37, 32]));
    const surface = readVar('--surface', readVar('--card', readVar('--bg', [246, 239, 230])));
    const scheme = (cs.colorScheme || rootCs.colorScheme || '').toLowerCase();
    const lum = (surface[0] * 0.299 + surface[1] * 0.587 + surface[2] * 0.114) / 255;
    const isDark = scheme.includes('dark') ? lum < 0.65 : lum < 0.48;

    palette = {
      accent,
      accentLight: mixRgb(accent, [255, 255, 255], isDark ? 0.46 : 0.42),
      accentSoft: mixRgb(accent, surface, isDark ? 0.34 : 0.46),
      accentDeep: mixRgb(accent, isDark ? [14, 12, 24] : ink, isDark ? 0.48 : 0.26),
      dustCore: isDark
        ? mixRgb(accent, [255, 255, 255], 0.38)
        : mixRgb(accent, ink, 0.18),
      dustHighlight: isDark
        ? mixRgb(accent, [255, 255, 255], 0.78)
        : mixRgb(accent, surface, 0.22),
      ink,
      surface,
      isDark,
    };
  };

  const resizeCanvas = () => {
    if (!stage.isConnected) return;
    let w = stage.clientWidth;
    let h = stage.clientHeight;
    if (!w || !h) {
      const rect = stage.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
    }
    w = Math.max(24, Math.round(w));
    h = Math.max(24, Math.round(h));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === cw && h === ch && nextDpr === dpr && canvas.width > 0) return;
    cw = w;
    ch = h;
    dpr = nextDpr;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  };

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(stage);

  const mo = new MutationObserver(() => refreshPalette());
  mo.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-palette', 'class', 'style'],
  });

  resizeCanvas();
  refreshPalette();

  const getTech = () => BREATHING_TECHNIQUES[item.technique] || BREATHING_TECHNIQUES.box;
  const scaleToBloom = (scale) => Math.max(0, Math.min(1, (scale - 0.38) / 0.62));

  const syncCycles = () => {
    const t = Number(item.targetCycles) || 0;
    cyclesEl.textContent = `${cycles}${t ? `/${t}` : ''} ц.`;
  };

  const resetIdle = () => {
    running = false;
    wrap.classList.remove('active');
    const tech = getTech();
    phaseEl.textContent = 'Готов';
    secEl.textContent = `${tech.phases[0].sec}s`;
  };

  const toggle = () => {
    if (running) {
      resetIdle();
      return;
    }
    running = true;
    phaseIdx = 0;
    phaseStart = performance.now();
    // Anchor start bloom to current visual state for seamless entry from Idle
    phaseStartBloom = curBloom;
    wrap.classList.add('active');
  };

  if (selHost) {
    const sel = createGlassSelect({
      compact: true,
      title: 'Выбрать технику дыхания',
      value: item.technique || 'box',
      options: Object.values(BREATHING_TECHNIQUES).map((t) => ({ value: t.id, label: t.name, sub: t.short })),
      onChange: (val) => {
        item.technique = val;
        resetIdle();
        ctx.saveOnly();
      },
    });
    selHost.appendChild(sel);
  }

  wrap.querySelectorAll('.br-goal-btn').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    item.targetCycles = Number(b.dataset.goal) || 0;
    wrap.querySelectorAll('.br-goal-btn').forEach((x) => x.classList.toggle('active', x === b));
    cycles = 0;
    syncCycles();
    ctx.saveOnly();
  }));

  // Draw one organic lotus petal extending upward along -Y in local space
  const tracePetalPath = (baseOffset, length, halfWidth) => {
    const y0 = -baseOffset;
    const yTip = -(baseOffset + length);
    const cp1y = y0 - length * 0.30;
    const cp2y = y0 - length * 0.72;
    const cp1x = halfWidth * 0.96;
    const cp2x = halfWidth * 0.50;

    g.beginPath();
    g.moveTo(0, y0);
    g.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, 0, yTip);
    g.bezierCurveTo(-cp2x, cp2y, -cp1x, cp1y, 0, y0);
    g.closePath();
  };

  const drawLotus = (cx, cy, maxR, bloom, rot, idleSway) => {
    const isDark = palette.isDark;
    // Overall scale smoothly grows from 0.56 (relaxed) to 0.90 (full inhale), staying cleanly inside progress ring
    const figR = maxR * (0.56 + bloom * 0.34);
    const energyGlow = 0.62 + bloom * 0.38;

    // 1. Subtle ambient halo behind the lotus
    g.save();
    g.globalCompositeOperation = isDark ? 'screen' : 'source-over';
    const auraR = Math.min(maxR * 1.04, figR * (isDark ? 1.24 : 1.14));
    const auraGrad = g.createRadialGradient(cx, cy, figR * 0.10, cx, cy, auraR);
    if (isDark) {
      auraGrad.addColorStop(0, rgbaStr(palette.accent, 0.24 * energyGlow));
      auraGrad.addColorStop(0.52, rgbaStr(palette.accentLight, 0.09 * energyGlow));
      auraGrad.addColorStop(1, rgbaStr(palette.accent, 0));
    } else {
      auraGrad.addColorStop(0, rgbaStr(palette.accent, 0.14 * energyGlow));
      auraGrad.addColorStop(0.58, rgbaStr(palette.accentSoft, 0.06 * energyGlow));
      auraGrad.addColorStop(1, rgbaStr(palette.accent, 0));
    }
    g.fillStyle = auraGrad;
    g.beginPath();
    g.arc(cx, cy, auraR, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // 2. Three strictly symmetric concentric 8-petal lotus layers (0, PI/8, 0)
    const layerSpecs = [
      {
        count: 8,
        rotOffset: 0,
        bloomTwist: bloom * 0.055,
        baseOffset: figR * 0.02,
        length: figR * (0.86 + bloom * 0.09),
        halfWidth: figR * (0.26 + bloom * 0.05),
        fillAlpha: isDark ? (0.16 + bloom * 0.09) : (0.17 + bloom * 0.09),
        strokeAlpha: isDark ? (0.24 + bloom * 0.12) : (0.24 + bloom * 0.10),
        cBase: isDark ? palette.accentDeep : palette.accent,
        cMid: palette.accent,
        cTip: palette.accentLight,
        composite: isDark ? 'screen' : 'source-over',
      },
      {
        count: 8,
        rotOffset: Math.PI / 8,
        bloomTwist: -bloom * 0.055,
        baseOffset: figR * 0.015,
        length: figR * (0.68 + bloom * 0.08),
        halfWidth: figR * (0.22 + bloom * 0.045),
        fillAlpha: isDark ? (0.20 + bloom * 0.11) : (0.22 + bloom * 0.10),
        strokeAlpha: isDark ? (0.28 + bloom * 0.14) : (0.26 + bloom * 0.11),
        cBase: palette.accent,
        cMid: palette.accentLight,
        cTip: isDark ? palette.dustHighlight : palette.accentLight,
        composite: isDark ? 'lighter' : 'source-over',
      },
      {
        count: 8,
        rotOffset: 0,
        bloomTwist: bloom * 0.055,
        baseOffset: figR * 0.01,
        length: figR * (0.48 + bloom * 0.06),
        halfWidth: figR * (0.16 + bloom * 0.035),
        fillAlpha: isDark ? (0.18 + bloom * 0.10) : (0.24 + bloom * 0.10),
        strokeAlpha: isDark ? (0.34 + bloom * 0.14) : (0.30 + bloom * 0.12),
        cBase: palette.accentLight,
        cMid: isDark ? palette.dustHighlight : palette.accentSoft,
        cTip: isDark ? [255, 255, 255] : palette.surface,
        composite: isDark ? 'screen' : 'source-over',
      },
    ];

    for (let li = 0; li < layerSpecs.length; li++) {
      const L = layerSpecs[li];
      const step = (Math.PI * 2) / L.count;
      const layerRot = rot + L.rotOffset + L.bloomTwist + idleSway * (li === 1 ? -1 : 1);

      g.save();
      g.translate(cx, cy);
      g.globalCompositeOperation = L.composite;
      g.lineWidth = Math.max(0.75, maxR * 0.0085);

      for (let i = 0; i < L.count; i++) {
        g.save();
        g.rotate(layerRot + i * step);

        const grad = g.createLinearGradient(0, -L.baseOffset, 0, -(L.baseOffset + L.length));
        grad.addColorStop(0, rgbaStr(L.cBase, L.fillAlpha * 0.30));
        grad.addColorStop(0.45, rgbaStr(L.cMid, L.fillAlpha));
        grad.addColorStop(0.88, rgbaStr(L.cTip, L.fillAlpha * 0.72));
        grad.addColorStop(1, rgbaStr(L.cTip, L.fillAlpha * 0.22));

        tracePetalPath(L.baseOffset, L.length, L.halfWidth);
        g.fillStyle = grad;
        g.fill();

        g.strokeStyle = rgbaStr(isDark ? palette.accentLight : palette.accent, L.strokeAlpha);
        g.stroke();

        g.restore();
      }
      g.restore();
    }

    // 3. Soft center readability veil so status text stays crisp on every theme
    const veilR = figR * 0.46;
    const veilGrad = g.createRadialGradient(cx, cy, 0, cx, cy, veilR);
    veilGrad.addColorStop(0, rgbaStr(palette.surface, isDark ? 0.68 : 0.78));
    veilGrad.addColorStop(0.62, rgbaStr(palette.surface, isDark ? 0.36 : 0.44));
    veilGrad.addColorStop(1, rgbaStr(palette.surface, 0));
    g.fillStyle = veilGrad;
    g.beginPath();
    g.arc(cx, cy, veilR, 0, Math.PI * 2);
    g.fill();
  };

  const drawDust = (cx, cy, maxR, spread, dt, reducedMotion) => {
    const isDark = palette.isDark;
    const motionMul = reducedMotion ? 0.25 : 1;
    // Particles gently drift slightly outward on inhale and back on exhale
    const radialScale = 0.86 + spread * 0.20;

    g.save();
    g.globalCompositeOperation = isDark ? 'lighter' : 'source-over';

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.angle += p.angVel * dt * motionMul;
      p.driftPhase += p.driftSpeed * dt * motionMul;
      p.twinklePhase += p.twinkleSpeed * dt * motionMul;

      const radialDrift = Math.sin(p.driftPhase) * p.driftAmp;
      const dist = maxR * (p.orbitNorm * radialScale + radialDrift);
      const x = cx + Math.cos(p.angle) * dist;
      const y = cy + Math.sin(p.angle) * dist;

      const twinkle = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(p.twinklePhase));
      const alpha = p.baseAlpha * twinkle * (isDark ? 0.78 : 0.56);
      const r = p.size * Math.max(0.75, Math.min(1.25, maxR / 90));
      const col = p.warmTint ? palette.dustHighlight : palette.dustCore;

      // Subtle soft halo on larger motes
      if (r > 1.35) {
        g.fillStyle = rgbaStr(col, alpha * (isDark ? 0.26 : 0.16));
        g.beginPath();
        g.arc(x, y, r * 2.4, 0, Math.PI * 2);
        g.fill();
      }

      g.fillStyle = rgbaStr(col, alpha);
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }

    g.restore();
  };

  const drawProgressRing = (cx, cy, maxR, frac) => {
    const r = maxR * 0.94;
    g.lineWidth = Math.max(1.6, maxR * 0.020);
    g.strokeStyle = rgbaStr(palette.accent, palette.isDark ? 0.14 : 0.11);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();

    if (frac > 0.002) {
      g.strokeStyle = rgbaStr(palette.accent, palette.isDark ? 0.76 : 0.68);
      g.lineCap = 'round';
      g.beginPath();
      g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.stroke();
    }
  };

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    ro.disconnect();
    mo.disconnect();
    if (onKey) document.removeEventListener('keydown', onKey);
  };

  const frame = (ts) => {
    if (destroyed || !card.isConnected) {
      cleanup();
      return;
    }

    const dt = lastTs ? Math.min(0.05, Math.max(0, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;

    if (stage.clientWidth > 0 && stage.clientHeight > 0 &&
        (Math.round(stage.clientWidth) !== cw || Math.round(stage.clientHeight) !== ch)) {
      resizeCanvas();
    }

    colorTick++;
    if (colorTick % 45 === 0) refreshPalette();

    const reducedMotion = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
    let phaseFrac = 0;
    let isHold = false;
    let idleSway = 0;

    if (running) {
      const tech = getTech();
      const phases = tech.phases;
      const p = phases[phaseIdx];
      const prevPhase = phases[(phaseIdx - 1 + phases.length) % phases.length];
      const dur = Math.max(100, p.sec * 1000);
      const elapsed = Math.max(0, ts - phaseStart);
      phaseFrac = Math.min(1, elapsed / dur);

      const deltaScale = p.scale - prevPhase.scale;
      isHold = Math.abs(deltaScale) < 0.02;
      const targetBloom = scaleToBloom(p.scale);

      if (isHold) {
        // Hold (post-inhale OR post-exhale): strictly lock size & bloom — zero pulsation!
        // Only imperceptibly slow rotation (~1.5 deg over 4s) for calm stillness.
        curBloom = phaseStartBloom;
        lotusRot += dt * (reducedMotion ? 0 : 0.0075);
      } else {
        const eased = easeInOutSine(phaseFrac);
        curBloom = phaseStartBloom + (targetBloom - phaseStartBloom) * eased;
        // Subtle directional rotation: unfurl gently on inhale, relax on exhale
        const rotDir = deltaScale > 0 ? 0.075 : -0.052;
        lotusRot += dt * (reducedMotion ? rotDir * 0.2 : rotDir);
      }

      phaseEl.textContent = p.label;
      secEl.textContent = `${Math.max(0.1, (dur - elapsed) / 1000).toFixed(1)}s`;

      if (elapsed >= dur) {
        // Lock final bloom of completed phase before starting next phase
        if (!isHold) curBloom = targetBloom;
        phaseStartBloom = curBloom;
        phaseIdx = (phaseIdx + 1) % phases.length;
        if (phaseIdx === 0) {
          cycles++;
          syncCycles();
          const goal = Number(item.targetCycles) || 0;
          if (goal > 0 && cycles >= goal) {
            resetIdle();
            playSoftChime();
            ctx.toast(`Дыхательная сессия завершена (${goal} ц.)`);
            cycles = 0;
            syncCycles();
          }
        }
        phaseStart = ts;
      }
    } else {
      // Idle ("Готов"): calm resting state with barely perceptible breathing sway
      idleClock += dt;
      swayClock += dt;
      const idleTarget = IDLE_BASE_BLOOM + (reducedMotion ? 0 : 0.038 * Math.sin(idleClock * 0.92));
      const damp = 1 - Math.exp(-dt * 3.0);
      curBloom += (idleTarget - curBloom) * damp;
      idleSway = reducedMotion ? 0 : Math.sin(swayClock * 0.55) * 0.018;
      lotusRot += dt * (reducedMotion ? 0 : 0.022);
    }

    // Smoothly couple dust radius to current bloom without snapping
    const spreadDamp = 1 - Math.exp(-dt * (isHold ? 2.0 : 4.2));
    particleSpread += (curBloom - particleSpread) * spreadDamp;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);

    const cx = cw * 0.5;
    const cy = ch * 0.5;
    const maxR = Math.max(34, Math.min(cw, ch) * 0.45);

    drawDust(cx, cy, maxR, particleSpread, dt, reducedMotion);
    drawLotus(cx, cy, maxR, curBloom, lotusRot, idleSway);

    if (running) {
      drawProgressRing(cx, cy, maxR, phaseFrac);
    }

    raf = requestAnimationFrame(frame);
  };

  stage.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
  stage.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); toggle(); }
  });

  let onKey = null;
  if (expanded) {
    onKey = (e) => {
      if (!document.body.contains(card)) {
        document.removeEventListener('keydown', onKey);
        return;
      }
      if (e.code === 'Space' && !e.target?.closest?.('input, textarea, button')) {
        e.preventDefault();
        toggle();
      }
    };
    document.addEventListener('keydown', onKey);
  }

  card._brCleanup = cleanup;

  resetIdle();
  syncCycles();
  raf = requestAnimationFrame(frame);
}

// =========================================================================
// 6. MARKET TICKER (Compact Dot-Pagination Infographic + Full-Screen Analytics)
// =========================================================================
const MK_TIMEFRAMES = [
  { id: '1D', label: '1D', yahooRange: '1d', yahooInt: '15m', binanceInt: '15m', binanceLim: 48, stepMs: 15 * 60 * 1000, pts: 32 },
  { id: '1W', label: '1W', yahooRange: '5d', yahooInt: '1h', binanceInt: '2h', binanceLim: 60, stepMs: 2 * 3600 * 1000, pts: 40 },
  { id: '1M', label: '1M', yahooRange: '1mo', yahooInt: '1d', binanceInt: '1d', binanceLim: 30, stepMs: 24 * 3600 * 1000, pts: 30 },
  { id: '3M', label: '3M', yahooRange: '3mo', yahooInt: '1d', binanceInt: '1d', binanceLim: 90, stepMs: 24 * 3600 * 1000, pts: 45 },
  { id: '1Y', label: '1Y', yahooRange: '1y', yahooInt: '1wk', binanceInt: '1w', binanceLim: 52, stepMs: 7 * 24 * 3600 * 1000, pts: 52 },
];

const MK_SVG = {
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>',
};

function fmtPrice(val, unit, decimals) {
  if (!Number.isFinite(val)) return '--';
  const num = val.toLocaleString('ru-RU', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  if (unit === '$' || unit === '£' || unit === '¥') return `${unit}${num}`;
  return `${num} ${unit}`;
}

function fmtCompactVol(v, unit = '$') {
  if (!Number.isFinite(v) || v <= 0) return '—';
  const prefix = unit === '$' ? '$' : '';
  if (v >= 1e9) return `${prefix}${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${prefix}${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `${prefix}${(v / 1e3).toFixed(1)}K`;
  return `${prefix}${Math.round(v)}`;
}

function fmtChartTime(ts, tfId) {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return '';
  if (tfId === '1D') return d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (tfId === '1W') return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (tfId === '1Y') return d.toLocaleDateString('ru-RU', { month: 'short', year: '2-digit' });
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function buildFallbackSeries(meta, live, tfId) {
  const tf = MK_TIMEFRAMES.find((t) => t.id === tfId) || MK_TIMEFRAMES[0];
  const basePrice = live && Number.isFinite(live.price) ? live.price : meta.fallback;
  const baseChg = live && Number.isFinite(live.change) ? live.change : meta.change;
  const scale = tfId === '1D' ? 1 : tfId === '1W' ? 2.1 : tfId === '1M' ? 3.8 : tfId === '3M' ? 6.2 : 11.5;
  const startPrice = basePrice / (1 + (baseChg * scale) / 100);
  const count = tf.pts;
  const now = Date.now();
  // Deterministic wave seeded by id + tfId so chart never flickers between re-renders
  let seed = 0;
  const key = `${meta.id}:${tfId}`;
  for (let i = 0; i < key.length; i++) seed = ((seed * 31) + key.charCodeAt(i)) >>> 0;
  const pts = [];
  const amp = Math.abs(basePrice - startPrice) * 0.45 + basePrice * 0.0025 * Math.sqrt(scale);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const linear = startPrice + (basePrice - startPrice) * t;
    const wave = (i === 0 || i === count - 1) ? 0 : (
      Math.sin(t * Math.PI * 3.2 + (seed % 7)) * 0.55 +
      Math.cos(t * Math.PI * 7.4 + (seed % 13)) * 0.30 +
      Math.sin(t * Math.PI * 13.0 + (seed % 5)) * 0.15
    ) * amp * Math.sin(t * Math.PI);
    pts.push({
      t: now - (count - 1 - i) * tf.stepMs,
      v: Math.max(0.0001, linear + wave),
    });
  }
  return pts;
}

function miniSparkSvg(points, up) {
  if (!Array.isArray(points) || points.length < 2) return '';
  const min = Math.min(...points), max = Math.max(...points), span = max - min || 1;
  const w = 68, h = 22;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * w;
    const y = h - 2.5 - ((p - min) / span) * (h - 5);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const col = up ? 'var(--ok, #34d399)' : 'var(--danger, #f87171)';
  return `<svg class="mk-mini-spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <polyline points="${coords}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

function buildSmoothPath(coords) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  if (coords.length === 2) {
    return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)} L ${coords[1].x.toFixed(1)} ${coords[1].y.toFixed(1)}`;
  }
  // Monotone cubic Hermite spline (Fritsch-Carlson) — smooth without overshoot!
  const n = coords.length;
  const dx = new Array(n - 1);
  const dy = new Array(n - 1);
  const m = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = coords[i + 1].x - coords[i].x || 1e-6;
    dy[i] = coords[i + 1].y - coords[i].y;
    m[i] = dy[i] / dx[i];
  }
  const t = new Array(n);
  t[0] = m[0];
  t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (m[i - 1] * m[i] <= 0) t[i] = 0;
    else t[i] = (m[i - 1] + m[i]) * 0.5;
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(m[i]) < 1e-6) {
      t[i] = 0;
      t[i + 1] = 0;
    } else {
      const a = t[i] / m[i];
      const b = t[i + 1] / m[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const s = 3 / h;
        t[i] = s * a * m[i];
        t[i + 1] = s * b * m[i];
      }
    }
  }
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const step = dx[i] / 3;
    const c1x = coords[i].x + step;
    const c1y = coords[i].y + t[i] * step;
    const c2x = coords[i + 1].x - step;
    const c2y = coords[i + 1].y - t[i + 1] * step;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${coords[i + 1].x.toFixed(1)} ${coords[i + 1].y.toFixed(1)}`;
  }
  return d;
}

function buildCompactChartSvg(series, up, uidSuffix, width = 240, height = 88) {
  if (!Array.isArray(series) || series.length < 2) return '';
  const w = Math.max(36, Math.round(width));
  const h = Math.max(16, Math.round(height));
  const vals = series.map((p) => p.v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const pad = (max - min) * 0.14 || (max * 0.005) || 1;
  const lo = min - pad, hi = max + pad, span = hi - lo || 1;
  const isMicro = w < 90 || h < 34;
  const pl = isMicro ? 2 : 4, pr = isMicro ? 4 : 8, pt = isMicro ? 3 : 7, pb = isMicro ? 3 : 7;
  const cw = Math.max(12, w - pl - pr), ch = Math.max(8, h - pt - pb);
  const strokeW = isMicro ? 1.5 : (w >= 260 ? 2.4 : 2);
  const endR = isMicro ? 2.2 : 3.2;
  const haloR = isMicro ? 4 : 6;

  const coords = series.map((p, i) => {
    const x = pl + (i / (series.length - 1)) * cw;
    const y = pt + (1 - (p.v - lo) / span) * ch;
    return { x, y, v: p.v, t: p.t };
  });
  const pathD = buildSmoothPath(coords);
  const first = coords[0], last = coords[coords.length - 1];
  const areaD = `${pathD} L ${last.x.toFixed(1)} ${(pt + ch).toFixed(1)} L ${first.x.toFixed(1)} ${(pt + ch).toFixed(1)} Z`;
  const col = up ? 'var(--ok, #34d399)' : 'var(--danger, #f87171)';
  const gid = `mkc_${uidSuffix}`;
  return `<svg class="mk-hero-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" data-pl="${pl}" data-pr="${pr}" data-pt="${pt}" data-pb="${pb}" data-w="${w}" data-h="${h}">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${col}" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="${col}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <line x1="${pl}" y1="${first.y.toFixed(1)}" x2="${pl + cw}" y2="${first.y.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="3 3" opacity="0.65"/>
    <path d="${areaD}" fill="url(#${gid})"/>
    <path d="${pathD}" fill="none" stroke="${col}" stroke-width="${strokeW}" stroke-linecap="round" stroke-linejoin="round"/>
    <circle class="mk-end-halo" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="${haloR}" fill="${col}" opacity="0.2"/>
    <circle class="mk-end-dot" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="${endR}" fill="${col}"/>
    <line class="mk-xhair-v" x1="0" y1="${pt}" x2="0" y2="${pt + ch}" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="2 2" opacity="0"/>
    <circle class="mk-xhair-dot" cx="0" cy="0" r="${isMicro ? 2.6 : 3.8}" fill="var(--surface)" stroke="${col}" stroke-width="2" opacity="0"/>
  </svg>`;
}

function buildExpandedChartSvg(series, meta, tfId, up, uidSuffix, width = 640, height = 340) {
  if (!Array.isArray(series) || series.length < 2) return '';
  const w = Math.max(200, Math.round(width));
  const h = Math.max(115, Math.round(height));
  const vals = series.map((p) => p.v);
  const min = Math.min(...vals), max = Math.max(...vals);
  const pad = (max - min) * 0.12 || (max * 0.004) || 1;
  const lo = min - pad, hi = max + pad, span = hi - lo || 1;

  // Dynamic right margin for price labels (zero clipping, zero stretching)
  const sampleLbl = hi.toLocaleString('ru-RU', { minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals });
  const pr = Math.max(66, Math.min(92, Math.round(sampleLbl.length * 7.2 + 22)));
  const pl = 10, pt = 16, pb = 28;
  const cw = Math.max(80, w - pl - pr);
  const ch = Math.max(80, h - pt - pb);

  const coords = series.map((p, i) => {
    const x = pl + (i / (series.length - 1)) * cw;
    const y = pt + (1 - (p.v - lo) / span) * ch;
    return { x, y, v: p.v, t: p.t };
  });
  const pathD = buildSmoothPath(coords);
  const first = coords[0], last = coords[coords.length - 1];
  const areaD = `${pathD} L ${last.x.toFixed(1)} ${(pt + ch).toFixed(1)} L ${first.x.toFixed(1)} ${(pt + ch).toFixed(1)} Z`;
  const col = up ? 'var(--ok, #34d399)' : 'var(--danger, #f87171)';
  const gid = `mke_${uidSuffix}`;
  const clipId = `mkclip_${uidSuffix}`;

  // 5 horizontal gridlines & crisp unstretched Y-axis labels
  const yCount = h >= 280 ? 5 : 4;
  const yTicks = Array.from({ length: yCount }, (_, i) => {
    const frac = i / (yCount - 1);
    const y = pt + frac * ch;
    const v = hi - frac * span;
    const lbl = v.toLocaleString('ru-RU', { minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals });
    return `
      <line x1="${pl}" y1="${y.toFixed(1)}" x2="${pl + cw}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-width="1" opacity="0.55"/>
      <text x="${pl + cw + 10}" y="${(y + 3.5).toFixed(1)}" class="mk-axis-txt">${esc(lbl)}</text>
    `;
  }).join('');

  // 5 evenly spaced X-axis time/date ticks
  const xCount = w >= 480 ? 5 : 4;
  const xTicks = Array.from({ length: xCount }, (_, n) => {
    const idx = Math.round((n / (xCount - 1)) * (coords.length - 1));
    const c = coords[idx];
    const anchor = n === 0 ? 'start' : n === xCount - 1 ? 'end' : 'middle';
    return `<text x="${c.x.toFixed(1)}" y="${h - 8}" text-anchor="${anchor}" class="mk-axis-txt">${esc(fmtChartTime(c.t, tfId))}</text>`;
  }).join('');

  // Current price tag pill on the right Y-axis
  const lastLbl = last.v.toLocaleString('ru-RU', { minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals });
  const pillY = Math.max(pt, Math.min(pt + ch - 10, last.y));
  const pillW = pr - 8;

  return `<svg class="mk-big-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" data-pl="${pl}" data-pr="${pr}" data-pt="${pt}" data-pb="${pb}" data-w="${w}" data-h="${h}">
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${col}" stop-opacity="0.26"/>
        <stop offset="70%" stop-color="${col}" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="${col}" stop-opacity="0"/>
      </linearGradient>
      <clipPath id="${clipId}">
        <rect x="${pl}" y="${pt - 4}" width="${cw + 2}" height="${ch + 6}"/>
      </clipPath>
    </defs>
    ${yTicks}
    ${xTicks}
    <line x1="${pl}" y1="${first.y.toFixed(1)}" x2="${pl + cw}" y2="${first.y.toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" stroke-dasharray="4 4" opacity="0.72"/>
    <g clip-path="url(#${clipId})">
      <path d="${areaD}" fill="url(#${gid})"/>
      <path d="${pathD}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </g>
    <circle class="mk-end-halo" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="7.5" fill="${col}" opacity="0.18"/>
    <circle class="mk-end-dot" cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.8" fill="${col}" stroke="var(--surface-elev, var(--surface))" stroke-width="1.5"/>
    <g class="mk-live-tag" transform="translate(${pl + cw + 5}, ${(pillY - 9.5).toFixed(1)})">
      <rect x="0" y="0" width="${pillW}" height="19" rx="5" fill="${col}"/>
      <text x="${(pillW / 2).toFixed(1)}" y="13" text-anchor="middle" class="mk-live-tag-txt">${esc(lastLbl)}</text>
    </g>
    <line class="mk-xhair-v" x1="0" y1="${pt}" x2="0" y2="${pt + ch}" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
    <line class="mk-xhair-h" x1="${pl}" y1="0" x2="${pl + cw}" y2="0" stroke="var(--ink-muted)" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
    <circle class="mk-xhair-dot" cx="0" cy="0" r="4.5" fill="var(--surface)" stroke="${col}" stroke-width="2.2" opacity="0"/>
    <g class="mk-hover-tag" opacity="0" transform="translate(${pl + cw + 5}, 0)">
      <rect x="0" y="-9.5" width="${pillW}" height="19" rx="5" fill="var(--surface-elev)" stroke="var(--border-strong)" stroke-width="1"/>
      <text x="${(pillW / 2).toFixed(1)}" y="3.5" text-anchor="middle" class="mk-hover-tag-txt"></text>
    </g>
  </svg>`;
}

function getMarketPinned(item) {
  const validIds = new Set(MARKET_CATALOG.map((m) => m.id));
  const raw = Array.isArray(item.pinned) && item.pinned.length ? item.pinned.filter((id) => validIds.has(id)) : DEFAULT_MARKET_PINNED;
  return raw.length ? raw : DEFAULT_MARKET_PINNED;
}

function getSeriesFor(item, meta, tfId) {
  const hCache = item.historyCache || {};
  const live = (item.cache || {})[meta.id];
  const entry = hCache[`${meta.id}:${tfId}`];
  if (entry && Array.isArray(entry.points) && entry.points.length >= 2) {
    return entry.points;
  }
  return buildFallbackSeries(meta, live, tfId);
}

export function renderMarket(item, expanded = false) {
  const cache = item.cache || {};
  const pinned = getMarketPinned(item);
  const activeId = MARKET_CATALOG.some((m) => m.id === item.activeId) ? item.activeId : pinned[0];
  const activeMeta = MARKET_CATALOG.find((m) => m.id === activeId) || MARKET_CATALOG[0];
  const activeLive = cache[activeMeta.id] || null;
  const activePrice = activeLive && Number.isFinite(activeLive.price) ? activeLive.price : activeMeta.fallback;
  const activeChg = activeLive && Number.isFinite(activeLive.change) ? activeLive.change : activeMeta.change;
  const activeUp = activeChg >= 0;
  const uidSuffix = esc(String(item.id || 'mk').replace(/[^a-z0-9]/gi, '').slice(0, 8));

  // ---------- COMPACT TILE VIEW (Diagram 1 -> 2: clean header + single infographic + right dot rail) ----------
  if (!expanded) {
    const series = getSeriesFor(item, activeMeta, '1D');
    const vals = series.map((p) => p.v);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const dotIds = pinned.includes(activeMeta.id) ? pinned : [activeMeta.id, ...pinned.slice(0, 6)];

    const dotsHtml = dotIds.map((id) => {
      const m = MARKET_CATALOG.find((x) => x.id === id);
      if (!m) return '';
      const isAct = m.id === activeMeta.id;
      return `<button type="button" class="mk-dot${isAct ? ' active' : ''}" data-dot-id="${esc(m.id)}" title="${esc(m.symbol)} — ${esc(m.name)}" aria-label="${esc(m.symbol)}" aria-pressed="${isAct ? 'true' : 'false'}"></button>`;
    }).join('');

    return `<div class="mk-wrap mk-compact">
      <div class="mk-head">
        <div class="mk-select-slot"></div>
        <div class="mk-head-right">
          <button type="button" class="mk-refresh" title="Обновить котировки" aria-label="Обновить котировки">${MK_SVG.refresh}</button>
        </div>
      </div>
      <div class="mk-compact-stage${activeUp ? ' up' : ' down'}">
        <div class="mk-hero-pane">
          <div class="mk-hero-top">
            <div class="mk-hero-id">
              <span class="mk-hero-sym">${esc(activeMeta.symbol)}</span>
              <span class="mk-hero-name">${esc(activeMeta.name)}</span>
            </div>
            <span class="mk-chg">${activeUp ? '+' : ''}${activeChg.toFixed(2)}%</span>
          </div>
          <div class="mk-hero-price">${esc(fmtPrice(activePrice, activeMeta.unit, activeMeta.decimals))}</div>
          <div class="mk-hero-chart-wrap" data-chart-mode="compact">
            ${buildCompactChartSvg(series, activeUp, uidSuffix)}
            <div class="mk-tooltip" hidden></div>
          </div>
          <div class="mk-hero-range">
            <span>L <b>${esc(fmtPrice(lo, activeMeta.unit, activeMeta.decimals))}</b></span>
            <span>H <b>${esc(fmtPrice(hi, activeMeta.unit, activeMeta.decimals))}</b></span>
          </div>
        </div>
        <div class="mk-dots-rail" role="tablist" aria-label="Быстрое переключение валют (клик или колёсико)">
          ${dotsHtml}
        </div>
      </div>
    </div>`;
  }

  // ---------- EXPANDED FULL-SCREEN ANALYTICS VIEW ----------
  const filter = item.filter || 'all';
  const sortBy = item.sortBy || 'default';
  const tfId = MK_TIMEFRAMES.some((t) => t.id === item.timeframe) ? item.timeframe : '1D';
  const series = getSeriesFor(item, activeMeta, tfId);
  const vals = series.map((p) => p.v);
  const periodOpen = vals[0] || activePrice;
  const periodClose = vals[vals.length - 1] || activePrice;
  const periodLo = Math.min(...vals);
  const periodHi = Math.max(...vals);
  const periodDelta = periodClose - periodOpen;
  const periodPct = tfId === '1D' ? activeChg : (periodOpen ? ((periodClose - periodOpen) / periodOpen) * 100 : activeChg);
  const periodUp = periodPct >= 0;
  const spreadPct = periodLo > 0 ? ((periodHi - periodLo) / periodLo) * 100 : 0;
  const vol = (activeLive && Number.isFinite(activeLive.volume)) ? activeLive.volume : activeMeta.volume;
  const isPinned = pinned.includes(activeMeta.id);

  const tabs = [
    ['all', 'Все'],
    ['fx', 'Мировые FX'],
    ['rub', 'RUB'],
    ['crypto', 'Крипта'],
    ['stocks', 'Акции'],
  ].map(([k, lbl]) => `<button type="button" class="mk-tab${filter === k ? ' active' : ''}" data-f="${k}">${lbl}</button>`).join('');

  const sortHtml = `<div class="exp-filter-pills">
    ${[['default', 'По умолч.'], ['change_desc', 'Рост ↓'], ['change_asc', 'Падение ↑']].map(([k, lbl]) =>
      `<button type="button" class="exp-pill mk-sort-btn${sortBy === k ? ' active' : ''}" data-sort="${k}">${lbl}</button>`
    ).join('')}
  </div>`;

  const tfButtons = MK_TIMEFRAMES.map((t) => (
    `<button type="button" class="mk-tf-btn${tfId === t.id ? ' active' : ''}" data-tf="${t.id}">${t.label}</button>`
  )).join('');

  const enriched = MARKET_CATALOG
    .filter((m) => filter === 'all' || m.group === filter)
    .map((m) => {
      const live = cache[m.id];
      const price = live && Number.isFinite(live.price) ? live.price : m.fallback;
      const chg = live && Number.isFinite(live.change) ? live.change : m.change;
      const spark = live && Array.isArray(live.spark) && live.spark.length >= 2 ? live.spark : m.spark;
      return { m, price, chg, spark, up: chg >= 0, pinned: pinned.includes(m.id) };
    });

  if (sortBy === 'change_desc') enriched.sort((a, b) => b.chg - a.chg);
  else if (sortBy === 'change_asc') enriched.sort((a, b) => a.chg - b.chg);

  const listRows = enriched.map(({ m, price, chg, spark, up, pinned: isPin }) => `
    <div class="mk-list-row${m.id === activeMeta.id ? ' active' : ''}${up ? ' up' : ' down'}" data-mid="${esc(m.id)}" data-search="${esc((m.symbol + ' ' + m.name + ' ' + m.id).toLowerCase())}">
      <button type="button" class="mk-pin-btn${isPin ? ' on' : ''}" data-pin-id="${esc(m.id)}" title="${isPin ? 'Убрать из точек мини-вида' : 'Закрепить в точках мини-вида'}" aria-label="Закрепить ${esc(m.symbol)}">${MK_SVG.star}</button>
      <div class="mk-row-id">
        <span class="mk-row-sym">${esc(m.symbol)}</span>
        <span class="mk-row-name">${esc(m.name)}</span>
      </div>
      ${miniSparkSvg(spark, up)}
      <div class="mk-row-num">
        <span class="mk-row-price">${esc(fmtPrice(price, m.unit, m.decimals))}</span>
        <span class="mk-chg">${up ? '+' : ''}${chg.toFixed(2)}%</span>
      </div>
    </div>
  `).join('');

  const updatedLabel = item.updatedAt
    ? `Обновлено ${new Date(item.updatedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
    : 'Кэш';

  return `<div class="mk-wrap mk-expanded">
    <div class="mk-head mk-exp-head">
      <div class="mk-tabs">${tabs}</div>
      ${sortHtml}
      <div class="mk-exp-meta">
        <span class="mk-updated-at">${esc(updatedLabel)}</span>
        <button type="button" class="mk-refresh" title="Обновить котировки" aria-label="Обновить котировки">${MK_SVG.refresh}</button>
      </div>
    </div>
    ${item._offline ? '<div class="mk-offline">Нет связи с биржей — показаны кэшированные данные</div>' : ''}
    <div class="mk-exp-split">
      <div class="mk-exp-main${periodUp ? ' up' : ' down'}">
        <div class="mk-exp-hero">
          <div class="mk-exp-title-col">
            <div class="mk-exp-sym-row">
              <span class="mk-exp-sym">${esc(activeMeta.symbol)}</span>
              <span class="mk-exp-name">${esc(activeMeta.name)}</span>
              <button type="button" class="mk-pin-pill${isPinned ? ' on' : ''}" data-pin-id="${esc(activeMeta.id)}" title="Показывать эту пару в точках мини-вида">
                ${MK_SVG.star}<span>${isPinned ? 'В мини-виде' : 'В мини-вид'}</span>
              </button>
            </div>
            <div class="mk-exp-price-row">
              <span class="mk-exp-price">${esc(fmtPrice(activePrice, activeMeta.unit, activeMeta.decimals))}</span>
              <span class="mk-chg mk-chg-lg">${periodUp ? '+' : ''}${periodDelta.toLocaleString('ru-RU', { minimumFractionDigits: activeMeta.decimals, maximumFractionDigits: activeMeta.decimals })} (${periodUp ? '+' : ''}${periodPct.toFixed(2)}%)</span>
            </div>
          </div>
          <div class="mk-tf-bar" role="tablist" aria-label="Таймфрейм графика">${tfButtons}</div>
        </div>

        <div class="mk-big-chart-wrap" data-chart-mode="expanded">
          ${buildExpandedChartSvg(series, activeMeta, tfId, periodUp, uidSuffix)}
          <div class="mk-tooltip mk-tooltip-exp" hidden></div>
        </div>

        <div class="mk-kpi-strip">
          <div class="mk-kpi">
            <span class="mk-kpi-lbl">Максимум (${esc(tfId)})</span>
            <b class="mk-kpi-val">${esc(fmtPrice(periodHi, activeMeta.unit, activeMeta.decimals))}</b>
          </div>
          <div class="mk-kpi">
            <span class="mk-kpi-lbl">Минимум (${esc(tfId)})</span>
            <b class="mk-kpi-val">${esc(fmtPrice(periodLo, activeMeta.unit, activeMeta.decimals))}</b>
          </div>
          <div class="mk-kpi">
            <span class="mk-kpi-lbl">Изменение (${esc(tfId)})</span>
            <b class="mk-kpi-val ${periodUp ? 'is-up' : 'is-down'}">${periodUp ? '+' : ''}${periodPct.toFixed(2)}%</b>
          </div>
          <div class="mk-kpi">
            <span class="mk-kpi-lbl">${vol ? 'Объём 24ч' : 'Волатильность'}</span>
            <b class="mk-kpi-val">${vol ? esc(fmtCompactVol(vol, activeMeta.unit)) : `${spreadPct.toFixed(2)}%`}</b>
          </div>
        </div>
      </div>

      <aside class="mk-exp-rail">
        <div class="mk-rail-search">
          ${MK_SVG.search}
          <input type="text" class="mk-search-inp" placeholder="Поиск пары (EUR, JPY, BTC, RUB…)" aria-label="Поиск валютной пары">
        </div>
        <div class="mk-list">${listRows}</div>
      </aside>
    </div>
  </div>`;
}

async function fetchMarketRates() {
  const out = {};
  const tasks = [];

  // 1. Open Exchange Rates API (global FX cross-rates: EUR, GBP, JPY, CHF, CNY, RUB vs USD)
  tasks.push((async () => {
    try {
      const r = await fetch('https://open.er-api.com/v6/latest/USD');
      if (!r.ok) return;
      const d = await r.json();
      const rates = d && d.rates;
      if (!rates) return;
      for (const m of MARKET_CATALOG) {
        if (!m.erPair) continue;
        const [base, quote] = m.erPair;
        const rBase = base === 'USD' ? 1 : rates[base];
        const rQuote = quote === 'USD' ? 1 : rates[quote];
        if (Number.isFinite(rBase) && Number.isFinite(rQuote) && rBase > 0) {
          const price = rQuote / rBase;
          if (!out[m.id]) {
            const prev = m.fallback || price;
            const chg = prev ? ((price - prev) / prev) * 100 : 0;
            out[m.id] = { price, change: Number.isFinite(chg) && Math.abs(chg) < 25 ? chg : m.change, spark: m.spark };
          }
        }
      }
    } catch (_) { /* ignore */ }
  })());

  // 2. CBR Daily (precise RUB official daily delta)
  tasks.push((async () => {
    try {
      const r = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
      if (!r.ok) return;
      const d = await r.json();
      const v = d.Valute || {};
      for (const m of MARKET_CATALOG) {
        if (!m.cbr || !v[m.cbr] || !v[m.cbr].Value) continue;
        const cur = v[m.cbr].Value / (v[m.cbr].Nominal || 1);
        const prev = (v[m.cbr].Previous || cur) / (v[m.cbr].Nominal || 1);
        const chg = prev ? ((cur - prev) / prev) * 100 : 0;
        out[m.id] = {
          price: cur,
          change: chg,
          spark: [prev, (prev * 0.65 + cur * 0.35), (prev * 0.35 + cur * 0.65), cur],
        };
      }
    } catch (_) { /* ignore */ }
  })());

  // 3. Binance 24hr tickers (crypto + volume + high/low)
  tasks.push((async () => {
    try {
      const binItems = MARKET_CATALOG.filter((m) => m.binance);
      const syms = encodeURIComponent(JSON.stringify(binItems.map((m) => m.binance)));
      const r = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${syms}`);
      if (!r.ok) return;
      const arr = await r.json();
      if (!Array.isArray(arr)) return;
      for (const row of arr) {
        const meta = binItems.find((m) => m.binance === row.symbol);
        if (!meta) continue;
        let p = parseFloat(row.lastPrice);
        let o = parseFloat(row.openPrice);
        let hi = parseFloat(row.highPrice);
        let lo = parseFloat(row.lowPrice);
        let chg = parseFloat(row.priceChangePercent);
        const vol = parseFloat(row.quoteVolume);
        if (!Number.isFinite(p) || p <= 0) continue;
        if (meta.invertBinance) {
          p = 1 / p; o = o > 0 ? 1 / o : p; hi = hi > 0 ? 1 / hi : p; lo = lo > 0 ? 1 / lo : p; chg = -chg;
        }
        out[meta.id] = {
          price: p,
          change: Number.isFinite(chg) ? chg : 0,
          volume: Number.isFinite(vol) ? vol : meta.volume,
          spark: [o, lo, (o + hi) / 2, hi, p],
        };
      }
    } catch (_) { /* ignore */ }
  })());

  await Promise.allSettled(tasks);

  // Derive USDT/RUB from USD/RUB * USDT/USD
  if (out.USDRUB) {
    const usdt = out.USDT ? out.USDT.price : 1.0002;
    out.USDTRUB = {
      price: out.USDRUB.price * usdt * 1.004,
      change: out.USDRUB.change,
      spark: (out.USDRUB.spark || []).map((v) => v * usdt * 1.004),
    };
  }

  return out;
}

async function fetchMarketHistory(meta, tfId) {
  const tf = MK_TIMEFRAMES.find((t) => t.id === tfId) || MK_TIMEFRAMES[0];

  // Try Binance Klines for crypto first
  if (meta.binance) {
    try {
      const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(meta.binance)}&interval=${tf.binanceInt}&limit=${tf.binanceLim}`);
      if (r.ok) {
        const rows = await r.json();
        if (Array.isArray(rows) && rows.length >= 2) {
          const pts = rows.map((row) => {
            const close = parseFloat(row[4]);
            return { t: Number(row[0]), v: meta.invertBinance && close > 0 ? (1 / close) : close };
          }).filter((p) => Number.isFinite(p.v) && p.v > 0);
          if (pts.length >= 2) return pts;
        }
      }
    } catch (_) { /* fallback to yahoo */ }
  }

  // Try Yahoo Finance chart API for FX, RUB, Stocks
  const yahooSym = meta.yahoo || (meta.derivedUsdtRub ? 'USDRUB=X' : null);
  if (yahooSym) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?range=${tf.yahooRange}&interval=${tf.yahooInt}`);
      if (r.ok) {
        const d = await r.json();
        const res = d?.chart?.result?.[0];
        const ts = res?.timestamp || [];
        const closes = res?.indicators?.quote?.[0]?.close || [];
        const mult = meta.derivedUsdtRub ? 1.004 : 1;
        const pts = [];
        for (let i = 0; i < ts.length; i++) {
          const v = closes[i];
          if (Number.isFinite(v) && v > 0) pts.push({ t: ts[i] * 1000, v: v * mult });
        }
        if (pts.length >= 2) return pts;
      }
    } catch (_) { /* ignore */ }
  }

  return null;
}

export function attachMarket(card, item, ctx, expanded = false) {
  const wrap = card.querySelector('.mk-wrap');
  if (!wrap) return;
  const refreshBtn = wrap.querySelector('.mk-refresh');
  const pinned = getMarketPinned(item);
  const activeId = MARKET_CATALOG.some((m) => m.id === item.activeId) ? item.activeId : pinned[0];
  const activeMeta = MARKET_CATALOG.find((m) => m.id === activeId) || MARKET_CATALOG[0];
  const tfId = expanded && MK_TIMEFRAMES.some((t) => t.id === item.timeframe) ? item.timeframe : '1D';

  const rerender = () => {
    if (ctx.rerenderCard) { ctx.rerenderCard(item); return; }
    const body = card.querySelector('.card-body');
    if (body) {
      body.innerHTML = renderMarket(item, expanded);
      attachMarket(card, item, ctx, expanded);
    }
  };

  // Pixel-exact ResizeObserver SVG renderer + Interactive Crosshair & Tooltip (Zero distortion!)
  const bindChartHover = (chartWrap, series, meta, curTf) => {
    if (!chartWrap || !series || series.length < 2) return;
    const isExp = chartWrap.dataset.chartMode === 'expanded';
    const uidSuffix = esc(String(item.id || 'mk').replace(/[^a-z0-9]/gi, '').slice(0, 8));
    const vals = series.map((p) => p.v);
    const min = Math.min(...vals), max = Math.max(...vals);
    let pad = (max - min) * (isExp ? 0.12 : 0.14) || (max * 0.005) || 1;
    let lo = min - pad, hi = max + pad, span = hi - lo || 1;
    const openVal = series[0].v;
    const closeVal = series[series.length - 1].v;
    const isUp = isExp
      ? (curTf === '1D' ? ((item.cache?.[meta.id]?.change ?? meta.change) >= 0) : (closeVal >= openVal))
      : ((item.cache?.[meta.id]?.change ?? meta.change) >= 0);

    let metrics = { vbW: isExp ? 640 : 240, vbH: isExp ? 340 : 88, pl: 10, pr: 68, pt: 16, pb: 28, cw: 562, ch: 296 };

    const syncSvgMetrics = () => {
      const svg = chartWrap.querySelector('svg');
      if (!svg) return;
      const isDetailedSvg = isExp || svg.classList.contains('mk-big-svg');
      pad = (max - min) * (isDetailedSvg ? 0.12 : 0.14) || (max * (isDetailedSvg ? 0.004 : 0.005)) || 1;
      lo = min - pad;
      hi = max + pad;
      span = hi - lo || 1;
      const vbW = +(svg.dataset.w || (isDetailedSvg ? 640 : 240));
      const vbH = +(svg.dataset.h || (isDetailedSvg ? 340 : 88));
      const pl = +(svg.dataset.pl || (isDetailedSvg ? 10 : 4));
      const pr = +(svg.dataset.pr || (isDetailedSvg ? 68 : 8));
      const pt = +(svg.dataset.pt || (isDetailedSvg ? 16 : 7));
      const pb = +(svg.dataset.pb || (isDetailedSvg ? 28 : 7));
      metrics = { vbW, vbH, pl, pr, pt, pb, cw: vbW - pl - pr, ch: vbH - pt - pb };
    };

    let lastW = 0, lastH = 0;
    const rebuildForSize = () => {
      const rect = chartWrap.getBoundingClientRect();
      const rw = Math.round(rect.width);
      const rh = Math.round(rect.height);
      if (rw < 20 || rh < 12) return;
      if (Math.abs(rw - lastW) < 2 && Math.abs(rh - lastH) < 2) return;
      lastW = rw;
      lastH = rh;
      const tip = chartWrap.querySelector('.mk-tooltip');
      const useDetailed = isExp || (rw >= 280 && rh >= 130);
      const svgMarkup = useDetailed
        ? buildExpandedChartSvg(series, meta, curTf, isUp, uidSuffix, rw, rh)
        : buildCompactChartSvg(series, isUp, uidSuffix, rw, rh);
      const oldSvg = chartWrap.querySelector('svg');
      if (oldSvg) {
        oldSvg.outerHTML = svgMarkup;
      } else if (tip) {
        tip.insertAdjacentHTML('beforebegin', svgMarkup);
      } else {
        chartWrap.insertAdjacentHTML('afterbegin', svgMarkup);
      }
      syncSvgMetrics();
    };

    syncSvgMetrics();
    requestAnimationFrame(rebuildForSize);

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => rebuildForSize());
      ro.observe(chartWrap);
      const prevCleanup = card._cleanup;
      card._cleanup = () => {
        try { ro.disconnect(); } catch (_) {}
        if (typeof prevCleanup === 'function') prevCleanup();
      };
    }

    const onMove = (e) => {
      const svg = chartWrap.querySelector('svg');
      const tip = chartWrap.querySelector('.mk-tooltip');
      const vLine = svg?.querySelector('.mk-xhair-v');
      const hLine = svg?.querySelector('.mk-xhair-h');
      const dot = svg?.querySelector('.mk-xhair-dot');
      const hoverTag = svg?.querySelector('.mk-hover-tag');
      const hoverTagTxt = svg?.querySelector('.mk-hover-tag-txt');
      if (!svg || !tip || !vLine || !dot) return;

      const rect = svg.getBoundingClientRect();
      if (!rect.width) return;
      const { vbW, pl, pt, cw, ch } = metrics;
      const rx = (e.clientX - rect.left) / rect.width;
      const svgX = rx * vbW;
      const frac = Math.max(0, Math.min(1, (svgX - pl) / cw));
      const idx = Math.round(frac * (series.length - 1));
      const ptData = series[idx];
      if (!ptData) return;

      const cx = pl + (idx / (series.length - 1)) * cw;
      const cy = pt + (1 - (ptData.v - lo) / span) * ch;
      vLine.setAttribute('x1', cx.toFixed(1));
      vLine.setAttribute('x2', cx.toFixed(1));
      vLine.setAttribute('opacity', '0.85');
      if (hLine) {
        hLine.setAttribute('y1', cy.toFixed(1));
        hLine.setAttribute('y2', cy.toFixed(1));
        hLine.setAttribute('opacity', '0.55');
      }
      dot.setAttribute('cx', cx.toFixed(1));
      dot.setAttribute('cy', cy.toFixed(1));
      dot.setAttribute('opacity', '1');

      if (hoverTag && hoverTagTxt) {
        const clampedY = Math.max(pt, Math.min(pt + ch, cy));
        hoverTag.setAttribute('transform', `translate(${(pl + cw + 5).toFixed(1)}, ${clampedY.toFixed(1)})`);
        hoverTagTxt.textContent = ptData.v.toLocaleString('ru-RU', { minimumFractionDigits: meta.decimals, maximumFractionDigits: meta.decimals });
        hoverTag.setAttribute('opacity', '1');
      }

      const diffPct = openVal ? ((ptData.v - openVal) / openVal) * 100 : 0;
      const sign = diffPct >= 0 ? '+' : '';
      tip.innerHTML = `<b>${esc(fmtPrice(ptData.v, meta.unit, meta.decimals))}</b><span>${esc(fmtChartTime(ptData.t, curTf))} · ${sign}${diffPct.toFixed(2)}%</span>`;
      tip.hidden = false;

      const pxX = (cx / vbW) * rect.width;
      const tipW = tip.offsetWidth || 128;
      const left = Math.max(6, Math.min(rect.width - tipW - 6, pxX - tipW / 2));
      tip.style.left = `${left}px`;
      tip.style.top = isExp ? '6px' : '2px';
    };

    const onLeave = () => {
      const svg = chartWrap.querySelector('svg');
      const tip = chartWrap.querySelector('.mk-tooltip');
      svg?.querySelector('.mk-xhair-v')?.setAttribute('opacity', '0');
      svg?.querySelector('.mk-xhair-h')?.setAttribute('opacity', '0');
      svg?.querySelector('.mk-xhair-dot')?.setAttribute('opacity', '0');
      svg?.querySelector('.mk-hover-tag')?.setAttribute('opacity', '0');
      if (tip) tip.hidden = true;
    };

    chartWrap.addEventListener('pointermove', onMove);
    chartWrap.addEventListener('pointerleave', onLeave);
  };

  // Mount "Выбор" select in compact mode
  if (!expanded) {
    const slot = wrap.querySelector('.mk-select-slot');
    if (slot) {
      const mapMarketCat = (group) => (group === 'crypto' ? 'crypto' : group === 'stocks' ? 'stocks' : 'currency');
      const sel = createGlassSelect({
        compact: true,
        title: 'Выбрать валютную пару или актив',
        value: activeMeta.id,
        searchable: true,
        searchPlaceholder: 'Тикер или название…',
        maxHeight: 260,
        menuClass: 'mk-select-menu',
        categories: [
          { id: 'all', label: 'Все' },
          { id: 'currency', label: 'Валюты' },
          { id: 'crypto', label: 'Крипта' },
          { id: 'stocks', label: 'Акции' },
        ],
        initialCategory: 'all',
        options: MARKET_CATALOG.map((m) => ({
          value: m.id,
          label: m.symbol,
          sub: m.name,
          cat: mapMarketCat(m.group),
        })),
        onChange: (val) => {
          item.activeId = val;
          ctx.saveOnly();
          rerender();
        },
      });
      slot.appendChild(sel);
    }

    // Dot click switcher
    wrap.querySelectorAll('.mk-dot').forEach((dot) => {
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextId = dot.dataset.dotId;
        if (nextId && nextId !== item.activeId) {
          item.activeId = nextId;
          ctx.saveOnly();
          rerender();
        }
      });
    });

    // Mouse wheel switching on compact stage & dot rail (throttled)
    const stage = wrap.querySelector('.mk-compact-stage');
    let lastWheel = 0;
    stage?.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaY) < 4) return;
      e.preventDefault();
      e.stopPropagation();
      const now = Date.now();
      if (now - lastWheel < 150) return;
      lastWheel = now;
      const dotIds = pinned.includes(activeMeta.id) ? pinned : [activeMeta.id, ...pinned.slice(0, 6)];
      const curIdx = Math.max(0, dotIds.indexOf(activeMeta.id));
      const dir = e.deltaY > 0 ? 1 : -1;
      const nextIdx = (curIdx + dir + dotIds.length) % dotIds.length;
      item.activeId = dotIds[nextIdx];
      ctx.saveOnly();
      rerender();
    }, { passive: false });

    bindChartHover(wrap.querySelector('.mk-hero-chart-wrap'), getSeriesFor(item, activeMeta, '1D'), activeMeta, '1D');
  } else {
    // Expanded mode interactions
    wrap.querySelectorAll('.mk-tab').forEach((t) => t.addEventListener('click', (e) => {
      e.stopPropagation();
      item.filter = t.dataset.f;
      ctx.saveOnly();
      rerender();
    }));

    wrap.querySelectorAll('.mk-sort-btn').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      item.sortBy = b.dataset.sort;
      ctx.saveOnly();
      rerender();
    }));

    wrap.querySelectorAll('.mk-tf-btn').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      item.timeframe = b.dataset.tf;
      ctx.saveOnly();
      rerender();
    }));

    // Select pair from right list
    wrap.querySelectorAll('.mk-list-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.mk-pin-btn')) return;
        e.stopPropagation();
        item.activeId = row.dataset.mid;
        ctx.saveOnly();
        rerender();
      });
    });

    // Pin / Unpin for compact dot-switcher
    wrap.querySelectorAll('[data-pin-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const pid = btn.dataset.pinId;
        const cur = [...getMarketPinned(item)];
        const idx = cur.indexOf(pid);
        if (idx >= 0) {
          if (cur.length <= 2) { ctx.toast('Минимум 2 пары в мини-виде'); return; }
          cur.splice(idx, 1);
        } else {
          if (cur.length >= 9) { ctx.toast('Максимум 9 точек в мини-виде'); return; }
          cur.push(pid);
        }
        item.pinned = cur;
        ctx.saveOnly();
        rerender();
      });
    });

    // Integrated right-rail search
    const searchInp = wrap.querySelector('.mk-search-inp');
    searchInp?.addEventListener('pointerdown', (e) => e.stopPropagation());
    searchInp?.addEventListener('input', () => {
      const q = searchInp.value.trim().toLowerCase();
      wrap.querySelectorAll('.mk-list-row').forEach((r) => {
        r.style.display = (!q || (r.dataset.search || '').includes(q)) ? '' : 'none';
      });
    });

    bindChartHover(wrap.querySelector('.mk-big-chart-wrap'), getSeriesFor(item, activeMeta, tfId), activeMeta, tfId);

    // Fetch real timeframe history for active pair if stale (>15 min)
    const histKey = `${activeMeta.id}:${tfId}`;
    const existingHist = (item.historyCache || {})[histKey];
    const histStale = !existingHist || (Date.now() - (existingHist.ts || 0)) > 15 * 60 * 1000;
    if (histStale) {
      fetchMarketHistory(activeMeta, tfId).then((pts) => {
        if (!pts || pts.length < 2) return;
        if (!item.historyCache) item.historyCache = {};
        item.historyCache[histKey] = { ts: Date.now(), points: pts };
        ctx.saveOnly();
        if (card.isConnected && item.activeId === activeMeta.id && (item.timeframe || '1D') === tfId) {
          rerender();
        }
      }).catch(() => {});
    }
  }

  // Live quotes loader (10 min cache)
  const load = async (force = false) => {
    const stale = !item.updatedAt || (Date.now() - item.updatedAt) > 10 * 60 * 1000;
    if (!force && !stale && item.cache) return;
    refreshBtn?.classList.add('spin');
    try {
      const fresh = await fetchMarketRates();
      if (Object.keys(fresh).length) {
        item.cache = { ...(item.cache || {}), ...fresh };
        item.updatedAt = Date.now();
        item._offline = false;
        ctx.saveOnly();
        if (card.isConnected) rerender();
      } else if (force) {
        item._offline = true;
        if (card.isConnected) rerender();
      }
    } catch (_) {
      if (force) {
        item._offline = true;
        if (card.isConnected) rerender();
      }
    } finally {
      refreshBtn?.classList.remove('spin');
    }
  };

  refreshBtn?.addEventListener('click', (e) => { e.stopPropagation(); load(true); });
  load(false);
}

// =========================================================================
// 7. THEME-ADAPTIVE PING-PONG MINI-GAME (Horizontal & Vertical)
// =========================================================================
export function renderPingPong(item) {
  const vert = item.orientation === 'vertical';
  const title = item.label && item.label !== 'Nothing Pong' ? item.label : 'Ping-Pong';
  return `<div class="pp-wrap" data-orient="${vert ? 'vertical' : 'horizontal'}">
    <div class="pp-hud">
      <div class="pp-brand">${esc(title)}</div>
      <div class="pp-controls">
        <button type="button" class="pp-btn pp-orient" title="Сменить ориентацию (горизонтальная / вертикальная)">${vert ? '⇅ Верт.' : '⇄ Гориз.'}</button>
        <button type="button" class="pp-btn pp-play">Старт</button>
      </div>
    </div>
    <div class="pp-stage">
      <canvas class="pp-canvas"></canvas>
      <div class="pp-overlay">
        <div class="pp-score-big">00 : 00</div>
        <div class="pp-sub">Мышь или клавиши ${vert ? 'A/D · ←/→' : 'W/S · ↑/↓'}</div>
      </div>
    </div>
  </div>`;
}

export function attachPingPong(card, item, ctx) {
  const wrap = card.querySelector('.pp-wrap');
  const stage = wrap?.querySelector('.pp-stage');
  const canvas = wrap?.querySelector('.pp-canvas');
  const playBtn = wrap?.querySelector('.pp-play');
  const orientBtn = wrap?.querySelector('.pp-orient');
  const overlay = wrap?.querySelector('.pp-overlay');
  const scoreBig = wrap?.querySelector('.pp-score-big');
  if (!wrap || !stage || !canvas) return;

  const g = canvas.getContext('2d');
  let vert = item.orientation === 'vertical';
  let running = false;
  let raf = 0;
  let pScore = 0, aiScore = 0;
  let playerPos = 0.5, aiPos = 0.5;
  let ball = { x: 0.5, y: 0.5, vx: 0.0085, vy: 0.0055 };
  let sparks = [];
  const keys = new Set();

  const resize = () => {
    const r = stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(40, Math.floor(r.width * dpr));
    canvas.height = Math.max(40, Math.floor(r.height * dpr));
    draw();
  };

  const resetBall = (dir = 1) => {
    const ang = (Math.random() * 0.7 - 0.35);
    const spd = 0.0095;
    if (vert) ball = { x: 0.5, y: 0.5, vx: Math.sin(ang) * spd, vy: Math.cos(ang) * spd * dir };
    else ball = { x: 0.5, y: 0.5, vx: Math.cos(ang) * spd * dir, vy: Math.sin(ang) * spd };
  };

  const spawnSparks = (x, y) => {
    for (let i = 0; i < 8; i++) {
      sparks.push({ x, y, vx: (Math.random() - 0.5) * 0.018, vy: (Math.random() - 0.5) * 0.018, life: 1 });
    }
  };

  const readTheme = () => {
    const cs = getComputedStyle(card);
    const val = (k, fb) => (cs.getPropertyValue(k) || '').trim() || fb;
    return {
      accent: val('--accent', '#6E5CB4'),
      ink: val('--ink', '#2B2520'),
      muted: val('--ink-muted', '#65594E'),
      border: val('--border-strong', 'rgba(128,128,128,0.28)'),
      mono: val('--mono', '"JetBrains Mono", monospace'),
    };
  };

  const draw = () => {
    const w = canvas.width, h = canvas.height;
    const t = readTheme();
    g.clearRect(0, 0, w, h);

    // Subtle court center line & center ring using active theme border token
    g.save();
    g.strokeStyle = t.border;
    g.globalAlpha = 0.55;
    g.lineWidth = Math.max(1.5, Math.min(w, h) * 0.006);
    g.setLineDash([5, 7]);
    g.beginPath();
    if (vert) { g.moveTo(12, h / 2); g.lineTo(w - 12, h / 2); }
    else { g.moveTo(w / 2, 12); g.lineTo(w / 2, h - 12); }
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 0.28;
    g.beginPath();
    g.arc(w / 2, h / 2, Math.max(14, Math.min(w, h) * 0.11), 0, Math.PI * 2);
    g.stroke();
    g.restore();

    if (running) {
      g.save();
      g.fillStyle = t.muted;
      g.globalAlpha = 0.42;
      g.font = `700 ${Math.max(18, Math.floor(Math.min(w, h) * 0.16))}px ${t.mono}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (vert) {
        g.fillText(String(aiScore).padStart(2, '0'), w * 0.5, h * 0.28);
        g.fillText(String(pScore).padStart(2, '0'), w * 0.5, h * 0.72);
      } else {
        g.fillText(String(pScore).padStart(2, '0'), w * 0.28, h * 0.5);
        g.fillText(String(aiScore).padStart(2, '0'), w * 0.72, h * 0.5);
      }
      g.restore();
    }

    const padLen = 0.22;
    const padThick = Math.max(5, Math.min(w, h) * 0.025);
    const padRad = Math.min(5, padThick / 2);
    if (vert) {
      const pw = w * padLen;
      g.fillStyle = t.accent;
      g.beginPath();
      g.roundRect(playerPos * w - pw / 2, h - padThick - 12, pw, padThick, padRad);
      g.fill();
      g.fillStyle = t.ink;
      g.beginPath();
      g.roundRect(aiPos * w - pw / 2, 12, pw, padThick, padRad);
      g.fill();
    } else {
      const ph = h * padLen;
      g.fillStyle = t.accent;
      g.beginPath();
      g.roundRect(12, playerPos * h - ph / 2, padThick, ph, padRad);
      g.fill();
      g.fillStyle = t.ink;
      g.beginPath();
      g.roundRect(w - padThick - 12, aiPos * h - ph / 2, padThick, ph, padRad);
      g.fill();
    }

    for (const sp of sparks) {
      g.save();
      g.fillStyle = t.accent;
      g.globalAlpha = Math.max(0, sp.life);
      g.beginPath();
      g.arc(sp.x * w, sp.y * h, 2.4, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }

    const br = Math.max(4.5, Math.min(w, h) * 0.026);
    g.save();
    g.shadowColor = t.accent;
    g.shadowBlur = 8;
    g.fillStyle = t.accent;
    g.beginPath();
    g.arc(ball.x * w, ball.y * h, br, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };

  const tick = () => {
    if (!running || !card.isConnected) { running = false; return; }
    if (vert) {
      if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) playerPos -= 0.022;
      if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) playerPos += 0.022;
    } else {
      if (keys.has('ArrowUp') || keys.has('w') || keys.has('W')) playerPos -= 0.022;
      if (keys.has('ArrowDown') || keys.has('s') || keys.has('S')) playerPos += 0.022;
    }
    playerPos = Math.max(0.12, Math.min(0.88, playerPos));

    const target = vert ? ball.x : ball.y;
    aiPos += (target - aiPos) * 0.095;
    aiPos = Math.max(0.12, Math.min(0.88, aiPos));

    ball.x += ball.vx;
    ball.y += ball.vy;

    if (vert) {
      if (ball.x <= 0.03 || ball.x >= 0.97) { ball.vx *= -1; ball.x = Math.max(0.03, Math.min(0.97, ball.x)); }
      if (ball.y >= 0.91 && ball.vy > 0 && Math.abs(ball.x - playerPos) < 0.14) {
        ball.vy = -Math.min(0.022, Math.abs(ball.vy) * 1.05);
        ball.vx += (ball.x - playerPos) * 0.04;
        spawnSparks(ball.x, 0.91);
      }
      if (ball.y <= 0.09 && ball.vy < 0 && Math.abs(ball.x - aiPos) < 0.14) {
        ball.vy = Math.min(0.022, Math.abs(ball.vy) * 1.04);
        ball.vx += (ball.x - aiPos) * 0.03;
        spawnSparks(ball.x, 0.09);
      }
      if (ball.y > 1.02) { aiScore++; resetBall(-1); }
      if (ball.y < -0.02) { pScore++; resetBall(1); }
    } else {
      if (ball.y <= 0.03 || ball.y >= 0.97) { ball.vy *= -1; ball.y = Math.max(0.03, Math.min(0.97, ball.y)); }
      if (ball.x <= 0.08 && ball.vx < 0 && Math.abs(ball.y - playerPos) < 0.14) {
        ball.vx = Math.min(0.022, Math.abs(ball.vx) * 1.05);
        ball.vy += (ball.y - playerPos) * 0.04;
        spawnSparks(0.08, ball.y);
      }
      if (ball.x >= 0.92 && ball.vx > 0 && Math.abs(ball.y - aiPos) < 0.14) {
        ball.vx = -Math.min(0.022, Math.abs(ball.vx) * 1.04);
        ball.vy += (ball.y - aiPos) * 0.03;
        spawnSparks(0.92, ball.y);
      }
      if (ball.x < -0.02) { aiScore++; resetBall(1); }
      if (ball.x > 1.02) { pScore++; resetBall(-1); }
    }

    sparks.forEach((s) => { s.x += s.vx; s.y += s.vy; s.life -= 0.05; });
    sparks = sparks.filter((s) => s.life > 0);

    draw();
    raf = requestAnimationFrame(tick);
  };

  stage.addEventListener('pointermove', (e) => {
    if (!running) return;
    const r = stage.getBoundingClientRect();
    if (vert) playerPos = Math.max(0.12, Math.min(0.88, (e.clientX - r.left) / r.width));
    else playerPos = Math.max(0.12, Math.min(0.88, (e.clientY - r.top) / r.height));
  });

  card.tabIndex = 0;
  if (card._ppKeyDown) card.removeEventListener('keydown', card._ppKeyDown);
  if (card._ppKeyUp) card.removeEventListener('keyup', card._ppKeyUp);
  card._ppKeyDown = (e) => {
    if (!running) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 's', 'a', 'd', 'W', 'S', 'A', 'D'].includes(e.key)) {
      e.preventDefault();
      keys.add(e.key);
    }
  };
  card._ppKeyUp = (e) => keys.delete(e.key);
  card.addEventListener('keydown', card._ppKeyDown);
  card.addEventListener('keyup', card._ppKeyUp);

  playBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (running) {
      running = false;
      cancelAnimationFrame(raf);
      playBtn.textContent = 'Старт';
      playBtn.classList.remove('active');
      scoreBig.textContent = `${String(pScore).padStart(2, '0')} : ${String(aiScore).padStart(2, '0')}`;
      overlay.hidden = false;
    } else {
      running = true;
      playBtn.textContent = 'Пауза';
      playBtn.classList.add('active');
      overlay.hidden = true;
      card.focus();
      if (Math.abs(ball.vx) < 0.001 && Math.abs(ball.vy) < 0.001) resetBall(1);
      raf = requestAnimationFrame(tick);
    }
  });

  orientBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    running = false;
    cancelAnimationFrame(raf);
    vert = !vert;
    item.orientation = vert ? 'vertical' : 'horizontal';
    ctx.saveOnly();
    const body = card.querySelector('.card-body');
    if (body) {
      body.innerHTML = renderPingPong(item);
      attachPingPong(card, item, ctx);
    }
  });

  resetBall(1);
  resize();
  if (card._ppRo) { card._ppRo.disconnect(); card._ppRo = null; }
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => {
      if (!card.isConnected) { ro.disconnect(); return; }
      resize();
    });
    ro.observe(stage);
    card._ppRo = ro;
  }
  if (card._ppMo) { card._ppMo.disconnect(); card._ppMo = null; }
  if (window.MutationObserver) {
    const mo = new MutationObserver(() => {
      if (!card.isConnected) { mo.disconnect(); return; }
      requestAnimationFrame(draw);
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-palette'] });
    card._ppMo = mo;
  }
  if (card._ppHoverRedraw) {
    card.removeEventListener('mouseenter', card._ppHoverRedraw);
    card.removeEventListener('mouseleave', card._ppHoverRedraw);
  }
  card._ppHoverRedraw = () => requestAnimationFrame(draw);
  card.addEventListener('mouseenter', card._ppHoverRedraw);
  card.addEventListener('mouseleave', card._ppHoverRedraw);
}

// =========================================================================
// 8. AMBIENT SOUND MIXER (100% Offline Web Audio API — 6 Channels, 3 Presets)
// =========================================================================
const AMBIENT_CHANNELS = [
  { id: 'rain',  label: 'Дождь',      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16 13a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 6.2 6.8 3.5 3.5 0 0 0 7 13h9Z"/><path d="M8 17l-1 3M12 17l-1 3M16 17l-1 3"/></svg>' },
  { id: 'brown', label: 'Коричневый', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 15c2-5 4-5 6 0s4 5 6 0 4-5 6 0 2 2 2 0"/></svg>' },
  { id: 'fire',  label: 'Камин',      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21c4 0 7-3 7-7 0-3.2-2-5.6-3.8-7.5-.3 1.4-1.2 2.4-2.3 2.8.4-2.6-.5-5-2.4-6.8-.2 2.2-1.5 3.8-3 5.2C5.9 9.2 5 11.3 5 14c0 4 3 7 7 7Z"/></svg>' },
  { id: 'wind',  label: 'Океан',      icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h11a3 3 0 1 0-2.8-4"/><path d="M3 12h15a3 3 0 1 1-2.8 4"/><path d="M3 16h8a2.5 2.5 0 1 1-2.3 3.4"/></svg>' },
  { id: 'pink',  label: 'Розовый',    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 12h2M7 9v6M11 6v12M15 8v8M19 10v4"/></svg>' },
  { id: 'white', label: 'Белый шум',  icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 12h1M6 7v10M9 4v16M12 8v8M15 5v14M18 9v6M21 12h-1"/></svg>' },
];

const AMBIENT_PRESETS = [
  { id: 'focus', label: 'Фокус',         channels: { rain: 0.6, brown: 0.35, fire: 0, wind: 0, pink: 0, white: 0 } },
  { id: 'night', label: 'Ночной кодинг', channels: { rain: 0.45, brown: 0, fire: 0.55, wind: 0, pink: 0, white: 0 } },
  { id: 'ocean', label: 'Океан',         channels: { rain: 0, brown: 0, fire: 0, wind: 0.65, pink: 0.3, white: 0 } },
];

const AMB_SVG = {
  play: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M4.2 2.8a.9.9 0 0 1 1.35-.78l7.9 4.7a.9.9 0 0 1 0 1.56l-7.9 4.7a.9.9 0 0 1-1.35-.78V2.8Z"/></svg>',
  pause: '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="2.5" width="3.2" height="11" rx="1"/><rect x="9.3" y="2.5" width="3.2" height="11" rx="1"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.8 5.5a9 9 0 0 1 0 13"/></svg>',
};

function ensureAmbientItem(item) {
  if (typeof item.master !== 'number' || !Number.isFinite(item.master)) item.master = 0.7;
  item.master = Math.max(0, Math.min(1, item.master));
  if (!item.channels || typeof item.channels !== 'object') {
    item.channels = { rain: 0.6, brown: 0.35, fire: 0, wind: 0, pink: 0, white: 0 };
  }
  for (const ch of AMBIENT_CHANNELS) {
    const v = Number(item.channels[ch.id]);
    item.channels[ch.id] = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  }
  if (!item.activePreset) item.activePreset = 'custom';
}

function createCrossfadedBuffer(ctx, seconds, fillChannel) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const fade = Math.min(Math.floor(sr * 0.06), Math.floor(len / 8));
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const data = buf.getChannelData(c);
    fillChannel(data, len, sr, c);
    // Seamless loop crossfade to guarantee zero clicks at loop boundary
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      data[len - fade + i] = data[len - fade + i] * (1 - t) + data[i] * t;
    }
  }
  return buf;
}

class AmbientAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.channelGains = {};
    this.channelScales = {
      white: 0.16,
      pink: 0.26,
      brown: 0.52,
      rain: 0.42,
      wind: 0.48,
      fire: 0.55,
    };
    this.isPlaying = false;
    this.closed = false;
  }

  _initGraph(masterVal, channels) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -10;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.2;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(compressor);
    compressor.connect(ctx.destination);
    this.masterGain = master;

    // 1. White noise buffer
    const whiteBuf = createCrossfadedBuffer(ctx, 4, (d, len) => {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    });

    // 2. Pink noise buffer (Paul Kellet's -3dB/oct filter)
    const pinkBuf = createCrossfadedBuffer(ctx, 4, (d, len) => {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    });

    // 3. Brown noise buffer (integrated random walk)
    const brownBuf = createCrossfadedBuffer(ctx, 4, (d, len) => {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    });

    // 4. Rain droplets layer (sparse soft high-frequency micro-impulses)
    const rainDropBuf = createCrossfadedBuffer(ctx, 5, (d, len, sr) => {
      const prob = 18 / sr;
      let env = 0;
      for (let i = 0; i < len; i++) {
        if (Math.random() < prob) env = 0.35 + Math.random() * 0.65;
        d[i] = (Math.random() * 2 - 1) * env;
        env *= 0.992;
      }
    });

    // 5. Fire crackle layer (rare warm pops & sparks)
    const crackleBuf = createCrossfadedBuffer(ctx, 6, (d, len, sr) => {
      const prob = 5.5 / sr;
      let env = 0;
      for (let i = 0; i < len; i++) {
        if (Math.random() < prob) env = 0.4 + Math.random() * 0.6;
        d[i] = (Math.random() * 2 - 1) * env;
        env *= 0.985;
      }
    });

    const loopSource = (buf) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.start();
      return src;
    };

    const makeChannelGain = (id) => {
      const g = ctx.createGain();
      const val = (Number(channels[id]) || 0) * (this.channelScales[id] || 0.3);
      g.gain.setValueAtTime(val, ctx.currentTime);
      g.connect(master);
      this.channelGains[id] = g;
      return g;
    };

    // Channel: white
    {
      const g = makeChannelGain('white');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 11000;
      loopSource(whiteBuf).connect(lp);
      lp.connect(g);
    }

    // Channel: pink
    {
      const g = makeChannelGain('pink');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7500;
      loopSource(pinkBuf).connect(lp);
      lp.connect(g);
    }

    // Channel: brown
    {
      const g = makeChannelGain('brown');
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      lp.Q.value = 0.65;
      loopSource(brownBuf).connect(lp);
      lp.connect(g);
    }

    // Channel: rain (filtered pink + soft high-freq droplet modulation)
    {
      const g = makeChannelGain('rain');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 0.55;
      const hs = ctx.createBiquadFilter();
      hs.type = 'highshelf';
      hs.frequency.value = 3400;
      hs.gain.value = 3;
      loopSource(pinkBuf).connect(bp);
      bp.connect(hs);
      hs.connect(g);

      const dropBp = ctx.createBiquadFilter();
      dropBp.type = 'bandpass';
      dropBp.frequency.value = 3300;
      dropBp.Q.value = 2.0;
      const dropGain = ctx.createGain();
      dropGain.gain.value = 0.42;
      loopSource(rainDropBuf).connect(dropBp);
      dropBp.connect(dropGain);
      dropGain.connect(g);

      const rainLfo = ctx.createOscillator();
      rainLfo.type = 'sine';
      rainLfo.frequency.value = 0.21;
      const rainLfoDepth = ctx.createGain();
      rainLfoDepth.gain.value = 160;
      rainLfo.connect(rainLfoDepth);
      rainLfoDepth.connect(bp.frequency);
      rainLfo.start();
    }

    // Channel: wind / ocean (bandpass filter with slow 0.12 Hz LFO breathing)
    {
      const g = makeChannelGain('wind');
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 360;
      bp.Q.value = 1.35;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 720;
      const breathGain = ctx.createGain();
      breathGain.gain.value = 0.72;

      loopSource(pinkBuf).connect(bp);
      bp.connect(lp);
      lp.connect(breathGain);
      breathGain.connect(g);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.12;
      const lfoFreq = ctx.createGain();
      lfoFreq.gain.value = 190;
      const lfoAmp = ctx.createGain();
      lfoAmp.gain.value = 0.26;
      lfo.connect(lfoFreq);
      lfoFreq.connect(bp.frequency);
      lfo.connect(lfoAmp);
      lfoAmp.connect(breathGain.gain);
      lfo.start();
    }

    // Channel: fire (warm low rumble + rare gentle crackles)
    {
      const g = makeChannelGain('fire');
      const rumbleLp = ctx.createBiquadFilter();
      rumbleLp.type = 'lowpass';
      rumbleLp.frequency.value = 220;
      rumbleLp.Q.value = 0.85;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.82;
      loopSource(brownBuf).connect(rumbleLp);
      rumbleLp.connect(rumbleGain);
      rumbleGain.connect(g);

      const flameLfo = ctx.createOscillator();
      flameLfo.type = 'sine';
      flameLfo.frequency.value = 0.34;
      const flameDepth = ctx.createGain();
      flameDepth.gain.value = 0.15;
      flameLfo.connect(flameDepth);
      flameDepth.connect(rumbleGain.gain);
      flameLfo.start();

      const crackHp = ctx.createBiquadFilter();
      crackHp.type = 'highpass';
      crackHp.frequency.value = 1100;
      const crackBp = ctx.createBiquadFilter();
      crackBp.type = 'bandpass';
      crackBp.frequency.value = 2400;
      crackBp.Q.value = 1.6;
      const crackGain = ctx.createGain();
      crackGain.gain.value = 0.38;
      loopSource(crackleBuf).connect(crackHp);
      crackHp.connect(crackBp);
      crackBp.connect(crackGain);
      crackGain.connect(g);
    }

    return true;
  }

  async play(masterVal, channels) {
    if (this.closed) return false;
    if (!this.ctx) {
      if (!this._initGraph(masterVal, channels)) return false;
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    this.isPlaying = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, masterVal), now, 0.045);
    for (const id of Object.keys(this.channelGains)) {
      this.setChannel(id, channels[id] || 0);
    }
    return true;
  }

  pause() {
    this.isPlaying = false;
    if (!this.ctx || this.closed) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.025);
    const ctxRef = this.ctx;
    setTimeout(() => {
      if (!this.isPlaying && this.ctx === ctxRef && ctxRef.state === 'running') {
        ctxRef.suspend().catch(() => {});
      }
    }, 90);
  }

  setMaster(val) {
    if (!this.ctx || !this.masterGain || !this.isPlaying || this.closed) return;
    this.masterGain.gain.setTargetAtTime(Math.max(0.0001, val), this.ctx.currentTime, 0.03);
  }

  setChannel(id, val) {
    if (!this.ctx || this.closed) return;
    const g = this.channelGains[id];
    if (!g) return;
    const scaled = Math.max(0, Math.min(1, val)) * (this.channelScales[id] || 0.3);
    g.gain.setTargetAtTime(scaled, this.ctx.currentTime, 0.035);
  }

  destroy() {
    this.isPlaying = false;
    this.closed = true;
    if (this.ctx) {
      try { this.ctx.close().catch(() => {}); } catch (_) {}
      this.ctx = null;
    }
    this.masterGain = null;
    this.channelGains = {};
  }
}

export function renderAmbient(item, expanded = false) {
  ensureAmbientItem(item);
  const masterPct = Math.round(item.master * 100);
  const activeCount = AMBIENT_CHANNELS.filter((ch) => (item.channels[ch.id] || 0) > 0).length;

  return `
    <div class="amb-wrap${expanded ? ' amb-expanded' : ''}">
      <div class="wg-head amb-head">
        <div class="title">${esc(item.label || 'Фоновые звуки')}</div>
        <span class="amb-status-pill" title="Активные каналы">
          <span class="amb-status-dot"></span>
          <span class="amb-active-count">${activeCount}</span>
        </span>
      </div>

      <div class="amb-transport">
        <button type="button" class="amb-play-btn" title="Воспроизвести / Пауза" aria-label="Воспроизвести">${AMB_SVG.play}</button>
        <div class="amb-master" title="Общая громкость">
          <span class="amb-master-ico">${AMB_SVG.vol}</span>
          <input type="range" class="amb-slider amb-master-inp" min="0" max="100" value="${masterPct}" style="--pct:${masterPct}%" aria-label="Общая громкость">
          <span class="amb-master-val">${masterPct}%</span>
        </div>
      </div>

      <div class="amb-presets" role="group" aria-label="Быстрые пресеты">
        ${AMBIENT_PRESETS.map((p) => `
          <button type="button" class="amb-preset${item.activePreset === p.id ? ' active' : ''}" data-preset="${p.id}">${esc(p.label)}</button>
        `).join('')}
      </div>

      <div class="amb-channels">
        ${AMBIENT_CHANNELS.map((ch) => {
          const pct = Math.round((item.channels[ch.id] || 0) * 100);
          return `
            <div class="amb-ch${pct > 0 ? ' has-level' : ''}" data-ch="${ch.id}">
              <button type="button" class="amb-ch-toggle" data-ch="${ch.id}" title="Вкл / выкл канал «${esc(ch.label)}»">
                <span class="amb-ch-ico" aria-hidden="true">${ch.icon}</span>
                <span class="amb-ch-name">${esc(ch.label)}</span>
              </button>
              <input type="range" class="amb-slider amb-ch-inp" data-ch="${ch.id}" min="0" max="100" value="${pct}" style="--pct:${pct}%" aria-label="${esc(ch.label)}">
              <span class="amb-ch-val">${pct}%</span>
            </div>`;
        }).join('')}
      </div>
    </div>`;
}

export function attachAmbient(card, item, ctx, expanded = false) {
  if (typeof card._cleanup === 'function') {
    try { card._cleanup(); } catch (_) {}
    card._cleanup = null;
  }
  ensureAmbientItem(item);

  const engine = new AmbientAudioEngine();
  const playBtn = card.querySelector('.amb-play-btn');
  const masterInp = card.querySelector('.amb-master-inp');
  const masterVal = card.querySelector('.amb-master-val');
  const presetBtns = card.querySelectorAll('.amb-preset');
  const chInputs = card.querySelectorAll('.amb-ch-inp');
  const chToggles = card.querySelectorAll('.amb-ch-toggle');
  const activeCountEl = card.querySelector('.amb-active-count');
  const wrap = card.querySelector('.amb-wrap');
  const lastNonZero = {};
  for (const ch of AMBIENT_CHANNELS) {
    if ((item.channels[ch.id] || 0) > 0) lastNonZero[ch.id] = Math.round(item.channels[ch.id] * 100);
  }

  const syncActiveCount = () => {
    if (!activeCountEl) return;
    const count = AMBIENT_CHANNELS.filter((ch) => (item.channels[ch.id] || 0) > 0).length;
    activeCountEl.textContent = String(count);
  };

  const syncPlayUI = () => {
    const playing = engine.isPlaying;
    playBtn.classList.toggle('is-playing', playing);
    wrap.classList.toggle('is-playing', playing);
    playBtn.innerHTML = playing ? AMB_SVG.pause : AMB_SVG.play;
    playBtn.setAttribute('aria-label', playing ? 'Пауза' : 'Воспроизвести');
  };

  const syncPresetUI = () => {
    presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.preset === item.activePreset));
  };

  const applyChannelPct = (id, pct, markCustom = true) => {
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    if (clamped > 0) lastNonZero[id] = clamped;
    item.channels[id] = clamped / 100;
    if (markCustom) item.activePreset = 'custom';
    const inp = card.querySelector(`.amb-ch-inp[data-ch="${id}"]`);
    if (inp) {
      inp.value = String(clamped);
      inp.style.setProperty('--pct', `${clamped}%`);
      const row = inp.closest('.amb-ch');
      if (row) {
        row.classList.toggle('has-level', clamped > 0);
        const valEl = row.querySelector('.amb-ch-val');
        if (valEl) valEl.textContent = `${clamped}%`;
      }
    }
    engine.setChannel(id, item.channels[id]);
    syncActiveCount();
  };

  playBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (engine.isPlaying) {
      engine.pause();
      syncPlayUI();
      return;
    }
    const ok = await engine.play(item.master, item.channels);
    if (!ok) {
      ctx.toast('Web Audio API недоступен в этом браузере');
      return;
    }
    syncPlayUI();
  });

  masterInp.addEventListener('input', () => {
    const pct = Math.max(0, Math.min(100, Number(masterInp.value) || 0));
    item.master = pct / 100;
    masterInp.style.setProperty('--pct', `${pct}%`);
    masterVal.textContent = `${pct}%`;
    engine.setMaster(item.master);
    ctx.saveOnly();
  });

  chInputs.forEach((inp) => {
    inp.addEventListener('input', () => {
      applyChannelPct(inp.dataset.ch, inp.value, true);
      syncPresetUI();
      ctx.saveOnly();
    });
  });

  chToggles.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.ch;
      const cur = Math.round((item.channels[id] || 0) * 100);
      const next = cur > 0 ? 0 : (lastNonZero[id] || 45);
      applyChannelPct(id, next, true);
      syncPresetUI();
      ctx.saveOnly();
    });
  });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const preset = AMBIENT_PRESETS.find((p) => p.id === btn.dataset.preset);
      if (!preset) return;
      item.activePreset = preset.id;
      for (const ch of AMBIENT_CHANNELS) {
        const val = Number(preset.channels[ch.id]) || 0;
        applyChannelPct(ch.id, Math.round(val * 100), false);
      }
      syncPresetUI();
      ctx.saveOnly();
      ctx.toast(`Пресет «${preset.label}»`);
    });
  });

  const onUnload = () => engine.destroy();
  window.addEventListener('pagehide', onUnload);
  window.addEventListener('beforeunload', onUnload);

  card._cleanup = () => {
    window.removeEventListener('pagehide', onUnload);
    window.removeEventListener('beforeunload', onUnload);
    engine.destroy();
  };

  // Always starts paused on New Tab open (respects Chrome autoplay policy)
  syncPlayUI();
  syncActiveCount();
}

// =========================================================================
// 9. TAB SESSIONS MANAGER (chrome.tabs + chrome.windows + JSON Backup)
// =========================================================================
const SESS_SVG = {
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/></svg>',
  saveClose: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 10l6 6M15 10l-6 6"/></svg>',
  openWin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14 21 3"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>',
};

function hasChromeTabsApi() {
  return typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.query === 'function';
}

function pluralTabsRu(n) {
  const abs = Math.abs(Number(n) || 0);
  const mod100 = abs % 100;
  const mod10 = abs % 10;
  if (mod100 >= 11 && mod100 <= 14) return `${abs} вкладок`;
  if (mod10 === 1) return `${abs} вкладка`;
  if (mod10 >= 2 && mod10 <= 4) return `${abs} вкладки`;
  return `${abs} вкладок`;
}

function formatSessionStamp(ts) {
  const d = new Date(ts || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function isExcludedTabUrl(url) {
  const u = String(url || '').trim().toLowerCase();
  if (!u) return true;
  if (u === 'about:blank' || u === 'about:newtab') return true;
  if (u.startsWith('chrome://newtab') || u.startsWith('edge://newtab') || u.startsWith('brave://newtab')) return true;
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
    const extNewtab = `chrome-extension://${chrome.runtime.id}/newtab.html`.toLowerCase();
    if (u.startsWith(extNewtab)) return true;
  }
  return false;
}

function safeHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return String(url || ''); }
}

function renderSessionItemHtml(sess, isOpen) {
  const tabs = Array.isArray(sess.tabs) ? sess.tabs : [];
  return `
    <div class="sess-card${isOpen ? ' is-open' : ''}" data-sid="${esc(sess.id)}">
      <div class="sess-row">
        <div class="sess-row-top">
          <button type="button" class="sess-chev" title="Показать вкладки" aria-label="Показать вкладки">${SESS_SVG.chev}</button>
          <div class="sess-name-wrap">
            <span class="sess-name" data-sid="${esc(sess.id)}" title="Клик — переименовать">${esc(sess.name || 'Сессия')}</span>
          </div>
          <div class="sess-top-acts">
            <button type="button" class="sess-ico-btn sess-newwin-btn" data-sid="${esc(sess.id)}" title="Открыть в новом окне" aria-label="Открыть в новом окне">${SESS_SVG.openWin}</button>
            <button type="button" class="sess-ico-btn sess-del-btn" data-sid="${esc(sess.id)}" title="Удалить сессию" aria-label="Удалить сессию">${SESS_SVG.del}</button>
          </div>
        </div>
        <div class="sess-row-bot">
          <div class="sess-sub">
            <span class="sess-count">${esc(pluralTabsRu(tabs.length))}</span>
            <span class="sess-date">${esc(formatSessionStamp(sess.createdAt))}</span>
          </div>
          <button type="button" class="sess-open-btn" data-sid="${esc(sess.id)}" title="Открыть в текущем окне (Shift+клик — в новом окне)">Открыть</button>
        </div>
      </div>
      <div class="sess-tabs-list">
        ${tabs.length ? tabs.map((t, idx) => `
          <div class="sess-tab-row" data-sid="${esc(sess.id)}" data-idx="${idx}">
            <span class="sess-fav">${t.favIconUrl ? `<img src="${esc(t.favIconUrl)}" alt="" loading="lazy">` : SESS_SVG.globe}</span>
            <a class="sess-tab-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" title="${esc(t.url)}">
              <span class="sess-tab-title">${esc(t.title || safeHost(t.url) || t.url)}</span>
              <span class="sess-tab-host">${esc(safeHost(t.url))}</span>
            </a>
            <button type="button" class="sess-tab-del" data-sid="${esc(sess.id)}" data-idx="${idx}" title="Убрать вкладку из сессии" aria-label="Убрать вкладку">${SESS_SVG.del}</button>
          </div>
        `).join('') : '<div class="sess-tabs-empty">В этой сессии не осталось вкладок</div>'}
      </div>
    </div>`;
}

export function renderSessions(item, expanded = false) {
  if (!Array.isArray(item.sessions)) item.sessions = [];
  const apiReady = hasChromeTabsApi();

  return `
    <div class="sess-wrap${expanded ? ' sess-expanded' : ''}">
      <div class="wg-head sess-head">
        <div class="title">${esc(item.label || 'Сессии вкладок')}</div>
        <span class="wg-badge sess-total-badge">${item.sessions.length}</span>
      </div>

      ${apiReady ? `
        <div class="sess-toolbar">
          <button type="button" class="sess-save-btn primary" data-act="save-all" title="Сохранить все открытые вкладки текущего окна">
            <span class="sess-btn-ico">${SESS_SVG.save}</span>
            <span>Сохранить вкладки</span>
          </button>
          <button type="button" class="sess-save-close-btn ghost" data-act="save-close" title="Сохранить все вкладки и закрыть их, оставив новую вкладку">
            <span class="sess-btn-ico">${SESS_SVG.saveClose}</span>
            <span class="sess-close-lbl">${expanded ? 'Сохранить и закрыть' : ''}</span>
          </button>
        </div>
      ` : `
        <div class="sess-fallback-banner">
          Управление вкладками доступно внутри установленного Chrome-расширения.
        </div>
      `}

      ${expanded ? `
        <div class="sess-search-row">
          <input type="search" class="sess-search-inp" placeholder="Поиск по сессиям и ссылкам…">
        </div>
      ` : ''}

      <div class="sess-list">
        ${item.sessions.length
          ? item.sessions.map((s) => renderSessionItemHtml(s, false)).join('')
          : `<div class="sess-empty">Сохранённых сессий пока нет.<br>Нажми «Сохранить вкладки», чтобы зафиксировать текущее окно.</div>`
        }
      </div>
    </div>`;
}

export function attachSessions(card, item, ctx, expanded = false) {
  if (!Array.isArray(item.sessions)) item.sessions = [];
  const openIds = new Set();
  let filterQuery = '';

  const listEl = card.querySelector('.sess-list');
  const badgeEl = card.querySelector('.sess-total-badge');
  const saveAllBtn = card.querySelector('[data-act="save-all"]');
  const saveCloseBtn = card.querySelector('[data-act="save-close"]');
  const searchInp = card.querySelector('.sess-search-inp');

  const rerenderList = () => {
    const q = filterQuery.trim().toLowerCase();
    const filtered = q
      ? item.sessions.filter((s) => {
          if (String(s.name || '').toLowerCase().includes(q)) return true;
          return (s.tabs || []).some((t) =>
            String(t.title || '').toLowerCase().includes(q) || String(t.url || '').toLowerCase().includes(q));
        })
      : item.sessions;

    if (badgeEl) badgeEl.textContent = String(item.sessions.length);

    if (!filtered.length) {
      listEl.innerHTML = q
        ? '<div class="sess-empty">Ничего не найдено по запросу</div>'
        : '<div class="sess-empty">Сохранённых сессий пока нет.<br>Нажми «Сохранить все вкладки», чтобы зафиксировать текущее окно.</div>';
      return;
    }

    listEl.innerHTML = filtered.map((s) => renderSessionItemHtml(s, openIds.has(s.id))).join('');
    // Attach graceful favicon fallback for broken/restricted icons
    listEl.querySelectorAll('.sess-fav img').forEach((img) => {
      img.addEventListener('error', () => {
        const host = img.parentElement;
        if (host) host.innerHTML = SESS_SVG.globe;
      }, { once: true });
    });
  };

  const captureTabs = async (closeAfter = false) => {
    if (!hasChromeTabsApi()) {
      ctx.toast('Доступно только внутри Chrome-расширения');
      return;
    }
    try {
      const rawTabs = await chrome.tabs.query({ currentWindow: true });
      const collected = [];
      const toCloseIds = [];
      for (const t of rawTabs) {
        if (!t || isExcludedTabUrl(t.url)) continue;
        collected.push({
          title: String(t.title || safeHost(t.url) || 'Вкладка'),
          url: String(t.url),
          favIconUrl: String(t.favIconUrl || ''),
        });
        if (closeAfter && t.id != null) {
          toCloseIds.push(t.id);
        }
      }
      if (!collected.length) {
        ctx.toast('Нет открытых вкладок для сохранения');
        return;
      }
      const now = Date.now();
      const newSess = {
        id: uid(),
        name: `Сессия ${formatSessionStamp(now)}`,
        createdAt: now,
        tabs: collected,
      };
      ctx.pushUndo();
      item.sessions.unshift(newSess);
      openIds.add(newSess.id);
      ctx.saveOnly();
      rerenderList();

      if (closeAfter && toCloseIds.length) {
        // Ensure at least one new tab stays open so the browser window never closes
        const remainingCount = rawTabs.length - toCloseIds.length;
        if (remainingCount <= 0) {
          await chrome.tabs.create({ url: 'chrome://newtab', active: true });
        }
        await chrome.tabs.remove(toCloseIds);
        ctx.toast(`Сохранено и закрыто: ${pluralTabsRu(collected.length)}`);
      } else {
        ctx.toast(`Сохранено: ${pluralTabsRu(collected.length)}`);
      }
    } catch (err) {
      ctx.toast('Не удалось получить список вкладок');
    }
  };

  const openSession = async (sid, inNewWindow = false) => {
    const sess = item.sessions.find((s) => s.id === sid);
    if (!sess || !Array.isArray(sess.tabs) || !sess.tabs.length) {
      ctx.toast('В сессии нет вкладок');
      return;
    }
    const urls = sess.tabs.map((t) => t.url).filter(Boolean);
    if (!urls.length) return;

    if (!hasChromeTabsApi()) {
      window.open(urls[0], '_blank', 'noopener,noreferrer');
      ctx.toast('В локальном превью открыта первая ссылка');
      return;
    }

    try {
      if (inNewWindow && chrome.windows && typeof chrome.windows.create === 'function') {
        await chrome.windows.create({ url: urls });
        ctx.toast(`Открыто в новом окне: ${pluralTabsRu(urls.length)}`);
      } else {
        for (const url of urls) {
          await chrome.tabs.create({ url, active: false });
        }
        ctx.toast(`Открыто вкладок: ${urls.length}`);
      }
    } catch (_) {
      ctx.toast('Ошибка при открытии вкладок');
    }
  };

  const startInlineRename = (nameEl, sid) => {
    const sess = item.sessions.find((s) => s.id === sid);
    if (!sess) return;
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'sess-rename-inp';
    inp.value = sess.name || '';
    inp.setAttribute('aria-label', 'Название сессии');
    nameEl.replaceWith(inp);
    inp.focus();
    inp.select();

    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      if (save) {
        const nextName = inp.value.trim();
        if (nextName && nextName !== sess.name) {
          ctx.pushUndo();
          sess.name = nextName;
          ctx.saveOnly();
        }
      }
      rerenderList();
    };

    inp.addEventListener('keydown', (ke) => {
      ke.stopPropagation();
      if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
      else if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
    inp.addEventListener('click', (ce) => ce.stopPropagation());
  };

  if (saveAllBtn) saveAllBtn.addEventListener('click', (e) => { e.stopPropagation(); captureTabs(false); });
  if (saveCloseBtn) saveCloseBtn.addEventListener('click', (e) => { e.stopPropagation(); captureTabs(true); });
  if (searchInp) {
    searchInp.addEventListener('input', () => {
      filterQuery = searchInp.value;
      rerenderList();
    });
  }

  listEl.addEventListener('click', (e) => {
    const renameEl = e.target.closest('.sess-name');
    if (renameEl) {
      e.stopPropagation();
      startInlineRename(renameEl, renameEl.dataset.sid);
      return;
    }

    const openBtn = e.target.closest('.sess-open-btn');
    if (openBtn) {
      e.stopPropagation();
      openSession(openBtn.dataset.sid, Boolean(e.shiftKey));
      return;
    }

    const newWinBtn = e.target.closest('.sess-newwin-btn');
    if (newWinBtn) {
      e.stopPropagation();
      openSession(newWinBtn.dataset.sid, true);
      return;
    }

    const delBtn = e.target.closest('.sess-del-btn');
    if (delBtn) {
      e.stopPropagation();
      const sid = delBtn.dataset.sid;
      ctx.pushUndo();
      item.sessions = item.sessions.filter((s) => s.id !== sid);
      openIds.delete(sid);
      ctx.saveOnly();
      rerenderList();
      ctx.toast('Сессия удалена');
      return;
    }

    const tabDelBtn = e.target.closest('.sess-tab-del');
    if (tabDelBtn) {
      e.stopPropagation();
      const sid = tabDelBtn.dataset.sid;
      const idx = Number(tabDelBtn.dataset.idx);
      const sess = item.sessions.find((s) => s.id === sid);
      if (sess && Array.isArray(sess.tabs) && idx >= 0 && idx < sess.tabs.length) {
        ctx.pushUndo();
        sess.tabs.splice(idx, 1);
        ctx.saveOnly();
        rerenderList();
      }
      return;
    }

    const tabLink = e.target.closest('.sess-tab-link');
    if (tabLink) {
      if (hasChromeTabsApi()) {
        e.preventDefault();
        e.stopPropagation();
        chrome.tabs.create({ url: tabLink.href, active: true }).catch(() => {});
      }
      return;
    }

    const row = e.target.closest('.sess-row');
    if (row) {
      const cardEl = row.closest('.sess-card');
      if (!cardEl) return;
      const sid = cardEl.dataset.sid;
      if (openIds.has(sid)) openIds.delete(sid);
      else openIds.add(sid);
      cardEl.classList.toggle('is-open', openIds.has(sid));
    }
  });

  rerenderList();
}


// =========================================================================
// 10. CURRENCY CONVERTER (Fiat + Crypto, Bidirectional, 30m Cache)
// =========================================================================
const CONVERTER_CURRENCIES = [
  // Fiat
  { value: 'USD', label: 'USD', sub: 'Доллар США', cat: 'fiat', fallbackUsd: 1 },
  { value: 'RUB', label: 'RUB', sub: 'Российский рубль', cat: 'fiat', fallbackUsd: 1 / 92 },
  { value: 'EUR', label: 'EUR', sub: 'Евро', cat: 'fiat', fallbackUsd: 1.08 },
  { value: 'GBP', label: 'GBP', sub: 'Фунт стерлингов', cat: 'fiat', fallbackUsd: 1.27 },
  { value: 'CNY', label: 'CNY', sub: 'Китайский юань', cat: 'fiat', fallbackUsd: 1 / 7.25 },
  { value: 'KZT', label: 'KZT', sub: 'Казахстанский тенге', cat: 'fiat', fallbackUsd: 1 / 495 },
  { value: 'TRY', label: 'TRY', sub: 'Турецкая лира', cat: 'fiat', fallbackUsd: 1 / 34.5 },
  { value: 'BYN', label: 'BYN', sub: 'Белорусский рубль', cat: 'fiat', fallbackUsd: 1 / 3.28 },
  { value: 'JPY', label: 'JPY', sub: 'Японская иена', cat: 'fiat', fallbackUsd: 1 / 153 },
  { value: 'AED', label: 'AED', sub: 'Дирхам ОАЭ', cat: 'fiat', fallbackUsd: 1 / 3.6725 },
  // Crypto
  { value: 'USDT', label: 'USDT', sub: 'Tether USD', cat: 'crypto', fallbackUsd: 1 },
  { value: 'BTC', label: 'BTC', sub: 'Bitcoin', cat: 'crypto', binance: 'BTCUSDT', fallbackUsd: 92000 },
  { value: 'ETH', label: 'ETH', sub: 'Ethereum', cat: 'crypto', binance: 'ETHUSDT', fallbackUsd: 3200 },
  { value: 'TON', label: 'TON', sub: 'Toncoin', cat: 'crypto', binance: 'TONUSDT', fallbackUsd: 5.5 },
  { value: 'SOL', label: 'SOL', sub: 'Solana', cat: 'crypto', binance: 'SOLUSDT', fallbackUsd: 210 },
];

const CONVERTER_CATS = [
  { id: 'all', label: 'Все' },
  { id: 'fiat', label: 'Фиат' },
  { id: 'crypto', label: 'Крипта' },
];

const CONVERTER_CACHE_TTL = 30 * 60 * 1000; // 30 minutes
let converterSharedCache = null;
let converterSharedAt = 0;

function getConverterFallbackUsdMap() {
  const out = {};
  for (const c of CONVERTER_CURRENCIES) out[c.value] = c.fallbackUsd;
  return out;
}

async function fetchConverterUsdRates() {
  const usdPerUnit = getConverterFallbackUsdMap();
  let liveOk = false;

  const tasks = [
    // 1. Open Exchange Rates (fiat)
    (async () => {
      try {
        const r = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!r.ok) return;
        const d = await r.json();
        const rates = d && d.rates;
        if (!rates) return;
        usdPerUnit.USD = 1;
        for (const c of CONVERTER_CURRENCIES) {
          if (c.cat !== 'fiat' || c.value === 'USD') continue;
          const v = Number(rates[c.value]);
          if (Number.isFinite(v) && v > 0) {
            usdPerUnit[c.value] = 1 / v;
            liveOk = true;
          }
        }
      } catch (_) { /* ignore */ }
    })(),
    // 2. CBR Daily (official RUB cross-check / fallback)
    (async () => {
      try {
        const r = await fetch('https://www.cbr-xml-daily.ru/daily_json.js');
        if (!r.ok) return;
        const d = await r.json();
        const usd = d?.Valute?.USD;
        if (usd && Number(usd.Value) > 0) {
          const rubPerUsd = Number(usd.Value) / (Number(usd.Nominal) || 1);
          if (Number.isFinite(rubPerUsd) && rubPerUsd > 0) {
            usdPerUnit.RUB = 1 / rubPerUsd;
            liveOk = true;
          }
        }
      } catch (_) { /* ignore */ }
    })(),
    // 3. Binance Spot (BTC, ETH, TON, SOL)
    (async () => {
      try {
        const binItems = CONVERTER_CURRENCIES.filter((c) => c.binance);
        const syms = encodeURIComponent(JSON.stringify(binItems.map((c) => c.binance)));
        const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbols=${syms}`);
        if (!r.ok) return;
        const arr = await r.json();
        if (!Array.isArray(arr)) return;
        usdPerUnit.USDT = 1;
        for (const row of arr) {
          const meta = binItems.find((c) => c.binance === row.symbol);
          const p = parseFloat(row.price);
          if (meta && Number.isFinite(p) && p > 0) {
            usdPerUnit[meta.value] = p;
            liveOk = true;
          }
        }
      } catch (_) { /* ignore */ }
    })(),
  ];

  await Promise.allSettled(tasks);
  return { usdPerUnit, liveOk };
}

function parseNumericInput(raw) {
  const cleaned = String(raw == null ? '' : raw).replace(/\s+/g, '').replace(',', '.');
  if (!cleaned || cleaned === '.' || cleaned === '-') return NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

function formatConvAmount(val, code) {
  if (!Number.isFinite(val)) return '';
  if (val === 0) return '0';
  const abs = Math.abs(val);
  const isCrypto = ['BTC', 'ETH', 'TON', 'SOL'].includes(code);
  let digits = 2;
  if (isCrypto) {
    if (abs < 0.001) digits = 8;
    else if (abs < 1) digits = 6;
    else if (abs < 100) digits = 4;
    else digits = 2;
  } else {
    if (abs < 0.01) digits = 6;
    else if (abs < 1) digits = 4;
    else digits = 2;
  }
  return Number(val.toFixed(digits)).toString();
}

function formatConvRate(rate, compact = false) {
  if (!Number.isFinite(rate) || rate <= 0) return '—';
  if (rate >= 1000) return rate.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  if (rate >= 10) return rate.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: compact ? 2 : 4 });
  if (rate >= 1) return rate.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: compact ? 3 : 4 });
  if (rate >= 0.001) return rate.toLocaleString('ru-RU', { maximumFractionDigits: compact ? 4 : 6 });
  return rate.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
}

const CONV_SVG = {
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 16-4-4 4-4"/><path d="M3 12h18"/><path d="m17 8 4 4-4 4"/></svg>',
  swapV: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m8 6 4-4 4 4"/><path d="M12 2v20"/><path d="m16 18-4 4-4-4"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
};

export function renderConverter(item) {
  const title = item.label ? `<div class="title">${esc(item.label)}</div>` : '';
  return `
    <div class="conv-wrap">
      <div class="wg-head conv-head">
        ${title}
        <button type="button" class="conv-refresh-btn" title="Обновить курсы" aria-label="Обновить курсы">
          ${CONV_SVG.refresh}
        </button>
      </div>
      <div class="conv-body">
        <div class="conv-row" data-role="from">
          <div class="conv-sel-host conv-from-host"></div>
          <input type="text" inputmode="decimal" class="conv-inp conv-from-inp" value="${esc(item.amount ?? '100')}" placeholder="0" aria-label="Сумма из" autocomplete="off" spellcheck="false">
        </div>
        <div class="conv-mid">
          <button type="button" class="conv-swap-btn" title="Поменять валюты местами" aria-label="Поменять валюты местами">${CONV_SVG.swapV}</button>
        </div>
        <div class="conv-row" data-role="to">
          <div class="conv-sel-host conv-to-host"></div>
          <input type="text" inputmode="decimal" class="conv-inp conv-to-inp" value="" placeholder="0" aria-label="Сумма в" autocomplete="off" spellcheck="false">
        </div>
      </div>
      <div class="conv-foot">
        <span class="conv-rate" title="">Загрузка курсов…</span>
        <button type="button" class="conv-copy-btn" title="Копировать результат">
          <span class="conv-copy-ico">${CONV_SVG.copy}</span>
          <span class="conv-copy-lbl">Копировать</span>
        </button>
      </div>
    </div>`;
}

export function attachConverter(card, item, ctx) {
  const fromHost = card.querySelector('.conv-from-host');
  const toHost = card.querySelector('.conv-to-host');
  const fromInp = card.querySelector('.conv-from-inp');
  const toInp = card.querySelector('.conv-to-inp');
  const swapBtn = card.querySelector('.conv-swap-btn');
  const rateEl = card.querySelector('.conv-rate');
  const copyBtn = card.querySelector('.conv-copy-btn');
  const copyIco = card.querySelector('.conv-copy-ico');
  const refreshBtn = card.querySelector('.conv-refresh-btn');

  if (!fromHost || !toHost || !fromInp || !toInp) return;

  if (!CONVERTER_CURRENCIES.some((c) => c.value === item.from)) item.from = 'USD';
  if (!CONVERTER_CURRENCIES.some((c) => c.value === item.to)) item.to = 'RUB';

  let saveTimer = 0;
  let copyTimer = 0;
  let alive = true;
  let rates = (item.cache && typeof item.cache === 'object')
    ? { ...getConverterFallbackUsdMap(), ...item.cache }
    : (converterSharedCache ? { ...converterSharedCache } : getConverterFallbackUsdMap());

  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (alive) ctx.saveOnly(); }, 300);
  };

  const getCrossRate = (fromCode, toCode) => {
    const rFrom = Number(rates[fromCode]);
    const rTo = Number(rates[toCode]);
    if (!Number.isFinite(rFrom) || !Number.isFinite(rTo) || rTo <= 0) return NaN;
    return rFrom / rTo;
  };

  const updateRateFooter = (offlineHint = false) => {
    const r = getCrossRate(item.from, item.to);
    const suffix = offlineHint ? ' · кэш' : '';
    rateEl.textContent = `1 ${item.from} = ${formatConvRate(r, true)} ${item.to}${suffix}`;
    rateEl.title = `1 ${item.from} = ${formatConvRate(r, false)} ${item.to}${suffix}`;
  };

  const recalcFromLeft = () => {
    const num = parseNumericInput(fromInp.value);
    const r = getCrossRate(item.from, item.to);
    if (!Number.isFinite(num) || !Number.isFinite(r)) {
      toInp.value = '';
    } else {
      toInp.value = formatConvAmount(num * r, item.to);
    }
    updateRateFooter();
  };

  const recalcFromRight = () => {
    const num = parseNumericInput(toInp.value);
    const r = getCrossRate(item.from, item.to);
    if (!Number.isFinite(num) || !Number.isFinite(r) || r <= 0) {
      fromInp.value = '';
      item.amount = '';
    } else {
      const val = formatConvAmount(num / r, item.from);
      fromInp.value = val;
      item.amount = val;
    }
    updateRateFooter();
  };

  const fromSelect = createGlassSelect({
    options: CONVERTER_CURRENCIES,
    value: item.from,
    compact: true,
    searchable: true,
    searchPlaceholder: 'Валюта или крипта…',
    categories: CONVERTER_CATS,
    onChange: (val) => {
      item.from = val;
      recalcFromLeft();
      ctx.saveOnly();
    },
  });

  const toSelect = createGlassSelect({
    options: CONVERTER_CURRENCIES,
    value: item.to,
    compact: true,
    searchable: true,
    searchPlaceholder: 'Валюта или крипта…',
    categories: CONVERTER_CATS,
    onChange: (val) => {
      item.to = val;
      recalcFromLeft();
      ctx.saveOnly();
    },
  });

  fromHost.appendChild(fromSelect);
  toHost.appendChild(toSelect);

  card.querySelectorAll('.conv-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.conv-sel-host')) return;
      const inp = row.querySelector('.conv-inp');
      if (inp && document.activeElement !== inp) {
        inp.focus();
        inp.select();
      }
    });
  });

  fromInp.addEventListener('pointerdown', (e) => e.stopPropagation());
  toInp.addEventListener('pointerdown', (e) => e.stopPropagation());

  fromInp.addEventListener('input', () => {
    item.amount = fromInp.value;
    recalcFromLeft();
    scheduleSave();
  });

  toInp.addEventListener('input', () => {
    recalcFromRight();
    scheduleSave();
  });

  swapBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const prevFrom = item.from;
    item.from = item.to;
    item.to = prevFrom;
    fromSelect.setValue(item.from);
    toSelect.setValue(item.to);
    swapBtn.classList.remove('spin');
    void swapBtn.offsetWidth;
    swapBtn.classList.add('spin');
    recalcFromLeft();
    ctx.saveOnly();
  });

  copyBtn?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const val = toInp.value.trim();
    if (!val) return;
    const text = `${val} ${item.to}`;
    try {
      await navigator.clipboard.writeText(text);
      ctx.toast(`Скопировано: ${text}`);
      if (copyIco) {
        copyIco.innerHTML = CONV_SVG.check;
        copyBtn.classList.add('copied');
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          if (!alive) return;
          copyIco.innerHTML = CONV_SVG.copy;
          copyBtn.classList.remove('copied');
        }, 1200);
      }
    } catch (_) {
      ctx.toast('Не удалось скопировать');
    }
  });

  const loadRates = async (force = false) => {
    const now = Date.now();
    if (!force) {
      if (item.cache && item.updatedAt && (now - item.updatedAt) < CONVERTER_CACHE_TTL) {
        rates = { ...getConverterFallbackUsdMap(), ...item.cache };
        recalcFromLeft();
        return;
      }
      if (converterSharedCache && (now - converterSharedAt) < CONVERTER_CACHE_TTL) {
        rates = { ...converterSharedCache };
        item.cache = { ...rates };
        item.updatedAt = converterSharedAt;
        recalcFromLeft();
        return;
      }
    }

    refreshBtn?.classList.add('spinning');
    const { usdPerUnit, liveOk } = await fetchConverterUsdRates();
    if (!alive) return;
    refreshBtn?.classList.remove('spinning');

    if (liveOk) {
      rates = usdPerUnit;
      converterSharedCache = { ...usdPerUnit };
      converterSharedAt = Date.now();
      item.cache = { ...usdPerUnit };
      item.updatedAt = converterSharedAt;
      ctx.saveOnly();
      recalcFromLeft();
    } else {
      updateRateFooter(true);
    }
  };

  refreshBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    loadRates(true);
  });

  recalcFromLeft();
  loadRates(false);

  card._cleanup = () => {
    alive = false;
    clearTimeout(saveTimer);
    clearTimeout(copyTimer);
  };
}

// =========================================================================
// 11. PHOTO WIDGET (Canvas Compression <=1200px WebP/JPEG 0.84 + URL + Hover Controls)
// =========================================================================
const PHOTO_MAX_SIDE = 1200;
const PHOTO_QUALITY = 0.84;
const PHOTO_INTERVALS = [0, 10, 30, 60];

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('read_error'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('decode_error'));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) { reject(new Error('empty_image')); return; }
        const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const c2d = canvas.getContext('2d');
        c2d.imageSmoothingEnabled = true;
        c2d.imageSmoothingQuality = 'high';
        c2d.drawImage(img, 0, 0, tw, th);
        let dataUrl = '';
        try {
          dataUrl = canvas.toDataURL('image/webp', PHOTO_QUALITY);
          if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
          }
        } catch (_) {
          dataUrl = canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function safeImageUrl(raw) {
  const s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif|avif);base64,/i.test(s)) return s;
  if (/^https?:\/\//i.test(s)) return s;
  return '';
}

export function renderPhoto(item) {
  const images = Array.isArray(item.images) ? item.images : [];
  const idx = Math.max(0, Math.min(Number(item.activeIndex) || 0, Math.max(0, images.length - 1)));
  const cur = images[idx] || null;
  const fit = item.fit === 'contain' ? 'contain' : 'cover';
  const intervalSec = Number(item.intervalSec) || 0;

  if (!cur) {
    return `
      <div class="photo-wrap is-empty">
        <input type="file" class="photo-file-inp" accept="image/*" multiple hidden>
        <div class="photo-empty">
          <div class="photo-empty-ico" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a2 2 0 0 0-2.8 0L6 18"/></svg>
          </div>
          <div class="photo-empty-title">Фото-виджет</div>
          <div class="photo-empty-actions">
            <button type="button" class="photo-btn-primary photo-upload-btn">Загрузить</button>
            <button type="button" class="photo-btn-ghost photo-url-btn">По ссылке</button>
          </div>
        </div>
        <div class="photo-inline-sheet" hidden></div>
      </div>`;
  }

  const multi = images.length > 1;
  const dots = multi
    ? `<div class="photo-dots">${images.map((_, i) => `<button type="button" class="photo-dot${i === idx ? ' active' : ''}" data-i="${i}" aria-label="Кадр ${i + 1}"></button>`).join('')}</div>`
    : '';

  const posX = Number.isFinite(Number(cur.posX)) ? Math.max(0, Math.min(100, Number(cur.posX))) : 50;
  const posY = Number.isFinite(Number(cur.posY)) ? Math.max(0, Math.min(100, Number(cur.posY))) : 50;
  const zoom = Number.isFinite(Number(cur.zoom)) ? Math.max(100, Math.min(300, Number(cur.zoom))) : 100;
  const imgStyle = `object-position:${posX}% ${posY}%;transform-origin:${posX}% ${posY}%;transform:scale(${(zoom / 100).toFixed(3)})`;

  return `
    <div class="photo-wrap fit-${fit}">
      <input type="file" class="photo-file-inp" accept="image/*" multiple hidden>
      <img class="photo-img" src="${esc(cur.src)}" alt="${esc(cur.caption || item.label || 'Фото')}" style="${imgStyle}" draggable="false">
      ${cur.caption ? `<div class="photo-caption">${esc(cur.caption)}</div>` : ''}
      ${multi ? `
        <button type="button" class="photo-nav photo-prev" title="Предыдущее фото" aria-label="Предыдущее фото">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <button type="button" class="photo-nav photo-next" title="Следующее фото" aria-label="Следующее фото">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </button>` : ''}
      ${dots}
      <div class="photo-controls">
        <button type="button" class="photo-ctrl-btn photo-upload-btn" title="Добавить фото с диска" aria-label="Добавить фото с диска">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
        </button>
        <button type="button" class="photo-ctrl-btn photo-url-btn" title="Добавить по URL" aria-label="Добавить по URL">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
        </button>
        <button type="button" class="photo-ctrl-btn photo-frame-btn" title="Настроить кадр и масштаб" aria-label="Настроить кадр">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>
        </button>
        <button type="button" class="photo-ctrl-btn photo-fit-btn" title="Режим: ${fit === 'cover' ? 'Заполнить (cover)' : 'Вместить (contain)'}" aria-label="Сменить заполнение">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${fit === 'cover' ? '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>' : '<rect x="5" y="5" width="14" height="14" rx="2"/>'}</svg>
        </button>
        <button type="button" class="photo-ctrl-btn photo-cap-btn" title="Подпись к фото" aria-label="Подпись к фото">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7V5h16v2M9 19h6M12 5v14"/></svg>
        </button>
        ${multi ? `<button type="button" class="photo-ctrl-btn photo-timer-btn${intervalSec > 0 ? ' active' : ''}" title="Автосмена: ${intervalSec > 0 ? `${intervalSec} сек` : 'выкл'}" aria-label="Автосмена">${intervalSec > 0 ? `<span class="photo-timer-lbl">${intervalSec}с</span>` : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 1.5"/></svg>'}</button>` : ''}
        <button type="button" class="photo-ctrl-btn photo-del-btn danger" title="Удалить текущее фото" aria-label="Удалить текущее фото">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>
        </button>
      </div>
      <div class="photo-frame-hint" hidden>Тяни фото · Колёсико: зум</div>
      <div class="photo-frame-bar" hidden>
        <input type="range" class="photo-zoom-range" min="100" max="300" step="5" value="${zoom}" aria-label="Масштаб фото">
        <span class="photo-zoom-val">${zoom}%</span>
        <button type="button" class="photo-frame-reset" title="Сбросить кадр">Сброс</button>
        <button type="button" class="photo-frame-apply">Применить</button>
      </div>
      <div class="photo-inline-sheet" hidden></div>
    </div>`;
}

export function attachPhoto(card, item, ctx) {
  if (!Array.isArray(item.images)) item.images = [];
  const wrap = card.querySelector('.photo-wrap');
  const fileInp = card.querySelector('.photo-file-inp');
  const sheet = card.querySelector('.photo-inline-sheet');
  if (!wrap || !fileInp) return;

  let slideTimer = null;
  let isFraming = false;
  let draftPosX = 50;
  let draftPosY = 50;
  let draftZoom = 100;
  let origFrame = null;

  const imgEl = wrap.querySelector('.photo-img');
  const frameBar = wrap.querySelector('.photo-frame-bar');
  const frameHint = wrap.querySelector('.photo-frame-hint');
  const zoomRange = wrap.querySelector('.photo-zoom-range');
  const zoomValEl = wrap.querySelector('.photo-zoom-val');

  const applyImgFrame = (x, y, z) => {
    if (!imgEl) return;
    imgEl.style.objectPosition = `${x}% ${y}%`;
    imgEl.style.transformOrigin = `${x}% ${y}%`;
    imgEl.style.transform = `scale(${(z / 100).toFixed(3)})`;
    if (zoomRange) zoomRange.value = String(Math.round(z));
    if (zoomValEl) zoomValEl.textContent = `${Math.round(z)}%`;
  };

  const setFramingMode = (active, commit = false) => {
    const cur = item.images[item.activeIndex];
    if (active) {
      if (!cur || !imgEl) return;
      origFrame = {
        posX: Number.isFinite(Number(cur.posX)) ? Number(cur.posX) : 50,
        posY: Number.isFinite(Number(cur.posY)) ? Number(cur.posY) : 50,
        zoom: Number.isFinite(Number(cur.zoom)) ? Number(cur.zoom) : 100,
      };
      draftPosX = origFrame.posX;
      draftPosY = origFrame.posY;
      draftZoom = origFrame.zoom;
      isFraming = true;
      wrap.classList.add('is-framing');
      if (frameBar) frameBar.hidden = false;
      if (frameHint) frameHint.hidden = false;
      applyImgFrame(draftPosX, draftPosY, draftZoom);
      return;
    }

    if (!isFraming) return;
    isFraming = false;
    wrap.classList.remove('is-framing');
    if (frameBar) frameBar.hidden = true;
    if (frameHint) frameHint.hidden = true;
    if (commit && cur) {
      ctx.pushUndo();
      cur.posX = Math.round(draftPosX * 10) / 10;
      cur.posY = Math.round(draftPosY * 10) / 10;
      cur.zoom = Math.round(draftZoom);
      ctx.saveOnly();
      ctx.toast('Кадр сохранён');
    } else if (origFrame) {
      applyImgFrame(origFrame.posX, origFrame.posY, origFrame.zoom);
    }
    origFrame = null;
  };

  const openInlineSheet = ({ title, placeholder, value = '', onSubmit }) => {
    if (!sheet) return;
    sheet.hidden = false;
    sheet.innerHTML = `
      <form class="photo-sheet-form">
        <div class="photo-sheet-title">${esc(title)}</div>
        <input type="text" class="photo-sheet-inp" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off">
        <div class="photo-sheet-btns">
          <button type="button" class="photo-btn-ghost photo-sheet-cancel">Отмена</button>
          <button type="submit" class="photo-btn-primary">Сохранить</button>
        </div>
      </form>`;
    const form = sheet.querySelector('.photo-sheet-form');
    const inp = sheet.querySelector('.photo-sheet-inp');
    const closeSheet = () => { sheet.hidden = true; sheet.innerHTML = ''; };
    sheet.querySelector('.photo-sheet-cancel')?.addEventListener('click', (e) => { e.stopPropagation(); closeSheet(); });
    inp?.addEventListener('pointerdown', (e) => e.stopPropagation());
    inp?.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSheet(); } });
    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const val = inp.value.trim();
      closeSheet();
      onSubmit(val);
    });
    inp?.focus();
    inp?.select();
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f && f.type && f.type.startsWith('image/'));
    if (!files.length) return;
    let added = 0;
    for (const f of files.slice(0, 12)) {
      try {
        const dataUrl = await compressImageFile(f);
        item.images.push({ id: uid(), src: dataUrl, caption: '' });
        added += 1;
      } catch (_) {
        // skip unreadable file
      }
    }
    if (added > 0) {
      ctx.pushUndo();
      item.activeIndex = item.images.length - 1;
      ctx.saveOnly();
      ctx.rerenderCard(item);
      ctx.toast(added === 1 ? 'Фото добавлено' : `Добавлено фото: ${added}`);
    } else {
      ctx.toast('Не удалось загрузить изображение');
    }
  };

  fileInp.addEventListener('change', () => {
    handleFiles(fileInp.files);
    fileInp.value = '';
  });

  // Drag & drop image files onto the card
  wrap.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
      e.preventDefault();
      wrap.classList.add('drag-over');
    }
  });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('drag-over'));
  wrap.addEventListener('drop', (e) => {
    wrap.classList.remove('drag-over');
    if (e.dataTransfer?.files?.length) {
      e.preventDefault();
      e.stopPropagation();
      handleFiles(e.dataTransfer.files);
    }
  });

  card.querySelectorAll('.photo-upload-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInp.click();
    });
  });

  card.querySelectorAll('.photo-url-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openInlineSheet({
        title: 'Добавить фото по ссылке',
        placeholder: 'https://…/image.jpg',
        onSubmit: (raw) => {
          const url = safeImageUrl(raw);
          if (!url) { ctx.toast('Укажи корректную ссылку https://…'); return; }
          ctx.pushUndo();
          item.images.push({ id: uid(), src: url, caption: '' });
          item.activeIndex = item.images.length - 1;
          ctx.saveOnly();
          ctx.rerenderCard(item);
          ctx.toast('Фото добавлено');
        },
      });
    });
  });

  card.querySelector('.photo-frame-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setFramingMode(!isFraming, false);
  });

  if (frameBar) {
    frameBar.addEventListener('pointerdown', (e) => e.stopPropagation());
    zoomRange?.addEventListener('input', () => {
      draftZoom = Math.max(100, Math.min(300, Number(zoomRange.value) || 100));
      applyImgFrame(draftPosX, draftPosY, draftZoom);
    });
    frameBar.querySelector('.photo-frame-reset')?.addEventListener('click', (e) => {
      e.stopPropagation();
      draftPosX = 50;
      draftPosY = 50;
      draftZoom = 100;
      applyImgFrame(draftPosX, draftPosY, draftZoom);
    });
    frameBar.querySelector('.photo-frame-apply')?.addEventListener('click', (e) => {
      e.stopPropagation();
      setFramingMode(false, true);
    });
  }

  // Interactive pan & wheel zoom while framing
  wrap.addEventListener('pointerdown', (e) => {
    if (!isFraming || e.button !== 0) return;
    if (e.target.closest('.photo-frame-bar, .photo-controls, .photo-inline-sheet')) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const basePosX = draftPosX;
    const basePosY = draftPosY;
    const rect = wrap.getBoundingClientRect();
    const sens = 100 / Math.max(80, Math.min(rect.width, rect.height));
    wrap.classList.add('is-panning');
    try { wrap.setPointerCapture(e.pointerId); } catch (_) {}

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      // Moving mouse right shifts focal point left (revealing left part), natural drag feel
      draftPosX = Math.max(0, Math.min(100, basePosX - dx * sens));
      draftPosY = Math.max(0, Math.min(100, basePosY - dy * sens));
      applyImgFrame(draftPosX, draftPosY, draftZoom);
    };
    const onUp = () => {
      wrap.classList.remove('is-panning');
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerup', onUp);
      wrap.removeEventListener('pointercancel', onUp);
    };
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerup', onUp);
    wrap.addEventListener('pointercancel', onUp);
  });

  wrap.addEventListener('wheel', (e) => {
    if (!isFraming) return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.deltaY < 0 ? 10 : -10;
    draftZoom = Math.max(100, Math.min(300, draftZoom + step));
    applyImgFrame(draftPosX, draftPosY, draftZoom);
  }, { passive: false });

  const onFrameKey = (e) => {
    if (!isFraming) return;
    if (e.key === 'Escape') { e.stopPropagation(); setFramingMode(false, false); }
    else if (e.key === 'Enter') { e.stopPropagation(); setFramingMode(false, true); }
  };
  document.addEventListener('keydown', onFrameKey);

  card.querySelector('.photo-fit-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    item.fit = item.fit === 'contain' ? 'cover' : 'contain';
    ctx.saveOnly();
    ctx.rerenderCard(item);
  });

  card.querySelector('.photo-cap-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const cur = item.images[item.activeIndex];
    if (!cur) return;
    openInlineSheet({
      title: 'Подпись к фото',
      placeholder: 'Оставь пустым, чтобы скрыть',
      value: cur.caption || '',
      onSubmit: (val) => {
        cur.caption = val;
        ctx.saveOnly();
        ctx.rerenderCard(item);
      },
    });
  });

  card.querySelector('.photo-timer-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const curSec = Number(item.intervalSec) || 0;
    const nextIdx = (PHOTO_INTERVALS.indexOf(curSec) + 1) % PHOTO_INTERVALS.length;
    item.intervalSec = PHOTO_INTERVALS[nextIdx];
    ctx.saveOnly();
    ctx.rerenderCard(item);
    ctx.toast(item.intervalSec ? `Автосмена каждые ${item.intervalSec} сек` : 'Автосмена выключена');
  });

  card.querySelector('.photo-del-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!item.images.length) return;
    ctx.pushUndo();
    item.images.splice(item.activeIndex, 1);
    item.activeIndex = Math.max(0, Math.min(item.activeIndex, item.images.length - 1));
    ctx.saveOnly();
    ctx.rerenderCard(item);
    ctx.toast('Фото удалено');
  });

  const stepSlide = (delta) => {
    if (item.images.length < 2) return;
    item.activeIndex = (item.activeIndex + delta + item.images.length) % item.images.length;
    ctx.saveOnly();
    ctx.rerenderCard(item);
  };

  card.querySelector('.photo-prev')?.addEventListener('click', (e) => { e.stopPropagation(); stepSlide(-1); });
  card.querySelector('.photo-next')?.addEventListener('click', (e) => { e.stopPropagation(); stepSlide(1); });
  card.querySelectorAll('.photo-dot').forEach((dot) => {
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = Number(dot.dataset.i);
      if (Number.isFinite(target) && target >= 0 && target < item.images.length) {
        item.activeIndex = target;
        ctx.saveOnly();
        ctx.rerenderCard(item);
      }
    });
  });

  const sec = Number(item.intervalSec) || 0;
  const clearSlideTimer = () => {
    if (slideTimer) { clearInterval(slideTimer); slideTimer = null; }
  };
  const startSlideTimer = () => {
    clearSlideTimer();
    if (document.hidden || !card.isConnected || sec <= 0 || item.images.length <= 1) return;
    slideTimer = setInterval(() => {
      if (!card.isConnected) { clearSlideTimer(); return; }
      if (document.hidden || isFraming || (sheet && !sheet.hidden)) return;
      stepSlide(1);
    }, sec * 1000);
  };
  const onSlideVisChange = () => {
    if (document.hidden) clearSlideTimer();
    else startSlideTimer();
  };
  if (sec > 0 && item.images.length > 1) {
    document.addEventListener('visibilitychange', onSlideVisChange);
    startSlideTimer();
  }

  card._cleanup = () => {
    clearSlideTimer();
    document.removeEventListener('visibilitychange', onSlideVisChange);
    document.removeEventListener('keydown', onFrameKey);
  };
}
