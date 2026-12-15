package com.valleyvis.sim;

/**
 * The simulated chassis. Pedro's real Mecanum drivetrain sets the four wheel powers; this turns
 * them back into forward, strafe and turn (the inverse of Mecanum's mixing), and the robot's
 * velocity follows that with a short lag. The simulated Pinpoint reads this pose and velocity.
 */
public final class SimRobot {
    private static SimRobot current = new SimRobot();

    public double x, y, h;
    /** field-frame velocity (in/s) and turn rate (rad/s) */
    public double vx, vy, omega;
    public double maxForward = 70, maxStrafe = 55, maxTurn = 7, lag = 0.12;
    public String fl = "", fr = "", bl = "", br = "";

    public static SimRobot current() { return current; }
    public static void reset() { current = new SimRobot(); }

    public void setPose(double x, double y, double h) { this.x = x; this.y = y; this.h = h; vx = vy = omega = 0; }

    void step(double dt) {
        double pfl = power(fl), pfr = power(fr), pbl = power(bl), pbr = power(br);
        // Mecanum: fl = f - s - t, fr = f + s + t, bl = f + s - t, br = f - s + t
        double f = (pfl + pfr + pbl + pbr) / 4.0;
        double s = (-pfl + pfr + pbl - pbr) / 4.0;
        double t = (-pfl + pfr - pbl + pbr) / 4.0;
        double c = Math.cos(h), sn = Math.sin(h);
        double tvx = f * maxForward * c - s * maxStrafe * sn;
        double tvy = f * maxForward * sn + s * maxStrafe * c;
        double tw = t * maxTurn;
        double a = Math.min(1.0, dt / lag);
        vx += (tvx - vx) * a;
        vy += (tvy - vy) * a;
        omega += (tw - omega) * a;
        x += vx * dt;
        y += vy * dt;
        h += omega * dt;
    }

    private static double power(String name) {
        SimMotor m = SimHardware.motors.get(name);
        return m == null ? 0 : m.power;
    }
}
