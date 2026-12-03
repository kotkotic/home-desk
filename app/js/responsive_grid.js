// =========================================================================
// Home Desk v6.13.0 — Non-Destructive, Relative-Position Responsive Grid
//
// Core invariants:
//   1. `item.pos` and `item.span` in `state` are the user's CANONICAL layout,
//      authored on `page.sourceCols` columns.
//      Resizing the browser window or dragging the tab across monitors NEVER
//      mutates `item.pos`, `item.span`, `page.sourceCols`, or chrome.storage.
//   2. Relative Horizontal Anchoring (`relX`):
//      Bounding box [minX..maxX), blockW = maxX - minX:
//        relX = (sourceCols > blockW) ? clamp01(minX / (sourceCols - blockW)) : 0.5
//        targetMinX = Math.round(relX * Math.max(0, currentCols - blockW))
//        dx = targetMinX - minX
//      - Centered on 2K (relX ≈ 0.5) -> stays symmetrically centered on
//        1920x1080 and 1366x768, and returns 1-for-1 on 2560x1440.
//      - Left-aligned (relX = 0) -> stays left; right-aligned (relX = 1) -> stays right.
//   3. Zero Overlaps & Strict Viewport Bounds:
//      Every projected widget satisfies:
//        0 <= c, w >= 1, c + w <= gridCols
//        0 <= r, h >= 1, h <= visibleRows, r + h <= visibleRows
//      and no two widgets ever share a grid cell.
//
// Projection cascade for (gridCols, visibleRows, sourceCols):
//   1. Exact Canonical Fit ('canonical'):
//      All widgets fit 1:1 with dx === 0 and dy === 0 -> exact canonical coords.
//   2. Relative Rigid Shift ('shifted'):
//      Bounding box (blockW <= gridCols && blockH <= visibleRows) -> shift by
//      (dx, dy) preserving 100% of widget spans, relative positions, and gaps.
//   2.5. Empty Strip Compression ('compressed'):
//      When blockW > gridCols (or blockH > visibleRows), first shave completely
//      empty column/row strips between widget groups while preserving widget
//      sizes and relative order, then align horizontally via `relX`.
//   2.75. Proportional Scaling ('scaled'):
//      When still wider than gridCols or taller than visibleRows, gently scale
//      spans (respecting def.min) preserving order and zero overlaps, then align
//      via `relX`.
//   3. Bounded Order-Preserving Reflow ('reflowed'):
//      Guaranteed collision-free, reading-order packing strictly inside
//      [0..gridCols) x [0..visibleRows).
// =========================================================================

import { defOf, sizeOf } from './model.js';

const cellKey = (c, r) => `${c},${r}`;

function markRect(taken, c, r, w, h) {
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      taken.add(cellKey(c + dx, r + dy));
    }
  }
}

function fitsRect(taken, c, r, w, h, cols, rows) {
  if (w < 1 || h < 1 || w > cols || h > rows) return false;
  if (c < 0 || r < 0 || c + w > cols || r + h > rows) return false;
  for (let dx = 0; dx < w; dx++) {
    for (let dy = 0; dy < h; dy++) {
      if (taken.has(cellKey(c + dx, r + dy))) return false;
    }
  }
  return true;
}

function findNearestFree(taken, wantC, wantR, w, h, cols, rows) {
  const maxC = Math.max(0, cols - w);
  const maxR = Math.max(0, rows - h);
  const baseC = Math.max(0, Math.min(maxC, wantC));
  const baseR = Math.max(0, Math.min(maxR, wantR));

  if (fitsRect(taken, baseC, baseR, w, h, cols, rows)) {
    return [baseC, baseR];
  }

  let best = null;
  let bestDist = Infinity;
  const maxRad = Math.max(cols, rows);
  for (let rad = 1; rad <= maxRad; rad++) {
    if (best && rad * rad > bestDist) break;
    for (let dr = -rad; dr <= rad; dr++) {
      const tr = baseR + dr;
      if (tr < 0 || tr > maxR) continue;
      for (let dc = -rad; dc <= rad; dc++) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const tc = baseC + dc;
        if (tc < 0 || tc > maxC) continue;
        // Slightly prefer keeping same row over jumping vertically
        const d2 = dc * dc + (dr * dr) * 1.4;
        if (d2 >= bestDist) continue;
        if (fitsRect(taken, tc, tr, w, h, cols, rows)) {
          bestDist = d2;
          best = [tc, tr];
        }
      }
    }
  }
  return best;
}

function findFirstFreeBounded(taken, w, h, cols, rows, startR = 0, preferredC = 0) {
  const maxC = Math.max(0, cols - w);
  const maxR = Math.max(0, rows - h);
  const safeStartR = Math.max(0, Math.min(maxR, startR));
  const prefC = Math.max(0, Math.min(maxC, preferredC));

  for (let r = safeStartR; r <= maxR; r++) {
    if (r === safeStartR && prefC > 0 && fitsRect(taken, prefC, r, w, h, cols, rows)) {
      return [prefC, r];
    }
    for (let c = 0; c <= maxC; c++) {
      if (fitsRect(taken, c, r, w, h, cols, rows)) {
        return [c, r];
      }
    }
  }
  // Wrap upward to search rows [0 .. safeStartR - 1] so we never overflow past visibleRows
  for (let r = 0; r < safeStartR; r++) {
    for (let c = 0; c <= maxC; c++) {
      if (fitsRect(taken, c, r, w, h, cols, rows)) {
        return [c, r];
      }
    }
  }
  return null;
}

/**
 * Clamp a widget's canonical span to fit inside `gridCols` and `visibleRows`
 * without mutating the item.
 */
export function clampDisplaySpan(item, gridCols, visibleRows = 0) {
  const def = defOf(item.type);
  const [rawW, rawH] = sizeOf(item);
  const safeCols = Math.max(1, Math.floor(Number(gridCols) || 4));
  const hasRowCap = Number.isFinite(Number(visibleRows)) && Number(visibleRows) >= 1;
  const safeRows = hasRowCap ? Math.max(1, Math.floor(Number(visibleRows))) : (def.max[1] || 28);

  const minW = Math.min(Math.max(1, def.min[0] || 1), safeCols);
  const maxW = Math.max(minW, Math.min(def.max[0] || safeCols, safeCols));
  const w = Math.max(minW, Math.min(Math.round(rawW), maxW, safeCols));

  const minH = Math.min(Math.max(1, def.min[1] || 1), safeRows);
  const hardMaxH = def.max[1] || 28;
  const maxH = Math.max(minH, Math.min(hardMaxH, safeRows));
  const h = Math.max(minH, Math.min(Math.round(rawH), maxH, safeRows));
  return [w, h];
}

/**
 * Compress completely empty strips along one axis (columns or rows) by
 * shaving from the widest empty gaps first. Returns a coordinate-mapper
 * function `mapCoord(pos)` or `null` if empty strips are insufficient.
 */
function buildEmptyStripCompressor(ranges, limit) {
  let minV = Infinity;
  let maxV = 0;
  for (const [start, size] of ranges) {
    minV = Math.min(minV, start);
    maxV = Math.max(maxV, start + size);
  }
  if (!Number.isFinite(minV)) return null;
  const span = maxV - minV;
  if (span <= limit) {
    const shift = maxV > limit ? (maxV - limit) : 0;
    const appliedShift = Math.min(minV, shift);
    return (v) => Math.max(0, v - appliedShift);
  }

  const occupied = new Uint8Array(maxV);
  for (const [start, size] of ranges) {
    for (let i = start; i < start + size; i++) occupied[i] = 1;
  }

  const excess = span - limit;
  const strips = [];
  let runStart = -1;
  let totalEmpty = 0;
  for (let i = minV; i < maxV; i++) {
    if (!occupied[i]) {
      totalEmpty += 1;
      if (runStart < 0) runStart = i;
    } else if (runStart >= 0) {
      strips.push({ start: runStart, len: i - runStart, removed: 0 });
      runStart = -1;
    }
  }
  if (runStart >= 0) {
    strips.push({ start: runStart, len: maxV - runStart, removed: 0 });
  }
  if (totalEmpty < excess) return null;

  let need = excess;
  while (need > 0) {
    strips.sort((a, b) => (b.len - b.removed) - (a.len - a.removed));
    const top = strips[0];
    if (!top || top.len - top.removed <= 0) break;
    top.removed += 1;
    need -= 1;
  }
  if (need > 0) return null;

  return (v) => {
    let shift = minV; // trim leading empty margin first
    for (const st of strips) {
      if (v >= st.start + st.len) shift += st.removed;
      else if (v > st.start) shift += Math.min(st.removed, v - st.start);
    }
    return Math.max(0, v - shift);
  };
}

/**
 * Mode 2.5: Compress empty vertical column strips and/or empty horizontal
 * row strips so groups slide together without changing widget dimensions
 * or scrambling their relative layout, then align horizontally via `relX`.
 */
function tryCompressEmptyStrips(items, safeCols, safeRows, relX = 0.5) {
  const parsed = [];
  for (const item of items) {
    const [w, h] = clampDisplaySpan(item, safeCols, safeRows);
    const [rawW, rawH] = sizeOf(item);
    if (rawW > safeCols || rawH > safeRows) return null;
    const c = Math.max(0, Math.round(Number(item.pos[0])));
    const r = Math.max(0, Math.round(Number(item.pos[1])));
    parsed.push({ item, c, r, w, h });
  }
  if (!parsed.length) return null;

  const mapX = buildEmptyStripCompressor(parsed.map((p) => [p.c, p.w]), safeCols);
  const mapY = buildEmptyStripCompressor(parsed.map((p) => [p.r, p.h]), safeRows);
  if (!mapX || !mapY) return null;

  const shifted = parsed.map((p) => ({
    id: p.item.id,
    c: mapX(p.c),
    r: mapY(p.r),
    w: p.w,
    h: p.h,
  }));

  let newMinX = Infinity;
  let newMaxX = 0;
  let newMaxY = 0;
  for (const s of shifted) {
    newMinX = Math.min(newMinX, s.c);
    newMaxX = Math.max(newMaxX, s.c + s.w);
    newMaxY = Math.max(newMaxY, s.r + s.h);
  }
  const finalW = newMaxX - newMinX;
  if (finalW > safeCols || newMaxY > safeRows) return null;

  const targetMinX = Math.round(relX * Math.max(0, safeCols - finalW));
  const alignOffset = targetMinX - newMinX;

  const taken = new Set();
  let usedRows = 0;
  for (const s of shifted) {
    s.c = Math.max(0, s.c + alignOffset);
    if (!fitsRect(taken, s.c, s.r, s.w, s.h, safeCols, safeRows)) return null;
    markRect(taken, s.c, s.r, s.w, s.h);
    usedRows = Math.max(usedRows, s.r + s.h);
  }
  return { shifted, usedRows };
}

/**
 * Mode 2.75: Proportional compression when the layout is still wider than
 * `safeCols` or taller than `safeRows` after removing margins & empty strips.
 * Preserves left-to-right, top-to-bottom spatial order with zero overlaps.
 */
function tryProportionalScale(items, safeCols, safeRows, orderedItems, relX = 0.5) {
  let minX = Infinity;
  let maxX = 0;
  let minY = Infinity;
  let maxY = 0;

  for (const item of orderedItems) {
    const [rawW, rawH] = sizeOf(item);
    const c = Array.isArray(item.pos) ? Math.max(0, Math.round(Number(item.pos[0]) || 0)) : 0;
    const r = Array.isArray(item.pos) ? Math.max(0, Math.round(Number(item.pos[1]) || 0)) : 0;
    minX = Math.min(minX, c);
    maxX = Math.max(maxX, c + rawW);
    minY = Math.min(minY, r);
    maxY = Math.max(maxY, r + rawH);
  }

  const bboxW = Math.max(1, maxX - minX);
  const bboxH = Math.max(1, maxY - minY);
  const scaleX = bboxW > safeCols ? safeCols / bboxW : 1;
  const scaleY = bboxH > safeRows ? safeRows / bboxH : 1;

  // Try progressively tighter vertical/horizontal scaling factors if needed
  const factors = [1, 0.9, 0.8];
  for (const extra of factors) {
    const sx = Math.min(1, scaleX * extra);
    const sy = Math.min(1, scaleY * extra);
    const taken = new Set();
    const placed = [];
    let usedRows = 0;
    let allFit = true;

    for (const item of orderedItems) {
      const def = defOf(item.type);
      const [rawW, rawH] = sizeOf(item);
      const origC = Array.isArray(item.pos) ? Math.max(0, Math.round(Number(item.pos[0]) || 0)) : 0;
      const origR = Array.isArray(item.pos) ? Math.max(0, Math.round(Number(item.pos[1]) || 0)) : 0;

      const minW = Math.min(Math.max(1, def.min[0] || 1), safeCols);
      const minH = Math.min(Math.max(1, def.min[1] || 1), safeRows);
      const w = Math.max(minW, Math.min(safeCols, Math.round(rawW * sx)));
      const h = Math.max(minH, Math.min(safeRows, Math.round(rawH * sy)));

      const targetC = Math.max(0, Math.min(safeCols - w, Math.round((origC - minX) * sx)));
      const targetR = Math.max(0, Math.min(safeRows - h, Math.round((origR - minY) * sy)));

      const spot = findNearestFree(taken, targetC, targetR, w, h, safeCols, safeRows);
      if (!spot) {
        allFit = false;
        break;
      }
      markRect(taken, spot[0], spot[1], w, h);
      placed.push({ id: item.id, c: spot[0], r: spot[1], w, h });
      usedRows = Math.max(usedRows, spot[1] + h);
    }

    if (allFit) {
      // Horizontally align the scaled group according to relX if spare columns remain
      let pMinX = Infinity;
      let pMaxX = 0;
      for (const p of placed) {
        pMinX = Math.min(pMinX, p.c);
        pMaxX = Math.max(pMaxX, p.c + p.w);
      }
      const finalW = pMaxX - pMinX;
      if (Number.isFinite(pMinX) && finalW > 0 && finalW < safeCols) {
        const targetMinX = Math.round(relX * (safeCols - finalW));
        const dx = targetMinX - pMinX;
        if (dx !== 0) {
          for (const p of placed) p.c = Math.max(0, Math.min(safeCols - p.w, p.c + dx));
        }
      }
      return { placed, usedRows };
    }
  }
  return null;
}

/**
 * Mode 3: Guaranteed bounded reading-order reflow strictly inside
 * [0..safeCols) x [0..safeRows) with zero overlaps.
 */
function computeBoundedReflow(items, safeCols, safeRows, canonicalCols) {
  const byReadingOrder = (a, b) => {
    const ar = Array.isArray(a.pos) ? Number(a.pos[1]) : 9999;
    const br = Array.isArray(b.pos) ? Number(b.pos[1]) : 9999;
    if (ar !== br) return ar - br;
    const ac = Array.isArray(a.pos) ? Number(a.pos[0]) : 9999;
    const bc = Array.isArray(b.pos) ? Number(b.pos[0]) : 9999;
    return ac - bc;
  };

  const pinned = [];
  const free = [];
  for (const item of items) {
    if (item.gridPinned) pinned.push(item);
    else free.push(item);
  }
  pinned.sort(byReadingOrder);
  free.sort(byReadingOrder);

  // Attempt with progressively tighter span multipliers if board is very dense
  const scales = [1, 0.85, 0.7, 0.55, 0.4, 0];
  for (const mult of scales) {
    const taken = new Set();
    const rects = new Map();
    let usedRows = 0;
    let ok = true;

    const getSpan = (item) => {
      const def = defOf(item.type);
      const [clampedW, clampedH] = clampDisplaySpan(item, safeCols, safeRows);
      if (mult === 1) return [clampedW, clampedH];
      if (mult === 0) return [1, 1];
      const minW = Math.min(Math.max(1, def.min[0] || 1), safeCols);
      const minH = Math.min(Math.max(1, def.min[1] || 1), safeRows);
      return [
        Math.max(minW, Math.min(safeCols, Math.round(clampedW * mult))),
        Math.max(minH, Math.min(safeRows, Math.round(clampedH * mult))),
      ];
    };

    for (const item of pinned) {
      const [w, h] = getSpan(item);
      const hasPos = Array.isArray(item.pos) && item.pos.length >= 2;
      const origC = hasPos ? Math.max(0, Math.round(Number(item.pos[0]))) : 0;
      const origR = hasPos ? Math.max(0, Math.round(Number(item.pos[1]))) : 0;
      const maxAllowedC = Math.max(0, safeCols - w);
      const maxAllowedR = Math.max(0, safeRows - h);
      const clampedC = (origC > maxAllowedC && canonicalCols > safeCols)
        ? Math.max(0, Math.min(maxAllowedC, Math.round((origC / Math.max(1, canonicalCols - w)) * maxAllowedC)))
        : Math.max(0, Math.min(origC, maxAllowedC));
      const clampedR = Math.max(0, Math.min(origR, maxAllowedR));

      const spot = fitsRect(taken, clampedC, clampedR, w, h, safeCols, safeRows)
        ? [clampedC, clampedR]
        : findFirstFreeBounded(taken, w, h, safeCols, safeRows, clampedR, clampedC);
      if (!spot) {
        ok = false;
        break;
      }
      markRect(taken, spot[0], spot[1], w, h);
      rects.set(item.id, { c: spot[0], r: spot[1], w, h });
      usedRows = Math.max(usedRows, spot[1] + h);
    }

    if (!ok) continue;

    let flowRow = 0;
    let lastOrigRow = -1;
    for (const item of free) {
      const [w, h] = getSpan(item);
      const origR = Array.isArray(item.pos) && item.pos.length >= 2 ? Math.max(0, Math.round(Number(item.pos[1]))) : 0;
      const minRow = (lastOrigRow >= 0 && origR > lastOrigRow) ? Math.min(flowRow, Math.max(0, safeRows - h)) : 0;
      const spot = findFirstFreeBounded(taken, w, h, safeCols, safeRows, minRow, 0);
      if (!spot) {
        ok = false;
        break;
      }
      markRect(taken, spot[0], spot[1], w, h);
      rects.set(item.id, { c: spot[0], r: spot[1], w, h });
      usedRows = Math.max(usedRows, spot[1] + h);
      if (spot[1] > flowRow) flowRow = spot[1];
      lastOrigRow = origR;
    }

    if (ok) {
      return { rects, usedRows };
    }
  }

  // Fallback (only reachable if items.length > safeCols * safeRows)
  const rects = new Map();
  let idx = 0;
  for (const item of [...pinned, ...free]) {
    const c = idx % safeCols;
    const r = Math.min(safeRows - 1, Math.floor(idx / safeCols));
    rects.set(item.id, { c, r, w: 1, h: 1 });
    idx += 1;
  }
  return { rects, usedRows: Math.min(safeRows, Math.ceil(idx / safeCols)) };
}

/**
 * Compute the non-destructive, strictly viewport-bounded display layout for
 * `items` at `(gridCols, visibleRows)` anchored to `sourceCols`.
 *
 * Returns:
 *   {
 *     rects: Map<itemId, { c, r, w, h }>,
 *     isReflowed: boolean,
 *     mode: 'canonical' | 'shifted' | 'compressed' | 'scaled' | 'reflowed',
 *     usedRows: number,
 *     canonicalCols: number,
 *   }
 */
export function computeDisplayLayout(items, gridCols, visibleRows = 12, sourceCols = null) {
  const rects = new Map();
  const safeCols = Math.max(2, Math.floor(Number(gridCols) || 4));
  const safeRows = Math.max(4, Math.floor(Number(visibleRows) || 12));

  if (!Array.isArray(items) || !items.length) {
    return { rects, isReflowed: false, mode: 'canonical', usedRows: 0, canonicalCols: safeCols };
  }

  let minX = Infinity;
  let maxX = 0;
  let minY = Infinity;
  let maxY = 0;
  let allHavePos = true;
  let exactFits = true;
  const exactTaken = new Set();

  for (const item of items) {
    const [rawW, rawH] = sizeOf(item);
    const [w, h] = clampDisplaySpan(item, safeCols, safeRows);
    const p = item.pos;
    if (!Array.isArray(p) || p.length < 2 || !Number.isFinite(Number(p[0])) || !Number.isFinite(Number(p[1]))) {
      allHavePos = false;
      exactFits = false;
      continue;
    }
    const c = Math.max(0, Math.round(Number(p[0])));
    const r = Math.max(0, Math.round(Number(p[1])));
    minX = Math.min(minX, c);
    maxX = Math.max(maxX, c + rawW);
    minY = Math.min(minY, r);
    maxY = Math.max(maxY, r + rawH);

    if (exactFits) {
      if (rawW === w && rawH === h && fitsRect(exactTaken, c, r, w, h, safeCols, safeRows)) {
        markRect(exactTaken, c, r, w, h);
      } else {
        exactFits = false;
      }
    }
  }

  const hasExplicitSourceCols = Number.isFinite(Number(sourceCols)) && Number(sourceCols) >= 2;
  const effSourceCols = hasExplicitSourceCols
    ? Math.max(Math.round(Number(sourceCols)), maxX)
    : Math.max(safeCols, maxX);

  const blockW = Number.isFinite(minX) ? (maxX - minX) : Infinity;
  const blockH = Number.isFinite(minY) ? (maxY - minY) : Infinity;

  // Relative horizontal position in [0, 1]:
  // 0 = flush left, 0.5 = centered, 1 = flush right.
  const rawRelX = (Number.isFinite(blockW) && effSourceCols > blockW)
    ? (minX / (effSourceCols - blockW))
    : 0.5;
  const relX = Math.max(0, Math.min(1, rawRelX));

  // Target left offset for current monitor's `safeCols`
  const targetMinX = (Number.isFinite(blockW) && blockW <= safeCols)
    ? Math.round(relX * Math.max(0, safeCols - blockW))
    : 0;
  const dx = Number.isFinite(minX) ? (targetMinX - minX) : 0;

  let dy = 0;
  if (Number.isFinite(minY) && maxY > safeRows && blockH <= safeRows) {
    dy = Math.max(-minY, -(maxY - safeRows));
  }

  // Mode 1: Exact Canonical Fit — same relative horizontal placement (dx === 0) and fits 1:1
  if (allHavePos && exactFits && dx === 0 && dy === 0) {
    let usedRows = 0;
    for (const item of items) {
      const [w, h] = clampDisplaySpan(item, safeCols, safeRows);
      const c = Math.max(0, Math.round(Number(item.pos[0])));
      const r = Math.max(0, Math.round(Number(item.pos[1])));
      rects.set(item.id, { c, r, w, h });
      usedRows = Math.max(usedRows, r + h);
    }
    return { rects, isReflowed: false, mode: 'canonical', usedRows, canonicalCols: effSourceCols };
  }

  // Mode 2: Relative Rigid Shift — bounding box fits in safeCols x safeRows;
  // preserves 100% of widget spans, gaps, and relative horizontal alignment (left/center/right)
  if (allHavePos && blockW > 0 && blockW <= safeCols && blockH > 0 && blockH <= safeRows) {
    const shiftTaken = new Set();
    let shiftOk = true;
    const shifted = [];
    let usedRows = 0;

    for (const item of items) {
      const [rawW, rawH] = sizeOf(item);
      const [w, h] = clampDisplaySpan(item, safeCols, safeRows);
      if (rawW !== w || rawH !== h) {
        shiftOk = false;
        break;
      }
      const c = Math.max(0, Math.round(Number(item.pos[0])) + dx);
      const r = Math.max(0, Math.round(Number(item.pos[1])) + dy);
      if (!fitsRect(shiftTaken, c, r, w, h, safeCols, safeRows)) {
        shiftOk = false;
        break;
      }
      markRect(shiftTaken, c, r, w, h);
      shifted.push({ id: item.id, c, r, w, h });
      usedRows = Math.max(usedRows, r + h);
    }

    if (shiftOk) {
      for (const s of shifted) rects.set(s.id, { c: s.c, r: s.r, w: s.w, h: s.h });
      const didMove = dx !== 0 || dy !== 0;
      return {
        rects,
        isReflowed: didMove,
        mode: didMove ? 'shifted' : 'canonical',
        usedRows,
        canonicalCols: effSourceCols,
      };
    }
  }

  // Mode 2.5: Empty Strip Compression — blockW > safeCols (or blockH > safeRows):
  // first compress empty column/row strips between widget groups without shrinking widgets
  if (allHavePos) {
    const compressed = tryCompressEmptyStrips(items, safeCols, safeRows, relX);
    if (compressed) {
      for (const s of compressed.shifted) rects.set(s.id, { c: s.c, r: s.r, w: s.w, h: s.h });
      return { rects, isReflowed: true, mode: 'compressed', usedRows: compressed.usedRows, canonicalCols: effSourceCols };
    }
  }

  // Mode 2.75: Proportional Scaling — gently shrink widths/heights preserving order and zero overlaps
  const ordered = items.slice().sort((a, b) => {
    const ap = a.gridPinned ? 0 : 1;
    const bp = b.gridPinned ? 0 : 1;
    if (ap !== bp) return ap - bp;
    const ar = Array.isArray(a.pos) ? Number(a.pos[1]) : 9999;
    const br = Array.isArray(b.pos) ? Number(b.pos[1]) : 9999;
    if (ar !== br) return ar - br;
    const ac = Array.isArray(a.pos) ? Number(a.pos[0]) : 9999;
    const bc = Array.isArray(b.pos) ? Number(b.pos[0]) : 9999;
    return ac - bc;
  });

  if (allHavePos) {
    const scaled = tryProportionalScale(items, safeCols, safeRows, ordered, relX);
    if (scaled) {
      for (const s of scaled.placed) rects.set(s.id, { c: s.c, r: s.r, w: s.w, h: s.h });
      return { rects, isReflowed: true, mode: 'scaled', usedRows: scaled.usedRows, canonicalCols: effSourceCols };
    }
  }

  // Mode 3: Guaranteed Bounded Reading-Order Reflow
  const reflowed = computeBoundedReflow(items, safeCols, safeRows, effSourceCols);
  return {
    rects: reflowed.rects,
    isReflowed: true,
    mode: 'reflowed',
    usedRows: reflowed.usedRows,
    canonicalCols: effSourceCols,
  };
}
