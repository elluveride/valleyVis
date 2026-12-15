package com.valleyvis.sim;

import com.pedropathing.math.Pose;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Just enough JSON for the simulator's config and results. */
public final class Json {
    private Json() {}

    public static Object parse(String s) { return new Parser(s).value(); }

    @SuppressWarnings("unchecked")
    public static Map<String, Object> obj(Object o) { return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<>(); }
    @SuppressWarnings("unchecked")
    public static List<Object> arr(Object o) { return o instanceof List ? (List<Object>) o : new ArrayList<>(); }
    public static double num(Map<String, Object> m, String k, double dflt) { Object o = m.get(k); return o instanceof Double ? (Double) o : dflt; }
    public static String str(Map<String, Object> m, String k, String dflt) { Object o = m.get(k); return o instanceof String ? (String) o : dflt; }
    public static boolean bool(Map<String, Object> m, String k, boolean dflt) { Object o = m.get(k); return o instanceof Boolean ? (Boolean) o : dflt; }

    public static String n(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "null";
        double r = Math.round(v * 1000.0) / 1000.0;
        if (r == Math.rint(r) && Math.abs(r) < 1e15) return Long.toString((long) r);
        return Double.toString(r);
    }

    public static String q(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') sb.append('\\').append(c);
            else if (c == '\n') sb.append("\\n");
            else if (c < 0x20) sb.append(' ');
            else sb.append(c);
        }
        return sb.append('"').toString();
    }

    public static String pose(Pose p) { return p == null ? "null" : "[" + n(p.x()) + "," + n(p.y()) + "," + n(p.heading()) + "]"; }

    /** corners of each box, as [[x,y],...] per box */
    public static void boxes(StringBuilder sb, Object[] boxes) {
        sb.append('[');
        for (int i = 0; i < boxes.length; i++) {
            if (i > 0) sb.append(',');
            Pose[] corners = SimReflect.corners(boxes[i]);
            sb.append('[');
            for (int k = 0; k < corners.length; k++) {
                if (k > 0) sb.append(',');
                sb.append('[').append(n(corners[k].x())).append(',').append(n(corners[k].y())).append(']');
            }
            sb.append(']');
        }
        sb.append(']');
    }

    private static final class Parser {
        final String s; int i;
        Parser(String s) { this.s = s; }
        void ws() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
        Object value() {
            ws();
            if (i >= s.length()) return null;
            char c = s.charAt(i);
            if (c == '{') {
                i++; Map<String, Object> m = new LinkedHashMap<>(); ws();
                if (s.charAt(i) == '}') { i++; return m; }
                while (true) { ws(); String k = (String) value(); ws(); i++; m.put(k, value()); ws(); if (s.charAt(i++) == '}') return m; }
            }
            if (c == '[') {
                i++; List<Object> l = new ArrayList<>(); ws();
                if (s.charAt(i) == ']') { i++; return l; }
                while (true) { l.add(value()); ws(); if (s.charAt(i++) == ']') return l; }
            }
            if (c == '"') {
                i++; StringBuilder sb = new StringBuilder();
                while (s.charAt(i) != '"') {
                    char ch = s.charAt(i++);
                    if (ch == '\\') { char e = s.charAt(i++); sb.append(e == 'n' ? '\n' : e == 't' ? '\t' : e); } else sb.append(ch);
                }
                i++; return sb.toString();
            }
            if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
            if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
            if (s.startsWith("null", i)) { i += 4; return null; }
            int st = i;
            while (i < s.length() && "+-0123456789.eE".indexOf(s.charAt(i)) >= 0) i++;
            return Double.parseDouble(s.substring(st, i));
        }
    }
}
