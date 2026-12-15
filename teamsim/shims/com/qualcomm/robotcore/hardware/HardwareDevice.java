package com.qualcomm.robotcore.hardware;
public interface HardwareDevice {
    enum Manufacturer { Unknown, Other, Lego, Matrix, ModernRobotics, Adafruit, HiTechnic, Lynx, AMS, STMicroelectronics, Broadcom, DFRobot, SparkFun, GoBilda, Limelight }
    default Manufacturer getManufacturer() { return Manufacturer.Other; }
    default String getDeviceName() { return "simulated"; }
    default String getConnectionInfo() { return "simulator"; }
    default int getVersion() { return 1; }
    default void resetDeviceConfigurationForOpMode() {}
    default void close() {}
}
