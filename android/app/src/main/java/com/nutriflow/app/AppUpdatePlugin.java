package com.nutriflow.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
    private static final String APK_FILENAME = "NutriFlow-Android-update.apk";
    private static final long CACHE_VALID_MS = 15 * 60 * 1000L;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        String downloadUrl = call.getString("url");
        if (downloadUrl == null || !downloadUrl.startsWith("https://")) {
            call.reject("URL de atualização inválida.");
            return;
        }
        boolean useCachedIfRecent = Boolean.TRUE.equals(call.getBoolean("useCachedIfRecent", false));

        executor.execute(() -> {
            Context context = getContext();
            File apkFile = new File(context.getCacheDir(), APK_FILENAME);
            try {
                boolean hasValidRecentCache =
                    useCachedIfRecent &&
                    apkFile.exists() &&
                    apkFile.length() > 100_000L &&
                    (System.currentTimeMillis() - apkFile.lastModified()) < CACHE_VALID_MS &&
                    hasZipHeader(apkFile);

                if (!hasValidRecentCache) {
                    downloadFollowingRedirects(downloadUrl, apkFile);
                    if (!hasZipHeader(apkFile)) {
                        if (apkFile.exists()) {
                            apkFile.delete();
                        }
                        call.reject("O arquivo baixado não é um pacote APK válido.");
                        return;
                    }
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                    !context.getPackageManager().canRequestPackageInstalls()) {
                    getActivity().runOnUiThread(() -> {
                        try {
                            Intent permIntent = new Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:" + context.getPackageName())
                            );
                            permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            context.startActivity(permIntent);
                        } catch (Exception ignored) {
                            // Alguns aparelhos exigem abrir manualmente pelas Configurações
                        }
                        JSObject res = new JSObject();
                        res.put("status", "permission_required");
                        res.put(
                            "message",
                            "Ative 'Permitir desta fonte' na tela aberta e toque novamente para abrir o instalador."
                        );
                        call.resolve(res);
                    });
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                    context,
                    context.getPackageName() + ".fileprovider",
                    apkFile
                );

                getActivity().runOnUiThread(() -> {
                    try {
                        Intent installIntent = new Intent(Intent.ACTION_VIEW);
                        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                        installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        context.startActivity(installIntent);

                        JSObject res = new JSObject();
                        res.put("status", "installer_opened");
                        res.put(
                            "message",
                            "Instalador do Android aberto. Confirme na tela para atualizar o NutriFlow."
                        );
                        call.resolve(res);
                    } catch (Exception ex) {
                        call.reject("Não foi possível abrir o instalador do Android.", ex);
                    }
                });
            } catch (Exception ex) {
                call.reject("Falha ao baixar atualização do APK: " + ex.getMessage(), ex);
            }
        });
    }

    private static void downloadFollowingRedirects(String initialUrl, File targetFile)
        throws IOException {
        File tempFile = new File(targetFile.getParentFile(), APK_FILENAME + ".tmp");
        if (tempFile.exists()) {
            tempFile.delete();
        }

        String currentUrl = initialUrl;
        HttpURLConnection conn = null;

        try {
            for (int hop = 0; hop < 8; hop++) {
                URL parsed = new URL(currentUrl);
                if (!"https".equalsIgnoreCase(parsed.getProtocol())) {
                    throw new IOException("Redirecionamento não seguro bloqueado.");
                }
                conn = (HttpURLConnection) parsed.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(60000);
                conn.setRequestProperty("Accept", "application/vnd.android.package-archive,*/*");
                conn.setRequestProperty("User-Agent", "NutriFlow-Android-Updater");

                int code = conn.getResponseCode();
                if (
                    code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 ||
                    code == 308
                ) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.isEmpty()) {
                        throw new IOException("Redirecionamento sem destino.");
                    }
                    currentUrl = new URL(parsed, location).toString();
                    continue;
                }

                if (code < 200 || code >= 300) {
                    throw new IOException("Servidor retornou HTTP " + code);
                }

                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream out = new FileOutputStream(tempFile)
                ) {
                    byte[] buffer = new byte[16384];
                    int read;
                    long total = 0;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        total += read;
                    }
                    out.flush();
                    if (total < 1024L) {
                        throw new IOException("Arquivo APK baixado está vazio ou incompleto.");
                    }
                }

                if (targetFile.exists()) {
                    targetFile.delete();
                }
                if (!tempFile.renameTo(targetFile)) {
                    throw new IOException("Não foi possível preparar o APK baixado.");
                }
                return;
            }
            throw new IOException("Muitos redirecionamentos ao baixar o APK.");
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
            if (tempFile.exists()) {
                tempFile.delete();
            }
        }
    }

    private static boolean hasZipHeader(File file) {
        if (!file.exists() || file.length() < 4) return false;
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] header = new byte[2];
            int n = fis.read(header);
            return n == 2 && header[0] == 0x50 && header[1] == 0x4B;
        } catch (IOException e) {
            return false;
        }
    }
}
