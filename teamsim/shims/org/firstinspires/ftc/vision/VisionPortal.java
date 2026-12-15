package org.firstinspires.ftc.vision;

import android.util.Size;
import java.util.ArrayList;
import java.util.List;
import org.firstinspires.ftc.robotcore.external.hardware.camera.CameraName;
import org.firstinspires.ftc.robotcore.external.hardware.camera.controls.CameraControl;

/** Simulator stand-in for the FTC SDK's VisionPortal: the simulated webcam feeds its processors. */
public class VisionPortal {
    public enum CameraState { OPENING_CAMERA_DEVICE, CAMERA_DEVICE_READY, STARTING_STREAM, STREAMING, STOPPING_STREAM, CLOSING_CAMERA_DEVICE, CAMERA_DEVICE_CLOSED, ERROR }
    public enum StreamFormat { YUY2, MJPEG }
    public enum MultiPortalLayout { VERTICAL, HORIZONTAL }

    /** every portal built in this run, for the simulated world to feed */
    public static final List<VisionPortal> ALL = new ArrayList<>();

    public final CameraName camera;
    public final Size resolution;
    public final List<VisionProcessor> processors;
    private final List<VisionProcessor> enabled = new ArrayList<>();
    private CameraState state = CameraState.CAMERA_DEVICE_READY;

    private VisionPortal(Builder b) {
        camera = b.camera; resolution = b.size; processors = new ArrayList<>(b.processors);
        enabled.addAll(processors);
        if (b.autoStart) state = CameraState.STREAMING;
        ALL.add(this);
    }

    public static class Builder {
        CameraName camera; Size size = new Size(640, 480); final List<VisionProcessor> processors = new ArrayList<>(); boolean autoStart = true;
        public Builder setCamera(CameraName c) { camera = c; return this; }
        public Builder setCameraResolution(Size s) { size = s; return this; }
        public Builder setStreamFormat(StreamFormat f) { return this; }
        public Builder enableLiveView(boolean e) { return this; }
        public Builder setLiveViewContainerId(int id) { return this; }
        public Builder setAutoStopLiveView(boolean a) { return this; }
        public Builder setAutoStartStreamOnBuild(boolean a) { autoStart = a; return this; }
        public Builder addProcessor(VisionProcessor p) { processors.add(p); return this; }
        public Builder addProcessors(VisionProcessor... ps) { for (VisionProcessor p : ps) processors.add(p); return this; }
        public VisionPortal build() { return new VisionPortal(this); }
    }

    public static VisionPortal easyCreateWithDefaults(CameraName camera, VisionProcessor... processors) { return new Builder().setCamera(camera).addProcessors(processors).build(); }

    public void setProcessorEnabled(VisionProcessor p, boolean on) { enabled.remove(p); if (on) enabled.add(p); }
    public boolean getProcessorEnabled(VisionProcessor p) { return enabled.contains(p); }
    public List<VisionProcessor> simEnabledProcessors() { return enabled; }
    public CameraState getCameraState() { return state; }
    public void resumeStreaming() { state = CameraState.STREAMING; }
    public void stopStreaming() { state = CameraState.CAMERA_DEVICE_READY; }
    public void resumeLiveView() {}
    public void stopLiveView() {}
    public float getFps() { return state == CameraState.STREAMING ? 30f : 0f; }
    public void close() { state = CameraState.CAMERA_DEVICE_CLOSED; }
    public <T extends CameraControl> T getCameraControl(Class<T> type) { return org.firstinspires.ftc.robotcore.external.hardware.camera.controls.SimControls.get(type); }
}
