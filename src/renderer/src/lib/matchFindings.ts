/** The findings of the open logs, for React and for canvases: recomputed only when the logs change. */
import { findFindings, headline, type FindingLog, type MatchFinding } from '@core/findings';
import type { LogEntry } from '../state/session';
import { mechanismsOf } from './power';

export const asFindingLog = (l: LogEntry): FindingLog => ({ ...l, mechanisms: mechanismsOf(l) });

const NONE = { list: [] as MatchFinding[], title: '', missing: '' };
let last: { logs: LogEntry[]; value: typeof NONE } = { logs: [], value: NONE };

/** What stands out in the logs that are shown, and the sentence that heads the page. */
export function findingsOf(all: LogEntry[]): typeof NONE {
  const logs = all.filter((l) => l.visible);
  if (logs.length === last.logs.length && logs.every((l, i) => l === last.logs[i])) return last.value;
  const input = logs.map(asFindingLog);
  const list = findFindings(input);
  const h = headline(input, list);
  last = { logs, value: { list, title: h.text, missing: h.missing } };
  return last.value;
}

/** True while a log's cameras or motor currents are still being worked out, so "nothing stands out" is not said too early. */
export const stillReading = (logs: LogEntry[]): boolean => logs.some((l) => l.visible && (l.cameras === undefined || l.subsystems === undefined));
