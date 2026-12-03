# BUBBY Family Demo on Windows

Run from the repository checkout with Node.js 24 or later.

```powershell
npm.cmd ci
npm.cmd run desktop -- --family-demo
```

The parent dashboard opens alongside a small 3D BUBBY who walks and waves over the Windows desktop. Click him to reveal a bare door and microphone. The door opens **My Room**. The microphone asks for consent on first use and starts one local voice turn. Click it again or press Escape to stop. The parent dashboard can switch the active demo device. Hold and drag BUBBY to move him, or brush the pointer back and forth over him to tickle him. Use the BUBBY tray icon or Ctrl+Shift+B to bring him back.

1. On Device A, open **Demo apps & sites**. **Star Hop** starts blocked. Open **Reading Nook** and select **Finish reading**. The simulated round consumes the default one-minute allowance and the parent card refreshes automatically. Device B still has its own allowance. The parent can raise the limit to continue the walkthrough on Device A.
2. Open **Notepad**, type or paste `16 + 7 = 22`, select it, and click **Help with this**. **Cancel** closes the preview without making a tutor request. Reopen it, choose **Use selection**, enter a wrong try, then try again independently.
3. Try a costume in **Wardrobe**, then select **Wear outfit**. Write an entry in **Diary**. Complete the prediction, experiment, and explanation in **Garden quest**. The **Album** shows the trophy and learning history. The parent dashboard shows the activity and skill counts.

## Local architecture and data

- Electron starts one Node HTTP server on IPv4 loopback at port 4174. Both renderer windows poll the scoped state endpoint every 750 ms and refresh after their own changes. The host and origin checks reject requests from other network origins. Each window receives a fresh launch token for its parent or device scope. The server checks the token and device before sensitive actions. Electron partitions separate the parent and two child browser storage areas. These are local demo capabilities on one trusted PC, with no production sign-in or remote pairing.
- The backend stores stable child and device IDs, limited demo app and site rules, local day and minutes used, and completed learning counts in `%APPDATA%\BUBBY Family Demo\family-demo.json`. Usage begins a new day at Windows local midnight. Opening a round or leaving it idle spends nothing. Finishing a server-approved round adds one simulated minute and the server rechecks policy before charging. Site examples are bundled demo text with no outbound browsing or browsing history.
- The child partition’s local storage holds diary entries and wardrobe choices. The parent endpoint returns only rule and usage information plus aggregated activity and skill counts. It receives no diary, outfits, raw homework, attempt text, browsing history, or screenshots.
- Notepad text stays in the renderer until the child approves the preview. The offline arithmetic adapter supports single whole-number addition, subtraction, multiplication and exact division problems. It keeps the parsed problem and at most five recent attempts in memory during tutoring. A new selection, correct completion, server restart, or session timeout clears or supersedes the session. Only the completed skill and activity count is saved. There is no configured live model or native Notepad capture.
- This mode only enforces restrictions in its bundled demo surfaces. It has no OS-wide blocking, background screen capture, clipboard polling, or real device management.
- The voice turn uses Windows System.Speech with the installed English (United States) recognizer and a local Windows voice. BUBBY opens the microphone only after consent, recognizes one phrase, releases the input, and then speaks. Audio and transcripts are held for the active turn and are never saved or sent to a cloud service. Spoken arithmetic uses the same hint-first adapter as the notepad.
- In My Room, select the tagged shelf, cushion, or star to see BUBBY sit, lie down, or climb. The room supplies the object bounds, pose, and landing location. Picking BUBBY up, resizing the room, or moving or removing the prop cancels the action. The roaming desktop mascot has no map of other apps or icons.
- The companion is a transparent Electron window independent of My Room. Clicks outside its shaped window pass through to the desktop. Windows pointer coordinates stay in memory and are used for hover reactions and moving the companion. Reduced-motion preferences stop automatic walking and animation.

## Verification

```powershell
npm.cmd test
npm.cmd run desktop -- --verify-family-demo
npm.cmd run desktop -- --verify-family-demo --verify-voice-denial
```

The HTTP tests exercise authorization, rule enforcement, state reload and local-midnight rollover. The Windows smoke checks the GLB, room anchors, mic consent and cancellation, live updates, hints, wardrobe, diary, and album. It feeds the Windows recognizer an in-memory spoken fixture and plays the reply through Windows speech synthesis. Set `BUBBY_VERIFY_NATIVE_CHOICES=1` on an unlocked desktop to verify the native mouse hit regions as well.
