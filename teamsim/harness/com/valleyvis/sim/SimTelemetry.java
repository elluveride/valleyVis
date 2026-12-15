package com.valleyvis.sim;

import org.firstinspires.ftc.robotcore.external.Func;
import org.firstinspires.ftc.robotcore.external.Telemetry;

/** Driver Station telemetry, discarded. */
public class SimTelemetry implements Telemetry {
    static final class SimItem implements Item {
        public Item setCaption(String c) { return this; }
        public Item setValue(Object v) { return this; }
        public Item setRetained(Boolean r) { return this; }
    }
    static final class SimLine implements Line {
        public Item addData(String c, Object v) { return new SimItem(); }
    }
    public Item addData(String caption, Object value) { return new SimItem(); }
    public Item addData(String caption, String format, Object... args) { return new SimItem(); }
    public <T> Item addData(String caption, Func<T> valueProducer) { return new SimItem(); }
    public <T> Item addData(String caption, String format, Func<T> valueProducer) { return new SimItem(); }
    public Line addLine() { return new SimLine(); }
    public Line addLine(String lineCaption) { return new SimLine(); }
    public boolean removeLine(Line line) { return true; }
    public boolean removeItem(Item item) { return true; }
    public void clear() {}
    public void clearAll() {}
    public boolean update() { return true; }
    public void setAutoClear(boolean autoClear) {}
    public boolean isAutoClear() { return true; }
    public void setMsTransmissionInterval(int ms) {}
    public int getMsTransmissionInterval() { return 250; }
    public void speak(String text) {}
}
