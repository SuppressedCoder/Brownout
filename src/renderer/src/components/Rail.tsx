/**
 * The left column, the same on every page: open logs, the matches, the pages
 * (lib/pages.ts), settings and help. It replaced the header bar. On a narrow
 * window (or in compact view) it keeps only its icons and colors.
 *
 * A match: click it to fade the others on the pages, click its color to hide
 * it, and its cross to close it. What is used now and then (exports, lining
 * the matches up, Potato mode) is in the menu beside Open logs.
 */
import {
  sessionStore,
  removeLog,
  closeAll,
  setAlignMode,
  setLogVisible,
  makePrimary,
  toggleFocusLog,
  focusedLog,
  isFaded,
  type LoadingItem,
} from '../state/session';
import { useStore } from '../state/store';
import { settingsStore } from '../state/settings';
import { uiStore, openSettings } from '../state/ui';
import { ALIGN_MODES } from '@core/alignment';
import { Icon } from './Icon';
import { MenuButton, MenuItem, MenuSeparator, MenuLabel } from './Menu';
import { fileSize } from '../lib/format';
import { runAction, togglePotato, showView } from '../lib/actions';
import { keyHint } from '../lib/keybinds';
import { PAGES, type Page } from '../lib/pages';
import { useEffect, useState } from 'react';

const STAGE_LABEL: Record<LoadingItem['stage'], string> = { read: 'reading', index: 'indexing', analyze: 'analyzing' };
/** Below this window width the column shows icons only. */
const NARROW = 1080;

function useNarrow(): boolean {
  const always = useStore(settingsStore, (s) => s.compact);
  const [narrow, setNarrow] = useState(() => window.innerWidth < NARROW);
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < NARROW);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return always || narrow;
}

export function Rail() {
  const view = useStore(sessionStore, (s) => s.view);
  const logs = useStore(sessionStore, (s) => s.logs);
  const st = useStore(sessionStore, (s) => s);
  // re-render hints when keybinds change
  useStore(settingsStore, (s) => s.keybinds);
  const compact = useNarrow();
  const focus = focusedLog(st);
  const brownouts = logs.reduce((n, l) => n + (l.visible ? l.power.brownoutCount : 0), 0);

  const page = (p: Page) => {
    const n = p.view === 'power' ? brownouts : 0;
    const off = p.question && !logs.length;
    return (
      <button
        key={p.view}
        type="button"
        className="rail-page"
        aria-current={view === p.view && !off ? 'page' : undefined}
        disabled={off}
        onClick={() => showView(p.view)}
        title={`${p.name} (${keyHint(p.action)})`}
        data-testid={p.testId}
      >
        <Icon name={p.icon} size={16} />
        <span className="rail-text">{p.name}</span>
        {n > 0 && (
          <span className="rail-badge" title={n === 1 ? '1 brownout' : `${n} brownouts`}>
            {n > 9 ? '9+' : n}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className={`rail${compact ? ' compact' : ''}`} data-testid="rail">
      <div className="rail-top">
        <button type="button" className="page-btn rail-open" onClick={() => runAction('open')} title={`Open logs (${keyHint('open')})`} aria-label="Open logs">
          <Icon name="folder" size={15} />
          <span className="rail-text">Open logs</span>
        </button>
        <FileMenu />
      </div>
      <div className="rail-logs scroll">
        {logs.map((l) => {
          const faded = isFaded(l.id, st);
          return (
            <div
              key={l.id}
              className={`log-chip${l.visible ? '' : ' hidden-log'}${focus?.id === l.id ? ' picked' : ''}${faded ? ' faded' : ''}`}
              data-testid="log-chip"
            >
              <button
                type="button"
                className="dot-btn"
                onClick={() => setLogVisible(l.id, !l.visible)}
                title={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
                aria-label={l.visible ? `Hide ${l.name}` : `Show ${l.name}`}
              >
                <span className="dot" style={{ background: l.visible ? l.color : 'transparent', borderColor: l.color }} />
              </button>
              <button
                type="button"
                className="chip-name"
                aria-pressed={focus?.id === l.id}
                onClick={() => toggleFocusLog(l.id)}
                title={`${l.fileName} (${fileSize(l.size)})\n${focus?.id === l.id ? 'Bring the other matches back' : 'Fade the other matches'}`}
              >
                <span className="rail-text chip-simple">{l.name}</span>
                <span className="rail-text chip-full">{l.fullName}</span>
                <span className="chip-number">{l.name.replace(/\D+/g, '')}</span>
              </button>
              <button type="button" className="chip-btn" onClick={() => removeLog(l.id)} title={`Close ${l.name}`} aria-label={`Close ${l.name}`}>
                <Icon name="close" size={11} />
              </button>
            </div>
          );
        })}
        <LoadingChips />
        {logs.length > 1 && (
          <button type="button" className="rail-closeall" onClick={() => closeAll()} title="Close all logs" data-testid="close-all-logs">
            <Icon name="close" size={11} />
            <span className="rail-text">Close all</span>
          </button>
        )}
      </div>
      <nav aria-label="Pages">
        <div className="rail-line" />
        {PAGES.filter((p) => p.question).map(page)}
        <div className="rail-line" />
        {PAGES.filter((p) => !p.question).map(page)}
      </nav>
      <div className="rail-foot">
        <button type="button" onClick={() => openSettings()} title={`Settings (${keyHint('settings')})`} aria-label="Settings" data-testid="settings-btn">
          <Icon name="gear" size={15} />
          <span className="rail-text">Settings</span>
        </button>
        <button
          type="button"
          onClick={() => uiStore.set({ helpOpen: true })}
          title={`The guide, shortcuts and tips (${keyHint('help')}; the guide: ${keyHint('guide')})`}
          aria-label="Help"
          data-testid="help-btn"
        >
          <Icon name="help" size={15} />
          <span className="rail-text">Help</span>
        </button>
      </div>
    </aside>
  );
}

function LoadingChips() {
  const loading = useStore(sessionStore, (s) => s.loadingItems);
  return (
    <>
      {loading.map((it) => (
        <div key={it.id} className="log-chip loading-chip" title={it.name}>
          <span className="load-name rail-text">{it.name.replace(/\.wpilog$/i, '')}</span>
          <span className="load-stage rail-text">
            {STAGE_LABEL[it.stage]}
            {it.stage === 'index' ? ` ${Math.round(it.fraction * 100)}%` : '…'}
          </span>
          <span className={`load-bar${it.stage === 'index' ? '' : ' busy'}`}>
            <span style={{ width: `${it.stage === 'index' ? Math.round(it.fraction * 100) : 100}%` }} />
          </span>
        </div>
      ))}
    </>
  );
}

function FileMenu() {
  const logs = useStore(sessionStore, (s) => s.logs);
  const alignMode = useStore(sessionStore, (s) => s.alignMode);
  const potato = useStore(settingsStore, (s) => s.potato);
  return (
    <MenuButton label={<Icon name="more" size={15} />} className="rail-more" testId="file-menu" title="Export, line up the matches, Potato mode" wide>
      {(close) => (
        <>
          <MenuItem
            icon="report"
            label="Match report (PDF)…"
            hint={keyHint('matchReport')}
            disabled={!logs.length}
            testId="match-report"
            onClick={() => (close(), runAction('matchReport'))}
          />
          <MenuItem icon="download" label="Export CSV…" hint={keyHint('exportCsv')} disabled={!logs.length} onClick={() => (close(), runAction('exportCsv'))} />
          <MenuItem icon="image" label="Copy panel as image" hint={keyHint('copyImage')} onClick={() => (close(), runAction('copyImage'))} />
          {logs.length > 1 && (
            <>
              <MenuSeparator />
              <MenuLabel>Line the matches up by</MenuLabel>
              {ALIGN_MODES.map((m) => (
                <MenuItem key={m.id} label={m.label} checked={m.id === alignMode} onClick={() => (close(), setAlignMode(m.id))} />
              ))}
              <MenuLabel>First match</MenuLabel>
              {logs.map((l, i) => (
                <MenuItem key={l.id} label={`${l.name}, ${l.fullName}`} checked={i === 0} onClick={() => (close(), makePrimary(l.id))} />
              ))}
            </>
          )}
          <MenuSeparator />
          <MenuItem icon="potato" label="Potato mode" checked={potato} hint={keyHint('potato')} testId="potato-btn" onClick={() => (close(), togglePotato())} />
          <MenuItem icon="close" label="Close all logs" disabled={!logs.length} onClick={() => (close(), runAction('closeAll'))} />
        </>
      )}
    </MenuButton>
  );
}
