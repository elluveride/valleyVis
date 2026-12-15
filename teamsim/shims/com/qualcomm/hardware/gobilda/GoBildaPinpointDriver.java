package com.qualcomm.hardware.gobilda;
import com.qualcomm.robotcore.hardware.HardwareDevice;
import org.firstinspires.ftc.robotcore.external.navigation.AngleUnit;
import org.firstinspires.ftc.robotcore.external.navigation.DistanceUnit;
import org.firstinspires.ftc.robotcore.external.navigation.Pose2D;
import org.firstinspires.ftc.robotcore.external.navigation.UnnormalizedAngleUnit;
/**
 * The simulated Pinpoint: it reports the simulated robot's true pose and velocity (perfect odometry).
 * Positions are in mm and headings in radians internally, like the real device.
 */
public class GoBildaPinpointDriver implements HardwareDevice {
    public enum EncoderDirection { FORWARD, REVERSED }
    public enum GoBildaOdometryPods { goBILDA_SWINGARM_POD, goBILDA_4_BAR_POD }
    public enum DeviceStatus { NOT_READY, READY, CALIBRATING, FAULT_X_POD_NOT_DETECTED, FAULT_Y_POD_NOT_DETECTED, FAULT_NO_PODS_DETECTED, FAULT_IMU_RUNAWAY, FAULT_BAD_READ }
    public enum ReadData { ONLY_UPDATE_HEADING }
    private double x, y, h, vx, vy, vh; // inches, radians
    public void update() {
        com.valleyvis.sim.SimRobot r = com.valleyvis.sim.SimRobot.current();
        x = r.x; y = r.y; h = r.h; vx = r.vx; vy = r.vy; vh = r.omega;
    }
    public void update(ReadData data) { update(); }
    public void setOffsets(double xOffset, double yOffset, DistanceUnit unit) {}
    public void setOffsets(double xOffset, double yOffset) {}
    public void setEncoderResolution(GoBildaOdometryPods pods) {}
    public void setEncoderResolution(double ticksPerUnit, DistanceUnit unit) {}
    public void setEncoderResolution(double ticksPerMm) {}
    public void setEncoderDirections(EncoderDirection x, EncoderDirection y) {}
    public void setYawScalar(double s) {}
    public void recalibrateIMU() {}
    public void resetPosAndIMU() { com.valleyvis.sim.SimRobot.current().setPose(0, 0, 0); update(); }
    public void setPosition(Pose2D pos) {
        com.valleyvis.sim.SimRobot.current().setPose(pos.getX(DistanceUnit.INCH), pos.getY(DistanceUnit.INCH), pos.getHeading(AngleUnit.RADIANS));
        update();
    }
    public void setPosX(double posX, DistanceUnit unit) { com.valleyvis.sim.SimRobot r = com.valleyvis.sim.SimRobot.current(); r.setPose(DistanceUnit.INCH.fromUnit(unit, posX), r.y, r.h); update(); }
    public void setPosY(double posY, DistanceUnit unit) { com.valleyvis.sim.SimRobot r = com.valleyvis.sim.SimRobot.current(); r.setPose(r.x, DistanceUnit.INCH.fromUnit(unit, posY), r.h); update(); }
    public void setHeading(double heading, AngleUnit unit) { com.valleyvis.sim.SimRobot r = com.valleyvis.sim.SimRobot.current(); r.setPose(r.x, r.y, AngleUnit.RADIANS.fromUnit(unit, heading)); update(); }
    public Pose2D getPosition() { return new Pose2D(DistanceUnit.INCH, x, y, AngleUnit.RADIANS, h); }
    public double getPosX(DistanceUnit unit) { return unit.fromUnit(DistanceUnit.INCH, x); }
    public double getPosY(DistanceUnit unit) { return unit.fromUnit(DistanceUnit.INCH, y); }
    public double getHeading(AngleUnit unit) { return unit.fromUnit(AngleUnit.RADIANS, AngleUnit.normalizeRadians(h)); }
    public double getHeading(UnnormalizedAngleUnit unit) { return unit.fromUnit(UnnormalizedAngleUnit.RADIANS, h); }
    public double getVelX(DistanceUnit unit) { return unit.fromUnit(DistanceUnit.INCH, vx); }
    public double getVelY(DistanceUnit unit) { return unit.fromUnit(DistanceUnit.INCH, vy); }
    public double getHeadingVelocity(UnnormalizedAngleUnit unit) { return unit.fromUnit(UnnormalizedAngleUnit.RADIANS, vh); }
    public double getHeadingVelocity(AngleUnit unit) { return unit.fromUnit(AngleUnit.RADIANS, vh); }
    public DeviceStatus getDeviceStatus() { return DeviceStatus.READY; }
    public int getLoopTime() { return 1000; }
    public double getFrequency() { return 1500; }
    public int getEncoderX() { return 0; }
    public int getEncoderY() { return 0; }
}
