package com.getcapacitor;
public class Plugin {
    public android.content.Context getContext() { return null; }
    public androidx_stub.Act getActivity() { return null; }
    protected void requestPermissionForAlias(String alias, PluginCall call, String callbackName) {}
    public void load() {}
    protected void handleOnDestroy() {}
    public void startActivityForResult(PluginCall call, android.content.Intent intent, String callbackName) {}
    protected void notifyListeners(String eventName, JSObject data) {}
    protected void notifyListeners(String eventName, JSObject data, boolean retainUntilConsumed) {}
}
