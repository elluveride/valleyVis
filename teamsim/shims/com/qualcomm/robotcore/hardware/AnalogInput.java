package com.qualcomm.robotcore.hardware;
/** An analog port. The simulator does not model what is wired to it: it reads mid-scale. */
public class AnalogInput implements HardwareDevice {
    public double getVoltage() { return 1.65; }
    public double getMaxVoltage() { return 3.3; }
}
