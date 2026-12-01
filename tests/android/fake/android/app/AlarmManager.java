package android.app;
public class AlarmManager {
    public static final int RTC_WAKEUP = 0;
    public long at = 0; public boolean exact = false; public PendingIntent pi = null; public boolean allowExact = true; public int sets = 0;
    /** Every alarm that is set, by request code: when it is due, and what it sends. */
    public final java.util.Map<Integer, Long> due = new java.util.HashMap<>(); public final java.util.Map<Integer, PendingIntent> sent = new java.util.HashMap<>();
    public static class AlarmClockInfo { public final long at; public AlarmClockInfo(long at, PendingIntent show) { this.at = at; } }
    public int clocks = 0;
    public void setAlarmClock(AlarmClockInfo i, PendingIntent p) { if (!allowExact) throw new SecurityException("exact alarms not allowed"); at = i.at; pi = p; exact = true; sets++; clocks++; due.put(p.req, i.at); sent.put(p.req, p); }
    public void cancel(PendingIntent p) { due.remove(p.req); sent.remove(p.req); if (p.equals(pi)) { pi = null; at = 0; } }
    public boolean canScheduleExactAlarms() { return allowExact; }
    public void setAndAllowWhileIdle(int type, long t, PendingIntent p) { at = t; pi = p; exact = false; sets++; due.put(p.req, t); sent.put(p.req, p); }
    public void setExactAndAllowWhileIdle(int type, long t, PendingIntent p) { if (!allowExact) throw new SecurityException("exact alarms not allowed"); at = t; pi = p; exact = true; sets++; }
}
