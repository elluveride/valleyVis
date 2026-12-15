package com.qualcomm.robotcore.hardware;
import java.util.ArrayList;
import java.util.List;
/** The simulator's HardwareMap: devices come from com.valleyvis.sim.SimHardware. */
public class HardwareMap {
    public final List<String> requested = new ArrayList<>();
    public <T> T get(Class<? extends T> classOrInterface, String deviceName) {
        requested.add(classOrInterface.getSimpleName() + " " + deviceName);
        return com.valleyvis.sim.SimHardware.get(classOrInterface, deviceName);
    }
    public <T> T tryGet(Class<? extends T> classOrInterface, String deviceName) { return get(classOrInterface, deviceName); }
    public <T> List<T> getAll(Class<? extends T> classOrInterface) { return new ArrayList<>(); }
}
