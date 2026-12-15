package com.bylazar.field;
public final class PanelsField {
    public static final PanelsField INSTANCE = new PanelsField();
    public static final class Image { }
    public static final class ImageSet { public Image getDARK() { return new Image(); } public Image getLIGHT() { return new Image(); } }
    public static final class Images { public ImageSet getBIOBUZZ() { return new ImageSet(); } public ImageSet getDECODE() { return new ImageSet(); } }
    public static final class Presets { public Object getPEDRO_PATHING() { return this; } public Object getDEFAULT_FTC() { return this; } public Object getROAD_RUNNER() { return this; } }
    private final FieldManager field = new FieldManager();
    public FieldManager getField() { return field; }
    public Images getImages() { return new Images(); }
    public Presets getPresets() { return new Presets(); }
    public String getBLUE() { return "#3b82f6"; }
    public String getRED() { return "#ef4444"; }
    public String getWHITE() { return "#ffffff"; }
    public String getBLACK() { return "#000000"; }
    public String getGREEN() { return "#22c55e"; }
    public String getYELLOW() { return "#facc15"; }
}
