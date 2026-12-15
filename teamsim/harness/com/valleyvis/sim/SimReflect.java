package com.valleyvis.sim;

import com.pedropathing.math.Pose;

/** Team types the harness needs to read, hooked up by the generated code. */
public final class SimReflect {
    public interface Corners { Pose[] of(Object box); }
    public static Corners cornersOf = (b) -> new Pose[0];
    public static Pose[] corners(Object box) { return cornersOf.of(box); }
}
