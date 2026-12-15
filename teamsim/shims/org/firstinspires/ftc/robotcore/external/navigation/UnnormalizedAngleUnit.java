package org.firstinspires.ftc.robotcore.external.navigation;
public enum UnnormalizedAngleUnit {
    DEGREES, RADIANS;
    public double fromUnit(UnnormalizedAngleUnit unit, double v) { if (unit == this) return v; return this == DEGREES ? Math.toDegrees(v) : Math.toRadians(v); }
    public double toRadians(double v) { return this == RADIANS ? v : Math.toRadians(v); }
    public double toDegrees(double v) { return this == DEGREES ? v : Math.toDegrees(v); }
    public AngleUnit getNormalized() { return this == DEGREES ? AngleUnit.DEGREES : AngleUnit.RADIANS; }
}
