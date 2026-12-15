package com.bylazar.telemetry;
public final class PanelsTelemetry {
    public static final PanelsTelemetry INSTANCE = new PanelsTelemetry();
    private final TelemetryManager telemetry = new TelemetryManager();
    public TelemetryManager getTelemetry() { return telemetry; }
}
