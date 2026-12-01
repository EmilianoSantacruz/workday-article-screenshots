# BYU Workday Capture

A desktop screenshot tool and web editor for BYU Workday articles. Images are processed locally and stay on your device.

## Capture and edit

1. Choose **Capture screen** and select a display. The full image opens in **Crop**. The circular magnifier shows an image-pixel grid, coordinates, HEX and RGB color, and the selection dimensions. Scroll or pinch over the image to zoom. The arrow keys move the editor crosshair by one image pixel, or ten with **Shift**, even with the mouse button held down. Release the button to apply the adjusted crop. With keyboard-only selection, use **Enter** to set each corner. To use your system capture, press **Control + Shift + Command + 4** on Mac or **Win + Shift + S** on Windows, then use **Paste screenshot** or paste with the keyboard.
2. Click **Workday preset** for an output exactly 1,000 px wide including the 4 px silver border and 1 px corner radius. The preset resizes proportionally with high-quality resampling and exports without a drop shadow. Apply it before adding annotations to start with a 6 px stroke in the final image. PNG keeps the resampled pixels without lossy compression.
3. Choose a circle, oval, rectangle, rounded rectangle, triangle, or diamond from the **Shapes** icon menu. You can also add arrows, lines, freehand strokes, highlights, text, step numbers, and inserted images. Annotations start red with a 6 px stroke. Use the quick colors or the custom picker. New objects stay selected. Drag the object to move it, or drag a handle to resize it. Hold **Shift** when resizing an image to adjust its width and height independently. Press **V** to select again, **Esc** to deselect, or **Delete** to remove it.
4. Save as PNG, JPEG, WebP, PDF, or SVG. Copy places a PNG on the clipboard. The SVG wraps the flattened screenshot in a single embedded image. PDF is a single page. All exports flatten the edits, and the original and undo history remain in memory during editing.

New screenshots start with their original pixels and dimensions. Use **Border** to add a border with equal thickness on all four sides, or **Workday preset** to apply the article standard. Pick a quick color, including Workday silver, or use the custom picker. Reopen **Border** to adjust or remove an added border. **Resize** sets the final PNG width and height, including the border. **Lock aspect ratio** keeps the screenshot itself proportional and preserves the border thickness. Turn off the lock to set the two dimensions independently. The toolbar also includes clockwise rotation and horizontal flipping.

**Text** supports multiple lines, font, size, bold, italic, underline, text color, and a separate outline color and width. Formatting applies to the whole text annotation. Select it and choose **Edit text** to reopen its settings.

**Spotlight** adjusts the pixels outside the selected shape and keeps its interior unchanged. Choose a shape with the icon menu and set **Outside tone** to darken or lighten the surrounding image. You can move, resize, and edit the spotlight after drawing it.

**Smart Erase** fills a selection with colors sampled from the pixels immediately around it. Select the whole item and leave clean background at the edges. It works best on solid backgrounds and simple gradients. **Clone** copies the rectangle you drag over. The moving preview shows where the copy will land. Click to place it, then drag a corner or choose **Enlarge to 2×** for a callout. **Redact** covers sensitive pixels with an opaque block, which is baked into the exported image. **Blur** and **Pixelate** are available for visual effects.

On the desktop, press **Ctrl/⌘ + Shift + 8** to open region capture while the app is running. On macOS, grant screen recording permission in **System Settings → Privacy & Security** if prompted, then reopen the app.

On the web, Chrome and Edge can open the browser's screen-sharing picker over HTTPS. You can also open or paste a screenshot taken with your operating system. Clipboard access depends on browser permissions.

## Development

From the repository root with Node.js 24:

```sh
npm ci
npm run check
npm start
```

To run just the web editor, serve the static `web/` directory:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory web
```

Open http://localhost:4173. Electron loads the same editor and provides the desktop capture flow, save dialog, and clipboard integration.

## Distribution

**GitHub Releases** is the recommended home for the desktop installers. Run **Desktop installers** in GitHub Actions to build test artifacts on macOS and Windows. Pushing a tag that matches the version in `package.json`, such as `v0.1.0`, creates a draft release with DMGs for Apple Silicon and Intel Macs and installers for x64 and ARM64 Windows. Confirm that installation, screen capture, and clipboard export work on both operating systems before publishing the draft. To build locally, run `npm run dist -- --mac` on macOS or `npm run dist -- --win` on Windows.

For macOS signing and notarization, configure `MAC_CSC_LINK`, `MAC_CSC_KEY_PASSWORD`, `APPLE_API_KEY_BASE64` (the base64-encoded `.p8` key), `APPLE_API_KEY_ID`, and `APPLE_API_ISSUER` in Actions. The Windows workflow accepts `WIN_CSC_LINK` and `WIN_CSC_KEY_PASSWORD` for compatible code-signing certificates. Unsigned installers can trigger warnings or be blocked on managed devices.

**GitHub Pages** can host the web editor. In **Settings → Pages**, choose **Deploy from a branch** and select **gh-pages** and **/ (root)**. The `gh-pages` branch contains only the static editor. To publish a later version from `main`, run:

```sh
git fetch origin main gh-pages
pages_commit="$(git commit-tree origin/main:web -p origin/gh-pages -m 'Update Pages editor')"
git push origin "$pages_commit:refs/heads/gh-pages"
```

Alternatively, set the publishing source to **GitHub Actions** and run **Publish web editor**. GitHub provides the URL after deployment.

## Design and references

The app uses BYU Navy, BYU Royal, and IBM Plex Sans from the [BYU Web Theme](https://brand.byu.edu/web-theme) and [BYU's theme source](https://github.com/byuweb/byu-theme-components/blob/master/components/shared-styles/vars.sass). The capture mark is specific to this app.

[ShareX](https://github.com/ShareX/ShareX) informed the selection modes, annotations, and capture-to-export workflow. Its main app uses Windows-specific APIs. BYU Workday Capture implements a shared editor for still images. Screen recording, scrolling capture, OCR, and automatic uploads are outside the first release.
