package org.firstinspires.ftc.robotcore.external.navigation;
public enum CurrentUnit {
    AMPS, MILLIAMPS;
    public double convert(double v, CurrentUnit from) { if (from == this) return v; return this == AMPS ? v / 1000 : v * 1000; }
    public double toAmps(double v) { return this == AMPS ? v : v / 1000; }
    public double toMilliAmps(double v) { return this == MILLIAMPS ? v : v * 1000; }
}
