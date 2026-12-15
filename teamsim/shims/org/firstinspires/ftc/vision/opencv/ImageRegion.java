package org.firstinspires.ftc.vision.opencv;
public class ImageRegion {
    public final double left, top, right, bottom; public final boolean unity;
    private ImageRegion(double l, double t, double r, double b, boolean unity) { left = l; top = t; right = r; bottom = b; this.unity = unity; }
    public static ImageRegion asUnityCenterCoordinates(double left, double top, double right, double bottom) { return new ImageRegion(left, top, right, bottom, true); }
    public static ImageRegion asImageCoordinates(int left, int top, int right, int bottom) { return new ImageRegion(left, top, right, bottom, false); }
    public static ImageRegion entireFrame() { return asUnityCenterCoordinates(-1, 1, 1, -1); }
}
