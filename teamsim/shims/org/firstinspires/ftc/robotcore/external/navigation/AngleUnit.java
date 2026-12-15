package org.firstinspires.ftc.robotcore.external.navigation;
public enum AngleUnit {
    DEGREES, RADIANS;
    public double fromUnit(AngleUnit unit, double v) { if (unit == this) return v; return this == DEGREES ? Math.toDegrees(v) : Math.toRadians(v); }
    public double toRadians(double v) { return this == RADIANS ? v : Math.toRadians(v); }
    public double toDegrees(double v) { return this == DEGREES ? v : Math.toDegrees(v); }
    public double fromRadians(double v) { return this == RADIANS ? v : Math.toDegrees(v); }
    public double fromDegrees(double v) { return this == DEGREES ? v : Math.toRadians(v); }
    public double normalize(double v) { double full = this == DEGREES ? 360 : 2 * Math.PI; double half = full / 2; while (v > half) v -= full; while (v <= -half) v += full; return v; }
    public UnnormalizedAngleUnit getUnnormalized() { return this == DEGREES ? UnnormalizedAngleUnit.DEGREES : UnnormalizedAngleUnit.RADIANS; }
    public static double normalizeRadians(double r) { return RADIANS.normalize(r); }
    public static double normalizeDegrees(double d) { return DEGREES.normalize(d); }
}
