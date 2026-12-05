# BUBBY front-end design (editable copy)

A standalone copy of the app's HTML, CSS and image assets, pulled out of `public/` so the visual design can be edited on its own.

- `pages/` - the screens: `index.html` (studio/landing), `family.html` (kids room), `desktop-companion.html`, `desktop-choices.html`, `desktop-star.html`, `bubby-games.html`, `android-edge.html`.
- `css/` - the stylesheets: `studio.css`, `kids-room.css`, `family.css`, `desktop-companion.css`.
- `assets/` - the images, SVGs and the Nunito font the pages use.
- `bubby.webp`, `manifest.json` - icon and web manifest.
- `DESIGN.md` - the colour, type and interaction rules ("Midnight Workshop").
- `design-captures/` - reference screenshots of the desktop and narrow layouts.

## Notes

- This is a copy. The live app still uses `public/`; edits here do not change the running app until they are brought back.
- Scripts are not included. The `<script>` tags in `pages/` point to `../js/…`, which does not exist here, so the pages show the static design only (interactive behaviour is disabled).
- Asset and stylesheet paths were rewritten to be relative (`../css/`, `../assets/`) so each page opens directly from this folder.
