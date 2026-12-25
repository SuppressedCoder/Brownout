/** Color helpers that don't depend on the theme. Theme-dependent colors live in lib/theme.ts. */
import type { IconName } from './icons';

export const MODE_LABEL: Record<string, string> = { disabled: 'Disabled', auto: 'Auto', teleop: 'Teleop', test: 'Utility', estop: 'E-stop' };

/** Red and amber mean a problem; everything that only marks a moment is muted. */
export type Tone = 'err' | 'warn' | 'muted' | 'orange' | 'pink' | 'purple';

/** How each kind of event is marked on the timeline and in lists: one of the app's icons, in a tone. */
export const EVENT_GLYPHS: Record<string, { icon: IconName; tone: Tone; label: string }> = {
  brownout: { icon: 'bolt', tone: 'err', label: 'Brownout' },
  reboot: { icon: 'refresh', tone: 'muted', label: 'Program start' },
  overrun: { icon: 'clock', tone: 'warn', label: 'Loop overrun' },
  error: { icon: 'error', tone: 'err', label: 'Error' },
  warning: { icon: 'warning', tone: 'warn', label: 'Warning' },
  alert: { icon: 'alert', tone: 'warn', label: 'Alert' },
  disconnect: { icon: 'disconnect', tone: 'warn', label: 'Disconnect' },
  vision: { icon: 'target', tone: 'muted', label: 'Position and vision' },
};

/** Line dash per field index so overlaid logs keep one color per log and one style per field. */
export const FIELD_DASHES: number[][] = [[], [6, 4], [2, 3], [8, 3, 2, 3], [1, 2]];

export function withAlpha(hex: string, alpha: number): string {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

/** Text or icon color that reads on a fill of this color: near-black on light fills, near-white on dark ones. */
export function inkOn(hex: string, alpha = 0.85): string {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return `rgba(0,0,0,${alpha})`;
  const lin = (c: string) => {
    const v = parseInt(c, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
  // the luminance where black and white text have the same contrast
  return lum > 0.179 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
}

/** A stable color for a string (state tracks). */
export function stringColor(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return `hsl(${hue} 55% 55%)`;
}
