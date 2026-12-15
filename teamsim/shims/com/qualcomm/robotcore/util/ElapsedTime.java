package com.qualcomm.robotcore.util;
import java.util.concurrent.TimeUnit;
/** ElapsedTime on the simulator's clock. */
public class ElapsedTime {
    public enum Resolution { SECONDS, MILLISECONDS }
    public static final long SECOND_IN_NANO = 1_000_000_000L, MILLIS_IN_NANO = 1_000_000L;
    private long start; private final double resolution;
    public ElapsedTime() { this(Resolution.SECONDS); }
    public ElapsedTime(long startTime) { resolution = 1e9; start = startTime; }
    public ElapsedTime(Resolution r) { resolution = r == Resolution.SECONDS ? 1e9 : 1e6; reset(); }
    protected long nsNow() { return com.valleyvis.sim.SimClock.nanoTime(); }
    public long now(TimeUnit unit) { return unit.convert(nsNow(), TimeUnit.NANOSECONDS); }
    public void reset() { start = nsNow(); }
    public double startTime() { return start / resolution; }
    public long startTimeNanoseconds() { return start; }
    public double time() { return (nsNow() - start) / resolution; }
    public long time(TimeUnit unit) { return unit.convert(nanoseconds(), TimeUnit.NANOSECONDS); }
    public double seconds() { return nanoseconds() / 1e9; }
    public double milliseconds() { return nanoseconds() / 1e6; }
    public long nanoseconds() { return nsNow() - start; }
    public Resolution getResolution() { return resolution == 1e9 ? Resolution.SECONDS : Resolution.MILLISECONDS; }
    public String toString() { return String.valueOf(time()); }
}
