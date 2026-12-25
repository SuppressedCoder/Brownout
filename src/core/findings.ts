/**
 * What stands out in the open matches, as answers instead of raw events: the
 * short list on "What happened?", the badges on the timeline, the headline of
 * a page and the side-by-side table. Everything here is measured from the
 * log; a finding never says more than the data can support, and a log that
 * lacks a field simply has no finding (or table value) from it.
 *
 * Times are raw log seconds, like everywhere in core. Text that names a time
 * uses the aligned one (raw + offset), which is what the timeline shows.
 */
import { formatClock } from './alignment';
import type { FieldInfo } from './log';
import type { PointEvent } from './analyzers/events';
import type { PowerReport } from './analyzers/power';
import type { PathSegment } from './analyzers/paths';
import { UNASSIGNED, type SubsystemReport } from './analyzers/subsystems';
import type { CameraSummary } from './vision';

/** What the findings read from a log (an open log has all of it). */
export interface FindingLog {
  id: string;
  name: string;
  offset: number;
  events: PointEvent[];
  power: PowerReport;
  /** Current by mechanism: the robot profile's, or a guess from the field names. */
  mechanisms?: SubsystemReport | null;
  cameras?: CameraSummary[];
  pathSegments?: PathSegment[];
}

export type FindingKind = 'brownout' | 'position' | 'camera' | 'restart' | 'disconnect' | 'error';

/** The measurement that shows a finding, drawn as a small chart. */
export type Evidence =
  | { kind: 'voltage'; label: string }
  /** How far one camera's estimate was from the robot, by camera name. */
  | { kind: 'cameraError'; camera: string; label: string }
  /** When one camera had a tag in view. */
  | { kind: 'cameraTags'; camera: string; label: string };

export interface MatchFinding {
  logId: string;
  kind: FindingKind;
  /** The worst (or only) time it happened, raw seconds. */
  t: number;
  end: number;
  /** How often it happened in this log. */
  count: number;
  /** red: the robot lost power or restarted. amber: something to check. */
  tone: 'err' | 'warn';
  title: string;
  detail: string;
  evidence?: Evidence;
}

const meters = (m: number) => `${m.toFixed(2)} m`;
const times = (n: number) => (n === 2 ? 'twice' : `${n} times`);
const seconds = (s: number) => `${s < 1 ? s.toFixed(1) : s.toFixed(0)} s`;

/** Names compare without case, spaces and punctuation: "Camera0" is "Camera 0". */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The mechanism that drew the most when the voltage was lowest in a brownout. */
export function biggestDraw(log: FindingLog, start: number): { id: string; name: string; amps: number; total?: number } | null {
  const b = log.mechanisms?.brownouts.find((x) => Math.abs(x.start - start) < 1e-3);
  const top = b?.atDip.find((d) => d.id !== UNASSIGNED);
  if (!b || !top) return null;
  // "Not assigned" drew more: naming the runner-up would blame the wrong thing
  if (b.atDip[0] !== top) return null;
  const name = log.mechanisms!.stats.find((s) => s.id === top.id)?.name;
  return name ? { id: top.id, name, amps: top.amps, total: b.totalAtDip } : null;
}

function brownoutFinding(log: FindingLog): MatchFinding | null {
  const list = log.power.brownouts;
  if (!list.length) return null;
  // the deepest one stands for all of them
  const depth = (b: { start: number }) => log.mechanisms?.brownouts.find((x) => Math.abs(x.start - b.start) < 1e-3)?.minVoltage;
  let worst = list[0];
  for (const b of list) if ((depth(b) ?? Infinity) < (depth(worst) ?? Infinity)) worst = b;
  const inWorst = log.power.minVoltageT !== undefined && log.power.minVoltageT >= worst.start - 0.05 && log.power.minVoltageT <= worst.end + 0.05;
  const volts = depth(worst) ?? (inWorst ? log.power.minVoltage : undefined);
  const top = biggestDraw(log, worst.start);
  return {
    logId: log.id,
    kind: 'brownout',
    t: worst.start,
    end: worst.end,
    count: list.length,
    tone: 'err',
    title: list.length > 1 ? `${list.length} brownouts` : 'Brownout',
    detail: top ? `${top.name} ${top.amps.toFixed(0)}${top.total ? ` of ${top.total.toFixed(0)}` : ''} A` : seconds(worst.end - worst.start),
    evidence: log.power.voltageKey ? { kind: 'voltage', label: volts !== undefined ? `${volts.toFixed(1)} V` : '' } : undefined,
  };
}

/** Position jumps and cameras that disagreed with the robot. A camera that was off when the position jumped is the jump's detail, not a second row. */
function positionFindings(log: FindingLog): MatchFinding[] {
  const out: MatchFinding[] = [];
  const all = log.events.filter((e) => e.kind === 'vision' && e.finding).map((e) => e.finding!);
  const jumps = all.filter((f) => f.kind === 'jump').sort((a, b) => b.size - a.size);
  const off = all.filter((f) => f.kind === 'disagree').sort((a, b) => b.size - a.size);
  const explained = new Set<string>();
  if (jumps.length) {
    const j = jumps[0];
    const cam = off.find((f) => f.start <= j.end + 1.5 && f.end >= j.start - 1.5);
    if (cam?.camera) explained.add(cam.camera);
    out.push({
      logId: log.id,
      kind: 'position',
      t: j.start,
      end: j.end,
      count: jumps.length,
      tone: 'warn',
      title: jumps.length > 1 ? `Position jumped ${times(jumps.length)}` : `Position jumped ${meters(j.size)}`,
      detail: cam ? `${cam.camera} off ${meters(cam.size)}` : jumps.length > 1 ? `Farthest ${meters(j.size)}` : (j.during[0] ?? ''),
      evidence: cam?.camera ? { kind: 'cameraError', camera: cam.camera, label: `${meters(cam.size)} off` } : undefined,
    });
  }
  for (const camera of new Set(off.map((f) => f.camera ?? ''))) {
    if (explained.has(camera)) continue;
    const list = off.filter((f) => (f.camera ?? '') === camera);
    const w = list[0];
    out.push({
      logId: log.id,
      kind: 'position',
      t: w.start,
      end: w.end,
      count: list.length,
      tone: 'warn',
      title: `${camera || 'A camera'} off ${meters(w.size)}`,
      detail: list.length > 1 ? times(list.length) : seconds(w.end - w.start),
      evidence: camera ? { kind: 'cameraError', camera, label: `${meters(w.size)} off` } : undefined,
    });
  }
  return out;
}

/** "[Alert] Vision: Camera0 disconnected" and 'Error: Camera "Camera0" disconnected' as the plain message. */
const clean = (text: string) =>
  text
    .replace(/^\[Alert\]\s*/i, '')
    .replace(/^\s*(error|warning)\s*:\s*/i, '')
    .trim();

/** Errors, alerts, restarts and lost connections, each message once per log. */
function messageFindings(log: FindingLog): MatchFinding[] {
  const groups = new Map<string, MatchFinding>();
  const seen: { t: number; words: string }[] = [];
  const cameras = log.cameras ?? [];
  // alerts first: an alert is the shorter wording of the error line printed with it
  const events = log.events
    .filter((e) => e.kind === 'error' || e.kind === 'alert' || e.kind === 'reboot' || e.kind === 'disconnect')
    .sort((a, b) => Number(b.kind === 'alert') - Number(a.kind === 'alert') || a.t - b.t);
  for (const e of events) {
    let title = clean(e.text);
    const words = plain(title);
    const cam = cameras.find((c) => words.includes(plain(c.name)));
    const core = cam ? words.replace(/^camera(?=camera)/, '') : words;
    // the same thing said twice at once (an alert and the line it prints)
    if (seen.some((s) => Math.abs(s.t - e.t) < 0.5 && (s.words.includes(core) || core.includes(s.words)))) continue;
    seen.push({ t: e.t, words: core });
    let detail = '';
    let evidence: Evidence | undefined;
    if (cam && /disconnect|lost|offline/i.test(title)) {
      title = `${cam.name} disconnected`;
      const blind = cam.blind.find((b) => b.end > e.t - 0.5 && b.start < e.t + 2);
      if (blind) {
        detail = `No tags for ${seconds(blind.end - Math.max(blind.start, e.t - 0.5))}`;
        evidence = { kind: 'cameraTags', camera: cam.name, label: 'no tags' };
      }
    }
    if (e.kind === 'reboot') title = 'Robot code restarted';
    const key = `${e.kind === 'reboot' ? 'reboot' : 'message'}\u0000${plain(title).replace(/\d+/g, '#')}`;
    const g = groups.get(key);
    if (g) {
      g.count++;
      g.detail = times(g.count);
      continue;
    }
    groups.set(key, {
      logId: log.id,
      kind: cam ? 'camera' : e.kind === 'reboot' ? 'restart' : e.kind === 'disconnect' ? 'disconnect' : 'error',
      t: e.t,
      end: e.t,
      count: 1,
      tone: e.kind === 'reboot' ? 'err' : 'warn',
      title,
      detail,
      evidence,
    });
  }
  return [...groups.values()];
}

/** What stands out across the logs: power losses first, then by time. */
export function findFindings(logs: FindingLog[]): MatchFinding[] {
  const out = logs.flatMap((l) => {
    const b = brownoutFinding(l);
    return [...(b ? [b] : []), ...positionFindings(l), ...messageFindings(l)].map((f) => ({ f, at: f.t + l.offset }));
  });
  const rank = (f: MatchFinding) => (f.kind === 'brownout' ? 0 : f.tone === 'err' ? 1 : 2);
  return out.sort((a, b) => rank(a.f) - rank(b.f) || a.at - b.at).map((x) => x.f);
}

/** Slow loops, each a moment. They are routine, so they are counted, not listed. */
export function slowLoops(log: FindingLog): PointEvent[] {
  return log.events.filter((e) => e.kind === 'overrun');
}

const list = (names: string[]) => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const possessive = (name: string) => `${name}\u2019s`;

/** The page's title: the most important finding as a sentence. `missing` names what the logs lack for that claim. */
export function headline(logs: FindingLog[], findings: MatchFinding[]): { text: string; missing: string } {
  const by = new Map(logs.map((l) => [l.id, l]));
  const blind = logs.filter((l) => !l.power.voltageKey && !l.power.brownoutKey).map((l) => l.name);
  const missing = blind.length ? `${list(blind)} logged no battery voltage or brownout flag, so brownouts there are unknown.` : '';
  const f = findings[0];
  if (!f) return { text: 'Nothing stands out', missing };
  const log = by.get(f.logId)!;
  if (f.kind === 'brownout') {
    const all = findings.filter((x) => x.kind === 'brownout');
    if (all.length > 1) return { text: `${list(all.map((x) => by.get(x.logId)!.name))} browned out`, missing };
    return { text: `${log.name} browned out ${f.count > 1 ? times(f.count) : `at ${formatClock(f.t + log.offset)}`}`, missing };
  }
  const at = `at ${formatClock(f.t + log.offset)}`;
  if (f.kind === 'restart') return { text: `${possessive(log.name)} robot code restarted ${f.count > 1 ? times(f.count) : at}`, missing };
  if (f.kind === 'position' && /^Position/.test(f.title))
    return { text: `${possessive(log.name)} position jumped ${f.count > 1 ? times(f.count) : at}`, missing };
  if (f.kind === 'position' || f.kind === 'camera')
    return { text: `${possessive(log.name)} ${f.title.replace(/^./, (c) => (/^Camera/.test(f.title) ? c.toLowerCase() : c))}`, missing };
  return { text: findings.length === 1 ? `One thing to check in ${log.name}` : `${findings.length} things to check`, missing };
}

/** A mechanism's name inside a sentence: "Elevator" reads "elevator", but "LeftArm" and "CANdle" stay as they are. */
export const inSentence = (name: string) => (/^[A-Z][a-z]+( [a-z]+)*$/.test(name) ? name.toLowerCase() : name);

/** Below this the robot was close to browning out (V). The same limit the power report calls a dip. */
const CLOSE_VOLTS = 8.5;

/**
 * The answer to "Was power OK?", and the match it is about: the picked one, else the one that
 * browned out the deepest, else the one whose battery fell the lowest.
 */
export function powerAnswer(logs: FindingLog[], picked?: string | null): { logId: string; text: string; info: string } | null {
  if (!logs.length) return null;
  const low = (l: FindingLog) => l.power.minVoltage ?? Infinity;
  const first = (list: FindingLog[]) => [...list].sort((a, b) => low(a) - low(b))[0];
  const log = logs.find((l) => l.id === picked) ?? first(logs.filter((l) => l.power.brownouts.length)) ?? first(logs);
  const p = log.power;
  const say = (text: string, info = '') => ({ logId: log.id, text, info });
  const f = brownoutFinding(log);
  if (f) {
    const top = biggestDraw(log, f.t);
    return say(
      top
        ? `No, ${possessive(log.name)} ${inSentence(top.name)} drew ${top.amps.toFixed(0)} A`
        : `No, ${log.name} browned out ${f.count > 1 ? times(f.count) : `at ${formatClock(f.t + log.offset)}`}`,
    );
  }
  if (!p.voltageKey && !p.brownoutKey)
    return say(`${log.name} has no battery voltage`, 'A brownout can\u2019t be confirmed or ruled out without battery voltage or a brownout flag.');
  if (p.minVoltage === undefined)
    return say(`Yes, ${log.name} never browned out`, 'From the brownout flag. This log has no battery voltage, so how close it came is unknown.');
  if (p.minVoltage < CLOSE_VOLTS) return say(`Close, ${possessive(log.name)} battery fell to ${p.minVoltage.toFixed(1)} V`);
  const blind = logs.filter((l) => !l.power.voltageKey && !l.power.brownoutKey).map((l) => l.name);
  return say(
    `Yes, the battery never went below ${(Math.floor(p.minVoltage * 10) / 10).toFixed(1)} V`,
    !picked && blind.length ? `${list(blind)} logged no battery voltage, so brownouts there are unknown.` : '',
  );
}

export interface CompareRow {
  id: string;
  label: string;
  unit: string;
  digits: number;
  /** Which end is the bad one. */
  worst: 'low' | 'high';
  /** One per log; undefined when that log does not have it. */
  values: (number | undefined)[];
  /** When each value happened (raw seconds), when it is one moment. */
  at: (number | undefined)[];
  /** The log whose value is clearly apart from the others on the bad side, or -1. */
  apart: number;
}

/**
 * The index of the value that is clearly worse than the rest, or -1. "Clearly" is a gap to the
 * next one of at least a tenth of the typical value and one and a half times the spread of the
 * others, so ordinary match-to-match differences are not pointed at.
 */
export function clearlyWorse(values: (number | undefined)[], worst: 'low' | 'high'): number {
  const known = values.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v !== undefined && Number.isFinite(x.v));
  if (known.length < 2) return -1;
  known.sort((a, b) => (worst === 'low' ? a.v - b.v : b.v - a.v));
  const [w, ...rest] = known;
  const gap = Math.abs(w.v - rest[0].v);
  const spread = Math.abs(rest[0].v - rest[rest.length - 1].v);
  const typical = Math.abs(rest[Math.floor(rest.length / 2)].v);
  return gap >= Math.max(typical * (known.length === 2 ? 0.25 : 0.1), spread * 1.5, 1e-9) ? w.i : -1;
}

/** The same few numbers for every log. A row nobody logged is left out. */
export function sideBySide(logs: FindingLog[]): CompareRow[] {
  const rows: CompareRow[] = [];
  const add = (
    id: string,
    label: string,
    unit: string,
    digits: number,
    worst: 'low' | 'high',
    get: (l: FindingLog) => { v?: number; t?: number } | undefined,
  ) => {
    const got = logs.map(get);
    const values = got.map((g) => (g?.v !== undefined && Number.isFinite(g.v) ? g.v : undefined));
    if (values.every((v) => v === undefined)) return;
    rows.push({
      id,
      label,
      unit,
      digits,
      worst,
      values,
      at: got.map((g, i) => (values[i] === undefined ? undefined : g?.t)),
      apart: clearlyWorse(values, worst),
    });
  };
  add('voltage', 'Lowest battery', 'V', 1, 'low', (l) => ({ v: l.power.minVoltage, t: l.power.minVoltageT }));
  add('current', 'Highest total current', 'A', 0, 'high', (l) => ({ v: l.power.peakCurrent, t: l.power.peakCurrentT }));

  const mech = mostDifferentMechanism(logs);
  if (mech)
    add('mechanism', `Highest ${inSentence(mech)} current`, 'A', 0, 'high', (l) => {
      const s = l.mechanisms?.stats.find((x) => x.name.toLowerCase() === mech.toLowerCase());
      return s && { v: s.peakCurrent, t: s.peakT };
    });
  add('path', 'Farthest off the auto path', 'cm', 0, 'high', (l) => {
    const e = (l.pathSegments ?? []).map((p) => p.maxPosError).filter((x): x is number => x !== undefined);
    return e.length ? { v: Math.max(...e) * 100 } : undefined;
  });
  const cams = [...new Set(logs.flatMap((l) => (l.cameras ?? []).filter((c) => c.maxError !== undefined).map((c) => c.name)))];
  const camMax = (name: string) => Math.max(...logs.map((l) => l.cameras?.find((c) => c.name === name)?.maxError ?? 0));
  const cam = cams.sort((a, b) => camMax(b) - camMax(a))[0];
  if (cam) add('camera', `${cam}, farthest from the robot`, 'm', 2, 'high', (l) => ({ v: l.cameras?.find((c) => c.name === cam)?.maxError }));
  add('energy', 'Energy used', 'Wh', 1, 'high', (l) => ({ v: l.power.energyWh }));
  return rows;
}

/** The mechanism whose highest current differs the most between the logs (with one log: the one that drew the most). */
export function mostDifferentMechanism(logs: FindingLog[]): string | null {
  let best: { name: string; score: number } | null = null;
  const names = new Map<string, string>();
  for (const l of logs)
    for (const s of l.mechanisms?.hasData ? l.mechanisms.stats : []) names.set(s.name.toLowerCase(), names.get(s.name.toLowerCase()) ?? s.name);
  for (const [key, name] of names) {
    const v = logs.map((l) => l.mechanisms?.stats.find((s) => s.name.toLowerCase() === key)?.peakCurrent).filter((x): x is number => x !== undefined);
    if (!v.length) continue;
    const score = v.length > 1 ? Math.max(...v) - Math.min(...v) : v[0];
    if (!best || score > best.score) best = { name, score };
  }
  return best?.name ?? null;
}

/** Where a mechanism was and where it was told to be: the logged measurement and setpoint of its position or speed. */
export function mechanismFields(fields: FieldInfo[], name: string): { target: FieldInfo; actual: FieldInfo } | null {
  const own = plain(name);
  const mine = fields.filter(
    (f) =>
      f.kind === 'number' &&
      !f.generated &&
      !f.hidden &&
      f.key
        .split('/')
        .slice(0, -1)
        .some((s) => plain(s) === own),
  );
  const TARGET = /(setpoint|goal|target|desired|reference)/i;
  const MEASURE = ['position', 'height', 'angle', 'velocity', 'speed', 'rpm'];
  for (const target of mine.filter((f) => TARGET.test(f.key.split('/').pop()!))) {
    const dir = target.key.slice(0, target.key.lastIndexOf('/') + 1);
    // the same unit: "SetpointMeters" goes with "PositionMeters", not with "VelocityMetersPerSecond"
    const measured = mine.filter((f) => f.key.startsWith(dir) && !TARGET.test(f.key.split('/').pop()!) && f.unit === target.unit);
    for (const word of MEASURE) {
      const actual = measured.find((f) => f.key.split('/').pop()!.toLowerCase().includes(word));
      if (actual) return { target, actual };
    }
  }
  return null;
}
