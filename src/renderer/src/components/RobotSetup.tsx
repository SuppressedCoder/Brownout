/**
 * Robot setup (header: Robot, Ctrl+4): the one place for everything the
 * robot profile holds, built around the field, like AdvantageScope's
 * drag-and-drop field.
 *
 * - Left: the field list, to drag from.
 * - Middle: the 2D field showing a log that uses this profile. Drop a field
 *   on it and a menu at the drop point asks what it is, offering only what
 *   that kind of field can be: the robot's position, what a camera sees or
 *   thinks, the path, swerve states, an angle that turns a robot part. The
 *   answer goes into the profile, so every log from this robot follows, and
 *   the field shows it at once.
 * - Right: the profile in tabs. "On the field" has a field slot for each
 *   thing the field shows (robot pose, path, cameras, turning parts): drop a
 *   field from the list on it, or click it and type. The others are the
 *   robot (size, parts, swerve), cameras, power subsystems, every field
 *   Brownout looks for by name, and which profile each open log uses with
 *   the favorites.
 *
 * The field is an ordinary field panel kept outside the grid (a "view:" id),
 * like the other views' panels.
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { sessionStore, setProfileRole, activeProfileId, type LogEntry } from '../state/session';
import { panelStore, ensurePanel, updatePanel, VIEW_PANEL_PREFIX, type FieldSettings } from '../state/panels';
import { profileStore, profileById, updateProfile, newId, CAMERA_COLORS, type Camera, type RobotProfile } from '../state/profiles';
import { useStore } from '../state/store';
import { toast, uiStore } from '../state/ui';
import { readFieldDrag, hasFieldDrag, type FieldDrag } from '../lib/dnd';
import { detectedCameras } from '../lib/vision';
import { shortKey } from '../lib/fields';
import { ROLE_LABELS, type Role } from '@core/roles';
import { StandalonePanel } from './Grid';
import { MenuItem, MenuLabel, MenuSeparator } from './Menu';
import type { IconName } from '../lib/icons';
import { ProfileBar, RobotSection, NamesSection, LogsSection, RoleSlot } from './RobotSettings';
import { CameraEditor, CAMERA_SLOTS, ANY_CAMERA_FIELD, cameraPatchFor } from './CameraEditor';
import { SubsystemEditor } from './SubsystemEditor';
import { Icon } from './Icon';
import { guessUnit, ANGLE } from './RobotEditor';
import { FieldSlot } from './FieldSlot';

const FIELD = `${VIEW_PANEL_PREFIX}setup-field`;

type Tab = 'field' | 'robot' | 'cameras' | 'power' | 'names' | 'logs';
const TABS: [Tab, string][] = [
  ['field', 'Field'],
  ['robot', 'Robot'],
  ['cameras', 'Cameras'],
  ['power', 'Power'],
  ['names', 'Names'],
  ['logs', 'Logs'],
];

/** The roles the field draws, in the order "On the field" lists them. */
const FIELD_ROLES: Role[] = ['robotPose', 'activePath', 'targetPose', 'visionPose', 'swerveMeasured', 'swerveSetpoint', 'chassisSpeeds'];

export function RobotSetup() {
  const logs = useStore(sessionStore, (s) => s.logs);
  const profiles = useStore(profileStore, (s) => s.profiles);
  const wanted = useStore(uiStore, (s) => s.setupProfile);
  const tab = useStore(uiStore, (s) => s.setupTab);
  const ready = useStore(panelStore, (s) => !!s.panels[FIELD]);
  const fieldSource = useStore(panelStore, (s) => (s.panels[FIELD] as FieldSettings | undefined)?.source);
  const profile = profiles.find((p) => p.id === wanted) ?? profileById(activeProfileId());
  // the field shows a log that uses this profile (or the first log, to drop fields from it)
  const log = logs.find((l) => l.profileId === profile.id) ?? logs[0];
  const [menu, setMenu] = useState<{ x: number; y: number; field: FieldDrag } | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    ensurePanel(FIELD, 'field', { trailSeconds: 3 } as Partial<FieldSettings>);
  }, []);
  useEffect(() => {
    if (ready && log && fieldSource !== log.id) updatePanel<FieldSettings>(FIELD, { source: log.id });
  }, [ready, log?.id, fieldSource]);

  const onProfile = (id: string) => uiStore.set({ setupProfile: id });
  const setTab = (t: Tab) => uiStore.set({ setupTab: t });

  // drops on the field are answered here, before the field panel would add them to itself
  const onDragOver = (e: React.DragEvent) => {
    if (!hasFieldDrag(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!over) setOver(true);
  };
  const onDrop = (e: React.DragEvent) => {
    const items = readFieldDrag(e);
    setOver(false);
    if (!items) return;
    e.preventDefault();
    e.stopPropagation();
    if (items.length > 1) toast('Drop one field at a time: each one is a different thing on the field.');
    setMenu({ x: e.clientX, y: e.clientY, field: items[0] });
  };

  return (
    <div className="app-view robot-setup" data-testid="robot-setup">
      <div
        className={`rs-field${over ? ' drop-ready' : ''}`}
        onDragEnterCapture={onDragOver}
        onDragOverCapture={onDragOver}
        onDragLeave={(e) => {
          if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOver(false);
        }}
        onDropCapture={onDrop}
        data-testid="setup-field"
      >
        {ready && logs.length > 0 && <StandalonePanel id={FIELD} />}
        {ready && logs.length > 0 && <FieldFit />}
        {logs.length === 0 && <div className="view-empty">Open a log from this robot, then drag its fields onto the field.</div>}
      </div>
      <div className="rs-side">
        <ProfileBar profile={profile} onProfile={onProfile} />
        <div className="rs-tabs" role="tablist">
          {TABS.map(([t, label]) => (
            <button
              key={t}
              className={`rs-tab${tab === t ? ' active' : ''}`}
              onClick={() => setTab(t)}
              role="tab"
              aria-selected={tab === t}
              data-testid={`setup-tab-${t}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="rs-body scroll">
          {tab === 'field' && <OnTheField profile={profile} />}
          {tab === 'robot' && <RobotSection profile={profile} />}
          {tab === 'cameras' && <CameraEditor profileId={profile.id} />}
          {tab === 'power' && <SubsystemEditor profileId={profile.id} />}
          {tab === 'names' && <NamesSection profile={profile} />}
          {tab === 'logs' && <LogsSection profile={profile} />}
        </div>
      </div>
      {menu && <DropMenu {...menu} profile={profile} log={log} onClose={() => setMenu(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// What a dropped field can be

interface Choice {
  label: string;
  description?: string;
  icon?: IconName;
  apply: () => void | Promise<void>;
}

const POSE = ['Pose2d', 'Pose3d'];
const isPose = (f: FieldDrag) => (f.kind === 'struct' && POSE.includes(f.structName ?? '')) || (f.kind === 'number[]' && /pose/i.test(f.key));
const isPoseList = (f: FieldDrag) => f.kind === 'struct[]' && POSE.includes(f.structName ?? '');
const isBotpose = (f: FieldDrag) => f.kind === 'number[]' && /botpose/i.test(f.key);

/** The cameras the profile draws: its own list, or the ones found by name in its logs when it has none. */
function camerasOf(profile: RobotProfile): Camera[] {
  if (profile.cameras.length) return profile.cameras;
  const out: Camera[] = [];
  for (const l of sessionStore.get().logs.filter((x) => x.profileId === profile.id))
    for (const c of detectedCameras(l)) if (!out.some((o) => o.id === c.id)) out.push(c);
  return out;
}

/** Set one of a camera's fields (a new camera when id is null). The first change keeps the cameras found by name, as the profile's own. */
function setCamera(profile: RobotProfile, id: string | null, patch: Partial<Camera>): string {
  const cams = camerasOf(profile).map((c) => ({ ...c }));
  let name: string;
  if (id === null) {
    name = `Camera ${cams.length + 1}`;
    cams.push({ id: newId('cam'), name, color: CAMERA_COLORS[cams.length % CAMERA_COLORS.length], mount: null, ...patch });
  } else {
    const c = cams.find((x) => x.id === id)!;
    Object.assign(c, patch);
    name = c.name;
  }
  updateProfile(profile.id, { cameras: cams });
  return name;
}

/** A new bar at the robot's center that turns with a logged angle. */
function addTurningPart(profile: RobotProfile, key: string): void {
  const unit = guessUnit(key);
  updateProfile(profile.id, (p) => ({
    layers: [
      ...p.layers,
      {
        id: newId('layer'),
        name: shortKey(key, 1),
        kind: 'rect',
        x: 0,
        y: 0,
        length: Math.min(0.6, p.robot.length * 0.6),
        width: 0.08,
        rotation: 0,
        opacity: 1,
        color: '#f2c94c',
        link: { key, unit, offset: 0, invert: false },
        pivot: { x: 0, y: 0 },
        parent: null,
      },
    ],
  }));
}

function choicesFor(f: FieldDrag, profile: RobotProfile): Choice[] {
  const out: Choice[] = [];
  const short = shortKey(f.key, 2);
  const role = (r: Role, label: string, icon?: IconName): Choice => ({
    label,
    icon,
    description: ROLE_LABELS[r],
    apply: async () => {
      await setProfileRole(profile.id, r, f.key);
      toast(`${ROLE_LABELS[r]}: ${short}`);
    },
  });
  const cams = camerasOf(profile);
  const camera = (patch: Partial<Camera>, what: string): Choice[] => [
    ...cams.map((c) => ({
      label: `${c.name}: ${what}`,
      icon: 'camera' as IconName,
      apply: () => {
        setCamera(profile, c.id, patch);
        toast(`${c.name}: ${what} from ${short}`);
      },
    })),
    {
      label: `A new camera: ${what}`,
      icon: 'plus' as IconName,
      apply: () => {
        const name = setCamera(profile, null, patch);
        toast(`${name} added: ${what} from ${short}`);
      },
    },
  ];

  if (isBotpose(f)) out.push(...camera({ poseKey: f.key, tagIdsKey: f.key }, 'its Limelight botpose (where it thinks the robot is, and the tags it sees)'));
  if (isPose(f)) {
    out.push(role('robotPose', 'The robot’s position', 'robot'));
    out.push(...camera({ poseKey: f.key }, 'where it thinks the robot is'));
    out.push(role('targetPose', 'Where the path wants the robot to be'));
    out.push(role('visionPose', 'The vision estimate (all cameras together)'));
  }
  if (isPoseList(f)) {
    out.push(role('activePath', 'The path being followed'));
    out.push(...camera({ tagPosesKey: f.key }, 'the tags it sees (their positions)'));
    out.push(...camera({ poseKey: f.key }, 'where it thinks the robot is'));
  }
  if (f.kind === 'number[]' && !isBotpose(f)) out.push(...camera({ tagIdsKey: f.key }, 'the IDs of the tags it sees'));
  if (f.kind === 'struct[]' && f.structName === 'SwerveModuleState') {
    out.push(role('swerveMeasured', 'Swerve module states, measured'));
    out.push(role('swerveSetpoint', 'Swerve module states, setpoints'));
  }
  if (f.kind === 'struct' && f.structName === 'ChassisSpeeds') out.push(role('chassisSpeeds', 'Chassis speeds'));
  if (f.kind === 'number') {
    const unit = guessUnit(f.key);
    for (const l of profile.layers)
      out.push({
        label: `Turns “${l.name}”`,
        icon: 'robot',
        description: l.link ? `now turns with ${shortKey(l.link.key, 2)}` : `read as ${unit === 'rad' ? 'radians' : unit === 'deg' ? 'degrees' : 'rotations'}`,
        apply: () => {
          updateProfile(profile.id, (p) => ({
            layers: p.layers.map((x) =>
              x.id === l.id ? { ...x, link: { key: f.key, unit, offset: x.link?.offset ?? 0, invert: x.link?.invert ?? false } } : x,
            ),
          }));
          toast(`“${l.name}” now turns with ${short}.`);
        },
      });
    out.push({
      label: 'A new part that turns with it',
      icon: 'plus',
      description: 'A bar at the robot’s center; place and shape it in Robot, Edit the parts',
      apply: () => {
        addTurningPart(profile, f.key);
        toast(`Added a part that turns with ${short}. Place and shape it in Robot, Edit the parts.`);
      },
    });
  }
  return out;
}

/** The menu at the drop point: what is this field? */
function DropMenu({
  x,
  y,
  field,
  profile,
  log,
  onClose,
}: {
  x: number;
  y: number;
  field: FieldDrag;
  profile: RobotProfile;
  log?: LogEntry;
  onClose: () => void;
}) {
  const choices = choicesFor(field, profile);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('.drop-menu')) onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('mousedown', onDown);
    };
  }, [onClose]);
  // keep it on screen
  const left = Math.min(x, window.innerWidth - 380);
  const top = Math.min(y, window.innerHeight - 40 - (choices.length + 2) * 34);
  return createPortal(
    <div className="menu menu-floating wide drop-menu" style={{ left: Math.max(8, left), top: Math.max(8, top) }} role="menu" data-testid="drop-menu">
      <MenuLabel>
        <span className="mono">{shortKey(field.key, 3)}</span> is…
      </MenuLabel>
      {choices.map((c, i) => (
        <MenuItem key={i} icon={c.icon} label={c.label} description={c.description} onClick={() => (onClose(), void c.apply())} testId="drop-choice" />
      ))}
      {!choices.length && (
        <div className="hint drop-none">
          Nothing on the field can show a {field.structName ?? field.kind}. Drop a position (Pose2d or Pose3d), a list of poses, tag IDs, swerve module states
          or an angle.
        </div>
      )}
      <MenuSeparator />
      <MenuItem label="Cancel" onClick={onClose} />
      {log && !log.fields.some((f) => f.key === field.key) && <div className="hint drop-none">This field is not in {log.name}, the log the field shows.</div>}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// On the field: what the field shows, and where it comes from

/** "Field" groups what the field draws by what you check, one line each, with short labels inside a group. */
const FIELD_GROUPS: [string, [Role, string][]][] = [
  [
    'Robot',
    [
      ['robotPose', 'Position'],
      ['chassisSpeeds', 'Chassis speeds'],
    ],
  ],
  [
    'Path',
    [
      ['activePath', 'Active path'],
      ['targetPose', 'Target pose'],
    ],
  ],
  [
    'Swerve',
    [
      ['swerveMeasured', 'Measured'],
      ['swerveSetpoint', 'Setpoint'],
    ],
  ],
];
const SHORT_LABEL: Partial<Record<Role, string>> = Object.fromEntries([...FIELD_GROUPS.flatMap(([, rows]) => rows), ['visionPose', 'Combined estimate']]);
/** The short names of a camera's fields, on its folded line. */
const CAMERA_TAG: Record<string, string> = { poseKey: 'Estimate', tagIdsKey: 'IDs', tagPosesKey: 'Positions' };

function OnTheField({ profile }: { profile: RobotProfile }) {
  const logs = useStore(sessionStore, (s) => s.logs);
  const mine = logs.filter((l) => l.profileId === profile.id);
  const cams = camerasOf(profile);
  // cameras fold to one line each; a robot with one camera shows it open
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(cams.length === 1 ? [cams[0].id] : []));
  const toggle = (id: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const valueOf = (r: Role) => profile.roleOverrides[r] ?? mine.map((l) => l.roles[r]).find(Boolean);
  const unset = FIELD_ROLES.filter((r) => !valueOf(r));
  const setLink = (id: string, key: string | null) =>
    updateProfile(profile.id, (p) => ({
      layers: p.layers.map((x) =>
        x.id !== id
          ? x
          : key
            ? {
                ...x,
                link: { key, unit: x.link?.unit ?? guessUnit(key), offset: x.link?.offset ?? 0, invert: x.link?.invert ?? false },
                pivot: x.link ? x.pivot : { x: x.x, y: x.y },
              }
            : { ...x, link: null },
      ),
    }));
  return (
    <div className="on-field" data-testid="on-the-field">
      <div className={`setup-summary${unset.length ? ' gaps' : ''}`} data-testid="setup-summary">
        {mine.length === 0 ? (
          'Open a log from this robot to see what it logs.'
        ) : (
          <>
            <span>
              {FIELD_ROLES.length - unset.length} of {FIELD_ROLES.length} set, {cams.length} camera{cams.length === 1 ? '' : 's'}.
            </span>
            {unset.length > 0 && <span className="setup-gaps">Not set: {unset.map((r) => SHORT_LABEL[r] ?? ROLE_LABELS[r]).join(', ')}.</span>}
          </>
        )}
      </div>
      {FIELD_GROUPS.map(([title, rows]) => (
        <section className="setup-group" key={title}>
          <h4>{title}</h4>
          {rows.map(([r, label]) => (
            <RoleSlot key={r} profile={profile} role={r} label={label} row />
          ))}
        </section>
      ))}
      <section className="setup-group">
        <h4>Vision</h4>
        <RoleSlot profile={profile} role="visionPose" label="Combined estimate" row />
        {cams.map((c) => {
          const isOpen = open.has(c.id);
          return (
            <div className="cam-fold" key={c.id} data-camera={c.name}>
              <button className="cam-fold-head" onClick={() => toggle(c.id)} aria-expanded={isOpen} data-testid="camera-fold">
                <span className="cam-swatch" style={{ background: c.color }} />
                <span className="cam-name">{c.name}</span>
                <span className="cam-tags">
                  {CAMERA_SLOTS.map((s) => (
                    <span key={s.slot} className={`cam-tag${c[s.slot] ? '' : ' off'}`} title={c[s.slot] ? `${s.label}: ${c[s.slot]}` : `${s.label}: not set`}>
                      {CAMERA_TAG[s.slot]}
                    </span>
                  ))}
                </span>
                <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={10} />
              </button>
              {isOpen && (
                <div className="cam-fold-body">
                  {CAMERA_SLOTS.map((s) => (
                    <FieldSlot
                      key={s.slot}
                      row
                      label={s.label}
                      placeholder="Not set"
                      spec={s.spec}
                      value={c[s.slot]}
                      logs={mine}
                      onPick={(key) => void setCamera(profile, c.id, { [s.slot]: key })}
                      onClear={c[s.slot] ? () => void setCamera(profile, c.id, { [s.slot]: undefined }) : undefined}
                      testId={`cam-${s.slot}`}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        <FieldSlot
          row
          label="Add a camera"
          placeholder="Drop or type any camera field"
          spec={ANY_CAMERA_FIELD}
          value={undefined}
          onPick={(_key, f) => void setCamera(profile, null, cameraPatchFor(f))}
          testId="add-camera-slot"
        />
      </section>
      <section className="setup-group">
        <h4>Turning parts</h4>
        {profile.layers.map((l) => (
          <FieldSlot
            key={l.id}
            row
            label={l.name}
            placeholder="Not set"
            spec={ANGLE}
            value={l.link?.key}
            logs={mine}
            onPick={(key) => setLink(l.id, key)}
            onClear={l.link ? () => setLink(l.id, null) : undefined}
            testId="part-link"
          />
        ))}
        <FieldSlot
          row
          label="Add a part"
          placeholder="Drop or type an angle"
          spec={ANGLE}
          value={undefined}
          onPick={(key) => addTurningPart(profile, key)}
          testId="add-part-slot"
        />
      </section>
      <p className="setup-hint">Drag a field onto the field, or onto a row here. Rows that can take it light up; hover a row for its full name.</p>
    </div>
  );
}

/** The setup field has no toolbar, so its Fit button floats in its corner: greyed out while the whole field shows. */
function FieldFit() {
  const field = useStore(panelStore, (s) => s.panels[FIELD] as FieldSettings | undefined);
  const zoomed = !!field && ((field.zoom ?? 1) !== 1 || !!field.center);
  return (
    <button
      type="button"
      className="tool-btn rs-fit"
      disabled={!zoomed}
      onClick={() => updatePanel<FieldSettings>(FIELD, { zoom: 1, center: undefined })}
      title={zoomed ? 'Show the whole field again, centered (double-click the field does the same)' : 'The whole field is showing. Wheel zooms, drag pans.'}
      data-testid="setup-field-fit"
    >
      Fit
    </button>
  );
}
