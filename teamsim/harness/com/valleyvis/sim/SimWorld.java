package com.valleyvis.sim;

import java.util.ArrayList;
import java.util.List;
import org.firstinspires.ftc.vision.VisionPortal;
import org.firstinspires.ftc.vision.VisionProcessor;
import org.firstinspires.ftc.vision.opencv.ColorBlobLocatorProcessor;

/**
 * The field around the simulated robot: the balls, the webcam that sees them, the intake that
 * grabs them and the shooter that launches them.
 */
public final class SimWorld {
    public static final int POLLEN = 1, BLUE_NECTAR = 2, RED_NECTAR = 3;
    /** nominal YCrCb colour of each ball type, tested against the team's ColorRanges */
    static final double[][] YCRCB = {{0, 0, 0}, {189, 157, 38}, {79, 93, 196}, {81, 213, 99}};
    static final double[] RADIUS = {0, 1.4, 1.8, 1.8};

    public static final class Ball {
        public final int id, type;
        public double x, y;
        public String state = "field";
        Ball(int id, int type, double x, double y) { this.id = id; this.type = type; this.x = x; this.y = y; }
    }

    public static final class Camera {
        public double tilt = 15, height = 18, forward = 0, right = 0, direction = 0, vFov = 40, hFov = 50;
        public int width = 320, heightPx = 240;
    }

    public static final List<Ball> balls = new ArrayList<>();
    public static final List<String> events = new ArrayList<>();
    public static Camera cam = new Camera();
    /** every webcam the team's code builds, by its hardware name */
    public static final java.util.Map<String, Camera> cams = new java.util.HashMap<>();
    public static int held;
    public static int capacity = 3;
    public static double noisePx = 0.7, latency = 0.08, frameDt = 1.0 / 30.0, robotLength = 18, robotWidth = 18;
    public static double gateOpenAbove = 0.65;
    /** seconds for the flywheel to get most of the way to a new speed (inertia); other motors use 0.15 */
    public static double flywheelLag = 0.6;
    static double nextFrame, lastFeed = -10, lastEject = -10;
    static final List<double[]> history = new ArrayList<>();
    static long seed = 2844;

    private SimWorld() {}

    public static void reset() {
        balls.clear(); events.clear(); lastNoRoute = null; lastNoRouteT = -10; held = 0; nextFrame = 0; lastFeed = -10; lastEject = -10; history.clear(); seed = 2844;
    }

    public static void addBall(int type, double x, double y) { balls.add(new Ball(balls.size(), type, x, y)); }

    static double gauss() {
        // Box-Muller on a small LCG so runs repeat exactly
        seed = (seed * 6364136223846793005L + 1442695040888963407L);
        double u1 = ((seed >>> 11) & ((1L << 53) - 1)) / (double) (1L << 53);
        seed = (seed * 6364136223846793005L + 1442695040888963407L);
        double u2 = ((seed >>> 11) & ((1L << 53) - 1)) / (double) (1L << 53);
        return Math.sqrt(-2 * Math.log(Math.max(1e-12, u1))) * Math.cos(2 * Math.PI * u2);
    }

    /** true while TeamSim.simulate runs (the preview's own autoRoute calls are not events) */
    public static boolean recording = false;
    static String lastNoRoute = null;
    static double lastNoRouteT = -10;

    /** called by the team's DriveSubsystem.autoRoute (wrapped by generate.mjs) */
    public static void routed(com.pedropathing.math.Pose a, com.pedropathing.math.Pose b, com.pedropathing.paths.Path p) {
        if (!recording || p != null) return;
        String key = Math.round(a.x()) + "," + Math.round(a.y()) + ">" + Math.round(b.x()) + "," + Math.round(b.y());
        // TrackCmd asks every loop: log a repeat at most once a second
        if (key.equals(lastNoRoute) && SimClock.t() - lastNoRouteT < 1) return;
        lastNoRoute = key;
        lastNoRouteT = SimClock.t();
        event("noroute", "autoRoute(" + Json.n(a.x()) + ", " + Json.n(a.y()) + ", " + Math.round(Math.toDegrees(a.heading())) + "°) → (" + Json.n(b.x()) + ", " + Json.n(b.y()) + ") returned null");
    }

    static void event(String kind, String text) {
        events.add("{\"t\":" + Json.n(SimClock.t()) + ",\"kind\":" + Json.q(kind) + ",\"text\":" + Json.q(text) + "}");
    }

    static String flywheel(String name) { return name.toLowerCase().replaceAll("[0-9]+$", ""); }

    /** the flywheel a ball of this type leaves through: "pollenShooter" for pollen when there is one */
    static SimMotor shooterFor(int type) {
        String want = type == POLLEN ? "pollen" : "nectar";
        SimMotor any = null;
        for (SimMotor m : SimHardware.motors.values()) {
            String n = m.name.toLowerCase();
            if (!n.contains("shooter")) continue;
            if (n.contains(want)) return m;
            if (!n.contains("pollen") && !n.contains("nectar") && (any == null || Math.abs(m.velocity) > Math.abs(any.velocity))) any = m;
        }
        return any;
    }

    /** gate servos that let this ball type through: the matching one if gates are per type, else all */
    static boolean gateOpenFor(int type) {
        String want = type == POLLEN ? "pollen" : "nectar";
        boolean typed = false, typedOpen = false, allOpen = true, anyGate = false;
        for (SimServo g : SimHardware.servos.values()) {
            String n = g.name.toLowerCase();
            if (!n.contains("gate")) continue;
            anyGate = true;
            boolean open = g.actual() >= gateOpenAbove;
            if (n.contains("pollen") || n.contains("nectar")) {
                if (n.contains(want)) { typed = true; typedOpen = open; }
            } else if (!open) allOpen = false;
        }
        if (typed) return typedOpen;
        return anyGate && allOpen;
    }

    static SimMotor role(String part) {
        for (SimMotor m : SimHardware.motors.values()) if (m.name.toLowerCase().contains(part)) return m;
        return null;
    }

    public static void step(double dt) {
        for (SimMotor m : SimHardware.motors.values()) {
            if (m.name.toLowerCase().contains("shooter")) m.lagSeconds = flywheelLag;
            m.step(dt);
        }
        // motors on one flywheel ("shooter1", "shooter2") turn together; "nectarShooter" and
        // "pollenShooter" are two flywheels
        java.util.Map<String, double[]> wheels = new java.util.HashMap<>();
        for (SimMotor m : SimHardware.motors.values()) {
            if (!m.name.toLowerCase().contains("shooter")) continue;
            double[] a = wheels.computeIfAbsent(flywheel(m.name), k -> new double[2]);
            a[0] += m.velocity; a[1]++;
        }
        for (SimMotor m : SimHardware.motors.values()) {
            if (!m.name.toLowerCase().contains("shooter")) continue;
            double[] a = wheels.get(flywheel(m.name));
            if (a[1] > 1) m.velocity = a[0] / a[1];
        }
        SimHardware.stepDigital();
        for (SimServo s : SimHardware.servos.values()) s.step(dt);
        SimRobot r = SimRobot.current();
        r.step(dt);
        history.add(new double[] {SimClock.t(), r.x, r.y, r.h});
        while (history.size() > 2 && history.get(0)[0] < SimClock.t() - 1.0) history.remove(0);
        intake();
        shooter();
        camera();
    }

    static void intake() {
        SimMotor intake = role("intake");
        if (intake == null) return;
        SimRobot r = SimRobot.current();
        double c = Math.cos(r.h), s = Math.sin(r.h);
        if (intake.power > 0.2) {
            for (Ball b : balls) {
                if (!b.state.equals("field") || held >= capacity) continue;
                double dx = b.x - r.x, dy = b.y - r.y;
                double fx = dx * c + dy * s, fy = -dx * s + dy * c;
                double rad = RADIUS[b.type];
                if (fx >= robotLength / 2 - rad && fx <= robotLength / 2 + 2 * rad + 1 && Math.abs(fy) <= robotWidth / 2 - 1.5) {
                    b.state = "held";
                    held++;
                    intake.spikeMa = 1400;
                    intake.spikeUntil = SimClock.t() + 0.25;
                    SimHardware.pulse("in");
                    event("intake", (b.type == POLLEN ? "pollen" : "nectar") + " " + b.id + " picked up (" + held + " held)");
                }
            }
        } else if (intake.power < -0.2 && held > 0 && SimClock.t() - lastEject > 0.5) {
            // spit one back out the front
            for (Ball b : balls) {
                if (!b.state.equals("held")) continue;
                b.state = "field";
                b.x = r.x + c * (robotLength / 2 + 5);
                b.y = r.y + s * (robotLength / 2 + 5);
                held--;
                SimHardware.pulse("in");
                lastEject = SimClock.t();
                event("outtake", "ball " + b.id + " pushed back out");
                break;
            }
        }
    }

    static void shooter() {
        SimMotor transfer = role("transfer");
        if (transfer == null || held <= 0) return;
        if (transfer.power <= 0.25 || SimClock.t() - lastFeed <= 0.35) return;
        for (Ball b : balls) {
            if (!b.state.equals("held") || !gateOpenFor(b.type)) continue;
            SimMotor wheel = shooterFor(b.type);
            b.state = "shot";
            held--;
            lastFeed = SimClock.t();
            if (wheel != null) SimHardware.pulse(wheel.name.toLowerCase().contains("pollen") ? "pollen" : wheel.name.toLowerCase().contains("nectar") ? "nectar" : "out");
            double tps = wheel == null ? 0 : Math.abs(wheel.velocity);
            event("shot", (b.type == POLLEN ? "pollen " : "nectar ") + b.id + " shot" + (wheel == null ? "" : " by " + wheel.name) + " at " + Math.round(tps / 28.0 * 60.0) + " rpm (" + held + " left)");
            break;
        }
    }

    static double[] poseAgo(double seconds) {
        double want = SimClock.t() - seconds;
        double[] best = history.isEmpty() ? new double[] {0, SimRobot.current().x, SimRobot.current().y, SimRobot.current().h} : history.get(0);
        for (double[] p : history) if (p[0] <= want) best = p;
        return best;
    }

    static void camera() {
        if (SimClock.t() < nextFrame) return;
        nextFrame = SimClock.t() + frameDt;
        double[] p = poseAgo(latency);
        for (VisionPortal portal : VisionPortal.ALL) {
            if (portal.getCameraState() != VisionPortal.CameraState.STREAMING) continue;
            int w = portal.resolution.getWidth(), hgt = portal.resolution.getHeight();
            String camName = portal.camera instanceof org.firstinspires.ftc.robotcore.external.hardware.camera.WebcamName ? ((org.firstinspires.ftc.robotcore.external.hardware.camera.WebcamName) portal.camera).name : "";
            Camera k = cams.getOrDefault(camName, cam);
            for (VisionProcessor vp : portal.simEnabledProcessors()) {
                if (!(vp instanceof ColorBlobLocatorProcessor)) continue;
                ColorBlobLocatorProcessor proc = (ColorBlobLocatorProcessor) vp;
                List<ColorBlobLocatorProcessor.Blob> blobs = new ArrayList<>();
                for (Ball b : balls) {
                    if (!b.state.equals("field")) continue;
                    double[] col = YCRCB[b.type];
                    if (!proc.getTargetColorRange().containsYCrCb(col[0], col[1], col[2])) continue;
                    ColorBlobLocatorProcessor.Blob blob = project(k, b, p, w, hgt);
                    if (blob != null) blobs.add(blob);
                }
                proc.simSetFrame(blobs);
            }
        }
    }

    /** a pinhole camera: where the ball's centre lands in the image, or null if it is out of view */
    static ColorBlobLocatorProcessor.Blob project(Camera cam, Ball b, double[] pose, int w, int hgt) {
        double h = pose[3];
        double cx = pose[1] + cam.forward * Math.cos(h) + cam.right * Math.sin(h);
        double cy = pose[2] + cam.forward * Math.sin(h) - cam.right * Math.cos(h);
        double yaw = h + Math.toRadians(cam.direction);
        double tilt = Math.toRadians(cam.tilt);
        double rad = RADIUS[b.type];
        double vx = b.x - cx, vy = b.y - cy, vz = rad - cam.height;
        // optical axis f, image right r, image down d
        double fx = Math.cos(yaw) * Math.cos(tilt), fy = Math.sin(yaw) * Math.cos(tilt), fz = -Math.sin(tilt);
        double rx = Math.sin(yaw), ry = -Math.cos(yaw);
        double dx = -Math.cos(yaw) * Math.sin(tilt), dy = -Math.sin(yaw) * Math.sin(tilt), dz = -Math.cos(tilt);
        double depth = vx * fx + vy * fy + vz * fz;
        if (depth < 1.0) return null;
        double right = vx * rx + vy * ry;
        double down = vx * dx + vy * dy + vz * dz;
        double focalX = (w / 2.0) / Math.tan(Math.toRadians(cam.hFov) / 2.0);
        double focalY = (hgt / 2.0) / Math.tan(Math.toRadians(cam.vFov) / 2.0);
        double u = w / 2.0 + focalX * right / depth + noisePx * gauss();
        double v = hgt / 2.0 + focalY * down / depth + noisePx * gauss();
        double rPx = focalY * rad / depth;
        if (u < 0 || u > w || v < 0 || v > hgt) return null;
        double area = Math.PI * rPx * rPx;
        return new ColorBlobLocatorProcessor.Blob(b.id, (float) u, (float) v, (float) rPx, area, 1.05, 0.86, 0.9);
    }
}
