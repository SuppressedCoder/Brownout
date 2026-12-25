/**
 * The timeline under the pages that answer a question: one lane per match
 * with its battery voltage over the auto and teleop stretches, what stands
 * out as badges above, and the cursor. It always shows the whole match; the
 * workbench's timeline (Timeline.tsx) is the one with zoom, events and tracks.
 *
 * Drag anywhere in it to move through the match. Click a badge to go there.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatClock, parseTimeInput } from '@core/alignment';
import type { MatchFinding } from '@core/findings';
import { sessionStore, isFaded, FADED, type LogEntry } from '../state/session';
import { timeStore, timeBounds, setCursor, setHover, setPlaying, gotoTime } from '../state/time';
import { uiStore, askText } from '../state/ui';
import { useStore } from '../state/store';
import { useCanvas, type DrawContext } from '../lib/useCanvas';
import { drawCursor, fillTextMid, hatch, timeTicks, fitText } from '../lib/draw';
import { T, modeSolid } from '../lib/theme';
import { withAlpha } from '../lib/colors';
import type { IconName } from '../lib/icons';
import { client } from '../worker/client';
import { columnMeans } from '../lib/powerColumns';
import { findingsOf } from '../lib/matchFindings';
import { keyHint } from '../lib/keybinds';
import { Icon } from './Icon';

const WIDE_LEFT = 128;
/** Room for the match names; less of it on a phone-sized window. */
const leftOf = (width: number) => (width < 480 ? 88 : WIDE_LEFT);
const RIGHT = 20;
const TOP = 24;
const AXIS = 24;
/** Volts at the bottom and top of a lane. */
const V_LOW = 5.5;
const V_HIGH = 13;

export const FINDING_ICON: Record<MatchFinding['kind'], IconName> = {
  brownout: 'bolt',
  position: 'target',
  camera: 'camera',
  restart: 'refresh',
  disconnect: 'disconnect',
  error: 'error',
};

const shown = (logs: LogEntry[]) => logs.filter((l) => l.visible);
/** Lanes shrink when many matches are open, so the pages keep their room. */
const lanePitch = (n: number) => (n <= 5 ? 21 : Math.max(12, Math.floor(105 / n)));
const heightFor = (n: number) => TOP + Math.max(1, n) * lanePitch(Math.max(1, n)) + AXIS;

const volts = new Map<string, { sig: string; src: unknown; v: Float32Array }>();
function voltageColumns(log: LogEntry, t0: number, t1: number, w: number): Float32Array | null | 'none' {
  const key = log.roles.batteryVoltage;
  if (!key) return 'none';
  const s = client.peekSeries(log.id, key);
  if (s === undefined) return null;
  if (!s || s.kind !== 'number') return 'none';
  const sig = `${t0}|${t1}|${w}|${log.offset}`;
  const old = volts.get(log.id);
  if (old && old.sig === sig && old.src === s) return old.v;
  const v = columnMeans(s, log, t0, t1, w, 'min');
  if (volts.size > 12) volts.clear();
  volts.set(log.id, { sig, src: s, v });
  return v;
}

/** As last drawn, for the UI test. */
const drawn = { bounds: [0, 1] as [number, number], x0: WIDE_LEFT, x1: WIDE_LEFT + 1, badges: [] as { t: number; title: string }[] };
export const timelinePage = () => drawn;

function draw(dc: DrawContext) {
  const { ctx, width, height } = dc;
  const pal = T();
  const logs = shown(sessionStore.get().logs);
  const time = timeStore.get();
  const [t0, t1] = timeBounds();
  const LEFT = leftOf(width);
  const x0 = LEFT;
  const x1 = Math.max(LEFT + 10, width - RIGHT);
  const w = Math.max(1, Math.floor(x1 - x0));
  const xOf = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
  drawn.bounds = [t0, t1];
  drawn.x0 = x0;
  drawn.x1 = x1;
  const pitch = lanePitch(Math.max(1, logs.length));
  const lane = pitch - 3;

  ctx.textAlign = 'left';
  ctx.font = '11px "Inter Variable", sans-serif';
  ctx.fillStyle = pal.fg2;
  // on a phone-sized window the badges need the whole row
  const roomy = LEFT === WIDE_LEFT;
  if (roomy) fillTextMid(ctx, 'Battery voltage', 38, 12);
  // the phases, named once above the lanes
  const seen = new Set<string>();
  for (const r of logs[0]?.robotState.ranges ?? []) {
    const name = r.mode === 'auto' ? 'Auto' : r.mode === 'teleop' ? 'Teleop' : '';
    const a = xOf(r.start + logs[0].offset);
    const b = xOf(r.end + logs[0].offset);
    if (!roomy || !name || seen.has(name) || b - a < ctx.measureText(name).width + 6) continue;
    seen.add(name);
    fillTextMid(ctx, name, Math.max(x0, a) + 3, 12);
  }

  logs.forEach((log, i) => {
    const y = TOP + i * pitch;
    ctx.globalAlpha = isFaded(log.id) ? FADED : 1;
    ctx.fillStyle = log.color;
    const s = Math.min(10, lane - 2);
    ctx.beginPath();
    ctx.roundRect(12, Math.round(y + lane / 2 - s / 2), s, s, 3);
    ctx.fill();
    ctx.font = `600 ${Math.min(12, lane)}px "Inter Variable", sans-serif`;
    ctx.fillStyle = pal.fg;
    fillTextMid(ctx, fitText(ctx, log.name, LEFT - 40), 30, y + lane / 2);

    ctx.fillStyle = pal.bg3;
    ctx.fillRect(x0, y, x1 - x0, lane);
    for (const r of log.robotState.ranges) {
      if (r.mode === 'disabled') continue;
      const a = Math.max(x0, xOf(r.start + log.offset));
      const b = Math.min(x1, xOf(r.end + log.offset));
      if (b <= a) continue;
      ctx.fillStyle = withAlpha(modeSolid(r.mode), r.mode === 'auto' ? 0.16 : 0.32);
      ctx.fillRect(a, y, b - a, lane);
      if (r.mode === 'auto') hatch(ctx, a, y, b - a, lane, withAlpha(modeSolid('auto'), 0.4), 7);
    }
    for (const b of log.power.brownouts) {
      const a = xOf(b.start + log.offset);
      const e = xOf(b.end + log.offset);
      if (e < x0 || a > x1) continue;
      ctx.fillStyle = pal.err;
      ctx.fillRect(a - 1, y, Math.max(3, e - a + 2), lane);
    }
    const v = voltageColumns(log, t0, t1, w);
    if (v === 'none') {
      ctx.font = '11px "Inter Variable", sans-serif';
      ctx.fillStyle = pal.fg2;
      ctx.textAlign = 'center';
      fillTextMid(ctx, 'No battery voltage in this log', (x0 + x1) / 2, y + lane / 2);
      ctx.textAlign = 'left';
    } else if (v) {
      ctx.strokeStyle = log.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let pen = false;
      for (let px = 0; px < w; px++) {
        if (!Number.isFinite(v[px])) {
          pen = false;
          continue;
        }
        const f = Math.min(1, Math.max(0, (v[px] - V_LOW) / (V_HIGH - V_LOW)));
        const vy = y + lane - 1.5 - f * (lane - 3);
        if (pen) ctx.lineTo(x0 + px, vy);
        else ctx.moveTo(x0 + px, vy);
        pen = true;
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  });

  const bottom = TOP + Math.max(1, logs.length) * pitch - 3;
  const cur = time.cursor;
  const inside = (t: number | null): t is number => t !== null && t >= t0 && t <= t1;
  // the times under the lanes; the one the cursor's own time covers steps aside
  ctx.font = '11px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  for (const t of timeTicks(t0, t1, roomy ? x1 - x0 : (x1 - x0) * 2)) {
    const x = xOf(t);
    if (x < x0 + 8 || x > x1 - 8) continue;
    ctx.strokeStyle = pal.line;
    ctx.beginPath();
    ctx.moveTo(Math.round(x) + 0.5, bottom + 1);
    ctx.lineTo(Math.round(x) + 0.5, bottom + 4);
    ctx.stroke();
    if (inside(cur) && Math.abs(x - xOf(cur)) < 42) continue;
    ctx.fillStyle = pal.fg2;
    fillTextMid(ctx, formatClock(t), x, height - 10);
  }
  if (inside(time.hover)) drawCursor(ctx, xOf(time.hover), TOP - 2, bottom, pal.hoverCursor);
  if (inside(cur)) {
    const x = xOf(cur);
    ctx.fillStyle = pal.cursor;
    ctx.fillRect(Math.round(x) - 0.75, TOP - 4, 1.5, bottom - TOP + 6);
    const label = formatClock(cur);
    ctx.font = '650 11.5px "Inter Variable", sans-serif';
    const pw = Math.ceil(ctx.measureText(label).width) + 14;
    const px = Math.min(width - pw - 2, Math.max(2, Math.round(x - pw / 2)));
    ctx.beginPath();
    ctx.roundRect(px, bottom + 1, pw, 17, 4);
    ctx.fill();
    ctx.fillStyle = pal.bg;
    fillTextMid(ctx, label, px + pw / 2, bottom + 9.5);
  }
}

interface Badge {
  f: MatchFinding;
  log: LogEntry;
  at: number;
  more: string[];
}

export function PageTimeline() {
  const logs = useStore(sessionStore, (s) => s.logs);
  const st = useStore(sessionStore, (s) => s);
  const playing = useStore(timeStore, (s) => s.playing);
  const gotoEpoch = useStore(uiStore, (s) => s.gotoEpoch);
  const drawCb = useCallback((dc: DrawContext) => draw(dc), []);
  const ref = useCanvas(drawCb, [timeStore, sessionStore], []);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1000);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver((e) => setWidth(e[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // "Go to a time" (G): this timeline has no time box, so ask
  const epoch = useRef(gotoEpoch);
  useEffect(() => {
    if (epoch.current === gotoEpoch) return;
    epoch.current = gotoEpoch;
    void askText({
      title: 'Go to a time',
      placeholder: '1:19',
      confirmLabel: 'Go',
      validate: (v) => (parseTimeInput(v) === null ? 'Type a time, like 1:19 or 79.2' : null),
    }).then((v) => {
      const t = v === null ? null : parseTimeInput(v);
      if (t !== null) gotoTime(t);
    });
  }, [gotoEpoch]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const timeAt = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const LEFT = leftOf(r.width);
      const [t0, t1] = timeBounds();
      const f = (x - LEFT) / Math.max(1, r.width - LEFT - RIGHT);
      return { x, inside: f >= 0 && f <= 1, t: t0 + Math.min(1, Math.max(0, f)) * (t1 - t0) };
    };
    let dragging = false;
    const down = (e: PointerEvent) => {
      const p = timeAt(e);
      if (e.button !== 0 || p.x < leftOf(el.clientWidth) - 6) return;
      dragging = true;
      el.setPointerCapture(e.pointerId);
      setPlaying(false);
      setCursor(p.t);
    };
    const move = (e: PointerEvent) => {
      const p = timeAt(e);
      if (dragging) setCursor(p.t);
      else setHover(p.inside ? p.t : null);
    };
    const up = () => (dragging = false);
    const leave = () => setHover(null);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointerleave', leave);
      setHover(null);
    };
  }, [ref.current]);

  const visible = shown(logs);
  const [t0, t1] = timeBounds();
  const LEFT = leftOf(width);
  const plot = Math.max(1, width - LEFT - RIGHT);
  // findings that would overlap share a badge: the most important one shows, its tooltip names them all
  const badges: Badge[] = [];
  for (const f of findingsOf(st.logs).list) {
    const log = visible.find((l) => l.id === f.logId);
    if (!log || isFaded(log.id, st)) continue;
    const at = (f.t + log.offset - t0) / (t1 - t0);
    if (at < 0 || at > 1) continue;
    const text = `${formatClock(f.t + log.offset)} ${log.name}: ${f.title}`;
    const near = badges.find((b) => Math.abs(b.at - at) * plot < 19);
    if (near) near.more.push(text);
    else badges.push({ f, log, at, more: [text] });
  }
  drawn.badges = badges.map((b) => ({ t: b.f.t + b.log.offset, title: b.more.join('\n') }));

  return (
    <footer className="page-timeline" ref={host} style={{ height: heightFor(visible.length) }} data-testid="page-timeline">
      <canvas ref={ref} />
      <button
        type="button"
        className="pt-play"
        onClick={() => setPlaying(!playing)}
        disabled={!visible.length}
        title={`${playing ? 'Pause' : 'Play'} (${keyHint('play')})`}
        aria-label={playing ? 'Pause' : 'Play'}
        data-testid="play-btn"
      >
        <Icon name={playing ? 'pause' : 'play'} size={14} />
      </button>
      {badges.map((b) => (
        <button
          key={`${b.f.logId}${b.f.kind}${b.f.t}`}
          type="button"
          className={`finding-badge ${b.f.tone}`}
          style={{ left: Math.round(LEFT + b.at * plot) - 9 }}
          onClick={() => gotoTime(b.f.t + b.log.offset)}
          title={b.more.join('\n')}
          aria-label={`Go to ${b.more[0]}`}
          data-testid="finding-badge"
        >
          <Icon name={FINDING_ICON[b.f.kind]} size={12} />
        </button>
      ))}
    </footer>
  );
}
