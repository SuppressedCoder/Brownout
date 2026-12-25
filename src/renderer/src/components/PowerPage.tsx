/**
 * "Was power OK?": the title is the answer. Left, the battery voltage and
 * the current by mechanism of one match, around the brownout or over the
 * whole match. Right, who drew the current at that moment, whether that
 * mechanism had been told to move, and the same numbers for the other
 * matches. "Every number" is the full power report (panels/PowerPanel.tsx).
 *
 * The match is the one picked in the left column, else the worst one.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatClock } from '@core/alignment';
import { mechanismFields, mostDifferentMechanism, powerAnswer } from '@core/findings';
import { batteryRating } from '@core/analyzers/subsystems';
import { detectCommandSources } from '@core/commands';
import { indexAtOrBefore, type Series } from '@core/log';
import { sessionStore, focusedLog, type LogEntry } from '../state/session';
import { panelStore, ensurePanel, VIEW_PANEL_PREFIX } from '../state/panels';
import { profileStore, profileById } from '../state/profiles';
import { settingsStore } from '../state/settings';
import { timeStore, timeBounds, setHover, gotoTime } from '../state/time';
import { createStore, useStore } from '../state/store';
import { uiStore } from '../state/ui';
import { useCanvas, type DrawContext } from '../lib/useCanvas';
import { useSeriesTick } from '../lib/useSeries';
import { drawCursor, fillTextMid, formatTick, niceStep, timeTicks } from '../lib/draw';
import { T, mechanismShades } from '../lib/theme';
import { withAlpha } from '../lib/colors';
import { client } from '../worker/client';
import { asFindingLog } from '../lib/matchFindings';
import { mechanismsOf } from '../lib/power';
import { columnMeans, powerColumns, powerGroups, powerSplitStore } from '../lib/powerColumns';
import { motorName, motorSource } from '../panels/PowerMotors';
import { showView } from '../lib/actions';
import { StandalonePanel } from './Grid';
import { GuideLink } from './Guide';
import { Icon } from './Icon';
import { Btn, Info, KV, LogTag, Page, SectionHead, Switch, TimeButton } from './PageParts';

const REPORT = `${VIEW_PANEL_PREFIX}power`;
/** Summary or every number; kept while the app runs, so leaving the page and coming back shows the same. */
export const powerPageStore = createStore<{ mode: 'summary' | 'all' }>({ mode: 'summary' });

/** A stretch worth zooming in on: a brownout, or the lowest point when there was none. Raw seconds. */
interface Moment {
  t: number;
  end: number;
  /** When the voltage was lowest. */
  low: number;
  volts?: number;
  brownout: boolean;
}

function momentsOf(log: LogEntry): Moment[] {
  const mech = mechanismsOf(log)?.brownouts ?? [];
  const list = log.power.brownouts.map((b): Moment => {
    const m = mech.find((x) => Math.abs(x.start - b.start) < 1e-3);
    return { t: b.start, end: b.end, low: m?.minT ?? b.start, volts: m?.minVoltage, brownout: true };
  });
  if (list.length > 4) {
    // the four deepest, in match order
    const keep = new Set([...list].sort((a, b) => (a.volts ?? 99) - (b.volts ?? 99)).slice(0, 4));
    return list.filter((m) => keep.has(m));
  }
  if (list.length) return list;
  const t = log.power.minVoltageT ?? log.power.peakCurrentT;
  return t === undefined ? [] : [{ t, end: t, low: t, volts: log.power.minVoltage, brownout: false }];
}

const valueAt = (s: Series | null | undefined, t: number): unknown => {
  if (!s) return undefined;
  const i = indexAtOrBefore(s.t, t);
  return i < 0 ? undefined : s.v[i];
};
const numberAt = (log: LogEntry, key: string, t: number): number | undefined => {
  const v = valueAt(client.peekSeries(log.id, key), t);
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
};

interface MechDraw {
  key: string;
  name: string;
  amps: number;
  motors: { key: string; amps: number }[];
}
/** What each mechanism drew at one moment, largest first, and what was measured but belongs to none. */
function drawsAt(log: LogEntry, t: number): { mechanisms: MechDraw[]; rest: number | null } {
  const mechanisms = powerGroups(log)
    .groups.map((g) => {
      const motors = g.motors.map((m) => ({ key: m.key, amps: Math.max(0, numberAt(log, m.series, t) ?? 0) })).sort((a, b) => b.amps - a.amps);
      return { key: g.key, name: g.name, amps: motors.reduce((a, m) => a + m.amps, 0), motors };
    })
    .filter((m) => m.motors.length)
    .sort((a, b) => b.amps - a.amps);
  const total = log.roles.totalCurrent ? numberAt(log, log.roles.totalCurrent, t) : undefined;
  return { mechanisms, rest: total === undefined ? null : Math.max(0, total - mechanisms.reduce((a, m) => a + m.amps, 0)) };
}

/** The mechanisms with a shade of their own; the others are "Everything else". */
const NAMED = 3;

export function PowerPage() {
  const all = useStore(sessionStore, (s) => s.logs);
  useStore(sessionStore, (s) => s.focusLog);
  useStore(profileStore, (s) => s.profiles);
  useStore(settingsStore, (s) => s.theme);
  const mode = useStore(powerPageStore, (s) => s.mode);
  const report = useStore(panelStore, (s) => !!s.panels[REPORT]);
  const logs = all.filter((l) => l.visible);
  const answer = powerAnswer(logs.map(asFindingLog), focusedLog()?.id);
  const log = logs.find((l) => l.id === answer?.logId);
  useEffect(() => {
    ensurePanel(REPORT, 'power');
  }, []);
  if (!log || !answer)
    return (
      <Page title="Every match is hidden" testId="power-view">
        {null}
      </Page>
    );
  const reading = log.subsystems === undefined && log.guessedMechanisms === undefined;
  const moment = momentsOf(log)[0];
  return (
    <Page
      title={reading ? 'Reading the logs…' : answer.text}
      info={answer.info || undefined}
      testId="power-view"
      actions={
        <>
          {mode === 'summary' && moment && (
            <Btn
              icon="play"
              onClick={() => {
                gotoTime(moment.t + log.offset);
                showView('video');
              }}
              testId="see-robot"
            >
              {`See the robot at ${formatClock(moment.t + log.offset)}`}
            </Btn>
          )}
          <Btn
            icon="gear"
            onClick={() => uiStore.set({ subsystemsFor: profileById(log.profileId).id })}
            title="Say which motors make which mechanism"
            testId="mechanisms-btn"
          >
            Mechanisms
          </Btn>
          <Switch
            value={mode}
            onChange={(m) => powerPageStore.set({ mode: m })}
            options={[
              ['summary', 'Summary'],
              ['all', 'Every number'],
            ]}
            label="How much to show"
            testId="power-mode"
          />
        </>
      }
    >
      {mode === 'all' ? <div className="power-all">{report && <StandalonePanel id={REPORT} />}</div> : <Summary key={log.id} log={log} logs={logs} />}
    </Page>
  );
}

function Summary({ log, logs }: { log: LogEntry; logs: LogEntry[] }) {
  useSeriesTick();
  useStore(sessionStore, (s) => s.wholeLog);
  const moments = momentsOf(log);
  // the brownout the cursor is at, else the first
  const [pick, setPick] = useState<number | 'whole' | null>(null);
  const start = useMemo(() => {
    const c = timeStore.get().cursor;
    const i = c === null ? -1 : momentsOf(log).findIndex((m) => c - log.offset >= m.t - 2 && c - log.offset <= m.end + 2);
    return i >= 0 ? i : 0;
    // only where it opens: moving the cursor later does not change the charts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [log.id, moments.length]);
  const chosen = pick ?? (moments[0]?.brownout ? start : 'whole');
  const moment = moments[chosen === 'whole' ? start : Math.min(chosen, moments.length - 1)];
  const range: [number, number] =
    chosen === 'whole' || !moment ? timeBounds() : [moment.t + log.offset - 2, Math.min(moment.end, moment.t + 8) + log.offset + 2];

  const draws = moment ? drawsAt(log, moment.low) : null;
  // the shades go by who drew the most at the moment, and stay the same over the whole match
  // the one to name: not when it was nearly idle, or when more went to parts nobody has named
  const top = draws?.mechanisms[0];
  const biggest = top && top.amps >= 1 && top.amps > (draws.rest ?? 0) ? top : null;
  const order = draws?.mechanisms.map((m) => m.key) ?? [];
  const named = order.slice(0, NAMED);
  const shades = mechanismShades();
  const hasCurrent = !!log.roles.totalCurrent || powerGroups(log).groups.some((g) => g.motors.length);
  const names = new Map(draws?.mechanisms.map((m) => [m.key, m.name]));
  const otherAmps = draws ? (draws.rest ?? 0) + draws.mechanisms.slice(NAMED).reduce((a, m) => a + m.amps, 0) : 0;
  const hasOther = draws !== null && (draws.rest !== null || draws.mechanisms.length > NAMED);
  const voltage = !!log.roles.batteryVoltage;

  const options: [string, string][] = moments.map((m, i): [string, string] => [
    String(i),
    moments.length > 1 ? formatClock(m.t + log.offset) : m.brownout ? 'The brownout' : voltage ? 'Lowest point' : 'Highest current',
  ]);
  const zoom = moments.length > 0 && (
    <Switch
      value={String(chosen)}
      onChange={(v) => {
        setPick(v === 'whole' ? 'whole' : Number(v));
        if (v !== 'whole') gotoTime(moments[Number(v)].t + log.offset);
      }}
      options={[...options, ['whole', 'Whole match']]}
      label="Which part of the match"
      testId="power-range"
    />
  );
  const at = moment ? formatClock(moment.t + log.offset) : '';

  return (
    <div className="power-page">
      <section className="power-charts">
        <SectionHead
          title={
            <>
              <LogTag log={log} /> battery voltage (V)
            </>
          }
        >
          {zoom}
        </SectionHead>
        {voltage ? <VoltageChart log={log} range={range} moment={moment} axis={!hasCurrent} /> : <div className="not-here">Not in this log</div>}
        <SectionHead title={names.size ? 'Current by mechanism (A)' : 'Total current (A)'} />
        {hasCurrent ? (
          <>
            <CurrentChart
              log={log}
              range={range}
              named={named}
              label={moment && biggest ? { t: moment.low, text: `${biggest.name} ${biggest.amps.toFixed(0)} A` } : null}
            />
            <div className="plegend" data-testid="power-legend">
              {named.map((k, i) => (
                <span key={k}>
                  <i style={{ background: shades.ranked[i] }} />
                  {names.get(k)}
                </span>
              ))}
              {hasOther && (
                <span>
                  <i style={{ background: shades.rest }} />
                  {named.length ? 'Everything else' : 'Whole robot'}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="not-here">
            No motor or total current in this log
            <GuideLink section="power" />
          </div>
        )}
      </section>
      <section className="power-side">
        {!voltage && <LogVoltage />}
        {moment && draws && draws.mechanisms.length > 0 && (
          <div>
            <SectionHead
              title={
                <>
                  <LogTag log={log} /> at {at}
                </>
              }
            />
            <Bars log={log} draws={draws} shades={shades} rest={hasOther ? otherAmps : null} />
          </div>
        )}
        {moment && draws?.mechanisms[0] && draws.mechanisms[0].amps > 1 && (
          <Asked log={log} name={draws.mechanisms[0].name} amps={draws.mechanisms[0].amps} t={moment.low} at={at} />
        )}
        <ByMatch logs={logs} subject={log} first={draws?.mechanisms[0]?.name} />
        <Battery logs={logs} subject={log} />
      </section>
    </div>
  );
}

/** Amps per mechanism at the moment. One with several motors opens into them, here and in the chart. */
function Bars({
  log,
  draws,
  shades,
  rest,
}: {
  log: LogEntry;
  draws: { mechanisms: MechDraw[] };
  shades: { ranked: string[]; rest: string };
  rest: number | null;
}) {
  const split = useStore(powerSplitStore, (s) => s.split);
  const profile = profileById(log.profileId);
  const shown = draws.mechanisms.slice(0, NAMED);
  const max = Math.max(1, rest ?? 0, ...shown.map((m) => m.amps));
  const bar = (amps: number, color: string) => (
    <span className="hbar">
      <i style={{ width: `${Math.max(1.2, (amps / max) * 100).toFixed(1)}%`, background: color }} />
    </span>
  );
  return (
    <div className="bars" data-testid="power-bars">
      {shown.map((m, i) => {
        const open = split === m.key;
        const many = m.motors.length > 1;
        return (
          <div key={m.key}>
            <button
              type="button"
              className="bar-row"
              disabled={!many}
              aria-expanded={many ? open : undefined}
              onClick={() => powerSplitStore.set({ split: open ? null : m.key })}
              title={many ? `${open ? 'Join' : 'Show'} its ${m.motors.length} motors` : motorSource(m.motors[0].key)}
              data-testid="power-bar"
            >
              <span className="bar-name">
                {m.name}
                {many && <Icon name={open ? 'chevronDown' : 'chevronRight'} size={11} />}
              </span>
              {bar(m.amps, shades.ranked[i])}
              <b>{m.amps.toFixed(0)} A</b>
            </button>
            {open &&
              m.motors.map((x) => (
                <div key={x.key} className="bar-row motor" title={motorSource(x.key)}>
                  <span className="bar-name">{motorName(x.key, profile)}</span>
                  {bar(x.amps, withAlpha(shades.ranked[i], 0.7))}
                  <span>{x.amps.toFixed(0)} A</span>
                </div>
              ))}
          </div>
        );
      })}
      {rest !== null && (
        <div className="bar-row">
          <span className="bar-name">Everything else</span>
          {bar(rest, shades.rest)}
          <b>{rest.toFixed(0)} A</b>
        </div>
      )}
    </div>
  );
}

/** Whether the mechanism had been told to move: its logged target against where it was, and the commands running. */
function Asked({ log, name, amps, t, at }: { log: LogEntry; name: string; amps: number; t: number; at: string }) {
  const found = mechanismFields(log.fields, name);
  const names = detectCommandSources(log.fields).find((s) => s.kind === 'names');
  const running = names?.kind === 'names' ? valueAt(client.peekSeries(log.id, names.key), t) : undefined;
  const target = found && numberAt(log, found.target.key, t);
  const actual = found && numberAt(log, found.actual.key, t);
  if (!found && !Array.isArray(running)) return null;
  // at its target, by its own scale: within 2% of the farthest it was ever told to go
  let there = false;
  if (found && typeof target === 'number' && typeof actual === 'number') {
    const s = client.peekSeries(log.id, found.target.key);
    let far = 0;
    if (s?.kind === 'number') for (const v of s.v) if (Math.abs(v) > far) far = Math.abs(v);
    there = far > 0 && Math.abs(target - actual) <= far * 0.02;
  }
  const word = found ? (/(height|angle|velocity|speed|rpm|position)/i.exec(found.actual.key.split('/').pop()!)?.[1] ?? 'Position') : '';
  const label = /rpm/i.test(word) ? 'Speed' : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  const num = (v: number | null | undefined, unit?: string) =>
    typeof v === 'number'
      ? `${(Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2)).replace(/^-(0\.00)$/, '$1')}${unit ? ` ${unit}` : ''}`
      : 'Not logged';
  const list = Array.isArray(running) ? (running as unknown[]).filter((x): x is string => typeof x === 'string') : null;
  return (
    <div data-testid="power-asked">
      <SectionHead
        title={`${name} at ${at}`}
        info={there && amps > 40 ? `It was already where it was told to be, so ${amps.toFixed(0)} A points to a jam, a short or a bad motor.` : undefined}
      />
      {found && (
        <>
          <KV k="Target">{num(target, found.target.unit)}</KV>
          <KV k={label}>{num(actual, found.actual.unit)}</KV>
        </>
      )}
      {list && (
        <KV k="Commands running">
          <span title={list.join('\n')}>
            {list.length ? (list.length > 2 ? `${list.slice(0, 2).join(', ')} and ${list.length - 2} more` : list.join(', ')) : 'None'}
          </span>
        </KV>
      )}
    </div>
  );
}

function ByMatch({ logs, subject, first }: { logs: LogEntry[]; subject: LogEntry; first?: string }) {
  const mech = first ?? mostDifferentMechanism(logs.map(asFindingLog)) ?? undefined;
  if (logs.length < 2) return null;
  const peak = (l: LogEntry) => mechanismsOf(l)?.stats.find((s) => s.name.toLowerCase() === mech?.toLowerCase());
  return (
    <div>
      <SectionHead title="By match" />
      <table className="ptable" data-testid="power-by-match">
        <thead>
          <tr>
            <th />
            {mech && (
              <th scope="col" className="num">
                {mech} peak
              </th>
            )}
            <th scope="col" className="num">
              Lowest battery
            </th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => {
            const p = peak(l);
            return (
              <tr key={l.id} className={l.id === subject.id ? 'subject' : ''}>
                <th scope="row">
                  <LogTag log={l} />
                </th>
                {mech && (
                  <td className="num">
                    {p ? (
                      <TimeButton log={l} t={p.peakT} className="value-btn">
                        {`${p.peakCurrent.toFixed(0)} A`}
                      </TimeButton>
                    ) : (
                      <span className="not-logged">Not logged</span>
                    )}
                  </td>
                )}
                <td className="num">
                  {l.power.minVoltage !== undefined ? (
                    <TimeButton log={l} t={l.power.minVoltageT!} className="value-btn">
                      {`${l.power.minVoltage.toFixed(1)} V`}
                    </TimeButton>
                  ) : (
                    <span className="not-logged">Not logged</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const RATING = { good: 'This one is good.', fair: 'This one is fair.', weak: 'This one is weak: try another battery and check the main wiring.', unknown: '' };

function Battery({ logs, subject }: { logs: LogEntry[]; subject: LogEntry }) {
  const others = (get: (l: LogEntry) => number | undefined, digits: number) => {
    const v = logs
      .filter((l) => l.id !== subject.id)
      .map(get)
      .filter((x): x is number => x !== undefined && Number.isFinite(x));
    if (!v.length) return '';
    const f = (x: number) => x.toFixed(digits);
    if (v.length <= 2) return `, other${v.length > 1 ? 's' : ''} ${v.map(f).join(' and ')}`;
    return `, others ${f(Math.min(...v))} to ${f(Math.max(...v))}`;
  };
  const mohm = (l: LogEntry) => (l.power.internalResistance === undefined ? undefined : l.power.internalResistance * 1000);
  const r = mohm(subject);
  const wh = subject.power.energyWh;
  if (r === undefined && wh === undefined) return null;
  return (
    <div>
      <SectionHead title="Battery" />
      {r !== undefined && (
        <KV
          k={
            <>
              Internal resistance{' '}
              <Info>
                How far the voltage falls for the current drawn, battery and wiring together. Up to 18 mΩ is good, over 25 mΩ is weak.{' '}
                {RATING[batteryRating(subject.power.internalResistance)]}
              </Info>
            </>
          }
        >{`${r.toFixed(0)} mΩ${others(mohm, 0)}`}</KV>
      )}
      {wh !== undefined && <KV k="Energy used">{`${wh.toFixed(1)} Wh${others((l) => l.power.energyWh, 1)}`}</KV>}
    </div>
  );
}

const SNIPPET = `SmartDashboard.putNumber(
  "BatteryVoltage",
  RobotController.getBatteryVoltage());`;

function LogVoltage() {
  return (
    <div>
      <SectionHead
        title="Log it from robotPeriodic"
        info="AdvantageKit logs battery voltage by itself. If this log has it under another name, pick that field in Robot setup, Names."
      />
      <pre className="snippet">{SNIPPET}</pre>
    </div>
  );
}

// ---- the charts ----

const LEFT = 40;
const RIGHT = 12;
const plotOf = (width: number) => ({ x0: LEFT, x1: Math.max(LEFT + 10, width - RIGHT) });

function shadeBrownouts(ctx: CanvasRenderingContext2D, log: LogEntry, xOf: (t: number) => number, x0: number, x1: number, top: number, bottom: number): void {
  ctx.fillStyle = withAlpha(T().err, 0.22);
  for (const b of log.power.brownouts) {
    const a = Math.max(x0, xOf(b.start + log.offset));
    const e = Math.min(x1, xOf(b.end + log.offset));
    if (e < x0 || a > x1) continue;
    ctx.fillRect(a, top, Math.max(2, e - a), bottom - top);
  }
}

function drawTimes(ctx: CanvasRenderingContext2D, t0: number, t1: number, xOf: (t: number) => number, y: number): void {
  const pal = T();
  ctx.font = '12px "Inter Variable", sans-serif';
  ctx.fillStyle = pal.fg2;
  ctx.textAlign = 'center';
  let last = '';
  for (const t of timeTicks(t0, t1, xOf(t1) - xOf(t0))) {
    // under a second apart, two ticks would read the same
    const text = formatClock(t);
    if (text === last || Math.abs(t - Math.round(t)) > 1e-6) continue;
    last = text;
    fillTextMid(ctx, text, xOf(t), y);
  }
}

/** The hovered moment's values, beside the pointer. */
function drawReadout(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  right: number,
  head: string,
  rows: { color?: string; name: string; value: string }[],
): void {
  const pal = T();
  ctx.font = '12px "Inter Variable", sans-serif';
  const wn = Math.max(...rows.map((r) => ctx.measureText(r.name).width), ctx.measureText(head).width);
  ctx.font = '600 12px "Inter Variable", sans-serif';
  const wv = Math.max(...rows.map((r) => ctx.measureText(r.value).width));
  const w = 12 + 16 + wn + 14 + wv + 12;
  const h = 26 + rows.length * 18 + 4;
  const bx = x + 12 + w > right ? x - 12 - w : x + 12;
  ctx.fillStyle = pal.bg3;
  ctx.strokeStyle = pal.line;
  ctx.beginPath();
  ctx.roundRect(bx + 0.5, y + 0.5, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.fg2;
  ctx.font = '12px "Inter Variable", sans-serif';
  fillTextMid(ctx, head, bx + 12, y + 14);
  rows.forEach((r, i) => {
    const cy = y + 34 + i * 18;
    if (r.color) {
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.roundRect(bx + 12, cy - 5, 10, 10, 3);
      ctx.fill();
    }
    ctx.fillStyle = pal.fg;
    ctx.font = '12px "Inter Variable", sans-serif';
    ctx.textAlign = 'left';
    fillTextMid(ctx, r.name, bx + 28, cy);
    ctx.font = '600 12px "Inter Variable", sans-serif';
    ctx.textAlign = 'right';
    fillTextMid(ctx, r.value, bx + w - 12, cy);
  });
  ctx.textAlign = 'left';
}

/** Pointing at a chart shows that moment everywhere; it never moves the cursor. */
function useHoverTime(canvas: HTMLCanvasElement | null, range: [number, number]): void {
  const r = useRef(range);
  r.current = range;
  useEffect(() => {
    if (!canvas) return;
    const move = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      const { x0, x1 } = plotOf(box.width);
      const f = (e.clientX - box.left - x0) / (x1 - x0);
      setHover(f < 0 || f > 1 ? null : r.current[0] + f * (r.current[1] - r.current[0]));
    };
    const leave = () => setHover(null);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerleave', leave);
    return () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      setHover(null);
    };
  }, [canvas]);
}

function VoltageChart({ log, range, moment, axis }: { log: LogEntry; range: [number, number]; moment?: Moment; axis: boolean }) {
  const [t0, t1] = range;
  const draw = useCallback(
    ({ ctx, width, height }: DrawContext) => {
      const pal = T();
      const threshold = sessionStore.get().brownoutThreshold;
      const s = client.peekSeries(log.id, log.roles.batteryVoltage!);
      if (!s || s.kind !== 'number') return;
      const { x0, x1 } = plotOf(width);
      const w = Math.floor(x1 - x0);
      const top = 6;
      const bottom = height - (axis ? 24 : 8);
      const xOf = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
      const v = columnMeans(s, log, t0, t1, w, 'min');
      let lo = threshold;
      let hi = 12.5;
      for (const y of v) if (Number.isFinite(y)) ((lo = Math.min(lo, y)), (hi = Math.max(hi, y)));
      lo -= 0.7;
      hi += 0.4;
      const yOf = (y: number) => bottom - ((y - lo) / (hi - lo)) * (bottom - top);
      shadeBrownouts(ctx, log, xOf, x0, x1, top, bottom);
      ctx.font = '12px "Inter Variable", sans-serif';
      ctx.textAlign = 'right';
      for (let y = Math.ceil(lo / 3) * 3; y <= hi; y += 3) {
        ctx.strokeStyle = pal.line;
        ctx.beginPath();
        ctx.moveTo(x0, Math.round(yOf(y)) + 0.5);
        ctx.lineTo(x1, Math.round(yOf(y)) + 0.5);
        ctx.stroke();
        ctx.fillStyle = pal.fg2;
        fillTextMid(ctx, String(y), x0 - 8, yOf(y));
      }
      ctx.strokeStyle = pal.err;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x0, Math.round(yOf(threshold)) + 0.5);
      ctx.lineTo(x1, Math.round(yOf(threshold)) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);
      const limit = x1 - x0 < 340 ? `${threshold} V` : `Brownout below ${threshold} V`;
      ctx.fillStyle = pal.errText;
      ctx.textAlign = 'right';
      // above the dashed line, where the voltage of a healthy match never comes
      fillTextMid(ctx, limit, x1, yOf(threshold) - 10);
      ctx.strokeStyle = log.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let pen = false;
      for (let px = 0; px < w; px++) {
        if (!Number.isFinite(v[px])) {
          pen = false;
          continue;
        }
        if (pen) ctx.lineTo(x0 + px, yOf(v[px]));
        else ctx.moveTo(x0 + px, yOf(v[px]));
        pen = true;
      }
      ctx.stroke();
      if (moment?.volts !== undefined) {
        const x = xOf(moment.end + log.offset);
        if (x > x0 && x < x1) {
          ctx.font = '650 14px "Inter Variable", sans-serif';
          ctx.fillStyle = pal.fg;
          ctx.textAlign = 'left';
          const text = `${moment.volts.toFixed(1)} V`;
          fillTextMid(ctx, text, Math.min(x + 9, x1 - ctx.measureText(text).width), yOf(Math.max(moment.volts, (threshold + Math.min(11, hi)) / 2)));
        }
      }
      if (axis) drawTimes(ctx, t0, t1, xOf, height - 9);
      cursors(ctx, xOf, t0, t1, top, bottom);
      const h = timeStore.get().hover;
      if (h !== null && h >= t0 && h <= t1) {
        const px = Math.min(w - 1, Math.max(0, Math.floor(xOf(h) - x0)));
        if (Number.isFinite(v[px])) drawReadout(ctx, x0 + px, top, x1, formatClock(h), [{ color: log.color, name: log.name, value: `${v[px].toFixed(2)} V` }]);
      }
    },
    [log, t0, t1, moment?.t, moment?.volts, axis],
  );
  const ref = useCanvas(draw, [timeStore, sessionStore], [draw]);
  useHoverTime(ref.current, range);
  return (
    <div className="pchart voltage">
      <canvas ref={ref} data-testid="power-voltage" aria-label={`Battery voltage of ${log.name}`} />
    </div>
  );
}

function cursors(ctx: CanvasRenderingContext2D, xOf: (t: number) => number, t0: number, t1: number, top: number, bottom: number): void {
  const { cursor, hover } = timeStore.get();
  if (cursor !== null && cursor >= t0 && cursor <= t1) drawCursor(ctx, xOf(cursor), top, bottom);
  if (hover !== null && hover >= t0 && hover <= t1) drawCursor(ctx, xOf(hover), top, bottom, T().hoverCursor);
}

function CurrentChart({ log, range, named, label }: { log: LogEntry; range: [number, number]; named: string[]; label: { t: number; text: string } | null }) {
  const [t0, t1] = range;
  const namedKey = named.join('\u0000');
  const draw = useCallback(
    ({ ctx, width, height, potato }: DrawContext) => {
      const pal = T();
      const { x0, x1 } = plotOf(width);
      const w = Math.floor(x1 - x0);
      const top = 6;
      const bottom = height - 24;
      const xOf = (t: number) => x0 + ((t - t0) / (t1 - t0)) * (x1 - x0);
      const c = powerColumns(log, t0, t1, w);
      if (!c) return;
      const shades = mechanismShades();
      const keys = namedKey ? namedKey.split('\u0000') : [];
      const split = powerSplitStore.get().split;
      const profile = profileById(log.profileId);
      // bottom to top: the named mechanisms (one of them split into its motors when asked), then everything else
      const layers: { color: string; name: string; own: Float32Array }[] = [];
      keys.forEach((k, i) => {
        const m = c.mechanisms.find((x) => x.key === k);
        if (!m) return;
        if (split === k && m.motors.length > 1)
          m.motors.forEach((x, j) => layers.push({ color: withAlpha(shades.ranked[i], j % 2 ? 0.6 : 0.95), name: motorName(x.key, profile), own: x.own }));
        else layers.push({ color: shades.ranked[i], name: m.name, own: m.own });
      });
      const others = c.mechanisms.filter((m) => !keys.includes(m.key));
      if (others.length || c.rest) {
        const own = new Float32Array(w);
        for (const m of others) for (let px = 0; px < w; px++) own[px] += m.own[px];
        if (c.rest) for (let px = 0; px < w; px++) own[px] += c.rest[px];
        layers.push({ color: shades.rest, name: keys.length ? 'Everything else' : 'Whole robot', own });
      }
      let max = 10;
      for (const y of c.total) if (y > max) max = y;
      const step = niceStep(max, 3);
      max = Math.ceil(max / step) * step;
      const yOf = (a: number) => bottom - (a / max) * (bottom - top);
      shadeBrownouts(ctx, log, xOf, x0, x1, top, bottom);
      ctx.font = '12px "Inter Variable", sans-serif';
      ctx.textAlign = 'right';
      for (let a = 0; a <= max + 1e-6; a += step) {
        ctx.strokeStyle = pal.line;
        ctx.beginPath();
        ctx.moveTo(x0, Math.round(yOf(a)) + 0.5);
        ctx.lineTo(x1, Math.round(yOf(a)) + 0.5);
        ctx.stroke();
        ctx.fillStyle = pal.fg2;
        fillTextMid(ctx, formatTick(a), x0 - 8, yOf(a));
      }
      const tops: Float32Array[] = [];
      const acc = new Float32Array(w);
      for (const l of layers) {
        for (let px = 0; px < w; px++) acc[px] += l.own[px];
        tops.push(acc.slice());
      }
      // from the top band down, each over the last; a thin line of background keeps neighbors apart
      for (let i = layers.length - 1; i >= 0; i--) {
        ctx.beginPath();
        ctx.moveTo(x0, bottom);
        for (let px = 0; px < w; px++) ctx.lineTo(x0 + px, yOf(tops[i][px]));
        ctx.lineTo(x0 + w - 1, bottom);
        ctx.closePath();
        // translucent motor shades must not show the band behind them
        ctx.fillStyle = pal.bg;
        ctx.fill();
        ctx.fillStyle = layers[i].color;
        ctx.fill();
        if (!potato && i < layers.length - 1 && t1 - t0 < 60) {
          ctx.strokeStyle = pal.bg;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
      drawTimes(ctx, t0, t1, xOf, height - 9);
      if (label) {
        // beside the peak, in the empty part of the plot
        const b = log.power.brownouts.find((x) => label.t >= x.start && label.t <= x.end);
        const x = xOf((b?.end ?? label.t) + log.offset) + 9;
        ctx.font = '650 14px "Inter Variable", sans-serif';
        const tw = ctx.measureText(label.text).width;
        if (x > x0 && x + tw < x1) {
          let highest = 0;
          for (let px = Math.max(0, Math.floor(x - x0 - 6)); px < Math.min(w, x - x0 + tw); px++) highest = Math.max(highest, c.total[px]);
          const y = yOf(highest) - 16;
          if (y > top + 8) {
            ctx.fillStyle = pal.fg;
            ctx.textAlign = 'left';
            fillTextMid(ctx, label.text, x, Math.max(top + 10, Math.min(y, (yOf(highest) + top) / 2)));
          }
        }
      }
      cursors(ctx, xOf, t0, t1, top, bottom);
      const h = timeStore.get().hover;
      if (h !== null && h >= t0 && h <= t1 && layers.length) {
        const px = Math.min(w - 1, Math.max(0, Math.floor(xOf(h) - x0)));
        const amps = (a: number) => `${a.toFixed(a >= 100 ? 0 : 1)} A`;
        drawReadout(ctx, x0 + px, top, x1, formatClock(h), [
          { name: 'Total', value: amps(c.total[px]) },
          ...[...layers].reverse().map((l) => ({ color: l.color, name: l.name, value: amps(l.own[px]) })),
        ]);
      }
    },
    [log, t0, t1, namedKey, label?.t, label?.text],
  );
  const ref = useCanvas(draw, [timeStore, sessionStore, profileStore, powerSplitStore], [draw]);
  useHoverTime(ref.current, range);
  return (
    <div className="pchart current">
      <canvas ref={ref} data-testid="power-current" aria-label={`Current by mechanism in ${log.name}`} />
    </div>
  );
}
