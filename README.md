# BUBBY

BUBBY is a local learning and family-supervision prototype for ages 5 to 12. Its 3D companion uses `BUBBY MODEL.glb`.

## Run the demo on Windows

For the two-window parent dashboard and 3D child companion, see the [Family Demo walkthrough](FAMILY-DEMO.md).

Run these commands in the BUBBY folder with Node.js 24 or later.

```powershell
npm ci
npm run desktop
```

The desktop app starts the local server and opens the studio and its always-on-top companion. Press **Ctrl+Shift+B** to show or hide the companion. Use the **BUBBY** system tray menu to open the supervised browser or launch **BUBBY Demo Game**.

For the browser-only studio, use `npm start` and open [BUBBY](http://127.0.0.1:4173/).

## Demo walkthrough

1. Open the learner profile. Try **5–7** and ask “What is 7 minus 3?” to launch a guided game. Try **8–12** and ask for a homework hint.
2. Open **Parent dashboard**, choose **Windows PC**, and edit its rules. Leave **BUBBY Demo Game** in the entertainment apps. Set the budget to one minute and use equal downtime start and end times to test the budget by itself.
3. Launch the game from the tray. Wait one minute or use **Simulate usage** in the dashboard. The running game closes and a later launch is blocked until the parent changes the limit or grants more time.
4. Add an entertainment site and an always-allowed school site. Open them using **Open supervised browser** from the tray. A rule change applies to this browser and the BUBBY-launched demo game.
5. Request or grant an extension from **Device controls**. The parent can see the grant duration in **Minutes granted**.

The server binds to loopback and stores local demo state at `%USERPROFILE%\.bubby\demo.json`. It stores learning summaries, settings and device activity. Tutor requests and microphone audio are excluded from that file. The tutor uses local lesson logic and voice input depends on on-device speech recognition support.

## My room

Open **My room** from the learning studio. The desk opens **My diary** for quick notes and diary entries. The wardrobe changes BUBBY’s color, and the achievement wall shows practice, correct answers, and milestones from existing activities. A retry is not counted as a win.

The diary and wardrobe are stored in the current browser or app profile, not synced. Diary text does not enter tutor requests, the parent dashboard, or server data. This prototype does not password-protect the diary or separate multiple children's local content on a shared browser profile.

## Android build

From Windows, run `powershell.exe -NoProfile -File android/build-apk.ps1` with Android SDK 35, Build Tools 36.0.0, and JDK 21 installed. The script accepts explicit `-Sdk` and `-Jdk` paths and puts the signed debug APK at `android/build/outputs/apk/debug/bubby-debug.apk`. See [Android setup](android/README.md) for the device workflow.

## Verify

```powershell
npm test
npm run desktop -- --smoke
npm run desktop -- --verify-windows-rules
```

The Windows rule test uses its own temporary data and starts a native demo game process before testing the lockout. Real Windows enforcement covers the demo game and BUBBY's browser. Pairing and device status in the local dashboard use simulated data. General Windows account-wide enforcement, a deployment to a managed Android device, and iPhone support are outside the verified demo.

### My room

Open **My room** from the learning studio. Tap BUBBY for a reaction, or hold and
drag the 3D mascot around the room. The room and wardrobe use the same GLB model,
with no 2D mascot fallback. Open the **Wardrobe** to change colors or
preview a costume; **Wear outfit** saves that costume in this browser and shows
it on the room mascot. **Achievement wall** shows badges and a gallery of
practiced topics. **Learning journal** breaks down attempts by topic. The
**My diary** notebook saves text in this browser only, without sending it to the
tutor or parents. Room animations follow the reduced motion setting.
