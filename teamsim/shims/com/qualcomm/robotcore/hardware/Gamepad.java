package com.qualcomm.robotcore.hardware;
/** Nobody drives in the simulator: every input stays at rest. */
public class Gamepad {
    public volatile float left_stick_x, left_stick_y, right_stick_x, right_stick_y, left_trigger, right_trigger;
    public volatile boolean dpad_up, dpad_down, dpad_left, dpad_right, a, b, x, y, guide, start, back, left_bumper, right_bumper, left_stick_button, right_stick_button, touchpad, ps, options, share, cross, circle, square, triangle;
    public void rumble(int ms) {}
    public void rumble(double l, double r, int ms) {}
    public boolean isRumbling() { return false; }
    public void setLedColor(double r, double g, double b, int ms) {}
}
