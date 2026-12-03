/**
 * Power, the main table: where the energy went, by subsystem and, under
 * each one, by motor (each logged current field and each PDH / PDP channel
 * assigned to it). One group of columns per log: energy with a bar for its
 * share of everything the robot used, the average current while enabled,
 * and the peak (click it to go there). Click a subsystem to fold its motors.
 */
import { Fragment, useState } from 'react';
import type { LogEntry } from '../state/session';
import { UNASSIGNED_COLOR, updateProfile, type RobotProfile } from '../state/profiles';
import { UNASSIGNED, type MotorStat, type SubsystemReport, type SubsystemStat } from '@core/analyzers/subsystems';
import { Icon } from '../components/Icon';
import { shortKey } from '../lib/fields';
import { withAlpha } from '../lib/colors';
import type { PowerReport } from '@core/analyzers/power';

export interface PowerColumn {
  log: LogEntry;
  sub: SubsystemReport | null;
  profile: RobotProfile;
}

const amps = (a: number) => (a >= 100 ? a.toFixed(0) : a.toFixed(1)) + ' A';
const wh = (e: number) => (e >= 10 ? e.toFixed(1) : e.toFixed(2)) + ' Wh';
const pct = (s: number) => (Number.isFinite(s) ? `${(s * 100).toFixed(s < 0.1 ? 1 : 0)}%` : '');

/** A motor's name: the one given in the robot profile, else "Channel 3" for a PDH / PDP channel, else the end of its field name. */
export function motorName(key: string, profile?: RobotProfile): string {
  const own = profile?.motorNames?.[key];
  if (own) return own;
  const ch = /^ch:(\d+)$/.exec(key);
  return ch ? `Channel ${ch[1]}` : shortKey(key, 2);
}

/** What a motor is, for its tooltip: the PDH / PDP channel or the full field name. */
export function motorSource(key: string): string {
  return key.startsWith('ch:') ? `PDH / PDP channel ${key.slice(3)}` : key;
}

/** A motor's name, renamed by double-clicking it (saved in the robot profile; empty goes back to the default). */
function MotorName({ k, profile }: { k: string; profile?: RobotProfile }) {
  const [editing, setEditing] = useState(false);
  const name = motorName(k, profile);
  if (!editing || !profile)
    return (
      <span
        className="pm-name pm-motor-name"
        onDoubleClick={() => setEditing(true)}
        title={`${motorSource(k)}\nDouble-click to name this motor`}
        data-testid="motor-name"
      >
        {name}
      </span>
    );
  const commit = (v: string) => {
    const t = v.trim();
    updateProfile(profile.id, (p) => {
      const names = { ...p.motorNames };
      if (t && t !== motorName(k)) names[k] = t.slice(0, 60);
      else delete names[k];
      return { motorNames: names };
    });
    setEditing(false);
  };
  return (
    <span className="pm-name pm-motor-name">
      <input
        className="tool-input pm-rename"
        autoFocus
        defaultValue={profile.motorNames?.[k] ?? ''}
        placeholder={motorName(k)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            e.stopPropagation();
            setEditing(false);
          }
        }}
        data-testid="motor-rename"
      />
    </span>
  );
}

interface Row {
  key: string;
  label: string;
  color: string;
  motors: string[];
  /** The profile that names this subsystem's motors (the first log's that has it). */
  profile?: RobotProfile;
}

export function MotorTable({ cols, jump }: { cols: PowerColumn[]; jump: (t: number, log: LogEntry) => void }) {
  const [shut, setShut] = useState<Set<string>>(() => new Set());
  const toggle = (k: string) =>
    setShut((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  // Rows: every subsystem name across the logs' profiles, biggest first in the first log; motors likewise
  const statOf = (c: PowerColumn, key: string): SubsystemStat | null | undefined =>
    key === UNASSIGNED ? c.sub?.unassigned : c.sub?.stats.find((s) => s.name.toLowerCase() === key);
  const rows: Row[] = [];
  for (const c of cols)
    for (const s of c.profile.subsystems) {
      const key = s.name.toLowerCase();
      let r = rows.find((x) => x.key === key);
      if (!r) rows.push((r = { key, label: s.name, color: s.color, motors: [], profile: c.profile }));
      for (const m of statOf(c, key)?.motors ?? []) if (!r.motors.includes(m.key)) r.motors.push(m.key);
    }
  const first = cols[0];
  const energy = (key: string) => (first ? (statOf(first, key)?.energyWh ?? -1) : -1);
  rows.sort((a, b) => energy(b.key) - energy(a.key));
  for (const r of rows) {
    const st = first ? statOf(first, r.key) : null;
    const e = (k: string) => st?.motors?.find((m) => m.key === k)?.energyWh ?? -1;
    // biggest first; motors that used about the same go in name order (Channel 0, 1, 2...)
    r.motors.sort((a, b) => Math.round((e(b) - e(a)) * 50) || motorName(a, r.profile).localeCompare(motorName(b, r.profile), undefined, { numeric: true }));
  }
  if (cols.some((c) => c.sub?.unassigned)) rows.push({ key: UNASSIGNED, label: 'Not assigned', color: UNASSIGNED_COLOR, motors: [] });

  const max = Math.max(1e-9, ...cols.flatMap((c) => [...(c.sub?.stats ?? []), ...(c.sub?.unassigned ? [c.sub.unassigned] : [])].map((s) => s.share || 0)));

  const cells = (c: PowerColumn, st: SubsystemStat | MotorStat | null | undefined, color: string, motor: boolean) => {
    if (!c.sub)
      return (
        <td key={c.log.id} colSpan={3} className="pm-empty">
          {c.profile.subsystems.length ? 'Working it out…' : 'No subsystems in this robot profile'}
        </td>
      );
    if (!st)
      return (
        <td key={c.log.id} colSpan={3} className="pm-empty">
          {motor ? 'Not in this log' : 'Not in this profile'}
        </td>
      );
    const share = Number.isFinite(st.share) ? st.share : NaN;
    return (
      <Fragment key={c.log.id}>
        <td className="pm-energy-cell" title={`${wh(st.energyWh)}, ${pct(share)} of everything the robot used`}>
          <div className="pm-energy">
            <span className="pm-num">{Number.isFinite(share) ? wh(st.energyWh) : amps(st.avgCurrent)}</span>
            <span className="pm-pct">{pct(share)}</span>
            <span className="pm-bar">
              <span
                style={{ width: `${Number.isFinite(share) ? Math.max(0.5, (share / max) * 100) : 0}%`, background: motor ? withAlpha(color, 0.6) : color }}
              />
            </span>
          </div>
        </td>
        <td className="pm-num-cell">{amps(st.avgCurrent)}</td>
        <td className="pm-num-cell">
          <span className="link" onClick={() => jump(st.peakT, c.log)} title="Go to this peak">
            {amps(st.peakCurrent)}
          </span>
        </td>
      </Fragment>
    );
  };

  return (
    <div className="table-wrap">
      <table className="data-table power-motors" data-testid="subsystem-table">
        <thead>
          {cols.length > 1 && (
            <tr className="pm-logs">
              <th />
              {cols.map((c) => (
                <th key={c.log.id} colSpan={3}>
                  <span className="log-mark" style={{ background: c.log.color }} />
                  {c.log.name}
                </th>
              ))}
            </tr>
          )}
          <tr>
            <th>Subsystem and motor</th>
            {cols.map((c) => (
              <Fragment key={c.log.id}>
                <th className="pm-energy-head" title="Battery energy: voltage × current over time. The bar is the share of everything the robot used.">
                  Energy
                </th>
                <th className="pm-num-cell" title="Average current while the robot was enabled">
                  Average
                </th>
                <th className="pm-num-cell" title="Highest current; click a value to go there">
                  Peak
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const many = r.motors.length > 1;
            const open = !shut.has(r.key) && many;
            const missing = [...new Set(cols.flatMap((c) => statOf(c, r.key)?.missing ?? []))];
            return (
              <Fragment key={r.key}>
                <tr
                  className={`pm-sub${many ? ' foldable' : ''}`}
                  data-subsystem={r.label}
                  onClick={many ? () => toggle(r.key) : undefined}
                  title={
                    many
                      ? open
                        ? 'Hide its motors'
                        : 'Show its motors'
                      : r.motors.length === 1
                        ? `One motor: ${r.motors[0].startsWith('ch:') ? `PDH / PDP channel ${r.motors[0].slice(3)}` : r.motors[0]}`
                        : undefined
                  }
                >
                  <td>
                    <span className="pm-name">
                      {many ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={10} /> : <span className="pm-chev-space" />}
                      <i className="swatch" style={{ background: r.color }} />
                      {r.label}
                      {many && <span className="pm-count">{r.motors.length} motors</span>}
                      {r.motors.length === 1 && <span className="pm-count">one motor: {motorName(r.motors[0], r.profile)}</span>}
                      {missing.length > 0 && (
                        <span className="warn-text" title={`Not in the log: ${missing.join(', ')}`}>
                          <Icon name="warning" size={11} /> {missing.length} missing
                        </span>
                      )}
                    </span>
                  </td>
                  {cols.map((c) => cells(c, statOf(c, r.key), r.color, false))}
                </tr>
                {open &&
                  r.motors.map((k) => (
                    <tr className="pm-motor" key={`${r.key}|${k}`} data-motor={k}>
                      <td>
                        <MotorName k={k} profile={r.profile} />
                      </td>
                      {cols.map((c) =>
                        cells(
                          c,
                          statOf(c, r.key)?.motors?.find((m) => m.key === k),
                          r.color,
                          true,
                        ),
                      )}
                    </tr>
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** One line of numbers per log at the top: what a team asks first. */
export function PowerSummary({
  cols,
  threshold,
  jump,
}: {
  cols: { log: LogEntry; r: PowerReport }[];
  threshold: number;
  jump: (t: number, log: LogEntry) => void;
}) {
  return (
    <div className="power-summary" data-testid="power-summary">
      {cols.map(({ log, r }) => {
        const tiles: { k: string; v: string; n?: string; t?: number; bad?: boolean }[] = [
          {
            k: 'Energy used',
            v: r.energyWh === undefined ? 'not logged' : `${r.energyWh.toFixed(1)} Wh`,
            n: r.avgCurrent === undefined ? undefined : `${r.avgCurrent.toFixed(0)} A on average`,
          },
          { k: 'Peak current', v: r.peakCurrent === undefined ? 'not logged' : `${r.peakCurrent.toFixed(0)} A`, t: r.peakCurrentT },
          {
            k: 'Lowest voltage',
            v: r.minVoltage === undefined ? 'not logged' : `${r.minVoltage.toFixed(2)} V`,
            t: r.minVoltageT,
            bad: r.minVoltage !== undefined && r.minVoltage < threshold,
          },
          {
            k: 'Brownouts',
            v: !r.voltageKey && !r.brownoutKey ? 'not known' : String(r.brownoutCount),
            n: r.brownoutCount ? `${(r.brownoutDuration * 1000).toFixed(0)} ms in all` : undefined,
            bad: r.brownoutCount > 0,
          },
          {
            k: 'Battery resistance',
            v: r.internalResistance === undefined ? 'not enough data' : `${(r.internalResistance * 1000).toFixed(0)} mΩ`,
          },
        ];
        return (
          <div className="ps-row" key={log.id}>
            {cols.length > 1 && (
              <span className="ps-log" title={log.fullName}>
                <span className="log-mark" style={{ background: log.color }} />
                {log.name}
              </span>
            )}
            {tiles.map((x) => (
              <div
                className={`ps-tile${x.t !== undefined ? ' link-tile' : ''}`}
                key={x.k}
                onClick={x.t !== undefined ? () => jump(x.t!, log) : undefined}
                title={x.t !== undefined ? 'Go there' : undefined}
              >
                <div className="ps-k">{x.k}</div>
                <div className={`ps-v${x.bad ? ' bad' : ''}`}>{x.v}</div>
                {x.n && <div className="ps-n">{x.n}</div>}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
