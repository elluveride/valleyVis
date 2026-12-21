package com.valleyvis.sim;

import com.pedropathing.follower.Follower;
import com.pedropathing.math.Pose;
import com.pedropathing.paths.Path;
import com.pedropathing.paths.PathSegment;
import com.qualcomm.robotcore.eventloop.opmode.OpMode;
import com.valleyvis.sim.gen.Generated;
import com.vcs.valleylib.core.command.Command;
import com.vcs.valleylib.core.scheduler.CommandScheduler;
import com.vcs.valleylib.core.scheduler.CommandSchedulerListener;
import com.vcs.valleylib.core.time.RobotClock;
import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;
import org.firstinspires.ftc.vision.VisionPortal;
import org.teavm.jso.JSExport;

/**
 * ValleyVis's team simulator: the team's own code (compiled from Java), on simulated hardware.
 * Called from the web page with JSON in and JSON out.
 */
public final class TeamSim {
    private TeamSim() {}

    public static void main(String[] args) {}

    private static void resetAll() {
        SimClock.reset();
        SimHardware.reset();
        SimWorld.reset();
        SimRobot.reset();
        VisionPortal.ALL.clear();
        RobotClock.setClock(SimClock::nanoTime);
        CommandScheduler.getInstance().reset();
        Generated.setup();
        SimWorld.robotLength = Generated.robotLength();
        SimWorld.robotWidth = Generated.robotWidth();
        Generated.configureRobot(SimRobot.current());
        SimWorld.gateOpenAbove = Generated.gateOpenAbove();
        SimWorld.cams.clear();
        for (Object o : Json.arr(Json.parse(Generated.CAMERAS_JSON))) {
            Map<String, Object> c = Json.obj(o);
            SimWorld.Camera k = new SimWorld.Camera();
            k.tilt = Json.num(c, "tilt", 15);
            k.height = Json.num(c, "heightOnRobot", 18);
            k.forward = Json.num(c, "forward", 0);
            k.right = Json.num(c, "right", 0);
            k.direction = Json.num(c, "direction", 0);
            k.vFov = Json.num(c, "vFov", 40);
            k.hFov = Json.num(c, "hFov", 50);
            SimWorld.cams.put(Json.str(c, "name", ""), k);
            if (SimWorld.cams.size() == 1) SimWorld.cam = k;
        }
    }

    /** what the team's code says: robot size, obstacles, named poses, OpModes, the webcam */
    @JSExport
    public static String info() {
        try {
            resetAll();
            return "{\"ok\":true,\"robot\":{\"length\":" + Json.n(Generated.robotLength()) + ",\"width\":" + Json.n(Generated.robotWidth()) + "}"
                    + ",\"camera\":" + Generated.CAMERA_JSON
                    + ",\"cameras\":" + Generated.CAMERAS_JSON
                    + ",\"opModes\":" + Generated.OPMODES_JSON
                    + ",\"fsm\":{\"name\":" + Json.q(Generated.FSM_NAME) + ",\"states\":" + Generated.FSM_STATES_JSON + ",\"available\":" + Generated.fsmAvailable() + "}"
                    + ",\"poses\":" + Generated.namedPosesJson()
                    + ",\"obstacles\":" + Generated.collisionsJson()
                    + ",\"preload\":" + Generated.preload()
                    + ",\"alliances\":{\"blue\":" + Generated.BLUE_ALLIANCE + ",\"red\":" + Generated.RED_ALLIANCE + "}}";
        } catch (Throwable e) {
            return error("info", e);
        }
    }

    /** the team's DriveSubsystem.autoRoute(start, end), sampled into points */
    @JSExport
    public static String autoRoute(String json) {
        try {
            Map<String, Object> c = Json.obj(Json.parse(json));
            Pose a = new Pose(Json.num(c, "sx", 0), Json.num(c, "sy", 0), Json.num(c, "sh", 0));
            Pose b = new Pose(Json.num(c, "ex", 0), Json.num(c, "ey", 0), Json.num(c, "eh", 0));
            Path p = Generated.autoRoute(a, b);
            if (p == null) return "{\"ok\":true,\"route\":null}";
            StringBuilder sb = new StringBuilder("{\"ok\":true,\"route\":{\"segments\":").append(p.getSegments().size()).append(",\"points\":[");
            int n = Math.max(24, (int) Math.ceil(p.curve.length() / 1.5));
            for (int i = 0; i <= n; i++) {
                Pose q = p.get(i / (double) n);
                if (i > 0) sb.append(',');
                sb.append('[').append(Json.n(q.x())).append(',').append(Json.n(q.y())).append(',').append(Json.n(q.heading())).append(']');
            }
            // where each segment ends: the corners the route turns at, and the target
            sb.append("],\"joints\":[");
            boolean first = true;
            for (com.pedropathing.paths.PathSegment seg : p.getSegments()) {
                Pose e = seg.endPose();
                if (!first) sb.append(',');
                first = false;
                sb.append('[').append(Json.n(e.x())).append(',').append(Json.n(e.y())).append(']');
            }
            return sb.append("],\"length\":").append(Json.n(p.curve.length())).append("}}").toString();
        } catch (Throwable e) {
            return error("autoRoute", e);
        }
    }

    /**
     * Runs one of the team's @Autonomous OpModes, or the detection state machine inside the team's
     * AutoBase, on the simulated field. Returns the robot, the state machine, what the camera
     * tracked and every event, sampled over time.
     */
    @JSExport
    public static String simulate(String json) {
        Map<String, Object> cfg = Json.obj(Json.parse(json));
        resetAll();
        double dt = Json.num(cfg, "dt", 0.02);
        double seconds = Json.num(cfg, "seconds", 30);
        double sampleEvery = Json.num(cfg, "sampleEvery", 0.05);
        SimWorld.capacity = (int) Json.num(cfg, "capacity", Math.max(3, Generated.preload()));
        SimWorld.noisePx = Json.num(cfg, "noisePx", 0.7);
        SimWorld.latency = Json.num(cfg, "latency", 0.08);
        SimWorld.flywheelLag = Json.num(cfg, "flywheelLag", 0.6);
        // where the cameras really are (e.g. from the CAD); the team's code keeps its own numbers
        if (cfg.get("mounts") != null) {
            for (Object o : Json.arr(cfg.get("mounts"))) {
                Map<String, Object> m = Json.obj(o);
                SimWorld.Camera k = SimWorld.cams.get(Json.str(m, "name", ""));
                if (k == null) continue;
                k.forward = Json.num(m, "forward", k.forward);
                k.right = Json.num(m, "right", k.right);
                k.height = Json.num(m, "height", k.height);
                k.tilt = Json.num(m, "tilt", k.tilt);
                k.direction = Json.num(m, "direction", k.direction);
            }
        }
        // balls already in the robot at the start (preloads): pollen, then nectar of our alliance
        int preload = (int) Json.num(cfg, "preload", Generated.preload());
        int preloadNectar = Math.min(preload, (int) Json.num(cfg, "preloadNectar", 0));
        for (int i = 0; i < preload; i++) {
            int type = i < preload - preloadNectar ? SimWorld.POLLEN : ((int) Json.num(cfg, "alliance", Generated.BLUE_ALLIANCE) == Generated.RED_ALLIANCE ? SimWorld.RED_NECTAR : SimWorld.BLUE_NECTAR);
            SimWorld.addBall(type, -100, -100);
            SimWorld.balls.get(SimWorld.balls.size() - 1).state = "held";
            SimWorld.held++;
        }
        for (Object o : Json.arr(cfg.get("balls"))) {
            Map<String, Object> b = Json.obj(o);
            SimWorld.addBall((int) Json.num(b, "type", 1), Json.num(b, "x", 72), Json.num(b, "y", 72));
        }
        String mode = Json.str(cfg, "mode", "fsm");
        int alliance = (int) Json.num(cfg, "alliance", Generated.BLUE_ALLIANCE);
        OpMode op;
        if (mode.equals("fsm")) {
            Map<String, Object> st = Json.obj(cfg.get("start"));
            op = Generated.fsmOpMode(Json.num(st, "x", 72), Json.num(st, "y", 72), Json.num(st, "h", 0), alliance, (int) Json.num(cfg, "side", 1));
            if (op == null) return "{\"ok\":false,\"stage\":\"setup\",\"error\":\"This team code has no detection state machine the simulator can run.\"}";
        } else {
            op = Generated.opMode(Json.str(cfg, "opMode", ""));
            if (op == null) return "{\"ok\":false,\"stage\":\"setup\",\"error\":" + Json.q("No @Autonomous OpMode called " + Json.str(cfg, "opMode", "")) + "}";
        }

        List<String> frames = new ArrayList<>();
        Map<PathSegment, Integer> segIds = new IdentityHashMap<>();
        List<String> segs = new ArrayList<>();
        String crash = null;
        String stage = "init";
        SimWorld.recording = true;
        try {
            op.init();
            CommandScheduler.getInstance().addListener(new CommandSchedulerListener() {
                public void onCommandScheduled(Command c) { SimWorld.event("scheduled", c.getName()); }
                public void onCommandFinished(Command c) { SimWorld.event("finished", c.getName()); }
                public void onCommandCanceled(Command c) { SimWorld.event("canceled", c.getName()); }
            });
            Generated.watchStateMachine((from, to) -> SimWorld.event("state", from + " -> " + to));
            for (int i = 0; i < 10; i++) { op.init_loop(); SimWorld.step(dt); SimClock.advance((long) (dt * 1e9)); }
            stage = "start";
            SimWorld.event("start", "start pressed");
            op.start();
            Generated.watchStateMachine((from, to) -> SimWorld.event("state", from + " -> " + to));
            stage = "loop";
            double nextSample = 0;
            while (SimClock.t() < seconds && !SimClock.stopRequested) {
                op.loop();
                SimWorld.step(dt);
                SimClock.advance((long) (dt * 1e9));
                if (SimClock.t() >= nextSample) {
                    nextSample += sampleEvery;
                    frames.add(frame(op, segIds, segs));
                }
            }
            stage = "stop";
            op.stop();
        } catch (Throwable e) {
            crash = describe(e);
            SimWorld.event("crash", stage + ": " + crash);
            frames.add(frame(op, segIds, segs));
        } finally {
            SimWorld.recording = false;
        }

        StringBuilder sb = new StringBuilder("{\"ok\":true,\"crash\":").append(crash == null ? "null" : Json.q(crash))
                .append(",\"mode\":").append(Json.q(mode)).append(",\"dt\":").append(Json.n(dt))
                .append(",\"frames\":[").append(String.join(",", frames)).append("]")
                .append(",\"segments\":[").append(String.join(",", segs)).append("]")
                .append(",\"events\":[").append(String.join(",", SimWorld.events)).append("]")
                .append(",\"balls\":[");
        for (int i = 0; i < SimWorld.balls.size(); i++) {
            SimWorld.Ball b = SimWorld.balls.get(i);
            if (i > 0) sb.append(',');
            sb.append("{\"id\":").append(b.id).append(",\"type\":").append(b.type).append(",\"x\":").append(Json.n(b.x)).append(",\"y\":").append(Json.n(b.y)).append(",\"state\":").append(Json.q(b.state)).append('}');
        }
        sb.append("],\"devices\":{\"motors\":{");
        boolean firstDev = true;
        for (SimMotor m : SimHardware.motors.values()) {
            sb.append(firstDev ? "" : ",").append(Json.q(m.name)).append(":[").append(Json.n(m.power)).append(',').append(Math.round(m.velocity / 28.0 * 60.0)).append(']');
            firstDev = false;
        }
        sb.append("},\"servos\":{");
        firstDev = true;
        for (SimServo sv : SimHardware.servos.values()) {
            sb.append(firstDev ? "" : ",").append(Json.q(sv.name)).append(':').append(Json.n(sv.getPosition()));
            firstDev = false;
        }
        sb.append("}}");
        sb.append(",\"missingHardware\":[");
        for (int i = 0; i < SimHardware.missing.size(); i++) sb.append(i > 0 ? "," : "").append(Json.q(SimHardware.missing.get(i)));
        return sb.append("]}").toString();
    }

    private static String frame(OpMode op, Map<PathSegment, Integer> segIds, List<String> segs) {
        SimRobot r = SimRobot.current();
        StringBuilder sb = new StringBuilder("{\"t\":").append(Json.n(SimClock.t()))
                .append(",\"x\":").append(Json.n(r.x)).append(",\"y\":").append(Json.n(r.y)).append(",\"h\":").append(Json.n(r.h))
                .append(",\"state\":").append(Json.q(Generated.fsmState()))
                .append(",\"held\":").append(SimWorld.held);
        SimMotor intake = SimWorld.role("intake"), transfer = SimWorld.role("transfer");
        sb.append(",\"intake\":").append(Json.n(intake == null ? 0 : intake.power)).append(",\"transfer\":").append(Json.n(transfer == null ? 0 : transfer.power));
        double tps = 0;
        for (SimMotor m : SimHardware.motors.values()) if (m.name.toLowerCase().contains("shooter")) tps = Math.max(tps, Math.abs(m.velocity));
        sb.append(",\"rpm\":").append(Math.round(tps / 28.0 * 60.0));
        Follower f = Generated.follower(op);
        String fm = f == null ? "none" : f.following() ? "follow" : f.holding() ? (f.isBusy() ? "hold-busy" : "hold") : f.manual() ? "manual" : "idle";
        sb.append(",\"follower\":").append(Json.q(fm));
        int seg = -1;
        if (f != null && f.following()) {
            PathSegment s = f.currentSegment();
            if (s != null) {
                Integer id = segIds.get(s);
                if (id == null) {
                    id = segs.size();
                    segIds.put(s, id);
                    StringBuilder pts = new StringBuilder("[");
                    for (int i = 0; i <= 20; i++) {
                        com.pedropathing.math.Vector2D v = s.curve.get(i / 20.0);
                        if (i > 0) pts.append(',');
                        pts.append('[').append(Json.n(v.x())).append(',').append(Json.n(v.y())).append(']');
                    }
                    segs.add(pts.append(']').toString());
                }
                seg = id;
            }
        }
        sb.append(",\"seg\":").append(seg);
        sb.append(",\"seen\":");
        Generated.detections(op, sb);
        sb.append(",\"onField\":[");
        boolean first = true;
        for (SimWorld.Ball b : SimWorld.balls) {
            if (!b.state.equals("field")) continue;
            if (!first) sb.append(',');
            first = false;
            sb.append(b.id);
        }
        return sb.append("]}").toString();
    }

    private static String describe(Throwable e) {
        StringBuilder sb = new StringBuilder(e.getClass().getSimpleName());
        if (e.getMessage() != null) sb.append(": ").append(e.getMessage());
        StackTraceElement[] st = e.getStackTrace();
        if (st != null) {
            int shown = 0;
            for (StackTraceElement s : st) {
                if (shown >= 6) break;
                sb.append("\n  at ").append(s.getClassName()).append('.').append(s.getMethodName());
                if (s.getLineNumber() > 0) sb.append(':').append(s.getLineNumber());
                shown++;
            }
        }
        return sb.toString();
    }

    private static String error(String stage, Throwable e) {
        return "{\"ok\":false,\"stage\":" + Json.q(stage) + ",\"error\":" + Json.q(describe(e)) + "}";
    }
}
