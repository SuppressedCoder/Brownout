/** Shared canvas drawing helpers: ticks, time axis, mode shading, cursor. */
import { formatTime } from '@core/alignment';
import type { LogEntry } from '../state/session';
import { T, modeSolid, modeFill } from './theme';
import { withAlpha, inkOn } from './colors';

/** Cap height (px) of each canvas font, measured once. */
const capHeights = new Map<string, number>();

/**
 * fillText with the capital letters centered on y, so text lines up with a swatch, dot, icon or box
 * centered on the same y. (textBaseline 'middle' centers the font's em box instead, which sits Inter's
 * letters about a pixel high; 'top' puts them lower than the box they label.) Leaves textBaseline as it was.
 */
export function fillTextMid(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth?: number): void {
  const font = ctx.font;
  const before = ctx.textBaseline;
  ctx.textBaseline = 'alphabetic';
  let cap = capHeights.get(font);
  if (cap === undefined) {
    cap = ctx.measureText('H').actualBoundingBoxAscent || 0;
    if (cap > 0) capHeights.set(font, cap);
  }
  const by = Math.round((y + cap / 2) * 2) / 2;
  if (maxWidth === undefined) ctx.fillText(text, x, by);
  else ctx.fillText(text, x, by, maxWidth);
  ctx.textBaseline = before;
}

export function niceStep(span: number, target: number): number {
  const raw = span / Math.max(1, target);
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / p;
  const m = r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10;
  return m * p;
}

export function timeTicks(t0: number, t1: number, width: number): number[] {
  const span = t1 - t0;
  const target = Math.max(2, Math.floor(width / 90));
  let step = niceStep(span, target);
  // prefer "clock" steps for larger spans
  const steps = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  for (const s of steps) {
    if (s >= step) {
      step = s;
      break;
    }
  }
  const out: number[] = [];
  const first = Math.ceil(t0 / step) * step;
  for (let t = first; t <= t1 + 1e-9; t += step) out.push(Math.round(t / step) * step);
  return out;
}

export function drawTimeAxis(ctx: CanvasRenderingContext2D, x0: number, x1: number, y: number, t0: number, t1: number, gridTop = 0): void {
  const ticks = timeTicks(t0, t1, x1 - x0);
  ctx.save();
  ctx.font = '11px ui-monospace, Menlo, monospace';
  const pal = T();
  ctx.fillStyle = pal.fg2;
  ctx.strokeStyle = pal.grid;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let labelEnd = -Infinity;
  for (const t of ticks) {
    const x = x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, gridTop);
    ctx.lineTo(Math.round(x) + 0.5, y);
    ctx.stroke();
    const label = formatTime(t, t1 - t0 < 2 ? 3 : t1 - t0 < 30 ? 2 : 0);
    // a label at either end stays whole: it moves in from the edge instead of being cut by the clip
    const half = Math.ceil(ctx.measureText(label).width / 2);
    const lx = Math.min(Math.max(x, x0 + half), x1 - half);
    if (lx - half < labelEnd + 4) continue; // a very narrow panel: no label on top of another
    labelEnd = lx + half;
    ctx.fillText(label, lx, y + 3);
  }
  ctx.restore();
}

/** Shade robot-mode bands of one log between y0 and y1. */
export function drawModeBands(
  ctx: CanvasRenderingContext2D,
  log: LogEntry,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  t0: number,
  t1: number,
  solid = false,
): void {
  const xOf = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
  for (const r of log.robotState.ranges) {
    const a = r.start + log.offset;
    const b = r.end + log.offset;
    if (b < t0 || a > t1) continue;
    const xa = Math.max(x0, xOf(a));
    const xb = Math.min(x1, xOf(b));
    if (xb - xa < 0.5) continue;
    if (r.mode === 'disabled' && !solid) continue;
    const mode = r.estop ? 'estop' : r.mode;
    // solid bands (timeline lanes) show the mode at full strength so auto and teleop are told apart at a
    // glance; disabled stays faint, since it is the gap between them
    ctx.fillStyle = solid ? (mode === 'disabled' ? withAlpha(modeSolid('disabled'), 0.35) : modeSolid(mode)) : modeFill(mode);
    ctx.fillRect(xa, y0, xb - xa, y1 - y0);
    // auto is also hatched, so it differs from teleop in shape as well as color (for anyone who cannot tell the hues apart)
    if (r.mode === 'auto' && !r.estop)
      hatch(ctx, xa, y0, xb - xa, y1 - y0, solid ? inkOn(modeSolid('auto'), 0.2) : withAlpha(modeSolid('auto'), Math.min(0.5, T().modeAlpha * 2)));
    if (r.estop) {
      ctx.save();
      ctx.strokeStyle = T().fieldLine;
      ctx.lineWidth = 1;
      for (let x = xa; x < xb; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(Math.min(xb, x + 6), y0);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

/** Diagonal stripes over a rectangle (the auto period's texture). */
export function hatch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, gap = 6): void {
  if (w <= 0 || h <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let sx = x - h - (x % gap); sx < x + w; sx += gap) {
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + h, y);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawCursor(ctx: CanvasRenderingContext2D, x: number, y0: number, y1: number, color: string = T().cursor, dashed = false): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  if (dashed) ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(Math.round(x) + 0.5, y0);
  ctx.lineTo(Math.round(x) + 0.5, y1);
  ctx.stroke();
  ctx.restore();
}

export function formatTick(v: number): string {
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 1e5 || a < 1e-3) return v.toExponential(1);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1).replace(/\.0$/, '');
  if (a >= 1) return v.toFixed(2).replace(/\.?0+$/, '');
  return v.toFixed(3).replace(/\.?0+$/, '');
}

/**
 * The text, shortened with an ellipsis to fit maxWidth in the current font.
 * (fillText's own maxWidth squeezes the letters instead, which is hard to read.)
 */
export function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (maxWidth <= 0) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid) + '\u2026').width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? text.slice(0, lo).trimEnd() + '\u2026' : '';
}
