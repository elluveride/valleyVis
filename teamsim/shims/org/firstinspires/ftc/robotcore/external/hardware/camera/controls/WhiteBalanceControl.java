package org.firstinspires.ftc.robotcore.external.hardware.camera.controls;
public class WhiteBalanceControl implements CameraControl {
    public enum Mode { UNKNOWN, AUTO, MANUAL }
    private Mode mode = Mode.AUTO; private int temp = 4000;
    public Mode getMode() { return mode; }
    public boolean setMode(Mode m) { mode = m; return true; }
    public int getWhiteBalanceTemperature() { return temp; }
    public boolean setWhiteBalanceTemperature(int t) { temp = t; return true; }
    public int getMinWhiteBalanceTemperature() { return 2000; }
    public int getMaxWhiteBalanceTemperature() { return 6500; }
}
