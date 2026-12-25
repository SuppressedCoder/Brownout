import { describe, it, expect } from 'vitest';
import {
  findFindings,
  headline,
  sideBySide,
  clearlyWorse,
  biggestDraw,
  mechanismFields,
  powerAnswer,
  inSentence,
  slowLoops,
  type FindingLog,
} from './findings';
import { formatClock } from './alignment';
import type { FieldInfo } from './log';
import type { PowerReport } from './analyzers/power';
import type { SubsystemReport } from './analyzers/subsystems';

const power = (p: Partial<PowerReport> = {}): PowerReport => ({
  voltageKey: '/V',
  enabledTime: 150,
  timeBelowWarn: 0,
  timeBelowBrownout: 0,
  brownoutCount: p.brownouts?.length ?? 0,
  brownoutDuration: 0,
  brownoutsInferred: false,
  brownouts: [],
  dips: [],
  findings: [],
  missing: [],
  ...p,
});
const log = (n: number, l: Partial<FindingLog> = {}): FindingLog => ({ id: `log${n}`, name: `Match ${n}`, offset: 0, events: [], power: power(), ...l });

const stat = (id: string, name: string, peakCurrent: number) => ({
  id,
  name,
  energyWh: 1,
  share: 0.5,
  avgCurrent: 1,
  peakCurrent,
  peakT: 119,
  missing: [],
});
const mechanisms = (elevator: number, brownouts: SubsystemReport['brownouts'] = []): SubsystemReport => ({
  hasData: true,
  range: [0, 200],
  stats: [stat('elevator', 'Elevator', elevator), stat('intake', 'Intake', 15)],
  unassigned: null,
  totalSource: 'totalCurrent',
  brownouts,
  dips: [],
  warnings: [],
});
const dip = (start: number, minVoltage: number, atDip: { id: string; amps: number }[]) => ({
  start,
  end: start + 0.5,
  minVoltage,
  minT: start + 0.2,
  atDip,
  before: [],
  totalAtDip: 272,
});

describe('findings', () => {
  it('says times the way the timeline does', () => {
    expect(formatClock(79.2)).toBe('1:19');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-0.4)).toBe('0:00');
    expect(formatClock(-65)).toBe('-1:05');
    expect(formatClock(78.9999999)).toBe('1:19');
  });

  it('a brownout names the mechanism that drew the most, and heads the page', () => {
    const l = log(2, {
      offset: -40,
      power: power({ brownouts: [{ start: 119, end: 119.5 }], minVoltage: 6.17, minVoltageT: 119.2 }),
      mechanisms: mechanisms(231, [
        dip(119, 6.17, [
          { id: 'elevator', amps: 231 },
          { id: 'intake', amps: 15 },
        ]),
      ]),
    });
    const f = findFindings([log(1), l]);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ logId: 'log2', kind: 'brownout', tone: 'err', title: 'Brownout', detail: 'Elevator 231 of 272 A' });
    expect(f[0].evidence).toEqual({ kind: 'voltage', label: '6.2 V' });
    expect(headline([log(1), l], f)).toEqual({ text: 'Match 2 browned out at 1:19', missing: '' });
  });

  it('several brownouts are one row, at the deepest one', () => {
    const l = log(1, {
      power: power({
        brownouts: [
          { start: 20, end: 20.5 },
          { start: 80, end: 80.5 },
        ],
      }),
      mechanisms: mechanisms(200, [dip(20, 6.4, [{ id: 'elevator', amps: 150 }]), dip(80, 5.9, [{ id: 'elevator', amps: 200 }])]),
    });
    const [f] = findFindings([l]);
    expect(f).toMatchObject({ t: 80, count: 2, title: '2 brownouts' });
    expect(headline([l], [f]).text).toBe('Match 1 browned out twice');
  });

  it('does not blame a mechanism when current nobody assigned was larger', () => {
    const l = log(1, {
      power: power({ brownouts: [{ start: 20, end: 20.5 }] }),
      mechanisms: mechanisms(40, [
        dip(20, 6.4, [
          { id: '__unassigned', amps: 190 },
          { id: 'elevator', amps: 40 },
        ]),
      ]),
    });
    expect(biggestDraw(l, 20)).toBeNull();
    expect(findFindings([l])[0].detail).toBe('0.5 s');
  });

  it('a camera that was off when the position jumped is part of the jump', () => {
    const vision = (kind: 'jump' | 'disagree', start: number, size: number, camera?: string) => ({
      t: start,
      kind: 'vision' as const,
      text: '',
      finding: { kind, start, end: start + 0.5, size, camera, mode: 'teleop', during: [] },
    });
    const f = findFindings([log(1, { events: [vision('disagree', 58, 1.1, 'Camera 0'), vision('jump', 59, 0.58), vision('disagree', 90, 0.7, 'Camera 1')] })]);
    expect(f.map((x) => [x.title, x.detail])).toEqual([
      ['Position jumped 0.58 m', 'Camera 0 off 1.10 m'],
      ['Camera 1 off 0.70 m', '0.5 s'],
    ]);
  });

  it('an alert and the error it prints are one finding, with how long the camera saw nothing', () => {
    const l = log(1, {
      events: [
        { t: 48, kind: 'error', text: 'Error: Camera "Camera0" disconnected' },
        { t: 48, kind: 'alert', text: '[Alert] Camera0 disconnected' },
      ],
      cameras: [{ id: 'camera-0', name: 'Camera 0', missing: [], seenFraction: 0.8, blind: [{ start: 48, end: 51 }] }],
    });
    const f = findFindings([l]);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ kind: 'camera', tone: 'warn', title: 'Camera 0 disconnected', detail: 'No tags for 3 s' });
  });

  it('a message that repeats is one row, and warnings and slow loops are not rows', () => {
    const l = log(1, {
      events: [
        { t: 10, kind: 'error', text: 'CAN frame not received from device 7' },
        { t: 30, kind: 'error', text: 'CAN frame not received from device 9' },
        { t: 31, kind: 'warning', text: 'Joystick not available' },
        { t: 32, kind: 'overrun', text: 'Loop 31 ms' },
      ],
    });
    const f = findFindings([l]);
    expect(f.map((x) => [x.title, x.detail])).toEqual([['CAN frame not received from device 7', 'twice']]);
    expect(slowLoops(l)).toHaveLength(1);
  });

  it('claims nothing about brownouts it could not see', () => {
    const l = log(1, { power: power({ voltageKey: undefined }) });
    const h = headline([l], findFindings([l]));
    expect(h.text).toBe('Nothing stands out');
    expect(h.missing).toContain('Match 1 logged no battery voltage');
  });

  it('points only at a value that is clearly apart', () => {
    expect(clearlyWorse([10, 6.2, 9.7], 'low')).toBe(1);
    expect(clearlyWorse([138, 272, 137], 'high')).toBe(1);
    expect(clearlyWorse([7, 17, 10], 'high')).toBe(1);
    expect(clearlyWorse([19.2, 18.8, 19.1], 'high')).toBe(-1);
    expect(clearlyWorse([10, 9.6], 'low')).toBe(-1);
    expect(clearlyWorse([10, undefined, 6], 'low')).toBe(2);
    expect(clearlyWorse([6], 'low')).toBe(-1);
  });

  it('compares the mechanism that differs the most and leaves out what nobody logged', () => {
    const rows = sideBySide([
      log(1, { power: power({ minVoltage: 10 }), mechanisms: mechanisms(12) }),
      log(2, { power: power({ minVoltage: 6.2 }), mechanisms: mechanisms(231) }),
      log(3, { mechanisms: mechanisms(12) }),
    ]);
    expect(rows.map((r) => r.label)).toEqual(['Lowest battery', 'Highest elevator current']);
    expect(rows[0].values).toEqual([10, 6.2, undefined]);
    expect(rows[1]).toMatchObject({ values: [12, 231, 12], apart: 1 });
  });

  it('finds where a mechanism was and where it was told to be', () => {
    const f = (key: string, unit?: string) => ({ key, kind: 'number', type: 'double', count: 2, unit }) as FieldInfo;
    const fields = [
      f('/Elevator/SupplyCurrentAmps', 'A'),
      f('/RealOutputs/Elevator/SetpointMeters', 'm'),
      f('/RealOutputs/Elevator/VelocityMetersPerSecond', 'm/s'),
      f('/RealOutputs/Elevator/PositionMeters', 'm'),
      f('/RealOutputs/Arm/PositionMeters', 'm'),
    ];
    expect(mechanismFields(fields, 'Elevator')).toMatchObject({
      target: { key: '/RealOutputs/Elevator/SetpointMeters' },
      actual: { key: '/RealOutputs/Elevator/PositionMeters' },
    });
    expect(mechanismFields(fields, 'Arm')).toBeNull();
  });

  it('answers whether power was OK, about the picked match or the worst one', () => {
    const ok = log(1, { power: power({ minVoltage: 9.79 }) });
    const low = log(2, { power: power({ minVoltage: 7.94 }) });
    const out = log(3, {
      power: power({ minVoltage: 6.2, brownouts: [{ start: 79, end: 79.5 }] }),
      mechanisms: mechanisms(231, [dip(79, 6.2, [{ id: 'elevator', amps: 231 }])]),
    });
    const none = log(4, { power: power({ voltageKey: undefined }) });
    expect(powerAnswer([])).toBeNull();
    expect(powerAnswer([ok, low, out])).toMatchObject({ logId: 'log3', text: 'No, Match 3\u2019s elevator drew 231 A' });
    expect(powerAnswer([ok, low, out], 'log1')).toMatchObject({ logId: 'log1', text: 'Yes, the battery never went below 9.7 V' });
    expect(powerAnswer([ok, low])?.text).toBe('Close, Match 2\u2019s battery fell to 7.9 V');
    expect(powerAnswer([none])).toMatchObject({ text: 'Match 4 has no battery voltage' });
    // a match that could not be checked is not silently part of the "yes"
    expect(powerAnswer([ok, none])?.info).toContain('Match 4 logged no battery voltage');
    expect(inSentence('Elevator')).toBe('elevator');
    expect(inSentence('LeftArm')).toBe('LeftArm');
  });
});
