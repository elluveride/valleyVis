package org.firstinspires.ftc.robotcore.external.hardware.camera.controls;
public class FocusControl implements CameraControl {
    public enum Mode { Unknown, Auto, ContinuousAuto, Macro, Infinity, Fixed }
    private Mode mode = Mode.Auto; private double length = 15;
    public Mode getMode() { return mode; }
    public boolean setMode(Mode m) { mode = m; return true; }
    public boolean isModeSupported(Mode m) { return true; }
    public double getFocusLength() { return length; }
    public boolean setFocusLength(double l) { length = l; return true; }
    public double getMinFocusLength() { return 0; }
    public double getMaxFocusLength() { return 250; }
    public boolean isFocusLengthSupported() { return true; }
}
