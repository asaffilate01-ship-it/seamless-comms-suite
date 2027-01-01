// Regenerate the two platform shells from the pinned CLI. Preserve signing settings.
import { existsSync, readFileSync as read, writeFileSync as write, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const cap = (...args) =>
  execFileSync(process.execPath, ["node_modules/@capacitor/cli/bin/capacitor", ...args], {
    stdio: "inherit",
  });
for (const target of ["android", "ios"]) if (!existsSync(target)) cap("add", target);
function edit(path, before, after, marker = after) {
  const source = read(path, "utf8");
  if (source.includes(marker)) return;
  if (!source.includes(before)) throw Error("Review generated file " + path);
  write(path, source.replaceAll(before, after));
}
const root = "android/app/src/main/",
  java = root + "java/uk/co/itechlounge/vardelyx/";
copyFileSync("native/IntegrityPlugin.java", java + "IntegrityPlugin.java");
edit(
  java + "MainActivity.java",
  "extends BridgeActivity {}",
  `extends BridgeActivity {
    @Override protected void onCreate(android.os.Bundle state) {
        registerPlugin(IntegrityPlugin.class);
        super.onCreate(state);
    }
}`,
  "registerPlugin(IntegrityPlugin.class)",
);
edit(
  "android/app/build.gradle",
  "implementation project(':capacitor-android')",
  "implementation project(':capacitor-android')\n    implementation 'com.google.android.play:integrity:1.7.0'",
);
edit(root + "AndroidManifest.xml", 'android:allowBackup="true"', 'android:allowBackup="false"');
const perms = ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "CAMERA", "NFC"]
  .map((p) => '<uses-permission android:name="android.permission.' + p + '" />')
  .join("\n");
edit(
  root + "AndroidManifest.xml",
  "</manifest>",
  perms +
    '\n<uses-feature android:name="android.hardware.nfc" android:required="false"/>\n<uses-feature android:name="android.hardware.camera" android:required="false"/>\n</manifest>',
  "android.permission.NFC",
);
const ios = "ios/App/App/";
const scene = ios + "SceneDelegate.swift";
edit(scene, "= CAPBridgeViewController()", "= VardelyxController()");
const marker = "// Vardelyx bridge\n";
write(
  scene,
  read(scene, "utf8").split(marker)[0] + marker + read("native/Integrity.swift", "utf8"),
);
const keys = {
  NSCameraUsageDescription: "Read a checkpoint QR code when you start a scan.",
  NFCReaderUsageDescription: "Read a patrol checkpoint on request.",
  NSLocationWhenInUseUsageDescription: "Confirm a checkpoint location while using the app.",
  NSLocationAlwaysAndWhenInUseUsageDescription: "Confirm locations only during foreground checks.",
};
edit(
  ios + "Info.plist",
  "</dict>\n</plist>",
  Object.entries(keys)
    .map(([k, v]) => "<key>" + k + "</key><string>" + v + "</string>")
    .join("\n") + "\n</dict>\n</plist>",
  "NFCReaderUsageDescription",
);
const ent = ios + "Vardelyx.entitlements";
if (!existsSync(ent))
  write(
    ent,
    '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>com.apple.developer.devicecheck.appattest-environment</key><string>production</string><key>com.apple.developer.nfc.readersession.formats</key><array><string>TAG</string></array></dict></plist>',
  );
edit(
  "ios/App/App.xcodeproj/project.pbxproj",
  "PRODUCT_BUNDLE_IDENTIFIER = uk.co.itechlounge.vardelyx;",
  "CODE_SIGN_ENTITLEMENTS = App/Vardelyx.entitlements;\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = uk.co.itechlounge.vardelyx;",
);
cap("sync");
