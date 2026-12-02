# Graph Report - BUBBY-main  (2026-12-02)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 255 nodes · 433 edges · 16 communities (11 shown, 5 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 17 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12

## God Nodes (most connected - your core abstractions)
1. `render()` - 14 edges
2. `EdgeCompanion` - 12 edges
3. `verifyWindowsRules()` - 12 edges
4. `SiteReader` - 11 edges
5. `mountTutor()` - 10 edges
6. `action()` - 9 edges
7. `check()` - 9 edges
8. `Companion` - 8 edges
9. `stopSpeech()` - 8 edges
10. `policy()` - 8 edges

## Surprising Connections (you probably didn't know these)
- `verifyWindowsRules()` --indirect_call--> `game()`  [INFERRED]
  desktop/main.cjs → public/studio.js
- `createServer()` --calls--> `action()`  [EXTRACTED]
  server.mjs → backend/model.mjs
- `createServer()` --calls--> `check()`  [EXTRACTED]
  server.mjs → backend/model.mjs
- `createServer()` --calls--> `initial()`  [EXTRACTED]
  server.mjs → backend/model.mjs
- `createServer()` --calls--> `policy()`  [EXTRACTED]
  server.mjs → backend/model.mjs

## Import Cycles
- None detected.

## Communities (16 total, 5 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.07
Nodes (4): Companion, WebViewClient, EdgeCompanion, WebViewClient

### Community 1 - "Community 1"
Cohesion: 0.09
Nodes (35): illustratedWindows, roomArt, setCottageForBand(), showCottageRooms(), workshopWindows, startGarden(), trackOverlayBounds(), parents() (+27 more)

### Community 2 - "Community 2"
Cohesion: 0.07
Nodes (21): { contextBridge, ipcRenderer }, author, dependencies, three@^0.187.0, description, devDependencies, electron@^45.5.0, keywords (+13 more)

### Community 3 - "Community 3"
Cohesion: 0.16
Nodes (15): action(), band(), check(), clock(), day(), hostname(), initial(), list() (+7 more)

### Community 4 - "Community 4"
Cohesion: 0.15
Nodes (20): { app, BrowserWindow, Menu, Tray, dialog, globalShortcut, ipcMain, nativeImage, screen, session }, bounds, browserCheckAt, browserRulePending, checkPolicy(), ensureApi(), explainBlock(), installBrowserRules() (+12 more)

### Community 7 - "Community 7"
Cohesion: 0.18
Nodes (10): background_color, display, icons, id, lang, name, scope, short_name (+2 more)

### Community 8 - "Community 8"
Cohesion: 0.44
Nodes (7): motionFrame(), startLoadingScreen(), pose(), step(), meadow(), draw(), trailHeight()

### Community 9 - "Community 9"
Cohesion: 0.53
Nodes (5): houses, position(), setupCottagePreview(), arrangeRooms(), choose()

### Community 10 - "Community 10"
Cohesion: 0.50
Nodes (3): setupHouseArrival(), finish(), step()

### Community 11 - "Community 11"
Cohesion: 0.60
Nodes (4): flowerIcon(), flowers, flowerShape(), gardenArt()

### Community 12 - "Community 12"
Cohesion: 0.50
Nodes (3): address, feedback, form

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `verifyWindowsRules()` connect `Community 4` to `Community 1`, `Community 3`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `render()` (e.g. with `api()` and `esc()`) actually correct?**
  _`render()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.07171717171717172 - nodes in this community are weakly interconnected._
- **Why does `game()` connect `Community 1` to `Community 4`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.0919661733615222 - nodes in this community are weakly interconnected._
- **Why does `electron` connect `Community 2` to `Community 4`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.0735632183908046 - nodes in this community are weakly interconnected._