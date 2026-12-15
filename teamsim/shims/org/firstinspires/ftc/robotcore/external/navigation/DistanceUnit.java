package org.firstinspires.ftc.robotcore.external.navigation;
public enum DistanceUnit {
    METER(1.0), CM(0.01), MM(0.001), INCH(0.0254);
    public final double metersPerUnit;
    public static final double infinity = Double.MAX_VALUE;
    DistanceUnit(double m) { metersPerUnit = m; }
    public double fromUnit(DistanceUnit unit, double value) { return value * unit.metersPerUnit / metersPerUnit; }
    public double toUnit(DistanceUnit unit, double value) { return value * metersPerUnit / unit.metersPerUnit; }
    public double toInches(double value) { return value * metersPerUnit / 0.0254; }
    public double toMeters(double value) { return value * metersPerUnit; }
    public double toMm(double value) { return value * metersPerUnit * 1000; }
    public double toCm(double value) { return value * metersPerUnit * 100; }
    public double fromInches(double inches) { return inches * 0.0254 / metersPerUnit; }
    public double fromMeters(double meters) { return meters / metersPerUnit; }
    public double fromMm(double mm) { return mm / 1000 / metersPerUnit; }
}
