package org.firstinspires.ftc.robotcore.external.hardware.camera.controls;
/** one of each control, so settings stick for the run */
public final class SimControls {
    private static final ExposureControl EXPOSURE = new ExposureControl();
    private static final FocusControl FOCUS = new FocusControl();
    private static final GainControl GAIN = new GainControl();
    private static final WhiteBalanceControl WB = new WhiteBalanceControl();
    @SuppressWarnings("unchecked")
    public static <T extends CameraControl> T get(Class<T> type) {
        if (type == ExposureControl.class) return (T) EXPOSURE;
        if (type == FocusControl.class) return (T) FOCUS;
        if (type == GainControl.class) return (T) GAIN;
        if (type == WhiteBalanceControl.class) return (T) WB;
        return null;
    }
}
