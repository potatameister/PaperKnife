package com.paperknife.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "SaveDocument")
public class SaveDocumentPlugin extends Plugin {
    @PluginMethod
    public void savePdf(PluginCall call) {
        File source = getSource(call);
        String fileName = call.getString("fileName");
        if (source == null || !source.isFile() || fileName == null || fileName.trim().isEmpty()) {
            call.reject("Missing PDF to save.");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/pdf")
            .putExtra(Intent.EXTRA_TITLE, fileName);
        try {
            startActivityForResult(call, intent, "onDestinationPicked");
        } catch (RuntimeException e) {
            call.reject("Could not open the Android file picker.", e);
        }
    }

    @ActivityCallback
    private void onDestinationPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        Intent data = result.getData();
        Uri destination = data == null ? null : data.getData();
        File source = getSource(call);
        if (destination == null || !"content".equals(destination.getScheme()) || source == null) {
            call.reject("No file destination was returned.");
            return;
        }

        execute(() -> {
            try (FileInputStream input = new FileInputStream(source);
                 OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IOException("Cannot open destination.");
                byte[] buffer = new byte[64 * 1024];
                int length;
                while ((length = input.read(buffer)) != -1) output.write(buffer, 0, length);
            } catch (IOException | SecurityException e) {
                call.reject("Could not write the PDF to the selected location.", e);
                return;
            }
            call.resolve(new JSObject().put("saved", true));
        });
    }

    private File getSource(PluginCall call) {
        String name = call.getString("cacheName");
        if (name == null || !name.matches("paperknife-save-[0-9a-f-]{36}\\.pdf")) return null;
        return new File(getContext().getCacheDir(), name);
    }
}
