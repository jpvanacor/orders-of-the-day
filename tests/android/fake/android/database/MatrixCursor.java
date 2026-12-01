package android.database;
import java.util.ArrayList; import java.util.List;
public class MatrixCursor implements Cursor {
    public final String[] columns; public final List<Object[]> rows = new ArrayList<>();
    public MatrixCursor(String[] columns) { this.columns = columns; }
    public void addRow(Object[] row) { rows.add(row); }
    public int getCount() { return rows.size(); }
}
