package org.firstinspires.ftc.team12841.CompBot;

import com.pedropathing.follower.Follower;
import com.pedropathing.math.Pose;
import java.util.ArrayList;
import java.util.List;

/** Stand-in with the methods team 12841's RobotHardware has (same signatures); motor calls are logged. */
public class RobotHardware {
    public final List<double[]> log = new ArrayList<>(); // {value, time, x, y, heading} per drum call
    public double now;
    private final Follower follower;

    public RobotHardware(Follower follower) { this.follower = follower; }

    public Follower getFollower() { return follower; }
    public void updatePose() { follower.update(); }
    public Pose getPose() { return follower.pose(); }

    public void setDrumSpeedPower(double drumPower) {
        Pose p = follower.pose();
        log.add(new double[] {drumPower, now, p.x(), p.y(), p.heading()});
    }
    public void setIntakeMotorPower(double intakePower) {}
    public void setFeederMotorPower(double feederPower) {}
}
