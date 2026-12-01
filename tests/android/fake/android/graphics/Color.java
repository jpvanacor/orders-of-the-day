package android.graphics;
public class Color { public static int parseColor(String s) { if (s == null || !s.matches("#[0-9A-Fa-f]{6}")) throw new IllegalArgumentException("Unknown color"); return 0xFF000000 | Integer.parseInt(s.substring(1), 16); } }
