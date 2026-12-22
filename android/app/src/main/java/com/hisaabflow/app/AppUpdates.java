package com.hisaabflow.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.appcompat.app.AlertDialog;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.net.URL;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

@CapacitorPlugin(name = "AppUpdates")
public class AppUpdates extends Plugin {
    private static final String ENDPOINT = "https://hisab.creamcloud.org/api/v1/downloads/android-apk";
    private static final int LIMIT = 150 * 1024 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private boolean resumed, busy, waitingForPermission;
    private long nextCheck;
    private AlertDialog dialog;
    private File staged;
    private String pendingVersion;

    @PluginMethod
    public void check(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            if (!busy) checkRelease(true);
            call.resolve();
        });
    }

    @PluginMethod
    public void installed(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("version", current().versionName);
            call.resolve(result);
        } catch (Exception e) { call.reject("Cannot read installed version"); }
    }

    @Override protected void handleOnResume() {
        resumed = true;
        if (waitingForPermission) {
            waitingForPermission = false;
            if (canInstall()) openInstaller();
            else message("Installation permission was not granted. Check again when ready.");
        } else if (!busy && System.currentTimeMillis() >= nextCheck) {
            checkRelease(false);
        }
    }

    @Override protected void handleOnPause() { resumed = false; }
    @Override protected void handleOnDestroy() {
        worker.shutdownNow();
        if (dialog != null) dialog.dismiss();
    }

    private PackageInfo current() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
    }

    private static HttpsURLConnection connect(String suffix) throws IOException {
        HttpsURLConnection c = (HttpsURLConnection) new URL(ENDPOINT + suffix).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setRequestProperty("Accept-Encoding", "identity");
        if (c.getResponseCode() != 200) {
            c.disconnect();
            throw new IOException("Release unavailable");
        }
        return c;
    }

    private static long copy(InputStream in, OutputStream out, long limit) throws IOException {
        byte[] block = new byte[32768];
        long total = 0;
        int count;
        while ((count = in.read(block)) != -1) {
            total += count;
            if (total > limit || Thread.currentThread().isInterrupted()) throw new IOException();
            out.write(block, 0, count);
        }
        return total;
    }

    private void checkRelease(boolean manual) {
        busy = true;
        nextCheck = System.currentTimeMillis() + 6 * 3600000L;
        if (manual) progress("Checking for updates…");
        worker.execute(() -> {
            try {
                HttpsURLConnection c = connect("/meta");
                JSONObject meta;
                try (InputStream in = c.getInputStream(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                    copy(in, out, 16384);
                    meta = new JSONObject(out.toString("UTF-8")).getJSONObject("data");
                } finally { c.disconnect(); }
                if (!meta.getBoolean("available")) throw new IOException();
                String version = meta.getString("version");
                String installed = current().versionName;
                long bytes = meta.getLong("sizeBytes");
                if (bytes <= 0 || bytes > LIMIT) throw new IOException();
                boolean newer = ReleaseVersion.newer(version, installed);
                String notes = meta.isNull("releaseNotes") ? "" : meta.getString("releaseNotes");
                ui(() -> {
                    if (!newer) {
                        if (manual) message("HisaabFlow " + installed + " is up to date.");
                        else finish();
                        return;
                    }
                    dialog = new AlertDialog.Builder(getActivity())
                        .setTitle("Update to HisaabFlow " + version + "?")
                        .setMessage("Installed version " + installed + "\n\n" + notes +
                            "\n\nSync pending entries first. Android will ask you to confirm the update. Keep the current app installed.")
                        .setPositiveButton("Update", (d, w) -> download(version, bytes))
                        .setNegativeButton("Later", (d, w) -> finish())
                        .setOnCancelListener(d -> finish()).show();
                });
            } catch (Exception e) {
                ui(() -> {
                    nextCheck = System.currentTimeMillis() + 900000L;
                    if (manual) message("Could not check for updates. Check your connection and try again.");
                    else finish();
                });
            }
        });
    }

    private void download(String version, long size) {
        pendingVersion = version;
        progress("Downloading and verifying the update…");
        worker.execute(() -> {
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException();
                staged = new File(dir, "HisaabFlow-" + version + ".apk");
                HttpsURLConnection c = connect("");
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(staged)) {
                    if (copy(in, out, size) != size) throw new IOException();
                } finally { c.disconnect(); }
                verifyArchive();
                ui(() -> {
                    if (canInstall()) openInstaller();
                    else dialog = new AlertDialog.Builder(getActivity())
                        .setTitle("Allow this update")
                        .setMessage("Enable Allow from this source for HisaabFlow, then return here to continue.")
                        .setPositiveButton("Open settings", (d, w) -> {
                            try {
                                waitingForPermission = true;
                                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getContext().getPackageName())));
                            } catch (RuntimeException e) {
                                waitingForPermission = false;
                                message("Could not open Android installation settings.");
                            }
                        }).setNegativeButton("Cancel", (d,w) -> finish())
                        .setOnCancelListener(d -> finish()).show();
                });
            } catch (Exception e) {
                if (staged != null) staged.delete();
                ui(() -> message("Could not download or verify this update. The installed app is unchanged."));
            }
        });
    }

    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    private void verifyArchive() throws Exception {
        PackageInfo before = current();
        PackageInfo after = getContext().getPackageManager().getPackageArchiveInfo(
            staged.getAbsolutePath(), PackageManager.GET_SIGNATURES);
        if (after == null || !before.packageName.equals(after.packageName) ||
            !pendingVersion.equals(after.versionName) || code(after) <= code(before) ||
            before.signatures == null || before.signatures.length == 0 ||
            !Arrays.equals(before.signatures, after.signatures)) throw new IOException();
    }

    private boolean canInstall() {
        return getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void openInstaller() {
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", staged);
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            finish();
        } catch (RuntimeException e) { message("Android could not open the installer. Check your device settings."); }
    }

    private void ui(Runnable task) {
        getActivity().runOnUiThread(() -> {
            if (dialog != null) dialog.dismiss();
            if (resumed && !getActivity().isFinishing()) task.run();
            else finish();
        });
    }

    private void progress(String text) {
        dialog = new AlertDialog.Builder(getActivity()).setMessage(text).setCancelable(false).show();
    }

    private void message(String text) {
        dialog = new AlertDialog.Builder(getActivity()).setTitle("App updates").setMessage(text)
            .setPositiveButton("OK", (d,w) -> finish()).setOnCancelListener(d -> finish()).show();
    }

    private void finish() { busy = false; }
}
