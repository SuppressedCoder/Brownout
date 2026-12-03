/**
 * The Power view's graph: current stacked by subsystem, one band per
 * subsystem in its color, so the top edge is the robot's total current and
 * each band's height is what that subsystem drew. "Not assigned" (measured
 * total minus every motor listed) sits on top when the total is logged, and
 * battery voltage is a line on its own axis on the right, with the brownout
 * threshold dashed.
 *
 * Click a band (or its name above the graph) to split that subsystem into its
 * motors, and again to join them. Hover for every band's current at that
 * moment. With no subsystems in the robot profile, motors are grouped by the
 * folder their current is logged in (the same guess as Suggest), so the graph
 * reads at once. One lane per open log, all on the shared time.
 *
 * Per pixel column each motor's samples are averaged (a value holds across
 * columns with no sample), so a band never turns into a forest of spikes.
 * Voltage takes each column's lowest value, so dips stay visible.
 */
import { useCallback, useEffect, useRef } from 'react';
import { sessionStore, type LogEntry } from '../state/session';
import { timeStore, setHover } from '../state/time';
import { useStore, createStore } from '../state/store';
import { uiStore } from '../state/ui';
import { profileStore, profileById, SUBSYSTEM_COLORS, UNASSIGNED_COLOR } from '../state/profiles';
import { suggestSubsystems } from '@core/analyzers/subsystems';
import { visibleIndexRange } from '@core/decimate';
import { formatTime } from '@core/alignment';
import { useCanvas, type DrawContext } from '../lib/useCanvas';
import { drawCursor, drawTimeAxis, niceStep, formatTick, fillTextMid } from '../lib/draw';
import { T } from '../lib/theme';
import { withAlpha } from '../lib/colors';
import { client } from '../worker/client';
import { motorName } from './PowerMotors';
import type { Series } from '@core/log';

/** Which subsystem is split into its motors (by lowercase name, so it holds across logs). */
export const powerGraphStore = createStore<{ split: string | null }>({ split: null });

interface Motor {
  /** The profile's key for the motor (field key or ch:n). */
  key: string;
  /** The series to read. */
  series: string;
}
interface Group {
  key: string;
  name: string;
  color: string;
  motors: Motor[];
}

/** The groups a log is drawn in: its profile's subsystems, else its motor currents grouped by folder. */
export function powerGroups(log: LogEntry): { groups: Group[]; guessed: boolean } {
  const profile = profileById(log.profileId);
  const pdh = log.roles.pdhChannelCurrents;
  if (profile.subsystems.length)
    return {
      guessed: false,
      groups: profile.subsystems.map((s) => ({
        key: s.name.toLowerCase(),
        name: s.name,
        color: s.color,
        motors: [...(pdh ? s.channels.map((c) => ({ key: `ch:${c}`, series: `${pdh}/${c}` })) : []), ...s.fields.map((k) => ({ key: k, series: k }))],
      })),
    };
  return {
    guessed: true,
    groups: suggestSubsystems(log.fields).map((d, i) => ({
      key: d.name.toLowerCase(),
      name: d.name,
      color: SUBSYSTEM_COLORS[i % SUBSYSTEM_COLORS.length],
      motors: d.fields.map((k) => ({ key: k, series: k })),
    })),
  };
}

interface Layer {
  /** Group key (and motor key when split). */
  group: string;
  motor?: string;
  label: string;
  color: string;
  /** Cumulative amps per column, bottom to this layer's top. */
  top: Float32Array;
  /** This layer's own amps per column. */
  own: Float32Array;
}
interface LaneCache {
  sig: string;
  src: unknown[];
  layers: Layer[];
  volt: Float32Array | null;
  max: number;
}
const caches = new Map<string, LaneCache>();

/** Mean per pixel column, holding the last value across columns with no sample. */
function columnMeans(s: Series & { kind: 'number' }, log: LogEntry, t0: number, t1: number, w: number, mode: 'mean' | 'min'): Float32Array {
  const out = new Float32Array(w);
  const n = new Uint32Array(w);
  const [ia, ib] = visibleIndexRange(s.t, log.offset, t0, t1);
  const span = t1 - t0;
  if (mode === 'min') out.fill(Infinity);
  for (let i = ia; i <= ib && i < s.t.length; i++) {
    const v = s.v[i];
    if (!Number.isFinite(v)) continue;
    const px = Math.floor(((s.t[i] + log.offset - t0) / span) * w);
    if (px < 0 || px >= w) continue;
    if (mode === 'min') out[px] = Math.min(out[px], v);
    else out[px] += v;
    n[px]++;
  }
  // the value in force at the left edge, for the columns before the first sample
  let last = ia > 0 && ia - 1 < s.v.length && Number.isFinite(s.v[ia - 1]) ? s.v[ia - 1] : NaN;
  for (let px = 0; px < w; px++) {
    if (n[px]) {
      if (mode === 'mean') out[px] /= n[px];
      last = out[px];
    } else out[px] = last;
  }
  return out;
}

function laneData(log: LogEntry, groups: Group[], split: string | null, t0: number, t1: number, w: number): LaneCache | 'loading' {
  const motorSeries = groups.map((g) => g.motors.map((m) => client.peekSeries(log.id, m.series)));
  const totalKey = log.roles.totalCurrent;
  const voltKey = log.roles.batteryVoltage;
  const total = totalKey ? client.peekSeries(log.id, totalKey) : null;
  const volt = voltKey ? client.peekSeries(log.id, voltKey) : null;
  if (motorSeries.some((a) => a.some((s) => s === undefined)) || total === undefined || volt === undefined) return 'loading';
  const src = [...motorSeries.flat(), total, volt];
  const sig = `${t0}|${t1}|${w}|${split}|${groups.map((g) => `${g.key}:${g.color}:${g.motors.map((m) => m.key).join(',')}`).join(';')}`;
  const old = caches.get(log.id);
  if (old && old.sig === sig && old.src.length === src.length && old.src.every((s, i) => s === src[i])) return old;

  const layers: Layer[] = [];
  const acc = new Float32Array(w);
  const push = (group: string, label: string, color: string, own: Float32Array, motor?: string) => {
    for (let px = 0; px < w; px++) acc[px] += Number.isFinite(own[px]) ? Math.max(0, own[px]) : 0;
    layers.push({ group, motor, label, color, own, top: acc.slice() });
  };
  const profile = profileById(log.profileId);
  groups.forEach((g, gi) => {
    const parts = g.motors
      .map((m, mi) => ({ m, s: motorSeries[gi][mi] }))
      .filter((x): x is { m: Motor; s: Series & { kind: 'number' } } => !!x.s && x.s.kind === 'number')
      .map((x) => ({ m: x.m, v: columnMeans(x.s, log, t0, t1, w, 'mean') }));
    if (split === g.key && parts.length > 1) {
      parts.forEach((p, i) => push(g.key, motorName(p.m.key, profile), withAlpha(g.color, i % 2 ? 0.62 : 0.92), p.v, p.m.key));
    } else {
      const sum = new Float32Array(w);
      for (const p of parts) for (let px = 0; px < w; px++) sum[px] += Number.isFinite(p.v[px]) ? p.v[px] : 0;
      push(g.key, g.name, withAlpha(g.color, 0.88), sum);
    }
  });
  if (total && total.kind === 'number') {
    const tv = columnMeans(total, log, t0, t1, w, 'mean');
    const rest = new Float32Array(w);
    for (let px = 0; px < w; px++) rest[px] = Number.isFinite(tv[px]) ? Math.max(0, tv[px] - acc[px]) : 0;
    push('__unassigned', 'Not assigned', withAlpha(UNASSIGNED_COLOR, 0.7), rest);
  }
  let max = 0;
  for (let px = 0; px < w; px++) if (acc[px] > max) max = acc[px];
  const c: LaneCache = { sig, src, layers, volt: volt && volt.kind === 'number' ? columnMeans(volt, log, t0, t1, w, 'min') : null, max };
  caches.set(log.id, c);
  return c;
}

const LEFT = 44;
const RIGHT = 40;
const AXIS = 20;

/** Where the pointer is over the graph, for the hover readout (CSS pixels). */
let pointer: { x: number; y: number } | null = null;

function geometry(width: number, height: number, n: number) {
  const x0 = LEFT;
  const x1 = width - RIGHT;
  const laneH = (height - AXIS) / Math.max(1, n);
  return { x0, x1, laneH, w: Math.max(1, Math.floor(x1 - x0)) };
}

function draw(dc: DrawContext) {
  const { ctx, width, height } = dc;
  const pal = T();
  const logs = sessionStore.get().logs.filter((l) => l.visible);
  const time = timeStore.get();
  const [t0, t1] = time.view;
  const split = powerGraphStore.get().split;
  const threshold = sessionStore.get().brownoutThreshold;
  const { x0, x1, laneH, w } = geometry(width, height, logs.length);
  const xOf = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
  for (const id of [...caches.keys()]) if (!logs.some((l) => l.id === id)) caches.delete(id);
  const hoverT = time.hover;
  const hoverPx = hoverT !== null && hoverT >= t0 && hoverT <= t1 ? Math.min(w - 1, Math.max(0, Math.floor(((hoverT - t0) / (t1 - t0)) * w))) : -1;
  let readout: { lines: [string, string, string][]; x: number; y: number } | null = null;

  logs.forEach((log, li) => {
    const top = li * laneH + 6;
    const bottom = (li + 1) * laneH - 4;
    ctx.fillStyle = pal.plotBg;
    ctx.fillRect(x0, top, x1 - x0, bottom - top);
    // modes, as on every graph: auto hatched lightly
    const { groups } = powerGroups(log);
    ctx.font = '11px "Inter Variable", sans-serif';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    if (!groups.length && !log.roles.totalCurrent) {
      ctx.fillStyle = pal.fg2;
      ctx.fillText(`${log.name}: no motor current in this log`, x0 + 8, top + 8);
      return;
    }
    const data = laneData(log, groups, split, t0, t1, w);
    if (data === 'loading') {
      ctx.fillStyle = pal.fg2;
      ctx.fillText('Loading…', x0 + 8, top + 8);
      return;
    }
    const step = niceStep(Math.max(10, data.max), 3);
    const yMax = Math.max(10, step * Math.ceil(Math.max(1, data.max) / step));
    const yOf = (a: number) => bottom - (a / yMax) * (bottom - top);
    // grid and amps axis
    ctx.font = '10px ui-monospace, Menlo, monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let a = 0; a <= yMax + 1e-9; a += step) {
      const y = Math.round(yOf(a)) + 0.5;
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
      ctx.stroke();
      ctx.fillStyle = pal.fg2;
      ctx.fillText(`${formatTick(a)}`, x0 - 5, Math.min(bottom - 4, Math.max(top + 5, y)));
    }
    ctx.save();
    ctx.translate(10, (top + bottom) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillText('A', 0, 0);
    ctx.restore();
    // bands, top one first so the lower ones paint over it; a thin gap between bands
    for (let k = data.layers.length - 1; k >= 0; k--) {
      const L = data.layers[k];
      ctx.fillStyle = L.color;
      ctx.beginPath();
      ctx.moveTo(x0, bottom);
      for (let px = 0; px < w; px++) ctx.lineTo(x0 + px, yOf(L.top[px]));
      ctx.lineTo(x0 + w, bottom);
      ctx.closePath();
      ctx.fill();
    }
    if (!dc.potato) {
      ctx.strokeStyle = withAlpha(pal.plotBg.startsWith('#') ? pal.plotBg : '#000000', 0.55);
      ctx.lineWidth = 1;
      for (let k = 0; k < data.layers.length - 1; k++) {
        const L = data.layers[k];
        ctx.beginPath();
        for (let px = 0; px < w; px++) (px ? ctx.lineTo : ctx.moveTo).call(ctx, x0 + px, yOf(L.top[px]));
        ctx.stroke();
      }
    }
    // battery voltage on the right axis, with the brownout threshold
    if (data.volt) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const v of data.volt) if (Number.isFinite(v)) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
      const vLo = Math.floor(Math.min(Number.isFinite(lo) ? lo : threshold, threshold) - 0.5);
      const vHi = Math.ceil(Math.max(Number.isFinite(hi) ? hi : 13, 13));
      const vy = (v: number) => bottom - ((v - vLo) / (vHi - vLo)) * (bottom - top);
      ctx.strokeStyle = pal.err;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x0, Math.round(vy(threshold)) + 0.5);
      ctx.lineTo(x1, Math.round(vy(threshold)) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      let pen = false;
      for (let px = 0; px < w; px++) {
        const v = data.volt[px];
        if (!Number.isFinite(v)) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(x0 + px, vy(v));
        else ctx.moveTo(x0 + px, vy(v));
        pen = true;
      }
      ctx.stroke();
      ctx.font = '10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = pal.fg2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (let v = vLo; v <= vHi; v += vHi - vLo > 6 ? 2 : 1) ctx.fillText(`${v} V`, x1 + 5, Math.min(bottom - 4, Math.max(top + 5, vy(v))));
    }
    // brownouts
    ctx.strokeStyle = pal.err;
    ctx.lineWidth = 1;
    for (const b of log.power.brownouts) {
      const x = xOf(b.start + log.offset);
      if (x < x0 || x > x1) continue;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, top);
      ctx.lineTo(Math.round(x) + 0.5, bottom);
      ctx.stroke();
    }
    // lane label (only needed with several logs)
    if (logs.length > 1) {
      ctx.font = '600 11px "Inter Variable", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const label = log.name;
      ctx.fillStyle = pal.legendBg;
      ctx.fillRect(x0 + 4, top + 3, ctx.measureText(label).width + 20, 16);
      ctx.fillStyle = log.color;
      ctx.fillRect(x0 + 8, top + 7, 8, 8);
      ctx.fillStyle = pal.fg;
      fillTextMid(ctx, label, x0 + 20, top + 11);
    }
    // hover readout for the lane under the pointer (or the first lane)
    if (hoverPx >= 0 && !dc.potato && (pointer ? pointer.y >= top && pointer.y <= bottom : li === 0)) {
      const lines: [string, string, string][] = [];
      for (let k = data.layers.length - 1; k >= 0; k--) {
        const L = data.layers[k];
        const a = L.own[hoverPx];
        lines.push([L.color, L.label, Number.isFinite(a) ? `${a.toFixed(a >= 100 ? 0 : 1)} A` : '']);
      }
      lines.unshift(['', 'Total', `${data.layers.length ? data.layers[data.layers.length - 1].top[hoverPx].toFixed(1) : '0'} A`]);
      if (data.volt && Number.isFinite(data.volt[hoverPx])) lines.unshift(['', 'Battery', `${data.volt[hoverPx].toFixed(2)} V`]);
      readout = { lines, x: x0 + hoverPx, y: top + 4 };
    }
  });

  drawTimeAxis(ctx, x0, x1, height - AXIS, t0, t1, height - AXIS);
  const cur = time.hover ?? time.cursor;
  if (cur !== null && cur >= t0 && cur <= t1) drawCursor(ctx, xOf(cur), 0, height - AXIS, pal.cursor);

  if (readout) {
    const r = readout as { lines: [string, string, string][]; x: number; y: number };
    ctx.font = '11px "Inter Variable", sans-serif';
    const head = hoverT !== null ? formatTime(hoverT) : '';
    const wName = Math.max(ctx.measureText(head).width, ...r.lines.map((l) => ctx.measureText(l[1]).width));
    ctx.font = '11px ui-monospace, Menlo, monospace';
    const wVal = Math.max(...r.lines.map((l) => ctx.measureText(l[2]).width));
    const bw = 14 + wName + 12 + wVal + 10;
    const bh = 18 + r.lines.length * 15 + 4;
    let bx = r.x + 12;
    if (bx + bw > x1) bx = r.x - 12 - bw;
    const by = r.y;
    ctx.fillStyle = pal.legendBg;
    ctx.strokeStyle = pal.grid;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.fg2;
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.fillText(head, bx + 6, by + 4);
    r.lines.forEach(([color, name, val], i) => {
      const y = by + 20 + i * 15;
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(bx + 6, y + 2, 8, 8);
      }
      ctx.fillStyle = pal.fg;
      ctx.font = `${color ? '' : '600 '}11px "Inter Variable", sans-serif`;
      ctx.fillText(name, bx + 20, y);
      ctx.font = '11px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(val, bx + bw - 6, y);
      ctx.textAlign = 'left';
    });
  }
}

/** The band under a point: its group key, or null. */
function bandAt(x: number, y: number, width: number, height: number): string | null {
  const logs = sessionStore.get().logs.filter((l) => l.visible);
  const { x0, x1, laneH, w } = geometry(width, height, logs.length);
  if (x < x0 || x > x1) return null;
  const li = Math.floor(y / laneH);
  const log = logs[li];
  if (!log) return null;
  const c = caches.get(log.id);
  if (!c) return null;
  const top = li * laneH + 6;
  const bottom = (li + 1) * laneH - 4;
  const step = niceStep(Math.max(10, c.max), 3);
  const yMax = Math.max(10, step * Math.ceil(Math.max(1, c.max) / step));
  const px = Math.min(w - 1, Math.max(0, Math.floor(x - x0)));
  const amps = ((bottom - y) / (bottom - top)) * yMax;
  for (const L of c.layers) if (amps <= L.top[px]) return L.group === '__unassigned' ? null : L.group;
  return null;
}

/** The names above the graph: each subsystem (click to split it into its motors), Not assigned, voltage. */
function Legend() {
  const logs = useStore(sessionStore, (s) => s.logs.filter((l) => l.visible));
  useStore(profileStore, (s) => s.profiles);
  const split = useStore(powerGraphStore, (s) => s.split);
  const seen = new Map<string, { name: string; color: string; motors: number }>();
  let guessed = false;
  for (const l of logs) {
    const g = powerGroups(l);
    guessed ||= g.guessed;
    for (const x of g.groups) if (!seen.has(x.key)) seen.set(x.key, { name: x.name, color: x.color, motors: x.motors.length });
  }
  const anyTotal = logs.some((l) => l.roles.totalCurrent);
  const anyVolt = logs.some((l) => l.roles.batteryVoltage);
  return (
    <div className="pg-legend" data-testid="power-graph-legend">
      <span className="pg-title">Current by subsystem</span>
      {[...seen.entries()].map(([key, g]) => (
        <button
          key={key}
          className={`pg-chip${split === key ? ' on' : ''}`}
          disabled={g.motors < 2}
          onClick={() => powerGraphStore.set({ split: split === key ? null : key })}
          title={g.motors < 2 ? `${g.name}: one motor` : split === key ? `Join ${g.name}'s motors again` : `Split ${g.name} into its ${g.motors} motors`}
          data-testid="power-graph-chip"
        >
          <i style={{ background: g.color }} />
          {g.name}
          {g.motors > 1 && <span className="pg-n">{g.motors}</span>}
        </button>
      ))}
      {anyTotal && (
        <span className="pg-chip static">
          <i style={{ background: UNASSIGNED_COLOR }} />
          Not assigned
        </span>
      )}
      {anyVolt && (
        <span className="pg-chip static">
          <i className="pg-line" />
          Battery voltage
        </span>
      )}
      {guessed && (
        <span className="pg-guess">
          Grouped by folder.{' '}
          <span className="link" onClick={() => uiStore.set({ subsystemsFor: profileById(logs[0]?.profileId).id })}>
            Set up subsystems
          </span>{' '}
          to change the groups.
        </span>
      )}
    </div>
  );
}

export function PowerGraph() {
  const drawCb = useCallback((dc: DrawContext) => draw(dc), []);
  const ref = useCanvas(drawCb, [timeStore, sessionStore, profileStore, powerGraphStore], []);
  const down = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const pos = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
    };
    const onMove = (e: PointerEvent) => {
      const p = pos(e);
      pointer = { x: p.x, y: p.y };
      const [t0, t1] = timeStore.get().view;
      const { x0, x1 } = geometry(p.w, p.h, 1);
      if (p.x < x0 || p.x > x1) return setHover(null);
      setHover(t0 + ((p.x - x0) / (x1 - x0)) * (t1 - t0));
      el.style.cursor = bandAt(p.x, p.y, p.w, p.h) ? 'pointer' : 'default';
    };
    const onLeave = () => {
      pointer = null;
      setHover(null);
    };
    const onDown = (e: PointerEvent) => {
      const p = pos(e);
      down.current = { x: p.x, y: p.y };
    };
    const onUp = (e: PointerEvent) => {
      const p = pos(e);
      const d = down.current;
      down.current = null;
      if (!d || Math.abs(d.x - p.x) > 4 || Math.abs(d.y - p.y) > 4) return;
      const key = bandAt(p.x, p.y, p.w, p.h);
      const split = powerGraphStore.get().split;
      // clicking a band splits its subsystem into motors; clicking a motor of the split one joins them again
      if (key) powerGraphStore.set({ split: split === key ? null : key });
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, [ref.current]);
  return (
    <div className="panel power-graph" data-testid="power-graph">
      <Legend />
      <div className="canvas-host">
        <canvas ref={ref} />
      </div>
    </div>
  );
}

/** Whether the Power view can draw current by subsystem for these logs (motor currents or a total). */
export function canStackPower(logs: LogEntry[]): boolean {
  return logs.some((l) => powerGroups(l).groups.some((g) => g.motors.length > 0));
}
