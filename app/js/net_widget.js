// Corner Network Status Badge + Diagnostics Popover (v5.10.1)
// Features: Crisp inline SVG country flags (Windows-safe), IP/Country/City/ISP/ASN/UTC via ipwho.is,
// Cloudflare Ping + Jitter + 5MB Download + 1MB Upload + Ping Sparkline, DoH DNS Check (Cloudflare + Google + AdGuard)

const BG_REFRESH_MS = 3 * 60 * 1000;
const SPEED_DOWN_BYTES = 5000000;
const SPEED_UP_BYTES = 1000000;
const MAX_PING_HISTORY = 14;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Crisp 4:3 inline SVG flags for top VPN & world countries (renders identically on Windows, macOS, Linux, offline)
const SVG_FLAGS = {
  // Nordic crosses
  NO: '<rect width="28" height="21" fill="#BA0C2F"/><rect x="7" width="5" height="21" fill="#FFF"/><rect y="8" width="28" height="5" fill="#FFF"/><rect x="8.25" width="2.5" height="21" fill="#00205B"/><rect y="9.25" width="28" height="2.5" fill="#00205B"/>',
  SE: '<rect width="28" height="21" fill="#006AA7"/><rect x="8" width="3.8" height="21" fill="#FECC02"/><rect y="8.6" width="28" height="3.8" fill="#FECC02"/>',
  FI: '<rect width="28" height="21" fill="#FFF"/><rect x="7.5" width="4.5" height="21" fill="#003580"/><rect y="8.25" width="28" height="4.5" fill="#003580"/>',
  DK: '<rect width="28" height="21" fill="#C8102E"/><rect x="8" width="3.4" height="21" fill="#FFF"/><rect y="8.8" width="28" height="3.4" fill="#FFF"/>',
  IS: '<rect width="28" height="21" fill="#02529C"/><rect x="7" width="5" height="21" fill="#FFF"/><rect y="8" width="28" height="5" fill="#FFF"/><rect x="8.25" width="2.5" height="21" fill="#DC1E35"/><rect y="9.25" width="28" height="2.5" fill="#DC1E35"/>',
  // Horizontal tricolors & bicolors
  NL: '<rect width="28" height="7" fill="#AE1C28"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#21468B"/>',
  DE: '<rect width="28" height="7" fill="#181818"/><rect y="7" width="28" height="7" fill="#DD0000"/><rect y="14" width="28" height="7" fill="#FFCE00"/>',
  RU: '<rect width="28" height="7" fill="#FFF"/><rect y="7" width="28" height="7" fill="#0039A6"/><rect y="14" width="28" height="7" fill="#D52B1E"/>',
  UA: '<rect width="28" height="10.5" fill="#0057B7"/><rect y="10.5" width="28" height="10.5" fill="#FFD700"/>',
  PL: '<rect width="28" height="10.5" fill="#FFF"/><rect y="10.5" width="28" height="10.5" fill="#DC143C"/>',
  AT: '<rect width="28" height="7" fill="#ED2939"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#ED2939"/>',
  LU: '<rect width="28" height="7" fill="#ED2939"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#00A1DE"/>',
  EE: '<rect width="28" height="7" fill="#0072CE"/><rect y="7" width="28" height="7" fill="#181818"/><rect y="14" width="28" height="7" fill="#FFF"/>',
  LV: '<rect width="28" height="21" fill="#9E3039"/><rect y="8.4" width="28" height="4.2" fill="#FFF"/>',
  LT: '<rect width="28" height="7" fill="#FDB913"/><rect y="7" width="28" height="7" fill="#006A44"/><rect y="14" width="28" height="7" fill="#C1272D"/>',
  BG: '<rect width="28" height="7" fill="#FFF"/><rect y="7" width="28" height="7" fill="#00966E"/><rect y="14" width="28" height="7" fill="#D62612"/>',
  HU: '<rect width="28" height="7" fill="#CE2939"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#477050"/>',
  AM: '<rect width="28" height="7" fill="#D90012"/><rect y="7" width="28" height="7" fill="#0033A0"/><rect y="14" width="28" height="7" fill="#F2A800"/>',
  ID: '<rect width="28" height="10.5" fill="#CE1126"/><rect y="10.5" width="28" height="10.5" fill="#FFF"/>',
  ES: '<rect width="28" height="5.25" fill="#AA151B"/><rect y="5.25" width="28" height="10.5" fill="#F1BF00"/><rect y="15.75" width="28" height="5.25" fill="#AA151B"/>',
  // Vertical tricolors
  FR: '<rect width="9.34" height="21" fill="#002395"/><rect x="9.34" width="9.33" height="21" fill="#FFF"/><rect x="18.67" width="9.33" height="21" fill="#ED2939"/>',
  IT: '<rect width="9.34" height="21" fill="#009246"/><rect x="9.34" width="9.33" height="21" fill="#FFF"/><rect x="18.67" width="9.33" height="21" fill="#CE2B37"/>',
  BE: '<rect width="9.34" height="21" fill="#181818"/><rect x="9.34" width="9.33" height="21" fill="#FAE042"/><rect x="18.67" width="9.33" height="21" fill="#ED2939"/>',
  IE: '<rect width="9.34" height="21" fill="#169B62"/><rect x="9.34" width="9.33" height="21" fill="#FFF"/><rect x="18.67" width="9.33" height="21" fill="#FF883E"/>',
  RO: '<rect width="9.34" height="21" fill="#002B7F"/><rect x="9.34" width="9.33" height="21" fill="#FCD116"/><rect x="18.67" width="9.33" height="21" fill="#CE1126"/>',
  MD: '<rect width="9.34" height="21" fill="#0046AE"/><rect x="9.34" width="9.33" height="21" fill="#FFD200"/><rect x="18.67" width="9.33" height="21" fill="#CC092F"/><circle cx="14" cy="10.5" r="2.2" fill="#8B5A2B"/>',
  // Distinctive flags
  CH: '<rect width="28" height="21" fill="#DA291C"/><rect x="11.5" y="4.5" width="5" height="12" fill="#FFF"/><rect x="8" y="8" width="12" height="5" fill="#FFF"/>',
  CZ: '<rect width="28" height="10.5" fill="#FFF"/><rect y="10.5" width="28" height="10.5" fill="#D7141A"/><polygon points="0,0 13,10.5 0,21" fill="#11457E"/>',
  GB: '<rect width="28" height="21" fill="#012169"/><path d="M0,0 L28,21 M28,0 L0,21" stroke="#FFF" stroke-width="4.2"/><path d="M0,0 L28,21 M28,0 L0,21" stroke="#C8102E" stroke-width="2"/><path d="M14,0 V21 M0,10.5 H28" stroke="#FFF" stroke-width="6"/><path d="M14,0 V21 M0,10.5 H28" stroke="#C8102E" stroke-width="3.4"/>',
  US: '<rect width="28" height="21" fill="#B22234"/><path d="M0,2.4 H28 M0,5.6 H28 M0,8.8 H28 M0,12 H28 M0,15.2 H28 M0,18.4 H28" stroke="#FFF" stroke-width="1.6"/><rect width="12.5" height="11.2" fill="#3C3B6E"/><g fill="#FFF"><circle cx="2.5" cy="2.5" r=".7"/><circle cx="6.2" cy="2.5" r=".7"/><circle cx="9.9" cy="2.5" r=".7"/><circle cx="4.3" cy="5.6" r=".7"/><circle cx="8.1" cy="5.6" r=".7"/><circle cx="2.5" cy="8.7" r=".7"/><circle cx="6.2" cy="8.7" r=".7"/><circle cx="9.9" cy="8.7" r=".7"/></g>',
  CA: '<rect width="7" height="21" fill="#D80621"/><rect x="7" width="14" height="21" fill="#FFF"/><rect x="21" width="7" height="21" fill="#D80621"/><polygon points="14,5.5 15.4,9.2 18.4,8.6 16.4,11.6 17.4,13.6 14.7,13.2 14.7,16 13.3,16 13.3,13.2 10.6,13.6 11.6,11.6 9.6,8.6 12.6,9.2" fill="#D80621"/>',
  JP: '<rect width="28" height="21" fill="#FFF"/><circle cx="14" cy="10.5" r="5.5" fill="#BC002D"/>',
  KR: '<rect width="28" height="21" fill="#FFF"/><circle cx="14" cy="10.5" r="5" fill="#C60C30"/><path d="M9,10.5 A5,5 0 0,0 19,10.5 A2.5,2.5 0 0,1 14,10.5 A2.5,2.5 0 0,0 9,10.5Z" fill="#003478"/>',
  TR: '<rect width="28" height="21" fill="#E30A17"/><circle cx="11.2" cy="10.5" r="4.8" fill="#FFF"/><circle cx="12.6" cy="10.5" r="3.8" fill="#E30A17"/><polygon points="17.8,10.5 19.6,9.9 18.5,11.4 18.5,9.6 19.6,11.1" fill="#FFF"/>',
  KZ: '<rect width="28" height="21" fill="#00AFCA"/><circle cx="14" cy="9.5" r="3.8" fill="#FEC50C"/><path d="M9.5,14.5 Q14,12.5 18.5,14.5" stroke="#FEC50C" stroke-width="1.5" fill="none"/>',
  BY: '<rect width="28" height="14" fill="#CE1720"/><rect y="14" width="28" height="7" fill="#007C30"/><rect width="4.2" height="21" fill="#FFF"/><rect x="1" width="2.2" height="21" fill="#CE1720" stroke="#FFF" stroke-dasharray="2 2"/>',
  GE: '<rect width="28" height="21" fill="#FFF"/><rect x="11.8" width="4.4" height="21" fill="#FF0000"/><rect y="8.3" width="28" height="4.4" fill="#FF0000"/><g fill="#FF0000"><rect x="4.8" y="2.8" width="2.4" height="1"/><rect x="5.5" y="2.1" width="1" height="2.4"/><rect x="20.8" y="2.8" width="2.4" height="1"/><rect x="21.5" y="2.1" width="1" height="2.4"/><rect x="4.8" y="16.8" width="2.4" height="1"/><rect x="5.5" y="16.1" width="1" height="2.4"/><rect x="20.8" y="16.8" width="2.4" height="1"/><rect x="21.5" y="16.1" width="1" height="2.4"/></g>',
  AZ: '<rect width="28" height="7" fill="#00B5E2"/><rect y="7" width="28" height="7" fill="#EF3340"/><rect y="14" width="28" height="7" fill="#509E2F"/><circle cx="13.5" cy="10.5" r="2.3" fill="#FFF"/><circle cx="14.3" cy="10.5" r="1.8" fill="#EF3340"/>',
  SG: '<rect width="28" height="10.5" fill="#EF3340"/><rect y="10.5" width="28" height="10.5" fill="#FFF"/><circle cx="6.2" cy="5.2" r="3.2" fill="#FFF"/><circle cx="7.4" cy="5.2" r="2.6" fill="#EF3340"/>',
  HK: '<rect width="28" height="21" fill="#DE2910"/><circle cx="14" cy="10.5" r="4.5" fill="none" stroke="#FFF" stroke-width="2" stroke-dasharray="3.2 2.4"/>',
  IL: '<rect width="28" height="21" fill="#FFF"/><rect y="2.2" width="28" height="2.6" fill="#0038B8"/><rect y="16.2" width="28" height="2.6" fill="#0038B8"/><polygon points="14,6.4 17.5,12.5 10.5,12.5" fill="none" stroke="#0038B8" stroke-width="1.2"/><polygon points="14,14.6 17.5,8.5 10.5,8.5" fill="none" stroke="#0038B8" stroke-width="1.2"/>',
  AE: '<rect x="7" width="21" height="7" fill="#00732F"/><rect x="7" y="7" width="21" height="7" fill="#FFF"/><rect x="7" y="14" width="21" height="7" fill="#181818"/><rect width="7.5" height="21" fill="#FF0000"/>',
  GR: '<rect width="28" height="21" fill="#0D5EAF"/><path d="M0,3.5 H28 M0,8.2 H28 M0,12.8 H28 M0,17.5 H28" stroke="#FFF" stroke-width="2.3"/><rect width="11.5" height="11.5" fill="#0D5EAF"/><path d="M5.75,0 V11.5 M0,5.75 H11.5" stroke="#FFF" stroke-width="2.4"/>',
  PT: '<rect width="11" height="21" fill="#006600"/><rect x="11" width="17" height="21" fill="#FF0000"/><circle cx="11" cy="10.5" r="3.8" fill="#FFCC00"/>',
  BR: '<rect width="28" height="21" fill="#009B3A"/><polygon points="14,2.5 25,10.5 14,18.5 3,10.5" fill="#FEDF00"/><circle cx="14" cy="10.5" r="3.8" fill="#002776"/>',
  AU: '<rect width="28" height="21" fill="#00008B"/><rect width="13" height="10" fill="#012169"/><path d="M0,0 L13,10 M13,0 L0,10" stroke="#FFF" stroke-width="1.8"/><path d="M6.5,0 V10 M0,5 H13" stroke="#FFF" stroke-width="2.8"/><path d="M6.5,0 V10 M0,5 H13" stroke="#C8102E" stroke-width="1.5"/><g fill="#FFF"><circle cx="21" cy="5.5" r="1.1"/><circle cx="23.5" cy="9.5" r="1"/><circle cx="19" cy="11.5" r="1"/><circle cx="21.5" cy="15.5" r="1.2"/><circle cx="6.5" cy="15.5" r="1.5"/></g>',
  IN: '<rect width="28" height="7" fill="#FF9933"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#138808"/><circle cx="14" cy="10.5" r="2.4" fill="none" stroke="#000080" stroke-width="1.1"/>',
  VN: '<rect width="28" height="21" fill="#DA251D"/><polygon points="14,5.2 15.5,9.6 20,9.6 16.4,12.2 17.8,16.5 14,13.9 10.2,16.5 11.6,12.2 8,9.6 12.5,9.6" fill="#FFFF00"/>',
  TH: '<rect width="28" height="21" fill="#A51931"/><rect y="3.5" width="28" height="14" fill="#F4F5F8"/><rect y="7" width="28" height="7" fill="#2D2A4A"/>',
  RS: '<rect width="28" height="7" fill="#C6363C"/><rect y="7" width="28" height="7" fill="#0C4076"/><rect y="14" width="28" height="7" fill="#FFF"/>',
  SK: '<rect width="28" height="7" fill="#FFF"/><rect y="7" width="28" height="7" fill="#0B4EA2"/><rect y="14" width="28" height="7" fill="#EE1C25"/>',
  SI: '<rect width="28" height="7" fill="#FFF"/><rect y="7" width="28" height="7" fill="#005DA4"/><rect y="14" width="28" height="7" fill="#ED1C24"/>',
  HR: '<rect width="28" height="7" fill="#FF0000"/><rect y="7" width="28" height="7" fill="#FFF"/><rect y="14" width="28" height="7" fill="#171796"/>',
  CY: '<rect width="28" height="21" fill="#FFF"/><ellipse cx="14" cy="9.5" rx="5.5" ry="3.2" fill="#D57800"/><path d="M9.5,15 Q14,13 18.5,15" stroke="#4E5B31" stroke-width="1.3" fill="none"/>',
  UZ: '<rect width="28" height="6.5" fill="#0099B5"/><rect y="7.2" width="28" height="6.6" fill="#FFF"/><rect y="14.5" width="28" height="6.5" fill="#1EB53A"/><rect y="6.5" width="28" height=".7" fill="#CE1126"/><rect y="13.8" width="28" height=".7" fill="#CE1126"/>',
};

const GLOBE_SVG = '<svg class="net-flag-globe" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/></svg>';

export function countryCodeToFlag(code) {
  const cc = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return '🌐';
  return String.fromCodePoint(
    0x1F1E6 + cc.charCodeAt(0) - 65,
    0x1F1E6 + cc.charCodeAt(1) - 65,
  );
}

export function renderFlagMarkup(code, countryName = '') {
  const cc = String(code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc)) return GLOBE_SVG;
  const label = esc(countryName || cc);
  const svgInner = SVG_FLAGS[cc];
  if (svgInner) {
    return `<svg class="net-flag-svg" viewBox="0 0 28 21" role="img" aria-label="${label}">${svgInner}</svg>`;
  }
  const lower = cc.toLowerCase();
  return `<img class="net-flag-img" src="https://flagcdn.com/w40/${lower}.png" alt="${label}" data-cc="${cc}">`;
}

function attachFlagImgFallback(container) {
  const img = container?.querySelector('.net-flag-img');
  if (!img) return;
  img.addEventListener('error', () => {
    const cc = img.dataset.cc || '??';
    container.innerHTML = `<span class="net-flag-code">${esc(cc)}</span>`;
  }, { once: true });
}

function median(nums) {
  if (!nums.length) return null;
  const sorted = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function calcJitter(nums) {
  if (nums.length < 2) return null;
  let sum = 0;
  for (let i = 1; i < nums.length; i += 1) {
    sum += Math.abs(nums[i] - nums[i - 1]);
  }
  return Math.round(sum / (nums.length - 1));
}

function pingQuality(ms) {
  if (ms == null || !Number.isFinite(ms)) return { cls: '', label: '' };
  if (ms < 65) return { cls: 'ok', label: 'Отлично' };
  if (ms <= 150) return { cls: 'warn', label: 'Норма' };
  return { cls: 'err', label: 'Высокий' };
}

function fmtSpeed(mbps) {
  if (mbps == null || !Number.isFinite(mbps)) return '—';
  if (mbps >= 100) return `${Math.round(mbps)} Mbps`;
  if (mbps >= 10) return `${mbps.toFixed(1)} Mbps`;
  return `${mbps.toFixed(2)} Mbps`;
}

function fmtClock(ts, withSec = false) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n) => String(n).padStart(2, '0');
  return withSec
    ? `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
    : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function renderSparklineSvg(history) {
  if (!history || history.length < 2) return '';
  const w = 100;
  const h = 22;
  const padY = 3;
  const min = Math.min(...history);
  const max = Math.max(...history);
  const span = Math.max(10, max - min);
  const pts = history.map((v, i) => {
    const x = (i / (history.length - 1)) * w;
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const lastPt = pts[pts.length - 1].split(',');
  return `
    <svg class="net-spark-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <polyline points="${pts.join(' ')}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="2.2" fill="currentColor"/>
    </svg>`;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

export function initNetBadge({ host, getSettings, onMetricChange, onHomeCountryChange, toast }) {
  if (!host) return { sync() {}, destroy() {} };

  const netState = {
    open: false,
    ipRevealed: false,
    loadingGeo: false,
    geo: null, // { country, country_code, city, isp, asn, utc, ip }
    geoError: false,
    pingMs: null,
    jitterMs: null,
    pingHistory: [],
    pingError: false,
    speedMbps: null,
    uploadMbps: null,
    speedTesting: false,
    speedStep: '',
    speedProgress: 0,
    speedUpdatedAt: 0,
    speedError: '',
    dnsTesting: false,
    dns: {
      cloudflare: null,
      google: null,
      adguard: null,
    },
    lastRefreshAt: 0,
  };

  let bgTimer = null;
  let initialized = false;
  let ipCopyTimer = 0;

  const isEnabled = () => {
    const s = getSettings ? getSettings() : {};
    return s?.showNetBadge !== false;
  };

  const getMetric = () => {
    const s = getSettings ? getSettings() : {};
    return s?.netBadgeMetric === 'speed' ? 'speed' : 'ping';
  };

  const getHomeCountry = () => {
    const s = getSettings ? getSettings() : {};
    const raw = String(s?.netHomeCountry || 'RU').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
    return raw.length === 2 ? raw : 'RU';
  };

  const pushPingSample = (ms) => {
    if (!Number.isFinite(ms)) return;
    netState.pingHistory.push(ms);
    if (netState.pingHistory.length > MAX_PING_HISTORY) {
      netState.pingHistory.shift();
    }
  };

  // Build static shell once
  host.innerHTML = `
    <div class="net-popover" role="dialog" aria-label="Диагностика сети" hidden>
      <div class="net-pop-head">
        <div class="net-pop-title">
          <span class="net-pop-dot"></span>
          <span>Диагностика сети</span>
        </div>
        <div class="net-pop-actions">
          <button type="button" class="net-icon-btn net-report-btn" title="Копировать краткий отчёт" aria-label="Копировать отчёт">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button type="button" class="net-icon-btn net-refresh-btn" title="Обновить IP и пинг (после смены VPN)" aria-label="Обновить">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>
          </button>
          <button type="button" class="net-icon-btn net-close-btn" title="Закрыть" aria-label="Закрыть">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </div>

      <div class="net-section">
        <div class="net-sec-head">
          <span class="net-sec-label">Выход в сеть</span>
          <div class="net-sec-meta">
            <span class="net-vpn-pill is-wait" title="Сравнение текущей страны с домашней">
              <span class="net-vpn-dot"></span>
              <span class="net-vpn-lbl">Проверка…</span>
            </span>
            <span class="net-sec-time net-geo-time"></span>
          </div>
        </div>
        <div class="net-geo-card">
          <div class="net-geo-top">
            <span class="net-geo-flag">${GLOBE_SVG}</span>
            <div class="net-geo-info">
              <div class="net-geo-place-row">
                <span class="net-geo-place">Определение…</span>
                <span class="net-geo-cc" hidden></span>
              </div>
              <div class="net-geo-isp">—</div>
            </div>
          </div>
          <div class="net-ip-row">
            <span class="net-ip-lbl">IP</span>
            <code class="net-ip-val blurred">—.—.—.—</code>
            <div class="net-ip-btns">
              <button type="button" class="net-mini-btn net-ip-toggle">Показать</button>
              <button type="button" class="net-mini-btn net-ip-copy">Копировать</button>
            </div>
          </div>
          <div class="net-home-row">
            <label class="net-home-lbl" for="netHomeCcInput">Домашняя страна</label>
            <div class="net-home-controls">
              <input id="netHomeCcInput" type="text" class="net-home-input" maxlength="2" value="RU" title="Двухбуквенный код страны для определения VPN (например RU, DE, US)" aria-label="Код домашней страны">
              <button type="button" class="net-mini-btn net-recheck-btn" title="Перепроверить IP, страну и пинг">Перепроверить</button>
            </div>
          </div>
        </div>
      </div>

      <div class="net-section">
        <div class="net-sec-head">
          <span class="net-sec-label">Канал и скорость (Cloudflare)</span>
          <span class="net-quality-badge" hidden></span>
        </div>
        <div class="net-speed-grid">
          <div class="net-stat-box">
            <span class="net-stat-k">Пинг</span>
            <strong class="net-stat-v net-stat-ping">—</strong>
          </div>
          <div class="net-stat-box">
            <span class="net-stat-k">Джиттер</span>
            <strong class="net-stat-v net-stat-jitter">—</strong>
          </div>
          <div class="net-stat-box">
            <span class="net-stat-k">Загрузка</span>
            <strong class="net-stat-v net-stat-speed">—</strong>
          </div>
          <div class="net-stat-box">
            <span class="net-stat-k">Отдача</span>
            <strong class="net-stat-v net-stat-upload">—</strong>
          </div>
        </div>
        <div class="net-spark-row" hidden>
          <span class="net-spark-lbl">История пинга</span>
          <div class="net-spark-host"></div>
          <span class="net-spark-range"></span>
        </div>
        <div class="net-progress-wrap" hidden>
          <div class="net-progress-bar"><span class="net-progress-fill"></span></div>
          <div class="net-progress-step"></div>
        </div>
        <div class="net-speed-foot">
          <button type="button" class="net-action-btn net-speed-btn">Проверить скорость</button>
          <div class="net-metric-seg" role="group" aria-label="Метрика в капсуле">
            <button type="button" class="net-seg-btn" data-metric="ping" title="Показывать пинг в капсуле">ms</button>
            <button type="button" class="net-seg-btn" data-metric="speed" title="Показывать скорость в капсуле">Mbps</button>
          </div>
        </div>
      </div>

      <div class="net-section">
        <div class="net-sec-head">
          <span class="net-sec-label">Проверка DNS (DoH)</span>
          <button type="button" class="net-mini-btn net-dns-btn">Проверить DNS</button>
        </div>
        <div class="net-dns-list">
          <div class="net-dns-row" data-dns="cloudflare">
            <span class="net-dns-name">Cloudflare 1.1.1.1</span>
            <span class="net-dns-val muted">Не проверено</span>
          </div>
          <div class="net-dns-row" data-dns="google">
            <span class="net-dns-name">Google 8.8.8.8</span>
            <span class="net-dns-val muted">Не проверено</span>
          </div>
          <div class="net-dns-row" data-dns="adguard">
            <span class="net-dns-name">AdGuard 94.140.14.14</span>
            <span class="net-dns-val muted">Не проверено</span>
          </div>
        </div>
      </div>
    </div>

    <button type="button" class="net-pill" aria-expanded="false" aria-haspopup="dialog" title="Диагностика сети">
      <span class="net-pill-flag">${GLOBE_SVG}</span>
      <span class="net-pill-dot"></span>
      <span class="net-pill-val">…</span>
    </button>
  `;

  const popover = host.querySelector('.net-popover');
  const pill = host.querySelector('.net-pill');
  const pillFlag = host.querySelector('.net-pill-flag');
  const pillDot = host.querySelector('.net-pill-dot');
  const pillVal = host.querySelector('.net-pill-val');
  const popDot = host.querySelector('.net-pop-dot');
  const reportBtn = host.querySelector('.net-report-btn');
  const refreshBtn = host.querySelector('.net-refresh-btn');
  const closeBtn = host.querySelector('.net-close-btn');
  const geoFlag = host.querySelector('.net-geo-flag');
  const geoPlace = host.querySelector('.net-geo-place');
  const geoCc = host.querySelector('.net-geo-cc');
  const geoIsp = host.querySelector('.net-geo-isp');
  const geoTime = host.querySelector('.net-geo-time');
  const vpnPill = host.querySelector('.net-vpn-pill');
  const vpnLbl = host.querySelector('.net-vpn-lbl');
  const homeInput = host.querySelector('.net-home-input');
  const recheckBtn = host.querySelector('.net-recheck-btn');
  const ipVal = host.querySelector('.net-ip-val');
  const ipToggle = host.querySelector('.net-ip-toggle');
  const ipCopy = host.querySelector('.net-ip-copy');
  const qualityBadge = host.querySelector('.net-quality-badge');
  const statPing = host.querySelector('.net-stat-ping');
  const statJitter = host.querySelector('.net-stat-jitter');
  const statSpeed = host.querySelector('.net-stat-speed');
  const statUpload = host.querySelector('.net-stat-upload');
  const sparkRow = host.querySelector('.net-spark-row');
  const sparkHost = host.querySelector('.net-spark-host');
  const sparkRange = host.querySelector('.net-spark-range');
  const progressWrap = host.querySelector('.net-progress-wrap');
  const progressFill = host.querySelector('.net-progress-fill');
  const progressStep = host.querySelector('.net-progress-step');
  const speedBtn = host.querySelector('.net-speed-btn');
  const dnsBtn = host.querySelector('.net-dns-btn');
  const dnsCfVal = host.querySelector('[data-dns="cloudflare"] .net-dns-val');
  const dnsGoVal = host.querySelector('[data-dns="google"] .net-dns-val');
  const dnsAgVal = host.querySelector('[data-dns="adguard"] .net-dns-val');
  const metricBtns = host.querySelectorAll('.net-seg-btn');

  let lastRenderedFlagCode = null;

  function renderUI() {
    const enabled = isEnabled();
    host.hidden = !enabled;
    if (!enabled) {
      netState.open = false;
      popover.hidden = true;
      pill.setAttribute('aria-expanded', 'false');
      return;
    }

    const cc = netState.geo?.country_code || '';
    const country = netState.geo?.country || '';
    if (cc !== lastRenderedFlagCode) {
      lastRenderedFlagCode = cc;
      const flagHtml = renderFlagMarkup(cc, country);
      pillFlag.innerHTML = flagHtml;
      geoFlag.innerHTML = flagHtml;
      attachFlagImgFallback(pillFlag);
      attachFlagImgFallback(geoFlag);
    }

    const metric = getMetric();
    const isOffline = netState.pingError && netState.geoError;
    const pq = pingQuality(netState.pingMs);

    if (metric === 'speed' && netState.speedMbps != null) {
      pillVal.textContent = fmtSpeed(netState.speedMbps);
    } else if (netState.pingMs != null) {
      pillVal.textContent = `${netState.pingMs} ms`;
    } else if (isOffline) {
      pillVal.textContent = 'Офлайн';
    } else {
      pillVal.textContent = '…';
    }

    pillDot.className = 'net-pill-dot';
    if (isOffline) pillDot.classList.add('err');
    else if (pq.cls) pillDot.classList.add(pq.cls);

    pill.classList.toggle('open', netState.open);
    pill.setAttribute('aria-expanded', netState.open ? 'true' : 'false');
    popover.hidden = !netState.open;

    // Header status dot
    popDot.classList.toggle('ok', !isOffline && (netState.pingMs != null || Boolean(netState.geo)));
    popDot.classList.toggle('err', isOffline);
    refreshBtn.classList.toggle('spinning', netState.loadingGeo);

    // Geo card & VPN state
    const homeCc = getHomeCountry();
    if (homeInput && document.activeElement !== homeInput) {
      homeInput.value = homeCc;
    }
    const upperCc = cc ? cc.toUpperCase() : '';
    const isVpn = Boolean(upperCc && homeCc && upperCc !== homeCc);
    if (vpnPill && vpnLbl) {
      vpnPill.classList.remove('is-vpn', 'is-direct', 'is-wait');
      if (upperCc) {
        vpnPill.classList.add(isVpn ? 'is-vpn' : 'is-direct');
        vpnLbl.textContent = isVpn ? `VPN · ${upperCc}` : `Прямой · ${upperCc}`;
        vpnPill.title = isVpn
          ? `Выход через ${upperCc} (отличается от домашней ${homeCc})`
          : `Прямое подключение (совпадает с домашней ${homeCc})`;
      } else if (netState.geoError) {
        vpnPill.classList.add('is-wait');
        vpnLbl.textContent = 'Нет данных';
      } else {
        vpnPill.classList.add('is-wait');
        vpnLbl.textContent = 'Проверка…';
      }
    }
    if (recheckBtn) {
      recheckBtn.disabled = netState.loadingGeo;
      recheckBtn.textContent = netState.loadingGeo ? 'Проверка…' : 'Перепроверить';
    }
    geoTime.textContent = netState.lastRefreshAt ? fmtClock(netState.lastRefreshAt) : '';
    if (netState.geo) {
      const place = [netState.geo.country, netState.geo.city].filter(Boolean).join(', ');
      geoPlace.textContent = place || 'Неизвестно';
      if (cc) {
        geoCc.textContent = cc.toUpperCase();
        geoCc.hidden = false;
      } else {
        geoCc.hidden = true;
      }
      const metaParts = [
        netState.geo.isp || 'Провайдер не определён',
        netState.geo.asn ? `AS${netState.geo.asn}` : '',
        netState.geo.utc ? `UTC${netState.geo.utc}` : '',
      ].filter(Boolean);
      geoIsp.textContent = metaParts.join(' · ');
      geoIsp.title = metaParts.join(' · ');
      ipVal.textContent = netState.geo.ip || '—';
    } else if (netState.geoError) {
      geoPlace.textContent = 'Нет соединения';
      geoCc.hidden = true;
      geoIsp.textContent = 'Не удалось запросить ipwho.is';
      ipVal.textContent = '—';
    } else {
      geoPlace.textContent = 'Определение…';
      geoCc.hidden = true;
      geoIsp.textContent = 'Запрос к ipwho.is';
      ipVal.textContent = '—.—.—.—';
    }

    ipVal.classList.toggle('blurred', !netState.ipRevealed);
    ipToggle.textContent = netState.ipRevealed ? 'Скрыть' : 'Показать';
    ipCopy.disabled = !netState.geo?.ip;

    // Speed, ping, jitter, upload
    statPing.className = 'net-stat-v net-stat-ping';
    if (netState.pingMs != null) {
      statPing.textContent = `${netState.pingMs} ms`;
      if (pq.cls) statPing.classList.add(pq.cls);
    } else {
      statPing.textContent = netState.pingError ? 'Ошибка' : '—';
    }

    statJitter.textContent = netState.jitterMs != null ? `±${netState.jitterMs} ms` : '—';
    statSpeed.textContent = netState.speedMbps != null
      ? fmtSpeed(netState.speedMbps)
      : (netState.speedError ? 'Ошибка' : '—');
    statUpload.textContent = netState.uploadMbps != null ? fmtSpeed(netState.uploadMbps) : '—';

    if (pq.label) {
      qualityBadge.hidden = false;
      qualityBadge.className = `net-quality-badge ${pq.cls}`;
      qualityBadge.textContent = netState.speedUpdatedAt
        ? `${pq.label} · ${fmtClock(netState.speedUpdatedAt)}`
        : pq.label;
    } else {
      qualityBadge.hidden = true;
    }

    // Ping sparkline
    if (netState.pingHistory.length >= 2) {
      const minP = Math.min(...netState.pingHistory);
      const maxP = Math.max(...netState.pingHistory);
      sparkRow.hidden = false;
      sparkHost.className = `net-spark-host ${pq.cls}`;
      sparkHost.innerHTML = renderSparklineSvg(netState.pingHistory);
      sparkRange.textContent = `${minP}–${maxP} ms`;
    } else {
      sparkRow.hidden = true;
    }

    progressWrap.hidden = !netState.speedTesting;
    if (netState.speedTesting) {
      progressFill.style.width = `${Math.round(netState.speedProgress * 100)}%`;
      progressStep.textContent = netState.speedStep;
    }
    speedBtn.disabled = netState.speedTesting;
    speedBtn.textContent = netState.speedTesting ? 'Измерение…' : 'Проверить скорость';

    metricBtns.forEach((b) => {
      b.classList.toggle('active', b.dataset.metric === metric);
    });

    // DNS
    dnsBtn.disabled = netState.dnsTesting;
    dnsBtn.textContent = netState.dnsTesting ? 'Проверка…' : 'Проверить DNS';

    const okDnsEntries = Object.entries(netState.dns).filter(([, r]) => r && r.ok && Number.isFinite(r.ms));
    const fastestKey = okDnsEntries.length >= 2
      ? okDnsEntries.reduce((best, cur) => (cur[1].ms < best[1].ms ? cur : best))[0]
      : null;

    const paintDns = (el, key, res) => {
      if (!el) return;
      el.classList.remove('ok', 'err', 'muted');
      if (!res) {
        el.classList.add('muted');
        el.textContent = netState.dnsTesting ? 'Запрос…' : 'Не проверено';
      } else if (res.ok) {
        el.classList.add('ok');
        const fastTag = fastestKey === key ? '<span class="net-dns-fast">быстрее</span>' : '';
        el.innerHTML = `${fastTag}OK · ${res.ms} ms`;
      } else {
        el.classList.add('err');
        el.textContent = res.status || 'Ошибка / Timeout';
      }
    };
    paintDns(dnsCfVal, 'cloudflare', netState.dns.cloudflare);
    paintDns(dnsGoVal, 'google', netState.dns.google);
    paintDns(dnsAgVal, 'adguard', netState.dns.adguard);
  }

  async function measureSinglePing() {
    const t0 = performance.now();
    const res = await fetchWithTimeout(
      `https://speed.cloudflare.com/__down?bytes=0&t=${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      { method: 'GET' },
      5000,
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    await res.arrayBuffer();
    return Math.max(1, Math.round(performance.now() - t0));
  }

  async function refreshGeoAndPing() {
    if (!isEnabled()) return;
    netState.loadingGeo = true;
    renderUI();

    const geoTask = (async () => {
      try {
        const res = await fetchWithTimeout('https://ipwho.is/', {}, 6000);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const d = await res.json();
        if (d && d.success !== false && d.ip) {
          netState.geo = {
            country: d.country || '',
            country_code: d.country_code || '',
            city: d.city || '',
            isp: d.connection?.isp || d.connection?.org || '',
            asn: d.connection?.asn || '',
            utc: d.timezone?.utc || '',
            ip: d.ip || '',
          };
          netState.geoError = false;
        } else {
          netState.geoError = true;
        }
      } catch (_) {
        netState.geoError = true;
      }
    })();

    const pingTask = (async () => {
      try {
        const ms = await measureSinglePing();
        netState.pingMs = ms;
        netState.pingError = false;
        pushPingSample(ms);
        if (netState.pingHistory.length >= 2) {
          netState.jitterMs = calcJitter(netState.pingHistory.slice(-5));
        }
      } catch (_) {
        netState.pingError = true;
      }
    })();

    await Promise.allSettled([geoTask, pingTask]);
    netState.loadingGeo = false;
    netState.lastRefreshAt = Date.now();
    renderUI();
  }

  async function runSpeedTest() {
    if (netState.speedTesting) return;
    netState.speedTesting = true;
    netState.speedError = '';
    netState.speedProgress = 0.06;
    netState.speedStep = 'Замер пинга и джиттера (1/4)…';
    renderUI();

    try {
      const pings = [];
      for (let i = 0; i < 4; i += 1) {
        netState.speedStep = `Замер пинга и джиттера (${i + 1}/4)…`;
        netState.speedProgress = 0.08 + i * 0.1;
        renderUI();
        try {
          const ms = await measureSinglePing();
          pings.push(ms);
          pushPingSample(ms);
        } catch (_) {
          // continue remaining attempts
        }
      }
      const med = median(pings);
      if (med != null) {
        netState.pingMs = med;
        netState.jitterMs = calcJitter(pings);
        netState.pingError = false;
      } else {
        netState.pingError = true;
      }

      netState.speedStep = 'Загрузка 5 МБ с Cloudflare…';
      netState.speedProgress = 0.55;
      renderUI();

      const t0 = performance.now();
      const res = await fetchWithTimeout(
        `https://speed.cloudflare.com/__down?bytes=${SPEED_DOWN_BYTES}&t=${Date.now()}`,
        { method: 'GET' },
        20000,
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      const elapsedSec = Math.max(0.01, (performance.now() - t0) / 1000);
      const bytes = buf.byteLength || SPEED_DOWN_BYTES;
      netState.speedMbps = (bytes * 8) / (elapsedSec * 1_000_000);

      // Upload test (1 MB POST to Cloudflare __up, graceful fallback if proxy blocks)
      netState.speedStep = 'Отдача 1 МБ на Cloudflare…';
      netState.speedProgress = 0.82;
      renderUI();
      try {
        const payload = new Uint8Array(SPEED_UP_BYTES);
        const tu0 = performance.now();
        const uRes = await fetchWithTimeout(
          `https://speed.cloudflare.com/__up?t=${Date.now()}`,
          { method: 'POST', body: payload },
          15000,
        );
        if (uRes.ok) {
          const upSec = Math.max(0.01, (performance.now() - tu0) / 1000);
          netState.uploadMbps = (SPEED_UP_BYTES * 8) / (upSec * 1_000_000);
        }
      } catch (_) {
        // Keep previous or dash if upload endpoint blocked
      }

      netState.speedUpdatedAt = Date.now();
      netState.speedProgress = 1;
      netState.speedStep = 'Готово';
    } catch (_) {
      netState.speedError = 'Ошибка';
      if (toast) toast('Не удалось выполнить тест скорости');
    } finally {
      netState.speedTesting = false;
      renderUI();
    }
  }

  async function runDnsCheck() {
    if (netState.dnsTesting) return;
    netState.dnsTesting = true;
    netState.dns = { cloudflare: null, google: null, adguard: null };
    renderUI();

    const checkOne = async (url, headers = {}) => {
      const t0 = performance.now();
      try {
        const res = await fetchWithTimeout(url, { method: 'GET', headers }, 5000);
        if (!res.ok) return { ok: false, status: `HTTP ${res.status}` };
        const data = await res.json();
        const ms = Math.max(1, Math.round(performance.now() - t0));
        const ok = data && (data.Status === 0 || Array.isArray(data.Answer));
        return ok ? { ok: true, ms } : { ok: false, status: 'Ошибка ответа' };
      } catch (err) {
        const isTimeout = err && err.name === 'AbortError';
        return { ok: false, status: isTimeout ? 'Timeout' : 'Ошибка / Timeout' };
      }
    };

    const [cfRes, goRes, agRes] = await Promise.all([
      checkOne('https://cloudflare-dns.com/dns-query?name=example.com&type=A', { Accept: 'application/dns-json' }),
      checkOne('https://dns.google/resolve?name=example.com&type=A'),
      checkOne('https://dns.adguard-dns.com/resolve?name=example.com&type=A'),
    ]);

    netState.dns.cloudflare = cfRes;
    netState.dns.google = goRes;
    netState.dns.adguard = agRes;
    netState.dnsTesting = false;
    renderUI();
  }

  // Event bindings
  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    netState.open = !netState.open;
    renderUI();
    if (netState.open && !netState.geo && !netState.loadingGeo) {
      refreshGeoAndPing();
    }
  });

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    netState.open = false;
    renderUI();
  });

  refreshBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    refreshGeoAndPing();
  });

  if (recheckBtn) {
    recheckBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      refreshGeoAndPing();
    });
  }

  if (homeInput) {
    homeInput.addEventListener('change', () => {
      const clean = homeInput.value.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
      const next = clean.length === 2 ? clean : getHomeCountry();
      homeInput.value = next;
      if (onHomeCountryChange) onHomeCountryChange(next);
      renderUI();
    });
    homeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') homeInput.blur();
    });
  }

  reportBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const lines = [
      `Локация: ${netState.geo ? [netState.geo.country, netState.geo.city].filter(Boolean).join(', ') : '—'} (${netState.geo?.isp || '—'})`,
      `Пинг: ${netState.pingMs != null ? `${netState.pingMs} ms` : '—'} | Джиттер: ${netState.jitterMs != null ? `±${netState.jitterMs} ms` : '—'}`,
      `Скорость: ↓ ${fmtSpeed(netState.speedMbps)} | ↑ ${fmtSpeed(netState.uploadMbps)}`,
      `DNS: CF ${netState.dns.cloudflare?.ok ? `${netState.dns.cloudflare.ms}ms` : '—'} / Google ${netState.dns.google?.ok ? `${netState.dns.google.ms}ms` : '—'} / AdGuard ${netState.dns.adguard?.ok ? `${netState.dns.adguard.ms}ms` : '—'}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      if (toast) toast('Отчёт диагностики скопирован');
    } catch (_) {
      if (toast) toast('Не удалось скопировать отчёт');
    }
  });

  ipToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    netState.ipRevealed = !netState.ipRevealed;
    renderUI();
  });

  ipCopy.addEventListener('click', async (e) => {
    e.stopPropagation();
    const ip = netState.geo?.ip;
    if (!ip) return;
    try {
      await navigator.clipboard.writeText(ip);
      if (toast) toast('IP скопирован');
      ipCopy.textContent = 'Скопировано';
      clearTimeout(ipCopyTimer);
      ipCopyTimer = setTimeout(() => { ipCopy.textContent = 'Копировать'; }, 1200);
    } catch (_) {
      if (toast) toast('Не удалось скопировать IP');
    }
  });

  speedBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    runSpeedTest();
  });

  dnsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    runDnsCheck();
  });

  metricBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = btn.dataset.metric === 'speed' ? 'speed' : 'ping';
      if (onMetricChange) onMetricChange(next);
      renderUI();
    });
  });

  popover.addEventListener('pointerdown', (e) => e.stopPropagation());

  const onDocPointerDown = (e) => {
    if (!netState.open) return;
    if (host.contains(e.target)) return;
    netState.open = false;
    renderUI();
  };
  const onDocKeyDown = (e) => {
    if (e.key === 'Escape' && netState.open) {
      netState.open = false;
      renderUI();
    }
  };
  document.addEventListener('pointerdown', onDocPointerDown);
  document.addEventListener('keydown', onDocKeyDown);

  function startBgTimer() {
    if (bgTimer) clearInterval(bgTimer);
    if (document.hidden) { bgTimer = 0; return; }
    bgTimer = setInterval(() => {
      if (!isEnabled() || document.hidden) return;
      refreshGeoAndPing();
    }, BG_REFRESH_MS);
  }

  const onVisibilityChange = () => {
    if (document.hidden) {
      if (bgTimer) { clearInterval(bgTimer); bgTimer = 0; }
    } else if (isEnabled() && initialized) {
      startBgTimer();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  function sync() {
    renderUI();
    if (isEnabled() && !initialized) {
      initialized = true;
      if (!document.hidden) refreshGeoAndPing();
      startBgTimer();
    }
  }

  function destroy() {
    if (bgTimer) clearInterval(bgTimer);
    clearTimeout(ipCopyTimer);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.removeEventListener('pointerdown', onDocPointerDown);
    document.removeEventListener('keydown', onDocKeyDown);
  }

  sync();
  return { sync, refresh: refreshGeoAndPing, destroy };
}
