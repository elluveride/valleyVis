package org.firstinspires.ftc.robotcore.external.navigation;
public class Pose3D {
    public Position getPosition() { return new Position(); }
    public YawPitchRollAngles getOrientation() { return new YawPitchRollAngles(); }
    public static class Position { public double x, y, z; }
}
