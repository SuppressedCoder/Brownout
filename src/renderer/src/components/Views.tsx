/**
 * "What was it doing?" (Ctrl+2): one log's match video and its 2D field side
 * by side, at the same height (both are wide: 16:9 and about 2:1, so side by
 * side is what fits a laptop), and below them the moments worth checking:
 * where the robot position jumped or a camera disagreed with it, brownouts
 * and connection losses. Click one to go there.
 *
 * The page's panels are ordinary panels kept outside the grid (ids starting
 * with "view:"), so they work exactly like their grid versions and are never
 * saved into layouts or presets. The timeline stays below every page.
 */
import { useEffect } from 'react';
import { sessionStore, type LogEntry } from '../state/session';
import { panelStore, ensurePanel, updatePanel, VIEW_PANEL_PREFIX, type VideoSettings, type FieldSettings } from '../state/panels';
import { useStore } from '../state/store';
import { gotoTime } from '../state/time';
import { StandalonePanel } from './Grid';
import { Icon } from './Icon';
import { Info, LogTag } from './PageParts';
import { EVENT_GLYPHS } from '../lib/colors';
import { toneColor, eventColor } from '../lib/theme';
import { matchClock } from '@core/report';
import type { PointEvent } from '@core/analyzers/events';

const VIDEO = `${VIEW_PANEL_PREFIX}video`;
const FIELD = `${VIEW_PANEL_PREFIX}field`;

/** The kinds of moment the Video review lists: things a video can confirm. */
const REVIEW_KINDS: PointEvent['kind'][] = ['vision', 'brownout', 'disconnect', 'reboot'];

export function VideoReview() {
  const logs = useStore(sessionStore, (s) => s.logs);
  const ready = useStore(panelStore, (s) => !!s.panels[VIDEO] && !!s.panels[FIELD]);
  const logId = useStore(panelStore, (s) => (s.panels[VIDEO] as VideoSettings | undefined)?.logId);
  const fieldSource = useStore(panelStore, (s) => (s.panels[FIELD] as FieldSettings | undefined)?.source);
  const log = logs.find((l) => l.id === logId) ?? logs[0];
  useEffect(() => {
    ensurePanel(VIDEO, 'video');
    ensurePanel(FIELD, 'field', { trailSeconds: 5 } as Partial<FieldSettings>);
  }, []);
  // the field shows the log whose video this is
  useEffect(() => {
    if (ready && log && fieldSource !== log.id) updatePanel<FieldSettings>(FIELD, { source: log.id });
  }, [ready, log?.id, fieldSource]);
  if (!ready) return null;
  return (
    <div className="app-view video-review" data-testid="video-review">
      <div className="vr-main">
        <StandalonePanel id={VIDEO} />
        <StandalonePanel id={FIELD} />
      </div>
      {log && <Moments log={log} />}
    </div>
  );
}

/** The moments of one log worth checking against the video, in match order. */
function Moments({ log }: { log: LogEntry }) {
  const items = log.events.filter((e) => REVIEW_KINDS.includes(e.kind));
  const hasPose = !!log.roles.robotPose;
  const hasEstimates = (log.cameras ?? []).some((c) => c.meanError !== undefined);
  const lacking = !hasPose
    ? 'This log has no robot pose, so Brownout cannot check the position against vision.'
    : !hasEstimates
      ? 'No camera in this log logs a pose estimate, so only position jumps are checked. Drop each camera’s estimate field on the field in Robot setup to compare them.'
      : '';
  return (
    <div className="vr-moments" data-testid="video-review-moments">
      <div className="vr-moments-head">
        <strong>Moments to check</strong>
        <LogTag log={log} />
        <Info>Where the position jumped or a camera disagreed with it, brownouts, connection losses and restarts.</Info>
      </div>
      <div className="vr-list scroll">
        {items.map((e, i) => {
          const g = EVENT_GLYPHS[e.kind];
          return (
            <button key={i} className="vr-item" onClick={() => gotoTime(e.t + log.offset)} title="Go to this moment" data-testid="video-review-item">
              <Icon name={g.icon} size={13} className="vr-icon" />
              <span className="mono vr-when" style={{ color: eventColor(e.kind) }}>
                {matchClock(log.robotState, e.t)}
              </span>
              <span className="vr-text">{e.text}</span>
            </button>
          );
        })}
        {!items.length && (
          <div className="hint vr-none">{lacking || 'Nothing found: no position jumps, camera disagreements, brownouts or connection losses.'}</div>
        )}
        {items.length > 0 && lacking && <div className="hint vr-none">{lacking}</div>}
      </div>
    </div>
  );
}
