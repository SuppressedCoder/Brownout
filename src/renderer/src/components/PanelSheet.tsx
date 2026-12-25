/**
 * A panel's options view: everything about one panel in one place, opened
 * with one click (the 2D field's Display button, or "+N more" at the end of a
 * field strip that has run out of room), like the video sync view.
 *
 * It covers the window: on the left the panel itself, large and live, so
 * each change shows at once; on the right the panel's own options in groups
 * and all of its fields, one per line with their full names. Done, Esc or a
 * click outside closes it.
 */
import { useEffect, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { panelStore, PANEL_TITLES, type PanelSettings } from '../state/panels';
import { uiStore } from '../state/ui';
import { gridStore, panelNumber } from '../lib/panelLinks';
import { FieldList } from './FieldSlot';
import { AutoChips, useStripModel } from './FieldStrip';
import { FieldDisplayOptions } from '../panels/FieldPanel';
import { StandalonePanel } from './Grid';

/** Options a kind of panel shows in its sheet, beside its fields. */
const OPTIONS: Partial<Record<PanelSettings['type'], (id: string) => ReactNode>> = {
  field: (id) => <FieldDisplayOptions id={id} />,
};

export function PanelSheetHost() {
  const id = useStore(uiStore, (u) => u.panelSheetFor);
  const panels = useStore(panelStore, (s) => s.panels);
  const exists = !!id && !!panels[id];
  useEffect(() => {
    if (id && !exists) uiStore.set({ panelSheetFor: null });
  }, [id, exists]);
  if (!id || !exists) return null;
  return <PanelSheet key={id} id={id} />;
}

function PanelSheet({ id }: { id: string }) {
  const type = useStore(panelStore, (s) => s.panels[id]?.type);
  const order = useStore(gridStore, (s) => s.order);
  const model = useStripModel(id);
  const close = () => uiStore.set({ panelSheetFor: null });

  // Esc closes the view (unless it is closing something inside it, such as + Field's search)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || uiStore.get().dialogs.length) return;
      const t = e.target as HTMLElement;
      if (t.closest('input:not([type=checkbox]):not([type=range]), select, textarea, .fsearch, .menu')) return;
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (!type) return null;
  const n = panelNumber(id, order);
  const options = OPTIONS[type]?.(id);
  const takesList = !!model && model.s.type !== 'stats';
  const fields = takesList && model && (
    <section className="sheet-section" data-testid="sheet-fields">
      <h4>
        Fields <span className="sheet-count">{model.items.length + model.auto.length}</span>
      </h4>
      {model.auto.length > 0 && (
        <>
          <div className="sheet-note">From the robot profile (click one to change it in Robot setup)</div>
          <div className="flist column">
            <AutoChips keys={model.auto} id={id} />
          </div>
          <div className="sheet-note">Added to this panel</div>
        </>
      )}
      <FieldList
        vertical
        items={model.items}
        spec={model.edit.spec}
        panel={id}
        onInsert={model.edit.insert}
        onReplace={model.edit.replace}
        onRemove={model.edit.remove}
        testId="sheet-list"
      />
      <div className="sheet-note">Press + Field and type (Tab completes the name), or drag fields onto the panel once this view is closed.</div>
    </section>
  );

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal panel-sheet-modal" role="dialog" aria-label={`${PANEL_TITLES[type]} options`} data-testid="panel-sheet" data-panel-sheet={id}>
        <div className="modal-head">
          {n > 0 && <span className="pn">{n}</span>}
          <strong>{PANEL_TITLES[type]}</strong>
          <span className="modal-sub">options</span>
          <span className="toolbar-spacer" />
          <button className="btn primary" onClick={close} title="Close (Esc)" data-testid="panel-sheet-close">
            Done
          </button>
        </div>
        <div className="psm-body">
          <div className="psm-preview" data-testid="panel-sheet-preview">
            <StandalonePanel id={id} />
          </div>
          <div className="psm-side sheet-body">
            {type === 'field' ? (
              <>
                {options}
                {fields}
              </>
            ) : (
              <>
                {fields}
                {options}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
