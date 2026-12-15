package com.qualcomm.hardware.limelightvision;
import java.util.ArrayList;
import java.util.List;
/** The simulator has no Limelight targets: every result is invalid. */
public class LLResult {
    public boolean isValid() { return false; }
    public double getTx() { return 0; }
    public double getTy() { return 0; }
    public double getTa() { return 0; }
    public double getTxNC() { return 0; }
    public double getTyNC() { return 0; }
    public double getBotposeAvgDist() { return 0; }
    public double getBotposeAvgArea() { return 0; }
    public int getBotposeTagCount() { return 0; }
    public long getStaleness() { return 10_000; }
    public int getPipelineIndex() { return 0; }
    public double getTimestamp() { return 0; }
    public List<LLResultTypes.FiducialResult> getFiducialResults() { return new ArrayList<>(); }
    public List<LLResultTypes.ColorResult> getColorResults() { return new ArrayList<>(); }
    public List<LLResultTypes.DetectorResult> getDetectorResults() { return new ArrayList<>(); }
    public org.firstinspires.ftc.robotcore.external.navigation.Pose3D getBotpose() { return null; }
    public org.firstinspires.ftc.robotcore.external.navigation.Pose3D getBotpose_MT2() { return null; }
}
