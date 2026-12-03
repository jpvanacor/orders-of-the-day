package io.github.jpvanacor.orders;

/**
 * Stands in for the app's generated resource numbers, so the Android code can run on a simulated phone without the
 * Android build tools. The icon is one Android itself has; the rest are only ever passed along as numbers.
 */
public final class R {
    private R() {
    }

    public static final class drawable {
        public static final int ic_stat_orders = android.R.drawable.ic_dialog_info;
    }

    public static final class id {
        public static final int w_bar = android.R.id.progress;
        public static final int w_label = android.R.id.text1;
        public static final int w_left = android.R.id.text2;
        public static final int w_next = android.R.id.summary;
        public static final int w_range = android.R.id.message;
        public static final int w_title = android.R.id.title;
        public static final int widget_root = android.R.id.content;
    }

    public static final class layout {
        public static final int orders_widget = android.R.layout.simple_list_item_2;
    }

    public static final class raw {
        public static final int heads_up = 0x7f0f0001;
        public static final int wake_alarm = 0x7f0f0002;
    }
}
