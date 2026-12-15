package com.qualcomm.hardware.lynx;
import com.qualcomm.robotcore.hardware.HardwareDevice;
public class LynxModule implements HardwareDevice {
    public enum BulkCachingMode { OFF, AUTO, MANUAL }
    public void setBulkCachingMode(BulkCachingMode mode) {}
    public void clearBulkCache() {}
    public double getInputVoltage(org.firstinspires.ftc.robotcore.external.navigation.VoltageUnit unit) { return 12.8; }
    public void setConstant(int color) {}
}
