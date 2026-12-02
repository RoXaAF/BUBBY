# BUBBY project memory

Updated December 2, 2026.

## Run and preview

- From the workspace, run `npm start` and open [Learning Studio](http://127.0.0.1:4173/#studio). Refresh to replay the arrival.
- Run `npm run desktop` for the Windows Electron app. Its companion toggle is **Ctrl+Shift+B**. Run `npm ci` first if dependencies are missing.
- The local server uses port 4173 and stores demo state in `%USERPROFILE%\.bubby\demo.json`. Use a separate state file when testing anything that records progress or changes a profile.

## Current design

- The Learning Studio is a full-screen illustrated meadow. The approved direction uses the storybook house from the concept as the centerpiece, with the app's existing sage landscape, cream surfaces, and dark-green BUBBY™ wordmark. Keep the home scene edge to edge and omit the visible page heading and instructions above the house.
- Each of the six painted windows opens an activity for ages 5–7: Count the Garden, Color Baskets, Star Trail, Grow a Garden, Berry Picnic, and Find a Pair. The ages 8–12 profile switches to BUBBY’s illustrated Math Workshop, with four painted windows for addition, subtraction, multiplication, and division. The menu is at the upper left, with the learner profile at the upper right.
- Hovering over a house door or focusing it with the keyboard opens the door and reveals BUBBY’s two-frame peek and blink. Activating the door opens the inline Ask Bubby panel. The storybook cottage and Math Workshop both have animated chimney smoke. Keep the 3D companion on the relevant app surfaces using the supplied GLB.
- Both houses use a painted meadow with separate wide and portrait backgrounds, slight mouse parallax, warm edge lighting, and projected ground shadows. Behind BUBBY, the storybook cottage shows a reading nook and the Math Workshop shows an inventor’s study.
- Startup begins with the original meadow walking screen. Foreground trees sweep across it, then ease apart to reveal BUBBY continuing toward the smaller, more widely framed house. The door opens at the threshold. Skip intro and Reduce motion are available. Birds, warm sunlight, trees, and flowers provide ambient movement.
- The six alternate house designs remain available at [House comparison](http://127.0.0.1:4173/?houses=1#studio). The illustrated storybook house is the default.
- The Khan Academy Kids reference informed the central house layout. The BUBBY art and interface are original.

## Where to edit

| Area | Files |
| --- | --- |
| Studio layout, routing, tutor, and activity cards | [public/index.html](public/index.html), [public/studio.js](public/studio.js), [public/studio.css](public/studio.css) |
| House window positions and alternative house chooser | [public/cottage.js](public/cottage.js), [public/cottage-variants.js](public/cottage-variants.js) |
| Intro camera and shared path | [public/arrival.js](public/arrival.js), [public/loading.js](public/loading.js), [public/meadow.js](public/meadow.js) |
| Houses, doors, and matching activity art | `public/assets/bubby-storybook-house.webp`, `public/assets/bubby-storybook-door.webp`, `public/assets/bubby-math-workshop.webp`, `public/assets/bubby-workshop-door.webp`, `public/assets/activity-*.webp`, `public/assets/studio-meadow.svg` |
| Dimensional meadow and door interiors | `public/assets/bubby-dimensional-meadow*.webp`, `public/assets/bubby-cottage-interior.webp`, `public/assets/bubby-workshop-interior.webp` |
| Mascot source art and 3D model | [art/sprite-sheets](art/sprite-sheets), `public/assets/bubby-loading-motion.webp`, `public/assets/bubby-pose-peek.webp`, `public/assets/BUBBY MODEL.glb` |
| Activities and progress | [public/garden.js](public/garden.js), [public/bubby-games.html](public/bubby-games.html), [public/practice.js](public/practice.js), [backend/model.mjs](backend/model.mjs) |
| App entry points | [server.mjs](server.mjs), [desktop/main.cjs](desktop/main.cjs), [README.md](README.md) |

When replacing the house image, check that the clickable window and door regions still align with the painted features. The intro path uses the door position as its endpoint.

## Verification and Graphify

The latest UI work passed `npm test`. In the local browser, the intro was checked from the initial walk through the camera pan and the door opening. All six library images loaded. The Garden window and the Ask Bubby door opened. An earlier isolated test verified that counting five flowers saves to My progress and returns to the meadow.

Graphify indexed the current code locally in code-only mode, with 255 nodes, 433 edges, and 16 communities. Open the [interactive graph](graphify-out/graph.html) or read the [Graphify report](graphify-out/GRAPH_REPORT.md). The graph indexes code symbols, so use the asset paths above for the artwork.

Rebuild the graph with:

```powershell
graphify extract . --code-only
graphify cluster-only . --no-label
```
