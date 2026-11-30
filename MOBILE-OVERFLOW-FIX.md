# Z2A — Home Page Mobile Overflow X Fix

This update targets horizontal overflow on the Home page, with special attention to the animated Categories carousel and RTL scrolling on mobile browsers.

## Files changed

- `src/App.css`
  - Added `overflow-x: hidden` fallback before `overflow-x: clip` on `html`, `body`, and `#root`.
  - Added `width: 100%` and `min-width: 0` to `#root`.
  - Added paint containment and clipping to the Hero background so its oversized animated fallback stays inside the Hero.
  - Constrained Home page containers/sections and made the horizontal slider explicitly width-bounded with contained overscroll and touch scrolling.
- `Layers/Categories.jsx`
  - Replaced the assumption that RTL `scrollLeft` is always negative.
  - Detects the browser's RTL scroll model (`negative`, `reverse`, or `default`) and reads/writes a normalized positive position.
  - Keeps the carousel's existing auto-glide, touch, and arrow behavior.

## Apply

Replace the original project files with the versions in this archive. The rest of the project is unchanged.

## Verify on phones

Test the Home page at widths 320, 360, 375, 390, and 430 px, in both Arabic and English. Confirm that only the Categories carousel scrolls horizontally and that the page itself does not move sideways.

The update has been source-checked for balanced CSS braces. A full Vite build and real-device browser test were not run in this environment.
