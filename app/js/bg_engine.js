// Live organic silk/aurora background renderer for animated themes.
// Renders smooth, low-glare flowing ribbons inspired by background_желательно_живой.
import { COLOR_THEMES } from './model.js';

let canvas = null;
let ctx = null;
let rafId = 0;
let activeTheme = null;
let enabled = false;
let t = 0;

function hexToRgb(hex) {
  const h = String(hex || '#112233').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
}

function resize() {
  if (!canvas) return;
  // Render at half resolution for ultra-smooth soft blur + minimal GPU load
  const scale = 0.5;
  canvas.width = Math.max(320, Math.floor(window.innerWidth * scale));
  canvas.height = Math.max(200, Math.floor(window.innerHeight * scale));
}

function drawFrame() {
  if (!enabled || !ctx || !canvas || !activeTheme) return;
  const w = canvas.width;
  const h = canvas.height;
  const minD = Math.min(w, h);
  const maxD = Math.max(w, h);
  const pal = activeTheme.colors.map(hexToRgb);

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = activeTheme.base || '#07090f';
  ctx.fillRect(0, 0, w, h);

  const mode = activeTheme.mode || 'silk';

  if (mode === 'perimeter') {
    // Light Thunder: strictly per spec — deep storm core, minimal soft white
    // orbiting gently around outer edges, pushed away so the monitor never glares.
    ctx.globalCompositeOperation = 'lighter';
    const blobs = [
      { ang: t * 0.12, rx: w * 0.56, ry: h * 0.56, rad: maxD * 0.44, col: pal[0], a: 0.55 },
      { ang: t * 0.09 + 2.1, rx: w * 0.58, ry: h * 0.54, rad: maxD * 0.40, col: pal[1], a: 0.42 },
      { ang: t * 0.07 + 4.2, rx: w * 0.60, ry: h * 0.58, rad: maxD * 0.34, col: pal[2], a: 0.30 },
      // Minimal soft white/silver wisp kept far from screen center & outer border
      { ang: -t * 0.06 + 1.0, rx: w * 0.64, ry: h * 0.62, rad: maxD * 0.28, col: pal[3], a: 0.14 },
    ];
    for (const b of blobs) {
      const x = w * 0.5 + Math.cos(b.ang) * b.rx;
      const y = h * 0.5 + Math.sin(b.ang) * b.ry;
      const g = ctx.createRadialGradient(x, y, 0, x, y, b.rad);
      g.addColorStop(0, rgba(b.col, b.a));
      g.addColorStop(0.55, rgba(b.col, b.a * 0.32));
      g.addColorStop(1, rgba(b.col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  } else if (mode === 'silk') {
    // Organic S-curve glowing silk ribbon + soft edge aura (inspired by bg_1 / bg_3)
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const ang = t * (0.08 + i * 0.025) + i * 2.09;
      const cx = w * (0.5 + Math.cos(ang) * 0.38);
      const cy = h * (0.5 + Math.sin(ang * 0.85) * 0.36);
      const rad = maxD * (0.48 - i * 0.06);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, rgba(pal[i], 0.38));
      g.addColorStop(0.55, rgba(pal[i], 0.12));
      g.addColorStop(1, rgba(pal[i], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    // Flowing liquid ribbon fold
    ctx.save();
    ctx.translate(w * 0.5, h * 0.5);
    ctx.rotate(Math.sin(t * 0.09) * 0.35 + t * 0.03);
    const rg = ctx.createLinearGradient(-w * 0.5, -h * 0.4, w * 0.5, h * 0.4);
    rg.addColorStop(0, rgba(pal[0], 0));
    rg.addColorStop(0.32, rgba(pal[1], 0.24));
    rg.addColorStop(0.52, rgba(pal[2], 0.28));
    rg.addColorStop(0.70, rgba(pal[3], 0.12));
    rg.addColorStop(1, rgba(pal[0], 0));
    ctx.fillStyle = rg;
    ctx.beginPath();
    const amp = minD * 0.22;
    ctx.moveTo(-maxD, -amp);
    for (let x = -maxD; x <= maxD; x += 60) {
      const y = Math.sin(x * 0.004 + t * 0.22) * amp + Math.cos(x * 0.002 - t * 0.15) * (amp * 0.5);
      ctx.lineTo(x, y);
    }
    for (let x = maxD; x >= -maxD; x -= 60) {
      const y = Math.sin(x * 0.004 + t * 0.22 + 0.9) * amp + minD * 0.28;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.filter = 'blur(38px)';
    ctx.fill();
    ctx.restore();
  } else if (mode === 'pulse') {
    // Night Pulse: slow concentric deep-ocean ripples + orbiting cyan wisp
    ctx.globalCompositeOperation = 'lighter';
    const cx = w * (0.5 + Math.cos(t * 0.07) * 0.12);
    const cy = h * (0.5 + Math.sin(t * 0.06) * 0.12);
    for (let i = 0; i < 4; i++) {
      const phase = (t * 0.08 + i * 0.25) % 1;
      const rad = phase * maxD * 0.72 + minD * 0.08;
      const alpha = Math.sin(phase * Math.PI) * 0.20;
      const g = ctx.createRadialGradient(cx, cy, Math.max(1, rad - minD * 0.18), cx, cy, rad);
      g.addColorStop(0, rgba(pal[1], 0));
      g.addColorStop(0.6, rgba(pal[2], alpha));
      g.addColorStop(1, rgba(pal[3], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    const ox = w * (0.5 + Math.cos(-t * 0.1) * 0.44);
    const oy = h * (0.5 + Math.sin(-t * 0.1) * 0.42);
    const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, maxD * 0.42);
    og.addColorStop(0, rgba(pal[2], 0.30));
    og.addColorStop(1, rgba(pal[0], 0));
    ctx.fillStyle = og;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Aurora / Plasma: multi-orb smooth slow dance with subtle pale mist near edges
    ctx.globalCompositeOperation = 'lighter';
    const orbs = [
      { ang: t * 0.10, rx: w * 0.42, ry: h * 0.38, rad: maxD * 0.48, col: pal[0], a: 0.44 },
      { ang: t * 0.08 + 1.8, rx: w * 0.46, ry: h * 0.40, rad: maxD * 0.44, col: pal[1], a: 0.34 },
      { ang: -t * 0.07 + 3.4, rx: w * 0.44, ry: h * 0.44, rad: maxD * 0.38, col: pal[2], a: 0.26 },
      { ang: t * 0.05 + 5.0, rx: w * 0.56, ry: h * 0.54, rad: maxD * 0.30, col: pal[3], a: 0.13 },
    ];
    for (const o of orbs) {
      const x = w * 0.5 + Math.cos(o.ang) * o.rx;
      const y = h * 0.5 + Math.sin(o.ang) * o.ry;
      const g = ctx.createRadialGradient(x, y, 0, x, y, o.rad);
      g.addColorStop(0, rgba(o.col, o.a));
      g.addColorStop(0.55, rgba(o.col, o.a * 0.35));
      g.addColorStop(1, rgba(o.col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
  }

  // Subtle dark vignette so edges never glare and widgets pop cleanly
  ctx.globalCompositeOperation = 'source-over';
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, minD * 0.25, w * 0.5, h * 0.5, maxD * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,6,12,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
}

function isReducedOrLite() {
  return (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    || document.documentElement?.getAttribute('data-perf') === 'lite';
}

function loop() {
  if (!enabled || document.hidden) {
    rafId = 0;
    return;
  }
  t += 0.012;
  drawFrame();
  rafId = requestAnimationFrame(loop);
}

let visBound = false;
function onVisChange() {
  if (document.hidden) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  } else if (enabled && activeTheme && !isReducedOrLite() && !rafId) {
    rafId = requestAnimationFrame(loop);
  }
}

export function initBgEngine(canvasEl) {
  canvas = canvasEl;
  if (!canvas) return;
  ctx = canvas.getContext('2d', { alpha: false });
  resize();
  window.addEventListener('resize', resize);
  if (!visBound) {
    visBound = true;
    document.addEventListener('visibilitychange', onVisChange);
  }
}

export function setLiveTheme(themeKey) {
  const theme = COLOR_THEMES[themeKey] || null;
  activeTheme = theme;
  const reduced = isReducedOrLite();
  if (!theme || !canvas) {
    enabled = false;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (canvas) canvas.style.display = 'none';
    return;
  }
  canvas.style.display = 'block';
  enabled = true;
  drawFrame();
  if (reduced || document.hidden) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    return;
  }
  if (!rafId) rafId = requestAnimationFrame(loop);
}
