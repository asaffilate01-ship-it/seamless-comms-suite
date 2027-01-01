package uk.co.itechlounge.vardelyx;

import android.nfc.NfcAdapter;
import android.nfc.NdefRecord;
import android.nfc.tech.Ndef;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.integrity.IntegrityManagerFactory;
import com.google.android.play.core.integrity.StandardIntegrityManager.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

@CapacitorPlugin(name = "Vardelyx")
public class IntegrityPlugin extends Plugin {
    private final Handler ui = new Handler(Looper.getMainLooper());
    private PluginCall reading;
    private NfcAdapter reader;

    @PluginMethod public void attest(PluginCall call) {
        String hash = call.getString("hash");
        if (hash == null || !hash.matches("[a-zA-Z0-9_-]{43}")) { call.reject("Invalid challenge"); return; }
        long project;
        try { project = Long.parseLong(call.getString("project", "")); }
        catch (NumberFormatException e) { call.reject("Integrity project not configured"); return; }
        IntegrityManagerFactory.createStandard(getContext())
            .prepareIntegrityToken(PrepareIntegrityTokenRequest.builder().setCloudProjectNumber(project).build())
            .onSuccessTask(provider -> provider.request(StandardIntegrityTokenRequest.builder().setRequestHash(hash).build()))
            .addOnSuccessListener(result -> {
                JSObject data = new JSObject();
                data.put("token", result.token());
                call.resolve(data);
            }).addOnFailureListener(e -> call.reject("Play Integrity unavailable"));
    }

    @PluginMethod public void readTag(PluginCall call) {
        ui.post(() -> {
            if (reading != null) { call.reject("Scan already running"); return; }
            reader = NfcAdapter.getDefaultAdapter(getContext());
            if (reader == null || !reader.isEnabled()) { call.reject("Enable NFC to read this checkpoint"); return; }
            reading = call;
            try {
                reader.enableReaderMode(getActivity(), tag -> {
                    try (Ndef ndef = Ndef.get(tag)) {
                        if (ndef == null) throw new IllegalArgumentException();
                        ndef.connect();
                        for (NdefRecord record : ndef.getNdefMessage().getRecords()) {
                            if (record.getTnf() != NdefRecord.TNF_WELL_KNOWN || !Arrays.equals(record.getType(), NdefRecord.RTD_TEXT)) continue;
                            byte[] p = record.getPayload();
                            if (p.length < 2 || (p[0] & 128) != 0) break;
                            int offset = 1 + (p[0] & 63);
                            String text = new String(p, offset, p.length - offset, StandardCharsets.UTF_8);
                            ui.post(() -> finish(call,text));
                            return;
                        }
                    } catch(Exception ignored) { }
                    ui.post(() -> finish(call,null));
                }, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_NFC_B |
                   NfcAdapter.FLAG_READER_NFC_F | NfcAdapter.FLAG_READER_NFC_V, null);
                ui.postDelayed(() -> finish(call,null), 45000);
            } catch(Exception e) { finish(call,null); }
        });
    }
    private void finish(PluginCall target, String text) {
        if (target == null || reading != target) return;
        reading = null;
        try { reader.disableReaderMode(getActivity()); } catch(Exception ignored) { }
        if (text == null) target.reject("Scan cancelled or unreadable NFC tag");
        else { JSObject data = new JSObject(); data.put("text",text); target.resolve(data); }
    }
    @PluginMethod public void cancelTag(PluginCall call) {
        ui.post(() -> { finish(reading,null); call.resolve(); });
    }
    @Override protected void handleOnPause() { finish(reading,null); }
}
