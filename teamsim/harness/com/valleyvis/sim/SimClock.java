package com.valleyvis.sim;

/** The simulator's time. Every System.nanoTime() in Pedro, ValleyLib and the team's code reads this. */
public final class SimClock {
    private static final long START = 1_000_000_000L;
    private static long nanos = START;
    public static boolean stopRequested;

    private SimClock() {}

    public static long nanoTime() { return nanos; }
    public static long currentTimeMillis() { return 1_765_000_000_000L + nanos / 1_000_000L; }
    public static void advance(long dn) { nanos += dn; }
    /** Thread.sleep() in the copied code: time passes, nothing blocks */
    public static void sleep(long ms) throws InterruptedException { nanos += ms * 1_000_000L; }
    /** seconds since the run started */
    public static double t() { return (nanos - START) / 1e9; }
    public static void reset() { nanos = START; stopRequested = false; }
}
