# ValleyVis

An auto path visualizer for **ValleyLib 2.0.0 + Pedro Pathing 3.0.x** on the FTC **BIOBUZZ** field. It works like the Pedro Pathing Visualizer, and it exports Java you can paste straight into a `team2844` auto (`AutoBase` + `PedroAutoDsl`). The examples are the team's Up, Down and Solo routines, and the defaults match `Constants` (L = 17.04, W = 12.83, from the CAD) and `GlobalConstants`.

Everything is editable:
- **Paths:** lines, Bézier curves with any number of control points, and multi-segment paths.
- **Headings:** linear (short or long way, with `endT`), constant, tangent, reverse tangent, facing a point, and piecewise.
- **Speed:** max speed and timeout per path.
- **Actions between moves:** subsystem commands and instant code, run alone or in parallel, with optional timeouts.
- **Actions during a move:** commands that run for the whole path (`deadlineWith`), and **markers** that fire at a % of the path.
- **Other steps:** wait times, turns in place (`TurnToCmd`), **auto routes** (the team's own `DriveSubsystem.autoRoute()`, run in the page), and raw Java.
- **Sim tab:** put pollen and nectar on the field and run the team's real code (the `DetectionFactory` state machine, or any `@Autonomous` OpMode) against a simulated robot, webcam, intake and shooter.
- **Keep-out zones:** rectangles, circles and polygons. Each has a "stay at least *x* in away" clearance measured from the robot's **edge** (rotated L × W footprint).
- **Settings page:** robot size, motion estimates, match timing, named constants, field points, the command library and every Java name and package.

## Run it

It's a static site with no build step:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static host works, because ES modules need `http://`, not `file://`.

**Live site:** <https://vis.vcs-robotics.com> (custom domain set by the `CNAME` file; <https://elluveride.github.io/valleyVis/> redirects there). It is served from the `gh-pages` branch. Every push to `main` runs the tests and, if they pass, copies the commit to `gh-pages` (`.github/workflows/pages.yml`). You can also push a branch there directly with `git push origin HEAD:gh-pages`.

## Using it

| Do this | How |
| --- | --- |
| Move a point | Drag ● (segment ends) or ■ (control points). Hold **Shift** to turn off snapping. |
| Aim a heading | Drag the round knob in front of the ghost robot. |
| Add or remove a control point | **Double-click** the selected path to add one. **Right-click** a control point to remove it. |
| Use robot constants | Type expressions like `144-L/2` in any coordinate field. They export as `144.0 - Constants.ROBOT_LENGTH / 2.0`. |
| Run something while driving | In the path step, use *While driving* (whole path) or *Markers* (at a %). |
| Mark a no-go area | Open the *Zones* tab, pick Rectangle/Circle/Polygon, draw it, then set the clearance. |
| Check red | Use the Blue/Red toggle. You design in the blue frame, and red is previewed through `AutoPaths.RED` (`mirrorX(72).mirrorY(72)`). |
| Get code | Click **Export**. The tabs you will want are first: *Routine class*, *Blue/Red OpMode*, *Park route* and *Point array*; the rest sit under *Other formats*. |
| Export for a robot without a PedroSubsystem | In *Export → Routine class*, switch the builder to **AutoDsl**. The routine is built with ValleyLib's plain `AutoDsl.auto(b -> ...)` and drives Pedro's `Follower` directly through small `follow()` / `turnTo()` helpers it writes into the class. *Settings → Java export → Fill in for* has a preset for team 12841's CompBot layout. |
| Keep several autos | **Routines ▾** lists every routine saved in this browser. Edits save as you go, and each routine has its own undo history. Examples and opened files are added to the list; nothing is overwritten. |
| Send a routine to a teammate | **Share** copies a link that holds the routine (optionally with your robot settings). Nothing is uploaded: the link itself is the data. Or use *Routines → Save this routine as a file* and commit the `.vvis.json`. |
| End a path on a shared spot | Pick a **Named pose** in the path editor, or drag the path end near one and it snaps. Poses with Java (like `AutoPaths.xFlower(f)`) export as that expression. Edit the list in *Settings → Named points*. |
| See what the robot is doing | While playing or scrubbing, the bottom-right of the field shows the current step and the commands running at that moment. |
| Use it at a competition | After one visit the site works **offline**, and browsers offer to install it as an app. |
| Pick up a ball it finds itself | Add a **+ Pickup** step. The robot looks with a HuskyLens, turns toward the search area if nothing is in view, then drives at the nearest ball of that color and stops with it at the intake. Drag the ● practice spot to see how it behaves with the ball in different places (the robot goes wherever the real ball is), and the ■ corners to set where balls count. Paths after a pickup are built from wherever the robot ended up. See *HuskyLens pickups* below. |
| Drive somewhere without drawing the path | Add a **+ Auto route** step and set (or drag) its target. The preview is the team's own `DriveSubsystem.autoRoute()` (compiled from the team repo, see *Sim tab*), so it goes around the hive and flowers exactly like the robot will. It exports as `new GoToCmd(drive, () -> drive.autoRoute(drive.getPose(), target))`, so it plans from wherever the robot really is. |
| Put balls on the field and run the detection code | Open the **Sim** tab, click **+ Pollen** (or nectar) and click the field. Pick what to run (the `DetectionFactory` state machine from a start pose you drag, or one of the team's OpModes) and press **Run simulation**. Scrub the timeline: it shows the states (SEARCH / INTAKE / FULL), what the webcam tracked, pickups (●), shots (▲) and canceled commands (✕). See *Sim tab* below. |
| Change where the robot parks | The old park route preview is **off** by default now (the regular `team2844` AutoBase parks with `autoRoute()` instead). *Settings → Match → Simulate the AutoBase park route* turns it back on. Then click the **Park** card (or the dashed park route, or the *park* block on the timeline). Drag the park pose, its heading knob, or a corridor corner, or type values. Then use *Export → Park route (AutoPaths)* and paste it into `AutoPaths.java`, because the park is shared by every auto. *Reset to team code* puts it back. |
| Measure a distance | Turn on **Ruler** (top-right of the field) and drag between two spots. Esc puts it away. |
| See all shortcuts | Press **?**. |

### Exports

- **Paste-in methods:** `startingPose()` + `routine()`, plus a `reached()` helper if you used markers. Paste them into any class that `extends AutoBase`. This is the fastest way to test.
- **Routine class:** an abstract `XxxRoutine extends AutoBase` with its package and imports.
- **Geometry class + Routine (uses Geometry):** the team's two-file layout. The Geometry class holds static poses and paths (like `UpGeometry`), and the routine follows them (like `UpRoutine`). Use these two instead of "Routine class" if you want that layout.
- **Blue / Red OpModes:** `@Autonomous` subclasses that set `alliance()` and `target()` (untick *target()* in *Settings → Java export* if your AutoBase has none).
- **Builder:** *PedroAutoDsl* (`PedroAutoDsl.auto(drive, b -> ...)`, needs a `PedroSubsystem`) or plain *AutoDsl* (`AutoDsl.auto(b -> ...)` with only `valleyLib-core` and a Pedro `Follower`). With AutoDsl, paths become `b.command(follow(path))`, instant actions `b.run(() -> ...)`, and the routine starts by setting the follower's pose to `startingPose()`. Your own follow command can be used instead (*Settings → Java export → Follow command*, e.g. `new FollowCmd(robot, {path})`). HuskyLens pickups still need PedroAutoDsl.
- **Point array:** the routine as plain `(x, y, heading)` points: the poses you placed (optionally with curve control points) or points sampled every few inches along the drive with the time each is reached. Java `double[][]`, Java `Pose[]` built with `f.of` (so it mirrors for red by itself), CSV or JSON, in the blue frame or as red field coordinates, with or without the park route.
- **Park route (AutoPaths):** a replacement for `park(f)` and `routeToPark(f, from, alliance)`. It drives the route as you edited it and skips legs too short for Pedro to follow. Until you edit it, the park card shows the team's own `routeToPark` (commit 3ce19d4, Nov 17): across to the corridor at 75% speed, down it holding the heading, then in.
- **Vision setup:** the files a pickup step needs, added once: `HuskyCamera` (pixel → field maths, the same as the preview), `HuskyLensSubsystem`, `VisionPickupCmd`, a `HuskyLensCheck` TeleOp, plus lines for `Constants.java` and `Subsystems.java`. It moves up next to the main exports once the routine has a pickup.

Markers export as `drive.follow(path).deadlineWith(Commands.sequence(Commands.waitUntil(() -> reached(segment, inchesLeft)), cmd))`. `reached` reads `follower.pathIndex()` and `follower.remainingDistance()`, and does not use `completion()`, because in Pedro 3.0.1 `completion()` mixes the current segment's t with the whole path on multi-segment paths. ValleyLib's scheduler runs subsystem `periodic()` (and so `follower.update()`) before commands, so the check always sees the current path.

### HuskyLens pickups

- **Which camera:** the original DFRobot HuskyLens (SEN0305). The BIOBUZZ manual allows it by name (R702, Example 5) and the FTC SDK has a driver for it (`com.qualcomm.hardware.dfrobot.HuskyLens`). It plugs into an I2C port and is set up as a "HuskyLens" device in the robot configuration. The HuskyLens 2 is not covered by that rule or the SDK.
- **Setting it up:** teach each ball color in *Color Recognition* (pollen is yellow; nectar is your alliance color) and enter the IDs in *Settings → Camera*, along with where the lens is on the robot. DFRobot does not publish the field of view, so run **HuskyLensCheck**: put a ball at known spots and use the dpad to adjust tilt and field of view until the numbers on the Driver Station match. Copy them back into Settings and tick *checked*.
- **What the robot does:** it looks along its heading; if nothing is there it turns toward the search area in steps (looking the whole time), then sweeps the other way. Once it sees a ball of the right color inside the search area, it drives at it nose-first and stops `reach` short of it (half the robot length by default, so the ball is at the bumper). It re-aims if the ball turns out to be somewhere else until the last few inches, where the ball drops out of view. It ignores the other alliance's nectar and anything outside the area.
- **Timing:** the timeline shows how long the preview took and, hatched, how long it could take if it has to give up (the step's timeout). The Problems tab warns if that worst case would run past AutoBase's 25 s.
- **No ball sensor yet:** the pickup ends when the robot reaches the ball. If you add a sensor later, type its check (for example `subsystems.intake.hasBall()`) in *Settings → Camera → Ball-in check* and the pickup also ends as soon as it is true.

### Sim tab (the team's real code)

The Sim tab and the Auto route step run the **team's own Java** in the browser. `teamsim/build.sh` takes `Team2844_Season2026` from [ValleyX/FtcRobotController](https://github.com/ValleyX/FtcRobotController) (the regular `team2844` package without the TeleOps, plus `team2844global`; set `TEAM_PKG=org/firstinspires/ftc/team2844simple` to build the simple one), Pedro Pathing and ValleyLib at the versions the team's Gradle files ask for, and small stand-ins for the FTC SDK (`teamsim/shims/`), and compiles it all to one JavaScript module with [TeaVM](https://teavm.org). Nothing is rewritten by hand: `DetectionFactory`, `DriveSubsystem.autoRoute()`, `AutoBase`, `TrackCmd`, `ShootCmd`, the camera code and the color ranges run as they are. The card at the top of the tab shows which commit it was built from.

What is simulated (`teamsim/harness/`):
- **Drive:** mecanum mixing from Pedro's `Mecanum`, max speeds from the team's `foresightConfig`, 0.12 s of lag. Odometry is perfect (the Pinpoint reads the true pose).
- **Webcam:** the team's `CameraBuilder` numbers (640×360, tilt, field of view, height, offset), except that by default each webcam sits where the CAD puts its C920 (*Simulated robot → Where the webcams are*). The team code still turns pixels into field positions with its own numbers, as on the real robot, and the tab lists the `CameraBuilder` values that would match the CAD. Every ball in view becomes a blob with the size and position a pinhole camera would see, 0.08 s late and with 0.7 px of noise, and goes through the team's `ColorBlobLocatorProcessor` filters (area, aspect ratio, circularity). So the range limit you see is the team's `MIN_AREA`.
- **Intake, transfer, shooters:** a ball touching the front bumper is taken while the intake runs, and the intake beam break (`inBreak`) blinks so `MatchInfo.ballCount` counts it. The transfer feeds one ball every 0.35 s through the gate for its type (`pollenGate` / `nectarGate`) when that gate is open, into its own flywheel (`pollenShooter` / `nectarShooter`), whose beam break blinks as it leaves. Flywheels spin up with a 0.6 s lag (change it under *Simulated robot*) and top out at the SDK's "achievable" 85 % of free speed. Preloads default to what `MatchInfo.ballCount` starts at (4). The turret's analog encoders and the Limelight are not simulated.
- **Time:** simulated. `System.nanoTime()`, `currentTimeMillis()` and `Thread.sleep()` in all of the code read and advance the sim clock, so a 30 s auto runs in about 0.2 s.

It also logs things the robot would not tell you: every command the scheduler cancels, and every time `autoRoute()` returns `null` (start or target inside an obstacle once the robot's size and `SAFETY_MARGIN` are added), which makes the `GoToCmd` or `TrackCmd` asking for it do nothing.

**Updating it after you change robot code:**
- Push your code, then on GitHub open *Actions → Update the team simulator → Run workflow* (`.github/workflows/teamsim.yml`). It rebuilds, runs the tests and publishes the site, and only commits when the team code changed. It also runs every night.
- Or build it yourself (needs git, curl, node 20+, a JDK 17+ and Maven):

  ```bash
  teamsim/build.sh                       # newest master from GitHub
  teamsim/build.sh ~/FtcRobotController  # your checkout, including changes you have not pushed
  TEAM_REF=my-branch teamsim/build.sh    # another branch
  ```

  It writes `assets/teamsim/` (about 390 KB) in roughly 10 seconds. Reload the page.

`teamsim/generate.mjs` finds what to run by reading the code: `@Autonomous` OpModes, the class with `getStateMachine()` and its states, `AutoPaths` poses, the webcam builder chain and `ProcessorFactory`'s filters. If you rename things it warns in the build log and in the Sim tab card instead of failing.

### Robot CAD

The robot is drawn and checked with its real top-down outline, taken from the team's STEP file: wheels, intake funnels, both turrets and flywheels, the Limelight and the front bar (Flower-Arm) show once the field is big enough. *Settings → Robot* switches between the CAD outline and a plain L × W box, and sets where the front bar (flower ramp) starts: in (up) by default, as on the real robot. A step whose command calls `flowerRampDown()` moves it out from that point and `flowerRampUp()` brings it back in ("Front bar out" / "Front bar in" in the command library, or a path marker), and the drawing, keep-out and wall checks follow it. The pose is the centre of the body's bounding box with the bar in, which is what `ROBOT_LENGTH`/`ROBOT_WIDTH` assume; the drive-wheel centre is 1.38 in behind it. Keep-out and wall checks use the outline's convex hull. The outline is cleaned to straight lines: edges within 12° of an axis are squared off and small slants become square steps that keep the outermost point.

| | from the CAD |
|---|---|
| Body | 12.83 in wide, 17.04 in long (8.52 in each way from the pose) with the bar in, 11.78 in ahead of the pose with it out, 17.65 in tall |
| Front C920 | 6.47 in forward, centred, lens 7.61 in up, facing ahead, 15.0° down |
| Left C920 | 5.29 in forward, 5.59 in left, 9.46 in up, facing left (90°), 18.9° down |
| Right C920 | 5.23 in forward, 5.60 in right, 9.45 in up, facing right (−90°), 18.9° down |
| Limelight 3A | 2.29 in forward, 1.78 in right, window 17.35 in up, aimed 60° up; it sits under the nectar turret and turns with it (6.8° left as modelled) |

Each C920's optical axis is the axis of its lens cone in the model. The CAD gives the mount, not the field of view, so the sim keeps the team code's 69.2° × 42.4°.

To update it from a new STEP export (needs Python with `cadquery`, `numpy`, `scipy`, `matplotlib` and `Pillow`; a 750 MB file takes about 15 minutes):

```bash
python3 -I tools/cad/dump.py robot.step parts/    # every part as BREP + world bounding box
python3 -I tools/cad/names.py robot.step parts/   # real part names
python3 -I tools/cad/mesh.py parts/               # triangles for the top-down projection
python3 -I tools/cad/outline.py parts/ src/robotcad.js
```

`outline.py` finds parts by name (`104MW` wheels, `Flower-` bar, `C920`, `Intake Funnel`, `Turret (3208`, `Flywheel`, `Limelight`), so keep those names in the CAD. The STEP file itself is not part of the site.

### Field frame

The bundled image is drawn with Pedro **+x up** and **+y left**, with the origin at the bottom-right. That matches the team's coordinates: blue garden at (144,144), flowers at (96,0)/(144,96)/(48,144)/(0,48), blue park on the x=144 wall at y=24. You can rotate the view or upload your own image under *Settings → Field view*.

## How faithful is the preview?

- **Geometry and headings match Pedro 3.0.1 exactly.** That includes Pedro's adaptive arc-length table, how `CompoundCurve` splits `t` by segment length, how `PiecewiseInterpolator` re-scales `t` per piece, and which way `longLinear` turns at the tie cases. Two test files compare against output from the real library: the team's own paths (`tests/pedro-parity.test.js`) and 255 random paths with random headings (`tests/pedro-fuzz.test.js`). Positions, completions and headings agree to 1e-6.
- **Timing is an estimate.** It uses a trapezoid profile with a curvature speed cap, and it is not Foresight's controller. Top speed does follow Pedro's mecanum model (fast nose-first, slower strafing, slowest on diagonals). Tune *Settings → Motion* against a stopwatch.
- **Command timing follows ValleyLib's rules.** A timeout ends a step at whichever comes first, a parallel group waits for its slowest command, and commands running during a path are cut when the path ends.
- **Timeouts are simulated** like `AutoBase`: the routine is cut at 25 s, then the park (`autoRoute()` to `AutoPaths.park`, then a turn) gets up to 4.75 s.
- **Pickups use the same camera maths as the robot.** The preview and `HuskyCamera` share one projection, and the vision backtest below runs the exported `VisionPickupCmd` against a simulated robot and camera to check it ends where the preview said. The preview still only knows where you *expect* the ball to be, and its accuracy depends on the camera numbers you measured.

## Things Pedro 3.0.1 does that the tool handles for you

These were found by running exported code against the real library (see *Backtest* below).

| Pedro behaviour | What ValleyVis does |
| --- | --- |
| A piecewise heading on a multi-segment path throws (`NullPointerException` or `IllegalArgumentException`) on about 1 path in 9, because of rounding at the segment joints. | The export wraps those headings in a small `jointSafe(...)` helper. 0 of 100,000 random paths throw with it. |
| A control point exactly on the start of its curve makes the follower throw `Cannot normalize 0 vector`. The same happens on the end with a tangent heading. | Reported as an error in the Problems tab. |
| A zero-length line, a piecewise heading whose pieces are out of order or stop short of 1.0, or a speed cap of 0 all throw. | Reported as errors. |
| `follower.completion()` mixes up segment and whole-path progress on multi-segment paths, and `remainingDistance()` is only refreshed by `update()`, so right after `follow()` it still holds the previous path's value. | Markers use `pathIndex()` and measure the distance left on the current segment from the robot's pose. |
| `hold()` never sets the follower busy (only `follow()` does), so a turn that waits on `isBusy()` or `PedroSubsystem.isIdle()` finishes the moment it starts. `team2844simple`'s `TurnToCmd` does this. | The AutoDsl export's `turnTo()` and `VisionPickupCmd` wait until the heading is within 2°. |
| A `tangent` or `facingPoint` piece inside a piecewise heading is evaluated at a re-scaled `t`. | The preview shows what the robot will really do, with a warning. |

## Backtest

`tests/backtest/run.sh` checks the exporter against the real libraries. It:

1. generates random routines that use every feature, plus shapes Pedro rejects;
2. exports them and compiles the Java against the Pedro Pathing 3.0.1 and ValleyLib 2.0.0 sources (with small stand-ins for the FTC SDK and the team classes);
3. builds every routine for both alliances the way the follower would, and compares what happened with what the Problems tab predicted;
4. compiles the exported park route and runs it from hundreds of end poses on both alliances, comparing every leg with the preview.

The last full run covered 1,000 routines (2,000 builds): every "this will throw" and "this is fine" prediction matched. The park check also compiles the team's own `routeToPark` (3ce19d4) and confirms the unedited park card matches it leg for leg. It needs a JDK, Node, Python 3, git, curl and unzip:

```bash
tests/backtest/run.sh
```

`tests/backtest/vision/run.sh` does the same for pickups. It compiles the Vision setup files and routines with pickups against Pedro 3.0.1 and ValleyLib 2.0.0, with stand-ins for the FTC SDK 12.0.0 classes they use (same signatures, checked with `javap`). Then it runs `VisionPickupCmd` closed-loop on a simulated robot whose camera renders the ball into whole pixels, and compares each run with the preview. On 1,000 random scenarios (random camera mounts, ball spots, scans, the other alliance's nectar in view), the found/not-found verdict matched every time, the end pose was within 0.93 in, and the time within 0.16 s.

```bash
tests/backtest/vision/run.sh
```

`tests/backtest/autodsl/run.sh` checks the AutoDsl builder. It compiles routines in team 12841's layout against Pedro 3.0.1 and ValleyLib 2.0.0 (and confirms they need nothing from `valleyLib-ftc`). Then it runs them in real time: Pedro's real `Follower` and `Foresight` (team 2844's tuned constants) drive a simulated mecanum robot, and ValleyLib's real scheduler runs the routine. It checks that each path, turn, marker, wait and speed limit behaves as the preview says. It also runs team 12841's own `FollowCmd`, which never gets past its first path (it calls `follow()` every loop and waits for `idle()`, which Pedro never reaches while holding the end pose).

```bash
tests/backtest/autodsl/run.sh
```

## Development

```bash
npm test
```

This runs the node:test suites in `tests/` and needs no dependencies.

```bash
npm run e2e
```

This drives the real app in headless Chromium (every drag, tool, dialog and shortcut). It needs Playwright (`npm i -D playwright`, then `npx playwright install chromium`).

Code map (`src/`):
- `expr.js`: coordinate expressions → numbers / Java
- `geometry.js`: Bézier/line maths that mirror Pedro's `Curve`s
- `heading.js`: Pedro `Interpolator` semantics
- `resolve.js`: project → numeric model for an alliance, plus the "Pedro will throw" checks
- `schema.js`: repairs anything loaded from storage or files
- `simulate.js`: timeline, velocity profile, park route
- `collision.js`: footprint vs zones / walls
- `codegen.js`: Java export
- `lint.js`: subsystem conflicts, naming, heading hand-offs between paths
- `share.js`: share-link encoding
- `poses.js`: named poses (snapping, tying a path end to a pose)
- `points.js`: point-array export
- `park.js`: the park route after the routine (team-code version, edited version, and its Java)
- `camera.js`: HuskyLens projection (pixel ↔ field), what it can see, scan headings
- `vision.js`: plans a pickup the way `VisionPickupCmd` runs it
- `visionJava.js`: the Vision setup Java files
- `store.js`: routine library, undo/redo, settings, saving to the browser
- `render.js` / `interact.js`: canvas
- `ui/`: panels and dialogs
- `presets.js`: the team's existing Up / Solo / Down routines, rebuilt for comparison
- `teamsim.js`: loads the compiled team code (`assets/teamsim/`) and calls `autoRoute()` / `simulate()`
- `simplay.js` / `simrender.js` / `ui/simtab.js`: Sim tab playback, field drawing and panel

`teamsim/` holds the simulator build: `build.sh`, `generate.mjs` (assembles the sources and writes the glue code), `shims/` (FTC SDK stand-ins), `harness/` (the simulated world and the JS entry points) and `pom.xml` (TeaVM).

`sw.js` (repo root) is the offline cache. It lists every app file; `tests/offline.test.js` fails if a new file is missing from the list.
