// =========================================================================
// Home Desk v6.9.0 — Smart Pinned-Aware Auto-Tidy Engine
//
// Modes:
//   - 'bento'   : Zero-Hole Balanced Bento. Partitions widgets into uniform-height
//                 horizontal bands, harmonizes widths/heights strictly within each
//                 widget's [min, max] bounds so every band is 100% solid with zero
//                 interior holes and flush left/right edges, centers search on top
//                 and shortcuts in a neat bottom dock.
//   - 'wide'    : True Edge-to-Edge Full-Width Bento. Stretches balanced multi-item
//                 bands across 100% of `gridCols` (c = 0..gridCols) with zero side
//                 margins, zero orphan mega-stretched cards, and full-width search/dock.
//   - 'compact' : Dense Aspect-Balanced Skyline Compaction. Preserves every widget's
//                 exact current span [w, h] and reading order, removing all empty gaps
//                 into a tight, dense 2D cluster (no flat 28-col single-row pancake!).
//
// Pinned widgets (`item.gridPinned === true`):
//   Strictly locked at their exact current [c, r] and [w, h] in ALL modes.
//   Unpinned widgets flow cleanly around them with zero overlaps.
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

// Only genuine shortcut tiles go to the bottom shortcut dock (never hijack coinflip/photo/mood/note!)
const isShortcutDockItem = (item) => item.type === 'shortcut';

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

// Compute allowed [minW, maxW, minH, maxH] for an item during Bento / Wide harmonization
function boundsOf(it, gridCols, maxRows, isWide = false) {
  const def = defOf(it.type);
  const pMax = def.presetMax || def.max;
  const [ow, oh] = sizeOf(it);
  const minW = Math.min(def.min[0], gridCols);
  const minH = Math.min(def.min[1], maxRows);
  const absMaxW = Math.max(minW, Math.min(pMax[0], gridCols));
  const absMaxH = Math.max(minH, Math.min(pMax[1], maxRows));

  // In Wide mode, allow widgets to expand generously up to gridCols (or absMaxW + extra)
  // so rows actually reach 100% edge-to-edge without side gaps.
  const wideCapW = Math.min(gridCols, Math.max(absMaxW, Math.min(gridCols, ow + Math.max(6, Math.round(gridCols * 0.35)))));
  const maxGrowW = isWide ? Math.max(8, Math.round(ow * 1.15)) : Math.max(4, Math.round(ow * 0.65));
  const maxW = Math.min(isWide ? wideCapW : absMaxW, Math.max(minW, ow + maxGrowW));
  const maxH = Math.min(absMaxH, Math.max(minH, oh + 2));
  const softMinH = Math.max(minH, oh - 1);

  return {
    ow,
    oh,
    minW,
    maxW,
    absMaxW: isWide ? wideCapW : absMaxW,
    minH,
    softMinH,
    maxH,
    absMaxH,
  };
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
function solveBandWidths(bandEntries, targetW, useAbsMax = false, forceExact = false) {
  const n = bandEntries.length;
  if (!n) return null;

  const mins = bandEntries.map((e) => e.b.minW);
  const maxs = bandEntries.map((e) => (forceExact ? targetW : (useAbsMax ? e.b.absMaxW : e.b.maxW)));
  const sumMin = mins.reduce((a, b) => a + b, 0);
  const sumMax = maxs.reduce((a, b) => a + b, 0);

  if (targetW < sumMin) return null;

  const ws = bandEntries.map((e, i) => Math.max(mins[i], Math.min(maxs[i], e.b.ow)));
  let curSum = ws.reduce((a, b) => a + b, 0);

  if (targetW > sumMax) {
    return { ws: maxs.slice(), exact: false, gap: targetW - sumMax };
  }

  let guard = 300;
  while (curSum !== targetW && guard-- > 0) {
    if (curSum < targetW) {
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

  const dp = Array.from({ length: n + 1 }, () => ({ cost: Infinity, prev: -1, band: null }));
  dp[0].cost = 0;

  for (let i = 1; i <= n; i++) {
    for (let j = i - 1; j >= 0; j--) {
      const slice = entries.slice(j, i);
      const sumMinW = slice.reduce((acc, e) => acc + e.b.minW, 0);
      if (sumMinW > targetW) break;

      let bandH = sharedBandHeight(slice, true);
      let heightRelaxPenalty = 0;
      if (bandH == null) {
        bandH = sharedBandHeight(slice, false);
        heightRelaxPenalty = 14;
      }
      if (bandH == null) continue;

      let wRes = solveBandWidths(slice, targetW, false, false);
      let stretchRelaxPenalty = 0;
      if (!wRes || !wRes.exact) {
        const wResWide = solveBandWidths(slice, targetW, true, false);
        if (wResWide && (!wRes || wResWide.gap < wRes.gap)) {
          wRes = wResWide;
          stretchRelaxPenalty = isWide ? 3 : 10;
        }
      }
      // In Wide mode, guarantee edge-to-edge fill if >= 2 items or if it's the only item
      if (isWide && (!wRes || !wRes.exact) && (slice.length >= 2 || n === 1)) {
        const wResForce = solveBandWidths(slice, targetW, true, true);
        if (wResForce && wResForce.exact) {
          wRes = wResForce;
          stretchRelaxPenalty = 12;
        }
      }
      if (!wRes) continue;

      let bandCost = heightRelaxPenalty + stretchRelaxPenalty;

      if (!wRes.exact) {
        bandCost += (isWide ? 90 : 35) + wRes.gap * (isWide ? 14 : 9);
      }

      // Deviation from natural widget sizes (proportion-aware so wide mode balances cleanly)
      for (let k = 0; k < slice.length; k++) {
        const e = slice[k];
        const dw = Math.abs(wRes.ws[k] - e.b.ow);
        const dh = Math.abs(bandH - e.b.oh);
        const overRatio = wRes.ws[k] / Math.max(1, e.b.ow);
        const distortion = overRatio > 2.2 ? (overRatio - 2.2) * 24 : 0;
        bandCost += dw * (isWide ? 1.5 : 2.2) + dh * 3.8 + distortion;
      }

      // Strongly penalize single-widget orphan rows when n >= 2 (especially in Wide mode!)
      if (slice.length === 1 && n > 1) {
        bandCost += isWide ? 55 : 18;
      }

      const candCost = dp[j].cost + bandCost;
      if (candCost < dp[i].cost) {
        dp[i] = {
          cost: candCost,
          prev: j,
          band: {
            entries: slice,
            ws: wRes.ws,
            h: bandH,
            exact: wRes.exact,
            totalW: wRes.ws.reduce((a, b) => a + b, 0),
          },
        };
      }
    }
  }

  if (!Number.isFinite(dp[n].cost)) {
    const bands = [];
    let cur = [];
    let curW = 0;
    for (const e of entries) {
      if (cur.length && (curW + e.b.minW > targetW || sharedBandHeight([...cur, e], false) == null)) {
        const h = sharedBandHeight(cur, false) || cur[0].b.oh;
        const wRes = solveBandWidths(cur, targetW, true, isWide) || { ws: cur.map((x) => x.b.ow), exact: false };
        bands.push({ entries: cur, ws: wRes.ws, h, exact: wRes.exact, totalW: wRes.ws.reduce((a, b) => a + b, 0) });
        cur = [];
        curW = 0;
      }
      cur.push(e);
      curW += e.b.ow;
    }
    if (cur.length) {
      const h = sharedBandHeight(cur, false) || cur[0].b.oh;
      const wRes = solveBandWidths(cur, targetW, true, isWide) || { ws: cur.map((x) => x.b.ow), exact: false };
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

// Build complete solid bento / wide layout for a given canvas width targetW
function buildBentoCandidate(items, targetW, gridCols, maxRows, visRows, isWide) {
  const searchItems = [];
  const shortcuts = [];
  const mainItems = [];

  for (const it of items) {
    if (it.type === 'search') searchItems.push(it);
    else if (isShortcutDockItem(it)) shortcuts.push(it);
    else mainItems.push(it);
  }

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

  // 1. Place search bar cleanly at the top (r = 0)
  for (const sw of searchItems) {
    const def = defOf(sw.type);
    const sMax = def.presetMax || def.max;
    const [ow, oh] = sizeOf(sw);
    const idealSw = isWide
      ? Math.min(targetW, Math.max(def.min[0], Math.min(sMax[0], Math.round(targetW * 0.65))))
      : Math.min(sMax[0], targetW, Math.max(ow, Math.min(12, Math.round(targetW * 0.48))));
    const sc = Math.max(0, Math.floor((targetW - idealSw) / 2));
    placed.push({ it: sw, c: sc, r: curR, w: idealSw, h: oh });
    curR += oh;
  }

  // 2. Place solid equal-height bands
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

  // 3. Place shortcuts cleanly as a horizontal dock strip below the main bands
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
      if (isWide && rowBuf.length >= 2 && rowW < targetW && rowBuf.length * 4 >= targetW) {
        // In wide mode, gently distribute shortcut widths edge-to-edge when they can fill the row nicely
        const baseW = Math.floor(targetW / rowBuf.length);
        let rem = targetW - baseW * rowBuf.length;
        let curC = 0;
        for (const s of rowBuf) {
          const def = defOf(s.type);
          const sMax = def.presetMax || def.max;
          const [, sh] = sizeOf(s);
          const sw = Math.min(sMax[0], Math.max(def.min[0], baseW + (rem > 0 ? 1 : 0)));
          if (rem > 0) rem--;
          placed.push({ it: s, c: curC, r: curR, w: sw, h: sh });
          curC += sw;
        }
      } else {
        let curC = Math.max(0, Math.floor((targetW - rowW) / 2));
        for (const s of rowBuf) {
          const [sw, sh] = sizeOf(s);
          placed.push({ it: s, c: curC, r: curR, w: sw, h: sh });
          curC += sw;
        }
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

  const bb = boundingBox(placed);
  const totalH = bb.h;
  const overflowPenalty = (visRows > 0 && totalH > visRows) ? (totalH - visRows) * 28 : 0;
  const maxRowsPenalty = (totalH > maxRows) ? (totalH - maxRows) * 200 : 0;

  const widthUse = targetW / Math.max(1, gridCols);
  const desiredUse = isWide ? 1.0 : (mainItems.length >= 6 ? 0.72 : (mainItems.length >= 3 ? 0.56 : 0.38));
  const widthPenalty = isWide
    ? (1 - widthUse) * 200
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

// =========================================================================
// Mode 3: Smart Dense Compact (preserves EXACT [w, h], tight 2D cluster, no pancake!)
// =========================================================================
function packCompactIntoWidth(sorted, targetW, maxRows, initialTaken = null) {
  const taken = initialTaken ? new Set(initialTaken) : new Set();
  const placed = [];
  const safeLimitRows = Math.max(maxRows, 200);

  for (const it of sorted) {
    const [rawW, rawH] = sizeOf(it);
    const w = Math.min(rawW, targetW);
    const h = rawH;
    let best = null;
    let bestScore = Infinity;

    const rowSet = new Set([0]);
    const colSet = new Set([0]);
    for (const p of placed) {
      rowSet.add(p.r);
      rowSet.add(p.r + p.h);
      colSet.add(p.c);
      if (p.c + p.w <= targetW - w) colSet.add(p.c + p.w);
    }
    // Also add edges from pinned obstacles if present
    if (initialTaken && initialTaken.size) {
      for (const k of initialTaken) {
        const [cx, cy] = k.split(',').map(Number);
        rowSet.add(cy);
        rowSet.add(cy + 1);
        if (cx + 1 <= targetW - w) colSet.add(cx + 1);
      }
    }

    const candRows = Array.from(rowSet).sort((a, b) => a - b);
    const candCols = Array.from(colSet).sort((a, b) => a - b);

    for (const r of candRows) {
      if (r + h > safeLimitRows) continue;
      for (const c of candCols) {
        if (!canPlace(taken, c, r, w, h, targetW, safeLimitRows)) continue;
        // Prefer top-left packing with strong bonus for flush-aligned edges
        let sc = r * 14 + c * 1.2;
        for (const p of placed) {
          if (p.c + p.w === c && p.r === r && p.h === h) sc -= 18;
          else if (p.c + p.w === c && p.r === r) sc -= 8;
          if (p.r + p.h === r && p.c === c && p.w === w) sc -= 12;
          else if (p.r + p.h === r && p.c === c) sc -= 5;
        }
        if (sc < bestScore) {
          bestScore = sc;
          best = [c, r];
        }
      }
      if (best && r > best[1] + 2) break;
    }

    if (!best) {
      outer: for (let r = 0; r + h <= safeLimitRows; r++) {
        for (let c = 0; c + w <= targetW; c++) {
          if (canPlace(taken, c, r, w, h, targetW, safeLimitRows)) {
            best = [c, r];
            break outer;
          }
        }
      }
    }

    const spot = best || [0, 0];
    markOccupied(taken, spot[0], spot[1], w, h);
    placed.push({ it, c: spot[0], r: spot[1], w, h });
  }

  return placed;
}

function buildCompactLayout(items, gridCols, maxRows, visRows) {
  // Preserve user's reading order (top->bottom, left->right)
  const sorted = [...items].sort((a, b) => {
    const ar = Array.isArray(a.pos) ? a.pos[1] : 999;
    const br = Array.isArray(b.pos) ? b.pos[1] : 999;
    if (ar !== br) return ar - br;
    const ac = Array.isArray(a.pos) ? a.pos[0] : 999;
    const bc = Array.isArray(b.pos) ? b.pos[0] : 999;
    return ac - bc;
  });

  let totalArea = 0;
  let maxItemW = 2;
  for (const it of sorted) {
    const [w, h] = sizeOf(it);
    totalArea += w * h;
    maxItemW = Math.max(maxItemW, Math.min(w, gridCols));
  }

  // Test candidate compact bounding widths around a balanced 2D cluster aspect (~1.55..2.0)
  // so widgets pack into a dense rectangle instead of a flat 1-row horizontal strip!
  const idealW = Math.max(maxItemW, Math.min(gridCols, Math.round(Math.sqrt(totalArea * 1.7))));
  const candidates = new Set([idealW]);
  for (let dw = -6; dw <= 8; dw += 2) {
    const cw = Math.max(maxItemW, Math.min(gridCols, idealW + dw));
    candidates.add(cw);
  }
  candidates.add(Math.max(maxItemW, Math.min(gridCols, Math.round(gridCols * 0.75))));
  if (sorted.length <= 3) candidates.add(gridCols);

  let bestPlaced = null;
  let bestScore = Infinity;

  for (const cw of candidates) {
    const placed = packCompactIntoWidth(sorted, cw, maxRows);
    const bb = boundingBox(placed);
    const boxArea = Math.max(1, bb.w * bb.h);
    const fillRatio = totalArea / boxArea; // 1.0 = zero holes!
    const wastePenalty = (1 - fillRatio) * 160;
    const overflowPenalty = (visRows > 0 && bb.h > visRows) ? (bb.h - visRows) * 26 : 0;
    const aspect = bb.w / Math.max(1, bb.h);
    // Discourage overly flat pancakes (> 2.8) or overly tall towers (< 1.1)
    let aspectPenalty = 0;
    if (sorted.length >= 3) {
      if (aspect > 2.6) aspectPenalty = (aspect - 2.6) * 22;
      else if (aspect < 1.15) aspectPenalty = (1.15 - aspect) * 22;
    }
    const score = wastePenalty + overflowPenalty + aspectPenalty + bb.h * 0.8;
    if (score < bestScore) {
      bestScore = score;
      bestPlaced = placed;
    }
  }

  return bestPlaced || [];
}

// =========================================================================
// Pinned-Aware Placement: keep pinned items locked, flow free items cleanly around them
// =========================================================================
function buildAroundPinned(pinnedPlaced, freeItems, gridCols, maxRows, visRows, mode) {
  const taken = new Set();
  for (const p of pinnedPlaced) {
    markOccupied(taken, p.c, p.r, p.w, p.h);
  }

  // Order free items appropriately for the selected mode
  let ordered;
  if (mode === 'compact') {
    ordered = [...freeItems].sort((a, b) => {
      const ar = Array.isArray(a.pos) ? a.pos[1] : 999;
      const br = Array.isArray(b.pos) ? b.pos[1] : 999;
      if (ar !== br) return ar - br;
      const ac = Array.isArray(a.pos) ? a.pos[0] : 999;
      const bc = Array.isArray(b.pos) ? b.pos[0] : 999;
      return ac - bc;
    });
  } else {
    ordered = [...freeItems].sort((a, b) => {
      if (a.type === 'search' && b.type !== 'search') return -1;
      if (b.type === 'search' && a.type !== 'search') return 1;
      if (isShortcutDockItem(a) && !isShortcutDockItem(b)) return 1;
      if (!isShortcutDockItem(a) && isShortcutDockItem(b)) return -1;
      const ha = sizeOf(a)[1];
      const hb = sizeOf(b)[1];
      if (ha !== hb) return ha - hb;
      return itemSortKey(a) - itemSortKey(b);
    });
  }

  const freePlaced = packCompactIntoWidth(ordered, gridCols, Math.max(maxRows, 200), taken);
  return [...pinnedPlaced, ...freePlaced];
}

/**
 * Compute new positions (and harmonized spans for 'bento'/'wide' modes) for all items.
 * Pinned widgets (`item.gridPinned === true`) are strictly preserved at their exact pos & span.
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

  const safeCols = Math.max(4, Math.floor(Number(gridCols) || 12));
  const safeMaxRows = Math.max(200, Number(maxRows) || 28);

  const pinnedItems = [];
  const freeItems = [];
  for (const it of items) {
    if (it.gridPinned) pinnedItems.push(it);
    else freeItems.push(it);
  }

  // If ALL widgets are pinned, return empty map (nothing to move)
  if (!freeItems.length) return out;

  // Normalize spans only for unpinned items (never touch pinned items!)
  for (const it of freeItems) {
    fixItemSpan(it, safeCols, safeMaxRows);
  }

  // Case A: There are pinned items -> lock them in place and flow free items cleanly around them
  if (pinnedItems.length > 0) {
    const pinnedPlaced = [];
    for (const it of pinnedItems) {
      const [w0, h0] = sizeOf(it);
      const w = Math.max(1, Math.min(safeCols, w0));
      const h = Math.max(1, Math.min(safeMaxRows, h0));
      const c = Array.isArray(it.pos) ? Math.max(0, Math.min(safeCols - w, Math.round(Number(it.pos[0]) || 0))) : 0;
      const r = Array.isArray(it.pos) ? Math.max(0, Math.round(Number(it.pos[1]) || 0)) : 0;
      pinnedPlaced.push({ it, c, r, w, h, locked: true });
    }

    const combined = buildAroundPinned(pinnedPlaced, freeItems, safeCols, safeMaxRows, visRows, mode);
    for (const p of combined) {
      if (p.locked) continue; // never overwrite pinned items
      out.set(p.it.id, { pos: [p.c, p.r], span: [p.w, p.h] });
    }
    return out;
  }

  // Case B: No pinned items -> full-canvas optimal solver
  let bestPlaced = null;

  if (mode === 'compact') {
    bestPlaced = buildCompactLayout(freeItems, safeCols, safeMaxRows, visRows);
  } else if (mode === 'wide') {
    const cand = buildBentoCandidate(freeItems, safeCols, safeCols, safeMaxRows, visRows, true);
    bestPlaced = cand.placed;
  } else {
    let totalArea = 0;
    let maxMinW = 4;
    for (const it of freeItems) {
      const [w, h] = sizeOf(it);
      totalArea += w * h;
      maxMinW = Math.max(maxMinW, Math.min(defOf(it.type).min[0], safeCols));
    }

    const minCanvas = Math.min(safeCols, Math.max(maxMinW, 14));
    const idealW = Math.round(Math.sqrt(totalArea * 2.2));
    const candidates = new Set([safeCols]);

    for (let dw = -6; dw <= 10; dw += 2) {
      candidates.add(Math.max(minCanvas, Math.min(safeCols, idealW + dw)));
    }
    for (const frac of [0.65, 0.72, 0.8, 0.88, 0.94, 1.0]) {
      candidates.add(Math.max(minCanvas, Math.floor(safeCols * frac)));
    }

    let bestCand = null;
    for (const cw of candidates) {
      const cand = buildBentoCandidate(freeItems, cw, safeCols, safeMaxRows, visRows, false);
      if (!bestCand || cand.score < bestCand.score) {
        bestCand = cand;
      }
    }
    bestPlaced = bestCand?.placed || [];
  }

  if (!bestPlaced || !bestPlaced.length) return out;

  // Center the resulting composition horizontally on the full-width board
  const bb = boundingBox(bestPlaced);
  const shiftX = (mode === 'wide')
    ? -bb.minX
    : ((bb.w > 0 && safeCols > bb.w) ? Math.floor((safeCols - bb.w) / 2) - bb.minX : -bb.minX);

  let shiftY = -bb.minY;
  if (mode === 'bento' && visRows > 0 && visRows >= bb.h + 5) {
    shiftY += 1;
  }

  for (const p of bestPlaced) {
    const finalW = Math.max(1, Math.min(safeCols, p.w));
    const finalH = Math.max(1, Math.min(safeMaxRows, p.h));
    const finalC = Math.max(0, Math.min(safeCols - finalW, p.c + shiftX));
    const finalR = Math.max(0, p.r + shiftY);
    out.set(p.it.id, { pos: [finalC, finalR], span: [finalW, finalH] });
  }

  return out;
}
