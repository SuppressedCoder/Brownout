/**
 * The bar over the workbench and Robot setup: the field list toggle and the
 * page's name, and for the workbench its layouts (presets) and Add panel.
 */
import { sessionStore } from '../state/session';
import { useStore } from '../state/store';
import { settingsStore } from '../state/settings';
import { PRESETS } from '../lib/presets';
import {
  presetStore,
  presetLabel,
  requestPreset,
  savePresetAs,
  updateActivePreset,
  renamePreset,
  duplicatePreset,
  duplicateBuiltin,
  deletePreset,
  exportPresets,
  importPresets,
} from '../state/presets';
import { grid } from './Grid';
import { PANEL_TITLES, PANEL_CATALOG } from '../state/panels';
import { ToolButton, ToolGroup } from './Toolbar';
import { Icon, Caret } from './Icon';
import { MenuButton, MenuItem, MenuSeparator, MenuLabel } from './Menu';
import { runAction } from '../lib/actions';
import { keyHint } from '../lib/keybinds';
import { pageOf } from '../lib/pages';

export function WorkbenchBar() {
  const view = useStore(sessionStore, (s) => s.view);
  // re-render hints when keybinds change
  useStore(settingsStore, (s) => s.keybinds);
  return (
    <div className="page-bar">
      <ToolButton
        icon="menu"
        text="Field list"
        onClick={() => runAction('toggleSidebar')}
        title={`Show / hide the field list (${keyHint('toggleSidebar')})`}
        testId="sidebar-toggle"
      />
      <h1>{pageOf(view).name}</h1>
      {view === 'panels' && <Layouts />}
    </div>
  );
}

function Layouts() {
  const preset = useStore(presetStore, (s) => s);
  const label = presetLabel(preset);
  const activeUser = preset.active?.kind === 'user' ? preset.active.id : null;
  return (
    <span className="page-bar-right">
      <ToolGroup className="hdr-label">
        <span className="hdr-text">Layout</span>
        <MenuButton
          label={
            <span className="preset-name">
              {label} <Caret />
            </span>
          }
          className="preset-btn"
          testId="preset-menu"
          align="right"
          wide
          title="Switch layouts, or save the current one as a preset"
        >
          {(close) => (
            <>
              <MenuLabel>Built-in (find fields automatically)</MenuLabel>
              {PRESETS.map((p) => (
                <MenuItem
                  key={p.id}
                  label={p.name}
                  description={p.description}
                  checked={preset.active?.kind === 'builtin' && preset.active.id === p.id}
                  onClick={() => (close(), void requestPreset({ kind: 'builtin', id: p.id }))}
                  trailing={
                    <button className="chip-btn" title="Apply, then save a copy you can edit" onClick={() => (close(), void duplicateBuiltin(p.id))}>
                      <Icon name="copy" size={12} />
                    </button>
                  }
                />
              ))}
              <MenuLabel>My presets</MenuLabel>
              {preset.user.length === 0 && <div className="menu-empty">None yet. Arrange panels, then save the layout below.</div>}
              {preset.user.map((p) => (
                <MenuItem
                  key={p.name}
                  label={p.name}
                  checked={activeUser === p.name}
                  onClick={() => (close(), void requestPreset({ kind: 'user', id: p.name }))}
                  trailing={
                    <>
                      <button className="chip-btn" title="Rename" onClick={() => (close(), void renamePreset(p.name))}>
                        <Icon name="pencil" size={12} />
                      </button>
                      <button className="chip-btn" title="Duplicate" onClick={() => duplicatePreset(p.name)}>
                        <Icon name="copy" size={12} />
                      </button>
                      <button className="chip-btn" title="Delete" onClick={() => (close(), void deletePreset(p.name))}>
                        <Icon name="trash" size={12} />
                      </button>
                    </>
                  }
                />
              ))}
              <MenuSeparator />
              {activeUser && (
                <MenuItem
                  icon="refresh"
                  label={`Update “${activeUser}”`}
                  description="Overwrite it with the current layout"
                  disabled={!preset.modified}
                  onClick={() => (close(), updateActivePreset())}
                />
              )}
              <MenuItem
                icon="plus"
                label="Save current layout as preset…"
                disabled={!preset.hasPanels}
                hint={activeUser ? '' : keyHint('savePreset')}
                onClick={() => (close(), void savePresetAs())}
              />
              <MenuItem
                icon="download"
                label="Export presets…"
                description="Pick which ones go into a file to share"
                onClick={() => (close(), void exportPresets())}
              />
              <MenuItem icon="upload" label="Import presets…" onClick={() => (close(), void importPresets())} />
            </>
          )}
        </MenuButton>
      </ToolGroup>
      <ToolGroup>
        <MenuButton
          label={
            <>
              <Icon name="plus" />
              <span className="hdr-text">Add panel</span>
            </>
          }
          testId="add-panel"
          align="right"
          wide
          title="Add a panel to the grid"
        >
          {(close) => (
            <>
              <MenuLabel>Add a panel to the grid</MenuLabel>
              {PANEL_CATALOG.map((p) => (
                <MenuItem
                  key={p.type}
                  icon={p.icon}
                  label={PANEL_TITLES[p.type]}
                  description={p.description}
                  onClick={() => (close(), grid.addPanel(p.type))}
                />
              ))}
            </>
          )}
        </MenuButton>
      </ToolGroup>
    </span>
  );
}
