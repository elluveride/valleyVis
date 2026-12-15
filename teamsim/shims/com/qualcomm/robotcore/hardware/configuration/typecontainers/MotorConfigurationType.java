package com.qualcomm.robotcore.hardware.configuration.typecontainers;
public class MotorConfigurationType implements Cloneable {
    private double ticksPerRev = 28, maxRpm = 6000, achieveableMaxRPMFraction = 0.85;
    public double getTicksPerRev() { return ticksPerRev; }
    public void setTicksPerRev(double t) { ticksPerRev = t; }
    public double getMaxRPM() { return maxRpm; }
    public void setMaxRPM(double r) { maxRpm = r; }
    public double getAchieveableMaxRPMFraction() { return achieveableMaxRPMFraction; }
    public void setAchieveableMaxRPMFraction(double f) { achieveableMaxRPMFraction = f; }
    public double getAchieveableMaxTicksPerSecond() { return ticksPerRev * maxRpm * achieveableMaxRPMFraction / 60.0; }
    public MotorConfigurationType clone() { MotorConfigurationType c = new MotorConfigurationType(); c.ticksPerRev = ticksPerRev; c.maxRpm = maxRpm; c.achieveableMaxRPMFraction = achieveableMaxRPMFraction; return c; }
    public static MotorConfigurationType getUnspecifiedMotorType() { return new MotorConfigurationType(); }
}
