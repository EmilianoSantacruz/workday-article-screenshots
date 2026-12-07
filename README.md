# BYU Workday Capture

A desktop screenshot tool and web editor for BYU Workday articles. Images are processed locally and stay on your device.

## Capture and edit

1. Choose **Open image**, drop an image onto the editor, or paste a screenshot with **⌘+V** on Mac or **Ctrl+V** on Windows. Open **Crop** to use the circular magnifier. It shows an image-pixel grid, coordinates, HEX and RGB color, and the selection dimensions. Scroll or pinch over the image to zoom. The arrow keys move the editor crosshair by one image pixel, or ten with **Shift**, even with the mouse button held down. Click or start a drag to keep the pixel selected with the arrow keys. Release after dragging to apply the crop, or click each corner in turn. The crop includes both selected pixels. You can also set both corners with **Enter**.
2. Click **Desktop format** to crop or pad the screenshot to 16:9, retain its original width, and apply the team standard: a 1 px outside border in silver (#C0C0C0), with square corners and no shadow. The output uses Lanczos when reducing the image. Apply the format before adding annotations so the default 6 px stroke is sized for the final image. PNG keeps the resampled pixels without lossy compression.
3. The default shape is a rounded rectangle. Use the **Shapes** icon menu to choose another shape. You can also add arrows, lines, freehand strokes, highlights, text, step numbers, and inserted images. Annotations start red with a 6 px stroke. Use the quick colors or the custom picker. After each new object, the editor returns to **Select and move**.
4. Save as PNG, JPEG, WebP, PDF, or SVG. Resized screenshots receive automatic edge sharpening on export. Copy places a PNG on the clipboard. The SVG wraps the flattened screenshot in a single embedded image. PDF is a single page. All exports flatten the edits, and the original and undo history remain in memory during editing.

New screenshots start with their original pixels and dimensions. Use **Border** to add a border with equal thickness on all four sides, or **Workday preset** to apply the article standard. Pick a quick color, including Workday silver, or use the custom picker. Reopen **Border** to adjust or remove an added border. **Resize** sets the final PNG width and height, including the border. **Lock aspect ratio** keeps the screenshot itself proportional and preserves the border thickness. Turn off the lock to set the two dimensions independently. The toolbar also includes clockwise rotation and horizontal flipping.

For mobile screenshots, open **Phone frame** and choose **Apply frame**. The framed export is 600 px tall by default. Change **Phone height** in **Phone frame** or **Resize** to scale the device and screenshot together. **Fit** uses the available editor space. **Original pixels** previews the capture at its source pixel scale, independently of the export size. Phone exports use Lanczos downsampling when reduced. The screenshot fills the rounded display proportionally. If its aspect ratio differs, the frame clips the edges evenly. **Remove frame** shows the full image again. **Workday preset** switches to the standard silver border.

**Cut Out** (**X**) removes a full strip and joins the remaining image. Drag vertically to remove rows or horizontally to remove columns. Choose **Rows** or **Columns** in **Properties** to lock the direction. Use **Undo** to restore the cut.

The **Properties** panel sits to the right of the canvas on larger screens. Click an object to select it from any tool. Drag it to move it, or drag a handle outside its outline to resize it. Hold **Shift** when resizing an image to adjust its width and height independently. With **Select and move**, drag over empty space to select multiple objects. Shift-click to add or remove objects, or press **⌘/Ctrl+A** to select them all. Drag any selected object to move them together. Use the arrow keys to nudge the selection, **Esc** to deselect, or **Delete** to remove it. To draw over an existing object, hold **Alt** (**Option** on Mac) while starting the gesture.

**Blur** offers an adjustable shape and strength in **Properties**. Select an existing blur effect to change its shape or strength. **Spotlight** also supports a custom overlay color.

**Text** supports multiple lines, font, size, bold, italic, underline, text color, and a separate outline color and width. Formatting applies to the whole text annotation. Double-click it or choose **Edit text** to reopen its settings.

**Spotlight** adjusts the pixels outside the selected shape and keeps its interior unchanged. Choose a shape with the icon menu and set **Outside tone** to darken or lighten the surrounding image. You can move, resize, and edit the spotlight after drawing it.

**Smart Erase** fills a selection with colors sampled from the pixels immediately around it. Select the whole item and leave clean background at the edges. It works best on solid backgrounds and simple gradients. **Clone** copies the rectangle you drag over. The moving preview shows where the copy will land. Click to place it, then drag a corner or choose **Enlarge to 2×** to show detail. **Callout** adds an instruction label with an editable colored background.

On the web, direct access to the clipboard depends on browser permissions. The editor also accepts the system paste shortcut and image files.


## BYU Workday screenshot standards

For desktop articles, use the testing tenant and capture only the steps needed for the task. Prefer a proxy with the common, alphabetized navigation categories. Use full-screen capture; keep scrollbars when they help show context. Remove personal information while preserving the layout: use Smart Erase for small areas and Blur sparingly when erasing would leave an unnatural gap. The **Desktop format** action applies the guide’s 16:9 crop or padding and 1 px silver border. Use red callouts (#F23C3C) with a 7 px outline, 2 px radius, and no shadow; center them over the target with even padding. Export high-quality PNG or copy the result into the article.

The Notion guide currently marks **Mobile Screenshot** as under construction. The existing phone frame and responsive editor support mobile images, but the guide does not yet define capture dimensions or callout/border rules for mobile. Keep the source image intact and use the phone frame only when it helps communicate the device context; avoid applying the desktop preset to mobile captures.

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

Open http://localhost:4173. Electron loads the same editor and provides the desktop save dialog and clipboard integration.

## Distribution

**GitHub Releases** is the recommended home for the desktop installers. Run **Desktop installers** in GitHub Actions to build test artifacts on macOS and Windows. Pushing a tag that matches the version in `package.json`, such as `v0.1.0`, creates a draft release with DMGs for Apple Silicon and Intel Macs and installers for x64 and ARM64 Windows. Confirm that installation, image import, and clipboard export work on both operating systems before publishing the draft. To build locally, run `npm run dist -- --mac` on macOS or `npm run dist -- --win` on Windows.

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

Phone frame uses the frame PNG supplied by the BYU Workday team. The app positions the screenshot behind its transparent display opening so the camera and bezel remain visible.

[ShareX](https://github.com/ShareX/ShareX) informed the selection modes, annotations, and capture-to-export workflow. Its main app uses Windows-specific APIs. BYU Workday Capture implements a shared editor for still images. Screen recording, scrolling capture, OCR, and automatic uploads are outside the first release.
