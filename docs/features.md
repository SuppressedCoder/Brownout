# Brownout: every feature, and how to use it

_For team members using Brownout and for whoever works on it next (people or AI agents). Most of the app explains itself, but some features only show up if you know the gesture, the key or the menu, and some panels only work once the robot code logs the right thing. Both are covered here. Keep this file complete: anything added to the app gets a line here and, if it is a gesture or a key, a line in the in-app help sheet (`components/Help.tsx`)._

Last brought up to date: 2026-12-25 (the new interface, part one: left column, What happened?, Was power OK?).

**This guide is inside the app:** press **F1**, or **?** and the **Guide** tab. It has a contents list and a search box, and panels that are missing data link straight to their part of it ("How to log this, in the guide").

**Where to start:** section 2 walks through the common jobs (why did it brown out, watch the video next to the field, compare matches, check an auto, check vision, tune a mechanism, see what the code was doing). Section 8 explains every panel: what it is for, what the robot has to log for it, and how to use it.

---

## 1. Getting logs in

- **Open logs:** **Open logs** at the top of the left column (Ctrl+O), or drag `.wpilog` files onto the window from anywhere. Several at once is normal: comparing matches is what Brownout is for.
- **Demo logs:** **Example matches** on the start page, or Settings, Demo logs, loads three made-up 2026 matches (NYROC Q12, Q18, Q23) with their own robot profile. Q18 has a brownout and a camera dropout; Q12 has a bad camera reading and the position snap that follows it. Good for trying everything below.
- **Last session:** the logs you had open come back on the next launch (Settings, General, "Reopen the last session's logs" turns it off).
- **Command line** (desktop and dev builds): `--open <file.wpilog>` (repeatable), `--demo`, `--preset <id>` (`quick`, `power`, `autos`, `compare`, `code`, `replay`), `--screenshot <png>`.
- **Browser build** (`npm run web`): the same interface in a browser, opening files you drop or pick. It cannot reopen files by path (no session restore) and does not offer match videos.

## 2. Common jobs, step by step

### 2.1 Why did the robot brown out? (Was power OK?)

1. Open the match's log. **What happened?** opens by itself and names the brownout at the top. Click **Show why** beside it, or **Was power OK?** in the left column (P or Ctrl+3).
2. **The title answers the question**, with what drew the current: "No, Match 2's elevator drew 231 A". Below it:
   - **battery voltage** around the brownout, with the brownout shaded and the brownout voltage dashed, and under it **the current of each mechanism, stacked**, so the top edge is the robot's total. **Whole match** shows all of it. With several brownouts, each has its own button. **Point** at a chart for the numbers at that moment;
   - on the right, **what each mechanism drew at that moment**, biggest first. Click one with an arrow to split it into its motors, here and in the chart, and again to join them;
   - **what that mechanism was told to do** then: its target, where it was, and the commands running. A mechanism that draws a lot of current while already at its target points to a jam, a short or a bad motor;
   - **every match** beside it, and the **battery** (internal resistance and energy used).
   - **See the robot at 1:19** opens What was it doing? at that moment.

   Mechanisms work with no setup: until they are set up, motors are grouped by the folder their current is logged in. Whatever the log lacks says **Not in this log**, with the line of robot code that logs it.
3. **Every number** (top right) shows the full power report. From top to bottom:
   - **the summary, one line per log:** energy used (with the average current), peak current and lowest voltage (click either to go there), brownouts, battery resistance;
   - **where the energy went:** each subsystem, and under it **each of its motors** (every PDH/PDP channel and every current field assigned to it), with its energy, a bar for its share of everything the robot used, its average current while enabled and its peak (click the peak to go there). With several logs, each gets its own columns. Click a subsystem to fold its motors; a subsystem with one motor names it on its line. **Double-click a motor to name it** ("Front left drive" instead of "Channel 3"); the name is saved in the robot profile and used in the brownout cards too. "Not assigned" is the measured total minus every motor listed;
   - **one card per brownout:** when it happened, how low the voltage went, **the motors drawing the most at the dip**, and what each subsystem drew at the dip and over the half second before it. This needs power subsystems (step 4);
   - **the deepest voltage dips** and who was drawing at each;
   - **battery health:** the battery's internal resistance and a rating.
4. **Tell Brownout which motors make which mechanism** (once per robot; it is saved in the robot profile):
   1. click **Mechanisms** (or "Set up subsystems" in the empty report);
   2. click **Suggest**: motor current fields are grouped by folder (`Subsystems/Elevator/...` becomes Elevator), supply current preferred over stator current;
   3. check the groups and rename them. Add a subsystem for anything missed, and give each one PDH/PDP channels (each shows its peak current) or current fields;
   4. click Done. The cards now say things like "Biggest draw: Elevator 231 A".
5. **Narrow it down:** in the Workbench, add a **Power** panel, Shift-drag a part of the timeline, then turn on **Follow selection**: the numbers cover only that part.
6. **Follow a battery across matches:** type its label (B7, say) in battery health for each log. Brownout keeps a history per battery, so a battery whose resistance keeps rising shows up.
7. **The robot must log** battery voltage, and ideally total current and PDH channel currents (section 8, Power). Without voltage, Brownout says brownouts are unknown instead of guessing. Energy is then estimated at 12 V and labeled so.

### 2.2 Watch the match video next to the field (What was it doing?)

1. Open the log. Click **What was it doing?** in the left column, or press **Ctrl+2**.
2. The screen splits in two, side by side at the same height: **the video on the left, the 2D field on the right**. Below them is the list of **moments to check**.
3. **Choose the video** with the left side's **Choose video**. If its name says the match (`Q12.mp4`), Brownout may already have offered it (section 11).
4. **Sync it once** in the sync view that opens:
   1. pick the log moment (Auto start is usually right);
   2. find the same frame in the video: play it at 0.5x, step frames with the arrow keys, or scroll the wheel on the video timeline to zoom in to single frames;
   3. press **"This frame is auto start"**, then Apply.

   If the video slips later in the match, also pair teleop end (section 11).

5. **Play** (Space) or **drag in the timeline**: the video and the robot on the field move together. If you sync the video at auto start, the robot on the field should start moving when the robot in the video does.
6. **Moments to check:** position jumps, camera disagreements, brownouts, connection losses and restarts, in match time. Click one to jump the video and the field there.
7. **Several logs open?** The Log menu on the video side picks which match is reviewed; the field follows it.
8. The video panel and the field work exactly like their versions in the grid: the field's Display options, zoom and so on.

### 2.3 Compare matches side by side

1. **Open all the matches** (Ctrl+O, pick several, or drop them in). Each gets a simple name, **Match 1, Match 2, Match 3** in the order you opened them, which the panels, tables and timeline use; the left column also shows its full name from the file ("NYROC Q12"), and the match report uses the full name. Each also gets its own color, shown beside its name. Log colors are never used for anything else, so a color on screen always means a log.
2. **Line them up:** the menu beside **Open logs**, Line the matches up by: **Auto start** (the default) puts t = 0 at the start of auto in every log. To fix a small offset by eye, **Alt-drag that log's lane** on the timeline.
3. **Look at What happened? first:** its **Side by side** table has the numbers that matter, with the match that stands apart from the others in bold and a dot per match showing how far apart they are. Click a value to go to that moment. For more, open the **Workbench** and pick the **Compare Matches** layout:
   - **Compare matches table:** one row per log: event, match, alliance, auto routine, code version, time enabled, minimum and average voltage, brownouts, peak current, energy, battery resistance, loop overruns, errors, position vs vision findings, path errors. Click a value to go to that moment. The **Spread** row at the bottom (highest minus lowest) is the one to read first, and a value past a limit (a minimum below the brownout threshold, any brownout or error) is red. **+ Field** (under its tab) adds min, mean and max columns for any number, over enabled, auto, teleop or the whole log;
   - **an overlaid battery graph:** every log on the same axes, in its own color;
   - **the 2D field** with every log's robot, and a long trail so whole paths overlay;
   - **voltage statistics** per log.
4. **Change how a graph compares logs** with its comparison menu:
   - **Overlay:** every log on the same axes;
   - **Stacked:** one lane per log, one under the other: true side by side;
   - **Difference:** the first log minus the second, to see exactly where two runs differ.
5. **Compare autos on the field:** Display, **Normalize alliance** flips red-alliance runs onto the blue side so they overlay.
6. **Show or hide a log** by clicking its colored square in the left column. **Click its name to fade the others**, and again to bring them back. **Make a log the reference** in the menu beside Open logs, First match: alignment and the mode shading follow it.

### 2.4 Check an autonomous routine

1. Preset, **Autonomous Review**. The timeline zooms to auto.
2. **The 2D field** shows the path being followed (PathPlanner), where the path said the robot should be (the target, joined to the robot by an error line), and the robot itself, with a 15 s trail.
3. **The path error graph** shows how far the robot was from the target over time; **Path analysis** lists every path with its error at the start, the largest and typical error, and the error at the end.
4. With several matches open and Normalize alliance on, every run's path overlays on one field.
5. **The robot must log** the robot pose, and PathPlanner's active path and target pose (section 8, Path analysis).

### 2.5 Check vision

1. Open a 2D field (Quick Look has one). Display, **Cameras**: for each camera a line to every AprilTag it sees, the tag lit up with its ID, a ghost robot where the camera thinks the robot is, and a readout of how far that is from the logged pose.
2. Display, **Tags-seen tracks on the timeline**: one row per camera showing which tags it saw, and gaps where it saw none.
3. **Where vision and the robot's position disagree** is found for you (section 10): look for the target icons on the timeline's Events row, the Moments list in What was it doing?, or the "Position vs vision" column in Compare Matches. Each one says what was running ("Robot position jumped 0.58 m during AutoAlign").
4. Cameras with odd field names: Display, **Set up cameras** to pick each camera's fields and where it is mounted.

### 2.6 Tune a mechanism (an elevator, an arm, a shooter)

1. **Add panel**, Line graph.
2. Add the setpoint and the measured value: type the mechanism's name in the field search (`elevator`) and drag both fields onto the graph. To find all of a type at once, type `number` and press Tab.
3. Put them on the same axis (click a field's chip to move it between the left and right axis). Turn on **Modes** to shade auto and teleop.
4. Add the motor current on the right axis to see whether the mechanism was straining.
5. Zoom the time to one movement (Shift-drag it on the timeline, then S), and the value axis with the wheel over the graph.
6. Compare tuning between matches with the graph's **Stacked** or **Difference** mode.
7. **Statistics** on the error (or on the measured value) gives the mean, the 5th and 95th percentiles and a histogram over auto, teleop or a selection.

### 2.7 See what the robot code was doing (the Commands panel)

1. **Add panel**, Commands.
2. Every command that ran is a row; each run is a bar on that row, one lane per log. Hover a bar for its start and length; **click it to go there**. Commands running at the cursor are marked (a faint tint, a bar at the left edge, a semibold name, how long it has run), and one that just started glows briefly. **Click a name** to go to that command's next run (Shift+click: the one before).
3. **No commands shown?** The robot code must record them. Section 8, Commands has the two ways, with code. You never add fields to this panel by hand: it finds the command list itself. The field box under its tab is only for a log that keeps the list under an unusual name.

### 2.8 Check the driver's inputs (the Controller panel)

1. **Add panel**, Controller (or Preset, **Match Replay**, which puts it next to the video, the field and the commands).
2. It draws the controller as it looks, with what is pressed lit in the log's color, at the cursor. Pick the Driver Station **port** (the number used in the robot code). The drawing is picked from the controller's name (Xbox, PlayStation, or a numbered list for flight sticks and button boards); **Layout** sets it by hand.
3. Play or scrub the timeline to watch the driver's inputs alongside what the robot did.

### 2.9 Find code problems

- Preset, **Code Health**: loop time with the 20 ms line, CAN utilization, and the console showing errors and warnings only.
- Loop overruns are events on the timeline (clock icon); each names its slowest part when the log says.
- **Console:** type a word to filter, `!word` to hide lines with it, click a line to go there.

## 3. The left column

The same on every page. From top to bottom:

- **Open logs** (Ctrl+O), and beside it a **menu** with what is needed now and then: match report (PDF), export CSV, copy a panel as an image, **Line the matches up by** (section 4), **First match** (the reference: matches are lined up to it, and its auto and teleop shade the graphs), Potato mode, and close all logs.
- **The matches**, one row each:
  - **click the name** to fade the other matches, on the pages, the graphs and the field; click it again to bring them back;
  - **click the colored square** to hide or show that match everywhere;
  - **the cross** closes it;
  - the row shows the simple name (Match 1) and the full name from the file (NYROC Q12). **Hover** for the file name and size.
- **Close all**, under the matches when two or more are open.
- **The pages:** What happened?, Was power OK? (the red number is how many brownouts there were), What was it doing?, then Workbench and Robot setup. The filled one is the page you are on. See section 9.
- **Settings** (Ctrl+,) and **Help**: this guide, the shortcuts and tips (?, or F1 for the guide).

On a narrow window, or in compact view, the column keeps only its icons, colors and match numbers.

Also:

- **A small i** beside a title or a number means there is something worth explaining. Point at it, or tab to it, to read it.
- **The menu bar** (File, Edit, View, Panels, Robot, Window, Help) is hidden on Windows and Linux: press **Alt** to show it. Everything in it is also in the app, except Reload, Developer Tools, the app's own zoom and full screen (View menu) and the list of open windows (Window menu). Alt-drag gestures do not open it.
- **Undo and redo** (Ctrl+Z, Ctrl+Shift+Z, or the Edit menu): take back what you changed: panels added, removed, moved or set up, timeline tracks, logs opened or closed (a closed log opens again from its file), offsets, colors, hidden logs, the alignment mode, bookmarks and robot profiles. Moving around in time (cursor, zoom, playback) is not undone. Each step is one change you made; a toast says what was undone. In a text box, Ctrl+Z undoes your typing instead.
- Every toolbar in the app is one row: what does not fit moves into a three-dot menu at its end.

## 4. Time, alignment and comparing logs

- **Every log keeps its own time.** Brownout lines logs up with one offset per log; changing the alignment never changes the data.
- **Line the matches up by** (the menu beside Open logs):
  - **Auto start** (default): t = 0 when autonomous began in each log;
  - **Teleop start**;
  - **First enable** (AdvantageScope's rule);
  - **Log start**;
  - **Wall clock:** real time, for files from the same match (a robot log and a log from another device);
  - **Raw:** no alignment.
- **Nudge one log by hand:** hold Alt and drag that log's lane on the timeline sideways. The lane shows the nudge ("nudge +0.35 s") while you drag. Log info shows it as a number you can type.
- **Time readout formats** (transport bar): aligned time, match time ("TELEOP 1:12 left"), raw log time, wall clock.

## 5. The timeline (bottom of the window)

The timeline is the only thing that moves time: the cursor, the visible range and playback. Panels follow it. (Settings, General, "Let graphs and the field move time" lets graphs and the field do it too.)

**What it covers.** By default the timeline covers **the match**: from the earliest auto start to the latest end of teleop, with 2 s either side. The label at the left of the top strip says **Match**. Click that label to switch to **Whole log** (time before auto and after the match) and back; the choice is remembered. A link that jumps to a moment outside the match (a console line from the queue, say) switches to the whole log by itself. A log with no robot-mode data always shows the whole log.

**The overview strip** (the thin strip at the top) shows everything the timeline covers, with a window marking the part you are looking at:

- **drag a grip** (the light handles on the window's edges) to change how much is shown; it snaps to auto start, teleop start and teleop end (hold Alt for no snapping);
- **drag the middle** of the window to move it;
- **click outside the window** to bring it there;
- while you drag, the start, end and length are shown, and everything outside the window is dimmed;
- the **solid white line with a tab** is the current time.

**The lanes** (one per log, plus events, battery, bookmarks and your tracks):

- **press anywhere** to put the cursor there; **drag** to scrub it. It snaps to mode changes and bookmarks; hold **Alt** to stop the snapping. The time shows next to the cursor while you drag;
- **Shift-drag** selects a range. Statistics, CSV export, the power report's "Follow selection", "zoom to selection" and loop playback use it. Drag a selection's edge (its small grip) to adjust it. Esc clears the selection and the cursor;
- **Alt-drag a log's lane** nudges that log's alignment (section 4);
- **double-click** shows everything the timeline covers.

**Panning and zooming:**

- **drag the time scale** along the bottom, or drag with the **middle mouse button** anywhere, to pan;
- **the wheel** zooms around the pointer; Shift+wheel or a sideways scroll pans;
- the **Zoom** box on the transport bar takes a typed span (`10`, `30s`, `500ms`, `1:30`, `2m`); minus and plus zoom out and in;
- **Match** (M) shows the match; **Auto** (A), **Teleop** (T); the **More** menu has Whole log (F), Enabled (E), Endgame (last 20 s), Selection (S) and fixed spans.

**Playback:**

- **Space** plays and pauses; the speed menu goes from 0.25x to 4x; the loop button loops over the selection;
- the view follows the playhead only when the playhead runs off its edge. If you move the view somewhere else while playing, it stays there; pressing play brings the playhead back into view once;
- hover previews are ignored while playing.

**Moving the cursor by keyboard:** Left/Right step one 20 ms loop cycle, Shift+Left/Right one second; `[` and `]` jump to the previous or next robot-mode change; **G** (or click `t =`) types a time to go to.

**Lanes and tracks:**

- **mode lanes**, one per log: auto, teleop, utility and e-stop as solid bands with their name written inside ("Auto", "Teleop") wherever the band is wide enough; disabled is the faint gap between them. Auto is orange (and striped, for anyone who cannot tell the colors apart), teleop blue, utility purple, an e-stop red. The same colors shade graphs when **Modes** is on. The key at the bottom left repeats them, and Settings has a color for each mode;
- **events:** brownouts (lightning), program restarts, loop overruns (clock), errors, warnings, alerts, connection losses, and position and vision findings (target, section 10), each a 20 px square badge in its own color: brownout red, error orange, warning yellow, alert pink, loop overrun teal, lost connection purple, position and vision blue, program start grey (the same colors mark them in Console & events and Video review). Events too close together to tell apart share one badge, which shows the most serious of them and a count in its corner; a short bar under it in each log's color says which logs they came from. **Hover a badge** to list everything in it: the time, the kind and the message, one line each;
- **battery strip:** quiet while the voltage is fine, amber below 10.5 V and stronger below 8.5 V, red below the brownout threshold;
- **bookmarks:** **B** adds one at the cursor with an optional note ("got hit here"). Alt-click the "Bookmarks" label to remove them all;
- **your tracks:** add any field from the field list (its "Add as a timeline track" button). On/off fields draw as bars, text and state fields as labeled segments, numbers as a color strip, with the value at the cursor at the right. Good for "has a game piece", the superstructure state, the selected auto. Alt-click a track's label to remove it;
- **tags-seen tracks**, one per camera (the 2D field's **Display** options, Vision).

**Size:** drag the timeline's top edge to any height; double-click the edge for automatic height; the height button (Ctrl+T) cycles compact, standard and expanded.

## 6. The field list (sidebar)

- **Search:** words narrow by name (every word must appear). Results that sit in the same folder are boxed together under that folder, shown once, and each row shows only the rest of its name: the part that tells them apart. No folder is shown twice: results in neighboring folders (`Drive/Module0/Speed`, `Drive/Module1/Speed`) share one box under the folder they have in common (`Drive/`), each row with its own folder dimmed; a folder with many results gets its own box inside the shared one, headed by only the rest of its name (`ChannelCurrent/` inside `/PowerDistribution/`). A result alone in its folder shows the folder dimmed in front of its name. The lists under field boxes and the In panels sections group the same way (In panels keeps each panel's order).
- **Filter by type, by typing:** start typing a type that exists in your logs (`Pose2d`, `boolean`, `number`, `SwerveModuleState[]`, ...). The rest of it shows faintly with a **Tab** hint. Press **Tab** and it becomes a type chip, then keep typing:
  - more types (Tab again) list fields of **any** of them;
  - words narrow by name;
  - **Backspace** on an empty search removes the last type; **Esc** clears it all; each chip has its own remove button.
- **Select:** click one field; **Ctrl-click** adds or removes one; **Shift-click** selects a range. The bar that appears adds the selection to the active panel, or opens it in a new panel.
- **Drag** a field, or the whole selection, onto a panel to add it. While you drag, every panel and field box that can take it lights up, and a graph splits into its left and right axis: drop on a half to put the field on that axis. The panel says what it could not show. **Drag a folder** to add every field in it. **Drop on an empty spot** in the grid and Brownout picks the right panel: positions go to a 2D field, numbers to a graph, and so on. **Drop on the timeline** to add a track.
- **Double-click** a field to add it to the active panel.
- **Star** a field to make it a favorite. Favorites sit at the top and are saved in the robot profile.
- **"Add as a timeline track"** button on a field row.
- **Parts** (next to the search, lit by default): lists each part of a struct or array as its own field you can graph: a pose's x, y and rotation, each item of an array, and an array's length. Turn it off to list whole fields only, which makes a long list shorter.
- **Badges** show each field's type and unit; colored dots show which open logs have it. **Numbered squares** show which panels it is in (the number matches the panel's tab).
- **Point at a field** and the panels showing it light up, and in a graph its line is drawn bolder. **Point at a panel's tab** (or a chip under it) and its fields light up in the list.
- **In panels** (next to the search): the list becomes a preview of what the panels show. One section per area of the grid, for the panel in front there (switch a tab and its section follows), each scrolling on its own. Panels that never show a field (Console & events, Log info) get no section, nor does Commands while it finds its list by itself. **Click a section's header** to minimize it to that line (with how many fields it holds), and again to bring it back; the others share the room, and it is remembered. Fields whose names end the same way (every motor's `Current (Amps)`) lead with what tells them apart, with the shared ending dimmed after it; when a whole box shares it, its header says it once ("each /Current (Amps)") and the rows drop it. A value line appears under a row once the cursor is placed. Each field is drawn the way its panel draws it (a graph's line and axis, the 2D field's robot or camera) with its value at the cursor for every log; a pose shows x, y and its heading on one line. A field in two panels is in both sections. The search narrows the sections too. While it is on, the strips under the panels' tabs are hidden, and each section edits its panel instead: **+ Field** at the end of a section adds one (an empty Statistics panel has its field box there), a row's remove button takes it out, **L** / **R** switches a graph line's axis, and a row of the 2D field's robot, path or cameras opens Robot setup. Rows drag like the field list's: drop one on another section to add it there, on a row to swap that field, or on a row's top or bottom edge to put it just above or below (to reorder a panel). Click In panels again for the normal list and the strips; it is remembered.
- **Inspector** (bottom of the sidebar): the selected fields' values at the cursor, per log, with structs expanded. **Click a value to copy it** (in full, not rounded); click a field's name to copy the name.
- **Width:** drag the sidebar's right edge to make it wider (remembered); double-click the edge for the default width.

### Field boxes

Everywhere Brownout asks for a field (Robot setup, Log info's field names, the strips under the panels' tabs) it uses the same box. Its label says what it is for, with the types it takes on the right (`Pose2d`, `number[]`).

- **Drop** a field from the list on it, or **click it and type**: the rest of a matching name shows faintly and **Tab** takes it. The list under the box shows only the fields that fit, grouped by folder; arrows and Enter pick, Esc closes.
- While you drag, every box that can take the field lights up, and the box under the pointer shows the field it would hold.
- A box that **can't take** a field turns red and says why ("Takes number[]; Drive/Pose is Pose2d"); dropping or tabbing onto it makes it shake and it keeps its field. After a wrong Tab the list stays open with what fits.
- A **yellow outline** means the field is not in the open logs; rest the pointer on it to see which.
- A field you picked has a clear button on hover, which goes back to what Brownout finds by name. Ctrl+Z undoes a drop.
- Where a panel takes several fields, they are **chips with + Field** at the end: drop on a chip to **swap** that field (it keeps its line and axis), on a chip's edge to **add it beside** (a line marks the spot), on + Field to add it at the end; or click + Field and type.

## 7. Panels and the grid (the Workbench)

- **Add panel** (top right) adds any panel type. New panels open as tabs in the active group.
- **Panel numbers:** each panel's tab starts with its number in an outlined square, counted in reading order. The field list shows the same squares next to each field the panel shows.
- **The strip under a tab** lists the panel's fields: chips with the line each is drawn with (and **L** or **R** for a graph's axis; click it to switch), and **+ Field**. Panels that show one field (Statistics, Commands) have one field box there instead. The 2D field's strip starts with what it draws from the robot profile (robot, path, cameras): click one to change it in Robot setup.
- **The strip is one row.** When a panel has more fields than fit, the last chip that fits is shortened (its name loses the start of its folder first), the rest are left out, and right after the last chip comes **+N more** (or **All fields** when only + Field is cut off). Click it to open the panel's **options view**, which covers the window like the video sync view:
  - on the left, the panel itself, large and live, so every change shows at once;
  - on the right, **every field on its own line**, with its full name, line, axis button and remove button (press **+ Field** and type to add one; to drag fields in, close the view and drop them on the panel), and the panel's own options where it has any (the 2D field's Display options);
  - **Done**, **Esc** or a click outside closes it.
- While the field list shows **In panels** the strips are hidden: the sections there list and edit the same fields.
- **Arrange:** drag a panel's tab onto another panel's edge to split it, or onto its tabs to stack it. Drag the borders between panels to resize them.
- **Maximize one panel:** the button at its top right (it shows on hover), **double-click its tab**, or **Ctrl+Enter**. The same again restores it. The timeline stays visible, and maximizing never marks a preset as changed.
- **Copy a panel as a picture:** the picture button at its top right, or Ctrl+Shift+C for the active panel. **Shift-click** the button to save a PNG instead.
- **Compact view:** narrow panels keep their most-used toolbar buttons and move the rest into a three-dot menu. Settings, General can force compact view everywhere.

**Presets** are saved layouts (the **Layout** menu, top right):

- **built-in:**
  - **Quick Look:** battery and current graph, 2D field, console, log info;
  - **Power & Brownouts:** the power report, the battery graph with the threshold, PDH channels (or electrical power), voltage statistics;
  - **Autonomous Review:** the field with the path, target and trail, the path error graph, path analysis; zoomed to auto;
  - **Compare Matches:** the compare table, an overlaid battery graph, the field with every robot, voltage statistics;
  - **Code Health:** loop time with the 20 ms line, CAN utilization, the console filtered to errors and warnings;
  - **Match Replay:** video, field with cameras, controller, commands.

  They find their fields by what they are (battery voltage, robot pose, swerve states, ...), so they work on any team's logs and only add fields the log has. A panel whose field is missing says what to log;

- the active preset shows in the menu button, with "(modified)" once you change the layout. Zoom and pan never count as a change;
- **your own:** save (Ctrl+S updates the active one), rename, duplicate, delete, export (pick which) and import (on a name clash: overwrite, keep both or skip). The copy button next to a built-in applies it and saves a copy you can edit;
- your own presets remember exact field names. Built-in ones look the fields up again in each log.

## 8. The panels: what each is for, what it needs, how to use it

Each panel below lists **what it is for**, **what it needs in the log** (and how robot code logs it), and **how to use it**.

Two ways robot code gets data into a log, used in the "needs" lines:

- **AdvantageKit:** `Logger.recordOutput("Some/Name", value)` writes a value; many things (battery, controllers, match time) are recorded automatically. AdvantageKit does not record NetworkTables.
- **WPILib DataLogManager:** `DataLogManager.start()` records everything published to NetworkTables (anything put on SmartDashboard, `SmartDashboard.putData(...)`, PathPlanner and Limelight telemetry) under `NT:/...`, plus the console. `DriverStation.startDataLog(DataLogManager.getLog())` adds the Driver Station data and controllers.

Any panel that lacks what it needs says so and how to log it, and Log info & health lists every recommended signal with a check or a cross.

### Line graph

- **For:** any number over time, for one log or several: voltage, current, speeds, setpoint against measured.
- **Needs:** any number fields (or on/off and state fields, drawn as lanes under the plot).
- **Use:**
  - the strip under its tab lists the fields: **+ Field** adds one (or drag them in; drop on the plot's left or right half for that axis). Each chip's **L** / **R** switches its axis; drop on a chip to swap it. **Clear** removes them all;
  - **comparing logs:** **Overlay** (default), **Stacked** (a lane per log), or **Difference** (A minus B, the first two logs). The log menu picks all logs or one;
  - **Modes** shades auto and teleop; **Threshold** adds horizontal lines (e.g. the brownout voltage);
  - **Linked** (on) follows the timeline. Turn it off and the graph keeps its own time range: the wheel zooms that graph's time only;
  - **value axis:** the wheel over the plot zooms the values around the pointer (unless graphs may move time, then Ctrl+wheel); the wheel or a drag **on an axis** zooms or pans just that axis; **double-click** returns to auto-fit; the Y menu takes typed limits;
  - the one-line legend strip above the plot opens the full legend with values at the cursor. Hover shows the time between the cursor and the pointer.

### Table

- **For:** exact values: what a field changed to and when, or every chosen field's value at the cursor.
- **Needs:** any fields.
- **Use:** add fields with **+ Field** under its tab (or drag them in). **Changes** lists every change within the visible range (it updates when you stop moving); **Values at cursor** shows each field's value right now. One column per log.

### Console & events

- **For:** what the robot printed, its alerts and warnings, and the events Brownout found, in time order.
- **Needs:** console output: `DataLogManager.start()` captures it; AdvantageKit logs `RealOutputs/Console`. WPILib alerts are read too.
- **Use:**
  - every open log's lines, interleaved by time and tagged by log;
  - the **Errors / Warnings / Info / Events** buttons filter by kind;
  - the search takes words, and `!word` hides lines with that word;
  - click a line to go to that moment.

### 2D field

- **For:** where the robot was: paths, autos, vision, several matches overlaid.
- **Needs:** the robot pose as a `Pose2d`: AdvantageKit `Logger.recordOutput("Odometry/Robot", pose)`, or a pose published to NetworkTables with DataLogManager. Other positions (`Pose2d`, `Pose2d[]`, `Translation2d[]`) can be added as ghosts.
- **Use:**
  - **the field picture:** the real 2024 to 2026 fields, or your own from a WPILib or PathWeaver field JSON (Display, Field); the season is picked in the toolbar or in Display;
  - **robots:** one per log, sized from the robot profile, bumpers in the alliance color, with a trail (the trail menu sets how long). The robot's parts from the robot editor turn with their logged angles;
  - **+ Field** under its tab adds other positions (a vision estimate, a setpoint), drawn as labeled ghosts;
  - **zoom and pan:** the wheel zooms (also out past the field), a drag pans (also off the field), double-click or **Fit** shows the whole field again, centered, with the walls and driver stations of the field picture. The view never zooms or recenters by itself;
  - **Display** opens all of the field's options in one click, in a full view like the video sync: the field large on the left, the options on the right (the field updates as you change them; Done or Esc closes it). Grouped:
    - **Field:** the season, the field picture and its brightness, the tag map (welded or AndyMark), load or remove your own field picture;
    - **Robot:** robot names; **robot parts** (hide them all, or each part by name); how long the trail is; **Edit the robot**;
    - **Path:** the active path and the target pose (PathPlanner);
    - **Vision:** AprilTags; cameras (lines to the tags each sees, a ghost where it thinks the robot is, and a readout of its error); tags-seen timeline tracks; **Set up cameras**;
    - **View:** normalize alliance (flip red runs onto the blue side so autos overlay); rotate 180 degrees (the red driver station's view);
    - **Fields:** everything the field shows, one per line (see Field boxes in section 6);
  - with "Let graphs and the field move time" on, Alt-hover over a trail previews that time and Alt-click goes there.

### Swerve drive

- **For:** whether each module did what it was told: speed and angle, measured against the setpoint.
- **Needs:** two `SwerveModuleState[]` fields, measured and setpoint: AdvantageKit `Logger.recordOutput("SwerveStates/Measured", states)` and `"SwerveStates/Setpoints"`. Names with Measured/States and Setpoint/Desired/Target are found by themselves; others are picked in Log info & health, Field names.
- **Use:**
  - one diagram per log: each module's arrow (speed and direction), the setpoint dashed (can be turned off), chassis velocity and rotation;
  - **module order** (the order of the four modules in your arrays) and **full-scale speed** are saved in the robot profile. If the arrows look swapped, change the order.

### Controller

- **For:** what the driver pressed and how far the sticks moved, at the cursor.
- **Needs:** AdvantageKit records controllers by itself. With DataLogManager call `DriverStation.startDataLog(DataLogManager.getLog())`.
- **Use:** pick the Driver Station **port** (the number in `new CommandXboxController(0)`). One pad per log, drawn the way the real controller looks from the front:
  - **Xbox:** left stick high and D-pad low on the left, right stick low and A, B, X, Y (in their printed colors) high on the right, View and Menu in the middle, LB / RB on the shoulders and LT / RT above them;
  - **PlayStation:** D-pad and the symbol buttons high, both sticks low side by side, the touchpad between Create and Options, the PS button between the sticks, L1 / R1 and L2 / R2 on top;
  - **plain list:** numbered buttons and axis bars, for flight sticks and button boards.
  - The bumpers curve round the controller's top corners, and each trigger is attached to the outer side below its bumper, clear of it. A pressed button, bumper or D-pad direction fills with the log's color, a trigger fills from its lower end as it is pulled, and a stick's cap moves the way the stick is pushed (with a line from the center) and fills while it is clicked in.
  - **Callouts:** when the panel has room (one log, or the panel maximized), controls get a label beside the pad joined to it by a line, like a printed control chart. **Labels** in the toolbar picks which: **Used** (the default) labels only the controls pressed or moved somewhere in the log, plus any you named; **All** labels every control; **None** shows the drawing alone (to name a control the log never uses, switch to **All** first). Each label shows the control's name, or what it does once you name it, with its live value (trigger percent, stick x and y). A pressed control's label and line light up in the log's color.
  - **Name what a button does:** double-click its label and type "Intake", "Shoot", "Climb up"; the label shows that name with the button under it. Names are saved in the robot profile, so every log of that robot shows them; empty puts the button name back. Robot setup, Robot tab, **Driver controller** shows how many are named, with Clear.
  - **Layout** is **From its name** by default: the name the Driver Station reports picks the drawing ("Controller (Xbox ...)" and other XInput pads draw as Xbox, "Wireless Controller" and DualSense as PlayStation, anything else as the list). Pick Xbox, PlayStation or Plain list to set it by hand (here or in Robot setup, Robot tab); it is saved in the robot profile.

### Commands

- **For:** what the robot code was doing: which commands ran, when, for how long and how often.
- **Needs:** a record of the running commands. **You do not add fields to this panel**; it finds the record itself. One of these two in the robot code:
  - **WPILib with DataLogManager:** publish the scheduler and record NetworkTables:
    ```java
    DataLogManager.start();
    SmartDashboard.putData(CommandScheduler.getInstance());
    ```
    That logs `NT:/SmartDashboard/Scheduler/Names`, the list of commands running at each moment.
  - **AdvantageKit** (which does not record NetworkTables): log one true/false per command, in a folder named `CommandsAll` (or `Commands`, `CommandsUnique`):
    ```java
    CommandScheduler.getInstance().onCommandInitialize(c -> Logger.recordOutput("CommandsAll/" + c.getName(), true));
    CommandScheduler.getInstance().onCommandFinish(c -> Logger.recordOutput("CommandsAll/" + c.getName(), false));
    CommandScheduler.getInstance().onCommandInterrupt(c -> Logger.recordOutput("CommandsAll/" + c.getName(), false));
    ```
  - **Name your commands** (`.withName("IntakeNote")`), or rows read `SequentialCommandGroup` and `FunctionalCommand`. The scheduler only lists top-level commands: a command inside a group shows as its group.
- **Use:**
  - one row per command, one lane per log; each bar is one run. Hover for details; **click a bar to go to its start**;
  - **what runs at the cursor stands out:** its row gets a faint tint in the log's color and a bar at its left edge, its name turns semibold, its run is outlined, and it says how long the run has been going ("running 2.4 s"). Everything else is dimmed;
  - **a command that just started glows** in its name cell for about three quarters of a second (of log time), so during playback you see which one went off;
  - **click a command's name to go to its next run**, Shift+click for the one before. Hovering a row highlights it;
  - each command's total time and run count, when it is not running;
  - **Filter commands** in the toolbar keeps only the commands whose names contain what you type;
  - with several logs, a line on top tells the lanes apart and says how many commands each log runs at the cursor;
  - the field box under its tab shows where the list comes from. Drop a text-list (`string[]`) field on it only for a log that keeps the list under another name; its clear button goes back to finding it automatically.

### Video

- **For:** the match video, following the timeline. Also the left side of What was it doing?
- **Needs:** a video file (MP4 with H.264, or WebM); nothing in the log.
- **Use:** Choose video, then sync it once. Section 11 has the whole of it.
- **Zoom in on the picture** like the 2D field: the wheel zooms around the pointer, drag to move it (also past the edges), and **Fit** or a double-click shows the whole picture again. The zoom is kept with the panel; it never changes by itself.

### Statistics

- **For:** how one number was spread: typical, worst, how often.
- **Needs:** one number field (the box under its tab).
- **Use:**
  - pick the time it covers: the visible range, the selection, enabled time, auto, teleop or the whole log;
  - a histogram, plus samples, min, max, mean (plain and time-weighted), median, 5th and 95th percentiles, standard deviation, first and last;
  - the min and max values jump to their moment.

### Power

- **For:** what used the battery and what caused each brownout. It is what **Every number** shows on Was power OK?, and section 2.1 walks through it.
- **Needs:**
  - **battery voltage:** AdvantageKit logs `SystemStats/BatteryVoltage` by itself; otherwise log `RobotController.getBatteryVoltage()` each loop;
  - **total current:** AdvantageKit with power distribution logging (`PowerDistribution/TotalCurrent`); otherwise log `PowerDistribution.getTotalCurrent()`;
  - **PDH channel currents**, to tell mechanisms apart: AdvantageKit `PowerDistribution/ChannelCurrent`; otherwise log `PowerDistribution.getAllCurrents()` as a `double[]`;
  - **or motor currents:** each motor's supply current as a number, best in a folder per mechanism (`Subsystems/Elevator/SupplyCurrentAmps`), so **Suggest** groups them;
  - **the brownout flag**, for exact brownouts: AdvantageKit `SystemStats/BrownedOut`; otherwise log `RobotController.isBrownedOut()`.
- **Use:** see section 2.1. Energy per subsystem and per motor; double-click a motor to name it. **Subsystems** opens the subsystem editor; **Follow selection** limits the numbers to the Shift-selected time; **Brownout at** sets the threshold (6.75 V for a roboRIO 2 by default); the battery label starts a battery's history, and entries can be removed from it.

### Path analysis

- **For:** how well each auto path was followed.
- **Needs:** the robot pose, PathPlanner's **active path** and **target pose**. With AdvantageKit:
  ```java
  PathPlannerLogging.setLogActivePathCallback(path -> Logger.recordOutput("Odometry/Trajectory", path.toArray(new Pose2d[0])));
  PathPlannerLogging.setLogTargetPoseCallback(pose -> Logger.recordOutput("Odometry/TrajectorySetpoint", pose));
  ```
  With DataLogManager, PathPlanner's own NetworkTables telemetry is recorded as it is.
- **Use:** one row per path per log: the auto routine, start time, duration, error at the start, largest, typical (RMS) and final error, and the heading errors. **Error graph** opens the position and heading error over time.

### Compare matches

- **For:** one table of numbers across every open log, to see which match was different.
- **Needs:** nothing extra; each column fills in if the log has the data.
- **Use:** see section 2.3. Click a value to go there; **+ Field** adds min, mean and max of any number over enabled, auto, teleop or the whole log; a button makes a log the reference.

### Log info & health

- **For:** what is in a log and what it lacks.
- **Use:**
  - the file, duration, records, era, loggers, event and match, alliance, auto routine, wall clock, where robot state was read from, first enable and auto start;
  - the alignment offset and a typed **nudge**;
  - **logging health:** every signal Brownout recommends, with a check or a cross, why it matters and how to log it;
  - **Field names:** which field Brownout uses for each role (battery voltage, robot pose, swerve states, ...), in field boxes grouped like Robot setup's. Drop or type the right one if it guessed wrong; it is saved in the robot profile for every log from that robot.

## 9. The pages (left column, or H and Ctrl+1, 2, 3, 4)

**What happened?** (H): the first page, for what to look at first.

- **The title** is the most important thing that happened, in any open match.
- **What stands out:** one row per finding, the worst first: brownouts (with what was drawing the current), restarts, lost connections, errors, cameras that stopped or disagreed, and position jumps. Each shows the few seconds of measurement around it. Click the time to go there; the button opens the page that shows it.
- **Slow loops** are only counted. Click **Show 35 slow loops** for their times.
- **Side by side:** lowest battery, highest current, the mechanism that differs the most between matches, farthest off the auto path, camera error and energy. A match clearly apart from the others is bold. Click a value to go to that moment.
- If the log lacks something this page needs (battery voltage, say), the i beside the title says so.

**Was power OK?** (Ctrl+3 or P): section 2.1.

**The timeline under these two pages** is short: battery voltage per match over auto (hatched) and teleop, with a badge for each thing that stands out. **Drag** in it to move through the match, **click a badge** to go there, **Space** plays, **G** goes to a typed time. The Workbench, What was it doing? and Robot setup have the full timeline (section 5).

**Workbench** (Ctrl+1): your grid of panels and layouts (section 7), with the field list on the left. It stays as you left it while you are on the other pages.

**What was it doing?** (Ctrl+2): made for checking the log against what really happened.

```
+-------------------------------+-------------------------------+
|  match video                  |  2D field                     |
|  (Choose video, Sync, Log)    |  (Display, zoom)              |
|                               |                               |
+-------------------------------+-------------------------------+
|  Moments to check: 0:58.0 teleop  Camera 0 was 1.10 m from... |
|                    0:59.0 teleop  Robot position jumped 0.58 m |
+---------------------------------------------------------------+
|  timeline                                                     |
+---------------------------------------------------------------+
```

- The video and the field sit **side by side at the same height**: both are wide, so side by side is what fits a laptop. A narrow window stacks them.
- The field shows only the log whose video is shown; the video side's **Log** menu picks it.
- **Moments to check:** position jumps, camera disagreements, brownouts, connection losses and restarts, in match time. Click one to go there. If the log has no robot pose or no camera estimates, the list says so instead of looking clean.
- Walkthrough: section 2.2.

**Robot setup** (Ctrl+4): the field with the field list beside it, to drag fields onto the field and say what they are, and the whole robot profile in tabs. Section 12.

Layout and Add panel only show in the Workbench. The other pages' own panels are never saved into your layouts or presets.

**Several windows** (Ctrl+Shift+N, the Window menu (press Alt), or just start Brownout again): another window on the same logs and the same time, for a second monitor. Put What was it doing? in one and your graphs in the other.

- **Shared by all windows:** the open logs, their order, colors, offsets and hidden/shown state, the alignment mode, match or whole log, bookmarks, and time: the cursor, the zoom, the selection and playback. Open, close or line up a log in any window and the others do the same; press Play or Pause in any window.
- **Each window's own:** its page, the match picked in the left column, its panels and layout, the sidebar and the timeline height. The window title names its page, and the **Window** menu (press Alt) lists the windows to switch between.
- Playback keeps time even when the window you pressed Play in is minimized.
- Only the first window saves the layout and the session. A later window starts from the saved layout, and what you change in it lasts until you close it. When the first window closes, the next one takes over saving.
- Settings, presets, robot profiles and video syncs changed in one window reach the others.
- Each window reads the logs itself, so every extra window uses that memory again.
- Starting Brownout again while it runs opens a window in the running app (with any logs you started it with), never a second copy: a second copy would start with nothing and save nothing.

## 10. Things Brownout works out for you

- **Robot state and match info** (enabled, auto, teleop, event, match number, alliance) from whichever logger wrote the file: AdvantageKit, DataLogManager, the 2027 Driver Station.
- **Fields by role:** battery voltage, total current, PDH channels, robot pose, swerve states, chassis speeds, the active path and target, loop time, CAN use and more. A wrong guess is corrected once (drop the right field on the field in Robot setup, or Log info & health, or Robot setup, Names) and remembered for that robot.
- **Cameras** from field names (AdvantageKit's vision template, Limelight `botpose` arrays). Each camera gets fields for the tags it sees, how many, and its estimate error (`/Brownout/Vision/<camera>/...`).
- **Commands, the controller, PathPlanner paths and the auto routine**, from their usual field names.
- **Events:** brownouts, program restarts (not the normal start-up), loop overruns (naming the slowest part), errors, warnings (repeats grouped), alerts, connection losses.
- **Position and vision findings:**
  - a camera's estimate stays 0.5 m or more from the robot's position for at least 0.25 s while enabled;
  - the robot's position jumps 0.25 m or more, faster than a robot drives (usually a vision correction snapping it). Jumps in the first half second of auto or teleop are left out: robot code resets the position there on purpose;
  - each finding names the auto path and commands that were running ("Robot position jumped 0.58 m during ElevatorToHeight");
  - they show on the timeline, in the console, What happened?, Compare Matches, What was it doing? and the match report;
  - the thresholds are first guesses.
- **Robot speed** from the pose (`/Brownout/Pose/Speed`), ignoring jumps; **electrical power** (V times I); **path errors**; **current per subsystem** (`/Brownout/Subsystems/<name>/Current`). All appear in the field list like logged fields.
- **Brownouts only when the data can show them:** without battery voltage or a brownout flag, the report says brownouts are unknown, never "none".
- **Potato mode is offered** when drawing gets slow.
- **A match video is offered** when a log opens without one (section 11).

## 11. Match video

**Choosing a video:**

- **the video panel's "Choose video":** MP4 (H.264) and WebM play; phone HEVC clips need converting. The file and its sync are remembered per log;
- **offered automatically:** when a log opens without a video, Brownout looks for one whose name says the match (`Q12`, `qm12`, `Qual 12`, `2026nyroc_qm12`, `Match 12`). It looks in the log's own folder and in the **videos folder** set in Settings, General, and offers the best match in a message:
  - **Use it** loads it and opens the sync view; **Not now** is remembered;
  - an empty video panel lists the same matches as buttons;
  - names like `Q120`, `Practice 12` or `IMG_0012` are never matched, so rename phone clips to something like `Q12.mp4`.

**Syncing: the sync view** (opens after choosing a video, or click **Sync** in the video panel; it reads **Synced**, lit, once the video is synced). All the video controls for syncing live here; the panel itself has none:

- **Video controls of its own:** Play at 0.25x, 0.5x or 1x (Space); Left/Right one frame; Shift+Left/Right one second; comma and period five seconds; a box to type a video time; sound on or off (the start horn and the teleop bell help).
- **Zoom in on the picture** (to read a robot's bumpers or the field lights): the wheel on the video zooms around the pointer, drag to move it, **Fit** or a double-click for the whole picture.
- **The video timeline:**
  - press or drag to move through the video;
  - **scroll the wheel to zoom in down to single numbered frames**, then click one to show it;
  - drag the time scale or use the middle button to pan; double-click shows the whole video; `=` and `-` zoom too.
- **Frame steps use the video's own frame rate**, measured when it loads (shown in the readout as "frame 300 · 30 fps").
- **The log strip:**
  - this log's modes, robot speed (its samples as dots when zoomed in), and markers: auto start, robot starts moving, teleop start, teleop end;
  - press or drag to pick the log moment; it snaps to markers (Alt: no snap);
  - it zooms and pans like the video timeline and holds still while you drag.
- **Pair:**
  1. pick the log moment;
  2. find the same frame in the video;
  3. press "This frame is ...".

  Play the video and a white line on the log strip moves with it; robot speed should rise when the robot starts moving. **Apply** (Enter) saves; Esc cancels.

- **A video that drifts** (its clock runs slow or fast, so the sync slips as the match goes on): pair a **second moment** late in the match (teleop end). The view says how far off the clock is ("runs 1.5% slow"), and Brownout plays the video faster or slower to match. Pairs that disagree by more than about 20% are refused as a mistake. "Clear pairs" starts over.
- **Remove sync** (in the sync view, once a video is synced) forgets the sync and keeps the video.
- Inside the sync view nothing moves the shared time until Apply, and the app's own shortcuts are paused.

**After syncing**, the video follows the timeline, including the playback speed:

- **hover Synced** for the details (which log, where video 0:00 lands on the timeline, any clock correction); the panel shows only the video's own time under the picture;
- to fine-tune or change the sync, click **Synced** to open the sync view again: it starts from the saved pairs;
- dragging the timeline keeps the picture moving. With phone video (few keyframes) it updates several times a second rather than every frame;
- the panel says when the video starts after, or ended before, the current moment.

## 12. Robot setup (left column, or Ctrl+4)

A preset says where panels go; a **robot profile** describes the robot and applies to every log from it. **Robot setup** is the one place for it, built around the field (Settings has no Robot tab):

```
+-----------+----------------------------------+----------------------+
| field     |   the 2D field                   | profile: My robot    |
| list      |     [robot] ---- tag 12          | Field Robot Cameras..|
| (drag     |                                  | 6 of 7 set           |
|  from     |   drop a field here: what is it? | Robot                |
|  here)    |                                  | Position     Robot   |
+-----------+----------------------------------+----------------------+
| timeline                                                            |
+---------------------------------------------------------------------+
```

- **Drag a field onto the field** and a menu at the drop point asks what it is. It offers only what that kind of field can be:
  - a position (Pose2d, Pose3d, a pose array): **the robot's position**, **where a camera thinks the robot is** (one of the cameras, or a new one), **where the path wants the robot to be**, or the **vision estimate** of all cameras together;
  - a list of poses: **the path being followed**, **the tags a camera sees** (their positions), or a camera's estimate;
  - a list of numbers: **the IDs of the tags a camera sees**. A Limelight `botpose` array sets a camera's estimate and its tags at once;
  - a number (an angle): **turns a part of the robot** (one of the parts, or a new bar at the center); radians, degrees or rotations are guessed from the name;
  - swerve module states (measured or setpoints) and chassis speeds.
    The answer goes into the profile, so every log from this robot follows, and the field shows it at once. The first camera you drop keeps the cameras Brownout found by name.
- **The field here is bare:** no field strip and no toolbar, because its fields are the lines on the right and its display options belong to the field panels. Wheel zooms and drag pans; **Fit** in its top right corner (or a double-click) shows the whole field again, centered.
- **Field** (tab): everything the field shows, one line each: a label on the left and the field's own name on the right. Hover a line for the full name and the types it takes. It starts with a summary ("6 of 7 set, 2 cameras. Not set: Chassis speeds."), then groups:
  - **Robot:** position, chassis speeds; **Path:** active path, target pose; **Swerve:** measured, setpoint;
  - **Vision:** the combined estimate, then one folded line per camera showing which of its fields it logs (Estimate, IDs, Positions); click a camera to open its three fields. **Add a camera** takes any camera field and makes a new camera;
  - **Turning parts:** each part's angle, and **Add a part**.
    An empty line says "Not set" in a dashed box. Drop on a line, or click it and type (see Field boxes in section 6).
- **Profile** (top): the profile's name is the menu that picks it, next to which open logs use it; the more button makes a new one, duplicates, renames, exports (to share it; profiles are saved on this computer), imports or deletes. It warns when the profile names fields the open logs do not have.
- **Robot** (tab): one line per setting, in groups: **Size** with bumpers (no upper limit), **Appearance** (how many parts, and **Edit** for the robot editor, below), **Swerve** module order and full-scale speed. Hover a line for what it does;
- **Cameras** (tab): the camera editor, below: each camera's name and color, then its Estimate, Tag IDs and Tag positions as one line each, like the Field tab, and where it is mounted;
- **Power** (tab): the power subsystems, below;
- **Names** (tab): every field Brownout looks for by name, in folding groups (Power, Code and health, On the field), one line each showing what it found. Drop or type the right field on a wrong guess; the clear button goes back to finding it by name;
- **Logs** (tab): one line per open log with its color, the profile it uses (chosen per log and remembered per file; otherwise the best match of field names, else the last one used; several profiles are fine, for a practice robot), and the **favorite fields**;
- the **controller layout** is set in the Controller panel;
- **power subsystems** (subsystem editor):
  - **Suggest** groups motor currents by folder (`Subsystems/Elevator/...` becomes Elevator), preferring supply over stator current;
  - assign PDH or PDP channels (each shows its peak current) or logged current fields (chips with + Field; a field moves from another subsystem);
  - "Not assigned" is the total minus everything assigned; a channel named in the power report shows its name on its chip;
  - fields that look like stator current get a warning;
- **cameras** (camera editor): a name plus any of three field boxes (estimate, tag IDs, tag positions) and where it is mounted. "Copy the cameras found" turns the detected ones into an editable list;
- **robot appearance** (robot editor, also from the field's Display options):
  - **parts:** rectangles, ellipses, pictures and SVGs (pictures up to 512 px, SVGs up to 300 kB, kept inside the profile); place them by typing or by dragging in the preview; order, opacity and color; up to 24 parts;
  - **turning with a logged angle:** link a part to a logged angle (radians, degrees or rotations, reversed, a zero offset);
  - **turn point:** choose its center, back end, front end, left side or right side, or **drag the round pivot marker**. When the pivot sits at the part's center, a plain drag moves the part and **Alt-drag** moves the pivot;
  - **attached to another part:** the part moves with that part's turn, and its own angle adds on top (a wrist on an arm, a claw on a turret);
  - **the test angle** slider previews every linked part turning;
  - **the preview's view is yours:** the wheel zooms around the pointer, dragging empty space (or the middle button anywhere) moves the view, and it is not held to the robot. It fits the robot when the editor opens; **Fit** or a double-click on empty space fits it again. It never refits while you drag a part;
  - **Undo and Redo** buttons in its header, and Ctrl+Z / Ctrl+Shift+Z, take back part changes ;
- **export and import** a profile as one file, pictures included, to share a setup with the team.

## 13. Reports and exports

- **Match report** (File menu): a one-page PDF per log for the pit:
  - battery voltage over the match;
  - every brownout with what drew the most;
  - power by subsystem, deepest dips, battery resistance;
  - loop overruns, restarts, connection losses, first errors;
  - per camera how often it saw a tag and where it was blind;
  - position and vision findings.

  It looks like the app: the same typeface (carried inside the page, which still fetches nothing), auto in light orange (striped) and teleop in light blue, as in the app, and red only for brownouts. Sections with no data are left out, and what the log lacks is listed. With several logs open it asks which one.

- **CSV** (File menu, Ctrl+E): the active panel's fields over the selection, or the visible range, one column set per log.
- **Panel pictures:** copy (Ctrl+Shift+C) or save a PNG (Shift-click the picture button).

## 14. Settings

- **General:**
  - Potato mode, and whether to offer it;
  - always use compact view;
  - let graphs and the field move time;
  - reopen the last session;
  - the **videos folder**;
  - brownout threshold (6.3 V roboRIO 1, 6.75 V roboRIO 2, or higher), season field, AprilTag map (built-in welded or AndyMark, or your own JSON).
- **Appearance:** dark or high-contrast theme (Brownout has no light theme; if you had it set, it opens in dark). In both the interface is grey, so color means a log; a switched-on button is a light fill, and checkboxes and sliders are grey too; the color of each log and of each robot mode. Logs you had kept at the old default colors move to the new ones.
- **Robot:** the robot profile (section 12).
- **Keybinds:** every shortcut can be rebound. Click a key and press the new one; a key already in use moves to the new command, and the old one is unbound. Reset one or all.
- **Demo logs.**

**Potato mode** (Ctrl+Shift+P) is for slow laptops: 30 draws a second at 1x resolution, coarser graphs, no hover readouts in other panels, short trails, tables that update when you stop moving. Without it, panels draw at most 60 times a second, also on 144 Hz and faster screens, which leaves the graphics card free for the match video.

## 15. Keyboard shortcuts (defaults; all rebindable)

| Key                               | Does                                                 |
| --------------------------------- | ---------------------------------------------------- |
| Space                             | Play / pause                                         |
| Left / Right                      | Step one loop cycle (20 ms)                          |
| Shift+Left / Shift+Right          | Jump 1 s                                             |
| `[` / `]`                         | Previous / next robot-mode change                    |
| G                                 | Go to a typed time                                   |
| B                                 | Bookmark at the cursor                               |
| Esc                               | Clear the selection and the cursor                   |
| M                                 | Zoom to the match                                    |
| F                                 | Zoom to the whole log                                |
| A / T / E / S                     | Zoom to auto / teleop / enabled / the selection      |
| = / -                             | Zoom in / out (time)                                 |
| Ctrl+Z / Ctrl+Shift+Z             | Undo / redo                                          |
| Ctrl+O                            | Open logs                                            |
| Ctrl+S                            | Save the layout as a preset (updates the active one) |
| Ctrl+E                            | Export CSV                                           |
| Ctrl+Shift+C                      | Copy the active panel as an image                    |
| Ctrl+B                            | Show / hide the field sidebar                        |
| Ctrl+T                            | Cycle the timeline height                            |
| Ctrl+Enter                        | Maximize / restore the active panel                  |
| H                                 | What happened?                                       |
| Ctrl+1                            | Workbench                                            |
| Ctrl+2                            | What was it doing?                                   |
| Ctrl+3 or P                       | Was power OK?                                        |
| Ctrl+4                            | Robot setup                                          |
| Ctrl+Shift+P                      | Potato mode                                          |
| Ctrl+Shift+N                      | New window on the same logs and time                 |
| Ctrl+,                            | Settings                                             |
| ?                                 | Guide, shortcuts and tips                            |
| F1                                | Open the guide                                       |

**Number boxes take math.** Anywhere you type a number (part sizes and positions, robot size, camera mounts, graph limits, thresholds, offsets, full-scale speed), you can type a calculation instead: `0.09448 * 360`, `(27 + 3) / 39.37`, `2^12`, `sqrt(2) / 2`, `pi / 4`. It works out when you press Enter or leave the box, and the box then shows the result. It knows `+ - * / % ^`, parentheses, `pi`, and `sqrt abs sin cos tan asin acos atan round floor ceil min max hypot atan2` (angles in radians). Text that is not a number is marked red and changes nothing; Esc puts the old value back. **The box remembers the math:** while its value is still what the math gave, the number is underlined with dots and its tooltip shows the math; click into the box and the math is back, ready to edit. It is remembered per box (this part's position, this robot's length) across restarts. Time boxes (the timeline's `t =` and zoom boxes, the sync view) keep their formats such as `1:30` and `500ms`, and take math in seconds too: `60 + 12.5`.

**In the video sync view only:** Space play/pause; Left/Right one frame; Shift+Left/Right one second; comma/period five seconds; `=` / `-` zoom the video timeline; Enter apply; Esc cancel.

**In the field search only:** Tab turns the faint type into a filter; Backspace on an empty search removes the last type; Esc clears.

## 16. Mouse gestures that are easy to miss

| Where                                        | Gesture                                                            | Does                                                      |
| -------------------------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------- |
| Overview strip                               | click its label (Match / Whole log)                                | switch what the timeline covers                           |
| Overview strip                               | drag a grip / the middle                                           | resize / move the visible window (snaps; Alt: none)       |
| Timeline lanes                               | press / drag                                                       | place / scrub the cursor (snaps; Alt: none)               |
| Timeline lanes                               | Shift-drag                                                         | select a range; drag its edge grips to adjust             |
| Timeline lanes                               | Alt-drag a log's lane                                              | nudge that log's alignment                                |
| Timeline                                     | drag the time scale, or middle-drag                                | pan                                                       |
| Timeline                                     | double-click                                                       | show everything it covers                                 |
| Timeline                                     | Alt-click a track label / "Bookmarks"                              | remove that track / all bookmarks                         |
| Timeline                                     | drag / double-click its top edge                                   | resize / automatic height                                 |
| Left column                                  | click a match's square / name                                      | hide or show it / fade the others                         |
| Timeline under the pages                     | drag / click a badge                                               | move through the match / go to what stands out            |
| Was power OK?                                | click a mechanism with an arrow                                    | split it into its motors                                  |
| Field list                                   | type a type, then Tab                                              | filter by that type                                       |
| Field list                                   | Ctrl-click / Shift-click / drag a folder                           | select some / a range / add a whole folder                |
| Field list                                   | double-click a field                                               | add it to the active panel                                |
| Field list                                   | drag / double-click its right edge                                 | resize / default width                                    |
| Grid                                         | double-click a tab                                                 | maximize / restore that panel                             |
| Grid                                         | drop fields on an empty spot                                       | create the right panel for them                           |
| Any panel                                    | Shift-click the picture button                                     | save a PNG instead of copying                             |
| Graph                                        | wheel / drag on an axis                                            | zoom / pan that axis only                                 |
| Graph                                        | double-click                                                       | back to auto-fit                                          |
| Graph                                        | click the legend strip                                             | open the full legend                                      |
| 2D field                                     | wheel / drag / double-click                                        | zoom / pan / fit (zoom out and pan past the field freely) |
| Video (panel and sync view)                  | wheel / drag / double-click on the picture                         | zoom / pan / fit, like the 2D field                       |
| Commands                                     | click a run                                                        | go to where it started                                    |
| Console, Compare, Statistics, Power, Moments | click a line or value                                              | go to that moment                                         |
| Robot editor                                 | drag the round marker (Alt-drag when it sits at the part's center) | move the pivot                                            |
| Robot editor                                 | wheel / drag empty space / double-click empty space                | zoom / move the view / fit the robot                      |
| Sync view                                    | wheel on the video timeline                                        | zoom down to single frames                                |
| Sync view                                    | Alt while picking on the log strip                                 | no snapping to markers                                    |

## 17. Where things are stored

On this computer only (nothing is sent anywhere):

- **The browser storage of the app:**
  - settings and keybinds;
  - the last session's logs;
  - the current layout and your presets;
  - robot profiles (with their pictures), battery labels and history;
  - videos and their syncs;
  - timeline and view choices;
  - declined video offers.

  A robot profile export is the way to move a setup to another computer.

- **The app's data folder:** custom field pictures, and the chosen videos folder.
- With several windows open, only the first one saves the layout and the session (section 9).
- Logs and videos stay where they are; Brownout remembers their paths. If a video moves, the panel asks for it again and keeps the sync.
