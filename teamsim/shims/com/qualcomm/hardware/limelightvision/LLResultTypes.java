package com.qualcomm.hardware.limelightvision;
public class LLResultTypes {
    public static class FiducialResult { public int getFiducialId() { return -1; } public double getTargetXDegrees() { return 0; } public double getTargetYDegrees() { return 0; } public double getTargetArea() { return 0; } public org.firstinspires.ftc.robotcore.external.navigation.Pose3D getTargetPoseRobotSpace() { return new org.firstinspires.ftc.robotcore.external.navigation.Pose3D(); } public org.firstinspires.ftc.robotcore.external.navigation.Pose3D getRobotPoseFieldSpace() { return new org.firstinspires.ftc.robotcore.external.navigation.Pose3D(); } }
    public static class ColorResult { public double getTargetXDegrees() { return 0; } public double getTargetYDegrees() { return 0; } public double getTargetArea() { return 0; } }
    public static class DetectorResult { public String getClassName() { return ""; } public double getConfidence() { return 0; } }
}
