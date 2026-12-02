# BUBBY Android companion

The launcher opens the desktop companion at `http://127.0.0.1:4173/?overlay=1`. **Companion controls** stays available when the page is offline. Tap the reconnect button to retry the page.

## Screen-edge BUBBY

Choose **Companion controls > Show screen-edge BUBBY**. If Android asks for special access, grant **Display over other apps**, return to BUBBY, and choose **Show** again. The overlay starts only on request and uses the bundled mascot even when the server is offline.

The touch window is 88 by 88 dp, centered vertically at the trailing edge of the screen. It loads the original animated 3D character from the local demo server and falls back to the bundled mascot when the renderer is unavailable. Touches outside the window belong to the underlying app. Tap the mascot to reopen BUBBY. Long-press it, choose **Hide screen-edge BUBBY**, or use the foreground notification's **Hide BUBBY** action when visible to stop it. Revoking overlay access stops the service. It has no boot receiver or automatic restart.

## Dedicated-device game control

**Manage SuperTuxKart** is a manual local action. BUBBY must already be the Android device owner, and the device's managed application configuration must set the boolean `approved_dedicated_device` to true. The default is false. The management authority is responsible for confirming the device is dedicated before approving it. The app exposes no provisioning or approval flow.

The only selectable target is the installed user app **SuperTuxKart** (`org.supertuxkart.stk`). The confirmation names the game, package and action. BUBBY rechecks ownership and approval before calling `DevicePolicyManager.setPackagesSuspended`, excludes system and updated-system apps, and checks Android's result. Choose **Manage SuperTuxKart > Resume game** before withdrawing approval. Other package names, desktop rules and web content cannot trigger this control. Access to the unlocked device permits use of the control on an approved device.

## In-app site reader

Choose **Browse a website**, enter a domain or HTTPS address, and tap **Read page**. The native text reader asks the existing desktop endpoint `GET /api/policy?deviceId=android&kind=site&target=<host>` before fetching a page and before each redirect. A blocked decision, unpaired companion, invalid response, or unavailable policy server prevents the fetch.

The reader displays UTF-8 HTML as plain text and accepts plain-text documents up to 512 KiB. It fetches only the document. Scripts, forms, clickable links and embedded resources are outside its scope. Enter another address to navigate. Policy applies per navigation inside this reader. Chrome, other apps, elapsed browsing time and already displayed text are outside its scope. Dashboard usage, pairing and acknowledgements remain local simulations.

## Build and verification

From the repository root on Windows, run `.\android\build-apk.ps1`. The local toolchain uses SDK platform 35, build tools 36.0.0 and JDK 21. The script targets Android 8.0 (API 26) or later and writes `android/build/outputs/apk/debug/bubby-debug.apk`.

For the companion page and reader policy on an already running disposable emulator, start the desktop server with `node server.mjs`, then forward the port with `adb -s <emulator-serial> reverse tcp:4173 tcp:4173`. Run the backend contract tests with `node --test backend/api.test.mjs`.

Host verification covered Java compilation, Android resource and manifest linking, DEX generation, and the API tests. ADB listed no devices. Overlay pass-through, permission revocation, Android reader rendering and game pause/resume still require runtime verification. No device was provisioned.
