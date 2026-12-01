package android.app;
public class AlarmManager {
    public static final int RTC_WAKEUP = 0;
    public long at = 0; public boolean exact = false; public PendingIntent pi = null; public boolean allowExact = true; public int sets = 0;
    public void cancel(PendingIntent p) { if (p.equals(pi)) { pi = null; at = 0; } }
    public boolean canScheduleExactAlarms() { return allowExact; }
    public void setAndAllowWhileIdle(int type, long t, PendingIntent p) { at = t; pi = p; exact = false; sets++; }
    public void setExactAndAllowWhileIdle(int type, long t, PendingIntent p) { if (!allowExact) throw new SecurityException("exact alarms not allowed"); at = t; pi = p; exact = true; sets++; }
}
