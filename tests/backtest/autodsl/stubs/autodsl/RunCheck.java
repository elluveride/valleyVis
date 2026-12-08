package autodsl;

import com.pedropathing.algorithm.Foresight;
import com.pedropathing.algorithm.ForesightConfig;
import com.pedropathing.controllers.Controller;
import com.pedropathing.drivetrain.DrivePowers;
import com.pedropathing.drivetrain.Drivetrain;
import com.pedropathing.follower.Follower;
import com.pedropathing.localization.Localizer;
import com.pedropathing.localization.MotionState;
import com.pedropathing.math.Matrix;
import com.pedropathing.math.Pose;
import com.pedropathing.math.Vector2D;
import com.pedropathing.math.Velocity;
import com.vcs.valleylib.core.command.Command;
import com.vcs.valleylib.core.scheduler.CommandScheduler;
import java.util.Locale;
import java.util.Map;
import org.firstinspires.ftc.team12841.CompBot.RobotHardware;
import org.firstinspires.ftc.team12841.CompBot.autos.pedro.AutoBase;

/**
 * Runs exported AutoDsl routines closed-loop: Pedro 3.0.1's real Follower and Foresight (team
 * 2844's tuned constants) on a simple mecanum robot, with ValleyLib 2.0.0's CommandScheduler, in
 * real time at 50 Hz (ValleyLib's waits and Foresight's timers read the clock).
 * Prints every drum call (the routine uses them as checkpoints) and how the run ended.
 *
 * usage: RunCheck <OpMode class> ...
 */
public class RunCheck {
    static final double DT = 0.02;

    /** A mecanum robot: commanded powers become velocity with a short lag. */
    static class Plant implements Localizer, Drivetrain {
        static final double VF = 74.45, VS = 58.21, WMAX = Math.toRadians(400), TAU = 0.12;
        Pose pose = new Pose(0, 0, 0);
        double vx, vy, w, cf, cs, ct;

        public void setPose(Pose p) { pose = p; vx = vy = w = 0; }
        public MotionState state() { return MotionState.ofVelocity(pose, new Velocity(vx, vy, w)); }
        public void update() {
            double h = pose.heading();
            double tvx = cf * VF * Math.cos(h) - cs * VS * Math.sin(h);
            double tvy = cf * VF * Math.sin(h) + cs * VS * Math.cos(h);
            double a = Math.min(1, DT / TAU);
            vx += (tvx - vx) * a;
            vy += (tvy - vy) * a;
            w += (ct * WMAX - w) * a;
            pose = new Pose(pose.x() + vx * DT, pose.y() + vy * DT, pose.heading() + w * DT);
        }
        public void reset() {}

        static double[] wheels(DrivePowers p) {
            return new double[] {p.forward() - p.strafe() - p.turn(), p.forward() + p.strafe() - p.turn(), p.forward() + p.strafe() + p.turn(), p.forward() - p.strafe() + p.turn()};
        }
        public void drive(DrivePowers p, boolean manual) {
            double m = 1;
            for (double x : wheels(p)) m = Math.max(m, Math.abs(x));
            cf = p.forward() / m;
            cs = p.strafe() / m;
            ct = p.turn() / m;
        }
        public double maxScaling(DrivePowers current, DrivePowers delta) {
            double[] c = wheels(current), d = wheels(delta);
            double k = 1;
            for (int i = 0; i < 4; i++) {
                if (Math.abs(d[i]) < 1e-12) continue;
                k = Math.min(k, d[i] > 0 ? (1 - c[i]) / d[i] : (-1 - c[i]) / d[i]);
            }
            return Math.max(0, Math.min(1, k));
        }
        public void stop() { cf = cs = ct = 0; }
        public void stop(boolean brake) { stop(); }
        public Map<String, Object> debug() { return Map.of(); }
        public double interpolateVelocity(double x, double y, double theta) {
            double c = Math.cos(theta) / x, s = Math.sin(theta) / y;
            return 1 / Math.sqrt(c * c + s * s);
        }
    }

    static ForesightConfig config() {
        return new ForesightConfig(c -> {
            c.forwardTranslational.set(Controller.piecewise(Controller.proportional(0.13548786402795368)).put(2.5, Controller.proportional(0.36670544676036154)));
            c.strafeTranslational.set(Controller.piecewise(Controller.proportional(0.19767978895473337)).put(2.5, Controller.proportional(0.5350313538722804)));
            c.coast.set(Controller.proportionalFeedforward(0.012616227872296808));
            c.brake.set(Controller.proportionalFeedforward(0.010723793691452287));
            c.headingFeedback.set(Controller.proportional(5.808852251226541));
            c.headingBrakeCoefficients.set(Vector2D.cartesian(0.005282496434528195, 0.016503705236695542));
            c.linearBrakeCoefficients.set(Matrix.diag(0.0931184850920674, 0.0514445136998284));
            c.quadraticBrakeCoefficients.set(Matrix.diag(0.0016512558540718858, 0.001961204512453277));
            c.maxAchievableForwardVelocity.set(74.45396136914442);
            c.maxAchievableStrafeVelocity.set(58.21419970572716);
            c.naturalForwardDeceleration.set(30.465046843534118);
            c.naturalStrafeDeceleration.set(67.85154828225762);
        });
    }

    public static void main(String[] args) throws Exception {
        for (String cls : args) run(cls);
    }

    static void run(String cls) throws Exception {
        CommandScheduler scheduler = CommandScheduler.getInstance();
        scheduler.cancelAll();
        Plant plant = new Plant();
        Follower follower = new Follower(plant, plant, new Foresight(config()));
        RobotHardware robot = new RobotHardware(follower);
        AutoBase op = (AutoBase) Class.forName(cls).getDeclaredConstructor().newInstance();
        plant.pose = op.start(); // the robot is put down on its starting pose
        // routines built with PedroAutoDsl get a PedroSubsystem, which updates the follower itself
        boolean pedroDsl = cls.contains(".pedrodsl.");
        Command routine = op.build(robot, pedroDsl ? new SimDrive(follower) : null);
        scheduler.schedule(routine);
        long t0 = System.nanoTime();
        double peak = 0;
        int seen = 0;
        boolean finished = false;
        while (true) {
            long loop = System.nanoTime();
            robot.now = (loop - t0) / 1e9;
            // CommandOpMode.loop(): scheduler.run(), then AutoBase.run() calls robot.updatePose()
            scheduler.run();
            if (!pedroDsl) follower.update(DT);
            peak = Math.max(peak, Math.hypot(plant.vx, plant.vy));
            while (seen < robot.log.size()) {
                double[] e = robot.log.get(seen++);
                // top speed since the previous checkpoint
                System.out.println(String.format(Locale.ROOT, "%s EVENT %.2f %.3f %.3f %.3f %.5f %.2f", cls, e[0], e[1], e[2], e[3], e[4], peak));
                peak = 0;
            }
            if (!scheduler.isScheduled(routine)) { finished = true; break; }
            if (robot.now > 25) break;
            long sleep = (long) (DT * 1e9) - (System.nanoTime() - loop);
            if (sleep > 0) Thread.sleep(sleep / 1_000_000, (int) (sleep % 1_000_000));
        }
        Pose p = plant.pose;
        System.out.println(String.format(Locale.ROOT, "%s END %s %.3f %.3f %.3f %.5f", cls, finished ? "finished" : "running", robot.now, p.x(), p.y(), p.heading()));
        scheduler.cancelAll();
    }
}
