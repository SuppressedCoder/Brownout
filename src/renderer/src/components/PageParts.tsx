/**
 * What every page is made of, so they all look and behave the same: the page
 * title, a section title, the small "i", the two-way switch, a match's name
 * with its color, and a time you can click.
 *
 * Titles have no explanatory line under them. What needs explaining goes in
 * an `Info`, which opens on pointing, clicking or keyboard focus.
 */
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { formatClock } from '@core/alignment';
import type { LogEntry } from '../state/session';
import { gotoTime } from '../state/time';
import type { IconName } from '../lib/icons';
import { Icon } from './Icon';

/** The one place for an explanation: a small i that opens when pointed at, clicked or focused. */
export function Info({ children, testId = 'info' }: { children: ReactNode; testId?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  // drawn over the page (a portal), so nothing it sits in can clip it, and kept inside the window
  const place = useCallback(() => {
    const a = ref.current?.getBoundingClientRect();
    const t = tip.current;
    if (!a || !t) return;
    const left = Math.max(8, Math.min(a.left - 8, window.innerWidth - t.offsetWidth - 8));
    const below = a.bottom + 6 + t.offsetHeight < window.innerHeight - 8;
    t.style.left = `${Math.round(left)}px`;
    t.style.top = `${Math.round(below ? a.bottom + 6 : a.top - 6 - t.offsetHeight)}px`;
  }, []);
  useLayoutEffect(() => {
    if (open) place();
  });
  return (
    <>
      <button
        type="button"
        className="info-btn"
        ref={ref}
        aria-label="Explain"
        aria-describedby={open ? id : undefined}
        data-testid={testId}
        onPointerEnter={() => setOpen(true)}
        onPointerLeave={() => setOpen(document.activeElement === ref.current)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
      >
        <Icon name="info" size={15} />
      </button>
      {open &&
        createPortal(
          <span role="tooltip" id={id} ref={tip} className="info-tip">
            {children}
          </span>,
          document.body,
        )}
    </>
  );
}

/** A page: its title (with an optional i), its buttons on the right, and the content under them. */
export function Page({
  title,
  info,
  actions,
  children,
  testId,
}: {
  title: string;
  info?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  testId: string;
}) {
  return (
    <main className="page scroll" data-testid={testId}>
      <header className="page-head">
        <h1 data-testid="page-title">{title}</h1>
        {info && <Info testId="page-info">{info}</Info>}
        <span className="page-actions">{actions}</span>
      </header>
      {children}
    </main>
  );
}

export function SectionHead({ title, info, children }: { title: ReactNode; info?: ReactNode; children?: ReactNode }) {
  return (
    <div className="sec-head">
      <h2>{title}</h2>
      {info && <Info>{info}</Info>}
      {children && <span className="sec-right">{children}</span>}
    </div>
  );
}

/** The app's button on a page. It only does something: it is never lit. */
export function Btn({
  icon,
  children,
  onClick,
  title,
  disabled,
  testId,
  small,
}: {
  icon?: IconName;
  children: ReactNode;
  onClick: () => void;
  title?: string;
  disabled?: boolean;
  testId?: string;
  small?: boolean;
}) {
  return (
    <button type="button" className={`page-btn${small ? ' small' : ''}`} onClick={onClick} title={title} disabled={disabled} data-testid={testId}>
      {icon && <Icon name={icon} size={15} />}
      <span>{children}</span>
    </button>
  );
}

/** One choice out of a few, all visible, the chosen one lit. */
export function Switch<V extends string>({
  value,
  options,
  onChange,
  label,
  testId,
}: {
  value: V;
  options: [V, string][];
  onChange: (v: V) => void;
  label: string;
  testId?: string;
}) {
  return (
    <span className="seg" role="group" aria-label={label} data-testid={testId}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </span>
  );
}

/** A match by its color and simple name. */
export function LogTag({ log, className = '' }: { log: LogEntry; className?: string }) {
  return (
    <span className={`log-tag ${className}`} title={log.fullName}>
      <i style={{ background: log.color }} />
      {log.name}
    </span>
  );
}

/** A time of one log. Click it to go to that moment; the page stays. */
export function TimeButton({ log, t, children, className = 'time-btn' }: { log: LogEntry; t: number; children?: ReactNode; className?: string }) {
  const clock = formatClock(t + log.offset);
  return (
    <button type="button" className={className} onClick={() => gotoTime(t + log.offset)} title={`Go to ${clock} in ${log.name}`} data-testid="time-btn">
      {children ?? clock}
    </button>
  );
}

/** A name and its value on one line. */
export function KV({ k, children }: { k: ReactNode; children: ReactNode }) {
  return (
    <div className="pkv">
      <span>{k}</span>
      <span>{children}</span>
    </div>
  );
}
