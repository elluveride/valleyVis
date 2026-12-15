package com.qualcomm.hardware.limelightvision;
import com.qualcomm.robotcore.hardware.HardwareDevice;
public class Limelight3A implements HardwareDevice {
    private int pipeline;
    public void start() {}
    public void pause() {}
    public void stop() {}
    public boolean isRunning() { return true; }
    public boolean isConnected() { return true; }
    public boolean pipelineSwitch(int index) { pipeline = index; return true; }
    public void setPollRateHz(int hz) {}
    public LLResult getLatestResult() { return new LLResult(); }
    public void updateRobotOrientation(double yaw) {}
    public LLStatus getStatus() { return new LLStatus(); }
    public static class LLStatus { public double getFps() { return 0; } public double getTemp() { return 0; } public int getPipelineIndex() { return 0; } }
}
