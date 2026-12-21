package com.valleyvis.sim;

import com.qualcomm.robotcore.hardware.DcMotorEx;
import com.qualcomm.robotcore.hardware.PIDCoefficients;
import com.qualcomm.robotcore.hardware.PIDFCoefficients;
import com.qualcomm.robotcore.hardware.configuration.typecontainers.MotorConfigurationType;
import org.firstinspires.ftc.robotcore.external.navigation.AngleUnit;
import org.firstinspires.ftc.robotcore.external.navigation.CurrentUnit;

/**
 * A simulated motor: power (or the built-in velocity mode) becomes speed with a short lag, the
 * encoder counts it, and the current rises with load and spikes when the world says so.
 */
public class SimMotor implements DcMotorEx {
    public final String name;
    public double power;
    /** ticks per second */
    public double velocity;
    private double position;
    private Double velocityTarget; // built-in RUN_USING_ENCODER velocity control
    private Direction direction = Direction.FORWARD;
    private ZeroPowerBehavior zpb = ZeroPowerBehavior.FLOAT;
    private RunMode mode = RunMode.RUN_WITHOUT_ENCODER;
    private MotorConfigurationType type = MotorConfigurationType.getUnspecifiedMotorType();
    private int target;
    /** extra current (mA) and until when, set by the world (a ball in the intake) */
    public double spikeMa;
    public double spikeUntil;
    /** a loaded motor tops out near the SDK's "achievable" speed (85 % of free speed), not the free speed */
    public double maxTicksPerSecond = MotorConfigurationType.getUnspecifiedMotorType().getAchieveableMaxTicksPerSecond();
    public double lagSeconds = 0.15;

    public SimMotor(String name) { this.name = name; }

    void step(double dt) {
        double goal = velocityTarget != null ? velocityTarget : power * maxTicksPerSecond;
        goal = Math.max(-maxTicksPerSecond, Math.min(maxTicksPerSecond, goal));
        velocity += (goal - velocity) * Math.min(1.0, dt / lagSeconds);
        position += velocity * dt;
    }

    public void setPower(double p) { power = Math.max(-1, Math.min(1, p)); velocityTarget = null; }
    public double getPower() { return power; }
    public void setDirection(Direction d) { direction = d; }
    public Direction getDirection() { return direction; }
    public MotorConfigurationType getMotorType() { return type; }
    public void setMotorType(MotorConfigurationType t) { type = t; maxTicksPerSecond = t.getAchieveableMaxTicksPerSecond(); }
    public int getPortNumber() { return 0; }
    public void setZeroPowerBehavior(ZeroPowerBehavior z) { zpb = z; }
    public ZeroPowerBehavior getZeroPowerBehavior() { return zpb; }
    public void setPowerFloat() { setPower(0); }
    public boolean getPowerFloat() { return power == 0 && zpb == ZeroPowerBehavior.FLOAT; }
    public void setTargetPosition(int p) { target = p; }
    public int getTargetPosition() { return target; }
    public boolean isBusy() { return false; }
    public int getCurrentPosition() { return (int) Math.round(position); }
    public void setMode(RunMode m) { mode = m; if (m == RunMode.STOP_AND_RESET_ENCODER) { position = 0; velocity = 0; } }
    public RunMode getMode() { return mode; }
    public void setMotorEnable() {}
    public void setMotorDisable() { setPower(0); }
    public boolean isMotorEnabled() { return true; }
    public void setVelocity(double ticksPerSecond) { velocityTarget = ticksPerSecond; power = ticksPerSecond / maxTicksPerSecond; }
    public void setVelocity(double rate, AngleUnit unit) { setVelocity(unit.toRadians(rate) / (2 * Math.PI) * type.getTicksPerRev()); }
    public double getVelocity() { return velocity; }
    public double getVelocity(AngleUnit unit) { return unit.fromRadians(velocity / type.getTicksPerRev() * 2 * Math.PI); }
    public void setPIDCoefficients(RunMode m, PIDCoefficients c) {}
    public void setPIDFCoefficients(RunMode m, PIDFCoefficients c) {}
    public void setVelocityPIDFCoefficients(double p, double i, double d, double f) {}
    public void setPositionPIDFCoefficients(double p) {}
    public PIDCoefficients getPIDCoefficients(RunMode m) { return new PIDCoefficients(); }
    public PIDFCoefficients getPIDFCoefficients(RunMode m) { return new PIDFCoefficients(); }
    public void setTargetPositionTolerance(int t) {}
    public int getTargetPositionTolerance() { return 10; }
    public double getCurrent(CurrentUnit unit) {
        double ma = 150 + 900 * Math.abs(power) + (SimClock.t() < spikeUntil ? spikeMa : 0);
        return unit == CurrentUnit.AMPS ? ma / 1000.0 : ma;
    }
    public double getCurrentAlert(CurrentUnit unit) { return 10_000; }
    public void setCurrentAlert(double c, CurrentUnit unit) {}
    public boolean isOverCurrent() { return false; }
    public String getDeviceName() { return name; }
}
