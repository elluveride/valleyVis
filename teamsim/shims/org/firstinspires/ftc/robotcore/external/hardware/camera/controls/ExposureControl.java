package org.firstinspires.ftc.robotcore.external.hardware.camera.controls;
import java.util.concurrent.TimeUnit;
public class ExposureControl implements CameraControl {
    public enum Mode { Unknown, Auto, Manual, ShutterPriority, AperturePriority, ContinuousAuto }
    private Mode mode = Mode.Auto; private long nanos = 6_000_000;
    public Mode getMode() { return mode; }
    public boolean setMode(Mode m) { mode = m; return true; }
    public boolean isModeSupported(Mode m) { return true; }
    public boolean setExposure(long duration, TimeUnit unit) { nanos = unit.toNanos(duration); return true; }
    public long getExposure(TimeUnit unit) { return unit.convert(nanos, TimeUnit.NANOSECONDS); }
    public long getMinExposure(TimeUnit unit) { return unit.convert(100_000, TimeUnit.NANOSECONDS); }
    public long getMaxExposure(TimeUnit unit) { return unit.convert(200_000_000, TimeUnit.NANOSECONDS); }
    public boolean getAePriority() { return false; }
    public boolean setAePriority(boolean p) { return true; }
}
