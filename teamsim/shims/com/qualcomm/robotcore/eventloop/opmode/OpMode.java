package com.qualcomm.robotcore.eventloop.opmode;
import com.qualcomm.robotcore.hardware.Gamepad;
import com.qualcomm.robotcore.hardware.HardwareMap;
import org.firstinspires.ftc.robotcore.external.Telemetry;
public abstract class OpMode {
    public Gamepad gamepad1 = new Gamepad();
    public Gamepad gamepad2 = new Gamepad();
    public Telemetry telemetry = new com.valleyvis.sim.SimTelemetry();
    public HardwareMap hardwareMap = new HardwareMap();
    public double time;
    public abstract void init();
    public void init_loop() {}
    public void start() {}
    public abstract void loop();
    public void stop() {}
    public double getRuntime() { return com.valleyvis.sim.SimClock.nanoTime() / 1e9; }
    public void resetRuntime() {}
    public void requestOpModeStop() { com.valleyvis.sim.SimClock.stopRequested = true; }
    public void terminateOpModeNow() { requestOpModeStop(); }
}
