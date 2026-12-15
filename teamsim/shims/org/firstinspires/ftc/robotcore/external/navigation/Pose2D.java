package org.firstinspires.ftc.robotcore.external.navigation;
public class Pose2D {
    protected final DistanceUnit distanceUnit; protected final double x, y; protected final AngleUnit headingUnit; protected final double heading;
    public Pose2D(DistanceUnit distanceUnit, double x, double y, AngleUnit headingUnit, double heading) { this.distanceUnit = distanceUnit; this.x = x; this.y = y; this.headingUnit = headingUnit; this.heading = heading; }
    public double getX(DistanceUnit unit) { return unit.fromUnit(distanceUnit, x); }
    public double getY(DistanceUnit unit) { return unit.fromUnit(distanceUnit, y); }
    public double getHeading(AngleUnit unit) { return unit.fromUnit(headingUnit, heading); }
}
