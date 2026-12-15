package com.qualcomm.robotcore.eventloop.opmode;
public abstract class LinearOpMode extends OpMode {
    public abstract void runOpMode() throws InterruptedException;
    public void init() {}
    public void loop() {}
    public void waitForStart() {}
    public final boolean opModeIsActive() { return false; }
    public final boolean opModeInInit() { return false; }
    public final boolean isStarted() { return true; }
    public final boolean isStopRequested() { return true; }
    public final void idle() {}
    public final void sleep(long ms) { com.valleyvis.sim.SimClock.advance(ms * 1_000_000L); }
}
