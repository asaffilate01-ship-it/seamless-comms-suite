# Omniqora Screens for managed Android displays

The app opens the fixed HTTPS player on omniqora.itechlounge.co.uk. The web player and its database migration must be deployed before pairing. Use a dedicated managed device with Android 9 or later, current Android System WebView and network access. This app has no operator login, domain chooser, generic link handler or native JavaScript bridge.

## Build

Install a JDK, Android SDK 35, build tools 35.0.0 and Python 3. Set ANDROID_HOME, then run `bash build.sh` here. Alternative paths can be supplied using BUILD_TOOLS and PLATFORM_JAR. ECJ_JAR selects the Eclipse compiler in place of javac.

The output is an unsigned APK. Sign it through your managed Android release process and verify it with apksigner. Store signing keys separately. Never ship test signing keys.

## Commission

1. Confirm the published player presents a pairing prompt over HTTPS on the intended network. A missing route, certificate failure or incorrect project URL blocks commissioning.
2. Use a dedicated managed profile. Assign the app through your device management service. Only use kiosk allowlisting after testing your administrator exit and recovery policy. Standard mode leaves normal Android controls available.
3. In Operations & Screens, register a display in the intended audience. Enter its one-use code on the TV. Do not open an administrator session on a shared display.
4. On a test audience, verify a separate reviewer can approve a synthetic post. Confirm rotation, orientation, network loss, reconnection, withdrawal, expiry, remote disconnection and a device reboot. Verify the actual TV visually. A render receipt cannot establish human attention.
5. Revoke the display and clear the app's storage before transferring the device.

Kiosk lock requires an existing managed-device policy. This application does not enrol devices, auto-start on boot or take over any kitchen, collection or teaching display. Main page load failures retry after 30 seconds. Normal notices have bounded in-memory fallback during a network outage. Cold starts require connectivity.
