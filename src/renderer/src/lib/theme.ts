/**
 * Theme palettes. One object per theme feeds both the CSS variables (set on
 * the root element) and the canvas drawing code, which calls T() each frame.
 */
import { settingsStore, type ThemeId, type ModeColors } from '../state/settings';
import { withAlpha, type Tone } from './colors';

export interface Palette {
  id: ThemeId;
  bg: string;
  bg2: string;
  bg3: string;
  line: string;
  fg: string;
  fg2: string;
  /** Maximum-contrast text (white). */
  strong: string;
  /** Interface accent (focus, lit controls, drop targets). Neutral, so color on screen always means data. */
  accent: string;
  /** Text on an accent-filled control. */
  onAccent: string;
  activeBg: string;
  hoverBg: string;
  warn: string;
  err: string;
  ok: string;
  errText: string;
  warnText: string;
  // canvas
  plotBg: string;
  grid: string;
  rowBg: string;
  selection: string;
  cursor: string;
  hoverCursor: string;
  legendBg: string;
  /** Text drawn on top of solid mode bands / state segments. */
  onBand: string;
  fieldBg: string;
  fieldLine: string;
  fieldGrid: string;
  /** Alpha used for mode shading behind graphs. */
  modeAlpha: number;
}

const PALETTES: Record<ThemeId, Palette> = {
  dark: {
    id: 'dark',
    bg: '#15171c',
    bg2: '#1b1e25',
    bg3: '#23262e',
    line: '#2e323b',
    fg: '#e8eaed',
    fg2: '#9aa0a6',
    strong: '#ffffff',
    accent: '#d5dbe3',
    onAccent: '#15171c',
    activeBg: '#3a404b',
    hoverBg: 'rgba(255,255,255,0.06)',
    warn: '#edc948',
    err: '#e15759',
    ok: '#59a14f',
    errText: '#ff9da7',
    warnText: '#f1d978',
    plotBg: '#1b1e25',
    grid: 'rgba(255,255,255,0.08)',
    rowBg: 'rgba(255,255,255,0.035)',
    selection: 'rgba(255,255,255,0.08)',
    cursor: '#ffffff',
    hoverCursor: 'rgba(255,255,255,0.45)',
    legendBg: 'rgba(20,22,28,0.84)',
    onBand: 'rgba(0,0,0,0.78)',
    fieldBg: '#2a2f3a',
    fieldLine: 'rgba(255,255,255,0.35)',
    fieldGrid: 'rgba(255,255,255,0.06)',
    modeAlpha: 0.13,
  },
  contrast: {
    id: 'contrast',
    bg: '#000000',
    bg2: '#0c0c0c',
    bg3: '#1c1c1c',
    line: '#777777',
    fg: '#ffffff',
    fg2: '#d6d6d6',
    strong: '#ffffff',
    accent: '#ffffff',
    onAccent: '#000000',
    activeBg: '#3d3d3d',
    hoverBg: 'rgba(255,255,255,0.14)',
    warn: '#ffe14d',
    err: '#ff6b6b',
    ok: '#6fe06f',
    errText: '#ff9a9a',
    warnText: '#ffe14d',
    plotBg: '#000000',
    grid: 'rgba(255,255,255,0.22)',
    rowBg: 'rgba(255,255,255,0.08)',
    selection: 'rgba(255,255,255,0.16)',
    cursor: '#ffffff',
    hoverCursor: 'rgba(255,255,255,0.7)',
    legendBg: 'rgba(0,0,0,0.92)',
    onBand: '#000000',
    fieldBg: '#161616',
    fieldLine: 'rgba(255,255,255,0.7)',
    fieldGrid: 'rgba(255,255,255,0.14)',
    modeAlpha: 0.24,
  },
};

export const THEME_LABELS: [ThemeId, string][] = [
  ['dark', 'Dark'],
  ['contrast', 'High contrast'],
];

/** The current palette (cheap: one store read). */
export function T(): Palette {
  return PALETTES[settingsStore.get().theme] ?? PALETTES.dark;
}

export function modeSolid(mode: keyof ModeColors | string): string {
  const m = settingsStore.get().modeColors as unknown as Record<string, string>;
  return m[mode] ?? m.disabled;
}

/** Translucent mode color for shading behind graphs. */
export function modeFill(mode: string): string {
  const p = T();
  return withAlpha(modeSolid(mode), mode === 'estop' ? p.modeAlpha * 2.2 : mode === 'disabled' ? p.modeAlpha * 0.7 : p.modeAlpha);
}

/** A color between two palette colors: 0 is `a`, 1 is `b`. */
function between(a: string, b: string, f: number): string {
  const n = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(n(a, i) + (n(b, i) - n(a, i)) * f)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/**
 * The greys a match's mechanisms are drawn in, the biggest first and the lightest, then "everything
 * else". Grey, because on the pages a color always means a match.
 */
export function mechanismShades(): { ranked: string[]; rest: string } {
  const p = T();
  return { ranked: [between(p.fg, p.bg, 0), between(p.fg, p.bg, 0.34), between(p.fg, p.bg, 0.55)], rest: between(p.fg, p.bg, 0.75) };
}

/**
 * Each kind of event has a color of its own, so a glance at the timeline tells a brownout from an
 * error, a warning, an alert, a loop overrun or a lost connection. Red stays the brownout's.
 */
export function eventColor(kind: string): string {
  switch (kind) {
    case 'brownout':
      return '#ef4c4c';
    case 'error':
      return '#ff8a3d';
    case 'warning':
      return '#f2c94c';
    case 'alert':
      return '#f06cae';
    case 'overrun':
      return '#3ec7b0';
    case 'disconnect':
      return '#a78bfa';
    case 'vision':
      return '#5fa8ff';
    default:
      return T().fg2;
  }
}

/** The printed colors of an Xbox pad's face letters (A green, B red, X blue, Y yellow), so the drawing looks like the pad. */
export function xboxLetterColor(letter: string): string {
  switch (letter) {
    case 'A':
      return '#6cc04a';
    case 'B':
      return '#e5534b';
    case 'X':
      return '#4f9be8';
    default:
      return '#f0c419';
  }
}

export function toneColor(tone: Tone): string {
  const p = T();
  switch (tone) {
    case 'muted':
      return p.fg2;
    case 'err':
      return p.err;
    case 'warn':
      return p.warn;
    case 'orange':
      return '#f28e2b';
    case 'pink':
      return '#ff9da7';
    case 'purple':
      return '#c39bd3';
  }
}

export function severityColor(sev: string): string {
  const p = T();
  return sev === 'error' ? p.err : sev === 'warning' ? p.warn : p.fg2;
}

export function applyTheme(): void {
  const p = T();
  const root = document.documentElement;
  const set = (k: string, v: string) => root.style.setProperty(k, v);
  set('--bg', p.bg);
  set('--bg2', p.bg2);
  set('--bg3', p.bg3);
  set('--line', p.line);
  set('--fg', p.fg);
  set('--fg2', p.fg2);
  set('--strong', p.strong);
  set('--accent', p.accent);
  set('--active-bg', p.activeBg);
  set('--hover-bg', p.hoverBg);
  set('--warn', p.warn);
  set('--err', p.err);
  set('--ok', p.ok);
  set('--err-text', p.errText);
  set('--warn-text', p.warnText);
  set('--accent-soft', withAlpha(p.accent, 0.2));
  set('--on-accent', p.onAccent);
  set('--lit', p.accent);
  set('--on-lit', p.onAccent);
  root.dataset.theme = p.id;
  root.style.colorScheme = 'dark';
}

let last = '';
export function startTheme(): void {
  applyTheme();
  settingsStore.subscribe((s) => {
    if (s.theme !== last) {
      last = s.theme;
      applyTheme();
    }
  });
}
