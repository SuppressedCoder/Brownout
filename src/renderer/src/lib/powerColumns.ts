/**
 * Current by mechanism, column by column, for the page "Was power OK?": which
 * mechanisms a log's current is drawn in, and how much each drew in every
 * pixel column of a chart.
 *
 * Per pixel column each motor's samples are averaged (a value holds across
 * columns with no sample), so a band never turns into a forest of spikes.
 * Voltage takes each column's lowest value, so dips stay visible.
 */
import type { LogEntry } from '../state/session';
import { profileById } from '../state/profiles';
import { createStore } from '../state/store';
import { suggestSubsystems } from '@core/analyzers/subsystems';
import { visibleIndexRange } from '@core/decimate';
import { client } from '../worker/client';
import type { Series } from '@core/log';

/** Which mechanism is split into its motors (by lowercase name, so it holds across logs). */
export const powerSplitStore = createStore<{ split: string | null }>({ split: null });

export interface Motor {
  /** The profile's key for the motor (field key or ch:n). */
  key: string;
  /** The series to read. */
  series: string;
}
export interface Group {
  key: string;
  name: string;
  motors: Motor[];
}

/** The mechanisms a log is drawn in: its profile's subsystems, else its motor currents grouped by folder. */
export function powerGroups(log: LogEntry): { groups: Group[]; guessed: boolean } {
  const profile = profileById(log.profileId);
  const pdh = log.roles.pdhChannelCurrents;
  if (profile.subsystems.length)
    return {
      guessed: false,
      groups: profile.subsystems.map((s) => ({
        key: s.name.toLowerCase(),
        name: s.name,
        motors: [...(pdh ? s.channels.map((c) => ({ key: `ch:${c}`, series: `${pdh}/${c}` })) : []), ...s.fields.map((k) => ({ key: k, series: k }))],
      })),
    };
  return {
    guessed: true,
    groups: suggestSubsystems(log.fields).map((d) => ({
      key: d.name.toLowerCase(),
      name: d.name,
      motors: d.fields.map((k) => ({ key: k, series: k })),
    })),
  };
}

/** Mean per pixel column, holding the last value across columns with no sample. */
export function columnMeans(s: Series & { kind: 'number' }, log: LogEntry, t0: number, t1: number, w: number, mode: 'mean' | 'min'): Float32Array {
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
  let last = s.t.length && s.t[ia] + log.offset <= t0 && Number.isFinite(s.v[ia]) ? s.v[ia] : NaN;
  for (let px = 0; px < w; px++) {
    if (n[px]) {
      if (mode === 'mean') out[px] /= n[px];
      last = out[px];
    } else out[px] = last;
  }
  return out;
}

/** One mechanism's current per pixel column, and each of its motors'. */
export interface MechanismColumns {
  key: string;
  name: string;
  own: Float32Array;
  motors: { key: string; own: Float32Array }[];
}
export interface PowerColumns {
  mechanisms: MechanismColumns[];
  /** Measured total minus every motor listed; null when the total is not logged. */
  rest: Float32Array | null;
  /** The robot's current per column: the measured total, else the sum of the motors. */
  total: Float32Array;
}

const caches = new Map<string, { sig: string; src: unknown[]; value: PowerColumns }>();

/** Null while its series are on their way. */
export function powerColumns(log: LogEntry, t0: number, t1: number, w: number): PowerColumns | null {
  const { groups } = powerGroups(log);
  const series = groups.map((g) => g.motors.map((m) => client.peekSeries(log.id, m.series)));
  const total = log.roles.totalCurrent ? client.peekSeries(log.id, log.roles.totalCurrent) : null;
  if (series.some((a) => a.some((s) => s === undefined)) || total === undefined) return null;
  const src = [...series.flat(), total];
  const sig = `${t0}|${t1}|${w}|${log.offset}|${groups.map((g) => `${g.key}:${g.motors.map((m) => m.key).join(',')}`).join(';')}`;
  const old = caches.get(log.id);
  if (old && old.sig === sig && old.src.length === src.length && old.src.every((s, i) => s === src[i])) return old.value;

  const sum = new Float32Array(w);
  const mechanisms = groups.map((g, gi): MechanismColumns => {
    const own = new Float32Array(w);
    const motors = g.motors.flatMap((m, mi) => {
      const s = series[gi][mi];
      if (!s || s.kind !== 'number') return [];
      const v = columnMeans(s, log, t0, t1, w, 'mean');
      for (let px = 0; px < w; px++) v[px] = Number.isFinite(v[px]) ? Math.max(0, v[px]) : 0;
      for (let px = 0; px < w; px++) own[px] += v[px];
      return [{ key: m.key, own: v }];
    });
    for (let px = 0; px < w; px++) sum[px] += own[px];
    return { key: g.key, name: g.name, own, motors };
  });
  let rest: Float32Array | null = null;
  let all = sum;
  if (total && total.kind === 'number') {
    const tv = columnMeans(total, log, t0, t1, w, 'mean');
    rest = new Float32Array(w);
    all = new Float32Array(w);
    for (let px = 0; px < w; px++) {
      rest[px] = Number.isFinite(tv[px]) ? Math.max(0, tv[px] - sum[px]) : 0;
      all[px] = sum[px] + rest[px];
    }
  }
  const value = { mechanisms: mechanisms.filter((m) => m.motors.length), rest, total: all };
  if (caches.size > 12) caches.clear();
  caches.set(log.id, { sig, src, value });
  return value;
}
