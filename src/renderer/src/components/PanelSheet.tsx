/**
 * A panel's options sheet: everything about one panel in one place, opened
 * with one click (the 2D field's Display button, or "+N more" at the end of a
 * field strip that has run out of room). It lists all of the panel's fields,
 * one per line with their full names, and the panel's own options in groups.
 *
 * The sheet sits beside its panel and does not block the window: the panel
 * shows each change at once, and fields can still be dragged in from the
 * field list. Esc or the close button puts it away.
 */
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useStore } from '../state/store';
import { panelStore, PANEL_TITLES, type PanelSettings } from '../state/panels';
import { uiStore } from '../state/ui';
import { gridStore, panelNumber } from '../lib/panelLinks';
import { FieldList } from './FieldSlot';
import { AutoChips, useStripModel } from './FieldStrip';
import { FieldDisplayOptions } from '../panels/FieldPanel';
import { Icon } from './Icon';

const WIDTH = 340;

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
  const ref = useRef<HTMLDivElement>(null);
  const close = () => uiStore.set({ panelSheetFor: null });

  // beside the panel, on the side with more room; over the panel's right edge when neither side has room
  useLayoutEffect(() => {
    const el = ref.current;
    const panel = document.querySelector<HTMLElement>(`[data-panel="${CSS.escape(id)}"]`);
    if (!el) return;
    const place = () => {
      const r = panel?.getBoundingClientRect();
      if (!r || r.width === 0) {
        uiStore.set({ panelSheetFor: null });
        return;
      }
      const area = (document.querySelector('.body') ?? document.body).getBoundingClientRect();
      const vw = window.innerWidth;
      const left = r.left - area.left;
      const right = area.right - r.right;
      let x: number;
      let top = area.top + 6;
      if (Math.max(left, right) >= WIDTH + 8) x = right >= left ? r.right + 6 : r.left - WIDTH - 6;
      else {
        // over the panel: leave its field strip (and "+N more") uncovered
        x = Math.max(area.left + 6, r.right - WIDTH - 6);
        top = Math.max(top, r.top + 34);
      }
      el.style.left = `${Math.round(Math.max(6, Math.min(x, vw - WIDTH - 6)))}px`;
      el.style.top = `${Math.round(top)}px`;
      el.style.maxHeight = `${Math.round(area.bottom - top - 6)}px`;
    };
    place();
    const ro = new ResizeObserver(place);
    if (panel) ro.observe(panel);
    ro.observe(document.body);
    window.addEventListener('resize', place);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [id]);

  // Esc puts the sheet away (unless it is closing something inside it, such as + Field's search)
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
      <div className="sheet-note">Drag fields here from the field list, or press + Field and type. Drop on a field to swap it.</div>
    </section>
  );

  return (
    <div className="panel-sheet" ref={ref} role="dialog" aria-label={`${PANEL_TITLES[type]} options`} data-testid="panel-sheet" data-panel-sheet={id}>
      <div className="sheet-head">
        {n > 0 && <span className="pn">{n}</span>}
        <strong>{PANEL_TITLES[type]}</strong>
        <span className="toolbar-spacer" />
        <button className="sheet-close" onClick={close} title="Close (Esc)" aria-label="Close" data-testid="panel-sheet-close">
          <Icon name="close" size={12} />
        </button>
      </div>
      <div className="sheet-body">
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
  );
}
