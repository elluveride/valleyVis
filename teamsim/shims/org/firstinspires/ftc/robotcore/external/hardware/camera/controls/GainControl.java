package org.firstinspires.ftc.robotcore.external.hardware.camera.controls;
public class GainControl implements CameraControl {
    private int gain = 100;
    public int getGain() { return gain; }
    public boolean setGain(int g) { gain = g; return true; }
    public int getMinGain() { return 0; }
    public int getMaxGain() { return 255; }
}
