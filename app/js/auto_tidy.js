// =========================================================================
// Home Desk v6.2.0 — Zero-Hole Smart Bento Auto-Tidy Engine
//
// Modes:
//   - 'bento'   : Zero-Hole Balanced Bento. Partitions widgets into uniform-height
//                 horizontal bands, harmonizes widths/heights strictly within each
//                 widget's [min, max] bounds so every band is 100% solid with zero
//                 interior holes and flush left/right edges, centers search on top
//                 and shortcuts in a neat bottom dock, framed cleanly on full-width.
//   - 'wide'    : Zero-Hole Full-Width Bento. Same solid-band solver stretched
//                 edge-to-edge across 100% of gridCols.
//   - 'compact' : Non-destructive Skyline Compaction. Preserves every widget's
//                 exact current span [w, h] and approximate order, removing gaps.
// =========================================================================

import { defOf, sizeOf, fixItemSpan } from './model.js';

const cellKey = (c, r) => `${c},${r}`;

function markOccupied(taken, c, r, w, h) {
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      taken.add(cellKey(c + dx, r + dy));
    }
  }
}

function canPlace(taken, c, r, w, h, cols, maxRows) {
  if (c < 0 || r < 0 || c + w > cols || r + h > maxRows) return false;
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      if (taken.has(cellKey(c + dx, r + dy))) return false;
    }
  }
  return true;
}

function boundingBox(placements) {
  if (!placements.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0, w: 0, h: 0 };
  let minX = Infinity, maxX = 0, minY = Infinity, maxY = 0;
  for (const p of placements) {
    minX = Math.min(minX, p.c);
    maxX = Math.max(maxX, p.c + p.w);
    minY = Math.min(minY, p.r);
    maxY = Math.max(maxY, p.r + p.h);
  }
  return { minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY };
}

const isShortcutLike = (item, w, h) => (
  item.type === 'shortcut' || (w <= 3 && h <= 3 && !['clock', 'weather', 'search'].includes(item.type))
);

const CAT_PRIORITY = {
  time: 1,
  info: 2,
  productivity: 3,
  tools: 4,
  relax: 5,
};

const TYPE_PRIORITY = {
  clock: 1,
  weather: 2,
  quote: 3,
  habits: 4,
  todo: 5,
  kanban: 6,
  note: 7,
  minifolder: 8,
  calendar: 9,
  rss: 10,
  market: 11,
  pomodoro: 12,
  snippets: 13,
};

function itemSortKey(it) {
  const tp = TYPE_PRIORITY[it.type];
  if (tp != null) return tp;
  return 20 + (CAT_PRIORITY[defOf(it.type).cat] || 9);
}

// Compute allowed [minW, maxW, minH, maxH] for an item during Bento harmonization
function boundsOf(it, gridCols, maxRows, allowGenerousStretch = false) {
  const def = defOf(it.type);
  const [ow, oh] = sizeOf(it);
  const minW = Math.min(def.min[0], gridCols);
  const minH = Math.min(def.min[1], maxRows);
  const absMaxW = Math.max(minW, Math.min(def.max[0], gridCols));
  const absMaxH = Math.max(minH, Math.min(def.max[1], maxRows));

  // Keep harmonization natural: don't warp a 4-wide card into a 14-wide banner unless wide mode needs it
  const maxGrowW = allowGenerousStretch ? Math.max(6, Math.round(ow * 0.9)) : Math.max(4, Math.round(ow * 0.65));
  const maxW = Math.min(absMaxW, Math.max(minW, ow + maxGrowW));
  const maxH = Math.min(absMaxH, Math.max(minH, oh + 2));
  const softMinH = Math.max(minH, oh - 1);

  return { ow, oh, minW, maxW, absMaxW, minH, softMinH, maxH, absMaxH };
}

// Find a shared uniform height H for all entries in a band, or null if impossible
function sharedBandHeight(bandEntries, strict = true) {
  let lo = 1;
  let hi = 99;
  for (const e of bandEntries) {
    lo = Math.max(lo, strict ? e.b.softMinH : e.b.minH);
    hi = Math.min(hi, strict ? e.b.maxH : e.b.absMaxH);
  }
  if (lo > hi) return null;

  // Pick H in [lo..hi] that minimizes sum of |H - origH| (preferring slightly taller over cramped on ties)
  let bestH = lo;
  let bestCost = Infinity;
  for (let h = lo; h <= hi; h++) {
    let cost = 0;
    for (const e of bandEntries) {
      cost += Math.abs(h - e.b.oh) * (h < e.b.oh ? 2.2 : 1.0);
    }
    if (cost < bestCost) {
      bestCost = cost;
      bestH = h;
    }
  }
  return bestH;
}

// Distribute exact targetW across band entries strictly within each widget's [minW, maxW]
function solveBandWidths(bandEntries, targetW, useAbsMax = false) {
  const n = bandEntries.length;
  if (!n) return null;

  const mins = bandEntries.map((e) => e.b.minW);
  const maxs = bandEntries.map((e) => (useAbsMax ? e.b.absMaxW : e.b.maxW));
  const sumMin = mins.reduce((a, b) => a + b, 0);
  const sumMax = maxs.reduce((a, b) => a + b, 0);

  if (targetW < sumMin) return null;

  // Start from clamped original widths
  const ws = bandEntries.map((e, i) => Math.max(mins[i], Math.min(maxs[i], e.b.ow)));
  let curSum = ws.reduce((a, b) => a + b, 0);

  if (targetW > sumMax) {
    // Can't stretch all the way to targetW without exceeding maxW -> return maxs (caller can center or penalize)
    return { ws: maxs.slice(), exact: false, gap: targetW - sumMax };
  }

  // Adjust +1 or -1 iteratively, favoring widgets closest to their natural ratio
  let guard = 200;
  while (curSum !== targetW && guard-- > 0) {
    if (curSum < targetW) {
      // Pick widget with room to grow that has grown the least relative to its original width
      let pick = -1;
      let bestRatio = Infinity;
      for (let i = 0; i < n; i++) {
        if (ws[i] >= maxs[i]) continue;
        const ratio = (ws[i] + 0.5) / Math.max(1, bandEntries[i].b.ow);
        if (ratio < bestRatio) {
          bestRatio = ratio;
          pick = i;
        }
      }
      if (pick < 0) break;
      ws[pick] += 1;
      curSum += 1;
    } else {
      // Shrink widget that can shrink while staying closest to original width
      let pick = -1;
      let bestRatio = -Infinity;
      for (let i = 0; i < n; i++) {
        if (ws[i] <= mins[i]) continue;
        const ratio = (ws[i] - 0.5) / Math.max(1, bandEntries[i].b.ow);
        if (ratio > bestRatio) {
          bestRatio = ratio;
          pick = i;
        }
      }
      if (pick < 0) break;
      ws[pick] -= 1;
      curSum -= 1;
    }
  }

  return { ws, exact: curSum === targetW, gap: Math.abs(targetW - curSum) };
}

// Partition sorted entries into clean horizontal bands of exact targetW using dynamic programming
function partitionIntoSolidBands(entries, targetW, isWide) {
  const n = entries.length;
  if (!n) return { bands: [], totalCost: 0 };

  // dp[i] = best cost & backtrack to partition entries[0..i-1] into solid bands
  const dp = Array.from({ length: n + 1 }, () => ({ cost: Infinity, prev: -1, band: null }));
  dp[0].cost = 0;

  for (let i = 1; i <= n; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const slice = entries.slice(j, i);
      const sumMinW = slice.reduce((acc, e) => acc + e.b.minW, 0);
      if (sumMinW > targetW) break; // adding more items can only increase sumMinW

      let bandH = sharedBandHeight(slice, true);
      let heightRelaxPenalty = 0;
      if (bandH == null) {
        bandH = sharedBandHeight(slice, false);
        heightRelaxPenalty = 14;
      }
      if (bandH == null) continue; // incompatible heights -> cannot share a band

      let wRes = solveBandWidths(slice, targetW, false);
      let stretchRelaxPenalty = 0;
      if (!wRes || !wRes.exact) {
        const wResWide = solveBandWidths(slice, targetW, true);
        if (wResWide && (!wRes || wResWide.gap < wRes.gap)) {
          wRes = wResWide;
          stretchRelaxPenalty = isWide ? 4 : 10;
        }
      }
      if (!wRes) continue;

      // Evaluate band aesthetics
      let bandCost = heightRelaxPenalty + stretchRelaxPenalty;

      // Huge penalty if band cannot reach exact targetW (leaves a side gap!)
      if (!wRes.exact) {
        bandCost += 35 + wRes.gap * 9;
      }

      // Deviation from natural widget sizes
      for (let k = 0; k < slice.length; k++) {
        const e = slice[k];
        const dw = Math.abs(wRes.ws[k] - e.b.ow);
        const dh = Math.abs(bandH - e.b.oh);
        bandCost += dw * 2.2 + dh * 3.8;
      }

      // Mild penalty for single-widget orphan band when there are multiple items
      if (slice.length === 1 && n > 1) {
        bandCost += 18;
      }

      const candCost = dp[j].cost + bandCost;
      if (candCost < dp[i].cost) {
        dp[i] = {
          cost: candCost,
          prev: j,
          band: { entries: slice, ws: wRes.ws, h: bandH, exact: wRes.exact, totalW: wRes.ws.reduce((a, b) => a + b, 0) },
        };
      }
    }
  }

  // Fallback if DP couldn't cover (rare extreme constraint) -> greedy per-row
  if (!Number.isFinite(dp[n].cost)) {
    const bands = [];
    let cur = [];
    let curW = 0;
    for (const e of entries) {
      if (cur.length && (curW + e.b.minW > targetW || sharedBandHeight([...cur, e], false) == null)) {
        const h = sharedBandHeight(cur, false) || cur[0].b.oh;
        const wRes = solveBandWidths(cur, targetW, true) || { ws: cur.map((x) => x.b.ow), exact: false };
        bands.push({ entries: cur, ws: wRes.ws, h, exact: wRes.exact, totalW: wRes.ws.reduce((a, b) => a + b, 0) });
        cur = [];
        curW = 0;
      }
      cur.push(e);
      curW += e.b.ow;
    }
    if (cur.length) {
      const h = sharedBandHeight(cur, false) || cur[0].b.oh;
      const wRes = solveBandWidths(cur, targetW, true) || { ws: cur.map((x) => x.b.ow), exact: false };
      bands.push({ entries: cur, ws: wRes.ws, h, exact: wRes.exact, totalW: wRes.ws.reduce((a, b) => a + b, 0) });
    }
    return { bands, totalCost: 500 };
  }

  const bands = [];
  let idx = n;
  while (idx > 0) {
    bands.push(dp[idx].band);
    idx = dp[idx].prev;
  }
  bands.reverse();
  return { bands, totalCost: dp[n].cost };
}

// Build complete solid bento layout for a given canvas width targetW
function buildBentoCandidate(items, targetW, gridCols, maxRows, visRows, isWide) {
  const searchItems = [];
  const shortcuts = [];
  const mainItems = [];

  for (const it of items) {
    const [w, h] = sizeOf(it);
    if (it.type === 'search') searchItems.push(it);
    else if (isShortcutLike(it, w, h)) shortcuts.push(it);
    else mainItems.push(it);
  }

  // Order mainItems so similar heights & related categories group cleanly into bands:
  // Orderings to try: (A) height-ascending (compact header band on top: clock+weather+quote, tall cards below),
  //                   (B) semantic priority order (clock/weather -> habits/todo -> note/minifolder/quote).
  const orderings = [
    mainItems.slice().sort((a, b) => {
      const ha = sizeOf(a)[1];
      const hb = sizeOf(b)[1];
      if (ha !== hb) return ha - hb;
      return itemSortKey(a) - itemSortKey(b);
    }),
    mainItems.slice().sort((a, b) => {
      const ha = sizeOf(a)[1];
      const hb = sizeOf(b)[1];
      if (hb !== ha) return hb - ha;
      return itemSortKey(a) - itemSortKey(b);
    }),
    mainItems.slice().sort((a, b) => itemSortKey(a) - itemSortKey(b)),
  ];

  let bestPart = null;
  for (const ordered of orderings) {
    const entries = ordered.map((it) => ({ it, b: boundsOf(it, gridCols, maxRows, isWide) }));
    const part = partitionIntoSolidBands(entries, targetW, isWide);
    if (!bestPart || part.totalCost < bestPart.totalCost) {
      bestPart = part;
    }
  }

  const placed = [];
  let curR = 0;

  // 1. Place search bar cleanly centered at the top (r = 0)
  for (const sw of searchItems) {
    const def = defOf(sw.type);
    const [ow, oh] = sizeOf(sw);
    const idealSw = Math.min(def.max[0], targetW, Math.max(ow, Math.min(12, Math.round(targetW * 0.45))));
    const sc = Math.max(0, Math.floor((targetW - idealSw) / 2));
    placed.push({ it: sw, c: sc, r: curR, w: idealSw, h: oh });
    curR += oh;
  }

  // 2. Place solid equal-height Bento bands
  for (const band of (bestPart?.bands || [])) {
    const rowW = band.totalW;
    let curC = band.exact ? 0 : Math.max(0, Math.floor((targetW - rowW) / 2));
    for (let i = 0; i < band.entries.length; i++) {
      const e = band.entries[i];
      const w = band.ws[i];
      const h = band.h;
      placed.push({ it: e.it, c: curC, r: curR, w, h });
      curC += w;
    }
    curR += band.h;
  }

  // 3. Place shortcuts cleanly as a centered horizontal dock strip below the Bento bands
  if (shortcuts.length) {
    shortcuts.sort((a, b) => {
      const ar = a.pos ? a.pos[1] : 999;
      const br = b.pos ? b.pos[1] : 999;
      if (ar !== br) return ar - br;
      const ac = a.pos ? a.pos[0] : 999;
      const bc = b.pos ? b.pos[0] : 999;
      return ac - bc;
    });

    let rowBuf = [];
    let rowW = 0;
    let rowH = 0;
    const flushShortcuts = () => {
      if (!rowBuf.length) return;
      let curC = Math.max(0, Math.floor((targetW - rowW) / 2));
      for (const s of rowBuf) {
        const [sw, sh] = sizeOf(s);
        placed.push({ it: s, c: curC, r: curR, w: sw, h: sh });
        curC += sw;
      }
      curR += rowH;
      rowBuf = [];
      rowW = 0;
      rowH = 0;
    };

    for (const s of shortcuts) {
      const [sw, sh] = sizeOf(s);
      if (rowBuf.length && rowW + sw > targetW) flushShortcuts();
      rowBuf.push(s);
      rowW += sw;
      rowH = Math.max(rowH, sh);
    }
    flushShortcuts();
  }

  // Evaluate overall composition quality
  const bb = boundingBox(placed);
  const totalH = bb.h;
  const overflowPenalty = (visRows > 0 && totalH > visRows) ? (totalH - visRows) * 28 : 0;
  const maxRowsPenalty = (totalH > maxRows) ? (totalH - maxRows) * 200 : 0;

  // Prefer generous widescreen proportions on desktop (not cramped narrow columns)
  const widthUse = targetW / Math.max(1, gridCols);
  const desiredUse = isWide ? 0.98 : (mainItems.length >= 6 ? 0.72 : (mainItems.length >= 3 ? 0.56 : 0.38));
  const widthPenalty = isWide
    ? (1 - widthUse) * 140
    : (widthUse < desiredUse ? (desiredUse - widthUse) * 85 : (widthUse > 0.92 ? (widthUse - 0.92) * 35 : 0));

  const aspect = targetW / Math.max(1, totalH);
  let aspectPenalty = 0;
  if (!isWide) {
    if (aspect < 1.55) aspectPenalty = (1.55 - aspect) * 26;
    else if (aspect > 3.2) aspectPenalty = (aspect - 3.2) * 18;
  }

  const totalScore = (bestPart?.totalCost || 0) + overflowPenalty + maxRowsPenalty + widthPenalty + aspectPenalty + totalH * 1.1;
  return { placed, score: totalScore, targetW };
}

// Non-destructive Mode 3: Compact (preserves exact spans & approximate user order, removes gaps)
function buildCompactLayout(items, gridCols, maxRows) {
  const sorted = [...items].sort((a, b) => {
    const ar = a.pos ? a.pos[1] : 999;
    const br = b.pos ? b.pos[1] : 999;
    if (ar !== br) return ar - br;
    const ac = a.pos ? a.pos[0] : 999;
    const bc = b.pos ? b.pos[0] : 999;
    return ac - bc;
  });

  const taken = new Set();
  const placed = [];

  for (const it of sorted) {
    const [w, h] = sizeOf(it);
    let best = null;
    let bestScore = Infinity;

    const rowSet = new Set([0]);
    const colSet = new Set([0]);
    for (const p of placed) {
      rowSet.add(p.r);
      rowSet.add(p.r + p.h);
      colSet.add(p.c);
      if (p.c + p.w <= gridCols - w) colSet.add(p.c + p.w);
    }
    const candRows = Array.from(rowSet).sort((a, b) => a - b);
    const candCols = Array.from(colSet).sort((a, b) => a - b);

    for (const r of candRows) {
      if (r + h > maxRows) continue;
      for (const c of candCols) {
        if (!canPlace(taken, c, r, w, h, gridCols, maxRows)) continue;
        let sc = r * 18 + c * 0.5;
        for (const p of placed) {
          if (p.c + p.w === c && p.r === r && p.h === h) sc -= 28;
          else if (p.c + p.w === c && p.r === r) sc -= 12;
        }
        if (sc < bestScore) {
          bestScore = sc;
          best = [c, r];
        }
      }
      if (best && r > best[1] + 3) break;
    }

    if (!best) {
      outer: for (let r = 0; r + h <= maxRows; r++) {
        for (let c = 0; c + w <= gridCols; c++) {
          if (canPlace(taken, c, r, w, h, gridCols, maxRows)) { best = [c, r]; break outer; }
        }
      }
    }

    const spot = best || [0, 0];
    markOccupied(taken, spot[0], spot[1], w, h);
    placed.push({ it, c: spot[0], r: spot[1], w, h });
  }

  return placed;
}

/**
 * Compute new positions (and harmonized Bento spans for 'bento'/'wide' modes) for all items.
 * @param {Array} items - page.items
 * @param {number} gridCols - current full-width board columns
 * @param {number} maxRows - maximum rows
 * @param {number} visRows - visible viewport rows
 * @param {'bento'|'wide'|'compact'} mode
 * @returns {Map<string, { pos: [number, number], span: [number, number] }>}
 */
export function computeAutoTidyLayout(items, gridCols, maxRows, visRows = 16, mode = 'bento') {
  const out = new Map();
  if (!Array.isArray(items) || !items.length) return out;

  for (const it of items) {
    fixItemSpan(it, gridCols, maxRows);
  }

  let bestPlaced = null;

  if (mode === 'compact') {
    bestPlaced = buildCompactLayout(items, gridCols, maxRows);
  } else if (mode === 'wide') {
    // Full-width edge-to-edge solid Bento
    const cand = buildBentoCandidate(items, gridCols, gridCols, maxRows, visRows, true);
    bestPlaced = cand.placed;
  } else {
    // Smart Zero-Hole Bento: test candidate widths and pick the cleanest, hole-free composition
    let totalArea = 0;
    let maxMinW = 4;
    for (const it of items) {
      const [w, h] = sizeOf(it);
      totalArea += w * h;
      maxMinW = Math.max(maxMinW, Math.min(defOf(it.type).min[0], gridCols));
    }

    const minCanvas = Math.min(gridCols, Math.max(maxMinW, 14));
    const idealW = Math.round(Math.sqrt(totalArea * 2.2));
    const candidates = new Set([gridCols]);

    for (let dw = -6; dw <= 10; dw += 2) {
      candidates.add(Math.max(minCanvas, Math.min(gridCols, idealW + dw)));
    }
    for (const frac of [0.65, 0.72, 0.8, 0.88, 0.94, 1.0]) {
      candidates.add(Math.max(minCanvas, Math.floor(gridCols * frac)));
    }

    let bestCand = null;
    for (const cw of candidates) {
      const cand = buildBentoCandidate(items, cw, gridCols, maxRows, visRows, false);
      if (!bestCand || cand.score < bestCand.score) {
        bestCand = cand;
      }
    }
    bestPlaced = bestCand?.placed || [];
  }

  if (!bestPlaced || !bestPlaced.length) return out;

  // Center the resulting composition horizontally on the full-width board
  const bb = boundingBox(bestPlaced);
  const shiftX = (bb.w > 0 && gridCols > bb.w)
    ? Math.floor((gridCols - bb.w) / 2) - bb.minX
    : -bb.minX;

  // Subtle optical vertical centering on tall desktop monitors (max 1 row)
  let shiftY = -bb.minY;
  if (mode === 'bento' && visRows > 0 && visRows >= bb.h + 5) {
    shiftY += 1;
  }

  for (const p of bestPlaced) {
    const finalW = Math.max(1, Math.min(gridCols, p.w));
    const finalH = Math.max(1, Math.min(maxRows, p.h));
    const finalC = Math.max(0, Math.min(gridCols - finalW, p.c + shiftX));
    const finalR = Math.max(0, Math.min(maxRows - finalH, p.r + shiftY));
    out.set(p.it.id, { pos: [finalC, finalR], span: [finalW, finalH] });
  }

  return out;
}
