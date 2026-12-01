package io.github.jpvanacor.orders;

import java.util.ArrayList;
import java.util.List;

/**
 * Reads the plan the app hands over for the live notification and works out what to show at a given moment.
 * No Android imports, so it runs in plain tests.
 *
 * One entry per line, times in epoch milliseconds:
 *   B|start|end|color|flags|title|text|next|ref   a block; flags: q = no sound when it starts, h = show nothing during it,
 *                                                 a = it has a checklist (offer a Done button), d = that checklist is already ticked;
 *                                                 ref names the block for the app ("2026-12-01/study")
 *   W|at|until|title|text                         a heads-up shown from `at` until the block it announces starts
 */
public final class LiveSchedule {
    /** A heads-up that comes due later than this is shown without a sound: it is old news. */
    static final long WARN_FRESH_MS = 3L * 60L * 1000L;

    public static final class Block {
        public final long start;
        public final long end;
        public final String color;
        public final boolean quiet;
        public final boolean hide;
        public final boolean action;
        public final boolean done;
        public final String title;
        public final String text;
        public final String next;
        public final String ref;

        Block(long start, long end, String color, String flags, String title, String text, String next, String ref) {
            this.start = start;
            this.end = end;
            this.color = color;
            this.quiet = flags.indexOf('q') >= 0;
            this.hide = flags.indexOf('h') >= 0;
            this.action = flags.indexOf('a') >= 0 && !ref.isEmpty();
            this.done = flags.indexOf('d') >= 0;
            this.title = title;
            this.text = text;
            this.next = next;
            this.ref = ref;
        }
    }

    public static final class Warn {
        public final long at;
        public final long until;
        public final String title;
        public final String text;

        Warn(long at, long until, String title, String text) {
            this.at = at;
            this.until = until;
            this.title = title;
            this.text = text;
        }
    }

    public static final class Plan {
        public final List<Block> blocks = new ArrayList<>();
        public final List<Warn> warns = new ArrayList<>();
    }

    /** What to do at one moment. */
    public static final class Step {
        /** The block to show, or null for no live notification. */
        public final Block current;
        /** Ring for it: it is a new block and it has just started. */
        public final boolean alert;
        /** The heads-up that is due, or null. */
        public final Warn warn;
        /** Post the heads-up now, with its sound. False: leave whatever is showing. */
        public final boolean warnAlert;
        /** When to look again, or 0 when the plan has run out. */
        public final long nextAt;
        /** The start of the block that covers this moment, shown or not: remember it as the last block seen. */
        public final long seen;

        Step(Block current, boolean alert, Warn warn, boolean warnAlert, long nextAt, long seen) {
            this.current = current;
            this.alert = alert;
            this.warn = warn;
            this.warnAlert = warnAlert;
            this.nextAt = nextAt;
            this.seen = seen;
        }
    }

    private LiveSchedule() {}

    public static Plan parse(String data) {
        Plan plan = new Plan();
        if (data == null || data.isEmpty()) return plan;
        for (String line : data.split("\n")) {
            String[] p = line.split("\\|", -1);
            try {
                if (p.length >= 8 && "B".equals(p[0])) {
                    long s = Long.parseLong(p[1].trim());
                    long e = Long.parseLong(p[2].trim());
                    if (e > s) plan.blocks.add(new Block(s, e, p[3], p[4], p[5], p[6], p[7], p.length > 8 ? p[8] : ""));
                } else if (p.length >= 5 && "W".equals(p[0])) {
                    long a = Long.parseLong(p[1].trim());
                    long u = Long.parseLong(p[2].trim());
                    if (u > a) plan.warns.add(new Warn(a, u, p[3], p[4]));
                }
            } catch (NumberFormatException ignored) {
                // skip a damaged line
            }
        }
        return plan;
    }

    /**
     * @param lastBlock the start of the last block already shown (so one block rings only once)
     * @param lastWarn  the time of the last heads-up already posted
     * @param freshMs   how long after its start a block still rings: generous when the alarm woke us for it,
     *                  short when the app merely refreshed the plan in the middle of a block
     */
    public static Step step(Plan plan, long now, long lastBlock, long lastWarn, long freshMs) {
        Block current = null;
        long next = 0;
        for (Block b : plan.blocks) {
            if (b.start <= now && now < b.end && (current == null || b.start >= current.start)) current = b;
            next = sooner(next, b.start, now);
            next = sooner(next, b.end, now);
        }
        Warn warn = null;
        for (Warn w : plan.warns) {
            if (w.at <= now && now < w.until && (warn == null || w.at >= warn.at)) warn = w;
            next = sooner(next, w.at, now);
            next = sooner(next, w.until, now);
        }
        boolean show = current != null && !current.hide;
        boolean alert = show && !current.quiet && current.start != lastBlock && now - current.start <= freshMs;
        boolean warnAlert = warn != null && warn.at != lastWarn && now - warn.at <= WARN_FRESH_MS;
        return new Step(show ? current : null, alert, warn, warnAlert, next, current != null ? current.start : lastBlock);
    }

    /** A short list kept as text, one entry per line: is this entry in it? */
    public static boolean hasLine(String lines, String entry) {
        if (lines == null || lines.isEmpty() || entry == null || entry.isEmpty()) return false;
        for (String l : lines.split("\n")) {
            if (l.equals(entry)) return true;
        }
        return false;
    }

    /** The list with one more entry at the end, keeping only the newest `max`. */
    public static String addLine(String lines, String entry, int max) {
        List<String> all = new ArrayList<>();
        if (lines != null && !lines.isEmpty()) {
            for (String l : lines.split("\n")) {
                if (!l.isEmpty()) all.add(l);
            }
        }
        all.add(entry);
        StringBuilder sb = new StringBuilder();
        for (int i = Math.max(0, all.size() - max); i < all.size(); i++) {
            if (sb.length() > 0) sb.append('\n');
            sb.append(all.get(i));
        }
        return sb.toString();
    }

    /** The list without the entries of another list. */
    public static String without(String lines, String remove) {
        StringBuilder sb = new StringBuilder();
        if (lines != null && !lines.isEmpty()) {
            for (String l : lines.split("\n")) {
                if (l.isEmpty() || hasLine(remove, l)) continue;
                if (sb.length() > 0) sb.append('\n');
                sb.append(l);
            }
        }
        return sb.toString();
    }

    private static long sooner(long best, long t, long now) {
        return t > now && (best == 0 || t < best) ? t : best;
    }
}
