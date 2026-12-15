package org.firstinspires.ftc.robotcore.external;
public interface Telemetry {
    interface Item { Item setCaption(String caption); Item setValue(Object value); Item setRetained(Boolean retained); }
    interface Line { Item addData(String caption, Object value); }
    Item addData(String caption, Object value);
    Item addData(String caption, String format, Object... args);
    <T> Item addData(String caption, Func<T> valueProducer);
    <T> Item addData(String caption, String format, Func<T> valueProducer);
    Line addLine();
    Line addLine(String lineCaption);
    boolean removeLine(Line line);
    boolean removeItem(Item item);
    void clear();
    void clearAll();
    boolean update();
    void setAutoClear(boolean autoClear);
    boolean isAutoClear();
    void setMsTransmissionInterval(int msTransmissionInterval);
    int getMsTransmissionInterval();
    void speak(String text);
}
