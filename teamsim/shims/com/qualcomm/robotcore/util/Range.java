package com.qualcomm.robotcore.util;
public final class Range {
    public static double clip(double v, double min, double max) { return Math.max(min, Math.min(max, v)); }
    public static float clip(float v, float min, float max) { return Math.max(min, Math.min(max, v)); }
    public static int clip(int v, int min, int max) { return Math.max(min, Math.min(max, v)); }
    public static double scale(double n, double x1, double x2, double y1, double y2) { double a = (y1 - y2) / (x1 - x2); return a * n + (y1 - a * x1); }
}
