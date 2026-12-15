package org.firstinspires.ftc.robotcore.external.hardware.camera;
import com.qualcomm.robotcore.hardware.HardwareDevice;
public class WebcamName implements CameraName, HardwareDevice {
    public final String name;
    public WebcamName(String name) { this.name = name; }
    public String getDeviceName() { return name; }
}
