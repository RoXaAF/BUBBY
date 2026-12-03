# BUBBY Family Demo on Windows

Run from the repository checkout with Node.js 24 or later.

```powershell
npm.cmd ci
npm.cmd run desktop -- --family-demo
```

The parent dashboard opens alongside a small 3D BUBBY who walks and waves over the Windows desktop. Click him to open My Room for Device A, or switch devices from the parent dashboard. Hold and drag BUBBY to move him, or brush the pointer back and forth over him to tickle him. His right-click menu offers Wave, Tickle, Pause walking and Hide. Use the BUBBY tray icon or Ctrl+Shift+B to bring him back.

1. On Device A, open **Demo apps & sites**. **Star Hop** starts blocked. Open **Reading Nook** and select **Finish reading**. The simulated round consumes the default one-minute allowance and the parent card refreshes automatically. Device B still has its own allowance. The parent can raise the limit to continue the walkthrough on Device A.
2. Open **Notepad**, type or paste `16 + 7 = 22`, select it, and click **Help with this**. **Cancel** closes the preview without making a tutor request. Reopen it, choose **Use selection**, enter a wrong try, then try again independently.
3. Try a costume in **Wardrobe**, then select **Wear outfit**. Write an entry in **Diary**. Complete the prediction, experiment, and explanation in **Garden quest**. The **Album** shows the trophy and learning history. The parent dashboard shows the activity and skill counts.

## Local architecture and data

- Electron starts one Node HTTP server on IPv4 loopback at port 4174. Both renderer windows poll the scoped state endpoint every 750 ms and refresh after their own changes. The host and origin checks reject requests from other network origins. Each window receives a fresh launch token for its parent or device scope. The server checks the token and device before sensitive actions. Electron partitions separate the parent and two child browser storage areas. These are local demo capabilities on one trusted PC, with no production sign-in or remote pairing.
- The backend stores stable child and device IDs, limited demo app and site rules, local day and minutes used, and completed learning counts in `%APPDATA%\BUBBY Family Demo\family-demo.json`. Usage begins a new day at Windows local midnight. Opening a round or leaving it idle spends nothing. Finishing a server-approved round adds one simulated minute and the server rechecks policy before charging. Site examples are bundled demo text with no outbound browsing or browsing history.
- The child partition’s local storage holds diary entries and wardrobe choices. The parent endpoint returns only rule and usage information plus aggregated activity and skill counts. It receives no diary, outfits, raw homework, attempt text, browsing history, or screenshots.
- Notepad text stays in the renderer until the child approves the preview. The offline arithmetic adapter supports single whole-number addition, subtraction, multiplication and exact division problems. It keeps the parsed problem and at most five recent attempts in memory during tutoring. A new selection, correct completion, server restart, or session timeout clears or supersedes the session. Only the completed skill and activity count is saved. There is no configured live model or native Notepad capture.
- This mode only enforces restrictions in its bundled demo surfaces. It has no OS-wide blocking, background screen capture, clipboard polling, or real device management.
- The companion is a transparent Electron window independent of My Room. Clicks outside its shaped window pass through to the desktop. Windows pointer coordinates stay in memory and are used for hover reactions and moving the companion. Reduced-motion preferences stop automatic walking and animation.

## Verification

```powershell
npm.cmd test
npm.cmd run desktop -- --verify-family-demo
```

The HTTP tests exercise authorization, rule enforcement, state reload and local-midnight rollover. The Windows smoke opens real Electron windows with separate test storage and checks the GLB, live updates, hints and cancellation, wardrobe, diary, and album.
