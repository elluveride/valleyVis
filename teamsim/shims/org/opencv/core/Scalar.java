package org.opencv.core;
public class Scalar {
    public double[] val;
    public Scalar(double v0, double v1, double v2) { val = new double[] {v0, v1, v2, 0}; }
    public Scalar(double v0, double v1, double v2, double v3) { val = new double[] {v0, v1, v2, v3}; }
    public Scalar(double v0) { val = new double[] {v0, 0, 0, 0}; }
}
