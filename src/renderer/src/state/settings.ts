/**
 * User settings: appearance, keybind overrides, performance and behavior
 * switches. Persisted to localStorage; canvases and CSS read the theme
 * through lib/theme.ts.
 */
import { createStore } from './store';

/** Brownout is dark only: dark, or high contrast (also dark). A light theme existed until 2026-12-01. */
export type ThemeId = 'dark' | 'contrast';

export interface ModeColors {
  disabled: string;
  auto: string;
  teleop: string;
  test: string;
  estop: string;
}

export interface Settings {
  theme: ThemeId;
  /** One color per open log, in the order logs are opened. */
  logColors: string[];
  modeColors: ModeColors;
  /** Action id -> key combo. Only overrides of the defaults; '' means unbound. */
  keybinds: Record<string, string>;
  /** Low-detail rendering for slow machines or very dense data. */
  potato: boolean;
  /** Offer Potato mode when frames are slow. */
  offerPotato: boolean;
  /** Let graphs and the field pan/zoom/scrub the shared time (off: only the timeline bar does). */
  panelsMoveTime: boolean;
  /** Reopen the last session's logs on launch. */
  restoreSession: boolean;
  /** Always use compact view (off: only panels and windows that are narrow). */
  compact: boolean;
}

/**
 * Log colors stay clear of every other meaning on screen: no red (problems, red alliance), no amber
 * (warnings), no plain green (good), no alliance blue, and none of the mode colors (orange, deep blue).
 */
export const DEFAULT_LOG_COLORS = ['#5aa9e6', '#d47fd0', '#3fbf9b', '#9b8cf0', '#c9a66b', '#5cc6d0', '#a3b45a', '#e48aa8'];
/**
 * Auto is orange and teleop a deep blue, so the two are told apart at a glance (auto is also striped, for
 * anyone who cannot tell the hues apart). Disabled is a quiet grey, an E-stop red.
 */
export const DEFAULT_MODE_COLORS: ModeColors = { disabled: '#555b65', auto: '#e8893a', teleop: '#3a6fb5', test: '#9a7fd1', estop: '#e15759' };

/** Defaults of earlier versions: settings still holding them move to the current defaults. */
const OLD_LOG_COLORS = [['#4f9ef7', '#f28e2b', '#59a14f', '#e15759', '#b07aa1', '#edc948', '#76b7b2', '#ff9da7']];
const OLD_MODE_COLORS: ModeColors[] = [
  { disabled: '#6b6f78', auto: '#f5a623', teleop: '#4f9ef7', test: '#b07aa1', estop: '#e15759' },
  { disabled: '#555b65', auto: '#a7adb7', teleop: '#7b828d', test: '#948cab', estop: '#e15759' },
];
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x.toLowerCase() === b[i].toLowerCase());
const sameModes = (a: ModeColors, b: ModeColors) => (Object.keys(b) as (keyof ModeColors)[]).every((k) => a[k]?.toLowerCase() === b[k].toLowerCase());

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  logColors: DEFAULT_LOG_COLORS,
  modeColors: DEFAULT_MODE_COLORS,
  keybinds: {},
  potato: false,
  offerPotato: true,
  panelsMoveTime: false,
  restoreSession: true,
  compact: false,
};

const KEY = 'brownout.settings.v1';

function loadModes(saved: Partial<ModeColors> | undefined): ModeColors {
  const m = { ...DEFAULT_MODE_COLORS, ...(saved ?? {}) };
  return OLD_MODE_COLORS.some((o) => sameModes(m, o)) ? DEFAULT_MODE_COLORS : m;
}

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const p = JSON.parse(raw) as Partial<Settings>;
    return {
      ...DEFAULT_SETTINGS,
      ...p,
      logColors:
        Array.isArray(p.logColors) && p.logColors.length === DEFAULT_LOG_COLORS.length && !OLD_LOG_COLORS.some((o) => sameList(p.logColors!, o))
          ? p.logColors
          : DEFAULT_LOG_COLORS,
      modeColors: loadModes(p.modeColors),
      keybinds: p.keybinds ?? {},
      // the light theme is gone: anyone who had it gets dark
      theme: p.theme === 'contrast' ? 'contrast' : 'dark',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export const settingsStore = createStore<Settings>(load());

// another window saved them: take its copy, so this window never writes an older one back
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => e.key === KEY && settingsStore.set(load()));

settingsStore.subscribe((s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
});

export function updateSettings(patch: Partial<Settings>): void {
  settingsStore.set(patch);
}

export const isPotato = (): boolean => settingsStore.get().potato;
