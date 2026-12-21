package com.valleyvis.sim;

import com.qualcomm.robotcore.hardware.Servo;

/** A servo that moves to its commanded position at about 0.25 s per half travel. */
public class SimServo implements Servo {
    public final String name;
    private double commanded = 0.0, actual = 0.0, min = 0, max = 1;
    private boolean commandedYet = false;
    private Direction direction = Direction.FORWARD;
    public SimServo(String name) { this.name = name; }
    void step(double dt) { double d = commanded - actual; double s = 2.0 * dt; actual += Math.max(-s, Math.min(s, d)); }
    /** where the horn really is (0..1) */
    public double actual() { return actual; }
    public void setDirection(Direction d) { direction = d; }
    public Direction getDirection() { return direction; }
    public void setPosition(double p) { commanded = min + Math.max(0, Math.min(1, p)) * (max - min); }
    public double getPosition() { return (commanded - min) / (max - min); }
    public void scaleRange(double mn, double mx) { min = mn; max = mx; }
    public String getDeviceName() { return name; }
}
