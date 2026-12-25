/**
 * The help sheet: the guide (docs/features.md, components/Guide.tsx) and the
 * shortcuts and tips. The keyboard list is generated from the action
 * registry, so it always matches the keybinds.
 */
import { uiStore } from '../state/ui';
import { settingsStore } from '../state/settings';
import { useStore } from '../state/store';
import { ACTIONS, type ActionGroup } from '../lib/actions';
import { formatCombo, keyFor } from '../lib/keybinds';
import { openSettings } from '../state/ui';
import { Icon } from './Icon';
import { Guide } from './Guide';

export function Help() {
  useStore(settingsStore, (s) => s.keybinds);
  const moveTime = useStore(settingsStore, (s) => s.panelsMoveTime);
  const close = () => uiStore.set({ helpOpen: false });
  const tab = useStore(uiStore, (s) => s.helpTab);
  const groups: ActionGroup[] = ['Playback', 'Navigate', 'Zoom', 'Edit', 'Files & layout', 'View', 'Robot'];
  const mouse: [string, string][] = [
    ['Timeline: press / drag in the lanes', 'Place / scrub the cursor; it snaps to mode changes and bookmarks (hold Alt: no snap)'],
    ['Timeline: drag the time scale, or middle-drag', 'Pan'],
    ['Timeline: wheel', 'Zoom time around the pointer (Shift+wheel pans)'],
    ['Timeline: Shift+drag', 'Select a time range (statistics, export, zoom-to-selection, loop); drag its edges to adjust'],
    ['Overview strip: drag a grip / the middle', 'Resize / move the visible range'],
    ['Overview strip: click “Match”', 'Switch between the match and the whole log'],
    ['Timeline: Alt+drag a log’s mode lane', 'Nudge that log’s alignment by hand'],
    ['Timeline: double-click', 'Show everything the timeline covers'],
    ['Timeline: drag / double-click its top edge', 'Resize / automatic height'],
    ['Timeline: Alt+click a track label', 'Remove that track (or all bookmarks)'],
    ['Controller: double-click a label beside the pad', 'Name what that button does (Intake, Shoot); saved in the robot profile'],
    ['Timeline: hover an event badge', 'List every event in it (time, kind, message); the number on a badge is how many it holds'],
    ['Transport: click “t =”', 'Type a time to jump to'],
    ['Graph: wheel', moveTime ? 'Zoom time; Ctrl+wheel zooms the value axis' : 'Zoom the value axis around the pointer'],
    ['Graph: wheel or drag on an axis', 'Zoom / pan just that axis'],
    ['Graph: double-click', 'Back to auto-fit'],
    ['Graph: Shift+drag', 'Select a time range'],
    ['2D field: wheel / drag / double-click', 'Zoom / pan / fit (free: zoom out and pan past the field)'],
    ['Video: wheel / drag / double-click on the picture', 'Zoom / pan / fit, like the 2D field (also in the sync view)'],
    ['2D field: Display', 'Field picture, camera lines to AprilTags, tags-seen tracks; hide robot names, all parts or single parts'],
    [
      'Video: Sync, Open the sync view',
      'Pair a video frame with a log moment (wheel zooms the video to single frames); pair a second, late moment if the video drifts',
    ],
    ['Commands: click a run', 'Jump to where that command started'],
    ['Any number box', 'Type math instead of a number: 0.09448 * 360, (27 + 3) / 39.37, sqrt(2) / 2. Click into it later to edit that math again'],
    ['Inspector: click a value or a field name', 'Copy it'],
    ['Commands: click a name', "Go to that command's next run (Shift+click: the one before)"],
    ['Any panel: hover its top-right corner', 'Copy the panel as an image'],
    ['Field tree: drag a field', 'Onto a panel to add it; onto an empty grid to create the best panel; onto the timeline for a track'],
    ['Field box: click and type', 'Tab finishes the name; arrows and Enter pick from the list of fields that fit'],
    ['Panel strip: drop a field on a chip / its edge / + Field', 'Swap that field (it keeps its line and axis) / add it beside / add it at the end'],
    ['Panel strip: click +N more', "Open the panel's options view: the panel large on the left, every field and option on the right (Esc closes it)"],
    ['Every number: double-click a motor', 'Name it ("Front left drive" instead of "Channel 3"); saved in the robot profile'],
    ['Every number: click a subsystem', 'Fold or unfold its motors'],
    ['Was power OK?: click a mechanism with an arrow', 'Split it into its motors; click again to join them'],
    ['Was power OK?: point at a chart', 'Every mechanism’s current, or the battery voltage, at that moment'],
    ['Timeline under a page: drag / click a badge', 'Move through the match / go to what stands out'],
    ['A small i', 'Point at it (or tab to it) for what a number means'],
    ['Graph: drop a field on its left or right half', 'Add it on that axis'],
    ['Field list: point at a field / a panel tab', 'Lights the panels showing it / the fields that panel shows'],
    ['In panels: click a section’s header', 'Minimize it (remembered); click again to bring it back'],
    ['In panels: drag a row onto another section / a row / a row’s edge', 'Add it to that panel / swap that field / put it above or below (reorder)'],
    ['Field tree: double-click a field', 'Add it to the active panel'],
    ['Field search: type the start of a type, then Tab', 'Filter by that type (Pose2d, boolean…); Backspace on an empty search removes it'],
    ['Field tree: drag its right edge', 'Make the sidebar wider (double-click: default width)'],
    ['Panel tab: double-click', 'Fill the grid with that panel; again to put it back'],
    ['Robot editor: drag the round pivot marker', 'Move where a part turns (Alt-drag when it sits at the part’s center)'],
    ['Robot editor: wheel / drag empty space / double-click empty space', 'Zoom / move the view / fit the robot'],
    ['Left column: click a match / its colored square', 'Fade the other matches (again: bring them back) / hide or show it'],
  ];
  return (
    <div className="modal-backdrop" onMouseDown={close}>
      <div
        className={`modal help${tab === 'guide' ? ' guide-open' : ''}`}
        role="dialog"
        aria-label="Guide, shortcuts and tips"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <span className="help-tabs">
            <button className={`tool-btn${tab === 'guide' ? ' active' : ''}`} onClick={() => uiStore.set({ helpTab: 'guide' })} data-testid="help-tab-guide">
              Guide
            </button>
            <button className={`tool-btn${tab === 'keys' ? ' active' : ''}`} onClick={() => uiStore.set({ helpTab: 'keys' })} data-testid="help-tab-keys">
              Shortcuts &amp; tips
            </button>
          </span>
          <span className="toolbar-spacer" />
          <button
            className="link-btn"
            onClick={() => {
              close();
              openSettings('keybinds');
            }}
          >
            Edit keybinds…
          </button>
          <button onClick={close} title="Close">
            <Icon name="close" size={12} />
          </button>
        </div>
        {tab === 'guide' ? (
          <Guide />
        ) : (
          <div className="scroll help-body">
            <div className="help-cols">
              <div>
                {groups.map((g) => (
                  <div key={g}>
                    <h4>{g}</h4>
                    <table className="kv">
                      <tbody>
                        {ACTIONS.filter((a) => a.group === g).map((a) => (
                          <tr key={a.id}>
                            <th className="mono">{formatCombo(keyFor(a))}</th>
                            <td>{a.label}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
              <div>
                <h4>Mouse</h4>
                <table className="kv">
                  <tbody>
                    {mouse.map(([k, v]) => (
                      <tr key={k}>
                        <th>{k}</th>
                        <td>{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <h4>Comparing logs</h4>
                <p className="hint">
                  “Auto start” puts t = 0 at the start of autonomous in every log, so matches from different days line up. “Wall clock” lines up files from the
                  same match. In a graph, choose overlay (one color per log, one line style per field), stacked lanes, or A − B.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
