import { gridStore } from './lib/panelLinks';
import React from 'react';
import { createRoot } from 'react-dom/client';
import 'dockview-react/dist/styles/dockview.css';
import '@fontsource-variable/inter';
import './styles.css';
import { App } from './App';
import { timeStore, timeBounds } from './state/time';
import { sessionStore } from './state/session';
import { settingsStore } from './state/settings';
import { panelStore } from './state/panels';
import { presetStore } from './state/presets';
import { uiStore } from './state/ui';
import { profileStore } from './state/profiles';
import { videoStore } from './state/videos';
import { seekStats, chaseSeek } from './lib/videoSeek';
import { powerSplitStore } from './lib/powerColumns';
import { timelinePage } from './components/PageTimeline';
import { timelineEvents } from './components/Timeline';
import { controllerCallouts } from './panels/ControllerPanel';
import { fillTextMid } from './lib/draw';

// Handle for the UI test script and for poking at state from DevTools.
(window as unknown as { __brownout: unknown }).__brownout = {
  timeStore,
  sessionStore,
  settingsStore,
  panelStore,
  presetStore,
  uiStore,
  profileStore,
  videoStore,
  /** Panel numbers and the grid's areas (lib/panelLinks.ts). */
  gridStore,
  /** The range the timeline covers right now (the match or the whole log). */
  timeBounds,
  /** Video seeks asked for and actually issued (lib/videoSeek.ts). */
  seekStats,
  chaseSeek,
  /** Which mechanism the power page splits into its motors. */
  powerSplitStore,
  /** The pages' timeline as last drawn: its time range, plot edges and finding badges. */
  timelinePage,
  /** The timeline's events lane as last drawn: badges, what each holds, the open readout. */
  timelineEvents,
  /** The callouts a controller panel drew last: control id, name and the label's center. */
  controllerCallouts,
  fillTextMid,
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
