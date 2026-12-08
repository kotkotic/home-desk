// =========================================================================
// Home Desk v7.2 — Rare Milestone 60 FPS Canvas Confetti (js/delight_confetti.js)
// Strictly for 3 rare milestones: all todos done, Pomodoro focus complete,
// or habit streak hitting 7 / 14 / 30 days.
// =========================================================================

const THEME_PALETTES = {
  nothing: ['#F3F4F6', '#9CA3AF', '#34D399', '#F59E0B'],
  liquid: ['#E2E8F0', '#38BDF8', '#34D399', '#C084FC'],
  clay: ['#D97757', '#EAB308', '#6B9E78', '#F5EDE4'],
  gta6: ['#FF4D94', '#FFB84D', '#2CE6C8', '#A78BFA'],
};

let lastLaunchedAt = 0;

function resolveThemePalette() {
  const docEl = document.documentElement;
  const theme = String(docEl?.getAttribute('data-theme') || 'clay').toLowerCase();
  const base = THEME_PALETTES[theme] || THEME_PALETTES.clay;
  let liveAccent = '';
  try {
    liveAccent = getComputedStyle(docEl).getPropertyValue('--accent').trim();
  } catch (_) {}
  const list = liveAccent ? [liveAccent, ...base] : [...base];
  return list.filter((c) => typeof c === 'string' && c.length > 0);
}

function resolveOrigin(originEl, x, y) {
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  if (typeof x === 'number' && typeof y === 'number') {
    return { x, y };
  }
  if (originEl && typeof originEl.getBoundingClientRect === 'function') {
    const r = originEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return {
        x: Math.max(40, Math.min(vw - 40, r.left + r.width * 0.5)),
        y: Math.max(40, Math.min(vh - 40, r.top + Math.min(r.height * 0.25, 64))),
      };
    }
  }
  return { x: vw * 0.5, y: vh * 0.35 };
}

export function launchConfetti({ originEl = null, x = null, y = null, count = 54 } = {}) {
  try {
    if (document.documentElement?.getAttribute('data-perf') === 'lite') {
      return;
    }
    if (typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    if (window.HDSfxEngine && !window.HDSfxEngine.isCelebrationsEnabled()) {
      return;
    }

    const now = performance.now();
    if (now - lastLaunchedAt < 1200) return;
    lastLaunchedAt = now;

    const palette = resolveThemePalette();
    const origin = resolveOrigin(originEl, x, y);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;';
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }

    const particles = [];
    const total = Math.max(16, Math.min(80, Number(count) || 54));
    for (let i = 0; i < total; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 0.92;
      const angle = -Math.PI / 2 + spread;
      const speed = 260 + Math.random() * 440;
      const shapeRoll = Math.random();
      const shape = shapeRoll < 0.5 ? 'ribbon' : (shapeRoll < 0.8 ? 'rect' : 'circle');
      particles.push({
        x: origin.x + (Math.random() - 0.5) * 18,
        y: origin.y + (Math.random() - 0.5) * 12,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        w: shape === 'ribbon' ? 4 + Math.random() * 4 : (shape === 'rect' ? 6 + Math.random() * 4 : 3.5 + Math.random() * 2.5),
        h: shape === 'ribbon' ? 10 + Math.random() * 8 : (shape === 'rect' ? 5 + Math.random() * 4 : 0),
        shape,
        color: palette[i % palette.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        phase: Math.random() * Math.PI * 2,
        phaseSpeed: 5 + Math.random() * 5,
        life: 0,
        maxLife: 1.45 + Math.random() * 0.75,
      });
    }

    let rafId = 0;
    let cleaned = false;
    let prevTime = performance.now();
    const startTime = prevTime;

    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', cleanup);
      canvas.remove();
    };

    const onVisibilityChange = () => {
      if (document.hidden) cleanup();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', cleanup);

    const frame = (ts) => {
      if (cleaned) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - prevTime) / 1000));
      prevTime = ts;

      if (ts - startTime >= 2400) {
        cleanup();
        return;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      let alive = 0;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) continue;

        alive++;
        const drag = Math.pow(0.24, dt);
        p.vx *= drag;
        p.vy = p.vy * drag + 580 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;
        p.phase += p.phaseSpeed * dt;

        const progress = p.life / p.maxLife;
        const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
        const tilt = Math.cos(p.phase);

        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.abs(tilt) * 0.75 + 0.25);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'ribbon') {
          ctx.beginPath();
          ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 1.5);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive === 0) {
        cleanup();
        return;
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
  } catch (_) {}
}
