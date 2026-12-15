package org.firstinspires.ftc.vision.opencv;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.firstinspires.ftc.vision.VisionProcessor;
import org.opencv.core.Scalar;

/**
 * Simulator stand-in for the FTC SDK's ColorBlobLocatorProcessor. The builder records the settings;
 * the simulated webcam fills in a new blob list each frame for the balls whose colour is inside
 * the processor's ColorRange, then the filters (area, aspect ratio, circularity) are applied.
 */
public abstract class ColorBlobLocatorProcessor implements VisionProcessor {
    public enum ContourMode { EXTERNAL_ONLY, ALL_FLATTENED_HIERARCHY }
    public enum MorphOperationType { OPENING, CLOSING }
    public enum BlobCriteria { BY_CONTOUR_AREA, BY_DENSITY, BY_ASPECT_RATIO, BY_ARC_LENGTH, BY_CIRCULARITY }
    public enum BlobSort { }

    public static class Circle {
        private final float x, y, radius;
        public Circle(float x, float y, float radius) { this.x = x; this.y = y; this.radius = radius; }
        public float getX() { return x; }
        public float getY() { return y; }
        public float getRadius() { return radius; }
    }

    public static class BlobFilter {
        public final BlobCriteria criteria; public final double minValue, maxValue;
        public BlobFilter(BlobCriteria criteria, double minValue, double maxValue) { this.criteria = criteria; this.minValue = minValue; this.maxValue = maxValue; }
    }

    public static class Blob {
        private final Circle circle; private final double area, aspect, circularity, density;
        /** simulator: which simulated ball made this blob */
        public final int simBallId;
        public Blob(int simBallId, float x, float y, float radius, double area, double aspect, double circularity, double density) {
            this.simBallId = simBallId; circle = new Circle(x, y, radius); this.area = area; this.aspect = aspect; this.circularity = circularity; this.density = density;
        }
        public Circle getCircle() { return circle; }
        public int getContourArea() { return (int) Math.round(area); }
        public double getAspectRatio() { return aspect; }
        public double getCircularity() { return circularity; }
        public double getDensity() { return density; }
        public double getArcLength() { return 2 * Math.PI * circle.getRadius(); }
    }

    public static class Util {
        public static void filterByCriteria(BlobCriteria c, double min, double max, List<Blob> blobs) { blobs.removeIf(b -> !passes(c, min, max, b)); }
        public static void filterByArea(double min, double max, List<Blob> blobs) { filterByCriteria(BlobCriteria.BY_CONTOUR_AREA, min, max, blobs); }
        static boolean passes(BlobCriteria c, double min, double max, Blob b) {
            double v;
            switch (c) {
                case BY_CONTOUR_AREA: v = b.getContourArea(); break;
                case BY_ASPECT_RATIO: v = b.getAspectRatio(); break;
                case BY_CIRCULARITY: v = b.getCircularity(); break;
                case BY_DENSITY: v = b.getDensity(); break;
                default: v = b.getArcLength();
            }
            return v >= min && v <= max;
        }
    }

    public abstract List<Blob> getBlobs();
    public abstract void addFilter(BlobFilter filter);
    public abstract void removeFilter(BlobFilter filter);
    public abstract void removeAllFilters();
    public abstract ColorRange getTargetColorRange();
    /** simulator: hand over this frame's blobs (the processor applies its filters) */
    public abstract void simSetFrame(List<Blob> blobs);

    static final class Impl extends ColorBlobLocatorProcessor {
        final ColorRange range; final ImageRegion roi;
        final List<BlobFilter> filters = new ArrayList<>();
        List<Blob> current = new ArrayList<>();
        Impl(ColorRange range, ImageRegion roi) { this.range = range; this.roi = roi; }
        public List<Blob> getBlobs() { return current; }
        public void addFilter(BlobFilter filter) { filters.add(filter); }
        public void removeFilter(BlobFilter filter) { filters.remove(filter); }
        public void removeAllFilters() { filters.clear(); }
        public ColorRange getTargetColorRange() { return range; }
        public void simSetFrame(List<Blob> blobs) {
            List<Blob> out = new ArrayList<>(blobs);
            for (BlobFilter f : filters) Util.filterByCriteria(f.criteria, f.minValue, f.maxValue, out);
            out.sort((a, b) -> Double.compare(b.getContourArea(), a.getContourArea()));
            current = Collections.unmodifiableList(out);
        }
    }

    public static class Builder {
        private ColorRange range; private ImageRegion roi = ImageRegion.entireFrame();
        public Builder setTargetColorRange(ColorRange range) { this.range = range; return this; }
        public Builder setContourMode(ContourMode m) { return this; }
        public Builder setRoi(ImageRegion roi) { this.roi = roi; return this; }
        public Builder setBlurSize(int s) { return this; }
        public Builder setErodeSize(int s) { return this; }
        public Builder setDilateSize(int s) { return this; }
        public Builder setMorphOperationType(MorphOperationType t) { return this; }
        public Builder setDrawContours(boolean d) { return this; }
        public Builder setBoxFitColor(int c) { return this; }
        public Builder setCircleFitColor(int c) { return this; }
        public Builder setRoiColor(int c) { return this; }
        public Builder setContourColor(int c) { return this; }
        public Builder setBlobSort(Object sort) { return this; }
        public ColorBlobLocatorProcessor build() {
            if (range == null) throw new IllegalArgumentException("You must set a target color range!");
            return new Impl(range, roi);
        }
    }
}
