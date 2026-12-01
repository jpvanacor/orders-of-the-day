package com.getcapacitor;
public class PluginCall {
    public Boolean getBoolean(String k, Boolean d) { return d; }
    public String getString(String k) { return null; }
    public String getString(String k, String d) { return d; }
    public JSArray getArray(String k) { return null; }
    public JSObject getData() { return new JSObject(); }
    public void resolve() {}
    public void resolve(JSObject o) {}
    public void reject(String m) {}
}
