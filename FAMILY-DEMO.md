# BUBBY Family Demo on Windows

Run from the repository checkout with Node.js 24 or later.

```powershell
npm.cmd ci
npm.cmd run desktop -- --family-demo
```

The parent dashboard opens alongside a small 3D BUBBY who walks and waves over the Windows desktop. Click him to reveal a bare door and microphone. The door opens **My Room**. The microphone asks for consent on first use and starts one local voice turn. Click it again or press Escape to stop. The parent dashboard can switch the active demo device. Hold and drag BUBBY to move him, or brush the pointer back and forth over him to tickle him. BUBBY can tuck after 30 seconds of idle time. At 60 seconds, he comes back out and follows the smiling star. Hovering or interacting stops the chase and restarts the idle timer. The star is click-through, and chasing respects reduced motion and Pause walking. Press **Ctrl+Shift+B** to tuck him at the nearest screen edge or bring him back. Right-click BUBBY and choose an edge under **Tuck at edge** to pick a side. Hover over the tucked model to make him pop out, wave, and tilt his head. The right-click menu also offers **Hide BUBBY completely**.

1. On Device A, open **Demo apps & sites**. **Star Hop** starts blocked. Open **Reading Nook** and select **Finish reading**. The simulated round consumes the default one-minute allowance and the parent card refreshes automatically. Device B still has its own allowance. The parent can raise the limit to continue the walkthrough on Device A.
2. Open **Notepad**, type or paste `16 + 7 = 22`, select it, and click **Help with this**. **Cancel** closes the preview without making a tutor request. Reopen it, choose **Use selection**, enter a wrong try, then try again independently.
3. Try a costume in **Wardrobe**, then select **Wear outfit**. Write an entry in **Diary**. Complete the prediction, experiment, and explanation in **Garden quest**. The **Album** shows the trophy and learning history. The parent dashboard shows the activity and skill counts.

## Local architecture and data

- Electron starts one Node HTTP server on IPv4 loopback at port 4174. Both renderer windows poll the scoped state endpoint every 750 ms and refresh after their own changes. The host and origin checks reject requests from other network origins. Each window receives a fresh launch token for its parent or device scope. The server checks the token and device before sensitive actions. Electron partitions separate the parent and two child browser storage areas. These are local demo capabilities on one trusted PC, with no production sign-in or remote pairing.
- The backend stores stable child and device IDs, limited demo app and site rules, local day and minutes used, and completed learning counts in `%APPDATA%\BUBBY Family Demo\family-demo.json`. Usage begins a new day at Windows local midnight. Opening a round or leaving it idle spends nothing. Finishing a server-approved round adds one simulated minute and the server rechecks policy before charging. Site examples are bundled demo text with no outbound browsing or browsing history.
- The child partition stores diary entries and wardrobe choices separately. Parents can see demo rules, usage, aggregate learning and the structured learning memory described below.
- Notepad text stays in the renderer until the child approves the preview. The offline arithmetic adapter supports single whole-number addition, subtraction, multiplication and exact division problems. The backend keeps the parsed problem for at most five minutes and evaluates each attempt on receipt. Completing or cancelling clears it. Closing the homework panel or timing out clears temporary renderer text. There is no live tutor model or native Notepad capture.
- This mode only enforces restrictions in its bundled demo surfaces. It has no OS-wide blocking, background screen capture, clipboard polling, or real device management.
- Windows System.Speech uses the installed English (United States) recognizer. BUBBY opens the microphone after app consent and recognizes one utterance. The recognition process exits before the offline tutor runs or speech playback starts. Cancel, overlay closure, child switch and the 30-second session cap end the active turn. BUBBY keeps audio, the transcript and raw homework in process memory only. There is no app transcript file, telemetry or prompt tracing.
- In My Room, select the shelf, cushion, or smiling star to see BUBBY sit, lie down, or climb. After 60 seconds of idle time, he heads to the star. In Wardrobe, combine supplied headwear, clothing, scarves, bags, mittens, and toys. **Wear outfit** saves the accessories and equips them on the desktop companion for the selected device. The room supplies the object bounds, pose, and landing location. Picking BUBBY up, resizing the room, or moving or removing the prop cancels the action. The roaming desktop mascot has no map of other apps or icons.
- The companion is a transparent Electron window independent of My Room. Clicks outside its shaped window pass through to the desktop. Windows pointer coordinates stay in memory and drive gaze, hover reactions and drag. The rigged mascot turns his head toward the pointer. His tucked pose tilts in the direction of the pointer from each screen edge. Reduced motion disables gaze tracking and automatic walking.

## Learning memory

Expand **What BUBBY remembers** under a device in the parent dashboard. The backend keeps at most one allowlisted value each for homework topic, practiced skill, hint preference and interest, keyed by the local child ID in `%APPDATA%\BUBBY Family Demo\family-demo.json`. Supported math can set the topic. Independently completing a notepad problem records the practiced operation or regrouping when supported. Try saying **I prefer visual hints** or **I like space**. BUBBY asks before saving the preference or interest, and the confirmation identifies the exact value the parent can see. The tutor reads the current child record when preparing a reply. A saved visual preference changes supported spoken math hints.

The records survive restart and stay until replaced or removed. Use each item's dropdown and **Save**, choose **Delete** for an item, or use **Clear all** for that child. This view controls learning memory. The separate activity totals still reflect completed activities. Device-scoped renderer tokens cannot read or change it. These tokens are local demo access on a trusted Windows login.

## Optional Fish Audio voice

Windows speech output is the default. To try the selected voice with fictional data, supply `FISH_API_KEY` in the environment of the Electron main process, then run:

```powershell
$env:BUBBY_FISH_VOICE_DEMO = '1'
npm.cmd run desktop -- --family-demo
```

The optional `BUBBY_FISH_TTS_MODEL` setting defaults to `s2.1-pro-free`. BUBBY checks access with a generic line before sending an allowlisted tutor reply to `POST https://api.fish.audio/v1/tts` with reference ID `a23454fce8074ecdac3ff7b0e5471599`. The native consent prompt discloses that reply text can leave the PC. The API key stays in the main process. Audio input, transcripts, homework, profiles and saved preferences stay on the PC. Memory-personalized replies use Windows speech. BUBBY plays Fish WAV bytes from memory, with Windows speech fallback for missing credentials, timeout, invalid output or playback failure.

Leave demo mode off with real children pending review and approval. Fish's public policy permits retention of submitted content, and its free tier may use requests to improve models. An account-specific retention or zero-retention configuration has yet to be verified. See the [TTS API](https://docs.fish.audio/api-reference/endpoint/openapi-v1/text-to-speech), [Fish Audio privacy policy](https://fish.audio/privacy/) and [free-tier data use](https://fish.audio/blog/s2-1-pro-free-api/).

## Verification

```powershell
npm.cmd test
npm.cmd run desktop -- --verify-family-demo
npm.cmd run desktop -- --verify-family-demo --verify-voice-only
npm.cmd run desktop -- --verify-family-demo --verify-voice-only --verify-voice-denial
npm.cmd run desktop -- --verify-family-demo --verify-voice-only --verify-voice-timeout
npm.cmd run desktop -- --verify-family-demo --verify-cursor-gaze
```

The tests exercise scoped memory, opt-in fields, deletion, the Fish request boundary, rule enforcement, state reload and local-midnight rollover. The Windows smoke checks the GLB, room anchors, mic consent and cancellation, live updates, hints, wardrobe, diary, and album. It feeds the Windows recognizer an in-memory spoken fixture and plays the reply through Windows speech synthesis. Set `BUBBY_VERIFY_NATIVE_CHOICES=1` on an unlocked desktop to verify the native mouse hit regions as well.
