/**
 * Driver controller at the cursor: sticks, triggers, buttons and D-pad, one
 * drawing per log. Reads AdvantageKit's /DriverStation/Joystick<N>/... fields
 * or WPILib's DS:joystick<N>/... (see core/controller.ts). Xbox and PlayStation
 * pads are drawn as they look from the front; anything else is a plain list. The
 * drawing is picked from the controller's name unless the robot profile sets one.
 */
import { useCallback } from 'react';
import { panelStore, updatePanel, type ControllerSettings } from '../state/panels';
import { sessionStore, activeProfileId, type LogEntry } from '../state/session';
import { profileStore, profileById, updateProfile } from '../state/profiles';
import { timeStore } from '../state/time';
import { useStore } from '../state/store';
import { client } from '../worker/client';
import { useCanvas, type DrawContext } from '../lib/useCanvas';
import { indexAtOrBefore, type FieldInfo } from '@core/log';
import { controllerKeys, decodeButtons, decodePov, layoutFromName, PAD_MAPS, type ControllerKeys, type ControllerLayout } from '@core/controller';
import { T, xboxLetterColor, type Palette } from '../lib/theme';
import { withAlpha, inkOn } from '../lib/colors';
import { Toolbar, ToolSelect, ToolGroup } from '../components/Toolbar';
import { GuideLink } from '../components/Guide';

const keyCache = new WeakMap<FieldInfo[], Map<number, ControllerKeys | null>>();
function keysFor(log: LogEntry, index: number): ControllerKeys | null {
  let m = keyCache.get(log.fields);
  if (!m) keyCache.set(log.fields, (m = new Map()));
  if (!m.has(index)) {
    const set = new Set(log.fields.map((f) => f.key));
    m.set(
      index,
      controllerKeys((k) => set.has(k), index, log.era === '2027'),
    );
  }
  return m.get(index) ?? null;
}

interface PadState {
  buttons: boolean[];
  axes: number[];
  pov: { x: number; y: number } | null;
  name?: string;
}

function stateAt(log: LogEntry, keys: ControllerKeys, raw: number): PadState {
  const at = (key: string | undefined): unknown => {
    if (!key) return undefined;
    const s = client.peekSeries(log.id, key);
    if (!s) return undefined;
    const i = indexAtOrBefore(s.t, raw);
    return i < 0 ? undefined : s.v[i];
  };
  const axes = at(keys.axes);
  const povs = at(keys.povs);
  const name = at(keys.name);
  return {
    buttons: decodeButtons(at(keys.buttons)),
    axes: Array.isArray(axes) ? (axes as number[]).map((a) => (Number.isFinite(a) ? a : 0)) : [],
    pov: decodePov(Array.isArray(povs) ? povs[0] : povs, keys.povMode),
    name: typeof name === 'string' ? name : undefined,
  };
}

export function ControllerPanel({ id }: { id: string }) {
  const settings = useStore(panelStore, (s) => s.panels[id] as ControllerSettings);
  const logs = useStore(sessionStore, (s) => s.logs.filter((l) => l.visible));
  const profileId = useStore(sessionStore, () => activeProfileId());
  const profiles = useStore(profileStore, (s) => s.profiles);
  const profile = profiles.find((p) => p.id === profileId) ?? profileById(profileId);
  const draw = useCallback((dc: DrawContext) => drawControllers(dc, id), [id]);
  const ref = useCanvas(draw, [timeStore, sessionStore, panelStore, profileStore], [id]);
  const found = logs.some((l) => keysFor(l, settings.index));

  return (
    <div className="panel controller-panel">
      <Toolbar>
        <ToolSelect
          value={String(settings.index)}
          onChange={(v) => updatePanel<ControllerSettings>(id, { index: Number(v) })}
          options={[0, 1, 2, 3, 4, 5].map((n) => [String(n), `Controller ${n}`])}
          title="Driver Station slot (the port used in the robot code)"
        />
        <ToolGroup className="hdr-label">
          Layout
          <ToolSelect
            value={profile.controllerLayout}
            onChange={(v) => updateProfile(profile.id, { controllerLayout: v as ControllerLayout })}
            options={[
              ['auto', 'From its name'],
              ['xbox', 'Xbox'],
              ['playstation', 'PlayStation'],
              ['list', 'Plain list'],
            ]}
            title="Which controller to draw. From its name picks Xbox, PlayStation or the plain list from the name the Driver Station reports. Saved in the robot profile."
          />
        </ToolGroup>
        <ToolSelect
          low
          value={settings.source}
          onChange={(v) => updatePanel<ControllerSettings>(id, { source: v })}
          options={[['all', 'All logs'], ...logs.map((l) => [l.id, l.name] as [string, string])]}
          title="Which log(s) to show"
        />
      </Toolbar>
      <div className="canvas-host">
        <canvas ref={ref} />
        {logs.length > 0 && !found && (
          <div className="panel-placeholder">
            No controller {settings.index} in the open logs. AdvantageKit records controllers by itself; with WPILib DataLogManager, call{' '}
            <code>DriverStation.startDataLog(DataLogManager.getLog())</code> in the robot code.
            <GuideLink section="controller" />
          </div>
        )}
        {logs.length === 0 && <div className="panel-placeholder">Open a log to see the driver controller.</div>}
      </div>
    </div>
  );
}

function drawControllers(dc: DrawContext, id: string) {
  const { ctx, width, height } = dc;
  const pal = T();
  const settings = panelStore.get().panels[id] as ControllerSettings | undefined;
  if (!settings) return;
  const session = sessionStore.get();
  const time = timeStore.get();
  let logs = session.logs.filter((l) => l.visible && keysFor(l, settings.index));
  if (settings.source !== 'all') logs = logs.filter((l) => l.id === settings.source);
  if (!logs.length) return;
  const tCursor = time.hover ?? time.cursor ?? time.view[1];

  // the grid of cells that keeps each drawing largest (a pad is about 1.25 : 1)
  let best = { cols: 1, score: 0 };
  for (let cols = 1; cols <= logs.length; cols++) {
    const rows = Math.ceil(logs.length / cols);
    const score = Math.min(width / cols / 1.25, height / rows);
    if (score > best.score) best = { cols, score };
  }
  const cols = best.cols;
  const rows = Math.ceil(logs.length / cols);
  const cellW = width / cols;
  const cellH = height / rows;

  logs.forEach((log, n) => {
    const keys = keysFor(log, settings.index)!;
    const st = stateAt(log, keys, tCursor - log.offset);
    const chosen = profileById(log.profileId).controllerLayout;
    const layout = chosen === 'auto' ? layoutFromName(st.name) : chosen;
    const x0 = (n % cols) * cellW;
    const y0 = Math.floor(n / cols) * cellH;
    const cap = 30;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, cellW, cellH);
    ctx.clip();
    if (layout === 'list') drawList(ctx, pal, st, log.color, x0 + 10, y0 + 8, cellW - 20, cellH - cap - 12);
    else drawPad(ctx, pal, st, layout, log.color, x0 + 8, y0 + 6, cellW - 16, cellH - cap - 8);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '11px "Inter Variable", sans-serif';
    ctx.fillStyle = log.color;
    ctx.fillText(log.name, x0 + cellW / 2, y0 + cellH - cap + 2);
    ctx.fillStyle = pal.fg2;
    ctx.font = '10px "Inter Variable", sans-serif';
    ctx.fillText(st.name ?? `controller ${settings.index}`, x0 + cellW / 2, y0 + cellH - cap + 16, cellW - 12);
    ctx.restore();
  });
}

/** One cubic segment of an outline: two control points and the end point, in pad units. */
type Seg = [number, number, number, number, number, number];

/**
 * The right half of each pad's outline, seen from the front, from the middle of the top edge round
 * the right grip to the middle of the bottom edge (x 0..160, the pad's center line at x = 80).
 * The left half is its mirror image.
 */
const OUTLINE: Record<'xbox' | 'playstation', { start: [number, number]; segs: Seg[] }> = {
  // Xbox: a rounded top with the bumpers on the shoulders, short grips that turn inward
  xbox: {
    start: [80, 14],
    segs: [
      [100, 12, 122, 8, 138, 13],
      [150, 17, 156, 30, 158, 48],
      [161, 70, 160, 92, 152, 102],
      [146, 110, 132, 111, 126, 102],
      [120, 93, 114, 80, 104, 76],
      [94, 73, 86, 73, 80, 73],
    ],
  },
  // DualSense: a flat top with the touchpad between the shoulders, long grips that splay outward
  playstation: {
    start: [80, 9],
    segs: [
      [100, 9, 122, 8, 138, 12],
      [151, 15, 157, 27, 159, 44],
      [162, 66, 166, 92, 158, 106],
      [151, 115, 135, 114, 129, 104],
      [123, 94, 117, 84, 107, 80],
      [97, 77, 86, 77, 80, 77],
    ],
  },
};

/** Pad units: the drawing spans x 0..160 and y -16..112 (the triggers stick up above the top edge). */
const PAD_W = 160;
const PAD_TOP = -16;
const PAD_H = 128;

function outlinePath(kind: 'xbox' | 'playstation', P: (u: number, v: number) => [number, number]): Path2D {
  const { start, segs } = OUTLINE[kind];
  const path = new Path2D();
  path.moveTo(...P(start[0], start[1]));
  for (const [a, b, c, d, e, f] of segs) path.bezierCurveTo(...P(a, b), ...P(c, d), ...P(e, f));
  // back up the left side: each segment mirrored and reversed
  let prev: [number, number] = start;
  const pts: [number, number][] = [start, ...segs.map((g) => [g[4], g[5]] as [number, number])];
  for (let i = segs.length - 1; i >= 0; i--) {
    const [a, b, c, d] = segs[i];
    prev = pts[i];
    path.bezierCurveTo(...P(PAD_W - c, d), ...P(PAD_W - a, b), ...P(PAD_W - prev[0], prev[1]));
  }
  path.closePath();
  return path;
}

/** A gamepad as it looks from the front, fitted into the box (x, y, w, h), with what is pressed lit in the log's color. */
function drawPad(
  ctx: CanvasRenderingContext2D,
  pal: Palette,
  st: PadState,
  kind: 'xbox' | 'playstation',
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const map = PAD_MAPS[kind];
  const s = Math.min(w / PAD_W, h / PAD_H);
  if (s * PAD_W < 90) return;
  const ox = x + (w - s * PAD_W) / 2;
  const oy = y + (h - s * PAD_H) / 2 - PAD_TOP * s;
  const P = (u: number, v: number): [number, number] => [ox + u * s, oy + v * s];
  const on = (n: number | undefined) => n !== undefined && !!st.buttons[n - 1];
  const axis = (i: number) => st.axes[i] ?? 0;
  const ps = kind === 'playstation';
  const lit = color;
  const litInk = inkOn(color, 0.92);
  const well = pal.bg; // a button's face when not pressed
  const line = pal.fg2;
  const labels = s * 6 >= 7.5; // room for captions
  const font = (units: number, weight = 600) => `${weight} ${Math.max(7, units * s)}px "Inter Variable", sans-serif`;
  const caption = (text: string, u: number, v: number, units: number, fill: string) => {
    if (!labels) return;
    ctx.font = font(units);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fill;
    ctx.fillText(text, ...P(u, v));
  };
  ctx.lineJoin = 'round';

  // triggers peek above the bumpers; they fill from the bottom as they are pulled
  const trigger = (i: number, u: number, name: string) => {
    let v = axis(i);
    if (map.triggerBipolar) v = (v + 1) / 2;
    v = Math.max(0, Math.min(1, v));
    const [bx, by] = P(u, PAD_TOP + 2);
    const bw = 28 * s;
    const bh = 15 * s;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, [6 * s, 6 * s, 2 * s, 2 * s]);
    ctx.fillStyle = well;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = lit;
    ctx.fillRect(bx, by + bh * (1 - v), bw, bh * v);
    ctx.restore();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    caption(name, u + 14, PAD_TOP + 9.5, 6, v > 0.5 ? litInk : pal.fg2);
  };
  trigger(map.lt, 24, ps ? 'L2' : 'LT');
  trigger(map.rt, PAD_W - 24 - 28, ps ? 'R2' : 'RT');

  // bumpers along the shoulders
  const bumper = (n: number, u: number, name: string) => {
    const [bx, by] = P(u, 1);
    ctx.beginPath();
    ctx.roundRect(bx, by, 40 * s, 10 * s, [5 * s, 5 * s, 2 * s, 2 * s]);
    ctx.fillStyle = on(n) ? lit : well;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    caption(name, u + 20, 6.5, 6, on(n) ? litInk : pal.fg2);
  };
  bumper(map.lb, 16, ps ? 'L1' : 'LB');
  bumper(map.rb, PAD_W - 16 - 40, ps ? 'R1' : 'RB');

  // the body
  const body = outlinePath(kind, P);
  ctx.fillStyle = pal.bg3;
  ctx.fill(body);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.5;
  ctx.stroke(body);

  // a stick: the well, and the cap pushed the way the stick is (lit while clicked in)
  const stick = (xi: number, yi: number, press: number, u: number, v: number) => {
    const [cx, cy] = P(u, v);
    const r = 11 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = well;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    const dx = Math.max(-1, Math.min(1, axis(xi)));
    const dy = Math.max(-1, Math.min(1, axis(yi)));
    const px = cx + dx * r * 0.45;
    const py = cy + dy * r * 0.45;
    if (Math.hypot(dx, dy) > 0.05) {
      ctx.strokeStyle = lit;
      ctx.lineWidth = Math.max(1.5, 2 * s);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(px, py);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(px, py, r * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = on(press) ? lit : pal.bg2;
    ctx.fill();
    ctx.strokeStyle = Math.hypot(dx, dy) > 0.05 ? lit : line;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.stroke();
  };

  // the D-pad: one cross on an Xbox pad, four separate arrows on a PlayStation pad
  const dpad = (u: number, v: number) => {
    const [cx, cy] = P(u, v);
    const pressed = (dx: number, dy: number) => !!st.pov && ((dx !== 0 && st.pov.x === dx) || (dy !== 0 && st.pov.y === -dy));
    const arms: [number, number][] = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    ctx.lineWidth = 1;
    ctx.strokeStyle = line;
    if (ps) {
      for (const [dx, dy] of arms) {
        // an arrow pointing out: flat outer end, pointed inner end
        const pts: [number, number][] = [
          [-3.5, -12],
          [3.5, -12],
          [3.5, -6],
          [0, -2.5],
          [-3.5, -6],
        ];
        ctx.beginPath();
        pts.forEach(([a, b], k) => {
          // rotate (a, b) so that "up" points along (dx, dy)
          const rx = dx === 0 ? a * (dy < 0 ? 1 : -1) : b * -dx;
          const ry = dx === 0 ? b * (dy < 0 ? 1 : -1) : a * dx;
          const px = cx + rx * s;
          const py = cy + ry * s;
          if (k) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = pressed(dx, dy) ? lit : well;
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    const a = 4 * s; // half the arm width
    const L = 12 * s; // arm length from the center
    const cross = new Path2D();
    cross.moveTo(cx - a, cy - L);
    cross.lineTo(cx + a, cy - L);
    cross.lineTo(cx + a, cy - a);
    cross.lineTo(cx + L, cy - a);
    cross.lineTo(cx + L, cy + a);
    cross.lineTo(cx + a, cy + a);
    cross.lineTo(cx + a, cy + L);
    cross.lineTo(cx - a, cy + L);
    cross.lineTo(cx - a, cy + a);
    cross.lineTo(cx - L, cy + a);
    cross.lineTo(cx - L, cy - a);
    cross.lineTo(cx - a, cy - a);
    cross.closePath();
    ctx.fillStyle = well;
    ctx.fill(cross);
    ctx.fillStyle = lit;
    for (const [dx, dy] of arms) {
      if (!pressed(dx, dy)) continue;
      if (dx === 0) ctx.fillRect(cx - a, dy < 0 ? cy - L : cy + a, 2 * a, L - a);
      else ctx.fillRect(dx < 0 ? cx - L : cx + a, cy - a, L - a, 2 * a);
    }
    ctx.stroke(cross);
  };

  // face buttons: A B X Y in their printed colors, or the PlayStation symbols
  const face = (n: number, which: 'south' | 'east' | 'west' | 'north', u: number, v: number) => {
    const [cx, cy] = P(u, v);
    const r = 6 * s;
    const pressed = on(n);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = pressed ? lit : well;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (!ps) {
      const letter = { south: 'A', east: 'B', west: 'X', north: 'Y' }[which];
      ctx.font = font(7, 700);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pressed ? litInk : xboxLetterColor(letter);
      ctx.fillText(letter, cx, cy + 0.5);
      return;
    }
    ctx.strokeStyle = pressed ? litInk : pal.fg;
    ctx.lineWidth = Math.max(1, 1.1 * s);
    const k = 2.9 * s;
    ctx.beginPath();
    if (which === 'north') {
      ctx.moveTo(cx, cy - k * 1.05);
      ctx.lineTo(cx + k * 1.05, cy + k * 0.75);
      ctx.lineTo(cx - k * 1.05, cy + k * 0.75);
      ctx.closePath();
    } else if (which === 'east') ctx.arc(cx, cy, k, 0, Math.PI * 2);
    else if (which === 'west') ctx.rect(cx - k * 0.85, cy - k * 0.85, k * 1.7, k * 1.7);
    else {
      ctx.moveTo(cx - k, cy - k);
      ctx.lineTo(cx + k, cy + k);
      ctx.moveTo(cx + k, cy - k);
      ctx.lineTo(cx - k, cy + k);
    }
    ctx.stroke();
  };
  const faces = (u: number, v: number) => {
    face(map.south, 'south', u, v + 10);
    face(map.east, 'east', u + 10, v);
    face(map.west, 'west', u - 10, v);
    face(map.north, 'north', u, v - 10);
  };

  // a small center button: View / Menu, Create / Options
  const small = (n: number | undefined, u: number, v: number, bw: number, bh: number) => {
    const [cx, cy] = P(u, v);
    ctx.beginPath();
    ctx.roundRect(cx - (bw * s) / 2, cy - (bh * s) / 2, bw * s, bh * s, (Math.min(bw, bh) * s) / 2);
    ctx.fillStyle = on(n) ? lit : well;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  if (ps) {
    // touchpad between the shoulders (pressing it is a button)
    const [tx, ty] = P(56, 11);
    ctx.beginPath();
    ctx.roundRect(tx, ty, 48 * s, 26 * s, [2 * s, 2 * s, 8 * s, 8 * s]);
    ctx.fillStyle = on(map.touchpad) ? withAlpha(lit, 0.55) : pal.bg2;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    small(map.back, 50, 19, 3.5, 8); // Create
    small(map.start, 110, 19, 3.5, 8); // Options
    dpad(36, 40);
    faces(124, 40);
    stick(map.lx, map.ly, map.ls, 57, 64);
    stick(map.rx, map.ry, map.rs, 103, 64);
    // PS button between the sticks
    const [gx, gy] = P(80, 62);
    ctx.beginPath();
    ctx.arc(gx, gy, 4 * s, 0, Math.PI * 2);
    ctx.fillStyle = on(map.guide) ? lit : well;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.stroke();
  } else {
    // the Xbox button (the robot cannot see it, so it is only outlined), View and Menu below it
    const [gx, gy] = P(80, 26);
    ctx.beginPath();
    ctx.arc(gx, gy, 6.5 * s, 0, Math.PI * 2);
    ctx.strokeStyle = line;
    ctx.lineWidth = 1;
    ctx.stroke();
    small(map.back, 68, 40, 7, 5); // View
    small(map.start, 92, 40, 7, 5); // Menu
    stick(map.lx, map.ly, map.ls, 38, 40);
    dpad(58, 64);
    stick(map.rx, map.ry, map.rs, 102, 64);
    faces(122, 40);
  }
}

/** Axes as bars and buttons as numbered squares, for controllers without a drawing. */
function drawList(ctx: CanvasRenderingContext2D, pal: Palette, st: PadState, color: string, x: number, y: number, w: number, h: number) {
  ctx.font = '10px ui-monospace, Menlo, monospace';
  ctx.textBaseline = 'middle';
  const rowH = Math.max(12, Math.min(18, (h * 0.6) / Math.max(1, st.axes.length)));
  st.axes.forEach((a, i) => {
    const cy = y + i * rowH + rowH / 2;
    ctx.fillStyle = pal.fg2;
    ctx.textAlign = 'left';
    ctx.fillText(`axis ${i}`, x, cy);
    const bx = x + 48;
    const bw = w - 48 - 44;
    ctx.fillStyle = pal.bg3;
    ctx.fillRect(bx, cy - 3, bw, 6);
    const v = Math.max(-1, Math.min(1, a));
    ctx.fillStyle = color;
    ctx.fillRect(bx + bw / 2, cy - 3, (v * bw) / 2, 6);
    ctx.fillStyle = pal.fg2;
    ctx.fillRect(bx + bw / 2, cy - 5, 1, 10);
    ctx.fillStyle = pal.fg;
    ctx.textAlign = 'right';
    ctx.fillText(a.toFixed(2), x + w, cy);
  });
  const top = y + st.axes.length * rowH + 8;
  const count = Math.max(st.buttons.length ? Math.min(st.buttons.length, 32) : 0, 0);
  const size = Math.max(14, Math.min(22, w / 17));
  const perRow = Math.max(1, Math.floor(w / (size + 3)));
  for (let i = 0; i < count; i++) {
    const bx = x + (i % perRow) * (size + 3);
    const by = top + Math.floor(i / perRow) * (size + 3);
    if (by + size > y + h) break;
    ctx.fillStyle = st.buttons[i] ? color : pal.bg3;
    ctx.fillRect(bx, by, size, size);
    ctx.fillStyle = st.buttons[i] ? pal.bg : pal.fg2;
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), bx + size / 2, by + size / 2 + 0.5);
  }
  const povY = top + Math.ceil(count / perRow) * (size + 3) + 8;
  if (povY < y + h) {
    ctx.fillStyle = pal.fg2;
    ctx.textAlign = 'left';
    const dir = st.pov
      ? `${st.pov.y > 0 ? 'up' : st.pov.y < 0 ? 'down' : ''}${st.pov.x && st.pov.y ? ' ' : ''}${st.pov.x > 0 ? 'right' : st.pov.x < 0 ? 'left' : ''}`
      : 'centered';
    ctx.fillText(`D-pad: ${dir}`, x, povY);
  }
}
