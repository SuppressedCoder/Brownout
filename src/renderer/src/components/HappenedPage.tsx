/**
 * "What happened?": the page the app opens on. Its title is the most
 * important finding, then one row per finding with the measurement that shows
 * it, then the same few numbers for every match side by side.
 */
import { useCallback, useState } from 'react';
import { formatClock } from '@core/alignment';
import { sideBySide, slowLoops, type CompareRow, type Evidence, type MatchFinding } from '@core/findings';
import { sessionStore, isFaded, type LogEntry } from '../state/session';
import { gotoTime } from '../state/time';
import { useStore } from '../state/store';
import { profileStore } from '../state/profiles';
import { settingsStore } from '../state/settings';
import { useCanvas, type DrawContext } from '../lib/useCanvas';
import { fillTextMid } from '../lib/draw';
import { T } from '../lib/theme';
import { withAlpha } from '../lib/colors';
import { client } from '../worker/client';
import { VISION_PREFIX } from '../worker/protocol';
import { decimateMinMax } from '@core/decimate';
import { indexAtOrBefore } from '@core/log';
import { asFindingLog, findingsOf, stillReading } from '../lib/matchFindings';
import { runAction, showView } from '../lib/actions';
import { Icon } from './Icon';
import { FINDING_ICON } from './PageTimeline';
import { Btn, LogTag, Page, SectionHead, TimeButton } from './PageParts';

export function HappenedPage() {
  const all = useStore(sessionStore, (s) => s.logs);
  useStore(sessionStore, (s) => s.focusLog);
  useStore(profileStore, (s) => s.profiles);
  useStore(settingsStore, (s) => s.theme);
  const logs = all.filter((l) => l.visible);
  const { list, title, missing } = findingsOf(all);
  const reading = stillReading(all);
  if (!logs.length)
    return (
      <Page title="Every match is hidden" testId="happened-page">
        {null}
      </Page>
    );
  return (
    <Page
      title={!list.length && reading ? 'Reading the logs…' : title}
      info={missing || undefined}
      testId="happened-page"
      actions={
        <Btn icon="report" onClick={() => runAction('matchReport')} testId="page-report">
          Match report
        </Btn>
      }
    >
      <section>
        {list.length > 0 && <SectionHead title="What stands out" />}
        <div className="happenings">
          {list.map((f) => (
            <FindingRow key={`${f.logId}${f.kind}${f.title}${f.t}`} f={f} log={logs.find((l) => l.id === f.logId)!} />
          ))}
        </div>
        <SlowLoops logs={logs} />
      </section>
      <SideBySide logs={logs} />
    </Page>
  );
}

function FindingRow({ f, log }: { f: MatchFinding; log: LogEntry }) {
  const at = f.t + log.offset;
  const power = f.kind === 'brownout';
  return (
    <div className={`happening${isFaded(log.id) ? ' faded' : ''}`} data-testid="finding">
      <span className={`finding-icon ${f.tone}`}>
        <Icon name={FINDING_ICON[f.kind]} size={15} />
      </span>
      <TimeButton log={log} t={f.t} className="finding-time" />
      <LogTag log={log} />
      <span className="finding-text">
        <strong title={f.title}>{f.title}</strong>
        {f.detail && <span>{f.detail}</span>}
      </span>
      {f.evidence ? <EvidenceChart evidence={f.evidence} log={log} t={f.t} end={f.end} /> : <span />}
      <Btn
        onClick={() => {
          gotoTime(at);
          showView(power ? 'power' : 'video');
        }}
        testId="show-why"
      >
        {power ? 'Show why' : 'See the robot'}
      </Btn>
    </div>
  );
}

/** The few seconds around a finding, measured. */
function EvidenceChart({ evidence, log, t, end }: { evidence: Evidence; log: LogEntry; t: number; end: number }) {
  const threshold = useStore(sessionStore, (s) => s.brownoutThreshold);
  const draw = useCallback(
    ({ ctx, width: w, height: h }: DrawContext) => {
      const pal = T();
      const pad = Math.max(1.4, (end - t) * 1.2);
      const [t0, t1] =
        evidence.kind === 'voltage' ? [t - pad, Math.min(end, t + 6) + pad] : evidence.kind === 'cameraError' ? [t - 3, t + 3.5] : [t - 8, t + 12];
      const key =
        evidence.kind === 'voltage'
          ? log.roles.batteryVoltage
          : `${VISION_PREFIX}${evidence.camera.replace(/\//g, '-')}/${evidence.kind === 'cameraError' ? 'EstimateError' : 'TagCount'}`;
      const s = key ? client.peekSeries(log.id, key) : null;
      if (!s || s.kind !== 'number') return;
      const xOf = (x: number) => ((x - t0) / (t1 - t0)) * w;
      ctx.font = '600 12px "Inter Variable", sans-serif';
      if (evidence.kind === 'cameraTags') {
        // when it saw a tag, as a strip; the gap is the finding
        ctx.fillStyle = pal.bg3;
        ctx.fillRect(0, h / 2 - 11, w, 22);
        let gap: [number, number] = [0, 0];
        let from: number | null = null;
        ctx.fillStyle = log.color;
        for (let i = Math.max(0, indexAtOrBefore(s.t, t0)); i < s.t.length && s.t[i] < t1; i++) {
          const a = Math.max(t0, s.t[i]);
          const b = Math.min(t1, i + 1 < s.t.length ? s.t[i + 1] : t1);
          if (s.v[i] > 0) {
            ctx.fillRect(xOf(a), h / 2 - 11, xOf(b) - xOf(a) + 0.4, 22);
            from = null;
          } else {
            from ??= a;
            if (b - from > gap[1] - gap[0]) gap = [from, b];
          }
        }
        ctx.fillStyle = pal.fg;
        ctx.textAlign = 'center';
        if (xOf(gap[1]) - xOf(gap[0]) > ctx.measureText(evidence.label).width + 6) fillTextMid(ctx, evidence.label, xOf((gap[0] + gap[1]) / 2), h / 2);
        return;
      }
      const d = decimateMinMax(s.t, s.v, 0, t0, t1, w);
      let lo = Infinity;
      let hi = -Infinity;
      let peakX = 0;
      for (let i = 0; i < d.n; i++) {
        if (!Number.isFinite(d.y[i])) continue;
        lo = Math.min(lo, d.y[i]);
        if (d.y[i] > hi) {
          hi = d.y[i];
          peakX = d.x[i];
        }
      }
      if (!Number.isFinite(lo)) return;
      if (evidence.kind === 'voltage') lo = Math.min(lo, threshold);
      else lo = 0;
      const yOf = (v: number) => h - 7 - ((v - lo) / Math.max(1e-6, hi - lo)) * (h - 16);
      if (evidence.kind === 'voltage') {
        ctx.fillStyle = withAlpha(pal.err, 0.22);
        ctx.fillRect(xOf(t), 0, Math.max(2, xOf(end) - xOf(t)), h);
        ctx.strokeStyle = pal.err;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, Math.round(yOf(threshold)) + 0.5);
        ctx.lineTo(w, Math.round(yOf(threshold)) + 0.5);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = pal.line;
        ctx.beginPath();
        ctx.moveTo(0, h - 6.5);
        ctx.lineTo(w, h - 6.5);
        ctx.stroke();
      }
      ctx.strokeStyle = log.color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < d.n; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, xOf(d.x[i]), yOf(d.y[i]));
      ctx.stroke();
      ctx.fillStyle = pal.fg;
      ctx.textAlign = 'left';
      const tw = ctx.measureText(evidence.label).width;
      if (evidence.kind === 'voltage') fillTextMid(ctx, evidence.label, Math.min(w - tw, xOf(end) + 8), Math.max(10, yOf(threshold) - 12));
      else fillTextMid(ctx, evidence.label, Math.min(w - tw, xOf(Math.max(peakX, Math.min(end, t1 - 1))) + 12), 12);
    },
    [evidence, log, t, end, threshold],
  );
  const ref = useCanvas(draw, [sessionStore], [draw]);
  return (
    <span className="finding-chart">
      <canvas ref={ref} aria-label={`${log.name}: ${evidence.label}`} />
    </span>
  );
}

/** Slow loops are routine: counted, and listed only when asked for. */
function SlowLoops({ logs }: { logs: LogEntry[] }) {
  const [open, setOpen] = useState(false);
  const rows = logs.map((log) => ({ log, events: slowLoops(asFindingLog(log)) }));
  const n = rows.reduce((a, r) => a + r.events.length, 0);
  if (!n) return null;
  return (
    <div className="slow-loops">
      <Btn small onClick={() => setOpen(!open)} testId="slow-loops">
        {`${open ? 'Hide' : 'Show'} ${n} slow loop${n === 1 ? '' : 's'}`}
      </Btn>
      {open &&
        rows
          .filter((r) => r.events.length)
          .map(({ log, events }) => (
            <div key={log.id} className={`slow-row${isFaded(log.id) ? ' faded' : ''}`}>
              <LogTag log={log} />
              <span className="slow-times">
                {events.map((e, i) => (
                  <button key={i} type="button" className="time-btn" onClick={() => gotoTime(e.t + log.offset)} title={e.text} data-testid="time-btn">
                    {formatClock(e.t + log.offset)}
                  </button>
                ))}
              </span>
            </div>
          ))}
    </div>
  );
}

function SideBySide({ logs }: { logs: LogEntry[] }) {
  const rows = sideBySide(logs.map(asFindingLog));
  if (!rows.length) return null;
  const many = logs.length > 1;
  return (
    <section className={`side-by-side${many ? '' : ' one'}`}>
      <table className="ptable" data-testid="side-by-side">
        <thead>
          <tr>
            <th scope="col" className="sec-cell">
              {many ? 'Side by side' : 'In numbers'}
            </th>
            {logs.map((l) => (
              <th key={l.id} scope="col" className={`num${isFaded(l.id) ? ' faded' : ''}`}>
                <LogTag log={l} />
              </th>
            ))}
            {many && (
              <th scope="col" className="apart">
                How far apart they are
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.label}</th>
              {logs.map((l, i) => {
                const v = r.values[i];
                const at = r.at[i];
                const text = v === undefined ? '' : `${v.toFixed(r.digits)} ${r.unit}`;
                return (
                  <td key={l.id} className={`num${r.apart === i ? ' apart-value' : ''}${isFaded(l.id) ? ' faded' : ''}`}>
                    {v === undefined ? (
                      <span className="not-logged">Not logged</span>
                    ) : at === undefined ? (
                      text
                    ) : (
                      <TimeButton log={l} t={at} className="value-btn">
                        {text}
                      </TimeButton>
                    )}
                  </td>
                );
              })}
              {many && (
                <td className="apart">
                  <Dots row={r} logs={logs} />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Each match as a dot on the row's own scale, so a value apart from the rest is seen before it is read. */
function Dots({ row, logs }: { row: CompareRow; logs: LogEntry[] }) {
  const known = row.values.filter((v): v is number => v !== undefined);
  if (known.length < 2) return null;
  const lo = Math.min(...known);
  const hi = Math.max(...known);
  // at least two fifths of the value itself, so near-equal matches sit together instead of at both ends
  const span = Math.max(hi - lo, Math.abs((hi + lo) / 2) * 0.4, 1e-9) * 1.2;
  const mid = (lo + hi) / 2;
  const n = logs.length;
  return (
    <span className="dots" aria-hidden="true">
      <i className="dots-line" />
      {row.values.map((v, i) =>
        v === undefined ? null : (
          <i
            key={logs[i].id}
            className={`dots-dot${isFaded(logs[i].id) ? ' faded' : ''}`}
            style={{
              left: `${(((v - mid) / span + 0.5) * 100).toFixed(1)}%`,
              top: `${n === 1 ? 50 : 26 + (48 * i) / (n - 1)}%`,
              background: logs[i].color,
            }}
          />
        ),
      )}
    </span>
  );
}
