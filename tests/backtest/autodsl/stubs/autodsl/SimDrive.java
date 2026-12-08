package autodsl;

import com.pedropathing.follower.Follower;
import com.vcs.valleylib.ftc.pedro.PedroSubsystem;

/** ValleyLib's PedroSubsystem around the test's follower (its periodic() calls follower.update()). */
public class SimDrive extends PedroSubsystem {
    public SimDrive(Follower follower) {
        super(null, follower);
    }
}
