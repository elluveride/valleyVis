package com.valleyvis.sim;

import com.qualcomm.hardware.gobilda.GoBildaPinpointDriver;
import com.qualcomm.hardware.limelightvision.Limelight3A;
import com.qualcomm.hardware.lynx.LynxModule;
import com.qualcomm.robotcore.hardware.CRServo;
import com.qualcomm.robotcore.hardware.DcMotor;
import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.DcMotorSimple;
import com.qualcomm.robotcore.hardware.DigitalChannel;
import com.qualcomm.robotcore.hardware.Servo;
import com.qualcomm.robotcore.hardware.VoltageSensor;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.firstinspires.ftc.robotcore.external.hardware.camera.WebcamName;

/** The simulated robot's hardware, created on first use, by name. */
public final class SimHardware {
    static final Map<String, SimMotor> motors = new HashMap<>();
    static final Map<String, SimServo> servos = new HashMap<>();
    static final Map<String, Object> other = new HashMap<>();
    static final List<String> missing = new ArrayList<>();

    private SimHardware() {}

    public static void reset() { motors.clear(); servos.clear(); other.clear(); missing.clear(); digitals.clear(); }

    public static SimMotor motor(String name) {
        SimMotor m = motors.get(name);
        if (m == null) { m = new SimMotor(name); motors.put(name, m); }
        return m;
    }

    public static SimServo servo(String name) {
        SimServo s = servos.get(name);
        if (s == null) { s = new SimServo(name); servos.put(name, s); }
        return s;
    }

    @SuppressWarnings("unchecked")
    public static <T> T get(Class<? extends T> type, String name) {
        if (type == DcMotor.class || type == DcMotorEx.class || type == DcMotorSimple.class) return (T) motor(name);
        if (type == Servo.class) return (T) servo(name);
        if (type == CRServo.class) return (T) new SimCRServo(motor(name));
        if (type == VoltageSensor.class) return (T) (VoltageSensor) () -> 12.8;
        if (type == DigitalChannel.class) { Object d = other.get("digital:" + name); if (d == null) { d = new SimDigital(name); other.put("digital:" + name, d); } return (T) d; }
        if (type == com.qualcomm.robotcore.hardware.AnalogInput.class) return (T) new com.qualcomm.robotcore.hardware.AnalogInput();
        if (type == GoBildaPinpointDriver.class) return (T) once("pinpoint:" + name, new GoBildaPinpointDriver());
        if (type == WebcamName.class) return (T) once("webcam:" + name, new WebcamName(name));
        if (type == Limelight3A.class) return (T) once("limelight:" + name, new Limelight3A());
        if (type == LynxModule.class) return (T) once("lynx:" + name, new LynxModule());
        missing.add(type.getName() + " \"" + name + "\"");
        throw new IllegalArgumentException("The simulator has no " + type.getName() + " (asked for \"" + name + "\")");
    }

    private static Object once(String key, Object fresh) {
        Object o = other.get(key);
        if (o == null) { o = fresh; other.put(key, o); }
        return o;
    }

    static final class SimCRServo implements CRServo {
        final SimMotor m;
        SimCRServo(SimMotor m) { this.m = m; }
        public void setDirection(Direction d) { m.setDirection(d); }
        public Direction getDirection() { return m.getDirection(); }
        public void setPower(double p) { m.setPower(p); }
        public double getPower() { return m.getPower(); }
    }

    static final java.util.List<SimDigital> digitals = new java.util.ArrayList<>();

    /**
     * A beam break sees a ball go past: reads true for 0.06 s. "in" is the intake's sensor (a name
     * with "in"), "pollen" / "nectar" / "out" a shooter's.
     */
    static void pulse(String which) {
        for (SimDigital d : digitals) {
            String n = d.name.toLowerCase();
            boolean beam = n.contains("break") || n.contains("bb") || n.contains("beam");
            if (!beam) continue;
            boolean match = which.equals("in") ? n.startsWith("in") || n.contains("intake")
                    : which.equals("out") ? n.contains("out") || n.contains("shoot") : n.contains(which);
            if (match) d.until = SimClock.t() + 0.06;
        }
    }

    static void stepDigital() { for (SimDigital d : digitals) d.state = SimClock.t() < d.until; }

    static final class SimDigital implements DigitalChannel {
        final String name;
        double until = -1;
        SimDigital(String name) { this.name = name; digitals.add(this); }
        Mode mode = Mode.INPUT; boolean state = false;
        public Mode getMode() { return mode; }
        public void setMode(Mode m) { mode = m; }
        public boolean getState() { return state; }
        public void setState(boolean s) { state = s; }
    }
}
