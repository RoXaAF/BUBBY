# BUBBY

BUBBY is a local learning and family-supervision prototype for ages 5 to 12. Its 3D companion uses `BUBBY MODEL.glb`.

## Run the demo on Windows

Run these commands in the BUBBY folder with Node.js 24 or later.

```powershell
npm ci
npm run desktop
```

The desktop app starts the local server and opens the studio and its always-on-top companion. Press **Ctrl+Shift+B** to show or hide the companion. Use the **BUBBY** system tray menu to open the supervised browser or launch **BUBBY Demo Game**.

For the browser-only studio, use `npm start` and open [BUBBY](http://127.0.0.1:4173/).

The marketing page is a static site at [website/index.html](website/index.html). With the server running, it is also at [http://127.0.0.1:4173/website/](http://127.0.0.1:4173/website/).

## Demo walkthrough

1. Open the learner profile. Try **5–7** and ask “What is 7 minus 3?” to launch a guided game. Try **8–12** and ask for a homework hint.
2. Open **Parent dashboard**, choose **Windows PC**, and edit its rules. Leave **BUBBY Demo Game** in the entertainment apps. Set the budget to one minute and use equal downtime start and end times to test the budget by itself.
3. Launch the game from the tray. Wait one minute or use **Simulate usage** in the dashboard. The running game closes and a later launch is blocked until the parent changes the limit or grants more time.
4. Add an entertainment site and an always-allowed school site. Open them using **Open supervised browser** from the tray. A rule change applies to this browser and the BUBBY-launched demo game.
5. Request or grant an extension from **Device controls**. The parent can see the grant duration in **Minutes granted**.

The server binds to loopback and stores local demo state at `%USERPROFILE%\.bubby\demo.json`. It stores learning summaries, settings and device activity. Tutor requests and microphone audio are excluded from that file. The tutor uses local lesson logic and voice input depends on on-device speech recognition support.

## Android build

From Windows, run `powershell.exe -NoProfile -File android/build-apk.ps1` with Android SDK 35, Build Tools 36.0.0, and JDK 21 installed. The script accepts explicit `-Sdk` and `-Jdk` paths and puts the signed debug APK at `android/build/outputs/apk/debug/bubby-debug.apk`. See [Android setup](android/README.md) for the device workflow.

## Verify

```powershell
npm test
npm run desktop -- --smoke
npm run desktop -- --verify-windows-rules
```

The Windows rule test uses its own temporary data and starts a native demo game process before testing the lockout. Real Windows enforcement covers the demo game and BUBBY's browser. Pairing and device status in the local dashboard use simulated data. General Windows account-wide enforcement, a deployment to a managed Android device, and iPhone support are outside the verified demo.
