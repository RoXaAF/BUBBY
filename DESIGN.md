# Midnight Workshop

The family demo uses the existing Nunito, HTML, CSS and Three.js stack. The written brief is the visual reference for this implementation.

| Role | Value |
| --- | --- |
| Canvas and progress track | `#163E32` (forest ink) |
| Raised surfaces | `#1F5140` |
| Primary text | `#F7F3EA` |
| Secondary text | `#C4DCC9` |
| Primary action, selection, progress fill, focus | `#BCE792` (leaf) |
| Earned rewards | `#FFD17A` |
| Wardrobe, discovery | `#C9B8F2` |

Use forest-ink text on leaf and honey. The locker app's top chrome uses cream `#FAFAF3` buttons with forest-ink text and the BUBBY wordmark centred, after the cottage concept. Lockers are sage `#9DC28F` with a warm cream interior `#EAD9B6`. Space work in 8 px increments. Kid headings are 32–40 px at weight 900, card headings are 20–24 px at weight 800, body text is 16 px at weight 625, and buttons are 16 px at weight 800. Use 20–24 px kid card corners and 16 px parent card corners. Parent minute values use tabular figures. Visible focus uses a 3 px outline. Interactive targets are at least 44 px.

## Interaction rules

- Tapping the companion gives one reaction. **My room** opens the room. **Help with this** opens the notepad for explicit selection approval.
- The four room destinations have named HTML controls. Furniture, the mascot and room props render in Three.js. The existing GLB and costumes are reused. Stage and trophy props render only when needed and have no continuous animation.
- Wardrobe swatches use native radio groups with visible names and checkmarks. Skin and outfit previews stay in the wardrobe until **Wear outfit**. Reopening restores the saved look, including **No outfit**.
- The notepad keeps the approved selection visible and shows one hint at a time. A new tutor hint comes from the existing attempt contract. **Another hint** focuses the next try when the field is empty or submits the entered try. Cancel clears the hint session. Unreadable selections keep the original problem visible for correction.
- The achievement album keeps earned and locked positions stable. Opening an earned trophy plays one short reveal and shows the lesson. The diary uses warm paper and retains its existing local save, edit and delete behavior.
- Parent cards show authoritative used, remaining and daily-limit values. The named determinate progress bar clamps at the limit and the card explicitly labels a zero-minute or unlimited limit. The current family contract provides finite limits only. **Block games** controls Star Hop using the existing rules contract. Full rules stay in **Edit limit**.
- The system reduced-motion preference disables presentation animations and transforms. The parent dashboard uses matte surfaces and immediate state changes.

## References

- [Adobe Spectrum Progress Bar](https://spectrum.adobe.com/page/progress-bar/) for a visible value and named determinate track.
- [21st Tactile 3D Button](https://docs.21st.dev/%40bidyut10/components/three-d-button) for a short press-in.
- [21st Radio Group](https://21st.dev/%40ebnsina/components/radio-group) and [Viewport UI Fun radio button](https://viewportui.com/posts/602-fun-radio-button) for named selection and visible tactile feedback.
- [Viewport UI Response Bar Interaction](https://viewportui.com/posts/621-response-bar-interaction) for one compact response.
- [Viewport UI Pop-up book](https://viewportui.com/posts/609-pop-up-book-in-iphone-duo) for one earned trophy reveal.


## Captures

The five screen pairs are in [design-captures](design-captures/). Desktop captures are 1280 × 900. Narrow captures are 360 × 900 with system reduced motion enabled. Device B shows 24 of 60 minutes from 24 completed rounds in an isolated demo session. The trophy was earned by completing the garden quest in that session.
