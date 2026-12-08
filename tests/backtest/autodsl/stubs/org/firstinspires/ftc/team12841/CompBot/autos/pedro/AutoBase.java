package org.firstinspires.ftc.team12841.CompBot.autos.pedro;

import com.pedropathing.api.PoseFactory;
import com.pedropathing.math.Pose;
import com.vcs.valleylib.core.command.Command;
import com.vcs.valleylib.ftc.pedro.PedroSubsystem;
import org.firstinspires.ftc.team12841.CompBot.Constants;
import org.firstinspires.ftc.team12841.CompBot.RobotHardware;

/**
 * Stand-in for team 12841's AutoBase (357b90b) with the members a routine uses: the same
 * abstract methods, field() and the robot field. (The real one extends CommandOpMode and calls
 * robot.updatePose() in run(); the test loop does that.)
 */
public abstract class AutoBase {
    protected abstract int alliance();
    protected abstract Pose startingPose();
    protected abstract Command routine();

    protected PoseFactory field() {
        if (alliance() == Constants.BLUE_ALLIANCE) {
            return AutoPaths.BLUE;
        } else {
            return AutoPaths.RED;
        }
    }

    protected RobotHardware robot;
    /** test only: a PedroSubsystem around the same follower, for the PedroAutoDsl comparison */
    protected PedroSubsystem drive;

    /** test hook */
    public Command build(RobotHardware r, PedroSubsystem d) {
        robot = r;
        drive = d;
        return routine();
    }
    public Pose start() { return startingPose(); }
}
