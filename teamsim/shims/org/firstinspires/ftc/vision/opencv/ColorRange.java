package org.firstinspires.ftc.vision.opencv;
import org.opencv.core.Scalar;
public class ColorRange {
    public static final ColorRange BLUE = new ColorRange(ColorSpace.YCrCb, new Scalar(16, 0, 155), new Scalar(255, 127, 255));
    public static final ColorRange RED = new ColorRange(ColorSpace.YCrCb, new Scalar(32, 176, 0), new Scalar(255, 255, 132));
    public static final ColorRange YELLOW = new ColorRange(ColorSpace.YCrCb, new Scalar(32, 128, 0), new Scalar(255, 170, 120));
    public final ColorSpace colorSpace;
    public final Scalar min, max;
    public ColorRange(ColorSpace colorSpace, Scalar min, Scalar max) { this.colorSpace = colorSpace; this.min = min; this.max = max; }
    /** Simulator: is a YCrCb colour inside this range? */
    public boolean containsYCrCb(double y, double cr, double cb) {
        if (colorSpace != ColorSpace.YCrCb) return false;
        return y >= min.val[0] && y <= max.val[0] && cr >= min.val[1] && cr <= max.val[1] && cb >= min.val[2] && cb <= max.val[2];
    }
}
